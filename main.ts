import { createInterface } from "node:readline";

interface HelloSymbol {
  symbol: string;
  mint: string;
  price_scale: number;
  qty_scale: number;
}

interface HelloMsg {
  type: "hello";
  protocol: string;
  seed: string;
  symbols: HelloSymbol[];
  capital: {
    quote: string;
    quote_scale: number;
    quote_units: string;
  };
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

interface WireBar {
  symbol: string;
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  o_depth: string[];
  c_depth: string[];
}

interface WireFill {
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

interface WirePosition {
  symbol: string;
  qty: string;
  cost_quote_units: string;
}

interface WireAccount {
  cash_quote_units: string;
  positions: WirePosition[];
  equity_quote_units: string;
}

interface BatchMsg {
  type: "batch";
  seq: number;
  t: number;
  bars: WireBar[];
  fills: WireFill[];
  account: WireAccount;
}

interface DoneMsg {
  type: "done";
  seq: number;
  reason: string;
  account: WireAccount;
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

type WireOrder = BuyOrder | SellOrder;
type PosTag = "LEADER" | "DIP" | "PACE";
type Regime = "BULL" | "DEFENSIVE";

interface SymState {
  symbol: string;
  priceScale: number;
  qtyScale: number;
  priceDiv: number;
  qtyDiv: number;
  valNum: bigint;
  valDen: bigint;
  closes: number[];
  invariants: number[];
  obsBars: number;
  observed: boolean;
  emaVar: number;
  sigmaP: number;
  emaFast: number;
  emaSlow: number;
  ema12: number;
  emaCov: number;
  emaAnchorVar: number;
  emaResVar: number;
  betaObs: number;
  beta: number;
  sigmaRes: number;
  dipCooldown: number;
  lastRet: number;
  lastOpen: number;
  lastHigh: number;
  lastLow: number;
  lastClose: number;
  prevObsLow: number;
  prevObsClose: number;
  lastCloseBig: bigint | null;
  lastOpenBig: bigint | null;
  lastDepth: number;
  lastDepth0: number;
  lastHopCount: number;
  lastDepthRecipSum: number;
  lastInvariant: number;
}

interface PosMeta {
  tag: PosTag;
  entryPx: number;
  entryInv: number;
  peakRet: number;
  barsHeld: number;
}

interface BotState {
  quoteScale: number;
  quoteDiv: number;
  feeBps: number;
  slippageBps: number;
  warmupBars: number;
  maxOpenPositions: number;
  maxOrdersPerBar: number;
  maxWeightBps: bigint;
  hardWeightCapBps: bigint;
  minNotionalBig: bigint;
  minFloorBig: bigint;
  universe: string[];
  syms: Map<string, SymState>;
  anchorSymbol: string | null;
  regime: Regime;
  bullEntryBasket: number;
  bullPeakBasket: number;
  basketIndex: number;
  basketHist: number[];
  basketRets: number[];
  posMeta: Map<string, PosMeta>;
  pendingBuyTag: Map<string, PosTag>;
  liveBars: number;
  filledTrades: number;
  lastOrderLiveBar: number;
}

const INIT_VOL = 0.008;
const ALPHA_FAST = 2 / (5 + 1);
const ALPHA_12 = 2 / (12 + 1);
const ALPHA_SLOW = 2 / (18 + 1);
const ALPHA_24 = 2 / (24 + 1);
const BUY_MAX_SLIPPAGE_BPS = 250;
const SELL_MAX_SLIPPAGE_BPS = 500;
const LEADER_TARGET_BPS = 2440n;
const LEADER_TOPUP_FLOOR_BPS = 2000;
const DIP_TARGET_BPS = 2420n;
const DIP_BASE_SLOTS = 2;
const DIP_BROAD_SLOTS = 4;
const MIN_POOL_DEPTH_RAW = 1.0e12;
const PACE_ORDER_NOTIONAL = 2_500_000n;

function clip(x: number, lo: number, hi: number): number {
  return x < lo ? lo : x > hi ? hi : x;
}

function minBig(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

function medianOf(vals: number[]): number {
  if (vals.length === 0) return 0;
  const sorted = vals.slice().sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return (sorted.length & 1) === 1 ? sorted[mid] : 0.5 * (sorted[mid - 1] + sorted[mid]);
}

function valueBig(sym: SymState, qtyBig: bigint, priceBig: bigint | null): bigint {
  if (priceBig === null || qtyBig <= 0n) return 0n;
  return (qtyBig * priceBig * sym.valNum) / sym.valDen;
}

function qtyForValueFloor(sym: SymState, targetValBig: bigint, priceBig: bigint): bigint {
  const num = targetValBig * sym.valDen;
  const den = priceBig * sym.valNum;
  if (den <= 0n) return 0n;
  return (num + den - 1n) / den;
}

function calcCRT(st: BotState, sym: SymState, notionalMicroUsdc: number): number {
  const fixedRt = (2 * (st.feeBps + st.slippageBps)) / 10000;
  const impactRt = 2 * notionalMicroUsdc * sym.lastDepthRecipSum;
  return fixedRt + impactRt;
}

function initBotState(hello: HelloMsg): BotState {
  const quoteScale = hello.capital.quote_scale;
  const quoteNum = 10n ** BigInt(quoteScale);
  const syms = new Map<string, SymState>();
  const universe: string[] = [];

  for (let i = 0; i < hello.symbols.length; i++) {
    const hs = hello.symbols[i];
    universe.push(hs.symbol);
    syms.set(hs.symbol, {
      symbol: hs.symbol,
      priceScale: hs.price_scale,
      qtyScale: hs.qty_scale,
      priceDiv: 10 ** hs.price_scale,
      qtyDiv: 10 ** hs.qty_scale,
      valNum: quoteNum,
      valDen: 10n ** BigInt(hs.qty_scale + hs.price_scale),
      closes: [],
      invariants: [],
      obsBars: 0,
      observed: false,
      emaVar: INIT_VOL * INIT_VOL,
      sigmaP: INIT_VOL + 1e-4,
      emaFast: 0,
      emaSlow: 0,
      ema12: 0,
      emaCov: 0,
      emaAnchorVar: INIT_VOL * INIT_VOL,
      emaResVar: INIT_VOL * INIT_VOL,
      betaObs: 0,
      beta: 1.0,
      sigmaRes: INIT_VOL + 1e-4,
      dipCooldown: 0,
      lastRet: 0,
      lastOpen: 0,
      lastHigh: 0,
      lastLow: 0,
      lastClose: 0,
      prevObsLow: 0,
      prevObsClose: 0,
      lastCloseBig: null,
      lastOpenBig: null,
      lastDepth: 0,
      lastDepth0: 0,
      lastHopCount: 1,
      lastDepthRecipSum: 0,
      lastInvariant: 0,
    });
  }

  const maxWeightBps = BigInt(hello.caps.max_weight_bps);
  const hardCap = LEADER_TARGET_BPS < maxWeightBps ? LEADER_TARGET_BPS : maxWeightBps;
  const minNotionalBig = BigInt(hello.fees.min_notional_quote_units);
  const minFloorBig = minNotionalBig < 1_500_000n ? 1_500_000n : minNotionalBig;

  return {
    quoteScale,
    quoteDiv: 10 ** quoteScale,
    feeBps: hello.fees.fee_bps,
    slippageBps: hello.fees.slippage_bps,
    warmupBars: hello.warmup_bars ?? 0,
    maxOpenPositions: hello.caps.max_open_positions,
    maxOrdersPerBar: hello.caps.max_orders_per_bar,
    maxWeightBps,
    hardWeightCapBps: hardCap,
    minNotionalBig,
    minFloorBig,
    universe,
    syms,
    anchorSymbol: null,
    regime: "DEFENSIVE",
    bullEntryBasket: 1.0,
    bullPeakBasket: 1.0,
    basketIndex: 1.0,
    basketHist: [1.0],
    basketRets: [],
    posMeta: new Map<string, PosMeta>(),
    pendingBuyTag: new Map<string, PosTag>(),
    liveBars: 0,
    filledTrades: 0,
    lastOrderLiveBar: 0,
  };
}

function onBatch(st: BotState, batch: BatchMsg): WireOrder[] {
  const present = new Map<string, WireBar>();
  let best1HopSym: string | null = null;
  let best1HopDepth = -1;
  let bestAnySym: string | null = null;
  let bestAnyDepth = -1;

  for (let i = 0; i < batch.bars.length; i++) {
    const bar = batch.bars[i];
    if (!st.syms.has(bar.symbol)) continue;
    present.set(bar.symbol, bar);

    let dMin = Infinity;
    for (let j = 0; j < bar.c_depth.length; j++) {
      const dVal = Number(bar.c_depth[j]);
      if (dVal < dMin) dMin = dVal;
    }
    if (bar.c_depth.length === 1) {
      const d0 = Number(bar.c_depth[0]);
      if (
        d0 > best1HopDepth ||
        (d0 === best1HopDepth && best1HopSym !== null && bar.symbol < best1HopSym)
      ) {
        best1HopDepth = d0;
        best1HopSym = bar.symbol;
      }
    }
    if (
      dMin > bestAnyDepth ||
      (dMin === bestAnyDepth && bestAnySym !== null && bar.symbol < bestAnySym)
    ) {
      bestAnyDepth = dMin;
      bestAnySym = bar.symbol;
    }
  }

  if (st.anchorSymbol === null && best1HopSym !== null) {
    st.anchorSymbol = best1HopSym;
  } else if (st.anchorSymbol === null && bestAnySym !== null) {
    st.anchorSymbol = bestAnySym;
  }

  // Pass 1: Synchronized wall-clock bar, EMA, and Parkinson volatility update across all universe symbols
  const obsRets: number[] = [];
  for (let i = 0; i < st.universe.length; i++) {
    const symName = st.universe[i];
    const sym = st.syms.get(symName)!;
    if (sym.dipCooldown > 0) sym.dipCooldown -= 1;

    const bar = present.get(symName);
    if (bar !== undefined) {
      let dMin = Infinity;
      let recipSum = 0;
      for (let j = 0; j < bar.c_depth.length; j++) {
        const dVal = Number(bar.c_depth[j]);
        if (dVal < dMin) dMin = dVal;
        if (dVal > 0) recipSum += 1 / dVal;
      }
      const d0 = Number(bar.c_depth[0]);
      const oBig = BigInt(bar.o);
      const cBig = BigInt(bar.c);
      const oPx = Number(oBig) / sym.priceDiv;
      const hPx = Number(bar.h) / sym.priceDiv;
      const lPx = Number(bar.l) / sym.priceDiv;
      const cPx = Number(cBig) / sym.priceDiv;

      sym.prevObsLow = sym.lastLow;
      sym.prevObsClose = sym.lastClose;

      if (sym.obsBars === 0) {
        const hlLog = hPx > lPx && lPx > 0 ? Math.log(hPx / lPx) : 0;
        const v0 = hlLog > 0 ? (hlLog * hlLog) / (4 * Math.LN2) : INIT_VOL * INIT_VOL;
        sym.emaVar = v0 > 1e-10 ? v0 : INIT_VOL * INIT_VOL;
        sym.sigmaP = Math.sqrt(sym.emaVar) + 1e-4;
        sym.emaFast = cPx;
        sym.emaSlow = cPx;
        sym.ema12 = cPx;
        sym.lastRet = 0;
      } else {
        const r = sym.lastClose > 0 && cPx > 0 ? Math.log(cPx / sym.lastClose) : 0;
        obsRets.push(r);
        const hlLog = hPx > lPx && lPx > 0 ? Math.log(hPx / lPx) : 0;
        const vt = Math.max((hlLog * hlLog) / (4 * Math.LN2), 0.25 * r * r);
        sym.emaVar = ALPHA_12 * vt + (1 - ALPHA_12) * sym.emaVar;
        sym.sigmaP = Math.sqrt(sym.emaVar) + 1e-4;
        sym.emaFast = ALPHA_FAST * cPx + (1 - ALPHA_FAST) * sym.emaFast;
        sym.emaSlow = ALPHA_SLOW * cPx + (1 - ALPHA_SLOW) * sym.emaSlow;
        sym.ema12 = ALPHA_12 * cPx + (1 - ALPHA_12) * sym.ema12;
        sym.lastRet = r;
      }

      sym.lastOpen = oPx;
      sym.lastHigh = hPx;
      sym.lastLow = lPx;
      sym.lastClose = cPx;
      sym.lastOpenBig = oBig;
      sym.lastCloseBig = cBig;
      sym.lastDepth = dMin;
      sym.lastDepth0 = d0;
      sym.lastHopCount = bar.c_depth.length;
      sym.lastDepthRecipSum = recipSum;
      sym.observed = true;
      sym.obsBars += 1;
      sym.closes.push(cPx);
    } else {
      sym.observed = false;
      sym.lastRet = 0;
      if (sym.obsBars > 0) {
        sym.closes.push(sym.lastClose);
      }
    }
  }

  // Pass 2: Exact 1-hop / 2-hop CPMM LP invariants & rolling anchor beta / residual vol
  const anchorSym = st.anchorSymbol !== null ? st.syms.get(st.anchorSymbol) : undefined;
  const anchorClose = anchorSym !== undefined && anchorSym.obsBars > 0 ? anchorSym.lastClose : 0;
  const anchorMoved = anchorSym !== undefined && anchorSym.observed && anchorSym.obsBars >= 2;
  const rAnchor = anchorMoved ? anchorSym!.lastRet : 0;

  for (let i = 0; i < st.universe.length; i++) {
    const sym = st.syms.get(st.universe[i])!;
    if (sym.obsBars === 0) continue;

    if (sym.observed) {
      let inv = sym.lastInvariant;
      if (sym.lastClose > 0) {
        if (sym.lastHopCount >= 2 && anchorClose > 0) {
          inv = sym.lastDepth0 / Math.sqrt(sym.lastClose * anchorClose);
        } else {
          inv = sym.lastDepth0 / Math.sqrt(sym.lastClose);
        }
      }
      sym.lastInvariant = inv;
      sym.invariants.push(inv);

      if (anchorMoved && sym.obsBars >= 2) {
        if (anchorSym !== undefined && sym.symbol === anchorSym.symbol) {
          sym.beta = 1.0;
          sym.sigmaRes = 1e-4;
        } else {
          const res = sym.lastRet - sym.beta * rAnchor;
          sym.emaResVar =
            sym.betaObs === 0 ? res * res : ALPHA_SLOW * (res * res) + (1 - ALPHA_SLOW) * sym.emaResVar;
          sym.sigmaRes = Math.sqrt(sym.emaResVar) + 1e-4;

          const covSample = sym.lastRet * rAnchor;
          const varSample = rAnchor * rAnchor;
          sym.emaCov = sym.betaObs === 0 ? covSample : ALPHA_24 * covSample + (1 - ALPHA_24) * sym.emaCov;
          sym.emaAnchorVar =
            sym.betaObs === 0 ? varSample : ALPHA_24 * varSample + (1 - ALPHA_24) * sym.emaAnchorVar;
          sym.betaObs += 1;

          const wObs = sym.betaObs / (sym.betaObs + 8);
          const rawBeta = sym.emaCov / (sym.emaAnchorVar + 1e-9);
          sym.beta = clip(wObs * rawBeta + (1 - wObs) * 1.0, 0.5, 2.2);
        }
      }
    } else {
      sym.invariants.push(sym.lastInvariant);
    }
  }

  // Pass 3: Basket path efficiency & Binary Hysteresis Trend Regime ("BULL" | "DEFENSIVE")
  let lastRB = 0;
  if (obsRets.length > 0) {
    let rSum = 0;
    for (let i = 0; i < obsRets.length; i++) rSum += obsRets[i];
    lastRB = rSum / obsRets.length;
    st.basketIndex *= Math.exp(lastRB);
    st.basketHist.push(st.basketIndex);
    if (st.basketHist.length > 36) st.basketHist.shift();
    st.basketRets.push(lastRB);
    if (st.basketRets.length > 32) st.basketRets.shift();
  }

  const trends: number[] = [];
  let upCount = 0;
  let fastUpCount = 0;
  let holdCount = 0;
  let sigmaPSum = 0;
  for (let i = 0; i < st.universe.length; i++) {
    const sym = st.syms.get(st.universe[i])!;
    if (sym.obsBars === 0 || sym.emaSlow <= 0 || sym.emaFast <= 0) continue;
    trends.push(Math.log(sym.emaFast / sym.emaSlow));
    if (sym.emaFast > sym.emaSlow && sym.lastClose > sym.emaSlow) upCount += 1;
    if (sym.lastClose > sym.emaFast) fastUpCount += 1;
    if (sym.emaFast > sym.emaSlow || sym.lastClose > 0.992 * sym.emaSlow) holdCount += 1;
    sigmaPSum += sym.sigmaP;
  }

  const pricedCount = trends.length;
  const medTrend = medianOf(trends);
  const breadthUp = pricedCount > 0 ? upCount / pricedCount : 0;
  const breadthFastUp = pricedCount > 0 ? fastUpCount / pricedCount : 0;
  const breadthHold = pricedCount > 0 ? holdCount / pricedCount : 0;
  const meanSigmaP = pricedCount > 0 ? sigmaPSum / pricedCount : INIT_VOL;

  let peB10 = 0;
  const wPe = Math.min(st.basketRets.length, 10);
  if (wPe > 0) {
    let numPe = 0;
    let denPe = 1e-8;
    for (let i = st.basketRets.length - wPe; i < st.basketRets.length; i++) {
      const rb = st.basketRets[i];
      numPe += rb;
      denPe += Math.abs(rb);
    }
    peB10 = numPe / denPe;
  }

  let peB6 = 0;
  const wPe6 = Math.min(st.basketRets.length, 6);
  if (wPe6 > 0) {
    let num6 = 0;
    let den6 = 1e-8;
    for (let i = st.basketRets.length - wPe6; i < st.basketRets.length; i++) {
      const rb = st.basketRets[i];
      num6 += rb;
      den6 += Math.abs(rb);
    }
    peB6 = num6 / den6;
  }

  const bLen = st.basketHist.length;
  let prevMaxB18 = st.basketHist[0];
  let prevMinB18 = st.basketHist[0];
  if (bLen >= 2) {
    prevMaxB18 = -Infinity;
    prevMinB18 = Infinity;
    for (let i = Math.max(0, bLen - 19); i <= bLen - 2; i++) {
      const v = st.basketHist[i];
      if (v > prevMaxB18) prevMaxB18 = v;
      if (v < prevMinB18) prevMinB18 = v;
    }
  }

  const trendAnchor =
    anchorSym !== undefined && anchorSym.obsBars > 0 && anchorSym.emaSlow > 0 && anchorSym.emaFast > 0
      ? Math.log(anchorSym.emaFast / anchorSym.emaSlow)
      : 0;

  if (st.regime === "BULL") {
    if (st.basketIndex > st.bullPeakBasket) {
      st.bullPeakBasket = st.basketIndex;
    }
    const pulledBack = st.basketIndex < 0.980 * st.bullPeakBasket;
    const exitBroadBreak = pulledBack && medTrend <= -0.0020 && breadthHold < 3 / 7;
    const exitDirectionalSelloff = pulledBack && peB10 <= -0.22 && medTrend < 0;
    const exitMacroDrawdown = st.basketIndex < 0.952 * st.bullPeakBasket && medTrend < 0;
    if (exitBroadBreak || exitDirectionalSelloff || exitMacroDrawdown) {
      st.regime = "DEFENSIVE";
    }
  } else {
    const enterSteadyBreakout =
      st.basketRets.length >= 6 &&
      st.basketIndex >= 1.021 * prevMinB18 &&
      peB10 >= 0.35 &&
      ((medTrend >= 0.0032 && breadthUp >= 6 / 7) ||
        (medTrend >= 0.0018 && breadthUp >= 0.99)) &&
      (st.basketIndex >= 1.005 * prevMaxB18 || (peB10 >= 0.65 && st.basketIndex > prevMaxB18));
    const enterImpulseBreakout =
      st.basketRets.length >= 10 &&
      st.basketIndex >= 1.016 * prevMaxB18 &&
      st.basketIndex >= 1.030 * prevMinB18 &&
      medTrend >= 0.0018 &&
      trendAnchor >= 0.0005 &&
      breadthUp >= 6 / 7 &&
      breadthFastUp >= 6 / 7 &&
      peB6 >= 0.45;
    if (enterSteadyBreakout || enterImpulseBreakout) {
      st.regime = "BULL";
      st.bullEntryBasket = st.basketIndex;
      st.bullPeakBasket = st.basketIndex;
    }
  }

  if (batch.seq < st.warmupBars) {
    st.pendingBuyTag.clear();
    return [];
  }

  if (batch.seq === st.warmupBars && st.regime === "BULL") {
    st.bullEntryBasket = st.basketIndex;
    st.bullPeakBasket = st.basketIndex;
  }

  st.liveBars += 1;

  // Pass 4: Reconcile fills & held position metadata
  for (let i = 0; i < batch.fills.length; i++) {
    const f = batch.fills[i];
    if (f.status === "filled") {
      st.filledTrades += 1;
      if (f.side === "buy" && !st.posMeta.has(f.symbol)) {
        const sym = st.syms.get(f.symbol);
        const px = sym !== undefined ? Number(BigInt(f.price)) / sym.priceDiv : 0;
        const tag = st.pendingBuyTag.get(f.symbol) ?? "PACE";
        st.posMeta.set(f.symbol, {
          tag,
          entryPx: px > 0 ? px : sym !== undefined ? sym.lastClose : 1,
          entryInv: sym !== undefined ? sym.lastInvariant : 0,
          peakRet: 0,
          barsHeld: 0,
        });
      }
    }
  }
  st.pendingBuyTag.clear();

  const heldMap = new Map<string, { qty: bigint; cost: bigint }>();
  for (let i = 0; i < batch.account.positions.length; i++) {
    const p = batch.account.positions[i];
    const q = BigInt(p.qty);
    if (q > 0n) {
      heldMap.set(p.symbol, { qty: q, cost: BigInt(p.cost_quote_units) });
    }
  }

  for (const symName of Array.from(st.posMeta.keys())) {
    if (!heldMap.has(symName)) {
      st.posMeta.delete(symName);
    }
  }

  for (const [symName, pos] of heldMap.entries()) {
    const sym = st.syms.get(symName);
    let meta = st.posMeta.get(symName);
    if (meta === undefined) {
      let fallbackPx = sym !== undefined ? sym.lastClose : 1;
      if (sym !== undefined && pos.qty > 0n) {
        const costUsd = Number(pos.cost) / st.quoteDiv;
        const qtyUnits = Number(pos.qty) / sym.qtyDiv;
        if (qtyUnits > 0 && costUsd > 0) fallbackPx = costUsd / qtyUnits;
      }
      meta = {
        tag: st.regime === "BULL" ? "LEADER" : "DIP",
        entryPx: fallbackPx,
        entryInv: sym !== undefined ? sym.lastInvariant : 0,
        peakRet: 0,
        barsHeld: 0,
      };
      st.posMeta.set(symName, meta);
    }
    meta.barsHeld += 1;
    if (sym !== undefined && meta.entryPx > 0) {
      const uRet = sym.lastClose / meta.entryPx - 1;
      if (uRet > meta.peakRet) meta.peakRet = uRet;
    }
  }

  const equityBig = BigInt(batch.account.equity_quote_units);
  const equityMicroFloat = Number(equityBig) * (1e6 / st.quoteDiv);
  const orders: WireOrder[] = [];
  const soldThisBatch = new Set<string>();
  const boughtThisBatch = new Set<string>();
  const nextClientId = (): string => `b${batch.seq}-${orders.length}`;

  // Pass 5: Compute Leader Scores & Bull Leader Selection
  const scoreMap = new Map<string, number>();
  const momMap = new Map<string, number>();
  const r6Map = new Map<string, number>();

  for (let i = 0; i < st.universe.length; i++) {
    const sym = st.syms.get(st.universe[i])!;
    const len = sym.closes.length;
    if (len < 2) continue;
    const k6 = Math.min(6, len - 1);
    const k18 = Math.min(18, len - 1);
    const r6 = Math.log(sym.lastClose / sym.closes[len - 1 - k6]);
    const r18 = Math.log(sym.lastClose / sym.closes[len - 1 - k18]);
    const mom = 0.55 * r6 + 0.45 * r18;
    const volTilt = clip(sym.sigmaP / meanSigmaP, 0.85, 1.30);
    const s = mom > 0 ? mom * volTilt : mom;
    r6Map.set(sym.symbol, r6);
    momMap.set(sym.symbol, mom);
    scoreMap.set(sym.symbol, s);
  }

  const rankedByS = Array.from(scoreMap.entries()).sort((a, b) => {
    if (b[1] !== a[1]) return b[1] - a[1];
    return a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0;
  });

  const isEligibleLeader = (sym: SymState): boolean => {
    if (!sym.observed || sym.closes.length < 2) return false;
    const mom = momMap.get(sym.symbol) ?? -1;
    if (!(mom > 0.0025)) return false;
    if (!(sym.emaFast >= sym.emaSlow || mom > 0.004)) return false;
    if (sym.lastDepth < MIN_POOL_DEPTH_RAW) return false;
    const invLen = sym.invariants.length;
    const k6Inv = Math.min(6, invLen - 1);
    return sym.lastInvariant >= 0.96 * sym.invariants[invLen - 1 - k6Inv];
  };

  const selectedLeaders = new Set<string>();
  if (st.regime === "BULL") {
    const top4Overall = new Set<string>();
    for (let i = 0; i < Math.min(4, rankedByS.length); i++) {
      if (rankedByS[i][1] > 0) top4Overall.add(rankedByS[i][0]);
    }

    // Seamless in-place promotion of qualifying top-4 DIP positions
    for (const [symName, meta] of st.posMeta.entries()) {
      if (meta.tag === "DIP" && top4Overall.has(symName)) {
        const sym = st.syms.get(symName)!;
        if (!sym.observed || isEligibleLeader(sym) || sym.emaFast >= 0.996 * sym.emaSlow) {
          meta.tag = "LEADER";
        }
      }
    }

    let omittedHeldLeaders = 0;
    for (const [symName, meta] of st.posMeta.entries()) {
      if (meta.tag === "LEADER" && !present.has(symName)) {
        omittedHeldLeaders += 1;
      }
    }

    const maxPresentLeaders = Math.max(0, 4 - omittedHeldLeaders);
    const keptHeld: Array<[string, number]> = [];
    const challengers: Array<[string, number]> = [];

    for (let i = 0; i < rankedByS.length; i++) {
      const [symName, sVal] = rankedByS[i];
      const sym = st.syms.get(symName)!;
      if (!sym.observed) continue;
      const meta = st.posMeta.get(symName);
      if (meta !== undefined && meta.tag === "LEADER") {
        const r18 = sym.closes.length >= 2 ? Math.log(sym.lastClose / sym.closes[Math.max(0, sym.closes.length - 19)]) : 0;
        const broken = sym.emaFast < 0.988 * sym.emaSlow && r18 < -0.025;
        if (!broken) {
          keptHeld.push([symName, sVal]);
        }
      } else if (!heldMap.has(symName)) {
        if (isEligibleLeader(sym)) {
          challengers.push([symName, sVal]);
        }
      }
    }

    const chosen: Array<{ sym: string; score: number; wasHeld: boolean }> = [];
    for (let i = 0; i < keptHeld.length && chosen.length < maxPresentLeaders; i++) {
      chosen.push({ sym: keptHeld[i][0], score: keptHeld[i][1], wasHeld: true });
    }

    let chalIdx = 0;
    while (chosen.length < maxPresentLeaders && chalIdx < challengers.length) {
      chosen.push({ sym: challengers[chalIdx][0], score: challengers[chalIdx][1], wasHeld: false });
      chalIdx++;
    }

    for (let i = 0; i < chosen.length; i++) {
      selectedLeaders.add(chosen[i].sym);
    }
  }

  // Pass 6: Emit SELL orders first (zero maintenance trim churn on selected leaders!)
  for (let i = 0; i < st.universe.length; i++) {
    if (orders.length >= st.maxOrdersPerBar) break;
    const symName = st.universe[i];
    if (!present.has(symName)) continue;
    const held = heldMap.get(symName);
    if (held === undefined || held.qty <= 0n) continue;
    const sym = st.syms.get(symName)!;
    const meta = st.posMeta.get(symName);
    if (meta === undefined || sym.lastCloseBig === null) continue;

    if (st.regime === "BULL") {
      if (meta.tag === "LEADER") {
        if (!selectedLeaders.has(symName)) {
          orders.push({
            side: "sell",
            client_id: nextClientId(),
            symbol: symName,
            qty: held.qty.toString(),
            max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
          });
          soldThisBatch.add(symName);
        }
      } else {
        // Non-promoted DIP or PACE positions exit cleanly to free capital for top-4 leaders
        orders.push({
          side: "sell",
          client_id: nextClientId(),
          symbol: symName,
          qty: held.qty.toString(),
          max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
        });
        soldThisBatch.add(symName);
      }
    } else {
      // DEFENSIVE regime
      if (meta.tag === "LEADER") {
        orders.push({
          side: "sell",
          client_id: nextClientId(),
          symbol: symName,
          qty: held.qty.toString(),
          max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
        });
        soldThisBatch.add(symName);
      } else if (meta.tag === "PACE") {
        if (meta.barsHeld >= 1) {
          orders.push({
            side: "sell",
            client_id: nextClientId(),
            symbol: symName,
            qty: held.qty.toString(),
            max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
          });
          soldThisBatch.add(symName);
        }
      } else if (meta.tag === "DIP") {
        const uRet = meta.entryPx > 0 ? sym.lastClose / meta.entryPx - 1 : 0;
        const posValBig = valueBig(sym, held.qty, sym.lastCloseBig);
        const posValMicro = Number(posValBig) * (1e6 / st.quoteDiv);
        const cRTNow = calcCRT(st, sym, posValMicro);

        const runnerActive =
          meta.peakRet >= 0.022 ||
          (sym.lastClose >= 0.994 * sym.ema12 &&
            (sym.lastClose >= sym.emaFast || sym.emaFast >= sym.ema12));
        const reachedMeanRev =
          sym.lastClose >= sym.ema12 * (1 - 0.10 * Math.sqrt(6) * sym.sigmaP) &&
          uRet >= 1.6 * cRTNow;
        const tpStalledMeanRev = reachedMeanRev && !runnerActive;
        const trailGiveback = Math.max(0.026, 2.6 * sym.sigmaP);
        const tpRunnerTrail =
          meta.peakRet >= Math.max(0.035, 2.5 * cRTNow) && uRet <= meta.peakRet - trailGiveback;

        const baseSl = -clip(4.8 * sym.sigmaP, 0.032, 0.055);
        const hitBaseSl = uRet <= baseSl;
        const hitRatchet = meta.peakRet >= 0.018 && uRet <= 0.005;
        const maxHoldBars = runnerActive && uRet > 0.008 ? 42 : 8;
        const hitTimeOrLp =
          meta.barsHeld >= maxHoldBars ||
          (meta.entryInv > 0 && sym.lastInvariant < 0.94 * meta.entryInv);

        if (tpStalledMeanRev || tpRunnerTrail || hitBaseSl || hitRatchet || hitTimeOrLp) {
          orders.push({
            side: "sell",
            client_id: nextClientId(),
            symbol: symName,
            qty: held.qty.toString(),
            max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
          });
          soldThisBatch.add(symName);
          if (hitBaseSl) {
            sym.dipCooldown = 4;
          }
        }
      }
    }
  }

  // Pass 7: Same-batch BUY accounting (sells do not free cash, weight, or open slots in the same batch)
  let availCash = (BigInt(batch.account.cash_quote_units) * 985n) / 1000n;
  const openSet = new Set<string>(heldMap.keys());
  const hardCapValBig = (st.hardWeightCapBps * equityBig) / 10000n;

  if (st.regime === "BULL" && equityBig > 0n) {
    const orderedLeaders = Array.from(selectedLeaders).sort((a, b) => {
      const sa = scoreMap.get(a) ?? -Infinity;
      const sb = scoreMap.get(b) ?? -Infinity;
      if (sb !== sa) return sb - sa;
      return a < b ? -1 : a > b ? 1 : 0;
    });

    for (let i = 0; i < orderedLeaders.length; i++) {
      if (orders.length >= st.maxOrdersPerBar) break;
      const symName = orderedLeaders[i];
      if (soldThisBatch.has(symName) || !present.has(symName)) continue;
      if (!openSet.has(symName) && openSet.size >= st.maxOpenPositions) continue;

      const sym = st.syms.get(symName)!;
      if (sym.lastCloseBig === null) continue;
      const heldQty = heldMap.get(symName)?.qty ?? 0n;
      const curValBig = valueBig(sym, heldQty, sym.lastCloseBig);

      if (heldQty > 0n) {
        const curBps = Number((curValBig * 10000n) / equityBig);
        if (curBps >= LEADER_TOPUP_FLOOR_BPS) continue;
      }

      if (hardCapValBig <= curValBig) continue;
      const wantAdd = hardCapValBig - curValBig;
      const buyNotional = minBig(wantAdd, availCash);

      if (buyNotional >= st.minFloorBig) {
        orders.push({
          side: "buy",
          client_id: nextClientId(),
          symbol: symName,
          notional_quote_units: buyNotional.toString(),
          max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
        });
        availCash -= buyNotional;
        openSet.add(symName);
        boughtThisBatch.add(symName);
        st.pendingBuyTag.set(symName, "LEADER");
      }
    }
  } else if (st.regime === "DEFENSIVE" && equityBig > 0n) {
    let activeDipCount = 0;
    for (const [symName, meta] of st.posMeta.entries()) {
      if (meta.tag === "DIP" && !soldThisBatch.has(symName)) {
        activeDipCount += 1;
      }
    }

    const clvAnchor =
      anchorSym !== undefined && anchorSym.observed
        ? (anchorSym.lastClose - anchorSym.lastLow) / (anchorSym.lastHigh - anchorSym.lastLow + 1e-9)
        : 0.5;
    const anchorOk =
      anchorSym !== undefined &&
      anchorSym.obsBars >= 2 &&
      ((anchorSym.lastRet >= -0.002 && clvAnchor >= 0.45) ||
        (anchorSym.lastRet > -0.012 && clvAnchor >= 0.65));

    const dipSlotCap =
      anchorSym !== undefined && anchorSym.lastRet >= 0.006 && clvAnchor >= 0.70
        ? DIP_BROAD_SLOTS
        : DIP_BASE_SLOTS;

    if (activeDipCount < dipSlotCap && anchorOk && anchorSym !== undefined) {
      const anchorLen = anchorSym.closes.length;
      const r6Anchor =
        anchorLen >= 7 ? Math.log(anchorSym.lastClose / anchorSym.closes[anchorLen - 1 - 6]) : 0;
      const dipNotionalMicro = (Number(DIP_TARGET_BPS) / 10000) * equityMicroFloat;

      const candidates: Array<{ sym: string; score: number }> = [];
      for (let i = 0; i < st.universe.length; i++) {
        const symName = st.universe[i];
        if (!present.has(symName) || soldThisBatch.has(symName) || boughtThisBatch.has(symName)) continue;
        if (heldMap.has(symName)) continue;

        const sym = st.syms.get(symName)!;
        const len = sym.closes.length;
        const invLen = sym.invariants.length;
        if (!sym.observed || sym.obsBars < 6 || len < 7 || invLen < 7) continue;
        if (sym.dipCooldown > 0 || sym.lastDepth < MIN_POOL_DEPTH_RAW) continue;
        if (sym.lastCloseBig === null || sym.lastOpenBig === null) continue;

        if (
          sym.lastInvariant < 0.97 * sym.invariants[invLen - 1 - 6] ||
          sym.lastInvariant < 0.985 * sym.invariants[invLen - 2]
        ) {
          continue;
        }

        const range = sym.lastHigh - sym.lastLow + 1e-9;
        const clv = (sym.lastClose - sym.lastLow) / range;
        const lowerWick = (Math.min(sym.lastOpen, sym.lastClose) - sym.lastLow) / range;
        const greenBar = sym.lastCloseBig > sym.lastOpenBig;
        const higherLowPivot =
          sym.prevObsLow > 0 && sym.lastLow >= sym.prevObsLow && sym.lastClose > sym.prevObsClose;
        if (clv < 0.62 || !(greenBar || lowerWick >= 0.40 || higherLowPivot)) continue;

        const stretch =
          sym.lastClose > 0 && sym.ema12 > sym.lastClose ? Math.log(sym.ema12 / sym.lastClose) : 0;
        // Analytical SD of ln(EMA_12 / c) for alpha = 2/13 is sqrt(121/48) * sigma = 1.588 * sigma
        const path1 = stretch >= 0.030 && stretch / (1.59 * sym.sigmaP) >= 1.08;

        const r6Sym = Math.log(sym.lastClose / sym.closes[len - 1 - 6]);
        const e6 = r6Sym - sym.beta * r6Anchor;
        const path2 =
          sym.symbol !== anchorSym.symbol &&
          anchorLen >= 7 &&
          e6 <= -0.022 &&
          e6 / (Math.sqrt(6) * sym.sigmaRes) <= -1.80 &&
          anchorSym.lastRet >= 0.0015;

        if (!path1 && !path2) continue;

        const cRT = calcCRT(st, sym, dipNotionalMicro);
        const betaMult = sym.symbol === anchorSym.symbol ? 0.85 : clip(sym.beta, 0.95, 1.30);
        const eReb = 0.55 * Math.max(stretch, -e6);
        if (eReb < 3.2 * cRT) continue;

        candidates.push({ sym: symName, score: eReb * betaMult - cRT });
      }

      candidates.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return a.sym < b.sym ? -1 : a.sym > b.sym ? 1 : 0;
      });

      const targetDipVal = (DIP_TARGET_BPS * equityBig) / 10000n;
      for (let i = 0; i < candidates.length && activeDipCount < dipSlotCap; i++) {
        if (orders.length >= st.maxOrdersPerBar) break;
        const symName = candidates[i].sym;
        if (!openSet.has(symName) && openSet.size >= st.maxOpenPositions) continue;

        const buyNotional = minBig(minBig(targetDipVal, hardCapValBig), availCash);
        if (buyNotional >= st.minFloorBig) {
          orders.push({
            side: "buy",
            client_id: nextClientId(),
            symbol: symName,
            notional_quote_units: buyNotional.toString(),
            max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
          });
          availCash -= buyNotional;
          openSet.add(symName);
          boughtThisBatch.add(symName);
          st.pendingBuyTag.set(symName, "DIP");
          activeDipCount += 1;
        }
      }
    }
  }

  // Pass 8: Ultra-Cheap $2.50 Guardrail Pace Floor (Zero Hardcoded Window Lengths!)
  if (
    orders.length === 0 &&
    st.liveBars >= 5 &&
    st.filledTrades < 10 &&
    st.filledTrades < Math.floor(st.liveBars / 5) &&
    st.liveBars - st.lastOrderLiveBar >= 4 &&
    equityBig > 0n
  ) {
    let bestPaceSym: SymState | null = null;
    for (let i = 0; i < st.universe.length; i++) {
      const symName = st.universe[i];
      if (!present.has(symName)) continue;
      const sym = st.syms.get(symName)!;
      if (sym.lastCloseBig === null) continue;
      if (bestPaceSym === null) {
        bestPaceSym = sym;
      } else {
        const cur1Hop = sym.lastHopCount === 1;
        const best1Hop = bestPaceSym.lastHopCount === 1;
        if (cur1Hop && !best1Hop) {
          bestPaceSym = sym;
        } else if (cur1Hop === best1Hop && sym.lastDepth > bestPaceSym.lastDepth) {
          bestPaceSym = sym;
        }
      }
    }

    if (bestPaceSym !== null && bestPaceSym.lastCloseBig !== null) {
      const heldQty = heldMap.get(bestPaceSym.symbol)?.qty ?? 0n;
      const posValBig = valueBig(bestPaceSym, heldQty, bestPaceSym.lastCloseBig);
      const curBps = Number((posValBig * 10000n) / equityBig);

      if (heldQty > 0n && st.posMeta.get(bestPaceSym.symbol)?.tag === "PACE") {
        orders.push({
          side: "sell",
          client_id: nextClientId(),
          symbol: bestPaceSym.symbol,
          qty: heldQty.toString(),
          max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
        });
      } else if (posValBig >= 10_000_000n) {
        if (availCash >= 3_500_000n && curBps < 2410 && hardCapValBig > posValBig) {
          const buyNotional = minBig(minBig(PACE_ORDER_NOTIONAL, hardCapValBig - posValBig), availCash);
          if (buyNotional >= st.minFloorBig) {
            orders.push({
              side: "buy",
              client_id: nextClientId(),
              symbol: bestPaceSym.symbol,
              notional_quote_units: buyNotional.toString(),
              max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
            });
          }
        } else {
          const trimQty = qtyForValueFloor(bestPaceSym, PACE_ORDER_NOTIONAL, bestPaceSym.lastCloseBig);
          if (trimQty > 0n && trimQty < heldQty) {
            const trimVal = valueBig(bestPaceSym, trimQty, bestPaceSym.lastCloseBig);
            const remVal = posValBig - trimVal;
            if (trimVal >= st.minFloorBig && remVal >= 5_000_000n) {
              orders.push({
                side: "sell",
                client_id: nextClientId(),
                symbol: bestPaceSym.symbol,
                qty: trimQty.toString(),
                max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
              });
            }
          }
        }
      } else if (
        heldQty === 0n &&
        availCash >= 3_500_000n &&
        openSet.size < st.maxOpenPositions &&
        hardCapValBig >= PACE_ORDER_NOTIONAL
      ) {
        const buyNotional = minBig(minBig(PACE_ORDER_NOTIONAL, hardCapValBig), availCash);
        if (buyNotional >= st.minFloorBig) {
          orders.push({
            side: "buy",
            client_id: nextClientId(),
            symbol: bestPaceSym.symbol,
            notional_quote_units: buyNotional.toString(),
            max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
          });
          st.pendingBuyTag.set(bestPaceSym.symbol, "PACE");
        }
      }
    }
  }

  if (orders.length > 0) {
    st.lastOrderLiveBar = st.liveBars;
  }

  return orders;
}

const rl = createInterface({ input: process.stdin, crlfDelay: Infinity });
let botState: BotState | null = null;

rl.on("line", (line: string) => {
  const trimmed = line.trim();
  if (trimmed.length === 0) return;
  const msg = JSON.parse(trimmed) as HelloMsg | BatchMsg | DoneMsg;
  if (msg.type === "hello") {
    botState = initBotState(msg);
  } else if (msg.type === "batch") {
    if (botState === null) return;
    const orders = onBatch(botState, msg);
    process.stdout.write(JSON.stringify({ type: "reply", seq: msg.seq, orders }) + "\n");
  } else if (msg.type === "done") {
    rl.close();
    process.stdin.destroy();
  }
});
