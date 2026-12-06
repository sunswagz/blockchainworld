import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const FOCUS=resolve(ROOT,"assets/data/focus-universe.json");
const OUT=resolve(ROOT,"assets/data/capital-flow.json");
const CIKS={
 NVDA:"0001045810",AMD:"0000002488",TSM:"0001046179",ASML:"0000937966",MU:"0000723125",
 KLAC:"0000319201",AMAT:"0000006951",LRCX:"0000707549",MSFT:"0000789019",AMZN:"0001018724",
 AAPL:"0000320193",IBM:"0000051143",IONQ:"0001824920",CEG:"0001868275",VST:"0001692819",
 GEV:"0001996810",PLTR:"0001321655",CRWD:"0001535527",PANW:"0001327567",MP:"0001801368"
};
const UA=String(process.env.SEC_USER_AGENT||"").trim();
const TIMEOUT=25000,PAUSE=130;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function json(url){
 const res=await fetch(url,{headers:{"user-agent":UA,"accept":"application/json"},signal:AbortSignal.timeout(TIMEOUT)});
 if(!res.ok)throw new Error("HTTP "+res.status+" "+url);
 return res.json();
}
function latestFact(facts,tags){
 for(const tag of tags){
  const fact=facts?.["us-gaap"]?.[tag];
  if(!fact)continue;
  const units=fact.units||{};
  const rows=Object.values(units).flat().filter(x=>["10-K","10-Q","20-F","40-F"].includes(x.form)&&Number.isFinite(Number(x.val))&&x.end);
  rows.sort((a,b)=>(b.filed||"").localeCompare(a.filed||"")||(b.end||"").localeCompare(a.end||""));
  if(rows.length){const x=rows[0];return {tag,unit:Object.keys(units).find(k=>units[k].includes(x)),value:Number(x.val),periodEnd:x.end,filingDate:x.filed,form:x.form,fiscalPeriod:x.fp||null};}
 }
 return null;
}
const focus=JSON.parse(await readFile(FOCUS,"utf8"));
const prior=JSON.parse(await readFile(OUT,"utf8").catch(()=>"{\"events\":[],\"companies\":[],\"lanes\":[]}"));
if(!UA){
 prior.status="awaiting_sec_user_agent";
 prior.lastError="Thiếu GitHub Secret SEC_USER_AGENT. Hãy cấu hình User-Agent có tên ứng dụng và email liên hệ hợp lệ theo SEC fair-access policy.";
 prior.updatedAt=new Date().toISOString();
 await writeFile(OUT,JSON.stringify(prior,null,2)+"\\n");
 console.warn("SEC refresh skipped: SEC_USER_AGENT secret is not configured.");
 process.exit(0);
}
if(!UA){
 const blocked={...prior,status:"blocked_missing_sec_user_agent",lastAttemptAt:new Date().toISOString(),provider:"SEC EDGAR submissions + Company Facts XBRL",refreshError:"Thiếu GitHub Actions secret SEC_USER_AGENT (tên ứng dụng + email liên hệ). Snapshot cũ được giữ nguyên; không có dữ liệu mới được giả lập.",coverage:{...(prior.coverage||{}),targetCompanies:focus.items.filter(x=>x.kind==="investment"&&x.type==="stock").length,companiesRetrieved:prior.companies?.length||0,filings:prior.events?.length||0,errors:[{error:"SEC_USER_AGENT secret is not configured"}],companyFactsAvailable:prior.companies?.filter(x=>x.factsStatus==="ok").length||0}};
 await writeFile(OUT,JSON.stringify(blocked,null,2)+"\\n");
 console.log("SEC refresh paused: configure repository Actions secret SEC_USER_AGENT to enable requests. Existing snapshot preserved.");
 process.exit(0);
}
const byTicker=new Map(Object.entries(CIKS));
const stocks=focus.items.filter(x=>x.kind==="investment"&&x.type==="stock");
const companies=[],events=[],errors=[];
for(const asset of stocks){
 const ticker=asset.ticker||asset.symbol.split(":").pop(),cik=byTicker.get(ticker.toUpperCase());
 if(!cik){errors.push({ticker,error:"Ticker not found in SEC company_tickers"});continue;}
 try{
  await sleep(PAUSE);
  const sub=await json("https://data.sec.gov/submissions/CIK"+cik+".json");
  const recent=sub.filings?.recent||{},forms=recent.form||[],accessions=recent.accessionNumber||[],dates=recent.filingDate||[],reports=recent.reportDate||[],docs=recent.primaryDocument||[];
  const rows=[];
  for(let i=0;i<forms.length;i++){
   if(!["8-K","10-Q","10-K","4","20-F","6-K"].includes(forms[i]))continue;
   const filed=dates[i]||"";
   if(filed<new Date(Date.now()-150*86400000).toISOString().slice(0,10))continue;
   const accession=accessions[i]||"";
   rows.push({ticker,name:asset.name,cik,form:forms[i],filingDate:filed,reportDate:reports[i]||null,accession,document:docs[i]||null,url:"https://www.sec.gov/Archives/edgar/data/"+String(Number(cik))+"/"+accession.replace(/-/g,"")+"/"+encodeURIComponent(docs[i]||""),kind:forms[i]==="4"?"insider_filing":forms[i]==="8-K"?"material_company_update":"financial_report",source:"SEC EDGAR",status:"filing_detected_not_interpreted"});
  }
  await sleep(PAUSE);
  let facts=null,factError=null;
  try{facts=await json("https://data.sec.gov/api/xbrl/companyfacts/CIK"+cik+".json")}catch(e){factError=String(e)}
  const gaap=facts?.facts||{};
  const metrics={
   revenue:latestFact(gaap,["RevenueFromContractWithCustomerExcludingAssessedTax","Revenues","SalesRevenueNet"]),
   capex:latestFact(gaap,["PaymentsToAcquirePropertyPlantAndEquipment","PaymentsToAcquireProductiveAssets"]),
   operatingCashFlow:latestFact(gaap,["NetCashProvidedByUsedInOperatingActivities"]),
   researchAndDevelopment:latestFact(gaap,["ResearchAndDevelopmentExpense"]),
   cash:latestFact(gaap,["CashAndCashEquivalentsAtCarryingValue","CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"]),
   longTermDebt:latestFact(gaap,["LongTermDebtCurrent","LongTermDebtNoncurrent","LongTermDebtAndFinanceLeaseObligationsCurrent","LongTermDebtAndFinanceLeaseObligationsNoncurrent"])
  };
  companies.push({ticker,name:asset.name,cik,exchange:asset.symbol.split(":")[0],companyName:sub.name||asset.name,latestFiled:rows[0]?.filingDate||null,filingCount:rows.length,metrics,factsStatus:facts?"ok":"unavailable",factsError:factError});
  events.push(...rows);
  console.log("OK",ticker,"filings",rows.length,"facts",facts?"ok":"unavailable");
 }catch(e){errors.push({ticker,error:String(e)});console.error("WARN",ticker,String(e))}
}
events.sort((a,b)=>b.filingDate.localeCompare(a.filingDate));
const base=prior.lanes?.length?prior:{
 schemaVersion:1,title:"Capital Flow Intelligence",signalFramework:["NARRATIVE","COMMITMENT","ACTION","OUTCOME"],
 lanes:[
  {id:"company-filings",name:"SEC company filings",status:"pipeline_on_merge",frequency:"Trong ngày / mỗi ngày",lag:"Theo thời điểm công bố hồ sơ",what:"8-K, 10-Q, 10-K và Form 4 của 20 doanh nghiệp trong Focus Universe.",interpretation:"Form 4 là hồ sơ giao dịch nội bộ cần đọc mã giao dịch, loại quyền sở hữu và footnote; filing alert không tự động đồng nghĩa insider mua/bán.",url:"https://www.sec.gov/edgar/search/",source:"SEC EDGAR"},
  {id:"company-fundamentals",name:"CAPEX · R&D · Cash flow",status:"pipeline_on_merge",frequency:"Theo kỳ báo cáo",lag:"Theo lịch nộp 10-Q / 10-K",what:"SEC Company Facts XBRL: doanh thu, chi đầu tư tài sản, dòng tiền hoạt động, R&D và nợ khi công ty công bố taxonomy tương ứng.",interpretation:"Giữ nguyên kỳ báo cáo và tag nguồn; không tự coi số YTD là số quý hoặc so sánh các tag không đồng nhất.",url:"https://www.sec.gov/search-filings/edgar-application-programming-interfaces",source:"SEC Company Facts"},
  {id:"institutional-13f",name:"13F · Institutional holdings",status:"quarterly_dataset_catalog",frequency:"Hàng quý",lag:"Trễ tối đa khoảng 45 ngày sau cuối quý; không phải dữ liệu giao dịch realtime",what:"Dữ liệu holdings do các nhà quản lý đầu tư tổ chức báo cáo; dùng để đọc thay đổi sở hữu giữa các kỳ.",interpretation:"13F là ảnh chụp vị thế được báo cáo, có độ trễ; không cho biết đầy đủ short, hedges, thời điểm mua hay ý định của quỹ.",url:"https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets",source:"SEC Form 13F datasets"},
  {id:"etf-flows",name:"ETF · fund flows",status:"provider_selection_required",frequency:"Hàng ngày / theo nhà phát hành",lag:"Phụ thuộc issuer/provider",what:"Cần NAV, shares outstanding, creations/redemptions và holdings theo từng ETF liên quan tới các ngành trong Focus Universe.",interpretation:"Thay đổi AUM do giá tăng không đồng nghĩa có dòng tiền vào; chỉ tính flow khi tách được hiệu ứng giá và tạo/rút chứng chỉ.",url:"https://www.sec.gov/edgar/search/",source:"Issuer factsheets + N-PORT/SEC"},
  {id:"macro-positioning",name:"CFTC COT · positioning",status:"public_weekly_source",frequency:"Hàng tuần",lag:"Vị thế thứ Ba, thường công bố thứ Sáu",what:"Bối cảnh positioning của nhóm trader trong futures; hữu ích với lãi suất, USD, năng lượng và kim loại.",interpretation:"Phân loại trader theo mục đích kinh doanh khai báo; không xác định được lý do cụ thể của từng vị thế.",url:"https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm",source:"CFTC COT"},
  {id:"macro-liquidity",name:"Fed · FRED · macro liquidity",status:"existing_pipeline",frequency:"Theo tần suất từng chuỗi",lag:"Ngày / tuần / tháng tùy chuỗi",what:"Kết nối với Global Credit OS hiện có: lợi suất, credit spreads, thanh khoản, reverse repo, dự trữ ngân hàng và điều kiện tín dụng.",interpretation:"Không gộp chuỗi ngày, tuần, tháng thành cùng tần suất; hiển thị ngày quan sát cuối của từng chuỗi.",url:"https://fred.stlouisfed.org/docs/api/fred/",source:"FRED / Federal Reserve"}
 ],
 actorLens:[
  {actor:"Federal Reserve & central banks",goal:"Ổn định giá cả, việc làm và điều kiện thanh khoản",watch:"Lãi suất, bảng cân đối, dự trữ, repo, credit conditions",question:"Thanh khoản đang nới hay bị hút khỏi hệ thống?"},
  {actor:"US government & regulators",goal:"An ninh chuỗi cung ứng, năng lực công nghiệp và vị thế công nghệ",watch:"Ngân sách, trợ cấp, export controls, procurement, permits",question:"Nhà nước đang ưu tiên ngành/công nghệ nào và bằng công cụ gì?"},
  {actor:"Institutional funds",goal:"Phân bổ vốn theo lợi suất/rủi ro và mandate",watch:"13F, N-PORT, ETF creations/redemptions, concentration",question:"Tỷ trọng thay đổi có lặp lại qua nhiều kỳ hay chỉ là nhiễu?"},
  {actor:"Corporations",goal:"Mở rộng năng lực, bảo vệ biên lợi nhuận và vị thế cạnh tranh",watch:"CAPEX, R&D, backlog, RPO, hiring, supply agreements",question:"Lời nói đã chuyển thành hợp đồng, tài sản và dòng tiền chưa?"},
  {actor:"Strategic suppliers & customers",goal:"Đảm bảo công suất, nguồn cung và đầu ra",watch:"Long-term contracts, customer concentration, lead times",question:"Ai đang khóa công suất và ai đang trả tiền cho công suất đó?"}
 ]
};
base.schemaVersion=1;base.generatedAt=new Date().toISOString();base.updatedAt=base.generatedAt;base.provider="SEC EDGAR submissions + Company Facts XBRL";
base.status=companies.length===stocks.length?"ok":companies.length?"partial":"unavailable";
base.coverage={targetCompanies:stocks.length,companiesRetrieved:companies.length,filings:events.length,errors,companyFactsAvailable:companies.filter(x=>x.factsStatus==="ok").length};
base.companies=companies;base.events=events.slice(0,250);base.signals=[];
base.disclaimer="SEC filing feed là bằng chứng công bố, không phải giao dịch realtime. Company Facts có thể thiếu tag hoặc kỳ; các giá trị giữ nguyên tag, form và ngày kỳ. Không suy luận ý đồ hoặc dòng tiền ETF từ một filing.";
if(!companies.length)throw new Error("SEC refresh returned zero companies; refusing to overwrite snapshot");
await mkdir(dirname(OUT),{recursive:true});
await writeFile(OUT,JSON.stringify(base,null,2)+"\n");
console.log("Wrote",OUT,companies.length+"/"+stocks.length,"companies",events.length,"filings");
