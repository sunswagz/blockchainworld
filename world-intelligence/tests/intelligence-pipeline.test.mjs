import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const SOURCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const makeSandbox = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "wil-review-"));
  for (const relative of [
    "scripts/run-llm-review.mjs", "scripts/build-thesis-registry.mjs",
    "scripts/build-capital-os-consumers.mjs", "scripts/run-existing-risk-engine.py", "config/focus-universe.json", "config/risk-engine-compatibility.json"
  ]) {
    const from = path.join(SOURCE, relative);
    const to = path.join(root, "world-intelligence", relative);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
  fs.mkdirSync(path.join(root, "world-intelligence/state"), { recursive: true });
  return root;
};
const run = (root, script, env = {}) => execFileSync(process.execPath, [
  path.join(root, "world-intelligence/scripts", script)
], { cwd: root, encoding: "utf8", env: { ...process.env, OPENAI_API_KEY: "", ...env } });

test("LLM reviewer fails closed and records that no model review ran without API credentials", () => {
  const root = makeSandbox();
  run(root, "run-llm-review.mjs");
  const out = JSON.parse(fs.readFileSync(path.join(root, "world-intelligence/state/llm-review.json"), "utf8"));
  assert.equal(out.status, "skipped_no_verified_events");
  assert.equal(out.reviews.length, 0);
});

test("Thesis Registry remains empty when no genuine LLM review exists", () => {
  const root = makeSandbox();
  run(root, "build-thesis-registry.mjs");
  const out = JSON.parse(fs.readFileSync(path.join(root, "world-intelligence/state/thesis-registry.json"), "utf8"));
  assert.equal(out.status, "awaiting_llm_review");
  assert.equal(out.counts.total, 0);
  assert.equal(fs.existsSync(path.join(root, "world-intelligence/state/theses.jsonl")), false);
});

test("Capital OS consumer blocks candidates until a provenance-complete Risk Engine decision exists", () => {
  const root = makeSandbox();
  const state = path.join(root, "world-intelligence/state");
  fs.writeFileSync(path.join(state, "capital-os-bridge.json"), JSON.stringify({
    policy: { fixedUniverseAssetCount: 23 },
    researchCandidates: [{ candidateId: "WIL:NVDA:e1", asset: "NVDA", eventId: "e1" }]
  }));
  fs.writeFileSync(path.join(state, "thesis-registry.json"), JSON.stringify({ theses: [{
    thesisId: "TH-1", asset: "NVDA", status: "strengthening",
    supportingEvidence: [{ eventId: "e1" }], counterEvidence: []
  }] }));
  run(root, "build-capital-os-consumers.mjs");
  let out = JSON.parse(fs.readFileSync(path.join(state, "capital-os-consumers.json"), "utf8"));
  assert.equal(out.counts.blocked, 1);
  assert.equal(out.riskIntake[0].status, "blocked_pending_risk_review");
  assert.equal(out.riskIntake[0].allocatorEligible, false);
  fs.writeFileSync(path.join(state, "capital-os-risk-decisions.json"), JSON.stringify({ decisions: [{
    candidateId: "WIL:NVDA:e1", approved: true, decisionId: "RISK-1",
    reviewedAt: "2026-12-11T00:00:00Z", riskEngineVersion: "test"
  }] }));
  run(root, "build-capital-os-consumers.mjs");
  out = JSON.parse(fs.readFileSync(path.join(state, "capital-os-consumers.json"), "utf8"));
  assert.equal(out.counts.passedRiskReview, 1);
  assert.equal(out.riskIntake[0].allocatorEligible, false);
});


test("Thesis Registry appends evidence-backed revisions without rewriting history", () => {
  const root = makeSandbox();
  const state = path.join(root, "world-intelligence/state");
  const event = (id, revision = 1) => ({
    event_id: id, revision, payload_hash: id + "-hash",
    event: { evidence: [{ source_id: "sec", url: "https://example.com/" + id }] }
  });
  fs.writeFileSync(path.join(state, "events.jsonl"), [event("e1"), event("e2")].map(JSON.stringify).join("\n") + "\n");
  const reviewPath = path.join(state, "llm-review.json");
  const review = {
    status: "completed", generatedAt: "2026-12-11T00:00:00Z", model: "test",
    reviews: [{ asset: "NVDA", claim: "Demand is strengthening", mechanism: "Capacity utilization",
      verdict: "strengthening", supportEventIds: ["e1"], counterEventIds: [],
      assumptions: ["assumption"], invalidationConditions: ["condition"],
      confidence: 0.7, confidenceRationale: "source backed", unresolvedQuestions: [] }]
  };
  fs.writeFileSync(reviewPath, JSON.stringify(review));
  run(root, "build-thesis-registry.mjs");
  let out = JSON.parse(fs.readFileSync(path.join(state, "thesis-registry.json"), "utf8"));
  assert.equal(out.counts.total, 1);
  assert.equal(out.theses[0].revision, 1);
  assert.equal(fs.readFileSync(path.join(state, "theses.jsonl"), "utf8").trim().split(/\r?\n/).length, 1);
  run(root, "build-thesis-registry.mjs");
  assert.equal(fs.readFileSync(path.join(state, "theses.jsonl"), "utf8").trim().split(/\r?\n/).length, 1);
  review.generatedAt = "2026-12-12T00:00:00Z";
  review.reviews[0].verdict = "weakening";
  review.reviews[0].supportEventIds = [];
  review.reviews[0].counterEventIds = ["e2"];
  fs.writeFileSync(reviewPath, JSON.stringify(review));
  run(root, "build-thesis-registry.mjs");
  out = JSON.parse(fs.readFileSync(path.join(state, "thesis-registry.json"), "utf8"));
  assert.equal(out.theses[0].revision, 2);
  assert.equal(out.theses[0].status, "weakening");
  assert.equal(fs.readFileSync(path.join(state, "theses.jsonl"), "utf8").trim().split(/\r?\n/).length, 2);
});

test("Existing RiskEngine adapter does not call trade engine without explicit proposal context", () => {
  const root = makeSandbox();
  const state = path.join(root, "world-intelligence/state");
  const compat = path.join(root, "world-intelligence/config/risk-engine-compatibility.json");
  fs.mkdirSync(path.dirname(compat), { recursive: true });
  fs.writeFileSync(compat, JSON.stringify({ supportedAssets: [], observationOnlyAssets: ["BTC", "ETH", "OKB"] }));
  fs.writeFileSync(path.join(state, "capital-os-bridge.json"), JSON.stringify({
    policy: { fixedUniverseAssetCount: 23 }, researchCandidates: []
  }));
  const script = path.join(root, "world-intelligence/scripts/run-existing-risk-engine.py");
  execFileSync("python", [script], { cwd: root, encoding: "utf8" });
  const out = JSON.parse(fs.readFileSync(path.join(state, "capital-os-risk-decisions.json"), "utf8"));
  assert.equal(out.status, "awaiting_explicit_risk_inputs");
  assert.equal(out.decisions.length, 0);
});
