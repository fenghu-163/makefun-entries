// Deterministic Pump.fun replay trading bot implementing agent-fun/replay/v2.
// Architecture: 2-sleeve isolated orthogonal portfolio (graduation magnet
// with causal breakout confirmation and paced qualifying scout) with strict
// per-sleeve entry isolation, in-place scout promotion, two-phase preemption,
// and offset-safe reserve-cap accounting.
// Node 22 erasable TypeScript only; built-in modules only.

import { createInterface } from 'node:readline';

const PROTOCOL = 'agent-fun/replay/v2';
const LAMPORTS_N = 1_000_000_000;
const BPS = 10_000n;

// Causal strategy parameters (8 economic parameters, plateau-centered)
const MAG_RQ_MIN = 51;
const MAG_RQ_MAX = 64;
const MAG_MAX_S0_RQ = 35;
const MAG_MIN_PEAK_FRAC = 0.95;
const MAG_MIN_NET_30 = 3.0;
const MAG_MIN_NET_300 = 8.0;
const MAG_BUDGET_BPS = 2200n;
const MAG_MAX_SOL_LAMPORTS = 2_500_000_000n;
const MAG_TP = 0.38;
const MAG_TP_RQ = 76;
const MAG_SL = 0.17;
const MAG_MAX_HOLD = 1500;

// Fixed protocol, hygiene, and qualifying-scout constants
const MIN_AGE_SLOTS = 5;
const MAG_FAST_FLOW_WIN = 30;
const MAG_MID_FLOW_WIN = 40;
const MAG_SLOW_FLOW_WIN = 300;
const ADD_MAX_SLOTS = 12;
const ADD_SPOT_MIN_RATIO = 0.95;
const ADD_SPOT_MAX_RATIO = 1.08;
const ORDER_RESERVE_BPS = 98n;
const MIN_BUY_LAMPORTS = 10_500_000n;
const QUALIFY_BUY_LAMPORTS = 10_000_000n;
const CASH_BUFFER_LAMPORTS = 2_000_000n;
const MAX_SLIPPAGE_BPS = 10_000;
const CURVE_FEE_BPS = 125n;

const SCOUT_SOL_LAMPORTS = 12_000_000n;
const SCOUT_TP = 0.18;
const SCOUT_SL = 0.12;
const SCOUT_MAX_HOLD = 200;
const SCOUT_MIN_RQ = 2.5;
const SCOUT_MAX_RQ = 15;
const SCOUT_HI_WIN = 65;
const SCOUT_FLOW_WIN = 10;
const SCOUT_MIN_BUYERS = 12;
const SCOUT_DIP_MIN = 0.15;
const SCOUT_DIP_MAX = 0.48;
const SCOUT_DIP_MIN_NET = 0.15;
const SCOUT_ORG_MAX_S0 = 8;
const SCOUT_ORG_MIN_BUYERS = 20;
const SCOUT_ORG_MIN_NET40 = 0.5;
const TARGET_QUAL_MINTS = 34;
const PACE_SLOTS = 100_000;
const MAX_SCOUTS = 2;
const RESERVE_CORE_SLOTS = 3;

const KEEP_WIN = 310;

type Sleeve = 'M' | 'S';

interface HelloMsg {
  type: 'hello';
  protocol: string;
  seed: string;
  capital: { lamports: string };
  caps: {
    max_open_positions: number;
    max_order_bps_of_real_reserve: number;
    max_orders_per_batch: number;
  };
  fees: {
    base_fee_lamports: string;
    priority_fee_lamports: string;
  };
}

interface ChainEvent {
  event: 'CreateEvent' | 'TradeEvent' | 'CompleteEvent';
  slot: number;
  mint: string;
  creator?: string;
  user?: string;
  is_buy?: boolean;
  quote_amount?: string;
  sol_amount?: string;
  virtual_quote_reserves?: string;
  virtual_token_reserves?: string;
  real_quote_reserves?: string;
  real_token_reserves?: string;
}

interface MarkMsg {
  mint: string;
  slot: number;
  virtual_token_reserves: string;
  virtual_quote_reserves: string;
  real_token_reserves: string;
  real_quote_reserves: string;
}

interface FillMsg {
  client_id: string;
  mint: string;
  side: 'buy' | 'sell';
  status: 'filled' | 'rejected' | 'failed';
  slot: number;
  quote_lamports: string;
  token_amount: string;
}

interface AccountPosition {
  mint: string;
  token_amount: string;
  cost_lamports: string;
}

interface BatchMsg {
  type: 'batch';
  seq: number;
  slot: number;
  events: ChainEvent[];
  marks: MarkMsg[];
  fills: FillMsg[];
  account: {
    cash_lamports: string;
    positions: AccountPosition[];
  };
}

interface DoneMsg {
  type: 'done';
  seq: number;
}

interface BuyOrder {
  side: 'buy';
  client_id: string;
  mint: string;
  quote_lamports: string;
  max_slippage_bps: number;
}

interface SellOrder {
  side: 'sell';
  client_id: string;
  mint: string;
  token_amount: string;
  max_slippage_bps: number;
}

type Order = BuyOrder | SellOrder;

interface PositionState {
  tokens: bigint;
  cost: bigint;
}

interface CurveState {
  vq: bigint;
  vt: bigint;
  rq: bigint;
  rt: bigint;
  reservesSlot: number;
  complete: boolean;
}

interface PendingOrder {
  clientId: string;
  mint: string;
  side: 'buy' | 'sell';
  lamports: bigint;
}

interface RecentTrade {
  slot: number;
  isBuy: boolean;
  sol: number;
  sp: number;
}

interface MintMeta {
  mint: string;
  createSlot: number;
  creator: string;
  complete: boolean;
  s0Rq: number;
  peakRq: number;
  devSold: boolean;
  rq: number;
  vq: number;
  vt: number;
  rawRqBig: bigint;
  buyers: Set<string>;
  lastIsBuy: boolean;
  lastSlot: number;
  recent: RecentTrade[];
  recentHead: number;
  enteredM: boolean;
  enteredS: boolean;
}

interface HeldMeta {
  sleeve: Sleeve;
  entrySlot: number;
  entrySpot: number;
  budget: bigint;
  committed: bigint;
  exiting: boolean;
}

interface QuoteOffset {
  q: bigint;
  t: bigint;
}

interface LiqVal {
  net: bigint;
  rq: bigint;
  sp: number;
  clamped: bigint;
}

interface RecentStats {
  hiSp: number;
  net10: number;
  net30: number;
  net40: number;
  net300: number;
}

interface Candidate {
  mint: string;
  m: MintMeta;
  sleeve: Sleeve;
  prio: number;
  score: number;
}

let cashLamports = 0n;
let txFeeLamports = 105_000n;
let maxOpenPositions = 5;
let maxOrdersPerBatch = 16;
let orderSeq = 0;
let firstSlot: number | null = null;

const positions = new Map<string, PositionState>();
const curves = new Map<string, CurveState>();
const pending = new Map<string, PendingOrder>();
const mints = new Map<string, MintMeta>();
const held = new Map<string, HeldMeta>();
const qualifiedMints = new Set<string>();
const cumBuyByMint = new Map<string, bigint>();
const ownOffset = new Map<string, QuoteOffset>();

function nextClientId(): string {
  orderSeq += 1;
  return `o${orderSeq}`;
}

function getOrCreateCurve(mint: string, slot: number): CurveState {
  let c = curves.get(mint);
  if (c !== undefined) return c;
  c = { vq: 0n, vt: 0n, rq: 0n, rt: 0n, reservesSlot: slot, complete: false };
  curves.set(mint, c);
  return c;
}

function getOrCreateOffset(mint: string): QuoteOffset {
  let off = ownOffset.get(mint);
  if (off !== undefined) return off;
  off = { q: 0n, t: 0n };
  ownOffset.set(mint, off);
  return off;
}

function computeFreeCash(): bigint {
  let free = cashLamports;
  for (const po of pending.values()) {
    free -= txFeeLamports;
    if (po.side === 'buy') free -= po.lamports;
  }
  return free;
}

function computeCommittedSlots(): number {
  const open = new Set<string>(positions.keys());
  for (const po of pending.values()) {
    if (po.side === 'buy') open.add(po.mint);
  }
  return open.size;
}

function computeRecentStats(m: MintMeta, slot: number): RecentStats {
  let hiSp = 0;
  let b10 = 0;
  let s10 = 0;
  let b30 = 0;
  let s30 = 0;
  let b40 = 0;
  let s40 = 0;
  let b300 = 0;
  let s300 = 0;
  const arr = m.recent;
  for (let i = arr.length - 1; i >= m.recentHead; i -= 1) {
    const r = arr[i]!;
    const dt = slot - r.slot;
    if (dt > MAG_SLOW_FLOW_WIN) break;
    if (r.isBuy) b300 += r.sol;
    else s300 += r.sol;
    if (dt <= SCOUT_HI_WIN && r.sp > hiSp) hiSp = r.sp;
    if (dt <= MAG_MID_FLOW_WIN) {
      if (r.isBuy) b40 += r.sol;
      else s40 += r.sol;
    }
    if (dt <= MAG_FAST_FLOW_WIN) {
      if (r.isBuy) b30 += r.sol;
      else s30 += r.sol;
    }
    if (dt <= SCOUT_FLOW_WIN) {
      if (r.isBuy) b10 += r.sol;
      else s10 += r.sol;
    }
  }
  return {
    hiSp,
    net10: b10 - s10,
    net30: b30 - s30,
    net40: b40 - s40,
    net300: b300 - s300,
  };
}

function computeLiqVal(mint: string, tokens: bigint, markMap: Map<string, MarkMsg>): LiqVal {
  const mk = markMap.get(mint);
  const c = curves.get(mint);
  const vq = mk !== undefined ? BigInt(mk.virtual_quote_reserves) : c !== undefined ? c.vq : 0n;
  const vt = mk !== undefined ? BigInt(mk.virtual_token_reserves) : c !== undefined ? c.vt : 0n;
  const rq = mk !== undefined ? BigInt(mk.real_quote_reserves) : c !== undefined ? c.rq : 0n;
  if (tokens <= 0n || vt + tokens <= 0n) {
    return { net: 0n, rq, sp: vt > 0n ? Number(vq) / Number(vt) : 0, clamped: 0n };
  }
  let qty = tokens;
  let q = (qty * vq) / (vt + qty);
  if (q > rq) {
    if (vq <= rq || rq <= 0n) {
      return { net: 0n, rq, sp: vt > 0n ? Number(vq) / Number(vt) : 0, clamped: 0n };
    }
    qty = (vt * rq) / (vq - rq);
    if (qty > tokens) qty = tokens;
    while (qty > 0n && (qty * vq) / (vt + qty) > rq) {
      qty -= 1n;
    }
    q = (qty * vq) / (vt + qty);
  }
  const fee = (q * CURVE_FEE_BPS + BPS - 1n) / BPS;
  const net = q - fee - txFeeLamports;
  return { net: net > 0n ? net : 0n, rq, sp: Number(vq) / Number(vt), clamped: qty };
}

function computeSafeBuyCap(mint: string, markMap: Map<string, MarkMsg>): bigint {
  const mk = markMap.get(mint);
  const c = curves.get(mint);
  if (c === undefined || c.complete) return 0n;
  let rq = mk !== undefined ? BigInt(mk.real_quote_reserves) : c.rq;
  if (mk === undefined) {
    const off = ownOffset.get(mint);
    if (off !== undefined && off.q < 0n) {
      rq += off.q;
      if (rq < 0n) rq = 0n;
    }
  }
  return (rq * ORDER_RESERVE_BPS) / BPS;
}

function hasPendingForMint(mint: string): boolean {
  for (const po of pending.values()) {
    if (po.mint === mint) return true;
  }
  return false;
}

function hasPendingBuyForMint(mint: string): boolean {
  for (const po of pending.values()) {
    if (po.mint === mint && po.side === 'buy') return true;
  }
  return false;
}

function handleBatch(batch: BatchMsg): Order[] {
  const slot = batch.slot;
  if (firstSlot === null) firstSlot = slot;

  // 1a. Reconcile authoritative account and clear resolved pending orders
  for (const f of batch.fills) {
    pending.delete(f.client_id);
  }
  cashLamports = BigInt(batch.account.cash_lamports);
  positions.clear();
  for (const p of batch.account.positions) {
    const tokens = BigInt(p.token_amount);
    if (tokens > 0n) {
      positions.set(p.mint, { tokens, cost: BigInt(p.cost_lamports) });
    }
  }

  // 1b. Process fill effects on offsets, qualifying mint set, and sleeve state
  for (const f of batch.fills) {
    if (f.status === 'filled') {
      const q = BigInt(f.quote_lamports);
      const t = BigInt(f.token_amount);
      const off = getOrCreateOffset(f.mint);
      if (f.side === 'buy') {
        cumBuyByMint.set(f.mint, (cumBuyByMint.get(f.mint) ?? 0n) + q);
        off.q += (q * 10_000n) / 10_125n;
        off.t += t;
      } else {
        // Conservative upper bound on quote removed from curve (valid for 1x and 2x fee sweeps)
        off.q -= (q * 10_000n) / 9750n + 10_000n;
        off.t -= t;
        if (!positions.has(f.mint) && (cumBuyByMint.get(f.mint) ?? 0n) >= QUALIFY_BUY_LAMPORTS) {
          qualifiedMints.add(f.mint);
        }
      }
    }
    const h = held.get(f.mint);
    if (h !== undefined) {
      if (f.side === 'sell') {
        h.exiting = false;
        if (!positions.has(f.mint)) held.delete(f.mint);
      } else if (f.status !== 'filled' && !positions.has(f.mint)) {
        if (!hasPendingForMint(f.mint)) held.delete(f.mint);
      }
    }
  }
  for (const mint of [...held.keys()]) {
    if (!positions.has(mint) && !hasPendingBuyForMint(mint)) {
      held.delete(mint);
    }
  }

  // 2. Apply batch.events FIRST (raw reserves and causal microstructure state)
  const touched = new Set<string>();
  for (const e of batch.events) {
    touched.add(e.mint);
    if (e.event === 'CreateEvent') {
      const c = getOrCreateCurve(e.mint, e.slot);
      if (e.virtual_quote_reserves !== undefined) c.vq = BigInt(e.virtual_quote_reserves);
      if (e.virtual_token_reserves !== undefined) c.vt = BigInt(e.virtual_token_reserves);
      if (e.real_token_reserves !== undefined) c.rt = BigInt(e.real_token_reserves);
      c.rq = 0n;
      c.reservesSlot = e.slot;
      c.complete = false;

      mints.set(e.mint, {
        mint: e.mint,
        createSlot: e.slot,
        creator: e.creator ?? '',
        complete: false,
        s0Rq: 0,
        peakRq: 0,
        devSold: false,
        rq: 0,
        vq: Number(e.virtual_quote_reserves ?? '0'),
        vt: Number(e.virtual_token_reserves ?? '0'),
        rawRqBig: 0n,
        buyers: new Set<string>(),
        lastIsBuy: false,
        lastSlot: e.slot,
        recent: [],
        recentHead: 0,
        enteredM: false,
        enteredS: false,
      });
    } else if (e.event === 'TradeEvent') {
      const c = getOrCreateCurve(e.mint, e.slot);
      if (e.virtual_quote_reserves !== undefined) c.vq = BigInt(e.virtual_quote_reserves);
      if (e.virtual_token_reserves !== undefined) c.vt = BigInt(e.virtual_token_reserves);
      if (e.real_quote_reserves !== undefined) c.rq = BigInt(e.real_quote_reserves);
      if (e.real_token_reserves !== undefined) c.rt = BigInt(e.real_token_reserves);
      c.reservesSlot = e.slot;

      const m = mints.get(e.mint);
      if (m === undefined) continue;
      const age = e.slot - m.createSlot;
      const rqBig = BigInt(e.real_quote_reserves ?? '0');
      const rq = Number(rqBig) / LAMPORTS_N;
      const vq = Number(e.virtual_quote_reserves ?? '0');
      const vt = Number(e.virtual_token_reserves ?? '0');
      const sol = Number(e.quote_amount ?? e.sol_amount ?? '0') / LAMPORTS_N;
      const user = e.user ?? '';
      const isBuy = Boolean(e.is_buy);

      m.rq = rq;
      m.vq = vq;
      m.vt = vt;
      m.rawRqBig = rqBig;
      if (rq > m.peakRq) m.peakRq = rq;
      m.lastIsBuy = isBuy;
      m.lastSlot = e.slot;
      if (age === 0) m.s0Rq = rq;
      if (isBuy) {
        if (user !== m.creator) m.buyers.add(user);
      } else if (user === m.creator) {
        m.devSold = true;
      }
      if (vt > 0) {
        m.recent.push({ slot: e.slot, isBuy, sol, sp: vq / vt });
      }
    } else if (e.event === 'CompleteEvent') {
      const c = getOrCreateCurve(e.mint, e.slot);
      c.complete = true;
      const m = mints.get(e.mint);
      if (m !== undefined) m.complete = true;
    }
  }

  // 3. Apply batch.marks LAST so held/active reserves match offset-adjusted reserves exactly
  const markMap = new Map<string, MarkMsg>();
  for (const mk of batch.marks) {
    markMap.set(mk.mint, mk);
    const c = getOrCreateCurve(mk.mint, mk.slot);
    if (mk.slot >= c.reservesSlot) {
      c.vq = BigInt(mk.virtual_quote_reserves);
      c.vt = BigInt(mk.virtual_token_reserves);
      c.rq = BigInt(mk.real_quote_reserves);
      c.rt = BigInt(mk.real_token_reserves);
      c.reservesSlot = mk.slot;
    }
    const m = mints.get(mk.mint);
    if (m !== undefined && mk.slot === m.lastSlot) {
      const off = getOrCreateOffset(mk.mint);
      off.q = BigInt(mk.real_quote_reserves) - m.rawRqBig;
    }
  }

  // Prune rolling trade buffers for touched mints
  for (const mint of touched) {
    const m = mints.get(mint);
    if (m === undefined) continue;
    let rh = m.recentHead;
    const arr = m.recent;
    while (rh < arr.length && slot - arr[rh]!.slot > KEEP_WIN) {
      rh += 1;
    }
    m.recentHead = rh;
    if (rh > 128 && rh * 2 >= arr.length) {
      m.recent = arr.slice(rh);
      m.recentHead = 0;
    }
  }

  // Live liquidation-valued equity
  let equity = cashLamports;
  for (const [mint, pos] of positions) {
    equity += computeLiqVal(mint, pos.tokens, markMap).net;
  }

  const pendingMints = new Set<string>();
  for (const po of pending.values()) {
    pendingMints.add(po.mint);
  }

  const orders: Order[] = [];
  let freeCash = computeFreeCash();
  let openSlots = computeCommittedSlots();

  const emitBuy = (mint: string, quoteLamports: bigint): void => {
    const clientId = nextClientId();
    orders.push({
      side: 'buy',
      client_id: clientId,
      mint,
      quote_lamports: quoteLamports.toString(),
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    });
    pending.set(clientId, { clientId, mint, side: 'buy', lamports: quoteLamports });
    freeCash -= quoteLamports + txFeeLamports;
    pendingMints.add(mint);
  };

  const emitSell = (mint: string, tokenAmount: bigint): void => {
    const clientId = nextClientId();
    orders.push({
      side: 'sell',
      client_id: clientId,
      mint,
      token_amount: tokenAmount.toString(),
      max_slippage_bps: MAX_SLIPPAGE_BPS,
    });
    pending.set(clientId, { clientId, mint, side: 'sell', lamports: 0n });
    freeCash -= txFeeLamports;
    pendingMints.add(mint);
  };

  // Priority 1: In-place Scout -> Magnet promotion and sleeve exits
  const heldKeys = [...positions.keys()].sort();
  for (const mint of heldKeys) {
    if (orders.length >= maxOrdersPerBatch) break;
    const pos = positions.get(mint)!;
    const c = curves.get(mint);
    if (c === undefined || c.complete) continue;
    const h = held.get(mint);
    const m = mints.get(mint);
    if (h === undefined || h.exiting || pendingMints.has(mint)) continue;

    if (h.sleeve === 'S' && m !== undefined && !m.enteredM) {
      const rs = computeRecentStats(m, slot);
      if (
        m.rq >= MAG_RQ_MIN &&
        m.rq <= MAG_RQ_MAX &&
        m.s0Rq <= MAG_MAX_S0_RQ &&
        m.rq >= MAG_MIN_PEAK_FRAC * m.peakRq &&
        rs.net30 >= MAG_MIN_NET_30 &&
        rs.net300 >= MAG_MIN_NET_300
      ) {
        const lv0 = computeLiqVal(mint, pos.tokens, markMap);
        h.sleeve = 'M';
        h.entrySlot = slot;
        h.entrySpot = lv0.sp;
        let bgt = (equity * MAG_BUDGET_BPS) / BPS;
        if (bgt > MAG_MAX_SOL_LAMPORTS) bgt = MAG_MAX_SOL_LAMPORTS;
        h.budget = bgt;
        h.committed = pos.cost;
        m.enteredM = true;
        continue;
      }
    }

    const lv = computeLiqVal(mint, pos.tokens, markMap);
    if (lv.clamped <= 0n) continue;
    const cost = pos.cost;
    const gain = cost > 0n ? Number(lv.net - cost) / Number(cost) : 0;
    const ageHeld = slot - h.entrySlot;
    const rqSol = Number(lv.rq) / LAMPORTS_N;

    let shouldExit = false;
    if (h.sleeve === 'M') {
      if (gain >= MAG_TP) shouldExit = true;
      else if (rqSol >= MAG_TP_RQ && gain >= 0.10) shouldExit = true;
      else if (gain <= -MAG_SL) shouldExit = true;
      else if (ageHeld >= MAG_MAX_HOLD) shouldExit = true;
    } else {
      if (gain >= SCOUT_TP) shouldExit = true;
      else if (gain <= -SCOUT_SL) shouldExit = true;
      else if (ageHeld >= SCOUT_MAX_HOLD) shouldExit = true;
    }

    if (shouldExit && freeCash >= txFeeLamports) {
      emitSell(mint, lv.clamped);
      h.exiting = true;
    }
  }

  // Priority 2: Consecutive-batch add-ons for Magnet core sleeve (M)
  for (const mint of heldKeys) {
    if (orders.length >= maxOrdersPerBatch) break;
    const h = held.get(mint);
    const m = mints.get(mint);
    if (h === undefined || m === undefined || m.complete || h.exiting || pendingMints.has(mint) || h.sleeve === 'S') {
      continue;
    }
    if (h.committed >= h.budget - 10_000_000n) continue;
    if (slot - h.entrySlot > ADD_MAX_SLOTS) continue;
    const pos = positions.get(mint)!;
    const lv = computeLiqVal(mint, pos.tokens, markMap);
    if (h.entrySpot > 0 && (lv.sp > h.entrySpot * ADD_SPOT_MAX_RATIO || lv.sp < h.entrySpot * ADD_SPOT_MIN_RATIO)) {
      continue;
    }
    if (m.rq > MAG_RQ_MAX) continue;
    const rs = computeRecentStats(m, slot);
    if (rs.net30 < 0) continue;

    let want = h.budget - h.committed;
    const bCap = computeSafeBuyCap(mint, markMap);
    if (want > bCap) want = bCap;
    const maxCash = freeCash - txFeeLamports - CASH_BUFFER_LAMPORTS;
    if (want > maxCash) want = maxCash;
    if (want < MIN_BUY_LAMPORTS) continue;
    emitBuy(mint, want);
    h.committed += want;
  }

  // Priority 3: Evaluate isolated candidates across touched mints
  let activeScouts = 0;
  for (const h of held.values()) {
    if (h.sleeve === 'S' && !h.exiting) activeScouts += 1;
  }
  const elapsedRaw = (slot - firstSlot) / PACE_SLOTS;
  const elapsedFrac = Math.min(1, Math.max(0.05, elapsedRaw));
  const wantScout =
    qualifiedMints.size < TARGET_QUAL_MINTS &&
    qualifiedMints.size < Math.ceil(TARGET_QUAL_MINTS * elapsedFrac) + 3;

  const cands: Candidate[] = [];
  for (const mint of touched) {
    if (positions.has(mint) || pendingMints.has(mint) || held.has(mint)) continue;
    const m = mints.get(mint);
    const c = curves.get(mint);
    if (m === undefined || c === undefined || m.complete || c.complete) continue;
    if (slot - m.createSlot < MIN_AGE_SLOTS) continue;
    const rs = computeRecentStats(m, slot);
    const sp = m.vt > 0 ? m.vq / m.vt : 0;

    if (
      !m.enteredM &&
      m.rq >= MAG_RQ_MIN &&
      m.rq <= MAG_RQ_MAX &&
      m.s0Rq <= MAG_MAX_S0_RQ &&
      m.rq >= MAG_MIN_PEAK_FRAC * m.peakRq &&
      rs.net30 >= MAG_MIN_NET_30 &&
      rs.net300 >= MAG_MIN_NET_300
    ) {
      cands.push({ mint, m, sleeve: 'M', prio: 3, score: m.rq });
      continue;
    }
    if (
      wantScout &&
      !m.enteredS &&
      !m.enteredM &&
      !qualifiedMints.has(mint) &&
      activeScouts < MAX_SCOUTS
    ) {
      if (m.rq >= SCOUT_MIN_RQ && m.rq < SCOUT_MAX_RQ && m.buyers.size >= SCOUT_MIN_BUYERS && m.lastIsBuy) {
        const dd = rs.hiSp > 0 ? 1 - sp / rs.hiSp : 0;
        const dipOk = dd >= SCOUT_DIP_MIN && dd <= SCOUT_DIP_MAX && rs.net10 >= SCOUT_DIP_MIN_NET;
        const orgOk = !m.devSold && m.s0Rq <= SCOUT_ORG_MAX_S0 && m.buyers.size >= SCOUT_ORG_MIN_BUYERS && rs.net40 >= SCOUT_ORG_MIN_NET40;
        if (dipOk || orgOk) {
          cands.push({ mint, m, sleeve: 'S', prio: 1, score: m.rq });
        }
      }
    }
  }
  cands.sort((a, b) => b.prio - a.prio || b.score - a.score || (a.mint < b.mint ? -1 : a.mint > b.mint ? 1 : 0));

  // Two-phase preemption: if slots full and Magnet wants in, sell a non-exiting Scout first
  if (openSlots >= maxOpenPositions && cands.some((x) => x.sleeve === 'M') && orders.length < maxOrdersPerBatch) {
    for (const mint of heldKeys) {
      const h = held.get(mint);
      if (h !== undefined && h.sleeve === 'S' && !h.exiting && !pendingMints.has(mint)) {
        const pos = positions.get(mint)!;
        const lv = computeLiqVal(mint, pos.tokens, markMap);
        if (lv.clamped > 0n && freeCash >= txFeeLamports) {
          emitSell(mint, lv.clamped);
          h.exiting = true;
          break;
        }
      }
    }
  }

  // Priority 4: New entries respecting isolated sleeve slot budgets
  for (const cd of cands) {
    if (orders.length >= maxOrdersPerBatch || openSlots >= maxOpenPositions) break;
    if (cd.sleeve === 'S' && (activeScouts >= MAX_SCOUTS || openSlots >= maxOpenPositions - RESERVE_CORE_SLOTS)) {
      continue;
    }

    let budget: bigint;
    if (cd.sleeve === 'M') {
      budget = (equity * MAG_BUDGET_BPS) / BPS;
      if (budget > MAG_MAX_SOL_LAMPORTS) budget = MAG_MAX_SOL_LAMPORTS;
    } else {
      budget = SCOUT_SOL_LAMPORTS;
    }

    let want = budget;
    const bCap = computeSafeBuyCap(cd.mint, markMap);
    if (want > bCap) want = bCap;
    const maxCash = freeCash - txFeeLamports - CASH_BUFFER_LAMPORTS;
    if (want > maxCash) want = maxCash;
    if (want < MIN_BUY_LAMPORTS) continue;

    emitBuy(cd.mint, want);
    held.set(cd.mint, {
      sleeve: cd.sleeve,
      entrySlot: slot,
      entrySpot: cd.m.vt > 0 ? cd.m.vq / cd.m.vt : 0,
      budget,
      committed: want,
      exiting: false,
    });
    if (cd.sleeve === 'M') cd.m.enteredM = true;
    else cd.m.enteredS = true;
    openSlots += 1;
    if (cd.sleeve === 'S') activeScouts += 1;
  }

  return orders;
}

const rl = createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

let closed = false;

rl.on('line', (raw: string) => {
  if (closed) return;
  const line = raw.trim();
  if (line.length === 0) return;
  const msg = JSON.parse(line) as HelloMsg | BatchMsg | DoneMsg;
  if (msg.type === 'hello') {
    if (msg.protocol !== PROTOCOL) {
      throw new Error(`Unsupported protocol: ${msg.protocol}`);
    }
    cashLamports = BigInt(msg.capital.lamports);
    txFeeLamports = BigInt(msg.fees.base_fee_lamports) + BigInt(msg.fees.priority_fee_lamports);
    maxOpenPositions = msg.caps.max_open_positions;
    maxOrdersPerBatch = msg.caps.max_orders_per_batch;
  } else if (msg.type === 'batch') {
    const orders = handleBatch(msg);
    process.stdout.write(`${JSON.stringify({ type: 'reply', seq: msg.seq, orders })}\n`);
  } else if (msg.type === 'done') {
    closed = true;
    rl.close();
    process.stdin.pause();
    process.stdin.destroy();
  }
});
