import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const STATE = path.join(ROOT, "world-intelligence/state");
const read = (name, fallback = null) => {
  const file = path.join(STATE, name);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
};
const bridge = read("capital-os-bridge.json");
const registry = read("thesis-registry.json", { theses: [] });
const decisions = read("capital-os-risk-decisions.json", { decisions: [] });
if (!bridge || bridge.policy?.fixedUniverseAssetCount !== 23) throw new Error("Consumer adapter requires a valid 23-asset Capital OS bridge.");
const byEvent = new Map();
for (const thesis of registry.theses ?? []) for (const evidence of [...thesis.supportingEvidence, ...thesis.counterEvidence]) {
  if (!byEvent.has(evidence.eventId)) byEvent.set(evidence.eventId, []);
  byEvent.get(evidence.eventId).push(thesis);
}
const decisionByCandidate = new Map((decisions.decisions ?? []).map(row => [row.candidateId, row]));
const riskIntake = (bridge.researchCandidates ?? []).map(candidate => {
  const relatedTheses = byEvent.get(candidate.eventId) ?? [];
  const decision = decisionByCandidate.get(candidate.candidateId);
  const reasons = [];
  if (!relatedTheses.length) reasons.push("no_versioned_thesis_link");
  if (!relatedTheses.some(thesis => thesis.status === "strengthening")) reasons.push("no_strengthening_thesis");
  if (!decision) reasons.push("risk_engine_decision_missing");
  else {
    if (decision.approved !== true) reasons.push(...(decision.rejections?.length ? decision.rejections : ["risk_engine_did_not_approve"]));
    if (!decision.decisionId || !decision.reviewedAt || !decision.riskEngineVersion) reasons.push("risk_decision_provenance_incomplete");
  }
  return {
    candidateId: candidate.candidateId, asset: candidate.asset, eventId: candidate.eventId,
    thesisIds: [...new Set(relatedTheses.map(x => x.thesisId))],
    status: reasons.length ? "blocked_pending_risk_review" : "risk_review_passed_research_only",
    reasons, riskDecision: decision ?? null,
    allocatorEligible: false
  };
});
const output = {
  schemaVersion: 1, generatedAt: new Date().toISOString(),
  status: riskIntake.length ? "risk_intake_built" : "no_research_candidates",
  riskEngine: {
    implementationReference: "tu-cam-thanh-runtime/trader/risk.py",
    integrationMode: "existing_python_engine_fail_closed_adapter",
    implementation: "world-intelligence/scripts/run-existing-risk-engine.py",
    inputArtifact: "world-intelligence/state/capital-os-risk-input.json",
    decisionArtifact: "world-intelligence/state/capital-os-risk-decisions.json",
    compatibilityConfig: "world-intelligence/config/risk-engine-compatibility.json",
    note: "Existing Python RiskEngine is a trade-proposal gate (action/price/SL/TP/ATR/account context), not a portfolio-level evaluator. Only explicitly supplied live proposals with real account context are evaluated; stocks and observation-only crypto are blocked unless the compatibility policy explicitly permits them."
  },
  counts: {
    candidates: riskIntake.length,
    passedRiskReview: riskIntake.filter(x => x.status === "risk_review_passed_research_only").length,
    blocked: riskIntake.filter(x => x.status === "blocked_pending_risk_review").length,
    allocatorEligible: 0
  },
  riskIntake,
  policy: {
    researchOnly: true, fixedUniverseAssetCount: 23,
    riskDecisionRequiredBeforeAllocator: true,
    executionAllowed: false, portfolioMutationAllowed: false,
    allocatorEligibleOnlyAfterSeparateHumanCapitalApproval: true
  }
};
fs.writeFileSync(path.join(STATE, "capital-os-consumers.json"), JSON.stringify(output, null, 2) + "\n");
console.log(\`Capital OS consumer adapter: \${riskIntake.length} candidates; \${output.counts.blocked} blocked; allocator remains disabled.\`);
