import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readOptional = (relative) => {
  const file = path.join(ROOT, relative);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null;
};
const packets = readOptional("world-intelligence/state/intelligence-packets.json");
const worldState = readOptional("world-intelligence/state/world-state.json");
const eventIndex = readOptional("world-intelligence/state/event-index.json");
const contradictionQueue = readOptional("world-intelligence/state/contradiction-queue.json");
const brief = readOptional("world-intelligence/state/briefs/latest.json");
const sourceHealth = readOptional("world-intelligence/state/source-health.json");
const brain = readOptional("world-intelligence/state/intelligence-brain.json");
const thesisRegistry = readOptional("world-intelligence/state/thesis-registry.json");
if (!packets || packets.packets?.length !== 23) throw new Error("Capital bridge requires complete 23-asset intelligence packets");
const candidates = [];
for (const packet of packets.packets) {
  for (const event of packet.evidencePackets) {
    const impact = event.impact;
    if (!impact || !Number.isInteger(impact.materiality) || impact.materiality < 3) continue;
    if (typeof impact.confidence !== "number" || impact.confidence < 0.6) continue;
    if (!["verified", "partially_verified"].includes(event.quality?.status)) continue;
    if (!["fresh", "delayed"].includes(event.quality?.freshness)) continue;
    if (!Array.isArray(event.evidence) || event.evidence.length === 0) continue;
    candidates.push({
      candidateId: `WIL:${packet.asset}:${event.eventId}`,
      asset: packet.asset,
      eventId: event.eventId,
      status: "research_only",
      stance: event.stance,
      materiality: impact.materiality,
      confidence: impact.confidence,
      direction: impact.direction ?? "unknown",
      horizon: impact.horizon ?? "unknown",
      mechanism: impact.mechanism ?? null,
      evidenceRefs: event.evidence,
      counterEvidence: event.counterEvidence,
      invalidationConditions: event.invalidationConditions
    });
  }
}
const output = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  policy: {
    researchOnly: true,
    executionAllowed: false,
    portfolioMutationAllowed: false,
    fixedUniverseAssetCount: 23
  },
  researchCandidates: candidates,
  riskContext: {
    unresolvedContradictionCandidates: contradictionQueue?.candidateCount ?? 0,
    contradictionPolicy: contradictionQueue?.policy ?? "No contradiction queue available.",
    eventCount: packets.summary.totalLatestEventsLinked,
    briefStatus: brief?.status ?? "not_available",
    intelligenceBrainStatus: brain?.status ?? "not_available",
    intelligenceReviewQueueCount: brain?.counts?.eventsNeedingReview ?? 0,
    crossDomainCoOccurrencesForReview: brain?.counts?.crossDomainCoOccurrences ?? 0,
    thesisRegistryStatus: thesisRegistry?.status ?? "not_available",
    thesisCounts: thesisRegistry?.counts ?? { total: 0, strengthening: 0, weakening: 0, rejected: 0 }
  },
  dataHealth: {
    worldStateStatus: worldState?.status ?? "not_available",
    warnings: [...(worldState?.dataQualityWarnings ?? ["World State unavailable."]), ...(sourceHealth?.checks ?? []).filter((item) => ["stale", "blocked", "not_integrated"].includes(item.freshness) || item.status === "blocked").map((item) => `${item.sourceId}: ${item.freshness ?? item.status}`)],
    sourceHealth: sourceHealth?.summary ?? null,
    sourceChecks: sourceHealth?.checks ?? [],
    missingOrPartialDomains: Object.entries(worldState?.domains ?? {}).filter(([, value]) => value.coverage !== "active_foundation" && value.coverage !== "complete").map(([domain, value]) => ({ domain, coverage: value.coverage, gaps: value.gaps ?? [] })),
    entityCount: eventIndex?.entityCount ?? 0,
    intelligenceBrainStatus: brain?.status ?? "not_available"
  }
};
const outputPath = path.join(ROOT, "world-intelligence/state/capital-os-bridge.json");
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(output, null, 2) + "\n");
console.log(`Capital OS research bridge built: ${candidates.length} candidates; execution remains disabled.`);
