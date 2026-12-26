import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ============================================================================
// Hamster vs. Croissant: The Wordless Rescue
// C01: Diagonal Mountaineer Haul — Baker's-Twine Harness & Towel Escape Chute
// Pure Node 22 erasable TypeScript, zero external deps, 100% deterministic.
// Master canvas: 2048 x 2048 -> 2x2 box-downsample -> 1024 x 1024 RGB24 PNG.
// ============================================================================

const W = 2048;
const H = 2048;
const OUT_W = 1024;
const OUT_H = 1024;

type RGB = readonly [number, number, number];
type Pt = readonly [number, number];

// Storybook palette — gouache & dark-umber ink (#23160E)
const INK: RGB = [35, 22, 14];
const INK_SOFT: RGB = [62, 39, 24];

// ----------------------------------------------------------------------------
// Deterministic PRNG & Math Helpers
// ----------------------------------------------------------------------------
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2i(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  h = (h ^ (h >>> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2i(xi, yi, seed);
  const b = hash2i(xi + 1, yi, seed);
  const c = hash2i(xi, yi + 1, seed);
  const d = hash2i(xi + 1, yi + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const s = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    a[2] + (b[2] - a[2]) * s,
  ];
}

function cubicPoint(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const x = mt2 * mt * p0[0] + 3 * mt2 * t * p1[0] + 3 * mt * t2 * p2[0] + t2 * t * p3[0];
  const y = mt2 * mt * p0[1] + 3 * mt2 * t * p1[1] + 3 * mt * t2 * p2[1] + t2 * t * p3[1];
  return [x, y];
}

function sampleCubic(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    pts.push(cubicPoint(p0, p1, p2, p3, i / steps));
  }
  return pts;
}

function catmullRomClosed(ctrl: readonly Pt[], segPerSpan: number): Pt[] {
  const n = ctrl.length;
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n];
    const p1 = ctrl[i];
    const p2 = ctrl[(i + 1) % n];
    const p3 = ctrl[(i + 2) % n];
    for (let s = 0; s < segPerSpan; s++) {
      const t = s / segPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  return out;
}

function catmullRomOpen(ctrl: readonly Pt[], segPerSpan: number): Pt[] {
  const n = ctrl.length;
  if (n < 2) return ctrl.slice();
  const out: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = ctrl[i === 0 ? 0 : i - 1];
    const p1 = ctrl[i];
    const p2 = ctrl[i + 1];
    const p3 = ctrl[i + 2 < n ? i + 2 : n - 1];
    const endS = i === n - 2 ? segPerSpan : segPerSpan - 1;
    for (let s = 0; s <= endS; s++) {
      const t = s / segPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      out.push([x, y]);
    }
  }
  return out;
}

// ----------------------------------------------------------------------------
// Fast 2048x2048 RGB Rasterizer with Scanline Poly, AA Capsules & BBox Masks
// ----------------------------------------------------------------------------
const buf = new Uint8Array(W * H * 3);

function polyBBox(pts: readonly Pt[]): [number, number, number, number] {
  let minX = pts[0][0];
  let maxX = pts[0][0];
  let minY = pts[0][1];
  let maxY = pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const px = pts[i][0];
    const py = pts[i][1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  return [
    Math.max(0, Math.floor(minX) - 1),
    Math.max(0, Math.floor(minY) - 1),
    Math.min(W - 1, Math.ceil(maxX) + 1),
    Math.min(H - 1, Math.ceil(maxY) + 1),
  ];
}

// Scanline polygon fill (non-AA sharp on 2048 -> clean 2x2 SSAA on 1024).
// Optional callback shades each pixel (x, y) -> void using fast direct buffer access.
function fillPolySolid(pts: readonly Pt[], color: RGB, alpha = 1): void {
  const n = pts.length;
  if (n < 3) return;
  const [, minY, , maxY] = polyBBox(pts);
  const xs = new Float64Array(n + 4);
  const cr = color[0];
  const cg = color[1];
  const cb = color[2];
  const invA = 1 - alpha;
  const sr = cr * alpha;
  const sg = cg * alpha;
  const sb = cb * alpha;

  for (let y = minY; y <= maxY; y++) {
    const sy = y + 0.5;
    let count = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const y0 = pts[j][1];
      const y1 = pts[i][1];
      if ((y0 <= sy && y1 > sy) || (y1 <= sy && y0 > sy)) {
        const t = (sy - y0) / (y1 - y0);
        xs[count++] = pts[j][0] + t * (pts[i][0] - pts[j][0]);
      }
    }
    // Insertion sort (count is tiny, usually 2-6)
    for (let a = 1; a < count; a++) {
      const key = xs[a];
      let b = a - 1;
      while (b >= 0 && xs[b] > key) {
        xs[b + 1] = xs[b];
        b--;
      }
      xs[b + 1] = key;
    }
    const rowOff = y * W * 3;
    for (let k = 0; k + 1 < count; k += 2) {
      const xStart = Math.max(0, Math.floor(xs[k] + 0.5));
      const xEnd = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      if (alpha >= 0.999) {
        for (let x = xStart; x <= xEnd; x++) {
          const idx = rowOff + x * 3;
          buf[idx] = cr;
          buf[idx + 1] = cg;
          buf[idx + 2] = cb;
        }
      } else {
        for (let x = xStart; x <= xEnd; x++) {
          const idx = rowOff + x * 3;
          buf[idx] = buf[idx] * invA + sr;
          buf[idx + 1] = buf[idx + 1] * invA + sg;
          buf[idx + 2] = buf[idx + 2] * invA + sb;
        }
      }
    }
  }
}

function fillPolyLinear(
  pts: readonly Pt[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  c0: RGB,
  c1: RGB,
  alpha = 1
): void {
  const n = pts.length;
  if (n < 3) return;
  const [, minY, , maxY] = polyBBox(pts);
  const xs = new Float64Array(n + 4);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const invLen2 = 1 / Math.max(1e-6, dx * dx + dy * dy);
  const invA = 1 - alpha;

  for (let y = minY; y <= maxY; y++) {
    const sy = y + 0.5;
    let count = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const py0 = pts[j][1];
      const py1 = pts[i][1];
      if ((py0 <= sy && py1 > sy) || (py1 <= sy && py0 > sy)) {
        const t = (sy - py0) / (py1 - py0);
        xs[count++] = pts[j][0] + t * (pts[i][0] - pts[j][0]);
      }
    }
    for (let a = 1; a < count; a++) {
      const key = xs[a];
      let b = a - 1;
      while (b >= 0 && xs[b] > key) {
        xs[b + 1] = xs[b];
        b--;
      }
      xs[b + 1] = key;
    }
    const rowOff = y * W * 3;
    const baseT = (sy - y0) * dy * invLen2;
    const dtx = dx * invLen2;
    for (let k = 0; k + 1 < count; k += 2) {
      const xStart = Math.max(0, Math.floor(xs[k] + 0.5));
      const xEnd = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xStart; x <= xEnd; x++) {
        let t = baseT + (x + 0.5 - x0) * dtx;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const r = c0[0] + (c1[0] - c0[0]) * t;
        const g = c0[1] + (c1[1] - c0[1]) * t;
        const b = c0[2] + (c1[2] - c0[2]) * t;
        const idx = rowOff + x * 3;
        if (alpha >= 0.999) {
          buf[idx] = r;
          buf[idx + 1] = g;
          buf[idx + 2] = b;
        } else {
          buf[idx] = buf[idx] * invA + r * alpha;
          buf[idx + 1] = buf[idx + 1] * invA + g * alpha;
          buf[idx + 2] = buf[idx + 2] * invA + b * alpha;
        }
      }
    }
  }
}

interface PolyMask {
  readonly x0: number;
  readonly y0: number;
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
}

function buildPolyMask(pts: readonly Pt[]): PolyMask {
  const [x0, y0, x1, y1] = polyBBox(pts);
  const mw = x1 - x0 + 1;
  const mh = y1 - y0 + 1;
  const data = new Uint8Array(mw * mh);
  const n = pts.length;
  const xs = new Float64Array(n + 4);
  for (let y = y0; y <= y1; y++) {
    const sy = y + 0.5;
    let count = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const py0 = pts[j][1];
      const py1 = pts[i][1];
      if ((py0 <= sy && py1 > sy) || (py1 <= sy && py0 > sy)) {
        const t = (sy - py0) / (py1 - py0);
        xs[count++] = pts[j][0] + t * (pts[i][0] - pts[j][0]);
      }
    }
    for (let a = 1; a < count; a++) {
      const key = xs[a];
      let b = a - 1;
      while (b >= 0 && xs[b] > key) {
        xs[b + 1] = xs[b];
        b--;
      }
      xs[b + 1] = key;
    }
    const rowOff = (y - y0) * mw;
    for (let k = 0; k + 1 < count; k += 2) {
      const s = Math.max(x0, Math.floor(xs[k] + 0.5));
      const e = Math.min(x1, Math.floor(xs[k + 1] - 0.5));
      for (let x = s; x <= e; x++) {
        data[rowOff + (x - x0)] = 255;
      }
    }
  }
  return { x0, y0, w: mw, h: mh, data };
}

function fillEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  color: RGB,
  alpha = 1,
  softness = 1.2
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const extX = Math.hypot(rx * cos, ry * sin) + softness + 2;
  const extY = Math.hypot(rx * sin, ry * cos) + softness + 2;
  const x0 = Math.max(0, Math.floor(cx - extX));
  const x1 = Math.min(W - 1, Math.ceil(cx + extX));
  const y0 = Math.max(0, Math.floor(cy - extY));
  const y1 = Math.min(H - 1, Math.ceil(cy + extY));
  const invRx = 1 / rx;
  const invRy = 1 / ry;
  const avgR = Math.min(rx, ry);
  const cr = color[0];
  const cg = color[1];
  const cb = color[2];

  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    const rowOff = y * W * 3;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const lx = (dx * cos + dy * sin) * invRx;
      const ly = (-dx * sin + dy * cos) * invRy;
      const d = Math.sqrt(lx * lx + ly * ly);
      const sd = (d - 1) * avgR;
      if (sd > softness) continue;
      let cov = 1;
      if (sd > -softness) {
        cov = 0.5 - sd / (2 * softness);
      }
      const a = cov * alpha;
      const invA = 1 - a;
      const idx = rowOff + x * 3;
      buf[idx] = buf[idx] * invA + cr * a;
      buf[idx + 1] = buf[idx + 1] * invA + cg * a;
      buf[idx + 2] = buf[idx + 2] * invA + cb * a;
    }
  }
}

function fillRadialGlow(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  angle: number,
  color: RGB,
  maxAlpha: number,
  power = 1.6
): void {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const extX = Math.hypot(rx * cos, ry * sin) + 2;
  const extY = Math.hypot(rx * sin, ry * cos) + 2;
  const x0 = Math.max(0, Math.floor(cx - extX));
  const x1 = Math.min(W - 1, Math.ceil(cx + extX));
  const y0 = Math.max(0, Math.floor(cy - extY));
  const y1 = Math.min(H - 1, Math.ceil(cy + extY));
  const invRx = 1 / rx;
  const invRy = 1 / ry;
  const cr = color[0];
  const cg = color[1];
  const cb = color[2];

  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    const rowOff = y * W * 3;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const lx = (dx * cos + dy * sin) * invRx;
      const ly = (-dx * sin + dy * cos) * invRy;
      const d2 = lx * lx + ly * ly;
      if (d2 >= 1) continue;
      const a = Math.pow(1 - Math.sqrt(d2), power) * maxAlpha;
      const invA = 1 - a;
      const idx = rowOff + x * 3;
      buf[idx] = buf[idx] * invA + cr * a;
      buf[idx + 1] = buf[idx + 1] * invA + cg * a;
      buf[idx + 2] = buf[idx + 2] * invA + cb * a;
    }
  }
}

function drawCapsuleAA(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  r: number,
  color: RGB,
  alpha = 1
): void {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1) - r - 2));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + r + 2));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1) - r - 2));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + r + 2));
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len2 = dx * dx + dy * dy;
  const invLen2 = len2 > 1e-8 ? 1 / len2 : 0;
  const cr = color[0];
  const cg = color[1];
  const cb = color[2];
  const aa = 0.85;

  for (let y = minY; y <= maxY; y++) {
    const py = y + 0.5;
    const rowOff = y * W * 3;
    for (let x = minX; x <= maxX; x++) {
      const px = x + 0.5;
      let t = len2 > 1e-8 ? ((px - x0) * dx + (py - y0) * dy) * invLen2 : 0;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const cx = x0 + t * dx;
      const cy = y0 + t * dy;
      const dist = Math.hypot(px - cx, py - cy);
      if (dist > r + aa) continue;
      let cov = 1;
      if (dist > r - aa) cov = (r + aa - dist) / (2 * aa);
      const a = cov * alpha;
      const invA = 1 - a;
      const idx = rowOff + x * 3;
      buf[idx] = buf[idx] * invA + cr * a;
      buf[idx + 1] = buf[idx + 1] * invA + cg * a;
      buf[idx + 2] = buf[idx + 2] * invA + cb * a;
    }
  }
}

function strokePolyline(
  pts: readonly Pt[],
  width: number,
  color: RGB,
  closed = false,
  alpha = 1
): void {
  const n = pts.length;
  if (n < 2) return;
  const r = width * 0.5;
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    drawCapsuleAA(a[0], a[1], b[0], b[1], r, color, alpha);
  }
}

function strokePolylineTapered(
  pts: readonly Pt[],
  widthFn: (t: number) => number,
  color: RGB,
  alpha = 1
): void {
  const n = pts.length;
  if (n < 2) return;
  const r0 = widthFn(0) * 0.5;
  const aa = 0.85;
  // Use single-pass bbox per segment
  const cr = color[0];
  const cg = color[1];
  const cb = color[2];
  for (let i = 0; i < n - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ra = widthFn(i / (n - 1)) * 0.5;
    const rb = widthFn((i + 1) / (n - 1)) * 0.5;
    const maxR = Math.max(ra, rb, r0 * 0.01);
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0]) - maxR - 2));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + maxR + 2));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1]) - maxR - 2));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + maxR + 2));
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len2 = dx * dx + dy * dy;
    const invLen2 = len2 > 1e-8 ? 1 / len2 : 0;
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      const rowOff = y * W * 3;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        let t = len2 > 1e-8 ? ((px - a[0]) * dx + (py - a[1]) * dy) * invLen2 : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const dist = Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
        const rad = ra + (rb - ra) * t;
        if (dist > rad + aa) continue;
        let cov = 1;
        if (dist > rad - aa) cov = (rad + aa - dist) / (2 * aa);
        const al = cov * alpha;
        const invA = 1 - al;
        const idx = rowOff + x * 3;
        buf[idx] = buf[idx] * invA + cr * al;
        buf[idx + 1] = buf[idx + 1] * invA + cg * al;
        buf[idx + 2] = buf[idx + 2] * invA + cb * al;
      }
    }
  }
}

// ============================================================================
// SCENE LAYER 1: Cozy Sunlit Morning Kitchen Counter (Backsplash, Oak, Lip, Apron)
// ============================================================================
function renderKitchenBackground(): void {
  const counterTopY = 530;
  const trimTopY = 516;
  const trimBotY = 564;
  const lipTopY = 1696;
  const lipChamferY = 1719;
  const lipBotY = 1768;

  // --- 1A. Warm Sunlit Plain Cream-Plaster Backsplash (y: 0..530) ---
  for (let y = 0; y < trimTopY; y++) {
    const rowOff = y * W * 3;
    const yVign = 1 - 0.055 * smoothstep(230, 0, y) - 0.035 * smoothstep(390, trimTopY, y);
    for (let x = 0; x < W; x++) {
      const xBias = 1.02 - 0.095 * smoothstep(280, W, x);
      // Soft diagonal 32° morning window sunbeams slanting upper-left -> lower-right
      const beamCoord = x - y * 0.625;
      const b1 = smoothstep(-100, 140, beamCoord) * (1 - smoothstep(460, 740, beamCoord));
      const b2 = smoothstep(800, 980, beamCoord) * (1 - smoothstep(1180, 1440, beamCoord));
      const sun = (b1 * 0.9 + b2 * 0.44) * smoothstep(trimTopY + 10, 40, y);

      // Gentle smooth plaster tonal wash (no high-frequency noise)
      const wash = Math.sin(x * 0.0045 + 0.4) * Math.cos(y * 0.0075 + 1.1) * 3.2;
      const r = (246 + wash) * yVign * xBias + sun * 14;
      const g = (236 + wash * 0.92) * yVign * xBias + sun * 13;
      const b = (215 + wash * 0.78) * yVign * xBias + sun * 8;

      const idx = rowOff + x * 3;
      buf[idx] = clamp(r, 0, 255);
      buf[idx + 1] = clamp(g, 0, 255);
      buf[idx + 2] = clamp(b, 0, 255);
    }
  }

  // Subtle cream plaster trim rail (y: 516..530)
  for (let y = trimTopY; y < counterTopY; y++) {
    const t = (y - trimTopY) / (counterTopY - trimTopY);
    const rowOff = y * W * 3;
    const baseShade = t < 0.35 ? 1.04 : lerp(0.98, 0.87, smoothstep(0.35, 1, t));
    for (let x = 0; x < W; x++) {
      const sun = smoothstep(100, 560, x) * (1 - smoothstep(980, 1650, x)) * 10;
      const idx = rowOff + x * 3;
      buf[idx] = clamp((242 + sun) * baseShade, 0, 255);
      buf[idx + 1] = clamp((228 + sun * 0.9) * baseShade, 0, 255);
      buf[idx + 2] = clamp((200 + sun * 0.65) * baseShade, 0, 255);
    }
  }
  drawCapsuleAA(0, trimTopY, W, trimTopY, 1.8, [196, 174, 140], 0.75);
  drawCapsuleAA(0, counterTopY, W, counterTopY, 2.0, INK_SOFT, 0.68);

  // --- 1B. Rear Oak Trim Lip (y: 530..564) ---
  for (let y = counterTopY; y < trimBotY; y++) {
    const t = (y - counterTopY) / (trimBotY - counterTopY);
    const rowOff = y * W * 3;
    const isTop = t < 0.38;
    for (let x = 0; x < W; x++) {
      const grain = Math.sin(x * 0.016 + Math.sin(x * 0.004) * 1.4) * 2.5;
      const sun = smoothstep(140, 620, x) * (1 - smoothstep(1080, 1680, x)) * 14;
      let r: number;
      let g: number;
      let b: number;
      if (isTop) {
        r = 226 + grain + sun;
        g = 177 + grain * 0.8 + sun * 0.85;
        b = 108 + grain * 0.6 + sun * 0.5;
      } else {
        const s = smoothstep(0.38, 1, t);
        r = lerp(198, 138, s) + grain + sun * 0.5;
        g = lerp(144, 90, s) + grain * 0.75 + sun * 0.4;
        b = lerp(76, 44, s) + grain * 0.5 + sun * 0.2;
      }
      const idx = rowOff + x * 3;
      buf[idx] = clamp(r, 0, 255);
      buf[idx + 1] = clamp(g, 0, 255);
      buf[idx + 2] = clamp(b, 0, 255);
    }
  }
  drawCapsuleAA(0, trimBotY, W, trimBotY, 2.2, INK_SOFT, 0.62);

  // --- 1C. Perspective Honey-Oak Butcher-Block Countertop (y: 564..1696) ---
  const plankCount = 12;
  const plankYs = new Float32Array(plankCount + 1);
  plankYs[0] = trimBotY;
  for (let i = 1; i <= plankCount; i++) {
    const u = i / plankCount;
    plankYs[i] = lerp(trimBotY, lipTopY, Math.pow(u, 1.28));
  }

  const plankPalettes: readonly RGB[] = [
    [221, 168, 97],
    [210, 154, 82],
    [218, 163, 91],
    [200, 142, 72],
    [225, 173, 102],
    [205, 146, 75],
    [216, 159, 87],
    [196, 137, 68],
    [223, 170, 99],
    [211, 153, 81],
    [202, 144, 73],
    [216, 160, 88],
  ];

  const plankSeams: number[][] = [];
  for (let p = 0; p < plankCount; p++) {
    const rng = mulberry32(3000 + p * 79);
    const list: number[] = [];
    let cur = -0.9 + rng() * 0.45;
    while (cur < 1.1) {
      cur += 0.45 + rng() * 0.50;
      list.push(cur);
    }
    plankSeams.push(list);
  }

  for (let y = trimBotY; y < lipTopY; y++) {
    const rowOff = y * W * 3;
    let pIdx = 0;
    while (pIdx < plankCount - 1 && y >= plankYs[pIdx + 1]) pIdx++;
    const py0 = plankYs[pIdx];
    const py1 = plankYs[pIdx + 1];
    const nearFront = smoothstep(trimBotY, lipTopY, y);
    const perspScale = lerp(0.68, 1.18, nearFront);
    const baseCol = plankPalettes[pIdx];
    const seamDistY = Math.min(y - py0, py1 - y);
    // Feathered 3.5px plank seams for smooth gouache feel & smaller PNG size
    const hDark = seamDistY < 3.5 ? smoothstep(0, 3.5, seamDistY) * 0.16 + 0.84 : 1.0;
    const seams = plankSeams[pIdx];
    const backAO = 0.90 + 0.10 * smoothstep(trimBotY, trimBotY + 110, y);

    for (let x = 0; x < W; x++) {
      const nx = (x - W * 0.5) / (W * 0.5 * perspScale);
      let blk = 0;
      let nearVSeam = 999;
      for (let s = 0; s < seams.length; s++) {
        const sx = seams[s];
        const d = Math.abs(nx - sx) * (W * 0.5 * perspScale);
        if (d < nearVSeam) nearVSeam = d;
        if (nx > sx) blk = s + 1;
      }
      const blkTint = (hash2i(pIdx * 17 + blk, blk + 3, 707) - 0.5) * 14;
      const vDark = nearVSeam < 3.2 ? smoothstep(0, 3.2, nearVSeam) * 0.13 + 0.87 : 1.0;

      // Softened gouache oak grain (lower freq, warmer & silkier!)
      const gPhase = y * (0.082 - 0.018 * nearFront) + Math.sin(nx * 2.2 + pIdx * 1.7 + blk * 2.1) * 1.1;
      const grain = Math.sin(gPhase) * 3.4 + Math.sin(gPhase * 1.9 + pIdx) * 1.4;

      // Warm golden morning sunbeam pool across the haul path
      const bx = (x - 910) / 800;
      const by = (y - 1150) / 510;
      const rotX = bx * 0.86 + by * 0.51;
      const rotY = -bx * 0.51 + by * 0.86;
      const pool = Math.max(0, 1 - Math.sqrt(rotX * rotX * 0.90 + rotY * rotY * 1.42));
      const poolGlow = pool * pool * 32;

      // Diagonal 32° window sunbeam shaft carrying down from backsplash
      const beamCoord = x - y * 0.625;
      const b1 = smoothstep(-100, 140, beamCoord) * (1 - smoothstep(460, 740, beamCoord));
      const shaft = b1 * (1 - nearFront * 0.30) * 16;

      // Soft corner vignette
      const edgeVig = 1 - 0.13 * smoothstep(720, 1300, Math.hypot(x - 980, (y - 1160) * 1.04));

      const r = (baseCol[0] + blkTint + grain) * hDark * vDark * backAO * edgeVig + poolGlow + shaft;
      const g = (baseCol[1] + blkTint * 0.82 + grain * 0.82) * hDark * vDark * backAO * edgeVig + poolGlow * 0.9 + shaft * 0.92;
      const b = (baseCol[2] + blkTint * 0.58 + grain * 0.58) * hDark * vDark * backAO * edgeVig + poolGlow * 0.58 + shaft * 0.6;

      const idx = rowOff + x * 3;
      buf[idx] = clamp(r, 0, 255);
      buf[idx + 1] = clamp(g, 0, 255);
      buf[idx + 2] = clamp(b, 0, 255);
    }
  }

  // --- 1D. Beveled Front Horizontal Counter Lip (y: 1696..1768) ---
  for (let y = lipTopY; y < lipBotY; y++) {
    const rowOff = y * W * 3;
    const isChamfer = y < lipChamferY;
    for (let x = 0; x < W; x++) {
      const grain = Math.sin(x * 0.014 + (isChamfer ? 0.5 : 2.1) + Math.sin(x * 0.004) * 1.3) * 2.5;
      const sun = smoothstep(240, 960, x) * (1 - smoothstep(1320, 1950, x)) * 16;
      let r: number;
      let g: number;
      let b: number;
      if (isChamfer) {
        const t = (y - lipTopY) / (lipChamferY - lipTopY);
        r = lerp(240, 224, t) + grain + sun;
        g = lerp(196, 174, t) + grain * 0.85 + sun * 0.85;
        b = lerp(128, 104, t) + grain * 0.6 + sun * 0.55;
      } else {
        const t = (y - lipChamferY) / (lipBotY - lipChamferY);
        const shade = Math.sin(t * Math.PI * 0.88);
        r = lerp(198, 134, Math.pow(t, 0.82)) + shade * 12 + grain + sun * 0.45;
        g = lerp(137, 82, Math.pow(t, 0.82)) + shade * 9 + grain * 0.8 + sun * 0.35;
        b = lerp(69, 36, Math.pow(t, 0.82)) + shade * 5 + grain * 0.55 + sun * 0.2;
      }
      const idx = rowOff + x * 3;
      buf[idx] = clamp(r, 0, 255);
      buf[idx + 1] = clamp(g, 0, 255);
      buf[idx + 2] = clamp(b, 0, 255);
    }
  }
  drawCapsuleAA(0, lipTopY, W, lipTopY, 2.3, INK, 0.82);
  drawCapsuleAA(0, lipChamferY, W, lipChamferY, 1.4, INK_SOFT, 0.38);
  drawCapsuleAA(0, lipBotY, W, lipBotY, 2.8, INK, 0.90);

  // --- 1E. Recessed Muted-Sage Painted Kitchen Cabinet Apron (y: 1768..2048) ---
  for (let y = lipBotY; y < H; y++) {
    const rowOff = y * W * 3;
    const t = (y - lipBotY) / (H - lipBotY);
    const ao = lerp(0.56, 1.0, smoothstep(0, 0.34, t));
    for (let x = 0; x < W; x++) {
      const inPanel =
        (x > 76 && x < 640) || (x > 728 && x < 1316) || (x > 1404 && x < 1972);
      const onBevel =
        (Math.abs(x - 76) < 12 ||
          Math.abs(x - 640) < 12 ||
          Math.abs(x - 728) < 12 ||
          Math.abs(x - 1316) < 12 ||
          Math.abs(x - 1404) < 12 ||
          Math.abs(x - 1972) < 12) &&
        y > lipBotY + 38;
      const inStileTop = y > lipBotY + 38 && y < lipBotY + 56 && inPanel;

      let r = 107;
      let g = 122;
      let b = 103;
      if (inPanel && y > lipBotY + 56) {
        r -= 14;
        g -= 15;
        b -= 13;
      }
      if (inStileTop) {
        r -= 24;
        g -= 26;
        b -= 22;
      }
      if (onBevel) {
        r -= 10;
        g -= 11;
        b -= 9;
      }
      if (Math.abs(x - 684) < 4 || Math.abs(x - 1360) < 4) {
        r = 52;
        g = 61;
        b = 49;
      }

      const idx = rowOff + x * 3;
      buf[idx] = clamp(r * ao, 0, 255);
      buf[idx + 1] = clamp(g * ao, 0, 255);
      buf[idx + 2] = clamp(b * ao, 0, 255);
    }
  }
  drawCapsuleAA(684, lipBotY + 2, 684, H, 1.8, INK, 0.55);
  drawCapsuleAA(1360, lipBotY + 2, 1360, H, 1.8, INK, 0.55);
}

// ============================================================================
// SCENE LAYER 2: Drag Furrow, Flour Dust & Golden Pastry Crumbs
// ============================================================================
function renderFlourAndCrumbsTrail(): void {
  const rng = mulberry32(4207);

  // Soft-feathered curved butter-and-crumb drag wake (no flat hard strip!)
  const wakePts = sampleCubic([395, 818], [585, 960], [840, 1145], [1140, 1375], 22);
  for (let i = 0; i < wakePts.length; i++) {
    const t = i / (wakePts.length - 1);
    const [wx, wy] = wakePts[i];
    const rx = lerp(74, 152, Math.sin(t * Math.PI * 0.88));
    const ry = lerp(34, 62, Math.sin(t * Math.PI * 0.88));
    fillRadialGlow(wx, wy, rx, ry, 0.56, [246, 214, 146], 0.14 * Math.sin(t * Math.PI * 0.92 + 0.15), 1.9);
  }
  // Soft inner butter-burnished drag glow under croissant path
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const fx = lerp(420, 960, t);
    const fy = lerp(840, 1210, t);
    fillRadialGlow(fx, fy, 88, 36, 0.58, [168, 108, 42], 0.08, 2.0);
  }

  // Soft spilled white pastry flour puffs from open kraft bag mouth (x: 380..620)
  fillRadialGlow(418, 845, 118, 66, 0.44, [255, 253, 247], 0.68, 1.8);
  fillRadialGlow(496, 902, 112, 58, 0.48, [255, 253, 247], 0.52, 1.9);
  fillRadialGlow(562, 956, 86, 44, 0.42, [255, 252, 244], 0.34, 2.0);

  // Subtle scattered flour mist along trail between bag & hamster
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const fx = lerp(480, 1120, t) + (rng() - 0.5) * 80;
    const fy = lerp(890, 1340, t) + (rng() - 0.5) * 65;
    fillRadialGlow(fx, fy, 42 + rng() * 38, 20 + rng() * 18, rng() * Math.PI, [255, 252, 244], 0.22, 1.9);
  }

  // Bright white dusted flour patch beneath hamster's digging hind feet (x: 1120..1365, y: 1415..1540)
  fillRadialGlow(1248, 1480, 146, 62, 0.26, [255, 253, 247], 0.80, 1.55);
  fillRadialGlow(1176, 1446, 88, 38, 0.28, [255, 253, 246], 0.58, 1.75);
  fillRadialGlow(1312, 1502, 74, 34, 0.16, [255, 253, 246], 0.55, 1.75);

  // Two crisp dark-oak twin skid grooves carved through the flour behind hind paws
  const grooveA = sampleCubic([1088, 1404], [1135, 1428], [1178, 1448], [1222, 1468], 16);
  const grooveB = sampleCubic([1136, 1438], [1188, 1460], [1232, 1478], [1278, 1496], 16);
  strokePolylineTapered(grooveA, (t) => lerp(4, 15, t), [128, 78, 26], 0.58);
  strokePolylineTapered(grooveB, (t) => lerp(4, 15, t), [128, 78, 26], 0.58);
  // Crisp sunlit snowplow flour ridge pushed up alongside each groove
  strokePolylineTapered(
    grooveA.map(([x, y]) => [x - 2, y + 8] as Pt),
    (t) => lerp(2, 7, t),
    [255, 252, 242],
    0.66
  );
  strokePolylineTapered(
    grooveB.map(([x, y]) => [x - 2, y + 8] as Pt),
    (t) => lerp(2, 7, t),
    [255, 252, 242],
    0.66
  );

  // ~35 crisp flaky golden-amber & caramelized pastry crumbs
  const crumbColors: readonly RGB[] = [
    [237, 169, 64],
    [214, 130, 34],
    [248, 206, 118],
    [176, 86, 20],
    [252, 229, 166],
    [194, 108, 26],
  ];

  const drawCrumb = (cx: number, cy: number, size: number, ang: number, col: RGB): void => {
    const sides = 5 + Math.floor(rng() * 3);
    const pts: Pt[] = [];
    for (let s = 0; s < sides; s++) {
      const a = ang + (s / sides) * Math.PI * 2 + (rng() - 0.5) * 0.35;
      const rad = size * (0.58 + rng() * 0.52);
      pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * 0.72]);
    }
    fillEllipse(cx + 2.5, cy + size * 0.38, size * 0.85, size * 0.42, ang * 0.3, [96, 56, 20], 0.32, 1.8);
    fillPolySolid(pts, col, 1);
    if (size >= 9) {
      strokePolyline(pts, Math.max(1.8, size * 0.14), INK, true, 0.82);
    }
  };

  // Breakout crumb spill in clear open gap between bag mouth & croissant left horn
  for (let i = 0; i < 16; i++) {
    const cx = 398 + rng() * 165;
    const cy = 795 + rng() * 165;
    const size = 4.5 + Math.pow(rng(), 1.65) * 16;
    drawCrumb(cx, cy, size, rng() * Math.PI * 2, crumbColors[Math.floor(rng() * crumbColors.length)]);
  }
  // Drag trail flaky crumbs toward croissant & hamster hind feet
  for (let i = 0; i < 19; i++) {
    const t = rng();
    const cx = lerp(525, 1185, t) + (rng() - 0.5) * 140;
    const cy = lerp(940, 1430, t) + (rng() - 0.5) * 110;
    const size = 4 + Math.pow(rng(), 1.65) * 15;
    drawCrumb(cx, cy, size, rng() * Math.PI * 2, crumbColors[Math.floor(rng() * crumbColors.length)]);
  }
  // Crisp hero shards
  drawCrumb(468, 912, 19, 0.4, [244, 184, 72]);
  drawCrumb(518, 952, 14, 1.1, [198, 110, 26]);
  drawCrumb(442, 954, 12, 2.2, [252, 227, 158]);
  drawCrumb(1092, 1368, 16, 0.5, [232, 156, 52]);
  drawCrumb(1172, 1418, 13, 1.6, [249, 212, 124]);
}

// ============================================================================
// SCENE LAYER 3: Story Beat 1 — Tipped Blank Organic Kraft Bakery Bag
// ============================================================================
function renderKraftBag(): void {
  // Softly feathered contact shadow beneath bag (x: 82..428, y: 612..875)
  fillRadialGlow(256, 832, 198, 66, 0.24, [82, 46, 16], 0.46, 2.1);
  fillRadialGlow(286, 852, 160, 48, 0.22, [72, 38, 12], 0.28, 1.9);

  // Gently bowed organic kraft paper planes (100% blank, unprinted!)
  const bagRearBase = catmullRomClosed(
    [
      [112, 624],
      [92, 706],
      [86, 774],
      [158, 846],
      [148, 796],
      [136, 728],
    ],
    5
  );
  const bagTopPlane = catmullRomClosed(
    [
      [112, 624],
      [252, 616],
      [372, 636],
      [414, 678],
      [392, 718],
      [258, 726],
      [136, 728],
    ],
    5
  );
  const bagSidePlane = catmullRomClosed(
    [
      [136, 728],
      [258, 726],
      [374, 742],
      [368, 868],
      [264, 856],
      [158, 846],
      [144, 788],
    ],
    5
  );

  // Serrated zig-zag mouth aimed down-right toward [500, 920]
  const mouthOuter: Pt[] = [
    [372, 636],
    [392, 650],
    [400, 642],
    [410, 666],
    [422, 666],
    [426, 694],
    [434, 708],
    [424, 728],
    [432, 750],
    [418, 776],
    [424, 800],
    [404, 824],
    [406, 848],
    [386, 860],
    [368, 868],
    [346, 834],
    [342, 742],
    [354, 666],
  ];
  const mouthInterior = catmullRomClosed(
    [
      [370, 656],
      [408, 694],
      [418, 754],
      [402, 818],
      [378, 850],
      [354, 812],
      [348, 742],
    ],
    4
  );

  fillPolyLinear(bagRearBase, 86, 624, 158, 846, [168, 118, 66], [118, 74, 34], 1);
  fillPolyLinear(bagTopPlane, 120, 616, 400, 726, [218, 168, 108], [186, 134, 76], 1);
  fillPolyLinear(bagSidePlane, 138, 726, 374, 868, [174, 120, 66], [132, 84, 40], 1);

  // Subtle sunlit paper rim kiss (smooth, zero valueNoise2D speckle!)
  fillRadialGlow(248, 658, 120, 44, 0.08, [242, 204, 148], 0.34, 1.8);

  // Open mouth rim + deep dark interior opening
  fillPolyLinear(mouthOuter, 348, 636, 434, 868, [202, 152, 94], [140, 90, 44], 1);
  fillPolyLinear(mouthInterior, 348, 660, 418, 848, [94, 56, 26], [52, 30, 12], 1);

  // Inner upper lip highlight
  const innerRimLip: Pt[] = [
    [372, 638],
    [388, 656],
    [400, 652],
    [412, 676],
    [422, 678],
    [426, 696],
    [414, 704],
    [370, 662],
  ];
  fillPolyLinear(innerRimLip, 370, 638, 426, 704, [226, 180, 122], [182, 128, 74], 1);

  // Serrated front lip facing viewer
  const frontLip: Pt[] = [
    [372, 640],
    [382, 686],
    [364, 708],
    [380, 738],
    [360, 762],
    [378, 790],
    [358, 814],
    [376, 842],
    [368, 868],
    [340, 856],
    [324, 804],
    [328, 728],
    [346, 664],
  ];
  fillPolyLinear(frontLip, 326, 640, 382, 868, [196, 144, 86], [134, 84, 38], 1);

  // Subtle folded paper creases
  strokePolyline([[114, 626], [136, 728], [362, 742]], 3.2, [110, 68, 30], false, 0.68);
  strokePolyline([[136, 728], [158, 846]], 3.0, [94, 56, 24], false, 0.66);
  strokePolyline([[178, 664], [322, 694]], 2.5, [132, 86, 42], false, 0.50);
  strokePolyline([[192, 774], [326, 806]], 2.4, [104, 62, 28], false, 0.48);
  strokePolyline([[154, 634], [352, 650]], 2.8, [238, 198, 142], false, 0.62);

  // Soft spilled flour dust hugging interior mouth rim
  fillRadialGlow(396, 816, 44, 24, 0.30, [255, 253, 246], 0.52, 1.8);

  // Crisp outer storybook ink contour
  const outerOutline: Pt[] = [
    [112, 624],
    [252, 616],
    [372, 636],
    [392, 650],
    [400, 642],
    [410, 666],
    [422, 666],
    [426, 694],
    [434, 708],
    [424, 728],
    [432, 750],
    [418, 776],
    [424, 800],
    [404, 824],
    [406, 848],
    [386, 860],
    [368, 868],
    [264, 856],
    [158, 846],
    [86, 774],
    [92, 706],
  ];
  strokePolyline(outerOutline, 5.0, INK, true, 0.96);
  strokePolyline(
    [
      [372, 636],
      [382, 686],
      [364, 708],
      [380, 738],
      [360, 762],
      [378, 790],
      [358, 814],
      [376, 842],
      [368, 868],
    ],
    4.4,
    INK,
    false,
    0.94
  );
  strokePolyline([[112, 624], [136, 728], [362, 742]], 3.4, INK, false, 0.70);
  strokePolyline([[136, 728], [158, 846]], 3.6, INK, false, 0.74);
}

// ============================================================================
// SCENE LAYER 4: Story Beat 2 — Giant 7-Segment Laminated Crescent Croissant
// ============================================================================
interface CroissantPlate {
  readonly s: number; // -1..1 along crescent spine
  readonly rx: number; // thickness along spine
  readonly ry: number; // plump width across spine
  readonly cuffSide: number; // -1 = left overlapping cuff, 1 = right, 0 = both (crown)
  readonly shadeBias: number;
  readonly cinch?: boolean;
}

function renderCroissant(): { crownTop: Pt; waistBottom: Pt; knotPos: Pt } {
  // Unified sculpted laminated French crescent croissant!
  // Span ~880 px, gracefully tapering inward-curled pointed horns (clear of bag & hamster!)
  const cx0 = 832;
  const cy0 = 1105;
  const tilt = 0.21;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const toWorld = (lx: number, ly: number): Pt => [
    cx0 + lx * cosT - ly * sinT,
    cy0 + lx * sinT + ly * cosT,
  ];

  // Classic deeper crescent arc curving both tapered horns gracefully inward-down!
  const spineLocal = (s: number): Pt => {
    const theta = s * 1.24;
    const u = 398 * Math.sin(theta) / Math.sin(1.24);
    const v = 268 * (1 - Math.cos(theta)) - 134;
    return [u, v];
  };
  const halfWidth = (s: number): number => {
    const a = Math.abs(s);
    // Broad voluminous croissant center tapering smoothly to delicate rounded horn tips!
    let w = 158 * Math.pow(Math.max(0, 1 - Math.pow(a, 1.88)), 0.84) + 3.5;
    // Soft puffy scalloped roll lobes between the 7 laminated terraces!
    const puffWave = Math.sin(a * Math.PI * 3.1 + 0.4);
    w *= 1 + 0.068 * Math.max(-0.5, puffWave) * (1 - smoothstep(0.75, 1.0, a));
    // Pronounced 15% concave muffin-top waist cinch dead-center under baker's twine!
    if (a < 0.22) {
      const dent = Math.cos((a / 0.22) * Math.PI * 0.5);
      w *= 1 - dent * 0.155;
    }
    return w;
  };
  const spineNormal = (s: number): Pt => {
    const p0 = spineLocal(s - 0.012);
    const p1 = spineLocal(s + 0.012);
    const dx = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = Math.max(1e-5, Math.hypot(dx, dy));
    return [dy / len, -dx / len];
  };

  // Build ONE unified cohesive croissant outer silhouette ending in pointed curved tips!
  const upperArc: Pt[] = [];
  const lowerArc: Pt[] = [];
  const samples = 72;
  for (let i = 0; i <= samples; i++) {
    const s = lerp(-1, 1, i / samples);
    const [sx, sy] = spineLocal(s);
    const [nx, ny] = spineNormal(s);
    const hw = halfWidth(s);
    const a = Math.abs(s);
    // Taper horns gently inward & forward like a real Parisian crescent!
    const curlIn = (s < 0 ? 1 : -1) * Math.pow(a, 2.8) * 30;
    const tipDrop = Math.pow(a, 2.2) * 32;
    upperArc.push(toWorld(sx + nx * hw * 1.04 + curlIn * 0.85, sy + ny * hw * 1.04 + tipDrop * 0.35));
    lowerArc.push(toWorld(sx - nx * hw * 0.86 + curlIn * 0.65, sy - ny * hw * 0.86 + tipDrop * 0.65));
  }
  const outerPoly: Pt[] = [...upperArc, ...lowerArc.reverse()];
  const mask = buildPolyMask(outerPoly);

  // Softly feathered warm grounded contact shadow beneath crescent arch & horns
  for (let i = 0; i <= 12; i++) {
    const s = lerp(-0.92, 0.92, i / 12);
    const [sx, sy] = spineLocal(s);
    const [wx, wy] = toWorld(sx, sy);
    const w = halfWidth(s);
    fillRadialGlow(wx + 8, wy + 72 + (1 - Math.abs(s)) * 28, Math.max(24, w * 1.15), Math.max(14, w * 0.44), tilt, [80, 42, 12], 0.21, 1.9);
  }
  fillRadialGlow(cx0 + 10, cy0 + 82, 336, 102, tilt, [74, 38, 10], 0.22, 1.85);

  const invCos = Math.cos(-tilt);
  const invSin = Math.sin(-tilt);

  const folds = [-0.72, -0.45, -0.19, 0.19, 0.45, 0.72];
  const getShellInfo = (s: number): { id: number; t: number; cuffL: number; cuffR: number } => {
    let id = 3;
    let t = (s + 0.19) / 0.38;
    let cuffL = 0;
    let cuffR = 0;
    if (s < -0.72) {
      id = 0;
      t = (s + 1.0) / 0.28;
      cuffR = smoothstep(0.66, 1.0, t);
    } else if (s < -0.45) {
      id = 1;
      t = (s + 0.72) / 0.27;
      cuffR = smoothstep(0.68, 1.0, t);
    } else if (s < -0.19) {
      id = 2;
      t = (s + 0.45) / 0.26;
      cuffR = smoothstep(0.68, 1.0, t);
    } else if (s > 0.72) {
      id = 6;
      t = (1.0 - s) / 0.28;
      cuffR = smoothstep(0.66, 1.0, t);
    } else if (s > 0.45) {
      id = 5;
      t = (0.72 - s) / 0.27;
      cuffR = smoothstep(0.68, 1.0, t);
    } else if (s > 0.19) {
      id = 4;
      t = (0.45 - s) / 0.26;
      cuffR = smoothstep(0.68, 1.0, t);
    } else {
      id = 3;
      cuffL = smoothstep(0.08, 0.19, -s);
      cuffR = smoothstep(0.08, 0.19, s);
    }
    return { id, t: clamp(t, 0, 1), cuffL, cuffR };
  };

  for (let my = 0; my < mask.h; my++) {
    const y = mask.y0 + my;
    const rowOff = y * W * 3;
    const mOff = my * mask.w;
    const dy0 = y + 0.5 - cy0;
    for (let mx = 0; mx < mask.w; mx++) {
      if (mask.data[mOff + mx] === 0) continue;
      const x = mask.x0 + mx;
      const dx0 = x + 0.5 - cx0;
      const lx = dx0 * invCos - dy0 * invSin;
      const ly = dx0 * invSin + dy0 * invCos;

      const s = clamp(lx / 398, -1, 1);
      const sp = spineLocal(s);
      const hw = Math.max(8, halfWidth(s));
      const vNorm = clamp((ly - sp[1]) / hw, -1.15, 1.15);

      const cupShift = (1 - vNorm * vNorm) * 0.068 * (s < 0 ? 1 : -1);
      const sCup = clamp(s - cupShift, -1, 1);
      const sh = getShellInfo(sCup);

      const crestLit = clamp(1 - smoothstep(-0.78, 0.92, vNorm), 0, 1);
      let overlapAO = 1.0;
      for (let fi = 0; fi < folds.length; fi++) {
        const fs = folds[fi];
        const distToFold = Math.abs(sCup - fs);
        if (distToFold < 0.055) {
          const isUnder = (fs < 0 && sCup < fs) || (fs > 0 && sCup > fs);
          if (isUnder) {
            overlapAO = Math.min(overlapAO, lerp(0.64, 1.0, distToFold / 0.055));
          }
        }
      }

      const waistAO = 1 - Math.exp(-Math.pow(sCup / 0.075, 2)) * 0.24;
      const lit = clamp(crestLit * 0.88 + (sh.id === 3 ? 0.10 : -0.02 * Math.abs(sh.id - 3)) - Math.abs(vNorm) * 0.08, 0, 1);
      let r: number;
      let g: number;
      let b: number;
      if (lit < 0.44) {
        const u = lit / 0.44;
        r = lerp(143, 194, u);
        g = lerp(52, 91, u);
        b = lerp(11, 20, u);
      } else if (lit < 0.80) {
        const u = (lit - 0.44) / 0.36;
        r = lerp(194, 238, u);
        g = lerp(91, 159, u);
        b = lerp(20, 54, u);
      } else {
        const u = (lit - 0.80) / 0.20;
        r = lerp(238, 251, u);
        g = lerp(159, 205, u);
        b = lerp(54, 112, u);
      }

      const cuff = Math.max(sh.cuffL, sh.cuffR) * (1 - smoothstep(0.75, 1.08, Math.abs(vNorm)));
      if (cuff > 0.02) {
        const cf = cuff * 0.76;
        r = lerp(r, 252, cf);
        g = lerp(g, 228, cf);
        b = lerp(b, 162, cf);
      }

      const specV = Math.exp(-Math.pow((vNorm + 0.44) / 0.22, 2));
      const specS = sh.id === 3 ? Math.exp(-Math.pow(sCup / 0.14, 2)) : Math.sin(sh.t * Math.PI);
      const spec = specV * specS * (sh.id === 3 ? 0.56 : 0.34);
      if (spec > 0.02) {
        r = lerp(r, 255, spec);
        g = lerp(g, 248, spec);
        b = lerp(b, 220, spec);
      }

      r *= overlapAO * waistAO;
      g *= overlapAO * waistAO;
      b *= overlapAO * waistAO;

      const idx = rowOff + x * 3;
      buf[idx] = clamp(r, 0, 255);
      buf[idx + 1] = clamp(g, 0, 255);
      buf[idx + 2] = clamp(b, 0, 255);
    }
  }

  for (let fi = 0; fi < folds.length; fi++) {
    const fs = folds[fi];
    const dir = fs < 0 ? 1 : -1;
    const pts: Pt[] = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const vNorm = lerp(-0.88, 0.78, i / steps);
      const cupShift = (1 - vNorm * vNorm) * 0.068 * dir;
      const sHere = clamp(fs + cupShift, -0.94, 0.94);
      const [sx, sy] = spineLocal(sHere);
      const hw = halfWidth(sHere);
      pts.push(toWorld(sx, sy + vNorm * hw * 0.92));
    }
    const cuffPts = pts.map(([x, y]) => [x - dir * 5.5, y - 1.5] as Pt);
    strokePolylineTapered(cuffPts, (t) => Math.sin(t * Math.PI) * 5.2, [252, 232, 172], 0.74);
    strokePolylineTapered(pts, (t) => Math.sin(t * Math.PI) * 5.4, INK, 0.90);
  }

  const glintPts: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const s = lerp(-0.14, 0.14, i / 10);
    const [sx, sy] = spineLocal(s);
    glintPts.push(toWorld(sx, sy - halfWidth(s) * 0.44));
  }
  strokePolylineTapered(glintPts, (t) => Math.sin(t * Math.PI) * 11, [255, 249, 224], 0.48);

  strokePolyline(outerPoly, 5.8, INK, true, 0.96);

  const [cwx, cwy] = spineLocal(0.0);
  const chw = halfWidth(0.0);
  return {
    crownTop: toWorld(cwx, cwy - chw * 1.02),
    waistBottom: toWorld(cwx, cwy + chw * 0.85),
    knotPos: toWorld(cwx + 24, cwy + 46),
  };
}

// ============================================================================
// SCENE LAYER 5: Red-and-White Barber-Pole Baker's Twine Harness
// ============================================================================
function drawBakersTwine(pts: readonly Pt[], width: number, stripePeriod = 22, phase = 0): void {
  // Thick dark-umber ink casing outline first
  strokePolyline(pts, width + 6.5, INK, false, 0.96);
  // Base warm cream-white cord
  strokePolyline(pts, width, [255, 253, 248], false, 1);

  // Diagonal barber-pole red stripe wraps along arc length
  let dist = phase;
  const r = width * 0.49;
  const red: RGB = [214, 58, 46];
  const aa = 0.85;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (segLen < 1e-4) continue;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const ux = dx / segLen;
    const uy = dy / segLen;
    const nx = -uy;
    const ny = ux;
    const minX = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r - 2));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + r + 2));
    const minY = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r - 2));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + r + 2));
    const invLen2 = 1 / (segLen * segLen);
    for (let y = minY; y <= maxY; y++) {
      const py = y + 0.5;
      const rowOff = y * W * 3;
      for (let x = minX; x <= maxX; x++) {
        const px = x + 0.5;
        let t = ((px - a[0]) * dx + (py - a[1]) * dy) * invLen2;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = a[0] + t * dx;
        const cy = a[1] + t * dy;
        const pd = Math.hypot(px - cx, py - cy);
        if (pd > r + aa) continue;
        // Signed lateral offset gives slanted barber-pole twist!
        const lat = (px - cx) * nx + (py - cy) * ny;
        const s = dist + t * segLen + lat * 1.15;
        const mod = ((s % stripePeriod) + stripePeriod) % stripePeriod;
        if (mod > stripePeriod * 0.48) continue;
        // Tiny cylinder shading: brighter upper, deeper lower
        const cyl = clamp(0.84 - lat / (r * 2.8), 0.65, 1.05);
        let cov = 1;
        if (pd > r - aa) cov = (r + aa - pd) / (2 * aa);
        const invA = 1 - cov;
        const idx = rowOff + x * 3;
        buf[idx] = buf[idx] * invA + clamp(red[0] * cyl, 0, 255) * cov;
        buf[idx + 1] = buf[idx + 1] * invA + clamp(red[1] * cyl, 0, 255) * cov;
        buf[idx + 2] = buf[idx + 2] * invA + clamp(red[2] * cyl, 0, 255) * cov;
      }
    }
    dist += segLen;
  }
}

function renderCroissantWrapAndKnot(crownTop: Pt, waistBottom: Pt, knotPos: Pt): void {
  // Dead-center double red-and-white baker's twine cinching tightly into the pinched waist!
  const wrap1 = sampleCubic(
    [crownTop[0] - 8, crownTop[1] + 2],
    [crownTop[0] + 22, crownTop[1] + 62],
    [waistBottom[0] + 24, waistBottom[1] - 78],
    [waistBottom[0] - 8, waistBottom[1] - 2],
    32
  );
  const wrap2 = sampleCubic(
    [crownTop[0] + 10, crownTop[1] + 5],
    [crownTop[0] + 42, crownTop[1] + 66],
    [waistBottom[0] + 44, waistBottom[1] - 76],
    [waistBottom[0] + 10, waistBottom[1] - 4],
    32
  );

  // Subtle indented contact shadow underneath wraps inside pinched waist
  strokePolyline(
    wrap1.map(([x, y]) => [x - 4, y + 6] as Pt),
    20,
    [104, 38, 10],
    false,
    0.34
  );
  strokePolyline(
    wrap2.map(([x, y]) => [x + 4, y + 6] as Pt),
    19,
    [104, 38, 10],
    false,
    0.30
  );

  drawBakersTwine(wrap1, 13.5, 22, 0);
  drawBakersTwine(wrap2, 12.8, 22, 10);

  // Lively curly loose twine tail trailing from the knot
  const tail = sampleCubic(
    knotPos,
    [knotPos[0] - 26, knotPos[1] + 42],
    [knotPos[0] + 24, knotPos[1] + 62],
    [knotPos[0] - 8, knotPos[1] + 88],
    20
  );
  drawBakersTwine(tail, 10.2, 18, 4);

  // Chunky double-loop baker's knot seated cleanly on front-right belly (~[940, 1185])
  drawCapsuleAA(knotPos[0] - 14, knotPos[1] - 10, knotPos[0] + 15, knotPos[1] + 11, 18.5, INK, 0.96);
  drawCapsuleAA(knotPos[0] - 14, knotPos[1] - 10, knotPos[0] + 15, knotPos[1] + 11, 13.0, [255, 253, 248], 1);
  fillEllipse(knotPos[0] - 6, knotPos[1] - 4, 9.5, 7.5, 0.55, [214, 58, 46], 1, 0.9);
  fillEllipse(knotPos[0] + 9, knotPos[1] + 7, 9.5, 7.5, 0.55, [214, 58, 46], 1, 0.9);
  drawBakersTwine(
    [[knotPos[0] - 15, knotPos[1] + 8], [knotPos[0] + 15, knotPos[1] - 8]],
    12.5,
    16,
    2
  );
}

// ============================================================================
// SCENE LAYER 6: Story Beat 3 — Seamless Straining Tug-of-War Hamster
// ============================================================================
function renderHamsterAndTautTwine(knotPos: Pt): void {
  // Squat, plump, heroic tiny hamster anchored at (1348, 1404), leaned ~38° forward!
  const anchorX = 1348;
  const anchorY = 1404;
  const lean = 0.65;
  const cl = Math.cos(lean);
  const sl = Math.sin(lean);
  const hw = (lx: number, ly: number): Pt => [
    anchorX + lx * cl - ly * sl,
    anchorY + lx * sl + ly * cl,
  ];

  // Soft grounded contact shadow beneath chubby hero hamster
  fillRadialGlow(1330, 1492, 138, 40, 0.12, [82, 44, 14], 0.44, 1.9);

  // Taut twine routes cleanly over the hamster's back-shoulder (BEHIND the ear & face!)
  // down under the HUGE puffed cheek right into BOTH clenched front paws on the chest!
  const shoulderPt = hw(-2, -68);
  const gripPt = hw(68, 56);
  // Subtle cast shadow far beneath suspended rope
  drawCapsuleAA(knotPos[0] + 8, knotPos[1] + 94, shoulderPt[0] + 10, shoulderPt[1] + 112, 9, [106, 62, 20], 0.13);

  const drawPinkPaw = (px: number, py: number, rx: number, ry: number, ang: number, toes = 4): void => {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    for (let i = 0; i < toes; i++) {
      const off = (i - (toes - 1) * 0.5) * (toes === 4 ? 7.8 : 9.5);
      const tx = px + rx * 0.86 * ca - off * sa;
      const ty = py + rx * 0.86 * sa + off * ca;
      fillEllipse(tx, ty, 8.2, 5.4, ang, INK, 0.96, 0.9);
      fillEllipse(tx, ty, 5.2, 3.2, ang, [245, 157, 165], 1, 0.85);
    }
    fillEllipse(px, py, rx + 3.8, ry + 3.8, ang, INK, 0.96, 1.0);
    fillEllipse(px, py, rx, ry, ang, [245, 157, 165], 1, 1.0);
    fillEllipse(px - 2, py - 2.5, rx * 0.56, ry * 0.42, ang, [252, 204, 208], 0.72, 0.95);
  };

  // Wide splayed 4-toed pink hind paws braced firmly in the flour skid patch!
  const hindFootL: Pt = [1226, 1466];
  const hindFootR: Pt = [1288, 1496];

  // Plush chunky back hind haunch flowing solidly down to hindFootL
  const legBackPts = catmullRomClosed(
    [hw(-94, 20), hw(-42, 34), [1258, 1462], [1206, 1464], [1206, 1424]],
    6
  );
  fillPolyLinear(legBackPts, 1210, 1385, 1255, 1466, [202, 126, 40], [238, 212, 168], 1);
  strokePolyline(legBackPts, 4.8, INK, true, 0.94);
  drawPinkPaw(hindFootL[0], hindFootL[1], 24, 12.2, 0.22, 4);

  // Cute stubby cream pom-pom tail jutting straight back!
  const tailPos = hw(-116, 12);
  fillEllipse(tailPos[0], tailPos[1], 22, 19, lean, INK, 0.96, 1.0);
  fillEllipse(tailPos[0], tailPos[1], 17, 14.5, lean, [255, 245, 220], 1, 1.0);
  fillEllipse(tailPos[0] - 3, tailPos[1] - 3, 9.5, 7.5, lean, [255, 252, 244], 0.72, 1.0);

  // Back velvety pink-lined ear pinned flat back along the skull!
  const earBack = hw(46, -104);
  fillEllipse(earBack[0], earBack[1], 27, 16.5, lean - 0.85, INK, 0.96, 1.0);
  fillEllipse(earBack[0], earBack[1], 22, 12.5, lean - 0.85, [198, 119, 34], 1, 1.0);
  fillEllipse(earBack[0] + 4, earBack[1] + 2, 13, 7.5, lean - 0.85, [244, 165, 172], 1, 1.0);

  // Draw the ruler-taut baker's twine BEFORE the head/ear edge so it rides cleanly over the shoulder!
  drawBakersTwine([knotPos, shoulderPt], 13.5, 22, 3);

  // ONE continuous plump pear-shaped Catmull-Rom silhouette merging
  // chubby rump + hunched back + shoulder/neck + crown + HUGE bulging cheek pouches!
  const bodyHeadCtrl: Pt[] = [
    hw(-108, 16),  // plump round rump
    hw(-100, -32), // lower back
    hw(-58, -74),  // arched fuzzy back
    hw(-4, -84),   // smooth muscular shoulder
    hw(40, -82),   // back of skull
    hw(88, -74),   // forehead dome
    hw(124, -46),  // brow ridge
    hw(142, -12),  // snout bridge
    hw(145, 16),   // strained pink nose front
    hw(126, 48),   // HUGE bulging front-lower cheek pouch!
    hw(84, 72),    // stuffed chin & giant cheek!
    hw(32, 82),    // low chubby chest/belly flow
    hw(-28, 86),   // squat creamy belly low to counter!
    hw(-80, 72),   // chunky rounded thigh/rear!
    hw(-104, 44),  // rear rump curve
  ];
  const bodyPts = catmullRomClosed(bodyHeadCtrl, 8);
  const bodyMask = buildPolyMask(bodyPts);

  for (let my = 0; my < bodyMask.h; my++) {
    const y = bodyMask.y0 + my;
    const rowOff = y * W * 3;
    const mOff = my * bodyMask.w;
    const dy = y + 0.5 - anchorY;
    for (let mx = 0; mx < bodyMask.w; mx++) {
      if (bodyMask.data[mOff + mx] === 0) continue;
      const x = bodyMask.x0 + mx;
      const dx = x + 0.5 - anchorX;
      const lx = dx * cl + dy * sl;
      const ly = -dx * sl + dy * cl;

      const cheekRise = smoothstep(22, 88, lx) * 34;
      const bellyMix = smoothstep(-2 - cheekRise, 28 - cheekRise, ly + Math.sin(lx * 0.025) * 6);
      const topSun = smoothstep(-10, -86, ly);
      const rumpAO = smoothstep(0, -104, lx) * 0.12;

      const goldR = lerp(226, 244, topSun * 0.65) - rumpAO * 48;
      const goldG = lerp(150, 178, topSun * 0.65) - rumpAO * 38;
      const goldB = lerp(56, 86, topSun * 0.65) - rumpAO * 22;

      const creamR = 255 - rumpAO * 22;
      const creamG = 245 - rumpAO * 22;
      const creamB = 220 - rumpAO * 20;

      const idx = rowOff + x * 3;
      buf[idx] = clamp(lerp(goldR, creamR, bellyMix), 0, 255);
      buf[idx + 1] = clamp(lerp(goldG, creamG, bellyMix), 0, 255);
      buf[idx + 2] = clamp(lerp(goldB, creamB, bellyMix), 0, 255);
    }
  }

  // Adorable rosy coral cheek blush glows on the HUGE puffed cheeks!
  const cheekNear = hw(72, 24);
  const cheekFar = hw(120, 24);
  fillRadialGlow(cheekNear[0], cheekNear[1], 34, 26, lean * 0.6, [241, 141, 126], 0.64, 1.55);
  fillRadialGlow(cheekFar[0], cheekFar[1], 22, 17, lean * 0.6, [241, 141, 126], 0.52, 1.55);

  strokePolyline(bodyPts, 5.2, INK, true, 0.96);

  // Near velvety pink-lined ear pinned flat back cleanly behind brow!
  const earNear = hw(24, -84);
  fillEllipse(earNear[0], earNear[1], 28, 17, lean - 0.80, INK, 0.96, 1.0);
  fillEllipse(earNear[0], earNear[1], 23, 13, lean - 0.80, [212, 132, 42], 1, 1.0);
  fillEllipse(earNear[0] + 4, earNear[1] + 2, 13.5, 8.0, lean - 0.80, [244, 165, 172], 1, 1.0);

  // Subtle OPEN chubby thigh curve tucked seamlessly inside the plush body -> splayed near paw!
  drawPinkPaw(hindFootR[0], hindFootR[1], 26, 13, 0.18, 4);
  strokePolyline(
    sampleCubic(hw(-44, 52), hw(-20, 74), [1268, 1468], [1296, 1484], 10),
    4.6,
    INK,
    false,
    0.88
  );

  // Short OPEN jowl-tuck crease line (NEVER a closed neck ring!)
  strokePolyline(
    sampleCubic(hw(44, 6), hw(36, 30), hw(54, 54), hw(76, 56), 10),
    3.0,
    [186, 138, 86],
    false,
    0.66
  );

  // Expressive face — 100% UNOBSTRUCTED! Fierce squinted eyes under furrowed V-brows!
  const eyeL = hw(80, -28);
  const eyeR = hw(116, -18);
  fillEllipse(eyeL[0], eyeL[1], 11.5, 8.2, lean - 0.25, INK, 1, 0.8);
  fillEllipse(eyeR[0], eyeR[1], 9.2, 7.2, lean - 0.25, INK, 1, 0.8);
  fillEllipse(eyeL[0] + 3.2, eyeL[1] - 2.2, 3.6, 3.2, 0, [255, 253, 247], 1, 0.7);
  fillEllipse(eyeR[0] + 2.6, eyeR[1] - 2.0, 3.0, 2.8, 0, [255, 253, 247], 1, 0.7);

  strokePolyline([hw(64, -48), hw(96, -34)], 5.6, INK, false, 0.96);
  strokePolyline([hw(130, -36), hw(106, -26)], 5.0, INK, false, 0.96);

  const nose = hw(145, 6);
  fillEllipse(nose[0], nose[1], 13, 10, lean - 0.25, INK, 0.96, 0.8);
  fillEllipse(nose[0], nose[1], 9.2, 6.8, lean - 0.25, [242, 137, 149], 1, 0.8);
  fillEllipse(nose[0] - 1.5, nose[1] - 2.2, 4.0, 2.6, lean - 0.25, [255, 218, 222], 0.82, 0.8);
  strokePolyline([hw(136, 18), hw(122, 22), hw(110, 18)], 3.4, INK, false, 0.94);

  strokePolyline([hw(118, 16), hw(84, 4)], 2.1, INK_SOFT, false, 0.72);
  strokePolyline([hw(116, 22), hw(80, 18)], 2.1, INK_SOFT, false, 0.72);
  strokePolyline([hw(112, 28), hw(82, 34)], 2.0, INK_SOFT, false, 0.65);

  // Snug diagonal harness strap wrapping OVER the back-shoulder BEHIND cheek -> chest -> clenched paws!
  const shoulderWrap = sampleCubic(
    shoulderPt,
    hw(6, -16),
    hw(28, 30),
    gripPt,
    18
  );
  drawBakersTwine(shoulderWrap, 12.6, 18, 6);
  // Short cord stub emerging past its clenched fists
  const stubEnd = hw(92, 80);
  drawBakersTwine([gripPt, stubEnd], 10.2, 16, 2);

  // Chubby plush front arm wrapping cleanly to BOTH clenched paws on the chest!
  const armNearPts = catmullRomClosed(
    [hw(4, 24), hw(42, 32), hw(68, 48), hw(58, 68), hw(22, 58), hw(-2, 42)],
    5
  );
  fillPolyLinear(armNearPts, anchorX, anchorY, gripPt[0], gripPt[1], [238, 178, 92], [255, 245, 220], 1);
  strokePolyline(
    sampleCubic(hw(4, 24), hw(34, 30), hw(56, 40), hw(68, 48), 10),
    4.4,
    INK,
    false,
    0.88
  );
  strokePolyline(
    sampleCubic(hw(4, 44), hw(28, 58), hw(46, 66), hw(58, 68), 10),
    4.4,
    INK,
    false,
    0.88
  );

  // BOTH clenched pink front paws gripping the taut baker's twine together!
  drawPinkPaw(gripPt[0] - 8, gripPt[1] - 7, 13.5, 10, lean + 0.25, 3);
  drawPinkPaw(gripPt[0] + 6, gripPt[1] + 5, 13.5, 10, lean + 0.15, 3);

  // 4 soft gouache flour dust puffs kicking up behind digging heels!
  fillEllipse(1196, 1458, 22, 13, -0.32, [255, 253, 247], 0.78, 2.4);
  fillEllipse(1168, 1434, 15, 10, -0.46, [255, 253, 247], 0.62, 2.2);
  fillEllipse(1254, 1488, 17, 10, -0.22, [255, 253, 247], 0.56, 2.2);
  fillEllipse(1148, 1416, 10, 7, -0.58, [255, 253, 247], 0.44, 2.0);
}

// ============================================================================
// SCENE LAYER 7: Story Beat 4 — Folded Rectangular Checkered Tea-Towel Chute
// ============================================================================
function renderCheckeredTowel(): void {
  const lipY = 1696;
  const bendEndY = 1762;

  // Softly feathered multi-pass contact shadows clinging closely beneath towel & bullnose overhang
  // (ZERO protruding hard flat shadow polygons!)
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    fillRadialGlow(1724, 1585 + t * 24, 212 + t * 18, 92 + t * 12, 0.03, [76, 42, 14], 0.09, 1.8);
  }
  // Soft vertical apron shadow right beneath the hanging towel sides
  for (let y = lipY + 26; y < H; y++) {
    const rowOff = y * W * 3;
    const hy = (y - (lipY + 26)) / (H - (lipY + 26));
    const leftEdge = lerp(1502, 1476, hy);
    const rightEdge = lerp(1942, 1974, hy);
    const x0 = Math.max(0, Math.floor(leftEdge - 28));
    const x1 = Math.min(W - 1, Math.ceil(rightEdge + 34));
    for (let x = x0; x <= x1; x++) {
      let sh = 0;
      if (x < leftEdge) sh = smoothstep(leftEdge - 28, leftEdge, x) * 0.42;
      else if (x > rightEdge) sh = smoothstep(rightEdge + 34, rightEdge, x) * 0.38;
      else sh = 0.42;
      if (sh <= 0.01) continue;
      const idx = rowOff + x * 3;
      const k = 1 - sh * 0.65;
      buf[idx] *= k;
      buf[idx + 1] *= k;
      buf[idx + 2] *= k;
    }
  }

  // Softly angled rectangular folded cotton tea-towel:
  // Upper-left corner ~[1522, 1498] (~75px clear of hamster's nose!) -> [1928, 1512]
  const towelCtrl: Pt[] = [
    [1522, 1498], // crisp folded upper-left corner
    [1642, 1490], // gentle cloth ripple
    [1792, 1502], // gentle cloth ripple
    [1928, 1512], // softly angled upper-right corner
    [1938, 1604],
    [1942, 1696], // smooth bend over bullnose lip
    [1954, 1776],
    [1968, 1924],
    [1978, H + 4],
    [1468, H + 4],
    [1482, 1916],
    [1496, 1770],
    [1504, 1696],
    [1512, 1594],
  ];
  const towelPoly = catmullRomClosed(towelCtrl, 6);
  const mask = buildPolyMask(towelPoly);

  // Clean planar-to-draped gingham weave (ZERO high-frequency pixel cotton noise!)
  const redCol: RGB = [214, 74, 58];
  const midCol: RGB = [230, 134, 116];
  const creamCol: RGB = [252, 243, 223];
  const checkSize = 54;

  for (let my = 0; my < mask.h; my++) {
    const y = mask.y0 + my;
    const rowOff = y * W * 3;
    const mOff = my * mask.w;
    for (let mx = 0; mx < mask.w; mx++) {
      if (mask.data[mOff + mx] === 0) continue;
      const x = mask.x0 + mx;
      const nx = (x - 1722) / 225;

      let u: number;
      let v: number;
      let foldShade = 1.0;

      if (y < lipY) {
        const ry = (y - 1490) / (lipY - 1490);
        const ripple = Math.sin(nx * 5.0 + 0.4) * (1 - ry * 0.4) * 14;
        u = (x - 1510) * (1 + (1 - ry) * 0.08) + ripple * 0.25;
        v = (y - 1490) * 1.12 + ripple + Math.cos(nx * 2.2) * 10;
        foldShade = 0.96 + Math.sin(nx * 5.0 + 0.4) * 0.06;
        foldShade += smoothstep(lipY - 40, lipY - 4, y) * 0.07;
      } else if (y < bendEndY) {
        const by = (y - lipY) / (bendEndY - lipY);
        const wave = Math.sin(nx * 4.8 + 0.35);
        u = (x - 1510) + wave * 6 * by;
        v = (lipY - 1490) * 1.12 + by * 76 + wave * 4;
        foldShade = lerp(1.04, 0.78, Math.pow(by, 1.15)) + wave * 0.055;
      } else {
        const hy = (y - bendEndY) / (H - bendEndY);
        const wave = Math.sin(nx * 4.9 + 0.35 + hy * 0.28);
        const flare = 1 - hy * 0.07;
        u = (x - 1510) * flare + wave * 10;
        v = (lipY - 1490) * 1.12 + 76 + (y - bendEndY) * 1.05 + wave * 12;
        foldShade = 0.86 + wave * 0.14 + smoothstep(0.65, 0, hy) * 0.04;
        foldShade *= lerp(0.84, 1.0, smoothstep(0, 0.22, hy));
      }

      const cu = ((Math.floor(u / checkSize) % 2) + 2) % 2;
      const cv = ((Math.floor(v / checkSize) % 2) + 2) % 2;
      let base: RGB;
      if (cu === 0 && cv === 0) base = redCol;
      else if (cu === 1 && cv === 1) base = creamCol;
      else base = midCol;

      const idx = rowOff + x * 3;
      buf[idx] = clamp(base[0] * foldShade, 0, 255);
      buf[idx + 1] = clamp(base[1] * foldShade, 0, 255);
      buf[idx + 2] = clamp(base[2] * foldShade, 0, 255);
    }
  }

  // Soft vertical drapery crease lines along hanging cloth valleys
  strokePolyline(
    sampleCubic([1604, lipY + 20], [1596, 1814], [1586, 1940], [1574, H], 16),
    2.8,
    [118, 34, 24],
    false,
    0.32
  );
  strokePolyline(
    sampleCubic([1788, lipY + 18], [1798, 1824], [1810, 1950], [1822, H], 16),
    2.8,
    [118, 34, 24],
    false,
    0.34
  );

  // Highlight crest right across the bullnose lip bend!
  strokePolyline(
    sampleCubic([1504, lipY + 2], [1645, lipY - 5], [1795, lipY - 4], [1942, lipY + 2], 22),
    8.0,
    [255, 248, 232],
    false,
    0.34
  );

  // Crisp stitched hem dashes along folded left, right, & top edges
  const drawDashedHem = (pts: readonly Pt[], dash = 18, gap = 14): void => {
    let acc = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.5) continue;
      let d = 0;
      while (d < len) {
        const mod = acc % (dash + gap);
        const rem = mod < dash ? dash - mod : dash + gap - mod;
        const step = Math.min(rem, len - d);
        if (mod < dash && step > 1) {
          const t0 = d / len;
          const t1 = (d + step) / len;
          drawCapsuleAA(
            lerp(a[0], b[0], t0),
            lerp(a[1], b[1], t0),
            lerp(a[0], b[0], t1),
            lerp(a[1], b[1], t1),
            1.6,
            [255, 248, 234],
            0.76
          );
        }
        d += step;
        acc += step;
      }
    }
  };
  drawDashedHem(sampleCubic([1534, 1512], [1522, 1696], [1504, 1880], [1488, H], 26));
  drawDashedHem(sampleCubic([1916, 1526], [1926, 1696], [1942, 1880], [1956, H], 26));

  strokePolyline(towelPoly, 5.2, INK, true, 0.96);
}

// ============================================================================
// SCENE LAYER 8: Gentle Global Warm Morning Lighting Kiss (Additive/Soft)
// ============================================================================
function applyMorningSunbeamOverlay(): void {
  // Subtle diagonal golden sunbeam floating gently across upper-left -> lower-center
  for (let y = 0; y < 1680; y++) {
    const rowOff = y * W * 3;
    const beamCenter = 280 + y * 0.62;
    const fadeY = (1 - smoothstep(450, 1680, y) * 0.72);
    for (let x = 0; x < W; x++) {
      const d = x - beamCenter;
      if (d < -360 || d > 520) continue;
      const g = Math.exp(-Math.pow(d / 285, 2)) * 0.085 * fadeY;
      const idx = rowOff + x * 3;
      buf[idx] = clamp(buf[idx] + g * 255, 0, 255);
      buf[idx + 1] = clamp(buf[idx + 1] + g * 238, 0, 255);
      buf[idx + 2] = clamp(buf[idx + 2] + g * 182, 0, 255);
    }
  }
}

// ============================================================================
// 2x2 Box Downsample & Deterministic Smallest-of-4 Lossless RGB24 PNG Encoder
// ============================================================================
function downsample2x2(src: Uint8Array): Uint8Array {
  const dst = new Uint8Array(OUT_W * OUT_H * 3);
  const srcStride = W * 3;
  for (let y = 0; y < OUT_H; y++) {
    const r0 = (y * 2) * srcStride;
    const r1 = r0 + srcStride;
    const dRow = y * OUT_W * 3;
    for (let x = 0; x < OUT_W; x++) {
      const s0 = r0 + x * 6;
      const s1 = r1 + x * 6;
      const di = dRow + x * 3;
      dst[di] = (src[s0] + src[s0 + 3] + src[s1] + src[s1 + 3] + 2) >> 2;
      dst[di + 1] = (src[s0 + 1] + src[s0 + 4] + src[s1 + 1] + src[s1 + 4] + 2) >> 2;
      dst[di + 2] = (src[s0 + 2] + src[s0 + 5] + src[s1 + 2] + src[s1 + 5] + 2) >> 2;
    }
  }
  return dst;
}

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? (0xedb88320 ^ (c >>> 1)) >>> 0 : (c >>> 1) >>> 0;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, payload: Buffer): Buffer {
  const len = payload.length;
  const out = Buffer.allocUnsafe(len + 12);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, "ascii");
  payload.copy(out, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function buildFilteredScanlines(
  rgb: Uint8Array,
  mode: "adaptive5" | "allPaeth" | "allSub" | "allUp"
): Buffer {
  const rowBytes = OUT_W * 3;
  const out = Buffer.allocUnsafe(OUT_H * (1 + rowBytes));
  const cand = new Uint8Array(rowBytes);
  const best = new Uint8Array(rowBytes);

  for (let y = 0; y < OUT_H; y++) {
    const curOff = y * rowBytes;
    const prevOff = (y - 1) * rowBytes;
    const outOff = y * (1 + rowBytes);

    if (mode !== "adaptive5") {
      const f = mode === "allSub" ? 1 : mode === "allUp" ? 2 : 4;
      out[outOff] = f;
      for (let i = 0; i < rowBytes; i++) {
        const cur = rgb[curOff + i];
        const a = i >= 3 ? rgb[curOff + i - 3] : 0;
        const b = y > 0 ? rgb[prevOff + i] : 0;
        const c = y > 0 && i >= 3 ? rgb[prevOff + i - 3] : 0;
        if (f === 1) out[outOff + 1 + i] = (cur - a) & 0xff;
        else if (f === 2) out[outOff + 1 + i] = (cur - b) & 0xff;
        else out[outOff + 1 + i] = (cur - paethPredictor(a, b, c)) & 0xff;
      }
      continue;
    }

    let bestFilter = 0;
    let bestScore = Infinity;

    for (let f = 0; f < 5; f++) {
      let score = 0;
      for (let i = 0; i < rowBytes; i++) {
        const cur = rgb[curOff + i];
        const a = i >= 3 ? rgb[curOff + i - 3] : 0;
        const b = y > 0 ? rgb[prevOff + i] : 0;
        const c = y > 0 && i >= 3 ? rgb[prevOff + i - 3] : 0;
        let v: number;
        if (f === 0) v = cur;
        else if (f === 1) v = (cur - a) & 0xff;
        else if (f === 2) v = (cur - b) & 0xff;
        else if (f === 3) v = (cur - ((a + b) >> 1)) & 0xff;
        else v = (cur - paethPredictor(a, b, c)) & 0xff;
        cand[i] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) {
        bestScore = score;
        bestFilter = f;
        best.set(cand);
      }
    }

    out[outOff] = bestFilter;
    out.set(best, outOff + 1);
  }
  return out;
}

function encodeSmallestOf4Png(rgb: Uint8Array): Buffer {
  const adaptiveRaw = buildFilteredScanlines(rgb, "adaptive5");
  const paethRaw = buildFilteredScanlines(rgb, "allPaeth");

  const candidates: Buffer[] = [
    zlib.deflateSync(adaptiveRaw, { level: 9, strategy: zlib.constants.Z_DEFAULT_STRATEGY }),
    zlib.deflateSync(adaptiveRaw, { level: 9, strategy: zlib.constants.Z_FILTERED }),
    zlib.deflateSync(paethRaw, { level: 9, strategy: zlib.constants.Z_DEFAULT_STRATEGY }),
    zlib.deflateSync(paethRaw, { level: 9, strategy: zlib.constants.Z_FILTERED }),
  ];

  let smallestIdat = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].length < smallestIdat.length) smallestIdat = candidates[i];
  }

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(OUT_W, 0);
  ihdr.writeUInt32BE(OUT_H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB24 truecolor
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // adaptive filter
  ihdr[12] = 0; // non-interlaced

  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", smallestIdat),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================================================================
// MAIN ENTRYPOINT
// ============================================================================
function main(): void {
  renderKitchenBackground();
  renderFlourAndCrumbsTrail();
  renderKraftBag();
  const anchors = renderCroissant();
  renderCroissantWrapAndKnot(anchors.crownTop, anchors.waistBottom, anchors.knotPos);
  renderHamsterAndTautTwine(anchors.knotPos);
  renderCheckeredTowel();
  applyMorningSunbeamOverlay();

  const rgb1024 = downsample2x2(buf);
  const png = encodeSmallestOf4Png(rgb1024);

  const w = png.readUInt32BE(16);
  const h = png.readUInt32BE(20);
  if (w !== OUT_W || h !== OUT_H || png.length > 1048576) {
    throw new Error(`Invalid output PNG: ${w}x${h}, ${png.length} bytes`);
  }

  const outputPath = (process.env.OUTPUT_PATH && process.env.OUTPUT_PATH.trim()) || "/output/entry.png";
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, png);
}

main();
