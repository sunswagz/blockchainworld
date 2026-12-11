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
    "scripts/build-capital-os-consumers.mjs", "config/focus-universe.json"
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
