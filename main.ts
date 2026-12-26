import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// Wordless Standoff: Robot Vacuum vs. One Stubborn Sock
// 2x2 supersampled (2048x2048 -> 1024x1024) editorial gouache & ink renderer.
// Pure Node built-ins, deterministic, erasable TypeScript syntax.

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2;
const W = OUT_W * SS;
const H = OUT_H * SS;

const INK: RGB = [31, 21, 16]; // #1F1510 warm dark-umber
const INK_MID: RGB = [58, 39, 29];
const INK_SOFT: RGB = [86, 61, 46];

type RGB = [number, number, number];
type Pt = [number, number];
type FillFn = (x: number, y: number, out: RGB) => number; // returns alpha 0..1

const fb = new Uint8Array(W * H * 3);
const tmpRGB: RGB = [0, 0, 0];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampByte(v: number): number {
  const n = v + 0.5;
  return n < 0 ? 0 : n > 255 ? 255 : n | 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpRGB(a: RGB, b: RGB, t: number, out: RGB): RGB {
  const k = clamp(t, 0, 1);
  out[0] = a[0] + (b[0] - a[0]) * k;
  out[1] = a[1] + (b[1] - a[1]) * k;
  out[2] = a[2] + (b[2] - a[2]) * k;
  return out;
}

function hex(s: string): RGB {
  const n = parseInt(s.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// Deterministic PRNG (Mulberry32)
function makeRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// Pixel blend helpers
function blendPx(idx: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0) return;
  if (a >= 0.999) {
    fb[idx] = clampByte(r);
    fb[idx + 1] = clampByte(g);
    fb[idx + 2] = clampByte(b);
    return;
  }
  const inv = 1 - a;
  fb[idx] = clampByte(fb[idx] * inv + r * a);
  fb[idx + 1] = clampByte(fb[idx + 1] * inv + g * a);
  fb[idx + 2] = clampByte(fb[idx + 2] * inv + b * a);
}

function blendScreenPx(idx: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0) return;
  const br = fb[idx];
  const bg = fb[idx + 1];
  const bb = fb[idx + 2];
  const sr = 255 - ((255 - br) * (255 - r)) / 255;
  const sg = 255 - ((255 - bg) * (255 - g)) / 255;
  const sb = 255 - ((255 - bb) * (255 - b)) / 255;
  const inv = 1 - a;
  fb[idx] = clampByte(br * inv + sr * a);
  fb[idx + 1] = clampByte(bg * inv + sg * a);
  fb[idx + 2] = clampByte(bb * inv + sb * a);
}

function blendAddPx(idx: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0) return;
  fb[idx] = clampByte(fb[idx] + r * a);
  fb[idx + 1] = clampByte(fb[idx + 1] + g * a);
  fb[idx + 2] = clampByte(fb[idx + 2] + b * a);
}

function blendMulPx(idx: number, r: number, g: number, b: number, a: number): void {
  if (a <= 0) return;
  const br = fb[idx];
  const bg = fb[idx + 1];
  const bb = fb[idx + 2];
  const mr = (br * r) / 255;
  const mg = (bg * g) / 255;
  const mb = (bb * b) / 255;
  const inv = 1 - a;
  fb[idx] = clampByte(br * inv + mr * a);
  fb[idx + 1] = clampByte(bg * inv + mg * a);
  fb[idx + 2] = clampByte(bb * inv + mb * a);
}

// Bezier & curve sampling (logical 1024 coords)
function quadPts(p0: Pt, p1: Pt, p2: Pt, steps: number): Pt[] {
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

function cubicPts(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const u2 = u * u;
    const t2 = t * t;
    out.push([
      u2 * u * p0[0] + 3 * u2 * t * p1[0] + 3 * u * t2 * p2[0] + t2 * t * p3[0],
      u2 * u * p0[1] + 3 * u2 * t * p1[1] + 3 * u * t2 * p2[1] + t2 * t * p3[1],
    ]);
  }
  return out;
}

function ellipsePts(cx: number, cy: number, rx: number, ry: number, rot = 0, steps = 64): Pt[] {
  const out: Pt[] = [];
  const ca = Math.cos(rot);
  const sa = Math.sin(rot);
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const ex = Math.cos(a) * rx;
    const ey = Math.sin(a) * ry;
    out.push([cx + ex * ca - ey * sa, cy + ex * sa + ey * ca]);
  }
  return out;
}

function joinPaths(parts: Pt[][]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    const start = i === 0 ? 0 : 1;
    for (let j = start; j < p.length; j++) out.push(p[j]);
  }
  return out;
}

function rotatePt(x: number, y: number, cx: number, cy: number, ang: number): Pt {
  const dx = x - cx;
  const dy = y - cy;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  return [cx + dx * ca - dy * sa, cy + dx * sa + dy * ca];
}

// Fast scanline polygon filler
function fillPoly(
  pts: Pt[],
  fill: RGB | FillFn,
  alpha = 1,
  mode: "normal" | "mul" | "screen" | "add" = "normal"
): void {
  const n = pts.length;
  if (n < 3) return;

  let minY = H;
  let maxY = 0;
  for (let i = 0; i < n; i++) {
    const sy = pts[i][1] * SS;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  if (y0 > y1) return;

  const isFn = typeof fill === "function";
  const xs: number[] = [];

  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    xs.length = 0;
    let j = n - 1;
    for (let i = 0; i < n; i++) {
      const yi = pts[i][1] * SS;
      const yj = pts[j][1] * SS;
      if ((yi <= yc && yj > yc) || (yj <= yc && yi > yc)) {
        const xi = pts[i][0] * SS;
        const xj = pts[j][0] * SS;
        xs.push(xi + ((yc - yi) / (yj - yi)) * (xj - xi));
      }
      j = i;
    }
    if (xs.length < 2) continue;
    xs.sort((a, b) => a - b);
    const rowOff = y * W * 3;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xStart = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xEnd = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xStart; x <= xEnd; x++) {
        const idx = rowOff + x * 3;
        let r: number;
        let g: number;
        let b: number;
        let a = alpha;
        if (isFn) {
          a *= fill(x / SS, y / SS, tmpRGB);
          r = tmpRGB[0];
          g = tmpRGB[1];
          b = tmpRGB[2];
        } else {
          r = fill[0];
          g = fill[1];
          b = fill[2];
        }
        if (a <= 0) continue;
        if (mode === "normal") blendPx(idx, r, g, b, a);
        else if (mode === "mul") blendMulPx(idx, r, g, b, a);
        else if (mode === "screen") blendScreenPx(idx, r, g, b, a);
        else blendAddPx(idx, r, g, b, a);
      }
    }
  }
}

// Fast tight-bbox ellipse filler
function fillEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number,
  fill: RGB | FillFn,
  alpha = 1,
  mode: "normal" | "mul" | "screen" | "add" = "normal"
): void {
  const scx = cx * SS;
  const scy = cy * SS;
  const srx = rx * SS;
  const sry = ry * SS;
  if (srx <= 0.1 || sry <= 0.1) return;

  const ca = Math.cos(-rot);
  const sa = Math.sin(-rot);
  const ex = Math.hypot(srx * ca, sry * sa) + 2;
  const ey = Math.hypot(srx * sa, sry * ca) + 2;
  const x0 = Math.max(0, Math.floor(scx - ex));
  const x1 = Math.min(W - 1, Math.ceil(scx + ex));
  const y0 = Math.max(0, Math.floor(scy - ey));
  const y1 = Math.min(H - 1, Math.ceil(scy + ey));
  const isFn = typeof fill === "function";
  const invRx = 1 / srx;
  const invRy = 1 / sry;

  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - scy;
    const rowOff = y * W * 3;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - scx;
      const lx = (dx * ca - dy * sa) * invRx;
      const ly = (dx * sa + dy * ca) * invRy;
      const d2 = lx * lx + ly * ly;
      if (d2 > 1) continue;
      const idx = rowOff + x * 3;
      let r: number;
      let g: number;
      let b: number;
      let a = alpha;
      if (isFn) {
        a *= fill(x / SS, y / SS, tmpRGB);
        r = tmpRGB[0];
        g = tmpRGB[1];
        b = tmpRGB[2];
      } else {
        r = fill[0];
        g = fill[1];
        b = fill[2];
      }
      if (a <= 0) continue;
      if (mode === "normal") blendPx(idx, r, g, b, a);
      else if (mode === "mul") blendMulPx(idx, r, g, b, a);
      else if (mode === "screen") blendScreenPx(idx, r, g, b, a);
      else blendAddPx(idx, r, g, b, a);
    }
  }
}

// Capsule segment stroke (logical coords)
function strokeSeg(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  w1: number,
  w2: number,
  color: RGB,
  alpha = 1,
  mode: "normal" | "mul" | "screen" | "add" = "normal"
): void {
  const ax = x1 * SS;
  const ay = y1 * SS;
  const bx = x2 * SS;
  const by = y2 * SS;
  const r1 = w1 * 0.5 * SS;
  const r2 = w2 * 0.5 * SS;
  const maxR = Math.max(r1, r2);
  const pad = maxR + 1.5;

  const minX = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + pad));
  const minY = Math.max(0, Math.floor(Math.min(ay, by) - pad));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by) + pad));

  const vx = bx - ax;
  const vy = by - ay;
  const len2 = vx * vx + vy * vy;
  const invLen2 = len2 > 1e-6 ? 1 / len2 : 0;

  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    const rowOff = y * W * 3;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      let t = len2 > 1e-6 ? ((px - ax) * vx + (py - ay) * vy) * invLen2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = ax + vx * t;
      const cy = ay + vy * t;
      const rad = r1 + (r2 - r1) * t;
      const dx = px - cx;
      const dy = py - cy;
      if (dx * dx + dy * dy <= rad * rad) {
        const idx = rowOff + x * 3;
        if (mode === "normal") blendPx(idx, color[0], color[1], color[2], alpha);
        else if (mode === "mul") blendMulPx(idx, color[0], color[1], color[2], alpha);
        else if (mode === "screen") blendScreenPx(idx, color[0], color[1], color[2], alpha);
        else blendAddPx(idx, color[0], color[1], color[2], alpha);
      }
    }
  }
}

function strokePolyline(
  pts: Pt[],
  width: number | ((t: number) => number),
  color: RGB,
  alpha = 1,
  closed = false,
  mode: "normal" | "mul" | "screen" | "add" = "normal"
): void {
  const n = pts.length;
  if (n < 2) return;
  const segCount = closed ? n : n - 1;
  const isFn = typeof width === "function";
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const w1 = isFn ? width(i / segCount) : width;
    const w2 = isFn ? width((i + 1) / segCount) : width;
    strokeSeg(a[0], a[1], b[0], b[1], w1, w2, color, alpha, mode);
  }
}

// Fast soft radial glow
function radialGlow(
  cx: number,
  cy: number,
  rad: number,
  color: RGB,
  alpha: number,
  power = 2.0,
  mode: "normal" | "screen" | "add" | "mul" = "add"
): void {
  const scx = cx * SS;
  const scy = cy * SS;
  const sr = rad * SS;
  const sr2 = sr * sr;
  const invR = 1 / sr;
  const x0 = Math.max(0, Math.floor(scx - sr));
  const x1 = Math.min(W - 1, Math.ceil(scx + sr));
  const y0 = Math.max(0, Math.floor(scy - sr));
  const y1 = Math.min(H - 1, Math.ceil(scy + sr));
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - scy;
    const dy2 = dy * dy;
    const rowOff = y * W * 3;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - scx;
      const d2 = dx * dx + dy2;
      if (d2 >= sr2) continue;
      const f = Math.pow(1 - Math.sqrt(d2) * invR, power) * alpha;
      const idx = rowOff + x * 3;
      if (mode === "add") blendAddPx(idx, color[0], color[1], color[2], f);
      else if (mode === "screen") blendScreenPx(idx, color[0], color[1], color[2], f);
      else if (mode === "mul") blendMulPx(idx, color[0], color[1], color[2], f);
      else blendPx(idx, color[0], color[1], color[2], f);
    }
  }
}

// Tight binary polygon mask for bleed-free interior shading & shadow draping
interface PolyMask {
  x0: number;
  y0: number;
  w: number;
  h: number;
  data: Uint8Array;
}

function buildPolyMask(pts: Pt[]): PolyMask {
  let minX = W;
  let minY = H;
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < pts.length; i++) {
    const sx = pts[i][0] * SS;
    const sy = pts[i][1] * SS;
    if (sx < minX) minX = sx;
    if (sx > maxX) maxX = sx;
    if (sy < minY) minY = sy;
    if (sy > maxY) maxY = sy;
  }
  const x0 = Math.max(0, Math.floor(minX));
  const y0 = Math.max(0, Math.floor(minY));
  const x1 = Math.min(W - 1, Math.ceil(maxX));
  const y1 = Math.min(H - 1, Math.ceil(maxY));
  const w = Math.max(1, x1 - x0 + 1);
  const h = Math.max(1, y1 - y0 + 1);
  const data = new Uint8Array(w * h);
  const n = pts.length;
  const xs: number[] = [];

  for (let y = y0; y <= y1; y++) {
    const yc = y + 0.5;
    xs.length = 0;
    let j = n - 1;
    for (let i = 0; i < n; i++) {
      const yi = pts[i][1] * SS;
      const yj = pts[j][1] * SS;
      if ((yi <= yc && yj > yc) || (yj <= yc && yi > yc)) {
        const xi = pts[i][0] * SS;
        const xj = pts[j][0] * SS;
        xs.push(xi + ((yc - yi) / (yj - yi)) * (xj - xi));
      }
      j = i;
    }
    xs.sort((a, b) => a - b);
    const mRow = (y - y0) * w;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(x0, Math.ceil(xs[k] - 0.5));
      const b = Math.min(x1, Math.floor(xs[k + 1] - 0.5));
      for (let x = a; x <= b; x++) data[mRow + (x - x0)] = 1;
    }
  }
  return { x0, y0, w, h, data };
}

function paintMask(
  mask: PolyMask,
  fn: (lx: number, ly: number, out: RGB) => number,
  mode: "normal" | "mul" | "screen" | "add" = "normal"
): void {
  const { x0, y0, w, h, data } = mask;
  for (let dy = 0; dy < h; dy++) {
    const y = y0 + dy;
    const ly = y / SS;
    const mRow = dy * w;
    const rowOff = y * W * 3;
    for (let dx = 0; dx < w; dx++) {
      if (data[mRow + dx] === 0) continue;
      const x = x0 + dx;
      const a = fn(x / SS, ly, tmpRGB);
      if (a <= 0) continue;
      const idx = rowOff + x * 3;
      if (mode === "normal") blendPx(idx, tmpRGB[0], tmpRGB[1], tmpRGB[2], a);
      else if (mode === "mul") blendMulPx(idx, tmpRGB[0], tmpRGB[1], tmpRGB[2], a);
      else if (mode === "screen") blendScreenPx(idx, tmpRGB[0], tmpRGB[1], tmpRGB[2], a);
      else blendAddPx(idx, tmpRGB[0], tmpRGB[1], tmpRGB[2], a);
    }
  }
}

// Lower, wider 3/4 Western perspective area rug quad
const RUG_TL: Pt = [84, 340];
const RUG_TR: Pt = [940, 326];
const RUG_BR: Pt = [1188, 954];
const RUG_BL: Pt = [-164, 972];

function rugPt(u: number, v: number): Pt {
  const topX = lerp(RUG_TL[0], RUG_TR[0], u);
  const topY = lerp(RUG_TL[1], RUG_TR[1], u);
  const botX = lerp(RUG_BL[0], RUG_BR[0], u);
  const botY = lerp(RUG_BL[1], RUG_BR[1], u);
  return [lerp(topX, botX, v), lerp(topY, botY, v)];
}

function rugUV(x: number, y: number): [number, number] {
  const tApprox = clamp((x - 84) / 856, 0, 1);
  const yTop = lerp(RUG_TL[1], RUG_TR[1], tApprox);
  const yBot = lerp(RUG_BL[1], RUG_BR[1], clamp((x + 164) / 1352, 0, 1));
  const v = (y - yTop) / Math.max(1, yBot - yTop);
  const vc = clamp(v, 0, 1.15);
  const leftX = lerp(RUG_TL[0], RUG_BL[0], vc);
  const rightX = lerp(RUG_TR[0], RUG_BR[0], vc);
  const u = (x - leftX) / Math.max(1, rightX - leftX);
  return [u, v];
}

// Unified dead-stop clean swath & plowed ridge geometry (single source of truth!)
const RIDGE_Y_TOP = 540;
const RIDGE_Y_BOT = 782;

function ridgeXAtY(y: number): number {
  const t = clamp((y - RIDGE_Y_TOP) / (RIDGE_Y_BOT - RIDGE_Y_TOP), 0, 1);
  const crescent = Math.sin(t * Math.PI) * 16;
  return lerp(448, 464, t) + crescent;
}

function swathBounds(lx: number): [number, number] {
  // Bumper-width lane approaching from lower-left straight into the dead-stop ridge
  const dist = Math.max(0, 456 - lx);
  const laneTop = 542 + dist * 0.145;
  const laneBot = 780 + dist * 0.255;
  return [laneTop, laneBot];
}

// Scene layers (clean painterly gouache washes — crisp silhouettes, low deflate entropy)
function drawBackground(): void {
  const wallTop = hex("#EAD6B4");
  const wallBot = hex("#D7BD96");
  const wallWarm = hex("#F9E9C8");
  const baseHi = hex("#EEE0C3");
  const baseTop = hex("#CFAD82");
  const baseBot = hex("#A1805B");

  // Clean sunlit wall gradient (zero pixel noise for crisp gouache feel & tiny PNG size)
  for (let y = 0; y < Math.ceil(294 * SS); y++) {
    const ly = y / SS;
    const rowOff = y * W * 3;
    const ty = clamp(ly / 252, 0, 1);
    for (let x = 0; x < W; x++) {
      const lx = x / SS;
      let r: number;
      let g: number;
      let b: number;
      if (ly < 248) {
        const tx = smoothstep(420, 990, lx) * (1 - ty * 0.35);
        r = lerp(wallTop[0], wallBot[0], ty) + (wallWarm[0] - wallTop[0]) * tx * 0.52;
        g = lerp(wallTop[1], wallBot[1], ty) + (wallWarm[1] - wallTop[1]) * tx * 0.52;
        b = lerp(wallTop[2], wallBot[2], ty) + (wallWarm[2] - wallTop[2]) * tx * 0.52;
      } else if (ly < 254) {
        r = baseHi[0];
        g = baseHi[1];
        b = baseHi[2];
      } else if (ly < 278) {
        const bt = (ly - 254) / 24;
        r = lerp(baseTop[0], baseBot[0], bt);
        g = lerp(baseTop[1], baseBot[1], bt);
        b = lerp(baseTop[2], baseBot[2], bt);
      } else {
        const st = clamp((ly - 278) / 14, 0, 1);
        r = lerp(116, 178, st);
        g = lerp(80, 128, st);
        b = lerp(50, 78, st);
      }
      fb[rowOff + x * 3] = clampByte(r);
      fb[rowOff + x * 3 + 1] = clampByte(g);
      fb[rowOff + x * 3 + 2] = clampByte(b);
    }
  }

  strokeSeg(0, 248, 1024, 240, 2.0, 2.0, hex("#B29470"), 0.45);
  strokeSeg(0, 279, 1024, 270, 2.2, 2.2, hex("#755132"), 0.48);

  // Soft sunlit upper-right window
  fillPoly(
    [
      [796, -6],
      [1030, -6],
      [1030, 220],
      [796, 226],
    ],
    hex("#E1CEB2"),
    0.95
  );
  fillPoly(
    [
      [818, -6],
      [1028, -6],
      [1028, 198],
      [818, 204],
    ],
    (_x, y, out) => {
      lerpRGB(hex("#FFF9E0"), hex("#FFE9AF"), clamp(y / 206, 0, 1), out);
      return 1;
    }
  );
  // Subtle mullions
  strokeSeg(924, 0, 924, 202, 7.5, 7.5, hex("#E6D4B8"), 0.85);
  strokeSeg(818, 100, 1028, 94, 7.5, 7.5, hex("#E6D4B8"), 0.85);
  // Sill
  fillPoly(
    [
      [780, 222],
      [1030, 215],
      [1030, 232],
      [780, 239],
    ],
    hex("#CBB18D"),
    0.95
  );
  strokeSeg(780, 222, 1030, 215, 2.0, 2.0, hex("#F2E4CA"), 0.72);

  // Smooth, low-contrast potted saguaro cactus silhouette in the sunlit window (curved arms!)
  const cactusCol = hex("#9EAA88");
  const cactusShade = hex("#849272");
  strokeSeg(892, 182, 892, 72, 22, 18, cactusCol, 0.78);
  const armL = quadPts([885, 146], [856, 144], [855, 100], 18);
  strokePolyline(armL, (t) => lerp(13, 10.5, t), cactusCol, 0.76);
  const armR = quadPts([898, 130], [924, 128], [925, 84], 18);
  strokePolyline(armR, (t) => lerp(12, 9.5, t), cactusShade, 0.72);
  strokeSeg(892, 174, 892, 78, 2.2, 1.6, hex("#BCC6A8"), 0.45);
  // Terracotta pot
  fillPoly(
    [
      [870, 180],
      [914, 178],
      [908, 220],
      [876, 222],
    ],
    hex("#C68E6F"),
    0.8
  );
  fillPoly(
    [
      [866, 176],
      [918, 174],
      [916, 186],
      [868, 188],
    ],
    hex("#D39E7F"),
    0.86
  );

  // Warm soft window bloom onto wall
  radialGlow(908, 118, 260, hex("#FFEBAE"), 0.22, 1.7, "screen");

  // Subtle minimal desert-mesa wall frame (low contrast, zero text)
  fillPoly(
    [
      [482, 30],
      [622, 26],
      [622, 134],
      [482, 138],
    ],
    hex("#CFB896"),
    0.36
  );
  fillPoly(
    [
      [494, 41],
      [610, 38],
      [610, 123],
      [494, 126],
    ],
    hex("#E4D0AF"),
    0.52
  );
  fillPoly(
    [
      [494, 102],
      [536, 78],
      [564, 90],
      [594, 70],
      [610, 86],
      [610, 123],
      [494, 126],
    ],
    hex("#C7A582"),
    0.38
  );
  fillEllipse(532, 63, 10, 10, 0, hex("#F2DDB6"), 0.52);

  // Soft, rounded, un-outlined muted sage-taupe sofa receding at upper-left
  const sofaBack = hex("#969C8B");
  const sofaCush = hex("#A9AFA0");
  const sofaSkirt = hex("#787F70");
  const sofaShadow = hex("#61675A");

  // Wall & floor soft ambient shadow
  fillEllipse(152, 286, 198, 26, -0.02, hex("#8F6D4B"), 0.16, "mul");
  // Soft rounded backrest silhouette
  const backPoly = [
    ...cubicPts([-12, 86], [70, 74], [190, 74], [254, 84], 16),
    ...cubicPts([254, 84], [280, 90], [288, 122], [280, 188], 12).slice(1),
    [-12, 200] as Pt,
  ];
  fillPoly(backPoly, sofaBack, 0.92);
  // Subtle rounded throw pillow leaning in corner (muted warm oatmeal)
  fillEllipse(214, 148, 36, 40, 0.24, hex("#C8B498"), 0.85);
  fillEllipse(208, 142, 28, 32, 0.24, hex("#D8C6AB"), 0.6);
  // Soft plush seat cushion
  const seatPoly = [
    ...cubicPts([-12, 182], [90, 174], [210, 172], [284, 182], 14),
    ...cubicPts([284, 182], [304, 186], [308, 214], [298, 232], 10).slice(1),
    [-12, 248] as Pt,
  ];
  fillPoly(seatPoly, sofaCush, 0.94);
  // Soft rolled armrest curving down smoothly
  const armPoly = joinPaths([
    cubicPts([242, 134], [272, 120], [312, 128], [322, 162], 14),
    cubicPts([322, 162], [330, 202], [326, 240], [312, 250], 12),
    cubicPts([312, 250], [278, 254], [252, 248], [248, 218], 10),
    cubicPts([248, 218], [242, 184], [238, 152], [242, 134], 10),
  ]);
  fillPoly(armPoly, sofaBack, 0.95);
  fillEllipse(282, 146, 30, 16, 0.14, sofaCush, 0.82);
  // Soft skirt
  fillPoly(
    [
      [-12, 236],
      [314, 218],
      [312, 280],
      [-12, 304],
    ],
    sofaSkirt,
    0.94
  );
  // Gentle pleat shadows (NO hard dark outlines so background stays calm!)
  strokeSeg(88, 236, 86, 294, 2.2, 2.2, sofaShadow, 0.34);
  strokeSeg(202, 228, 200, 286, 2.2, 2.2, sofaShadow, 0.34);
  // Short rounded wood sofa leg
  fillPoly(
    [
      [278, 282],
      [298, 280],
      [294, 302],
      [281, 303],
    ],
    hex("#7A593F"),
    0.85
  );
}

function drawFloorboards(): void {
  const yStart = Math.floor(278 * SS);
  const woodLight = hex("#C8955E");
  const woodMid = hex("#BA864F");
  const woodDark = hex("#A2703E");
  const seamCol = hex("#7E542E");

  // Clean broad wood plank tones (no noisy pixel grain -> crisp editorial look & tiny PNG!)
  for (let y = yStart; y < H; y++) {
    const ly = y / SS;
    const t = clamp((ly - 278) / (1024 - 278), 0, 1);
    const depth = Math.pow(t, 0.72);
    const rowCoord = Math.pow(t + 0.08, 0.56) * 16.0;
    const rowIdx = Math.floor(rowCoord);
    const rowFrac = rowCoord - rowIdx;
    const rowTone = (hash2(rowIdx, 19) - 0.5) * 14;
    const hSeam = rowFrac < 0.042 || rowFrac > 0.968 ? 0.52 : 0;
    const rowOff = y * W * 3;
    const spread = 1 + t * 2.2;
    const wallAO = 0.8 + 0.2 * smoothstep(278, 336, ly);

    for (let x = 0; x < W; x++) {
      const lx = x / SS;
      const u = (lx - 512) / spread;
      const plankW = 158;
      const shift = (rowIdx & 1) * 79;
      const pPos = u + shift + 2000;
      const pIdx = Math.floor(pPos / plankW);
      const pFrac = (pPos % plankW) / plankW;
      const pTone = (hash2(pIdx, rowIdx) - 0.5) * 16;

      const base =
        depth < 0.5
          ? lerpRGB(woodDark, woodMid, depth * 2, tmpRGB)
          : lerpRGB(woodMid, woodLight, (depth - 0.5) * 2, tmpRGB);
      let r = base[0] + rowTone * 0.6 + pTone;
      let g = base[1] + rowTone * 0.45 + pTone * 0.75;
      let b = base[2] + rowTone * 0.3 + pTone * 0.5;

      if (pFrac < 0.011) {
        r = lerp(r, seamCol[0], 0.48);
        g = lerp(g, seamCol[1], 0.48);
        b = lerp(b, seamCol[2], 0.48);
      }
      if (hSeam > 0) {
        r = lerp(r, seamCol[0], hSeam);
        g = lerp(g, seamCol[1], hSeam);
        b = lerp(b, seamCol[2], hSeam);
      }
      fb[rowOff + x * 3] = clampByte(r * wallAO);
      fb[rowOff + x * 3 + 1] = clampByte(g * wallAO);
      fb[rowOff + x * 3 + 2] = clampByte(b * wallAO);
    }
  }

  // Selective deliberate plank grain curves on visible floor areas (low byte cost, handmade feel!)
  const rng = makeRng(112233);
  for (let i = 0; i < 20; i++) {
    const gy = 290 + rng() * 38;
    const gx = rng() * 920;
    strokeSeg(gx, gy, gx + 48 + rng() * 68, gy + (rng() - 0.5) * 2, 1.4, 1.0, hex("#8E6138"), 0.22);
  }
  for (let i = 0; i < 12; i++) {
    const gy = 964 + rng() * 48;
    const gx = rng() * 920;
    strokeSeg(gx, gy, gx + 60 + rng() * 90, gy + (rng() - 0.5) * 2, 1.8, 1.2, hex("#8E6138"), 0.2);
  }
}

function drawRugAndSwath(): void {
  const rng = makeRng(20261226);

  // Soft drop shadow beneath area rug
  fillPoly(
    [
      [RUG_TL[0] - 8, RUG_TL[1] + 5],
      [RUG_TR[0] + 10, RUG_TR[1] + 6],
      [RUG_BR[0] + 12, RUG_BR[1] + 10],
      [RUG_BL[0] - 12, RUG_BL[1] + 10],
    ],
    hex("#3D2414"),
    0.3,
    "mul"
  );

  // Braided oatmeal fringe along visible left & right edges
  const fringeCol = hex("#E4D2B4");
  const fringeShade = hex("#B9A282");
  for (let i = 0; i <= 30; i++) {
    const v = i / 30;
    const pL = rugPt(0, v);
    const lenL = 18 + v * 12 + rng() * 4;
    const waveL = (rng() - 0.5) * 3;
    strokeSeg(pL[0], pL[1], pL[0] - lenL, pL[1] + waveL, 3.6, 2.4, fringeShade, 0.9);
    strokeSeg(pL[0], pL[1] - 0.8, pL[0] - lenL + 1, pL[1] + waveL - 0.8, 2.0, 1.3, fringeCol, 0.95);
    const pR = rugPt(1, v);
    const lenR = 18 + v * 12 + rng() * 4;
    const waveR = (rng() - 0.5) * 3;
    strokeSeg(pR[0], pR[1], pR[0] + lenR, pR[1] + waveR, 3.6, 2.4, fringeShade, 0.9);
    strokeSeg(pR[0], pR[1] - 0.8, pR[0] + lenR - 1, pR[1] + waveR - 0.8, 2.0, 1.3, fringeCol, 0.95);
  }

  const rugPoly: Pt[] = [RUG_TL, RUG_TR, RUG_BR, RUG_BL];
  const mask = buildPolyMask(rugPoly);

  const oatmealField = hex("#B98B60");
  const oatmealBack = hex("#A97A50");
  const borderTerra = hex("#9E4B35");
  const borderTeal = hex("#466665");
  const borderGold = hex("#C8923A");
  const borderIvory = hex("#E8D8BC");

  // Paint clean gouache rug field, crisp Southwestern diamond borders & unified combed clean swath!
  paintMask(mask, (lx, ly, out) => {
    const [u, v] = rugUV(lx, ly);
    const du = Math.min(u, 1 - u);
    const dv = Math.min(v, 1 - v);
    const edgeD = Math.min(du * 1.15, dv * 0.92);

    // Clean warm oatmeal field (no high-freq sine weave!)
    lerpRGB(oatmealBack, oatmealField, smoothstep(0.05, 0.88, v), out);

    // Southwestern geometric border bands
    if (edgeD < 0.145) {
      if (edgeD < 0.022) {
        out[0] = borderTerra[0] - 10;
        out[1] = borderTerra[1] - 7;
        out[2] = borderTerra[2] - 5;
      } else if (edgeD < 0.036) {
        out[0] = borderIvory[0];
        out[1] = borderIvory[1];
        out[2] = borderIvory[2];
      } else if (edgeD < 0.098) {
        out[0] = borderTeal[0];
        out[1] = borderTeal[1];
        out[2] = borderTeal[2];
        const bandT = (edgeD - 0.036) / 0.062;
        const along = du * 1.15 < dv * 0.92 ? v * 15 : u * 22;
        const af = Math.abs(along - Math.floor(along) - 0.5) * 2;
        const bf = Math.abs(bandT - 0.5) * 2;
        const dia = af + bf;
        if (dia < 0.78) {
          out[0] = borderTerra[0];
          out[1] = borderTerra[1];
          out[2] = borderTerra[2];
          if (dia < 0.42) {
            out[0] = borderGold[0];
            out[1] = borderGold[1];
            out[2] = borderGold[2];
          }
          if (dia < 0.17) {
            out[0] = borderIvory[0];
            out[1] = borderIvory[1];
            out[2] = borderIvory[2];
          }
        }
      } else if (edgeD < 0.114) {
        out[0] = borderIvory[0];
        out[1] = borderIvory[1];
        out[2] = borderIvory[2];
      } else if (edgeD < 0.132) {
        out[0] = borderTerra[0];
        out[1] = borderTerra[1];
        out[2] = borderTerra[2];
      } else {
        out[0] = borderGold[0];
        out[1] = borderGold[1];
        out[2] = borderGold[2];
      }
    }

    // Muted central Southwestern medallion diamond (framing the showdown gap!)
    const mu = (u - 0.525) * 1.55;
    const mv = (v - 0.49) * 1.32;
    const md = Math.abs(mu) + Math.abs(mv);
    if (md > 0.34 && md < 0.385) lerpRGB(out, borderTerra, 0.22, out);
    else if (md > 0.415 && md < 0.445) lerpRGB(out, borderTeal, 0.2, out);

    // Unified clean swath: BRIGHTENED, SMOOTHLY COMBED RUG NAP stopping dead at ridgeXAtY(y)!
    // Preserves brightened Southwestern pattern underneath so it reads as freshly vacuumed nap, NOT a white sheet!
    const rx = ridgeXAtY(ly);
    const [laneTop, laneBot] = swathBounds(lx);
    if (lx < rx + 2 && ly > laneTop - 3 && ly < laneBot + 3) {
      const inX = smoothstep(rx + 2, rx - 5, lx);
      const inTop = smoothstep(laneTop - 2, laneTop + 5, ly);
      const inBot = smoothstep(laneBot + 2, laneBot - 5, ly);
      const sMask = inX * inTop * inBot;

      if (sMask > 0.001) {
        const laneT = clamp((ly - laneTop) / Math.max(1, laneBot - laneTop), 0, 1);
        // Gentle combed vacuum-pass sheen (3 clean soft nap bands matching bumper head)
        const combBand = laneT > 0.33 && laneT < 0.67 ? 1.0 : 0.45;
        const lift = edgeD < 0.145 ? 0.36 : 0.56 + combBand * 0.14;
        const cleanR = lerp(out[0], 246, lift);
        const cleanG = lerp(out[1], 234, lift);
        const cleanB = lerp(out[2], 208, lift);
        out[0] = lerp(out[0], cleanR, sMask);
        out[1] = lerp(out[1], cleanG, sMask);
        out[2] = lerp(out[2], cleanB, sMask);

        // Soft combed edge shadow rails aligned EXACTLY with swathBounds
        const topRail = Math.exp(-Math.pow((ly - (laneTop + 3.5)) / 3.8, 2));
        const botRail = Math.exp(-Math.pow((ly - (laneBot - 3.5)) / 3.8, 2));
        const railSh = Math.max(topRail, botRail) * inX * 0.24;
        out[0] *= 1 - railSh;
        out[1] *= 1 - railSh;
        out[2] *= 1 - railSh;
      }
    }

    // Subtle dusty contrast darkening just right of the dead-stop ridge (unvacuumed badland!)
    if (lx > rx - 2) {
      const rightDust = smoothstep(rx - 2, rx + 42, lx);
      const dustyAmt = 0.09 * rightDust;
      out[0] *= 1 - dustyAmt;
      out[1] *= 1 - dustyAmt;
      out[2] *= 1 - dustyAmt;
    }

    return 1;
  });

  // Clean outer rug ink outlines
  strokePolyline([RUG_TL, RUG_TR], 2.6, INK_SOFT, 0.7);
  strokePolyline([RUG_TL, RUG_BL], 3.0, INK, 0.8);
  strokePolyline([RUG_TR, RUG_BR], 3.0, INK, 0.8);
  strokePolyline([RUG_BL, RUG_BR], 3.2, INK, 0.78);

  // Subtle unvacuumed lint crumbs & dust flecks strictly on the dusty right side
  for (let i = 0; i < 48; i++) {
    const lx = 505 + rng() * 440;
    const ly = 435 + rng() * 425;
    const [u, v] = rugUV(lx, ly);
    if (u < 0.08 || u > 0.92 || v < 0.1 || v > 0.9) continue;
    // Skip sock silhouette area
    if (lx > 618 && lx < 905 && ly > 410 && ly < 740) continue;
    // Skip clean tumbleweed center halo
    if (Math.hypot(lx - 548, ly - 678) < 42) continue;
    const r = 1.4 + rng() * 2.4;
    const col = rng() > 0.45 ? hex("#D9CEBC") : hex("#75604D");
    fillEllipse(lx, ly, r * 1.4, r * 0.72, rng() * Math.PI, col, 0.62);
  }

  // Tapered crescent plowed mound of bunched rug pile (matches vacuum bumper swath height cleanly!)
  const steps = 28;
  const rLeft: Pt[] = [];
  const rRight: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = lerp(RIDGE_Y_TOP, RIDGE_Y_BOT, t);
    // Smooth tapered oval-crescent profile so ends feather softly instead of blunt tape cuts
    const taper = Math.pow(Math.sin(t * Math.PI), 0.72);
    const cx = ridgeXAtY(y);
    const bump = (hash2(i, 73) - 0.5) * 4.5 * taper;
    const wL = 2 + taper * 12;
    const wR = 2 + taper * 15;
    rLeft.push([cx - wL + bump * 0.4, y]);
    rRight.push([cx + wR + bump * 0.7, y]);
  }
  const ridgePoly = joinPaths([rRight, [...rLeft].reverse()]);

  // Cast shadow on left-down side of the plowed ridge (consistent with upper-right sun!)
  fillPoly(
    ridgePoly.map((p) => [p[0] - 9, p[1] + 5] as Pt),
    hex("#3D2818"),
    0.26,
    "mul"
  );
  // Sculpted bunched pile mound shading
  fillPoly(ridgePoly, (x, y, out) => {
    const t = clamp((y - RIDGE_Y_TOP) / (RIDGE_Y_BOT - RIDGE_Y_TOP), 0, 1);
    const taper = Math.pow(Math.sin(t * Math.PI), 0.72);
    const cx = ridgeXAtY(y);
    const dx = clamp((x - (cx - 12 * taper)) / Math.max(4, 27 * taper), 0, 1);
    lerpRGB(hex("#A9815A"), hex("#EED8B5"), smoothstep(0.18, 0.76, dx), out);
    // Subtle dark crease near bottom-left edge of mound
    if (dx < 0.25) lerpRGB(out, hex("#7E5A3B"), (0.25 - dx) * 2.2, out);
    return 1;
  });

  // Organic bunched carpet-pile folds & pushed lint puffs nestled against the ridge
  for (let i = 2; i < steps - 1; i += 3) {
    const t = i / steps;
    const taper = Math.sin(t * Math.PI);
    if (taper < 0.35) continue;
    const pL = rLeft[i];
    const pR = rRight[i];
    const mx = (pL[0] + pR[0]) * 0.5;
    const my = (pL[1] + pR[1]) * 0.5;
    strokePolyline(
      quadPts([pL[0] + 2, pL[1] - 4], [mx + 2, my + 2], [pR[0] - 3, pR[1] + 5], 8),
      1.8,
      INK_SOFT,
      0.48
    );
    // Pushed tiny sunlit pile crest
    strokeSeg(mx + 1, my - 6, mx + 5, my - 1, 2.4, 1.3, hex("#F8E9CE"), 0.55);
  }
  // Tiny plowed grit balls & stray lint tufts gathered along the ridge crest
  for (let i = 0; i < 6; i++) {
    const ty = RIDGE_Y_TOP + 34 + i * 34 + (rng() - 0.5) * 14;
    const tx = ridgeXAtY(ty) + 12 + rng() * 6;
    fillEllipse(tx, ty, 3.2 + rng() * 2.5, 2.2 + rng() * 1.4, rng(), hex("#CFC3B0"), 0.86);
    fillEllipse(tx, ty, 3.2 + rng() * 2.5, 2.2 + rng() * 1.4, rng(), INK_SOFT, 0.22);
  }
  strokePolyline(rRight, (t) => 1.2 + Math.sin(t * Math.PI) * 1.8, INK, 0.8);
  strokePolyline(rLeft, (t) => 1.0 + Math.sin(t * Math.PI) * 1.1, INK_SOFT, 0.52);
}

// Punchier curved rubber brake-scuff marks behind vacuum drive wheels on clean swath
function drawBrakeSkids(): void {
  const skidCol = hex("#322620");
  // Upper-rear wheel skid
  const skid1 = quadPts([42, 682], [108, 678], [176, 668], 18);
  strokePolyline(skid1, (t) => 4.5 + t * 5.8, skidCol, 0.54);
  // Foreground heavy rubber skid with subtle tread marks
  const skid2 = quadPts([46, 738], [124, 734], [208, 720], 20);
  strokePolyline(skid2, (t) => 6.8 + t * 7.6, skidCol, 0.68);
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const p = skid2[Math.floor(t * (skid2.length - 1))];
    strokeSeg(p[0] - 2, p[1] - 5, p[0] + 2, p[1] + 5, 2.0, 1.8, hex("#ECE0C8"), 0.28);
  }
}

// Physically unified upper-right high-noon cast shadows converging across the open duel gap!
function drawCastShadows(): void {
  const shCol = hex("#261D30");

  // Vacuum shadow: anchored beneath rear wheels + slight left-down drift matching upper-right sun
  fillEllipse(218, 720, 178, 48, -0.06, shCol, 0.42, "mul");
  fillEllipse(202, 718, 126, 28, -0.09, hex("#19121C"), 0.44, "mul");
  // Subtle hovering nose shadow underneath lifted front bumper (stays left of ridge!)
  fillEllipse(348, 704, 68, 22, -0.1, shCol, 0.28, "mul");

  // Sock shadow: dramatic long Western high-noon shadow reaching left-down across the open duel gap
  // toward the plowed ridge (x ~ 478)!
  const sockShadowPoly: Pt[] = [
    [640, 700],
    [844, 646],
    [892, 688],
    [852, 736],
    [662, 760],
    [526, 762],
    [474, 736],
    [508, 702],
    [608, 694],
  ];
  fillPoly(sockShadowPoly, shCol, 0.34, "mul");
  // Deep grounded contact AO directly under heel dimple & jutting toe
  fillEllipse(808, 704, 88, 25, -0.08, hex("#18101A"), 0.48, "mul");
  fillEllipse(666, 722, 56, 17, 0.06, hex("#18101A"), 0.42, "mul");
  // Crushed rug depression ring behind heel
  strokePolyline(quadPts([778, 718], [848, 724], [898, 688], 16), 3.6, hex("#3D2518"), 0.36);
}

// Layered curly ivory-gray exhaust dust clouds billowing behind vacuum
function drawDustCloud(cx: number, cy: number, puffs: Array<[number, number, number]>): void {
  const shadeCol = hex("#B9AC9C");
  const midCol = hex("#DFD6C8");
  const hiCol = hex("#F5EFE4");

  for (let i = 0; i < puffs.length; i++) {
    const [dx, dy, r] = puffs[i];
    fillEllipse(cx + dx, cy + dy + r * 0.14, r * 1.03, r * 0.88, 0, shadeCol, 0.92);
  }
  for (let i = 0; i < puffs.length; i++) {
    const [dx, dy, r] = puffs[i];
    fillEllipse(cx + dx, cy + dy, r + 2.8, r * 0.9 + 2.8, 0, INK, 0.9);
  }
  for (let i = 0; i < puffs.length; i++) {
    const [dx, dy, r] = puffs[i];
    const px = cx + dx;
    const py = cy + dy;
    fillEllipse(px, py, r, r * 0.9, 0, midCol, 1);
    fillEllipse(px + r * 0.16, py - r * 0.18, r * 0.72, r * 0.56, -0.2, hiCol, 0.88);
    fillEllipse(px - r * 0.1, py + r * 0.28, r * 0.68, r * 0.42, 0.1, shadeCol, 0.5);
  }
  for (let i = 0; i < puffs.length; i += 2) {
    const [dx, dy, r] = puffs[i];
    const px = cx + dx;
    const py = cy + dy;
    const arc: Pt[] = [];
    for (let s = 0; s <= 10; s++) {
      const a = -0.3 + (s / 10) * 2.1;
      arc.push([px + Math.cos(a) * r * 0.58, py + Math.sin(a) * r * 0.5]);
    }
    strokePolyline(arc, (t) => 1.3 + Math.sin(t * Math.PI) * 1.1, INK_SOFT, 0.55);
  }
}

// Left Rival: Round Robot Vacuum pitched nose-up with swept Stetson-turret shadow & fierce Eastwood glare!
function drawRobotVacuum(): void {
  // Twin curly exhaust puffs billowing backward-left
  drawDustCloud(74, 650, [
    [-46, 6, 17],
    [-30, -14, 22],
    [-10, 10, 24],
    [-4, -18, 20],
    [18, -2, 16],
  ]);
  drawDustCloud(88, 592, [
    [-54, -14, 13],
    [-36, -26, 18],
    [-16, -8, 17],
    [2, -20, 14],
    [20, -4, 12],
  ]);

  const pivotX = 232;
  const pivotY = 644;
  const tilt = -0.145; // ~8.3° nose-up screeching halt!
  const tr = (x: number, y: number): Pt => rotatePt(x, y, pivotX, pivotY, tilt);

  // Oversized rear treaded drive wheel gripping clean swath
  const wheelCx = 152;
  const wheelCy = 712;
  fillEllipse(wheelCx, wheelCy, 34, 19, -0.06, INK, 0.96);
  fillEllipse(wheelCx, wheelCy - 2, 29, 15, -0.06, hex("#2A2C30"), 1);
  for (let i = -3; i <= 3; i++) {
    const tx = wheelCx + i * 7.5;
    strokeSeg(tx - 1, wheelCy + 5, tx + 2, wheelCy + 14, 3.2, 2.6, hex("#111214"), 0.95);
  }
  // Front peeking caster wheel beneath lifted bumper
  fillEllipse(298, 686, 22, 11.5, -0.14, INK, 0.92);
  fillEllipse(298, 684, 18, 8.8, -0.14, hex("#26282C"), 1);

  const rx = 166;
  const ryTop = 76;
  const skirtH = 60;
  const topCx = 230;
  const topCy = 606;

  // Cylinder mapping helper: (nx, hT) -> exact screen Pt on curved front visor/wall!
  const wallPt = (nx: number, hT: number): Pt => {
    const x = topCx + nx * rx;
    const frontY = topCy + Math.sqrt(Math.max(0, 1 - nx * nx)) * ryTop;
    return tr(x, frontY + hT * skirtH);
  };

  // Chassis curved side wall
  const botPts: Pt[] = [];
  const topPts: Pt[] = [];
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI;
    const nx = Math.cos(a);
    topPts.push(wallPt(nx, 0));
    botPts.push(wallPt(nx, 1));
  }
  const sideWallPoly = joinPaths([topPts, [...botPts].reverse()]);
  const wallMask = buildPolyMask(sideWallPoly);

  const gunDark = hex("#1E2126");
  const gunMid = hex("#3A3F47");
  const gunHi = hex("#646B76");
  const bounceWarm = hex("#8F6E4E");

  paintMask(wallMask, (lx, ly, out) => {
    const u = rotatePt(lx, ly, pivotX, pivotY, -tilt);
    const nx = clamp((u[0] - topCx) / rx, -1, 1);
    const frontY = topCy + Math.sqrt(Math.max(0, 1 - nx * nx)) * ryTop;
    const hT = clamp((u[1] - frontY) / skirtH, 0, 1);

    const rim = Math.exp(-Math.pow((nx - 0.62) / 0.34, 2));
    const leftShade = smoothstep(-0.2, -0.95, nx) * 0.42;
    lerpRGB(gunDark, gunMid, smoothstep(0.0, 0.45, 1 - leftShade) * (1 - hT * 0.42), out);
    lerpRGB(out, gunHi, rim * (1 - hT * 0.4) * 0.78, out);

    // Bumper seam groove
    if (Math.abs(hT - 0.67) < 0.036) {
      out[0] *= 0.44;
      out[1] *= 0.44;
      out[2] *= 0.44;
    }
    // Warm oatmeal floor bounce on lower bevel
    lerpRGB(out, bounceWarm, smoothstep(0.76, 1.0, hT) * 0.38, out);

    // Sleek curved recessed dark visor band wrapping front cylinder facing the sock!
    if (nx > -0.02 && nx < 0.94 && hT > 0.14 && hT < 0.60) {
      const vx = smoothstep(-0.02, 0.04, nx) * smoothstep(0.94, 0.87, nx);
      const vy = smoothstep(0.14, 0.20, hT) * smoothstep(0.60, 0.54, hT);
      const vm = vx * vy;
      lerpRGB(out, hex("#0E1015"), vm * 0.97, out);
      if (hT > 0.50 && hT < 0.56) {
        lerpRGB(out, hex("#3D4554"), vm * 0.52, out);
      }
      // Subtle Stetson-brim cast shadow draping neatly across top third of visor (ZERO floating block!)
      const brimSh = smoothstep(0.32, 0.15, hT) * vm * 0.6;
      out[0] *= 1 - brimSh;
      out[1] *= 1 - brimSh;
      out[2] *= 1 - brimSh;
    }
    return 1;
  });

  // Top domed matte-charcoal deck with Stetson cast shadow STRICTLY MASKED inside deckMask!
  const deckPoly: Pt[] = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    deckPoly.push(tr(topCx + Math.cos(a) * rx, topCy + Math.sin(a) * ryTop));
  }
  const deckMask = buildPolyMask(deckPoly);
  const deckDark = hex("#2F333B");
  const deckMid = hex("#4B515C");
  const deckHi = hex("#767D88");
  const sunGold = hex("#FFD984");

  paintMask(deckMask, (lx, ly, out) => {
    const u = rotatePt(lx, ly, pivotX, pivotY, -tilt);
    const nx = (u[0] - topCx) / rx;
    const ny = (u[1] - topCy) / ryTop;
    const r = Math.hypot(nx, ny);

    const light = clamp(0.45 + nx * 0.44 - ny * 0.36 - r * 0.12, 0, 1);
    if (light < 0.55) lerpRGB(deckDark, deckMid, light / 0.55, out);
    else lerpRGB(deckMid, deckHi, (light - 0.55) / 0.45, out);

    if (Math.abs(r - 0.86) < 0.015) {
      out[0] *= 0.65;
      out[1] *= 0.65;
      out[2] *= 0.65;
    }
    // Warm golden rim catchlight facing upper-right window sun
    if (r > 0.84 && nx > 0.12 && ny < 0.42) {
      const rimAmt = smoothstep(0.84, 0.98, r) * smoothstep(0.12, 0.75, nx) * smoothstep(0.42, -0.5, ny);
      lerpRGB(out, sunGold, rimAmt * 0.66, out);
    }

    // Masked swept Stetson-brim cast shadow draping across front deck toward the visor!
    const shDist = (nx - 0.22) * 0.82 + (ny - 0.18) * 1.15;
    const shSide = Math.abs((ny - 0.34) - (nx - 0.3) * 0.45);
    if (nx > -0.35 && ny > -0.25 && shDist > -0.1 && shSide < 0.72) {
      const sm = smoothstep(-0.1, 0.12, shDist) * smoothstep(0.72, 0.5, shSide);
      lerpRGB(out, hex("#0F111A"), sm * 0.52, out);
    }
    return 1;
  });

  // Blank recessed deck button & dustbin seam (ZERO text/icons!)
  const seamPts: Pt[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = Math.PI * 0.62 + (i / 20) * (Math.PI * 0.76);
    seamPts.push(tr(topCx + Math.cos(a) * rx * 0.72, topCy + Math.sin(a) * ryTop * 0.72));
  }
  strokePolyline(seamPts, 2.0, INK_MID, 0.52);
  const btnPt = tr(topCx + 68, topCy - 6);
  fillEllipse(btnPt[0], btnPt[1], 11, 5.5, tilt, hex("#1A1D22"), 0.85);
  fillEllipse(btnPt[0], btnPt[1] - 0.8, 7.5, 3.2, tilt, hex("#6E747E"), 0.7);

  // Crisp curved visor frame lip highlights & ink outlines
  strokePolyline(botPts, (t) => 3.0 + Math.sin(t * Math.PI) * 1.6, INK, 0.96);
  strokePolyline(topPts, 2.2, INK_MID, 0.72);
  strokePolyline(deckPoly, 3.6, INK, 0.96, true);
  strokeSeg(topPts[0][0], topPts[0][1], botPts[0][0], botPts[0][1], 3.4, 3.4, INK, 0.96);
  strokeSeg(topPts[36][0], topPts[36][1], botPts[36][0], botPts[36][1], 3.4, 3.4, INK, 0.96);

  // Swept Stetson-inspired LiDAR turret tilted aggressively forward!
  const turCx = topCx - 12;
  const turCy = topCy - 24;
  const turRx = 58;
  const turRy = 24;
  const turH = 34;
  const turTilt = tilt + 0.075;
  const trT = (x: number, y: number): Pt => rotatePt(x, y, turCx, turCy, turTilt);

  // Swept cowboy-hat brim rim sitting at base of LiDAR crown
  const lowerBrim: Pt[] = [];
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const curlSide = Math.pow(Math.abs(Math.sin(a)), 2) * -8;
    const bx = Math.cos(a) * (turRx + 18);
    const by = Math.sin(a) * (turRy + 6) + curlSide * 0.4;
    lowerBrim.push(trT(turCx + bx, turCy - 4 + by));
  }
  fillPoly(lowerBrim, (x, y, out) => {
    const u = rotatePt(x, y, turCx, turCy, -turTilt);
    const nx = clamp((u[0] - turCx) / (turRx + 18), -1, 1);
    lerpRGB(hex("#23272E"), hex("#545B66"), smoothstep(-0.6, 0.85, nx), out);
    if (nx > 0.58) lerpRGB(out, sunGold, (nx - 0.58) * 1.1, out);
    return 1;
  });
  strokePolyline(lowerBrim, 3.0, INK, 0.96, true);

  // LiDAR turret crown cylinder wall (dark optical band + subtle amber glint)
  const turBot: Pt[] = [];
  const turTop: Pt[] = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * Math.PI;
    turTop.push(trT(turCx + Math.cos(a) * (turRx - 6), turCy - turH + Math.sin(a) * (turRy - 3)));
    turBot.push(trT(turCx + Math.cos(a) * turRx, turCy - 5 + Math.sin(a) * turRy));
  }
  const turSide = joinPaths([turTop, [...turBot].reverse()]);
  fillPoly(turSide, (x, y, out) => {
    const u = rotatePt(x, y, turCx, turCy, -turTilt);
    const nx = clamp((u[0] - turCx) / turRx, -1, 1);
    lerpRGB(hex("#1B1E24"), hex("#474D57"), smoothstep(0.05, 0.85, nx), out);
    const cyMid = turCy - turH * 0.48 + Math.sqrt(Math.max(0, 1 - nx * nx)) * turRy;
    if (Math.abs(u[1] - cyMid) < 6.0) {
      out[0] = 14;
      out[1] = 16;
      out[2] = 20;
      if (nx > 0.2 && nx < 0.72) {
        out[0] = 204;
        out[1] = 104;
        out[2] = 28;
      }
    }
    return 1;
  });
  strokePolyline(turBot, 2.6, INK, 0.94);
  strokeSeg(turTop[0][0], turTop[0][1], turBot[0][0], turBot[0][1], 2.8, 2.8, INK, 0.95);
  strokeSeg(turTop[24][0], turTop[24][1], turBot[24][0], turBot[24][1], 2.8, 2.8, INK, 0.95);

  // Pinched Stetson crown top cap!
  const crownTop: Pt[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const pinch = Math.cos(a * 2) * 3.5;
    crownTop.push(trT(turCx + Math.cos(a) * (turRx - 6), turCy - turH + Math.sin(a) * (turRy - 3) + pinch * 0.35));
  }
  fillPoly(crownTop, (x, y, out) => {
    const u = rotatePt(x, y, turCx, turCy, -turTilt);
    const nx = clamp((u[0] - turCx) / (turRx - 6), -1, 1);
    const ny = clamp((u[1] - (turCy - turH)) / (turRy - 3), -1, 1);
    lerpRGB(hex("#2C3038"), hex("#69707C"), clamp(0.45 + nx * 0.42 - ny * 0.22, 0, 1), out);
    if (nx > 0.5) lerpRGB(out, sunGold, (nx - 0.5) * 0.85, out);
    return 1;
  });
  strokePolyline(crownTop, 3.0, INK, 0.96, true);
  // Crisp center-crown crease pinch
  strokeSeg(...trT(turCx - 24, turCy - turH - 2), ...trT(turCx + 24, turCy - turH - 3), 3.6, 2.2, hex("#20242A"), 0.72);
  strokeSeg(...trT(turCx - 22, turCy - turH + 1), ...trT(turCx + 22, turCy - turH + 0), 2.0, 1.4, hex("#8E95A0"), 0.48);

  // TWO SYMMETRICAL, FIERCE CLINT-EASTWOOD AMBER SQUINT SLITS anchored directly in curved visor coords!
  const drawVisorEye = (nxCenter: number, nxHalf: number, hCenter: number, dir: 1 | -1): void => {
    // dir = 1 (left eye, brow drops down-right `\`), dir = -1 (right eye, brow drops down-left `/`)
    const outerTopH = hCenter - 0.085;
    const innerTopH = hCenter + 0.015;
    const outerBotH = hCenter + 0.065;
    const innerBotH = hCenter + 0.095;

    const pOuterTop = wallPt(nxCenter - dir * nxHalf, outerTopH);
    const pInnerTop = wallPt(nxCenter + dir * nxHalf, innerTopH);
    const pInnerBot = wallPt(nxCenter + dir * nxHalf * 0.85, innerBotH);
    const pOuterBot = wallPt(nxCenter - dir * nxHalf * 0.92, outerBotH);

    const mid = wallPt(nxCenter, hCenter + 0.01);
    radialGlow(mid[0], mid[1], nxHalf * 290, hex("#FF8A1C"), 0.36, 2.1, "add");
    radialGlow(mid[0], mid[1], nxHalf * 155, hex("#FFD154"), 0.52, 1.8, "add");

    fillPoly([pOuterTop, pInnerTop, pInnerBot, pOuterBot], hex("#FFA824"), 1);

    // Hot white-gold slit core
    const c1 = wallPt(nxCenter - dir * nxHalf * 0.72, lerp(outerTopH, outerBotH, 0.32));
    const c2 = wallPt(nxCenter + dir * nxHalf * 0.72, lerp(innerTopH, innerBotH, 0.35));
    const c3 = wallPt(nxCenter + dir * nxHalf * 0.65, lerp(innerTopH, innerBotH, 0.75));
    const c4 = wallPt(nxCenter - dir * nxHalf * 0.68, lerp(outerTopH, outerBotH, 0.72));
    fillPoly([c1, c2, c3, c4], hex("#FFF5BF"), 0.98);

    // Fierce angled overhanging upper brow eyelid (forms unified `\` `/` Eastwood glare!)
    strokeSeg(pOuterTop[0], pOuterTop[1] - 2, pInnerTop[0], pInnerTop[1] - 1, 4.6, 4.0, hex("#090A0D"), 0.98);
    strokeSeg(pOuterBot[0], pOuterBot[1] + 1, pInnerBot[0], pInnerBot[1] + 1, 2.0, 2.0, hex("#16100C"), 0.75);
  };

  // Both eyes sit cleanly inside the curved dark visor (nx in -0.02..0.94, hT in 0.14..0.60)!
  drawVisorEye(0.28, 0.15, 0.37, 1);
  drawVisorEye(0.68, 0.125, 0.37, -1);

  // Subtle curved visor specular tick between eyes
  const gA = wallPt(0.49, 0.22);
  const gB = wallPt(0.49, 0.49);
  strokeSeg(gA[0], gA[1], gB[0], gB[1], 1.6, 1.2, hex("#4E5664"), 0.48);

  // COCKED 3-SPOKE NYLON SIDE-BRUSH (outer bristle tips stop cleanly <= x=430, well clear of ridge x>=448!)
  const hubPt = tr(topCx + 132, topCy + 98);
  fillEllipse(hubPt[0] + 8, hubPt[1] + 38, 44, 12, -0.1, hex("#1C1520"), 0.3, "mul");

  const spokeAngles = [-0.24, -1.16, 0.76];
  const bristlePale = hex("#F6E7B2");
  const bristleGold = hex("#DEC16D");

  for (let s = 0; s < spokeAngles.length; s++) {
    const a = spokeAngles[s];
    const len = s === 0 ? 50 : s === 1 ? 46 : 44;
    const tipX = hubPt[0] + Math.cos(a) * len;
    const tipY = hubPt[1] + Math.sin(a) * len;
    const ctrlX = hubPt[0] + Math.cos(a - 0.12) * len * 0.55;
    const ctrlY = hubPt[1] + Math.sin(a - 0.12) * len * 0.55;

    for (let b = -2; b <= 2; b++) {
      const ba = a + b * 0.12;
      const bLen = len + (2 - Math.abs(b)) * 5.5;
      const bx = hubPt[0] + Math.cos(ba) * bLen;
      const by = hubPt[1] + Math.sin(ba) * bLen;
      const bcx = hubPt[0] + Math.cos(ba - 0.1) * bLen * 0.58;
      const bcy = hubPt[1] + Math.sin(ba - 0.1) * bLen * 0.58;
      const bp = quadPts(hubPt, [bcx, bcy], [bx, by], 10);
      strokePolyline(bp, (t) => lerp(4.0, 1.3, t), INK, 0.9);
      strokePolyline(bp, (t) => lerp(2.6, 0.9, t), b % 2 === 0 ? bristlePale : bristleGold, 0.96);
    }
    const sp = quadPts(hubPt, [ctrlX, ctrlY], [tipX, tipY], 12);
    strokePolyline(sp, (t) => lerp(8.0, 4.0, t), INK, 0.96);
    strokePolyline(sp, (t) => lerp(5.0, 2.2, t), hex("#525864"), 1);
  }

  fillEllipse(hubPt[0], hubPt[1], 13, 9.5, tilt, INK, 0.98);
  fillEllipse(hubPt[0], hubPt[1] - 1, 9.8, 6.8, tilt, hex("#40454F"), 1);
  fillEllipse(hubPt[0], hubPt[1] - 1.4, 4.0, 2.6, tilt, hex("#D8A84E"), 1);

  // Tremor arcs + crisp tiny static tension ticks floating cleanly in open air between bristles & ridge!
  const trem1: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -0.52 + (i / 10) * 0.58;
    trem1.push([hubPt[0] + Math.cos(a) * 68, hubPt[1] + Math.sin(a) * 68]);
  }
  const trem2: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = -0.46 + (i / 10) * 0.42;
    trem2.push([hubPt[0] + Math.cos(a) * 76, hubPt[1] + Math.sin(a) * 76]);
  }
  strokePolyline(trem1, (t) => 1.0 + Math.sin(t * Math.PI) * 1.4, INK_MID, 0.78);
  strokePolyline(trem2, (t) => 0.8 + Math.sin(t * Math.PI) * 1.0, INK_MID, 0.62);
  // Two subtle crisp golden static-spark ticks near poised draw-hand tip
  strokeSeg(hubPt[0] + 64, hubPt[1] - 28, hubPt[0] + 72, hubPt[1] - 32, 2.0, 0.8, hex("#FFE082"), 0.85);
  strokeSeg(hubPt[0] + 68, hubPt[1] - 6, hubPt[0] + 75, hubPt[1] - 5, 1.8, 0.8, hex("#FFE082"), 0.8);
}

// Right Rival: Defiant Bandito Stubborn Sock leaning ~9° forward-left with visible hollow cuff & organic rug snags!
function drawStubbornSock(): void {
  const rng = makeRng(994411);

  const creamHi = hex("#F5E7CE");
  const creamMid = hex("#E2D0B4");
  const creamShade = hex("#B9A082");
  const creamDeep = hex("#92785E");
  const rimGold = hex("#FFE6A4");

  const stripeBurg = hex("#8F2E2B");
  const stripeBurgHi = hex("#B9443E");
  const stripeBurgSh = hex("#5F1C1A");

  const stripeGold = hex("#C98E2C");
  const stripeGoldHi = hex("#EBB54E");
  const stripeGoldSh = hex("#8C6018");

  const terraHi = hex("#D4785F");
  const terraMid = hex("#B25741");
  const terraSh = hex("#803627");

  // Aggressive forward-left leaning silhouette (scaled up ~12%, planted x~616..906, y~392..740!)
  const sockOutline: Pt[] = joinPaths([
    // Cuff front-to-back top lip (dips forward-left defiantly!)
    cubicPts([698, 412], [730, 392], [786, 384], [824, 404], 16),
    // Back-right cuff & leaning upper shaft
    cubicPts([824, 404], [842, 422], [848, 466], [844, 502], 14),
    // Slouched leaning back ankle crease
    cubicPts([844, 502], [846, 536], [866, 566], [862, 598], 14),
    // Protruding anatomical heel pouch dug deep into crushed rug dimple
    cubicPts([862, 598], [906, 616], [916, 678], [864, 712], 18),
    // Stubbornly planted arch underside
    cubicPts([864, 712], [804, 736], [738, 734], [682, 738], 16),
    // Upturned defiant rounded toe bulb jutting forward-left like a cocked chin!
    cubicPts([682, 738], [622, 740], [608, 678], [648, 646], 18),
    // Top of foot barrel sweeping back to leaning front ankle
    cubicPts([648, 646], [686, 622], [716, 612], [724, 588], 12),
    // Front slouched ankle gather
    cubicPts([724, 588], [696, 564], [696, 526], [708, 496], 12),
    // Forward-leaning front shaft rising through bold athletic stripes to folded cuff brow
    cubicPts([708, 496], [694, 466], [684, 434], [698, 412], 14),
  ]);

  const sockMask = buildPolyMask(sockOutline);

  // Paint rich shaded cream body, curved tilted athletic stripes, vertical knit ribs, anatomical heel/toe gores!
  paintMask(sockMask, (lx, ly, out) => {
    // Forward-leaning cylinder centerline curving from cuff (760, 405) down to ankle (790, 595)
    let cylCenter = 760;
    let cylHalfW = 66;
    if (ly < 510) {
      const t = clamp((ly - 400) / 110, 0, 1);
      cylCenter = lerp(760, 776, t);
      cylHalfW = lerp(68, 64, t);
    } else if (ly < 616) {
      const t = clamp((ly - 510) / 106, 0, 1);
      cylCenter = lerp(776, 788, t);
      cylHalfW = 68 + Math.sin(t * Math.PI) * 12;
    } else {
      cylCenter = lerp(788, 748, clamp((ly - 616) / 120, 0, 1));
      cylHalfW = 122;
    }
    const nx = clamp((lx - cylCenter) / cylHalfW, -1, 1);

    // Unified lighting: warm golden upper-right sunlit rim + rich creamy volume (NO white blowout!)
    const lit = clamp(0.54 + nx * 0.25 + (ly < 490 ? 0.1 : -0.04) - Math.pow(nx, 2) * 0.18, 0, 1);
    if (lit > 0.56) lerpRGB(creamMid, creamHi, (lit - 0.56) / 0.44, out);
    else lerpRGB(creamShade, creamMid, lit / 0.56, out);

    // Core cylinder shadow turning left-front toward the vacuum (opposite upper-right window sun!)
    const leftCore = smoothstep(-0.2, -0.92, nx);
    lerpRGB(out, creamDeep, leftCore * 0.28, out);

    // Crisp sunlit golden rim along right-back edge facing high-noon window!
    const backRim = smoothstep(0.68, 0.98, nx) * smoothstep(690, 420, ly);
    lerpRGB(out, rimGold, backRim * 0.52, out);

    // Intentional vertical athletic knit ribs (clean gentle frequency -> crisp look & small PNG!)
    if (ly < 606) {
      const rib = Math.sin(nx * 16.0);
      const ribAmp = ly < 484 ? 10.5 : 5.0;
      out[0] += rib * ribAmp;
      out[1] += rib * ribAmp * 0.9;
      out[2] += rib * ribAmp * 0.8;
    }

    // Tilted 3D curved athletic stripes leaning forward-left with the cuff!
    const curveY = ly - (1 - nx * nx) * 14 - (lx - 760) * 0.12;

    // Stripe 1: Deep rust-burgundy
    if (curveY > 466 && curveY < 492) {
      const blend = smoothstep(466, 469, curveY) * smoothstep(492, 489, curveY);
      const col =
        nx > 0
          ? lerpRGB(stripeBurg, stripeBurgHi, nx * 0.65, [0, 0, 0])
          : lerpRGB(stripeBurg, stripeBurgSh, -nx * 0.72, [0, 0, 0]);
      out[0] = lerp(out[0], col[0], blend);
      out[1] = lerp(out[1], col[1], blend);
      out[2] = lerp(out[2], col[2], blend);
    }

    // Stripe 2: Warm mustard-ochre
    if (curveY > 504 && curveY < 528) {
      const blend = smoothstep(504, 507, curveY) * smoothstep(528, 525, curveY);
      const col =
        nx > 0
          ? lerpRGB(stripeGold, stripeGoldHi, nx * 0.65, [0, 0, 0])
          : lerpRGB(stripeGold, stripeGoldSh, -nx * 0.72, [0, 0, 0]);
      out[0] = lerp(out[0], col[0], blend);
      out[1] = lerp(out[1], col[1], blend);
      out[2] = lerp(out[2], col[2], blend);
    }

    // Anatomical curved HEATHER-TERRACOTTA HEEL GORE (swept back-right arc, NOT a round circle!)
    const heelBoundX = 812 + Math.pow((ly - 654) / 62, 2) * 26;
    if (lx > heelBoundX && ly > 596 && ly < 726) {
      const hm = smoothstep(heelBoundX, heelBoundX + 4, lx) * smoothstep(596, 616, ly);
      const hx = clamp((lx - 854) / 56, -1, 1);
      const hy = clamp((ly - 658) / 58, -1, 1);
      const hLit = clamp(0.55 + hx * 0.38 - hy * 0.34, 0, 1);
      const hCol =
        hLit > 0.5
          ? lerpRGB(terraMid, terraHi, (hLit - 0.5) * 2, [0, 0, 0])
          : lerpRGB(terraSh, terraMid, hLit * 2, [0, 0, 0]);
      // Subtle rib tint along heel gore
      const hRib = Math.sin((ly - 600) * 0.25) * 4;
      out[0] = lerp(out[0], hCol[0] + hRib, hm);
      out[1] = lerp(out[1], hCol[1] + hRib * 0.8, hm);
      out[2] = lerp(out[2], hCol[2] + hRib * 0.7, hm);
    }

    // Anatomical curved HEATHER-TERRACOTTA TOE CAP (natural curved arc across front foot, NOT a flat circle!)
    const toeBoundX = 688 - Math.pow((ly - 688) / 56, 2) * 22;
    if (lx < toeBoundX && ly > 630) {
      const tm = smoothstep(toeBoundX, toeBoundX - 4, lx) * smoothstep(630, 640, ly);
      const tx = clamp((lx - 650) / 46, -1, 1);
      const ty = clamp((ly - 686) / 48, -1, 1);
      const tLit = clamp(0.52 + tx * 0.25 - ty * 0.42, 0, 1);
      const tCol =
        tLit > 0.5
          ? lerpRGB(terraMid, terraHi, (tLit - 0.5) * 2, [0, 0, 0])
          : lerpRGB(terraSh, terraMid, tLit * 2, [0, 0, 0]);
      const tRib = Math.sin((ly - 635) * 0.28) * 3.5;
      out[0] = lerp(out[0], tCol[0] + tRib, tm);
      out[1] = lerp(out[1], tCol[1] + tRib * 0.8, tm);
      out[2] = lerp(out[2], tCol[2] + tRib * 0.7, tm);
    }

    // Grounded underside AO against rug pile
    const botDark = smoothstep(696, 738, ly) * 0.26;
    out[0] *= 1 - botDark;
    out[1] *= 1 - botDark;
    out[2] *= 1 - botDark;
    return 1;
  });

  // VISIBLE HOLLOW RIBBED CUFF OPENING nestled cleanly inside upper shaft lip!
  const openingPts = ellipsePts(761, 409, 51, 11.5, -0.11, 48);
  fillPoly(openingPts, hex("#3B2820"), 0.96);
  fillEllipse(761, 411, 41, 7.6, -0.11, hex("#231611"), 0.95);
  // Subtle sunlit inner back lip highlight inside cuff rim
  strokePolyline(
    cubicPts([718, 408], [744, 399], [782, 398], [806, 407], 14),
    2.4,
    hex("#B59878"),
    0.7
  );

  // Chunky folded-over front bandito cuff lip draping forward-left with ONE crisp scowling V-fold!
  const cuffFront = cubicPts([693, 416], [724, 434], [784, 424], [826, 406], 18);
  strokePolyline(cuffFront, 3.0, INK_MID, 0.72);
  // Folded-down ribbed cuff bottom edge angled aggressively forward-left
  const cuffFold = cubicPts([688, 456], [724, 436], [786, 432], [842, 452], 18);
  strokePolyline(cuffFold, (t) => 1.8 + Math.sin(t * Math.PI) * 1.6, INK_MID, 0.8);
  // ONE deep defiant shadowed brow crease (REPLACES the sleeping-eyelid curves!)
  strokePolyline(
    cubicPts([702, 444], [728, 452], [750, 462], [776, 446], 14),
    (t) => 1.6 + Math.sin(t * Math.PI) * 2.4,
    hex("#7A5E47"),
    0.72
  );

  // Natural asymmetric slouched ankle compression gathers (curving along leaning body!)
  const gather1 = quadPts([702, 548], [756, 568], [840, 550], 16);
  strokePolyline(gather1, (t) => 1.8 + Math.sin(t * Math.PI) * 2.2, hex("#83684F"), 0.68);
  strokePolyline(
    gather1.map((p) => [p[0], p[1] - 4] as Pt),
    (t) => 1.4 + Math.sin(t * Math.PI) * 2.0,
    hex("#F7EAD4"),
    0.55
  );
  const gather2 = quadPts([724, 594], [772, 610], [832, 586], 16);
  strokePolyline(gather2, (t) => 1.6 + Math.sin(t * Math.PI) * 1.8, hex("#83684F"), 0.58);

  // Curved stitched heel-gore & toe-cap seam ticks matching anatomical curved patches
  for (let i = 1; i <= 7; i++) {
    const ty = 606 + i * 15;
    const tx = 812 + Math.pow((ty - 654) / 62, 2) * 26;
    strokeSeg(tx - 3.5, ty, tx + 3.5, ty - 1, 1.8, 1.8, INK_MID, 0.66);
  }
  for (let i = 1; i <= 6; i++) {
    const ty = 640 + i * 14.5;
    const tx = 688 - Math.pow((ty - 688) / 56, 2) * 22;
    strokeSeg(tx - 3.5, ty + 1, tx + 3.5, ty - 1, 1.8, 1.8, INK_MID, 0.66);
  }

  // Confident warm dark-umber ink silhouette outline
  strokePolyline(sockOutline, 3.8, INK, 0.96, true);

  // Subtle loose fuzz whiskers & one curly stray thread off back cuff
  for (let i = 0; i < 16; i++) {
    const idx = Math.floor((i / 16) * sockOutline.length);
    const p = sockOutline[idx];
    const dirX = p[0] < 760 ? -1 : 1;
    strokeSeg(p[0], p[1], p[0] + dirX * (4 + rng() * 5.5), p[1] + (rng() - 0.5) * 7, 1.2, 0.6, INK_SOFT, 0.52);
  }
  const stray = cubicPts([844, 466], [872, 454], [858, 492], [886, 488], 16);
  strokePolyline(stray, 1.6, INK_SOFT, 0.7);
  strokePolyline(stray.map((p) => [p[0] - 0.6, p[1] - 0.6] as Pt), 0.9, creamHi, 0.72);

  // ORGANIC ASYMMETRIC SNAGGED RUG-PILE TUFTS gripping the sock underside!
  const drawRugTuft = (x: number, y: number, h: number, tiltX: number, col: RGB): void => {
    const p = cubicPts([x - 4, y + 6], [x - 5 + tiltX, y - h], [x + 5 + tiltX, y - h * 0.9], [x + 4, y + 5], 12);
    strokePolyline(p, 3.2, INK, 0.85);
    strokePolyline(p, 1.8, col, 0.96);
  };
  drawRugTuft(636, 728, 12, -7, hex("#EBD9BA"));
  drawRugTuft(648, 735, 8, -3, hex("#C98E68"));
  // Cluster 2: snagging underside near rear heel depression!
  drawRugTuft(812, 728, 10, 4, hex("#EBD9BA"));
  drawRugTuft(834, 724, 12, 8, hex("#CE9570"));
  // Two taut pulled wool threads stretching softly from rug pile up to the sock base seam!
  const pull1 = quadPts([622, 744], [636, 734], [648, 724], 10);
  strokePolyline(pull1, 2.2, INK_SOFT, 0.62);
  strokePolyline(pull1, 1.1, hex("#EFE0C4"), 0.88);
  const pull2 = quadPts([876, 734], [860, 720], [848, 706], 10);
  strokePolyline(pull2, 2.2, INK_SOFT, 0.62);
  strokePolyline(pull2, 1.1, hex("#EFE0C4"), 0.88);
}

// Dead-center bouncing wispy gray dust-bunny tumbleweed with clear sunlit breathing room!
function drawDustBunnyTumbleweed(): void {
  const rng = makeRng(771133);
  const cx = 548;
  const cy = 678;

  // Soft bouncing contact shadow underneath
  fillEllipse(cx + 2, cy + 44, 34, 9.5, 0, hex("#2A1D28"), 0.34, "mul");

  // Curved skip/bounce motion arcs trailing from right (rolled across duel gap!)
  strokePolyline(quadPts([608, 700], [588, 676], [570, 690], 12), (t) => 1.0 + Math.sin(t * Math.PI) * 1.4, INK_MID, 0.62);
  strokePolyline(quadPts([634, 706], [620, 692], [610, 702], 10), (t) => 0.8 + Math.sin(t * Math.PI) * 1.0, INK_MID, 0.45);

  // Curled radiating hair/lint tendrils
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const r0 = 16;
    const r1 = 33 + rng() * 14;
    const curl = (rng() > 0.5 ? 1 : -1) * 0.5;
    const p0: Pt = [cx + Math.cos(a) * r0, cy + Math.sin(a) * r0];
    const p1: Pt = [cx + Math.cos(a + curl * 0.4) * (r1 * 0.72), cy + Math.sin(a + curl * 0.4) * (r1 * 0.72)];
    const p2: Pt = [cx + Math.cos(a + curl) * r1, cy + Math.sin(a + curl) * r1];
    strokePolyline(quadPts(p0, p1, p2, 10), (t) => lerp(2.0, 0.9, t), INK_MID, 0.74);
  }

  const puffs: Array<[number, number, number]> = [
    [-14, -5, 14],
    [2, -15, 16],
    [15, -3, 13.5],
    [11, 10, 14.5],
    [-8, 11, 15],
    [0, 0, 17],
  ];
  for (let i = 0; i < puffs.length; i++) {
    const [dx, dy, r] = puffs[i];
    fillEllipse(cx + dx, cy + dy, r + 2.2, r * 0.9 + 2.2, 0, INK, 0.85);
  }
  for (let i = 0; i < puffs.length; i++) {
    const [dx, dy, r] = puffs[i];
    fillEllipse(cx + dx, cy + dy, r, r * 0.9, 0, hex("#9D948B"), 0.96);
    fillEllipse(cx + dx + r * 0.16, cy + dy - r * 0.18, r * 0.72, r * 0.62, -0.2, hex("#D8D0C5"), 0.9);
    fillEllipse(cx + dx + r * 0.34, cy + dy - r * 0.3, r * 0.42, r * 0.34, -0.3, hex("#FFF0C8"), 0.56);
  }
  strokePolyline(cubicPts([cx - 12, cy + 4], [cx - 4, cy - 15], [cx + 15, cy - 5], [cx + 6, cy + 12], 14), 1.4, INK_SOFT, 0.58);
}

// Smooth diagonal high-noon window sunbeam (intensity fades strictly to 0 inside polygon -> zero hard edge!)
function drawHighNoonSunbeam(): void {
  const rng = makeRng(445566);
  const beamPoly: Pt[] = [
    [760, -10],
    [1030, -10],
    [1030, 220],
    [760, 1024],
    [180, 1024],
  ];
  fillPoly(
    beamPoly,
    (x, y, out) => {
      const t = clamp(y / 1000, 0, 1);
      const center = lerp(930, 520, t);
      const halfW = lerp(145, 290, t);
      const d = Math.abs(x - center) / halfW;
      // Smooth bell falloff hitting 0 cleanly before polygon edge!
      const edge = smoothstep(1.0, 0.15, d);
      const fadeY = smoothstep(0.0, 0.08, t) * (1 - t * 0.36);
      out[0] = 255;
      out[1] = 234;
      out[2] = 160;
      return edge * edge * fadeY * 0.28;
    },
    1,
    "screen"
  );

  // Soft golden spotlight pool directly kissing the open sunlit duel gap & tumbleweed!
  radialGlow(548, 678, 175, hex("#FFE89C"), 0.18, 1.85, "add");

  // ~20 delicate soft floating dust motes confined cleanly inside upper-middle sunlit shaft (none cluttering cuff!)
  for (let i = 0; i < 20; i++) {
    const t = 0.08 + rng() * 0.68;
    const y = t * 900;
    const center = lerp(925, 535, t);
    const spread = lerp(95, 210, t);
    const x = center + (rng() - 0.5) * spread;
    // Keep motes cleanly off the sock cuff silhouette
    if (x > 665 && x < 860 && y > 375 && y < 535) continue;
    const r = 1.1 + rng() * 1.9;
    const a = 0.35 + rng() * 0.38;
    radialGlow(x, y, r * 3.0, hex("#FFEBA0"), a * 0.3, 2.0, "add");
    fillEllipse(x, y, r, r, 0, hex("#FFF8DC"), a);
  }
}

// 2x2 box-filter downsample from 2048x2048 -> 1024x1024
function downsample2x2(): Uint8Array {
  const out = new Uint8Array(OUT_W * OUT_H * 3);
  const stride = W * 3;
  for (let y = 0; y < OUT_H; y++) {
    const sy = y * 2;
    const rowA = sy * stride;
    const rowB = rowA + stride;
    const dRow = y * OUT_W * 3;
    for (let x = 0; x < OUT_W; x++) {
      const sx = x * 6;
      const d = dRow + x * 3;
      out[d] = (fb[rowA + sx] + fb[rowA + sx + 3] + fb[rowB + sx] + fb[rowB + sx + 3] + 2) >> 2;
      out[d + 1] = (fb[rowA + sx + 1] + fb[rowA + sx + 4] + fb[rowB + sx + 1] + fb[rowB + sx + 4] + 2) >> 2;
      out[d + 2] = (fb[rowA + sx + 2] + fb[rowA + sx + 5] + fb[rowB + sx + 2] + fb[rowB + sx + 5] + 2) >> 2;
    }
  }
  return out;
}

// Deterministic lossless PNG encoder choosing smallest across filter & deflate strategy candidates
const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf: Uint8Array, start = 0, end = buf.length): number {
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function writeChunk(type: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, data.length, false);
  chunk[4] = type.charCodeAt(0);
  chunk[5] = type.charCodeAt(1);
  chunk[6] = type.charCodeAt(2);
  chunk[7] = type.charCodeAt(3);
  chunk.set(data, 8);
  view.setUint32(8 + data.length, crc32(chunk, 4, 8 + data.length), false);
  return chunk;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function buildFilteredStream(rgb: Uint8Array, width: number, height: number, forcePaeth: boolean): Uint8Array {
  const bpp = 3;
  const rowBytes = width * bpp;
  const raw = new Uint8Array((rowBytes + 1) * height);
  const cand = new Uint8Array(rowBytes);
  const bestRow = new Uint8Array(rowBytes);

  for (let y = 0; y < height; y++) {
    const rOff = y * rowBytes;
    const pOff = (y - 1) * rowBytes;
    let bestFilter = 0;
    let bestScore = Infinity;

    const fStart = forcePaeth ? 4 : 0;
    const fEnd = forcePaeth ? 5 : 5;
    for (let f = fStart; f < fEnd; f++) {
      let score = 0;
      for (let x = 0; x < rowBytes; x++) {
        const cur = rgb[rOff + x];
        const left = x >= bpp ? rgb[rOff + x - bpp] : 0;
        const up = y > 0 ? rgb[pOff + x] : 0;
        const ul = y > 0 && x >= bpp ? rgb[pOff + x - bpp] : 0;
        let v = cur;
        if (f === 1) v = (cur - left) & 255;
        else if (f === 2) v = (cur - up) & 255;
        else if (f === 3) v = (cur - ((left + up) >> 1)) & 255;
        else if (f === 4) v = (cur - paeth(left, up, ul)) & 255;
        cand[x] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestFilter = f;
        bestRow.set(cand);
      }
    }

    const outRow = y * (rowBytes + 1);
    raw[outRow] = bestFilter;
    raw.set(bestRow, outRow + 1);
  }
  return raw;
}

function encodePNG(rgb: Uint8Array, width: number, height: number): Uint8Array {
  const adaptive = buildFilteredStream(rgb, width, height, false);
  const allPaeth = buildFilteredStream(rgb, width, height, true);

  let bestIdat = zlib.deflateSync(adaptive, { level: 9, strategy: zlib.constants.Z_DEFAULT_STRATEGY });
  const c2 = zlib.deflateSync(adaptive, { level: 9, strategy: zlib.constants.Z_FILTERED });
  if (c2.length < bestIdat.length) bestIdat = c2;
  const c3 = zlib.deflateSync(allPaeth, { level: 9, strategy: zlib.constants.Z_DEFAULT_STRATEGY });
  if (c3.length < bestIdat.length) bestIdat = c3;
  const c4 = zlib.deflateSync(allPaeth, { level: 9, strategy: zlib.constants.Z_FILTERED });
  if (c4.length < bestIdat.length) bestIdat = c4;

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width, false);
  ihdrView.setUint32(4, height, false);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = writeChunk("IHDR", ihdr);
  const idatChunk = writeChunk("IDAT", bestIdat);
  const iendChunk = writeChunk("IEND", new Uint8Array(0));

  const png = new Uint8Array(sig.length + ihdrChunk.length + idatChunk.length + iendChunk.length);
  let pos = 0;
  png.set(sig, pos); pos += sig.length;
  png.set(ihdrChunk, pos); pos += ihdrChunk.length;
  png.set(idatChunk, pos); pos += idatChunk.length;
  png.set(iendChunk, pos);
  return png;
}

// Render pipeline
drawBackground();
drawFloorboards();
drawRugAndSwath();
drawBrakeSkids();
drawCastShadows();
drawRobotVacuum();
drawStubbornSock();
drawDustBunnyTumbleweed();
drawHighNoonSunbeam();

const finalRGB = downsample2x2();
const png = encodePNG(finalRGB, OUT_W, OUT_H);

if (OUT_W !== 1024 || OUT_H !== 1024) {
  throw new Error("Invalid output dimensions");
}
if (png.length > 1048576) {
  throw new Error("PNG exceeds 1 MiB limit");
}

const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
