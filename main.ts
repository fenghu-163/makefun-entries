import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

// ============================================================================
// Caught Red-Pawed: The Guilty Dog Christmas Picture Contest
// Pure procedural 2x2 supersampled editorial vector illustration (2048 -> 1024)
// Zero external dependencies, 100% deterministic, Node 22 native TypeScript.
// ============================================================================

type Point = [number, number];
type RGB = [number, number, number];

interface Stop {
  t: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

interface PaintSolid {
  kind: "solid";
  r: number;
  g: number;
  b: number;
  a: number;
}

interface PaintLinear {
  kind: "linear";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  stops: Stop[];
}

interface PaintRadial {
  kind: "radial";
  cx: number;
  cy: number;
  r0: number;
  r1: number;
  stops: Stop[];
}

type Paint = PaintSolid | PaintLinear | PaintRadial;

interface Edge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dir: number;
  invSlope: number;
}

const FINAL_W = 1024;
const FINAL_H = 1024;
const SS = 2;
const W = FINAL_W * SS;
const H = FINAL_H * SS;
const MAX_PNG_BYTES = 1048576;

const INK: RGB = [38, 23, 16]; // Warm espresso-umber #261710
const INK_CRAN: RGB = [96, 11, 24];

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hexRGB(hex: string): RGB {
  const s = hex.startsWith("#") ? hex.slice(1) : hex;
  return [
    parseInt(s.slice(0, 2), 16),
    parseInt(s.slice(2, 4), 16),
    parseInt(s.slice(4, 6), 16),
  ];
}

function solid(hex: string, a = 1): PaintSolid {
  const [r, g, b] = hexRGB(hex);
  return { kind: "solid", r, g, b, a };
}

function stop(t: number, hex: string, a = 1): Stop {
  const [r, g, b] = hexRGB(hex);
  return { t, r, g, b, a };
}

function linear(x0: number, y0: number, x1: number, y1: number, stops: Stop[]): PaintLinear {
  return { kind: "linear", x0: x0 * SS, y0: y0 * SS, x1: x1 * SS, y1: y1 * SS, stops };
}

function radial(cx: number, cy: number, r0: number, r1: number, stops: Stop[]): PaintRadial {
  return { kind: "radial", cx: cx * SS, cy: cy * SS, r0: r0 * SS, r1: r1 * SS, stops };
}

function evalStops(stops: Stop[], tRaw: number, out: number[]): void {
  const n = stops.length;
  if (n === 0) {
    out[0] = 0; out[1] = 0; out[2] = 0; out[3] = 0;
    return;
  }
  const t = tRaw <= 0 ? 0 : tRaw >= 1 ? 1 : tRaw;
  if (t <= stops[0].t) {
    out[0] = stops[0].r; out[1] = stops[0].g; out[2] = stops[0].b; out[3] = stops[0].a;
    return;
  }
  for (let i = 1; i < n; i++) {
    const s1 = stops[i];
    if (t <= s1.t) {
      const s0 = stops[i - 1];
      const span = s1.t - s0.t;
      const k = span > 1e-6 ? (t - s0.t) / span : 1;
      out[0] = s0.r + (s1.r - s0.r) * k;
      out[1] = s0.g + (s1.g - s0.g) * k;
      out[2] = s0.b + (s1.b - s0.b) * k;
      out[3] = s0.a + (s1.a - s0.a) * k;
      return;
    }
  }
  const last = stops[n - 1];
  out[0] = last.r; out[1] = last.g; out[2] = last.b; out[3] = last.a;
}

// ============================================================================
// Geometry Path Builder (1024x1024 reference coordinates)
// ============================================================================

class Path2D {
  subpaths: Point[][] = [];
  private cur: Point[] | null = null;
  private lx = 0;
  private ly = 0;

  moveTo(x: number, y: number): this {
    const p: Point[] = [[x * SS, y * SS]];
    this.subpaths.push(p);
    this.cur = p;
    this.lx = x;
    this.ly = y;
    return this;
  }

  lineTo(x: number, y: number): this {
    if (!this.cur) return this.moveTo(x, y);
    this.cur.push([x * SS, y * SS]);
    this.lx = x;
    this.ly = y;
    return this;
  }

  quadTo(cx: number, cy: number, x: number, y: number, steps = 14): this {
    if (!this.cur) this.moveTo(cx, cy);
    const x0 = this.lx;
    const y0 = this.ly;
    const cur = this.cur!;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      cur.push([
        (mt * mt * x0 + 2 * mt * t * cx + t * t * x) * SS,
        (mt * mt * y0 + 2 * mt * t * cy + t * t * y) * SS,
      ]);
    }
    this.lx = x;
    this.ly = y;
    return this;
  }

  cubicTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number, steps = 18): this {
    if (!this.cur) this.moveTo(c1x, c1y);
    const x0 = this.lx;
    const y0 = this.ly;
    const cur = this.cur!;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      cur.push([
        (mt2 * mt * x0 + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * x) * SS,
        (mt2 * mt * y0 + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * y) * SS,
      ]);
    }
    this.lx = x;
    this.ly = y;
    return this;
  }

  close(): this {
    if (this.cur && this.cur.length > 1) {
      const first = this.cur[0];
      const last = this.cur[this.cur.length - 1];
      if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 0.25) {
        this.cur.push([first[0], first[1]]);
      }
    }
    this.cur = null;
    return this;
  }

  poly(pts: Point[], closed = true): this {
    if (pts.length === 0) return this;
    this.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) this.lineTo(pts[i][0], pts[i][1]);
    if (closed) this.close();
    return this;
  }

  rect(x: number, y: number, w: number, h: number): this {
    return this.moveTo(x, y).lineTo(x + w, y).lineTo(x + w, y + h).lineTo(x, y + h).close();
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, steps = 40): this {
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const ex = Math.cos(a) * rx;
      const ey = Math.sin(a) * ry;
      const px = cx + ex * cr - ey * sr;
      const py = cy + ex * sr + ey * cr;
      if (i === 0) this.moveTo(px, py);
      else this.lineTo(px, py);
    }
    return this.close();
  }

  circle(cx: number, cy: number, r: number, steps = 32): this {
    return this.ellipse(cx, cy, r, r, 0, steps);
  }

  transform(fn: (x: number, y: number) => Point): this {
    for (const sp of this.subpaths) {
      for (let i = 0; i < sp.length; i++) {
        const [tx, ty] = fn(sp[i][0] / SS, sp[i][1] / SS);
        sp[i] = [tx * SS, ty * SS];
      }
    }
    return this;
  }

  rotateAround(cx: number, cy: number, ang: number): this {
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    return this.transform((x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      return [cx + dx * ca - dy * sa, cy + dx * sa + dy * ca];
    });
  }
}

// ============================================================================
// Clipped 2x2 Supersampled Raster Canvas (2048x2048x3 RGB)
// ============================================================================

class Canvas {
  readonly data: Uint8Array;
  private readonly xCross: Float64Array;
  private readonly dCross: Int32Array;
  private readonly tmpRGBA: number[];

  constructor() {
    this.data = new Uint8Array(W * H * 3);
    this.xCross = new Float64Array(4096);
    this.dCross = new Int32Array(4096);
    this.tmpRGBA = [0, 0, 0, 0];
  }

  fill(p: Path2D, paint: Paint, evenOdd = false): void {
    const edges: Edge[] = [];
    let minY = H;
    let maxY = 0;
    let minX = W;
    let maxX = 0;
    for (const sp of p.subpaths) {
      const n = sp.length;
      if (n < 3) continue;
      for (let i = 0; i < n; i++) {
        const a = sp[i];
        const b = sp[(i + 1) % n];
        let x0 = a[0];
        let y0 = a[1];
        let x1 = b[0];
        let y1 = b[1];
        if (x0 < minX) minX = x0;
        if (x1 < minX) minX = x1;
        if (x0 > maxX) maxX = x0;
        if (x1 > maxX) maxX = x1;
        if (y0 < minY) minY = y0;
        if (y1 < minY) minY = y1;
        if (y0 > maxY) maxY = y0;
        if (y1 > maxY) maxY = y1;
        if (Math.abs(y1 - y0) < 1e-6) continue;
        let dir = 1;
        if (y0 > y1) {
          const tx = x0; const ty = y0;
          x0 = x1; y0 = y1; x1 = tx; y1 = ty;
          dir = -1;
        }
        edges.push({ x0, y0, x1, y1, dir, invSlope: (x1 - x0) / (y1 - y0) });
      }
    }
    if (edges.length === 0) return;
    const iy0 = Math.max(0, Math.floor(minY));
    const iy1 = Math.min(H - 1, Math.ceil(maxY));
    if (iy0 > iy1 || maxX < 0 || minX >= W) return;

    const d = this.data;
    const tmp = this.tmpRGBA;
    const xCross = this.xCross;
    const dCross = this.dCross;
    let lx0 = 0; let ly0 = 0; let lgx = 0; let lgy = 0;
    let rcx = 0; let rcy = 0; let rr0 = 0; let rInvSpan = 0;
    let sr = 0; let sg = 0; let sb = 0; let sa = 1; let sinv = 0;

    if (paint.kind === "solid") {
      sr = paint.r; sg = paint.g; sb = paint.b; sa = paint.a; sinv = 1 - sa;
    } else if (paint.kind === "linear") {
      const dx = paint.x1 - paint.x0;
      const dy = paint.y1 - paint.y0;
      const invLen2 = 1 / Math.max(1e-6, dx * dx + dy * dy);
      lx0 = paint.x0; ly0 = paint.y0; lgx = dx * invLen2; lgy = dy * invLen2;
    } else {
      rcx = paint.cx; rcy = paint.cy; rr0 = paint.r0;
      rInvSpan = 1 / Math.max(1e-6, paint.r1 - paint.r0);
    }

    for (let y = iy0; y <= iy1; y++) {
      const sy = y + 0.5;
      let count = 0;
      for (let i = 0; i < edges.length; i++) {
        const e = edges[i];
        if (sy >= e.y0 && sy < e.y1) {
          xCross[count] = e.x0 + (sy - e.y0) * e.invSlope;
          dCross[count] = e.dir;
          count++;
        }
      }
      if (count < 2) continue;
      for (let i = 1; i < count; i++) {
        const kx = xCross[i];
        const kd = dCross[i];
        let j = i - 1;
        while (j >= 0 && xCross[j] > kx) {
          xCross[j + 1] = xCross[j];
          dCross[j + 1] = dCross[j];
          j--;
        }
        xCross[j + 1] = kx;
        dCross[j + 1] = kd;
      }
      const rowOff = y * W * 3;
      if (evenOdd) {
        for (let i = 0; i + 1 < count; i += 2) {
          const xs = Math.max(0, Math.ceil(xCross[i] - 0.5));
          const xe = Math.min(W - 1, Math.floor(xCross[i + 1] - 0.5));
          if (xs <= xe) this.shadeSpan(rowOff, sy, xs, xe, paint, sr, sg, sb, sa, sinv, lx0, ly0, lgx, lgy, rcx, rcy, rr0, rInvSpan, d, tmp);
        }
      } else {
        let winding = 0;
        let spanStart = 0;
        for (let i = 0; i < count; i++) {
          const prev = winding;
          winding += dCross[i];
          if (prev === 0 && winding !== 0) spanStart = xCross[i];
          else if (prev !== 0 && winding === 0) {
            const xs = Math.max(0, Math.ceil(spanStart - 0.5));
            const xe = Math.min(W - 1, Math.floor(xCross[i] - 0.5));
            if (xs <= xe) this.shadeSpan(rowOff, sy, xs, xe, paint, sr, sg, sb, sa, sinv, lx0, ly0, lgx, lgy, rcx, rcy, rr0, rInvSpan, d, tmp);
          }
        }
      }
    }
  }

  private shadeSpan(
    rowOff: number, sy: number, xs: number, xe: number, paint: Paint,
    sr: number, sg: number, sb: number, sa: number, sinv: number,
    lx0: number, ly0: number, lgx: number, lgy: number,
    rcx: number, rcy: number, rr0: number, rInvSpan: number,
    d: Uint8Array, tmp: number[],
  ): void {
    let idx = rowOff + xs * 3;
    if (paint.kind === "solid") {
      if (sa >= 0.999) {
        const rr = sr | 0; const gg = sg | 0; const bb = sb | 0;
        for (let x = xs; x <= xe; x++) {
          d[idx] = rr; d[idx + 1] = gg; d[idx + 2] = bb;
          idx += 3;
        }
      } else if (sa > 0.001) {
        const pr = sr * sa; const pg = sg * sa; const pb = sb * sa;
        for (let x = xs; x <= xe; x++) {
          d[idx] = (d[idx] * sinv + pr + 0.5) | 0;
          d[idx + 1] = (d[idx + 1] * sinv + pg + 0.5) | 0;
          d[idx + 2] = (d[idx + 2] * sinv + pb + 0.5) | 0;
          idx += 3;
        }
      }
      return;
    }
    if (paint.kind === "linear") {
      const baseT = (sy - ly0) * lgy - lx0 * lgx + 0.5 * lgx;
      const stops = paint.stops;
      for (let x = xs; x <= xe; x++) {
        evalStops(stops, baseT + x * lgx, tmp);
        const a = tmp[3];
        if (a >= 0.999) {
          d[idx] = tmp[0] | 0; d[idx + 1] = tmp[1] | 0; d[idx + 2] = tmp[2] | 0;
        } else if (a > 0.001) {
          const inv = 1 - a;
          d[idx] = (d[idx] * inv + tmp[0] * a + 0.5) | 0;
          d[idx + 1] = (d[idx + 1] * inv + tmp[1] * a + 0.5) | 0;
          d[idx + 2] = (d[idx + 2] * inv + tmp[2] * a + 0.5) | 0;
        }
        idx += 3;
      }
      return;
    }
    const dy = sy - rcy;
    const dy2 = dy * dy;
    const stops = paint.stops;
    for (let x = xs; x <= xe; x++) {
      const dx = x + 0.5 - rcx;
      evalStops(stops, (Math.sqrt(dx * dx + dy2) - rr0) * rInvSpan, tmp);
      const a = tmp[3];
      if (a >= 0.999) {
        d[idx] = tmp[0] | 0; d[idx + 1] = tmp[1] | 0; d[idx + 2] = tmp[2] | 0;
      } else if (a > 0.001) {
        const inv = 1 - a;
        d[idx] = (d[idx] * inv + tmp[0] * a + 0.5) | 0;
        d[idx + 1] = (d[idx + 1] * inv + tmp[1] * a + 0.5) | 0;
        d[idx + 2] = (d[idx + 2] * inv + tmp[2] * a + 0.5) | 0;
      }
      idx += 3;
    }
  }

  stroke(p: Path2D, widthRef: number, color: RGB, alpha = 1): void {
    const r = widthRef * SS * 0.5;
    if (r <= 0.05) return;
    const r2 = r * r;
    const cr = color[0]; const cg = color[1]; const cb = color[2];
    const d = this.data;

    if (alpha >= 0.999) {
      for (const sp of p.subpaths) {
        for (let i = 0; i + 1 < sp.length; i++) {
          const x0 = sp[i][0]; const y0 = sp[i][1];
          const x1 = sp[i + 1][0]; const y1 = sp[i + 1][1];
          const ix0 = Math.max(0, Math.floor(Math.min(x0, x1) - r - 1));
          const ix1 = Math.min(W - 1, Math.ceil(Math.max(x0, x1) + r + 1));
          const iy0 = Math.max(0, Math.floor(Math.min(y0, y1) - r - 1));
          const iy1 = Math.min(H - 1, Math.ceil(Math.max(y0, y1) + r + 1));
          const dx = x1 - x0; const dy = y1 - y0;
          const len2 = dx * dx + dy * dy;
          const invLen2 = len2 > 1e-6 ? 1 / len2 : 0;
          for (let y = iy0; y <= iy1; y++) {
            const py0 = y + 0.5 - y0;
            let idx = (y * W + ix0) * 3;
            for (let x = ix0; x <= ix1; x++) {
              const px0 = x + 0.5 - x0;
              let t = invLen2 > 0 ? (px0 * dx + py0 * dy) * invLen2 : 0;
              if (t < 0) t = 0; else if (t > 1) t = 1;
              const ex = px0 - dx * t; const ey = py0 - dy * t;
              if (ex * ex + ey * ey <= r2) {
                d[idx] = cr; d[idx + 1] = cg; d[idx + 2] = cb;
              }
              idx += 3;
            }
          }
        }
      }
      return;
    }

    let minX = W; let maxX = 0; let minY = H; let maxY = 0;
    for (const sp of p.subpaths) {
      for (const pt of sp) {
        if (pt[0] < minX) minX = pt[0];
        if (pt[0] > maxX) maxX = pt[0];
        if (pt[1] < minY) minY = pt[1];
        if (pt[1] > maxY) maxY = pt[1];
      }
    }
    const bx0 = Math.max(0, Math.floor(minX - r - 1));
    const bx1 = Math.min(W - 1, Math.ceil(maxX + r + 1));
    const by0 = Math.max(0, Math.floor(minY - r - 1));
    const by1 = Math.min(H - 1, Math.ceil(maxY + r + 1));
    if (bx0 > bx1 || by0 > by1) return;
    const bw = bx1 - bx0 + 1;
    const mask = new Uint8Array(bw * (by1 - by0 + 1));
    for (const sp of p.subpaths) {
      for (let i = 0; i + 1 < sp.length; i++) {
        const x0 = sp[i][0]; const y0 = sp[i][1];
        const x1 = sp[i + 1][0]; const y1 = sp[i + 1][1];
        const ix0 = Math.max(bx0, Math.floor(Math.min(x0, x1) - r - 1));
        const ix1 = Math.min(bx1, Math.ceil(Math.max(x0, x1) + r + 1));
        const iy0 = Math.max(by0, Math.floor(Math.min(y0, y1) - r - 1));
        const iy1 = Math.min(by1, Math.ceil(Math.max(y0, y1) + r + 1));
        const dx = x1 - x0; const dy = y1 - y0;
        const len2 = dx * dx + dy * dy;
        const invLen2 = len2 > 1e-6 ? 1 / len2 : 0;
        for (let y = iy0; y <= iy1; y++) {
          const py = y + 0.5 - y0;
          const mRow = (y - by0) * bw;
          for (let x = ix0; x <= ix1; x++) {
            const px = x + 0.5 - x0;
            let t = invLen2 > 0 ? (px * dx + py * dy) * invLen2 : 0;
            if (t < 0) t = 0; else if (t > 1) t = 1;
            const ex = px - dx * t; const ey = py - dy * t;
            if (ex * ex + ey * ey <= r2) mask[mRow + (x - bx0)] = 1;
          }
        }
      }
    }
    const inv = 1 - alpha;
    const pr = cr * alpha; const pg = cg * alpha; const pb = cb * alpha;
    for (let y = by0; y <= by1; y++) {
      const mRow = (y - by0) * bw;
      let idx = (y * W + bx0) * 3;
      for (let x = 0; x < bw; x++) {
        if (mask[mRow + x]) {
          d[idx] = (d[idx] * inv + pr + 0.5) | 0;
          d[idx + 1] = (d[idx + 1] * inv + pg + 0.5) | 0;
          d[idx + 2] = (d[idx + 2] * inv + pb + 0.5) | 0;
        }
        idx += 3;
      }
    }
  }

  fillAndStroke(p: Path2D, paint: Paint, strokeW: number, strokeColor: RGB = INK, strokeAlpha = 1): void {
    this.fill(p, paint);
    if (strokeW > 0) this.stroke(p, strokeW, strokeColor, strokeAlpha);
  }

  glow(cxRef: number, cyRef: number, radRef: number, color: RGB, maxAlpha: number): void {
    const cx = cxRef * SS; const cy = cyRef * SS; const r = radRef * SS;
    const r2 = r * r; const invR = 1 / Math.max(1e-6, r);
    const ix0 = Math.max(0, Math.floor(cx - r));
    const ix1 = Math.min(W - 1, Math.ceil(cx + r));
    const iy0 = Math.max(0, Math.floor(cy - r));
    const iy1 = Math.min(H - 1, Math.ceil(cy + r));
    const d = this.data;
    const cr = color[0]; const cg = color[1]; const cb = color[2];
    for (let y = iy0; y <= iy1; y++) {
      const dy = y + 0.5 - cy; const dy2 = dy * dy;
      let idx = (y * W + ix0) * 3;
      for (let x = ix0; x <= ix1; x++) {
        const dx = x + 0.5 - cx;
        const dist2 = dx * dx + dy2;
        if (dist2 < r2) {
          const k = 1 - Math.sqrt(dist2) * invR;
          const a = maxAlpha * k * k;
          const inv = 1 - a;
          d[idx] = (d[idx] * inv + cr * a + 0.5) | 0;
          d[idx + 1] = (d[idx + 1] * inv + cg * a + 0.5) | 0;
          d[idx + 2] = (d[idx + 2] * inv + cb * a + 0.5) | 0;
        }
        idx += 3;
      }
    }
  }

  addGlow(cxRef: number, cyRef: number, radRef: number, color: RGB, intensity: number): void {
    const cx = cxRef * SS; const cy = cyRef * SS; const r = radRef * SS;
    const r2 = r * r; const invR = 1 / Math.max(1e-6, r);
    const ix0 = Math.max(0, Math.floor(cx - r));
    const ix1 = Math.min(W - 1, Math.ceil(cx + r));
    const iy0 = Math.max(0, Math.floor(cy - r));
    const iy1 = Math.min(H - 1, Math.ceil(cy + r));
    const d = this.data;
    const cr = color[0] * intensity; const cg = color[1] * intensity; const cb = color[2] * intensity;
    for (let y = iy0; y <= iy1; y++) {
      const dy = y + 0.5 - cy; const dy2 = dy * dy;
      let idx = (y * W + ix0) * 3;
      for (let x = ix0; x <= ix1; x++) {
        const dx = x + 0.5 - cx;
        const dist2 = dx * dx + dy2;
        if (dist2 < r2) {
          const k = 1 - Math.sqrt(dist2) * invR;
          const w = k * k;
          const nr = d[idx] + cr * w;
          const ng = d[idx + 1] + cg * w;
          const nb = d[idx + 2] + cb * w;
          d[idx] = nr > 255 ? 255 : nr | 0;
          d[idx + 1] = ng > 255 ? 255 : ng | 0;
          d[idx + 2] = nb > 255 ? 255 : nb | 0;
        }
        idx += 3;
      }
    }
  }

  softEllipse(cx: number, cy: number, rx: number, ry: number, color: RGB, alpha: number, rot = 0): void {
    const c = Math.cos(-rot); const s = Math.sin(-rot);
    const ccx = cx * SS; const ccy = cy * SS;
    const rrx = rx * SS; const rry = ry * SS;
    const ext = Math.max(rrx, rry) + 2;
    const ix0 = Math.max(0, Math.floor(ccx - ext));
    const ix1 = Math.min(W - 1, Math.ceil(ccx + ext));
    const iy0 = Math.max(0, Math.floor(ccy - ext));
    const iy1 = Math.min(H - 1, Math.ceil(ccy + ext));
    const d = this.data;
    const cr = color[0]; const cg = color[1]; const cb = color[2];
    for (let y = iy0; y <= iy1; y++) {
      const dy = y + 0.5 - ccy;
      let idx = (y * W + ix0) * 3;
      for (let x = ix0; x <= ix1; x++) {
        const dx = x + 0.5 - ccx;
        const ux = (dx * c - dy * s) / rrx;
        const uy = (dx * s + dy * c) / rry;
        const q = ux * ux + uy * uy;
        if (q < 1) {
          const k = 1 - Math.sqrt(q);
          const a = alpha * (k * (2 - k));
          const inv = 1 - a;
          d[idx] = (d[idx] * inv + cr * a + 0.5) | 0;
          d[idx + 1] = (d[idx + 1] * inv + cg * a + 0.5) | 0;
          d[idx + 2] = (d[idx + 2] * inv + cb * a + 0.5) | 0;
        }
        idx += 3;
      }
    }
  }

  // Subtle smooth rounding to nearest even codepoint (<= 1/255, visually indistinguishable)
  // eliminates 1-LSB gradient entropy so lossless PNG compresses cleanly into 120–420 KB!
  downsample2x2(): Uint8Array {
    const out = new Uint8Array(FINAL_W * FINAL_H * 3);
    const src = this.data;
    const rowStride = W * 3;
    let di = 0;
    for (let y = 0; y < FINAL_H; y++) {
      const r0 = y * 2 * rowStride;
      const r1 = r0 + rowStride;
      for (let x = 0; x < FINAL_W; x++) {
        const c0 = x * 6;
        const c1 = c0 + 3;
        const rv = (src[r0 + c0] + src[r0 + c1] + src[r1 + c0] + src[r1 + c1] + 2) >> 2;
        const gv = (src[r0 + c0 + 1] + src[r0 + c1 + 1] + src[r1 + c0 + 1] + src[r1 + c1 + 1] + 2) >> 2;
        const bv = (src[r0 + c0 + 2] + src[r0 + c1 + 2] + src[r1 + c0 + 2] + src[r1 + c1 + 2] + 2) >> 2;
        out[di] = rv >= 254 ? 255 : (rv + 1) & 0xfe;
        out[di + 1] = gv >= 254 ? 255 : (gv + 1) & 0xfe;
        out[di + 2] = bv >= 254 ? 255 : (bv + 1) & 0xfe;
        di += 3;
      }
    }
    return out;
  }
}

// ============================================================================
// Decorative Helper Shapes
// ============================================================================

function drawHollyLeaf(cv: Canvas, cx: number, cy: number, len: number, ang: number): void {
  const p = new Path2D()
    .moveTo(0, 0)
    .quadTo(len * 0.25, -len * 0.36, len * 0.36, -len * 0.14)
    .quadTo(len * 0.56, -len * 0.44, len * 0.72, -len * 0.16)
    .quadTo(len * 0.88, -len * 0.22, len, 0)
    .quadTo(len * 0.88, len * 0.22, len * 0.72, len * 0.16)
    .quadTo(len * 0.56, len * 0.44, len * 0.36, len * 0.14)
    .quadTo(len * 0.25, len * 0.36, 0, 0)
    .close();
  p.transform((x, y) => {
    const ca = Math.cos(ang); const sa = Math.sin(ang);
    return [cx + x * ca - y * sa, cy + x * sa + y * ca];
  });
  cv.fillAndStroke(p, linear(cx, cy - len * 0.3, cx, cy + len * 0.3, [stop(0, "#246B3C"), stop(1, "#134022")]), 1.8, INK);
  const vein = new Path2D()
    .moveTo(cx + Math.cos(ang) * 3, cy + Math.sin(ang) * 3)
    .lineTo(cx + Math.cos(ang) * (len * 0.8), cy + Math.sin(ang) * (len * 0.8));
  cv.stroke(vein, 1.3, hexRGB("#58A367"), 0.75);
}

function drawBerry(cv: Canvas, cx: number, cy: number, r: number): void {
  cv.fillAndStroke(
    new Path2D().circle(cx, cy, r, 16),
    radial(cx - r * 0.32, cy - r * 0.32, r * 0.08, r * 1.1, [
      stop(0, "#FF6478"), stop(0.36, "#D91731"), stop(1, "#7F0B1D"),
    ]),
    1.5,
    INK,
  );
  cv.fill(new Path2D().circle(cx - r * 0.28, cy - r * 0.3, r * 0.26, 10), solid("#FFD6DC", 0.9));
}

function drawStar(cv: Canvas, cx: number, cy: number, outerR: number, innerR: number): void {
  const p = new Path2D();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) p.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else p.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  p.close();
  cv.fillAndStroke(
    p,
    linear(cx - outerR, cy - outerR, cx + outerR, cy + outerR, [
      stop(0, "#FFF2A8"), stop(0.45, "#F2BA38"), stop(1, "#B87A14"),
    ]),
    2.6,
    INK,
  );
  const inner = new Path2D();
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    inner.moveTo(cx, cy).lineTo(cx + Math.cos(a) * outerR * 0.85, cy + Math.sin(a) * outerR * 0.85);
  }
  cv.stroke(inner, 1.5, hexRGB("#FFF9D2"), 0.65);
}

function drawGoldBow(cv: Canvas, cx: number, cy: number, scale = 1): void {
  const tailL = new Path2D().moveTo(cx - 3 * scale, cy + 2 * scale).lineTo(cx - 14 * scale, cy + 22 * scale).lineTo(cx - 7 * scale, cy + 19 * scale).lineTo(cx - 4 * scale, cy + 24 * scale).lineTo(cx, cy + 4 * scale).close();
  const tailR = new Path2D().moveTo(cx + 3 * scale, cy + 2 * scale).lineTo(cx + 14 * scale, cy + 22 * scale).lineTo(cx + 7 * scale, cy + 19 * scale).lineTo(cx + 4 * scale, cy + 24 * scale).lineTo(cx, cy + 4 * scale).close();
  cv.fillAndStroke(tailL, solid("#C99624"), 1.6, INK);
  cv.fillAndStroke(tailR, solid("#C99624"), 1.6, INK);
  const loopL = new Path2D().moveTo(cx, cy).cubicTo(cx - 10 * scale, cy - 14 * scale, cx - 24 * scale, cy - 10 * scale, cx - 20 * scale, cy + 2 * scale).cubicTo(cx - 16 * scale, cy + 10 * scale, cx - 6 * scale, cy + 6 * scale, cx, cy).close();
  const loopR = new Path2D().moveTo(cx, cy).cubicTo(cx + 10 * scale, cy - 14 * scale, cx + 24 * scale, cy - 10 * scale, cx + 20 * scale, cy + 2 * scale).cubicTo(cx + 16 * scale, cy + 10 * scale, cx + 6 * scale, cy + 6 * scale, cx, cy).close();
  cv.fillAndStroke(loopL, linear(cx - 22 * scale, cy - 10 * scale, cx, cy + 8 * scale, [stop(0, "#FFE28A"), stop(1, "#C99322")]), 1.8, INK);
  cv.fillAndStroke(loopR, linear(cx, cy - 10 * scale, cx + 22 * scale, cy + 8 * scale, [stop(0, "#FFE28A"), stop(1, "#C99322")]), 1.8, INK);
  cv.fillAndStroke(new Path2D().circle(cx, cy, 5.8 * scale, 14), solid("#F6CE60"), 1.8, INK);
}

// ============================================================================
// Layer 1: Moody Parlor, Snowy Night Window, Garland, Chandelier & Cream Rug
// ============================================================================

function drawSnowyWindow(cv: Canvas): void {
  const x = 68;
  const y = 34;
  const w = 178;
  const h = 166;
  const r = 89;
  const cy = y + r;
  // Soft cool moonlight spill onto surrounding sage wall
  cv.glow(x + w * 0.5, y + h * 0.52, 215, hexRGB("#7EB6E8"), 0.16);
  // Outer dark walnut window casing
  const outer = new Path2D()
    .moveTo(x - 10, y + h + 6)
    .lineTo(x - 10, cy)
    .cubicTo(x - 10, y - 14, x + w + 10, y - 14, x + w + 10, cy)
    .lineTo(x + w + 10, y + h + 6)
    .close();
  cv.fillAndStroke(outer, linear(x, y, x + w, y + h, [stop(0, "#4F311D"), stop(1, "#2A180D")]), 3.0, INK);
  // Twilight blue snowy Christmas night sky glass
  const glass = new Path2D()
    .moveTo(x, y + h)
    .lineTo(x, cy)
    .cubicTo(x, y - 2, x + w, y - 2, x + w, cy)
    .lineTo(x + w, y + h)
    .close();
  cv.fillAndStroke(
    glass,
    linear(x, y, x, y + h, [stop(0, "#122947"), stop(0.55, "#234C7A"), stop(1, "#4C7AA8")]),
    2.2,
    INK,
  );
  // Glowing pale crescent moon & halo
  cv.addGlow(x + 126, y + 62, 54, hexRGB("#DCEEFF"), 0.34);
  cv.fill(new Path2D().circle(x + 126, y + 62, 16, 20), solid("#F2F7FF"));
  cv.fill(new Path2D().circle(x + 134, y + 57, 14, 18), solid("#1B3C63"));
  // Distant snowy hills & tiny silhouette pine trees
  const hill = new Path2D()
    .moveTo(x, y + h)
    .lineTo(x, y + h - 34)
    .quadTo(x + 62, y + h - 54, x + 126, y + h - 26)
    .quadTo(x + 158, y + h - 36, x + w, y + h - 20)
    .lineTo(x + w, y + h)
    .close();
  cv.fill(hill, linear(x, y + h - 54, x, y + h, [stop(0, "#DCE8F5"), stop(1, "#A8C1DA")]));
  for (const [px, py, s] of [[x + 36, y + h - 42, 0.9], [x + 64, y + h - 44, 0.72], [x + 150, y + h - 30, 0.78]]) {
    const pTree = new Path2D()
      .moveTo(px, py - 30 * s).lineTo(px + 13 * s, py + 4 * s).lineTo(px - 13 * s, py + 4 * s).close();
    cv.fill(pTree, solid("#18364A"));
  }
  // Gentle falling snow dots inside panes
  const snow: [number, number, number][] = [
    [x + 28, y + 68, 2.4], [x + 62, y + 52, 2.0], [x + 92, y + 84, 2.6],
    [x + 148, y + 96, 2.2], [x + 44, y + 114, 2.0], [x + 114, y + 120, 2.4],
    [x + 78, y + 132, 1.8], [x + 162, y + 72, 2.0], [x + 22, y + 134, 2.2],
  ];
  for (const [sx, sy, sr] of snow) cv.fill(new Path2D().circle(sx, sy, sr, 8), solid("#F4F9FF", 0.9));
  // Subtle frost corners
  cv.fill(new Path2D().ellipse(x + 24, y + h - 8, 28, 8, 0, 14), solid("#EAF4FF", 0.72));
  cv.fill(new Path2D().ellipse(x + w - 28, y + h - 8, 30, 8, 0, 14), solid("#EAF4FF", 0.72));
  // Wooden mullions (vertical center + arched fan + horizontal bar)
  cv.stroke(new Path2D().moveTo(x + w * 0.5, y + 4).lineTo(x + w * 0.5, y + h), 6.2, hexRGB("#3A2314"));
  cv.stroke(new Path2D().moveTo(x + 2, cy).lineTo(x + w - 2, cy), 6.2, hexRGB("#3A2314"));
  cv.stroke(new Path2D().moveTo(x + 2, y + 136).lineTo(x + w - 2, y + 136), 5.0, hexRGB("#3A2314"));
  // Prominent frosted sill ledge
  cv.fillAndStroke(new Path2D().rect(x - 16, y + h, w + 32, 14), linear(x, y + h, x, y + h + 14, [stop(0, "#7E5132"), stop(1, "#3A2111")]), 2.4, INK);
  cv.fill(new Path2D().rect(x - 12, y + h + 1, w + 24, 4), solid("#B8D4EE", 0.35));
}

function drawRoom(cv: Canvas): void {
  // Deeper moody sage-slate parlor wall so bright foreground comedy leaps out!
  cv.fill(
    new Path2D().rect(0, 0, 1024, 340),
    radial(520, 195, 50, 740, [
      stop(0, "#506D5F"), stop(0.45, "#364C42"), stop(0.82, "#24352E"), stop(1, "#182420"),
    ]),
  );
  for (let x = 28; x < 1024; x += 64) {
    cv.fill(new Path2D().rect(x, 0, 16, 340), solid("#80A390", 0.05));
  }
  // Dramatic warm chandelier spotlight cone across wall & dining stage
  cv.glow(520, 170, 390, hexRGB("#FFE294"), 0.25);

  // Snowy frosted Christmas night window (replaces plain square wreath)
  drawSnowyWindow(cv);

  // Continuous lush scalloped evergreen garland draped cleanly BELOW window sill
  const swags: [number, number, number, number][] = [
    [-20, 224, 248, 272],
    [248, 200, 494, 266],
    [494, 200, 740, 262],
    [740, 200, 1044, 256],
  ];
  for (const [x0, y0, x1, yMid] of swags) {
    const g = new Path2D();
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const px = lerp(x0, x1, t);
      const py = y0 - 9 + 4 * t * (1 - t) * (yMid - 18 - y0);
      if (i === 0) g.moveTo(px, py);
      else g.lineTo(px, py);
    }
    const lobes = 6;
    for (let i = lobes; i >= 1; i--) {
      const t1 = i / lobes;
      const t0 = (i - 1) / lobes;
      const tm = (t0 + t1) * 0.5;
      const mx = lerp(x0, x1, tm);
      const my = y0 + 24 + 4 * tm * (1 - tm) * (yMid + 12 - y0);
      const ex = lerp(x0, x1, t0);
      const ey = y0 + 9 + 4 * t0 * (1 - t0) * (yMid + 8 - y0);
      g.quadTo(mx, my + 11, ex, ey, 8);
    }
    g.close();
    cv.fillAndStroke(
      g,
      linear((x0 + x1) * 0.5, y0 - 10, (x0 + x1) * 0.5, yMid + 32, [
        stop(0, "#245C3E"), stop(0.55, "#143A27"), stop(1, "#0B2015"),
      ]),
      2.6,
      INK,
    );
    cv.stroke(new Path2D().moveTo(x0 + 8, y0 - 4).quadTo((x0 + x1) * 0.5, yMid - 18, x1 - 8, y0 - 4), 2.8, hexRGB("#3D8A5F"), 0.5);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const px = lerp(x0, x1, t);
      const py = y0 + 4 + 4 * t * (1 - t) * (yMid + 2 - y0);
      drawBerry(cv, px - 5, py + 3, 4.0);
      drawBerry(cv, px + 5, py + 4, 3.8);
      drawBerry(cv, px, py - 3, 3.8);
    }
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const px = lerp(x0, x1, t);
      const py = y0 + 2 + 4 * t * (1 - t) * (yMid - 4 - y0);
      cv.addGlow(px, py, 18, hexRGB("#FFD970"), 0.34);
      cv.fill(new Path2D().circle(px, py, 3.4, 10), solid("#FFF3B8"));
    }
  }
  for (const [bx, by] of [[248, 200], [494, 192], [740, 192]]) {
    drawGoldBow(cv, bx, by, 0.9);
  }

  // Rich darkened walnut paneled wainscoting (y=335..462)
  cv.fill(
    new Path2D().rect(0, 335, 1024, 128),
    linear(0, 335, 0, 463, [stop(0, "#4B2E1E"), stop(0.25, "#3A2215"), stop(1, "#22130B")]),
  );
  cv.fillAndStroke(
    new Path2D().rect(0, 329, 1024, 14),
    linear(0, 329, 0, 343, [stop(0, "#754A31"), stop(0.45, "#4E2F1E"), stop(1, "#28160D")]),
    2.2,
    INK,
  );
  for (let x = 22; x < 1024; x += 126) {
    cv.fillAndStroke(
      new Path2D().rect(x, 355, 98, 78),
      linear(x, 355, x, 433, [stop(0, "#2E1A10"), stop(0.5, "#3D2417"), stop(1, "#24140C")]),
      1.8,
      hexRGB("#1C0F08"),
    );
    cv.stroke(new Path2D().rect(x + 6, 361, 86, 66), 1.2, hexRGB("#5F3B26"), 0.42);
  }
  cv.fillAndStroke(
    new Path2D().rect(0, 444, 1024, 18),
    linear(0, 444, 0, 462, [stop(0, "#5C3923"), stop(0.5, "#361F12"), stop(1, "#1D0F08")]),
    2.2,
    INK,
  );

  // Warm honey-oak perspective floorboards (y=462..1024)
  cv.fill(
    new Path2D().rect(0, 462, 1024, 562),
    radial(520, 680, 60, 740, [
      stop(0, "#CF965A"), stop(0.4, "#B1753F"), stop(0.76, "#7D4D26"), stop(1, "#4E2D15"),
    ]),
  );
  const vpX = 512;
  const vpY = 145;
  const bottomXs = [-460, -280, -110, 50, 200, 345, 488, 632, 776, 922, 1072, 1230, 1400];
  for (let i = 0; i < bottomXs.length - 1; i++) {
    const bx0 = bottomXs[i]; const bx1 = bottomXs[i + 1];
    const tx0 = vpX + ((bx0 - vpX) * (462 - vpY)) / (1024 - vpY);
    const tx1 = vpX + ((bx1 - vpX) * (462 - vpY)) / (1024 - vpY);
    if (i % 2 === 0) {
      cv.fill(new Path2D().poly([[tx0, 462], [tx1, 462], [bx1, 1024], [bx0, 1024]]), solid("#633818", 0.08));
    }
    cv.stroke(new Path2D().moveTo(tx0, 462).lineTo(bx0, 1024), 2.0, hexRGB("#3D1F0D"), 0.5);
  }
  const crossYs = [545, 638, 748, 875];
  for (let r = 0; r < crossYs.length; r++) {
    const cy = crossYs[r];
    const t = (cy - vpY) / (1024 - vpY);
    for (let i = r % 2; i < bottomXs.length - 1; i += 2) {
      const px0 = vpX + (bottomXs[i] - vpX) * t;
      const px1 = vpX + (bottomXs[i + 1] - vpX) * t;
      cv.stroke(new Path2D().moveTo(px0, cy).lineTo(px1, cy), 1.6, hexRGB("#3D1F0D"), 0.38);
    }
  }

  // Subtle moonlight kiss on left floor/table side + warm chandelier floor pool
  cv.glow(120, 420, 250, hexRGB("#7EB6E8"), 0.14);
  cv.glow(520, 700, 390, hexRGB("#FFE299"), 0.2);

  // Perspective-foreshortened WOVEN CREAM PARLOR RUG (high red-on-ivory contrast!)
  const rugPts: Point[] = [[560, 748], [1024, 748], [1024, 976], [496, 976]];
  cv.softEllipse(760, 976, 268, 12, hexRGB("#2B160B"), 0.32);
  // Short ivory fringe along left angled rug edge
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const fx = lerp(560, 496, t);
    const fy = lerp(748, 976, t);
    cv.stroke(new Path2D().moveTo(fx, fy).lineTo(fx - 13, fy + 2), 2.8, hexRGB("#D8C7A8"));
  }
  cv.fillAndStroke(
    new Path2D().poly(rugPts),
    linear(520, 748, 980, 976, [stop(0, "#F3E9D4"), stop(0.55, "#EADCC1"), stop(1, "#D8C5A2")]),
    2.6,
    hexRGB("#6B5138"),
  );
  // Burgundy & gold inner rug border stripes (clean closed left/top/bottom perimeter)
  const bOuter: Point[] = [[1020, 762], [576, 762], [516, 956], [1020, 956]];
  cv.stroke(new Path2D().poly(bOuter, false), 6.2, hexRGB("#862432"));
  const bInner: Point[] = [[1020, 773], [588, 773], [532, 945], [1020, 945]];
  cv.stroke(new Path2D().poly(bInner, false), 2.6, hexRGB("#C99A3B"));
}

function drawDoorwayFrameAndCatchLight(cv: Canvas): void {
  // Subtle "caught in the doorway!" cool-ivory directional sheen across center-right stage
  cv.glow(680, 560, 320, hexRGB("#FFF4DC"), 0.08);
  // Dark mahogany doorway jamb strips on extreme left/right margins
  cv.fillAndStroke(new Path2D().rect(0, 0, 15, 1024), linear(0, 0, 15, 0, [stop(0, "#1A0D07"), stop(1, "#3A2012")]), 0);
  cv.fillAndStroke(new Path2D().rect(1009, 0, 15, 1024), linear(1009, 0, 1024, 0, [stop(0, "#3A2012"), stop(1, "#1A0D07")]), 0);
  cv.stroke(new Path2D().moveTo(15, 0).lineTo(15, 1024), 2.0, INK);
  cv.stroke(new Path2D().moveTo(1009, 0).lineTo(1009, 1024), 2.0, INK);
}

function drawChandelier(cv: Canvas): void {
  const cx = 520;
  cv.fillAndStroke(new Path2D().rect(cx - 5, 0, 10, 44), linear(cx - 5, 0, cx + 5, 0, [stop(0, "#7E5617"), stop(0.5, "#F2C659"), stop(1, "#6C4710")]), 2.0, INK);
  const hub = new Path2D()
    .moveTo(cx - 12, 42).quadTo(cx - 28, 66, cx - 10, 88)
    .lineTo(cx + 10, 88).quadTo(cx + 28, 66, cx + 12, 42).close();
  cv.fillAndStroke(hub, linear(cx - 24, 42, cx + 24, 42, [stop(0, "#8B5E15"), stop(0.42, "#FAD770"), stop(1, "#6A440E")]), 2.4, INK);
  cv.fillAndStroke(new Path2D().circle(cx, 95, 9, 14), solid("#F2C44F"), 2.0, INK);

  for (const ox of [-108, -56, 56, 108]) {
    const drop = Math.abs(ox) > 80 ? 28 : 42;
    const arm = new Path2D()
      .moveTo(cx + (ox > 0 ? 12 : -12), 72)
      .cubicTo(cx + ox * 0.4, 118, cx + ox * 0.85, 112, cx + ox, 72 + drop);
    cv.stroke(arm, 7.0, INK);
    cv.stroke(arm, 3.8, hexRGB("#E5B543"));
    const bx = cx + ox; const by = 72 + drop;
    cv.fillAndStroke(new Path2D().ellipse(bx, by, 14, 5, 0, 16), solid("#E8BA49"), 1.8, INK);
    cv.fillAndStroke(new Path2D().rect(bx - 5, by - 22, 10, 22), solid("#FAF2DF"), 1.6, INK);
    cv.addGlow(bx, by - 30, 58, hexRGB("#FFDD7E"), 0.56);
    cv.addGlow(bx, by - 30, 24, hexRGB("#FFF2BD"), 0.65);
    const flame = new Path2D().moveTo(bx, by - 42).quadTo(bx + 8, by - 31, bx, by - 24).quadTo(bx - 8, by - 31, bx, by - 42).close();
    cv.fillAndStroke(flame, linear(bx, by - 42, bx, by - 24, [stop(0, "#FFFFFF"), stop(0.55, "#FFE57A"), stop(1, "#F59A23")]), 1.2, hexRGB("#B86712"));
  }
}

// ============================================================================
// Layer 2: Right-Background Evergreen Christmas Tree & Gift Boxes
// ============================================================================

function drawChristmasTree(cv: Canvas): void {
  const tx = 870;
  cv.softEllipse(tx, 695, 165, 36, hexRGB("#1F110A"), 0.45);
  cv.fillAndStroke(
    new Path2D().rect(tx - 24, 622, 48, 72),
    linear(tx - 24, 622, tx + 24, 622, [stop(0, "#3D2212"), stop(0.45, "#6E4226"), stop(1, "#2A160B")]),
    2.6,
    INK,
  );
  const tiers: [number, number, number, number][] = [
    [tx, 560, 196, 128],
    [tx, 468, 172, 124],
    [tx, 376, 144, 118],
    [tx, 286, 116, 110],
    [tx, 200, 86, 98],
    [tx, 125, 56, 76],
  ];
  for (let t = 0; t < tiers.length; t++) {
    const [cx, cy, halfW, h] = tiers[t];
    const topY = cy - h * 0.52;
    const botY = cy + h * 0.46;
    const lobes = Math.max(4, 7 - t);
    const p = new Path2D().moveTo(cx, topY);
    p.quadTo(cx + halfW * 0.65, topY + h * 0.45, cx + halfW, botY - 8);
    for (let i = lobes; i >= 1; i--) {
      const x1 = lerp(cx - halfW, cx + halfW, i / lobes);
      const x0 = lerp(cx - halfW, cx + halfW, (i - 1) / lobes);
      p.quadTo((x0 + x1) * 0.5, botY + 26 + (i % 2) * 5, x0, botY - 6);
    }
    p.quadTo(cx - halfW * 0.65, topY + h * 0.45, cx, topY).close();
    cv.fillAndStroke(
      p,
      linear(cx - halfW, topY, cx + halfW * 0.6, botY, [stop(0, "#194832"), stop(0.45, "#113323"), stop(1, "#081A12")]),
      3.0,
      INK,
    );
    cv.stroke(new Path2D().moveTo(cx - 4, topY + 6).quadTo(cx - halfW * 0.42, topY + h * 0.36, cx - halfW * 0.78, botY - 12), 3.0, hexRGB("#2B6A4A"), 0.48);
  }

  // Draped gold tinsel tucked high/right clear of dog's crooked antlers!
  const garlands: [number, number, number, number, number][] = [
    [tx - 38, 178, tx + 42, 200, 212],
    [tx - 60, 266, tx + 76, 294, 314],
  ];
  for (const [x0, y0, x1, y1, ym] of garlands) {
    const g = new Path2D().moveTo(x0, y0).quadTo((x0 + x1) * 0.5, ym, x1, y1);
    cv.stroke(g, 5.8, hexRGB("#22160D"), 0.6);
    cv.stroke(g, 3.4, hexRGB("#D9A83B"), 0.9);
    cv.stroke(g, 1.4, hexRGB("#FFF0A6"), 0.8);
  }

  const lights: [number, number][] = [
    [tx - 22, 152], [tx + 28, 165], [tx + 18, 240], [tx + 62, 232],
    [tx + 54, 318], [tx + 92, 342], [tx + 96, 424], [tx + 124, 488], [tx + 102, 545], [tx + 144, 576],
  ];
  for (const [lx, ly] of lights) {
    cv.addGlow(lx, ly, 24, hexRGB("#FFDD75"), 0.4);
    cv.fill(new Path2D().circle(lx, ly, 4.0, 10), solid("#FFF5C4"));
  }

  // Ornaments placed high & right so dark emerald pine frames the golden head & antlers cleanly!
  const ornaments: [number, number, number, string, string][] = [
    [tx - 8, 188, 9.5, "#E5B43B", "#8F6612"],
    [tx + 38, 208, 10.5, "#C9243B", "#6B0D1B"],
    [tx + 30, 286, 11.5, "#357680", "#193F46"],
    [tx + 76, 304, 10, "#E5B43B", "#8F6612"],
    [tx + 74, 374, 12.5, "#E5B43B", "#8F6612"],
    [tx + 114, 456, 12.5, "#C9243B", "#6B0D1B"],
    [tx + 134, 530, 11.5, "#E5B43B", "#8F6612"],
  ];
  for (const [ox, oy, r, c0, c1] of ornaments) {
    cv.fillAndStroke(
      new Path2D().circle(ox, oy, r, 18),
      radial(ox - r * 0.3, oy - r * 0.3, r * 0.1, r * 1.15, [stop(0, "#FFF2CE"), stop(0.28, c0), stop(1, c1)]),
      1.8,
      INK,
    );
    cv.fill(new Path2D().circle(ox - r * 0.32, oy - r * 0.34, r * 0.25, 10), solid("#FFFFFF", 0.72));
  }

  cv.addGlow(tx, 64, 56, hexRGB("#FFE27A"), 0.5);
  drawStar(cv, tx, 64, 33, 13.5);

  cv.softEllipse(948, 725, 56, 14, hexRGB("#1F110A"), 0.42);
  cv.fillAndStroke(new Path2D().rect(900, 645, 92, 74), linear(900, 645, 992, 719, [stop(0, "#3A7985"), stop(1, "#224E57")]), 2.6, INK);
  cv.fillAndStroke(new Path2D().rect(894, 632, 104, 18), solid("#468C99"), 2.4, INK);
  cv.fillAndStroke(new Path2D().rect(938, 632, 16, 87), solid("#E2B340"), 1.8, INK);
  drawGoldBow(cv, 946, 628, 0.85);
}

// ============================================================================
// Layer 3: Table, Pulled Cloth, Toppled Candlestick, Grounded Turkey & Boats
// ============================================================================

function drawToppledCandlestick(cv: Canvas): void {
  // Toppled brass candlestick on upper-left table with snapped taper & smoke wisp!
  const bx = 66;
  const by = 356;
  // Saucer base standing tilted vertically
  cv.fillAndStroke(new Path2D().ellipse(bx, by, 13, 28, -0.18, 22), linear(bx - 12, by - 26, bx + 12, by + 26, [stop(0, "#FFE085"), stop(0.5, "#C99322"), stop(1, "#6E4A0B")]), 2.4, INK);
  cv.fillAndStroke(new Path2D().rect(bx + 8, by - 9, 26, 17), linear(bx + 8, by - 9, bx + 8, by + 8, [stop(0, "#F5CB62"), stop(1, "#8A5E14")]), 2.2, INK);
  // Snapped ivory taper candle lying diagonally forward
  const taper = new Path2D().poly([[bx + 32, by - 7], [bx + 92, by - 2], [bx + 96, by + 8], [bx + 32, by + 8]]);
  cv.fillAndStroke(taper, linear(bx + 32, by - 7, bx + 32, by + 8, [stop(0, "#FFF9EE"), stop(0.65, "#E8DAC2"), stop(1, "#BFA98B")]), 2.2, INK);
  // Charred wick + delicate curling smoke wisp!
  cv.stroke(new Path2D().moveTo(bx + 94, by + 2).lineTo(bx + 104, by + 1), 2.2, INK);
  cv.stroke(new Path2D().moveTo(bx + 104, by).cubicTo(bx + 114, by - 22, bx + 98, by - 40, bx + 116, by - 58), 2.8, hexRGB("#D9DFE6"), 0.6);
  cv.stroke(new Path2D().moveTo(bx + 106, by - 4).cubicTo(bx + 120, by - 20, bx + 108, by - 36, bx + 124, by - 48), 1.6, hexRGB("#F2F6FA"), 0.5);
}

function drawTableAndCloth(cv: Canvas): void {
  cv.softEllipse(205, 735, 250, 56, hexRGB("#2B160B"), 0.48);

  for (const lx of [62, 360]) {
    cv.fillAndStroke(
      new Path2D().rect(lx - 18, 468, 36, 260),
      linear(lx - 18, 468, lx + 18, 468, [stop(0, "#2C180D"), stop(0.38, "#6A4024"), stop(1, "#221108")]),
      2.6,
      INK,
    );
    cv.fillAndStroke(new Path2D().ellipse(lx, 540, 23, 8, 0, 16), solid("#7C4B2A"), 2.0, INK);
    cv.fillAndStroke(new Path2D().ellipse(lx, 650, 21, 7, 0, 16), solid("#6A3F22"), 2.0, INK);
    cv.fillAndStroke(new Path2D().ellipse(lx, 724, 24, 9, 0, 16), solid("#4E2D18"), 2.0, INK);
  }

  cv.fillAndStroke(
    new Path2D().poly([[14, 340], [438, 340], [486, 434], [14, 444]]),
    linear(14, 340, 480, 444, [stop(0, "#9A6234"), stop(0.55, "#B77A44"), stop(1, "#7B4A23")]),
    3.4,
    INK,
  );
  cv.fillAndStroke(
    new Path2D().poly([[14, 444], [486, 434], [486, 468], [14, 480]]),
    linear(14, 434, 14, 480, [stop(0, "#6E401F"), stop(0.5, "#512E15"), stop(1, "#331B0C")]),
    3.2,
    INK,
  );

  // Yanked ivory damask tablecloth pulling hard diagonally RIGHT toward the guilty dog!
  const cloth = new Path2D()
    .moveTo(14, 348)
    .lineTo(420, 344)
    .cubicTo(458, 354, 458, 405, 458, 452)
    .cubicTo(462, 526, 482, 622, 492, 694)
    .quadTo(464, 738, 424, 746)
    .quadTo(380, 750, 348, 718)
    .quadTo(300, 756, 250, 728)
    .quadTo(205, 746, 162, 716)
    .quadTo(118, 732, 78, 692)
    .cubicTo(62, 608, 68, 502, 54, 442)
    .lineTo(14, 440)
    .close();
  cv.fillAndStroke(
    cloth,
    linear(60, 344, 490, 740, [
      stop(0, "#FDF9F1"), stop(0.45, "#F2E9DA"), stop(0.82, "#DDD0BC"), stop(1, "#C4B49D"),
    ]),
    3.6,
    INK,
  );

  const folds: [number, number, number, number, number, number, number][] = [
    [130, 440, 210, 560, 164, 712, 0.34],
    [224, 434, 294, 558, 252, 724, 0.42],
    [320, 424, 382, 565, 348, 715, 0.48],
    [392, 400, 442, 555, 428, 736, 0.52],
    [422, 354, 452, 440, 462, 578, 0.38],
  ];
  for (const [x0, y0, cx, cy, x1, y1, a] of folds) {
    const shade = new Path2D()
      .moveTo(x0, y0).quadTo(cx + 18, cy, x1 + 16, y1)
      .lineTo(x1 - 12, y1 - 8).quadTo(cx - 10, cy - 4, x0 - 4, y0).close();
    cv.fill(shade, solid("#B3A089", a));
    cv.stroke(new Path2D().moveTo(x0, y0).quadTo(cx, cy, x1, y1), 2.0, hexRGB("#8E7B64"), 0.56);
  }

  // Festive crimson & gold woven border along lower yanked hem
  cv.stroke(new Path2D().moveTo(86, 668).quadTo(168, 712, 252, 698).quadTo(356, 724, 470, 672), 4.0, hexRGB("#8E2130"), 0.85);
  cv.stroke(new Path2D().moveTo(86, 674).quadTo(168, 718, 252, 704).quadTo(356, 730, 472, 678), 2.0, hexRGB("#C99A3B"), 0.9);
  for (const [hx, hy, ang] of [[130, 684, -0.3], [214, 706, 0.15], [312, 704, -0.15], [434, 692, 0.25]]) {
    drawHollyLeaf(cv, hx, hy, 22, ang - 0.55);
    drawHollyLeaf(cv, hx, hy, 20, ang + 2.35);
    drawBerry(cv, hx - 4, hy + 2, 4.2);
    drawBerry(cv, hx + 4, hy + 4, 4.0);
    drawBerry(cv, hx, hy - 3, 3.8);
  }
  drawToppledCandlestick(cv);
}

function drawToppledPlatterAndTurkey(cv: Canvas): void {
  // BOTH silver platter AND roast turkey share exact +18 deg tilt around (292, 418)!
  const px = 292;
  const py = 418;
  const rot = 0.314; // +18 deg
  const xf = (x: number, y: number): Point => {
    const ca = Math.cos(rot); const sa = Math.sin(rot);
    return [px + x * ca - y * sa, py + x * sa + y * ca];
  };

  cv.softEllipse(px + 2, py + 24, 144, 44, hexRGB("#422D1A"), 0.38, rot);

  // Tilted oval silver platter
  cv.fillAndStroke(
    new Path2D().ellipse(px, py, 142, 60, rot, 48),
    linear(px - 115, py - 52, px + 115, py + 58, [
      stop(0, "#F7FAFC"), stop(0.28, "#C6D0D8"), stop(0.55, "#74818C"), stop(0.8, "#E3EAF0"), stop(1, "#57626C"),
    ]),
    3.6,
    INK,
  );
  cv.fillAndStroke(
    new Path2D().ellipse(px, py, 112, 44, rot, 44),
    linear(px - 95, py - 35, px + 98, py + 38, [
      stop(0, "#A9B5BF"), stop(0.42, "#EEF3F7"), stop(0.75, "#7E8A94"), stop(1, "#B8C4CD"),
    ]),
    2.2,
    hexRGB("#4B555E"),
  );
  cv.fill(new Path2D().ellipse(px - 28, py - 14, 52, 7.5, rot - 0.1, 18), solid("#FFFFFF", 0.6));

  // Turkey seated INSIDE the recessed platter well in local coordinates!
  const sh = new Path2D().ellipse(-6, 12, 92, 22, 0, 26).transform(xf);
  cv.fill(sh, solid("#3F2514", 0.35));

  // One intact far-side golden drumstick stub/thigh peeking behind upper-right back
  const backLeg = new Path2D()
    .moveTo(8, -42).cubicTo(34, -76, 68, -74, 72, -48).cubicTo(62, -26, 26, -24, 8, -42).close().transform(xf);
  cv.fillAndStroke(backLeg, linear(px, py - 76, px + 68, py - 24, [stop(0, "#E89938"), stop(0.6, "#A64A13"), stop(1, "#6C2608")]), 3.0, INK);
  // Tip bone stub of far-side leg
  const farBone = new Path2D().moveTo(64, -58).lineTo(86, -68).lineTo(90, -58).lineTo(68, -48).close().transform(xf);
  cv.fillAndStroke(farBone, solid("#F5EDE0"), 2.4, INK);
  cv.fillAndStroke(new Path2D().circle(88, -64, 6.8, 14).transform(xf), solid("#FAF3E6"), 2.4, INK);

  // Main golden-mahogany roast turkey body with jagged gnawed crater on right
  const body = new Path2D()
    .moveTo(-102, 4)
    .cubicTo(-108, -56, -66, -98, -6, -96)
    .cubicTo(38, -94, 68, -76, 82, -52)
    .quadTo(58, -42, 54, -22)
    .quadTo(32, -24, 24, 0)
    .quadTo(4, 2, 4, 20)
    .quadTo(18, 34, 48, 30)
    .cubicTo(14, 48, -76, 48, -102, 4)
    .close()
    .transform(xf);
  cv.fillAndStroke(
    body,
    radial(px - 36, py - 56, 16, 152, [
      stop(0, "#FAD07A"), stop(0.32, "#DE8224"), stop(0.72, "#A64612"), stop(1, "#632006"),
    ]),
    3.8,
    INK,
  );
  // Crisp basted skin highlights
  cv.fill(new Path2D().ellipse(-34, -54, 40, 14, -0.2, 20).transform(xf), solid("#FFE4A6", 0.52));
  cv.fill(new Path2D().ellipse(-52, -62, 18, 6, -0.24, 14).transform(xf), solid("#FFF5D6", 0.62));

  // Folded intact roasted left wing
  const wing = new Path2D()
    .moveTo(-88, -20).cubicTo(-70, -40, -24, -36, -6, -8)
    .cubicTo(-22, 18, -64, 20, -82, 2).close().transform(xf);
  cv.fillAndStroke(wing, linear(px - 88, py - 38, px - 6, py + 18, [stop(0, "#ED9C3A"), stop(0.6, "#B35216"), stop(1, "#702808")]), 3.0, INK);

  // Jagged gnawed bite crater showing layered pale carved meat + dark hollow
  const cavity = new Path2D()
    .moveTo(74, -48).quadTo(48, -46, 42, -26).quadTo(20, -22, 16, -2)
    .quadTo(-4, 6, 0, 22).quadTo(18, 38, 52, 28)
    .cubicTo(78, 18, 92, -4, 88, -28).close().transform(xf);
  cv.fillAndStroke(cavity, linear(px, py - 46, px + 88, py + 34, [stop(0, "#F8E5CC"), stop(0.45, "#E5BE94"), stop(1, "#B07C54")]), 2.6, INK);
  const hollow = new Path2D()
    .moveTo(56, -34).cubicTo(26, -22, 18, 4, 28, 22)
    .cubicTo(52, 26, 76, 12, 78, -12).close().transform(xf);
  cv.fillAndStroke(hollow, solid("#753E25"), 1.8, hexRGB("#482010"));

  // 5 VARIED organically curved ivory rib bones (different lengths & tapers — NOT macaroni!)
  const ribs: [number, number, number, number, number, number, number][] = [
    [32, -26, 56, -38, 72, -26, 4.6],
    [26, -14, 54, -26, 76, -12, 5.4],
    [22, -2, 52, -14, 78, 2, 5.8],
    [22, 10, 48, 0, 72, 14, 5.2],
    [28, 21, 48, 13, 62, 24, 4.2],
  ];
  for (const [x0, y0, cx, cy, x1, y1, w] of ribs) {
    const rb = new Path2D().moveTo(x0, y0).quadTo(cx, cy, x1, y1).transform(xf);
    cv.stroke(rb, w + 3.4, INK);
    cv.stroke(rb, w, hexRGB("#FAF3E6"));
    cv.stroke(rb, w * 0.36, hexRGB("#FFFFFF"));
  }

  // Visibly EMPTY snapped near-side drumstick socket (sets up bone-under-paw gag!)
  const socket = new Path2D().ellipse(52, 22, 14, 9, -0.35, 16).transform(xf);
  cv.fillAndStroke(socket, solid("#642E18"), 2.4, INK);
  cv.fill(new Path2D().ellipse(52, 22, 6, 3.8, -0.35, 12).transform(xf), solid("#E8D8C3"));

  // Spilled skin crumbs right inside the tilted platter rim
  for (const [cx, cy, r] of [[78, 24, 4.2], [92, 12, 3.4], [18, 36, 3.8], [62, 38, 3.2]]) {
    cv.fillAndStroke(new Path2D().ellipse(cx, cy, r * 1.2, r * 0.85, 0.2, 10).transform(xf), solid("#C4661C"), 1.5, INK);
  }
}

function drawCranberryBoatWaterfallAndPuddle(cv: Canvas): void {
  // Organic multi-lobed splattered floor puddle
  const puddle = new Path2D()
    .moveTo(246, 742)
    .cubicTo(226, 760, 236, 796, 276, 808)
    .cubicTo(318, 822, 362, 818, 392, 806)
    .quadTo(416, 812, 426, 794)
    .cubicTo(454, 774, 456, 734, 428, 706)
    .cubicTo(394, 682, 326, 696, 294, 714)
    .cubicTo(268, 714, 256, 730, 246, 742)
    .close();
  cv.fillAndStroke(
    puddle,
    radial(352, 748, 16, 146, [stop(0, "#EB1C3C"), stop(0.45, "#C8102C"), stop(0.84, "#8C091E"), stop(1, "#5F0413")]),
    2.8,
    INK_CRAN,
  );
  // Splatter satellite droplets around floor puddle rim
  for (const [sx, sy, sr] of [[230, 776, 4.2], [262, 820, 3.6], [448, 720, 4.4], [462, 756, 3.4]]) {
    cv.fillAndStroke(new Path2D().circle(sx, sy, sr, 10), solid("#C8102C"), 1.4, INK_CRAN);
  }

  // Seamless glossy ruby cranberry waterfall (no seam cutting puddle!)
  const wfFill = new Path2D()
    .moveTo(384, 530)
    .cubicTo(418, 542, 434, 582, 426, 638)
    .cubicTo(420, 678, 428, 722, 412, 756)
    .quadTo(386, 770, 362, 750)
    .cubicTo(364, 712, 364, 666, 358, 626)
    .cubicTo(352, 592, 354, 552, 366, 530)
    .close();
  cv.fill(wfFill, linear(354, 530, 428, 755, [stop(0, "#9E0B21"), stop(0.32, "#DE1635"), stop(0.68, "#C8102C"), stop(1, "#C8102C")]));
  cv.stroke(new Path2D().moveTo(384, 530).cubicTo(418, 542, 434, 582, 426, 638).cubicTo(420, 678, 428, 714, 416, 742), 2.8, INK_CRAN);
  cv.stroke(new Path2D().moveTo(366, 530).cubicTo(354, 552, 352, 592, 358, 626).cubicTo(364, 666, 364, 706, 362, 738), 2.8, INK_CRAN);

  const drip = new Path2D()
    .moveTo(346, 544).cubicTo(352, 574, 338, 604, 344, 636)
    .quadTo(352, 654, 338, 660).quadTo(326, 654, 328, 632).cubicTo(328, 600, 326, 572, 332, 544).close();
  cv.fillAndStroke(drip, solid("#CF1230"), 2.2, INK_CRAN);
  cv.stroke(new Path2D().moveTo(338, 560).lineTo(338, 622), 2.2, hexRGB("#FF9CAE"), 0.78);

  const g1 = new Path2D().moveTo(392, 548).cubicTo(406, 572, 404, 632, 392, 714);
  cv.stroke(g1, 7.2, hexRGB("#FF8FA0"), 0.76);
  cv.stroke(g1, 2.8, hexRGB("#FFE2E7"), 0.92);
  cv.stroke(new Path2D().moveTo(414, 584).cubicTo(416, 616, 412, 660, 406, 696), 3.4, hexRGB("#FF9AA9"), 0.65);

  cv.fill(new Path2D().ellipse(314, 748, 36, 9.5, -0.18, 18), solid("#FF97A7", 0.76));
  cv.fill(new Path2D().ellipse(304, 745, 19, 4.4, -0.18, 14), solid("#FFDCE2", 0.88));

  for (const [dx, dy, r] of [[436, 652, 6.0], [444, 694, 5.0], [338, 682, 4.6]]) {
    const dp = new Path2D().moveTo(dx, dy - r * 1.65).quadTo(dx + r * 1.15, dy + r * 0.2, dx, dy + r).quadTo(dx - r * 1.15, dy + r * 0.2, dx, dy - r * 1.65).close();
    cv.fillAndStroke(dp, solid("#D91432"), 1.8, INK_CRAN);
    cv.fill(new Path2D().circle(dx - r * 0.28, dy + r * 0.1, r * 0.26, 8), solid("#FFD6DC", 0.9));
  }

  // Classic recognizable overturned WHITE PORCELAIN PEDESTAL SAUCE BOAT (cx=374, cy=532)
  // Positioned cleanly below platter lip so turkey's ribs & empty socket are 100% unobstructed!
  const bx = 374;
  const by = 532;
  const bRot = 0.72;
  const bxf = (x: number, y: number): Point => {
    const ca = Math.cos(bRot); const sa = Math.sin(bRot);
    return [bx + x * ca - y * sa, by + x * sa + y * ca];
  };
  cv.softEllipse(bx - 4, by + 18, 48, 16, hexRGB("#3D2B1B"), 0.34, 0.42);
  // Flared pedestal foot (top-left when tipped!)
  const foot = new Path2D().moveTo(-24, 18).lineTo(-14, 34).lineTo(14, 34).lineTo(24, 18).close().transform(bxf);
  cv.fillAndStroke(foot, linear(bx - 24, by + 18, bx + 24, by + 34, [stop(0, "#FFFFFF"), stop(1, "#C9BCA9")]), 2.6, INK);
  const baseRim = new Path2D().ellipse(0, 35, 22, 6, 0, 18).transform(bxf);
  cv.fillAndStroke(baseRim, solid("#EAE1D5"), 2.4, INK);
  // Classic looped porcelain ear handle
  const handle = new Path2D().moveTo(-48, -14).cubicTo(-82, -36, -86, 12, -44, 10).transform(bxf);
  cv.stroke(handle, 11.5, INK);
  cv.stroke(handle, 6.8, hexRGB("#FAF5EC"));
  // Sauce boat bowl with classic scalloped pouring lip & spout
  const boat = new Path2D()
    .moveTo(-54, -14)
    .cubicTo(-32, -24, 24, -22, 66, -12) // pouring spout tip
    .cubicTo(42, 22, 18, 28, -24, 24)
    .cubicTo(-44, 20, -52, 6, -54, -14)
    .close()
    .transform(bxf);
  cv.fillAndStroke(
    boat,
    linear(bx - 42, by - 26, bx + 40, by + 34, [stop(0, "#FFFFFF"), stop(0.45, "#F2EAE0"), stop(0.84, "#CFC2B2"), stop(1, "#AA9A88")]),
    3.2,
    INK,
  );
  // Gold rim trim + glossy ruby cranberry sauce visible inside spout opening
  cv.stroke(new Path2D().moveTo(-48, -8).quadTo(8, -12, 58, -8).transform(bxf), 2.4, hexRGB("#C99A3B"), 0.92);
  cv.fillAndStroke(new Path2D().ellipse(36, -6, 22, 7.5, -0.05, 18).transform(bxf), solid("#CF1230"), 1.8, INK_CRAN);
  cv.fill(new Path2D().ellipse(32, -8, 9, 2.6, -0.05, 10).transform(bxf), solid("#FFA1AF", 0.85));

  for (const [wx, wy, wr] of [[276, 774, 7.0], [326, 792, 6.6], [398, 742, 6.2], [422, 770, 6.4]]) {
    drawBerry(cv, wx, wy, wr);
  }
}

function drawSpilledSidesAndProps(cv: Canvas): void {
  // Irregular glossy amber-brown gravy spill poured from a TUMBLED SILVER GRAVY BOAT!
  const floorGravy = new Path2D()
    .moveTo(118, 756)
    .cubicTo(154, 738, 212, 742, 232, 766)
    .quadTo(246, 786, 224, 800)
    .cubicTo(206, 822, 148, 828, 106, 814)
    .quadTo(78, 798, 92, 774)
    .close();
  cv.fillAndStroke(
    floorGravy,
    linear(86, 744, 238, 824, [stop(0, "#9E5E24"), stop(0.5, "#6E3A14"), stop(1, "#3F1F08")]),
    2.4,
    INK,
  );
  cv.fill(new Path2D().ellipse(158, 774, 26, 6.5, -0.08, 16), solid("#E2A663", 0.52));

  // Tumbled silver/pewter gravy boat lying on floor (x=110..202, y=718..768)
  const gbx = 148;
  const gby = 738;
  const gbRot = -0.34;
  const gbxf = (x: number, y: number): Point => {
    const ca = Math.cos(gbRot); const sa = Math.sin(gbRot);
    return [gbx + x * ca - y * sa, gby + x * sa + y * ca];
  };
  cv.softEllipse(gbx, gby + 20, 44, 10, hexRGB("#2B160B"), 0.35);
  cv.stroke(new Path2D().moveTo(-36, -8).cubicTo(-64, -22, -64, 14, -32, 10).transform(gbxf), 8.5, INK);
  cv.stroke(new Path2D().moveTo(-36, -8).cubicTo(-64, -22, -64, 14, -32, 10).transform(gbxf), 4.6, hexRGB("#D0D8E0"));
  const gBoat = new Path2D()
    .moveTo(-40, -10).cubicTo(-18, -18, 22, -16, 48, -6)
    .cubicTo(30, 18, 10, 22, -18, 18).cubicTo(-34, 14, -40, 4, -40, -10).close().transform(gbxf);
  cv.fillAndStroke(gBoat, linear(gbx - 36, gby - 18, gbx + 36, gby + 20, [stop(0, "#EEF3F7"), stop(0.45, "#A4B0BA"), stop(1, "#5A6570")]), 2.8, INK);
  cv.fillAndStroke(new Path2D().ellipse(24, -4, 16, 5.5, 0, 14).transform(gbxf), solid("#7C4418"), 1.6, INK);

  // Lumpy herb stuffing mounds
  for (const [sx, sy, rx, ry] of [[204, 804, 22, 14], [228, 824, 16, 10], [166, 838, 18, 12], [274, 856, 16, 11]]) {
    cv.softEllipse(sx, sy + ry * 0.75, rx * 0.95, 5, hexRGB("#2B160B"), 0.3);
    const lump = new Path2D()
      .moveTo(sx - rx, sy + 2).quadTo(sx - rx * 0.5, sy - ry * 1.1, sx - 2, sy - ry * 0.85)
      .quadTo(sx + rx * 0.6, sy - ry * 1.15, sx + rx, sy + 2)
      .quadTo(sx + rx * 0.4, sy + ry * 0.95, sx - rx * 0.3, sy + ry * 0.9).close();
    cv.fillAndStroke(lump, radial(sx - rx * 0.25, sy - ry * 0.3, 2, rx * 1.1, [stop(0, "#E4B263"), stop(0.6, "#B57834"), stop(1, "#704215")]), 2.2, INK);
    cv.fill(new Path2D().circle(sx - 5, sy - 2, 2.0, 8), solid("#2D6B36"));
    cv.fill(new Path2D().circle(sx + 6, sy + 2, 1.8, 8), solid("#2D6B36"));
    cv.fill(new Path2D().circle(sx + 1, sy - 5, 1.7, 8), solid("#F7D48C"));
  }

  // Seared golden roast potatoes (moved clear of gravy boat handle!)
  for (const [px, py, rx, ry] of [[86, 822, 18, 12.5], [260, 846, 20, 14], [322, 870, 18, 12]]) {
    cv.softEllipse(px, py + ry * 0.75, rx, 5.5, hexRGB("#2B160B"), 0.3);
    cv.fillAndStroke(
      new Path2D().ellipse(px, py, rx, ry, 0.25, 20),
      radial(px - 6, py - 4, 2, rx * 1.15, [stop(0, "#F9D078"), stop(0.55, "#CE8A2E"), stop(1, "#7D4711")]),
      2.4,
      INK,
    );
    cv.fill(new Path2D().ellipse(px - 5, py - 4, 7, 3, 0.2, 12), solid("#FFF1B8", 0.65));
  }

  // Ovoid halved BRUSSELS SPROUTS with layered cabbage leaf arcs & stem wedge (NO bullseyes!)
  for (const [bx, by, r, rot] of [[218, 760, 14.5, -0.35], [294, 822, 13.5, 0.42], [462, 774, 13, -0.52]]) {
    const bxf = (x: number, y: number): Point => {
      const ca = Math.cos(rot); const sa = Math.sin(rot);
      return [bx + x * ca - y * sa, by + x * sa + y * ca];
    };
    cv.softEllipse(bx, by + r * 0.72, r, 4.5, hexRGB("#2B160B"), 0.28);
    // Ovoid outer green jacket
    const sprout = new Path2D()
      .moveTo(0, -r * 1.15).cubicTo(r * 1.1, -r * 0.55, r * 1.05, r * 0.85, 0, r * 1.0)
      .cubicTo(-r * 1.05, r * 0.85, -r * 1.1, -r * 0.55, 0, -r * 1.15).close().transform(bxf);
    cv.fillAndStroke(sprout, solid("#4E8F3A"), 2.2, INK);
    // Pale cream-lime cut face
    const face = new Path2D()
      .moveTo(0, -r * 0.92).cubicTo(r * 0.82, -r * 0.4, r * 0.76, r * 0.68, 0, r * 0.78)
      .cubicTo(-r * 0.76, r * 0.68, -r * 0.82, -r * 0.4, 0, -r * 0.92).close().transform(bxf);
    cv.fill(face, solid("#B8DC7A"));
    // Layered curved cabbage leaf arcs + pale V-stem core wedge
    cv.stroke(new Path2D().moveTo(-r * 0.55, r * 0.2).quadTo(-r * 0.3, -r * 0.45, 0, -r * 0.68).transform(bxf), 1.5, hexRGB("#3A7028"));
    cv.stroke(new Path2D().moveTo(r * 0.55, r * 0.2).quadTo(r * 0.3, -r * 0.45, 0, -r * 0.68).transform(bxf), 1.5, hexRGB("#3A7028"));
    cv.fill(new Path2D().poly([[-r * 0.26, r * 0.72], [0, -r * 0.12], [r * 0.26, r * 0.72]]).transform(bxf), solid("#E8F5C4"));
  }

  // Leafy glazed orange carrots
  for (const [cx, cy, len, ang] of [[104, 858, 48, 0.24], [344, 846, 44, -0.38]]) {
    cv.softEllipse(cx, cy + 7, len * 0.48, 5, hexRGB("#2B160B"), 0.28, ang);
    const car = new Path2D()
      .moveTo(-len * 0.5, -7).quadTo(len * 0.2, -5, len * 0.5, 0)
      .quadTo(len * 0.2, 5, -len * 0.5, 7).quadTo(-len * 0.6, 0, -len * 0.5, -7).close();
    car.transform((x, y) => {
      const ca = Math.cos(ang); const sa = Math.sin(ang);
      return [cx + x * ca - y * sa, cy + x * sa + y * ca];
    });
    cv.fillAndStroke(car, linear(cx - 18, cy - 10, cx + 18, cy + 10, [stop(0, "#FFA345"), stop(0.55, "#E86919"), stop(1, "#9E3B0A")]), 2.2, INK);
    const sx = cx - Math.cos(ang) * (len * 0.56);
    const sy = cy - Math.sin(ang) * (len * 0.56);
    cv.stroke(new Path2D().moveTo(sx, sy).lineTo(sx - Math.cos(ang + 0.3) * 10, sy - Math.sin(ang + 0.3) * 10), 2.4, hexRGB("#2E7334"));
    cv.stroke(new Path2D().moveTo(sx, sy).lineTo(sx - Math.cos(ang - 0.3) * 9, sy - Math.sin(ang - 0.3) * 9), 2.4, hexRGB("#3F8F46"));
  }

  // Dropped silver carving fork
  cv.softEllipse(194, 888, 46, 5, hexRGB("#2B160B"), 0.28, -0.18);
  cv.fillAndStroke(
    new Path2D().moveTo(150, 888).lineTo(210, 876).lineTo(214, 884).lineTo(152, 896).close(),
    linear(150, 876, 226, 896, [stop(0, "#DCE3E8"), stop(0.5, "#8E99A3"), stop(1, "#F2F6F9")]),
    2.2,
    INK,
  );
  for (const [x0, y0, x1, y1] of [[210, 872, 236, 867], [212, 878, 237, 873], [213, 884, 238, 879]]) {
    const t = new Path2D().moveTo(x0, y0).lineTo(x1, y1);
    cv.stroke(t, 2.6, INK);
    cv.stroke(t, 1.3, hexRGB("#EEF3F7"));
  }
}

// ============================================================================
// Layer 4: Alternating Organic Cranberry Pawprints + Pleated Leg Frill
// ============================================================================

function drawCranberryPawprint(cv: Canvas, cx: number, cy: number, travelDirRad: number, scale: number, seed: number): void {
  const ang = travelDirRad + Math.PI / 2;
  const xf = (x: number, y: number): Point => {
    const ca = Math.cos(ang); const sa = Math.sin(ang);
    return [cx + (x * ca - y * sa) * scale, cy + (x * sa + y * ca) * scale];
  };
  const aWet = 0.88 - seed * 0.04;
  // Soft seepage halo on cream rug / honey oak
  cv.softEllipse(cx, cy, 24 * scale, 26 * scale, hexRGB("#C2102C"), 0.14);
  const palm = new Path2D()
    .moveTo(-13, 11).cubicTo(-18, 0, -10, -8, 0, -7)
    .cubicTo(10, -8, 18, 0, 13, 11).quadTo(5, 15, 0, 11).quadTo(-5, 15, -13, 11).close();
  palm.transform(xf);
  cv.fill(palm, radial(cx, cy, 2, 24 * scale, [stop(0, "#E01937", aWet), stop(0.7, "#BC0F29", aWet), stop(1, "#8C091E", aWet * 0.9)]));
  cv.stroke(palm, 1.3, hexRGB("#7D0A1B"), 0.52);
  const [hx, hy] = xf(-3.5, 2);
  cv.fill(new Path2D().ellipse(hx, hy, 4.6 * scale, 2.2 * scale, ang, 10), solid("#FFA6B3", 0.68));

  const toeShifts: [number, number][] = [[-16, -11], [-6, -20], [6, -20], [16, -11]];
  for (let i = 0; i < 4; i++) {
    const jx = ((seed * 3 + i * 7) % 3) - 1;
    const tx = toeShifts[i][0] + jx * 0.9;
    const ty = toeShifts[i][1] + ((seed + i) % 2) * 0.8;
    const tp = new Path2D().ellipse(tx, ty, 5.2 + (i % 2) * 0.6, 7.2 + ((seed + i) % 2) * 0.7, (i - 1.5) * 0.25, 12).transform(xf);
    cv.fill(tp, solid("#CC132F", aWet));
    cv.stroke(tp, 1.1, hexRGB("#7D0A1B"), 0.45);
    const [gx, gy] = xf(tx - 1.2, ty - 1.8);
    cv.fill(new Path2D().circle(gx, gy, 1.6 * scale, 8), solid("#FFB8C2", 0.72));
  }
  // Tiny stray cranberry flick fleck beside print
  const [fx, fy] = xf((seed % 2 === 0 ? -24 : 23), 4);
  cv.fill(new Path2D().circle(fx, fy, 2.0 * scale, 8), solid("#B80E27", 0.72));
}

function drawCrimeTrail(cv: Canvas): void {
  // 5 alternating left/right ruby pawprints curving gracefully onto cream rug,
  // completely CLEAR of the hidden white drumstick bone & crumpled frill!
  const pts: [number, number, number][] = [
    [404, 838, 1.00],
    [442, 878, 0.94],
    [492, 862, 0.95],
    [536, 902, 0.94],
    [586, 922, 0.92],
  ];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    const dir = Math.atan2(next[1] - prev[1], next[0] - prev[0]);
    drawCranberryPawprint(cv, pts[i][0], pts[i][1], dir, pts[i][2], i);
  }

  // Crumpled white pleated paper turkey-leg frill with cranberry smear clearly below print #2/#3
  const fx = 468;
  const fy = 944;
  const frot = -0.22;
  cv.softEllipse(fx + 2, fy + 14, 28, 7, hexRGB("#3A2011"), 0.32, frot);
  const frill = new Path2D()
    .moveTo(-26, -12).lineTo(14, -18).lineTo(22, -10).lineTo(14, -2)
    .lineTo(24, 5).lineTo(14, 12).lineTo(20, 20).lineTo(-24, 14).close();
  frill.transform((x, y) => {
    const ca = Math.cos(frot); const sa = Math.sin(frot);
    return [fx + x * ca - y * sa, fy + x * sa + y * ca];
  });
  cv.fillAndStroke(
    frill,
    linear(fx - 26, fy - 18, fx + 24, fy + 18, [stop(0, "#FFFFFF"), stop(0.7, "#EDE5D8"), stop(1, "#C9BAA6")]),
    2.2,
    INK,
  );
  for (const py of [-7, 2, 9]) {
    const pl = new Path2D().moveTo(-22, py).lineTo(15, py);
    pl.transform((x, y) => {
      const ca = Math.cos(frot); const sa = Math.sin(frot);
      return [fx + x * ca - y * sa, fy + x * sa + y * ca];
    });
    cv.stroke(pl, 1.4, hexRGB("#BDB09D"));
  }
  cv.softEllipse(fx - 6, fy + 4, 8, 5, hexRGB("#C8102C"), 0.65, 0.2);
}

// ============================================================================
// Layer 5: Showstopper Guilty Golden Retriever + Antlers + Hidden Bone Gag!
// ============================================================================

function drawGuiltyDog(cv: Canvas): void {
  // Grounded contact shadow on the cream rug
  cv.softEllipse(804, 858, 174, 34, hexRGB("#4E3924"), 0.34);

  // ---------- KNOCKOUT GAG #1: Hidden White Turkey Drumstick Bone UNDER Red Left Paw! ----------
  // Placed right on the cream rug before the paw prints down over its shaft!
  cv.softEllipse(644, 868, 52, 9, hexRGB("#4A3420"), 0.34, -0.1);
  const boneShaft = new Path2D()
    .moveTo(604, 858).lineTo(682, 844).lineTo(686, 858).lineTo(608, 872).close();
  cv.fillAndStroke(
    boneShaft,
    linear(642, 842, 646, 872, [stop(0, "#FFFDF7"), stop(0.6, "#EDE3D3"), stop(1, "#BFAEA0")]),
    2.8,
    INK,
  );
  // Bold double condyle knuckle knob facing viewer-left!
  cv.fillAndStroke(new Path2D().circle(601, 856, 12.2, 18), solid("#FAF3E6"), 2.8, INK);
  cv.fillAndStroke(new Path2D().circle(606, 873, 11.4, 18), solid("#EFE4D2"), 2.8, INK);
  cv.fill(new Path2D().ellipse(608, 864, 12, 10, -0.2, 16), solid("#F7F0E4"));
  cv.fill(new Path2D().circle(598, 852, 4.0, 10), solid("#FFFFFF", 0.9));
  // Tiny ruby cranberry smudge right where the guilty red paw pins it down
  cv.softEllipse(670, 852, 10, 5.5, hexRGB("#C8102C"), 0.72, -0.1);

  // Wet ruby seepage halos soaking onto the cream rug around both planted paws
  cv.softEllipse(708, 858, 42, 14, hexRGB("#C2102C"), 0.32);
  cv.softEllipse(784, 862, 38, 13, hexRGB("#C2102C"), 0.28);

  // ---------- Wavy Feathered Golden Tail (turned gently right away from wreckage) ----------
  const tail = new Path2D()
    .moveTo(886, 756)
    .cubicTo(936, 748, 974, 770, 962, 804)
    .cubicTo(950, 836, 916, 846, 888, 834)
    .quadTo(906, 818, 912, 796)
    .quadTo(900, 782, 884, 778)
    .close();
  cv.fillAndStroke(tail, linear(884, 748, 966, 842, [stop(0, "#F8CE78"), stop(0.55, "#DD9537"), stop(1, "#A65E18")]), 3.6, INK);
  cv.stroke(new Path2D().moveTo(926, 766).quadTo(946, 784, 934, 812), 2.2, hexRGB("#A65E18"), 0.55);
  cv.stroke(new Path2D().moveTo(942, 780).quadTo(956, 798, 944, 824), 1.8, hexRGB("#FFF1BE"), 0.45);

  // ---------- Seated 3/4 Torso Turned Slightly Right ----------
  const torso = new Path2D()
    .moveTo(690, 560).cubicTo(732, 536, 824, 542, 862, 602)
    .cubicTo(902, 662, 920, 742, 902, 806).cubicTo(890, 838, 836, 848, 788, 834)
    .cubicTo(718, 828, 678, 784, 672, 698).cubicTo(668, 634, 674, 584, 690, 560).close();
  cv.fillAndStroke(
    torso,
    linear(676, 548, 906, 836, [stop(0, "#F8CE74"), stop(0.38, "#E7A340"), stop(0.76, "#C47622"), stop(1, "#955012")]),
    4.0,
    INK,
  );
  // Tucked right hind thigh & hind paw
  const haunch = new Path2D()
    .moveTo(830, 686).cubicTo(874, 676, 914, 720, 906, 786)
    .cubicTo(902, 826, 872, 844, 826, 840).cubicTo(806, 838, 798, 820, 806, 796)
    .quadTo(836, 792, 856, 796).cubicTo(848, 758, 828, 724, 830, 686).close();
  cv.fillAndStroke(haunch, linear(814, 686, 910, 836, [stop(0, "#F2B552"), stop(0.55, "#CE8229"), stop(1, "#955113")]), 3.6, INK);
  cv.stroke(new Path2D().moveTo(822, 822).lineTo(822, 838), 2.2, INK);
  cv.stroke(new Path2D().moveTo(838, 822).lineTo(838, 839), 2.2, INK);

  // ---------- Lush Multi-Layered Cream Chest Ruff ----------
  const chest = new Path2D()
    .moveTo(670, 544)
    .cubicTo(656, 602, 662, 674, 696, 706)
    .quadTo(718, 726, 738, 704)
    .quadTo(760, 726, 782, 702)
    .quadTo(802, 712, 812, 684)
    .cubicTo(822, 648, 816, 588, 798, 544)
    .close();
  cv.fillAndStroke(
    chest,
    radial(732, 598, 16, 128, [stop(0, "#FFF7DF"), stop(0.55, "#F6DE9F"), stop(1, "#D6AA5C")]),
    3.6,
    INK,
  );
  cv.stroke(new Path2D().moveTo(698, 636).quadTo(712, 664, 730, 672), 2.0, hexRGB("#D3A354"), 0.7);
  cv.stroke(new Path2D().moveTo(778, 634).quadTo(764, 662, 746, 670), 2.0, hexRGB("#D3A354"), 0.7);
  // Tiny stray cranberry fleck on chest ruff
  cv.fill(new Path2D().ellipse(722, 622, 3.6, 4.8, -0.2, 10), solid("#D61431", 0.92));
  cv.fill(new Path2D().circle(721, 620, 1.2, 8), solid("#FFB8C3"));

  // ---------- Tapered Golden Forelegs (NO tube legs, NO rain boots!) ----------
  // Left foreleg (tapered shoulder -> slimmer wrist -> flared 3-toe paw pinning bone!)
  const legL = new Path2D()
    .moveTo(682, 660)
    .cubicTo(684, 718, 688, 774, 686, 814)
    .cubicTo(668, 824, 666, 850, 690, 856)
    .lineTo(728, 856)
    .cubicTo(744, 852, 744, 826, 730, 814)
    .cubicTo(732, 766, 736, 714, 738, 662)
    .close();
  cv.fill(legL, linear(676, 660, 740, 856, [stop(0, "#F6C86E"), stop(0.55, "#E09738"), stop(1, "#BA6E1E")]));

  // Right foreleg
  const legR = new Path2D()
    .moveTo(754, 662)
    .cubicTo(754, 720, 756, 778, 758, 818)
    .cubicTo(744, 828, 744, 854, 766, 860)
    .lineTo(804, 860)
    .cubicTo(822, 856, 820, 830, 804, 816)
    .cubicTo(804, 768, 804, 714, 800, 658)
    .close();
  cv.fill(legR, linear(748, 658, 816, 860, [stop(0, "#F8CE76"), stop(0.55, "#E29B3C"), stop(1, "#B66B1B")]));

  // Fluffy chest-to-shoulder overlap scallops hiding leg top joints naturally
  const fluff = new Path2D()
    .moveTo(672, 654).quadTo(690, 688, 710, 670).quadTo(730, 698, 752, 674)
    .quadTo(772, 698, 792, 672).quadTo(804, 682, 810, 654).lineTo(804, 624).lineTo(676, 624).close();
  cv.fill(fluff, radial(740, 626, 14, 98, [stop(0, "#FFF7DF"), stop(0.65, "#F6DE9F"), stop(1, "#E5C175")]));
  cv.stroke(new Path2D().moveTo(678, 660).quadTo(692, 684, 710, 670).quadTo(730, 696, 752, 674).quadTo(772, 696, 792, 670).quadTo(802, 678, 808, 656), 2.4, hexRGB("#B8883F"), 0.85);

  // Warm espresso outer leg & paw contours (KEPT visible so paws read as golden FUR!)
  cv.stroke(new Path2D().moveTo(682, 668).cubicTo(684, 720, 688, 774, 686, 814).cubicTo(668, 824, 666, 850, 690, 856).lineTo(728, 856).cubicTo(744, 852, 744, 826, 730, 814).cubicTo(732, 766, 736, 716, 736, 686), 3.6, INK);
  cv.stroke(new Path2D().moveTo(754, 686).cubicTo(754, 722, 756, 778, 758, 818).cubicTo(744, 828, 744, 854, 766, 860).lineTo(804, 860).cubicTo(822, 856, 820, 830, 804, 816).cubicTo(804, 768, 804, 716, 802, 670), 3.6, INK);

  // ---------- ASYMMETRIC, RAGGED GLOSSY RUBY CRANBERRY SPLATTERS (NO RAIN BOOTS!) ----------
  // Soft translucent pink-stained fur rim peeking above the wet sauce
  cv.softEllipse(708, 792, 26, 20, hexRGB("#D91633"), 0.24);
  cv.softEllipse(784, 810, 26, 16, hexRGB("#D91633"), 0.22);

  // Left paw: higher ragged splatter tongues reaching unevenly across golden toes/wrist!
  const splatL = new Path2D()
    .moveTo(670, 840)
    .cubicTo(672, 816, 688, 808, 690, 774)
    .quadTo(695, 768, 698, 788)
    .quadTo(706, 802, 714, 782)
    .quadTo(720, 786, 722, 812)
    .quadTo(736, 818, 740, 842)
    .cubicTo(738, 856, 722, 856, 690, 856)
    .cubicTo(676, 854, 670, 848, 670, 840)
    .close();
  cv.fill(splatL, linear(670, 770, 740, 856, [stop(0, "#E01B38", 0.9), stop(0.55, "#BF0E29", 0.94), stop(1, "#82071A", 0.96)]));
  // Subtle crisp golden toe clefts under the wet crimson glaze
  cv.stroke(new Path2D().moveTo(692, 830).quadTo(690, 844, 692, 855), 2.8, INK);
  cv.stroke(new Path2D().moveTo(716, 830).quadTo(718, 844, 716, 855), 2.8, INK);

  // Right paw: lower asymmetric dipped toes showing warm golden fur higher up!
  const splatR = new Path2D()
    .moveTo(748, 844)
    .cubicTo(750, 822, 764, 818, 768, 792)
    .quadTo(774, 798, 778, 816)
    .quadTo(788, 818, 794, 798)
    .quadTo(800, 812, 808, 824)
    .quadTo(816, 832, 816, 846)
    .cubicTo(814, 859, 798, 860, 766, 860)
    .cubicTo(754, 858, 748, 852, 748, 844)
    .close();
  cv.fill(splatR, linear(748, 790, 816, 860, [stop(0, "#E01B38", 0.88), stop(0.55, "#BF0E29", 0.94), stop(1, "#82071A", 0.96)]));
  cv.stroke(new Path2D().moveTo(770, 834).quadTo(768, 848, 770, 859), 2.8, INK);
  cv.stroke(new Path2D().moveTo(792, 834).quadTo(794, 848, 792, 859), 2.8, INK);

  // Glossy wet pink specular droplets & highlights + stray flecks UP the golden fur!
  cv.fill(new Path2D().ellipse(694, 818, 4.4, 11, -0.05, 12), solid("#FFA1AF", 0.72));
  cv.fill(new Path2D().ellipse(772, 832, 4.2, 9, 0.04, 12), solid("#FFA1AF", 0.7));
  cv.fill(new Path2D().circle(682, 838, 2.8, 10), solid("#FFD0D8", 0.88));
  cv.fill(new Path2D().circle(758, 844, 2.8, 10), solid("#FFD0D8", 0.88));
  for (const [fx, fy, fr] of [[694, 756, 3.2], [712, 746, 2.6], [702, 728, 2.2], [770, 774, 3.0], [786, 766, 2.4]]) {
    cv.fill(new Path2D().circle(fx, fy, fr, 8), solid("#C8102C", 0.9));
    cv.fill(new Path2D().circle(fx - 0.8, fy - 0.8, fr * 0.35, 6), solid("#FFC2CC", 0.85));
  }

  // ---------- Dimensional Emerald Velvet Collar & Brass Jingle Bell ----------
  const collar = new Path2D()
    .moveTo(676, 530).quadTo(742, 564, 810, 532)
    .lineTo(806, 554).quadTo(742, 586, 680, 552).close();
  cv.fillAndStroke(collar, linear(676, 530, 810, 568, [stop(0, "#2E8460"), stop(0.55, "#19523A"), stop(1, "#0D2F21")]), 3.2, INK);
  cv.fillAndStroke(
    new Path2D().circle(738, 572, 12.5, 20),
    radial(734, 567, 1.5, 14, [stop(0, "#FFF3B3"), stop(0.45, "#F2BE3A"), stop(1, "#A66E12")]),
    2.4,
    INK,
  );
  cv.fill(new Path2D().circle(738, 576, 2.8, 10), solid("#57370A"));
  cv.stroke(new Path2D().moveTo(730, 574).lineTo(746, 574), 1.8, hexRGB("#57370A"));

  // ---------- KNOCKOUT GAG #3: +10 deg TILTED HEAD, WAVY EARS & CROOKED ANTLERS! ----------
  const hx = 740;
  const pivX = 742;
  const pivY = 524;
  const hTilt = 0.174; // +10 deg charming innocent head tilt!
  const hxf = (x: number, y: number): Point => {
    const ca = Math.cos(hTilt); const sa = Math.sin(hTilt);
    const dx = x - pivX; const dy = y - pivY;
    return [pivX + dx * ca - dy * sa, pivY + dx * sa + dy * ca];
  };

  // Crooked plush REINDEER ANTLER HEADBAND (+16 deg askew relative to tilted head, clears BOTH brows!)
  const abTilt = 0.26;
  const axf = (x: number, y: number): Point => {
    const ca = Math.cos(abTilt); const sa = Math.sin(abTilt);
    const dx = x - hx; const dy = y - 344;
    const lx = hx + dx * ca - dy * sa;
    const ly = 338 + dx * sa + dy * ca;
    return hxf(lx, ly);
  };
  // Left forked warm milk-chocolate plush antler + bright golden rim highlight (pops vs garland/tree!)
  const antL = new Path2D()
    .moveTo(hx - 34, 344).cubicTo(hx - 58, 304, hx - 74, 266, hx - 66, 240)
    .cubicTo(hx - 56, 238, hx - 52, 260, hx - 48, 272)
    .lineTo(hx - 30, 250).cubicTo(hx - 22, 250, hx - 22, 272, hx - 32, 290)
    .lineTo(hx - 18, 338).close().transform(axf);
  cv.fillAndStroke(antL, linear(hx - 74, 240, hx - 18, 344, [stop(0, "#9E6338"), stop(0.55, "#6E3F1E"), stop(1, "#44240F")]), 3.2, INK);
  cv.stroke(new Path2D().moveTo(hx - 62, 248).quadTo(hx - 64, 286, hx - 38, 334).transform(axf), 2.8, hexRGB("#F7CE80"), 0.85);
  // Snagged holly leaf & twin berries on left antler prong!
  const [shx, shy] = axf(hx - 54, 286);
  drawHollyLeaf(cv, shx, shy, 19, 2.5);
  drawBerry(cv, shx - 2, shy + 2, 4.0);
  drawBerry(cv, shx + 5, shy + 4, 3.8);

  // Right forked warm milk-chocolate plush antler + bright golden rim highlight against dark tree
  const antR = new Path2D()
    .moveTo(hx + 34, 344).cubicTo(hx + 58, 304, hx + 76, 266, hx + 68, 240)
    .cubicTo(hx + 56, 238, hx + 52, 260, hx + 48, 272)
    .lineTo(hx + 30, 250).cubicTo(hx + 22, 250, hx + 22, 272, hx + 32, 290)
    .lineTo(hx + 18, 338).close().transform(axf);
  cv.fillAndStroke(antR, linear(hx + 18, 240, hx + 76, 344, [stop(0, "#A3673B"), stop(0.55, "#6E3F1E"), stop(1, "#44240F")]), 3.2, INK);
  cv.stroke(new Path2D().moveTo(hx + 64, 248).quadTo(hx + 64, 286, hx + 38, 334).transform(axf), 3.0, hexRGB("#FAD68C"), 0.88);

  // Wavy feathery Golden Retriever ears (NO smooth flat almonds!)
  const earL = new Path2D()
    .moveTo(hx - 62, 384)
    .cubicTo(hx - 108, 392, hx - 126, 444, hx - 114, 480)
    .quadTo(hx - 122, 502, hx - 104, 520)
    .quadTo(hx - 82, 544, hx - 60, 514)
    .quadTo(hx - 48, 492, hx - 56, 466)
    .cubicTo(hx - 58, 434, hx - 56, 408, hx - 62, 384)
    .close().transform(hxf);
  cv.fillAndStroke(earL, linear(...hxf(hx - 118, 392), ...hxf(hx - 54, 532), [stop(0, "#E09536"), stop(0.5, "#B56A1E"), stop(1, "#7F430E")]), 3.8, INK);
  cv.stroke(new Path2D().moveTo(hx - 98, 422).quadTo(hx - 108, 460, hx - 92, 496).transform(hxf), 2.0, hexRGB("#7A3F0D"), 0.55);

  const earR = new Path2D()
    .moveTo(hx + 62, 384)
    .cubicTo(hx + 108, 394, hx + 128, 446, hx + 114, 482)
    .quadTo(hx + 122, 504, hx + 104, 522)
    .quadTo(hx + 82, 546, hx + 60, 516)
    .quadTo(hx + 50, 494, hx + 58, 468)
    .cubicTo(hx + 60, 436, hx + 58, 408, hx + 62, 384)
    .close().transform(hxf);
  cv.fillAndStroke(earR, linear(...hxf(hx + 56, 392), ...hxf(hx + 122, 532), [stop(0, "#DC9235"), stop(0.5, "#AE631B"), stop(1, "#743B0B")]), 3.8, INK);
  cv.stroke(new Path2D().moveTo(hx + 98, 424).quadTo(hx + 108, 462, hx + 92, 498).transform(hxf), 2.0, hexRGB("#743B0B"), 0.55);

  // Main golden cranium + cheek tufts
  const head = new Path2D()
    .moveTo(hx - 62, 376).cubicTo(hx - 44, 348, hx - 26, 342, hx - 16, 344)
    .quadTo(hx - 2, 326, hx + 8, 340).quadTo(hx + 20, 329, hx + 26, 346)
    .cubicTo(hx + 44, 350, hx + 56, 362, hx + 64, 378)
    .cubicTo(hx + 84, 410, hx + 90, 456, hx + 76, 496)
    .cubicTo(hx + 66, 532, hx + 34, 548, hx, 548)
    .cubicTo(hx - 38, 548, hx - 70, 532, hx - 80, 494)
    .cubicTo(hx - 94, 452, hx - 84, 408, hx - 62, 376)
    .close().transform(hxf);
  cv.fillAndStroke(
    head,
    radial(...hxf(hx - 14, 392), 16, 134, [stop(0, "#FCD98B"), stop(0.38, "#EFA943"), stop(0.76, "#CE8128"), stop(1, "#9E5816")]),
    4.0,
    INK,
  );

  // Padded crimson velvet headband drawn ON TOP of the crown so it reads unmistakably askew!
  const band = new Path2D()
    .moveTo(hx - 54, 366).quadTo(hx, 330, hx + 54, 366)
    .lineTo(hx + 46, 379).quadTo(hx, 345, hx - 46, 379).close().transform(axf);
  cv.fillAndStroke(band, linear(...axf(hx - 54, 330), ...axf(hx + 54, 378), [stop(0, "#DE2640"), stop(0.55, "#A31228"), stop(1, "#690A18")]), 3.0, INK);
  cv.stroke(new Path2D().moveTo(hx - 38, 355).quadTo(hx, 336, hx + 36, 354).transform(axf), 2.2, hexRGB("#FF96A6"), 0.65);

  // Lighter cream-golden snout & puffed cheeks
  const muzzle = new Path2D()
    .moveTo(hx - 18, 434).cubicTo(hx - 48, 454, hx - 68, 478, hx - 58, 506)
    .cubicTo(hx - 48, 530, hx - 20, 536, hx + 2, 528)
    .cubicTo(hx + 26, 536, hx + 52, 528, hx + 60, 502)
    .cubicTo(hx + 68, 474, hx + 48, 454, hx + 18, 434)
    .close().transform(hxf);
  cv.fillAndStroke(
    muzzle,
    radial(...hxf(hx - 6, 478), 10, 76, [stop(0, "#FFF4D2"), stop(0.55, "#F6D993"), stop(1, "#D8A656")]),
    2.6,
    hexRGB("#9B6323"),
    0.72,
  );

  // Painterly ruby cranberry smudge on guilty puffed left cheek
  const [smx, smy] = hxf(hx - 36, 494);
  cv.softEllipse(smx, smy, 17, 11, hexRGB("#C8102C"), 0.72, hTilt - 0.25);
  const [shx2, shy2] = hxf(hx - 40, 490);
  cv.fill(new Path2D().ellipse(shx2, shy2, 4.8, 2.0, hTilt - 0.35, 10), solid("#FF9FAD", 0.68));

  // Primly sealed innocent W-mouth
  cv.stroke(new Path2D().moveTo(hx - 32, 498).quadTo(hx - 14, 516, hx, 494).quadTo(hx + 16, 514, hx + 32, 496).transform(hxf), 4.0, INK);
  cv.stroke(new Path2D().moveTo(hx - 35, 492).quadTo(hx - 38, 500, hx - 29, 504).transform(hxf), 2.8, INK);
  cv.stroke(new Path2D().moveTo(hx + 35, 490).quadTo(hx + 38, 498, hx + 29, 502).transform(hxf), 2.8, INK);

  // Glossy dark button nose + catchlight
  const nose = new Path2D()
    .moveTo(hx - 22, 464).cubicTo(hx - 16, 450, hx + 16, 450, hx + 22, 464)
    .cubicTo(hx + 24, 482, hx + 8, 492, hx, 492).cubicTo(hx - 8, 492, hx - 24, 482, hx - 22, 464)
    .close().transform(hxf);
  cv.fillAndStroke(nose, radial(...hxf(hx - 6, 462), 2, 28, [stop(0, "#594339"), stop(0.45, "#241610"), stop(1, "#120A07")]), 3.0, INK);
  cv.fill(new Path2D().ellipse(hx - 8, 461, 7.5, 4.0, -0.25, 14).transform(hxf), solid("#FFF8EE", 0.78));
  cv.fill(new Path2D().ellipse(hx - 9, 475, 4.0, 2.4, 0.35, 10).transform(hxf), solid("#0A0503"));
  cv.fill(new Path2D().ellipse(hx + 9, 475, 4.0, 2.4, -0.35, 10).transform(hxf), solid("#0A0503"));
  cv.stroke(new Path2D().moveTo(hx, 490).lineTo(hx, 495).transform(hxf), 2.6, INK);

  // VIVID serrated 3-leaf green PARSLEY sprig stuck blatantly to right upper lip!
  const px = hx + 26;
  const py = 502;
  cv.stroke(new Path2D().moveTo(px - 8, py - 4).quadTo(px + 2, py + 4, px + 16, py + 15).transform(hxf), 2.6, hexRGB("#1B5A28"));
  for (const [lx, ly, rx, ry, rot] of [[px + 8, py - 2, 8.2, 5.4, -0.5], [px + 18, py + 6, 8.6, 5.6, 0.25], [px + 8, py + 13, 7.6, 5.0, 1.05]]) {
    cv.fillAndStroke(new Path2D().ellipse(lx, ly, rx, ry, rot, 14).transform(hxf), solid("#2EA046"), 1.8, INK);
    cv.fill(new Path2D().ellipse(lx - 1.6, ly - 1.4, rx * 0.4, ry * 0.34, rot, 10).transform(hxf), solid("#7CD988", 0.78));
  }

  // ---------- HUGE 70%-SCLERA COMEDY EYES (rolled HARD UP-RIGHT, deliberately ignoring turkey!) ----------
  for (const [ex, ey, rx, ry] of [[hx - 34, 418, 22.5, 24.5], [hx + 34, 420, 22, 24]]) {
    cv.fillAndStroke(
      new Path2D().ellipse(ex, ey, rx, ry, 0, 32).transform(hxf),
      radial(...hxf(ex, ey + 2), 4, ry * 1.15, [stop(0, "#FFFFFF"), stop(0.75, "#FCF7EE"), stop(1, "#DDD2C2")]),
      3.4,
      INK,
    );
    // Pupils rolled UP-RIGHT (+9.5, -8.8) -> looking AWAY from the wrecked turkey on the left!
    const ix = ex + 9.5; const iy = ey - 8.8;
    cv.fillAndStroke(
      new Path2D().circle(ix, iy, 10.2, 20).transform(hxf),
      radial(...hxf(ix - 2, iy - 2), 1, 11, [stop(0, "#6E3F1E"), stop(0.55, "#3A1E0D"), stop(1, "#180B04")]),
      1.6,
      INK,
    );
    cv.fill(new Path2D().circle(ix + 0.8, iy - 0.8, 5.6, 16).transform(hxf), solid("#0E0704"));
    cv.fill(new Path2D().circle(ix - 3.0, iy - 3.6, 3.0, 10).transform(hxf), solid("#FFFFFF"));
    cv.fill(new Path2D().circle(ix + 2.8, iy + 2.4, 1.4, 8).transform(hxf), solid("#FFFFFF", 0.9));
  }

  // Asymmetrical worried puppy brows (table-side LEFT brow arched nervously HIGHER!)
  const browL = new Path2D().moveTo(hx - 58, 384).quadTo(hx - 34, 360, hx - 14, 352).transform(hxf);
  const browR = new Path2D().moveTo(hx + 56, 392).quadTo(hx + 34, 380, hx + 16, 368).transform(hxf);
  cv.stroke(browL, 6.4, hexRGB("#784014"));
  cv.stroke(browR, 6.4, hexRGB("#784014"));
  cv.stroke(browL, 2.8, INK);
  cv.stroke(browR, 2.8, INK);

  // Subtle glossy pale-blue COMIC SWEAT DROP hovering at left temple!
  const swx = hx - 88;
  const swy = 398;
  const sweat = new Path2D()
    .moveTo(swx, swy - 16).quadTo(swx + 11, swy + 2, swx, swy + 10)
    .quadTo(swx - 11, swy + 2, swx, swy - 16).close().transform(hxf);
  cv.fillAndStroke(sweat, linear(...hxf(swx - 6, swy - 14), ...hxf(swx + 6, swy + 10), [stop(0, "#EBF7FF"), stop(0.6, "#88CBF5"), stop(1, "#4E92C4")]), 2.0, hexRGB("#2B5270"));
  cv.fill(new Path2D().circle(swx - 2.6, swy + 1.5, 2.2, 8).transform(hxf), solid("#FFFFFF", 0.9));
}

// ============================================================================
// Subtle Finishing Vignette & Compact Adaptive PNG Encoder
// ============================================================================

function drawSoftVignette(cv: Canvas): void {
  const d = cv.data;
  const cx = W * 0.5;
  const cy = H * 0.52;
  const invMax = 1 / Math.hypot(cx, cy);
  for (let y = 0; y < H; y++) {
    const dy = y - cy; const dy2 = dy * dy;
    let idx = y * W * 3;
    for (let x = 0; x < W; x++) {
      const dx = x - cx;
      const dist = Math.sqrt(dx * dx + dy2) * invMax;
      if (dist > 0.62) {
        const k = (dist - 0.62) / 0.38;
        const mul = 1 - k * k * 0.28;
        d[idx] = (d[idx] * mul) | 0;
        d[idx + 1] = (d[idx + 1] * mul) | 0;
        d[idx + 2] = (d[idx + 2] * mul) | 0;
      }
      idx += 3;
    }
  }
}

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 4, "ascii");
  if (data.length > 0) out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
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

function encodePNG(rgb: Uint8Array, width: number, height: number): Buffer {
  if (width !== FINAL_W || height !== FINAL_H) {
    throw new Error(`Invalid dimensions: ${width}x${height}`);
  }
  const stride = width * 3;
  const adaptiveBuf = Buffer.alloc((stride + 1) * height);
  const paethBuf = Buffer.alloc((stride + 1) * height);
  const subBuf = Buffer.alloc((stride + 1) * height);
  const rowCand = [
    new Uint8Array(stride), new Uint8Array(stride), new Uint8Array(stride),
    new Uint8Array(stride), new Uint8Array(stride),
  ];
  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    const prevOff = rowOff - stride;
    let bestFilter = 0;
    let bestScore = Infinity;
    for (let f = 0; f < 5; f++) {
      const dst = rowCand[f];
      let score = 0;
      for (let x = 0; x < stride; x++) {
        const cur = rgb[rowOff + x];
        const a = x >= 3 ? rgb[rowOff + x - 3] : 0;
        const b = y > 0 ? rgb[prevOff + x] : 0;
        const c = y > 0 && x >= 3 ? rgb[prevOff + x - 3] : 0;
        let v = cur;
        if (f === 1) v = (cur - a) & 0xff;
        else if (f === 2) v = (cur - b) & 0xff;
        else if (f === 3) v = (cur - ((a + b) >> 1)) & 0xff;
        else if (f === 4) v = (cur - paethPredictor(a, b, c)) & 0xff;
        dst[x] = v;
        score += v < 128 ? v : 256 - v;
      }
      if (score < bestScore) { bestScore = score; bestFilter = f; }
    }
    const outRow = y * (stride + 1);
    adaptiveBuf[outRow] = bestFilter;
    adaptiveBuf.set(rowCand[bestFilter], outRow + 1);
    paethBuf[outRow] = 4;
    paethBuf.set(rowCand[4], outRow + 1);
    subBuf[outRow] = 1;
    subBuf.set(rowCand[1], outRow + 1);
  }
  const candidates: Buffer[] = [
    zlib.deflateSync(paethBuf, { level: 9, strategy: zlib.constants.Z_FILTERED }),
    zlib.deflateSync(adaptiveBuf, { level: 9, strategy: zlib.constants.Z_DEFAULT_STRATEGY }),
  ];
  let bestCompressed = candidates[0];
  for (let i = 1; i < candidates.length; i++) {
    if (candidates[i].length < bestCompressed.length) bestCompressed = candidates[i];
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const png = Buffer.concat([sig, makeChunk("IHDR", ihdr), makeChunk("IDAT", bestCompressed), makeChunk("IEND", new Uint8Array(0))]);
  if (png.length > MAX_PNG_BYTES) throw new Error(`PNG exceeded 1 MiB limit: ${png.length}`);
  return png;
}

function main(): void {
  const cv = new Canvas();
  drawRoom(cv);
  drawChristmasTree(cv);
  drawChandelier(cv);
  drawTableAndCloth(cv);
  drawToppledPlatterAndTurkey(cv);
  drawCranberryBoatWaterfallAndPuddle(cv);
  drawSpilledSidesAndProps(cv);
  drawCrimeTrail(cv);
  drawGuiltyDog(cv);
  drawDoorwayFrameAndCatchLight(cv);
  drawSoftVignette(cv);

  const finalRGB = cv.downsample2x2();
  const png = encodePNG(finalRGB, FINAL_W, FINAL_H);
  const outputPath = process.env.OUTPUT_PATH || "/output/entry.png";
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, png);
}

main();
