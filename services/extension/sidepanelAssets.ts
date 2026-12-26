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
        <button id="connectPillBtn" class="connect-pill" title="1-click direct connect to Vixora">Connect</button>
        <button id="focusTabBtn" class="icon-btn" title="Focus AI Agent tab" hidden>↗</button>
        <button id="optionsBtn" class="icon-btn" title="Open Settings / API Key">⚙</button>
      </div>
    </header>

    <nav class="tabs-bar">
      <button id="tabChatBtn" class="tab-btn active" data-tab="chat">Chat &amp; Voice</button>
      <button id="tabScheduleBtn" class="tab-btn" data-tab="schedule">
        Schedule <span id="schedCountBadge" class="tab-badge" hidden>0</span>
      </button>
    </nav>

    <div id="setupBanner" class="banner warn" hidden>
      <div>
        <strong>Connect to Vixora in 1 click</strong>
        <p id="setupBannerText">Click Connect to link directly with Vixora — auto-reconnect stays on.</p>
      </div>
      <button id="bannerConnectBtn" class="btn-sm primary">Connect</button>
    </div>

    <!-- LIVE VOICE BAR -->
    <div id="voiceBar" class="voice-bar" hidden>
      <div class="voice-wave" id="voiceWave">
        <span></span><span></span><span></span><span></span>
      </div>
      <div class="voice-info">
        <div class="voice-status" id="voiceStatus">Listening live…</div>
        <div class="voice-transcript" id="voiceTranscript">Speak a question, task, or scheduled command.</div>
      </div>
      <div class="voice-actions">
        <button id="voiceTtsBtn" class="icon-btn sm active" title="Toggle spoken replies">🔊</button>
        <button id="voiceStopBtn" class="btn-sm danger">End</button>
      </div>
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

    <!-- CHAT & LIVE AGENT VIEW -->
    <main class="log-area" id="chatView">
      <div id="emptyState" class="empty">
        <div class="empty-icon">✦</div>
        <h2>Ask a question, run a task, or schedule one</h2>
        <p>I automatically tell questions apart from browser tasks and schedules. Tap <strong>🎙</strong> for hands-free Live Voice.</p>
        <div class="chips">
          <button class="chip" data-goal="What is on this page? Give me a concise summary.">
            <span class="chip-tag q">Ask</span> Summarize current page
          </button>
          <button class="chip" data-goal="Open Gmail, write a draft to test@example.com with subject 'Hello' and body 'Testing my agent', but don't send it.">
            <span class="chip-tag t">Task</span> Gmail Draft Test
          </button>
          <button class="chip" data-goal="In 5 minutes open YouTube and search for AI agents tutorial">
            <span class="chip-tag s">Schedule</span> YouTube in 5 min
          </button>
        </div>
      </div>

      <div id="chatList" class="chat-list"></div>
      <div id="stepsList" class="steps-list"></div>

      <div id="summaryCard" class="summary-card" hidden>
        <div class="summary-head">
          <span id="summaryTitle">Task Complete</span>
          <button id="copySummaryBtn" class="link-btn">Copy</button>
        </div>
        <p id="summaryText"></p>
      </div>
    </main>

    <!-- SCHEDULED TASKS VIEW -->
    <section class="sched-view" id="scheduleView" hidden>
      <div class="sched-card">
        <h3>Schedule a Task</h3>
        <textarea id="schedGoalInput" rows="2" placeholder="e.g. Open Gmail and check for urgent emails from my team"></textarea>
        <div class="quick-times">
          <button type="button" class="time-chip" data-mins="1">1m</button>
          <button type="button" class="time-chip" data-mins="5">5m</button>
          <button type="button" class="time-chip" data-mins="15">15m</button>
          <button type="button" class="time-chip" data-mins="60">1h</button>
          <button type="button" class="time-chip" data-preset="tomorrow9">Tomorrow 9am</button>
        </div>
        <div class="sched-row">
          <input id="schedTimeInput" type="datetime-local" />
          <select id="schedRepeatInput">
            <option value="once">Once</option>
            <option value="hourly">Hourly</option>
            <option value="daily">Daily</option>
          </select>
        </div>
        <button id="schedCreateBtn" class="btn primary" style="width: 100%; margin-top: 8px;">Schedule Task</button>
        <div id="schedMsg" class="sched-msg"></div>
      </div>

      <div class="sched-list-head">
        <span>Scheduled &amp; Recent</span>
        <span id="schedTotalLabel">0 tasks</span>
      </div>
      <div id="schedList" class="sched-list"></div>
    </section>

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
        <button id="voiceBtn" class="voice-btn" title="Start / Stop Live Voice">🎙</button>
        <textarea
          id="goalInput"
          rows="2"
          placeholder="Ask a question, give a task, or say 'in 10 min…'"
        ></textarea>
        <button id="runBtn" class="send-btn" title="Send">▶</button>
      </div>
      <div class="footer-links">
        <button id="clearLogBtn" class="link-btn">Clear chat &amp; steps</button>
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
  --sky: #38bdf8;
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
  padding: 11px 12px;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  gap: 8px;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
}

.logo {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: linear-gradient(135deg, #fb923c, #ea580c);
  display: grid;
  place-items: center;
  font-weight: 900;
  font-size: 14px;
  color: #fff;
  box-shadow: 0 4px 12px rgba(249, 115, 22, 0.35);
}

.header h1 {
  font-size: 13px;
  font-weight: 800;
  letter-spacing: -0.01em;
}

.subtitle {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 10.5px;
  color: var(--muted);
  margin-top: 1px;
}

.dot {
  width: 7px;
  height: 7px;
  border-radius: 99px;
  background: #64748b;
  flex-shrink: 0;
}
.dot.running { background: var(--accent); box-shadow: 0 0 8px var(--accent); }
.dot.paused { background: var(--warn); box-shadow: 0 0 8px var(--warn); }
.dot.ok { background: var(--ok); box-shadow: 0 0 8px var(--ok); }
.dot.error { background: var(--danger); }

.header-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.connect-pill {
  font-size: 10px;
  font-weight: 800;
  padding: 5px 9px;
  border-radius: 99px;
  border: 1px solid rgba(249, 115, 22, 0.55);
  background: rgba(249, 115, 22, 0.16);
  color: #fdba74;
  cursor: pointer;
  white-space: nowrap;
}
.connect-pill:hover { background: rgba(249, 115, 22, 0.28); }
.connect-pill.connected {
  border-color: rgba(16, 185, 129, 0.5);
  background: rgba(16, 185, 129, 0.16);
  color: #6ee7b7;
}
.connect-pill.reconnecting {
  border-color: rgba(245, 158, 11, 0.5);
  background: rgba(245, 158, 11, 0.16);
  color: #fcd34d;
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
.icon-btn.sm { width: 26px; height: 26px; font-size: 12px; }
.icon-btn:hover { border-color: var(--accent); color: var(--accent); }
.icon-btn.active { border-color: rgba(56, 189, 248, 0.55); background: rgba(56, 189, 248, 0.14); }

.tabs-bar {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: var(--surface);
  border-bottom: 1px solid var(--border);
  padding: 0 10px;
}
.tab-btn {
  border: none;
  background: none;
  color: var(--muted);
  font-size: 11.5px;
  font-weight: 700;
  padding: 8px 6px;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}
.tab-btn.active {
  color: #fff;
  border-bottom-color: var(--accent);
}
.tab-badge {
  background: var(--accent);
  color: #fff;
  border-radius: 99px;
  padding: 1px 6px;
  font-size: 9.5px;
  font-weight: 800;
}

.banner {
  margin: 9px 12px 0;
  padding: 9px 11px;
  border-radius: 11px;
  border: 1px solid rgba(245, 158, 11, 0.35);
  background: rgba(245, 158, 11, 0.1);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 11px;
}
.banner p { color: #cbd5e1; margin-top: 2px; line-height: 1.3; }

/* LIVE VOICE BAR */
.voice-bar {
  margin: 8px 12px 0;
  padding: 9px 11px;
  border-radius: 12px;
  border: 1px solid rgba(249, 115, 22, 0.55);
  background: linear-gradient(135deg, rgba(249, 115, 22, 0.18), rgba(14, 165, 233, 0.12));
  display: flex;
  align-items: center;
  gap: 10px;
}
.voice-wave {
  display: flex;
  align-items: center;
  gap: 3px;
  height: 20px;
  flex-shrink: 0;
}
.voice-wave span {
  width: 3px;
  height: 8px;
  border-radius: 99px;
  background: var(--accent);
  animation: vwave 0.9s ease-in-out infinite;
}
.voice-wave span:nth-child(2) { animation-delay: 0.15s; height: 14px; }
.voice-wave span:nth-child(3) { animation-delay: 0.3s; height: 18px; }
.voice-wave span:nth-child(4) { animation-delay: 0.45s; height: 11px; }
.voice-wave.speaking span { background: var(--sky); }
.voice-wave.idle span { animation: none; height: 6px; opacity: 0.5; }
@keyframes vwave {
  0%, 100% { transform: scaleY(0.5); }
  50% { transform: scaleY(1.25); }
}
.voice-info { flex: 1; min-width: 0; }
.voice-status { font-size: 11px; font-weight: 800; color: #fdba74; }
.voice-transcript {
  font-size: 11px;
  color: #e2e8f0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 1px;
}
.voice-actions { display: flex; align-items: center; gap: 5px; }

.prompt-card {
  margin: 8px 12px 0;
  padding: 11px;
  border-radius: 12px;
  border: 1px solid rgba(249, 115, 22, 0.5);
  background: rgba(249, 115, 22, 0.12);
}
.prompt-title { font-size: 11.5px; font-weight: 800; color: #fdba74; margin-bottom: 4px; }
.prompt-message { font-size: 11.5px; line-height: 1.38; color: #f8fafc; }
.prompt-detail {
  margin-top: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  background: rgba(15, 23, 42, 0.65);
  font-size: 10.5px;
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
.prompt-actions { display: flex; gap: 6px; margin-top: 9px; }

.log-area, .sched-view {
  flex: 1;
  overflow-y: auto;
  padding: 11px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.empty {
  margin: auto 0;
  text-align: center;
  padding: 14px 8px;
}
.empty-icon { font-size: 26px; color: var(--accent); margin-bottom: 7px; }
.empty h2 { font-size: 14px; font-weight: 800; margin-bottom: 5px; }
.empty p { font-size: 11.5px; color: var(--muted); line-height: 1.45; margin-bottom: 13px; }

.chips { display: flex; flex-direction: column; gap: 6px; }
.chip {
  width: 100%;
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: #e2e8f0;
  font-size: 11.5px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 7px;
}
.chip:hover { border-color: var(--accent); background: rgba(249, 115, 22, 0.08); }
.chip-tag {
  font-size: 9px;
  font-weight: 800;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 5px;
}
.chip-tag.q { background: rgba(56, 189, 248, 0.18); color: #7dd3fc; }
.chip-tag.t { background: rgba(249, 115, 22, 0.2); color: #fdba74; }
.chip-tag.s { background: rgba(167, 139, 250, 0.2); color: #c4b5fd; }

.chat-list { display: flex; flex-direction: column; gap: 7px; }
.chat-bubble {
  max-width: 92%;
  padding: 8px 10px;
  border-radius: 11px;
  font-size: 12px;
  line-height: 1.42;
  white-space: pre-wrap;
  word-break: break-word;
  border: 1px solid var(--border);
}
.chat-bubble.user {
  align-self: flex-end;
  background: rgba(249, 115, 22, 0.16);
  border-color: rgba(249, 115, 22, 0.35);
  color: #fff;
}
.chat-bubble.assistant {
  align-self: flex-start;
  background: var(--surface);
  color: #e2e8f0;
}
.chat-bubble.schedule {
  align-self: flex-start;
  background: rgba(139, 92, 246, 0.14);
  border-color: rgba(139, 92, 246, 0.4);
  color: #ede9fe;
}
.chat-bubble.task {
  align-self: flex-start;
  background: rgba(249, 115, 22, 0.1);
  border-color: rgba(249, 115, 22, 0.3);
  color: #ffedd5;
}
.chat-bubble.error {
  align-self: flex-start;
  background: rgba(239, 68, 68, 0.12);
  border-color: rgba(239, 68, 68, 0.4);
  color: #fecaca;
}
.chat-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 9.5px;
  color: var(--muted);
  margin-bottom: 3px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.steps-list { display: flex; flex-direction: column; gap: 6px; }
.step-card {
  padding: 8px 10px;
  border-radius: 10px;
  border: 1px solid var(--border);
  background: var(--surface);
  font-size: 11.5px;
}
.step-card.error { border-color: rgba(239, 68, 68, 0.4); background: rgba(239, 68, 68, 0.07); }
.step-card.paused { border-color: rgba(245, 158, 11, 0.45); background: rgba(245, 158, 11, 0.07); }
.step-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 2px; }
.step-tag { font-size: 9.5px; font-weight: 800; text-transform: uppercase; color: #fdba74; }
.step-time { font-size: 9.5px; color: #64748b; }
.step-label { font-weight: 700; color: #f8fafc; margin-bottom: 2px; }
.step-thought { font-size: 10.5px; color: var(--muted); line-height: 1.35; word-break: break-word; }

.summary-card {
  padding: 11px;
  border-radius: 11px;
  border: 1px solid rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.09);
  font-size: 11.5px;
  line-height: 1.42;
}
.summary-card.error { border-color: rgba(239, 68, 68, 0.45); background: rgba(239, 68, 68, 0.09); }
.summary-head { display: flex; align-items: center; justify-content: space-between; font-weight: 800; color: #6ee7b7; margin-bottom: 4px; }
.summary-card.error .summary-head { color: #fca5a5; }

/* SCHEDULE VIEW */
.sched-card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 11px;
}
.sched-card h3 { font-size: 12px; font-weight: 800; margin-bottom: 7px; color: #f8fafc; }
.sched-card textarea, .sched-row input, .sched-row select {
  width: 100%;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: #020617;
  color: var(--text);
  font-size: 11.5px;
  outline: none;
}
.sched-card textarea:focus, .sched-row input:focus, .sched-row select:focus { border-color: var(--accent); }
.quick-times { display: flex; flex-wrap: wrap; gap: 5px; margin: 7px 0; }
.time-chip {
  padding: 4px 8px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface-2);
  color: #e2e8f0;
  font-size: 10.5px;
  font-weight: 700;
  cursor: pointer;
}
.time-chip:hover { border-color: var(--accent); color: #fdba74; }
.sched-row { display: grid; grid-template-columns: 1.5fr 0.8fr; gap: 6px; }
.sched-msg { font-size: 11px; margin-top: 6px; min-height: 14px; color: #6ee7b7; }
.sched-msg.err { color: #fca5a5; }

.sched-list-head {
  display: flex;
  justify-content: space-between;
  font-size: 10.5px;
  font-weight: 800;
  text-transform: uppercase;
  color: var(--muted);
  margin-top: 4px;
}
.sched-list { display: flex; flex-direction: column; gap: 7px; }
.sched-item {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 11px;
  padding: 9px 10px;
  font-size: 11.5px;
}
.sched-item-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; margin-bottom: 4px; }
.sched-status {
  font-size: 9.5px;
  font-weight: 800;
  text-transform: uppercase;
  padding: 2px 6px;
  border-radius: 5px;
  background: rgba(139, 92, 246, 0.2);
  color: #c4b5fd;
}
.sched-status.running { background: rgba(249, 115, 22, 0.2); color: #fdba74; }
.sched-status.completed { background: rgba(16, 185, 129, 0.2); color: #6ee7b7; }
.sched-status.failed { background: rgba(239, 68, 68, 0.2); color: #fca5a5; }
.sched-status.paused { background: rgba(100, 116, 139, 0.25); color: #cbd5e1; }
.sched-goal { font-weight: 700; color: #f8fafc; line-height: 1.35; }
.sched-when { font-size: 10.5px; color: var(--muted); margin-top: 3px; }
.sched-summary { font-size: 10.5px; color: #94a3b8; margin-top: 4px; line-height: 1.32; }
.sched-actions { display: flex; gap: 6px; margin-top: 7px; }
.sched-empty { text-align: center; color: var(--muted); font-size: 11.5px; padding: 18px 8px; }

.progress-bar-wrap {
  padding: 7px 12px 4px;
  border-top: 1px solid var(--border);
  background: var(--surface);
}
.progress-meta { display: flex; justify-content: space-between; font-size: 10.5px; color: #cbd5e1; margin-bottom: 4px; }
#stepLabel { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 78%; }
.progress-track { height: 4px; border-radius: 99px; background: var(--surface-2); overflow: hidden; }
.progress-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #f97316, #fb923c); transition: width 220ms ease; }

.controls-bar { display: flex; gap: 7px; padding: 7px 12px; background: var(--surface); border-top: 1px solid var(--border); }

.btn, .btn-sm {
  flex: 1;
  border: none;
  border-radius: 9px;
  padding: 8px 10px;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  color: #fff;
}
.btn-sm { flex: none; padding: 5px 9px; font-size: 10.5px; }
.btn.primary, .btn-sm.primary { background: var(--accent); }
.btn.primary:hover, .btn-sm.primary:hover { background: var(--accent-hover); }
.btn.secondary, .btn-sm.secondary { background: var(--surface-2); border: 1px solid var(--border); color: #e2e8f0; }
.btn.danger, .btn-sm.danger { background: #dc2626; }

.composer { padding: 9px 11px 8px; background: var(--surface); border-top: 1px solid var(--border); }
.attached-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  margin-bottom: 5px;
  border-radius: 99px;
  background: rgba(56, 189, 248, 0.14);
  border: 1px solid rgba(56, 189, 248, 0.35);
  color: #7dd3fc;
  font-size: 10.5px;
}
.attached-chip button { background: none; border: none; color: #7dd3fc; cursor: pointer; font-weight: 900; }

.composer-row { display: flex; align-items: flex-end; gap: 5px; }
.attach-btn, .voice-btn {
  width: 32px;
  height: 36px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: #020617;
  color: #fff;
  display: grid;
  place-items: center;
  cursor: pointer;
  font-size: 14px;
  flex-shrink: 0;
}
.attach-btn:hover, .voice-btn:hover { border-color: var(--accent); }
.voice-btn.live {
  background: var(--accent);
  border-color: var(--accent);
  box-shadow: 0 0 12px rgba(249, 115, 22, 0.6);
}

#goalInput {
  flex: 1;
  min-height: 36px;
  max-height: 100px;
  padding: 8px 9px;
  border-radius: 9px;
  border: 1px solid var(--border);
  background: #020617;
  color: var(--text);
  font-size: 12px;
  line-height: 1.35;
  resize: vertical;
  outline: none;
}
#goalInput:focus { border-color: var(--accent); }

.send-btn {
  width: 34px;
  height: 36px;
  border-radius: 9px;
  border: none;
  background: var(--accent);
  color: #fff;
  font-size: 13px;
  font-weight: 900;
  cursor: pointer;
  flex-shrink: 0;
}
.send-btn:disabled { opacity: 0.45; cursor: not-allowed; }

.footer-links { display: flex; align-items: center; justify-content: space-between; margin-top: 6px; }
.link-btn { background: none; border: none; color: var(--muted); font-size: 10.5px; cursor: pointer; }
.link-btn:hover { color: #f8fafc; }
.danger-text { color: #f87171; }
`;

export const SIDEPANEL_JS = `const statusDot = document.getElementById('statusDot');
const statusText = document.getElementById('statusText');
const connectPillBtn = document.getElementById('connectPillBtn');
const focusTabBtn = document.getElementById('focusTabBtn');
const optionsBtn = document.getElementById('optionsBtn');
const tabChatBtn = document.getElementById('tabChatBtn');
const tabScheduleBtn = document.getElementById('tabScheduleBtn');
const schedCountBadge = document.getElementById('schedCountBadge');
const chatView = document.getElementById('chatView');
const scheduleView = document.getElementById('scheduleView');
const setupBanner = document.getElementById('setupBanner');
const setupBannerText = document.getElementById('setupBannerText');
const bannerConnectBtn = document.getElementById('bannerConnectBtn');
const voiceBar = document.getElementById('voiceBar');
const voiceWave = document.getElementById('voiceWave');
const voiceStatus = document.getElementById('voiceStatus');
const voiceTranscript = document.getElementById('voiceTranscript');
const voiceTtsBtn = document.getElementById('voiceTtsBtn');
const voiceStopBtn = document.getElementById('voiceStopBtn');
const voiceBtn = document.getElementById('voiceBtn');
const promptCard = document.getElementById('promptCard');
const promptTitle = document.getElementById('promptTitle');
const promptMessage = document.getElementById('promptMessage');
const promptDetail = document.getElementById('promptDetail');
const promptReplyInput = document.getElementById('promptReplyInput');
const promptApproveBtn = document.getElementById('promptApproveBtn');
const promptSkipBtn = document.getElementById('promptSkipBtn');
const promptStopBtn = document.getElementById('promptStopBtn');
const emptyState = document.getElementById('emptyState');
const chatList = document.getElementById('chatList');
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
const schedGoalInput = document.getElementById('schedGoalInput');
const schedTimeInput = document.getElementById('schedTimeInput');
const schedRepeatInput = document.getElementById('schedRepeatInput');
const schedCreateBtn = document.getElementById('schedCreateBtn');
const schedMsg = document.getElementById('schedMsg');
const schedTotalLabel = document.getElementById('schedTotalLabel');
const schedList = document.getElementById('schedList');

let lastStepsSig = '';
let lastChatSig = '';
let lastSchedSig = '';
let currentRelayConnected = false;
let lastSpokenId = '';
let currentTab = 'chat';

// Live Voice state
let voiceActive = false;
let ttsEnabled = true;
let recognition = null;
let restartVoiceTimer = null;

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatDueCountdown(iso) {
  const ms = Date.parse(iso) - Date.now();
  const dateStr = new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (!Number.isFinite(ms)) return '';
  if (ms <= 0) return 'Due now · ' + dateStr;
  const mins = Math.round(ms / 60000);
  if (mins < 1) return 'In <1 min · ' + dateStr;
  if (mins < 60) return 'In ' + mins + 'm · ' + dateStr;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return 'In ' + hrs + 'h' + (rem ? ' ' + rem + 'm' : '') + ' · ' + dateStr;
}

function toDatetimeLocalValue(dateObj) {
  const pad = (n) => String(n).padStart(2, '0');
  return (
    dateObj.getFullYear() + '-' +
    pad(dateObj.getMonth() + 1) + '-' +
    pad(dateObj.getDate()) + 'T' +
    pad(dateObj.getHours()) + ':' +
    pad(dateObj.getMinutes())
  );
}

// Default schedule input to +10 minutes
schedTimeInput.value = toDatetimeLocalValue(new Date(Date.now() + 10 * 60000));

function switchTab(tab) {
  currentTab = tab;
  tabChatBtn.classList.toggle('active', tab === 'chat');
  tabScheduleBtn.classList.toggle('active', tab === 'schedule');
  chatView.hidden = tab !== 'chat';
  scheduleView.hidden = tab !== 'schedule';
}

tabChatBtn.addEventListener('click', () => switchTab('chat'));
tabScheduleBtn.addEventListener('click', () => switchTab('schedule'));

// Quick 1-click connect / reconnect
function triggerDirectConnect() {
  connectPillBtn.textContent = 'Connecting…';
  connectPillBtn.className = 'connect-pill reconnecting';
  bannerConnectBtn.disabled = true;
  chrome.runtime.sendMessage({ type: 'VIXORA_DIRECT_CONNECT' }, (res) => {
    bannerConnectBtn.disabled = false;
    if (!res?.ok) {
      setupBanner.hidden = false;
      setupBannerText.textContent = res?.error || 'Could not connect. Check Server URL in Settings.';
    }
    refresh();
  });
}

connectPillBtn.addEventListener('click', () => {
  if (currentRelayConnected) {
    chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' });
  } else {
    triggerDirectConnect();
  }
});
bannerConnectBtn.addEventListener('click', triggerDirectConnect);

function renderScheduleList(tasks) {
  const list = Array.isArray(tasks) ? tasks : [];
  const upcomingCount = list.filter((t) => t.status === 'scheduled' || t.status === 'running').length;
  schedCountBadge.textContent = String(upcomingCount);
  schedCountBadge.hidden = upcomingCount === 0;
  schedTotalLabel.textContent = list.length + (list.length === 1 ? ' task' : ' tasks');

  const sig = list.map((t) => t.id + ':' + t.status + ':' + t.paused + ':' + t.scheduledFor + ':' + (t.lastSummary || '')).join('|') + ':' + Math.floor(Date.now() / 30000);
  if (sig === lastSchedSig) return;
  lastSchedSig = sig;

  schedList.textContent = '';
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'sched-empty';
    empty.textContent = 'No scheduled tasks yet. Create one above or say "In 5 minutes open YouTube" in Chat or Live Voice.';
    schedList.appendChild(empty);
    return;
  }

  for (const t of list) {
    const card = document.createElement('div');
    card.className = 'sched-item';

    const head = document.createElement('div');
    head.className = 'sched-item-head';
    const badge = document.createElement('span');
    badge.className = 'sched-status ' + (t.status || 'scheduled');
    badge.textContent = t.paused ? 'paused' : (t.status || 'scheduled');
    const rep = document.createElement('span');
    rep.style.fontSize = '10px';
    rep.style.color = '#94a3b8';
    rep.textContent = (t.repeat || 'once').toUpperCase();
    head.appendChild(badge);
    head.appendChild(rep);

    const goal = document.createElement('div');
    goal.className = 'sched-goal';
    goal.textContent = t.goal;

    const when = document.createElement('div');
    when.className = 'sched-when';
    when.textContent = t.status === 'scheduled' ? formatDueCountdown(t.scheduledFor) : ('Last: ' + (t.lastRunAt ? formatTime(t.lastRunAt) : '—'));

    card.appendChild(head);
    card.appendChild(goal);
    card.appendChild(when);

    if (t.lastSummary) {
      const sum = document.createElement('div');
      sum.className = 'sched-summary';
      sum.textContent = t.lastSummary;
      card.appendChild(sum);
    }

    const actions = document.createElement('div');
    actions.className = 'sched-actions';

    const runNowBtn = document.createElement('button');
    runNowBtn.className = 'btn-sm primary';
    runNowBtn.textContent = 'Run Now';
    runNowBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SCHED_RUN_NOW', id: t.id }, () => {
        switchTab('chat');
        setTimeout(refresh, 200);
      });
    });

    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'btn-sm secondary';
    toggleBtn.textContent = t.paused ? 'Resume' : 'Pause';
    toggleBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SCHED_TOGGLE_PAUSE', id: t.id }, refresh);
    });

    const delBtn = document.createElement('button');
    delBtn.className = 'btn-sm danger';
    delBtn.textContent = 'Delete';
    delBtn.addEventListener('click', () => {
      chrome.runtime.sendMessage({ type: 'SCHED_DELETE', id: t.id }, refresh);
    });

    actions.appendChild(runNowBtn);
    if (t.status === 'scheduled' || t.status === 'paused') actions.appendChild(toggleBtn);
    actions.appendChild(delBtn);
    card.appendChild(actions);
    schedList.appendChild(card);
  }
}

function renderState(payload) {
  const st = payload?.state || {};
  const hasGemini = Boolean(payload?.hasGeminiKey);
  const hasToken = Boolean(payload?.hasToken);
  const relay = payload?.status || st?.relay || {};
  const relayConnected = Boolean(relay.connected);
  const reconnecting = Boolean(relay.reconnecting);
  currentRelayConnected = relayConnected;

  if (relayConnected) {
    connectPillBtn.textContent = 'Connected ●';
    connectPillBtn.className = 'connect-pill connected';
    setupBanner.hidden = true;
  } else if (reconnecting) {
    connectPillBtn.textContent = 'Reconnecting…';
    connectPillBtn.className = 'connect-pill reconnecting';
    setupBanner.hidden = true;
  } else {
    connectPillBtn.textContent = 'Connect';
    connectPillBtn.className = 'connect-pill';
    setupBanner.hidden = hasGemini || hasToken;
    if (relay.lastError && !hasGemini) {
      setupBanner.hidden = false;
      setupBannerText.textContent = relay.lastError;
    }
  }

  const active = ['running', 'paused', 'awaiting_confirmation', 'awaiting_user'].includes(st.status);
  statusDot.className = 'dot';
  if (st.status === 'running') { statusDot.classList.add('running'); statusText.textContent = 'Running task…'; }
  else if (st.status === 'paused') { statusDot.classList.add('paused'); statusText.textContent = 'Paused'; }
  else if (st.status === 'awaiting_confirmation') { statusDot.classList.add('paused'); statusText.textContent = 'Waiting approval'; }
  else if (st.status === 'awaiting_user') { statusDot.classList.add('paused'); statusText.textContent = 'Waiting for you'; }
  else if (st.status === 'done') { statusDot.classList.add('ok'); statusText.textContent = relayConnected ? 'Done · Live' : 'Done'; }
  else if (st.status === 'error') { statusDot.classList.add('error'); statusText.textContent = 'Error'; }
  else if (relayConnected) { statusDot.classList.add('ok'); statusText.textContent = 'Live · Auto-reconnect'; }
  else if (reconnecting) { statusDot.classList.add('paused'); statusText.textContent = 'Auto-reconnecting…'; }
  else { statusText.textContent = hasGemini ? 'Gemini ready' : 'Not connected'; }

  focusTabBtn.hidden = typeof st.agentTabId !== 'number';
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

  // Chat messages + Steps
  const chats = Array.isArray(st.chatMessages) ? st.chatMessages : [];
  const steps = Array.isArray(st.steps) ? st.steps : [];
  emptyState.hidden = chats.length > 0 || steps.length > 0 || Boolean(st.finalSummary) || Boolean(st.error);

  const chatSig = chats.length + ':' + (chats[chats.length - 1]?.id || '');
  if (chatSig !== lastChatSig) {
    chatList.textContent = '';
    for (const m of chats) {
      const bubble = document.createElement('div');
      const roleClass = m.role === 'user' ? 'user' : (m.kind === 'schedule' ? 'schedule' : m.kind === 'task' ? 'task' : m.kind === 'error' ? 'error' : 'assistant');
      bubble.className = 'chat-bubble ' + roleClass;

      const meta = document.createElement('div');
      meta.className = 'chat-meta';
      const who = document.createElement('span');
      who.textContent = m.role === 'user' ? (m.meta?.fromVoice ? 'You (Voice)' : 'You') : (m.kind === 'schedule' ? 'Scheduled' : m.kind === 'task' ? 'Task' : 'Vixora');
      const tm = document.createElement('span');
      tm.textContent = formatTime(m.timestamp);
      meta.appendChild(who);
      meta.appendChild(tm);

      const body = document.createElement('div');
      body.textContent = m.text || '';

      bubble.appendChild(meta);
      bubble.appendChild(body);
      chatList.appendChild(bubble);
    }
    lastChatSig = chatSig;
    chatView.scrollTop = chatView.scrollHeight;
  }

  const stepSig = String(st.startedAt || '') + ':' + steps.length + ':' + (steps[steps.length - 1]?.id || '');
  if (stepSig !== lastStepsSig) {
    stepsList.textContent = '';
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
    lastStepsSig = stepSig;
    chatView.scrollTop = chatView.scrollHeight;
  }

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

  renderScheduleList(st.scheduledTasks || []);
}

function refresh() {
  chrome.runtime.sendMessage({ type: 'AGENT_GET_STATE' }, (res) => {
    if (res && res.ok) renderState(res);
  });
}

function sendMessageToAgent(text, fromVoice = false) {
  const clean = String(text || '').trim();
  if (!clean) return;
  runBtn.disabled = true;
  if (currentTab !== 'chat') switchTab('chat');
  chrome.runtime.sendMessage({ type: 'AGENT_SEND_MESSAGE', text: clean, fromVoice }, () => {
    runBtn.disabled = false;
    setTimeout(refresh, 150);
  });
}

runBtn.addEventListener('click', () => {
  const val = goalInput.value.trim();
  if (!val) return;
  goalInput.value = '';
  sendMessageToAgent(val, false);
});

goalInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey) {
    e.preventDefault();
    const val = goalInput.value.trim();
    if (!val) return;
    goalInput.value = '';
    sendMessageToAgent(val, false);
  }
});

// =========================================================================
// LIVE VOICE (Hands-free Web Speech API + Barge-in + Auto-Permission Tab)
// =========================================================================
function speakReply(text) {
  if (!ttsEnabled || !('speechSynthesis' in window) || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 1.04;
    utter.pitch = 1.0;
    utter.onstart = () => {
      voiceStatus.textContent = 'Speaking… (speak to interrupt)';
      voiceWave.className = 'voice-wave speaking';
    };
    utter.onend = () => {
      if (voiceActive) {
        voiceStatus.textContent = 'Listening live…';
        voiceWave.className = 'voice-wave';
      }
    };
    window.speechSynthesis.speak(utter);
  } catch {}
}

function stopLiveVoice() {
  voiceActive = false;
  if (restartVoiceTimer) { clearTimeout(restartVoiceTimer); restartVoiceTimer = null; }
  if (recognition) {
    try { recognition.onend = null; recognition.stop(); } catch {}
    recognition = null;
  }
  try { window.speechSynthesis?.cancel(); } catch {}
  voiceBar.hidden = true;
  voiceBtn.classList.remove('live');
}

function startRecognitionLoop() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) {
    voiceBar.hidden = false;
    voiceWave.className = 'voice-wave idle';
    voiceStatus.textContent = 'Voice unavailable';
    voiceTranscript.textContent = 'This browser does not support Web Speech recognition.';
    return;
  }
  try {
    recognition = new SR();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = navigator.language || 'en-US';

    recognition.onstart = () => {
      voiceStatus.textContent = 'Listening live…';
      voiceWave.className = 'voice-wave';
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const txt = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) finalChunk += txt;
        else interim += txt;
      }
      // Barge-in: cancel TTS if user starts talking
      if ((interim.trim() || finalChunk.trim()) && window.speechSynthesis?.speaking) {
        window.speechSynthesis.cancel();
      }
      if (interim.trim()) {
        voiceTranscript.textContent = '"' + interim.trim() + '"';
      }
      if (finalChunk.trim()) {
        const spoken = finalChunk.trim();
        voiceTranscript.textContent = 'You: ' + spoken;
        voiceStatus.textContent = 'Thinking…';
        sendMessageToAgent(spoken, true);
      }
    };

    recognition.onerror = (ev) => {
      const err = ev?.error || '';
      if (err === 'not-allowed' || err === 'service-not-allowed') {
        stopLiveVoice();
        chrome.runtime.sendMessage({ type: 'OPEN_MIC_PERMISSION' });
        return;
      }
      if (err === 'no-speech' || err === 'aborted') return;
      voiceStatus.textContent = 'Mic notice: ' + err;
    };

    recognition.onend = () => {
      if (voiceActive) {
        restartVoiceTimer = setTimeout(() => {
          if (voiceActive) startRecognitionLoop();
        }, 350);
      }
    };

    recognition.start();
  } catch (err) {
    voiceStatus.textContent = 'Could not start mic';
    voiceTranscript.textContent = err?.message || '';
  }
}

async function startLiveVoice() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
  } catch (err) {
    chrome.runtime.sendMessage({ type: 'OPEN_MIC_PERMISSION' });
    return;
  }
  voiceActive = true;
  voiceBar.hidden = false;
  voiceBtn.classList.add('live');
  voiceTranscript.textContent = 'Speak a question, task, or scheduled command.';
  switchTab('chat');
  startRecognitionLoop();
}

voiceBtn.addEventListener('click', () => {
  if (voiceActive) stopLiveVoice();
  else startLiveVoice();
});
voiceStopBtn.addEventListener('click', stopLiveVoice);
voiceTtsBtn.addEventListener('click', () => {
  ttsEnabled = !ttsEnabled;
  voiceTtsBtn.classList.toggle('active', ttsEnabled);
  voiceTtsBtn.textContent = ttsEnabled ? '🔊' : '🔇';
  if (!ttsEnabled) try { window.speechSynthesis?.cancel(); } catch {}
});

// =========================================================================
// SCHEDULE TAB HANDLERS
// =========================================================================
document.querySelectorAll('.time-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const mins = chip.getAttribute('data-mins');
    const preset = chip.getAttribute('data-preset');
    let d = new Date();
    if (mins) {
      d = new Date(Date.now() + Number(mins) * 60000);
    } else if (preset === 'tomorrow9') {
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
    }
    schedTimeInput.value = toDatetimeLocalValue(d);
  });
});

schedCreateBtn.addEventListener('click', () => {
  const goal = schedGoalInput.value.trim();
  const val = schedTimeInput.value;
  if (!goal) {
    schedMsg.className = 'sched-msg err';
    schedMsg.textContent = 'Enter a task instruction first.';
    return;
  }
  const dueDate = val ? new Date(val) : new Date(Date.now() + 5 * 60000);
  if (Number.isNaN(dueDate.getTime()) || dueDate.getTime() <= Date.now() + 5000) {
    schedMsg.className = 'sched-msg err';
    schedMsg.textContent = 'Choose a future time.';
    return;
  }
  chrome.runtime.sendMessage({
    type: 'SCHED_CREATE',
    goal,
    scheduledForIso: dueDate.toISOString(),
    repeat: schedRepeatInput.value || 'once'
  }, (res) => {
    if (res?.ok) {
      schedGoalInput.value = '';
      schedMsg.className = 'sched-msg';
      schedMsg.textContent = 'Scheduled! Chrome will run it automatically.';
      setTimeout(() => { schedMsg.textContent = ''; }, 3000);
      refresh();
    } else {
      schedMsg.className = 'sched-msg err';
      schedMsg.textContent = res?.error || 'Could not schedule task.';
    }
  });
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
promptSkipBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'AGENT_RESOLVE_PROMPT', decision: 'skip' }));
promptStopBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'AGENT_RESOLVE_PROMPT', decision: 'stop' }));

optionsBtn.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS' }));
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
  lastStepsSig = '';
  lastChatSig = '';
  stepsList.textContent = '';
  chatList.textContent = '';
  chrome.runtime.sendMessage({ type: 'AGENT_CLEAR_CHAT' });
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
  } else if (msg?.type === 'AGENT_SPEAK' && msg.event?.id && msg.event.id !== lastSpokenId) {
    lastSpokenId = msg.event.id;
    if (voiceActive) speakReply(msg.event.text);
  }
});

refresh();
setInterval(refresh, 1500);
`;
