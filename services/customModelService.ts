import fs from 'fs';
import path from 'path';
import type { CustomAiModel, CustomModelDomain, ModelTrainingExample } from '../types';
import { generateContentResilient } from './serverVideoEngine';
import { formatMemoriesForPrompt, recallRelevantMemories, upsertStructuredMemory } from './serverMemoryService';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const MODELS_FILE = path.resolve(DATA_DIR, 'custom-models.json');

const VALID_DOMAINS: CustomModelDomain[] = [
  'general',
  'software_engineering',
  'marketing_pr',
  'education',
  'finance',
  'customer_support',
  'creative_media',
];

const SEED_MODELS: CustomAiModel[] = [
  {
    id: 'model_goodgift_pr',
    slug: 'goodgift-pr-strategist',
    ownerId: 'system',
    name: 'Goodgift Digital PR Strategist',
    tagline: 'Trained PR, social advertising & crisis response model for Goodgift Digital.',
    domain: 'marketing_pr',
    persona: 'Senior PR & Digital Campaign Director at Goodgift Digital',
    systemInstructions:
      'Provide sharp, actionable advertising and public relations strategies tailored for social media platforms, brand reputation, press releases, and measurable campaign KPIs. Always structure output with clear objectives, channel mix, key messages, and execution steps.',
    distilledRules: [
      'Always anchor recommendations to measurable PR and conversion metrics.',
      'Highlight platform-native formats for Instagram, TikTok, LinkedIn, and YouTube.',
      'Keep tone executive, clear, and client-ready.',
    ],
    knowledgeDocs: [
      {
        id: 'doc_ggd_1',
        title: 'Goodgift Digital Agency Pillars',
        content:
          'Goodgift Digital specializes in strategic PR, social media advertising, brand storytelling, influencer activations, and rapid reputation monitoring.',
        updatedAt: new Date().toISOString(),
      },
    ],
    trainingExamples: [
      {
        id: 'ex_ggd_1',
        input: 'Draft a quick launch angle for a new fintech wallet in Lagos.',
        expectedOutput:
          'Campaign Objective: Build trust and drive 10,000 verified wallet signups in 30 days.\nChannel Mix: LinkedIn executive thought leadership, TikTok micro-creator demos, and WhatsApp community ambassador loops.\nCore Message: "Fast, transparent transfers without hidden fees."',
        notes: 'Keep recommendations concise and channel-specific.',
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
    ],
    baseModel: 'gemini-4-hydrogen',
    temperature: 0.45,
    voicePersona: 'Kore',
    useGlobalMemory: true,
    isPublished: true,
    trainingIterations: 1,
    readinessScore: 84,
    invokeCount: 0,
    trainedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'model_cloudrun_architect',
    slug: 'cloud-run-architect',
    ownerId: 'system',
    name: 'Cloud Run Full-Stack Architect',
    tagline: 'Builds production Node.js, Express, React & Firestore apps sized for Google Cloud Run.',
    domain: 'software_engineering',
    persona: 'Principal Cloud Run & Full-Stack TypeScript Architect',
    systemInstructions:
      'Design and build scalable web applications targeting Google Cloud Run on port 3000 with Express backends, React/Tailwind frontends, zero hardcoded client secrets, and structured Firestore/disk persistence.',
    distilledRules: [
      'Always listen on 0.0.0.0 and process.env.PORT || 3000.',
      'Keep API keys exclusively in server-side environment variables.',
      'Prefer stateless HTTP/REST handlers with clean JSON error responses.',
    ],
    knowledgeDocs: [],
    trainingExamples: [],
    baseModel: 'gemini-4-hydrogen',
    temperature: 0.3,
    voicePersona: 'Fenrir',
    useGlobalMemory: true,
    isPublished: true,
    trainingIterations: 1,
    readinessScore: 80,
    invokeCount: 0,
    trainedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

let modelCache: CustomAiModel[] | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function slugifyModel(name: string): string {
  return (
    String(name || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 48) || `model-${Date.now().toString(36)}`
  );
}

function computeReadinessScore(m: Partial<CustomAiModel>): number {
  let score = 30;
  if ((m.systemInstructions || '').trim().length >= 40) score += 20;
  if ((m.persona || '').trim().length >= 10) score += 10;
  const exCount = Array.isArray(m.trainingExamples) ? m.trainingExamples.length : 0;
  score += Math.min(20, exCount * 7);
  const docCount = Array.isArray(m.knowledgeDocs) ? m.knowledgeDocs.length : 0;
  score += Math.min(10, docCount * 5);
  const ruleCount = Array.isArray(m.distilledRules) ? m.distilledRules.length : 0;
  score += Math.min(10, ruleCount * 3);
  return Math.min(100, score);
}

function readDiskModels(): CustomAiModel[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(MODELS_FILE)) {
      fs.writeFileSync(MODELS_FILE, JSON.stringify(SEED_MODELS, null, 2), 'utf-8');
      return [...SEED_MODELS];
    }
    const raw = fs.readFileSync(MODELS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...SEED_MODELS];
  } catch (err) {
    console.warn('[CustomModelService] Failed reading models store:', err);
    return [...SEED_MODELS];
  }
}

function writeDiskModels(models: CustomAiModel[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(MODELS_FILE, JSON.stringify(models, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[CustomModelService] Failed writing models store:', err);
  }
}

function getStore(): CustomAiModel[] {
  if (modelCache === null) {
    modelCache = readDiskModels();
  }
  return modelCache;
}

function setStore(models: CustomAiModel[]): void {
  modelCache = models;
  writeDiskModels(models);
}

export function listCustomModels(onlyPublished = false): CustomAiModel[] {
  const list = onlyPublished ? getStore().filter((m) => m.isPublished) : [...getStore()];
  return list.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function getCustomModel(idOrSlug: string): CustomAiModel | null {
  const key = String(idOrSlug || '').trim().toLowerCase();
  if (!key) return null;
  return (
    getStore().find(
      (m) =>
        m.id.toLowerCase() === key ||
        m.slug.toLowerCase() === key ||
        m.name.toLowerCase() === key
    ) || null
  );
}

export function createCustomModel(input: {
  name: string;
  slug?: string;
  tagline?: string;
  domain?: string;
  persona?: string;
  systemInstructions: string;
  baseModel?: string;
  temperature?: number;
  voicePersona?: string;
  useGlobalMemory?: boolean;
  isPublished?: boolean;
  knowledgeDocs?: Array<{ title: string; content: string }>;
  trainingExamples?: Array<{ input: string; expectedOutput: string; notes?: string }>;
  ownerId?: string;
}): CustomAiModel {
  const now = new Date().toISOString();
  const store = [...getStore()];
  const name = String(input.name || '').trim().slice(0, 100);
  if (!name) throw new Error('Model name is required.');

  const baseSlug = slugifyModel(input.slug || name);
  let slug = baseSlug;
  let suffix = 2;
  while (store.some((m) => m.slug.toLowerCase() === slug.toLowerCase())) {
    slug = `${baseSlug}-${suffix++}`;
  }

  const domain: CustomModelDomain = VALID_DOMAINS.includes(input.domain as CustomModelDomain)
    ? (input.domain as CustomModelDomain)
    : 'general';

  const knowledgeDocs = (Array.isArray(input.knowledgeDocs) ? input.knowledgeDocs : [])
    .filter((d) => d?.title && d?.content)
    .map((d, idx) => ({
      id: `doc_${Date.now().toString(36)}_${idx}`,
      title: String(d.title).trim().slice(0, 140),
      content: String(d.content).trim().slice(0, 8000),
      updatedAt: now,
    }));

  const trainingExamples: ModelTrainingExample[] = (
    Array.isArray(input.trainingExamples) ? input.trainingExamples : []
  )
    .filter((ex) => ex?.input && ex?.expectedOutput)
    .map((ex, idx) => ({
      id: `ex_${Date.now().toString(36)}_${idx}`,
      input: String(ex.input).trim().slice(0, 2000),
      expectedOutput: String(ex.expectedOutput).trim().slice(0, 4000),
      notes: ex.notes ? String(ex.notes).trim().slice(0, 500) : undefined,
      source: 'manual',
      createdAt: now,
    }));

  const model: CustomAiModel = {
    id: `model_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    slug,
    ownerId: input.ownerId || 'creator',
    name,
    tagline: String(input.tagline || `Custom ${domain.replace('_', ' ')} AI model trained inside Vixora`).trim().slice(0, 200),
    domain,
    persona: String(input.persona || `${name} Specialist Assistant`).trim().slice(0, 200),
    systemInstructions: String(input.systemInstructions || 'Be accurate, structured, practical, and helpful.').trim().slice(0, 8000),
    distilledRules: [],
    knowledgeDocs,
    trainingExamples,
    baseModel: String(input.baseModel || 'gemini-4-hydrogen').trim(),
    temperature: typeof input.temperature === 'number' ? Math.max(0, Math.min(1.5, input.temperature)) : 0.4,
    voicePersona: String(input.voicePersona || 'Kore').trim(),
    useGlobalMemory: input.useGlobalMemory !== false,
    isPublished: Boolean(input.isPublished),
    trainingIterations: 0,
    readinessScore: 0,
    invokeCount: 0,
    createdAt: now,
    updatedAt: now,
  };
  model.readinessScore = computeReadinessScore(model);

  store.unshift(model);
  setStore(store);
  return model;
}

export function updateCustomModel(idOrSlug: string, patch: Partial<CustomAiModel>): CustomAiModel {
  const store = [...getStore()];
  const idx = store.findIndex(
    (m) => m.id === idOrSlug || m.slug.toLowerCase() === idOrSlug.toLowerCase()
  );
  if (idx === -1) throw new Error('Custom AI model not found.');

  const existing = store[idx];
  const now = new Date().toISOString();
  const next: CustomAiModel = {
    ...existing,
    ...patch,
    id: existing.id,
    slug: patch.slug ? slugifyModel(patch.slug) : existing.slug,
    domain:
      patch.domain && VALID_DOMAINS.includes(patch.domain as CustomModelDomain)
        ? (patch.domain as CustomModelDomain)
        : existing.domain,
    temperature:
      typeof patch.temperature === 'number'
        ? Math.max(0, Math.min(1.5, patch.temperature))
        : existing.temperature,
    updatedAt: now,
  };
  next.readinessScore = computeReadinessScore(next);
  store[idx] = next;
  setStore(store);
  return next;
}

export function deleteCustomModel(id: string): boolean {
  const store = getStore();
  const next = store.filter((m) => m.id !== id && m.slug.toLowerCase() !== id.toLowerCase());
  if (next.length === store.length) return false;
  setStore(next);
  return true;
}

export function publishCustomModel(idOrSlug: string, publish: boolean): CustomAiModel {
  return updateCustomModel(idOrSlug, { isPublished: publish });
}

export async function trainCustomModel(
  idOrSlug: string,
  payload: {
    examples?: Array<{ input: string; expectedOutput: string; notes?: string; source?: 'manual' | 'correction' | 'imported' }>;
    knowledgeDocs?: Array<{ title: string; content: string }>;
    feedbackCorrection?: { userPrompt: string; badOutput?: string; expectedOutput: string; lessonRule?: string };
    systemInstructions?: string;
    runAiDistillation?: boolean;
  }
): Promise<{ model: CustomAiModel; trainingSummary: string }> {
  const existing = getCustomModel(idOrSlug);
  if (!existing) throw new Error('Custom AI model not found.');

  const now = new Date().toISOString();
  const nextExamples = [...(existing.trainingExamples || [])];
  const nextDocs = [...(existing.knowledgeDocs || [])];
  const nextRules = [...(existing.distilledRules || [])];

  if (Array.isArray(payload.examples)) {
    for (const ex of payload.examples) {
      if (!ex?.input?.trim() || !ex?.expectedOutput?.trim()) continue;
      nextExamples.unshift({
        id: `ex_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        input: ex.input.trim().slice(0, 2000),
        expectedOutput: ex.expectedOutput.trim().slice(0, 4000),
        notes: ex.notes?.trim().slice(0, 500),
        source: ex.source || 'manual',
        createdAt: now,
      });
    }
  }

  if (Array.isArray(payload.knowledgeDocs)) {
    for (const d of payload.knowledgeDocs) {
      if (!d?.title?.trim() || !d?.content?.trim()) continue;
      nextDocs.unshift({
        id: `doc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
        title: d.title.trim().slice(0, 140),
        content: d.content.trim().slice(0, 8000),
        updatedAt: now,
      });
    }
  }

  if (payload.feedbackCorrection?.expectedOutput?.trim()) {
    const fc = payload.feedbackCorrection;
    nextExamples.unshift({
      id: `ex_corr_${Date.now().toString(36)}`,
      input: fc.userPrompt.trim().slice(0, 2000),
      expectedOutput: fc.expectedOutput.trim().slice(0, 4000),
      notes: fc.lessonRule || 'Learned from interactive correction feedback.',
      source: 'correction',
      createdAt: now,
    });
    if (fc.lessonRule?.trim()) {
      nextRules.unshift(fc.lessonRule.trim().slice(0, 260));
    }
    try {
      upsertStructuredMemory({
        category: 'learned_lessons',
        title: `${existing.name}: Feedback Rule`,
        content: fc.lessonRule?.trim() || `For prompts like "${fc.userPrompt.slice(0, 80)}", respond like: ${fc.expectedOutput.slice(0, 180)}`,
        tags: ['custom-model', existing.slug, existing.domain],
        source: 'model_training',
        importance: 'medium',
      });
    } catch {}
  }

  let distilledRules = Array.from(new Set(nextRules)).slice(0, 14);
  let refinedInstructions = payload.systemInstructions?.trim() || existing.systemInstructions;
  let trainingSummary = `Saved ${nextExamples.length} training examples and ${nextDocs.length} knowledge docs.`;

  if (payload.runAiDistillation !== false && (nextExamples.length > 0 || nextDocs.length > 0)) {
    try {
      const distillPrompt = `You are an AI Model Alignment & Training Compiler.
Analyze this custom AI model's specification, training examples, and knowledge docs. Distill crisp, high-signal behavioral rules and optionally tighten the system instructions without losing any domain requirements.

MODEL NAME: ${existing.name}
DOMAIN: ${existing.domain}
PERSONA: ${existing.persona}
CURRENT INSTRUCTIONS:
${refinedInstructions}

TRAINING EXAMPLES (${nextExamples.length}):
${nextExamples
  .slice(0, 8)
  .map(
    (e, i) =>
      `Example ${i + 1}:\nInput: ${e.input}\nExpected Output: ${e.expectedOutput}${e.notes ? `\nNote: ${e.notes}` : ''}`
  )
  .join('\n\n')}

KNOWLEDGE DOCS (${nextDocs.length}):
${nextDocs
  .slice(0, 5)
  .map((d) => `- ${d.title}: ${d.content.slice(0, 500)}`)
  .join('\n')}

Return strict JSON:
{
  "distilledRules": ["5 to 8 concise imperative rules capturing tone, formatting, domain accuracy, and corrections"],
  "compiledSummary": "1-2 sentence summary of what the model learned in this training cycle"
}`;

      const res = await generateContentResilient({
        model: 'gemini-3.1-flash-lite',
        contents: distillPrompt,
        config: { responseMimeType: 'application/json', temperature: 0.2 },
      });
      const cleaned = (res.text || '')
        .replace(/^```json\s*/i, '')
        .replace(/^```\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed?.distilledRules)) {
        distilledRules = Array.from(
          new Set([...parsed.distilledRules.map((r: any) => String(r).trim()).filter(Boolean), ...distilledRules])
        ).slice(0, 12);
      }
      if (parsed?.compiledSummary) {
        trainingSummary = String(parsed.compiledSummary).trim();
      }
    } catch (err: any) {
      trainingSummary += ` (Rule distillation note: ${err?.message || 'saved locally'})`;
    }
  }

  const updated = updateCustomModel(existing.id, {
    systemInstructions: refinedInstructions,
    trainingExamples: nextExamples.slice(0, 50),
    knowledgeDocs: nextDocs.slice(0, 20),
    distilledRules,
    trainingIterations: (existing.trainingIterations || 0) + 1,
    trainedAt: now,
  });

  return { model: updated, trainingSummary };
}

export async function invokeCustomModel(params: {
  idOrSlug: string;
  prompt: string;
  history?: Array<{ role: 'user' | 'model'; text: string }>;
  data?: Record<string, any>;
  useMemory?: boolean;
}): Promise<{
  model: CustomAiModel;
  output: string;
  latencyMs: number;
  baseModelUsed: string;
  memoriesApplied: number;
}> {
  const model = getCustomModel(params.idOrSlug);
  if (!model) {
    throw new Error(`Custom AI model "${params.idOrSlug}" not found.`);
  }
  const userPrompt = String(params.prompt || '').trim();
  if (!userPrompt) {
    throw new Error('Prompt is required.');
  }

  const startedAt = Date.now();
  const shouldUseMemory = params.useMemory !== undefined ? params.useMemory : model.useGlobalMemory;
  const relevantMemories = shouldUseMemory ? recallRelevantMemories(`${model.domain} ${userPrompt}`, 6) : [];

  const fewShotSection =
    model.trainingExamples.length > 0
      ? `\nTRAINED FEW-SHOT EXAMPLES (FOLLOW THIS STYLE & ACCURACY):\n${model.trainingExamples
          .slice(0, 6)
          .map(
            (ex, idx) =>
              `[${idx + 1}] User: ${ex.input}\nExpected Response: ${ex.expectedOutput}${
                ex.notes ? `\nGuidance: ${ex.notes}` : ''
              }`
          )
          .join('\n\n')}`
      : '';

  const docsSection =
    model.knowledgeDocs.length > 0
      ? `\nATTACHED KNOWLEDGE BASE:\n${model.knowledgeDocs
          .slice(0, 6)
          .map((d) => `### ${d.title}\n${d.content.slice(0, 1800)}`)
          .join('\n\n')}`
      : '';

  const rulesSection =
    model.distilledRules.length > 0
      ? `\nDISTILLED TRAINING RULES:\n${model.distilledRules.map((r, i) => `${i + 1}. ${r}`).join('\n')}`
      : '';

  const memorySection =
    relevantMemories.length > 0
      ? `\nRELEVANT VIXORA STRUCTURED MEMORY:\n${formatMemoriesForPrompt(relevantMemories)}`
      : '';

  const systemInstruction = `You are "${model.name}" — ${model.persona}.
Domain: ${model.domain}

PRIMARY SYSTEM INSTRUCTIONS:
${model.systemInstructions}
${rulesSection}
${docsSection}
${fewShotSection}
${memorySection}

Deliver clear, accurate, domain-expert answers aligned with your training examples and rules.`;

  const contents: any[] = [];
  if (Array.isArray(params.history)) {
    for (const h of params.history.slice(-12)) {
      if (!h?.text?.trim()) continue;
      contents.push({
        role: h.role === 'model' ? 'model' : 'user',
        parts: [{ text: h.text }],
      });
    }
  }
  const fullPrompt =
    params.data && Object.keys(params.data).length > 0
      ? `${userPrompt}\n\nStructured Input Data:\n${JSON.stringify(params.data, null, 2)}`
      : userPrompt;
  contents.push({ role: 'user', parts: [{ text: fullPrompt }] });

  const response = await generateContentResilient({
    model: model.baseModel || 'gemini-4-hydrogen',
    contents,
    config: {
      systemInstruction,
      temperature: model.temperature ?? 0.4,
    },
  });

  const output = (response.text || '').trim();
  const latencyMs = Date.now() - startedAt;

  updateCustomModel(model.id, {
    invokeCount: (model.invokeCount || 0) + 1,
  });

  return {
    model: getCustomModel(model.id) || model,
    output,
    latencyMs,
    baseModelUsed: model.baseModel || 'gemini-4-hydrogen',
    memoriesApplied: relevantMemories.length,
  };
}
