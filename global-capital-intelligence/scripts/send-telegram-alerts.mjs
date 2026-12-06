import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),".."),DATA=resolve(ROOT,"assets/data");
const ALERT=resolve(DATA,"capital-alerts.json"),STATE=resolve(DATA,"telegram-state.json");
const alerts=JSON.parse(await readFile(ALERT,"utf8"));
const state=JSON.parse(await readFile(STATE,"utf8").catch(()=>"{\"schemaVersion\":1,\"sentSignatures\":[]}"));
const token=String(process.env.TELEGRAM_BOT_TOKEN||"").trim(),chat=String(process.env.TELEGRAM_CHAT_ID||"").trim();
if(!token||!chat){alerts.telegramStatus="awaiting_telegram_secrets";await writeFile(ALERT,JSON.stringify(alerts,null,2)+"\n");console.log("Telegram skipped: TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID missing.");process.exit(0)}
const sent=new Set(state.sentSignatures||[]);
const fresh=(alerts.signals||[]).filter(x=>!sent.has(x.ticker+":"+x.asOf+":"+x.headline));
let failure=null;
for(const x of fresh){
 const msg="CAPITAL OS · CROSS-SOURCE WATCH\n"+x.ticker+" · "+x.name+"\n"+x.headline+"\nEvidence: "+x.confirmation+"\n13F managers aligned: "+x.managerCount+" ("+x.consensusPct+"%)\nETF proxy: "+x.etfTicker+" · "+x.etfFlowPct+"% of start AUM\nAs of: "+x.asOf+"\nResearch alert only — not a trade instruction.";
 try{
  const r=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text:msg,disable_web_page_preview:true}),signal:AbortSignal.timeout(20000)});
  const data=await r.json();
  if(!r.ok||!data.ok)throw new Error(data.description||"HTTP "+r.status);
  sent.add(x.ticker+":"+x.asOf+":"+x.headline);
  state.telegramVerified=true;
  state.sentSignatures=[...sent].slice(-1000);state.updatedAt=new Date().toISOString();
  await writeFile(STATE,JSON.stringify(state,null,2)+"\n");
 }catch(e){failure=String(e);break}
}
state.sentSignatures=[...sent].slice(-1000);state.updatedAt=new Date().toISOString();
alerts.telegramStatus=failure?(failure.toLowerCase().includes("chat not found")?"delivery_error_chat_not_found":"delivery_error"):(fresh.length?"sent_"+fresh.length:(state.telegramVerified?"connected_no_new_alerts":(alerts.telegramStatus==="delivery_error_chat_not_found"?"delivery_error_chat_not_found":"configured_not_tested")));
if(failure)alerts.telegramError=failure;
else delete alerts.telegramError;
await writeFile(STATE,JSON.stringify(state,null,2)+"\n");
await writeFile(ALERT,JSON.stringify(alerts,null,2)+"\n");
console.log("Telegram",alerts.telegramStatus);
if(failure){console.error("Telegram delivery failed. Check bot start status and TELEGRAM_CHAT_ID.");process.exitCode=1}
