import { createInterface } from "node:readline";
import process from "node:process";

// 10 Scale-Free Causal Strategy Parameters (C03 v2: Dual-Horizon Efficiency Core & Multi-Hop Cost-Hurdled Satellite)
const L = 12;
const E_ON = 0.34;
const B_ON = 0.65;
const B_OFF = 0.35;
const K = 4;
const M_TR = 3.5;
const Z_DIP = 2.0;
const H_COST = 3.5;
const DELTA = 0.14;
const G_PACE = 6;

const ALPHA_L = 2 / (L + 1);
const ALPHA_2L = 2 / (2 * L + 1);
const MIN_CAUSAL_BARS = Math.floor(L / 2);
const EPS = 1e-12;
const BPS_BIG = 10_000n;
const GAP_BUFFER_BPS = 70;
const MIN_ORDER_QUOTE = 2_000_000n;
const PING_AVAIL_FLOOR = 5_000_000n;
const BUY_MAX_SLIPPAGE_BPS = 250;
const SELL_MAX_SLIPPAGE_BPS = 500;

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
  v: string | null;
  o_depth: string[];
  c_depth: string[];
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

interface WireFill {
  client_id: string;
  symbol: string;
  side: "buy" | "sell";
  status: "filled" | "rejected";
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

type BookKind = "core" | "sat" | "ping";

interface SymbolState {
  symbol: string;
  priceScale: number;
  qtyScale: number;
  priceDiv: number;
  valNum: bigint;
  valDen: bigint;
  initialized: boolean;
  presentToday: boolean;
  lastCloseBig: bigint | null;
  o: number;
  h: number;
  l: number;
  c: number;
  prevO: number;
  prevH: number;
  prevL: number;
  prevC: number;
  emaL: number;
  ema2L: number;
  atrL: number;
  dHarm: number;
  dHarmO: number;
  dEff: number;
  prevDHarm: number | null;
  hops: number;
  closesByBatch: (number | null)[];
  retsByBatch: number[];
}

interface PositionMeta {
  book: BookKind;
  peakHighSinceEntry: number;
  l2Entry: number;
  refEntryClose: number;
  barsHeld: number;
}

interface PendingIntent {
  book: BookKind;
  signalHigh: number;
  signalL2: number;
  signalClose: number;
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

function compareLex(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function harmonicDepthUsdc(depths: string[]): number {
  let invSum = 0;
  for (let i = 0; i < depths.length; i++) {
    const dUsdc = Math.max(Number(BigInt(depths[i])) / 1_000_000, 1);
    invSum += 1 / dUsdc;
  }
  return invSum > 0 ? 1 / invSum : 1;
}

function posValueQuote(qty: bigint, closeBig: bigint, s: SymbolState): bigint {
  return (qty * closeBig * s.valNum) / s.valDen;
}

async function main(): Promise<void> {
  const rl = createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  let hello: HelloMsg | null = null;
  let quoteScale = 6;
  let quoteDiv = 1_000_000;
  let warmupBars = 0;
  let minNotionalBig = 1_000_000n;
  let maxWeightBpsBig = 2500n;
  let coreCapBpsBig = 2430n;
  let wC = 0.243;
  let baseRoundTripCost = 0.003;
  let maxOpenPositions = 10;
  let maxOrdersPerBar = 16;

  let sortedSymbols: string[] = [];
  const symMap = new Map<string, SymbolState>();
  const posMeta = new Map<string, PositionMeta>();
  const pendingIntents = new Map<string, PendingIntent>();

  const basketReturns: number[] = [];
  let ibIndex = 0;
  let emaBL = 0;
  let emaB2L = 0;
  let batchCountSeen = 0;
  let macroGate = 0;
  let peakEquity = 0;
  let pauseBarsLeft = 0;
  let liveBars = 0;
  let totalFills = 0;
  let quietBars = 0;
  let nextOrderSeq = 1;

  function nextClientId(): string {
    const id = `c${nextOrderSeq}`;
    nextOrderSeq += 1;
    return id;
  }

  function roundTripCostFrac(s: SymbolState, qUsdc: number): number {
    return baseRoundTripCost + (2 * qUsdc) / Math.max(s.dEff, 1);
  }

  for await (const rawLine of rl) {
    const trimmed = rawLine.trim();
    if (trimmed === "") continue;

    const msg = JSON.parse(trimmed) as HelloMsg | BatchMsg | DoneMsg;

    if (msg.type === "hello") {
      hello = msg;
      quoteScale = msg.capital.quote_scale;
      quoteDiv = 10 ** quoteScale;
      warmupBars = msg.warmup_bars ?? 0;
      minNotionalBig = BigInt(msg.fees.min_notional_quote_units);
      maxWeightBpsBig = BigInt(msg.caps.max_weight_bps);
      const derivedCoreBps = Math.max(100, msg.caps.max_weight_bps - GAP_BUFFER_BPS);
      coreCapBpsBig = BigInt(derivedCoreBps);
      wC = derivedCoreBps / 10_000;
      baseRoundTripCost = (2 * (msg.fees.fee_bps + msg.fees.slippage_bps)) / 10_000;
      maxOpenPositions = msg.caps.max_open_positions;
      maxOrdersPerBar = msg.caps.max_orders_per_bar;
      peakEquity = Number(BigInt(msg.capital.quote_units)) / quoteDiv;

      const symsCopy = [...msg.symbols].sort((a, b) => compareLex(a.symbol, b.symbol));
      sortedSymbols = symsCopy.map((s) => s.symbol);
      const valNum = 10n ** BigInt(quoteScale);

      for (let i = 0; i < symsCopy.length; i++) {
        const hs = symsCopy[i];
        symMap.set(hs.symbol, {
          symbol: hs.symbol,
          priceScale: hs.price_scale,
          qtyScale: hs.qty_scale,
          priceDiv: 10 ** hs.price_scale,
          valNum,
          valDen: 10n ** BigInt(hs.qty_scale + hs.price_scale),
          initialized: false,
          presentToday: false,
          lastCloseBig: null,
          o: 0,
          h: 0,
          l: 0,
          c: 0,
          prevO: 0,
          prevH: 0,
          prevL: 0,
          prevC: 0,
          emaL: 0,
          ema2L: 0,
          atrL: 0,
          dHarm: 0,
          dHarmO: 0,
          dEff: 0,
          prevDHarm: null,
          hops: 2,
          closesByBatch: [],
          retsByBatch: [],
        });
      }
      continue;
    }

    if (msg.type === "done") {
      rl.close();
      process.stdin.destroy();
      break;
    }

    if (msg.type !== "batch" || hello === null) {
      continue;
    }

    const batch = msg;
    const currentIdx = batchCountSeen;
    batchCountSeen += 1;

    // Index incoming bars by symbol
    const barBySym = new Map<string, WireBar>();
    for (let i = 0; i < batch.bars.length; i++) {
      const b = batch.bars[i];
      barBySym.set(b.symbol, b);
    }

    // 1. Exact Multi-Hop AMM Microstructure & Dual-Horizon Causal Indicators
    let sumLogRet = 0;
    let countLogRet = 0;
    const batchSymRet = new Map<string, number>();

    for (let i = 0; i < sortedSymbols.length; i++) {
      const sym = sortedSymbols[i];
      const s = symMap.get(sym)!;
      const bar = barBySym.get(sym);

      if (bar !== undefined) {
        const prevClose = s.initialized ? s.c : null;
        s.prevDHarm = s.initialized ? s.dHarm : null;
        s.presentToday = true;
        s.lastCloseBig = BigInt(bar.c);

        const o = Number(BigInt(bar.o)) / s.priceDiv;
        const h = Number(BigInt(bar.h)) / s.priceDiv;
        const l = Number(BigInt(bar.l)) / s.priceDiv;
        const c = Number(s.lastCloseBig) / s.priceDiv;

        s.prevO = s.initialized ? s.o : o;
        s.prevH = s.initialized ? s.h : h;
        s.prevL = s.initialized ? s.l : l;
        s.prevC = s.initialized ? s.c : c;

        s.o = o;
        s.h = h;
        s.l = l;
        s.c = c;
        s.dHarmO = harmonicDepthUsdc(bar.o_depth);
        s.dHarm = harmonicDepthUsdc(bar.c_depth);
        s.dEff = Math.min(s.dHarm, s.dHarmO);
        s.hops = bar.c_depth.length;

        if (!s.initialized) {
          const tr0 = h - l;
          s.emaL = c;
          s.ema2L = c;
          s.atrL = tr0;
          s.initialized = true;
        } else if (prevClose !== null) {
          const tr = Math.max(h - l, Math.abs(h - prevClose), Math.abs(l - prevClose));
          s.emaL = s.emaL + ALPHA_L * (c - s.emaL);
          s.ema2L = s.ema2L + ALPHA_2L * (c - s.ema2L);
          s.atrL = s.atrL + ALPHA_L * (tr - s.atrL);
          if (prevClose > 0 && c > 0) {
            const lr = Math.log(c / prevClose);
            batchSymRet.set(sym, lr);
            sumLogRet += lr;
            countLogRet += 1;
          }
        }
        s.closesByBatch.push(s.c);
      } else {
        // Missing-bar rule: carry forward last known price/EMA/ATR/depth cleanly
        s.presentToday = false;
        if (s.initialized) {
          s.prevDHarm = s.dHarm;
          s.prevO = s.o;
          s.prevH = s.h;
          s.prevL = s.l;
          s.prevC = s.c;
          s.o = s.c;
          s.h = s.c;
          s.l = s.c;
          s.dHarmO = s.dHarm;
          s.dEff = s.dHarm;
          s.closesByBatch.push(s.c);
        } else {
          s.closesByBatch.push(null);
        }
      }
    }

    if (countLogRet > 0) {
      const rB = sumLogRet / countLogRet;
      basketReturns.push(rB);
      ibIndex += rB;
      emaBL += ALPHA_L * (ibIndex - emaBL);
      emaB2L += ALPHA_2L * (ibIndex - emaB2L);
      for (let i = 0; i < sortedSymbols.length; i++) {
        const sym = sortedSymbols[i];
        symMap.get(sym)!.retsByBatch.push(batchSymRet.get(sym) ?? 0);
      }
    }

    const nRet = basketReturns.length;
    const lEff = Math.min(nRet, L);
    const lEff2 = Math.min(nRet, 2 * L);
    const M = sortedSymbols.length;

    // Anchor a* = argmax_i D_harm(i,t) (lexicographic tie-break)
    let anchorSym: string | null = null;
    let anchorDHarm = -1;
    let bOnCount = 0;
    let bHoldCount = 0;

    for (let i = 0; i < M; i++) {
      const sym = sortedSymbols[i];
      const s = symMap.get(sym)!;
      if (!s.initialized) continue;

      if (s.dHarm > anchorDHarm) {
        anchorDHarm = s.dHarm;
        anchorSym = sym;
      }

      if (lEff >= 1 && currentIdx >= lEff) {
        const cPast = s.closesByBatch[currentIdx - lEff];
        if (cPast !== null && cPast !== undefined && s.c > s.emaL && s.c > cPast) {
          bOnCount += 1;
        }
      }

      if (s.c > s.ema2L - 0.5 * s.atrL || s.c > s.emaL - 0.5 * s.atrL) {
        bHoldCount += 1;
      }
    }

    const bOn = M > 0 ? bOnCount / M : 0;
    const bHold = M > 0 ? bHoldCount / M : 0;

    let erT = 0;
    let er2L = 0;
    let basketSimpleRet = 0;
    if (lEff >= MIN_CAUSAL_BARS) {
      let netLogRet = 0;
      let absLogRet = 0;
      const startIdx = nRet - lEff;
      for (let k = startIdx; k < nRet; k++) {
        const r = basketReturns[k];
        netLogRet += r;
        absLogRet += Math.abs(r);
      }
      erT = netLogRet / (absLogRet + EPS);
      basketSimpleRet = Math.exp(netLogRet) - 1;

      let netLogRet2 = 0;
      let absLogRet2 = 0;
      const startIdx2 = nRet - lEff2;
      for (let k = startIdx2; k < nRet; k++) {
        const r = basketReturns[k];
        netLogRet2 += r;
        absLogRet2 += Math.abs(r);
      }
      er2L = netLogRet2 / (absLogRet2 + EPS);
    }

    const lastBasketRet = nRet > 0 ? basketReturns[nRet - 1] : 0;
    const horizonScale = lEff / L;
    const cashBig = BigInt(batch.account.cash_quote_units);
    const equityBig = BigInt(batch.account.equity_quote_units);
    const equityUsdc = Number(equityBig) / quoteDiv;
    const anchorState = anchorSym !== null ? symMap.get(anchorSym)! : null;

    // Warmup gate: update causal indicator & macro gate state only, emit orders: []
    if (batch.seq < warmupBars) {
      if (lEff >= MIN_CAUSAL_BARS && anchorState !== null) {
        if (macroGate === 0) {
          const anchorCost = roundTripCostFrac(anchorState, wC * equityUsdc);
          if (
            lastBasketRet > 0 &&
            erT >= E_ON &&
            er2L >= 0.5 * E_ON &&
            bOn >= B_ON &&
            ibIndex > emaBL &&
            emaBL > emaB2L &&
            anchorState.c > anchorState.emaL &&
            anchorState.c > anchorState.ema2L &&
            basketSimpleRet > H_COST * anchorCost
          ) {
            macroGate = 1;
          }
        } else {
          if (
            bHold < B_OFF ||
            (erT < -0.5 * E_ON && ibIndex < emaB2L) ||
            anchorState.c < anchorState.ema2L - anchorState.atrL
          ) {
            macroGate = 0;
          }
        }
      }
      const warmReply = JSON.stringify({ type: "reply", seq: batch.seq, orders: [] });
      if (process.stdout.write(`${warmReply}\n`) === false) {
        await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
      }
      continue;
    }

    // 2. Live Accounting, Fill Tracking & Discrete Drawdown Brake
    liveBars += 1;
    for (let i = 0; i < batch.fills.length; i++) {
      if (batch.fills[i].status === "filled") {
        totalFills += 1;
      }
    }

    const heldQtyMap = new Map<string, bigint>();
    for (let i = 0; i < batch.account.positions.length; i++) {
      const p = batch.account.positions[i];
      const q = BigInt(p.qty);
      if (q > 0n) {
        heldQtyMap.set(p.symbol, q);
      }
    }

    for (let i = 0; i < M; i++) {
      const sym = sortedSymbols[i];
      const s = symMap.get(sym)!;
      const q = heldQtyMap.get(sym) ?? 0n;
      const intent = pendingIntents.get(sym);

      if (q === 0n) {
        posMeta.delete(sym);
        pendingIntents.delete(sym);
      } else {
        const existing = posMeta.get(sym);
        if (existing === undefined) {
          posMeta.set(sym, {
            book: intent !== undefined ? intent.book : "core",
            peakHighSinceEntry: s.h,
            l2Entry: intent !== undefined ? intent.signalL2 : Math.min(s.l, s.prevL),
            refEntryClose: intent !== undefined ? intent.signalClose : s.c,
            barsHeld: 1,
          });
        } else {
          if (intent !== undefined && existing.book === "ping" && intent.book !== "ping") {
            existing.book = intent.book;
            existing.peakHighSinceEntry = s.h;
            existing.l2Entry = intent.signalL2;
            existing.refEntryClose = intent.signalClose;
            existing.barsHeld = 1;
          } else {
            existing.barsHeld += 1;
            if (s.h > existing.peakHighSinceEntry) {
              existing.peakHighSinceEntry = s.h;
            }
          }
        }
        pendingIntents.delete(sym);
      }
    }

    let circuitPaused = false;
    if (pauseBarsLeft > 0) {
      pauseBarsLeft -= 1;
      if (pauseBarsLeft === 0) {
        peakEquity = equityUsdc;
      } else {
        circuitPaused = true;
      }
    }

    if (!circuitPaused && equityUsdc > peakEquity) {
      peakEquity = equityUsdc;
    }

    const ddT = peakEquity > 0 ? Math.max(0, 1 - equityUsdc / peakEquity) : 0;
    let brakeT = 1.0;
    if (ddT >= 1.25 * DELTA) {
      brakeT = 0.0;
      if (!circuitPaused) {
        circuitPaused = true;
        pauseBarsLeft = L;
      }
    } else if (ddT >= 0.5 * DELTA) {
      brakeT = 0.5;
    }

    // 3. Anti-Whipsaw Macro Gate G_t Update
    const prevGate = macroGate;
    if (circuitPaused) {
      macroGate = 0;
    } else if (lEff >= MIN_CAUSAL_BARS && anchorState !== null) {
      if (prevGate === 0) {
        const anchorCost = roundTripCostFrac(anchorState, wC * equityUsdc);
        if (
          lastBasketRet > 0 &&
          erT >= E_ON &&
          er2L >= 0.5 * E_ON &&
          bOn >= B_ON &&
          ibIndex > emaBL &&
          emaBL > emaB2L &&
          anchorState.c > anchorState.emaL &&
          anchorState.c > anchorState.ema2L &&
          basketSimpleRet > H_COST * anchorCost
        ) {
          macroGate = 1;
        }
      } else {
        if (
          bHold < B_OFF ||
          (erT < -0.5 * E_ON && ibIndex < emaB2L) ||
          anchorState.c < anchorState.ema2L - anchorState.atrL
        ) {
          macroGate = 0;
        }
      }
    } else {
      macroGate = 0;
    }

    // 4. Dual-Horizon Core Scores & Eligibility
    const sCoreMap = new Map<string, number>();
    const eligibleCoreList: { symbol: string; sCore: number; rBar: number; cRt: number }[] = [];
    const allCoreRanked: { symbol: string; sCore: number }[] = [];
    const qCoreFull = wC * equityUsdc;

    if (lEff >= MIN_CAUSAL_BARS && currentIdx >= lEff2 && lEff2 >= MIN_CAUSAL_BARS) {
      let meanB = 0;
      const startB = nRet - lEff2;
      for (let k = startB; k < nRet; k++) {
        meanB += basketReturns[k];
      }
      meanB /= lEff2;
      let varB = 0;
      for (let k = startB; k < nRet; k++) {
        const dB = basketReturns[k] - meanB;
        varB += dB * dB;
      }
      varB /= lEff2;

      for (let i = 0; i < M; i++) {
        const sym = sortedSymbols[i];
        const s = symMap.get(sym)!;
        if (!s.initialized) continue;
        const cPast1 = s.closesByBatch[currentIdx - lEff];
        const cPast2 = s.closesByBatch[currentIdx - lEff2];
        if (cPast1 === null || cPast1 === undefined || cPast1 <= 0) continue;
        if (cPast2 === null || cPast2 === undefined || cPast2 <= 0) continue;

        const rBar = 0.5 * (s.c / cPast1 - 1) + 0.5 * (s.c / cPast2 - 1);

        let meanI = 0;
        for (let k = startB; k < nRet; k++) {
          meanI += s.retsByBatch[k];
        }
        meanI /= lEff2;
        let cov = 0;
        for (let k = startB; k < nRet; k++) {
          cov += (s.retsByBatch[k] - meanI) * (basketReturns[k] - meanB);
        }
        cov /= lEff2;
        const beta = varB > 1e-9 ? Math.min(1.8, Math.max(0.7, cov / varB)) : 1.0;

        // Mild causal-beta tilt on positive returns so high-beta rally leaders rank ahead of low-beta majors
        const rElem = rBar > 0 ? rBar * (0.85 + 0.15 * beta) : rBar;
        const cRt = roundTripCostFrac(s, qCoreFull);
        const sCore = rElem - cRt;

        sCoreMap.set(sym, sCore);
        allCoreRanked.push({ symbol: sym, sCore });

        const coreEntryHurdle = Math.max(cRt, 0.5 * horizonScale * H_COST * cRt);
        if (s.presentToday && s.c > s.emaL && rBar > coreEntryHurdle && sCore > 0) {
          eligibleCoreList.push({ symbol: sym, sCore, rBar, cRt });
        }
      }
    }

    eligibleCoreList.sort((a, b) => (b.sCore !== a.sCore ? b.sCore - a.sCore : compareLex(a.symbol, b.symbol)));
    allCoreRanked.sort((a, b) => (b.sCore !== a.sCore ? b.sCore - a.sCore : compareLex(a.symbol, b.symbol)));

    const topKCoreRanks = new Set<string>();
    for (let i = 0; i < Math.min(K, allCoreRanked.length); i++) {
      if (allCoreRanked[i].sCore > 0) {
        topKCoreRanks.add(allCoreRanked[i].symbol);
      }
    }

    const coreTargets = new Set<string>();
    if (!circuitPaused && macroGate === 1 && brakeT > 0) {
      for (let i = 0; i < Math.min(K, eligibleCoreList.length); i++) {
        coreTargets.add(eligibleCoreList[i].symbol);
      }
    }

    // 5. Seamless Dip-to-Trend Promotion (G_t: 0 -> 1)
    if (!circuitPaused && prevGate === 0 && macroGate === 1) {
      for (let i = 0; i < M; i++) {
        const sym = sortedSymbols[i];
        const meta = posMeta.get(sym);
        if (meta === undefined || meta.book !== "sat") continue;
        const s = symMap.get(sym)!;
        if (s.c > meta.refEntryClose && (coreTargets.has(sym) || (s.c > s.emaL && topKCoreRanks.has(sym)))) {
          meta.book = "core";
          if (s.h > meta.peakHighSinceEntry) {
            meta.peakHighSinceEntry = s.h;
          }
        }
      }
    }

    // 6. Multi-Hop Cost-Hurdled Capitulation Satellite Candidates (G_t = 0)
    const satCandidateList: { symbol: string; ratio: number; qSatUsdc: number; l2: number }[] = [];
    if (!circuitPaused && macroGate === 0 && brakeT > 0 && lEff >= MIN_CAUSAL_BARS) {
      const baseSatUsdc = 0.5 * wC * brakeT * equityUsdc;
      for (let i = 0; i < M; i++) {
        const sym = sortedSymbols[i];
        const s = symMap.get(sym)!;
        if (!s.initialized || !s.presentToday || s.prevDHarm === null) continue;
        const existingMeta = posMeta.get(sym);
        if (existingMeta !== undefined && existingMeta.book !== "ping") continue;

        // Condition 1: mandatory c_i < EMA_L(i)
        if (!(s.c < s.emaL)) continue;

        const h2 = Math.max(s.h, s.prevH);
        const l2 = Math.min(s.l, s.prevL);
        const clv1 = (s.c - s.l) / Math.max(s.h - s.l, EPS);
        const clv2 = (s.c - l2) / Math.max(h2 - l2, EPS);

        // Condition 2: 2-bar washout stretch >= Z_DIP (2.0)
        const stretch = (s.emaL - l2) / Math.max(s.atrL, EPS);
        if (stretch < Z_DIP) continue;

        // Condition 3: 2-bar buyer absorption (including full bullish engulfing of prior bar open)
        if (!(s.c > s.o && s.c > s.prevC && s.c > s.prevO && clv1 >= 0.55 && clv2 >= 0.45)) continue;

        // Impact-capped Satellite notional Q_sat <= 25 bps 1-way impact
        const qSatUsdc = Math.min(baseSatUsdc, 0.0025 * s.dEff);
        if (qSatUsdc * quoteDiv < Number(MIN_ORDER_QUOTE)) continue;

        const cRtSat = roundTripCostFrac(s, qSatUsdc);

        // Condition 4: Non-draining liquidity & 100 bps round-trip cost ceiling
        if (!(s.dHarm >= 0.96 * s.dHarmO && s.dHarm >= 0.96 * s.prevDHarm && cRtSat <= 0.010)) continue;

        // Condition 5: Exact 3.5x expected mean-reversion edge hurdle
        const eMr = (s.emaL - s.c) / Math.max(s.c, EPS);
        if (!(eMr > H_COST * cRtSat)) continue;

        satCandidateList.push({
          symbol: sym,
          ratio: eMr / Math.max(cRtSat, EPS),
          qSatUsdc,
          l2,
        });
      }
      satCandidateList.sort((a, b) => (b.ratio !== a.ratio ? b.ratio - a.ratio : compareLex(a.symbol, b.symbol)));
    }

    // 7. Determine SELL Orders First
    const sellOrders: SellOrder[] = [];
    const soldThisBatch = new Set<string>();

    function queueFullSell(sym: string): void {
      if (soldThisBatch.has(sym) || sellOrders.length >= maxOrdersPerBar) return;
      const qty = heldQtyMap.get(sym) ?? 0n;
      if (qty <= 0n) return;
      soldThisBatch.add(sym);
      sellOrders.push({
        side: "sell",
        client_id: nextClientId(),
        symbol: sym,
        qty: qty.toString(),
        max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
      });
    }

    // Strategy exits (non-ping positions)
    for (let i = 0; i < M; i++) {
      const sym = sortedSymbols[i];
      const qty = heldQtyMap.get(sym) ?? 0n;
      if (qty <= 0n) continue;
      const s = symMap.get(sym)!;
      const meta = posMeta.get(sym)!;
      if (meta.book === "ping") continue;

      if (circuitPaused) {
        queueFullSell(sym);
        continue;
      }

      if (macroGate === 1) {
        if (meta.book === "sat") {
          queueFullSell(sym);
        } else {
          // Core Exit (a) Chandelier stop or (b) Structural break below both EMA_2L and EMA_L - ATR_L
          const chandelierStop = meta.peakHighSinceEntry - M_TR * s.atrL;
          const structuralBreak = s.c < s.ema2L && s.c < s.emaL - s.atrL;
          if (s.c < chandelierStop || structuralBreak) {
            queueFullSell(sym);
          }
        }
      } else {
        if (meta.book === "core") {
          queueFullSell(sym);
        } else if (meta.book === "sat") {
          const satTpTarget = 0.5 * (s.emaL + meta.refEntryClose);
          if (s.c >= s.emaL || s.c >= satTpTarget || s.c < meta.l2Entry - 0.5 * s.atrL || meta.barsHeld >= MIN_CAUSAL_BARS) {
            queueFullSell(sym);
          }
        }
      }
    }

    // Core Exit (c): Cost-hurdled rotation when all K Core slots are full
    const keptCoreSyms: string[] = [];
    let keptSatCount = 0;
    for (let i = 0; i < M; i++) {
      const sym = sortedSymbols[i];
      const meta = posMeta.get(sym);
      if (meta === undefined || soldThisBatch.has(sym)) continue;
      if (meta.book === "core") keptCoreSyms.push(sym);
      else if (meta.book === "sat") keptSatCount += 1;
    }

    if (!circuitPaused && macroGate === 1 && brakeT > 0 && keptCoreSyms.length >= K) {
      let bestUnheld: { symbol: string; sCore: number } | null = null;
      for (let i = 0; i < eligibleCoreList.length; i++) {
        const cand = eligibleCoreList[i];
        const m = posMeta.get(cand.symbol);
        if (m === undefined || m.book === "ping") {
          bestUnheld = cand;
          break;
        }
      }

      if (bestUnheld !== null) {
        let worstSym: string | null = null;
        let worstScore = Infinity;
        for (let i = 0; i < keptCoreSyms.length; i++) {
          const sym = keptCoreSyms[i];
          const sc = sCoreMap.get(sym) ?? -1;
          if (sc < worstScore) {
            worstScore = sc;
            worstSym = sym;
          }
        }

        if (worstSym !== null) {
          const qRot = wC * brakeT * equityUsdc;
          const cHeld = roundTripCostFrac(symMap.get(worstSym)!, qRot);
          const cNew = roundTripCostFrac(symMap.get(bestUnheld.symbol)!, qRot);
          const rotHurdle = H_COST * (cHeld + cNew);
          if (bestUnheld.sCore - worstScore > rotHurdle || worstScore < 0) {
            queueFullSell(worstSym);
          }
        }
      }
    }

    let keptCoreCount = 0;
    for (let i = 0; i < keptCoreSyms.length; i++) {
      if (!soldThisBatch.has(keptCoreSyms[i])) {
        keptCoreCount += 1;
      }
    }

    const maxSatSlots = Math.floor(K / 2);
    const satSlotsAvail = Math.max(0, maxSatSlots - keptSatCount);
    const satTargets = new Set<string>();
    for (let i = 0; i < satCandidateList.length && i < satSlotsAvail; i++) {
      satTargets.add(satCandidateList[i].symbol);
    }

    // Close open cadence pings from prior bar unless promoted/adopted by an active strategy target
    for (let i = 0; i < M; i++) {
      const sym = sortedSymbols[i];
      const qty = heldQtyMap.get(sym) ?? 0n;
      if (qty <= 0n) continue;
      const meta = posMeta.get(sym)!;
      if (meta.book !== "ping") continue;

      const adoptedByCore = !circuitPaused && macroGate === 1 && keptCoreCount < K && coreTargets.has(sym);
      const adoptedBySat = !circuitPaused && macroGate === 0 && satTargets.has(sym);
      if (!adoptedByCore && !adoptedBySat) {
        queueFullSell(sym);
      }
    }

    // 8. Determine BUY Orders (Zero continuous fractional rebalancing; exact BigInt sizing)
    const buyOrders: BuyOrder[] = [];
    let availCash = (cashBig * 985n) / 1000n;
    if (availCash > cashBig) availCash = cashBig;

    const preSellOpenSymbols = new Set<string>(heldQtyMap.keys());
    const effectiveCapBps = coreCapBpsBig < maxWeightBpsBig ? coreCapBpsBig : maxWeightBpsBig;
    const hardCapVal = (effectiveCapBps * equityBig) / BPS_BIG;
    const maxWeightVal = (maxWeightBpsBig * equityBig) / BPS_BIG;
    const minOrderFloor = minNotionalBig > MIN_ORDER_QUOTE ? minNotionalBig : MIN_ORDER_QUOTE;

    function tryEmitBuyTargetVal(sym: string, rawTargetVal: bigint, book: BookKind, signalL2: number): boolean {
      if (sellOrders.length + buyOrders.length >= maxOrdersPerBar) return false;
      if (soldThisBatch.has(sym)) return false;
      const s = symMap.get(sym)!;
      if (!s.initialized || !s.presentToday || s.lastCloseBig === null) return false;
      if (!preSellOpenSymbols.has(sym) && preSellOpenSymbols.size >= maxOpenPositions) return false;

      const heldQty = heldQtyMap.get(sym) ?? 0n;
      const heldVal = heldQty > 0n ? posValueQuote(heldQty, s.lastCloseBig, s) : 0n;
      const existingMeta = posMeta.get(sym);

      let targetVal = rawTargetVal;
      if (targetVal > hardCapVal) targetVal = hardCapVal;
      if (targetVal <= heldVal) return false;

      // Zero continuous fractional rebalancing: only top up if heldVal < 0.65 * targetVal (e.g. promoted Satellite or ping)
      if (heldQty > 0n && existingMeta !== undefined && existingMeta.book !== "ping") {
        if (heldVal * 100n >= targetVal * 65n) return false;
      }

      // Avoid opening a tiny dust stub when cash from a concurrent sell hasn't settled until t+1
      if (heldQty === 0n && availCash * 100n < targetVal * 50n) return false;

      const deltaVal = targetVal - heldVal;
      const roomHard = hardCapVal > heldVal ? hardCapVal - heldVal : 0n;
      const roomMax = maxWeightVal > heldVal ? maxWeightVal - heldVal : 0n;

      let notional = deltaVal;
      if (notional > roomHard) notional = roomHard;
      if (notional > roomMax) notional = roomMax;
      if (notional > availCash) notional = availCash;

      if (notional < minOrderFloor) return false;

      buyOrders.push({
        side: "buy",
        client_id: nextClientId(),
        symbol: sym,
        notional_quote_units: notional.toString(),
        max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
      });

      availCash -= notional;
      preSellOpenSymbols.add(sym);

      if (existingMeta === undefined || existingMeta.book === "ping") {
        pendingIntents.set(sym, {
          book,
          signalHigh: s.h,
          signalL2,
          signalClose: s.c,
        });
      }
      return true;
    }

    if (!circuitPaused && brakeT > 0) {
      if (macroGate === 1) {
        const coreTargetBps = BigInt(Math.round(brakeT * wC * 10_000));
        const coreTargetVal = (coreTargetBps * equityBig) / BPS_BIG;
        let activeCoreCount = keptCoreCount;

        // First allow promoted Core positions (heldVal < 0.65 * targetVal) to delta-buy up to full Core weight
        for (let i = 0; i < M; i++) {
          const sym = sortedSymbols[i];
          const meta = posMeta.get(sym);
          if (meta !== undefined && meta.book === "core" && !soldThisBatch.has(sym)) {
            const s = symMap.get(sym)!;
            tryEmitBuyTargetVal(sym, coreTargetVal, "core", Math.min(s.l, s.prevL));
          }
        }

        // Next fill free Core slots up to K leaders
        for (let i = 0; i < eligibleCoreList.length && activeCoreCount < K; i++) {
          const sym = eligibleCoreList[i].symbol;
          const meta = posMeta.get(sym);
          if (meta !== undefined && meta.book === "core" && !soldThisBatch.has(sym)) continue;
          const s = symMap.get(sym)!;
          if (tryEmitBuyTargetVal(sym, coreTargetVal, "core", Math.min(s.l, s.prevL))) {
            activeCoreCount += 1;
          }
        }
      } else {
        let satAdded = 0;
        for (let i = 0; i < satCandidateList.length && satAdded < satSlotsAvail; i++) {
          const cand = satCandidateList[i];
          const satTargetVal = BigInt(Math.floor(cand.qSatUsdc * quoteDiv));
          if (tryEmitBuyTargetVal(cand.symbol, satTargetVal, "sat", cand.l2)) {
            satAdded += 1;
          }
        }
      }
    }

    // 9. Pace-Gated Cadence Floor (G_PACE = 6)
    if (
      sellOrders.length === 0 &&
      buyOrders.length === 0 &&
      quietBars >= G_PACE &&
      totalFills * G_PACE < liveBars &&
      maxOrdersPerBar >= 1
    ) {
      let pingDone = false;

      // Primary: buy $2.00 on deepest UNHELD present symbol preferring 1-hop (never disturbs held Core/Sat slots)
      if (availCash >= PING_AVAIL_FLOOR && preSellOpenSymbols.size < maxOpenPositions) {
        let bestPingSym: string | null = null;
        let bestPingScore = -1;

        for (let i = 0; i < M; i++) {
          const sym = sortedSymbols[i];
          if (heldQtyMap.has(sym) || soldThisBatch.has(sym) || preSellOpenSymbols.has(sym)) continue;
          const s = symMap.get(sym)!;
          if (!s.initialized || !s.presentToday || s.lastCloseBig === null) continue;
          const score = (s.hops === 1 ? 1e12 : 0) + s.dEff;
          if (score > bestPingScore) {
            bestPingScore = score;
            bestPingSym = sym;
          }
        }

        if (bestPingSym !== null && minOrderFloor <= availCash && minOrderFloor <= maxWeightVal) {
          const sPing = symMap.get(bestPingSym)!;
          buyOrders.push({
            side: "buy",
            client_id: nextClientId(),
            symbol: bestPingSym,
            notional_quote_units: minOrderFloor.toString(),
            max_slippage_bps: BUY_MAX_SLIPPAGE_BPS,
          });
          availCash -= minOrderFloor;
          preSellOpenSymbols.add(bestPingSym);
          pendingIntents.set(bestPingSym, {
            book: "ping",
            signalHigh: sPing.h,
            signalL2: Math.min(sPing.l, sPing.prevL),
            signalClose: sPing.c,
          });
          pingDone = true;
        }
      }

      if (!pingDone) {
        // Fallback: ~$2.05 micro-trim of largest held present position if cash < $5 or slots full
        let bestSym: string | null = null;
        let bestVal = 0n;
        for (let i = 0; i < M; i++) {
          const sym = sortedSymbols[i];
          const qty = heldQtyMap.get(sym) ?? 0n;
          if (qty <= 0n) continue;
          const s = symMap.get(sym)!;
          if (!s.initialized || !s.presentToday || s.lastCloseBig === null) continue;
          const val = posValueQuote(qty, s.lastCloseBig, s);
          if (val > bestVal) {
            bestVal = val;
            bestSym = sym;
          }
        }

        if (bestSym !== null) {
          const sBest = symMap.get(bestSym)!;
          const heldQty = heldQtyMap.get(bestSym)!;
          const closeBig = sBest.lastCloseBig!;
          const targetSellQuote = 2_050_000n > minOrderFloor ? 2_050_000n : minOrderFloor;
          const num = targetSellQuote * sBest.valDen;
          const den = closeBig * sBest.valNum;
          let sellQty = (num + den - 1n) / den;

          if (sellQty >= heldQty) {
            sellQty = heldQty;
          } else {
            const checkVal = posValueQuote(sellQty, closeBig, sBest);
            if (checkVal < minNotionalBig) {
              sellQty = heldQty;
            }
          }

          if (sellQty > 0n) {
            sellOrders.push({
              side: "sell",
              client_id: nextClientId(),
              symbol: bestSym,
              qty: sellQty.toString(),
              max_slippage_bps: SELL_MAX_SLIPPAGE_BPS,
            });
          }
        }
      }
    }

    const orders: WireOrder[] = [...sellOrders, ...buyOrders];
    if (orders.length > 0) {
      quietBars = 0;
    } else {
      quietBars += 1;
    }

    const replyLine = JSON.stringify({
      type: "reply",
      seq: batch.seq,
      orders,
    });

    if (process.stdout.write(`${replyLine}\n`) === false) {
      await new Promise<void>((resolve) => process.stdout.once("drain", resolve));
    }
  }
}

await main();
