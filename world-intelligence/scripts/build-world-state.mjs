import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));
const readText = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), "utf8");
const registry = readJson("world-intelligence/config/source-registry.json");
const focus = readJson("world-intelligence/config/focus-universe.json");
const gciFocus = readJson("global-capital-intelligence/assets/data/focus-universe.json");
const credit = readJson("global-capital-intelligence/credit-cycle/data/latest.json");
const capitalFlow = readJson("global-capital-intelligence/assets/data/capital-flow.json");
const etf = readJson("global-capital-intelligence/assets/data/etf-flows.json");
const alerts = readJson("global-capital-intelligence/assets/data/capital-alerts.json");
const assetProfiles = readJson("global-capital-intelligence/assets/data/asset-profiles.json");
const gciReadme = readText("global-capital-intelligence/README.md");
const now = new Date().toISOString();
const eventLedgerPath = path.join(ROOT, "world-intelligence/state/events.jsonl");
const eventLedger = fs.existsSync(eventLedgerPath)
  ? fs.readFileSync(eventLedgerPath, "utf8").split(/\r?\n/).filter(Boolean).map((line, index) => {
      try { return JSON.parse(line); }
      catch { throw new Error(`Event ledger contains invalid JSON on line ${index + 1}`); }
    })
  : [];
const eventIndexPath = path.join(ROOT, "world-intelligence/state/event-index.json");
const contradictionQueuePath = path.join(ROOT, "world-intelligence/state/contradiction-queue.json");
const intelligencePacketsPath = path.join(ROOT, "world-intelligence/state/intelligence-packets.json");
const intelligencePackets = fs.existsSync(intelligencePacketsPath) ? JSON.parse(fs.readFileSync(intelligencePacketsPath, "utf8")) : null;
const eventIndex = fs.existsSync(eventIndexPath) ? JSON.parse(fs.readFileSync(eventIndexPath, "utf8")) : null;
const contradictionQueue = fs.existsSync(contradictionQueuePath) ? JSON.parse(fs.readFileSync(contradictionQueuePath, "utf8")) : null;
const latestEventRevisions = new Map();
for (const record of eventLedger) {
  if (!record.event_id || !Number.isInteger(record.revision) || !record.payload_hash || !record.event) {
    throw new Error("Event ledger contains an invalid revision envelope");
  }
  const previous = latestEventRevisions.get(record.event_id);
  if (!previous || record.revision > previous.revision) latestEventRevisions.set(record.event_id, record);
}

const normalize = (symbol) => symbol.split(":").at(-1).replace(/USDT$/, "");
const expected = focus.assets.map((item) => item.symbol).sort();
const observed = gciFocus.items.filter((item) => item.kind === "investment").map((item) => normalize(item.symbol)).sort();
const reference = gciFocus.items.filter((item) => item.kind === "reference").map((item) => normalize(item.symbol)).sort();

const same = (a, b) => a.length === b.length && a.every((value, index) => value === b[index]);
if (focus.assets.length !== 23) throw new Error(`WIL universe must contain 23 assets; found ${focus.assets.length}`);
if (new Set(focus.assets.map((item) => item.symbol)).size !== 23) throw new Error("WIL universe contains duplicate symbols");
if (!same(expected, observed)) throw new Error("WIL Focus Universe does not match the existing GCI investment universe");
if (!same(focus.reference_indicators.map((item) => item.symbol).sort(), reference)) throw new Error("WIL reference indicators do not match GCI reference indicators");
if (credit.successfulSeries !== credit.totalSeries) throw new Error("Credit-cycle source is not fully successful; refusing to mark macro snapshot healthy");
if (!Array.isArray(etf.funds) || !etf.asOf) throw new Error("ETF flow snapshot missing funds or asOf");
if (!Array.isArray(alerts.signals) || !Array.isArray(alerts.watchItems)) throw new Error("Capital alert snapshot has an unexpected shape");

const secGateBlocked = /awaiting_sec_user_agent|HTTP 403/i.test(gciReadme);
const byDomain = Object.fromEntries(registry.domains.map((domain) => [domain.id, {
  name: domain.name,
  coverage: domain.coverage,
  sourceCount: domain.existing_sources.length,
  gaps: domain.gaps
}]));

byDomain.macro.observations = {
  provider: credit.provider,
  updatedAt: credit.updatedAt,
  successfulSeries: credit.successfulSeries,
  totalSeries: credit.totalSeries
};
byDomain.technology.secAccess = secGateBlocked ? "blocked_pending_secret_and_runner_verification" : "requires_manual_verification";
byDomain.technology.companyFilingsLane = capitalFlow.lanes.find((lane) => lane.id === "company-filings")?.status ?? "unknown";
byDomain.technology.note = "Lane metadata is not proof of a successful recent SEC fetch; README access gate takes precedence until a runner request is verified.";
byDomain.semiconductor.etfContext = {
  provider: etf.provider,
  asOf: etf.asOf,
  updatedAt: etf.updatedAt,
  matchedFunds: etf.selectedCoverage?.matchedFunds ?? null,
  missingTickers: etf.selectedCoverage?.missingTickers ?? []
};
byDomain.financial.etfAsOf = etf.asOf;
byDomain.financial.sec13fAsOf = alerts.dataAsOf?.["13f"] ?? null;
byDomain.financial.secAccess = byDomain.technology.secAccess;
byDomain.financial.alerts = {
  status: alerts.status,
  generatedAt: alerts.generatedAt,
  signalCount: alerts.signals.length,
  watchItemCount: alerts.watchItems.length
};
byDomain.crypto.marketDataScope = "Binance Spot only; not whole-market or on-chain net flows";
byDomain.knowledge.assetProfileCount = Array.isArray(assetProfiles.profiles) ? assetProfiles.profiles.length : (assetProfiles.profileCount ?? null);

const dataQualityWarnings = [];
if (secGateBlocked) dataQualityWarnings.push("SEC collector access gate remains blocked/pending; do not treat lane metadata as fresh SEC evidence.");
if (etf.selectedCoverage?.missingTickers?.length) dataQualityWarnings.push(`ETFIQ daily-flow coverage is partial; ${etf.selectedCoverage.missingTickers.length} selected tickers are missing.`);
dataQualityWarnings.push("Energy domain has focus assets but no integrated generation/grid/power dataset yet.");
dataQualityWarnings.push("Semiconductor domain still lacks integrated capacity, HBM, packaging and equipment-order datasets.");
dataQualityWarnings.push("Crypto market observations are limited to the configured Binance Spot scope; no comprehensive on-chain flow layer is claimed.");

const result = {
  schemaVersion: 1,
  generatedAt: now,
  status: "initial_integration_snapshot",
  policy: {
    focusUniverseFixed: true,
    investmentAssetCount: focus.assets.length,
    cryptoMode: "observation_only",
    referenceIndicatorsExcludedFromAssetCount: true,
    noTradeExecution: true
  },
  focusUniverse: {
    symbols: focus.assets.map((item) => item.symbol),
    referenceIndicators: focus.reference_indicators.map((item) => item.symbol),
    matchesExistingGciUniverse: true
  },
  eventLedger: {
    revisionCount: eventLedger.length,
    uniqueEventCount: latestEventRevisions.size,
    latestRevisionCount: [...latestEventRevisions.values()].filter((record) => record.revision > 1).length,
    lastIngestedAt: eventLedger.at(-1)?.ingested_at ?? null,
    indexedEntityCount: eventIndex?.entityCount ?? 0,
    contradictionCandidateCount: contradictionQueue?.candidateCount ?? 0,
    contradictionQueuePolicy: contradictionQueue?.policy ?? "No contradiction queue generated yet.",
    intelligencePacketAssetCount: intelligencePackets?.packets?.length ?? 0,
    assetsWithEvidence: intelligencePackets?.summary?.assetsWithEvents ?? 0,
    linkedLatestEvents: intelligencePackets?.summary?.totalLatestEventsLinked ?? 0
  },
  sourceSnapshots: {
    gciFocusUniverse: { generatedAt: gciFocus.generatedAt, assetCount: gciFocus.investmentAssetCount, referenceIndicatorCount: gciFocus.referenceIndicatorCount },
    creditCycle: { updatedAt: credit.updatedAt, status: credit.status, successfulSeries: credit.successfulSeries, totalSeries: credit.totalSeries },
    etfFlows: { provider: etf.provider, asOf: etf.asOf, updatedAt: etf.updatedAt, status: etf.status, matchedFunds: etf.selectedCoverage?.matchedFunds ?? null, missingTickers: etf.selectedCoverage?.missingTickers ?? [] },
    capitalAlerts: { generatedAt: alerts.generatedAt, status: alerts.status, dataAsOf: alerts.dataAsOf, signalCount: alerts.signals.length, watchItemCount: alerts.watchItems.length }
  },
  domains: byDomain,
  dataQualityWarnings,
  disclaimer: "This is a source-integration and coverage snapshot, not a live market forecast or investment recommendation."
};

const output = path.join(ROOT, "world-intelligence/state/world-state.json");
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
console.log(`World State built: ${focus.assets.length} assets, ${registry.domains.length} domains, ${output}`);
