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
  { sourceId:"energy-grid-power", domain:"energy", freshness:"not_integrated", status:"missing", note:"No integrated generation, grid, capacity or power-price dataset is currently registered." },
  { sourceId:"semiconductor-capacity-hbm", domain:"semiconductor", freshness:"not_integrated", status:"missing", note:"No integrated capacity, HBM, packaging or equipment-order dataset is currently registered." },
  { sourceId:"crypto-onchain-flows", domain:"crypto", freshness:"not_integrated", status:"missing", note:"Current Binance Spot observations do not represent comprehensive on-chain, stablecoin or DEX flows." },
  { sourceId:"sec-company-filings", domain:"technology", freshness:secBlocked ? "blocked" : "unverified", status:secBlocked ? "blocked" : "unverified", note:"A configured secret and successful request from the GitHub runner are required before claiming fresh SEC filings." }
];
const summary = {
  total:checks.length,
  fresh:checks.filter((x)=>x.freshness==="fresh").length,
  stale:checks.filter((x)=>x.freshness==="stale").length,
  blocked:checks.filter((x)=>["blocked","blocked_pending_sec_user_agent"].includes(x.freshness)||x.status==="blocked").length,
  missing:checks.filter((x)=>x.freshness==="not_integrated").length,
  delayedByDesign:checks.filter((x)=>x.freshness==="delayed_by_design").length
};
const result = {
  schemaVersion:1,
  generatedAt:now.toISOString(),
  status:summary.stale || summary.blocked || summary.missing ? "coverage_limited" : "monitored",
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
