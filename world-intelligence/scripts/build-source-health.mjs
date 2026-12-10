import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
const readText = (relative) => fs.readFileSync(path.join(ROOT, relative), "utf8");
const policy = readJson("world-intelligence/config/freshness-policy.json");
const credit = readJson("global-capital-intelligence/credit-cycle/data/latest.json");
const etf = readJson("global-capital-intelligence/assets/data/etf-flows.json");
const alerts = readJson("global-capital-intelligence/assets/data/capital-alerts.json");
const capitalFlow = readJson("global-capital-intelligence/assets/data/capital-flow.json");
const gciReadme = readText("global-capital-intelligence/README.md");
const livePath = path.join(ROOT, "world-intelligence/state/live-observations.json");
const live = fs.existsSync(livePath) ? JSON.parse(fs.readFileSync(livePath, "utf8")) : null;
const liveSource = (id) => live?.sources?.find((item) => item.sourceId === id) ?? null;
const now = new Date();
const ageDays = (value) => {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time) ? Math.max(0, (now.getTime() - time) / 86400000) : null;
};
const checkSnapshot = (id, timestamp, extra = {}) => {
  const age = ageDays(timestamp);
  const maxAge = policy.max_snapshot_age_days[id];
  const freshness = age === null ? "unknown" : age > maxAge ? "stale" : "fresh";
  return { sourceId:id, observedAt:timestamp ?? null, ageDays:age === null ? null : Number(age.toFixed(2)), maxAgeDays:maxAge, freshness, ...extra };
};
const secBlocked = /awaiting_sec_user_agent|HTTP 403/i.test(gciReadme);
const creditDates = Object.values(credit.series ?? {}).flatMap((series) => (series.observations ?? []).map((item) => item.date)).filter(Boolean).sort();
const checks = [
  checkSnapshot("global-credit-os", credit.updatedAt, { domain:"macro", provider:credit.provider, successfulSeries:credit.successfulSeries, totalSeries:credit.totalSeries, latestObservationDate:creditDates.at(-1) ?? null, status:credit.status === "ok" && credit.successfulSeries === credit.totalSeries ? "available" : "degraded" }),
  checkSnapshot("etfiq-daily-flows", etf.updatedAt, { domain:"financial", provider:etf.provider, asOf:etf.asOf, matchedFunds:etf.selectedCoverage?.matchedFunds ?? null, missingTickers:etf.selectedCoverage?.missingTickers ?? [], status:etf.status === "ok" ? "available" : "degraded" }),
  checkSnapshot("capital-alerts", alerts.generatedAt, { domain:"financial", dataAsOf:alerts.dataAsOf ?? {}, status:alerts.status }),
  checkSnapshot("capital-flow", capitalFlow.updatedAt, { domain:"financial", secAccess:secBlocked ? "blocked_pending_sec_user_agent" : "requires_runner_verification", status:secBlocked ? "blocked" : "unverified" }),
  { sourceId:"sec-13f", domain:"financial", freshness:"delayed_by_design", cadence:"quarterly", reportPeriod:alerts.dataAsOf?.["13f"] ?? null, maxAgeDays:policy.delayed_sources["sec-13f"].max_age_days, note:"Quarterly holdings are not realtime and must not be treated as current positioning." },
  { sourceId:"eia-energy", domain:"energy", freshness:liveSource("eia-energy")?.status === "available" ? "fresh" : "blocked", status:liveSource("eia-energy")?.status ?? "not_run", asOf:liveSource("eia-energy")?.asOf ?? null, note:liveSource("eia-energy")?.error ?? "EIA collector has not returned data; grid/interconnection coverage remains incomplete." },
  { sourceId:"semiconductor-capacity-hbm", domain:"semiconductor", freshness:"not_integrated", status:"missing", note:"No integrated capacity, HBM, packaging or equipment-order dataset is currently registered." },
  { sourceId:"defillama-stablecoins", domain:"crypto", freshness:liveSource("defillama-stablecoins")?.status === "available" ? "fresh" : "unknown", status:liveSource("defillama-stablecoins")?.status ?? "not_run", note:liveSource("defillama-stablecoins")?.error ?? "Stablecoin supply snapshot; not equivalent to net exchange or investor flows." },
  { sourceId:"defillama-chain-tvl", domain:"crypto", freshness:liveSource("defillama-chain-tvl")?.status === "available" ? "fresh" : "unknown", status:liveSource("defillama-chain-tvl")?.status ?? "not_run", note:liveSource("defillama-chain-tvl")?.error ?? "Chain TVL is a protocol metric, not a direct measure of capital inflow." },
  { sourceId:"coingecko-focus-crypto", domain:"crypto", freshness:liveSource("coingecko-focus-crypto")?.status === "available" ? "fresh" : "unknown", status:liveSource("coingecko-focus-crypto")?.status ?? "not_run", note:liveSource("coingecko-focus-crypto")?.error ?? "BTC/ETH/OKB spot market snapshot; not on-chain net flows." },
  { sourceId:"sec-company-filings", domain:"technology", freshness:liveSource("sec-company-filings")?.status === "available" ? "fresh" : secBlocked ? "blocked" : "unknown", status:liveSource("sec-company-filings")?.status ?? (secBlocked ? "blocked" : "not_run"), matchedCompanies:liveSource("sec-company-filings")?.matchedCompanies ?? null, note:liveSource("sec-company-filings")?.error ?? "SEC ticker-to-CIK mapping is only an initial verification; company-facts and filing extraction remain incomplete." },
  { sourceId:"fred-core-macro", domain:"macro", freshness:liveSource("fred-core-macro")?.status === "available" ? "fresh" : "unknown", status:liveSource("fred-core-macro")?.status ?? "not_run", seriesCount:liveSource("fred-core-macro")?.series?.length ?? 0, asOf:liveSource("fred-core-macro")?.asOf ?? null, note:liveSource("fred-core-macro")?.error ?? "Public FRED observations; latest observation dates may lag retrieval date." },
  { sourceId:"gdelt-news-leads", domain:"global", freshness:liveSource("gdelt-news-leads")?.status === "available" ? "fresh" : "unknown", status:liveSource("gdelt-news-leads")?.status ?? "not_run", leadCount:liveSource("gdelt-news-leads")?.leadCount ?? 0, note:"News discovery only; every lead remains unverified until checked against primary sources." }
];
const summary = {
  total:checks.length,
  fresh:checks.filter((x)=>x.freshness==="fresh").length,
  stale:checks.filter((x)=>x.freshness==="stale").length,
  blocked:checks.filter((x)=>["blocked","blocked_pending_sec_user_agent"].includes(x.freshness)||x.status==="blocked").length,
  missing:checks.filter((x)=>x.freshness==="not_integrated").length,
  unknown:checks.filter((x)=>x.freshness==="unknown").length,
  delayedByDesign:checks.filter((x)=>x.freshness==="delayed_by_design").length
};
const result = {
  schemaVersion:1,
  generatedAt:now.toISOString(),
  status:summary.stale || summary.blocked || summary.missing || summary.unknown ? "coverage_limited" : "monitored",
  policyNote:policy.purpose,
  summary,
  checks,
  guardrails:[
    "Snapshot freshness is not the same as the age of the underlying economic observation.",
    "Workflow success does not prove that a provider returned new data.",
    "Missing or blocked sources are never represented as zero.",
    "Quarterly and monthly sources retain their native publication cadence."
  ]
};
const output=path.join(ROOT,"world-intelligence/state/source-health.json");
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify(result,null,2)+"\n");
console.log(`Source Health built: ${summary.fresh} fresh, ${summary.stale} stale, ${summary.blocked} blocked, ${summary.missing} not integrated.`);
