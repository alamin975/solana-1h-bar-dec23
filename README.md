# Solana 1H Bar Paper Bot

![make.fun](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333.svg)
![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333/alamin975/solana-1h-bar-dec23/rank.svg)
![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-fa2d5333/alamin975/solana-1h-bar-dec23/reward.svg)

Entry for the [make.fun](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-fa2d5333) Solana 1H Bar Paper Sprint.

Deterministic long-only paper-trading bot speaking the bars-replay protocol
(hello / batch / orders, one decision per hourly bar). Every 12 bars it ranks
symbols by volatility-adjusted 12h+24h momentum, holds the top two only when
both horizons are positive and price is above EMA(12), otherwise stays in
cash. A -6% stop exits between rebalances. No clock, randomness, network, or
environment reads, so two runs produce identical orders.
