import { BPS, runBars, type OrderInput } from './vendor/makefun-bars.ts';

// Each market casts one vote. Require agreement over both a quarter day
// and a half day so a single sharp bounce need not restart the whole book.
const FAST = 6;
const SLOW = 12;
const prices = new Map<string, bigint[]>();
let riskOn = false;
let peak = 0n;
let stopped = false;

function trend(symbol: string, close: bigint): number {
  const path = prices.get(symbol) ?? [];
  path.push(close);
  if (path.length > SLOW + 1) path.shift();
  prices.set(symbol, path);
  if (path.length <= FAST) return 0;
  const base = path[path.length - 1 - FAST];
  const move = BPS * (close - base) / base;
  // The one percent band leaves room for two fees, slippage and impact.
  if (move >= 100n && close > path[0]) return 1;
  if (move <= -100n && close < path[0]) return -1;
  return 0;
}

await runBars({
  onBatch(state, batch) {
    const orders: OrderInput[] = [];
    const { caps, fees } = state.hello;
    let cash = state.cash;
    const hour = batch.seq - state.warmupBars;
    const votes = new Map<string, number>();
    for (const { symbol, c } of batch.bars) {
      votes.set(symbol, trend(symbol, BigInt(c)));
    }
    if (state.warmingUp) return [];
    const quorum = Math.ceil(2 * state.hello.symbols.length / 3);
    const signals = [...votes.values()];
    if (signals.filter(x => x > 0).length >= quorum) riskOn = true;
    if (signals.filter(x => x < 0).length >= quorum) riskOn = false;
    if (state.equity > peak) peak = state.equity;
    if (state.equity * 10n <= peak * 9n) stopped = true;

    for (const [symbol, vote] of votes) {
      if (orders.length >= caps.max_orders_per_bar) break;
      const held = state.positions.get(symbol)?.qty ?? 0n;
      // A small initial basket participates before there is enough history.
      // Once the slow window is full, a weak market goes to cash.
      if (stopped || vote < 0 || (!riskOn && hour >= SLOW)) {
        if (held) orders.push({ symbol, side: 'sell', qty: held, max_slippage_bps: 1000 });
        continue;
      }
      if (hour > 1 && !(riskOn && vote > 0)) continue;
      const fraction = hour === 0 ? 150n : hour === 1 ? 300n : 1400n;
      const target = state.equity * fraction / BPS;
      const gap = target - state.value(symbol, held);
      // Let winners run and do not pay the spread just to correct drift.
      if (gap < target / 4n) continue;
      const room = state.weightRoom(symbol);
      const size = gap < room ? gap : room;
      // Sales settle on the next open and cannot fund this batch.
      const spend = size < cash ? size : cash;
      if (spend < BigInt(fees.min_notional_quote_units)) continue;
      orders.push({ symbol, side: 'buy', notional_quote_units: spend, max_slippage_bps: 100 });
      cash -= spend;
    }
    return orders;
  },
});
