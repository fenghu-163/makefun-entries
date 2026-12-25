import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// ============================================================================
// Shiba Barista Latte Art Sprint — v1 Procedural Editorial Illustration Engine
// Output: 1024x1024 8-bit RGB PNG, 2x2 supersampled (2048x2048 internal buffer)
// Pure Node built-ins only, 100% deterministic, zero stdout/stderr.
// ============================================================================

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2;
const W = OUT_W * SS; // 2048
const H = OUT_H * SS; // 2048

// Seeded deterministic PRNG (Mulberry32)
function makeRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type RGB = readonly [number, number, number];
type RGBA = readonly [number, number, number, number];
type Pt = readonly [number, number];

type ColorStop = {
  readonly t: number;
  readonly color: RGBA;
};

type FillPaint =
  | { readonly kind: "solid"; readonly color: RGBA }
  | {
      readonly kind: "linear";
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
      readonly stops: readonly ColorStop[];
    }
  | {
      readonly kind: "radial";
      readonly cx: number;
      readonly cy: number;
      readonly r0: number;
      readonly r1: number;
      readonly stops: readonly ColorStop[];
    };

type FillRule = "nonzero" | "evenodd";

type ClipMask = {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;
};

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : (v + 0.5) | 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hex(s: string, a = 1): RGBA {
  const c = s.startsWith("#") ? s.slice(1) : s;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return [r, g, b, clamp01(a)];
}

function solid(s: string, a = 1): FillPaint {
  return { kind: "solid", color: hex(s, a) };
}

function linearGrad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: readonly [number, string, number?][]
): FillPaint {
  return {
    kind: "linear",
    x0: x0 * SS,
    y0: y0 * SS,
    x1: x1 * SS,
    y1: y1 * SS,
    stops: stops.map(([t, c, a]) => ({ t, color: hex(c, a ?? 1) })),
  };
}

function radialGrad(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  stops: readonly [number, string, number?][]
): FillPaint {
  return {
    kind: "radial",
    cx: cx * SS,
    cy: cy * SS,
    r0: r0 * SS,
    r1: r1 * SS,
    stops: stops.map(([t, c, a]) => ({ t, color: hex(c, a ?? 1) })),
  };
}

function sampleStops(stops: readonly ColorStop[], tRaw: number): RGBA {
  const t = clamp01(tRaw);
  if (t <= stops[0].t) return stops[0].color;
  const last = stops[stops.length - 1];
  if (t >= last.t) return last.color;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.t && t <= b.t) {
      const span = b.t - a.t;
      const u = span > 1e-6 ? (t - a.t) / span : 0;
      return [
        lerp(a.color[0], b.color[0], u),
        lerp(a.color[1], b.color[1], u),
        lerp(a.color[2], b.color[2], u),
        lerp(a.color[3], b.color[3], u),
      ];
    }
  }
  return last.color;
}

// ============================================================================
// Geometry helpers & Vector Path Builder (in logical 1024x1024 coordinates)
// ============================================================================

function xformPt(
  lx: number,
  ly: number,
  cx: number,
  cy: number,
  angle: number,
  sx = 1,
  sy = 1
): Pt {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const vx = lx * sx;
  const vy = ly * sy;
  return [cx + vx * ca - vy * sa, cy + vx * sa + vy * ca];
}

class PathBuilder {
  contours: Pt[][] = [];
  private cur: Pt[] | null = null;

  moveTo(x: number, y: number): this {
    this.cur = [[x, y]];
    this.contours.push(this.cur);
    return this;
  }

  lineTo(x: number, y: number): this {
    if (!this.cur) return this.moveTo(x, y);
    this.cur.push([x, y]);
    return this;
  }

  quadTo(cx: number, cy: number, x: number, y: number, segs = 16): this {
    if (!this.cur) return this.moveTo(x, y);
    const p0 = this.cur[this.cur.length - 1];
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const mt = 1 - t;
      const px = mt * mt * p0[0] + 2 * mt * t * cx + t * t * x;
      const py = mt * mt * p0[1] + 2 * mt * t * cy + t * t * y;
      this.cur.push([px, py]);
    }
    return this;
  }

  bezierTo(
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    x: number,
    y: number,
    segs = 22
  ): this {
    if (!this.cur) return this.moveTo(x, y);
    const p0 = this.cur[this.cur.length - 1];
    for (let i = 1; i <= segs; i++) {
      const t = i / segs;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const px =
        mt2 * mt * p0[0] +
        3 * mt2 * t * c1x +
        3 * mt * t2 * c2x +
        t2 * t * x;
      const py =
        mt2 * mt * p0[1] +
        3 * mt2 * t * c1y +
        3 * mt * t2 * c2y +
        t2 * t * y;
      this.cur.push([px, py]);
    }
    return this;
  }

  close(): this {
    if (this.cur && this.cur.length > 1) {
      const first = this.cur[0];
      const last = this.cur[this.cur.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-4) {
        this.cur.push([first[0], first[1]]);
      }
    }
    return this;
  }

  ellipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot = 0,
    segs = 56
  ): this {
    const ca = Math.cos(rot);
    const sa = Math.sin(rot);
    const pts: Pt[] = [];
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      pts.push([cx + lx * ca - ly * sa, cy + lx * sa + ly * ca]);
    }
    this.contours.push(pts);
    this.cur = pts;
    return this;
  }

  circle(cx: number, cy: number, r: number, segs = 40): this {
    return this.ellipse(cx, cy, r, r, 0, segs);
  }

  rect(x: number, y: number, w: number, h: number): this {
    return this.moveTo(x, y)
      .lineTo(x + w, y)
      .lineTo(x + w, y + h)
      .lineTo(x, y + h)
      .close();
  }

  roundRect(x: number, y: number, w: number, h: number, r: number): this {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    return this.moveTo(x + rr, y)
      .lineTo(x + w - rr, y)
      .quadTo(x + w, y, x + w, y + rr, 10)
      .lineTo(x + w, y + h - rr)
      .quadTo(x + w, y + h, x + w - rr, y + h, 10)
      .lineTo(x + rr, y + h)
      .quadTo(x, y + h, x, y + h - rr, 10)
      .lineTo(x, y + rr)
      .quadTo(x, y, x + rr, y, 10)
      .close();
  }

  transform(cx: number, cy: number, angle: number, sx = 1, sy = 1): PathBuilder {
    const out = new PathBuilder();
    for (const c of this.contours) {
      out.contours.push(c.map(([x, y]) => xformPt(x, y, cx, cy, angle, sx, sy)));
    }
    return out;
  }

  translate(dx: number, dy: number): PathBuilder {
    const out = new PathBuilder();
    for (const c of this.contours) {
      out.contours.push(c.map(([x, y]) => [x + dx, y + dy]));
    }
    return out;
  }
}

// ============================================================================
// Fast Software Rasterizer (2048x2048 RGB buffer, clip mask stack, AA strokes)
// ============================================================================

type ActiveEdge = {
  x: number;
  dx: number;
  yMax: number;
  dir: number;
};

class Canvas2D {
  readonly buf: Uint8Array;
  private clipStack: ClipMask[] = [];

  constructor() {
    this.buf = new Uint8Array(W * H * 3);
  }

  private currentClip(): ClipMask | null {
    return this.clipStack.length > 0
      ? this.clipStack[this.clipStack.length - 1]
      : null;
  }

  pushClip(pb: PathBuilder, rule: FillRule = "nonzero"): void {
    const scaled = this.scaleContours(pb.contours);
    const bounds = this.contourBounds(scaled, 1);
    const parent = this.currentClip();
    const x0 = parent ? Math.max(bounds.x0, parent.x0) : bounds.x0;
    const y0 = parent ? Math.max(bounds.y0, parent.y0) : bounds.y0;
    const x1 = parent ? Math.min(bounds.x1, parent.x1) : bounds.x1;
    const y1 = parent ? Math.min(bounds.y1, parent.y1) : bounds.y1;
    const w = Math.max(0, x1 - x0 + 1);
    const h = Math.max(0, y1 - y0 + 1);
    const data = new Uint8Array(w * h);
    if (w === 0 || h === 0) {
      this.clipStack.push({ x0, y0, x1, y1, w, h, data });
      return;
    }

    const edges = this.buildEdges(scaled, y0, y1);
    this.scanY = -999;
    for (let y = y0; y <= y1; y++) {
      const spans = this.scanlineSpans(edges, y, x0, x1, rule, y0);
      const rowOff = (y - y0) * w;
      for (let i = 0; i < spans.length; i += 2) {
        const sx0 = spans[i];
        const sx1 = spans[i + 1];
        for (let x = sx0; x <= sx1; x++) {
          if (parent) {
            const pVal = parent.data[(y - parent.y0) * parent.w + (x - parent.x0)];
            if (pVal === 0) continue;
            data[rowOff + (x - x0)] = pVal;
          } else {
            data[rowOff + (x - x0)] = 255;
          }
        }
      }
    }
    this.clipStack.push({ x0, y0, x1, y1, w, h, data });
  }

  popClip(): void {
    this.clipStack.pop();
  }

  withClip(pb: PathBuilder, fn: () => void, rule: FillRule = "nonzero"): void {
    this.pushClip(pb, rule);
    fn();
    this.popClip();
  }

  private scaleContours(contours: readonly Pt[][]): Pt[][] {
    return contours.map((c) => c.map(([x, y]) => [x * SS, y * SS]));
  }

  private contourBounds(
    contours: readonly Pt[][],
    pad = 0
  ): { x0: number; y0: number; x1: number; y1: number } {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const c of contours) {
      for (const [x, y] of c) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (!Number.isFinite(minX)) {
      return { x0: 0, y0: 0, x1: -1, y1: -1 };
    }
    return {
      x0: Math.max(0, Math.floor(minX - pad)),
      y0: Math.max(0, Math.floor(minY - pad)),
      x1: Math.min(W - 1, Math.ceil(maxX + pad)),
      y1: Math.min(H - 1, Math.ceil(maxY + pad)),
    };
  }

  private buildEdges(
    contours: readonly Pt[][],
    yMinClip: number,
    yMaxClip: number
  ): ActiveEdge[][] {
    const h = yMaxClip - yMinClip + 1;
    const buckets: ActiveEdge[][] = new Array(h);
    for (const c of contours) {
      const n = c.length;
      if (n < 2) continue;
      for (let i = 0; i < n; i++) {
        const p0 = c[i];
        const p1 = c[(i + 1) % n];
        let x0 = p0[0];
        let y0 = p0[1];
        let x1 = p1[0];
        let y1 = p1[1];
        if (Math.abs(y1 - y0) < 1e-6) continue;
        let dir = 1;
        if (y0 > y1) {
          const tx = x0;
          x0 = x1;
          x1 = tx;
          const ty = y0;
          y0 = y1;
          y1 = ty;
          dir = -1;
        }
        const syStart = Math.ceil(y0 - 0.5);
        const syEnd = Math.ceil(y1 - 0.5);
        if (syEnd <= syStart) continue;
        if (syEnd <= yMinClip || syStart > yMaxClip) continue;
        const clampedStart = Math.max(syStart, yMinClip);
        const dx = (x1 - x0) / (y1 - y0);
        const xAtStart = x0 + (clampedStart + 0.5 - y0) * dx;
        const bi = clampedStart - yMinClip;
        let arr = buckets[bi];
        if (!arr) {
          arr = [];
          buckets[bi] = arr;
        }
        arr.push({
          x: xAtStart,
          dx,
          yMax: Math.min(syEnd, yMaxClip + 1),
          dir,
        });
      }
    }
    return buckets;
  }

  private active: ActiveEdge[] = [];
  private scanY = -1;

  private scanlineSpans(
    buckets: ActiveEdge[][],
    y: number,
    x0Clip: number,
    x1Clip: number,
    rule: FillRule,
    yBase = 0
  ): number[] {
    if (y === yBase || y !== this.scanY + 1) {
      this.active.length = 0;
    }
    this.scanY = y;
    const bi = y - yBase;
    if (bi >= 0 && bi < buckets.length) {
      const add = buckets[bi];
      if (add) {
        for (let i = 0; i < add.length; i++) this.active.push(add[i]);
      }
    }
    let write = 0;
    for (let i = 0; i < this.active.length; i++) {
      const e = this.active[i];
      if (e.yMax > y) {
        this.active[write++] = e;
      }
    }
    this.active.length = write;
    if (write < 2) return [];
    this.active.sort((a, b) => a.x - b.x);

    const spans: number[] = [];
    if (rule === "evenodd") {
      for (let i = 0; i + 1 < write; i += 2) {
        const sx0 = Math.max(x0Clip, Math.ceil(this.active[i].x - 0.5));
        const sx1 = Math.min(x1Clip, Math.ceil(this.active[i + 1].x - 0.5) - 1);
        if (sx1 >= sx0) spans.push(sx0, sx1);
      }
    } else {
      let winding = 0;
      let startX = 0;
      for (let i = 0; i < write; i++) {
        const e = this.active[i];
        const prevW = winding;
        winding += e.dir;
        if (prevW === 0 && winding !== 0) {
          startX = e.x;
        } else if (prevW !== 0 && winding === 0) {
          const sx0 = Math.max(x0Clip, Math.ceil(startX - 0.5));
          const sx1 = Math.min(x1Clip, Math.ceil(e.x - 0.5) - 1);
          if (sx1 >= sx0) spans.push(sx0, sx1);
        }
      }
    }
    for (let i = 0; i < write; i++) {
      this.active[i].x += this.active[i].dx;
    }
    return spans;
  }

  private blendSpan(
    y: number,
    sx0: number,
    sx1: number,
    paint: FillPaint,
    alphaMul: number,
    clip: ClipMask | null,
    mode: "normal" | "screen" | "multiply"
  ): void {
    const buf = this.buf;
    const rowIdx = y * W * 3;
    const clipRowOff = clip ? (y - clip.y0) * clip.w : 0;

    if (paint.kind === "solid") {
      const sr = paint.color[0];
      const sg = paint.color[1];
      const sb = paint.color[2];
      const saBase = paint.color[3] * alphaMul;
      if (saBase <= 0.001) return;
      for (let x = sx0; x <= sx1; x++) {
        let sa = saBase;
        if (clip) {
          const cv = clip.data[clipRowOff + (x - clip.x0)];
          if (cv === 0) continue;
          if (cv < 255) sa *= cv / 255;
        }
        const off = rowIdx + x * 3;
        if (mode === "normal") {
          if (sa >= 0.999) {
            buf[off] = sr;
            buf[off + 1] = sg;
            buf[off + 2] = sb;
          } else {
            const inv = 1 - sa;
            buf[off] = clampByte(buf[off] * inv + sr * sa);
            buf[off + 1] = clampByte(buf[off + 1] * inv + sg * sa);
            buf[off + 2] = clampByte(buf[off + 2] * inv + sb * sa);
          }
        } else if (mode === "screen") {
          const dr = buf[off];
          const dg = buf[off + 1];
          const db = buf[off + 2];
          const tr = 255 - ((255 - dr) * (255 - sr)) / 255;
          const tg = 255 - ((255 - dg) * (255 - sg)) / 255;
          const tb = 255 - ((255 - db) * (255 - sb)) / 255;
          buf[off] = clampByte(dr + (tr - dr) * sa);
          buf[off + 1] = clampByte(dg + (tg - dg) * sa);
          buf[off + 2] = clampByte(db + (tb - db) * sa);
        } else {
          const dr = buf[off];
          const dg = buf[off + 1];
          const db = buf[off + 2];
          const tr = (dr * sr) / 255;
          const tg = (dg * sg) / 255;
          const tb = (db * sb) / 255;
          buf[off] = clampByte(dr + (tr - dr) * sa);
          buf[off + 1] = clampByte(dg + (tg - dg) * sa);
          buf[off + 2] = clampByte(db + (tb - db) * sa);
        }
      }
      return;
    }

    if (paint.kind === "linear") {
      const dx = paint.x1 - paint.x0;
      const dy = paint.y1 - paint.y0;
      const lenSq = dx * dx + dy * dy;
      const invLen = lenSq > 1e-6 ? 1 / lenSq : 0;
      const yTerm = (y + 0.5 - paint.y0) * dy;
      for (let x = sx0; x <= sx1; x++) {
        let saMul = alphaMul;
        if (clip) {
          const cv = clip.data[clipRowOff + (x - clip.x0)];
          if (cv === 0) continue;
          if (cv < 255) saMul *= cv / 255;
        }
        const t = ((x + 0.5 - paint.x0) * dx + yTerm) * invLen;
        const c = sampleStops(paint.stops, t);
        const sa = c[3] * saMul;
        if (sa <= 0.001) continue;
        const off = rowIdx + x * 3;
        if (mode === "normal") {
          if (sa >= 0.999) {
            buf[off] = clampByte(c[0]);
            buf[off + 1] = clampByte(c[1]);
            buf[off + 2] = clampByte(c[2]);
          } else {
            const inv = 1 - sa;
            buf[off] = clampByte(buf[off] * inv + c[0] * sa);
            buf[off + 1] = clampByte(buf[off + 1] * inv + c[1] * sa);
            buf[off + 2] = clampByte(buf[off + 2] * inv + c[2] * sa);
          }
        } else if (mode === "screen") {
          const dr = buf[off];
          const dg = buf[off + 1];
          const db = buf[off + 2];
          const tr = 255 - ((255 - dr) * (255 - c[0])) / 255;
          const tg = 255 - ((255 - dg) * (255 - c[1])) / 255;
          const tb = 255 - ((255 - db) * (255 - c[2])) / 255;
          buf[off] = clampByte(dr + (tr - dr) * sa);
          buf[off + 1] = clampByte(dg + (tg - dg) * sa);
          buf[off + 2] = clampByte(db + (tb - db) * sa);
        } else {
          const dr = buf[off];
          const dg = buf[off + 1];
          const db = buf[off + 2];
          const tr = (dr * c[0]) / 255;
          const tg = (dg * c[1]) / 255;
          const tb = (db * c[2]) / 255;
          buf[off] = clampByte(dr + (tr - dr) * sa);
          buf[off + 1] = clampByte(dg + (tg - dg) * sa);
          buf[off + 2] = clampByte(db + (tb - db) * sa);
        }
      }
      return;
    }

    // Radial gradient
    const rRange = Math.max(1e-4, paint.r1 - paint.r0);
    const invR = 1 / rRange;
    const dy = y + 0.5 - paint.cy;
    const dy2 = dy * dy;
    for (let x = sx0; x <= sx1; x++) {
      let saMul = alphaMul;
      if (clip) {
        const cv = clip.data[clipRowOff + (x - clip.x0)];
        if (cv === 0) continue;
        if (cv < 255) saMul *= cv / 255;
      }
      const dx = x + 0.5 - paint.cx;
      const dist = Math.sqrt(dx * dx + dy2);
      const t = (dist - paint.r0) * invR;
      const c = sampleStops(paint.stops, t);
      const sa = c[3] * saMul;
      if (sa <= 0.001) continue;
      const off = rowIdx + x * 3;
      if (mode === "normal") {
        if (sa >= 0.999) {
          buf[off] = clampByte(c[0]);
          buf[off + 1] = clampByte(c[1]);
          buf[off + 2] = clampByte(c[2]);
        } else {
          const inv = 1 - sa;
          buf[off] = clampByte(buf[off] * inv + c[0] * sa);
          buf[off + 1] = clampByte(buf[off + 1] * inv + c[1] * sa);
          buf[off + 2] = clampByte(buf[off + 2] * inv + c[2] * sa);
        }
      } else if (mode === "screen") {
        const dr = buf[off];
        const dg = buf[off + 1];
        const db = buf[off + 2];
        const tr = 255 - ((255 - dr) * (255 - c[0])) / 255;
        const tg = 255 - ((255 - dg) * (255 - c[1])) / 255;
        const tb = 255 - ((255 - db) * (255 - c[2])) / 255;
        buf[off] = clampByte(dr + (tr - dr) * sa);
        buf[off + 1] = clampByte(dg + (tg - dg) * sa);
        buf[off + 2] = clampByte(db + (tb - db) * sa);
      } else {
        const dr = buf[off];
        const dg = buf[off + 1];
        const db = buf[off + 2];
        const tr = (dr * c[0]) / 255;
        const tg = (dg * c[1]) / 255;
        const tb = (db * c[2]) / 255;
        buf[off] = clampByte(dr + (tr - dr) * sa);
        buf[off + 1] = clampByte(dg + (tg - dg) * sa);
        buf[off + 2] = clampByte(db + (tb - db) * sa);
      }
    }
  }

  fill(
    pb: PathBuilder,
    paint: FillPaint,
    opts?: {
      rule?: FillRule;
      alpha?: number;
      mode?: "normal" | "screen" | "multiply";
    }
  ): void {
    const rule = opts?.rule ?? "nonzero";
    const alpha = opts?.alpha ?? 1;
    const mode = opts?.mode ?? "normal";
    if (alpha <= 0.001) return;
    const scaled = this.scaleContours(pb.contours);
    const bounds = this.contourBounds(scaled, 1);
    const clip = this.currentClip();
    const x0 = clip ? Math.max(bounds.x0, clip.x0) : bounds.x0;
    const y0 = clip ? Math.max(bounds.y0, clip.y0) : bounds.y0;
    const x1 = clip ? Math.min(bounds.x1, clip.x1) : bounds.x1;
    const y1 = clip ? Math.min(bounds.y1, clip.y1) : bounds.y1;
    if (x1 < x0 || y1 < y0) return;

    const buckets = this.buildEdges(scaled, y0, y1);
    this.scanY = -999;
    for (let y = y0; y <= y1; y++) {
      const spans = this.scanlineSpans(buckets, y, x0, x1, rule, y0);
      for (let i = 0; i < spans.length; i += 2) {
        this.blendSpan(y, spans[i], spans[i + 1], paint, alpha, clip, mode);
      }
    }
  }

  fillRect(
    x: number,
    y: number,
    w: number,
    h: number,
    paint: FillPaint,
    opts?: { alpha?: number; mode?: "normal" | "screen" | "multiply" }
  ): void {
    const alpha = opts?.alpha ?? 1;
    const mode = opts?.mode ?? "normal";
    const clip = this.currentClip();
    const x0 = Math.max(clip ? clip.x0 : 0, Math.floor(x * SS));
    const y0 = Math.max(clip ? clip.y0 : 0, Math.floor(y * SS));
    const x1 = Math.min(clip ? clip.x1 : W - 1, Math.ceil((x + w) * SS) - 1);
    const y1 = Math.min(clip ? clip.y1 : H - 1, Math.ceil((y + h) * SS) - 1);
    if (x1 < x0 || y1 < y0) return;
    for (let yy = y0; yy <= y1; yy++) {
      this.blendSpan(yy, x0, x1, paint, alpha, clip, mode);
    }
  }

  fillGlow(
    cx: number,
    cy: number,
    r: number,
    colorHex: string,
    alpha: number,
    mode: "normal" | "screen" | "multiply" = "normal"
  ): void {
    const paint = radialGrad(cx, cy, 0, r, [
      [0, colorHex, alpha],
      [0.45, colorHex, alpha * 0.55],
      [0.78, colorHex, alpha * 0.16],
      [1, colorHex, 0],
    ]);
    this.fillRect(cx - r, cy - r, r * 2, r * 2, paint, { mode });
  }

  // Smooth AA variable-width capsule stroke directly into RGB buffer
  stroke(
    pb: PathBuilder,
    colorHex: string,
    width: number,
    opts?: {
      alpha?: number;
      widthFn?: (t: number) => number;
      dashed?: number;
      gap?: number;
      mode?: "normal" | "screen" | "multiply";
    }
  ): void {
    const alphaBase = opts?.alpha ?? 1;
    if (alphaBase <= 0.001 || width <= 0.01) return;
    const rgba = hex(colorHex, alphaBase);
    const sr = rgba[0];
    const sg = rgba[1];
    const sb = rgba[2];
    const clip = this.currentClip();
    const mode = opts?.mode ?? "normal";
    const buf = this.buf;
    const widthFn = opts?.widthFn;
    const dashLen = opts?.dashed ? opts.dashed * SS : 0;
    const gapLen = opts?.gap ? opts.gap * SS : 0;
    const cycleLen = dashLen + gapLen;

    for (const rawC of pb.contours) {
      const n = rawC.length;
      if (n < 2) continue;
      // Compute cumulative arc lengths in scaled coords
      const pts: Pt[] = rawC.map(([x, y]) => [x * SS, y * SS]);
      const cum: number[] = new Array(n);
      cum[0] = 0;
      for (let i = 1; i < n; i++) {
        cum[i] = cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      }
      const totalLen = cum[n - 1];
      if (totalLen < 1e-4) continue;

      // Determine contour bounding box for small coverage buffer
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      const maxPad = width * SS * 0.9 + 3;
      for (let i = 0; i < n; i++) {
        const p = pts[i];
        if (p[0] < minX) minX = p[0];
        if (p[1] < minY) minY = p[1];
        if (p[0] > maxX) maxX = p[0];
        if (p[1] > maxY) maxY = p[1];
      }
      const bx0 = Math.max(clip ? clip.x0 : 0, Math.floor(minX - maxPad));
      const by0 = Math.max(clip ? clip.y0 : 0, Math.floor(minY - maxPad));
      const bx1 = Math.min(clip ? clip.x1 : W - 1, Math.ceil(maxX + maxPad));
      const by1 = Math.min(clip ? clip.y1 : H - 1, Math.ceil(maxY + maxPad));
      const bw = bx1 - bx0 + 1;
      const bh = by1 - by0 + 1;
      if (bw <= 0 || bh <= 0) continue;

      // Max-coverage alpha buffer prevents double-darkening at segment joins
      const cov = new Uint8Array(bw * bh);

      for (let i = 0; i < n - 1; i++) {
        const ax = pts[i][0];
        const ay = pts[i][1];
        const bx = pts[i + 1][0];
        const by = pts[i + 1][1];
        const segLen = cum[i + 1] - cum[i];
        if (segLen < 1e-4) continue;

        if (cycleLen > 0) {
          const midD = (cum[i] + cum[i + 1]) * 0.5;
          if (midD % cycleLen > dashLen) continue;
        }

        const t0 = cum[i] / totalLen;
        const t1 = cum[i + 1] / totalLen;
        const hw0 = (widthFn ? width * widthFn(t0) : width) * SS * 0.5;
        const hw1 = (widthFn ? width * widthFn(t1) : width) * SS * 0.5;
        const maxHw = Math.max(hw0, hw1) + 1.2;

        const sx0 = Math.max(bx0, Math.floor(Math.min(ax, bx) - maxHw));
        const sy0 = Math.max(by0, Math.floor(Math.min(ay, by) - maxHw));
        const sx1 = Math.min(bx1, Math.ceil(Math.max(ax, bx) + maxHw));
        const sy1 = Math.min(by1, Math.ceil(Math.max(ay, by) + maxHw));

        const abx = bx - ax;
        const aby = by - ay;
        const invAb2 = 1 / (abx * abx + aby * aby);

        for (let y = sy0; y <= sy1; y++) {
          const py = y + 0.5;
          const covRow = (y - by0) * bw;
          const pay = py - ay;
          for (let x = sx0; x <= sx1; x++) {
            const px = x + 0.5;
            const pax = px - ax;
            let u = (pax * abx + pay * aby) * invAb2;
            if (u < 0) u = 0;
            else if (u > 1) u = 1;
            const dx = pax - abx * u;
            const dy = pay - aby * u;
            const dist = Math.sqrt(dx * dx + dy * dy);
            const hw = hw0 + (hw1 - hw0) * u;
            const edge = hw + 0.75 - dist;
            if (edge <= 0) continue;
            const c = edge >= 1.5 ? 255 : clampByte((edge / 1.5) * 255);
            const idx = covRow + (x - bx0);
            if (c > cov[idx]) cov[idx] = c;
          }
        }
      }

      // Composite coverage buffer once onto canvas
      for (let y = by0; y <= by1; y++) {
        const covRow = (y - by0) * bw;
        const rowIdx = y * W * 3;
        const clipRow = clip ? (y - clip.y0) * clip.w : 0;
        for (let x = bx0; x <= bx1; x++) {
          const cv = cov[covRow + (x - bx0)];
          if (cv === 0) continue;
          let sa = (cv / 255) * alphaBase;
          if (clip) {
            const m = clip.data[clipRow + (x - clip.x0)];
            if (m === 0) continue;
            if (m < 255) sa *= m / 255;
          }
          const off = rowIdx + x * 3;
          if (mode === "normal") {
            const inv = 1 - sa;
            buf[off] = clampByte(buf[off] * inv + sr * sa);
            buf[off + 1] = clampByte(buf[off + 1] * inv + sg * sa);
            buf[off + 2] = clampByte(buf[off + 2] * inv + sb * sa);
          } else if (mode === "screen") {
            const dr = buf[off];
            const dg = buf[off + 1];
            const db = buf[off + 2];
            const tr = 255 - ((255 - dr) * (255 - sr)) / 255;
            const tg = 255 - ((255 - dg) * (255 - sg)) / 255;
            const tb = 255 - ((255 - db) * (255 - sb)) / 255;
            buf[off] = clampByte(dr + (tr - dr) * sa);
            buf[off + 1] = clampByte(dg + (tg - dg) * sa);
            buf[off + 2] = clampByte(db + (tb - db) * sa);
          } else {
            const dr = buf[off];
            const dg = buf[off + 1];
            const db = buf[off + 2];
            const tr = (dr * sr) / 255;
            const tg = (dg * sg) / 255;
            const tb = (db * sb) / 255;
            buf[off] = clampByte(dr + (tr - dr) * sa);
            buf[off + 1] = clampByte(dg + (tg - dg) * sa);
            buf[off + 2] = clampByte(db + (tb - db) * sa);
          }
        }
      }
    }
  }
}

// ============================================================================
// Palette & Ink Constants
// ============================================================================

const INK = "#24140D";
const INK_WARM = "#3B2216";
const INK_FUR = "#8F4821";
const INK_CREAM = "#B58F68";

// ============================================================================
// Scene Layer 1: Warm Sunlit Morning Café Background (0px ink, low contrast)
// ============================================================================

function drawBackground(c: Canvas2D, rng: () => number): void {
  // Warm plaster cafe wall gradient (bright sunlit upper-left -> rich caramel shade right)
  c.fillRect(
    0,
    0,
    1024,
    650,
    linearGrad(100, 0, 960, 620, [
      [0, "#F7E1B7"],
      [0.32, "#E4BC8A"],
      [0.68, "#C38D5C"],
      [1, "#8D5B39"],
    ])
  );

  // Subtle warm plaster ambient bokeh pools (painterly depth, zero hard noise)
  c.fillGlow(220, 180, 320, "#FFF2CF", 0.35, "screen");
  c.fillGlow(820, 130, 260, "#FFCB75", 0.25, "screen");
  c.fillGlow(530, 380, 290, "#F2C688", 0.16, "screen");

  // Soft wainscot lower wood paneling behind the bar
  c.fillRect(
    0,
    475,
    1024,
    170,
    linearGrad(0, 475, 0, 645, [
      [0, "#8B5A38"],
      [0.5, "#6D4328"],
      [1, "#4F2F1B"],
    ])
  );
  // Subtle vertical wood slat shading
  for (let x = 20; x < 1024; x += 58) {
    c.fillRect(x, 475, 4, 170, solid("#432614", 0.22));
    c.fillRect(x + 4, 475, 3, 170, solid("#C99364", 0.10));
  }
  c.fillRect(0, 470, 1024, 12, solid("#A47047", 0.6));
  c.fillRect(0, 482, 1024, 6, solid("#4A2B18", 0.35));

  // Sunlit Morning Window (Upper Left, soft mullion frames, zero text)
  const winGlow = new PathBuilder().roundRect(-14, 12, 245, 442, 8);
  c.fill(
    winGlow,
    linearGrad(0, 0, 220, 450, [
      [0, "#FFFBF0"],
      [0.55, "#FFE8B8"],
      [1, "#F2C478"],
    ])
  );
  // Soft exterior garden foliage blur seen through sunlit window
  c.withClip(winGlow, () => {
    c.fillGlow(65, 355, 130, "#A9BD86", 0.42);
    c.fillGlow(175, 305, 105, "#8EA56E", 0.38);
    c.fillGlow(110, 145, 120, "#FFFDF5", 0.65, "screen");
    // Soft diagonal window pane glass reflection
    const sheen = new PathBuilder()
      .moveTo(20, 12)
      .lineTo(105, 12)
      .lineTo(230, 320)
      .lineTo(230, 415)
      .close();
    c.fill(sheen, solid("#FFFFFF", 0.16), { mode: "screen" });
  });
  // Soft wooden mullions
  c.fillRect(108, 12, 14, 442, solid("#7D5234", 0.85));
  c.fillRect(122, 12, 5, 442, solid("#D2A478", 0.35));
  c.fillRect(0, 222, 232, 14, solid("#7D5234", 0.85));
  c.fillRect(0, 236, 232, 4, solid("#4D2F1C", 0.35));
  c.fillRect(224, 12, 18, 452, linearGrad(224, 0, 242, 0, [[0, "#B8845A"], [1, "#6A4228"]]));
  c.fillRect(0, 446, 250, 20, linearGrad(0, 446, 0, 466, [[0, "#D4A373"], [1, "#6E452A"]]));

  // Softly blurred potted plant leaves near window corner
  const leaves: readonly [number, number, number, number, number, string][] = [
    [225, 405, 58, 22, -0.85, "#6E8555"],
    [255, 390, 52, 20, -0.35, "#7F9862"],
    [275, 422, 46, 18, 0.2, "#5D7346"],
    [200, 425, 48, 19, -1.25, "#87A16B"],
    [245, 362, 44, 16, -0.62, "#9AB37A"],
  ];
  for (const [lx, ly, rx, ry, rot, col] of leaves) {
    const lf = new PathBuilder()
      .moveTo(-rx, 0)
      .quadTo(0, -ry * 1.4, rx, 0, 12)
      .quadTo(0, ry * 1.4, -rx, 0, 12)
      .close()
      .transform(lx, ly, rot);
    c.fill(lf, solid(col, 0.82));
  }
  // Small muted terracotta planter pot
  const pot = new PathBuilder()
    .moveTo(205, 428)
    .lineTo(258, 428)
    .lineTo(250, 472)
    .lineTo(213, 472)
    .close();
  c.fill(pot, linearGrad(205, 428, 258, 428, [[0, "#C78358"], [0.65, "#A35E38"], [1, "#7B4223"]]));

  // Vintage Softly Domed Brass-and-Cream Espresso Machine Silhouette (0px ink, recedes into sunlit haze)
  c.fillGlow(110, 560, 145, "#7A5232", 0.16);
  // Domed warm cream top canopy (soft sunlit haze, still clearly reads as vintage espresso machine)
  const machDome = new PathBuilder()
    .moveTo(-12, 416)
    .bezierTo(-12, 366, 36, 352, 98, 352)
    .bezierTo(160, 352, 200, 370, 202, 418)
    .close();
  c.fill(
    machDome,
    linearGrad(0, 352, 200, 418, [
      [0, "#F6E4C2", 0.92],
      [0.5, "#DDC092", 0.88],
      [1, "#AE8658", 0.84],
    ])
  );
  // Warm brass-cream body receding softly into background mist
  const machBody = new PathBuilder().roundRect(-14, 404, 216, 244, 18);
  c.fill(
    machBody,
    linearGrad(-14, 404, 202, 404, [
      [0, "#EBD2AA", 0.90],
      [0.42, "#DEC092", 0.86],
      [0.78, "#B89064", 0.82],
      [1, "#946C44", 0.78],
    ])
  );
  // Top brass cup-warmer rail & soft blurred cups
  c.fill(
    new PathBuilder().roundRect(-8, 358, 200, 10, 5),
    linearGrad(0, 358, 0, 368, [[0, "#F5D491", 0.75], [1, "#BA8C46", 0.68]])
  );
  for (let i = 0; i < 2; i++) {
    const cx = 56 + i * 50;
    c.fill(
      new PathBuilder().roundRect(cx - 18, 326, 36, 32, 8),
      linearGrad(cx - 18, 326, cx + 18, 326, [
        [0, "#FCF3E3", 0.78],
        [0.65, "#E5CFAF", 0.72],
        [1, "#C4A782", 0.68],
      ])
    );
  }
  // Upper brass trim band
  c.fill(
    new PathBuilder().roundRect(-10, 412, 214, 12, 4),
    linearGrad(0, 412, 0, 424, [[0, "#F4CE84", 0.82], [1, "#B88442", 0.72]])
  );
  // Soft warm taupe-bronze front face recess (NO harsh gray boxy slab!)
  c.fill(
    new PathBuilder().roundRect(42, 446, 152, 168, 16),
    linearGrad(42, 446, 194, 614, [
      [0, "#A9896B", 0.62],
      [0.48, "#C2A180", 0.56],
      [1, "#8A6A4E", 0.6],
    ])
  );
  // Soft drip tray band
  c.fill(
    new PathBuilder().roundRect(44, 594, 148, 20, 6),
    linearGrad(44, 594, 192, 594, [[0, "#7C5E46", 0.55], [0.5, "#9A7A5E", 0.5], [1, "#6C503A", 0.55]])
  );
  // Blank antique brass pressure dial (strictly NO numbers, NO letters)
  c.fill(new PathBuilder().circle(136, 478, 23), solid("#C99E58", 0.76));
  c.fill(new PathBuilder().circle(136, 478, 17.5), radialGrad(132, 474, 2, 18, [[0, "#FFF9EC", 0.85], [1, "#E5D3B4", 0.78]]));
  c.stroke(new PathBuilder().moveTo(136, 478).lineTo(145, 469), "#8A5E3B", 2.0, { alpha: 0.72 });
  c.fill(new PathBuilder().circle(136, 478, 2.8), solid("#8A5E3B", 0.75));
  // Soft grouphead & wooden portafilter silhouette
  c.fill(
    new PathBuilder().roundRect(96, 514, 66, 30, 8),
    linearGrad(96, 514, 162, 514, [[0, "#E7D3B8", 0.78], [0.55, "#BCA286", 0.7], [1, "#8C7056", 0.65]])
  );
  c.fill(
    new PathBuilder().roundRect(0, -7.5, 80, 15, 7.5).transform(148, 534, 0.24),
    linearGrad(144, 524, 224, 558, [[0, "#A0683E", 0.76], [1, "#6C4020", 0.7]])
  );
  // Subtle chrome steam wand silhouette
  c.stroke(
    new PathBuilder().moveTo(76, 504).quadTo(58, 545, 64, 586),
    "#DFCEB4",
    5.0,
    { alpha: 0.62 }
  );
  // Warm sunlit morning haze veil subtly softening the whole espresso machine
  c.fillGlow(110, 480, 165, "#FFEBC2", 0.16, "screen");

  // Back floating warm oak shelf on viewer-right
  c.fill(
    new PathBuilder().roundRect(708, 348, 330, 18, 5),
    linearGrad(0, 348, 0, 366, [[0, "#A97144"], [1, "#603A1F"]])
  );
  c.fillRect(718, 366, 306, 14, solid("#432615", 0.25));
  // Softly blurred cup stack on right shelf
  for (let row = 0; row < 2; row++) {
    const sy = 314 - row * 31;
    const ox = row === 1 ? 6 : 0;
    c.fill(
      new PathBuilder().roundRect(762 + ox, sy, 46, 34, 9),
      linearGrad(762, sy, 808, sy, [[0, "#F3E4CB"], [0.7, "#CFB696"], [1, "#9B7F62"]])
    );
    // tiny handle hint
    c.stroke(
      new PathBuilder().moveTo(806 + ox, sy + 9).quadTo(820 + ox, sy + 17, 806 + ox, sy + 26),
      "#CFB696",
      4.5,
      { alpha: 0.75 }
    );
  }
  c.fill(
    new PathBuilder().roundRect(838, 308, 48, 40, 10),
    linearGrad(838, 308, 886, 308, [[0, "#EFE0C5"], [0.65, "#C7AC8B"], [1, "#8E7358"]])
  );
  // Amber glass bean jar silhouette (label-less, wordless!)
  const jar = new PathBuilder().roundRect(910, 260, 62, 88, 12);
  c.fill(
    jar,
    linearGrad(910, 260, 972, 260, [
      [0, "#9E6B38", 0.78],
      [0.35, "#D19E5F", 0.65],
      [0.8, "#5F391D", 0.85],
      [1, "#3E2210", 0.9],
    ])
  );
  c.fill(new PathBuilder().roundRect(918, 250, 46, 14, 5), solid("#784F2A"));
  c.fill(new PathBuilder().roundRect(920, 276, 10, 58, 5), solid("#FFF1D4", 0.25), { mode: "screen" });

  // Softly glowing Edison Pendant Lamps (upper-right warm café rhythm)
  const lamps: readonly [number, number, number][] = [
    [806, 122, 1.0],
    [934, 178, 0.78],
  ];
  for (const [lx, ly, sc] of lamps) {
    c.stroke(new PathBuilder().moveTo(lx, -4).lineTo(lx, ly - 32 * sc), "#3B2418", 3.2 * sc, {
      alpha: 0.78,
    });
    // Wide warm ambient halo
    c.fillGlow(lx, ly + 14 * sc, 130 * sc, "#FFD479", 0.34, "screen");
    // Brass socket cap
    c.fill(
      new PathBuilder().roundRect(lx - 13 * sc, ly - 34 * sc, 26 * sc, 24 * sc, 5 * sc),
      linearGrad(lx - 13 * sc, ly, lx + 13 * sc, ly, [
        [0, "#F3CA7A"],
        [0.5, "#B88435"],
        [1, "#6C4618"],
      ])
    );
    // Warm glass teardrop bulb
    const bulb = new PathBuilder()
      .moveTo(lx - 9 * sc, ly - 10 * sc)
      .bezierTo(lx - 32 * sc, ly + 12 * sc, lx - 24 * sc, ly + 42 * sc, lx, ly + 42 * sc)
      .bezierTo(lx + 24 * sc, ly + 42 * sc, lx + 32 * sc, ly + 12 * sc, lx + 9 * sc, ly - 10 * sc)
      .close();
    c.fill(
      bulb,
      radialGrad(lx, ly + 18 * sc, 2 * sc, 34 * sc, [
        [0, "#FFFDF0"],
        [0.55, "#FFE39A", 0.92],
        [1, "#EAA849", 0.65],
      ])
    );
    // Tiny warm filament arc
    c.stroke(
      new PathBuilder().moveTo(lx - 4 * sc, ly + 10 * sc).quadTo(lx, ly + 26 * sc, lx + 4 * sc, ly + 10 * sc),
      "#FFF9E2",
      2.0 * sc,
      { alpha: 0.9 }
    );
  }

  // Soft painterly background bokeh circles (very subtle depth polish)
  for (let i = 0; i < 8; i++) {
    const bx = 640 + rng() * 360;
    const by = 40 + rng() * 380;
    const br = 12 + rng() * 24;
    c.fillGlow(bx, by, br, "#FFE8AF", 0.08 + rng() * 0.07, "screen");
  }
}

// ============================================================================
// Scene Layer 2: Shiba Inu Barista Body, Apron, Chambray Shirt & Head
// ============================================================================

function drawShibaTorsoAndOutfit(c: Canvas2D): void {
  // Subtle separation halo behind torso against warm wall
  c.fillGlow(488, 468, 225, "#5A3016", 0.14);

  // Outer Slate-Chambray Shirt torso (3/4 shifted slightly left, seamless into sleeves!)
  const shirt = new PathBuilder()
    .moveTo(352, 650)
    .bezierTo(324, 558, 326, 466, 366, 410)
    .bezierTo(400, 372, 442, 360, 488, 360)
    .bezierTo(542, 360, 594, 378, 632, 416)
    .bezierTo(662, 456, 668, 546, 646, 650)
    .close();
  c.fill(
    shirt,
    linearGrad(340, 372, 664, 620, [
      [0, "#91B2CE"],
      [0.42, "#6B8CAA"],
      [0.85, "#46627D"],
      [1, "#364E64"],
    ])
  );
  c.withClip(shirt, () => {
    // Golden-hour shoulder sunbeam highlight (viewer-left)
    c.fillGlow(380, 420, 120, "#D8EBF8", 0.34, "screen");
    // Soft woven crease folds
    c.stroke(new PathBuilder().moveTo(372, 488).quadTo(394, 534, 384, 608), "#32495E", 5.0, {
      alpha: 0.28,
    });
    c.stroke(new PathBuilder().moveTo(628, 488).quadTo(608, 538, 616, 608), "#2E4255", 5.0, {
      alpha: 0.32,
    });
  });
  c.stroke(shirt, INK, 3.2);

  // Saddle-leather cross-back apron straps curving naturally over 3/4 shoulders
  const leftStrap = new PathBuilder()
    .moveTo(396, 372)
    .quadTo(382, 410, 398, 466)
    .lineTo(426, 462)
    .quadTo(412, 410, 424, 368)
    .close();
  c.fill(leftStrap, linearGrad(386, 370, 426, 464, [[0, "#B07244"], [0.6, "#834E29"], [1, "#5C3318"]]));
  c.stroke(leftStrap, INK, 2.0);

  const rightStrap = new PathBuilder()
    .moveTo(570, 376)
    .quadTo(584, 412, 570, 466)
    .lineTo(544, 462)
    .quadTo(558, 412, 546, 370)
    .close();
  c.fill(rightStrap, linearGrad(544, 372, 584, 464, [[0, "#9E643A"], [0.6, "#754423"], [1, "#522D15"]]));
  c.stroke(rightStrap, INK, 2.0);

  // Wide crisp Slate-Chambray Shirt Collar Flaps framing tufted neck fur & bow-tie
  const leftCollar = new PathBuilder()
    .moveTo(416, 356)
    .lineTo(484, 408)
    .lineTo(454, 434)
    .bezierTo(420, 416, 402, 390, 402, 368)
    .close();
  c.fill(leftCollar, linearGrad(406, 362, 480, 424, [[0, "#A4C2DA"], [1, "#60819E"]]));
  c.stroke(leftCollar, INK, 2.1);

  const rightCollar = new PathBuilder()
    .moveTo(554, 358)
    .lineTo(498, 408)
    .lineTo(528, 432)
    .bezierTo(558, 414, 570, 390, 568, 368)
    .close();
  c.fill(rightCollar, linearGrad(500, 362, 568, 424, [[0, "#8BAAC5"], [1, "#4E6B87"]]));
  c.stroke(rightCollar, INK, 2.1);

  // Plush Tufted Cream Shiba Neck Fur Collar (natural fur spikes, NO lacy scallops!)
  const bib = new PathBuilder()
    .moveTo(420, 332)
    .bezierTo(412, 362, 422, 396, 438, 414)
    .lineTo(452, 404)
    .lineTo(466, 426)
    .lineTo(482, 412)
    .lineTo(496, 430)
    .lineTo(510, 410)
    .lineTo(524, 422)
    .lineTo(536, 402)
    .bezierTo(552, 390, 558, 362, 548, 334)
    .close();
  c.fill(
    bib,
    linearGrad(422, 336, 554, 428, [
      [0, "#FFFBF2"],
      [0.58, "#F5E4C8"],
      [1, "#DEC098"],
    ])
  );
  c.withClip(bib, () => {
    // Soft chin cast shadow hugging top of neck fur
    c.fillGlow(480, 338, 62, "#C89F74", 0.36);
  });
  c.stroke(bib, INK_CREAM, 1.8, { alpha: 0.78 });
  c.stroke(
    new PathBuilder()
      .moveTo(420, 334)
      .bezierTo(414, 364, 422, 394, 438, 414)
      .lineTo(452, 404)
      .lineTo(466, 426),
    INK,
    2.1,
    { alpha: 0.72 }
  );

  // Crisp Terracotta-Rust Barista Bow-Tie (#A8482C) perched neatly below neck fluff!
  const btCx = 492;
  const btCy = 414;
  const btLeft = new PathBuilder()
    .moveTo(btCx - 4, btCy)
    .bezierTo(btCx - 20, btCy - 18, btCx - 40, btCy - 16, btCx - 40, btCy + 2)
    .bezierTo(btCx - 40, btCy + 18, btCx - 20, btCy + 18, btCx - 4, btCy + 4)
    .close();
  const btRight = new PathBuilder()
    .moveTo(btCx + 4, btCy)
    .bezierTo(btCx + 18, btCy - 17, btCx + 36, btCy - 15, btCx + 36, btCy + 2)
    .bezierTo(btCx + 36, btCy + 17, btCx + 18, btCy + 17, btCx + 4, btCy + 4)
    .close();
  c.fill(btLeft, linearGrad(btCx - 40, btCy - 14, btCx, btCy + 16, [[0, "#C95D3A"], [0.55, "#A8482C"], [1, "#722A16"]]));
  c.fill(btRight, linearGrad(btCx, btCy - 14, btCx + 36, btCy + 16, [[0, "#B85132"], [0.55, "#943C23"], [1, "#642412"]]));
  // Tiny subtle bow pleat creases
  c.stroke(new PathBuilder().moveTo(btCx - 8, btCy + 1).lineTo(btCx - 26, btCy - 4), "#61200E", 1.5, { alpha: 0.55 });
  c.stroke(new PathBuilder().moveTo(btCx - 8, btCy + 3).lineTo(btCx - 24, btCy + 8), "#61200E", 1.5, { alpha: 0.5 });
  c.stroke(new PathBuilder().moveTo(btCx + 8, btCy + 1).lineTo(btCx + 24, btCy - 4), "#591D0D", 1.5, { alpha: 0.55 });
  c.stroke(new PathBuilder().moveTo(btCx + 8, btCy + 3).lineTo(btCx + 22, btCy + 8), "#591D0D", 1.5, { alpha: 0.5 });
  c.stroke(btLeft, INK, 2.0);
  c.stroke(btRight, INK, 2.0);
  const btKnot = new PathBuilder().roundRect(btCx - 9, btCy - 9, 18, 20, 6);
  c.fill(btKnot, radialGrad(btCx - 2, btCy - 3, 1, 14, [[0, "#D46945"], [0.6, "#A8482C"], [1, "#682412"]]));
  c.stroke(btKnot, INK, 2.0);

  // Olive-Green Waxed-Canvas Barista Apron Bib
  const apron = new PathBuilder()
    .moveTo(398, 444)
    .quadTo(486, 458, 574, 444)
    .bezierTo(596, 502, 622, 560, 630, 652)
    .lineTo(354, 652)
    .bezierTo(360, 560, 382, 502, 398, 444)
    .close();
  c.fill(
    apron,
    linearGrad(364, 448, 626, 650, [
      [0, "#627A50"],
      [0.36, "#4D623F"],
      [0.78, "#38482C"],
      [1, "#2A3720"],
    ])
  );
  c.withClip(apron, () => {
    // Soft sunbeam graze on viewer-left apron shoulder
    c.fillGlow(408, 496, 130, "#A4BC82", 0.25, "screen");
    // Waxed canvas drape folds
    c.stroke(new PathBuilder().moveTo(418, 466).quadTo(428, 548, 416, 648), "#222E18", 16, { alpha: 0.22 });
    c.stroke(new PathBuilder().moveTo(552, 466).quadTo(546, 548, 564, 648), "#1E2915", 18, { alpha: 0.26 });
    // Soft shadow under bow-tie & bib top
    c.fillGlow(492, 444, 52, "#1F2B15", 0.22);
    // Cream topstitching along upper hem & side hems
    c.stroke(new PathBuilder().moveTo(408, 454).quadTo(486, 467, 564, 454), "#F3E5C8", 1.6, {
      dashed: 6,
      gap: 5,
      alpha: 0.88,
    });
    c.stroke(new PathBuilder().moveTo(406, 460).bezierTo(388, 514, 368, 568, 364, 648), "#F3E5C8", 1.4, {
      dashed: 6,
      gap: 5,
      alpha: 0.65,
    });
    c.stroke(new PathBuilder().moveTo(566, 460).bezierTo(588, 514, 612, 568, 620, 648), "#F3E5C8", 1.4, {
      dashed: 6,
      gap: 5,
      alpha: 0.6,
    });
    // Discreet folded cream-linen barista towel corner tucked in side hip pocket
    const towel = new PathBuilder()
      .moveTo(560, 560)
      .bezierTo(578, 540, 600, 544, 608, 566)
      .lineTo(614, 602)
      .lineTo(566, 598)
      .close();
    c.fill(towel, linearGrad(564, 542, 608, 600, [[0, "#FCF5E7"], [1, "#DECAB0"]]));
    c.stroke(new PathBuilder().moveTo(574, 550).lineTo(584, 594), "#556B45", 3.5, { alpha: 0.55 });
    c.stroke(new PathBuilder().moveTo(582, 549).lineTo(592, 594), "#556B45", 1.8, { alpha: 0.45 });
    c.stroke(towel, INK, 1.5, { alpha: 0.68 });

    // Front kangaroo pocket hem
    const pocket = new PathBuilder().roundRect(400, 558, 176, 98, 12);
    c.fill(pocket, linearGrad(400, 558, 576, 648, [[0, "#435636"], [1, "#2C3A23"]]));
    c.stroke(pocket, INK, 1.8);
    c.stroke(new PathBuilder().moveTo(408, 568).lineTo(568, 568), "#F3E5C8", 1.5, {
      dashed: 6,
      gap: 5,
      alpha: 0.82,
    });
  });
  c.stroke(apron, INK, 3.2);

  // Antique Brass Grommets & Rivets
  const rivets: readonly [number, number][] = [
    [412, 456],
    [560, 456],
    [408, 566],
    [568, 566],
  ];
  for (const [rx, ry] of rivets) {
    c.fill(new PathBuilder().circle(rx, ry + 1.5, 8.0), solid("#1F2817", 0.5));
    c.fill(
      new PathBuilder().circle(rx, ry, 7.3),
      radialGrad(rx - 2, ry - 2, 1, 7.6, [
        [0, "#FFE498"],
        [0.45, "#D9A447"],
        [1, "#7B511A"],
      ])
    );
    c.stroke(new PathBuilder().circle(rx, ry, 7.3), INK, 1.35);
    c.fill(new PathBuilder().circle(rx, ry, 2.2), solid("#573510"));
  }
}

function drawShibaHead(c: Canvas2D): void {
  // Dynamic 15-18° 3/4 head turn toward viewer-right, slight downward focus lean!
  const headCx = 468;
  const headCy = 248;
  const tilt = 0.085; // ~5° gentle forward-right leaning concentration

  const H = (lx: number, ly: number): Pt => xformPt(lx, ly, headCx, headCy, tilt);
  const hp = (pb: PathBuilder): PathBuilder => pb.transform(headCx, headCy, tilt);

  // Soft cast shadow beneath chin onto chest fur & bow-tie
  c.fill(
    hp(new PathBuilder().ellipse(10, 114, 88, 24)),
    radialGrad(...H(10, 114), 8, 90, [
      [0, "#3D2212", 0.36],
      [1, "#3D2212", 0],
    ])
  );

  // --- Stout Plush Triangular Shiba Prick Ears (~118px tall, thick plush bases, 3/4 perspective!) ---
  // Left Ear (viewer-left, fuller width in 3/4 view + luminous golden rim!)
  const leftEar = hp(
    new PathBuilder()
      .moveTo(-112, -26)
      .bezierTo(-124, -72, -122, -112, -104, -138)
      .bezierTo(-92, -152, -76, -144, -56, -120)
      .bezierTo(-38, -98, -26, -84, -20, -72)
      .close()
  );
  c.fill(
    leftEar,
    linearGrad(...H(-112, -142), ...H(-32, -44), [
      [0, "#B85320"],
      [0.24, "#EA9348"],
      [0.72, "#CC682D"],
      [1, "#9E461C"],
    ])
  );
  c.withClip(leftEar, () => {
    // Luminous golden-hour rim light along sunlit left ear
    c.stroke(
      hp(new PathBuilder().moveTo(-104, -134).bezierTo(-120, -102, -120, -64, -108, -30)),
      "#FFE9AC",
      6.5,
      { alpha: 0.72 }
    );
  });
  c.stroke(leftEar, INK, 3.4);

  // Left inner ear velvet pocket + feathery cream fluff tufts
  const leftInner = hp(
    new PathBuilder()
      .moveTo(-98, -42)
      .bezierTo(-106, -74, -104, -104, -92, -122)
      .bezierTo(-78, -114, -60, -96, -44, -70)
      .close()
  );
  c.fill(
    leftInner,
    linearGrad(...H(-96, -118), ...H(-60, -48), [
      [0, "#C98569"],
      [0.45, "#F2CDBA"],
      [1, "#FCF3E3"],
    ])
  );
  c.stroke(leftInner, INK_FUR, 1.4, { alpha: 0.42 });
  const leftTuft = hp(
    new PathBuilder()
      .moveTo(-94, -46)
      .quadTo(-78, -70, -84, -86)
      .quadTo(-70, -70, -66, -58)
      .quadTo(-58, -76, -54, -82)
      .quadTo(-48, -62, -52, -46)
      .close()
  );
  c.fill(leftTuft, solid("#FFF5E4", 0.94));

  // Right Ear (viewer-right, slightly foreshortened/smaller in 3/4 turn!)
  const rightEar = hp(
    new PathBuilder()
      .moveTo(100, -24)
      .bezierTo(116, -68, 118, -108, 104, -134)
      .bezierTo(94, -146, 80, -138, 62, -114)
      .bezierTo(44, -92, 34, -80, 28, -68)
      .close()
  );
  c.fill(
    rightEar,
    linearGrad(...H(106, -136), ...H(38, -42), [
      [0, "#8C3B15"],
      [0.28, "#D47536"],
      [0.72, "#B45523"],
      [1, "#8A3A15"],
    ])
  );
  c.withClip(rightEar, () => {
    c.stroke(
      hp(new PathBuilder().moveTo(102, -128).bezierTo(114, -98, 114, -64, 100, -30)),
      "#FFE1A0",
      4.2,
      { alpha: 0.48 }
    );
  });
  c.stroke(rightEar, INK, 3.3);

  const rightInner = hp(
    new PathBuilder()
      .moveTo(88, -40)
      .bezierTo(98, -72, 98, -100, 90, -118)
      .bezierTo(78, -108, 64, -90, 50, -66)
      .close()
  );
  c.fill(
    rightInner,
    linearGrad(...H(92, -114), ...H(60, -46), [
      [0, "#B87559"],
      [0.45, "#E8BDA9"],
      [1, "#F7EBDA"],
    ])
  );
  c.stroke(rightInner, INK_FUR, 1.3, { alpha: 0.38 });
  const rightTuft = hp(
    new PathBuilder()
      .moveTo(86, -44)
      .quadTo(72, -68, 80, -82)
      .quadTo(66, -66, 64, -56)
      .quadTo(56, -72, 54, -76)
      .quadTo(48, -58, 54, -44)
      .close()
  );
  c.fill(rightTuft, solid("#F7E8D0", 0.92));

  // --- Plush 3/4 Mochi-Cheek Shiba Head Silhouette with Organic Fur-Tuft Notches ---
  const head = hp(
    new PathBuilder()
      .moveTo(4, -100)
      .bezierTo(58, -100, 98, -72, 108, -26)
      // Viewer-right cheek (slightly foreshortened for 3/4 turn) + subtle fur notches
      .bezierTo(122, -2, 130, 18, 122, 34)
      .lineTo(130, 42)
      .bezierTo(120, 54, 114, 62, 102, 74)
      .lineTo(106, 82)
      .bezierTo(88, 96, 56, 108, 12, 112)
      // Broad plush chin curving left
      .bezierTo(-42, 114, -92, 102, -118, 82)
      // Viewer-left mochi cheek (fuller in 3/4 view!) + plush fur tuft breaks
      .lineTo(-128, 72)
      .bezierTo(-142, 58, -148, 44, -140, 32)
      .lineTo(-148, 22)
      .bezierTo(-144, 0, -130, -18, -114, -30)
      .bezierTo(-102, -74, -54, -100, 4, -100)
      .close()
  );
  c.fill(
    head,
    radialGrad(...H(-26, -48), 16, 174, [
      [0, "#F0A456"],
      [0.36, "#DE7E3A"],
      [0.74, "#BE5A24"],
      [1, "#8E3D16"],
    ])
  );

  c.withClip(head, () => {
    // Sunlit crown glow from upper-left morning window
    c.fillGlow(...H(-64, -58), 98, "#FFE9AC", 0.38, "screen");

    // Soft russet-sesame contour depth across forehead & far-right cheek edge
    c.fill(
      hp(new PathBuilder().ellipse(102, 4, 48, 74)),
      radialGrad(...H(110, 4), 4, 58, [
        [0, "#7C3110", 0.28],
        [1, "#7C3110", 0],
      ])
    );

    // Softly tufted Urajiro cream mask (shifted +8px for 3/4 depth, feathered fur edge!)
    const urajiro = hp(
      new PathBuilder()
        .moveTo(-152, 22)
        .bezierTo(-116, 12, -82, 16, -54, 28)
        .quadTo(-40, 36, -34, 28)
        .quadTo(-26, 40, -16, 44)
        .quadTo(10, 12, 34, 44)
        .quadTo(44, 38, 52, 28)
        .bezierTo(76, 16, 106, 14, 134, 26)
        .bezierTo(144, 76, 114, 118, 6, 124)
        .bezierTo(-116, 118, -158, 74, -152, 22)
        .close()
    );
    // Soft feathered peach-orange transition halo hugging the urajiro border
    c.stroke(urajiro, "#E69956", 9.5, { alpha: 0.55 });
    c.fill(
      urajiro,
      linearGrad(...H(-90, 22), ...H(96, 114), [
        [0, "#FFFDF5"],
        [0.46, "#FCF0DA"],
        [0.82, "#EAD2B0"],
        [1, "#D2B28A"],
      ])
    );

    // Golden-hour rim-light highlight sweeping down the plush sunlit left cheek
    c.stroke(
      hp(
        new PathBuilder()
          .moveTo(-114, -26)
          .bezierTo(-136, 4, -146, 30, -138, 56)
          .bezierTo(-124, 80, -92, 98, -48, 108)
      ),
      "#FFE9AC",
      6.5,
      { alpha: 0.62 }
    );

    // Soft blush warmth on plush mochi cheeks
    c.fillGlow(...H(-80, 56), 34, "#EC9A75", 0.2);
    c.fillGlow(...H(82, 54), 28, "#E08B68", 0.2);

    // Soft shadow beneath protruding 3D snout onto chin
    c.fillGlow(...H(10, 96), 44, "#C7A076", 0.42);

    // Soft russet nose-bridge stripe tapering toward protruding 3D snout (+10px right!)
    const muzzleBridge = hp(
      new PathBuilder()
        .moveTo(-18, -4)
        .quadTo(8, -18, 34, -4)
        .bezierTo(30, 22, 26, 40, 22, 52)
        .quadTo(10, 60, -4, 52)
        .bezierTo(-10, 40, -14, 22, -18, -4)
        .close()
    );
    c.fill(
      muzzleBridge,
      linearGrad(...H(-14, 16), ...H(34, 48), [
        [0, "#E0803C", 0.85],
        [0.45, "#C76228", 0.65],
        [1, "#F4DEC1", 0],
      ])
    );

    // Subtle soft fur-direction accents along upper crown (warm ink, never black!)
    c.stroke(hp(new PathBuilder().moveTo(-12, -74).quadTo(2, -82, 16, -74)), INK_FUR, 2.0, { alpha: 0.34 });
    c.stroke(hp(new PathBuilder().moveTo(-2, -60).quadTo(8, -66, 18, -60)), INK_FUR, 1.8, { alpha: 0.26 });
  });

  // Outer tapered hero espresso head contour
  c.stroke(head, INK, 3.4);

  // Soft cream cheek-fur notch accents (warm tan, NOT black!)
  c.stroke(hp(new PathBuilder().moveTo(-132, 38).quadTo(-118, 42, -108, 38)), INK_CREAM, 1.8, { alpha: 0.65 });
  c.stroke(hp(new PathBuilder().moveTo(116, 40).quadTo(104, 44, 96, 40)), INK_CREAM, 1.7, { alpha: 0.6 });

  // --- Knitted 'Maru-Mayu' Cream Eyebrow Pips + Tiny Concentration Furrow ---
  const leftBrow = hp(new PathBuilder().ellipse(-28, -22, 13.0, 7.8, 0.38));
  const rightBrow = hp(new PathBuilder().ellipse(42, -21, 11.8, 7.4, -0.36));
  c.fill(leftBrow, radialGrad(...H(-30, -24), 1, 14, [[0, "#FFFDF5"], [1, "#F0DDBB"]]));
  c.fill(rightBrow, radialGrad(...H(40, -23), 1, 13, [[0, "#FFFDF5"], [1, "#E8D0A9"]]));
  // Cute tiny concentration furrow crease between brows
  c.stroke(hp(new PathBuilder().moveTo(2, -16).quadTo(7, -10, 8, -4)), INK_FUR, 1.7, { alpha: 0.42 });
  c.stroke(hp(new PathBuilder().moveTo(-40, -10).quadTo(-24, -4, -10, 2)), INK_FUR, 1.9, { alpha: 0.55 });
  c.stroke(hp(new PathBuilder().moveTo(54, -10).quadTo(40, -5, 28, 1)), INK_FUR, 1.8, { alpha: 0.52 });

  // --- Hooded, Laser-Focused Downward Almond Shiba Eyes (NO surprised arch, NO flat rect bar!) ---
  const drawEye = (ex: number, ey: number, side: -1 | 1, scaleX = 1): void => {
    const hw = 19.5 * scaleX;
    // Soft warm orbital shading socket
    c.fill(hp(new PathBuilder().ellipse(ex, ey + 2, hw + 2.5, 13.5, side * -0.10)), solid("#6E3314", 0.24));

    // Hooded almond eye contour: upper lid slopes DOWN toward the center/nose in intense focus!
    const eyeShape = hp(
      new PathBuilder()
        .moveTo(ex - hw * side, ey - 2.5)
        .bezierTo(ex - hw * 0.35 * side, ey - 7.5, ex + hw * 0.45 * side, ey - 3.5, ex + hw * side, ey + 5.5)
        .bezierTo(ex + hw * 0.45 * side, ey + 15.5, ex - hw * 0.45 * side, ey + 15.0, ex - hw * side, ey - 2.5)
        .close()
    );
    // Warm-ivory sclera peeks along upper-outer crescent so downward gaze pops even at thumbnail!
    c.fill(eyeShape, solid("#FFF9F0"));

    c.withClip(eyeShape, () => {
      // Both irises converge deadpan downward onto the pouring stream/spout (zero side-eye!)
      const gazeX = ex + (side < 0 ? 3.8 : 1.4) * scaleX;
      const gazeY = ey + 7.4;
      const irisR = 12.2 * Math.min(1, scaleX + 0.08);
      c.fill(
        hp(new PathBuilder().circle(gazeX, gazeY, irisR)),
        radialGrad(...H(gazeX - 1, gazeY + 3.2), 1, irisR, [
          [0, "#1A0D07"],
          [0.52, "#3A1C0E"],
          [0.84, "#86471E"],
          [1, "#2A1208"],
        ])
      );
      c.fill(hp(new PathBuilder().circle(gazeX + 0.3, gazeY + 0.8, irisR * 0.48)), solid("#120904"));

      // Soft curved eyelid shadow arc hugging the hooded upper contour (replaces flat rect bar!)
      c.stroke(
        hp(
          new PathBuilder()
            .moveTo(ex - (hw + 2) * side, ey - 2.0)
            .bezierTo(ex - hw * 0.35 * side, ey - 7.0, ex + hw * 0.45 * side, ey - 3.0, ex + (hw + 2) * side, ey + 6.0)
        ),
        "#3A1B0E",
        5.5,
        { alpha: 0.34 }
      );

      // Crisp bright window catchlight + warm secondary amber bounce dot
      c.fill(hp(new PathBuilder().circle(gazeX - 3.4, gazeY - 3.6, 3.3)), solid("#FFFFFF"));
      c.fill(hp(new PathBuilder().circle(gazeX + 3.8, gazeY + 3.2, 1.6)), solid("#FFE6B3", 0.88));
    });

    // Bold confident hooded upper lash line selling artisan deadpan concentration!
    c.stroke(
      hp(
        new PathBuilder()
          .moveTo(ex - (hw + 1.5) * side, ey - 3.0)
          .bezierTo(ex - hw * 0.35 * side, ey - 8.2, ex + hw * 0.45 * side, ey - 4.0, ex + (hw + 1.5) * side, ey + 5.8)
      ),
      INK,
      3.9,
      { widthFn: (t) => 0.78 + 0.52 * Math.sin(t * Math.PI) }
    );
    // Delicate lower lid line
    c.stroke(
      hp(
        new PathBuilder()
          .moveTo(ex - hw * 0.92 * side, ey - 0.5)
          .bezierTo(ex - hw * 0.35 * side, ey + 15.2, ex + hw * 0.45 * side, ey + 15.0, ex + hw * 0.92 * side, ey + 5.8)
      ),
      INK,
      1.6,
      { alpha: 0.78 }
    );
  };

  drawEye(-36, 17, -1, 1.0);
  drawEye(46, 18, 1, 0.90); // slight foreshortening on viewer-right eye for 3/4 turn!

  // --- Protruding 3D Snout (+10px right!), Plump Breath-Holding Whisker-Pads & Tiny Blep ---
  const sx = 10; // snout center shifted +10px for genuine 3/4 volume
  // Plump softly puffed whisker-pad highlight clouds
  c.fillGlow(...H(sx - 26, 70), 34, "#FFFFFF", 0.58, "screen");
  c.fillGlow(...H(sx + 24, 68), 28, "#FFF9EE", 0.46, "screen");
  // Subtle rounded bottom snout shadow curve
  c.stroke(hp(new PathBuilder().moveTo(sx - 38, 76).quadTo(sx - 20, 96, sx, 86)), "#C8A078", 2.2, { alpha: 0.42 });

  // Focused philtrum & tight 'ω' breath-holding mouth
  c.stroke(hp(new PathBuilder().moveTo(sx, 60).lineTo(sx, 77)), INK, 2.2);
  const mouthL = hp(new PathBuilder().moveTo(sx, 77).quadTo(sx - 13, 89, sx - 32, 80));
  const mouthR = hp(new PathBuilder().moveTo(sx, 77).quadTo(sx + 11, 88, sx + 26, 79));

  // Tiny coral-pink concentration blep peeking out bottom-left of mouth!
  const blep = hp(
    new PathBuilder()
      .moveTo(sx - 22, 82)
      .bezierTo(sx - 24, 100, sx - 16, 107, sx - 9, 105)
      .bezierTo(sx - 2, 103, sx - 2, 92, sx - 5, 81)
      .close()
  );
  c.fill(
    blep,
    linearGrad(...H(sx - 20, 82), ...H(sx - 6, 105), [
      [0, "#DF6D70"],
      [0.45, "#F69596"],
      [1, "#FBB8B4"],
    ])
  );
  c.stroke(hp(new PathBuilder().moveTo(sx - 13, 84).quadTo(sx - 12, 92, sx - 13, 98)), "#C85B5E", 1.2, { alpha: 0.55 });
  c.fill(hp(new PathBuilder().ellipse(sx - 16, 94, 2.5, 1.4, -0.35)), solid("#FFE8E6", 0.88));
  c.stroke(blep, INK, 1.8);

  c.stroke(mouthL, INK, 2.5, { widthFn: (t) => 0.9 + 0.25 * (1 - t) });
  c.stroke(mouthR, INK, 2.4, { widthFn: (t) => 0.9 + 0.25 * (1 - t) });

  // Glossy Dark Leather Triangular-Heart Shiba Nose (shifted +10px for 3/4 snout!)
  const nose = hp(
    new PathBuilder()
      .moveTo(sx, 42)
      .bezierTo(sx + 18, 41, sx + 25, 47, sx + 20, 56)
      .bezierTo(sx + 15, 65, sx + 5, 69, sx, 69)
      .bezierTo(sx - 5, 69, sx - 16, 65, sx - 21, 56)
      .bezierTo(sx - 26, 47, sx - 19, 41, sx, 42)
      .close()
  );
  c.fill(
    nose,
    radialGrad(...H(sx - 6, 47), 2, 26, [
      [0, "#543B32"],
      [0.36, "#2A1A13"],
      [1, "#140B07"],
    ])
  );
  c.stroke(hp(new PathBuilder().moveTo(sx - 11, 54).quadTo(sx - 9, 58, sx - 6, 57)), "#090402", 2.0);
  c.stroke(hp(new PathBuilder().moveTo(sx + 11, 54).quadTo(sx + 9, 58, sx + 6, 57)), "#090402", 2.0);
  c.fill(hp(new PathBuilder().ellipse(sx - 6, 48, 7.6, 3.6, -0.22)), solid("#FFF6E8", 0.62));
  c.stroke(nose, INK, 1.9);

  // Subtle whisker dots & fine tapered whiskers
  const dots: readonly [number, number][] = [
    [sx - 32, 68], [sx - 40, 71], [sx - 35, 76],
    [sx + 28, 67], [sx + 35, 70], [sx + 31, 75],
  ];
  for (const [dx, dy] of dots) {
    c.fill(hp(new PathBuilder().circle(dx, dy, 1.7)), solid(INK_FUR, 0.44));
  }
  const whiskers: readonly [number, number, number, number, number, number][] = [
    [sx - 36, 70, sx - 72, 64, sx - 110, 68],
    [sx - 38, 76, sx - 76, 77, sx - 112, 85],
    [sx + 32, 69, sx + 64, 64, sx + 96, 68],
    [sx + 34, 75, sx + 66, 76, sx + 98, 84],
  ];
  for (const [x0, y0, cx, cy, x1, y1] of whiskers) {
    c.stroke(
      hp(new PathBuilder().moveTo(x0, y0).quadTo(cx, cy, x1, y1)),
      "#6B4630",
      1.1,
      { alpha: 0.34, widthFn: (t) => 1 - t * 0.7 }
    );
  }
}

// ============================================================================
// Scene Layer 3: Foreground Walnut Countertop & Shadows
// ============================================================================

function drawCountertop(c: Canvas2D, rng: () => number): void {
  // Elevated ~38-40° rich glossy honey-walnut espresso bar surface
  const counterTop = new PathBuilder().rect(0, 650, 1024, 286);
  c.fill(
    counterTop,
    linearGrad(120, 650, 960, 936, [
      [0, "#A96F40"],
      [0.32, "#8F5831"],
      [0.68, "#6E3F22"],
      [1, "#4E2B15"],
    ])
  );

  c.withClip(counterTop, () => {
    // Diagonal morning sunbeam pool & warm cup reflection sheen on polished honey-walnut
    c.fillGlow(320, 748, 320, "#F4C988", 0.24, "screen");
    c.fillGlow(486, 868, 185, "#E0A868", 0.14, "screen");
    // Dark contact shadow strip under far counter rim / back edge
    c.fillRect(
      0,
      650,
      1024,
      22,
      linearGrad(0, 650, 0, 672, [[0, "#311A0C", 0.36], [1, "#311A0C", 0]])
    );
    // 6 broad, soft organic walnut wood-grain waves (NO harsh horizontal blind stripes!)
    const waves: readonly [number, number, number, string, number, number][] = [
      [682, 668, 694, "#4C2812", 18, 0.10],
      [726, 744, 718, "#C68F59", 22, 0.08],
      [774, 760, 788, "#43220E", 24, 0.11],
      [826, 842, 816, "#BA824D", 20, 0.07],
      [868, 852, 882, "#3E1F0C", 26, 0.11],
      [906, 916, 902, "#A8703E", 16, 0.07],
    ];
    for (const [y0, ym, y1, col, w, al] of waves) {
      c.stroke(
        new PathBuilder().moveTo(-20, y0).quadTo(512, ym, 1044, y1),
        col,
        w,
        { alpha: al }
      );
    }
    // Single subtle horizontal join seam
    c.stroke(new PathBuilder().moveTo(0, 838).lineTo(1024, 834), "#2E170A", 1.6, { alpha: 0.20 });
  });

  // Back lip warm rim highlight
  c.stroke(new PathBuilder().moveTo(0, 651).lineTo(1024, 651), "#D49B68", 2.0, { alpha: 0.42 });

  // Front beveled edge of bar counter (clean, no abrupt corner cloth!)
  c.fillRect(
    0,
    934,
    1024,
    24,
    linearGrad(0, 934, 0, 958, [
      [0, "#B07848"],
      [0.35, "#7A4726"],
      [1, "#432311"],
    ])
  );
  c.fillRect(
    0,
    958,
    1024,
    66,
    linearGrad(0, 958, 0, 1024, [
      [0, "#3B1E0F"],
      [1, "#241107"],
    ])
  );
  c.stroke(new PathBuilder().moveTo(0, 934).lineTo(1024, 934), INK, 2.0, { alpha: 0.40 });

  // Three crisp glossy roasted coffee beans for cozy café scale (zero clutter)
  const beans: readonly [number, number, number, number][] = [
    [736, 864, 13.0, 0.42],
    [770, 886, 11.4, -0.56],
    [224, 876, 12.2, 0.88],
  ];
  void rng;
  for (const [bx, by, br, brot] of beans) {
    c.fill(
      new PathBuilder().ellipse(bx + 4, by + 6, br * 1.06, br * 0.62, brot),
      solid("#261207", 0.40)
    );
    const bean = new PathBuilder().ellipse(bx, by, br, br * 0.7, brot);
    c.fill(
      bean,
      radialGrad(bx - 3, by - 3, 1, br * 1.2, [
        [0, "#834B28"],
        [0.5, "#502813"],
        [1, "#2B1408"],
      ])
    );
    c.stroke(bean, INK, 1.5);
    c.stroke(
      new PathBuilder()
        .moveTo(-br * 0.68, 0)
        .bezierTo(-br * 0.2, -br * 0.24, br * 0.2, br * 0.24, br * 0.68, 0)
        .transform(bx, by, brot),
      "#1A0B04",
      1.7
    );
    c.fill(
      new PathBuilder().ellipse(-br * 0.25, -br * 0.28, br * 0.26, br * 0.12, -0.2).transform(bx, by, brot),
      solid("#D4A57E", 0.50)
    );
  }
}

// ============================================================================
// Scene Layer 4: Saucer, Tilted Ceramic Cup, Crema & Pawprint-Heart Latte Art
// ============================================================================

type CupGeometry = {
  readonly cx: number;
  readonly cy: number;
  readonly tilt: number;
  readonly rx: number;
  readonly ry: number;
  readonly pourHit: Pt;
};

function drawSaucerCupAndLatteArt(c: Canvas2D, rng: () => number): CupGeometry {
  // Grounded saucer on the glossy honey-walnut bar
  const scx = 486;
  const scy = 816;
  const srx = 204;
  const sry = 66;

  // Directional warm cast shadow under saucer (pushed slightly right-down from morning left window)
  c.fill(
    new PathBuilder().ellipse(scx + 18, scy + 20, srx + 20, sry + 12),
    radialGrad(scx + 18, scy + 20, 26, srx + 18, [
      [0, "#1D0C04", 0.54],
      [0.65, "#261207", 0.30],
      [1, "#261207", 0],
    ])
  );

  // Saucer thickness skirt
  const saucerBase = new PathBuilder().ellipse(scx, scy + 12, srx - 14, sry - 4);
  c.fill(
    saucerBase,
    linearGrad(scx - srx, scy, scx + srx, scy + 20, [
      [0, "#D4BDA0"],
      [0.5, "#B79B7D"],
      [1, "#7B6048"],
    ])
  );
  c.stroke(saucerBase, INK, 2.8);

  // Saucer upper glazed bowl (clean porcelain, minimal subtle flecks)
  const saucerTop = new PathBuilder().ellipse(scx, scy, srx, sry);
  c.fill(
    saucerTop,
    radialGrad(scx - 46, scy - 14, 16, srx + 12, [
      [0, "#FCF5E8"],
      [0.62, "#E8D7BE"],
      [0.9, "#C9B093"],
      [1, "#A68A6E"],
    ])
  );
  c.withClip(saucerTop, () => {
    c.fill(
      new PathBuilder().ellipse(scx + 4, scy + 3, 114, 36),
      radialGrad(scx + 4, scy + 5, 10, 114, [
        [0, "#6E523A", 0.44],
        [0.65, "#8E7054", 0.22],
        [1, "#8E7054", 0],
      ])
    );
    c.stroke(new PathBuilder().ellipse(scx, scy + 1, srx - 4, sry - 3), "#FFFBF0", 3.5, { alpha: 0.44 });
  });
  c.stroke(saucerTop, INK, 3.0);

  // --- Enlarged ~38-40° Elevated Tilted Ceramic Latte Cup (+40% crema area!) ---
  const cupCx = 482;
  const cupCy = 708;
  const cupTilt = 0.165; // ~9.5° tilted gracefully toward pitcher spout!
  const mouthRx = 148;
  const mouthRy = 94;
  const rimRx = 162;
  const rimRy = 106;

  const CT = (lx: number, ly: number): Pt => xformPt(lx, ly, cupCx, cupCy, cupTilt);
  const cp = (pb: PathBuilder): PathBuilder => pb.transform(cupCx, cupCy, cupTilt);

  // Soft directional cast shadow beneath the lifted/tilted cup onto saucer well
  c.fill(
    new PathBuilder().ellipse(scx + 12, scy + 6, 108, 32),
    radialGrad(scx + 12, scy + 6, 8, 108, [
      [0, "#2B180B", 0.56],
      [0.7, "#3B2212", 0.22],
      [1, "#3B2212", 0],
    ])
  );

  // Cup Ear Handle (on viewer-right side, clean silhouette!)
  const handleOuter = cp(
    new PathBuilder()
      .moveTo(140, 32)
      .bezierTo(202, 16, 222, 70, 184, 112)
      .bezierTo(158, 136, 124, 140, 104, 134)
      .lineTo(110, 106)
      .bezierTo(132, 112, 152, 106, 164, 88)
      .bezierTo(182, 62, 168, 44, 134, 56)
      .close()
  );
  c.fill(
    handleOuter,
    linearGrad(...CT(136, 28), ...CT(194, 128), [
      [0, "#F5E7D0"],
      [0.45, "#DEC8AB"],
      [1, "#9B7C60"],
    ])
  );
  c.withClip(handleOuter, () => {
    c.stroke(cp(new PathBuilder().moveTo(146, 38).bezierTo(196, 24, 210, 70, 178, 104)), "#FFFBF0", 3.5, {
      alpha: 0.65,
    });
  });
  c.stroke(handleOuter, INK, 3.2);

  // Cup Exterior Bowl Silhouette (wide specialty latte bowl)
  const cupBody = cp(
    new PathBuilder()
      .moveTo(-rimRx, 0)
      .bezierTo(-rimRx + 6, 88, -118, 142, -74, 156)
      .quadTo(0, 170, 74, 156)
      .bezierTo(118, 142, rimRx - 6, 88, rimRx, 0)
      .close()
  );
  c.fill(
    cupBody,
    linearGrad(...CT(-rimRx, 34), ...CT(rimRx, 116), [
      [0, "#FCF5E6"],
      [0.24, "#F6EAD4"],
      [0.58, "#DFC8AA"],
      [0.86, "#B19071"],
      [1, "#8A6A4E"],
    ])
  );
  c.withClip(cupBody, () => {
    // Warm unglazed stoneware foot ring peeking at bottom curve
    c.fill(
      cp(new PathBuilder().rect(-104, 144, 208, 32)),
      linearGrad(...CT(-98, 152), ...CT(98, 152), [
        [0, "#C48D60"],
        [0.55, "#A36F48"],
        [1, "#70482C"],
      ])
    );
    // Sunlit left belly glow
    c.fillGlow(...CT(-100, 62), 102, "#FFFDF5", 0.36, "screen");
    // Soft saucer bounce along lower right curve
    c.stroke(cp(new PathBuilder().moveTo(-64, 140).quadTo(12, 158, 88, 134)), "#F7E7CA", 8, { alpha: 0.28 });
    // Soft cast shadow from cradling left paw onto cup wall
    c.fillGlow(...CT(-138, 76), 68, "#5A3D27", 0.36);
    // ~26 crisp intentional stoneware speckles (clean & great for PNG compression!)
    for (let i = 0; i < 26; i++) {
      const sx = (rng() - 0.5) * 280;
      const sy = 20 + rng() * 116;
      const p = CT(sx, sy);
      c.fill(new PathBuilder().circle(p[0], p[1], 1.1 + rng() * 1.1), solid("#6B4B33", 0.42 + rng() * 0.22));
    }
  });
  c.stroke(cupBody, INK, 3.5);

  // Thick Glazed Rolled Ceramic Cup Rim (outer ellipse)
  const rimOuter = cp(new PathBuilder().ellipse(0, 0, rimRx, rimRy));
  c.fill(
    rimOuter,
    linearGrad(...CT(-rimRx, -rimRy * 0.4), ...CT(rimRx, rimRy * 0.5), [
      [0, "#FFFDF7"],
      [0.36, "#F3E5CD"],
      [0.72, "#DBC3A4"],
      [1, "#B29172"],
    ])
  );
  c.stroke(rimOuter, INK, 3.3);

  // --- Rich Espresso Crema Bowl + "Layered Winged-Heart Shiba Pawprint" Latte Art ---
  const cremaEll = cp(new PathBuilder().ellipse(0, 1, mouthRx, mouthRy));
  c.fill(
    cremaEll,
    radialGrad(...CT(-12, -10), 10, mouthRx * 1.06, [
      [0, "#C97634"],
      [0.42, "#8F441A"],
      [0.78, "#61290E"],
      [1, "#461B08"],
    ])
  );

  // Normalized circular cup coordinates (u, v in [-1, 1]) -> tilted crema ellipse!
  const cupUV = (u: number, v: number): Pt => CT(u * mouthRx, 1 + v * mouthRy);

  // Outer-right blooming toe target where the white microfoam stream lands!
  const toeRightU = 0.52;
  const toeRightV = -0.14;
  const pourHit = cupUV(toeRightU, toeRightV);

  c.withClip(cremaEll, () => {
    // Inner ceramic wall shadow ring hugging top back of crema bowl
    c.stroke(cp(new PathBuilder().ellipse(0, 4, mouthRx - 1, mouthRy - 1)), "#2E1105", 12, { alpha: 0.50 });
    // Rich tiger-stripe marbling swirls across roasted chestnut crema
    c.fillGlow(...CT(-28, 12), 88, "#DF8B44", 0.24, "screen");
    c.stroke(
      cp(new PathBuilder().moveTo(-124, 14).bezierTo(-104, -56, -26, -78, 60, -56)),
      "#DA8A43",
      7.0,
      { alpha: 0.26 }
    );
    c.stroke(
      cp(new PathBuilder().moveTo(-114, 28).bezierTo(-74, 76, 26, 82, 108, 42)),
      "#C87330",
      5.5,
      { alpha: 0.24 }
    );
    c.stroke(
      cp(new PathBuilder().moveTo(-98, -12).bezierTo(-62, -62, 12, -72, 82, -38)),
      "#50200B",
      4.0,
      { alpha: 0.24 }
    );

    const mapUnitShape = (
      localPts: readonly Pt[],
      cu: number,
      cv: number,
      su: number,
      sv: number,
      rot = 0
    ): PathBuilder => {
      const ca = Math.cos(rot);
      const sa = Math.sin(rot);
      const pb = new PathBuilder();
      localPts.forEach(([x, y], idx) => {
        const rx = x * su;
        const ry = y * sv;
        const u = cu + rx * ca - ry * sa;
        const v = cv + rx * sa + ry * ca;
        const wp = cupUV(u, v);
        if (idx === 0) pb.moveTo(wp[0], wp[1]);
        else pb.lineTo(wp[0], wp[1]);
      });
      return pb.close();
    };

    const makeHeartPts = (n = 72): Pt[] => {
      const pts: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const hx = Math.pow(Math.sin(t), 3) * 1.06;
        const hy =
          -(
            13 * Math.cos(t) -
            5 * Math.cos(2 * t) -
            2 * Math.cos(3 * t) -
            Math.cos(4 * t)
          ) / 16;
        pts.push([hx, hy]);
      }
      return pts;
    };

    const makeTearToePts = (n = 42): Pt[] => {
      // Soft organic free-poured teardrop bloom (wider rounded outer dome, gentle pull-tail toward heart!)
      const pts: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const sx = Math.cos(a);
        const sy = Math.sin(a);
        const pinch = sy > 0 ? 1 - sy * 0.26 : 1 + (-sy) * 0.06;
        const elong = sy > 0 ? 1.18 : 0.96;
        pts.push([sx * pinch, sy * elong]);
      }
      return pts;
    };

    const makeEllipsePts = (n = 44): Pt[] => {
      const pts: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        pts.push([Math.cos(a), Math.sin(a)]);
      }
      return pts;
    };

    const drawSilkyFoam = (pb: PathBuilder, color: string, feather = "#E4BE93"): void => {
      c.stroke(pb, feather, 6.5, { alpha: 0.44 });
      c.fill(pb, solid(color));
    };

    // 1. LAYERED WINGED-TULIP HEART MAIN PAD (outer silky wrap crescent + nested crema cleft + plump heart!)
    const wrapBase = mapUnitShape(makeHeartPts(72), 0.0, 0.36, 0.50, 0.50, 0.0);
    drawSilkyFoam(wrapBase, "#F6E7D1", "#D8A675");
    // Thin golden-chestnut crema ring carved inside outer wrap (classic layered tulip band!)
    const cremaGap = mapUnitShape(makeHeartPts(60), 0.0, 0.33, 0.41, 0.43, 0.0);
    c.fill(cremaGap, solid("#9A4A1C", 0.88));
    // Plump glossy pull-through inner heart!
    const innerHeart = mapUnitShape(makeHeartPts(72), 0.0, 0.30, 0.35, 0.39, 0.0);
    drawSilkyFoam(innerHeart, "#FFFDF8", "#E6C7A1");
    // Pure white silky dome sheen & subtle warm pull-through cleft line
    c.fill(mapUnitShape(makeHeartPts(48), -0.02, 0.27, 0.24, 0.26, 0.0), solid("#FFFFFF", 0.65));
    c.stroke(
      cp(new PathBuilder().moveTo(0, 12).lineTo(0, 56)),
      "#D9AE84",
      2.0,
      { alpha: 0.32 }
    );

    // 2. Three completed organic teardrop-plump toe-pad blooms arching gracefully toward heart!
    const completedToes: readonly [number, number, number, number, number][] = [
      [-0.53, -0.14, 0.145, 0.185, -0.52], // outer-left toe angled inward
      [-0.22, -0.46, 0.145, 0.195, -0.16], // inner-left toe
      [0.21, -0.46, 0.145, 0.195, 0.16],   // inner-right toe
    ];
    for (const [tu, tv, su, sv, rot] of completedToes) {
      const toe = mapUnitShape(makeTearToePts(40), tu, tv, su, sv, rot);
      drawSilkyFoam(toe, "#FFFDF8", "#E4BE93");
      const toeHi = mapUnitShape(makeEllipsePts(24), tu - 0.025, tv - 0.04, su * 0.44, sv * 0.38, rot);
      c.fill(toeHi, solid("#FFFFFF", 0.68));
    }

    // 3. Outer-right toe pad (ACTIVELY BLOOMING under the pouring stream inside concentric ripples!)
    const ripple1 = mapUnitShape(makeEllipsePts(48), toeRightU, toeRightV, 0.22, 0.27, 0.38);
    c.stroke(ripple1, "#F6E2C5", 2.6, { alpha: 0.72 });
    const ripple2 = mapUnitShape(makeEllipsePts(48), toeRightU, toeRightV, 0.28, 0.34, 0.38);
    c.stroke(ripple2, "#DE9552", 1.8, { alpha: 0.52 });
    const activeToe = mapUnitShape(makeTearToePts(40), toeRightU, toeRightV, 0.155, 0.195, 0.46);
    drawSilkyFoam(activeToe, "#FFFDF8", "#EFE0C6");

    // Glossy espresso rim specular highlight arc
    c.stroke(cp(new PathBuilder().moveTo(-124, -22).quadTo(-82, -74, -14, -84)), "#FFF8EB", 2.6, { alpha: 0.44 });
  });

  c.stroke(cremaEll, INK, 2.2);

  // Glossy ceramic glaze crescent along sunlit front-left rim
  c.stroke(
    cp(new PathBuilder().moveTo(-150, 14).quadTo(-102, 82, -22, 100)),
    "#FFFDF6",
    4.2,
    { alpha: 0.62, widthFn: (t) => Math.sin(t * Math.PI) }
  );

  return { cx: cupCx, cy: cupCy, tilt: cupTilt, rx: mouthRx, ry: mouthRy, pourHit };
}

// ============================================================================
// Scene Layer 5: Seamless Left Arm, 3D Rolled Cuff & Cradling Paw Around Cup
// ============================================================================

function drawLeftArmAndPaw(c: Canvas2D): void {
  // Seamless slate-chambray left upper sleeve flowing cleanly from torso shoulder curve
  const sleeve = new PathBuilder()
    .moveTo(372, 404)
    .bezierTo(318, 434, 272, 494, 248, 566)
    .lineTo(318, 588)
    .bezierTo(334, 536, 362, 490, 392, 456)
    .close();
  c.fill(
    sleeve,
    linearGrad(258, 434, 380, 564, [
      [0, "#99BAD4"],
      [0.45, "#6E90AE"],
      [1, "#435E78"],
    ])
  );
  c.withClip(sleeve, () => {
    c.fillGlow(290, 476, 72, "#D8EAF7", 0.34, "screen");
    c.stroke(new PathBuilder().moveTo(276, 540).quadTo(312, 508, 348, 470), "#354B61", 4.5, { alpha: 0.30 });
  });
  // Stroke outer arm & armpit edges only (no diagonal line slicing across the shoulder!)
  c.stroke(
    new PathBuilder().moveTo(372, 404).bezierTo(318, 434, 272, 494, 248, 566),
    INK,
    3.2
  );
  c.stroke(
    new PathBuilder().moveTo(318, 588).bezierTo(334, 536, 362, 490, 392, 456),
    INK,
    3.0
  );

  // 3D Elliptical Rolled Cuff Opening (tucked seamlessly under cuff band!)
  const cuffCx = 283;
  const cuffCy = 578;
  const cuffRot = 0.26;
  const cuffInner = new PathBuilder().ellipse(cuffCx, cuffCy + 2, 36, 11, cuffRot);
  c.fill(cuffInner, solid("#2B3D4E"));

  // Shiba right forearm emerging CLEANLY out the elliptical cuff opening down to cup belly!
  const forearm = new PathBuilder()
    .moveTo(250, 580)
    .bezierTo(238, 636, 262, 692, 314, 738)
    .lineTo(348, 700)
    .bezierTo(324, 660, 316, 622, 318, 586)
    .close();
  c.fill(
    forearm,
    linearGrad(246, 580, 340, 726, [
      [0, "#EB9248"],
      [0.52, "#CE692D"],
      [0.84, "#E6BE92"],
      [1, "#FCF0DA"],
    ])
  );
  c.withClip(forearm, () => {
    c.stroke(new PathBuilder().moveTo(254, 594).quadTo(244, 646, 286, 704), "#FFE9AC", 5.0, { alpha: 0.50 });
  });
  c.stroke(forearm, INK, 3.2);

  // True 3D Wrapped Elliptical Rolled Cuff Band around forearm
  const cuffBand = new PathBuilder()
    .moveTo(cuffCx - 42, cuffCy - 14)
    .quadTo(cuffCx + 4, cuffCy - 24, cuffCx + 42, cuffCy + 6)
    .lineTo(cuffCx + 36, cuffCy + 28)
    .quadTo(cuffCx - 6, cuffCy + 2, cuffCx - 46, cuffCy + 10)
    .close();
  c.fill(
    cuffBand,
    linearGrad(cuffCx - 42, cuffCy - 14, cuffCx + 40, cuffCy + 24, [
      [0, "#AFC9DF"],
      [0.52, "#7898B5"],
      [1, "#49647E"],
    ])
  );
  c.stroke(cuffBand, INK, 2.8);

  // Plump Cream Paw Wrapping Around & UNDERNEATH the Lower-Left Curve of the Tilted Cup!
  const paw = new PathBuilder()
    .moveTo(306, 682)
    .bezierTo(310, 666, 330, 662, 344, 676)
    .bezierTo(366, 684, 376, 704, 368, 720)
    .bezierTo(372, 734, 364, 750, 344, 756)
    .bezierTo(320, 764, 294, 746, 290, 722)
    .close();
  c.fill(
    paw,
    radialGrad(324, 698, 4, 52, [
      [0, "#FFFDF6"],
      [0.56, "#F4E3C8"],
      [1, "#CFAF87"],
    ])
  );
  // Subtle upper steadying thumb-pad + 3 curved plush toes cradling the cup wall
  c.stroke(new PathBuilder().moveTo(328, 682).quadTo(346, 686, 354, 696), INK_CREAM, 1.8, { alpha: 0.72 });
  c.stroke(new PathBuilder().moveTo(336, 702).quadTo(356, 708, 362, 718), INK_WARM, 1.9, { alpha: 0.65 });
  c.stroke(new PathBuilder().moveTo(330, 724).quadTo(350, 732, 354, 742), INK_WARM, 1.9, { alpha: 0.62 });
  c.stroke(new PathBuilder().moveTo(318, 742).quadTo(334, 748, 338, 754), INK_CREAM, 1.7, { alpha: 0.65 });
  c.stroke(paw, INK, 3.3);
}

// ============================================================================
// Scene Layer 6: Flared Bell-Bottom Open-Rim Stainless Pitcher, Stream & 2-Layer Grip
// ============================================================================

function drawMilkPitcherAndRightPaw(c: Canvas2D, cup: CupGeometry): void {
  // Upright bell-bottom pitcher tilted counter-clockwise pouring gracefully left-down!
  const pAngle = -0.74; // ~-42°: open top rim angled right toward viewer & spout left-down!
  const spoutLocal: Pt = [-78, -50]; // sharp pinched V-spout on TOP-FRONT rim ONLY

  // Lock spout exact above cup.pourHit with graceful ~198px gravity stream!
  const targetSpoutX = cup.pourHit[0] + 18;
  const targetSpoutY = cup.pourHit[1] - 198;
  const sOff = xformPt(spoutLocal[0], spoutLocal[1], 0, 0, pAngle);
  const pcx = targetSpoutX - sOff[0];
  const pcy = targetSpoutY - sOff[1];

  const PT = (lx: number, ly: number): Pt => xformPt(lx, ly, pcx, pcy, pAngle);
  const pp = (pb: PathBuilder): PathBuilder => pb.transform(pcx, pcy, pAngle);

  // Grip anchor locked straight on the curved vertical stainless D-handle!
  const gripPt = PT(92, 4);

  // --- Layer A: Continuous Tapered White Microfoam Pouring Stream (tucked cleanly inside V-spout lip!) ---
  const spoutTip = PT(spoutLocal[0] + 4, spoutLocal[1] + 2);
  const hit = cup.pourHit;
  const sdx = hit[0] - spoutTip[0];
  const sdy = hit[1] - spoutTip[1];

  const streamPtsL: Pt[] = [];
  const streamPtsR: Pt[] = [];
  const steps = 30;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = spoutTip[0] + sdx * (1 - Math.pow(1 - t, 1.5));
    const cy = spoutTip[1] + sdy * (t * 0.62 + t * t * 0.38);
    const hw =
      i === 0
        ? 9.4
        : 7.2 * (1 - 0.34 * Math.sin(t * Math.PI * 0.85)) + (t > 0.89 ? (t - 0.89) * 30 : 0);
    streamPtsL.push([cx - hw, cy]);
    streamPtsR.push([cx + hw, cy]);
  }
  const stream = new PathBuilder();
  stream.moveTo(streamPtsL[0][0], streamPtsL[0][1]);
  for (let i = 1; i <= steps; i++) stream.lineTo(streamPtsL[i][0], streamPtsL[i][1]);
  for (let i = steps; i >= 0; i--) stream.lineTo(streamPtsR[i][0], streamPtsR[i][1]);
  stream.close();

  c.stroke(stream, "#FFFDF5", 4.0, { alpha: 0.30 });
  c.fill(
    stream,
    linearGrad(spoutTip[0] - 8, spoutTip[1], spoutTip[0] + 10, spoutTip[1], [
      [0, "#FFFDF8"],
      [0.6, "#FFF7EA"],
      [1, "#E5CEAE"],
    ])
  );
  c.stroke(stream, "#5C361D", 1.15, { alpha: 0.28 });
  const hiLine = new PathBuilder();
  for (let i = 0; i <= steps; i++) {
    const p = streamPtsL[i];
    const q = streamPtsR[i];
    const hx = lerp(p[0], q[0], 0.32);
    const hy = lerp(p[1], q[1], 0.32);
    if (i === 0) hiLine.moveTo(hx, hy);
    else hiLine.lineTo(hx, hy);
  }
  c.stroke(hiLine, "#FFFFFF", 2.8, { alpha: 0.88 });

  // Glossy creamy entry bead right at cup.pourHit
  c.fill(
    new PathBuilder().ellipse(hit[0], hit[1] + 1, 13.5, 9.0, 0.16),
    radialGrad(hit[0] - 2, hit[1] - 2, 1, 14, [
      [0, "#FFFFFF"],
      [0.65, "#FFF6E6"],
      [1, "#E6D0B2"],
    ])
  );

  // --- Layer B: Right Sleeve Extending Clearly BELOW/BEHIND Pitcher Base into Cuff! ---
  const rSleeve = new PathBuilder()
    .moveTo(618, 416)
    .bezierTo(704, 430, 774, 468, 814, 524)
    .lineTo(748, 558)
    .bezierTo(710, 540, 666, 522, 616, 496)
    .close();
  c.fill(
    rSleeve,
    linearGrad(624, 426, 804, 548, [
      [0, "#83A4C2"],
      [0.5, "#5B7B99"],
      [1, "#384F66"],
    ])
  );
  c.withClip(rSleeve, () => {
    c.stroke(new PathBuilder().moveTo(656, 456).quadTo(718, 486, 766, 532), "#354B61", 4.5, { alpha: 0.32 });
  });
  c.stroke(
    new PathBuilder().moveTo(618, 416).bezierTo(704, 430, 774, 468, 814, 524),
    INK,
    3.2
  );
  c.stroke(
    new PathBuilder().moveTo(748, 558).bezierTo(710, 540, 666, 522, 616, 496),
    INK,
    3.0
  );

  // --- Layer C: Rear Cream Palm / Thumb-Pad BEHIND Welded Handle ---
  const rearPalm = new PathBuilder().ellipse(gripPt[0] + 10, gripPt[1] + 4, 24, 26, -0.25);
  c.fill(
    rearPalm,
    radialGrad(gripPt[0] + 6, gripPt[1] - 2, 2, 28, [
      [0, "#F2DFC0"],
      [1, "#B8946B"],
    ])
  );
  c.stroke(rearPalm, INK, 2.6);

  // --- Layer D: Classic Welded Vertical Stainless Ribbon D-Handle on Back of Pitcher ---
  const handle = pp(
    new PathBuilder()
      .moveTo(46, -34)
      .bezierTo(106, -36, 114, 18, 96, 52)
      .bezierTo(82, 74, 58, 70, 52, 66)
      .lineTo(54, 48)
      .bezierTo(72, 52, 82, 42, 84, 14)
      .bezierTo(86, -12, 78, -20, 46, -16)
      .close()
  );
  c.fill(
    handle,
    linearGrad(...PT(48, -32), ...PT(104, 62), [
      [0, "#EEF3F7"],
      [0.34, "#A7B1BC"],
      [0.7, "#565F68"],
      [1, "#D6DBE0"],
    ])
  );
  c.stroke(handle, INK, 3.0);

  // --- Layer E: Authentic Flared Bell-Bottom Stainless Milk Pitcher Body ---
  const pitcherBody = pp(
    new PathBuilder()
      .moveTo(-48, -48) // left top rim corner
      .bezierTo(-52, -10, -64, 34, -64, 72) // bell flare down left
      .bezierTo(-64, 88, -32, 92, 0, 92) // rounded flat bottom base
      .bezierTo(32, 92, 64, 88, 64, 72)
      .bezierTo(64, 34, 52, -10, 48, -48) // bell taper up right
      .close()
  );
  c.fill(
    pitcherBody,
    linearGrad(...PT(-62, 18), ...PT(62, 18), [
      [0, "#9CA8B4"],
      [0.18, "#EEF4F8"],
      [0.30, "#FFFFFF"],
      [0.46, "#94A0AB"],
      [0.64, "#3E4248"],
      [0.80, "#CCA978"], // warm café brass/walnut bounce band!
      [0.94, "#63574F"],
      [1, "#3A3330"],
    ])
  );

  c.withClip(pitcherBody, () => {
    // Crisp cool white vertical brushed-steel specular ribbon
    c.fill(
      pp(new PathBuilder().moveTo(-36, -48).lineTo(-14, -48).lineTo(-18, 92).lineTo(-42, 92).close()),
      solid("#FFFFFF", 0.56)
    );
    // Warm golden ambient reflection strip on right curve
    c.fill(
      pp(new PathBuilder().moveTo(22, -48).lineTo(44, -48).lineTo(50, 92).lineTo(26, 92).close()),
      linearGrad(...PT(22, -40), ...PT(48, 86), [
        [0, "#F6CF8E", 0.50],
        [0.5, "#C79658", 0.36],
        [1, "#8C633A", 0.22],
      ])
    );
    // Subtle collar groove near upper neck
    c.stroke(pp(new PathBuilder().moveTo(-50, -34).quadTo(0, -18, 50, -34)), "#2E3238", 2.0, { alpha: 0.34 });
    c.stroke(pp(new PathBuilder().moveTo(-50, -30).quadTo(0, -14, 50, -30)), "#FFFFFF", 1.8, { alpha: 0.56 });
  });
  c.stroke(pitcherBody, INK, 3.3);

  // --- Layer F: Visible Tilted Open Top Rim + Sharp Pinched V-Spout + Steamed Milk Meniscus ---
  const rimOuter = pp(
    new PathBuilder()
      .moveTo(-46, -54)
      .lineTo(-80, -52) // sharp pinched V-spout tip on top-front rim ONLY!
      .lineTo(-44, -40)
      .bezierTo(-16, -24, 34, -26, 48, -48)
      .bezierTo(54, -64, 18, -72, -16, -68)
      .quadTo(-34, -66, -46, -54)
      .close()
  );
  c.fill(
    rimOuter,
    linearGrad(...PT(-76, -50), ...PT(48, -50), [
      [0, "#EEF3F7"],
      [0.35, "#B0BAC4"],
      [1, "#5C636B"],
    ])
  );
  c.stroke(rimOuter, INK, 3.0);

  // Dark metallic interior wall inside the open rim ellipse
  const rimInner = pp(new PathBuilder().ellipse(0, -48, 42, 17));
  c.fill(
    rimInner,
    linearGrad(...PT(0, -64), ...PT(0, -32), [
      [0, "#2A2E34"],
      [0.55, "#4E545C"],
      [1, "#8A929A"],
    ])
  );
  c.withClip(rimInner, () => {
    // Glossy white steamed milk meniscus pooling toward the left V-spout!
    c.fill(
      pp(new PathBuilder().ellipse(-20, -44, 38, 16)),
      radialGrad(...PT(-24, -46), 4, 40, [
        [0, "#FFFFFF"],
        [0.72, "#FAF0DF"],
        [1, "#E2CBB0"],
      ])
    );
  });
  c.stroke(rimInner, INK, 1.8, { alpha: 0.72 });

  // Creamy white microfoam tongue rounding smoothly right over the stainless V-spout notch!
  const spoutMilk = pp(
    new PathBuilder()
      .moveTo(-78, -51)
      .bezierTo(-62, -55, -42, -54, -28, -49)
      .quadTo(-26, -40, -36, -38)
      .bezierTo(-52, -39, -68, -41, -78, -44)
      .close()
  );
  c.fill(spoutMilk, solid("#FFFDF8"));
  c.stroke(pp(new PathBuilder().moveTo(-78, -52).lineTo(-46, -55)), "#FFFFFF", 2.4, { alpha: 0.85 });

  // --- Layer G: Seamless Sleek Red-Sesame Forearm & 3D Rolled Cuff Locked onto Right Sleeve! ---
  // Dark interior ellipse of the right rolled cuff opening
  c.fill(new PathBuilder().ellipse(782, 518, 34, 11.5, -0.18), solid("#2B3D4E"));

  const rForearm = new PathBuilder()
    .moveTo(806, 504)
    .bezierTo(808, 460, 788, 428, gripPt[0] + 18, gripPt[1] - 12)
    .lineTo(gripPt[0] + 2, gripPt[1] + 22)
    .bezierTo(752, 446, 760, 478, 754, 514)
    .close();
  c.fill(
    rForearm,
    linearGrad(802, 498, gripPt[0] + 6, gripPt[1] + 8, [
      [0, "#C45E27"],
      [0.44, "#E0823E"],
      [0.80, "#ECC89C"],
      [1, "#FCF0DA"],
    ])
  );
  c.stroke(rForearm, INK, 3.2);

  // Crisp 3D Elliptical Rolled Slate-Chambray Cuff cleanly joining visible sleeve -> tapered forearm!
  const rCuff = new PathBuilder()
    .moveTo(744, 520)
    .quadTo(780, 500, 816, 506)
    .lineTo(820, 532)
    .quadTo(784, 526, 748, 546)
    .close();
  c.fill(
    rCuff,
    linearGrad(746, 508, 818, 534, [
      [0, "#99B8D2"],
      [0.55, "#61819F"],
      [1, "#3A536C"],
    ])
  );
  c.stroke(rCuff, INK, 2.9);

  // --- Layer H: 3-4 Plush Curved Cream Toes Wrapping Tightly OVER Front Handle Ribbon! ---
  const frontFingers = new PathBuilder()
    .moveTo(gripPt[0] - 20, gripPt[1] - 18)
    .bezierTo(gripPt[0] - 6, gripPt[1] - 28, gripPt[0] + 16, gripPt[1] - 24, gripPt[0] + 22, gripPt[1] - 8)
    .bezierTo(gripPt[0] + 28, gripPt[1] + 6, gripPt[0] + 24, gripPt[1] + 24, gripPt[0] + 10, gripPt[1] + 28)
    .bezierTo(gripPt[0] - 6, gripPt[1] + 32, gripPt[0] - 22, gripPt[1] + 22, gripPt[0] - 22, gripPt[1] + 4)
    .close();
  c.fill(
    frontFingers,
    radialGrad(gripPt[0] - 6, gripPt[1] - 8, 3, 38, [
      [0, "#FFFDF6"],
      [0.58, "#F2DFC0"],
      [1, "#CEAD84"],
    ])
  );
  c.stroke(new PathBuilder().moveTo(gripPt[0] - 18, gripPt[1] - 6).quadTo(gripPt[0] + 2, gripPt[1] - 10, gripPt[0] + 18, gripPt[1] - 6), INK_WARM, 2.0, { alpha: 0.72 });
  c.stroke(new PathBuilder().moveTo(gripPt[0] - 19, gripPt[1] + 7).quadTo(gripPt[0] + 2, gripPt[1] + 3, gripPt[0] + 20, gripPt[1] + 7), INK_WARM, 2.0, { alpha: 0.72 });
  c.stroke(new PathBuilder().moveTo(gripPt[0] - 16, gripPt[1] + 19).quadTo(gripPt[0] + 2, gripPt[1] + 16, gripPt[0] + 16, gripPt[1] + 19), INK_CREAM, 1.8, { alpha: 0.78 });
  c.stroke(frontFingers, INK, 3.2);
}

// ============================================================================
// Scene Layer 7: Delicate Steam Ribbons, Morning Sunbeams & Warm Vignette
// ============================================================================

function drawAtmosphere(c: Canvas2D): void {
  // Luminous golden-hour rim-light steam ribbons flanking the cup (never crossing Shiba's face!)
  const wisps: readonly [Pt, Pt, Pt, Pt, number, number][] = [
    [[346, 616], [308, 536], [344, 464], [296, 388], 13, 0.22],
    [[382, 600], [346, 530], [386, 472], [352, 412], 8, 0.16],
    [[648, 636], [682, 554], [648, 482], [692, 410], 11, 0.19],
  ];
  for (const [p0, c1, c2, p1, w, al] of wisps) {
    const steam = new PathBuilder()
      .moveTo(p0[0], p0[1])
      .bezierTo(c1[0], c1[1], c2[0], c2[1], p1[0], p1[1], 32);
    c.stroke(steam, "#FFE9AC", w, {
      alpha: al,
      mode: "screen",
      widthFn: (t) => Math.sin(t * Math.PI) * (0.65 + 0.45 * t),
    });
    c.stroke(steam, "#FFFFFF", w * 0.4, {
      alpha: al * 0.78,
      mode: "screen",
      widthFn: (t) => Math.sin(t * Math.PI),
    });
  }

  // Diagonal golden morning sunbeams from upper-left window across Shiba & crema bowl
  const beams: readonly [number, number, number, number, number][] = [
    [10, 155, 440, 790, 0.11],
    [125, 265, 610, 845, 0.08],
    [-20, 75, 295, 630, 0.07],
  ];
  for (const [x0, x1, bx0, bx1, al] of beams) {
    const beam = new PathBuilder()
      .moveTo(x0, 0)
      .lineTo(x1, 0)
      .lineTo(bx1, 960)
      .lineTo(bx0, 960)
      .close();
    c.fill(
      beam,
      linearGrad(x0, 0, bx0 + 80, 860, [
        [0, "#FFF4CC", al * 1.45],
        [0.55, "#FFE9AC", al],
        [1, "#FFD982", 0],
      ]),
      { mode: "screen" }
    );
  }

  // 12 soft golden floating dust motes catching diagonal window sunbeams
  const motes: readonly [number, number, number, number][] = [
    [98, 128, 3.2, 0.55], [164, 212, 2.4, 0.48], [218, 168, 2.8, 0.44],
    [264, 286, 2.6, 0.50], [192, 342, 3.0, 0.42], [296, 372, 2.2, 0.46],
    [322, 476, 2.5, 0.38], [244, 524, 2.8, 0.36], [362, 134, 2.2, 0.42],
    [682, 198, 2.6, 0.38], [748, 264, 2.0, 0.42], [662, 318, 2.4, 0.36],
  ];
  for (const [mx, my, mr, mal] of motes) {
    c.fillGlow(mx, my, mr * 2.8, "#FFF2C2", mal * 0.72, "screen");
    c.fill(new PathBuilder().circle(mx, my, mr * 0.65), solid("#FFFDF2", mal * 0.9), { mode: "screen" });
  }

  // Soft warm dark-roast outer corner vignette framing the golden focal triangle
  c.fillRect(
    0,
    0,
    1024,
    1024,
    radialGrad(486, 478, 360, 770, [
      [0, "#1E0F07", 0],
      [0.72, "#1E0F07", 0.08],
      [1, "#180B05", 0.34],
    ]),
    { mode: "multiply" }
  );
}

// ============================================================================
// Downsample (2x2 box filter in linear-light sRGB) & Adaptive Optimal PNG Encode
// ============================================================================

const SRGB_TO_LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) {
  const s = i / 255;
  SRGB_TO_LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
const LIN_LUT_SIZE = 4096;
const LIN_TO_SRGB = new Uint8Array(LIN_LUT_SIZE + 1);
for (let i = 0; i <= LIN_LUT_SIZE; i++) {
  const l = i / LIN_LUT_SIZE;
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
  LIN_TO_SRGB[i] = clampByte(s * 255);
}

function downsample2x(src: Uint8Array): Uint8Array {
  const dst = new Uint8Array(OUT_W * OUT_H * 3);
  const srcStride = W * 3;
  for (let y = 0; y < OUT_H; y++) {
    const r0 = (y * 2) * srcStride;
    const r1 = r0 + srcStride;
    const dRow = y * OUT_W * 3;
    for (let x = 0; x < OUT_W; x++) {
      const i00 = r0 + x * 6;
      const i10 = i00 + 3;
      const i01 = r1 + x * 6;
      const i11 = i01 + 3;
      const doff = dRow + x * 3;
      for (let ch = 0; ch < 3; ch++) {
        const avg =
          (SRGB_TO_LIN[src[i00 + ch]] +
            SRGB_TO_LIN[src[i10 + ch]] +
            SRGB_TO_LIN[src[i01 + ch]] +
            SRGB_TO_LIN[src[i11 + ch]]) *
          0.25;
        const li = Math.min(LIN_LUT_SIZE, Math.max(0, (avg * LIN_LUT_SIZE + 0.5) | 0));
        dst[doff + ch] = LIN_TO_SRGB[li];
      }
    }
  }
  return dst;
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

function makeChunk(type: string, data: Uint8Array): Buffer {
  const len = data.length;
  const out = Buffer.allocUnsafe(len + 12);
  out.writeUInt32BE(len, 0);
  out.write(type, 4, 4, "ascii");
  out.set(data, 8);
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

function filterScanlinesAdaptive(rgb: Uint8Array, w: number, h: number): Buffer {
  const rowBytes = w * 3;
  const filtered = Buffer.allocUnsafe((rowBytes + 1) * h);
  const cands = [
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
  ];

  for (let y = 0; y < h; y++) {
    const rowOff = y * rowBytes;
    const prevOff = (y - 1) * rowBytes;
    let s0 = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0;

    for (let x = 0; x < rowBytes; x++) {
      const cur = rgb[rowOff + x];
      const left = x >= 3 ? rgb[rowOff + x - 3] : 0;
      const up = y > 0 ? rgb[prevOff + x] : 0;
      const upLeft = y > 0 && x >= 3 ? rgb[prevOff + x - 3] : 0;

      const v0 = cur;
      const v1 = (cur - left) & 0xff;
      const v2 = (cur - up) & 0xff;
      const v3 = (cur - ((left + up) >> 1)) & 0xff;
      const v4 = (cur - paethPredictor(left, up, upLeft)) & 0xff;

      cands[0][x] = v0;
      cands[1][x] = v1;
      cands[2][x] = v2;
      cands[3][x] = v3;
      cands[4][x] = v4;

      s0 += v0 > 127 ? 256 - v0 : v0;
      s1 += v1 > 127 ? 256 - v1 : v1;
      s2 += v2 > 127 ? 256 - v2 : v2;
      s3 += v3 > 127 ? 256 - v3 : v3;
      s4 += v4 > 127 ? 256 - v4 : v4;
    }

    let bestType = 0;
    let bestScore = s0;
    if (s1 < bestScore) { bestScore = s1; bestType = 1; }
    if (s2 < bestScore) { bestScore = s2; bestType = 2; }
    if (s3 < bestScore) { bestScore = s3; bestType = 3; }
    if (s4 < bestScore) { bestScore = s4; bestType = 4; }

    const outOff = y * (rowBytes + 1);
    filtered[outOff] = bestType;
    filtered.set(cands[bestType], outOff + 1);
  }
  return filtered;
}

function filterScanlinesFixed(rgb: Uint8Array, w: number, h: number, mode: number): Buffer {
  const rowBytes = w * 3;
  const filtered = Buffer.allocUnsafe((rowBytes + 1) * h);
  for (let y = 0; y < h; y++) {
    const rowOff = y * rowBytes;
    const prevOff = (y - 1) * rowBytes;
    const outOff = y * (rowBytes + 1);
    filtered[outOff] = mode;
    for (let x = 0; x < rowBytes; x++) {
      const cur = rgb[rowOff + x];
      const left = x >= 3 ? rgb[rowOff + x - 3] : 0;
      const up = y > 0 ? rgb[prevOff + x] : 0;
      const upLeft = y > 0 && x >= 3 ? rgb[prevOff + x - 3] : 0;
      let v = cur;
      if (mode === 1) v = (cur - left) & 0xff;
      else if (mode === 2) v = (cur - up) & 0xff;
      else if (mode === 3) v = (cur - ((left + up) >> 1)) & 0xff;
      else if (mode === 4) v = (cur - paethPredictor(left, up, upLeft)) & 0xff;
      filtered[outOff + 1 + x] = v;
    }
  }
  return filtered;
}

function bestDeflateForRgb(rgb: Uint8Array, w: number, h: number): Buffer {
  // Fast high-ratio filter+strategy search (keeps single-core render < 4.5s!)
  const filteredSets: Buffer[] = [
    filterScanlinesAdaptive(rgb, w, h),
    filterScanlinesFixed(rgb, w, h, 4), // Paeth
  ];
  const strategies = [
    zlib.constants.Z_DEFAULT_STRATEGY,
    zlib.constants.Z_FILTERED,
  ];
  let bestIdat: Buffer | null = null;
  for (const raw of filteredSets) {
    for (const strategy of strategies) {
      const comp = zlib.deflateSync(raw, { level: 9, strategy });
      if (!bestIdat || comp.length < bestIdat.length) {
        bestIdat = comp;
      }
    }
  }
  return bestIdat!;
}

function encodePngRgb(rgb: Uint8Array, w: number, h: number): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth 8
  ihdr[9] = 2; // color type 2 (RGB)
  ihdr[10] = 0; // compression deflate
  ihdr[11] = 0; // filter adaptive
  ihdr[12] = 0; // non-interlaced

  // Clean 6-bit smooth snap preserving sparkling pure #FFFFFF eye/milk/steel speculars (~274 KB <= 350 KB!)
  // (7-bit & 0xFE measured ~381 KB > 350 KB target; 6-bit w/ 255 preserved gives optimal tie-break size!)
  const snapped = new Uint8Array(rgb.length);
  for (let i = 0; i < rgb.length; i++) {
    const v = rgb[i];
    snapped[i] = v >= 253 ? 255 : (v + 2) & 0xfc;
  }
  const bestIdat = bestDeflateForRgb(snapped, w, h);

  return Buffer.concat([
    sig,
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", bestIdat),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ============================================================================
// Main Render Pipeline
// ============================================================================

function main(): void {
  const rng = makeRng(0x51b42026);
  const canvas = new Canvas2D();

  drawBackground(canvas, rng);
  drawShibaTorsoAndOutfit(canvas);
  drawShibaHead(canvas);
  drawCountertop(canvas, rng);
  const cup = drawSaucerCupAndLatteArt(canvas, rng);
  drawLeftArmAndPaw(canvas);
  drawMilkPitcherAndRightPaw(canvas, cup);
  drawAtmosphere(canvas);

  const down = downsample2x(canvas.buf);
  const png = encodePngRgb(down, OUT_W, OUT_H);

  // Strict output invariants
  if (png.length > 1048576) {
    throw new Error(`PNG exceeded 1 MiB limit: ${png.length} bytes`);
  }
  const outW = png.readUInt32BE(16);
  const outH = png.readUInt32BE(20);
  if (outW !== OUT_W || outH !== OUT_H) {
    throw new Error(`Unexpected PNG dimensions: ${outW}x${outH}`);
  }

  const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

main();
