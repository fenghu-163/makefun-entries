import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ============================================================================
// Pure Node 22 TypeScript Procedural Illustration Engine (Erasable Syntax Only)
// 2048x2048 Internal Canvas -> 1024x1024 2x2 Box-Downsampled 8-bit RGB PNG
// v2: "Double Nap Solidarity" + Stealth-Crowned Grandpa — 100% Wordless
// ============================================================================

const OUT_W = 1024;
const OUT_H = 1024;
const S = 2;
const W = OUT_W * S;
const H = OUT_H * S;

type RGB = readonly [number, number, number];
type RGBA = readonly [number, number, number, number];
type Pt = readonly [number, number];

type ColorStop = readonly [number, number, number, number, number]; // t, r, g, b, a (0..1)

type Paint =
  | { readonly kind: "solid"; readonly c: RGB }
  | {
      readonly kind: "lin";
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
      readonly stops: readonly ColorStop[];
    }
  | {
      readonly kind: "rad";
      readonly cx: number;
      readonly cy: number;
      readonly r0: number;
      readonly r1: number;
      readonly stops: readonly ColorStop[];
    }
  | {
      readonly kind: "fn";
      readonly eval: (lx: number, ly: number) => RGBA;
    };

const INK: RGB = [42, 26, 20]; // Warm espresso-sepia ink (#2A1A14)

// Canvas buffers
const buf = new Float32Array(W * H * 3);
const strokeStamp = new Int32Array(W * H);
const strokeCov = new Float32Array(W * H);
let touched = new Int32Array(524288);
let curStamp = 0;

// Clip buffer (single-level smooth coverage mask)
const clipStamp = new Int32Array(W * H);
const clipCov = new Float32Array(W * H);
let curClip = 0;
let clipActive = false;
let clipMinX = 0;
let clipMaxX = W - 1;
let clipMinY = 0;
let clipMaxY = H - 1;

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

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hex(h: string): RGB {
  const n = parseInt(h.startsWith("#") ? h.slice(1) : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function solid(c: RGB | string): Paint {
  return { kind: "solid", c: typeof c === "string" ? hex(c) : c };
}

function lin(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: readonly (readonly [number, string | RGB, number?])[],
): Paint {
  const parsed: ColorStop[] = stops.map(([t, col, a]) => {
    const rgb = typeof col === "string" ? hex(col) : col;
    return [t, rgb[0], rgb[1], rgb[2], a === undefined ? 1 : a];
  });
  return { kind: "lin", x0, y0, x1, y1, stops: parsed };
}

function rad(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  stops: readonly (readonly [number, string | RGB, number?])[],
): Paint {
  const parsed: ColorStop[] = stops.map(([t, col, a]) => {
    const rgb = typeof col === "string" ? hex(col) : col;
    return [t, rgb[0], rgb[1], rgb[2], a === undefined ? 1 : a];
  });
  return { kind: "rad", cx, cy, r0, r1, stops: parsed };
}

function sampleStops(
  stops: readonly ColorStop[],
  t: number,
): readonly [number, number, number, number] {
  if (t <= stops[0][0]) {
    const s = stops[0];
    return [s[1], s[2], s[3], s[4]];
  }
  const last = stops[stops.length - 1];
  if (t >= last[0]) {
    return [last[1], last[2], last[3], last[4]];
  }
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a[0] && t <= b[0]) {
      const span = b[0] - a[0];
      const u = span > 1e-6 ? (t - a[0]) / span : 0;
      return [
        a[1] + (b[1] - a[1]) * u,
        a[2] + (b[2] - a[2]) * u,
        a[3] + (b[3] - a[3]) * u,
        a[4] + (b[4] - a[4]) * u,
      ];
    }
  }
  return [last[1], last[2], last[3], last[4]];
}

function evalPaint(
  p: Paint,
  lx: number,
  ly: number,
): readonly [number, number, number, number] {
  if (p.kind === "solid") {
    return [p.c[0], p.c[1], p.c[2], 1];
  }
  if (p.kind === "lin") {
    const dx = p.x1 - p.x0;
    const dy = p.y1 - p.y0;
    const len2 = dx * dx + dy * dy;
    const t = len2 > 1e-6 ? ((lx - p.x0) * dx + (ly - p.y0) * dy) / len2 : 0;
    return sampleStops(p.stops, t);
  }
  if (p.kind === "rad") {
    const dx = lx - p.cx;
    const dy = ly - p.cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    const span = p.r1 - p.r0;
    const t = span > 1e-6 ? (d - p.r0) / span : 0;
    return sampleStops(p.stops, t);
  }
  return p.eval(lx, ly);
}

function blendIdx(
  idx: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  if (clipActive) {
    if (clipStamp[idx] !== curClip) return;
    a *= clipCov[idx];
  }
  if (a <= 0.001) return;
  if (a >= 0.999) {
    const o = idx * 3;
    buf[o] = r;
    buf[o + 1] = g;
    buf[o + 2] = b;
    return;
  }
  const o = idx * 3;
  const inv = 1 - a;
  buf[o] = buf[o] * inv + r * a;
  buf[o + 1] = buf[o + 1] * inv + g * a;
  buf[o + 2] = buf[o + 2] * inv + b * a;
}

// ============================================================================
// Path / Curve Builders (Logical 0..1024 Coordinates)
// ============================================================================

function flattenQuad(
  out: Pt[],
  x0: number,
  y0: number,
  cx: number,
  cy: number,
  x1: number,
  y1: number,
  steps = 16,
): void {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    out.push([
      mt * mt * x0 + 2 * mt * t * cx + t * t * x1,
      mt * mt * y0 + 2 * mt * t * cy + t * t * y1,
    ]);
  }
}

function flattenCubic(
  out: Pt[],
  x0: number,
  y0: number,
  c1x: number,
  c1y: number,
  c2x: number,
  c2y: number,
  x1: number,
  y1: number,
  steps = 20,
): void {
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const mt2 = mt * mt;
    const t2 = t * t;
    out.push([
      mt2 * mt * x0 + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * x1,
      mt2 * mt * y0 + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * y1,
    ]);
  }
}

class Path2 {
  pts: Pt[] = [];
  private lx = 0;
  private ly = 0;

  m(x: number, y: number): Path2 {
    this.pts.push([x, y]);
    this.lx = x;
    this.ly = y;
    return this;
  }

  l(x: number, y: number): Path2 {
    this.pts.push([x, y]);
    this.lx = x;
    this.ly = y;
    return this;
  }

  q(cx: number, cy: number, x: number, y: number, steps = 14): Path2 {
    flattenQuad(this.pts, this.lx, this.ly, cx, cy, x, y, steps);
    this.lx = x;
    this.ly = y;
    return this;
  }

  c(
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    x: number,
    y: number,
    steps = 18,
  ): Path2 {
    flattenCubic(this.pts, this.lx, this.ly, c1x, c1y, c2x, c2y, x, y, steps);
    this.lx = x;
    this.ly = y;
    return this;
  }

  get(): Pt[] {
    return this.pts;
  }
}

function p2(): Path2 {
  return new Path2();
}

function xformPts(
  pts: readonly Pt[],
  cx: number,
  cy: number,
  ang: number,
  sx = 1,
  sy = 1,
): Pt[] {
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  return pts.map(([x, y]) => {
    const px = x * sx;
    const py = y * sy;
    return [cx + px * ca - py * sa, cy + px * sa + py * ca];
  });
}

function ellipsePts(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ang = 0,
  segs = 48,
): Pt[] {
  const pts: Pt[] = [];
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  for (let i = 0; i < segs; i++) {
    const th = (i / segs) * Math.PI * 2;
    const lx = Math.cos(th) * rx;
    const ly = Math.sin(th) * ry;
    pts.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
  }
  return pts;
}

function circlePts(cx: number, cy: number, r: number, segs = 40): Pt[] {
  return ellipsePts(cx, cy, r, r, 0, segs);
}

function roundRectPts(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): Pt[] {
  const rr = Math.min(r, w * 0.5, h * 0.5);
  const path = p2().m(x + rr, y).l(x + w - rr, y);
  path.q(x + w, y, x + w, y + rr, 6);
  path.l(x + w, y + h - rr);
  path.q(x + w, y + h, x + w - rr, y + h, 6);
  path.l(x + rr, y + h);
  path.q(x, y + h, x, y + h - rr, 6);
  path.l(x, y + rr);
  path.q(x, y, x + rr, y, 6);
  return path.get();
}

function rasterizePoly(
  pts: readonly Pt[],
  cb: (idx: number, lx: number, ly: number, cov: number) => void,
): void {
  const n = pts.length;
  if (n < 3) return;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const sx = new Float64Array(n);
  const sy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const px = pts[i][0] * S;
    const py = pts[i][1] * S;
    sx[i] = px;
    sy[i] = py;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }

  let y0 = Math.max(0, Math.floor(minY) - 1);
  let y1 = Math.min(H - 1, Math.ceil(maxY) + 1);
  let x0 = Math.max(0, Math.floor(minX) - 1);
  let x1 = Math.min(W - 1, Math.ceil(maxX) + 1);
  if (clipActive) {
    if (y0 < clipMinY) y0 = clipMinY;
    if (y1 > clipMaxY) y1 = clipMaxY;
    if (x0 < clipMinX) x0 = clipMinX;
    if (x1 > clipMaxX) x1 = clipMaxX;
  }
  if (y0 > y1 || x0 > x1) return;

  const SUB = 2;
  const spanW = x1 - x0 + 1;
  const rowCov = new Float32Array(spanW);
  const crossings: number[] = [];
  const windDirs: number[] = [];

  for (let py = y0; py <= y1; py++) {
    rowCov.fill(0);
    let anyHit = false;
    for (let s = 0; s < SUB; s++) {
      const scanY = py + (s + 0.5) / SUB;
      crossings.length = 0;
      windDirs.length = 0;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ay = sy[j];
        const by = sy[i];
        if ((ay <= scanY && by > scanY) || (by <= scanY && ay > scanY)) {
          const t = (scanY - ay) / (by - ay);
          crossings.push(sx[j] + t * (sx[i] - sx[j]));
          windDirs.push(by > ay ? 1 : -1);
        }
      }
      if (crossings.length < 2) continue;
      for (let a = 1; a < crossings.length; a++) {
        const cx = crossings[a];
        const wd = windDirs[a];
        let b = a - 1;
        while (b >= 0 && crossings[b] > cx) {
          crossings[b + 1] = crossings[b];
          windDirs[b + 1] = windDirs[b];
          b--;
        }
        crossings[b + 1] = cx;
        windDirs[b + 1] = wd;
      }

      let wind = 0;
      let spanStart = 0;
      for (let k = 0; k < crossings.length; k++) {
        const prev = wind;
        wind += windDirs[k];
        if (prev === 0 && wind !== 0) {
          spanStart = crossings[k];
        } else if (prev !== 0 && wind === 0) {
          const spanEnd = crossings[k];
          const lx0 = Math.max(x0, Math.floor(spanStart));
          const lx1 = Math.min(x1, Math.floor(spanEnd));
          for (let px = lx0; px <= lx1; px++) {
            const ov = Math.min(px + 1, spanEnd) - Math.max(px, spanStart);
            if (ov > 0) {
              rowCov[px - x0] += ov / SUB;
              anyHit = true;
            }
          }
        }
      }
    }
    if (!anyHit) continue;
    const rowOff = py * W;
    const ly = (py + 0.5) / S;
    for (let dx = 0; dx < spanW; dx++) {
      const c = rowCov[dx];
      if (c > 0.002) {
        const px = x0 + dx;
        cb(rowOff + px, (px + 0.5) / S, ly, c > 1 ? 1 : c);
      }
    }
  }
}

function fillPath(pts: readonly Pt[], paint: Paint, alpha = 1): void {
  if (paint.kind === "solid") {
    const r = paint.c[0];
    const g = paint.c[1];
    const b = paint.c[2];
    rasterizePoly(pts, (idx, _lx, _ly, cov) => {
      blendIdx(idx, r, g, b, cov * alpha);
    });
  } else {
    rasterizePoly(pts, (idx, lx, ly, cov) => {
      const [r, g, b, pa] = evalPaint(paint, lx, ly);
      blendIdx(idx, r, g, b, cov * alpha * pa);
    });
  }
}

function fillEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  paint: Paint,
  alpha = 1,
  ang = 0,
): void {
  fillPath(
    ellipsePts(
      cx,
      cy,
      rx,
      ry,
      ang,
      Math.max(24, Math.min(64, Math.round((rx + ry) * 0.7))),
    ),
    paint,
    alpha,
  );
}

function fillCircle(
  cx: number,
  cy: number,
  r: number,
  paint: Paint,
  alpha = 1,
): void {
  fillEllipse(cx, cy, r, r, paint, alpha, 0);
}

function beginClip(pts: readonly Pt[]): void {
  curClip++;
  clipActive = false;
  let minX = W;
  let maxX = -1;
  let minY = H;
  let maxY = -1;
  rasterizePoly(pts, (idx, _lx, _ly, cov) => {
    clipStamp[idx] = curClip;
    clipCov[idx] = cov;
    const py = (idx / W) | 0;
    const px = idx - py * W;
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  });
  clipMinX = minX;
  clipMaxX = maxX;
  clipMinY = minY;
  clipMaxY = maxY;
  clipActive = minX <= maxX && minY <= maxY;
}

function endClip(): void {
  clipActive = false;
  clipMinX = 0;
  clipMaxX = W - 1;
  clipMinY = 0;
  clipMaxY = H - 1;
}

function withClip(pts: readonly Pt[], fn: () => void): void {
  beginClip(pts);
  try {
    fn();
  } finally {
    endClip();
  }
}

function ensureTouchedCapacity(need: number): void {
  if (need <= touched.length) return;
  let cap = touched.length;
  while (cap < need) cap *= 2;
  const next = new Int32Array(cap);
  next.set(touched);
  touched = next;
}

function strokePath(
  pts: readonly Pt[],
  width: number,
  color: RGB | string = INK,
  alpha = 1,
  closed = false,
): void {
  const n = pts.length;
  if (n < 2 || width <= 0 || alpha <= 0.001) return;
  const rgb = typeof color === "string" ? hex(color) : color;
  const halfW = width * 0.5 * S;
  const pad = Math.ceil(halfW + 1.5);
  curStamp++;
  let tLen = 0;

  const segCount = closed ? n : n - 1;
  for (let i = 0; i < segCount; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const ax = a[0] * S;
    const ay = a[1] * S;
    const bx = b[0] * S;
    const by = b[1] * S;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;

    let x0 = Math.floor(Math.min(ax, bx)) - pad;
    let x1 = Math.ceil(Math.max(ax, bx)) + pad;
    let y0 = Math.floor(Math.min(ay, by)) - pad;
    let y1 = Math.ceil(Math.max(ay, by)) + pad;
    if (x0 < 0) x0 = 0;
    if (x1 > W - 1) x1 = W - 1;
    if (y0 < 0) y0 = 0;
    if (y1 > H - 1) y1 = H - 1;
    if (clipActive) {
      if (x0 < clipMinX) x0 = clipMinX;
      if (x1 > clipMaxX) x1 = clipMaxX;
      if (y0 < clipMinY) y0 = clipMinY;
      if (y1 > clipMaxY) y1 = clipMaxY;
    }
    if (x0 > x1 || y0 > y1) continue;

    for (let py = y0; py <= y1; py++) {
      const cy = py + 0.5;
      const rowOff = py * W;
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        let t = 0;
        if (len2 > 1e-6) {
          t = ((cx - ax) * dx + (cy - ay) * dy) / len2;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
        }
        const ex = cx - (ax + t * dx);
        const ey = cy - (ay + t * dy);
        const d = Math.sqrt(ex * ex + ey * ey);
        const c = halfW + 0.65 - d;
        if (c <= 0) continue;
        const cov = c >= 1.3 ? 1 : c / 1.3;
        const idx = rowOff + px;
        if (strokeStamp[idx] !== curStamp) {
          strokeStamp[idx] = curStamp;
          strokeCov[idx] = cov;
          if (tLen >= touched.length) ensureTouchedCapacity(tLen + 65536);
          touched[tLen++] = idx;
        } else if (cov > strokeCov[idx]) {
          strokeCov[idx] = cov;
        }
      }
    }
  }

  for (let i = 0; i < tLen; i++) {
    const idx = touched[i];
    blendIdx(idx, rgb[0], rgb[1], rgb[2], strokeCov[idx] * alpha);
  }
}

function strokeEllipse(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  width: number,
  color: RGB | string = INK,
  alpha = 1,
  ang = 0,
): void {
  strokePath(ellipsePts(cx, cy, rx, ry, ang, 48), width, color, alpha, true);
}

function strokeTapered(
  pts: readonly Pt[],
  w0: number,
  w1: number,
  color: RGB | string,
  alpha = 1,
): void {
  const n = pts.length;
  if (n < 2) return;
  const rgb = typeof color === "string" ? hex(color) : color;
  curStamp++;
  let tLen = 0;

  const cum = new Float64Array(n);
  let total = 0;
  for (let i = 1; i < n; i++) {
    const dx = pts[i][0] - pts[i - 1][0];
    const dy = pts[i][1] - pts[i - 1][1];
    total += Math.sqrt(dx * dx + dy * dy);
    cum[i] = total;
  }
  if (total < 1e-6) return;

  for (let i = 0; i < n - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const ax = a[0] * S;
    const ay = a[1] * S;
    const bx = b[0] * S;
    const by = b[1] * S;
    const dx = bx - ax;
    const dy = by - ay;
    const len2 = dx * dx + dy * dy;
    const wa = lerp(w0, w1, cum[i] / total) * 0.5 * S;
    const wb = lerp(w0, w1, cum[i + 1] / total) * 0.5 * S;
    const pad = Math.ceil(Math.max(wa, wb) + 1.5);

    let x0 = Math.max(0, Math.floor(Math.min(ax, bx)) - pad);
    let x1 = Math.min(W - 1, Math.ceil(Math.max(ax, bx)) + pad);
    let y0 = Math.max(0, Math.floor(Math.min(ay, by)) - pad);
    let y1 = Math.min(H - 1, Math.ceil(Math.max(ay, by)) + pad);
    if (clipActive) {
      if (x0 < clipMinX) x0 = clipMinX;
      if (x1 > clipMaxX) x1 = clipMaxX;
      if (y0 < clipMinY) y0 = clipMinY;
      if (y1 > clipMaxY) y1 = clipMaxY;
    }
    if (x0 > x1 || y0 > y1) continue;

    for (let py = y0; py <= y1; py++) {
      const cy = py + 0.5;
      const rowOff = py * W;
      for (let px = x0; px <= x1; px++) {
        const cx = px + 0.5;
        let t = 0;
        if (len2 > 1e-6) {
          t = ((cx - ax) * dx + (cy - ay) * dy) / len2;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
        }
        const ex = cx - (ax + t * dx);
        const ey = cy - (ay + t * dy);
        const d = Math.sqrt(ex * ex + ey * ey);
        const hw = wa + (wb - wa) * t;
        const c = hw + 0.65 - d;
        if (c <= 0) continue;
        const cov = c >= 1.3 ? 1 : c / 1.3;
        const idx = rowOff + px;
        if (strokeStamp[idx] !== curStamp) {
          strokeStamp[idx] = curStamp;
          strokeCov[idx] = cov;
          if (tLen >= touched.length) ensureTouchedCapacity(tLen + 65536);
          touched[tLen++] = idx;
        } else if (cov > strokeCov[idx]) {
          strokeCov[idx] = cov;
        }
      }
    }
  }

  for (let i = 0; i < tLen; i++) {
    const idx = touched[i];
    blendIdx(idx, rgb[0], rgb[1], rgb[2], strokeCov[idx] * alpha);
  }
}

function paintShape(
  pts: readonly Pt[],
  fill: Paint,
  strokeW: number,
  strokeColor: RGB | string = INK,
  fillAlpha = 1,
): void {
  fillPath(pts, fill, fillAlpha);
  if (strokeW > 0) strokePath(pts, strokeW, strokeColor, 1, true);
}

// Smooth radial screen-softened warm glow
function addGlow(
  cx: number,
  cy: number,
  radius: number,
  color: RGB | string,
  intensity: number,
  power = 2.0,
): void {
  const rgb = typeof color === "string" ? hex(color) : color;
  const rS = radius * S;
  const cxS = cx * S;
  const cyS = cy * S;
  const x0 = Math.max(0, Math.floor(cxS - rS));
  const x1 = Math.min(W - 1, Math.ceil(cxS + rS));
  const y0 = Math.max(0, Math.floor(cyS - rS));
  const y1 = Math.min(H - 1, Math.ceil(cyS + rS));
  const r2 = rS * rS;

  for (let py = y0; py <= y1; py++) {
    const dy = py + 0.5 - cyS;
    const dy2 = dy * dy;
    const rowOff = py * W;
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cxS;
      const d2 = dx * dx + dy2;
      if (d2 >= r2) continue;
      const u = 1 - Math.sqrt(d2) / rS;
      const g = Math.pow(u, power) * intensity;
      const o = (rowOff + px) * 3;
      const sr = buf[o] / 255;
      const sg = buf[o + 1] / 255;
      const sb = buf[o + 2] / 255;
      const gr = (rgb[0] / 255) * g;
      const gg = (rgb[1] / 255) * g;
      const gb = (rgb[2] / 255) * g;
      buf[o] = clamp((sr + gr - sr * gr * 0.65) * 255, 0, 255);
      buf[o + 1] = clamp((sg + gg - sg * gg * 0.65) * 255, 0, 255);
      buf[o + 2] = clamp((sb + gb - sb * gb * 0.65) * 255, 0, 255);
    }
  }
}

// Uniform-channel vignette (eliminates cross-channel LSB churn for cleaner PNG compression!)
function applyVignette(): void {
  const cx = W * 0.5;
  const cy = H * 0.49;
  const maxR = W * 0.72;
  for (let py = 0; py < H; py++) {
    const dy = (py - cy) / maxR;
    const dy2 = dy * dy;
    const rowOff = py * W * 3;
    for (let px = 0; px < W; px++) {
      const dx = (px - cx) / maxR;
      const d = Math.sqrt(dx * dx + dy2);
      if (d <= 0.54) continue;
      const t = clamp((d - 0.54) / 0.52, 0, 1);
      const v = 1 - t * t * 0.34;
      const o = rowOff + px * 3;
      buf[o] *= v;
      buf[o + 1] *= v;
      buf[o + 2] *= v;
    }
  }
}

// Clean seamless sleeve helper: draws arm outline + fill, then blends shoulder patch softly
// so there is ZERO hard black mannequin cap cutting across the torso!
function drawSeamlessArm(
  pts: readonly Pt[],
  w0: number,
  w1: number,
  sleeveColor: string,
  shadeColor: string,
  strokeW: number,
  cuffPts?: readonly Pt[],
  cuffColor?: string,
  patchRadius?: number,
): void {
  strokeTapered(pts, w0 + strokeW * 1.85, w1 + strokeW * 1.85, INK, 1);
  strokeTapered(pts, w0, w1, sleeveColor, 1);
  const offPts: Pt[] = pts.map(([x, y]) => [x, y + w0 * 0.14]);
  strokeTapered(offPts, w0 * 0.38, w1 * 0.32, shadeColor, 0.34);
  if (cuffPts && cuffColor) {
    strokeTapered(cuffPts, w1 * 1.04 + strokeW * 1.2, w1 * 1.02 + strokeW * 1.2, INK, 1);
    strokeTapered(cuffPts, w1 * 1.04, w1 * 1.02, cuffColor, 1);
  }
  if (patchRadius && patchRadius > 0) {
    // Seamless fabric patch over the shoulder socket erasing any hard interior ink arc
    fillCircle(pts[0][0], pts[0][1], patchRadius, solid(sleeveColor));
  }
}

function drawPartyHat(
  baseX: number,
  baseY: number,
  baseW: number,
  height: number,
  tilt: number,
  coneFill: Paint,
  rimColor: string,
  pomColor: string,
  pattern: "dots" | "stripes",
  accentColors: readonly string[],
  strokeW: number,
): void {
  const hw = baseW * 0.5;
  const localCone = p2()
    .m(-hw, 0)
    .q(0, Math.max(4, baseW * 0.15), hw, 0, 10)
    .l(0, -height)
    .l(-hw, 0)
    .get();
  const conePts = xformPts(localCone, baseX, baseY, tilt);

  fillPath(conePts, coneFill);
  withClip(conePts, () => {
    if (pattern === "dots") {
      const dotR = baseW * 0.09;
      const rows = [
        { y: -height * 0.22, xs: [-0.26, 0.06, 0.32] },
        { y: -height * 0.48, xs: [-0.15, 0.17] },
        { y: -height * 0.72, xs: [0.02] },
      ];
      let di = 0;
      for (const row of rows) {
        for (const xf of row.xs) {
          const [dx, dy] = xformPts([[xf * baseW, row.y]], baseX, baseY, tilt)[0];
          fillCircle(
            dx,
            dy,
            dotR * (di % 2 === 0 ? 1.0 : 0.85),
            solid(accentColors[di % accentColors.length]),
          );
          di++;
        }
      }
    } else {
      for (let i = 0; i < 4; i++) {
        const yA = -height * (0.14 + i * 0.21);
        const yB = yA - height * 0.09;
        const stripe = xformPts(
          [
            [-hw - 10, yA + 7],
            [hw + 10, yA - 7],
            [hw + 10, yB - 7],
            [-hw - 10, yB + 7],
          ],
          baseX,
          baseY,
          tilt,
        );
        fillPath(stripe, solid(accentColors[i % accentColors.length]), 0.94);
      }
    }
    const shadeL = xformPts(
      [
        [0, -height],
        [-hw - 4, 8],
        [-hw * 0.22, 10],
      ],
      baseX,
      baseY,
      tilt,
    );
    fillPath(shadeL, solid("#FFF5DD"), 0.18);
    const shadeR = xformPts(
      [
        [0, -height],
        [hw * 0.2, 10],
        [hw + 4, 8],
      ],
      baseX,
      baseY,
      tilt,
    );
    fillPath(shadeR, solid("#1E1216"), 0.22);
  });
  strokePath(conePts, strokeW, INK, 1, true);

  const rimPts = xformPts(
    p2().m(-hw, 1).q(0, Math.max(4, baseW * 0.16), hw, 1, 10).get(),
    baseX,
    baseY,
    tilt,
  );
  strokePath(rimPts, strokeW * 1.85, rimColor, 1, false);
  strokePath(rimPts, strokeW * 0.52, INK, 0.72, false);

  const [tipX, tipY] = xformPts([[0, -height - 2]], baseX, baseY, tilt)[0];
  const pr = baseW * 0.175;
  const pomPts: Pt[] = [];
  const lobes = 10;
  for (let i = 0; i < lobes * 4; i++) {
    const th = (i / (lobes * 4)) * Math.PI * 2;
    const rr = pr * (0.86 + 0.18 * Math.abs(Math.sin(th * lobes * 0.5)));
    pomPts.push([tipX + Math.cos(th) * rr, tipY + Math.sin(th) * rr]);
  }
  fillPath(
    pomPts,
    rad(tipX - pr * 0.3, tipY - pr * 0.3, 1, pr * 1.3, [
      [0, "#FFF6CE"],
      [0.55, pomColor],
      [1, "#C98D26"],
    ]),
  );
  strokePath(pomPts, Math.max(1.5, strokeW * 0.76), INK, 1, true);
}

function drawHand(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  ang: number,
  skinLit: string,
  skinShade: string,
  strokeW: number,
): void {
  const palm = ellipsePts(cx, cy, rx, ry, ang, 28);
  paintShape(
    palm,
    rad(cx - rx * 0.28, cy - ry * 0.28, 1, Math.max(rx, ry) * 1.25, [
      [0, skinLit],
      [1, skinShade],
    ]),
    strokeW,
    INK,
  );
}

// ============================================================================
// LAYER 1: Clean Twilight Parlor Background (0px Ink, ZERO Wall Frames!)
// ============================================================================
function drawBackground(): void {
  // Single clean linear dusk-slate-to-walnut gradient (compact PNG compression!)
  fillPath(
    [
      [0, 0],
      [1024, 0],
      [1024, 808],
      [0, 808],
    ],
    lin(0, 0, 0, 808, [
      [0, "#1C2430"],
      [0.36, "#283342"],
      [0.72, "#32373F"],
      [1, "#3A2D25"],
    ]),
  );

  // Subtle single warm center parlor backdrop glow behind the emerald chair (no frames!)
  fillEllipse(
    512,
    470,
    420,
    340,
    rad(512, 470, 20, 420, [
      [0, "#6E5840", 0.28],
      [0.6, "#4A433B", 0.12],
      [1, "#2A3340", 0],
    ]),
  );

  // Soft low-contrast wainscoting (0px ink)
  fillPath(
    [
      [0, 622],
      [1024, 622],
      [1024, 808],
      [0, 808],
    ],
    lin(0, 622, 0, 808, [
      [0, "#2B2421"],
      [0.14, "#241E1C"],
      [1, "#1D1715"],
    ]),
  );
  fillPath(
    [
      [0, 616],
      [1024, 616],
      [1024, 628],
      [0, 628],
    ],
    lin(0, 616, 0, 628, [
      [0, "#463932"],
      [0.5, "#322823"],
      [1, "#1B1512"],
    ]),
  );
  for (let i = 0; i < 6; i++) {
    const px = 22 + i * 168;
    fillPath(roundRectPts(px, 646, 140, 128, 4), solid("#1E1816"), 0.55);
    fillPath(roundRectPts(px + 6, 652, 128, 116, 3), solid("#2A221F"), 0.65);
  }
  fillPath(
    [
      [0, 788],
      [1024, 788],
      [1024, 808],
      [0, 808],
    ],
    lin(0, 788, 0, 808, [
      [0, "#3A2C24"],
      [1, "#1C1410"],
    ]),
  );

  // Warm dark walnut hardwood floor
  fillPath(
    [
      [0, 808],
      [1024, 808],
      [1024, 1024],
      [0, 1024],
    ],
    lin(0, 808, 0, 1024, [
      [0, "#312018"],
      [0.45, "#281A13"],
      [1, "#1B110C"],
    ]),
  );
  const plankYs = [832, 862, 898, 940, 990];
  for (const py of plankYs) {
    fillPath(
      [
        [0, py],
        [1024, py],
        [1024, py + 2],
        [0, py + 2],
      ],
      solid("#160D09"),
      0.42,
    );
  }
  const plankSplits: readonly [number, number, number][] = [
    [160, 808, 832],
    [480, 808, 832],
    [800, 808, 832],
    [320, 832, 862],
    [680, 832, 862],
    [120, 862, 898],
    [540, 862, 898],
    [890, 862, 898],
    [250, 940, 990],
    [760, 940, 990],
  ];
  for (const [x, y0, y1] of plankSplits) {
    const lean = (x - 512) * 0.06;
    fillPath(
      [
        [x, y0],
        [x + 2, y0],
        [x + 2 + lean, y1],
        [x + lean, y1],
      ],
      solid("#160D09"),
      0.32,
    );
  }

  // Braided oval hearth rug (0px ink)
  fillEllipse(512, 902, 448, 110, solid("#140B08"), 0.45);
  const rugRings: readonly [number, number, string][] = [
    [436, 102, "#7C3B2E"],
    [404, 93, "#9C4E3A"],
    [368, 83, "#D6BD96"],
    [336, 74, "#476962"],
    [296, 64, "#8E4333"],
    [256, 54, "#DEC8A4"],
    [210, 44, "#A75A44"],
  ];
  for (const [rx, ry, col] of rugRings) {
    fillEllipse(512, 896, rx, ry, solid(col));
  }
  for (let i = 0; i < 6; i++) {
    strokeEllipse(512, 896, 386 - i * 38, 88 - i * 9, 2.0, "#3C2117", 0.14);
  }
  // Subtle warm candlelight bounce pool onto left-front of rug
  fillEllipse(
    336,
    892,
    210,
    54,
    rad(336, 892, 10, 210, [
      [0, "#E09B4A", 0.16],
      [1, "#E09B4A", 0],
    ]),
  );
}

// ============================================================================
// LAYER 2: Overhead Festive Triangular Pennant Bunting (Wordless!)
// ============================================================================
function drawBunting(): void {
  const stringPts = p2().m(-12, 46).q(512, 128, 1036, 46, 48).get();
  strokePath(
    stringPts.map(([x, y]): Pt => [x, y + 6]),
    2.8,
    "#141820",
    0.30,
    false,
  );
  const colors = ["#E16754", "#F2C75A", "#499B96", "#F4E8CE"];
  const count = 13;
  for (let i = 0; i < count; i++) {
    const t0 = 0.03 + (i / count) * 0.94;
    const t1 = t0 + 0.058;
    const tm = (t0 + t1) * 0.5;
    const qpt = (t: number): Pt => {
      const mt = 1 - t;
      return [
        mt * mt * -12 + 2 * mt * t * 512 + t * t * 1036,
        mt * mt * 46 + 2 * mt * t * 128 + t * t * 46,
      ];
    };
    const pA = qpt(t0);
    const pB = qpt(t1);
    const pM = qpt(tm);
    const tip: Pt = [
      pM[0] + (512 - pM[0]) * 0.03,
      pM[1] + 54 + Math.sin(i * 1.1) * 3,
    ];
    fillPath([pA, pB, tip], solid(colors[i % colors.length]));
    fillPath([pM, pB, tip], solid("#2A1A14"), 0.13);
    fillPath([pA, pM, tip], solid("#FFF8E6"), 0.12);
    strokePath([pA, pB, tip], 1.25, INK, 0.72, true);
  }
  strokePath(stringPts, 2.6, "#E7D5AE", 0.95, false);
  strokePath(stringPts, 1.0, INK, 0.75, false);
}

// ============================================================================
// LAYER 3: Balanced Glossy Helium Balloons (4 Left -> Dad, 3 Right -> Mom!)
// ============================================================================
type BalloonSpec = {
  readonly x: number;
  readonly y: number;
  readonly rx: number;
  readonly ry: number;
  readonly tilt: number;
  readonly cHi: string;
  readonly cMid: string;
  readonly cLo: string;
  readonly curl: number;
};

function drawBalloonCluster(
  balloons: readonly BalloonSpec[],
  handX: number,
  handY: number,
  warmSide: 1 | -1,
): void {
  for (const b of balloons) {
    const [kx, ky] = xformPts([[0, b.ry + 6]], b.x, b.y, b.tilt)[0];
    const ribPts = p2()
      .m(kx, ky)
      .c(
        kx + b.curl,
        (ky + handY) * 0.40,
        handX - b.curl * 0.45,
        (ky + handY) * 0.72,
        handX,
        handY,
        24,
      )
      .get();
    strokePath(ribPts, 1.6, "#E8D8B8", 0.92, false);
    strokePath(ribPts, 0.85, INK, 0.55, false);
  }

  for (const b of balloons) {
    const knotPts = xformPts(
      [
        [-5, b.ry - 2],
        [5, b.ry - 2],
        [7, b.ry + 7],
        [-7, b.ry + 7],
      ],
      b.x,
      b.y,
      b.tilt,
    );
    paintShape(knotPts, solid(b.cLo), 2.3, INK);

    const bodyPts = ellipsePts(b.x, b.y, b.rx, b.ry, b.tilt, 48);
    paintShape(
      bodyPts,
      rad(b.x - b.rx * 0.30, b.y - b.ry * 0.34, 4, b.ry * 1.48, [
        [0, b.cHi],
        [0.42, b.cMid],
        [1, b.cLo],
      ]),
      3.4,
      INK,
    );

    withClip(bodyPts, () => {
      fillEllipse(
        b.x + b.rx * 0.38 * warmSide,
        b.y + b.ry * 0.44,
        b.rx * 0.48,
        b.ry * 0.38,
        rad(b.x + b.rx * 0.38 * warmSide, b.y + b.ry * 0.44, 2, b.rx * 0.48, [
          [0, "#FFCC70", 0.28],
          [1, "#FFCC70", 0],
        ]),
      );
    });

    const specPts = xformPts(
      ellipsePts(-b.rx * 0.34, -b.ry * 0.34, b.rx * 0.20, b.ry * 0.32, 0.45, 24),
      b.x,
      b.y,
      b.tilt,
    );
    fillPath(specPts, solid("#FFFFFF"), 0.56);
    const specDot = xformPts([[-b.rx * 0.44, -b.ry * 0.04]], b.x, b.y, b.tilt)[0];
    fillCircle(specDot[0], specDot[1], b.rx * 0.075, solid("#FFFFFF"), 0.44);
  }
}

// ============================================================================
// LAYER 4: Back Family Pair — Grounded Legs, Full Unobstructed Faces & Gestures!
// ============================================================================
function drawDad(): void {
  const hx = 308;
  const hy = 386;

  // Grounded legs behind Grandma & chair leg (zero floating torso!)
  fillEllipse(292, 876, 62, 16, solid("#140B08"), 0.42);
  paintShape(roundRectPts(248, 680, 48, 198, 12), solid("#253042"), 3.4, INK);
  paintShape(roundRectPts(300, 680, 48, 198, 12), solid("#1F2938"), 3.4, INK);
  paintShape(ellipsePts(270, 878, 28, 13, -0.1), solid("#3B2820"), 2.8, INK);
  paintShape(ellipsePts(326, 878, 28, 13, 0.1), solid("#35241C"), 2.8, INK);

  // Left arm reaching clearly UP-LEFT to hold the 4-balloon cluster ABOVE Grandma's hat!
  const leftArmPts = p2().m(246, 502).q(200, 496, 174, 444, 16).get();
  drawSeamlessArm(
    leftArmPts,
    33,
    27,
    "#2B4364",
    "#18273C",
    3.4,
    [[180, 456], [174, 444]],
    "#EFE3CB",
    0,
  );
  // Ribbon-holding fist — cleanly visible above Grandma's teal party hat!
  drawHand(172, 434, 16, 15, -0.22, "#F2C39E", "#D59571", 2.8);
  for (let i = 0; i < 3; i++) {
    strokePath([[162 + i * 7, 426], [163 + i * 7, 440]], 1.5, INK, 0.8);
  }

  // Torso (Navy knit sweater)
  const torso = p2()
    .m(228, 698)
    .l(224, 522)
    .q(230, 456, 282, 448, 12)
    .l(342, 448)
    .q(388, 460, 392, 528, 12)
    .l(386, 698)
    .get();
  paintShape(
    torso,
    lin(224, 448, 392, 698, [
      [0, "#243752"],
      [0.52, "#2F486B"],
      [1, "#1C2B42"],
    ]),
    3.8,
    INK,
  );
  withClip(torso, () => {
    for (let x = 238; x <= 382; x += 18) {
      strokePath([[x, 454], [x - 4, 690]], 1.2, "#192538", 0.22);
    }
    const collar = p2()
      .m(278, 446)
      .q(310, 482, 344, 446, 12)
      .l(336, 438)
      .q(310, 468, 286, 438, 12)
      .get();
    paintShape(collar, solid("#EFE3CB"), 2.2, INK);
    // Seamless shoulder blend patch on left arm root
    fillCircle(246, 502, 18, solid("#2B4364"));
  });

  // Neck
  paintShape(roundRectPts(290, 426, 40, 32, 12), solid("#E2AB86"), 2.8, INK);

  // Back ear
  paintShape(ellipsePts(hx - 43, hy + 6, 11, 15, -0.1), solid("#E4AC86"), 2.8, INK);
  // Head oval (100% ABOVE candle flames y >= 506!)
  const headPts = ellipsePts(hx, hy, 44, 49, -0.04, 44);
  paintShape(
    headPts,
    rad(hx + 16, hy + 14, 6, 62, [
      [0, "#FAD0AE"],
      [0.62, "#EDB892"],
      [1, "#CF8D6A"],
    ]),
    3.8,
    INK,
  );
  fillEllipse(
    hx + 22,
    hy + 14,
    12,
    8,
    rad(hx + 22, hy + 14, 1, 12, [
      [0, "#DF7C6A", 0.54],
      [1, "#DF7C6A", 0],
    ]),
  );

  // Neatly combed warm brown hair
  const hairPts = p2()
    .m(hx - 43, hy + 4)
    .q(hx - 50, hy - 34, hx - 16, hy - 48, 12)
    .q(hx + 16, hy - 54, hx + 42, hy - 28, 12)
    .q(hx + 46, hy - 12, hx + 40, hy - 6, 8)
    .q(hx + 26, hy - 28, hx + 2, hy - 28, 10)
    .q(hx - 24, hy - 28, hx - 36, hy - 6, 10)
    .get();
  paintShape(
    hairPts,
    lin(hx - 35, hy - 52, hx + 40, hy - 10, [
      [0, "#5C3D2D"],
      [1, "#3A241A"],
    ]),
    3.2,
    INK,
  );

  // Striped festive party cone hat
  drawPartyHat(
    hx - 6,
    hy - 40,
    56,
    78,
    -0.16,
    lin(hx - 32, hy - 100, hx + 22, hy - 40, [
      [0, "#F6E9CE"],
      [1, "#D8C29B"],
    ]),
    "#E36452",
    "#F3C348",
    "stripes",
    ["#E36452", "#4B9C97"],
    2.9,
  );

  // Wide comic-urgency eyes looking RIGHT-DOWN at Grandpa!
  const drawDadEye = (ex: number, ey: number): void => {
    paintShape(ellipsePts(ex, ey, 11.5, 13.5, 0, 28), solid("#FFFBF4"), 2.1, INK);
    fillCircle(ex + 4.5, ey + 1.5, 5.2, solid("#2B1E18"));
    fillCircle(ex + 6, ey - 1.0, 2.0, solid("#FFFFFF"));
  };
  drawDadEye(hx - 10, hy - 5);
  drawDadEye(hx + 18, hy - 5);
  // High raised anxious-comic brows
  strokePath(p2().m(hx - 22, hy - 20).q(hx - 10, hy - 30, hx + 1, hy - 21, 8).get(), 3.0, "#462C20");
  strokePath(p2().m(hx + 7, hy - 21).q(hx + 19, hy - 30, hx + 31, hy - 20, 8).get(), 3.0, "#462C20");
  // Cute nose
  strokePath(p2().m(hx + 6, hy + 2).q(hx + 14, hy + 10, hx + 6, hy + 14, 8).get(), 2.0, INK);
  // Pursed rounded "O" shushing mouth — 100% UNOBSTRUCTED!
  paintShape(ellipsePts(hx + 11, hy + 26, 7.8, 8.8, 0, 20), solid("#8B3D3A"), 2.2, INK);
  fillEllipse(hx + 11, hy + 28, 3.6, 3.2, solid("#C96F66"));

  // RIGHT ARM & HERO "SHHH!" INDEX FINGER — seamless shoulder, crystal-clear silhouette!
  const rightArmPts = p2().m(366, 502).q(382, 478, 336, 444, 16).get();
  drawSeamlessArm(
    rightArmPts,
    31,
    25,
    "#324E73",
    "#1A2940",
    3.4,
    [[347, 452], [336, 444]],
    "#EFE3CB",
    0,
  );
  // Seamless fabric patch on Dad's right shoulder
  fillCircle(366, 502, 16.5, solid("#324E73"));

  // Sculpted hand base right under Dad's chin (clear gap above candle flames!)
  const shhX = hx + 12;
  const shhY = hy + 49;
  for (let i = 0; i < 3; i++) {
    const fx = shhX + 7 + i * 6.4;
    const fy = shhY - 7 + i * 2.6;
    paintShape(ellipsePts(fx, fy, 4.8, 7.6, 0.14, 16), solid("#E9B28B"), 2.1, INK);
  }
  drawHand(shhX + 8, shhY + 4, 15, 13.5, -0.1, "#F6C8A4", "#D99A74", 2.6);
  // Crisp vertical "SHHH!" index finger pressed directly onto Dad's pursed lips!
  paintShape(
    roundRectPts(shhX - 5.2, shhY - 36, 10.6, 34, 5.2),
    lin(shhX - 5, shhY - 36, shhX + 6, shhY, [
      [0, "#FFD7B6"],
      [0.6, "#F3BE96"],
      [1, "#D89872"],
    ]),
    2.5,
    INK,
  );
  fillEllipse(shhX + 0.1, shhY - 30.5, 3.0, 3.8, solid("#FFE8D6"), 0.85);
  strokePath([[shhX + 4.8, shhY - 30], [shhX + 4.8, shhY - 9]], 1.3, "#FFE8C4", 0.55);
}

// Mom (back-right): FULL unobstructed face, grounded legs, ZERO detached arms!
// Right hand holds 3 upper-right glossy balloons; left hand gives a tender palm-down "easy/hush!" gesture!
function drawMom(): void {
  const hx = 736;
  const hy = 404;

  // Grounded legs behind Grandchild & right chair leg (zero floating torso!)
  fillEllipse(738, 878, 62, 16, solid("#140B08"), 0.42);
  paintShape(roundRectPts(690, 680, 50, 198, 12), solid("#3D2B36"), 3.4, INK);
  paintShape(roundRectPts(742, 680, 50, 198, 12), solid("#32222C"), 3.4, INK);
  paintShape(ellipsePts(714, 880, 28, 13, -0.1), solid("#2E211D"), 2.8, INK);
  paintShape(ellipsePts(768, 880, 28, 13, 0.1), solid("#2A1E1A"), 2.8, INK);

  // Back sweeping chestnut hair behind shoulder
  paintShape(
    p2()
      .m(hx - 40, hy + 20)
      .q(hx - 44, hy + 84, hx - 12, hy + 94, 10)
      .l(hx + 46, hy + 92)
      .q(hx + 58, hy + 36, hx + 40, hy - 12, 12)
      .get(),
    solid("#4E2E22"),
    3.2,
    INK,
  );

  // Right arm extending cleanly UP-RIGHT to grip the 3 upper-right balloons clear of Grandchild's hat!
  const rightArmPts = p2().m(776, 514).q(824, 508, 844, 458, 16).get();
  drawSeamlessArm(
    rightArmPts,
    30,
    24,
    "#B64E36",
    "#7D2E1E",
    3.3,
    [[838, 470], [844, 458]],
    "#F3E7CE",
    0,
  );
  drawHand(846, 448, 15.5, 14.5, 0.22, "#F5C8A4", "#D69772", 2.7);
  for (let i = 0; i < 3; i++) {
    strokePath([[838 + i * 6.5, 440], [839 + i * 6.5, 454]], 1.4, INK, 0.8);
  }

  // Torso (warm terracotta cardigan leaning gently inward)
  const torso = p2()
    .m(666, 706)
    .l(672, 532)
    .q(680, 464, 728, 460, 12)
    .l(772, 466)
    .q(808, 480, 804, 542, 12)
    .l(796, 706)
    .get();
  paintShape(
    torso,
    lin(666, 460, 808, 706, [
      [0, "#CC6046"],
      [0.55, "#B94F37"],
      [1, "#843222"],
    ]),
    3.8,
    INK,
  );
  withClip(torso, () => {
    const blouse = p2().m(698, 462).l(734, 534).l(762, 466).get();
    paintShape(blouse, solid("#F3E7CE"), 2.2, INK);
    for (let x = 678; x <= 794; x += 18) {
      strokePath([[x, 480], [x + 3, 696]], 1.2, "#7C2D1D", 0.22);
    }
    // Seamless right shoulder blend patch
    fillCircle(776, 514, 16, solid("#B64E36"));
  });

  // Neck
  paintShape(roundRectPts(714, 438, 38, 32, 12), solid("#E6AE89"), 2.8, INK);

  // Ear
  paintShape(ellipsePts(hx + 42, hy + 6, 10, 14, 0.12), solid("#E7AF8A"), 2.6, INK);
  // Head oval — 100% unobstructed clear of right wingback!
  const headPts = ellipsePts(hx, hy, 42, 47, -0.10, 44);
  paintShape(
    headPts,
    rad(hx - 14, hy + 10, 6, 62, [
      [0, "#F8CAA6"],
      [0.65, "#EBB48E"],
      [1, "#CC8A66"],
    ]),
    3.8,
    INK,
  );
  fillEllipse(
    hx - 19,
    hy + 14,
    12,
    8,
    rad(hx - 19, hy + 14, 1, 12, [
      [0, "#E07B69", 0.54],
      [1, "#E07B69", 0],
    ]),
  );

  // Warm chestnut bob / swept bangs
  const hairPts = p2()
    .m(hx + 40, hy + 10)
    .q(hx + 48, hy - 34, hx + 8, hy - 48, 12)
    .q(hx - 28, hy - 54, hx - 44, hy - 14, 12)
    .q(hx - 46, hy + 2, hx - 38, hy + 2, 6)
    .q(hx - 24, hy - 26, hx + 2, hy - 28, 10)
    .q(hx + 28, hy - 26, hx + 36, hy + 12, 10)
    .get();
  paintShape(
    hairPts,
    lin(hx - 35, hy - 52, hx + 42, hy + 8, [
      [0, "#6E4230"],
      [1, "#45271C"],
    ]),
    3.2,
    INK,
  );

  // Butter-yellow party cone hat with coral polka dots
  drawPartyHat(
    hx + 10,
    hy - 36,
    54,
    76,
    0.19,
    lin(hx - 18, hy - 102, hx + 38, hy - 36, [
      [0, "#FCE080"],
      [1, "#DEAB33"],
    ]),
    "#479C96",
    "#479C96",
    "dots",
    ["#E35D4E", "#479C96", "#F7EBD2"],
    2.9,
  );

  // Wide joyful beaming eyes looking left-down right at Grandpa & the lap cat!
  const drawMomEye = (ex: number, ey: number): void => {
    paintShape(ellipsePts(ex, ey, 10.5, 12, -0.08, 26), solid("#FFFBF4"), 2.0, INK);
    fillCircle(ex - 4.0, ey + 1.8, 4.8, solid("#2B1D17"));
    fillCircle(ex - 5.5, ey - 1.0, 1.9, solid("#FFFFFF"));
  };
  drawMomEye(hx - 18, hy - 3);
  drawMomEye(hx + 10, hy - 6);
  strokePath(p2().m(hx - 30, hy - 19).q(hx - 18, hy - 27, hx - 7, hy - 20, 8).get(), 2.6, "#4C2E21");
  strokePath(p2().m(hx - 1, hy - 22).q(hx + 11, hy - 30, hx + 22, hy - 22, 8).get(), 2.6, "#4C2E21");
  strokePath(p2().m(hx - 6, hy + 4).q(hx - 14, hy + 11, hx - 6, hy + 15, 8).get(), 1.9, INK);
  // Tender hushed delighted smile
  paintShape(
    p2()
      .m(hx - 17, hy + 25)
      .q(hx - 4, hy + 34, hx + 8, hy + 24, 10)
      .q(hx - 4, hy + 27, hx - 17, hy + 25, 10)
      .get(),
    solid("#A84546"),
    2.0,
    INK,
  );

  // Left arm (seamless from Mom's own shoulder!) raised gently right beside her collar in a clear "easy/hush!" gesture!
  const leftArmPts = p2().m(696, 516).q(682, 488, 704, 454, 16).get();
  drawSeamlessArm(
    leftArmPts,
    29,
    23,
    "#CC6046",
    "#863322",
    3.3,
    [[698, 466], [704, 454]],
    "#F3E7CE",
    0,
  );
  fillCircle(696, 516, 16, solid("#CC6046"));

  // Tender open palm-down hush hand fully visible (zero wingback clipping!)
  const mx = 708;
  const my = 446;
  const fAngs = [Math.PI * 0.96, Math.PI * 1.12, Math.PI * 1.28, Math.PI * 1.44];
  const fLens = [14, 16, 15, 12];
  for (let i = 0; i < fAngs.length; i++) {
    const ex = mx + Math.cos(fAngs[i]) * fLens[i];
    const ey = my + Math.sin(fAngs[i]) * fLens[i];
    strokeTapered([[mx, my], [ex, ey]], 7.6, 5.2, INK, 1);
    strokeTapered([[mx, my], [ex, ey]], 4.4, 2.6, "#F6C8A4", 1);
  }
  drawHand(mx, my, 12, 10, -0.25, "#FAD0AE", "#D99A74", 2.4);
}

// ============================================================================
// LAYER 5: Deep-Emerald Tufted Wingback Armchair (Deepened Headrest Cushion!)
// ============================================================================
function drawWingbackChair(): void {
  fillEllipse(512, 892, 166, 30, solid("#140B08"), 0.52);

  const legCols = lin(0, 818, 0, 892, [
    [0, "#593524"],
    [0.5, "#46281B"],
    [1, "#2A160E"],
  ]);
  const legs: readonly Pt[][] = [
    [[378, 816], [404, 816], [392, 888], [374, 888]],
    [[620, 816], [646, 816], [650, 888], [632, 888]],
    [[416, 814], [434, 814], [428, 868], [414, 868]],
    [[590, 814], [608, 814], [610, 868], [596, 868]],
  ];
  for (const lg of legs) {
    paintShape(lg, legCols, 3.2, INK);
  }

  const backOuter = p2()
    .m(348, 608)
    .q(338, 430, 376, 352, 18)
    .q(428, 316, 512, 314, 16)
    .q(596, 316, 648, 352, 16)
    .q(686, 430, 676, 608, 18)
    .l(660, 818)
    .l(364, 818)
    .get();
  paintShape(
    backOuter,
    lin(338, 314, 686, 818, [
      [0, "#2B705A"],
      [0.35, "#1E5B49"],
      [0.75, "#144235"],
      [1, "#0E2D24"],
    ]),
    4.2,
    INK,
  );

  const innerBack = p2()
    .m(388, 616)
    .q(382, 434, 412, 366, 16)
    .q(456, 338, 512, 336, 14)
    .q(568, 338, 612, 366, 14)
    .q(642, 434, 636, 616, 16)
    .get();
  paintShape(
    innerBack,
    rad(468, 446, 30, 260, [
      [0, "#276C57"],
      [0.55, "#1B5242"],
      [1, "#10342A"],
    ]),
    2.6,
    "#0D2B22",
  );
  withClip(innerBack, () => {
    const pitchX = 56;
    const pitchY = 58;
    const ox = 512;
    const oy = 420;
    for (let k = -5; k <= 5; k++) {
      strokePath([[ox + k * pitchX - 180, oy - 180], [ox + k * pitchX + 180, oy + 180]], 2.1, "#0B261E", 0.55);
      strokePath([[ox + k * pitchX + 180, oy - 180], [ox + k * pitchX - 180, oy + 180]], 2.1, "#0B261E", 0.55);
      strokePath([[ox + k * pitchX - 178, oy - 180], [ox + k * pitchX + 182, oy + 180]], 1.2, "#3C856D", 0.25);
    }
    for (let row = -1; row <= 3; row++) {
      const y = oy + row * pitchY;
      const shift = Math.abs(row) % 2 === 1 ? pitchX * 0.5 : 0;
      for (let col = -3; col <= 3; col++) {
        const x = ox + col * pitchX + shift;
        fillCircle(x, y, 5.2, solid("#09211A"), 0.85);
        fillCircle(x - 1.2, y - 1.2, 2.2, solid("#38826B"), 0.55);
      }
    }
  });

  const leftWing = p2()
    .m(342, 608)
    .q(332, 468, 366, 362, 16)
    .q(384, 342, 408, 364, 10)
    .q(396, 462, 398, 608, 16)
    .get();
  paintShape(
    leftWing,
    lin(332, 355, 408, 608, [
      [0, "#38816A"],
      [0.45, "#1F5D4A"],
      [1, "#12382D"],
    ]),
    3.6,
    INK,
  );
  // Warm golden candlelight rim highlight along left wing
  strokePath(p2().m(346, 560).q(340, 460, 368, 368, 14).get(), 2.8, "#F4BF62", 0.56);

  const rightWing = p2()
    .m(682, 608)
    .q(692, 468, 658, 362, 16)
    .q(640, 342, 616, 364, 10)
    .q(628, 462, 626, 608, 16)
    .get();
  paintShape(
    rightWing,
    lin(616, 355, 692, 608, [
      [0, "#23624F"],
      [0.55, "#164839"],
      [1, "#0E2E25"],
    ]),
    3.6,
    INK,
  );

  // Deepened muted slate-sage velvet throw cushion so Grandpa's silver hair tufts & cardigan POP crisply!
  const cushion = roundRectPts(434, 412, 156, 128, 36);
  paintShape(
    cushion,
    rad(486, 456, 12, 118, [
      [0, "#5B746C"],
      [0.62, "#435952"],
      [1, "#2A3B36"],
    ]),
    3.0,
    INK,
  );

  const apron = roundRectPts(354, 708, 316, 112, 16);
  paintShape(
    apron,
    lin(354, 708, 354, 820, [
      [0, "#1E5847"],
      [0.45, "#164537"],
      [1, "#0E2C23"],
    ]),
    3.8,
    INK,
  );
  const seatCushion = roundRectPts(378, 648, 268, 86, 28);
  paintShape(
    seatCushion,
    rad(472, 668, 20, 175, [
      [0, "#2E755E"],
      [0.55, "#1E5847"],
      [1, "#12382D"],
    ]),
    3.4,
    INK,
  );

  const leftArm = p2()
    .m(334, 622)
    .q(324, 578, 376, 574, 12)
    .q(424, 578, 424, 636, 12)
    .l(418, 728)
    .l(350, 728)
    .get();
  paintShape(
    leftArm,
    rad(364, 598, 12, 110, [
      [0, "#3D8971"],
      [0.5, "#1F5B49"],
      [1, "#11362B"],
    ]),
    3.8,
    INK,
  );
  strokePath(p2().m(336, 616).q(332, 586, 368, 578, 10).get(), 2.6, "#F7C568", 0.50);
  strokeEllipse(374, 616, 26, 24, 2.2, "#0E2D24", 0.72);
  for (let i = 0; i < 6; i++) {
    fillCircle(358 + i * 7.5, 650 + Math.sin(i * 0.6) * 4, 2.4, solid("#D7A94E"), 0.85);
  }

  const rightArm = p2()
    .m(690, 622)
    .q(700, 578, 648, 574, 12)
    .q(600, 578, 600, 636, 12)
    .l(606, 728)
    .l(674, 728)
    .get();
  paintShape(
    rightArm,
    rad(640, 600, 12, 110, [
      [0, "#2C6E59"],
      [0.5, "#184A3B"],
      [1, "#0E2E25"],
    ]),
    3.8,
    INK,
  );
  strokeEllipse(650, 616, 26, 24, 2.2, "#0C261E", 0.72);
  for (let i = 0; i < 6; i++) {
    fillCircle(628 + i * 7.5, 652 + Math.sin(i * 0.6) * 4, 2.4, solid("#C4963F"), 0.85);
  }
}

// ============================================================================
// C03 SHOWSTOPPER: Plump Ginger-Orange Tabby Cat Asleep on Grandpa's Lap!
// Wearing a Matching Miniature Crooked Striped Party Cone Hat & Snoring!
// ============================================================================
function drawLapCat(): void {
  const cx = 524;
  const cy = 762;

  // Soft warm contact shadow on Grandpa's tartan lap blanket
  fillEllipse(cx - 4, cy + 32, 74, 18, solid("#2B110C"), 0.42);

  // Fluffy curled ginger tail hugging the lower-right side
  const tail = p2()
    .m(cx + 46, cy + 12)
    .q(cx + 80, cy + 28, cx + 62, cy + 39, 12)
    .q(cx + 42, cy + 44, cx + 22, cy + 35, 10)
    .get();
  strokeTapered(tail, 20, 14, INK, 1);
  strokeTapered(tail, 14, 9.5, "#DD7834", 1);
  // Subtle tabby tail rings
  strokePath([[cx + 58, cy + 28], [cx + 68, cy + 33]], 3.2, "#9B4419", 0.85);
  strokePath([[cx + 40, cy + 35], [cx + 44, cy + 42]], 3.0, "#9B4419", 0.85);

  // Plump sleeping ginger-orange body oval
  const bodyPts = ellipsePts(cx + 4, cy + 6, 56, 36, -0.06, 48);
  paintShape(
    bodyPts,
    rad(cx - 10, cy - 10, 6, 68, [
      [0, "#F9A758"],
      [0.58, "#E37F38"],
      [1, "#AE4F1E"],
    ]),
    3.2,
    INK,
  );
  withClip(bodyPts, () => {
    // Soft cozy tabby stripes across rounded back
    const stripes: readonly Pt[][] = [
      [[cx - 16, cy - 30], [cx - 4, cy - 12], [cx - 8, cy + 6]],
      [[cx + 6, cy - 32], [cx + 16, cy - 10], [cx + 10, cy + 10]],
      [[cx + 28, cy - 28], [cx + 36, cy - 8], [cx + 30, cy + 10]],
    ];
    for (const sp of stripes) {
      strokePath(p2().m(sp[0][0], sp[0][1]).q(sp[1][0], sp[1][1], sp[2][0], sp[2][1], 10).get(), 6.8, "#9E451A", 0.72);
    }
    // Cozy cream belly patch peeking underneath
    fillEllipse(cx - 6, cy + 28, 38, 17, solid("#FBEAD2"), 0.92);
  });

  // Two cute cream tucked front paws resting contentedly belly-up!
  paintShape(ellipsePts(cx - 22, cy + 26, 12, 8.5, -0.25), solid("#FBEAD2"), 2.4, INK);
  paintShape(ellipsePts(cx + 6, cy + 30, 12, 8.5, 0.22), solid("#FBEAD2"), 2.4, INK);
  strokePath([[cx - 26, cy + 24], [cx - 24, cy + 31]], 1.2, INK, 0.65);
  strokePath([[cx - 20, cy + 23], [cx - 18, cy + 30]], 1.2, INK, 0.65);
  strokePath([[cx + 2, cy + 27], [cx + 4, cy + 34]], 1.2, INK, 0.65);
  strokePath([[cx + 8, cy + 27], [cx + 10, cy + 34]], 1.2, INK, 0.65);

  // Cute round sleeping cat head tilted affectionately (-10° mirroring Grandpa's tilt!)
  const hx = cx - 44;
  const hy = cy - 4;
  const hAng = -0.18;
  const cp = (lx: number, ly: number): Pt => xformPts([[lx, ly]], hx, hy, hAng)[0];
  const cPts = (pts: readonly Pt[]): Pt[] => xformPts(pts, hx, hy, hAng);

  // Triangular ginger ears with warm rosy inner ears
  const earL = cPts([[-26, -14], [-30, -40], [-8, -26]]);
  const earR = cPts([[8, -26], [30, -40], [26, -14]]);
  paintShape(earL, solid("#E8863F"), 2.8, INK);
  paintShape(earR, solid("#DE7B35"), 2.8, INK);
  fillPath(cPts([[-23, -18], [-26, -34], [-13, -24]]), solid("#F1A39E"));
  fillPath(cPts([[13, -24], [26, -34], [23, -18]]), solid("#EB9592"));

  // Round plump face
  const headPts = cPts(ellipsePts(0, 0, 32, 27, 0, 40));
  paintShape(
    headPts,
    rad(hx - 10, hy - 8, 4, 38, [
      [0, "#FBAD62"],
      [0.62, "#E5823B"],
      [1, "#B85623"],
    ]),
    3.0,
    INK,
  );
  withClip(headPts, () => {
    // Classic forehead M-tabby mark
    strokePath(cPts([[0, -25], [0, -14]]), 3.0, "#9E451A", 0.72);
    strokePath(cPts([[-10, -22], [-6, -13]]), 2.6, "#9E451A", 0.65);
    strokePath(cPts([[10, -22], [6, -13]]), 2.6, "#9E451A", 0.65);
    // Cream muzzle patch
    fillPath(cPts(ellipsePts(0, 9, 17, 11, 0)), solid("#FBEAD2"), 0.92);
  });

  // Rosy sleepy cat cheeks
  const rL = cp(-18, 6);
  const rR = cp(18, 6);
  fillEllipse(rL[0], rL[1], 7, 5, rad(rL[0], rL[1], 1, 7, [[0, "#E47C70", 0.50], [1, "#E47C70", 0]]));
  fillEllipse(rR[0], rR[1], 7, 5, rad(rR[0], rR[1], 1, 7, [[0, "#E47C70", 0.50], [1, "#E47C70", 0]]));

  // Blissful U-curved closed sleeping eyes mirroring Grandpa!
  strokePath(cPts(p2().m(-18, -2).q(-11, 5, -5, -2, 8).get()), 2.4, INK);
  strokePath(cPts(p2().m(5, -2).q(11, 5, 18, -2, 8).get()), 2.4, INK);

  // Tiny pink button nose
  paintShape(cPts([[-4, 4], [4, 4], [0, 8]]), solid("#E67A82"), 1.6, INK);
  // TINY OPEN-MOUTHED BLISSFUL SNORE (exact comic rhyme with Grandpa!)
  paintShape(cPts(ellipsePts(0, 14, 6.5, 5.8, 0, 18)), solid("#6E2A2E"), 1.9, INK);
  fillPath(cPts(ellipsePts(0, 16.5, 4.2, 2.5, 0, 14)), solid("#D46F75"), 0.9);

  // Delicate whiskers
  strokePath(cPts([[-18, 5], [-36, 2]]), 1.2, "#462A1F", 0.72);
  strokePath(cPts([[-18, 9], [-36, 12]]), 1.2, "#462A1F", 0.72);
  strokePath(cPts([[18, 5], [36, 2]]), 1.2, "#462A1F", 0.72);
  strokePath(cPts([[18, 9], [36, 12]]), 1.2, "#462A1F", 0.72);

  // MATCHING MINIATURE CROOKED PARTY CONE HAT (+22° tilt opposite Grandpa's cat head!)
  const catHatBase = cp(-2, -24);
  fillPath(cPts(ellipsePts(-2, -24, 12, 3.8, 0.2)), solid("#8A4420"), 0.42);
  drawPartyHat(
    catHatBase[0],
    catHatBase[1],
    26,
    34,
    -0.42,
    lin(catHatBase[0] - 12, catHatBase[1] - 32, catHatBase[0] + 12, catHatBase[1], [
      [0, "#62BDB8"],
      [0.65, "#3E9692"],
      [1, "#246663"],
    ]),
    "#F6CE58",
    "#F9D452",
    "stripes",
    ["#E85D66", "#F9D452"],
    1.8,
  );
}

// ============================================================================
// LAYER 6: Bullseye Hero — Grandpa Fast Asleep + Seamless Cardigan + Lap Cat!
// ============================================================================
function drawGrandpa(): void {
  const leftSlipper = ellipsePts(462, 878, 34, 19, -0.18, 28);
  const rightSlipper = ellipsePts(564, 878, 34, 19, 0.18, 28);
  paintShape(leftSlipper, lin(434, 862, 488, 896, [[0, "#834C36"], [1, "#4E2B1D"]]), 3.4, INK);
  paintShape(rightSlipper, lin(536, 862, 592, 896, [[0, "#75432F"], [1, "#442519"]]), 3.4, INK);
  paintShape(ellipsePts(468, 866, 20, 9, -0.12), solid("#E8DCC4"), 2.2, INK);
  paintShape(ellipsePts(558, 866, 20, 9, 0.12), solid("#E8DCC4"), 2.2, INK);

  paintShape(roundRectPts(434, 790, 56, 82, 16), solid("#353942"), 3.2, INK);
  paintShape(roundRectPts(534, 790, 56, 82, 16), solid("#2D3038"), 3.2, INK);

  // Cozy Oatmeal Cardigan Arms drawn cleanly first + seamless shoulder patches over torso!
  const lArm = p2().m(428, 564).q(402, 636, 488, 660, 18).get();
  const rArm = p2().m(596, 564).q(622, 636, 536, 660, 18).get();

  // Torso (oatmeal knit cardigan)
  const torso = p2()
    .m(408, 696)
    .q(396, 564, 444, 524, 14)
    .l(580, 524)
    .q(628, 564, 616, 696, 14)
    .get();
  paintShape(
    torso,
    rad(484, 598, 20, 165, [
      [0, "#E9DAC0"],
      [0.62, "#D2BE9E"],
      [1, "#A8906E"],
    ]),
    4.0,
    INK,
  );
  withClip(torso, () => {
    for (let x = 414; x <= 610; x += 14) {
      strokePath([[x, 530], [x + (x - 512) * 0.05, 692]], 1.3, "#9C8464", 0.28);
    }
    const vNeck = p2().m(482, 520).l(512, 592).l(542, 520).get();
    paintShape(vNeck, solid("#F4ECDC"), 2.4, INK);
    const collarL = p2().m(464, 520).q(474, 568, 512, 598, 12).l(492, 522).get();
    const collarR = p2().m(560, 520).q(550, 568, 512, 598, 12).l(532, 522).get();
    paintShape(collarL, solid("#DDD0B4"), 2.4, INK);
    paintShape(collarR, solid("#CBB998"), 2.4, INK);
    for (let i = 0; i < 3; i++) {
      fillCircle(512, 608 + i * 22, 5.2, solid("#5F3923"));
      fillCircle(510.5, 606.5 + i * 22, 1.8, solid("#A6724D"));
    }
  });

  // Warm Russet-and-Gold Tartan Plaid Lap Blanket
  const blanket = p2()
    .m(406, 692)
    .q(512, 668, 618, 692, 16)
    .q(636, 742, 626, 822, 14)
    .q(582, 834, 550, 822, 10)
    .q(512, 836, 474, 822, 10)
    .q(442, 834, 398, 822, 10)
    .q(388, 742, 406, 692, 14)
    .get();
  paintShape(blanket, solid("#9C3828"), 3.8, INK);
  withClip(blanket, () => {
    for (let x = 380; x <= 640; x += 38) {
      fillPath([[x, 660], [x + 18, 660], [x + 18, 850], [x, 850]], solid("#6A2218"), 0.55);
      fillPath([[x - 4, 660], [x - 1, 660], [x - 1, 850], [x - 4, 850]], solid("#E3B24C"), 0.85);
      fillPath([[x + 26, 660], [x + 28, 660], [x + 28, 850], [x + 26, 850]], solid("#F2E0BD"), 0.58);
    }
    for (let y = 674; y <= 840; y += 34) {
      fillPath([[380, y], [640, y], [640, y + 14], [380, y + 14]], solid("#6A2218"), 0.42);
      fillPath([[380, y - 3], [640, y - 3], [640, y], [380, y]], solid("#E3B24C"), 0.82);
      fillPath([[380, y + 21], [640, y + 21], [640, y + 23], [380, y + 23]], solid("#F2E0BD"), 0.55);
    }
    fillEllipse(458, 728, 44, 34, rad(458, 728, 6, 44, [[0, "#FFD894", 0.24], [1, "#FFD894", 0]]));
    fillEllipse(566, 730, 44, 34, rad(566, 730, 6, 44, [[0, "#1C0C08", 0.22], [1, "#1C0C08", 0]]));
    strokePath(p2().m(512, 686).q(508, 756, 514, 822, 12).get(), 4.5, "#3A140F", 0.22);
  });
  strokePath(blanket, 3.8, INK, 1, true);
  for (let x = 408; x <= 616; x += 12) {
    const fy = 824 + Math.sin(x * 0.14) * 4;
    strokePath([[x, fy], [x, fy + 13]], 2.1, "#E3B24C", 0.88);
    strokePath([[x, fy], [x, fy + 13]], 0.8, INK, 0.55);
  }

  // Seamless cardigan arms (ZERO hard black shoulder seams!)
  drawSeamlessArm(lArm, 41, 35, "#E0D0B0", "#B59D7C", 3.6, [[474, 656], [488, 660]], "#EFE3CB", 21);
  drawSeamlessArm(rArm, 41, 35, "#CFC0A0", "#A28B6B", 3.6, [[550, 656], [536, 660]], "#EFE3CB", 21);
  // Subtle curved elbow fold accents
  strokePath(p2().m(422, 616).q(428, 628, 420, 638, 6).get(), 1.6, "#8F7759", 0.55);
  strokePath(p2().m(602, 616).q(596, 628, 604, 638, 6).get(), 1.6, "#81694D", 0.55);

  // Soft rounded interlocked resting fingers (replaces stiff |||| hash marks!)
  drawHand(498, 660, 21, 15.5, 0.14, "#F5C6A2", "#D39470", 2.7);
  drawHand(526, 660, 21, 15.5, -0.14, "#F1BF9A", "#CC8D69", 2.7);
  for (let i = 0; i < 3; i++) {
    paintShape(ellipsePts(504 + i * 7.8, 658 + (i % 2) * 3, 5.2, 8.6, 0.18 - i * 0.18, 16), solid("#F3C39E"), 1.9, INK);
  }

  // C03 SHOWSTOPPER: Sleeping ginger tabby cat in matching miniature crooked hat!
  drawLapCat();

  // Grandpa's Neck & Iconic Sleeping Head
  paintShape(roundRectPts(488, 512, 48, 30, 12), solid("#DF9E7B"), 2.8, INK);

  const gx = 510;
  const gy = 468;
  const gAng = -0.10;
  const gp = (lx: number, ly: number): Pt => xformPts([[lx, ly]], gx, gy, gAng)[0];
  const gPts = (pts: readonly Pt[]): Pt[] => xformPts(pts, gx, gy, gAng);

  paintShape(gPts(ellipsePts(-58, 12, 13, 17, -0.15)), solid("#E7AA85"), 2.8, INK);
  paintShape(gPts(ellipsePts(58, 12, 13, 17, 0.15)), solid("#DD9F7B"), 2.8, INK);

  const lTuft = gPts(
    p2()
      .m(-42, -26)
      .q(-68, -34, -74, -12, 10)
      .q(-80, 8, -68, 22, 10)
      .q(-58, 28, -44, 18, 8)
      .get(),
  );
  paintShape(lTuft, rad(gx - 58, gy - 8, 4, 34, [[0, "#F8F6F2"], [0.65, "#DDE0E4"], [1, "#AEB4BC"]]), 3.0, INK);
  const rTuft = gPts(
    p2()
      .m(42, -26)
      .q(68, -34, 74, -12, 10)
      .q(80, 8, 68, 22, 10)
      .q(58, 28, 44, 18, 8)
      .get(),
  );
  paintShape(rTuft, rad(gx + 58, gy - 8, 4, 34, [[0, "#F2F0EC"], [0.65, "#D2D5DA"], [1, "#A1A7B0"]]), 3.0, INK);

  const headPts = gPts(ellipsePts(0, 0, 56, 65, 0, 52));
  paintShape(
    headPts,
    rad(gx - 22, gy + 4, 8, 78, [
      [0, "#FFD8B6"],
      [0.52, "#F0B892"],
      [1, "#CE8A67"],
    ]),
    4.0,
    INK,
  );
  fillPath(gPts(ellipsePts(-14, -44, 20, 11, -0.25)), solid("#FFF3DF"), 0.50);

  const cL = gp(-28, 18);
  const cR = gp(28, 18);
  fillEllipse(cL[0], cL[1], 16, 11, rad(cL[0], cL[1], 1, 16, [[0, "#E3816E", 0.58], [1, "#E3816E", 0]]));
  fillEllipse(cR[0], cR[1], 16, 11, rad(cR[0], cR[1], 1, 16, [[0, "#DE7A68", 0.46], [1, "#DE7A68", 0]]));

  strokePath(gPts(p2().m(-35, -10).q(-22, 1, -10, -10, 12).get()), 3.2, INK);
  strokePath(gPts(p2().m(10, -10).q(22, 1, 35, -10, 12).get()), 3.2, INK);
  strokePath(gPts([[-37, -11], [-43, -15]]), 1.4, INK, 0.55);
  strokePath(gPts([[37, -11], [43, -15]]), 1.4, INK, 0.55);

  const drawBrow = (side: number): void => {
    const bp = gPts(
      p2()
        .m(side * 8, -26)
        .q(side * 24, -38, side * 38, -22, 10)
        .q(side * 24, -29, side * 8, -20, 10)
        .get(),
    );
    paintShape(bp, solid("#ECEAE4"), 2.2, INK);
  };
  drawBrow(-1);
  drawBrow(1);

  // Gold wire-rim eyeglasses slipped halfway down his nose!
  strokePath(gPts([[-44, 6], [-56, 2]]), 2.4, "#80591C");
  strokePath(gPts([[-44, 5], [-56, 1]]), 1.3, "#F2C85B");
  strokePath(gPts([[44, 6], [56, 2]]), 2.4, "#80591C");
  strokePath(gPts([[44, 5], [56, 1]]), 1.3, "#F2C85B");
  fillPath(gPts(ellipsePts(-22, 15, 21, 16, -0.05)), solid("#FFF6E4"), 0.22);
  fillPath(gPts(ellipsePts(22, 15, 21, 16, 0.05)), solid("#FFF6E4"), 0.22);
  strokePath(gPts([[-32, 8], [-22, 19]]), 2.6, "#FFFDF5", 0.58);
  strokePath(gPts([[12, 8], [22, 19]]), 2.6, "#FFFDF5", 0.58);
  strokePath(gPts(ellipsePts(-22, 15, 21, 16, -0.05)), 4.0, "#6E4A16", 0.9, true);
  strokePath(gPts(ellipsePts(-22, 15, 21, 16, -0.05)), 2.2, "#F2C85B", 1, true);
  strokePath(gPts(ellipsePts(22, 15, 21, 16, 0.05)), 4.0, "#6E4A16", 0.9, true);
  strokePath(gPts(ellipsePts(22, 15, 21, 16, 0.05)), 2.2, "#F2C85B", 1, true);
  strokePath(gPts(p2().m(-4, 12).q(0, 6, 4, 12, 8).get()), 3.4, "#6E4A16");
  strokePath(gPts(p2().m(-4, 12).q(0, 6, 4, 12, 8).get()), 1.8, "#F2C85B");

  const np = gp(0, 8);
  paintShape(
    gPts(ellipsePts(0, 8, 13.5, 11.5, 0, 28)),
    rad(np[0] - 4, np[1] - 3, 2, 16, [
      [0, "#FFBC9E"],
      [0.6, "#E78C72"],
      [1, "#C76B58"],
    ]),
    2.6,
    INK,
  );
  fillPath(gPts(ellipsePts(-4, 4, 4.2, 2.8, -0.35)), solid("#FFE6DA"), 0.65);

  paintShape(gPts(ellipsePts(0, 38, 14, 13, 0, 24)), solid("#5C2528"), 2.4, INK);
  fillPath(gPts(ellipsePts(0, 44, 9.5, 5.5, 0, 18)), solid("#C96868"), 0.9);
  strokePath(gPts(p2().m(-16, 56).q(0, 62, 16, 56, 8).get()), 1.8, INK, 0.42);

  const mustache = gPts(
    p2()
      .m(0, 21)
      .q(-18, 17, -34, 30, 12)
      .q(-24, 39, -6, 33, 10)
      .q(0, 31, 6, 33, 8)
      .q(24, 39, 34, 30, 12)
      .q(18, 17, 0, 21, 12)
      .get(),
  );
  paintShape(mustache, lin(gx, gy + 18, gx, gy + 38, [[0, "#F6F4EF"], [0.65, "#DCDDE0"], [1, "#B2B8C0"]]), 2.8, INK);
  strokePath(gPts([[0, 21], [0, 31]]), 1.5, "#8E949E", 0.55);

  // Tiny crooked polka-dot party cone hat (+19° tilt matching the lap cat's playful vibe!)
  fillPath(gPts(ellipsePts(14, -55, 22, 6.5, 0.24)), solid("#7A4B33"), 0.42);
  const hatBase = gp(14, -54);
  drawPartyHat(
    hatBase[0],
    hatBase[1],
    52,
    66,
    0.34,
    lin(hatBase[0] - 24, hatBase[1] - 58, hatBase[0] + 24, hatBase[1], [
      [0, "#F4767B"],
      [0.65, "#E04E56"],
      [1, "#A82E3A"],
    ]),
    "#F6CE58",
    "#F9D452",
    "dots",
    ["#F9D452", "#69C5E8", "#FFF3D8"],
    2.7,
  );
}

// ============================================================================
// LAYER 7: Grandma (Gentle Tiptoe, Proper Far-Arm!) + Lowered Glowing Cake!
// ============================================================================
function drawGrandmaAndCake(): void {
  const cx = 330;
  const platterY = 702;

  fillEllipse(208, 916, 86, 22, solid("#140B08"), 0.48);

  // Cozy navy slippers — back slipper lifted slightly on tiptoe!
  paintShape(ellipsePts(176, 902, 24, 12, 0.42), solid("#2D374E"), 3.0, INK);
  paintShape(ellipsePts(234, 912, 28, 13, 0.14), solid("#384461"), 3.0, INK);

  // Far arm drawn cleanly BEHIND Grandma's sweater & cake supporting the far platter rim!
  const farArm = p2().m(234, 622).q(296, 650, 366, 696, 16).get();
  drawSeamlessArm(farArm, 28, 22, "#9F3B52", "#631F2F", 3.2, [[354, 688], [366, 696]], "#F4EAD6", 0);
  drawHand(374, 698, 14, 10, 0.15, "#EDB690", "#C98965", 2.4);

  // Plum-charcoal A-line skirt leaning forward slightly
  const skirt = p2()
    .m(144, 720)
    .l(262, 720)
    .q(286, 814, 278, 898, 14)
    .q(204, 914, 126, 894, 14)
    .q(122, 814, 144, 720, 14)
    .get();
  paintShape(
    skirt,
    lin(122, 720, 286, 914, [
      [0, "#4B3A54"],
      [0.55, "#3B2D42"],
      [1, "#251C2A"],
    ]),
    3.8,
    INK,
  );
  withClip(skirt, () => {
    strokePath(p2().m(178, 725).q(168, 822, 160, 898, 12).get(), 2.2, "#24192A", 0.35);
    strokePath(p2().m(232, 725).q(242, 822, 248, 902, 12).get(), 2.2, "#24192A", 0.35);
  });

  // Cozy Rose-Berry Knit Sweater
  const sweater = p2()
    .m(138, 728)
    .q(134, 616, 178, 594, 12)
    .l(234, 594)
    .q(278, 614, 270, 728, 12)
    .get();
  paintShape(
    sweater,
    rad(246, 636, 14, 130, [
      [0, "#D6657D"],
      [0.58, "#B44861"],
      [1, "#7B2B3E"],
    ]),
    3.8,
    INK,
  );
  withClip(sweater, () => {
    for (let x = 148; x <= 264; x += 16) {
      strokePath([[x, 600], [x - 4, 722]], 1.2, "#6E2335", 0.25);
    }
    const collar = p2().m(182, 592).q(214, 628, 246, 592, 12).l(238, 584).q(214, 612, 190, 584, 12).get();
    paintShape(collar, solid("#F4EAD6"), 2.4, INK);
  });

  // Silver hair bun
  paintShape(circlePts(164, 536, 23, 28), rad(158, 530, 3, 26, [[0, "#F2F0EC"], [0.7, "#CFD1D6"], [1, "#A0A6B0"]]), 3.2, INK);
  paintShape(roundRectPts(196, 574, 38, 28, 12), solid("#E7AE88"), 2.8, INK);

  const hx = 216;
  const hy = 538;
  const headPts = ellipsePts(hx, hy, 44, 49, 0.14, 46);
  paintShape(
    headPts,
    rad(hx + 22, hy + 16, 6, 64, [
      [0, "#FFE0BE"],
      [0.58, "#F2BE99"],
      [1, "#CF8F6D"],
    ]),
    3.8,
    INK,
  );
  fillEllipse(hx + 18, hy + 14, 13, 9, rad(hx + 18, hy + 14, 1, 13, [[0, "#E37B6D", 0.56], [1, "#E37B6D", 0]]));

  const hairPts = p2()
    .m(hx + 34, hy - 22)
    .q(hx + 24, hy - 54, hx - 16, hy - 48, 14)
    .q(hx - 48, hy - 40, hx - 48, hy + 8, 12)
    .q(hx - 46, hy + 30, hx - 20, hy + 28, 10)
    .q(hx - 14, hy - 8, hx - 2, hy - 26, 10)
    .q(hx + 16, hy - 28, hx + 34, hy - 22, 10)
    .get();
  paintShape(hairPts, rad(hx - 6, hy - 22, 8, 60, [[0, "#F8F6F2"], [0.65, "#D9DCDF"], [1, "#A8AEB8"]]), 3.4, INK);
  paintShape(ellipsePts(hx - 14, hy + 10, 9.5, 13, 0.1), solid("#ECAF8A"), 2.4, INK);

  drawPartyHat(
    hx - 6,
    hy - 40,
    54,
    74,
    -0.22,
    lin(hx - 32, hy - 102, hx + 20, hy - 40, [
      [0, "#62BDB8"],
      [1, "#2A7A76"],
    ]),
    "#F6CE58",
    "#E86958",
    "dots",
    ["#F6CE58", "#F7ECDC", "#E86958"],
    2.9,
  );

  // Loving curved happy eyes + hushed whisper smile
  strokePath(p2().m(hx + 2, hy - 2).q(hx + 11, hy - 12, hx + 20, hy - 2, 10).get(), 2.8, INK);
  strokePath(p2().m(hx + 25, hy - 2).q(hx + 32, hy - 11, hx + 39, hy - 1, 10).get(), 2.6, INK);
  strokePath(p2().m(hx + 1, hy - 17).q(hx + 11, hy - 24, hx + 21, hy - 17, 8).get(), 2.4, "#B5B9C0");
  strokePath(p2().m(hx + 24, hy - 17).q(hx + 32, hy - 23, hx + 39, hy - 16, 8).get(), 2.2, "#B5B9C0");
  strokePath(p2().m(hx + 24, hy + 2).q(hx + 33, hy + 10, hx + 24, hy + 15, 8).get(), 2.0, INK);
  strokePath(p2().m(hx + 12, hy + 24).q(hx + 24, hy + 32, hx + 32, hy + 22, 10).get(), 2.4, "#8E3E3F");

  // ---------------- LOWERED TWO-TIER BIRTHDAY CAKE (Clear of Dad!) ----------------
  fillEllipse(cx, platterY + 6, 84, 18, solid("#140D0B"), 0.42);
  paintShape(
    ellipsePts(cx, platterY, 84, 18, 0, 48),
    lin(cx - 84, platterY, cx + 84, platterY, [
      [0, "#DFC896"],
      [0.5, "#FFF6DE"],
      [1, "#C4A364"],
    ]),
    3.4,
    INK,
  );
  fillEllipse(cx, platterY - 2, 72, 13, solid("#FAF0D6"), 0.85);

  const t1 = p2()
    .m(cx - 64, 644)
    .l(cx - 64, 696)
    .q(cx, 710, cx + 64, 696, 16)
    .l(cx + 64, 644)
    .q(cx, 634, cx - 64, 644, 16)
    .get();
  paintShape(
    t1,
    lin(cx - 64, 644, cx + 64, 696, [
      [0, "#EBD2AA"],
      [0.45, "#FCF0D8"],
      [1, "#D8BA92"],
    ]),
    3.6,
    INK,
  );
  const drip1 = p2()
    .m(cx - 64, 644)
    .q(cx, 632, cx + 64, 644, 16)
    .l(cx + 64, 660)
    .q(cx + 50, 674, cx + 40, 656, 8)
    .q(cx + 26, 678, cx + 14, 658, 8)
    .q(cx, 684, cx - 14, 658, 8)
    .q(cx - 28, 676, cx - 42, 656, 8)
    .q(cx - 54, 672, cx - 64, 660, 8)
    .get();
  paintShape(drip1, lin(cx, 632, cx, 684, [[0, "#F18494"], [1, "#CA4A60"]]), 2.6, INK);
  for (let i = -5; i <= 5; i++) {
    const px = cx + i * 11.4;
    const py = 698 - Math.abs(i) * 0.8 + (1 - (i * i) / 36) * 4;
    paintShape(circlePts(px, py, 4.4, 16), solid("#FFF5DF"), 1.6, INK);
  }

  const t2 = p2()
    .m(cx - 46, 594)
    .l(cx - 46, 640)
    .q(cx, 652, cx + 46, 640, 16)
    .l(cx + 46, 594)
    .q(cx, 582, cx - 46, 594, 16)
    .get();
  paintShape(
    t2,
    lin(cx - 46, 594, cx + 46, 642, [
      [0, "#F2DCB8"],
      [0.45, "#FFF7E6"],
      [1, "#DEBF95"],
    ]),
    3.5,
    INK,
  );
  paintShape(ellipsePts(cx, 593, 46, 12, 0, 36), solid("#FFF8E8"), 2.8, INK);
  const drip2 = p2()
    .m(cx - 46, 593)
    .q(cx, 605, cx + 46, 593, 14)
    .l(cx + 46, 607)
    .q(cx + 34, 624, cx + 22, 607, 8)
    .q(cx + 8, 628, cx - 4, 609, 8)
    .q(cx - 18, 626, cx - 30, 608, 8)
    .q(cx - 40, 622, cx - 46, 606, 8)
    .get();
  paintShape(drip2, lin(cx, 592, cx, 628, [[0, "#F6A0AC"], [1, "#CE5166"]]), 2.4, INK);
  const sprinkles: readonly [number, number, string, number][] = [
    [-28, 593, "#4CB5AE", 0.3],
    [-12, 589, "#F4C446", -0.5],
    [8, 597, "#9C60AE", 0.6],
    [24, 591, "#E66352", -0.3],
    [-40, 678, "#4CB5AE", 0.4],
    [-18, 684, "#F4C446", -0.4],
    [6, 682, "#E66352", 0.3],
    [30, 686, "#9C60AE", -0.6],
    [48, 676, "#4CB5AE", 0.2],
  ];
  for (const [dx, sy, col, ang] of sprinkles) {
    fillEllipse(cx + dx, sy, 3.8, 1.7, solid(col), 0.95, ang);
  }

  // 5 Tall Pastel Birthday Candles + Bright Teardrop Flames (flame tips ~509..524, way below Dad!)
  const candles: readonly [number, number, string][] = [
    [cx - 32, 545, "#F18477"],
    [cx - 16, 538, "#6FBDE8"],
    [cx, 533, "#F6CE5A"],
    [cx + 16, 539, "#6ED0AA"],
    [cx + 32, 546, "#C589D4"],
  ];
  for (const [kx, topY, col] of candles) {
    paintShape(roundRectPts(kx - 4.2, topY, 8.4, 591 - topY, 2.5), solid(col), 2.1, INK);
    strokePath([[kx - 3, topY + 11], [kx + 3, topY + 5]], 1.8, "#FFF8EC", 0.72);
    strokePath([[kx - 3, topY + 26], [kx + 3, topY + 20]], 1.8, "#FFF8EC", 0.72);
    strokePath([[kx - 3, topY + 40], [kx + 3, topY + 34]], 1.8, "#FFF8EC", 0.72);
    strokePath([[kx, topY], [kx, topY - 6]], 1.6, INK);
    const flame = p2()
      .m(kx, topY - 24)
      .q(kx + 8.5, topY - 11, kx, topY - 5, 10)
      .q(kx - 8.5, topY - 11, kx, topY - 24, 10)
      .get();
    fillPath(flame, lin(kx, topY - 24, kx, topY - 5, [[0, "#FF9A28"], [0.55, "#FFD74F"], [1, "#FF9F2E"]]));
    fillEllipse(kx, topY - 11, 3.2, 5.5, solid("#FFFDF2"), 0.96);
  }

  // Near (right) arm cradling the underside of the platter with SEAMLESS shoulder blend!
  const nearArm = p2().m(172, 628).q(196, 694, 276, 704, 16).get();
  drawSeamlessArm(nearArm, 32, 24, "#C8556F", "#822D41", 3.4, [[262, 702], [276, 704]], "#F4EAD6", 0);
  fillCircle(172, 628, 17, solid("#C8556F"));
  drawHand(282, 704, 17, 11.5, -0.08, "#F6C8A4", "#D59672", 2.6);
  strokePath([[278, 698], [286, 709]], 1.3, INK, 0.55);
}

// ============================================================================
// LAYER 8: Grandchild (Dynamic Tiptoe Bounce, Seamless Vest Armholes, Soft Cupped Hands!)
// ============================================================================
function drawGrandchild(): void {
  const gx = 794;
  fillEllipse(gx, 926, 84, 21, solid("#140B08"), 0.48);

  // Cute coral-red sneakers with lively tiptoe bounce!
  paintShape(roundRectPts(gx - 56, 896, 44, 23, 11), lin(gx - 56, 896, gx - 12, 919, [[0, "#E46252"], [1, "#9E352B"]]), 3.2, INK);
  paintShape(ellipsePts(gx + 34, 902, 22, 12, -0.28), lin(gx + 12, 890, gx + 56, 914, [[0, "#E46252"], [1, "#9E352B"]]), 3.2, INK);
  fillPath(roundRectPts(gx - 56, 913, 44, 6, 3), solid("#F2E8D5"));

  // Slightly bent dynamic knees (less rigid column stance!)
  const legL = p2().m(gx - 42, 816).q(gx - 48, 858, gx - 42, 898, 10).l(gx - 10, 898).q(gx - 14, 858, gx - 8, 816, 10).get();
  const legR = p2().m(gx + 6, 816).q(gx + 10, 858, gx + 18, 896, 10).l(gx + 48, 896).q(gx + 44, 858, gx + 40, 816, 10).get();
  paintShape(legL, solid("#354E6E"), 3.4, INK);
  paintShape(legR, solid("#2D4360"), 3.4, INK);

  // Arms drawn first behind/into the yellow vest armholes for SEAMLESS integration!
  const hx = gx - 4;
  const hy = 626;
  const lArm = p2().m(gx - 40, 706).q(gx - 68, 728, hx - 16, hy + 24, 16).get();
  const rArm = p2().m(gx + 38, 706).q(gx + 66, 726, hx + 16, hy + 24, 16).get();

  // Torso — Sunny yellow knit vest over teal-cream striped shirt!
  const torso = p2()
    .m(gx - 54, 824)
    .q(gx - 62, 704, gx - 28, 682, 12)
    .l(gx + 28, 682)
    .q(gx + 62, 704, gx + 54, 824, 12)
    .get();
  paintShape(
    torso,
    rad(gx - 18, 738, 12, 110, [
      [0, "#F9D45C"],
      [0.65, "#E8B432"],
      [1, "#B8841E"],
    ]),
    3.8,
    INK,
  );
  withClip(torso, () => {
    const vShirt = p2().m(gx - 24, 680).l(gx, 728).l(gx + 24, 680).get();
    paintShape(vShirt, solid("#3B8E8A"), 2.4, INK);
    for (let y = 690; y <= 720; y += 10) {
      fillPath([[gx - 24, y], [gx + 24, y], [gx + 24, y + 4], [gx - 24, y + 4]], solid("#F4EAD2"));
    }
    strokePath([[gx - 34, 700], [gx - 34, 816]], 1.4, "#B5811C", 0.35);
    strokePath([[gx + 34, 700], [gx + 34, 816]], 1.4, "#B5811C", 0.35);
    fillPath([[gx - 60, 808], [gx + 60, 808], [gx + 60, 826], [gx - 60, 826]], solid("#C99422"));
    strokePath([[gx - 58, 808], [gx + 58, 808]], 2.2, INK);
  });

  // Neck & head
  paintShape(roundRectPts(gx - 16, 658, 32, 28, 10), solid("#E9AF8A"), 2.8, INK);
  paintShape(ellipsePts(hx - 48, hy + 8, 10, 13, -0.15), solid("#EBB28C"), 2.6, INK);
  paintShape(ellipsePts(hx + 48, hy + 8, 10, 13, 0.15), solid("#E5A983"), 2.6, INK);

  const headPts = ellipsePts(hx, hy, 48, 48, -0.08, 48);
  paintShape(
    headPts,
    rad(hx - 16, hy - 8, 6, 62, [
      [0, "#FDD5B4"],
      [0.65, "#F0B892"],
      [1, "#D08F6C"],
    ]),
    3.8,
    INK,
  );
  fillEllipse(hx - 24, hy + 14, 15, 10, rad(hx - 24, hy + 14, 1, 15, [[0, "#E77A6C", 0.62], [1, "#E77A6C", 0]]));
  fillEllipse(hx + 24, hy + 14, 15, 10, rad(hx + 24, hy + 14, 1, 15, [[0, "#E77A6C", 0.62], [1, "#E77A6C", 0]]));

  const hairPts = p2()
    .m(hx - 46, hy + 2)
    .q(hx - 54, hy - 34, hx - 22, hy - 48, 12)
    .q(hx + 2, hy - 62, hx + 28, hy - 46, 12)
    .q(hx + 54, hy - 32, hx + 46, hy + 4, 12)
    .q(hx + 34, hy - 22, hx + 8, hy - 28, 10)
    .q(hx - 12, hy - 14, hx - 22, hy - 26, 8)
    .q(hx - 36, hy - 22, hx - 46, hy + 2, 10)
    .get();
  paintShape(hairPts, lin(hx - 35, hy - 58, hx + 42, hy - 4, [[0, "#6E4632"], [1, "#43271A"]]), 3.3, INK);

  drawPartyHat(
    hx + 8,
    hy - 40,
    56,
    74,
    0.22,
    lin(hx - 20, hy - 102, hx + 36, hy - 40, [[0, "#F79EB8"], [1, "#CF567D"]]),
    "#F6CE58",
    "#F6CE58",
    "dots",
    ["#F6CE58", "#F9F1DF", "#59C0BA"],
    2.9,
  );

  // Joyful crescent laughing eyes (^ ^)
  strokePath(p2().m(hx - 30, hy - 2).q(hx - 19, hy - 15, hx - 8, hy - 2, 10).get(), 3.2, INK);
  strokePath(p2().m(hx + 8, hy - 4).q(hx + 19, hy - 17, hx + 30, hy - 4, 10).get(), 3.2, INK);
  strokePath(p2().m(hx - 30, hy - 19).q(hx - 19, hy - 26, hx - 9, hy - 20, 8).get(), 2.4, "#543425");
  strokePath(p2().m(hx + 9, hy - 21).q(hx + 19, hy - 28, hx + 30, hy - 21, 8).get(), 2.4, "#543425");
  strokePath(p2().m(hx - 3, hy + 4).q(hx + 4, hy + 9, hx - 2, hy + 13, 6).get(), 1.8, INK);

  // Draw arms emerging cleanly from yellow vest armholes (no black horizontal shoulder cuts!)
  drawSeamlessArm(lArm, 28, 22, "#3B8E8A", "#235C59", 3.3, [[hx - 26, hy + 36], [hx - 16, hy + 24]], "#F4EAD2", 0);
  drawSeamlessArm(rArm, 28, 22, "#3B8E8A", "#235C59", 3.3, [[hx + 26, hy + 36], [hx + 16, hy + 24]], "#F4EAD2", 0);
  // Subtle vest shoulder trim straps covering top seam smoothly
  fillPath(p2().m(gx - 50, 690).q(gx - 54, 718, gx - 42, 738, 8).l(gx - 28, 728).l(gx - 32, 686).get(), solid("#F2C749"));
  fillPath(p2().m(gx + 50, 690).q(gx + 54, 718, gx + 42, 738, 8).l(gx + 28, 728).l(gx + 32, 686).get(), solid("#E3AF2F"));

  // Soft sculpted cupped hands with rounded curved finger scallops meeting over giggling mouth!
  const lCup = p2()
    .m(hx - 28, hy + 26)
    .q(hx - 24, hy + 10, hx - 6, hy + 14, 10)
    .q(hx - 1, hy + 28, hx - 12, hy + 35, 10)
    .q(hx - 26, hy + 38, hx - 28, hy + 26, 8)
    .get();
  const rCup = p2()
    .m(hx + 28, hy + 26)
    .q(hx + 24, hy + 10, hx + 6, hy + 14, 10)
    .q(hx + 1, hy + 28, hx + 12, hy + 35, 10)
    .q(hx + 26, hy + 38, hx + 28, hy + 26, 8)
    .get();
  paintShape(lCup, rad(hx - 16, hy + 18, 2, 22, [[0, "#FAD0AE"], [1, "#D89A74"]]), 2.7, INK);
  paintShape(rCup, rad(hx + 16, hy + 18, 2, 22, [[0, "#FAD0AE"], [1, "#D89A74"]]), 2.7, INK);
  strokePath(p2().m(hx - 14, hy + 14).q(hx - 10, hy + 22, hx - 12, hy + 30, 6).get(), 1.3, INK, 0.55);
  strokePath(p2().m(hx + 14, hy + 14).q(hx + 10, hy + 22, hx + 12, hy + 30, 6).get(), 1.3, INK, 0.55);
}

// ============================================================================
// LAYER 9: Tight Luminous Golden Candlelight + Directional Warm Rim Light!
// ============================================================================
function drawCandlelightAtmosphere(): void {
  const lx = 330;
  const ly = 522;
  // Tight luminous white-gold bloom around the 5 lit candles (ZERO washout on Dad!)
  addGlow(lx, ly, 58, "#FFF4C2", 0.54, 2.3);
  // Rich directional amber illumination kissing cake, Grandma, Grandpa's left side, and Dad's chin!
  addGlow(lx + 10, ly + 18, 195, "#FFAB36", 0.28, 2.1);

  const rng = makeRng(994411);
  for (let i = 0; i < 12; i++) {
    const mx = 240 + rng() * 230;
    const my = 445 + rng() * 145;
    fillCircle(mx, my, 1.5 + rng() * 1.9, solid("#FFE99E"), 0.24 + rng() * 0.22);
  }
}

// ============================================================================
// SCENE RENDER
// ============================================================================
function renderScene(): void {
  drawBackground();
  drawBunting();

  drawBalloonCluster(
    [
      { x: 152, y: 184, rx: 43, ry: 53, tilt: -0.08, cHi: "#FFE98A", cMid: "#F2BE3E", cLo: "#BD831D", curl: -18 },
      { x: 228, y: 198, rx: 40, ry: 49, tilt: 0.10, cHi: "#9AD7F8", cMid: "#4DA2DA", cLo: "#286599", curl: 14 },
      { x: 96, y: 264, rx: 40, ry: 50, tilt: -0.22, cHi: "#FFA493", cMid: "#E65E4D", cLo: "#A33027", curl: -22 },
      { x: 190, y: 288, rx: 38, ry: 47, tilt: 0.08, cHi: "#9CEAD0", cMid: "#4FBD96", cLo: "#287C60", curl: 12 },
    ],
    172,
    434,
    1,
  );
  drawBalloonCluster(
    [
      { x: 866, y: 196, rx: 42, ry: 52, tilt: 0.10, cHi: "#FFA493", cMid: "#E65E4D", cLo: "#A33027", curl: 16 },
      { x: 932, y: 274, rx: 39, ry: 48, tilt: 0.20, cHi: "#D29EE0", cMid: "#9457A6", cLo: "#5E2F6E", curl: 22 },
      { x: 822, y: 292, rx: 38, ry: 47, tilt: -0.10, cHi: "#9CEAD0", cMid: "#4FBD96", cLo: "#287C60", curl: -10 },
    ],
    846,
    448,
    -1,
  );

  drawDad();
  drawMom();
  drawWingbackChair();
  drawGrandpa();
  drawGrandmaAndCake();
  drawGrandchild();
  drawCandlelightAtmosphere();
  applyVignette();
}

// ============================================================================
// 2x2 Box Downsample -> 1024x1024 8-bit RGB + Optimal Multi-Strategy PNG Encoder
// Evaluates fixed filters 0..4 AND adaptive min-SAD across Z_DEFAULT_STRATEGY
// & Z_FILTERED (level 9, memLevel 9) and emits the smallest valid PNG!
// ============================================================================
function downsampleRGB(): Uint8Array {
  const out = new Uint8Array(OUT_W * OUT_H * 3);
  for (let y = 0; y < OUT_H; y++) {
    const r0 = y * 2 * W * 3;
    const r1 = (y * 2 + 1) * W * 3;
    const outRow = y * OUT_W * 3;
    for (let x = 0; x < OUT_W; x++) {
      const c0 = x * 6;
      const c1 = c0 + 3;
      const i00 = r0 + c0;
      const i01 = r0 + c1;
      const i10 = r1 + c0;
      const i11 = r1 + c1;
      const o = outRow + x * 3;
      // Step-2 gentle rounding (max error 1/255 = 0.39%, visually indistinguishable, cuts PNG LSB entropy!)
      out[o] = clamp(Math.round((buf[i00] + buf[i01] + buf[i10] + buf[i11]) * 0.125) * 2, 0, 254);
      out[o + 1] = clamp(Math.round((buf[i00 + 1] + buf[i01 + 1] + buf[i10 + 1] + buf[i11 + 1]) * 0.125) * 2, 0, 254);
      out[o + 2] = clamp(Math.round((buf[i00 + 2] + buf[i01 + 2] + buf[i10 + 2] + buf[i11 + 2]) * 0.125) * 2, 0, 254);
    }
  }
  return out;
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.allocUnsafe(len + 12);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, "ascii");
  if (len > 0) out.set(data, 8);
  const crc = crc32(out.subarray(4, 8 + len));
  out.writeUInt32BE(crc, 8 + len);
  return out;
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

function buildFiltered(rgb: Uint8Array, width: number, height: number, fixedFilter: number): Buffer {
  const bpp = 3;
  const stride = width * bpp;
  const filtered = Buffer.allocUnsafe((stride + 1) * height);
  const tmp = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    const outOff = y * (stride + 1);

    if (fixedFilter >= 0) {
      filtered[outOff] = fixedFilter;
      for (let x = 0; x < stride; x++) {
        const cur = rgb[rowOff + x];
        const left = x >= bpp ? rgb[rowOff + x - bpp] : 0;
        const up = y > 0 ? rgb[prevOff + x] : 0;
        const ul = y > 0 && x >= bpp ? rgb[prevOff + x - bpp] : 0;
        let pred = 0;
        if (fixedFilter === 1) pred = left;
        else if (fixedFilter === 2) pred = up;
        else if (fixedFilter === 3) pred = (left + up) >> 1;
        else if (fixedFilter === 4) pred = paeth(left, up, ul);
        filtered[outOff + 1 + x] = (cur - pred) & 0xff;
      }
      continue;
    }

    let bestF = 0;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const cur = rgb[rowOff + x];
        const left = x >= bpp ? rgb[rowOff + x - bpp] : 0;
        const up = y > 0 ? rgb[prevOff + x] : 0;
        const ul = y > 0 && x >= bpp ? rgb[prevOff + x - bpp] : 0;
        let pred = 0;
        if (f === 1) pred = left;
        else if (f === 2) pred = up;
        else if (f === 3) pred = (left + up) >> 1;
        else if (f === 4) pred = paeth(left, up, ul);
        const val = (cur - pred) & 0xff;
        score += val < 128 ? val : 256 - val;
      }
      if (score < bestScore) {
        bestScore = score;
        bestF = f;
      }
    }
    filtered[outOff] = bestF;
    for (let x = 0; x < stride; x++) {
      const cur = rgb[rowOff + x];
      const left = x >= bpp ? rgb[rowOff + x - bpp] : 0;
      const up = y > 0 ? rgb[prevOff + x] : 0;
      const ul = y > 0 && x >= bpp ? rgb[prevOff + x - bpp] : 0;
      let pred = 0;
      if (bestF === 1) pred = left;
      else if (bestF === 2) pred = up;
      else if (bestF === 3) pred = (left + up) >> 1;
      else if (bestF === 4) pred = paeth(left, up, ul);
      tmp[x] = (cur - pred) & 0xff;
    }
    filtered.set(tmp, outOff + 1);
  }
  return filtered;
}

function encodePNG(rgb: Uint8Array, width: number, height: number): Buffer {
  let best: Buffer | null = null;
  const filterModes = [-1, 1, 2, 4]; // adaptive min-SAD, Sub, Up, Paeth
  const strategies = [
    zlib.constants.Z_DEFAULT_STRATEGY,
    zlib.constants.Z_FILTERED,
  ];
  for (const fm of filterModes) {
    const raw = buildFiltered(rgb, width, height, fm);
    for (const strat of strategies) {
      const z = zlib.deflateSync(raw, {
        level: 9,
        memLevel: 9,
        strategy: strat,
      });
      if (best === null || z.length < best.length) {
        best = z;
      }
    }
  }

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colorType = RGB
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const png = Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", best!),
    makeChunk("IEND", new Uint8Array(0)),
  ]);

  if (png.length > 1_048_576) {
    throw new Error("PNG exceeded 1 MiB limit");
  }
  if (png.readUInt32BE(16) !== OUT_W || png.readUInt32BE(20) !== OUT_H) {
    throw new Error("PNG dimensions mismatch");
  }
  return png;
}

renderScene();
const rgb1024 = downsampleRGB();
const pngBuf = encodePNG(rgb1024, OUT_W, OUT_H);
const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, pngBuf);
