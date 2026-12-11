import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const readJson = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));

test("Focus Universe is fixed at 23 assets with 20 equities and 3 observation-only crypto assets", () => {
  const focus = readJson("world-intelligence/config/focus-universe.json");
  const symbols = focus.assets.map((item) => item.symbol);
  assert.equal(focus.assets.length, 23);
  assert.equal(new Set(symbols).size, 23);
  assert.equal(focus.validation.expected_asset_count, 23);
  assert.equal(focus.validation.expected_stock_count, 20);
  assert.equal(focus.validation.expected_crypto_count, 3);
  assert.equal(focus.assets.filter((item) => item.category === "crypto" && item.priority === "observation_only").length, 3);
  assert.equal(focus.reference_indicators.length, 3);
  assert.equal(focus.policy.fixed_universe, true);
  assert.equal(focus.policy.allow_automatic_additions, false);
  assert.equal(focus.policy.allow_automatic_removals, false);
});

test("WIL Focus Universe exactly matches the existing GCI investment and reference universe", () => {
  const focus = readJson("world-intelligence/config/focus-universe.json");
  const gci = readJson("global-capital-intelligence/assets/data/focus-universe.json");
  const normalize = (symbol) => symbol.split(":").at(-1).replace(/USDT$/, "");
  const sort = (items) => items.sort();
  const wilAssets = sort(focus.assets.map((item) => item.symbol));
  const gciAssets = sort(gci.items.filter((item) => item.kind === "investment").map((item) => normalize(item.symbol)));
  const wilRefs = sort(focus.reference_indicators.map((item) => item.symbol));
  const gciRefs = sort(gci.items.filter((item) => item.kind === "reference").map((item) => normalize(item.symbol)));
  assert.deepEqual(wilAssets, gciAssets);
  assert.deepEqual(wilRefs, gciRefs);
});

test("Source Registry covers the six intelligence domains and keeps source IDs unique", () => {
  const registry = readJson("world-intelligence/config/source-registry.json");
  const requiredDomains = ["macro", "technology", "energy", "semiconductor", "financial", "crypto"];
  const domainIds = registry.domains.map((domain) => domain.id);
  for (const id of requiredDomains) assert.ok(domainIds.includes(id), `Missing domain: ${id}`);
  assert.equal(new Set(domainIds).size, domainIds.length);
  const sourceIds = registry.domains.flatMap((domain) => domain.existing_sources.map((source) => source.id));
  assert.equal(new Set(sourceIds).size, sourceIds.length);
  for (const domain of registry.domains) {
    assert.ok(Array.isArray(domain.gaps), `Domain ${domain.id} must disclose its gaps`);
    assert.ok(domain.coverage, `Domain ${domain.id} must declare coverage`);
  }
});

test("Current input snapshots have valid shapes and macro series are complete in the stored snapshot", () => {
  const credit = readJson("global-capital-intelligence/credit-cycle/data/latest.json");
  const capitalFlow = readJson("global-capital-intelligence/assets/data/capital-flow.json");
  const etf = readJson("global-capital-intelligence/assets/data/etf-flows.json");
  const alerts = readJson("global-capital-intelligence/assets/data/capital-alerts.json");
  const profiles = readJson("global-capital-intelligence/assets/data/asset-profiles.json");
  assert.equal(credit.successfulSeries, credit.totalSeries);
  assert.equal(typeof credit.series, "object");
  assert.equal(Object.keys(credit.series).length, credit.totalSeries);
  assert.ok(Object.values(credit.series).every((item) => Array.isArray(item.observations)));
  assert.ok(Array.isArray(capitalFlow.lanes));
  assert.ok(capitalFlow.lanes.some((lane) => lane.id === "company-filings"));
  assert.ok(Array.isArray(etf.funds));
  assert.ok(etf.asOf);
  assert.ok(Array.isArray(alerts.signals));
  assert.ok(Array.isArray(alerts.watchItems));
  assert.ok(Array.isArray(profiles.profiles) || Number.isInteger(profiles.profileCount));
});

test("Event schema requires provenance, stance, evidence and explicit data quality", () => {
  const schema = readJson("world-intelligence/schemas/event.schema.json");
  const required = new Set(schema.required);
  for (const field of ["event_id", "published_at", "observed_at", "domain", "stance", "entities", "evidence", "quality"]) {
    assert.ok(required.has(field), `Event schema must require ${field}`);
  }
  assert.equal(schema.additionalProperties, false);
  assert.ok(schema.properties.evidence.minItems >= 1);
  assert.ok(schema.properties.quality.required.includes("freshness"));
});

test("Capital OS bridge contract is research-only and forbids execution or portfolio mutation", () => {
  const bridge = readJson("world-intelligence/schemas/capital-os-bridge.schema.json");
  const policy = bridge.properties.policy.properties;
  assert.equal(policy.researchOnly.const, true);
  assert.equal(policy.executionAllowed.const, false);
  assert.equal(policy.portfolioMutationAllowed.const, false);
  assert.equal(policy.fixedUniverseAssetCount.const, 23);
  assert.ok(bridge.required.includes("researchCandidates"));
  assert.ok(bridge.required.includes("riskContext"));
  assert.ok(bridge.required.includes("dataHealth"));
});

test("Intelligence Brain schema locks fixed universe and research-only safety", () => {
  const schema = readJson("world-intelligence/schemas/intelligence-brain.schema.json");
  assert.equal(schema.properties.assetAssessments.minItems, 23);
  assert.equal(schema.properties.assetAssessments.maxItems, 23);
  assert.equal(schema.properties.policy.properties.executionAllowed.const, false);
  assert.equal(schema.properties.policy.properties.portfolioMutationAllowed.const, false);
});
test("Workflow builds World State and Source Health before Intelligence Brain and brief", () => {
  const workflow = fs.readFileSync(path.join(ROOT, ".github/workflows/world-intelligence-state.yml"), "utf8");
  assert.ok(workflow.indexOf("build-world-state.mjs") < workflow.indexOf("build-intelligence-brain.mjs"));
  assert.ok(workflow.indexOf("build-source-health.mjs") < workflow.indexOf("build-intelligence-brain.mjs"));
  assert.ok(workflow.indexOf("build-intelligence-brain.mjs") < workflow.indexOf("build-world-brief.mjs"));
});
