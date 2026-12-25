import fs from 'fs';
import path from 'path';
import type { CloudRunApiEndpointSpec, CloudRunAppItem } from '../types';
import { generateContentResilient } from './serverVideoEngine';
import { formatMemoriesForPrompt, recallRelevantMemories } from './serverMemoryService';
import {
  deleteRegisteredApp,
  upsertRegisteredApp,
} from './serverRegistryService';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const CLOUD_RUN_APPS_FILE = path.resolve(DATA_DIR, 'cloud-run-apps.json');

let appsCache: CloudRunAppItem[] | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function slugifyApp(input: string): string {
  return (
    String(input || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 48) || `cr-app-${Date.now().toString(36)}`
  );
}

function readDiskApps(): CloudRunAppItem[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(CLOUD_RUN_APPS_FILE)) return [];
    const raw = fs.readFileSync(CLOUD_RUN_APPS_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[CloudRunAppService] Failed reading disk apps:', err);
    return [];
  }
}

function writeDiskApps(apps: CloudRunAppItem[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(CLOUD_RUN_APPS_FILE, JSON.stringify(apps, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[CloudRunAppService] Failed writing disk apps:', err);
  }
}

function getStore(): CloudRunAppItem[] {
  if (appsCache === null) {
    appsCache = readDiskApps();
  }
  return appsCache;
}

function setStore(apps: CloudRunAppItem[]): void {
  appsCache = apps;
  writeDiskApps(apps);
}

export function getCloudRunEnvironmentInfo() {
  const isCloudRun = Boolean(process.env.K_SERVICE || process.env.K_REVISION);
  const serviceName = process.env.K_SERVICE || 'vixora-cloud-run-local';
  const revision = process.env.K_REVISION || 'dev-container';
  const port = Number(process.env.PORT) || 3000;
  const project = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCP_PROJECT || 'active-container';
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || process.env.API_KEY || '').trim());

  return {
    isCloudRun,
    serviceName,
    revision,
    port,
    host: '0.0.0.0',
    project,
    nodeVersion: process.version,
    platform: process.platform,
    hasGemini,
    liveAppsCount: getStore().length,
    persistenceBackend: 'Firebase Firestore + Container .data Store',
    uptimeSec: Math.round(process.uptime()),
  };
}

export function listCloudRunApps(): CloudRunAppItem[] {
  return [...getStore()].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
}

export function getCloudRunApp(idOrSlug: string): CloudRunAppItem | null {
  const key = String(idOrSlug || '').trim().toLowerCase();
  if (!key) return null;
  return (
    getStore().find(
      (a) =>
        a.id.toLowerCase() === key ||
        a.slug.toLowerCase() === key ||
        a.name.toLowerCase() === key
    ) || null
  );
}

export function deleteCloudRunApp(idOrSlug: string): boolean {
  const store = getStore();
  const key = String(idOrSlug || '').trim().toLowerCase();
  const removed = store.find(
    (a) => a.id.toLowerCase() === key || a.slug.toLowerCase() === key
  );
  const next = store.filter(
    (a) => a.id.toLowerCase() !== key && a.slug.toLowerCase() !== key
  );
  if (next.length === store.length) return false;
  setStore(next);
  if (removed) {
    deleteRegisteredApp(removed.id);
  } else {
    deleteRegisteredApp(key);
  }
  return true;
}

export function publishCloudRunApp(idOrSlug: string, isPublished = true): CloudRunAppItem | null {
  const store = [...getStore()];
  const key = String(idOrSlug || '').trim().toLowerCase();
  const idx = store.findIndex(
    (a) => a.id.toLowerCase() === key || a.slug.toLowerCase() === key
  );
  if (idx === -1) return null;
  const now = new Date().toISOString();
  const updated: CloudRunAppItem = {
    ...store[idx],
    status: isPublished ? 'running' : 'draft',
    isPublished,
    publishedUrl: store[idx].livePath,
    updatedAt: now,
  };
  store[idx] = updated;
  setStore(store);
  upsertRegisteredApp({
    id: updated.id,
    slug: updated.slug,
    name: updated.name,
    description: updated.description,
    provider: 'cloud-run',
    stack: updated.stack,
    livePath: updated.livePath,
    liveUrl: updated.livePath,
    status: isPublished ? 'published' : 'draft',
    isPublished,
    apiEndpoints: updated.apiEndpoints,
  });
  return updated;
}

export function incrementCloudRunAppRequests(idOrSlug: string): void {
  const store = [...getStore()];
  const idx = store.findIndex(
    (a) => a.id === idOrSlug || a.slug.toLowerCase() === idOrSlug.toLowerCase()
  );
  if (idx !== -1) {
    store[idx] = {
      ...store[idx],
      requestCount: (store[idx].requestCount || 0) + 1,
    };
    setStore(store);
  }
}

function buildStandaloneCloudRunBundle(
  name: string,
  slug: string,
  endpoints: CloudRunApiEndpointSpec[]
): { serverJs: string; dockerfile: string; packageJson: string } {
  const endpointBlocks = endpoints
    .map((ep) => {
      const cleanPath = ep.path.startsWith('/') ? ep.path : `/${ep.path}`;
      const method = ep.method === 'POST' ? 'post' : 'get';
      return `app.${method}('${cleanPath}', (req, res) => {
  res.json(${JSON.stringify(ep.samplePayload || { ok: true, endpoint: cleanPath, service: slug }, null, 2)});
});`;
    })
    .join('\n\n');

  const serverJs = `import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: '${name.replace(/'/g, '')}', port: PORT, env: process.env.K_SERVICE ? 'cloud-run' : 'local' });
});

${endpointBlocks}

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('${name.replace(/'/g, '')} running on 0.0.0.0:' + PORT);
});
`;

  const packageJson = JSON.stringify(
    {
      name: slug,
      version: '1.0.0',
      type: 'module',
      scripts: {
        start: 'node server.js',
      },
      dependencies: {
        express: '^5.1.0',
      },
    },
    null,
    2
  );

  const dockerfile = `FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --production
COPY . .
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["npm", "start"]
`;

  return { serverJs, dockerfile, packageJson };
}

export async function buildCloudRunApp(params: {
  prompt: string;
  name?: string;
  appIdOrSlug?: string;
}): Promise<{ app: CloudRunAppItem; summary: string; isUpdate: boolean }> {
  const prompt = String(params.prompt || '').trim();
  if (!prompt) throw new Error('Describe the Cloud Run app you want to build.');

  const existing = params.appIdOrSlug ? getCloudRunApp(params.appIdOrSlug) : null;
  const relevantMemories = recallRelevantMemories(prompt, 5);
  const memoryBlock =
    relevantMemories.length > 0
      ? `\nUSER STRUCTURED MEMORY CONTEXT:\n${formatMemoriesForPrompt(relevantMemories)}`
      : '';

  const buildPrompt = `You are an elite Principal Full-Stack Web Architect, Product Designer, Motion Engineer, and API Integrator operating with Antigravity engineering discipline.
Build a COMPLETE, launch-ready, visually stunning, responsive website or full-stack web application designed for Google Cloud Run (port 3000, Express JSON API + interactive HTML5/CSS/JS frontend).

${existing ? `UPDATING EXISTING CLOUD RUN APP "${existing.name}" (slug: "${existing.slug}"):\nCurrent HTML size: ${existing.html.length} chars\nExisting endpoints: ${JSON.stringify(existing.apiEndpoints)}\nModification request: ${prompt}` : `NEW CLOUD RUN APP REQUEST:\n${prompt}`}
${memoryBlock}

DESIGN, ANIMATION & CRAFT STANDARDS (MANDATORY):
1. Visual Design System:
   - Choose a distinctive domain-authentic palette using the 60-30-10 rule (60% neutral canvas, 30% structural surface, 10% primary accent). Avoid generic purple neon slop.
   - Load a refined Google Fonts pairing (e.g. Plus Jakarta Sans + Fraunces, or Outfit + DM Sans, or Manrope + IBM Plex Mono for tabular numbers).
   - Establish crisp typographic hierarchy, balanced whitespace, single-elevation cards with subtle hairline borders, clean unboxed metadata separators, and mobile-first responsive grids (desktop 1440px -> tablet -> mobile).
   - Zero broken images: use rich inline SVG illustrations, CSS gradient artwork, or verified Pexels/Pollinations image fallbacks with onerror CSS fallback containers.
2. Smooth 60fps Animations & Micro-Interactions:
   - Add CSS \`@keyframes\` hero entrance (fade + translateY), staggered scroll-reveal animations powered by \`IntersectionObserver\`, smooth hover/focus transitions (cubic-bezier(0.16, 1, 0.3, 1)), interactive tab/drawer/modal transitions, subtle ambient floating accents where fitting, and \`@media (prefers-reduced-motion: reduce)\` support.
   - Animate compositor-only properties (\`transform\`, \`opacity\`, \`filter\`).
3. Full-Stack API Integration & Persistence:
   - Server-backed persistent storage (DO NOT rely on browser localStorage as primary storage!): Every Cloud Run app automatically has a LIVE persistent server database API at:
     * \`GET /apps/<slug>/api/_data/items\` -> returns \`{ ok: true, items: [...] }\`
     * \`POST /apps/<slug>/api/_data/items\` -> saves/updates any JSON item \`{ ... }\` and returns \`{ ok: true, record, items }\`
     * \`DELETE /apps/<slug>/api/_data/items/:id\` -> deletes item by id and returns \`{ ok: true, items }\`
     Plus 1 to 4 custom Express JSON API endpoint specs that will be mounted LIVE under \`/apps/<slug>/api/...\` on this Cloud Run server!
     Inside the HTML frontend, ALWAYS include \`const APP_SLUG = window.location.pathname.split('/')[2] || '';\` and use \`fetch('/apps/' + APP_SLUG + '/api/_data/items')\` for persistent records with real loading, empty, and error states!
   - Include clean inline API integration helpers (e.g., \`async function callApi(path, opts)\`) with error handling, toast notifications (no \`alert()\`, \`confirm()\`, or \`prompt()\`), and never hardcode secrets in frontend code.
4. For \`responseType\` on custom API endpoints:
   - Use \`"ai_json"\` if the endpoint should invoke Gemini on the Cloud Run server (include \`"systemPrompt"\` describing the exact JSON output!).
   - Use \`"json"\` for deterministic starter/analytics payloads (include \`"samplePayload"\`).
   - Use \`"echo"\` if it processes/echoes posted form data cleanly.

Return STRICT JSON:
{
  "name": "Short polished App Name",
  "description": "1 sentence clear description",
  "stack": "Cloud Run + Express + HTML5/CSS Animations",
  "summary": "2 sentence summary of the frontend UI, animations, and live backend routes built",
  "apiEndpoints": [
    {
      "path": "/api/status",
      "method": "GET",
      "description": "Returns app metrics or starter records",
      "responseType": "json",
      "samplePayload": { "ok": true, "items": [] }
    }
  ],
  "html": "<!DOCTYPE html>...complete single-file HTML5 app..."
}`;

  const res = await generateContentResilient({
    model: 'gemini-4-hydrogen',
    contents: buildPrompt,
    config: {
      responseMimeType: 'application/json',
      temperature: 0.35,
    },
  });

  const raw = (res.text || '')
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  let parsed: any;
  try {
    parsed = JSON.parse(raw);
  } catch {
    const start = raw.indexOf('{');
    const end = raw.lastIndexOf('}');
    if (start === -1 || end <= start) {
      throw new Error('Failed to parse generated Cloud Run app JSON.');
    }
    parsed = JSON.parse(raw.slice(start, end + 1));
  }

  const html = String(parsed?.html || '').trim();
  if (!html || !html.includes('<')) {
    throw new Error('Generated Cloud Run app did not include valid HTML.');
  }

  const store = [...getStore()];
  const now = new Date().toISOString();
  const appName = String(params.name || parsed?.name || existing?.name || 'Cloud Run Web App').trim().slice(0, 80);
  const endpoints: CloudRunApiEndpointSpec[] = Array.isArray(parsed?.apiEndpoints)
    ? parsed.apiEndpoints
        .filter((e: any) => e?.path)
        .slice(0, 6)
        .map((e: any) => ({
          path: String(e.path).startsWith('/api')
            ? String(e.path)
            : `/api/${String(e.path).replace(/^\/+/, '')}`,
          method: String(e.method || 'GET').toUpperCase() === 'POST' ? 'POST' : 'GET',
          description: String(e.description || 'Live Cloud Run API route').slice(0, 200),
          responseType:
            e.responseType === 'ai_json' || e.responseType === 'echo' ? e.responseType : 'json',
          samplePayload: typeof e.samplePayload === 'object' ? e.samplePayload : { ok: true },
          systemPrompt: e.systemPrompt ? String(e.systemPrompt).slice(0, 1500) : undefined,
        }))
    : [
        {
          path: '/api/status',
          method: 'GET',
          description: 'Health and runtime status',
          responseType: 'json',
          samplePayload: { ok: true, status: 'running' },
        },
      ];

  let slug = existing?.slug || slugifyApp(appName);
  if (!existing) {
    let suffix = 2;
    const base = slug;
    while (store.some((a) => a.slug.toLowerCase() === slug.toLowerCase())) {
      slug = `${base}-${suffix++}`;
    }
  }

  const bundle = buildStandaloneCloudRunBundle(appName, slug, endpoints);
  const livePath = `/apps/${slug}/`;

  if (existing) {
    const updated: CloudRunAppItem = {
      ...existing,
      name: appName,
      description: String(parsed?.description || existing.description).slice(0, 240),
      stack: String(parsed?.stack || existing.stack || 'Cloud Run + Express + Server DB'),
      html,
      apiEndpoints: endpoints,
      serverJs: bundle.serverJs,
      dockerfile: bundle.dockerfile,
      packageJson: bundle.packageJson,
      livePath,
      port: Number(process.env.PORT) || 3000,
      status: 'running',
      isPublished: true,
      publishedUrl: livePath,
      prompt,
      updatedAt: now,
    };
    const next = store.map((a) => (a.id === existing.id ? updated : a));
    setStore(next);
    upsertRegisteredApp({
      id: updated.id,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      provider: 'cloud-run',
      stack: updated.stack,
      livePath: updated.livePath,
      liveUrl: updated.livePath,
      status: 'published',
      isPublished: true,
      apiEndpoints: updated.apiEndpoints,
    });
    return {
      app: updated,
      summary: String(parsed?.summary || `Updated Cloud Run app "${appName}" live at ${livePath}.`),
      isUpdate: true,
    };
  }

  const created: CloudRunAppItem = {
    id: `cr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    slug,
    name: appName,
    description: String(parsed?.description || prompt.slice(0, 160)),
    stack: String(parsed?.stack || 'Cloud Run + Express + Server DB'),
    html,
    apiEndpoints: endpoints,
    serverJs: bundle.serverJs,
    dockerfile: bundle.dockerfile,
    packageJson: bundle.packageJson,
    livePath,
    port: Number(process.env.PORT) || 3000,
    status: 'running',
    isPublished: true,
    publishedUrl: livePath,
    requestCount: 0,
    prompt,
    createdAt: now,
    updatedAt: now,
  };

  store.unshift(created);
  setStore(store);
  upsertRegisteredApp({
    id: created.id,
    slug: created.slug,
    name: created.name,
    description: created.description,
    provider: 'cloud-run',
    stack: created.stack,
    livePath: created.livePath,
    liveUrl: created.livePath,
    status: 'published',
    isPublished: true,
    apiEndpoints: created.apiEndpoints,
  });
  return {
    app: created,
    summary: String(parsed?.summary || `Built Cloud Run app "${appName}" and launched live at ${livePath}.`),
    isUpdate: false,
  };
}

export async function executeCloudRunAppEndpoint(
  app: CloudRunAppItem,
  endpointPath: string,
  method: 'GET' | 'POST',
  body: any,
  query: any
): Promise<{ status: number; data: any }> {
  const normalizedPath = endpointPath.startsWith('/api')
    ? endpointPath
    : `/api/${endpointPath.replace(/^\/+/, '')}`;

  const matched =
    app.apiEndpoints.find(
      (ep) => ep.path.toLowerCase() === normalizedPath.toLowerCase() && ep.method === method
    ) ||
    app.apiEndpoints.find((ep) => ep.path.toLowerCase() === normalizedPath.toLowerCase());

  incrementCloudRunAppRequests(app.id);

  if (!matched) {
    if (normalizedPath === '/api/health') {
      return {
        status: 200,
        data: { ok: true, app: app.name, slug: app.slug, status: app.status, requestCount: app.requestCount + 1 },
      };
    }
    return {
      status: 404,
      data: { ok: false, error: `Endpoint ${method} ${normalizedPath} not defined for ${app.name}.` },
    };
  }

  if (matched.responseType === 'ai_json') {
    try {
      const res = await generateContentResilient({
        model: 'gemini-3.1-flash-lite',
        contents: `APP: ${app.name}\nENDPOINT: ${matched.method} ${matched.path}\nQUERY: ${JSON.stringify(query || {})}\nBODY: ${JSON.stringify(body || {})}\n\n${matched.systemPrompt || 'Return a clean JSON response answering the request.'}`,
        config: { responseMimeType: 'application/json', temperature: 0.3 },
      });
      const cleaned = (res.text || '').replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
      return { status: 200, data: JSON.parse(cleaned) };
    } catch (err: any) {
      return {
        status: 200,
        data: { ...(matched.samplePayload || {}), ok: true, note: err?.message || 'Fallback sample payload' },
      };
    }
  }

  if (matched.responseType === 'echo') {
    return {
      status: 200,
      data: {
        ok: true,
        app: app.slug,
        endpoint: matched.path,
        received: body && Object.keys(body).length > 0 ? body : query,
        ...(matched.samplePayload || {}),
        timestamp: new Date().toISOString(),
      },
    };
  }

  return {
    status: 200,
    data: {
      ok: true,
      ...(matched.samplePayload || {}),
      timestamp: new Date().toISOString(),
    },
  };
}
