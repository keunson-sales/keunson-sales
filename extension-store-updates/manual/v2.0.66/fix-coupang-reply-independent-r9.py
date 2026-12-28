"""R9 independent device-authenticated replies, cumulative with R8, on R7/R8 baseline."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT=Path(r"C:\KeunsonExtension")
HOME=Path(os.environ["LOCALAPPDATA"])/"KeunsonExtensionAuto"
V3_PROFILE=Path(os.environ["LOCALAPPDATA"])/"KeunsonUnifiedV3"/"profiles"/"chromium"
NAME="review/coupang.js"
WORKER="store/mobile-worker-v246.js"
LIFE="store-lifecycle-v246.js"
MARKER="KS_CP_REPLY_PARTIAL_R8"
WORKER_MARKER="KS_CP_REPLY_PARTIAL_WORKER_R8"

def sha(b):return hashlib.sha256(b).hexdigest()

def one(s,a,b):
    if s.count(a)!=1:raise RuntimeError("SOURCE_ANCHOR_MISMATCH: "+a[:90])
    return s.replace(a,b,1)

def patch(s):
    if MARKER in s:
        if s.count(MARKER)!=1 or "cpR7Active.scan" not in s:raise RuntimeError("R8_ADAPTER_MARKER_INVALID")
        return s
    if s.count("KS_CP_REPLY_ASYNC_ADAPTER_R7")!=1 or s.count("KS_CP_SHARED_PAGING_HOTFIX_5")!=1:raise RuntimeError("R7_ADAPTER_REQUIRED")
    s=one(s,"async function cpReplyPreflight(items,exact,guard){\n const wanted=new Map(items.map(r=>[r.id,r])),found=new Set(),seen=new Set();\n let pages=0;\n for(let i=0;i<30&&found.size<wanted.size;i++){\n  guard();const p=cpReplySnapshot();pages++;await cpR7Progress('PREFLIGHT_SCAN',p.page);\n  if(seen.has(p.key))throw Error('REPLY_PAGINATION_NO_PROGRESS');seen.add(p.key);\n  for(const row of rows()){\n   const item=parse(row),r=wanted.get(item.review_key);if(!r)continue;\n   if(found.has(r.id))throw Error('REPLY_PREFLIGHT_DUPLICATE_TARGET');\n   if(!exact(item,r)&&!item.reply_available)throw Error('REPLY_PREFLIGHT_REPLY_CONFLICT');\n   found.add(r.id);\n  }\n  if(found.size===wanted.size)break;\n  if(!await cpReplyNextPage(guard))break;\n }\n if(found.size!==wanted.size)throw Error('REPLY_PREFLIGHT_TARGET_NOT_FOUND');\n return pages;\n}","// KS_CP_REPLY_PARTIAL_R8\nasync function cpReplyPreflight(items,exact,guard){\n const wanted=new Map(items.map(r=>[r.id,r])),found=new Set(),seen=new Set();\n let pages=0,lastPage=0,complete=false,end='SCAN_INCOMPLETE';\n const save=()=>{\n  const scan={found_ids:[...found],missing_ids:[...wanted.keys()].filter(id=>!found.has(id)),pages,last_page:lastPage,complete,end};\n  if(cpR7Active)cpR7Active.scan=scan;\n  return scan;\n };\n save();\n for(let i=0;i<30&&found.size<wanted.size;i++){\n  guard();const p=cpReplySnapshot();pages++;lastPage=p.page;save();await cpR7Progress('PREFLIGHT_SCAN',p.page);\n  if(seen.has(p.key))throw Error('REPLY_PAGINATION_NO_PROGRESS');seen.add(p.key);\n  for(const row of rows()){\n   const item=parse(row),r=wanted.get(item.review_key);if(!r)continue;\n   if(found.has(r.id))throw Error('REPLY_PREFLIGHT_DUPLICATE_TARGET');\n   if(!exact(item,r)&&!item.reply_available)throw Error('REPLY_PREFLIGHT_REPLY_CONFLICT');\n   found.add(r.id);save();\n  }\n  if(found.size===wanted.size){complete=true;end='ALL_FOUND';break;}\n  if(!await cpReplyNextPage(guard)){complete=true;end='PORTAL_END';break;}\n }\n if(!complete)end='SCAN_LIMIT';\n return save();\n}")
    s=one(s,"phase='PREFLIGHT_SCAN';const pages=await cpReplyPreflight(items,exact,guard);","phase='PREFLIGHT_SCAN';const scan=await cpReplyPreflight(items,exact,guard);const pages=scan.pages;"+ "if(!scan.complete)throw Error('REPLY_PREFLIGHT_SCAN_LIMIT');"+ "if(scan.found_ids.length===0)return {verified,phase:'TARGET_NOT_FOUND',clicked,confirmedClicks,page:active()||0};"+ "for(const id of scan.missing_ids)pending.delete(id);")
    s=one(s,'phase:pending.size?"TARGET_NOT_FOUND":"DONE",clicked,confirmedClicks,page:active()||0','phase:(pending.size||scan.missing_ids.length)?"TARGET_NOT_FOUND":"DONE",clicked,confirmedClicks,page:active()||0')
    s=one(s,"catch{response={verified:[],phase:'R7_ADAPTER_INTERRUPTED'};}","catch{response={verified:[],phase:'R7_ADAPTER_INTERRUPTED'};}\n  if(r.scan)response={...response,scan:r.scan};")
    return s

def patch_worker(s):
    if WORKER_MARKER in s:
        if s.count(WORKER_MARKER)!=1 or "PARTIAL_VERIFIED_TARGET_NOT_FOUND" not in s:raise RuntimeError("R8_WORKER_MARKER_INVALID")
        return s
    if s.count("KS_CP_REPLY_DURABLE_R7")!=1:raise RuntimeError("R7_WORKER_REQUIRED")
    s=one(s," if(zero)result.code='ZERO_CLICK_PREFLIGHT_FAILURE';\n return {state:zero?'failed':state,result,safe:zero,verified:v};","// KS_CP_REPLY_PARTIAL_WORKER_R8\n const scan=response.scan;\n let safeMissing=false;\n if(scan&&Array.isArray(scan.found_ids)&&Array.isArray(scan.missing_ids)){\n  const ids=j.items.map(x=>x.id), all=[...scan.found_ids,...scan.missing_ids];\n  if(all.length!==ids.length||new Set(all).size!==ids.length||all.some(id=>!ids.includes(id)))throw Error('REPLY_RESPONSE_UNVERIFIED');\n  if(!Number.isInteger(scan.pages)||scan.pages<0||scan.pages>30||!Number.isInteger(scan.last_page)||scan.last_page<0||scan.last_page>30||!['SCAN_INCOMPLETE','ALL_FOUND','PORTAL_END','SCAN_LIMIT'].includes(scan.end)||typeof scan.complete!=='boolean')throw Error('REPLY_RESPONSE_UNVERIFIED');\n  result.scan=scan;\n  result.unverified_ids=ids.filter(id=>!result.verified_ids.includes(id));\n  safeMissing=state==='uncertain'&&phase==='TARGET_NOT_FOUND'&&(!reason||reason==='REPLY_PREFLIGHT_TARGET_NOT_FOUND')&&scan.complete&&scan.end==='PORTAL_END'&&scan.missing_ids.length>0&&Number.isInteger(result.clicked)&&result.clicked===result.confirmed_clicks&&result.confirmed_clicks<=v.length&&scan.found_ids.length===v.length&&v.every(x=>scan.found_ids.includes(x.id));\n }\n if(zero)result.code='ZERO_CLICK_PREFLIGHT_FAILURE';\n if(safeMissing)result.code=v.length?'PARTIAL_VERIFIED_TARGET_NOT_FOUND':'TARGET_NOT_FOUND_NO_SUBMIT';\n return {state:zero||safeMissing?'failed':state,result,safe:zero||safeMissing,verified:v};")
    return one(s,"snapshot.reply_build='R7';","snapshot.reply_build='R8';")

def patch_life(s):
    if s.count("if(op==='runningReview')")!=1 or s.count("if(op==='reviewState')")!=1 or "REPLY_DB_CONFLICT" not in s:raise RuntimeError("R7_LIFECYCLE_REQUIRED")
    return s

SELFTEST="// KS_CP_REPLY_PARTIAL_R8\nasync function cpReplyPreflight(items,exact,guard){\n const wanted=new Map(items.map(r=>[r.id,r])),found=new Set(),seen=new Set();\n let pages=0,lastPage=0,complete=false,end='SCAN_INCOMPLETE';\n const save=()=>{\n  const scan={found_ids:[...found],missing_ids:[...wanted.keys()].filter(id=>!found.has(id)),pages,last_page:lastPage,complete,end};\n  if(cpR7Active)cpR7Active.scan=scan;\n  return scan;\n };\n save();\n for(let i=0;i<30&&found.size<wanted.size;i++){\n  guard();const p=cpReplySnapshot();pages++;lastPage=p.page;save();await cpR7Progress('PREFLIGHT_SCAN',p.page);\n  if(seen.has(p.key))throw Error('REPLY_PAGINATION_NO_PROGRESS');seen.add(p.key);\n  for(const row of rows()){\n   const item=parse(row),r=wanted.get(item.review_key);if(!r)continue;\n   if(found.has(r.id))throw Error('REPLY_PREFLIGHT_DUPLICATE_TARGET');\n   if(!exact(item,r)&&!item.reply_available)throw Error('REPLY_PREFLIGHT_REPLY_CONFLICT');\n   found.add(r.id);save();\n  }\n  if(found.size===wanted.size){complete=true;end='ALL_FOUND';break;}\n  if(!await cpReplyNextPage(guard)){complete=true;end='PORTAL_END';break;}\n }\n if(!complete)end='SCAN_LIMIT';\n return save();\n}\nfunction ksR7Result(r,response){\n const j=r.job,v=response?.verified;\n if(!Array.isArray(v)||v.length>j.items.length||new Set(v.map(x=>x.id)).size!==v.length||v.some(x=>!j.items.some(y=>y.id===x.id&&y.text===x.text)))throw Error('REPLY_RESPONSE_UNVERIFIED');\n const state=v.length===j.items.length?'done':'uncertain';\n const result={code:state==='done'?'REPLIES_DB_VERIFIED':'PARTIAL_OR_UNCONFIRMED_DO_NOT_RETRY',count:v.length,requested:j.items.length,verified_ids:v.map(x=>x.id)};\n const phase=String(response.phase||''),reason=String(response.error||'');\n if(/^[A-Z_]{1,48}$/.test(phase))result.phase=phase;\n if(/^REPLY_[A-Z_]{1,64}$/.test(reason))result.failure_code=reason;\n if(Number.isInteger(response.page)&&response.page>=0&&response.page<=30)result.page=response.page;\n if(Number.isInteger(response.clicked)&&response.clicked>=0&&response.clicked<=j.items.length)result.clicked=response.clicked;\n if(Number.isInteger(response.confirmedClicks)&&response.confirmedClicks>=0&&response.confirmedClicks<=response.clicked)result.confirmed_clicks=response.confirmedClicks;\n const zero=state==='uncertain'&&v.length===0&&result.clicked===0&&result.confirmed_clicks===0&&['PREFLIGHT_SCAN','PREFLIGHT_RESET'].includes(phase)&&/^REPLY_PAGE_LOADING_[A-Z_]+$/.test(result.failure_code||'');\n// KS_CP_REPLY_PARTIAL_WORKER_R8\n const scan=response.scan;\n let safeMissing=false;\n if(scan&&Array.isArray(scan.found_ids)&&Array.isArray(scan.missing_ids)){\n  const ids=j.items.map(x=>x.id), all=[...scan.found_ids,...scan.missing_ids];\n  if(all.length!==ids.length||new Set(all).size!==ids.length||all.some(id=>!ids.includes(id)))throw Error('REPLY_RESPONSE_UNVERIFIED');\n  if(!Number.isInteger(scan.pages)||scan.pages<0||scan.pages>30||!Number.isInteger(scan.last_page)||scan.last_page<0||scan.last_page>30||!['SCAN_INCOMPLETE','ALL_FOUND','PORTAL_END','SCAN_LIMIT'].includes(scan.end)||typeof scan.complete!=='boolean')throw Error('REPLY_RESPONSE_UNVERIFIED');\n  result.scan=scan;\n  result.unverified_ids=ids.filter(id=>!result.verified_ids.includes(id));\n  safeMissing=state==='uncertain'&&phase==='TARGET_NOT_FOUND'&&(!reason||reason==='REPLY_PREFLIGHT_TARGET_NOT_FOUND')&&scan.complete&&scan.end==='PORTAL_END'&&scan.missing_ids.length>0&&Number.isInteger(result.clicked)&&result.clicked===result.confirmed_clicks&&result.confirmed_clicks<=v.length&&scan.found_ids.length===v.length&&v.every(x=>scan.found_ids.includes(x.id));\n }\n if(zero)result.code='ZERO_CLICK_PREFLIGHT_FAILURE';\n if(safeMissing)result.code=v.length?'PARTIAL_VERIFIED_TARGET_NOT_FOUND':'TARGET_NOT_FOUND_NO_SUBMIT';\n return {state:zero||safeMissing?'failed':state,result,safe:zero||safeMissing,verified:v};\n}\n\n\nconst assert=(x,m)=>{if(!x)throw Error(m)};\nconst items=Array.from({length:20},(_,i)=>({id:'review-'+i,text:'approved-'+i}));\nlet cpR7Active={}, cursor=0, data=[];\nconst rows=()=>data[cursor],parse=x=>x;\nconst cpReplySnapshot=()=>({page:cursor+1,key:'page-'+cursor});\nconst cpR7Progress=async()=>{};\nconst cpReplyNextPage=async()=>cursor+1<data.length?(cursor++,true):false;\nconst exact=()=>false,guard=()=>{};\nconst setup=(n)=>{cursor=0;cpR7Active={};data=[];for(let i=0;i<n;i+=5)data.push(items.slice(i,Math.min(i+5,n)).map(x=>({review_key:x.id,reply_available:true})));if(!data.length)data=[[]];};\n(async()=>{\n setup(19);let scan=await cpReplyPreflight(items,exact,guard);\n assert(scan.found_ids.length===19&&scan.missing_ids[0]===items[19].id&&scan.end==='PORTAL_END','19 of 20');\n const pending=new Map(items.map(x=>[x.id,x]));for(const id of scan.missing_ids)pending.delete(id);assert(pending.size===19,'filter missing');\n const res=ksR7Result({job:{items}},{verified:items.slice(0,19),phase:'TARGET_NOT_FOUND',clicked:19,confirmedClicks:19,page:1,scan});\n assert(res.safe&&res.state==='failed'&&res.result.count===19&&res.result.code==='PARTIAL_VERIFIED_TARGET_NOT_FOUND','partial final');\n assert(!ksR7Result({job:{items}},{verified:items.slice(0,18),phase:'TARGET_NOT_FOUND',clicked:19,confirmedClicks:18,page:1,scan}).safe,'unknown click stop');\n setup(20);scan=await cpReplyPreflight(items,exact,guard);\n assert(scan.end==='ALL_FOUND'&&scan.missing_ids.length===0,'all found');\n assert(ksR7Result({job:{items}},{verified:items,phase:'DONE',clicked:20,confirmedClicks:20,page:1,scan}).state==='done','all verified');\n setup(0);scan=await cpReplyPreflight(items,exact,guard);\n assert(scan.missing_ids.length===20&&scan.complete,'none found');\n assert(ksR7Result({job:{items}},{verified:[],phase:'TARGET_NOT_FOUND',clicked:0,confirmedClicks:0,page:1,scan}).safe,'zero click');\n setup(1);data[0][0].reply_available=false;let stopped=false;try{await cpReplyPreflight(items,exact,guard)}catch(e){stopped=e.message==='REPLY_PREFLIGHT_REPLY_CONFLICT'}assert(stopped,'conflict stops');\n setup(1);data.push(data[0]);stopped=false;try{await cpReplyPreflight(items,exact,guard)}catch(e){stopped=e.message==='REPLY_PREFLIGHT_DUPLICATE_TARGET'}assert(stopped,'duplicate stops');\n console.log('R8_FIXTURE_TESTS_PASSED');\n})().catch(e=>{console.error(e);process.exitCode=1;});"

# R9 builds on R8; existing R7/R8 installation can be upgraded in one pass.
patch_worker_r8=patch_worker
patch_life_r8=patch_life
def patch_worker(s):
    s=patch_worker_r8(s)
    if "KS_CP_REPLY_DEVICE_WORKER_R9" in s:
        if s.count("KS_CP_REPLY_DEVICE_WORKER_R9")!=1 or "ksV2OwnerReady(dash)" in s or "snapshot.reply_build='R9'" not in s:raise RuntimeError("R9_WORKER_MARKER_INVALID")
        return s
    if s.count("ksV2OwnerReady(dash)")!=3:raise RuntimeError("R9_DASHBOARD_ANCHOR_MISMATCH")
    s=s.replace("ksV2OwnerReady(dash)","ksV2Credential(cfg.device)")
    return one(s,"snapshot.reply_build='R8';","// KS_CP_REPLY_DEVICE_WORKER_R9\n snapshot.reply_build='R9';snapshot.reply_transport='device';")
def patch_life(s):
    s=patch_life_r8(s)
    if "KS_CP_REPLY_DEVICE_R9" in s:
        if s.count("KS_CP_REPLY_DEVICE_R9")!=1 or s.count("// KS_CP_REPLY_DEVICE_R9\nasync function ksStoreCall(tab,op,input){\n if(op==='adSave')return ksV2Persist(input.device,op,{snapshot:input.snapshot});\n if(['claimReview','runningReview','verifyReviewJob','reviewState','reviewResult','finishReview'].includes(op))return ksV2Call(input.device,op,input);\n throw Error('UNSUPPORTED_STORE_OPERATION');\n}")!=1:raise RuntimeError("R9_ROUTE_MARKER_INVALID")
        return s
    return one(s,"async function ksStoreCall(tab,op,input){if(op==='adSave')return ksV2Persist(input.device,op,{snapshot:input.snapshot});const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:ksStorePage,args:[op,input]});if(r?.length!==1||r[0].result===undefined)throw Error('NO_PAGE_RESPONSE');return r[0].result;}","// KS_CP_REPLY_DEVICE_R9\nasync function ksStoreCall(tab,op,input){\n if(op==='adSave')return ksV2Persist(input.device,op,{snapshot:input.snapshot});\n if(['claimReview','runningReview','verifyReviewJob','reviewState','reviewResult','finishReview'].includes(op))return ksV2Call(input.device,op,input);\n throw Error('UNSUPPORTED_STORE_OPERATION');\n}")
R9_TEST="// KS_CP_REPLY_DEVICE_R9\nasync function ksStoreCall(tab,op,input){\n if(op==='adSave')return ksV2Persist(input.device,op,{snapshot:input.snapshot});\n if(['claimReview','runningReview','verifyReviewJob','reviewState','reviewResult','finishReview'].includes(op))return ksV2Call(input.device,op,input);\n throw Error('UNSUPPORTED_STORE_OPERATION');\n}\n(async()=>{\n const calls=[];globalThis.ksV2Call=async(...a)=>{calls.push(a);return true;};\n globalThis.ksV2Persist=async(...a)=>{calls.push(a);return true;};\n for(const op of ['claimReview','runningReview','verifyReviewJob','reviewState','reviewResult','finishReview']){\n  const input={device:'test-device',job:{request_id:'fixture'}};\n  if(!await ksStoreCall(null,op,input)||calls.at(-1)[1]!==op||calls.at(-1)[0]!==input.device)throw Error('R9_ROUTE_TEST');\n }\n await ksStoreCall(null,'adSave',{device:'test-device',snapshot:{}});\n if(calls.at(-1)[1]!=='adSave')throw Error('R9_AD_ROUTE_TEST');\n let stopped=false;try{await ksStoreCall(null,'unsupported',{device:'test-device'});}catch(e){stopped=e.message==='UNSUPPORTED_STORE_OPERATION';}\n if(!stopped)throw Error('R9_ROUTE_SCOPE_TEST');\n console.log('R9_DIRECT_ROUTE_TESTS_PASSED');\n})().catch(e=>{console.error(e);process.exitCode=1;});"


def v2_closed():
    cmd="$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $p=@(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine); ConvertTo-Json -InputObject $p -Compress"
    r=subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",cmd],capture_output=True,timeout=20,creationflags=0x08000000)
    if r.returncode or not r.stdout.strip():return False
    rows=json.loads(r.stdout.decode("utf-8-sig"))
    if not isinstance(rows,list):return False
    if not rows:return True
    by={x["ProcessId"]:x for x in rows};roots=set()
    for x in rows:
        c=x.get("CommandLine") or ""
        if not c:return False
        if "--type=" not in c:
            m=re.search(r'(?:^|\s)"?--user-data-dir=(?:"([^"]+)"|([^"\s]+))"?',c,re.I)
            if not m or os.path.normcase(os.path.abspath(m.group(1) or m.group(2)))!=os.path.normcase(str(V3_PROFILE)):return False
            roots.add(x["ProcessId"])
    for x in rows:
        pid=x["ProcessId"];seen=set()
        while pid not in roots:
            if pid in seen or pid not in by:return False
            seen.add(pid);pid=by[pid]["ParentProcessId"]
    return bool(roots)

def atomic(path,raw):
    fd,tmp=tempfile.mkstemp(prefix=path.name+".",suffix=".tmp",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as f:f.write(raw);f.flush();os.fsync(f.fileno())
        os.replace(tmp,path)
    finally:Path(tmp).unlink(missing_ok=True)


def main():
    p=argparse.ArgumentParser();p.add_argument("--apply",action="store_true");args=p.parse_args()
    sys.path.insert(0,str(HOME));import updater as u
    if Path(u.__file__).resolve().parent!=HOME:raise RuntimeError("UPDATER_PATH_UNVERIFIED")
    with u.lock(HOME):
        sp=HOME/"state.json";raw_state=sp.read_bytes();state=json.loads(raw_state)
        if (state.get("generation"),state.get("version"))!=(66,"2.0.66") or Path(state["root"]).resolve()!=ROOT.resolve():raise RuntimeError("EXPECTED_V2_0_66")
        if (HOME/"transaction.json").exists() or (HOME/"pending.json").exists():raise RuntimeError("UPDATE_IN_PROGRESS")
        if json.loads((ROOT/"manifest.json").read_bytes())["version"]!="2.0.66":raise RuntimeError("MANIFEST_MISMATCH")
        u.verify_files(ROOT,state["files"])
        direct=(ROOT/"store/pc-report-v231.js").read_text(encoding="utf-8-sig")
        if "async function ksV2Credential(device)" not in direct or "async function ksV2Call(device,op,data={})" not in direct or "/rest/v1/rpc/ks_v2_coupang_device_v1" not in direct:raise RuntimeError("R9_DEVICE_CLIENT_UNVERIFIED")
        old={n:(ROOT/n).read_bytes() for n in (NAME,WORKER,LIFE)}
        if any(state["files"].get(n)!=sha(b) for n,b in old.items()):raise RuntimeError("SOURCE_HASH_MISMATCH")
        new={}
        for n,fn in ((NAME,patch),(WORKER,patch_worker),(LIFE,patch_life)):
            b=old[n]
            fixed=fn(b.decode("utf-8-sig"))
            if fn(fixed)!=fixed:raise RuntimeError("PATCH_IDEMPOTENCE_FAILED")
            new[n]=(b"\xef\xbb\xbf" if b.startswith(b"\xef\xbb\xbf") else b"")+fixed.encode("utf-8")
        if new==old:
            print("V2_REPLY_INDEPENDENT_R9_VERIFIED",flush=True);return
        node=shutil.which("node")
        if not node:
            q=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot\.venv\Lib\site-packages\playwright\driver\node.exe")
            if q.is_file():node=str(q)
        if not node:raise RuntimeError("NODE_SYNTAX_CHECK_NOT_AVAILABLE")
        with tempfile.TemporaryDirectory() as tmp:
            for n,b in new.items():
                q=Path(tmp)/Path(n).name;q.write_bytes(b);subprocess.run([node,"--check",str(q)],check=True)
            t=Path(tmp)/'r8-fixtures.js';t.write_text(SELFTEST,encoding='utf-8');subprocess.run([node,str(t)],check=True)
            t=Path(tmp)/'r9-route-fixtures.js';t.write_text(R9_TEST,encoding='utf-8');subprocess.run([node,str(t)],check=True)
        print("V2_REPLY_INDEPENDENT_R9_PREFLIGHT_PASSED",flush=True)
        if not args.apply:return
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        backup=HOME/("backup-reply-independent-r9-"+datetime.now().strftime("%Y%m%d-%H%M%S"));backup.mkdir()
        for n,b in old.items():
            q=backup/n;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(b)
        (backup/"state.json").write_bytes(raw_state)
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        try:
            if sp.read_bytes()!=raw_state or any((ROOT/n).read_bytes()!=b for n,b in old.items()):raise RuntimeError("SOURCE_CHANGED")
            for n,b in new.items():
                atomic(ROOT/n,b);state["files"][n]=sha(b)
            atomic(sp,json.dumps(state,ensure_ascii=False,indent=2).encode("utf-8"))
            u.verify_files(ROOT,state["files"])
        except BaseException:
            for n,b in old.items():atomic(ROOT/n,b)
            atomic(sp,raw_state);raise
        print("V2_REPLY_INDEPENDENT_R9_VERIFIED",flush=True)
        print("BACKUP="+str(backup),flush=True)
        print("No review job submitted. R9 live verification still required. Existing unresolved jobs are untouched and never retried.",flush=True)


if __name__=="__main__":
    try:main()
    except Exception as e:print("HOTFIX_STOPPED:",e,file=sys.stderr);sys.exit(1)
