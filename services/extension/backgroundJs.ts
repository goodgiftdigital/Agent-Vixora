import { AGENT_SYSTEM_PROMPT } from './systemPrompt';

export function buildBackgroundJs(defaultServerOrigin: string, defaultConnectKey = ''): string {
  const safeOrigin = defaultServerOrigin.replace(/\/+$/, '');
  return `const DEFAULT_SERVER_URL = ${JSON.stringify(safeOrigin)};
const DEFAULT_CONNECT_KEY = ${JSON.stringify(defaultConnectKey || '')};
const KEEPALIVE_ALARM = 'vixora_browser_keepalive';
const SCHED_ALARM_PREFIX = 'vx_sched_';
const SCHED_STORAGE_KEY = 'vxScheduledTasks';
const CHAT_STORAGE_KEY = 'vxChatMessages';
const SYSTEM_PROMPT = ${JSON.stringify(AGENT_SYSTEM_PROMPT)};

const DEFAULT_SETTINGS = {
  geminiApiKey: '',
  geminiModel: 'gemini-3.5-flash-lite',
  maxSteps: 40,
  includeScreenshots: true,
  cursorEnabled: true,
  confirmSensitive: true,
  confirmEveryAction: false,
  useAgentTabGroup: true,
  useTrustedDebugger: false,
  customInstructions: '',
  vixoraServerUrl: DEFAULT_SERVER_URL,
  vixoraPairingToken: '',
  vixoraEnabled: true,
  vixoraAutoReconnect: true
};

// Runtime agent state
let agentState = {
  status: 'idle', // idle | running | paused | awaiting_confirmation | awaiting_user | done | stopped | error
  goal: '',
  step: 0,
  maxSteps: 40,
  currentLabel: '',
  lastThought: '',
  finalSummary: '',
  error: '',
  agentTabId: null,
  agentGroupId: null,
  pendingPrompt: null, // { id, kind: 'confirm' | 'ask_user' | 'login' | 'file', title, message, actionLabel, decision }
  steps: [], // live step cards for the current task
  startedAt: null,
  finishedAt: null,
  engineUsed: '', // 'gemini_direct' | 'vixora_server'
  attachedFile: null, // { name, mimeType, base64, size }
  chatMessages: [], // unified Q&A + task/schedule notifications
  lastSpeakEvent: null // { id, text }
};

let stopRequested = false;
let pauseRequested = false;
let pendingResolver = null;
let debuggerAttachedTabId = null;
let activeScheduledTaskId = null;
let scheduledTasks = [];

// Vixora WebSocket Relay state (persistent keepalive + never-drop auto-reconnect)
let ws = null;
let reconnectTimer = null;
let heartbeatTimer = null;
let reconnectAttempts = 0;
let tokenReExchangeTried = false;
let isConnecting = false;
let relayStatus = {
  connected: false,
  reconnecting: false,
  reconnectAttempts: 0,
  autoReconnect: true,
  hasConnectKey: Boolean(DEFAULT_CONNECT_KEY),
  serverUrl: DEFAULT_SERVER_URL,
  lastError: '',
  lastConnectedAt: null,
  lastAction: ''
};

// Helper utilities
function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function isAllowedWebUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeServerOrigin(raw) {
  const trimmed = String(raw || DEFAULT_SERVER_URL).trim().replace(/\\/+$/, '');
  if (!/^https?:\\/\\//i.test(trimmed)) {
    throw new Error('Server URL must start with http:// or https://');
  }
  return trimmed;
}

function toWsUrl(serverOrigin, token) {
  const wsProto = serverOrigin.toLowerCase().startsWith('https://') ? 'wss://' : 'ws://';
  const hostPart = serverOrigin.replace(/^https?:\\/\\//i, '');
  return wsProto + hostPart + '/ws/browser?role=extension&token=' + encodeURIComponent(token);
}

async function getSettings() {
  const data = await chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS));
  return { ...DEFAULT_SETTINGS, ...data };
}

async function appendActionLog(entry) {
  try {
    const data = await chrome.storage.local.get(['vxActionLog']);
    const list = Array.isArray(data.vxActionLog) ? data.vxActionLog : [];
    list.push({
      id: 'log_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      ...entry
    });
    const trimmed = list.slice(-500);
    await chrome.storage.local.set({ vxActionLog: trimmed });
  } catch {}
}

function getPublicAgentState() {
  return {
    ...agentState,
    attachedFile: agentState.attachedFile
      ? { name: agentState.attachedFile.name, mimeType: agentState.attachedFile.mimeType, size: agentState.attachedFile.size }
      : null,
    scheduledTasks: scheduledTasks.slice(0, 60),
    relay: relayStatus
  };
}

function pushChatMessage(role, text, kind, meta) {
  const entry = {
    id: 'msg_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
    role: role || 'assistant', // 'user' | 'assistant' | 'system'
    kind: kind || 'chat', // 'chat' | 'task' | 'schedule' | 'error'
    text: String(text || '').trim(),
    meta: meta || null,
    timestamp: new Date().toISOString()
  };
  agentState.chatMessages.push(entry);
  if (agentState.chatMessages.length > 80) {
    agentState.chatMessages = agentState.chatMessages.slice(-80);
  }
  chrome.storage.local.set({ [CHAT_STORAGE_KEY]: agentState.chatMessages }).catch(() => {});
  broadcastState();
  return entry;
}

function emitSpeak(text) {
  const clean = String(text || '')
    .replace(/\`\`\`[\\s\\S]*?\`\`\`/g, '')
    .replace(/https?:\\/\\/\\S+/g, 'link')
    .replace(/[*_#\`>]/g, '')
    .trim()
    .slice(0, 360);
  if (!clean) return;
  agentState.lastSpeakEvent = {
    id: 'spk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
    text: clean
  };
  try {
    chrome.runtime.sendMessage({ type: 'AGENT_SPEAK', event: agentState.lastSpeakEvent }).catch(() => {});
  } catch {}
}

function notifyUser(title, message) {
  try {
    if (chrome.notifications && chrome.notifications.create) {
      chrome.notifications.create('vx_ntf_' + Date.now(), {
        type: 'basic',
        iconUrl: 'icons/icon128.png',
        title: String(title || 'Vixora Agent'),
        message: String(message || '').slice(0, 220)
      });
    }
  } catch {}
}

async function loadChatAndSchedules() {
  try {
    const d = await chrome.storage.local.get([CHAT_STORAGE_KEY, SCHED_STORAGE_KEY]);
    if (Array.isArray(d[CHAT_STORAGE_KEY])) {
      agentState.chatMessages = d[CHAT_STORAGE_KEY].slice(-80);
    }
    if (Array.isArray(d[SCHED_STORAGE_KEY])) {
      scheduledTasks = d[SCHED_STORAGE_KEY].slice(0, 60);
    }
  } catch {}
}

async function persistScheduledTasks() {
  try {
    await chrome.storage.local.set({ [SCHED_STORAGE_KEY]: scheduledTasks.slice(0, 60) });
  } catch {}
  try {
    safeSend({ type: 'scheduled_tasks_sync', tasks: scheduledTasks.slice(0, 30) });
  } catch {}
  broadcastState();
}

function computeNextRepeatTime(fromMs, repeat) {
  if (repeat === 'hourly') return fromMs + 60 * 60 * 1000;
  if (repeat === 'daily') return fromMs + 24 * 60 * 60 * 1000;
  return null;
}

async function syncScheduledAlarms() {
  const now = Date.now();
  let changed = false;
  for (const task of scheduledTasks) {
    const alarmName = SCHED_ALARM_PREFIX + task.id;
    if (task.status === 'scheduled' && !task.paused) {
      const dueMs = Date.parse(task.scheduledFor);
      if (!Number.isFinite(dueMs)) continue;
      if (dueMs <= now - 5000) {
        // Trigger overdue task right away if idle
        if (!['running', 'awaiting_confirmation', 'awaiting_user'].includes(agentState.status)) {
          executeScheduledTask(task.id).catch(() => {});
        } else {
          chrome.alarms.create(alarmName, { when: now + 30000 });
        }
      } else {
        chrome.alarms.create(alarmName, { when: Math.max(now + 1000, dueMs) });
      }
    } else if (task.status === 'running' && activeScheduledTaskId !== task.id) {
      // Recover task stuck running across browser restart
      task.status = task.repeat && task.repeat !== 'once' ? 'scheduled' : 'failed';
      task.lastSummary = 'Interrupted when Chrome restarted.';
      changed = true;
      chrome.alarms.clear(alarmName).catch(() => {});
    } else {
      chrome.alarms.clear(alarmName).catch(() => {});
    }
  }
  if (changed) await persistScheduledTasks();
}

async function createScheduledTask(input) {
  const goal = String(input?.goal || '').trim();
  if (!goal) throw new Error('Task instruction is required.');
  const repeatRaw = String(input?.repeat || 'once').toLowerCase();
  const repeat = repeatRaw === 'daily' ? 'daily' : repeatRaw === 'hourly' ? 'hourly' : 'once';

  let dueMs = input?.scheduledForIso ? Date.parse(input.scheduledForIso) : NaN;
  if (!Number.isFinite(dueMs) && typeof input?.delayMinutes === 'number' && input.delayMinutes > 0) {
    dueMs = Date.now() + Math.round(input.delayMinutes * 60000);
  }
  if (!Number.isFinite(dueMs) || dueMs <= Date.now() + 2000) {
    dueMs = Date.now() + 60000;
  }

  const task = {
    id: 'sc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
    goal,
    scheduledFor: new Date(dueMs).toISOString(),
    repeat,
    paused: false,
    status: 'scheduled', // scheduled | running | completed | failed | paused
    createdAt: new Date().toISOString(),
    lastRunAt: null,
    lastSummary: ''
  };
  scheduledTasks.unshift(task);
  if (scheduledTasks.length > 60) scheduledTasks = scheduledTasks.slice(0, 60);
  await chrome.alarms.create(SCHED_ALARM_PREFIX + task.id, { when: Math.max(Date.now() + 1000, dueMs) });
  await persistScheduledTasks();
  return task;
}

async function finishScheduledTask(taskId, ok, summary) {
  const task = scheduledTasks.find((t) => t.id === taskId);
  if (!task) return;
  task.lastRunAt = new Date().toISOString();
  task.lastSummary = String(summary || (ok ? 'Completed.' : 'Failed.')).slice(0, 400);
  if (activeScheduledTaskId === taskId) activeScheduledTaskId = null;

  if (task.repeat === 'hourly' || task.repeat === 'daily') {
    const baseMs = Math.max(Date.now(), Date.parse(task.scheduledFor) || Date.now());
    const nextMs = computeNextRepeatTime(baseMs, task.repeat);
    task.scheduledFor = new Date(nextMs).toISOString();
    task.status = task.paused ? 'paused' : 'scheduled';
    if (!task.paused) {
      chrome.alarms.create(SCHED_ALARM_PREFIX + task.id, { when: nextMs });
    }
  } else {
    task.status = ok ? 'completed' : 'failed';
    chrome.alarms.clear(SCHED_ALARM_PREFIX + task.id).catch(() => {});
  }
  await persistScheduledTasks();
  notifyUser(
    ok ? 'Scheduled Task Complete' : 'Scheduled Task Notice',
    task.goal.slice(0, 70) + ' — ' + task.lastSummary.slice(0, 110)
  );
}

async function executeScheduledTask(taskId) {
  const task = scheduledTasks.find((t) => t.id === taskId);
  if (!task || task.paused) return;
  if (['running', 'awaiting_confirmation', 'awaiting_user'].includes(agentState.status)) {
    // Retry in 30s if another task is actively running
    chrome.alarms.create(SCHED_ALARM_PREFIX + task.id, { when: Date.now() + 30000 });
    return;
  }
  activeScheduledTaskId = task.id;
  task.status = 'running';
  task.lastRunAt = new Date().toISOString();
  await persistScheduledTasks();
  notifyUser('Running Scheduled Task', task.goal.slice(0, 120));
  pushChatMessage('system', 'Running scheduled task: ' + task.goal, 'schedule', { taskId: task.id });
  await runAgentTask(task.goal, { scheduledTaskId: task.id });
}

function broadcastState() {
  try {
    chrome.runtime.sendMessage({ type: 'AGENT_STATE', state: getPublicAgentState() }).catch(() => {});
  } catch {}
}

function pushStep(stepObj) {
  agentState.steps.push({
    id: 'st_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
    timestamp: new Date().toISOString(),
    ...stepObj
  });
  if (agentState.steps.length > 120) {
    agentState.steps = agentState.steps.slice(-120);
  }
  broadcastState();
}

function updateBadge(mode, text) {
  if (mode === 'running') {
    chrome.action.setBadgeText({ text: text || 'AI' });
    chrome.action.setBadgeBackgroundColor({ color: '#F97316' });
  } else if (mode === 'paused') {
    chrome.action.setBadgeText({ text: '!' });
    chrome.action.setBadgeBackgroundColor({ color: '#F59E0B' });
  } else if (mode === 'connected') {
    chrome.action.setBadgeText({ text: 'ON' });
    chrome.action.setBadgeBackgroundColor({ color: '#10B981' });
  } else {
    chrome.action.setBadgeText({ text: '' });
    chrome.action.setBadgeBackgroundColor({ color: '#64748B' });
  }
}

// Enable opening side panel directly when clicking toolbar icon
if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
}

// Tab Group & Injection Management
async function ensureAgentTab(settings, startUrl) {
  const useGroup = settings.useAgentTabGroup !== false;
  let tab = null;

  if (typeof agentState.agentTabId === 'number') {
    try {
      const existing = await chrome.tabs.get(agentState.agentTabId);
      if (existing && existing.id) {
        tab = existing;
      }
    } catch {
      agentState.agentTabId = null;
    }
  }

  if (!tab) {
    const createUrl = startUrl && isAllowedWebUrl(startUrl) ? startUrl : 'https://www.google.com';
    tab = await chrome.tabs.create({ url: createUrl, active: true });
    agentState.agentTabId = tab.id;
  } else if (startUrl && isAllowedWebUrl(startUrl) && tab.url !== startUrl) {
    await chrome.tabs.update(tab.id, { url: startUrl, active: true });
  } else {
    await chrome.tabs.update(tab.id, { active: true });
  }

  if (useGroup && chrome.tabs.group && chrome.tabGroups) {
    try {
      let groupId = agentState.agentGroupId;
      let groupExists = false;
      if (typeof groupId === 'number') {
        try {
          await chrome.tabGroups.get(groupId);
          groupExists = true;
        } catch {
          groupExists = false;
        }
      }
      if (groupExists) {
        await chrome.tabs.group({ tabIds: [tab.id], groupId });
      } else {
        groupId = await chrome.tabs.group({ tabIds: [tab.id] });
        agentState.agentGroupId = groupId;
      }
      await chrome.tabGroups.update(groupId, { title: 'AI Agent', color: 'orange', collapsed: false });
    } catch {}
  }

  await waitForTabReady(tab.id, 12000);
  return await chrome.tabs.get(tab.id);
}

async function addTabToAgentGroup(tabId, settings) {
  if (settings.useAgentTabGroup === false || !chrome.tabs.group || !chrome.tabGroups) return;
  try {
    let groupId = agentState.agentGroupId;
    let exists = false;
    if (typeof groupId === 'number') {
      try {
        await chrome.tabGroups.get(groupId);
        exists = true;
      } catch {}
    }
    if (exists) {
      await chrome.tabs.group({ tabIds: [tabId], groupId });
    } else {
      groupId = await chrome.tabs.group({ tabIds: [tabId] });
      agentState.agentGroupId = groupId;
    }
    await chrome.tabGroups.update(groupId, { title: 'AI Agent', color: 'orange', collapsed: false });
  } catch {}
}

async function waitForTabReady(tabId, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (stopRequested) break;
    try {
      const tab = await chrome.tabs.get(tabId);
      if (tab && tab.status === 'complete') return tab;
    } catch {
      throw new Error('Agent tab was closed.');
    }
    await sleep(300);
  }
  return await chrome.tabs.get(tabId);
}

async function ensureInjected(tabId) {
  const tab = await chrome.tabs.get(tabId);
  if (!tab || !isAllowedWebUrl(tab.url || '')) {
    return false;
  }
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: 'VX_PING' }, { frameId: 0 });
    if (ping && ping.ok) return true;
  } catch {}

  try {
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      files: ['cursor.js', 'content.js']
    });
    await sleep(120);
    return true;
  } catch (err) {
    throw new Error('Cannot access this page: ' + (err?.message || tab.url));
  }
}

async function sendToContent(tabId, message, timeoutMs = 18000) {
  const ok = await ensureInjected(tabId);
  if (!ok) {
    throw new Error('This page cannot be automated (Chrome internal page). Navigate to an http(s) site first.');
  }
  return await Promise.race([
    chrome.tabs.sendMessage(tabId, message, { frameId: 0 }),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Page response timed out.')), timeoutMs))
  ]);
}

async function listSafeTabs() {
  const tabs = await chrome.tabs.query({});
  return tabs.map((t) => ({
    id: t.id,
    windowId: t.windowId,
    groupId: t.groupId,
    inAgentGroup: typeof agentState.agentGroupId === 'number' && t.groupId === agentState.agentGroupId,
    title: t.title || 'Untitled',
    url: t.url || '',
    active: Boolean(t.active),
    pinned: Boolean(t.pinned),
    status: t.status || 'complete',
    automatable: isAllowedWebUrl(t.url || '')
  }));
}

// Optional Chrome Debugger (CDP) trusted input
async function hasDebuggerPermission() {
  try {
    return await chrome.permissions.contains({ permissions: ['debugger'] });
  } catch {
    return false;
  }
}

async function attachDebugger(tabId) {
  if (debuggerAttachedTabId === tabId) return true;
  const allowed = await hasDebuggerPermission();
  if (!allowed) return false;
  if (debuggerAttachedTabId !== null) {
    await detachDebugger();
  }
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    debuggerAttachedTabId = tabId;
    return true;
  } catch {
    return false;
  }
}

async function detachDebugger() {
  if (debuggerAttachedTabId === null) return;
  const tid = debuggerAttachedTabId;
  debuggerAttachedTabId = null;
  try {
    await chrome.debugger.detach({ tabId: tid });
  } catch {}
}

chrome.debugger?.onDetach?.addListener((source) => {
  if (source?.tabId === debuggerAttachedTabId) {
    debuggerAttachedTabId = null;
  }
});

async function cdpClick(tabId, x, y) {
  const attached = await attachDebugger(tabId);
  if (!attached) return false;
  try {
    await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
      type: 'mouseMoved', x: Math.round(x), y: Math.round(y), button: 'none'
    });
    await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
      type: 'mousePressed', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1
    });
    await sleep(45);
    await chrome.debugger.sendCommand({ tabId }, 'Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1
    });
    return true;
  } catch {
    return false;
  }
}

// Snapshot formatting for Gemini
function formatSnapshotForPrompt(snapshot, tabs) {
  if (!snapshot) return 'No DOM snapshot available (page may be loading or restricted).';
  const lines = [];
  lines.push(\`URL: \${snapshot.url}\`);
  lines.push(\`TITLE: \${snapshot.title}\`);
  lines.push(\`SCROLL: y=\${snapshot.scrollY} / \${snapshot.scrollHeight} (viewport \${snapshot.viewportWidth}x\${snapshot.viewportHeight})\`);

  if (snapshot.warnings) {
    const w = [];
    if (snapshot.warnings.isLogin) w.push('LOGIN_SCREEN_DETECTED');
    if (snapshot.warnings.isCaptcha) w.push('CAPTCHA_DETECTED');
    if (snapshot.warnings.activeModal) w.push('MODAL_DIALOG_OPEN');
    if (snapshot.warnings.cookieBannerHint) w.push('COOKIE_BANNER_DETECTED');
    if (w.length) lines.push(\`WARNINGS: \${w.join(', ')}\`);
  }

  if (Array.isArray(tabs) && tabs.length) {
    const tabStr = tabs
      .slice(0, 12)
      .map((t) => \`  tab \${t.id}\${t.inAgentGroup ? ' [AI Group]' : ''}\${t.active ? ' *active*' : ''}: \${(t.title || '').slice(0, 50)} — \${(t.url || '').slice(0, 80)}\`)
      .join('\\n');
    lines.push('OPEN TABS:\\n' + tabStr);
  }

  if (Array.isArray(snapshot.tables) && snapshot.tables.length) {
    lines.push('TABLES:\\n' + snapshot.tables.map((t, i) => \`[Table \${i + 1}]\\n\${t}\`).join('\\n'));
  }

  const elems = Array.isArray(snapshot.elements) ? snapshot.elements : [];
  lines.push(\`INTERACTIVE ELEMENTS (\${elems.length}):\`);
  for (const el of elems) {
    const parts = [\`[\${el.id}] \${el.role || el.tag}\`];
    if (el.type) parts.push(\`type=\${el.type}\`);
    if (el.label) parts.push(\`"\${el.label.replace(/\\n/g, ' ').slice(0, 90)}"\`);
    if (el.placeholder && el.placeholder !== el.label) parts.push(\`placeholder="\${el.placeholder.slice(0, 60)}"\`);
    if (el.value) parts.push(\`value="\${el.value.slice(0, 60)}"\`);
    if (Array.isArray(el.options) && el.options.length) parts.push(\`options=[\${el.options.slice(0, 8).join(' | ')}]\`);
    if (el.checked !== undefined) parts.push(\`checked=\${el.checked}\`);
    if (el.expanded !== undefined) parts.push(\`expanded=\${el.expanded}\`);
    if (el.disabled) parts.push('DISABLED');
    if (el.sensitive) parts.push('SENSITIVE_BLOCKED');
    if (el.frameHint) parts.push(\`frame=\${el.frameHint}\`);
    if (el.href && !el.href.startsWith('javascript:')) parts.push(\`href=\${el.href.slice(0, 80)}\`);
    if (el.bbox) parts.push(\`bbox=\${el.bbox.x},\${el.bbox.y},\${el.bbox.width}x\${el.bbox.height}\`);
    lines.push('  ' + parts.join(' '));
  }

  if (snapshot.textExcerpt) {
    lines.push('\\nVISIBLE PAGE TEXT SUMMARY:\\n' + snapshot.textExcerpt.slice(0, 2600));
  }

  return lines.join('\\n');
}

function parseJsonDecision(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^\`\`\`json\\s*/i, '')
    .replace(/^\`\`\`\\s*/i, '')
    .replace(/\\s*\`\`\`$/i, '')
    .trim();

  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error('Model did not return valid JSON action.');
  }
}

const geminiModelCooldowns = {};

function markExtModelCooldown(model, status, errBody) {
  const txt = String(errBody || '');
  if (status === 404 || /no longer available|not found/i.test(txt)) {
    geminiModelCooldowns[model] = Date.now() + 60 * 60_000;
  } else if (status === 429) {
    const isDaily = /per\s*day|daily|18h|24h|retry in \d+h/i.test(txt);
    geminiModelCooldowns[model] = Date.now() + (isDaily ? 30 * 60_000 : 60_000);
  } else if (status >= 500) {
    geminiModelCooldowns[model] = Date.now() + 20_000;
  }
}

async function callGeminiDirect(settings, promptText, screenshotDataUrl) {
  const apiKey = String(settings.geminiApiKey || '').trim();
  if (!apiKey) {
    throw new Error('No Gemini API key configured. Add one in Options or pair with Vixora.');
  }
  const preferredModel = String(settings.geminiModel || 'gemini-3.5-flash-lite').trim();
  const baseCandidates = Array.from(new Set([
    preferredModel,
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-4-hydrogen',
    'gemini-helium'
  ]));
  const now = Date.now();
  const healthy = baseCandidates.filter((m) => (geminiModelCooldowns[m] || 0) <= now);
  const cooling = baseCandidates.filter((m) => (geminiModelCooldowns[m] || 0) > now);
  const candidates = [...healthy, ...cooling];

  const parts = [{ text: promptText }];
  if (screenshotDataUrl && screenshotDataUrl.startsWith('data:image/')) {
    const m = screenshotDataUrl.match(/^data:(image\\/[a-zA-Z+]+);base64,(.+)$/);
    if (m) {
      parts.push({
        inlineData: {
          mimeType: m[1],
          data: m[2]
        }
      });
    }
  }

  const sysText = settings.customInstructions?.trim()
    ? SYSTEM_PROMPT + '\\n\\n## USER CUSTOM INSTRUCTIONS\\n' + settings.customInstructions.trim()
    : SYSTEM_PROMPT;

  let lastErr = null;
  for (const model of candidates) {
    const endpoint = \`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent\`;
    const genConfig = {
      responseMimeType: 'application/json'
    };
    // Only pass temperature to 2.5 models; newer Gemini 4 / Helium / Lite models manage sampling internally
    if (/^gemini-2\\.5/i.test(model)) {
      genConfig.temperature = 0.2;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysText }] },
        contents: [{ role: 'user', parts }],
        generationConfig: genConfig
      })
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      lastErr = new Error(\`Gemini (\${model}) HTTP \${res.status}: \${errBody.slice(0, 220)}\`);
      if (res.status === 401 || res.status === 403) {
        throw new Error('Gemini API key was rejected (HTTP ' + res.status + '). Check your key in Options.');
      }
      markExtModelCooldown(model, res.status, errBody);
      continue;
    }

    const data = await res.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!rawText.trim()) {
      lastErr = new Error(\`Gemini (\${model}) returned an empty response.\`);
      continue;
    }
    delete geminiModelCooldowns[model];
    return { decision: parseJsonDecision(rawText), model };
  }
  throw lastErr || new Error('All Gemini models failed.');
}

async function callVixoraServerPlan(settings, promptText, screenshotDataUrl) {
  const origin = normalizeServerOrigin(settings.vixoraServerUrl);
  const token = String(settings.vixoraPairingToken || '').trim();
  if (!token) {
    throw new Error('No Gemini API key and not paired with Vixora. Open Options to add your Gemini API key or pair with Vixora.');
  }
  const res = await fetch(origin + '/api/browser-agent/extension/plan', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + token
    },
    body: JSON.stringify({
      promptText,
      screenshotDataUrl: screenshotDataUrl || null,
      customInstructions: settings.customInstructions || ''
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.decision) {
    throw new Error(data?.error || \`Vixora server planner failed (HTTP \${res.status}).\`);
  }
  return { decision: data.decision, model: data.model || 'vixora-router' };
}

async function planNextAction(settings, promptText, screenshotDataUrl) {
  const hasDirectKey = Boolean(settings.geminiApiKey && String(settings.geminiApiKey).trim());
  const hasRelayToken = Boolean(settings.vixoraPairingToken && String(settings.vixoraPairingToken).trim());
  let directErr = null;

  if (hasDirectKey) {
    try {
      agentState.engineUsed = 'gemini_direct';
      return await callGeminiDirect(settings, promptText, screenshotDataUrl);
    } catch (err) {
      directErr = err;
      if (!hasRelayToken) throw err;
    }
  }
  if (hasRelayToken) {
    agentState.engineUsed = 'vixora_server';
    try {
      return await callVixoraServerPlan(settings, promptText, screenshotDataUrl);
    } catch (relayErr) {
      throw directErr || relayErr;
    }
  }
  throw new Error('Please add your Gemini API key in Extension Options (or pair with your Vixora server) before starting a task.');
}

// Safety & Confirmation Checks
const SENSITIVE_ACTION_LABEL_RE =
  /\\b(send\\s+email|send\\s+message|send\\s+now|^send$|reply\\s+all|publish|post\\s+now|tweet|checkout|pay\\s+now|purchase|buy\\s+now|place\\s+order|confirm\\s+order|complete\\s+purchase|delete|remove\\s+account|deactivate|close\\s+account|transfer\\s+money|wire\\s+transfer|unsubscribe|revoke|submit\\s+payment)\\b/i;

function getSensitiveReason(decision, snapshot, settings) {
  if (decision.requires_confirmation === true) {
    return decision.reason || 'This action modifies important data or sends/submits something externally.';
  }
  if (settings.confirmEveryAction && !['wait', 'scroll', 'extract', 'done', 'ask_user'].includes(decision.action)) {
    return 'Confirmation mode is set to confirm every action.';
  }
  if (!settings.confirmSensitive) return null;

  const elems = Array.isArray(snapshot?.elements) ? snapshot.elements : [];
  const target = elems.find((e) => e.id === Number(decision.target_id));
  const combinedLabel = String(target?.label || decision.label || '').trim();

  if (decision.action === 'click') {
    if (target?.sensitive) return 'Clicking a sensitive credential or payment element.';
    if (SENSITIVE_ACTION_LABEL_RE.test(combinedLabel)) {
      return \`About to click "\${combinedLabel.slice(0, 60)}". Please confirm this sensitive action.\`;
    }
  }
  if (decision.action === 'type') {
    if (target?.sensitive) {
      return 'BLOCKED_SENSITIVE_FIELD';
    }
    if (decision.press_enter && SENSITIVE_ACTION_LABEL_RE.test(String(decision.text || ''))) {
      return 'Submitting text that may trigger a sensitive action.';
    }
  }
  if (decision.action === 'press_key') {
    const k = String(decision.key || '').toLowerCase();
    if ((k === 'control+enter' || k === 'meta+enter' || k === 'cmd+enter') && /gmail|mail\\.google\\.com/i.test(snapshot?.url || '')) {
      return 'About to press Ctrl+Enter in Gmail, which sends the email.';
    }
  }
  if (decision.action === 'close_tab') {
    const tid = Number(decision.tab_id);
    if (tid && tid !== agentState.agentTabId) {
      return 'About to close a browser tab.';
    }
  }
  return null;
}

async function waitForUserDecision(promptObj) {
  agentState.pendingPrompt = {
    id: 'pr_' + Date.now().toString(36),
    ...promptObj
  };
  agentState.status = promptObj.kind === 'confirm' ? 'awaiting_confirmation' : 'awaiting_user';
  updateBadge('paused', '!');
  broadcastState();

  return await new Promise((resolve) => {
    pendingResolver = resolve;
  });
}

async function waitWhilePaused() {
  while (pauseRequested && !stopRequested) {
    if (agentState.status !== 'paused') {
      agentState.status = 'paused';
      updateBadge('paused', 'II');
      broadcastState();
    }
    await sleep(250);
  }
}

async function captureViewportScreenshot(tabId) {
  try {
    const tab = await chrome.tabs.get(tabId);
    if (!tab || !isAllowedWebUrl(tab.url || '')) return null;
    if (!tab.active) return null; // avoid stealing focus unexpectedly
    const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 55 });
    return dataUrl || null;
  } catch {
    return null;
  }
}

async function runAgentTask(goal, opts = {}) {
  const cleanGoal = String(goal || '').trim();
  const schedId = opts.scheduledTaskId || null;
  const fromVoice = Boolean(opts.fromVoice);
  if (!cleanGoal) throw new Error('Please enter a task for the agent.');
  if (agentState.status === 'running' || agentState.status === 'awaiting_confirmation' || agentState.status === 'awaiting_user') {
    throw new Error('An agent task is already running. Stop it first before starting another.');
  }

  const settings = await getSettings();
  const maxSteps = Math.max(5, Math.min(80, Number(settings.maxSteps) || 40));

  stopRequested = false;
  pauseRequested = false;
  agentState = {
    ...agentState,
    status: 'running',
    goal: cleanGoal,
    step: 0,
    maxSteps,
    currentLabel: 'Opening AI Agent tab…',
    lastThought: '',
    finalSummary: '',
    error: '',
    pendingPrompt: null,
    steps: [],
    startedAt: new Date().toISOString(),
    finishedAt: null
  };
  updateBadge('running', 'AI');
  broadcastState();

  await appendActionLog({ type: 'task_start', goal: cleanGoal });

  // Guess starting URL if user asked directly to open Gmail / YouTube / Google Docs etc.
  let initialUrl = null;
  if (/\\bhttps?:\\/\\/[^\\s]+/i.test(cleanGoal)) {
    const m = cleanGoal.match(/\\bhttps?:\\/\\/[^\\s]+/i);
    if (m && isAllowedWebUrl(m[0])) initialUrl = m[0];
  } else if (/\\bgmail\\b/i.test(cleanGoal)) {
    initialUrl = 'https://mail.google.com';
  } else if (/\\byoutube\\s+studio\\b/i.test(cleanGoal)) {
    initialUrl = 'https://studio.youtube.com';
  } else if (/\\byoutube\\b/i.test(cleanGoal)) {
    initialUrl = 'https://www.youtube.com';
  } else if (/\\bgoogle\\s+docs\\b/i.test(cleanGoal)) {
    initialUrl = 'https://docs.google.com';
  }

  const history = [];
  const recentSignatures = [];

  try {
    const startTab = await ensureAgentTab(settings, initialUrl);
    agentState.agentTabId = startTab.id;
    pushStep({
      step: 0,
      action: 'tab_group',
      status: 'ok',
      label: \`Dedicated "AI Agent" tab ready (\${(startTab.url || '').slice(0, 48)})\`,
      thought: 'Running inside your signed-in Chrome profile inside its own tab group.'
    });

    for (let step = 1; step <= maxSteps; step++) {
      if (stopRequested) break;
      await waitWhilePaused();
      if (stopRequested) break;

      agentState.step = step;
      agentState.status = 'running';
      agentState.currentLabel = \`Step \${step}: Observing page…\`;
      broadcastState();

      // Ensure tab exists and show thinking cursor
      let tab;
      try {
        tab = await chrome.tabs.get(agentState.agentTabId);
      } catch {
        tab = await ensureAgentTab(settings, null);
      }

      let snapshot = null;
      try {
        await sendToContent(tab.id, {
          type: 'VX_CURSOR',
          visible: settings.cursorEnabled !== false,
          label: \`Step \${step}: Observing…\`,
          state: 'thinking'
        });
        const snapRes = await sendToContent(tab.id, { type: 'VX_SNAPSHOT', waitForSettle: true });
        if (snapRes?.ok) snapshot = snapRes.snapshot;
      } catch (err) {
        history.push(\`Step \${step} snapshot notice: \${err?.message}\`);
      }

      const tabs = await listSafeTabs();

      // Auto-pause on login or CAPTCHA screen
      if (snapshot?.warnings?.isLogin || snapshot?.warnings?.isCaptcha) {
        const what = snapshot.warnings.isCaptcha ? 'CAPTCHA / security check' : 'Sign-in screen';
        pushStep({
          step,
          action: 'pause',
          status: 'paused',
          label: \`Paused: \${what} detected\`,
          thought: 'Waiting for you to complete it manually in the Chrome tab.'
        });
        const resp = await waitForUserDecision({
          kind: 'login',
          title: what + ' detected',
          message: \`Please complete the \${what.toLowerCase()} directly in the AI Agent tab, then click Continue. The agent never reads or types passwords or 2FA codes.\`,
          actionLabel: 'Continue'
        });
        if (!resp || resp.decision === 'stop') {
          stopRequested = true;
          break;
        }
        continue;
      }

      const screenshot = settings.includeScreenshots !== false ? await captureViewportScreenshot(tab.id) : null;

      // Build loop-detection hint
      let loopWarning = '';
      if (recentSignatures.length >= 2) {
        const lastTwo = recentSignatures.slice(-2);
        if (lastTwo[0] === lastTwo[1]) {
          loopWarning = '\\nIMPORTANT: You just repeated the exact same action twice (' + lastTwo[0] + '). Choose a different element, scroll, wait, or use a keyboard shortcut.';
        }
      }

      const promptParts = [
        \`GOAL: \${cleanGoal}\`,
        \`STEP: \${step} / \${maxSteps}\`,
        agentState.attachedFile
          ? \`ATTACHED FILE AVAILABLE FOR upload_file: "\${agentState.attachedFile.name}" (\${agentState.attachedFile.mimeType}, \${agentState.attachedFile.size} bytes)\`
          : 'ATTACHED FILE: None',
        history.length ? \`RECENT HISTORY:\\n\${history.slice(-12).join('\\n')}\` : 'RECENT HISTORY: None yet.',
        loopWarning,
        '\\nCURRENT PAGE STATE:\\n' + formatSnapshotForPrompt(snapshot, tabs)
      ].filter(Boolean);

      agentState.currentLabel = \`Step \${step}: Thinking…\`;
      broadcastState();

      let decision;
      let usedModel = '';
      try {
        const plan = await planNextAction(settings, promptParts.join('\\n'), screenshot);
        decision = plan.decision;
        usedModel = plan.model;
      } catch (err) {
        pushStep({ step, action: 'error', status: 'error', label: 'AI planning failed', thought: err?.message || 'Error' });
        throw err;
      }

      if (stopRequested) break;
      await waitWhilePaused();
      if (stopRequested) break;

      const action = String(decision?.action || '').trim().toLowerCase();
      const label = String(decision?.label || '').trim() || \`\${action}…\`;
      agentState.lastThought = String(decision?.thought || '');
      agentState.currentLabel = label;

      // Handle terminal actions
      if (action === 'done') {
        const summary = String(decision?.reason || decision?.text || 'Task completed.').trim();
        agentState.status = 'done';
        agentState.finalSummary = summary;
        agentState.finishedAt = new Date().toISOString();
        pushStep({ step, action: 'done', status: 'ok', label: 'Task completed', thought: summary, model: usedModel });
        await appendActionLog({ type: 'task_done', goal: cleanGoal, summary, steps: step });
        await sendToContent(tab.id, { type: 'VX_CURSOR', visible: settings.cursorEnabled !== false, label: 'Done!', state: 'done' }).catch(() => {});
        setTimeout(() => {
          sendToContent(tab.id, { type: 'VX_CURSOR', visible: false, delayMs: 200 }).catch(() => {});
        }, 1600);
        updateBadge(relayStatus.connected ? 'connected' : 'idle');
        if (fromVoice) emitSpeak(summary);
        if (schedId) await finishScheduledTask(schedId, true, summary);
        broadcastState();
        await detachDebugger();
        return;
      }

      if (action === 'ask_user') {
        pushStep({ step, action: 'ask_user', status: 'paused', label: 'Waiting for your input', thought: decision.reason || decision.text || '' });
        const resp = await waitForUserDecision({
          kind: 'ask_user',
          title: 'Agent needs your input',
          message: String(decision.reason || decision.text || 'Please confirm how to proceed.'),
          actionLabel: 'Reply & Continue',
          allowTextReply: true
        });
        if (!resp || resp.decision === 'stop') {
          stopRequested = true;
          break;
        }
        history.push(\`Step \${step} ask_user -> User replied: "\${resp.reply || 'Continue'}"\`);
        continue;
      }

      // Safety & confirmation gate
      const sensitiveReason = getSensitiveReason(decision, snapshot, settings);
      if (sensitiveReason === 'BLOCKED_SENSITIVE_FIELD') {
        pushStep({ step, action: 'blocked', status: 'error', label: 'Blocked sensitive field', thought: 'Refused to type into password/2FA/payment field.' });
        history.push(\`Step \${step} BLOCKED: target_id=\${decision.target_id} is a sensitive credential/payment field. Never read or type into it.\`);
        continue;
      }
      if (sensitiveReason) {
        pushStep({
          step,
          action: 'confirm',
          status: 'paused',
          label: 'Confirmation required',
          thought: sensitiveReason
        });
        const resp = await waitForUserDecision({
          kind: 'confirm',
          title: 'Confirm sensitive action',
          message: sensitiveReason,
          actionLabel: 'Approve & Run',
          detail: \`Action: \${action}\${decision.target_id ? ' #' + decision.target_id : ''}\${decision.text ? ' "' + String(decision.text).slice(0, 60) + '"' : ''}\`
        });
        if (!resp || resp.decision === 'stop') {
          stopRequested = true;
          break;
        }
        if (resp.decision === 'deny' || resp.decision === 'skip') {
          history.push(\`Step \${step} DENIED by user: \${sensitiveReason}. Do NOT perform that action again; proceed differently or finish.\`);
          pushStep({ step, action: 'skipped', status: 'ok', label: 'Skipped by user', thought: 'Agent notified not to perform that action.' });
          continue;
        }
      }

      // Signature for stuck/loop detection
      recentSignatures.push(\`\${action}:\${decision.target_id ?? ''}:\${decision.url ?? ''}:\${snapshot?.url || ''}\`);
      if (recentSignatures.length > 6) recentSignatures.shift();

      // Execute action with up to 3 retries
      let execOk = false;
      let execDetail = '';
      let lastExecErr = '';
      const beforeUrl = snapshot?.url || tab.url || '';
      const beforeHash = snapshot?.textHash || '';

      for (let attempt = 1; attempt <= 3; attempt++) {
        if (stopRequested) break;
        try {
          if (action === 'navigate') {
            const url = String(decision.url || '').trim();
            if (!isAllowedWebUrl(url)) throw new Error('Only http:// and https:// URLs are allowed.');
            await chrome.tabs.update(tab.id, { url, active: true });
            await waitForTabReady(tab.id, 14000);
            execDetail = \`Navigated to \${url}\`;
          } else if (action === 'new_tab') {
            const url = String(decision.url || 'https://www.google.com').trim();
            if (!isAllowedWebUrl(url)) throw new Error('Only http:// and https:// URLs are allowed.');
            const nt = await chrome.tabs.create({ url, active: true });
            await addTabToAgentGroup(nt.id, settings);
            agentState.agentTabId = nt.id;
            await waitForTabReady(nt.id, 14000);
            tab = nt;
            execDetail = \`Opened new tab in AI Agent group: \${url}\`;
          } else if (action === 'switch_tab') {
            const targetTabId = Number(decision.tab_id);
            if (!targetTabId) throw new Error('Missing tab_id for switch_tab.');
            const switched = await chrome.tabs.update(targetTabId, { active: true });
            agentState.agentTabId = switched.id;
            tab = switched;
            execDetail = \`Switched to tab \${switched.id} (\${(switched.title || '').slice(0, 40)})\`;
          } else if (action === 'close_tab') {
            const targetTabId = Number(decision.tab_id);
            if (!targetTabId) throw new Error('Missing tab_id for close_tab.');
            await chrome.tabs.remove(targetTabId);
            if (targetTabId === agentState.agentTabId) {
              const fallback = await ensureAgentTab(settings, null);
              agentState.agentTabId = fallback.id;
            }
            execDetail = \`Closed tab \${targetTabId}\`;
          } else {
            // Content script action (click, type, select, hover, press_key, scroll, upload_file, wait, extract)
            const useTrustedClick =
              action === 'click' && settings.useTrustedDebugger && (await hasDebuggerPermission());
            const payload = {
              action,
              target_id: typeof decision.target_id === 'number' ? decision.target_id : null,
              text: decision.text,
              key: decision.key,
              direction: decision.direction,
              amount: decision.amount,
              clear: decision.clear,
              press_enter: Boolean(decision.press_enter),
              wait_ms: decision.wait_ms,
              label,
              cursorEnabled: settings.cursorEnabled !== false,
              skipSyntheticClick: useTrustedClick,
              filePayload: action === 'upload_file' ? agentState.attachedFile : null
            };
            const res = await sendToContent(tab.id, { type: 'VX_ACTION', payload }, 28000);
            if (!res?.ok) {
              if (res?.error === 'NO_FILE_ATTACHED') {
                const fResp = await waitForUserDecision({
                  kind: 'file',
                  title: 'File required for upload',
                  message: 'Please attach a file using the paperclip button in the side panel, then click Continue.',
                  actionLabel: 'Continue'
                });
                if (!fResp || fResp.decision === 'stop') {
                  stopRequested = true;
                  break;
                }
                continue;
              }
              throw new Error(res?.error || 'Action failed');
            }
            if (useTrustedClick && res.result?.rect) {
              const r = res.result.rect;
              await cdpClick(tab.id, r.cx, r.cy);
              await sleep(320);
            }
            if (action === 'extract') {
              execDetail = \`Extracted: \${String(res.result?.text || '').slice(0, 260)}\`;
            } else if (action === 'type') {
              execDetail = \`Typed \${res.result?.length || 0} chars\${decision.press_enter ? ' + Enter' : ''}\`;
            } else if (action === 'click') {
              execDetail = \`Clicked "\${res.result?.label || '#' + decision.target_id}"\`;
            } else if (action === 'select') {
              execDetail = \`Selected "\${res.result?.selected}"\`;
            } else if (action === 'upload_file') {
              execDetail = \`Uploaded "\${res.result?.uploaded}"\`;
            } else {
              execDetail = \`Executed \${action}\`;
            }
          }
          execOk = true;
          break;
        } catch (err) {
          lastExecErr = err?.message || 'Unknown error';
          if (attempt < 3) {
            await sleep(450 * attempt);
          }
        }
      }

      // VERIFY step
      let verifyNote = '';
      if (execOk && !['wait', 'extract'].includes(action)) {
        await sleep(250);
        try {
          const check = await sendToContent(agentState.agentTabId, { type: 'VX_SNAPSHOT', waitForSettle: true });
          if (check?.ok && check.snapshot) {
            const urlChanged = check.snapshot.url !== beforeUrl;
            const domChanged = check.snapshot.textHash !== beforeHash;
            verifyNote = urlChanged
              ? 'verified: URL changed'
              : domChanged
                ? 'verified: page updated'
                : 'note: page text unchanged';
          }
        } catch {}
      }

      pushStep({
        step,
        action,
        status: execOk ? 'ok' : 'error',
        label: execOk ? label : \`Failed: \${label}\`,
        thought: execOk ? (verifyNote ? \`\${agentState.lastThought} [\${verifyNote}]\` : agentState.lastThought) : lastExecErr,
        detail: execOk ? execDetail : lastExecErr,
        model: usedModel
      });

      await appendActionLog({
        type: 'step',
        goal: cleanGoal,
        step,
        action,
        targetId: decision.target_id ?? null,
        label,
        ok: execOk,
        detail: execOk ? execDetail : lastExecErr,
        verify: verifyNote
      });

      history.push(
        execOk
          ? \`Step \${step} [\${action}\${decision.target_id ? ' #' + decision.target_id : ''}]: OK — \${execDetail}\${verifyNote ? ' (' + verifyNote + ')' : ''}\`
          : \`Step \${step} [\${action}\${decision.target_id ? ' #' + decision.target_id : ''}]: FAILED after 3 attempts — \${lastExecErr}\`
      );
    }

    if (stopRequested) {
      agentState.status = 'stopped';
      agentState.finalSummary = 'Task stopped.';
      agentState.finishedAt = new Date().toISOString();
      await sendToContent(agentState.agentTabId, { type: 'VX_CURSOR', visible: false }).catch(() => {});
      updateBadge(relayStatus.connected ? 'connected' : 'idle');
      if (schedId) await finishScheduledTask(schedId, false, 'Stopped before completion.');
      broadcastState();
      await detachDebugger();
      return;
    }

    if (agentState.status === 'running') {
      agentState.status = 'done';
      agentState.finalSummary = \`Reached maximum step limit (\${maxSteps}). Review the live tab and step log to see what was completed.\`;
      agentState.finishedAt = new Date().toISOString();
      pushStep({ step: maxSteps, action: 'limit', status: 'paused', label: 'Max steps reached', thought: agentState.finalSummary });
      await sendToContent(agentState.agentTabId, { type: 'VX_CURSOR', visible: false }).catch(() => {});
      updateBadge(relayStatus.connected ? 'connected' : 'idle');
      if (fromVoice) emitSpeak(agentState.finalSummary);
      if (schedId) await finishScheduledTask(schedId, true, agentState.finalSummary);
      broadcastState();
      await detachDebugger();
    }
  } catch (err) {
    agentState.status = 'error';
    agentState.error = err?.message || 'Agent run failed.';
    agentState.finishedAt = new Date().toISOString();
    await sendToContent(agentState.agentTabId, { type: 'VX_CURSOR', visible: false }).catch(() => {});
    updateBadge(relayStatus.connected ? 'connected' : 'idle');
    if (fromVoice) emitSpeak('Task stopped with error: ' + agentState.error);
    if (schedId) await finishScheduledTask(schedId, false, agentState.error);
    broadcastState();
    await detachDebugger();
  }
}

// =========================================================================
// SMART INTENT ROUTER (Question vs Live Task vs Scheduled Task)
// =========================================================================
function localFallbackClassify(rawText) {
  const txt = String(rawText || '').trim();
  const relMatch = txt.match(/\\bin\\s+(\\d+)\\s*(sec|second|seconds|min|minute|minutes|hr|hour|hours)\\b/i);
  if (relMatch) {
    const num = Math.max(1, Number(relMatch[1]) || 1);
    const unit = relMatch[2].toLowerCase();
    const ms = unit.startsWith('h') ? num * 3600000 : unit.startsWith('s') ? num * 1000 : num * 60000;
    const goal = txt.replace(relMatch[0], '').replace(/^\\s*(schedule|remind me to|please)\\s*/i, '').trim() || txt;
    return {
      intent: 'schedule',
      taskGoal: goal,
      answer: \`Scheduled to run in \${num} \${unit}.\`,
      scheduledForIso: new Date(Date.now() + ms).toISOString(),
      humanTime: \`in \${num} \${unit}\`,
      repeat: /\\bevery\\s+day|daily\\b/i.test(txt) ? 'daily' : /\\bevery\\s+hour|hourly\\b/i.test(txt) ? 'hourly' : 'once'
    };
  }
  const actionRe = /^\\s*(open|go to|navigate|search|find|click|tap|type|fill|compose|write|draft|send|scroll|upload|download|close tab|switch tab|new tab|play|book|buy|add to cart|log in|check my|create)\\b/i;
  if (actionRe.test(txt) && !/\\?\\s*$/.test(txt)) {
    return { intent: 'task', taskGoal: txt, answer: 'Starting task: ' + txt };
  }
  const questionRe = /(\\?\\s*$|^\\s*(what|who|where|when|why|how|which|can you explain|summarize|summarise|tell me|explain|read this|hi|hello|hey|good morning|good afternoon|good evening|thanks|thank you)\\b)/i;
  if (questionRe.test(txt)) {
    return { intent: 'question', answer: 'Let me answer that right away.' };
  }
  return { intent: 'task', taskGoal: txt, answer: 'Starting task: ' + txt };
}

async function captureActiveTabSnapshotForChat(includeScreenshot) {
  let snapshot = null;
  let screenshot = null;
  try {
    const activeTabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    const tab = activeTabs && activeTabs[0];
    if (tab && isAllowedWebUrl(tab.url || '')) {
      try {
        const res = await sendToContent(tab.id, { type: 'VX_SNAPSHOT', waitForSettle: false, options: { maxTextLen: 3200 } }, 6000);
        if (res?.ok) snapshot = res.snapshot;
      } catch {}
      if (includeScreenshot) {
        screenshot = await captureViewportScreenshot(tab.id);
      }
    }
  } catch {}
  return { snapshot, screenshot };
}

async function callGeminiDirectAssist(settings, userMessage, snapshot, screenshotDataUrl) {
  const apiKey = String(settings.geminiApiKey || '').trim();
  if (!apiKey) throw new Error('No Gemini API key configured.');
  const model = String(settings.geminiModel || 'gemini-3.5-flash-lite').trim();
  const candidates = Array.from(new Set([model, 'gemini-3.5-flash-lite', 'gemini-2.5-flash']));
  const now = new Date();
  const snapSummary = snapshot
    ? 'URL: ' + snapshot.url + '\\nTITLE: ' + snapshot.title + '\\nTEXT:\\n' + String(snapshot.textExcerpt || '').slice(0, 2600)
    : '(no active web page snapshot)';
  const sysPrompt = \`You are Vixora AI in a Chrome extension. Classify the user message into exactly ONE intent: "question" (answer directly using the page snapshot, do NOT open tabs), "task" (browser action to execute now), or "schedule" (run a browser task later). Respond with ONLY JSON: {"intent":"question|task|schedule","answer":"...","taskGoal":"...","scheduledForIso":"UTC ISO if schedule","humanTime":"short label","repeat":"once|hourly|daily","speakText":"1-2 natural spoken sentences"}. Current UTC: \${now.toISOString()}, tzOffsetMin: \${now.getTimezoneOffset()}.\`;
  const parts = [{ text: 'ACTIVE TAB:\\n' + snapSummary + '\\n\\nUSER MESSAGE: ' + userMessage }];
  if (screenshotDataUrl && screenshotDataUrl.startsWith('data:image/')) {
    const m = screenshotDataUrl.match(/^data:(image\\/[a-zA-Z+]+);base64,(.+)$/);
    if (m) parts.push({ inlineData: { mimeType: m[1], data: m[2] } });
  }
  for (const cand of candidates) {
    const res = await fetch(\`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(cand)}:generateContent\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysPrompt }] },
        contents: [{ role: 'user', parts }],
        generationConfig: { responseMimeType: 'application/json' }
      })
    });
    if (!res.ok) continue;
    const data = await res.json();
    const raw = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
    if (!raw.trim()) continue;
    return parseJsonDecision(raw);
  }
  throw new Error('Gemini direct assistant failed.');
}

async function callVixoraAssist(settings, userMessage, snapshot, screenshotDataUrl) {
  const origin = normalizeServerOrigin(settings.vixoraServerUrl);
  const token = String(settings.vixoraPairingToken || '').trim();
  if (!token) throw new Error('Not connected to Vixora.');
  const res = await fetch(origin + '/api/browser-agent/extension/assist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify({
      message: userMessage,
      snapshot,
      screenshotDataUrl: screenshotDataUrl || null,
      history: agentState.chatMessages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
      nowIso: new Date().toISOString(),
      timezoneOffsetMinutes: new Date().getTimezoneOffset(),
      customInstructions: settings.customInstructions || ''
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(data?.error || 'Vixora assistant failed.');
  }
  return data;
}

async function handleUserMessage(rawText, opts = {}) {
  const text = String(rawText || '').trim();
  if (!text) return;
  const fromVoice = Boolean(opts.fromVoice);
  const forceMode = opts.forceMode || 'auto'; // 'auto' | 'task' | 'question'

  pushChatMessage('user', text, fromVoice ? 'voice' : 'chat', { fromVoice });
  const settings = await getSettings();

  if (forceMode === 'task') {
    if (fromVoice) emitSpeak('Starting that task now.');
    pushChatMessage('assistant', 'Starting browser task: ' + text, 'task');
    runAgentTask(text, { fromVoice }).catch((err) => {
      pushChatMessage('assistant', err?.message || 'Task could not start.', 'error');
    });
    return { ok: true, intent: 'task' };
  }

  agentState.currentLabel = 'Understanding request…';
  broadcastState();

  const { snapshot, screenshot } = await captureActiveTabSnapshotForChat(settings.includeScreenshots !== false);
  let result = null;

  const hasToken = Boolean(settings.vixoraPairingToken && String(settings.vixoraPairingToken).trim());
  const hasGemini = Boolean(settings.geminiApiKey && String(settings.geminiApiKey).trim());

  // Try Vixora server first when connected (keeps multi-API router active!), then direct Gemini, then local fallback
  if (hasToken) {
    try {
      result = await callVixoraAssist(settings, text, snapshot, screenshot);
    } catch {}
  }
  if (!result && hasGemini) {
    try {
      result = await callGeminiDirectAssist(settings, text, snapshot, screenshot);
    } catch {}
  }
  if (!result) {
    result = localFallbackClassify(text);
  }

  const intent = forceMode === 'question' ? 'question' : String(result.intent || 'question').toLowerCase();
  const speakOut = result.speakText || result.answer || '';

  if (intent === 'schedule') {
    const sch = result.schedule || {};
    const scheduledTask = await createScheduledTask({
      goal: result.taskGoal || text,
      scheduledForIso: sch.scheduledForIso || result.scheduledForIso,
      repeat: sch.repeat || result.repeat || 'once'
    });
    const whenText = sch.humanTime || result.humanTime || new Date(scheduledTask.scheduledFor).toLocaleString();
    const confirmMsg = result.answer || \`Scheduled "\${scheduledTask.goal}" for \${whenText}.\`;
    pushChatMessage('assistant', confirmMsg, 'schedule', { taskId: scheduledTask.id, scheduledFor: scheduledTask.scheduledFor, repeat: scheduledTask.repeat });
    agentState.currentLabel = '';
    if (fromVoice) emitSpeak(speakOut || confirmMsg);
    broadcastState();
    return { ok: true, intent: 'schedule', task: scheduledTask };
  }

  if (intent === 'task') {
    const goal = String(result.taskGoal || text).trim();
    const confirmMsg = result.answer || ('Starting task: ' + goal);
    pushChatMessage('assistant', confirmMsg, 'task', { goal });
    if (fromVoice) emitSpeak(speakOut || confirmMsg);
    runAgentTask(goal, { fromVoice }).catch((err) => {
      pushChatMessage('assistant', err?.message || 'Task could not start.', 'error');
      if (fromVoice) emitSpeak(err?.message || 'Task could not start.');
    });
    return { ok: true, intent: 'task', goal };
  }

  // QUESTION: respond directly without opening any tab!
  const answer = String(result.answer || 'I am here to help. Ask me about this page or tell me a task to run.').trim();
  pushChatMessage('assistant', answer, 'chat');
  agentState.currentLabel = '';
  if (fromVoice) emitSpeak(speakOut || answer);
  broadcastState();
  return { ok: true, intent: 'question', answer };
}

// =========================================================================
// VIXORA WEBSOCKET RELAY (100% backward-compatible + upgraded cursor!)
// =========================================================================
function safeSend(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }
}

async function getTargetTab(tabId) {
  if (typeof tabId === 'number') {
    const tab = await chrome.tabs.get(tabId);
    if (!tab) throw new Error('Tab not found.');
    return tab;
  }
  const active = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (active && active[0]) return active[0];
  const anyTab = await chrome.tabs.query({ active: true });
  if (anyTab && anyTab[0]) return anyTab[0];
  throw new Error('No active Chrome tab found.');
}

async function executeRelayCommand(cmd, params = {}) {
  relayStatus.lastAction = cmd;
  const settings = await getSettings();

  switch (cmd) {
    case 'list_tabs': {
      return { tabs: await listSafeTabs() };
    }
    case 'open_tab': {
      const url = String(params.url || '').trim();
      if (!isAllowedWebUrl(url)) throw new Error('Only http:// and https:// URLs are allowed.');
      const tab = await chrome.tabs.create({ url, active: params.active !== false });
      await waitForTabReady(tab.id);
      return { tabId: tab.id, url: tab.url || url, title: tab.title || '' };
    }
    case 'switch_tab': {
      const tabId = Number(params.tabId);
      const tab = await chrome.tabs.update(tabId, { active: true });
      if (tab.windowId) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
      return { tabId: tab.id, url: tab.url || '', title: tab.title || '' };
    }
    case 'close_tab': {
      const tabId = Number(params.tabId);
      await chrome.tabs.remove(tabId);
      return { closed: true, tabId };
    }
    case 'navigate': {
      const url = String(params.url || '').trim();
      if (!isAllowedWebUrl(url)) throw new Error('Only http:// and https:// URLs are allowed.');
      const tab = await getTargetTab(params.tabId);
      await chrome.tabs.update(tab.id, { url });
      const updated = await waitForTabReady(tab.id);
      return { tabId: updated.id, url: updated.url || url, title: updated.title || '' };
    }
    case 'get_page_snapshot': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_SNAPSHOT',
        waitForSettle: true,
        options: { maxTextLen: Number(params.maxTextLen) || 3500 }
      });
      if (!res?.ok) throw new Error(res?.error || 'Snapshot failed');
      const tabs = await listSafeTabs();
      return { snapshot: res.snapshot, tabs };
    }
    case 'click': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_ACTION',
        payload: {
          action: 'click',
          target_id: typeof params.idx === 'number' ? params.idx : null,
          selector: params.selector || '',
          cursorEnabled: settings.cursorEnabled !== false
        }
      });
      if (!res?.ok) throw new Error(res?.error || 'Click failed');
      return res.result;
    }
    case 'type': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_ACTION',
        payload: {
          action: 'type',
          target_id: typeof params.idx === 'number' ? params.idx : null,
          selector: params.selector || '',
          text: String(params.value || ''),
          clear: true,
          press_enter: Boolean(params.pressEnter),
          cursorEnabled: settings.cursorEnabled !== false
        }
      });
      if (!res?.ok) throw new Error(res?.error || 'Type failed');
      return res.result;
    }
    case 'select': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_ACTION',
        payload: {
          action: 'select',
          target_id: typeof params.idx === 'number' ? params.idx : null,
          selector: params.selector || '',
          text: String(params.value || ''),
          cursorEnabled: settings.cursorEnabled !== false
        }
      });
      if (!res?.ok) throw new Error(res?.error || 'Select failed');
      return res.result;
    }
    case 'scroll': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_ACTION',
        payload: {
          action: 'scroll',
          direction: params.direction || 'down',
          amount: params.amount || 600,
          cursorEnabled: settings.cursorEnabled !== false
        }
      });
      if (!res?.ok) throw new Error(res?.error || 'Scroll failed');
      return res.result;
    }
    case 'press_key': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_ACTION',
        payload: {
          action: 'press_key',
          key: params.key || 'Enter',
          cursorEnabled: settings.cursorEnabled !== false
        }
      });
      if (!res?.ok) throw new Error(res?.error || 'press_key failed');
      return res.result;
    }
    case 'extract_text': {
      const tab = await getTargetTab(params.tabId);
      const res = await sendToContent(tab.id, {
        type: 'VX_ACTION',
        payload: {
          action: 'extract',
          selector: params.selector || ''
        }
      });
      if (!res?.ok) throw new Error(res?.error || 'extract_text failed');
      return res.result;
    }
    case 'capture_screenshot': {
      const tab = await getTargetTab(params.tabId);
      if (tab.windowId) {
        await chrome.tabs.update(tab.id, { active: true }).catch(() => {});
      }
      const dataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'jpeg', quality: 60 });
      return { tabId: tab.id, url: tab.url || '', title: tab.title || '', dataUrl };
    }
    default:
      throw new Error('Unknown browser command: ' + cmd);
  }
}

function clearTimers() {
  if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
  if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
}

function getBackoffDelayMs() {
  const delays = [1000, 2000, 4000, 8000, 15000];
  return delays[Math.min(reconnectAttempts, delays.length - 1)];
}

function scheduleReconnect(customDelayMs) {
  if (reconnectTimer) return;
  const delay = typeof customDelayMs === 'number' ? customDelayMs : getBackoffDelayMs();
  reconnectAttempts = Math.min(reconnectAttempts + 1, 100);
  relayStatus.reconnecting = true;
  relayStatus.reconnectAttempts = reconnectAttempts;
  broadcastState();
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    const cfg = await getSettings();
    if (!cfg.vixoraEnabled || cfg.vixoraAutoReconnect === false) {
      relayStatus.reconnecting = false;
      broadcastState();
      return;
    }
    if (!cfg.vixoraPairingToken && DEFAULT_CONNECT_KEY) {
      await directConnectToVixora(cfg.vixoraServerUrl).catch(() => {});
      return;
    }
    await connectRelay();
  }, delay);
}

async function directConnectToVixora(serverUrlOverride) {
  const cfg = await getSettings();
  const origin = normalizeServerOrigin(serverUrlOverride || cfg.vixoraServerUrl || DEFAULT_SERVER_URL);
  if (!DEFAULT_CONNECT_KEY) {
    throw new Error('This extension build does not include a direct connect key. Re-download the ZIP from Vixora /browser or pair with a 6-digit code.');
  }
  relayStatus.lastError = '';
  relayStatus.reconnecting = true;
  broadcastState();

  const res = await fetch(origin + '/api/browser-agent/extension/direct-connect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      connectKey: DEFAULT_CONNECT_KEY,
      browserLabel: 'Vixora Chrome Extension'
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok || !data.token) {
    relayStatus.reconnecting = false;
    relayStatus.lastError = data?.error || 'Direct connect failed.';
    broadcastState();
    throw new Error(relayStatus.lastError);
  }
  tokenReExchangeTried = false;
  reconnectAttempts = 0;
  await chrome.storage.local.set({
    vixoraServerUrl: origin,
    vixoraPairingToken: data.token,
    vixoraEnabled: true,
    vixoraAutoReconnect: true
  });
  if (ws) { try { ws.close(); } catch {} ws = null; }
  await connectRelay();
  return { serverUrl: origin, deviceId: data.deviceId };
}

async function pushTabsSync() {
  try {
    const tabs = await listSafeTabs();
    safeSend({ type: 'tabs_sync', tabs });
  } catch {}
}

async function connectRelay() {
  if (isConnecting) return;
  const cfg = await getSettings();
  relayStatus.serverUrl = cfg.vixoraServerUrl;
  relayStatus.autoReconnect = cfg.vixoraAutoReconnect !== false;
  if (!cfg.vixoraEnabled) {
    relayStatus.connected = false;
    relayStatus.reconnecting = false;
    if (agentState.status !== 'running') updateBadge('idle');
    if (ws) { try { ws.close(); } catch {} ws = null; }
    broadcastState();
    return;
  }
  if (!cfg.vixoraPairingToken) {
    if (DEFAULT_CONNECT_KEY && cfg.vixoraAutoReconnect !== false) {
      try {
        await directConnectToVixora(cfg.vixoraServerUrl);
      } catch (err) {
        relayStatus.lastError = err?.message || 'Waiting to connect to Vixora...';
        scheduleReconnect(5000);
      }
      return;
    }
    relayStatus.connected = false;
    if (agentState.status !== 'running') updateBadge('idle');
    broadcastState();
    return;
  }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  isConnecting = true;
  try {
    const origin = normalizeServerOrigin(cfg.vixoraServerUrl);
    const socket = new WebSocket(toWsUrl(origin, cfg.vixoraPairingToken));
    ws = socket;

    socket.onopen = async () => {
      isConnecting = false;
      reconnectAttempts = 0;
      tokenReExchangeTried = false;
      relayStatus.connected = true;
      relayStatus.reconnecting = false;
      relayStatus.reconnectAttempts = 0;
      relayStatus.lastError = '';
      relayStatus.lastConnectedAt = new Date().toISOString();
      if (agentState.status !== 'running') updateBadge('connected');
      await pushTabsSync();
      safeSend({ type: 'scheduled_tasks_sync', tasks: scheduledTasks.slice(0, 30) });
      broadcastState();
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (ws && ws.readyState === WebSocket.OPEN) {
          safeSend({ type: 'ping' });
        } else {
          scheduleReconnect(1000);
        }
      }, 18000);
    };

    socket.onmessage = async (event) => {
      let msg;
      try { msg = JSON.parse(event.data); } catch { return; }
      if (msg.type === 'pong' || msg.type === 'connected') return;
      if (msg.type === 'command' && msg.requestId) {
        try {
          const result = await executeRelayCommand(msg.command, msg.params || {});
          safeSend({ type: 'command_result', requestId: msg.requestId, ok: true, result });
        } catch (err) {
          safeSend({ type: 'command_result', requestId: msg.requestId, ok: false, error: err?.message || 'Chrome command failed' });
        }
      }
    };

    socket.onclose = async (ev) => {
      isConnecting = false;
      clearTimers();
      ws = null;
      relayStatus.connected = false;
      if (agentState.status !== 'running') updateBadge('idle');
      const latestCfg = await getSettings();
      if (!latestCfg.vixoraEnabled) {
        relayStatus.reconnecting = false;
        broadcastState();
        return;
      }
      if (ev && ev.code === 4001) {
        if (DEFAULT_CONNECT_KEY && latestCfg.vixoraAutoReconnect !== false && !tokenReExchangeTried) {
          tokenReExchangeTried = true;
          relayStatus.lastError = 'Refreshing connection to Vixora...';
          broadcastState();
          try {
            await directConnectToVixora(latestCfg.vixoraServerUrl);
            return;
          } catch (err) {
            relayStatus.lastError = err?.message || 'Token expired. Click Connect to reconnect.';
          }
        } else {
          relayStatus.lastError = 'Pairing was revoked. Click Connect or re-download extension from Vixora.';
          relayStatus.reconnecting = false;
        }
      } else if (latestCfg.vixoraAutoReconnect !== false) {
        relayStatus.lastError = ev && ev.code === 4002
          ? 'Reconnecting to Chrome Extension mode...'
          : 'Connection lost. Auto-reconnecting...';
        scheduleReconnect();
      }
      broadcastState();
    };

    socket.onerror = () => {
      isConnecting = false;
      relayStatus.lastError = 'Connection interrupted. Auto-reconnecting...';
      broadcastState();
    };
  } catch (err) {
    isConnecting = false;
    relayStatus.connected = false;
    relayStatus.lastError = err?.message || 'Invalid server URL';
    scheduleReconnect(5000);
    broadcastState();
  }
}

// Reconnect immediately whenever network returns
try {
  self.addEventListener('online', () => {
    reconnectAttempts = 0;
    connectRelay();
  });
} catch {}

// Lifecycle listeners
function ensureKeepaliveAlarm() {
  chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.5 });
}

chrome.runtime.onInstalled.addListener(async () => {
  await loadChatAndSchedules();
  ensureKeepaliveAlarm();
  await syncScheduledAlarms();
  if (DEFAULT_CONNECT_KEY) {
    const cfg = await getSettings();
    if (!cfg.vixoraPairingToken && cfg.vixoraEnabled !== false) {
      await directConnectToVixora(cfg.vixoraServerUrl).catch(() => scheduleReconnect(3000));
      return;
    }
  }
  connectRelay();
});
chrome.runtime.onStartup.addListener(async () => {
  await loadChatAndSchedules();
  ensureKeepaliveAlarm();
  await syncScheduledAlarms();
  connectRelay();
});
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    await loadChatAndSchedules();
    await syncScheduledAlarms();
    const cfg = await getSettings();
    if (cfg.vixoraEnabled && cfg.vixoraAutoReconnect !== false) {
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        connectRelay();
      } else {
        safeSend({ type: 'ping' });
      }
    }
    return;
  }
  if (alarm.name && alarm.name.startsWith(SCHED_ALARM_PREFIX)) {
    const taskId = alarm.name.slice(SCHED_ALARM_PREFIX.length);
    await loadChatAndSchedules();
    await executeScheduledTask(taskId);
  }
});
chrome.tabs.onUpdated.addListener((_id, changeInfo) => {
  if (changeInfo.status === 'complete' || changeInfo.title) pushTabsSync();
});
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === debuggerAttachedTabId) debuggerAttachedTabId = null;
  if (tabId === agentState.agentTabId) agentState.agentTabId = null;
  pushTabsSync();
});
chrome.tabs.onActivated.addListener(() => pushTabsSync());

// Unified Message Handler for Side Panel, Options & Content Scripts
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    switch (msg?.type) {
      case 'AGENT_GET_STATE':
      case 'get_status': {
        const cfg = await getSettings();
        sendResponse({
          ok: true,
          state: getPublicAgentState(),
          status: relayStatus,
          hasToken: Boolean(cfg.vixoraPairingToken),
          hasGeminiKey: Boolean(cfg.geminiApiKey),
          serverUrl: cfg.vixoraServerUrl,
          enabled: cfg.vixoraEnabled,
          model: cfg.geminiModel
        });
        return;
      }
      case 'AGENT_START': {
        runAgentTask(msg.goal, { fromVoice: Boolean(msg.fromVoice) }).catch(() => {});
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_SEND_MESSAGE': {
        const res = await handleUserMessage(msg.text, {
          fromVoice: Boolean(msg.fromVoice),
          forceMode: msg.forceMode || 'auto'
        });
        sendResponse(res || { ok: true });
        return;
      }
      case 'AGENT_CLEAR_CHAT': {
        agentState.chatMessages = [];
        agentState.steps = [];
        agentState.finalSummary = '';
        agentState.error = '';
        await chrome.storage.local.set({ [CHAT_STORAGE_KEY]: [] });
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'VIXORA_DIRECT_CONNECT': {
        const out = await directConnectToVixora(msg.serverUrl);
        sendResponse({ ok: true, ...out });
        return;
      }
      case 'SCHED_LIST': {
        await loadChatAndSchedules();
        sendResponse({ ok: true, tasks: scheduledTasks });
        return;
      }
      case 'SCHED_CREATE': {
        const task = await createScheduledTask(msg);
        sendResponse({ ok: true, task });
        return;
      }
      case 'SCHED_DELETE': {
        const id = String(msg.id || '');
        scheduledTasks = scheduledTasks.filter((t) => t.id !== id);
        await chrome.alarms.clear(SCHED_ALARM_PREFIX + id).catch(() => {});
        await persistScheduledTasks();
        sendResponse({ ok: true });
        return;
      }
      case 'SCHED_TOGGLE_PAUSE': {
        const id = String(msg.id || '');
        const task = scheduledTasks.find((t) => t.id === id);
        if (task) {
          task.paused = !task.paused;
          if (task.paused) {
            task.status = 'paused';
            await chrome.alarms.clear(SCHED_ALARM_PREFIX + id).catch(() => {});
          } else {
            task.status = 'scheduled';
            const dueMs = Date.parse(task.scheduledFor);
            if (Number.isFinite(dueMs) && dueMs > Date.now() + 1000) {
              chrome.alarms.create(SCHED_ALARM_PREFIX + id, { when: dueMs });
            } else {
              const nextMs = Date.now() + 60000;
              task.scheduledFor = new Date(nextMs).toISOString();
              chrome.alarms.create(SCHED_ALARM_PREFIX + id, { when: nextMs });
            }
          }
          await persistScheduledTasks();
        }
        sendResponse({ ok: true, task });
        return;
      }
      case 'SCHED_RUN_NOW': {
        const id = String(msg.id || '');
        executeScheduledTask(id).catch(() => {});
        sendResponse({ ok: true });
        return;
      }
      case 'OPEN_MIC_PERMISSION': {
        await chrome.tabs.create({ url: chrome.runtime.getURL('mic-permission.html'), active: true });
        sendResponse({ ok: true });
        return;
      }
      case 'MIC_PERMISSION_GRANTED': {
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_PAUSE': {
        pauseRequested = true;
        agentState.status = 'paused';
        updateBadge('paused', 'II');
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_RESUME': {
        pauseRequested = false;
        if (agentState.status === 'paused') {
          agentState.status = 'running';
          updateBadge('running', 'AI');
          broadcastState();
        }
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_STOP':
      case 'AGENT_ESC_STOP': {
        if (['running', 'paused', 'awaiting_confirmation', 'awaiting_user'].includes(agentState.status)) {
          stopRequested = true;
          pauseRequested = false;
          if (pendingResolver) {
            const fn = pendingResolver;
            pendingResolver = null;
            fn({ decision: 'stop' });
          }
          agentState.status = 'stopped';
          agentState.pendingPrompt = null;
          agentState.finalSummary = msg.reason || 'Stopped by user.';
          pushStep({ step: agentState.step, action: 'stop', status: 'paused', label: 'Stopped', thought: agentState.finalSummary });
          if (agentState.agentTabId) {
            sendToContent(agentState.agentTabId, { type: 'VX_CURSOR', visible: false }).catch(() => {});
          }
          await detachDebugger();
          updateBadge(relayStatus.connected ? 'connected' : 'idle');
          broadcastState();
        }
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_RESOLVE_PROMPT': {
        if (pendingResolver) {
          const fn = pendingResolver;
          pendingResolver = null;
          agentState.pendingPrompt = null;
          agentState.status = 'running';
          updateBadge('running', 'AI');
          broadcastState();
          fn({ decision: msg.decision || 'approve', reply: msg.reply || '' });
        }
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_ATTACH_FILE': {
        agentState.attachedFile = msg.file || null;
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'AGENT_CLEAR_STEPS': {
        agentState.steps = [];
        agentState.finalSummary = '';
        agentState.error = '';
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'GET_SETTINGS': {
        const s = await getSettings();
        const dbg = await hasDebuggerPermission();
        sendResponse({ ok: true, settings: s, hasDebuggerPermission: dbg });
        return;
      }
      case 'SAVE_SETTINGS': {
        const allowedKeys = Object.keys(DEFAULT_SETTINGS);
        const patch = {};
        for (const k of allowedKeys) {
          if (msg.settings && Object.prototype.hasOwnProperty.call(msg.settings, k)) {
            patch[k] = msg.settings[k];
          }
        }
        await chrome.storage.local.set(patch);
        if ('vixoraPairingToken' in patch || 'vixoraServerUrl' in patch || 'vixoraEnabled' in patch) {
          if (ws) { try { ws.close(); } catch {} ws = null; }
          connectRelay();
        }
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'TEST_GEMINI_KEY': {
        const key = String(msg.apiKey || '').trim();
        const model = String(msg.model || 'gemini-3.5-flash-lite').trim();
        if (!key) throw new Error('Enter a Gemini API key first.');
        const res = await fetch(\`https://generativelanguage.googleapis.com/v1beta/models/\${encodeURIComponent(model)}:generateContent\`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply with ONLY: OK' }] }]
          })
        });
        if (!res.ok) {
          const t = await res.text().catch(() => '');
          throw new Error(\`HTTP \${res.status}: \${t.slice(0, 180)}\`);
        }
        sendResponse({ ok: true, message: \`Key verified with \${model}!\` });
        return;
      }
      case 'GET_ACTION_LOG': {
        const d = await chrome.storage.local.get(['vxActionLog']);
        sendResponse({ ok: true, log: Array.isArray(d.vxActionLog) ? d.vxActionLog : [] });
        return;
      }
      case 'CLEAR_ACTION_LOG': {
        await chrome.storage.local.set({ vxActionLog: [] });
        sendResponse({ ok: true });
        return;
      }
      case 'pair_with_code': {
        const origin = normalizeServerOrigin(msg.serverUrl);
        const res = await fetch(origin + '/api/browser-agent/pair/exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: String(msg.code || '').trim(), browserLabel: 'Vixora Autonomous Chrome Agent' })
        });
        const data = await res.json();
        if (!res.ok || !data.ok || !data.token) {
          throw new Error(data?.error || 'Invalid or expired pairing code.');
        }
        await chrome.storage.local.set({ vixoraServerUrl: origin, vixoraPairingToken: data.token, vixoraEnabled: true });
        if (ws) { try { ws.close(); } catch {} ws = null; }
        connectRelay();
        sendResponse({ ok: true, serverUrl: origin });
        return;
      }
      case 'save_token': {
        const origin = normalizeServerOrigin(msg.serverUrl);
        await chrome.storage.local.set({
          vixoraServerUrl: origin,
          vixoraPairingToken: String(msg.token || '').trim(),
          vixoraEnabled: true
        });
        if (ws) { try { ws.close(); } catch {} ws = null; }
        connectRelay();
        sendResponse({ ok: true });
        return;
      }
      case 'disconnect': {
        clearTimers();
        await chrome.storage.local.set({ vixoraEnabled: false, vixoraAutoReconnect: false });
        if (ws) { try { ws.close(); } catch {} ws = null; }
        relayStatus.connected = false;
        relayStatus.reconnecting = false;
        relayStatus.autoReconnect = false;
        updateBadge('idle');
        broadcastState();
        sendResponse({ ok: true });
        return;
      }
      case 'reconnect': {
        await chrome.storage.local.set({ vixoraEnabled: true, vixoraAutoReconnect: true });
        reconnectAttempts = 0;
        connectRelay();
        sendResponse({ ok: true });
        return;
      }
      case 'OPEN_OPTIONS': {
        chrome.runtime.openOptionsPage();
        sendResponse({ ok: true });
        return;
      }
      case 'FOCUS_AGENT_TAB': {
        if (typeof agentState.agentTabId === 'number') {
          await chrome.tabs.update(agentState.agentTabId, { active: true }).catch(() => {});
        }
        sendResponse({ ok: true });
        return;
      }
      default:
        sendResponse({ ok: false, error: 'Unknown message type: ' + msg?.type });
    }
  })().catch((err) => {
    sendResponse({ ok: false, error: err?.message || 'Extension error' });
  });
  return true;
});

loadChatAndSchedules().then(() => {
  ensureKeepaliveAlarm();
  syncScheduledAlarms();
  connectRelay();
});
`;
}
