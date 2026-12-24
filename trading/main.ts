import { createInterface } from 'node:readline';

// Half-day momentum. Cash and equity are in raw quote units.
const STEP = 12;
type Hello = {
  type: 'hello';
  symbols: { symbol: string; price_scale: number; qty_scale: number }[];
  capital: { quote_scale: number };
  caps: { max_weight_bps: number; max_open_positions: number; max_orders_per_bar: number };
  warmup_bars?: number;
  fees: { fee_bps: number; slippage_bps: number; min_notional_quote_units: string };
};
type Batch = {
  type: 'batch';
  seq: number;
  bars: { symbol: string; c: string }[];
  account: {
    cash_quote_units: string;
    equity_quote_units: string;
    positions: { symbol: string; qty: string }[];
  };
};

const latest = new Map<string, bigint>();
let reference = new Map<string, bigint>();

function decide(hello: Hello, { seq, bars, account }: Batch) {
  for (const bar of bars) latest.set(bar.symbol, BigInt(bar.c));
  const age = seq - (hello.warmup_bars ?? 0);
  if (age < 0 || age % STEP !== 0) return [];

  const previous = reference;
  reference = new Map(latest);
  const { caps, fees, symbols } = hello;
  const hurdle = BigInt(2 * (fees.fee_bps + fees.slippage_bps));
  const equity = BigInt(account.equity_quote_units);
  const weightCap = equity * BigInt(caps.max_weight_bps) / 10_000n;
  const equal = equity / BigInt(symbols.length);
  const slice = equal < weightCap ? equal : weightCap;
  let slots = caps.max_open_positions - account.positions.length;
  let cash = BigInt(account.cash_quote_units);
  const sells = [];
  const buys = [];

  for (const { symbol, price_scale, qty_scale } of symbols) {
    const close = reference.get(symbol);
    const start = previous.get(symbol);
    if (close === undefined || (age > 0 && start === undefined)) continue;

    const held = account.positions.find(p => p.symbol === symbol);
    const client_id = `s${seq}-${symbol}`;
    if (start !== undefined && (close - start) * 10_000n <= start * hurdle) {
      if (held && close <= start) sells.push({ side: 'sell', symbol, client_id, qty: held.qty, max_slippage_bps: 10_000 });
      continue;
    }

    // Start at half size. Confirm once, then let winners drift without rebalancing.
    if (held ? age !== STEP : slots <= 0) continue;
    const value = held ? BigInt(held.qty) * close * 10n ** BigInt(hello.capital.quote_scale)
      / 10n ** BigInt(price_scale + qty_scale) : 0n;
    const budget = (age === 0 ? slice / 2n : slice) - value;
    const spend = budget < cash ? budget : cash;
    if (spend <= 0n || spend < BigInt(fees.min_notional_quote_units)) continue;
    buys.push({ side: 'buy', symbol, client_id, notional_quote_units: String(spend), max_slippage_bps: 300 });
    cash -= spend;
    if (!held) slots--;
  }
  // Sales settle next bar. Prioritize exits without spending their proceeds or slots.
  return [...sells, ...buys].slice(0, caps.max_orders_per_bar);
}

let hello: Hello | undefined;
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  if (!line.trim()) continue;
  const message: Hello | Batch | { type: 'done' } = JSON.parse(line);
  if (message.type === 'done') break;
  if (message.type === 'hello') {
    hello = message;
  } else {
    if (!hello) throw new Error('batch before hello');
    const orders = decide(hello, message);
    console.log(JSON.stringify({ type: 'reply', seq: message.seq, orders }));
  }
}
