import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const OUT=resolve(ROOT,"data/latest.json");
const START="2015-01-01";
const IDS={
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
function parse(csv){const lines=csv.trim().split(/\r?\n/);return lines.slice(1).map(line=>{const i=line.indexOf(",");if(i<0)return null;const date=line.slice(0,i).replace(/^"|"$/g,"");const raw=line.slice(i+1).replace(/^"|"$/g,"");if(!date||raw==="."||raw==="")return null;const value=Number(raw);return Number.isFinite(value)?{date,value}:null}).filter(Boolean)}
let previous={};try{previous=JSON.parse(await readFile(OUT,"utf8"))}catch{}
const series={};let success=0;
for(const [id,meta] of Object.entries(IDS)){try{const url=`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${id}&cosd=${START}`;const res=await fetch(url,{headers:{"user-agent":"GlobalCreditOS/1.0 (public macro research dashboard)"}});if(!res.ok)throw new Error("HTTP "+res.status);const observations=parse(await res.text());if(!observations.length)throw new Error("empty series");series[id]={...meta,observations,lastUpdated:observations.at(-1).date,status:"ok"};success++;console.log("OK",id,observations.length,observations.at(-1).date)}catch(error){const old=previous.series?.[id];series[id]=old?{...old,status:"stale",error:String(error)}:{...meta,observations:[],status:"unavailable",error:String(error)};console.error("WARN",id,String(error))}}
if(success===0)throw new Error("All FRED series failed; refusing to overwrite snapshot.");
const status=success===Object.keys(IDS).length?"ok":"partial";
if(JSON.stringify(series)===JSON.stringify(previous.series||{}) && status===previous.status){console.log("No new observations or provider-state changes; snapshot unchanged.");process.exit(0)}
await mkdir(dirname(OUT),{recursive:true});
await writeFile(OUT,JSON.stringify({schemaVersion:1,updatedAt:new Date().toISOString(),provider:"FRED graph CSV; series-level observation dates retained",status,successfulSeries:success,totalSeries:Object.keys(IDS).length,series,disclaimer:"Historical macro observations, not tick data. Frequencies differ by series. Latest observation date is shown per series. This dashboard is descriptive and its risk rules are heuristic, not recession probabilities."},null,2)+"\n");
console.log(`Wrote ${OUT}: ${success}/${Object.keys(IDS).length} series`);