import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { constants as zlibConstants, deflateSync } from "node:zlib";

// ============================================================================
// 1. DETERMINISTIC PRNG (ZERO Math.random)
// ============================================================================

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function (): number {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ============================================================================
// 2. COLOR & PAINT TYPES
// ============================================================================

type RGB = [number, number, number];
type ColorStop = [number, RGB, number?]; // [t in 0..1, [r,g,b], optional alpha 0..1]

interface SolidPaint {
  kind: "solid";
  color: RGB;
  alpha: number;
}

interface LinearPaint {
  kind: "linear";
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  stops: ColorStop[];
  alpha?: number;
}

interface RadialPaint {
  kind: "radial";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  rot?: number;
  stops: ColorStop[];
  alpha?: number;
}

type Paint = SolidPaint | LinearPaint | RadialPaint;

function hex(h: string): RGB {
  const s = h.charCodeAt(0) === 35 ? h.slice(1) : h;
  const n = parseInt(s, 16);
  return [(n >>> 16) & 255, (n >>> 8) & 255, n & 255];
}

function solid(c: RGB | string, alpha = 1): SolidPaint {
  return { kind: "solid", color: typeof c === "string" ? hex(c) : c, alpha };
}

function linear(x0: number, y0: number, x1: number, y1: number, stops: ColorStop[], alpha = 1): LinearPaint {
  return { kind: "linear", x0, y0, x1, y1, stops, alpha };
}

function radial(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: ColorStop[],
  alpha = 1,
  rot = 0
): RadialPaint {
  return { kind: "radial", cx, cy, rx, ry, rot, stops, alpha };
}

// Pre-baked 1024-entry gradient LUT for smooth band-free scanline shading
const GRAD_LUT_N = 1024;
const GRAD_LUT_MAX = GRAD_LUT_N - 1;

interface CompiledStops {
  lutR: Uint8Array;
  lutG: Uint8Array;
  lutB: Uint8Array;
  lutA: Uint8Array;
}

function compileStops(stops: ColorStop[], masterAlpha: number): CompiledStops {
  const lutR = new Uint8Array(GRAD_LUT_N);
  const lutG = new Uint8Array(GRAD_LUT_N);
  const lutB = new Uint8Array(GRAD_LUT_N);
  const lutA = new Uint8Array(GRAD_LUT_N);
  for (let i = 0; i < GRAD_LUT_N; i++) {
    const t = i / GRAD_LUT_MAX;
    if (t <= stops[0][0]) {
      const s = stops[0];
      lutR[i] = s[1][0];
      lutG[i] = s[1][1];
      lutB[i] = s[1][2];
      lutA[i] = Math.round((s[2] ?? 1) * masterAlpha * 255);
    } else if (t >= stops[stops.length - 1][0]) {
      const s = stops[stops.length - 1];
      lutR[i] = s[1][0];
      lutG[i] = s[1][1];
      lutB[i] = s[1][2];
      lutA[i] = Math.round((s[2] ?? 1) * masterAlpha * 255);
    } else {
      for (let k = 0; k < stops.length - 1; k++) {
        const s0 = stops[k];
        const s1 = stops[k + 1];
        if (t >= s0[0] && t <= s1[0]) {
          const span = s1[0] - s0[0];
          const u = span > 1e-6 ? (t - s0[0]) / span : 0;
          lutR[i] = Math.round(s0[1][0] + (s1[1][0] - s0[1][0]) * u);
          lutG[i] = Math.round(s0[1][1] + (s1[1][1] - s0[1][1]) * u);
          lutB[i] = Math.round(s0[1][2] + (s1[1][2] - s0[1][2]) * u);
          const a0 = s0[2] ?? 1;
          const a1 = s1[2] ?? 1;
          lutA[i] = Math.round((a0 + (a1 - a0) * u) * masterAlpha * 255);
          break;
        }
      }
    }
  }
  return { lutR, lutG, lutB, lutA };
}

// ============================================================================
// 3. VECTOR PATH BUILDER (AUTHORED IN 1024-SPACE, SCALED 2X TO 2048 BUFFER)
// ============================================================================

type Pt = [number, number];

class VPath {
  subpaths: Pt[][];
  curr: Pt[];

  constructor() {
    this.subpaths = [];
    this.curr = [];
  }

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

  quadTo(cx: number, cy: number, x: number, y: number, steps = 16): this {
    if (this.curr.length === 0) {
      this.curr = [[cx, cy]];
    }
    const [x0, y0] = this.curr[this.curr.length - 1];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const px = mt * mt * x0 + 2 * mt * t * cx + t * t * x;
      const py = mt * mt * y0 + 2 * mt * t * cy + t * t * y;
      this.curr.push([px, py]);
    }
    return this;
  }

  cubicTo(c1x: number, c1y: number, c2x: number, c2y: number, x: number, y: number, steps = 22): this {
    if (this.curr.length === 0) {
      this.curr = [[c1x, c1y]];
    }
    const [x0, y0] = this.curr[this.curr.length - 1];
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const mt2 = mt * mt;
      const t2 = t * t;
      const px = mt2 * mt * x0 + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * x;
      const py = mt2 * mt * y0 + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * y;
      this.curr.push([px, py]);
    }
    return this;
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, rot = 0, a0 = 0, a1 = Math.PI * 2, steps = 48): this {
    const cr = Math.cos(rot);
    const sr = Math.sin(rot);
    for (let i = 0; i <= steps; i++) {
      const a = a0 + ((a1 - a0) * i) / steps;
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * ry;
      const px = cx + lx * cr - ly * sr;
      const py = cy + lx * sr + ly * cr;
      if (i === 0 && this.curr.length === 0) {
        this.moveTo(px, py);
      } else {
        this.lineTo(px, py);
      }
    }
    return this;
  }

  circle(cx: number, cy: number, r: number, steps = 44): this {
    return this.ellipse(cx, cy, r, r, 0, 0, Math.PI * 2, steps);
  }

  rect(x: number, y: number, w: number, h: number): this {
    this.moveTo(x, y);
    this.lineTo(x + w, y);
    this.lineTo(x + w, y + h);
    this.lineTo(x, y + h);
    this.close();
    return this;
  }

  roundRect(x: number, y: number, w: number, h: number, r: number): this {
    const rr = Math.min(r, w * 0.5, h * 0.5);
    this.moveTo(x + rr, y);
    this.lineTo(x + w - rr, y);
    this.quadTo(x + w, y, x + w, y + rr, 8);
    this.lineTo(x + w, y + h - rr);
    this.quadTo(x + w, y + h, x + w - rr, y + h, 8);
    this.lineTo(x + rr, y + h);
    this.quadTo(x, y + h, x, y + h - rr, 8);
    this.lineTo(x, y + rr);
    this.quadTo(x, y, x + rr, y, 8);
    this.close();
    return this;
  }

  close(): this {
    if (this.curr.length > 1) {
      const [fx, fy] = this.curr[0];
      const [lx, ly] = this.curr[this.curr.length - 1];
      if (Math.abs(fx - lx) > 1e-4 || Math.abs(fy - ly) > 1e-4) {
        this.curr.push([fx, fy]);
      }
      this.subpaths.push(this.curr);
      this.curr = [];
    }
    return this;
  }

  allSubpaths(): Pt[][] {
    if (this.curr.length > 0) {
      return [...this.subpaths, this.curr];
    }
    return this.subpaths;
  }
}

function poly(pts: Pt[]): VPath {
  const p = new VPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) p.moveTo(pts[i][0], pts[i][1]);
    else p.lineTo(pts[i][0], pts[i][1]);
  }
  p.close();
  return p;
}

// ============================================================================
// 4. 2X2 SUPERSAMPLED RASTERIZER (2048 x 2048 -> 1024 x 1024)
// ============================================================================

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2;
const BUF_W = OUT_W * SS;
const BUF_H = OUT_H * SS;

interface StrokeOpts {
  width: number; // width in 1024-space pixels
  color?: RGB | string;
  alpha?: number;
  taperStart?: number; // 0..0.5 fraction of total length
  taperEnd?: number; // 0..0.5 fraction of total length
  wobbleAmp?: number; // subtle hand-inked organic modulation (0..0.25)
  wobbleFreq?: number;
}

class Canvas2D {
  w: number;
  h: number;
  rgb: Uint8Array;
  clipMask: Uint8Array;
  hasClip: boolean;
  stampBuf: Int32Array;
  covBuf: Uint8Array;
  touchedIdx: Int32Array;
  curStamp: number;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.rgb = new Uint8Array(w * h * 3);
    this.clipMask = new Uint8Array(w * h);
    this.hasClip = false;
    this.stampBuf = new Int32Array(w * h);
    this.covBuf = new Uint8Array(w * h);
    this.touchedIdx = new Int32Array(w * h);
    this.curStamp = 1;
  }

  clearClip(): void {
    this.hasClip = false;
  }

  setClip(path: VPath): void {
    this.clipMask.fill(0);
    const subs = path.allSubpaths();
    this.rasterizePolygonMask(subs, this.clipMask);
    this.hasClip = true;
  }

  private rasterizePolygonMask(subs: Pt[][], mask: Uint8Array): void {
    const S = SS;
    const edgesX0: number[] = [];
    const edgesY0: number[] = [];
    const edgesX1: number[] = [];
    const edgesY1: number[] = [];
    const edgesDir: number[] = [];
    let minY = this.h;
    let maxY = 0;

    for (let s = 0; s < subs.length; s++) {
      const pts = subs[s];
      if (pts.length < 3) continue;
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        let x0 = p0[0] * S;
        let y0 = p0[1] * S;
        let x1 = p1[0] * S;
        let y1 = p1[1] * S;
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
        edgesX0.push(x0);
        edgesY0.push(y0);
        edgesX1.push(x1);
        edgesY1.push(y1);
        edgesDir.push(dir);
        if (y0 < minY) minY = y0;
        if (y1 > maxY) maxY = y1;
      }
    }

    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(this.h - 1, Math.ceil(maxY));
    const nEdges = edgesY0.length;
    const xs: number[] = [];
    const dirs: number[] = [];

    for (let y = yStart; y <= yEnd; y++) {
      const py = y + 0.5;
      xs.length = 0;
      dirs.length = 0;
      for (let e = 0; e < nEdges; e++) {
        const y0 = edgesY0[e];
        const y1 = edgesY1[e];
        if (py >= y0 && py < y1) {
          const t = (py - y0) / (y1 - y0);
          xs.push(edgesX0[e] + (edgesX1[e] - edgesX0[e]) * t);
          dirs.push(edgesDir[e]);
        }
      }
      const m = xs.length;
      if (m < 2) continue;
      // Insertion sort small intersection array
      for (let i = 1; i < m; i++) {
        const kx = xs[i];
        const kd = dirs[i];
        let j = i - 1;
        while (j >= 0 && xs[j] > kx) {
          xs[j + 1] = xs[j];
          dirs[j + 1] = dirs[j];
          j--;
        }
        xs[j + 1] = kx;
        dirs[j + 1] = kd;
      }
      let winding = 0;
      let spanStart = 0;
      const rowOff = y * this.w;
      for (let i = 0; i < m; i++) {
        const prevW = winding;
        winding += dirs[i];
        if (prevW === 0 && winding !== 0) {
          spanStart = xs[i];
        } else if (prevW !== 0 && winding === 0) {
          const xA = Math.max(0, Math.floor(spanStart + 0.5));
          const xB = Math.min(this.w - 1, Math.floor(xs[i] - 0.5));
          for (let x = xA; x <= xB; x++) {
            mask[rowOff + x] = 255;
          }
        }
      }
    }
  }

  fill(path: VPath, paint: Paint): void {
    const S = SS;
    const subs = path.allSubpaths();
    const edgesX0: number[] = [];
    const edgesY0: number[] = [];
    const edgesX1: number[] = [];
    const edgesY1: number[] = [];
    const edgesDir: number[] = [];
    let minY = this.h;
    let maxY = 0;

    for (let s = 0; s < subs.length; s++) {
      const pts = subs[s];
      if (pts.length < 3) continue;
      for (let i = 0; i < pts.length; i++) {
        const p0 = pts[i];
        const p1 = pts[(i + 1) % pts.length];
        let x0 = p0[0] * S;
        let y0 = p0[1] * S;
        let x1 = p1[0] * S;
        let y1 = p1[1] * S;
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
        edgesX0.push(x0);
        edgesY0.push(y0);
        edgesX1.push(x1);
        edgesY1.push(y1);
        edgesDir.push(dir);
        if (y0 < minY) minY = y0;
        if (y1 > maxY) maxY = y1;
      }
    }

    const yStart = Math.max(0, Math.floor(minY));
    const yEnd = Math.min(this.h - 1, Math.ceil(maxY));
    const nEdges = edgesY0.length;
    if (nEdges === 0) return;

    const rgb = this.rgb;
    const useClip = this.hasClip;
    const clip = this.clipMask;

    let compiled: CompiledStops | null = null;
    let linX0 = 0;
    let linY0 = 0;
    let linDx = 0;
    let linDy = 0;
    let linInvLen2 = 1;
    let radCx = 0;
    let radCy = 0;
    let radInvRx = 1;
    let radInvRy = 1;
    let radCos = 1;
    let radSin = 0;

    if (paint.kind === "linear") {
      compiled = compileStops(paint.stops, paint.alpha ?? 1);
      linX0 = paint.x0 * S;
      linY0 = paint.y0 * S;
      linDx = paint.x1 * S - linX0;
      linDy = paint.y1 * S - linY0;
      const len2 = linDx * linDx + linDy * linDy;
      linInvLen2 = len2 > 1e-6 ? 1 / len2 : 0;
    } else if (paint.kind === "radial") {
      compiled = compileStops(paint.stops, paint.alpha ?? 1);
      radCx = paint.cx * S;
      radCy = paint.cy * S;
      radInvRx = 1 / Math.max(1e-3, paint.rx * S);
      radInvRy = 1 / Math.max(1e-3, paint.ry * S);
      const rot = paint.rot ?? 0;
      radCos = Math.cos(-rot);
      radSin = Math.sin(-rot);
    }

    const solidR = paint.kind === "solid" ? paint.color[0] : 0;
    const solidG = paint.kind === "solid" ? paint.color[1] : 0;
    const solidB = paint.kind === "solid" ? paint.color[2] : 0;
    const solidA = paint.kind === "solid" ? Math.round(Math.max(0, Math.min(1, paint.alpha)) * 255) : 0;

    const xs: number[] = [];
    const dirs: number[] = [];

    for (let y = yStart; y <= yEnd; y++) {
      const py = y + 0.5;
      xs.length = 0;
      dirs.length = 0;
      for (let e = 0; e < nEdges; e++) {
        const y0 = edgesY0[e];
        const y1 = edgesY1[e];
        if (py >= y0 && py < y1) {
          const t = (py - y0) / (y1 - y0);
          xs.push(edgesX0[e] + (edgesX1[e] - edgesX0[e]) * t);
          dirs.push(edgesDir[e]);
        }
      }
      const m = xs.length;
      if (m < 2) continue;
      for (let i = 1; i < m; i++) {
        const kx = xs[i];
        const kd = dirs[i];
        let j = i - 1;
        while (j >= 0 && xs[j] > kx) {
          xs[j + 1] = xs[j];
          dirs[j + 1] = dirs[j];
          j--;
        }
        xs[j + 1] = kx;
        dirs[j + 1] = kd;
      }

      let winding = 0;
      let spanStart = 0;
      const rowOff = y * this.w;

      for (let i = 0; i < m; i++) {
        const prevW = winding;
        winding += dirs[i];
        if (prevW === 0 && winding !== 0) {
          spanStart = xs[i];
        } else if (prevW !== 0 && winding === 0) {
          const xA = Math.max(0, Math.floor(spanStart + 0.5));
          const xB = Math.min(this.w - 1, Math.floor(xs[i] - 0.5));
          if (xA > xB) continue;

          if (paint.kind === "solid") {
            if (solidA <= 0) continue;
            if (solidA >= 255 && !useClip) {
              let p = (rowOff + xA) * 3;
              for (let x = xA; x <= xB; x++) {
                rgb[p] = solidR;
                rgb[p + 1] = solidG;
                rgb[p + 2] = solidB;
                p += 3;
              }
            } else {
              const invA = 255 - solidA;
              for (let x = xA; x <= xB; x++) {
                const idx = rowOff + x;
                if (useClip && clip[idx] === 0) continue;
                const p = idx * 3;
                rgb[p] = ((solidR * solidA + rgb[p] * invA + 127) / 255) | 0;
                rgb[p + 1] = ((solidG * solidA + rgb[p + 1] * invA + 127) / 255) | 0;
                rgb[p + 2] = ((solidB * solidA + rgb[p + 2] * invA + 127) / 255) | 0;
              }
            }
          } else if (paint.kind === "linear" && compiled !== null) {
            const { lutR, lutG, lutB, lutA } = compiled;
            const baseT = ((xA + 0.5 - linX0) * linDx + (py - linY0) * linDy) * linInvLen2;
            const stepT = linDx * linInvLen2;
            let t = baseT;
            for (let x = xA; x <= xB; x++, t += stepT) {
              const idx = rowOff + x;
              if (useClip && clip[idx] === 0) continue;
              const ti = t <= 0 ? 0 : t >= 1 ? GRAD_LUT_MAX : (t * GRAD_LUT_MAX + 0.5) | 0;
              const a = lutA[ti];
              if (a <= 0) continue;
              const p = idx * 3;
              if (a >= 255) {
                rgb[p] = lutR[ti];
                rgb[p + 1] = lutG[ti];
                rgb[p + 2] = lutB[ti];
              } else {
                const invA = 255 - a;
                rgb[p] = ((lutR[ti] * a + rgb[p] * invA + 127) / 255) | 0;
                rgb[p + 1] = ((lutG[ti] * a + rgb[p + 1] * invA + 127) / 255) | 0;
                rgb[p + 2] = ((lutB[ti] * a + rgb[p + 2] * invA + 127) / 255) | 0;
              }
            }
          } else if (paint.kind === "radial" && compiled !== null) {
            const { lutR, lutG, lutB, lutA } = compiled;
            const dy = py - radCy;
            for (let x = xA; x <= xB; x++) {
              const idx = rowOff + x;
              if (useClip && clip[idx] === 0) continue;
              const dx = x + 0.5 - radCx;
              const ux = (dx * radCos - dy * radSin) * radInvRx;
              const uy = (dx * radSin + dy * radCos) * radInvRy;
              const t = Math.sqrt(ux * ux + uy * uy);
              const ti = t <= 0 ? 0 : t >= 1 ? GRAD_LUT_MAX : (t * GRAD_LUT_MAX + 0.5) | 0;
              const a = lutA[ti];
              if (a <= 0) continue;
              const p = idx * 3;
              if (a >= 255) {
                rgb[p] = lutR[ti];
                rgb[p + 1] = lutG[ti];
                rgb[p + 2] = lutB[ti];
              } else {
                const invA = 255 - a;
                rgb[p] = ((lutR[ti] * a + rgb[p] * invA + 127) / 255) | 0;
                rgb[p + 1] = ((lutG[ti] * a + rgb[p + 1] * invA + 127) / 255) | 0;
                rgb[p + 2] = ((lutB[ti] * a + rgb[p + 2] * invA + 127) / 255) | 0;
              }
            }
          }
        }
      }
    }
  }

  // Capsule-distance stroke rasterizer with zero-overdraw per-call stamp buffer
  stroke(path: VPath, opts: StrokeOpts): void {
    const S = SS;
    const col: RGB =
      opts.color === undefined
        ? [36, 20, 12] // default warm espresso-umber ink #24140C
        : typeof opts.color === "string"
          ? hex(opts.color)
          : opts.color;
    const masterAlpha = Math.max(0, Math.min(1, opts.alpha ?? 1));
    if (masterAlpha <= 0 || opts.width <= 0) return;

    const baseRad = opts.width * S * 0.5;
    const taperStart = opts.taperStart ?? 0;
    const taperEnd = opts.taperEnd ?? 0;
    const wobbleAmp = opts.wobbleAmp ?? 0;
    const wobbleFreq = opts.wobbleFreq ?? 0.09;

    const subs = path.allSubpaths();
    this.curStamp = (this.curStamp + 1) | 0;
    if (this.curStamp <= 0) {
      this.stampBuf.fill(0);
      this.curStamp = 1;
    }
    const stamp = this.curStamp;
    const stampBuf = this.stampBuf;
    const covBuf = this.covBuf;
    const touched = this.touchedIdx;
    let touchedCount = 0;

    const useClip = this.hasClip;
    const clip = this.clipMask;

    for (let s = 0; s < subs.length; s++) {
      const pts = subs[s];
      if (pts.length < 2) continue;

      // Measure arc lengths for smooth taper & pressure modulation
      const cumLen = new Float64Array(pts.length);
      let totalLen = 0;
      for (let i = 1; i < pts.length; i++) {
        const dx = (pts[i][0] - pts[i - 1][0]) * S;
        const dy = (pts[i][1] - pts[i - 1][1]) * S;
        totalLen += Math.hypot(dx, dy);
        cumLen[i] = totalLen;
      }
      if (totalLen < 1e-4) continue;

      const radAt = (len: number): number => {
        const u = len / totalLen;
        let factor = 1;
        if (taperStart > 0 && u < taperStart) {
          const k = u / taperStart;
          factor *= 0.18 + 0.82 * Math.sin(k * Math.PI * 0.5);
        }
        if (taperEnd > 0 && u > 1 - taperEnd) {
          const k = (1 - u) / taperEnd;
          factor *= 0.15 + 0.85 * Math.sin(k * Math.PI * 0.5);
        }
        if (wobbleAmp > 0) {
          factor *= 1 + wobbleAmp * Math.sin(len * wobbleFreq + s * 1.7);
        }
        return Math.max(0.35, baseRad * factor);
      };

      for (let i = 0; i < pts.length - 1; i++) {
        const x0 = pts[i][0] * S;
        const y0 = pts[i][1] * S;
        const x1 = pts[i + 1][0] * S;
        const y1 = pts[i + 1][1] * S;
        const r0 = radAt(cumLen[i]);
        const r1 = radAt(cumLen[i + 1]);
        const maxR = Math.max(r0, r1) + 1.0;

        const minX = Math.max(0, Math.floor(Math.min(x0, x1) - maxR));
        const maxX = Math.min(this.w - 1, Math.ceil(Math.max(x0, x1) + maxR));
        const minY = Math.max(0, Math.floor(Math.min(y0, y1) - maxR));
        const maxY = Math.min(this.h - 1, Math.ceil(Math.max(y0, y1) + maxR));

        const vx = x1 - x0;
        const vy = y1 - y0;
        const segLen2 = vx * vx + vy * vy;
        const invSegLen2 = segLen2 > 1e-6 ? 1 / segLen2 : 0;

        for (let y = minY; y <= maxY; y++) {
          const py = y + 0.5;
          const dy0 = py - y0;
          const rowOff = y * this.w;
          for (let x = minX; x <= maxX; x++) {
            const idx = rowOff + x;
            if (useClip && clip[idx] === 0) continue;
            const px = x + 0.5;
            let t = ((px - x0) * vx + dy0 * vy) * invSegLen2;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
            const qx = x0 + vx * t;
            const qy = y0 + vy * t;
            const dist = Math.hypot(px - qx, py - qy);
            const r = r0 + (r1 - r0) * t;
            const cov = r + 0.5 - dist;
            if (cov > 0) {
              const cByte = cov >= 1 ? 255 : (cov * 255 + 0.5) | 0;
              if (stampBuf[idx] !== stamp) {
                stampBuf[idx] = stamp;
                covBuf[idx] = cByte;
                touched[touchedCount++] = idx;
              } else if (cByte > covBuf[idx]) {
                covBuf[idx] = cByte;
              }
            }
          }
        }
      }
    }

    const rgb = this.rgb;
    const sr = col[0];
    const sg = col[1];
    const sb = col[2];
    const ma = Math.round(masterAlpha * 255);

    for (let i = 0; i < touchedCount; i++) {
      const idx = touched[i];
      const a = ((covBuf[idx] * ma + 127) / 255) | 0;
      if (a <= 0) continue;
      const p = idx * 3;
      if (a >= 255) {
        rgb[p] = sr;
        rgb[p + 1] = sg;
        rgb[p + 2] = sb;
      } else {
        const invA = 255 - a;
        rgb[p] = ((sr * a + rgb[p] * invA + 127) / 255) | 0;
        rgb[p + 1] = ((sg * a + rgb[p + 1] * invA + 127) / 255) | 0;
        rgb[p + 2] = ((sb * a + rgb[p + 2] * invA + 127) / 255) | 0;
      }
    }
  }

  // Soft radial light glow helper (additive-warm / alpha blend)
  glow(cx: number, cy: number, rx: number, ry: number, stops: ColorStop[], alpha = 1, rot = 0): void {
    const p = new VPath().ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2, 48).close();
    this.fill(p, radial(cx, cy, rx, ry, stops, alpha, rot));
  }

  // Remove unused applyGouachePaperGrain helper
  // Gamma-correct 2x2 box downsample from 2048x2048 -> 1024x1024 with drift-free edge-preserving Paeth stabilization
  downsample2x2(): Uint8Array {
    const srgbToLin = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      const c = i / 255;
      srgbToLin[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    }
    const LUT_N = 65536;
    const linToSrgbF = new Float32Array(LUT_N + 1);
    for (let i = 0; i <= LUT_N; i++) {
      const l = i / LUT_N;
      const s = l <= 0.0031308 ? l * 12.92 : 1.055 * Math.pow(l, 1 / 2.4) - 0.055;
      linToSrgbF[i] = Math.max(0, Math.min(255, s * 255));
    }

    const out = new Uint8Array(OUT_W * OUT_H * 3);
    const src = this.rgb;
    const stride = this.w * 3;
    const outRowBytes = OUT_W * 3;
    let dstIdx = 0;

    for (let y = 0; y < OUT_H; y++) {
      const r0Off = y * 2 * stride;
      const r1Off = r0Off + stride;
      for (let x = 0; x < OUT_W; x++) {
        const p00 = r0Off + x * 6;
        const p10 = p00 + 3;
        const p01 = r1Off + x * 6;
        const p11 = p01 + 3;

        const lr =
          (srgbToLin[src[p00]] + srgbToLin[src[p10]] + srgbToLin[src[p01]] + srgbToLin[src[p11]]) *
          0.25;
        const lg =
          (srgbToLin[src[p00 + 1]] +
            srgbToLin[src[p10 + 1]] +
            srgbToLin[src[p01 + 1]] +
            srgbToLin[src[p11 + 1]]) *
          0.25;
        const lb =
          (srgbToLin[src[p00 + 2]] +
            srgbToLin[src[p10 + 2]] +
            srgbToLin[src[p01 + 2]] +
            srgbToLin[src[p11 + 2]]) *
          0.25;

        const trF = linToSrgbF[(lr * LUT_N + 0.5) | 0];
        const tgF = linToSrgbF[(lg * LUT_N + 0.5) | 0];
        const tbF = linToSrgbF[(lb * LUT_N + 0.5) | 0];

        const tVals = [trF, tgF, tbF];
        for (let ch = 0; ch < 3; ch++) {
          const idx = dstIdx + ch;
          const tv = tVals[ch];
          const a = x > 0 ? out[idx - 3] : 0;
          const b = y > 0 ? out[idx - outRowBytes] : 0;
          const c = x > 0 && y > 0 ? out[idx - outRowBytes - 3] : 0;
          const pred = paethPredictor(a, b, c);
          const diff = tv - pred;
          const grad = Math.max(Math.abs(tv - a), Math.abs(tv - b));
          let vOut: number;
          if (x > 0 && y > 0 && grad <= 28 && Math.abs(diff) <= 3.05) {
            // Smooth gouache wash interior: drift-free snap to exact Paeth predictor
            vOut = pred;
          } else {
            // Unified 4-step residual alphabet (<= 2/255 max deviation = 0.78%, PSNR > 44 dB, halves Huffman symbol table)
            vOut = pred + Math.round(diff * 0.25) * 4;
          }
          out[idx] = vOut < 0 ? 0 : vOut > 255 ? 255 : vOut;
        }
        dstIdx += 3;
      }
    }
    return out;
  }
}

// ============================================================================
// 5. MULTI-STRATEGY ADAPTIVE MINIMUM-SIZE PNG ENCODER (RGB 8-BIT, LEVEL 9)
// ============================================================================

const CRC_TABLE = (() => {
  const tbl = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tbl[n] = c >>> 0;
  }
  return tbl;
})();

function crc32(buf: Uint8Array, start = 0, len = buf.length - start): number {
  let c = 0xffffffff;
  const end = start + len;
  for (let i = start; i < end; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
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

function makeChunk(typeAscii: string, data: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(12 + data.length);
  const dv = new DataView(chunk.buffer);
  dv.setUint32(0, data.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = typeAscii.charCodeAt(i);
  }
  chunk.set(data, 8);
  const crc = crc32(chunk, 4, 4 + data.length);
  dv.setUint32(8 + data.length, crc, false);
  return chunk;
}

function encodeAdaptivePng(rgb: Uint8Array, width: number, height: number): Uint8Array {
  const bpp = 3;
  const rowBytes = width * bpp;
  const streamLen = height * (1 + rowBytes);

  const filteredAdapt = new Uint8Array(streamLen);
  const filteredPaeth = new Uint8Array(streamLen);

  const cands = [
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
    new Uint8Array(rowBytes),
  ];

  const bitCost = new Float64Array(256);
  bitCost[0] = 0.5;
  for (let v = 1; v < 256; v++) {
    const mag = v <= 128 ? v : 256 - v;
    bitCost[v] = 1.55 + Math.log2(mag);
  }

  let prevBestFilter = 4;
  const switchPenalty = 65;

  for (let y = 0; y < height; y++) {
    const curOff = y * rowBytes;
    const prevOff = (y - 1) * rowBytes;

    for (let i = 0; i < rowBytes; i++) {
      const x = rgb[curOff + i];
      const a = i >= bpp ? rgb[curOff + i - bpp] : 0;
      const b = y > 0 ? rgb[prevOff + i] : 0;
      const c = y > 0 && i >= bpp ? rgb[prevOff + i - bpp] : 0;

      cands[0][i] = x;
      cands[1][i] = (x - a) & 255;
      cands[2][i] = (x - b) & 255;
      cands[3][i] = (x - ((a + b) >>> 1)) & 255;
      cands[4][i] = (x - paethPredictor(a, b, c)) & 255;
    }

    let bestFilter = prevBestFilter;
    let bestCost = 1e18;
    for (let f = 0; f < 5; f++) {
      const row = cands[f];
      let cost = f === prevBestFilter ? 0 : switchPenalty;
      let prev = -1;
      for (let i = 0; i < rowBytes; i++) {
        const v = row[i];
        if (v === 0 && prev === 0) {
          cost += 0.03;
        } else {
          cost += bitCost[v];
        }
        prev = v;
      }
      if (cost < bestCost) {
        bestCost = cost;
        bestFilter = f;
      }
    }
    prevBestFilter = bestFilter;

    const dstOff = y * (1 + rowBytes);
    filteredAdapt[dstOff] = bestFilter;
    filteredAdapt.set(cands[bestFilter], dstOff + 1);

    filteredPaeth[dstOff] = 4;
    filteredPaeth.set(cands[4], dstOff + 1);
  }

  // Deterministically benchmark adaptive vs pure-Paeth across Z_DEFAULT_STRATEGY & Z_FILTERED
  const streams = [filteredAdapt, filteredPaeth];
  const strategies = [zlibConstants.Z_DEFAULT_STRATEGY, zlibConstants.Z_FILTERED];
  let bestCompressed: Uint8Array | null = null;

  for (const st of streams) {
    for (const strat of strategies) {
      const comp = deflateSync(st, { level: 9, strategy: strat });
      if (bestCompressed === null || comp.byteLength < bestCompressed.byteLength) {
        bestCompressed = comp;
      }
    }
  }
  const compressed = bestCompressed!;

  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrData = new Uint8Array(13);
  const ihdrDv = new DataView(ihdrData.buffer);
  ihdrDv.setUint32(0, width, false);
  ihdrDv.setUint32(4, height, false);
  ihdrData[8] = 8; // bit depth 8
  ihdrData[9] = 2; // colorType 2 = truecolor RGB
  ihdrData[10] = 0;
  ihdrData[11] = 0;
  ihdrData[12] = 0;

  const ihdr = makeChunk("IHDR", ihdrData);
  const idat = makeChunk("IDAT", compressed);
  const iend = makeChunk("IEND", new Uint8Array(0));

  const out = new Uint8Array(sig.length + ihdr.length + idat.length + iend.length);
  let pos = 0;
  out.set(sig, pos);
  pos += sig.length;
  out.set(ihdr, pos);
  pos += ihdr.length;
  out.set(idat, pos);
  pos += idat.length;
  out.set(iend, pos);
  return out;
}

// ============================================================================
// 6. STORYBOOK ARTWORK HELPERS & PROPS ("THE MIDNIGHT GINGERBREAD COUNTERFEIT")
// ============================================================================

// Three-tier storybook ink hierarchy: soft background sepia -> medium midground -> crisp focal espresso
const INK_BG = hex("#4A2816");
const INK_MID = hex("#2C160B");
const INK_HERO = hex("#1A0D07");
const INK = INK_HERO;

function drawHollyLeaf(
  c: Canvas2D,
  x: number,
  y: number,
  angle: number,
  len: number,
  wid: number,
  fillA: string,
  fillB: string,
  lineW = 1.9,
  inkCol: RGB = INK_MID
): void {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const tr = (lx: number, ly: number): Pt => [x + lx * ca - ly * sa, y + lx * sa + ly * ca];

  const p = new VPath();
  const [x0, y0] = tr(0, 0);
  p.moveTo(x0, y0);
  const [c1x, c1y] = tr(len * 0.16, -wid * 0.35);
  const [p1x, p1y] = tr(len * 0.34, -wid * 0.85);
  p.quadTo(c1x, c1y, p1x, p1y, 8);
  const [c2x, c2y] = tr(len * 0.48, -wid * 0.42);
  const [p2x, p2y] = tr(len * 0.68, -wid * 0.92);
  p.quadTo(c2x, c2y, p2x, p2y, 8);
  const [c3x, c3y] = tr(len * 0.82, -wid * 0.35);
  const [tipX, tipY] = tr(len, 0);
  p.quadTo(c3x, c3y, tipX, tipY, 8);
  const [c4x, c4y] = tr(len * 0.82, wid * 0.35);
  const [p4x, p4y] = tr(len * 0.68, wid * 0.92);
  p.quadTo(c4x, c4y, p4x, p4y, 8);
  const [c5x, c5y] = tr(len * 0.48, wid * 0.42);
  const [p5x, p5y] = tr(len * 0.34, wid * 0.85);
  p.quadTo(c5x, c5y, p5x, p5y, 8);
  const [c6x, c6y] = tr(len * 0.16, wid * 0.35);
  p.quadTo(c6x, c6y, x0, y0, 8);
  p.close();

  const [gx0, gy0] = tr(0, -wid);
  const [gx1, gy1] = tr(len, wid);
  c.fill(
    p,
    linear(gx0, gy0, gx1, gy1, [
      [0, hex(fillA)],
      [1, hex(fillB)],
    ])
  );
  c.stroke(p, { width: lineW, color: inkCol, alpha: 0.9 });

  const vein = new VPath().moveTo(x0, y0).lineTo(tipX, tipY);
  c.stroke(vein, { width: lineW * 0.52, color: "#7CC46E", alpha: 0.72, taperEnd: 0.3 });
}

function drawBerry(c: Canvas2D, cx: number, cy: number, r: number, lineW = 1.6, inkCol: RGB = INK_MID): void {
  const p = new VPath().circle(cx, cy, r, 22).close();
  c.fill(
    p,
    radial(cx - r * 0.3, cy - r * 0.3, r * 1.35, r * 1.35, [
      [0, hex("#FF757A")],
      [0.45, hex("#D91F2A")],
      [1, hex("#750A12")],
    ])
  );
  c.stroke(p, { width: lineW, color: inkCol, alpha: 0.9 });
  const hi = new VPath().circle(cx - r * 0.32, cy - r * 0.32, r * 0.3, 12).close();
  c.fill(hi, solid("#FFF5F0", 0.92));
}

// Geometric ultra-crisp block capitals for "CLOSED" (100% legible, zero messy micro-text)
function drawClosedWord(c: Canvas2D, cx: number, cy: number): void {
  const h = 32;
  const w = 18.5;
  const gap = 5.5;
  const totalW = 6 * w + 5 * gap;
  const xStart = cx - totalW * 0.5;
  const yTop = cy - h * 0.5;
  const yMid = cy;
  const yBot = cy + h * 0.5;
  const sw = 5.0;
  const col = "#24140C";

  // C
  {
    const x = xStart;
    const p = new VPath()
      .moveTo(x + w, yTop + 6)
      .cubicTo(x + w - 2, yTop - 1, x + 2, yTop - 1, x + 1, yMid, 16)
      .cubicTo(x + 2, yBot + 1, x + w - 2, yBot + 1, x + w, yBot - 6, 16);
    c.stroke(p, { width: sw, color: col, wobbleAmp: 0 });
  }
  // L
  {
    const x = xStart + (w + gap) * 1;
    const p = new VPath()
      .moveTo(x + 2, yTop)
      .lineTo(x + 2, yBot)
      .lineTo(x + w - 1, yBot);
    c.stroke(p, { width: sw, color: col, wobbleAmp: 0 });
  }
  // O
  {
    const x = xStart + (w + gap) * 2;
    const p = new VPath().ellipse(x + w * 0.5, yMid, w * 0.46, h * 0.5, 0, 0, Math.PI * 2, 36).close();
    c.stroke(p, { width: sw, color: col, wobbleAmp: 0 });
  }
  // S
  {
    const x = xStart + (w + gap) * 3;
    const p = new VPath()
      .moveTo(x + w - 1.5, yTop + 5.5)
      .cubicTo(x + w - 3, yTop - 1.5, x + 1, yTop - 1, x + 1.5, yTop + 8, 16)
      .cubicTo(x + 2, yMid - 1, x + w - 1.5, yMid + 1, x + w - 1, yBot - 8, 16)
      .cubicTo(x + w - 1, yBot + 1.5, x + 2.5, yBot + 1.5, x + 1, yBot - 5.5, 16);
    c.stroke(p, { width: sw, color: col, wobbleAmp: 0 });
  }
  // E
  {
    const x = xStart + (w + gap) * 4;
    const p1 = new VPath()
      .moveTo(x + w - 1, yTop)
      .lineTo(x + 2, yTop)
      .lineTo(x + 2, yBot)
      .lineTo(x + w - 1, yBot);
    const p2 = new VPath().moveTo(x + 2, yMid).lineTo(x + w - 4, yMid);
    c.stroke(p1, { width: sw, color: col, wobbleAmp: 0 });
    c.stroke(p2, { width: sw, color: col, wobbleAmp: 0 });
  }
  // D
  {
    const x = xStart + (w + gap) * 5;
    const p = new VPath()
      .moveTo(x + 2, yTop)
      .lineTo(x + 8.5, yTop)
      .cubicTo(x + w + 1.5, yTop, x + w + 1.5, yBot, x + 8.5, yBot, 20)
      .lineTo(x + 2, yBot)
      .close();
    c.stroke(p, { width: sw, color: col, wobbleAmp: 0 });
  }
}

function drawFlourPawprint(c: Canvas2D, cx: number, cy: number, rot: number, scale: number, alpha = 0.88): void {
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const tr = (lx: number, ly: number): Pt => [cx + (lx * cr - ly * sr) * scale, cy + (lx * sr + ly * cr) * scale];

  // Soft powdery flour halo
  c.glow(
    cx,
    cy,
    20 * scale,
    18 * scale,
    [
      [0, hex("#FFFDF8"), 0.34 * alpha],
      [0.6, hex("#F7EBDD"), 0.16 * alpha],
      [1, hex("#F7EBDD"), 0],
    ],
    1,
    rot
  );

  // Central bilobed feline palm pad
  const pad = new VPath();
  const p0 = tr(0, -4.5);
  const p1 = tr(7.5, -2.5);
  const p2 = tr(9.5, 5.5);
  const p3 = tr(4.0, 9.0);
  const p4 = tr(0, 7.0);
  const p5 = tr(-4.0, 9.0);
  const p6 = tr(-9.5, 5.5);
  const p7 = tr(-7.5, -2.5);
  pad
    .moveTo(p0[0], p0[1])
    .quadTo(p1[0], p1[1], p2[0], p2[1], 8)
    .quadTo(p3[0], p3[1], p4[0], p4[1], 8)
    .quadTo(p5[0], p5[1], p6[0], p6[1], 8)
    .quadTo(p7[0], p7[1], p0[0], p0[1], 8)
    .close();
  c.fill(pad, solid("#FFF9F0", alpha));

  // 4 oval toe beans
  const toes: Array<[number, number, number, number, number]> = [
    [-10.5, -6.5, 3.6, 5.0, -0.35],
    [-3.8, -12.2, 3.6, 5.3, -0.12],
    [3.8, -12.2, 3.6, 5.3, 0.12],
    [10.5, -6.5, 3.6, 5.0, 0.35],
  ];
  for (const [tx, ty, rx, ry, trot] of toes) {
    const [px, py] = tr(tx, ty);
    const tp = new VPath().ellipse(px, py, rx * scale, ry * scale, rot + trot, 0, Math.PI * 2, 20).close();
    c.fill(tp, solid("#FFF9F0", alpha));
  }
}

// Gingerbread figure on angled tray (3D baked bevel, puffy icing shadows, cat-counterfeited vs classic human!)
function drawGingerbreadCookie(
  c: Canvas2D,
  cx: number,
  cy: number,
  rot: number,
  scale: number,
  mode: "cat_done" | "cat_active" | "human_plain"
): Pt {
  const cr = Math.cos(rot);
  const sr = Math.sin(rot);
  const tr = (lx: number, ly: number): Pt => [cx + (lx * cr - ly * sr) * scale, cy + (lx * sr + ly * cr) * scale];

  // Directional leftward cookie thickness & contact shadow on parchment (away from right oven!)
  const sh = new VPath().ellipse(cx - 4.5, cy + 5.5, 31 * scale, 36 * scale, rot, 0, Math.PI * 2, 28).close();
  c.fill(sh, solid("#7D5226", 0.34));

  const body = new VPath();
  const headTop = tr(0, -37);
  const headR = tr(14.5, -24);
  const neckR = tr(8.5, -13);
  const armR1 = tr(28, -11);
  const armR2 = tr(31, -2);
  const armR3 = tr(25, 3);
  const armpitR = tr(11, 2);
  const legR1 = tr(18, 22);
  const legR2 = tr(20, 32);
  const legR3 = tr(10, 35);
  const crotch = tr(0, 17);
  const legL3 = tr(-10, 35);
  const legL2 = tr(-20, 32);
  const legL1 = tr(-18, 22);
  const armpitL = tr(-11, 2);
  const armL3 = tr(-25, 3);
  const armL2 = tr(-31, -2);
  const armL1 = tr(-28, -11);
  const neckL = tr(-8.5, -13);
  const headL = tr(-14.5, -24);

  body
    .moveTo(headTop[0], headTop[1])
    .cubicTo(tr(10, -37)[0], tr(10, -37)[1], headR[0], headR[1], neckR[0], neckR[1], 14)
    .cubicTo(tr(17, -14)[0], tr(17, -14)[1], armR1[0], armR1[1], armR2[0], armR2[1], 12)
    .cubicTo(armR3[0], armR3[1], tr(18, 4)[0], tr(18, 4)[1], armpitR[0], armpitR[1], 12)
    .cubicTo(tr(14, 11)[0], tr(14, 11)[1], legR1[0], legR1[1], legR2[0], legR2[1], 12)
    .cubicTo(tr(18, 37)[0], tr(18, 37)[1], legR3[0], legR3[1], tr(7, 29)[0], tr(7, 29)[1], 12)
    .quadTo(crotch[0], crotch[1], tr(-7, 29)[0], tr(-7, 29)[1], 10)
    .cubicTo(legL3[0], legL3[1], tr(-18, 37)[0], tr(-18, 37)[1], legL2[0], legL2[1], 12)
    .cubicTo(legL1[0], legL1[1], tr(-14, 11)[0], tr(-14, 11)[1], armpitL[0], armpitL[1], 12)
    .cubicTo(tr(-18, 4)[0], tr(-18, 4)[1], armL3[0], armL3[1], armL2[0], armL2[1], 12)
    .cubicTo(armL1[0], armL1[1], tr(-17, -14)[0], tr(-17, -14)[1], neckL[0], neckL[1], 12)
    .cubicTo(headL[0], headL[1], tr(-10, -37)[0], tr(-10, -37)[1], headTop[0], headTop[1], 14)
    .close();

  // Warm right-side hearth lighting across spiced gingerbread surface
  const [g0x, g0y] = tr(24, -26);
  const [g1x, g1y] = tr(-24, 30);
  c.fill(
    body,
    linear(g0x, g0y, g1x, g1y, [
      [0, hex("#DF8B45")],
      [0.48, hex("#B25E24")],
      [1, hex("#7A3710")],
    ])
  );
  // 3D baked golden-amber bevel highlight along oven-facing right rim
  c.setClip(body);
  c.stroke(
    new VPath()
      .moveTo(tr(2, -35)[0], tr(2, -35)[1])
      .quadTo(tr(14, -26)[0], tr(14, -26)[1], tr(8, -14)[0], tr(8, -14)[1], 10)
      .moveTo(tr(14, -11)[0], tr(14, -11)[1])
      .lineTo(tr(28, -4)[0], tr(28, -4)[1]),
    { width: 3.2 * scale, color: "#F7B76D", alpha: 0.55 }
  );
  c.clearClip();
  c.stroke(body, { width: 2.7, color: INK_HERO });

  const icingCol = "#FFFDF9";
  const icingDrop = "#6E3512";

  // Arm & leg puffy royal-icing squiggles with 3D drop shadow
  for (const sgn of [-1, 1]) {
    const cuff = new VPath()
      .moveTo(tr(sgn * 22, -9)[0], tr(sgn * 22, -9)[1])
      .quadTo(tr(sgn * 24, -4)[0], tr(sgn * 24, -4)[1], tr(sgn * 21, 1)[0], tr(sgn * 21, 1)[1], 8);
    c.stroke(cuff, { width: 3.4 * scale, color: icingDrop, alpha: 0.45 });
    c.stroke(cuff, { width: 2.5 * scale, color: icingCol });

    const ank = new VPath()
      .moveTo(tr(sgn * 8, 26)[0], tr(sgn * 8, 26)[1])
      .quadTo(tr(sgn * 13, 28)[0], tr(sgn * 13, 28)[1], tr(sgn * 17, 25)[0], tr(sgn * 17, 25)[1], 8);
    c.stroke(ank, { width: 3.4 * scale, color: icingDrop, alpha: 0.45 });
    c.stroke(ank, { width: 2.5 * scale, color: icingCol });
  }

  // Icing eyes
  for (const sgn of [-1, 1]) {
    const [ex, ey] = tr(sgn * 4.6, -26.5);
    c.fill(new VPath().circle(ex - 0.6, ey + 1.0, 2.1 * scale, 12).close(), solid(icingDrop, 0.45));
    c.fill(new VPath().circle(ex, ey, 2.0 * scale, 14).close(), solid(icingCol));
  }

  // Right ear target point (returned so brass star piping nozzle connects directly!)
  const rightEarTip = tr(12.8, -43.0);

  if (mode === "human_plain") {
    // Classic untouched human gingerbread man: happy smile, bright red bowtie & festive round buttons!
    const sm = new VPath()
      .moveTo(tr(-5.2, -20.8)[0], tr(-5.2, -20.8)[1])
      .quadTo(tr(0, -16.4)[0], tr(0, -16.4)[1], tr(5.2, -20.8)[0], tr(5.2, -20.8)[1], 10);
    c.stroke(sm, { width: 2.4 * scale, color: icingCol });

    // Classic festive red icing bowtie at neck
    const bowL = poly([tr(0, -12), tr(-7.5, -16), tr(-7.5, -8)]);
    const bowR = poly([tr(0, -12), tr(7.5, -16), tr(7.5, -8)]);
    c.fill(bowL, solid("#D9232B"));
    c.fill(bowR, solid("#D9232B"));
    c.stroke(bowL, { width: 1.2, color: INK_HERO });
    c.stroke(bowR, { width: 1.2, color: INK_HERO });
    c.fill(new VPath().circle(tr(0, -12)[0], tr(0, -12)[1], 2.1 * scale, 12).close(), solid("#FFFDF9"));

    const btnCols = ["#2C8C4B", "#D6282E", "#2C8C4B"];
    for (let b = 0; b < 3; b++) {
      const [bx, by] = tr(0, -2 + b * 8.2);
      const bp = new VPath().circle(bx, by, 2.8 * scale, 16).close();
      c.fill(bp, solid(btnCols[b]));
      c.stroke(bp, { width: 1.2, color: INK_HERO });
    }
  } else {
    // CAT-COUNTERFEITED GINGERBREAD! Pointy white royal-icing cat ears, :3 cat mouth, 6 whiskers, fishbone & curled tail!
    const tail = new VPath()
      .moveTo(tr(12, 12)[0], tr(12, 12)[1])
      .cubicTo(tr(29, 12)[0], tr(29, 12)[1], tr(35, -3)[0], tr(35, -3)[1], tr(25, -9)[0], tr(25, -9)[1], 18)
      .cubicTo(tr(19, -12)[0], tr(19, -12)[1], tr(18, -3)[0], tr(18, -3)[1], tr(23.5, -2)[0], tr(23.5, -2)[1], 14);
    c.stroke(tail, { width: 6.2 * scale, color: INK_HERO, alpha: 0.68 });
    c.stroke(tail, { width: 3.8 * scale, color: icingCol });

    const catMouth = new VPath()
      .moveTo(tr(-5.2, -20.5)[0], tr(-5.2, -20.5)[1])
      .quadTo(tr(-2.6, -17.3)[0], tr(-2.6, -17.3)[1], tr(0, -20.5)[0], tr(0, -20.5)[1], 8)
      .quadTo(tr(2.6, -17.3)[0], tr(2.6, -17.3)[1], tr(5.2, -20.5)[0], tr(5.2, -20.5)[1], 8);
    c.stroke(catMouth, { width: 2.2 * scale, color: icingCol });

    for (const sgn of [-1, 1]) {
      for (let wIdx = -1; wIdx <= 1; wIdx++) {
        const pA = tr(sgn * 6.0, -22.2 + wIdx * 2.3);
        const pB = tr(sgn * 20.5, -23.6 + wIdx * 4.4);
        const wp = new VPath().moveTo(pA[0], pA[1]).lineTo(pB[0], pB[1]);
        c.stroke(wp, { width: 3.1 * scale, color: INK_HERO, alpha: 0.5, taperEnd: 0.3 });
        c.stroke(wp, { width: 2.0 * scale, color: icingCol, taperEnd: 0.3 });
      }
    }

    // Royal-icing fishbone chest motif
    const fishSpine = new VPath().moveTo(tr(0, -7)[0], tr(0, -7)[1]).lineTo(tr(0, 11)[0], tr(0, 11)[1]);
    c.stroke(fishSpine, { width: 3.0 * scale, color: icingDrop, alpha: 0.42 });
    c.stroke(fishSpine, { width: 2.1 * scale, color: icingCol });
    const fishHead = poly([tr(0, -10.5), tr(4.8, -5.5), tr(-4.8, -5.5)]);
    c.fill(fishHead, solid(icingCol));
    for (const ry of [-1, 4.2]) {
      const rib = new VPath().moveTo(tr(-4.8, ry)[0], tr(-4.8, ry)[1]).lineTo(tr(4.8, ry)[0], tr(4.8, ry)[1]);
      c.stroke(rib, { width: 1.9 * scale, color: icingCol });
    }
    const fishTail = poly([tr(0, 10), tr(4.4, 14.8), tr(-4.4, 14.8)]);
    c.fill(fishTail, solid(icingCol));

    // Left pointy royal-icing cat ear (3D puffy icing contour)
    const earL = new VPath()
      .moveTo(tr(-12.5, -31.5)[0], tr(-12.5, -31.5)[1])
      .lineTo(tr(-13.8, -44.2)[0], tr(-13.8, -44.2)[1])
      .lineTo(tr(-3.2, -35.8)[0], tr(-3.2, -35.8)[1]);
    c.stroke(earL, { width: 5.8 * scale, color: INK_HERO, alpha: 0.65 });
    c.stroke(earL, { width: 3.8 * scale, color: icingCol });

    if (mode === "cat_done") {
      const earR = new VPath()
        .moveTo(tr(3.2, -35.8)[0], tr(3.2, -35.8)[1])
        .lineTo(tr(13.8, -44.2)[0], tr(13.8, -44.2)[1])
        .lineTo(tr(12.5, -31.5)[0], tr(12.5, -31.5)[1]);
      c.stroke(earR, { width: 5.8 * scale, color: INK_HERO, alpha: 0.65 });
      c.stroke(earR, { width: 3.8 * scale, color: icingCol });
    } else {
      // Mid-piping! Rising from inner crown up to rightEarTip where brass star nozzle streams fresh icing!
      const earR = new VPath()
        .moveTo(tr(3.2, -35.8)[0], tr(3.2, -35.8)[1])
        .lineTo(rightEarTip[0], rightEarTip[1]);
      c.stroke(earR, { width: 5.8 * scale, color: INK_HERO, alpha: 0.65 });
      c.stroke(earR, { width: 4.0 * scale, color: icingCol });
    }
  }

  return rightEarTip;
}

function drawMincePie(c: Canvas2D, cx: number, cy: number, rx: number, ry: number, pawCrest = false): void {
  // Directional leftward cast shadow on slate platter
  c.fill(new VPath().ellipse(cx - 4.5, cy + 5.5, rx * 1.06, ry * 1.12).close(), solid("#160A05", 0.52));

  // Visible 3D baked golden fluted vertical tart side-wall (gives real pastry height & depth!)
  const depth = 9.0;
  const wall = new VPath()
    .moveTo(cx - rx * 0.96, cy)
    .lineTo(cx - rx * 0.86, cy + depth)
    .cubicTo(cx - rx * 0.45, cy + ry + depth + 2, cx + rx * 0.45, cy + ry + depth + 2, cx + rx * 0.86, cy + depth, 18)
    .lineTo(cx + rx * 0.96, cy)
    .close();
  c.fill(
    wall,
    linear(cx + rx, cy, cx - rx, cy + ry + depth, [
      [0, hex("#E6A345")],
      [0.5, hex("#B87022")],
      [1, hex("#7A4110")],
    ])
  );
  for (let k = -5; k <= 5; k++) {
    const fx = cx + (k / 6) * rx * 0.84;
    const fyTop = cy + Math.sqrt(Math.max(0, 1 - (k / 6) * (k / 6))) * ry * 0.85;
    c.stroke(new VPath().moveTo(fx, fyTop - 2).lineTo(fx * 0.99 + cx * 0.01, fyTop + depth * 0.78), {
      width: 1.2,
      color: "#6B360C",
      alpha: 0.55,
    });
  }
  c.stroke(wall, { width: 2.2, color: INK_HERO });

  // Scalloped golden shortcrust top rim
  const shell = new VPath();
  const flutes = 16;
  for (let i = 0; i <= flutes * 3; i++) {
    const a = (i / (flutes * 3)) * Math.PI * 2;
    const wave = 1 + 0.065 * Math.cos(a * flutes);
    const px = cx + Math.cos(a) * rx * wave;
    const py = cy + Math.sin(a) * ry * wave;
    if (i === 0) shell.moveTo(px, py);
    else shell.lineTo(px, py);
  }
  shell.close();
  c.fill(
    shell,
    linear(cx + rx, cy - ry, cx - rx, cy + ry, [
      [0, hex("#FAD07A")],
      [0.55, hex("#DC963A")],
      [1, hex("#9D5A19")],
    ])
  );
  c.stroke(shell, { width: 2.4, color: INK_HERO });

  // Glossy spiced dark-ruby mincemeat filling
  const fillP = new VPath().ellipse(cx, cy - 0.5, rx * 0.76, ry * 0.72).close();
  c.fill(
    fillP,
    radial(cx + 4, cy - 3, rx * 0.82, ry * 0.82, [
      [0, hex("#7E252A")],
      [0.58, hex("#461115")],
      [1, hex("#240709")],
    ])
  );
  c.stroke(fillP, { width: 1.5, color: INK_HERO });
  for (const [dx, dy, col] of [
    [-9, -3, "#F28B66"] as [number, number, string],
    [10, -2, "#FFA87D"] as [number, number, string],
    [-7, 5, "#E36B52"] as [number, number, string],
    [8, 5, "#FFF0D6"] as [number, number, string],
  ]) {
    c.fill(new VPath().circle(cx + dx, cy + dy, 1.9).close(), solid(col, 0.82));
  }

  if (pawCrest) {
    // Secret feline baker's signature golden 4-bean PAWPRINT pastry crust seal on front mince pie!
    const pad = new VPath().ellipse(cx, cy + 2.5, rx * 0.25, ry * 0.26).close();
    const crustPaint = linear(cx + 10, cy - 8, cx - 10, cy + 8, [
      [0, hex("#FFE599")],
      [0.6, hex("#E6A444")],
      [1, hex("#B56F1E")],
    ]);
    c.fill(pad, crustPaint);
    c.stroke(pad, { width: 1.6, color: INK_HERO });
    for (const [tx, ty] of [
      [-0.3, -0.14],
      [-0.11, -0.34],
      [0.11, -0.34],
      [0.3, -0.14],
    ]) {
      const bean = new VPath().ellipse(cx + tx * rx, cy + ty * ry, rx * 0.11, ry * 0.14).close();
      c.fill(bean, crustPaint);
      c.stroke(bean, { width: 1.4, color: INK_HERO });
    }
  } else {
    // Traditional golden star-shaped pastry top
    const star = new VPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * 0.5 + (i * Math.PI) / 5;
      const rad = i % 2 === 0 ? 0.62 : 0.28;
      const px = cx + Math.cos(a) * rx * rad;
      const py = cy - 1.2 + Math.sin(a) * ry * rad;
      if (i === 0) star.moveTo(px, py);
      else star.lineTo(px, py);
    }
    star.close();
    c.fill(
      star,
      linear(cx + rx * 0.5, cy - ry * 0.5, cx - rx * 0.5, cy + ry * 0.5, [
        [0, hex("#FFE496")],
        [0.6, hex("#E5A342")],
        [1, hex("#B56E1D")],
      ])
    );
    c.stroke(star, { width: 1.9, color: INK_HERO });
  }

  // Powdered sugar dusting on pastry crest
  c.glow(cx, cy - 1, rx * 0.36, ry * 0.36, [
    [0, hex("#FFFDF9"), 0.72],
    [0.7, hex("#FFFDF9"), 0.22],
    [1, hex("#FFFDF9"), 0],
  ]);
}

// ============================================================================
// 7. SCENE COMPOSITION ("THE MIDNIGHT GINGERBREAD COUNTERFEIT")
// ============================================================================

function renderScene(): Uint8Array {
  const c = new Canvas2D(BUF_W, BUF_H);
  const rng = mulberry32(20261226);

  // --------------------------------------------------------------------------
  // LAYER 1: DRAMATIC CHIAROSCURO PLASTER WALL & MIDNIGHT WAINSCOTING
  // --------------------------------------------------------------------------
  // Deep cozy midnight cocoa/umber at upper-left warming toward golden hearth amber at right!
  const fullBg = new VPath().rect(0, 0, 1024, 1024);
  c.fill(
    fullBg,
    linear(30, 20, 960, 620, [
      [0, hex("#3B2015")],
      [0.32, hex("#683B21")],
      [0.65, hex("#BC773B")],
      [1, hex("#E29B4D")],
    ])
  );

  // Focused warm honey-amber firelight spotlight behind center-stage tuxedo cat (#FCE4AE -> #C9803D)
  // Creates dramatic theatrical silhouette separation for the dark tuxedo cat!
  c.glow(555, 405, 415, 345, [
    [0, hex("#FDE6B2"), 0.94],
    [0.42, hex("#F2BF70"), 0.72],
    [0.76, hex("#C57B39"), 0.28],
    [1, hex("#7A4320"), 0],
  ]);

  // Deep midnight corner shadow over upper-left wall
  c.glow(40, 40, 420, 320, [
    [0, hex("#1E100C"), 0.55],
    [0.6, hex("#2E1810"), 0.22],
    [1, hex("#2E1810"), 0],
  ]);

  // 4 broad painterly gouache plaster washes
  for (let i = 0; i < 4; i++) {
    const px = 280 + rng() * 520;
    const py = 80 + rng() * 340;
    const rx = 95 + rng() * 110;
    const ry = 60 + rng() * 70;
    const warm = i % 2 === 0 ? "#FFE8BD" : "#8F4E24";
    c.glow(px, py, rx, ry, [
      [0, hex(warm), 0.08],
      [1, hex(warm), 0],
    ]);
  }

  // Lower bakery wainscoting (y = 478..645): shadowy walnut left -> warm hearth-lit chestnut right
  const wainscot = new VPath().rect(0, 478, 780, 175);
  c.fill(
    wainscot,
    linear(0, 560, 765, 560, [
      [0, hex("#341B10")],
      [0.42, hex("#593019")],
      [0.82, hex("#864D26")],
      [1, hex("#6E3C1C")],
    ])
  );
  for (let x = 28; x < 765; x += 38) {
    const groove = new VPath().moveTo(x, 488).lineTo(x, 645);
    c.stroke(groove, { width: 1.4, color: "#261208", alpha: 0.58 });
    const hi = new VPath().moveTo(x + 2.5, 488).lineTo(x + 2.5, 645);
    c.stroke(hi, { width: 1.0, color: "#AD6B3A", alpha: x > 360 ? 0.34 : 0.14 });
  }
  const chairRail = new VPath().rect(0, 474, 780, 14);
  c.fill(
    chairRail,
    linear(0, 474, 760, 486, [
      [0, hex("#5E341B")],
      [0.5, hex("#94582C")],
      [1, hex("#BA7840")],
    ])
  );
  c.stroke(new VPath().moveTo(0, 474).lineTo(780, 474), { width: 1.6, color: INK_BG, alpha: 0.78 });
  c.stroke(new VPath().moveTo(0, 488).lineTo(780, 488), { width: 1.6, color: INK_BG, alpha: 0.78 });

  // --------------------------------------------------------------------------
  // LAYER 2: BAKERY TIMBER FLOORBOARDS (RADIANT HEARTH POOL & LEFTWARD SHADOWS)
  // --------------------------------------------------------------------------
  const floorPoly = new VPath().rect(430, 640, 594, 384);
  c.fill(
    floorPoly,
    linear(920, 660, 480, 1010, [
      [0, hex("#B86B31")],
      [0.48, hex("#83471F")],
      [1, hex("#3D1E0D")],
    ])
  );
  // Intense golden-cadmium pool of oven firelight spilling across floorboards from hearth
  c.glow(855, 690, 320, 210, [
    [0, hex("#FFF0AD"), 0.82],
    [0.42, hex("#F8A13F"), 0.48],
    [0.8, hex("#C25B1E"), 0.16],
    [1, hex("#8A3D14"), 0],
  ]);
  // Perspective floorboard seams converging toward (500, 430)
  for (let k = -1; k <= 7; k++) {
    const xTop = 470 + k * 58;
    const dx = xTop - 500;
    const xBot = 500 + dx * ((1024 - 430) / (640 - 430));
    const seam = new VPath().moveTo(xTop, 640).lineTo(xBot, 1024);
    c.stroke(seam, { width: 1.4, color: "#2E1508", alpha: 0.58 });
  }
  for (const fy of [685, 748, 825, 920]) {
    c.stroke(new VPath().moveTo(445, fy).lineTo(1024, fy), { width: 1.1, color: "#2E1508", alpha: 0.28 });
  }
  c.stroke(new VPath().moveTo(440, 640).lineTo(780, 640), { width: 1.6, color: INK_BG, alpha: 0.78 });

  // --------------------------------------------------------------------------
  // LAYER 3: SNOWY MIDNIGHT WINDOW, WREATH, "CLOSED" SIGN & COOL MOONLIGHT SPILL
  // --------------------------------------------------------------------------
  const winX = 38;
  const winY = 82;
  const winW = 296;
  const winH = 386;

  c.fill(new VPath().roundRect(winX + 5, winY + 8, winW, winH + 14, 6), solid("#160A05", 0.48));

  const winOuter = new VPath().roundRect(winX, winY, winW, winH, 5);
  c.fill(
    winOuter,
    linear(winX, winY, winX + winW, winY + winH, [
      [0, hex("#3D2318")],
      [0.6, hex("#321B11")],
      [1, hex("#59331C")],
    ])
  );
  c.stroke(winOuter, { width: 1.8, color: INK_BG, alpha: 0.85 });

  const gx = winX + 18;
  const gy = winY + 18;
  const gw = winW - 36;
  const gh = winH - 36;
  const glassRect = new VPath().rect(gx, gy, gw, gh);
  c.setClip(glassRect);

  // Deep Prussian-to-indigo snowy midnight sky (#081226 -> #2B528C)
  c.fill(
    glassRect,
    linear(gx, gy, gx, gy + gh, [
      [0, hex("#081226")],
      [0.5, hex("#13284E")],
      [0.84, hex("#203F74")],
      [1, hex("#315B9A")],
    ])
  );

  // Quiet sleeping snowy village rooftops outside (zero pedestrians — humans fast asleep!)
  const roofs = poly([
    [gx, gy + gh],
    [gx, gy + 265],
    [gx + 38, gy + 232],
    [gx + 78, gy + 264],
    [gx + 115, gy + 226],
    [gx + 132, gy + 182],
    [gx + 148, gy + 228],
    [gx + 195, gy + 256],
    [gx + 232, gy + 224],
    [gx + 262, gy + 252],
    [gx + gw, gy + 245],
    [gx + gw, gy + gh],
  ]);
  c.fill(roofs, solid("#0C1A36"));
  const roofSnow = new VPath()
    .moveTo(gx, gy + 265)
    .lineTo(gx + 38, gy + 232)
    .lineTo(gx + 78, gy + 264)
    .moveTo(gx + 195, gy + 256)
    .lineTo(gx + 232, gy + 224)
    .lineTo(gx + 262, gy + 252);
  c.stroke(roofSnow, { width: 3.0, color: "#BFD9F8", alpha: 0.75 });

  // Sleepy distant winter streetlamp in snow
  c.glow(gx + 58, gy + 286, 25, 25, [
    [0, hex("#FFE8A6"), 0.52],
    [0.5, hex("#F09D3E"), 0.18],
    [1, hex("#F09D3E"), 0],
  ]);
  c.fill(new VPath().rect(gx + 56.5, gy + 286, 3, 55), solid("#081122", 0.85));
  c.fill(new VPath().circle(gx + 58, gy + 285, 3.3).close(), solid("#FFF0BE", 0.9));

  // Exterior snowbanks heaped outside window panes
  const extSnow = new VPath()
    .moveTo(gx, gy + gh)
    .lineTo(gx, gy + gh - 34)
    .quadTo(gx + 65, gy + gh - 52, gx + 135, gy + gh - 30, 14)
    .quadTo(gx + 205, gy + gh - 48, gx + gw, gy + gh - 28, 14)
    .lineTo(gx + gw, gy + gh)
    .close();
  c.fill(
    extSnow,
    linear(gx, gy + gh - 50, gx, gy + gh, [
      [0, hex("#DCEBFE")],
      [1, hex("#82A6D6")],
    ])
  );

  // Frosted ice rime tucked into each mullion pane bottom
  const mCols = [gx, gx + gw / 3, gx + (2 * gw) / 3, gx + gw];
  const mRows = [gy, gy + gh / 3, gy + (2 * gh) / 3, gy + gh];
  for (let r = 0; r < 3; r++) {
    for (let colIdx = 0; colIdx < 3; colIdx++) {
      const px0 = mCols[colIdx] + 3;
      const px1 = mCols[colIdx + 1] - 3;
      const py1 = mRows[r + 1] - 3;
      const frost = new VPath()
        .moveTo(px0, py1)
        .lineTo(px0, py1 - 17)
        .quadTo(px0 + 16, py1 - 4, (px0 + px1) * 0.5, py1 - 7, 8)
        .quadTo(px1 - 16, py1 - 4, px1, py1 - 19, 8)
        .lineTo(px1, py1)
        .close();
      c.fill(frost, solid("#D2E6FF", 0.44));
    }
  }

  // Falling snowflakes outside window
  for (let i = 0; i < 46; i++) {
    const sx = gx + 6 + rng() * (gw - 12);
    const sy = gy + 6 + rng() * (gh - 18);
    const sr = 1.2 + rng() * 2.4;
    const sa = 0.5 + rng() * 0.45;
    c.glow(sx, sy, sr * 2.0, sr * 2.0, [
      [0, hex("#FFFFFF"), sa],
      [0.6, hex("#D8E9FF"), sa * 0.4],
      [1, hex("#D8E9FF"), 0],
    ]);
    c.fill(new VPath().circle(sx, sy, sr * 0.72, 10).close(), solid("#FFFFFF", Math.min(1, sa + 0.15)));
  }

  c.clearClip();

  // Mullion wood bars (soft background ink weight)
  for (let i = 1; i <= 2; i++) {
    const mx = gx + (gw * i) / 3 - 4;
    const vBar = new VPath().rect(mx, gy, 8, gh);
    c.fill(vBar, solid("#3B2114"));
    c.stroke(vBar, { width: 1.4, color: INK_BG, alpha: 0.8 });

    const my = gy + (gh * i) / 3 - 4;
    const hBar = new VPath().rect(gx, my, gw, 8);
    c.fill(hBar, solid("#432617"));
    c.stroke(hBar, { width: 1.4, color: INK_BG, alpha: 0.8 });
  }
  c.stroke(glassRect, { width: 1.7, color: INK_BG, alpha: 0.85 });

  // Window sill bathed in cool moonlight on left & warm candle glow on right
  const sill = new VPath().roundRect(winX - 10, winY + winH - 4, winW + 20, 18, 4);
  c.fill(
    sill,
    linear(winX, winY + winH, winX + winW, winY + winH + 12, [
      [0, hex("#4E3938")], // cool moonlit left sill
      [0.55, hex("#633A1F")],
      [1, hex("#8C532B")],
    ])
  );
  c.stroke(sill, { width: 1.8, color: INK_BG, alpha: 0.85 });

  // Cool Prussian/winter-blue moonlight wash spilling from snowy window onto left wall & sill!
  c.glow(155, 430, 220, 145, [
    [0, hex("#7DB4F5"), 0.22],
    [0.55, hex("#5388CC"), 0.1],
    [1, hex("#5388CC"), 0],
  ]);

  // Brass candle holder & glowing Christmas candle on right end of window sill
  const cndlX = 304;
  const cndlY = 464;
  c.glow(cndlX, cndlY - 34, 38, 38, [
    [0, hex("#FFF4B8"), 0.72],
    [0.5, hex("#FFA63A"), 0.28],
    [1, hex("#FFA63A"), 0],
  ]);
  const cHolder = new VPath().ellipse(cndlX, cndlY, 13, 4.5).close();
  c.fill(cHolder, solid("#D6A03E"));
  c.stroke(cHolder, { width: 1.5, color: INK_MID });
  const cWax = new VPath().roundRect(cndlX - 5.5, cndlY - 26, 11, 25, 2);
  c.fill(cWax, solid("#FFF5E0"));
  c.stroke(cWax, { width: 1.5, color: INK_MID });
  const cFlame = new VPath()
    .moveTo(cndlX, cndlY - 41)
    .quadTo(cndlX + 5.5, cndlY - 33, cndlX, cndlY - 27, 8)
    .quadTo(cndlX - 5.5, cndlY - 33, cndlX, cndlY - 41, 8)
    .close();
  c.fill(
    cFlame,
    radial(cndlX, cndlY - 32, 6, 8, [
      [0, hex("#FFFFFF")],
      [0.55, hex("#FFD24D")],
      [1, hex("#F06A1A")],
    ])
  );

  // Evergreen Pine-and-Holly Wreath hanging inside window (painterly ring + focal holly accents)
  const wrCx = 186;
  const wrCy = 196;
  const wrR = 54;

  for (const sgn of [-1, 1]) {
    const rib = new VPath().moveTo(wrCx + sgn * 36, wrCy + 38).lineTo(wrCx + sgn * 54, 314);
    c.stroke(rib, { width: 5.2, color: INK_MID });
    c.stroke(rib, { width: 3.4, color: "#C61E26" });
  }

  // Painterly plush evergreen bough ring base (reduces micro-outline noise while increasing fullness!)
  c.stroke(new VPath().circle(wrCx + 3, wrCy + 5, wrR, 44).close(), { width: 35, color: "#071020", alpha: 0.48 });
  c.stroke(new VPath().circle(wrCx, wrCy, wrR, 48).close(), { width: 28, color: "#123820" });
  c.stroke(new VPath().circle(wrCx + 1.5, wrCy - 1, wrR, 48).close(), { width: 18, color: "#1E5932" });

  // 18 crisp focal holly leaves & 7 berry trios around wreath
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const rr = wrR + (i % 2 === 0 ? -2.5 : 2.5);
    const lx = wrCx + Math.cos(a) * rr - Math.cos(a + 0.5) * 14;
    const ly = wrCy + Math.sin(a) * rr - Math.sin(a + 0.5) * 14;
    drawHollyLeaf(c, lx, ly, a + 0.78, 29, 10.5, i % 2 === 0 ? "#297440" : "#1F5D32", "#123C20", 1.6, INK_BG);
  }
  for (let k = 0; k < 7; k++) {
    const a = 0.4 + (k * Math.PI * 2) / 7;
    const bx = wrCx + Math.cos(a) * wrR;
    const by = wrCy + Math.sin(a) * wrR;
    drawBerry(c, bx - 4, by - 2, 4.4, 1.4, INK_BG);
    drawBerry(c, bx + 4, by - 1, 4.4, 1.4, INK_BG);
    drawBerry(c, bx, by + 4.5, 4.6, 1.4, INK_BG);
  }

  // Crimson satin ribbon bow crowning wreath
  const bowX = wrCx;
  const bowY = wrCy - 52;
  for (const sgn of [-1, 1]) {
    const tailP = poly([
      [bowX + sgn * 4, bowY + 6],
      [bowX + sgn * 24, bowY + 38],
      [bowX + sgn * 16, bowY + 34],
      [bowX + sgn * 11, bowY + 42],
      [bowX + sgn * 1, bowY + 12],
    ]);
    c.fill(tailP, solid("#A5151D"));
    c.stroke(tailP, { width: 1.7, color: INK_MID });

    const loop = new VPath()
      .moveTo(bowX, bowY)
      .cubicTo(bowX + sgn * 24, bowY - 22, bowX + sgn * 42, bowY + 4, bowX + sgn * 24, bowY + 15, 16)
      .quadTo(bowX + sgn * 10, bowY + 14, bowX, bowY + 4, 10)
      .close();
    c.fill(
      loop,
      linear(bowX, bowY - 14, bowX + sgn * 32, bowY + 14, [
        [0, hex("#F2464E")],
        [0.55, hex("#C91B24")],
        [1, hex("#861016")],
      ])
    );
    c.stroke(loop, { width: 1.8, color: INK_MID });
  }
  const knot = new VPath().roundRect(bowX - 7.5, bowY - 6.5, 15, 14, 4);
  c.fill(knot, solid("#E12D36"));
  c.stroke(knot, { width: 1.8, color: INK_MID });

  // Crisp Beveled Cream Hanging Placard: "CLOSED" (100% legible sole word!)
  const signX = 94;
  const signY = 308;
  const signW = 184;
  const signH = 68;
  c.fill(new VPath().roundRect(signX - 3, signY + 6, signW + 6, signH + 2, 8), solid("#071226", 0.54));
  const signCard = new VPath().roundRect(signX, signY, signW, signH, 8);
  c.fill(
    signCard,
    linear(signX, signY, signX + signW, signY + signH, [
      [0, hex("#EFF4FC")], // cool window frost sheen at top-left
      [0.25, hex("#FFF8E8")],
      [0.75, hex("#F5E2C0")],
      [1, hex("#DFC195")],
    ])
  );
  // Warm wood-bevel highlight along right/top edge
  c.stroke(new VPath().moveTo(signX + 10, signY + 2).lineTo(signX + signW - 10, signY + 2), {
    width: 2.0,
    color: "#FFFFFF",
    alpha: 0.8,
  });
  c.stroke(signCard, { width: 2.4, color: INK_MID });
  const signInner = new VPath().roundRect(signX + 6, signY + 6, signW - 12, signH - 12, 5);
  c.stroke(signInner, { width: 1.4, color: "#B8252C" });
  for (const gxEye of [wrCx - 54, wrCx + 54]) {
    const grom = new VPath().circle(gxEye, signY + 11, 3.8).close();
    c.fill(grom, solid("#D49B38"));
    c.stroke(grom, { width: 1.5, color: INK_MID });
  }
  drawClosedWord(c, wrCx, signY + signH * 0.5 + 1);

  // --------------------------------------------------------------------------
  // LAYER 4: 2:00 PENDULUM CLOCK & UPGRADED HUMAN COAT / APRON / RED OVEN MITT
  // --------------------------------------------------------------------------
  const clkCx = 400;
  const clkCy = 166;
  const clkR = 43;

  // Directional leftward wall shadow behind clock
  c.fill(new VPath().roundRect(clkCx - 25, clkCy + 28, 44, 70, 8), solid("#2D160B", 0.38));
  c.fill(new VPath().circle(clkCx - 4, clkCy + 5, clkR + 1).close(), solid("#2D160B", 0.38));

  // Carved wooden crown & base finial on pendulum clock
  const finial = poly([
    [clkCx - 16, clkCy - clkR + 2],
    [clkCx, clkCy - clkR - 11],
    [clkCx + 16, clkCy - clkR + 2],
  ]);
  c.fill(finial, solid("#5A3018"));
  c.stroke(finial, { width: 1.6, color: INK_BG, alpha: 0.85 });

  const pendBox = new VPath()
    .moveTo(clkCx - 22, clkCy + 24)
    .lineTo(clkCx + 22, clkCy + 24)
    .lineTo(clkCx + 18, clkCy + 84)
    .quadTo(clkCx, clkCy + 100, clkCx - 18, clkCy + 84, 10)
    .close();
  c.fill(
    pendBox,
    linear(clkCx + 22, clkCy + 24, clkCx - 22, clkCy + 90, [
      [0, hex("#7E4522")],
      [1, hex("#3A1C0B")],
    ])
  );
  c.stroke(pendBox, { width: 1.7, color: INK_BG, alpha: 0.85 });

  const pendWin = new VPath().roundRect(clkCx - 12, clkCy + 38, 24, 42, 7);
  c.fill(pendWin, solid("#231006"));
  c.stroke(pendWin, { width: 1.4, color: INK_BG });
  c.stroke(new VPath().moveTo(clkCx, clkCy + 38).lineTo(clkCx + 4, clkCy + 64), { width: 2.0, color: "#E7B751" });
  const pendBob = new VPath().circle(clkCx + 4, clkCy + 66, 7.5).close();
  c.fill(
    pendBob,
    radial(clkCx + 2, clkCy + 64, 9, 9, [
      [0, hex("#FFF2B2")],
      [0.55, hex("#DDA43B")],
      [1, hex("#8F5E17")],
    ])
  );
  c.stroke(pendBob, { width: 1.4, color: INK_BG });

  const bezel = new VPath().circle(clkCx, clkCy, clkR).close();
  c.fill(
    bezel,
    linear(clkCx + clkR, clkCy - clkR, clkCx - clkR, clkCy + clkR, [
      [0, hex("#8C4E28")],
      [0.55, hex("#572E16")],
      [1, hex("#33180A")],
    ])
  );
  c.stroke(bezel, { width: 1.8, color: INK_BG, alpha: 0.88 });

  const brassRim = new VPath().circle(clkCx, clkCy, clkR - 6.5).close();
  c.fill(
    brassRim,
    linear(clkCx + 30, clkCy - 30, clkCx - 30, clkCy + 30, [
      [0, hex("#F7CC6B")],
      [0.5, hex("#D29B38")],
      [1, hex("#8C5D19")],
    ])
  );
  c.stroke(brassRim, { width: 1.3, color: INK_BG });

  const dial = new VPath().circle(clkCx, clkCy, clkR - 9.5).close();
  c.fill(
    dial,
    radial(clkCx + 6, clkCy - 6, clkR, clkR, [
      [0, hex("#FFFDF5")],
      [0.8, hex("#F6E4C2")],
      [1, hex("#DEC090")],
    ])
  );
  // Subtle curved glass sheen highlight across upper-left of clock dial
  c.setClip(dial);
  c.stroke(new VPath().moveTo(clkCx - 26, clkCy + 10).lineTo(clkCx + 10, clkCy - 26), {
    width: 7.0,
    color: "#FFFFFF",
    alpha: 0.34,
  });
  c.clearClip();
  c.stroke(dial, { width: 1.4, color: INK_BG });

  for (let hIdx = 0; hIdx < 12; hIdx++) {
    const a = -Math.PI * 0.5 + (hIdx * Math.PI) / 6;
    const isQuarter = hIdx % 3 === 0;
    const rOuter = clkR - 12.5;
    const rInner = isQuarter ? clkR - 19.5 : hIdx === 2 ? clkR - 18.5 : clkR - 16.5;
    const tick = new VPath()
      .moveTo(clkCx + Math.cos(a) * rInner, clkCy + Math.sin(a) * rInner)
      .lineTo(clkCx + Math.cos(a) * rOuter, clkCy + Math.sin(a) * rOuter);
    c.stroke(tick, { width: isQuarter || hIdx === 2 ? 2.4 : 1.5, color: INK_HERO });
  }

  // Crisp hands unmistakably pointing to 2:00 AM!
  const minHand = new VPath().moveTo(clkCx, clkCy + 4).lineTo(clkCx, clkCy - (clkR - 15));
  c.stroke(minHand, { width: 2.9, color: INK_HERO, taperEnd: 0.25 });
  const a2 = -Math.PI * 0.5 + (2 * Math.PI) / 6;
  const hrLen = clkR - 21;
  const hrHand = new VPath()
    .moveTo(clkCx - Math.cos(a2) * 3.5, clkCy - Math.sin(a2) * 3.5)
    .lineTo(clkCx + Math.cos(a2) * hrLen, clkCy + Math.sin(a2) * hrLen);
  c.stroke(hrHand, { width: 3.6, color: INK_HERO, taperEnd: 0.25 });
  const clkPin = new VPath().circle(clkCx, clkCy, 3.3).close();
  c.fill(clkPin, solid("#D9A13B"));
  c.stroke(clkPin, { width: 1.3, color: INK_HERO });

  // Wooden Wall Peg Rail (x = 614..744, y = 188..204)
  const rail = new VPath().roundRect(614, 188, 130, 16, 4);
  c.fill(
    rail,
    linear(614, 188, 744, 204, [
      [0, hex("#5E341A")],
      [1, hex("#7E4723")],
    ])
  );
  c.stroke(rail, { width: 1.7, color: INK_BG, alpha: 0.85 });

  // Leftward wall drop shadows under hanging human coat & oversized red oven mitt
  c.fill(
    poly([
      [608, 214],
      [696, 216],
      [690, 464],
      [606, 460],
    ]),
    solid("#3D1E0B", 0.3)
  );
  c.fill(new VPath().ellipse(715, 258, 22, 46, 0.08).close(), solid("#3D1E0B", 0.28));

  // PEG 1 (x = 654): Unmistakably oversized human wool winter coat + pinstriped full-length baker's apron!
  const coat = new VPath()
    .moveTo(654, 198)
    // Broad tailored left shoulder & hanging empty coat sleeve with cuff
    .cubicTo(626, 204, 614, 222, 612, 256, 12)
    .lineTo(608, 382)
    .quadTo(618, 388, 627, 382, 6)
    .lineTo(630, 294)
    .lineTo(626, 446)
    .quadTo(654, 456, 684, 446, 10)
    .lineTo(680, 294)
    // Right hanging coat sleeve with cuff
    .lineTo(683, 380)
    .quadTo(692, 386, 701, 380, 6)
    .lineTo(697, 256)
    .cubicTo(695, 222, 682, 204, 654, 198, 12)
    .close();
  c.fill(
    coat,
    linear(698, 204, 610, 446, [
      [0, hex("#7E6549")], // warm oven-lit right shoulder
      [0.52, hex("#5B4733")],
      [1, hex("#3D2E20")],
    ])
  );
  c.stroke(coat, { width: 1.8, color: INK_BG, alpha: 0.88 });
  // Structured folded coat collar, notched lapels, sleeve cuffs & horn buttons
  const collar = poly([
    [640, 204],
    [654, 197],
    [668, 204],
    [675, 226],
    [654, 214],
    [633, 226],
  ]);
  c.fill(collar, solid("#4B3A29"));
  c.stroke(collar, { width: 1.5, color: INK_BG });
  c.stroke(
    new VPath()
      .moveTo(610, 368)
      .lineTo(627, 369)
      .moveTo(683, 367)
      .lineTo(700, 366),
    { width: 1.5, color: INK_BG, alpha: 0.75 }
  );
  for (const byBtn of [295, 326, 357]) {
    c.fill(new VPath().circle(635, byBtn, 2.5).close(), solid("#2B1C12"));
  }

  // Human baker's full-length white pinstriped baker's apron hanging untouched over center of coat
  const hApron = new VPath()
    .moveTo(654, 204)
    .lineTo(643, 250)
    .lineTo(635, 462)
    .quadTo(655, 471, 675, 461, 10)
    .lineTo(667, 250)
    .close();
  c.fill(
    hApron,
    linear(675, 210, 636, 464, [
      [0, hex("#FCF3E4")],
      [0.6, hex("#E5D2B5")],
      [1, hex("#C4AC8B")],
    ])
  );
  // Subtle classic baker's apron vertical weave pinstripes
  c.setClip(hApron);
  for (const sxA of [643, 651, 659, 667]) {
    c.stroke(new VPath().moveTo(sxA, 230).lineTo(sxA - 1, 466), {
      width: 1.1,
      color: "#8A332C",
      alpha: 0.32,
    });
  }
  c.clearClip();
  c.stroke(hApron, { width: 1.7, color: INK_BG, alpha: 0.88 });
  c.stroke(new VPath().roundRect(643, 344, 23, 23, 3), { width: 1.3, color: "#8B7458" });
  c.stroke(new VPath().moveTo(641, 324).quadTo(628, 360, 631, 396, 10), { width: 2.2, color: "#EFE2CE" });

  const peg1 = new VPath().circle(654, 196, 4.8).close();
  c.fill(peg1, solid("#8C512B"));
  c.stroke(peg1, { width: 1.5, color: INK_BG });

  // PEG 2 (x = 720): Comically oversized quilted holly-red human oven mitt + brass bakery key ring!
  // Hanging fabric loop
  c.stroke(new VPath().moveTo(720, 197).lineTo(718, 212), { width: 2.2, color: "#B81E26" });
  // Cream quilted cuff of oversized human oven mitt
  const mittCuff = new VPath().roundRect(704, 210, 30, 13, 4);
  c.fill(mittCuff, solid("#F7E7CE"));
  c.stroke(mittCuff, { width: 1.7, color: INK_BG, alpha: 0.88 });

  // Plump oversized quilted red mitten body + jutting thumb lobe (hanging upside-down by cuff!)
  const mittBody = new VPath()
    .moveTo(706, 222)
    // Left thumb lobe jutting out unmistakably!
    .lineTo(704, 240)
    .cubicTo(690, 240, 688, 258, 702, 260, 10)
    .cubicTo(702, 286, 712, 298, 723, 297, 12)
    .cubicTo(736, 296, 740, 274, 735, 222, 14)
    .close();
  c.fill(
    mittBody,
    linear(738, 224, 694, 294, [
      [0, hex("#F0484E")], // warm oven glow on right edge
      [0.5, hex("#C82028")],
      [1, hex("#871117")],
    ])
  );
  // Diamond-quilted stitch lines clipped inside oven mitt!
  c.setClip(mittBody);
  for (let q = -2; q <= 4; q++) {
    c.stroke(new VPath().moveTo(694, 232 + q * 13).lineTo(740, 258 + q * 13), {
      width: 1.1,
      color: "#6E0B10",
      alpha: 0.48,
    });
    c.stroke(new VPath().moveTo(740, 232 + q * 13).lineTo(694, 258 + q * 13), {
      width: 1.1,
      color: "#6E0B10",
      alpha: 0.48,
    });
  }
  c.clearClip();
  c.stroke(mittBody, { width: 1.8, color: INK_BG, alpha: 0.88 });

  // Gleaming brass bakery key ring & 2 antique warded shop keys dangling from Peg 2!
  const keyRing = new VPath().circle(726, 204, 7.2).close();
  c.stroke(keyRing, { width: 2.2, color: "#E8B74D" });
  for (const [kx, ky, rotK] of [
    [725, 211, -0.14],
    [730, 211, 0.16],
  ]) {
    const endX = kx + Math.sin(rotK) * 20;
    const endY = ky + Math.cos(rotK) * 20;
    c.stroke(new VPath().moveTo(kx, ky).lineTo(endX, endY), { width: 2.1, color: "#F2C55C" });
    c.stroke(
      new VPath().moveTo(endX, endY - 2).lineTo(endX + 4.5, endY - 2),
      { width: 2.4, color: "#F2C55C" }
    );
  }
  const peg2 = new VPath().circle(720, 196, 4.8).close();
  c.fill(peg2, solid("#8C512B"));
  c.stroke(peg2, { width: 1.5, color: INK_BG });

  // --------------------------------------------------------------------------
  // LAYER 5: PAINTERLY TERRACOTTA BRICK OVEN, ORGANIC FLAMES & FISH PUFF PASTRY
  // --------------------------------------------------------------------------
  c.fill(
    poly([
      [726, 765],
      [1024, 835],
      [1024, 858],
      [712, 782],
    ]),
    solid("#220E05", 0.5)
  );

  // Plastered bakery chimney hood with rich warm firelight uplight & shadow modeling
  const ovenHood = poly([
    [776, 54],
    [1024, 54],
    [1024, 298],
    [758, 280],
  ]);
  c.fill(
    ovenHood,
    linear(880, 295, 810, 58, [
      [0, hex("#E5A663")], // warm hearth uplight near mantel
      [0.45, hex("#B87940")],
      [1, hex("#6E4020")], // deeper upper midnight hood
    ])
  );
  c.stroke(new VPath().moveTo(770, 175).lineTo(1024, 189), { width: 1.8, color: "#4D2812", alpha: 0.4 });
  c.stroke(ovenHood, { width: 1.8, color: INK_BG, alpha: 0.82 });

  // Detailed stoneware spice canisters on mantel shelf (cinnamon & ginger)
  for (const [jx, jy, jw, jh, lidCol, labelCol] of [
    [792, 236, 28, 42, "#C8242B", "#E8C38E"] as [number, number, number, number, string, string],
    [830, 244, 24, 36, "#236638", "#E8C38E"] as [number, number, number, number, string, string],
  ]) {
    const jar = new VPath().roundRect(jx, jy, jw, jh, 5);
    c.fill(
      jar,
      linear(jx + jw, jy, jx, jy + jh, [
        [0, hex("#FFF4DC")],
        [0.65, hex("#D8B484")],
        [1, hex("#A67E4E")],
      ])
    );
    c.fill(new VPath().roundRect(jx + 4, jy + 12, jw - 8, 13, 2), solid(labelCol));
    c.stroke(jar, { width: 1.6, color: INK_BG, alpha: 0.85 });
    const lid = new VPath().roundRect(jx + 2, jy - 6, jw - 4, 7, 2);
    c.fill(lid, solid(lidCol));
    c.stroke(lid, { width: 1.5, color: INK_BG, alpha: 0.85 });
    c.fill(new VPath().circle(jx + jw * 0.5, jy - 8, 3.2).close(), solid(lidCol));
  }

  // Thick dark-oak oven mantel beam + draped festive pine-and-holly mantel swag!
  const ovenMantel = poly([
    [746, 276],
    [1024, 296],
    [1024, 320],
    [746, 298],
  ]);
  c.fill(
    ovenMantel,
    linear(746, 276, 1024, 318, [
      [0, hex("#7E4722")],
      [0.5, hex("#592E14")],
      [1, hex("#361A0A")],
    ])
  );
  c.stroke(ovenMantel, { width: 1.9, color: INK_BG, alpha: 0.88 });

  // Festive evergreen swag draped along right half of mantel beam
  const mantelSwag = new VPath()
    .moveTo(878, 286)
    .quadTo(942, 324, 1012, 296, 14)
    .quadTo(942, 306, 878, 286, 12)
    .close();
  c.fill(mantelSwag, solid("#164425"));
  for (const [hx, hy, ha] of [
    [892, 294, 0.35],
    [926, 304, 0.15],
    [962, 304, -0.15],
    [992, 297, -0.4],
  ]) {
    drawHollyLeaf(c, hx, hy, ha, 22, 8.5, "#28723E", "#143E21", 1.4, INK_BG);
  }
  drawBerry(c, 942, 305, 4.2, 1.3, INK_BG);
  drawBerry(c, 950, 306, 4.0, 1.3, INK_BG);

  // Main brick oven body: smooth painterly terracotta gouache washes (NO noisy 110-brick bright outline grid!)
  const ovenBody = poly([
    [754, 296],
    [1024, 316],
    [1024, 825],
    [754, 765],
  ]);
  c.fill(
    ovenBody,
    linear(754, 300, 1024, 800, [
      [0, hex("#A64327")],
      [0.48, hex("#86301A")],
      [1, hex("#521A0D")],
    ])
  );

  c.setClip(ovenBody);
  // Subtle recessed low-contrast horizontal mortar courses & ~22 selective weathered gouache brick accents
  for (let row = 0; row < 18; row++) {
    const by = 312 + row * 28;
    const yEnd = by + (1024 - 754) * 0.14;
    c.stroke(new VPath().moveTo(754, by).lineTo(1024, yEnd), {
      width: 1.5,
      color: "#5C2212",
      alpha: 0.36,
    });
  }
  const accentBricks: Array<[number, number, string]> = [
    [762, 316, "#BA5132"],
    [880, 333, "#742614"],
    [945, 370, "#9E3C22"],
    [768, 373, "#792815"],
    [758, 430, "#B44B2D"],
    [965, 458, "#6E2312"],
    [762, 514, "#BC5334"],
    [972, 544, "#9A3920"],
    [760, 626, "#9C3B21"],
    [835, 636, "#B64D2F"],
    [932, 650, "#6E2211"],
    [768, 684, "#792714"],
    [958, 712, "#95351D"],
    [774, 740, "#6A2010"],
  ];
  for (const [bx, by, bCol] of accentBricks) {
    const yL = by;
    const yR = by + 50 * 0.14;
    const bp = poly([
      [bx, yL],
      [bx + 50, yR],
      [bx + 50, yR + 23],
      [bx, yL + 23],
    ]);
    c.fill(bp, solid(bCol, 0.42));
  }
  // Smoky arch keystone soot wash above oven mouth + intense golden firelight bloom around arch!
  c.glow(880, 392, 95, 58, [
    [0, hex("#210C06"), 0.48],
    [0.65, hex("#38150B"), 0.2],
    [1, hex("#38150B"), 0],
  ]);
  c.glow(878, 515, 185, 175, [
    [0, hex("#FFC459"), 0.45],
    [0.6, hex("#E05A20"), 0.18],
    [1, hex("#2A1108"), 0],
  ]);
  c.clearClip();
  c.stroke(ovenBody, { width: 1.9, color: INK_BG, alpha: 0.88 });

  // Lower arched firewood storage niche with varied split half-round & wedge logs!
  const logArch = new VPath()
    .moveTo(812, 778)
    .lineTo(812, 704)
    .cubicTo(812, 654, 956, 668, 956, 722, 18)
    .lineTo(956, 808)
    .close();
  c.fill(logArch, solid("#1F0D06"));
  c.stroke(logArch, { width: 1.8, color: INK_BG });

  // Varied organic split logs (full rounds, half-moons, and triangular split wedges)
  const drawSplitLog = (lx: number, ly: number, rxL: number, ryL: number, modeL: "round" | "half" | "wedge", rotL: number): void => {
    const p = new VPath();
    if (modeL === "round") {
      p.ellipse(lx, ly, rxL, ryL, rotL, 0, Math.PI * 2, 18).close();
    } else if (modeL === "half") {
      p.ellipse(lx, ly, rxL, ryL, rotL, 0, Math.PI, 14).close();
    } else {
      p.ellipse(lx, ly, rxL, ryL, rotL, 0.2, Math.PI * 0.85, 12).lineTo(lx, ly - ryL * 0.55).close();
    }
    c.fill(
      p,
      linear(lx - rxL, ly - ryL, lx + rxL, ly + ryL, [
        [0, hex("#DFAD74")],
        [1, hex("#A46E3B")],
      ])
    );
    c.stroke(p, { width: 2.2, color: "#43220F" });
    c.stroke(new VPath().moveTo(lx - 4, ly).lineTo(lx + 4, ly + 2), { width: 1.0, color: "#7B4B24", alpha: 0.65 });
  };
  drawSplitLog(835, 766, 17, 14, "round", 0.1);
  drawSplitLog(869, 773, 18, 13, "half", -0.15);
  drawSplitLog(904, 780, 16, 15, "round", 0.2);
  drawSplitLog(935, 787, 15, 13, "wedge", -0.3);
  drawSplitLog(852, 742, 16, 13, "wedge", 0.25);
  drawSplitLog(887, 748, 17, 14, "round", -0.1);
  drawSplitLog(920, 755, 16, 12, "half", -0.25);
  drawSplitLog(873, 720, 15, 12, "half", 0.08);
  drawSplitLog(904, 727, 14, 13, "wedge", 0.4);

  // Arched Blazing Oven Mouth & Glowing Voussoir Stones
  const archL = 796;
  const archR = 966;
  const archBaseL = 592;
  const archBaseR = 614;
  const ovenMouth = new VPath()
    .moveTo(archL, archBaseL)
    .lineTo(archL, 495)
    .cubicTo(archL, 392, archR, 405, archR, 512, 24)
    .lineTo(archR, archBaseR)
    .close();

  const archOuter = new VPath()
    .moveTo(archL - 22, archBaseL - 2)
    .lineTo(archL - 22, 492)
    .cubicTo(archL - 22, 364, archR + 22, 378, archR + 22, 512, 26)
    .lineTo(archR + 22, archBaseR + 2)
    .close();
  c.fill(
    archOuter,
    radial(882, 520, 125, 140, [
      [0, hex("#F28A3C")], // hot inner arch glow
      [0.65, hex("#B24526")],
      [1, hex("#752614")],
    ])
  );
  c.stroke(archOuter, { width: 1.8, color: INK_BG, alpha: 0.88 });
  for (let k = 1; k < 9; k++) {
    const a = Math.PI + (k * Math.PI) / 9;
    const jLine = new VPath()
      .moveTo(881 + Math.cos(a) * 84, 502 + Math.sin(a) * 92)
      .lineTo(881 + Math.cos(a) * 107, 502 + Math.sin(a) * 116);
    c.stroke(jLine, { width: 1.4, color: "#3B180C", alpha: 0.65 });
  }

  // Blazing hearth interior: layered organic curling fire tongues + glowing ember bed!
  c.setClip(ovenMouth);
  c.fill(
    ovenMouth,
    radial(885, 535, 120, 138, [
      [0, hex("#FFF8C8")],
      [0.35, hex("#FFC244")],
      [0.7, hex("#EA6518")],
      [1, hex("#8E1E08")],
    ])
  );

  // Back wall curved dome masonry shadow
  c.glow(880, 430, 95, 55, [
    [0, hex("#9E290B"), 0.55],
    [1, hex("#9E290B"), 0],
  ]);

  // Layered organic S-curving gouache flame curtains (outer vermilion -> mid amber -> bright cream-gold core!)
  const outerFlames = new VPath()
    .moveTo(796, 575)
    .cubicTo(804, 520, 822, 505, 828, 476, 14)
    .cubicTo(836, 508, 848, 514, 856, 458, 14)
    .cubicTo(868, 492, 876, 488, 888, 446, 14)
    .cubicTo(902, 486, 910, 502, 922, 464, 14)
    .cubicTo(934, 505, 946, 510, 954, 482, 14)
    .cubicTo(962, 520, 968, 548, 970, 588, 12)
    .close();
  c.fill(
    outerFlames,
    linear(880, 446, 880, 585, [
      [0, hex("#FF8B24"), 0.85],
      [0.55, hex("#FF6214"), 0.9],
      [1, hex("#C9320A"), 0.95],
    ])
  );

  const midFlames = new VPath()
    .moveTo(806, 578)
    .cubicTo(816, 536, 828, 528, 836, 498, 14)
    .cubicTo(846, 528, 858, 522, 870, 476, 14)
    .cubicTo(882, 512, 892, 506, 904, 474, 14)
    .cubicTo(914, 514, 926, 524, 938, 496, 14)
    .cubicTo(948, 532, 956, 554, 960, 586, 12)
    .close();
  c.fill(
    midFlames,
    linear(880, 472, 880, 584, [
      [0, hex("#FFE88A"), 0.92],
      [0.6, hex("#FFB838"), 0.92],
      [1, hex("#F26D16"), 0.9],
    ])
  );

  const coreFlames = new VPath()
    .moveTo(824, 580)
    .cubicTo(836, 548, 848, 544, 858, 516, 12)
    .cubicTo(868, 544, 880, 534, 890, 504, 12)
    .cubicTo(902, 538, 914, 542, 924, 520, 12)
    .cubicTo(934, 548, 942, 564, 946, 586, 10)
    .close();
  c.fill(
    coreFlames,
    linear(885, 504, 885, 585, [
      [0, hex("#FFFFFF"), 0.95],
      [0.6, hex("#FFF0A6"), 0.92],
      [1, hex("#FFC247"), 0.85],
    ])
  );

  // Rising golden hearth sparks
  for (const [spx, spy, spr] of [
    [845, 456, 1.8],
    [876, 436, 2.1],
    [908, 452, 1.7],
    [932, 468, 1.5],
  ]) {
    c.fill(new VPath().circle(spx, spy, spr).close(), solid("#FFF7C4", 0.9));
  }

  // Interior glowing brick hearth floor & ruby-gold ember bed behind baking tray
  const hearthIn = poly([
    [790, 558],
    [972, 580],
    [972, 620],
    [790, 598],
  ]);
  c.fill(
    hearthIn,
    linear(790, 562, 970, 610, [
      [0, hex("#F28829")],
      [1, hex("#9E300D")],
    ])
  );
  // Glowing charcoal embers along back of hearth
  for (let em = 0; em < 8; em++) {
    const ex = 808 + em * 21;
    const ey = 562 + em * 2.4;
    c.fill(new VPath().ellipse(ex, ey, 9, 4, 0.1).close(), solid(em % 2 === 0 ? "#FFE37E" : "#FF5A14", 0.85));
  }

  // Dark-iron hearth baking sheet holding a PLUMP FLAKY GOLDEN FISH-SHAPED PUFF PASTRY!
  const hTray = poly([
    [810, 574],
    [934, 588],
    [948, 604],
    [800, 587],
  ]);
  c.fill(hTray, solid("#331E14"));
  c.stroke(hTray, { width: 1.7, color: INK_MID });

  // Plump 3D golden-glazed fish puff pastry with flaky scored lattice & glossy egg-wash highlight!
  const fishBody = new VPath()
    .moveTo(822, 577)
    .cubicTo(840, 554, 882, 556, 902, 577, 16)
    .lineTo(924, 565)
    .quadTo(920, 579, 922, 593, 8)
    .lineTo(901, 584)
    .cubicTo(880, 597, 840, 594, 822, 577, 16)
    .close();
  c.fill(
    fishBody,
    linear(865, 556, 865, 595, [
      [0, hex("#FFF0A6")],
      [0.45, hex("#F0A538")],
      [1, hex("#9E4E12")],
    ])
  );
  // Egg-wash specular sheen along top ridge of fish pastry
  c.stroke(new VPath().moveTo(836, 566).quadTo(868, 560, 892, 571, 10), {
    width: 2.6,
    color: "#FFFBE0",
    alpha: 0.78,
    taperStart: 0.25,
    taperEnd: 0.25,
  });
  c.stroke(fishBody, { width: 2.0, color: INK_MID });
  // Currant eye, gill curve & flaky cross-hatched puff-pastry scale scores
  c.fill(new VPath().circle(837, 575, 2.1).close(), solid(INK_HERO));
  c.stroke(new VPath().moveTo(847, 566).quadTo(852, 577, 846, 587, 8), { width: 1.5, color: "#7A380D" });
  for (const sx of [860, 873, 886]) {
    c.stroke(new VPath().moveTo(sx, 566).quadTo(sx + 5, 577, sx - 1, 588, 6), {
      width: 1.3,
      color: "#7A380D",
      alpha: 0.8,
    });
  }

  c.clearClip();
  c.stroke(ovenMouth, { width: 2.2, color: INK_MID });

  const hearthLedge = poly([
    [744, 588],
    [1018, 622],
    [1018, 646],
    [744, 610],
  ]);
  c.fill(
    hearthLedge,
    linear(744, 588, 1018, 644, [
      [0, hex("#E6C090")],
      [0.45, hex("#B88C5E")],
      [1, hex("#6E4B2E")],
    ])
  );
  c.stroke(hearthLedge, { width: 1.9, color: INK_MID });

  // Strong warm ambient firelight bloom spilling out of oven onto cat, stool & workbench!
  c.glow(855, 515, 330, 265, [
    [0, hex("#FFE89E"), 0.4],
    [0.48, hex("#FF9830"), 0.18],
    [1, hex("#FF8020"), 0],
  ]);

  // Brass oven thermometer medallion + holly accent
  const therm = new VPath().circle(882, 342, 16).close();
  c.fill(therm, solid("#D9A33F"));
  c.stroke(therm, { width: 1.6, color: INK_BG });
  const thermFace = new VPath().circle(882, 342, 11.5).close();
  c.fill(thermFace, solid("#FFF6E0"));
  c.stroke(thermFace, { width: 1.2, color: INK_BG });
  c.stroke(new VPath().moveTo(882, 342).lineTo(889, 335), { width: 1.9, color: "#C82228" });

  // Wooden Baker's Peel leaning against left brick pier of oven
  const peelHandle = poly([
    [772, 368],
    [779, 370],
    [757, 652],
    [749, 650],
  ]);
  c.fill(peelHandle, solid("#B97A3E"));
  c.stroke(peelHandle, { width: 1.8, color: INK_MID });
  const peelBlade = new VPath()
    .moveTo(738, 646)
    .lineTo(769, 650)
    .lineTo(763, 764)
    .quadTo(745, 778, 728, 760, 10)
    .close();
  c.fill(
    peelBlade,
    linear(728, 646, 770, 770, [
      [0, hex("#DF9F5E")],
      [1, hex("#915623")],
    ])
  );
  c.stroke(peelBlade, { width: 1.9, color: INK_MID });

  // --------------------------------------------------------------------------
  // LAYER 6: GRACEFUL SWAGGED PINE GARLAND & LUMINOUS EDISON BOKEH LIGHTS
  // --------------------------------------------------------------------------
  const beam = new VPath().rect(0, 0, 1024, 28);
  c.fill(
    beam,
    linear(0, 0, 0, 28, [
      [0, hex("#1A0C06")],
      [1, hex("#361B0E")],
    ])
  );
  c.stroke(new VPath().moveTo(0, 28).lineTo(1024, 28), { width: 1.8, color: INK_BG });

  // 3 deep graceful swagged pine-bough silhouettes (painterly boughs instead of 171 noisy micro-outlines!)
  const swagAnchors = [0, 340, 685, 1024];
  for (let s = 0; s < 3; s++) {
    const xA = swagAnchors[s];
    const xB = swagAnchors[s + 1];
    const xM = (xA + xB) * 0.5;
    const dip = s === 1 ? 64 : 72;

    // Deep forest shadow bough + rich spruce mid-bough
    const swagDeep = new VPath()
      .moveTo(xA, 14)
      .quadTo(xM, dip + 18, xB, 14, 22)
      .quadTo(xM, dip - 18, xA, 14, 22)
      .close();
    c.fill(
      swagDeep,
      linear(xM, 14, xM, dip + 12, [
        [0, hex("#0D2816")],
        [0.6, hex("#1A4E2B")],
        [1, hex("#296E3D")],
      ])
    );
    c.stroke(swagDeep, { width: 1.6, color: INK_BG, alpha: 0.72 });

    // ~7 crisp accent holly leaves & berry trios along each swag
    for (let k = 1; k <= 5; k++) {
      const t = k / 6;
      const mt = 1 - t;
      const gxPos = mt * mt * xA + 2 * mt * t * xM + t * t * xB;
      const gyPos = mt * mt * 20 + 2 * mt * t * dip + t * t * 20;
      drawHollyLeaf(c, gxPos - 12, gyPos - 2, -0.35 + (t - 0.5) * 0.5, 25, 9, "#2A7540", "#154122", 1.5, INK_BG);
      drawHollyLeaf(c, gxPos - 4, gyPos + 1, 0.45 + (t - 0.5) * 0.5, 24, 8.5, "#216134", "#12381E", 1.5, INK_BG);
      if (k % 2 === 1) {
        drawBerry(c, gxPos - 4, gyPos + 2, 4.1, 1.3, INK_BG);
        drawBerry(c, gxPos + 3, gyPos + 3, 4.1, 1.3, INK_BG);
      }
    }
  }
  // Festive crimson satin ribbon bows pinning the garland swags at x = 340 & x = 685!
  for (const jxBow of [340, 685]) {
    for (const sgn of [-1, 1]) {
      const bTail = poly([
        [jxBow, 28],
        [jxBow + sgn * 14, 52],
        [jxBow + sgn * 7, 50],
        [jxBow, 33],
      ]);
      c.fill(bTail, solid("#9E141C"));
      c.stroke(bTail, { width: 1.4, color: INK_BG });
      const bLoop = new VPath().ellipse(jxBow + sgn * 11, 26, 11, 6.5, sgn * 0.25).close();
      c.fill(bLoop, solid("#D9232C"));
      c.stroke(bLoop, { width: 1.5, color: INK_BG });
    }
    c.fill(new VPath().circle(jxBow, 26, 4.8).close(), solid("#F03E47"));
  }

  // Sweeping strings of glowing warm Edison fairy lights with dreamy golden bokeh halos!
  const fairyArcs: Array<[number, number, number, number, number, number, number]> = [
    [15, 30, 260, 112, 512, 34, 8],
    [512, 34, 765, 110, 1012, 30, 8],
  ];
  for (const [x0, y0, cxQ, cyQ, x1, y1, count] of fairyArcs) {
    const wire = new VPath().moveTo(x0, y0).quadTo(cxQ, cyQ, x1, y1, 24);
    c.stroke(wire, { width: 1.4, color: "#221108" });

    for (let i = 1; i < count; i++) {
      const t = i / count;
      const mt = 1 - t;
      const bx = mt * mt * x0 + 2 * mt * t * cxQ + t * t * x1;
      const by = mt * mt * y0 + 2 * mt * t * cyQ + t * t * y1;

      c.glow(bx, by + 6, 42, 42, [
        [0, hex("#FFE89C"), 0.38],
        [0.45, hex("#FFAE3E"), 0.16],
        [1, hex("#FF9A28"), 0],
      ]);
      c.glow(bx, by + 6, 15, 15, [
        [0, hex("#FFFCE0"), 0.8],
        [0.6, hex("#FFD25A"), 0.34],
        [1, hex("#FFD25A"), 0],
      ]);

      const sock = new VPath().rect(bx - 2.5, by - 0.5, 5, 4.5);
      c.fill(sock, solid("#9C6E27"));
      const bulb = new VPath().ellipse(bx, by + 7.5, 4.5, 6.0).close();
      c.fill(
        bulb,
        radial(bx - 1, by + 6, 5, 7, [
          [0, hex("#FFFFFF")],
          [0.6, hex("#FFF0A6")],
          [1, hex("#F7AD3B")],
        ])
      );
      c.stroke(bulb, { width: 1.1, color: "#7B4616", alpha: 0.8 });
    }
  }

  // --------------------------------------------------------------------------
  // LAYER 7: HONEY-OAK WORKBENCH (COOL MOONLIT LEFT -> WARM HEARTH-LIT RIGHT)
  // --------------------------------------------------------------------------
  c.fill(
    poly([
      [452, 650],
      [518, 658],
      [685, 1024],
      [618, 1024],
    ]),
    solid("#1F0D05", 0.48)
  );

  const cabSide = poly([
    [450, 575],
    [618, 975],
    [618, 1024],
    [450, 745],
  ]);
  c.fill(
    cabSide,
    linear(450, 580, 618, 980, [
      [0, hex("#7E4923")],
      [0.5, hex("#5E3316")],
      [1, hex("#3B1E0B")],
    ])
  );
  c.stroke(cabSide, { width: 2.0, color: INK_MID });

  const backLeg = poly([
    [454, 572],
    [484, 580],
    [484, 758],
    [454, 748],
  ]);
  c.fill(
    backLeg,
    linear(454, 572, 484, 580, [
      [0, hex("#69391A")],
      [1, hex("#9A5B2C")],
    ])
  );
  c.stroke(backLeg, { width: 2.0, color: INK_MID });

  const blockSide = poly([
    [455, 538],
    [635, 965],
    [635, 1005],
    [455, 574],
  ]);
  c.fill(
    blockSide,
    linear(455, 538, 635, 1000, [
      [0, hex("#C47B3B")],
      [0.5, hex("#9B5A24")],
      [1, hex("#6E3B15")],
    ])
  );
  for (let k = 1; k < 11; k++) {
    const t = k / 11;
    const jx = 455 + (635 - 455) * t;
    const jy = 538 + (965 - 538) * t;
    c.stroke(new VPath().moveTo(jx, jy).lineTo(jx, jy + 36 + 4 * t), {
      width: 1.4,
      color: "#522A0E",
      alpha: 0.65,
    });
  }
  c.stroke(blockSide, { width: 2.4, color: INK_MID });

  const counterTop = poly([
    [0, 524],
    [455, 538],
    [635, 965],
    [635, 1024],
    [0, 1024],
  ]);
  c.fill(
    counterTop,
    linear(470, 550, 20, 950, [
      [0, hex("#E6A45C")], // warm oven-lit workspace
      [0.42, hex("#C37C3A")],
      [0.78, hex("#9D5D26")],
      [1, hex("#754219")], // deeper left foreground shadow
    ])
  );

  c.setClip(counterTop);
  const stripYs = [556, 592, 634, 682, 736, 798, 868, 946];
  const stripTints = ["#D4914D", "#B87233", "#CA8644", "#AE6A2D"];
  for (let i = 0; i < stripYs.length; i++) {
    const yL0 = i === 0 ? 524 : stripYs[i - 1];
    const yL1 = stripYs[i];
    const strip = poly([
      [0, yL0],
      [640, yL0 + 16],
      [640, yL1 + 18],
      [0, yL1],
    ]);
    c.fill(strip, solid(stripTints[i % stripTints.length], 0.2));
    c.stroke(new VPath().moveTo(0, yL1).lineTo(640, yL1 + 18), {
      width: 1.3,
      color: "#5E3313",
      alpha: 0.46,
    });
  }

  // Cool winter-blue moonlight glaze across back-left oak counter under snowy window!
  c.glow(95, 545, 195, 85, [
    [0, hex("#7AB2F5"), 0.24],
    [0.6, hex("#5B8FD1"), 0.1],
    [1, hex("#5B8FD1"), 0],
  ]);

  // Warm golden hearth glow pooling across right counter edge & baking zone
  c.glow(465, 635, 185, 210, [
    [0, hex("#FFE5A3"), 0.4],
    [0.6, hex("#F29E44"), 0.15],
    [1, hex("#F29E44"), 0],
  ]);

  // Continuous powdery flour trail & scattered baking flour dust
  c.glow(292, 562, 72, 30, [
    [0, hex("#FFFFFF"), 0.9],
    [0.6, hex("#F9EFE0"), 0.45],
    [1, hex("#F9EFE0"), 0],
  ]);
  c.glow(335, 815, 115, 45, [
    [0, hex("#FFFDF9"), 0.22],
    [1, hex("#FFFDF9"), 0],
  ]);
  for (let i = 0; i < 32; i++) {
    const fx = 215 + rng() * 320;
    const fy = 542 + rng() * 320;
    const fr = 1.1 + rng() * 2.5;
    c.fill(new VPath().circle(fx, fy, fr, 10).close(), solid("#FFFDF9", 0.32 + rng() * 0.38));
  }

  // Continuous powdery 4-toe white flour pawprint trail graduating from spilled flour drift across workbench!
  drawFlourPawprint(c, 282, 568, 1.85, 0.88, 0.94);
  drawFlourPawprint(c, 336, 576, 1.65, 0.88, 0.88);
  drawFlourPawprint(c, 250, 796, 0.62, 1.02, 0.86);
  drawFlourPawprint(c, 318, 828, 0.4, 1.05, 0.88);
  drawFlourPawprint(c, 388, 810, 0.16, 1.02, 0.84);

  c.clearClip();

  c.stroke(new VPath().moveTo(0, 524).lineTo(455, 538).lineTo(635, 965), { width: 2.6, color: INK_MID });

  // --------------------------------------------------------------------------
  // LAYER 8: PERSPECTIVE-ALIGNED TWO-STEP PINE STOOL (MATCHING FLOOR/COUNTER VANISHING LINES!)
  // --------------------------------------------------------------------------
  // Directional leftward cast shadow across floorboards from stool (away from right-hand oven!)
  c.glow(588, 838, 112, 26, [
    [0, hex("#1D0B04"), 0.62],
    [0.65, hex("#1D0B04"), 0.28],
    [1, hex("#1D0B04"), 0],
  ]);
  // Floor pawprint approaching bottom step of pine stool!
  drawFlourPawprint(c, 704, 846, -0.62, 0.78, 0.58);

  // Perspective-aligned stool geometry:
  // Back/front horizontal edges have gentle +0.04 rightward slope (matching counter back edge),
  // Left/right receding side edges step forward-right (+18, +24) parallel to floorboard seams!
  // Back legs (under top step)
  const sLegBL = poly([
    [556, 688],
    [570, 689],
    [566, 820],
    [552, 819],
  ]);
  c.fill(sLegBL, solid("#7E4B22"));
  c.stroke(sLegBL, { width: 2.0, color: INK_MID });

  const sLegBR = poly([
    [634, 691],
    [648, 692],
    [646, 822],
    [632, 821],
  ]);
  c.fill(sLegBR, solid("#9C5E2B"));
  c.stroke(sLegBR, { width: 2.0, color: INK_MID });

  // Front legs of upper tier
  const sLegFL = poly([
    [572, 710],
    [586, 711],
    [582, 842],
    [568, 841],
  ]);
  c.fill(sLegFL, solid("#A86832"));
  c.stroke(sLegFL, { width: 2.1, color: INK_MID });

  // Side stretcher brace
  const sBraceL = poly([
    [555, 782],
    [570, 800],
    [570, 811],
    [555, 793],
  ]);
  c.fill(sBraceL, solid("#854F24"));
  c.stroke(sBraceL, { width: 1.8, color: INK_MID });

  // Lower tier support legs (stepping down-right toward oven/floor)
  const sLegLowB = poly([
    [682, 748],
    [696, 749],
    [694, 834],
    [680, 833],
  ]);
  c.fill(sLegLowB, solid("#A86832"));
  c.stroke(sLegLowB, { width: 2.0, color: INK_MID });

  const sLegLowL = poly([
    [608, 766],
    [622, 767],
    [620, 852],
    [606, 851],
  ]);
  c.fill(sLegLowL, solid("#AE6D35"));
  c.stroke(sLegLowL, { width: 2.1, color: INK_MID });

  const sLegLowR = poly([
    [696, 770],
    [710, 771],
    [708, 855],
    [694, 854],
  ]);
  c.fill(sLegLowR, solid("#C98546"));
  c.stroke(sLegLowR, { width: 2.1, color: INK_MID });

  // LOWER PINE STEP (aligned parallel to counter & floorboards!)
  // Corners: BL=(590, 744), BR=(686, 748), FR=(712, 770), FL=(614, 766)
  const lowStepFront = poly([
    [614, 766],
    [712, 770],
    [712, 783],
    [614, 779],
  ]);
  c.fill(lowStepFront, solid("#A4642E"));
  c.stroke(lowStepFront, { width: 2.0, color: INK_MID });

  const lowStepSideL = poly([
    [590, 744],
    [614, 766],
    [614, 779],
    [590, 757],
  ]);
  c.fill(lowStepSideL, solid("#7E4A20"));
  c.stroke(lowStepSideL, { width: 1.9, color: INK_MID });

  const lowStepTop = poly([
    [590, 744],
    [686, 748],
    [712, 770],
    [614, 766],
  ]);
  c.fill(
    lowStepTop,
    linear(590, 755, 712, 760, [
      [0, hex("#C8874A")],
      [1, hex("#F2C784")],
    ])
  );
  c.stroke(lowStepTop, { width: 2.1, color: INK_MID });
  // Powdery white pawprint climbing lower step!
  drawFlourPawprint(c, 662, 758, -0.52, 0.74, 0.86);

  // TOP PINE STEP (where the tuxedo cat perches tiptoe!)
  // Corners: BL=(548, 678), BR=(644, 682), FR=(668, 706), FL=(570, 702)
  const topStepFront = poly([
    [570, 702],
    [668, 706],
    [668, 719],
    [570, 715],
  ]);
  c.fill(topStepFront, solid("#AA6931"));
  c.stroke(topStepFront, { width: 2.1, color: INK_MID });

  const topStepSideL = poly([
    [548, 678],
    [570, 702],
    [570, 715],
    [548, 691],
  ]);
  c.fill(topStepSideL, solid("#804B21"));
  c.stroke(topStepSideL, { width: 2.0, color: INK_MID });

  const topStepTop = poly([
    [548, 678],
    [644, 682],
    [668, 706],
    [570, 702],
  ]);
  c.fill(
    topStepTop,
    linear(548, 690, 668, 695, [
      [0, hex("#CF8F50")],
      [1, hex("#F5CB88")],
    ])
  );
  c.stroke(topStepTop, { width: 2.2, color: INK_MID });
  // Powdery flour print & dust on top step!
  drawFlourPawprint(c, 636, 694, -0.45, 0.68, 0.78);

  // --------------------------------------------------------------------------
  // LAYER 9: BACK-LEFT PROPS — STEALTH MILK SAUCER, SPILLED FLOUR CROCK,
  //          ANGLED ROLLING PIN, CAT-CUTOUT DOUGH & 3D STEAMING MINCE PIES
  // --------------------------------------------------------------------------
  // Tiny stealth porcelain saucer of creamy milk tucked quietly at back-left (cx = 56, cy = 552)
  c.fill(new VPath().ellipse(53, 556, 30, 11).close(), solid("#24120A", 0.44));
  const saucer = new VPath().ellipse(56, 552, 28, 10).close();
  c.fill(
    saucer,
    linear(28, 552, 84, 552, [
      [0, hex("#D8E6F5")], // cool window rim
      [0.5, hex("#FFFDF9")],
      [1, hex("#E8D8C0")],
    ])
  );
  c.stroke(saucer, { width: 1.9, color: INK_MID });
  c.stroke(new VPath().ellipse(56, 552, 24, 8).close(), { width: 1.1, color: "#5278A8", alpha: 0.7 });
  const milkPool = new VPath().ellipse(56, 552.5, 19, 6.2).close();
  c.fill(milkPool, solid("#FFFBF2"));
  c.stroke(new VPath().ellipse(55, 552.5, 9, 2.6).close(), { width: 1.0, color: "#DFD0BC", alpha: 0.75 });

  // Tipped Stoneware Flour Crock lying sideways & pouring a plush white flour drift onto counter!
  c.fill(new VPath().ellipse(222, 552, 38, 13, 0.08).close(), solid("#381C0B", 0.42));
  const crockBody = new VPath()
    .moveTo(192, 518)
    .cubicTo(184, 526, 184, 546, 194, 552, 12)
    .lineTo(246, 555)
    .lineTo(248, 515)
    .close();
  c.fill(
    crockBody,
    linear(220, 512, 218, 556, [
      [0, hex("#EFE2CC")],
      [0.45, hex("#D5BE9C")],
      [1, hex("#967A56")],
    ])
  );
  // Blue stoneware stripe around tipped crock belly
  c.stroke(new VPath().moveTo(212, 516).quadTo(206, 535, 210, 553, 10), {
    width: 4.5,
    color: "#3B5E8C",
    alpha: 0.75,
  });
  c.stroke(crockBody, { width: 2.1, color: INK_MID });
  // Open mouth of tipped ceramic crock facing right
  const crockRim = new VPath().ellipse(247, 535, 10, 20, 0.04).close();
  c.fill(crockRim, solid("#5A422B"));
  c.stroke(crockRim, { width: 2.1, color: INK_MID });

  // Plush white gouache flour drift spilling out of crock mouth onto the oak counter!
  const flourDrift = new VPath()
    .moveTo(242, 526)
    .cubicTo(268, 524, 304, 536, 316, 552, 14)
    .cubicTo(324, 564, 294, 574, 266, 570, 14)
    .cubicTo(248, 566, 238, 554, 242, 538, 10)
    .close();
  c.fill(
    flourDrift,
    radial(272, 548, 46, 26, [
      [0, hex("#FFFFFF")],
      [0.72, hex("#F8EFE2")],
      [1, hex("#DFCBB2")],
    ])
  );
  c.stroke(
    new VPath().moveTo(244, 554).quadTo(272, 572, 312, 560, 12),
    { width: 1.5, color: "#B89E7E", alpha: 0.65 }
  );

  // Rolled-out sheet of golden gingerbread dough with a PUNCHED-OUT CAT-HEAD HOLE! (x = 308..424, y = 554..588)
  const doughSheet = new VPath()
    .moveTo(316, 566)
    .cubicTo(334, 554, 396, 553, 418, 564, 14)
    .cubicTo(430, 572, 416, 586, 386, 588, 14)
    .cubicTo(350, 590, 306, 580, 316, 566, 14)
    .close();
  c.fill(
    doughSheet,
    linear(420, 558, 312, 586, [
      [0, hex("#DFA05B")],
      [1, hex("#AD6B2E")],
    ])
  );
  c.stroke(doughSheet, { width: 1.9, color: INK_MID });
  // Crisp punched-out cat-head hole revealing darker honey-oak counter wood & dough wall beneath!
  const doughHole = new VPath()
    .moveTo(352, 571)
    .lineTo(349, 559)
    .lineTo(361, 565)
    .lineTo(375, 565)
    .lineTo(387, 559)
    .lineTo(384, 571)
    .quadTo(386, 581, 368, 582, 8)
    .quadTo(350, 581, 352, 571, 8)
    .close();
  c.fill(doughHole, solid("#8E5320"));
  c.stroke(doughHole, { width: 1.8, color: INK_MID });

  // Angled Turned Beechwood Rolling Pin (~13 deg diagonal tilt, breaking horizontal tangent!)
  const rpAng = 0.21;
  const rpCx = 352;
  const rpCy = 538;
  const rptr = (lx: number, ly: number): Pt => [
    rpCx + lx * Math.cos(rpAng) - ly * Math.sin(rpAng),
    rpCy + lx * Math.sin(rpAng) + ly * Math.cos(rpAng),
  ];
  c.fill(new VPath().ellipse(rpCx - 3, rpCy + 9, 64, 8, rpAng).close(), solid("#42210B", 0.36));
  for (const sgn of [-1, 1]) {
    const hP = poly([rptr(sgn * 48, -4.5), rptr(sgn * 66, -3.5), rptr(sgn * 66, 3.5), rptr(sgn * 48, 4.5)]);
    c.fill(hP, solid("#C9262D"));
    c.stroke(hP, { width: 1.8, color: INK_MID });
  }
  const rpBody = poly([rptr(-49, -9.5), rptr(49, -9.5), rptr(49, 9.5), rptr(-49, 9.5)]);
  const [rpTopX, rpTopY] = rptr(0, -10);
  const [rpBotX, rpBotY] = rptr(0, 10);
  c.fill(
    rpBody,
    linear(rpTopX, rpTopY, rpBotX, rpBotY, [
      [0, hex("#F6CC8E")],
      [0.55, hex("#D29350")],
      [1, hex("#8E5522")],
    ])
  );
  c.stroke(rpBody, { width: 2.1, color: INK_MID });
  c.glow(rpCx - 4, rpCy - 1, 26, 7, [
    [0, hex("#FFFDF9"), 0.8],
    [1, hex("#FFFDF9"), 0],
  ]);

  // Round Slate Platter of 3D Fluted Golden Christmas Mince Pies (x = 34..228, y = 582..695)
  c.fill(new VPath().ellipse(124, 647, 100, 48).close(), solid("#241005", 0.48));
  const piePlate = new VPath().ellipse(130, 640, 96, 45).close();
  c.fill(
    piePlate,
    linear(226, 610, 34, 675, [
      [0, hex("#59626E")],
      [0.5, hex("#373E47")],
      [1, hex("#1E2329")],
    ])
  );
  c.stroke(piePlate, { width: 2.5, color: INK_MID });
  c.stroke(new VPath().ellipse(130, 640, 88, 39).close(), { width: 1.4, color: "#D6A144", alpha: 0.78 });

  // 4 3D Fluted Golden Christmas Mince Pies — front-right pie bears the cat's secret PAWPRINT pastry seal!
  drawMincePie(c, 102, 616, 31, 17, false);
  drawMincePie(c, 166, 618, 31, 17, false);
  drawMincePie(c, 84, 647, 33, 18, false);
  drawMincePie(c, 152, 650, 33, 18, true);

  // Delicate wispy asymmetric curling steam tendrils drifting gently rightward!
  const steamSpecs: Array<[number, number, number, number, number]> = [
    [82, 628, -14, 18, 105],
    [106, 598, 16, -12, 128],
    [154, 630, -10, 22, 112],
    [168, 602, 14, -8, 92],
  ];
  for (let i = 0; i < steamSpecs.length; i++) {
    const [sx, sy, c1Off, c2Off, hSt] = steamSpecs[i];
    const st = new VPath()
      .moveTo(sx, sy)
      .cubicTo(sx + c1Off, sy - hSt * 0.34, sx + c2Off, sy - hSt * 0.68, sx + 10, sy - hSt, 22);
    c.stroke(st, {
      width: i % 2 === 0 ? 4.2 : 3.0,
      color: "#FFF6E4",
      alpha: i % 2 === 0 ? 0.22 : 0.16,
      taperStart: 0.3,
      taperEnd: 0.45,
    });
    c.stroke(st, {
      width: 1.4,
      color: "#FFFFFF",
      alpha: 0.24,
      taperStart: 0.25,
      taperEnd: 0.45,
    });
  }

  // --------------------------------------------------------------------------
  // LAYER 10: BRASS GINGERBREAD TRAY ("THE MIDNIGHT GINGERBREAD COUNTERFEIT")
  // --------------------------------------------------------------------------
  // Directional leftward cast shadow under gleaming brass baking sheet
  const trayShadow = poly([
    [210, 598],
    [476, 606],
    [532, 796],
    [182, 784],
  ]);
  c.fill(trayShadow, solid("#381A08", 0.44));

  const trayOuter = poly([
    [220, 588],
    [478, 596],
    [536, 784],
    [196, 772],
  ]);
  c.fill(
    trayOuter,
    linear(520, 600, 196, 775, [
      [0, hex("#F8CF72")],
      [0.48, hex("#CE9335")],
      [1, hex("#825214")],
    ])
  );
  c.stroke(trayOuter, { width: 2.8, color: INK_HERO });

  const trayInner = poly([
    [232, 600],
    [466, 607],
    [519, 770],
    [212, 759],
  ]);
  c.fill(trayInner, solid("#9C661E"));
  c.stroke(trayInner, { width: 1.7, color: INK_MID });

  // Ruffled/crinkled warm cream baking parchment with curled corner flaps!
  const parchment = new VPath()
    .moveTo(233, 599)
    .quadTo(348, 607, 465, 607, 12)
    .quadTo(492, 686, 518, 767, 12)
    .quadTo(366, 762, 214, 757, 12)
    .quadTo(224, 678, 233, 599, 12)
    .close();
  c.fill(
    parchment,
    linear(495, 610, 220, 760, [
      [0, hex("#FFF6E3")],
      [0.62, hex("#F2DFBC")],
      [1, hex("#DEC092")],
    ])
  );
  c.stroke(parchment, { width: 1.5, color: "#96744B" });

  // 4 LARGE GINGERBREAD FIGURES WITH NATURAL POSE VARIETY (3-vs-1 gag!):
  drawGingerbreadCookie(c, 298, 642, -0.11, 0.85, "cat_done");
  const activeNozzleTarget = drawGingerbreadCookie(c, 416, 646, -0.03, 0.87, "cat_active");
  drawGingerbreadCookie(c, 292, 724, 0.06, 0.88, "cat_done");
  drawGingerbreadCookie(c, 434, 728, -0.08, 0.88, "human_plain");

  // --------------------------------------------------------------------------
  // LAYER 11: FOREGROUND FEAST — SCULPTED YULE LOG, MERINGUE MUSHROOMS,
  //           3D FORESHORTENED CAT CUTTER, 3D CANDY CANE & NIBBLED MOUSE
  // --------------------------------------------------------------------------
  const platCx = 166;
  const platCy = 900;
  c.fill(new VPath().ellipse(platCx - 6, platCy + 10, 148, 68).close(), solid("#291206", 0.5));
  const platter = new VPath().ellipse(platCx, platCy, 144, 65).close();
  c.fill(
    platter,
    linear(platCx + 135, platCy - 55, platCx - 135, platCy + 55, [
      [0, hex("#FFFDF9")],
      [0.62, hex("#F0E2CC")],
      [1, hex("#CAB190")],
    ])
  );
  c.stroke(platter, { width: 2.8, color: INK_HERO });
  c.stroke(new VPath().ellipse(platCx, platCy, 130, 55).close(), { width: 1.9, color: "#C8242B", alpha: 0.85 });
  c.stroke(new VPath().ellipse(platCx, platCy, 124, 51).close(), { width: 1.2, color: "#D9A441", alpha: 0.85 });

  c.fill(new VPath().ellipse(158, 913, 110, 35).close(), solid("#241006", 0.44));

  // Main cylindrical dark-chocolate ganache Yule log (Bûche de Noël)
  const yuleBody = new VPath()
    .moveTo(76, 834)
    .cubicTo(125, 818, 205, 820, 254, 836, 18)
    .lineTo(254, 910)
    .cubicTo(202, 922, 122, 920, 72, 904, 18)
    .cubicTo(50, 886, 52, 846, 76, 834, 14)
    .close();
  c.fill(
    yuleBody,
    linear(165, 820, 155, 920, [
      [0, hex("#633520")],
      [0.42, hex("#3F2012")],
      [1, hex("#210E07")],
    ])
  );

  // Organic sculpted chocolate wood-bark ridges & knot whorls (clipped inside yuleBody!)
  c.setClip(yuleBody);
  const barkCurves: Array<[number, number, number, number, number, number, string, number]> = [
    [62, 846, 118, 838, 178, 850, "#7A452B", 2.4],
    [60, 853, 124, 846, 238, 854, "#1D0B05", 2.8],
    [66, 866, 140, 874, 236, 865, "#6E3D25", 2.2],
    [58, 873, 142, 882, 240, 872, "#1A0A04", 3.0],
    [64, 888, 112, 881, 165, 892, "#5E321D", 2.0],
    [68, 896, 152, 904, 242, 894, "#1A0A04", 2.8],
  ];
  for (const [x0, y0, cxB, cyB, x1, y1, colB, wB] of barkCurves) {
    c.stroke(new VPath().moveTo(x0, y0).quadTo(cxB, cyB, x1, y1, 14), { width: wB, color: colB, alpha: 0.88 });
  }
  // Bark knot whorl
  c.stroke(new VPath().ellipse(136, 868, 14, 6, 0.12).close(), { width: 1.8, color: "#1D0B05", alpha: 0.8 });

  // Feathery scalloped powdered-sugar snowdrift dusted along top ridge (not a flat oval sticker!)
  const sugarDrift = new VPath()
    .moveTo(72, 834)
    .cubicTo(124, 818, 202, 820, 248, 835, 16)
    .quadTo(226, 846, 206, 841, 8)
    .quadTo(186, 851, 164, 843, 8)
    .quadTo(140, 852, 116, 842, 8)
    .quadTo(92, 849, 72, 834, 8)
    .close();
  c.fill(
    sugarDrift,
    linear(160, 820, 160, 852, [
      [0, hex("#FFFFFF"), 0.92],
      [0.7, hex("#FAF0E4"), 0.65],
      [1, hex("#FAF0E4"), 0.15],
    ])
  );
  c.clearClip();
  c.stroke(yuleBody, { width: 3.0, color: INK_HERO });

  // Cut right end-face with sponge & chocolate ganache spiral swirl
  const yuleEnd = new VPath().ellipse(252, 873, 27, 38, 0.06).close();
  c.fill(
    yuleEnd,
    radial(250, 870, 30, 40, [
      [0, hex("#FCE6BE")],
      [0.7, hex("#E9C68E")],
      [1, hex("#C89B5E")],
    ])
  );
  c.stroke(yuleEnd, { width: 2.8, color: INK_HERO });

  const swirl = new VPath();
  for (let i = 0; i <= 42; i++) {
    const t = i / 42;
    const ang = t * Math.PI * 4.3;
    const sx = 252 + Math.cos(ang) * (2.5 + t * 19);
    const sy = 873 + Math.sin(ang) * (3.5 + t * 27);
    if (i === 0) swirl.moveTo(sx, sy);
    else swirl.lineTo(sx, sy);
  }
  c.stroke(swirl, { width: 3.5, color: "#3C1D10", taperStart: 0.15, taperEnd: 0.15 });

  // 2 cute miniature meringue mushrooms nestled on the Yule log platter!
  for (const [mx, my, mScale] of [
    [88, 916, 1.0],
    [112, 923, 0.82],
  ]) {
    const stem = new VPath().roundRect(mx - 4 * mScale, my - 4 * mScale, 8 * mScale, 11 * mScale, 3);
    c.fill(stem, solid("#FAF0E2"));
    c.stroke(stem, { width: 1.6, color: INK_HERO });
    const cap = new VPath()
      .moveTo(mx - 11 * mScale, my - 2 * mScale)
      .cubicTo(mx - 10 * mScale, my - 15 * mScale, mx + 10 * mScale, my - 15 * mScale, mx + 11 * mScale, my - 2 * mScale, 12)
      .close();
    c.fill(
      cap,
      radial(mx - 2, my - 9 * mScale, 12 * mScale, 10 * mScale, [
        [0, hex("#FFFDF9")],
        [0.7, hex("#EAD8C0")],
        [1, hex("#A67249")], // cocoa-dusted mushroom rim
      ])
    );
    c.stroke(cap, { width: 1.7, color: INK_HERO });
  }

  // Glossy Holly Leaves & Crimson Berries crowning the Yule log
  drawHollyLeaf(c, 152, 825, -2.55, 34, 12.5, "#2B7A43", "#154223", 2.1, INK_HERO);
  drawHollyLeaf(c, 156, 825, -0.45, 34, 12.5, "#348E4E", "#1A4F2A", 2.1, INK_HERO);
  drawHollyLeaf(c, 154, 823, -1.5, 27, 10, "#40A25B", "#1F5B31", 1.9, INK_HERO);
  drawBerry(c, 149, 824, 5.8, 1.7, INK_HERO);
  drawBerry(c, 160, 825, 5.8, 1.7, INK_HERO);
  drawBerry(c, 154, 816, 6.0, 1.7, INK_HERO);

  // BOTTOM-RIGHT FOREGROUND COUNTER: TRUE 3D FORESHORTENED METALLIC CAT-HEAD COOKIE CUTTER,
  // 3D PEPPERMINT CANDY CANE & HALF-NIBBLED GINGERBREAD MOUSE!
  // 1) Tiny half-nibbled spiced gingerbread mouse (cat chef's secret taste-test!) at (412, 944)
  c.fill(new VPath().ellipse(409, 949, 22, 11).close(), solid("#3B1C09", 0.38));
  // Thin piped white icing mouse tail
  c.stroke(new VPath().moveTo(392, 944).quadTo(376, 938, 380, 929, 10), {
    width: 2.4,
    color: "#FFF9EE",
    taperEnd: 0.4,
  });
  const mouseCookie = new VPath()
    .moveTo(392, 944)
    .cubicTo(396, 932, 416, 930, 428, 938, 12)
    // Cute bite taken out of right nose end!
    .quadTo(423, 943, 427, 948, 6)
    .cubicTo(414, 954, 395, 952, 392, 944, 12)
    .close();
  c.fill(mouseCookie, solid("#B45F24"));
  c.stroke(mouseCookie, { width: 2.1, color: INK_HERO });
  const mouseEar = new VPath().circle(416, 933, 6.2).close();
  c.fill(mouseEar, solid("#C87233"));
  c.stroke(mouseEar, { width: 1.9, color: INK_HERO });
  // Little cookie crumbs beside the bite!
  for (const [crX, crY, crR] of [
    [435, 943, 2.0],
    [441, 948, 1.6],
    [433, 952, 1.5],
  ]) {
    c.fill(new VPath().circle(crX, crY, crR).close(), solid("#C46D2E"));
  }

  // 2) Foreshortened 3D Metallic Tin Cat-Head Cookie Cutter lying flat on perspective counter (cx = 484, cy = 918)
  const buildCatCutterPts = (ox: number, oy: number): Pt[] => [
    [ox - 27, oy - 3],
    [ox - 32, oy - 20], // left ear tip (foreshortened in Y by 0.54!)
    [ox - 14, oy - 12],
    [ox, oy - 14],
    [ox + 14, oy - 12],
    [ox + 32, oy - 20], // right ear tip
    [ox + 27, oy - 3],
    [ox + 30, oy + 7],
    [ox + 18, oy + 16],
    [ox, oy + 18],
    [ox - 18, oy + 16],
    [ox - 30, oy + 7],
  ];
  const cutTop = buildCatCutterPts(484, 912);
  const cutBot = buildCatCutterPts(484, 924); // 12px extruded vertical tin ribbon wall!

  // Leftward cast shadow on oak counter
  c.stroke(poly(buildCatCutterPts(478, 927)), { width: 6.0, color: "#361907", alpha: 0.38 });

  // Back inner wall of tin cookie cutter (visible through top opening!)
  const backWall = poly([cutTop[0], cutTop[1], cutTop[2], cutTop[3], cutTop[4], cutTop[5], cutTop[6], cutBot[6], cutBot[5], cutBot[4], cutBot[3], cutBot[2], cutBot[1], cutBot[0]]);
  c.fill(
    backWall,
    linear(452, 895, 516, 920, [
      [0, hex("#687482")],
      [0.5, hex("#9AA7B5")],
      [1, hex("#596470")],
    ])
  );
  c.stroke(backWall, { width: 2.0, color: INK_HERO });

  // Front outer vertical metallic tin ribbon wall
  const frontWall = poly([cutTop[6], cutTop[7], cutTop[8], cutTop[9], cutTop[10], cutTop[11], cutTop[0], cutBot[0], cutBot[11], cutBot[10], cutBot[9], cutBot[8], cutBot[7], cutBot[6]]);
  c.fill(
    frontWall,
    linear(452, 915, 516, 938, [
      [0, hex("#8B99A8")],
      [0.45, hex("#E6EEF7")], // bright metallic specular gleam!
      [0.8, hex("#9AA8B8")],
      [1, hex("#687482")],
    ])
  );
  c.stroke(frontWall, { width: 2.2, color: INK_HERO });

  // Gleaming rolled top tin rim of 3D cat-head cookie cutter
  const topRimPath = poly(cutTop);
  c.stroke(topRimPath, { width: 4.2, color: INK_HERO });
  c.stroke(topRimPath, { width: 2.3, color: "#F5FAFF" });

  // 3) Foreshortened 3D Peppermint Candy Cane lying at perspective angle (x = 536..598, y = 895..968)
  const caneShadow = new VPath()
    .moveTo(532, 966)
    .lineTo(564, 907)
    .cubicTo(572, 892, 598, 898, 588, 915, 12)
    .lineTo(582, 924);
  c.stroke(caneShadow, { width: 12.0, color: "#361907", alpha: 0.4 });

  const cane = new VPath()
    .moveTo(538, 964)
    .lineTo(568, 904)
    .cubicTo(576, 889, 601, 895, 592, 912, 14)
    .lineTo(586, 921);
  c.stroke(cane, { width: 12.2, color: INK_HERO });
  c.stroke(cane, { width: 7.8, color: "#EAE0D5" });
  c.stroke(cane, { width: 5.4, color: "#FFFFFF" });
  for (let st = 0; st < 6; st++) {
    const t = st / 5.2;
    const cxS = 540 + (568 - 540) * t;
    const cyS = 959 + (904 - 959) * t;
    c.stroke(new VPath().moveTo(cxS - 3.6, cyS - 1.2).lineTo(cxS + 3.6, cyS + 2.2), {
      width: 4.4,
      color: "#D4212A",
    });
  }
  // Glossy cylindrical highlight along candy cane
  c.stroke(new VPath().moveTo(540, 960).lineTo(568, 904), { width: 1.6, color: "#FFFFFF", alpha: 0.85 });

  // --------------------------------------------------------------------------
  // LAYER 12: HERO TUXEDO CAT OVERHAUL — PLUMED TAIL, BENT TIPTOE ANKLES,
  //           FURRY FOREARMS, PINCHED PIPING BAG & CAUGHT-IN-THE-ACT GAZE!
  // --------------------------------------------------------------------------
  // 12A. Plush Sculpted Tapered Plumed S-Tail with Feathered White Tip & Soft Oven Rim-Wash!
  const tailPoly = new VPath()
    .moveTo(616, 614)
    .cubicTo(656, 616, 688, 580, 682, 534, 18)
    .cubicTo(678, 510, 662, 506, 664, 522, 12)
    // Feathered 3-tuft snowy tip contour
    .lineTo(656, 528)
    .lineTo(651, 517)
    .lineTo(648, 505)
    .cubicTo(650, 486, 694, 484, 704, 524, 16)
    .cubicTo(715, 576, 676, 634, 618, 634, 18)
    .close();
  c.fill(
    tailPoly,
    linear(650, 560, 712, 560, [
      [0, hex("#1A171C")],
      [0.72, hex("#262026")],
      [1, hex("#7E4924")],
    ])
  );
  c.setClip(tailPoly);
  // Soft feathered warm amber firelight wash along right plume of tail (NO neon stripe!)
  c.glow(706, 558, 28, 72, [
    [0, hex("#FFB64D"), 0.72],
    [0.6, hex("#E07828"), 0.28],
    [1, hex("#E07828"), 0],
  ]);
  // Feathered snowy-white tail tip with fur-tuft zig-zag border
  const whitePlumeTip = poly([
    [644, 500],
    [676, 488],
    [676, 516],
    [668, 514],
    [664, 526],
    [656, 520],
    [650, 530],
    [644, 518],
  ]);
  c.fill(
    whitePlumeTip,
    linear(648, 495, 672, 526, [
      [0, hex("#FFFFFF")],
      [1, hex("#E6D4BC")],
    ])
  );
  c.clearClip();
  c.stroke(tailPoly, { width: 3.1, color: INK_HERO });

  // 12B. Bent Tiptoe Feline Hind Ankles/Hocks Straining Eagerly on Top Pine Step!
  for (const [px, py] of [
    [580, 691],
    [620, 695],
  ]) {
    c.fill(new VPath().ellipse(px - 3, py + 4, 18, 6.0).close(), solid("#3B1C08", 0.45));
    // Curved feline hock bent slightly backward at (px + 10, py - 24) rising onto tiptoes!
    const hock = new VPath()
      .moveTo(px - 8, py - 44)
      .quadTo(px + 2, py - 24, px - 9, py - 6, 10)
      .lineTo(px + 9, py - 5)
      .quadTo(px + 20, py - 22, px + 14, py - 44, 10)
      .close();
    c.fill(
      hock,
      linear(px - 10, py - 25, px + 18, py - 25, [
        [0, hex("#1A171C")],
        [0.78, hex("#252026")],
        [1, hex("#754320")],
      ])
    );
    c.stroke(hock, { width: 2.9, color: INK_HERO });

    // Arched tiptoe snowy-white mitten hind paw
    const hpaw = new VPath()
      .moveTo(px - 16, py - 1)
      .cubicTo(px - 17, py - 13, px + 6, py - 14, px + 11, py - 3, 12)
      .quadTo(px, py + 6, px - 16, py - 1, 10)
      .close();
    c.fill(
      hpaw,
      linear(px - 15, py - 12, px + 10, py + 5, [
        [0, hex("#FFFFFF")],
        [1, hex("#DECBB4")],
      ])
    );
    c.stroke(hpaw, { width: 2.9, color: INK_HERO });
    c.stroke(new VPath().moveTo(px - 9, py - 4).lineTo(px - 9, py + 3), { width: 1.7, color: INK_HERO });
    c.stroke(new VPath().moveTo(px - 2, py - 4).lineTo(px - 2, py + 4), { width: 1.7, color: INK_HERO });
  }

  // 12C. Plump Tuxedo Torso with Seamless Neck-to-Shoulder Arch (zero background pinhole gaps!)
  const torso = new VPath()
    .moveTo(456, 426)
    .lineTo(508, 404)
    .lineTo(566, 424)
    .cubicTo(620, 474, 646, 586, 630, 650, 22)
    .quadTo(594, 672, 550, 656, 12)
    .cubicTo(484, 596, 436, 480, 456, 426, 22)
    .close();
  c.fill(
    torso,
    linear(445, 510, 642, 540, [
      [0, hex("#26242E")], // cool shadow left
      [0.58, hex("#18151A")],
      [0.88, hex("#322420")],
      [1, hex("#7E4822")],
    ])
  );
  // Soft feathered warm amber firelight wash clipped cleanly inside right torso contour!
  c.setClip(torso);
  c.glow(638, 545, 36, 125, [
    [0, hex("#FFB54C"), 0.68],
    [0.55, hex("#D97126"), 0.25],
    [1, hex("#D97126"), 0],
  ]);
  c.clearClip();
  c.stroke(torso, { width: 3.3, color: INK_HERO });

  // 12D. Seamless Fluffy White Chest Bib & Festive Holly-Red Baker's Apron!
  // Apron white neck straps resting cleanly on dark tuxedo fur shoulders (zero wall gaps!)
  const neckStrap = new VPath()
    .moveTo(476, 434)
    .quadTo(468, 460, 474, 482, 8)
    .moveTo(546, 432)
    .quadTo(554, 458, 550, 482, 8);
  c.stroke(neckStrap, { width: 5.8, color: INK_HERO });
  c.stroke(neckStrap, { width: 3.4, color: "#FFF9F0" });

  // Fluffy snowy-white tuxedo chest bib with tufted fur scallops
  const chestBib = new VPath()
    .moveTo(476, 426)
    .cubicTo(468, 448, 472, 470, 484, 484, 12)
    .lineTo(492, 492)
    .lineTo(498, 486)
    .lineTo(508, 496)
    .lineTo(517, 486)
    .lineTo(525, 491)
    .cubicTo(544, 476, 548, 450, 540, 426, 12)
    .close();
  c.fill(
    chestBib,
    radial(508, 456, 42, 38, [
      [0, hex("#FFFFFF")],
      [0.75, hex("#F4E7D4")],
      [1, hex("#D4BEA2")],
    ])
  );
  c.stroke(chestBib, { width: 2.7, color: INK_HERO });

  // Festive holly-red baker's apron wrapping plump belly
  const apron = new VPath()
    .moveTo(470, 476)
    .quadTo(512, 486, 554, 474, 12)
    .lineTo(570, 546)
    .cubicTo(608, 566, 628, 608, 622, 654, 18)
    .quadTo(576, 675, 530, 654, 14)
    .cubicTo(496, 618, 472, 564, 468, 526, 18)
    .close();
  c.fill(
    apron,
    linear(468, 490, 626, 645, [
      [0, hex("#CF222A")],
      [0.45, hex("#E33840")],
      [0.82, hex("#9E141B")],
      [1, hex("#D9532A")], // warm hearth glow on right apron hem
    ])
  );
  c.stroke(new VPath().moveTo(526, 558).quadTo(534, 612, 548, 656, 12), {
    width: 2.1,
    color: "#730B11",
    alpha: 0.55,
    taperStart: 0.2,
  });
  c.stroke(new VPath().moveTo(568, 560).quadTo(586, 606, 592, 654, 12), {
    width: 1.9,
    color: "#730B11",
    alpha: 0.5,
    taperStart: 0.2,
  });
  const pocket = new VPath()
    .moveTo(526, 578)
    .lineTo(574, 580)
    .lineTo(571, 618)
    .quadTo(548, 626, 525, 616, 8)
    .close();
  c.fill(pocket, solid("#B0181F"));
  c.stroke(pocket, { width: 2.1, color: INK_HERO });
  drawFlourPawprint(c, 550, 600, -0.25, 0.62, 0.68);
  c.glow(498, 512, 16, 12, [
    [0, hex("#FFFDF9"), 0.5],
    [1, hex("#FFFDF9"), 0],
  ]);
  c.stroke(apron, { width: 3.1, color: INK_HERO });

  // Crisp white apron waist-ties & bow at right hip
  const waistTie = new VPath().moveTo(470, 544).quadTo(548, 562, 624, 558, 14);
  c.stroke(waistTie, { width: 7.0, color: INK_HERO });
  c.stroke(waistTie, { width: 4.2, color: "#FFFDF9" });
  for (const [dx, dy] of [
    [18, -12],
    [20, 10],
  ]) {
    const bLoop = new VPath()
      .moveTo(624, 558)
      .quadTo(624 + dx, 558 + dy - 7, 624 + dx + 4, 558 + dy, 8)
      .quadTo(624 + dx - 4, 558 + dy + 7, 624, 558, 8)
      .close();
    c.fill(bLoop, solid("#FFF9EE"));
    c.stroke(bLoop, { width: 2.2, color: INK_HERO });
  }
  c.stroke(new VPath().moveTo(624, 560).quadTo(636, 582, 633, 604, 8), { width: 4.6, color: INK_HERO });
  c.stroke(new VPath().moveTo(624, 560).quadTo(636, 582, 633, 604, 8), { width: 2.7, color: "#FFF9EE" });

  // 12E. Organic Bent Furry Forearms, Pinched Canvas Piping Bag, Fluted Brass Star Nozzle & Streaming Icing!
  // Left bent furry shoulder, elbow tuft & tapering wrist curving behind lower barrel of bag
  const armL = new VPath()
    .moveTo(466, 444)
    .cubicTo(432, 466, 412, 504, 414, 530, 14)
    // Cute furry elbow tufts!
    .lineTo(407, 534)
    .lineTo(415, 540)
    .lineTo(410, 546)
    .quadTo(420, 564, 438, 574, 10)
    .lineTo(458, 554)
    .quadTo(444, 534, 446, 514, 10)
    .quadTo(452, 488, 482, 468, 10)
    .close();
  c.fill(
    armL,
    linear(408, 460, 476, 568, [
      [0, hex("#2F2D3A")], // subtle cool left highlight
      [0.4, hex("#221E25")],
      [1, hex("#161318")],
    ])
  );
  c.stroke(armL, { width: 3.2, color: INK_HERO });

  // ROYAL-ICING CANVAS PIPING BAG PINCHED UNDER BOTH PAWS + FLUTED BRASS STAR TIP!
  const nozX = activeNozzleTarget[0];
  const nozY = activeNozzleTarget[1];
  const bagTopX = 502;
  const bagTopY = 488;

  // Glossy active white royal-icing S-ribbon streaming directly out of brass star tip onto Cookie #2's right ear!
  const streamPath = new VPath()
    .moveTo(nozX + 5, nozY - 8)
    .cubicTo(nozX + 1, nozY - 3, nozX + 2, nozY + 1, nozX - 2, nozY + 3, 10);
  c.stroke(streamPath, { width: 7.2, color: INK_HERO, alpha: 0.65 });
  c.stroke(streamPath, { width: 4.6, color: "#FFFFFF" });

  // Fluted conical brass star piping nozzle (positioned slightly above ear tip so streaming ribbon is crystal clear!)
  const nozzle = poly([
    [nozX + 2, nozY - 7],
    [nozX + 6, nozY - 9],
    [nozX + 13, nozY - 26],
    [nozX + 27, nozY - 17],
    [nozX + 9, nozY - 5],
  ]);
  c.fill(
    nozzle,
    linear(nozX + 5, nozY - 26, nozX + 27, nozY - 6, [
      [0, hex("#FFF2AD")],
      [0.5, hex("#DDA33B")],
      [1, hex("#8A5712")],
    ])
  );
  c.stroke(new VPath().moveTo(nozX + 17, nozY - 23).lineTo(nozX + 6, nozY - 7), {
    width: 1.2,
    color: "#FFFBE0",
    alpha: 0.8,
  });
  c.stroke(nozzle, { width: 2.5, color: INK_HERO });

  // Pinched & compressed cream-canvas piping bag (visibly indented where paws squeeze it!)
  const bagBody = new VPath()
    .moveTo(nozX + 13, nozY - 25)
    // Indented left waist under lower paw grip
    .cubicTo(436, 566, 446, 554, 448, 536, 14)
    .cubicTo(450, 514, 468, 498, bagTopX - 10, bagTopY + 10, 14)
    .quadTo(bagTopX + 6, bagTopY + 6, bagTopX + 12, bagTopY + 20, 10)
    // Bulging compressed canvas waist between & below paws!
    .cubicTo(516, 526, 496, 542, 494, 556, 14)
    .cubicTo(492, 574, 474, 586, nozX + 27, nozY - 17, 14)
    .close();
  c.fill(
    bagBody,
    linear(442, 502, 508, 584, [
      [0, hex("#FFF9EC")],
      [0.52, hex("#EFE0C4")],
      [1, hex("#C2A780")],
    ])
  );
  // Radial fabric squeeze tension folds under both gripping paws!
  c.stroke(
    new VPath()
      .moveTo(476, 528)
      .quadTo(466, 544, 456, 554, 10)
      .moveTo(484, 538)
      .quadTo(476, 560, 462, 576, 10),
    { width: 1.7, color: "#AC906A", alpha: 0.78 }
  );
  c.stroke(bagBody, { width: 2.9, color: INK_HERO });

  const bagTwist = poly([
    [bagTopX - 6, bagTopY + 12],
    [bagTopX - 2, bagTopY - 8],
    [bagTopX + 11, bagTopY - 2],
    [bagTopX + 23, bagTopY + 6],
    [bagTopX + 10, bagTopY + 18],
  ]);
  c.fill(bagTwist, solid("#EADAC0"));
  c.stroke(bagTwist, { width: 2.5, color: INK_HERO });

  // LEFT 3-TOED WHITE MITTEN PAW genuinely wrapping & curling around lower neck of piping bag!
  const pawL = new VPath()
    .moveTo(433, 556)
    .cubicTo(442, 546, 462, 548, 465, 558, 10)
    .quadTo(468, 566, 461, 571, 8)
    .quadTo(464, 579, 454, 581, 8)
    .cubicTo(438, 582, 427, 568, 433, 556, 10)
    .close();
  c.fill(
    pawL,
    radial(448, 562, 20, 16, [
      [0, hex("#FFFFFF")],
      [0.75, hex("#F2E4D1")],
      [1, hex("#CEB89D")],
    ])
  );
  c.stroke(pawL, { width: 3.0, color: INK_HERO });
  c.stroke(
    new VPath()
      .moveTo(451, 560)
      .quadTo(458, 561, 463, 559, 6)
      .moveTo(449, 569)
      .quadTo(456, 571, 461, 570, 6),
    { width: 1.9, color: INK_HERO }
  );

  // RIGHT BENT FURRY FOREARM & 3-TOED WHITE MITTEN PAW squeezing top bulb of piping bag!
  const armR = new VPath()
    .moveTo(564, 444)
    .cubicTo(582, 478, 576, 512, 558, 528, 14)
    // Cute furry right elbow tufts!
    .lineTo(564, 533)
    .lineTo(552, 536)
    .quadTo(528, 548, 498, 546, 12)
    .lineTo(492, 520)
    .cubicTo(526, 516, 544, 492, 538, 450, 14)
    .close();
  c.fill(
    armR,
    linear(494, 495, 580, 505, [
      [0, hex("#252027")],
      [0.72, hex("#19161B")],
      [1, hex("#7E4722")],
    ])
  );
  c.setClip(armR);
  c.glow(578, 492, 24, 54, [
    [0, hex("#FFB64D"), 0.68],
    [1, hex("#E07828"), 0],
  ]);
  c.clearClip();
  c.stroke(armR, { width: 3.2, color: INK_HERO });

  const pawR = new VPath()
    .moveTo(500, 520)
    .cubicTo(488, 512, 468, 518, 466, 528, 10)
    .quadTo(463, 536, 471, 540, 8)
    .quadTo(469, 548, 480, 549, 8)
    .cubicTo(496, 550, 506, 534, 500, 520, 10)
    .close();
  c.fill(
    pawR,
    radial(484, 531, 20, 16, [
      [0, hex("#FFFFFF")],
      [0.75, hex("#F2E4D1")],
      [1, hex("#CEB89D")],
    ])
  );
  c.stroke(pawR, { width: 3.0, color: INK_HERO });
  c.stroke(
    new VPath()
      .moveTo(468, 529)
      .quadTo(475, 530, 481, 528, 6)
      .moveTo(471, 539)
      .quadTo(478, 540, 483, 538, 6),
    { width: 1.9, color: INK_HERO }
  );

  // Soft airborne poof of white flour dust hovering beside the squeezed piping bag & muzzle!
  c.glow(422, 502, 22, 16, [
    [0, hex("#FFFFFF"), 0.36],
    [0.6, hex("#FFF8EE"), 0.14],
    [1, hex("#FFF8EE"), 0],
  ]);

  // 12F. TILTED (-6.6 DEG) 3/4 HERO CAT HEAD, ASYMMETRIC STARTLED EARS,
  //      CAUGHT-IN-THE-ACT SIDELONG EMERALD GAZE, BOLD FLOUR SMUDGE & GUILTY "O" MOUTH!
  const headCx = 504;
  const headCy = 380;
  const headTilt = -0.115; // ~-6.6 deg head tilt toward cookies!
  const hCos = Math.cos(headTilt);
  const hSin = Math.sin(headTilt);
  const ftr = (lx: number, ly: number): Pt => [headCx + lx * hCos - ly * hSin, headCy + lx * hSin + ly * hCos];

  // Asymmetrical Startled Cat Ears!
  // Left Ear: perked high & alert!
  const earLP = poly([]);
  void earLP;
  const earLPath = new VPath()
    .moveTo(ftr(-54, -22)[0], ftr(-54, -22)[1])
    .cubicTo(ftr(-70, -68)[0], ftr(-70, -68)[1], ftr(-62, -98)[0], ftr(-62, -98)[1], ftr(-50, -101)[0], ftr(-50, -101)[1], 14)
    .cubicTo(ftr(-34, -95)[0], ftr(-34, -95)[1], ftr(-20, -70)[0], ftr(-20, -70)[1], ftr(-14, -46)[0], ftr(-14, -46)[1], 14)
    .close();
  c.fill(earLPath, solid("#1D191F"));
  c.stroke(earLPath, { width: 3.3, color: INK_HERO });

  const earLIn = new VPath()
    .moveTo(ftr(-48, -32)[0], ftr(-48, -32)[1])
    .quadTo(ftr(-56, -72)[0], ftr(-56, -72)[1], ftr(-48, -87)[0], ftr(-48, -87)[1], 10)
    .quadTo(ftr(-34, -72)[0], ftr(-34, -72)[1], ftr(-25, -46)[0], ftr(-25, -46)[1], 10)
    .close();
  c.fill(
    earLIn,
    linear(ftr(-52, -86)[0], ftr(-52, -86)[1], ftr(-28, -34)[0], ftr(-28, -34)[1], [
      [0, hex("#F5A89E")],
      [1, hex("#CC6F66")],
    ])
  );
  // Fluffy white ear-furnishing tufts
  c.stroke(
    new VPath()
      .moveTo(ftr(-44, -36)[0], ftr(-44, -36)[1])
      .lineTo(ftr(-51, -50)[0], ftr(-51, -50)[1])
      .moveTo(ftr(-37, -40)[0], ftr(-37, -40)[1])
      .lineTo(ftr(-44, -55)[0], ftr(-44, -55)[1]),
    { width: 2.0, color: "#FFF8EE", alpha: 0.85, taperEnd: 0.4 }
  );

  // Right Ear: swiveled slightly outward/sideways listening for human footsteps!
  const earRPath = new VPath()
    .moveTo(ftr(18, -46)[0], ftr(18, -46)[1])
    .cubicTo(ftr(34, -76)[0], ftr(34, -76)[1], ftr(58, -94)[0], ftr(58, -94)[1], ftr(72, -90)[0], ftr(72, -90)[1], 14)
    .cubicTo(ftr(80, -83)[0], ftr(80, -83)[1], ftr(78, -52)[0], ftr(78, -52)[1], ftr(56, -16)[0], ftr(56, -16)[1], 14)
    .close();
  c.fill(
    earRPath,
    linear(ftr(24, -50)[0], ftr(24, -50)[1], ftr(78, -65)[0], ftr(78, -65)[1], [
      [0, hex("#1D191F")],
      [0.78, hex("#2A2226")],
      [1, hex("#8C5228")], // warm oven rim
    ])
  );
  c.stroke(earRPath, { width: 3.3, color: INK_HERO });

  const earRIn = new VPath()
    .moveTo(ftr(30, -44)[0], ftr(30, -44)[1])
    .quadTo(ftr(50, -68)[0], ftr(50, -68)[1], ftr(66, -78)[0], ftr(66, -78)[1], 10)
    .quadTo(ftr(68, -58)[0], ftr(68, -58)[1], ftr(50, -28)[0], ftr(50, -28)[1], 10)
    .close();
  c.fill(
    earRIn,
    linear(ftr(66, -78)[0], ftr(66, -78)[1], ftr(34, -32)[0], ftr(34, -32)[1], [
      [0, hex("#F7B2A6")],
      [1, hex("#CC6F66")],
    ])
  );
  c.stroke(
    new VPath()
      .moveTo(ftr(39, -38)[0], ftr(39, -38)[1])
      .lineTo(ftr(51, -50)[0], ftr(51, -50)[1])
      .moveTo(ftr(46, -32)[0], ftr(46, -32)[1])
      .lineTo(ftr(58, -44)[0], ftr(58, -44)[1]),
    { width: 2.0, color: "#FFF8EE", alpha: 0.85, taperEnd: 0.4 }
  );

  // Broad expressive tilted cat head silhouette with fluffy cheek ruffs
  const headShape = new VPath()
    .moveTo(ftr(0, -56)[0], ftr(0, -56)[1])
    .cubicTo(ftr(38, -56)[0], ftr(38, -56)[1], ftr(62, -32)[0], ftr(62, -32)[1], ftr(64, -4)[0], ftr(64, -4)[1], 16)
    .lineTo(ftr(74, 6)[0], ftr(74, 6)[1])
    .lineTo(ftr(64, 14)[0], ftr(64, 14)[1])
    .lineTo(ftr(71, 24)[0], ftr(71, 24)[1])
    .cubicTo(ftr(56, 48)[0], ftr(56, 48)[1], ftr(26, 58)[0], ftr(26, 58)[1], ftr(-3, 58)[0], ftr(-3, 58)[1], 16)
    .cubicTo(ftr(-32, 58)[0], ftr(-32, 58)[1], ftr(-58, 48)[0], ftr(-58, 48)[1], ftr(-71, 22)[0], ftr(-71, 22)[1], 16)
    .lineTo(ftr(-64, 12)[0], ftr(-64, 12)[1])
    .lineTo(ftr(-74, 4)[0], ftr(-74, 4)[1])
    .lineTo(ftr(-64, -5)[0], ftr(-64, -5)[1])
    .cubicTo(ftr(-62, -32)[0], ftr(-62, -32)[1], ftr(-38, -56)[0], ftr(-38, -56)[1], ftr(0, -56)[0], ftr(0, -56)[1], 16)
    .close();

  c.fill(
    headShape,
    linear(ftr(-70, 0)[0], ftr(-70, 0)[1], ftr(72, 10)[0], ftr(72, 10)[1], [
      [0, hex("#2A2A38")], // subtle cool moonlight kiss on left cheek ruff
      [0.25, hex("#1D1920")],
      [0.72, hex("#18151A")],
      [1, hex("#6E3F20")], // warm oven bounce on right cheek
    ])
  );

  c.setClip(headShape);
  // Soft warm amber oven rim-wash on right cheek & temple + cool pale winter-blue moonlight rim on far-left cheek!
  c.glow(ftr(68, 4)[0], ftr(68, 4)[1], 24, 46, [
    [0, hex("#FFB54D"), 0.7],
    [1, hex("#E07828"), 0],
  ]);
  c.glow(ftr(-69, 4)[0], ftr(-69, 4)[1], 18, 40, [
    [0, hex("#8AC0FA"), 0.36],
    [1, hex("#8AC0FA"), 0],
  ]);

  // 3/4 shifted Snowy-White Tuxedo Muzzle, Peanut Whisker Pads & Chin (muzzle center at lx = -4.5)
  const mzX = -4.5;
  const whiteMuzzle = new VPath()
    .moveTo(ftr(mzX, -9)[0], ftr(mzX, -9)[1])
    .cubicTo(ftr(mzX - 10, 12)[0], ftr(mzX - 10, 12)[1], ftr(-50, 14)[0], ftr(-50, 14)[1], ftr(-49, 36)[0], ftr(-49, 36)[1], 16)
    .cubicTo(ftr(-46, 62)[0], ftr(-46, 62)[1], ftr(43, 62)[0], ftr(43, 62)[1], ftr(43, 36)[0], ftr(43, 36)[1], 16)
    .cubicTo(ftr(43, 14)[0], ftr(43, 14)[1], ftr(mzX + 10, 12)[0], ftr(mzX + 10, 12)[1], ftr(mzX, -9)[0], ftr(mzX, -9)[1], 16)
    .close();
  c.fill(
    whiteMuzzle,
    radial(ftr(mzX + 4, 28)[0], ftr(mzX + 4, 28)[1], 48, 38, [
      [0, hex("#FFFFFF")],
      [0.74, hex("#F5E8D6")],
      [1, hex("#D2BCA0")],
    ])
  );

  // Soft brow cast shadow directly underneath the snug baker's toque headband!
  c.fill(
    poly([ftr(-46, -56), ftr(46, -56), ftr(44, -35), ftr(-44, -35)]),
    solid("#0D0A0E", 0.45)
  );
  c.clearClip();

  c.stroke(headShape, { width: 3.4, color: INK_HERO });

  // Guilty Startled Feline Mouth: inverted-Y cat upper lip parting directly into a small startled "o"!
  const mouthO = new VPath()
    .moveTo(ftr(mzX, 27.2)[0], ftr(mzX, 27.2)[1])
    .cubicTo(ftr(mzX + 6.5, 29)[0], ftr(mzX + 6.5, 29)[1], ftr(mzX + 5.5, 39)[0], ftr(mzX + 5.5, 39)[1], ftr(mzX, 39.5)[0], ftr(mzX, 39.5)[1], 10)
    .cubicTo(ftr(mzX - 5.5, 39)[0], ftr(mzX - 5.5, 39)[1], ftr(mzX - 6.5, 29)[0], ftr(mzX - 6.5, 29)[1], ftr(mzX, 27.2)[0], ftr(mzX, 27.2)[1], 10)
    .close();
  c.fill(mouthO, solid("#6E1D25"));
  c.setClip(mouthO);
  c.fill(new VPath().circle(ftr(mzX, 37.5)[0], ftr(mzX, 37.5)[1], 4.5).close(), solid("#E87A82"));
  c.clearClip();
  c.stroke(mouthO, { width: 2.1, color: INK_HERO });

  // Feline philtrum & upturned startled whisker-pad curves meeting directly at mouth apex (mzX, 27.2)!
  const philtrum = new VPath()
    .moveTo(ftr(mzX, 20.5)[0], ftr(mzX, 20.5)[1])
    .lineTo(ftr(mzX, 27.2)[0], ftr(mzX, 27.2)[1])
    .moveTo(ftr(mzX - 15, 30.5)[0], ftr(mzX - 15, 30.5)[1])
    .quadTo(ftr(mzX - 8, 31.5)[0], ftr(mzX - 8, 31.5)[1], ftr(mzX, 27.2)[0], ftr(mzX, 27.2)[1], 8)
    .quadTo(ftr(mzX + 8, 31.5)[0], ftr(mzX + 8, 31.5)[1], ftr(mzX + 15, 30.5)[0], ftr(mzX + 15, 30.5)[1], 8);
  c.stroke(philtrum, { width: 2.2, color: INK_HERO });

  // Rosy-Pink Triangular Feline Nose
  const nose = new VPath()
    .moveTo(ftr(mzX - 7.5, 12)[0], ftr(mzX - 7.5, 12)[1])
    .quadTo(ftr(mzX, 9.5)[0], ftr(mzX, 9.5)[1], ftr(mzX + 7.5, 12)[0], ftr(mzX + 7.5, 12)[1], 8)
    .quadTo(ftr(mzX + 5.5, 20)[0], ftr(mzX + 5.5, 20)[1], ftr(mzX, 21)[0], ftr(mzX, 21)[1], 8)
    .quadTo(ftr(mzX - 5.5, 20)[0], ftr(mzX - 5.5, 20)[1], ftr(mzX - 7.5, 12)[0], ftr(mzX - 7.5, 12)[1], 8)
    .close();
  c.fill(
    nose,
    linear(ftr(mzX - 6, 10)[0], ftr(mzX - 6, 10)[1], ftr(mzX + 6, 21)[0], ftr(mzX + 21, 21)[1], [
      [0, hex("#FFAAB0")],
      [1, hex("#DA6470")],
    ])
  );
  c.stroke(nose, { width: 2.1, color: INK_HERO });

  // BOLD CHALKY WHITE GOUACHE FLOUR SMUDGES on pink nose tip, dark nose-bridge & dark left cheek!
  const noseSmudge = new VPath()
    .moveTo(ftr(mzX - 6, 12.5)[0], ftr(mzX - 6, 12.5)[1])
    .quadTo(ftr(mzX - 1, 9)[0], ftr(mzX - 1, 9)[1], ftr(mzX + 4.5, 13)[0], ftr(mzX + 4.5, 13)[1], 6)
    .quadTo(ftr(mzX + 1, 17)[0], ftr(mzX + 1, 17)[1], ftr(mzX - 5, 15.5)[0], ftr(mzX - 5, 15.5)[1], 6)
    .close();
  c.fill(noseSmudge, solid("#FFFFFF", 0.94));

  // Chalky flour puff across dark charcoal fur bridge above nose & left dark cheek!
  const bridgeFlour = new VPath().ellipse(ftr(mzX - 2, -16)[0], ftr(mzX - 2, -16)[1], 8.5, 4.8, headTilt - 0.2).close();
  c.fill(bridgeFlour, solid("#FFFDF9", 0.86));
  c.glow(ftr(mzX - 2, -16)[0], ftr(mzX - 2, -16)[1], 15, 9, [
    [0, hex("#FFFFFF"), 0.55],
    [1, hex("#FFFFFF"), 0],
  ]);

  const cheekFlour = new VPath().ellipse(ftr(-49, 9)[0], ftr(-49, 9)[1], 9.5, 5.5, headTilt + 0.25).close();
  c.fill(cheekFlour, solid("#FFFDF9", 0.86));
  c.glow(ftr(-49, 9)[0], ftr(-49, 9)[1], 16, 10, [
    [0, hex("#FFFFFF"), 0.55],
    [1, hex("#FFFFFF"), 0],
  ]);

  // SHARPLY SIDELONG CAUGHT-IN-THE-ACT EMERALD EYES (clear white sclera crescents on right!)
  const eyeLocs: Array<[number, number]> = [
    [-28, -7],
    [22, -7],
  ];
  for (let eIdx = 0; eIdx < 2; eIdx++) {
    const [elx, ely] = eyeLocs[eIdx];
    const [ex, ey] = ftr(elx, ely);

    const eyeSocket = new VPath().ellipse(ex, ey, 17.8, 18.4, headTilt).close();
    c.fill(eyeSocket, solid("#FFFDF8"));

    // Clip iris & pupil inside eyeSocket and shift sharply sideways (+5.4px toward viewer-right or -5.4px viewer-left)
    // Shifting irises sharply right-ward/viewer-facing (-5.4px left toward viewer/door!) exposes crisp white sclera crescent!
    c.setClip(eyeSocket);
    const [ix, iy] = ftr(elx - 5.2, ely + 0.6);
    const iris = new VPath().ellipse(ix, iy, 14.5, 16.8, headTilt).close();
    c.fill(
      iris,
      linear(ix, iy - 16, ix, iy + 16, [
        [0, hex("#0A4F2A")],
        [0.45, hex("#219E53")],
        [0.82, hex("#6CE07E")],
        [1, hex("#B8FA9E")],
      ])
    );
    c.stroke(iris, { width: 1.6, color: "#09361C" });

    const [pxE, pyE] = ftr(elx - 6.8, ely + 0.6);
    const pupil = new VPath().ellipse(pxE, pyE, 7.2, 12.2, headTilt).close();
    c.fill(pupil, solid("#0E0B10"));

    // Twin gleaming specular catchlights
    const [cl1x, cl1y] = ftr(elx - 1.2, ely - 5.4);
    const [cl2x, cl2y] = ftr(elx - 9.2, ely + 6.4);
    c.fill(new VPath().circle(cl1x, cl1y, 4.2).close(), solid("#FFFFFF"));
    c.fill(new VPath().circle(cl2x, cl2y, 1.9).close(), solid("#FFF8E3", 0.92));
    c.clearClip();

    c.stroke(eyeSocket, { width: 3.3, color: INK_HERO });
    const upperLid = new VPath().ellipse(ex, ey, 18.2, 18.6, headTilt, Math.PI * 1.06, Math.PI * 1.94, 18);
    c.stroke(upperLid, { width: 4.2, color: INK_HERO });

    // Guilty raised asymmetrical eyebrows!
    if (eIdx === 0) {
      const browL = new VPath()
        .moveTo(ftr(elx - 13, ely - 20)[0], ftr(elx - 13, ely - 20)[1])
        .quadTo(ftr(elx - 1, ely - 33)[0], ftr(elx - 1, ely - 33)[1], ftr(elx + 12, ely - 24)[0], ftr(elx + 12, ely - 24)[1], 10);
      c.stroke(browL, { width: 2.9, color: "#F7EBDD", alpha: 0.92, taperStart: 0.25, taperEnd: 0.25 });
    } else {
      const browR = new VPath()
        .moveTo(ftr(elx - 12, ely - 25)[0], ftr(elx - 12, ely - 25)[1])
        .quadTo(ftr(elx + 2, ely - 29)[0], ftr(elx + 2, ely - 29)[1], ftr(elx + 14, ely - 19)[0], ftr(elx + 14, ely - 19)[1], 10);
      c.stroke(browR, { width: 2.9, color: "#F7EBDD", alpha: 0.92, taperStart: 0.25, taperEnd: 0.25 });
    }
  }

  // 6 Long Crisp White Whiskers (flour-dusted at left base!)
  for (const sgn of [-1, 1]) {
    for (let wIdx = 0; wIdx < 3; wIdx++) {
      const p0 = ftr(mzX + sgn * 22, 22 + wIdx * 5.2);
      const pC = ftr(mzX + sgn * 56, 15 + wIdx * 10.5);
      const p1 = ftr(mzX + sgn * (88 - wIdx * 4), 19 + wIdx * 15);
      const wp = new VPath().moveTo(p0[0], p0[1]).quadTo(pC[0], pC[1], p1[0], p1[1], 14);
      c.stroke(wp, { width: 3.8, color: INK_HERO, alpha: 0.55, taperEnd: 0.45 });
      c.stroke(wp, { width: 2.2, color: "#FFFFFF", taperEnd: 0.45 });
    }
  }

  // 12G. CROOKED TALL PLEATED WHITE BAKER'S TOQUE (COOL MOONLIGHT LEFT RIM, WARM HEARTH RIGHT RIM!)
  const htr = (lx: number, ly: number): Pt => ftr(lx + 1, ly - 68);

  const crown = new VPath();
  const bL = htr(-41, -6);
  const c1 = htr(-67, -34);
  const c2 = htr(-71, -76);
  const c3 = htr(-43, -98);
  const c4 = htr(-27, -126);
  const c5 = htr(0, -131);
  const c6 = htr(28, -126);
  const c7 = htr(44, -98);
  const c8 = htr(71, -74);
  const c9 = htr(65, -32);
  const bR = htr(41, -6);

  crown
    .moveTo(bL[0], bL[1])
    .cubicTo(c1[0], c1[1], c2[0], c2[1], c3[0], c3[1], 18)
    .cubicTo(c4[0], c4[1], htr(-14, -133)[0], htr(-14, -133)[1], c5[0], c5[1], 14)
    .cubicTo(htr(14, -133)[0], htr(14, -133)[1], c6[0], c6[1], c7[0], c7[1], 14)
    .cubicTo(c8[0], c8[1], c9[0], c9[1], bR[0], bR[1], 18)
    .close();

  const [hg0x, hg0y] = htr(-66, -70);
  const [hg1x, hg1y] = htr(66, -45);
  c.fill(
    crown,
    linear(hg0x, hg0y, hg1x, hg1y, [
      [0, hex("#CBD9EC")], // cool winter-window blue rim on far-left of white toque!
      [0.18, hex("#E6D7C3")],
      [0.52, hex("#FFFDF8")],
      [0.85, hex("#FFF6E2")],
      [1, hex("#FFD891")], // warm golden oven glow on right!
    ])
  );
  // Soft gouache pleat valleys inside toque crown
  for (const pxOff of [-25, -8, 9, 25]) {
    const f0 = htr(pxOff * 0.85, -10);
    const f1 = htr(pxOff * 1.35, -54);
    const f2 = htr(pxOff * 1.15, -98);
    const fold = new VPath().moveTo(f0[0], f0[1]).quadTo(f1[0], f1[1], f2[0], f2[1], 12);
    c.stroke(fold, { width: 3.4, color: "#D4C2AC", alpha: 0.45, taperEnd: 0.35 });
    c.stroke(fold, { width: 1.6, color: "#A9937A", alpha: 0.72, taperEnd: 0.35 });
  }
  c.stroke(crown, { width: 3.3, color: INK_HERO });

  const bandTL = htr(-42, -10);
  const bandTR = htr(42, -10);
  const bandBR = htr(40, 18);
  const bandBL = htr(-40, 18);
  const hatBand = new VPath()
    .moveTo(bandTL[0], bandTL[1])
    .quadTo(htr(0, -17)[0], htr(0, -17)[1], bandTR[0], bandTR[1], 12)
    .lineTo(bandBR[0], bandBR[1])
    .quadTo(htr(0, 11)[0], htr(0, 11)[1], bandBL[0], bandBL[1], 12)
    .close();
  c.fill(
    hatBand,
    linear(bandTL[0], bandTL[1], bandBR[0], bandBR[1], [
      [0, hex("#CBD8EA")],
      [0.2, hex("#E2CFB6")],
      [0.55, hex("#FFFDF7")],
      [1, hex("#F7D494")],
    ])
  );
  for (let rx = -28; rx <= 28; rx += 14) {
    const r0 = htr(rx, -11);
    const r1 = htr(rx * 0.95, 14);
    c.stroke(new VPath().moveTo(r0[0], r0[1]).lineTo(r1[0], r1[1]), {
      width: 1.5,
      color: "#BBA589",
      alpha: 0.7,
    });
  }
  c.stroke(hatBand, { width: 3.3, color: INK_HERO });

  // --------------------------------------------------------------------------
  // LAYER 13: ATMOSPHERIC LIGHTING GLAZES & FLOATING FLOUR MOTES
  // --------------------------------------------------------------------------
  for (let i = 0; i < 20; i++) {
    const mx = 420 + rng() * 340;
    const my = 320 + rng() * 320;
    const mr = 1.0 + rng() * 1.8;
    c.glow(mx, my, mr * 2.3, mr * 2.3, [
      [0, hex("#FFF8DF"), 0.44],
      [1, hex("#FFE09C"), 0],
    ]);
  }

  // Dramatic cool-upper-left / warm-hearth-right atmospheric framing
  c.glow(0, 0, 340, 290, [
    [0, hex("#0A162E"), 0.24],
    [1, hex("#0A162E"), 0],
  ]);
  c.glow(1024, 520, 280, 360, [
    [0, hex("#FFB042"), 0.14],
    [1, hex("#FFB042"), 0],
  ]);

  return c.downsample2x2();
}

function main(): void {
  const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
  const rgb1024 = renderScene();
  if (rgb1024.length !== OUT_W * OUT_H * 3) {
    throw new Error("Unexpected RGB buffer length");
  }

  const pngBuf = encodeAdaptivePng(rgb1024, OUT_W, OUT_H);

  // Pre-write gate assertions (1024 x 1024 PNG <= 1 MiB)
  const dv = new DataView(pngBuf.buffer, pngBuf.byteOffset, pngBuf.byteLength);
  const w = dv.getUint32(16, false);
  const h = dv.getUint32(20, false);
  if (w !== 1024 || h !== 1024) {
    throw new Error(`Invalid PNG dimensions: ${w}x${h}`);
  }
  if (pngBuf.byteLength <= 0 || pngBuf.byteLength > 1048576) {
    throw new Error(`PNG byte size out of bounds: ${pngBuf.byteLength}`);
  }

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, pngBuf);
}

main();
