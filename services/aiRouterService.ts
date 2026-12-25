import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';

export interface ProviderHealthSummary {
  id: string;
  label: string;
  kind: 'gemini' | 'openai-compatible' | 'anthropic';
  configured: boolean;
  keyCount: number;
  defaultModel: string;
  available: boolean;
  cooldownUntil: string | null;
  lastUsedAt: string | null;
  lastError: string | null;
}

export interface RoutedImageInput {
  data: string; // base64 without data: prefix
  mimeType: string;
}

export interface RoutedTextRequest {
  prompt: string;
  systemInstruction?: string;
  image?: RoutedImageInput | null;
  jsonSchema?: Record<string, any>;
  expectJson?: boolean;
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high';
  preferredGeminiModels?: string[];
  maxOutputTokens?: number;
}

export interface RoutedTextResponse {
  text: string;
  providerId: string;
  providerLabel: string;
  model: string;
}

export interface RoutedToolDeclaration {
  type: 'function';
  name: string;
  description: string;
  parameters: Record<string, any>;
}

export interface RoutedToolChatResult {
  reply: string;
  providerId: string;
  providerLabel: string;
  model: string;
  lastActionBadge: string | null;
  toolsExecuted: number;
}

interface ProviderRuntimeStats {
  cooldownUntilMs: number;
  lastUsedAt: string | null;
  lastError: string | null;
}

interface ExternalOpenAiProvider {
  id: string;
  label: string;
  apiKey: string;
  endpoint: string;
  model: string;
  supportsVision: boolean;
  extraHeaders?: Record<string, string>;
}

const statsById = new Map<string, ProviderRuntimeStats>();
let geminiRoundRobinIndex = 0;

function getStats(id: string): ProviderRuntimeStats {
  let s = statsById.get(id);
  if (!s) {
    s = { cooldownUntilMs: 0, lastUsedAt: null, lastError: null };
    statsById.set(id, s);
  }
  return s;
}

function isInCooldown(id: string): boolean {
  const s = getStats(id);
  return s.cooldownUntilMs > Date.now();
}

function markSuccess(id: string): void {
  const s = getStats(id);
  s.cooldownUntilMs = 0;
  s.lastUsedAt = new Date().toISOString();
  s.lastError = null;
}

function classifyErrorCooldownMs(err: any): { cooldownMs: number; summary: string; isAuthFailure: boolean } {
  const status = Number(err?.status || err?.statusCode || err?.code || 0);
  const msg = String(err?.message || err || 'Unknown upstream error').slice(0, 260);
  if (status === 401 || status === 403 || /api_key_invalid|permission_denied|unauthorized|invalid api key/i.test(msg)) {
    return { cooldownMs: 10 * 60_000, summary: 'Key rejected or unauthorized', isAuthFailure: true };
  }
  if (status === 404 || /no longer available|not found|does not exist/i.test(msg)) {
    return { cooldownMs: 60 * 60_000, summary: 'Model unavailable for this key', isAuthFailure: false };
  }
  if (status === 429 || /resource_exhausted|rate.?limit|quota|too many requests|credit|insufficient_quota/i.test(msg)) {
    // Daily free-tier caps (e.g. "limit: 20 requests per day") should stay cooled down longer so healthy models respond instantly
    if (/per\s*day|daily|18h|24h|retry in \d+h/i.test(msg)) {
      return { cooldownMs: 30 * 60_000, summary: 'Daily model quota reached — routed to another model', isAuthFailure: false };
    }
    return { cooldownMs: 60_000, summary: 'Rate limited — routed to another model', isAuthFailure: false };
  }
  if (status >= 500 || /timeout|overloaded|unavailable|econnreset|fetch failed|network/i.test(msg)) {
    return { cooldownMs: 20_000, summary: 'Temporarily unavailable', isAuthFailure: false };
  }
  return { cooldownMs: 10_000, summary: msg, isAuthFailure: false };
}

function markFailure(id: string, err: any): { isAuthFailure: boolean } {
  const s = getStats(id);
  const { cooldownMs, summary, isAuthFailure } = classifyErrorCooldownMs(err);
  s.cooldownUntilMs = Date.now() + cooldownMs;
  s.lastError = summary;
  return { isAuthFailure };
}

const DEFAULT_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
  'gemini-2.5-flash',
  'gemini-helium'
];

function getModelSlotId(keyId: string, model: string): string {
  return `${keyId}::${model}`;
}

function getOrderedModelsForKey(keyId: string, models: string[]): string[] {
  const healthy = models.filter((m) => !isInCooldown(getModelSlotId(keyId, m)));
  const cooling = models.filter((m) => isInCooldown(getModelSlotId(keyId, m)));
  return [...healthy, ...cooling];
}

function hashKeyFingerprint(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex').slice(0, 10);
}

function isSafeHttpsEndpoint(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host === '169.254.169.254' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function getGeminiApiKeyPool(): Array<{ id: string; key: string; envLabel: string }> {
  const candidates: Array<{ envLabel: string; raw?: string }> = [
    { envLabel: 'GEMINI_API_KEY', raw: process.env.GEMINI_API_KEY },
    { envLabel: 'GOOGLE_API_KEY', raw: process.env.GOOGLE_API_KEY },
    { envLabel: 'GOOGLE_GEMINI_API_KEY', raw: process.env.GOOGLE_GEMINI_API_KEY },
    { envLabel: 'API_KEY', raw: process.env.API_KEY },
    { envLabel: 'GEMINI_API_KEY_2', raw: process.env.GEMINI_API_KEY_2 },
    { envLabel: 'GEMINI_API_KEY_3', raw: process.env.GEMINI_API_KEY_3 },
    { envLabel: 'GEMINI_API_KEY_BACKUP', raw: process.env.GEMINI_API_KEY_BACKUP }
  ];

  const multi = (process.env.GEMINI_API_KEYS || '').split(/[,;\n]+/);
  multi.forEach((entry, idx) => {
    candidates.push({ envLabel: `GEMINI_API_KEYS[${idx + 1}]`, raw: entry });
  });

  const seen = new Set<string>();
  const pool: Array<{ id: string; key: string; envLabel: string }> = [];
  for (const c of candidates) {
    const clean = String(c.raw || '').trim();
    if (clean.length < 10) continue;
    if (/^your_|placeholder|example/i.test(clean)) continue;
    if (seen.has(clean)) continue;
    seen.add(clean);
    pool.push({
      id: `gemini_${hashKeyFingerprint(clean)}`,
      key: clean,
      envLabel: c.envLabel
    });
  }
  return pool;
}

function getOrderedGeminiKeys() {
  const pool = getGeminiApiKeyPool();
  if (pool.length <= 1) return pool;
  const start = geminiRoundRobinIndex % pool.length;
  geminiRoundRobinIndex = (geminiRoundRobinIndex + 1) % pool.length;
  const rotated = [...pool.slice(start), ...pool.slice(0, start)];
  const healthy = rotated.filter((k) => !isInCooldown(k.id));
  const cooling = rotated.filter((k) => isInCooldown(k.id));
  return [...healthy, ...cooling];
}

export function createAvailableGeminiClient(options: { apiVersion?: string } = {}): {
  ai: GoogleGenAI;
  keyId: string;
  apiKey: string;
} | null {
  const keys = getOrderedGeminiKeys();
  if (keys.length === 0) return null;
  const chosen = keys[0];
  return {
    ai: new GoogleGenAI({
      apiKey: chosen.key,
      ...(options.apiVersion ? { apiVersion: options.apiVersion } : {}),
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    }),
    keyId: chosen.id,
    apiKey: chosen.key
  };
}

export function markGeminiKeyError(keyId: string, err: any): void {
  if (!keyId) return;
  const info = classifyErrorCooldownMs(err);
  // Only cool down the entire key for Live Voice / shared helpers if the key itself is rejected (401/403).
  // Per-model 429s must NOT block unrelated models like gemini-4-live!
  if (info.isAuthFailure) {
    markFailure(keyId, err);
  }
}

export function markGeminiKeyHealthy(keyId: string): void {
  if (!keyId) return;
  markSuccess(keyId);
}

function getOpenAiCompatibleProviders(): ExternalOpenAiProvider[] {
  const providers: ExternalOpenAiProvider[] = [];
  const push = (
    id: string,
    label: string,
    apiKey: string | undefined,
    endpoint: string,
    model: string,
    supportsVision: boolean,
    extraHeaders?: Record<string, string>
  ) => {
    const cleanKey = String(apiKey || '').trim();
    if (cleanKey.length < 10 || /^your_|placeholder/i.test(cleanKey)) return;
    if (!isSafeHttpsEndpoint(endpoint)) return;
    providers.push({ id, label, apiKey: cleanKey, endpoint, model: model.trim(), supportsVision, extraHeaders });
  };

  push(
    'openai',
    'OpenAI',
    process.env.OPENAI_API_KEY,
    process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1/chat/completions',
    process.env.OPENAI_MODEL || 'gpt-4o-mini',
    true
  );
  push(
    'groq',
    'Groq',
    process.env.GROQ_API_KEY,
    'https://api.groq.com/openai/v1/chat/completions',
    process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    false
  );
  push(
    'openrouter',
    'OpenRouter',
    process.env.OPENROUTER_API_KEY,
    'https://openrouter.ai/api/v1/chat/completions',
    process.env.OPENROUTER_MODEL || 'google/gemini-2.5-flash',
    true,
    { 'X-Title': 'Vixora Autonomous Agent' }
  );
  push(
    'deepseek',
    'DeepSeek',
    process.env.DEEPSEEK_API_KEY,
    'https://api.deepseek.com/v1/chat/completions',
    process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    false
  );
  push(
    'mistral',
    'Mistral',
    process.env.MISTRAL_API_KEY,
    'https://api.mistral.ai/v1/chat/completions',
    process.env.MISTRAL_MODEL || 'mistral-small-latest',
    false
  );
  push(
    'together',
    'Together AI',
    process.env.TOGETHER_API_KEY,
    'https://api.together.xyz/v1/chat/completions',
    process.env.TOGETHER_MODEL || 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    false
  );
  push(
    'xai',
    'xAI Grok',
    process.env.XAI_API_KEY,
    'https://api.x.ai/v1/chat/completions',
    process.env.XAI_MODEL || 'grok-2-latest',
    false
  );
  push(
    'fireworks',
    'Fireworks AI',
    process.env.FIREWORKS_API_KEY,
    'https://api.fireworks.ai/inference/v1/chat/completions',
    process.env.FIREWORKS_MODEL || 'accounts/fireworks/models/llama-v3p3-70b-instruct',
    false
  );
  push(
    'cerebras',
    'Cerebras',
    process.env.CEREBRAS_API_KEY,
    'https://api.cerebras.ai/v1/chat/completions',
    process.env.CEREBRAS_MODEL || 'llama-3.3-70b',
    false
  );

  const customBase = String(process.env.CUSTOM_AI_BASE_URL || '').trim().replace(/\/+$/, '');
  const customKey = String(process.env.CUSTOM_AI_API_KEY || '').trim();
  if (customBase && customKey) {
    const endpoint = /\/chat\/completions$/i.test(customBase)
      ? customBase
      : `${customBase}/chat/completions`;
    push(
      'custom',
      'Custom OpenAI-Compatible API',
      customKey,
      endpoint,
      process.env.CUSTOM_AI_MODEL || 'gpt-4o-mini',
      true
    );
  }

  return providers;
}

function getAnthropicConfig(): { id: string; label: string; apiKey: string; model: string } | null {
  const apiKey = String(process.env.ANTHROPIC_API_KEY || '').trim();
  if (apiKey.length < 10 || /^your_|placeholder/i.test(apiKey)) return null;
  return {
    id: 'anthropic',
    label: 'Anthropic Claude',
    apiKey,
    model: String(process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-latest').trim()
  };
}

export function getAvailableAiProviders(): ProviderHealthSummary[] {
  const summaries: ProviderHealthSummary[] = [];

  const geminiPool = getGeminiApiKeyPool();
  if (geminiPool.length > 0) {
    const anyAvailable = geminiPool.some(
      (k) => !isInCooldown(k.id) && DEFAULT_GEMINI_MODELS.some((m) => !isInCooldown(getModelSlotId(k.id, m)))
    );
    const latestStats = geminiPool.map((k) => getStats(k.id));
    const lastUsed = latestStats
      .map((s) => s.lastUsedAt)
      .filter((x): x is string => Boolean(x))
      .sort()
      .pop() || null;
    const activeDefaultModel =
      DEFAULT_GEMINI_MODELS.find((m) => geminiPool.some((k) => !isInCooldown(getModelSlotId(k.id, m)))) ||
      DEFAULT_GEMINI_MODELS[0];
    const soonestCooldown = anyAvailable
      ? null
      : new Date(
          Math.min(
            ...geminiPool.flatMap((k) => DEFAULT_GEMINI_MODELS.map((m) => getStats(getModelSlotId(k.id, m)).cooldownUntilMs))
          )
        ).toISOString();
    summaries.push({
      id: 'gemini',
      label: 'Google Gemini Pool',
      kind: 'gemini',
      configured: true,
      keyCount: geminiPool.length,
      defaultModel: activeDefaultModel,
      available: anyAvailable,
      cooldownUntil: soonestCooldown,
      lastUsedAt: lastUsed,
      lastError: anyAvailable ? null : latestStats.find((s) => s.lastError)?.lastError || null
    });
  } else {
    summaries.push({
      id: 'gemini',
      label: 'Google Gemini Pool',
      kind: 'gemini',
      configured: false,
      keyCount: 0,
      defaultModel: DEFAULT_GEMINI_MODELS[0],
      available: false,
      cooldownUntil: null,
      lastUsedAt: null,
      lastError: 'Not configured'
    });
  }

  for (const p of getOpenAiCompatibleProviders()) {
    const s = getStats(p.id);
    const cool = isInCooldown(p.id);
    summaries.push({
      id: p.id,
      label: p.label,
      kind: 'openai-compatible',
      configured: true,
      keyCount: 1,
      defaultModel: p.model,
      available: !cool,
      cooldownUntil: cool ? new Date(s.cooldownUntilMs).toISOString() : null,
      lastUsedAt: s.lastUsedAt,
      lastError: s.lastError
    });
  }

  const anthropic = getAnthropicConfig();
  if (anthropic) {
    const s = getStats(anthropic.id);
    const cool = isInCooldown(anthropic.id);
    summaries.push({
      id: anthropic.id,
      label: anthropic.label,
      kind: 'anthropic',
      configured: true,
      keyCount: 1,
      defaultModel: anthropic.model,
      available: !cool,
      cooldownUntil: cool ? new Date(s.cooldownUntilMs).toISOString() : null,
      lastUsedAt: s.lastUsedAt,
      lastError: s.lastError
    });
  }

  return summaries;
}

function extractJsonObject(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '{}';
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) return trimmed.slice(start, end + 1);
  return trimmed;
}

async function fetchJsonWithTimeout(url: string, init: RequestInit, timeoutMs = 28_000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: controller.signal });
    const text = await res.text();
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : {};
    } catch {
      json = { raw: text };
    }
    if (!res.ok) {
      const err: any = new Error(json?.error?.message || json?.message || `HTTP ${res.status} from upstream AI provider`);
      err.status = res.status;
      throw err;
    }
    return json;
  } finally {
    clearTimeout(timer);
  }
}

export async function generateRoutedTextOrJson(req: RoutedTextRequest): Promise<RoutedTextResponse> {
  const errors: string[] = [];
  const geminiModels =
    req.preferredGeminiModels && req.preferredGeminiModels.length > 0
      ? req.preferredGeminiModels
      : DEFAULT_GEMINI_MODELS;

  // 1. Gemini key pool + per-model failover (a 429 on one model never blocks other healthy models!)
  const geminiKeys = getOrderedGeminiKeys();
  for (const keyEntry of geminiKeys) {
    const ai = new GoogleGenAI({
      apiKey: keyEntry.key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
    const orderedModels = getOrderedModelsForKey(keyEntry.id, geminiModels);
    for (const model of orderedModels) {
      const slotId = getModelSlotId(keyEntry.id, model);
      try {
        const inputPayload: any = req.image
          ? [
              { type: 'text', text: req.prompt },
              { type: 'image', data: req.image.data, mime_type: req.image.mimeType }
            ]
          : req.prompt;

        const payload: any = {
          model,
          input: inputPayload,
          store: false
        };
        if (req.systemInstruction) payload.system_instruction = req.systemInstruction;
        if (req.thinkingLevel && model !== 'gemini-3.5-flash-lite' && !/^gemini-2\.5/i.test(model)) {
          payload.generation_config = { thinking_level: req.thinkingLevel };
        }
        if (req.jsonSchema) {
          payload.response_format = {
            type: 'text',
            mime_type: 'application/json',
            schema: req.jsonSchema
          };
        } else if (req.expectJson) {
          payload.response_format = {
            type: 'text',
            mime_type: 'application/json'
          };
        }

        const interaction: any = await ai.interactions.create(payload);
        let text = String(interaction?.output_text || '').trim();
        if (!text) continue;
        if (req.expectJson || req.jsonSchema) {
          text = extractJsonObject(text);
          JSON.parse(text);
        }
        markSuccess(keyEntry.id);
        markSuccess(slotId);
        return {
          text,
          providerId: 'gemini',
          providerLabel: `Gemini (${keyEntry.envLabel})`,
          model
        };
      } catch (err: any) {
        errors.push(`gemini/${model}: ${String(err?.message || err).slice(0, 90)}`);
        const { isAuthFailure } = markFailure(slotId, err);
        if (isAuthFailure) {
          markFailure(keyEntry.id, err);
          break; // Key itself is rejected — move straight to next API key / external provider
        }
        // Per-model 429 / 404 / 5xx — keep going to the next healthy Gemini model!
      }
    }
  }

  // 2. OpenAI-compatible external API keys (healthy ones first)
  const openAiList = getOpenAiCompatibleProviders();
  const orderedOpenAi = [
    ...openAiList.filter((p) => !isInCooldown(p.id)),
    ...openAiList.filter((p) => isInCooldown(p.id))
  ];
  for (const p of orderedOpenAi) {
    try {
      const messages: any[] = [];
      const sysParts: string[] = [];
      if (req.systemInstruction) sysParts.push(req.systemInstruction);
      if (req.jsonSchema || req.expectJson) {
        sysParts.push(
          `Return ONLY strictly valid JSON${req.jsonSchema ? ` matching this schema: ${JSON.stringify(req.jsonSchema)}` : ''}. Do not include markdown fences or extra commentary.`
        );
      }
      if (sysParts.length > 0) {
        messages.push({ role: 'system', content: sysParts.join('\n\n') });
      }
      if (req.image && p.supportsVision) {
        messages.push({
          role: 'user',
          content: [
            { type: 'text', text: req.prompt },
            { type: 'image_url', image_url: { url: `data:${req.image.mimeType};base64,${req.image.data}` } }
          ]
        });
      } else {
        messages.push({ role: 'user', content: req.prompt });
      }

      const body: Record<string, any> = {
        model: p.model,
        messages
      };
      if (req.jsonSchema || req.expectJson) {
        body.response_format = { type: 'json_object' };
      }
      if (req.maxOutputTokens) body.max_tokens = req.maxOutputTokens;

      const data = await fetchJsonWithTimeout(p.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${p.apiKey}`,
          ...(p.extraHeaders || {})
        },
        body: JSON.stringify(body)
      });

      let text = String(data?.choices?.[0]?.message?.content || '').trim();
      if (!text) continue;
      if (req.expectJson || req.jsonSchema) {
        text = extractJsonObject(text);
        JSON.parse(text);
      }
      markSuccess(p.id);
      return { text, providerId: p.id, providerLabel: p.label, model: p.model };
    } catch (err: any) {
      markFailure(p.id, err);
      errors.push(`${p.id}: ${String(err?.message || err).slice(0, 90)}`);
    }
  }

  // 3. Anthropic Claude fallback
  const anthropic = getAnthropicConfig();
  if (anthropic) {
    try {
      const sysParts: string[] = [];
      if (req.systemInstruction) sysParts.push(req.systemInstruction);
      if (req.jsonSchema || req.expectJson) {
        sysParts.push(
          `Return ONLY strictly valid JSON${req.jsonSchema ? ` matching this schema: ${JSON.stringify(req.jsonSchema)}` : ''}.`
        );
      }
      const userContent: any[] = [{ type: 'text', text: req.prompt }];
      if (req.image) {
        userContent.push({
          type: 'image',
          source: { type: 'base64', media_type: req.image.mimeType, data: req.image.data }
        });
      }
      const data = await fetchJsonWithTimeout('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': anthropic.apiKey,
          'anthropic-version': '2023-06-01'
        },
        body: JSON.stringify({
          model: anthropic.model,
          max_tokens: req.maxOutputTokens || 1400,
          system: sysParts.join('\n\n') || undefined,
          messages: [{ role: 'user', content: userContent }]
        })
      });
      const rawText = Array.isArray(data?.content)
        ? data.content.filter((c: any) => c?.type === 'text').map((c: any) => c.text).join('\n').trim()
        : '';
      if (rawText) {
        const text = req.expectJson || req.jsonSchema ? extractJsonObject(rawText) : rawText;
        if (req.expectJson || req.jsonSchema) JSON.parse(text);
        markSuccess(anthropic.id);
        return { text, providerId: anthropic.id, providerLabel: anthropic.label, model: anthropic.model };
      }
    } catch (err: any) {
      markFailure(anthropic.id, err);
      errors.push(`anthropic: ${String(err?.message || err).slice(0, 90)}`);
    }
  }

  if (errors.length === 0) {
    throw new Error('No AI API key is configured on the server. Add GEMINI_API_KEY or an external provider key in Settings > Secrets.');
  }
  throw new Error(`All configured AI providers failed or hit limits (${errors.slice(0, 3).join('; ')}).`);
}

export async function runRoutedToolChatTurn(params: {
  userPrompt: string;
  systemInstruction: string;
  tools: RoutedToolDeclaration[];
  executeTool: (name: string, args: Record<string, any>) => Promise<Record<string, any>>;
  onStatus?: (status: string) => void;
  maxRounds?: number;
}): Promise<RoutedToolChatResult> {
  const maxRounds = Math.max(1, Math.min(8, params.maxRounds ?? 6));
  const errors: string[] = [];

  // 1. Try Gemini key pool + per-model failover via Interactions API
  for (const keyEntry of getOrderedGeminiKeys()) {
    const ai = new GoogleGenAI({
      apiKey: keyEntry.key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
    const orderedModels = getOrderedModelsForKey(keyEntry.id, DEFAULT_GEMINI_MODELS);
    for (const model of orderedModels) {
      const slotId = getModelSlotId(keyEntry.id, model);
      try {
        const historyInput: any[] = [
          { type: 'user_input', content: [{ type: 'text', text: params.userPrompt }] }
        ];
        let lastActionBadge: string | null = null;
        let toolsExecuted = 0;
        let finalReply = '';

        for (let round = 0; round < maxRounds; round++) {
          const payload: any = {
            model,
            input: historyInput,
            system_instruction: params.systemInstruction,
            tools: params.tools,
            store: false
          };
          if (model !== 'gemini-3.5-flash-lite' && !/^gemini-2\.5/i.test(model)) {
            payload.generation_config = { thinking_level: 'low' };
          }
          const interaction: any = await ai.interactions.create(payload);
          const steps: any[] = Array.isArray(interaction?.steps) ? interaction.steps : [];
          const fnCalls = steps.filter((s) => s.type === 'function_call');
          if (fnCalls.length === 0) {
            finalReply = String(interaction?.output_text || '').trim();
            break;
          }

          const resultSteps: any[] = [];
          for (const call of fnCalls) {
            const callName = String(call.name || '');
            const callArgs = (call.arguments || {}) as Record<string, any>;
            const badge = callName === 'controlAndroidDevice' ? `Android: ${callArgs.action || 'action'}` : callName;
            lastActionBadge = badge;
            toolsExecuted += 1;
            params.onStatus?.(`Running ${badge}...`);
            let out: Record<string, any>;
            try {
              out = await params.executeTool(callName, callArgs);
            } catch (toolErr: any) {
              out = { ok: false, error: toolErr?.message || 'Action failed.' };
            }
            resultSteps.push({
              type: 'function_result',
              call_id: call.id,
              name: callName,
              result: JSON.stringify(out).slice(0, 6000)
            });
          }
          historyInput.push(...steps, ...resultSteps);
        }

        markSuccess(keyEntry.id);
        markSuccess(slotId);
        return {
          reply: finalReply || (lastActionBadge ? `Done — ran ${lastActionBadge}.` : 'I am ready whenever you need me!'),
          providerId: 'gemini',
          providerLabel: `Gemini (${keyEntry.envLabel})`,
          model,
          lastActionBadge,
          toolsExecuted
        };
      } catch (err: any) {
        errors.push(`gemini/${model}: ${String(err?.message || err).slice(0, 90)}`);
        const { isAuthFailure } = markFailure(slotId, err);
        if (isAuthFailure) {
          markFailure(keyEntry.id, err);
          break;
        }
        // Per-model 429 / 404 / 5xx — try the next healthy Gemini model!
      }
    }
  }

  // 2. Fallback to OpenAI-compatible function calling
  const openAiTools = params.tools.map((t) => ({
    type: 'function',
    function: {
      name: t.name,
      description: t.description,
      parameters: t.parameters
    }
  }));
  const openAiList = getOpenAiCompatibleProviders();
  const orderedOpenAi = [
    ...openAiList.filter((p) => !isInCooldown(p.id)),
    ...openAiList.filter((p) => isInCooldown(p.id))
  ];
  for (const p of orderedOpenAi) {
    try {
      const messages: any[] = [
        { role: 'system', content: params.systemInstruction },
        { role: 'user', content: params.userPrompt }
      ];
      let lastActionBadge: string | null = null;
      let toolsExecuted = 0;
      let finalReply = '';

      for (let round = 0; round < maxRounds; round++) {
        const data = await fetchJsonWithTimeout(p.endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${p.apiKey}`,
            ...(p.extraHeaders || {})
          },
          body: JSON.stringify({
            model: p.model,
            messages,
            tools: openAiTools,
            tool_choice: 'auto'
          })
        });
        const msg = data?.choices?.[0]?.message;
        const toolCalls: any[] = Array.isArray(msg?.tool_calls) ? msg.tool_calls : [];
        if (toolCalls.length === 0) {
          finalReply = String(msg?.content || '').trim();
          break;
        }
        messages.push(msg);
        for (const tc of toolCalls) {
          const callName = String(tc?.function?.name || '');
          let callArgs: Record<string, any> = {};
          try {
            callArgs = tc?.function?.arguments ? JSON.parse(tc.function.arguments) : {};
          } catch {}
          const badge = callName === 'controlAndroidDevice' ? `Android: ${callArgs.action || 'action'}` : callName;
          lastActionBadge = badge;
          toolsExecuted += 1;
          params.onStatus?.(`Running ${badge}...`);
          let out: Record<string, any>;
          try {
            out = await params.executeTool(callName, callArgs);
          } catch (toolErr: any) {
            out = { ok: false, error: toolErr?.message || 'Action failed.' };
          }
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(out).slice(0, 6000)
          });
        }
      }

      markSuccess(p.id);
      return {
        reply: finalReply || (lastActionBadge ? `Done — ran ${lastActionBadge}.` : 'Done!'),
        providerId: p.id,
        providerLabel: p.label,
        model: p.model,
        lastActionBadge,
        toolsExecuted
      };
    } catch (err: any) {
      markFailure(p.id, err);
      errors.push(`${p.id}: ${String(err?.message || err).slice(0, 90)}`);
    }
  }

  // 3. Fallback to Anthropic Claude tool use
  const anthropic = getAnthropicConfig();
  if (anthropic) {
    try {
      const anthropicTools = params.tools.map((t) => ({
        name: t.name,
        description: t.description,
        input_schema: t.parameters
      }));
      const messages: any[] = [{ role: 'user', content: params.userPrompt }];
      let lastActionBadge: string | null = null;
      let toolsExecuted = 0;
      let finalReply = '';

      for (let round = 0; round < maxRounds; round++) {
        const data = await fetchJsonWithTimeout('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': anthropic.apiKey,
            'anthropic-version': '2023-06-01'
          },
          body: JSON.stringify({
            model: anthropic.model,
            max_tokens: 1400,
            system: params.systemInstruction,
            tools: anthropicTools,
            messages
          })
        });
        const blocks: any[] = Array.isArray(data?.content) ? data.content : [];
        const toolUses = blocks.filter((b) => b.type === 'tool_use');
        if (toolUses.length === 0) {
          finalReply = blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
          break;
        }
        messages.push({ role: 'assistant', content: blocks });
        const results: any[] = [];
        for (const tu of toolUses) {
          const callName = String(tu.name || '');
          const callArgs = (tu.input || {}) as Record<string, any>;
          const badge = callName === 'controlAndroidDevice' ? `Android: ${callArgs.action || 'action'}` : callName;
          lastActionBadge = badge;
          toolsExecuted += 1;
          params.onStatus?.(`Running ${badge}...`);
          let out: Record<string, any>;
          try {
            out = await params.executeTool(callName, callArgs);
          } catch (toolErr: any) {
            out = { ok: false, error: toolErr?.message || 'Action failed.' };
          }
          results.push({
            type: 'tool_result',
            tool_use_id: tu.id,
            content: JSON.stringify(out).slice(0, 6000)
          });
        }
        messages.push({ role: 'user', content: results });
      }

      markSuccess(anthropic.id);
      return {
        reply: finalReply || (lastActionBadge ? `Done — ran ${lastActionBadge}.` : 'Done!'),
        providerId: anthropic.id,
        providerLabel: anthropic.label,
        model: anthropic.model,
        lastActionBadge,
        toolsExecuted
      };
    } catch (err: any) {
      markFailure(anthropic.id, err);
      errors.push(`anthropic: ${String(err?.message || err).slice(0, 90)}`);
    }
  }

  throw new Error(
    errors.length > 0
      ? `All available AI APIs hit errors or limits (${errors.slice(0, 3).join('; ')}).`
      : 'No AI API key configured on the server.'
  );
}
