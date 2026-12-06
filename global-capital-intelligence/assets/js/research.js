(()=>{"use strict";
const $=id=>document.getElementById(id);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const VAL_KEY="capital-os-valuation-v1";
let profiles=null,flowData=null;
async function getJson(path){const r=await fetch(path,{cache:"no-store",signal:AbortSignal.timeout(15000)});if(!r.ok)throw new Error("HTTP "+r.status);return r.json()}
function moneyFact(x){if(!x)return "—";const n=Math.abs(Number(x.value));const v=n>=1e9?(n/1e9).toFixed(2)+"B":n>=1e6?(n/1e6).toFixed(1)+"M":n.toLocaleString("en-US");return (x.value<0?"−":"")+"$"+v}
function renderFlow(d){
 flowData=d;
 const c=d.coverage||{};
 $("flow-company-count").textContent=(c.companiesRetrieved??d.companies?.length??0)+"/"+(c.targetCompanies??20);
 $("flow-company-sub").textContent="SEC issuer coverage";
 $("flow-event-count").textContent=c.filings??d.events?.length??0;
 $("flow-facts-count").textContent=c.companyFactsAvailable??d.companies?.filter(x=>x.factsStatus==="ok").length??0;
 $("flow-alert-state").textContent=d.status==="awaiting_sec_user_agent"?"SEC USER-AGENT REQUIRED":(d.signals||[]).length?"REVIEW":"EVIDENCE ONLY";
 $("flow-disclaimer").textContent=(d.lastError||d.refreshRequirement||"")+" "+(d.disclaimer||"");
 $("flow-lanes").innerHTML=(d.lanes||[]).map(x=>'<article class="flow-lane"><div class="flow-lane-top"><b>'+esc(x.name)+'</b><span class="lane-status">'+esc(x.status)+'</span></div><p>'+esc(x.what)+'</p><small>FREQUENCY · '+esc(x.frequency)+' · LAG · '+esc(x.lag)+'</small><p class="lane-interpretation">'+esc(x.interpretation)+'</p><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">'+esc(x.source)+' ↗</a></article>').join("");
 $("actor-lens").innerHTML=(d.actorLens||[]).map(x=>'<article class="actor-card"><b>'+esc(x.actor)+'</b><p>'+esc(x.goal)+'</p><small>WHAT TO WATCH</small><p>'+esc(x.watch)+'</p><strong>'+esc(x.question)+'</strong></article>').join("");
 const val=moneyFact;
 $("flow-company-rows").innerHTML=(d.companies||[]).map(x=>'<tr><td><b>'+esc(x.name)+'</b><span class="name">'+esc(x.ticker)+'</span></td><td>'+val(x.metrics?.revenue)+'</td><td>'+val(x.metrics?.capex)+'</td><td>'+val(x.metrics?.operatingCashFlow)+'</td><td>'+val(x.metrics?.researchAndDevelopment)+'</td><td>'+esc(x.metrics?.revenue?.periodEnd||x.latestFiled||"—")+'</td></tr>').join("")||'<tr><td colspan="6">Chưa có dữ liệu. SEC collector sẽ chạy sau khi merge hoặc chạy thủ công.</td></tr>';
 $("flow-event-rows").innerHTML=(d.events||[]).slice(0,50).map(x=>'<tr><td>'+esc(x.filingDate)+'</td><td><b>'+esc(x.name)+'</b><span class="name">'+esc(x.ticker)+'</span></td><td>'+esc(x.form)+'</td><td>'+esc(x.kind)+'</td><td>'+esc(x.reportDate||"—")+'</td><td><a class="chart" target="_blank" rel="noopener noreferrer" href="'+esc(x.url)+'">OPEN SEC ↗</a></td></tr>').join("")||'<tr><td colspan="6">Chưa có filing mới trong cửa sổ theo dõi.</td></tr>';
}

function moneyUsd(v){const n=Number(v)||0;const a=Math.abs(n);return (n<0?"−":"+")+"$"+(a>=1e9?(a/1e9).toFixed(2)+"B":a>=1e6?(a/1e6).toFixed(1)+"M":a>=1e3?(a/1e3).toFixed(0)+"K":a.toFixed(0))}
function renderEtfFlows(d){
 const rows=d.funds||[],t=d.total||{};
 $("etf-flow-date").textContent=d.asOf||"—";
 $("etf-flow-source").textContent=d.provider||"ETFIQ";
 $("etf-flow-count").textContent=rows.length;
 $("etf-flow-total").textContent=moneyUsd(rows.reduce((a,x)=>a+(Number(x.flowUsd)||0),0));
 $("etf-flow-coverage").textContent=(t.funds??"—").toLocaleString?.("en-US")??"—";
 $("etf-flow-coverage-note").textContent=(t.fundsIn??0)+" inflows · "+(t.fundsOut??0)+" outflows · "+(t.heldFunds??0)+" held";
 $("etf-flow-rows").innerHTML=rows.map(x=>'<tr><td>'+esc(x.themeLabel)+'</td><td><b>'+esc(x.ticker)+'</b><span class="name">'+esc(x.name)+'</span></td><td class="'+(x.flowUsd>=0?"positive":"negative")+'">'+moneyUsd(x.flowUsd)+'</td><td>'+((Number(x.flowPctOfStartNetAssets)||0)>=0?"+":"")+(Number(x.flowPctOfStartNetAssets)||0).toFixed(2)+'%</td><td>'+moneyUsd(x.startNetAssetsUsd)+'</td><td>'+esc(x.navDate||d.asOf||"—")+'</td></tr>').join("")||'<tr><td colspan="6">Chưa có ETF flow phù hợp trong feed mới nhất.</td></tr>';
 $("etf-flow-disclaimer").textContent=(d.status==="ok"?"Nguồn ETFIQ · as of "+d.asOf+". ":"")+ (d.disclaimer||"ETF flows đo net creations/redemptions của quỹ; không xác định danh tính người mua cuối cùng và không đại diện toàn bộ thị trường.");
}



function renderCapitalAlerts(d){
 const signals=d.signals||[],watch=d.watchItems||[];
 $("capital-alert-count").textContent=signals.length;
 $("capital-watch-count").textContent=watch.length;
 $("capital-telegram-state").textContent=d.telegramStatus||"NOT CONFIGURED";
 $("capital-alert-date").textContent=(d.generatedAt||"—").slice(0,10);
 const rows=[...signals.map(x=>({...x,level:"MULTI-SOURCE"})),...watch.map(x=>({...x,level:"WATCH"}))].slice(0,40);
 $("capital-alert-rows").innerHTML=rows.map(x=>'<tr><td><b>'+esc(x.level)+'</b></td><td><b>'+esc(x.ticker||x.theme||"Market")+'</b><span class="name">'+esc(x.name||"")+'</span></td><td>'+esc(x.headline||x.reason||"")+'</td><td>'+esc(x.confirmation||x.source||"")+'</td><td>'+esc(x.asOf||d.generatedAt||"—")+'</td></tr>').join("")||'<tr><td colspan="5">Không có tín hiệu nào vượt ngưỡng. Hệ thống không gửi cảnh báo chỉ để lấp chỗ trống.</td></tr>';
 $("capital-alert-disclaimer").textContent=d.disclaimer||"Tín hiệu chỉ là cảnh báo nghiên cứu, không phải lệnh giao dịch.";
}

function money13f(v){const n=Number(v)||0,a=Math.abs(n);return (n<0?"−":"+")+"$"+(a>=1e9?(a/1e9).toFixed(2)+"B":a>=1e6?(a/1e6).toFixed(1)+"M":a>=1e3?(a/1e3).toFixed(0)+"K":a.toFixed(0))}
function render13F(d){
 const positions=d.positions||[];
 $("13f-current-period").textContent=d.currentPeriod||"—";
 $("13f-prior-period").textContent=d.priorPeriod||"—";
 $("13f-filing-date").textContent="Latest filing "+(d.latestFilingDate||"—");
 $("13f-manager-count").textContent=d.managerCount??"—";
 $("13f-position-count").textContent=positions.length+" matched manager positions";
 $("13f-status").textContent=d.status==="ok"?"DATA LOADED":d.status==="awaiting_sec_user_agent"?"NEEDS SEC SECRET":"NOT READY";
 $("13f-coverage").textContent=(d.coverage?.stockTickersCovered??0)+"/20 stocks · "+(d.coverage?.reportCount??0)+" reports";
 const sel=$("13f-asset-select"),old=sel.value;
 sel.innerHTML='<option value="">Tất cả cổ phiếu trong Focus Universe</option>'+(d.tickers||[]).map(t=>'<option value="'+esc(t.ticker)+'">'+esc(t.ticker)+' · '+esc(t.name)+'</option>').join("");
 if(old)sel.value=old;
 const draw=()=>{const ticker=sel.value,rows=positions.filter(x=>!ticker||x.ticker===ticker).slice().sort((a,b)=>Math.abs(Number(b.deltaShares)||0)-Math.abs(Number(a.deltaShares)||0)).slice(0,100);
 $("13f-rows").innerHTML=rows.map(x=>'<tr><td><b>'+esc(x.managerName)+'</b><span class="name">CIK '+esc(x.managerCik)+'</span><a class="chart" href="'+esc(x.filingUrl)+'" target="_blank" rel="noopener noreferrer">SEC filing ↗</a></td><td><b>'+esc(x.ticker)+'</b><span class="name">'+esc(x.companyName)+'</span></td><td class="'+(x.deltaShares>0?"positive":x.deltaShares<0?"negative":"")+'">'+(x.deltaShares>0?"+":"")+Number(x.deltaShares||0).toLocaleString("en-US")+'</td><td>'+Number(x.currentShares||0).toLocaleString("en-US")+'</td><td>'+money13f(x.currentValueUsd)+'</td><td>'+esc(x.changeLabel)+'</td></tr>').join("")||'<tr><td colspan="6">Không có vị thế phù hợp trong kỳ đã công bố.</td></tr>'};
 sel.onchange=draw;draw();
 $("13f-disclaimer").textContent=d.disclaimer||"13F là ảnh chụp vị thế có độ trễ; không cho biết đầy đủ short, hedges hoặc thời điểm giao dịch.";
}

function renderProfile(p){
 if(!p){$("profile-content").innerHTML='<div class="chart-empty">Chọn một tài sản để mở hồ sơ.</div>';return}
 const list=(title,items)=>'<div class="profile-list"><b>'+title+'</b><ul>'+items.map(x=>'<li>'+esc(x)+'</li>').join("")+'</ul></div>';
 const f=flowData?.companies?.find(x=>x.ticker===p.ticker);
 const facts=f?.factsStatus==="ok"?[
  ["Revenue",f.metrics?.revenue],["CAPEX",f.metrics?.capex],["Operating cash flow",f.metrics?.operatingCashFlow],
  ["R&D",f.metrics?.researchAndDevelopment],["Cash",f.metrics?.cash],["Long-term debt",f.metrics?.longTermDebt]
 ].map(([label,x])=>'<article><small>'+esc(label)+'</small><b>'+moneyFact(x)+'</b><span>'+esc(x?.periodEnd||"Not reported")+' · '+esc(x?.form||"")+'</span></article>').join(""):'<p>Chưa có SEC Company Facts hợp lệ cho mã này. Dữ liệu sẽ xuất hiện sau khi SEC access được cấu hình và công ty có công bố tag tương ứng.</p>';
 const factPanel='<div class="profile-method"><small>VERIFIED FUNDAMENTALS · SEC COMPANY FACTS</small><div class="profile-fund-grid">'+facts+'</div></div>';
 $("profile-content").innerHTML='<div class="profile-heading"><div><div class="eyebrow">'+esc(p.group)+'</div><h3>'+esc(p.name)+' <span>'+esc(p.ticker)+'</span></h3><p>'+esc(p.role)+'</p></div><span class="profile-mode">'+esc(p.investmentMode)+'</span></div><div class="profile-method"><small>VALUATION FRAMEWORK</small><b>'+esc(p.valuationMethod)+'</b></div>'+factPanel+'<div class="profile-columns">'+list("METRICS TO TRACK",p.metricsToTrack)+list("RISK REGISTER",p.risks)+list("CATALYSTS",p.catalysts)+list("QUESTIONS THAT CAN INVALIDATE THE THESIS",p.questions)+'</div>';
}
function renderProfiles(d){
 profiles=d;
 const options=d.profiles.map(p=>'<option value="'+esc(p.symbol)+'">'+esc(p.name)+' · '+esc(p.ticker)+'</option>').join("");
 $("profile-select").innerHTML='<option value="">Chọn tài sản…</option>'+options;
 $("valuation-asset").innerHTML='<option value="">Chọn tài sản…</option>'+options;
 $("profile-count").textContent=d.profiles.length+" hồ sơ nghiên cứu";
 $("profile-chips").innerHTML=d.profiles.map(p=>'<button class="profile-chip" data-profile="'+esc(p.symbol)+'">'+esc(p.ticker)+'</button>').join("");
 if(d.profiles.length){$("profile-select").value=d.profiles[0].symbol;renderProfile(d.profiles[0])}
}
function loadValuation(symbol){
 if(!symbol||!profiles)return;
 const p=profiles.profiles.find(x=>x.symbol===symbol);if(!p)return;
 $("valuation-asset").value=symbol;
 let saved={};try{saved=JSON.parse(localStorage.getItem(VAL_KEY)||"{}")[symbol]||{}}catch{}
 const defaults={price:"",bear:"",base:"",bull:"",mos:"25",budget:"",months:"12"};
 for(const [key,value] of Object.entries(defaults))$("valuation-"+key).value=saved[key]??value;
 calculate();
}
function calculate(){
 const symbol=$("valuation-asset").value,p=profiles?.profiles.find(x=>x.symbol===symbol);
 if(!p){$("valuation-results").innerHTML='<div class="chart-empty">Chọn tài sản trước khi tính.</div>';return}
 if(p.type==="crypto"){$("valuation-results").innerHTML='<div class="valuation-state observation">OBSERVATION ONLY</div><h3>'+esc(p.name)+'</h3><p>Crypto chỉ theo dõi hoạt động mạng lưới, token supply, phí và bảo mật. Engine không tạo kế hoạch DCA cho crypto.</p>';return}
 const n=id=>Number($("valuation-"+id).value);
 const price=n("price"),bear=n("bear"),base=n("base"),bull=n("bull"),mos=n("mos"),budget=n("budget"),months=n("months");
 if(!(price>0&&bear>0&&base>0&&bull>0&&months>0)||!(bear<=base&&base<=bull)||mos<0||mos>90){$("valuation-results").innerHTML='<div class="chart-empty">Nhập giá và ba fair value hợp lệ (Bear ≤ Base ≤ Bull), biên an toàn từ 0–90%.</div>';return}
 const expected=bear*.25+base*.5+bull*.25,upside=(expected/price-1)*100,downside=(bear/price-1)*100,margin=(1-price/base)*100,entry=base*(1-mos/100),monthly=budget>0?budget/months:0;
 const state=price<=entry?"ACCUMULATION ZONE":price<=base?"WATCH / FAIR VALUE BELOW BASE":"WAIT / ABOVE BASE VALUE";
 const releaseRatio=price<=entry?1:price<=base ? 0.5 : 0,release=monthly*releaseRatio,reserve=monthly-release,totalRelease=release*months,totalReserve=reserve*months;
 const dcaNote=budget>0?"Mỗi tháng: giải ngân "+(releaseRatio*100).toFixed(0)+"% ngân sách tháng ("+release.toFixed(2)+" USD), giữ dự phòng "+reserve.toFixed(2)+" USD. Nếu giá đổi vùng, tính lại trước kỳ tiếp theo.":"Nhập tổng ngân sách và thời gian để lập lịch vốn.";
 $("valuation-results").innerHTML='<div class="valuation-state '+(price<=entry?"accumulate":price<=base?"watch":"wait")+'">'+state+'</div><div class="valuation-kpis"><article><small>WEIGHTED FAIR VALUE</small><b>$'+expected.toFixed(2)+'</b></article><article><small>UPSIDE / DOWNSIDE</small><b class="'+(upside>=0?"positive":"negative")+'">'+upside.toFixed(2)+'%</b></article><article><small>MARGIN OF SAFETY</small><b>'+margin.toFixed(2)+'%</b></article><article><small>ENTRY THRESHOLD</small><b>$'+entry.toFixed(2)+'</b></article></div><div class="scenario-row"><span>Bear <b>$'+bear.toFixed(2)+'</b><small>'+downside.toFixed(2)+'%</small></span><span>Base <b>$'+base.toFixed(2)+'</b></span><span>Bull <b>$'+bull.toFixed(2)+'</b></span></div><div class="dca-plan"><small>VALUATION-GATED DCA · '+months+' MONTHS</small><b>'+(budget>0?"$"+release.toFixed(2)+" / month released":"Chưa nhập ngân sách")+'</b><p>'+(budget>0?"Ngân sách tháng: $"+monthly.toFixed(2)+". Giải ngân dự kiến: $"+totalRelease.toFixed(2)+". Dự phòng: $"+totalReserve.toFixed(2)+". "+dcaNote:"Nhập ngân sách và thời gian để tính lịch vốn.")+'</p><p>Quy tắc: dưới ngưỡng Entry giải ngân 100%; từ Entry đến Base giải ngân 50%; trên Base giữ tiền chờ. Đây là quy tắc mô phỏng có thể thay đổi, không phải lệnh mua.</p></div><p class="focus-disclaimer">Kết quả là phép tính trên giả định do người dùng nhập. Giá hiện tại và fair value chưa tự động xác minh; Base fair value không phải giá mục tiêu đã được xác minh.</p>';
}
function save(){
 const symbol=$("valuation-asset").value;if(!symbol)return;
 let all={};try{all=JSON.parse(localStorage.getItem(VAL_KEY)||"{}")}catch{}
 all[symbol]={price:$("valuation-price").value,bear:$("valuation-bear").value,base:$("valuation-base").value,bull:$("valuation-bull").value,mos:$("valuation-mos").value,budget:$("valuation-budget").value,months:$("valuation-months").value};
 localStorage.setItem(VAL_KEY,JSON.stringify(all));
 $("valuation-save").textContent="SAVED";
 setTimeout(()=>$("valuation-save").textContent="SAVE ASSUMPTIONS",1400);
}
async function start(){
 try{const [flow,profile,etf,holdings,alerts]=await Promise.all([getJson("assets/data/capital-flow.json"),getJson("assets/data/asset-profiles.json"),getJson("assets/data/etf-flows.json").catch(()=>({status:"unavailable",funds:[],disclaimer:"ETF flow snapshot unavailable."})),getJson("assets/data/13f-holdings.json").catch(()=>({status:"unavailable",positions:[],tickers:[],disclaimer:"13F snapshot unavailable."})),getJson("assets/data/capital-alerts.json").catch(()=>({status:"unavailable",signals:[],watchItems:[],disclaimer:"Alert snapshot unavailable."}))]);renderFlow(flow);renderProfiles(profile);renderEtfFlows(etf);render13F(holdings);renderCapitalAlerts(alerts)}
 catch(e){$("flow-disclaimer").textContent="Không tải được dữ liệu nghiên cứu: "+e.message;$("profile-content").textContent="Không tải được hồ sơ: "+e.message}
 $("profile-select").addEventListener("change",e=>renderProfile(profiles?.profiles.find(p=>p.symbol===e.target.value)));
 $("profile-chips").addEventListener("click",e=>{const b=e.target.closest("[data-profile]");if(!b)return;$("profile-select").value=b.dataset.profile;renderProfile(profiles?.profiles.find(p=>p.symbol===b.dataset.profile))});
 $("valuation-asset").addEventListener("change",e=>loadValuation(e.target.value));
 $("valuation-calc").addEventListener("click",calculate);
 $("valuation-save").addEventListener("click",save);
}
start();
})();