import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// CLOCKWORKS (42) — AI Master Chronometer Atelier
// Exact 600x800 portrait PNG, 3x3 linear-light supersampled (1800x2400 -> 600x800),
// 100% deterministic, zero external dependencies, adaptive PNG filtering + DEFLATE level 9.

const OUT_W = 600;
const OUT_H = 800;
const SS = 3;
const W = OUT_W * SS;
const H = OUT_H * SS;

type RGB = readonly [number, number, number];
type Pt = readonly [number, number];

// ---------- Color Utilities ----------

function hex(s: string): RGB {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixRGB(a: RGB, b: RGB, t: number): RGB {
  const u = t < 0 ? 0 : t > 1 ? 1 : t;
  return [
    Math.round(a[0] + (b[0] - a[0]) * u),
    Math.round(a[1] + (b[1] - a[1]) * u),
    Math.round(a[2] + (b[2] - a[2]) * u),
  ];
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// Deterministic hash in [-1, 1] for subtle architectural surface texture
function hash2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) / 2147483647.5) - 1;
}

// sRGB <-> Linear LUTs for accurate 3x3 linear-light downsampling
const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  SRGB_TO_LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
const LIN_LUT_MAX = 4096;
const LIN_TO_SRGB = new Uint8Array(LIN_LUT_MAX + 1);
for (let i = 0; i <= LIN_LUT_MAX; i++) {
  const l = i / LIN_LUT_MAX;
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  LIN_TO_SRGB[i] = Math.max(0, Math.min(255, Math.round(s * 255)));
}

// ---------- Palette ----------

const INK = hex("#1B1622");
const INK_DEEP = hex("#0C0F18");

const SKY_0 = hex("#141F42");
const SKY_1 = hex("#293464");
const SKY_2 = hex("#584E82");
const SKY_3 = hex("#B9646F");
const SKY_4 = hex("#E88F68");
const SKY_5 = hex("#F8CB92");

const LIME_HI = hex("#F5EBD6");
const LIME_LIT = hex("#EBE0C8");
const LIME_MID = hex("#D7C8AA");
const LIME_SH = hex("#B9A585");
const LIME_DK = hex("#8F7C60");

const TEAL_HI = hex("#2B7B85");
const TEAL_MID = hex("#19515B");
const TEAL_SH = hex("#0F363E");
const TEAL_DK = hex("#09242B");

const COPPER_SPEC = hex("#7AD0C3");
const COPPER_HI = hex("#4DA89E");
const COPPER_MID = hex("#2B7A75");
const COPPER_SH = hex("#184E4D");
const COPPER_DK = hex("#0E3233");

const BRASS_SPEC = hex("#FFF6C7");
const BRASS_HI = hex("#F6CC65");
const BRASS_MID = hex("#D99B30");
const BRASS_SH = hex("#A86C1B");
const BRASS_DK = hex("#6A3F0D");

const NAVY_HI = hex("#1A3A5C");
const NAVY_MID = hex("#10253A");
const NAVY_DK = hex("#081523");

const IVORY_HI = hex("#FFFDF2");
const IVORY_MID = hex("#F7ECD1");
const IVORY_SH = hex("#DFCEAB");

const VERM_HI = hex("#F5644E");
const VERM_MID = hex("#D94432");
const VERM_DK = hex("#942416");

const RUBY = hex("#E23D54");
const RUBY_HI = hex("#FF8599");

const AMB_CORE = hex("#FFF7CE");
const AMB_HI = hex("#FFD06B");
const AMB_MID = hex("#EE8E2B");
const AMB_SH = hex("#9E4215");
const AMB_DK = hex("#57210B");

const SLATE_LIT = hex("#5B6378");
const SLATE_MID = hex("#484F63");
const SLATE_SH = hex("#373C4D");
const MORTAR = hex("#242835");

const CURB_TOP = hex("#7A8196");
const CURB_FACE = hex("#404657");
const COBBLE_HI = hex("#444B5E");
const COBBLE_DK = hex("#2B303E");

const VELVET = hex("#7A1F2C");
const VELVET_DK = hex("#4C111B");
const WALNUT = hex("#59321C");
const WALNUT_DK = hex("#381D0F");
const MAHOG_HI = hex("#5C2812");
const MAHOG_DK = hex("#2A1008");
const ALCOVE_DK = hex("#200B05");
const GLASS_TINT = hex("#DDF3FF");
const IRON_MID = hex("#464A5C");
const IRON_RIM = hex("#C28C3E");
const IRON_DK = hex("#1F222C");

// ---------- Supersampled RGB Buffer ----------

const buf = new Uint8Array(W * H * 3);

function blendPx(idx: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0.001) return;
  if (a >= 0.999) {
    buf[idx] = r;
    buf[idx + 1] = g;
    buf[idx + 2] = b;
    return;
  }
  const ia = 1 - a;
  buf[idx] = (buf[idx] * ia + r * a + 0.5) | 0;
  buf[idx + 1] = (buf[idx + 1] * ia + g * a + 0.5) | 0;
  buf[idx + 2] = (buf[idx + 2] * ia + b * a + 0.5) | 0;
}

function fillRect(x0: number, y0: number, x1: number, y1: number, col: RGB, alpha = 1): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(W, Math.ceil(x1 * SS));
  const sy1 = Math.min(H, Math.ceil(y1 * SS));
  const [r, g, b] = col;
  for (let y = sy0; y < sy1; y++) {
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      blendPx(idx, r, g, b, alpha);
      idx += 3;
    }
  }
}

function fillRectGradV(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  top: RGB,
  bot: RGB,
  alpha = 1
): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(W, Math.ceil(x1 * SS));
  const sy1 = Math.min(H, Math.ceil(y1 * SS));
  const span = Math.max(1, (y1 - y0) * SS);
  for (let y = sy0; y < sy1; y++) {
    const t = clamp((y - y0 * SS) / span, 0, 1);
    const r = (top[0] + (bot[0] - top[0]) * t + 0.5) | 0;
    const g = (top[1] + (bot[1] - top[1]) * t + 0.5) | 0;
    const b = (top[2] + (bot[2] - top[2]) * t + 0.5) | 0;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      blendPx(idx, r, g, b, alpha);
      idx += 3;
    }
  }
}

function fillRectGradH(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  left: RGB,
  right: RGB,
  alpha = 1
): void {
  const sx0 = Math.max(0, Math.floor(x0 * SS));
  const sy0 = Math.max(0, Math.floor(y0 * SS));
  const sx1 = Math.min(W, Math.ceil(x1 * SS));
  const sy1 = Math.min(H, Math.ceil(y1 * SS));
  const span = Math.max(1, (x1 - x0) * SS);
  for (let y = sy0; y < sy1; y++) {
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const t = clamp((x - x0 * SS) / span, 0, 1);
      const r = (left[0] + (right[0] - left[0]) * t + 0.5) | 0;
      const g = (left[1] + (right[1] - left[1]) * t + 0.5) | 0;
      const b = (left[2] + (right[2] - left[2]) * t + 0.5) | 0;
      blendPx(idx, r, g, b, alpha);
      idx += 3;
    }
  }
}

function sdRoundRect(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number): number {
  const rr = Math.min(r, hw, hh);
  const dx = Math.abs(px - cx) - (hw - rr);
  const dy = Math.abs(py - cy) - (hh - rr);
  const ox = dx > 0 ? dx : 0;
  const oy = dy > 0 ? dy : 0;
  return Math.hypot(ox, oy) + Math.min(Math.max(dx, dy), 0) - rr;
}

function fillRoundRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rad: number,
  col: RGB,
  alpha = 1
): void {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const hw = (x1 - x0) * 0.5;
  const hh = (y1 - y0) * 0.5;
  const sx0 = Math.max(0, Math.floor((x0 - 1) * SS));
  const sy0 = Math.max(0, Math.floor((y0 - 1) * SS));
  const sx1 = Math.min(W, Math.ceil((x1 + 1) * SS));
  const sy1 = Math.min(H, Math.ceil((y1 + 1) * SS));
  const [r, g, b] = col;
  const aa = 0.5;
  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const px = (x + 0.5) / SS;
      const d = sdRoundRect(px, py, cx, cy, hw, hh, rad);
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function fillRoundRectGradV(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rad: number,
  top: RGB,
  bot: RGB,
  alpha = 1
): void {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const hw = (x1 - x0) * 0.5;
  const hh = (y1 - y0) * 0.5;
  const sx0 = Math.max(0, Math.floor((x0 - 1) * SS));
  const sy0 = Math.max(0, Math.floor((y0 - 1) * SS));
  const sx1 = Math.min(W, Math.ceil((x1 + 1) * SS));
  const sy1 = Math.min(H, Math.ceil((y1 + 1) * SS));
  const span = Math.max(1, y1 - y0);
  const aa = 0.5;
  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    const t = clamp((py - y0) / span, 0, 1);
    const r = (top[0] + (bot[0] - top[0]) * t + 0.5) | 0;
    const g = (top[1] + (bot[1] - top[1]) * t + 0.5) | 0;
    const b = (top[2] + (bot[2] - top[2]) * t + 0.5) | 0;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const px = (x + 0.5) / SS;
      const d = sdRoundRect(px, py, cx, cy, hw, hh, rad);
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function strokeRoundRect(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  rad: number,
  width: number,
  col: RGB,
  alpha = 1
): void {
  const cx = (x0 + x1) * 0.5;
  const cy = (y0 + y1) * 0.5;
  const hw = (x1 - x0) * 0.5;
  const hh = (y1 - y0) * 0.5;
  const hwStroke = width * 0.5;
  const pad = hwStroke + 1;
  const sx0 = Math.max(0, Math.floor((x0 - pad) * SS));
  const sy0 = Math.max(0, Math.floor((y0 - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((x1 + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((y1 + pad) * SS));
  const [r, g, b] = col;
  const aa = 0.45;
  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const px = (x + 0.5) / SS;
      const d = Math.abs(sdRoundRect(px, py, cx, cy, hw, hh, rad)) - hwStroke;
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function fillCircle(cx: number, cy: number, rad: number, col: RGB, alpha = 1): void {
  const pad = rad + 1;
  const sx0 = Math.max(0, Math.floor((cx - pad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + pad) * SS));
  const [r, g, b] = col;
  const aa = 0.45;
  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    const dy = py - cy;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const px = (x + 0.5) / SS;
      const d = Math.hypot(px - cx, dy) - rad;
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function fillCircleGradR(
  cx: number,
  cy: number,
  rad: number,
  inner: RGB,
  outer: RGB,
  innerX = cx,
  innerY = cy,
  alpha = 1
): void {
  const pad = rad + 1;
  const sx0 = Math.max(0, Math.floor((cx - pad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + pad) * SS));
  const aa = 0.45;
  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    const dy = py - cy;
    const diy = py - innerY;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const px = (x + 0.5) / SS;
      const d = Math.hypot(px - cx, dy) - rad;
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        const t = clamp(Math.hypot(px - innerX, diy) / rad, 0, 1);
        const r = (inner[0] + (outer[0] - inner[0]) * t + 0.5) | 0;
        const g = (inner[1] + (outer[1] - inner[1]) * t + 0.5) | 0;
        const b = (inner[2] + (outer[2] - inner[2]) * t + 0.5) | 0;
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function drawRadialGlow(
  cx: number,
  cy: number,
  rad: number,
  col: RGB,
  maxAlpha: number,
  power = 2
): void {
  const sx0 = Math.max(0, Math.floor((cx - rad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - rad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + rad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + rad) * SS));
  const invR = 1 / rad;
  const [cr, cg, cb] = col;
  for (let y = sy0; y < sy1; y++) {
    const dy = (y + 0.5) / SS - cy;
    const dy2 = dy * dy;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const dx = (x + 0.5) / SS - cx;
      const dist = Math.sqrt(dx * dx + dy2) * invR;
      if (dist < 1) {
        const fall = Math.pow(1 - dist, power) * maxAlpha;
        blendPx(idx, cr, cg, cb, fall);
      }
      idx += 3;
    }
  }
}

function drawAdditiveGlow(
  cx: number,
  cy: number,
  rad: number,
  col: RGB,
  strength: number,
  power = 2.2
): void {
  const sx0 = Math.max(0, Math.floor((cx - rad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - rad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + rad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + rad) * SS));
  const invR = 1 / rad;
  const [cr, cg, cb] = col;
  for (let y = sy0; y < sy1; y++) {
    const dy = (y + 0.5) / SS - cy;
    const dy2 = dy * dy;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const dx = (x + 0.5) / SS - cx;
      const dist = Math.sqrt(dx * dx + dy2) * invR;
      if (dist < 1) {
        const f = Math.pow(1 - dist, power) * strength;
        buf[idx] = Math.min(255, buf[idx] + ((cr * f) | 0));
        buf[idx + 1] = Math.min(255, buf[idx + 1] + ((cg * f) | 0));
        buf[idx + 2] = Math.min(255, buf[idx + 2] + ((cb * f) | 0));
      }
      idx += 3;
    }
  }
}

function strokeCircle(cx: number, cy: number, rad: number, width: number, col: RGB, alpha = 1): void {
  const hw = width * 0.5;
  const pad = rad + hw + 1;
  const sx0 = Math.max(0, Math.floor((cx - pad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + pad) * SS));
  const [r, g, b] = col;
  const aa = 0.45;
  for (let y = sy0; y < sy1; y++) {
    const dy = (y + 0.5) / SS - cy;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const dx = (x + 0.5) / SS - cx;
      const d = Math.abs(Math.hypot(dx, dy) - rad) - hw;
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function fillRing(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  col: RGB,
  alpha = 1
): void {
  strokeCircle(cx, cy, (rInner + rOuter) * 0.5, rOuter - rInner, col, alpha);
}

function fillRingShaded(
  cx: number,
  cy: number,
  rInner: number,
  rOuter: number,
  hi: RGB,
  mid: RGB,
  sh: RGB
): void {
  const rMid = (rInner + rOuter) * 0.5;
  const hw = (rOuter - rInner) * 0.5;
  const pad = rOuter + 1;
  const sx0 = Math.max(0, Math.floor((cx - pad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + pad) * SS));
  const aa = 0.45;
  for (let y = sy0; y < sy1; y++) {
    const dy = (y + 0.5) / SS - cy;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const dx = (x + 0.5) / SS - cx;
      const dist = Math.hypot(dx, dy);
      const d = Math.abs(dist - rMid) - hw;
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        const dir = dist > 0.001 ? (-dx * 0.65 - dy * 0.76) / dist : 0;
        const c = dir >= 0 ? mixRGB(mid, hi, Math.pow(dir, 0.8)) : mixRGB(mid, sh, Math.pow(-dir, 0.9));
        blendPx(idx, c[0], c[1], c[2], cov);
      }
      idx += 3;
    }
  }
}

function fillEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  col: RGB,
  alpha = 1
): void {
  const sx0 = Math.max(0, Math.floor((cx - rx - 1) * SS));
  const sy0 = Math.max(0, Math.floor((cy - ry - 1) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + rx + 1) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + ry + 1) * SS));
  const [r, g, b] = col;
  const minR = Math.min(rx, ry);
  for (let y = sy0; y < sy1; y++) {
    const ny = ((y + 0.5) / SS - cy) / ry;
    const ny2 = ny * ny;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const nx = ((x + 0.5) / SS - cx) / rx;
      const d = (Math.sqrt(nx * nx + ny2) - 1) * minR;
      if (d < 0.45) {
        const cov = d <= -0.45 ? 1 : (0.45 - d) / 0.9;
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function strokeEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  width: number,
  col: RGB,
  alpha = 1
): void {
  const pad = width * 0.5 + 1;
  const sx0 = Math.max(0, Math.floor((cx - rx - pad) * SS));
  const sy0 = Math.max(0, Math.floor((cy - ry - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((cx + rx + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((cy + ry + pad) * SS));
  const [r, g, b] = col;
  const hw = width * 0.5;
  const minR = Math.min(rx, ry);
  for (let y = sy0; y < sy1; y++) {
    const ny = ((y + 0.5) / SS - cy) / ry;
    const ny2 = ny * ny;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const nx = ((x + 0.5) / SS - cx) / rx;
      const d = Math.abs((Math.sqrt(nx * nx + ny2) - 1) * minR) - hw;
      if (d < 0.45) {
        const cov = d <= -0.45 ? 1 : (0.45 - d) / 0.9;
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function fillCapsule(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  col: RGB,
  alpha = 1
): void {
  const rad = width * 0.5;
  const pad = rad + 1;
  const sx0 = Math.max(0, Math.floor((Math.min(x0, x1) - pad) * SS));
  const sy0 = Math.max(0, Math.floor((Math.min(y0, y1) - pad) * SS));
  const sx1 = Math.min(W, Math.ceil((Math.max(x0, x1) + pad) * SS));
  const sy1 = Math.min(H, Math.ceil((Math.max(y0, y1) + pad) * SS));
  const vx = x1 - x0;
  const vy = y1 - y0;
  const len2 = vx * vx + vy * vy;
  const invLen2 = len2 > 1e-8 ? 1 / len2 : 0;
  const [r, g, b] = col;
  const aa = 0.45;
  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    const dy0 = py - y0;
    let idx = (y * W + sx0) * 3;
    for (let x = sx0; x < sx1; x++) {
      const px = (x + 0.5) / SS;
      const dx0 = px - x0;
      const t = len2 > 1e-8 ? clamp((dx0 * vx + dy0 * vy) * invLen2, 0, 1) : 0;
      const d = Math.hypot(dx0 - vx * t, dy0 - vy * t) - rad;
      if (d < aa) {
        const cov = d <= -aa ? 1 : (aa - d) / (2 * aa);
        blendPx(idx, r, g, b, cov * alpha);
      }
      idx += 3;
    }
  }
}

function strokePolyline(pts: readonly Pt[], width: number, col: RGB, alpha = 1, closed = false): void {
  for (let i = 0; i < pts.length - 1; i++) {
    fillCapsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], width, col, alpha);
  }
  if (closed && pts.length > 2) {
    const last = pts[pts.length - 1];
    fillCapsule(last[0], last[1], pts[0][0], pts[0][1], width, col, alpha);
  }
}

function sampleCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
    const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
    out.push([x, y]);
  }
  return out;
}

function sampleQuad(p0: Pt, p1: Pt, p2: Pt, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

function fillPolygon(
  pts: readonly Pt[],
  col: RGB,
  alpha = 1,
  gradTop?: RGB,
  gradBot?: RGB
): void {
  if (pts.length < 3) return;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const y = pts[i][1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const sy0 = Math.max(0, Math.floor(minY * SS));
  const sy1 = Math.min(H, Math.ceil(maxY * SS));
  const nodes: number[] = [];
  const spanY = Math.max(1, maxY - minY);
  const useGrad = gradTop !== undefined && gradBot !== undefined;

  for (let y = sy0; y < sy1; y++) {
    const py = (y + 0.5) / SS;
    nodes.length = 0;
    let j = pts.length - 1;
    for (let i = 0; i < pts.length; i++) {
      const yi = pts[i][1];
      const yj = pts[j][1];
      if ((yi < py && yj >= py) || (yj < py && yi >= py)) {
        const xi = pts[i][0];
        const xj = pts[j][0];
        nodes.push(xi + ((py - yi) / (yj - yi)) * (xj - xi));
      }
      j = i;
    }
    if (nodes.length < 2) continue;
    nodes.sort((a, b) => a - b);

    let r = col[0];
    let g = col[1];
    let b = col[2];
    if (useGrad && gradTop && gradBot) {
      const t = clamp((py - minY) / spanY, 0, 1);
      r = (gradTop[0] + (gradBot[0] - gradTop[0]) * t + 0.5) | 0;
      g = (gradTop[1] + (gradBot[1] - gradTop[1]) * t + 0.5) | 0;
      b = (gradTop[2] + (gradBot[2] - gradTop[2]) * t + 0.5) | 0;
    }
    for (let k = 0; k < nodes.length - 1; k += 2) {
      const xStart = Math.max(0, Math.ceil(nodes[k] * SS - 0.5));
      const xEnd = Math.min(W, Math.ceil(nodes[k + 1] * SS - 0.5));
      let idx = (y * W + xStart) * 3;
      for (let x = xStart; x < xEnd; x++) {
        blendPx(idx, r, g, b, alpha);
        idx += 3;
      }
    }
  }
}

function rotatePt(px: number, py: number, cx: number, cy: number, ang: number): Pt {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const dx = px - cx;
  const dy = py - cy;
  return [cx + dx * c - dy * s, cy + dx * s + dy * c];
}

// ---------- Horological Gear Helper ----------

function drawGear(
  cx: number,
  cy: number,
  rOuter: number,
  rRoot: number,
  teeth: number,
  phase: number,
  fillHi: RGB,
  fillSh: RGB,
  outlineW: number,
  spokes: number,
  holeColor: RGB,
  jewel = false
): void {
  const pts: Pt[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a0 = phase + i * step;
    const a1 = a0 + step * 0.19;
    const a2 = a0 + step * 0.28;
    const a3 = a0 + step * 0.56;
    const a4 = a0 + step * 0.65;
    pts.push([cx + Math.cos(a0) * rRoot, cy + Math.sin(a0) * rRoot]);
    pts.push([cx + Math.cos(a1) * rRoot, cy + Math.sin(a1) * rRoot]);
    pts.push([cx + Math.cos(a2) * rOuter, cy + Math.sin(a2) * rOuter]);
    pts.push([cx + Math.cos(a3) * rOuter, cy + Math.sin(a3) * rOuter]);
    pts.push([cx + Math.cos(a4) * rRoot, cy + Math.sin(a4) * rRoot]);
  }
  fillPolygon(pts, fillHi, 1, fillHi, fillSh);
  strokePolyline(pts, outlineW, INK, 1, true);

  // Inner brass face bevel
  const rInner = rRoot * 0.80;
  fillRing(cx, cy, rInner * 0.90, rInner, BRASS_SPEC, 0.45);
  fillCircle(cx, cy, rInner * 0.84, holeColor);
  strokeCircle(cx, cy, rInner * 0.84, outlineW * 0.8, INK);

  // Spokes
  if (spokes > 0) {
    const spokeW = Math.max(1.8, rRoot * 0.2);
    for (let s = 0; s < spokes; s++) {
      const a = phase + (s * Math.PI * 2) / spokes;
      const ex = cx + Math.cos(a) * rInner * 0.9;
      const ey = cy + Math.sin(a) * rInner * 0.9;
      fillCapsule(cx, cy, ex, ey, spokeW + outlineW * 0.8, INK);
      fillCapsule(cx, cy, ex, ey, spokeW, mixRGB(fillHi, fillSh, 0.35));
      fillCapsule(cx, cy, ex, ey, spokeW * 0.42, BRASS_SPEC, 0.55);
    }
  }

  // Center arbor hub
  const hubR = Math.max(2.8, rRoot * 0.25);
  fillCircle(cx, cy, hubR + outlineW * 0.6, INK);
  fillCircleGradR(cx, cy, hubR, BRASS_SPEC, fillSh, cx - hubR * 0.3, cy - hubR * 0.3);
  if (jewel) {
    const jr = Math.max(1.6, hubR * 0.56);
    fillCircle(cx, cy, jr + 0.5, BRASS_DK);
    fillCircle(cx, cy, jr, RUBY);
    fillCircle(cx - jr * 0.32, cy - jr * 0.32, jr * 0.34, RUBY_HI);
  }
}

// ---------- Mini Clock Face Helper (pocket watches & alarm clock) ----------

function drawMiniDial(
  cx: number,
  cy: number,
  r: number,
  hourAngDeg: number,
  minAngDeg: number,
  outlineW: number,
  withSeconds = true
): void {
  fillCircleGradR(cx, cy, r, IVORY_HI, IVORY_SH, cx - r * 0.25, cy - r * 0.3);
  strokeCircle(cx, cy, r, outlineW, INK);
  // 12 ticks
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 - Math.PI / 2;
    const cardinal = i % 3 === 0;
    const r0 = r * (cardinal ? 0.66 : 0.76);
    const r1 = r * 0.9;
    fillCapsule(
      cx + Math.cos(a) * r0,
      cy + Math.sin(a) * r0,
      cx + Math.cos(a) * r1,
      cy + Math.sin(a) * r1,
      cardinal ? Math.max(1.3, r * 0.1) : Math.max(0.85, r * 0.06),
      cardinal ? NAVY_MID : INK
    );
  }
  const hRad = (hourAngDeg * Math.PI) / 180;
  const mRad = (minAngDeg * Math.PI) / 180;
  // Subtle hands shadow
  fillCapsule(
    cx + 0.7,
    cy + 0.9,
    cx + 0.7 + Math.cos(hRad) * r * 0.52,
    cy + 0.9 + Math.sin(hRad) * r * 0.52,
    Math.max(1.6, r * 0.11),
    INK,
    0.25
  );
  fillCapsule(
    cx,
    cy,
    cx + Math.cos(hRad) * r * 0.52,
    cy + Math.sin(hRad) * r * 0.52,
    Math.max(1.7, r * 0.12),
    INK
  );
  fillCapsule(
    cx,
    cy,
    cx + Math.cos(mRad) * r * 0.70,
    cy + Math.sin(mRad) * r * 0.70,
    Math.max(1.35, r * 0.095),
    INK
  );
  if (withSeconds) {
    const sRad = (132 * Math.PI) / 180;
    fillCapsule(
      cx - Math.cos(sRad) * r * 0.18,
      cy - Math.sin(sRad) * r * 0.18,
      cx + Math.cos(sRad) * r * 0.72,
      cy + Math.sin(sRad) * r * 0.72,
      Math.max(0.7, r * 0.045),
      VERM_MID
    );
  }
  fillCircle(cx, cy, Math.max(1.5, r * 0.1), VERM_MID);
  fillCircle(cx - r * 0.03, cy - r * 0.03, Math.max(0.7, r * 0.045), BRASS_SPEC);
}

// ---------- Geometric Vector Typography (CLOCKWORKS & 42) ----------

type GlyphDef = {
  readonly w: number; // centerline width in units of capH
  readonly strokes: readonly (readonly Pt[])[];
};

function arcPts(cx: number, cy: number, rx: number, ry: number, a0Deg: number, a1Deg: number, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = ((a0Deg + (a1Deg - a0Deg) * (i / steps)) * Math.PI) / 180;
    out.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry]);
  }
  return out;
}

const GLYPHS: Readonly<Record<string, GlyphDef>> = {
  C: {
    w: 0.78,
    strokes: [arcPts(0.45, 0.50, 0.38, 0.50, -40, -320, 28)],
  },
  L: {
    w: 0.68,
    strokes: [
      [[0.09, 0.0], [0.09, 1.0], [0.66, 1.0]],
      [[0.02, 0.0], [0.20, 0.0]], // top serif spur
      [[0.66, 0.87], [0.66, 1.0]], // upturned foot serif
    ],
  },
  O: {
    w: 0.86,
    strokes: [arcPts(0.43, 0.50, 0.41, 0.50, 0, 360, 32)],
  },
  K: {
    w: 0.82,
    strokes: [
      [[0.09, 0.0], [0.09, 1.0]],
      [[0.02, 0.0], [0.19, 0.0]], // top stem serif
      [[0.02, 1.0], [0.19, 1.0]], // bottom stem serif
      [[0.78, 0.0], [0.11, 0.54]],
      [[0.68, 0.0], [0.83, 0.0]], // upper arm spur
      [[0.31, 0.39], [0.79, 1.0]],
      [[0.70, 1.0], [0.84, 1.0]], // lower leg spur
    ],
  },
  W: {
    w: 1.12,
    strokes: [
      [[0.03, 0.0], [0.26, 1.0], [0.56, 0.22], [0.86, 1.0], [1.09, 0.0]],
      [[-0.02, 0.0], [0.12, 0.0]], // left top spur
      [[1.00, 0.0], [1.14, 0.0]],  // right top spur
    ],
  },
  R: {
    w: 0.82,
    strokes: [
      [[0.09, 1.0], [0.09, 0.0], [0.46, 0.0], ...arcPts(0.46, 0.26, 0.30, 0.26, -90, 90, 16), [0.09, 0.52]],
      [[0.02, 0.0], [0.18, 0.0]],
      [[0.02, 1.0], [0.19, 1.0]],
      [[0.46, 0.52], [0.79, 1.0]],
      [[0.70, 1.0], [0.84, 1.0]], // leg serif spur
    ],
  },
  S: {
    w: 0.76,
    strokes: [
      [
        ...arcPts(0.40, 0.25, 0.34, 0.25, -20, -210, 16),
        ...sampleCubic([0.11, 0.37], [0.26, 0.48], [0.54, 0.51], [0.69, 0.63], 10),
        ...arcPts(0.38, 0.75, 0.36, 0.25, -28, 165, 16),
      ],
    ],
  },
  "4": {
    w: 0.82,
    strokes: [
      [[0.62, 1.0], [0.62, 0.0], [0.05, 0.68], [0.81, 0.68]],
      [[0.49, 1.0], [0.75, 1.0]], // base foot serif
    ],
  },
  "2": {
    w: 0.78,
    strokes: [
      [
        ...arcPts(0.39, 0.25, 0.33, 0.25, -162, 18, 18),
        [0.69, 0.36],
        [0.06, 0.99],
        [0.77, 0.99],
      ],
      [[0.77, 0.86], [0.77, 0.99]], // chiseled foot spur
    ],
  },
};

function drawGoldVectorText(
  text: string,
  cx: number,
  cy: number,
  capHCenter: number, // centerline height; visible painted height = capHCenter + strokeW
  strokeW: number,
  gapClear: number
): { left: number; right: number; top: number; bottom: number } {
  const stepGap = gapClear + strokeW;
  let totalW = 0;
  for (let i = 0; i < text.length; i++) {
    const def = GLYPHS[text[i]];
    if (!def) continue;
    totalW += def.w * capHCenter;
    if (i < text.length - 1) totalW += stepGap;
  }
  const startX = cx - totalW * 0.5;
  const topY = cy - capHCenter * 0.5;

  // Compute glyph polylines once
  const allStrokes: Pt[][] = [];
  let cursorX = startX;
  for (let i = 0; i < text.length; i++) {
    const def = GLYPHS[text[i]];
    if (!def) continue;
    for (let s = 0; s < def.strokes.length; s++) {
      const poly = def.strokes[s];
      const world: Pt[] = [];
      for (let p = 0; p < poly.length; p++) {
        world.push([cursorX + poly[p][0] * capHCenter, topY + poly[p][1] * capHCenter]);
      }
      allStrokes.push(world);
    }
    cursorX += def.w * capHCenter + stepGap;
  }

  // Pass 1: cast drop shadow
  const shX = 1.6;
  const shY = 2.0;
  for (const poly of allStrokes) {
    const shifted = poly.map(([x, y]): Pt => [x + shX, y + shY]);
    strokePolyline(shifted, strokeW + 2.4, hex("#050B14"), 0.85);
  }
  // Pass 2: crisp dark ink outer contour
  for (const poly of allStrokes) {
    strokePolyline(poly, strokeW + 2.2, INK);
  }
  // Pass 3: rich gilded brass-to-cream vertical gradient via clipped mask
  const bboxX0 = Math.max(0, Math.floor((startX - strokeW) * SS));
  const bboxY0 = Math.max(0, Math.floor((topY - strokeW) * SS));
  const bboxX1 = Math.min(W, Math.ceil((startX + totalW + strokeW) * SS));
  const bboxY1 = Math.min(H, Math.ceil((topY + capHCenter + strokeW) * SS));

  // Snapshot before gold pass so we can apply exact vertical metallic gradient inside glyph mask
  const bw = bboxX1 - bboxX0;
  const bh = bboxY1 - bboxY0;
  const maskCol: RGB = [254, 0, 253];
  const saved = new Uint8Array(bw * bh * 3);
  for (let y = 0; y < bh; y++) {
    const off = ((bboxY0 + y) * W + bboxX0) * 3;
    saved.set(buf.subarray(off, off + bw * 3), y * bw * 3);
  }
  for (const poly of allStrokes) {
    strokePolyline(poly, strokeW, maskCol);
  }
  const gTop = topY - strokeW * 0.5;
  const gH = capHCenter + strokeW;
  for (let y = 0; y < bh; y++) {
    const py = (bboxY0 + y + 0.5) / SS;
    const t = clamp((py - gTop) / gH, 0, 1);
    const col =
      t < 0.35
        ? mixRGB(IVORY_HI, BRASS_HI, t / 0.35)
        : t < 0.68
          ? mixRGB(BRASS_HI, BRASS_MID, (t - 0.35) / 0.33)
          : mixRGB(BRASS_MID, BRASS_SH, (t - 0.68) / 0.32);
    let idx = ((bboxY0 + y) * W + bboxX0) * 3;
    let sIdx = y * bw * 3;
    for (let x = 0; x < bw; x++) {
      // Detect how much mask was blended
      const sr = saved[sIdx];
      const sg = saved[sIdx + 1];
      const sb = saved[sIdx + 2];
      const br = buf[idx];
      const bg = buf[idx + 1];
      const bb = buf[idx + 2];
      // Estimate alpha from green channel drop (since mask g=0, while ink/shadow g is low; better compare against all 3)
      const dr = maskCol[0] - sr;
      const dg = maskCol[1] - sg;
      const db = maskCol[2] - sb;
      const denom = dr * dr + dg * dg + db * db;
      if (denom > 100) {
        const cov = clamp(((br - sr) * dr + (bg - sg) * dg + (bb - sb) * db) / denom, 0, 1);
        buf[idx] = (sr * (1 - cov) + col[0] * cov + 0.5) | 0;
        buf[idx + 1] = (sg * (1 - cov) + col[1] * cov + 0.5) | 0;
        buf[idx + 2] = (sb * (1 - cov) + col[2] * cov + 0.5) | 0;
      }
      idx += 3;
      sIdx += 3;
    }
  }

  // Pass 4: subtle bright cream top-edge inner sheen
  for (const poly of allStrokes) {
    const sheen = poly.map(([x, y]): Pt => [x - 0.35, y - 0.75]);
    strokePolyline(sheen, Math.max(1.2, strokeW * 0.26), IVORY_HI, 0.48);
  }

  return {
    left: startX - strokeW * 0.5,
    right: startX + totalW + strokeW * 0.5,
    top: topY - strokeW * 0.5,
    bottom: topY + capHCenter + strokeW * 0.5,
  };
}

// =====================================================================
// SCENE RENDERING — CLOCKWORKS (42) AI Master Chronometer Atelier
// =====================================================================

// 1. Dusk Poster Sky (0px outlines, rich twilight multi-stop + horizon glow)
function drawSkyAndStars(): void {
  const stops: readonly [number, RGB][] = [
    [0, SKY_0],
    [135, SKY_1],
    [290, SKY_2],
    [455, SKY_3],
    [590, SKY_4],
    [708, SKY_5],
  ];
  for (let y = 0; y < Math.ceil(710 * SS); y++) {
    const ly = y / SS;
    let c: RGB = stops[stops.length - 1][1];
    for (let i = 0; i < stops.length - 1; i++) {
      const [y0, c0] = stops[i];
      const [y1, c1] = stops[i + 1];
      if (ly >= y0 && ly <= y1) {
        c = mixRGB(c0, c1, (ly - y0) / (y1 - y0));
        break;
      }
    }
    let idx = y * W * 3;
    for (let x = 0; x < W; x++) {
      buf[idx] = c[0];
      buf[idx + 1] = c[1];
      buf[idx + 2] = c[2];
      idx += 3;
    }
  }

  // Pure 1D dusk sky ramp with warm horizon glow baked directly (ultra-clean & compact!)
  // Clean flat stylized dusk cloud ribbons behind lower horizon
  const cloudRibbons: readonly [number, number, number, number, RGB, number][] = [
    [-16, 488, 226, 506, hex("#C87272"), 0.34],
    [404, 474, 616, 490, hex("#C87272"), 0.32],
    [-16, 558, 250, 582, hex("#E99F76"), 0.32],
    [388, 566, 618, 588, hex("#E99F76"), 0.30],
    [68, 412, 198, 424, hex("#8B5F88"), 0.22],
    [418, 398, 548, 410, hex("#8B5F88"), 0.22],
  ];
  for (const [x0, y0, x1, y1, col, a] of cloudRibbons) {
    const r = (y1 - y0) * 0.5;
    fillRoundRect(x0, y0, x1, y1, r, col, a);
    fillRoundRect(x0 + 36, y0 - r * 0.85, x1 - 48, y0 + r * 0.35, r * 0.55, col, a * 0.78);
  }

  // Crisp varied stars (5 four-point diamonds + clean pinpoint stars, zero fuzzy sky blobs)
  const bigStars: readonly [number, number, number][] = [
    [64, 72, 2.5], [526, 66, 2.4], [116, 52, 1.9], [486, 48, 1.8], [548, 146, 1.8],
  ];
  for (const [sx, sy, sr] of bigStars) {
    const diamond: Pt[] = [
      [sx, sy - sr * 1.65],
      [sx + sr * 0.42, sy - sr * 0.42],
      [sx + sr * 1.65, sy],
      [sx + sr * 0.42, sy + sr * 0.42],
      [sx, sy + sr * 1.65],
      [sx - sr * 0.42, sy + sr * 0.42],
      [sx - sr * 1.65, sy],
      [sx - sr * 0.42, sy - sr * 0.42],
    ];
    fillPolygon(diamond, IVORY_HI, 0.94);
  }
  const pinStars: readonly [number, number, number][] = [
    [146, 114, 1.3], [84, 138, 1.1], [456, 108, 1.2], [224, 34, 1.3],
    [382, 32, 1.2], [190, 62, 1.0], [418, 60, 1.0], [48, 206, 1.1],
    [562, 226, 1.2], [520, 286, 1.1], [538, 192, 1.0], [40, 288, 1.0], [556, 336, 1.0],
  ];
  for (const [sx, sy, sr] of pinStars) {
    fillCircle(sx, sy, sr, IVORY_HI, 0.85);
  }
}

// 2. Pavement, Granite Curb, Cobblestones & Perspective Grounding Shadows
function drawPavement(): void {
  // Subtle horizontal stone backdrop strip right at curb horizon behind plinth edge
  fillRectGradV(0, 704, 600, 776, SLATE_LIT, SLATE_SH);

  // Flagstone courses in subtle perspective
  const rows = [704, 720, 738, 756, 776];
  for (let r = 0; r < rows.length - 1; r++) {
    const y0 = rows[r];
    const y1 = rows[r + 1];
    // Horizontal mortar joint
    fillRect(0, y0, 600, y0 + 1.8, MORTAR, 0.85);
    // Subtle lit top bevel on each flagstone row
    fillRect(0, y0 + 1.8, 600, y0 + 3.2, hex("#7A8296"), 0.22);

    const cols = 6 + r;
    const offset = (r % 2) * 0.5;
    for (let c = -1; c <= cols; c++) {
      const u = (c + offset) / cols;
      // Perspective fan away from center x=300
      const xTop = 300 + (u - 0.5) * (540 + r * 60);
      const xBot = 300 + (u - 0.5) * (540 + (r + 1) * 60);
      const wNext = (540 + r * 60) / cols;
      // Slight per-stone tonal variation
      const v = hash2(c + 10, r + 5, 77);
      const stoneTint = v > 0 ? hex("#6B748B") : hex("#2E3342");
      const quad: Pt[] = [
        [xTop + 1, y0 + 1.5],
        [xTop + wNext - 1, y0 + 1.5],
        [xBot + ((540 + (r + 1) * 60) / cols) - 1, y1 - 0.8],
        [xBot + 1, y1 - 0.8],
      ];
      fillPolygon(quad, stoneTint, Math.abs(v) * 0.14);
      fillCapsule(xTop, y0 + 0.5, xBot, y1 - 0.5, 1.8, MORTAR, 0.82);
    }
  }
  // Building contact grounding shadow tight along plinth bottom
  const shadowGradStops: readonly [number, number][] = [
    [704, 0.56],
    [708, 0.36],
    [714, 0.18],
    [722, 0.06],
  ];
  for (let i = 0; i < shadowGradStops.length - 1; i++) {
    fillRect(82 - i * 4, shadowGradStops[i][0], 518 + i * 4, shadowGradStops[i + 1][0], INK_DEEP, shadowGradStops[i][1]);
  }

  // Smooth per-pixel feathered light cones (quadratic vertical + soft lateral falloff)
  const drawFeatheredCone = (
    topX0: number,
    topX1: number,
    y0: number,
    y1: number,
    spreadBot: number,
    col: RGB,
    maxAlpha: number
  ): void => {
    const sy0 = Math.max(0, Math.floor(y0 * SS));
    const sy1 = Math.min(H, Math.ceil(y1 * SS));
    const h = Math.max(1, y1 - y0);
    const [cr, cg, cb] = col;
    for (let y = sy0; y < sy1; y++) {
      const py = (y + 0.5) / SS;
      const v = clamp((py - y0) / h, 0, 1);
      const vFall = (1 - v) * (1 - v);
      const lx0 = topX0 - spreadBot * v;
      const lx1 = topX1 + spreadBot * v;
      const mid = (lx0 + lx1) * 0.5;
      const halfW = (lx1 - lx0) * 0.5;
      const sx0 = Math.max(0, Math.floor(lx0 * SS));
      const sx1 = Math.min(W, Math.ceil(lx1 * SS));
      let idx = (y * W + sx0) * 3;
      for (let x = sx0; x < sx1; x++) {
        const px = (x + 0.5) / SS;
        const u = Math.abs(px - mid) / halfW;
        if (u < 1) {
          const edge = 1 - u * u;
          const a = vFall * edge * edge * maxAlpha;
          blendPx(idx, cr, cg, cb, a);
        }
        idx += 3;
      }
    }
  };
  drawFeatheredCone(116, 366, 704, 774, 48, AMB_HI, 0.34);
  drawFeatheredCone(146, 336, 704, 756, 34, AMB_CORE, 0.24);
  drawFeatheredCone(390, 474, 704, 768, 28, AMB_HI, 0.26);
  // Warm amber catchlights on horizontal flagstone bevels below vitrine & door
  for (const [ry, a] of [[721.8, 0.42], [739.8, 0.28], [757.8, 0.16]] as const) {
    fillCapsule(124, ry, 358, ry, 1.4, AMB_CORE, a);
    fillCapsule(396, ry, 468, ry, 1.3, AMB_HI, a * 0.85);
  }

  // Beveled Granite Curb (y = 776..790)
  fillRectGradV(0, 775, 600, 780, CURB_TOP, hex("#596073"));
  // Subtle warm amber bounce catchlight along curb top beneath vitrine
  fillCapsule(128, 776.6, 354, 776.6, 2.0, AMB_HI, 0.26);
  fillRectGradV(0, 780, 600, 790, CURB_FACE, COBBLE_DK);
  fillCapsule(0, 775.5, 600, 775.5, 1.5, INK, 0.65);
  fillCapsule(0, 780, 600, 780, 1.2, hex("#8D95AA"), 0.32);
  for (let x = 36; x < 600; x += 68) {
    fillCapsule(x, 775.5, x + 2, 790, 1.6, MORTAR, 0.8);
  }

  // Cobbled street strip (y = 790..800)
  fillRect(0, 790, 600, 800, hex("#1D202B"));
  for (let r = 0; r < 2; r++) {
    const cy = 793.2 + r * 5.2;
    const off = (r % 2) * 14;
    for (let x = -12 + off; x < 616; x += 28) {
      const shade = hash2(x, r, 41) > 0 ? COBBLE_HI : COBBLE_DK;
      fillRoundRect(x, cy - 2.3, x + 24.5, cy + 2.4, 1.8, shade);
      fillCapsule(x + 3, cy - 1.5, x + 20, cy - 1.5, 0.9, hex("#7E87A0"), 0.25);
    }
  }
}

// 3. Roof Crown: Scalloped Verdigris Dome, Proud Twin Brass Alarm Bells, Striker Bridge & Winding-Key Finial
function drawRoofCrown(): void {
  // ---- Brass Clock Winding-Key & Sunburst Finial (apex y = 48) ----
  const fcx = 300;
  const fcy = 60;
  drawAdditiveGlow(fcx, fcy, 34, BRASS_HI, 0.22, 2.2);
  // Subtle crisp sunburst rays behind winding-key bow
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const len = i % 2 === 0 ? 15.5 : 11.5;
    const w = i % 2 === 0 ? 2.8 : 2.0;
    const perpX = -Math.sin(a) * w;
    const perpY = Math.cos(a) * w;
    const tri: Pt[] = [
      [fcx + Math.cos(a) * len, fcy + Math.sin(a) * len],
      [fcx + perpX, fcy + perpY],
      [fcx - perpX, fcy - perpY],
    ];
    fillPolygon(tri, i % 2 === 0 ? BRASS_HI : BRASS_MID);
    strokePolyline(tri, 1.3, INK, 1, true);
  }
  // Turned vertical brass winding-key shaft anchored solidly into apex collar
  fillRoundRect(fcx - 3.6, 66, fcx + 3.6, 86, 1.8, BRASS_MID);
  fillRect(fcx - 2.2, 68, fcx - 0.5, 84, BRASS_SPEC, 0.55);
  strokeRoundRect(fcx - 3.6, 66, fcx + 3.6, 86, 1.8, 2.0, INK);
  fillRoundRect(fcx - 6.2, 74, fcx + 6.2, 78, 1.5, BRASS_HI);
  strokeRoundRect(fcx - 6.2, 74, fcx + 6.2, 78, 1.5, 1.5, INK);
  // Sculpted trefoil winding-key bow loops (unmistakably horological!)
  for (const s of [-1, 1]) {
    fillCircle(fcx + s * 9.5, fcy + 1, 7.2, INK);
    fillCircle(fcx + s * 9.5, fcy + 1, 5.2, BRASS_HI);
    fillCircle(fcx + s * 9.5, fcy + 1, 2.4, SKY_0);
    strokeCircle(fcx + s * 9.5, fcy + 1, 2.4, 1.2, INK);
  }
  fillCircle(fcx, fcy, 7.8, INK);
  fillCircleGradR(fcx, fcy, 6.2, BRASS_SPEC, BRASS_SH, fcx - 2, fcy - 2);
  fillCircle(fcx, fcy, 2.7, RUBY);
  fillCircle(fcx - 0.8, fcy - 0.8, 0.9, RUBY_HI);

  // ---- Scalloped Verdigris-Copper Horological Bell Dome (drawn first so twin bells sit proud!) ----
  const domeBaseY = 148;
  const domeTopY = 86;
  const domePts: Pt[] = [
    [186, domeBaseY],
    ...sampleCubic([186, domeBaseY], [198, 116], [228, 92], [284, domeTopY], 22),
    [316, domeTopY],
    ...sampleCubic([316, domeTopY], [372, 92], [402, 116], [414, domeBaseY], 22),
  ];
  fillPolygon(domePts, COPPER_MID, 1, COPPER_HI, COPPER_SH);

  // Horizontal directional lighting gradient across dome interior (lit left, cool deep right)
  const domeLeft = sampleCubic([194, domeBaseY], [206, 116], [234, 94], [286, domeTopY + 2], 18);
  const litBand: Pt[] = [
    ...domeLeft,
    ...sampleCubic([288, domeTopY + 2], [260, 100], [238, 120], [228, domeBaseY], 18),
  ];
  fillPolygon(litBand, COPPER_SPEC, 0.36);

  // Dark right shadow crescent on dome
  const shBand: Pt[] = [
    ...sampleCubic([354, domeBaseY], [344, 118], [330, 98], [308, domeTopY + 2], 18),
    ...sampleCubic([316, domeTopY + 2], [372, 93], [400, 116], [411, domeBaseY], 18),
  ];
  fillPolygon(shBand, COPPER_DK, 0.48);

  // Curved standing-seam copper ribs radiating downward from apex
  const ribFracs = [-0.82, -0.52, -0.22, 0.08, 0.38, 0.68];
  for (const f of ribFracs) {
    const bx = 300 + f * 108;
    const tx = 300 + f * 14;
    const ribPts = sampleCubic(
      [bx, domeBaseY],
      [bx - f * 8, 120],
      [tx + f * 32, 98],
      [tx, domeTopY + 2],
      18
    );
    strokePolyline(ribPts, 2.2, COPPER_DK, 0.75);
    const ribHi = ribPts.map(([x, y]): Pt => [x - 1.4, y]);
    strokePolyline(ribHi, 1.3, COPPER_SPEC, 0.35);
  }

  // Dome ink contour & apex brass collar
  strokePolyline(domePts, 2.8, INK, 1, true);
  fillRoundRect(276, 82, 324, 90, 4, BRASS_MID);
  fillRect(279, 83.5, 306, 86, BRASS_SPEC, 0.55);
  strokeRoundRect(276, 82, 324, 90, 4, 2.4, INK);

  // Base flared brass bell-skirt band
  fillRoundRect(176, 140, 424, 149, 3.5, BRASS_MID);
  fillRect(179, 141.5, 421, 144.0, BRASS_SPEC, 0.55);
  fillRect(179, 145.5, 421, 147.8, BRASS_SH, 0.55);
  strokeRoundRect(176, 140, 424, 149, 3.5, 2.4, INK);
  for (let x = 190; x <= 410; x += 20) {
    fillCircle(x, 144.5, 2.0, INK);
    fillCircle(x - 0.5, 144.0, 1.0, BRASS_SPEC);
  }

  // ---- Central Twin-Bell Brass Striker Bridge (mallets aimed straight inward at bell cheeks!) ----
  const drawStrikerArm = (side: -1 | 1): void => {
    const armPts = sampleQuad(
      [300 + side * 24, 86],
      [300 + side * 52, 84],
      [300 + side * 72, 98],
      14
    );
    strokePolyline(armPts, 5.8, INK);
    strokePolyline(armPts, 2.8, BRASS_HI);
    const mallet = [300 + side * 74, 99] as const;
    fillCircle(mallet[0], mallet[1], 6.4, INK);
    fillCircleGradR(mallet[0], mallet[1], 4.8, BRASS_SPEC, BRASS_SH, mallet[0] - 1.5, mallet[1] - 1.5);
  };
  drawStrikerArm(-1);
  drawStrikerArm(1);

  // ---- Proud Twin Tilted Brass Alarm Bells (drawn AFTER dome so they stand unburied!) ----
  const drawAlarmBell = (side: -1 | 1): void => {
    const bcx = 300 + side * 114;
    const bcy = 109;
    const tilt = side * 0.45;

    // Visible curved brass mounting bracket bolted cleanly onto upper cornice
    const legAnchorX = 300 + side * 96;
    const legPts = sampleQuad(
      [legAnchorX, 146],
      [300 + side * 106, 132],
      [bcx - side * 4, bcy + 14],
      14
    );
    strokePolyline(legPts, 10.0, INK);
    strokePolyline(legPts, 6.4, BRASS_SH);
    strokePolyline(legPts, 2.8, BRASS_HI);
    fillRoundRect(legAnchorX - 6, 142, legAnchorX + 6, 147.5, 1.5, BRASS_MID);
    strokeRoundRect(legAnchorX - 6, 142, legAnchorX + 6, 147.5, 1.5, 1.6, INK);

    // Subtle dark contact shadow behind bell overlapping dome shoulder
    const bellLocal: Pt[] = [];
    bellLocal.push([-39, 11]);
    for (let i = 0; i <= 24; i++) {
      const a = Math.PI + (Math.PI * i) / 24;
      bellLocal.push([Math.cos(a) * 36, Math.sin(a) * 28 + 11]);
    }
    bellLocal.push([39, 11]);
    const bellWorld = bellLocal.map(([x, y]) => rotatePt(bcx + x, bcy + y, bcx, bcy, tilt));
    const rimL = rotatePt(bcx - 39, bcy + 11, bcx, bcy, tilt);
    const rimR = rotatePt(bcx + 39, bcy + 11, bcx, bcy, tilt);

    // Bell shadow
    fillPolygon(
      bellWorld.map(([x, y]): Pt => [x - side * 2, y + 3]),
      INK_DEEP,
      0.28
    );
    // Shaded bell cup
    fillPolygon(bellWorld, BRASS_MID, 1, side < 0 ? BRASS_SPEC : BRASS_HI, BRASS_SH);
    const gleamPts = arcPts(0, 11, 27, 20, -155, -75, 14).map(([x, y]) =>
      rotatePt(bcx + x, bcy + y, bcx, bcy, tilt)
    );
    strokePolyline(gleamPts, 5.4, BRASS_SPEC, 0.76);
    const shPts = arcPts(0, 11, 32, 24, -28, 0, 10).map(([x, y]) =>
      rotatePt(bcx + x, bcy + y, bcx, bcy, tilt)
    );
    strokePolyline(shPts, 4.2, BRASS_DK, 0.48);
    strokePolyline(bellWorld, 2.6, INK, 1, true);
    // Flared brass lip rim
    fillCapsule(rimL[0], rimL[1], rimR[0], rimR[1], 7.0, INK);
    fillCapsule(rimL[0], rimL[1], rimR[0], rimR[1], 3.8, BRASS_HI);

    // Top bell finial nut
    const nutBase = rotatePt(bcx, bcy - 17, bcx, bcy, tilt);
    const nutTip = rotatePt(bcx, bcy - 25, bcx, bcy, tilt);
    fillCapsule(nutBase[0], nutBase[1], nutTip[0], nutTip[1], 6.0, INK);
    fillCapsule(nutBase[0], nutBase[1], nutTip[0], nutTip[1], 3.0, BRASS_HI);
    fillCircle(nutTip[0], nutTip[1], 4.2, INK);
    fillCircleGradR(nutTip[0], nutTip[1], 2.9, BRASS_SPEC, BRASS_MID, nutTip[0] - 1, nutTip[1] - 1);
  };

  drawAlarmBell(-1);
  drawAlarmBell(1);
}

// 4. Upper Clock-Hood Story, Scroll-Volute Shoulders, Hanging Pocket-Watch Sign, Giant Dial & Gears
function drawUpperClockHood(): void {
  // ---- Projecting 3D Guild Sign (Hanging Pocket Watch, enlarged, strictly x >= 62!) ----
  const signCx = 94;
  const signCy = 248;
  const signR = 25;
  // Subtle warm backlit amber radiance behind hanging guild sign against twilight sky
  drawAdditiveGlow(signCx, signCy, 36, AMB_HI, 0.20, 2.2);
  // Ornate wrought-iron scroll bracket with burnished bronze rim highlight
  const topBar: Pt[] = [[164, 191], [66, 191]];
  strokePolyline(topBar, 6.8, INK);
  strokePolyline(topBar, 3.6, IRON_MID);
  fillCapsule(160, 189.8, 70, 189.8, 1.2, IRON_RIM, 0.85);
  fillCircle(65, 191, 4.6, INK);
  fillCircle(64.5, 190.5, 2.7, BRASS_HI);
  // Upper S-scroll brace
  const topScroll = sampleCubic([162, 171], [136, 169], [122, 191], [98, 191], 16);
  strokePolyline(topScroll, 5.2, INK);
  strokePolyline(topScroll, 2.5, IRON_MID);
  strokePolyline(topScroll.map(([x, y]): Pt => [x, y - 0.9]), 1.0, IRON_RIM, 0.8);
  // Lower diagonal scroll brace
  const botScroll = sampleCubic([162, 221], [132, 221], [122, 193], [110, 192], 16);
  strokePolyline(botScroll, 5.2, INK);
  strokePolyline(botScroll, 2.5, IRON_MID);
  strokePolyline(botScroll.map(([x, y]): Pt => [x, y - 0.9]), 1.0, IRON_RIM, 0.8);
  // Mounting wall plate
  fillRoundRect(156, 169, 165, 223, 2, IRON_DK);
  strokeRoundRect(156, 169, 165, 223, 2, 1.8, INK);
  // Hanging chain links from bracket down to pocket-watch pendant bow
  for (let cy = 196; cy <= 210; cy += 4.8) {
    strokeEllipse(signCx, cy, 2.5, 3.2, 1.9, INK);
    strokeEllipse(signCx, cy, 2.5, 3.2, 1.0, BRASS_HI);
  }
  // Pendant bow ring
  strokeCircle(signCx, 215, 6.8, 5.0, INK);
  strokeCircle(signCx, 215, 6.8, 2.5, BRASS_HI);
  // Winding crown knob
  fillRoundRect(signCx - 5.4, 218, signCx + 5.4, 225.5, 2, BRASS_MID);
  strokeRoundRect(signCx - 5.4, 218, signCx + 5.4, 225.5, 2, 1.9, INK);
  // 3D golden pocket watch thickness offset slightly right
  fillCircle(signCx + 4.2, signCy + 0.8, signR + 1.2, BRASS_DK);
  strokeCircle(signCx + 4.2, signCy + 0.8, signR + 1.2, 2.4, INK);
  // Front gleaming golden bezel
  fillRingShaded(signCx, signCy, signR - 4.8, signR + 1.2, BRASS_SPEC, BRASS_MID, BRASS_SH);
  strokeCircle(signCx, signCy, signR + 1.2, 2.4, INK);
  drawMiniDial(signCx, signCy, signR - 4.9, -150, -28, 1.5, true);
  // Faint warm lantern glow on glass face
  fillCircle(signCx, signCy, signR - 6.0, AMB_CORE, 0.14);
  const wSheen = arcPts(signCx, signCy, signR - 8.5, signR - 8.5, -145, -80, 10);
  strokePolyline(wSheen, 2.2, IVORY_HI, 0.6);

  // ---- Carved Limestone Scroll-Volute Shoulders (widening tower to fascia) ----
  const drawVoluteShoulder = (side: -1 | 1): void => {
    const innerX = 300 + side * 140; // 160 or 440
    const outerX = 300 + side * 204; // 96 or 504
    const pts: Pt[] = [
      [innerX, 240],
      ...sampleCubic(
        [innerX, 240],
        [innerX + side * 28, 242],
        [innerX + side * 24, 286],
        [outerX - side * 8, 294],
        18
      ),
      ...sampleCubic(
        [outerX - side * 8, 294],
        [outerX + side * 6, 304],
        [outerX + side * 4, 336],
        [outerX, 348],
        14
      ),
      [innerX, 348],
    ];
    fillPolygon(pts, LIME_MID, 1, side < 0 ? LIME_HI : LIME_MID, side < 0 ? LIME_SH : LIME_DK);
    // Recessed stepped stone edge trim
    const innerTrim = sampleCubic(
      [innerX + side * 3, 250],
      [innerX + side * 22, 254],
      [innerX + side * 18, 292],
      [outerX - side * 12, 302],
      16
    );
    strokePolyline(innerTrim, 3.0, LIME_DK, 0.55);
    strokePolyline(pts, 2.7, INK, 1, true);

    // Spiral volute boss lower curl
    const vcx = outerX - side * 20;
    const vcy = 324;
    fillCircle(vcx, vcy, 15.5, side < 0 ? LIME_LIT : LIME_MID);
    strokeCircle(vcx, vcy, 15.5, 2.2, INK);
    const spiral: Pt[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const a = t * Math.PI * 3.1 * -side;
      const rr = 12 * (1 - t * 0.72);
      spiral.push([vcx + Math.cos(a) * rr, vcy + Math.sin(a) * rr]);
    }
    strokePolyline(spiral, 1.9, LIME_DK);
    // Brass rosette button at center of volute
    fillCircle(vcx, vcy, 5.2, INK);
    fillCircleGradR(vcx, vcy, 3.9, BRASS_SPEC, BRASS_SH, vcx - 1.2, vcy - 1.2);
    // Crisp horizontal mini-plinth step supporting shoulder brass finial ball solidly!
    const px0 = side < 0 ? innerX - 24 : innerX;
    const px1 = side < 0 ? innerX : innerX + 24;
    fillRoundRect(px0, 237, px1, 244, 1.5, side < 0 ? LIME_LIT : LIME_MID);
    strokeRoundRect(px0, 237, px1, 244, 1.5, 2.0, INK);
    const bx = side < 0 ? innerX - 12 : innerX + 12;
    const by = 231;
    fillCircle(bx, by, 6.2, INK);
    fillCircleGradR(bx, by, 4.6, BRASS_SPEC, BRASS_SH, bx - 1.4, by - 1.4);
  };
  drawVoluteShoulder(-1);
  drawVoluteShoulder(1);

  // ---- Upper Clock-Hood Cornice (raised cleanly to y=146..162 above giant dial!) ----
  fillRoundRect(148, 146, 452, 155, 2.5, LIME_LIT);
  fillRect(150, 147.5, 450, 150, LIME_HI, 0.8);
  fillRect(150, 151.5, 450, 154, LIME_SH, 0.7);
  strokeRoundRect(148, 146, 452, 155, 2.5, 2.6, INK);
  // Dentil molding row underneath cornice (y=155..162)
  fillRect(156, 155, 444, 162, LIME_SH);
  fillRect(156, 155, 444, 158, LIME_DK, 0.45);
  for (let x = 162; x <= 428; x += 14) {
    fillRect(x, 155.8, x + 8, 161.2, LIME_HI);
    strokeRoundRect(x, 155.8, x + 8, 161.2, 0.4, 1.2, INK);
  }
  fillCapsule(156, 162.5, 444, 162.5, 2.4, INK);

  // ---- Main Upper Clock-Hood Body (Deep Peacock-Teal Plaster + Fluted Limestone Pilasters) ----
  fillRectGradV(160, 162, 440, 348, TEAL_HI, TEAL_SH);
  // Soft shadow cast under cornice onto teal plaster
  fillRect(160, 162, 440, 174, TEAL_DK, 0.48);

  // Hanging brass clock-weight chains & teardrop weights with brass pulleys & soft drop shadows!
  const drawWeightChain = (wx: number, wy: number): void => {
    // Soft drop shadow behind weight & chain
    fillCapsule(wx + 2.4, 172, wx + 2.4, wy + 12, 3.0, TEAL_DK, 0.48);
    // Brass pulley wheel mounted right beneath cornice (y=171)
    fillCircle(wx, 171, 5.8, INK);
    fillCircleGradR(wx, 171, 4.2, BRASS_SPEC, BRASS_SH, wx - 1.2, 169.8);
    fillCircle(wx, 171, 1.6, TEAL_DK);
    for (let y = 177; y < wy - 12; y += 5.2) {
      strokeEllipse(wx, y, 1.8, 2.8, 1.2, BRASS_MID, 0.88);
    }
    const wPts: Pt[] = [
      [wx - 4.5, wy - 14],
      [wx + 4.5, wy - 14],
      [wx + 6.5, wy + 12],
      [wx, wy + 16],
      [wx - 6.5, wy + 12],
    ];
    fillPolygon(wPts.map(([x, y]): Pt => [x + 2.5, y + 3]), TEAL_DK, 0.50);
    fillPolygon(wPts, BRASS_MID, 1, BRASS_HI, BRASS_SH);
    fillRect(wx - 2.6, wy - 11, wx - 0.6, wy + 10, BRASS_SPEC, 0.58);
    strokePolyline(wPts, 1.7, INK, 1, true);
  };
  drawWeightChain(207, 250);
  drawWeightChain(393, 270);

  // Left & Right Fluted Limestone Corner Pilasters (directional left-to-right shading)
  const drawPilaster = (px0: number, px1: number, py0: number, py1: number, flutes: number, shaded: boolean): void => {
    fillRectGradH(px0, py0, px1, py1, shaded ? LIME_LIT : LIME_HI, shaded ? LIME_DK : LIME_SH);
    const innerPad = 5;
    const step = (px1 - px0 - innerPad * 2) / flutes;
    for (let i = 0; i < flutes; i++) {
      const fx = px0 + innerPad + i * step + step * 0.5;
      fillCapsule(fx, py0 + 8, fx, py1 - 8, Math.max(2.2, step * 0.45), LIME_DK, 0.50);
      fillCapsule(fx - 1.1, py0 + 8, fx - 1.1, py1 - 8, Math.max(1.0, step * 0.2), LIME_HI, shaded ? 0.35 : 0.62);
    }
    strokeRoundRect(px0, py0, px1, py1, 1, 2.4, INK);
    // Brass capital collar at top
    fillRoundRect(px0 - 2, py0 - 1, px1 + 2, py0 + 7, 1.5, BRASS_MID);
    fillRect(px0, py0 + 0.5, px1 - 6, py0 + 2.5, BRASS_SPEC, 0.55);
    strokeRoundRect(px0 - 2, py0 - 1, px1 + 2, py0 + 7, 1.5, 2.0, INK);
    // Brass plinth base
    fillRoundRect(px0 - 2, py1 - 7, px1 + 2, py1 + 1, 1.5, BRASS_MID);
    strokeRoundRect(px0 - 2, py1 - 7, px1 + 2, py1 + 1, 1.5, 2.0, INK);
  };
  drawPilaster(160, 188, 163, 346, 3, false);
  drawPilaster(412, 440, 163, 346, 3, true);

  // ---- Exposed Interlocking Golden Brass Escapement Gears Aperture (clean 5px teal gap below dial!) ----
  const gx0 = 200;
  const gx1 = 400;
  const gy0 = 299;
  const gy1 = 340;
  fillRoundRectGradV(gx0, gy0, gx1, gy1, 8, NAVY_DK, NAVY_HI);
  drawAdditiveGlow(300, 319.5, 82, hex("#3D7CB8"), 0.22, 1.8);
  const bw = Math.ceil((gx1 - gx0) * SS);
  const bh = Math.ceil((gy1 - gy0) * SS);
  const ox = Math.floor(gx0 * SS);
  const oy = Math.floor(gy0 * SS);
  const savedBg = new Uint8Array(bw * bh * 3);
  for (let y = 0; y < bh; y++) {
    const off = ((oy + y) * W + ox) * 3;
    savedBg.set(buf.subarray(off, off + bw * 3), y * bw * 3);
  }
  drawGear(236, 326, 25, 20, 14, 0.15, BRASS_HI, BRASS_SH, 1.6, 5, NAVY_DK, true);
  drawGear(278, 318, 21.5, 17, 12, 0.42, BRASS_SPEC, BRASS_MID, 1.6, 4, NAVY_DK, false);
  drawGear(318, 327, 26.5, 21.2, 15, 0.08, BRASS_HI, BRASS_SH, 1.6, 5, NAVY_DK, true);
  drawGear(362, 317, 20.5, 16.2, 12, 0.30, BRASS_SPEC, BRASS_MID, 1.6, 4, NAVY_DK, true);
  const cx = (gx0 + gx1) * 0.5;
  const cy = (gy0 + gy1) * 0.5;
  const hw = (gx1 - gx0) * 0.5;
  const hh = (gy1 - gy0) * 0.5;
  for (let y = 0; y < bh; y++) {
    const py = (oy + y + 0.5) / SS;
    let idx = ((oy + y) * W + ox) * 3;
    let sIdx = y * bw * 3;
    for (let x = 0; x < bw; x++) {
      const px = (ox + x + 0.5) / SS;
      if (sdRoundRect(px, py, cx, cy, hw, hh, 8) > 0) {
        buf[idx] = savedBg[sIdx];
        buf[idx + 1] = savedBg[sIdx + 1];
        buf[idx + 2] = savedBg[sIdx + 2];
      }
      idx += 3;
      sIdx += 3;
    }
  }
  strokeRoundRect(gx0, gy0, gx1, gy1, 8, 4.0, BRASS_MID);
  strokeRoundRect(gx0 - 1.4, gy0 - 1.4, gx1 + 1.4, gy1 + 1.4, 9, 2.2, INK);
  strokeRoundRect(gx0 + 1.7, gy0 + 1.7, gx1 - 1.7, gy1 - 1.7, 6.5, 1.4, INK);

  // ---- GIANT ILLUMINATED ASTRONOMICAL CLOCK DIAL (cx=300, cy=230, R=62 — zero collisions!) ----
  const dcx = 300;
  const dcy = 230;
  const dR = 62;

  drawAdditiveGlow(dcx, dcy, dR + 28, AMB_HI, 0.24, 2.2);
  fillCircle(dcx + 2, dcy + 3.5, dR + 3.2, INK_DEEP, 0.42);
  fillCircle(dcx, dcy, dR + 2.8, INK);
  fillRingShaded(dcx, dcy, dR - 7.5, dR + 1.6, BRASS_SPEC, BRASS_MID, BRASS_SH);
  strokeCircle(dcx, dcy, dR + 1.6, 2.4, INK);
  strokeCircle(dcx, dcy, dR - 7.5, 1.7, INK);

  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    const bx = dcx + Math.cos(a) * (dR - 3.0);
    const by = dcy + Math.sin(a) * (dR - 3.0);
    fillCircle(bx, by, 1.6, BRASS_DK);
    fillCircle(bx - 0.35, by - 0.35, 0.8, BRASS_SPEC);
  }

  const faceR = dR - 8;
  fillCircleGradR(dcx, dcy, faceR, IVORY_HI, IVORY_SH, dcx - 10, dcy - 14);
  strokeCircle(dcx, dcy, faceR - 3.5, 1.0, BRASS_SH, 0.45);
  strokeCircle(dcx, dcy, faceR - 12.5, 1.0, BRASS_SH, 0.42);

  // Raised & compact Cobalt Moon-Phase Sub-Aperture (mpCy=203, mpR=11.2, bottom bezel=216.2)
  const mpCx = dcx;
  const mpCy = 203;
  const mpR = 11.2;
  fillCircle(mpCx, mpCy, mpR + 1.9, BRASS_MID);
  strokeCircle(mpCx, mpCy, mpR + 1.9, 1.4, INK);
  fillCircleGradR(mpCx, mpCy, mpR, NAVY_HI, NAVY_DK, mpCx, mpCy - 3);
  fillCircle(mpCx - 1.4, mpCy + 0.8, 5.7, BRASS_SPEC);
  fillCircle(mpCx + 2.0, mpCy - 1.0, 5.3, NAVY_MID);
  const mStars: readonly Pt[] = [[mpCx + 5.8, mpCy - 4], [mpCx + 7.0, mpCy + 3.8], [mpCx - 6.2, mpCy - 4.8]];
  for (const [sx, sy] of mStars) {
    fillCapsule(sx - 1.5, sy, sx + 1.5, sy, 0.75, BRASS_SPEC);
    fillCapsule(sx, sy - 1.5, sx, sy + 1.5, 0.75, BRASS_SPEC);
  }
  strokeCircle(mpCx, mpCy, mpR, 1.2, INK);

  // Lowered Inner Skeleton Brass Gear Cutaway (cy=248, rOuter=15.5, 16px clear below moon-phase!)
  drawGear(dcx, 248, 15.5, 12.6, 14, 0.1, BRASS_HI, BRASS_MID, 1.0, 4, IVORY_MID, false);
  fillCircle(dcx, 248, 8.2, IVORY_HI, 0.88);
  strokeCircle(dcx, 248, 13.5, 0.9, BRASS_SH, 0.45);

  // 60 Crisp Minute Ticks & 12 Bold Hour Batons
  for (let i = 0; i < 60; i++) {
    const a = (i * Math.PI) / 30 - Math.PI / 2;
    const isHour = i % 5 === 0;
    const isCard = i % 15 === 0;
    if (isCard) {
      const rTip = faceR - 12.5;
      const rBase = faceR - 3.2;
      const px = -Math.sin(a);
      const py = Math.cos(a);
      const hw = 2.6;
      const pts: Pt[] = [
        [dcx + Math.cos(a) * rTip, dcy + Math.sin(a) * rTip],
        [dcx + Math.cos(a) * (rBase - 2.6) + px * hw, dcy + Math.sin(a) * (rBase - 2.6) + py * hw],
        [dcx + Math.cos(a) * rBase, dcy + Math.sin(a) * rBase],
        [dcx + Math.cos(a) * (rBase - 2.6) - px * hw, dcy + Math.sin(a) * (rBase - 2.6) - py * hw],
      ];
      fillPolygon(pts, NAVY_MID);
      strokePolyline(pts, 0.75, INK, 1, true);
    } else if (isHour) {
      fillCapsule(
        dcx + Math.cos(a) * (faceR - 10.6),
        dcy + Math.sin(a) * (faceR - 10.6),
        dcx + Math.cos(a) * (faceR - 3.6),
        dcy + Math.sin(a) * (faceR - 3.6),
        2.9,
        NAVY_MID
      );
    } else {
      fillCapsule(
        dcx + Math.cos(a) * (faceR - 6.8),
        dcy + Math.sin(a) * (faceR - 6.8),
        dcx + Math.cos(a) * (faceR - 3.8),
        dcy + Math.sin(a) * (faceR - 3.8),
        1.0,
        INK,
        0.78
      );
    }
  }

  // Bold Vermilion-Red Spade Hands at wide open 10:10 (>= 7px clear of moon-phase bezel!)
  const drawSpadeHand = (angleDeg: number, len: number, tail: number, baseW: number, spadeR: number): void => {
    const a = (angleDeg * Math.PI) / 180;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const px = -sa;
    const py = ca;
    const tipX = dcx + ca * len;
    const tipY = dcy + sa * len;
    const tailX = dcx - ca * tail;
    const tailY = dcy - sa * tail;
    const sCx = dcx + ca * (len * 0.68);
    const sCy = dcy + sa * (len * 0.68);

    const shX = 1.4;
    const shY = 2.1;
    fillCapsule(tailX + shX, tailY + shY, tipX + shX, tipY + shY, baseW + 1.5, INK, 0.24);
    fillCircle(sCx + shX, sCy + shY, spadeR + 0.9, INK, 0.24);

    const shaft: Pt[] = [
      [tailX + px * baseW * 0.62, tailY + py * baseW * 0.62],
      [tipX + px * 0.55, tipY + py * 0.55],
      [tipX - px * 0.55, tipY - py * 0.55],
      [tailX - px * baseW * 0.62, tailY - py * baseW * 0.62],
    ];
    fillPolygon(shaft, INK);
    strokePolyline(shaft, 1.6, INK, 1, true);
    fillCircle(sCx, sCy, spadeR + 1.4, INK);

    fillCapsule(tailX, tailY, tipX, tipY, baseW, VERM_MID);
    fillCircleGradR(sCx, sCy, spadeR, VERM_HI, VERM_DK, sCx - 1.2, sCy - 1.2);
    fillCapsule(
      tailX,
      tailY,
      dcx + ca * (len * 0.90),
      dcy + sa * (len * 0.90),
      baseW * 0.38,
      VERM_HI,
      0.85
    );
    fillCircle(sCx, sCy, spadeR * 0.40, IVORY_HI);
  };

  drawSpadeHand(-153, 34, 11, 3.4, 4.8); // Hour hand wide-open ~10:06
  drawSpadeHand(-26, 46, 13, 3.0, 4.2);  // Minute hand ~10:11

  // Boldened gold sweep-second hand pointing ~26s with counterweight ring
  const secA = (130 * Math.PI) / 180;
  const secTailX = dcx - Math.cos(secA) * 14;
  const secTailY = dcy - Math.sin(secA) * 14;
  fillCapsule(
    secTailX,
    secTailY,
    dcx + Math.cos(secA) * 47,
    dcy + Math.sin(secA) * 47,
    2.7,
    INK
  );
  fillCapsule(
    secTailX,
    secTailY,
    dcx + Math.cos(secA) * 47,
    dcy + Math.sin(secA) * 47,
    1.5,
    BRASS_HI
  );
  fillCircle(secTailX, secTailY, 3.2, INK);
  fillCircle(secTailX, secTailY, 1.9, BRASS_HI);

  // Gleaming domed brass center cap with ruby jewel
  fillCircle(dcx, dcy, 6.2, INK);
  fillCircleGradR(dcx, dcy, 4.7, BRASS_SPEC, BRASS_SH, dcx - 1.5, dcy - 1.5);
  fillCircle(dcx, dcy, 2.3, RUBY);
  fillCircle(dcx - 0.7, dcy - 0.7, 0.85, RUBY_HI);

  // Delicate curved crystal glass reflection arc across upper-left of giant dial
  const dialGlint = arcPts(dcx, dcy, faceR - 9.5, faceR - 9.5, -152, -108, 14);
  strokePolyline(dialGlint, 4.8, IVORY_HI, 0.28);
  const dialGlint2 = arcPts(dcx, dcy, faceR - 9.5, faceR - 9.5, -96, -86, 6);
  strokePolyline(dialGlint2, 3.5, IVORY_HI, 0.20);
}

// 5. Main Fascia Sign ("CLOCKWORKS")
function drawFasciaSign(): void {
  // Cast overhang shadow from upper cornice
  fillRect(88, 353, 512, 358, INK_DEEP, 0.45);
  // Top projecting brass-and-limestone cornice molding
  fillRoundRect(82, 342, 518, 354, 2.5, LIME_LIT);
  fillRect(84, 343.5, 516, 347, LIME_HI, 0.85);
  fillRect(84, 350, 516, 353, LIME_SH, 0.8);
  strokeRoundRect(82, 342, 518, 354, 2.5, 2.7, INK);
  // Thin brass drip strip
  fillRect(86, 350.5, 514, 354, BRASS_MID);
  strokeRoundRect(86, 350.5, 514, 354, 1, 1.5, INK);

  // Prussian-navy enamel sign panel (y=354..414, 60px tall!)
  fillRectGradV(94, 354, 506, 414, NAVY_HI, NAVY_DK);
  // Subtle horizontal enameled gloss highlight band
  fillRect(96, 355, 504, 376, hex("#3D74A6"), 0.14);
  strokeRoundRect(94, 354, 506, 414, 2, 2.7, INK);

  // Double brass pinstripe framing inner enamel field
  strokeRoundRect(101, 359, 499, 409, 3, 2.2, BRASS_HI);
  strokeRoundRect(105, 362.5, 495, 405.5, 2, 0.9, BRASS_SH, 0.85);
  // Tiny corner brass rivets
  const rivets: readonly Pt[] = [[108, 365.5], [492, 365.5], [108, 402.5], [492, 402.5]];
  for (const [rx, ry] of rivets) {
    fillCircle(rx, ry, 2.0, BRASS_DK);
    fillCircle(rx - 0.5, ry - 0.5, 1.0, BRASS_SPEC);
  }

  // HUGE, bold gilded chiseled vector lettering: CLOCKWORKS (capHCenter=28.5, painted height=34.1px)
  drawGoldVectorText("CLOCKWORKS", 300, 384, 28.5, 5.6, 7.4);

  // Lower fascia ledge framing ground floor
  fillRoundRect(88, 414, 512, 424, 2, LIME_LIT);
  fillRect(90, 415.5, 510, 418, LIME_HI, 0.75);
  fillRect(90, 420.5, 510, 423.5, LIME_SH, 0.85);
  strokeRoundRect(88, 414, 512, 424, 2, 2.7, INK);
}

// 6. Ground Floor Limestone Facade, Glowing Display Vitrine & Horological Wares
function drawGroundFloor(): void {
  // ---- Main Dressed Limestone Wall Body ----
  fillRectGradH(96, 424, 504, 690, LIME_LIT, LIME_MID);
  // Deep shadow cast beneath fascia ledge
  fillRect(96, 424, 504, 434, LIME_DK, 0.42);
  // Subtle horizontal ashlar masonry joints
  for (let y = 446; y < 688; y += 26) {
    fillCapsule(97, y, 503, y, 1.0, LIME_DK, 0.30);
    fillCapsule(97, y + 1.2, 503, y + 1.2, 0.8, LIME_HI, 0.32);
  }
  strokeRoundRect(96, 424, 504, 690, 1, 2.7, INK);

  // ---- Ground-Floor Display Vitrine (x = 120..362, y = 432..650) ----
  const vx0 = 120;
  const vy0 = 432;
  const vx1 = 362;
  const vy1 = 650;

  // Outer brass & dark-bronze recessed window surround
  fillRoundRect(vx0 - 4, vy0 - 4, vx1 + 4, vy1 + 4, 3, WALNUT_DK);
  strokeRoundRect(vx0 - 4, vy0 - 4, vx1 + 4, vy1 + 4, 3, 2.2, INK);

  // Deep roasted walnut / mahogany vitrine backdrop for dramatic chiaroscuro contrast!
  fillRectGradV(vx0, vy0, vx1, vy1, MAHOG_HI, MAHOG_DK);
  // Subtle warm top glow pooled right under the lamps (NOT washing out lower brass wares!)
  drawRadialGlow(174, 486, 86, AMB_MID, 0.42, 2.1);
  drawRadialGlow(308, 486, 86, AMB_MID, 0.42, 2.1);
  drawRadialGlow(241, 496, 78, hex("#B05B1E"), 0.28, 2.2);
  // Upper transom glass bays glow slightly brighter warm amber
  fillRectGradV(vx0, vy0, vx1, 454, AMB_HI, hex("#C97524"), 0.55);
  // Recessed dark interior side shadows
  fillRect(vx0, vy0, vx0 + 9, vy1, ALCOVE_DK, 0.52);
  fillRect(vx1 - 9, vy0, vx1, vy1, ALCOVE_DK, 0.52);

  // Arched dark-wood regulator alcove framing the central swinging brass pendulum
  const alcPts: Pt[] = [
    [211, 544],
    ...arcPts(241, 488, 30, 27, 180, 360, 22),
    [271, 544],
  ];
  fillPolygon(alcPts, ALCOVE_DK, 0.85);
  strokePolyline(alcPts, 1.8, BRASS_SH, 0.72);
  // Crisp ivory graduated pendulum scale arc inside lower alcove
  strokePolyline(arcPts(241, 461, 58, 58, 72, 108, 12), 1.5, IVORY_HI, 0.55);

  // ---- Window Transom Bar (y = 454..459 — ABOVE both hanging lamps!) ----
  fillRect(vx0, 454, vx1, 459, WALNUT_DK);
  fillRect(vx0, 455.2, vx1, 456.8, BRASS_MID, 0.8);
  strokeRoundRect(vx0, 454, vx1, 459, 0, 1.4, INK);
  for (const mx of [200, 282]) {
    fillRect(mx - 2.5, vy0, mx + 2.5, 454, WALNUT_DK);
    strokeRoundRect(mx - 2.5, vy0, mx + 2.5, 454, 0, 1.2, INK);
  }

  // Hanging interior warm opal pendant lamps cleanly BELOW transom bar AND above both upper wares!
  for (const lx of [166, 318]) {
    // Soft downward warm light cone onto upper wares
    const conePts: Pt[] = [[lx - 8, 470], [lx + 8, 470], [lx + 42, 544], [lx - 42, 544]];
    fillPolygon(conePts, AMB_HI, 0.14, AMB_HI, hex("#7A3810"));
    fillCapsule(lx, 459, lx, 463.5, 1.8, IRON_DK);
    const shade: Pt[] = [[lx - 11.5, 469], [lx + 11.5, 469], [lx + 4.2, 463], [lx - 4.2, 463]];
    fillPolygon(shade, BRASS_MID, 1, BRASS_HI, BRASS_SH);
    strokePolyline(shade, 1.4, INK, 1, true);
    fillCircle(lx, 471, 4.6, AMB_CORE);
    strokeCircle(lx, 471, 4.6, 0.85, BRASS_HI, 0.72);
    drawAdditiveGlow(lx, 472, 26, AMB_CORE, 0.24, 2.3);
  }

  // ---- Upper Shelf (y = 544..552, top surface 544) ----
  fillRect(vx0 + 6, 544, vx1 - 6, 550, WALNUT);
  fillRect(vx0 + 6, 544, vx1 - 6, 546.5, BRASS_HI);
  fillRect(vx0 + 6, 550, vx1 - 6, 554, WALNUT_DK);
  strokeRoundRect(vx0 + 6, 544, vx1 - 6, 552, 1, 1.6, INK);

  // ---- Upper Row Non-Redundant Hero Wares (sits solidly on shelf y = 544!) ----

  // 1) Center: Swinging Golden Brass Pendulum (hung cleanly from brass hook at y=461)
  const pPivotX = 241;
  const pPivotY = 461;
  const pAng = (12 * Math.PI) / 180;
  const pLen = 58;
  const bobX = pPivotX + Math.sin(pAng) * pLen;
  const bobY = pPivotY + Math.cos(pAng) * pLen;
  fillCircle(pPivotX, pPivotY, 4.0, INK);
  fillCircle(pPivotX, pPivotY, 2.5, BRASS_HI);
  strokePolyline(arcPts(pPivotX, pPivotY, pLen + 2, pLen + 2, 102, 114, 8), 1.4, IVORY_HI, 0.50);
  strokePolyline(arcPts(pPivotX, pPivotY, pLen + 2, pLen + 2, 66, 78, 8), 1.4, IVORY_HI, 0.50);
  fillCapsule(pPivotX, pPivotY, bobX, bobY, 3.8, INK);
  fillCapsule(pPivotX, pPivotY, bobX, bobY, 1.9, BRASS_HI);
  fillCircle(bobX + 2.0, bobY + 2.5, 17.0, ALCOVE_DK, 0.55);
  fillCircle(bobX, bobY, 17.2, INK);
  fillCircleGradR(bobX, bobY, 15.3, BRASS_SPEC, BRASS_SH, bobX - 5, bobY - 5);
  strokeCircle(bobX, bobY, 11.2, 1.2, BRASS_DK, 0.65);
  strokePolyline(arcPts(bobX, bobY, 9.2, 9.2, -155, -90, 10), 2.5, IVORY_HI, 0.78);
  fillCircle(bobX, bobY, 2.8, BRASS_DK);

  // 2) Upper-Left: Rectangular Beveled Brass & Cobalt Carriage/Mantel Clock (breaks round repetition!)
  const ccX = 166;
  const ccTop = 492;
  const ccBot = 539;
  const ccW = 24; // 48px wide
  // Crisp contact shadow on shelf
  fillEllipse(ccX, 543.5, 28, 3.5, ALCOVE_DK, 0.62);
  // Turned brass bun feet resting on y=544
  for (const s of [-1, 1]) {
    fillRoundRect(ccX + s * 17 - 5, 538, ccX + s * 17 + 5, 544, 2, BRASS_MID);
    strokeRoundRect(ccX + s * 17 - 5, 538, ccX + s * 17 + 5, 544, 2, 1.5, INK);
  }
  // Curved brass carrying handle arched over roof
  const cHandle = sampleQuad([ccX - 11, ccTop - 1], [ccX, ccTop - 16], [ccX + 11, ccTop - 1], 14);
  strokePolyline(cHandle, 4.4, INK);
  strokePolyline(cHandle, 2.2, BRASS_HI);
  // Stepped brass roof cap
  fillRoundRect(ccX - ccW - 2, ccTop - 2, ccX + ccW + 2, ccTop + 4, 2, BRASS_HI);
  strokeRoundRect(ccX - ccW - 2, ccTop - 2, ccX + ccW + 2, ccTop + 4, 2, 1.8, INK);
  // Main rectangular brushed brass case + deep cobalt enamel face plate
  fillRoundRectGradV(ccX - ccW, ccTop + 4, ccX + ccW, ccBot, 3, BRASS_SPEC, BRASS_SH);
  strokeRoundRect(ccX - ccW, ccTop + 4, ccX + ccW, ccBot, 3, 2.0, INK);
  fillRoundRectGradV(ccX - ccW + 6, ccTop + 9, ccX + ccW - 6, ccBot - 5, 2, NAVY_HI, NAVY_DK);
  strokeRoundRect(ccX - ccW + 6, ccTop + 9, ccX + ccW - 6, ccBot - 5, 2, 1.5, INK);
  // Corner brass pillar columns
  for (const px of [ccX - ccW + 2.5, ccX + ccW - 2.5]) {
    fillCapsule(px, ccTop + 6, px, ccBot - 2, 3.0, BRASS_HI);
    fillCapsule(px - 0.8, ccTop + 6, px - 0.8, ccBot - 2, 1.0, BRASS_SPEC, 0.7);
  }
  // Bright ivory round clock dial nestled cleanly inside cobalt plate
  drawMiniDial(ccX, (ccTop + 4 + ccBot) * 0.5, 13.5, -150, -28, 1.3, true);
  // Stepped brass base plinth
  fillRoundRect(ccX - ccW - 2, ccBot - 3, ccX + ccW + 2, ccBot + 2, 1.5, BRASS_MID);
  strokeRoundRect(ccX - ccW - 2, ccBot - 3, ccX + ccW + 2, ccBot + 2, 1.5, 1.7, INK);

  // 3) Upper-Right: Enlarged Ornate Brass-and-Glass Hourglass (resting cleanly on y=544, clear below pendant lamp!)
  const hgX = 318;
  const hgTop = 483;
  const hgBot = 544;
  const hgMid = (hgTop + hgBot) * 0.5;
  fillEllipse(hgX, 543.5, 26, 3.5, ALCOVE_DK, 0.62);
  const hgGlass: Pt[] = [
    [hgX - 18.5, hgTop + 7],
    ...sampleCubic([hgX - 18.5, hgTop + 7], [hgX - 21, hgMid - 9], [hgX - 5.5, hgMid - 3], [hgX - 2.8, hgMid], 12),
    ...sampleCubic([hgX - 2.8, hgMid], [hgX - 5.5, hgMid + 3], [hgX - 21, hgMid + 9], [hgX - 18.5, hgBot - 7], 12),
    [hgX + 18.5, hgBot - 7],
    ...sampleCubic([hgX + 18.5, hgBot - 7], [hgX + 21, hgMid + 9], [hgX + 5.5, hgMid + 3], [hgX + 2.8, hgMid], 12),
    ...sampleCubic([hgX + 2.8, hgMid], [hgX + 5.5, hgMid - 3], [hgX + 21, hgMid - 9], [hgX + 18.5, hgTop + 7], 12),
  ];
  fillPolygon(hgGlass, GLASS_TINT, 0.42);
  fillPolygon(
    [[hgX - 14.5, hgTop + 20], [hgX + 14.5, hgTop + 20], [hgX + 2.2, hgMid - 1], [hgX - 2.2, hgMid - 1]],
    AMB_HI,
    1,
    BRASS_SPEC,
    AMB_MID
  );
  fillCapsule(hgX, hgMid - 1, hgX, hgBot - 17, 2.2, AMB_CORE);
  fillPolygon(
    [[hgX - 16.5, hgBot - 7], [hgX - 2.4, hgBot - 24], [hgX + 2.4, hgBot - 24], [hgX + 16.5, hgBot - 7]],
    AMB_MID,
    1,
    BRASS_HI,
    hex("#C96F12")
  );
  strokePolyline(hgGlass, 1.7, INK, 1, true);
  strokePolyline([[hgX - 13, hgTop + 13], [hgX - 13, hgTop + 22], [hgX - 6.5, hgMid - 6]], 2.0, IVORY_HI, 0.72);
  for (const px of [hgX - 20.5, hgX + 20.5]) {
    fillCapsule(px, hgTop + 5, px, hgBot - 5, 4.4, INK);
    fillCapsule(px, hgTop + 5, px, hgBot - 5, 2.4, BRASS_HI);
  }
  fillRoundRect(hgX - 25, hgTop, hgX + 25, hgTop + 7.5, 2.5, BRASS_MID);
  fillRect(hgX - 23, hgTop + 1.2, hgX + 16, hgTop + 3.4, BRASS_SPEC, 0.7);
  strokeRoundRect(hgX - 25, hgTop, hgX + 25, hgTop + 7.5, 2.5, 1.9, INK);
  fillRoundRect(hgX - 25, hgBot - 7.5, hgX + 25, hgBot, 2.5, BRASS_MID);
  fillRect(hgX - 23, hgBot - 6.2, hgX + 16, hgBot - 4.0, BRASS_SPEC, 0.7);
  strokeRoundRect(hgX - 25, hgBot - 7.5, hgX + 25, hgBot, 2.5, 1.9, INK);

  // ---- Lower Velvet-Lined Display Plinth (y = 634..650) ----
  fillRect(vx0, 634, vx1, 650, VELVET_DK);
  fillRect(vx0 + 2, 634, vx1 - 2, 640.5, VELVET);
  fillCapsule(vx0 + 2, 641, vx1 - 2, 641, 1.7, BRASS_HI);
  fillCapsule(vx0, 634, vx1, 634, 1.8, INK);

  // ---- Lower Row Enlarged Hero Wares (with crisp contact shadows on crimson velvet y=634!) ----

  // 4) Lower-Left: Enlarged Twin-Bell Brass Table Alarm Clock
  const acX = 164;
  const acY = 602;
  const acR = 24.5;
  fillEllipse(acX, 633.5, 24, 3.8, ALCOVE_DK, 0.65);
  for (const s of [-1, 1]) {
    fillCapsule(acX + s * 11, acY + 18, acX + s * 17.5, 633, 6.4, INK);
    fillCapsule(acX + s * 11, acY + 18, acX + s * 17.5, 633, 3.4, BRASS_MID);
    const bCx = acX + s * 17;
    const bCy = acY - 23.5;
    const bell: Pt[] = [
      rotatePt(bCx - 9.5, bCy + 4, bCx, bCy, s * 0.46),
      ...arcPts(0, 4, 9.5, 9, -180, 0, 12).map(([x, y]) => rotatePt(bCx + x, bCy + y, bCx, bCy, s * 0.46)),
      rotatePt(bCx + 9.5, bCy + 4, bCx, bCy, s * 0.46),
    ];
    fillPolygon(bell, BRASS_HI, 1, BRASS_SPEC, BRASS_SH);
    strokePolyline(bell, 1.7, INK, 1, true);
  }
  strokePolyline([[acX - 11, acY - 26], [acX - 11, acY - 33], [acX + 11, acY - 33], [acX + 11, acY - 26]], 3.8, INK);
  strokePolyline([[acX - 11, acY - 26], [acX - 11, acY - 33], [acX + 11, acY - 33], [acX + 11, acY - 26]], 1.7, BRASS_HI);
  fillRingShaded(acX, acY, acR - 5.2, acR + 1, BRASS_SPEC, BRASS_MID, BRASS_SH);
  strokeCircle(acX, acY, acR + 1, 2.2, INK);
  drawMiniDial(acX, acY, acR - 5.3, -150, -28, 1.4, true);

  // 5) Lower-Center: Enlarged Glass-Domed Skeleton Chronometer (resting cleanly on y=634!)
  const dcX = 241;
  const jarW = 29;
  const jarBaseY = 624;
  const jarTopY = 580;
  fillEllipse(dcX, 633.5, 35, 3.8, ALCOVE_DK, 0.65);
  fillRoundRect(dcX - 33, jarBaseY, dcX + 33, 634, 3, WALNUT);
  fillRect(dcX - 30, jarBaseY + 1.5, dcX + 22, jarBaseY + 4, hex("#8B5733"), 0.55);
  strokeRoundRect(dcX - 33, jarBaseY, dcX + 33, 634, 3, 2.0, INK);
  const jarPts: Pt[] = [
    [dcX - jarW, jarBaseY],
    ...arcPts(dcX, jarTopY, jarW, jarW, 180, 360, 24),
    [dcX + jarW, jarBaseY],
  ];
  fillPolygon(jarPts, GLASS_TINT, 0.34);
  fillPolygon([[dcX - 16, jarBaseY], [dcX - 10, jarTopY + 10], [dcX + 10, jarTopY + 10], [dcX + 16, jarBaseY]], BRASS_SH, 0.78);
  drawGear(dcX - 7.5, jarTopY + 26, 12.5, 10.0, 10, 0.2, BRASS_SPEC, BRASS_MID, 1.15, 4, ALCOVE_DK, true);
  drawGear(dcX + 9.5, jarTopY + 18, 10.5, 8.4, 9, 0.45, BRASS_HI, BRASS_SH, 1.15, 3, ALCOVE_DK, false);
  fillRingShaded(dcX, jarTopY + 5, 10.2, 13.0, BRASS_SPEC, BRASS_MID, BRASS_SH);
  strokeCircle(dcX, jarTopY + 5, 13.0, 1.4, INK);
  drawMiniDial(dcX, jarTopY + 5, 10.0, -150, -28, 1.0, false);
  strokePolyline(jarPts, 2.0, INK, 1, true);
  strokePolyline([[dcX - 21.5, jarBaseY - 6], [dcX - 21.5, jarTopY + 2], ...arcPts(dcX, jarTopY, 21.5, 21.5, 182, 234, 10)], 3.0, IVORY_HI, 0.7);

  // 6) Lower-Right: Enlarged Cobalt-Bezel Pocket Watch on Velvet Cushion + Draping Gold Chain
  const pw2X = 320;
  const pw2Y = 602;
  const pw2R = 23;
  fillEllipse(pw2X, 633.5, 29, 3.8, ALCOVE_DK, 0.65);
  fillRoundRect(pw2X - 26, 617, pw2X + 26, 634, 6, VELVET);
  strokeRoundRect(pw2X - 26, 617, pw2X + 26, 634, 6, 1.8, INK);
  strokeCircle(pw2X, 572, 6.0, 3.9, INK);
  strokeCircle(pw2X, 572, 6.0, 1.9, BRASS_HI);
  fillRoundRect(pw2X - 4.4, 575, pw2X + 4.4, 581, 1.5, BRASS_MID);
  strokeRoundRect(pw2X - 4.4, 575, pw2X + 4.4, 581, 1.5, 1.6, INK);
  const chain = sampleQuad([pw2X + 5, 573], [pw2X + 36, 594], [pw2X + 29, 630], 18);
  strokePolyline(chain, 3.6, INK);
  strokePolyline(chain, 1.8, BRASS_HI);
  fillRingShaded(pw2X, pw2Y, pw2R - 3.2, pw2R + 1.4, BRASS_SPEC, BRASS_MID, BRASS_SH);
  strokeCircle(pw2X, pw2Y, pw2R + 1.4, 2.0, INK);
  fillRing(pw2X, pw2Y, pw2R - 6.2, pw2R - 3.0, NAVY_HI);
  drawMiniDial(pw2X, pw2Y, pw2R - 6.2, -150, -28, 1.3, true);

  // Subtle diagonal cyan-white glass reflection streaks
  const g1: Pt[] = [[142, vy1 - 2], [202, 460], [218, 460], [158, vy1 - 2]];
  const g2: Pt[] = [[268, vy1 - 2], [332, 460], [340, 460], [276, vy1 - 2]];
  fillPolygon(g1, GLASS_TINT, 0.10);
  fillPolygon(g2, GLASS_TINT, 0.07);
  strokeRoundRect(vx0, vy0, vx1, vy1, 1, 2.6, INK);

  // ---- Panelled Stallriser Below Vitrine (y = 652..688) ----
  fillRectGradV(118, 650, 364, 658, LIME_HI, LIME_SH);
  strokeRoundRect(118, 650, 364, 658, 1.5, 2.2, INK);
  fillRectGradV(118, 658, 364, 688, TEAL_HI, TEAL_DK);
  strokeRoundRect(118, 658, 364, 688, 1, 2.2, INK);
  // 3 crisp recessed peacock-teal wainscot panels with brass diamond bosses
  for (let i = 0; i < 3; i++) {
    const px0 = 126 + i * 78;
    const px1 = px0 + 70;
    fillRoundRect(px0, 663, px1, 683, 2, TEAL_SH);
    strokeRoundRect(px0, 663, px1, 683, 2, 1.6, INK);
    strokeRoundRect(px0 + 3, 666, px1 - 3, 680, 1.2, 0.9, TEAL_HI, 0.55);
    const dx = (px0 + px1) * 0.5;
    fillPolygon([[dx, 669], [dx + 4.5, 673], [dx, 677], [dx - 4.5, 673]], BRASS_MID);
    strokePolyline([[dx, 669], [dx + 4.5, 673], [dx, 677], [dx - 4.5, 673]], 1.0, INK, 1, true);
  }
}

// 7. Recessed Arched Shop Door & HUGE Door Number "42"
function drawDoorAndNumber42(): void {
  const dcx = 432;
  const dx0 = 382;
  const dx1 = 482;
  const archSpringY = 496;
  const archRx = 50;
  const archRy = 66; // Arch apex at y = 430 — clean 6px limestone margin below fascia!

  // Recessed arched door reveal surround
  const archOuter: Pt[] = [
    [dx0, 690],
    [dx0, archSpringY],
    ...arcPts(dcx, archSpringY, archRx, archRy, 180, 360, 28),
    [dx1, 690],
  ];
  fillPolygon(archOuter, LIME_SH);
  strokePolyline(archOuter, 2.8, INK, 1, true);

  // ---- Spacious Arched Transom Fanlight & "42" Oval Plaque (zero keystone collision!) ----
  const fanRx = 44;
  const fanRy = 58;
  const fanPts: Pt[] = [
    [dcx - fanRx, archSpringY],
    ...arcPts(dcx, archSpringY, fanRx, fanRy, 180, 360, 26),
    [dcx + fanRx, archSpringY],
  ];
  fillPolygon(fanPts, NAVY_DK, 1, NAVY_HI, NAVY_DK);
  for (let i = 1; i < 8; i++) {
    const a = Math.PI + (Math.PI * i) / 8;
    fillCapsule(
      dcx,
      archSpringY - 4,
      dcx + Math.cos(a) * fanRx,
      archSpringY + Math.sin(a) * fanRy,
      1.5,
      BRASS_MID,
      0.72
    );
  }
  strokePolyline(fanPts, 2.2, BRASS_HI, 1, true);
  strokePolyline(fanPts, 1.4, INK, 1, true);

  // Centered oval brass-rimmed cobalt plaque holding bold chiseled cream-gold "42"
  const pCx = dcx;
  const pCy = 470;
  const pRx = 37;
  const pRy = 22;
  fillEllipse(pCx, pCy + 1.5, pRx + 3, pRy + 3, INK_DEEP, 0.55);
  fillEllipse(pCx, pCy, pRx + 3, pRy + 3, BRASS_MID);
  strokeEllipse(pCx, pCy, pRx + 3, pRy + 3, 2.0, INK);
  fillEllipse(pCx, pCy, pRx, pRy, NAVY_MID);
  fillEllipse(pCx, pCy - 3, pRx - 3, pRy - 6, NAVY_HI, 0.5);
  strokeEllipse(pCx, pCy, pRx - 2.5, pRy - 2.5, 1.1, BRASS_SPEC, 0.65);

  drawGoldVectorText("42", pCx, pCy + 0.5, 22.8, 5.2, 5.2);

  // ---- Transom Divider Lintel ----
  fillRoundRect(dx0 + 2, archSpringY, dx1 - 2, archSpringY + 8, 1, WALNUT_DK);
  fillRect(dx0 + 4, archSpringY + 1.5, dx1 - 4, archSpringY + 3.8, BRASS_MID, 0.78);
  strokeRoundRect(dx0 + 2, archSpringY, dx1 - 2, archSpringY + 8, 1, 2.0, INK);

  // ---- Arched Shop Door Leaf (x = 390..474, y = 504..684) ----
  const lx0 = 390;
  const lx1 = 474;
  const ly0 = 504;
  const ly1 = 684;
  fillRectGradV(lx0, ly0, lx1, ly1, TEAL_HI, TEAL_DK);
  fillRect(lx0, ly0, lx0 + 5, ly1, INK_DEEP, 0.25);
  fillRect(lx1 - 5, ly0, lx1, ly1, INK_DEEP, 0.25);
  strokeRoundRect(lx0, ly0, lx1, ly1, 1, 2.4, INK);

  // Arched-top glowing amber door glass pane with slender brass clock-crosshair muntins!
  const gx0 = 404;
  const gx1 = 460;
  const gySpring = 538;
  const gyBot = 586;
  const gArchPts: Pt[] = [
    [gx0, gyBot],
    [gx0, gySpring],
    ...arcPts(dcx, gySpring, 28, 22, 180, 360, 22),
    [gx1, gyBot],
  ];
  fillPolygon(gArchPts, AMB_HI, 1, AMB_CORE, AMB_SH);
  drawRadialGlow(dcx, 548, 38, AMB_CORE, 0.65, 1.9);
  // Diagonal glass reflection streak inside arched pane
  fillPolygon([[412, gyBot - 1], [440, gySpring - 14], [448, gySpring - 11], [420, gyBot - 1]], GLASS_TINT, 0.16);
  // Slender brass clock-crosshair muntins + central ring
  fillCapsule(dcx, gySpring - 21, dcx, gyBot, 1.8, BRASS_HI);
  fillCapsule(gx0 + 1, 554, gx1 - 1, 554, 1.8, BRASS_HI);
  strokeCircle(dcx, 554, 10.5, 1.8, BRASS_HI);
  strokeCircle(dcx, 554, 10.5, 0.9, INK, 0.65);
  strokePolyline(gArchPts, 2.8, BRASS_MID, 1, true);
  strokePolyline(gArchPts, 1.6, INK, 1, true);

  // Recessed lower wainscot door panel with brass clock-gear medallion!
  fillRoundRect(404, 600, 460, 670, 2, TEAL_SH);
  strokeRoundRect(404, 600, 460, 670, 2, 2.0, INK);
  strokeRoundRect(408, 604, 456, 666, 1.5, 1.0, TEAL_HI, 0.55);
  drawGear(dcx, 635, 15.5, 12.2, 10, 0.3, BRASS_HI, BRASS_SH, 1.2, 4, TEAL_SH, true);

  // Upgraded brass clock-hand / winding-key door pull handle on left stile
  const hx = 398;
  const hy = 588;
  // Escutcheon backing plate
  fillRoundRect(hx - 4.2, hy - 14, hx + 4.2, hy + 20, 4, BRASS_SH);
  strokeRoundRect(hx - 4.2, hy - 14, hx + 4.2, hy + 20, 4, 1.4, INK);
  // Winding-key bow handle top
  strokeCircle(hx, hy - 8, 4.6, 3.0, INK);
  strokeCircle(hx, hy - 8, 4.6, 1.5, BRASS_SPEC);
  // Tapered brass shaft + spade tip
  fillCapsule(hx, hy - 3, hx, hy + 15, 4.2, INK);
  fillCapsule(hx, hy - 3, hx, hy + 15, 2.2, BRASS_HI);
  fillCircle(hx, hy + 15, 3.2, BRASS_SPEC);
  strokeCircle(hx, hy + 15, 3.2, 1.0, INK);

  // ---- Outer & Center Fluted Limestone Ground-Floor Pilasters with Brass Clock-Key Bow Capitals ----
  const drawGFPilaster = (px0: number, px1: number, shaded: boolean): void => {
    fillRectGradH(px0, 424, px1, 690, shaded ? LIME_LIT : LIME_HI, shaded ? LIME_DK : LIME_SH);
    const mid = (px0 + px1) * 0.5;
    fillCapsule(mid - 3.8, 438, mid - 3.8, 678, 2.0, LIME_DK, 0.48);
    fillCapsule(mid + 3.8, 438, mid + 3.8, 678, 2.0, LIME_DK, 0.48);
    fillCapsule(mid - 4.8, 438, mid - 4.8, 678, 0.9, LIME_HI, shaded ? 0.35 : 0.62);
    strokeRoundRect(px0, 424, px1, 690, 1, 2.5, INK);
    // Brass clock-key bow capital collar
    fillRoundRect(px0 - 2, 424, px1 + 2, 433, 1.5, BRASS_MID);
    strokeRoundRect(px0 - 2, 424, px1 + 2, 433, 1.5, 1.8, INK);
    const earR = Math.min(4.0, (px1 - px0) * 0.2);
    for (const s of [-1, 1]) {
      fillCircle(mid + s * (earR + 0.8), 428.5, earR, INK);
      fillCircle(mid + s * (earR + 0.8), 428.5, earR - 1.3, BRASS_HI);
      fillCircle(mid + s * (earR + 0.8), 428.5, Math.max(0.9, earR - 2.6), BRASS_DK);
    }
    fillCircle(mid, 428.5, 2.2, BRASS_SPEC);
    // Base block
    fillRoundRect(px0 - 2, 682, px1 + 2, 690, 1, shaded ? LIME_SH : LIME_MID);
    strokeRoundRect(px0 - 2, 682, px1 + 2, 690, 1, 1.8, INK);
  };
  drawGFPilaster(96, 117, false);
  drawGFPilaster(365, 382, false);
  drawGFPilaster(483, 504, true);

  // ---- Stepped Chamfered Limestone Plinth & Doorstep ----
  fillRoundRect(84, 689, 516, 704, 1.5, LIME_LIT);
  fillRect(86, 690.5, 514, 693.5, LIME_HI, 0.8);
  fillRect(86, 698, 514, 703, LIME_SH, 0.9);
  strokeRoundRect(84, 689, 516, 704, 1.5, 2.7, INK);
  // Wide doorstep threshold stone in front of door
  fillRoundRect(378, 684, 488, 694, 1, LIME_HI);
  fillRect(380, 690, 486, 693.5, LIME_SH);
  strokeRoundRect(378, 684, 488, 694, 1, 2.1, INK);
  fillRoundRect(372, 694, 494, 704, 1, LIME_LIT);
  fillRect(374, 700, 492, 703, LIME_SH);
  strokeRoundRect(372, 694, 494, 704, 1, 2.2, INK);
}

// =====================================================================
// Execute Rendering Pipeline
// =====================================================================

drawSkyAndStars();
drawPavement();
drawRoofCrown();
drawUpperClockHood();
drawFasciaSign();
drawGroundFloor();
drawDoorAndNumber42();

// ---------- 3x3 Linear-Light Box Downsample (1800x2400 -> 600x800) ----------

const raw = new Uint8Array(OUT_H * (1 + OUT_W * 3));
const scaleOut = LIN_LUT_MAX / 9;

for (let y = 0; y < OUT_H; y++) {
  const sy = y * SS;
  const r0 = sy * W * 3;
  const r1 = (sy + 1) * W * 3;
  const r2 = (sy + 2) * W * 3;
  let dst = y * (1 + OUT_W * 3) + 1;

  for (let x = 0; x < OUT_W; x++) {
    const cOff = x * SS * 3;
    const i0 = r0 + cOff;
    const i1 = r1 + cOff;
    const i2 = r2 + cOff;

    const lr =
      SRGB_TO_LIN[buf[i0]] + SRGB_TO_LIN[buf[i0 + 3]] + SRGB_TO_LIN[buf[i0 + 6]] +
      SRGB_TO_LIN[buf[i1]] + SRGB_TO_LIN[buf[i1 + 3]] + SRGB_TO_LIN[buf[i1 + 6]] +
      SRGB_TO_LIN[buf[i2]] + SRGB_TO_LIN[buf[i2 + 3]] + SRGB_TO_LIN[buf[i2 + 6]];

    const lg =
      SRGB_TO_LIN[buf[i0 + 1]] + SRGB_TO_LIN[buf[i0 + 4]] + SRGB_TO_LIN[buf[i0 + 7]] +
      SRGB_TO_LIN[buf[i1 + 1]] + SRGB_TO_LIN[buf[i1 + 4]] + SRGB_TO_LIN[buf[i1 + 7]] +
      SRGB_TO_LIN[buf[i2 + 1]] + SRGB_TO_LIN[buf[i2 + 4]] + SRGB_TO_LIN[buf[i2 + 7]];

    const lb =
      SRGB_TO_LIN[buf[i0 + 2]] + SRGB_TO_LIN[buf[i0 + 5]] + SRGB_TO_LIN[buf[i0 + 8]] +
      SRGB_TO_LIN[buf[i1 + 2]] + SRGB_TO_LIN[buf[i1 + 5]] + SRGB_TO_LIN[buf[i1 + 8]] +
      SRGB_TO_LIN[buf[i2 + 2]] + SRGB_TO_LIN[buf[i2 + 5]] + SRGB_TO_LIN[buf[i2 + 8]];

    raw[dst++] = LIN_TO_SRGB[Math.min(LIN_LUT_MAX, (lr * scaleOut + 0.5) | 0)];
    raw[dst++] = LIN_TO_SRGB[Math.min(LIN_LUT_MAX, (lg * scaleOut + 0.5) | 0)];
    raw[dst++] = LIN_TO_SRGB[Math.min(LIN_LUT_MAX, (lb * scaleOut + 0.5) | 0)];
  }
}

// ---------- Deterministic Best-of-4 PNG Filter Evaluation (DEFLATE level 9, memLevel 9) ----------

const bpp = 3;
const stride = OUT_W * bpp;
const rowSize = 1 + stride;

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodeScanlines(mode: "adaptive" | "sub" | "up" | "paeth"): Uint8Array {
  const out = new Uint8Array(OUT_H * rowSize);
  const cand = new Uint8Array(stride);
  const fixedFilter = mode === "sub" ? 1 : mode === "up" ? 2 : mode === "paeth" ? 4 : -1;

  for (let y = 0; y < OUT_H; y++) {
    const srcOff = y * rowSize + 1;
    const prevOff = (y - 1) * rowSize + 1;
    const dstRow = y * rowSize;

    if (fixedFilter >= 0) {
      out[dstRow] = fixedFilter;
      for (let i = 0; i < stride; i++) {
        const x = raw[srcOff + i];
        let pred = 0;
        if (fixedFilter === 1) {
          pred = i >= bpp ? raw[srcOff + i - bpp] : 0;
        } else if (fixedFilter === 2) {
          pred = y > 0 ? raw[prevOff + i] : 0;
        } else {
          const a = i >= bpp ? raw[srcOff + i - bpp] : 0;
          const b = y > 0 ? raw[prevOff + i] : 0;
          const c = y > 0 && i >= bpp ? raw[prevOff + i - bpp] : 0;
          pred = paethPredictor(a, b, c);
        }
        out[dstRow + 1 + i] = (x - pred) & 255;
      }
      continue;
    }

    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      let score = 0;
      for (let i = 0; i < stride; i++) {
        const x = raw[srcOff + i];
        let pred = 0;
        if (f === 1) {
          pred = i >= bpp ? raw[srcOff + i - bpp] : 0;
        } else if (f === 2) {
          pred = y > 0 ? raw[prevOff + i] : 0;
        } else if (f === 3) {
          const a = i >= bpp ? raw[srcOff + i - bpp] : 0;
          const b = y > 0 ? raw[prevOff + i] : 0;
          pred = (a + b) >> 1;
        } else if (f === 4) {
          const a = i >= bpp ? raw[srcOff + i - bpp] : 0;
          const b = y > 0 ? raw[prevOff + i] : 0;
          const c = y > 0 && i >= bpp ? raw[prevOff + i - bpp] : 0;
          pred = paethPredictor(a, b, c);
        }
        const d = (x - pred) & 255;
        cand[i] = d;
        score += d < 128 ? d : 256 - d;
      }
      if (score < bestScore) {
        bestScore = score;
        out[dstRow] = f;
        out.set(cand, dstRow + 1);
      }
    }
  }
  return out;
}

// ---------- IEEE CRC32 + Valid PNG Assembly ----------

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(typeBytes: Buffer, data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < typeBytes.length; i++) {
    c = CRC_TABLE[(c ^ typeBytes[i]) & 255] ^ (c >>> 8);
  }
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 255] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(typeBuf, data), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

const PNG_SIG = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(OUT_W, 0);
ihdr.writeUInt32BE(OUT_H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // RGB color type
ihdr[10] = 0; // deflate
ihdr[11] = 0; // adaptive filtering
ihdr[12] = 0; // non-interlaced

const filterModes: readonly ("adaptive" | "sub" | "up" | "paeth")[] = ["adaptive", "paeth", "up", "sub"];
const strategies = [zlib.constants.Z_DEFAULT_STRATEGY, zlib.constants.Z_FILTERED] as const;
let idatData: Buffer | null = null;
for (let m = 0; m < filterModes.length; m++) {
  const enc = encodeScanlines(filterModes[m]);
  for (let s = 0; s < strategies.length; s++) {
    const trial = zlib.deflateSync(enc, { level: 9, memLevel: 9, strategy: strategies[s] });
    if (idatData === null || trial.length < idatData.length) idatData = trial;
  }
}
if (idatData === null) throw new Error("PNG compression failed");
const png = Buffer.concat([
  PNG_SIG,
  makeChunk("IHDR", ihdr),
  makeChunk("IDAT", idatData),
  makeChunk("IEND", Buffer.alloc(0)),
]);

const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
