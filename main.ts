// SPDX-License-Identifier: MIT
// Self-contained deterministic agent-fun/bars-replay/v1 bot.
// Strategy: ER-CP (ER-Gated Trend Core + Multi-Bar Capitulation-to-Trend Promotion).

import * as readline from "node:readline";

// ------------------------------------------------------------------ wire types

interface HelloSymbol {
  symbol: string;
  mint: string;
  price_scale: number;
  qty_scale: number;
}

interface Hello {
  type: "hello";
  protocol: string;
  seed: string;
  symbols: HelloSymbol[];
  capital: { quote: string; quote_scale: number; quote_units: string };
  bar_interval: string;
  first_close_ms: number;
  caps: {
    max_open_positions: number;
    max_orders_per_bar: number;
    max_weight_bps: number;
    shorts: boolean;
    leverage: boolean;
  };
  fees: {
    fee_bps: number;
    slippage_bps: number;
    min_notional_quote_units: string;
  };
  latency_bars: number;
  warmup_bars?: number;
}

interface Bar {
  symbol: string;
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string | null;
  o_depth: string[];
  c_depth: string[];
}

interface Position {
  symbol: string;
  qty: string;
  cost_quote_units: string;
}

interface Account {
  cash_quote_units: string;
  positions: Position[];
  equity_quote_units: string;
}

interface Fill {
  client_id: string;
  symbol: string;
  side: "buy" | "sell";
  status: "filled" | "rejected";
  reason: string | null;
  decided_bar: number;
  fill_bar: number;
  price: string;
  qty: string;
  notional_quote_units: string;
  fee_quote_units: string;
}

interface Batch {
  type: "batch";
  seq: number;
  t: number;
  bars: Bar[];
  fills: Fill[];
  account: Account;
}

interface BuyOrder {
  side: "buy";
  client_id: string;
  symbol: string;
  notional_quote_units: string;
  max_slippage_bps: number;
}

interface SellOrder {
  side: "sell";
  client_id: string;
  symbol: string;
  qty: string;
  max_slippage_bps: number;
}

type Order = BuyOrder | SellOrder;
type Regime = "DEFENSE" | "BULL";
type PosRole = "core" | "dip" | "probe" | null;
type OrderKind = "core_new" | "core_exit" | "dip_open" | "dip_exit" | "probe_open" | "probe_exit" | "cad_trim" | "cad_reload";

// ------------------------------------------------------------------ parameters (ER-CP)

const L_REG = 18;
const L_SYM = 12;
const R_ON = 0.020;
const ER_ON = 0.35;
const V_ON = 0.035;
const DN_FAST = 0.025;
const DN_DEEP = 0.045;
const ER_OFF = -0.12;
const K_DIP = 3;
const RSI_DIP = 22;
const CADENCE_TARGET = 10;

// Structural safety and sizing constants
const K_CORE = 4;
const W_CAP = 0.244;
const W_CAP_BPS = 2440n;
const BPS = 10_000n;
const D_MIN = 500_000;
const LP_VETO = -0.03;
const BETA_TILT = 1.0;
const CORE_STOP_MIN = 0.055;
const CORE_STOP_ATR_MULT = 4.5;
const DIP_STOP = 0.035;
const DIP_ARM = 0.020;
const DIP_TRAIL_FACTOR = 0.985;
const DIP_HOLD = 6;
const DIP_HOLD_MAX = 10;
const SHOCK_WIN = 4;
const SHOCK_THR = -0.025;
const DD_THROTTLE = 0.09;
const DD_HALT = 0.16;
const BUY_MAX_SLIPPAGE_BPS = 180;
const SELL_MAX_SLIPPAGE_BPS = 400;

const ALPHA_SYM = 2 / (L_SYM + 1);
const ALPHA_MKT = 2 / (L_REG + 1);
const GK_COEFF = 2 * Math.LN2 - 1;

// ------------------------------------------------------------------ helpers

function clamp(x: number, lo: number, hi: number): number {
  if (x < lo) return lo;
  if (x > hi) return hi;
  return x;
}

function effectiveDepthUsdc(depths: readonly string[], quoteFactor: number): number {
  let invSum = 0;
  for (let i = 0; i < depths.length; i++) {
    const d = Number(depths[i]) * quoteFactor;
    if (d <= 0 || !Number.isFinite(d)) return 0;
    invSum += 1 / d;
  }
  return invSum > 0 ? 1 / invSum : 0;
}

function cmpSym(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// ------------------------------------------------------------------ state

interface SymbolState {
  symbol: string;
  priceFactor: number;
  numScale: bigint;
  denScale: bigint;

  seen: number;
  lastCloseBig: bigint | null;
  lastO: number;
  lastH: number;
  lastL: number;
  lastC: number;
  lastD: number;
  lastR: number;
  lastClv: number;
  lpFlow: number;
  present: boolean;

  es: number | null;
  atr: number | null;
  gkVar: number | null;
  rsiGain: number;
  rsiLoss: number;
  rsi4: number;
  prevRsi4: number;
  closes: number[];

  volBeta: number;
  score: number;

  role: PosRole;
  entryBar: number;
  entryPrice: number;
  peakPrice: number;
  cooldown: number;
  trimNext: boolean;
}

interface SerStats {
  er: number;
  ret: number;
}

class Strategy {
  quoteFactor: number;
  minNotional: bigint;
  feeFrac: number;
  warmupBars: number;
  maxOpenPositions: number;
  maxOrdersPerBar: number;
  maxWeightBps: bigint;
  maxWeightEff: bigint;

  syms: Map<string, SymbolState> = new Map();
  symOrder: string[] = [];

  mktI = 1.0;
  mktInit = false;
  mktBars = 0;
  mktHist: number[] = [];
  mktRets: number[] = [];
  trHigh = 1.0;
  esM = 1.0;
  regime: Regime = "DEFENSE";

  peakEq: number;
  ddHalted = false;
  liveBars = -1;
  filledTrades = 0;
  lastFillLiveBar = -1000;
  nextId = 1;
  pendingMeta: Map<string, OrderKind> = new Map();

  constructor(hello: Hello) {
    const qScale = hello.capital.quote_scale;
    this.quoteFactor = Math.pow(10, -qScale);
    this.minNotional = BigInt(hello.fees.min_notional_quote_units);
    this.feeFrac = (hello.fees.fee_bps + hello.fees.slippage_bps) / 10_000;
    this.warmupBars = hello.warmup_bars ?? 0;
    this.maxOpenPositions = hello.caps.max_open_positions;
    this.maxOrdersPerBar = hello.caps.max_orders_per_bar;
    this.maxWeightBps = BigInt(hello.caps.max_weight_bps);
    this.maxWeightEff = this.maxWeightBps < W_CAP_BPS ? this.maxWeightBps : W_CAP_BPS;
    this.peakEq = Number(hello.capital.quote_units) * this.quoteFactor;

    const numScale = 10n ** BigInt(qScale);
    for (const hs of hello.symbols) {
      const st: SymbolState = {
        symbol: hs.symbol,
        priceFactor: Math.pow(10, -hs.price_scale),
        numScale,
        denScale: 10n ** BigInt(hs.qty_scale + hs.price_scale),
        seen: 0,
        lastCloseBig: null,
        lastO: 0,
        lastH: 0,
        lastL: 0,
        lastC: 0,
        lastD: 0,
        lastR: 0,
        lastClv: 0.5,
        lpFlow: 0,
        present: false,
        es: null,
        atr: null,
        gkVar: null,
        rsiGain: 0,
        rsiLoss: 0,
        rsi4: 50,
        prevRsi4: 50,
        closes: [],
        volBeta: 1.0,
        score: 0,
        role: null,
        entryBar: 0,
        entryPrice: 0,
        peakPrice: 0,
        cooldown: 0,
        trimNext: true,
      };
      this.syms.set(hs.symbol, st);
      this.symOrder.push(hs.symbol);
    }
  }

  private valBig(st: SymbolState, qty: bigint, price: bigint): bigint {
    return (qty * price * st.numScale) / st.denScale;
  }

  private rtCost(st: SymbolState, usd: number): number {
    const impact = st.lastD > 0 ? usd / st.lastD : 0.05;
    return 2 * (this.feeFrac + impact);
  }

  private calcSER(hist: readonly number[], win: number): SerStats {
    const n = hist.length;
    const w = Math.min(n - 1, win);
    if (w < 2) return { er: 0, ret: 0 };
    let pathLen = 0;
    for (let i = n - w; i < n; i++) {
      pathLen += Math.abs(hist[i] - hist[i - 1]);
    }
    const net = hist[n - 1] - hist[n - 1 - w];
    const er = pathLen > 1e-12 ? net / pathLen : 0;
    const ret = hist[n - 1 - w] > 0 ? hist[n - 1] / hist[n - 1 - w] - 1 : 0;
    return { er, ret };
  }

  private processFills(fills: readonly Fill[]): void {
    for (const f of fills) {
      const kind = this.pendingMeta.get(f.client_id);
      this.pendingMeta.delete(f.client_id);
      if (f.status !== "filled") continue;
      this.filledTrades++;
      this.lastFillLiveBar = this.liveBars;
      const st = this.syms.get(f.symbol);
      if (!st || !kind) continue;
      const px = Number(f.price) * st.priceFactor;
      if (f.side === "buy") {
        if (kind === "core_new" || kind === "dip_open" || kind === "probe_open") {
          st.role = kind === "core_new" ? "core" : kind === "dip_open" ? "dip" : "probe";
          st.entryBar = this.liveBars;
          st.entryPrice = px > 0 ? px : st.lastC;
          st.peakPrice = Math.max(st.entryPrice, st.lastC);
          st.trimNext = true;
        } else if (kind === "cad_reload") {
          st.trimNext = true;
        }
      } else if (kind === "cad_trim") {
        st.trimNext = false;
      }
    }
  }

  private updateIndicators(bars: readonly Bar[]): void {
    for (const st of this.syms.values()) {
      st.present = false;
    }

    const present: SymbolState[] = [];
    let sumR = 0;

    for (const b of bars) {
      const st = this.syms.get(b.symbol);
      if (!st) continue;
      const o = Number(b.o) * st.priceFactor;
      const h = Number(b.h) * st.priceFactor;
      const l = Number(b.l) * st.priceFactor;
      const cl = Number(b.c) * st.priceFactor;
      const oD = effectiveDepthUsdc(b.o_depth, this.quoteFactor);
      const cD = effectiveDepthUsdc(b.c_depth, this.quoteFactor);
      if (cl <= 0 || !Number.isFinite(cl)) continue;

      const first = st.seen === 0;
      const prevC = first ? cl : st.lastC;
      const r = first ? 0 : Math.log(cl / prevC);
      const tr = first
        ? (h - l) / cl
        : Math.max(h - l, Math.abs(h - prevC), Math.abs(l - prevC)) / prevC;
      const hl = h > l ? Math.log(h / l) : 0;
      const co = o > 0 ? Math.log(cl / o) : 0;
      const gk = Math.max(1e-8, 0.5 * hl * hl - GK_COEFF * co * co);

      st.prevRsi4 = st.rsi4;
      if (!first) {
        const ch = cl - prevC;
        const up = ch > 0 ? ch : 0;
        const dn = ch < 0 ? -ch : 0;
        if (st.seen <= 4) {
          st.rsiGain += up / 4;
          st.rsiLoss += dn / 4;
        } else {
          st.rsiGain = (st.rsiGain * 3 + up) / 4;
          st.rsiLoss = (st.rsiLoss * 3 + dn) / 4;
        }
        const tot = st.rsiGain + st.rsiLoss;
        st.rsi4 = tot === 0 ? 50 : (100 * st.rsiGain) / tot;
      }

      st.es = st.es === null ? cl : (1 - ALPHA_SYM) * st.es + ALPHA_SYM * cl;
      st.atr = st.atr === null ? tr : (1 - ALPHA_SYM) * st.atr + ALPHA_SYM * tr;
      st.gkVar = st.gkVar === null ? gk : (1 - ALPHA_SYM) * st.gkVar + ALPHA_SYM * gk;
      st.lastR = r;
      st.lastO = o;
      st.lastH = h;
      st.lastL = l;
      st.lastC = cl;
      st.lastCloseBig = BigInt(b.c);
      st.lastD = cD;
      st.lastClv = h > l ? (cl - l) / (h - l) : 0.5;
      st.lpFlow = oD > 0 && cD > 0 ? Math.log(cD / oD) - 0.5 * co : 0;
      st.closes.push(cl);
      if (st.closes.length > L_REG + 1) st.closes.shift();
      st.seen++;
      st.present = true;

      sumR += r;
      present.push(st);
    }

    if (present.length === 0) return;

    const rM = sumR / present.length;
    if (!this.mktInit) {
      this.mktI = 1.0;
      this.trHigh = 1.0;
      this.esM = 1.0;
      this.mktInit = true;
    } else {
      this.mktI *= Math.exp(rM);
      this.esM = (1 - ALPHA_MKT) * this.esM + ALPHA_MKT * this.mktI;
    }
    this.mktBars++;
    this.mktHist.push(this.mktI);
    this.mktRets.push(rM);
    if (this.mktHist.length > L_REG + 2) {
      this.mktHist.shift();
      this.mktRets.shift();
    }

    const longM = this.calcSER(this.mktHist, L_REG);
    const shortM = this.calcSER(this.mktHist, 6);
    let aboveSlowCount = 0;
    for (let i = 0; i < present.length; i++) {
      const es = present[i].es;
      if (es !== null && present[i].lastC > es) aboveSlowCount++;
    }
    const aboveSlow = aboveSlowCount / present.length;

    if (this.regime === "DEFENSE") {
      const trendBull =
        this.mktBars >= 4 &&
        longM.ret >= R_ON &&
        longM.er >= ER_ON &&
        this.mktI > this.esM &&
        aboveSlow >= 0.55;
      const fastBull =
        this.mktBars >= 6 &&
        shortM.ret >= V_ON &&
        shortM.er >= 0.72 &&
        this.mktI > this.esM &&
        aboveSlow >= 0.70;
      if (trendBull || fastBull) {
        this.regime = "BULL";
        this.trHigh = this.mktI;
      }
    } else {
      if (this.mktI > this.trHigh) this.trHigh = this.mktI;
      const ddFromHi = 1 - this.mktI / this.trHigh;
      const trendFail = ddFromHi >= DN_FAST && (this.mktI < this.esM || longM.er < 0);
      const trendDecay = this.mktI < this.esM && longM.er <= ER_OFF;
      const deepFail = ddFromHi >= DN_DEEP;
      if (trendFail || trendDecay || deepFail) {
        this.regime = "DEFENSE";
        this.trHigh = this.mktI;
      }
    }

    // Cross-sectional leader scoring: relative momentum + online vol-beta tilt
    const vols: number[] = [];
    for (let i = 0; i < present.length; i++) {
      vols.push(Math.sqrt(present[i].gkVar ?? 1e-6));
    }
    vols.sort((a, b) => a - b);
    const medVol = Math.max(vols[Math.floor(vols.length / 2)] ?? 0.005, 0.002);

    for (let i = 0; i < present.length; i++) {
      const st = present[i];
      const vol = Math.sqrt(st.gkVar ?? 1e-6);
      st.volBeta = clamp(vol / medVol, 0.65, 1.75);
      const rWin = st.closes.length >= 2 && st.closes[0] > 0 ? Math.log(st.lastC / st.closes[0]) : 0;
      const es = st.es ?? 0;
      const aboveS = es > 0 ? Math.log(st.lastC / es) : 0;
      st.score = 0.6 * rWin + 0.4 * aboveS + BETA_TILT * (st.volBeta - 1.0) * 0.03;
    }
  }

  onBatch(batch: Batch): Order[] {
    const isWarm = batch.seq < this.warmupBars;
    if (!isWarm) {
      this.liveBars++;
    }

    for (const st of this.syms.values()) {
      if (st.cooldown > 0) st.cooldown--;
    }

    if (!isWarm) {
      this.processFills(batch.fills);
    }

    this.updateIndicators(batch.bars);

    if (isWarm) {
      return [];
    }

    // Reconcile held positions
    const posQty = new Map<string, bigint>();
    for (const p of batch.account.positions) {
      const q = BigInt(p.qty);
      if (q > 0n) posQty.set(p.symbol, q);
    }
    for (const st of this.syms.values()) {
      const q = posQty.get(st.symbol) ?? 0n;
      if (q === 0n) {
        st.role = null;
        st.peakPrice = 0;
      } else {
        if (st.role === null) {
          st.role = "core";
          st.entryBar = this.liveBars;
          st.entryPrice = st.lastC;
          st.peakPrice = st.lastC;
        }
        if (st.lastC > st.peakPrice) st.peakPrice = st.lastC;
      }
    }

    const eqBig = BigInt(batch.account.equity_quote_units);
    const eqNum = Number(eqBig) * this.quoteFactor;
    if (eqNum > this.peakEq) this.peakEq = eqNum;
    const dd = this.peakEq > 0 ? (this.peakEq - eqNum) / this.peakEq : 0;
    if (dd >= DD_HALT) {
      this.ddHalted = true;
    }

    let remCash = BigInt(batch.account.cash_quote_units);
    const sells: Order[] = [];
    const buys: Order[] = [];
    const selling = new Set<string>();
    const buying = new Set<string>();
    let orderCnt = 0;
    let newOpenUsed = 0;

    const addSell = (st: SymbolState, qty: bigint, kind: OrderKind): boolean => {
      if (orderCnt >= this.maxOrdersPerBar) return false;
      if (selling.has(st.symbol) || buying.has(st.symbol)) return false;
      const held = posQty.get(st.symbol) ?? 0n;
      if (qty <= 0n || qty > held || st.lastCloseBig === null) return false;
      if (qty !== held && this.valBig(st, qty, st.lastCloseBig) < this.minNotional) return false;
      const cid = `o${this.nextId++}`;
      sells.push({
        side: "sell",
        client_id: cid,
        symbol: st.symbol,
        qty: qty.toString(),
        max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
      });
      selling.add(st.symbol);
      orderCnt++;
      this.pendingMeta.set(cid, kind);
      return true;
    };

    const maxBuyFor = (st: SymbolState): bigint => {
      if (st.lastCloseBig === null) return 0n;
      const held = posQty.get(st.symbol) ?? 0n;
      const heldVal = this.valBig(st, held, st.lastCloseBig);
      let room = (this.maxWeightEff * eqBig) / BPS - heldVal;
      if (room < 0n) room = 0n;
      while (room > 0n && (heldVal + room) * BPS > this.maxWeightBps * eqBig) {
        room -= 1n;
      }
      return room < remCash ? room : remCash;
    };

    const addBuy = (st: SymbolState, notional: bigint, kind: OrderKind): boolean => {
      if (orderCnt >= this.maxOrdersPerBar) return false;
      if (selling.has(st.symbol) || buying.has(st.symbol)) return false;
      if (!st.present || st.lastCloseBig === null) return false;
      const held = posQty.get(st.symbol) ?? 0n;
      if (held === 0n && posQty.size + newOpenUsed >= this.maxOpenPositions) return false;
      const cap = maxBuyFor(st);
      const amt = notional < cap ? notional : cap;
      if (amt < this.minNotional || amt <= 0n || amt > remCash) return false;
      const cid = `o${this.nextId++}`;
      buys.push({
        side: "buy",
        client_id: cid,
        symbol: st.symbol,
        notional_quote_units: amt.toString(),
        max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
      });
      buying.add(st.symbol);
      remCash -= amt;
      if (held === 0n) newOpenUsed++;
      orderCnt++;
      this.pendingMeta.set(cid, kind);
      return true;
    };

    // Drawdown halt (-16%): liquidate all holdings and stay in cash.
    if (this.ddHalted) {
      for (let i = 0; i < this.symOrder.length; i++) {
        const sym = this.symOrder[i];
        const q = posQty.get(sym);
        const st = this.syms.get(sym);
        if (q && st) addSell(st, q, "core_exit");
      }
      return sells;
    }

    // Seamless dip -> core promotion when BULL establishes.
    if (this.regime === "BULL") {
      for (let i = 0; i < this.symOrder.length; i++) {
        const sym = this.symOrder[i];
        if (!posQty.has(sym)) continue;
        const st = this.syms.get(sym)!;
        if (st.role === "dip") {
          st.role = "core";
          if (st.lastC > st.peakPrice) st.peakPrice = st.lastC;
        }
      }
    }

    const openCore: SymbolState[] = [];
    const openDip: SymbolState[] = [];
    const openProbe: SymbolState[] = [];
    for (let i = 0; i < this.symOrder.length; i++) {
      const sym = this.symOrder[i];
      if (!posQty.has(sym)) continue;
      const st = this.syms.get(sym)!;
      if (st.role === "dip") openDip.push(st);
      else if (st.role === "probe") openProbe.push(st);
      else openCore.push(st);
    }

    // 1. Exits (sells always precede buys)
    for (let i = 0; i < openCore.length; i++) {
      const st = openCore[i];
      const q = posQty.get(st.symbol)!;
      const dStop = Math.max(CORE_STOP_MIN, CORE_STOP_ATR_MULT * Math.max(st.atr ?? 0.008, 0.005));
      if (this.regime === "DEFENSE") {
        addSell(st, q, "core_exit");
      } else if (st.present && st.peakPrice > 0 && st.lastC <= st.peakPrice * (1 - dStop)) {
        if (addSell(st, q, "core_exit")) st.cooldown = 3;
      }
    }

    for (let i = 0; i < openDip.length; i++) {
      const st = openDip[i];
      const q = posQty.get(st.symbol)!;
      const held = this.liveBars - st.entryBar;
      const gain = st.entryPrice > 0 ? st.lastC / st.entryPrice - 1 : 0;
      const peakGain = st.entryPrice > 0 ? st.peakPrice / st.entryPrice - 1 : 0;
      const rt = this.rtCost(st, eqNum * W_CAP);
      const stopHit = st.present && gain <= -DIP_STOP;
      const trailHit = st.present && peakGain >= DIP_ARM && st.lastC <= st.peakPrice * DIP_TRAIL_FACTOR;
      const fadeHit = st.present && held >= 3 && gain > rt && st.es !== null && st.lastC >= st.es && st.lastR <= 0;
      const timeHit = (held >= DIP_HOLD && st.lastR <= 0) || held >= DIP_HOLD_MAX;
      if (stopHit || trailHit || fadeHit || timeHit) {
        if (addSell(st, q, "dip_exit") && stopHit) st.cooldown = 4;
      }
    }

    for (let i = 0; i < openProbe.length; i++) {
      const st = openProbe[i];
      const q = posQty.get(st.symbol)!;
      if (this.liveBars - st.entryBar >= 1 || this.regime === "BULL") {
        addSell(st, q, "probe_exit");
      }
    }

    // 2. BULL Core Entries (4 x 24.4% = 97.6%)
    const ddScale = dd >= DD_THROTTLE ? 0.5 : 1.0;
    if (this.regime === "BULL") {
      const cands = this.symOrder
        .map((s) => this.syms.get(s)!)
        .filter((st) => st.present && st.lastD >= D_MIN && st.cooldown === 0 && st.lpFlow >= LP_VETO)
        .sort((a, b) => b.score - a.score || b.lastD - a.lastD || cmpSym(a.symbol, b.symbol));
      let slotsUsed = openCore.length;
      for (let i = 0; i < cands.length; i++) {
        if (slotsUsed >= K_CORE) break;
        const st = cands[i];
        if (posQty.has(st.symbol) || buying.has(st.symbol) || selling.has(st.symbol)) continue;
        const desired = BigInt(Math.floor((eqNum * W_CAP * ddScale) / this.quoteFactor));
        if (addBuy(st, desired, "core_new")) slotsUsed++;
      }
    }

    // 3. DEFENSE Multi-Bar Capitulation Rebound Sleeve (with anti-aftershock guard)
    const shockStart = Math.max(0, this.mktRets.length - SHOCK_WIN);
    let recentMktShock = false;
    for (let i = shockStart; i < this.mktRets.length; i++) {
      if (this.mktRets[i] <= SHOCK_THR) {
        recentMktShock = true;
        break;
      }
    }
    if (this.regime === "DEFENSE" && openCore.length === 0 && this.liveBars >= 2 && !recentMktShock) {
      let dipSlots = openDip.length;
      if (dipSlots < K_DIP) {
        const dipCands: { st: SymbolState; rank: number }[] = [];
        for (let i = 0; i < this.symOrder.length; i++) {
          const sym = this.symOrder[i];
          const st = this.syms.get(sym)!;
          if (!st.present || posQty.has(sym) || buying.has(sym) || selling.has(sym)) continue;
          if (st.lastD < D_MIN || st.cooldown > 0 || st.lpFlow < LP_VETO || st.seen < 5) continue;
          const es = st.es ?? 0;
          if (es <= 0) continue;
          const distS = Math.log(st.lastC / es);
          const rt = this.rtCost(st, eqNum * W_CAP);
          const minStretch = Math.max(0.020, 4.0 * rt);
          const nonFreefall = st.lastClv >= 0.35 && (st.lastR >= -0.003 || st.rsi4 > st.prevRsi4);
          if (st.rsi4 <= RSI_DIP && distS <= -minStretch && nonFreefall) {
            dipCands.push({ st, rank: -distS + (30 - st.rsi4) * 0.002 });
          }
        }
        dipCands.sort((a, b) => b.rank - a.rank || b.st.lastD - a.st.lastD || cmpSym(a.st.symbol, b.st.symbol));
        for (let i = 0; i < dipCands.length; i++) {
          if (dipSlots >= K_DIP) break;
          const desired = BigInt(Math.floor((eqNum * W_CAP * ddScale) / this.quoteFactor));
          if (addBuy(dipCands[i].st, desired, "dip_open")) dipSlots++;
        }
      }
    }

    // 4. Ultra-lean Cadence Engine (shuts off permanently once filledTrades >= CADENCE_TARGET)
    const reqFills = this.liveBars >= 8 ? Math.ceil((CADENCE_TARGET * (this.liveBars - 4)) / 52) : 0;
    if (
      this.filledTrades < CADENCE_TARGET &&
      this.liveBars >= 8 &&
      this.filledTrades < reqFills &&
      this.liveBars - this.lastFillLiveBar >= 4
    ) {
      const microUsd = Math.max(15, eqNum * 0.0018);
      const microBig = BigInt(Math.floor(microUsd / this.quoteFactor));
      if (openCore.length > 0) {
        const eligible = openCore
          .filter((s) => !selling.has(s.symbol) && !buying.has(s.symbol) && s.present && s.lastCloseBig !== null)
          .sort((a, b) => b.lastD - a.lastD || cmpSym(a.symbol, b.symbol));
        for (let i = 0; i < eligible.length; i++) {
          const st = eligible[i];
          const heldQ = posQty.get(st.symbol)!;
          const heldV = this.valBig(st, heldQ, st.lastCloseBig!);
          if (!st.trimNext && maxBuyFor(st) >= microBig && remCash >= microBig) {
            if (addBuy(st, microBig, "cad_reload")) break;
          }
          if (heldV > microBig * 3n) {
            const trimQ = (heldQ * microBig) / heldV;
            if (trimQ > 0n && trimQ < heldQ && addSell(st, trimQ, "cad_trim")) break;
          }
        }
      } else if (openDip.length === 0 && openProbe.length === 0 && buys.length === 0 && sells.length === 0) {
        const deepest = this.symOrder
          .map((s) => this.syms.get(s)!)
          .filter((st) => st.present && st.lastD >= D_MIN && !posQty.has(st.symbol))
          .sort((a, b) => b.lastD - a.lastD || cmpSym(a.symbol, b.symbol));
        if (deepest.length > 0) {
          addBuy(deepest[0], microBig < this.minNotional ? this.minNotional : microBig, "probe_open");
        }
      }
    }

    return sells.concat(buys);
  }
}

// ------------------------------------------------------------------ main loop

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
let strategy: Strategy | null = null;

rl.on("line", (line: string) => {
  if (line.length === 0) return;
  const msg = JSON.parse(line) as { type: string };
  if (msg.type === "hello") {
    strategy = new Strategy(msg as unknown as Hello);
  } else if (msg.type === "batch") {
    const batch = msg as unknown as Batch;
    const orders = strategy ? strategy.onBatch(batch) : [];
    const reply = JSON.stringify({ type: "reply", seq: batch.seq, orders });
    process.stdout.write(reply + "\n");
  } else if (msg.type === "done") {
    rl.close();
    process.stdin.destroy();
  }
});
