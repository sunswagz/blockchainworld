import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createWriteStream } from "node:fs";
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const OUT=resolve(ROOT,"assets/data/13f-holdings.json");
const UA=String(process.env.SEC_USER_AGENT||"").trim();
const prior=JSON.parse(await readFile(OUT,"utf8").catch(()=>"{\"schemaVersion\":1,\"positions\":[]}"));
if(!UA){prior.status="awaiting_sec_user_agent";prior.lastAttemptAt=new Date().toISOString();prior.lastError="Thiếu GitHub Secret SEC_USER_AGENT. 13F download chưa chạy.";await writeFile(OUT,JSON.stringify(prior,null,2)+"\n");console.log("13F refresh skipped: SEC_USER_AGENT missing.");process.exit(0)}
const headers={"user-agent":UA,"accept":"text/html,application/zip,application/octet-stream"};
const page=await fetch("https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets",{headers,signal:AbortSignal.timeout(30000)});
if(!page.ok)throw new Error("SEC 13F index HTTP "+page.status);
const html=await page.text();
const urls=[...html.matchAll(/href=["']([^"']+_form13f\.zip)["']/gi)].map(m=>new URL(m[1],"https://www.sec.gov").href);
const unique=[...new Set(urls)].filter(x=>x.includes("form-13f-data-sets"));
if(unique.length<2)throw new Error("SEC 13F index did not expose two downloadable quarterly datasets");
const dir=await mkdtemp(join(tmpdir(),"capital-os-13f-"));
try{
 const files=[];
 for(let i=0;i<2;i++){
  const r=await fetch(unique[i],{headers,signal:AbortSignal.timeout(180000)});
  if(!r.ok)throw new Error("SEC 13F ZIP HTTP "+r.status+" "+unique[i]);
  const path=join(dir,"period-"+i+".zip");
  await pipeline(Readable.fromWeb(r.body),createWriteStream(path));
  files.push(path);
 }
 const out=join(dir,"13f-holdings.json");
 const run=spawnSync("python3",[resolve(ROOT,"scripts/parse-13f.py"),files[0],files[1],out],{encoding:"utf8",timeout:240000,maxBuffer:20*1024*1024});
 if(run.status!==0)throw new Error("13F parser failed: "+(run.stderr||run.stdout||"unknown error"));
 const parsed=JSON.parse(await readFile(out,"utf8"));
 if(parsed.status!=="ok"||!parsed.currentPeriod||!parsed.priorPeriod)throw new Error("13F parser returned incomplete snapshot");
 await writeFile(OUT,JSON.stringify({...parsed,sourceDatasets:unique.slice(0,2)},null,2)+"\n");
 console.log("13F refresh",parsed.currentPeriod,"vs",parsed.priorPeriod,"positions",parsed.positions.length);
}finally{await rm(dir,{recursive:true,force:true})}
