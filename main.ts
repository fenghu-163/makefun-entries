import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

type RGB = readonly [number, number, number];

interface Pt {
  x: number;
  y: number;
}

interface TentacleSpec {
  pts: Pt[];
  rBase: number;
  rTip: number;
  ventralSide: 1 | -1;
  cupCount: number;
  cupStart?: number;
  cupEnd?: number;
  warmBias?: number;
}

interface BowlOptions {
  cx: number;
  cy: number;
  scale: number;
  exterior: "vermilion" | "indigo" | "cream";
  brothLevel: number;
  chashuCount: number;
  eggHalves: number;
  narutoCount: number;
  noriCount: number;
  scallions: boolean;
  tiltRad?: number;
}

const OUT_W = 1024;
const OUT_H = 1024;
const SS = 2;
const W = OUT_W * SS;
const H = OUT_H * SS;

const INK: RGB = [30, 17, 13]; // #1E110D warm dark-umber ink

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function clampByte(v: number): number {
  const n = Math.round(v);
  return n < 0 ? 0 : n > 255 ? 255 : n;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hex(s: string): RGB {
  const h = s.startsWith("#") ? s.slice(1) : s;
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const u = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * u,
    a[1] + (b[1] - a[1]) * u,
    a[2] + (b[2] - a[2]) * u,
  ];
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

class GouacheCanvas {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8Array;

  // Scratch buffers for ribbon & tentacle rasterization
  private readonly segX: Float64Array;
  private readonly segY: Float64Array;
  private readonly segR: Float64Array;
  private readonly segU: Float64Array;
  private readonly activeIdx: Int32Array;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 3);
    this.segX = new Float64Array(256);
    this.segY = new Float64Array(256);
    this.segR = new Float64Array(256);
    this.segU = new Float64Array(256);
    this.activeIdx = new Int32Array(256);
  }

  blendPx(px: number, py: number, r: number, g: number, b: number, alpha: number): void {
    if (alpha <= 0.001 || px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const idx = (py * this.w + px) * 3;
    if (alpha >= 0.999) {
      this.data[idx] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
      this.data[idx + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
      this.data[idx + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
      return;
    }
    const a = alpha > 1 ? 1 : alpha;
    const inv = 1 - a;
    this.data[idx] = (this.data[idx] * inv + r * a + 0.5) | 0;
    this.data[idx + 1] = (this.data[idx + 1] * inv + g * a + 0.5) | 0;
    this.data[idx + 2] = (this.data[idx + 2] * inv + b * a + 0.5) | 0;
  }

  glowPx(px: number, py: number, r: number, g: number, b: number, strength: number): void {
    if (strength <= 0.001 || px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const idx = (py * this.w + px) * 3;
    const k = strength > 1 ? 1 : strength;
    const dr = this.data[idx];
    const dg = this.data[idx + 1];
    const db = this.data[idx + 2];
    // Warm soft-screen additive glow with symmetric rounding (no floor truncation jitter)
    const nr = dr + r * k * (1 - dr / 340);
    const ng = dg + g * k * (1 - dg / 340);
    const nb = db + b * k * (1 - db / 340);
    this.data[idx] = nr >= 255 ? 255 : (nr + 0.5) | 0;
    this.data[idx + 1] = ng >= 255 ? 255 : (ng + 0.5) | 0;
    this.data[idx + 2] = nb >= 255 ? 255 : (nb + 0.5) | 0;
  }

  fillVerticalGrad(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    stops: readonly { t: number; c: RGB }[],
    alpha = 1
  ): void {
    const px0 = clamp(Math.floor(x0 * SS), 0, this.w - 1);
    const py0 = clamp(Math.floor(y0 * SS), 0, this.h - 1);
    const px1 = clamp(Math.ceil(x1 * SS), 0, this.w);
    const py1 = clamp(Math.ceil(y1 * SS), 0, this.h);
    const span = Math.max(1, (y1 - y0) * SS);
    const basePy = y0 * SS;

    for (let py = py0; py < py1; py++) {
      const t = clamp((py + 0.5 - basePy) / span, 0, 1);
      let c0 = stops[0].c;
      let c1 = stops[stops.length - 1].c;
      let lt = 0;
      for (let i = 0; i < stops.length - 1; i++) {
        if (t >= stops[i].t && t <= stops[i + 1].t) {
          c0 = stops[i].c;
          c1 = stops[i + 1].c;
          lt = (t - stops[i].t) / Math.max(1e-6, stops[i + 1].t - stops[i].t);
          break;
        }
      }
      const r = c0[0] + (c1[0] - c0[0]) * lt;
      const g = c0[1] + (c1[1] - c0[1]) * lt;
      const b = c0[2] + (c1[2] - c0[2]) * lt;
      if (alpha >= 0.999) {
        const ri = clampByte(r);
        const gi = clampByte(g);
        const bi = clampByte(b);
        let idx = (py * this.w + px0) * 3;
        for (let px = px0; px < px1; px++) {
          this.data[idx] = ri;
          this.data[idx + 1] = gi;
          this.data[idx + 2] = bi;
          idx += 3;
        }
      } else {
        for (let px = px0; px < px1; px++) {
          this.blendPx(px, py, r, g, b, alpha);
        }
      }
    }
  }

  fillRadialGlow(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    col: RGB,
    peak: number,
    power = 1.8,
    additive = true
  ): void {
    const scx = cx * SS;
    const scy = cy * SS;
    const srx = Math.max(1, rx * SS);
    const sry = Math.max(1, ry * SS);
    const px0 = clamp(Math.floor(scx - srx), 0, this.w - 1);
    const py0 = clamp(Math.floor(scy - sry), 0, this.h - 1);
    const px1 = clamp(Math.ceil(scx + srx), 0, this.w);
    const py1 = clamp(Math.ceil(scy + sry), 0, this.h);
    const invRx = 1 / srx;
    const invRy = 1 / sry;

    for (let py = py0; py < py1; py++) {
      const dy = (py + 0.5 - scy) * invRy;
      const dy2 = dy * dy;
      if (dy2 >= 1) continue;
      for (let px = px0; px < px1; px++) {
        const dx = (px + 0.5 - scx) * invRx;
        const d2 = dx * dx + dy2;
        if (d2 >= 1) continue;
        // C2-smooth Gaussian-bell falloff (zero center cone kink & fast scalar math)
        const om = 1 - d2;
        const om2 = om * om;
        const falloff = (power > 1.85 ? om2 * om : om2) * peak;
        if (additive) {
          this.glowPx(px, py, col[0], col[1], col[2], falloff);
        } else {
          this.blendPx(px, py, col[0], col[1], col[2], falloff);
        }
      }
    }
  }

  fillRect(
    x: number,
    y: number,
    w: number,
    h: number,
    col: RGB,
    alpha = 1,
    inkW = 0,
    inkCol: RGB = INK
  ): void {
    this.fillRoundRect(x, y, w, h, 0, col, alpha, inkW, inkCol);
  }

  fillRoundRect(
    x: number,
    y: number,
    w: number,
    h: number,
    rad: number,
    col: RGB,
    alpha = 1,
    inkW = 0,
    inkCol: RGB = INK
  ): void {
    const sx = (x + w * 0.5) * SS;
    const sy = (y + h * 0.5) * SS;
    const hw = Math.max(0.5, w * 0.5 * SS);
    const hh = Math.max(0.5, h * 0.5 * SS);
    const sr = clamp(rad * SS, 0, Math.min(hw, hh));
    const sInk = inkW * SS;
    const pad = sInk + 2;
    const px0 = clamp(Math.floor(sx - hw - pad), 0, this.w - 1);
    const py0 = clamp(Math.floor(sy - hh - pad), 0, this.h - 1);
    const px1 = clamp(Math.ceil(sx + hw + pad), 0, this.w);
    const py1 = clamp(Math.ceil(sy + hh + pad), 0, this.h);

    for (let py = py0; py < py1; py++) {
      const qy = Math.abs(py + 0.5 - sy) - (hh - sr);
      for (let px = px0; px < px1; px++) {
        const qx = Math.abs(px + 0.5 - sx) - (hw - sr);
        const ox = qx > 0 ? qx : 0;
        const oy = qy > 0 ? qy : 0;
        const sd = Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - sr;
        if (sd > sInk + 0.8) continue;

        if (sInk > 0) {
          const outerCov = 1 - smoothstep(sInk - 0.65, sInk + 0.65, sd);
          const bodyCov = 1 - smoothstep(-0.65, 0.65, sd);
          const r = inkCol[0] + (col[0] - inkCol[0]) * bodyCov;
          const g = inkCol[1] + (col[1] - inkCol[1]) * bodyCov;
          const b = inkCol[2] + (col[2] - inkCol[2]) * bodyCov;
          this.blendPx(px, py, r, g, b, outerCov * alpha);
        } else {
          const cov = 1 - smoothstep(-0.65, 0.65, sd);
          this.blendPx(px, py, col[0], col[1], col[2], cov * alpha);
        }
      }
    }
  }

  fillEllipse(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    col: RGB,
    alpha = 1,
    inkW = 0,
    inkCol: RGB = INK,
    hiCol?: RGB,
    hiDx = -0.28,
    hiDy = -0.32
  ): void {
    const scx = cx * SS;
    const scy = cy * SS;
    const srx = Math.max(0.6, rx * SS);
    const sry = Math.max(0.6, ry * SS);
    const sInk = inkW * SS;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const maxR = Math.max(srx, sry) + sInk + 3;
    const px0 = clamp(Math.floor(scx - maxR), 0, this.w - 1);
    const py0 = clamp(Math.floor(scy - maxR), 0, this.h - 1);
    const px1 = clamp(Math.ceil(scx + maxR), 0, this.w);
    const py1 = clamp(Math.ceil(scy + maxR), 0, this.h);

    for (let py = py0; py < py1; py++) {
      const wy = py + 0.5 - scy;
      for (let px = px0; px < px1; px++) {
        const wx = px + 0.5 - scx;
        const lx = wx * c + wy * s;
        const ly = -wx * s + wy * c;
        const nx = lx / srx;
        const ny = ly / sry;
        const m = Math.hypot(nx, ny);
        // Approximate physical pixel signed distance to ellipse boundary
        const grad = Math.hypot(nx / srx, ny / sry) || 1 / Math.min(srx, sry);
        const sd = (m - 1) / grad;
        if (sd > sInk + 0.8) continue;

        let fr = col[0];
        let fg = col[1];
        let fb = col[2];
        if (hiCol) {
          const hd = Math.hypot(nx - hiDx, ny - hiDy);
          const ht = clamp(1 - hd * 0.85, 0, 1);
          const h2 = ht * ht;
          fr += (hiCol[0] - fr) * h2;
          fg += (hiCol[1] - fg) * h2;
          fb += (hiCol[2] - fb) * h2;
        }

        if (sInk > 0) {
          const outerCov = 1 - smoothstep(sInk - 0.65, sInk + 0.65, sd);
          const bodyCov = 1 - smoothstep(-0.65, 0.65, sd);
          const r = inkCol[0] + (fr - inkCol[0]) * bodyCov;
          const g = inkCol[1] + (fg - inkCol[1]) * bodyCov;
          const b = inkCol[2] + (fb - inkCol[2]) * bodyCov;
          this.blendPx(px, py, r, g, b, outerCov * alpha);
        } else {
          const cov = 1 - smoothstep(-0.65, 0.65, sd);
          this.blendPx(px, py, fr, fg, fb, cov * alpha);
        }
      }
    }
  }

  fillPolygon(
    pts: readonly Pt[],
    colTop: RGB,
    colBot: RGB = colTop,
    alpha = 1,
    inkW = 0,
    inkCol: RGB = INK
  ): void {
    if (pts.length < 3) return;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < pts.length; i++) {
      const sy = pts[i].y * SS;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }
    const py0 = clamp(Math.floor(minY), 0, this.h - 1);
    const py1 = clamp(Math.ceil(maxY), 0, this.h);
    const spanY = Math.max(1, maxY - minY);
    const nodes: number[] = [];

    for (let py = py0; py < py1; py++) {
      const y = py + 0.5;
      nodes.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const yi = pts[i].y * SS;
        const yj = pts[j].y * SS;
        if ((yi < y && yj >= y) || (yj < y && yi >= y)) {
          const xi = pts[i].x * SS;
          const xj = pts[j].x * SS;
          nodes.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
        }
      }
      nodes.sort((a, b) => a - b);
      const t = clamp((y - minY) / spanY, 0, 1);
      const r = colTop[0] + (colBot[0] - colTop[0]) * t;
      const g = colTop[1] + (colBot[1] - colTop[1]) * t;
      const b = colTop[2] + (colBot[2] - colTop[2]) * t;
      for (let k = 0; k + 1 < nodes.length; k += 2) {
        const xStart = nodes[k];
        const xEnd = nodes[k + 1];
        const pxStart = clamp(Math.floor(xStart), 0, this.w - 1);
        const pxEnd = clamp(Math.ceil(xEnd), 0, this.w);
        for (let px = pxStart; px < pxEnd; px++) {
          const xc = px + 0.5;
          const covL = clamp(xc - xStart + 0.5, 0, 1);
          const covR = clamp(xEnd - xc + 0.5, 0, 1);
          this.blendPx(px, py, r, g, b, covL * covR * alpha);
        }
      }
    }

    if (inkW > 0) {
      const closed = pts.concat([pts[0]]);
      this.strokePolyline(closed, inkW, inkW, inkCol, alpha);
    }
  }

  strokePolyline(
    pts: readonly Pt[],
    wStart: number,
    wEnd: number,
    col: RGB,
    alpha = 1
  ): void {
    if (pts.length < 2) return;
    const n = Math.min(pts.length, 255);
    let totalLen = 0;
    this.segX[0] = pts[0].x * SS;
    this.segY[0] = pts[0].y * SS;
    this.segU[0] = 0;
    for (let i = 1; i < n; i++) {
      this.segX[i] = pts[i].x * SS;
      this.segY[i] = pts[i].y * SS;
      totalLen += Math.hypot(
        this.segX[i] - this.segX[i - 1],
        this.segY[i] - this.segY[i - 1]
      );
      this.segU[i] = totalLen;
    }
    const invLen = totalLen > 1e-5 ? 1 / totalLen : 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      this.segU[i] *= invLen;
      const r = lerp(wStart, wEnd, this.segU[i]) * 0.5 * SS;
      this.segR[i] = Math.max(0.35, r);
      const pad = this.segR[i] + 2;
      if (this.segX[i] - pad < minX) minX = this.segX[i] - pad;
      if (this.segY[i] - pad < minY) minY = this.segY[i] - pad;
      if (this.segX[i] + pad > maxX) maxX = this.segX[i] + pad;
      if (this.segY[i] + pad > maxY) maxY = this.segY[i] + pad;
    }

    const bx0 = clamp(Math.floor(minX), 0, this.w - 1);
    const by0 = clamp(Math.floor(minY), 0, this.h - 1);
    const bx1 = clamp(Math.ceil(maxX), 0, this.w);
    const by1 = clamp(Math.ceil(maxY), 0, this.h);
    const TILE = 32;

    for (let ty = by0; ty < by1; ty += TILE) {
      const ty1 = Math.min(by1, ty + TILE);
      const tcy = (ty + ty1) * 0.5;
      for (let tx = bx0; tx < bx1; tx += TILE) {
        const tx1 = Math.min(bx1, tx + TILE);
        const tcx = (tx + tx1) * 0.5;
        let act = 0;
        for (let i = 0; i < n - 1; i++) {
          const x0 = this.segX[i];
          const y0 = this.segY[i];
          const x1 = this.segX[i + 1];
          const y1 = this.segY[i + 1];
          const rPad = Math.max(this.segR[i], this.segR[i + 1]) + 25;
          if (
            tcx >= Math.min(x0, x1) - rPad &&
            tcx <= Math.max(x0, x1) + rPad &&
            tcy >= Math.min(y0, y1) - rPad &&
            tcy <= Math.max(y0, y1) + rPad
          ) {
            this.activeIdx[act++] = i;
          }
        }
        if (act === 0) continue;

        for (let py = ty; py < ty1; py++) {
          const y = py + 0.5;
          for (let px = tx; px < tx1; px++) {
            const x = px + 0.5;
            let bestSd = 1e9;
            for (let k = 0; k < act; k++) {
              const i = this.activeIdx[k];
              const x0 = this.segX[i];
              const y0 = this.segY[i];
              const dx = this.segX[i + 1] - x0;
              const dy = this.segY[i + 1] - y0;
              const len2 = dx * dx + dy * dy;
              const t =
                len2 > 1e-6
                  ? clamp(((x - x0) * dx + (y - y0) * dy) / len2, 0, 1)
                  : 0;
              const qx = x0 + dx * t;
              const qy = y0 + dy * t;
              const rr = this.segR[i] + (this.segR[i + 1] - this.segR[i]) * t;
              const sd = Math.hypot(x - qx, y - qy) - rr;
              if (sd < bestSd) bestSd = sd;
            }
            if (bestSd < 0.7) {
              const cov = 1 - smoothstep(-0.65, 0.65, bestSd);
              this.blendPx(px, py, col[0], col[1], col[2], cov * alpha);
            }
          }
        }
      }
    }
  }

  strokeCubic(
    p0: Pt,
    p1: Pt,
    p2: Pt,
    p3: Pt,
    wStart: number,
    wEnd: number,
    col: RGB,
    alpha = 1,
    steps = 36
  ): void {
    const pts = sampleCubicSpline([p0, p1, p2, p3], steps);
    this.strokePolyline(pts, wStart, wEnd, col, alpha);
  }

  drawShadedRibbon(
    pts: readonly Pt[],
    rStart: number,
    rEnd: number,
    cEdgeA: RGB,
    cMid: RGB,
    cEdgeB: RGB,
    inkW: number,
    alpha = 1,
    inkCol: RGB = INK
  ): void {
    if (pts.length < 2) return;
    const n = Math.min(pts.length, 255);
    let totalLen = 0;
    this.segX[0] = pts[0].x * SS;
    this.segY[0] = pts[0].y * SS;
    this.segU[0] = 0;
    for (let i = 1; i < n; i++) {
      this.segX[i] = pts[i].x * SS;
      this.segY[i] = pts[i].y * SS;
      totalLen += Math.hypot(
        this.segX[i] - this.segX[i - 1],
        this.segY[i] - this.segY[i - 1]
      );
      this.segU[i] = totalLen;
    }
    const invLen = totalLen > 1e-5 ? 1 / totalLen : 0;
    const sInk = inkW * SS;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      this.segU[i] *= invLen;
      this.segR[i] = Math.max(0.6, lerp(rStart, rEnd, this.segU[i]) * SS);
      const pad = this.segR[i] + sInk + 3;
      if (this.segX[i] - pad < minX) minX = this.segX[i] - pad;
      if (this.segY[i] - pad < minY) minY = this.segY[i] - pad;
      if (this.segX[i] + pad > maxX) maxX = this.segX[i] + pad;
      if (this.segY[i] + pad > maxY) maxY = this.segY[i] + pad;
    }

    const bx0 = clamp(Math.floor(minX), 0, this.w - 1);
    const by0 = clamp(Math.floor(minY), 0, this.h - 1);
    const bx1 = clamp(Math.ceil(maxX), 0, this.w);
    const by1 = clamp(Math.ceil(maxY), 0, this.h);
    const TILE = 32;

    for (let ty = by0; ty < by1; ty += TILE) {
      const ty1 = Math.min(by1, ty + TILE);
      const tcy = (ty + ty1) * 0.5;
      for (let tx = bx0; tx < bx1; tx += TILE) {
        const tx1 = Math.min(bx1, tx + TILE);
        const tcx = (tx + tx1) * 0.5;
        let act = 0;
        for (let i = 0; i < n - 1; i++) {
          const x0 = this.segX[i];
          const y0 = this.segY[i];
          const x1 = this.segX[i + 1];
          const y1 = this.segY[i + 1];
          const rPad = Math.max(this.segR[i], this.segR[i + 1]) + sInk + 26;
          if (
            tcx >= Math.min(x0, x1) - rPad &&
            tcx <= Math.max(x0, x1) + rPad &&
            tcy >= Math.min(y0, y1) - rPad &&
            tcy <= Math.max(y0, y1) + rPad
          ) {
            this.activeIdx[act++] = i;
          }
        }
        if (act === 0) continue;

        for (let py = ty; py < ty1; py++) {
          const y = py + 0.5;
          for (let px = tx; px < tx1; px++) {
            const x = px + 0.5;
            let bestSd = 1e9;
            let bestS = 0;
            for (let k = 0; k < act; k++) {
              const i = this.activeIdx[k];
              const x0 = this.segX[i];
              const y0 = this.segY[i];
              const dx = this.segX[i + 1] - x0;
              const dy = this.segY[i + 1] - y0;
              const len2 = dx * dx + dy * dy;
              const t =
                len2 > 1e-6
                  ? clamp(((x - x0) * dx + (y - y0) * dy) / len2, 0, 1)
                  : 0;
              const qx = x0 + dx * t;
              const qy = y0 + dy * t;
              const rr = this.segR[i] + (this.segR[i + 1] - this.segR[i]) * t;
              const dist = Math.hypot(x - qx, y - qy);
              const sd = dist - rr;
              if (sd < bestSd) {
                bestSd = sd;
                const cross = dx * (y - y0) - dy * (x - x0);
                const sign = cross >= 0 ? 1 : -1;
                bestS = sign * clamp(dist / Math.max(0.5, rr), 0, 1);
              }
            }

            if (bestSd > sInk + 0.75) continue;

            let cr: number;
            let cg: number;
            let cb: number;
            if (bestS < 0) {
              const u = -bestS;
              cr = cMid[0] + (cEdgeA[0] - cMid[0]) * u;
              cg = cMid[1] + (cEdgeA[1] - cMid[1]) * u;
              cb = cMid[2] + (cEdgeA[2] - cMid[2]) * u;
            } else {
              const u = bestS;
              cr = cMid[0] + (cEdgeB[0] - cMid[0]) * u;
              cg = cMid[1] + (cEdgeB[1] - cMid[1]) * u;
              cb = cMid[2] + (cEdgeB[2] - cMid[2]) * u;
            }

            if (sInk > 0) {
              const outerCov = 1 - smoothstep(sInk - 0.65, sInk + 0.65, bestSd);
              const bodyCov = 1 - smoothstep(-0.65, 0.65, bestSd);
              const r = inkCol[0] + (cr - inkCol[0]) * bodyCov;
              const g = inkCol[1] + (cg - inkCol[1]) * bodyCov;
              const b = inkCol[2] + (cb - inkCol[2]) * bodyCov;
              this.blendPx(px, py, r, g, b, outerCov * alpha);
            } else {
              const cov = 1 - smoothstep(-0.65, 0.65, bestSd);
              this.blendPx(px, py, cr, cg, cb, cov * alpha);
            }
          }
        }
      }
    }
  }

  drawSoftSteamPlume(
    pts: readonly Pt[],
    rStart: number,
    rEnd: number,
    colCore: RGB,
    colEdge: RGB,
    peakAlpha: number
  ): void {
    if (pts.length < 2) return;
    const n = Math.min(pts.length, 255);
    let totalLen = 0;
    this.segX[0] = pts[0].x * SS;
    this.segY[0] = pts[0].y * SS;
    this.segU[0] = 0;
    for (let i = 1; i < n; i++) {
      this.segX[i] = pts[i].x * SS;
      this.segY[i] = pts[i].y * SS;
      totalLen += Math.hypot(
        this.segX[i] - this.segX[i - 1],
        this.segY[i] - this.segY[i - 1]
      );
      this.segU[i] = totalLen;
    }
    const invLen = totalLen > 1e-5 ? 1 / totalLen : 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      this.segU[i] *= invLen;
      this.segR[i] = Math.max(1.0, lerp(rStart, rEnd, this.segU[i]) * SS);
      const pad = this.segR[i] + 3;
      if (this.segX[i] - pad < minX) minX = this.segX[i] - pad;
      if (this.segY[i] - pad < minY) minY = this.segY[i] - pad;
      if (this.segX[i] + pad > maxX) maxX = this.segX[i] + pad;
      if (this.segY[i] + pad > maxY) maxY = this.segY[i] + pad;
    }

    const bx0 = clamp(Math.floor(minX), 0, this.w - 1);
    const by0 = clamp(Math.floor(minY), 0, this.h - 1);
    const bx1 = clamp(Math.ceil(maxX), 0, this.w);
    const by1 = clamp(Math.ceil(maxY), 0, this.h);
    const TILE = 32;

    for (let ty = by0; ty < by1; ty += TILE) {
      const ty1 = Math.min(by1, ty + TILE);
      const tcy = (ty + ty1) * 0.5;
      for (let tx = bx0; tx < bx1; tx += TILE) {
        const tx1 = Math.min(bx1, tx + TILE);
        const tcx = (tx + tx1) * 0.5;
        let act = 0;
        for (let i = 0; i < n - 1; i++) {
          const x0 = this.segX[i];
          const y0 = this.segY[i];
          const x1 = this.segX[i + 1];
          const y1 = this.segY[i + 1];
          const rPad = Math.max(this.segR[i], this.segR[i + 1]) + 26;
          if (
            tcx >= Math.min(x0, x1) - rPad &&
            tcx <= Math.max(x0, x1) + rPad &&
            tcy >= Math.min(y0, y1) - rPad &&
            tcy <= Math.max(y0, y1) + rPad
          ) {
            this.activeIdx[act++] = i;
          }
        }
        if (act === 0) continue;

        for (let py = ty; py < ty1; py++) {
          const y = py + 0.5;
          for (let px = tx; px < tx1; px++) {
            const x = px + 0.5;
            let bestNorm = 1e9;
            let bestU = 0;
            for (let k = 0; k < act; k++) {
              const i = this.activeIdx[k];
              const x0 = this.segX[i];
              const y0 = this.segY[i];
              const dx = this.segX[i + 1] - x0;
              const dy = this.segY[i + 1] - y0;
              const len2 = dx * dx + dy * dy;
              const t =
                len2 > 1e-6
                  ? clamp(((x - x0) * dx + (y - y0) * dy) / len2, 0, 1)
                  : 0;
              const qx = x0 + dx * t;
              const qy = y0 + dy * t;
              const rr = this.segR[i] + (this.segR[i + 1] - this.segR[i]) * t;
              const norm = Math.hypot(x - qx, y - qy) / rr;
              if (norm < bestNorm) {
                bestNorm = norm;
                bestU = this.segU[i] + (this.segU[i + 1] - this.segU[i]) * t;
              }
            }
            if (bestNorm >= 1.0) continue;

            // Velvety radial & longitudinal vapor feathering (zero hard cutout edges!)
            const om = 1 - bestNorm * bestNorm;
            const radial = om * om * Math.sqrt(om);
            const uFade =
              smoothstep(0.0, 0.16, bestU) * (1 - smoothstep(0.54, 1.0, bestU));
            const a = peakAlpha * radial * uFade;
            if (a <= 0.002) continue;
            const cr = colEdge[0] + (colCore[0] - colEdge[0]) * om;
            const cg = colEdge[1] + (colCore[1] - colEdge[1]) * om;
            const cb = colEdge[2] + (colCore[2] - colEdge[2]) * om;
            this.blendPx(px, py, cr, cg, cb, a);
          }
        }
      }
    }
  }

  drawTentacle(spec: TentacleSpec): void {
    const pts = sampleMultiCubic(spec.pts, 28);
    if (pts.length < 2) return;
    const n = Math.min(pts.length, 255);
    let totalLen = 0;
    this.segX[0] = pts[0].x * SS;
    this.segY[0] = pts[0].y * SS;
    this.segU[0] = 0;
    for (let i = 1; i < n; i++) {
      this.segX[i] = pts[i].x * SS;
      this.segY[i] = pts[i].y * SS;
      totalLen += Math.hypot(
        this.segX[i] - this.segX[i - 1],
        this.segY[i] - this.segY[i - 1]
      );
      this.segU[i] = totalLen;
    }
    const invLen = totalLen > 1e-5 ? 1 / totalLen : 0;

    // Gouache coral-vermilion & peach-ivory palette
    const dorsalDeep = hex("#C63522");
    const dorsalMid = hex("#E8533A");
    const dorsalSpec = hex("#FF8B64");
    const blushTrans = hex("#F39D7E");
    const ventralCream = hex("#FADBB8");
    const cauldronGold = hex("#FFD57E");

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < n; i++) {
      this.segU[i] *= invLen;
      const u = this.segU[i];
      // Organic muscular octopus taper
      const taper = Math.pow(1 - u, 0.82);
      const rLog = spec.rTip + (spec.rBase - spec.rTip) * taper;
      this.segR[i] = Math.max(1.2, rLog * SS);
      const pad = this.segR[i] + 7;
      if (this.segX[i] - pad < minX) minX = this.segX[i] - pad;
      if (this.segY[i] - pad < minY) minY = this.segY[i] - pad;
      if (this.segX[i] + pad > maxX) maxX = this.segX[i] + pad;
      if (this.segY[i] + pad > maxY) maxY = this.segY[i] + pad;
    }

    // 1) Protruding outer-row suction cups (drawn slightly along ventral edge BEFORE body? No:
    // drawing staggered two-row suction cups right after the tentacle body with clean dark-umber
    // rims gives crisp 3D foreshortening AND scalloped edge silhouette!)
    const bx0 = clamp(Math.floor(minX), 0, this.w - 1);
    const by0 = clamp(Math.floor(minY), 0, this.h - 1);
    const bx1 = clamp(Math.ceil(maxX), 0, this.w);
    const by1 = clamp(Math.ceil(maxY), 0, this.h);
    const TILE = 32;
    const warmBias = spec.warmBias ?? 1.0;

    for (let ty = by0; ty < by1; ty += TILE) {
      const ty1 = Math.min(by1, ty + TILE);
      const tcy = (ty + ty1) * 0.5;
      for (let tx = bx0; tx < bx1; tx += TILE) {
        const tx1 = Math.min(bx1, tx + TILE);
        const tcx = (tx + tx1) * 0.5;
        let act = 0;
        for (let i = 0; i < n - 1; i++) {
          const x0 = this.segX[i];
          const y0 = this.segY[i];
          const x1 = this.segX[i + 1];
          const y1 = this.segY[i + 1];
          const rPad = Math.max(this.segR[i], this.segR[i + 1]) + 32;
          if (
            tcx >= Math.min(x0, x1) - rPad &&
            tcx <= Math.max(x0, x1) + rPad &&
            tcy >= Math.min(y0, y1) - rPad &&
            tcy <= Math.max(y0, y1) + rPad
          ) {
            this.activeIdx[act++] = i;
          }
        }
        if (act === 0) continue;

        for (let py = ty; py < ty1; py++) {
          const y = py + 0.5;
          for (let px = tx; px < tx1; px++) {
            const x = px + 0.5;
            let bestSd = 1e9;
            let bestS = 0;
            let bestU = 0;

            for (let k = 0; k < act; k++) {
              const i = this.activeIdx[k];
              const x0 = this.segX[i];
              const y0 = this.segY[i];
              const dx = this.segX[i + 1] - x0;
              const dy = this.segY[i + 1] - y0;
              const len2 = dx * dx + dy * dy;
              const t =
                len2 > 1e-6
                  ? clamp(((x - x0) * dx + (y - y0) * dy) / len2, 0, 1)
                  : 0;
              const qx = x0 + dx * t;
              const qy = y0 + dy * t;
              const rr = this.segR[i] + (this.segR[i + 1] - this.segR[i]) * t;
              const dist = Math.hypot(x - qx, y - qy);
              const sd = dist - rr;
              if (sd < bestSd) {
                bestSd = sd;
                const cross = dx * (y - y0) - dy * (x - x0);
                const sign = (cross >= 0 ? 1 : -1) * spec.ventralSide;
                // sign > 0 => ventral underside; sign < 0 => dorsal top
                bestS = sign * clamp(dist / Math.max(0.5, rr), 0, 1);
                bestU = this.segU[i] + (this.segU[i + 1] - this.segU[i]) * t;
              }
            }

            const inkPhys = lerp(2.5, 1.55, bestU) * SS;
            if (bestSd > inkPhys + 0.75) continue;

            // Two-tone gouache shading across s in [-1 (dorsal), +1 (ventral)]
            let cr: number;
            let cg: number;
            let cb: number;
            if (bestS < -0.58) {
              // Outer dorsal contour shadow + subtle rim
              const k = clamp((-bestS - 0.58) / 0.42, 0, 1);
              cr = dorsalSpec[0] + (dorsalDeep[0] - dorsalSpec[0]) * k;
              cg = dorsalSpec[1] + (dorsalDeep[1] - dorsalSpec[1]) * k;
              cb = dorsalSpec[2] + (dorsalDeep[2] - dorsalSpec[2]) * k;
            } else if (bestS < 0.15) {
              // Dorsal rounded highlight to rich vermilion midtone
              const k = clamp((bestS + 0.58) / 0.73, 0, 1);
              cr = dorsalSpec[0] + (dorsalMid[0] - dorsalSpec[0]) * k;
              cg = dorsalSpec[1] + (dorsalMid[1] - dorsalSpec[1]) * k;
              cb = dorsalSpec[2] + (dorsalMid[2] - dorsalSpec[2]) * k;
            } else if (bestS < 0.44) {
              // Smooth fleshy blush transition into creamy ventral belly
              const k = smoothstep(0.15, 0.44, bestS);
              cr = dorsalMid[0] + (blushTrans[0] - dorsalMid[0]) * k;
              cg = dorsalMid[1] + (blushTrans[1] - dorsalMid[1]) * k;
              cb = dorsalMid[2] + (blushTrans[2] - dorsalMid[2]) * k;
            } else {
              // Creamy peach-ivory ventral rim
              const k = smoothstep(0.44, 0.78, bestS);
              cr = blushTrans[0] + (ventralCream[0] - blushTrans[0]) * k;
              cg = blushTrans[1] + (ventralCream[1] - blushTrans[1]) * k;
              cb = blushTrans[2] + (ventralCream[2] - blushTrans[2]) * k;
            }

            // Warm golden cauldron & lantern bounce light based on world position
            const wx = x / SS;
            const wy = y / SS;
            const dPot = Math.hypot((wx - 512) / 310, (wy - 505) / 260);
            const potWarm = clamp(1 - dPot, 0, 1) * 0.28 * warmBias;
            if (potWarm > 0.005) {
              cr += (cauldronGold[0] - cr) * potWarm;
              cg += (cauldronGold[1] - cg) * potWarm;
              cb += (cauldronGold[2] - cb) * potWarm;
            }

            const outerCov = 1 - smoothstep(inkPhys - 0.65, inkPhys + 0.65, bestSd);
            const bodyCov = 1 - smoothstep(-0.65, 0.65, bestSd);
            const r = INK[0] + (cr - INK[0]) * bodyCov;
            const g = INK[1] + (cg - INK[1]) * bodyCov;
            const b = INK[2] + (cb - INK[2]) * bodyCov;
            this.blendPx(px, py, r, g, b, outerCov);
          }
        }
      }
    }

    // 2) Two-row staggered perspective-foreshortened oval suction cups along ventral curve
    const uStart = spec.cupStart ?? 0.1;
    const uEnd = spec.cupEnd ?? 0.92;
    const count = spec.cupCount;
    const cupShadow = hex("#9E3826");
    const cupRim = hex("#FDE8CC");
    const cupRimHi = hex("#FFF7EA");
    const cupHollow = hex("#CE7C60");

    for (let pass = 0; pass < 2; pass++) {
      // pass 0: outer scalloped row (peeking slightly past ventral edge); pass 1: inner staggered row
      for (let c = 0; c < count; c++) {
        if ((c & 1) !== pass) continue;
        // Slightly denser spacing near tip as radius shrinks
        const frac = count > 1 ? c / (count - 1) : 0.5;
        const u = lerp(uStart, uEnd, Math.pow(frac, 0.88));

        // Locate point, tangent, normal & radius on sampled curve
        let idx = 0;
        while (idx < n - 2 && this.segU[idx + 1] < u) idx++;
        const denom = Math.max(1e-6, this.segU[idx + 1] - this.segU[idx]);
        const lt = clamp((u - this.segU[idx]) / denom, 0, 1);
        const cx = (this.segX[idx] + (this.segX[idx + 1] - this.segX[idx]) * lt) / SS;
        const cy = (this.segY[idx] + (this.segY[idx + 1] - this.segY[idx]) * lt) / SS;
        const rLog = (this.segR[idx] + (this.segR[idx + 1] - this.segR[idx]) * lt) / SS;

        const dx = this.segX[idx + 1] - this.segX[idx];
        const dy = this.segY[idx + 1] - this.segY[idx];
        const dLen = Math.hypot(dx, dy) || 1;
        const tx = dx / dLen;
        const ty = dy / dLen;
        const rot = Math.atan2(ty, tx);
        // Normal pointing toward ventralSide (matching cross = dx*(y-y0) - dy*(x-x0))
        const vnx = -ty * spec.ventralSide;
        const vny = tx * spec.ventralSide;

        const isOuter = pass === 0;
        const off = rLog * (isOuter ? 0.86 : 0.55);
        const sx = cx + vnx * off;
        const sy = cy + vny * off;
        const cupRx = Math.max(1.6, rLog * (isOuter ? 0.31 : 0.27));
        const cupRy = Math.max(1.15, rLog * (isOuter ? 0.19 : 0.17));
        const cupInk = clamp(rLog * 0.085, 0.85, 1.45);

        // Subtle cup contact shadow on underside
        this.fillEllipse(
          sx - vnx * rLog * 0.09,
          sy - vny * rLog * 0.09,
          cupRx * 1.12,
          cupRy * 1.18,
          rot,
          cupShadow,
          0.34,
          0
        );
        // Fleshy ivory cup ring with dark-umber ink outline
        this.fillEllipse(
          sx,
          sy,
          cupRx,
          cupRy,
          rot,
          cupRim,
          1,
          cupInk,
          INK,
          cupRimHi,
          -0.25,
          -0.25
        );
        // Foreshortened recessed cup center depression
        this.fillEllipse(
          sx + vnx * cupRy * 0.12,
          sy + vny * cupRy * 0.12,
          cupRx * 0.52,
          cupRy * 0.46,
          rot,
          cupHollow,
          0.92,
          0
        );
      }
    }
  }
}

function evalCubicPt(p0: Pt, p1: Pt, p2: Pt, p3: Pt, t: number): Pt {
  const u = 1 - t;
  const tt = t * t;
  const uu = u * u;
  const uuu = uu * u;
  const ttt = tt * t;
  return {
    x: uuu * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + ttt * p3.x,
    y: uuu * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + ttt * p3.y,
  };
}

function sampleCubicSpline(ctrl: readonly Pt[], steps: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    out.push(evalCubicPt(ctrl[0], ctrl[1], ctrl[2], ctrl[3], i / steps));
  }
  return out;
}

// Accepts 4, 7, 10... points (chained cubic Beziers sharing endpoints)
function sampleMultiCubic(pts: readonly Pt[], stepsPerSeg: number): Pt[] {
  const out: Pt[] = [];
  const segs = Math.floor((pts.length - 1) / 3);
  for (let s = 0; s < segs; s++) {
    const b = s * 3;
    const startStep = s === 0 ? 0 : 1;
    for (let i = startStep; i <= stepsPerSeg; i++) {
      out.push(
        evalCubicPt(pts[b], pts[b + 1], pts[b + 2], pts[b + 3], i / stepsPerSeg)
      );
    }
  }
  return out;
}

function drawArcStroke(
  cv: GouacheCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  a0: number,
  a1: number,
  wStart: number,
  wEnd: number,
  col: RGB,
  alpha = 1,
  steps = 24
): void {
  const pts: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const a = lerp(a0, a1, i / steps);
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  cv.strokePolyline(pts, wStart, wEnd, col, alpha);
}

// ============================================================================
// LAYER 1: NOCTURNAL TIMBER RAMEN KITCHEN, BACK SHELVES, NOREN & LANTERNS
// ============================================================================

function drawKitchenBackground(cv: GouacheCanvas): void {
  // Deep nocturnal walnut-indigo timber interior
  cv.fillVerticalGrad(0, 0, 1024, 705, [
    { t: 0.0, c: hex("#141018") },
    { t: 0.35, c: hex("#1E151B") },
    { t: 0.72, c: hex("#2B1B18") },
    { t: 1.0, c: hex("#38221B") },
  ]);

  // Lower dark under-counter space
  cv.fillVerticalGrad(0, 700, 1024, 1024, [
    { t: 0.0, c: hex("#241612") },
    { t: 1.0, c: hex("#130C0A") },
  ]);

  // Clean subtle vertical back-wall shiplap seams (low-entropy gouache lines)
  for (let x = 76; x < 960; x += 64) {
    cv.strokePolyline(
      [
        { x, y: 66 },
        { x, y: 684 },
      ],
      1.4,
      1.4,
      hex("#150E10"),
      0.42
    );
  }

  // Broad warm golden hearth & cauldron radiance on back wall
  cv.fillRadialGlow(512, 480, 470, 395, hex("#F59E0B"), 0.44, 1.9, true);
  cv.fillRadialGlow(512, 520, 295, 250, hex("#FDE047"), 0.30, 1.8, true);

  // Recessed back-shelf alcoves (Left x = 58..236, Right x = 788..966)
  drawBackShelves(cv, 58, 236, true);
  drawBackShelves(cv, 788, 966, false);

  // Heavy walnut architectural posts & crossbeams
  const postCol = hex("#261714");
  const postHi = hex("#452A21");
  const posts = [
    { x: 12, w: 38 },
    { x: 236, w: 24 },
    { x: 764, w: 24 },
    { x: 974, w: 38 },
  ];
  for (const p of posts) {
    cv.fillRect(p.x, 0, p.w, 690, postCol, 1, 2.0, INK);
    cv.fillRect(p.x + p.w * 0.65, 0, p.w * 0.22, 690, postHi, 0.35, 0);
  }
  // Horizontal ceiling rafters & noren lintel beam
  cv.fillRect(0, 0, 1024, 26, hex("#1A1011"), 1, 1.8, INK);
  cv.fillRect(0, 44, 1024, 24, hex("#2D1B16"), 1, 2.2, INK);
  cv.fillRect(0, 46, 1024, 5, hex("#523328"), 0.45, 0);

  // Split indigo Noren curtains across upper lintel (wordless wave-spiral crests!)
  const norenPanels = [
    { x: 192, w: 146 },
    { x: 350, w: 148 },
    { x: 526, w: 148 },
    { x: 686, w: 146 },
  ];
  for (let i = 0; i < norenPanels.length; i++) {
    const np = norenPanels[i];
    drawNorenPanel(cv, np.x, 66, np.w, 126, i === 1 || i === 2);
  }
  // Bamboo noren rod
  cv.fillRoundRect(180, 62, 664, 8, 4, hex("#8C5D34"), 1, 1.8, INK);

  // Two glowing amber Chochin lanterns casting golden radial pools
  drawChochinLantern(cv, 124, 158);
  drawChochinLantern(cv, 900, 158);
}

function drawBackShelves(
  cv: GouacheCanvas,
  x0: number,
  x1: number,
  isLeft: boolean
): void {
  const w = x1 - x0;
  // Recessed dark timber backing
  cv.fillRect(x0, 206, w, 330, hex("#191113"), 0.72, 1.6, INK);

  // Two wooden shelf planks
  const shelfYs = [318, 442];
  for (const sy of shelfYs) {
    cv.fillRect(x0 - 2, sy, w + 4, 13, hex("#4B2E22"), 1, 1.8, INK);
    cv.fillRect(x0, sy + 1, w, 3, hex("#7A4D38"), 0.5, 0);
  }

  if (isLeft) {
    // Upper-left shelf: neat stacks of ceramic bowls + stoneware tare jar
    for (let k = 0; k < 4; k++) {
      const by = 309 - k * 11;
      cv.fillEllipse(x0 + 44, by, 26, 10, 0, hex("#D8CBB8"), 0.88, 1.5, INK);
      cv.fillEllipse(x0 + 44, by - 3, 24, 6, 0, hex("#2A3B59"), 0.85, 1.2, INK);
    }
    for (let k = 0; k < 3; k++) {
      const by = 309 - k * 11;
      cv.fillEllipse(x0 + 98, by, 22, 9, 0, hex("#B83B2B"), 0.85, 1.5, INK);
    }
    // Stoneware broth/tare jar with cloth stopper
    cv.fillEllipse(x0 + 146, 290, 20, 28, 0, hex("#5C3D2E"), 0.9, 1.7, INK, hex("#8A624D"));
    cv.fillRoundRect(x0 + 135, 257, 22, 10, 3, hex("#E2D3BC"), 0.9, 1.4, INK);

    // Lower-left shelf: stacked round woven bamboo seiro steamers
    for (let k = 0; k < 3; k++) {
      const sy = 424 - k * 24;
      cv.fillRoundRect(x0 + 24, sy, 86, 22, 5, hex("#9C6E3E"), 0.9, 1.7, INK);
      cv.fillRect(x0 + 26, sy + 8, 82, 5, hex("#734E29"), 0.75, 1.0, INK);
    }
    // Small ceramic oil/condiment bottle
    cv.fillEllipse(x0 + 142, 420, 16, 22, 0, hex("#36495E"), 0.88, 1.6, INK, hex("#5E7A99"));
    cv.fillRoundRect(x0 + 137, 392, 10, 10, 2, hex("#C99A5B"), 0.9, 1.3, INK);
  } else {
    // Upper-right shelf: woven bamboo colander basket + stacked bowls
    cv.fillEllipse(x0 + 52, 294, 34, 22, 0, hex("#A57543"), 0.88, 1.7, INK, hex("#C8965E"));
    cv.fillRoundRect(x0 + 18, 282, 68, 8, 4, hex("#7D542B"), 0.9, 1.5, INK);
    for (let k = 0; k < 4; k++) {
      const by = 309 - k * 11;
      cv.fillEllipse(x0 + 126, by, 25, 10, 0, hex("#E5D9C5"), 0.88, 1.5, INK);
      cv.fillEllipse(x0 + 126, by - 3, 23, 5, 0, hex("#B83B2B"), 0.85, 1.1, INK);
    }

    // Lower-right shelf: two stoneware dashi jugs & stacked vermilion dishes
    cv.fillEllipse(x0 + 44, 412, 21, 29, 0, hex("#634232"), 0.9, 1.7, INK, hex("#916650"));
    cv.fillRoundRect(x0 + 34, 378, 20, 9, 3, hex("#DFCBB0"), 0.9, 1.4, INK);
    cv.fillEllipse(x0 + 92, 416, 18, 24, 0, hex("#3D4B59"), 0.88, 1.6, INK, hex("#62768A"));
    for (let k = 0; k < 3; k++) {
      const by = 434 - k * 9;
      cv.fillRoundRect(x0 + 122, by, 38, 8, 3, hex("#C23E2B"), 0.88, 1.4, INK);
    }
  }
}

function drawNorenPanel(
  cv: GouacheCanvas,
  x: number,
  y: number,
  w: number,
  h: number,
  centerWarm: boolean
): void {
  // Slight gentle fabric sway polygon
  const pts: Pt[] = [
    { x, y },
    { x: x + w, y },
    { x: x + w - 3, y: y + h },
    { x: x + 3, y: y + h },
  ];
  const topCol = hex("#1B2845");
  const botCol = centerWarm ? hex("#3A4661") : hex("#293B5F");
  cv.fillPolygon(pts, topCol, botCol, 0.97, 2.1, INK);

  // Subtle vertical fabric fold shading
  cv.strokePolyline(
    [
      { x: x + w * 0.28, y: y + 6 },
      { x: x + w * 0.29, y: y + h - 8 },
    ],
    3.0,
    1.5,
    hex("#131D33"),
    0.35
  );
  cv.strokePolyline(
    [
      { x: x + w * 0.72, y: y + 6 },
      { x: x + w * 0.71, y: y + h - 8 },
    ],
    2.5,
    1.5,
    hex("#4A638E"),
    0.22
  );

  // Wordless iconic cream & vermilion wave-spiral crest (ZERO text characters!)
  const cx = x + w * 0.5;
  const cy = y + h * 0.54;
  const cream = hex("#F7ECD5");
  const verm = hex("#D9462F");

  // Outer broken circle ring (2 crescent arcs)
  drawArcStroke(cv, cx, cy, 29, 29, -2.7, -0.35, 3.2, 2.2, cream, 0.92, 22);
  drawArcStroke(cv, cx, cy, 29, 29, 0.35, 2.75, 3.2, 2.2, cream, 0.92, 22);

  // Inner vermilion sun/broth disc & wordless cream naruto spiral
  cv.fillEllipse(cx, cy, 17, 17, 0, verm, 0.92, 1.4, INK);
  const spiralPts: Pt[] = [];
  for (let i = 0; i <= 32; i++) {
    const t = i / 32;
    const ang = t * Math.PI * 3.1;
    const rad = 1.5 + t * 11.5;
    spiralPts.push({
      x: cx + Math.cos(ang) * rad,
      y: cy + Math.sin(ang) * rad,
    });
  }
  cv.strokePolyline(spiralPts, 1.8, 2.8, cream, 0.95);

  // Warm bottom hem glow from lanterns & cauldron
  cv.strokePolyline(
    [
      { x: x + 5, y: y + h - 3 },
      { x: x + w - 5, y: y + h - 3 },
    ],
    2.5,
    2.5,
    hex("#FBBF24"),
    centerWarm ? 0.35 : 0.25
  );
}

function drawChochinLantern(cv: GouacheCanvas, cx: number, cy: number): void {
  // Multi-stop golden radial light pools warming upper kitchen
  cv.fillRadialGlow(cx, cy + 8, 225, 225, hex("#F59E0B"), 0.44, 1.85, true);
  cv.fillRadialGlow(cx, cy, 115, 130, hex("#FEF08A"), 0.38, 1.7, true);

  // Hanging wooden bracket & cord
  cv.strokePolyline(
    [
      { x: cx, y: 66 },
      { x: cx, y: cy - 68 },
    ],
    3.2,
    3.2,
    INK,
    1
  );

  // Glowing paper lantern body
  cv.fillEllipse(
    cx,
    cy,
    50,
    64,
    0,
    hex("#EA580C"),
    1,
    2.6,
    INK,
    hex("#FFFBEB"),
    0.0,
    -0.05
  );
  // Extra incandescent core bloom inside lantern
  cv.fillRadialGlow(cx, cy - 2, 42, 50, hex("#FFF7CC"), 0.55, 1.6, false);

  // Curved horizontal bamboo rib lines across lantern
  const ribOffsets = [-38, -19, 0, 19, 38];
  for (const dy of ribOffsets) {
    const frac = dy / 64;
    const rx = Math.sqrt(Math.max(0, 1 - frac * frac)) * 49;
    const bend = dy * 0.16;
    cv.strokeCubic(
      { x: cx - rx, y: cy + dy },
      { x: cx - rx * 0.4, y: cy + dy + bend },
      { x: cx + rx * 0.4, y: cy + dy + bend },
      { x: cx + rx, y: cy + dy },
      1.6,
      1.6,
      hex("#7C2D12"),
      0.65,
      20
    );
  }

  // Wordless vermilion double-wave spiral emblem in center of lantern (NO text!)
  const crestPts: Pt[] = [];
  for (let i = 0; i <= 34; i++) {
    const t = i / 34;
    const a = t * Math.PI * 3.25 - 0.5;
    const r = 2 + t * 16;
    crestPts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  cv.strokePolyline(crestPts, 2.2, 3.6, hex("#B91C1C"), 0.88);
  drawArcStroke(cv, cx, cy, 22, 22, 0.3, 2.84, 2.4, 2.4, hex("#B91C1C"), 0.8, 16);

  // Dark lacquered top & bottom caps + bottom tassel cord
  cv.fillRoundRect(cx - 24, cy - 70, 48, 11, 4, hex("#261511"), 1, 2.2, INK);
  cv.fillRoundRect(cx - 22, cy + 59, 44, 11, 4, hex("#261511"), 1, 2.2, INK);
  cv.fillRoundRect(cx - 18, cy - 68, 36, 3, 1.5, hex("#854D0E"), 0.55, 0);
  // Warm vermilion/gold hanging bottom tassel
  cv.strokePolyline(
    [
      { x: cx - 4, y: cy + 70 },
      { x: cx - 6, y: cy + 92 },
    ],
    2.4,
    1.6,
    hex("#D97706"),
    0.95
  );
  cv.strokePolyline(
    [
      { x: cx + 4, y: cy + 70 },
      { x: cx + 6, y: cy + 92 },
    ],
    2.4,
    1.6,
    hex("#D97706"),
    0.95
  );
  cv.fillEllipse(cx, cy + 73, 6, 4, 0, hex("#F59E0B"), 1, 1.4, INK);
}

// ============================================================================
// LAYER 2: SOFT FEATHERED BACKLIT S-CURVE STEAM PLUMES
// ============================================================================

function drawSteamRibbon(
  cv: GouacheCanvas,
  pts: readonly Pt[],
  rStart: number,
  rEnd: number,
  alpha: number,
  goldTint = 0.5
): void {
  const sampled = sampleMultiCubic(pts, 26);
  const warmEdge = mixRgb(hex("#FFF4CC"), hex("#F59E0B"), goldTint);
  const core = hex("#FFFDF7");
  cv.drawSoftSteamPlume(sampled, rStart * 1.25, rEnd * 1.35, core, warmEdge, alpha * 1.35);
}

function drawBackgroundSteam(cv: GouacheCanvas): void {
  // Soft rising steam halo behind the chef & upper arms, catching golden lantern/broth light
  cv.fillRadialGlow(512, 336, 260, 220, hex("#FDE68A"), 0.24, 1.8, true);

  drawSteamRibbon(
    cv,
    [
      { x: 432, y: 492 },
      { x: 348, y: 405 },
      { x: 400, y: 262 },
      { x: 336, y: 132 },
    ],
    27,
    50,
    0.31,
    0.52
  );
  drawSteamRibbon(
    cv,
    [
      { x: 592, y: 492 },
      { x: 676, y: 402 },
      { x: 624, y: 258 },
      { x: 694, y: 130 },
    ],
    27,
    50,
    0.31,
    0.52
  );
  drawSteamRibbon(
    cv,
    [
      { x: 480, y: 472 },
      { x: 396, y: 332 },
      { x: 446, y: 172 },
      { x: 414, y: 80 },
    ],
    33,
    56,
    0.23,
    0.40
  );
  drawSteamRibbon(
    cv,
    [
      { x: 544, y: 472 },
      { x: 628, y: 328 },
      { x: 578, y: 168 },
      { x: 612, y: 80 },
    ],
    33,
    56,
    0.23,
    0.40
  );
}

// ============================================================================
// LAYER 3: HERO OCTOPUS MASTER CHEF (100% UNOBSTRUCTED FACE & HACHIMAKI!)
// ============================================================================

function drawOctopusChefBase(cv: GouacheCanvas): void {
  // Smooth-union (smin) SDF rasterization for unified organic head + cheeks + collar silhouette
  const dyShift = -14;
  const x0 = 392 * SS;
  const y0 = 120 * SS;
  const x1 = 632 * SS;
  const y1 = 482 * SS;
  const inkPhys = 2.8 * SS;

  const coralTop = hex("#C83522");
  const coralMid = hex("#E85239");
  const coralBright = hex("#FA7A55");
  const brothBounce = hex("#FFD275");

  for (let py = y0; py < y1; py++) {
    const wy = (py + 0.5) / SS;
    for (let px = x0; px < x1; px++) {
      const wx = (px + 0.5) / SS;

      // 1) Upper charismatic bulbous mantle dome
      const dDome =
        (Math.hypot((wx - 512) / 96, (wy - (224 + dyShift)) / 84) - 1) * 86;
      // 2) Left & right expressive shokunin brow/cheek lobes
      const dCheekL =
        (Math.hypot((wx - 466) / 45, (wy - (316 + dyShift)) / 43) - 1) * 44;
      const dCheekR =
        (Math.hypot((wx - 558) / 45, (wy - (316 + dyShift)) / 43) - 1) * 44;
      // 3) Center face & muscular collar skirt extending behind cauldron
      const dChin =
        (Math.hypot((wx - 512) / 60, (wy - (336 + dyShift)) / 36) - 1) * 42;
      const dCollar =
        (Math.hypot((wx - 512) / 102, (wy - 432) / 64) - 1) * 68;

      let sdLog = smin(dDome, dCheekL, 18);
      sdLog = smin(sdLog, dCheekR, 18);
      sdLog = smin(sdLog, dChin, 16);
      sdLog = smin(sdLog, dCollar, 28);

      const sd = sdLog * SS;
      if (sd > inkPhys + 0.75) continue;

      // 3D spherical gouache shading + golden cauldron under-lighting!
      const nx = (wx - 512) / 96;
      const ny = (wy - (265 + dyShift)) / 120;
      const domeLight = clamp(1 - Math.hypot(nx + 0.18, ny + 0.35) * 0.85, 0, 1);

      let cr = coralTop[0] + (coralMid[0] - coralTop[0]) * smoothstep(-0.8, 0.3, ny);
      let cg = coralTop[1] + (coralMid[1] - coralTop[1]) * smoothstep(-0.8, 0.3, ny);
      let cb = coralTop[2] + (coralMid[2] - coralTop[2]) * smoothstep(-0.8, 0.3, ny);

      // Upper dome warm highlight
      cr += (coralBright[0] - cr) * domeLight * 0.55;
      cg += (coralBright[1] - cg) * domeLight * 0.55;
      cb += (coralBright[2] - cb) * domeLight * 0.55;

      // Strong golden broth bounce light from below onto chin, cheeks, & collar
      const underGlow =
        smoothstep(240, 360, wy) *
        clamp(1 - Math.abs(wx - 512) / 104, 0, 1) *
        0.60;
      cr += (brothBounce[0] - cr) * underGlow;
      cg += (brothBounce[1] - cg) * underGlow;
      cb += (brothBounce[2] - cb) * underGlow;

      // Subtle dark rim depth near far lateral sides
      const rimShade = smoothstep(0.72, 1.02, Math.abs(nx)) * 0.24;
      cr *= 1 - rimShade;
      cg *= 1 - rimShade;
      cb *= 1 - rimShade;

      const outerCov = 1 - smoothstep(inkPhys - 0.65, inkPhys + 0.65, sd);
      const bodyCov = 1 - smoothstep(-0.65, 0.65, sd);
      const r = INK[0] + (cr - INK[0]) * bodyCov;
      const g = INK[1] + (cg - INK[1]) * bodyCov;
      const b = INK[2] + (cb - INK[2]) * bodyCov;
      cv.blendPx(px, py, r, g, b, outerCov);
    }
  }

  // Organic subtle mottled octopus spots on upper mantle dome
  const spots = [
    { x: 462, y: 172, rx: 14, ry: 10, rot: -0.35, c: hex("#B62B1A"), a: 0.36 },
    { x: 486, y: 150, rx: 10, ry: 7, rot: -0.15, c: hex("#B62B1A"), a: 0.30 },
    { x: 548, y: 162, rx: 15, ry: 10, rot: 0.32, c: hex("#B62B1A"), a: 0.34 },
    { x: 575, y: 190, rx: 11, ry: 8, rot: 0.48, c: hex("#B62B1A"), a: 0.32 },
    { x: 440, y: 198, rx: 9, ry: 7, rot: -0.45, c: hex("#FF9E7A"), a: 0.30 },
    { x: 516, y: 168, rx: 18, ry: 11, rot: 0.05, c: hex("#FF9E7A"), a: 0.24 },
  ];
  for (const sp of spots) {
    cv.fillEllipse(sp.x, sp.y, sp.rx, sp.ry, sp.rot, sp.c, sp.a, 0);
  }
}

function drawOctopusCollarSeamlessBlend(cv: GouacheCanvas): void {
  // Softly blends the inner shoulder root caps of Arms 2..6 into the illuminated muscular collar
  // so all tentacles grow organically from the octopus body with zero bolted-on ink circles!
  cv.fillRadialGlow(512, 424, 90, 58, hex("#F37E4E"), 0.92, 1.6, false);
  cv.fillRadialGlow(512, 412, 68, 46, hex("#FFB668"), 0.72, 1.6, false);
}

function drawOctopusChefDetails(cv: GouacheCanvas): void {
  const dy = -14;

  // Fluttering white cloth Hachimaki tails & side knot at right temple (602, 232)
  const tail1 = sampleCubicSpline(
    [
      { x: 600, y: 244 + dy },
      { x: 626, y: 222 + dy },
      { x: 642, y: 224 + dy },
      { x: 664, y: 204 + dy },
    ],
    22
  );
  cv.drawShadedRibbon(
    tail1,
    10.5,
    3.0,
    hex("#DCE3EA"),
    hex("#FFFDF8"),
    hex("#E8C99B"),
    2.2,
    1,
    INK
  );
  const tail2 = sampleCubicSpline(
    [
      { x: 602, y: 250 + dy },
      { x: 628, y: 246 + dy },
      { x: 646, y: 254 + dy },
      { x: 668, y: 240 + dy },
    ],
    22
  );
  cv.drawShadedRibbon(
    tail2,
    9.5,
    2.8,
    hex("#DCE3EA"),
    hex("#FFFDF8"),
    hex("#E8C99B"),
    2.2,
    1,
    INK
  );

  // Crisp white twisted cloth Hachimaki headband across brow
  const bandPts = sampleCubicSpline(
    [
      { x: 420, y: 250 + dy },
      { x: 472, y: 262 + dy },
      { x: 552, y: 262 + dy },
      { x: 604, y: 248 + dy },
    ],
    34
  );
  cv.strokeCubic(
    { x: 423, y: 257 + dy },
    { x: 474, y: 270 + dy },
    { x: 550, y: 270 + dy },
    { x: 601, y: 255 + dy },
    18,
    18,
    hex("#8F2114"),
    0.36,
    26
  );
  cv.drawShadedRibbon(
    bandPts,
    11.5,
    11.0,
    hex("#D9E1E8"),
    hex("#FFFFFF"),
    hex("#ECD0A6"),
    2.6,
    1,
    INK
  );
  const twistXs = [446, 476, 508, 540, 570];
  for (const tx of twistXs) {
    cv.strokeCubic(
      { x: tx - 9, y: 247 + dy },
      { x: tx - 2, y: 253 + dy },
      { x: tx + 4, y: 260 + dy },
      { x: tx + 11, y: 266 + dy },
      2.1,
      1.6,
      hex("#94877B"),
      0.65,
      12
    );
    cv.strokeCubic(
      { x: tx - 10, y: 247 + dy },
      { x: tx - 3, y: 253 + dy },
      { x: tx + 3, y: 260 + dy },
      { x: tx + 10, y: 266 + dy },
      1.6,
      1.3,
      INK,
      0.75,
      12
    );
  }
  cv.fillEllipse(603, 248 + dy, 13, 12, -0.2, hex("#FFFDF7"), 1, 2.5, INK, hex("#FFFFFF"));
  cv.strokeCubic(
    { x: 596, y: 243 + dy },
    { x: 602, y: 248 + dy },
    { x: 606, y: 251 + dy },
    { x: 610, y: 254 + dy },
    2.0,
    1.5,
    INK,
    0.85,
    10
  );

  // Large gleaming expressive eyes locked onto plating & boiling cauldron!
  const drawEye = (ex: number, ey: number, isLeft: boolean): void => {
    const tilt = isLeft ? 0.08 : -0.08;
    cv.fillEllipse(ex, ey, 20.5, 22.5, tilt, hex("#FFF8EE"), 1, 2.6, INK);
    const ix = ex + (isLeft ? 3.2 : -1.8);
    const iy = ey + 3.2;
    cv.fillEllipse(ix, iy, 13.5, 15.2, 0, hex("#3D1E14"), 1, 1.4, INK);
    drawArcStroke(cv, ix, iy + 1, 9.5, 10.5, 0.35, 2.79, 3.6, 3.6, hex("#F59E0B"), 0.88, 16);
    cv.fillEllipse(ix, iy - 0.5, 7.8, 9.0, 0, hex("#160B08"), 1, 0);
    cv.fillEllipse(ix - 4.5, iy - 5.8, 4.8, 5.2, -0.2, hex("#FFFDF2"), 1, 0);
    cv.fillEllipse(ix + 4.2, iy + 4.5, 2.4, 2.2, 0, hex("#FFE082"), 0.95, 0);
    cv.strokeCubic(
      { x: ex - 21, y: ey - 4 },
      { x: ex - 10, y: ey - 24 },
      { x: ex + 10, y: ey - 24 },
      { x: ex + 21, y: ey - 4 },
      3.4,
      2.6,
      INK,
      1,
      20
    );
    cv.strokeCubic(
      { x: ex - 15, y: ey + 19 },
      { x: ex - 5, y: ey + 24 },
      { x: ex + 6, y: ey + 24 },
      { x: ex + 15, y: ey + 18 },
      2.0,
      1.5,
      INK,
      0.8,
      14
    );
  };

  drawEye(473, 312 + dy, true);
  drawEye(551, 312 + dy, false);

  // Deeply furrowed focused Shokunin brows!
  const browL = sampleCubicSpline(
    [
      { x: 442, y: 286 + dy },
      { x: 460, y: 277 + dy },
      { x: 482, y: 287 + dy },
      { x: 499, y: 298 + dy },
    ],
    20
  );
  const browR = sampleCubicSpline(
    [
      { x: 582, y: 286 + dy },
      { x: 564, y: 277 + dy },
      { x: 542, y: 287 + dy },
      { x: 525, y: 298 + dy },
    ],
    20
  );
  cv.drawShadedRibbon(browL, 6.2, 4.8, hex("#C83522"), hex("#F46E4E"), hex("#FFB76B"), 2.4, 1, INK);
  cv.drawShadedRibbon(browR, 6.2, 4.8, hex("#FFB76B"), hex("#F46E4E"), hex("#C83522"), 2.4, 1, INK);
  cv.strokeCubic(
    { x: 506, y: 283 + dy },
    { x: 507, y: 290 + dy },
    { x: 508, y: 295 + dy },
    { x: 508, y: 300 + dy },
    2.0,
    1.4,
    INK,
    0.85,
    10
  );
  cv.strokeCubic(
    { x: 518, y: 283 + dy },
    { x: 517, y: 290 + dy },
    { x: 516, y: 295 + dy },
    { x: 516, y: 300 + dy },
    2.0,
    1.4,
    INK,
    0.85,
    10
  );

  // Warm rosy-gold cheek highlights & proud focused shokunin smile curve (100% unobstructed!)
  cv.fillEllipse(448, 332 + dy, 13, 8, 0.15, hex("#FFAB73"), 0.52, 0);
  cv.fillEllipse(576, 332 + dy, 13, 8, -0.15, hex("#FFAB73"), 0.52, 0);
  cv.strokeCubic(
    { x: 495, y: 342 + dy },
    { x: 506, y: 349 + dy },
    { x: 518, y: 349 + dy },
    { x: 529, y: 341 + dy },
    2.7,
    2.3,
    INK,
    0.94,
    14
  );
}

// ============================================================================
// REUSABLE APPETIZING CERAMIC RAMEN BOWL & TOPPINGS HELPER
// ============================================================================

function drawChashuSlice(
  cv: GouacheCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number
): void {
  // Seared dark-soy caramelized bark rim + tender blush-ivory rolled pork belly
  cv.fillEllipse(cx, cy, rx, ry, rot, hex("#6E2E18"), 1, 1.8, INK);
  cv.fillEllipse(cx, cy, rx * 0.85, ry * 0.84, rot, hex("#F4D2B5"), 1, 0, INK, hex("#FFEAD6"));
  // Seared meat spiral inside chashu
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const sp: Pt[] = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const a = t * Math.PI * 2.5;
    const lx = Math.cos(a) * rx * 0.62 * t;
    const ly = Math.sin(a) * ry * 0.6 * t;
    sp.push({ x: cx + lx * c - ly * s, y: cy + lx * s + ly * c });
  }
  cv.strokePolyline(sp, 1.4, 2.2, hex("#A65233"), 0.85);
}

function drawAjitamaEgg(
  cv: GouacheCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number
): void {
  // Soy-marinated tan outer edge -> tender cream albumen -> jammy molten-orange yolk!
  cv.fillEllipse(cx, cy, rx, ry, rot, hex("#C68953"), 1, 1.9, INK);
  cv.fillEllipse(cx, cy, rx * 0.86, ry * 0.86, rot, hex("#FFFDF7"), 1, 0);
  const yx = cx + Math.cos(rot) * rx * 0.08;
  const yy = cy + Math.sin(rot) * ry * 0.08;
  cv.fillEllipse(
    yx,
    yy,
    rx * 0.52,
    ry * 0.54,
    rot,
    hex("#EA580C"),
    1,
    1.0,
    hex("#9A3412"),
    hex("#FDE047"),
    -0.2,
    -0.25
  );
  // Glossy molten yolk specular dot
  cv.fillEllipse(yx - rx * 0.14, yy - ry * 0.16, rx * 0.14, ry * 0.12, rot, hex("#FFFBEB"), 0.92, 0);
}

function drawNarutomaki(
  cv: GouacheCanvas,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  rot: number
): void {
  // Scalloped white fishcake disk
  const scallops = 12;
  const pts: Pt[] = [];
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  for (let i = 0; i < scallops * 2; i++) {
    const a = (i / (scallops * 2)) * Math.PI * 2;
    const mod = i % 2 === 0 ? 1.04 : 0.88;
    const lx = Math.cos(a) * rx * mod;
    const ly = Math.sin(a) * ry * mod;
    pts.push({ x: cx + lx * c - ly * s, y: cy + lx * s + ly * c });
  }
  cv.fillPolygon(pts, hex("#FFFFFF"), hex("#F3EAD8"), 1, 1.5, INK);
  // Iconic pink spiral inside narutomaki
  const sp: Pt[] = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 22;
    const a = t * Math.PI * 2.7;
    const lx = Math.cos(a) * rx * 0.58 * t;
    const ly = Math.sin(a) * ry * 0.58 * t;
    sp.push({ x: cx + lx * c - ly * s, y: cy + lx * s + ly * c });
  }
  cv.strokePolyline(sp, 1.3, 2.0, hex("#F43F5E"), 0.95);
}

function drawScallionRing(cv: GouacheCanvas, cx: number, cy: number, r: number): void {
  cv.fillEllipse(cx, cy, r, r * 0.72, 0.2, hex("#15803D"), 1, 1.0, INK);
  cv.fillEllipse(cx, cy, r * 0.52, r * 0.36, 0.2, hex("#BBF7D0"), 0.95, 0);
}

function drawNoriSheet(
  cv: GouacheCanvas,
  cx: number,
  cy: number,
  w: number,
  h: number,
  tilt: number
): void {
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const corners = [
    { lx: -w * 0.5, ly: -h },
    { lx: w * 0.5, ly: -h },
    { lx: w * 0.44, ly: 0 },
    { lx: -w * 0.44, ly: 0 },
  ].map((p) => ({
    x: cx + p.lx * c - p.ly * s,
    y: cy + p.lx * s + p.ly * c,
  }));
  cv.fillPolygon(corners, hex("#18261C"), hex("#0F1711"), 1, 1.8, INK);
  // Subtle nori sheen grid line
  cv.strokePolyline(
    [
      {
        x: cx + (-w * 0.34) * c - (-h * 0.75) * s,
        y: cy + (-w * 0.34) * s + (-h * 0.75) * c,
      },
      {
        x: cx + (w * 0.34) * c - (-h * 0.75) * s,
        y: cy + (w * 0.34) * s + (-h * 0.75) * c,
      },
    ],
    1.1,
    1.1,
    hex("#36533E"),
    0.45
  );
}

function drawRamenBowl(cv: GouacheCanvas, opt: BowlOptions): void {
  const s = opt.scale;
  const cx = opt.cx;
  const cy = opt.cy;
  const rimRx = 64 * s;
  const rimRy = 22 * s;
  const bodyH = 42 * s;

  // Contact shadow under bowl foot
  cv.fillEllipse(cx, cy + bodyH + 5 * s, rimRx * 0.65, 9 * s, 0, hex("#140B08"), 0.45, 0);

  // Upright Nori sheets tucked along back-rim (drawn behind front toppings/broth lip)
  if (opt.noriCount > 0) {
    for (let i = 0; i < opt.noriCount; i++) {
      const nx = cx - rimRx * 0.52 + i * 20 * s;
      const ny = cy - rimRy * 0.25;
      drawNoriSheet(cv, nx, ny, 24 * s, 30 * s, -0.26 + i * 0.14);
    }
  }

  // Ceramic foot ring (kodai)
  const extDark =
    opt.exterior === "vermilion"
      ? hex("#8F2418")
      : opt.exterior === "indigo"
      ? hex("#172642")
      : hex("#C9B89E");
  const extMid =
    opt.exterior === "vermilion"
      ? hex("#D13D2A")
      : opt.exterior === "indigo"
      ? hex("#28426E")
      : hex("#F2E6D0");
  const extHi =
    opt.exterior === "vermilion"
      ? hex("#F5765B")
      : opt.exterior === "indigo"
      ? hex("#4F73AB")
      : hex("#FFFDF7");

  cv.fillRoundRect(
    cx - rimRx * 0.42,
    cy + bodyH - 4 * s,
    rimRx * 0.84,
    11 * s,
    4 * s,
    extDark,
    1,
    2.2,
    INK
  );

  // Sculptural curved ceramic donburi body polygon
  const bowlPts: Pt[] = [];
  const steps = 28;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI; // 0..PI bottom curve
    const x = cx + Math.cos(a) * rimRx;
    const belly = Math.pow(Math.sin(a), 0.72);
    const y = cy + belly * bodyH;
    bowlPts.push({ x, y });
  }
  cv.fillPolygon(bowlPts, extMid, extDark, 1, 2.5, INK);

  // Glossy ceramic highlight on left-front belly
  cv.fillEllipse(
    cx - rimRx * 0.42,
    cy + bodyH * 0.46,
    rimRx * 0.24,
    bodyH * 0.18,
    0.25,
    extHi,
    0.45,
    0
  );

  // Wordless decorative wave-ring & spiral band along exterior of bowl!
  const bandCol =
    opt.exterior === "cream" ? hex("#C93824") : hex("#F7ECD5");
  drawArcStroke(
    cv,
    cx,
    cy + 3 * s,
    rimRx * 0.88,
    bodyH * 0.56,
    0.22,
    Math.PI - 0.22,
    2.0 * s,
    2.0 * s,
    bandCol,
    0.85,
    22
  );
  // 3 tiny wordless wave spirals along front exterior
  for (const off of [-0.36, 0, 0.36]) {
    const sx = cx + off * rimRx;
    const sy = cy + bodyH * 0.48 - Math.abs(off) * 5 * s;
    cv.fillEllipse(sx, sy, 4.5 * s, 3.6 * s, 0, bandCol, 0.85, 0);
    cv.fillEllipse(sx, sy, 2.1 * s, 1.6 * s, 0, extMid, 0.9, 0);
  }

  // Cream ceramic inner rim mouth
  cv.fillEllipse(cx, cy, rimRx, rimRy, 0, hex("#FAF0DC"), 1, 2.4, INK);
  cv.fillEllipse(cx, cy + 1.5 * s, rimRx * 0.92, rimRy * 0.86, 0, hex("#E2D1B5"), 1, 0);

  // Glowing golden-amber ramen broth inside bowl
  const bRx = rimRx * 0.88 * opt.brothLevel;
  const bRy = rimRy * 0.78 * opt.brothLevel;
  const bCy = cy + (1 - opt.brothLevel) * 5 * s + 2 * s;
  cv.fillEllipse(
    cx,
    bCy,
    bRx,
    bRy,
    0,
    hex("#D97706"),
    1,
    1.1,
    hex("#92400E"),
    hex("#FEF08A"),
    -0.1,
    -0.15
  );

  // Swirling wavy golden alkaline noodle strands visible in broth
  for (let n = -2; n <= 2; n++) {
    const ny = bCy + n * 2.6 * s;
    const nw = Math.sqrt(Math.max(0.1, 1 - (n * n) / 9)) * bRx * 0.78;
    const nPts: Pt[] = [];
    for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      nPts.push({
        x: cx - nw + u * nw * 2,
        y: ny + Math.sin(u * Math.PI * 3.5 + n) * 2.2 * s,
      });
    }
    cv.strokePolyline(nPts, 2.4 * s, 2.2 * s, hex("#FDE047"), 0.88);
  }

  // Rich, prominent toppings (+12% visual scale for maximum appetite clarity!)
  for (let c = 0; c < opt.chashuCount; c++) {
    const tx = cx - bRx * 0.37 + c * 18.5 * s;
    const ty = bCy - bRy * 0.15 + c * 2.5 * s;
    drawChashuSlice(cv, tx, ty, 19 * s, 11.8 * s, -0.15 + c * 0.12);
  }

  for (let e = 0; e < opt.eggHalves; e++) {
    const ex = cx + bRx * (0.29 - e * 0.34);
    const ey = bCy + bRy * (0.12 + e * 0.08);
    drawAjitamaEgg(cv, ex, ey, 16.2 * s, 11.2 * s, 0.18 - e * 0.3);
  }

  for (let nr = 0; nr < opt.narutoCount; nr++) {
    const nx = cx + bRx * (0.04 + nr * 0.32);
    const ny = bCy - bRy * 0.24 + nr * 4 * s;
    drawNarutomaki(cv, nx, ny, 12.0 * s, 8.2 * s, 0.1);
  }

  if (opt.scallions) {
    const scCoords = [
      [-0.18, 0.30],
      [-0.05, 0.15],
      [0.08, 0.33],
      [-0.30, 0.18],
      [0.42, -0.06],
      [-0.02, -0.02],
    ];
    for (const [ox, oy] of scCoords) {
      drawScallionRing(cv, cx + ox * bRx, bCy + oy * bRy, 4.7 * s);
    }
  }

  // Redraw crisp front lower rim lip arc so toppings sit cleanly inside the bowl!
  drawArcStroke(cv, cx, cy, rimRx, rimRy, 0.08, Math.PI - 0.08, 2.6, 2.6, INK, 0.95, 26);
}

// ============================================================================
// LAYER 4: UPPER & MID ARMS (ARMS 2, 3, 4, 5, 6) + CULINARY PROPS
// ============================================================================

function drawArm2AndTebo(cv: GouacheCanvas): void {
  // Arm 2 (~9:45 Upper-Left Cauldron): Drawn FIRST above the tebo basket so it NEVER severs its own falling noodles!
  cv.drawTentacle({
    pts: [
      { x: 434, y: 410 },
      { x: 352, y: 380 },
      { x: 258, y: 336 },
      { x: 214, y: 292 },
      { x: 202, y: 268 },
      { x: 224, y: 254 },
      { x: 238, y: 284 },
    ],
    rBase: 19.0,
    rTip: 4.0,
    ventralSide: -1,
    cupCount: 15,
    cupStart: 0.14,
    cupEnd: 0.9,
  });

  // Woven bamboo Tebo mesh noodle basket raised to (304, 328) tilting down-right toward cauldron
  const tcx = 304;
  const tcy = 328;
  const tilt = 0.50;
  const c = Math.cos(tilt);
  const s = Math.sin(tilt);
  const toWorld = (lx: number, ly: number): Pt => ({
    x: tcx + lx * c - ly * s,
    y: tcy + lx * s + ly * c,
  });

  // Wooden tebo handle extending up-left through Arm 2's coil
  const h0 = toWorld(-28, -22);
  const h1 = { x: 194, y: 264 };
  cv.drawShadedRibbon(
    [h0, h1],
    5.8,
    6.4,
    hex("#6B3F1D"),
    hex("#C98E52"),
    hex("#8A5429"),
    2.2,
    1,
    INK
  );
  // Arm 2's curled tip wrapping OVER the wooden tebo handle shaft for 3D grip!
  const grip2 = sampleCubicSpline(
    [
      { x: 206, y: 274 },
      { x: 216, y: 256 },
      { x: 232, y: 264 },
      { x: 236, y: 284 },
    ],
    14
  );
  cv.drawShadedRibbon(
    grip2,
    7.2,
    3.9,
    hex("#FADBB8"),
    hex("#F06546"),
    hex("#C83522"),
    2.0,
    1,
    INK
  );
  cv.fillEllipse(198, 266, 7.0, 6.5, -0.4, hex("#B87D44"), 1, 2.0, INK, hex("#E2B079"));

  // Basket tapered cylinder body
  const bPoly = [
    toWorld(-30, -26),
    toWorld(30, -26),
    toWorld(24, 34),
    toWorld(-24, 34),
  ];
  cv.fillPolygon(bPoly, hex("#C89555"), hex("#7C5125"), 0.98, 2.3, INK);

  for (let u = -18; u <= 18; u += 9) {
    cv.strokePolyline(
      [toWorld(u, -24), toWorld(u * 0.8, 32)],
      1.3,
      1.2,
      hex("#4E3013"),
      0.68
    );
  }
  for (let v = -15; v <= 25; v += 10) {
    const hw = lerp(28, 23, (v + 26) / 60);
    cv.strokePolyline(
      [toWorld(-hw, v), toWorld(hw, v)],
      1.3,
      1.3,
      hex("#4E3013"),
      0.68
    );
  }

  // Thick rattan rim hoop & golden noodles emerging from mouth
  const mouthCenter = toWorld(0, -26);
  cv.fillEllipse(mouthCenter.x, mouthCenter.y, 31, 11, tilt, hex("#593718"), 1, 2.2, INK);
  cv.fillEllipse(mouthCenter.x, mouthCenter.y, 26, 8, tilt, hex("#FDE047"), 0.96, 1.0, hex("#B45309"));

  // 2 subtle dynamic shake-motion arcs beside the lifted tebo basket
  drawArcStroke(cv, tcx + 8, tcy - 8, 44, 34, -1.15, -0.25, 2.4, 1.0, hex("#FEF08A"), 0.72, 12);
  drawArcStroke(cv, tcx + 12, tcy - 12, 52, 40, -1.05, -0.35, 1.8, 0.8, hex("#FFFBEB"), 0.55, 12);
}

function drawUnbrokenTeboNoodleCascade(cv: GouacheCanvas): void {
  // Drawn cleanly from the tebo basket mouth (317, 305) -> cascade straight down-right into cauldron broth (432, 498)!
  // Zero arm intersections — 100% continuous golden alkaline noodle cascade + splash!
  const startX = 320;
  const startY = 314;
  const endX = 434;
  const endY = 499;

  cv.fillRadialGlow(378, 412, 82, 105, hex("#FDE047"), 0.24, 1.8, true);
  for (let s = 0; s < 8; s++) {
    const frac = s / 7 - 0.5;
    const pts: Pt[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28;
      const bx =
        lerp(startX + frac * 34, endX + frac * 28, t) +
        Math.sin(t * Math.PI) * 12;
      const by = lerp(startY + frac * 16, endY, t * t * 0.38 + t * 0.62);
      const wave = Math.sin(t * Math.PI * 6.5 + s * 1.35) * (4.4 - t * 1.1);
      pts.push({ x: bx + wave, y: by });
    }
    if (s === 0 || s === 7 || s === 3) {
      cv.strokePolyline(pts, 5.2, 4.4, INK, 0.86);
    }
    cv.drawShadedRibbon(
      pts,
      2.3,
      1.95,
      hex("#D97706"),
      hex("#FFF6B3"),
      hex("#F59E0B"),
      0,
      0.98
    );
  }

  // Simmering broth splash ripples & crown where golden noodles enter cauldron at (434, 499)!
  drawArcStroke(cv, 434, 500, 26, 7.5, -0.1, Math.PI + 0.1, 2.4, 2.2, hex("#FFFBEB"), 0.88, 16);
  drawArcStroke(cv, 434, 501, 37, 10.5, 0.15, Math.PI - 0.15, 1.7, 1.5, hex("#FDE047"), 0.72, 16);

  // Sparkling backlit golden broth droplets around cascading noodles!
  const drops = [
    { x: 344, y: 368, r: 3.3 },
    { x: 334, y: 406, r: 2.9 },
    { x: 358, y: 444, r: 3.2 },
    { x: 398, y: 382, r: 3.4 },
    { x: 416, y: 422, r: 3.0 },
    { x: 436, y: 458, r: 2.7 },
    { x: 384, y: 348, r: 2.6 },
    { x: 376, y: 472, r: 3.1 },
    { x: 454, y: 478, r: 2.6 },
    { x: 412, y: 484, r: 2.8 },
  ];
  for (const d of drops) {
    cv.fillRadialGlow(d.x, d.y, d.r * 3.2, d.r * 3.2, hex("#FDE047"), 0.44, 1.6, true);
    cv.fillEllipse(d.x, d.y, d.r, d.r * 1.25, -0.25, hex("#FFFBEB"), 1, 1.1, INK);
  }
}

function drawArm3And4BrothPour(cv: GouacheCanvas): void {
  // Arm 3 (~11:15 Upper-Left-Center): Tilts long wooden hishaku ladle pouring parabolic golden broth
  // Arm 4 (~12:45 Upper-Right-Center): Cradles wave-emblem ceramic Bowl #2 in clean open negative space (638, 376)!

  // 1) Arm 4 sweeping from upper-right collar (564, 394) underneath & up around Bowl #2's right side (100% visible!)
  cv.drawTentacle({
    pts: [
      { x: 564, y: 394 },
      { x: 614, y: 416 },
      { x: 676, y: 414 },
      { x: 696, y: 374 },
      { x: 702, y: 350 },
      { x: 682, y: 332 },
      { x: 668, y: 352 },
    ],
    rBase: 18.5,
    rTip: 4.1,
    ventralSide: -1,
    cupCount: 15,
    cupStart: 0.14,
    cupEnd: 0.92,
  });

  // 2) Mid-air wave-emblem ceramic Bowl #2 at (638, 376) — 100% UNOBSTRUCTED above Arm 5 & Arm 6!
  drawSteamRibbon(
    cv,
    [
      { x: 636, y: 364 },
      { x: 654, y: 326 },
      { x: 638, y: 288 },
      { x: 662, y: 250 },
    ],
    11,
    22,
    0.26,
    0.58
  );
  drawRamenBowl(cv, {
    cx: 638,
    cy: 376,
    scale: 0.80,
    exterior: "indigo",
    brothLevel: 0.90,
    chashuCount: 1,
    eggHalves: 0,
    narutoCount: 1,
    noriCount: 0,
    scallions: true,
  });

  // Foreground cradling support curve of Arm 4 hugging underneath Bowl #2's lower-right base
  const cradlePts = sampleCubicSpline(
    [
      { x: 688, y: 386 },
      { x: 674, y: 412 },
      { x: 644, y: 418 },
      { x: 616, y: 413 },
    ],
    18
  );
  cv.drawShadedRibbon(
    cradlePts,
    8.2,
    4.4,
    hex("#FADBB8"),
    hex("#F06546"),
    hex("#C83522"),
    2.1,
    1,
    INK
  );

  // 3) Arm 3 (~11:15 Upper-Left-Center) rising cleanly left of chef's cheek & hachimaki!
  cv.drawTentacle({
    pts: [
      { x: 460, y: 400 },
      { x: 404, y: 368 },
      { x: 364, y: 312 },
      { x: 380, y: 274 },
      { x: 388, y: 256 },
      { x: 406, y: 264 },
      { x: 398, y: 286 },
    ],
    rBase: 18.5,
    rTip: 3.9,
    ventralSide: 1,
    cupCount: 14,
    cupStart: 0.14,
    cupEnd: 0.9,
  });

  // 4) Long wooden ladle (hishaku) held by Arm 3, angling cleanly below chef's chin (y=346) to cup at (484, 365)
  cv.drawShadedRibbon(
    [
      { x: 368, y: 260 },
      { x: 478, y: 361 },
    ],
    4.6,
    4.2,
    hex("#6E3F1D"),
    hex("#D69B5C"),
    hex("#8F562B"),
    2.1,
    1,
    INK
  );
  const grip3 = sampleCubicSpline(
    [
      { x: 380, y: 270 },
      { x: 394, y: 260 },
      { x: 406, y: 272 },
      { x: 394, y: 288 },
    ],
    14
  );
  cv.drawShadedRibbon(
    grip3,
    7.2,
    3.8,
    hex("#C83522"),
    hex("#F26648"),
    hex("#FADBB8"),
    2.0,
    1,
    INK
  );

  // Tilted wooden ladle cup at (486, 365) brimming with incandescent golden broth
  const ladlePoly: Pt[] = [
    { x: 466, y: 356 },
    { x: 505, y: 361 },
    { x: 498, y: 381 },
    { x: 465, y: 376 },
  ];
  cv.fillPolygon(ladlePoly, hex("#B87B42"), hex("#6E411F"), 1, 2.2, INK);
  cv.fillEllipse(485, 359, 19.5, 6.5, 0.14, hex("#593216"), 1, 2.0, INK);
  cv.fillEllipse(486, 360, 17.0, 5.0, 0.14, hex("#FEF08A"), 1, 0, INK, hex("#FFFFFF"));

  // 5) Continuous glowing parabolic golden-amber broth stream pouring cleanly into unobstructed Bowl #2!
  cv.fillRadialGlow(568, 362, 85, 42, hex("#FBBF24"), 0.40, 1.7, true);
  const pourPts = sampleCubicSpline(
    [
      { x: 502, y: 362 },
      { x: 550, y: 346 },
      { x: 598, y: 350 },
      { x: 632, y: 374 },
    ],
    30
  );
  cv.strokePolyline(pourPts, 10.5, 13.0, hex("#92400E"), 0.88);
  cv.drawShadedRibbon(
    pourPts,
    4.3,
    5.6,
    hex("#F59E0B"),
    hex("#FFFBEB"),
    hex("#FBBF24"),
    1.3,
    1,
    hex("#78350F")
  );
  // Splash crown & glowing broth pearls inside Bowl #2
  drawArcStroke(cv, 632, 375, 17, 5.8, 0.08, Math.PI - 0.08, 2.4, 2.4, hex("#FFFBEB"), 0.95, 14);
  cv.fillEllipse(620, 365, 2.8, 3.0, -0.3, hex("#FEF08A"), 1, 0.9, INK);
  cv.fillEllipse(644, 364, 3.0, 3.2, 0.3, hex("#FEF08A"), 1, 0.9, INK);
}

function drawArm5And6RightPlating(cv: GouacheCanvas): void {
  // Raised right honey-cedar plating pass (tsukedai) holding Staged Ramen Bowl #3 at (766, 584)
  cv.fillRoundRect(692, 602, 166, 84, 5, hex("#5C361A"), 1, 2.2, INK);
  cv.fillPolygon(
    [
      { x: 702, y: 584 },
      { x: 852, y: 584 },
      { x: 858, y: 606 },
      { x: 692, y: 606 },
    ],
    hex("#C88A4B"),
    hex("#9E642E"),
    1,
    2.2,
    INK
  );

  // Staged Ramen Bowl #3 on the right pass (cx = 766, cy = 584)
  drawRamenBowl(cv, {
    cx: 766,
    cy: 584,
    scale: 0.90,
    exterior: "cream",
    brothLevel: 0.94,
    chashuCount: 1,
    eggHalves: 0,
    narutoCount: 1,
    noriCount: 1,
    scallions: true,
  });

  // Arm 6 (~3:30 Mid-Right Plating): Re-routed cleanly below Arm 5, fanning seared spiral chashu & crisp dark nori into Bowl #3!
  cv.drawTentacle({
    pts: [
      { x: 596, y: 470 },
      { x: 704, y: 492 },
      { x: 856, y: 498 },
      { x: 850, y: 552 },
      { x: 846, y: 572 },
      { x: 824, y: 580 },
      { x: 806, y: 566 },
    ],
    rBase: 18.5,
    rTip: 4.0,
    ventralSide: 1,
    cupCount: 15,
    cupStart: 0.14,
    cupEnd: 0.9,
  });

  drawNoriSheet(cv, 798, 570, 23, 28, 0.24);
  drawChashuSlice(cv, 782, 576, 16.5, 10.4, 0.16);
  drawChashuSlice(cv, 798, 572, 16.5, 10.4, 0.3);
  const tip6 = sampleCubicSpline(
    [
      { x: 842, y: 564 },
      { x: 826, y: 578 },
      { x: 812, y: 576 },
      { x: 804, y: 566 },
    ],
    14
  );
  cv.drawShadedRibbon(
    tip6,
    6.4,
    3.6,
    hex("#C83522"),
    hex("#F26648"),
    hex("#FADBB8"),
    2.0,
    1,
    INK
  );

  // Arm 5 (~2:15 Upper-Right Garnish): Re-routed cleanly BELOW Bowl #2 (dipping through y=452 before rising to (828, 404))
  // so zero pixels overlap Bowl #2 or Arm 4!
  cv.drawTentacle({
    pts: [
      { x: 592, y: 444 },
      { x: 686, y: 454 },
      { x: 786, y: 378 },
      { x: 828, y: 402 },
      { x: 838, y: 418 },
      { x: 820, y: 438 },
      { x: 800, y: 422 },
    ],
    rBase: 18.2,
    rTip: 3.9,
    ventralSide: 1,
    cupCount: 15,
    cupStart: 0.14,
    cupEnd: 0.9,
  });

  // Back saibashi chopstick
  cv.drawShadedRibbon(
    [
      { x: 844, y: 386 },
      { x: 744, y: 522 },
    ],
    2.7,
    1.5,
    hex("#5C3316"),
    hex("#C68B50"),
    hex("#7C4722"),
    1.6,
    1,
    INK
  );

  // Halved jammy molten-orange-yolk Ajitama egg gripped delicately between the saibashi tips!
  cv.fillRadialGlow(750, 528, 34, 30, hex("#FB923C"), 0.3, 1.7, true);
  drawAjitamaEgg(cv, 750, 528, 16.5, 12.2, -0.22);

  // Front saibashi chopstick + Arm 5's curled tip gripping the upper chopsticks
  cv.drawShadedRibbon(
    [
      { x: 854, y: 396 },
      { x: 758, y: 530 },
    ],
    2.7,
    1.5,
    hex("#5C3316"),
    hex("#DF9F5E"),
    hex("#7C4722"),
    1.6,
    1,
    INK
  );
  const grip5 = sampleCubicSpline(
    [
      { x: 834, y: 410 },
      { x: 824, y: 434 },
      { x: 808, y: 434 },
      { x: 800, y: 420 },
    ],
    14
  );
  cv.drawShadedRibbon(
    grip5,
    6.8,
    3.6,
    hex("#C83522"),
    hex("#F26648"),
    hex("#FADBB8"),
    2.0,
    1,
    INK
  );

  // Scalloped pink-swirl Narutomaki disk & falling emerald scallion rings descending into Bowl #3!
  drawNarutomaki(cv, 728, 556, 12.2, 8.6, -0.28);
  drawScallionRing(cv, 770, 498, 4.8);
  drawScallionRing(cv, 734, 514, 4.4);
  drawScallionRing(cv, 776, 546, 4.6);
  drawScallionRing(cv, 754, 558, 4.3);
}

// ============================================================================
// LAYER 5: LOWER ARM BODIES (DRAWN AFTER COUNTER & BEFORE CAULDRON SO ROOTS
// TUCK SEAMLESSLY BEHIND COPPER RIM WITH BOTH BRASS HANDLES 100% VISIBLE!)
// ============================================================================

function drawCounterClothAndBellBase(cv: GouacheCanvas): void {
  // Drawn on the hinoki counter (y=725..776, zero vertical overlap with cauldron y=498..660!)
  // BEFORE Arm 7 & Arm 8 so Arm 7 and Arm 8 render as 100% seamless single tentacles right onto them!

  // 1) Soft draped multi-Bezier folded white linen bar cloth & wood-polish gleam under Arm 7
  cv.fillRadialGlow(678, 748, 66, 24, hex("#FFFBEB"), 0.32, 1.6, true);
  drawArcStroke(cv, 678, 750, 50, 14, -0.3, 2.6, 2.2, 1.0, hex("#FFFBEB"), 0.65, 18);
  drawArcStroke(cv, 674, 746, 38, 10, 2.8, 5.8, 1.8, 1.0, hex("#FEF08A"), 0.58, 16);

  const clothUnder = sampleMultiCubic(
    [
      { x: 642, y: 747 },
      { x: 664, y: 738 },
      { x: 694, y: 736 },
      { x: 714, y: 744 },
      { x: 722, y: 750 },
      { x: 718, y: 760 },
      { x: 702, y: 764 },
      { x: 680, y: 768 },
      { x: 656, y: 766 },
      { x: 644, y: 758 },
      { x: 639, y: 754 },
      { x: 640, y: 749 },
      { x: 642, y: 747 },
    ],
    12
  );
  cv.fillPolygon(clothUnder, hex("#E2DAC6"), hex("#C7BCA5"), 1, 2.1, INK);

  const clothTop = sampleMultiCubic(
    [
      { x: 645, y: 743 },
      { x: 666, y: 734 },
      { x: 692, y: 733 },
      { x: 711, y: 740 },
      { x: 716, y: 745 },
      { x: 712, y: 754 },
      { x: 696, y: 758 },
      { x: 676, y: 762 },
      { x: 654, y: 760 },
      { x: 646, y: 752 },
      { x: 643, y: 748 },
      { x: 643, y: 745 },
      { x: 645, y: 743 },
    ],
    12
  );
  cv.fillPolygon(clothTop, hex("#FFFFFF"), hex("#EFE8D5"), 1, 2.0, INK);
  cv.strokeCubic(
    { x: 654, y: 748 },
    { x: 670, y: 752 },
    { x: 688, y: 750 },
    { x: 704, y: 745 },
    1.6,
    1.2,
    hex("#A39884"),
    0.72,
    12
  );
  cv.strokeCubic(
    { x: 662, y: 755 },
    { x: 676, y: 757 },
    { x: 692, y: 755 },
    { x: 706, y: 751 },
    1.4,
    1.0,
    hex("#B5AA95"),
    0.65,
    12
  );

  // 2) Gleaming Brass Counter Service Bell dome & plunger button at front-center (512, 764)
  const bx = 512;
  const by = 764;
  cv.fillRadialGlow(bx, by - 20, 82, 60, hex("#FDE047"), 0.36, 1.7, true);
  cv.fillEllipse(bx, by + 6, 46, 12.5, 0, hex("#261206"), 0.54, 0);

  cv.fillEllipse(bx, by + 2, 41, 11.5, 0, hex("#291811"), 1, 2.4, INK, hex("#5C3A24"));
  cv.fillEllipse(bx, by - 1, 36, 9.2, 0, hex("#9A6B16"), 1, 1.9, INK, hex("#FDE047"));

  const domePts: Pt[] = [];
  for (let i = 0; i <= 26; i++) {
    const a = Math.PI + (i / 26) * Math.PI;
    domePts.push({
      x: bx + Math.cos(a) * 34,
      y: by - 2 + Math.sin(a) * 29,
    });
  }
  for (let i = 10; i >= 0; i--) {
    const a = (i / 10) * Math.PI;
    domePts.push({
      x: bx + Math.cos(a) * 34,
      y: by - 2 + Math.sin(a) * 6.5,
    });
  }
  cv.fillPolygon(domePts, hex("#FACC15"), hex("#A16207"), 1, 2.6, INK);
  cv.fillPolygon(
    [
      { x: bx - 19, y: by - 3 },
      { x: bx - 7, y: by - 29 },
      { x: bx + 2, y: by - 29 },
      { x: bx - 5, y: by - 2 },
    ],
    hex("#FFFBEB"),
    hex("#FEF08A"),
    0.88,
    0
  );
  cv.fillEllipse(bx + 15, by - 13, 6.2, 10.5, 0.35, hex("#713F12"), 0.48, 0);
  cv.fillEllipse(bx + 23, by - 11, 3.6, 7.2, 0.38, hex("#FEF08A"), 0.65, 0);
  drawArcStroke(cv, bx, by - 2, 34, 29, Math.PI, Math.PI * 2, 2.6, 2.6, INK, 1, 26);

  // Top brass plunger stem & round striker button at (512, 726)
  cv.fillRect(bx - 2.8, by - 37, 5.6, 7.5, hex("#CA8A04"), 1, 1.9, INK);
  cv.fillEllipse(bx, by - 38, 9.0, 3.8, 0, hex("#FDE047"), 1, 2.1, INK, hex("#FFFFFF"));
}

function drawLowerArmBodiesBeforeCauldron(cv: GouacheCanvas): void {
  // Recessed dark iron hearth stove deck behind the hinoki counter (y = 626..684)
  cv.fillRect(334, 626, 356, 58, hex("#18100F"), 1, 2.0, INK);

  // Pre-draw counter cloth & brass bell dome (y=725..776) so Arm 7 and Arm 8 land directly on top with zero splice seams!
  drawCounterClothAndBellBase(cv);

  // Arm 1 (~8:00 Lower-Left Counter): Wide left flank (stays cleanly left of x=265 at cauldron height)
  cv.drawTentacle({
    pts: [
      { x: 416, y: 468 },
      { x: 248, y: 492 },
      { x: 206, y: 604 },
      { x: 274, y: 714 },
      { x: 294, y: 730 },
      { x: 320, y: 736 },
      { x: 304, y: 748 },
    ],
    rBase: 19.0,
    rTip: 4.4,
    ventralSide: -1,
    cupCount: 16,
    cupStart: 0.16,
    cupEnd: 0.9,
  });

  // Arm 7 (~4:45 Lower-Right Counter): Continuous unbroken tentacle pressing directly onto the soft folded white cloth!
  cv.drawTentacle({
    pts: [
      { x: 596, y: 474 },
      { x: 726, y: 514 },
      { x: 736, y: 634 },
      { x: 684, y: 726 },
      { x: 676, y: 742 },
      { x: 662, y: 747 },
      { x: 692, y: 745 },
    ],
    rBase: 18.8,
    rTip: 4.2,
    ventralSide: 1,
    cupCount: 16,
    cupStart: 0.16,
    cupEnd: 0.92,
  });

  // Arm 8 (~6:00 Front-Center Counter): ONE continuous unbroken tentacle skirting outside left brass handle (x~304),
  // sweeping across the counter, rising into a poised butler overhead arch (504, 678), and tapping straight down onto (512, 724)!
  cv.drawTentacle({
    pts: [
      { x: 444, y: 478 },
      { x: 310, y: 514 },
      { x: 296, y: 626 },
      { x: 414, y: 694 },
      { x: 454, y: 716 },
      { x: 492, y: 674 },
      { x: 511, y: 684 },
      { x: 520, y: 690 },
      { x: 516, y: 712 },
      { x: 512, y: 724 },
    ],
    rBase: 18.2,
    rTip: 3.5,
    ventralSide: 1,
    cupCount: 17,
    cupStart: 0.18,
    cupEnd: 0.93,
  });
}

// ============================================================================
// LAYER 6: HEROIC CENTER-STAGE HAMMERED-COPPER BOILING RAMEN CAULDRON
// ============================================================================

function drawHeroCopperCauldron(cv: GouacheCanvas): void {
  const cx = 512;
  const rimY = 498;
  const baseY = 626;

  // Stove burner pit ring & broad fiery hearth glow
  cv.fillEllipse(cx, 650, 148, 22, 0, hex("#231513"), 1, 2.2, INK);
  cv.fillRadialGlow(cx, 646, 175, 56, hex("#FF5722"), 0.52, 1.7, true);

  // Forged riveted iron/brass side loop handles (BOTH 100% visible at left x=332..360 & right x=664..692!)
  const drawHandle = (side: -1 | 1): void => {
    const hx = cx + side * 155;
    const hy = 548;
    drawArcStroke(
      cv,
      hx,
      hy,
      23,
      19,
      side < 0 ? 1.3 : -1.8,
      side < 0 ? 4.9 : 1.8,
      9.8,
      9.8,
      INK,
      1,
      20
    );
    drawArcStroke(
      cv,
      hx,
      hy,
      23,
      19,
      side < 0 ? 1.35 : -1.75,
      side < 0 ? 4.85 : 1.75,
      5.4,
      5.4,
      hex("#C6893F"),
      1,
      20
    );
    drawArcStroke(
      cv,
      hx,
      hy - 1.5,
      23,
      19,
      side < 0 ? 2.1 : -1.0,
      side < 0 ? 3.8 : 0.6,
      2.3,
      2.3,
      hex("#FEF08A"),
      0.82,
      14
    );
  };
  drawHandle(-1);
  drawHandle(1);

  // Sculptural Hammered-Copper Cauldron Belly (analytical 3D metallic shader!)
  const px0 = clamp(Math.floor((cx - 170) * SS), 0, W - 1);
  const py0 = clamp(Math.floor((rimY - 5) * SS), 0, H - 1);
  const px1 = clamp(Math.ceil((cx + 170) * SS), 0, W);
  const py1 = clamp(Math.ceil((baseY + 24) * SS), 0, H);
  const inkPhys = 2.8 * SS;

  const copShadow = hex("#4A1B10");
  const copMid = hex("#AD431E");
  const copRich = hex("#D95E2B");
  const copSpec = hex("#FFC87A");
  const copFlame = hex("#FF8B38");

  for (let py = py0; py < py1; py++) {
    const wy = (py + 0.5) / SS;
    if (wy < rimY) continue;
    const v = clamp((wy - rimY) / (baseY - rimY), 0, 1.2);
    const profileRx =
      v <= 1
        ? 148 + Math.sin(v * Math.PI * 0.86) * 14 - v * v * 26
        : 0;
    if (v > 1.16) continue;

    for (let px = px0; px < px1; px++) {
      const wx = (px + 0.5) / SS;
      const dx = wx - cx;

      let sdLog: number;
      if (wy <= baseY - 4) {
        sdLog = Math.abs(dx) - profileRx;
      } else {
        const baseRx = 136;
        const baseRy = 21;
        const nx = dx / baseRx;
        const ny = (wy - (baseY - 4)) / baseRy;
        const m = Math.hypot(nx, ny);
        const grad = Math.hypot(nx / baseRx, ny / baseRy) || 1 / baseRy;
        sdLog = (m - 1) / grad;
      }

      const sd = sdLog * SS;
      if (sd > inkPhys + 0.75) continue;

      const u = clamp(dx / Math.max(1, profileRx), -1, 1);
      let cr = copMid[0];
      let cg = copMid[1];
      let cb = copMid[2];

      const midAmt = 1 - Math.abs(u);
      cr += (copRich[0] - cr) * midAmt * 0.65;
      cg += (copRich[1] - cg) * midAmt * 0.65;
      cb += (copRich[2] - cb) * midAmt * 0.65;

      const spec1 = Math.exp(-Math.pow((u + 0.44) / 0.22, 2)) * (1 - v * 0.25);
      const spec2 = Math.exp(-Math.pow((u - 0.56) / 0.18, 2)) * 0.42;
      const spec = clamp(spec1 + spec2, 0, 1);
      cr += (copSpec[0] - cr) * spec * 0.85;
      cg += (copSpec[1] - cg) * spec * 0.85;
      cb += (copSpec[2] - cb) * spec * 0.85;

      const edge = smoothstep(0.68, 1.0, Math.abs(u));
      cr += (copShadow[0] - cr) * edge * 0.82;
      cg += (copShadow[1] - cg) * edge * 0.82;
      cb += (copShadow[2] - cb) * edge * 0.82;

      // Boosted fiery orange hearth flame bounce across lower hammered-copper belly!
      const flameBounce = smoothstep(0.58, 1.05, v) * (1 - Math.abs(u) * 0.48);
      cr += (copFlame[0] - cr) * flameBounce * 0.78;
      cg += (copFlame[1] - cg) * flameBounce * 0.78;
      cb += (copFlame[2] - cb) * flameBounce * 0.78;

      const outerCov = 1 - smoothstep(inkPhys - 0.65, inkPhys + 0.65, sd);
      const bodyCov = 1 - smoothstep(-0.65, 0.65, sd);
      const r = INK[0] + (cr - INK[0]) * bodyCov;
      const g = INK[1] + (cg - INK[1]) * bodyCov;
      const b = INK[2] + (cb - INK[2]) * bodyCov;
      cv.blendPx(px, py, r, g, b, outerCov);
    }
  }

  // Hand-hammered copper facets (tsuchime)
  for (let row = 0; row < 4; row++) {
    const fy = 534 + row * 22;
    const cols = 8 - (row === 3 ? 1 : 0);
    for (let col = 0; col < cols; col++) {
      const u = (col + 0.5 + (row % 2) * 0.35 - cols * 0.5) / (cols * 0.54);
      if (Math.abs(u) > 0.86) continue;
      const fx = cx + u * 145;
      const fRx = 13 * Math.sqrt(Math.max(0.25, 1 - u * u * 0.65));
      cv.fillEllipse(fx, fy - 1.5, fRx, 7.5, 0, hex("#692210"), 0.16, 0);
      cv.fillEllipse(fx, fy + 2.0, fRx * 0.9, 6.0, 0, hex("#FFD28A"), 0.18, 0);
    }
  }

  // VISIBLE HEARTH BURNER FLAMES DRAWN *AFTER* COPPER BELLY SO THEY VISIBLY LICK BENEATH THE POT BASE!
  cv.fillRadialGlow(cx, 646, 130, 32, hex("#FFB300"), 0.45, 1.6, true);
  // Cast-iron burner grate bars
  drawArcStroke(cv, cx, 654, 126, 14, 0.12, Math.PI - 0.12, 3.6, 3.6, hex("#2A1B18"), 0.95, 22);
  for (let i = -5; i <= 5; i++) {
    const u = i / 5;
    const fx = cx + i * 20;
    const baseCurveY = 648 + Math.sqrt(Math.max(0, 1 - u * u * 0.75)) * 10;
    const fh = 19 - Math.abs(i) * 1.1 + ((i & 1) === 0 ? 3 : 0);
    const lean = -u * 5;
    const flameOuter = sampleMultiCubic(
      [
        { x: fx - 10, y: baseCurveY },
        { x: fx - 9, y: baseCurveY - fh * 0.55 },
        { x: fx + lean - 2, y: baseCurveY - fh * 0.9 },
        { x: fx + lean, y: baseCurveY - fh },
        { x: fx + lean + 2, y: baseCurveY - fh * 0.9 },
        { x: fx + 9, y: baseCurveY - fh * 0.55 },
        { x: fx + 10, y: baseCurveY },
      ],
      10
    );
    cv.fillPolygon(flameOuter, hex("#FF9800"), hex("#E64A19"), 0.92, 1.2, hex("#5D1908"));
    cv.fillEllipse(
      fx + lean * 0.35,
      baseCurveY - fh * 0.32,
      5.2,
      fh * 0.34,
      lean * 0.03,
      hex("#FFF9C4"),
      0.95,
      0
    );
  }

  // Riveted upper copper band & brass handle rivets
  drawArcStroke(cv, cx, 514, 151, 31, 0.16, Math.PI - 0.16, 2.2, 2.2, INK, 0.72, 28);
  for (let i = -4; i <= 4; i++) {
    const a = Math.PI * 0.5 + i * 0.27;
    const rx = cx + Math.cos(a) * 146;
    const ry = 507 + Math.sin(a) * 29;
    cv.fillEllipse(rx, ry, 3.8, 3.4, 0, hex("#FBBF24"), 0.95, 1.3, INK, hex("#FFFBEB"));
  }

  // Thick rolled hammered-copper rim collar
  cv.fillEllipse(cx, rimY, 156, 36, 0, hex("#B84A21"), 1, 2.8, INK, hex("#FFD285"), -0.25, 0.3);
  cv.fillEllipse(cx, rimY + 1, 143, 29, 0, hex("#5A2010"), 1, 2.2, INK);

  // Incandescent roiling golden-amber ramen broth inside cauldron!
  cv.fillRadialGlow(cx, rimY - 4, 165, 68, hex("#F59E0B"), 0.44, 1.7, true);
  cv.fillEllipse(
    cx,
    rimY + 3,
    139,
    26.5,
    0,
    hex("#D97706"),
    1,
    1.2,
    hex("#78350F"),
    hex("#FFF9C4"),
    0.0,
    -0.05
  );

  // Organic simmering convection foam crescents, rolling golden noodle waves, & clustered foam pearls
  drawArcStroke(cv, cx, rimY + 3, 126, 22, -2.9, -1.7, 4.0, 1.8, hex("#FFF3B0"), 0.72, 18);
  drawArcStroke(cv, cx, rimY + 3, 124, 22, -1.3, -0.2, 1.8, 4.0, hex("#FFF3B0"), 0.72, 18);
  drawArcStroke(cv, cx - 10, rimY + 3, 92, 16, 0.25, 2.75, 3.2, 1.6, hex("#FEF08A"), 0.8, 22);
  drawArcStroke(cv, cx + 18, rimY + 1, 66, 11.5, 3.3, 6.0, 3.0, 1.6, hex("#FFFBEB"), 0.85, 20);
  for (let n = -1; n <= 1; n++) {
    const nPts: Pt[] = [];
    for (let k = 0; k <= 18; k++) {
      const u = k / 18;
      nPts.push({
        x: cx - 90 + u * 180,
        y: rimY + 3 + n * 5.5 + Math.sin(u * Math.PI * 5 + n * 1.4) * 2.8,
      });
    }
    cv.strokePolyline(nPts, 2.8, 2.4, hex("#FDE047"), 0.78);
  }

  // Organic clustered simmer foam pearls (varied clusters instead of uniform polka-dot grid)
  const bubbleClusters = [
    [-112, 2, 4.8],
    [-103, 6, 3.1],
    [-96, 2, 2.4],
    [-58, -12, 5.0],
    [-48, -14, 3.2],
    [-41, -11, 2.3],
    [-12, 13, 5.4],
    [-2, 15, 3.7],
    [6, 13, 2.5],
    [22, -8, 5.2],
    [32, -10, 3.5],
    [72, 9, 4.9],
    [82, 11, 3.3],
    [90, 8, 2.4],
    [108, -1, 4.2],
    [115, 3, 2.8],
  ];
  for (const [bx, by, br] of bubbleClusters) {
    cv.fillEllipse(
      cx + bx,
      rimY + 3 + by,
      br,
      br * 0.66,
      0,
      hex("#FEF08A"),
      0.94,
      0.9,
      hex("#B45309"),
      hex("#FFFFFF"),
      -0.3,
      -0.3
    );
  }

  // Unbroken golden tebo noodle cascade splashing directly into the cauldron broth!
  drawUnbrokenTeboNoodleCascade(cv);

  // Redraw crisp front lower lip of copper cauldron rim so broth sits cleanly recessed!
  drawArcStroke(cv, cx, rimY, 156, 36, 0.1, Math.PI - 0.1, 3.0, 3.0, INK, 0.95, 30);
  drawArcStroke(cv, cx, rimY - 2, 151, 33, 0.25, Math.PI - 0.25, 2.2, 2.2, hex("#FFE09E"), 0.68, 28);

  // Soft feathered foreground rising S-curve steam plumes framing (never blocking!) the chef's face
  drawSteamRibbon(
    cv,
    [
      { x: 454, y: 492 },
      { x: 420, y: 444 },
      { x: 432, y: 396 },
      { x: 408, y: 348 },
    ],
    12,
    22,
    0.22,
    0.5
  );
  drawSteamRibbon(
    cv,
    [
      { x: 556, y: 492 },
      { x: 580, y: 452 },
      { x: 562, y: 416 },
      { x: 582, y: 382 },
    ],
    11,
    20,
    0.20,
    0.5
  );
}

// ============================================================================
// LAYER 6: HONEY-CEDAR HINOKI COUNTER + ARMS 1, 7, 8 + BOWLS #1 & #4 + BRASS BELL!
// ============================================================================

function drawHinokiCounter(cv: GouacheCanvas): void {
  // Honey-cedar Hinoki bar counter top slab (y = 684..800) & front apron (y = 800..854)
  cv.fillVerticalGrad(0, 684, 1024, 800, [
    { t: 0.0, c: hex("#C28142") },
    { t: 0.28, c: hex("#D99B58") },
    { t: 0.78, c: hex("#B97738") },
    { t: 1.0, c: hex("#9C5E26") },
  ]);

  // Front vertical edge of thick Hinoki slab
  cv.fillVerticalGrad(0, 800, 1024, 852, [
    { t: 0.0, c: hex("#8B4F20") },
    { t: 0.5, c: hex("#6E3C17") },
    { t: 1.0, c: hex("#4B260D") },
  ]);

  // Warm golden cauldron, lantern, & bowl reflection pools across polished cedar wood
  cv.fillRadialGlow(512, 718, 225, 58, hex("#FDE047"), 0.34, 1.7, true);
  cv.fillRadialGlow(248, 742, 130, 44, hex("#F59E0B"), 0.26, 1.8, true);
  cv.fillRadialGlow(786, 742, 130, 44, hex("#F59E0B"), 0.26, 1.8, true);

  // Subtle horizontal cedar wood-grain plank seams & organic grain curves
  const plankYs = [716, 756, 800, 852];
  for (const py of plankYs) {
    const w = py >= 800 ? 2.6 : 1.3;
    const a = py >= 800 ? 0.95 : 0.38;
    cv.strokePolyline(
      [
        { x: 0, y: py },
        { x: 1024, y: py },
      ],
      w,
      w,
      INK,
      a
    );
  }
  // Top back edge ink line of counter
  cv.strokePolyline(
    [
      { x: 0, y: 684 },
      { x: 1024, y: 684 },
    ],
    2.6,
    2.6,
    INK,
    0.95
  );
  // Subtle wood grain waves
  for (let g = 0; g < 6; g++) {
    const gx = 90 + g * 155;
    const gy = 702 + (g % 3) * 32;
    cv.strokeCubic(
      { x: gx, y: gy },
      { x: gx + 45, y: gy - 4 },
      { x: gx + 95, y: gy + 5 },
      { x: gx + 140, y: gy },
      1.2,
      1.0,
      hex("#8C5121"),
      0.28,
      18
    );
  }
}

function drawCounterForegroundPayoff(cv: GouacheCanvas): void {
  // Foreground counter props, pushing/wiping/tapping tentacle curls, & high-contrast "Ding!" bell chimes!

  // --------------------------------------------------------------------------
  // ARM 1 FOREGROUND PAYOFF (~8:00 Lower-Left Counter): Visibly slides Hero Bowl #1 left!
  // --------------------------------------------------------------------------
  const glideYs = [748, 762, 776];
  for (let i = 0; i < glideYs.length; i++) {
    const gy = glideYs[i];
    cv.strokePolyline(
      [
        { x: 304 + i * 8, y: gy },
        { x: 412 - i * 10, y: gy },
      ],
      3.8 - i * 0.5,
      1.1,
      hex("#FFFBEB"),
      0.72 - i * 0.1
    );
    cv.strokePolyline(
      [
        { x: 316 + i * 8, y: gy + 3 },
        { x: 394 - i * 8, y: gy + 3 },
      ],
      1.8,
      0.8,
      hex("#F59E0B"),
      0.55
    );
  }

  // Brimming steaming Hero Ramen Bowl #1 at (244, 736) sliding toward left diner!
  drawRamenBowl(cv, {
    cx: 244,
    cy: 736,
    scale: 1.09,
    exterior: "vermilion",
    brothLevel: 0.94,
    chashuCount: 2,
    eggHalves: 1,
    narutoCount: 1,
    noriCount: 2,
    scallions: true,
  });

  // Arm 1's foreground pushing/guiding curl drawn AFTER Bowl #1 so it visibly pushes Bowl #1's right side!
  const push1 = sampleCubicSpline(
    [
      { x: 288, y: 722 },
      { x: 318, y: 732 },
      { x: 326, y: 746 },
      { x: 304, y: 754 },
    ],
    16
  );
  cv.drawShadedRibbon(
    push1,
    9.2,
    4.2,
    hex("#FADBB8"),
    hex("#F06546"),
    hex("#C83522"),
    2.2,
    1,
    INK
  );
  cv.fillEllipse(308, 747, 3.2, 2.1, 0.3, hex("#FDE8CC"), 1, 1.0, INK);
  cv.fillEllipse(318, 741, 2.8, 1.8, -0.3, hex("#FDE8CC"), 1, 1.0, INK);

  // Backward-swept feathered trailing steam plumes from sliding Bowl #1!
  drawSteamRibbon(
    cv,
    [
      { x: 236, y: 720 },
      { x: 276, y: 676 },
      { x: 304, y: 638 },
      { x: 348, y: 602 },
    ],
    13,
    26,
    0.26,
    0.5
  );
  drawSteamRibbon(
    cv,
    [
      { x: 264, y: 724 },
      { x: 306, y: 692 },
      { x: 332, y: 662 },
      { x: 368, y: 634 },
    ],
    10,
    20,
    0.21,
    0.55
  );

  // --------------------------------------------------------------------------
  // SERVED BOWL #4 (~4:45 Lower-Right Counter beside Arm 7's folded cloth)
  // --------------------------------------------------------------------------
  drawRamenBowl(cv, {
    cx: 790,
    cy: 738,
    scale: 1.07,
    exterior: "indigo",
    brothLevel: 0.94,
    chashuCount: 2,
    eggHalves: 2,
    narutoCount: 1,
    noriCount: 2,
    scallions: true,
  });
  drawSteamRibbon(
    cv,
    [
      { x: 786, y: 722 },
      { x: 766, y: 678 },
      { x: 804, y: 638 },
      { x: 826, y: 596 },
    ],
    13,
    26,
    0.26,
    0.55
  );
  drawSteamRibbon(
    cv,
    [
      { x: 808, y: 724 },
      { x: 828, y: 690 },
      { x: 846, y: 658 },
      { x: 868, y: 630 },
    ],
    10,
    20,
    0.22,
    0.55
  );

  // --------------------------------------------------------------------------
  // HIGH-CONTRAST WORDLESS "DING!" CHIMES OVER THE BRASS SERVICE BELL
  // --------------------------------------------------------------------------
  drawBrassBellChimeArcs(cv);
}

function drawBrassBellChimeArcs(cv: GouacheCanvas): void {
  const bx = 512;
  const by = 764;

  // HIGH-CONTRAST WORDLESS "DING!" CHIME PAYOFF (readable even at 128px thumbnail scale!):
  // Backed with warm dark-umber contrast halos + bright ivory-gold concentric chime arcs, ticks, & sparkles!
  const chimeCenterY = by - 28;
  const radii = [36, 50, 64];
  for (let i = 0; i < radii.length; i++) {
    const r = radii[i];
    const w = 3.2 - i * 0.55;
    const a = 0.98 - i * 0.16;
    const col = i === 0 ? hex("#FFFDF5") : hex("#FDE047");
    drawArcStroke(cv, bx, chimeCenterY, r, r * 0.88, -2.56, -1.94, w + 2.4, w + 2.6, hex("#2A150B"), 0.65 - i * 0.12, 14);
    drawArcStroke(cv, bx, chimeCenterY, r, r * 0.88, -1.20, -0.58, w + 2.6, w + 2.4, hex("#2A150B"), 0.65 - i * 0.12, 14);
    drawArcStroke(cv, bx, chimeCenterY, r, r * 0.88, -2.55, -1.95, w * 0.7, w, col, a, 14);
    drawArcStroke(cv, bx, chimeCenterY, r, r * 0.88, -1.19, -0.59, w, w * 0.7, col, a, 14);
  }

  const ticks = [
    { x0: bx - 22, y0: chimeCenterY - 26, x1: bx - 31, y1: chimeCenterY - 37 },
    { x0: bx + 22, y0: chimeCenterY - 26, x1: bx + 31, y1: chimeCenterY - 37 },
    { x0: bx + 26, y0: chimeCenterY - 12, x1: bx + 37, y1: chimeCenterY - 17 },
    { x0: bx - 26, y0: chimeCenterY - 12, x1: bx - 37, y1: chimeCenterY - 17 },
  ];
  for (const tk of ticks) {
    cv.strokePolyline(
      [
        { x: tk.x0, y: tk.y0 },
        { x: tk.x1, y: tk.y1 },
      ],
      4.4,
      2.8,
      hex("#2A150B"),
      0.62
    );
    cv.strokePolyline(
      [
        { x: tk.x0, y: tk.y0 },
        { x: tk.x1, y: tk.y1 },
      ],
      2.5,
      1.3,
      hex("#FFFDF5"),
      0.96
    );
  }

  const drawSparkle = (sx: number, sy: number, sz: number): void => {
    cv.fillRadialGlow(sx, sy, sz * 2.6, sz * 2.6, hex("#FDE047"), 0.52, 1.5, true);
    cv.strokePolyline(
      [
        { x: sx - sz, y: sy },
        { x: sx + sz, y: sy },
      ],
      3.8,
      3.8,
      hex("#2A150B"),
      0.58
    );
    cv.strokePolyline(
      [
        { x: sx, y: sy - sz },
        { x: sx, y: sy + sz },
      ],
      3.8,
      3.8,
      hex("#2A150B"),
      0.58
    );
    cv.strokePolyline(
      [
        { x: sx - sz, y: sy },
        { x: sx + sz, y: sy },
      ],
      2.1,
      2.1,
      hex("#FFFDF5"),
      0.98
    );
    cv.strokePolyline(
      [
        { x: sx, y: sy - sz },
        { x: sx, y: sy + sz },
      ],
      2.1,
      2.1,
      hex("#FFFDF5"),
      0.98
    );
  };
  drawSparkle(bx - 56, chimeCenterY - 28, 5.8);
  drawSparkle(bx + 58, chimeCenterY - 26, 6.2);
  drawSparkle(bx + 30, chimeCenterY - 48, 4.6);
}

// ============================================================================
// LAYER 7: TWO WARM RIM-LIT GHIBLI MULTI-BEZIER FOREGROUND COUNTER DINERS
// (100% smooth organic Bezier silhouettes framing bottom corners, center wide open!)
// ============================================================================

function drawForegroundDiners(cv: GouacheCanvas): void {
  // --------------------------------------------------------------------------
  // LEFT DINER (x ~ 96, y = 690..1024): Commuter leaning slightly back/inward in
  // amazed delight with raised chopsticks as Hero Bowl #1 slides up & bell chimes!
  // --------------------------------------------------------------------------
  // Turned wooden bar stool at bottom-left
  cv.fillEllipse(92, 974, 62, 13, 0, hex("#683D1E"), 1, 2.4, INK, hex("#9A5E32"));
  cv.fillRoundRect(54, 982, 16, 44, 4, hex("#3D2210"), 1, 2.0, INK);
  cv.fillRoundRect(114, 982, 16, 44, 4, hex("#3D2210"), 1, 2.0, INK);

  // Tapered natural right sleeve & forearm raised in delighted anticipation
  const sleeveL = sampleMultiCubic(
    [
      { x: 126, y: 896 },
      { x: 158, y: 884 },
      { x: 186, y: 846 },
      { x: 184, y: 804 },
      { x: 176, y: 798 },
      { x: 164, y: 800 },
      { x: 158, y: 808 },
      { x: 154, y: 834 },
      { x: 138, y: 856 },
      { x: 112, y: 866 },
    ],
    18
  );
  cv.fillPolygon(sleeveL, hex("#2D3C54"), hex("#1A2333"), 1, 2.5, INK);
  // Crisp white shirt cuff & golden rim-light along upper forearm
  cv.drawShadedRibbon(
    [
      { x: 161, y: 804 },
      { x: 181, y: 801 },
    ],
    4.5,
    4.2,
    hex("#D8C9B2"),
    hex("#FFFDF7"),
    hex("#FDE047"),
    1.8,
    1,
    INK
  );
  cv.strokeCubic(
    { x: 182, y: 806 },
    { x: 186, y: 834 },
    { x: 174, y: 864 },
    { x: 148, y: 888 },
    3.6,
    1.6,
    hex("#FBBF24"),
    0.76,
    16
  );

  // Diner's poised wooden chopsticks aimed toward sliding Bowl #1
  cv.drawShadedRibbon(
    [
      { x: 156, y: 796 },
      { x: 220, y: 764 },
    ],
    1.9,
    1.0,
    hex("#784421"),
    hex("#E8B078"),
    hex("#A16232"),
    1.3,
    1,
    INK
  );
  cv.drawShadedRibbon(
    [
      { x: 160, y: 804 },
      { x: 223, y: 778 },
    ],
    1.9,
    1.0,
    hex("#784421"),
    hex("#E8B078"),
    hex("#A16232"),
    1.3,
    1,
    INK
  );
  // Sculpted organic hand & curled fingers holding chopsticks
  cv.fillEllipse(173, 790, 14.5, 11.5, -0.32, hex("#E8A880"), 1, 2.2, INK, hex("#FFE09E"), 0.35, -0.2);
  cv.fillEllipse(181, 784, 6.2, 4.4, -0.4, hex("#F5BE98"), 1, 1.5, INK);
  cv.fillEllipse(182, 792, 5.8, 4.2, -0.2, hex("#E8A880"), 1, 1.5, INK);

  // Smooth multi-Bezier draped navy commuter coat/suit shoulders
  const coatL = sampleMultiCubic(
    [
      { x: -10, y: 1028 },
      { x: -10, y: 950 },
      { x: -8, y: 878 },
      { x: 16, y: 848 },
      { x: 36, y: 826 },
      { x: 74, y: 822 },
      { x: 118, y: 830 },
      { x: 152, y: 838 },
      { x: 174, y: 888 },
      { x: 190, y: 1028 },
    ],
    20
  );
  cv.fillPolygon(coatL, hex("#2A3950"), hex("#161E2C"), 1, 2.7, INK);
  // Coat lapel fold crease & warm golden hearth rim-light hugging right shoulder
  cv.strokeCubic(
    { x: 64, y: 832 },
    { x: 88, y: 858 },
    { x: 104, y: 905 },
    { x: 114, y: 970 },
    2.2,
    1.4,
    INK,
    0.65,
    16
  );
  cv.strokeCubic(
    { x: 114, y: 830 },
    { x: 148, y: 842 },
    { x: 168, y: 882 },
    { x: 184, y: 966 },
    5.4,
    2.2,
    hex("#FBBF24"),
    0.82,
    20
  );

  // Smooth curved neck & crisp white dress-shirt collar wrap (zero boxy rectangles!)
  const neckL = sampleMultiCubic(
    [
      { x: 74, y: 788 },
      { x: 78, y: 808 },
      { x: 72, y: 822 },
      { x: 68, y: 830 },
      { x: 86, y: 836 },
      { x: 106, y: 836 },
      { x: 118, y: 832 },
      { x: 114, y: 816 },
      { x: 112, y: 802 },
      { x: 116, y: 788 },
    ],
    14
  );
  cv.fillPolygon(neckL, hex("#DCA07A"), hex("#BA7B57"), 1, 2.2, INK);
  // Soft jaw cast shadow & golden throat rim-light on neck
  cv.strokeCubic(
    { x: 115, y: 792 },
    { x: 113, y: 806 },
    { x: 114, y: 818 },
    { x: 117, y: 828 },
    3.2,
    2.2,
    hex("#FFE082"),
    0.72,
    12
  );
  const collarL = sampleMultiCubic(
    [
      { x: 60, y: 826 },
      { x: 76, y: 818 },
      { x: 104, y: 820 },
      { x: 124, y: 828 },
      { x: 126, y: 836 },
      { x: 118, y: 842 },
      { x: 104, y: 842 },
      { x: 84, y: 840 },
      { x: 66, y: 838 },
      { x: 60, y: 826 },
    ],
    14
  );
  cv.fillPolygon(collarL, hex("#FFFDF7"), hex("#D8C7AE"), 1, 2.1, INK);

  // Smooth Ghibli multi-Bezier 3/4-back-profile head & face (gentle curved brow, rounded nose, plump cheek & chin!)
  const faceSilL = sampleMultiCubic(
    [
      { x: 88, y: 706 },
      { x: 116, y: 706 },
      { x: 134, y: 718 },
      { x: 136, y: 736 },
      { x: 136, y: 743 },
      { x: 146, y: 750 },
      { x: 146, y: 757 },
      { x: 146, y: 763 },
      { x: 139, y: 765 },
      { x: 141, y: 774 },
      { x: 142, y: 785 },
      { x: 133, y: 798 },
      { x: 114, y: 800 },
      { x: 96, y: 801 },
      { x: 82, y: 792 },
      { x: 78, y: 770 },
      { x: 76, y: 742 },
      { x: 80, y: 718 },
      { x: 88, y: 706 },
    ],
    16
  );
  cv.fillPolygon(faceSilL, hex("#F8C8A2"), hex("#D9946E"), 1, 2.5, INK);
  // Warm golden broth rim-light hugging forehead, rounded nose tip, & cheek!
  cv.strokeCubic(
    { x: 132, y: 720 },
    { x: 137, y: 736 },
    { x: 145, y: 748 },
    { x: 144, y: 760 },
    3.4,
    2.4,
    hex("#FFF3A8"),
    0.82,
    14
  );
  cv.strokeCubic(
    { x: 140, y: 766 },
    { x: 141, y: 778 },
    { x: 134, y: 793 },
    { x: 118, y: 798 },
    3.0,
    1.8,
    hex("#FFE082"),
    0.72,
    14
  );
  cv.fillEllipse(126, 766, 7.5, 4.8, -0.1, hex("#F4796B"), 0.45, 0);

  // Expressive widened delighted eye, arched eyebrow, & happy gasp smile!
  cv.fillEllipse(128, 745, 5.2, 6.6, -0.08, hex("#FFFDF8"), 1, 1.6, INK);
  cv.fillEllipse(130.5, 745, 3.1, 4.2, 0, hex("#1E110D"), 1, 0);
  cv.fillEllipse(131.5, 743, 1.5, 1.6, 0, hex("#FFFBEB"), 1, 0);
  cv.strokeCubic(
    { x: 118, y: 732 },
    { x: 125, y: 725 },
    { x: 133, y: 727 },
    { x: 137, y: 733 },
    2.5,
    1.8,
    INK,
    0.95,
    12
  );
  // Smooth delighted open-smile mouth curve
  const mouthL = sampleMultiCubic(
    [
      { x: 126, y: 776 },
      { x: 133, y: 775 },
      { x: 139, y: 776 },
      { x: 139, y: 781 },
      { x: 139, y: 787 },
      { x: 131, y: 789 },
      { x: 126, y: 782 },
      { x: 125, y: 779 },
      { x: 126, y: 777 },
      { x: 126, y: 776 },
    ],
    10
  );
  cv.fillPolygon(mouthL, hex("#A63232"), hex("#741D1D"), 1, 1.6, INK);

  // Smooth rounded multi-Bezier tousled dark hair + sculpted ear & golden hair-rim sheen!
  const hairSilL = sampleMultiCubic(
    [
      { x: 136, y: 722 },
      { x: 133, y: 700 },
      { x: 112, y: 688 },
      { x: 86, y: 690 },
      { x: 58, y: 692 },
      { x: 40, y: 718 },
      { x: 43, y: 752 },
      { x: 45, y: 776 },
      { x: 56, y: 794 },
      { x: 76, y: 796 },
      { x: 84, y: 790 },
      { x: 88, y: 774 },
      { x: 92, y: 756 },
      { x: 98, y: 740 },
      { x: 108, y: 726 },
      { x: 124, y: 722 },
      { x: 130, y: 722 },
      { x: 134, y: 723 },
      { x: 136, y: 722 },
    ],
    16
  );
  cv.fillPolygon(hairSilL, hex("#271F24"), hex("#141013"), 1, 2.6, INK);
  // Layered hair strand sheen & warm amber lantern rim-light on crown
  cv.strokeCubic(
    { x: 84, y: 692 },
    { x: 108, y: 691 },
    { x: 126, y: 701 },
    { x: 134, y: 719 },
    3.6,
    1.8,
    hex("#F59E0B"),
    0.76,
    16
  );
  cv.strokeCubic(
    { x: 62, y: 724 },
    { x: 74, y: 712 },
    { x: 94, y: 708 },
    { x: 112, y: 714 },
    2.4,
    1.2,
    hex("#4A3B44"),
    0.55,
    14
  );
  // Sculpted ear with inner fold
  cv.fillEllipse(95, 761, 7.8, 11.0, -0.14, hex("#E6A57E"), 1, 2.1, INK, hex("#F8C8A2"));
  cv.strokeCubic(
    { x: 94, y: 755 },
    { x: 97, y: 758 },
    { x: 97, y: 764 },
    { x: 94, y: 767 },
    1.5,
    1.2,
    hex("#9E5E3E"),
    0.8,
    10
  );

  // --------------------------------------------------------------------------
  // RIGHT DINER (x ~ 924, y = 694..1024): Young diner leaning eagerly forward
  // into the warm golden steam of Served Ramen Bowl #4 with beaming grin!
  // --------------------------------------------------------------------------
  // Turned wooden bar stool at bottom-right
  cv.fillEllipse(932, 976, 62, 13, 0, hex("#683D1E"), 1, 2.4, INK, hex("#9A5E32"));
  cv.fillRoundRect(894, 984, 16, 42, 4, hex("#3D2210"), 1, 2.0, INK);
  cv.fillRoundRect(954, 984, 16, 42, 4, hex("#3D2210"), 1, 2.0, INK);

  // Natural tapered left sleeve & forearm raised happily beside Bowl #4
  const sleeveR = sampleMultiCubic(
    [
      { x: 896, y: 894 },
      { x: 864, y: 882 },
      { x: 836, y: 848 },
      { x: 838, y: 806 },
      { x: 846, y: 800 },
      { x: 858, y: 802 },
      { x: 864, y: 810 },
      { x: 868, y: 836 },
      { x: 884, y: 856 },
      { x: 910, y: 866 },
    ],
    18
  );
  cv.fillPolygon(sleeveR, hex("#5E6C37"), hex("#313A1C"), 1, 2.5, INK);
  cv.drawShadedRibbon(
    [
      { x: 841, y: 803 },
      { x: 861, y: 807 },
    ],
    4.4,
    4.2,
    hex("#FDE047"),
    hex("#E58B5B"),
    hex("#8F3B1F"),
    1.8,
    1,
    INK
  );
  cv.strokeCubic(
    { x: 840, y: 808 },
    { x: 836, y: 836 },
    { x: 848, y: 866 },
    { x: 874, y: 888 },
    3.6,
    1.6,
    hex("#FDE047"),
    0.78,
    16
  );

  // Diner's wooden chopsticks poised eagerly over Bowl #4
  cv.drawShadedRibbon(
    [
      { x: 864, y: 800 },
      { x: 804, y: 772 },
    ],
    1.9,
    1.0,
    hex("#784421"),
    hex("#E8B078"),
    hex("#A16232"),
    1.3,
    1,
    INK
  );
  cv.drawShadedRibbon(
    [
      { x: 860, y: 808 },
      { x: 802, y: 785 },
    ],
    1.9,
    1.0,
    hex("#784421"),
    hex("#E8B078"),
    hex("#A16232"),
    1.3,
    1,
    INK
  );
  cv.fillEllipse(849, 794, 14.0, 11.2, 0.32, hex("#EDA982"), 1, 2.2, INK, hex("#FFE09E"), -0.35, -0.2);
  cv.fillEllipse(841, 788, 6.0, 4.2, 0.4, hex("#F8C49E"), 1, 1.5, INK);
  cv.fillEllipse(840, 796, 5.6, 4.0, 0.2, hex("#EDA982"), 1, 1.5, INK);

  // Smooth multi-Bezier draped olive-forest jacket leaning eagerly inward
  const jacketR = sampleMultiCubic(
    [
      { x: 834, y: 1028 },
      { x: 848, y: 892 },
      { x: 870, y: 846 },
      { x: 904, y: 834 },
      { x: 944, y: 822 },
      { x: 986, y: 828 },
      { x: 1012, y: 854 },
      { x: 1034, y: 878 },
      { x: 1034, y: 952 },
      { x: 1034, y: 1028 },
    ],
    20
  );
  cv.fillPolygon(jacketR, hex("#63713A"), hex("#30381C"), 1, 2.7, INK);
  cv.strokeCubic(
    { x: 904, y: 836 },
    { x: 874, y: 856 },
    { x: 854, y: 894 },
    { x: 838, y: 968 },
    5.2,
    2.2,
    hex("#FDE047"),
    0.80,
    20
  );

  // Smooth organic neck leaning forward-left
  const neckR = sampleMultiCubic(
    [
      { x: 906, y: 792 },
      { x: 910, y: 808 },
      { x: 906, y: 822 },
      { x: 900, y: 834 },
      { x: 914, y: 840 },
      { x: 936, y: 840 },
      { x: 952, y: 834 },
      { x: 946, y: 820 },
      { x: 944, y: 806 },
      { x: 946, y: 792 },
    ],
    14
  );
  cv.fillPolygon(neckR, hex("#E0A27C"), hex("#BE7E5A"), 1, 2.2, INK);
  cv.strokeCubic(
    { x: 907, y: 796 },
    { x: 908, y: 810 },
    { x: 905, y: 822 },
    { x: 902, y: 832 },
    3.2,
    2.0,
    hex("#FFF3A8"),
    0.74,
    12
  );

  // Soft draped multi-Bezier terracotta hoodie/scarf collar folds (replaces rigid quad!)
  const scarfR = sampleMultiCubic(
    [
      { x: 890, y: 836 },
      { x: 912, y: 824 },
      { x: 952, y: 820 },
      { x: 976, y: 832 },
      { x: 988, y: 840 },
      { x: 986, y: 856 },
      { x: 968, y: 862 },
      { x: 942, y: 870 },
      { x: 908, y: 868 },
      { x: 892, y: 854 },
      { x: 887, y: 848 },
      { x: 887, y: 841 },
      { x: 890, y: 836 },
    ],
    14
  );
  cv.fillPolygon(scarfR, hex("#C45635"), hex("#7C311B"), 1, 2.3, INK);
  cv.strokeCubic(
    { x: 898, y: 848 },
    { x: 922, y: 854 },
    { x: 952, y: 850 },
    { x: 976, y: 842 },
    1.8,
    1.2,
    hex("#5C2010"),
    0.65,
    14
  );

  // Smooth Ghibli multi-Bezier 3/4-back-profile head & face leaning happily into Bowl #4's steam!
  const faceSilR = sampleMultiCubic(
    [
      { x: 932, y: 710 },
      { x: 904, y: 710 },
      { x: 888, y: 722 },
      { x: 886, y: 740 },
      { x: 886, y: 747 },
      { x: 875, y: 754 },
      { x: 875, y: 761 },
      { x: 875, y: 767 },
      { x: 883, y: 769 },
      { x: 881, y: 777 },
      { x: 880, y: 788 },
      { x: 889, y: 801 },
      { x: 908, y: 803 },
      { x: 926, y: 804 },
      { x: 940, y: 794 },
      { x: 944, y: 772 },
      { x: 946, y: 744 },
      { x: 942, y: 722 },
      { x: 932, y: 710 },
    ],
    16
  );
  cv.fillPolygon(faceSilR, hex("#FAD0AD"), hex("#DA9670"), 1, 2.5, INK);
  cv.strokeCubic(
    { x: 889, y: 724 },
    { x: 885, y: 740 },
    { x: 877, y: 752 },
    { x: 878, y: 764 },
    3.4,
    2.4,
    hex("#FFF7C2"),
    0.85,
    14
  );
  cv.strokeCubic(
    { x: 882, y: 770 },
    { x: 881, y: 782 },
    { x: 888, y: 796 },
    { x: 904, y: 801 },
    3.0,
    1.8,
    hex("#FFE082"),
    0.74,
    14
  );
  cv.fillEllipse(896, 767, 7.2, 4.5, 0.1, hex("#F47265"), 0.52, 0);

  // Joyful beaming crescent smiling eye & cheerful raised brow + happy grin!
  cv.strokeCubic(
    { x: 886, y: 753 },
    { x: 890, y: 745 },
    { x: 898, y: 745 },
    { x: 902, y: 754 },
    2.7,
    2.3,
    INK,
    0.96,
    12
  );
  cv.strokeCubic(
    { x: 886, y: 737 },
    { x: 891, y: 732 },
    { x: 899, y: 733 },
    { x: 904, y: 738 },
    2.2,
    1.6,
    INK,
    0.9,
    10
  );
  cv.strokeCubic(
    { x: 883, y: 780 },
    { x: 889, y: 787 },
    { x: 897, y: 786 },
    { x: 902, y: 779 },
    2.4,
    1.8,
    INK,
    0.94,
    12
  );

  // Smooth rounded multi-Bezier bobbed espresso hair + hair-tie + plush top-back bun!
  const hairSilR = sampleMultiCubic(
    [
      { x: 886, y: 726 },
      { x: 890, y: 704 },
      { x: 912, y: 692 },
      { x: 938, y: 694 },
      { x: 966, y: 696 },
      { x: 982, y: 722 },
      { x: 978, y: 756 },
      { x: 976, y: 780 },
      { x: 966, y: 798 },
      { x: 944, y: 800 },
      { x: 936, y: 794 },
      { x: 932, y: 778 },
      { x: 928, y: 760 },
      { x: 922, y: 742 },
      { x: 912, y: 730 },
      { x: 896, y: 726 },
      { x: 890, y: 726 },
      { x: 888, y: 726 },
      { x: 886, y: 726 },
    ],
    16
  );
  cv.fillPolygon(hairSilR, hex("#2C1E1C"), hex("#160F0E"), 1, 2.6, INK);
  // Decorative vermilion hair-bun ribbon band & plush rounded bun
  cv.fillEllipse(972, 725, 11, 14, 0.35, hex("#D9462F"), 1, 1.8, INK);
  cv.fillEllipse(982, 721, 17.5, 18.5, 0.25, hex("#2A1C1B"), 1, 2.5, INK, hex("#573A35"), -0.25, -0.3);
  // Warm golden steam/lantern rim-light on front bangs & hair crown
  cv.strokeCubic(
    { x: 888, y: 723 },
    { x: 895, y: 705 },
    { x: 914, y: 695 },
    { x: 940, y: 695 },
    3.6,
    1.8,
    hex("#FBBF24"),
    0.78,
    16
  );
  cv.strokeCubic(
    { x: 958, y: 728 },
    { x: 946, y: 716 },
    { x: 928, y: 712 },
    { x: 912, y: 718 },
    2.4,
    1.2,
    hex("#523934"),
    0.55,
    14
  );
  cv.fillEllipse(926, 765, 7.4, 10.5, 0.14, hex("#E8A780"), 1, 2.1, INK, hex("#FAD0AD"));
  cv.strokeCubic(
    { x: 927, y: 759 },
    { x: 924, y: 762 },
    { x: 924, y: 768 },
    { x: 927, y: 771 },
    1.5,
    1.2,
    hex("#9E5E3E"),
    0.8,
    10
  );
}

function applyStorybookVignette(cv: GouacheCanvas): void {
  // Subtle outer-corner-only nocturnal framing (r2 > 0.84 preserves smooth center gradients!)
  const w = cv.w;
  const h = cv.h;
  const d = cv.data;
  const invCx = 1 / (w * 0.5);
  const invCy = 1 / (h * 0.5);
  for (let py = 0; py < h; py++) {
    const ny = (py + 0.5 - h * 0.5) * invCy;
    const ny2 = ny * ny;
    let idx = py * w * 3;
    for (let px = 0; px < w; px++) {
      const nx = (px + 0.5 - w * 0.5) * invCx;
      const r2 = nx * nx * 0.84 + ny2 * 0.92;
      if (r2 > 0.84) {
        const v = clamp((r2 - 0.84) / 1.05, 0, 1);
        const mul = 1 - v * v * 0.24;
        d[idx] = (d[idx] * mul + 0.5) | 0;
        d[idx + 1] = (d[idx + 1] * mul + 0.5) | 0;
        d[idx + 2] = (d[idx + 2] * (mul * 0.98 + 0.02) + 0.5) | 0;
      }
      idx += 3;
    }
  }
}

// ============================================================================
// 2x2 BOX-FILTER DOWNSAMPLE (2048x2048 -> 1024x1024) & SMALLEST-OF-4 PNG ENCODER
// ============================================================================

function downsample2x2(src: Uint8Array, outW: number, outH: number): Uint8Array {
  const dst = new Uint8Array(outW * outH * 3);
  const srcStride = outW * 2 * 3;
  let di = 0;
  for (let y = 0; y < outH; y++) {
    let r0 = y * 2 * srcStride;
    let r1 = r0 + srcStride;
    for (let x = 0; x < outW; x++) {
      const c0 = (src[r0] + src[r0 + 3] + src[r1] + src[r1 + 3] + 2) >> 2;
      const c1 = (src[r0 + 1] + src[r0 + 4] + src[r1 + 1] + src[r1 + 4] + 2) >> 2;
      const c2 = (src[r0 + 2] + src[r0 + 5] + src[r1 + 2] + src[r1 + 5] + 2) >> 2;
      dst[di] = c0;
      dst[di + 1] = c1;
      dst[di + 2] = c2;
      di += 3;
      r0 += 6;
      r1 += 6;
    }
  }
  return dst;
}

function stabilizeGouacheCoherence(rgb: Uint8Array): void {
  // Perceptually smooth gouache palette coherence pass (step 10 in deep nocturnal shadows,
  // step 7 in warm midtones/highlights — ~50,000+ smooth gouache tones with zero visible banding,
  // compressing cleanly into the ~310-335 KB lossless RGB24 PNG sweet spot!)
  const snapDark = new Uint8Array(256);
  const snapMid = new Uint8Array(256);
  for (let v = 0; v < 256; v++) {
    const d10 = Math.round(v / 10) * 10;
    snapDark[v] = d10 > 255 ? 255 : d10;
    const d7 = Math.round(v / 7) * 7;
    snapMid[v] = d7 > 255 ? 255 : d7;
  }
  for (let i = 0; i < rgb.length; i += 3) {
    const r = rgb[i];
    const g = rgb[i + 1];
    const b = rgb[i + 2];
    const lum = (r * 77 + g * 150 + b * 29) >> 8;
    if (lum < 72) {
      rgb[i] = snapDark[r];
      rgb[i + 1] = snapDark[g];
      rgb[i + 2] = snapDark[b];
    } else {
      rgb[i] = snapMid[r];
      rgb[i + 1] = snapMid[g];
      rgb[i + 2] = snapMid[b];
    }
  }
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

function buildFilteredCandidates(rgb: Uint8Array, w: number, h: number): Buffer[] {
  // Evaluates all 6 filter modes (None=0, Sub=1, Up=2, Average=3, Paeth=4, plus Adaptive)
  // in a single pass and returns Adaptive + top uniform filter buffers for zlib level-9 benchmarking.
  const bpp = 3;
  const stride = w * bpp;
  const totalBytes = h * (1 + stride);
  const outAdaptive = Buffer.allocUnsafe(totalBytes);
  const uniformBufs = [
    Buffer.allocUnsafe(totalBytes),
    Buffer.allocUnsafe(totalBytes),
    Buffer.allocUnsafe(totalBytes),
    Buffer.allocUnsafe(totalBytes),
    Buffer.allocUnsafe(totalBytes),
  ];
  const uniformScores = [0, 0, 0, 0, 0];

  for (let y = 0; y < h; y++) {
    const rowIn = y * stride;
    const rowOut = y * (1 + stride);
    uniformBufs[0][rowOut] = 0;
    uniformBufs[1][rowOut] = 1;
    uniformBufs[2][rowOut] = 2;
    uniformBufs[3][rowOut] = 3;
    uniformBufs[4][rowOut] = 4;

    let s0 = 0;
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    let s4 = 0;

    for (let i = 0; i < stride; i++) {
      const x = rgb[rowIn + i];
      const a = i >= bpp ? rgb[rowIn + i - bpp] : 0;
      const b = y > 0 ? rgb[rowIn - stride + i] : 0;
      const c = y > 0 && i >= bpp ? rgb[rowIn - stride + i - bpp] : 0;

      const v0 = x & 0xff;
      const v1 = (x - a) & 0xff;
      const v2 = (x - b) & 0xff;
      const v3 = (x - ((a + b) >> 1)) & 0xff;
      const v4 = (x - paethPredictor(a, b, c)) & 0xff;

      uniformBufs[0][rowOut + 1 + i] = v0;
      uniformBufs[1][rowOut + 1 + i] = v1;
      uniformBufs[2][rowOut + 1 + i] = v2;
      uniformBufs[3][rowOut + 1 + i] = v3;
      uniformBufs[4][rowOut + 1 + i] = v4;

      s0 += v0 < 128 ? v0 : 256 - v0;
      s1 += v1 < 128 ? v1 : 256 - v1;
      s2 += v2 < 128 ? v2 : 256 - v2;
      s3 += v3 < 128 ? v3 : 256 - v3;
      s4 += v4 < 128 ? v4 : 256 - v4;
    }

    uniformScores[0] += s0;
    uniformScores[1] += s1;
    uniformScores[2] += s2;
    uniformScores[3] += s3;
    uniformScores[4] += s4;

    let bestF = 0;
    let bestScore = s0;
    if (s1 < bestScore) {
      bestScore = s1;
      bestF = 1;
    }
    if (s2 < bestScore) {
      bestScore = s2;
      bestF = 2;
    }
    if (s3 < bestScore) {
      bestScore = s3;
      bestF = 3;
    }
    if (s4 < bestScore) {
      bestF = 4;
    }

    outAdaptive[rowOut] = bestF;
    uniformBufs[bestF].copy(outAdaptive, rowOut + 1, rowOut + 1, rowOut + 1 + stride);
  }

  // Pick best uniform filter (from all 5 evaluated modes 0..4) alongside Adaptive for fast 4-way level-9 benchmarking
  const order = [0, 1, 2, 3, 4].sort((fA, fB) => uniformScores[fA] - uniformScores[fB]);
  return [outAdaptive, uniformBufs[order[0]]];
}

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

function crc32(typeBuf: Buffer, dataBuf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < typeBuf.length; i++) {
    c = CRC_TABLE[(c ^ typeBuf[i]) & 0xff] ^ (c >>> 8);
  }
  for (let i = 0; i < dataBuf.length; i++) {
    c = CRC_TABLE[(c ^ dataBuf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const chunk = Buffer.allocUnsafe(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  typeBuf.copy(chunk, 4);
  data.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(typeBuf, data), 8 + data.length);
  return chunk;
}

function encodeSmallestRgbPng(rgb: Uint8Array, width: number, height: number): Buffer {
  if (width !== 1024 || height !== 1024) {
    throw new Error(`Invalid output dimensions: ${width}x${height}`);
  }
  if (rgb.length !== width * height * 3) {
    throw new Error(`Invalid RGB buffer length: ${rgb.length}`);
  }

  const raws = buildFilteredCandidates(rgb, width, height);

  const strategies = [
    zlib.constants.Z_DEFAULT_STRATEGY,
    zlib.constants.Z_FILTERED,
  ];

  let bestIdat: Buffer | null = null;
  for (const raw of raws) {
    for (const strategy of strategies) {
      const compressed = zlib.deflateSync(raw, {
        level: 9,
        memLevel: 9,
        strategy,
      });
      if (bestIdat === null || compressed.length < bestIdat.length) {
        bestIdat = compressed;
      }
    }
  }

  if (!bestIdat) {
    throw new Error("Compression failed");
  }

  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit
  ihdr[9] = 2; // RGB24 colorType = 2
  ihdr[10] = 0; // deflate
  ihdr[11] = 0; // standard filter method
  ihdr[12] = 0; // no interlace

  const png = Buffer.concat([
    sig,
    makePngChunk("IHDR", ihdr),
    makePngChunk("IDAT", bestIdat),
    makePngChunk("IEND", Buffer.alloc(0)),
  ]);

  if (png.length > 1048576) {
    throw new Error(`PNG size ${png.length} exceeds 1,048,576 byte limit`);
  }
  return png;
}

function main(): void {
  const cv = new GouacheCanvas(W, H);

  // 1. Nocturnal timber ramen kitchen, warm back-shelves, wordless noren & glowing chochin lanterns
  drawKitchenBackground(cv);

  // 2. Soft feathered backlit rising steam halo behind the chef & upper arms
  drawBackgroundSteam(cv);

  // 3. Honey-cedar Hinoki counter wood drawn BEFORE lower arm bodies & cauldron!
  drawHinokiCounter(cv);

  // 4. Hero Octopus Master Chef base silhouette + upper/mid arms (Arms 2..6) + lower arm bodies (Arms 1, 7, 8)
  drawOctopusChefBase(cv);
  drawArm2AndTebo(cv);
  drawArm3And4BrothPour(cv);
  drawArm5And6RightPlating(cv);
  drawLowerArmBodiesBeforeCauldron(cv);

  // 5. Seamless muscular collar blend + unobstructed facial details & twisted white hachimaki!
  drawOctopusCollarSeamlessBlend(cv);
  drawOctopusChefDetails(cv);

  // 6. Center-stage Heroic Hammered-Copper Boiling Ramen Cauldron (overlapping lower arm roots seamlessly!)
  //    + visible flickering hearth flames + organic simmering broth + unbroken falling tebo noodle cascade!
  drawHeroCopperCauldron(cv);

  // 7. Foreground counter storytelling: Bowls #1 & #4, Arm 1 pushing curl, Arm 7 soft Bezier cloth,
  //    and Arm 8 overhead butler arch tapping the Brass Counter Service Bell ("Ding!" high-contrast chimes!)
  drawCounterForegroundPayoff(cv);

  // 8. Two warm rim-lit Ghibli multi-Bezier 3/4-back-profile foreground counter diners framing bottom corners
  drawForegroundDiners(cv);

  // 9. Subtle outer-corner nocturnal hearth vignette
  applyStorybookVignette(cv);

  // 10. 2x2 box-filter supersampled downsample (2048x2048 -> 1024x1024), perceptually invisible coherence snap,
  //     & multi-filter lossless RGB24 PNG encoding (targeting 180-340 KB)
  const rgb1024 = downsample2x2(cv.data, OUT_W, OUT_H);
  stabilizeGouacheCoherence(rgb1024);
  const png = encodeSmallestRgbPng(rgb1024, OUT_W, OUT_H);

  const outPath = process.env.OUTPUT_PATH || "/output/entry.png";
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

main();
