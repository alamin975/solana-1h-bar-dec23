// Solana 1H bar paper bot: hello -> batch -> orders, one decision per bar batch.
// Deterministic trend/momentum rotation, long only, paper money only.
// Every 4 bars (once 25 closes exist) rank symbols by volatility-adjusted
// 12h+24h momentum; hold the top 2 only when momentum is positive and the
// close sits above its EMA(12). Otherwise sit in cash rather than catch a
// falling market. A -6% stop exits between rebalances.
import { BPS, runBars, type OrderInput } from './vendor/makefun-bars.ts';

const REBALANCE_EVERY = 12;
const MIN_CLOSES = 25;
const TOP_N = 2;
const MIN_SCORE = 0.15;
const STOP = 0.94;
const MAX_SLIPPAGE_BPS = 150;

const closes = new Map<string, number[]>();
let lastRebalance = -100;

function ema(values: number[], span: number): number {
  const k = 2 / (span + 1);
  let v = values[0];
  for (let i = 1; i < values.length; i++) v += k * (values[i] - v);
  return v;
}

function score(c: number[]): number | null {
  if (c.length < MIN_CLOSES) return null;
  const now = c[c.length - 1];
  const r12 = now / c[c.length - 13] - 1;
  const r24 = now / c[c.length - 25] - 1;
  let sq = 0;
  for (let i = c.length - 24; i < c.length; i++) {
    const r = Math.log(c[i] / c[i - 1]);
    sq += r * r;
  }
  const vol = Math.sqrt(sq / 24) + 0.001;
  if (r12 <= 0 || r24 <= 0 || now <= ema(c.slice(-25), 12)) return -1;
  return (0.6 * r12 + 0.4 * r24) / (vol * 10);
}

await runBars({
  onBatch(state, batch) {
    for (const bar of batch.bars) {
      const arr = closes.get(bar.symbol) ?? [];
      arr.push(Number(bar.c));
      if (arr.length > 80) arr.shift();
      closes.set(bar.symbol, arr);
    }
    if (state.warmingUp) return [];
    const orders: OrderInput[] = [];
    // Stop-loss sells any bar.
    for (const [symbol, pos] of state.positions) {
      const value = state.value(symbol, pos.qty);
      if (pos.cost > 0n && Number(value) < Number(pos.cost) * STOP) {
        orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    }
    if (orders.length > 0) return orders.slice(0, state.hello.caps.max_orders_per_bar);
    if (batch.seq - lastRebalance < REBALANCE_EVERY) return [];
    const ranked = state.hello.symbols
      .map((s) => s.symbol)
      .map((symbol) => ({ symbol, s: score(closes.get(symbol) ?? []) }))
      .filter((x): x is { symbol: string; s: number } => x.s !== null && x.s > MIN_SCORE)
      .sort((a, b) => b.s - a.s);
    if (ranked.length === 0 && state.positions.size === 0) return [];
    lastRebalance = batch.seq;
    const target = ranked.slice(0, Math.min(TOP_N, state.hello.caps.max_open_positions)).map((x) => x.symbol);
    for (const [symbol, pos] of state.positions) {
      if (!target.includes(symbol)) {
        orders.push({ side: 'sell', symbol, qty: pos.qty, max_slippage_bps: MAX_SLIPPAGE_BPS });
      }
    }
    if (orders.length > 0) return orders.slice(0, state.hello.caps.max_orders_per_bar);
    const coming = target.filter((s) => !state.positions.has(s) && state.close(s) !== null);
    if (coming.length === 0) return [];
    const even = state.cash / BigInt(coming.length);
    const byWeight = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / BPS;
    const slice = even < byWeight ? even : byWeight;
    if (slice < BigInt(state.hello.fees.min_notional_quote_units)) return [];
    return coming.map((symbol): OrderInput => ({
      side: 'buy', symbol, notional_quote_units: slice, max_slippage_bps: MAX_SLIPPAGE_BPS,
    }));
  },
});
