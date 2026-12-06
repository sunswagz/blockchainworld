const token=String(process.env.TELEGRAM_BOT_TOKEN||"").trim();
const chat=String(process.env.TELEGRAM_CHAT_ID||"").trim();
if(!token||!chat)throw new Error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID repository secret.");
const response=await fetch("https://api.telegram.org/bot"+token+"/sendMessage",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({chat_id:chat,text:"Capital OS: Telegram connection test successful. This is a one-time test message.",disable_web_page_preview:true}),signal:AbortSignal.timeout(20000)});
const data=await response.json();
if(!response.ok||!data.ok)throw new Error("Telegram test failed: "+(data.description||response.status)+". Check that you started the correct bot and that TELEGRAM_CHAT_ID is the private chat ID returned by getUpdates.");
console.log("Telegram test delivered successfully to the chat configured in repository secrets.");
