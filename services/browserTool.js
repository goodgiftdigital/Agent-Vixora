import fs from 'fs';
import dns from 'dns/promises';
import net from 'net';
import { chromium } from 'playwright';

/**
 * Viewport presets for desktop and mobile Chromium sessions.
 */
export const VIEWPORTS = {
  desktop: {
    width: 1440,
    height: 900,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    userAgent:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
  },
  mobile: {
    width: 390,
    height: 844,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1'
  }
};

let browserInstance = null;
let contextInstance = null;
let pageInstance = null;
let activeViewport = 'desktop';
let idleCloseTimer = null;

const IDLE_TIMEOUT_MS = 5 * 60 * 1000;

function resetIdleTimer() {
  if (idleCloseTimer) clearTimeout(idleCloseTimer);
  idleCloseTimer = setTimeout(() => {
    closeBrowser().catch(() => {});
  }, IDLE_TIMEOUT_MS);
  if (typeof idleCloseTimer.unref === 'function') {
    idleCloseTimer.unref();
  }
}

function resolveChromiumExecutablePath() {
  const candidates = [
    process.env.PLAYWRIGHT_EXECUTABLE_PATH,
    (() => {
      try {
        return chromium.executablePath();
      } catch {
        return null;
      }
    })(),
    '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome'
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {}
  }
  return undefined;
}

function isPrivateOrLocalIp(ip) {
  const clean = String(ip || '').trim().toLowerCase();
  if (!clean) return true;
  if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
    return true;
  }
  const v4 = clean.startsWith('::ffff:') ? clean.slice(7) : clean;
  if (net.isIP(v4) !== 4) return false;
  const parts = v4.split('.').map(Number);
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

/**
 * Validates that a target URL is public HTTP/HTTPS (blocks local, private, and metadata hosts).
 */
export async function assertSafePublicUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Blocked non-HTTP(S) URL scheme "${parsed.protocol}". Only http:// and https:// are allowed.`);
  }
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname === 'metadata.google.internal' ||
    hostname === 'metadata.goog'
  ) {
    throw new Error(`Blocked internal/local hostname "${hostname}".`);
  }
  if (net.isIP(hostname) !== 0 && isPrivateOrLocalIp(hostname)) {
    throw new Error(`Blocked private or loopback IP "${hostname}".`);
  }
  try {
    const records = await dns.lookup(hostname, { all: true });
    for (const rec of records) {
      if (isPrivateOrLocalIp(rec.address)) {
        throw new Error(`Blocked URL resolving to private/local IP (${rec.address}).`);
      }
    }
  } catch (err) {
    if (String(err?.message || '').startsWith('Blocked ')) throw err;
  }
  return parsed.toString();
}

async function createConfiguredContext(browser, viewportMode) {
  const mode = viewportMode === 'mobile' ? 'mobile' : 'desktop';
  const preset = VIEWPORTS[mode];
  const context = await browser.newContext({
    viewport: { width: preset.width, height: preset.height },
    deviceScaleFactor: preset.deviceScaleFactor,
    isMobile: preset.isMobile,
    hasTouch: preset.hasTouch,
    userAgent: preset.userAgent,
    ignoreHTTPSErrors: false
  });
  activeViewport = mode;

  // Enforce public HTTP/HTTPS guard on main-frame redirects and sub-navigation requests
  await context.route('**/*', async (route) => {
    const reqUrl = route.request().url();
    if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:') || reqUrl === 'about:blank') {
      return route.continue();
    }
    try {
      const parsed = new URL(reqUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return route.abort('blockedbyclient');
      }
      const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
      if (
        host === 'localhost' ||
        host.endsWith('.localhost') ||
        host.endsWith('.local') ||
        host === 'metadata.google.internal' ||
        (net.isIP(host) !== 0 && isPrivateOrLocalIp(host))
      ) {
        return route.abort('blockedbyclient');
      }
      return route.continue();
    } catch {
      return route.abort('blockedbyclient');
    }
  });

  return context;
}

/**
 * Ensures a Chromium browser + active page are running and ready.
 */
export async function launchBrowser(options = {}) {
  const requestedViewport = options.viewport === 'mobile' ? 'mobile' : options.viewport === 'desktop' ? 'desktop' : activeViewport;
  const headless = options.headless !== false;

  if (!browserInstance || !browserInstance.isConnected()) {
    const executablePath = resolveChromiumExecutablePath();
    browserInstance = await chromium.launch({
      headless,
      executablePath,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu'
      ]
    });
    contextInstance = await createConfiguredContext(browserInstance, requestedViewport);
    pageInstance = await contextInstance.newPage();
    pageInstance.setDefaultTimeout(15000);
  } else if (!contextInstance || !pageInstance || pageInstance.isClosed() || requestedViewport !== activeViewport) {
    const prevUrl = pageInstance && !pageInstance.isClosed() ? pageInstance.url() : '';
    if (contextInstance) {
      await contextInstance.close().catch(() => {});
    }
    contextInstance = await createConfiguredContext(browserInstance, requestedViewport);
    pageInstance = await contextInstance.newPage();
    pageInstance.setDefaultTimeout(15000);
    if (prevUrl && /^https?:\/\//i.test(prevUrl)) {
      await pageInstance.goto(prevUrl, { waitUntil: 'domcontentloaded', timeout: 20000 }).catch(() => {});
    }
  }

  resetIdleTimer();
  return pageInstance;
}

/**
 * Switches between 'desktop' (1440x900) and 'mobile' (390x844 touch) viewports.
 */
export async function setViewport(mode = 'desktop') {
  const nextMode = mode === 'mobile' ? 'mobile' : 'desktop';
  const page = await launchBrowser({ viewport: nextMode });
  return {
    ok: true,
    viewport: nextMode,
    dimensions: { width: VIEWPORTS[nextMode].width, height: VIEWPORTS[nextMode].height },
    isMobile: VIEWPORTS[nextMode].isMobile,
    url: page.url(),
    title: await page.title().catch(() => '')
  };
}

/**
 * Navigates the Chromium page to a public HTTP/HTTPS URL.
 */
export async function navigate(url, options = {}) {
  const safeUrl = await assertSafePublicUrl(url);
  const page = await launchBrowser({ viewport: options.viewport });
  const waitUntil = options.waitUntil || 'domcontentloaded';
  const timeout = Number(options.timeout) || 25000;

  const response = await page.goto(safeUrl, { waitUntil, timeout });
  await page.waitForTimeout(300);
  resetIdleTimer();

  return {
    ok: true,
    url: page.url(),
    status: response ? response.status() : null,
    title: await page.title().catch(() => ''),
    viewport: activeViewport
  };
}

/**
 * Clicks an element matching a Playwright CSS/text selector.
 */
export async function click(selector, options = {}) {
  const cleanSelector = String(selector || '').trim();
  if (!cleanSelector) throw new Error('Selector is required for click().');

  const page = await launchBrowser();
  const locator = page.locator(cleanSelector).first();
  await locator.waitFor({ state: 'visible', timeout: Number(options.timeout) || 10000 });
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await locator.click({ timeout: Number(options.timeout) || 10000 });
  await page.waitForTimeout(300);
  resetIdleTimer();

  return {
    ok: true,
    clicked: cleanSelector,
    url: page.url(),
    title: await page.title().catch(() => '')
  };
}

/**
 * Types text into an input/textarea matching a selector (blocks password/card fields).
 */
export async function type(selector, text, options = {}) {
  const cleanSelector = String(selector || '').trim();
  if (!cleanSelector) throw new Error('Selector is required for type().');

  const page = await launchBrowser();
  const locator = page.locator(cleanSelector).first();
  await locator.waitFor({ state: 'visible', timeout: Number(options.timeout) || 10000 });

  const isSensitive = await locator.evaluate((el) => {
    const t = String(el.getAttribute('type') || '').toLowerCase();
    const ac = String(el.getAttribute('autocomplete') || '').toLowerCase();
    const nameId = String(el.getAttribute('name') || el.id || '').toLowerCase();
    return (
      t === 'password' ||
      /cc-|card|cvv|cvc|otp|one-time-code|password|pin/.test(ac) ||
      /password|passcode|cvv|cvc|card.?num|secret|api.?key|token/.test(nameId)
    );
  });
  if (isSensitive) {
    throw new Error('Blocked typing into sensitive password, OTP, or payment field.');
  }

  await locator.fill(String(text ?? ''), { timeout: Number(options.timeout) || 10000 });
  if (options.pressEnter) {
    await locator.press('Enter');
    await page.waitForTimeout(400);
  }
  resetIdleTimer();

  return {
    ok: true,
    selector: cleanSelector,
    typedLength: String(text ?? '').length,
    pressEnter: Boolean(options.pressEnter),
    url: page.url()
  };
}

/**
 * Scrolls the active page ('up' | 'down' | 'top' | 'bottom').
 */
export async function scroll(direction = 'down', amount = 650) {
  const dir = String(direction || 'down').toLowerCase();
  const delta = Math.max(100, Math.min(3000, Number(amount) || 650));
  const page = await launchBrowser();

  const metrics = await page.evaluate(
    ({ d, px }) => {
      if (d === 'top') {
        window.scrollTo({ top: 0, behavior: 'instant' });
      } else if (d === 'bottom') {
        window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      } else if (d === 'up') {
        window.scrollBy({ top: -px, behavior: 'instant' });
      } else {
        window.scrollBy({ top: px, behavior: 'instant' });
      }
      return {
        scrollY: Math.round(window.scrollY || 0),
        scrollHeight: Math.round(document.documentElement?.scrollHeight || 0),
        viewportHeight: Math.round(window.innerHeight || 0)
      };
    },
    { d: dir, px: delta }
  );
  resetIdleTimer();

  return {
    ok: true,
    direction: dir,
    ...metrics,
    url: page.url()
  };
}

/**
 * Extracts clean visible text (and optional scoped selector text) plus key interactive links.
 */
export async function extractText(selector = '', maxLength = 6000) {
  const page = await launchBrowser();
  const cleanSelector = String(selector || '').trim();
  const limit = Math.max(200, Math.min(20000, Number(maxLength) || 6000));

  const data = await page.evaluate(
    ({ sel, maxLen }) => {
      const root = sel ? document.querySelector(sel) : document.body;
      if (!root) {
        return { found: false, text: '', title: document.title || '', url: window.location.href, links: [] };
      }
      const rawText = String(root.innerText || root.textContent || '')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .slice(0, maxLen);

      const links = Array.from(root.querySelectorAll('a[href]'))
        .slice(0, 20)
        .map((a) => ({
          text: String(a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 80),
          href: a.getAttribute('href') || ''
        }))
        .filter((l) => l.text || l.href);

      return {
        found: true,
        title: document.title || '',
        url: window.location.href,
        text: rawText,
        links
      };
    },
    { sel: cleanSelector, maxLen: limit }
  );
  resetIdleTimer();

  return {
    ok: data.found,
    title: data.title,
    url: data.url,
    viewport: activeViewport,
    charCount: data.text.length,
    text: data.text,
    links: data.links
  };
}

/**
 * Captures a screenshot of the current Chromium viewport (or full page) as base64.
 */
export async function takeScreenshot(options = {}) {
  const page = await launchBrowser();
  const format = options.format === 'png' ? 'png' : 'jpeg';
  const fullPage = Boolean(options.fullPage);
  const screenshotOpts = {
    fullPage,
    type: format,
    ...(format === 'jpeg' ? { quality: Number(options.quality) || 75 } : {})
  };
  if (typeof options.path === 'string' && options.path.trim()) {
    screenshotOpts.path = options.path.trim();
  }

  const buffer = await page.screenshot(screenshotOpts);
  const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
  resetIdleTimer();

  return {
    ok: true,
    url: page.url(),
    title: await page.title().catch(() => ''),
    viewport: activeViewport,
    mimeType,
    byteLength: buffer.length,
    dataUrl: `data:${mimeType};base64,${buffer.toString('base64')}`
  };
}

/**
 * Returns current browser lifecycle metadata without launching Chromium.
 */
export function getBrowserState() {
  const connected = Boolean(browserInstance && browserInstance.isConnected() && pageInstance && !pageInstance.isClosed());
  return {
    running: connected,
    viewport: activeViewport,
    dimensions: { width: VIEWPORTS[activeViewport].width, height: VIEWPORTS[activeViewport].height },
    currentUrl: connected ? pageInstance.url() : null,
    executablePath: resolveChromiumExecutablePath() || null
  };
}

/**
 * Cleanly closes the active Chromium context and browser instance.
 */
export async function closeBrowser() {
  if (idleCloseTimer) {
    clearTimeout(idleCloseTimer);
    idleCloseTimer = null;
  }
  const ctx = contextInstance;
  const brw = browserInstance;
  contextInstance = null;
  pageInstance = null;
  browserInstance = null;
  if (ctx) await ctx.close().catch(() => {});
  if (brw) await brw.close().catch(() => {});
  return { ok: true, closed: true };
}

/**
 * Single dispatcher hooking Gemini function calls directly to Playwright browser actions.
 */
export async function executeBrowserToolCall(name, args = {}) {
  switch (name) {
    case 'browser_navigate':
      return await navigate(args.url, { viewport: args.viewport, waitUntil: args.waitUntil });
    case 'browser_click':
      return await click(args.selector, { timeout: args.timeout });
    case 'browser_type':
      return await type(args.selector, args.text, { pressEnter: Boolean(args.pressEnter), timeout: args.timeout });
    case 'browser_scroll':
      return await scroll(args.direction || 'down', args.amount);
    case 'browser_extract_text':
      return await extractText(args.selector || '', args.maxLength);
    case 'browser_take_screenshot':
      return await takeScreenshot({ fullPage: Boolean(args.fullPage), format: args.format });
    case 'browser_set_viewport':
      return await setViewport(args.viewport || 'desktop');
    case 'browser_close':
      return await closeBrowser();
    default:
      throw new Error(`Unknown Playwright browser tool: "${name}"`);
  }
}
