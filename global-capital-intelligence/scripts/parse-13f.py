#!/usr/bin/env python3
import csv, json, re, sys, zipfile
from datetime import datetime
from collections import defaultdict

ALIASES = {
"NVDA": ["NVIDIA CORP","NVIDIA CORPORATION"],
"AMD": ["ADVANCED MICRO DEVICES INC"],
"TSM": ["TAIWAN SEMICONDUCTOR MFG CO LTD","TAIWAN SEMICONDUCTOR MANUFACTURING CO LTD","TAIWAN SEMICONDUCTOR-SP ADR"],
"ASML": ["ASML HOLDING NV","ASML HOLDING N V"],
"MU": ["MICRON TECHNOLOGY INC"],
"KLAC": ["KLA CORP","KLA CORPORATION","KLA-TENCOR CORP"],
"AMAT": ["APPLIED MATERIALS INC"],
"LRCX": ["LAM RESEARCH CORP"],
"MSFT": ["MICROSOFT CORP"],
"AMZN": ["AMAZON COM INC","AMAZON.COM INC"],
"AAPL": ["APPLE INC"],
"IBM": ["INTERNATIONAL BUSINESS MACHINES CORP"],
"IONQ": ["IONQ INC"],
"CEG": ["CONSTELLATION ENERGY CORP"],
"VST": ["VISTRA CORP"],
"GEV": ["GE VERNOVA INC"],
"PLTR": ["PALANTIR TECHNOLOGIES INC"],
"CRWD": ["CROWDSTRIKE HOLDINGS INC"],
"PANW": ["PALO ALTO NETWORKS INC"],
"MP": ["MP MATERIALS CORP"]
}
NAMES={"NVDA":"NVIDIA","AMD":"AMD","TSM":"TSMC","ASML":"ASML","MU":"Micron","KLAC":"KLA","AMAT":"Applied Materials","LRCX":"Lam Research","MSFT":"Microsoft","AMZN":"Amazon","AAPL":"Apple","IBM":"IBM","IONQ":"IonQ","CEG":"Constellation Energy","VST":"Vistra","GEV":"GE Vernova","PLTR":"Palantir","CRWD":"CrowdStrike","PANW":"Palo Alto Networks","MP":"MP Materials"}
ALIAS_TO_TICKER={re.sub(r"[^A-Z0-9]","",a.upper()):t for t,arr in ALIASES.items() for a in arr}

def rows(zf, table):
    matches=[n for n in zf.namelist() if n.split("/")[-1].upper().startswith(table.upper()) and n.lower().endswith((".tsv",".txt",".csv"))]
    if not matches: raise ValueError("Missing "+table+" table in "+str(zf.filename))
    name=matches[0]
    with zf.open(name) as f:
        wrapper=(line.decode("utf-8-sig") for line in f)
        return list(csv.DictReader(wrapper,delimiter="\t"))

def date_key(s):
    s=(s or "").strip()
    for fmt in ("%d-%b-%Y","%Y-%m-%d","%m/%d/%Y"):
        try:return datetime.strptime(s,fmt).date().isoformat()
        except ValueError:pass
    return s

def parse_zip(path):
    with zipfile.ZipFile(path) as zf:
        submissions={r["ACCESSION_NUMBER"]:r for r in rows(zf,"SUBMISSION")}
        covers={r["ACCESSION_NUMBER"]:r for r in rows(zf,"COVERPAGE")}
        infos=rows(zf,"INFOTABLE")
    by_accession=defaultdict(list)
    for row in infos: by_accession[row["ACCESSION_NUMBER"]].append(row)
    reports=defaultdict(list)
    for acc,sub in submissions.items():
        form=(sub.get("SUBMISSIONTYPE") or "").upper()
        if form not in ("13F-HR","13F-HR/A"): continue
        cover=covers.get(acc,{})
        cik=(sub.get("CIK") or "").zfill(10)
        period=date_key(sub.get("PERIODOFREPORT"))
        filed=date_key(sub.get("FILING_DATE"))
        if not cik or not period: continue
        reports[(cik,period)].append({"acc":acc,"form":form,"filed":filed,"cover":cover,"rows":by_accession.get(acc,[])})
    return reports

def choose_filings(items):
    items=sorted(items,key=lambda x:(x["filed"],x["acc"]))
    rest=[x for x in items if (x["cover"].get("AMENDMENTTYPE") or "").strip().upper()=="RESTATEMENT"]
    if rest:
        base=rest[-1]
        later_new=[x for x in items if x["filed"]>base["filed"] and (x["cover"].get("AMENDMENTTYPE") or "").strip().upper() in ("NEW HOLDINGS","ADD NEW HOLDINGS")]
        return [base]+later_new
    initial=[x for x in items if x["form"]=="13F-HR"]
    additions=[x for x in items if (x["cover"].get("AMENDMENTTYPE") or "").strip().upper() in ("NEW HOLDINGS","ADD NEW HOLDINGS")]
    return ([initial[-1]] if initial else [items[-1]])+additions

def aggregate(reports, period):
    output={}
    for (cik,p),items in reports.items():
        if p!=period: continue
        selected=choose_filings(items)
        manager=selected[-1]["cover"].get("FILINGMANAGER_NAME") or selected[0]["cover"].get("FILINGMANAGER_NAME") or "Unknown manager"
        by_ticker=defaultdict(lambda:{"shares":0.0,"value":0.0,"rows":0,"cusips":set(),"accessions":[]})
        for filing in selected:
            for row in filing["rows"]:
                issuer=re.sub(r"[^A-Z0-9]","",(row.get("NAMEOFISSUER") or "").upper())
                ticker=ALIAS_TO_TICKER.get(issuer)
                if not ticker: continue
                if (row.get("PUTCALL") or "").strip(): continue
                if (row.get("SSHPRNAMTTYPE") or "").strip().upper()!="SH": continue
                try: shares=float((row.get("SSHPRNAMT") or "0").replace(",",""))
                except ValueError: continue
                try: value=float((row.get("VALUE") or "0").replace(",",""))
                except ValueError: value=0
                item=by_ticker[ticker];item["shares"]+=shares;item["value"]+=value;item["rows"]+=1
                if row.get("CUSIP"):item["cusips"].add(row["CUSIP"])
                item["accessions"].append(filing["acc"])
        if by_ticker:
            latest=selected[-1]; accession=latest["acc"].replace("-","")
        output[cik]={"managerName":manager,"positions":{t:{**v,"cusips":sorted(v["cusips"])} for t,v in by_ticker.items()},
                         "filingDate":max(x["filed"] for x in selected),"filingUrl":"https://www.sec.gov/Archives/edgar/data/"+str(int(cik))+"/"+accession+"/"}
    return output

SPLITS = [
    {"ticker":"KLAC","effectiveDate":"2026-06-12","ratio":10.0,
     "source":"https://www.sec.gov/Archives/edgar/data/319201/000119312526212093/d116682dex991.htm",
     "note":"KLA ten-for-one forward split; prior-quarter shares normalized to current-quarter basis."}
]

def split_factor(ticker, prior_period, current_period):
    factor=1.0
    applied=[]
    for action in SPLITS:
        if action["ticker"]==ticker and prior_period < action["effectiveDate"] <= current_period:
            factor*=action["ratio"]
            applied.append(action)
    return factor, applied

def main():
    if len(sys.argv)!=4: raise SystemExit("usage: parse-13f.py latest.zip prior.zip output.json")
    latest=parse_zip(sys.argv[1]);prior=parse_zip(sys.argv[2])
    periods=sorted({p for _,p in latest}|{p for _,p in prior})
    if len(periods)<2: raise ValueError("Need at least two distinct 13F report periods; found "+repr(periods))
    current,previous=periods[-1],periods[-2]
    now=aggregate(latest,current);old=aggregate(prior,previous)
    positions=[];covered=set();latest_filing=None;managers=set();adjustments=[]
    for cik,entry in now.items():
        managers.add(cik)
        old_entry=old.get(cik,{})
        tickers=sorted(set(entry["positions"])|set(old_entry.get("positions",{})))
        for ticker in tickers:
            pos=entry["positions"].get(ticker)
            prev=old_entry.get("positions",{}).get(ticker)
            current_shares=round(pos["shares"],4) if pos else 0.0
            current_value=round(pos["value"],2) if pos else 0.0
            prior_raw=round(prev["shares"],4) if prev else None
            factor,actions=split_factor(ticker,previous,current)
            prior_adjusted=round(prior_raw*factor,4) if prev else None
            if prev is None:
                delta=None;label="NO PRIOR COMPARABLE POSITION"
            else:
                delta=round(current_shares-prior_adjusted,4)
                label="EXITED_REPORTED_POSITION" if pos is None else ("INCREASED" if delta>0 else "REDUCED" if delta<0 else "UNCHANGED")
            for action in actions:
                if action not in adjustments: adjustments.append(action)
            positions.append({"managerCik":cik,"managerName":entry["managerName"],"ticker":ticker,"companyName":NAMES[ticker],
                "currentShares":current_shares,"priorShares":prior_adjusted,"priorSharesRaw":prior_raw,
                "shareAdjustmentFactor":factor,"corporateActionAdjustments":[{"effectiveDate":a["effectiveDate"],"ratio":a["ratio"],"source":a["source"],"note":a["note"]} for a in actions],
                "deltaShares":delta,"currentValueUsd":current_value,
                "priorValueUsd":round(prev["value"],2) if prev else None,
                "deltaValueUsd":round(current_value-prev["value"],2) if prev and pos else (round(-prev["value"],2) if prev and not pos else None),
                "changeLabel":label,"filingDate":entry["filingDate"],"filingUrl":entry["filingUrl"],
                "cusips":pos["cusips"] if pos else prev["cusips"],"matchedRows":pos["rows"] if pos else 0,
                "basis":"13F reported shares; options excluded; prior shares adjusted for disclosed splits"})
            covered.add(ticker)
            latest_filing=max(latest_filing or entry["filingDate"],entry["filingDate"])
    positions.sort(key=lambda x:(x["ticker"],-(abs(x["deltaShares"]) if x["deltaShares"] is not None else 0)))
    output={"schemaVersion":1,"provider":"SEC Form 13F Data Sets","sourceUrl":"https://www.sec.gov/data-research/sec-markets-data/form-13f-data-sets",
      "status":"ok","updatedAt":datetime.utcnow().isoformat(timespec="seconds")+"Z","currentPeriod":current,"priorPeriod":previous,
      "latestFilingDate":latest_filing,"managerCount":len(managers),"coverage":{"stockTickersTarget":20,"stockTickersCovered":len(covered),"reportCount":len(now)},
      "corporateActionAdjustments":adjustments,
      "tickers":[{"ticker":t,"name":NAMES[t]} for t in ALIASES],
      "positions":positions,
      "disclaimer":"SEC 13F is a delayed quarterly snapshot, not real-time transactions. Shares are compared separately from reported market value. Prior-quarter share counts are normalized for disclosed splits effective between report periods; see corporateActionAdjustments. A new report with no prior comparable holding is not labelled a new purchase. Exited reported positions are included as zero current shares when the manager filed in the current period. Options are excluded from common-share position changes; short positions, hedges and non-13F assets are not fully shown. Amendments and filer aliases may still require review against the original filing."}
    with open(sys.argv[3],"w",encoding="utf-8") as f:json.dump(output,f,ensure_ascii=False,indent=2);f.write("\n")

if __name__=="__main__":main()
