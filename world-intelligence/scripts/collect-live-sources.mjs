import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.join(ROOT, "world-intelligence/state/live-observations.json");
const timeoutMs = 15000;
const now = new Date().toISOString();
async function getJson(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}
async function getText(url, headers = {}) {
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.text();
}
function parseCsv(text) {
  const rows = text.trim().split(/\r?\n/);
  const header = rows.shift()?.split(",") ?? [];
  const valueKey = header.find((key) => key !== "observation_date");
  if (!header.includes("observation_date") || !valueKey) return [];
  return rows.map((line) => {
    const cells = line.split(",");
    const row = Object.fromEntries(header.map((key, i) => [key, cells[i] ?? ""]));
    return { observation_date: row.observation_date, value: row[valueKey] };
  }).filter((row) => row.observation_date && row.value && row.value !== ".");
}
async function capture(id, domain, provider, fn) {
  try { return { sourceId:id, domain, provider, status:"available", retrievedAt:now, ...await fn() }; }
  catch (error) { return { sourceId:id, domain, provider, status:"unavailable", retrievedAt:now, error:String(error.message ?? error) }; }
}
const fredSeries = [
 ["DFF","Fed Funds Effective Rate","percent","daily"],["DFEDTARU","Fed Funds Target Upper Bound","percent","daily"],
 ["CPIAUCSL","CPI All Urban Consumers","index","monthly"],["PCEPI","PCE Price Index","index","monthly"],
 ["UNRATE","Unemployment Rate","percent","monthly"],["PAYEMS","Total Nonfarm Payrolls","thousands","monthly"],
 ["DGS2","2-Year Treasury Yield","percent","daily"],["DGS10","10-Year Treasury Yield","percent","daily"],
 ["T10Y2Y","10Y-2Y Treasury Spread","percent","daily"],["WALCL","Fed Total Assets","millions USD","weekly"],
 ["RRPONTSYD","Overnight Reverse Repo","billions USD","daily"],["DTWEXBGS","Trade Weighted US Dollar Index","index","daily"],
 ["DHHNGSP","Henry Hub Natural Gas Spot Price","USD/MMBtu","daily"],["IPG2211A2N","Industrial Production: Electric and Gas Utilities","index","monthly"]
];
const jobs=[];
jobs.push(capture("fred-core-macro","macro","Federal Reserve Bank of St. Louis FRED",async()=>{
 const fetched=await Promise.all(fredSeries.map(async([id,label,unit,cadence])=>{
  try{
   const rows=parseCsv(await getText(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}`));
   const latest=rows.slice(-3).map(row=>({date:row.observation_date,value:Number(row.value)}));
   if(!latest.length)throw new Error(`No observations for ${id}`);
   return{id,label,unit,cadence,status:"available",latest};
  }catch(error){return{id,label,unit,cadence,status:"unavailable",error:String(error.message??error)}}
 }));
 const series=fetched.filter(x=>x.status==="available");
 const failedSeries=fetched.filter(x=>x.status==="unavailable");
 if(series.length<8)throw new Error(`Only ${series.length}/${fredSeries.length} FRED series available; minimum 8 required`);
 return{asOf:series.map(x=>x.latest.at(-1).date).sort().at(-1),expectedSeriesCount:fredSeries.length,series,failedSeries};
}));
jobs.push(capture("defillama-stablecoins","crypto","DefiLlama public API",async()=>{
 const data=await getJson("https://stablecoins.llama.fi/stablecoins?includePrices=false");
 const assets=(data.peggedAssets??[]).map(x=>({name:x.name,symbol:x.symbol,pegType:x.pegType,circulatingUsd:Number(x.circulating?.peggedUSD??0),chains:Object.keys(x.chainCirculating??{})})).filter(x=>x.circulatingUsd>0).sort((a,b)=>b.circulatingUsd-a.circulatingUsd);
 return{asOf:data.date??null,aggregateCirculatingUsd:assets.reduce((s,x)=>s+x.circulatingUsd,0),assetCount:assets.length,topAssets:assets.slice(0,15)};
}));
jobs.push(capture("defillama-chain-tvl","crypto","DefiLlama public API",async()=>{
 const data=await getJson("https://api.llama.fi/v2/chains");
 const chains=data.map(x=>({name:x.name,tvlUsd:Number(x.tvl??0),tokenSymbol:x.tokenSymbol??null})).filter(x=>x.tvlUsd>0).sort((a,b)=>b.tvlUsd-a.tvlUsd);
 return{chainCount:chains.length,totalReportedTvlUsd:chains.reduce((s,x)=>s+x.tvlUsd,0),topChains:chains.slice(0,20)};
}));
jobs.push(capture("coingecko-focus-crypto","crypto","CoinGecko public API",async()=>{
 const data=await getJson("https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,okb&vs_currencies=usd&include_24hr_change=true&include_market_cap=true&include_24hr_vol=true");
 const assets=[["BTC","bitcoin"],["ETH","ethereum"],["OKB","okb"]].map(([symbol,id])=>({symbol,...(data[id]??{})}));
 if(assets.some(x=>typeof x.usd!=="number"))throw new Error("CoinGecko response missing a focus asset");
 return{assets};
}));
jobs.push(capture("gdelt-news-leads","global","GDELT DOC 2.0 public news index",async()=>{
 const queries=[
  ["macro",'"Federal Reserve" OR inflation OR "Treasury yield" OR employment'],
  ["technology",'"artificial intelligence" OR "data center" OR hyperscaler OR cloud capex'],
  ["energy",'"electricity demand" OR power grid OR nuclear OR "natural gas"'],
  ["semiconductor",'"high bandwidth memory" OR HBM OR foundry OR semiconductor equipment OR packaging'],
  ["financial",'"ETF flows" OR liquidity OR credit spreads OR bank lending'],
  ["crypto",'"stablecoin supply" OR DeFi OR blockchain OR "on-chain"']
 ];
 const responses=await Promise.all(queries.map(async([domain,query])=>{
  try{
   const url="https://api.gdeltproject.org/api/v2/doc/doc?"+new URLSearchParams({query,mode:"ArtList",format:"json",maxrecords:"10",sort:"HybridRel",timespan:"1d"});
   const data=await getJson(url);
   return{domain,status:"available",articles:data.articles??[]};
  }catch(error){return{domain,status:"unavailable",error:String(error.message??error),articles:[]}}
 }));
 const seen=new Set(),articles=[];
 for(const response of responses)for(const item of response.articles){
  if(!item.url||seen.has(item.url))continue;seen.add(item.url);
  articles.push({domain:response.domain,title:item.title??"Untitled",url:item.url,sourceDomain:item.domain??null,sourceCountry:item.sourcecountry??null,seenAt:item.seendate??null,tone:item.tone==null?null:Number(item.tone),verification:"unverified_news_lead"});
 }
 return{queryCount:queries.length,successfulQueries:responses.filter(x=>x.status==="available").length,failedQueries:responses.filter(x=>x.status==="unavailable").map(x=>({domain:x.domain,error:x.error})),leadCount:articles.length,articles:articles.slice(0,50),policy:"News-index leads only. Not verified events; do not promote to investment conclusions without primary-source confirmation."};
}));
jobs.push(capture("eia-energy","energy","US Energy Information Administration API",async()=>{
 const key=process.env.EIA_API_KEY;if(!key)throw new Error("EIA_API_KEY not configured");
 const url=`https://api.eia.gov/v2/electricity/retail-sales/data/?api_key=${encodeURIComponent(key)}&frequency=monthly&data[0]=price&data[1]=sales&data[2]=customers&sort[0][column]=period&sort[0][direction]=desc&length=20`;
 const data=await getJson(url);return{asOf:data.response?.data?.[0]?.period??null,rows:data.response?.data??[]};
}));
jobs.push(capture("sec-company-filings","technology","SEC EDGAR",async()=>{
 const ua=process.env.SEC_USER_AGENT;if(!ua)throw new Error("SEC_USER_AGENT not configured");
 const headers={"User-Agent":ua,"Accept-Encoding":"gzip, deflate"};
 const tickers=await getJson("https://www.sec.gov/files/company_tickers.json",headers);
 const selected=new Set(["NVDA","AMD","TSM","ASML","MU","KLAC","AMAT","LRCX","MSFT","AMZN","AAPL","IBM","IONQ","CEG","VST","GEV","PLTR","CRWD","PANW","MP"]);
 const companies=Object.values(tickers).filter(x=>selected.has(String(x.ticker).toUpperCase())).map(x=>({ticker:String(x.ticker).toUpperCase(),cik:String(x.cik_str).padStart(10,"0"),title:x.title}));
 return{matchedCompanies:companies.length,companies,verification:"SEC ticker-to-CIK mapping only; filing/company-facts extraction remains a separate stage"};
}));
const results=await Promise.all(jobs);
const output={schemaVersion:1,generatedAt:now,policy:{observationOnly:true,noSyntheticValues:true,failedSourcesRetainExplicitStatus:true},summary:{total:results.length,available:results.filter(x=>x.status==="available").length,unavailable:results.filter(x=>x.status==="unavailable").length},sources:results};
fs.mkdirSync(path.dirname(OUT),{recursive:true});fs.writeFileSync(OUT,JSON.stringify(output,null,2)+"\n");
console.log(`Live source collection finished: ${output.summary.available}/${output.summary.total} available; ${output.summary.unavailable} unavailable.`);
