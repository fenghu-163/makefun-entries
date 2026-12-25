// Single-Shot Panic-Rebound Liquidity Sleeve (v3)
// Strictly deterministic, zero-dependency, erasable TypeScript for agent-fun/replay/v2.

import { createInterface } from 'node:readline';
import process from 'node:process';

const PROTOCOL = 'agent-fun/replay/v2';
const MAX_BOT_LINE_BYTES = 65_536;
const BPS = 10_000n;
const SOL = 1_000_000_000n;
const DEFAULT_REF_SUPPLY = 793_100_000_000_000n;
const COUNTED_MINT_FLOOR = 10_000_000n;

// Universal & Panic-Rebound Entry Parameters
const MAX_FEE_BPS = 300n;
const MIN_IN_WINDOW_TRADES = 6;
const MIN_NON_CREATOR_BUYERS = 5;
const ENTRY_MIN_RQ = 15_000_000_000n;
const ENTRY_MAX_RQ = 72_000_000_000n;
const PRICE_LOOKBACK_SLOTS = 80;
const FLUSH_UPPER_RATIO_BPS = 7_500n; // <= 75% of 80s high (>= 25% price flush)
const FLUSH_LOWER_RATIO_BPS = 4_500n; // >= 45% of 80s high (<= 55% price flush)

// Sizing & Portfolio Risk Controls
const BASE_BUY_CLIP = 350_000_000n;
const MIN_BUY_CLIP = 80_000_000n;
const MAX_PORTFOLIO_COST = 1_800_000_000n;
const ENTRY_MAX_SLIPPAGE_BPS = 700;

// Exit State Machine Thresholds
const HARD_STOP_ROI_BPS = -1200;
const TAKE_PROFIT_ROI_BPS = 1700;
const MAX_HOLD_SLOTS = 80;
const GRAD_PROTECT_RQ = 74_000_000_000n;

interface HelloMsg {
  type: 'hello';
  protocol: string;
  seed: string;
  capital: { lamports: string };
  caps: {
    max_open_positions: number;
    max_order_bps_of_real_reserve: number;
    max_orders_per_batch: number;
    shorts: boolean;
    leverage: boolean;
  };
  latency_slots: number;
  fees: {
    protocol_bps_fallback: number;
    creator_bps_fallback: number;
    base_fee_lamports: string;
    priority_fee_lamports: string;
    failed_tx_bps: number;
  };
}

interface CreateEventMsg {
  event: 'CreateEvent';
  mint: string;
  creator: string;
  user: string;
  virtual_token_reserves: string;
  virtual_sol_reserves: string;
  virtual_quote_reserves?: string;
  real_token_reserves: string;
  token_total_supply: string;
  creator_fee_bps?: string;
  slot: number;
}

interface TradeEventMsg {
  event: 'TradeEvent';
  mint: string;
  sol_amount: string;
  quote_amount?: string;
  token_amount: string;
  is_buy: boolean;
  user: string;
  virtual_sol_reserves: string;
  virtual_quote_reserves?: string;
  virtual_token_reserves: string;
  real_sol_reserves: string;
  real_quote_reserves?: string;
  real_token_reserves: string;
  fee_basis_points: string;
  creator: string;
  creator_fee_basis_points: string;
  slot: number;
}

interface CompleteEventMsg {
  event: 'CompleteEvent';
  mint: string;
  slot: number;
}

type ChainEventMsg = CreateEventMsg | TradeEventMsg | CompleteEventMsg;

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
  reason: string | null;
  decided_slot: number;
  slot: number;
  quote_lamports: string;
  token_amount: string;
  fee_lamports: string;
  tx_fee_lamports: string;
  fee_fallback: boolean;
}

interface PositionMsg {
  mint: string;
  token_amount: string;
  cost_lamports: string;
}

interface AccountMsg {
  cash_lamports: string;
  positions: PositionMsg[];
}

interface BatchMsg {
  type: 'batch';
  seq: number;
  slot: number;
  events: ChainEventMsg[];
  marks: MarkMsg[];
  fills: FillMsg[];
  account: AccountMsg;
}

interface BuyOrderWire {
  side: 'buy';
  client_id: string;
  mint: string;
  quote_lamports: string;
  max_slippage_bps: number;
}

interface SellOrderWire {
  side: 'sell';
  client_id: string;
  mint: string;
  token_amount: string;
  max_slippage_bps: number;
}

type OrderWire = BuyOrderWire | SellOrderWire;

interface PricePoint {
  slot: number;
  vq: bigint;
  vt: bigint;
}

interface SlotVqPoint {
  slot: number;
  vq: bigint;
}

interface InFlightBuy {
  client_id: string;
  mint: string;
  spend: bigint;
}

interface MintState {
  mint: string;
  creator: string;
  is_complete: boolean;
  traded_done: boolean;

  in_window_trades: number;
  last_trade_is_buy: boolean;
  last_trade_slot: number;
  non_creator_buyers: Set<string>;

  // Raw public chain reserves
  vq: bigint;
  vt: bigint;
  rq: bigint;
  rt: bigint;

  // Bot's own net impact offset & effective reserves matching sim/engine.ts
  bot_offset_q: bigint;
  bot_offset_t: bigint;
  eff_vq: bigint;
  eff_vt: bigint;
  eff_rq: bigint;
  eff_rt: bigint;

  fee_bps: bigint;

  // Rolling 80-slot monotonic-decreasing max spot-price deque (vq / vt)
  price_max_80s: PricePoint[];
  head_price_80s: number;

  // Rolling 30-slot monotonic-decreasing max vq deque for >40% crash creator blacklist
  vq_max_30s: SlotVqPoint[];
  head_vq_30s: number;
  counted_crash_rug: boolean;
  counted_creator_sell_rug: boolean;
  creator_sold_ever: boolean;

  // Position & single-unit exit state
  position_open: boolean;
  held_tokens: bigint;
  open_cost_lamports: bigint;
  entry_slot: number;
  cum_bought_lamports: bigint;
  pending_buy_id: string | null;
  pending_sell_id: string | null;
  abort_on_fill: boolean;
  exit_latched: boolean;
}

function minBig(a: bigint, b: bigint): bigint {
  return a < b ? a : b;
}

function computeEffectiveReserves(m: MintState): void {
  let num = 1n;
  let den = 1n;
  const offQ = m.bot_offset_q;
  const offT = m.bot_offset_t;
  if (offT > m.rt) {
    num = m.rt;
    den = offT;
  }
  if (offQ < 0n && m.rq * den < num * -offQ) {
    num = m.rq;
    den = -offQ;
  }
  const q = num === den ? offQ : offQ >= 0n ? (offQ * num) / den : -((-offQ * num) / den);
  const t = num === den ? offT : offT >= 0n ? (offT * num) / den : -((-offT * num) / den);
  m.eff_vq = m.vq + q;
  m.eff_rq = m.rq + q;
  m.eff_vt = m.vt - t;
  m.eff_rt = m.rt - t;
}

class PanicReboundStrategyV3 {
  max_open_positions = 5;
  max_order_bps = 100;
  max_orders_per_batch = 16;
  default_fee_bps = 125n;
  obs_tx_fee = 105_000n;
  cash_lamports = 10n * SOL;
  peak_equity = 10n * SOL;

  next_order_num = 1;
  readonly mints = new Map<string, MintState>();
  readonly held_mints = new Set<string>();
  readonly in_flight_buys = new Map<string, InFlightBuy>();
  readonly in_flight_sells = new Map<string, string>();
  readonly creator_rugs = new Map<string, number>();
  readonly counted_mints = new Set<string>();

  onHello(hello: HelloMsg): void {
    this.max_open_positions = hello.caps.max_open_positions;
    this.max_order_bps = hello.caps.max_order_bps_of_real_reserve;
    this.max_orders_per_batch = hello.caps.max_orders_per_batch;
    this.default_fee_bps = BigInt(hello.fees.protocol_bps_fallback) + BigInt(hello.fees.creator_bps_fallback);
    this.obs_tx_fee = BigInt(hello.fees.base_fee_lamports) + BigInt(hello.fees.priority_fee_lamports);
    this.cash_lamports = BigInt(hello.capital.lamports);
    this.peak_equity = this.cash_lamports;
  }

  nextClientId(): string {
    const id = `v3-${this.next_order_num}`;
    this.next_order_num += 1;
    return id;
  }

  getOrCreateMint(mint: string, slot: number, creator: string): MintState {
    let m = this.mints.get(mint);
    if (m !== undefined) return m;
    m = {
      mint,
      creator,
      is_complete: false,
      traded_done: false,
      in_window_trades: 0,
      last_trade_is_buy: false,
      last_trade_slot: -1,
      non_creator_buyers: new Set<string>(),
      vq: 0n,
      vt: 0n,
      rq: 0n,
      rt: DEFAULT_REF_SUPPLY,
      bot_offset_q: 0n,
      bot_offset_t: 0n,
      eff_vq: 0n,
      eff_vt: 0n,
      eff_rq: 0n,
      eff_rt: DEFAULT_REF_SUPPLY,
      fee_bps: this.default_fee_bps,
      price_max_80s: [],
      head_price_80s: 0,
      vq_max_30s: [],
      head_vq_30s: 0,
      counted_crash_rug: false,
      counted_creator_sell_rug: false,
      creator_sold_ever: false,
      position_open: false,
      held_tokens: 0n,
      open_cost_lamports: 0n,
      entry_slot: slot,
      cum_bought_lamports: 0n,
      pending_buy_id: null,
      pending_sell_id: null,
      abort_on_fill: false,
      exit_latched: false,
    };
    this.mints.set(mint, m);
    return m;
  }

  grossOut(m: MintState, tokenAmount: bigint): bigint {
    if (tokenAmount <= 0n || m.eff_vt + tokenAmount <= 0n) return 0n;
    const raw = (m.eff_vq * tokenAmount) / (m.eff_vt + tokenAmount);
    return raw > m.eff_rq ? m.eff_rq : raw;
  }

  grossCurveProceeds(m: MintState, tokenAmount: bigint): bigint {
    const g = this.grossOut(m, tokenAmount);
    return (g * (BPS - m.fee_bps)) / BPS;
  }

  netProceeds(m: MintState, tokenAmount: bigint): bigint {
    return this.grossCurveProceeds(m, tokenAmount) - this.obs_tx_fee;
  }

  netRoiBps(m: MintState): number {
    if (m.open_cost_lamports <= 0n || m.held_tokens <= 0n) return 0;
    const net = this.netProceeds(m, m.held_tokens);
    return Number(((net - m.open_cost_lamports) * BPS) / m.open_cost_lamports);
  }

  closePositionState(m: MintState): void {
    if (m.cum_bought_lamports >= COUNTED_MINT_FLOOR) {
      this.counted_mints.add(m.mint);
    }
    if (m.position_open || m.cum_bought_lamports > 0n) {
      m.traded_done = true;
    }
    m.position_open = false;
    m.held_tokens = 0n;
    m.open_cost_lamports = 0n;
    m.cum_bought_lamports = 0n;
    m.abort_on_fill = false;
    m.exit_latched = false;
    this.held_mints.delete(m.mint);
  }

  evictPrice80s(m: MintState, slot: number): void {
    const cutoff = slot - PRICE_LOOKBACK_SLOTS;
    while (m.head_price_80s < m.price_max_80s.length) {
      if (m.price_max_80s[m.head_price_80s]!.slot >= cutoff) break;
      m.head_price_80s += 1;
    }
    if (m.head_price_80s > 64 && m.head_price_80s * 2 >= m.price_max_80s.length) {
      m.price_max_80s.splice(0, m.head_price_80s);
      m.head_price_80s = 0;
    }
  }

  pushPrice80s(m: MintState, slot: number, vq: bigint, vt: bigint): void {
    if (vq <= 0n || vt <= 0n) return;
    this.evictPrice80s(m, slot);
    while (m.price_max_80s.length > m.head_price_80s) {
      const back = m.price_max_80s[m.price_max_80s.length - 1]!;
      if (back.vq * vt <= vq * back.vt) {
        m.price_max_80s.pop();
      } else {
        break;
      }
    }
    m.price_max_80s.push({ slot, vq, vt });
  }

  pushVq30sAndCheckCrash(m: MintState, slot: number, vq: bigint): void {
    const cutoff30 = slot - 30;
    while (m.head_vq_30s < m.vq_max_30s.length) {
      if (m.vq_max_30s[m.head_vq_30s]!.slot >= cutoff30) break;
      m.head_vq_30s += 1;
    }
    const peakVq = m.head_vq_30s < m.vq_max_30s.length ? m.vq_max_30s[m.head_vq_30s]!.vq : vq;
    if (!m.counted_crash_rug && m.creator !== '' && vq * 100n < peakVq * 60n) {
      m.counted_crash_rug = true;
      this.creator_rugs.set(m.creator, (this.creator_rugs.get(m.creator) ?? 0) + 1);
    }
    while (m.vq_max_30s.length > m.head_vq_30s) {
      const back = m.vq_max_30s[m.vq_max_30s.length - 1]!;
      if (back.vq > vq) break;
      m.vq_max_30s.pop();
    }
    m.vq_max_30s.push({ slot, vq });
    if (m.head_vq_30s > 32 && m.head_vq_30s * 2 >= m.vq_max_30s.length) {
      m.vq_max_30s.splice(0, m.head_vq_30s);
      m.head_vq_30s = 0;
    }
  }

  applyFillsAndAccount(batch: BatchMsg, justFilledBuyMints: Set<string>): void {
    for (const f of batch.fills) {
      const txFee = BigInt(f.tx_fee_lamports);
      if (txFee > 0n) this.obs_tx_fee = txFee;

      const m = this.getOrCreateMint(f.mint, batch.slot, '');
      if (this.in_flight_buys.has(f.client_id)) {
        this.in_flight_buys.delete(f.client_id);
      }
      if (m.pending_buy_id === f.client_id) {
        m.pending_buy_id = null;
      }
      if (this.in_flight_sells.has(f.client_id)) {
        this.in_flight_sells.delete(f.client_id);
      }
      if (m.pending_sell_id === f.client_id) {
        m.pending_sell_id = null;
      }

      if (f.client_id.startsWith('_complete_')) {
        m.is_complete = true;
      }

      if (f.status === 'filled') {
        const quote = BigInt(f.quote_lamports);
        const curveFee = BigInt(f.fee_lamports);
        const tok = BigInt(f.token_amount);

        if (f.side === 'buy') {
          const curveQ = quote >= curveFee ? quote - curveFee : 0n;
          m.bot_offset_q += curveQ;
          m.bot_offset_t += tok;
          justFilledBuyMints.add(m.mint);

          if (!m.position_open) {
            m.position_open = true;
            m.cum_bought_lamports = 0n;
            m.entry_slot = f.slot;
            m.exit_latched = false;
          }
          m.cum_bought_lamports += quote;
          m.held_tokens += tok;
          m.open_cost_lamports += quote;
          this.held_mints.add(m.mint);

          if (m.abort_on_fill) {
            m.exit_latched = true;
            m.traded_done = true;
            m.abort_on_fill = false;
          }
        } else {
          if (!f.client_id.startsWith('_writeoff_')) {
            const curveQ = quote + curveFee;
            m.bot_offset_q -= curveQ;
            m.bot_offset_t -= tok;
          }
          if (f.client_id.startsWith('_') || tok >= m.held_tokens) {
            this.closePositionState(m);
          } else {
            const removedCost = m.held_tokens > 0n ? (m.open_cost_lamports * tok) / m.held_tokens : 0n;
            m.held_tokens -= tok;
            m.open_cost_lamports = m.open_cost_lamports > removedCost ? m.open_cost_lamports - removedCost : 0n;
          }
        }
      } else if (f.side === 'buy') {
        if (f.reason === 'token_complete') m.is_complete = true;
        if (m.abort_on_fill) {
          m.traded_done = true;
          m.abort_on_fill = false;
        }
      } else if (f.side === 'sell') {
        if (f.reason === 'token_complete') {
          m.is_complete = true;
          m.exit_latched = false;
        } else if (m.position_open && !m.is_complete) {
          m.exit_latched = true;
        }
      }
    }

    // Authoritative reconciliation against batch.account
    this.cash_lamports = BigInt(batch.account.cash_lamports);
    const seenHeld = new Set<string>();
    for (const p of batch.account.positions) {
      const tok = BigInt(p.token_amount);
      const cost = BigInt(p.cost_lamports);
      if (tok <= 0n) continue;
      seenHeld.add(p.mint);
      const m = this.getOrCreateMint(p.mint, batch.slot, '');
      if (!m.position_open) {
        m.position_open = true;
        m.entry_slot = batch.slot;
      }
      m.held_tokens = tok;
      m.open_cost_lamports = cost;
      if (m.cum_bought_lamports < cost) m.cum_bought_lamports = cost;
      this.held_mints.add(p.mint);
    }

    for (const mint of [...this.held_mints]) {
      if (!seenHeld.has(mint)) {
        const m = this.mints.get(mint);
        if (m !== undefined) {
          this.closePositionState(m);
        } else {
          this.held_mints.delete(mint);
        }
      }
    }
  }

  applyEventsAndMarks(batch: BatchMsg, justFilledBuyMints: Set<string>, tradedThisBatch: Set<string>): void {
    const slot = batch.slot;
    const touchedMints = new Set<string>();

    for (const ev of batch.events) {
      if (ev.event === 'CreateEvent') {
        const m = this.getOrCreateMint(ev.mint, ev.slot, ev.creator);
        if (ev.creator) m.creator = ev.creator;
        m.vq = BigInt(ev.virtual_quote_reserves ?? ev.virtual_sol_reserves);
        m.vt = BigInt(ev.virtual_token_reserves);
        m.rq = 0n;
        m.rt = BigInt(ev.real_token_reserves);
        const cBps = BigInt(ev.creator_fee_bps ?? '0');
        if (cBps > 0n) {
          m.fee_bps = (this.default_fee_bps > 30n ? this.default_fee_bps - 30n : 95n) + cBps;
        }
        this.pushVq30sAndCheckCrash(m, ev.slot, m.vq);
        this.pushPrice80s(m, ev.slot, m.vq, m.vt);
        touchedMints.add(m.mint);
      } else if (ev.event === 'TradeEvent') {
        const m = this.getOrCreateMint(ev.mint, ev.slot, ev.creator);
        if (!m.creator && ev.creator) m.creator = ev.creator;

        m.in_window_trades += 1;
        m.last_trade_is_buy = ev.is_buy;
        m.last_trade_slot = ev.slot;

        const nextVq = BigInt(ev.virtual_quote_reserves ?? ev.virtual_sol_reserves);
        const nextVt = BigInt(ev.virtual_token_reserves);
        const nextRq = BigInt(ev.real_quote_reserves ?? ev.real_sol_reserves);
        const nextRt = BigInt(ev.real_token_reserves);

        m.vq = nextVq;
        m.vt = nextVt;
        m.rq = nextRq;
        m.rt = nextRt;

        const pBps = BigInt(ev.fee_basis_points);
        const cBps = BigInt(ev.creator_fee_basis_points);
        m.fee_bps = pBps > 0n ? pBps + cBps : this.default_fee_bps;

        // Update 80-slot monotonic max spot-price deque on EVERY TradeEvent (captures intra-slot peaks)
        this.pushPrice80s(m, ev.slot, nextVq, nextVt);
        this.pushVq30sAndCheckCrash(m, ev.slot, nextVq);

        if (ev.is_buy) {
          if (ev.user !== m.creator) {
            m.non_creator_buyers.add(ev.user);
          }
        } else {
          if (m.creator !== '' && ev.user === m.creator) {
            m.creator_sold_ever = true;
            if (!m.counted_creator_sell_rug) {
              m.counted_creator_sell_rug = true;
              this.creator_rugs.set(m.creator, (this.creator_rugs.get(m.creator) ?? 0) + 1);
            }
          }
        }

        // Buy-latency abort ONLY on creator_sold_ever
        if (m.creator_sold_ever) {
          if (m.pending_buy_id !== null) {
            m.abort_on_fill = true;
          }
          if (justFilledBuyMints.has(m.mint) && m.position_open) {
            m.exit_latched = true;
            m.traded_done = true;
          }
        }

        tradedThisBatch.add(m.mint);
        touchedMints.add(m.mint);
      } else if (ev.event === 'CompleteEvent') {
        const m = this.getOrCreateMint(ev.mint, ev.slot, '');
        m.is_complete = true;
        if (m.position_open) {
          this.closePositionState(m);
        }
      }
    }

    for (const mint of touchedMints) {
      const m = this.mints.get(mint)!;
      computeEffectiveReserves(m);
    }

    // Authoritative marks (computed by sim/engine.ts after batch.events and batch.fills)
    for (const mk of batch.marks) {
      const m = this.getOrCreateMint(mk.mint, slot, '');
      const mVt = BigInt(mk.virtual_token_reserves);
      const mVq = BigInt(mk.virtual_quote_reserves);
      const mRt = BigInt(mk.real_token_reserves);
      const mRq = BigInt(mk.real_quote_reserves);
      m.eff_vt = mVt;
      m.eff_vq = mVq;
      m.eff_rt = mRt;
      m.eff_rq = mRq;
      if (m.vq === 0n) {
        m.vt = mVt;
        m.vq = mVq;
        m.rt = mRt;
        m.rq = mRq;
      }
    }
  }

  computeEquityAndDdScale(): bigint {
    let equity = this.cash_lamports;
    for (const mint of this.held_mints) {
      const m = this.mints.get(mint);
      if (m !== undefined && m.position_open && m.held_tokens > 0n) {
        const net = this.netProceeds(m, m.held_tokens);
        if (net > 0n) equity += net;
      }
    }
    if (equity > this.peak_equity) {
      this.peak_equity = equity;
    }
    const ddBps = this.peak_equity > 0n ? Number(((this.peak_equity - equity) * BPS) / this.peak_equity) : 0;
    if (ddBps <= 300) return 100n;
    if (ddBps <= 600) return 65n;
    return 40n;
  }

  computeConcurrentCost(): bigint {
    let total = 0n;
    for (const mint of this.held_mints) {
      const m = this.mints.get(mint);
      if (m !== undefined && m.position_open) {
        total += m.open_cost_lamports;
      }
    }
    for (const b of this.in_flight_buys.values()) {
      total += b.spend;
    }
    return total;
  }

  passesPanicReboundEntry(m: MintState, slot: number): boolean {
    if (m.is_complete || m.traded_done || m.position_open) return false;
    if (m.pending_buy_id !== null || m.pending_sell_id !== null || m.exit_latched) return false;
    if (m.creator_sold_ever) return false;
    if (m.creator !== '' && (this.creator_rugs.get(m.creator) ?? 0) > 0) return false;
    if (m.fee_bps > MAX_FEE_BPS) return false;

    if (m.in_window_trades < MIN_IN_WINDOW_TRADES) return false;
    if (m.non_creator_buyers.size < MIN_NON_CREATOR_BUYERS) return false;
    if (!m.last_trade_is_buy) return false;
    if (m.rq < ENTRY_MIN_RQ || m.rq > ENTRY_MAX_RQ) return false;

    this.evictPrice80s(m, slot);
    if (m.head_price_80s >= m.price_max_80s.length) return false;
    const high = m.price_max_80s[m.head_price_80s]!;
    if (high.vq <= 0n || high.vt <= 0n || m.vq <= 0n || m.vt <= 0n) return false;

    const lhs = m.vq * high.vt * BPS;
    const rhs = high.vq * m.vt;
    if (lhs > rhs * FLUSH_UPPER_RATIO_BPS) return false;
    if (lhs < rhs * FLUSH_LOWER_RATIO_BPS) return false;

    return true;
  }

  onBatch(batch: BatchMsg): OrderWire[] {
    const slot = batch.slot;
    const justFilledBuyMints = new Set<string>();
    const tradedThisBatch = new Set<string>();
    this.applyFillsAndAccount(batch, justFilledBuyMints);
    this.applyEventsAndMarks(batch, justFilledBuyMints, tradedThisBatch);

    const ddScalePct = this.computeEquityAndDdScale();

    const orders: OrderWire[] = [];
    const emittedMints = new Set<string>();

    let availCash = this.cash_lamports;
    for (const b of this.in_flight_buys.values()) {
      availCash -= b.spend + this.obs_tx_fee;
    }
    availCash -= BigInt(this.in_flight_sells.size) * this.obs_tx_fee;
    const sellFeeReserve = this.obs_tx_fee * BigInt(this.max_open_positions + 2);

    const freeCashForBuy = (): bigint => {
      const reserve = this.obs_tx_fee + sellFeeReserve;
      return availCash > reserve ? availCash - reserve : 0n;
    };

    let concurrentCost = this.computeConcurrentCost();
    const portfolioRoomNow = (): bigint =>
      MAX_PORTFOLIO_COST > concurrentCost ? MAX_PORTFOLIO_COST - concurrentCost : 0n;

    // ----------------------------------------------------------------
    // 1. Exit State Machine (100% Single-Unit Sells, Evaluated First)
    // ----------------------------------------------------------------
    const sortedHeld = [...this.held_mints].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    for (const mint of sortedHeld) {
      if (orders.length >= this.max_orders_per_batch) break;
      const m = this.mints.get(mint);
      if (m === undefined || !m.position_open || m.held_tokens <= 0n) continue;
      if (m.is_complete) {
        this.closePositionState(m);
        continue;
      }
      if (m.pending_sell_id !== null || m.pending_buy_id !== null) continue;

      const roi = this.netRoiBps(m);
      let shouldExit = false;

      if (m.exit_latched || m.creator_sold_ever) {
        shouldExit = true;
      } else if (roi <= HARD_STOP_ROI_BPS) {
        shouldExit = true;
      } else if (m.rq < GRAD_PROTECT_RQ) {
        if (roi >= TAKE_PROFIT_ROI_BPS || slot - m.entry_slot >= MAX_HOLD_SLOTS) {
          shouldExit = true;
        }
      }

      if (shouldExit) {
        m.exit_latched = true;
        const grossProceeds = this.grossCurveProceeds(m, m.held_tokens);
        if (grossProceeds > this.obs_tx_fee && availCash >= this.obs_tx_fee) {
          const cid = this.nextClientId();
          orders.push({
            side: 'sell',
            client_id: cid,
            mint: m.mint,
            token_amount: m.held_tokens.toString(),
            max_slippage_bps: 10_000,
          });
          m.pending_sell_id = cid;
          this.in_flight_sells.set(cid, m.mint);
          emittedMints.add(m.mint);
          availCash -= this.obs_tx_fee;
        }
      }
    }

    if (orders.length >= this.max_orders_per_batch) return orders;

    // ----------------------------------------------------------------
    // 2. Panic-Rebound Entries (Evaluated ONLY on Mints Traded in Batch)
    // ----------------------------------------------------------------
    const committedOpenMints = new Set<string>(this.held_mints);
    for (const b of this.in_flight_buys.values()) {
      committedOpenMints.add(b.mint);
    }
    let effectiveOpenPositions = committedOpenMints.size;
    if (effectiveOpenPositions >= this.max_open_positions) return orders;

    const candidates: MintState[] = [];
    for (const mint of tradedThisBatch) {
      if (emittedMints.has(mint)) continue;
      const m = this.mints.get(mint);
      if (m === undefined) continue;
      if (this.passesPanicReboundEntry(m, slot)) {
        candidates.push(m);
      }
    }

    // Sort by 80-slot drawdown depth descending (lowest curPrice/highPrice ratio first), tie-break by mint
    candidates.sort((a, b) => {
      const highA = a.price_max_80s[a.head_price_80s]!;
      const highB = b.price_max_80s[b.head_price_80s]!;
      const numA = a.vq * highA.vt;
      const denA = highA.vq * a.vt;
      const numB = b.vq * highB.vt;
      const denB = highB.vq * b.vt;
      const lhs = numA * denB;
      const rhs = numB * denA;
      if (lhs !== rhs) return lhs < rhs ? -1 : 1;
      return a.mint < b.mint ? -1 : a.mint > b.mint ? 1 : 0;
    });

    for (const m of candidates) {
      if (orders.length >= this.max_orders_per_batch) break;
      if (effectiveOpenPositions >= this.max_open_positions) break;

      const decisionRq = minBig(m.eff_rq, m.rq);
      const cap1pct = (decisionRq * BigInt(this.max_order_bps) * 95n) / (BPS * 100n);
      const targetClip = (BASE_BUY_CLIP * ddScalePct) / 100n;
      let clip = minBig(cap1pct, targetClip);
      clip = minBig(clip, portfolioRoomNow());
      clip = minBig(clip, freeCashForBuy());
      if (clip < MIN_BUY_CLIP) continue;

      const cid = this.nextClientId();
      orders.push({
        side: 'buy',
        client_id: cid,
        mint: m.mint,
        quote_lamports: clip.toString(),
        max_slippage_bps: ENTRY_MAX_SLIPPAGE_BPS,
      });
      m.pending_buy_id = cid;
      m.abort_on_fill = false;
      this.in_flight_buys.set(cid, {
        client_id: cid,
        mint: m.mint,
        spend: clip,
      });
      emittedMints.add(m.mint);
      availCash -= clip + this.obs_tx_fee;
      concurrentCost += clip;
      effectiveOpenPositions += 1;
    }

    return orders;
  }
}

function writeStdoutLine(text: string): Promise<void> | void {
  const ok = process.stdout.write(text);
  if (!ok) {
    return new Promise<void>((resolve) => {
      process.stdout.once('drain', resolve);
    });
  }
}

async function main(): Promise<void> {
  const strategy = new PanicReboundStrategyV3();
  const encoder = new TextEncoder();
  const rl = createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  for await (const rawLine of rl) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0) continue;
    const msg = JSON.parse(trimmed) as { type?: string };
    if (msg.type === 'hello') {
      const hello = msg as unknown as HelloMsg;
      if (hello.protocol !== PROTOCOL) {
        throw new Error(`Unsupported protocol: ${String(hello.protocol)}`);
      }
      strategy.onHello(hello);
    } else if (msg.type === 'batch') {
      const batch = msg as unknown as BatchMsg;
      const orders = strategy.onBatch(batch);
      let replyText = JSON.stringify({ type: 'reply', seq: batch.seq, orders });
      while (encoder.encode(replyText).byteLength > MAX_BOT_LINE_BYTES && orders.length > 0) {
        const dropped = orders.pop()!;
        const dm = strategy.mints.get(dropped.mint);
        if (dropped.side === 'buy') {
          strategy.in_flight_buys.delete(dropped.client_id);
          if (dm !== undefined && dm.pending_buy_id === dropped.client_id) dm.pending_buy_id = null;
        } else {
          strategy.in_flight_sells.delete(dropped.client_id);
          if (dm !== undefined && dm.pending_sell_id === dropped.client_id) dm.pending_sell_id = null;
        }
        replyText = JSON.stringify({ type: 'reply', seq: batch.seq, orders });
      }
      await writeStdoutLine(`${replyText}\n`);
    } else if (msg.type === 'done') {
      break;
    }
  }

  rl.close();
  process.stdin.pause();
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.stack ?? err.message : String(err)}\n`);
  process.exitCode = 1;
});
