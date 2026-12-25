import fs from 'fs';
import path from 'path';
import type { McpServerConfig, McpToolSpec } from '../types';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const MCP_SERVERS_FILE = path.resolve(DATA_DIR, 'mcp-servers.json');

let mcpCache: McpServerConfig[] | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDiskMcp(): McpServerConfig[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(MCP_SERVERS_FILE)) return [];
    const raw = fs.readFileSync(MCP_SERVERS_FILE, 'utf-8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[McpService] Failed reading MCP servers file:', err);
    return [];
  }
}

function writeDiskMcp(servers: McpServerConfig[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(MCP_SERVERS_FILE, JSON.stringify(servers, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[McpService] Failed writing MCP servers file:', err);
  }
}

function getStore(): McpServerConfig[] {
  if (mcpCache === null) {
    mcpCache = readDiskMcp();
  }
  return mcpCache;
}

function setStore(servers: McpServerConfig[]): void {
  mcpCache = servers;
  writeDiskMcp(servers);
}

export function validateMcpUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) throw new Error('MCP server URL is required.');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('MCP server URL must be a valid http:// or https:// URL.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// MCP server URLs are supported.');
  }
  // Block cloud metadata endpoints for basic SSRF protection
  const host = parsed.hostname.toLowerCase();
  if (host === '169.254.169.254' || host === 'metadata.google.internal') {
    throw new Error('Metadata service URLs are not allowed.');
  }
  return parsed.toString();
}

function parseHeaders(headersJson?: string, headersObj?: Record<string, string>): Record<string, string> {
  const result: Record<string, string> = {};
  if (headersObj && typeof headersObj === 'object') {
    for (const [k, v] of Object.entries(headersObj)) {
      if (k && typeof v === 'string' && v.trim()) {
        result[k.trim()] = v.trim();
      }
    }
  } else if (headersJson && headersJson.trim()) {
    try {
      const parsed = JSON.parse(headersJson);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (k && v !== undefined && v !== null) {
            result[String(k).trim()] = String(v).trim();
          }
        }
      }
    } catch {
      // ignore invalid JSON headers string
    }
  }
  return result;
}

export function sanitizeMcpServerForClient(server: McpServerConfig): McpServerConfig {
  const hasHeaders = Boolean(server.headersJson && server.headersJson.trim() && server.headersJson.trim() !== '{}');
  let maskedHeaders = '';
  if (hasHeaders) {
    try {
      const parsed = JSON.parse(server.headersJson || '{}');
      const masked: Record<string, string> = {};
      for (const k of Object.keys(parsed)) {
        masked[k] = '••••••••';
      }
      maskedHeaders = JSON.stringify(masked);
    } catch {
      maskedHeaders = '{"Authorization":"••••••••"}';
    }
  }
  return {
    ...server,
    headersJson: maskedHeaders,
  };
}

export function listMcpServers(includeRawHeaders = false): McpServerConfig[] {
  const items = [...getStore()].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  return includeRawHeaders ? items : items.map(sanitizeMcpServerForClient);
}

export function getMcpServer(idOrNameOrUrl: string): McpServerConfig | null {
  const key = String(idOrNameOrUrl || '').trim().toLowerCase();
  if (!key) return null;
  return (
    getStore().find(
      (s) =>
        s.id.toLowerCase() === key ||
        s.name.toLowerCase() === key ||
        s.name.toLowerCase().includes(key) ||
        s.url.toLowerCase() === key
    ) || null
  );
}

export function upsertMcpServer(input: {
  id?: string;
  name: string;
  url: string;
  description?: string;
  headers?: Record<string, string>;
  headersJson?: string;
  enabled?: boolean;
  discoveredTools?: McpToolSpec[];
}): McpServerConfig {
  const cleanUrl = validateMcpUrl(input.url);
  const cleanName = String(input.name || '').trim().slice(0, 120);
  if (!cleanName) throw new Error('MCP server name is required.');

  const store = [...getStore()];
  const now = new Date().toISOString();
  const existingIdx = store.findIndex(
    (s) => (input.id && s.id === input.id) || s.url.toLowerCase() === cleanUrl.toLowerCase()
  );

  const normalizedHeaders = parseHeaders(input.headersJson, input.headers);
  const hasNewHeaders =
    (input.headers && Object.keys(input.headers).length > 0) ||
    (typeof input.headersJson === 'string' &&
      input.headersJson.trim() !== '' &&
      !input.headersJson.includes('••••'));

  if (existingIdx >= 0) {
    const existing = store[existingIdx];
    const updated: McpServerConfig = {
      ...existing,
      name: cleanName,
      url: cleanUrl,
      description: String(input.description ?? existing.description ?? '').slice(0, 400),
      headersJson: hasNewHeaders ? JSON.stringify(normalizedHeaders) : existing.headersJson,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : existing.enabled,
      discoveredTools: Array.isArray(input.discoveredTools)
        ? input.discoveredTools
        : existing.discoveredTools,
      updatedAt: now,
    };
    store[existingIdx] = updated;
    setStore(store);
    return updated;
  }

  const created: McpServerConfig = {
    id:
      input.id ||
      `mcp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    url: cleanUrl,
    description: String(input.description || 'Custom MCP tool server').slice(0, 400),
    headersJson: Object.keys(normalizedHeaders).length > 0 ? JSON.stringify(normalizedHeaders) : '',
    enabled: input.enabled !== false,
    lastStatus: 'untested',
    discoveredTools: Array.isArray(input.discoveredTools) ? input.discoveredTools : [],
    createdAt: now,
    updatedAt: now,
  };
  store.unshift(created);
  setStore(store.slice(0, 50));
  return created;
}

export function deleteMcpServer(id: string): boolean {
  const store = getStore();
  const next = store.filter((s) => s.id !== id);
  if (next.length === store.length) return false;
  setStore(next);
  return true;
}

export function mergeMcpServers(incoming: McpServerConfig[]): McpServerConfig[] {
  const store = [...getStore()];
  let changed = false;
  for (const item of incoming) {
    if (!item?.url || !item?.name) continue;
    const exists = store.some(
      (s) => s.id === item.id || s.url.toLowerCase() === String(item.url).toLowerCase()
    );
    if (!exists) {
      try {
        validateMcpUrl(item.url);
        store.push({
          ...item,
          headersJson: '',
          discoveredTools: Array.isArray(item.discoveredTools) ? item.discoveredTools : [],
        });
        changed = true;
      } catch {
        // skip invalid URLs
      }
    }
  }
  if (changed) setStore(store);
  return listMcpServers(false);
}

async function parseJsonOrSseResponse(res: Response): Promise<any> {
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  const text = await res.text();
  if (!text.trim()) return null;

  if (contentType.includes('text/event-stream') || /^event:|^data:/m.test(text)) {
    const lines = text.split('\n');
    let lastJson: any = null;
    for (const line of lines) {
      if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim();
        if (!dataStr || dataStr === '[DONE]') continue;
        try {
          lastJson = JSON.parse(dataStr);
        } catch {
          // continue parsing
        }
      }
    }
    if (lastJson !== null) return lastJson;
  }

  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`MCP server returned non-JSON response (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }
}

async function sendMcpJsonRpc(
  url: string,
  method: string,
  params: Record<string, any> | undefined,
  headers: Record<string, string>,
  sessionId?: string
): Promise<{ json: any; sessionId?: string }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const reqHeaders: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      ...headers,
    };
    if (sessionId) reqHeaders['Mcp-Session-Id'] = sessionId;

    const res = await fetch(url, {
      method: 'POST',
      headers: reqHeaders,
      signal: controller.signal,
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method,
        ...(params ? { params } : {}),
      }),
    });

    const newSessionId = res.headers.get('mcp-session-id') || sessionId;
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`HTTP ${res.status} from MCP server${errBody ? `: ${errBody.slice(0, 200)}` : ''}`);
    }
    const json = await parseJsonOrSseResponse(res);
    if (json?.error) {
      throw new Error(json.error.message || `MCP JSON-RPC error (${json.error.code})`);
    }
    return { json, sessionId: newSessionId };
  } finally {
    clearTimeout(timeout);
  }
}

export async function discoverMcpToolsAtUrl(
  rawUrl: string,
  headersObj?: Record<string, string>
): Promise<{ ok: boolean; tools: McpToolSpec[]; latencyMs: number; serverInfo?: any; error?: string }> {
  const cleanUrl = validateMcpUrl(rawUrl);
  const started = Date.now();
  const headers = parseHeaders(undefined, headersObj);

  try {
    // Step 1: MCP initialize handshake (some stateless servers skip this cleanly)
    let sessionId: string | undefined;
    let serverInfo: any = undefined;
    try {
      const initRes = await sendMcpJsonRpc(
        cleanUrl,
        'initialize',
        {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          clientInfo: { name: 'Vixora-AI-Studio', version: '1.0.0' },
        },
        headers
      );
      sessionId = initRes.sessionId;
      serverInfo = initRes.json?.result?.serverInfo;
    } catch {
      // Proceed to tools/list for stateless/REST MCP proxies
    }

    // Step 2: Query tools/list
    const listRes = await sendMcpJsonRpc(cleanUrl, 'tools/list', {}, headers, sessionId);
    const rawTools = listRes.json?.result?.tools;
    const tools: McpToolSpec[] = Array.isArray(rawTools)
      ? rawTools
          .filter((t: any) => t && t.name)
          .slice(0, 100)
          .map((t: any) => ({
            name: String(t.name),
            description: String(t.description || 'MCP tool').slice(0, 500),
            inputSchema: typeof t.inputSchema === 'object' ? t.inputSchema : undefined,
          }))
      : [];

    return {
      ok: true,
      tools,
      latencyMs: Date.now() - started,
      serverInfo,
    };
  } catch (err: any) {
    return {
      ok: false,
      tools: [],
      latencyMs: Date.now() - started,
      error: err?.name === 'AbortError' ? 'Connection timed out (15s).' : err?.message || 'Failed connecting to MCP server.',
    };
  }
}

export async function discoverAndUpdateMcpServer(id: string): Promise<McpServerConfig> {
  const store = [...getStore()];
  const idx = store.findIndex((s) => s.id === id);
  if (idx === -1) throw new Error('MCP server not found.');
  const server = store[idx];
  const headers = parseHeaders(server.headersJson);
  const discovery = await discoverMcpToolsAtUrl(server.url, headers);
  const now = new Date().toISOString();
  const updated: McpServerConfig = {
    ...server,
    lastStatus: discovery.ok ? 'connected' : 'error',
    lastError: discovery.ok ? undefined : discovery.error,
    lastLatencyMs: discovery.latencyMs,
    discoveredTools: discovery.ok ? discovery.tools : server.discoveredTools,
    lastCheckedAt: now,
    updatedAt: now,
  };
  store[idx] = updated;
  setStore(store);
  return updated;
}

export async function callMcpTool(params: {
  serverIdOrName: string;
  toolName: string;
  arguments?: Record<string, any>;
}): Promise<{ ok: boolean; serverName: string; toolName: string; output: any; latencyMs: number; error?: string }> {
  const server = getMcpServer(params.serverIdOrName);
  if (!server) {
    throw new Error(`No MCP server found matching "${params.serverIdOrName}".`);
  }
  if (!server.enabled) {
    throw new Error(`MCP server "${server.name}" is currently disabled.`);
  }
  const toolName = String(params.toolName || '').trim();
  if (!toolName) {
    throw new Error('MCP toolName is required.');
  }

  const started = Date.now();
  const headers = parseHeaders(server.headersJson);
  try {
    let sessionId: string | undefined;
    try {
      const initRes = await sendMcpJsonRpc(
        server.url,
        'initialize',
        {
          protocolVersion: '2024-11-05',
          capabilities: { tools: {} },
          clientInfo: { name: 'Vixora-AI-Studio', version: '1.0.0' },
        },
        headers
      );
      sessionId = initRes.sessionId;
    } catch {
      // stateless fallback
    }

    const res = await sendMcpJsonRpc(
      server.url,
      'tools/call',
      {
        name: toolName,
        arguments: params.arguments && typeof params.arguments === 'object' ? params.arguments : {},
      },
      headers,
      sessionId
    );
    return {
      ok: true,
      serverName: server.name,
      toolName,
      output: res.json?.result ?? res.json,
      latencyMs: Date.now() - started,
    };
  } catch (err: any) {
    return {
      ok: false,
      serverName: server.name,
      toolName,
      output: null,
      latencyMs: Date.now() - started,
      error: err?.name === 'AbortError' ? 'MCP tool call timed out (15s).' : err?.message || 'MCP tool call failed.',
    };
  }
}

export function formatMcpServersForPrompt(): string {
  const servers = getStore().filter((s) => s.enabled);
  if (servers.length === 0) {
    return 'No custom MCP servers connected yet. Users can connect any MCP URL in AI Models -> MCP Servers or via manageMcpServers tool.';
  }
  return servers
    .map((s) => {
      const toolsStr =
        s.discoveredTools.length > 0
          ? s.discoveredTools
              .slice(0, 12)
              .map((t) => `${t.name} (${t.description.slice(0, 60)})`)
              .join(', ')
          : 'no tools discovered yet (run discover)';
      return `- ${s.name} [id=${s.id}, status=${s.lastStatus}, url=${s.url}]: Tools: ${toolsStr}`;
    })
    .join('\n');
}
