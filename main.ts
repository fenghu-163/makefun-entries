import { BPS, runBars, type OrderInput } from './vendor/makefun-bars.ts';

// Each market casts one vote. Compare a quarter day with the trailing
// day (or the history available so far) to screen out countertrend moves.
const STEP = 6;
const DAY = 24;
const SLICE = 300n;
const prices = new Map<string, bigint[]>();
let peak = 0n;
let stopped = false;

function trend(symbol: string, close: bigint): number {
  const path = prices.get(symbol) ?? [];
  path.push(close);
  if (path.length > DAY + 1) path.shift();
  prices.set(symbol, path);
  if (path.length <= STEP) return 0;
  const base = path[path.length - 1 - STEP];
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
    const broadRise = signals.filter(x => x > 0).length >= quorum;
    const broadFall = signals.filter(x => x < 0).length >= quorum;
    if (state.equity > peak) peak = state.equity;
    if (state.equity * 10n <= peak * 9n) stopped = true;

    for (const [symbol, vote] of votes) {
      if (orders.length >= caps.max_orders_per_bar) break;
      const held = state.positions.get(symbol)?.qty ?? 0n;
      // Reassess exits every hour, including between entry checkpoints.
      if (stopped || vote < 0 || broadFall) {
        if (held) orders.push({ symbol, side: 'sell', qty: held, max_slippage_bps: 1000 });
        continue;
      }
      // Split one starter slice over two opens. Further slices each need
      // fresh agreement across the basket, one at most per quarter day.
      if (hour > 1 && (hour % STEP !== 0 || !broadRise || vote <= 0)) continue;
      const slice = state.equity * SLICE / BPS;
      const target = hour === 0 ? slice / 2n : hour === 1 ? slice : slice * 4n;
      const gap = target - state.value(symbol, held);
      if (gap < slice / 4n) continue;
      const room = state.weightRoom(symbol);
      const add = gap < slice ? gap : slice;
      const size = add < room ? add : room;
      // Sales settle on the next open and cannot fund this batch.
      const spend = size < cash ? size : cash;
      if (spend < BigInt(fees.min_notional_quote_units)) continue;
      orders.push({ symbol, side: 'buy', notional_quote_units: spend, max_slippage_bps: 100 });
      cash -= spend;
    }
    return orders;
  },
});
