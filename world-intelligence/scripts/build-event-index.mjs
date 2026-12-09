import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const LEDGER = path.join(ROOT, "world-intelligence/state/events.jsonl");
const FOCUS = path.join(ROOT, "world-intelligence/config/focus-universe.json");
const OUTPUT = path.join(ROOT, "world-intelligence/state/event-index.json");
const CONTRADICTIONS = path.join(ROOT, "world-intelligence/state/contradiction-queue.json");

const focus = JSON.parse(fs.readFileSync(FOCUS, "utf8"));
const symbolSet = new Set(focus.assets.map((item) => item.symbol));
const aliases = new Map();
for (const asset of focus.assets) {
  aliases.set(asset.symbol.toUpperCase(), asset.symbol);
  aliases.set(`ASSET:${asset.symbol}`.toUpperCase(), asset.symbol);
}
const canonicalEntity = (entity) => {
  const raw = String(entity.entity_id).trim();
  const upper = raw.toUpperCase();
  return aliases.get(upper) ?? raw.toLowerCase().replace(/\s+/g, "_");
};
const ledger = fs.existsSync(LEDGER)
  ? fs.readFileSync(LEDGER, "utf8").split(/\r?\n/).filter(Boolean).map((line, index) => {
      try { return JSON.parse(line); }
      catch { throw new Error(`Invalid event ledger JSON at line ${index + 1}`); }
    })
  : [];

const latestById = new Map();
for (const record of ledger) {
  if (!record.event_id || !Number.isInteger(record.revision) || !record.event || !record.payload_hash) {
    throw new Error("Invalid event ledger revision envelope");
  }
  const previous = latestById.get(record.event_id);
  if (!previous || record.revision > previous.revision) latestById.set(record.event_id, record);
}
const latest = [...latestById.values()];
const entityIndex = {};
for (const record of latest) {
  for (const entity of record.event.entities ?? []) {
    const id = canonicalEntity(entity);
    entityIndex[id] ??= { entityId: id, entityType: entity.entity_type, eventIds: [], domains: [], focusAsset: symbolSet.has(id) };
    entityIndex[id].eventIds.push(record.event_id);
    entityIndex[id].domains = [...new Set([...entityIndex[id].domains, ...(record.event.domain ?? [])])].sort();
  }
}
for (const entity of Object.values(entityIndex)) entity.eventIds = [...new Set(entity.eventIds)].sort();

const contradictions = [];
for (let i = 0; i < latest.length; i++) {
  const a = latest[i].event;
  if (!a.impact || !["positive", "negative"].includes(a.impact.direction)) continue;
  for (let j = i + 1; j < latest.length; j++) {
    const b = latest[j].event;
    if (!b.impact || !["positive", "negative"].includes(b.impact.direction)) continue;
    if (a.impact.direction === b.impact.direction) continue;
    if (a.event_type !== b.event_type) continue;
    if (a.quality?.status === "stale" || b.quality?.status === "stale") continue;
    const sharedDomains = (a.domain ?? []).filter((domain) => (b.domain ?? []).includes(domain));
    if (sharedDomains.length === 0) continue;
    const aEntities = new Set((a.entities ?? []).map(canonicalEntity));
    const sharedEntities = (b.entities ?? []).map(canonicalEntity).filter((id) => aEntities.has(id));
    if (sharedEntities.length === 0) continue;
    const daysApart = Math.abs(Date.parse(a.published_at) - Date.parse(b.published_at)) / 86400000;
    if (!Number.isFinite(daysApart) || daysApart > 45) continue;
    contradictions.push({
      candidateId: [latest[i].event_id, latest[j].event_id].sort().join("::"),
      status: "needs_human_review",
      classification: "opposing_impact_assessments",
      note: "Potential disagreement only; differing interpretations are not proof that either source is false.",
      sharedEntities: [...new Set(sharedEntities)].sort(),
      sharedDomains: sharedDomains.sort(),
      eventIds: [latest[i].event_id, latest[j].event_id],
      directions: [a.impact.direction, b.impact.direction],
      evidenceRefs: [
        ...(a.evidence ?? []).map((item) => ({ eventId: latest[i].event_id, sourceId: item.source_id, url: item.url })),
        ...(b.evidence ?? []).map((item) => ({ eventId: latest[j].event_id, sourceId: item.source_id, url: item.url }))
      ]
    });
  }
}
const result = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  ledgerRevisionCount: ledger.length,
  uniqueEventCount: latest.length,
  entityCount: Object.keys(entityIndex).length,
  focusAssetEntities: Object.values(entityIndex).filter((entity) => entity.focusAsset).length,
  entities: entityIndex
};
fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
fs.writeFileSync(OUTPUT, JSON.stringify(result, null, 2) + "\n");
fs.writeFileSync(CONTRADICTIONS, JSON.stringify({
  schemaVersion: 1,
  generatedAt: result.generatedAt,
  candidateCount: contradictions.length,
  policy: "Candidates are not automatic verdicts; human review and source-level evidence are required.",
  candidates: contradictions
}, null, 2) + "\n");
console.log(`Event index built: ${latest.length} unique events, ${Object.keys(entityIndex).length} entities, ${contradictions.length} contradiction candidates.`);
