import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),".."),DATA=resolve(ROOT,"assets/data");
const load=async n=>JSON.parse(await readFile(resolve(DATA,n),"utf8").catch(()=> "{}"));
const [flow,holdings,etf,previousAlerts]=await Promise.all([load("capital-flow.json"),load("13f-holdings.json"),load("etf-flows.json"),load("capital-alerts.json")]);
const themes={NVDA:["SOXX","SMH"],AMD:["SOXX","SMH"],TSM:["SOXX","SMH"],ASML:["SOXX","SMH"],MU:["SOXX","SMH"],KLAC:["SOXX","SMH"],AMAT:["SOXX","SMH"],LRCX:["SOXX","SMH"],MSFT:["QQQ","QQQM","XLK","IGV"],AMZN:["QQQ","QQQM","XLK"],AAPL:["QQQ","QQQM","XLK"],IBM:["QQQ","XLK","IGV"],IONQ:["QQQ","AIQ"],PLTR:["QQQ","XLK","AIQ"],CRWD:["CIBR","HACK","IHAK"],PANW:["CIBR","HACK","IHAK"],CEG:["XLU","GRID"],VST:["XLU","GRID"],GEV:["XLU","GRID","PAVE"],MP:["REMX","PICK","SETM"]};
const funds=new Map((etf.funds||[]).map(x=>[x.ticker,x]));
const grouped=(holdings.positions||[]).reduce((a,x)=>{(a[x.ticker]??=[]).push(x);return a},{});
const signals=[],watchItems=[];
for(const [ticker,positions] of Object.entries(grouped)){
 const comparable=positions.filter(x=>x.deltaShares!==null&&x.priorShares>0&&Math.max(Number(x.currentValueUsd)||0,Number(x.priorValueUsd)||0)>=50000000);
 if(!comparable.length)continue;
 const up=comparable.filter(x=>x.deltaShares>0),down=comparable.filter(x=>x.deltaShares<0),flat=comparable.filter(x=>x.deltaShares===0);
 const direction=up.length>=down.length?"INCREASED":"REDUCED";
 const aligned=direction==="INCREASED"?up:down,consensus=aligned.length/comparable.length;
 if(aligned.length>=3&&consensus>=0.6){
  const etfs=(themes[ticker]||[]).map(t=>funds.get(t)).filter(x=>x&&!/leveraged|inverse|observation only/i.test(x.themeLabel||""));
  const contextual=etfs.filter(x=>Math.abs(Number(x.flowUsd)||0)>=100000000&&Math.abs(Number(x.flowPctOfStartNetAssets)||0)>=1).sort((a,b)=>Math.abs(b.flowPctOfStartNetAssets)-Math.abs(a.flowPctOfStartNetAssets))[0];
  const splitAdjusted=positions.some(x=>Number(x.shareAdjustmentFactor)>1);
  watchItems.push({ticker,name:positions[0].companyName,headline:aligned.length+" of "+comparable.length+" comparable managers "+(direction==="INCREASED"?"increased":"reduced")+" reported shares"+(flat.length?"; "+flat.length+" unchanged":""),confirmation:"13F quarterly position trend only. "+(contextual?"Thematic ETF context: "+contextual.ticker+" "+(contextual.flowUsd>0?"net creations":"net redemptions")+", not company-specific confirmation. ":"No qualifying ETF context. ")+"No intent inferred.",asOf:holdings.currentPeriod,priorPeriod:holdings.priorPeriod,source:"SEC Form 13F",managerCount:aligned.length,comparableManagers:comparable.length,consensusPct:Number((consensus*100).toFixed(1)),splitAdjusted});
 }
}
for(const x of etf.funds||[]){
 if(/leveraged|inverse|observation only/i.test(x.themeLabel||""))continue;
 if(Math.abs(Number(x.flowUsd)||0)>=100000000&&Math.abs(Number(x.flowPctOfStartNetAssets)||0)>=1){
  watchItems.push({theme:x.themeLabel,ticker:x.ticker,name:x.name,headline:(x.flowUsd>0?"Net creations ":"Net redemptions ")+"$"+Math.abs(x.flowUsd).toLocaleString("en-US"),confirmation:"ETFIQ daily fund-level flow only; not direct stock flow and does not identify the ultimate investor",asOf:etf.asOf,source:"ETFIQ"});
 }
}
const out={schemaVersion:1,provider:"Capital OS evidence evaluator",status:watchItems.length?"watch_only":"no_confirmed_signals",generatedAt:new Date().toISOString(),telegramStatus:previousAlerts.telegramStatus?.startsWith("delivery_error")?previousAlerts.telegramStatus:(previousAlerts.telegramVerified?"connected_no_new_alerts":"configured_not_tested"),telegramError:previousAlerts.telegramError||null,signals,watchItems:watchItems.slice(0,100),rules:{minimumIndependentLanesForTelegram:2,telegramRequiresCompanySpecificCorroboration:true,minimum13FManagersForWatch:3,minimum13FConsensusForWatch:0.6,minimumEtfFlowUsd:100000000,minimumEtfFlowPct:1},dataAsOf:{sec:flow.updatedAt||null,"13f":holdings.currentPeriod||null,etf:etf.asOf||null},disclaimer:"Không có cảnh báo Telegram chỉ dựa trên đồng thuận 13F và dòng tiền ETF theo chủ đề. 13F là ảnh chụp quý có độ trễ; dữ liệu ETF là net creations/redemptions cấp quỹ. Hai nguồn không chứng minh giao dịch cùng thời điểm, không xác định nhà đầu tư cuối cùng và không chứng minh ý đồ. Tín hiệu Telegram chỉ được phép khi có bằng chứng độc lập, cụ thể ở cấp doanh nghiệp/tài sản và đã kiểm tra corporate actions."};
await writeFile(resolve(DATA,"capital-alerts.json"),JSON.stringify(out,null,2)+"\n");
console.log("Capital alert evaluation",out.status,"confirmed",signals.length,"watch",watchItems.length);
