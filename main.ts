import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ============================================================================
// 2x2 Supersampled Editorial Vector & Shading Engine (2048x2048 -> 1024x1024)
// ============================================================================

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2;
const W = OUT_W * SS;
const H = OUT_H * SS;

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface GradStop {
  t: number;
  color: RGB;
}

interface SolidPaint {
  kind: "solid";
  color: RGB;
  alpha?: number;
}

interface LinearPaint {
  kind: "linear";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  stops: GradStop[];
  alpha?: number;
}

interface RadialPaint {
  kind: "radial";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot?: number;
  stops: GradStop[];
  alpha?: number;
}

type Paint = SolidPaint | LinearPaint | RadialPaint;

type Pt = [number, number];

interface FluffBall {
  x: number;
  y: number;
  r: number;
}

function hex(c: string): RGB {
  const s = c.startsWith("#") ? c.slice(1) : c;
  const n = parseInt(s, 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255,
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function solid(c: string | RGB, alpha = 1): SolidPaint {
  return { kind: "solid", color: typeof c === "string" ? hex(c) : c, alpha };
}

function linearGrad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Array<[number, string | RGB]>,
  alpha = 1
): LinearPaint {
  return {
    kind: "linear",
    x0,
    y0,
    x1,
    y1,
    stops: stops.map(([t, col]) => ({
      t,
      color: typeof col === "string" ? hex(col) : col,
    })),
    alpha,
  };
}

function radialGrad(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: Array<[number, string | RGB]>,
  rot = 0,
  alpha = 1
): RadialPaint {
  return {
    kind: "radial",
    cx,
    cy,
    rx,
    ry,
    rot,
    stops: stops.map(([t, col]) => ({
      t,
      color: typeof col === "string" ? hex(col) : col,
    })),
    alpha,
  };
}

const INK = hex("#281912");

// Supersampled RGB canvas and reusable buffers (zero inner-loop allocations)
const canvas = new Uint8Array(W * H * 3);
const clipBuf = new Uint8Array(W * H);
let clipActive = false;
let clipMinY = 0;
let clipMaxY = -1;

const strokeStamp = new Int32Array(W * H);
let strokeIdCounter = 1;

const LUT_SIZE = 512;
const lutR = new Uint8Array(LUT_SIZE);
const lutG = new Uint8Array(LUT_SIZE);
const lutB = new Uint8Array(LUT_SIZE);

function buildGradLut(stops: GradStop[]): void {
  const n = stops.length;
  if (n === 0) {
    lutR.fill(0);
    lutG.fill(0);
    lutB.fill(0);
    return;
  }
  if (n === 1) {
    lutR.fill(stops[0].color.r);
    lutG.fill(stops[0].color.g);
    lutB.fill(stops[0].color.b);
    return;
  }
  let seg = 0;
  for (let i = 0; i < LUT_SIZE; i++) {
    const t = i / (LUT_SIZE - 1);
    while (seg < n - 2 && t > stops[seg + 1].t) {
      seg++;
    }
    const s0 = stops[seg];
    const s1 = stops[seg + 1];
    const span = s1.t - s0.t;
    const u = span > 1e-6 ? clamp((t - s0.t) / span, 0, 1) : 0;
    lutR[i] = (s0.color.r + (s1.color.r - s0.color.r) * u + 0.5) | 0;
    lutG[i] = (s0.color.g + (s1.color.g - s0.color.g) * u + 0.5) | 0;
    lutB[i] = (s0.color.b + (s1.color.b - s0.color.b) * u + 0.5) | 0;
  }
}

class PathBuilder {
  subpaths: Pt[][] = [];
  private curr: Pt[] = [];

  moveTo(x: number, y: number): this {
    if (this.curr.length > 0) {
      this.subpaths.push(this.curr);
    }
    this.curr = [[x, y]];
    return this;
  }

  lineTo(x: number, y: number): this {
    if (this.curr.length === 0) {
      this.curr = [[x, y]];
    } else {
      this.curr.push([x, y]);
    }
    return this;
  }

  quadTo(cx: number, cy: number, x: number, y: number): this {
    if (this.curr.length === 0) {
      this.moveTo(cx, cy);
    }
    const [x0, y0] = this.curr[this.curr.length - 1];
    const approx = Math.hypot(cx - x0, cy - y0) + Math.hypot(x - cx, y - cy);
    const steps = Math.max(10, Math.ceil(approx / 1.8));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x;
      const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y;
      this.curr.push([px, py]);
    }
    return this;
  }

  cubicTo(
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    x: number,
    y: number
  ): this {
    if (this.curr.length === 0) {
      this.moveTo(c1x, c1y);
    }
    const [x0, y0] = this.curr[this.curr.length - 1];
    const approx =
      Math.hypot(c1x - x0, c1y - y0) +
      Math.hypot(c2x - c1x, c2y - c1y) +
      Math.hypot(x - c2x, y - c2y);
    const steps = Math.max(14, Math.ceil(approx / 1.8));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const px =
        mt2 * mt * x0 + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * x;
      const py =
        mt2 * mt * y0 + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * y;
      this.curr.push([px, py]);
    }
    return this;
  }

  arc(
    cx: number,
    cy: number,
    r: number,
    a0: number,
    a1: number,
    ccw = false
  ): this {
    let delta = a1 - a0;
    if (!ccw && delta < 0) {
      while (delta < 0) delta += Math.PI * 2;
    } else if (ccw && delta > 0) {
      while (delta > 0) delta -= Math.PI * 2;
    }
    const steps = Math.max(12, Math.ceil((Math.abs(delta) * r) / 1.6));
    for (let i = 0; i <= steps; i++) {
      const a = a0 + (delta * i) / steps;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      this.curr.push([px, py]);
    }
    return this;
  }

  close(): this {
    if (this.curr.length > 1) {
      const [fx, fy] = this.curr[0];
      const [lx, ly] = this.curr[this.curr.length - 1];
      if (Math.hypot(fx - lx, fy - ly) > 1e-4) {
        this.curr.push([fx, fy]);
      }
      this.subpaths.push(this.curr);
      this.curr = [];
    }
    return this;
  }

  finish(): Pt[][] {
    if (this.curr.length > 0) {
      this.subpaths.push(this.curr);
      this.curr = [];
    }
    return this.subpaths;
  }

  mapPoints(fn: (x: number, y: number) => Pt): PathBuilder {
    this.finish();
    const out = new PathBuilder();
    out.subpaths = this.subpaths.map((sp) => sp.map(([x, y]) => fn(x, y)));
    return out;
  }
}

function rectPath(x: number, y: number, w: number, h: number): PathBuilder {
  return new PathBuilder()
    .moveTo(x, y)
    .lineTo(x + w, y)
    .lineTo(x + w, y + h)
    .lineTo(x, y + h)
    .close();
}

function roundRectPath(
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): PathBuilder {
  const cr = Math.min(r, w * 0.5, h * 0.5);
  const k = 0.55228475 * cr;
  return new PathBuilder()
    .moveTo(x + cr, y)
    .lineTo(x + w - cr, y)
    .cubicTo(x + w - cr + k, y, x + w, y + cr - k, x + w, y + cr)
    .lineTo(x + w, y + h - cr)
    .cubicTo(x + w, y + h - cr + k, x + w - cr + k, y + h, x + w - cr, y + h)
    .lineTo(x + cr, y + h)
    .cubicTo(x + cr - k, y + h, x, y + h - cr + k, x, y + h - cr)
    .lineTo(x, y + cr)
    .cubicTo(x, y + cr - k, x + cr - k, y, x + cr, y)
    .close();
}

function ellipsePath(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot = 0
): PathBuilder {
  const p = new PathBuilder();
  const steps = Math.max(32, Math.ceil((Math.max(rx, ry) * Math.PI * 2) / 2.2));
  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const lx = Math.cos(a) * rx;
    const ly = Math.sin(a) * ry;
    const px = cx + lx * cosR - ly * sinR;
    const py = cy + lx * sinR + ly * cosR;
    if (i === 0) p.moveTo(px, py);
    else p.lineTo(px, py);
  }
  return p.close();
}

function circlePath(cx: number, cy: number, r: number): PathBuilder {
  return ellipsePath(cx, cy, r, r, 0);
}

function polyPath(pts: Pt[], closed = true): PathBuilder {
  const p = new PathBuilder();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) p.moveTo(pts[i][0], pts[i][1]);
    else p.lineTo(pts[i][0], pts[i][1]);
  }
  if (closed) p.close();
  return p;
}

interface Edge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dir: number;
  invSlope: number;
}

const xInts = new Float64Array(512);
const dirInts = new Int8Array(512);

function buildEdges(path: PathBuilder): {
  edges: Edge[];
  minY: number;
  maxY: number;
} {
  const subs = path.finish();
  const edges: Edge[] = [];
  let minY = H;
  let maxY = -1;

  for (let s = 0; s < subs.length; s++) {
    const sp = subs[s];
    const n = sp.length;
    if (n < 3) continue;
    for (let i = 0; i < n; i++) {
      const p0 = sp[i];
      const p1 = sp[(i + 1) % n];
      const ax = p0[0] * SS;
      const ay = p0[1] * SS;
      const bx = p1[0] * SS;
      const by = p1[1] * SS;
      if (Math.abs(ay - by) < 1e-9) continue;
      if (ay < by) {
        if (ay < minY) minY = ay;
        if (by > maxY) maxY = by;
        edges.push({
          x0: ax,
          y0: ay,
          x1: bx,
          y1: by,
          dir: 1,
          invSlope: (bx - ax) / (by - ay),
        });
      } else {
        if (by < minY) minY = by;
        if (ay > maxY) maxY = ay;
        edges.push({
          x0: bx,
          y0: by,
          x1: ax,
          y1: ay,
          dir: -1,
          invSlope: (ax - bx) / (ay - by),
        });
      }
    }
  }
  return { edges, minY, maxY };
}

function clearClip(): void {
  if (clipActive && clipMaxY >= clipMinY) {
    clipBuf.fill(0, clipMinY * W, (clipMaxY + 1) * W);
  }
  clipActive = false;
  clipMinY = 0;
  clipMaxY = -1;
}

function setClipPath(path: PathBuilder): void {
  clearClip();
  const { edges, minY, maxY } = buildEdges(path);
  if (edges.length === 0) {
    clipActive = true;
    clipMinY = 0;
    clipMaxY = -1;
    return;
  }
  const yStart = Math.max(0, Math.floor(minY));
  const yEnd = Math.min(H - 1, Math.ceil(maxY));
  clipMinY = yStart;
  clipMaxY = yEnd;
  clipActive = true;

  for (let y = yStart; y <= yEnd; y++) {
    const py = y + 0.5;
    let count = 0;
    for (let e = 0; e < edges.length; e++) {
      const ed = edges[e];
      if (py >= ed.y0 && py < ed.y1) {
        const xi = ed.x0 + (py - ed.y0) * ed.invSlope;
        let pos = count;
        while (pos > 0 && xInts[pos - 1] > xi) {
          xInts[pos] = xInts[pos - 1];
          dirInts[pos] = dirInts[pos - 1];
          pos--;
        }
        xInts[pos] = xi;
        dirInts[pos] = ed.dir;
        count++;
      }
    }
    let wind = 0;
    let spanStart = 0;
    const rowOff = y * W;
    for (let i = 0; i < count; i++) {
      const prev = wind;
      wind += dirInts[i];
      if (prev === 0 && wind !== 0) {
        spanStart = xInts[i];
      } else if (prev !== 0 && wind === 0) {
        const ix0 = Math.max(0, Math.ceil(spanStart - 0.5));
        const ix1 = Math.min(W - 1, Math.ceil(xInts[i] - 0.5) - 1);
        if (ix1 >= ix0) {
          clipBuf.fill(1, rowOff + ix0, rowOff + ix1 + 1);
        }
      }
    }
  }
}

function setClipCircles(balls: FluffBall[]): void {
  clearClip();
  if (balls.length === 0) return;
  let minY = H;
  let maxY = -1;
  for (let b = 0; b < balls.length; b++) {
    const cy = balls[b].y * SS;
    const cr = balls[b].r * SS;
    const y0 = Math.max(0, Math.floor(cy - cr));
    const y1 = Math.min(H - 1, Math.ceil(cy + cr));
    if (y0 < minY) minY = y0;
    if (y1 > maxY) maxY = y1;
  }
  if (maxY < minY) return;
  clipMinY = minY;
  clipMaxY = maxY;
  clipActive = true;

  for (let b = 0; b < balls.length; b++) {
    const cx = balls[b].x * SS;
    const cy = balls[b].y * SS;
    const cr = balls[b].r * SS;
    const cr2 = cr * cr;
    const y0 = Math.max(0, Math.floor(cy - cr));
    const y1 = Math.min(H - 1, Math.ceil(cy + cr));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      const rem = cr2 - dy * dy;
      if (rem <= 0) continue;
      const dx = Math.sqrt(rem);
      const ix0 = Math.max(0, Math.ceil(cx - dx - 0.5));
      const ix1 = Math.min(W - 1, Math.ceil(cx + dx - 0.5) - 1);
      if (ix1 >= ix0) {
        clipBuf.fill(1, y * W + ix0, y * W + ix1 + 1);
      }
    }
  }
}

function fillPath(path: PathBuilder, paint: Paint): void {
  const { edges, minY, maxY } = buildEdges(path);
  if (edges.length === 0) return;

  let yStart = Math.max(0, Math.floor(minY));
  let yEnd = Math.min(H - 1, Math.ceil(maxY));
  if (clipActive) {
    if (yStart < clipMinY) yStart = clipMinY;
    if (yEnd > clipMaxY) yEnd = clipMaxY;
  }
  if (yEnd < yStart) return;

  const alpha = clamp(paint.alpha === undefined ? 1 : paint.alpha, 0, 1);
  if (alpha <= 0) return;
  const aInt = (alpha * 256 + 0.5) | 0;
  const invA = 256 - aInt;

  let isSolid = false;
  let sr = 0;
  let sg = 0;
  let sb = 0;

  let isLinear = false;
  let lx0 = 0;
  let ly0 = 0;
  let ldx = 0;
  let ldy = 0;
  let lInvLen2 = 0;

  let rcx = 0;
  let rcy = 0;
  let rCos = 1;
  let rSin = 0;
  let rInvRx = 1;
  let rInvRy = 1;

  if (paint.kind === "solid") {
    isSolid = true;
    sr = paint.color.r;
    sg = paint.color.g;
    sb = paint.color.b;
  } else if (paint.kind === "linear") {
    isLinear = true;
    buildGradLut(paint.stops);
    lx0 = paint.x0 * SS;
    ly0 = paint.y0 * SS;
    ldx = (paint.x1 - paint.x0) * SS;
    ldy = (paint.y1 - paint.y0) * SS;
    const len2 = ldx * ldx + ldy * ldy;
    lInvLen2 = len2 > 1e-6 ? 1 / len2 : 0;
  } else {
    buildGradLut(paint.stops);
    rcx = paint.cx * SS;
    rcy = paint.cy * SS;
    const rot = paint.rot || 0;
    rCos = Math.cos(rot);
    rSin = Math.sin(rot);
    rInvRx = 1 / Math.max(1e-4, paint.rx * SS);
    rInvRy = 1 / Math.max(1e-4, paint.ry * SS);
  }

  for (let y = yStart; y <= yEnd; y++) {
    const py = y + 0.5;
    let count = 0;
    for (let e = 0; e < edges.length; e++) {
      const ed = edges[e];
      if (py >= ed.y0 && py < ed.y1) {
        const xi = ed.x0 + (py - ed.y0) * ed.invSlope;
        let pos = count;
        while (pos > 0 && xInts[pos - 1] > xi) {
          xInts[pos] = xInts[pos - 1];
          dirInts[pos] = dirInts[pos - 1];
          pos--;
        }
        xInts[pos] = xi;
        dirInts[pos] = ed.dir;
        count++;
      }
    }

    let wind = 0;
    let spanStart = 0;
    const rowOff = y * W;

    for (let i = 0; i < count; i++) {
      const prev = wind;
      wind += dirInts[i];
      if (prev === 0 && wind !== 0) {
        spanStart = xInts[i];
      } else if (prev !== 0 && wind === 0) {
        const ix0 = Math.max(0, Math.ceil(spanStart - 0.5));
        const ix1 = Math.min(W - 1, Math.ceil(xInts[i] - 0.5) - 1);
        if (ix1 < ix0) continue;

        if (isSolid) {
          if (aInt >= 256 && !clipActive) {
            for (let x = ix0; x <= ix1; x++) {
              const p = (rowOff + x) * 3;
              canvas[p] = sr;
              canvas[p + 1] = sg;
              canvas[p + 2] = sb;
            }
          } else {
            for (let x = ix0; x <= ix1; x++) {
              if (clipActive && clipBuf[rowOff + x] === 0) continue;
              const p = (rowOff + x) * 3;
              canvas[p] = (sr * aInt + canvas[p] * invA) >> 8;
              canvas[p + 1] = (sg * aInt + canvas[p + 1] * invA) >> 8;
              canvas[p + 2] = (sb * aInt + canvas[p + 2] * invA) >> 8;
            }
          }
        } else if (isLinear) {
          const dtDx = ldx * lInvLen2;
          let t = ((ix0 + 0.5 - lx0) * ldx + (py - ly0) * ldy) * lInvLen2;
          for (let x = ix0; x <= ix1; x++, t += dtDx) {
            if (clipActive && clipBuf[rowOff + x] === 0) continue;
            const tc = t < 0 ? 0 : t > 1 ? 1 : t;
            const gi = (tc * (LUT_SIZE - 1) + 0.5) | 0;
            const cr = lutR[gi];
            const cg = lutG[gi];
            const cb = lutB[gi];
            const p = (rowOff + x) * 3;
            if (aInt >= 256) {
              canvas[p] = cr;
              canvas[p + 1] = cg;
              canvas[p + 2] = cb;
            } else {
              canvas[p] = (cr * aInt + canvas[p] * invA) >> 8;
              canvas[p + 1] = (cg * aInt + canvas[p + 1] * invA) >> 8;
              canvas[p + 2] = (cb * aInt + canvas[p + 2] * invA) >> 8;
            }
          }
        } else {
          const dy = py - rcy;
          const dx0 = ix0 + 0.5 - rcx;
          let u = (dx0 * rCos + dy * rSin) * rInvRx;
          let v = (-dx0 * rSin + dy * rCos) * rInvRy;
          const du = rCos * rInvRx;
          const dv = -rSin * rInvRy;
          for (let x = ix0; x <= ix1; x++, u += du, v += dv) {
            if (clipActive && clipBuf[rowOff + x] === 0) continue;
            const d2 = u * u + v * v;
            const tc = d2 >= 1 ? 1 : Math.sqrt(d2);
            const gi = (tc * (LUT_SIZE - 1) + 0.5) | 0;
            const cr = lutR[gi];
            const cg = lutG[gi];
            const cb = lutB[gi];
            const p = (rowOff + x) * 3;
            if (aInt >= 256) {
              canvas[p] = cr;
              canvas[p + 1] = cg;
              canvas[p + 2] = cb;
            } else {
              canvas[p] = (cr * aInt + canvas[p] * invA) >> 8;
              canvas[p + 1] = (cg * aInt + canvas[p + 1] * invA) >> 8;
              canvas[p + 2] = (cb * aInt + canvas[p + 2] * invA) >> 8;
            }
          }
        }
      }
    }
  }
}

type WidthProfile =
  | "uniform"
  | "taperBoth"
  | "taperEnd"
  | "taperStart"
  | "comic";

interface StrokeOpts {
  width: number;
  color?: string | RGB;
  alpha?: number;
  profile?: WidthProfile;
  endScale?: number;
}

function strokePolyline(pts: Pt[], opts: StrokeOpts): void {
  const n = pts.length;
  if (n === 0) return;

  const col =
    opts.color === undefined
      ? INK
      : typeof opts.color === "string"
        ? hex(opts.color)
        : opts.color;
  const alpha = clamp(opts.alpha === undefined ? 1 : opts.alpha, 0, 1);
  if (alpha <= 0) return;
  const aInt = (alpha * 256 + 0.5) | 0;
  const invA = 256 - aInt;
  const sr = col.r;
  const sg = col.g;
  const sb = col.b;

  const baseR = Math.max(1.02, opts.width * 0.5 * SS);
  const profile = opts.profile || "uniform";
  const endScale = opts.endScale === undefined ? 0.18 : opts.endScale;

  const cum = new Float64Array(n);
  let totalLen = 0;
  for (let i = 1; i < n; i++) {
    totalLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    cum[i] = totalLen;
  }

  const radii = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const t = totalLen > 1e-5 ? cum[i] / totalLen : 0.5;
    let mult = 1;
    if (profile === "taperBoth") {
      mult = endScale + (1 - endScale) * Math.sin(Math.PI * t);
    } else if (profile === "taperEnd") {
      mult = 1 - (1 - endScale) * (t * t);
    } else if (profile === "taperStart") {
      const rt = 1 - t;
      mult = 1 - (1 - endScale) * (rt * rt);
    } else if (profile === "comic") {
      mult = 0.88 + 0.2 * Math.sin(Math.PI * t);
    }
    radii[i] = Math.max(0.95, baseR * mult);
  }

  const sid = ++strokeIdCounter;

  if (n === 1) {
    const cx = pts[0][0] * SS;
    const cy = pts[0][1] * SS;
    const r = radii[0];
    const r2 = r * r;
    const y0 = Math.max(0, Math.floor(cy - r));
    const y1 = Math.min(H - 1, Math.ceil(cy + r));
    const x0 = Math.max(0, Math.floor(cx - r));
    const x1 = Math.min(W - 1, Math.ceil(cx + r));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      const rowOff = y * W;
      for (let x = x0; x <= x1; x++) {
        const idx = rowOff + x;
        if (clipActive && clipBuf[idx] === 0) continue;
        const dx = x + 0.5 - cx;
        if (dx * dx + dy * dy <= r2) {
          strokeStamp[idx] = sid;
          const p = idx * 3;
          canvas[p] = (sr * aInt + canvas[p] * invA) >> 8;
          canvas[p + 1] = (sg * aInt + canvas[p + 1] * invA) >> 8;
          canvas[p + 2] = (sb * aInt + canvas[p + 2] * invA) >> 8;
        }
      }
    }
    return;
  }

  for (let i = 0; i < n - 1; i++) {
    const ax = pts[i][0] * SS;
    const ay = pts[i][1] * SS;
    const bx = pts[i + 1][0] * SS;
    const by = pts[i + 1][1] * SS;
    const r0 = radii[i];
    const r1 = radii[i + 1];
    const maxR = r0 > r1 ? r0 : r1;

    const minX = Math.max(0, Math.floor(Math.min(ax, bx) - maxR));
    const maxX = Math.min(W - 1, Math.ceil(Math.max(ax, bx) + maxR));
    const minY = Math.max(0, Math.floor(Math.min(ay, by) - maxR));
    const maxY = Math.min(H - 1, Math.ceil(Math.max(ay, by) + maxR));

    const vx = bx - ax;
    const vy = by - ay;
    const len2 = vx * vx + vy * vy;
    const invLen2 = len2 > 1e-8 ? 1 / len2 : 0;

    for (let y = minY; y <= maxY; y++) {
      if (clipActive && (y < clipMinY || y > clipMaxY)) continue;
      const py = y + 0.5;
      const wy = py - ay;
      const rowOff = y * W;
      for (let x = minX; x <= maxX; x++) {
        const idx = rowOff + x;
        if (strokeStamp[idx] === sid) continue;
        if (clipActive && clipBuf[idx] === 0) continue;
        const wx = x + 0.5 - ax;
        let t = (wx * vx + wy * vy) * invLen2;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const r = r0 + (r1 - r0) * t;
        const dx = wx - vx * t;
        const dy = wy - vy * t;
        if (dx * dx + dy * dy <= r * r) {
          strokeStamp[idx] = sid;
          const p = idx * 3;
          if (aInt >= 256) {
            canvas[p] = sr;
            canvas[p + 1] = sg;
            canvas[p + 2] = sb;
          } else {
            canvas[p] = (sr * aInt + canvas[p] * invA) >> 8;
            canvas[p + 1] = (sg * aInt + canvas[p + 1] * invA) >> 8;
            canvas[p + 2] = (sb * aInt + canvas[p + 2] * invA) >> 8;
          }
        }
      }
    }
  }
}

function strokePath(path: PathBuilder, opts: StrokeOpts): void {
  const subs = path.finish();
  for (let i = 0; i < subs.length; i++) {
    strokePolyline(subs[i], opts);
  }
}

// ============================================================================
// Multi-Lobed Scalloped Cloud-Puff Renderer (Zero Interior Pinholes!)
// ============================================================================

interface AngleCut {
  ang: number;
  other: number;
}

function normAngle(a: number): number {
  const twoPi = Math.PI * 2;
  let r = a % twoPi;
  if (r < 0) r += twoPi;
  return r;
}

interface FluffClusterOpts {
  inkWidth?: number;
  shadowOffset?: Pt;
  shadowColor?: string;
  shadowAlpha?: number;
  coolShadow?: string;
  warmBounce?: string;
  crownColor?: string;
  bodyColor?: string;
  crimpCount?: number;
  fiberWisps?: number;
}

function drawFluffCluster(balls: FluffBall[], opts: FluffClusterOpts = {}): void {
  if (balls.length === 0) return;

  const inkW = opts.inkWidth === undefined ? 3.4 : opts.inkWidth;
  const crownCol = opts.crownColor || "#FFFFFF";
  const bodyCol = opts.bodyColor || "#F6F1E7";
  const coolCol = opts.coolShadow || "#C2D8EC";
  const warmCol = opts.warmBounce || "#DFD4C4";

  // 1. Optional soft drop shadow
  if (opts.shadowOffset && (opts.shadowAlpha || 0) > 0) {
    const [ox, oy] = opts.shadowOffset;
    const sCol = opts.shadowColor || "#4A271E";
    const sAlpha = opts.shadowAlpha || 0.22;
    const shadowBalls = balls.map((b) => ({
      x: b.x + ox,
      y: b.y + oy,
      r: b.r * 1.03,
    }));
    setClipCircles(shadowBalls);
    let minX = 2000;
    let minY = 2000;
    let maxX = -2000;
    let maxY = -2000;
    for (const b of shadowBalls) {
      if (b.x - b.r < minX) minX = b.x - b.r;
      if (b.y - b.r < minY) minY = b.y - b.r;
      if (b.x + b.r > maxX) maxX = b.x + b.r;
      if (b.y + b.r > maxY) maxY = b.y + b.r;
    }
    fillPath(
      rectPath(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4),
      solid(sCol, sAlpha)
    );
    clearClip();
  }

  let minX = 2000;
  let minY = 2000;
  let maxX = -2000;
  let maxY = -2000;
  for (const b of balls) {
    if (b.x - b.r < minX) minX = b.x - b.r;
    if (b.y - b.r < minY) minY = b.y - b.r;
    if (b.x + b.r > maxX) maxX = b.x + b.r;
    if (b.y + b.r > maxY) maxY = b.y + b.r;
  }

  // 2. Unified soft directional pillow gradient (matte fibrous polyfill, ZERO glossy bowling balls!)
  setClipCircles(balls);
  fillPath(
    rectPath(minX - 2, minY - 2, maxX - minX + 4, maxY - minY + 4),
    linearGrad(
      maxX * 0.85 + minX * 0.15,
      minY,
      minX * 0.7 + maxX * 0.3,
      maxY,
      [
        [0.0, crownCol],
        [0.24, "#FFFBF3"],
        [0.58, bodyCol],
        [0.86, coolCol],
        [1.0, warmCol],
      ]
    )
  );

  // Very gentle large-billow volumetric modeling only on big core mounds (b.r >= 24)
  for (let i = 0; i < balls.length; i++) {
    const b = balls[i];
    if (b.r >= 24) {
      fillPath(
        circlePath(b.x - b.r * 0.16, b.y + b.r * 0.24, b.r * 0.9),
        radialGrad(
          b.x + b.r * 0.22,
          b.y - b.r * 0.22,
          b.r * 1.15,
          b.r * 1.15,
          [
            [0.0, "#FFFDF8"],
            [0.68, bodyCol],
            [1.0, coolCol],
          ],
          0,
          0.28
        )
      );
      fillPath(
        circlePath(b.x + b.r * 0.18, b.y - b.r * 0.2, b.r * 0.78),
        radialGrad(
          b.x + b.r * 0.2,
          b.y - b.r * 0.22,
          b.r * 0.82,
          b.r * 0.82,
          [
            [0.0, "#FFFFFF"],
            [1.0, "#FFFBF3"],
          ],
          0,
          0.26
        )
      );
    }
  }
  clearClip();

  if (inkW <= 0) return;

  // 3. Exact outer scalloped perimeter arcs (suppressing any trapped interior pinhole!)
  const twoPi = Math.PI * 2;

  for (let i = 0; i < balls.length; i++) {
    const c1 = balls[i];
    let covered = false;
    const cuts: AngleCut[] = [];

    for (let j = 0; j < balls.length; j++) {
      if (i === j) continue;
      const c2 = balls[j];
      const dx = c2.x - c1.x;
      const dy = c2.y - c1.y;
      const d = Math.hypot(dx, dy);
      if (d <= Math.abs(c1.r - c2.r) + 1e-5) {
        if (c2.r >= c1.r - 1e-5 && (c2.r > c1.r + 1e-5 || j > i)) {
          covered = true;
          break;
        }
        continue;
      }
      if (d >= c1.r + c2.r - 1e-5) continue;

      const base = Math.atan2(dy, dx);
      const cosA = clamp(
        (c1.r * c1.r + d * d - c2.r * c2.r) / (2 * c1.r * d),
        -1,
        1
      );
      const alpha = Math.acos(cosA);
      cuts.push({ ang: normAngle(base - alpha), other: j });
      cuts.push({ ang: normAngle(base + alpha), other: j });
    }

    if (covered) continue;

    if (cuts.length < 2) {
      const tx = c1.x + c1.r;
      const ty = c1.y;
      let insideOther = false;
      for (let j = 0; j < balls.length; j++) {
        if (i === j) continue;
        const c2 = balls[j];
        if (
          (tx - c2.x) * (tx - c2.x) + (ty - c2.y) * (ty - c2.y) <
          (c2.r - 1e-3) * (c2.r - 1e-3)
        ) {
          insideOther = true;
          break;
        }
      }
      if (!insideOther) {
        strokePath(circlePath(c1.x, c1.y, c1.r), { width: inkW, color: INK });
      }
      continue;
    }

    cuts.sort((a, b) => a.ang - b.ang);
    const dedup: AngleCut[] = [cuts[0]];
    for (let k = 1; k < cuts.length; k++) {
      if (cuts[k].ang - dedup[dedup.length - 1].ang > 1e-4) {
        dedup.push(cuts[k]);
      }
    }
    if (
      dedup.length > 1 &&
      twoPi - dedup[dedup.length - 1].ang + dedup[0].ang < 1e-4
    ) {
      dedup.pop();
    }

    const m = dedup.length;
    for (let k = 0; k < m; k++) {
      const cStart = dedup[k];
      const cEnd = dedup[(k + 1) % m];
      const a0 = cStart.ang;
      const a1 = k + 1 < m ? cEnd.ang : cEnd.ang + twoPi;
      const mid = (a0 + a1) * 0.5;
      const cosM = Math.cos(mid);
      const sinM = Math.sin(mid);
      const mx = c1.x + cosM * c1.r;
      const my = c1.y + sinM * c1.r;

      let inside = false;
      for (let j = 0; j < balls.length; j++) {
        if (i === j) continue;
        const c2 = balls[j];
        if (
          (mx - c2.x) * (mx - c2.x) + (my - c2.y) * (my - c2.y) <
          (c2.r - 1e-3) * (c2.r - 1e-3)
        ) {
          inside = true;
          break;
        }
      }
      if (inside) continue;

      const arcLen = (a1 - a0) * c1.r;
      if (arcLen < 22) {
        const pxOut = c1.x + cosM * (c1.r + 6.5);
        const pyOut = c1.y + sinM * (c1.r + 6.5);
        let trapped = false;
        for (let j = 0; j < balls.length; j++) {
          if (i === j) continue;
          const c2 = balls[j];
          if (
            (pxOut - c2.x) * (pxOut - c2.x) + (pyOut - c2.y) * (pyOut - c2.y) <
            c2.r * c2.r
          ) {
            trapped = true;
            break;
          }
        }
        if (trapped) continue;
      }

      const arcPath = new PathBuilder().arc(c1.x, c1.y, c1.r, a0, a1, false);
      strokePath(arcPath, { width: inkW, color: INK });

      if (arcLen >= 18 && c1.r >= 13) {
        const tailAng = Math.min(0.19, 5.4 / c1.r);
        if (cStart.other < i) {
          const tail = new PathBuilder().arc(
            c1.x,
            c1.y,
            c1.r,
            a0,
            a0 - tailAng,
            true
          );
          strokePath(tail, {
            width: inkW * 0.74,
            color: INK,
            profile: "taperEnd",
            endScale: 0.12,
          });
        }
        if (cEnd.other < i) {
          const tail = new PathBuilder().arc(
            c1.x,
            c1.y,
            c1.r,
            a1,
            a1 + tailAng,
            false
          );
          strokePath(tail, {
            width: inkW * 0.74,
            color: INK,
            profile: "taperEnd",
            endScale: 0.12,
          });
        }
      }
    }
  }

  // 4. Fine wispy interior cotton-fiber crimp curves (#8DA6BC — zero dark protruding stems!)
  const crimps =
    opts.crimpCount === undefined
      ? Math.min(4, Math.floor(balls.length / 2))
      : opts.crimpCount;
  for (let c = 0; c < crimps; c++) {
    const idx = Math.min(
      balls.length - 1,
      Math.floor(((c + 0.5) * balls.length) / Math.max(1, crimps))
    );
    const b = balls[idx];
    if (b.r < 14) continue;
    const ox = ((c % 3) - 1) * b.r * 0.16;
    const oy = ((c % 2) * 2 - 1) * b.r * 0.1;
    const wisp = new PathBuilder()
      .moveTo(b.x - b.r * 0.36 + ox, b.y + b.r * 0.16 + oy)
      .cubicTo(
        b.x - b.r * 0.1 + ox,
        b.y + b.r * 0.38 + oy,
        b.x + b.r * 0.16 + ox,
        b.y + b.r * 0.04 + oy,
        b.x + b.r * 0.34 + ox,
        b.y + b.r * 0.22 + oy
      );
    strokePath(wisp, {
      width: Math.max(1.3, inkW * 0.4),
      color: "#8DA6BC",
      alpha: 0.68,
      profile: "taperBoth",
      endScale: 0.18,
    });
  }
}

// ============================================================================
// Scene Layer 1: Sunlit Living-Room Stage (Wall, Soft Window Beam, Floor, Rug)
// ============================================================================

function drawLivingRoomStage(): void {
  // 1. Cozy warm oatmeal-sage plaster wall (y: 0..585) — deeper tone so lifted golden crown & white wisps pop!
  fillPath(
    rectPath(0, 0, 1024, 588),
    linearGrad(980, 15, 60, 580, [
      [0.0, "#EFE6D3"],
      [0.46, "#E1D5BC"],
      [1.0, "#CFC0A3"],
    ])
  );

  // Soft warm ambient corner vignette upper-left
  fillPath(
    rectPath(0, 0, 580, 460),
    radialGrad(
      30,
      20,
      560,
      440,
      [
        [0.0, "#C3B293"],
        [1.0, "#E1D5BC"],
      ],
      0,
      0.38
    )
  );

  // Ultra-soft feathered diagonal upper-right window sunbeam (zero hard edges, zero grey mullion stripe!)
  for (let s = 0; s < 7; s++) {
    const pad = s * 22;
    const wallBeam = polyPath([
      [530 - pad, 0],
      [1024, 0],
      [1024, 460 + pad],
      [330 + pad, 585],
      [185 - pad, 585],
    ]);
    fillPath(
      wallBeam,
      linearGrad(
        940,
        16,
        320,
        565,
        [
          [0.0, "#FFFBEF"],
          [0.6, "#FFF4D8"],
          [1.0, "#EAE0CA"],
        ],
        0.068
      )
    );
  }

  // 2. Molded cream-ivory baseboard (y: 584..614)
  fillPath(
    rectPath(0, 584, 1024, 30),
    linearGrad(0, 584, 0, 614, [
      [0.0, "#FCF8EF"],
      [0.2, "#EFE6D4"],
      [0.85, "#DFD2BA"],
      [1.0, "#BEA98B"],
    ])
  );
  strokePolyline(
    [
      [0, 584.5],
      [1024, 584.5],
    ],
    { width: 2.0, color: "#9C886C", alpha: 0.7 }
  );
  strokePolyline(
    [
      [0, 591],
      [1024, 591],
    ],
    { width: 1.4, color: "#FFFDF7", alpha: 0.8 }
  );

  // 3. Warm oak hardwood floor (y: 614..1024)
  fillPath(
    rectPath(0, 614, 1024, 410),
    linearGrad(512, 614, 512, 1024, [
      [0.0, "#9B6944"],
      [0.35, "#8B5A38"],
      [1.0, "#6E4427"],
    ])
  );

  fillPath(
    rectPath(0, 614, 1024, 14),
    linearGrad(
      0,
      614,
      0,
      628,
      [
        [0.0, "#4B2C17"],
        [1.0, "#8B5A38"],
      ],
      0.45
    )
  );

  const plankYs = [614, 646, 682, 724, 772, 828, 892, 964, 1024];
  for (let i = 0; i < plankYs.length - 1; i++) {
    const y0 = plankYs[i];
    const y1 = plankYs[i + 1];
    if (i % 2 === 1) {
      fillPath(rectPath(0, y0, 1024, y1 - y0), solid("#7C4E2E", 0.16));
    }
    if (i > 0) {
      strokePolyline(
        [
          [0, y0],
          [1024, y0],
        ],
        { width: 1.6, color: "#57341D", alpha: 0.55 }
      );
    }
    const jointSeeds = [140 + ((i * 230) % 760), 520 + ((i * 310) % 420)];
    for (const jx of jointSeeds) {
      const dxTop = (jx - 512) * 0.96 + 512;
      const dxBot = (jx - 512) * 1.03 + 512;
      strokePolyline(
        [
          [dxTop, y0],
          [dxBot, y1],
        ],
        { width: 1.5, color: "#57341D", alpha: 0.42 }
      );
    }
  }

  // 4. Rounded woven terracotta-russet area rug (x: 48..976, y: 696..992)
  fillPath(roundRectPath(44, 702, 936, 296, 38), solid("#3E2111", 0.42));

  const rugOuter = roundRectPath(48, 696, 928, 294, 34);
  fillPath(
    rugOuter,
    linearGrad(512, 696, 512, 990, [
      [0.0, "#8E4533"],
      [1.0, "#713323"],
    ])
  );

  const rugInner = roundRectPath(70, 714, 884, 258, 24);
  fillPath(
    rugInner,
    linearGrad(780, 714, 200, 972, [
      [0.0, "#B7634C"],
      [0.5, "#A2513D"],
      [1.0, "#8D4331"],
    ])
  );

  strokePath(roundRectPath(84, 726, 856, 234, 18), {
    width: 2.2,
    color: "#C87A62",
    alpha: 0.55,
  });

  setClipPath(rugInner);
  // Subtle warm sunbeam sheen across right side of rug
  fillPath(
    ellipsePath(710, 845, 250, 130, -0.2),
    radialGrad(
      710,
      845,
      250,
      130,
      [
        [0.0, "#CE795F"],
        [1.0, "#A2513D"],
      ],
      -0.2,
      0.32
    )
  );
  for (let ry = 732; ry < 966; ry += 18) {
    strokePolyline(
      [
        [72, ry],
        [952, ry],
      ],
      { width: 1.4, color: "#8E4130", alpha: 0.26 }
    );
  }
  clearClip();

  strokePath(rugOuter, { width: 4.4, color: INK });
}

// ============================================================================
// Scene Layer 2: Deep Petrol-Teal Sofa & Unmistakably Gutted Left Cushion
// ============================================================================

function drawSofaAndWreckedCushion(): void {
  // 1. Grounded shadow beneath sofa
  fillPath(
    ellipsePath(512, 724, 448, 30),
    radialGrad(
      512,
      724,
      448,
      30,
      [
        [0.0, "#381B12"],
        [0.7, "#4D251A"],
        [1.0, "#8D4432"],
      ],
      0,
      0.55
    )
  );

  // 2. Tapered walnut legs with brass ferrules
  const drawLeg = (xTop: number, xTip: number): void => {
    const leg = polyPath([
      [xTop, 656],
      [xTop + 34, 656],
      [xTip + 22, 730],
      [xTip, 730],
    ]);
    fillPath(
      leg,
      linearGrad(xTop, 656, xTop + 34, 656, [
        [0.0, "#7A4B2B"],
        [0.5, "#5B351D"],
        [1.0, "#3B2010"],
      ])
    );
    const ferrule = polyPath([
      [xTip + (xTop - xTip) * 0.22, 714],
      [xTip + 22 + (xTop + 34 - (xTip + 22)) * 0.22, 714],
      [xTip + 22, 730],
      [xTip, 730],
    ]);
    fillPath(
      ferrule,
      linearGrad(xTip, 714, xTip + 24, 714, [
        [0.0, "#F3CA6B"],
        [0.55, "#D19D36"],
        [1.0, "#9A6E1B"],
      ])
    );
    strokePath(leg, { width: 3.8, color: INK });
    strokePolyline(
      [
        [xTip + (xTop - xTip) * 0.22, 714],
        [xTip + 22 + (xTop + 34 - (xTip + 22)) * 0.22, 714],
      ],
      { width: 2.2, color: INK }
    );
  };
  fillPath(
    polyPath([
      [136, 656],
      [160, 656],
      [152, 708],
      [134, 708],
    ]),
    solid("#2E190D")
  );
  fillPath(
    polyPath([
      [864, 656],
      [888, 656],
      [890, 708],
      [872, 708],
    ]),
    solid("#2E190D")
  );
  drawLeg(94, 82);
  drawLeg(896, 920);

  // 3. Outer Sofa Backboard Spine (x: 84..940, y: 214..520)
  const backSpine = roundRectPath(84, 214, 856, 310, 30);
  fillPath(
    backSpine,
    linearGrad(512, 214, 512, 520, [
      [0.0, "#2B6D82"],
      [0.3, "#1C4D5D"],
      [1.0, "#11323D"],
    ])
  );
  strokePath(backSpine, { width: 5.0, color: INK });

  const drawTuftButton = (bx: number, by: number): void => {
    for (const [dx, dy] of [
      [-18, -10],
      [18, -10],
      [-16, 11],
      [16, 11],
    ]) {
      strokePolyline(
        [
          [bx, by],
          [bx + dx, by + dy],
        ],
        { width: 2.2, color: "#0F2C36", alpha: 0.75, profile: "taperEnd" }
      );
    }
    fillPath(circlePath(bx, by, 7.5), solid("#153A47"));
    fillPath(circlePath(bx + 1.5, by - 1.5, 4.5), solid("#3A839A"));
    strokePath(circlePath(bx, by, 7.5), { width: 2.4, color: INK });
  };

  // 4. Right Back Cushion (x: 506..910, y: 228..484) — PRISTINE DARK-TEAL FOIL
  const rightBack = new PathBuilder()
    .moveTo(524, 230)
    .cubicTo(620, 222, 800, 222, 888, 232)
    .cubicTo(908, 235, 914, 250, 912, 274)
    .lineTo(908, 456)
    .cubicTo(906, 474, 892, 484, 872, 484)
    .lineTo(528, 484)
    .cubicTo(512, 484, 506, 472, 506, 454)
    .lineTo(506, 254)
    .cubicTo(506, 238, 512, 231, 524, 230)
    .close();
  fillPath(
    rightBack,
    linearGrad(870, 226, 540, 484, [
      [0.0, "#337B92"],
      [0.36, "#215869"],
      [0.78, "#174250"],
      [1.0, "#123440"],
    ])
  );
  setClipPath(rightBack);
  strokePath(roundRectPath(514, 237, 390, 238, 18), {
    width: 2.2,
    color: "#418DA5",
    alpha: 0.58,
  });
  drawTuftButton(590, 344);
  drawTuftButton(834, 344);
  clearClip();
  strokePath(rightBack, { width: 4.5, color: INK });

  // 5. Left Back Cushion (x: 112..506, y: 228..484) — CLEAN BACKREST WITH SQUASH CREASES & POPPED BUTTON
  const leftBack = new PathBuilder()
    .moveTo(136, 232)
    .cubicTo(220, 222, 400, 222, 488, 230)
    .cubicTo(500, 231, 506, 238, 506, 254)
    .lineTo(506, 454)
    .cubicTo(506, 472, 496, 484, 480, 484)
    .lineTo(148, 484)
    .cubicTo(126, 484, 114, 472, 112, 452)
    .lineTo(110, 272)
    .cubicTo(109, 248, 116, 235, 136, 232)
    .close();
  fillPath(
    leftBack,
    linearGrad(430, 230, 160, 484, [
      [0.0, "#2C6C81"],
      [0.48, "#1F5465"],
      [1.0, "#133743"],
    ])
  );
  setClipPath(leftBack);
  strokePath(roundRectPath(120, 238, 378, 236, 18), {
    width: 2.2,
    color: "#3A8197",
    alpha: 0.5,
  });
  drawTuftButton(412, 338);
  // Subtle squashed fabric creases around empty left button dimple (168, 322) in clear view!
  for (const [dx, dy] of [
    [-22, -12],
    [20, -9],
    [-18, 14],
    [22, 12],
  ]) {
    strokePolyline(
      [
        [168, 322],
        [168 + dx, 322 + dy],
      ],
      { width: 2.2, color: "#0F2C36", alpha: 0.75, profile: "taperEnd" }
    );
  }
  fillPath(circlePath(168, 322, 3.2), solid("#0E2933"));
  clearClip();
  strokePath(leftBack, { width: 4.5, color: INK });

  // Cute popped upholstery tuft button dangling slightly lower in full unobstructed view!
  strokePath(
    new PathBuilder().moveTo(168, 323).cubicTo(158, 340, 156, 356, 162, 370),
    { width: 2.0, color: "#EFE5D2", profile: "taperEnd", endScale: 0.7 }
  );
  fillPath(circlePath(163, 377, 7.4), solid("#245E71"));
  fillPath(circlePath(164.5, 375.5, 4.2), solid("#4690A7"));
  strokePath(circlePath(163, 377, 7.4), { width: 2.4, color: INK });

  // 6. Sofa Front Base Deck / Apron (x: 74..950, y: 576..666)
  const frontApron = roundRectPath(74, 576, 876, 90, 14);
  fillPath(
    frontApron,
    linearGrad(512, 576, 512, 666, [
      [0.0, "#1F5263"],
      [0.45, "#17404E"],
      [1.0, "#0F2C36"],
    ])
  );
  strokePolyline(
    [
      [84, 650],
      [940, 650],
    ],
    { width: 2.4, color: "#2D6D81", alpha: 0.6 }
  );
  strokePath(frontApron, { width: 4.8, color: INK });

  // 7. Right Seat Cushion (x: 506..904, y: 468..594) — PRISTINE FOIL
  const rightSeat = new PathBuilder()
    .moveTo(518, 470)
    .cubicTo(620, 463, 790, 463, 892, 472)
    .cubicTo(902, 474, 906, 484, 906, 500)
    .lineTo(904, 574)
    .cubicTo(903, 588, 894, 594, 878, 594)
    .lineTo(522, 594)
    .cubicTo(510, 594, 506, 586, 506, 572)
    .lineTo(506, 486)
    .cubicTo(506, 475, 510, 471, 518, 470)
    .close();
  fillPath(
    rightSeat,
    linearGrad(780, 464, 580, 594, [
      [0.0, "#347D94"],
      [0.36, "#256073"],
      [0.42, "#1C4D5D"],
      [1.0, "#143A47"],
    ])
  );
  setClipPath(rightSeat);
  strokePath(
    new PathBuilder().moveTo(508, 504).cubicTo(620, 498, 790, 498, 904, 505),
    { width: 2.6, color: "#4793AB", alpha: 0.75 }
  );
  strokePath(new PathBuilder().moveTo(508, 582).lineTo(904, 582), {
    width: 2.2,
    color: "#367B91",
    alpha: 0.55,
  });
  clearClip();
  strokePath(rightSeat, { width: 4.5, color: INK });

  // 8. Left & Right Tailored Armrests
  const leftArm = new PathBuilder()
    .moveTo(68, 382)
    .cubicTo(86, 366, 120, 368, 132, 388)
    .cubicTo(140, 404, 136, 434, 130, 462)
    .lineTo(126, 646)
    .cubicTo(126, 658, 116, 666, 102, 666)
    .lineTo(76, 666)
    .cubicTo(62, 666, 56, 656, 56, 642)
    .lineTo(56, 418)
    .cubicTo(56, 398, 60, 388, 68, 382)
    .close();
  fillPath(
    leftArm,
    linearGrad(56, 372, 134, 666, [
      [0.0, "#2E7085"],
      [0.35, "#205566"],
      [1.0, "#133642"],
    ])
  );
  setClipPath(leftArm);
  strokePath(
    new PathBuilder()
      .moveTo(72, 656)
      .lineTo(72, 424)
      .cubicTo(72, 396, 114, 392, 116, 422)
      .lineTo(112, 656),
    { width: 2.4, color: "#3D859B", alpha: 0.65 }
  );
  clearClip();
  strokePath(leftArm, { width: 4.8, color: INK });

  const rightArm = new PathBuilder()
    .moveTo(956, 382)
    .cubicTo(938, 366, 904, 368, 892, 388)
    .cubicTo(884, 404, 888, 434, 894, 462)
    .lineTo(898, 646)
    .cubicTo(898, 658, 908, 666, 922, 666)
    .lineTo(948, 666)
    .cubicTo(962, 666, 968, 656, 968, 642)
    .lineTo(968, 418)
    .cubicTo(968, 398, 964, 388, 956, 382)
    .close();
  fillPath(
    rightArm,
    linearGrad(960, 370, 888, 666, [
      [0.0, "#388198"],
      [0.35, "#245E71"],
      [1.0, "#143844"],
    ])
  );
  setClipPath(rightArm);
  strokePath(
    new PathBuilder()
      .moveTo(952, 656)
      .lineTo(952, 424)
      .cubicTo(952, 396, 910, 392, 908, 422)
      .lineTo(912, 656),
    { width: 2.4, color: "#4995AD", alpha: 0.7 }
  );
  clearClip();
  strokePath(rightArm, { width: 4.8, color: INK });

  // ==========================================================================
  // 9. PHYSICALLY COHERENT EXPLODED LEFT SEAT CUSHION (FOAM + SPRUNG ZIPPER!)
  // ==========================================================================

  // Matching petrol-teal box-cushion outer ends framing the blown-open cavity
  const wreckedShell = new PathBuilder()
    .moveTo(126, 472)
    .lineTo(496, 470)
    .cubicTo(504, 472, 506, 482, 506, 500)
    .lineTo(506, 578)
    .cubicTo(506, 590, 496, 596, 480, 596)
    .lineTo(140, 596)
    .cubicTo(124, 596, 118, 588, 118, 574)
    .lineTo(118, 488)
    .cubicTo(118, 478, 121, 473, 126, 472)
    .close();
  fillPath(
    wreckedShell,
    linearGrad(310, 468, 310, 596, [
      [0.0, "#337B92"],
      [0.34, "#256073"],
      [0.4, "#1C4D5D"],
      [1.0, "#143A47"],
    ])
  );
  setClipPath(wreckedShell);
  strokePolyline(
    [
      [118, 504],
      [194, 502],
    ],
    { width: 2.6, color: "#4793AB", alpha: 0.8 }
  );
  strokePolyline(
    [
      [430, 502],
      [506, 504],
    ],
    { width: 2.6, color: "#4793AB", alpha: 0.8 }
  );
  clearClip();
  strokePath(wreckedShell, { width: 4.5, color: INK });

  // Deep cavernous dark cushion crater (x: 158..462, y: 468..592)
  const crater = new PathBuilder()
    .moveTo(160, 504)
    .cubicTo(200, 462, 418, 462, 458, 504)
    .cubicTo(470, 536, 452, 584, 418, 590)
    .cubicTo(350, 598, 258, 598, 190, 590)
    .cubicTo(156, 582, 148, 536, 160, 504)
    .close();
  fillPath(
    crater,
    radialGrad(310, 528, 160, 70, [
      [0.0, "#06151C"],
      [0.72, "#0D2732"],
      [1.0, "#153B49"],
    ])
  );
  strokePath(crater, { width: 3.6, color: INK });

  // Flap 1 & 2: Jagged outward-curling upper teal/canvas flaps
  const backLeftTeal = new PathBuilder()
    .moveTo(154, 514)
    .cubicTo(128, 488, 114, 452, 124, 418)
    .lineTo(164, 440)
    .lineTo(186, 488)
    .close();
  fillPath(backLeftTeal, solid("#256073"));
  strokePath(backLeftTeal, { width: 3.8, color: INK });

  const backLeftCurl = new PathBuilder()
    .moveTo(124, 418)
    .lineTo(152, 408)
    .lineTo(168, 426)
    .lineTo(188, 418)
    .lineTo(204, 478)
    .lineTo(172, 488)
    .lineTo(154, 446)
    .close();
  fillPath(
    backLeftCurl,
    linearGrad(124, 408, 200, 484, [
      [0.0, "#F1ECE0"],
      [0.65, "#D7D1C3"],
      [1.0, "#B4AFA2"],
    ])
  );
  strokePath(backLeftCurl, { width: 3.7, color: INK });

  const backRightTeal = new PathBuilder()
    .moveTo(464, 514)
    .cubicTo(488, 488, 504, 450, 494, 418)
    .lineTo(454, 440)
    .lineTo(432, 488)
    .close();
  fillPath(backRightTeal, solid("#276579"));
  strokePath(backRightTeal, { width: 3.8, color: INK });

  const backRightCurl = new PathBuilder()
    .moveTo(494, 418)
    .lineTo(466, 406)
    .lineTo(448, 426)
    .lineTo(428, 416)
    .lineTo(410, 480)
    .lineTo(442, 488)
    .lineTo(460, 446)
    .close();
  fillPath(
    backRightCurl,
    linearGrad(494, 406, 414, 484, [
      [0.0, "#F2EDE1"],
      [0.65, "#D8D2C4"],
      [1.0, "#B5B0A3"],
    ])
  );
  strokePath(backRightCurl, { width: 3.7, color: INK });

  // Torn jagged chunk of pale yellow upholstery foam (#F2DA8E) peeking inside dark right cavity!
  const foamChunk = new PathBuilder()
    .moveTo(378, 486)
    .lineTo(404, 470)
    .lineTo(420, 482)
    .lineTo(438, 474)
    .lineTo(446, 502)
    .lineTo(434, 532)
    .lineTo(384, 528)
    .close();
  fillPath(
    foamChunk,
    linearGrad(436, 472, 382, 530, [
      [0.0, "#F8E5A2"],
      [0.55, "#F2DA8E"],
      [1.0, "#CEAF5A"],
    ])
  );
  strokePolyline(
    [
      [420, 482],
      [414, 524],
    ],
    { width: 2.0, color: "#BA9844", alpha: 0.75 }
  );
  for (const [px, py, pr] of [
    [398, 492, 1.8],
    [408, 504, 1.5],
    [426, 496, 1.9],
    [432, 512, 1.6],
    [402, 516, 1.5],
  ]) {
    fillPath(circlePath(px, py, pr), solid("#B89540", 0.72));
  }
  strokePath(foamChunk, { width: 3.1, color: INK });

  // Flap 3 & 4: Jagged outward-curling lower-front teal/canvas flaps flanking the burst mouth
  fillPath(
    polyPath([
      [144, 556],
      [238, 566],
      [212, 650],
      [148, 638],
    ]),
    solid("#081C24", 0.5)
  );
  const frontLeftTeal = new PathBuilder()
    .moveTo(140, 538)
    .lineTo(238, 556)
    .lineTo(226, 590)
    .lineTo(136, 574)
    .close();
  fillPath(frontLeftTeal, solid("#245E71"));
  strokePath(frontLeftTeal, { width: 3.6, color: INK });

  const frontLeftCurl = new PathBuilder()
    .moveTo(138, 562)
    .cubicTo(170, 556, 208, 564, 236, 576)
    .lineTo(216, 636)
    .lineTo(192, 610)
    .lineTo(168, 642)
    .cubicTo(148, 618, 138, 590, 138, 562)
    .close();
  fillPath(
    frontLeftCurl,
    linearGrad(188, 560, 184, 642, [
      [0.0, "#C7C2B4"],
      [0.45, "#E8E2D4"],
      [1.0, "#F6F2E7"],
    ])
  );
  strokePath(frontLeftCurl, { width: 3.7, color: INK });

  fillPath(
    polyPath([
      [378, 564],
      [482, 552],
      [470, 640],
      [394, 650],
    ]),
    solid("#081C24", 0.5)
  );
  const frontRightTeal = new PathBuilder()
    .moveTo(376, 556)
    .lineTo(480, 538)
    .lineTo(484, 574)
    .lineTo(386, 590)
    .close();
  fillPath(frontRightTeal, solid("#245E71"));
  strokePath(frontRightTeal, { width: 3.6, color: INK });

  const frontRightCurl = new PathBuilder()
    .moveTo(378, 576)
    .cubicTo(408, 562, 448, 556, 482, 562)
    .cubicTo(482, 590, 470, 618, 450, 640)
    .lineTo(428, 612)
    .lineTo(404, 644)
    .lineTo(378, 576)
    .close();
  fillPath(
    frontRightCurl,
    linearGrad(430, 558, 432, 644, [
      [0.0, "#C7C2B4"],
      [0.45, "#E8E2D4"],
      [1.0, "#F6F2E7"],
    ])
  );
  strokePath(frontRightCurl, { width: 3.7, color: INK });

  // Visible popped stitch threads along all 4 flaps
  for (const [x0, y0, x1, y1] of [
    [138, 412, 130, 401],
    [176, 420, 174, 407],
    [480, 410, 488, 399],
    [440, 418, 444, 405],
    [164, 636, 158, 649],
    [210, 632, 215, 646],
    [406, 640, 402, 653],
    [452, 636, 458, 648],
  ]) {
    strokePolyline(
      [
        [x0, y0],
        [x1, y1],
      ],
      { width: 1.8, color: "#EFE6D4", profile: "taperEnd" }
    );
  }

  // SPRUNG BRASS SAWTOOTH ZIPPER ALONG TORN FRONT MOUTH!
  // Drawn BEFORE the continuous volcano-to-waterfall eruption so the upper jaw tucks naturally BEHIND
  // the central erupting plume while both sprung left & right brass jaws frame the gaping mouth!
  const zipUpperPts: Pt[] = [];
  const zipLowerPts: Pt[] = [];
  const zipSteps = 28;
  for (let i = 0; i <= zipSteps; i++) {
    const t = i / zipSteps;
    const x = 148 + t * 324;
    const openAmt =
      t < 0.13 ? 0 : Math.sin(((t - 0.13) / 0.87) * Math.PI) * 42;
    zipUpperPts.push([x, 536 - openAmt * 0.85]);
    zipLowerPts.push([x, 540 + openAmt * 0.95]);
  }

  fillPath(
    polyPath([...zipUpperPts.slice(3), ...zipLowerPts.slice(3).reverse()]),
    solid("#071820")
  );

  strokePolyline(zipUpperPts, { width: 7.2, color: "#133540" });
  strokePolyline(zipLowerPts, { width: 7.2, color: "#133540" });
  strokePolyline(zipUpperPts, { width: 2.2, color: INK });
  strokePolyline(zipLowerPts, { width: 2.2, color: INK });

  const drawZipTeeth = (track: Pt[], dirSign: number): void => {
    for (let i = 2; i < track.length - 1; i++) {
      const [px, py] = track[i];
      const [nx, ny] = track[i + 1];
      const tx = nx - px;
      const ty = ny - py;
      const len = Math.max(1e-4, Math.hypot(tx, ty));
      const ux = tx / len;
      const uy = ty / len;
      const ox = -uy * dirSign;
      const oy = ux * dirSign;
      const tooth = polyPath([
        [px - ux * 2.2, py - uy * 2.2],
        [px + ux * 2.2, py + uy * 2.2],
        [px + ux * 1.5 + ox * 6.5, py + uy * 1.5 + oy * 6.5],
        [px - ux * 1.5 + ox * 6.5, py - uy * 1.5 + oy * 6.5],
      ]);
      fillPath(tooth, solid(i % 2 === 0 ? "#F6CE6C" : "#DDA83B"));
      strokePath(tooth, { width: 1.4, color: INK });
    }
  };
  drawZipTeeth(zipUpperPts, 1);
  drawZipTeeth(zipLowerPts, -1);

  // CONTINUOUS, BROADLY ERUPTING GEYSER PLUME & WATERFALL OUT OF THE CRATER (Zero mushroom-stem pinch!)
  // Broad crater-mouth billows fill x:176..372 at y:475..555 while keeping left slider (x≈192), right jaws & yellow foam (x:378..446) 100% clear!
  drawFluffCluster(
    [
      // Solid overlapping upper & mid volcano core
      { x: 276, y: 440, r: 58 },
      { x: 234, y: 456, r: 46 },
      { x: 320, y: 460, r: 48 },
      { x: 282, y: 506, r: 54 },
      // Asymmetrical geyser crown billowing up-left
      { x: 268, y: 344, r: 44 },
      { x: 232, y: 360, r: 28 },
      { x: 310, y: 366, r: 34 },
      { x: 346, y: 398, r: 28 },
      { x: 206, y: 398, r: 30 },
      // Broad mid & crater-mouth billows eliminating the hourglass/mushroom pinch!
      { x: 198, y: 444, r: 36 },
      { x: 168, y: 460, r: 20 },
      { x: 250, y: 406, r: 42 },
      { x: 318, y: 418, r: 40 },
      { x: 366, y: 450, r: 29 },
      { x: 212, y: 492, r: 36 },
      { x: 338, y: 504, r: 34 },
      // Tousled side tuft spilling over left armrest
      { x: 132, y: 486, r: 23 },
      { x: 106, y: 504, r: 18 },
      { x: 92, y: 516, r: 12 },
      // Broad waterfall tongue bursting through the gaping brass zipper jaws onto the rug!
      { x: 236, y: 534, r: 34 },
      { x: 288, y: 538, r: 42 },
      { x: 342, y: 544, r: 29 },
      { x: 236, y: 582, r: 38 },
      { x: 296, y: 590, r: 44 },
      { x: 348, y: 604, r: 28 },
      { x: 220, y: 632, r: 40 },
      { x: 284, y: 642, r: 46 },
      { x: 344, y: 650, r: 34 },
      { x: 380, y: 666, r: 22 },
      { x: 196, y: 684, r: 36 },
      { x: 258, y: 694, r: 48 },
      { x: 328, y: 698, r: 42 },
      { x: 388, y: 704, r: 30 },
    ],
    {
      inkWidth: 3.5,
      shadowOffset: [-4, 8],
      shadowColor: "#0D2630",
      shadowAlpha: 0.34,
      crimpCount: 8,
    }
  );

  // Crooked jammed brass zipper slider & pull-tab right at the left split point!
  const [sx, sy] = zipUpperPts[4];
  const sliderBody = polyPath([
    [sx - 10, sy - 6],
    [sx + 10, sy - 8],
    [sx + 11, sy + 8],
    [sx - 9, sy + 10],
  ]);
  fillPath(
    sliderBody,
    linearGrad(sx - 10, sy - 8, sx + 10, sy + 10, [
      [0.0, "#FDE394"],
      [0.5, "#E0AF4B"],
      [1.0, "#A47218"],
    ])
  );
  strokePath(sliderBody, { width: 2.5, color: INK });
  const pullTab = polyPath([
    [sx - 2, sy + 7],
    [sx + 6, sy + 6],
    [sx + 13, sy + 26],
    [sx + 3, sy + 28],
  ]);
  fillPath(pullTab, solid("#F5CC6A"));
  strokePath(pullTab, { width: 2.3, color: INK });

  // Frayed cream welt-piping cord draped organically off the left torn corner onto front-left fluff mound!
  const pipingCord = new PathBuilder()
    .moveTo(140, 538)
    .cubicTo(116, 594, 118, 660, 152, 704)
    .cubicTo(168, 724, 188, 732, 210, 736);
  strokePath(pipingCord, { width: 7.2, color: INK });
  strokePath(pipingCord, { width: 4.3, color: "#F2E8D4" });
  for (const [tx, ty] of [
    [222, 734],
    [221, 741],
    [216, 746],
  ]) {
    strokePolyline(
      [
        [210, 736],
        [tx, ty],
      ],
      { width: 1.8, color: "#F2E8D4", profile: "taperEnd" }
    );
  }
}

// ============================================================================
// Scene Layer 3: Sea of Exploded Fluff Drifts Surrounding the Dog on the Rug
// ============================================================================

function drawBackgroundRugFluff(): void {
  // Multi-scale organic back-left mound at base of waterfall (varied core, shoulder & peripheral tufts!)
  drawFluffCluster(
    [
      { x: 112, y: 762, r: 22 },
      { x: 152, y: 744, r: 36 },
      { x: 224, y: 730, r: 54 },
      { x: 296, y: 738, r: 48 },
      { x: 356, y: 726, r: 34 },
      { x: 412, y: 742, r: 44 },
      { x: 468, y: 756, r: 26 },
      { x: 506, y: 746, r: 32 },
      { x: 552, y: 758, r: 22 },
    ],
    {
      inkWidth: 3.4,
      shadowOffset: [0, 8],
      shadowColor: "#5C281B",
      shadowAlpha: 0.36,
      crimpCount: 4,
      fiberWisps: 3,
    }
  );

  // Continuous organic snowdrift sea wrapping ALL THE WAY behind & around both haunches and tail!
  drawFluffCluster(
    [
      { x: 516, y: 792, r: 28 },
      { x: 564, y: 778, r: 44 },
      { x: 616, y: 792, r: 32 },
      { x: 794, y: 786, r: 30 },
      { x: 842, y: 768, r: 46 },
      { x: 894, y: 756, r: 34 },
      { x: 932, y: 776, r: 22 },
      { x: 952, y: 792, r: 14 },
    ],
    {
      inkWidth: 3.4,
      shadowOffset: [0, 7],
      shadowColor: "#5C281B",
      shadowAlpha: 0.35,
      crimpCount: 3,
      fiberWisps: 3,
    }
  );

  // Asymmetrical mid-left snowdrift mounds (broken Y heights + multi-scale lobes, zero pearl rows!)
  drawFluffCluster(
    [
      { x: 84, y: 834, r: 18 },
      { x: 118, y: 816, r: 32 },
      { x: 182, y: 798, r: 54 },
      { x: 248, y: 814, r: 38 },
      { x: 312, y: 794, r: 50 },
      { x: 374, y: 818, r: 30 },
      { x: 432, y: 804, r: 44 },
      { x: 492, y: 824, r: 34 },
      { x: 546, y: 814, r: 40 },
      { x: 590, y: 836, r: 24 },
    ],
    {
      inkWidth: 3.6,
      shadowOffset: [0, 9],
      shadowColor: "#5A2519",
      shadowAlpha: 0.38,
      crimpCount: 5,
      fiberWisps: 3,
    }
  );

  // Mid-right tousled drift cradling the dog's right hip & sweeping feather tail
  drawFluffCluster(
    [
      { x: 824, y: 836, r: 28 },
      { x: 874, y: 818, r: 46 },
      { x: 924, y: 834, r: 30 },
      { x: 954, y: 852, r: 16 },
      { x: 858, y: 862, r: 32 },
      { x: 908, y: 868, r: 22 },
    ],
    {
      inkWidth: 3.5,
      shadowOffset: [0, 8],
      shadowColor: "#5A2519",
      shadowAlpha: 0.36,
      crimpCount: 3,
      fiberWisps: 2,
    }
  );
}

// ============================================================================
// Scene Layer 4: Sculpted Golden Retriever Hero ("Who, Me?! Good-Boy Sit")
// ============================================================================

function drawGoldenRetrieverHero(): void {
  // 1. Grounded contact shadow beneath dog on terracotta rug
  fillPath(
    ellipsePath(712, 902, 184, 46),
    radialGrad(
      712,
      902,
      184,
      46,
      [
        [0.0, "#35140C"],
        [0.68, "#562418"],
        [1.0, "#9A4B38"],
      ],
      0,
      0.66
    )
  );

  // 2. Lush, Gracefully Sweeping Plumed Golden-Retriever Feather Tail (Zero spiky horn!)
  const tailPlume = new PathBuilder()
    .moveTo(796, 836)
    // Upper golden tail spine sweeping smoothly up-right
    .cubicTo(840, 826, 892, 788, 938, 736)
    .cubicTo(950, 724, 962, 736, 952, 754)
    // Flowing multi-layered creamy-champagne feathered locks drooping gracefully underneath!
    .cubicTo(944, 774, 932, 794, 916, 808)
    .cubicTo(924, 816, 918, 828, 900, 834)
    .cubicTo(892, 838, 882, 842, 872, 844)
    .cubicTo(880, 852, 872, 864, 854, 868)
    .cubicTo(834, 874, 810, 874, 792, 866)
    .close();
  fillPath(
    tailPlume,
    linearGrad(890, 736, 848, 870, [
      [0.0, "#EFA846"],
      [0.36, "#F8D482"],
      [0.78, "#FFF2C8"],
      [1.0, "#DF9536"],
    ])
  );
  setClipPath(tailPlume);
  // Rich golden upper tail spine shading + soft cream feather-plume locks
  strokePath(
    new PathBuilder().moveTo(800, 838).cubicTo(846, 826, 896, 788, 946, 736),
    { width: 16, color: "#DC8B2B", alpha: 0.58, profile: "taperEnd" }
  );
  for (const [ax, ay, cx, cy, bx, by] of [
    [834, 848, 864, 856, 888, 836],
    [870, 824, 898, 830, 922, 804],
    [902, 792, 926, 792, 946, 758],
  ]) {
    strokePath(new PathBuilder().moveTo(ax, ay).quadTo(cx, cy, bx, by), {
      width: 2.2,
      color: "#D3862C",
      alpha: 0.55,
      profile: "taperBoth",
    });
  }
  clearClip();
  strokePath(tailPlume, { width: 4.4, color: INK });

  // 3. Seated Muscular Hindquarters / Haunches & Tucked Hind Paws
  const leftHaunch = new PathBuilder()
    .moveTo(622, 650)
    .cubicTo(574, 692, 550, 764, 564, 834)
    .cubicTo(570, 870, 594, 888, 626, 892)
    .lineTo(656, 884)
    .cubicTo(654, 810, 654, 724, 646, 656)
    .close();
  fillPath(
    leftHaunch,
    linearGrad(644, 668, 562, 868, [
      [0.0, "#E39636"],
      [0.55, "#CA7922"],
      [1.0, "#AE6119"],
    ])
  );
  strokePath(leftHaunch, { width: 4.8, color: INK });

  const leftHindPaw = new PathBuilder()
    .moveTo(574, 872)
    .cubicTo(554, 876, 550, 898, 568, 902)
    .lineTo(618, 902)
    .cubicTo(628, 902, 630, 882, 616, 874)
    .close();
  fillPath(
    leftHindPaw,
    linearGrad(590, 870, 590, 902, [
      [0.0, "#EAA64B"],
      [1.0, "#C37422"],
    ])
  );
  strokePath(leftHindPaw, { width: 4.2, color: INK });
  strokePath(new PathBuilder().moveTo(580, 882).quadTo(576, 892, 578, 901), {
    width: 2.2,
    color: INK,
  });
  strokePath(new PathBuilder().moveTo(597, 882).quadTo(594, 892, 596, 901), {
    width: 2.2,
    color: INK,
  });

  const rightHaunch = new PathBuilder()
    .moveTo(790, 650)
    .cubicTo(838, 690, 862, 762, 850, 834)
    .cubicTo(844, 870, 820, 888, 788, 892)
    .lineTo(758, 884)
    .cubicTo(760, 810, 760, 724, 766, 656)
    .close();
  fillPath(
    rightHaunch,
    linearGrad(848, 686, 762, 870, [
      [0.0, "#FAD67C"],
      [0.48, "#EDA544"],
      [1.0, "#C97821"],
    ])
  );
  strokePath(rightHaunch, { width: 4.8, color: INK });

  const rightHindPaw = new PathBuilder()
    .moveTo(840, 872)
    .cubicTo(860, 876, 864, 898, 846, 902)
    .lineTo(796, 902)
    .cubicTo(786, 902, 784, 882, 798, 874)
    .close();
  fillPath(
    rightHindPaw,
    linearGrad(824, 870, 824, 902, [
      [0.0, "#F8CC72"],
      [1.0, "#D38429"],
    ])
  );
  strokePath(rightHindPaw, { width: 4.2, color: INK });
  strokePath(new PathBuilder().moveTo(817, 882).quadTo(820, 892, 818, 901), {
    width: 2.2,
    color: INK,
  });
  strokePath(new PathBuilder().moveTo(834, 882).quadTo(838, 892, 836, 901), {
    width: 2.2,
    color: INK,
  });

  // 4. Sculpted Neck, Athletic Shoulders & Soft Curved Underbelly (No flat dark vertical bar!)
  const torso = new PathBuilder()
    .moveTo(622, 382)
    .cubicTo(612, 434, 586, 496, 586, 568)
    .cubicTo(586, 626, 608, 676, 624, 724)
    .lineTo(652, 816)
    .cubicTo(684, 834, 730, 834, 762, 816)
    .lineTo(790, 724)
    .cubicTo(806, 676, 826, 626, 826, 568)
    .cubicTo(826, 496, 796, 434, 784, 382)
    .close();
  fillPath(
    torso,
    linearGrad(818, 430, 594, 780, [
      [0.0, "#FDE394"],
      [0.38, "#F1AE4D"],
      [0.74, "#DC8B2D"],
      [1.0, "#BD6C1E"],
    ])
  );
  setClipPath(torso);
  // Soft warm curved underbelly shading (blends organically instead of a harsh dark stripe)
  fillPath(
    ellipsePath(707, 768, 56, 82),
    radialGrad(
      707,
      788,
      56,
      82,
      [
        [0.0, "#B4641B"],
        [0.65, "#CE7D27"],
        [1.0, "#E79D3E"],
      ],
      0,
      0.78
    )
  );
  clearClip();
  strokePath(torso, { width: 4.8, color: INK });

  // 5. Tapered Muscular Forelegs & Rounder Expressive Parallel Golden Paws!
  const leftLeg = new PathBuilder()
    .moveTo(616, 646)
    .cubicTo(608, 674, 608, 696, 614, 712)
    .quadTo(620, 716, 622, 722)
    .cubicTo(624, 770, 630, 824, 634, 870)
    // Plump, rounded cat-like golden paw!
    .cubicTo(612, 876, 606, 904, 618, 918)
    .cubicTo(628, 926, 686, 926, 696, 918)
    .cubicTo(706, 906, 700, 880, 686, 870)
    .cubicTo(688, 820, 694, 742, 698, 674)
    .close();
  fillPath(
    leftLeg,
    linearGrad(688, 656, 614, 916, [
      [0.0, "#F6C064"],
      [0.48, "#E79E3F"],
      [0.84, "#F9D182"],
      [1.0, "#D5872D"],
    ])
  );
  setClipPath(leftLeg);
  fillPath(
    ellipsePath(656, 892, 40, 22),
    radialGrad(
      660,
      886,
      40,
      22,
      [
        [0.0, "#FFF4CE"],
        [1.0, "#E9A447"],
      ],
      0,
      0.8
    )
  );
  clearClip();
  const leftLegOutline = new PathBuilder()
    .moveTo(616, 662)
    .cubicTo(608, 680, 608, 698, 614, 712)
    .quadTo(620, 716, 622, 722)
    .cubicTo(624, 770, 630, 824, 634, 870)
    .cubicTo(612, 876, 606, 904, 618, 918)
    .cubicTo(628, 926, 686, 926, 696, 918)
    .cubicTo(706, 906, 700, 880, 686, 870)
    .cubicTo(688, 820, 694, 746, 697, 684);
  strokePath(leftLegOutline, { width: 4.8, color: INK });

  for (const [tx0, ty0, cx, cy, tx1, ty1] of [
    [635, 890, 631, 906, 634, 922],
    [656, 888, 655, 906, 656, 923],
    [677, 890, 680, 906, 677, 922],
  ]) {
    strokePath(new PathBuilder().moveTo(tx0, ty0).quadTo(cx, cy, tx1, ty1), {
      width: 2.6,
      color: INK,
      profile: "taperStart",
      endScale: 0.45,
    });
  }

  const rightLeg = new PathBuilder()
    .moveTo(798, 646)
    .cubicTo(806, 674, 806, 696, 800, 712)
    .quadTo(794, 716, 792, 722)
    .cubicTo(790, 770, 784, 824, 780, 870)
    .cubicTo(802, 876, 808, 904, 796, 918)
    .cubicTo(786, 926, 728, 926, 718, 918)
    .cubicTo(708, 906, 714, 880, 728, 870)
    .cubicTo(726, 820, 720, 742, 716, 674)
    .close();
  fillPath(
    rightLeg,
    linearGrad(798, 656, 718, 916, [
      [0.0, "#FDE397"],
      [0.45, "#F1AF4F"],
      [0.84, "#FCE3A3"],
      [1.0, "#D98B2F"],
    ])
  );
  setClipPath(rightLeg);
  fillPath(
    ellipsePath(758, 892, 40, 22),
    radialGrad(
      764,
      886,
      40,
      22,
      [
        [0.0, "#FFF7D8"],
        [1.0, "#ECA84B"],
      ],
      0,
      0.84
    )
  );
  clearClip();
  const rightLegOutline = new PathBuilder()
    .moveTo(798, 662)
    .cubicTo(806, 680, 806, 698, 800, 712)
    .quadTo(794, 716, 792, 722)
    .cubicTo(790, 770, 784, 824, 780, 870)
    .cubicTo(802, 876, 808, 904, 796, 918)
    .cubicTo(786, 926, 728, 926, 718, 918)
    .cubicTo(708, 906, 714, 880, 728, 870)
    .cubicTo(726, 820, 720, 746, 717, 684);
  strokePath(rightLegOutline, { width: 4.8, color: INK });

  for (const [tx0, ty0, cx, cy, tx1, ty1] of [
    [737, 890, 734, 906, 737, 922],
    [758, 888, 759, 906, 758, 923],
    [779, 890, 783, 906, 780, 922],
  ]) {
    strokePath(new PathBuilder().moveTo(tx0, ty0).quadTo(cx, cy, tx1, ty1), {
      width: 2.6,
      color: INK,
      profile: "taperStart",
      endScale: 0.45,
    });
  }

  // 6. Broad, Proud Heart-Shaped Golden-Champagne Chest Ruff (Soft Rounded Shoulder Fur Locks!)
  const chestRuff = new PathBuilder()
    .moveTo(618, 392)
    // Fuller, softly rounded left golden shoulder/mane lock (zero sharp triangular spike!)
    .cubicTo(596, 422, 578, 452, 580, 480)
    .cubicTo(581, 490, 586, 496, 591, 500)
    .cubicTo(572, 532, 570, 570, 588, 606)
    .cubicTo(581, 614, 581, 622, 585, 628)
    .cubicTo(602, 656, 628, 678, 658, 694)
    .quadTo(657, 702, 663, 706)
    .cubicTo(678, 708, 692, 700, 702, 690)
    .cubicTo(706, 706, 714, 708, 722, 692)
    .cubicTo(736, 702, 752, 704, 764, 694)
    .cubicTo(792, 676, 814, 650, 825, 622)
    .cubicTo(826, 614, 822, 608, 816, 604)
    .cubicTo(832, 568, 830, 528, 813, 496)
    // Softly rounded right shoulder fur lock
    .cubicTo(820, 490, 824, 482, 822, 470)
    .cubicTo(818, 444, 800, 418, 784, 392)
    .close();
  fillPath(
    chestRuff,
    radialGrad(738, 528, 172, 182, [
      [0.0, "#FFF9E5"],
      [0.46, "#FDE6AF"],
      [0.8, "#F2C36F"],
      [1.0, "#DF9D40"],
    ])
  );

  setClipPath(chestRuff);
  // Soft warm 3D cast shadow beneath lifted chin onto upper neck ruff
  fillPath(
    ellipsePath(706, 412, 92, 46, 0.14),
    radialGrad(
      706,
      402,
      92,
      46,
      [
        [0.0, "#AD601A"],
        [0.68, "#CF832E"],
        [1.0, "#FDE6AF"],
      ],
      0.14,
      0.55
    )
  );
  // Layered feathery golden-cream fur locks following the heart-shaped chest volume
  for (const [ax, ay, cx, cy, bx, by] of [
    [608, 498, 626, 530, 648, 514],
    [664, 524, 694, 558, 722, 526],
    [742, 520, 764, 542, 784, 506],
    [618, 578, 642, 612, 668, 594],
    [690, 598, 714, 632, 738, 596],
    [752, 584, 774, 608, 792, 574],
    [654, 650, 678, 678, 698, 658],
    [722, 656, 744, 676, 766, 646],
  ]) {
    strokePath(new PathBuilder().moveTo(ax, ay).quadTo(cx, cy, bx, by), {
      width: 2.3,
      color: "#CA8633",
      alpha: 0.56,
      profile: "taperBoth",
    });
  }
  clearClip();

  const chestOutline = new PathBuilder()
    .moveTo(612, 408)
    .cubicTo(595, 430, 579, 456, 580, 480)
    .cubicTo(581, 490, 586, 496, 591, 500)
    .cubicTo(572, 532, 570, 570, 588, 606)
    .cubicTo(581, 614, 581, 622, 585, 628)
    .cubicTo(602, 656, 628, 678, 658, 694)
    .quadTo(657, 702, 663, 706)
    .cubicTo(678, 708, 692, 700, 702, 690)
    .cubicTo(706, 706, 714, 708, 722, 692)
    .cubicTo(736, 702, 752, 704, 764, 694)
    .cubicTo(792, 676, 814, 650, 825, 622)
    .cubicTo(826, 614, 822, 608, 816, 604)
    .cubicTo(832, 568, 830, 528, 813, 496)
    .cubicTo(820, 490, 824, 482, 822, 470)
    .cubicTo(818, 446, 802, 424, 788, 406);
  strokePath(chestOutline, { width: 4.6, color: INK, profile: "taperBoth", endScale: 0.45 });

  // ==========================================================================
  // 7. LIFTED GOLDEN RETRIEVER HEAD (Crown ~42px Above Sofa + Subtle 3/4 Turn Away!)
  // ==========================================================================
  // HEAD_CY = 304 lifts crown to y ≈ 170..180 (40+ px cleanly above sofa top y=214, ZERO tangent!)
  // Features shifted +11px right in local space so head turns subtly 3/4 viewer-right AWAY from wreckage!
  const HEAD_CX = 708;
  const HEAD_CY = 304;
  const HEAD_ROT = (10.5 * Math.PI) / 180;
  const cosH = Math.cos(HEAD_ROT);
  const sinH = Math.sin(HEAD_ROT);
  const hxf = (lx: number, ly: number): Pt => [
    HEAD_CX + lx * cosH - ly * sinH,
    HEAD_CY + lx * sinH + ly * cosH,
  ];

  // 7A. Velvety Feathered Triangular-Oval Golden-Retriever Drop Ears (Zero kidney beans!)
  // Sofa-facing left ear: broader 3/4 view with wavy feathered golden fur locks
  const leftEarLocal = new PathBuilder()
    .moveTo(-78, -94)
    .cubicTo(-108, -98, -134, -82, -148, -48)
    .cubicTo(-162, -14, -172, 24, -162, 56)
    .quadTo(-168, 64, -156, 72)
    .cubicTo(-148, 86, -130, 90, -116, 76)
    .quadTo(-108, 66, -104, 54)
    .cubicTo(-94, 28, -90, -6, -88, -40)
    .close();
  const leftEar = leftEarLocal.mapPoints(hxf);
  fillPath(
    leftEar,
    linearGrad(hxf(-118, -94)[0], hxf(-118, -94)[1], hxf(-142, 84)[0], hxf(-142, 84)[1], [
      [0.0, "#EDA140"],
      [0.36, "#C87222"],
      [0.78, "#A65516"],
      [1.0, "#8E4410"],
    ])
  );
  setClipPath(leftEar);
  fillPath(
    new PathBuilder()
      .moveTo(-88, -48)
      .cubicTo(-112, -10, -118, 42, -104, 82)
      .lineTo(-76, 78)
      .lineTo(-76, -52)
      .close()
      .mapPoints(hxf),
    solid("#75350B", 0.46)
  );
  strokePath(
    new PathBuilder().moveTo(-90, -84).cubicTo(-124, -74, -144, -36, -150, 14).mapPoints(hxf),
    { width: 9, color: "#F8BF66", alpha: 0.44, profile: "taperBoth" }
  );
  // Delicate interior ear-feather fur lines
  strokePath(
    new PathBuilder().moveTo(-132, 10).quadTo(-142, 42, -136, 70).mapPoints(hxf),
    { width: 2.0, color: "#7E3B0E", alpha: 0.65, profile: "taperBoth" }
  );
  clearClip();
  strokePath(leftEar, { width: 4.8, color: INK });

  // Turned-away right ear: slightly foreshortened velvety triangular-oval drop ear
  const rightEarLocal = new PathBuilder()
    .moveTo(74, -92)
    .cubicTo(100, -96, 124, -80, 136, -46)
    .cubicTo(148, -12, 156, 24, 148, 54)
    .quadTo(152, 62, 142, 70)
    .cubicTo(134, 82, 118, 84, 106, 70)
    .cubicTo(94, 48, 88, 10, 84, -34)
    .close();
  const rightEar = rightEarLocal.mapPoints(hxf);
  fillPath(
    rightEar,
    linearGrad(hxf(116, -92)[0], hxf(116, -92)[1], hxf(132, 80)[0], hxf(132, 80)[1], [
      [0.0, "#F5B04F"],
      [0.42, "#CE7825"],
      [1.0, "#9C4E14"],
    ])
  );
  setClipPath(rightEar);
  fillPath(
    new PathBuilder()
      .moveTo(84, -48)
      .cubicTo(106, -10, 110, 40, 98, 76)
      .lineTo(72, 72)
      .lineTo(72, -52)
      .close()
      .mapPoints(hxf),
    solid("#7A380C", 0.44)
  );
  strokePath(
    new PathBuilder().moveTo(86, -82).quadTo(120, -70, 134, -26).mapPoints(hxf),
    { width: 8, color: "#FDD482", alpha: 0.5, profile: "taperBoth" }
  );
  clearClip();
  strokePath(rightEar, { width: 4.8, color: INK });

  // 7B. Sculpted 3/4 Golden Retriever Skull Dome, Fuller Left Cheek Ruff & Smooth Neck Blend
  const headLocal = new PathBuilder()
    .moveTo(4, -124)
    // Right skull & temple (slightly foreshortened for 3/4 turn right)
    .cubicTo(46, -124, 82, -104, 94, -70)
    .cubicTo(102, -48, 100, -20, 106, 2)
    .cubicTo(114, 18, 120, 32, 114, 46)
    .quadTo(108, 48, 105, 51)
    .cubicTo(110, 62, 104, 74, 90, 82)
    // Smooth jaw curve centered slightly right (+8)
    .cubicTo(72, 94, 42, 104, 8, 104)
    .cubicTo(-34, 104, -74, 94, -98, 82)
    // Fuller, broader feathered left cheek ruff (turned away from wreckage!)
    .cubicTo(-116, 74, -124, 60, -116, 48)
    .quadTo(-122, 46, -130, 42)
    .cubicTo(-136, 28, -124, 12, -114, -6)
    .cubicTo(-108, -26, -108, -52, -98, -72)
    .cubicTo(-82, -106, -40, -124, 4, -124)
    .close();
  const headPath = headLocal.mapPoints(hxf);
  fillPath(
    headPath,
    linearGrad(hxf(58, -86)[0], hxf(58, -86)[1], hxf(-88, 86)[0], hxf(-88, 86)[1], [
      [0.0, "#FEE69C"],
      [0.42, "#F3B04E"],
      [0.82, "#DD8C2D"],
      [1.0, "#C6731F"],
    ])
  );

  setClipPath(headPath);
  // Warm amber 3D snout-side & eye-socket sculpting
  fillPath(
    ellipsePath(hxf(10, 8)[0], hxf(10, 8)[1], 74, 48, HEAD_ROT),
    radialGrad(
      hxf(10, 8)[0],
      hxf(10, 8)[1],
      74,
      48,
      [
        [0.0, "#D68225"],
        [1.0, "#F3B04E"],
      ],
      HEAD_ROT,
      0.35
    )
  );
  // Soft cream-champagne 3/4 facial mask & cheek glow
  fillPath(
    ellipsePath(hxf(11, 46)[0], hxf(11, 46)[1], 86, 62, HEAD_ROT),
    radialGrad(
      hxf(14, 44)[0],
      hxf(14, 44)[1],
      86,
      62,
      [
        [0.0, "#FFF7D8"],
        [0.65, "#FAE0A0"],
        [1.0, "#EEA848"],
      ],
      HEAD_ROT,
      0.86
    )
  );
  // Soft cream inner puppy-brow pads (shifted +9..+10px right with 3/4 turn)
  fillPath(
    ellipsePath(hxf(-30, -54)[0], hxf(-30, -54)[1], 28, 17, HEAD_ROT - 0.2),
    radialGrad(
      hxf(-30, -54)[0],
      hxf(-30, -54)[1],
      28,
      17,
      [
        [0.0, "#FFF5D0"],
        [1.0, "#F3B04E"],
      ],
      HEAD_ROT,
      0.76
    )
  );
  fillPath(
    ellipsePath(hxf(50, -54)[0], hxf(50, -54)[1], 27, 17, HEAD_ROT + 0.2),
    radialGrad(
      hxf(50, -54)[0],
      hxf(50, -54)[1],
      27,
      17,
      [
        [0.0, "#FFF8DC"],
        [1.0, "#F7C064"],
      ],
      HEAD_ROT,
      0.8
    )
  );
  // Soft feathered cheek-fur strokes blending jaw into neck ruff
  for (const [ax, ay, cx, cy, bx, by] of [
    [-102, 32, -96, 56, -82, 72],
    [-68, 86, -54, 98, -38, 96],
    [68, 84, 58, 96, 44, 95],
  ]) {
    strokePath(new PathBuilder().moveTo(ax, ay).quadTo(cx, cy, bx, by).mapPoints(hxf), {
      width: 2.1,
      color: "#C47521",
      alpha: 0.58,
      profile: "taperBoth",
    });
  }
  clearClip();

  // Outer skull & cheek ruff ink line tapering gently open at throat so head & neck blend seamlessly!
  const headUpperInk = new PathBuilder()
    .moveTo(-66, 92)
    .cubicTo(-80, 88, -90, 85, -98, 82)
    .cubicTo(-116, 74, -124, 60, -116, 48)
    .quadTo(-122, 46, -130, 42)
    .cubicTo(-136, 28, -124, 12, -114, -6)
    .cubicTo(-108, -26, -108, -52, -98, -72)
    .cubicTo(-82, -106, -40, -124, 4, -124)
    .cubicTo(46, -124, 82, -104, 94, -70)
    .cubicTo(102, -48, 100, -20, 106, 2)
    .cubicTo(114, 18, 120, 32, 114, 46)
    .quadTo(108, 48, 105, 51)
    .cubicTo(110, 62, 104, 74, 90, 82)
    .cubicTo(82, 86, 74, 89, 62, 92)
    .mapPoints(hxf);
  strokePath(headUpperInk, {
    width: 5.0,
    color: INK,
    profile: "taperBoth",
    endScale: 0.25,
  });
  // Soft subtle chin tuft hint under the puffed muzzle (no pasted-on collar ring!)
  strokePath(
    new PathBuilder().moveTo(-18, 99).quadTo(11, 105, 36, 98).mapPoints(hxf),
    { width: 2.8, color: INK, alpha: 0.85, profile: "taperBoth", endScale: 0.15 }
  );

  // Cute golden crown fur locks rising cleanly into the warm oatmeal-sage wall space
  fillPath(
    polyPath([
      hxf(-10, -122),
      hxf(1, -136),
      hxf(9, -125),
      hxf(18, -133),
      hxf(23, -121),
    ]),
    solid("#FEE69C")
  );
  strokePath(
    new PathBuilder()
      .moveTo(-10, -123)
      .quadTo(1, -137, 9, -126)
      .quadTo(18, -134, 23, -122)
      .mapPoints(hxf),
    { width: 3.7, color: INK, profile: "taperBoth" }
  );

  // 7C. Prim Puffed-Cheek Sealed W-Muzzle (Shifted +11px Right for 3/4 Turn, Holding Breath!)
  const [chinX, chinY] = hxf(11, 75);
  fillPath(
    ellipsePath(chinX, chinY, 34, 18, HEAD_ROT),
    linearGrad(hxf(11, 62)[0], hxf(11, 62)[1], hxf(11, 90)[0], hxf(11, 90)[1], [
      [0.0, "#E7A855"],
      [0.45, "#FAE2AA"],
      [1.0, "#D8923E"],
    ])
  );
  strokePath(
    new PathBuilder().moveTo(-12, 80).quadTo(11, 88, 34, 79).mapPoints(hxf),
    { width: 2.2, color: "#B86E22", alpha: 0.72, profile: "taperBoth" }
  );

  // Plump, rounded puffed cream whisker pads centered around lx = +11 ("whistling-innocent!")
  const muzzlePads = new PathBuilder()
    .moveTo(-14, -10)
    .cubicTo(-24, 12, -46, 28, -46, 49)
    .cubicTo(-46, 68, -16, 74, 12, 59)
    .cubicTo(38, 74, 64, 68, 64, 49)
    .cubicTo(64, 28, 42, 12, 34, -10)
    .close()
    .mapPoints(hxf);
  fillPath(
    muzzlePads,
    radialGrad(
      hxf(18, 40)[0],
      hxf(18, 40)[1],
      62,
      54,
      [
        [0.0, "#FFFDF4"],
        [0.58, "#FDF1C8"],
        [1.0, "#ECC070"],
      ],
      HEAD_ROT,
      0.97
    )
  );
  // Extra plump cheek-puff highlights on left & right whisker pillows
  fillPath(
    ellipsePath(hxf(-16, 48)[0], hxf(-16, 48)[1], 24, 18, HEAD_ROT),
    radialGrad(
      hxf(-14, 45)[0],
      hxf(-14, 45)[1],
      24,
      18,
      [
        [0.0, "#FFFFFF"],
        [1.0, "#FDF1C8"],
      ],
      HEAD_ROT,
      0.45
    )
  );
  fillPath(
    ellipsePath(hxf(38, 48)[0], hxf(38, 48)[1], 22, 18, HEAD_ROT),
    radialGrad(
      hxf(40, 45)[0],
      hxf(40, 45)[1],
      22,
      18,
      [
        [0.0, "#FFFFFF"],
        [1.0, "#FDF1C8"],
      ],
      HEAD_ROT,
      0.45
    )
  );

  // Warm honey bridge shading on 3/4 snout ridge
  fillPath(
    ellipsePath(hxf(11, 2)[0], hxf(11, 2)[1], 22, 16, HEAD_ROT),
    radialGrad(
      hxf(13, 0)[0],
      hxf(13, 0)[1],
      22,
      16,
      [
        [0.0, "#F7CD7C"],
        [1.0, "#FCEAB9"],
      ],
      HEAD_ROT,
      0.78
    )
  );
  strokePath(
    new PathBuilder().moveTo(-14, -2).quadTo(-26, 16, -38, 30).mapPoints(hxf),
    { width: 2.2, color: "#C98230", alpha: 0.62, profile: "taperBoth" }
  );
  strokePath(
    new PathBuilder().moveTo(34, -2).quadTo(44, 16, 54, 30).mapPoints(hxf),
    { width: 2.0, color: "#C98230", alpha: 0.48, profile: "taperBoth" }
  );

  // Soft warm shadow directly beneath compact sealed W-lip
  strokePath(
    new PathBuilder()
      .moveTo(-34, 46)
      .cubicTo(-24, 66, -2, 69, 12, 57)
      .cubicTo(26, 69, 46, 66, 55, 46)
      .mapPoints(hxf),
    { width: 5.0, color: "#B86D22", alpha: 0.44, profile: "taperBoth" }
  );

  // Whisker follicle dots & fine curved whiskers on puffed pads
  for (const [fx, fy] of [
    [-18, 44],
    [-26, 50],
    [-14, 53],
    [38, 44],
    [46, 50],
    [35, 53],
  ]) {
    const [wx, wy] = hxf(fx, fy);
    fillPath(circlePath(wx, wy, 1.6), solid(INK, 0.72));
  }
  for (const [x0, y0, cx, cy, x1, y1] of [
    [-34, 44, -76, 36, -118, 42],
    [-36, 51, -78, 50, -120, 60],
    [-32, 57, -68, 63, -102, 74],
    [50, 44, 86, 38, 120, 44],
    [52, 51, 88, 51, 122, 61],
    [48, 57, 80, 63, 108, 74],
  ]) {
    strokePath(
      new PathBuilder().moveTo(x0, y0).quadTo(cx, cy, x1, y1).mapPoints(hxf),
      {
        width: 1.45,
        color: "#4A3124",
        alpha: 0.68,
        profile: "taperEnd",
        endScale: 0.25,
      }
    );
  }

  // SHOWSTOPPER CLUE A: Teased Polyfill Tuft PINCHED INSIDE the Left Corner of the Closed W-Lip!
  // Drawn with a tapered stem tucking directly into (-16, 58), THEN clamped over by the sealed W-lip ink!
  const clampedTuftShadow = new PathBuilder()
    .moveTo(-14, 58)
    .cubicTo(-26, 56, -44, 56, -54, 66)
    .cubicTo(-58, 76, -42, 84, -30, 77)
    .cubicTo(-22, 73, -18, 64, -14, 58)
    .close()
    .mapPoints(hxf);
  fillPath(clampedTuftShadow, solid("#8C4D19", 0.38));

  const clampedStem = new PathBuilder()
    .moveTo(-14, 57)
    .cubicTo(-24, 52, -38, 49, -48, 56)
    .quadTo(-58, 60, -54, 70)
    .quadTo(-48, 80, -36, 75)
    .quadTo(-28, 78, -22, 70)
    .cubicTo(-19, 65, -16, 61, -14, 57)
    .close()
    .mapPoints(hxf);
  fillPath(
    clampedStem,
    linearGrad(hxf(-38, 50)[0], hxf(-38, 50)[1], hxf(-44, 78)[0], hxf(-44, 78)[1], [
      [0.0, "#FFFFFF"],
      [0.62, "#F6F2EA"],
      [1.0, "#C3D9EE"],
    ])
  );
  strokePath(clampedStem, { width: 2.7, color: INK });
  // 3 fine trailing white cotton wisps fanning off the pinched lip tuft!
  for (const [x0, y0, cx, cy, x1, y1] of [
    [-52, 62, -64, 60, -72, 65],
    [-50, 71, -60, 75, -67, 82],
    [-36, 75, -40, 84, -46, 89],
  ]) {
    const wispP = new PathBuilder().moveTo(x0, y0).quadTo(cx, cy, x1, y1).mapPoints(hxf);
    strokePath(wispP, { width: 3.4, color: INK, profile: "taperEnd", endScale: 0.15 });
    strokePath(wispP, { width: 1.9, color: "#FFFFFF", profile: "taperEnd", endScale: 0.2 });
  }

  // Tighter, Primly Upturned Sealed W-Mouth (-33..+54 around philtrum x=+12) CLAMPING the tuft!
  strokePath(new PathBuilder().moveTo(12, 38).lineTo(12, 55).mapPoints(hxf), {
    width: 3.5,
    color: INK,
  });
  strokePath(
    new PathBuilder()
      .moveTo(12, 55)
      .cubicTo(2, 67, -20, 65, -33, 45)
      .mapPoints(hxf),
    { width: 3.9, color: INK, profile: "comic" }
  );
  strokePath(
    new PathBuilder()
      .moveTo(12, 55)
      .cubicTo(22, 67, 43, 65, 54, 45)
      .mapPoints(hxf),
    { width: 3.9, color: INK, profile: "comic" }
  );
  // Pinched puffed-cheek breath-holding dimple creases!
  strokePath(
    new PathBuilder().moveTo(-39, 39).quadTo(-35, 47, -28, 51).mapPoints(hxf),
    { width: 2.9, color: INK, profile: "taperBoth" }
  );
  strokePath(
    new PathBuilder().moveTo(60, 39).quadTo(56, 47, 49, 51).mapPoints(hxf),
    { width: 2.9, color: INK, profile: "taperBoth" }
  );

  // 7D. Glossy Dark Espresso Heart-Oval Nose (Shifted +12px Right for 3/4 Turn, 100% Unobstructed!)
  const nosePath = new PathBuilder()
    .moveTo(12, 7)
    .cubicTo(27, 6, 38, 12, 38, 22)
    .cubicTo(38, 33, 25, 40, 12, 41)
    .cubicTo(-1, 40, -15, 33, -15, 22)
    .cubicTo(-15, 12, -3, 6, 12, 7)
    .close()
    .mapPoints(hxf);
  fillPath(
    nosePath,
    linearGrad(hxf(16, 7)[0], hxf(16, 7)[1], hxf(8, 41)[0], hxf(8, 41)[1], [
      [0.0, "#483026"],
      [0.45, "#251611"],
      [1.0, "#140B08"],
    ])
  );
  fillPath(
    ellipsePath(hxf(0, 27)[0], hxf(0, 27)[1], 5.5, 3.2, HEAD_ROT + 0.45),
    solid("#0E0705")
  );
  fillPath(
    ellipsePath(hxf(24, 27)[0], hxf(24, 27)[1], 5.3, 3.2, HEAD_ROT - 0.45),
    solid("#0E0705")
  );
  const noseShine = new PathBuilder()
    .moveTo(-3, 14)
    .cubicTo(7, 10, 20, 10, 27, 14)
    .cubicTo(20, 17, 7, 17, -3, 14)
    .close()
    .mapPoints(hxf);
  fillPath(noseShine, solid("#FFF6EA", 0.86));
  fillPath(
    circlePath(hxf(29, 18)[0], hxf(29, 18)[1], 2.2),
    solid("#FFF6EA", 0.74)
  );
  strokePath(nosePath, { width: 3.5, color: INK });

  // SHOWSTOPPER CLUE B (from C01): Crisp Snow-White Stem-Free Puff Perched on Upper-Left Nose Crest!
  // Nudged softly onto the upper-left nose crest (+7.5, +2.5), well clear of the left eye rim!
  drawFluffCluster(
    [
      { x: hxf(1.5, 4.5)[0], y: hxf(1.5, 4.5)[1], r: 5.5 },
      { x: hxf(8.0, 1.8)[0], y: hxf(8.0, 1.8)[1], r: 6.8 },
      { x: hxf(13.8, 5.2)[0], y: hxf(13.8, 5.2)[1], r: 4.9 },
    ],
    {
      inkWidth: 2.1,
      shadowOffset: [1, 2.0],
      shadowColor: "#8A4A16",
      shadowAlpha: 0.36,
      crownColor: "#FFFFFF",
      bodyColor: "#FAF8F3",
      coolShadow: "#D2E4F4",
      crimpCount: 0,
    }
  );

  // 7E. Iconic Comedic Side-Up Ceiling Gaze (~54x46 Soulful Eyes + Bold White Sclera Crescents!)
  const drawExpressiveEye = (ex: number, ey: number, isLeft: boolean): void => {
    const tilt = isLeft ? -0.05 : 0.05;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const exf = (ux: number, uy: number): Pt =>
      hxf(ex + ux * cosT - uy * sinT, ey + ux * sinT + uy * cosT);

    // Wide, bright soulful puppy-eye opening (~54x46 px in local coords)
    const eyeShape = new PathBuilder()
      .moveTo(-27, 2)
      .cubicTo(-23, -19, -8, -24, 2, -23)
      .cubicTo(17, -22, 27, -11, 27, 3)
      .cubicTo(26, 18, 12, 23, -1, 23)
      .cubicTo(-16, 23, -26, 15, -27, 2)
      .close()
      .mapPoints(exf);

    fillPath(eyeShape, solid("#FFFDF9"));

    setClipPath(eyeShape);
    // Soft cool shadow rim along upper & left sclera border so white crescent gleams with 3D depth!
    fillPath(
      new PathBuilder()
        .moveTo(-30, -26)
        .lineTo(30, -26)
        .lineTo(30, -9)
        .quadTo(0, -16, -30, -6)
        .close()
        .mapPoints(exf),
      solid("#C9D8E6", 0.62)
    );

    // Honey-amber iris & pupil rolled FAR UPPER-RIGHT (gx = +11.6, gy = -7.6)!
    // Exposes a BOLD, HILARIOUS bright-white sclera crescent along the entire lower & cushion-facing left rim!
    const [ix, iy] = exf(11.6, -7.6);
    const irisR = 19.0;
    fillPath(circlePath(ix, iy, irisR), solid("#3B1C09"));
    fillPath(
      circlePath(ix, iy, irisR - 1.8),
      radialGrad(ix + 3.0, iy + 5.0, irisR, irisR, [
        [0.0, "#EA9A32"],
        [0.48, "#B86619"],
        [0.85, "#6E340D"],
        [1.0, "#462008"],
      ])
    );
    const [px, py] = exf(12.6, -8.2);
    fillPath(circlePath(px, py, 10.5), solid("#170D09"));

    // Twin sparkling white catchlights positioned cleanly on the rolled iris/pupil!
    const [c1x, c1y] = exf(6.8, -11.8);
    const [c2x, c2y] = exf(16.2, -1.2);
    fillPath(circlePath(c1x, c1y, 4.7), solid("#FFFFFF"));
    fillPath(circlePath(c2x, c2y, 2.2), solid("#FFFFFF"));
    clearClip();

    strokePath(eyeShape, { width: 2.9, color: INK });
    strokePath(
      new PathBuilder()
        .moveTo(-28, 2)
        .cubicTo(-23, -19, -7, -24, 3, -23)
        .cubicTo(18, -22, 27, -11, 28, 3)
        .mapPoints(exf),
      { width: 4.9, color: INK, profile: "taperBoth", endScale: 0.36 }
    );
    // Endearing lower puppy-lid smile fold
    strokePath(
      new PathBuilder().moveTo(-20, 26).quadTo(0, 31, 18, 25).mapPoints(exf),
      { width: 2.0, color: "#BA6E1F", alpha: 0.72, profile: "taperBoth" }
    );
  };

  drawExpressiveEye(-35, -22, true);
  drawExpressiveEye(53, -22, false);

  // 7F. High, Innocently Pinched Inner Puppy-Brow Arches ("Who, Me?! I Am Pure Virtue!")
  strokePath(
    new PathBuilder()
      .moveTo(-10, -64)
      .cubicTo(-24, -77, -50, -71, -65, -52)
      .mapPoints(hxf),
    { width: 4.9, color: INK, profile: "taperBoth", endScale: 0.22 }
  );
  strokePath(
    new PathBuilder()
      .moveTo(30, -64)
      .cubicTo(44, -77, 67, -71, 80, -52)
      .mapPoints(hxf),
    { width: 4.9, color: INK, profile: "taperBoth", endScale: 0.22 }
  );

  // ==========================================================================
  // 8. NATURAL SNAGGED FLUFF EVIDENCE ON EAR FOLD, UPPER-LEFT CHEST & PAW!
  // ==========================================================================

  // Clue C1: Tousled white tuft nestled into the LOWER-MID FOLD of the sofa-facing left ear
  // (world y ≈ 304 — ~90 px cleanly below sofa top border y=214, ZERO tangent!)
  drawFluffCluster(
    [
      { x: hxf(-146, 26)[0], y: hxf(-146, 26)[1], r: 8.5 },
      { x: hxf(-135, 22)[0], y: hxf(-135, 22)[1], r: 10.5 },
      { x: hxf(-128, 31)[0], y: hxf(-128, 31)[1], r: 7.5 },
    ],
    {
      inkWidth: 2.5,
      shadowOffset: [1.5, 3.5],
      shadowColor: "#6A320D",
      shadowAlpha: 0.42,
      coolShadow: "#C6DCF0",
      crimpCount: 1,
      fiberWisps: 1,
    }
  );
  // Overlapping golden ear-fold lock tucking over top-right edge of the snagged tuft!
  const earOverlapLock = new PathBuilder()
    .moveTo(-124, 14)
    .quadTo(-132, 20, -138, 19)
    .mapPoints(hxf);
  strokePath(earOverlapLock, { width: 4.8, color: "#B8641B", profile: "taperEnd" });
  strokePath(earOverlapLock, { width: 2.2, color: INK, profile: "taperBoth" });

  // Clue C2: ONE organic wispy irregular tuft snagged naturally on upper-left chest ruff (no twin decals!)
  drawFluffCluster(
    [
      { x: 616, y: 550, r: 9.0 },
      { x: 630, y: 544, r: 12.2 },
      { x: 641, y: 551, r: 8.2 },
      { x: 626, y: 557, r: 7.8 },
    ],
    {
      inkWidth: 2.5,
      shadowOffset: [2, 4],
      shadowColor: "#9E5D1B",
      shadowAlpha: 0.42,
      coolShadow: "#C4DAF0",
      crimpCount: 1,
      fiberWisps: 2,
    }
  );
  // Golden chest-fur lock overlapping top of snagged tuft so it sits IN the fur!
  strokePath(new PathBuilder().moveTo(618, 536).quadTo(629, 543, 640, 538), {
    width: 2.4,
    color: "#C88330",
    profile: "taperBoth",
  });

  // Clue C3: Soft tousled cotton tuft hugging the outer toes of the left front paw
  drawFluffCluster(
    [
      { x: 616, y: 896, r: 8.8 },
      { x: 629, y: 891, r: 11.2 },
      { x: 640, y: 897, r: 8.0 },
    ],
    {
      inkWidth: 2.5,
      shadowOffset: [1, 3],
      shadowColor: "#8E4E18",
      shadowAlpha: 0.42,
      coolShadow: "#C4DAF0",
      crimpCount: 1,
      fiberWisps: 1,
    }
  );
}

// ============================================================================
// Scene Layer 5: Foreground Rug Fluff Snowdrifts & Airy Eruption Fiber Wisps
// ============================================================================

function drawForegroundFluffAndWisps(): void {
  // Multi-scale organic foreground left drift mound (big cores + irregular shoulders + peripheral tufts!)
  drawFluffCluster(
    [
      { x: 96, y: 916, r: 22 },
      { x: 146, y: 896, r: 40 },
      { x: 222, y: 878, r: 56 },
      { x: 292, y: 896, r: 36 },
      { x: 348, y: 886, r: 46 },
      { x: 408, y: 908, r: 28 },
      { x: 444, y: 922, r: 16 },
    ],
    {
      inkWidth: 3.8,
      shadowOffset: [0, 10],
      shadowColor: "#542116",
      shadowAlpha: 0.42,
      crimpCount: 4,
      fiberWisps: 3,
    }
  );

  // Tousled center-left foreground mound wrapping right up beside the dog's left front paw
  drawFluffCluster(
    [
      { x: 468, y: 898, r: 24 },
      { x: 518, y: 878, r: 44 },
      { x: 572, y: 892, r: 30 },
      { x: 604, y: 908, r: 18 },
    ],
    {
      inkWidth: 3.6,
      shadowOffset: [0, 9],
      shadowColor: "#542116",
      shadowAlpha: 0.4,
      crimpCount: 2,
      fiberWisps: 2,
    }
  );

  // Dainty foreground tuft near the aligned front paws (keeping paws 100% readable!)
  drawFluffCluster(
    [
      { x: 694, y: 944, r: 12 },
      { x: 712, y: 938, r: 17.5 },
      { x: 729, y: 945, r: 11 },
      { x: 741, y: 949, r: 7.5 },
    ],
    {
      inkWidth: 3.0,
      shadowOffset: [0, 6],
      shadowColor: "#542116",
      shadowAlpha: 0.38,
      crimpCount: 1,
      fiberWisps: 1,
    }
  );

  // Multi-scale right-foreground drift framing the dog's right front paw & plumed tail
  drawFluffCluster(
    [
      { x: 804, y: 914, r: 20 },
      { x: 848, y: 896, r: 38 },
      { x: 904, y: 888, r: 44 },
      { x: 948, y: 910, r: 24 },
      { x: 822, y: 932, r: 14 },
    ],
    {
      inkWidth: 3.6,
      shadowOffset: [0, 9],
      shadowColor: "#542116",
      shadowAlpha: 0.4,
      crimpCount: 3,
      fiberWisps: 2,
    }
  );

  // Tousled asymmetric stray cotton tufts across lower rug
  const smallPuffs: FluffBall[][] = [
    [
      { x: 358, y: 950, r: 11 },
      { x: 375, y: 944, r: 17.5 },
      { x: 392, y: 951, r: 12 },
      { x: 404, y: 955, r: 7.5 },
    ],
    [
      { x: 548, y: 949, r: 10.5 },
      { x: 564, y: 944, r: 15.5 },
      { x: 578, y: 951, r: 10 },
    ],
    [
      { x: 178, y: 954, r: 10 },
      { x: 194, y: 949, r: 15 },
      { x: 208, y: 955, r: 9.5 },
    ],
  ];
  for (const sp of smallPuffs) {
    drawFluffCluster(sp, {
      inkWidth: 2.8,
      shadowOffset: [0, 5],
      shadowColor: "#542116",
      shadowAlpha: 0.36,
      crimpCount: 1,
      fiberWisps: 1,
    });
  }

  // Asymmetrical Multi-Scale Airborne Cotton Tufts & Tiny Shreds (Zero rainbow-row stamps!)
  // Clustered more densely above the left cushion eruption and tapering sparsely up-right into the sunbeam!
  const airborneMedium: FluffBall[][] = [
    [
      { x: 242, y: 246, r: 9.2 },
      { x: 256, y: 239, r: 13.8 },
      { x: 270, y: 245, r: 10.2 },
      { x: 280, y: 251, r: 6.5 },
    ],
    [
      { x: 318, y: 174, r: 8.5 },
      { x: 332, y: 167, r: 12.6 },
      { x: 343, y: 174, r: 8.2 },
    ],
    [
      { x: 128, y: 256, r: 7.5 },
      { x: 140, y: 251, r: 10.6 },
      { x: 149, y: 257, r: 6.8 },
    ],
  ];
  for (const ab of airborneMedium) {
    drawFluffCluster(ab, {
      inkWidth: 2.1,
      coolShadow: "#CCE0F0",
      crimpCount: 1,
    });
  }

  // 5 Dainty 1-2-lobe floating cotton shreds at varied sizes & irregular heights
  const airborneShreds: FluffBall[][] = [
    [
      { x: 196, y: 148, r: 6.8 },
      { x: 205, y: 145, r: 5.0 },
    ],
    [
      { x: 388, y: 266, r: 7.4 },
      { x: 398, y: 263, r: 5.6 },
    ],
    [
      { x: 432, y: 118, r: 6.2 },
      { x: 440, y: 115, r: 4.8 },
    ],
    [
      { x: 546, y: 152, r: 5.8 },
      { x: 553, y: 149, r: 4.4 },
    ],
    [
      { x: 826, y: 116, r: 6.0 },
      { x: 834, y: 113, r: 4.6 },
    ],
  ];
  for (const sh of airborneShreds) {
    drawFluffCluster(sh, {
      inkWidth: 1.85,
      coolShadow: "#D2E4F2",
      crimpCount: 0,
    });
  }
}

// ============================================================================
// 2x2 Box-Average Downsampler & Compact Valid RGB PNG Encoder (CRC32 + Paeth/Sub)
// ============================================================================

function downsample2x2(): Uint8Array {
  const out = new Uint8Array(OUT_W * OUT_H * 3);
  const rowStride = W * 3;
  let dst = 0;
  for (let y = 0; y < OUT_H; y++) {
    const r0 = y * 2 * rowStride;
    const r1 = r0 + rowStride;
    for (let x = 0; x < OUT_W; x++) {
      const c0 = x * 6;
      const p00 = r0 + c0;
      const p01 = p00 + 3;
      const p10 = r1 + c0;
      const p11 = p10 + 3;
      out[dst] =
        (canvas[p00] + canvas[p01] + canvas[p10] + canvas[p11] + 2) >> 2;
      out[dst + 1] =
        (canvas[p00 + 1] +
          canvas[p01 + 1] +
          canvas[p10 + 1] +
          canvas[p11 + 1] +
          2) >>
        2;
      out[dst + 2] =
        (canvas[p00 + 2] +
          canvas[p01 + 2] +
          canvas[p10 + 2] +
          canvas[p11 + 2] +
          2) >>
        2;
      dst += 3;
    }
  }
  return out;
}

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, "ascii");
  if (data.length > 0) {
    Buffer.from(data.buffer, data.byteOffset, data.byteLength).copy(chunk, 8);
  }
  const crcSlice = new Uint8Array(
    chunk.buffer,
    chunk.byteOffset + 4,
    4 + data.length
  );
  chunk.writeUInt32BE(crc32(crcSlice), 8 + data.length);
  return chunk;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = p > a ? p - a : a - p;
  const pb = p > b ? p - b : b - p;
  const pc = p > c ? p - c : c - p;
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodePngRGB(rgb: Uint8Array, width: number, height: number): Buffer {
  const stride = width * 3;
  const raw = new Uint8Array(height * (1 + stride));
  const subRow = new Uint8Array(stride);
  const paethRow = new Uint8Array(stride);

  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    let sumSub = 0;
    let sumPaeth = 0;

    for (let i = 0; i < stride; i++) {
      const x = rgb[rowOff + i];
      const a = i >= 3 ? rgb[rowOff + i - 3] : 0;
      const b = y > 0 ? rgb[prevOff + i] : 0;
      const c = y > 0 && i >= 3 ? rgb[prevOff + i - 3] : 0;

      const ds = (x - a) & 0xff;
      subRow[i] = ds;
      sumSub += ds < 128 ? ds : 256 - ds;

      const dp = (x - paethPredictor(a, b, c)) & 0xff;
      paethRow[i] = dp;
      sumPaeth += dp < 128 ? dp : 256 - dp;
    }

    const dstOff = y * (1 + stride);
    if (sumSub <= sumPaeth) {
      raw[dstOff] = 1;
      raw.set(subRow, dstOff + 1);
    } else {
      raw[dstOff] = 4;
      raw.set(paethRow, dstOff + 1);
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", new Uint8Array(0)),
  ]);
}

function main(): void {
  drawLivingRoomStage();
  drawSofaAndWreckedCushion();
  drawBackgroundRugFluff();
  drawGoldenRetrieverHero();
  drawForegroundFluffAndWisps();

  const rgb = downsample2x2();
  const png = encodePngRGB(rgb, OUT_W, OUT_H);

  if (
    png.length > 1048576 ||
    png.readUInt32BE(16) !== 1024 ||
    png.readUInt32BE(20) !== 1024
  ) {
    process.exit(1);
  }

  const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

main();
