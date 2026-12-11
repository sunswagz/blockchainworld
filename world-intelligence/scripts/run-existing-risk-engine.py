#!/usr/bin/env python3
"""Fail-closed adapter to the existing Thị Bạc Ty RiskEngine.

This adapter only evaluates explicit trade proposals supplied with real market,
account, ATR and risk-config context. It never creates proposals, reads secrets,
calls a broker, or executes an order.
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
STATE = ROOT / "world-intelligence" / "state"
COMPAT = json.loads((ROOT / "world-intelligence" / "config" / "risk-engine-compatibility.json").read_text(encoding="utf-8"))
BRIDGE_PATH = STATE / "capital-os-bridge.json"
INPUT_PATH = STATE / "capital-os-risk-input.json"
OUTPUT_PATH = STATE / "capital-os-risk-decisions.json"


def write(payload: dict) -> None:
    STATE.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def main() -> int:
    now = datetime.now(timezone.utc).isoformat()
    bridge = json.loads(BRIDGE_PATH.read_text(encoding="utf-8")) if BRIDGE_PATH.exists() else None
    if not bridge or bridge.get("policy", {}).get("fixedUniverseAssetCount") != 23:
        raise SystemExit("Capital OS bridge missing or Focus Universe is not exactly 23 assets.")
    candidates = {row["candidateId"]: row for row in bridge.get("researchCandidates", [])}
    if not INPUT_PATH.exists():
        write({
            "schemaVersion": 1, "generatedAt": now, "status": "awaiting_explicit_risk_inputs",
            "decisions": [], "blocked": [],
            "note": "No live trade proposal/account context supplied. No RiskEngine call was made."
        })
        print("Risk adapter: no explicit trade inputs; fail-closed.")
        return 0

    payload = json.loads(INPUT_PATH.read_text(encoding="utf-8"))
    if not isinstance(payload.get("items"), list):
        raise SystemExit("capital-os-risk-input.json must contain an items array.")
    supported = set(COMPAT.get("supportedAssets", []))
    observation_only = set(COMPAT.get("observationOnlyAssets", []))
    decisions, blocked = [], []
    sys.path.insert(0, str(ROOT / "tu-cam-thanh-runtime"))
    from trader.risk import RiskEngine  # import the existing engine without modifying it

    for item in payload["items"]:
        candidate_id = item.get("candidateId")
        candidate = candidates.get(candidate_id)
        if not candidate:
            blocked.append({"candidateId": candidate_id, "reason": "candidate_not_in_current_wil_bridge"})
            continue
        asset = candidate.get("asset")
        if asset in observation_only:
            blocked.append({"candidateId": candidate_id, "asset": asset, "reason": "observation_only_asset_cannot_become_tradeable"})
            continue
        if asset not in supported:
            blocked.append({"candidateId": candidate_id, "asset": asset, "reason": "asset_not_enabled_for_existing_risk_engine"})
            continue
        required = ("thesis", "state", "account", "cfg")
        missing = [key for key in required if not isinstance(item.get(key), dict)]
        if missing or "atr" not in item:
            blocked.append({"candidateId": candidate_id, "asset": asset, "reason": "missing_explicit_trade_or_account_context", "missing": missing + (["atr"] if "atr" not in item else [])})
            continue
        if item["state"].get("symbol") is None or item["state"].get("price") is None or item["state"].get("source", {}).get("live") is not True:
            blocked.append({"candidateId": candidate_id, "asset": asset, "reason": "live_market_state_required"})
            continue
        engine = RiskEngine(item["cfg"], spot_only=bool(item.get("spotOnly", False)))
        result = engine.evaluate(item["thesis"], item["state"], item["account"], item["atr"])
        digest = hashlib.sha256(json.dumps(item, sort_keys=True, separators=(",", ":")).encode()).hexdigest()[:20]
        decisions.append({
            "candidateId": candidate_id, "asset": asset,
            "approved": result.get("approved") is True,
            "action": result.get("action"), "rejections": result.get("rejections", []),
            "rr": result.get("rr"), "note": result.get("note"),
            "decisionId": "RISK-" + digest, "reviewedAt": now,
            "riskEngineVersion": "tu-cam-thanh-runtime/trader/risk.py@" + os.environ.get("GITHUB_SHA", "working-tree"),
            "position": result.get("position"),
            "executionAllowed": False
        })
    write({
        "schemaVersion": 1, "generatedAt": now, "status": "evaluated" if decisions else "no_compatible_trade_inputs",
        "engine": COMPAT["engine"], "decisions": decisions, "blocked": blocked,
        "policy": {"executionAllowed": False, "portfolioMutationAllowed": False, "noBrokerCalls": True}
    })
    print(f"Risk adapter: {len(decisions)} evaluated, {len(blocked)} blocked; no orders executed.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
