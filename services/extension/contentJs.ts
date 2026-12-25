export const CONTENT_JS = `(() => {
  if (window.__VIXORA_CONTENT_LOADED__) return;
  window.__VIXORA_CONTENT_LOADED__ = true;

  const MAX_SHADOW_DEPTH = 4;
  const MAX_IFRAME_DEPTH = 2;
  const MAX_ELEMENTS = 130;
  const MAX_TEXT_SUMMARY = 3400;

  const elementMap = new Map();
  let lastSnapshotMeta = {
    url: '',
    title: '',
    textHash: '',
    elementCount: 0
  };

  const SENSITIVE_ATTR_RE = /(password|passcode|new-password|current-password|one-time-code|otp|2fa|mfa|totp|cvv|cvc|cc-num|cc-csc|cc-exp|card.?num|cardnumber|routing.?num|ssn|social.?sec|pin.?code|secret|api.?key|private.?key)/i;
  const LOGIN_URL_RE = /(accounts\\.google\\.com\\/signin|\\/login|\\/signin|\\/auth|\\/sso|\\/oauth)/i;
  const CAPTCHA_RE = /(recaptcha|hcaptcha|cf-turnstile|turnstile|i'?m not a robot|verify you are human|security check|captcha)/i;
  const COOKIE_RE = /(cookie|consent|gdpr|privacy choices|accept all|reject all)/i;

  const INTERACTIVE_SELECTOR = [
    'a[href]',
    'button',
    'input:not([type="hidden"])',
    'textarea',
    'select',
    'summary',
    '[role="button"]',
    '[role="link"]',
    '[role="textbox"]',
    '[role="combobox"]',
    '[role="listbox"]',
    '[role="option"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[role="switch"]',
    '[role="tab"]',
    '[role="menuitem"]',
    '[contenteditable="true"]',
    '[contenteditable=""]'
  ].join(',');

  // Escape key immediately stops the autonomous agent
  document.addEventListener(
    'keydown',
    (ev) => {
      if (ev.key === 'Escape' && ev.isTrusted) {
        try {
          chrome.runtime.sendMessage({
            type: 'AGENT_ESC_STOP',
            reason: 'Stopped immediately via Escape key.'
          });
        } catch {}
      }
    },
    true
  );

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function simpleHash(str) {
    let h = 2166136261;
    const s = String(str || '').slice(0, 4000);
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16);
  }

  function isSensitiveField(el) {
    if (!el || !el.getAttribute) return false;
    const type = String(el.getAttribute('type') || el.type || '').toLowerCase();
    if (type === 'password') return true;
    const ac = String(el.getAttribute('autocomplete') || '').toLowerCase();
    if (SENSITIVE_ATTR_RE.test(ac)) return true;
    const name = String(el.getAttribute('name') || el.id || '').toLowerCase();
    if (SENSITIVE_ATTR_RE.test(name)) return true;
    const label = String(el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').toLowerCase();
    if (/(password|passcode|2fa|otp|one.?time code|cvv|cvc|card number|security code|ssn)/i.test(label)) return true;
    return false;
  }

  function getAccessibleLabel(el) {
    const aria = el.getAttribute('aria-label');
    if (aria && aria.trim()) return aria.trim();

    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const doc = el.ownerDocument || document;
      const parts = labelledBy
        .split(/\\s+/)
        .map((id) => doc.getElementById(id)?.innerText?.trim())
        .filter(Boolean);
      if (parts.length) return parts.join(' ');
    }

    if (el.id && el.ownerDocument) {
      try {
        const lbl = el.ownerDocument.querySelector(\`label[for="\${CSS.escape(el.id)}"]\`);
        if (lbl?.innerText?.trim()) return lbl.innerText.trim();
      } catch {}
    }

    const parentLabel = el.closest?.('label');
    if (parentLabel?.innerText?.trim()) {
      return parentLabel.innerText.trim();
    }

    const title = el.getAttribute('title');
    const dataTooltip = el.getAttribute('data-tooltip');
    const inner = String(el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
    const placeholder = el.getAttribute('placeholder');
    const alt = el.querySelector?.('img[alt]')?.getAttribute('alt');
    const nameAttr = el.getAttribute('name');

    if (el.tagName?.toLowerCase() === 'input') {
      const t = String(el.getAttribute('type') || '').toLowerCase();
      if ((t === 'submit' || t === 'button') && el.value) return String(el.value).trim();
      return (placeholder || title || dataTooltip || nameAttr || '').trim();
    }

    return (inner || dataTooltip || title || alt || placeholder || nameAttr || '').trim();
  }

  function isElementVisible(el, docView, frameOffsetX, frameOffsetY) {
    if (!el || el.nodeType !== 1) return false;
    if (el.id === '__vixora_agent_cursor_host__') return false;
    const style = docView.getComputedStyle(el);
    if (
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      style.pointerEvents === 'none' ||
      parseFloat(style.opacity || '1') === 0
    ) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    const absX = rect.left + frameOffsetX;
    const absY = rect.top + frameOffsetY;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    // Allow elements within a small viewport buffer so agent can see slightly off-screen controls too
    if (absX + rect.width < -100 || absX > vw + 100) return false;
    if (absY + rect.height < -180 || absY > vh + 500) return false;
    return true;
  }

  function getAbsoluteRect(el, frameOffsetX = 0, frameOffsetY = 0) {
    const r = el.getBoundingClientRect();
    let ox = frameOffsetX;
    let oy = frameOffsetY;
    if (ox === 0 && oy === 0 && el.ownerDocument && el.ownerDocument !== document) {
      let win = el.ownerDocument.defaultView;
      while (win && win !== window) {
        try {
          const fe = win.frameElement;
          if (!fe) break;
          const fr = fe.getBoundingClientRect();
          ox += fr.left;
          oy += fr.top;
          win = win.parent;
        } catch {
          break;
        }
      }
    }
    return {
      x: Math.round(r.left + ox),
      y: Math.round(r.top + oy),
      width: Math.round(r.width),
      height: Math.round(r.height),
      cx: Math.round(r.left + ox + r.width / 2),
      cy: Math.round(r.top + oy + r.height / 2)
    };
  }

  function collectElementsFromRoot(root, docView, frameOffsetX, frameOffsetY, frameHint, out, shadowDepth, iframeDepth) {
    if (out.length >= MAX_ELEMENTS || !root) return;

    let candidates = [];
    try {
      candidates = Array.from(root.querySelectorAll(INTERACTIVE_SELECTOR));
    } catch {}

    const seen = new Set(out.map((item) => item.__el));

    for (const el of candidates) {
      if (out.length >= MAX_ELEMENTS) break;
      if (seen.has(el)) continue;
      if (!isElementVisible(el, docView, frameOffsetX, frameOffsetY)) continue;

      const tag = el.tagName.toLowerCase();
      const role = String(el.getAttribute('role') || tag).toLowerCase();
      const type = String(el.getAttribute('type') || '').toLowerCase();
      const sensitive = isSensitiveField(el);
      const label = getAccessibleLabel(el).replace(/\\s+/g, ' ').slice(0, 120);
      const placeholder = String(el.getAttribute('placeholder') || '').slice(0, 90);
      const href = tag === 'a' ? String(el.getAttribute('href') || '').slice(0, 150) : '';
      const disabled = Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true');
      const bbox = getAbsoluteRect(el, frameOffsetX, frameOffsetY);

      if (!label && !placeholder && !href && tag !== 'input' && tag !== 'textarea' && tag !== 'select' && !el.isContentEditable) {
        continue;
      }

      let value = '';
      let options = undefined;
      if (sensitive) {
        value = '[REDACTED]';
      } else if (tag === 'input' || tag === 'textarea') {
        value = String(el.value || '').slice(0, 80);
      } else if (tag === 'select') {
        const selectedOpt = el.options?.[el.selectedIndex];
        value = selectedOpt ? String(selectedOpt.text || selectedOpt.value || '').slice(0, 60) : String(el.value || '');
        options = Array.from(el.options || [])
          .slice(0, 15)
          .map((o) => String(o.text || o.value || '').trim().slice(0, 40));
      } else if (el.isContentEditable) {
        value = String(el.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 80);
      }

      const checked = type === 'checkbox' || type === 'radio'
        ? Boolean(el.checked)
        : el.getAttribute('aria-checked') === 'true'
          ? true
          : el.getAttribute('aria-checked') === 'false'
            ? false
            : undefined;
      const expanded = el.getAttribute('aria-expanded');

      seen.add(el);
      out.push({
        __el: el,
        role,
        tag,
        type: type || undefined,
        label: label || undefined,
        placeholder: placeholder || undefined,
        value: value || undefined,
        options,
        checked,
        expanded: expanded === 'true' || expanded === 'false' ? expanded === 'true' : undefined,
        disabled: disabled || undefined,
        href: href || undefined,
        frameHint: frameHint || undefined,
        bbox,
        sensitive: sensitive || undefined,
        inViewport: bbox.y >= 0 && bbox.y <= (window.innerHeight || 720)
      });
    }

    // Traverse Shadow DOM trees
    if (shadowDepth < MAX_SHADOW_DEPTH && out.length < MAX_ELEMENTS) {
      let all = [];
      try {
        all = Array.from(root.querySelectorAll('*'));
      } catch {}
      for (const node of all) {
        if (out.length >= MAX_ELEMENTS) break;
        if (node.id === '__vixora_agent_cursor_host__') continue;
        if (node.shadowRoot) {
          collectElementsFromRoot(
            node.shadowRoot,
            docView,
            frameOffsetX,
            frameOffsetY,
            frameHint || 'shadow',
            out,
            shadowDepth + 1,
            iframeDepth
          );
        }
      }
    }

    // Traverse same-origin iframes (e.g., editors, dialogs, Gmail frames)
    if (iframeDepth < MAX_IFRAME_DEPTH && out.length < MAX_ELEMENTS) {
      let frames = [];
      try {
        frames = Array.from(root.querySelectorAll('iframe'));
      } catch {}
      for (const frame of frames) {
        if (out.length >= MAX_ELEMENTS) break;
        try {
          const fDoc = frame.contentDocument;
          const fWin = frame.contentWindow;
          if (!fDoc || !fWin || !fDoc.body) continue;
          const fRect = frame.getBoundingClientRect();
          if (fRect.width < 20 || fRect.height < 20) continue;
          const hint = String(frame.getAttribute('title') || frame.getAttribute('name') || 'iframe').slice(0, 30);
          collectElementsFromRoot(
            fDoc,
            fWin,
            frameOffsetX + fRect.left,
            frameOffsetY + fRect.top,
            hint,
            out,
            shadowDepth,
            iframeDepth + 1
          );
        } catch {
          // Cross-origin iframe safely skipped
        }
      }
    }
  }

  function extractTablesSummary() {
    const tables = Array.from(document.querySelectorAll('table')).slice(0, 3);
    if (!tables.length) return [];
    const summaries = [];
    for (const table of tables) {
      const rect = table.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 24) continue;
      const rows = Array.from(table.querySelectorAll('tr')).slice(0, 8);
      const parsed = rows
        .map((tr) =>
          Array.from(tr.querySelectorAll('th, td'))
            .slice(0, 6)
            .map((cell) => String(cell.innerText || '').replace(/\\s+/g, ' ').trim().slice(0, 40))
            .filter(Boolean)
            .join(' | ')
        )
        .filter(Boolean);
      if (parsed.length) {
        summaries.push(parsed.join('\\n'));
      }
    }
    return summaries;
  }

  function detectWarnings() {
    const bodyText = String(document.body?.innerText || '').slice(0, 4000);
    const hasPasswordInput = Array.from(document.querySelectorAll('input[type="password"]')).some((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 10 && r.height > 10;
    });
    const isLogin = hasPasswordInput || LOGIN_URL_RE.test(location.href);
    const hasCaptchaIframe = Array.from(document.querySelectorAll('iframe')).some((f) =>
      CAPTCHA_RE.test(String(f.src || '') + ' ' + String(f.title || ''))
    );
    const isCaptcha = hasCaptchaIframe || (CAPTCHA_RE.test(bodyText) && bodyText.length < 2500);
    const activeModal = Boolean(
      document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]')
    );
    const cookieBannerHint = Array.from(
      document.querySelectorAll('[id*="cookie" i], [class*="cookie" i], [id*="consent" i], [aria-label*="cookie" i]')
    ).some((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 120 && r.height > 40 && COOKIE_RE.test(String(el.innerText || '').slice(0, 300));
    });
    return { isLogin, isCaptcha, hasPasswordInput, activeModal, cookieBannerHint };
  }

  function waitForDomSettle(quietMs = 380, maxWaitMs = 2600) {
    return new Promise((resolve) => {
      let finished = false;
      let quietTimer = null;
      let maxTimer = null;
      const observer = new MutationObserver(() => {
        if (quietTimer) clearTimeout(quietTimer);
        quietTimer = setTimeout(done, quietMs);
      });
      const done = () => {
        if (finished) return;
        finished = true;
        try { observer.disconnect(); } catch {}
        if (quietTimer) clearTimeout(quietTimer);
        if (maxTimer) clearTimeout(maxTimer);
        resolve();
      };
      try {
        observer.observe(document.documentElement || document.body, {
          childList: true,
          subtree: true,
          attributes: false
        });
      } catch {
        resolve();
        return;
      }
      quietTimer = setTimeout(done, quietMs);
      maxTimer = setTimeout(done, maxWaitMs);
    });
  }

  function buildSnapshot(options = {}) {
    elementMap.clear();
    const collected = [];
    collectElementsFromRoot(document, window, 0, 0, '', collected, 0, 0);

    // Prioritize in-viewport elements slightly, while keeping natural DOM order
    const elements = collected.map((item, idx) => {
      const id = idx + 1;
      const el = item.__el;
      elementMap.set(id, el);
      // Keep backward-compatible attribute for legacy Vixora selectors
      try {
        el.setAttribute('data-vixora-idx', String(id));
      } catch {}
      const clean = { ...item, id, idx: id };
      delete clean.__el;
      return clean;
    });

    const maxText = Number(options.maxTextLen) || MAX_TEXT_SUMMARY;
    const rawBodyText = String(document.body?.innerText || '')
      .replace(/[ \\t]+/g, ' ')
      .replace(/\\n{3,}/g, '\\n\\n')
      .trim()
      .slice(0, maxText);

    const warnings = detectWarnings();
    const tables = extractTablesSummary();
    const textHash = simpleHash(rawBodyText);

    lastSnapshotMeta = {
      url: location.href,
      title: document.title || 'Untitled',
      textHash,
      elementCount: elements.length
    };

    return {
      url: location.href,
      title: document.title || 'Untitled',
      readyState: document.readyState,
      scrollY: Math.round(window.scrollY || 0),
      scrollX: Math.round(window.scrollX || 0),
      scrollHeight: Math.round(document.documentElement?.scrollHeight || 0),
      viewportWidth: Math.round(window.innerWidth || 0),
      viewportHeight: Math.round(window.innerHeight || 0),
      warnings,
      tables,
      textExcerpt: rawBodyText,
      textHash,
      elements
    };
  }

  function resolveElement(targetId, selector) {
    if (typeof targetId === 'number' && elementMap.has(targetId)) {
      const el = elementMap.get(targetId);
      if (el && el.isConnected) return el;
    }
    if (typeof targetId === 'number') {
      const attrEl = document.querySelector(\`[data-vixora-idx="\${targetId}"]\`);
      if (attrEl) return attrEl;
    }
    if (selector && typeof selector === 'string') {
      try {
        const found = document.querySelector(selector);
        if (found) return found;
      } catch {}
    }
    return null;
  }

  async function scrollIntoViewAndAim(el, label, cursorEnabled = true, stateName = 'moving') {
    if (!el) throw new Error('Target element not found on the current page.');
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
    } catch {
      try { el.scrollIntoView(); } catch {}
    }
    await sleep(280);
    const rect = getAbsoluteRect(el);
    if (window.__VIXORA_CURSOR__ && cursorEnabled) {
      window.__VIXORA_CURSOR__.highlightRect(rect, 1100);
      await window.__VIXORA_CURSOR__.moveTo(rect.cx, rect.cy, {
        label: label || 'Moving to element…',
        state: stateName
      });
    }
    return rect;
  }

  function dispatchPointerClickSequence(el, rect) {
    const cx = rect.cx;
    const cy = rect.cy;
    const common = {
      bubbles: true,
      cancelable: true,
      composed: true,
      clientX: cx,
      clientY: cy,
      screenX: cx,
      screenY: cy,
      view: el.ownerDocument?.defaultView || window
    };
    const pointerCommon = { ...common, pointerId: 1, pointerType: 'mouse', isPrimary: true };

    el.dispatchEvent(new PointerEvent('pointerover', pointerCommon));
    el.dispatchEvent(new PointerEvent('pointerenter', { ...pointerCommon, bubbles: false }));
    el.dispatchEvent(new MouseEvent('mouseover', common));
    el.dispatchEvent(new MouseEvent('mouseenter', { ...common, bubbles: false }));
    el.dispatchEvent(new MouseEvent('mousemove', common));
    el.dispatchEvent(new PointerEvent('pointerdown', { ...pointerCommon, button: 0, buttons: 1 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...common, button: 0, buttons: 1 }));
    if (typeof el.focus === 'function') {
      try { el.focus({ preventScroll: true }); } catch {}
    }
    el.dispatchEvent(new PointerEvent('pointerup', { ...pointerCommon, button: 0, buttons: 0 }));
    el.dispatchEvent(new MouseEvent('mouseup', { ...common, button: 0, buttons: 0 }));
    el.dispatchEvent(new MouseEvent('click', { ...common, button: 0, detail: 1 }));
    if (typeof el.click === 'function' && (el.tagName === 'A' || el.tagName === 'BUTTON' || el.tagName === 'INPUT' || el.getAttribute('role') === 'button')) {
      // Avoid double-triggering React synthetic handlers if native click already navigated
      // Only invoke direct .click() for elements that expect native activation and aren't checkbox/radio toggled twice
      const t = String(el.getAttribute('type') || '').toLowerCase();
      if (t !== 'checkbox' && t !== 'radio' && !el.__vxSkipNative) {
        // MouseEvent('click') already triggers listeners on modern DOM; keep safe fallback only if needed
      }
    }
  }

  function setNativeInputValue(el, value) {
    const tag = el.tagName.toLowerCase();
    const win = el.ownerDocument?.defaultView || window;
    const proto = tag === 'textarea' ? win.HTMLTextAreaElement?.prototype : win.HTMLInputElement?.prototype;
    const setter = proto ? Object.getOwnPropertyDescriptor(proto, 'value')?.set : null;
    if (setter) {
      setter.call(el, value);
    } else {
      el.value = value;
    }
  }

  function dispatchKeyEventPair(el, key, extra = {}) {
    const keyCodeMap = {
      Enter: 13, Tab: 9, Escape: 27, Backspace: 8, Delete: 46,
      ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, ' ': 32, Space: 32
    };
    const normalizedKey = key === 'Space' ? ' ' : key;
    const code = normalizedKey.length === 1
      ? (/[a-zA-Z]/.test(normalizedKey) ? 'Key' + normalizedKey.toUpperCase() : normalizedKey === ' ' ? 'Space' : '')
      : normalizedKey;
    const keyCode = keyCodeMap[normalizedKey] || (normalizedKey.length === 1 ? normalizedKey.toUpperCase().charCodeAt(0) : 0);
    const opts = {
      key: normalizedKey,
      code,
      keyCode,
      which: keyCode,
      bubbles: true,
      cancelable: true,
      composed: true,
      ctrlKey: Boolean(extra.ctrlKey),
      metaKey: Boolean(extra.metaKey),
      shiftKey: Boolean(extra.shiftKey),
      altKey: Boolean(extra.altKey)
    };
    el.dispatchEvent(new KeyboardEvent('keydown', opts));
    if (normalizedKey.length === 1 || normalizedKey === 'Enter') {
      el.dispatchEvent(new KeyboardEvent('keypress', opts));
    }
    el.dispatchEvent(new KeyboardEvent('keyup', opts));
  }

  function parseShortcut(rawKey) {
    const parts = String(rawKey || 'Enter').split('+').map((p) => p.trim()).filter(Boolean);
    const mods = { ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
    let mainKey = 'Enter';
    for (const p of parts) {
      const low = p.toLowerCase();
      if (low === 'ctrl' || low === 'control') mods.ctrlKey = true;
      else if (low === 'cmd' || low === 'meta' || low === 'command') mods.metaKey = true;
      else if (low === 'shift') mods.shiftKey = true;
      else if (low === 'alt' || low === 'option') mods.altKey = true;
      else mainKey = p;
    }
    return { mainKey, mods };
  }

  async function typeHumanText(el, text, clearFirst = true, cursorEnabled = true, label = '') {
    const doc = el.ownerDocument || document;
    const str = String(text ?? '');
    if (window.__VIXORA_CURSOR__ && cursorEnabled) {
      window.__VIXORA_CURSOR__.setState('typing');
      window.__VIXORA_CURSOR__.setLabel(label || 'Typing text…');
    }

    el.focus();

    if (el.isContentEditable) {
      if (clearFirst) {
        try {
          const sel = doc.getSelection();
          const range = doc.createRange();
          range.selectNodeContents(el);
          sel.removeAllRanges();
          sel.addRange(range);
          doc.execCommand('delete', false, null);
        } catch {
          el.innerText = '';
        }
      }
      // For very long texts, type fast chunks near the end so UX stays crisp yet realistic
      const useFastChunk = str.length > 140;
      if (useFastChunk) {
        for (const chunk of str.match(/.{1,4}/gs) || []) {
          el.dispatchEvent(new KeyboardEvent('keydown', { key: chunk[0], bubbles: true }));
          const inserted = doc.execCommand ? doc.execCommand('insertText', false, chunk) : false;
          if (!inserted) {
            el.innerText = (el.innerText || '') + chunk;
          }
          el.dispatchEvent(new InputEvent('input', { data: chunk, inputType: 'insertText', bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { key: chunk[chunk.length - 1], bubbles: true }));
          await sleep(randomInt(20, 42));
        }
      } else {
        for (const ch of str) {
          if (ch === '\\n') {
            dispatchKeyEventPair(el, 'Enter');
            doc.execCommand('insertLineBreak', false, null);
          } else {
            el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
            const inserted = doc.execCommand ? doc.execCommand('insertText', false, ch) : false;
            if (!inserted) {
              el.textContent = (el.textContent || '') + ch;
            }
            el.dispatchEvent(new InputEvent('input', { data: ch, inputType: 'insertText', bubbles: true }));
            el.dispatchEvent(new KeyboardEvent('keyup', { key: ch, bubbles: true }));
          }
          await sleep(randomInt(28, 78));
        }
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }

    // Standard <input> / <textarea>
    if (clearFirst) {
      setNativeInputValue(el, '');
      el.dispatchEvent(new InputEvent('input', { inputType: 'deleteContentBackward', bubbles: true }));
      await sleep(randomInt(30, 60));
    }

    let current = clearFirst ? '' : String(el.value || '');
    const stepMsMin = str.length > 120 ? 15 : 30;
    const stepMsMax = str.length > 120 ? 32 : 85;
    for (const ch of str) {
      el.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true }));
      current += ch;
      setNativeInputValue(el, current);
      el.dispatchEvent(new InputEvent('input', { data: ch, inputType: 'insertText', bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: ch, bubbles: true }));
      await sleep(randomInt(stepMsMin, stepMsMax));
    }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function findScrollableAncestor(el) {
    let cur = el;
    while (cur && cur !== document.body && cur !== document.documentElement) {
      const style = window.getComputedStyle(cur);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll') && cur.scrollHeight > cur.clientHeight + 20) {
        return cur;
      }
      cur = cur.parentElement;
    }
    return null;
  }

  function base64ToBlob(base64, mimeType) {
    const clean = String(base64 || '').replace(/^data:[^;]+;base64,/, '');
    const byteChars = atob(clean);
    const bytes = new Uint8Array(byteChars.length);
    for (let i = 0; i < byteChars.length; i++) {
      bytes[i] = byteChars.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType || 'application/octet-stream' });
  }

  async function executePageAction(payload) {
    const { action, target_id, selector, text, key, direction, amount, clear, press_enter, wait_ms, label, cursorEnabled = true, filePayload, skipSyntheticClick = false } = payload || {};
    const beforeUrl = location.href;
    const beforeHash = lastSnapshotMeta.textHash;

    if (action === 'cursor_state') {
      if (window.__VIXORA_CURSOR__) {
        if (payload.visible === false) {
          window.__VIXORA_CURSOR__.hide(payload.delayMs || 0);
        } else {
          window.__VIXORA_CURSOR__.show(label, payload.state || 'thinking');
        }
      }
      return { ok: true };
    }

    if (action === 'wait') {
      const ms = Math.max(250, Math.min(8000, Number(wait_ms) || 1200));
      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        window.__VIXORA_CURSOR__.show(label || 'Waiting for page…', 'thinking');
      }
      await sleep(ms);
      await waitForDomSettle(350, 1800);
      return { ok: true, waitedMs: ms, url: location.href };
    }

    if (action === 'scroll') {
      const dir = String(direction || 'down').toLowerCase();
      const delta = Math.max(120, Math.min(2400, Number(amount) || 600));
      const targetEl = target_id || selector ? resolveElement(target_id, selector) : null;
      const scroller = targetEl ? findScrollableAncestor(targetEl) || targetEl : null;

      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        window.__VIXORA_CURSOR__.show(label || \`Scrolling \${dir}…\`, 'moving');
      }

      if (scroller && scroller !== document.body && scroller !== document.documentElement) {
        if (dir === 'top') scroller.scrollTo({ top: 0, behavior: 'smooth' });
        else if (dir === 'bottom') scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' });
        else if (dir === 'up') scroller.scrollBy({ top: -delta, behavior: 'smooth' });
        else if (dir === 'left') scroller.scrollBy({ left: -delta, behavior: 'smooth' });
        else if (dir === 'right') scroller.scrollBy({ left: delta, behavior: 'smooth' });
        else scroller.scrollBy({ top: delta, behavior: 'smooth' });
      } else {
        if (dir === 'top') window.scrollTo({ top: 0, behavior: 'smooth' });
        else if (dir === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'smooth' });
        else if (dir === 'up') window.scrollBy({ top: -delta, behavior: 'smooth' });
        else if (dir === 'left') window.scrollBy({ left: -delta, behavior: 'smooth' });
        else if (dir === 'right') window.scrollBy({ left: delta, behavior: 'smooth' });
        else window.scrollBy({ top: delta, behavior: 'smooth' });
      }
      await sleep(520);
      await waitForDomSettle(300, 1200);
      return {
        ok: true,
        direction: dir,
        scrollY: Math.round(window.scrollY || 0),
        scrollHeight: Math.round(document.documentElement?.scrollHeight || 0)
      };
    }

    if (action === 'extract') {
      const root = target_id || selector ? resolveElement(target_id, selector) : document.body;
      if (!root) throw new Error('Target element not found for extract.');
      const extracted = String(root.innerText || '').replace(/\\n{3,}/g, '\\n\\n').trim().slice(0, 6000);
      return { ok: true, title: document.title, url: location.href, text: extracted };
    }

    if (action === 'press_key') {
      const targetEl = target_id || selector ? resolveElement(target_id, selector) : (document.activeElement || document.body);
      const { mainKey, mods } = parseShortcut(key || 'Enter');
      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        window.__VIXORA_CURSOR__.show(label || \`Pressing \${key || 'Enter'}…\`, 'typing');
      }
      dispatchKeyEventPair(targetEl, mainKey, mods);
      await sleep(250);
      await waitForDomSettle(350, 1600);
      return { ok: true, key: key || 'Enter', url: location.href };
    }

    if (action === 'hover') {
      const el = resolveElement(target_id, selector);
      const lbl = getAccessibleLabel(el).slice(0, 36);
      const rect = await scrollIntoViewAndAim(el, label || \`Hovering "\${lbl || 'element'}"…\`, cursorEnabled, 'moving');
      el.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, clientX: rect.cx, clientY: rect.cy }));
      el.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false, clientX: rect.cx, clientY: rect.cy }));
      el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: rect.cx, clientY: rect.cy }));
      el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, clientX: rect.cx, clientY: rect.cy }));
      el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: rect.cx, clientY: rect.cy }));
      await sleep(360);
      await waitForDomSettle(320, 1200);
      return { ok: true, hovered: lbl || el.tagName, rect };
    }

    if (action === 'click') {
      const el = resolveElement(target_id, selector);
      const lbl = getAccessibleLabel(el).slice(0, 42);
      const rect = await scrollIntoViewAndAim(el, label || \`Clicking "\${lbl || 'element'}"…\`, cursorEnabled, 'moving');
      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        await window.__VIXORA_CURSOR__.clickAt(rect.cx, rect.cy);
      }
      if (!skipSyntheticClick) {
        dispatchPointerClickSequence(el, rect);
        // If native checkbox/radio or anchor href navigation was suppressed, ensure activation
      }
      await sleep(280);
      await waitForDomSettle(400, 2200);
      const afterHash = simpleHash(String(document.body?.innerText || '').slice(0, 4000));
      return {
        ok: true,
        clicked: true,
        label: lbl || el.tagName,
        rect,
        url: location.href,
        urlChanged: location.href !== beforeUrl,
        domChanged: afterHash !== beforeHash
      };
    }

    if (action === 'type') {
      const el = resolveElement(target_id, selector);
      if (isSensitiveField(el)) {
        throw new Error('Blocked typing into a password, 2FA, or payment card field for your safety.');
      }
      const lbl = getAccessibleLabel(el).slice(0, 32);
      const rect = await scrollIntoViewAndAim(el, label || \`Typing into "\${lbl || 'field'}"…\`, cursorEnabled, 'moving');
      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        await window.__VIXORA_CURSOR__.clickAt(rect.cx, rect.cy);
      }
      dispatchPointerClickSequence(el, rect);
      await sleep(120);
      await typeHumanText(el, text, clear !== false, cursorEnabled, label || \`Typing into "\${lbl || 'field'}"…\`);
      if (press_enter) {
        await sleep(140);
        dispatchKeyEventPair(el, 'Enter');
        if (el.form && typeof el.form.requestSubmit === 'function' && String(el.tagName).toLowerCase() === 'input') {
          try {
            // Only request submit if Enter didn't trigger form submit/navigation
          } catch {}
        }
      }
      await sleep(280);
      await waitForDomSettle(380, 1800);
      const valueNow = el.isContentEditable
        ? String(el.innerText || '').slice(0, 120)
        : String(el.value || '').slice(0, 120);
      return {
        ok: true,
        typed: true,
        length: String(text || '').length,
        valueNow,
        pressEnter: Boolean(press_enter),
        url: location.href
      };
    }

    if (action === 'select') {
      const el = resolveElement(target_id, selector);
      if (!el || el.tagName.toLowerCase() !== 'select') {
        throw new Error('Target element is not a <select> dropdown.');
      }
      const rect = await scrollIntoViewAndAim(el, label || \`Selecting "\${String(text || '').slice(0, 28)}"…\`, cursorEnabled, 'moving');
      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        await window.__VIXORA_CURSOR__.clickAt(rect.cx, rect.cy);
      }
      const want = String(text || '').trim().toLowerCase();
      let matched = null;
      for (const opt of Array.from(el.options || [])) {
        if (String(opt.value).toLowerCase() === want || String(opt.text).trim().toLowerCase() === want) {
          matched = opt;
          break;
        }
      }
      if (!matched) {
        for (const opt of Array.from(el.options || [])) {
          if (String(opt.text).trim().toLowerCase().includes(want) || String(opt.value).toLowerCase().includes(want)) {
            matched = opt;
            break;
          }
        }
      }
      if (!matched) {
        throw new Error(\`Dropdown option "\${text}" not found.\`);
      }
      el.value = matched.value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(260);
      await waitForDomSettle(300, 1200);
      return { ok: true, selected: matched.text || matched.value, value: matched.value };
    }

    if (action === 'upload_file') {
      const el = resolveElement(target_id, selector);
      if (!el || el.tagName.toLowerCase() !== 'input' || String(el.getAttribute('type') || '').toLowerCase() !== 'file') {
        throw new Error('Target element is not a file upload input (<input type="file">).');
      }
      if (!filePayload || !filePayload.base64 || !filePayload.name) {
        throw new Error('NO_FILE_ATTACHED');
      }
      const rect = await scrollIntoViewAndAim(el, label || \`Uploading \${filePayload.name}…\`, cursorEnabled, 'moving');
      if (window.__VIXORA_CURSOR__ && cursorEnabled) {
        await window.__VIXORA_CURSOR__.clickAt(rect.cx, rect.cy);
      }
      const blob = base64ToBlob(filePayload.base64, filePayload.mimeType);
      const file = new File([blob], filePayload.name, { type: filePayload.mimeType || 'application/octet-stream' });
      const dt = new DataTransfer();
      dt.items.add(file);
      el.files = dt.files;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      await sleep(400);
      await waitForDomSettle(400, 1800);
      return { ok: true, uploaded: filePayload.name, size: file.size };
    }

    throw new Error('Unsupported content script action: ' + action);
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.type) return;
    if (msg.type === 'VX_PING') {
      sendResponse({ ok: true, isTop: window === window.top, url: location.href });
      return;
    }
    if (msg.type === 'VX_SNAPSHOT') {
      (async () => {
        if (msg.waitForSettle !== false) {
          await waitForDomSettle(320, 1600);
        }
        const snapshot = buildSnapshot(msg.options || {});
        sendResponse({ ok: true, snapshot });
      })().catch((err) => sendResponse({ ok: false, error: err?.message || 'Snapshot failed' }));
      return true;
    }
    if (msg.type === 'VX_ACTION') {
      executePageAction(msg.payload || {})
        .then((result) => sendResponse({ ok: true, result }))
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Action failed' }));
      return true;
    }
    if (msg.type === 'VX_CURSOR') {
      if (window.__VIXORA_CURSOR__) {
        if (msg.visible === false) window.__VIXORA_CURSOR__.hide(msg.delayMs || 0);
        else window.__VIXORA_CURSOR__.show(msg.label, msg.state || 'thinking');
      }
      sendResponse({ ok: true });
      return;
    }
  });
})();
`;
