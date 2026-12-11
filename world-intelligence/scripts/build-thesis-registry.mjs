import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATE = path.join(ROOT, "world-intelligence/state");
const read = (name, fallback) => {
  const file = path.join(STATE, name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
};
const review = read("llm-review.json", { status: "not_available", reviews: [] });
const ledgerPath = path.join(STATE, "events.jsonl");
const ledger = fs.existsSync(ledgerPath) ? fs.readFileSync(ledgerPath, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
const latestEvents = new Map();
for (const row of ledger) {
  const old = latestEvents.get(row.event_id);
  if (!old || row.revision > old.revision) latestEvents.set(row.event_id, row);
}
const historyPath = path.join(STATE, "theses.jsonl");
const history = fs.existsSync(historyPath) ? fs.readFileSync(historyPath, "utf8").split(/\r?\n/).filter(Boolean).map(JSON.parse) : [];
const latestById = new Map();
for (const row of history) {
  const old = latestById.get(row.thesisId);
  if (!old || row.revision > old.revision) latestById.set(row.thesisId, row);
}
const appended = [];
if (review.status === "completed") {
  for (const item of review.reviews) {
    if (!item.claim || item.verdict === "insufficient_evidence") continue;
    const normalize = value => value.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const thesisId = "TH-" + createHash("sha256").update(item.asset + "|" + normalize(item.claim)).digest("hex").slice(0, 16);
    const supporting = item.supportEventIds.map(id => latestEvents.get(id)).filter(Boolean);
    const counter = item.counterEventIds.map(id => latestEvents.get(id)).filter(Boolean);
    if (supporting.length !== item.supportEventIds.length || counter.length !== item.counterEventIds.length) throw new Error(\`Thesis \${thesisId} references missing event revisions.\`);
    if (item.verdict === "strengthening" && !supporting.length) throw new Error(\`Thesis \${thesisId} has no support evidence.\`);
    if (["weakening", "rejected"].includes(item.verdict) && !counter.length) throw new Error(\`Thesis \${thesisId} has no counter evidence.\`);
    const previous = latestById.get(thesisId);
    const record = {
      thesisId, revision: (previous?.revision ?? 0) + 1,
      status: item.verdict, asset: item.asset, claim: item.claim,
      mechanism: item.mechanism ?? null,
      supportingEvidence: supporting.map(row => ({ eventId: row.event_id, revision: row.revision, payloadHash: row.payload_hash, evidence: row.event.evidence })),
      counterEvidence: counter.map(row => ({ eventId: row.event_id, revision: row.revision, payloadHash: row.payload_hash, evidence: row.event.evidence })),
      assumptions: item.assumptions, invalidationConditions: item.invalidationConditions,
      confidence: item.confidence, confidenceRationale: item.confidenceRationale ?? "",
      unresolvedQuestions: item.unresolvedQuestions,
      reviewModel: review.model ?? null, reviewedAt: review.generatedAt,
      humanReviewRequired: true
    };
    const fingerprint = JSON.stringify({ ...record, revision: undefined, reviewedAt: undefined });
    const oldFingerprint = previous ? JSON.stringify({ ...previous, revision: undefined, reviewedAt: undefined }) : null;
    if (fingerprint !== oldFingerprint) {
      history.push(record); latestById.set(thesisId, record); appended.push(record);
    }
  }
}
fs.mkdirSync(STATE, { recursive: true });
if (appended.length) fs.appendFileSync(historyPath, appended.map(row => JSON.stringify(row)).join("\n") + "\n");
const records = [...latestById.values()].sort((a, b) => a.asset.localeCompare(b.asset) || a.thesisId.localeCompare(b.thesisId));
const output = {
  schemaVersion: 1, generatedAt: new Date().toISOString(),
  status: review.status === "completed" ? (records.length ? "theses_available_for_human_review" : "no_actionable_theses") : "awaiting_llm_review",
  counts: {
    total: records.length,
    strengthening: records.filter(x => x.status === "strengthening").length,
    weakening: records.filter(x => x.status === "weakening").length,
    rejected: records.filter(x => x.status === "rejected").length
  },
  theses: records,
  policy: { appendOnlyHistory: true, everyRevisionHasEvidenceRefs: true, humanReviewRequired: true, noPricePrediction: true, noTradeExecution: true }
};
fs.writeFileSync(path.join(STATE, "thesis-registry.json"), JSON.stringify(output, null, 2) + "\n");
console.log(\`Thesis Registry: \${records.length} current theses, \${appended.length} new revisions.\`);
