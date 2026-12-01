import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const OUT=resolve(ROOT,"data/latest.json");
const START="2015-01-01";
const REQUEST_TIMEOUT_MS=30000;
const MAX_RETRIES=2;
const IDS={
 IRLTLT01USM156N:{name:"OECD US 10Y government bond yield (monthly)",unit:"percent",group:"global_bonds"},
 IRLTLT01DEM156N:{name:"OECD Germany 10Y government bond yield (monthly)",unit:"percent",group:"global_bonds"},
 IRLTLT01JPM156N:{name:"OECD Japan 10Y government bond yield (monthly)",unit:"percent",group:"global_bonds"},
 IRLTLT01GBM156N:{name:"OECD United Kingdom 10Y government bond yield (monthly)",unit:"percent",group:"global_bonds"},
 TOTLL:{name:"Loans and Leases in Bank Credit, All Commercial Banks",unit:"billions_usd",group:"credit_volume"},
 DRTSCILM:{name:"Banks tightening C&I standards, large and middle-market firms",unit:"percent_net_banks",group:"credit_supply"},
 DRTSCIS:{name:"Banks tightening C&I standards, small firms",unit:"percent_net_banks",group:"credit_supply"},
 DRALACBS:{name:"Delinquency rate on all loans, all commercial banks",unit:"percent",group:"delinquency"},
 DRBLACBS:{name:"Delinquency rate on business loans, all commercial banks",unit:"percent",group:"delinquency"},
 DRSDCILM:{name:"Banks reporting stronger C&I loan demand, large and middle-market firms",unit:"percent_net_banks",group:"credit_demand"},
 DRSDCIS:{name:"Banks reporting stronger C&I loan demand, small firms",unit:"percent_net_banks",group:"credit_demand"},
 DGS2:{name:"US Treasury 2Y",unit:"percent",group:"treasury"},
 DGS5:{name:"US Treasury 5Y",unit:"percent",group:"treasury"},
 DGS10:{name:"US Treasury 10Y",unit:"percent",group:"treasury"},
 DGS30:{name:"US Treasury 30Y",unit:"percent",group:"treasury"},
 DFII10:{name:"10-Year Treasury Inflation-Indexed Security (Real Yield)",unit:"percent",group:"real_yield"},
 T10YIE:{name:"10-Year Breakeven Inflation Rate",unit:"percent",group:"inflation"},
 FEDFUNDS:{name:"Federal Funds Effective Rate",unit:"percent",group:"policy"},
 UNRATE:{name:"Unemployment Rate",unit:"percent",group:"labor"},
 T10Y2Y:{name:"10Y minus 2Y Treasury spread",unit:"percentage_points",group:"curve"},
 T10Y3M:{name:"10Y minus 3M Treasury spread",unit:"percentage_points",group:"curve"},
 BAMLH0A0HYM2:{name:"ICE BofA US High Yield OAS",unit:"percentage_points",group:"credit"},
 BAMLC0A0CM:{name:"ICE BofA US Corporate OAS",unit:"percentage_points",group:"credit"},
 VIXCLS:{name:"CBOE VIX",unit:"index",group:"risk"},
 DTWEXBGS:{name:"Trade Weighted US Dollar Broad Index",unit:"index",group:"risk"},
 SOFR:{name:"Secured Overnight Financing Rate",unit:"percent",group:"money_market"},
 WALCL:{name:"Federal Reserve Total Assets",unit:"millions_usd",group:"liquidity"},
 RRPONTSYD:{name:"Overnight Reverse Repurchase Agreements",unit:"billions_usd",group:"liquidity"},
 WRESBAL:{name:"Reserve Balances with Federal Reserve Banks",unit:"millions_usd",group:"liquidity"}
};
function parse(csv,id){
 const lines=csv.replace(/^\\uFEFF/,"").trim().split(/\\r?\\n/);
 if(lines.length<2)throw new Error("CSV has no observations");
 const header=lines[0].split(",").map(x=>x.replace(/^"|"$/g,"").trim());
 if(header.length<2||!["observation_date","DATE"].includes(header[0])||header[1]!==id)throw new Error("Unexpected CSV header: "+lines[0].slice(0,120));
 const rows=[];
 for(const line of lines.slice(1)){
  const i=line.indexOf(",");if(i<0)continue;
  const date=line.slice(0,i).replace(/^"|"$/g,"").trim();
  const raw=line.slice(i+1).replace(/^"|"$/g,"").trim();
  if(!/^\\d{4}-\\d{2}-\\d{2}$/.test(date)||!raw||raw===".")continue;
  const value=Number(raw);if(Number.isFinite(value))rows.push({date,value});
 }
 if(!rows.length)throw new Error("CSV contains no numeric observations");
 return rows;
}
let previous={};try{previous=JSON.parse(await readFile(OUT,"utf8"))}catch{}
const series={};let success=0;
for(const [id,meta] of Object.entries(IDS)){
 let failure;
 for(let attempt=0;attempt<=MAX_RETRIES;attempt++){
  try{
   const url=`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${START}`;
   const res=await fetch(url,{headers:{"user-agent":"GlobalCreditOS/1.1 (macro research dashboard)"},signal:AbortSignal.timeout(REQUEST_TIMEOUT_MS)});
   if(!res.ok)throw new Error("HTTP "+res.status);
   const observations=parse(await res.text(),id);
   series[id]={...meta,observations,lastUpdated:observations.at(-1).date,status:"ok",error:null};
   success++;console.log("OK",id,observations.length,observations.at(-1).date);failure=null;break;
  }catch(error){failure=error;if(attempt<MAX_RETRIES)await new Promise(resolve=>setTimeout(resolve,1000*(attempt+1)));}
 }
 if(failure){const old=previous.series?.[id];series[id]=old?{...old,status:"stale",error:String(failure)}:{...meta,observations:[],status:"unavailable",error:String(failure)};console.error("WARN",id,String(failure));}
}
if(success===0)throw new Error("All FRED series failed; refusing to overwrite snapshot.");
const status=success===Object.keys(IDS).length?"ok":"partial";
if(JSON.stringify(series)===JSON.stringify(previous.series||{}) && status===previous.status){console.log("No new observations or provider-state changes; snapshot unchanged.");process.exit(0)}
await mkdir(dirname(OUT),{recursive:true});
await writeFile(OUT,JSON.stringify({schemaVersion:1,updatedAt:new Date().toISOString(),provider:"FRED graph CSV (OECD series via FRED); series-level observation dates retained",status,successfulSeries:success,totalSeries:Object.keys(IDS).length,series,disclaimer:"Historical macro observations, not tick data. Frequencies differ by series. Latest observation date is shown per series. This dashboard is descriptive and its risk rules are heuristic, not recession probabilities."},null,2)+"\n");
console.log(`Wrote ${OUT}: ${success}/${Object.keys(IDS).length} series`);