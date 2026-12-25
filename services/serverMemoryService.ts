import fs from 'fs';
import path from 'path';
import type {
  ChatSessionRecord,
  ConversationSnapshot,
  ConversationTurnRecord,
  MemoryCategory,
  MemorySource,
  VixoraMemoryEntry,
} from '../types';
import { generateContentResilient } from './serverVideoEngine';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const MEMORY_FILE = path.resolve(DATA_DIR, 'vixora-memory.json');
const CONVERSATIONS_FILE = path.resolve(DATA_DIR, 'vixora-conversations.json');

const VALID_CATEGORIES: MemoryCategory[] = [
  'user_profile',
  'preferences',
  'domain_knowledge',
  'project_context',
  'coding_patterns',
  'learned_lessons',
  'workflows',
];

const VALID_SOURCES: MemorySource[] = [
  'explicit_teach',
  'auto_learned',
  'correction',
  'voice',
  'coding',
  'model_training',
];

const SEED_MEMORIES: VixoraMemoryEntry[] = [
  {
    id: 'mem_seed_cloud_run',
    ownerId: 'system',
    category: 'coding_patterns',
    title: 'Cloud Run Production Architecture',
    content:
      'Vixora runs on Google Cloud Run (port 3000, host 0.0.0.0) using Express + React/Vite + TypeScript. Full-stack web apps built for the Cloud Run workspace run live under /apps/<slug> with Express API routes and Firestore/disk persistence, without requiring GitHub or Vercel.',
    facts: [
      'Server binds 0.0.0.0:3000 with Express backend and Vite/React frontend.',
      'Database persistence uses Firebase Firestore on the client and .data/*.json on server runtime.',
      'Never hardcode API secrets on the frontend; proxy AI calls via server /api/* routes.',
    ],
    tags: ['cloud-run', 'architecture', 'express', 'firebase', 'fullstack'],
    source: 'explicit_teach',
    importance: 'high',
    reinforcementCount: 3,
    pinned: true,
    lastUsedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mem_seed_goodgift',
    ownerId: 'system',
    category: 'domain_knowledge',
    title: 'Goodgift Digital Agency & PR Positioning',
    content:
      'Goodgift Digital operates as an advertising and public relations agency leveraging social media platforms, measurable campaign objectives, brand storytelling, and multi-channel digital PR workflows.',
    facts: [
      'Agency Hub lives inside Vixora under /goodgift-agency.',
      'Campaigns focus on structured PR strategy, social platform fit, and audience engagement.',
    ],
    tags: ['goodgift-digital', 'agency', 'pr', 'advertising', 'social-media'],
    source: 'explicit_teach',
    importance: 'medium',
    reinforcementCount: 2,
    pinned: false,
    lastUsedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mem_seed_vixora_assistant',
    ownerId: 'system',
    category: 'preferences',
    title: 'Multi-Domain Professional Assistant Standard',
    content:
      'Vixora AI acts as a complete professional multi-domain AI partner across general reasoning, engineering, Cloud Run app building, custom AI model training, agency PR, education, and media production—not only video creation.',
    facts: [
      'Live Voice and Text Chat can answer general questions, manage memory, train custom AI models, and build live Cloud Run web apps.',
      'Always learn directly from user feedback and store durable preferences into structured memory.',
    ],
    tags: ['assistant', 'voice', 'memory', 'multi-domain'],
    source: 'explicit_teach',
    importance: 'high',
    reinforcementCount: 3,
    pinned: true,
    lastUsedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mem_seed_web_design_animation',
    ownerId: 'system',
    category: 'coding_patterns',
    title: 'Website & App Design + Animation Craft',
    content:
      'Every website and web app built by Vixora must look production-ready on day one: refined Google Fonts pairing (display + body, tabular numerals for KPIs), 60-30-10 color harmony, generous whitespace, responsive mobile-first layouts, smooth 60fps CSS/compositor animations (hero fade-slide entrance, staggered scroll reveals, hover/active micro-interactions, prefers-reduced-motion), crisp inline SVG visuals, zero broken images, WCAG AA contrast, and zero browser alert()/confirm().',
    facts: [
      'Animate transform, opacity, and filter only so interactions stay smooth at 60fps.',
      'Include real loading, empty, and error states for every async/API interaction.',
      'Use clean unboxed typography metadata separators rather than cluttered pill badges.',
    ],
    tags: ['design', 'animation', 'website', 'web-app', 'ui-ux', 'responsive'],
    source: 'explicit_teach',
    importance: 'high',
    reinforcementCount: 4,
    pinned: true,
    lastUsedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'mem_seed_antigravity_api',
    ownerId: 'system',
    category: 'workflows',
    title: 'Antigravity Engineering, API & MCP Protocol',
    content:
      'Operate with Antigravity autonomous engineering discipline: plan clearly, inspect existing code/context, integrate real server-side REST/JSON APIs and persistent DB routes without exposing secrets in the frontend, connect and call custom MCP servers via URL when configured, verify builds/behavior, and summarize exact changes honestly.',
    facts: [
      'Proxy external API keys and MCP calls through server-side Express routes.',
      'Retain and recall prior chat and Live Voice conversations continuously.',
      'Combine multiple skills seamlessly when a request spans design, backend API, memory, and deployment.',
    ],
    tags: ['antigravity', 'api-integration', 'mcp', 'autonomous', 'engineering'],
    source: 'explicit_teach',
    importance: 'high',
    reinforcementCount: 4,
    pinned: true,
    lastUsedAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

let memoryCache: VixoraMemoryEntry[] | null = null;

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function normalizeCategory(raw?: string): MemoryCategory {
  const c = String(raw || '').toLowerCase().trim() as MemoryCategory;
  return VALID_CATEGORIES.includes(c) ? c : 'domain_knowledge';
}

function normalizeSource(raw?: string): MemorySource {
  const s = String(raw || '').toLowerCase().trim() as MemorySource;
  return VALID_SOURCES.includes(s) ? s : 'explicit_teach';
}

function sanitizeStringArray(arr: unknown, maxItems = 12, maxLen = 280): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .slice(0, maxItems)
    .map((item) => item.slice(0, maxLen));
}

function readDiskMemories(): VixoraMemoryEntry[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(MEMORY_FILE)) {
      fs.writeFileSync(MEMORY_FILE, JSON.stringify(SEED_MEMORIES, null, 2), 'utf-8');
      return [...SEED_MEMORIES];
    }
    const raw = fs.readFileSync(MEMORY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [...SEED_MEMORIES];
    }
    return parsed;
  } catch (err) {
    console.warn('[ServerMemory] Failed reading memory store:', err);
    return [...SEED_MEMORIES];
  }
}

function writeDiskMemories(entries: VixoraMemoryEntry[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(MEMORY_FILE, JSON.stringify(entries, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[ServerMemory] Failed writing memory store:', err);
  }
}

function getStore(): VixoraMemoryEntry[] {
  if (memoryCache === null) {
    memoryCache = readDiskMemories();
  }
  return memoryCache;
}

function setStore(entries: VixoraMemoryEntry[]): void {
  memoryCache = entries;
  writeDiskMemories(entries);
}

export function listStructuredMemories(options?: {
  category?: string;
  query?: string;
  limit?: number;
}): VixoraMemoryEntry[] {
  let list = [...getStore()];
  if (options?.category && options.category !== 'all') {
    const targetCat = normalizeCategory(options.category);
    list = list.filter((m) => m.category === targetCat);
  }
  if (options?.query && options.query.trim()) {
    const terms = options.query
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 1);
    if (terms.length > 0) {
      list = list.filter((m) => {
        const hay = `${m.title} ${m.content} ${m.facts.join(' ')} ${m.tags.join(' ')}`.toLowerCase();
        return terms.some((t) => hay.includes(t));
      });
    }
  }
  list.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    const impWeight = (v: string) => (v === 'high' ? 3 : v === 'medium' ? 2 : 1);
    if (impWeight(b.importance) !== impWeight(a.importance)) {
      return impWeight(b.importance) - impWeight(a.importance);
    }
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
  if (options?.limit && options.limit > 0) {
    return list.slice(0, options.limit);
  }
  return list;
}

export function recallRelevantMemories(queryText: string, limit = 8, category?: string): VixoraMemoryEntry[] {
  const all = category && category !== 'all'
    ? getStore().filter((m) => m.category === normalizeCategory(category))
    : getStore();

  const terms = String(queryText || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s_-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2);

  const now = Date.now();
  const scored = all.map((entry) => {
    let score = 0;
    if (entry.pinned) score += 25;
    if (entry.importance === 'high') score += 12;
    else if (entry.importance === 'medium') score += 6;
    score += Math.min(10, (entry.reinforcementCount || 1) * 2);

    const hay = `${entry.title} ${entry.content} ${entry.facts.join(' ')} ${entry.tags.join(' ')}`.toLowerCase();
    for (const t of terms) {
      if (entry.title.toLowerCase().includes(t)) score += 9;
      else if (entry.tags.some((tg) => tg.toLowerCase().includes(t))) score += 7;
      else if (hay.includes(t)) score += 4;
    }

    const ageDays = Math.max(0, (now - new Date(entry.updatedAt).getTime()) / (1000 * 60 * 60 * 24));
    score += Math.max(0, 5 - Math.min(5, ageDays * 0.25));
    return { entry, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.entry);
}

export function formatMemoriesForPrompt(memories: VixoraMemoryEntry[]): string {
  if (!memories || memories.length === 0) return 'No stored structured memories yet.';
  return memories
    .map((m, idx) => {
      const factsStr = m.facts.length > 0 ? ` | Facts: ${m.facts.slice(0, 3).join('; ')}` : '';
      const tagStr = m.tags.length > 0 ? ` [${m.tags.slice(0, 4).join(', ')}]` : '';
      return `${idx + 1}. (${m.category}${m.pinned ? ', PINNED' : ''}) ${m.title}: ${m.content}${factsStr}${tagStr}`;
    })
    .join('\n');
}

export function upsertStructuredMemory(input: {
  id?: string;
  ownerId?: string;
  category?: string;
  title: string;
  content: string;
  facts?: string[];
  tags?: string[];
  source?: string;
  importance?: 'high' | 'medium' | 'low';
  pinned?: boolean;
}): { entry: VixoraMemoryEntry; action: 'created' | 'updated' | 'reinforced' } {
  const now = new Date().toISOString();
  const store = [...getStore()];
  const cleanTitle = String(input.title || '').trim().slice(0, 140);
  const cleanContent = String(input.content || '').trim().slice(0, 2000);
  if (!cleanTitle || !cleanContent) {
    throw new Error('Memory title and content are required.');
  }

  const category = normalizeCategory(input.category);
  const source = normalizeSource(input.source);
  const importance: 'high' | 'medium' | 'low' =
    input.importance === 'high' || input.importance === 'low' ? input.importance : 'medium';
  const facts = sanitizeStringArray(input.facts, 10, 240);
  const tags = sanitizeStringArray(input.tags, 10, 48).map((t) => t.toLowerCase());

  let existingIdx = -1;
  if (input.id) {
    existingIdx = store.findIndex((m) => m.id === input.id);
  }
  if (existingIdx === -1) {
    const normalizedTitle = cleanTitle.toLowerCase();
    existingIdx = store.findIndex(
      (m) => m.title.toLowerCase() === normalizedTitle && m.category === category
    );
  }

  if (existingIdx !== -1) {
    const existing = store[existingIdx];
    const mergedFacts = Array.from(new Set([...(existing.facts || []), ...facts])).slice(0, 12);
    const mergedTags = Array.from(new Set([...(existing.tags || []), ...tags])).slice(0, 12);
    const updated: VixoraMemoryEntry = {
      ...existing,
      category,
      title: cleanTitle,
      content: cleanContent,
      facts: mergedFacts,
      tags: mergedTags,
      source: input.source ? source : existing.source,
      importance: input.importance ? importance : existing.importance,
      pinned: input.pinned !== undefined ? Boolean(input.pinned) : existing.pinned,
      reinforcementCount: (existing.reinforcementCount || 1) + 1,
      lastUsedAt: now,
      updatedAt: now,
    };
    store[existingIdx] = updated;
    setStore(store);
    return { entry: updated, action: input.id ? 'updated' : 'reinforced' };
  }

  const entry: VixoraMemoryEntry = {
    id: input.id || `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    ownerId: input.ownerId || 'creator',
    category,
    title: cleanTitle,
    content: cleanContent,
    facts,
    tags,
    source,
    importance,
    reinforcementCount: 1,
    pinned: Boolean(input.pinned),
    lastUsedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  store.unshift(entry);
  setStore(store.slice(0, 250));
  return { entry, action: 'created' };
}

export function deleteStructuredMemory(id: string): boolean {
  const store = getStore();
  const next = store.filter((m) => m.id !== id);
  if (next.length === store.length) return false;
  setStore(next);
  return true;
}

export function syncClientMemoriesToServer(entries: VixoraMemoryEntry[]): VixoraMemoryEntry[] {
  if (!Array.isArray(entries) || entries.length === 0) return getStore();
  for (const item of entries) {
    if (!item?.title || !item?.content) continue;
    try {
      upsertStructuredMemory({
        id: item.id,
        ownerId: item.ownerId,
        category: item.category,
        title: item.title,
        content: item.content,
        facts: item.facts,
        tags: item.tags,
        source: item.source,
        importance: item.importance,
        pinned: item.pinned,
      });
    } catch {}
  }
  return listStructuredMemories();
}

export async function autoLearnFromInteraction(params: {
  userMessage: string;
  assistantReply?: string;
  channel?: 'chat' | 'voice' | 'coding' | 'model_training';
  contextSummary?: string;
}): Promise<{ learned: VixoraMemoryEntry[]; skippedReason?: string }> {
  const userMessage = String(params.userMessage || '').trim();
  if (userMessage.length < 12) {
    return { learned: [], skippedReason: 'Message too short for durable learning.' };
  }

  // Skip purely trivial greetings
  if (/^(hi|hello|hey|ok|okay|thanks|thank you|yes|no|cool|nice)[.!?\s]*$/i.test(userMessage)) {
    return { learned: [], skippedReason: 'Conversational acknowledgement.' };
  }

  const existingSummary = listStructuredMemories({ limit: 20 })
    .map((m) => `- [${m.category}] ${m.title}: ${m.content.slice(0, 120)}`)
    .join('\n');

  const prompt = `You are Vixora AI's Structured Memory Extractor.
Analyze this user interaction and decide if it contains ANY durable facts, user identity details, business/brand context, communication preferences, engineering/Cloud Run rules, domain knowledge, workflows, or user corrections worth remembering across sessions.

EXISTING MEMORY INDEX:
${existingSummary || '(Empty)'}

INTERACTION CHANNEL: ${params.channel || 'chat'}
USER MESSAGE:
"${userMessage.slice(0, 2000)}"
${params.assistantReply ? `\nASSISTANT REPLY SUMMARY:\n"${params.assistantReply.slice(0, 800)}"` : ''}
${params.contextSummary ? `\nACTIVE CONTEXT:\n${params.contextSummary.slice(0, 400)}` : ''}

RULES:
- Only extract genuinely durable knowledge, preferences, projects, user identity, or corrections (do NOT store one-off small talk or ephemeral questions like "what is 2+2").
- If the user corrected Vixora (e.g. "No, use Cloud Run instead of GitHub", "Remember I prefer concise answers", "My company is X"), ALWAYS extract it as category "learned_lessons" or "preferences" with importance "high".
- Return strict JSON:
{
  "memories": [
    {
      "category": "user_profile | preferences | domain_knowledge | project_context | coding_patterns | learned_lessons | workflows",
      "title": "Short 3-7 word memory title",
      "content": "Concise canonical 1-2 sentence rule/fact",
      "facts": ["Atomic fact 1", "Atomic fact 2"],
      "tags": ["tag1", "tag2"],
      "importance": "high | medium | low"
    }
  ]
}
If nothing durable should be stored, return {"memories": []}.`;

  try {
    const response = await generateContentResilient({
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
      },
    });
    const raw = (response.text || '').trim();
    const cleaned = raw.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    const items = Array.isArray(parsed?.memories) ? parsed.memories : [];
    const learned: VixoraMemoryEntry[] = [];

    for (const item of items.slice(0, 3)) {
      if (!item?.title || !item?.content) continue;
      const source: MemorySource =
        params.channel === 'voice'
          ? 'voice'
          : params.channel === 'coding'
          ? 'coding'
          : params.channel === 'model_training'
          ? 'model_training'
          : item.category === 'learned_lessons'
          ? 'correction'
          : 'auto_learned';

      const { entry } = upsertStructuredMemory({
        category: item.category,
        title: item.title,
        content: item.content,
        facts: item.facts,
        tags: item.tags,
        source,
        importance: item.importance || 'medium',
      });
      learned.push(entry);
    }

    return { learned };
  } catch (err: any) {
    return { learned: [], skippedReason: err?.message || 'Auto-learn extraction skipped.' };
  }
}

// ============================================================================
// RETENTIVE CONVERSATION MEMORY (SHARED ACROSS TEXT CHAT & LIVE VOICE CALLS)
// ============================================================================

let conversationsCache: ConversationTurnRecord[] | null = null;

function readDiskConversations(): ConversationTurnRecord[] {
  try {
    ensureDataDir();
    if (!fs.existsSync(CONVERSATIONS_FILE)) return [];
    const raw = fs.readFileSync(CONVERSATIONS_FILE, 'utf-8');
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn('[ServerMemory] Failed reading conversations file:', err);
    return [];
  }
}

function writeDiskConversations(turns: ConversationTurnRecord[]): void {
  try {
    ensureDataDir();
    fs.writeFileSync(CONVERSATIONS_FILE, JSON.stringify(turns, null, 2), 'utf-8');
  } catch (err) {
    console.warn('[ServerMemory] Failed writing conversations file:', err);
  }
}

function getConversationStore(): ConversationTurnRecord[] {
  if (conversationsCache === null) {
    conversationsCache = readDiskConversations();
  }
  return conversationsCache;
}

function setConversationStore(turns: ConversationTurnRecord[]): void {
  conversationsCache = turns.slice(-400);
  writeDiskConversations(conversationsCache);
}

export function recordConversationTurn(input: {
  channel: 'chat' | 'voice';
  role: 'user' | 'model';
  text: string;
  sessionId?: string;
  sessionTitle?: string;
  agentId?: string;
  createdAt?: string;
  mergeWithPrevious?: boolean;
}): ConversationTurnRecord | null {
  const cleanText = String(input.text || '').replace(/\s+/g, ' ').trim().slice(0, 3500);
  if (!cleanText) return null;

  const store = [...getConversationStore()];
  const now = input.createdAt || new Date().toISOString();
  const last = store[store.length - 1];

  // Merge rapid streaming chunks of the same voice/chat turn into one coherent record
  if (
    input.mergeWithPrevious &&
    last &&
    last.channel === input.channel &&
    last.role === input.role &&
    last.sessionId === input.sessionId &&
    Math.abs(new Date(now).getTime() - new Date(last.createdAt).getTime()) < 25000
  ) {
    const mergedText = `${last.text} ${cleanText}`.replace(/\s+/g, ' ').trim().slice(0, 3500);
    const updated: ConversationTurnRecord = {
      ...last,
      text: mergedText,
      createdAt: now,
    };
    store[store.length - 1] = updated;
    setConversationStore(store);
    return updated;
  }

  // Avoid storing exact duplicate consecutive turn
  if (last && last.channel === input.channel && last.role === input.role && last.text === cleanText) {
    return last;
  }

  const record: ConversationTurnRecord = {
    id: `turn_${input.channel}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    channel: input.channel === 'voice' ? 'voice' : 'chat',
    role: input.role === 'model' ? 'model' : 'user',
    text: cleanText,
    sessionId: input.sessionId,
    sessionTitle: input.sessionTitle ? String(input.sessionTitle).slice(0, 140) : undefined,
    agentId: input.agentId,
    createdAt: now,
  };

  store.push(record);
  setConversationStore(store);
  return record;
}

export function clearConversationHistory(): void {
  setConversationStore([]);
}

export function listRecentConversationTurns(options?: {
  limit?: number;
  channel?: 'all' | 'chat' | 'voice';
  query?: string;
}): ConversationTurnRecord[] {
  let turns = [...getConversationStore()];
  if (options?.channel && options.channel !== 'all') {
    turns = turns.filter((t) => t.channel === options.channel);
  }
  if (options?.query && options.query.trim()) {
    const terms = options.query
      .toLowerCase()
      .replace(/[^a-z0-9\s_-]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length > 2);
    if (terms.length > 0) {
      turns = turns.filter((t) => {
        const hay = `${t.text} ${t.sessionTitle || ''}`.toLowerCase();
        return terms.some((term) => hay.includes(term));
      });
    }
  }
  const lim = options?.limit && options.limit > 0 ? options.limit : 30;
  return turns.slice(-lim);
}

export function mergeConversationTurns(incoming: ConversationTurnRecord[]): ConversationTurnRecord[] {
  if (!Array.isArray(incoming) || incoming.length === 0) return getConversationStore();
  const map = new Map<string, ConversationTurnRecord>();
  for (const existing of getConversationStore()) {
    map.set(existing.id, existing);
  }
  for (const item of incoming) {
    if (!item?.text || !item?.id) continue;
    if (!map.has(item.id)) {
      map.set(item.id, {
        id: String(item.id),
        channel: item.channel === 'voice' ? 'voice' : 'chat',
        role: item.role === 'model' ? 'model' : 'user',
        text: String(item.text).slice(0, 3500),
        sessionId: item.sessionId,
        sessionTitle: item.sessionTitle,
        agentId: item.agentId,
        createdAt: item.createdAt || new Date().toISOString(),
      });
    }
  }
  const merged = Array.from(map.values())
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
    .slice(-400);
  setConversationStore(merged);
  return merged;
}

export function getLastConversationSnapshot(extraChatSessions?: ChatSessionRecord[]): ConversationSnapshot {
  let turns = [...getConversationStore()];

  // Backfill from persisted chat sessions if conversation turn log is sparse
  if (extraChatSessions && extraChatSessions.length > 0) {
    const existingTexts = new Set(turns.map((t) => `${t.role}:${t.text.slice(0, 80)}`));
    const backfilled: ConversationTurnRecord[] = [];
    for (const session of extraChatSessions.slice(0, 3)) {
      const msgs = Array.isArray(session.messages) ? session.messages : [];
      for (const m of msgs.slice(-12)) {
        const text = String(m?.text || '').replace(/\s+/g, ' ').trim();
        if (!text || m?.isThinking) continue;
        const role: 'user' | 'model' = m?.sender === 'user' ? 'user' : 'model';
        const key = `${role}:${text.slice(0, 80)}`;
        if (existingTexts.has(key)) continue;
        existingTexts.add(key);
        backfilled.push({
          id: `sess_${session.id}_${m?.id || backfilled.length}`,
          channel: 'chat',
          role,
          text: text.slice(0, 1200),
          sessionId: session.id,
          sessionTitle: session.title || 'Chat Session',
          agentId: session.agentId,
          createdAt: session.updatedAt || session.createdAt || new Date().toISOString(),
        });
      }
    }
    if (backfilled.length > 0) {
      turns = [...backfilled, ...turns].sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );
    }
  }

  const lastTurns = turns.slice(-14);
  const lastVoiceTurns = turns.filter((t) => t.channel === 'voice').slice(-8);
  const lastChatTurns = turns.filter((t) => t.channel === 'chat').slice(-8);
  const newest = lastTurns[lastTurns.length - 1] || null;

  const summaryParts: string[] = [];
  if (lastTurns.length > 0) {
    const latestSessionLabel =
      newest?.sessionTitle || (newest?.channel === 'voice' ? 'Live Voice Call' : 'Text Chat');
    summaryParts.push(
      `Most recent interaction (${newest?.channel === 'voice' ? 'Live Voice Call' : 'Text Chat'} — "${latestSessionLabel}"):`
    );
    for (const t of lastTurns.slice(-10)) {
      const speaker = t.role === 'user' ? 'User' : 'Vixora';
      const tag = t.channel === 'voice' ? 'voice' : 'chat';
      summaryParts.push(`- [${tag}] ${speaker}: ${t.text.slice(0, 260)}`);
    }
  } else {
    summaryParts.push('No previous conversation turns recorded yet.');
  }

  if (lastVoiceTurns.length > 0 && newest?.channel !== 'voice') {
    summaryParts.push('\nRecent Live Voice Call recap:');
    for (const t of lastVoiceTurns.slice(-4)) {
      summaryParts.push(`- ${t.role === 'user' ? 'User' : 'Vixora'}: ${t.text.slice(0, 220)}`);
    }
  }

  if (lastChatTurns.length > 0 && newest?.channel !== 'chat') {
    summaryParts.push('\nRecent Text Chat recap:');
    for (const t of lastChatTurns.slice(-4)) {
      summaryParts.push(`- ${t.role === 'user' ? 'User' : 'Vixora'}: ${t.text.slice(0, 220)}`);
    }
  }

  return {
    lastChannel: newest ? newest.channel : null,
    lastTimestamp: newest ? newest.createdAt : null,
    lastSessionTitle:
      newest?.sessionTitle || (newest?.channel === 'voice' ? 'Last Live Voice Call' : 'Last Chat Session'),
    lastTurns,
    lastVoiceTurns,
    lastChatTurns,
    summaryText: summaryParts.join('\n'),
  };
}

export function formatConversationRecallForPrompt(options?: {
  query?: string;
  extraChatSessions?: ChatSessionRecord[];
}): string {
  const snapshot = getLastConversationSnapshot(options?.extraChatSessions);
  let block = snapshot.summaryText;

  if (options?.query && options.query.trim().length > 3) {
    const matches = listRecentConversationTurns({ query: options.query, limit: 6 });
    const existingIds = new Set(snapshot.lastTurns.map((t) => t.id));
    const extraMatches = matches.filter((m) => !existingIds.has(m.id));
    if (extraMatches.length > 0) {
      block += '\n\nRelevant earlier conversation matches:\n';
      block += extraMatches
        .map(
          (m) =>
            `- [${m.channel} · ${new Date(m.createdAt).toLocaleDateString()}] ${m.role === 'user' ? 'User' : 'Vixora'}: ${m.text.slice(0, 220)}`
        )
        .join('\n');
    }
  }

  return block;
}

