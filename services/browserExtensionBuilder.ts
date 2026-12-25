import zlib from 'zlib';

export interface ExtensionFileEntry {
  name: string;
  content: Buffer;
}

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makeZipBuffer(entries: ExtensionFileEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8');
    const data = entry.content;
    const crc = crc32(data);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(data.length, 18);
    localHeader.writeUInt32LE(data.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localParts.push(localHeader, nameBuf, data);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(data.length, 20);
    centralHeader.writeUInt32LE(data.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + data.length;
  }

  const centralSize = centralParts.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generateOrangeIconPng(size: number): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.writeUInt8(8, 8);
  ihdr.writeUInt8(6, 9);
  ihdr.writeUInt8(0, 10);
  ihdr.writeUInt8(0, 11);
  ihdr.writeUInt8(0, 12);

  const raw = Buffer.alloc((size * 4 + 1) * size);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.44;
  const corner = size * 0.24;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0;
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const dx = Math.max(Math.abs(x - cx + 0.5) - (radius - corner), 0);
      const dy = Math.max(Math.abs(y - cy + 0.5) - (radius - corner), 0);
      const dist = Math.hypot(dx, dy);

      if (dist <= corner) {
        const t = (x + y) / (size * 2);
        let r = Math.round(249 - 15 * t);
        let g = Math.round(115 + 45 * (1 - t));
        let b = Math.round(22 + 30 * t);

        const nx = (x + 0.5) / size;
        const ny = (y + 0.5) / size;
        const leftStroke = Math.abs((ny - 0.3) - (nx - 0.3) * 2.0) < 0.13 && nx >= 0.26 && nx <= 0.53 && ny >= 0.28 && ny <= 0.74;
        const rightStroke = Math.abs((ny - 0.3) + (nx - 0.7) * 2.0) < 0.13 && nx >= 0.47 && nx <= 0.74 && ny >= 0.28 && ny <= 0.74;
        if (leftStroke || rightStroke) {
          r = 255;
          g = 255;
          b = 255;
        }
        raw[idx] = r;
        raw[idx + 1] = g;
        raw[idx + 2] = b;
        raw[idx + 3] = 255;
      } else {
        raw[idx] = 0;
        raw[idx + 1] = 0;
        raw[idx + 2] = 0;
        raw[idx + 3] = 0;
      }
    }
  }

  const idat = zlib.deflateSync(raw);
  return Buffer.concat([signature, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

export function buildChromeExtensionZip(defaultServerOrigin: string): Buffer {
  const safeOrigin = defaultServerOrigin.replace(/\/+$/, '');

  const manifest = {
    manifest_version: 3,
    name: 'Vixora Chrome Companion',
    version: '1.0.0',
    description:
      'Lets your paired Vixora AI Agent manage your open Chrome tabs, navigate sites, fill forms, and complete tasks using your own signed-in Chrome session. Passwords and cookies never leave Chrome.',
    permissions: ['tabs', 'activeTab', 'scripting', 'storage', 'alarms'],
    host_permissions: ['http://*/*', 'https://*/*'],
    action: {
      default_popup: 'popup.html',
      default_title: 'Vixora Chrome Companion',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png'
      }
    },
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png'
    },
    background: {
      service_worker: 'background.js'
    }
  };

  const backgroundJs = `const DEFAULT_SERVER_URL = ${JSON.stringify(safeOrigin)};
const KEEPALIVE_ALARM = 'vixora_browser_keepalive';

let ws = null;
let reconnectTimer = null;
let heartbeatTimer = null;
let isConnecting = false;
let lastStatus = {
  connected: false,
  serverUrl: DEFAULT_SERVER_URL,
  lastError: '',
  lastConnectedAt: null,
  lastAction: ''
};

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

async function getConfig() {
  const data = await chrome.storage.local.get(['vixoraServerUrl', 'vixoraPairingToken', 'vixoraEnabled']);
  return {
    serverUrl: data.vixoraServerUrl || DEFAULT_SERVER_URL,
    token: data.vixoraPairingToken || '',
    enabled: data.vixoraEnabled !== false
  };
}

function updateBadge(connected) {
  chrome.action.setBadgeText({ text: connected ? 'ON' : '' });
  chrome.action.setBadgeBackgroundColor({ color: connected ? '#10b981' : '#64748b' });
}

function safeSend(payload) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {}
  }
}

function isAllowedWebUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function listSafeTabs() {
  const tabs = await chrome.tabs.query({});
  return tabs.map((t) => ({
    id: t.id,
    windowId: t.windowId,
    title: t.title || 'Untitled',
    url: t.url || '',
    active: Boolean(t.active),
    pinned: Boolean(t.pinned),
    status: t.status || 'complete',
    automatable: isAllowedWebUrl(t.url || '')
  }));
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

async function waitForTabReady(tabId, timeoutMs = 12000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const tab = await chrome.tabs.get(tabId);
    if (tab && tab.status === 'complete') return tab;
    await new Promise((r) => setTimeout(r, 350));
  }
  return await chrome.tabs.get(tabId);
}

async function runInPage(tabId, func, args = []) {
  const tab = await getTargetTab(tabId);
  if (!isAllowedWebUrl(tab.url || '')) {
    throw new Error('Cannot interact with internal browser page: ' + (tab.url || 'unknown'));
  }
  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func,
    args
  });
  if (!results || !results[0]) return null;
  return results[0].result;
}

function pageSnapshotFunc(maxElements, maxTextLen) {
  function isSensitiveInput(el) {
    if (!el) return false;
    const type = String(el.getAttribute('type') || el.type || '').toLowerCase();
    const ac = String(el.getAttribute('autocomplete') || '').toLowerCase();
    const name = String(el.getAttribute('name') || el.id || '').toLowerCase();
    if (type === 'password') return true;
    if (/cc-|card|cvv|cvc|otp|one-time-code|password|pin/.test(ac)) return true;
    if (/password|passcode|cvv|cvc|card.?num|secret|api.?key|token/.test(name)) return true;
    return false;
  }

  function buildSelector(el) {
    if (el.id && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(el.id)) {
      return '#' + el.id;
    }
    const testId = el.getAttribute('data-testid');
    if (testId && /^[a-zA-Z0-9_-]+$/.test(testId)) {
      return '[data-testid="' + testId + '"]';
    }
    const name = el.getAttribute('name');
    if (name && /^[a-zA-Z0-9_.-]+$/.test(name)) {
      const sel = el.tagName.toLowerCase() + '[name="' + name + '"]';
      if (document.querySelectorAll(sel).length === 1) return sel;
    }
    const aria = el.getAttribute('aria-label');
    if (aria && aria.length <= 60 && !aria.includes('"')) {
      const sel = el.tagName.toLowerCase() + '[aria-label="' + aria + '"]';
      if (document.querySelectorAll(sel).length === 1) return sel;
    }
    const parts = [];
    let cur = el;
    let depth = 0;
    while (cur && cur.nodeType === 1 && depth < 5 && cur.tagName.toLowerCase() !== 'body') {
      const tag = cur.tagName.toLowerCase();
      const parent = cur.parentElement;
      if (!parent) {
        parts.unshift(tag);
        break;
      }
      const sameTagSiblings = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
      if (sameTagSiblings.length > 1) {
        const idx = sameTagSiblings.indexOf(cur) + 1;
        parts.unshift(tag + ':nth-of-type(' + idx + ')');
      } else {
        parts.unshift(tag);
      }
      if (cur.id && /^[a-zA-Z][a-zA-Z0-9_-]*$/.test(cur.id)) {
        parts[0] = '#' + cur.id;
        break;
      }
      cur = parent;
      depth++;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  }

  function isVisible(el) {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  const candidates = Array.from(
    document.querySelectorAll('a[href], button, input, textarea, select, [role="button"], [role="link"], [contenteditable="true"]')
  );

  const elements = [];
  let idx = 0;
  for (const el of candidates) {
    if (elements.length >= maxElements) break;
    if (!isVisible(el)) continue;
    const tag = el.tagName.toLowerCase();
    const sensitive = isSensitiveInput(el);
    const type = String(el.getAttribute('type') || '').toLowerCase();
    const rawText = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || '').replace(/\\s+/g, ' ').trim();
    const text = rawText.slice(0, 110);
    const href = tag === 'a' ? (el.getAttribute('href') || '').slice(0, 160) : '';
    const selector = buildSelector(el);
    const safeVal = sensitive
      ? '[MASKED]'
      : (tag === 'input' || tag === 'textarea' || tag === 'select')
        ? String(el.value || '').slice(0, 60)
        : '';

    el.setAttribute('data-vixora-idx', String(idx));
    elements.push({
      idx,
      tag,
      type: type || undefined,
      text,
      placeholder: el.getAttribute('placeholder') || undefined,
      value: safeVal || undefined,
      href: href || undefined,
      selector,
      sensitive
    });
    idx++;
  }

  const bodyText = String(document.body?.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, maxTextLen);
  return {
    title: document.title || 'Untitled',
    url: window.location.href,
    readyState: document.readyState,
    scrollY: Math.round(window.scrollY || 0),
    scrollHeight: Math.round(document.documentElement?.scrollHeight || 0),
    viewportHeight: Math.round(window.innerHeight || 0),
    textExcerpt: bodyText,
    elements
  };
}

function clickElementFunc(selector, idx) {
  const el = typeof idx === 'number'
    ? document.querySelector('[data-vixora-idx="' + idx + '"]')
    : (selector ? document.querySelector(selector) : null);
  if (!el) throw new Error('Element not found for click: ' + (selector || ('idx ' + idx)));
  el.scrollIntoView({ behavior: 'instant', block: 'center', inline: 'center' });
  const label = (el.innerText || el.getAttribute('aria-label') || el.tagName).replace(/\\s+/g, ' ').trim().slice(0, 80);
  el.click();
  return { clicked: true, label, url: window.location.href };
}

function typeElementFunc(selector, idx, value, pressEnter) {
  const el = typeof idx === 'number'
    ? document.querySelector('[data-vixora-idx="' + idx + '"]')
    : (selector ? document.querySelector(selector) : null);
  if (!el) throw new Error('Input element not found: ' + (selector || ('idx ' + idx)));

  const type = String(el.getAttribute('type') || el.type || '').toLowerCase();
  const ac = String(el.getAttribute('autocomplete') || '').toLowerCase();
  const nameId = String(el.getAttribute('name') || el.id || '').toLowerCase();
  if (
    type === 'password' ||
    /cc-|card|cvv|cvc|otp|one-time-code|password|pin/.test(ac) ||
    /password|passcode|cvv|cvc|card.?num|secret|api.?key|token/.test(nameId)
  ) {
    throw new Error('Blocked typing into sensitive password or payment field for your safety.');
  }

  el.scrollIntoView({ behavior: 'instant', block: 'center' });
  el.focus();
  if (el.isContentEditable) {
    el.innerText = value;
  } else {
    const proto = el.tagName.toLowerCase() === 'textarea' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  if (pressEnter) {
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
    if (el.form && typeof el.form.requestSubmit === 'function') {
      el.form.requestSubmit();
    }
  }
  return { typed: true, length: String(value).length, pressEnter: Boolean(pressEnter) };
}

function selectOptionFunc(selector, idx, value) {
  const el = typeof idx === 'number'
    ? document.querySelector('[data-vixora-idx="' + idx + '"]')
    : (selector ? document.querySelector(selector) : null);
  if (!el || el.tagName.toLowerCase() !== 'select') throw new Error('Select dropdown not found.');
  el.value = value;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return { selected: el.value };
}

function scrollPageFunc(direction, amount) {
  const delta = Math.max(100, Math.min(2400, Number(amount) || 600));
  if (direction === 'top') {
    window.scrollTo({ top: 0, behavior: 'instant' });
  } else if (direction === 'bottom') {
    window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  } else if (direction === 'up') {
    window.scrollBy({ top: -delta, behavior: 'instant' });
  } else {
    window.scrollBy({ top: delta, behavior: 'instant' });
  }
  return { scrollY: Math.round(window.scrollY || 0), scrollHeight: Math.round(document.documentElement?.scrollHeight || 0) };
}

function pressKeyFunc(key) {
  const target = document.activeElement || document.body;
  const k = String(key || 'Enter');
  target.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }));
  target.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true }));
  return { pressed: k };
}

function extractTextFunc(selector, maxLen) {
  const root = selector ? document.querySelector(selector) : document.body;
  if (!root) throw new Error('Selector not found for extract_text: ' + selector);
  return {
    title: document.title,
    url: window.location.href,
    text: String(root.innerText || '').trim().slice(0, maxLen || 6000)
  };
}

async function executeCommand(cmd, params = {}) {
  lastStatus.lastAction = cmd;
  switch (cmd) {
    case 'list_tabs': {
      const tabs = await listSafeTabs();
      return { tabs };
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
      const snap = await runInPage(params.tabId, pageSnapshotFunc, [Number(params.maxElements) || 65, Number(params.maxTextLen) || 3500]);
      const tabs = await listSafeTabs();
      return { snapshot: snap, tabs };
    }
    case 'click': {
      return await runInPage(params.tabId, clickElementFunc, [params.selector || '', typeof params.idx === 'number' ? params.idx : null]);
    }
    case 'type': {
      return await runInPage(params.tabId, typeElementFunc, [
        params.selector || '',
        typeof params.idx === 'number' ? params.idx : null,
        String(params.value || ''),
        Boolean(params.pressEnter)
      ]);
    }
    case 'select': {
      return await runInPage(params.tabId, selectOptionFunc, [
        params.selector || '',
        typeof params.idx === 'number' ? params.idx : null,
        String(params.value || '')
      ]);
    }
    case 'scroll': {
      return await runInPage(params.tabId, scrollPageFunc, [params.direction || 'down', params.amount || 600]);
    }
    case 'press_key': {
      return await runInPage(params.tabId, pressKeyFunc, [params.key || 'Enter']);
    }
    case 'extract_text': {
      return await runInPage(params.tabId, extractTextFunc, [params.selector || '', Number(params.maxLen) || 6000]);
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
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectRelay();
  }, 5000);
}

async function pushTabsSync() {
  try {
    const tabs = await listSafeTabs();
    safeSend({ type: 'tabs_sync', tabs });
  } catch {}
}

async function connectRelay() {
  if (isConnecting) return;
  const cfg = await getConfig();
  lastStatus.serverUrl = cfg.serverUrl;
  if (!cfg.enabled || !cfg.token) {
    lastStatus.connected = false;
    updateBadge(false);
    if (ws) {
      try { ws.close(); } catch {}
      ws = null;
    }
    return;
  }
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }
  isConnecting = true;
  try {
    const origin = normalizeServerOrigin(cfg.serverUrl);
    const socket = new WebSocket(toWsUrl(origin, cfg.token));
    ws = socket;

    socket.onopen = async () => {
      isConnecting = false;
      lastStatus.connected = true;
      lastStatus.lastError = '';
      lastStatus.lastConnectedAt = new Date().toISOString();
      updateBadge(true);
      await pushTabsSync();
      heartbeatTimer = setInterval(() => {
        safeSend({ type: 'ping' });
      }, 20000);
    };

    socket.onmessage = async (event) => {
      let msg;
      try {
        msg = JSON.parse(event.data);
      } catch {
        return;
      }
      if (msg.type === 'pong' || msg.type === 'connected') return;
      if (msg.type === 'command' && msg.requestId) {
        try {
          const result = await executeCommand(msg.command, msg.params || {});
          safeSend({ type: 'command_result', requestId: msg.requestId, ok: true, result });
        } catch (err) {
          safeSend({
            type: 'command_result',
            requestId: msg.requestId,
            ok: false,
            error: err?.message || 'Chrome command failed'
          });
        }
      }
    };

    socket.onclose = (ev) => {
      isConnecting = false;
      clearTimers();
      ws = null;
      lastStatus.connected = false;
      updateBadge(false);
      if (ev && ev.code === 4001) {
        lastStatus.lastError = 'Pairing token was revoked or invalid. Re-pair from Vixora.';
      } else {
        scheduleReconnect();
      }
    };

    socket.onerror = () => {
      isConnecting = false;
      lastStatus.lastError = 'Connection interrupted. Retrying...';
    };
  } catch (err) {
    isConnecting = false;
    lastStatus.connected = false;
    lastStatus.lastError = err?.message || 'Invalid server URL';
    updateBadge(false);
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.5 });
  connectRelay();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(KEEPALIVE_ALARM, { periodInMinutes: 0.5 });
  connectRelay();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === KEEPALIVE_ALARM) {
    connectRelay();
  }
});

chrome.tabs.onUpdated.addListener((_id, changeInfo) => {
  if (changeInfo.status === 'complete' || changeInfo.title) {
    pushTabsSync();
  }
});
chrome.tabs.onRemoved.addListener(() => pushTabsSync());
chrome.tabs.onActivated.addListener(() => pushTabsSync());

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  (async () => {
    if (msg.type === 'get_status') {
      const cfg = await getConfig();
      sendResponse({ ok: true, status: lastStatus, hasToken: Boolean(cfg.token), serverUrl: cfg.serverUrl, enabled: cfg.enabled });
      return;
    }
    if (msg.type === 'pair_with_code') {
      const origin = normalizeServerOrigin(msg.serverUrl);
      const res = await fetch(origin + '/api/browser-agent/pair/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: String(msg.code || '').trim(), browserLabel: 'Chrome Companion' })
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
    if (msg.type === 'save_token') {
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
    if (msg.type === 'disconnect') {
      await chrome.storage.local.set({ vixoraEnabled: false });
      if (ws) { try { ws.close(); } catch {} ws = null; }
      lastStatus.connected = false;
      updateBadge(false);
      sendResponse({ ok: true });
      return;
    }
    if (msg.type === 'reconnect') {
      await chrome.storage.local.set({ vixoraEnabled: true });
      connectRelay();
      sendResponse({ ok: true });
      return;
    }
    sendResponse({ ok: false, error: 'Unknown message' });
  })().catch((err) => {
    sendResponse({ ok: false, error: err?.message || 'Extension error' });
  });
  return true;
});

connectRelay();
`;

  const popupHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Vixora Chrome Companion</title>
  <style>
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body { width: 320px; margin: 0; padding: 14px; background: #0f172a; color: #f8fafc; }
    h1 { font-size: 14px; margin: 0 0 2px; display: flex; align-items: center; gap: 8px; }
    .sub { font-size: 11px; color: #94a3b8; margin: 0 0 12px; }
    .status { display: flex; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 10px; background: #1e293b; border: 1px solid #334155; font-size: 12px; margin-bottom: 12px; }
    .dot { width: 9px; height: 9px; border-radius: 99px; background: #64748b; }
    .dot.on { background: #10b981; box-shadow: 0 0 8px #10b981; }
    label { display: block; font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: #94a3b8; margin: 8px 0 4px; font-weight: 700; }
    input { width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid #334155; background: #020617; color: #f8fafc; font-size: 12px; }
    button { width: 100%; margin-top: 10px; padding: 9px 12px; border: none; border-radius: 9px; font-size: 12px; font-weight: 700; cursor: pointer; }
    .primary { background: #f97316; color: #fff; }
    .secondary { background: #1e293b; color: #e2e8f0; border: 1px solid #334155; }
    .msg { font-size: 11px; margin-top: 8px; color: #38bdf8; min-height: 15px; }
    .err { color: #f87171; }
    .note { font-size: 10px; color: #64748b; margin-top: 10px; line-height: 1.4; }
  </style>
</head>
<body>
  <h1>Vixora Chrome Companion</h1>
  <p class="sub">Lets Vixora act inside your signed-in Chrome tabs.</p>
  <div class="status">
    <span id="dot" class="dot"></span>
    <span id="statusText">Checking status...</span>
  </div>
  <label for="serverUrl">Vixora Server URL</label>
  <input id="serverUrl" type="url" placeholder="https://your-vixora-url" />
  <label for="pairCode">6-Digit Pairing Code (from /browser)</label>
  <input id="pairCode" type="text" maxlength="10" placeholder="e.g. 482910" />
  <button id="pairBtn" class="primary">Pair Chrome with Vixora</button>
  <button id="toggleBtn" class="secondary">Reconnect</button>
  <div id="msg" class="msg"></div>
  <p class="note">Your cookies and passwords never leave Chrome. You can disconnect anytime.</p>
  <script src="popup.js"></script>
</body>
</html>
`;

  const popupJs = `const dot = document.getElementById('dot');
const statusText = document.getElementById('statusText');
const serverUrlEl = document.getElementById('serverUrl');
const pairCodeEl = document.getElementById('pairCode');
const pairBtn = document.getElementById('pairBtn');
const toggleBtn = document.getElementById('toggleBtn');
const msgEl = document.getElementById('msg');

function setMsg(text, isErr = false) {
  msgEl.textContent = text || '';
  msgEl.className = isErr ? 'msg err' : 'msg';
}

function refreshStatus() {
  chrome.runtime.sendMessage({ type: 'get_status' }, (res) => {
    if (!res || !res.ok) {
      statusText.textContent = 'Extension ready';
      return;
    }
    if (!serverUrlEl.value && res.serverUrl) {
      serverUrlEl.value = res.serverUrl;
    }
    const connected = Boolean(res.status?.connected);
    dot.className = connected ? 'dot on' : 'dot';
    statusText.textContent = connected
      ? 'Connected to Vixora'
      : res.hasToken
        ? (res.enabled ? 'Reconnecting...' : 'Paused')
        : 'Not paired yet';
    toggleBtn.textContent = connected ? 'Pause Connection' : 'Reconnect';
    if (res.status?.lastError && !connected) {
      setMsg(res.status.lastError, true);
    }
  });
}

pairBtn.addEventListener('click', () => {
  const serverUrl = serverUrlEl.value.trim();
  const code = pairCodeEl.value.trim();
  if (!serverUrl || !code) {
    setMsg('Enter both Server URL and 6-digit pairing code.', true);
    return;
  }
  pairBtn.disabled = true;
  setMsg('Pairing...');
  chrome.runtime.sendMessage({ type: 'pair_with_code', serverUrl, code }, (res) => {
    pairBtn.disabled = false;
    if (res && res.ok) {
      pairCodeEl.value = '';
      setMsg('Paired! Connecting to Vixora...');
      setTimeout(refreshStatus, 800);
    } else {
      setMsg(res?.error || 'Pairing failed.', true);
    }
  });
});

toggleBtn.addEventListener('click', () => {
  const isPause = toggleBtn.textContent.includes('Pause');
  chrome.runtime.sendMessage({ type: isPause ? 'disconnect' : 'reconnect' }, () => {
    setTimeout(refreshStatus, 400);
  });
});

refreshStatus();
setInterval(refreshStatus, 2000);
`;

  const readme = `# Vixora Chrome Companion (Manifest V3)

Connect your real signed-in Chrome browser to Vixora AI Agent so Vixora can navigate sites, fill forms, read pages, manage tabs, and run tasks using your existing sign-ins — while keeping your cookies and passwords strictly inside Chrome.

## Install (Takes 30 Seconds)
1. Unzip this folder somewhere permanent on your computer.
2. Open Chrome and visit \`chrome://extensions\`.
3. Turn ON **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select this unzipped folder.
5. Click the **Vixora Chrome Companion** icon in your Chrome toolbar.
6. In Vixora's **Browser Agent** page (\`/browser\`), click **Generate Pairing Code** and enter the 6-digit code in the extension popup.

## Safety Guarantees
- Cookies, localStorage, and password values never leave Chrome.
- Password and payment inputs are automatically masked and blocked from auto-filling.
- Sensitive actions (submit, pay, delete, publish, send) pause for your approval in Vixora before executing.
- You can pause or revoke the extension anytime in 1 click.
`;

  return makeZipBuffer([
    { name: 'manifest.json', content: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') },
    { name: 'background.js', content: Buffer.from(backgroundJs, 'utf8') },
    { name: 'popup.html', content: Buffer.from(popupHtml, 'utf8') },
    { name: 'popup.js', content: Buffer.from(popupJs, 'utf8') },
    { name: 'README.md', content: Buffer.from(readme, 'utf8') },
    { name: 'icons/icon16.png', content: generateOrangeIconPng(16) },
    { name: 'icons/icon48.png', content: generateOrangeIconPng(48) },
    { name: 'icons/icon128.png', content: generateOrangeIconPng(128) }
  ]);
}
