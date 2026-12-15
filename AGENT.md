# SlipTrace Agent Check

A pre-trade execution check an AI agent can call before it swaps on Solana.

## Call it

```bash
node scripts/agent-check.mjs <poolAddress> [maxTrades]
```

No API key, no account. It reads live pool trades and minute OHLCV from
GeckoTerminal (CoinGecko's onchain API), prices every recent fill against
the market price at that minute, and prints one JSON verdict.

## What the agent gets back

- `grade` (A-F) and a plain-language `verdict`
- `weightedSlippageBps` and `totalHiddenCostUsd` for the checked fills
- `recommendedCapBps`: the slippage cap the agent should set (10/25/50)
- `action`: `proceed`, `proceed_with_cap`, or `avoid_or_split_order`
- `capSimulation`: dollars each cap would have saved on those fills

Exit codes mirror the action: 0 proceed, 2 proceed with cap, 3 avoid.

## Example (live BONK pool, 2026-12-15)

25 trades checked, $2,272.64 volume, $1.63 hidden cost, 7.15 bps,
grade A, recommended cap 10 bps, action `proceed`.

## Grounding

Every number traces to a live CoinGecko/GeckoTerminal response. Unpriced
trades are excluded and counted, never guessed. Read-only: the check
never trades, signs, or moves funds.
