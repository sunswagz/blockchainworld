import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),".."),DATA=resolve(ROOT,"assets/data");
const load=async n=>JSON.parse(await readFile(resolve(DATA,n),"utf8").catch(()=> "{}"));
const [flow,holdings,etf]=await Promise.all([load("capital-flow.json"),load("13f-holdings.json"),load("etf-flows.json")]);
const themes={NVDA:["SOXX","SMH"],AMD:["SOXX","SMH"],TSM:["SOXX","SMH"],ASML:["SOXX","SMH"],MU:["SOXX","SMH"],KLAC:["SOXX","SMH"],AMAT:["SOXX","SMH"],LRCX:["SOXX","SMH"],MSFT:["QQQ","QQQM","XLK","IGV"],AMZN:["QQQ","QQQM","XLK"],AAPL:["QQQ","QQQM","XLK"],IBM:["QQQ","XLK","IGV"],IONQ:["QQQ","AIQ"],PLTR:["QQQ","XLK","AIQ"],CRWD:["CIBR","HACK","IHAK"],PANW:["CIBR","HACK","IHAK"],CEG:["XLU","GRID"],VST:["XLU","GRID"],GEV:["XLU","GRID","PAVE"],MP:["REMX","PICK","SETM"]};
const funds=new Map((etf.funds||[]).map(x=>[x.ticker,x]));
const grouped=(holdings.positions||[]).reduce((a,x)=>{(a[x.ticker]??=[]).push(x);return a},{});
const signals=[],watchItems=[];
for(const [ticker,positions] of Object.entries(grouped)){
 const comparable=positions.filter(x=>x.deltaShares!==null&&x.priorShares>0&&x.currentValueUsd>=50000000);
 if(!comparable.length)continue;
 const up=comparable.filter(x=>x.deltaShares>0),down=comparable.filter(x=>x.deltaShares<0),dominant=up.length>=down.length?"INCREASED":"REDUCED";
 const aligned=dominant==="INCREASED"?up:down,consensus=aligned.length/comparable.length;
 const etfs=(themes[ticker]||[]).map(t=>funds.get(t)).filter(x=>x&&!/leveraged|inverse|observation only/i.test(x.themeLabel||""));
 const corroborator=etfs.filter(x=>Math.abs(Number(x.flowUsd)||0)>=100000000&&Math.abs(Number(x.flowPctOfStartNetAssets)||0)>=1&&Math.sign(x.flowUsd)===(dominant==="INCREASED"?1:-1)).sort((a,b)=>Math.abs(b.flowPctOfStartNetAssets)-Math.abs(a.flowPctOfStartNetAssets))[0];
 const reason=aligned.length+" of "+comparable.length+" managers "+(dominant==="INCREASED"?"increased":"reduced")+" reported shares";
 if(aligned.length>=5&&consensus>=0.7&&corroborator){
  signals.push({ticker,name:positions[0].companyName,headline:reason+"; "+corroborator.ticker+" ETF proxy also shows "+(corroborator.flowUsd>0?"net creations":"net redemptions"),confirmation:"13F quarterly shares + ETF daily fund flow; different timeframes",asOf:etf.asOf,sourceCount:2,managerCount:aligned.length,consensusPct:Number((consensus*100).toFixed(1)),etfTicker:corroborator.ticker,etfFlowUsd:corroborator.flowUsd,etfFlowPct:corroborator.flowPctOfStartNetAssets,level:"cross_source_watch"});
 }else if(aligned.length>=3&&consensus>=0.7){
  watchItems.push({ticker,name:positions[0].companyName,headline:reason,confirmation:"13F only; awaiting an independent corroborating lane",asOf:holdings.currentPeriod,source:"SEC Form 13F"});
 }
}
for(const x of etf.funds||[]){
 if(/leveraged|inverse|observation only/i.test(x.themeLabel||""))continue;
 if(Math.abs(Number(x.flowUsd)||0)>=100000000&&Math.abs(Number(x.flowPctOfStartNetAssets)||0)>=1){
  watchItems.push({theme:x.themeLabel,ticker:x.ticker,name:x.name,headline:(x.flowUsd>0?"Net creations ":"Net redemptions ")+"$"+Math.abs(x.flowUsd).toLocaleString("en-US"),confirmation:"ETFIQ daily fund-level flow only; not direct stock flow",asOf:etf.asOf,source:"ETFIQ"});
 }
}
const unique=[...new Map(signals.map(x=>[x.ticker,x])).values()];
const out={schemaVersion:1,provider:"Capital OS evidence evaluator",status:unique.length?"cross_source_watch":watchItems.length?"watch_only":"no_confirmed_signals",generatedAt:new Date().toISOString(),telegramStatus:"awaiting_telegram_secrets",signals:unique,watchItems:watchItems.slice(0,100),rules:{minimumIndependentLanes:2,minimum13FManagers:5,minimum13FConsensus:0.7,minimumEtfFlowUsd:100000000,minimumEtfFlowPct:1},dataAsOf:{sec:flow.updatedAt||null,"13f":holdings.currentPeriod||null,etf:etf.asOf||null},disclaimer:"Đây là bộ lọc nghiên cứu, không phải xác nhận ý đồ hoặc khuyến nghị giao dịch. 13F là ảnh chụp quý có độ trễ; ETF flow là net creations/redemptions cấp quỹ, không chỉ ra nhà đầu tư cuối cùng. Hai nguồn có thời điểm khác nhau. Leveraged/inverse và crypto ETF bị loại khỏi xác nhận chiến lược."};
await writeFile(resolve(DATA,"capital-alerts.json"),JSON.stringify(out,null,2)+"\n");
console.log("Capital alert evaluation",out.status,"confirmed",unique.length,"watch",watchItems.length);
