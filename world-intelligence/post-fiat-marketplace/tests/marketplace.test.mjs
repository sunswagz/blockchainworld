import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const base = "world-intelligence/post-fiat-marketplace";
const json = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));

test("marketplace taxonomy defines seven distinct world-asset domains", () => {
  const cfg = json(`${base}/config/marketplace-domains.json`);
  assert.equal(cfg.domains.length, 7);
  assert.equal(new Set(cfg.domains.map((d) => d.id)).size, 7);
  assert.equal(cfg.fixedFocusUniverseMutationAllowed, false);
});

test("asset opportunity schema requires rights, evidence, provenance and human review", () => {
  const schema = json(`${base}/schemas/asset-opportunity.schema.json`);
  for (const key of ["rights", "evidence", "risks", "provenance", "humanReviewRequired", "executionAllowed", "portfolioMutationAllowed"]) {
    assert.ok(schema.required.includes(key), `missing required schema key: ${key}`);
  }
  assert.equal(schema.properties.executionAllowed.const, false);
  assert.equal(schema.properties.portfolioMutationAllowed.const, false);
  assert.equal(schema.properties.humanReviewRequired.const, true);
});

test("settlement rail cannot authorize execution", () => {
  const schema = json(`${base}/schemas/settlement-rail.schema.json`);
  assert.ok(schema.required.includes("custodyModel"));
  assert.ok(schema.required.includes("finalityModel"));
  assert.ok(schema.required.includes("redemptionModel"));
  assert.equal(schema.properties.executionAllowed.const, false);
});

test("empty initial registry is explicit and does not fabricate listings", () => {
  const state = json(`${base}/state/opportunities.json`);
  assert.equal(state.status, "awaiting_verified_sources");
  assert.deepEqual(state.opportunities, []);
  assert.equal(state.summary.total, 0);
  assert.equal(state.policy.executionAllowed, false);
  assert.equal(state.policy.portfolioMutationAllowed, false);
});

test("validator passes against empty evidence-gated registry", () => {
  const run = spawnSync(process.execPath, [`${base}/scripts/validate-marketplace.mjs`], { cwd: root, encoding: "utf8" });
  assert.equal(run.status, 0, run.stderr || run.stdout);
  assert.match(run.stdout, /"ok": true/);
  assert.match(run.stdout, /"domainCount": 7/);
});

test("related focus assets can only reference the existing locked universe", () => {
  const focus = json("world-intelligence/config/focus-universe.json");
  const symbols = new Set(focus.assets.map((a) => a.symbol));
  assert.equal(symbols.size, 23);
  const schema = json(`${base}/schemas/asset-opportunity.schema.json`);
  assert.match(schema.properties.relatedFocusAssets.description, /locked Focus Universe/);
});


test("World Intelligence dashboard inline JavaScript parses and has Marketplace render targets", () => {
  const html = fs.readFileSync(path.join(root, "world-intelligence/site/index.html"), "utf8");
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1, "dashboard must contain one inline application script");
  assert.doesNotThrow(() => new vm.Script(scripts[0]), "dashboard inline JavaScript must parse");
  for (const id of ["pmStable", "pmTvl", "pmCrypto", "pmDiscovery", "pmRwaList", "pmAgent", "pmAllocator", "assets", "sources", "daily"]) {
    assert.match(html, new RegExp('id="' + id + '"'), "missing dashboard target: " + id);
  }
});
