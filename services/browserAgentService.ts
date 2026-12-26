import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { IncomingMessage } from 'http';
import { WebSocket } from 'ws';
import { closeBrowser } from './browserTool.js';
import { generateRoutedTextOrJson } from './aiRouterService';
import { AGENT_SYSTEM_PROMPT } from './extension/systemPrompt';

export type BrowserEngine = 'playwright' | 'extension';
export type PairedDeviceType = 'chrome_extension' | 'android';

export interface PairedDeviceMeta {
  deviceType?: PairedDeviceType;
  model?: string;
  osVersion?: string;
  appVersion?: string;
}

export interface AndroidScreenSummary {
  packageName: string;
  activityName?: string;
  windowTitle?: string;
  isChrome?: boolean;
  elementCount?: number;
  updatedAt: string;
}

export interface AndroidBridgeState {
  connected: boolean;
  deviceId: string | null;
  label: string | null;
  model: string | null;
  osVersion: string | null;
  appVersion: string | null;
  accessibilityEnabled: boolean;
  screenCaptureEnabled: boolean;
  screenCaptureActive: boolean;
  emergencyStop: boolean;
  foregroundServiceRunning: boolean;
  batteryLevel: number | null;
  networkType: string | null;
  connectedAt: string | null;
  lastPingAt: string | null;
  lastScreen: AndroidScreenSummary | null;
  lastFrameDataUrl: string | null;
  lastFrameAt: string | null;
  lastVisionSummary?: string | null;
  pairedAndroidCount: number;
}

export interface AndroidTaskStep {
  index: number;
  action: string;
  summary: string;
  status: 'ok' | 'error' | 'blocked';
  timestamp: string;
}

export type AndroidTaskStatus =
  | 'scheduled'
  | 'queued'
  | 'running'
  | 'awaiting_verification'
  | 'paused'
  | 'completed'
  | 'stopped'
  | 'failed';

export interface AndroidDeviceTask {
  id: string;
  goal: string;
  status: AndroidTaskStatus;
  createdBy: 'web' | 'android_app' | 'voice' | 'chat';
  createdAt: string;
  updatedAt: string;
  lastSummary: string;
  scheduledFor?: string | null;
  error?: string | null;
  maxSteps: number;
  steps: AndroidTaskStep[];
}

export interface AndroidChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  channel?: 'chat' | 'voice' | 'task';
  actionBadge?: string | null;
  taskId?: string | null;
  timestamp: string;
}

export interface PendingAndroidVerification {
  id: string;
  taskId?: string | null;
  question: string;
  context?: string | null;
  options: string[];
  createdAt: string;
  source: 'task' | 'chat' | 'voice';
}

export const ANDROID_ALLOWED_COMMANDS = new Set([
  'inspect_screen',
  'tag_screen',
  'clear_tags',
  'cursor_move',
  'cursor_hide',
  'get_screen_text',
  'find_elements',
  'tap',
  'tap_coordinates',
  'swipe',
  'scroll',
  'input_text',
  'edit_field',
  'press_back',
  'press_home',
  'open_recents',
  'open_app',
  'open_url',
  'chrome_navigate',
  'chrome_get_page',
  'chrome_scroll',
  'chrome_click',
  'chrome_input',
  'request_screen_frame',
  'stop_screen_capture',
  'device_info'
]);

export interface PlaywrightLiveState {
  running: boolean;
  viewport: 'desktop' | 'mobile';
  dimensions: { width: number; height: number };
  currentUrl: string | null;
  title: string | null;
  lastActionLabel: string | null;
  lastFrameDataUrl: string | null;
  lastUpdatedAt: string | null;
  isTaskRunning: boolean;
  lastGoal: string | null;
  lastAnswer: string | null;
  steps: Array<{
    step: number;
    tool: string;
    label: string;
    ok: boolean;
    preview: string;
    timestamp: string;
  }>;
}

export interface BrowserTabInfo {
  id: number;
  windowId?: number;
  title: string;
  url: string;
  active: boolean;
  pinned?: boolean;
  status?: string;
  automatable?: boolean;
}

export interface BrowserActionLogEntry {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
  status: 'ok' | 'blocked' | 'pending' | 'error' | 'info';
  url?: string;
  source?: 'task' | 'direct' | 'voice' | 'chat' | 'mcp' | 'android';
}

export interface PendingBrowserApproval {
  id: string;
  action: string;
  reason: string;
  summary: string;
  targetUrl?: string;
  params: Record<string, any>;
  createdAt: string;
}

export interface BrowserTaskRun {
  id: string;
  goal: string;
  status: 'running' | 'awaiting_approval' | 'completed' | 'stopped' | 'error';
  steps: Array<{
    step: number;
    action: string;
    thought: string;
    detail: string;
    status: 'ok' | 'pending' | 'error' | 'rejected';
    timestamp: string;
  }>;
  finalMessage?: string;
  lastScreenshotDataUrl?: string;
  startedAt: string;
  finishedAt?: string;
}

interface PersistedBrowserState {
  tokenHashes: Array<{
    id: string;
    label: string;
    hash: string;
    createdAt: string;
    lastSeenAt?: string;
    deviceType?: PairedDeviceType;
    model?: string;
    osVersion?: string;
    appVersion?: string;
  }>;
  confirmMode: 'sensitive' | 'every';
  activeEngine: BrowserEngine;
  extensionEnabled: boolean;
  logs: BrowserActionLogEntry[];
  androidTasks: AndroidDeviceTask[];
  androidChatHistory: AndroidChatMessage[];
  extensionInstallSecret?: string;
}

const DATA_DIR = path.join(process.cwd(), '.data');
const STATE_FILE = path.join(DATA_DIR, 'browser_agent_state.json');

function sha256(val: string): string {
  return crypto.createHash('sha256').update(val).digest('hex');
}

function loadPersistedState(): PersistedBrowserState {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      const engine: BrowserEngine = parsed.activeEngine === 'extension' ? 'extension' : 'playwright';
      const loadedTasks: AndroidDeviceTask[] = Array.isArray(parsed.androidTasks)
        ? parsed.androidTasks.slice(0, 40).map((t: AndroidDeviceTask) => ({
            ...t,
            status: t.status === 'running' || t.status === 'awaiting_verification' ? 'paused' : t.status,
            scheduledFor: typeof t.scheduledFor === 'string' ? t.scheduledFor : null,
            steps: Array.isArray(t.steps) ? t.steps : []
          }))
        : [];
      const loadedChat: AndroidChatMessage[] = Array.isArray(parsed.androidChatHistory)
        ? parsed.androidChatHistory.slice(-100)
        : [];
      return {
        tokenHashes: Array.isArray(parsed.tokenHashes) ? parsed.tokenHashes : [],
        confirmMode: parsed.confirmMode === 'every' ? 'every' : 'sensitive',
        activeEngine: engine,
        extensionEnabled: typeof parsed.extensionEnabled === 'boolean' ? parsed.extensionEnabled : engine === 'extension',
        logs: Array.isArray(parsed.logs) ? parsed.logs.slice(0, 120) : [],
        androidTasks: loadedTasks,
        androidChatHistory: loadedChat,
        extensionInstallSecret: typeof parsed.extensionInstallSecret === 'string' && parsed.extensionInstallSecret.length >= 16
          ? parsed.extensionInstallSecret
          : undefined
      };
    }
  } catch {}
  return {
    tokenHashes: [],
    confirmMode: 'sensitive',
    activeEngine: 'playwright',
    extensionEnabled: false,
    logs: [],
    androidTasks: [],
    androidChatHistory: []
  };
}

let state: PersistedBrowserState = loadPersistedState();

function persistState(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch {}
}

let activePairingCode: { code: string; expiresAt: number; attempts: number } | null = null;
let extensionSocket: WebSocket | null = null;
let extensionMeta: { connectedAt: string; tokenId: string; label: string; lastPingAt: string } | null = null;
let androidSocket: WebSocket | null = null;
let androidMeta: {
  connectedAt: string;
  tokenId: string;
  label: string;
  model: string | null;
  osVersion: string | null;
  appVersion: string | null;
  accessibilityEnabled: boolean;
  screenCaptureEnabled: boolean;
  screenCaptureActive: boolean;
  emergencyStop: boolean;
  foregroundServiceRunning: boolean;
  batteryLevel: number | null;
  networkType: string | null;
  lastPingAt: string;
  lastScreen: AndroidScreenSummary | null;
  lastFrameDataUrl: string | null;
  lastFrameAt: string | null;
  lastVisionSummary: string | null;
} | null = null;
let cachedTabs: BrowserTabInfo[] = [];
const dashboardSockets = new Set<WebSocket>();
const pendingCommands = new Map<
  string,
  { resolve: (val: any) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }
>();
const pendingAndroidCommands = new Map<
  string,
  { resolve: (val: any) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }
>();
const pendingApprovals = new Map<
  string,
  { info: PendingBrowserApproval; resolve: (approved: boolean) => void; timer: NodeJS.Timeout }
>();
const pendingAndroidVerifications = new Map<
  string,
  {
    info: PendingAndroidVerification;
    resolve: (answer: { approved: boolean; reply: string }) => void;
    timer: NodeJS.Timeout;
  }
>();
let activeTask: BrowserTaskRun | null = null;
let stopTaskRequested = false;
let runningAndroidTaskId: string | null = null;
const pausedAndroidTaskIds = new Set<string>();
const stoppedAndroidTaskIds = new Set<string>();
let androidSchedulerTimer: NodeJS.Timeout | null = null;
let androidChatHandler:
  | ((input: {
      text: string;
      channel?: 'chat' | 'voice';
      sendStatus: (statusText: string) => void;
    }) => Promise<void>)
  | null = null;

let playwrightLive: PlaywrightLiveState = {
  running: false,
  viewport: 'desktop',
  dimensions: { width: 1440, height: 900 },
  currentUrl: null,
  title: null,
  lastActionLabel: null,
  lastFrameDataUrl: null,
  lastUpdatedAt: null,
  isTaskRunning: false,
  lastGoal: null,
  lastAnswer: null,
  steps: []
};

export function getPlaywrightLiveState(): PlaywrightLiveState {
  return { ...playwrightLive, steps: [...playwrightLive.steps] };
}

export function publishPlaywrightUpdate(patch: Partial<PlaywrightLiveState>): PlaywrightLiveState {
  playwrightLive = {
    ...playwrightLive,
    ...patch,
    lastUpdatedAt: new Date().toISOString()
  };
  broadcastDashboard({ type: 'playwright_state', playwright: getPlaywrightLiveState() });
  return getPlaywrightLiveState();
}

export function logBrowserEvent(entry: Omit<BrowserActionLogEntry, 'id' | 'timestamp'>): BrowserActionLogEntry {
  return appendLog(entry);
}

function safeJsonSend(ws: WebSocket | null | undefined, payload: Record<string, any>): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }
}

export function isValidWebUrl(raw: string): boolean {
  try {
    const parsed = new URL(String(raw || '').trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function appendLog(entry: Omit<BrowserActionLogEntry, 'id' | 'timestamp'>): BrowserActionLogEntry {
  const full: BrowserActionLogEntry = {
    id: `blog_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry
  };
  state.logs = [full, ...state.logs].slice(0, 100);
  persistState();
  broadcastDashboard({ type: 'log', entry: full });
  return full;
}

export function getAndroidBridgeStatus(): AndroidBridgeState {
  const connected = Boolean(androidSocket && androidSocket.readyState === WebSocket.OPEN && androidMeta);
  const pairedAndroidCount = state.tokenHashes.filter((t) => t.deviceType === 'android').length;
  return {
    connected,
    deviceId: connected ? androidMeta!.tokenId : null,
    label: connected ? androidMeta!.label : null,
    model: connected ? androidMeta!.model : null,
    osVersion: connected ? androidMeta!.osVersion : null,
    appVersion: connected ? androidMeta!.appVersion : null,
    accessibilityEnabled: connected ? androidMeta!.accessibilityEnabled : false,
    screenCaptureEnabled: connected ? androidMeta!.screenCaptureEnabled : false,
    screenCaptureActive: connected ? androidMeta!.screenCaptureActive : false,
    emergencyStop: connected ? androidMeta!.emergencyStop : false,
    foregroundServiceRunning: connected ? androidMeta!.foregroundServiceRunning : false,
    batteryLevel: connected ? androidMeta!.batteryLevel : null,
    networkType: connected ? androidMeta!.networkType : null,
    connectedAt: connected ? androidMeta!.connectedAt : null,
    lastPingAt: connected ? androidMeta!.lastPingAt : null,
    lastScreen: connected ? androidMeta!.lastScreen : null,
    lastFrameDataUrl: connected ? androidMeta!.lastFrameDataUrl : null,
    lastFrameAt: connected ? androidMeta!.lastFrameAt : null,
    lastVisionSummary: connected ? androidMeta!.lastVisionSummary : null,
    pairedAndroidCount
  };
}

export function listAndroidTasks(): AndroidDeviceTask[] {
  return (state.androidTasks || []).map((t) => ({
    ...t,
    steps: [...(t.steps || [])]
  }));
}

export function listAndroidChatMessages(): AndroidChatMessage[] {
  return (state.androidChatHistory || []).slice(-100);
}

export function getPendingAndroidVerification(): PendingAndroidVerification | null {
  const first = Array.from(pendingAndroidVerifications.values())[0];
  return first ? first.info : null;
}

export function verifyPairedAndroidToken(
  rawToken: string
): { id: string; label: string; deviceType: PairedDeviceType } | null {
  const record = findTokenRecord(rawToken);
  if (!record || record.deviceType !== 'android') return null;
  return {
    id: record.id,
    label: record.label,
    deviceType: record.deviceType
  };
}

export function verifyPairedExtensionToken(
  rawToken: string
): { id: string; label: string; deviceType: PairedDeviceType } | null {
  const record = findTokenRecord(rawToken);
  if (!record || record.deviceType === 'android') return null;
  return {
    id: record.id,
    label: record.label,
    deviceType: record.deviceType || 'chrome_extension'
  };
}

export async function planExtensionAutonomousStep(input: {
  promptText: string;
  screenshotDataUrl?: string | null;
  customInstructions?: string;
}): Promise<{ decision: Record<string, any>; model: string; providerLabel: string }> {
  const prompt = String(input.promptText || '').trim().slice(0, 32000);
  if (!prompt) throw new Error('Missing promptText for extension planner.');

  let image: { data: string; mimeType: string } | null = null;
  if (typeof input.screenshotDataUrl === 'string' && input.screenshotDataUrl.startsWith('data:image/')) {
    const match = input.screenshotDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (match && match[2].length < 6_000_000) {
      image = {
        mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
        data: match[2]
      };
    }
  }

  const custom = typeof input.customInstructions === 'string' ? input.customInstructions.trim().slice(0, 2000) : '';
  const systemInstruction = custom
    ? `${AGENT_SYSTEM_PROMPT}\n\n## USER CUSTOM INSTRUCTIONS\n${custom}`
    : AGENT_SYSTEM_PROMPT;

  const routed = await generateRoutedTextOrJson({
    prompt,
    systemInstruction,
    image,
    expectJson: true,
    thinkingLevel: 'medium'
  });

  const cleaned = String(routed.text || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let decision: Record<string, any>;
  try {
    decision = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      decision = JSON.parse(cleaned.slice(start, end + 1));
    } else {
      throw new Error('Planner did not return valid JSON.');
    }
  }

  return {
    decision,
    model: routed.model,
    providerLabel: routed.providerLabel
  };
}

export interface ExtensionAssistResult {
  intent: 'question' | 'task' | 'schedule';
  answer: string;
  taskGoal?: string;
  schedule?: {
    scheduledForIso: string;
    humanTime: string;
    repeat: 'once' | 'hourly' | 'daily';
  };
  speakText: string;
  model: string;
  providerLabel: string;
}

export async function assistExtensionMessage(input: {
  message: string;
  snapshot?: any;
  screenshotDataUrl?: string | null;
  history?: Array<{ role: string; text: string }>;
  nowIso?: string;
  timezoneOffsetMinutes?: number;
  customInstructions?: string;
}): Promise<ExtensionAssistResult> {
  const message = String(input.message || '').trim().slice(0, 4000);
  if (!message) throw new Error('Message is required.');

  const nowDate = input.nowIso && Number.isFinite(Date.parse(input.nowIso))
    ? new Date(input.nowIso)
    : new Date();
  const tzOffsetMin = typeof input.timezoneOffsetMinutes === 'number' && Number.isFinite(input.timezoneOffsetMinutes)
    ? input.timezoneOffsetMinutes
    : 0;
  const localNow = new Date(nowDate.getTime() - tzOffsetMin * 60_000);
  const localNowStr = localNow.toISOString().replace('T', ' ').slice(0, 19);

  let image: { data: string; mimeType: string } | null = null;
  if (typeof input.screenshotDataUrl === 'string' && input.screenshotDataUrl.startsWith('data:image/')) {
    const match = input.screenshotDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (match && match[2].length < 6_000_000) {
      image = {
        mimeType: match[1] === 'image/jpg' ? 'image/jpeg' : match[1],
        data: match[2]
      };
    }
  }

  const snap = input.snapshot || null;
  const snapSummary = snap
    ? `URL: ${String(snap.url || '').slice(0, 300)}
TITLE: ${String(snap.title || '').slice(0, 160)}
VISIBLE TEXT EXCERPT:
${String(snap.textExcerpt || '').slice(0, 3200)}
KEY INTERACTIVE ELEMENTS:
${(Array.isArray(snap.elements) ? snap.elements.slice(0, 35) : [])
  .map((e: any) => `[${e.id}] ${e.role || e.tag} "${cleanMetaString(e.label || e.placeholder || '', 60) || ''}"`)
  .join('\n')}`
    : '(no active web page snapshot available)';

  const histText = Array.isArray(input.history) && input.history.length
    ? input.history.slice(-8).map((h) => `${h.role}: ${cleanMetaString(h.text, 240) || ''}`).join('\n')
    : '(none)';

  const custom = typeof input.customInstructions === 'string' ? input.customInstructions.trim().slice(0, 1000) : '';

  const systemInstruction = `You are Vixora AI inside the user's Chrome browser extension.
Your job is to classify EVERY user message (typed or spoken via Live Voice) into EXACTLY one intent:
1. "question": The user is asking a question, chatting, greeting, requesting a summary/explanation of the current page, or asking for info that does NOT require clicking, navigating, typing, or changing tabs.
   - Answer directly, clearly, and concisely using the current page snapshot/screenshot and general knowledge.
   - Do NOT invent page facts that aren't in the snapshot/screenshot.
2. "task": The user wants you to PERFORM an action right now in Chrome (open a site, navigate, search, click, fill a form, write a draft email, scroll, upload a file, extract across pages, manage tabs).
   - Provide a clean imperative "taskGoal" and a short friendly confirmation in "answer".
3. "schedule": The user wants a browser task (or reminder/check) to run LATER at a specific time, after a delay, or on a recurring schedule (e.g. "in 5 minutes open YouTube", "at 3pm check Gmail", "every day at 9am open analytics", "tomorrow morning draft...").
   - Compute "scheduledForIso" as a FUTURE UTC ISO-8601 timestamp using the provided current time and timezone offset.
   - Provide "humanTime" (e.g. "in 5 minutes" or "Today at 3:00 PM") and "repeat" ("once" | "hourly" | "daily").
   - Provide a clean "taskGoal" with the scheduling phrase removed.

Return ONLY valid JSON:
{
  "intent": "question" | "task" | "schedule",
  "answer": "Helpful direct answer for question, or short confirmation for task/schedule",
  "taskGoal": "Clean imperative goal (required for task and schedule)",
  "scheduledForIso": "ISO 8601 UTC timestamp (only for schedule)",
  "humanTime": "Short friendly schedule time (only for schedule)",
  "repeat": "once" | "hourly" | "daily",
  "speakText": "1-2 short natural sentences suitable for reading aloud in Live Voice (no markdown or URLs)"
}${custom ? `\n\nUSER CUSTOM INSTRUCTIONS:\n${custom}` : ''}`;

  const prompt = `CURRENT UTC TIME: ${nowDate.toISOString()}
USER LOCAL TIME (approx, offset=${tzOffsetMin} min): ${localNowStr}

RECENT CHAT:
${histText}

CURRENT ACTIVE TAB:
${snapSummary}

USER MESSAGE:
"${message}"`;

  const routed = await generateRoutedTextOrJson({
    prompt,
    systemInstruction,
    image,
    expectJson: true,
    thinkingLevel: 'low'
  });

  const cleaned = String(routed.text || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: any;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      parsed = JSON.parse(cleaned.slice(start, end + 1));
    } else {
      throw new Error('Assistant did not return valid JSON.');
    }
  }

  const rawIntent = String(parsed?.intent || 'question').toLowerCase();
  const intent: 'question' | 'task' | 'schedule' =
    rawIntent === 'schedule' ? 'schedule' : rawIntent === 'task' ? 'task' : 'question';

  const answer = String(parsed?.answer || '').trim() ||
    (intent === 'question' ? 'I could not answer that right now.' : `Got it: ${message}`);
  const speakText = String(parsed?.speakText || answer)
    .replace(/```[\s\S]*?```/g, '')
    .replace(/https?:\/\/\S+/g, 'link')
    .replace(/[*_#`>]/g, '')
    .trim()
    .slice(0, 360);

  if (intent === 'schedule') {
    let ts = parsed?.scheduledForIso ? Date.parse(String(parsed.scheduledForIso)) : NaN;
    if (!Number.isFinite(ts) || ts <= nowDate.getTime() + 5_000) {
      ts = nowDate.getTime() + 5 * 60_000;
    }
    const repeatRaw = String(parsed?.repeat || 'once').toLowerCase();
    const repeat: 'once' | 'hourly' | 'daily' =
      repeatRaw === 'daily' ? 'daily' : repeatRaw === 'hourly' ? 'hourly' : 'once';
    return {
      intent,
      answer,
      taskGoal: String(parsed?.taskGoal || message).trim(),
      schedule: {
        scheduledForIso: new Date(ts).toISOString(),
        humanTime: String(parsed?.humanTime || new Date(ts).toLocaleString()).trim(),
        repeat
      },
      speakText,
      model: routed.model,
      providerLabel: routed.providerLabel
    };
  }

  return {
    intent,
    answer,
    taskGoal: intent === 'task' ? String(parsed?.taskGoal || message).trim() : undefined,
    speakText,
    model: routed.model,
    providerLabel: routed.providerLabel
  };
}

export function setAndroidChatHandler(
  handler: (input: {
    text: string;
    channel?: 'chat' | 'voice';
    sendStatus: (statusText: string) => void;
  }) => Promise<void>
): void {
  androidChatHandler = handler;
}

export function appendAndroidChatMessage(input: {
  role: AndroidChatMessage['role'];
  text: string;
  channel?: AndroidChatMessage['channel'];
  actionBadge?: string | null;
  taskId?: string | null;
}): AndroidChatMessage {
  const msg: AndroidChatMessage = {
    id: `achat_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    role: input.role,
    text: String(input.text || '').trim().slice(0, 4000),
    channel: input.channel || 'chat',
    actionBadge: input.actionBadge ? cleanMetaString(input.actionBadge, 64) : null,
    taskId: input.taskId || null,
    timestamp: new Date().toISOString()
  };
  state.androidChatHistory = [...(state.androidChatHistory || []), msg].slice(-100);
  persistState();
  safeJsonSend(androidSocket, { type: 'chat_message', message: msg });
  broadcastDashboard({ type: 'android_chat', message: msg, messages: listAndroidChatMessages() });
  return msg;
}

export function clearAndroidChatHistory(): void {
  state.androidChatHistory = [];
  persistState();
  safeJsonSend(androidSocket, { type: 'chat_sync', messages: [] });
  broadcastDashboard({ type: 'android_chat', messages: [] });
}

export function sendAndroidChatStatus(statusText: string): void {
  safeJsonSend(androidSocket, {
    type: 'chat_status',
    text: cleanMetaString(statusText, 120) || '',
    busy: Boolean(statusText)
  });
}

export function notifyAndroidLiveEvent(payload: Record<string, any>): void {
  safeJsonSend(androidSocket, payload);
}

export function requestAndroidVerification(input: {
  taskId?: string | null;
  question: string;
  context?: string | null;
  options?: string[];
  source?: 'task' | 'chat' | 'voice';
  timeoutMs?: number;
}): Promise<{ approved: boolean; reply: string }> {
  const cleanQuestion = String(input.question || '').trim().slice(0, 400);
  const options =
    Array.isArray(input.options) && input.options.length > 0
      ? input.options.map((o) => String(o || '').trim().slice(0, 48)).filter(Boolean).slice(0, 4)
      : ['Approve & Continue', 'Cancel'];

  // Supersede any stale verification request cleanly
  for (const [oldId, entry] of pendingAndroidVerifications.entries()) {
    clearTimeout(entry.timer);
    pendingAndroidVerifications.delete(oldId);
    entry.resolve({ approved: false, reply: 'Replaced by a newer verification prompt.' });
  }

  const info: PendingAndroidVerification = {
    id: `aver_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    taskId: input.taskId || null,
    question: cleanQuestion || 'Please verify whether Vixora should continue with this action.',
    context: input.context ? String(input.context).trim().slice(0, 300) : null,
    options,
    createdAt: new Date().toISOString(),
    source: input.source || 'task'
  };

  safeJsonSend(androidSocket, { type: 'verification_request', verification: info });
  broadcastDashboard({ type: 'android_verification', verification: info });
  appendAndroidChatMessage({
    role: 'assistant',
    text: info.context ? `${info.question}\n${info.context}` : info.question,
    channel: info.source === 'voice' ? 'voice' : info.source === 'task' ? 'task' : 'chat',
    actionBadge: 'Needs Verification',
    taskId: info.taskId
  });

  const timeoutMs = Math.max(15_000, Math.min(300_000, Number(input.timeoutMs) || 180_000));
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      pendingAndroidVerifications.delete(info.id);
      safeJsonSend(androidSocket, { type: 'verification_cleared', verificationId: info.id });
      broadcastDashboard({ type: 'android_verification', verification: null });
      resolve({ approved: false, reply: 'Verification timed out with no response.' });
    }, timeoutMs);
    pendingAndroidVerifications.set(info.id, { info, resolve, timer });
  });
}

export function resolveAndroidVerification(
  verificationId: string,
  approved: boolean,
  reply?: string
): boolean {
  const entry = pendingAndroidVerifications.get(verificationId) || Array.from(pendingAndroidVerifications.values())[0];
  if (!entry) return false;
  const targetId = entry.info.id;
  clearTimeout(entry.timer);
  pendingAndroidVerifications.delete(targetId);

  const cleanReply = String(reply || '').trim().slice(0, 400) || (approved ? 'Approved' : 'Cancelled');
  safeJsonSend(androidSocket, { type: 'verification_cleared', verificationId: targetId });
  broadcastDashboard({ type: 'android_verification', verification: null });
  appendAndroidChatMessage({
    role: 'user',
    text: cleanReply,
    channel: entry.info.source === 'voice' ? 'voice' : 'chat',
    actionBadge: approved ? 'Verified' : 'Declined',
    taskId: entry.info.taskId
  });

  entry.resolve({ approved, reply: cleanReply });
  return true;
}

export function buildAndroidPairUri(serverUrl: string, code: string, label?: string): string {
  const safeBase = (serverUrl || 'https://agentvixora.ai.studio').trim().replace(/\/+$/, '');
  const params = new URLSearchParams({ server: safeBase, code: String(code || '').trim() });
  if (label && label.trim()) params.set('label', label.trim().slice(0, 60));
  return `vixora://pair?${params.toString()}`;
}

export function getBrowserAgentStatus() {
  const now = Date.now();
  const validCode = activePairingCode && activePairingCode.expiresAt > now ? activePairingCode : null;
  if (!validCode) activePairingCode = null;
  const connected = Boolean(
    state.extensionEnabled && extensionSocket && extensionSocket.readyState === WebSocket.OPEN
  );

  return {
    activeEngine: state.activeEngine,
    extensionEnabled: state.extensionEnabled,
    connected,
    extensionLabel: connected ? extensionMeta?.label || 'Chrome Companion' : null,
    connectedAt: connected ? extensionMeta?.connectedAt || null : null,
    lastPingAt: connected ? extensionMeta?.lastPingAt || null : null,
    pairedDeviceCount: state.tokenHashes.length,
    pairedDevices: state.tokenHashes.map((t) => ({
      id: t.id,
      label: t.label,
      deviceType: t.deviceType || 'chrome_extension',
      model: t.model || null,
      osVersion: t.osVersion || null,
      appVersion: t.appVersion || null,
      createdAt: t.createdAt,
      lastSeenAt: t.lastSeenAt || null
    })),
    android: getAndroidBridgeStatus(),
    androidTasks: listAndroidTasks(),
    androidChat: listAndroidChatMessages(),
    pendingAndroidVerification: getPendingAndroidVerification(),
    pairingCode: validCode ? validCode.code : null,
    pairingCodeExpiresAt: validCode ? new Date(validCode.expiresAt).toISOString() : null,
    confirmMode: state.confirmMode,
    tabs: connected ? cachedTabs : [],
    activeTask,
    playwright: getPlaywrightLiveState(),
    pendingApproval: Array.from(pendingApprovals.values())[0]?.info || null,
    logs: state.logs.slice(0, 40)
  };
}

export async function setBrowserEngine(engine: BrowserEngine): Promise<ReturnType<typeof getBrowserAgentStatus>> {
  const target: BrowserEngine = engine === 'extension' ? 'extension' : 'playwright';
  state.activeEngine = target;
  state.extensionEnabled = target === 'extension';
  persistState();

  if (target === 'playwright') {
    if (extensionSocket) {
      try {
        extensionSocket.close(4002, 'Switched to built-in Playwright browser');
      } catch {}
      extensionSocket = null;
      extensionMeta = null;
    }
    cachedTabs = [];
    for (const [, p] of pendingCommands) {
      clearTimeout(p.timer);
      p.reject(new Error('Extension browser was switched off in favor of the built-in Playwright browser.'));
    }
    pendingCommands.clear();
    appendLog({
      action: 'engine_switch',
      detail: 'Switched to Vixora Built-In Browser (Playwright Chromium) and paused Chrome Extension.',
      status: 'ok',
      source: 'direct'
    });
  } else {
    await closeBrowser().catch(() => {});
    publishPlaywrightUpdate({
      running: false,
      lastActionLabel: 'Switched to Chrome Companion Extension mode',
      isTaskRunning: false
    });
    appendLog({
      action: 'engine_switch',
      detail: 'Switched to Chrome Companion Extension mode (closed Playwright Chromium).',
      status: 'ok',
      source: 'direct'
    });
  }

  broadcastDashboard();
  return getBrowserAgentStatus();
}

function broadcastDashboard(payload?: Record<string, any>): void {
  const msg = payload || { type: 'state', state: getBrowserAgentStatus() };
  for (const sock of dashboardSockets) {
    if (sock.readyState === WebSocket.OPEN) {
      safeJsonSend(sock, msg);
    } else {
      dashboardSockets.delete(sock);
    }
  }
}

export function generatePairingCode(): { code: string; expiresAt: string } {
  const num = crypto.randomInt(100000, 999999);
  const code = String(num);
  const expiresAt = Date.now() + 10 * 60 * 1000;
  activePairingCode = { code, expiresAt, attempts: 0 };
  broadcastDashboard();
  return { code, expiresAt: new Date(expiresAt).toISOString() };
}

function cleanMetaString(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
  return trimmed || undefined;
}

export function exchangePairingCode(
  codeInput: string,
  browserLabel?: string,
  meta?: PairedDeviceMeta
): { token: string; deviceId: string; deviceType: PairedDeviceType } {
  const code = String(codeInput || '').trim();
  if (!activePairingCode || Date.now() > activePairingCode.expiresAt) {
    activePairingCode = null;
    throw new Error('Pairing code expired. Generate a new code in Vixora /browser.');
  }
  const a = Buffer.from(code, 'utf8');
  const b = Buffer.from(activePairingCode.code, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    activePairingCode.attempts += 1;
    if (activePairingCode.attempts >= 5) {
      activePairingCode = null;
      broadcastDashboard();
      throw new Error('Too many failed attempts. Generate a new pairing code in Vixora /browser.');
    }
    throw new Error('Invalid pairing code. Check the 6-digit code in Vixora /browser.');
  }
  activePairingCode = null;

  const deviceType: PairedDeviceType = meta?.deviceType === 'android' ? 'android' : 'chrome_extension';
  const rawToken = `vxbr_${crypto.randomBytes(24).toString('base64url')}`;
  const deviceId = `${deviceType === 'android' ? 'and' : 'dev'}_${Date.now().toString(36)}`;
  const fallbackLabel = deviceType === 'android' ? 'Android Mobile Bridge' : 'Chrome Companion';
  const label = cleanMetaString(browserLabel, 60) || fallbackLabel;

  state.tokenHashes = [
    {
      id: deviceId,
      label,
      hash: sha256(rawToken),
      createdAt: new Date().toISOString(),
      deviceType,
      model: cleanMetaString(meta?.model, 80),
      osVersion: cleanMetaString(meta?.osVersion, 40),
      appVersion: cleanMetaString(meta?.appVersion, 40)
    },
    ...state.tokenHashes.slice(0, 9)
  ];
  persistState();
  appendLog({
    action: 'paired',
    detail: `Paired ${deviceType === 'android' ? 'Android device' : 'browser'} "${label}".`,
    status: 'ok',
    source: deviceType === 'android' ? 'android' : 'direct'
  });
  broadcastDashboard();
  return { token: rawToken, deviceId, deviceType };
}

export function getOrCreateExtensionConnectKey(): string {
  if (typeof state.extensionInstallSecret === 'string' && state.extensionInstallSecret.length >= 24) {
    return state.extensionInstallSecret;
  }
  state.extensionInstallSecret = crypto.randomBytes(24).toString('base64url');
  persistState();
  return state.extensionInstallSecret;
}

export function directConnectChromeExtension(params: {
  connectKey: string;
  browserLabel?: string;
  model?: string;
}): { token: string; deviceId: string; deviceType: PairedDeviceType } {
  const expected = getOrCreateExtensionConnectKey();
  const provided = String(params.connectKey || '').trim();
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (!provided || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error('Invalid extension connect key. Re-download the latest Chrome extension ZIP from Vixora /browser or pair with a 6-digit code.');
  }

  const rawToken = `vxbr_${crypto.randomBytes(24).toString('base64url')}`;
  const deviceId = `dev_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const label = cleanMetaString(params.browserLabel, 60) || 'Vixora Chrome Extension';

  state.extensionEnabled = true;
  state.activeEngine = 'extension';
  state.tokenHashes = [
    {
      id: deviceId,
      label,
      hash: sha256(rawToken),
      createdAt: new Date().toISOString(),
      deviceType: 'chrome_extension',
      model: cleanMetaString(params.model, 80)
    },
    ...state.tokenHashes.filter((t) => t.deviceType === 'android' || t.label !== label).slice(0, 9)
  ];
  persistState();
  appendLog({
    action: 'paired',
    detail: `Direct-connected Chrome extension "${label}".`,
    status: 'ok',
    source: 'direct'
  });
  broadcastDashboard();
  return { token: rawToken, deviceId, deviceType: 'chrome_extension' };
}

function rejectPendingAndroidCommands(reason: string): void {
  for (const [, p] of pendingAndroidCommands) {
    clearTimeout(p.timer);
    p.reject(new Error(reason));
  }
  pendingAndroidCommands.clear();
}

export function disconnectAndroidDevice(reason = 'Disconnected by user.'): boolean {
  if (!androidSocket) return false;
  try {
    androidSocket.close(4003, reason.slice(0, 120));
  } catch {}
  androidSocket = null;
  androidMeta = null;
  rejectPendingAndroidCommands(reason);
  appendLog({ action: 'android_disconnected', detail: reason, status: 'info', source: 'android' });
  broadcastDashboard();
  return true;
}

export function revokePairedDevice(deviceId: string): boolean {
  const cleanId = String(deviceId || '').trim();
  if (!cleanId) return false;
  const target = state.tokenHashes.find((t) => t.id === cleanId);
  if (!target) return false;
  state.tokenHashes = state.tokenHashes.filter((t) => t.id !== cleanId);
  persistState();

  if (extensionMeta?.tokenId === cleanId && extensionSocket) {
    try {
      extensionSocket.close(4001, 'Device revoked');
    } catch {}
    extensionSocket = null;
    extensionMeta = null;
    cachedTabs = [];
    for (const [, p] of pendingCommands) {
      clearTimeout(p.timer);
      p.reject(new Error('Browser disconnected and unpaired.'));
    }
    pendingCommands.clear();
  }

  if (androidMeta?.tokenId === cleanId && androidSocket) {
    try {
      androidSocket.close(4001, 'Device revoked');
    } catch {}
    androidSocket = null;
    androidMeta = null;
    rejectPendingAndroidCommands('Android device revoked and unpaired.');
  }

  appendLog({
    action: 'revoke_device',
    detail: `Revoked ${target.deviceType === 'android' ? 'Android device' : 'browser'} "${target.label}".`,
    status: 'info',
    source: target.deviceType === 'android' ? 'android' : 'direct'
  });
  broadcastDashboard();
  return true;
}

export function revokeAllPairedBrowsers(): void {
  state.tokenHashes = [];
  activePairingCode = null;
  state.extensionInstallSecret = crypto.randomBytes(24).toString('base64url');
  persistState();
  if (extensionSocket) {
    try {
      extensionSocket.close(4001, 'Revoked');
    } catch {}
    extensionSocket = null;
    extensionMeta = null;
  }
  if (androidSocket) {
    try {
      androidSocket.close(4001, 'Revoked');
    } catch {}
    androidSocket = null;
    androidMeta = null;
  }
  cachedTabs = [];
  for (const [, p] of pendingCommands) {
    clearTimeout(p.timer);
    p.reject(new Error('Browser disconnected and unpaired.'));
  }
  pendingCommands.clear();
  rejectPendingAndroidCommands('Android device disconnected and unpaired.');
  for (const [, a] of pendingApprovals) {
    clearTimeout(a.timer);
    a.resolve(false);
  }
  pendingApprovals.clear();
  appendLog({ action: 'revoke', detail: 'Revoked all paired Chrome and Android sessions.', status: 'info', source: 'direct' });
  broadcastDashboard();
}

export function setConfirmMode(mode: 'sensitive' | 'every'): void {
  state.confirmMode = mode === 'every' ? 'every' : 'sensitive';
  persistState();
  broadcastDashboard();
}

export function resolveApproval(approvalId: string, approved: boolean): boolean {
  const entry = pendingApprovals.get(approvalId);
  if (!entry) return false;
  clearTimeout(entry.timer);
  pendingApprovals.delete(approvalId);
  entry.resolve(approved);
  broadcastDashboard();
  return true;
}

export function stopActiveBrowserTask(): boolean {
  stopTaskRequested = true;
  for (const [, a] of pendingApprovals) {
    clearTimeout(a.timer);
    a.resolve(false);
  }
  pendingApprovals.clear();
  if (activeTask && (activeTask.status === 'running' || activeTask.status === 'awaiting_approval')) {
    activeTask.status = 'stopped';
    activeTask.finishedAt = new Date().toISOString();
    activeTask.finalMessage = 'Task stopped by user.';
    broadcastDashboard();
    return true;
  }
  return false;
}

function findTokenRecord(rawToken: string) {
  const clean = String(rawToken || '').trim();
  if (!clean) return null;
  const hashed = sha256(clean);
  return (
    state.tokenHashes.find((t) => {
      try {
        return crypto.timingSafeEqual(Buffer.from(t.hash, 'hex'), Buffer.from(hashed, 'hex'));
      } catch {
        return false;
      }
    }) || null
  );
}

function extractWsToken(reqUrl: URL, request: IncomingMessage): string {
  const authHeader = String(request.headers.authorization || '').trim();
  if (/^Bearer\s+/i.test(authHeader)) {
    return authHeader.replace(/^Bearer\s+/i, '').trim();
  }
  return reqUrl.searchParams.get('token') || '';
}

function handleAndroidWsConnection(ws: WebSocket, request: IncomingMessage, reqUrl: URL): void {
  const token = extractWsToken(reqUrl, request);
  const record = findTokenRecord(token);
  if (!record || record.deviceType !== 'android') {
    try {
      ws.close(4001, 'Unauthorized Android pairing token');
    } catch {}
    return;
  }

  if (androidSocket && androidSocket !== ws) {
    try {
      androidSocket.close(1000, 'Replaced by newer Android bridge connection');
    } catch {}
  }

  androidSocket = ws;
  const nowIso = new Date().toISOString();
  record.lastSeenAt = nowIso;
  persistState();
  androidMeta = {
    connectedAt: nowIso,
    tokenId: record.id,
    label: record.label,
    model: record.model || null,
    osVersion: record.osVersion || null,
    appVersion: record.appVersion || null,
    accessibilityEnabled: false,
    screenCaptureEnabled: false,
    screenCaptureActive: false,
    emergencyStop: false,
    foregroundServiceRunning: true,
    batteryLevel: null,
    networkType: null,
    lastPingAt: nowIso,
    lastScreen: null,
    lastFrameDataUrl: null,
    lastFrameAt: null,
    lastVisionSummary: null
  };
  safeJsonSend(ws, {
    type: 'connected',
    serverTime: nowIso,
    deviceId: record.id,
    deviceType: 'android',
    confirmMode: state.confirmMode
  });
  safeJsonSend(ws, {
    type: 'tasks_sync',
    tasks: listAndroidTasks()
  });
  safeJsonSend(ws, {
    type: 'chat_sync',
    messages: listAndroidChatMessages()
  });
  const existingVerification = getPendingAndroidVerification();
  if (existingVerification) {
    safeJsonSend(ws, {
      type: 'verification_request',
      verification: existingVerification
    });
  }
  appendLog({
    action: 'android_connected',
    detail: `Android bridge "${record.label}" connected.`,
    status: 'ok',
    source: 'android'
  });
  broadcastDashboard();

  ws.on('message', (raw) => {
    const rawStr = String(raw);
    if (rawStr.length > 2_500_000) return;
    let msg: any;
    try {
      msg = JSON.parse(rawStr);
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object') return;
    const msgNow = new Date().toISOString();

    if (msg.type === 'ping') {
      if (androidMeta) {
        androidMeta.lastPingAt = msgNow;
        if (typeof msg.batteryLevel === 'number' && msg.batteryLevel >= 0 && msg.batteryLevel <= 100) {
          androidMeta.batteryLevel = Math.round(msg.batteryLevel);
        }
        if (typeof msg.networkType === 'string') {
          androidMeta.networkType = cleanMetaString(msg.networkType, 32) || null;
        }
      }
      safeJsonSend(ws, { type: 'pong', serverTime: msgNow });
      return;
    }

    if (msg.type === 'device_status' && androidMeta) {
      androidMeta.lastPingAt = msgNow;
      if (typeof msg.accessibilityEnabled === 'boolean') androidMeta.accessibilityEnabled = msg.accessibilityEnabled;
      if (typeof msg.screenCaptureEnabled === 'boolean') androidMeta.screenCaptureEnabled = msg.screenCaptureEnabled;
      if (typeof msg.screenCaptureActive === 'boolean') androidMeta.screenCaptureActive = msg.screenCaptureActive;
      if (typeof msg.emergencyStop === 'boolean') androidMeta.emergencyStop = msg.emergencyStop;
      if (typeof msg.foregroundServiceRunning === 'boolean') androidMeta.foregroundServiceRunning = msg.foregroundServiceRunning;
      if (typeof msg.batteryLevel === 'number' && msg.batteryLevel >= 0 && msg.batteryLevel <= 100) {
        androidMeta.batteryLevel = Math.round(msg.batteryLevel);
      }
      if (typeof msg.networkType === 'string') androidMeta.networkType = cleanMetaString(msg.networkType, 32) || null;
      if (typeof msg.model === 'string') androidMeta.model = cleanMetaString(msg.model, 80) || androidMeta.model;
      if (typeof msg.osVersion === 'string') androidMeta.osVersion = cleanMetaString(msg.osVersion, 40) || androidMeta.osVersion;
      if (typeof msg.appVersion === 'string') androidMeta.appVersion = cleanMetaString(msg.appVersion, 40) || androidMeta.appVersion;
      broadcastDashboard();
      return;
    }

    if (msg.type === 'screen_event' && androidMeta) {
      androidMeta.lastPingAt = msgNow;
      const pkg = cleanMetaString(msg.packageName, 160);
      if (pkg) {
        androidMeta.lastScreen = {
          packageName: pkg,
          activityName: cleanMetaString(msg.activityName, 200),
          windowTitle: cleanMetaString(msg.windowTitle, 160),
          isChrome: Boolean(msg.isChrome),
          elementCount: typeof msg.elementCount === 'number' ? Math.max(0, Math.min(2000, Math.round(msg.elementCount))) : undefined,
          updatedAt: msgNow
        };
        broadcastDashboard({ type: 'android_state', android: getAndroidBridgeStatus() });
      }
      return;
    }

    if (msg.type === 'screen_frame' && androidMeta) {
      const dataUrl = typeof msg.dataUrl === 'string' ? msg.dataUrl : '';
      if (/^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/i.test(dataUrl) && dataUrl.length <= 2_000_000) {
        androidMeta.lastFrameDataUrl = dataUrl;
        androidMeta.lastFrameAt = msgNow;
        androidMeta.screenCaptureActive = true;
        broadcastDashboard({ type: 'android_state', android: getAndroidBridgeStatus() });
      }
      return;
    }

    if (msg.type === 'emergency_stop' && androidMeta) {
      androidMeta.emergencyStop = Boolean(msg.active !== false);
      if (androidMeta.emergencyStop) {
        rejectPendingAndroidCommands('Emergency STOP activated on Android device.');
        appendLog({
          action: 'android_emergency_stop',
          detail: `Emergency STOP triggered on "${androidMeta.label}".`,
          status: 'blocked',
          source: 'android'
        });
      } else {
        appendLog({
          action: 'android_resume',
          detail: `Emergency STOP cleared on "${androidMeta.label}".`,
          status: 'info',
          source: 'android'
        });
      }
      broadcastDashboard();
      return;
    }

    if (msg.type === 'command_ack' && typeof msg.requestId === 'string') {
      broadcastDashboard({
        type: 'android_ack',
        requestId: msg.requestId,
        status: cleanMetaString(msg.status, 40) || 'accepted'
      });
      return;
    }

    if (msg.type === 'command_result' && typeof msg.requestId === 'string') {
      const pending = pendingAndroidCommands.get(msg.requestId);
      if (pending) {
        clearTimeout(pending.timer);
        pendingAndroidCommands.delete(msg.requestId);
        if (msg.ok) {
          pending.resolve(msg.result ?? {});
        } else {
          pending.reject(new Error(cleanMetaString(msg.error, 240) || 'Android command failed.'));
        }
      }
      return;
    }

    if (msg.type === 'list_tasks') {
      safeJsonSend(ws, { type: 'tasks_sync', tasks: listAndroidTasks() });
      return;
    }

    if (msg.type === 'create_task') {
      const goal = cleanMetaString(msg.goal, 500);
      if (goal) {
        try {
          createAndroidTask(goal, {
            maxSteps: Number(msg.maxSteps) || 8,
            createdBy: 'android_app',
            scheduledFor: typeof msg.scheduledFor === 'string' ? msg.scheduledFor : undefined,
            delayMinutes: typeof msg.delayMinutes === 'number' ? msg.delayMinutes : undefined,
            startImmediately: msg.startImmediately !== false
          });
        } catch (err: any) {
          appendLog({ action: 'android_task_error', detail: err?.message || 'Could not create task.', status: 'error', source: 'android' });
        }
      }
      return;
    }

    if (msg.type === 'chat_message') {
      const text = String(msg.text || '').trim().slice(0, 2000);
      if (text) {
        if (androidChatHandler) {
          void androidChatHandler({
            text,
            channel: msg.channel === 'voice' ? 'voice' : 'chat',
            sendStatus: (statusText) => sendAndroidChatStatus(statusText)
          });
        } else {
          appendAndroidChatMessage({ role: 'user', text, channel: 'chat' });
          appendAndroidChatMessage({
            role: 'assistant',
            text: 'Vixora chat service is initializing. Please try again in a moment.',
            channel: 'chat'
          });
        }
      }
      return;
    }

    if (msg.type === 'chat_clear') {
      clearAndroidChatHistory();
      return;
    }

    if (msg.type === 'verification_response') {
      const verificationId = cleanMetaString(msg.verificationId, 80);
      const approved = Boolean(msg.approved);
      const reply = typeof msg.reply === 'string' ? msg.reply : '';
      resolveAndroidVerification(verificationId, approved, reply);
      return;
    }

    if (msg.type === 'task_control') {
      const taskId = cleanMetaString(msg.taskId, 80);
      const taskAction = cleanMetaString(msg.action, 20);
      if (taskId && taskAction) {
        try {
          controlAndroidTask(taskId, taskAction as any);
        } catch {}
      }
      return;
    }

    if (msg.type === 'vision_analyze') {
      const prompt = cleanMetaString(msg.prompt, 500) || 'Describe what is on this Android screen and list key actions with tag numbers.';
      const showTags = msg.showTags !== false;
      void analyzeAndroidScreenWithVision(prompt, showTags)
        .then((result) => {
          safeJsonSend(ws, { type: 'vision_result', ok: true, summary: result.summary, usedScreenFrame: result.usedScreenFrame });
        })
        .catch((err: any) => {
          safeJsonSend(ws, { type: 'vision_result', ok: false, error: err?.message || 'Vision analysis failed.' });
        });
      return;
    }
  });

  const onDisconnect = () => {
    if (androidSocket === ws) {
      androidSocket = null;
      androidMeta = null;
      rejectPendingAndroidCommands('Android Mobile Bridge disconnected during command.');
      appendLog({
        action: 'android_disconnected',
        detail: `Android bridge "${record.label}" disconnected.`,
        status: 'info',
        source: 'android'
      });
      broadcastDashboard();
    }
  };
  ws.on('close', onDisconnect);
  ws.on('error', onDisconnect);
}

export async function sendAndroidCommand(
  command: string,
  params: Record<string, any> = {},
  timeoutMs = 15000,
  source: BrowserActionLogEntry['source'] = 'android'
): Promise<any> {
  if (!ANDROID_ALLOWED_COMMANDS.has(command)) {
    throw new Error(`Unsupported Android command "${command}".`);
  }
  if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) {
    throw new Error('No Android Mobile Bridge is currently connected. Pair and start the Android app first.');
  }
  if (androidMeta?.emergencyStop && command !== 'device_info' && command !== 'stop_screen_capture') {
    throw new Error('Emergency STOP is active on the Android device. Clear it on the phone before sending commands.');
  }
  if ((command === 'open_url' || command === 'chrome_navigate') && !isValidWebUrl(String(params.url || ''))) {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }

  const requestId = `acmd_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingAndroidCommands.delete(requestId);
      reject(new Error(`Android command "${command}" timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, Math.max(2000, Math.min(45000, timeoutMs)));

    pendingAndroidCommands.set(requestId, { resolve, reject, timer });
    safeJsonSend(androidSocket, { type: 'command', requestId, command, params, issuedAt: new Date().toISOString() });

    if (command !== 'inspect_screen' && command !== 'device_info' && command !== 'get_screen_text') {
      appendLog({
        action: `android:${command}`,
        detail: cleanMetaString(params.url || params.text || params.packageName || params.direction || 'executed', 120) || command,
        status: 'info',
        url: typeof params.url === 'string' ? params.url : undefined,
        source
      });
    }
  });
}

export function triggerAndroidEmergencyStop(active = true): boolean {
  if (androidMeta) {
    androidMeta.emergencyStop = active;
  }
  if (active) {
    if (runningAndroidTaskId) {
      stoppedAndroidTaskIds.add(runningAndroidTaskId);
    }
    for (const [vid, entry] of pendingAndroidVerifications.entries()) {
      clearTimeout(entry.timer);
      pendingAndroidVerifications.delete(vid);
      safeJsonSend(androidSocket, { type: 'verification_cleared', verificationId: vid });
      entry.resolve({ approved: false, reply: 'Emergency STOP activated.' });
    }
    broadcastDashboard({ type: 'android_verification', verification: null });
    rejectPendingAndroidCommands('Emergency STOP triggered by user.');
  }
  if (androidSocket && androidSocket.readyState === WebSocket.OPEN) {
    safeJsonSend(androidSocket, { type: 'emergency_stop', active, issuedAt: new Date().toISOString() });
    appendLog({
      action: active ? 'android_emergency_stop' : 'android_resume',
      detail: active ? 'Sent Emergency STOP to Android device.' : 'Sent resume signal to Android device.',
      status: active ? 'blocked' : 'info',
      source: 'android'
    });
    broadcastDashboard();
    return true;
  }
  broadcastDashboard();
  return false;
}

function syncAndroidTasks(): void {
  const tasks = listAndroidTasks();
  persistState();
  broadcastDashboard({ type: 'android_tasks', tasks });
  safeJsonSend(androidSocket, { type: 'tasks_sync', tasks });
}

function parseDataUrlParts(dataUrl: string | null | undefined): { mimeType: string; data: string } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/(?:jpeg|png));base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

const FRIENDLY_ANDROID_PACKAGES: Record<string, string> = {
  whatsapp: 'com.whatsapp',
  'whatsapp business': 'com.whatsapp.w4b',
  telegram: 'org.telegram.messenger',
  instagram: 'com.instagram.android',
  messenger: 'com.facebook.orca',
  facebook: 'com.facebook.katana',
  tiktok: 'com.zhiliaoapp.musically',
  twitter: 'com.twitter.android',
  x: 'com.twitter.android',
  snapchat: 'com.snapchat.android',
  linkedin: 'com.linkedin.android',
  discord: 'com.discord',
  slack: 'com.Slack',
  chrome: 'com.android.chrome',
  youtube: 'com.google.android.youtube',
  gmail: 'com.google.android.gm',
  outlook: 'com.microsoft.office.outlook',
  messages: 'com.google.android.apps.messaging',
  sms: 'com.google.android.apps.messaging',
  phone: 'com.samsung.android.dialer',
  contacts: 'com.samsung.android.app.contacts',
  maps: 'com.google.android.apps.maps',
  'google maps': 'com.google.android.apps.maps',
  settings: 'com.android.settings',
  camera: 'com.sec.android.app.camera',
  gallery: 'com.sec.android.gallery3d',
  calendar: 'com.samsung.android.calendar',
  notes: 'com.samsung.android.app.notes',
  calculator: 'com.sec.android.app.popupcalculator',
  clock: 'com.sec.android.app.clockpackage',
  spotify: 'com.spotify.music',
  playstore: 'com.android.vending',
  'play store': 'com.android.vending',
  files: 'com.sec.android.app.myfiles'
};

function resolveFriendlyPackage(raw: string): string {
  const clean = String(raw || '').trim();
  return FRIENDLY_ANDROID_PACKAGES[clean.toLowerCase()] || clean;
}

function humanizeAndroidPackage(pkg: string): string {
  const lower = String(pkg || '').toLowerCase();
  const entry = Object.entries(FRIENDLY_ANDROID_PACKAGES).find(([, v]) => v.toLowerCase() === lower);
  if (entry) return entry[0].replace(/\b\w/g, (c) => c.toUpperCase());
  if (lower.includes('whatsapp')) return 'WhatsApp';
  if (lower.includes('telegram')) return 'Telegram';
  if (lower.includes('chrome')) return 'Chrome';
  if (lower.includes('instagram')) return 'Instagram';
  if (lower.includes('messaging') || lower.includes('mms')) return 'Messages';
  if (lower.includes('launcher')) return 'Home Screen';
  return pkg || 'Android App';
}

function extractShortViewId(rawId: unknown): string {
  const s = String(rawId || '').trim();
  if (!s) return '';
  const idPart = s.includes(':id/') ? s.split(':id/').pop() || '' : s.split('/').pop() || '';
  return cleanMetaString(idPart, 32);
}

function getScreenZoneLabel(cy: number, right: number, left: number, screenHeight: number, screenWidth: number): string {
  if (screenHeight <= 0 || cy <= 0) return 'MAIN';
  const yr = cy / screenHeight;
  const w = Math.max(0, right - left);
  if (yr <= 0.13) return 'TOP_BAR';
  if (yr <= 0.24) return 'HEADER';
  if (yr >= 0.86) return 'BOTTOM_BAR';
  if (screenWidth > 0 && yr >= 0.70 && left / screenWidth >= 0.68 && w > 0 && w <= screenWidth * 0.28) {
    return 'FLOATING_FAB';
  }
  return 'MAIN';
}

function formatElementRole(e: any): string {
  const cls = String(e.className || '').toLowerCase();
  if (e.editable || cls.includes('edittext') || cls.includes('autocomplete')) return 'INPUT';
  if (e.checkable || cls.includes('checkbox') || cls.includes('switch') || cls.includes('radiobutton')) return 'CHECKBOX';
  if (cls.includes('tab')) return 'TAB';
  if (e.scrollable || cls.includes('recyclerview') || cls.includes('scrollview') || cls.includes('listview')) {
    return e.clickable ? 'BUTTON/SCROLL' : 'SCROLLABLE';
  }
  if (e.clickable || cls.includes('button') || cls.includes('imagebutton')) return 'BUTTON';
  return 'TEXT';
}

function scoreElementPriority(e: any): number {
  let score = 0;
  if (e.editable) score += 50;
  if (e.checkable || typeof e.checked === 'boolean') score += 35;
  if (e.clickable) score += 30;
  if (e.selected) score += 10;
  if (e.enabled === false) score -= 8;
  if (e.text || e.contentDescription || e.hint) score += 12;
  if (e.scrollable) score += 6;
  return score;
}

function formatTaggedElementsForPlanner(
  elements: any[],
  maxCount = 60,
  screenHeight = 0,
  screenWidth = 0
): string {
  const sorted = [...elements].sort((a, b) => scoreElementPriority(b) - scoreElementPriority(a));
  return sorted
    .slice(0, maxCount)
    .map((e) => {
      const idx = e.idx ?? e.id ?? '?';
      const role = formatElementRole(e);
      const b = e.bounds || {};
      const left = Number(b.left ?? 0);
      const top = Number(b.top ?? 0);
      const right = Number(b.right ?? 0);
      const bottom = Number(b.bottom ?? 0);
      const w = right > left ? Math.round(right - left) : 0;
      const h = bottom > top ? Math.round(bottom - top) : 0;
      const cx = typeof e.cx === 'number' && e.cx > 0 ? Math.round(e.cx) : (right > left ? Math.round((left + right) / 2) : 0);
      const cy = typeof e.cy === 'number' && e.cy > 0 ? Math.round(e.cy) : (bottom > top ? Math.round((top + bottom) / 2) : 0);
      const zone = getScreenZoneLabel(cy, right, left, screenHeight, screenWidth);

      const primaryLabel = cleanMetaString(e.text || e.contentDescription || e.hint || '', 90);
      const desc = e.contentDescription && e.contentDescription !== e.text ? ` desc="${cleanMetaString(e.contentDescription, 50)}"` : '';
      const hint = e.hint && e.hint !== e.text && e.hint !== e.contentDescription ? ` hint="${cleanMetaString(e.hint, 45)}"` : '';
      const shortId = extractShortViewId(e.viewId || e.resourceId || e.idName);
      const idTag = shortId ? ` id=${shortId}` : '';

      const states: string[] = [];
      if (typeof e.checked === 'boolean') states.push(e.checked ? 'checked' : 'unchecked');
      if (e.selected === true) states.push('selected');
      if (e.enabled === false) states.push('disabled');
      const stateTag = states.length ? ` [${states.join(',')}]` : '';
      const sizeTag = w > 0 && h > 0 ? ` ${w}x${h}` : '';

      return `[#${idx}] ${zone} ${role} "${primaryLabel}"${desc}${hint}${idTag}${stateTag}${sizeTag} center(${cx},${cy})`;
    })
    .join('\n');
}

function classifyAndroidScreenType(
  pkg: string,
  textExcerpt: string,
  elements: any[],
  warnings: any = {}
): { screenType: string; summaryLine: string } {
  const lowerPkg = String(pkg || '').toLowerCase();
  const lowerText = String(textExcerpt || '').toLowerCase();
  const inputCount = elements.filter((e) => e.editable).length;
  const buttonCount = elements.filter((e) => e.clickable && !e.editable).length;
  const scrollCount = elements.filter((e) => e.scrollable).length;

  const hasComposer = elements.some((e) => {
    if (!e.editable) return false;
    const lbl = `${e.text || ''} ${e.hint || ''} ${e.contentDescription || ''}`.toLowerCase();
    return /message|type a message|reply|send a message|chat|write/.test(lbl);
  });
  const isChatApp = /whatsapp|telegram|messaging|mms|instagram|messenger|signal|discord/.test(lowerPkg);

  let screenType = 'App Screen';
  if (warnings?.isCaptcha) screenType = 'CAPTCHA / Security Check';
  else if (warnings?.isLogin) screenType = 'Login / Verification Screen';
  else if (warnings?.activeModal) screenType = 'Modal Dialog / Prompt';
  else if (lowerPkg.includes('launcher')) screenType = 'Home Screen';
  else if (isChatApp && hasComposer) {
    screenType = lowerPkg.includes('whatsapp') ? 'WhatsApp Messaging Thread' : 'Messaging Thread';
  } else if (isChatApp) {
    screenType = lowerPkg.includes('whatsapp') ? 'WhatsApp Chat List / View' : 'Chat List';
  } else if (lowerPkg.includes('chrome') || lowerPkg.includes('browser') || lowerPkg.includes('firefox')) {
    screenType = 'Mobile Browser';
  } else if (inputCount >= 2 || (inputCount >= 1 && /save|submit|sign up|create|register/.test(lowerText))) {
    screenType = 'Form / Editor';
  } else if (inputCount >= 1 && /search|results|filter/.test(lowerText)) {
    screenType = 'Search / Results';
  }

  return {
    screenType,
    summaryLine: `Type: ${screenType} | Elements: ${elements.length} total (${inputCount} inputs, ${buttonCount} buttons, ${scrollCount} scrollable)`
  };
}

export async function analyzeAndroidScreenWithVision(
  prompt = 'Describe what is on this Android screen, summarize any visible chat/messages, and list the key actions with their #tag numbers and center coordinates.',
  showTags = true
): Promise<{
  summary: string;
  usedScreenFrame: boolean;
  packageName: string;
  tagCount: number;
  elements: any[];
}> {
  if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) {
    throw new Error('No Android phone is connected right now. Pair and connect the Android app first.');
  }
  let screenData: any;
  try {
    screenData = await sendAndroidCommand('tag_screen', { showOverlay: showTags, maxTags: 60 }, 12000, 'android');
  } catch {
    screenData = await sendAndroidCommand('inspect_screen', { maxElements: 90 }, 12000, 'android');
  }

  let frameDataUrl: string | null = androidMeta?.lastFrameDataUrl || null;
  let usedScreenFrame = false;
  if (androidMeta?.screenCaptureActive) {
    try {
      await sendAndroidCommand('request_screen_frame', {}, 10000, 'android');
      frameDataUrl = androidMeta?.lastFrameDataUrl || frameDataUrl;
    } catch {}
  }

  const elements: any[] = Array.isArray(screenData?.elements) ? screenData.elements : [];
  const pkg = String(screenData?.packageName || androidMeta?.lastScreen?.packageName || 'unknown');
  const appName = humanizeAndroidPackage(pkg);
  const screenHeight = Number(screenData?.screenHeight || 0);
  const screenWidth = Number(screenData?.screenWidth || 0);
  const warnings = screenData?.warnings || {};
  const textExcerpt = String(screenData?.textExcerpt || '');
  const { screenType, summaryLine } = classifyAndroidScreenType(pkg, textExcerpt, elements, warnings);
  const elemLines = formatTaggedElementsForPlanner(elements, 60, screenHeight, screenWidth);
  const warnNotes: string[] = [];
  if (warnings.activeModal) warnNotes.push('Modal/dialog overlay active');
  if (warnings.isLogin) warnNotes.push('Login/password/2FA screen detected');
  if (warnings.isCaptcha) warnNotes.push('CAPTCHA/security check detected');

  const textPrompt = `Android Vision Request: ${prompt}
Active App: ${appName} (${pkg})${screenData?.isChrome ? ' [Mobile Chrome]' : ''}
Screen Layout: ${summaryLine}${warnNotes.length ? `\nAlerts: ${warnNotes.join('; ')}` : ''}
Screen Size: ${screenWidth || '?'}x${screenHeight || '?'}
Visible Text Excerpt:
${textExcerpt.slice(0, 2600)}

Tagged Elements (prioritized interactive controls with screen zone, role, id, state, size, and cursor center):
${elemLines || '(no accessible elements detected)'}

Respond concisely in plain text with:
1. Screen understanding: app, detected screen type (${screenType}), active modal/alert if any, and chat/message context (who is at top, recent messages in middle, composer at bottom).
2. Key interactive controls: match icon-only buttons using desc/id/zone/screenshot, note any checked/selected/disabled states.
3. Exact #tag numbers and cursor coordinates (cx,cy) to tap, edit, or scroll next (preferring the smallest exact clickable target).`;

  const imgParts = parseDataUrlParts(frameDataUrl);
  let summary = '';
  let routedLabel = '';

  if (imgParts) {
    try {
      const out = await generateRoutedTextOrJson({
        prompt: textPrompt,
        image: { data: imgParts.data, mimeType: imgParts.mimeType },
        systemInstruction:
          'You are Vixora Vision for Android. Combine screenshot pixels and the enriched Accessibility tree (zones, roles, short resource IDs, states, dimensions) to deeply understand what is on screen (apps, WhatsApp/chats, dialogs, forms, icon buttons) and guide precise visual cursor actions. Never expose or guess passwords/OTPs.',
        thinkingLevel: 'medium'
      });
      summary = out.text.trim();
      routedLabel = `${out.providerLabel}/${out.model}`;
      usedScreenFrame = Boolean(summary);
    } catch {
      summary = '';
    }
  }

  if (!summary) {
    const out = await generateRoutedTextOrJson({
      prompt: textPrompt,
      systemInstruction:
        'You are Vixora Vision for Android. Analyze the enriched Android Accessibility map (zones, roles, resource IDs, states, sizes) deeply — including WhatsApp/chat context and modal overlays — and suggest exact #tag numbers and (cx,cy) coordinates for cursor clicking or editing.',
      thinkingLevel: 'medium'
    });
    summary = out.text.trim() || `Scanned ${elements.length} elements in ${appName}.`;
    routedLabel = `${out.providerLabel}/${out.model}`;
  }

  if (androidMeta) {
    androidMeta.lastVisionSummary = summary.slice(0, 1400);
  }
  appendLog({
    action: 'android:vision_analyze',
    detail: `[${routedLabel || 'router'}] ${summary.slice(0, 100)}`,
    status: 'ok',
    source: 'android'
  });
  broadcastDashboard({ type: 'android_state', android: getAndroidBridgeStatus() });

  return {
    summary,
    usedScreenFrame,
    packageName: pkg,
    tagCount: elements.length,
    elements: elements.slice(0, 40)
  };
}

function resolveScheduledIso(scheduledFor?: string | null, delayMinutes?: number): string | null {
  const now = Date.now();
  if (typeof delayMinutes === 'number' && Number.isFinite(delayMinutes) && delayMinutes > 0) {
    const capped = Math.min(delayMinutes, 30 * 24 * 60);
    return new Date(now + Math.round(capped * 60_000)).toISOString();
  }
  if (typeof scheduledFor === 'string' && scheduledFor.trim()) {
    const parsed = Date.parse(scheduledFor.trim());
    if (Number.isFinite(parsed) && parsed > now + 5_000) {
      const maxFuture = now + 30 * 24 * 60 * 60 * 1000;
      return new Date(Math.min(parsed, maxFuture)).toISOString();
    }
  }
  return null;
}

function ensureAndroidTaskScheduler(): void {
  if (androidSchedulerTimer) return;
  androidSchedulerTimer = setInterval(() => {
    if (runningAndroidTaskId) return;
    if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) return;
    if (androidMeta?.emergencyStop) return;

    const now = Date.now();
    const dueTask = (state.androidTasks || []).find(
      (t) => t.status === 'scheduled' && t.scheduledFor && Date.parse(t.scheduledFor) <= now
    );
    if (dueTask) {
      appendAndroidChatMessage({
        role: 'assistant',
        text: `Starting your scheduled task now: "${dueTask.goal}"`,
        channel: 'task',
        actionBadge: 'Scheduled Task Started',
        taskId: dueTask.id
      });
      void runAndroidTaskLoop(dueTask.id);
    }
  }, 5_000);
}

// Start lightweight explicit-time scheduler immediately
ensureAndroidTaskScheduler();

export function createAndroidTask(
  goal: string,
  options: {
    maxSteps?: number;
    createdBy?: AndroidDeviceTask['createdBy'];
    scheduledFor?: string | null;
    delayMinutes?: number;
    startImmediately?: boolean;
  } = {}
): AndroidDeviceTask {
  const cleanGoal = String(goal || '').trim().slice(0, 500);
  if (!cleanGoal) {
    throw new Error('Please describe the task for your Android phone.');
  }
  ensureAndroidTaskScheduler();
  const nowIso = new Date().toISOString();
  const scheduledIso = resolveScheduledIso(options.scheduledFor, options.delayMinutes);
  const task: AndroidDeviceTask = {
    id: `atask_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
    goal: cleanGoal,
    status: scheduledIso ? 'scheduled' : 'queued',
    createdBy: options.createdBy || 'web',
    createdAt: nowIso,
    updatedAt: nowIso,
    lastSummary: scheduledIso
      ? `Scheduled for ${new Date(scheduledIso).toLocaleString()}`
      : 'Running in real time...',
    scheduledFor: scheduledIso,
    error: null,
    maxSteps: Math.max(1, Math.min(30, Number(options.maxSteps) || 16)),
    steps: []
  };
  state.androidTasks = [task, ...(state.androidTasks || [])].slice(0, 40);
  syncAndroidTasks();
  appendLog({
    action: scheduledIso ? 'android_task_scheduled' : 'android_task_created',
    detail: scheduledIso
      ? `[Scheduled ${scheduledIso}] ${cleanGoal.slice(0, 100)}`
      : cleanGoal.slice(0, 120),
    status: 'info',
    source: task.createdBy === 'voice' ? 'voice' : task.createdBy === 'chat' ? 'chat' : 'android'
  });

  // Never schedule by default — execute immediately unless user explicitly requested a future time
  if (!scheduledIso && options.startImmediately !== false && !runningAndroidTaskId) {
    void runAndroidTaskLoop(task.id);
  }
  return task;
}

export function controlAndroidTask(
  taskId: string,
  action: 'start' | 'resume' | 'pause' | 'stop' | 'delete'
): AndroidDeviceTask | null {
  const tasks = state.androidTasks || [];
  const task = tasks.find((t) => t.id === taskId);
  if (!task) return null;

  if (action === 'delete') {
    if (runningAndroidTaskId === taskId) {
      stoppedAndroidTaskIds.add(taskId);
    }
    state.androidTasks = tasks.filter((t) => t.id !== taskId);
    syncAndroidTasks();
    return null;
  }

  if (action === 'pause') {
    pausedAndroidTaskIds.add(taskId);
    task.status = 'paused';
    task.lastSummary = 'Paused by user';
    task.updatedAt = new Date().toISOString();
    syncAndroidTasks();
    return task;
  }

  if (action === 'stop') {
    stoppedAndroidTaskIds.add(taskId);
    task.status = 'stopped';
    task.lastSummary = 'Stopped by user';
    task.updatedAt = new Date().toISOString();
    syncAndroidTasks();
    return task;
  }

  if (action === 'start' || action === 'resume') {
    pausedAndroidTaskIds.delete(taskId);
    stoppedAndroidTaskIds.delete(taskId);
    task.error = null;
    if (runningAndroidTaskId && runningAndroidTaskId !== taskId) {
      task.status = 'queued';
      task.lastSummary = 'Waiting for active task to finish';
      task.updatedAt = new Date().toISOString();
      syncAndroidTasks();
      return task;
    }
    void runAndroidTaskLoop(task.id);
    return task;
  }

  return task;
}

const ANDROID_SENSITIVE_ACTION_REGEX =
  /\b(pay|payment|transfer|wire|withdraw|checkout|place order|confirm order|buy now|purchase|delete account|remove account|erase all|factory reset|uninstall|deactivate|revoke|publish|post now|send money|approve transfer|confirm payment|change password)\b/i;

const ANDROID_NEGATIVE_CONSTRAINT_REGEX =
  /\b(don'?t|do not|never|without)\s+(send|submit|post|publish|delete|buy|pay|checkout)\b|\bdraft\s+only\b/i;

const ANDROID_SEND_LABEL_REGEX = /\b(send|submit|post|publish)\b/i;

const ANDROID_MUTATING_ACTIONS = new Set([
  'tap',
  'tap_coordinates',
  'edit_field',
  'input_text',
  'scroll',
  'swipe',
  'press_back',
  'press_home',
  'open_recents',
  'open_app',
  'open_url',
  'chrome_navigate',
  'chrome_click',
  'chrome_input',
  'chrome_scroll'
]);

function extractElementLabel(el: any): string {
  if (!el) return '';
  return [el.text, el.contentDescription, el.hint]
    .map((v) => String(v || '').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 120);
}

function getElementCenter(el: any): { x: number; y: number } | null {
  if (!el) return null;
  if (typeof el.cx === 'number' && typeof el.cy === 'number' && (el.cx > 0 || el.cy > 0)) {
    return { x: Math.round(el.cx), y: Math.round(el.cy) };
  }
  const b = el.bounds;
  if (b && typeof b.left === 'number' && typeof b.right === 'number' && typeof b.top === 'number' && typeof b.bottom === 'number') {
    return { x: Math.round((b.left + b.right) / 2), y: Math.round((b.top + b.bottom) / 2) };
  }
  return null;
}

function simpleScreenFingerprint(screen: any): string {
  if (typeof screen?.textHash === 'string' && screen.textHash.trim()) {
    return screen.textHash.trim();
  }
  const excerpt = String(screen?.textExcerpt || '').slice(0, 1200);
  const pkg = String(screen?.packageName || 'unknown');
  const count = Array.isArray(screen?.elements) ? screen.elements.length : 0;
  let hash = 0x811c9dc5;
  const input = `${pkg}|${count}|${excerpt}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

async function moveAndroidCursorSafe(
  x: number,
  y: number,
  label: string,
  cursorState: string,
  ripple = false
): Promise<void> {
  if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) return;
  try {
    await sendAndroidCommand('cursor_move', { x, y, label: label.slice(0, 28), state: cursorState, ripple }, 4500, 'android');
  } catch {}
}

async function hideAndroidCursorSafe(): Promise<void> {
  if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) return;
  try {
    await sendAndroidCommand('cursor_hide', {}, 3500, 'android');
  } catch {}
}

async function runAndroidTaskLoop(taskId: string): Promise<void> {
  const task = (state.androidTasks || []).find((t) => t.id === taskId);
  if (!task) return;
  if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) {
    task.status = 'failed';
    task.error = 'Android phone is disconnected. Connect it to run tasks.';
    task.updatedAt = new Date().toISOString();
    syncAndroidTasks();
    return;
  }
  if (runningAndroidTaskId) return;

  runningAndroidTaskId = taskId;
  pausedAndroidTaskIds.delete(taskId);
  stoppedAndroidTaskIds.delete(taskId);
  task.status = 'running';
  task.error = null;
  task.lastSummary = 'Starting task with Vixora Vision...';
  task.updatedAt = new Date().toISOString();
  syncAndroidTasks();

  const historySummary: string[] = task.steps.map((s) => `${s.index}. ${s.action}: ${s.summary}`);
  const recentActionKeys: string[] = [];
  const approvedWarningHashes = new Set<string>();
  const hasNegativeConstraint = ANDROID_NEGATIVE_CONSTRAINT_REGEX.test(task.goal);
  let lastCursorAnchor = { x: 540, y: 240 };

  try {
    for (let step = task.steps.length + 1; step <= task.maxSteps; step++) {
      if (stoppedAndroidTaskIds.has(taskId)) {
        task.status = 'stopped';
        task.lastSummary = 'Stopped by user.';
        break;
      }
      if (pausedAndroidTaskIds.has(taskId)) {
        task.status = 'paused';
        task.lastSummary = 'Paused by user.';
        break;
      }
      if (androidMeta?.emergencyStop) {
        task.status = 'paused';
        task.lastSummary = 'Paused due to Emergency STOP.';
        break;
      }
      if (!androidSocket || androidSocket.readyState !== WebSocket.OPEN) {
        task.status = 'paused';
        task.lastSummary = 'Paused because Android phone disconnected.';
        break;
      }

      // Show thinking status indicator in cursor pill while observing
      await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Observing…', 'thinking', false);

      let screen: any = {};
      try {
        screen = await sendAndroidCommand('tag_screen', { showOverlay: true, maxTags: 60 }, 12000, 'android');
      } catch (err: any) {
        screen = { packageName: 'unknown', textExcerpt: err?.message || '', elements: [] };
      }

      if (typeof screen?.screenWidth === 'number' && typeof screen?.screenHeight === 'number') {
        lastCursorAnchor = {
          x: Math.round(screen.screenWidth * 0.5),
          y: Math.round(screen.screenHeight * 0.14)
        };
      }

      const beforePkg = String(screen?.packageName || 'unknown');
      const beforeHash = simpleScreenFingerprint(screen);
      const warnings = screen?.warnings || {};

      // Auto-pause when login / 2FA / CAPTCHA screen is detected (unless already acknowledged for this screen)
      if ((warnings.isCaptcha || warnings.isLogin) && !approvedWarningHashes.has(`${beforePkg}:${beforeHash}`)) {
        const warnKind = warnings.isCaptcha ? 'CAPTCHA / security check' : 'login / password / 2FA screen';
        const question = `I detected a ${warnKind} in ${humanizeAndroidPackage(beforePkg)}. Please complete it directly on your phone, then approve to continue.`;
        task.status = 'awaiting_verification';
        task.lastSummary = `Paused: ${warnKind} detected`;
        task.updatedAt = new Date().toISOString();
        task.steps.push({
          index: step,
          action: 'ask_user',
          summary: `Auto-paused for ${warnKind}`,
          status: 'ok',
          timestamp: new Date().toISOString()
        });
        syncAndroidTasks();
        await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Waiting for you…', 'paused', false);

        const verification = await requestAndroidVerification({
          taskId: task.id,
          question,
          context: `Task: ${task.goal} (Step ${step}/${task.maxSteps})`,
          options: ['Done, Continue', 'Skip Screen', 'Stop Task'],
          source: 'task'
        });
        if (stoppedAndroidTaskIds.has(taskId) || (!verification.approved && /stop|cancel/i.test(verification.reply))) {
          task.status = 'stopped';
          task.lastSummary = 'Stopped by user verification.';
          break;
        }
        approvedWarningHashes.add(`${beforePkg}:${beforeHash}`);
        task.status = 'running';
        task.lastSummary = `Resumed after ${warnKind}.`;
        task.updatedAt = new Date().toISOString();
        historySummary.push(`Auto-pause (${warnKind}) resolved by user: "${verification.reply}"`);
        syncAndroidTasks();
        continue;
      }

      let frameDataUrl: string | null = null;
      if (androidMeta?.screenCaptureActive) {
        try {
          await sendAndroidCommand('request_screen_frame', {}, 9000, 'android');
          frameDataUrl = androidMeta.lastFrameDataUrl;
        } catch {}
      }

      const elements: any[] = Array.isArray(screen?.elements) ? screen.elements : [];
      const appName = humanizeAndroidPackage(beforePkg);
      const screenHeight = Number(screen?.screenHeight || 0);
      const screenWidth = Number(screen?.screenWidth || 0);
      const textExcerpt = String(screen?.textExcerpt || '');
      const { screenType, summaryLine } = classifyAndroidScreenType(beforePkg, textExcerpt, elements, warnings);
      const elemBlock = formatTaggedElementsForPlanner(elements, 60, screenHeight, screenWidth);
      const repeatedWarning =
        recentActionKeys.length >= 2 &&
        recentActionKeys[recentActionKeys.length - 1] === recentActionKeys[recentActionKeys.length - 2]
          ? '\nWARNING: Your last 2 actions were identical and did not advance the screen! Try a different #tag, tap_coordinates(x,y), scroll, press_back, or ask_user.'
          : '';
      const negativeConstraintNote = hasNegativeConstraint
        ? '\nSTRICT USER CONSTRAINT: The user asked NOT to send/submit/post/publish/delete/pay/buy! Prepare/draft only and call "done" before clicking Send/Submit/Post/Pay.'
        : '';

      const prompt = `Autonomous Android Task Goal: ${task.goal}
Step ${step} of ${task.maxSteps}.
Active App: ${appName} (${beforePkg})${screen?.isChrome ? ' [Chrome]' : ''}${warnings.activeModal ? ' [Modal/Dialog Open]' : ''}
Screen Layout: ${summaryLine}
Screen Size: ${screenWidth || '?'}x${screenHeight || '?'}
Visible Text (read carefully for chat/WhatsApp context):
${textExcerpt.slice(0, 2600)}

Tagged UI Elements (prioritized interactive controls with screen zone, role, id, state, size, and center(cx,cy)):
${elemBlock || '(none detected — try wait, open_app, scroll, or tap_coordinates)'}

Steps Done So Far:
${historySummary.slice(-12).join('\n') || '(none)'}${repeatedWarning}${negativeConstraintNote}

Choose the SINGLE best next autonomous action as JSON.
SCREEN UNDERSTANDING & PRECISION TARGETING:
- Detected Screen Type: ${screenType}. First check if a modal/popup/permission dialog is blocking the screen and dismiss or handle it before touching elements behind it.
- Match icon-only controls accurately using desc, short id (e.g. send, search, fab, back, close), screen zone (TOP_BAR / HEADER / MAIN / BOTTOM_BAR / FLOATING_FAB), and screenshot pixels.
- Read chat threads directionally: TOP_BAR = contact/group name, MAIN = recent message history, BOTTOM_BAR = message composer input + send/mic button. Never type a message into a TOP_BAR search box!
- Choose the SMALLEST exact clickable target (avoid huge full-width container wrappers when a specific button/row exists).
- Respect element states: avoid [disabled] buttons until prerequisites are filled, and don't re-click [selected] tabs or [checked] boxes unnecessarily.

INTELLIGENT EXECUTION RULES:
- Execute the user's agreed instruction end-to-end AUTOMATICALLY without unnecessary questions.
- For WhatsApp / Telegram / Instagram / Messages chats:
  1. Use open_app ("com.whatsapp" / "org.telegram.messenger" / etc.) if not already open.
  2. Tap the Search icon or contact row matching the requested person.
  3. Read visible messages carefully to understand context before replying.
  4. Use edit_field (mode="replace") on the BOTTOM_BAR message input box ("Message" / "Type a message").
  5. Only tap Send if the user did NOT say "don't send" / "draft only".
- Use cursor_move to visibly point/highlight before inspecting or when explaining what you see.
- Use tap_coordinates(x,y) when an icon/button lacks text or tag tap fails.
- Set "requiresConfirmation": true BEFORE executing any irreversible/sensitive action (sending money, checkout, deleting data, publishing/posting publicly, changing account settings, or sending when ambiguous).
- Use wait if an app/chat/page is still loading.
- Use "done" ONLY once the actual goal state is visibly verified on the latest screen (text typed, contact matched, message sent or draft safely prepared).
- Use "ask_user" ONLY if a recipient/message is genuinely ambiguous or if login, password, OTP, PIN, or banking/payment confirmation is required.`;

      const imgParts = parseDataUrlParts(frameDataUrl);
      const plannerSchema = {
        type: 'object',
        properties: {
          thought: { type: 'string' },
          action: {
            type: 'string',
            enum: [
              'tap',
              'tap_coordinates',
              'cursor_move',
              'edit_field',
              'input_text',
              'scroll',
              'swipe',
              'press_back',
              'press_home',
              'open_recents',
              'open_app',
              'open_url',
              'chrome_navigate',
              'chrome_click',
              'chrome_input',
              'chrome_scroll',
              'wait',
              'done',
              'ask_user'
            ]
          },
          tag: { type: 'integer' },
          x: { type: 'number' },
          y: { type: 'number' },
          startX: { type: 'number' },
          startY: { type: 'number' },
          endX: { type: 'number' },
          endY: { type: 'number' },
          label: { type: 'string' },
          text: { type: 'string' },
          contentDescription: { type: 'string' },
          editMode: { type: 'string', enum: ['replace', 'append', 'clear'] },
          direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
          packageName: { type: 'string' },
          url: { type: 'string' },
          summary: { type: 'string' },
          requiresConfirmation: { type: 'boolean' }
        },
        required: ['thought', 'action']
      };

      const routed = await generateRoutedTextOrJson({
        prompt,
        image: imgParts ? { data: imgParts.data, mimeType: imgParts.mimeType } : null,
        systemInstruction:
          'You are Vixora Autonomous Android Agent. Combine screenshot pixels and the enriched Accessibility tree (screen zone, semantic role, short resource ID, state flags, dimensions) to deeply understand phone screens, reason about context (WhatsApp/social chats, dialogs, forms, icon buttons), pick the smallest exact clickable target, aim the visual orange cursor precisely, type, scroll, and verify every step. Never enter passwords, OTPs, PINs, or perform banking/payment transfers. Always respect negative constraints like "don\'t send" or "draft only". Output strictly valid JSON matching the schema.',
        jsonSchema: plannerSchema,
        expectJson: true,
        thinkingLevel: 'medium'
      });

      const plan = JSON.parse(routed.text.trim());
      if (plan.action === 'done') {
        const msg = cleanMetaString(plan.summary || plan.thought, 280) || 'Task finished.';
        task.steps.push({ index: step, action: 'done', summary: msg, status: 'ok', timestamp: new Date().toISOString() });
        task.status = 'completed';
        task.lastSummary = msg;
        await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Done', 'done', false);
        appendAndroidChatMessage({
          role: 'assistant',
          text: `Done: ${msg}`,
          channel: 'task',
          actionBadge: `Task Completed (${routed.providerLabel})`,
          taskId: task.id
        });
        break;
      }

      if (plan.action === 'wait') {
        const msg = cleanMetaString(plan.summary || plan.thought, 180) || 'Waiting for screen to finish loading...';
        task.steps.push({ index: step, action: 'wait', summary: msg, status: 'ok', timestamp: new Date().toISOString() });
        task.lastSummary = msg;
        syncAndroidTasks();
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }

      if (plan.action === 'ask_user') {
        const question =
          cleanMetaString(plan.summary || plan.thought, 300) ||
          'Please verify how you want Vixora to proceed with this task.';
        task.status = 'awaiting_verification';
        task.lastSummary = `Waiting for your verification: ${question}`;
        task.updatedAt = new Date().toISOString();
        task.steps.push({
          index: step,
          action: 'ask_user',
          summary: question,
          status: 'ok',
          timestamp: new Date().toISOString()
        });
        syncAndroidTasks();
        await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Needs approval', 'paused', false);

        const verification = await requestAndroidVerification({
          taskId: task.id,
          question,
          context: `Task: ${task.goal} (Step ${step}/${task.maxSteps})`,
          options: ['Approve & Continue', 'Skip Step', 'Stop Task'],
          source: 'task'
        });

        if (stoppedAndroidTaskIds.has(taskId) || (!verification.approved && /stop|cancel/i.test(verification.reply))) {
          task.status = 'stopped';
          task.lastSummary = 'Stopped by user verification.';
          break;
        }
        task.status = 'running';
        task.lastSummary = `Verified: ${verification.reply}`;
        task.updatedAt = new Date().toISOString();
        historySummary.push(`User verification reply: "${verification.reply}" (approved=${verification.approved})`);
        syncAndroidTasks();
        continue;
      }

      const cmdParams: Record<string, any> = {};
      if (typeof plan.tag === 'number') cmdParams.tag = plan.tag;
      if (typeof plan.x === 'number') cmdParams.x = plan.x;
      if (typeof plan.y === 'number') cmdParams.y = plan.y;
      if (typeof plan.startX === 'number') cmdParams.startX = plan.startX;
      if (typeof plan.startY === 'number') cmdParams.startY = plan.startY;
      if (typeof plan.endX === 'number') cmdParams.endX = plan.endX;
      if (typeof plan.endY === 'number') cmdParams.endY = plan.endY;
      if (typeof plan.label === 'string' && plan.label.trim()) cmdParams.label = plan.label.trim().slice(0, 24);
      if (typeof plan.text === 'string') cmdParams.text = plan.text;
      if (typeof plan.contentDescription === 'string' && plan.contentDescription.trim()) {
        cmdParams.contentDescription = plan.contentDescription.trim();
      }
      if (typeof plan.editMode === 'string') cmdParams.mode = plan.editMode;
      if (typeof plan.direction === 'string') cmdParams.direction = plan.direction;
      if (typeof plan.packageName === 'string' && plan.packageName.trim()) {
        cmdParams.packageName = resolveFriendlyPackage(plan.packageName);
      }
      if (typeof plan.url === 'string') cmdParams.url = plan.url;

      const targetElement =
        typeof plan.tag === 'number'
          ? elements.find((el) => Number(el?.idx) === plan.tag)
          : null;
      const targetLabel = `${extractElementLabel(targetElement)} ${cmdParams.contentDescription || ''} ${cmdParams.label || ''}`.trim();

      // Safety confirmation gate for sensitive/irreversible actions or negative user constraints
      const blockedByNegativeConstraint =
        hasNegativeConstraint &&
        (plan.action === 'tap' || plan.action === 'tap_coordinates' || plan.action === 'chrome_click') &&
        ANDROID_SEND_LABEL_REGEX.test(targetLabel);
      const isSensitiveTap =
        (plan.action === 'tap' || plan.action === 'tap_coordinates' || plan.action === 'chrome_click') &&
        ANDROID_SENSITIVE_ACTION_REGEX.test(targetLabel);

      if (plan.requiresConfirmation === true || blockedByNegativeConstraint || isSensitiveTap) {
        const confirmReason = blockedByNegativeConstraint
          ? `Your instruction says not to send/submit, so I paused before tapping "${targetLabel || plan.action}".`
          : isSensitiveTap
          ? `This action looks sensitive ("${targetLabel || plan.action}"). Approve to let Vixora proceed.`
          : cleanMetaString(plan.summary || plan.thought, 260) || `Approve "${plan.action}"?`;

        task.status = 'awaiting_verification';
        task.lastSummary = `Confirmation needed: ${confirmReason}`;
        task.updatedAt = new Date().toISOString();
        syncAndroidTasks();
        await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Confirm action', 'paused', false);

        const verification = await requestAndroidVerification({
          taskId: task.id,
          question: confirmReason,
          context: `Task: ${task.goal} (Step ${step}/${task.maxSteps})`,
          options: ['Approve & Proceed', 'Skip Action', 'Stop Task'],
          source: 'task'
        });

        if (stoppedAndroidTaskIds.has(taskId) || /stop|cancel/i.test(verification.reply)) {
          task.status = 'stopped';
          task.lastSummary = 'Stopped before sensitive action.';
          break;
        }
        if (!verification.approved || /skip/i.test(verification.reply)) {
          task.status = 'running';
          task.lastSummary = `Skipped "${targetLabel || plan.action}".`;
          task.steps.push({
            index: step,
            action: plan.action,
            summary: `Skipped by user: ${targetLabel || plan.action}`,
            status: 'blocked',
            timestamp: new Date().toISOString()
          });
          historySummary.push(`${step}. ${plan.action} skipped by user confirmation.`);
          syncAndroidTasks();
          continue;
        }
        task.status = 'running';
        syncAndroidTasks();
      }

      const actionKey = `${plan.action}:${cmdParams.tag ?? ''}:${cmdParams.x ?? ''},${cmdParams.y ?? ''}:${cmdParams.packageName ?? ''}:${(cmdParams.text || '').slice(0, 24)}`;
      recentActionKeys.push(actionKey);
      if (recentActionKeys.length > 6) recentActionKeys.shift();

      let stepStatus: AndroidTaskStep['status'] = 'ok';
      let stepSummary = cleanMetaString(plan.summary || plan.thought || plan.action, 200) || plan.action;

      // Smart execution with up to 3 attempts (including coordinate fallback when tag tap fails)
      const maxAttempts = ANDROID_MUTATING_ACTIONS.has(plan.action) ? 3 : 1;
      let lastError: any = null;
      let succeeded = false;
      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        let attemptAction = plan.action;
        let attemptParams = { ...cmdParams };

        if (attempt === 2 && (plan.action === 'tap' || plan.action === 'chrome_click')) {
          const center = getElementCenter(targetElement);
          if (center) {
            attemptAction = 'tap_coordinates';
            attemptParams = {
              x: center.x,
              y: center.y,
              label: (cmdParams.label || extractElementLabel(targetElement) || 'Tap').slice(0, 20)
            };
          }
        } else if (attempt === 2 && (plan.action === 'edit_field' || plan.action === 'input_text')) {
          delete attemptParams.tag;
        } else if (attempt === 3 && (plan.action === 'tap' || plan.action === 'chrome_click') && targetElement) {
          const fallbackDesc = String(targetElement.contentDescription || targetElement.text || '').trim();
          if (fallbackDesc) {
            attemptAction = plan.action;
            attemptParams = targetElement.contentDescription
              ? { contentDescription: fallbackDesc.slice(0, 60) }
              : { text: fallbackDesc.slice(0, 60) };
          }
        }

        try {
          await sendAndroidCommand(attemptAction, attemptParams, 15000, 'android');
          succeeded = true;
          if (attempt > 1) {
            stepSummary = `${stepSummary} (succeeded on retry #${attempt} via ${attemptAction})`;
          }
          break;
        } catch (err: any) {
          lastError = err;
          if (/blocked|sensitive|emergency/i.test(err?.message || '')) {
            break;
          }
          if (attempt < maxAttempts) {
            await new Promise((r) => setTimeout(r, 380));
          }
        }
      }

      if (!succeeded) {
        stepStatus = /blocked|sensitive|emergency/i.test(lastError?.message || '') ? 'blocked' : 'error';
        stepSummary = cleanMetaString(lastError?.message, 200) || `${plan.action} failed`;
      } else if (ANDROID_MUTATING_ACTIONS.has(plan.action) && plan.action !== 'cursor_move') {
        // Post-action verification diff via quiet tag_screen snapshot
        await new Promise((r) => setTimeout(r, plan.action === 'open_app' || plan.action === 'open_url' ? 1100 : 480));
        try {
          const afterScreen: any = await sendAndroidCommand('tag_screen', { showOverlay: false, maxTags: 35 }, 9000, 'android');
          const afterPkg = String(afterScreen?.packageName || beforePkg);
          const afterHash = simpleScreenFingerprint(afterScreen);
          if (afterPkg !== beforePkg) {
            stepSummary = `${stepSummary} • verified: app changed to ${humanizeAndroidPackage(afterPkg)}`;
          } else if (afterHash !== beforeHash) {
            stepSummary = `${stepSummary} • verified: screen updated`;
          } else {
            stepSummary = `${stepSummary} • note: screen unchanged`;
          }
        } catch {}
      }

      task.steps.push({
        index: step,
        action: plan.action,
        summary: stepSummary.slice(0, 260),
        status: stepStatus,
        timestamp: new Date().toISOString()
      });
      task.lastSummary = stepSummary.slice(0, 260);
      task.updatedAt = new Date().toISOString();
      historySummary.push(`${step}. ${plan.action}(${JSON.stringify(cmdParams)}) -> ${stepStatus}: ${stepSummary}`);
      syncAndroidTasks();

      await new Promise((r) => setTimeout(r, 250));
    }

    if (task.status === 'running') {
      task.status = 'completed';
      task.lastSummary = task.lastSummary || `Completed ${task.steps.length} step(s).`;
      await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Done', 'done', false);
    }
  } catch (err: any) {
    task.status = 'failed';
    task.error = err?.message || 'Task execution failed.';
    task.lastSummary = task.error || 'Failed';
    await moveAndroidCursorSafe(lastCursorAnchor.x, lastCursorAnchor.y, 'Error', 'error', false);
  } finally {
    task.updatedAt = new Date().toISOString();
    runningAndroidTaskId = null;
    pausedAndroidTaskIds.delete(taskId);
    stoppedAndroidTaskIds.delete(taskId);
    syncAndroidTasks();
    setTimeout(() => {
      void hideAndroidCursorSafe();
    }, 2400);
  }
}

export function handleBrowserWsConnection(ws: WebSocket, request: IncomingMessage): void {
  const reqUrl = new URL(request.url || '/ws/browser', 'http://127.0.0.1');
  const role = reqUrl.searchParams.get('role') || 'dashboard';

  if (role === 'dashboard') {
    dashboardSockets.add(ws);
    safeJsonSend(ws, { type: 'state', state: getBrowserAgentStatus() });
    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'ping') safeJsonSend(ws, { type: 'pong' });
      } catch {}
    });
    ws.on('close', () => dashboardSockets.delete(ws));
    ws.on('error', () => dashboardSockets.delete(ws));
    return;
  }

  if (role === 'android') {
    handleAndroidWsConnection(ws, request, reqUrl);
    return;
  }

  if (!state.extensionEnabled) {
    try {
      ws.close(4002, 'Extension browser mode is switched off. Select Chrome Extension in Vixora /browser.');
    } catch {}
    return;
  }

  const token = extractWsToken(reqUrl, request);
  const record = findTokenRecord(token);
  if (!record) {
    try {
      ws.close(4001, 'Unauthorized pairing token');
    } catch {}
    return;
  }

  if (extensionSocket && extensionSocket !== ws) {
    try {
      extensionSocket.close(1000, 'Replaced by newer extension connection');
    } catch {}
  }

  extensionSocket = ws;
  const nowIso = new Date().toISOString();
  record.lastSeenAt = nowIso;
  persistState();
  extensionMeta = { connectedAt: nowIso, tokenId: record.id, label: record.label, lastPingAt: nowIso };
  safeJsonSend(ws, { type: 'connected', serverTime: nowIso });
  appendLog({ action: 'connected', detail: `Chrome Companion "${record.label}" connected.`, status: 'ok', source: 'direct' });
  broadcastDashboard();

  ws.on('message', (raw) => {
    let msg: any;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      return;
    }
    if (msg.type === 'ping') {
      if (extensionMeta) extensionMeta.lastPingAt = new Date().toISOString();
      safeJsonSend(ws, { type: 'pong' });
      return;
    }
    if (msg.type === 'tabs_sync' && Array.isArray(msg.tabs)) {
      cachedTabs = msg.tabs.slice(0, 60);
      broadcastDashboard();
      return;
    }
    if (msg.type === 'command_result' && msg.requestId) {
      const pending = pendingCommands.get(msg.requestId);
      if (pending) {
        clearTimeout(pending.timer);
        pendingCommands.delete(msg.requestId);
        if (msg.ok) {
          pending.resolve(msg.result);
        } else {
          pending.reject(new Error(msg.error || 'Chrome command failed.'));
        }
      }
    }
  });

  const keepAliveInterval = setInterval(() => {
    if (extensionSocket === ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.ping();
      } catch {}
    } else {
      clearInterval(keepAliveInterval);
    }
  }, 20_000);

  const onDisconnect = () => {
    clearInterval(keepAliveInterval);
    if (extensionSocket === ws) {
      extensionSocket = null;
      extensionMeta = null;
      cachedTabs = [];
      for (const [, p] of pendingCommands) {
        clearTimeout(p.timer);
        p.reject(new Error('Chrome Companion disconnected during command.'));
      }
      pendingCommands.clear();
      appendLog({ action: 'disconnected', detail: 'Chrome Companion disconnected.', status: 'info', source: 'direct' });
      broadcastDashboard();
    }
  };
  ws.on('close', onDisconnect);
  ws.on('error', onDisconnect);
}

export async function sendBrowserCommand(
  command: string,
  params: Record<string, any> = {},
  timeoutMs = 15000,
  source: BrowserActionLogEntry['source'] = 'direct'
): Promise<any> {
  if (!state.extensionEnabled) {
    throw new Error(
      'Chrome Extension browser mode is switched off. Switch to Chrome Extension in /browser or tell Vixora to use the Chrome Extension.'
    );
  }
  if (!extensionSocket || extensionSocket.readyState !== WebSocket.OPEN) {
    throw new Error(
      'Your Chrome browser is not connected yet. Open /browser in Vixora, download the Chrome Companion extension, load it in chrome://extensions, and pair with the 6-digit code.'
    );
  }

  if ((command === 'navigate' || command === 'open_tab') && !isValidWebUrl(String(params.url || ''))) {
    throw new Error('Only http:// and https:// URLs are allowed.');
  }

  const requestId = `bcmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingCommands.delete(requestId);
      reject(new Error(`Browser command "${command}" timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);

    pendingCommands.set(requestId, { resolve, reject, timer });
    safeJsonSend(extensionSocket, { type: 'command', requestId, command, params });

    if (command !== 'get_page_snapshot' && command !== 'list_tabs') {
      appendLog({
        action: command,
        detail: params.url ? String(params.url) : params.selector || params.direction || `tab ${params.tabId ?? 'active'}`,
        status: 'info',
        url: typeof params.url === 'string' ? params.url : undefined,
        source
      });
    }
  });
}

const SENSITIVE_ACTION_REGEX =
  /\b(pay|payment|checkout|purchase|buy\s+now|place\s+order|delete|remove\s+account|destroy|publish|post\s+now|send\s+message|send\s+email|transfer|wire|withdraw|confirm\s+order|sign\s+out|log\s+out|revoke|unsubscribe|deactivate)\b/i;

function checkActionNeedsApproval(
  action: string,
  params: Record<string, any>,
  elements: Array<{ idx: number; text?: string; sensitive?: boolean; type?: string }>
): string | null {
  if (state.confirmMode === 'every') {
    return 'Confirmation mode is set to confirm every browser action.';
  }
  if (action === 'click') {
    const matched = elements.find((e) => e.idx === params.idx);
    const label = `${matched?.text || ''} ${params.selector || ''}`.trim();
    if (matched?.sensitive) return 'Interacting with a sensitive payment/credential element.';
    if (SENSITIVE_ACTION_REGEX.test(label)) {
      return `Action "${label.slice(0, 50)}" looks sensitive (payment, publish, send, or delete).`;
    }
  }
  if (action === 'type') {
    const matched = elements.find((e) => e.idx === params.idx);
    if (matched?.sensitive) return 'Blocked typing into sensitive password/payment input.';
    if (params.pressEnter && SENSITIVE_ACTION_REGEX.test(String(params.value || ''))) {
      return 'Submitting text that may trigger a sensitive action.';
    }
  }
  if (action === 'close_tab') {
    return 'Closing an open browser tab.';
  }
  return null;
}

async function waitForUserApproval(info: PendingBrowserApproval): Promise<boolean> {
  if (activeTask) {
    activeTask.status = 'awaiting_approval';
  }
  broadcastDashboard();

  return await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      pendingApprovals.delete(info.id);
      resolve(false);
    }, 90000);
    pendingApprovals.set(info.id, { info, resolve, timer });
    broadcastDashboard();
  });
}



export async function runAutonomousBrowserTask(
  goal: string,
  options: { maxSteps?: number; source?: BrowserActionLogEntry['source'] } = {}
): Promise<BrowserTaskRun> {
  const cleanGoal = String(goal || '').trim();
  if (!cleanGoal) throw new Error('Please provide a task for Vixora to perform in your Chrome browser.');
  if (!extensionSocket || extensionSocket.readyState !== WebSocket.OPEN) {
    throw new Error(
      'Your Chrome browser is not connected yet. Go to /browser, install the Vixora Chrome Companion extension, and pair it first.'
    );
  }
  if (activeTask && (activeTask.status === 'running' || activeTask.status === 'awaiting_approval')) {
    throw new Error('Another browser task is already running. Stop it or wait for it to finish.');
  }

  const maxSteps = Math.max(1, Math.min(12, Number(options.maxSteps) || 8));
  const source = options.source || 'task';
  stopTaskRequested = false;

  activeTask = {
    id: `btask_${Date.now().toString(36)}`,
    goal: cleanGoal,
    status: 'running',
    steps: [],
    startedAt: new Date().toISOString()
  };
  broadcastDashboard();

  const historySummary: string[] = [];

  try {
    for (let step = 1; step <= maxSteps; step++) {
      if (stopTaskRequested) {
        activeTask.status = 'stopped';
        activeTask.finalMessage = 'Stopped by user.';
        break;
      }

      let tabs: BrowserTabInfo[] = [];
      let snapshot: any = null;
      try {
        const snapRes = await sendBrowserCommand('get_page_snapshot', { maxElements: 60, maxTextLen: 2600 }, 15000, source);
        snapshot = snapRes?.snapshot || null;
        tabs = Array.isArray(snapRes?.tabs) ? snapRes.tabs : [];
      } catch (snapErr: any) {
        const listRes = await sendBrowserCommand('list_tabs', {}, 10000, source).catch(() => ({ tabs: [] }));
        tabs = Array.isArray(listRes?.tabs) ? listRes.tabs : [];
        snapshot = { title: 'Internal/Unreadable tab', url: '', textExcerpt: snapErr?.message || '', elements: [] };
      }

      const planPrompt = `User goal: ${cleanGoal}
Step ${step} of ${maxSteps}.

OPEN CHROME TABS:
${tabs.map((t) => `- [tabId=${t.id}]${t.active ? ' (ACTIVE)' : ''} ${t.title} — ${t.url}`).join('\n') || '(none)'}

ACTIVE PAGE SNAPSHOT:
Title: ${snapshot?.title || 'Unknown'}
URL: ${snapshot?.url || 'Unknown'}
Scroll: ${snapshot?.scrollY ?? 0} / ${snapshot?.scrollHeight ?? 0}
Visible text excerpt:
${String(snapshot?.textExcerpt || '').slice(0, 2200)}

INTERACTIVE ELEMENTS (use "idx" or "selector"):
${(snapshot?.elements || [])
  .slice(0, 55)
  .map((e: any) => `[idx=${e.idx}] <${e.tag}${e.type ? ` type=${e.type}` : ''}>${e.sensitive ? ' [SENSITIVE-DO-NOT-TYPE]' : ''} text="${e.text || ''}"${e.value ? ` val="${e.value}"` : ''}${e.href ? ` href="${e.href}"` : ''}`)
  .join('\n') || '(none)'}

ACTIONS ALREADY TAKEN:
${historySummary.join('\n') || '(none yet)'}

Decide the SINGLE best next action to accomplish the user goal.
- If the goal is already completed or you have the requested answer from the page, return action="done" with a clear, helpful message in "finalMessage".
- If you need the user to sign in, solve a CAPTCHA, enter a password/OTP, or clarify something, return action="ask_user" with "finalMessage".
- Only use http:// or https:// URLs for "navigate" or "open_tab".
- Never try to type into [SENSITIVE-DO-NOT-TYPE] fields.`;

      const routed = await generateRoutedTextOrJson({
        prompt: planPrompt,
        systemInstruction:
          'You are Vixora Chrome Browser Agent. You plan safe, minimal, precise steps to operate the user’s real signed-in Chrome browser. Output strictly valid JSON matching the schema.',
        thinkingLevel: 'low',
        expectJson: true,
        jsonSchema: {
          type: 'object',
          properties: {
            thought: { type: 'string' },
            action: {
              type: 'string',
              enum: [
                'navigate',
                'open_tab',
                'switch_tab',
                'close_tab',
                'click',
                'type',
                'select',
                'scroll',
                'press_key',
                'extract_text',
                'done',
                'ask_user'
              ]
            },
            url: { type: 'string' },
            tabId: { type: 'integer' },
            idx: { type: 'integer' },
            selector: { type: 'string' },
            value: { type: 'string' },
            pressEnter: { type: 'boolean' },
            direction: { type: 'string', enum: ['up', 'down', 'top', 'bottom'] },
            key: { type: 'string' },
            finalMessage: { type: 'string' }
          },
          required: ['thought', 'action']
        }
      });

      const rawText = routed.text.trim();
      let plan: any;
      try {
        plan = JSON.parse(rawText);
      } catch {
        throw new Error('Browser planner returned an invalid action response.');
      }

      if (plan.action === 'done' || plan.action === 'ask_user') {
        const msg = plan.finalMessage || plan.thought || 'Finished browser task.';
        activeTask.steps.push({
          step,
          action: plan.action,
          thought: plan.thought,
          detail: msg,
          status: 'ok',
          timestamp: new Date().toISOString()
        });
        activeTask.status = 'completed';
        activeTask.finalMessage = msg;
        activeTask.finishedAt = new Date().toISOString();
        appendLog({ action: plan.action, detail: msg.slice(0, 140), status: 'ok', source });
        break;
      }

      const cmdParams: Record<string, any> = {};
      if (typeof plan.url === 'string' && plan.url) cmdParams.url = plan.url;
      if (typeof plan.tabId === 'number') cmdParams.tabId = plan.tabId;
      if (typeof plan.idx === 'number') cmdParams.idx = plan.idx;
      if (typeof plan.selector === 'string' && plan.selector) cmdParams.selector = plan.selector;
      if (typeof plan.value === 'string') cmdParams.value = plan.value;
      if (typeof plan.pressEnter === 'boolean') cmdParams.pressEnter = plan.pressEnter;
      if (typeof plan.direction === 'string') cmdParams.direction = plan.direction;
      if (typeof plan.key === 'string') cmdParams.key = plan.key;

      const reason = checkActionNeedsApproval(plan.action, cmdParams, snapshot?.elements || []);
      if (reason) {
        const stepIdx = activeTask.steps.length;
        const summary = `${plan.action}${cmdParams.url ? ` → ${cmdParams.url}` : ''}${typeof cmdParams.idx === 'number' ? ` element #${cmdParams.idx}` : ''}${cmdParams.value ? ` "${cmdParams.value.slice(0, 40)}"` : ''}`;
        activeTask.steps.push({
          step,
          action: plan.action,
          thought: plan.thought,
          detail: `Awaiting approval: ${summary}`,
          status: 'pending',
          timestamp: new Date().toISOString()
        });
        appendLog({ action: plan.action, detail: `Paused for approval: ${summary}`, status: 'pending', source });

        const approved = await waitForUserApproval({
          id: `bappr_${Date.now().toString(36)}`,
          action: plan.action,
          reason,
          summary,
          targetUrl: snapshot?.url || cmdParams.url,
          params: cmdParams,
          createdAt: new Date().toISOString()
        });

        activeTask.status = 'running';
        if (!approved) {
          activeTask.steps[stepIdx].status = 'rejected';
          activeTask.steps[stepIdx].detail = `Rejected: ${summary}`;
          historySummary.push(`Step ${step}: User rejected ${summary}`);
          activeTask.status = 'stopped';
          activeTask.finalMessage = `Stopped because you rejected: ${summary}`;
          activeTask.finishedAt = new Date().toISOString();
          appendLog({ action: plan.action, detail: `Rejected by user: ${summary}`, status: 'blocked', source });
          break;
        }
        activeTask.steps[stepIdx].status = 'ok';
        activeTask.steps[stepIdx].detail = `Approved & executing: ${summary}`;
      }

      const execRes = await sendBrowserCommand(plan.action, cmdParams, 15000, source);
      const detail =
        plan.action === 'extract_text'
          ? `Extracted ${String(execRes?.text || '').length} chars`
          : JSON.stringify(execRes || {}).slice(0, 180);

      activeTask.steps.push({
        step,
        action: plan.action,
        thought: plan.thought,
        detail,
        status: 'ok',
        timestamp: new Date().toISOString()
      });
      historySummary.push(`Step ${step}: ${plan.action}(${JSON.stringify(cmdParams)}) -> ${detail}`);
      broadcastDashboard();
    }

    if (activeTask.status === 'running') {
      activeTask.status = 'completed';
      activeTask.finalMessage = `Completed ${activeTask.steps.length} browser step(s).`;
      activeTask.finishedAt = new Date().toISOString();
    }
    return activeTask;
  } catch (err: any) {
    if (activeTask) {
      activeTask.status = 'error';
      activeTask.finalMessage = err?.message || 'Browser task encountered an error.';
      activeTask.finishedAt = new Date().toISOString();
    }
    appendLog({ action: 'task_error', detail: err?.message || 'Task error', status: 'error', source });
    throw err;
  } finally {
    stopTaskRequested = false;
    broadcastDashboard();
  }
}
