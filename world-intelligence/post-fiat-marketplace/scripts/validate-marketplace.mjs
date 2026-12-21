import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE = "world-intelligence/post-fiat-marketplace";
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const domains = read(`${BASE}/config/marketplace-domains.json`);
const registry = read(`${BASE}/state/opportunities.json`);
const schema = read(`${BASE}/schemas/asset-opportunity.schema.json`);
const failures = [];
const ids = new Set();
const domainIds = new Set(domains.domains.map((d) => d.id));
const levels = new Set(domains.verificationLevels);
const focus = read("world-intelligence/config/focus-universe.json");
const lockedSymbols = new Set(focus.assets.map((a) => a.symbol));

function fail(message) { failures.push(message); }
function checkOpportunity(o, index) {
  const prefix = `opportunities[${index}]`;
  for (const key of schema.required) {
    if (!(key in o)) fail(`${prefix}: missing ${key}`);
  }
  if (ids.has(o.opportunityId)) fail(`${prefix}: duplicate opportunityId ${o.opportunityId}`);
  ids.add(o.opportunityId);
  if (!domainIds.has(o.domainId)) fail(`${prefix}: unknown domainId ${o.domainId}`);
  if (!levels.has(o.verificationLevel)) fail(`${prefix}: invalid verificationLevel`);
  if (o.humanReviewRequired !== true) fail(`${prefix}: humanReviewRequired must remain true`);
  if (o.executionAllowed !== false || o.portfolioMutationAllowed !== false) fail(`${prefix}: execution and portfolio mutation must remain disabled`);
  if (!o.provenance || !Array.isArray(o.provenance.sourceIds) || !o.provenance.sourceIds.length) fail(`${prefix}: provenance.sourceIds must identify at least one source`);
  if (!Array.isArray(o.evidence) || o.evidence.length === 0) fail(`${prefix}: at least one evidence record is required`);
  if (!Array.isArray(o.risks)) fail(`${prefix}: risks must be an array`);
  for (const symbol of o.relatedFocusAssets ?? []) {
    if (!lockedSymbols.has(symbol)) fail(`${prefix}: relatedFocusAssets contains symbol outside locked universe: ${symbol}`);
  }
  if (o.status === "eligible_for_human_review" && o.verificationLevel !== "eligible_for_human_review") {
    fail(`${prefix}: eligible status requires the highest verification level`);
  }
  if (o.claimType === "tokenized_claim" && (!o.rights?.whatHolderOwns || o.rights.enforceabilityStatus === "unclear")) {
    fail(`${prefix}: tokenized claim lacks a defined, enforceable underlying right`);
  }
}
if (!Array.isArray(domains.domains) || domains.domains.length !== 7) fail("domain taxonomy must contain exactly seven domains");
if (domains.fixedFocusUniverseMutationAllowed !== false) fail("fixed Focus Universe mutation must remain disabled");
if (domains.executionAllowed !== false || domains.portfolioMutationAllowed !== false) fail("execution/portfolio mutation must remain disabled");
if (registry.policy?.executionAllowed !== false || registry.policy?.portfolioMutationAllowed !== false) fail("registry policy must remain read-only");
if (!Array.isArray(registry.opportunities)) fail("registry opportunities must be an array");
else registry.opportunities.forEach(checkOpportunity);
const counts = registry.opportunities.reduce((acc, o) => {
  acc[o.status] = (acc[o.status] ?? 0) + 1;
  return acc;
}, {});
if (registry.summary?.total !== registry.opportunities.length) fail("summary.total does not match opportunities.length");
if (failures.length) {
  console.error("Post-Fiat Marketplace validation failed:");
  for (const f of failures) console.error(`- ${f}`);
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({
    ok: true,
    domainCount: domains.domains.length,
    lockedFocusUniverseCount: lockedSymbols.size,
    opportunityCount: registry.opportunities.length,
    statusCounts: counts,
    executionAllowed: false,
    portfolioMutationAllowed: false
  }, null, 2));
}
