export const MIC_PERMISSION_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Enable Microphone — Vixora Agent</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    body {
      min-height: 100vh;
      display: grid;
      place-items: center;
      background: #0b1120;
      color: #f8fafc;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #111827;
      border: 1px solid #263246;
      border-radius: 18px;
      padding: 28px;
      text-align: center;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
    }
    .icon {
      width: 58px;
      height: 58px;
      border-radius: 16px;
      margin: 0 auto 14px;
      background: linear-gradient(135deg, #fb923c, #ea580c);
      display: grid;
      place-items: center;
      font-size: 26px;
      box-shadow: 0 10px 24px rgba(249, 115, 22, 0.35);
    }
    h1 { font-size: 19px; font-weight: 800; margin-bottom: 8px; }
    p { font-size: 13px; color: #94a3b8; line-height: 1.5; margin-bottom: 20px; }
    button {
      width: 100%;
      padding: 12px 16px;
      border-radius: 11px;
      border: none;
      background: #f97316;
      color: #fff;
      font-size: 14px;
      font-weight: 800;
      cursor: pointer;
    }
    button:hover { background: #ea580c; }
    button.secondary { background: #1e293b; border: 1px solid #334155; margin-top: 10px; }
    .status {
      margin-top: 14px;
      font-size: 12.5px;
      min-height: 18px;
      color: #cbd5e1;
    }
    .status.ok { color: #34d399; font-weight: 700; }
    .status.err { color: #f87171; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">🎙</div>
    <h1>Enable Live Voice Microphone</h1>
    <p>Chrome requires a one-time microphone permission for extension voice commands. Once allowed, Live Voice inside the Vixora Side Panel works instantly every time.</p>
    <button id="allowBtn">Allow Microphone</button>
    <button id="closeBtn" class="secondary" hidden>Close This Tab</button>
    <div id="status" class="status"></div>
  </div>
  <script src="mic-permission.js"></script>
</body>
</html>
`;

export const MIC_PERMISSION_JS = `const allowBtn = document.getElementById('allowBtn');
const closeBtn = document.getElementById('closeBtn');
const statusEl = document.getElementById('status');

allowBtn.addEventListener('click', async () => {
  statusEl.className = 'status';
  statusEl.textContent = 'Requesting microphone access...';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach((t) => t.stop());
    statusEl.className = 'status ok';
    statusEl.textContent = 'Microphone enabled! Return to the Vixora Side Panel and click Live Voice.';
    allowBtn.hidden = true;
    closeBtn.hidden = false;
    chrome.runtime.sendMessage({ type: 'MIC_PERMISSION_GRANTED' }).catch(() => {});
  } catch (err) {
    statusEl.className = 'status err';
    statusEl.textContent = err && err.message
      ? 'Permission blocked: ' + err.message + '. Check Chrome site settings for this extension.'
      : 'Microphone permission was denied.';
  }
});

closeBtn.addEventListener('click', () => window.close());
`;
