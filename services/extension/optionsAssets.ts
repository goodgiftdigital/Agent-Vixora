export const OPTIONS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Vixora AI Browser Agent — Settings</title>
  <link rel="stylesheet" href="options.css" />
</head>
<body>
  <div class="container">
    <header class="head">
      <div class="logo">V</div>
      <div>
        <h1>Vixora Autonomous Browser Agent</h1>
        <p>Configure your Gemini API key, safety controls, virtual cursor, optional trusted clicks, and Vixora server pairing.</p>
      </div>
    </header>

    <section class="card">
      <h2>1. Gemini API Key (Standalone Mode)</h2>
      <p class="desc">Stored strictly inside Chrome&apos;s local extension storage (<code>chrome.storage.local</code>). Never sent to any third-party server — calls Google Gemini directly.</p>
      <div class="row">
        <input id="geminiApiKey" type="password" placeholder="AIza..." autocomplete="off" />
        <button id="toggleKeyBtn" class="btn secondary">Show</button>
        <button id="testKeyBtn" class="btn secondary">Test Key</button>
      </div>
      <div class="grid-2">
        <div>
          <label for="geminiModel">Gemini Model</label>
          <select id="geminiModel">
            <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite (Recommended — High Quota, Fast)</option>
            <option value="gemini-2.5-flash">gemini-2.5-flash (Fast &amp; Balanced)</option>
            <option value="gemini-4-hydrogen">gemini-4-hydrogen (Smart Reasoning)</option>
            <option value="gemini-2.5-pro">gemini-2.5-pro (Complex Tasks)</option>
            <option value="gemini-helium">gemini-helium (20/day Free Tier Cap)</option>
          </select>
        </div>
        <div>
          <label for="maxSteps">Max Steps per Task</label>
          <input id="maxSteps" type="number" min="5" max="80" value="40" />
        </div>
      </div>
      <div id="keyStatus" class="status-msg"></div>
    </section>

    <section class="card">
      <h2>2. Behavior, Cursor &amp; Safety Controls</h2>
      <label class="toggle"><input id="cursorEnabled" type="checkbox" checked /> Show smooth on-screen virtual cursor &amp; step label</label>
      <label class="toggle"><input id="useAgentTabGroup" type="checkbox" checked /> Work inside a dedicated orange &quot;AI Agent&quot; tab group</label>
      <label class="toggle"><input id="includeScreenshots" type="checkbox" checked /> Send viewport screenshots to Gemini for visual understanding</label>
      <label class="toggle"><input id="confirmSensitive" type="checkbox" checked /> Pause &amp; ask before sensitive actions (send, post, buy, delete)</label>
      <label class="toggle"><input id="confirmEveryAction" type="checkbox" /> Ask confirmation before every single action</label>
      <div class="dbg-row">
        <div>
          <strong>Trusted Events Mode (Optional <code>debugger</code> permission)</strong>
          <p class="desc">Uses Chrome DevTools Protocol for real hardware-like clicks on strict sites. Chrome shows a small debugging banner while active.</p>
        </div>
        <button id="debuggerBtn" class="btn secondary">Enable</button>
      </div>
    </section>

    <section class="card">
      <h2>3. Vixora Direct Connect (1-Click, Auto-Reconnect)</h2>
      <p class="desc">Click <strong>Connect to Vixora</strong> to link directly with zero codes. Once connected, Chrome keeps the live link active and automatically reconnects after sleep, refresh, or network drops.</p>
      <div class="row" style="margin-bottom: 10px;">
        <button id="directConnectBtn" class="btn primary">Connect to Vixora</button>
        <button id="disconnectBtn" class="btn secondary">Disconnect</button>
      </div>
      <label class="toggle"><input id="autoReconnect" type="checkbox" checked /> Always stay connected (automatic keepalive &amp; reconnect)</label>
      <div class="grid-2">
        <div>
          <label for="vixoraServerUrl">Vixora Server URL</label>
          <input id="vixoraServerUrl" type="url" placeholder="https://your-vixora-url" />
        </div>
        <div>
          <label for="pairCode">Optional 6-Digit Pairing Code (Fallback)</label>
          <input id="pairCode" type="text" maxlength="10" placeholder="e.g. 482910" />
        </div>
      </div>
      <div class="row" style="margin-top: 10px;">
        <button id="pairBtn" class="btn secondary">Pair with Code</button>
      </div>
      <div id="relayStatus" class="status-msg"></div>
    </section>

    <section class="card">
      <h2>4. Custom Instructions (Optional)</h2>
      <textarea id="customInstructions" rows="3" placeholder="e.g. Always keep replies polite and concise. Never close my pinned tabs."></textarea>
    </section>

    <div class="save-bar">
      <button id="saveBtn" class="btn primary">Save Settings</button>
      <button id="removeKeyBtn" class="btn danger">Remove Saved Key</button>
      <span id="saveMsg" class="status-msg inline"></span>
    </div>

    <section class="card">
      <div class="row space-between">
        <h2>Action Log</h2>
        <div class="row" style="gap:6px;">
          <button id="exportLogBtn" class="btn secondary">Export JSON</button>
          <button id="clearLogBtn" class="btn secondary">Clear Log</button>
        </div>
      </div>
      <pre id="logView" class="log-view">Loading…</pre>
    </section>
  </div>
  <script src="options.js"></script>
</body>
</html>
`;

export const OPTIONS_CSS = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
}

body {
  background: #0b1120;
  color: #f8fafc;
  padding: 28px 18px 60px;
}

.container {
  max-width: 760px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 6px;
}
.logo {
  width: 44px;
  height: 44px;
  border-radius: 13px;
  background: linear-gradient(135deg, #fb923c, #ea580c);
  display: grid;
  place-items: center;
  font-size: 22px;
  font-weight: 900;
  color: #fff;
  flex-shrink: 0;
}
.head h1 { font-size: 20px; font-weight: 800; }
.head p { font-size: 13px; color: #94a3b8; margin-top: 3px; }

.card {
  background: #111827;
  border: 1px solid #263246;
  border-radius: 14px;
  padding: 18px;
}
.card h2 { font-size: 14.5px; font-weight: 800; margin-bottom: 6px; }
.desc { font-size: 12px; color: #94a3b8; line-height: 1.45; margin-bottom: 12px; }
code {
  background: #1e293b;
  padding: 1px 5px;
  border-radius: 5px;
  font-size: 11.5px;
  color: #fdba74;
}

label {
  display: block;
  font-size: 11.5px;
  font-weight: 700;
  color: #cbd5e1;
  margin-bottom: 5px;
}

input[type="text"], input[type="password"], input[type="url"], input[type="number"], select, textarea {
  width: 100%;
  padding: 9px 11px;
  border-radius: 9px;
  border: 1px solid #334155;
  background: #020617;
  color: #f8fafc;
  font-size: 13px;
  outline: none;
}
input:focus, select:focus, textarea:focus { border-color: #f97316; }

.row { display: flex; align-items: center; gap: 8px; }
.space-between { justify-content: space-between; margin-bottom: 10px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 12px; }
@media (max-width: 600px) { .grid-2 { grid-template-columns: 1fr; } }

.toggle {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 500;
  color: #e2e8f0;
  margin: 10px 0;
  cursor: pointer;
}
.toggle input { width: 16px; height: 16px; accent-color: #f97316; }

.dbg-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid #263246;
  font-size: 12.5px;
}
.dbg-row .desc { margin-bottom: 0; margin-top: 3px; }

.btn {
  border: none;
  border-radius: 9px;
  padding: 9px 14px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  color: #fff;
}
.btn.primary { background: #f97316; }
.btn.primary:hover { background: #ea580c; }
.btn.secondary { background: #1e293b; border: 1px solid #334155; color: #e2e8f0; }
.btn.danger { background: #dc2626; }

.save-bar {
  display: flex;
  align-items: center;
  gap: 10px;
}

.status-msg {
  font-size: 12px;
  margin-top: 8px;
  min-height: 16px;
  color: #38bdf8;
}
.status-msg.ok { color: #34d399; }
.status-msg.err { color: #f87171; }
.status-msg.inline { margin-top: 0; }

.log-view {
  max-height: 260px;
  overflow: auto;
  background: #020617;
  border: 1px solid #263246;
  border-radius: 10px;
  padding: 10px;
  font-size: 11px;
  color: #cbd5e1;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  white-space: pre-wrap;
}
`;

export const OPTIONS_JS = `const fields = {
  geminiApiKey: document.getElementById('geminiApiKey'),
  geminiModel: document.getElementById('geminiModel'),
  maxSteps: document.getElementById('maxSteps'),
  cursorEnabled: document.getElementById('cursorEnabled'),
  useAgentTabGroup: document.getElementById('useAgentTabGroup'),
  includeScreenshots: document.getElementById('includeScreenshots'),
  confirmSensitive: document.getElementById('confirmSensitive'),
  confirmEveryAction: document.getElementById('confirmEveryAction'),
  autoReconnect: document.getElementById('autoReconnect'),
  vixoraServerUrl: document.getElementById('vixoraServerUrl'),
  customInstructions: document.getElementById('customInstructions')
};

const toggleKeyBtn = document.getElementById('toggleKeyBtn');
const testKeyBtn = document.getElementById('testKeyBtn');
const keyStatus = document.getElementById('keyStatus');
const debuggerBtn = document.getElementById('debuggerBtn');
const directConnectBtn = document.getElementById('directConnectBtn');
const pairCode = document.getElementById('pairCode');
const pairBtn = document.getElementById('pairBtn');
const disconnectBtn = document.getElementById('disconnectBtn');
const relayStatus = document.getElementById('relayStatus');
const saveBtn = document.getElementById('saveBtn');
const removeKeyBtn = document.getElementById('removeKeyBtn');
const saveMsg = document.getElementById('saveMsg');
const logView = document.getElementById('logView');
const exportLogBtn = document.getElementById('exportLogBtn');
const clearLogBtn = document.getElementById('clearLogBtn');

let hasDebugger = false;

function setStatus(el, msg, cls = '') {
  el.textContent = msg || '';
  el.className = 'status-msg' + (cls ? ' ' + cls : '');
}

function updateDebuggerButton() {
  debuggerBtn.textContent = hasDebugger ? 'Enabled (Revoke)' : 'Enable';
  debuggerBtn.className = hasDebugger ? 'btn primary' : 'btn secondary';
}

function loadSettings() {
  chrome.runtime.sendMessage({ type: 'GET_SETTINGS' }, (res) => {
    if (!res?.ok) return;
    const s = res.settings || {};
    fields.geminiApiKey.value = s.geminiApiKey || '';
    fields.geminiModel.value = s.geminiModel || 'gemini-3.5-flash-lite';
    fields.maxSteps.value = s.maxSteps || 40;
    fields.cursorEnabled.checked = s.cursorEnabled !== false;
    fields.useAgentTabGroup.checked = s.useAgentTabGroup !== false;
    fields.includeScreenshots.checked = s.includeScreenshots !== false;
    fields.confirmSensitive.checked = s.confirmSensitive !== false;
    fields.confirmEveryAction.checked = Boolean(s.confirmEveryAction);
    fields.autoReconnect.checked = s.vixoraAutoReconnect !== false;
    fields.vixoraServerUrl.value = s.vixoraServerUrl || '';
    fields.customInstructions.value = s.customInstructions || '';
    hasDebugger = Boolean(res.hasDebuggerPermission && s.useTrustedDebugger);
    updateDebuggerButton();
    if (res.status?.connected) {
      setStatus(relayStatus, 'Connected live to Vixora (auto-reconnect ON).', 'ok');
    } else if (s.vixoraPairingToken) {
      setStatus(relayStatus, 'Paired with Vixora server.', 'ok');
    }
  });
}

function loadLogs() {
  chrome.runtime.sendMessage({ type: 'GET_ACTION_LOG' }, (res) => {
    const list = res?.log || [];
    logView.textContent = list.length ? JSON.stringify(list.slice(-60).reverse(), null, 2) : 'No actions logged yet.';
  });
}

toggleKeyBtn.addEventListener('click', () => {
  const isPwd = fields.geminiApiKey.type === 'password';
  fields.geminiApiKey.type = isPwd ? 'text' : 'password';
  toggleKeyBtn.textContent = isPwd ? 'Hide' : 'Show';
});

testKeyBtn.addEventListener('click', () => {
  const apiKey = fields.geminiApiKey.value.trim();
  const model = fields.geminiModel.value;
  setStatus(keyStatus, 'Testing key…');
  chrome.runtime.sendMessage({ type: 'TEST_GEMINI_KEY', apiKey, model }, (res) => {
    if (res?.ok) setStatus(keyStatus, res.message, 'ok');
    else setStatus(keyStatus, res?.error || 'Key check failed.', 'err');
  });
});

debuggerBtn.addEventListener('click', async () => {
  if (hasDebugger) {
    await chrome.permissions.remove({ permissions: ['debugger'] }).catch(() => {});
    hasDebugger = false;
    chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings: { useTrustedDebugger: false } });
    updateDebuggerButton();
  } else {
    const granted = await chrome.permissions.request({ permissions: ['debugger'] }).catch(() => false);
    hasDebugger = Boolean(granted);
    chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings: { useTrustedDebugger: Boolean(granted) } });
    updateDebuggerButton();
  }
});

directConnectBtn.addEventListener('click', () => {
  const serverUrl = fields.vixoraServerUrl.value.trim();
  directConnectBtn.disabled = true;
  setStatus(relayStatus, 'Connecting directly to Vixora…');
  chrome.runtime.sendMessage({ type: 'VIXORA_DIRECT_CONNECT', serverUrl }, (res) => {
    directConnectBtn.disabled = false;
    if (res?.ok) {
      setStatus(relayStatus, 'Connected to Vixora! Auto-reconnect is active.', 'ok');
    } else {
      setStatus(relayStatus, res?.error || 'Direct connect failed.', 'err');
    }
  });
});

pairBtn.addEventListener('click', () => {
  const serverUrl = fields.vixoraServerUrl.value.trim();
  const code = pairCode.value.trim();
  if (!serverUrl || !code) {
    setStatus(relayStatus, 'Enter both Server URL and 6-digit pairing code.', 'err');
    return;
  }
  setStatus(relayStatus, 'Pairing…');
  chrome.runtime.sendMessage({ type: 'pair_with_code', serverUrl, code }, (res) => {
    if (res?.ok) {
      pairCode.value = '';
      setStatus(relayStatus, 'Paired! Connected to Vixora relay.', 'ok');
    } else {
      setStatus(relayStatus, res?.error || 'Pairing failed.', 'err');
    }
  });
});

disconnectBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'disconnect' }, () => {
    setStatus(relayStatus, 'Disconnected. Click Connect to Vixora anytime to reconnect.', '');
  });
});

saveBtn.addEventListener('click', () => {
  const settings = {
    geminiApiKey: fields.geminiApiKey.value.trim(),
    geminiModel: fields.geminiModel.value,
    maxSteps: Math.max(5, Math.min(80, Number(fields.maxSteps.value) || 40)),
    cursorEnabled: fields.cursorEnabled.checked,
    useAgentTabGroup: fields.useAgentTabGroup.checked,
    includeScreenshots: fields.includeScreenshots.checked,
    confirmSensitive: fields.confirmSensitive.checked,
    confirmEveryAction: fields.confirmEveryAction.checked,
    vixoraAutoReconnect: fields.autoReconnect.checked,
    vixoraServerUrl: fields.vixoraServerUrl.value.trim(),
    customInstructions: fields.customInstructions.value.trim()
  };
  chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings }, (res) => {
    if (res?.ok) {
      saveMsg.textContent = 'Settings saved!';
      saveMsg.className = 'status-msg inline ok';
      setTimeout(() => { saveMsg.textContent = ''; }, 2000);
    }
  });
});

removeKeyBtn.addEventListener('click', () => {
  fields.geminiApiKey.value = '';
  chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings: { geminiApiKey: '' } }, () => {
    setStatus(keyStatus, 'Saved Gemini API key removed.', '');
  });
});

exportLogBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'GET_ACTION_LOG' }, (res) => {
    const blob = new Blob([JSON.stringify(res?.log || [], null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vixora-agent-log.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
});

clearLogBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'CLEAR_ACTION_LOG' }, () => loadLogs());
});

loadSettings();
loadLogs();
`;
