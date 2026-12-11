import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SOURCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const makeSandbox = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wil-event-engine-"));
  for (const relative of ["world-intelligence/scripts/ingest-events.mjs", "world-intelligence/scripts/build-event-index.mjs", "world-intelligence/scripts/build-intelligence-packets.mjs", "world-intelligence/scripts/build-world-brief.mjs", "world-intelligence/scripts/render-world-brief.mjs", "world-intelligence/config/focus-universe.json"]) {
    const destination = path.join(root, relative);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(SOURCE_ROOT, relative), destination);
  }
  fs.mkdirSync(path.join(root, "world-intelligence/inbox"), { recursive: true });
  return root;
};
const fixture = (overrides = {}) => ({
  event_id: "test-nvda-capex",
  event_type: "capex",
  title: "Test data center capex update",
  published_at: "2026-12-09T12:00:00Z",
  observed_at: "2026-12-09T12:05:00Z",
  domain: ["technology", "semiconductor"],
  stance: "fact",
  summary: "A controlled test event for ingestion.",
  entities: [{ entity_id: "NVDA", entity_type: "asset", relationship: "directly_exposed" }],
  impact: { direction: "positive", horizon: "quarters", mechanism: "test only", materiality: 3, confidence: 0.7 },
  evidence: [{ source_id: "test-primary", url: "https://example.com/test", source_type: "primary", retrieved_at: "2026-12-09T12:05:00Z" }],
  quality: { status: "verified", freshness: "fresh" },
  ...overrides
});
const run = (root, script) => execFileSync(process.execPath, [path.join(root, script)], { cwd: root, encoding: "utf8" });

test("event ingestion is idempotent and revisions preserve prior history", () => {
  const root = makeSandbox();
  const inbox = path.join(root, "world-intelligence/inbox/test.jsonl");
  const ledger = path.join(root, "world-intelligence/state/events.jsonl");
  fs.writeFileSync(inbox, JSON.stringify(fixture()) + "\n");
  run(root, "world-intelligence/scripts/ingest-events.mjs");
  assert.equal(fs.readFileSync(ledger, "utf8").trim().split(/\r?\n/).length, 1);
  run(root, "world-intelligence/scripts/ingest-events.mjs");
  assert.equal(fs.readFileSync(ledger, "utf8").trim().split(/\r?\n/).length, 1);
  fs.writeFileSync(inbox, JSON.stringify(fixture({ summary: "Updated evidence-backed test summary." })) + "\n");
  run(root, "world-intelligence/scripts/ingest-events.mjs");
  const records = fs.readFileSync(ledger, "utf8").trim().split(/\r?\n/).map(JSON.parse);
  assert.equal(records.length, 2);
  assert.equal(records[0].revision, 1);
  assert.equal(records[1].revision, 2);
  assert.equal(records[1].supersedes_hash, records[0].payload_hash);
});

test("event index resolves Focus Universe tickers and only queues opposing impact candidates", () => {
  const root = makeSandbox();
  const inbox = path.join(root, "world-intelligence/inbox/test.jsonl");
  const positive = fixture();
  const negative = fixture({
    event_id: "test-nvda-capex-counter",
    title: "Independent counter assessment",
    published_at: "2026-12-10T12:00:00Z",
    impact: { direction: "negative", horizon: "quarters", mechanism: "counter-scenario", materiality: 2, confidence: 0.55 },
    evidence: [{ source_id: "test-secondary", url: "https://example.org/counter", source_type: "secondary", retrieved_at: "2026-12-10T12:05:00Z" }]
  });
  fs.writeFileSync(inbox, [positive, negative].map((event) => JSON.stringify(event)).join("\n") + "\n");
  run(root, "world-intelligence/scripts/ingest-events.mjs");
  run(root, "world-intelligence/scripts/build-event-index.mjs");
  const index = JSON.parse(fs.readFileSync(path.join(root, "world-intelligence/state/event-index.json"), "utf8"));
  const queue = JSON.parse(fs.readFileSync(path.join(root, "world-intelligence/state/contradiction-queue.json"), "utf8"));
  assert.equal(index.uniqueEventCount, 2);
  assert.equal(index.entities.NVDA.focusAsset, true);
  assert.equal(queue.candidateCount, 1);
  assert.equal(queue.candidates[0].status, "needs_human_review");
  assert.equal(queue.candidates[0].evidenceRefs.length, 2);
});

test("intelligence packet builder emits all 23 assets and preserves empty-evidence meaning", () => {
  const root = makeSandbox();
  run(root, "world-intelligence/scripts/build-intelligence-packets.mjs");
  const output = JSON.parse(fs.readFileSync(path.join(root, "world-intelligence/state/intelligence-packets.json"), "utf8"));
  assert.equal(output.packets.length, 23);
  assert.equal(output.summary.assetsWithEvents, 0);
  assert.equal(output.policy.emptyPacketMeansNoQualifyingEventInLedgerNotNoRisk, true);
  assert.equal(output.policy.noTradeExecution, true);
});

test("World Brief explicitly reports no material change when the event ledger is empty", () => {
  const root = makeSandbox();
  run(root, "world-intelligence/scripts/build-world-brief.mjs");
  run(root, "world-intelligence/scripts/render-world-brief.mjs");
  const markdown = fs.readFileSync(path.join(root, "world-intelligence/state/briefs/latest.md"), "utf8");
  assert.match(markdown, /Kết luận điều hành/);
  assert.match(markdown, /Tác động tới Focus Universe/);
  assert.match(markdown, /Không có event trong ledger không đồng nghĩa/);
  const output = JSON.parse(fs.readFileSync(path.join(root, "world-intelligence/state/briefs/latest.json"), "utf8"));
  assert.equal(output.status, "no_material_change_detected_from_ingested_events");
  assert.equal(output.daily.items.length, 0);
  assert.equal(output.policy.noQualifyingEventDoesNotMeanNoRisk, true);
  assert.match(output.executiveMessage, /Chưa có bằng chứng mới/);
});
