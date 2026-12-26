import zlib from 'zlib';
import { buildBackgroundJs } from './extension/backgroundJs';
import { CONTENT_JS } from './extension/contentJs';
import { CURSOR_JS } from './extension/cursorJs';
import { OPTIONS_CSS, OPTIONS_HTML, OPTIONS_JS } from './extension/optionsAssets';
import { SIDEPANEL_CSS, SIDEPANEL_HTML, SIDEPANEL_JS } from './extension/sidepanelAssets';
import { AGENT_SYSTEM_PROMPT } from './extension/systemPrompt';
import { MIC_PERMISSION_HTML, MIC_PERMISSION_JS } from './extension/micPermissionAssets';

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

export function buildChromeExtensionZip(defaultServerOrigin: string, defaultConnectKey = ''): Buffer {
  const safeOrigin = defaultServerOrigin.replace(/\/+$/, '');

  const manifest = {
    manifest_version: 3,
    name: 'Vixora Autonomous Browser Agent',
    version: '2.1.0',
    description:
      'Autonomous Manifest V3 AI browser agent with 1-click Vixora direct connect & auto-reconnect, Live Voice commands, smart Question vs Task detection, scheduled tasks, smooth virtual cursor, and dedicated AI Agent tab group.',
    permissions: ['tabs', 'tabGroups', 'scripting', 'activeTab', 'storage', 'sidePanel', 'alarms', 'notifications'],
    optional_permissions: ['debugger'],
    host_permissions: ['<all_urls>'],
    action: {
      default_title: 'Open Vixora AI Browser Agent',
      default_icon: {
        '16': 'icons/icon16.png',
        '48': 'icons/icon48.png',
        '128': 'icons/icon128.png'
      }
    },
    side_panel: {
      default_path: 'sidepanel.html'
    },
    options_page: 'options.html',
    icons: {
      '16': 'icons/icon16.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png'
    },
    background: {
      service_worker: 'background.js'
    },
    content_scripts: [
      {
        matches: ['<all_urls>'],
        js: ['cursor.js', 'content.js'],
        run_at: 'document_idle',
        all_frames: true
      }
    ]
  };

  const backgroundJs = buildBackgroundJs(safeOrigin, defaultConnectKey);

  const readme = `# Vixora Autonomous Browser Agent (Manifest V3 — v2.1)

An autonomous AI browser agent built for Chrome Manifest V3 that connects directly to Vixora in **1 click** and automatically stays connected, supports **Live Voice** commands, understands **questions vs live tasks vs scheduled tasks**, animates a realistic on-screen cursor, and runs scheduled tasks automatically via \`chrome.alarms\`.

Works in **two modes**:
1. **Vixora Direct Connect (Zero-Key, Recommended)**: Install the extension and click **Connect** in the Side Panel — connects immediately to your Vixora server with automatic keepalive & auto-reconnect.
2. **Standalone Gemini Mode**: Optionally add your own Gemini API key in Extension Options (stored strictly in \`chrome.storage.local\`).

## Step-by-Step Installation
1. Unzip \`vixora-chrome-companion.zip\` to a permanent folder on your computer.
2. Open Chrome and go to \`chrome://extensions\`.
3. Toggle **Developer mode** ON (top-right corner).
4. Click **Load unpacked** and select the unzipped folder containing \`manifest.json\`.
5. Click the **Vixora Autonomous Browser Agent** icon in your Chrome toolbar (pin it via the puzzle icon if hidden) — this opens the **Side Panel**.
6. Click the **⚙ Settings** button inside the side panel to open the Options page:
   - Enter your **Gemini API key** (and click **Test Key**), **OR**
   - Enter your **6-digit pairing code** from Vixora \`/browser\` to pair without a local key.
   - Optionally enable **Trusted Events Mode** (\`debugger\` permission) for strict sites that block synthetic mouse events.

## Test Prompt (Gmail Draft — Safe Test)
Make sure you are already signed into Gmail in Chrome, then paste this into the Side Panel and press Enter:

\`\`\`
Open Gmail, write a draft to test@example.com with subject 'Hello' and body 'Testing my agent', but don't send it.
\`\`\`

What happens:
1. A new tab opens inside an orange **AI Agent** tab group.
2. The visible orange cursor smoothly arcs to **Compose**, **To**, **Subject**, and **Message Body**.
3. It types human-paced characters into each field so Gmail registers and auto-saves the draft.
4. It respects "don't send it", verifies the draft is saved, and stops with a final summary — never clicking **Send**.

## Safety & Control
- **Dedicated tab group**: Keeps your other browser tabs untouched.
- **Passwords, 2FA, and cards blocked**: Fields are automatically masked and blocked from auto-typing.
- **Login & CAPTCHA auto-pause**: Pauses and asks you to finish sign-in/CAPTCHA manually before continuing.
- **Sensitive action confirmations**: Pauses before sending emails, posting, buying, deleting, or changing account settings.
- **Emergency stop**: Always-visible Stop button + pressing **Esc** stops immediately.
- **Full action log**: View or export JSON logs anytime from the Side Panel or Options page.

## Files Included
- \`manifest.json\` — Manifest V3 configuration
- \`background.js\` — Autonomous Observe → Think → Act → Verify loop, tab groups, Gemini API, Vixora relay, optional CDP debugger
- \`cursor.js\` — Closed Shadow DOM virtual cursor overlay with curved bezier motion, jitter, ripple clicks, and step label
- \`content.js\` — Shadow DOM + iframe page snapshotter, DOM settle observer, human typing & realistic event executor
- \`sidepanel.html\` / \`sidepanel.css\` / \`sidepanel.js\` — Live step log, chat input, file attach, Pause/Resume/Stop, confirm cards
- \`options.html\` / \`options.css\` / \`options.js\` — API key, model, safety toggles, optional debugger toggle, Vixora pairing, log viewer
- \`SYSTEM_PROMPT.md\` — Standalone copy of the agent's strict-JSON system prompt
`;

  return makeZipBuffer([
    { name: 'manifest.json', content: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8') },
    { name: 'background.js', content: Buffer.from(backgroundJs, 'utf8') },
    { name: 'cursor.js', content: Buffer.from(CURSOR_JS, 'utf8') },
    { name: 'content.js', content: Buffer.from(CONTENT_JS, 'utf8') },
    { name: 'sidepanel.html', content: Buffer.from(SIDEPANEL_HTML, 'utf8') },
    { name: 'sidepanel.css', content: Buffer.from(SIDEPANEL_CSS, 'utf8') },
    { name: 'sidepanel.js', content: Buffer.from(SIDEPANEL_JS, 'utf8') },
    { name: 'options.html', content: Buffer.from(OPTIONS_HTML, 'utf8') },
    { name: 'options.css', content: Buffer.from(OPTIONS_CSS, 'utf8') },
    { name: 'options.js', content: Buffer.from(OPTIONS_JS, 'utf8') },
    { name: 'mic-permission.html', content: Buffer.from(MIC_PERMISSION_HTML, 'utf8') },
    { name: 'mic-permission.js', content: Buffer.from(MIC_PERMISSION_JS, 'utf8') },
    { name: 'SYSTEM_PROMPT.md', content: Buffer.from(AGENT_SYSTEM_PROMPT, 'utf8') },
    { name: 'README.md', content: Buffer.from(readme, 'utf8') },
    { name: 'icons/icon16.png', content: generateOrangeIconPng(16) },
    { name: 'icons/icon48.png', content: generateOrangeIconPng(48) },
    { name: 'icons/icon128.png', content: generateOrangeIconPng(128) }
  ]);
}
