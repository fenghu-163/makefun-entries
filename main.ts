import { BPS, runBars, type OrderInput } from './vendor/makefun-bars.ts';

// A six-hour trend sleeve for each market. Split initial exposure over two
// opens, then trade only on a change of regime, not to correct small drift.
const LOOKBACK = 6;
const prices = new Map<string, bigint[]>();

await runBars({
  onBatch(state, batch) {
    const orders: OrderInput[] = [];
    const { caps, fees } = state.hello;
    let cash = state.cash;
    const hour = batch.seq - state.warmupBars;
    for (const { symbol, c } of batch.bars) {
      const close = BigInt(c);
      const path = prices.get(symbol) ?? [];
      path.push(close);
      if (path.length > LOOKBACK + 1) path.shift();
      prices.set(symbol, path);
      if (state.warmingUp || orders.length >= caps.max_orders_per_bar) continue;

      const held = state.positions.get(symbol)?.qty ?? 0n;
      const move = path.length > LOOKBACK ? BPS * (close - path[0]) / path[0] : 0n;
      if (held && move <= -100n) {
        orders.push({ symbol, side: 'sell', qty: held, max_slippage_bps: 500 });
        continue;
      }
      if (hour > 1 && (held || move < 100n)) continue;
      const target = state.equity / (hour === 0 ? 20n : 10n);
      const gap = target - state.value(symbol, held);
      const room = state.weightRoom(symbol);
      const size = gap < room ? gap : room;
      const spend = size < cash ? size : cash;
      if (spend < BigInt(fees.min_notional_quote_units)) continue;
      orders.push({ symbol, side: 'buy', notional_quote_units: spend, max_slippage_bps: 100 });
      cash -= spend;
    }
    return orders;
  },
});
