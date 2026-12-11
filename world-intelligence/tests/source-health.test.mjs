import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../..");
const read=(p)=>JSON.parse(fs.readFileSync(path.join(ROOT,p),"utf8"));
test("freshness policy defines explicit monitoring thresholds without claiming provider SLAs",()=>{
 const p=read("world-intelligence/config/freshness-policy.json");
 assert.equal(p.version,1);
 assert.equal(p.never_infer_live_from_workflow_success,true);
 assert.ok(p.max_snapshot_age_days["global-credit-os"]>0);
 assert.ok(p.max_snapshot_age_days["etfiq-daily-flows"]>0);
 assert.equal(p.delayed_sources["sec-13f"].freshness,"delayed_by_design");
});
test("source health monitor covers integrated and missing critical domains",()=>{
 const s=fs.readFileSync(path.join(ROOT,"world-intelligence/scripts/build-source-health.mjs"),"utf8");
 for(const id of ["global-credit-os","etfiq-daily-flows","capital-alerts","sec-13f","eia-energy","defillama-stablecoins","defillama-chain-tvl","coingecko-focus-crypto","fred-core-macro","semiconductor-capacity-hbm"]) assert.ok(s.includes(id),`Missing health check: ${id}`);
});

test("live source collector covers FRED, energy, SEC and crypto without fabricating missing values",()=>{
 const collector=fs.readFileSync(path.join(ROOT,"world-intelligence/scripts/collect-live-sources.mjs"),"utf8");
 for(const id of ["fred-core-macro","eia-energy","sec-company-filings","defillama-stablecoins","defillama-chain-tvl","coingecko-focus-crypto"]) assert.ok(collector.includes(id),`Missing live collector: ${id}`);
 assert.ok(collector.includes('status:"unavailable"'));
 assert.ok(collector.includes("noSyntheticValues:true"));
});

test("Dashboard V1 is present and reads generated World Intelligence artifacts",()=>{
 const html=fs.readFileSync(path.join(ROOT,"world-intelligence/dashboard.html"),"utf8");
 for(const token of ["config/focus-universe.json","state/source-health.json","state/briefs/latest.json","state/world-state.json","state/live-observations.json"]) assert.ok(html.includes(token),`Dashboard missing data binding: ${token}`);
 assert.ok(html.includes("Sơ đồ mạng lưới minh họa"));
});

test("Dashboard is included in the static Pages build and linked from Global Capital Intelligence",()=>{
 const build=fs.readFileSync(path.join(ROOT,"scripts/build-dist.mjs"),"utf8");
 const gci=fs.readFileSync(path.join(ROOT,"global-capital-intelligence/index.html"),"utf8");
 assert.ok(build.includes('"world-intelligence/site"'));
 assert.ok(gci.includes('../world-intelligence/site/'));
 const sw=fs.readFileSync(path.join(ROOT,"world-intelligence/site/sw.js"),"utf8");
 assert.ok(sw.includes('./index.html'));
});

test("FRED collector preserves partial series failures instead of discarding the entire macro lane",()=>{
 const collector=fs.readFileSync(path.join(ROOT,"world-intelligence/scripts/collect-live-sources.mjs"),"utf8");
 assert.ok(collector.includes("failedSeries"));
 assert.ok(collector.includes("minimum 8 required"));
});

test("FRED CSV parser accepts the provider's series-specific value column",()=>{
 const collector=fs.readFileSync(path.join(ROOT,"world-intelligence/scripts/collect-live-sources.mjs"),"utf8");
 assert.ok(collector.includes('header.find((key) => key !== "observation_date")'));
 assert.ok(collector.includes("row[valueKey]"));
});

test("GDELT news discovery is explicitly classified as unverified leads",()=>{
 const collector=fs.readFileSync(path.join(ROOT,"world-intelligence/scripts/collect-live-sources.mjs"),"utf8");
 assert.ok(collector.includes("gdelt-news-leads"));
 assert.ok(collector.includes("unverified_news_lead"));
 assert.ok(collector.includes("Not verified events"));
 const dashboard=fs.readFileSync(path.join(ROOT,"world-intelligence/site/index.html"),"utf8");
 assert.ok(dashboard.includes("newsLeads"));
});
