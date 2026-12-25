declare function require(id: string): any;
declare const process: { env: Record<string, string | undefined>; exit(code?: number): never };
declare const Buffer: {
  alloc(size: number): Uint8Array;
  allocUnsafe(size: number): Uint8Array;
  from(data: ArrayLike<number> | string, encoding?: string): Uint8Array;
  concat(list: ReadonlyArray<Uint8Array>, totalLength?: number): Uint8Array;
};

const fs = require("node:fs");
const path = require("node:path");
const zlib = require("node:zlib");

type RGB = readonly [number, number, number];
type Pt = readonly [number, number];
type Polyline = ReadonlyArray<Pt>;

interface GlyphDef {
  readonly w: number;
  readonly strokes: ReadonlyArray<Polyline>;
}

interface HoleRecord {
  readonly hole: number;
  readonly slug: string;
  readonly title: string;
  readonly par: number;
  readonly bytes: number;
  readonly delta: number;
  readonly pct: string;
  readonly eagle: boolean;
}

const LOGICAL_W = 1024;
const LOGICAL_H = 1024;
const SS = 2;
const BUF_W = LOGICAL_W * SS;
const BUF_H = LOGICAL_H * SS;

const PAL = {
  augustaPine: [15, 46, 34] as RGB,      // #0F2E22
  pineShadow: [8, 26, 19] as RGB,        // #081A13
  darkForest: [16, 36, 27] as RGB,       // #10241B
  pineMid: [27, 67, 50] as RGB,          // #1B4332
  pineSub: [22, 58, 43] as RGB,          // #163A2B
  fairway: [45, 106, 79] as RGB,         // #2D6A4F
  puttingGreen: [64, 145, 108] as RGB,   // #40916C
  greenCollar: [82, 183, 136] as RGB,    // #52B788
  mintHighlight: [132, 209, 168] as RGB, // #84D1A8
  brass: [197, 155, 56] as RGB,          // #C59B38
  brassDark: [138, 103, 24] as RGB,      // #8A6718
  brassGold: [229, 199, 122] as RGB,     // #E5C77A
  brassMuted: [96, 89, 48] as RGB,       // #605930
  eagleTint: [247, 238, 212] as RGB,     // #F7EED4
  ivory: [250, 247, 238] as RGB,         // #FAF7EE
  dawnSky: [239, 234, 216] as RGB,       // #EFEAD8
  ledgerSand: [241, 236, 224] as RGB,    // #F1ECE0
  subtotalSand: [234, 225, 203] as RGB,  // #EAE1CB
  subtotalGold: [226, 214, 185] as RGB,  // #E2D6B9
  trackSand: [226, 217, 197] as RGB,     // #E2D9C5
  savedSage: [167, 216, 188] as RGB,     // #A7D8BC
  savedBorder: [118, 172, 143] as RGB,   // #76AC8F
  fairwayDark: [29, 92, 66] as RGB,      // #1D5C42
  bunkerSand: [230, 222, 200] as RGB,    // #E6DEC8
  bunkerLip: [196, 184, 152] as RGB,     // #C4B898
  hairline: [216, 206, 184] as RGB,      // #D8CEB8
  slatePine: [66, 86, 75] as RGB,        // #42564B
  mistText: [168, 213, 186] as RGB,      // #A8D5BA
  crimson: [184, 51, 42] as RGB,         // #B8332A
};

const HOLES: ReadonlyArray<HoleRecord> = [
  { hole: 1, slug: "sum", title: "Add what you can", par: 170, bytes: 85, delta: -85, pct: "-50%", eagle: true },
  { hole: 2, slug: "fizz", title: "Fizz by the rules", par: 234, bytes: 154, delta: -80, pct: "-34%", eagle: false },
  { hole: 3, slug: "letters", title: "Letter count", par: 227, bytes: 172, delta: -55, pct: "-24%", eagle: false },
  { hole: 4, slug: "say", title: "Look and say", par: 250, bytes: 170, delta: -80, pct: "-32%", eagle: false },
  { hole: 5, slug: "roman", title: "Roman sum", par: 406, bytes: 273, delta: -133, pct: "-33%", eagle: false },
  { hole: 6, slug: "spiral", title: "Number spiral", par: 238, bytes: 226, delta: -12, pct: "-5%", eagle: false },
  { hole: 7, slug: "life", title: "Game of life", par: 511, bytes: 333, delta: -178, pct: "-35%", eagle: false },
  { hole: 8, slug: "factors", title: "Prime factors", par: 315, bytes: 195, delta: -120, pct: "-38%", eagle: false },
  { hole: 9, slug: "maze", title: "The way out", par: 596, bytes: 415, delta: -181, pct: "-30%", eagle: false },
  { hole: 10, slug: "calc", title: "The calculator", par: 593, bytes: 327, delta: -266, pct: "-45%", eagle: true },
];

// High-resolution supersampled RGB canvas (2048 x 2048)
const hiBuf = new Uint8Array(BUF_W * BUF_H * 3);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function blendPixel(px: number, py: number, color: RGB, alpha: number): void {
  if (alpha <= 0) return;
  const idx = (py * BUF_W + px) * 3;
  if (alpha >= 0.999) {
    hiBuf[idx] = color[0];
    hiBuf[idx + 1] = color[1];
    hiBuf[idx + 2] = color[2];
    return;
  }
  const inv = 1 - alpha;
  hiBuf[idx] = Math.round(hiBuf[idx] * inv + color[0] * alpha);
  hiBuf[idx + 1] = Math.round(hiBuf[idx + 1] * inv + color[1] * alpha);
  hiBuf[idx + 2] = Math.round(hiBuf[idx + 2] * inv + color[2] * alpha);
}

function fillCanvas(color: RGB): void {
  const r = color[0];
  const g = color[1];
  const b = color[2];
  for (let i = 0; i < hiBuf.length; i += 3) {
    hiBuf[i] = r;
    hiBuf[i + 1] = g;
    hiBuf[i + 2] = b;
  }
}

function sdRoundedBox(px: number, py: number, cx: number, cy: number, hw: number, hh: number, r: number): number {
  const rad = Math.min(r, hw, hh);
  const qx = Math.abs(px - cx) - (hw - rad);
  const qy = Math.abs(py - cy) - (hh - rad);
  const ox = qx > 0 ? qx : 0;
  const oy = qy > 0 ? qy : 0;
  const outside = Math.hypot(ox, oy);
  const inside = Math.min(Math.max(qx, qy), 0);
  return outside + inside - rad;
}

function fillRect(x: number, y: number, w: number, h: number, color: RGB, alpha = 1): void {
  fillRoundedRect(x, y, w, h, 0, color, alpha);
}

function fillRoundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: RGB,
  alpha = 1,
  topOnly = false,
  bottomOnly = false
): void {
  const cx = (x + w * 0.5) * SS;
  const cy = (y + h * 0.5) * SS;
  const hw = w * 0.5 * SS;
  const hh = h * 0.5 * SS;
  const rad = r * SS;

  const x0 = clamp(Math.floor(cx - hw - 2), 0, BUF_W - 1);
  const x1 = clamp(Math.ceil(cx + hw + 2), 0, BUF_W - 1);
  const y0 = clamp(Math.floor(cy - hh - 2), 0, BUF_H - 1);
  const y1 = clamp(Math.ceil(cy + hh + 2), 0, BUF_H - 1);

  for (let py = y0; py <= y1; py++) {
    const sy = py + 0.5;
    let rowRad = rad;
    if (topOnly && sy > cy) rowRad = 0;
    if (bottomOnly && sy < cy) rowRad = 0;
    for (let px = x0; px <= x1; px++) {
      const sx = px + 0.5;
      const d = sdRoundedBox(sx, sy, cx, cy, hw, hh, rowRad);
      const cov = clamp(0.5 - d, 0, 1);
      if (cov > 0) blendPixel(px, py, color, cov * alpha);
    }
  }
}

function strokeRoundedRect(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  strokeW: number,
  color: RGB,
  alpha = 1
): void {
  const cx = (x + w * 0.5) * SS;
  const cy = (y + h * 0.5) * SS;
  const hw = w * 0.5 * SS;
  const hh = h * 0.5 * SS;
  const rad = r * SS;
  const halfT = strokeW * 0.5 * SS;

  const x0 = clamp(Math.floor(cx - hw - halfT - 2), 0, BUF_W - 1);
  const x1 = clamp(Math.ceil(cx + hw + halfT + 2), 0, BUF_W - 1);
  const y0 = clamp(Math.floor(cy - hh - halfT - 2), 0, BUF_H - 1);
  const y1 = clamp(Math.ceil(cy + hh + halfT + 2), 0, BUF_H - 1);

  for (let py = y0; py <= y1; py++) {
    const sy = py + 0.5;
    for (let px = x0; px <= x1; px++) {
      const sx = px + 0.5;
      const boxD = sdRoundedBox(sx, sy, cx, cy, hw, hh, rad);
      const d = Math.abs(boxD) - halfT;
      const cov = clamp(0.5 - d, 0, 1);
      if (cov > 0) blendPixel(px, py, color, cov * alpha);
    }
  }
}

function fillCircle(cxL: number, cyL: number, rL: number, color: RGB, alpha = 1): void {
  const cx = cxL * SS;
  const cy = cyL * SS;
  const r = rL * SS;
  const x0 = clamp(Math.floor(cx - r - 2), 0, BUF_W - 1);
  const x1 = clamp(Math.ceil(cx + r + 2), 0, BUF_W - 1);
  const y0 = clamp(Math.floor(cy - r - 2), 0, BUF_H - 1);
  const y1 = clamp(Math.ceil(cy + r + 2), 0, BUF_H - 1);

  for (let py = y0; py <= y1; py++) {
    const dy = py + 0.5 - cy;
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx;
      const d = Math.hypot(dx, dy) - r;
      const cov = clamp(0.5 - d, 0, 1);
      if (cov > 0) blendPixel(px, py, color, cov * alpha);
    }
  }
}

function strokeCircle(cxL: number, cyL: number, rL: number, strokeW: number, color: RGB, alpha = 1): void {
  const cx = cxL * SS;
  const cy = cyL * SS;
  const r = rL * SS;
  const halfT = strokeW * 0.5 * SS;
  const x0 = clamp(Math.floor(cx - r - halfT - 2), 0, BUF_W - 1);
  const x1 = clamp(Math.ceil(cx + r + halfT + 2), 0, BUF_W - 1);
  const y0 = clamp(Math.floor(cy - r - halfT - 2), 0, BUF_H - 1);
  const y1 = clamp(Math.ceil(cy + r + halfT + 2), 0, BUF_H - 1);

  for (let py = y0; py <= y1; py++) {
    const dy = py + 0.5 - cy;
    for (let px = x0; px <= x1; px++) {
      const dx = px + 0.5 - cx;
      const d = Math.abs(Math.hypot(dx, dy) - r) - halfT;
      const cov = clamp(0.5 - d, 0, 1);
      if (cov > 0) blendPixel(px, py, color, cov * alpha);
    }
  }
}

function distToSegmentSq(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq <= 1e-9) {
    return wx * wx + wy * wy;
  }
  let t = (wx * vx + wy * vy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const dx = px - (ax + t * vx);
  const dy = py - (ay + t * vy);
  return dx * dx + dy * dy;
}

function strokePolylinesScreen(polylines: ReadonlyArray<ReadonlyArray<Pt>>, strokeWScreen: number, color: RGB, alpha = 1): void {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < polylines.length; i++) {
    const pl = polylines[i];
    for (let j = 0; j < pl.length; j++) {
      const x = pl[j][0];
      const y = pl[j][1];
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  if (minX > maxX) return;

  const halfT = strokeWScreen * 0.5;
  const pad = halfT + 2;
  const x0 = clamp(Math.floor(minX - pad), 0, BUF_W - 1);
  const x1 = clamp(Math.ceil(maxX + pad), 0, BUF_W - 1);
  const y0 = clamp(Math.floor(minY - pad), 0, BUF_H - 1);
  const y1 = clamp(Math.ceil(maxY + pad), 0, BUF_H - 1);
  const cullSq = (halfT + 1.5) * (halfT + 1.5);

  for (let py = y0; py <= y1; py++) {
    const sy = py + 0.5;
    for (let px = x0; px <= x1; px++) {
      const sx = px + 0.5;
      let bestSq = Infinity;
      for (let i = 0; i < polylines.length; i++) {
        const pl = polylines[i];
        if (pl.length === 1) {
          const dx = sx - pl[0][0];
          const dy = sy - pl[0][1];
          const dSq = dx * dx + dy * dy;
          if (dSq < bestSq) bestSq = dSq;
        } else {
          for (let j = 0; j < pl.length - 1; j++) {
            const dSq = distToSegmentSq(sx, sy, pl[j][0], pl[j][1], pl[j + 1][0], pl[j + 1][1]);
            if (dSq < bestSq) bestSq = dSq;
          }
        }
      }
      if (bestSq <= cullSq) {
        const d = Math.sqrt(bestSq) - halfT;
        const cov = clamp(0.5 - d, 0, 1);
        if (cov > 0) blendPixel(px, py, color, cov * alpha);
      }
    }
  }
}

function drawLine(x1: number, y1: number, x2: number, y2: number, strokeW: number, color: RGB, alpha = 1): void {
  strokePolylinesScreen([[[x1 * SS, y1 * SS], [x2 * SS, y2 * SS]]], strokeW * SS, color, alpha);
}

function strokeEllipseArc(
  cxL: number,
  cyL: number,
  rxL: number,
  ryL: number,
  rotDeg: number,
  startDeg: number,
  endDeg: number,
  strokeW: number,
  color: RGB,
  alpha = 1,
  steps = 56
): void {
  const rot = (rotDeg * Math.PI) / 180;
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / steps;
    const rad = (deg * Math.PI) / 180;
    const lx = rxL * Math.cos(rad);
    const ly = ryL * Math.sin(rad);
    const wx = cxL + lx * cosR - ly * sinR;
    const wy = cyL + lx * sinR + ly * cosR;
    pts.push([wx * SS, wy * SS]);
  }
  strokePolylinesScreen([pts], strokeW * SS, color, alpha);
}

function fillPolygon(ptsL: ReadonlyArray<Pt>, color: RGB, alpha = 1): void {
  const pts: Pt[] = [];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < ptsL.length; i++) {
    const sx = ptsL[i][0] * SS;
    const sy = ptsL[i][1] * SS;
    pts.push([sx, sy]);
    if (sx < minX) minX = sx;
    if (sy < minY) minY = sy;
    if (sx > maxX) maxX = sx;
    if (sy > maxY) maxY = sy;
  }
  const x0 = clamp(Math.floor(minX - 2), 0, BUF_W - 1);
  const x1 = clamp(Math.ceil(maxX + 2), 0, BUF_W - 1);
  const y0 = clamp(Math.floor(minY - 2), 0, BUF_H - 1);
  const y1 = clamp(Math.ceil(maxY + 2), 0, BUF_H - 1);
  const n = pts.length;

  for (let py = y0; py <= y1; py++) {
    const sy = py + 0.5;
    for (let px = x0; px <= x1; px++) {
      const sx = px + 0.5;
      let inside = false;
      let minSq = Infinity;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = pts[i][0];
        const yi = pts[i][1];
        const xj = pts[j][0];
        const yj = pts[j][1];
        if ((yi > sy) !== (yj > sy) && sx < ((xj - xi) * (sy - yi)) / (yj - yi) + xi) {
          inside = !inside;
        }
        const dSq = distToSegmentSq(sx, sy, xj, yj, xi, yi);
        if (dSq < minSq) minSq = dSq;
      }
      const dist = Math.sqrt(minSq);
      const sd = inside ? -dist : dist;
      const cov = clamp(0.5 - sd, 0, 1);
      if (cov > 0) blendPixel(px, py, color, cov * alpha);
    }
  }
}

function drawDiamond(cx: number, cy: number, rx: number, ry: number, color: RGB): void {
  fillPolygon(
    [
      [cx, cy - ry],
      [cx + rx, cy],
      [cx, cy + ry],
      [cx - rx, cy],
    ],
    color
  );
}

// ============================================================================
// PRECISION GEOMETRIC VECTOR STROKE-AND-ARC FONT ENGINE
// Screen coordinates: +x right (0 deg), +y down (90 deg), -x left (180 deg), -y up (270 deg)
// Normalized glyph box: cap-top y = 0.0, x-height top y = 0.28, baseline y = 1.0, descender y = 1.28
// ============================================================================

function arcPts(cx: number, cy: number, rx: number, ry: number, startDeg: number, endDeg: number, steps = 20): Polyline {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const deg = startDeg + ((endDeg - startDeg) * i) / steps;
    const rad = (deg * Math.PI) / 180;
    out.push([cx + rx * Math.cos(rad), cy + ry * Math.sin(rad)]);
  }
  return out;
}

function cubicPts(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  x3: number,
  y3: number,
  steps = 18
): Polyline {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const b0 = u * u * u;
    const b1 = 3 * u * u * t;
    const b2 = 3 * u * t * t;
    const b3 = t * t * t;
    out.push([b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3, b0 * y0 + b1 * y1 + b2 * y2 + b3 * y3]);
  }
  return out;
}

function joinCurves(parts: ReadonlyArray<Polyline>): Polyline {
  const out: Pt[] = [];
  for (let p = 0; p < parts.length; p++) {
    const seg = parts[p];
    const start = p === 0 ? 0 : 1;
    for (let i = start; i < seg.length; i++) {
      out.push(seg[i]);
    }
  }
  return out;
}

const KERN_PAIRS: Record<string, number> = {
  FA: -0.058,
  RW: -0.024,
  WA: -0.064,
  AW: -0.064,
  AY: -0.076,
  YA: -0.072,
  "Y-": -0.046,
  "-W": -0.042,
  WI: -0.020,
  PA: -0.056,
  AR: -0.015,
  BY: -0.036,
  YT: -0.054,
  TE: -0.018,
  AT: -0.056,
  TA: -0.056,
  TT: -0.028,
  TY: -0.054,
  LA: -0.046,
  LT: -0.046,
  LV: -0.046,
  VE: -0.018,
  VS: -0.018,
  AV: -0.058,
  VA: -0.058,
  OP: -0.016,
  PE: -0.016,
  Pr: -0.020,
  Ro: -0.020,
  Le: -0.015,
  Lo: -0.020,
  Ga: -0.020,
  Ad: -0.018,
  wa: -0.024,
  ay: -0.026,
  yo: -0.018,
  "17": -0.034,
  "15": -0.018,
  "19": -0.018,
  "14": -0.022,
  "41": -0.034,
  "70": -0.028,
  "72": -0.024,
  "73": -0.024,
  "75": -0.028,
  "57": -0.018,
  ",1": -0.034,
  ",2": -0.024,
  ",3": -0.024,
  ",4": -0.028,
  ",5": -0.024,
};

function getKern(a: string, b: string): number {
  return KERN_PAIRS[a + b] || 0;
}

function buildFont(): Record<string, GlyphDef> {
  const g: Record<string, GlyphDef> = {};

  g[" "] = { w: 0.32, strokes: [] };

  // Tabular fixed-width digits 0-9 (all w = 0.60, centered in [0.06, 0.54])
  g["0"] = {
    w: 0.60,
    strokes: [
      arcPts(0.30, 0.24, 0.24, 0.24, 180, 360, 18),
      arcPts(0.30, 0.76, 0.24, 0.24, 0, 180, 18),
      [[0.06, 0.24], [0.06, 0.76]],
      [[0.54, 0.24], [0.54, 0.76]],
    ],
  };
  g["1"] = {
    w: 0.60,
    strokes: [
      [[0.14, 0.20], [0.32, 0.00], [0.32, 1.00]],
      [[0.13, 1.00], [0.50, 1.00]],
    ],
  };
  g["2"] = {
    w: 0.60,
    strokes: [
      arcPts(0.30, 0.25, 0.23, 0.25, 195, 395, 20),
      [[0.30 + 0.23 * Math.cos((35 * Math.PI) / 180), 0.25 + 0.25 * Math.sin((35 * Math.PI) / 180)], [0.06, 1.00], [0.54, 1.00]],
    ],
  };
  g["3"] = {
    w: 0.60,
    strokes: [
      arcPts(0.29, 0.24, 0.22, 0.24, 200, 450, 22),
      [[0.22, 0.48], [0.29, 0.48]],
      arcPts(0.29, 0.74, 0.25, 0.26, -90, 160, 22),
    ],
  };
  g["4"] = {
    w: 0.60,
    strokes: [
      [[0.40, 0.00], [0.06, 0.68], [0.55, 0.68]],
      [[0.40, 0.00], [0.40, 1.00]],
    ],
  };
  g["5"] = {
    w: 0.60,
    strokes: [
      [[0.51, 0.00], [0.11, 0.00], [0.09, 0.44]],
      joinCurves([
        cubicPts(0.09, 0.44, 0.16, 0.40, 0.22, 0.40, 0.29, 0.40, 10),
        arcPts(0.29, 0.70, 0.25, 0.30, 270, 510, 24),
      ]),
    ],
  };
  g["6"] = {
    w: 0.60,
    strokes: [
      arcPts(0.30, 0.73, 0.24, 0.27, 0, 360, 26),
      arcPts(0.35, 0.73, 0.29, 0.73, 180, 282, 20),
    ],
  };
  g["7"] = {
    w: 0.60,
    strokes: [[[0.06, 0.00], [0.54, 0.00], [0.20, 1.00]]],
  };
  g["8"] = {
    w: 0.60,
    strokes: [
      arcPts(0.30, 0.235, 0.21, 0.235, 0, 360, 24),
      arcPts(0.30, 0.735, 0.24, 0.265, 0, 360, 26),
    ],
  };
  g["9"] = {
    w: 0.60,
    strokes: [
      arcPts(0.30, 0.27, 0.24, 0.27, 0, 360, 26),
      arcPts(0.25, 0.27, 0.29, 0.73, 0, 102, 20),
    ],
  };

  // Uppercase A-Z
  g["A"] = {
    w: 0.66,
    strokes: [
      [[0.05, 1.00], [0.33, 0.00], [0.61, 1.00]],
      [[0.15, 0.65], [0.51, 0.65]],
    ],
  };
  g["B"] = {
    w: 0.62,
    strokes: [
      [[0.08, 0.00], [0.08, 1.00]],
      [[0.08, 0.00], [0.33, 0.00]],
      [[0.08, 0.48], [0.35, 0.48]],
      [[0.08, 1.00], [0.35, 1.00]],
      arcPts(0.33, 0.24, 0.21, 0.24, -90, 90, 18),
      arcPts(0.35, 0.74, 0.21, 0.26, -90, 90, 18),
    ],
  };
  g["C"] = {
    w: 0.62,
    strokes: [arcPts(0.34, 0.50, 0.27, 0.50, 42, 318, 28)],
  };
  g["D"] = {
    w: 0.64,
    strokes: [
      [[0.08, 1.00], [0.08, 0.00], [0.30, 0.00]],
      [[0.08, 1.00], [0.30, 1.00]],
      arcPts(0.30, 0.50, 0.28, 0.50, -90, 90, 22),
    ],
  };
  g["E"] = {
    w: 0.58,
    strokes: [
      [[0.51, 0.00], [0.08, 0.00], [0.08, 1.00], [0.51, 1.00]],
      [[0.08, 0.48], [0.44, 0.48]],
    ],
  };
  g["F"] = {
    w: 0.55,
    strokes: [
      [[0.50, 0.00], [0.08, 0.00], [0.08, 1.00]],
      [[0.08, 0.48], [0.43, 0.48]],
    ],
  };
  g["G"] = {
    w: 0.68,
    strokes: [
      arcPts(0.34, 0.50, 0.27, 0.50, 0, 318, 30),
      [[0.35, 0.50], [0.61, 0.50]],
    ],
  };
  g["H"] = {
    w: 0.64,
    strokes: [
      [[0.08, 0.00], [0.08, 1.00]],
      [[0.56, 0.00], [0.56, 1.00]],
      [[0.08, 0.48], [0.56, 0.48]],
    ],
  };
  g["I"] = {
    w: 0.28,
    strokes: [
      [[0.14, 0.00], [0.14, 1.00]],
      [[0.06, 0.00], [0.22, 0.00]],
      [[0.06, 1.00], [0.22, 1.00]],
    ],
  };
  g["J"] = {
    w: 0.52,
    strokes: [
      [[0.44, 0.00], [0.44, 0.72]],
      arcPts(0.25, 0.72, 0.19, 0.28, 0, 170, 18),
    ],
  };
  g["K"] = {
    w: 0.62,
    strokes: [
      [[0.08, 0.00], [0.08, 1.00]],
      [[0.54, 0.00], [0.08, 0.54]],
      [[0.23, 0.364], [0.56, 1.00]],
    ],
  };
  g["L"] = {
    w: 0.54,
    strokes: [[[0.08, 0.00], [0.08, 1.00], [0.50, 1.00]]],
  };
  g["M"] = {
    w: 0.80,
    strokes: [[[0.08, 1.00], [0.08, 0.00], [0.40, 0.80], [0.72, 0.00], [0.72, 1.00]]],
  };
  g["N"] = {
    w: 0.66,
    strokes: [[[0.08, 1.00], [0.08, 0.00], [0.58, 1.00], [0.58, 0.00]]],
  };
  g["O"] = {
    w: 0.68,
    strokes: [arcPts(0.34, 0.50, 0.27, 0.50, 0, 360, 32)],
  };
  g["P"] = {
    w: 0.60,
    strokes: [
      [[0.08, 1.00], [0.08, 0.00], [0.32, 0.00]],
      [[0.08, 0.52], [0.32, 0.52]],
      arcPts(0.32, 0.26, 0.22, 0.26, -90, 90, 18),
    ],
  };
  g["Q"] = {
    w: 0.68,
    strokes: [
      arcPts(0.34, 0.50, 0.27, 0.50, 0, 360, 32),
      [[0.38, 0.74], [0.62, 1.04]],
    ],
  };
  g["R"] = {
    w: 0.64,
    strokes: [
      [[0.08, 1.00], [0.08, 0.00], [0.33, 0.00]],
      [[0.08, 0.51], [0.33, 0.51]],
      arcPts(0.33, 0.255, 0.22, 0.255, -90, 90, 18),
      [[0.37, 0.505], [0.57, 1.00]],
    ],
  };
  g["S"] = {
    w: 0.60,
    strokes: [
      joinCurves([
        cubicPts(0.51, 0.15, 0.47, 0.02, 0.40, 0.00, 0.30, 0.00, 10),
        cubicPts(0.30, 0.00, 0.16, 0.00, 0.08, 0.09, 0.08, 0.23, 12),
        cubicPts(0.08, 0.23, 0.08, 0.45, 0.53, 0.51, 0.53, 0.75, 18),
        cubicPts(0.53, 0.75, 0.53, 0.90, 0.43, 1.00, 0.29, 1.00, 12),
        cubicPts(0.29, 1.00, 0.18, 1.00, 0.10, 0.95, 0.07, 0.83, 10),
      ]),
    ],
  };
  g["T"] = {
    w: 0.60,
    strokes: [
      [[0.04, 0.00], [0.56, 0.00]],
      [[0.30, 0.00], [0.30, 1.00]],
    ],
  };
  g["U"] = {
    w: 0.64,
    strokes: [
      [[0.08, 0.00], [0.08, 0.66]],
      [[0.56, 0.00], [0.56, 0.66]],
      arcPts(0.32, 0.66, 0.24, 0.34, 0, 180, 20),
    ],
  };
  g["V"] = {
    w: 0.64,
    strokes: [[[0.05, 0.00], [0.32, 1.00], [0.59, 0.00]]],
  };
  g["W"] = {
    w: 0.88,
    strokes: [[[0.05, 0.00], [0.24, 1.00], [0.44, 0.18], [0.64, 1.00], [0.83, 0.00]]],
  };
  g["X"] = {
    w: 0.62,
    strokes: [
      [[0.06, 0.00], [0.56, 1.00]],
      [[0.56, 0.00], [0.06, 1.00]],
    ],
  };
  g["Y"] = {
    w: 0.62,
    strokes: [
      [[0.05, 0.00], [0.31, 0.52], [0.57, 0.00]],
      [[0.31, 0.52], [0.31, 1.00]],
    ],
  };
  g["Z"] = {
    w: 0.58,
    strokes: [[[0.06, 0.00], [0.52, 0.00], [0.06, 1.00], [0.52, 1.00]]],
  };

  // Lowercase a-z (x-height y = 0.28 .. 1.00, ascender 0.00, descender 1.28)
  g["a"] = {
    w: 0.54,
    strokes: [
      joinCurves([
        arcPts(0.26, 0.44, 0.18, 0.16, 198, 360, 14),
        [[0.44, 0.44], [0.44, 1.00]],
      ]),
      joinCurves([
        [[0.44, 0.58], [0.24, 0.58]],
        arcPts(0.24, 0.79, 0.18, 0.21, 270, 90, 16),
        cubicPts(0.24, 1.00, 0.34, 1.00, 0.41, 0.95, 0.44, 0.88, 10),
      ]),
    ],
  };
  g["b"] = {
    w: 0.54,
    strokes: [
      [[0.08, 0.00], [0.08, 1.00]],
      arcPts(0.27, 0.64, 0.19, 0.36, 0, 360, 26),
    ],
  };
  g["c"] = {
    w: 0.48,
    strokes: [arcPts(0.27, 0.64, 0.20, 0.36, 42, 318, 24)],
  };
  g["d"] = {
    w: 0.54,
    strokes: [
      [[0.46, 0.00], [0.46, 1.00]],
      arcPts(0.27, 0.64, 0.19, 0.36, 0, 360, 26),
    ],
  };
  g["e"] = {
    w: 0.52,
    strokes: [
      joinCurves([
        arcPts(0.26, 0.60, 0.19, 0.40, 34, 180, 16),
        arcPts(0.26, 0.60, 0.19, 0.32, 180, 360, 16),
      ]),
      [[0.07, 0.60], [0.45, 0.60]],
    ],
  };
  g["f"] = {
    w: 0.36,
    strokes: [
      [[0.16, 0.16], [0.16, 1.00]],
      arcPts(0.28, 0.16, 0.12, 0.16, 180, 300, 14),
      [[0.05, 0.34], [0.31, 0.34]],
    ],
  };
  g["g"] = {
    w: 0.54,
    strokes: [
      arcPts(0.26, 0.64, 0.19, 0.36, 0, 360, 26),
      [[0.45, 0.28], [0.45, 1.04]],
      arcPts(0.26, 1.04, 0.19, 0.24, 0, 155, 16),
    ],
  };
  g["h"] = {
    w: 0.54,
    strokes: [
      [[0.08, 0.00], [0.08, 1.00]],
      arcPts(0.27, 0.50, 0.19, 0.22, 180, 360, 16),
      [[0.46, 0.50], [0.46, 1.00]],
    ],
  };
  g["i"] = {
    w: 0.24,
    strokes: [
      [[0.12, 0.30], [0.12, 1.00]],
      [[0.12, 0.08], [0.12, 0.11]],
    ],
  };
  g["j"] = {
    w: 0.32,
    strokes: [
      [[0.22, 0.30], [0.22, 1.06]],
      [[0.22, 0.08], [0.22, 0.11]],
      arcPts(0.11, 1.06, 0.11, 0.22, 0, 155, 14),
    ],
  };
  g["k"] = {
    w: 0.50,
    strokes: [
      [[0.08, 0.00], [0.08, 1.00]],
      [[0.43, 0.28], [0.08, 0.68]],
      [[0.21, 0.53], [0.45, 1.00]],
    ],
  };
  g["l"] = {
    w: 0.26,
    strokes: [
      [[0.11, 0.00], [0.11, 0.90]],
      arcPts(0.18, 0.90, 0.07, 0.10, 90, 180, 10),
      [[0.18, 1.00], [0.21, 1.00]],
    ],
  };
  g["m"] = {
    w: 0.80,
    strokes: [
      [[0.08, 0.28], [0.08, 1.00]],
      arcPts(0.24, 0.48, 0.16, 0.20, 180, 360, 16),
      [[0.40, 0.48], [0.40, 1.00]],
      arcPts(0.56, 0.48, 0.16, 0.20, 180, 360, 16),
      [[0.72, 0.48], [0.72, 1.00]],
    ],
  };
  g["n"] = {
    w: 0.54,
    strokes: [
      [[0.08, 0.28], [0.08, 1.00]],
      arcPts(0.27, 0.50, 0.19, 0.22, 180, 360, 16),
      [[0.46, 0.50], [0.46, 1.00]],
    ],
  };
  g["o"] = {
    w: 0.52,
    strokes: [arcPts(0.26, 0.64, 0.19, 0.36, 0, 360, 26)],
  };
  g["p"] = {
    w: 0.54,
    strokes: [
      [[0.08, 0.28], [0.08, 1.28]],
      arcPts(0.27, 0.64, 0.19, 0.36, 0, 360, 26),
    ],
  };
  g["q"] = {
    w: 0.54,
    strokes: [
      [[0.46, 0.28], [0.46, 1.28]],
      arcPts(0.27, 0.64, 0.19, 0.36, 0, 360, 26),
    ],
  };
  g["r"] = {
    w: 0.38,
    strokes: [
      [[0.08, 0.28], [0.08, 1.00]],
      arcPts(0.24, 0.48, 0.16, 0.20, 180, 295, 14),
    ],
  };
  g["s"] = {
    w: 0.48,
    strokes: [
      joinCurves([
        cubicPts(0.41, 0.39, 0.38, 0.30, 0.32, 0.28, 0.24, 0.28, 10),
        cubicPts(0.24, 0.28, 0.13, 0.28, 0.07, 0.34, 0.07, 0.44, 10),
        cubicPts(0.07, 0.44, 0.07, 0.60, 0.42, 0.64, 0.42, 0.82, 16),
        cubicPts(0.42, 0.82, 0.42, 0.93, 0.34, 1.00, 0.23, 1.00, 10),
        cubicPts(0.23, 1.00, 0.14, 1.00, 0.08, 0.96, 0.06, 0.88, 10),
      ]),
    ],
  };
  g["t"] = {
    w: 0.38,
    strokes: [
      [[0.16, 0.10], [0.16, 0.86]],
      arcPts(0.26, 0.86, 0.10, 0.14, 70, 180, 12),
      [[0.04, 0.32], [0.31, 0.32]],
    ],
  };
  g["u"] = {
    w: 0.54,
    strokes: [
      [[0.08, 0.28], [0.08, 0.78]],
      arcPts(0.26, 0.78, 0.18, 0.22, 0, 180, 16),
      [[0.44, 0.28], [0.44, 1.00]],
    ],
  };
  g["v"] = {
    w: 0.48,
    strokes: [[[0.05, 0.28], [0.24, 1.00], [0.43, 0.28]]],
  };
  g["w"] = {
    w: 0.72,
    strokes: [[[0.05, 0.28], [0.19, 1.00], [0.36, 0.42], [0.53, 1.00], [0.67, 0.28]]],
  };
  g["x"] = {
    w: 0.48,
    strokes: [
      [[0.06, 0.28], [0.42, 1.00]],
      [[0.42, 0.28], [0.06, 1.00]],
    ],
  };
  g["y"] = {
    w: 0.48,
    strokes: [
      [[0.06, 0.28], [0.24, 1.00]],
      [[0.42, 0.28], [0.15, 1.28]],
    ],
  };
  g["z"] = {
    w: 0.46,
    strokes: [[[0.06, 0.28], [0.40, 0.28], [0.06, 1.00], [0.40, 1.00]]],
  };

  // Symbols & Punctuation
  g["-"] = { w: 0.44, strokes: [[[0.07, 0.52], [0.37, 0.52]]] };
  g["="] = {
    w: 0.50,
    strokes: [
      [[0.08, 0.39], [0.42, 0.39]],
      [[0.08, 0.65], [0.42, 0.65]],
    ],
  };
  g["+"] = {
    w: 0.52,
    strokes: [
      [[0.08, 0.52], [0.44, 0.52]],
      [[0.26, 0.30], [0.26, 0.74]],
    ],
  };
  g["."] = { w: 0.24, strokes: [[[0.12, 0.96], [0.12, 1.00]]] };
  g[","] = { w: 0.24, strokes: [[[0.14, 0.94], [0.08, 1.14]]] };
  g[":"] = {
    w: 0.24,
    strokes: [
      [[0.12, 0.38], [0.12, 0.42]],
      [[0.12, 0.94], [0.12, 0.98]],
    ],
  };
  g["\u00B7"] = { w: 0.32, strokes: [arcPts(0.16, 0.51, 0.045, 0.045, 0, 360, 12)] }; // ·
  g["/"] = { w: 0.44, strokes: [[[0.38, 0.00], [0.06, 1.04]]] };
  g["#"] = {
    w: 0.58,
    strokes: [
      [[0.20, 0.05], [0.14, 0.95]],
      [[0.44, 0.05], [0.38, 0.95]],
      [[0.06, 0.36], [0.52, 0.36]],
      [[0.04, 0.66], [0.50, 0.66]],
    ],
  };
  g["("] = { w: 0.32, strokes: [arcPts(0.32, 0.52, 0.22, 0.56, 118, 242, 18)] };
  g[")"] = { w: 0.32, strokes: [arcPts(0.00, 0.52, 0.22, 0.56, -62, 62, 18)] };
  g["|"] = { w: 0.24, strokes: [[[0.12, -0.04], [0.12, 1.08]]] };
  g[">"] = { w: 0.48, strokes: [[[0.08, 0.20], [0.40, 0.52], [0.08, 0.84]]] };
  g["?"] = {
    w: 0.52,
    strokes: [
      arcPts(0.26, 0.24, 0.19, 0.24, 200, 425, 18),
      [
        [0.26 + 0.19 * Math.cos((65 * Math.PI) / 180), 0.24 + 0.24 * Math.sin((65 * Math.PI) / 180)],
        [0.26, 0.58],
        [0.26, 0.74],
      ],
      [[0.26, 0.96], [0.26, 1.00]],
    ],
  };
  g["_"] = { w: 0.50, strokes: [[[0.04, 1.08], [0.46, 1.08]]] };
  g["%"] = {
    w: 0.68,
    strokes: [
      [[0.56, 0.02], [0.12, 0.98]],
      arcPts(0.18, 0.20, 0.11, 0.16, 0, 360, 18),
      arcPts(0.50, 0.80, 0.11, 0.16, 0, 360, 18),
    ],
  };

  return g;
}

const FONT = buildFont();

function getGlyph(ch: string): GlyphDef {
  return FONT[ch] || FONT["?"];
}

function measureText(text: string, height: number, tracking: number, scaleX = 1): number {
  if (text.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < text.length; i++) {
    total += getGlyph(text[i]).w * height * scaleX;
    if (i < text.length - 1) {
      total += tracking + getKern(text[i], text[i + 1]) * height * scaleX;
    }
  }
  return total;
}

function drawGlyph(
  ch: string,
  xL: number,
  yL: number,
  heightL: number,
  strokeWL: number,
  color: RGB,
  alpha = 1,
  scaleX = 1
): number {
  const def = getGlyph(ch);
  if (def.strokes.length > 0) {
    const scaled: Pt[][] = [];
    for (let i = 0; i < def.strokes.length; i++) {
      const pl = def.strokes[i];
      const outPl: Pt[] = [];
      for (let j = 0; j < pl.length; j++) {
        outPl.push([(xL + pl[j][0] * heightL * scaleX) * SS, (yL + pl[j][1] * heightL) * SS]);
      }
      scaled.push(outPl);
    }
    strokePolylinesScreen(scaled, strokeWL * SS, color, alpha);
  }
  return def.w * heightL * scaleX;
}

function drawText(
  text: string,
  xL: number,
  yL: number,
  heightL: number,
  strokeWL: number,
  color: RGB,
  align: "left" | "center" | "right" = "left",
  trackingL = 0.6,
  alpha = 1,
  scaleX = 1
): void {
  const totalW = measureText(text, heightL, trackingL, scaleX);
  let curX = xL;
  if (align === "center") curX = xL - totalW * 0.5;
  else if (align === "right") curX = xL - totalW;

  for (let i = 0; i < text.length; i++) {
    const adv = drawGlyph(text[i], curX, yL, heightL, strokeWL, color, alpha, scaleX);
    const kern = i < text.length - 1 ? getKern(text[i], text[i + 1]) * heightL * scaleX : 0;
    curX += adv + trackingL + kern;
  }
}

function drawArcText(
  text: string,
  cxL: number,
  cyL: number,
  radiusMidL: number,
  heightL: number,
  strokeWL: number,
  color: RGB,
  centerAngleDeg: number,
  clockwise: boolean,
  trackingL: number
): void {
  const totalW = measureText(text, heightL, trackingL, 1);
  const totalArcRad = totalW / radiusMidL;
  const centerRad = (centerAngleDeg * Math.PI) / 180;
  const dir = clockwise ? 1 : -1;
  let curArc = centerRad - dir * (totalArcRad * 0.5);

  for (let i = 0; i < text.length; i++) {
    const def = getGlyph(text[i]);
    const charW = def.w * heightL;
    const halfCharRad = (charW * 0.5) / radiusMidL;
    const theta = curArc + dir * halfCharRad;

    if (def.strokes.length > 0) {
      const tx = clockwise ? -Math.sin(theta) : Math.sin(theta);
      const ty = clockwise ? Math.cos(theta) : -Math.cos(theta);
      const dx = clockwise ? -Math.cos(theta) : Math.cos(theta);
      const dy = clockwise ? -Math.sin(theta) : Math.sin(theta);

      const anchorX = cxL + Math.cos(theta) * radiusMidL;
      const anchorY = cyL + Math.sin(theta) * radiusMidL;

      const scaled: Pt[][] = [];
      for (let s = 0; s < def.strokes.length; s++) {
        const pl = def.strokes[s];
        const outPl: Pt[] = [];
        for (let j = 0; j < pl.length; j++) {
          const localX = (pl[j][0] - def.w * 0.5) * heightL;
          const localY = (pl[j][1] - 0.5) * heightL;
          const wx = anchorX + tx * localX + dx * localY;
          const wy = anchorY + ty * localX + dy * localY;
          outPl.push([wx * SS, wy * SS]);
        }
        scaled.push(outPl);
      }
      strokePolylinesScreen(scaled, strokeWL * SS, color);
    }

    const kern = i < text.length - 1 ? getKern(text[i], text[i + 1]) * heightL : 0;
    curArc += dir * ((charW + trackingL + kern) / radiusMidL);
  }
}

// ============================================================================
// VISUAL COMPONENTS: SCORE NOTATIONS, LINKS HORIZON, LEDGER, CLUBHOUSE SEAL
// ============================================================================

function drawBirdieCircle(cx: number, cy: number): void {
  // Single bold crimson circle (no outer ghost arc, unmistakable vs Eagle double medallion)
  strokeEllipseArc(cx, cy, 38.0, 36.2, -7, -195, 182, 2.65, PAL.crimson, 1, 64);
  strokeEllipseArc(cx + 0.35, cy - 0.35, 38.2, 36.4, -7, -192, -148, 1.4, PAL.crimson, 0.9, 16);
}

function drawEagleDoubleCircle(cx: number, cy: number): void {
  // Warm gold-ivory trophy medallion fill + concentric burnished brass & crimson double rings
  fillCircle(cx, cy, 43.0, PAL.eagleTint);
  strokeCircle(cx, cy, 43.0, 2.4, PAL.brass);
  strokeCircle(cx, cy, 36.6, 2.65, PAL.crimson);
}

function drawCoastalLinksHorizon(): void {
  // Full-bleed flat-strata lithograph horizon (x: 25..999, y: 168..228) — zero continuous gradients!
  const bx = 25;
  const by = 168;
  const bw = 974;
  const bh = 60;

  // Flat warm Scottish dawn sky
  fillRect(bx, by, bw, bh, PAL.dawnSky);

  const x0 = Math.floor(bx * SS);
  const x1 = Math.ceil((bx + bw) * SS) - 1;
  const y0 = Math.floor((by + 16) * SS);
  const y1 = Math.ceil((by + bh) * SS) - 1;

  for (let py = y0; py <= y1; py++) {
    const ly = (py + 0.5) / SS;
    for (let px = x0; px <= x1; px++) {
      const lx = (px + 0.5) / SS;
      const u = (lx - bx) / bw;

      let r = PAL.dawnSky[0];
      let g = PAL.dawnSky[1];
      let b = PAL.dawnSky[2];

      // Flat Stratum 1: Far coastal headland ridge (#1B4332)
      const dune1Y =
        197.5 -
        6.2 * Math.sin(u * Math.PI * 2.15 + 0.32) -
        3.6 * Math.cos(u * Math.PI * 4.6 - 0.55) -
        2.4 * Math.sin(u * Math.PI * 1.1);
      const c1 = clamp(0.5 - (dune1Y - ly) * SS, 0, 1);
      if (c1 > 0) {
        r = r * (1 - c1) + PAL.pineMid[0] * c1;
        g = g * (1 - c1) + PAL.pineMid[1] * c1;
        b = b * (1 - c1) + PAL.pineMid[2] * c1;
      }

      // Flat Stratum 2: Mid rolling links fairway (#2D6A4F)
      const dune2Y =
        205.5 +
        4.2 * Math.sin(u * Math.PI * 2.85 - 0.8) -
        3.8 * Math.cos(u * Math.PI * 1.6 + 0.4);
      const c2 = clamp(0.5 - (dune2Y - ly) * SS, 0, 1);
      if (c2 > 0) {
        r = r * (1 - c2) + PAL.fairway[0] * c2;
        g = g * (1 - c2) + PAL.fairway[1] * c2;
        b = b * (1 - c2) + PAL.fairway[2] * c2;
      }

      // Flat Stratum 3: Foreground 10th putting green (#40916C) with crisp flat mowing collar
      const greenCenter = 0.83;
      const greenSpan = (u - greenCenter) / 0.24;
      const greenMound = greenSpan * greenSpan < 1.4 ? 15.2 * Math.exp(-greenSpan * greenSpan * 2.1) : 0;
      const leftApron = 221.5 - 4.2 * Math.exp(-((u - 0.23) * (u - 0.23)) / 0.03);
      const greenY = Math.min(leftApron, 218.0 - greenMound);

      const cCollar = clamp(0.5 - (greenY - ly) * SS, 0, 1);
      if (cCollar > 0) {
        r = r * (1 - cCollar) + PAL.greenCollar[0] * cCollar;
        g = g * (1 - cCollar) + PAL.greenCollar[1] * cCollar;
        b = b * (1 - cCollar) + PAL.greenCollar[2] * cCollar;
      }
      const cBody = clamp(0.5 - (greenY + 2.0 - ly) * SS, 0, 1);
      if (cBody > 0) {
        r = r * (1 - cBody) + PAL.puttingGreen[0] * cBody;
        g = g * (1 - cBody) + PAL.puttingGreen[1] * cBody;
        b = b * (1 - cBody) + PAL.puttingGreen[2] * cBody;
      }

      // Crisp flat two-tone pot bunker nestled beside 10th green shoulder
      const bkx = (lx - 728) / 28;
      const bky = (ly - 214.0) / 4.3;
      const bkDist = (Math.hypot(bkx, bky) - 1) * 4.3 * SS;
      const cbk = clamp(0.5 - bkDist, 0, 1);
      if (cbk > 0) {
        const isLip = ly < 212.8;
        const sr = isLip ? PAL.bunkerLip[0] : PAL.bunkerSand[0];
        const sg = isLip ? PAL.bunkerLip[1] : PAL.bunkerSand[1];
        const sb = isLip ? PAL.bunkerLip[2] : PAL.bunkerSand[2];
        r = r * (1 - cbk) + sr * cbk;
        g = g * (1 - cbk) + sg * cbk;
        b = b * (1 - cbk) + sb * cbk;
      }

      const idx = (py * BUF_W + px) * 3;
      hiBuf[idx] = Math.round(r);
      hiBuf[idx + 1] = Math.round(g);
      hiBuf[idx + 2] = Math.round(b);
    }
  }

  // 10th-hole cup on putting green
  const pinX = 852;
  const cupY = 212.5;
  strokeEllipseArc(pinX, cupY, 6.0, 2.0, 0, 0, 360, 1.5, PAL.ivory, 0.9, 28);
  strokeEllipseArc(pinX, cupY, 4.3, 1.25, 0, 0, 360, 2.2, PAL.augustaPine, 1, 24);

  // Pennant flag flying right with Wisp |> emblem
  const flagPts: Pt[] = [
    [pinX + 1.0, 176.5],
    [pinX + 58.0, 187.0],
    [pinX + 1.0, 197.5],
  ];
  fillPolygon(flagPts, PAL.crimson);
  strokePolylinesScreen(
    [
      [
        [(pinX + 1.0) * SS, 176.5 * SS],
        [(pinX + 58.0) * SS, 187.0 * SS],
        [(pinX + 1.0) * SS, 197.5 * SS],
      ],
    ],
    1.35 * SS,
    PAL.brassGold
  );
  drawText("|>", pinX + 12.5, 181.8, 10.4, 1.75, PAL.ivory, "left", 1.2);

  // Crisp flagstick & brass finial
  drawLine(pinX + 0.8, cupY, pinX + 0.8, 175.5, 1.6, PAL.augustaPine, 0.55);
  drawLine(pinX, cupY, pinX, 175.5, 1.9, PAL.ivory);
  fillCircle(pinX, 174.5, 2.4, PAL.brass);

  // Top & bottom full-bleed brass sills
  drawLine(bx, by, bx + bw, by, 1.6, PAL.brass);
  drawLine(bx, by + bh, bx + bw, by + bh, 2.0, PAL.brass);
}

function drawFairwayYardageBar(bx: number, by: number, par: number, bytes: number, eagle: boolean): void {
  const maxBarW = 172; // 0..600B common course yardage scale
  const scale = maxBarW / 600;
  const parW = Math.max(12, par * scale);
  const bytesW = Math.max(8, bytes * scale);
  const bh = 8.0;

  // Faint 600B full-scale reference baseline + end tick
  drawLine(bx, by + bh * 0.5, bx + maxBarW, by + bh * 0.5, 1.1, PAL.trackSand);
  drawLine(bx + maxBarW, by + 1.5, bx + maxBarW, by + bh - 1.5, 1.1, PAL.hairline);

  // Saved-yardage sage track [0 .. parW] (shows bytes..par under-par savings on right)
  fillRoundedRect(bx, by, parW, bh, 3.2, PAL.savedSage);
  strokeRoundedRect(bx, by, parW, bh, 3.2, 0.9, PAL.savedBorder);

  // Bytes-spent stroke bar [0 .. bytesW] (gold on Eagles, deep fairway emerald on Birdies)
  fillRoundedRect(bx, by, bytesW, bh, 3.2, eagle ? PAL.brass : PAL.fairwayDark);

  // Crisp Hole Par pin-tick marker at parW
  const pinX = bx + parW;
  drawLine(pinX, by - 2.2, pinX, by + bh + 2.0, 1.8, PAL.augustaPine);
  drawDiamond(pinX, by - 2.5, 2.2, 2.2, PAL.brass);
}

function drawScoreColumn(
  cx0: number,
  sectionTitle: string,
  holesRangeLabel: string,
  holesSlice: ReadonlyArray<HoleRecord>,
  subTag: string,
  subPar: string,
  subDelta: string,
  subBytes: string
): void {
  const colW = 452;
  const headerY = 264;
  const headerH = 32;
  const rowStart = 296;
  const rowH = 104;
  const subY = rowStart + 5 * rowH; // 816
  const subH = 56;                  // ends at 872

  // Clean section header strip (y: 236..260 — no redundant 5/5 pills)
  drawDiamond(cx0 + 6, 248, 4.4, 4.4, PAL.brass);
  drawText(sectionTitle, cx0 + 18, 240.5, 15.0, 2.15, PAL.augustaPine, "left", 1.8, 1, 1.04);
  drawText(holesRangeLabel, cx0 + colW - 4, 242.5, 11.5, 1.5, PAL.slatePine, "right", 1.4);

  // Table header bar (y: 264..296)
  fillRoundedRect(cx0, headerY, colW, headerH, 7, PAL.pineMid, 1, true, false);
  drawLine(cx0, headerY + headerH, cx0 + colW, headerY + headerH, 1.6, PAL.brass);

  drawText("HOLE", cx0 + 26, headerY + 10.5, 11.0, 1.5, PAL.brassGold, "center", 1.3);
  drawText("PROBLEM", cx0 + 62, headerY + 10.5, 11.0, 1.5, PAL.brassGold, "left", 1.3);
  drawText("PAR", cx0 + 296, headerY + 10.5, 11.0, 1.5, PAL.brassGold, "center", 1.3);
  drawText("BYTES", cx0 + 398, headerY + 10.5, 11.0, 1.5, PAL.brassGold, "center", 1.3);

  // 5 Spacious 104px Hole rows
  for (let i = 0; i < 5; i++) {
    const h = holesSlice[i];
    const ry = rowStart + i * rowH;
    const midY = ry + rowH * 0.5;
    const bg = i % 2 === 0 ? PAL.ivory : PAL.ledgerSand;

    fillRect(cx0, ry, colW, rowH, bg);
    fillRect(cx0 + 344, ry, 108, rowH, i % 2 === 0 ? PAL.ledgerSand : PAL.ivory, 0.55);

    // Vertical column hairlines
    drawLine(cx0 + 52, ry, cx0 + 52, ry + rowH, 1.0, PAL.hairline);
    drawLine(cx0 + 248, ry, cx0 + 248, ry + rowH, 1.0, PAL.hairline);
    drawLine(cx0 + 344, ry, cx0 + 344, ry + rowH, 1.0, PAL.hairline);

    // Horizontal row separator
    drawLine(cx0, ry + rowH, cx0 + colW, ry + rowH, 1.1, PAL.hairline);

    // Hole badge (Augusta pine disk with burnished brass ring)
    fillCircle(cx0 + 26, midY, 17.5, PAL.augustaPine);
    strokeCircle(cx0 + 26, midY, 17.5, 1.6, PAL.brass);
    drawText(String(h.hole), cx0 + 26, midY - 8.0, 16.0, 2.25, PAL.ivory, "center", 0.5);

    // Enlarged bold slug + crisp unclipped title + truthful 0..600B fairway stroke bar
    drawText(h.slug, cx0 + 62, ry + 13.5, 22.0, 3.05, PAL.darkForest, "left", 0.8);
    drawText(h.title, cx0 + 62, ry + 45.5, 13.5, 1.72, PAL.slatePine, "left", 0.4);
    drawFairwayYardageBar(cx0 + 62, ry + 75.5, h.par, h.bytes, h.eagle);

    // Enlarged Par & net delta / percentage
    drawText(String(h.par), cx0 + 296, ry + 24.5, 19.5, 2.55, PAL.pineMid, "center", 0.6);
    drawText(`${h.delta} (${h.pct})`, cx0 + 296, ry + 57.5, 12.5, 1.62, PAL.fairway, "center", 0.25);

    // Giant Byte Numeral inside crisp Birdie circle or Trophy Eagle double medallion
    const scoreX = cx0 + 398;
    if (h.eagle) {
      drawEagleDoubleCircle(scoreX, midY);
    } else {
      drawBirdieCircle(scoreX, midY);
    }
    drawText(String(h.bytes), scoreX, midY - 15.5, 31.0, 4.2, PAL.darkForest, "center", 0.7, 1, 0.96);
  }

  // Column-Aligned Subtotal Bar (y: 816..872)
  fillRoundedRect(cx0, subY, colW, subH, 7, PAL.subtotalSand, 1, false, true);
  fillRoundedRect(cx0 + 344, subY, 108, subH, 7, PAL.subtotalGold, 1, false, true);
  fillRect(cx0 + 344, subY, 12, subH, PAL.subtotalGold);

  fillRoundedRect(cx0, subY, 92, subH, 7, PAL.augustaPine, 1, false, true);
  fillRect(cx0 + 82, subY, 10, subH, PAL.augustaPine);

  drawLine(cx0 + 92, subY, cx0 + 92, subY + subH, 1.6, PAL.brass);
  drawLine(cx0 + 248, subY, cx0 + 248, subY + subH, 1.1, PAL.hairline);
  drawLine(cx0 + 344, subY, cx0 + 344, subY + subH, 1.3, PAL.brass);
  drawLine(cx0, subY, cx0 + colW, subY, 1.6, PAL.brass);

  drawText(subTag, cx0 + 46, subY + 18.0, 20.0, 2.75, PAL.brassGold, "center", 1.8);
  drawText("5/5 SOLVED", cx0 + 170, subY + 21.5, 13.0, 1.72, PAL.pineMid, "center", 1.1);

  drawText(subPar, cx0 + 296, subY + 10.5, 17.0, 2.25, PAL.darkForest, "center", 0.5);
  drawText(subDelta, cx0 + 296, subY + 33.5, 12.2, 1.6, PAL.fairway, "center", 0.4);

  drawText(subBytes, cx0 + 398, subY + 15.0, 26.0, 3.6, PAL.darkForest, "center", 0.7);

  // Crisp outer ledger border wrapping header + 5 rows + subtotal bar
  strokeRoundedRect(cx0, headerY, colW, subY + subH - headerY, 7, 1.6, PAL.brass);
}

function drawClubhouseSeal(cx: number, cy: number): void {
  // Rosette scalloped brass edge (32 notches around r = 47.2)
  const teeth = 32;
  for (let i = 0; i < teeth; i++) {
    const a = (i * Math.PI * 2) / teeth;
    const tx = cx + Math.cos(a) * 47.2;
    const ty = cy + Math.sin(a) * 47.2;
    fillCircle(tx, ty, 3.1, PAL.brass);
  }

  fillCircle(cx, cy, 47.0, PAL.augustaPine);
  strokeCircle(cx, cy, 45.2, 1.8, PAL.brass);
  strokeCircle(cx, cy, 30.0, 1.3, PAL.brass);

  // Enlarged curved attestation ring text with generous angular tracking
  drawArcText("WISP 0.1", cx, cy, 37.6, 8.6, 1.28, PAL.brassGold, -90, true, 2.2);
  drawArcText("ATTESTED", cx, cy, 37.6, 8.4, 1.24, PAL.ivory, 90, false, 2.2);

  // Side brass diamonds at 9 o'clock & 3 o'clock
  drawDiamond(cx - 37.6, cy, 2.5, 2.5, PAL.brass);
  drawDiamond(cx + 37.6, cy, 2.5, 2.5, PAL.brass);

  // Inner enamel medallion
  fillCircle(cx, cy, 28.0, PAL.pineSub);
  strokeCircle(cx, cy, 25.6, 1.3, PAL.crimson);

  // Top & bottom micro brass accents + bold 19px Wisp "|> ?" emblem
  drawDiamond(cx, cy - 17.2, 2.3, 2.3, PAL.brassGold);
  drawText("|> ?", cx, cy - 9.5, 19.0, 2.65, PAL.ivory, "center", 1.1);
  drawDiamond(cx, cy + 17.2, 2.3, 2.3, PAL.brassGold);
}

function renderCard(): void {
  // Unified Plaque Chassis: Augusta Pine Crown & Plinth (#0F2E22)
  fillCanvas(PAL.augustaPine);
  strokeRoundedRect(16, 16, 992, 992, 20, 1.0, PAL.brassMuted);

  // Stratum 3 Background: Warm Archival Ivory Ledger (x:25..999, y:228..884)
  fillRect(25, 228, 974, 656, PAL.ivory);

  // ==========================================================================
  // STRATUM 1: DARK AUGUSTA PINE CROWN (y: 24..168 — zero nested floating boxes)
  // ==========================================================================
  drawDiamond(53, 50, 4.6, 4.6, PAL.brass);
  drawText("THE WISP OPEN", 67, 40, 19.5, 2.55, PAL.brassGold, "left", 3.8, 1, 1.05);

  // Monumental optically-kerned ivory hero golfer name
  drawText("FAIRWAY-WISP", 48, 70, 50.0, 6.7, PAL.ivory, "left", 2.6, 1, 1.1);

  drawText(
    "WISP 0.1  \u00B7  10/10 HOLES SOLVED  \u00B7  PAR 3,540",
    50,
    136,
    13.5,
    1.75,
    PAL.mistText,
    "left",
    1.4
  );

  // Clean vertical brass divider rule (x = 640) framing primary hero score
  drawLine(640, 42, 640, 152, 1.6, PAL.brass);
  drawDiamond(640, 42, 3.6, 3.6, PAL.brass);
  drawDiamond(640, 152, 3.6, 3.6, PAL.brass);

  const heroCX = 818;
  drawText("OFFICIAL ROUND TOTAL", heroCX, 41, 11.5, 1.5, PAL.brassGold, "center", 2.2);
  drawText("2,350 BYTES", heroCX, 66, 38.0, 5.0, PAL.ivory, "center", 1.5, 1, 1.02);
  drawText("-1,190 UNDER PAR", heroCX, 125, 17.5, 2.35, PAL.mintHighlight, "center", 1.5, 1, 1.03);

  // ==========================================================================
  // STRATUM 2: FULL-BLEED FLAT-STRATA COASTAL LINKS HORIZON (y: 168..228)
  // ==========================================================================
  drawCoastalLinksHorizon();

  // ==========================================================================
  // STRATUM 3: SPLIT TWO-COLUMN SCORECARD LEDGER (y: 228..884)
  // ==========================================================================
  drawScoreColumn(
    44,
    "FRONT 5  \u00B7  OUT",
    "HOLES 1 - 5",
    HOLES.slice(0, 5),
    "OUT",
    "1,287",
    "-433",
    "854"
  );

  // Center burnished brass divider rule (x = 512)
  drawLine(512, 240, 512, 870, 1.6, PAL.brass);
  drawDiamond(512, 240, 3.8, 3.8, PAL.brass);
  drawDiamond(512, 556, 3.8, 3.8, PAL.brass);
  drawDiamond(512, 870, 3.8, 3.8, PAL.brass);

  drawScoreColumn(
    528,
    "BACK 5  \u00B7  IN",
    "HOLES 6 - 10",
    HOLES.slice(5, 10),
    "IN",
    "2,253",
    "-757",
    "1,496"
  );

  // ==========================================================================
  // STRATUM 4: CLEAN DARK PINE PLINTH & ENLARGED CLUBHOUSE SEAL (y: 884..1000)
  // ==========================================================================
  drawLine(25, 884, 999, 884, 2.0, PAL.brass);

  // Bold zero-redundancy rollup equation across plinth (centered at x = 448)
  const eq1 = "OUT 854  +  IN 1,496  =  ";
  const eq2 = "2,350 BYTES";
  const eq3 = "  (-1,190)";
  const eqH = 22.5;
  const eqStroke = 3.05;
  const eqTrack = 1.0;
  const w1 = measureText(eq1, eqH, eqTrack, 1.02);
  const w2 = measureText(eq2, eqH, eqTrack, 1.02);
  const w3 = measureText(eq3, eqH, eqTrack, 1.02);
  const eqStart = 448 - (w1 + w2 + w3) * 0.5;

  drawText(eq1, eqStart, 905, eqH, eqStroke, PAL.brassGold, "left", eqTrack, 1, 1.02);
  drawText(eq2, eqStart + w1, 905, eqH, eqStroke, PAL.ivory, "left", eqTrack, 1, 1.02);
  drawText(eq3, eqStart + w1 + w2, 905, eqH, eqStroke, PAL.mintHighlight, "left", eqTrack, 1, 1.02);

  drawLine(68, 943, 828, 943, 1.0, PAL.brassMuted);

  // Crisp 13px visual key using drawn vector mini-icons (centered around x = 448)
  const legY = 960;
  const iconCY = 966.5;

  // 1) Mini Birdie single crimson ring + label
  strokeCircle(162, iconCY, 7.2, 2.1, PAL.crimson);
  drawText("BIRDIE (8)", 177, legY, 13.0, 1.72, PAL.ivory, "left", 1.0);

  drawDiamond(282, iconCY, 2.6, 2.6, PAL.brass);

  // 2) Mini Eagle brass+crimson double ring + label
  strokeCircle(312, iconCY, 8.2, 1.7, PAL.brass);
  strokeCircle(312, iconCY, 5.3, 1.9, PAL.crimson);
  drawText("EAGLE (2)", 328, legY, 13.0, 1.72, PAL.ivory, "left", 1.0);

  drawDiamond(430, iconCY, 2.6, 2.6, PAL.brass);

  // 3) Mini Fairway Stroke-vs-Par Bar + label
  fillRoundedRect(454, iconCY - 4.0, 42, 8.0, 3.0, PAL.savedSage);
  fillRoundedRect(454, iconCY - 4.0, 25, 8.0, 3.0, PAL.puttingGreen);
  drawLine(496, iconCY - 5.8, 496, iconCY + 5.8, 1.8, PAL.brass);
  drawText("BYTES VS PAR (0-600B)", 508, legY, 13.0, 1.72, PAL.brassGold, "left", 1.0);

  // Enlarged Right Clubhouse Attestation Seal
  drawClubhouseSeal(924, 942);

  // Master Cohesive Burnished Brass Outer Plaque Frame (x:24..1000, y:24..1000, r:16)
  strokeRoundedRect(24, 24, 976, 976, 16, 2.4, PAL.brass);
}

// ============================================================================
// 2x2 BOX DOWNSAMPLE (2048x2048 -> 1024x1024) & 5-FILTER ADAPTIVE PNG ENCODER
// ============================================================================

function downsample2x2(): Uint8Array {
  const out = new Uint8Array(LOGICAL_W * LOGICAL_H * 3);
  const rowStride = BUF_W * 3;
  let dst = 0;

  for (let y = 0; y < LOGICAL_H; y++) {
    const r0 = y * 2 * rowStride;
    const r1 = r0 + rowStride;
    for (let x = 0; x < LOGICAL_W; x++) {
      const c0 = x * 6;
      const c1 = c0 + 3;
      out[dst] = (hiBuf[r0 + c0] + hiBuf[r0 + c1] + hiBuf[r1 + c0] + hiBuf[r1 + c1] + 2) >> 2;
      out[dst + 1] = (hiBuf[r0 + c0 + 1] + hiBuf[r0 + c1 + 1] + hiBuf[r1 + c0 + 1] + hiBuf[r1 + c1 + 1] + 2) >> 2;
      out[dst + 2] = (hiBuf[r0 + c0 + 2] + hiBuf[r0 + c1 + 2] + hiBuf[r1 + c0 + 2] + hiBuf[r1 + c1 + 2] + 2) >> 2;
      dst += 3;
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

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32BE(buf: Uint8Array, offset: number, val: number): void {
  buf[offset] = (val >>> 24) & 0xff;
  buf[offset + 1] = (val >>> 16) & 0xff;
  buf[offset + 2] = (val >>> 8) & 0xff;
  buf[offset + 3] = val & 0xff;
}

function makeChunk(typeAscii: string, data: Uint8Array): Uint8Array {
  const chunk = Buffer.allocUnsafe(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = typeAscii.charCodeAt(i) & 0xff;
  }
  for (let i = 0; i < data.length; i++) {
    chunk[8 + i] = data[i];
  }
  const crcSlice = chunk.subarray(4, 8 + data.length);
  writeU32BE(chunk, 8 + data.length, crc32(crcSlice));
  return chunk;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = p >= a ? p - a : a - p;
  const pb = p >= b ? p - b : b - p;
  const pc = p >= c ? p - c : c - p;
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function buildFilteredStream(rgb: Uint8Array, width: number, height: number, fixedFilter: number): Uint8Array {
  const bpp = 3;
  const stride = width * bpp;
  const out = Buffer.allocUnsafe(height * (1 + stride));

  if (fixedFilter >= 0) {
    for (let y = 0; y < height; y++) {
      const rowOff = y * stride;
      const prevOff = (y - 1) * stride;
      const dstOff = y * (1 + stride);
      out[dstOff] = fixedFilter;
      for (let i = 0; i < stride; i++) {
        const cur = rgb[rowOff + i];
        const left = i >= bpp ? rgb[rowOff + i - bpp] : 0;
        const up = y > 0 ? rgb[prevOff + i] : 0;
        const upLeft = y > 0 && i >= bpp ? rgb[prevOff + i - bpp] : 0;
        if (fixedFilter === 0) out[dstOff + 1 + i] = cur;
        else if (fixedFilter === 1) out[dstOff + 1 + i] = (cur - left) & 0xff;
        else if (fixedFilter === 2) out[dstOff + 1 + i] = (cur - up) & 0xff;
        else if (fixedFilter === 3) out[dstOff + 1 + i] = (cur - ((left + up) >> 1)) & 0xff;
        else out[dstOff + 1 + i] = (cur - paethPredictor(left, up, upLeft)) & 0xff;
      }
    }
    return out;
  }

  const cand0 = new Uint8Array(stride);
  const cand1 = new Uint8Array(stride);
  const cand2 = new Uint8Array(stride);
  const cand3 = new Uint8Array(stride);
  const cand4 = new Uint8Array(stride);
  const cands = [cand0, cand1, cand2, cand3, cand4];

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    let s4 = 0;

    for (let i = 0; i < stride; i++) {
      const cur = rgb[rowOff + i];
      const left = i >= bpp ? rgb[rowOff + i - bpp] : 0;
      const up = y > 0 ? rgb[prevOff + i] : 0;
      const upLeft = y > 0 && i >= bpp ? rgb[prevOff + i - bpp] : 0;

      const v0 = cur;
      const v1 = (cur - left) & 0xff;
      const v2 = (cur - up) & 0xff;
      const v3 = (cur - ((left + up) >> 1)) & 0xff;
      const v4 = (cur - paethPredictor(left, up, upLeft)) & 0xff;

      cand0[i] = v0;
      cand1[i] = v1;
      cand2[i] = v2;
      cand3[i] = v3;
      cand4[i] = v4;

      s0 += v0 < 128 ? v0 : 256 - v0;
      s1 += v1 < 128 ? v1 : 256 - v1;
      s2 += v2 < 128 ? v2 : 256 - v2;
      s3 += v3 < 128 ? v3 : 256 - v3;
      s4 += v4 < 128 ? v4 : 256 - v4;
    }

    const scores = [s0, s1, s2, s3, s4];
    let bestFilter = 0;
    let bestScore = scores[0];
    for (let f = 1; f < 5; f++) {
      if (scores[f] < bestScore) {
        bestScore = scores[f];
        bestFilter = f;
      }
    }

    if (fixedFilter === -2) {
      // Zero-run & repeat maximizing filter heuristic for flat-strata vector art
      let bestRuns = -1;
      const order = [2, 1, 4, 0, 3];
      for (let oi = 0; oi < 5; oi++) {
        const f = order[oi];
        const arr = cands[f];
        let runs = 0;
        let prev = -1;
        for (let i = 0; i < stride; i++) {
          const v = arr[i];
          if (v === 0) runs += 2;
          else if (v === prev) runs += 1;
          prev = v;
        }
        if (runs > bestRuns) {
          bestRuns = runs;
          bestFilter = f;
        }
      }
    }

    const dstOff = y * (1 + stride);
    out[dstOff] = bestFilter;
    const chosen = cands[bestFilter];
    for (let i = 0; i < stride; i++) {
      out[dstOff + 1 + i] = chosen[i];
    }
  }
  return out;
}

function encodePngAdaptive(rgb: Uint8Array, width: number, height: number): Uint8Array {
  // Benchmark lossless 8-bit RGB (colorType = 2) filter modes & zlib strategies to pick minimum byte stream
  const filterModes = [0, 1, 2, 4, -1, -2];
  let bestCompressed: Uint8Array | null = null;

  for (let m = 0; m < filterModes.length; m++) {
    const raw = buildFilteredStream(rgb, width, height, filterModes[m]);
    const cDef: Uint8Array = zlib.deflateSync(raw, { level: 9, memLevel: 9, strategy: 0 });
    if (bestCompressed === null || cDef.length < bestCompressed.length) {
      bestCompressed = cDef;
    }
    if (filterModes[m] < 0) {
      const cRle: Uint8Array = zlib.deflateSync(raw, { level: 9, memLevel: 9, strategy: 3 });
      if (cRle.length < bestCompressed.length) {
        bestCompressed = cRle;
      }
    }
  }

  const compressed = bestCompressed as Uint8Array;

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  writeU32BE(ihdr, 0, width);
  writeU32BE(ihdr, 4, height);
  ihdr[8] = 8;  // 8-bit
  ihdr[9] = 2;  // Truecolor RGB (colorType = 2)
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const png = Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", new Uint8Array(0)),
  ]);

  if (width !== 1024 || height !== 1024 || png.length > 1048576) {
    throw new Error("PNG gate constraint failed");
  }
  return png;
}

function main(): void {
  renderCard();
  const rgb = downsample2x2();
  const png = encodePngAdaptive(rgb, LOGICAL_W, LOGICAL_H);

  const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

main();
