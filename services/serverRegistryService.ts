import fs from 'fs';
import path from 'path';
import type {
  ChatSessionRecord,
  CreatedVideo,
  Project,
  RegisteredAppItem,
  RegisteredAppProvider,
} from '../types';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const APP_REGISTRY_FILE = path.resolve(DATA_DIR, 'app-registry.json');
const MINIAPP_STATE_FILE = path.resolve(DATA_DIR, 'miniapp-state.json');
const CHAT_SESSIONS_FILE = path.resolve(DATA_DIR, 'chat-sessions.json');
const PROJECTS_FILE = path.resolve(DATA_DIR, 'workspace-projects.json');
const VIDEOS_FILE = path.resolve(DATA_DIR, 'workspace-videos.json');
const VOICEOVERS_FILE = path.resolve(DATA_DIR, 'workspace-voiceovers.json');
const CLOUD_RUN_APP_DATA_DIR = path.resolve(DATA_DIR, 'cloud-run-app-data');

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readJsonFile<T>(filePath: string, fallback: T): T {
  try {
    ensureDataDir();
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    if (!raw.trim()) return fallback;
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn(`[ServerRegistry] Failed reading ${path.basename(filePath)}:`, err);
    return fallback;
  }
}

function writeJsonFile<T>(filePath: string, value: T): void {
  try {
    ensureDataDir();
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(filePath, JSON.stringify(value, null, 2), 'utf-8');
  } catch (err) {
    console.warn(`[ServerRegistry] Failed writing ${path.basename(filePath)}:`, err);
  }
}

function slugify(input: string): string {
  return (
    String(input || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 64) || `app-${Date.now().toString(36)}`
  );
}

// ============================================================================
// 1. UNIFIED SERVER APP REGISTRY (Cloud Run, Vercel-Hosted, Mini Apps)
// ============================================================================

let registryCache: RegisteredAppItem[] | null = null;

function getRegistryStore(): RegisteredAppItem[] {
  if (registryCache === null) {
    const loaded = readJsonFile<RegisteredAppItem[]>(APP_REGISTRY_FILE, []);
    registryCache = Array.isArray(loaded) ? loaded : [];
  }
  return registryCache;
}

function setRegistryStore(items: RegisteredAppItem[]): void {
  registryCache = items;
  writeJsonFile(APP_REGISTRY_FILE, items);
}

export function listRegisteredApps(provider?: string): RegisteredAppItem[] {
  const all = [...getRegistryStore()].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  if (provider && provider !== 'all') {
    return all.filter((item) => item.provider === provider);
  }
  return all;
}

export function upsertRegisteredApp(input: {
  id?: string;
  slug?: string;
  name: string;
  description?: string;
  provider: RegisteredAppProvider;
  category?: string;
  stack?: string;
  livePath?: string;
  liveUrl: string;
  deploymentId?: string;
  inspectorUrl?: string;
  repoUrl?: string;
  status?: RegisteredAppItem['status'];
  isPublished?: boolean;
  apiEndpoints?: RegisteredAppItem['apiEndpoints'];
}): RegisteredAppItem {
  const store = [...getRegistryStore()];
  const now = new Date().toISOString();
  const cleanName = String(input.name || 'Registered App').trim().slice(0, 120);
  const cleanSlug = slugify(input.slug || cleanName);
  const cleanUrl = String(input.liveUrl || input.livePath || '').trim();

  const existingIdx = store.findIndex(
    (item) =>
      (input.id && item.id === input.id) ||
      (item.provider === input.provider && item.slug === cleanSlug) ||
      (cleanUrl && item.liveUrl === cleanUrl && item.provider === input.provider)
  );

  if (existingIdx >= 0) {
    const existing = store[existingIdx];
    const updated: RegisteredAppItem = {
      ...existing,
      name: cleanName || existing.name,
      slug: cleanSlug || existing.slug,
      description: String(input.description ?? existing.description).slice(0, 400),
      provider: input.provider || existing.provider,
      category: input.category ?? existing.category,
      stack: input.stack || existing.stack,
      livePath: input.livePath ?? existing.livePath,
      liveUrl: cleanUrl || existing.liveUrl,
      deploymentId: input.deploymentId ?? existing.deploymentId,
      inspectorUrl: input.inspectorUrl ?? existing.inspectorUrl,
      repoUrl: input.repoUrl ?? existing.repoUrl,
      status: input.status || existing.status,
      isPublished: input.isPublished !== undefined ? input.isPublished : existing.isPublished,
      apiEndpoints: input.apiEndpoints ?? existing.apiEndpoints,
      updatedAt: now,
    };
    store[existingIdx] = updated;
    setRegistryStore(store);
    return updated;
  }

  const created: RegisteredAppItem = {
    id:
      input.id ||
      `reg_${input.provider.replace(/[^a-z]/g, '')}_${Date.now().toString(36)}_${Math.random()
        .toString(36)
        .slice(2, 5)}`,
    slug: cleanSlug,
    name: cleanName,
    description: String(input.description || `${cleanName} hosted via ${input.provider}`).slice(0, 400),
    provider: input.provider,
    category: input.category,
    stack:
      input.stack ||
      (input.provider === 'vercel'
        ? 'Vercel Production Edge'
        : input.provider === 'mini-app'
        ? 'Vixora In-App Runtime'
        : 'Cloud Run + Express + JSON DB'),
    livePath: input.livePath,
    liveUrl: cleanUrl,
    deploymentId: input.deploymentId,
    inspectorUrl: input.inspectorUrl,
    repoUrl: input.repoUrl,
    status: input.status || (input.isPublished === false ? 'draft' : 'published'),
    isPublished: input.isPublished !== undefined ? input.isPublished : true,
    apiEndpoints: input.apiEndpoints,
    createdAt: now,
    updatedAt: now,
  };

  store.unshift(created);
  setRegistryStore(store);
  return created;
}

export function deleteRegisteredApp(idOrSlug: string): boolean {
  const key = String(idOrSlug || '').trim().toLowerCase();
  const store = getRegistryStore();
  const next = store.filter(
    (item) => item.id.toLowerCase() !== key && item.slug.toLowerCase() !== key
  );
  if (next.length === store.length) return false;
  setRegistryStore(next);
  return true;
}

export function mergeRegisteredApps(incoming: RegisteredAppItem[]): RegisteredAppItem[] {
  let result = [...getRegistryStore()];
  for (const item of incoming) {
    if (!item || !item.id || !item.name) continue;
    const exists = result.some((r) => r.id === item.id || (r.slug === item.slug && r.provider === item.provider));
    if (!exists) {
      result.push(item);
    }
  }
  result.sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  setRegistryStore(result);
  return result;
}

// ============================================================================
// 2. CLOUD RUN FULL-STACK APP PERSISTENT DATA COLLECTIONS (/apps/:slug/api/_data)
// ============================================================================

function getCloudRunAppDataPath(slug: string): string {
  const safeSlug = slugify(slug);
  return path.resolve(CLOUD_RUN_APP_DATA_DIR, `${safeSlug}.json`);
}

export function readCloudRunAppCollection(slug: string, collectionName = 'items'): any[] {
  const all = readJsonFile<Record<string, any[]>>(getCloudRunAppDataPath(slug), {});
  const col = all[String(collectionName || 'items')];
  return Array.isArray(col) ? col : [];
}

export function readAllCloudRunAppData(slug: string): Record<string, any[]> {
  return readJsonFile<Record<string, any[]>>(getCloudRunAppDataPath(slug), {});
}

export function upsertCloudRunAppRecord(
  slug: string,
  collectionName = 'items',
  record: Record<string, any>
): { record: any; items: any[] } {
  const filePath = getCloudRunAppDataPath(slug);
  const all = readJsonFile<Record<string, any[]>>(filePath, {});
  const key = String(collectionName || 'items');
  const list = Array.isArray(all[key]) ? [...all[key]] : [];
  const now = new Date().toISOString();
  const id = String(record.id || `rec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`);
  const idx = list.findIndex((item) => item && item.id === id);

  const savedRecord = {
    ...record,
    id,
    updatedAt: now,
    createdAt: idx >= 0 ? list[idx].createdAt || now : record.createdAt || now,
  };

  if (idx >= 0) {
    list[idx] = savedRecord;
  } else {
    list.unshift(savedRecord);
  }

  all[key] = list.slice(0, 500);
  writeJsonFile(filePath, all);
  return { record: savedRecord, items: all[key] };
}

export function deleteCloudRunAppRecord(
  slug: string,
  collectionName = 'items',
  recordId: string
): { deleted: boolean; items: any[] } {
  const filePath = getCloudRunAppDataPath(slug);
  const all = readJsonFile<Record<string, any[]>>(filePath, {});
  const key = String(collectionName || 'items');
  const list = Array.isArray(all[key]) ? all[key] : [];
  const next = list.filter((item) => String(item?.id) !== String(recordId));
  if (next.length === list.length) {
    return { deleted: false, items: list };
  }
  all[key] = next;
  writeJsonFile(filePath, all);
  return { deleted: true, items: next };
}

// ============================================================================
// 3. MINI APP SERVER-SIDE KV RUNTIME STATE
// ============================================================================

let miniAppStateCache: Record<string, Record<string, string>> | null = null;

function getMiniAppStateMap(): Record<string, Record<string, string>> {
  if (miniAppStateCache === null) {
    const loaded = readJsonFile<Record<string, Record<string, string>>>(MINIAPP_STATE_FILE, {});
    miniAppStateCache = loaded && typeof loaded === 'object' ? loaded : {};
  }
  return miniAppStateCache;
}

export function getMiniAppServerState(appId: string): Record<string, string> {
  const map = getMiniAppStateMap();
  return map[appId] || {};
}

export function setMiniAppServerState(
  appId: string,
  data: Record<string, any>
): Record<string, string> {
  const map = { ...getMiniAppStateMap() };
  const clean: Record<string, string> = {};
  if (data && typeof data === 'object') {
    for (const [k, v] of Object.entries(data)) {
      clean[String(k)] = typeof v === 'string' ? v : JSON.stringify(v);
    }
  }
  map[appId] = clean;
  miniAppStateCache = map;
  writeJsonFile(MINIAPP_STATE_FILE, map);
  return clean;
}

export function deleteMiniAppServerState(appId: string): void {
  const map = { ...getMiniAppStateMap() };
  if (appId in map) {
    delete map[appId];
    miniAppStateCache = map;
    writeJsonFile(MINIAPP_STATE_FILE, map);
  }
}

// ============================================================================
// 4. CHAT SESSIONS SERVER STORE
// ============================================================================

let chatSessionsCache: ChatSessionRecord[] | null = null;

function getChatSessionsStore(): ChatSessionRecord[] {
  if (chatSessionsCache === null) {
    const loaded = readJsonFile<ChatSessionRecord[]>(CHAT_SESSIONS_FILE, []);
    chatSessionsCache = Array.isArray(loaded) ? loaded : [];
  }
  return chatSessionsCache;
}

function setChatSessionsStore(sessions: ChatSessionRecord[]): void {
  chatSessionsCache = sessions;
  writeJsonFile(CHAT_SESSIONS_FILE, sessions);
}

export function listServerChatSessions(): ChatSessionRecord[] {
  return [...getChatSessionsStore()].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function saveAllServerChatSessions(sessions: ChatSessionRecord[]): ChatSessionRecord[] {
  const sanitized = sessions
    .filter((s) => s && s.id)
    .slice(0, 60)
    .map((s) => ({
      ...s,
      messages: Array.isArray(s.messages) ? s.messages.slice(-80) : [],
      updatedAt: s.updatedAt || new Date().toISOString(),
    }));
  setChatSessionsStore(sanitized);
  return sanitized;
}

export function deleteServerChatSession(id: string): boolean {
  const store = getChatSessionsStore();
  const next = store.filter((s) => s.id !== id);
  if (next.length === store.length) return false;
  setChatSessionsStore(next);
  return true;
}

// ============================================================================
// 5. WORKSPACE ARTIFACTS SERVER STORE (Projects, Videos, Voiceovers)
// ============================================================================

export function listServerProjects(): Project[] {
  const list = readJsonFile<Project[]>(PROJECTS_FILE, []);
  return Array.isArray(list) ? list : [];
}

export function upsertServerProject(project: Project): Project[] {
  const existing = listServerProjects();
  const next = [project, ...existing.filter((p) => p.id !== project.id)].slice(0, 100);
  writeJsonFile(PROJECTS_FILE, next);
  return next;
}

export function listServerVideos(): CreatedVideo[] {
  const list = readJsonFile<CreatedVideo[]>(VIDEOS_FILE, []);
  return Array.isArray(list) ? list : [];
}

export function upsertServerVideo(video: CreatedVideo): CreatedVideo[] {
  const existing = listServerVideos();
  const next = [video, ...existing.filter((v) => v.id !== video.id)].slice(0, 100);
  writeJsonFile(VIDEOS_FILE, next);
  return next;
}

export function deleteServerVideo(id: string): boolean {
  const existing = listServerVideos();
  const next = existing.filter((v) => String(v.id) !== String(id));
  if (next.length === existing.length) return false;
  writeJsonFile(VIDEOS_FILE, next);
  return true;
}

export interface ServerVoiceoverItem {
  id: string;
  text: string;
  audioBase64: string;
  date: string;
}

export function listServerVoiceovers(): ServerVoiceoverItem[] {
  const list = readJsonFile<ServerVoiceoverItem[]>(VOICEOVERS_FILE, []);
  return Array.isArray(list) ? list : [];
}

export function upsertServerVoiceover(vo: ServerVoiceoverItem): ServerVoiceoverItem[] {
  const existing = listServerVoiceovers();
  const next = [vo, ...existing.filter((item) => item.id !== vo.id)].slice(0, 40);
  writeJsonFile(VOICEOVERS_FILE, next);
  return next;
}

export function deleteServerVoiceover(id: string): boolean {
  const existing = listServerVoiceovers();
  const next = existing.filter((item) => item.id !== id);
  if (next.length === existing.length) return false;
  writeJsonFile(VOICEOVERS_FILE, next);
  return true;
}
