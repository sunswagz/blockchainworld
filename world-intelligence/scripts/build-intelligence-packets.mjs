import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));
const focus = readJson("world-intelligence/config/focus-universe.json");
const ledgerPath = path.join(ROOT, "world-intelligence/state/events.jsonl");
const outputPath = path.join(ROOT, "world-intelligence/state/intelligence-packets.json");
const ledger = fs.existsSync(ledgerPath)
  ? fs.readFileSync(ledgerPath, "utf8").split(/\r?\n/).filter(Boolean).map((line, index) => {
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
const events = [...latestById.values()];
const normalize = (value) => String(value).trim().toUpperCase().replace(/^ASSET:/, "");
const packets = focus.assets.map((asset) => {
  const related = events.filter((record) => (record.event.entities ?? []).some((entity) => normalize(entity.entity_id) === asset.symbol));
  const eventPackets = related.map((record) => {
    const event = record.event;
    const entities = (event.entities ?? []).map((entity) => ({
      entityId: entity.entity_id,
      entityType: entity.entity_type,
      relationship: entity.relationship
    }));
    const causalChain = (event.causal_chain ?? []).map((edge) => ({
      ...edge,
      evidentialStatus: edge.stance === "fact" ? "source_asserted_fact" : edge.stance === "interpretation" ? "analyst_interpretation" : "hypothesis"
    }));
    return {
      eventId: record.event_id,
      revision: record.revision,
      title: event.title,
      publishedAt: event.published_at,
      observedAt: event.observed_at,
      domains: event.domain,
      stance: event.stance,
      summary: event.summary,
      quality: event.quality,
      impact: event.impact ?? null,
      relatedEntities: entities,
      causalChain,
      evidence: event.evidence,
      counterEvidence: event.counter_evidence ?? [],
      invalidationConditions: event.invalidation_conditions ?? [],
      limitations: [
        ...((event.quality?.status === "unverified" || event.quality?.status === "partially_verified") ? ["Evidence is not fully verified."] : []),
        ...((event.quality?.freshness === "stale" || event.quality?.freshness === "unknown") ? ["Freshness is stale or unknown."] : []),
        ...(!event.counter_evidence?.length ? ["No counter-evidence supplied; absence is not evidence of confirmation."] : []),
        ...(!event.invalidation_conditions?.length ? ["No explicit invalidation condition supplied."] : [])
      ]
    };
  });
  const byStance = {
    fact: eventPackets.filter((item) => item.stance === "fact").length,
    interpretation: eventPackets.filter((item) => item.stance === "interpretation").length,
    hypothesis: eventPackets.filter((item) => item.stance === "hypothesis").length
  };
  const materiality = eventPackets.map((item) => item.impact?.materiality).filter(Number.isInteger);
  const confidence = eventPackets.map((item) => item.impact?.confidence).filter((value) => typeof value === "number");
  return {
    asset: asset.symbol,
    category: asset.category,
    priority: asset.priority,
    eventCount: eventPackets.length,
    stanceCounts: byStance,
    latestEventAt: eventPackets.map((item) => item.publishedAt).sort().at(-1) ?? null,
    materialityRange: materiality.length ? { min: Math.min(...materiality), max: Math.max(...materiality) } : null,
    confidenceRange: confidence.length ? { min: Math.min(...confidence), max: Math.max(...confidence) } : null,
    evidencePackets: eventPackets
  };
});
const result = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  policy: {
    fixedUniverse: true,
    assetCount: packets.length,
    cryptoObservationOnly: true,
    noPriceProbabilityInference: true,
    noTradeExecution: true,
    emptyPacketMeansNoQualifyingEventInLedgerNotNoRisk: true
  },
  summary: {
    assetsWithEvents: packets.filter((packet) => packet.eventCount > 0).length,
    totalLatestEventsLinked: packets.reduce((sum, packet) => sum + packet.eventCount, 0),
    factEvents: packets.reduce((sum, packet) => sum + packet.stanceCounts.fact, 0),
    interpretationEvents: packets.reduce((sum, packet) => sum + packet.stanceCounts.interpretation, 0),
    hypothesisEvents: packets.reduce((sum, packet) => sum + packet.stanceCounts.hypothesis, 0)
  },
  packets
};
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(result, null, 2) + "\n");
console.log(`Intelligence packets built: ${result.summary.assetsWithEvents}/${packets.length} assets have linked events.`);
