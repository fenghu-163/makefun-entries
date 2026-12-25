import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { constants as zlibConstants, deflateSync } from "node:zlib";

// ============================================================================
// "The Stolen Sunbeam Throne & Geranium Crown" (v2)
// 100% deterministic, zero-dependency Node 22 picture-book illustration engine
// 2x2 supersampled (2048x2048 -> 1024x1024) scanline vector + ink renderer
// ============================================================================

type RGB = readonly [number, number, number];

interface Pt {
  x: number;
  y: number;
}

interface Edge {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  dir: number;
}

type ShaderFn = (lx: number, ly: number, out: Float64Array) => void;
type WidthFn = (t: number) => number;

const OUT_W: number = 1024;
const OUT_H: number = 1024;
const SS: number = 2;
const SW: number = OUT_W * SS;
const SH: number = OUT_H * SS;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t: number = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hex(code: string): RGB {
  const s: string = code.startsWith("#") ? code.slice(1) : code;
  const n: number = parseInt(s, 16);
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function createRng(seed: number): () => number {
  let s: number = seed >>> 0;
  return (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ============================================================================
// Path Construction & Curve Flattening (in 1024x1024 logical space)
// ============================================================================

class PathBuilder {
  pts: Pt[] = [];

  moveTo(x: number, y: number): this {
    this.pts.push({ x, y });
    return this;
  }

  lineTo(x: number, y: number): this {
    this.pts.push({ x, y });
    return this;
  }

  quadTo(cx: number, cy: number, x: number, y: number, steps?: number): this {
    const p0: Pt = this.pts.length > 0 ? this.pts[this.pts.length - 1] : { x, y };
    const approxLen: number =
      Math.hypot(cx - p0.x, cy - p0.y) + Math.hypot(x - cx, y - cy);
    const n: number = steps ?? Math.max(10, Math.ceil(approxLen / 3.0));
    for (let i: number = 1; i <= n; i++) {
      const t: number = i / n;
      const mt: number = 1 - t;
      this.pts.push({
        x: mt * mt * p0.x + 2 * mt * t * cx + t * t * x,
        y: mt * mt * p0.y + 2 * mt * t * cy + t * t * y,
      });
    }
    return this;
  }

  cubicTo(
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    x: number,
    y: number,
    steps?: number
  ): this {
    const p0: Pt = this.pts.length > 0 ? this.pts[this.pts.length - 1] : { x, y };
    const approxLen: number =
      Math.hypot(c1x - p0.x, c1y - p0.y) +
      Math.hypot(c2x - c1x, c2y - c1y) +
      Math.hypot(x - c2x, y - c2y);
    const n: number = steps ?? Math.max(14, Math.ceil(approxLen / 2.8));
    for (let i: number = 1; i <= n; i++) {
      const t: number = i / n;
      const mt: number = 1 - t;
      const mt2: number = mt * mt;
      const t2: number = t * t;
      this.pts.push({
        x: mt2 * mt * p0.x + 3 * mt2 * t * c1x + 3 * mt * t2 * c2x + t2 * t * x,
        y: mt2 * mt * p0.y + 3 * mt2 * t * c1y + 3 * mt * t2 * c2y + t2 * t * y,
      });
    }
    return this;
  }

  build(): Pt[] {
    return this.pts;
  }
}

function p(): PathBuilder {
  return new PathBuilder();
}

function ellipsePoly(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotRad: number = 0,
  steps: number = 72
): Pt[] {
  const pts: Pt[] = [];
  const cs: number = Math.cos(rotRad);
  const sn: number = Math.sin(rotRad);
  for (let i: number = 0; i < steps; i++) {
    const a: number = (i / steps) * Math.PI * 2;
    const ex: number = Math.cos(a) * rx;
    const ey: number = Math.sin(a) * ry;
    pts.push({
      x: cx + ex * cs - ey * sn,
      y: cy + ex * sn + ey * cs,
    });
  }
  return pts;
}

function ellipseArc(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotRad: number,
  a0: number,
  a1: number,
  steps: number = 40
): Pt[] {
  const pts: Pt[] = [];
  const cs: number = Math.cos(rotRad);
  const sn: number = Math.sin(rotRad);
  for (let i: number = 0; i <= steps; i++) {
    const a: number = a0 + ((a1 - a0) * i) / steps;
    const ex: number = Math.cos(a) * rx;
    const ey: number = Math.sin(a) * ry;
    pts.push({
      x: cx + ex * cs - ey * sn,
      y: cy + ex * sn + ey * cs,
    });
  }
  return pts;
}

// ============================================================================
// Allocation-Free Shaders
// ============================================================================

function solidShader(rgb: RGB, alpha: number = 1.0): ShaderFn {
  const r: number = rgb[0];
  const g: number = rgb[1];
  const b: number = rgb[2];
  return (_lx: number, _ly: number, out: Float64Array): void => {
    out[0] = r;
    out[1] = g;
    out[2] = b;
    out[3] = alpha;
  };
}

interface GradStop {
  t: number;
  c: RGB;
  a?: number;
}

function evalStops(stops: readonly GradStop[], t: number, out: Float64Array): void {
  if (t <= stops[0].t) {
    const s0: GradStop = stops[0];
    out[0] = s0.c[0];
    out[1] = s0.c[1];
    out[2] = s0.c[2];
    out[3] = s0.a ?? 1.0;
    return;
  }
  const lastIdx: number = stops.length - 1;
  if (t >= stops[lastIdx].t) {
    const sl: GradStop = stops[lastIdx];
    out[0] = sl.c[0];
    out[1] = sl.c[1];
    out[2] = sl.c[2];
    out[3] = sl.a ?? 1.0;
    return;
  }
  for (let i: number = 0; i < lastIdx; i++) {
    const a: GradStop = stops[i];
    const b: GradStop = stops[i + 1];
    if (t >= a.t && t <= b.t) {
      const u: number = (t - a.t) / Math.max(1e-6, b.t - a.t);
      const aa: number = a.a ?? 1.0;
      const ba: number = b.a ?? 1.0;
      out[0] = a.c[0] + (b.c[0] - a.c[0]) * u;
      out[1] = a.c[1] + (b.c[1] - a.c[1]) * u;
      out[2] = a.c[2] + (b.c[2] - a.c[2]) * u;
      out[3] = aa + (ba - aa) * u;
      return;
    }
  }
}

function linearGrad(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: readonly GradStop[]
): ShaderFn {
  const dx: number = x1 - x0;
  const dy: number = y1 - y0;
  const invLenSq: number = 1.0 / Math.max(1e-6, dx * dx + dy * dy);
  return (lx: number, ly: number, out: Float64Array): void => {
    const t: number = ((lx - x0) * dx + (ly - y0) * dy) * invLenSq;
    evalStops(stops, t, out);
  };
}

function radialGrad(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotRad: number,
  stops: readonly GradStop[]
): ShaderFn {
  const cs: number = Math.cos(-rotRad);
  const sn: number = Math.sin(-rotRad);
  const invRx: number = 1.0 / Math.max(1e-6, rx);
  const invRy: number = 1.0 / Math.max(1e-6, ry);
  return (lx: number, ly: number, out: Float64Array): void => {
    const dx: number = lx - cx;
    const dy: number = ly - cy;
    const ux: number = (dx * cs - dy * sn) * invRx;
    const uy: number = (dx * sn + dy * cs) * invRy;
    const t: number = Math.hypot(ux, uy);
    evalStops(stops, t, out);
  };
}

// ============================================================================
// 2x2 Supersampled Rasterizer & Anti-Aliased Variable-Width Ink Engine
// ============================================================================

class Canvas2x {
  readonly buf: Uint8Array;
  private readonly strokeStamp: Uint16Array;
  private readonly strokeCov: Uint8Array;
  private readonly rowMinX: Int32Array;
  private readonly rowMaxX: Int32Array;
  private strokeId: number = 0;
  private readonly colorTmp: Float64Array = new Float64Array(4);
  private readonly ixBuf: Float64Array = new Float64Array(256);
  private readonly dirBuf: Int32Array = new Int32Array(256);

  constructor() {
    this.buf = new Uint8Array(SW * SH * 3);
    this.strokeStamp = new Uint16Array(SW * SH);
    this.strokeCov = new Uint8Array(SW * SH);
    this.rowMinX = new Int32Array(SH);
    this.rowMaxX = new Int32Array(SH);
  }

  fillRect(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    shader: ShaderFn
  ): void {
    const px0: number = Math.max(0, Math.floor(x0 * SS));
    const py0: number = Math.max(0, Math.floor(y0 * SS));
    const px1: number = Math.min(SW - 1, Math.ceil(x1 * SS) - 1);
    const py1: number = Math.min(SH - 1, Math.ceil(y1 * SS) - 1);
    const col: Float64Array = this.colorTmp;
    const buf: Uint8Array = this.buf;
    const invSS: number = 1.0 / SS;

    for (let py: number = py0; py <= py1; py++) {
      const ly: number = (py + 0.5) * invSS;
      let idx: number = (py * SW + px0) * 3;
      for (let px: number = px0; px <= px1; px++) {
        const lx: number = (px + 0.5) * invSS;
        shader(lx, ly, col);
        const a: number = col[3];
        if (a >= 0.999) {
          buf[idx] = col[0] + 0.5;
          buf[idx + 1] = col[1] + 0.5;
          buf[idx + 2] = col[2] + 0.5;
        } else if (a > 0.001) {
          const ia: number = 1.0 - a;
          buf[idx] = buf[idx] * ia + col[0] * a + 0.5;
          buf[idx + 1] = buf[idx + 1] * ia + col[1] * a + 0.5;
          buf[idx + 2] = buf[idx + 2] * ia + col[2] * a + 0.5;
        }
        idx += 3;
      }
    }
  }

  fillPoly(pts: readonly Pt[], shader: ShaderFn): void {
    this.fillContours([pts], shader, false);
  }

  fillContours(
    contours: readonly (readonly Pt[])[],
    shader: ShaderFn,
    evenOdd: boolean = false
  ): void {
    const edges: Edge[] = [];
    let bMinY: number = Infinity;
    let bMaxY: number = -Infinity;

    for (let c: number = 0; c < contours.length; c++) {
      const pts: readonly Pt[] = contours[c];
      const n: number = pts.length;
      if (n < 3) continue;
      for (let i: number = 0; i < n; i++) {
        const p0: Pt = pts[i];
        const p1: Pt = pts[(i + 1) % n];
        const x0: number = p0.x * SS;
        const y0: number = p0.y * SS;
        const x1: number = p1.x * SS;
        const y1: number = p1.y * SS;
        if (Math.abs(y1 - y0) < 1e-9) continue;
        if (y0 < y1) {
          edges.push({ x0, y0, x1, y1, dir: 1 });
          if (y0 < bMinY) bMinY = y0;
          if (y1 > bMaxY) bMaxY = y1;
        } else {
          edges.push({ x0: x1, y0: y1, x1: x0, y1: y0, dir: -1 });
          if (y1 < bMinY) bMinY = y1;
          if (y0 > bMaxY) bMaxY = y0;
        }
      }
    }

    if (edges.length === 0) return;

    const minY: number = Math.max(0, Math.floor(bMinY));
    const maxY: number = Math.min(SH - 1, Math.ceil(bMaxY));
    const numEdges: number = edges.length;
    const col: Float64Array = this.colorTmp;
    const buf: Uint8Array = this.buf;
    const invSS: number = 1.0 / SS;
    let ixArr: Float64Array = this.ixBuf;
    let dirArr: Int32Array = this.dirBuf;

    for (let py: number = minY; py <= maxY; py++) {
      const sy: number = py + 0.5;
      let count: number = 0;

      for (let e: number = 0; e < numEdges; e++) {
        const ed: Edge = edges[e];
        if (ed.y0 <= sy && sy < ed.y1) {
          if (count >= ixArr.length) {
            const nextIx: Float64Array = new Float64Array(ixArr.length * 2);
            nextIx.set(ixArr);
            ixArr = nextIx;
            const nextDir: Int32Array = new Int32Array(dirArr.length * 2);
            nextDir.set(dirArr);
            dirArr = nextDir;
          }
          const ix: number =
            ed.x0 + ((sy - ed.y0) * (ed.x1 - ed.x0)) / (ed.y1 - ed.y0);
          // Insertion sort keeps arrays ordered cleanly
          let j: number = count;
          while (j > 0 && ixArr[j - 1] > ix) {
            ixArr[j] = ixArr[j - 1];
            dirArr[j] = dirArr[j - 1];
            j--;
          }
          ixArr[j] = ix;
          dirArr[j] = ed.dir;
          count++;
        }
      }

      if (count < 2) continue;
      const ly: number = sy * invSS;

      if (evenOdd) {
        for (let i: number = 0; i + 1 < count; i += 2) {
          const pxStart: number = Math.max(0, Math.ceil(ixArr[i] - 0.5));
          const pxEnd: number = Math.min(SW - 1, Math.ceil(ixArr[i + 1] - 0.5) - 1);
          let idx: number = (py * SW + pxStart) * 3;
          for (let px: number = pxStart; px <= pxEnd; px++) {
            shader((px + 0.5) * invSS, ly, col);
            const a: number = col[3];
            if (a >= 0.999) {
              buf[idx] = col[0] + 0.5;
              buf[idx + 1] = col[1] + 0.5;
              buf[idx + 2] = col[2] + 0.5;
            } else if (a > 0.001) {
              const ia: number = 1.0 - a;
              buf[idx] = buf[idx] * ia + col[0] * a + 0.5;
              buf[idx + 1] = buf[idx + 1] * ia + col[1] * a + 0.5;
              buf[idx + 2] = buf[idx + 2] * ia + col[2] * a + 0.5;
            }
            idx += 3;
          }
        }
      } else {
        let winding: number = 0;
        let spanStart: number = 0;
        for (let i: number = 0; i < count; i++) {
          const prevW: number = winding;
          winding += dirArr[i];
          if (prevW === 0 && winding !== 0) {
            spanStart = ixArr[i];
          } else if (prevW !== 0 && winding === 0) {
            const spanEnd: number = ixArr[i];
            const pxStart: number = Math.max(0, Math.ceil(spanStart - 0.5));
            const pxEnd: number = Math.min(SW - 1, Math.ceil(spanEnd - 0.5) - 1);
            let idx: number = (py * SW + pxStart) * 3;
            for (let px: number = pxStart; px <= pxEnd; px++) {
              shader((px + 0.5) * invSS, ly, col);
              const a: number = col[3];
              if (a >= 0.999) {
                buf[idx] = col[0] + 0.5;
                buf[idx + 1] = col[1] + 0.5;
                buf[idx + 2] = col[2] + 0.5;
              } else if (a > 0.001) {
                const ia: number = 1.0 - a;
                buf[idx] = buf[idx] * ia + col[0] * a + 0.5;
                buf[idx + 1] = buf[idx + 1] * ia + col[1] * a + 0.5;
                buf[idx + 2] = buf[idx + 2] * ia + col[2] * a + 0.5;
              }
              idx += 3;
            }
          }
        }
      }
    }
  }

  strokePath(
    pts: readonly Pt[],
    widthOrFn: number | WidthFn,
    rgb: RGB,
    alpha: number = 1.0,
    closed: boolean = false
  ): void {
    const n: number = pts.length;
    if (n === 0) return;

    this.strokeId++;
    if (this.strokeId >= 65534) {
      this.strokeStamp.fill(0);
      this.strokeId = 1;
    }
    const sid: number = this.strokeId;

    const totalPts: number = closed ? n + 1 : n;
    const xs: Float64Array = new Float64Array(totalPts);
    const ys: Float64Array = new Float64Array(totalPts);
    const dists: Float64Array = new Float64Array(totalPts);

    let totalLen: number = 0;
    for (let i: number = 0; i < totalPts; i++) {
      const pt: Pt = pts[i % n];
      xs[i] = pt.x * SS;
      ys[i] = pt.y * SS;
      if (i > 0) {
        totalLen += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
      }
      dists[i] = totalLen;
    }

    const rs: Float64Array = new Float64Array(totalPts);
    let maxR: number = 0;
    for (let i: number = 0; i < totalPts; i++) {
      const t: number = totalLen > 1e-6 ? dists[i] / totalLen : 0;
      const w: number = typeof widthOrFn === "number" ? widthOrFn : widthOrFn(t);
      const r: number = Math.max(0.35, 0.5 * w * SS);
      rs[i] = r;
      if (r > maxR) maxR = r;
    }

    let bMinY: number = Infinity;
    let bMaxY: number = -Infinity;
    for (let i: number = 0; i < totalPts; i++) {
      if (ys[i] < bMinY) bMinY = ys[i];
      if (ys[i] > bMaxY) bMaxY = ys[i];
    }

    const sMinY: number = Math.max(0, Math.floor(bMinY - maxR - 2));
    const sMaxY: number = Math.min(SH - 1, Math.ceil(bMaxY + maxR + 2));
    const rowMinX: Int32Array = this.rowMinX;
    const rowMaxX: Int32Array = this.rowMaxX;
    for (let py: number = sMinY; py <= sMaxY; py++) {
      rowMinX[py] = SW;
      rowMaxX[py] = -1;
    }

    const stamp: Uint16Array = this.strokeStamp;
    const covBuf: Uint8Array = this.strokeCov;
    const segCount: number = totalPts > 1 ? totalPts - 1 : 1;

    for (let s: number = 0; s < segCount; s++) {
      const x0: number = xs[s];
      const y0: number = ys[s];
      const r0: number = rs[s];
      const x1: number = totalPts > 1 ? xs[s + 1] : x0;
      const y1: number = totalPts > 1 ? ys[s + 1] : y0;
      const r1: number = totalPts > 1 ? rs[s + 1] : r0;

      const dx: number = x1 - x0;
      const dy: number = y1 - y0;
      const lenSq: number = dx * dx + dy * dy;
      const pad: number = Math.max(r0, r1) + 1.2;

      const xLo: number = Math.max(0, Math.floor(Math.min(x0, x1) - pad));
      const xHi: number = Math.min(SW - 1, Math.ceil(Math.max(x0, x1) + pad));
      const yLo: number = Math.max(sMinY, Math.floor(Math.min(y0, y1) - pad));
      const yHi: number = Math.min(sMaxY, Math.ceil(Math.max(y0, y1) + pad));

      for (let py: number = yLo; py <= yHi; py++) {
        const cy: number = py + 0.5;
        const rowOff: number = py * SW;
        if (xLo < rowMinX[py]) rowMinX[py] = xLo;
        if (xHi > rowMaxX[py]) rowMaxX[py] = xHi;

        for (let px: number = xLo; px <= xHi; px++) {
          const cx: number = px + 0.5;
          let t: number = 0;
          if (lenSq > 1e-8) {
            t = ((cx - x0) * dx + (cy - y0) * dy) / lenSq;
            if (t < 0) t = 0;
            else if (t > 1) t = 1;
          }
          const nx: number = x0 + t * dx;
          const ny: number = y0 + t * dy;
          const dist: number = Math.hypot(cx - nx, cy - ny);
          const rad: number = r0 + t * (r1 - r0);

          if (dist < rad + 0.65) {
            const cov: number =
              dist <= rad - 0.65
                ? 255
                : Math.round((255 * (rad + 0.65 - dist)) / 1.3);
            if (cov > 0) {
              const pIdx: number = rowOff + px;
              if (stamp[pIdx] !== sid) {
                stamp[pIdx] = sid;
                covBuf[pIdx] = cov;
              } else if (cov > covBuf[pIdx]) {
                covBuf[pIdx] = cov;
              }
            }
          }
        }
      }
    }

    const buf: Uint8Array = this.buf;
    const cr: number = rgb[0];
    const cg: number = rgb[1];
    const cb: number = rgb[2];

    for (let py: number = sMinY; py <= sMaxY; py++) {
      const xLo: number = rowMinX[py];
      const xHi: number = rowMaxX[py];
      if (xLo > xHi) continue;
      const rowOff: number = py * SW;
      for (let px: number = xLo; px <= xHi; px++) {
        const pIdx: number = rowOff + px;
        if (stamp[pIdx] === sid) {
          const a: number = (alpha * covBuf[pIdx]) / 255.0;
          const idx: number = pIdx * 3;
          if (a >= 0.999) {
            buf[idx] = cr;
            buf[idx + 1] = cg;
            buf[idx + 2] = cb;
          } else if (a > 0.001) {
            const ia: number = 1.0 - a;
            buf[idx] = buf[idx] * ia + cr * a + 0.5;
            buf[idx + 1] = buf[idx + 1] * ia + cg * a + 0.5;
            buf[idx + 2] = buf[idx + 2] * ia + cb * a + 0.5;
          }
        }
      }
    }
  }

  downsample2x(): Uint8Array {
    const out: Uint8Array = new Uint8Array(OUT_W * OUT_H * 3);
    const src: Uint8Array = this.buf;
    const stride: number = SW * 3;
    let dstIdx: number = 0;

    for (let y: number = 0; y < OUT_H; y++) {
      let row0: number = y * 2 * stride;
      let row1: number = row0 + stride;
      for (let x: number = 0; x < OUT_W; x++) {
        const r: number =
          (src[row0] + src[row0 + 3] + src[row1] + src[row1 + 3] + 2) >> 2;
        const g: number =
          (src[row0 + 1] + src[row0 + 4] + src[row1 + 1] + src[row1 + 4] + 2) >> 2;
        const b: number =
          (src[row0 + 2] + src[row0 + 5] + src[row1 + 2] + src[row1 + 5] + 2) >> 2;
        out[dstIdx] = r;
        out[dstIdx + 1] = g;
        out[dstIdx + 2] = b;
        dstIdx += 3;
        row0 += 6;
        row1 += 6;
      }
    }
    return out;
  }
}

// ============================================================================
// Scene Illustration: "The Stolen Sunbeam Throne" (v2 Synthesis Upgrade)
// ============================================================================

const INK: RGB = hex("#241610");

// Shared cool sage-mist wall shader (also used to carve true cut-through pot V-notch!)
const WALL_SHADER: ShaderFn = linearGrad(80, 30, 960, 640, [
  { t: 0.0, c: hex("#E2E7DF") },
  { t: 0.38, c: hex("#D7DFD6") },
  { t: 1.0, c: hex("#C4CEC6") },
]);

function drawBackgroundAndStage(cv: Canvas2x, rng: () => number): void {
  // 1. Cool ambient sage-mist wall (y = 0 .. 640), zero background clutter
  cv.fillRect(0, 0, 1024, 642, WALL_SHADER);

  // Subtle ambient horizon grounding band just above tabletop
  cv.fillRect(
    0,
    598,
    1024,
    641,
    linearGrad(0, 598, 0, 641, [
      { t: 0.0, c: hex("#B9C4BC"), a: 0.0 },
      { t: 1.0, c: hex("#B2BEB5"), a: 0.34 },
    ])
  );

  // 2. Honey-oak tabletop (y = 640 .. 882), warmer left -> cooler/deeper shaded right (#BE8B55)
  cv.fillRect(
    0,
    640,
    1024,
    884,
    linearGrad(160, 650, 880, 875, [
      { t: 0.0, c: hex("#E0AE72") },
      { t: 0.42, c: hex("#D19D61") },
      { t: 0.78, c: hex("#BE8B55") },
      { t: 1.0, c: hex("#AE7B46") },
    ])
  );

  // Subtle warm oak wood-grain curves across tabletop
  const grainDark: RGB = hex("#9E6B37");
  const grainLight: RGB = hex("#E8BF88");
  for (let i: number = 0; i < 15; i++) {
    const gy: number = 653 + i * 15.2 + (rng() - 0.5) * 3.6;
    const wave1: number = (rng() - 0.5) * 7.5;
    const wave2: number = (rng() - 0.5) * 7.5;
    const gPath: Pt[] = p()
      .moveTo(-10, gy)
      .cubicTo(320, gy + wave1, 700, gy + wave2, 1034, gy + (rng() - 0.5) * 4)
      .build();
    cv.strokePath(gPath, 1.3 + rng() * 0.8, grainDark, 0.18);
    if (i % 2 === 0) {
      const hPath: Pt[] = p()
        .moveTo(-10, gy + 2.1)
        .cubicTo(320, gy + 2.1 + wave1, 700, gy + 2.1 + wave2, 1034, gy + 2.1)
        .build();
      cv.strokePath(hPath, 1.0, grainLight, 0.13);
    }
  }

  // 3. Front tabletop chamfer highlight lip (y = 882 .. 892) & bevel apron (892 .. 1024)
  cv.fillRect(
    0,
    882,
    1024,
    892,
    linearGrad(140, 882, 900, 882, [
      { t: 0.0, c: hex("#F3CD96") },
      { t: 0.48, c: hex("#E2B479") },
      { t: 1.0, c: hex("#C9975E") },
    ])
  );

  cv.fillRect(
    0,
    892,
    1024,
    1024,
    linearGrad(180, 892, 820, 1024, [
      { t: 0.0, c: hex("#B68148") },
      { t: 0.5, c: hex("#A36F39") },
      { t: 1.0, c: hex("#8B5C2C") },
    ])
  );

  // Subtle horizontal wood grain on front apron
  for (let i: number = 0; i < 6; i++) {
    const ay: number = 910 + i * 19 + (rng() - 0.5) * 3;
    const ap: Pt[] = p()
      .moveTo(-10, ay)
      .cubicTo(340, ay + (rng() - 0.5) * 4.5, 690, ay + (rng() - 0.5) * 4.5, 1034, ay)
      .build();
    cv.strokePath(ap, 1.4, hex("#7A4E22"), 0.22);
  }

  // Editorial horizon (softer 0.80 alpha) & crisp front table bevel ink lines
  cv.strokePath(
    [
      { x: -5, y: 640 },
      { x: 1029, y: 640 },
    ],
    2.5,
    INK,
    0.8
  );
  cv.strokePath(
    [
      { x: -5, y: 882 },
      { x: 1029, y: 882 },
    ],
    2.6,
    INK,
    0.94
  );
  cv.strokePath(
    [
      { x: -5, y: 892 },
      { x: 1029, y: 892 },
    ],
    1.5,
    INK,
    0.58
  );
}

function drawSunbeamAndStolenSpot(cv: Canvas2x): void {
  // 1. Crisp diagonal buttercream-gold sunbeam shaft (#FFF5BD, 0.36..0.44 alpha)
  // Descends from x = -30..390 at y = 0 down to x = 115..565 at y = 795
  const beamPoly: Pt[] = [
    { x: -40, y: 0 },
    { x: 405, y: 0 },
    { x: 580, y: 795 },
    { x: 100, y: 795 },
  ];

  cv.fillPoly(beamPoly, (lx: number, ly: number, out: Float64Array): void => {
    const tY: number = clamp(ly / 795.0, 0, 1);
    const leftEdge: number = -30 + tY * 145;
    const rightEdge: number = 390 + tY * 175;
    const mid: number = 0.5 * (leftEdge + rightEdge);
    const halfW: number = Math.max(1, 0.5 * (rightEdge - leftEdge));
    const dNorm: number = Math.abs(lx - mid) / halfW;
    const across: number = 1.0 - smoothstep(0.66, 1.0, dNorm);
    // Slightly stronger luminous beam across cool sage wall, blending into golden table pool
    const wallFactor: number = ly < 640 ? 0.43 - 0.06 * (ly / 640.0) : 0.34 * (1.0 - (ly - 640.0) / 165.0);
    out[0] = 255;
    out[1] = 245;
    out[2] = 189;
    out[3] = Math.max(0, wallFactor * across);
  });

  // 2. Luminous golden oval spotlight pool at (345, 768) (rx = 210, ry = 62, #FFF7C8)
  const spotOuter: Pt[] = ellipsePoly(345, 768, 214, 63, -0.02, 84);
  cv.fillPoly(
    spotOuter,
    radialGrad(345, 768, 214, 63, -0.02, [
      { t: 0.0, c: hex("#FFF9D6"), a: 0.86 },
      { t: 0.56, c: hex("#FFF5BE"), a: 0.72 },
      { t: 0.84, c: hex("#FCE49A"), a: 0.36 },
      { t: 1.0, c: hex("#F6D884"), a: 0.0 },
    ])
  );

  const spotInner: Pt[] = ellipsePoly(345, 768, 158, 46, -0.02, 72);
  cv.fillPoly(
    spotInner,
    radialGrad(345, 768, 158, 46, -0.02, [
      { t: 0.0, c: hex("#FFFDF0"), a: 0.48 },
      { t: 0.72, c: hex("#FFF7C8"), a: 0.24 },
      { t: 1.0, c: hex("#FFF7C8"), a: 0.0 },
    ])
  );

  // 3. Dusty drag/push scuff linking stolen pot-ring (462, 772) -> evicted pot base (566, 742)
  const scuffBand: Pt[] = p()
    .moveTo(452, 764)
    .cubicTo(492, 756, 532, 744, 574, 728)
    .lineTo(582, 748)
    .cubicTo(538, 764, 496, 776, 456, 782)
    .lineTo(452, 764)
    .build();
  cv.fillPoly(
    scuffBand,
    linearGrad(454, 774, 578, 738, [
      { t: 0.0, c: hex("#B2763F"), a: 0.36 },
      { t: 0.55, c: hex("#9D6330"), a: 0.32 },
      { t: 1.0, c: hex("#7E4D24"), a: 0.12 },
    ])
  );
  cv.strokePath(
    p().moveTo(464, 770).quadTo(516, 758, 566, 738).build(),
    2.4,
    hex("#9A5E2C"),
    0.48
  );
  cv.strokePath(
    p().moveTo(472, 778).quadTo(520, 766, 568, 747).build(),
    1.8,
    hex("#6E411E"),
    0.38
  );

  // 4. Clearly visible damp circular terracotta pot-ring at (378, 776) (rx = 96, ry = 27)
  // Front-right & right arc peeks unmistakably out inside the sunbeam beside the cat!
  const ringCx: number = 378;
  const ringCy: number = 776;
  const ringRx: number = 96;
  const ringRy: number = 27;

  cv.fillPoly(
    ellipsePoly(ringCx, ringCy, ringRx, ringRy, 0, 72),
    radialGrad(ringCx, ringCy, ringRx, ringRy, 0, [
      { t: 0.0, c: hex("#C2864C"), a: 0.08 },
      { t: 0.8, c: hex("#B0743D"), a: 0.22 },
      { t: 1.0, c: hex("#9A602E"), a: 0.0 },
    ])
  );

  const ringPts: Pt[] = ellipsePoly(ringCx, ringCy, ringRx, ringRy, 0, 80);
  cv.strokePath(ringPts, 5.4, hex("#B3763E"), 0.56, true);
  cv.strokePath(ringPts, 1.9, hex("#9A602E"), 0.68, true);
  const innerRingPts: Pt[] = ellipsePoly(ringCx, ringCy, ringRx - 6.0, ringRy - 2.0, 0, 72);
  cv.strokePath(innerRingPts, 1.3, hex("#9A602E"), 0.44, true);
}

function drawPawprint(
  cv: Canvas2x,
  cx: number,
  cy: number,
  angleRad: number,
  scale: number,
  alpha: number
): void {
  // Proper 2D tabletop rotation BEFORE 15-deg perspective foreshortening!
  // Local +X points in the cat's walking direction (angleRad ~ Math.PI walks leftward)
  const cs: number = Math.cos(angleRad);
  const sn: number = Math.sin(angleRad);
  const perspY: number = 0.58;
  const mud: RGB = hex("#382014");

  const toWorld = (lx: number, ly: number): Pt => {
    const rx: number = (lx * cs - ly * sn) * scale;
    const ry: number = (lx * sn + ly * cs) * scale;
    return {
      x: cx + rx,
      y: cy + ry * perspY,
    };
  };

  // Bi-lobed feline metacarpal palm pad in local space (toes are toward +X)
  const padRaw: readonly [number, number][] = [
    [-7.5, 0.0],
    [-6.5, -5.2],
    [-1.0, -7.2],
    [4.5, -5.0],
    [5.8, -1.2],
    [5.5, 2.2],
    [3.8, 5.6],
    [-1.4, 7.2],
    [-6.4, 5.2],
  ];
  const padPts: Pt[] = [];
  const nPad: number = padRaw.length;
  for (let i: number = 0; i < nPad; i++) {
    const p0: readonly [number, number] = padRaw[i];
    const p1: readonly [number, number] = padRaw[(i + 1) % nPad];
    const p2: readonly [number, number] = padRaw[(i + 2) % nPad];
    const sx: number = 0.5 * (p0[0] + p1[0]);
    const sy: number = 0.5 * (p0[1] + p1[1]);
    const ex: number = 0.5 * (p1[0] + p2[0]);
    const ey: number = 0.5 * (p1[1] + p2[1]);
    for (let s: number = 0; s < 5; s++) {
      const t: number = s / 5;
      const mt: number = 1 - t;
      const lx: number = mt * mt * sx + 2 * mt * t * p1[0] + t * t * ex;
      const ly: number = mt * mt * sy + 2 * mt * t * p1[1] + t * t * ey;
      padPts.push(toWorld(lx, ly));
    }
  }
  cv.fillPoly(padPts, solidShader(mud, alpha));

  // Four distinct oval toe-bean prints fanning ahead (+X) of the palm pad
  const toes: readonly [number, number, number, number, number][] = [
    [9.6, -6.8, 3.6, 2.3, -0.32],
    [12.8, -2.3, 3.9, 2.4, -0.1],
    [12.6, 2.5, 3.9, 2.4, 0.12],
    [9.3, 6.8, 3.5, 2.2, 0.34],
  ];
  for (let i: number = 0; i < toes.length; i++) {
    const t: readonly [number, number, number, number, number] = toes[i];
    const ca: number = Math.cos(t[4]);
    const sa: number = Math.sin(t[4]);
    const beanPts: Pt[] = [];
    for (let k: number = 0; k < 18; k++) {
      const ang: number = (k / 18) * Math.PI * 2;
      const bx: number = Math.cos(ang) * t[2];
      const by: number = Math.sin(ang) * t[3];
      const lx: number = t[0] + bx * ca - by * sa;
      const ly: number = t[1] + bx * sa + by * ca;
      beanPts.push(toWorld(lx, ly));
    }
    cv.fillPoly(beanPts, solidShader(mud, alpha * 0.96));
  }
}

// Lush rounded/scalloped storybook Geranium leaf with zonal horseshoe & palmate veins
function drawGeraniumLeaf(
  cv: Canvas2x,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotRad: number,
  cDark: RGB,
  cLight: RGB,
  showZone: boolean = true
): void {
  const cs: number = Math.cos(rotRad);
  const sn: number = Math.sin(rotRad);
  const toW = (lx: number, ly: number): Pt => ({
    x: cx + lx * cs - ly * sn,
    y: cy + lx * sn + ly * cs,
  });

  // Kidney-fan leaf outline with 7 plump scalloped lobes & basal stem notch at (-0.35*rx, 0)
  const steps: number = 84;
  const leafPts: Pt[] = [];
  for (let i: number = 0; i < steps; i++) {
    const a: number = -Math.PI + (i / steps) * Math.PI * 2;
    // Basal V-indentation around angle +-PI (stem side)
    const backDist: number = Math.min(
      Math.abs(a - Math.PI),
      Math.abs(a + Math.PI)
    );
    let rad: number;
    if (backDist < 0.48) {
      const u: number = backDist / 0.48;
      rad = 0.24 + 0.68 * smoothstep(0.0, 1.0, u);
    } else {
      const lobePhase: number = ((a + Math.PI - 0.48) / (Math.PI * 2 - 0.96)) * 7 * Math.PI;
      const scallop: number = 0.91 + 0.1 * Math.abs(Math.sin(lobePhase));
      rad = scallop;
    }
    leafPts.push(toW(Math.cos(a) * rx * rad, Math.sin(a) * ry * rad));
  }

  const pTop: Pt = toW(0, -ry);
  const pBot: Pt = toW(0, ry);
  cv.fillPoly(
    leafPts,
    linearGrad(pTop.x, pTop.y, pBot.x, pBot.y, [
      { t: 0.0, c: cLight },
      { t: 0.55, c: cLight },
      { t: 1.0, c: cDark },
    ])
  );

  // Characteristic darker geranium horseshoe "zonal" band mid-blade
  if (showZone && rx > 18) {
    const zoneArcOuter: Pt[] = [];
    const zoneArcInner: Pt[] = [];
    const zSteps: number = 32;
    for (let i: number = 0; i <= zSteps; i++) {
      const a: number = -Math.PI * 0.68 + (i / zSteps) * Math.PI * 1.36;
      zoneArcOuter.push(toW(Math.cos(a) * rx * 0.64, Math.sin(a) * ry * 0.64));
      zoneArcInner.push(toW(Math.cos(a) * rx * 0.44, Math.sin(a) * ry * 0.44));
    }
    zoneArcInner.reverse();
    cv.fillPoly([...zoneArcOuter, ...zoneArcInner], solidShader(hex("#1F542D"), 0.28));
  }

  cv.strokePath(leafPts, rx > 20 ? 2.5 : 2.0, INK, 0.95, true);

  // Palmate veins radiating from basal hub
  const hub: Pt = toW(-rx * 0.22, 0);
  const veinAngles: readonly number[] = [-1.65, -0.85, 0.0, 0.85, 1.65];
  for (let i: number = 0; i < veinAngles.length; i++) {
    const va: number = veinAngles[i];
    const midV: Pt = toW(
      -rx * 0.1 + Math.cos(va) * rx * 0.38,
      Math.sin(va) * ry * 0.34
    );
    const tipV: Pt = toW(
      Math.cos(va) * rx * 0.76,
      Math.sin(va) * ry * 0.76
    );
    const vp: Pt[] = p().moveTo(hub.x, hub.y).quadTo(midV.x, midV.y, tipV.x, tipV.y).build();
    cv.strokePath(
      vp,
      (t: number): number => (rx > 20 ? 1.6 : 1.2) * (1 - 0.55 * t),
      INK,
      0.66
    );
  }
}

// Single loose coral-red geranium petal (for spilled soil & front bevel lip!)
function drawLoosePetal(
  cv: Canvas2x,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rotRad: number,
  curled: boolean = false
): void {
  const cs: number = Math.cos(rotRad);
  const sn: number = Math.sin(rotRad);
  const toW = (lx: number, ly: number): Pt => ({
    x: cx + lx * cs - ly * sn,
    y: cy + lx * sn + ly * cs,
  });

  // Soft shadow underneath petal
  cv.fillPoly(
    ellipsePoly(cx + 1.5, cy + 2.5, rx * 0.92, ry * 0.65, rotRad, 20),
    solidShader(hex("#6B3F1D"), 0.36)
  );

  const p0: Pt = toW(-rx, 0);
  const c1: Pt = toW(-rx * 0.2, -ry * 1.15);
  const c2: Pt = toW(rx * 0.95, -ry * 0.95);
  const tip: Pt = toW(rx, 0);
  const c3: Pt = toW(rx * 0.95, ry * 0.95);
  const c4: Pt = toW(-rx * 0.2, ry * 1.15);

  const petPoly: Pt[] = p()
    .moveTo(p0.x, p0.y)
    .cubicTo(c1.x, c1.y, c2.x, c2.y, tip.x, tip.y)
    .cubicTo(c3.x, c3.y, c4.x, c4.y, p0.x, p0.y)
    .build();

  cv.fillPoly(
    petPoly,
    linearGrad(cx - rx, cy - ry, cx + rx, cy + ry, [
      { t: 0.0, c: hex("#FA745F") },
      { t: 0.55, c: hex("#E44A39") },
      { t: 1.0, c: hex("#B52C1E") },
    ])
  );

  if (curled) {
    const curlLip: Pt[] = p()
      .moveTo(p0.x, p0.y)
      .quadTo(c1.x, c1.y, tip.x, tip.y)
      .quadTo(toW(0, -ry * 0.35).x, toW(0, -ry * 0.35).y, p0.x, p0.y)
      .build();
    cv.fillPoly(curlLip, solidShader(hex("#FF9480"), 0.85));
  }

  cv.strokePath(petPoly, 1.8, INK, 0.94, true);
}

// Vivid 5-petal geranium floret helper + full multi-floret coral geranium cluster
function drawGeraniumFloret(
  cv: Canvas2x,
  cx: number,
  cy: number,
  rad: number,
  rotRad: number,
  cMain: RGB,
  cHi: RGB,
  cDeep: RGB
): void {
  for (let k: number = 0; k < 5; k++) {
    const a: number = rotRad + (k / 5) * Math.PI * 2;
    const cs: number = Math.cos(a);
    const sn: number = Math.sin(a);
    const px: number = cx + cs * rad * 0.56;
    const py: number = cy + sn * rad * 0.52;
    const petal: Pt[] = ellipsePoly(px, py, rad * 0.54, rad * 0.43, a, 22);
    const isTop: boolean = Math.sin(a) < 0.15;
    cv.fillPoly(
      petal,
      linearGrad(px - rad * 0.4, py - rad * 0.4, px + rad * 0.4, py + rad * 0.4, [
        { t: 0.0, c: isTop ? cHi : cMain },
        { t: 0.65, c: cMain },
        { t: 1.0, c: cDeep },
      ])
    );
    cv.strokePath(petal, 1.7, INK, 0.92, true);
  }
  // Tiny warm golden-cream stamen eye at center of floret
  const eye: Pt[] = ellipsePoly(cx, cy, rad * 0.18, rad * 0.17, 0, 14);
  cv.fillPoly(eye, solidShader(hex("#FFE79E"), 1.0));
  cv.strokePath(eye, 1.2, INK, 0.85, true);
}

function drawGeraniumCluster(
  cv: Canvas2x,
  cx: number,
  cy: number,
  scale: number,
  rotRad: number
): void {
  const cs: number = Math.cos(rotRad);
  const sn: number = Math.sin(rotRad);
  const off = (ox: number, oy: number): Pt => ({
    x: cx + (ox * cs - oy * sn) * scale,
    y: cy + (ox * sn + oy * cs) * scale,
  });

  // Back/shadow florets (#B52C1E / #D63E2E)
  const b1: Pt = off(-14, -6);
  const b2: Pt = off(14, -5);
  const b3: Pt = off(2, 11);
  drawGeraniumFloret(cv, b1.x, b1.y, 13.5 * scale, rotRad + 0.2, hex("#D23B2B"), hex("#EE604B"), hex("#A62518"));
  drawGeraniumFloret(cv, b2.x, b2.y, 13.5 * scale, rotRad + 0.9, hex("#D23B2B"), hex("#EE604B"), hex("#A62518"));
  drawGeraniumFloret(cv, b3.x, b3.y, 13.0 * scale, rotRad + 0.5, hex("#C83425"), hex("#E44A39"), hex("#9D2215"));

  // Mid & top sunlit coral-red florets (#E44A39 / #FA745F)
  const m1: Pt = off(-7, 5);
  const m2: Pt = off(9, 4);
  const top: Pt = off(0, -6);
  drawGeraniumFloret(cv, m1.x, m1.y, 14.0 * scale, rotRad + 0.4, hex("#E44A39"), hex("#FA745F"), hex("#B52C1E"));
  drawGeraniumFloret(cv, m2.x, m2.y, 14.0 * scale, rotRad + 1.1, hex("#E44A39"), hex("#FA745F"), hex("#B52C1E"));
  drawGeraniumFloret(cv, top.x, top.y, 15.0 * scale, rotRad + 0.75, hex("#EE5744"), hex("#FF8B77"), hex("#BE3021"));
}

function drawOverturnedPotAndSpill(cv: Canvas2x, rng: () => number): void {
  // 1. Soft ground cast shadows under pot, spilled soil, and geranium foliage
  cv.fillPoly(
    ellipsePoly(652, 718, 128, 36, 0.12, 64),
    radialGrad(652, 718, 128, 36, 0.12, [
      { t: 0.0, c: hex("#6E431C"), a: 0.58 },
      { t: 0.72, c: hex("#835327"), a: 0.32 },
      { t: 1.0, c: hex("#835327"), a: 0.0 },
    ])
  );
  cv.fillPoly(
    ellipsePoly(762, 782, 186, 56, 0.05, 64),
    radialGrad(762, 782, 186, 56, 0.05, [
      { t: 0.0, c: hex("#6B411B"), a: 0.48 },
      { t: 0.75, c: hex("#835327"), a: 0.24 },
      { t: 1.0, c: hex("#835327"), a: 0.0 },
    ])
  );

  // 2. Deep background geranium leaves tucked behind the overturned pot collar
  drawGeraniumLeaf(cv, 776, 594, 38, 34, -0.65, hex("#1D522C"), hex("#358048"), true);
  drawGeraniumLeaf(cv, 832, 616, 40, 36, -0.25, hex("#235D33"), hex("#3F8F52"), true);

  // 3. Tapered Collared Terracotta Pot Geometry (rising boldly above y=640 horizon)
  const potRot: number = 0.17;
  const aspect: number = 0.43;
  const bx: number = 566;
  const by: number = 636;
  const rBase: number = 46;

  const c0x: number = 676;
  const c0y: number = 655;
  const rBody: number = 66;
  const rCollar: number = 76;

  const c1x: number = 712;
  const c1y: number = 662;
  const rInner: number = 59;

  const nx: number = -Math.sin(potRot);
  const ny: number = Math.cos(potRot);

  const potBodyGrad: ShaderFn = linearGrad(
    630 - nx * 70,
    648 - ny * 70,
    630 + nx * 70,
    648 + ny * 70,
    [
      { t: 0.0, c: hex("#DA6E49") },
      { t: 0.22, c: hex("#E57D57") },
      { t: 0.52, c: hex("#C85A38") },
      { t: 0.82, c: hex("#8F361B") },
      { t: 0.94, c: hex("#762911") },
      { t: 1.0, c: hex("#993E21") },
    ]
  );

  const baseBackArc: Pt[] = ellipseArc(
    bx,
    by,
    rBase * aspect,
    rBase,
    potRot,
    Math.PI * 0.5,
    Math.PI * 1.5,
    36
  );
  const bodyFrontArc: Pt[] = ellipseArc(
    c0x,
    c0y,
    rBody * aspect,
    rBody,
    potRot,
    -Math.PI * 0.5,
    Math.PI * 0.5,
    36
  );
  cv.fillPoly([...baseBackArc, ...bodyFrontArc], potBodyGrad);

  // Potter's wheel ribs on terracotta body
  for (let i: number = 0; i < 2; i++) {
    const f: number = 0.34 + i * 0.32;
    const rx: number = bx + (c0x - bx) * f;
    const ry: number = by + (c0y - by) * f;
    const rr: number = rBase + (rBody - rBase) * f;
    const ribArc: Pt[] = ellipseArc(
      rx,
      ry,
      rr * aspect,
      rr,
      potRot,
      Math.PI * 0.56,
      Math.PI * 1.44,
      28
    );
    cv.strokePath(ribArc, 1.6, hex("#7A2B12"), 0.34);
    const ribHi: Pt[] = ellipseArc(
      rx + 2,
      ry + 0.4,
      rr * aspect,
      rr,
      potRot,
      Math.PI * 0.6,
      Math.PI * 1.4,
      28
    );
    cv.strokePath(ribHi, 1.2, hex("#ED8E6B"), 0.28);
  }

  cv.strokePath(
    [bodyFrontArc[bodyFrontArc.length - 1], ...baseBackArc, bodyFrontArc[0]],
    3.4,
    INK,
    0.98
  );

  // Rolled Terracotta Collar outer cylinder (from c0 to c1)
  const collarBackArc: Pt[] = ellipseArc(
    c0x,
    c0y,
    rCollar * aspect,
    rCollar,
    potRot,
    Math.PI * 0.5,
    Math.PI * 1.5,
    40
  );
  const collarFrontArc: Pt[] = ellipseArc(
    c1x,
    c1y,
    rCollar * aspect,
    rCollar,
    potRot,
    -Math.PI * 0.5,
    Math.PI * 0.5,
    40
  );
  cv.fillPoly(
    [...collarBackArc, ...collarFrontArc],
    linearGrad(
      695 - nx * 78,
      658 - ny * 78,
      695 + nx * 78,
      658 + ny * 78,
      [
        { t: 0.0, c: hex("#DF744E") },
        { t: 0.24, c: hex("#EC8661") },
        { t: 0.54, c: hex("#C85A38") },
        { t: 0.84, c: hex("#8B3318") },
        { t: 1.0, c: hex("#9C3F21") },
      ]
    )
  );

  cv.strokePath(
    [collarFrontArc[collarFrontArc.length - 1], ...collarBackArc, collarFrontArc[0]],
    3.3,
    INK,
    0.98
  );

  // Front face of rolled collar rim (at c1)
  const mouthOuterPoly: Pt[] = ellipsePoly(
    c1x,
    c1y,
    rCollar * aspect,
    rCollar,
    potRot,
    72
  );
  cv.fillPoly(
    mouthOuterPoly,
    linearGrad(c1x - 20, c1y - 76, c1x + 20, c1y + 76, [
      { t: 0.0, c: hex("#DC714C") },
      { t: 0.5, c: hex("#BC4F2E") },
      { t: 1.0, c: hex("#8A3217") },
    ])
  );
  cv.strokePath(mouthOuterPoly, 3.0, INK, 0.96, true);

  // Dark hollow terracotta interior inside open mouth
  const mouthInnerPoly: Pt[] = ellipsePoly(
    c1x - 2,
    c1y,
    rInner * aspect,
    rInner,
    potRot,
    68
  );
  cv.fillPoly(
    mouthInnerPoly,
    linearGrad(c1x - 22, c1y - 54, c1x + 18, c1y + 58, [
      { t: 0.0, c: hex("#200D07") },
      { t: 0.55, c: hex("#34180F") },
      { t: 1.0, c: hex("#4D2416") },
    ])
  );
  cv.strokePath(mouthInnerPoly, 2.6, INK, 0.96, true);

  // TRUE CUT-THROUGH V-NOTCH FRACTURE (x ~ 678..722, y ~ 580..626):
  // Physically carves away the upper-front rolled collar silhouette so the cool sage-mist
  // wall shows cleanly through the missing chunk!
  const skyCutout: Pt[] = [
    { x: 676, y: 578 },
    { x: 726, y: 578 },
    { x: 718, y: 607 },
    { x: 696, y: 622 },
    { x: 681, y: 594 },
  ];
  cv.fillPoly(skyCutout, WALL_SHADER);

  // Recessed dark interior pot-wall visible at the bottom tip of the broken V-gap
  const innerBreakGap: Pt[] = [
    { x: 692, y: 613 },
    { x: 718, y: 603 },
    { x: 714, y: 619 },
    { x: 696, y: 626 },
  ];
  cv.fillPoly(innerBreakGap, solidShader(hex("#281109"), 1.0));

  // 3D pale dry fractured terracotta clay walls framing the cut-through V-notch
  const leftFractureWall: Pt[] = [
    { x: 680, y: 587 },
    { x: 688, y: 588 },
    { x: 700, y: 621 },
    { x: 693, y: 625 },
  ];
  const rightFractureWall: Pt[] = [
    { x: 693, y: 625 },
    { x: 700, y: 621 },
    { x: 718, y: 598 },
    { x: 722, y: 605 },
  ];
  cv.fillPoly(leftFractureWall, solidShader(hex("#F2AE8E"), 1.0));
  cv.fillPoly(rightFractureWall, solidShader(hex("#DA805C"), 1.0));

  // Crisp editorial ink lines sealing the cut-through fracture silhouette & jagged crack
  cv.strokePath(
    [
      { x: 679, y: 587 },
      { x: 693, y: 625 },
      { x: 722, y: 604 },
    ],
    2.9,
    INK,
    0.98
  );
  cv.strokePath(
    [
      { x: 688, y: 588 },
      { x: 700, y: 621 },
      { x: 718, y: 598 },
    ],
    1.8,
    INK,
    0.92
  );
  // Jagged fracture crack radiating down the collar from the V-notch apex
  cv.strokePath(
    p().moveTo(693, 625).lineTo(685, 636).lineTo(688, 644).lineTo(679, 654).build(),
    1.8,
    INK,
    0.9
  );

  // 4. Rich Dark Espresso-Brown Potting Soil Cascade (x = 560..916, y = 674..854)
  const soilFan: Pt[] = p()
    .moveTo(693, 674)
    .cubicTo(720, 664, 762, 674, 802, 696)
    .cubicTo(852, 722, 910, 748, 914, 782)
    .cubicTo(918, 816, 868, 838, 812, 846)
    .cubicTo(756, 854, 700, 858, 646, 844)
    .cubicTo(602, 832, 566, 818, 560, 794)
    .cubicTo(554, 772, 602, 756, 650, 744)
    .cubicTo(680, 736, 695, 722, 693, 674)
    .build();

  cv.fillPoly(
    soilFan,
    radialGrad(726, 754, 190, 98, 0.08, [
      { t: 0.0, c: hex("#573625") },
      { t: 0.48, c: hex("#44291B") },
      { t: 0.85, c: hex("#301B10") },
      { t: 1.0, c: hex("#23130B") },
    ])
  );

  const soilMouthShadow: Pt[] = p()
    .moveTo(692, 674)
    .cubicTo(716, 670, 740, 690, 744, 722)
    .cubicTo(726, 742, 694, 740, 682, 718)
    .cubicTo(684, 700, 688, 686, 692, 674)
    .build();
  cv.fillPoly(soilMouthShadow, solidShader(hex("#211109"), 0.76));

  const soilMoundHi: Pt[] = p()
    .moveTo(728, 724)
    .cubicTo(772, 714, 836, 736, 862, 768)
    .cubicTo(838, 790, 772, 786, 724, 764)
    .cubicTo(714, 748, 718, 734, 728, 724)
    .build();
  cv.fillPoly(soilMoundHi, solidShader(hex("#5E3C29"), 0.56));

  cv.strokePath(soilFan, 3.0, INK, 0.96, true);

  // Deterministic sculpted soil clods & scattered potting crumbs
  const clodCenters: readonly [number, number, number][] = [
    [594, 794, 9.0],
    [624, 780, 11.0],
    [652, 816, 12.5],
    [686, 792, 11.5],
    [712, 828, 13.5],
    [752, 806, 14.0],
    [794, 824, 12.0],
    [838, 804, 13.0],
    [876, 784, 10.5],
    [806, 754, 11.0],
    [754, 756, 10.0],
    [662, 762, 9.0],
    [584, 808, 6.0],
    [634, 844, 6.6],
    [682, 862, 6.5],
    [766, 862, 6.2],
    [906, 814, 7.0],
    [926, 792, 5.4],
  ];

  for (let i: number = 0; i < clodCenters.length; i++) {
    const cx: number = clodCenters[i][0];
    const cy: number = clodCenters[i][1];
    const cr: number = clodCenters[i][2];
    const sides: number = 7;
    const clodPts: Pt[] = [];
    for (let k: number = 0; k < sides; k++) {
      const a: number = (k / sides) * Math.PI * 2 + rng() * 0.45;
      const rad: number = cr * (0.72 + rng() * 0.42);
      clodPts.push({
        x: cx + Math.cos(a) * rad,
        y: cy + Math.sin(a) * rad * 0.66,
      });
    }
    cv.fillPoly(
      clodPts,
      linearGrad(cx - cr, cy - cr * 0.6, cx + cr, cy + cr * 0.6, [
        { t: 0.0, c: hex("#684430") },
        { t: 0.55, c: hex("#452A1C") },
        { t: 1.0, c: hex("#26150C") },
      ])
    );
    cv.strokePath(clodPts, cr > 8 ? 2.1 : 1.6, INK, 0.92, true);
  }

  for (let i: number = 0; i < 32; i++) {
    const ang: number = rng() * Math.PI * 2;
    const dist: number = 35 + rng() * 172;
    const sx: number = 734 + Math.cos(ang) * dist;
    const sy: number = 786 + Math.sin(ang) * dist * 0.36;
    const sr: number = 2.0 + rng() * 2.7;
    if (sx < 606 && sy > 798) continue; // Keep pawprint lane 100% crumb-free!
    const isPerlite: boolean = i % 4 === 0 && dist < 140;
    cv.fillPoly(
      ellipsePoly(sx, sy, sr, sr * 0.72, rng() * 3, 10),
      solidShader(isPerlite ? hex("#EADBC1") : hex("#361E12"), isPerlite ? 0.88 : 0.92)
    );
  }

  // 5. Exposed Pale Cream Fibrous Roots (#EBDCC2) emerging from hollow mouth
  const roots: readonly Pt[][] = [
    p().moveTo(698, 660).cubicTo(726, 656, 746, 676, 770, 684).build(),
    p().moveTo(694, 674).cubicTo(722, 678, 742, 700, 772, 716).build(),
    p().moveTo(696, 688).cubicTo(718, 704, 724, 730, 746, 750).build(),
    p().moveTo(702, 680).cubicTo(728, 692, 756, 692, 786, 704).build(),
    p().moveTo(706, 698).cubicTo(716, 720, 700, 742, 710, 764).build(),
    p().moveTo(736, 690).quadTo(750, 708, 758, 734).build(),
  ];
  for (let i: number = 0; i < roots.length; i++) {
    const rt: Pt[] = roots[i];
    cv.strokePath(
      rt,
      (t: number): number => (4.8 - i * 0.3) * (1 - 0.68 * t),
      INK,
      0.94
    );
    cv.strokePath(
      rt,
      (t: number): number => (3.0 - i * 0.18) * (1 - 0.7 * t),
      i % 2 === 0 ? hex("#F2E4CC") : hex("#DBC8AA"),
      1.0
    );
  }

  // 6. Lush Scalloped Geranium Foliage + 3 Bright Coral-Red Flower Clusters!
  const stems: readonly Pt[][] = [
    p().moveTo(736, 678).quadTo(790, 636, 874, 598).build(),
    p().moveTo(742, 684).quadTo(824, 684, 910, 714).build(),
    p().moveTo(738, 692).quadTo(772, 742, 806, 788).build(),
    p().moveTo(734, 676).quadTo(762, 622, 796, 580).build(),
  ];
  for (let i: number = 0; i < stems.length; i++) {
    cv.strokePath(stems[i], 5.6, INK, 0.96);
    cv.strokePath(stems[i], 3.2, hex("#479B59"), 1.0);
  }

  // Overlapping rounded/scalloped zonal geranium leaves (#286B3B / #4BA158 / #72BF6E)
  drawGeraniumLeaf(cv, 796, 566, 36, 33, -1.05, hex("#286B3B"), hex("#57AE63"), true);
  drawGeraniumLeaf(cv, 854, 646, 42, 38, -0.22, hex("#2A703E"), hex("#5BB266"), true);
  drawGeraniumLeaf(cv, 904, 674, 38, 35, 0.16, hex("#286B3B"), hex("#4BA158"), true);
  drawGeraniumLeaf(cv, 868, 756, 40, 36, 0.55, hex("#286B3B"), hex("#56AC62"), true);
  drawGeraniumLeaf(cv, 784, 738, 36, 33, 0.85, hex("#256336"), hex("#4BA158"), true);
  drawGeraniumLeaf(cv, 808, 658, 38, 35, -0.45, hex("#3B8D4E"), hex("#72BF6E"), true);
  drawGeraniumLeaf(cv, 838, 704, 35, 32, 0.25, hex("#3E9151"), hex("#78C573"), true);

  // 3 Vivid Coral-Red Geranium Flower Clusters tumbling out with the foliage!
  drawGeraniumCluster(cv, 888, 594, 1.06, -0.18);
  drawGeraniumCluster(cv, 926, 718, 0.96, 0.24);
  drawGeraniumCluster(cv, 812, 796, 0.88, 0.42);

  // 5 Loose Fallen Coral-Red Petals across dark soil & oak tabletop
  drawLoosePetal(cv, 666, 812, 11.5, 7.5, 0.35, false);
  drawLoosePetal(cv, 736, 842, 12.0, 7.8, -0.22, true);
  drawLoosePetal(cv, 874, 830, 11.0, 7.2, 0.62, false);
  drawLoosePetal(cv, 616, 768, 10.5, 6.8, -0.48, false);
  drawLoosePetal(cv, 760, 764, 10.0, 6.5, 0.85, false);

  // 7. Playful Front-Edge Spillage: 6 Soil Crumbs + 1 Curled Coral Petal over Front Bevel Lip (y = 882..948)!
  const bevelCrumbs: readonly [number, number, number][] = [
    [688, 876, 5.2],
    [714, 885, 6.4],
    [758, 889, 5.6],
    [704, 912, 5.8],
    [748, 926, 6.2],
    [726, 946, 4.6],
  ];
  for (let i: number = 0; i < bevelCrumbs.length; i++) {
    const bx0: number = bevelCrumbs[i][0];
    const by0: number = bevelCrumbs[i][1];
    const br0: number = bevelCrumbs[i][2];
    // Cast drop shadow on chamfer/apron
    cv.fillPoly(
      ellipsePoly(bx0 + 1.8, by0 + 3.2, br0 * 0.95, br0 * 0.72, 0.2, 14),
      solidShader(hex("#5A3718"), 0.42)
    );
    const cPts: Pt[] = [];
    for (let k: number = 0; k < 6; k++) {
      const a: number = (k / 6) * Math.PI * 2 + i * 0.5;
      const rr: number = br0 * (0.78 + ((k * 3 + i) % 3) * 0.14);
      cPts.push({ x: bx0 + Math.cos(a) * rr, y: by0 + Math.sin(a) * rr * 0.78 });
    }
    cv.fillPoly(
      cPts,
      linearGrad(bx0 - br0, by0 - br0, bx0 + br0, by0 + br0, [
        { t: 0.0, c: hex("#66422E") },
        { t: 1.0, c: hex("#2C190F") },
      ])
    );
    cv.strokePath(cPts, 1.6, INK, 0.92, true);
  }

  // 1 Curled Coral-Red Geranium Petal perched/tumbling right over the front chamfer lip!
  drawLoosePetal(cv, 734, 896, 13.0, 8.4, 0.42, true);
}

function drawProudTuxedoCat(cv: Canvas2x): void {
  // 1. Directional cast shadow under the plump seated cat inside the golden spotlight
  cv.fillPoly(
    ellipsePoly(368, 782, 142, 34, 0.02, 68),
    radialGrad(368, 782, 142, 34, 0.02, [
      { t: 0.0, c: hex("#8B5B2A"), a: 0.52 },
      { t: 0.72, c: hex("#A4703A"), a: 0.28 },
      { t: 1.0, c: hex("#A4703A"), a: 0.0 },
    ])
  );

  // 2. Smoking-Gun Tell #2: Enlarged Curved Terracotta Rim-Shard (x = 222..298, y = 776..812)
  // ~65% juts boldly forward-left from beneath the cat's front-left white toes!
  cv.fillPoly(
    ellipsePoly(258, 803, 39, 11, -0.06, 36),
    solidShader(hex("#7E4F22"), 0.5)
  );
  // Top curved rolled-collar terracotta face
  const shardTop: Pt[] = p()
    .moveTo(222, 790)
    .quadTo(256, 773, 298, 784)
    .lineTo(284, 802)
    .lineTo(252, 805)
    .lineTo(222, 790)
    .build();
  cv.fillPoly(
    shardTop,
    linearGrad(224, 776, 294, 804, [
      { t: 0.0, c: hex("#E8825C") },
      { t: 0.55, c: hex("#C85A38") },
      { t: 1.0, c: hex("#983B1E") },
    ])
  );
  // Thick pale dry fractured clay front thickness facets (matching pot's V-notch!)
  const shardLeftBreak: Pt[] = [
    { x: 222, y: 790 },
    { x: 252, y: 805 },
    { x: 251, y: 813 },
    { x: 224, y: 798 },
  ];
  const shardRightBreak: Pt[] = [
    { x: 252, y: 805 },
    { x: 284, y: 802 },
    { x: 283, y: 810 },
    { x: 251, y: 813 },
  ];
  cv.fillPoly(shardLeftBreak, solidShader(hex("#F2AE8E"), 1.0));
  cv.fillPoly(shardRightBreak, solidShader(hex("#DC835F"), 1.0));

  const shardFullOutline: Pt[] = p()
    .moveTo(222, 790)
    .quadTo(256, 773, 298, 784)
    .lineTo(284, 802)
    .lineTo(283, 810)
    .lineTo(251, 813)
    .lineTo(224, 798)
    .lineTo(222, 790)
    .build();
  cv.strokePath(shardFullOutline, 2.6, INK, 0.98, true);
  cv.strokePath(
    [
      { x: 223, y: 790 },
      { x: 252, y: 805 },
      { x: 284, y: 802 },
    ],
    1.7,
    INK,
    0.88
  );
  // Rolled-collar ridge line on shard proving it snapped off the pot collar
  cv.strokePath(
    p().moveTo(232, 791).quadTo(258, 781, 288, 789).build(),
    1.4,
    hex("#8F3519"),
    0.65
  );

  // 3. Plush ~10% Fuller Pear-Shaped Seated Torso & Haunch (~1:2.1 head-to-body ratio!)
  const bodyPoly: Pt[] = p()
    .moveTo(282, 334)
    .cubicTo(328, 328, 376, 334, 398, 366)
    .cubicTo(426, 408, 452, 476, 470, 558)
    .cubicTo(486, 636, 484, 724, 448, 772)
    .cubicTo(422, 788, 332, 786, 280, 766)
    .cubicTo(258, 712, 250, 628, 244, 548)
    .cubicTo(238, 462, 258, 378, 282, 334)
    .build();

  cv.fillPoly(
    bodyPoly,
    linearGrad(236, 410, 480, 690, [
      { t: 0.0, c: hex("#3E3638") },
      { t: 0.28, c: hex("#2A2426") },
      { t: 0.72, c: hex("#231E20") },
      { t: 1.0, c: hex("#191517") },
    ])
  );

  // Warm sun-kissed rim highlight on upper shoulder/back
  const backRimHi: Pt[] = p()
    .moveTo(390, 356)
    .cubicTo(418, 398, 440, 458, 456, 526)
    .cubicTo(444, 518, 426, 456, 400, 406)
    .cubicTo(390, 384, 386, 368, 390, 356)
    .build();
  cv.fillPoly(backRimHi, solidShader(hex("#4A4042"), 0.74));

  // Plush folded hind-leg / thigh haunch contour for authentic feline sitting volume
  const thighShade: Pt[] = p()
    .moveTo(396, 594)
    .cubicTo(442, 604, 462, 668, 442, 756)
    .cubicTo(422, 774, 392, 774, 386, 752)
    .cubicTo(408, 704, 412, 642, 396, 594)
    .build();
  cv.fillPoly(thighShade, solidShader(hex("#1B1618"), 0.55));
  cv.strokePath(
    p().moveTo(396, 596).cubicTo(438, 610, 454, 674, 434, 754).build(),
    2.5,
    INK,
    0.88
  );

  cv.strokePath(bodyPoly, 3.6, INK, 0.98, true);

  // 4. Zero-Tangent Plush Coiled Tail Tucked Primly UP Against Right Hip (x = 442..504, y = 700..768)
  // Completely clears foreground tabletop (y > 785) for pot-ring & 3-pawprint trail!
  const tailCharcoal: Pt[] = p()
    .moveTo(448, 738)
    .cubicTo(476, 742, 504, 730, 502, 706)
    .cubicTo(500, 684, 474, 678, 456, 696)
    .cubicTo(444, 708, 448, 726, 464, 726)
    .cubicTo(474, 726, 476, 714, 470, 708)
    .cubicTo(482, 706, 484, 722, 472, 734)
    .cubicTo(462, 742, 446, 752, 442, 764)
    .cubicTo(468, 770, 498, 758, 504, 732)
    .build();
  void tailCharcoal;

  // Clean S-curl plush hip tail (lowest point y = 768!)
  const hipTail: Pt[] = p()
    .moveTo(444, 758)
    .cubicTo(478, 772, 506, 752, 504, 722)
    .cubicTo(502, 694, 476, 684, 456, 700)
    .cubicTo(444, 710, 446, 728, 460, 732)
    .cubicTo(470, 734, 476, 724, 474, 716)
    .cubicTo(482, 718, 480, 736, 464, 740)
    .cubicTo(454, 742, 446, 748, 444, 758)
    .build();
  cv.fillPoly(
    hipTail,
    linearGrad(446, 690, 504, 766, [
      { t: 0.0, c: hex("#433A3C") },
      { t: 0.5, c: hex("#272224") },
      { t: 1.0, c: hex("#1A1618") },
    ])
  );

  // Snowy-white tail-tip tucked neatly at upper curl (x = 446..478, y = 696..733)
  const hipTailWhite: Pt[] = p()
    .moveTo(474, 693)
    .lineTo(470, 704)
    .lineTo(477, 711)
    .cubicTo(476, 724, 470, 734, 458, 732)
    .cubicTo(445, 728, 444, 710, 456, 699)
    .cubicTo(462, 694, 468, 692, 474, 693)
    .build();
  cv.fillPoly(
    hipTailWhite,
    linearGrad(446, 694, 476, 732, [
      { t: 0.0, c: hex("#FFFDF8") },
      { t: 1.0, c: hex("#E2D7C3") },
    ])
  );
  cv.strokePath(hipTail, 3.2, INK, 0.98, true);
  cv.strokePath(
    p().moveTo(474, 694).lineTo(470, 704).lineTo(477, 712).build(),
    1.9,
    INK,
    0.9
  );

  // 5. Organically Tapered Forelegs (drawn BEFORE proud chest ruff so ruff drapes cleanly!)
  const leftSleeve: Pt[] = p()
    .moveTo(248, 542)
    .cubicTo(252, 608, 258, 678, 263, 738)
    .lineTo(314, 738)
    .cubicTo(317, 682, 320, 616, 322, 556)
    .lineTo(248, 542)
    .build();
  cv.fillPoly(
    leftSleeve,
    linearGrad(248, 645, 320, 645, [
      { t: 0.0, c: hex("#493F41") },
      { t: 0.36, c: hex("#2A2426") },
      { t: 1.0, c: hex("#1D191B") },
    ])
  );
  cv.strokePath(
    p().moveTo(249, 548).cubicTo(253, 612, 258, 678, 263, 738).build(),
    3.4,
    INK,
    0.98
  );
  cv.strokePath(
    p().moveTo(320, 566).cubicTo(319, 624, 316, 684, 314, 738).build(),
    2.9,
    INK,
    0.96
  );

  const rightSleeve: Pt[] = p()
    .moveTo(324, 540)
    .cubicTo(329, 608, 334, 682, 338, 740)
    .lineTo(388, 738)
    .cubicTo(392, 682, 395, 622, 395, 570)
    .cubicTo(376, 548, 348, 538, 324, 540)
    .build();
  cv.fillPoly(
    rightSleeve,
    linearGrad(326, 560, 396, 720, [
      { t: 0.0, c: hex("#272123") },
      { t: 0.55, c: hex("#231E20") },
      { t: 1.0, c: hex("#1B1719") },
    ])
  );
  cv.strokePath(
    p().moveTo(328, 568).cubicTo(331, 626, 334, 686, 338, 740).build(),
    2.9,
    INK,
    0.96
  );
  cv.strokePath(
    p().moveTo(394, 580).cubicTo(395, 632, 392, 686, 388, 738).build(),
    3.3,
    INK,
    0.96
  );

  // 6. Shorter, Proud, Tapered Fluffy Chest Ruff (y = 330..574, sweeping left to x = 216!)
  // Crisp pointed fur tufts instead of lumpy round bubbles!
  const chestRuff: Pt[] = p()
    .moveTo(278, 330)
    .cubicTo(240, 362, 212, 418, 216, 474)
    .cubicTo(220, 518, 248, 554, 286, 570)
    .lineTo(304, 577)
    .lineTo(309, 564)
    .cubicTo(324, 558, 338, 542, 346, 522)
    .lineTo(356, 525)
    .lineTo(351, 506)
    .cubicTo(358, 482, 360, 452, 354, 426)
    .lineTo(364, 424)
    .lineTo(354, 404)
    .cubicTo(354, 376, 348, 350, 336, 334)
    .lineTo(278, 330)
    .build();

  cv.fillPoly(
    chestRuff,
    linearGrad(216, 395, 358, 558, [
      { t: 0.0, c: hex("#FFFDF9") },
      { t: 0.5, c: hex("#FAF7F0") },
      { t: 0.84, c: hex("#EAE0CE") },
      { t: 1.0, c: hex("#DCD0BA") },
    ])
  );

  // Pillowy underside volume shadow on proud puffed chest ruff
  const ruffUnderside: Pt[] = p()
    .moveTo(220, 486)
    .cubicTo(232, 532, 264, 562, 304, 574)
    .cubicTo(326, 562, 342, 542, 348, 518)
    .cubicTo(324, 544, 288, 546, 260, 526)
    .cubicTo(238, 512, 226, 498, 220, 486)
    .build();
  cv.fillPoly(ruffUnderside, solidShader(hex("#E2D6C1"), 0.82));
  cv.strokePath(chestRuff, 3.3, INK, 0.98, true);

  // 7. Paired Soft Rounded 3-Toe Mittens (Left Pins Shard; Right = Mud-Dipped Sock!)
  // Left Snowy-White Mitten (x = 256..318, y = 732..796)
  const leftMitten: Pt[] = p()
    .moveTo(263, 736)
    .lineTo(276, 730)
    .lineTo(288, 736)
    .lineTo(301, 730)
    .lineTo(314, 737)
    .cubicTo(318, 756, 320, 776, 310, 789)
    .cubicTo(300, 798, 268, 798, 258, 788)
    .cubicTo(250, 778, 255, 754, 263, 736)
    .build();
  cv.fillPoly(
    leftMitten,
    linearGrad(254, 734, 316, 794, [
      { t: 0.0, c: hex("#FFFDF9") },
      { t: 0.65, c: hex("#FAF7F0") },
      { t: 1.0, c: hex("#E0D4BE") },
    ])
  );
  cv.strokePath(leftMitten, 3.1, INK, 0.98, true);
  cv.strokePath(p().moveTo(274, 794).quadTo(273, 778, 277, 768).build(), 2.0, INK, 0.92);
  cv.strokePath(p().moveTo(294, 795).quadTo(294, 778, 297, 768).build(), 2.0, INK, 0.92);

  // Right Mud-Dipped Sock Mitten (x = 336..398, y = 735..798 — Tell #3!)
  const rightMitten: Pt[] = p()
    .moveTo(338, 738)
    .lineTo(351, 732)
    .lineTo(363, 738)
    .lineTo(376, 732)
    .lineTo(388, 738)
    .cubicTo(395, 756, 400, 778, 390, 791)
    .cubicTo(380, 800, 346, 800, 338, 789)
    .cubicTo(331, 778, 334, 756, 338, 738)
    .build();
  cv.fillPoly(
    rightMitten,
    linearGrad(334, 736, 394, 796, [
      { t: 0.0, c: hex("#FAF7F0") },
      { t: 0.6, c: hex("#F3EDE0") },
      { t: 1.0, c: hex("#DDD0BA") },
    ])
  );

  // Toe-and-ankle-deep dark potting-soil "mud sock" (#382014) + mud flecks on ankle!
  const mudSock: Pt[] = p()
    .moveTo(335, 766)
    .cubicTo(346, 758, 356, 765, 366, 757)
    .cubicTo(376, 750, 388, 756, 395, 764)
    .cubicTo(399, 777, 396, 786, 390, 792)
    .cubicTo(380, 800, 346, 800, 338, 789)
    .cubicTo(333, 782, 333, 774, 335, 766)
    .build();
  cv.fillPoly(
    mudSock,
    linearGrad(336, 754, 392, 798, [
      { t: 0.0, c: hex("#4D2E1E") },
      { t: 0.45, c: hex("#382014") },
      { t: 1.0, c: hex("#26140B") },
    ])
  );
  // Crisp mud splatter flecks above the sock line on white ankle fur
  cv.fillPoly(ellipsePoly(351, 750, 4.2, 3.0, -0.2, 14), solidShader(hex("#382014"), 0.88));
  cv.fillPoly(ellipsePoly(376, 745, 3.4, 2.5, 0.3, 14), solidShader(hex("#382014"), 0.84));
  cv.fillPoly(ellipsePoly(363, 753, 2.5, 2.0, 0.1, 12), solidShader(hex("#4B2D1D"), 0.82));

  cv.strokePath(rightMitten, 3.1, INK, 0.98, true);
  cv.strokePath(p().moveTo(354, 797).quadTo(354, 780, 357, 770).build(), 2.1, INK, 0.95);
  cv.strokePath(p().moveTo(374, 797).quadTo(375, 780, 377, 770).build(), 2.1, INK, 0.95);

  // 8. Larger Sculpted Aristocratic Head & Pointed Ears (Peaking y = 154, Tilted ~20-deg Up-Left!)
  // Far (viewer-left) pointed black ear — silhouette 100% clear!
  const leftEarOuter: Pt[] = p()
    .moveTo(254, 236)
    .cubicTo(248, 200, 253, 170, 264, 154)
    .cubicTo(286, 164, 306, 184, 318, 208)
    .lineTo(254, 236)
    .build();
  cv.fillPoly(
    leftEarOuter,
    linearGrad(252, 158, 314, 228, [
      { t: 0.0, c: hex("#534749") },
      { t: 0.38, c: hex("#342C2E") },
      { t: 1.0, c: hex("#262022") },
    ])
  );
  const leftEarInner: Pt[] = p()
    .moveTo(264, 226)
    .cubicTo(260, 198, 263, 178, 268, 167)
    .cubicTo(283, 176, 297, 192, 305, 208)
    .lineTo(264, 226)
    .build();
  cv.fillPoly(
    leftEarInner,
    linearGrad(262, 168, 300, 222, [
      { t: 0.0, c: hex("#EBACA0") },
      { t: 1.0, c: hex("#C78074") },
    ])
  );
  cv.strokePath(leftEarOuter, 3.5, INK, 0.98, true);

  // Near (viewer-right) pointed black ear — silhouette 100% clear!
  const rightEarOuter: Pt[] = p()
    .moveTo(352, 208)
    .cubicTo(374, 182, 394, 164, 412, 160)
    .cubicTo(420, 184, 420, 218, 412, 248)
    .lineTo(352, 208)
    .build();
  cv.fillPoly(
    rightEarOuter,
    linearGrad(358, 164, 416, 244, [
      { t: 0.0, c: hex("#383032") },
      { t: 1.0, c: hex("#221D1F") },
    ])
  );
  const rightEarInner: Pt[] = p()
    .moveTo(366, 213)
    .cubicTo(382, 192, 395, 178, 405, 174)
    .cubicTo(410, 194, 409, 218, 402, 238)
    .lineTo(366, 213)
    .build();
  cv.fillPoly(
    rightEarInner,
    linearGrad(372, 176, 406, 236, [
      { t: 0.0, c: hex("#E8A79B") },
      { t: 1.0, c: hex("#C27A6E") },
    ])
  );
  cv.strokePath(rightEarOuter, 3.5, INK, 0.98, true);

  // Fuller Rounded British-Shorthair / Plush Tuxedo Head (center ~(324, 272))
  const headPoly: Pt[] = p()
    .moveTo(254, 232)
    .cubicTo(286, 198, 348, 196, 390, 220)
    .cubicTo(424, 242, 432, 288, 412, 318)
    .cubicTo(394, 344, 346, 348, 298, 342)
    .cubicTo(256, 336, 234, 310, 238, 278)
    .cubicTo(240, 256, 244, 244, 254, 232)
    .build();
  cv.fillPoly(
    headPoly,
    linearGrad(238, 212, 422, 326, [
      { t: 0.0, c: hex("#4D4244") },
      { t: 0.28, c: hex("#2E282A") },
      { t: 0.78, c: hex("#241F21") },
      { t: 1.0, c: hex("#1B1719") },
    ])
  );

  // Fluffy cream ear-furnishing wisps
  cv.strokePath(p().moveTo(270, 218).quadTo(278, 206, 289, 204).build(), 2.2, hex("#FAF7F0"), 0.9);
  cv.strokePath(p().moveTo(374, 218).quadTo(388, 212, 398, 218).build(), 2.2, hex("#FAF7F0"), 0.9);

  // Aristocratic Bicolor Tuxedo Face Mask (#FAF7F0)
  // Widow's peak at (306, 236) framing high-contrast ivory cheek/eye planes
  const faceMask: Pt[] = p()
    .moveTo(306, 236)
    .cubicTo(322, 242, 358, 236, 380, 254)
    .cubicTo(400, 270, 396, 306, 372, 326)
    .cubicTo(348, 344, 304, 345, 272, 336)
    .cubicTo(246, 328, 235, 302, 242, 274)
    .cubicTo(247, 250, 266, 234, 288, 236)
    .cubicTo(297, 237, 302, 235, 306, 236)
    .build();

  cv.fillPoly(
    faceMask,
    linearGrad(242, 248, 382, 338, [
      { t: 0.0, c: hex("#FFFDF9") },
      { t: 0.62, c: hex("#FAF7F0") },
      { t: 1.0, c: hex("#E4DAC6") },
    ])
  );

  // Sculpted underside plane on proud lifted chin to sell ~20-deg upward tilt!
  const chinShade: Pt[] = p()
    .moveTo(248, 312)
    .cubicTo(274, 330, 328, 334, 368, 318)
    .cubicTo(346, 342, 294, 344, 266, 333)
    .lineTo(248, 312)
    .build();
  cv.fillPoly(chinShade, solidShader(hex("#DDD1BC"), 0.88));

  // Confident outer head silhouette ink strokes
  cv.strokePath(
    p()
      .moveTo(272, 335)
      .cubicTo(244, 326, 235, 302, 240, 276)
      .cubicTo(242, 256, 246, 244, 254, 232)
      .build(),
    3.5,
    INK,
    0.98
  );
  cv.strokePath(
    p().moveTo(314, 206).cubicTo(332, 202, 348, 204, 360, 209).build(),
    3.4,
    INK,
    0.98
  );
  cv.strokePath(
    p()
      .moveTo(411, 244)
      .cubicTo(428, 270, 426, 304, 408, 324)
      .cubicTo(394, 338, 372, 344, 350, 344)
      .build(),
    3.5,
    INK,
    0.98
  );

  // 9. Hilarious Aristocratic Deadpan Face (100% Pure Drawn Vector Bezier Curves!)
  // ZERO anime blush, ZERO floating white eyebrows, ZERO happy ^ ^ arcs, ZERO :3 grin!
  // Serenely shut, snooty downward-scooping closed eyelids with thick upper-lid taper & chic outer lash flicks:

  // Delicate upper-lid fold creases above snooty shut lids
  cv.strokePath(
    p().moveTo(259, 244).quadTo(274, 249, 289, 245).build(),
    1.3,
    INK,
    0.36
  );
  cv.strokePath(
    p().moveTo(328, 250).quadTo(350, 258, 371, 252).build(),
    1.4,
    INK,
    0.38
  );

  // Soft warm lid-plane shadow just above the closed lash line
  const leftLidWash: Pt[] = p()
    .moveTo(258, 248)
    .quadTo(275, 253, 291, 250)
    .quadTo(275, 260, 258, 248)
    .build();
  const rightLidWash: Pt[] = p()
    .moveTo(326, 256)
    .quadTo(350, 262, 373, 260)
    .quadTo(350, 271, 326, 256)
    .build();
  cv.fillPoly(leftLidWash, solidShader(hex("#E5DAC6"), 0.85));
  cv.fillPoly(rightLidWash, solidShader(hex("#E5DAC6"), 0.85));

  // Far (viewer-left) downward-scooping snooty closed eyelid + upward outer lash flick
  const leftSnootyLid: Pt[] = p()
    .moveTo(251, 244)
    .cubicTo(256, 250, 264, 258, 276, 258)
    .cubicTo(284, 258, 289, 254, 292, 251)
    .build();
  cv.strokePath(
    leftSnootyLid,
    (t: number): number => 1.3 + 2.3 * Math.sin(Math.pow(t, 0.85) * Math.PI),
    INK,
    1.0
  );

  // Near (viewer-right) downward-scooping snooty closed eyelid + chic upward outer lash flick
  const rightSnootyLid: Pt[] = p()
    .moveTo(325, 256)
    .cubicTo(335, 266, 355, 270, 370, 263)
    .cubicTo(375, 261, 379, 258, 383, 254)
    .build();
  cv.strokePath(
    rightSnootyLid,
    (t: number): number => 1.5 + 2.4 * Math.sin(t * Math.PI),
    INK,
    1.0
  );

  // Sculpted rose-pink triangular nose perched loftily at (301, 270)
  const nosePoly: Pt[] = p()
    .moveTo(291, 267)
    .quadTo(301, 264, 312, 268)
    .quadTo(308, 277, 300, 279)
    .quadTo(294, 276, 291, 267)
    .build();
  cv.fillPoly(
    nosePoly,
    linearGrad(301, 265, 301, 279, [
      { t: 0.0, c: hex("#F2A398") },
      { t: 1.0, c: hex("#D4786D") },
    ])
  );
  cv.strokePath(nosePoly, 2.0, INK, 0.98, true);

  // Small, tight, prim deadpan vector mouth (~36px wide, subtle one-sided micro-smirk!)
  cv.strokePath(p().moveTo(300, 279).lineTo(298, 287).build(), 2.1, INK, 0.98);
  const primMouthLeft: Pt[] = p()
    .moveTo(298, 287)
    .quadTo(291, 292, 283, 291)
    .build();
  const primMouthRight: Pt[] = p()
    .moveTo(298, 287)
    .cubicTo(306, 293, 316, 293, 323, 289)
    .build();
  cv.strokePath(primMouthLeft, 2.1, INK, 0.98);
  cv.strokePath(primMouthRight, 2.2, INK, 0.98);

  // Proud lifted-chin curve selling lofty ~20-deg skyward denial
  cv.strokePath(
    p().moveTo(285, 305).quadTo(299, 310, 315, 307).build(),
    1.8,
    hex("#B8AA93"),
    0.9
  );

  // Crisp Arched Ivory Whiskers
  const whiskers: readonly Pt[][] = [
    p().moveTo(260, 280).quadTo(220, 268, 180, 274).build(),
    p().moveTo(258, 288).quadTo(216, 282, 176, 292).build(),
    p().moveTo(261, 296).quadTo(222, 296, 186, 310).build(),
    p().moveTo(346, 288).quadTo(392, 280, 440, 288).build(),
    p().moveTo(348, 296).quadTo(396, 294, 446, 306).build(),
    p().moveTo(344, 304).quadTo(390, 308, 436, 324).build(),
  ];
  for (let i: number = 0; i < whiskers.length; i++) {
    const wPts: Pt[] = whiskers[i];
    const shadowPts: Pt[] = wPts.map((pt: Pt) => ({ x: pt.x, y: pt.y + 1.2 }));
    cv.strokePath(
      shadowPts,
      (t: number): number => 2.2 * (1 - 0.65 * t),
      INK,
      0.5
    );
    cv.strokePath(
      wPts,
      (t: number): number => 2.0 * (1 - 0.68 * t),
      hex("#FFFDF9"),
      0.98
    );
  }

  // 10. Smoking-Gun Tell #1 (Instant Head-Level Punchline!):
  // Crooked Vivid Coral-Red Geranium Blossom Crown + Small Scalloped Leaf + Soil Crumbs
  // Perched askew atop the cat's crown (x = 308..376, y = 148..208) leaving BOTH black ears cleanly visible!
  // Soft crown contact shadow
  cv.fillPoly(
    ellipsePoly(338, 206, 32, 9, 0.14, 28),
    solidShader(hex("#140E10"), 0.55)
  );
  // Short snapped green geranium stem sticking jauntily out left
  const crownStem: Pt[] = p().moveTo(298, 202).quadTo(314, 194, 332, 194).build();
  cv.strokePath(crownStem, 4.8, INK, 0.96);
  cv.strokePath(crownStem, 2.6, hex("#4BA158"), 1.0);

  // Small scalloped emerald geranium leaf tucked crookedly under right side of crown
  drawGeraniumLeaf(cv, 360, 194, 20, 17, 0.32, hex("#286B3B"), hex("#68BC6B"), false);

  // Vivid coral-red geranium blossom cluster (~52px wide) perched crookedly on the cat's head!
  drawGeraniumCluster(cv, 334, 180, 0.96, 0.22);

  // Tiny dark potting-soil crumbs scattered right onto the black crown under the flower!
  cv.fillPoly(ellipsePoly(313, 213, 3.6, 2.4, 0.2, 12), solidShader(hex("#5C3A26"), 0.96));
  cv.strokePath(ellipsePoly(313, 213, 3.6, 2.4, 0.2, 12), 1.1, INK, 0.85, true);
  cv.fillPoly(ellipsePoly(327, 217, 2.6, 1.9, -0.3, 12), solidShader(hex("#4B2E1E"), 0.94));
}

// ============================================================================
// Verified IEEE CRC32 + 5-Filter Adaptive (None/Sub/Up/Avg/Paeth) RGB PNG Encoder
// ============================================================================

const CRC_TABLE: Uint32Array = (() => {
  const table: Uint32Array = new Uint32Array(256);
  for (let n: number = 0; n < 256; n++) {
    let c: number = n;
    for (let k: number = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(typeBytes: Uint8Array, data: Uint8Array): number {
  let c: number = 0xffffffff;
  for (let i: number = 0; i < typeBytes.length; i++) {
    c = CRC_TABLE[(c ^ typeBytes[i]) & 0xff] ^ (c >>> 8);
  }
  for (let i: number = 0; i < data.length; i++) {
    c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeU32BE(dst: Uint8Array, offset: number, val: number): void {
  dst[offset] = (val >>> 24) & 0xff;
  dst[offset + 1] = (val >>> 16) & 0xff;
  dst[offset + 2] = (val >>> 8) & 0xff;
  dst[offset + 3] = val & 0xff;
}

function makeChunk(typeAscii: string, data: Uint8Array): Uint8Array {
  const typeBytes: Uint8Array = new Uint8Array(4);
  for (let i: number = 0; i < 4; i++) {
    typeBytes[i] = typeAscii.charCodeAt(i) & 0xff;
  }
  const chunk: Uint8Array = new Uint8Array(12 + data.length);
  writeU32BE(chunk, 0, data.length);
  chunk.set(typeBytes, 4);
  chunk.set(data, 8);
  const crc: number = crc32(typeBytes, data);
  writeU32BE(chunk, 8 + data.length, crc);
  return chunk;
}

function paethPredictor(a: number, b: number, c: number): number {
  const p: number = a + b - c;
  const pa: number = Math.abs(p - a);
  const pb: number = Math.abs(p - b);
  const pc: number = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function encodePngRGB(width: number, height: number, rgb: Uint8Array): Buffer {
  if (width !== 1024 || height !== 1024) {
    throw new Error("PNG dimensions must be 1024x1024");
  }
  if (rgb.length !== width * height * 3) {
    throw new Error("RGB buffer size mismatch");
  }

  const bpp: number = 3;
  const rowBytes: number = width * bpp;
  const raw: Uint8Array = new Uint8Array(height * (1 + rowBytes));
  const f0Row: Uint8Array = new Uint8Array(rowBytes);
  const f1Row: Uint8Array = new Uint8Array(rowBytes);
  const f2Row: Uint8Array = new Uint8Array(rowBytes);
  const f3Row: Uint8Array = new Uint8Array(rowBytes);
  const f4Row: Uint8Array = new Uint8Array(rowBytes);

  for (let y: number = 0; y < height; y++) {
    const curOff: number = y * rowBytes;
    const prevOff: number = (y - 1) * rowBytes;
    let sad0: number = 0;
    let sad1: number = 0;
    let sad2: number = 0;
    let sad3: number = 0;
    let sad4: number = 0;

    for (let i: number = 0; i < rowBytes; i++) {
      const x: number = rgb[curOff + i];
      const a: number = i >= bpp ? rgb[curOff + i - bpp] : 0;
      const b: number = y > 0 ? rgb[prevOff + i] : 0;
      const c: number = y > 0 && i >= bpp ? rgb[prevOff + i - bpp] : 0;

      f0Row[i] = x;
      sad0 += x < 128 ? x : 256 - x;

      const v1: number = (x - a) & 0xff;
      f1Row[i] = v1;
      sad1 += v1 < 128 ? v1 : 256 - v1;

      const v2: number = (x - b) & 0xff;
      f2Row[i] = v2;
      sad2 += v2 < 128 ? v2 : 256 - v2;

      const v3: number = (x - ((a + b) >> 1)) & 0xff;
      f3Row[i] = v3;
      sad3 += v3 < 128 ? v3 : 256 - v3;

      const v4: number = (x - paethPredictor(a, b, c)) & 0xff;
      f4Row[i] = v4;
      sad4 += v4 < 128 ? v4 : 256 - v4;
    }

    let bestType: number = 0;
    let bestSad: number = sad0;
    let bestRow: Uint8Array = f0Row;
    if (sad1 < bestSad) {
      bestType = 1;
      bestSad = sad1;
      bestRow = f1Row;
    }
    if (sad2 < bestSad) {
      bestType = 2;
      bestSad = sad2;
      bestRow = f2Row;
    }
    if (sad3 < bestSad) {
      bestType = 3;
      bestSad = sad3;
      bestRow = f3Row;
    }
    if (sad4 < bestSad) {
      bestType = 4;
      bestRow = f4Row;
    }

    const dstOff: number = y * (1 + rowBytes);
    raw[dstOff] = bestType;
    raw.set(bestRow, dstOff + 1);
  }

  const compDefault: Buffer = deflateSync(raw, { level: 9 });
  const compFiltered: Buffer = deflateSync(raw, {
    level: 9,
    strategy: zlibConstants.Z_FILTERED,
  });
  const compressed: Buffer =
    compFiltered.length < compDefault.length ? compFiltered : compDefault;

  const sig: Uint8Array = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrData: Uint8Array = new Uint8Array(13);
  writeU32BE(ihdrData, 0, width);
  writeU32BE(ihdrData, 4, height);
  ihdrData[8] = 8; // bitDepth = 8
  ihdrData[9] = 2; // colorType = 2 (Truecolor RGB)
  ihdrData[10] = 0; // compression = deflate
  ihdrData[11] = 0; // filter = adaptive
  ihdrData[12] = 0; // interlace = none

  const ihdr: Uint8Array = makeChunk("IHDR", ihdrData);
  const idat: Uint8Array = makeChunk("IDAT", compressed);
  const iend: Uint8Array = makeChunk("IEND", new Uint8Array(0));

  const png: Buffer = Buffer.allocUnsafe(
    sig.length + ihdr.length + idat.length + iend.length
  );
  let pos: number = 0;
  png.set(sig, pos);
  pos += sig.length;
  png.set(ihdr, pos);
  pos += ihdr.length;
  png.set(idat, pos);
  pos += idat.length;
  png.set(iend, pos);

  if (png.length > 1048576) {
    throw new Error(`PNG exceeds 1 MiB budget: ${png.length}`);
  }
  return png;
}

function main(): void {
  const rng: () => number = createRng(0x20261226);
  const cv: Canvas2x = new Canvas2x();

  drawBackgroundAndStage(cv, rng);
  drawSunbeamAndStolenSpot(cv);

  // Overturned terracotta pot, true cut-through rim fracture, soil cascade & coral geraniums
  drawOverturnedPotAndSpill(cv, rng);

  // 3 crisp, larger 4-toe muddy cat pawprints marching unobstructed from soil spill to muddy paw!
  drawPawprint(cv, 562, 822, Math.PI * 0.96, 1.4, 0.88);
  drawPawprint(cv, 492, 834, Math.PI * 1.03, 1.38, 0.82);
  drawPawprint(cv, 424, 818, Math.PI * 1.09, 1.34, 0.76);

  drawProudTuxedoCat(cv);

  const outRgb: Uint8Array = cv.downsample2x();

  const png: Buffer = encodePngRGB(OUT_W, OUT_H, outRgb);
  const outPath: string = process.env.OUTPUT_PATH || "/output/entry.png";
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, png);
}

main();
