import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const BASE = path.join(ROOT, "world-intelligence/post-fiat-marketplace");
const read = (p, fallback = null) => {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); }
  catch (error) { if (error.code === "ENOENT" && fallback !== null) return fallback; throw error; }
};
const write = (p, value) => {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(value, null, 2) + "\n");
};
const now = new Date().toISOString();
const live = read(path.join(ROOT, "world-intelligence/state/live-observations.json"), { generatedAt: null, sources: [] });
const eventsPath = path.join(ROOT, "world-intelligence/state/events.jsonl");
const source = (id) => live.sources.find((s) => s.sourceId === id) ?? { sourceId: id, status: "unavailable", error: "Source observation not present" };
const stable = source("defillama-stablecoins");
const chains = source("defillama-chain-tvl");
const focus = source("coingecko-focus-crypto");
const news = source("gdelt-news-leads");

const crypto = {
  schemaVersion: "1.0.0",
  generatedAt: now,
  status: [stable, chains, focus].some((s) => s.status === "available") ? "partial_or_available" : "sources_unavailable",
  sourceSnapshotAt: live.generatedAt,
  stablecoins: stable.status === "available" ? {
    status: "available", provider: stable.provider, retrievedAt: stable.retrievedAt,
    aggregateCirculatingUsd: stable.aggregateCirculatingUsd ?? null,
    assetCount: stable.assetCount ?? 0, assets: stable.topAssets ?? [],
    interpretation: "Reported circulating supply is not net capital inflow and does not prove redemption capacity."
  } : { status: "unavailable", error: stable.error ?? null, assets: [] },
  chains: chains.status === "available" ? {
    status: "available", provider: chains.provider, retrievedAt: chains.retrievedAt,
    chainCount: chains.chainCount ?? 0, totalReportedTvlUsd: chains.totalReportedTvlUsd ?? null,
    chains: chains.topChains ?? [],
    interpretation: "TVL is a gross reported protocol metric, not net inflow; beware price effects, recursive deposits and double counting."
  } : { status: "unavailable", error: chains.error ?? null, chains: [] },
  focusAssets: focus.status === "available" ? {
    status: "available", provider: focus.provider, retrievedAt: focus.retrievedAt,
    assets: focus.assets ?? []
  } : { status: "unavailable", error: focus.error ?? null, assets: [] },
  interpretation: {
    netCapitalFlow: "not_inferred",
    stablecoinSupplyIsNotReservesProof: true,
    tvlIsNotNetInflow: true,
    spotReferenceIsNotExecutableQuote: true,
    executionAllowed: false
  }
};
write(path.join(BASE, "state/crypto-intelligence.json"), crypto);

const categoryMap = {
  macro: "monetary_reserves",
  technology: "ai_computing",
  energy: "energy_commodities",
  semiconductor: "industrial_ownership",
  financial: "financial_markets",
  crypto: "monetary_reserves"
};
const leads = (news.articles ?? []).map((item, index) => ({
  leadId: "gdelt-" + Buffer.from(item.url).toString("base64url").slice(0, 20),
  domain: item.domain ?? "global",
  marketplaceDomain: categoryMap[item.domain] ?? "future_economy",
  title: item.title,
  url: item.url,
  publisherDomain: item.sourceDomain ?? null,
  sourceSeenAt: item.seenAt ?? null,
  retrievedAt: news.retrievedAt ?? now,
  verification: "unverified_news_lead",
  opportunityCreated: false,
  nextRequiredAction: "Confirm the claim with issuer, regulator, exchange, audited report or another primary source."
}));
write(path.join(BASE, "state/global-discovery.json"), {
  schemaVersion: "1.0.0", generatedAt: now,
  status: news.status === "available" ? "leads_available_unverified" : "source_unavailable",
  sourceSnapshotAt: live.generatedAt,
  summary: { newsLeads: leads.length, primaryVerifiedLeads: 0 },
  leads,
  policy: { unverifiedLeadsAreNotOpportunities: true, executionAllowed: false }
});

const eventLines = fs.existsSync(eventsPath)
  ? fs.readFileSync(eventsPath, "utf8").split(/\r?\n/).filter(Boolean) : [];
const rwaQueue = read(path.join(BASE, "state/rwa-review-queue.json"));
const agent = {
  schemaVersion: "1.0.0", generatedAt: now,
  status: leads.length || eventLines.length ? "research_queue_built" : "awaiting_evidence",
  mode: "deterministic_research_packet",
  modelApiCalled: false,
  sourceSnapshotAt: live.generatedAt,
  summary: "Research queue only. News leads and event records are not verified assets, offers or investment recommendations.",
  inputCounts: { unverifiedNewsLeads: leads.length, ingestedEventRecords: eventLines.length, rwaReviews: rwaQueue.reviews.length },
  reviewQueue: [
    ...leads.slice(0, 30).map((x) => ({
      itemId: x.leadId, type: "unverified_discovery_lead", domain: x.marketplaceDomain,
      title: x.title, sourceUrl: x.url, status: "needs_primary_source_verification",
      requiredEvidence: ["issuer_or_operator_identity", "primary_document", "claim_and_rights_definition", "jurisdiction", "counter_evidence"]
    })),
    ...rwaQueue.reviews.map((x) => ({ itemId: x.reviewId, type: "rwa_review", title: x.assetName, status: x.reviewStatus }))
  ],
  policy: { humanApprovalRequired: true, executionAllowed: false, portfolioMutationAllowed: false }
};
write(path.join(BASE, "state/ai-capital-agent.json"), agent);

const allocation = {
  schemaVersion: "1.0.0", generatedAt: now,
  status: "not_authorized",
  baseCurrency: "USD", availableCapital: null,
  researchInputs: {
    verifiedAssetOpportunities: 0,
    unverifiedLeads: leads.length,
    rwaReviews: rwaQueue.reviews.length,
    riskBudgetConfigured: false
  },
  proposals: [],
  policy: {
    allocationRecommendationsEnabled: false,
    executionAllowed: false,
    portfolioMutationAllowed: false,
    requiresUserDefinedCapitalAndRiskLimits: true,
    noAllocationFromUnverifiedLeads: true
  }
};
write(path.join(BASE, "state/capital-allocation-research.json"), allocation);

console.log(JSON.stringify({
  ok: true, generatedAt: now,
  cryptoSourcesAvailable: [stable, chains, focus].filter((s) => s.status === "available").length,
  discoveryLeads: leads.length,
  verifiedRwaReviews: rwaQueue.reviews.length,
  aiMode: agent.mode,
  modelApiCalled: false,
  executionAllowed: false,
  portfolioMutationAllowed: false
}, null, 2));
