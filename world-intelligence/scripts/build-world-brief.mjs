import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const LEDGER = path.join(ROOT, "world-intelligence/state/events.jsonl");
const FOCUS = JSON.parse(fs.readFileSync(path.join(ROOT, "world-intelligence/config/focus-universe.json"), "utf8"));
const now = new Date();
const brainPath = path.join(ROOT, "world-intelligence/state/intelligence-brain.json");
const intelligenceBrain = fs.existsSync(brainPath) ? JSON.parse(fs.readFileSync(brainPath, "utf8")) : null;
const thesisPath = path.join(ROOT, "world-intelligence/state/thesis-registry.json");
const thesisRegistry = fs.existsSync(thesisPath) ? JSON.parse(fs.readFileSync(thesisPath, "utf8")) : null;
const ledger = fs.existsSync(LEDGER)
  ? fs.readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map((line, index) => {
      try { return JSON.parse(line); }
      catch { throw new Error(`Invalid event ledger JSON at line ${index + 1}`); }
    })
  : [];
const latestById = new Map();
for (const record of ledger) {
  if (!record.event_id || !Number.isInteger(record.revision) || !record.event || !record.payload_hash) throw new Error("Invalid event ledger revision envelope");
  const previous = latestById.get(record.event_id);
  if (!previous || record.revision > previous.revision) latestById.set(record.event_id, record);
}
const latest = [...latestById.values()];
const focusSymbols = new Set(FOCUS.assets.map((item) => item.symbol));
const linkedAssets = (event) => [...new Set((event.entities ?? []).map((entity) => String(entity.entity_id).trim().toUpperCase().replace(/^ASSET:/, "")).filter((symbol) => focusSymbols.has(symbol)))];
const eligible = latest.filter((record) => {
  const event = record.event;
  return event.quality?.status === "verified" || event.quality?.status === "partially_verified";
});
const score = (record) => ({
  materiality: Number.isInteger(record.event.impact?.materiality) ? record.event.impact.materiality : 0,
  confidence: typeof record.event.impact?.confidence === "number" ? record.event.impact.confidence : 0,
  published: Date.parse(record.event.published_at) || 0
});
const rank = (a, b) => {
  const x = score(a), y = score(b);
  return y.materiality - x.materiality || y.confidence - x.confidence || y.published - x.published;
};
const toItem = (record) => ({
  eventId: record.event_id,
  title: record.event.title,
  summary: record.event.summary,
  stance: record.event.stance,
  domains: record.event.domain,
  assets: linkedAssets(record.event),
  publishedAt: record.event.published_at,
  observedAt: record.event.observed_at,
  quality: record.event.quality,
  impact: record.event.impact ?? null,
  evidence: record.event.evidence,
  counterEvidence: record.event.counter_evidence ?? [],
  invalidationConditions: record.event.invalidation_conditions ?? [],
  causalChain: record.event.causal_chain ?? []
});
const dayMs = 24 * 60 * 60 * 1000;
const dailyCutoff = now.getTime() - dayMs;
const weeklyCutoff = now.getTime() - 7 * dayMs;
const daily = eligible.filter((record) => Date.parse(record.event.published_at) >= dailyCutoff).sort(rank).slice(0, 5).map(toItem);
const weekly = eligible.filter((record) => Date.parse(record.event.published_at) >= weeklyCutoff).sort(rank).map(toItem);
const focusImpact = Object.fromEntries(FOCUS.assets.map((asset) => [asset.symbol, {
  eventCount: weekly.filter((item) => item.assets.includes(asset.symbol)).length,
  eventIds: weekly.filter((item) => item.assets.includes(asset.symbol)).map((item) => item.eventId)
}]));
const warnings = [];
if (daily.length === 0) warnings.push("Không có event đủ điều kiện được công bố trong 24 giờ qua theo ledger hiện tại; điều này không chứng minh thế giới không có thay đổi.");
if (eligible.some((record) => record.event.quality?.freshness === "stale" || record.event.quality?.freshness === "unknown")) warnings.push("Một số event được giữ lại có freshness stale/unknown; cần kiểm tra trước khi sử dụng.");
if (latest.some((record) => !record.event.counter_evidence?.length)) warnings.push("Một số event chưa có counter-evidence; không được hiểu là đã được xác nhận đầy đủ.");
const brief = {
  schemaVersion: 1,
  generatedAt: now.toISOString(),
  status: daily.length ? "evidence_available" : "no_material_change_detected_from_ingested_events",
  policy: {
    maxDailyItems: 5,
    ranking: "materiality, confidence, then publication time; not a price prediction",
    noTradeExecution: true,
    noQualifyingEventDoesNotMeanNoRisk: true
  },
  executiveMessage: daily.length
    ? "Có event đủ điều kiện cần xem xét; đọc bằng chứng và phản chứng trước khi thay đổi luận điểm."
    : "Chưa có thay đổi đủ điều kiện được ghi nhận trong dữ liệu đã ingest. Chưa có bằng chứng mới từ ledger; chưa cần hành động chỉ dựa trên sự im lặng của dữ liệu.",
  daily: { windowHours: 24, qualifyingEventCount: daily.length, items: daily },
  weekly: { windowDays: 7, qualifyingEventCount: weekly.length, items: weekly, focusUniverseImpact: focusImpact },
  dataWarnings: warnings,
  thesisRegistry: thesisRegistry ? { status: thesisRegistry.status, counts: thesisRegistry.counts, theses: thesisRegistry.theses.slice(0, 20) } : null,
  intelligenceBrain: intelligenceBrain ? {
    status: intelligenceBrain.status,
    executiveSummary: intelligenceBrain.executiveSummary,
    counts: intelligenceBrain.counts,
    reviewQueue: intelligenceBrain.reviewQueue.slice(0, 10),
    crossDomainClusters: intelligenceBrain.crossDomainClusters.slice(0, 10)
  } : null
};
const outputDir = path.join(ROOT, "world-intelligence/state/briefs");
fs.mkdirSync(outputDir, { recursive: true });
const date = now.toISOString().slice(0, 10);
fs.writeFileSync(path.join(outputDir, `world-brief-${date}.json`), JSON.stringify(brief, null, 2) + "\n");
fs.writeFileSync(path.join(outputDir, "latest.json"), JSON.stringify(brief, null, 2) + "\n");
console.log(`World Brief built: ${daily.length} daily items, ${weekly.length} weekly items.`);
