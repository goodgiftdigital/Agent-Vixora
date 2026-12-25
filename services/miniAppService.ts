import fs from 'fs';
import path from 'path';
import { generateContentResilient } from './serverVideoEngine';
import {
  deleteMiniAppServerState,
  deleteRegisteredApp,
  upsertRegisteredApp,
} from './serverRegistryService';

export type MiniAppCategory =
  | 'productivity'
  | 'creator'
  | 'finance'
  | 'utility'
  | 'game'
  | 'analytics';

export interface VixoraMiniApp {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: MiniAppCategory;
  icon: string;
  html: string;
  summary: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'mini-apps.json');

const VALID_CATEGORIES: MiniAppCategory[] = [
  'productivity',
  'creator',
  'finance',
  'utility',
  'game',
  'analytics',
];

const CATEGORY_ICON_MAP: Record<MiniAppCategory, string> = {
  productivity: 'fa-list-check',
  creator: 'fa-wand-magic-sparkles',
  finance: 'fa-calculator',
  utility: 'fa-sliders',
  game: 'fa-gamepad',
  analytics: 'fa-chart-column',
};

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readDiskStore(): VixoraMiniApp[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_FILE)) return [];
    const raw = fs.readFileSync(STORE_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[MiniAppService] Failed reading disk store:', err);
    return [];
  }
}

function writeDiskStore(apps: VixoraMiniApp[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(STORE_FILE, JSON.stringify(apps, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[MiniAppService] Failed writing disk store:', err);
  }
}

let memoryStore: VixoraMiniApp[] | null = null;

function getStore(): VixoraMiniApp[] {
  if (memoryStore === null) {
    memoryStore = readDiskStore();
  }
  return memoryStore;
}

function setStore(apps: VixoraMiniApp[]): void {
  memoryStore = apps;
  writeDiskStore(apps);
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 48) || `mini-app-${Date.now().toString(36)}`
  );
}

function normalizeCategory(cat?: string): MiniAppCategory {
  const clean = String(cat || '').toLowerCase().trim() as MiniAppCategory;
  return VALID_CATEGORIES.includes(clean) ? clean : 'utility';
}

function parseJsonSafe<T = any>(raw: string): T {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1)) as T;
    }
    throw new Error('Model returned invalid JSON for mini app.');
  }
}

export function listMiniApps(): VixoraMiniApp[] {
  return [...getStore()].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getMiniAppById(idOrSlug: string): VixoraMiniApp | null {
  const key = String(idOrSlug || '').trim().toLowerCase();
  if (!key) return null;
  const found = getStore().find(
    (a) =>
      a.id.toLowerCase() === key ||
      a.slug.toLowerCase() === key ||
      a.name.toLowerCase() === key
  );
  return found || null;
}

export function saveMiniApp(input: {
  id?: string;
  name: string;
  description?: string;
  category?: MiniAppCategory | string;
  icon?: string;
  html: string;
  summary?: string;
  prompt?: string;
}): VixoraMiniApp {
  const store = getStore();
  const now = new Date().toISOString();
  const cleanName = String(input.name || 'Custom Mini App').trim().slice(0, 80);
  const category = normalizeCategory(input.category);
  const icon =
    typeof input.icon === 'string' && /^fa-[a-z0-9-]+$/i.test(input.icon.trim())
      ? input.icon.trim()
      : CATEGORY_ICON_MAP[category];

  const existingIdx = input.id
    ? store.findIndex((a) => a.id === input.id)
    : -1;

  if (existingIdx >= 0) {
    const existing = store[existingIdx];
    const updated: VixoraMiniApp = {
      ...existing,
      name: cleanName || existing.name,
      slug: slugify(cleanName || existing.name),
      description: String(input.description ?? existing.description).slice(0, 300),
      category,
      icon,
      html: input.html,
      summary: String(input.summary ?? existing.summary).slice(0, 800),
      prompt: String(input.prompt ?? existing.prompt),
      updatedAt: now,
    };
    const next = [...store];
    next[existingIdx] = updated;
    setStore(next);
    upsertRegisteredApp({
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      provider: 'mini-app',
      category: updated.category,
      stack: 'Vixora In-App Runtime + Server KV',
      livePath: `/mini-apps?app=${encodeURIComponent(updated.id)}`,
      liveUrl: `/mini-apps?app=${encodeURIComponent(updated.id)}`,
      status: 'published',
      isPublished: true,
    });
    return updated;
  }

  const id = `mapp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const created: VixoraMiniApp = {
    id,
    slug: slugify(cleanName),
    name: cleanName,
    description: String(input.description || 'Interactive mini app built inside Vixora Studio.').slice(0, 300),
    category,
    icon,
    html: input.html,
    summary: String(input.summary || 'Self-contained interactive mini app ready to run inside Vixora Studio.').slice(0, 800),
    prompt: String(input.prompt || cleanName),
    createdAt: now,
    updatedAt: now,
  };

  setStore([created, ...store]);
  upsertRegisteredApp({
    id: created.id,
    slug: created.slug,
    name: created.name,
    description: created.description,
    provider: 'mini-app',
    category: created.category,
    stack: 'Vixora In-App Runtime + Server KV',
    livePath: `/mini-apps?app=${encodeURIComponent(created.id)}`,
    liveUrl: `/mini-apps?app=${encodeURIComponent(created.id)}`,
    status: 'published',
    isPublished: true,
  });
  return created;
}

export function updateMiniApp(
  id: string,
  patch: Partial<Pick<VixoraMiniApp, 'name' | 'description' | 'category' | 'icon' | 'html' | 'summary' | 'prompt'>>
): VixoraMiniApp | null {
  const store = getStore();
  const idx = store.findIndex((a) => a.id === id);
  if (idx < 0) return null;

  const existing = store[idx];
  const nextName =
    typeof patch.name === 'string' && patch.name.trim()
      ? patch.name.trim().slice(0, 80)
      : existing.name;
  const nextCategory = patch.category ? normalizeCategory(patch.category) : existing.category;

  const updated: VixoraMiniApp = {
    ...existing,
    name: nextName,
    slug: slugify(nextName),
    description:
      typeof patch.description === 'string'
        ? patch.description.trim().slice(0, 300)
        : existing.description,
    category: nextCategory,
    icon:
      typeof patch.icon === 'string' && /^fa-[a-z0-9-]+$/i.test(patch.icon.trim())
        ? patch.icon.trim()
        : existing.icon,
    html: typeof patch.html === 'string' && patch.html.trim() ? patch.html : existing.html,
    summary:
      typeof patch.summary === 'string'
        ? patch.summary.trim().slice(0, 800)
        : existing.summary,
    prompt: typeof patch.prompt === 'string' ? patch.prompt : existing.prompt,
    updatedAt: new Date().toISOString(),
  };

  const next = [...store];
  next[idx] = updated;
  setStore(next);
  upsertRegisteredApp({
    id: updated.id,
    slug: updated.slug,
    name: updated.name,
    description: updated.description,
    provider: 'mini-app',
    category: updated.category,
    stack: 'Vixora In-App Runtime + Server KV',
    livePath: `/mini-apps?app=${encodeURIComponent(updated.id)}`,
    liveUrl: `/mini-apps?app=${encodeURIComponent(updated.id)}`,
    status: 'published',
    isPublished: true,
  });
  return updated;
}

export function deleteMiniApp(id: string): boolean {
  const store = getStore();
  const next = store.filter((a) => a.id !== id);
  if (next.length === store.length) return false;
  setStore(next);
  deleteMiniAppServerState(id);
  deleteRegisteredApp(id);
  return true;
}

export async function generateInAppMiniApp(params: {
  prompt: string;
  name?: string;
  category?: string;
  existingAppId?: string;
  existingHtml?: string;
}): Promise<VixoraMiniApp> {
  const cleanPrompt = String(params.prompt || '').trim();
  if (!cleanPrompt) {
    throw new Error('Please describe the mini app or feature you want to build.');
  }

  const existingApp = params.existingAppId ? getMiniAppById(params.existingAppId) : null;
  const baseHtml = params.existingHtml || existingApp?.html || '';
  const isModification = Boolean(existingApp || baseHtml.trim());

  const systemInstruction = `You are a senior product engineer inside Vixora Studio.
Your job is to build complete, genuinely useful, interactive Mini Apps that run directly INSIDE the Vixora application for the user to use right away (NOT a GitHub repo, NOT external deployment).

STRICT ENGINEERING & UI RULES:
1. Produce a single, self-contained, runnable HTML5 document ("<!DOCTYPE html>...") using modern HTML, CSS, and clean vanilla JavaScript (optionally <script src="https://cdn.tailwindcss.com"></script> plus custom CSS variables for crisp layout).
2. Complete & Functional: Zero "// TODO", zero placeholder handlers, zero stub buttons. Every button, filter, tab, form, calculation, timer, chart/canvas, and state update must work immediately on load.
3. Persistence Inside Sandbox: Use standard window.localStorage.getItem / setItem / removeItem under a clear namespace key for saving the user's items/entries/settings inside the mini app (the Vixora host bridges localStorage automatically per mini app).
4. Never use window.alert(), window.confirm(), or window.prompt() because mini apps run inside sandboxed iframes — implement clean inline toast notifications and inline 2-step delete confirmations inside the mini app DOM.
5. Visual Quality & Full-Viewport Layout: Build a TRUE full-screen, full-width application ('width: 100%; min-height: 100vh; margin: 0;' — e.g. full-bleed app bar + sidebar/multi-column workspace that fills the entire viewport cleanly on both desktop and mobile). NEVER wrap the entire app inside a narrow centered card ('max-w-sm', 'max-w-md', or 'max-w-lg' floating in blank space) or add heavy outer body padding. Maintain high readability, WCAG AA contrast, tabular-nums for numeric figures/timers/ledgers, clear empty states, and helpful quick-add controls so it feels immediately useful.
6. Media Assets: Do NOT use broken unsplash/picsum/placeholder URLs. If photographic media is helpful, use inline SVG graphics or Vixora's local proxy (/api/media/pexels?query=...&type=photo) with a graceful CSS/SVG fallback.
7. Never hardcode private API keys or call external private secrets.

Return ONLY valid JSON matching this schema:
{
  "name": "Short App Name (2-5 words)",
  "description": "Concise 1-sentence summary of what the user can do with this mini app",
  "category": "productivity" | "creator" | "finance" | "utility" | "game" | "analytics",
  "summary": "Brief plain-language summary of features built",
  "html": "<!DOCTYPE html>..."
}`;

  const userPrompt = isModification
    ? `Update this existing in-app Mini App (${existingApp?.name || params.name || 'Custom Mini App'}).

User update instruction:
"${cleanPrompt}"

Current HTML implementation:
${baseHtml.slice(0, 28000)}

Preserve all existing working data keys and working features unless the user asked to change them, apply the requested additions cleanly, and return the complete updated single-file HTML in JSON.`
    : `Create a brand new interactive Mini App to live inside Vixora Studio.

${params.name ? `Preferred Name: ${params.name}\n` : ''}${params.category ? `Category hint: ${params.category}\n` : ''}User Request:
"${cleanPrompt}"

Make it genuinely useful, responsive, interactive, stateful via localStorage, and completely ready to use right now.`;

  const response = await generateContentResilient({
    model: 'gemini-3.1-flash-lite',
    contents: userPrompt,
    config: {
      systemInstruction,
      responseMimeType: 'application/json',
    },
  });

  if (!response.text) {
    throw new Error('Gemini returned an empty response while generating the mini app.');
  }

  const generated = parseJsonSafe<{
    name?: string;
    description?: string;
    category?: string;
    summary?: string;
    html?: string;
  }>(response.text);

  const html = typeof generated.html === 'string' ? generated.html.trim() : '';
  if (!html || (!html.toLowerCase().includes('<html') && !html.toLowerCase().includes('<body') && !html.toLowerCase().includes('<div'))) {
    throw new Error('Generated mini app did not contain valid runnable HTML.');
  }

  const finalHtml = /<html/i.test(html)
    ? html
    : `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${generated.name || params.name || 'Mini App'}</title></head><body>${html}</body></html>`;

  return saveMiniApp({
    id: existingApp?.id,
    name: params.name?.trim() || generated.name || existingApp?.name || 'Custom Mini App',
    description: generated.description || existingApp?.description || cleanPrompt.slice(0, 140),
    category: normalizeCategory(params.category || generated.category || existingApp?.category),
    html: finalHtml,
    summary: generated.summary || 'Interactive mini app saved to your Vixora Studio workspace.',
    prompt: cleanPrompt,
  });
}
