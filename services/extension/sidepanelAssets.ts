export const SIDEPANEL_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Vixora AI Browser Agent</title>
  <link rel="stylesheet" href="sidepanel.css" />
</head>
<body>
  <div class="app">
    <header class="header">
      <div class="brand">
        <div class="logo">V</div>
        <div>
          <h1>Vixora Agent</h1>
          <div class="subtitle">
            <span id="statusDot" class="dot"></span>
            <span id="statusText">Ready</span>
          </div>
        </div>
      </div>
      <div class="header-actions">
        <span id="engineBadge" class="badge">Setup</span>
        <button id="focusTabBtn" class="icon-btn" title="Focus AI Agent tab" hidden>↗</button>
        <button id="optionsBtn" class="icon-btn" title="Open Settings / API Key">⚙</button>
      </div>
    </header>

    <div id="setupBanner" class="banner warn" hidden>
      <div>
        <strong>Connect an AI brain to start</strong>
        <p>Add your Gemini API key in Options, or pair with Vixora using a 6-digit code.</p>
      </div>
      <button id="openSetupBtn" class="btn-sm primary">Open Settings</button>
    </div>

    <div id="promptCard" class="prompt-card" hidden>
      <div class="prompt-title" id="promptTitle">Action Confirmation Required</div>
      <p class="prompt-message" id="promptMessage"></p>
      <p class="prompt-detail" id="promptDetail" hidden></p>
      <textarea id="promptReplyInput" rows="2" placeholder="Optional reply for the agent..." hidden></textarea>
      <div class="prompt-actions">
        <button id="promptApproveBtn" class="btn primary">Approve</button>
        <button id="promptSkipBtn" class="btn secondary">Skip</button>
        <button id="promptStopBtn" class="btn danger">Stop</button>
      </div>
    </div>

    <main class="log-area" id="logArea">
      <div id="emptyState" class="empty">
        <div class="empty-icon">✦</div>
        <h2>What should I do in Chrome?</h2>
        <p>I work in a dedicated orange <strong>AI Agent</strong> tab group using your existing sign-ins. Press <kbd>Esc</kbd> anytime to stop.</p>
        <div class="chips">
          <button class="chip" data-goal="Open Gmail, write a draft to test@example.com with subject 'Hello' and body 'Testing my agent', but don't send it.">
            Gmail Draft Test
          </button>
          <button class="chip" data-goal="Search YouTube for 'AI agents tutorial' and summarize the top 5 video titles.">
            YouTube Research
          </button>
          <button class="chip" data-goal="Read the current page and give me a concise bullet summary of the key information.">
            Summarize Page
          </button>
        </div>
      </div>

      <div id="stepsList" class="steps-list"></div>

      <div id="summaryCard" class="summary-card" hidden>
        <div class="summary-head">
          <span id="summaryTitle">Task Complete</span>
          <button id="copySummaryBtn" class="link-btn">Copy</button>
        </div>
        <p id="summaryText"></p>
      </div>
    </main>

    <div class="progress-bar-wrap" id="progressWrap" hidden>
      <div class="progress-meta">
        <span id="stepLabel">Working…</span>
        <span id="stepCounter">0 / 40</span>
      </div>
      <div class="progress-track">
        <div class="progress-fill" id="progressFill"></div>
      </div>
    </div>

    <div class="controls-bar" id="controlsBar" hidden>
      <button id="pauseBtn" class="btn secondary">Pause</button>
      <button id="resumeBtn" class="btn primary" hidden>Resume</button>
      <button id="stopBtn" class="btn danger">Stop (Esc)</button>
    </div>

    <footer class="composer">
      <div id="attachedChip" class="attached-chip" hidden>
        <span id="attachedName"></span>
        <button id="clearAttachBtn" title="Remove attachment">×</button>
      </div>
      <div class="composer-row">
        <label class="attach-btn" title="Attach file for upload tasks">
          📎
          <input id="fileInput" type="file" hidden />
        </label>
        <textarea
          id="goalInput"
          rows="2"
          placeholder="Tell the agent what to do (e.g. Open Gmail and write a draft…)"
        ></textarea>
        <button id="runBtn" class="send-btn" title="Start task">▶</button>
      </div>
      <div class="footer-links">
        <button id="clearLogBtn" class="link-btn">Clear steps</button>
        <button id="exportLogBtn" class="link-btn">Export log</button>
        <button id="alwaysStopBtn" class="link-btn danger-text" hidden>Emergency Stop</button>
      </div>
    </footer>
  </div>
  <script src="sidepanel.js"></script>
</body>
</html>
`;

export const SIDEPANEL_CSS = `* {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
}

:root {
  --bg: #0b1120;
  --surface: #111827;
  --surface-2: #1e293b;
  --border: #263246;
  --text: #f8fafc;
  --muted: #94a3b8;
  --accent: #f97316;
  --accent-hover: #ea580c;
  --ok: #10b981;
  --warn: #f59e0b;
  --danger: #ef4444;
}

html, body {
  height: 100%;
  background: var(--bg);
  color: var(--text);
  overflow: hidden;
}

.app {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  gap: 8px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.logo {
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: linear-gradient(135deg, #fb923c, #ea580c);
  display: grid;
  place-items: center;
  font-weight: 900;
  font-size: 15px;
  color: #fff;
  box-shadow: 0 4px 12px rgba(249, 115, 22, 0.35);
}

.header h1 {
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.subtitle {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--muted);
  margin-top: 1px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 99px;
  background: #64748b;
}
.dot.running { background: var(--accent); box-shadow: 0 0 8px var(--accent); }
.dot.paused { background: var(--warn); box-shadow: 0 0 8px var(--warn); }
.dot.ok { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
.dot.error { background: var(--danger); }

.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.badge {
  font-size: 10px;
  font-weight: 700;
  padding: 3px 8px;
  border-radius: 99px;
  background: var(--surface-2);
  border: 1px solid var(--border);
  color: #cbd5e1;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.icon-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: var(--text);
  cursor: pointer;
  font-size: 13px;
  display: grid;
  place-items: center;
}
.icon-btn:hover { border-color: var(--accent); color: var(--accent); }

.banner {
  margin: 10px 12px 0;
  padding: 10px 12px;
  border-radius: 12px;
  border: 1px solid rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.09);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11.5px;
}
.banner p { color: #cbd5e1; margin-top: 2px; line-height: 1.35; }

.prompt-card {
  margin: 10px 12px 0;
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(249, 115, 22, 0.5);
  background: rgba(249, 115, 22, 0.12);
}
.prompt-title {
  font-size: 12px;
  font-weight: 800;
  color: #fdba74;
  margin-bottom: 4px;
}
.prompt-message {
  font-size: 12px;
  line-height: 1.4;
  color: #f8fafc;
}
.prompt-detail {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.65);
  font-size: 11px;
  color: #cbd5e1;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}
#promptReplyInput {
  width: 100%;
  margin-top: 8px;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #020617;
  color: var(--text);
  font-size: 12px;
  resize: none;
}
.prompt-actions {
  display: flex;
  gap: 6px;
  margin-top: 10px;
}

.log-area {
  flex: 1;
  overflow-y: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty {
  margin: auto 0;
  text-align: center;
  padding: 16px 10px;
}
.empty-icon {
  font-size: 28px;
  color: var(--accent);
  margin-bottom: 8px;
}
.empty h2 {
  font-size: 15px;
  font-weight: 800;
  margin-bottom: 6px;
}
.empty p {
  font-size: 12px;
  color: var(--muted);
  line-height: 1.45;
  margin-bottom: 14px;
}
kbd {
  background: var(--surface-2);
  border: 1px solid var(--border);
  padding: 1px 5px;
  border-radius: 5px;
  font-size: 10.5px;
  color: #e2e8f0;
}

.chips {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.chip {
  width: 100%;
  padding: 9px 11px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: #e2e8f0;
  font-size: 12px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  transition: border-color 150ms, background 150ms;
}
.chip:hover {
  border-color: var(--accent);
  background: rgba(249, 115, 22, 0.08);
}

.steps-list {
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.step-card {
  padding: 9px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 12px;
}
.step-card.error { border-color: rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.07); }
.step-card.paused { border-color: rgba(245, 158, 11, 0.45); background: rgba(245, 158, 11, 0.07); }
.step-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 3px;
}
.step-tag {
  font-size: 10px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #fdba74;
}
.step-time {
  font-size: 10px;
  color: #64748b;
}
.step-label {
  font-weight: 700;
  color: #f8fafc;
  margin-bottom: 2px;
}
.step-thought {
  font-size: 11px;
  color: var(--muted);
  line-height: 1.38;
  word-break: break-word;
}

.summary-card {
  padding: 12px;
  border-radius: 12px;
  border: 1px solid rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.09);
  font-size: 12px;
  line-height: 1.45;
}
.summary-card.error {
  border-color: rgba(239, 68, 68, 0.45);
  background: rgba(239, 68, 68, 0.09);
}
.summary-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-weight: 800;
  color: #6ee7b7;
  margin-bottom: 5px;
}
.summary-card.error .summary-head { color: #fca5a5; }

.progress-bar-wrap {
  padding: 8px 12px 4px;
  border-top: 1px solid var(--border);
  background: var(--surface);
}
.progress-meta {
  display: flex;
  justify-content: space-between;
  font-size: 11px;
  color: #cbd5e1;
  margin-bottom: 5px;
}
#stepLabel {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 78%;
}
.progress-track {
  height: 4px;
  border-radius: 99px;
  background: var(--surface-2);
  overflow: hidden;
}
.progress-fill {
  height: 100%;
  width: 0%;
  background: linear-gradient(90deg, #f97316, #fb923c);
  transition: width 220ms ease;
}

.controls-bar {
  display: flex;
  gap: 8px;
  padding: 8px 12px;
  background: var(--surface);
  border-top: 1px solid var(--border);
}

.btn, .btn-sm {
  flex: 1;
  border: none;
  border-radius: 9px;
  padding: 8px 11px;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  color: #fff;
}
.btn-sm {
  flex: none;
  padding: 6px 10px;
  font-size: 11px;
}
.btn.primary, .btn-sm.primary { background: var(--accent); }
.btn.primary:hover, .btn-sm.primary:hover { background: var(--accent-hover); }
.btn.secondary { background: var(--surface-2); border: 1px solid var(--border); color: #e2e8f0; }
.btn.danger { background: #dc2626; }
.btn.danger:hover { background: #b91c1c; }

.composer {
  padding: 10px 12px 9px;
  background: var(--surface);
  border-top: 1px solid var(--border);
}

.attached-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  margin-bottom: 6px;
  border-radius: 99px;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #7dd3fc;
  font-size: 11px;
}
.attached-chip button {
  background: none;
  border: none;
  color: #7dd3fc;
  cursor: pointer;
  font-weight: 900;
}

.composer-row {
  display: flex;
  align-items: flex-end;
  gap: 6px;
}

.attach-btn {
  width: 34px;
  height: 36px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: #020617;
  display: grid;
  place-items: center;
  cursor: pointer;
  font-size: 15px;
  flex-shrink: 0;
}
.attach-btn:hover { border-color: var(--accent); }

#goalInput {
  flex: 1;
  min-height: 36px;
  max-height: 110px;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: #020617;
  color: var(--text);
  font-size: 12.5px;
  line-height: 1.35;
  resize: vertical;
  outline: none;
}
#goalInput:focus { border-color: var(--accent); }

.send-btn {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  border: none;
  background: var(--accent);
  color: #fff;
  font-size: 14px;
  font-weight: 900;
  cursor: pointer;
  flex-shrink: 0;
}
.send-btn:hover { background: var(--accent-hover); }
.send-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.footer-links {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 7px;
}
.link-btn {
  background: none;
  border: none;
  color: var(--muted);
  font-size: 11px;
  cursor: pointer;
}
.link-btn:hover { color: #f8fafc; }
.danger-text { color: #f87171; }
`;

export const SIDEPANEL_JS = `const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const engineBadge = document.getElementById('engineBadge');
const focusTabBtn = document.getElementById('focusTabBtn');
const optionsBtn = document.getElementById('optionsBtn');
const setupBanner = document.getElementById('setupBanner');
const openSetupBtn = document.getElementById('openSetupBtn');
const promptCard = document.getElementById('promptCard');
const promptTitle = document.getElementById('promptTitle');
const promptMessage = document.getElementById('promptMessage');
const promptDetail = document.getElementById('promptDetail');
const promptReplyInput = document.getElementById('promptReplyInput');
const promptApproveBtn = document.getElementById('promptApproveBtn');
const promptSkipBtn = document.getElementById('promptSkipBtn');
const promptStopBtn = document.getElementById('promptStopBtn');
const emptyState = document.getElementById('emptyState');
const stepsList = document.getElementById('stepsList');
const summaryCard = document.getElementById('summaryCard');
const summaryTitle = document.getElementById('summaryTitle');
const summaryText = document.getElementById('summaryText');
const copySummaryBtn = document.getElementById('copySummaryBtn');
const progressWrap = document.getElementById('progressWrap');
const stepLabel = document.getElementById('stepLabel');
const stepCounter = document.getElementById('stepCounter');
const progressFill = document.getElementById('progressFill');
const controlsBar = document.getElementById('controlsBar');
const pauseBtn = document.getElementById('pauseBtn');
const resumeBtn = document.getElementById('resumeBtn');
const stopBtn = document.getElementById('stopBtn');
const goalInput = document.getElementById('goalInput');
const runBtn = document.getElementById('runBtn');
const fileInput = document.getElementById('fileInput');
const attachedChip = document.getElementById('attachedChip');
const attachedName = document.getElementById('attachedName');
const clearAttachBtn = document.getElementById('clearAttachBtn');
const clearLogBtn = document.getElementById('clearLogBtn');
const exportLogBtn = document.getElementById('exportLogBtn');
const alwaysStopBtn = document.getElementById('alwaysStopBtn');
const logArea = document.getElementById('logArea');

let lastRenderedSig = '';

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}

function renderState(payload) {
  const st = payload?.state || {};
  const hasGemini = Boolean(payload?.hasGeminiKey);
  const hasToken = Boolean(payload?.hasToken);
  const relayConnected = Boolean(payload?.status?.connected || st?.relay?.connected);

  if (hasGemini) {
    engineBadge.textContent = 'Gemini';
    setupBanner.hidden = true;
  } else if (hasToken) {
    engineBadge.textContent = relayConnected ? 'Vixora ON' : 'Vixora';
    setupBanner.hidden = true;
  } else {
    engineBadge.textContent = 'Setup';
    setupBanner.hidden = false;
  }

  const active = ['running', 'paused', 'awaiting_confirmation', 'awaiting_user'].includes(st.status);
  statusDot.className = 'dot';
  if (st.status === 'running') { statusDot.classList.add('running'); statusText.textContent = 'Running autonomously…'; }
  else if (st.status === 'paused') { statusDot.classList.add('paused'); statusText.textContent = 'Paused'; }
  else if (st.status === 'awaiting_confirmation') { statusDot.classList.add('paused'); statusText.textContent = 'Waiting for approval'; }
  else if (st.status === 'awaiting_user') { statusDot.classList.add('paused'); statusText.textContent = 'Waiting for you'; }
  else if (st.status === 'done') { statusDot.classList.add('ok'); statusText.textContent = 'Done'; }
  else if (st.status === 'error') { statusDot.classList.add('error'); statusText.textContent = 'Error'; }
  else if (st.status === 'stopped') { statusText.textContent = 'Stopped'; }
  else { statusText.textContent = relayConnected ? 'Ready (Vixora paired)' : 'Ready'; }

  focusTabBtn.hidden = typeof st.agentTabId !== 'number';
  runBtn.disabled = active;
  controlsBar.hidden = !active;
  alwaysStopBtn.hidden = !active;
  progressWrap.hidden = !active && st.step === 0;
  pauseBtn.hidden = st.status !== 'running';
  resumeBtn.hidden = st.status !== 'paused';

  const maxSteps = Math.max(1, Number(st.maxSteps) || 40);
  const curStep = Number(st.step) || 0;
  stepLabel.textContent = st.currentLabel || 'Working…';
  stepCounter.textContent = curStep + ' / ' + maxSteps;
  progressFill.style.width = Math.min(100, Math.round((curStep / maxSteps) * 100)) + '%';

  // Interactive prompt card
  if (st.pendingPrompt) {
    promptCard.hidden = false;
    promptTitle.textContent = st.pendingPrompt.title || 'Confirmation Required';
    promptMessage.textContent = st.pendingPrompt.message || '';
    if (st.pendingPrompt.detail) {
      promptDetail.hidden = false;
      promptDetail.textContent = st.pendingPrompt.detail;
    } else {
      promptDetail.hidden = true;
    }
    promptApproveBtn.textContent = st.pendingPrompt.actionLabel || 'Approve';
    promptSkipBtn.hidden = st.pendingPrompt.kind !== 'confirm';
    promptReplyInput.hidden = !st.pendingPrompt.allowTextReply;
  } else {
    promptCard.hidden = true;
    promptReplyInput.value = '';
  }

  // Attached file chip
  if (st.attachedFile && st.attachedFile.name) {
    attachedChip.hidden = false;
    attachedName.textContent = st.attachedFile.name;
  } else {
    attachedChip.hidden = true;
  }

  // Steps list
  const steps = Array.isArray(st.steps) ? st.steps : [];
  emptyState.hidden = steps.length > 0 || Boolean(st.finalSummary) || Boolean(st.error);

  const sig = String(st.startedAt || '') + ':' + steps.length + ':' + (steps[steps.length - 1]?.id || '');
  if (sig !== lastRenderedSig) {
    stepsList.innerHTML = '';
    for (const s of steps) {
      const card = document.createElement('div');
      card.className = 'step-card' + (s.status === 'error' ? ' error' : s.status === 'paused' ? ' paused' : '');
      const head = document.createElement('div');
      head.className = 'step-head';
      const tag = document.createElement('span');
      tag.className = 'step-tag';
      tag.textContent = (s.step > 0 ? '#' + s.step + ' · ' : '') + (s.action || 'step');
      const time = document.createElement('span');
      time.className = 'step-time';
      time.textContent = formatTime(s.timestamp);
      head.appendChild(tag);
      head.appendChild(time);

      const lbl = document.createElement('div');
      lbl.className = 'step-label';
      lbl.textContent = s.label || s.action || 'Action';

      const th = document.createElement('div');
      th.className = 'step-thought';
      th.textContent = s.thought || s.detail || '';

      card.appendChild(head);
      card.appendChild(lbl);
      if (th.textContent) card.appendChild(th);
      stepsList.appendChild(card);
    }
    lastRenderedSig = sig;
    logArea.scrollTop = logArea.scrollHeight;
  }

  // Final summary or error card
  if (st.error) {
    summaryCard.hidden = false;
    summaryCard.className = 'summary-card error';
    summaryTitle.textContent = 'Stopped with Error';
    summaryText.textContent = st.error;
  } else if (st.finalSummary && !active) {
    summaryCard.hidden = false;
    summaryCard.className = 'summary-card';
    summaryTitle.textContent = st.status === 'stopped' ? 'Stopped' : 'Task Complete';
    summaryText.textContent = st.finalSummary;
  } else {
    summaryCard.hidden = true;
  }
}

function refresh() {
  chrome.runtime.sendMessage({ type: 'AGENT_GET_STATE' }, (res) => {
    if (res && res.ok) renderState(res);
  });
}

function startTask() {
  const goal = goalInput.value.trim();
  if (!goal) return;
  runBtn.disabled = true;
  chrome.runtime.sendMessage({ type: 'AGENT_START', goal }, () => {
    goalInput.value = '';
    setTimeout(refresh, 150);
  });
}

runBtn.addEventListener('click', startTask);
goalInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    startTask();
  }
});

// Escape key stops agent even when side panel is focused
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    chrome.runtime.sendMessage({ type: 'AGENT_STOP', reason: 'Stopped via Escape key.' });
  }
});

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    goalInput.value = chip.getAttribute('data-goal') || '';
    goalInput.focus();
  });
});

pauseBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'AGENT_PAUSE' }));
resumeBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'AGENT_RESUME' }));
stopBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'AGENT_STOP', reason: 'Stopped by user.' }));
alwaysStopBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'AGENT_STOP', reason: 'Emergency stop clicked.' }));

promptApproveBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({
    type: 'AGENT_RESOLVE_PROMPT',
    decision: 'approve',
    reply: promptReplyInput.value.trim()
  });
});
promptSkipBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'AGENT_RESOLVE_PROMPT', decision: 'skip' });
});
promptStopBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'AGENT_RESOLVE_PROMPT', decision: 'stop' });
});

optionsBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }));
openSetupBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }));
focusTabBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'FOCUS_AGENT_TAB' }));

fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    summaryCard.hidden = false;
    summaryCard.className = 'summary-card error';
    summaryTitle.textContent = 'File too large';
    summaryText.textContent = 'Please choose a file smaller than 5 MB.';
    fileInput.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    chrome.runtime.sendMessage({
      type: 'AGENT_ATTACH_FILE',
      file: {
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        base64: String(reader.result || '')
      }
    });
  };
  reader.readAsDataURL(file);
  fileInput.value = '';
});

clearAttachBtn.addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'AGENT_ATTACH_FILE', file: null });
});

clearLogBtn.addEventListener('click', () => {
  lastRenderedSig = '';
  stepsList.innerHTML = '';
  chrome.runtime.sendMessage({ type: 'AGENT_CLEAR_STEPS' });
});

copySummaryBtn.addEventListener('click', () => {
  navigator.clipboard?.writeText(summaryText.textContent || '').catch(() => {});
  copySummaryBtn.textContent = 'Copied';
  setTimeout(() => { copySummaryBtn.textContent = 'Copy'; }, 1200);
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

chrome.runtime.onMessage.addListener((msg) => {
  if (msg?.type === 'AGENT_STATE') {
    refresh();
  }
});

refresh();
setInterval(refresh, 1500);
`;
