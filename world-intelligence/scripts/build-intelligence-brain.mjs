import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const read = (relative, fallback = null) => {
  const file = path.join(ROOT, relative);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
};
const focus = read("world-intelligence/config/focus-universe.json");
const ledgerPath = path.join(ROOT, "world-intelligence/state/events.jsonl");
const ledger = fs.existsSync(ledgerPath)
  ? fs.readFileSync(ledgerPath, "utf8").split(/\r?\n/).filter(Boolean).map((line, i) => {
      try { return JSON.parse(line); } catch { throw new Error(`Invalid event ledger JSON at line ${i + 1}`); }
    }) : [];
const latestById = new Map();
for (const record of ledger) {
  if (!record.event_id || !Number.isInteger(record.revision) || !record.event || !record.payload_hash) throw new Error("Invalid event ledger revision envelope");
  const previous = latestById.get(record.event_id);
  if (!previous || record.revision > previous.revision) latestById.set(record.event_id, record);
}
const events = [...latestById.values()].sort((a,b) => Date.parse(b.event.published_at) - Date.parse(a.event.published_at));
const packets = read("world-intelligence/state/intelligence-packets.json", { packets: [] });
const index = read("world-intelligence/state/event-index.json", { entities: {}, entityCount: 0 });
const contradictions = read("world-intelligence/state/contradiction-queue.json", { candidateCount: 0, candidates: [] });
const health = read("world-intelligence/state/source-health.json", { summary: null, checks: [] });
const normalize = value => String(value ?? "").trim().toUpperCase().replace(/^ASSET:/, "");
const byAsset = new Map(focus.assets.map(asset => [asset.symbol, []]));
for (const record of events) for (const entity of record.event.entities ?? []) {
  const symbol = normalize(entity.entity_id);
  if (byAsset.has(symbol)) byAsset.get(symbol).push(record);
}
const assetAssessments = focus.assets.map(asset => {
  const linked = byAsset.get(asset.symbol);
  const refs = linked.map(record => ({
    eventId: record.event_id,
    revision: record.revision,
    title: record.event.title,
    stance: record.event.stance,
    publishedAt: record.event.published_at,
    quality: record.event.quality,
    impact: record.event.impact ?? null,
    evidence: record.event.evidence,
    counterEvidence: record.event.counter_evidence ?? [],
    invalidationConditions: record.event.invalidation_conditions ?? [],
    causalEdges: record.event.causal_chain ?? []
  }));
  const explicitEdges = refs.flatMap(event => event.causalEdges.map(edge => ({
    eventId: event.eventId, from: edge.from_entity, to: edge.to_entity,
    mechanism: edge.mechanism, stance: edge.stance, evidenceRefs: event.evidence
  })));
  return {
    asset: asset.symbol, category: asset.category, priority: asset.priority,
    status: refs.length ? "evidence_available_for_review" : "no_qualifying_event_in_ledger",
    eventCount: refs.length,
    facts: refs.filter(x => x.stance === "fact").map(x => x.eventId),
    interpretations: refs.filter(x => x.stance === "interpretation").map(x => x.eventId),
    hypotheses: refs.filter(x => x.stance === "hypothesis").map(x => x.eventId),
    explicitCausalEdges: explicitEdges,
    evidencePackets: refs
  };
});
const entityEvents = new Map();
for (const record of events) for (const entity of record.event.entities ?? []) {
  const id = normalize(entity.entity_id);
  if (!entityEvents.has(id)) entityEvents.set(id, []);
  entityEvents.get(id).push(record);
}
const crossDomainClusters = [...entityEvents.entries()].map(([entityId, records]) => {
  const domains = [...new Set(records.flatMap(r => r.event.domain ?? []))].sort();
  return { entityId, eventIds: [...new Set(records.map(r => r.event_id))], domains };
}).filter(x => x.eventIds.length >= 2 && x.domains.length >= 2).map(x => ({
  ...x, relationship: "co_occurrence_only",
  status: "human_review_required",
  warning: "Cùng entity xuất hiện trong nhiều event/domain không chứng minh quan hệ nhân quả."
}));
const reviewQueue = [];
for (const record of events) {
  const e = record.event;
  const reasons = [];
  if (e.quality?.status !== "verified") reasons.push("verification_not_complete");
  if (!["fresh", "delayed"].includes(e.quality?.freshness)) reasons.push("freshness_not_usable");
  if (!(e.counter_evidence ?? []).length) reasons.push("counter_evidence_missing");
  if (!(e.invalidation_conditions ?? []).length) reasons.push("invalidation_conditions_missing");
  if (e.stance === "hypothesis") reasons.push("hypothesis_requires_independent_review");
  if ((e.causal_chain ?? []).some(edge => edge.stance !== "fact")) reasons.push("causal_interpretation_or_hypothesis_requires_review");
  if (reasons.length) reviewQueue.push({ eventId: record.event_id, title: e.title, reasons, evidenceRefs: e.evidence ?? [] });
}
const output = {
  schemaVersion: 1, generatedAt: new Date().toISOString(),
  status: events.length ? "evidence_available_for_review" : "awaiting_verified_events",
  executiveSummary: events.length
    ? `Có ${events.length} event mới nhất theo event_id trong ledger; Brain đã chuẩn hóa bằng chứng, quan hệ được khai báo và các điểm cần phản biện. Chưa tự động xác nhận luận điểm hay đề xuất giao dịch.`
    : "Chưa có event nào được ingest vào ledger. Intelligence Brain không đủ bằng chứng để kết luận xu hướng, quan hệ nhân quả hoặc thay đổi luận điểm.",
  counts: {
    focusAssets: assetAssessments.length, assetsWithEvents: assetAssessments.filter(x => x.eventCount > 0).length,
    latestEvents: events.length, explicitCausalEdges: assetAssessments.reduce((n,x)=>n+x.explicitCausalEdges.length,0),
    crossDomainCoOccurrences: crossDomainClusters.length, unresolvedContradictions: contradictions.candidateCount ?? 0,
    eventsNeedingReview: reviewQueue.length
  },
  assetAssessments, crossDomainClusters,
  contradictions: (contradictions.candidates ?? []).map(item => ({ ...item, status: item.status ?? "needs_human_review" })),
  reviewQueue,
  dataHealth: { summary: health.summary ?? null, blockedOrStaleSources: (health.checks ?? []).filter(x => x.status === "blocked" || ["blocked","stale","not_integrated","unknown"].includes(x.freshness)).map(x => ({ sourceId:x.sourceId, status:x.status, freshness:x.freshness, asOf:x.asOf ?? null })) },
  policy: {
    fixedUniverseAssetCount: 23, cryptoObservationOnly: true,
    factsInterpretationsHypothesesRemainSeparate: true,
    causalEdgesAreOnlyThoseExplicitlyDeclaredInSourceEvents: true,
    coOccurrenceIsNotCausation: true, noInventedEvidenceOrNumbers: true,
    noPriceProbabilityInference: true, researchOnly: true,
    executionAllowed: false, portfolioMutationAllowed: false
  },
  llmReviewContract: {
    required: true,
    mode: "human_or_external_llm_review_not_run_by_this_workflow",
    instruction: "Review only supplied event/evidence records. Never invent facts, URLs, numbers, dates, causal edges, counter-evidence or confidence. Distinguish fact, interpretation and hypothesis. Treat co-occurrence as a question, not causation. Return claim, mechanism, supportingEvidenceRefs, counterEvidence, assumptions, invalidationConditions, confidenceRationale and unresolvedQuestions. If evidence is insufficient, return insufficient_evidence."
  }
};
const outputPath = path.join(ROOT, "world-intelligence/state/intelligence-brain.json");
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
console.log(`Intelligence Brain built: ${events.length} events, ${output.counts.assetsWithEvents}/23 assets with evidence, ${reviewQueue.length} review items; no model-generated conclusions.`);
