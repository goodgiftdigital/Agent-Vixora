export const CURSOR_JS = `(() => {
  if (window !== window.top) return;
  if (window.__VIXORA_CURSOR__) return;

  const ACCENT = '#F97316';
  const ACCENT_DARK = '#EA580C';
  const STATE_COLORS = {
    idle: '#F97316',
    moving: '#F97316',
    clicking: '#FB923C',
    typing: '#38BDF8',
    thinking: '#A855F7',
    paused: '#F59E0B',
    done: '#10B981',
    error: '#EF4444'
  };

  let host = null;
  let root = null;
  let cursorEl = null;
  let arrowWrap = null;
  let pointerPath = null;
  let labelEl = null;
  let labelDot = null;
  let labelText = null;
  let highlightBox = null;
  let rippleLayer = null;

  let currentX = Math.round(window.innerWidth * 0.5);
  let currentY = Math.round(window.innerHeight * 0.35);
  let currentState = 'idle';
  let visible = false;
  let activeAnimId = null;
  let hideTimer = null;

  function ensureMounted() {
    if (host && host.isConnected) return;
    host = document.createElement('div');
    host.id = '__vixora_agent_cursor_host__';
    host.style.cssText = [
      'position: fixed',
      'inset: 0',
      'width: 100vw',
      'height: 100vh',
      'pointer-events: none',
      'z-index: 2147483647',
      'overflow: hidden',
      'margin: 0',
      'padding: 0',
      'border: 0',
      'background: transparent'
    ].join(';');

    root = host.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = \`
      * { box-sizing: border-box; pointer-events: none !important; user-select: none !important; }
      .stage {
        position: fixed;
        inset: 0;
        overflow: hidden;
        opacity: 0;
        transition: opacity 220ms ease;
      }
      .stage.visible { opacity: 1; }
      .highlight {
        position: fixed;
        border: 2px solid \${ACCENT};
        background: rgba(249, 115, 22, 0.10);
        border-radius: 8px;
        box-shadow: 0 0 0 3px rgba(249, 115, 22, 0.18), 0 0 18px rgba(249, 115, 22, 0.25);
        opacity: 0;
        transition: all 220ms cubic-bezier(0.22, 1, 0.36, 1);
      }
      .highlight.show { opacity: 1; }
      .cursor {
        position: fixed;
        top: 0;
        left: 0;
        transform: translate3d(0, 0, 0);
        will-change: transform;
        display: flex;
        align-items: flex-start;
        gap: 0;
      }
      .arrow-wrap {
        width: 28px;
        height: 32px;
        transform-origin: 4px 3px;
        transition: transform 110ms cubic-bezier(0.34, 1.56, 0.64, 1);
        filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.45)) drop-shadow(0 0 6px rgba(249, 115, 22, 0.45));
      }
      .arrow-wrap.pressed {
        transform: scale(0.76) translate(1px, 2px);
      }
      .label {
        margin-top: 18px;
        margin-left: 4px;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        max-width: 260px;
        padding: 5px 10px;
        border-radius: 999px;
        background: rgba(15, 23, 42, 0.94);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42), 0 0 0 1px rgba(249, 115, 22, 0.25);
        color: #F8FAFC;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
        font-size: 11.5px;
        font-weight: 600;
        line-height: 1.25;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        backdrop-filter: blur(8px);
        transition: opacity 180ms ease, transform 180ms ease;
      }
      .label.empty { opacity: 0; transform: translateY(-3px); }
      .dot {
        width: 7px;
        height: 7px;
        border-radius: 999px;
        background: \${ACCENT};
        flex-shrink: 0;
        box-shadow: 0 0 8px \${ACCENT};
      }
      .dot.pulse {
        animation: vxPulse 1s ease-in-out infinite;
      }
      @keyframes vxPulse {
        0%, 100% { transform: scale(1); opacity: 1; }
        50% { transform: scale(1.45); opacity: 0.65; }
      }
      .ripple {
        position: fixed;
        width: 16px;
        height: 16px;
        border-radius: 999px;
        border: 2.5px solid \${ACCENT};
        background: rgba(249, 115, 22, 0.22);
        transform: translate(-50%, -50%) scale(0.4);
        opacity: 0.95;
        animation: vxRipple 540ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
      }
      @keyframes vxRipple {
        0% { transform: translate(-50%, -50%) scale(0.4); opacity: 0.95; }
        100% { transform: translate(-50%, -50%) scale(3.4); opacity: 0; }
      }
      .ripple.secondary {
        border-color: rgba(255, 255, 255, 0.85);
        background: transparent;
        animation-duration: 420ms;
      }
      .ring-border {
        position: fixed;
        inset: 0;
        border: 2px solid rgba(249, 115, 22, 0.45);
        box-shadow: inset 0 0 28px rgba(249, 115, 22, 0.14);
        pointer-events: none;
        opacity: 0;
        transition: opacity 260ms ease;
      }
      .stage.visible .ring-border { opacity: 1; }
    \`;

    const stage = document.createElement('div');
    stage.className = 'stage';

    const ringBorder = document.createElement('div');
    ringBorder.className = 'ring-border';

    highlightBox = document.createElement('div');
    highlightBox.className = 'highlight';

    rippleLayer = document.createElement('div');

    cursorEl = document.createElement('div');
    cursorEl.className = 'cursor';
    cursorEl.style.transform = \`translate3d(\${currentX}px, \${currentY}px, 0)\`;

    arrowWrap = document.createElement('div');
    arrowWrap.className = 'arrow-wrap';
    arrowWrap.innerHTML = \`
      <svg viewBox="0 0 28 32" width="28" height="32" xmlns="http://www.w3.org/2000/svg">
        <path
          id="vx-pointer"
          d="M3 2 L3 26.2 L9.4 20.1 L14.4 29.8 L18.5 27.7 L13.5 18.2 L22.8 18.2 Z"
          fill="\${ACCENT}"
          stroke="#FFFFFF"
          stroke-width="2"
          stroke-linejoin="round"
        />
      </svg>
    \`;
    pointerPath = arrowWrap.querySelector('#vx-pointer');

    labelEl = document.createElement('div');
    labelEl.className = 'label empty';
    labelDot = document.createElement('span');
    labelDot.className = 'dot';
    labelText = document.createElement('span');
    labelEl.appendChild(labelDot);
    labelEl.appendChild(labelText);

    cursorEl.appendChild(arrowWrap);
    cursorEl.appendChild(labelEl);

    stage.appendChild(ringBorder);
    stage.appendChild(highlightBox);
    stage.appendChild(rippleLayer);
    stage.appendChild(cursorEl);

    root.appendChild(style);
    root.appendChild(stage);

    (document.documentElement || document.body).appendChild(host);
  }

  function getStage() {
    ensureMounted();
    return root.querySelector('.stage');
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function applyTransform(x, y) {
    if (!cursorEl) return;
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 720;
    const cx = clamp(x, 2, vw - 6);
    const cy = clamp(y, 2, vh - 6);
    cursorEl.style.transform = \`translate3d(\${cx.toFixed(1)}px, \${cy.toFixed(1)}px, 0)\`;
    if (labelEl) {
      if (cx > vw - 265) {
        labelEl.style.marginLeft = '-210px';
      } else {
        labelEl.style.marginLeft = '4px';
      }
      if (cy > vh - 58) {
        labelEl.style.marginTop = '-32px';
      } else {
        labelEl.style.marginTop = '18px';
      }
    }
  }

  function setState(stateName) {
    ensureMounted();
    currentState = stateName || 'idle';
    const color = STATE_COLORS[currentState] || ACCENT;
    if (pointerPath) pointerPath.setAttribute('fill', color);
    if (labelDot) {
      labelDot.style.background = color;
      labelDot.style.boxShadow = \`0 0 8px \${color}\`;
      const pulsing = currentState === 'thinking' || currentState === 'typing' || currentState === 'moving';
      labelDot.className = pulsing ? 'dot pulse' : 'dot';
    }
  }

  function setLabel(text) {
    ensureMounted();
    const clean = String(text || '').trim().slice(0, 64);
    labelText.textContent = clean;
    labelEl.className = clean ? 'label' : 'label empty';
  }

  function show(label, stateName) {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    const stage = getStage();
    stage.classList.add('visible');
    visible = true;
    applyTransform(currentX, currentY);
    if (label !== undefined) setLabel(label);
    if (stateName) setState(stateName);
  }

  function hide(delayMs = 0) {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
    const doHide = () => {
      if (!root) return;
      const stage = root.querySelector('.stage');
      if (stage) stage.classList.remove('visible');
      if (highlightBox) highlightBox.classList.remove('show');
      visible = false;
    };
    if (delayMs > 0) {
      hideTimer = setTimeout(doHide, delayMs);
    } else {
      doHide();
    }
  }

  function highlightRect(rect, durationMs = 1400) {
    ensureMounted();
    if (!rect || rect.width <= 0 || rect.height <= 0) {
      highlightBox.classList.remove('show');
      return;
    }
    const pad = 4;
    highlightBox.style.left = \`\${Math.max(0, rect.x - pad)}px\`;
    highlightBox.style.top = \`\${Math.max(0, rect.y - pad)}px\`;
    highlightBox.style.width = \`\${rect.width + pad * 2}px\`;
    highlightBox.style.height = \`\${rect.height + pad * 2}px\`;
    highlightBox.classList.add('show');
    if (durationMs > 0) {
      clearTimeout(highlightBox.__vxTimer);
      highlightBox.__vxTimer = setTimeout(() => {
        if (highlightBox) highlightBox.classList.remove('show');
      }, durationMs);
    }
  }

  function clearHighlight() {
    if (highlightBox) highlightBox.classList.remove('show');
  }

  function spawnRipple(x, y) {
    ensureMounted();
    const r1 = document.createElement('div');
    r1.className = 'ripple';
    r1.style.left = \`\${x}px\`;
    r1.style.top = \`\${y}px\`;
    rippleLayer.appendChild(r1);

    const r2 = document.createElement('div');
    r2.className = 'ripple secondary';
    r2.style.left = \`\${x}px\`;
    r2.style.top = \`\${y}px\`;
    rippleLayer.appendChild(r2);

    setTimeout(() => {
      r1.remove();
      r2.remove();
    }, 620);
  }

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function cubicBezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return u * u * u * p0 + 3 * u * u * t * p1 + 3 * u * t * t * p2 + t * t * t * p3;
  }

  function moveTo(targetX, targetY, options = {}) {
    return new Promise((resolve) => {
      ensureMounted();
      show(options.label, options.state || 'moving');

      if (activeAnimId) {
        cancelAnimationFrame(activeAnimId);
        activeAnimId = null;
      }

      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const tx = clamp(Number(targetX) || vw / 2, 4, vw - 4);
      const ty = clamp(Number(targetY) || vh / 2, 4, vh - 4);

      if (options.instant) {
        currentX = tx;
        currentY = ty;
        applyTransform(tx, ty);
        resolve({ x: tx, y: ty });
        return;
      }

      const sx = currentX;
      const sy = currentY;
      const dx = tx - sx;
      const dy = ty - sy;
      const dist = Math.hypot(dx, dy);

      if (dist < 2) {
        currentX = tx;
        currentY = ty;
        applyTransform(tx, ty);
        resolve({ x: tx, y: ty });
        return;
      }

      const duration = clamp(Number(options.durationMs) || Math.round(280 + Math.min(dist, 1200) * 0.44), 300, 800);
      const nx = -dy / (dist || 1);
      const ny = dx / (dist || 1);
      const curveSign = Math.random() > 0.5 ? 1 : -1;
      const curveMag = Math.min(95, Math.max(14, dist * 0.16)) * curveSign;

      const cp1x = sx + dx * 0.3 + nx * curveMag;
      const cp1y = sy + dy * 0.3 + ny * curveMag;
      const cp2x = sx + dx * 0.72 + nx * curveMag * 0.45;
      const cp2y = sy + dy * 0.72 + ny * curveMag * 0.45;

      const startTime = performance.now();

      function tick(now) {
        const rawT = clamp((now - startTime) / duration, 0, 1);
        const t = easeInOutCubic(rawT);
        let x = cubicBezier(sx, cp1x, cp2x, tx, t);
        let y = cubicBezier(sy, cp1y, cp2y, ty, t);

        if (rawT < 0.92 && dist > 18) {
          const jitterAmp = (1 - rawT) * 1.4;
          x += Math.sin(rawT * 31.4) * jitterAmp;
          y += Math.cos(rawT * 27.1) * jitterAmp;
        }

        currentX = x;
        currentY = y;
        applyTransform(x, y);

        if (rawT < 1) {
          activeAnimId = requestAnimationFrame(tick);
        } else {
          activeAnimId = null;
          currentX = tx;
          currentY = ty;
          applyTransform(tx, ty);
          resolve({ x: tx, y: ty });
        }
      }

      activeAnimId = requestAnimationFrame(tick);
    });
  }

  function clickAt(x, y) {
    return new Promise((resolve) => {
      ensureMounted();
      const cx = typeof x === 'number' ? x : currentX;
      const cy = typeof y === 'number' ? y : currentY;
      setState('clicking');
      spawnRipple(cx, cy);
      if (arrowWrap) {
        arrowWrap.classList.add('pressed');
      }
      setTimeout(() => {
        if (arrowWrap) arrowWrap.classList.remove('pressed');
        resolve({ x: cx, y: cy });
      }, 150);
    });
  }

  window.__VIXORA_CURSOR__ = {
    show,
    hide,
    moveTo,
    clickAt,
    setLabel,
    setState,
    highlightRect,
    clearHighlight,
    getPosition: () => ({ x: currentX, y: currentY, visible, state: currentState })
  };

  // Re-attach cleanly if a SPA replaces document.documentElement children
  const observer = new MutationObserver(() => {
    if (visible && host && !host.isConnected) {
      (document.documentElement || document.body)?.appendChild(host);
    }
  });
  observer.observe(document, { childList: true, subtree: false });
})();
`;
