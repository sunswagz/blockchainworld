import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const OUT=resolve(ROOT,"assets/data/etf-flows.json");
const URL="https://etfiq.com/data/flows/daily/latest.json";
const THEMES={
 "SOXX":"Semiconductor","SMH":"Semiconductor","SOXL":"Semiconductor · leveraged","SOXS":"Semiconductor · inverse",
 "IGV":"Software","SKYY":"Cloud infrastructure","CLOU":"Cloud infrastructure","WCLD":"Cloud software",
 "CIBR":"Cybersecurity","HACK":"Cybersecurity","IHAK":"Cybersecurity",
 "AIQ":"AI & automation","BOTZ":"AI & robotics","WTAI":"AI & automation","CHAT":"AI & generative software",
 "XLU":"Power & utilities","VPU":"Power & utilities","GRID":"Power grid","PAVE":"Infrastructure",
 "URA":"Uranium & nuclear","URNM":"Uranium & nuclear","NLR":"Nuclear energy",
 "REMX":"Rare earths & strategic materials","SETM":"Strategic materials","PICK":"Metals & mining",
 "QQQ":"Broad technology benchmark","QQQM":"Broad technology benchmark","XLK":"Technology sector",
 "SPY":"Broad US equity benchmark","IVV":"Broad US equity benchmark","VOO":"Broad US equity benchmark",
 "IBIT":"Bitcoin ETF · observation only","FBTC":"Bitcoin ETF · observation only","ETHA":"Ethereum ETF · observation only","FETH":"Ethereum ETF · observation only"
};
const prior=JSON.parse(await readFile(OUT,"utf8").catch(()=>"{\"schemaVersion\":1,\"funds\":[]}"));
const res=await fetch(URL,{headers:{"accept":"application/json","user-agent":"CapitalOS research dashboard (https://github.com/sunswagz/blockchainworld)"} ,signal:AbortSignal.timeout(30000)});
if(!res.ok)throw new Error("ETFIQ HTTP "+res.status);
const raw=await res.json();
if(raw.schemaVersion!==1||!raw.asOf||!Array.isArray(raw.funds)||!raw.total)throw new Error("Unexpected ETFIQ daily flows schema");
const funds=raw.funds.filter(x=>THEMES[x.ticker]&&x.basis==="daily"&&!x.held&&x.status==="ok").map(x=>({
 ticker:x.ticker,name:x.name,issuer:x.issuer||null,themeLabel:THEMES[x.ticker],flowUsd:Number(x.flowUsd),roundTripUsd:Number(x.roundTripUsd)||0,
 startNetAssetsUsd:x.startNetAssetsUsd==null?null:Number(x.startNetAssetsUsd),flowPctOfStartNetAssets:x.flowPctOfStartNetAssets==null?null:Number(x.flowPctOfStartNetAssets),
 navDate:x.navDate||null,basis:x.basis,held:false,status:x.status,page:x.page||null
})).sort((a,b)=>Math.abs(b.flowPctOfStartNetAssets||0)-Math.abs(a.flowPctOfStartNetAssets||0));
const next={schemaVersion:1,provider:"ETFIQ",sourceUrl:URL,methodologyUrl:"https://etfiq.com/methodology/flows",attribution:raw.cite?.cite_as||("ETFIQ, Daily ETF flows, data as of "+raw.asOf+", https://etfiq.com/flows/"),
 license:"ETFIQ-computed flow data is free to use with attribution; issuer-owned source data remains under its owner’s terms.",
 asOf:raw.asOf,updatedAt:new Date().toISOString(),status:"ok",
 total:{funds:raw.total.funds,fundsIn:raw.total.fundsIn,fundsOut:raw.total.fundsOut,heldFunds:raw.total.heldFunds,fundsNotRead:raw.fundsNotRead,flowUsd:raw.total.flowUsd,coverageNetAssetsUsd:raw.total.startNetAssetsUsd},
 selectedCoverage:{matchedFunds:funds.length,trackedTickers:Object.keys(THEMES).length,missingTickers:Object.keys(THEMES).filter(t=>!raw.funds.some(x=>x.ticker===t)),basis:"daily"},
 funds,disclaimer:"Chỉ là net creations/redemptions của các ETF được chọn và có daily data; không phải toàn bộ thị trường, không xác định người mua cuối cùng, không chứng minh dòng tiền trực tiếp vào từng cổ phiếu. Các quỹ leveraged/inverse là công cụ giao dịch chiến thuật. ETFIQ computed data được dùng kèm attribution và as-of date."};
if(!funds.length)throw new Error("No tracked ETFs found; preserving prior snapshot");
await mkdir(dirname(OUT),{recursive:true});
await writeFile(OUT,JSON.stringify(next,null,2)+"\n");
console.log("ETFIQ snapshot",raw.asOf,"tracked",funds.length,"of",Object.keys(THEMES).length);
