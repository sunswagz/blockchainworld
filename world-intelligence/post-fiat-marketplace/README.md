# Post-Fiat Global Asset Marketplace — Foundation

**Purpose:** extend World Intelligence from observing markets to discovering, qualifying and comparing access to assets and economic rights worldwide. This is a research and verification layer, not an exchange, custodian, broker or execution system.

## Design premise

The primary design scenario is a world in which confidence in fiat currencies is materially impaired and capital seeks portable, verifiable access to scarce resources and productive capacity. This is a scenario for resilience testing, not a prediction that fiat collapse is inevitable.

**"The world is the market."** Crypto rails are treated as potential discovery, coordination, transfer and settlement infrastructure. They are not assumed to create legal ownership or guarantee delivery of off-chain assets.

## Seven marketplace domains

1. Monetary reserves — precious metals and scarce digital assets.
2. Energy and commodities — electricity, fuels, metals and industrial inputs.
3. Industrial ownership — factories, equipment, production capacity and contractual economic rights.
4. Land and natural resources — agricultural land, water, forestry and mineral rights.
5. AI and computing — compute capacity, data centres, chips, networking and robotics.
6. Financial markets — credit, funds, tokenized securities, lending and derivatives.
7. Future economy — emerging productive systems and assets not yet represented in today's universe.

These domains are a discovery taxonomy. They do **not** change Capital OS's locked 23-asset Focus Universe or add assets to the investment portfolio.

## Core records

- `asset-opportunity.schema.json`: one candidate asset, service, capacity right or economic claim.
- `settlement-rail.schema.json`: one market/rail through which an eligible claim may be discovered or transferred.
- `config/marketplace-domains.json`: the seven-domain taxonomy and mandatory verification gates.
- `state/opportunities.json`: append-only research output. It starts empty; no example listings or synthetic prices are presented as real opportunities.

## Verification ladder

- `discovered`: a lead exists; no claim of authenticity.
- `issuer_identified`: legal issuer/operator identified.
- `documents_checked`: primary documents reviewed.
- `rights_verified`: the exact rights, restrictions and beneficial ownership chain reviewed.
- `custody_or_delivery_verified`: custody, redemption or physical delivery path checked.
- `settlement_tested`: settlement process tested with non-production/no-value procedure.
- `eligible_for_human_review`: all required evidence gates passed; still not an investment recommendation.

A token is a representation or claim. It is not automatically title to the underlying asset. The system must record governing law, issuer, custodian, redemption/delivery rights, encumbrances, transfer restrictions and enforcement path. Missing information remains `unknown`, never zero or "verified".

## Safety boundaries

- Read-only discovery and analysis in this phase.
- No wallet connection, private keys, seed phrases, signing, approvals, swaps, lending, borrowing or transfers.
- No automatic portfolio mutation or trading.
- No treating TVL, token price, stablecoin supply or exchange volume as verified net capital flow.
- No treating a tokenized asset as owned until legal rights and enforceability are verified.
- All market data must carry provider, retrieval time, as-of time, currency/unit and provenance.
- Every candidate must include counter-evidence, risk flags and a human-review status.

## Run offline validation

```bash
node world-intelligence/post-fiat-marketplace/scripts/validate-marketplace.mjs
node --test world-intelligence/post-fiat-marketplace/tests/*.test.mjs
```

This foundation intentionally creates contracts and a fail-closed validator before adding live market connectors or transaction capabilities.

## Live intelligence pipeline — current implementation

The existing World Intelligence workflow now runs `scripts/build-marketplace-intelligence.mjs` after the public read-only collector. It writes:

- `state/crypto-intelligence.json`: DefiLlama stablecoin supply and chain TVL, plus CoinGecko BTC/ETH/OKB reference observations. It explicitly does not infer net flows from TVL or supply.
- `state/global-discovery.json`: GDELT leads categorized into marketplace domains. A news lead is not an asset opportunity and is not promoted without primary-source verification.
- `state/rwa-review-queue.json`: a separate legal/ownership verification queue. It starts empty; no token is presented as title to an underlying asset.
- `state/ai-capital-agent.json`: a deterministic, zero-extra-API-cost research packet from current evidence/leads. This is an AI-ready review queue, not yet an autonomous model agent.
- `state/capital-allocation-research.json`: fail-closed allocator state. No allocation is produced until capital, risk limits and eligible evidence are explicitly configured.

The Marketplace panel in `site/index.html` reads these snapshots. The workflow validates the generated artifacts and commits both WIL state and marketplace state on scheduled/main runs.

## Implemented versus not yet live

Implemented: taxonomy, source registry, public crypto observations, unverified global discovery leads, RWA evidence contract, deterministic research packet, read-only dashboard panel, and allocator safety contract.

Not implemented: a verified global listing feed, legal opinions for specific assets, broker/custodian onboarding, physical delivery integrations, token purchase/redemption, cross-border ownership transfer, or autonomous allocation/trading. These require provider integrations, jurisdiction-specific review and explicit authorization.