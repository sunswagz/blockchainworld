import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const INBOX = path.join(ROOT, "world-intelligence/inbox");
const LEDGER = path.join(ROOT, "world-intelligence/state/events.jsonl");

const required = ["event_id", "event_type", "title", "published_at", "observed_at", "domain", "stance", "summary", "entities", "evidence", "quality"];
const eventTypes = new Set(["filing", "macro_release", "company_update", "capex", "supply_chain", "policy", "energy", "market_structure", "onchain", "geopolitical", "other"]);
const domains = new Set(["macro", "technology", "energy", "semiconductor", "financial", "crypto", "geopolitics"]);
const stances = new Set(["fact", "interpretation", "hypothesis"]);
const sourceTypes = new Set(["primary", "licensed_data", "secondary", "social_lead"]);
const entityTypes = new Set(["asset", "company", "industry", "technology", "macro_driver", "institution", "protocol", "chain", "government", "supplier", "customer"]);
const qualityStatuses = new Set(["verified", "partially_verified", "unverified", "conflicted", "stale"]);
const freshnessValues = new Set(["fresh", "delayed", "stale", "unknown"]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
function isDateTime(value) {
  return typeof value === "string" && Number.isFinite(Date.parse(value)) && /^\d{4}-\d{2}-\d{2}T/.test(value);
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  return value;
}
function hash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}
function validateEvent(event, label) {
  assert(event && typeof event === "object" && !Array.isArray(event), `${label}: event must be an object`);
  for (const key of required) assert(Object.hasOwn(event, key), `${label}: missing ${key}`);
  assert(typeof event.event_id === "string" && event.event_id.trim(), `${label}: event_id is required`);
  assert(eventTypes.has(event.event_type), `${label}: invalid event_type`);
  assert(typeof event.title === "string" && event.title.trim(), `${label}: title is required`);
  assert(isDateTime(event.published_at) && isDateTime(event.observed_at), `${label}: published_at and observed_at must be ISO date-time values`);
  assert(Array.isArray(event.domain) && event.domain.length > 0 && event.domain.every((item) => domains.has(item)), `${label}: domain must contain supported domains`);
  assert(new Set(event.domain).size === event.domain.length, `${label}: domain values must be unique`);
  assert(stances.has(event.stance), `${label}: stance must be fact, interpretation or hypothesis`);
  assert(typeof event.summary === "string" && event.summary.trim(), `${label}: summary is required`);
  assert(Array.isArray(event.entities), `${label}: entities must be an array`);
  for (const entity of event.entities) {
    assert(entity && typeof entity.entity_id === "string" && entity.entity_id, `${label}: entity_id is required`);
    assert(entityTypes.has(entity.entity_type), `${label}: invalid entity_type`);
    assert(typeof entity.relationship === "string" && entity.relationship, `${label}: entity relationship is required`);
  }
  assert(Array.isArray(event.evidence) && event.evidence.length > 0, `${label}: at least one evidence item is required`);
  for (const evidence of event.evidence) {
    assert(typeof evidence.source_id === "string" && evidence.source_id, `${label}: evidence source_id is required`);
    assert(typeof evidence.url === "string" && URL.canParse(evidence.url), `${label}: evidence URL must be absolute`);
    assert(sourceTypes.has(evidence.source_type), `${label}: invalid evidence source_type`);
    assert(isDateTime(evidence.retrieved_at), `${label}: evidence retrieved_at must be an ISO date-time`);
    if (evidence.published_at !== undefined && evidence.published_at !== null) assert(isDateTime(evidence.published_at), `${label}: evidence published_at must be ISO date-time or null`);
  }
  assert(event.quality && qualityStatuses.has(event.quality.status), `${label}: invalid quality status`);
  assert(freshnessValues.has(event.quality.freshness), `${label}: invalid freshness`);
  if (event.occurred_at !== undefined && event.occurred_at !== null) assert(isDateTime(event.occurred_at), `${label}: occurred_at must be ISO date-time or null`);
  if (event.impact?.materiality !== undefined) assert(Number.isInteger(event.impact.materiality) && event.impact.materiality >= 0 && event.impact.materiality <= 5, `${label}: impact.materiality must be 0..5`);
  if (event.impact?.confidence !== undefined) assert(typeof event.impact.confidence === "number" && event.impact.confidence >= 0 && event.impact.confidence <= 1, `${label}: impact.confidence must be 0..1`);
}

function readJsonl(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs.readFileSync(filePath, "utf8").split(/\r?\n/).filter(Boolean).map((line, index) => {
    try { return JSON.parse(line); }
    catch { throw new Error(`${filePath}: invalid JSON on line ${index + 1}`); }
  });
}

const explicitInput = process.argv[2];
const inputs = explicitInput
  ? [path.resolve(process.cwd(), explicitInput)]
  : (fs.existsSync(INBOX) ? fs.readdirSync(INBOX).filter((name) => name.endsWith(".jsonl")).sort().map((name) => path.join(INBOX, name)) : []);

if (inputs.length === 0) {
  console.log("No event inbox files found; ledger unchanged.");
  process.exit(0);
}

const ledger = readJsonl(LEDGER);
const latestById = new Map();
for (const record of ledger) {
  assert(record && typeof record.event_id === "string" && Number.isInteger(record.revision), "Existing ledger contains an invalid envelope");
  const prior = latestById.get(record.event_id);
  if (!prior || record.revision > prior.revision) latestById.set(record.event_id, record);
}

const pending = [];
let inputCount = 0;
for (const input of inputs) {
  for (const [index, event] of readJsonl(input).entries()) {
    inputCount += 1;
    const label = `${input}:${index + 1}`;
    validateEvent(event, label);
    const payloadHash = hash(event);
    const prior = latestById.get(event.event_id);
    if (prior?.payload_hash === payloadHash) continue;
    const record = {
      event_id: event.event_id,
      revision: (prior?.revision ?? 0) + 1,
      payload_hash: payloadHash,
      supersedes_hash: prior?.payload_hash ?? null,
      ingested_at: new Date().toISOString(),
      event
    };
    pending.push(record);
    latestById.set(event.event_id, record);
  }
}

if (pending.length > 0) {
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
  fs.appendFileSync(LEDGER, pending.map((record) => JSON.stringify(record)).join("\n") + "\n");
}
console.log(JSON.stringify({
  inputFiles: inputs.length,
  inputEvents: inputCount,
  acceptedRevisions: pending.length,
  duplicateEventsSkipped: inputCount - pending.length,
  ledgerRecords: ledger.length + pending.length,
  ledger: path.relative(ROOT, LEDGER)
}, null, 2));
