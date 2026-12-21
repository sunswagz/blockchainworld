import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const BASE = "world-intelligence/post-fiat-marketplace";
const read = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));
const domains = read(`${BASE}/config/marketplace-domains.json`);
const registry = read(`${BASE}/state/opportunities.json`);
const schema = read(`${BASE}/schemas/asset-opportunity.schema.json`);
const sourceRegistry = read(`${BASE}/config/source-registry.json`);
const rwa = read(`${BASE}/state/rwa-review-queue.json`);
const crypto = read(`${BASE}/state/crypto-intelligence.json`);
const discovery = read(`${BASE}/state/global-discovery.json`);
const agent = read(`${BASE}/state/ai-capital-agent.json`);
const allocator = read(`${BASE}/state/capital-allocation-research.json`);
const failures = [];
const ids = new Set();
const domainIds = new Set(domains.domains.map((d) => d.id));
const levels = new Set(domains.verificationLevels);
const focus = read("world-intelligence/config/focus-universe.json");
const lockedSymbols = new Set(focus.assets.map((a) => a.symbol));
function fail(message) { failures.push(message); }

function checkOpportunity(o, index) {
  const prefix = `opportunities[${index}]`;
  for (const key of schema.required) if (!(key in o)) fail(`${prefix}: missing ${key}`);
  if (ids.has(o.opportunityId)) fail(`${prefix}: duplicate opportunityId ${o.opportunityId}`);
  ids.add(o.opportunityId);
  if (!domainIds.has(o.domainId)) fail(`${prefix}: unknown domainId ${o.domainId}`);
  if (!levels.has(o.verificationLevel)) fail(`${prefix}: invalid verificationLevel`);
  if (o.humanReviewRequired !== true) fail(`${prefix}: humanReviewRequired must remain true`);
  if (o.executionAllowed !== false || o.portfolioMutationAllowed !== false) fail(`${prefix}: execution and portfolio mutation must remain disabled`);
  if (!o.provenance || !Array.isArray(o.provenance.sourceIds) || !o.provenance.sourceIds.length) fail(`${prefix}: provenance.sourceIds must identify at least one source`);
  if (!Array.isArray(o.evidence) || o.evidence.length === 0) fail(`${prefix}: at least one evidence record is required`);
  if (!Array.isArray(o.risks)) fail(`${prefix}: risks must be an array`);
  for (const symbol of o.relatedFocusAssets ?? []) if (!lockedSymbols.has(symbol)) fail(`${prefix}: relatedFocusAssets contains symbol outside locked universe: ${symbol}`);
  if (o.status === "eligible_for_human_review" && o.verificationLevel !== "eligible_for_human_review") fail(`${prefix}: eligible status requires the highest verification level`);
  if (o.claimType === "tokenized_claim" && (!o.rights?.whatHolderOwns || o.rights.enforceabilityStatus === "unclear")) fail(`${prefix}: tokenized claim lacks a defined, enforceable underlying right`);
}
if (!Array.isArray(domains.domains) || domains.domains.length !== 7) fail("domain taxonomy must contain exactly seven domains");
if (domains.fixedFocusUniverseMutationAllowed !== false) fail("fixed Focus Universe mutation must remain disabled");
if (domains.executionAllowed !== false || domains.portfolioMutationAllowed !== false) fail("execution/portfolio mutation must remain disabled");
if (registry.policy?.executionAllowed !== false || registry.policy?.portfolioMutationAllowed !== false) fail("registry policy must remain read-only");
if (!Array.isArray(registry.opportunities)) fail("registry opportunities must be an array");
else registry.opportunities.forEach(checkOpportunity);
if (registry.summary?.total !== registry.opportunities.length) fail("summary.total does not match opportunities.length");
if (!sourceRegistry.policy?.publicReadOnly || sourceRegistry.policy.executionAllowed !== false) fail("source registry must remain public/read-only");
if (!Array.isArray(sourceRegistry.sources) || sourceRegistry.sources.some((s) => !s.limitations?.length)) fail("every source must declare limitations");
if (rwa.policy?.executionAllowed !== false || rwa.policy?.tokenDoesNotEqualTitle !== true) fail("RWA queue must preserve title/rights and execution safeguards");
if (!Array.isArray(rwa.reviews)) fail("RWA reviews must be an array");
for (const review of rwa.reviews) if (review.humanReviewRequired !== true || review.executionAllowed !== false) fail(`RWA review ${review.reviewId} violates review/execution policy`);
if (crypto.interpretation?.netCapitalFlow !== "not_inferred" || crypto.interpretation?.tvlIsNotNetInflow !== true) fail("crypto intelligence must not infer net flows from supply/TVL");
if (discovery.policy?.unverifiedLeadsAreNotOpportunities !== true) fail("global discovery must separate leads from opportunities");
if (agent.modelApiCalled !== false || agent.policy?.executionAllowed !== false || agent.policy?.portfolioMutationAllowed !== false) fail("AI Capital Agent must remain read-only and no-cost in deterministic mode");
if (allocator.status !== "not_authorized" || allocator.availableCapital !== null || allocator.policy?.executionAllowed !== false || allocator.policy?.portfolioMutationAllowed !== false) fail("Capital Allocator must remain disabled until capital and risk limits are configured");
if (failures.length) {
  console.error("Post-Fiat Marketplace validation failed:");
  for (const f of failures) console.error(`- ${f}`);
  process.exitCode = 1;
} else {
  console.log(JSON.stringify({
    ok: true, domainCount: domains.domains.length, lockedFocusUniverseCount: lockedSymbols.size,
    opportunityCount: registry.opportunities.length, sourceCount: sourceRegistry.sources.length,
    rwaReviewCount: rwa.reviews.length, executionAllowed: false, portfolioMutationAllowed: false
  }, null, 2));
}
