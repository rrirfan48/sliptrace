// SlipTrace Agent Check — a tool an AI agent can call before it trades.
//
// Usage:
//   node scripts/agent-check.mjs [poolAddress] [maxTrades]
//
// Fetches live pool trades + minute OHLCV from GeckoTerminal (CoinGecko's
// onchain API, keyless), prices every fill against the market price at that
// minute with the SlipTrace core, and prints one JSON verdict an agent can
// act on: grade, hidden cost, and the slippage cap it should use.
// Exit code 0 = execution looks healthy, 2 = caution, 3 = avoid / re-check.
import {
  buildReport,
  candlesByPoolFromLists,
  cappedSavings,
  extractOhlcvList,
  mapGeckoTerminalTrades,
  verdictFor,
} from "../packages/core/src/index.js";

const GT = "https://api.geckoterminal.com/api/v2";
const pool = process.argv[2] || "31p1hptjhFo6ZD8oBqkfutNXQKGGPyi7YcEAfsyKW777";
const maxTrades = Number(process.argv[3] || 25);

async function gt(path) {
  const res = await fetch(`${GT}${path}`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`GeckoTerminal ${path} -> HTTP ${res.status}`);
  return res.json();
}

const tradesPayload = await gt(`/networks/solana/pools/${pool}/trades`);
const usable = mapGeckoTerminalTrades(tradesPayload, pool).filter((t) => !t.is_anomalous);
const trades = [...usable]
  .sort((a, b) => Date.parse(b.block_timestamp) - Date.parse(a.block_timestamp))
  .slice(0, maxTrades);
const ohlcvPayload = await gt(`/networks/solana/pools/${pool}/ohlcv/minute?aggregate=1&limit=240`);
const candles = extractOhlcvList(ohlcvPayload);

const report = buildReport({
  wallet: pool,
  trades,
  candlesByPool: candlesByPoolFromLists({ [pool]: candles }),
});

const priced = report.trades.filter((t) => t.status === "ok");
const caps = [10, 25, 50].map((capBps) => ({
  capBps,
  wouldHaveSavedUsd: Number(cappedSavings(priced, capBps).savingsUsd.toFixed(2)),
}));
const recommendedCapBps =
  report.weightedSlippageBps <= 10 ? 10 : report.weightedSlippageBps <= 25 ? 25 : 50;
const action =
  report.grade === "A" || report.grade === "B"
    ? "proceed"
    : report.grade === "C"
      ? "proceed_with_cap"
      : "avoid_or_split_order";

console.log(
  JSON.stringify(
    {
      tool: "sliptrace-agent-check",
      checkedAtUtc: new Date().toISOString(),
      source: "GeckoTerminal / CoinGecko onchain data, keyless",
      pool,
      tradesChecked: report.tradeCount,
      pricedCount: report.pricedCount,
      totalVolumeUsd: Number(report.totalVolumeUsd.toFixed(2)),
      totalHiddenCostUsd: Number(report.totalHiddenCostUsd.toFixed(2)),
      weightedSlippageBps: Number(report.weightedSlippageBps.toFixed(2)),
      grade: report.grade,
      verdict: verdictFor(report.grade, report.weightedSlippageBps),
      recommendedCapBps,
      action,
      capSimulation: caps,
    },
    null,
    2,
  ),
);

process.exit(action === "proceed" ? 0 : action === "proceed_with_cap" ? 2 : 3);
