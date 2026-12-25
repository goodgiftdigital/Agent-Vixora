import {
  NGOZI_BRAND_NAME,
  NGOZI_BRAND_TAGLINE,
  NgoziAnimationTheme,
  NgoziComputedTimeline,
  NgoziLessonLine,
  NgoziMotionPreset,
  NgoziTimelineSegment,
  inferAnimationThemeFromText,
  inferSectionForLine,
  inferVisualPropFromText
} from '../services/teacherNgoziService';

export interface NgoziRenderOptions {
  aspectRatio: '16:9' | '9:16';
  teacherPhoto?: HTMLImageElement | null;
  showSubtitles?: boolean;
  themeOverride?: NgoziAnimationTheme;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const x = Math.min(1, Math.max(0, t));
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const easeInOutSine = (t: number) => -(Math.cos(Math.PI * Math.min(1, Math.max(0, t))) - 1) / 2;
const easeOutElastic = (t: number) => {
  const x = Math.min(1, Math.max(0, t));
  if (x === 0 || x === 1) return x;
  const c4 = (2 * Math.PI) / 3;
  return Math.pow(2, -9 * x) * Math.sin((x * 10 - 0.75) * c4) + 1;
};

function drawStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  spikes: number,
  outerRadius: number,
  innerRadius: number,
  fill: string,
  rotation = 0,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.rotate(rotation);
  ctx.beginPath();
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.moveTo(0, -outerRadius);
  for (let i = 0; i < spikes; i++) {
    ctx.lineTo(Math.cos(rot) * outerRadius, Math.sin(rot) * outerRadius);
    rot += step;
    ctx.lineTo(Math.cos(rot) * innerRadius, Math.sin(rot) * innerRadius);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();
}

function draw3DSphere(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  highlightColor: string,
  midColor: string,
  shadowColor: string,
  alpha = 1
) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  const grad = ctx.createRadialGradient(
    cx - radius * 0.34,
    cy - radius * 0.34,
    radius * 0.08,
    cx,
    cy,
    radius
  );
  grad.addColorStop(0, highlightColor);
  grad.addColorStop(0.5, midColor);
  grad.addColorStop(1, shadowColor);

  ctx.shadowColor = 'rgba(15, 23, 42, 0.25)';
  ctx.shadowBlur = radius * 0.35;
  ctx.shadowOffsetY = radius * 0.2;
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fill();

  // Specular gloss dot
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.beginPath();
  ctx.ellipse(cx - radius * 0.32, cy - radius * 0.35, radius * 0.24, radius * 0.13, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function draw3DExtrudedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  faceColor: string,
  depthColor: string,
  depthLayers = 6,
  outlineColor?: string
) {
  ctx.save();
  for (let i = depthLayers; i >= 1; i--) {
    ctx.fillStyle = depthColor;
    ctx.fillText(text, x + i * 0.9, y + i * 1.15);
  }
  if (outlineColor) {
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = outlineColor;
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = faceColor;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function draw3DPrismBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  topColor: string,
  frontColor: string,
  sideColor: string,
  label: string,
  rotation = 0,
  alpha = 0.92
) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  ctx.rotate(rotation);

  const half = size / 2;
  const depth = size * 0.28;

  // Drop shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(depth * 0.3, half + depth * 0.45, half * 0.95, size * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top face
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.moveTo(-half, -half);
  ctx.lineTo(-half + depth, -half - depth * 0.7);
  ctx.lineTo(half + depth, -half - depth * 0.7);
  ctx.lineTo(half, -half);
  ctx.closePath();
  ctx.fill();

  // Right side face
  ctx.fillStyle = sideColor;
  ctx.beginPath();
  ctx.moveTo(half, -half);
  ctx.lineTo(half + depth, -half - depth * 0.7);
  ctx.lineTo(half + depth, half - depth * 0.7);
  ctx.lineTo(half, half);
  ctx.closePath();
  ctx.fill();

  // Front face
  ctx.fillStyle = frontColor;
  ctx.beginPath();
  ctx.roundRect(-half, -half, size, size, Math.max(6, size * 0.14));
  ctx.fill();

  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.stroke();

  if (label) {
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.round(size * 0.56)}px "Fredoka", "Nunito", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 2);
  }
  ctx.restore();
}

function draw3DRoundedCard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  borderColor: string,
  lipColor: string,
  innerTopColor: string,
  innerBottomColor: string
) {
  ctx.save();
  // Soft ambient shadow
  ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 18;
  ctx.fillStyle = lipColor;
  ctx.beginPath();
  ctx.roundRect(x, y + 10, w, h, radius);
  ctx.fill();

  // Main outer white shell
  ctx.shadowColor = 'transparent';
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = borderColor;
  ctx.stroke();

  // Recessed inner gradient stage
  const innerGrad = ctx.createLinearGradient(x, y, x, y + h);
  innerGrad.addColorStop(0, innerTopColor);
  innerGrad.addColorStop(1, innerBottomColor);
  ctx.fillStyle = innerGrad;
  ctx.beginPath();
  ctx.roundRect(x + 12, y + 12, w - 24, h - 24, Math.max(12, radius - 8));
  ctx.fill();

  // Top glossy sheen strip
  const sheen = ctx.createLinearGradient(x, y + 12, x, y + h * 0.25);
  sheen.addColorStop(0, 'rgba(255,255,255,0.68)');
  sheen.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheen;
  ctx.beginPath();
  ctx.roundRect(x + 14, y + 14, w - 28, h * 0.22, Math.max(10, radius - 10));
  ctx.fill();
  ctx.restore();
}

function drawTeacherPhotoFrame(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null | undefined,
  cx: number,
  cy: number,
  radius: number,
  time: number,
  isCenterHero = false
) {
  ctx.save();
  const bob = Math.sin(time * 2.8) * (isCenterHero ? 6 : 3);
  const y = cy + bob;

  // 3D golden sunbeam glow
  const glow = ctx.createRadialGradient(cx, y, radius * 0.7, cx, y, radius * 1.35);
  glow.addColorStop(0, 'rgba(251, 191, 36, 0.5)');
  glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, y, radius * 1.35, 0, Math.PI * 2);
  ctx.fill();

  // 3D bottom lip ring
  ctx.fillStyle = '#B45309';
  ctx.beginPath();
  ctx.arc(cx, y + 5, radius + 8, 0, Math.PI * 2);
  ctx.fill();

  // Gold & white beveled border ring
  ctx.beginPath();
  ctx.arc(cx, y, radius + 7, 0, Math.PI * 2);
  ctx.fillStyle = '#FBBF24';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx, y, radius + 3, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  // Clip portrait circle
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, y, radius, 0, Math.PI * 2);
  ctx.clip();

  if (img && img.complete && img.naturalWidth > 0) {
    // Draw user's exact uploaded photo preserved with cover crop
    const scale = Math.max((radius * 2) / img.naturalWidth, (radius * 2) / img.naturalHeight);
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    ctx.drawImage(img, cx - drawW / 2, y - drawH / 2, drawW, drawH);
  } else {
    // Respectful monogram placeholder (never generate a fake person!)
    const grad = ctx.createLinearGradient(cx - radius, y - radius, cx + radius, y + radius);
    grad.addColorStop(0, '#EA580C');
    grad.addColorStop(1, '#D97706');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - radius, y - radius, radius * 2, radius * 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${Math.round(radius * 0.58)}px "Fredoka", "Nunito", sans-serif`;
    ctx.fillText('TN', cx, y - radius * 0.08);
    ctx.font = `700 ${Math.max(11, Math.round(radius * 0.16))}px "Nunito", sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText('Upload Photo', cx, y + radius * 0.44);
  }
  ctx.restore();

  // 3D Teacher label pill below circle
  const labelW = Math.max(134, radius * 1.48);
  const labelH = isCenterHero ? 36 : 27;
  const labelY = y + radius - labelH * 0.35;

  ctx.fillStyle = '#115E59';
  ctx.beginPath();
  ctx.roundRect(cx - labelW / 2, labelY + 4, labelW, labelH, labelH / 2);
  ctx.fill();

  ctx.fillStyle = '#0F766E';
  ctx.beginPath();
  ctx.roundRect(cx - labelW / 2, labelY, labelW, labelH, labelH / 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `800 ${isCenterHero ? 16 : 13}px "Nunito", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Teacher Ngozi', cx, labelY + labelH / 2 + 1);
  ctx.restore();
}

function resolveSceneProp(line: NgoziLessonLine): string {
  const narration = (line.narrationText || '').trim();
  const rawProp = (line.visualProp || '').trim().toLowerCase();
  const fromNarration = inferVisualPropFromText(narration);
  const rawBase = rawProp.replace(/^(10|[1-9])\s+/, '').trim();
  const rawMentionedInText = Boolean(
    rawBase && new RegExp(`\\b${rawBase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}s?\\b`, 'i').test(narration)
  );

  // If the spoken narration explicitly mentions a concrete object/count, always follow what is spoken!
  if (fromNarration && fromNarration !== 'star') {
    if (rawProp && rawMentionedInText && !/^(10|[1-9])\s+/.test(fromNarration)) {
      return rawProp;
    }
    return fromNarration;
  }

  if (narration && /\bstars?\b/i.test(narration)) {
    return 'star';
  }

  if (rawProp && (rawMentionedInText || ['hero', 'friend', 'heart', 'trophy', 'smile', 'book'].includes(rawProp))) {
    return rawProp;
  }
  return fromNarration || rawProp || 'star';
}

function drawSpinningWheel(ctx: CanvasRenderingContext2D, wx: number, wy: number, r: number, spinAngle: number) {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.14);
  ctx.strokeStyle = '#334155';
  ctx.stroke();

  ctx.fillStyle = '#E2E8F0';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(spinAngle);
  ctx.strokeStyle = '#64748B';
  ctx.lineWidth = Math.max(1.8, r * 0.12);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
    ctx.lineTo(-Math.cos(a) * r * 0.5, -Math.sin(a) * r * 0.5);
    ctx.stroke();
  }
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSingleObjectProp(
  ctx: CanvasRenderingContext2D,
  w: string,
  s: number,
  time: number
) {
  if (w.includes('car') || w.includes('truck')) {
    const bounceY = Math.sin(time * 9) * (s * 0.015);
    const carTop = w.includes('blue') ? '#60A5FA' : w.includes('yellow') ? '#FDE047' : w.includes('green') ? '#4ADE80' : '#FB7185';
    const carMid = w.includes('blue') ? '#2563EB' : w.includes('yellow') ? '#F59E0B' : w.includes('green') ? '#16A34A' : '#EF4444';
    const carDark = w.includes('blue') ? '#1E3A8A' : w.includes('yellow') ? '#B45309' : w.includes('green') ? '#14532D' : '#991B1B';

    // Road shadow & dashes
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.roundRect(-s * 0.62, s * 0.25, s * 1.24, s * 0.14, 8);
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    for (let i = -2; i <= 2; i++) {
      const dashX = ((i * s * 0.28 - (time * s * 0.7) % (s * 0.28)));
      if (Math.abs(dashX) < s * 0.52) {
        ctx.fillRect(dashX - s * 0.06, s * 0.305, s * 0.12, s * 0.025);
      }
    }

    ctx.save();
    ctx.translate(0, bounceY);
    // Upper cabin
    ctx.fillStyle = carMid;
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, -s * 0.04);
    ctx.quadraticCurveTo(-s * 0.26, -s * 0.34, -s * 0.1, -s * 0.35);
    ctx.lineTo(s * 0.14, -s * 0.35);
    ctx.quadraticCurveTo(s * 0.28, -s * 0.33, s * 0.34, -s * 0.04);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = carDark;
    ctx.stroke();

    // Tinted windows with reflection
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.roundRect(-s * 0.24, -s * 0.29, s * 0.21, s * 0.21, [10, 4, 2, 2]);
    ctx.roundRect(s * 0.01, -s * 0.29, s * 0.24, s * 0.21, [4, 12, 2, 2]);
    ctx.fill();
    ctx.strokeStyle = '#0284C7';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Main lower glossy 3D car body
    const bodyGrad = ctx.createLinearGradient(0, -s * 0.08, 0, s * 0.2);
    bodyGrad.addColorStop(0, carTop);
    bodyGrad.addColorStop(0.5, carMid);
    bodyGrad.addColorStop(1, carDark);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.roundRect(-s * 0.54, -s * 0.06, s * 1.08, s * 0.27, [18, 28, 12, 12]);
    ctx.fill();
    ctx.strokeStyle = carDark;
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Headlight & warm glow beam
    ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
    ctx.beginPath();
    ctx.moveTo(s * 0.52, s * 0.04);
    ctx.lineTo(s * 0.72, -s * 0.04);
    ctx.lineTo(s * 0.72, s * 0.16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.ellipse(s * 0.51, s * 0.05, s * 0.045, s * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    // Taillight & chrome bumper trim
    ctx.fillStyle = '#FCA5A5';
    ctx.beginPath();
    ctx.roundRect(-s * 0.54, s * 0.01, s * 0.05, s * 0.08, 3);
    ctx.fill();

    ctx.fillStyle = '#E2E8F0';
    ctx.beginPath();
    ctx.roundRect(-s * 0.57, s * 0.15, s * 0.12, s * 0.06, 4);
    ctx.roundRect(s * 0.45, s * 0.15, s * 0.12, s * 0.06, 4);
    ctx.fill();

    // Door handle
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.roundRect(-s * 0.06, s * 0.01, s * 0.1, s * 0.03, 3);
    ctx.fill();

    // Spinning wheels
    drawSpinningWheel(ctx, -s * 0.3, s * 0.21, s * 0.135, time * 5);
    drawSpinningWheel(ctx, s * 0.3, s * 0.21, s * 0.135, time * 5);
    ctx.restore();
  } else if (w.includes('ship') || w.includes('boat') || w.includes('sail')) {
    const rock = Math.sin(time * 2.4) * 0.055;
    const bob = Math.cos(time * 2.4) * (s * 0.03);
    ctx.save();
    ctx.translate(0, bob);
    ctx.rotate(rock);

    // Tall wooden mast
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-s * 0.025, -s * 0.52, s * 0.05, s * 0.62);

    // Waving red pennant flag at top of mast
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(s * 0.02, -s * 0.52);
    ctx.quadraticCurveTo(s * 0.16, -s * 0.55 + Math.sin(time * 7) * 5, s * 0.24, -s * 0.46);
    ctx.lineTo(s * 0.02, -s * 0.41);
    ctx.closePath();
    ctx.fill();

    // Billowing front & back sails
    const sailGrad = ctx.createLinearGradient(-s * 0.25, -s * 0.4, s * 0.3, 0);
    sailGrad.addColorStop(0, '#FFFFFF');
    sailGrad.addColorStop(1, '#FDE68A');
    ctx.fillStyle = sailGrad;
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2.5;
    // Main sail
    ctx.beginPath();
    ctx.moveTo(s * 0.02, -s * 0.43);
    ctx.quadraticCurveTo(s * 0.36, -s * 0.22, s * 0.3, s * 0.02);
    ctx.lineTo(s * 0.02, s * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Jib sail
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(-s * 0.02, -s * 0.38);
    ctx.quadraticCurveTo(-s * 0.28, -s * 0.18, -s * 0.34, s * 0.02);
    ctx.lineTo(-s * 0.02, s * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // White upper deck cabin
    ctx.fillStyle = '#F8FAFC';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-s * 0.22, s * 0.02, s * 0.44, s * 0.12, [6, 6, 0, 0]);
    ctx.fill();
    ctx.stroke();

    // 3D Curved Ship Hull
    const hullGrad = ctx.createLinearGradient(0, s * 0.1, 0, s * 0.36);
    hullGrad.addColorStop(0, '#1D4ED8');
    hullGrad.addColorStop(0.65, '#1E3A8A');
    hullGrad.addColorStop(1, '#0F172A');
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.54, s * 0.12);
    ctx.lineTo(s * 0.56, s * 0.1);
    ctx.quadraticCurveTo(s * 0.46, s * 0.34, s * 0.28, s * 0.36);
    ctx.lineTo(-s * 0.34, s * 0.36);
    ctx.quadraticCurveTo(-s * 0.48, s * 0.31, -s * 0.54, s * 0.12);
    ctx.closePath();
    ctx.fill();

    // Crimson waterline accent & golden portholes
    ctx.fillStyle = '#EF4444';
    ctx.fillRect(-s * 0.42, s * 0.27, s * 0.82, s * 0.055);
    [-s * 0.22, 0, s * 0.22].forEach(px => {
      draw3DSphere(ctx, px, s * 0.19, s * 0.045, '#FEF08A', '#FACC15', '#B45309');
    });
    ctx.restore();

    // Animated Ocean Waves beneath hull
    ctx.fillStyle = '#0EA5E9';
    ctx.beginPath();
    ctx.moveTo(-s * 0.62, s * 0.46);
    for (let x = -s * 0.62; x <= s * 0.62; x += s * 0.12) {
      ctx.lineTo(x, s * 0.33 + Math.sin(x * 0.06 + time * 4) * (s * 0.04));
    }
    ctx.lineTo(s * 0.62, s * 0.46);
    ctx.closePath();
    ctx.fill();
  } else if (w.includes('train')) {
    // Rail track + wooden ties
    ctx.fillStyle = '#78350F';
    for (let i = -4; i <= 4; i++) {
      ctx.fillRect(i * s * 0.13 - s * 0.03, s * 0.33, s * 0.06, s * 0.06);
    }
    ctx.fillStyle = '#64748B';
    ctx.fillRect(-s * 0.62, s * 0.3, s * 1.24, s * 0.04);

    // Rising animated steam puffs
    for (let i = 0; i < 3; i++) {
      const cycle = ((time * 0.9 + i * 0.33) % 1);
      const sx = s * 0.22 - cycle * s * 0.36;
      const sy = -s * 0.34 - cycle * s * 0.28;
      const sr = s * (0.06 + cycle * 0.08);
      ctx.save();
      ctx.globalAlpha *= 1 - cycle * 0.8;
      draw3DSphere(ctx, sx, sy, sr, '#FFFFFF', '#F1F5F9', '#CBD5E1');
      ctx.restore();
    }

    // Smokestack
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.moveTo(s * 0.16, -s * 0.08);
    ctx.lineTo(s * 0.12, -s * 0.3);
    ctx.lineTo(s * 0.3, -s * 0.3);
    ctx.lineTo(s * 0.26, -s * 0.08);
    ctx.closePath();
    ctx.fill();

    // Rear conductor cab
    ctx.fillStyle = '#EF4444';
    ctx.strokeStyle = '#991B1B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-s * 0.45, -s * 0.24, s * 0.32, s * 0.44, [8, 8, 4, 4]);
    ctx.fill();
    ctx.stroke();

    // Cab roof & window
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(-s * 0.49, -s * 0.29, s * 0.4, s * 0.07, 6);
    ctx.fill();
    ctx.fillStyle = '#BAE6FD';
    ctx.beginPath();
    ctx.roundRect(-s * 0.38, -s * 0.17, s * 0.18, s * 0.14, 5);
    ctx.fill();

    // Boiler cylinder
    const boilGrad = ctx.createLinearGradient(0, -s * 0.1, 0, s * 0.2);
    boilGrad.addColorStop(0, '#38BDF8');
    boilGrad.addColorStop(0.6, '#0284C7');
    boilGrad.addColorStop(1, '#0369A1');
    ctx.fillStyle = boilGrad;
    ctx.beginPath();
    ctx.roundRect(-s * 0.16, -s * 0.09, s * 0.56, s * 0.29, [6, 18, 8, 4]);
    ctx.fill();
    ctx.strokeStyle = '#0F172A';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Front brass ring, headlamp & cowcatcher
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(s * 0.32, -s * 0.09, s * 0.04, s * 0.29);
    ctx.beginPath();
    ctx.arc(s * 0.41, s * 0.05, s * 0.055, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.moveTo(s * 0.38, s * 0.12);
    ctx.lineTo(s * 0.54, s * 0.27);
    ctx.lineTo(s * 0.36, s * 0.27);
    ctx.closePath();
    ctx.fill();

    // Coupled locomotive wheels
    const wheelSpin = time * 4.5;
    drawSpinningWheel(ctx, -s * 0.3, s * 0.22, s * 0.115, wheelSpin);
    drawSpinningWheel(ctx, -s * 0.02, s * 0.23, s * 0.1, wheelSpin);
    drawSpinningWheel(ctx, s * 0.22, s * 0.23, s * 0.1, wheelSpin);
    ctx.strokeStyle = '#FACC15';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.22 + Math.sin(wheelSpin) * 4);
    ctx.lineTo(s * 0.22, s * 0.23 + Math.sin(wheelSpin) * 4);
    ctx.stroke();
  } else if (w.includes('airplane') || w.includes('plane') || w.includes('aeroplane')) {
    ctx.save();
    ctx.rotate(-0.12 + Math.sin(time * 2.5) * 0.05);

    // Contrail lines
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(-s * 0.65, s * 0.05);
    ctx.lineTo(-s * 0.38, s * 0.03);
    ctx.stroke();
    ctx.setLineDash([]);

    // Far wing & tail fin
    ctx.fillStyle = '#0284C7';
    ctx.beginPath();
    ctx.moveTo(-s * 0.05, -s * 0.06);
    ctx.lineTo(s * 0.1, -s * 0.42);
    ctx.lineTo(s * 0.22, -s * 0.42);
    ctx.lineTo(s * 0.14, -s * 0.06);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-s * 0.38, -s * 0.03);
    ctx.lineTo(-s * 0.5, -s * 0.29);
    ctx.lineTo(-s * 0.34, -s * 0.29);
    ctx.lineTo(-s * 0.24, -s * 0.03);
    ctx.closePath();
    ctx.fill();

    // Sleek 3D fuselage
    const planeGrad = ctx.createLinearGradient(0, -s * 0.14, 0, s * 0.14);
    planeGrad.addColorStop(0, '#FFFFFF');
    planeGrad.addColorStop(0.65, '#E2E8F0');
    planeGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = planeGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.45, s * 0.14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Nose & windshield
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(s * 0.25, -s * 0.04, s * 0.11, s * 0.06, 0.2, 0, Math.PI * 2);
    ctx.fill();
    [-s * 0.16, -s * 0.04, s * 0.08].forEach(wx => {
      ctx.fillStyle = '#0EA5E9';
      ctx.beginPath();
      ctx.arc(wx, -s * 0.02, s * 0.038, 0, Math.PI * 2);
      ctx.fill();
    });

    // Near wing
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.moveTo(-s * 0.06, s * 0.05);
    ctx.lineTo(-s * 0.18, s * 0.38);
    ctx.lineTo(-s * 0.02, s * 0.38);
    ctx.lineTo(s * 0.16, s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#0369A1';
    ctx.stroke();

    // Spinning propeller
    const propH = s * (0.08 + 0.18 * Math.abs(Math.cos(time * 22)));
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(s * 0.47, 0, s * 0.028, propH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (w.includes('bus')) {
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#B45309';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-s * 0.5, -s * 0.25, s * 1.0, s * 0.46, [14, 20, 8, 8]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#1E293B';
    ctx.fillRect(-s * 0.5, s * 0.02, s * 1.0, s * 0.04);
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = '#BAE6FD';
      ctx.beginPath();
      ctx.roundRect(-s * 0.42 + i * s * 0.21, -s * 0.18, s * 0.16, s * 0.16, 4);
      ctx.fill();
    }
    drawSpinningWheel(ctx, -s * 0.28, s * 0.23, s * 0.12, time * 4);
    drawSpinningWheel(ctx, s * 0.28, s * 0.23, s * 0.12, time * 4);
  } else if (w.includes('bicycle') || w.includes('bike')) {
    drawSpinningWheel(ctx, -s * 0.3, s * 0.16, s * 0.18, time * 4.5);
    drawSpinningWheel(ctx, s * 0.3, s * 0.16, s * 0.18, time * 4.5);
    ctx.strokeStyle = '#0D9488';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-s * 0.3, s * 0.16);
    ctx.lineTo(-s * 0.05, -s * 0.12);
    ctx.lineTo(s * 0.22, -s * 0.12);
    ctx.lineTo(0, s * 0.16);
    ctx.closePath();
    ctx.moveTo(s * 0.3, s * 0.16);
    ctx.lineTo(s * 0.18, -s * 0.24);
    ctx.lineTo(s * 0.27, -s * 0.26);
    ctx.stroke();
    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.roundRect(-s * 0.14, -s * 0.2, s * 0.16, s * 0.06, 4);
    ctx.fill();
  } else if (w.includes('elephant')) {
    // Big ears
    const earFlap = Math.sin(time * 4) * 0.08;
    ctx.save();
    ctx.rotate(-earFlap);
    draw3DSphere(ctx, -s * 0.31, -s * 0.04, s * 0.22, '#CBD5E1', '#94A3B8', '#475569');
    draw3DSphere(ctx, -s * 0.31, -s * 0.02, s * 0.13, '#FBCFE8', '#F472B6', '#DB2777');
    ctx.restore();
    ctx.save();
    ctx.rotate(earFlap);
    draw3DSphere(ctx, s * 0.31, -s * 0.04, s * 0.22, '#CBD5E1', '#94A3B8', '#475569');
    draw3DSphere(ctx, s * 0.31, -s * 0.02, s * 0.13, '#FBCFE8', '#F472B6', '#DB2777');
    ctx.restore();

    draw3DSphere(ctx, 0, -s * 0.04, s * 0.3, '#E2E8F0', '#94A3B8', '#475569');
    // Waving trunk
    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = s * 0.13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.04);
    ctx.quadraticCurveTo(s * 0.06, s * 0.28, s * 0.2 + Math.sin(time * 3.5) * 10, s * 0.26);
    ctx.stroke();

    // Ivory tusks
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.moveTo(-s * 0.12, s * 0.1);
    ctx.quadraticCurveTo(-s * 0.2, s * 0.22, -s * 0.08, s * 0.24);
    ctx.lineTo(-s * 0.06, s * 0.1);
    ctx.fill();

    // Friendly eyes
    [-s * 0.11, s * 0.11].forEach(ex => {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, -s * 0.08, s * 0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, -s * 0.095, s * 0.015, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (w.includes('butterfly')) {
    const flap = 0.55 + 0.45 * Math.abs(Math.cos(time * 5.5));
    ctx.save();
    ctx.scale(flap, 1);
    [-1, 1].forEach(dir => {
      draw3DSphere(ctx, dir * s * 0.24, -s * 0.12, s * 0.22, '#F9A8D4', '#EC4899', '#9D174D');
      draw3DSphere(ctx, dir * s * 0.2, s * 0.15, s * 0.16, '#DDD6FE', '#8B5CF6', '#5B21B6');
      draw3DSphere(ctx, dir * s * 0.25, -s * 0.13, s * 0.07, '#FEF08A', '#FACC15', '#D97706');
    });
    ctx.restore();
    ctx.fillStyle = '#1E293B';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.03, s * 0.055, s * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.2);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.36, -s * 0.16, -s * 0.34);
    ctx.moveTo(0, -s * 0.2);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.36, s * 0.16, -s * 0.34);
    ctx.stroke();
  } else if (w.includes('bird')) {
    draw3DSphere(ctx, 0, s * 0.03, s * 0.28, '#7DD3FC', '#0EA5E9', '#0369A1');
    // Flapping wing
    ctx.save();
    ctx.translate(-s * 0.04, 0);
    ctx.rotate(Math.sin(time * 8) * 0.35);
    ctx.fillStyle = '#38BDF8';
    ctx.beginPath();
    ctx.ellipse(-s * 0.1, s * 0.04, s * 0.2, s * 0.11, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Golden beak
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(s * 0.25, -s * 0.03);
    ctx.lineTo(s * 0.42, s * 0.03);
    ctx.lineTo(s * 0.25, s * 0.09);
    ctx.closePath();
    ctx.fill();
    // Eye
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(s * 0.12, -s * 0.06, s * 0.042, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.includes('hat')) {
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.29, s * 0.63, s * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.24, s * 0.62, s * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 4;
    ctx.stroke();

    const hatGrad = ctx.createLinearGradient(-s * 0.3, -s * 0.3, s * 0.3, s * 0.2);
    hatGrad.addColorStop(0, '#FDE047');
    hatGrad.addColorStop(1, '#F59E0B');
    ctx.fillStyle = hatGrad;
    ctx.beginPath();
    ctx.roundRect(-s * 0.34, -s * 0.32, s * 0.68, s * 0.56, [s * 0.26, s * 0.26, 8, 8]);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#0D9488';
    ctx.fillRect(-s * 0.34, s * 0.04, s * 0.68, s * 0.14);
  } else if (w.includes('house') || w.includes('home')) {
    // Brick chimney
    ctx.fillStyle = '#9A3412';
    ctx.fillRect(s * 0.16, -s * 0.44, s * 0.14, s * 0.25);

    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.roundRect(-s * 0.34, -s * 0.03, s * 0.72, s * 0.5, 8);
    ctx.fill();

    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = '#92400E';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-s * 0.36, -s * 0.08, s * 0.72, s * 0.5, 8);
    ctx.fill();
    ctx.stroke();

    // Red gable roof
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-s * 0.46, -s * 0.05);
    ctx.lineTo(0, -s * 0.5);
    ctx.lineTo(s * 0.46, -s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Arched door + brass knob
    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.roundRect(-s * 0.1, s * 0.14, s * 0.2, s * 0.28, [12, 12, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(s * 0.05, s * 0.28, s * 0.025, 0, Math.PI * 2);
    ctx.fill();

    // Two paned windows
    [-s * 0.26, s * 0.14].forEach(wx => {
      ctx.fillStyle = '#BAE6FD';
      ctx.beginPath();
      ctx.roundRect(wx, s * 0.04, s * 0.12, s * 0.12, 3);
      ctx.fill();
      ctx.strokeStyle = '#0369A1';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  } else if (w.includes('ball')) {
    draw3DSphere(ctx, 0, 0, s * 0.42, '#FDA4AF', '#F43F5E', '#9F1239');
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.41, -0.55, 0.9);
    ctx.lineTo(0, 0);
    ctx.fill();
    ctx.strokeStyle = '#881337';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2);
    ctx.stroke();
  } else if (w.includes('rocket')) {
    ctx.save();
    ctx.rotate(-0.22 + Math.sin(time * 5) * 0.05);
    const flameScale = 0.85 + 0.25 * Math.sin(time * 18);
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.moveTo(-s * 0.13, s * 0.25);
    ctx.lineTo(0, s * (0.58 * flameScale));
    ctx.lineTo(s * 0.13, s * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(-s * 0.07, s * 0.25);
    ctx.lineTo(0, s * (0.45 * flameScale));
    ctx.lineTo(s * 0.07, s * 0.25);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, s * 0.05);
    ctx.lineTo(-s * 0.36, s * 0.32);
    ctx.lineTo(-s * 0.14, s * 0.26);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.18, s * 0.05);
    ctx.lineTo(s * 0.36, s * 0.32);
    ctx.lineTo(s * 0.14, s * 0.26);
    ctx.closePath();
    ctx.fill();

    const bodyGrad = ctx.createLinearGradient(-s * 0.2, 0, s * 0.2, 0);
    bodyGrad.addColorStop(0, '#F8FAFC');
    bodyGrad.addColorStop(0.6, '#E2E8F0');
    bodyGrad.addColorStop(1, '#94A3B8');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.04, s * 0.2, s * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-s * 0.15, -s * 0.25);
    ctx.quadraticCurveTo(0, -s * 0.56, s * 0.15, -s * 0.25);
    ctx.closePath();
    ctx.fill();

    draw3DSphere(ctx, 0, -s * 0.04, s * 0.1, '#BAE6FD', '#0EA5E9', '#0369A1');
    ctx.restore();
  } else if (
    w.includes('planet') ||
    w.includes('mars') ||
    w.includes('saturn') ||
    w.includes('earth') ||
    w.includes('mercury') ||
    w.includes('venus') ||
    w.includes('jupiter') ||
    w.includes('uranus') ||
    w.includes('neptune')
  ) {
    const isEarth = w.includes('earth');
    const isMars = w.includes('mars');
    draw3DSphere(
      ctx,
      0,
      0,
      s * 0.34,
      isEarth ? '#86EFAC' : isMars ? '#FCA5A5' : '#DDD6FE',
      isEarth ? '#0EA5E9' : isMars ? '#EF4444' : '#8B5CF6',
      isEarth ? '#0369A1' : isMars ? '#991B1B' : '#4C1D95'
    );
    ctx.save();
    ctx.rotate(-0.28);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.56, s * 0.15, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  } else if (w.includes('rainbow')) {
    const bands = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#3B82F6', '#8B5CF6'];
    bands.forEach((c, idx) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, s * 0.22, s * (0.48 - idx * 0.055), Math.PI, 0);
      ctx.stroke();
    });
    draw3DSphere(ctx, -s * 0.42, s * 0.22, s * 0.14, '#FFFFFF', '#F1F5F9', '#CBD5E1');
    draw3DSphere(ctx, s * 0.42, s * 0.22, s * 0.14, '#FFFFFF', '#F1F5F9', '#CBD5E1');
  } else if (w.includes('circle')) {
    draw3DSphere(ctx, 0, 0, s * 0.4, '#93C5FD', '#3B82F6', '#1D4ED8');
  } else if (w.includes('square') || w.includes('cube')) {
    draw3DPrismBlock(ctx, 0, 4, s * 0.62, '#A78BFA', '#7C3AED', '#5B21B6', '', Math.sin(time * 1.5) * 0.08, 1);
  } else if (w.includes('triangle') || w.includes('pyramid')) {
    ctx.fillStyle = '#0D9488';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.42);
    ctx.lineTo(s * 0.44, s * 0.34);
    ctx.lineTo(s * 0.08, s * 0.4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2DD4BF';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.42);
    ctx.lineTo(s * 0.08, s * 0.4);
    ctx.lineTo(-s * 0.42, s * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  } else if (w.includes('heart')) {
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.moveTo(0, s * 0.38);
    ctx.bezierCurveTo(-s * 0.56, s * 0.05, -s * 0.42, -s * 0.44, 0, -s * 0.12);
    ctx.bezierCurveTo(s * 0.42, -s * 0.44, s * 0.56, s * 0.05, 0, s * 0.38);
    ctx.fill();
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
  } else if (w.includes('whale') || w.includes('fish') || w.includes('dolphin')) {
    const bodyGrad = ctx.createRadialGradient(-s * 0.1, -s * 0.1, 6, 0, 0, s * 0.48);
    bodyGrad.addColorStop(0, '#7DD3FC');
    bodyGrad.addColorStop(1, '#0284C7');
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(-s * 0.04, 0, s * 0.38, s * 0.25, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(s * 0.3, 0);
    ctx.lineTo(s * 0.52, -s * 0.18 + Math.sin(time * 5) * 4);
    ctx.lineTo(s * 0.52, s * 0.18 + Math.sin(time * 5) * 4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(-s * 0.2, -s * 0.05, s * 0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.arc(-s * 0.21, -s * 0.05, s * 0.03, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.includes('cat') || w.includes('kitten')) {
    // Curved wagging tail
    ctx.strokeStyle = '#EA580C';
    ctx.lineWidth = s * 0.09;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s * 0.24, s * 0.16);
    ctx.quadraticCurveTo(s * 0.5, s * 0.04 + Math.sin(time * 4) * 8, s * 0.42, -s * 0.2);
    ctx.stroke();

    // Pointed triangular cat ears with pink inner triangles
    [-1, 1].forEach(dir => {
      ctx.fillStyle = '#FB923C';
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.1, -s * 0.22);
      ctx.lineTo(dir * s * 0.34, -s * 0.46);
      ctx.lineTo(dir * s * 0.32, -s * 0.08);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#F9A8D4';
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.15, -s * 0.22);
      ctx.lineTo(dir * s * 0.3, -s * 0.39);
      ctx.lineTo(dir * s * 0.29, -s * 0.14);
      ctx.closePath();
      ctx.fill();
    });

    // Fuzzy round cat head
    draw3DSphere(ctx, 0, 0, s * 0.33, '#FED7AA', '#FB923C', '#C2410C');
    // Green/amber cat eyes
    [-s * 0.12, s * 0.12].forEach(ex => {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, -s * 0.06, s * 0.048, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, -s * 0.075, s * 0.018, 0, Math.PI * 2);
      ctx.fill();
    });
    // Pink triangle nose & whiskers
    ctx.fillStyle = '#EC4899';
    ctx.beginPath();
    ctx.moveTo(-s * 0.045, s * 0.02);
    ctx.lineTo(s * 0.045, s * 0.02);
    ctx.lineTo(0, s * 0.08);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 2.5;
    [-1, 1].forEach(dir => {
      ctx.beginPath();
      ctx.moveTo(dir * s * 0.14, s * 0.03);
      ctx.lineTo(dir * s * 0.42, -s * 0.01);
      ctx.moveTo(dir * s * 0.14, s * 0.07);
      ctx.lineTo(dir * s * 0.42, s * 0.09);
      ctx.stroke();
    });
  } else if (w.includes('hero') || w.includes('cape') || w.includes('shield')) {
    // Flowing red hero cape behind golden crest
    const capeWave = Math.sin(time * 5) * (s * 0.04);
    ctx.fillStyle = '#EF4444';
    ctx.beginPath();
    ctx.moveTo(-s * 0.18, -s * 0.25);
    ctx.quadraticCurveTo(-s * 0.56, s * 0.05, -s * 0.48, s * 0.36 + capeWave);
    ctx.lineTo(s * 0.48, s * 0.36 - capeWave);
    ctx.quadraticCurveTo(s * 0.56, s * 0.05, s * 0.18, -s * 0.25);
    ctx.closePath();
    ctx.fill();

    // 3D Hero Shield Emblem
    const shieldGrad = ctx.createLinearGradient(0, -s * 0.38, 0, s * 0.38);
    shieldGrad.addColorStop(0, '#38BDF8');
    shieldGrad.addColorStop(0.6, '#2563EB');
    shieldGrad.addColorStop(1, '#1E3A8A');
    ctx.fillStyle = shieldGrad;
    ctx.beginPath();
    ctx.moveTo(-s * 0.32, -s * 0.32);
    ctx.lineTo(s * 0.32, -s * 0.32);
    ctx.lineTo(s * 0.3, s * 0.08);
    ctx.quadraticCurveTo(0, s * 0.42, 0, s * 0.42);
    ctx.quadraticCurveTo(0, s * 0.42, -s * 0.3, s * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#FACC15';
    ctx.stroke();

    drawStar(ctx, 0, 0, 5, s * 0.18, s * 0.08, '#FDE047', 0);
  } else if (w.includes('friend') || w.includes('buddy') || w.includes('share') || w.includes('help')) {
    // Two happy smiling friends side by side + glowing kindness heart between them
    [-s * 0.23, s * 0.23].forEach((fx, idx) => {
      const bob = Math.sin(time * 4 + idx * 1.4) * (s * 0.025);
      // Shirts
      ctx.fillStyle = idx === 0 ? '#14B8A6' : '#F97316';
      ctx.beginPath();
      ctx.roundRect(fx - s * 0.15, s * 0.12 + bob, s * 0.3, s * 0.28, [16, 16, 8, 8]);
      ctx.fill();
      // Heads
      draw3DSphere(ctx, fx, -s * 0.05 + bob, s * 0.17, '#FDE68A', '#FBBF24', '#D97706');
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(fx - s * 0.05, -s * 0.08 + bob, s * 0.025, 0, Math.PI * 2);
      ctx.arc(fx + s * 0.05, -s * 0.08 + bob, s * 0.025, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#9A3412';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(fx, -s * 0.03 + bob, s * 0.06, 0.2, Math.PI - 0.2);
      ctx.stroke();
    });
    // Floating pink heart above their high-five
    const hy = -s * 0.31 + Math.sin(time * 5) * 4;
    ctx.fillStyle = '#F43F5E';
    ctx.beginPath();
    ctx.moveTo(0, hy + s * 0.12);
    ctx.bezierCurveTo(-s * 0.18, hy + s * 0.01, -s * 0.13, hy - s * 0.14, 0, hy - s * 0.04);
    ctx.bezierCurveTo(s * 0.13, hy - s * 0.14, s * 0.18, hy + s * 0.01, 0, hy + s * 0.12);
    ctx.fill();
  } else if (w.includes('trophy') || w.includes('medal') || w.includes('award')) {
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(-s * 0.24, -s * 0.08, s * 0.12, Math.PI * 0.5, Math.PI * 1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(s * 0.24, -s * 0.08, s * 0.12, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-s * 0.24, -s * 0.28);
    ctx.lineTo(s * 0.24, -s * 0.28);
    ctx.quadraticCurveTo(s * 0.22, s * 0.14, 0, s * 0.16);
    ctx.quadraticCurveTo(-s * 0.22, s * 0.14, -s * 0.24, -s * 0.28);
    ctx.fill();
    ctx.fillStyle = '#B45309';
    ctx.fillRect(-s * 0.05, s * 0.15, s * 0.1, s * 0.16);
    ctx.beginPath();
    ctx.roundRect(-s * 0.2, s * 0.28, s * 0.4, s * 0.1, 4);
    ctx.fill();
    drawStar(ctx, 0, -s * 0.08, 5, s * 0.11, s * 0.05, '#FFFFFF', 0);
  } else if (w.includes('smile') || w.includes('happy')) {
    draw3DSphere(ctx, 0, 0, s * 0.38, '#FEF9C3', '#FACC15', '#D97706');
    [-s * 0.12, s * 0.12].forEach(ex => {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, -s * 0.08, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.strokeStyle = '#9A3412';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, s * 0.02, s * 0.18, 0.2, Math.PI - 0.2);
    ctx.stroke();
  } else if (w.includes('lion') || w.includes('dog') || w.includes('frog') || w.includes('duck')) {
    const isFrog = w.includes('frog');
    const isDuck = w.includes('duck');
    const baseHi = isFrog ? '#86EFAC' : isDuck ? '#FEF08A' : '#FCD34D';
    const baseMid = isFrog ? '#22C55E' : isDuck ? '#FACC15' : '#F59E0B';
    const baseSh = isFrog ? '#15803D' : isDuck ? '#CA8A04' : '#B45309';

    if (w.includes('lion')) {
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2;
        draw3DSphere(ctx, Math.cos(ang) * s * 0.33, Math.sin(ang) * s * 0.33, s * 0.15, '#FB923C', '#EA580C', '#9A3412');
      }
    } else if (!isFrog && !isDuck) {
      draw3DSphere(ctx, -s * 0.24, -s * 0.28, s * 0.12, baseHi, baseMid, baseSh);
      draw3DSphere(ctx, s * 0.24, -s * 0.28, s * 0.12, baseHi, baseMid, baseSh);
    }
    draw3DSphere(ctx, 0, 0, s * 0.33, baseHi, baseMid, baseSh);
    [-s * 0.12, s * 0.12].forEach(ex => {
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(ex, -s * 0.05, s * 0.045, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ex - 2, -s * 0.065, s * 0.018, 0, Math.PI * 2);
      ctx.fill();
    });
    if (isDuck) {
      ctx.fillStyle = '#EA580C';
      ctx.beginPath();
      ctx.ellipse(0, s * 0.08, s * 0.14, s * 0.065, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = '#7C2D12';
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, s * 0.05, s * 0.11, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  } else if (w.includes('red') || w.includes('blue') || w.includes('yellow') || w.includes('green') || w.includes('orange') || w.includes('purple')) {
    const palette: Record<string, [string, string, string]> = {
      red: ['#FCA5A5', '#EF4444', '#991B1B'],
      blue: ['#93C5FD', '#3B82F6', '#1E40AF'],
      yellow: ['#FEF08A', '#FACC15', '#A16207'],
      green: ['#86EFAC', '#22C55E', '#15803D'],
      orange: ['#FDBA74', '#F97316', '#9A3412'],
      purple: ['#DDD6FE', '#8B5CF6', '#5B21B6']
    };
    const key = Object.keys(palette).find(k => w.includes(k)) || 'red';
    const [hi, mid, sh] = palette[key];
    draw3DSphere(ctx, 0, 0, s * 0.4, hi, mid, sh);
  } else if (w.includes('sun')) {
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2 + time * 0.5;
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * s * 0.34, Math.sin(ang) * s * 0.34);
      ctx.lineTo(Math.cos(ang) * s * 0.52, Math.sin(ang) * s * 0.52);
      ctx.stroke();
    }
    draw3DSphere(ctx, 0, 0, s * 0.3, '#FEF9C3', '#FACC15', '#D97706');
  } else if (w.includes('moon')) {
    draw3DSphere(ctx, 0, 0, s * 0.36, '#FEF9C3', '#FDE047', '#CA8A04');
    ctx.fillStyle = '#312E81';
    ctx.beginPath();
    ctx.arc(s * 0.16, -s * 0.08, s * 0.28, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.includes('apple')) {
    draw3DSphere(ctx, -s * 0.11, s * 0.04, s * 0.27, '#FCA5A5', '#EF4444', '#991B1B');
    draw3DSphere(ctx, s * 0.11, s * 0.04, s * 0.27, '#FCA5A5', '#EF4444', '#991B1B');
    ctx.strokeStyle = '#78350F';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.18);
    ctx.quadraticCurveTo(s * 0.04, -s * 0.38, s * 0.1, -s * 0.42);
    ctx.stroke();
    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.ellipse(s * 0.15, -s * 0.32, s * 0.14, s * 0.07, -0.4, 0, Math.PI * 2);
    ctx.fill();
  } else if (w.includes('flower')) {
    ctx.strokeStyle = '#16A34A';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, s * 0.42);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + time * 0.4;
      draw3DSphere(ctx, Math.cos(a) * s * 0.2, -s * 0.08 + Math.sin(a) * s * 0.2, s * 0.14, '#FBCFE8', '#EC4899', '#BE185D');
    }
    draw3DSphere(ctx, 0, -s * 0.08, s * 0.13, '#FEF9C3', '#FACC15', '#CA8A04');
  } else if (w.includes('tree')) {
    ctx.fillStyle = '#92400E';
    ctx.beginPath();
    ctx.roundRect(-s * 0.09, s * 0.04, s * 0.18, s * 0.42, 4);
    ctx.fill();
    draw3DSphere(ctx, 0, -s * 0.16, s * 0.3, '#86EFAC', '#22C55E', '#15803D');
    draw3DSphere(ctx, -s * 0.2, s * 0.03, s * 0.22, '#86EFAC', '#16A34A', '#14532D');
    draw3DSphere(ctx, s * 0.2, s * 0.03, s * 0.22, '#86EFAC', '#16A34A', '#14532D');
    draw3DSphere(ctx, -s * 0.12, -s * 0.1, s * 0.055, '#FCA5A5', '#EF4444', '#991B1B');
    draw3DSphere(ctx, s * 0.14, -s * 0.04, s * 0.055, '#FCA5A5', '#EF4444', '#991B1B');
  } else if (w.includes('book')) {
    ctx.fillStyle = '#0D9488';
    ctx.beginPath();
    ctx.roundRect(-s * 0.44, -s * 0.24, s * 0.88, s * 0.56, 10);
    ctx.fill();
    ctx.fillStyle = '#FEF9C3';
    ctx.beginPath();
    ctx.roundRect(-s * 0.4, -s * 0.2, s * 0.38, s * 0.48, 6);
    ctx.roundRect(s * 0.02, -s * 0.2, s * 0.38, s * 0.48, 6);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (w.includes('cloud')) {
    draw3DSphere(ctx, -s * 0.22, s * 0.04, s * 0.2, '#FFFFFF', '#F1F5F9', '#CBD5E1');
    draw3DSphere(ctx, s * 0.22, s * 0.04, s * 0.2, '#FFFFFF', '#F1F5F9', '#CBD5E1');
    draw3DSphere(ctx, 0, -s * 0.08, s * 0.26, '#FFFFFF', '#F8FAFC', '#E2E8F0');
  } else {
    draw3DSphere(ctx, 0, 0, s * 0.38, '#FEF9C3', '#FDE047', '#F59E0B', 0.32);
    drawStar(ctx, 0, 0, 5, s * 0.38, s * 0.17, '#F59E0B', Math.sin(time * 2) * 0.15);
    drawStar(ctx, 0, 0, 5, s * 0.31, s * 0.14, '#FDE047', Math.sin(time * 2) * 0.15);
  }
}

function drawWordIllustration(
  ctx: CanvasRenderingContext2D,
  propInput: string | undefined,
  cx: number,
  cy: number,
  size: number,
  time: number
) {
  const w = (propInput || '').trim().toLowerCase();
  ctx.save();
  ctx.translate(cx, cy + Math.sin(time * 3.2) * 5);
  const s = size;

  // Countable object combinations e.g. "3 car", "4 apple", "2 ship"
  const countNounMatch = w.match(/^(10|[1-9])\s+([a-z]+)$/);
  if (countNounMatch) {
    const count = Number(countNounMatch[1]);
    const noun = countNounMatch[2];
    const cols = Math.min(4, count <= 3 ? count : count <= 6 ? 3 : 4);
    const rows = Math.ceil(count / cols);
    const itemSize = count <= 2 ? s * 0.62 : count <= 4 ? s * 0.46 : s * 0.36;
    const gapX = itemSize * 1.32;
    const gapY = itemSize * 1.15;

    for (let i = 0; i < count; i++) {
      const rIdx = Math.floor(i / cols);
      const cIdx = i % cols;
      const itemsInRow = rIdx === rows - 1 && count % cols !== 0 ? count % cols : cols;
      const ox = (cIdx - (itemsInRow - 1) / 2) * gapX;
      const oy = (rIdx - (rows - 1) / 2) * gapY + Math.sin(time * 4 + i * 0.8) * 4;
      ctx.save();
      ctx.translate(ox, oy);
      drawSingleObjectProp(ctx, noun, itemSize, time + i * 0.45);
      ctx.restore();
    }
    ctx.restore();
    return;
  }

  // Numeric counting spheres (1-10)
  const numMatch = w.match(/^(10|[1-9])$/);
  if (numMatch) {
    const count = Number(numMatch[1]);
    const colors = [
      ['#FDE047', '#F59E0B', '#B45309'],
      ['#6EE7B7', '#10B981', '#047857'],
      ['#93C5FD', '#3B82F6', '#1D4ED8'],
      ['#F9A8D4', '#EC4899', '#9D174D'],
      ['#C4B5FD', '#8B5CF6', '#5B21B6']
    ];
    const cols = Math.min(5, count);
    const rows = Math.ceil(count / 5);
    const orbR = count <= 3 ? s * 0.16 : s * 0.12;
    const gap = orbR * 2.5;
    for (let i = 0; i < count; i++) {
      const rIdx = Math.floor(i / 5);
      const cIdx = i % 5;
      const itemsInRow = rIdx === rows - 1 && count % 5 !== 0 ? count % 5 : cols;
      const ox = (cIdx - (itemsInRow - 1) / 2) * gap;
      const oy = (rIdx - (rows - 1) / 2) * gap + Math.sin(time * 4 + i * 0.7) * 5;
      const [hi, mid, sh] = colors[i % colors.length];
      draw3DSphere(ctx, ox, oy, orbR, hi, mid, sh);
    }
    ctx.restore();
    return;
  }

  drawSingleObjectProp(ctx, w, s, time);
  ctx.restore();
}

function drawTopicBackdrop(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  theme: NgoziAnimationTheme,
  isIntroOrOutro: boolean
) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);

  if (theme === 'space_galaxy') {
    bg.addColorStop(0, '#0F172A');
    bg.addColorStop(0.55, '#1E1B4B');
    bg.addColorStop(1, '#312E81');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Nebula glow
    const neb = ctx.createRadialGradient(w * 0.72, h * 0.26, 20, w * 0.72, h * 0.26, w * 0.42);
    neb.addColorStop(0, 'rgba(139, 92, 246, 0.32)');
    neb.addColorStop(1, 'rgba(139, 92, 246, 0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, w, h);

    // Orbiting 3D planet
    const px = w * 0.14 + Math.sin(time * 0.6) * 18;
    const py = h * 0.22 + Math.cos(time * 0.7) * 12;
    draw3DSphere(ctx, px, py, 36, '#DDD6FE', '#8B5CF6', '#4C1D95', 0.9);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.25);
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 58, 15, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();

    // Twinkling cosmos stars
    for (let i = 0; i < 18; i++) {
      const sx = ((i * 197) % 100) * 0.01 * w;
      const sy = ((i * 131 + 17) % 92) * 0.01 * h;
      const pulse = 0.4 + 0.6 * Math.abs(Math.sin(time * 2.2 + i));
      drawStar(ctx, sx, sy, 4, 7 * pulse + 3, 2.5 * pulse + 1, i % 3 === 0 ? '#FDE047' : '#BAE6FD', time * 0.5 + i, 0.85);
    }
    return;
  }

  if (theme === 'ocean_adventure') {
    bg.addColorStop(0, '#0284C7');
    bg.addColorStop(0.55, '#0EA5E9');
    bg.addColorStop(1, '#0F766E');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Underwater sun rays
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.15 + i * 0.22) + Math.sin(time * 0.9 + i) * 18;
      ctx.beginPath();
      ctx.moveTo(rx - 30, 0);
      ctx.lineTo(rx + 45, 0);
      ctx.lineTo(rx + 150, h);
      ctx.lineTo(rx - 10, h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // Rising 3D iridescent bubbles
    for (let i = 0; i < 10; i++) {
      const bx = w * (0.08 + ((i * 0.11) % 0.85)) + Math.sin(time * 1.5 + i) * 14;
      const by = h - ((time * (45 + (i % 3) * 18) + i * 95) % (h + 80));
      const br = 12 + (i % 3) * 8;
      draw3DSphere(ctx, bx, by, br, 'rgba(255,255,255,0.85)', 'rgba(186,230,253,0.45)', 'rgba(14,165,233,0.55)', 0.78);
    }
    return;
  }

  if (theme === 'rainbow_colors') {
    bg.addColorStop(0, '#E0F2FE');
    bg.addColorStop(0.55, '#FDF2F8');
    bg.addColorStop(1, '#FEF3C7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Sweeping glowing 3D rainbow arc behind stage
    const rainbowBands = ['#EF4444', '#F97316', '#FACC15', '#22C55E', '#3B82F6', '#8B5CF6'];
    ctx.save();
    ctx.globalAlpha = 0.28;
    rainbowBands.forEach((col, i) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 22;
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.98, Math.min(w, h) * 0.86 - i * 24, Math.PI, 0);
      ctx.stroke();
    });
    ctx.restore();

    // Floating 3D color spheres
    const orbs: Array<[number, number, string, string, string]> = [
      [0.1, 0.22, '#FCA5A5', '#EF4444', '#B91C1C'],
      [0.89, 0.2, '#93C5FD', '#3B82F6', '#1D4ED8'],
      [0.12, 0.78, '#86EFAC', '#22C55E', '#15803D'],
      [0.88, 0.76, '#DDD6FE', '#8B5CF6', '#5B21B6']
    ];
    orbs.forEach(([px, py, hi, mid, sh], i) => {
      draw3DSphere(ctx, w * px, h * py + Math.sin(time * 2 + i) * 10, 24, hi, mid, sh, 0.88);
    });
    return;
  }

  if (theme === 'shapes_world') {
    bg.addColorStop(0, '#EEF2FF');
    bg.addColorStop(0.55, '#F5F3FF');
    bg.addColorStop(1, '#ECFEFF');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    draw3DPrismBlock(ctx, w * 0.1, h * 0.24 + Math.sin(time * 1.8) * 10, 44, '#C4B5FD', '#8B5CF6', '#5B21B6', '', Math.sin(time) * 0.12, 0.75);
    draw3DSphere(ctx, w * 0.9, h * 0.25 + Math.cos(time * 1.6) * 10, 26, '#F9A8D4', '#EC4899', '#9D174D', 0.82);
    draw3DPrismBlock(ctx, w * 0.88, h * 0.78 + Math.sin(time * 2.1) * 8, 38, '#6EE7B7', '#10B981', '#047857', '', -Math.cos(time) * 0.1, 0.72);
    drawStar(ctx, w * 0.12, h * 0.78, 5, 24, 10, '#F59E0B', time * 0.8, 0.72);
    return;
  }

  if (theme === 'counting_garden') {
    bg.addColorStop(0, '#DCFCE7');
    bg.addColorStop(0.55, '#ECFDF5');
    bg.addColorStop(1, '#FEF9C3');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 3D Meadow hills
    ctx.fillStyle = '#86EFAC';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.84);
    ctx.quadraticCurveTo(w * 0.3, h * 0.7, w * 0.62, h * 0.83);
    ctx.quadraticCurveTo(w * 0.85, h * 0.92, w, h * 0.78);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    draw3DPrismBlock(ctx, w * 0.1, h * 0.22 + Math.sin(time * 2) * 8, 42, '#FDE047', '#F59E0B', '#B45309', '1', -0.08, 0.8);
    draw3DPrismBlock(ctx, w * 0.9, h * 0.24 + Math.cos(time * 1.9) * 8, 42, '#6EE7B7', '#10B981', '#047857', '2', 0.08, 0.8);
    draw3DPrismBlock(ctx, w * 0.12, h * 0.78 + Math.sin(time * 1.7) * 7, 38, '#93C5FD', '#3B82F6', '#1D4ED8', '3', 0.05, 0.78);
    return;
  }

  if (theme === 'animal_safari') {
    bg.addColorStop(0, '#FEF3C7');
    bg.addColorStop(0.58, '#FDE68A');
    bg.addColorStop(1, '#FDBA74');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    draw3DSphere(ctx, w * 0.86, h * 0.18, 44, '#FEF9C3', '#FACC15', '#EA580C', 0.75);
    ctx.fillStyle = '#D97706';
    ctx.beginPath();
    ctx.moveTo(0, h * 0.85);
    ctx.quadraticCurveTo(w * 0.35, h * 0.74, w * 0.72, h * 0.85);
    ctx.quadraticCurveTo(w * 0.88, h * 0.9, w, h * 0.82);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    drawStar(ctx, w * 0.1, h * 0.2, 4, 16, 7, '#EA580C', time * 0.7, 0.7);
    drawStar(ctx, w * 0.14, h * 0.76, 4, 14, 6, '#F59E0B', -time * 0.8, 0.7);
    return;
  }

  // Default: 3D Phonics Classroom
  if (isIntroOrOutro) {
    bg.addColorStop(0, '#FFFBEB');
    bg.addColorStop(0.55, '#FEF3C7');
    bg.addColorStop(1, '#FDE68A');
  } else {
    bg.addColorStop(0, '#ECFEFF');
    bg.addColorStop(0.65, '#FFFBEB');
    bg.addColorStop(1, '#FEF3C7');
  }
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Soft 3D pastel hills at bottom
  ctx.fillStyle = '#D1FAE5';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.85);
  ctx.quadraticCurveTo(w * 0.28, h * 0.72, w * 0.56, h * 0.84);
  ctx.quadraticCurveTo(w * 0.82, h * 0.94, w, h * 0.8);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#A7F3D0';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.91);
  ctx.quadraticCurveTo(w * 0.4, h * 0.83, w * 0.75, h * 0.92);
  ctx.quadraticCurveTo(w * 0.9, h * 0.96, w, h * 0.89);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // Floating clouds
  ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
  const cloudX1 = ((time * 18) % (w + 260)) - 130;
  const cloudX2 = ((time * 12 + w * 0.55) % (w + 260)) - 130;
  [
    { x: cloudX1, y: h * 0.13, scale: 1 },
    { x: cloudX2, y: h * 0.22, scale: 0.78 }
  ].forEach(c => {
    ctx.beginPath();
    ctx.arc(c.x, c.y, 28 * c.scale, 0, Math.PI * 2);
    ctx.arc(c.x + 28 * c.scale, c.y - 10 * c.scale, 34 * c.scale, 0, Math.PI * 2);
    ctx.arc(c.x + 60 * c.scale, c.y, 26 * c.scale, 0, Math.PI * 2);
    ctx.fill();
  });

  // Floating 3D alphabet toy blocks in corners
  draw3DPrismBlock(ctx, w * 0.08, h * 0.24 + Math.sin(time * 2.1) * 7, 36, '#5EEAD4', '#0D9488', '#115E59', 'A', -0.09, 0.72);
  draw3DPrismBlock(ctx, w * 0.92, h * 0.76 + Math.cos(time * 1.9) * 7, 36, '#FDBA74', '#EA580C', '#9A3412', 'B', 0.08, 0.72);

  // Animated twinkling sparkles
  const starPositions = [
    [0.09, 0.18],
    [0.24, 0.11],
    [0.77, 0.14],
    [0.91, 0.24],
    [0.14, 0.74],
    [0.88, 0.72]
  ];
  starPositions.forEach(([px, py], i) => {
    const pulse = 0.55 + 0.45 * Math.sin(time * 3 + i * 1.4);
    drawStar(
      ctx,
      w * px,
      h * py,
      4,
      14 * pulse + 4,
      6 * pulse + 2,
      i % 2 === 0 ? '#FBBF24' : '#38BDF8',
      time * 0.6 + i,
      0.78
    );
  });
}

function getMotionOffsets(
  preset: NgoziMotionPreset,
  segElapsed: number,
  timeSec: number
): { scaleX: number; scaleY: number; shiftX: number; shiftY: number; rot: number } {
  const enterT = Math.min(1, segElapsed / 0.65);

  switch (preset) {
    case '3d_flip_pop': {
      const flip = easeOutBack(enterT);
      return {
        scaleX: 0.25 + 0.75 * Math.abs(Math.cos((1 - enterT) * Math.PI * 0.6)) * Math.min(1.08, flip),
        scaleY: 0.82 + 0.18 * flip,
        shiftX: 0,
        shiftY: Math.sin(timeSec * 3.4) * 4,
        rot: 0
      };
    }
    case 'orbit_float': {
      const pop = easeOutCubic(enterT);
      return {
        scaleX: 0.88 + 0.12 * pop,
        scaleY: 0.88 + 0.12 * pop,
        shiftX: Math.cos(timeSec * 1.9) * 10,
        shiftY: Math.sin(timeSec * 2.5) * 9,
        rot: Math.sin(timeSec * 1.4) * 0.025
      };
    }
    case 'elastic_drop': {
      const drop = easeOutElastic(Math.min(1, segElapsed / 0.95));
      return {
        scaleX: 1,
        scaleY: 1,
        shiftX: 0,
        shiftY: (1 - drop) * -90 + Math.sin(timeSec * 3.8) * 3,
        rot: 0
      };
    }
    case 'rainbow_arc': {
      const arcT = easeOutCubic(enterT);
      const angle = (1 - arcT) * Math.PI * 0.55;
      return {
        scaleX: 0.75 + 0.25 * arcT,
        scaleY: 0.75 + 0.25 * arcT,
        shiftX: -Math.sin(angle) * 65,
        shiftY: -Math.sin(arcT * Math.PI) * 32 + Math.sin(timeSec * 2.8) * 4,
        rot: (1 - arcT) * -0.08
      };
    }
    case 'confetti_burst': {
      const pop = easeOutBack(enterT);
      return {
        scaleX: 0.82 + 0.18 * pop,
        scaleY: 0.82 + 0.18 * pop,
        shiftX: 0,
        shiftY: Math.sin(timeSec * 5) * 4,
        rot: 0
      };
    }
    case 'spotlight_zoom': {
      const z = easeOutCubic(enterT);
      return {
        scaleX: 0.86 + 0.16 * z,
        scaleY: 0.86 + 0.16 * z,
        shiftX: 0,
        shiftY: 0,
        rot: 0
      };
    }
    case 'wave_sway': {
      return {
        scaleX: 0.94 + 0.06 * easeOutCubic(enterT),
        scaleY: 0.94 + 0.06 * easeOutCubic(enterT),
        shiftX: Math.sin(timeSec * 2.1) * 10,
        shiftY: Math.cos(timeSec * 2.6) * 8,
        rot: Math.sin(timeSec * 1.9) * 0.03
      };
    }
    default:
      return { scaleX: 1, scaleY: 1, shiftX: 0, shiftY: 0, rot: 0 };
  }
}

function drawSubtitles(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  text: string,
  progress: number,
  isPauseState: boolean,
  pauseRemaining: number
) {
  const displayText = isPauseState
    ? `Your turn! Say it out loud... (${Math.max(1, Math.ceil(pauseRemaining))}s)`
    : text;
  if (!displayText.trim()) return;

  const isPortrait = h > w;
  const maxBoxW = isPortrait ? w * 0.9 : w * 0.78;
  const fontSize = isPortrait ? 30 : 28;
  ctx.font = `800 ${fontSize}px "Nunito", "Fredoka", sans-serif`;

  const words = displayText.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width > maxBoxW - 56 && current) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);

  const lineH = fontSize * 1.32;
  const boxH = lines.length * lineH + 26;
  const boxY = h - boxH - (isPortrait ? 42 : 24);
  const boxX = (w - maxBoxW) / 2;

  ctx.save();
  // 3D bottom lip
  ctx.fillStyle = isPauseState ? '#115E59' : '#020617';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY + 5, maxBoxW, boxH, 20);
  ctx.fill();

  ctx.fillStyle = isPauseState ? 'rgba(13, 148, 136, 0.96)' : 'rgba(15, 23, 42, 0.92)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, maxBoxW, boxH, 20);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = isPauseState ? '#FDE047' : '#FBBF24';
  ctx.stroke();

  const totalWords = words.length;
  const activeWordIdx = isPauseState ? -1 : Math.floor(Math.min(0.999, Math.max(0, progress)) * totalWords);

  let wordCounter = 0;
  ctx.textBaseline = 'middle';
  lines.forEach((lineStr, rowIdx) => {
    const rowWords = lineStr.split(' ');
    const rowWidth = ctx.measureText(lineStr).width;
    let drawX = w / 2 - rowWidth / 2;
    const drawY = boxY + 15 + rowIdx * lineH + lineH / 2;

    rowWords.forEach((wToken, wi) => {
      const idx = wordCounter++;
      ctx.fillStyle = isPauseState
        ? '#FFFFFF'
        : idx <= activeWordIdx
        ? '#FDE047'
        : '#F8FAFC';
      const tokenWithSpace = wi < rowWords.length - 1 ? `${wToken} ` : wToken;
      ctx.fillText(tokenWithSpace, drawX, drawY);
      drawX += ctx.measureText(tokenWithSpace).width;
    });
  });
  ctx.restore();
}

export function renderTeacherNgoziFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeSec: number,
  timeline: NgoziComputedTimeline,
  options: NgoziRenderOptions
) {
  ctx.clearRect(0, 0, width, height);

  const seg: NgoziTimelineSegment | undefined =
    timeline.segments.find(s => timeSec >= s.startSec && timeSec < s.endSec) ||
    timeline.segments[timeline.segments.length - 1];

  const fallbackTheme: NgoziAnimationTheme =
    options.themeOverride ||
    timeline.segments[0]?.line.animationTheme ||
    inferAnimationThemeFromText(timeline.segments.map(s => s.line.narrationText).join(' '));

  if (!seg) {
    drawTopicBackdrop(ctx, width, height, timeSec, fallbackTheme, true);
    drawTeacherPhotoFrame(ctx, options.teacherPhoto, width / 2, height * 0.45, 92, timeSec, true);
    return;
  }

  const line = seg.line;
  const activeTheme: NgoziAnimationTheme = line.animationTheme || fallbackTheme;
  const activeMotion: NgoziMotionPreset = line.motionPreset || '3d_flip_pop';
  const segElapsed = Math.max(0, timeSec - seg.startSec);
  const segDuration = Math.max(0.1, seg.endSec - seg.startSec);
  const audioProgress = seg.audioDurationSec > 0 ? Math.min(1, segElapsed / seg.audioDurationSec) : 1;
  const isInPause = seg.pauseSec > 0 && timeSec >= seg.audioEndSec && timeSec < seg.pauseEndSec;
  const isInReveal = seg.revealSec > 0 && timeSec >= seg.pauseEndSec;
  const pauseRemaining = isInPause ? seg.pauseEndSec - timeSec : 0;

  const isIntroOrOutro = line.type === 'intro' || line.type === 'outro';
  const isPortrait = height > width;

  // 1. Dynamic Topic-Based 3D Backdrop
  drawTopicBackdrop(ctx, width, height, timeSec, activeTheme, isIntroOrOutro);

  // 2. Smooth Camera + Per-Scene 3D Motion Transform
  ctx.save();
  const enterEase = easeOutCubic(Math.min(1, segElapsed / 0.55));
  let camScale = 1;
  let camShiftX = 0;
  let camShiftY = 0;

  if (line.cameraMove === 'zoom-in') {
    camScale = 1 + 0.035 * easeInOutSine(segElapsed / segDuration);
  } else if (line.cameraMove === 'pan-right') {
    camShiftX = -12 + 24 * easeInOutSine(segElapsed / segDuration);
  } else if (line.cameraMove === 'pan-left') {
    camShiftX = 12 - 24 * easeInOutSine(segElapsed / segDuration);
  } else if (line.cameraMove === 'bounce') {
    camShiftY = Math.sin(segElapsed * 4.2) * 4;
  }

  ctx.translate(width / 2 + camShiftX, height / 2 + camShiftY);
  ctx.scale(camScale, camScale);
  ctx.translate(-width / 2, -height / 2);

  // 3. Top Brand Header Strip + Visible Structured Section Badge
  const inferredSec = inferSectionForLine(line.type, seg.index, timeline.totalLines);
  const secNumber = line.sectionNumber || inferredSec.sectionNumber;
  const secTitle = (line.sectionTitle || '').trim() || inferredSec.sectionTitle;
  const sectionLabel = `Section ${secNumber}: ${secTitle}`;

  if (!isIntroOrOutro) {
    ctx.save();
    ctx.fillStyle = activeTheme === 'space_galaxy' ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.92)';
    ctx.beginPath();
    ctx.roundRect(24, 18, isPortrait ? width - 205 : 360, 40, 20);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#F59E0B';
    ctx.stroke();

    ctx.fillStyle = activeTheme === 'space_galaxy' ? '#FDE047' : '#0F766E';
    ctx.font = `900 17px "Fredoka", "Nunito", sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(NGOZI_BRAND_NAME, 42, 39);

    // Structured Teaching Section Pill (clearly visible on stage!)
    const secPillX = isPortrait ? 24 : 398;
    const secPillY = isPortrait ? 66 : 18;
    const secPillMaxW = isPortrait ? width - 210 : width - 610;
    ctx.font = `800 15px "Nunito", sans-serif`;
    const measuredSecW = Math.min(secPillMaxW, ctx.measureText(sectionLabel).width + 36);
    ctx.fillStyle = '#0F766E';
    ctx.beginPath();
    ctx.roundRect(secPillX, secPillY + 3, measuredSecW, 38, 19);
    ctx.fill();

    ctx.fillStyle = '#14B8A6';
    ctx.beginPath();
    ctx.roundRect(secPillX, secPillY, measuredSecW, 38, 19);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(sectionLabel, secPillX + 18, secPillY + 20, measuredSecW - 30);
    ctx.restore();
  } else {
    // Intro / Outro Top Section Banner
    ctx.save();
    ctx.font = `800 15px "Nunito", sans-serif`;
    const pillW = Math.min(width - 80, ctx.measureText(sectionLabel).width + 44);
    const pillX = (width - pillW) / 2;
    ctx.fillStyle = '#0F766E';
    ctx.beginPath();
    ctx.roundRect(pillX, 20, pillW, 38, 19);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(sectionLabel, width / 2, 40);
    ctx.restore();
  }

  // 4. Scene Rendering
  if (isIntroOrOutro) {
    const bounce = easeOutBack(Math.min(1, segElapsed / 0.65));
    const photoRadius = isPortrait ? 115 : 108;
    const photoY = isPortrait ? height * 0.33 : height * 0.36;

    drawTeacherPhotoFrame(ctx, options.teacherPhoto, width / 2, photoY, photoRadius * (0.9 + 0.1 * bounce), timeSec, true);

    // 3D Brand Title Card
    ctx.save();
    ctx.translate(width / 2, isPortrait ? height * 0.56 : height * 0.61);
    ctx.scale(0.85 + 0.15 * bounce, 0.85 + 0.15 * bounce);

    ctx.font = `900 ${isPortrait ? 44 : 50}px "Fredoka", "Nunito", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    draw3DExtrudedText(
      ctx,
      NGOZI_BRAND_NAME,
      0,
      0,
      activeTheme === 'space_galaxy' ? '#FDE047' : '#0F766E',
      activeTheme === 'space_galaxy' ? '#B45309' : '#134E4A',
      5,
      '#FFFFFF'
    );

    // 3D Tagline banner
    const tagW = isPortrait ? width * 0.84 : 560;
    ctx.fillStyle = '#9A3412';
    ctx.beginPath();
    ctx.roundRect(-tagW / 2, 43, tagW, 48, 24);
    ctx.fill();

    ctx.fillStyle = '#EA580C';
    ctx.beginPath();
    ctx.roundRect(-tagW / 2, 38, tagW, 48, 24);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${isPortrait ? 22 : 24}px "Nunito", sans-serif`;
    ctx.fillText(NGOZI_BRAND_TAGLINE, 0, 63);
    ctx.restore();
  } else {
    // LESSON / PHONICS / QUESTION 3D STAGE
    drawTeacherPhotoFrame(
      ctx,
      options.teacherPhoto,
      width - (isPortrait ? 92 : 102),
      isPortrait ? 100 : 94,
      isPortrait ? 58 : 64,
      timeSec,
      false
    );

    const cardW = isPortrait ? width * 0.88 : width * 0.82;
    const cardH = isPortrait ? height * 0.5 : height * 0.56;
    const cardX = (width - cardW) / 2;
    const cardY = isPortrait ? height * 0.21 : height * 0.17;

    // 3D Storybook Stage Card
    draw3DRoundedCard(
      ctx,
      cardX,
      cardY,
      cardW,
      cardH,
      34,
      isInPause ? '#0D9488' : activeTheme === 'space_galaxy' ? '#818CF8' : '#F59E0B',
      isInPause ? '#115E59' : activeTheme === 'space_galaxy' ? '#4338CA' : '#D97706',
      '#FFFFFF',
      '#FFFBEB'
    );

    // Optional Spotlight beam behind stage content
    if (activeMotion === 'spotlight_zoom' || activeMotion === 'confetti_burst') {
      ctx.save();
      const spot = ctx.createRadialGradient(
        width / 2,
        cardY + cardH * 0.5,
        20,
        width / 2,
        cardY + cardH * 0.5,
        cardW * 0.48
      );
      spot.addColorStop(0, 'rgba(250, 204, 21, 0.25)');
      spot.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = spot;
      ctx.beginPath();
      ctx.roundRect(cardX + 12, cardY + 12, cardW - 24, cardH - 24, 24);
      ctx.fill();
      ctx.restore();
    }

    // Confetti particles for confetti_burst
    if (activeMotion === 'confetti_burst') {
      const confColors = ['#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#EC4899'];
      for (let i = 0; i < 12; i++) {
        const angle = (i / 12) * Math.PI * 2 + timeSec * 0.6;
        const dist = Math.min(cardW * 0.42, 70 + ((segElapsed * 90 + i * 25) % (cardW * 0.42)));
        const cx = width / 2 + Math.cos(angle) * dist;
        const cy = cardY + cardH * 0.48 + Math.sin(angle) * (dist * 0.52);
        drawStar(ctx, cx, cy, 4, 10, 4, confColors[i % confColors.length], timeSec * 2 + i, 0.72);
      }
    }

    const motion = getMotionOffsets(activeMotion, segElapsed, timeSec);
    const upper = (line.targetLetter || '').trim().toUpperCase().slice(0, 1);
    const lower = upper ? upper.toLowerCase() : '';
    const hasLetter = Boolean(upper);
    const badgeText = !hasLetter && line.displayBadge ? line.displayBadge.trim() : '';
    const hasLeftBadge = hasLetter || Boolean(badgeText);
    const resolvedProp = resolveSceneProp(line);
    const propWord = (line.exampleWord || resolvedProp || badgeText || '').trim();
    const hasWord = Boolean(line.exampleWord) || Boolean(resolvedProp);

    if (hasLeftBadge) {
      const medX = hasWord && !isPortrait ? cardX + cardW * 0.28 : width / 2;
      const medY = hasWord && isPortrait ? cardY + cardH * 0.3 : cardY + cardH * 0.45;
      const pulse = 1 + 0.035 * Math.sin(timeSec * 5.2);

      ctx.save();
      ctx.translate(medX + motion.shiftX, medY + motion.shiftY);
      ctx.rotate(motion.rot);
      ctx.scale(motion.scaleX * pulse, motion.scaleY * pulse);

      const medR = isPortrait ? 106 : 116;

      // 3D Medallion shadow & bevel rim
      ctx.fillStyle = '#C2410C';
      ctx.beginPath();
      ctx.arc(0, 8, medR + 2, 0, Math.PI * 2);
      ctx.fill();

      const medGrad = ctx.createRadialGradient(-medR * 0.3, -medR * 0.3, 12, 0, 0, medR);
      medGrad.addColorStop(0, '#FEF9C3');
      medGrad.addColorStop(0.55, '#FDE047');
      medGrad.addColorStop(1, '#FB923C');
      ctx.fillStyle = medGrad;
      ctx.beginPath();
      ctx.arc(0, 0, medR, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#EA580C';
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (hasLetter) {
        ctx.font = `900 ${isPortrait ? 112 : 120}px "Fredoka", "Nunito", sans-serif`;
        draw3DExtrudedText(ctx, `${upper} ${lower}`, 0, -4, '#9A3412', '#FDBA74', 4);
      } else {
        const fontPx = badgeText.length <= 2 ? (isPortrait ? 112 : 120) : badgeText.length <= 5 ? 62 : 42;
        ctx.font = `900 ${fontPx}px "Fredoka", "Nunito", sans-serif`;
        draw3DExtrudedText(ctx, badgeText, 0, -2, '#0F766E', '#99F6E4', 4);
      }

      // Phonics badge e.g. /h/
      if (line.phonicsSound) {
        const badgeY = medR - 6;
        ctx.fillStyle = '#115E59';
        ctx.beginPath();
        ctx.roundRect(-64, badgeY - 18, 128, 44, 22);
        ctx.fill();

        ctx.fillStyle = '#0F766E';
        ctx.beginPath();
        ctx.roundRect(-64, badgeY - 22, 128, 44, 22);
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#FFFFFF';
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = `900 26px "Nunito", sans-serif`;
        ctx.fillText(line.phonicsSound, 0, badgeY + 1);
      }
      ctx.restore();
    }

    // Topic Illustration & Word / Label with First Letter Highlighted as Said!
    if (hasWord && propWord) {
      const displayWord = (line.exampleWord || propWord).trim();
      const wordX = hasLeftBadge && !isPortrait ? cardX + cardW * 0.69 : width / 2;
      const wordY = hasLeftBadge && isPortrait ? cardY + cardH * 0.72 : cardY + cardH * 0.44;

      ctx.save();
      ctx.translate(motion.shiftX * 0.5, motion.shiftY * 0.5);
      drawWordIllustration(
        ctx,
        resolvedProp,
        wordX,
        wordY - (isPortrait ? 65 : 74),
        isPortrait ? 122 : 142,
        timeSec
      );

      // Show highlighted word text when exampleWord is present (or clean single-word prop <= 14 chars without underscores)
      const cleanRawProp = displayWord.replace(/_/g, ' ').trim();
      const shouldDrawLabel =
        Boolean(line.exampleWord) ||
        (!badgeText && !displayWord.includes('_') && cleanRawProp.split(/\s+/).length <= 2 && cleanRawProp.length <= 14);

      if (shouldDrawLabel) {
        const labelToDraw = line.exampleWord
          ? line.exampleWord.trim()
          : cleanRawProp.charAt(0).toUpperCase() + cleanRawProp.slice(1);
        const isHighlightWindow =
          Boolean(line.exampleWord) &&
          Boolean(line.targetLetter) &&
          line.highlightFirstLetter !== false &&
          (audioProgress >= 0.28 || isInReveal);

        const firstChar = labelToDraw.slice(0, 1);
        const restChars = labelToDraw.slice(1);

        const maxTextW = hasLeftBadge && !isPortrait ? cardW * 0.42 : cardW * 0.84;
        let wordFontSize = isPortrait ? 68 : 76;
        ctx.font = `900 ${wordFontSize}px "Fredoka", "Nunito", sans-serif`;
        while (ctx.measureText(labelToDraw).width > maxTextW && wordFontSize > 34) {
          wordFontSize -= 4;
          ctx.font = `900 ${wordFontSize}px "Fredoka", "Nunito", sans-serif`;
        }
        const firstW = ctx.measureText(firstChar).width;
        const restW = ctx.measureText(restChars).width;
        const totalW = firstW + restW;
        const startX = wordX - totalW / 2;
        const baselineY = wordY + (isPortrait ? 44 : 56);

        if (isHighlightWindow) {
          const popScale = 1 + 0.14 * Math.sin(timeSec * 8);
          ctx.save();
          ctx.translate(startX + firstW / 2, baselineY);
          ctx.scale(popScale, popScale);
          ctx.fillStyle = '#D97706';
          ctx.beginPath();
          ctx.roundRect(-firstW * 0.68, -wordFontSize * 0.5 + 5, firstW * 1.36, wordFontSize * 1.06, 18);
          ctx.fill();

          ctx.fillStyle = '#FACC15';
          ctx.beginPath();
          ctx.roundRect(-firstW * 0.68, -wordFontSize * 0.54, firstW * 1.36, wordFontSize * 1.06, 18);
          ctx.fill();
          ctx.lineWidth = 4;
          ctx.strokeStyle = '#EA580C';
          ctx.stroke();

          ctx.fillStyle = '#9A3412';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(firstChar, 0, 2);
          ctx.restore();

          drawStar(
            ctx,
            startX - 10,
            baselineY - wordFontSize * 0.48,
            4,
            14,
            6,
            '#F59E0B',
            timeSec * 3
          );
        } else {
          ctx.fillStyle = line.targetLetter ? '#EA580C' : '#0F766E';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(firstChar, startX, baselineY + 2);
        }

        ctx.fillStyle = '#0F172A';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(restChars, startX + firstW + (isHighlightWindow ? 8 : 0), baselineY + 2);
      }
      ctx.restore();
    }

    // Question 3-Second Silent Pause Overlay & Reveal Banner
    if (isInPause) {
      const countdownNum = Math.max(1, Math.min(3, Math.ceil(pauseRemaining)));
      const ringProgress = 1 - pauseRemaining / Math.max(0.1, seg.pauseSec);
      const badgeX = width / 2;
      const badgeY = cardY + cardH - 12;

      ctx.save();
      ctx.fillStyle = '#115E59';
      ctx.beginPath();
      ctx.arc(badgeX, badgeY + 5, 45, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0F766E';
      ctx.beginPath();
      ctx.arc(badgeX, badgeY, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(badgeX, badgeY, 44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ringProgress);
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#FACC15';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 34px "Fredoka", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(countdownNum), badgeX, badgeY + 2);
      ctx.restore();
    } else if (isInReveal && line.revealTextAfterPause) {
      const revPop = easeOutBack((timeSec - seg.pauseEndSec) / 0.35);
      ctx.save();
      ctx.translate(width / 2, cardY + cardH - 10);
      ctx.scale(revPop, revPop);

      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.roundRect(-210, -23, 420, 56, 28);
      ctx.fill();

      ctx.fillStyle = '#16A34A';
      ctx.beginPath();
      ctx.roundRect(-210, -28, 420, 56, 28);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#FFFFFF';
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `900 26px "Nunito", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(line.revealTextAfterPause, 0, 1);
      ctx.restore();

      drawStar(ctx, width / 2 - 220, cardY + cardH - 10, 5, 20, 9, '#FACC15', timeSec * 4);
      drawStar(ctx, width / 2 + 220, cardY + cardH - 10, 5, 20, 9, '#FACC15', -timeSec * 4);
    } else if (!hasLeftBadge && !hasWord) {
      ctx.save();
      ctx.font = `900 ${isPortrait ? 40 : 44}px "Fredoka", "Nunito", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = enterEase;
      draw3DExtrudedText(ctx, 'Great Listening!', width / 2, cardY + cardH * 0.42, '#0F766E', '#99F6E4', 4);
      drawStar(ctx, width / 2, cardY + cardH * 0.68, 5, 42, 18, '#F59E0B', timeSec * 1.4);
      drawStar(ctx, width / 2, cardY + cardH * 0.68, 5, 34, 14, '#FACC15', timeSec * 1.4);
      ctx.restore();
    }
  }

  ctx.restore(); // end camera transform

  // 5. Accurate Synced Subtitles
  if (options.showSubtitles !== false) {
    const subText = isInReveal && line.revealTextAfterPause ? line.revealTextAfterPause : line.narrationText;
    drawSubtitles(ctx, width, height, subText, audioProgress, isInPause, pauseRemaining);
  }
}
