"""V2.0.66 local reply-pagination hotfix. No review jobs or DB mutations.
Run with --apply only after ordinary Chrome is closed; V3 remains running.
"""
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

ROOT = Path(r"C:\KeunsonExtension")
HOME = Path(os.environ["LOCALAPPDATA"]) / "KeunsonExtensionAuto"
V3_PROFILE = Path(os.environ["LOCALAPPDATA"]) / "KeunsonUnifiedV3" / "profiles" / "chromium"
BASE = {
    "review/coupang.js": "ae17c699cd9183548d80d61d8cb0781257af42128f083119f4d88d9dc9ccff9d",
    "store/mobile-worker-v246.js": "89ee35749156899e30c870d5e580af61c7e67b98db85dd5a8312b6cdbb380517",
}
MARKER = "KS_CP_REPLY_PAGING_HOTFIX_1"

HELPER = r"""
// KS_CP_REPLY_PAGING_HOTFIX_1
function cpReplySnapshot(){
 const page=active(),ids=rows().map(x=>parse(x).review_key);
 if(!Number.isInteger(page)||page<1||!ids.length||ids.some(x=>!x)||new Set(ids).size!==ids.length)
  throw Error('REPLY_PAGE_IDENTITY_INVALID');
 return {page,ids,key:ids.join('|')};
}
async function cpReplyNextPage(guard){
 guard();const before=cpReplySnapshot();
 const select=()=>{
  const buttons=[...document.querySelectorAll('.merchant-pagination button')].filter(b=>visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true');
  const exact=buttons.filter(b=>txt(b)===String(before.page+1));
  if(exact.length>1)throw Error('REPLY_PAGE_BUTTON_AMBIGUOUS');
  if(exact.length===1)return exact[0];
  const next=buttons.filter(b=>b.classList.contains('next-btn'));
  if(next.length>1)throw Error('REPLY_PAGE_BUTTON_AMBIGUOUS');
  return next[0]||null;
 };
 let target=null;
 for(let i=0;i<12;i++){guard();target=select();if(target)break;await sleep(350);}
 if(!target)return false;
 target.scrollIntoView({block:'center'});await sleep(350);guard();
 if(active()!==before.page)throw Error('REPLY_PAGE_IDENTITY_INVALID');
 target=select();if(!target)throw Error('REPLY_NEXT_PAGE_UNVERIFIED');
 target.click();
 for(let i=0;i<100;i++){
  await sleep(300);guard();
  if(active()!==before.page+1||!rows().length)continue;
  let after;try{after=cpReplySnapshot();}catch{continue;}
  if(after.key===before.key)continue;
  await sleep(700);guard();
  if(active()!==before.page+1)continue;
  let stable;try{stable=cpReplySnapshot();}catch{continue;}
  if(stable.key===after.key)return true;
 }
 throw Error('REPLY_NEXT_PAGE_UNVERIFIED');
}
async function cpReplyPreflight(items,exact,guard){
 const wanted=new Map(items.map(r=>[r.id,r])),found=new Set(),seen=new Set();
 let pages=0;
 for(let i=0;i<30&&found.size<wanted.size;i++){
  guard();const p=cpReplySnapshot();pages++;
  if(seen.has(p.key))throw Error('REPLY_PAGINATION_NO_PROGRESS');seen.add(p.key);
  for(const row of rows()){
   const item=parse(row),r=wanted.get(item.review_key);if(!r)continue;
   if(found.has(r.id))throw Error('REPLY_PREFLIGHT_DUPLICATE_TARGET');
   if(!exact(item,r)&&!item.reply_available)throw Error('REPLY_PREFLIGHT_REPLY_CONFLICT');
   found.add(r.id);
  }
  if(found.size===wanted.size)break;
  if(!await cpReplyNextPage(guard))break;
 }
 if(found.size!==wanted.size)throw Error('REPLY_PREFLIGHT_TARGET_NOT_FOUND');
 return pages;
}
"""

def sha(data):
    return hashlib.sha256(data).hexdigest()

def one(s, old, new):
    if s.count(old) != 1:
        raise RuntimeError("SOURCE_ANCHOR_MISMATCH: " + old[:95])
    return s.replace(old, new, 1)

def adapter(s):
    if MARKER in s:
        raise RuntimeError("ALREADY_PATCHED")
    start=s.index("async function cpRemoteRegister(items,expires)")
    end=s.index("chrome.runtime.onMessage.addListener",start)
    f=s[start:end]
    f=one(f,'let phase="VALIDATE",clicked=0;','let phase="VALIDATE",clicked=0,confirmedClicks=0;')
    f=one(f,"const guard=()=>{checkStore();","const guard=()=>{cpCheckAccess();checkStore();")
    f=one(f,"for(let i=0;i<30&&pending.size;i++){",
        "phase='PREFLIGHT_SCAN';const pages=await cpReplyPreflight(items,exact,guard);"
        "if(pages>1){phase='PREFLIGHT_RESET';const again=await cpRemoteRecentRange(guard);"
        "if(again.day!==range.day||again.endDay!==range.endDay||active()!==1)throw Error('REPLY_PREFLIGHT_RANGE_CHANGED');}"
        "for(let i=0;i<30&&pending.size;i++){")
    f=one(f,"if(!ok)throw Error('등록 결과 미확인 · 자동 재등록하지 않음');verified.push(r);",
        "if(!ok)throw Error('등록 결과 미확인 · 자동 재등록하지 않음');confirmedClicks++;verified.push(r);")
    f=one(f,"if(pending.size){guard();if(!await nextPage(guard))break;}",
        "if(pending.size){phase='NEXT_PAGE';guard();if(!await cpReplyNextPage(guard))break;}")
    f=one(f,'return {verified,phase:pending.size?"TARGET_NOT_FOUND":"DONE",clicked};',
        'return {verified,phase:pending.size?"TARGET_NOT_FOUND":"DONE",clicked,confirmedClicks,page:active()||0};')
    f=one(f,"return {verified,phase,clicked,error:e.message};",
        "return {verified,phase,clicked,confirmedClicks,page:active()||0,error:e.message};")
    return s[:start]+HELPER+f+s[end:]

def worker(s):
    if MARKER in s:
        raise RuntimeError("ALREADY_PATCHED")
    s=one(s,"let source,submitted=false,state='failed',result={code:'NOT_STARTED',count:0};",
        "let source,submitted=false,safePartial=false,state='failed',result={code:'NOT_STARTED',count:0};")
    s=one(s,"verified_ids:response.verified.map(x=>x.id)};",
        """verified_ids:response.verified.map(x=>x.id)};
  // KS_CP_REPLY_PAGING_HOTFIX_1: report only bounded, non-customer diagnostics.
  if(state!=='done'){
   const phase=String(response.phase||'');
   if(/^[A-Z_]{1,48}$/.test(phase))result.phase=phase;
   const reason=String(response.error||'');
   if(/^REPLY_[A-Z_]{1,64}$/.test(reason))result.failure_code=reason;
   if(Number.isInteger(response.page)&&response.page>=0&&response.page<=30)result.page=response.page;
   if(Number.isInteger(response.clicked)&&response.clicked>=0&&response.clicked<=job.items.length)result.clicked=response.clicked;
   if(Number.isInteger(response.confirmedClicks)&&response.confirmedClicks>=0&&response.confirmedClicks<=response.clicked)result.confirmed_clicks=response.confirmedClicks;
   safePartial=Number.isInteger(result.clicked)&&result.clicked===result.confirmed_clicks&&result.confirmed_clicks<=count&&
      (phase==='NEXT_PAGE'||phase==='TARGET_NOT_FOUND'||phase.startsWith('PREFLIGHT_'));
  }""")
    s=one(s,"catch{state='uncertain';result={code:'JOB_FINISH_UNCONFIRMED_DO_NOT_RETRY',count:0};}if(state!=='done')",
        "catch{safePartial=false;state='uncertain';result={code:'JOB_FINISH_UNCONFIRMED_DO_NOT_RETRY',count:0};}if(state!=='done'&&!safePartial)")
    return s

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
        old={n:(ROOT/n).read_bytes() for n in BASE}
        if any(sha(old[n])!=BASE[n] or state["files"].get(n)!=BASE[n] for n in BASE):raise RuntimeError("BASE_HASH_MISMATCH")
        new={}
        for n,fn in zip(BASE,(adapter,worker)):
            b=old[n];new[n]=(b"\xef\xbb\xbf" if b.startswith(b"\xef\xbb\xbf") else b"")+fn(b.decode("utf-8-sig")).encode("utf-8")
        node=shutil.which("node")
        if not node:
            q=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot\.venv\Lib\site-packages\playwright\driver\node.exe")
            if q.is_file():node=str(q)
        if not node:raise RuntimeError("NODE_SYNTAX_CHECK_NOT_AVAILABLE")
        with tempfile.TemporaryDirectory() as tmp:
            for n,b in new.items():
                q=Path(tmp)/Path(n).name;q.write_bytes(b)
                subprocess.run([node,"--check",str(q)],check=True)
        print("V2_REPLY_HOTFIX_PREFLIGHT_PASSED",flush=True)
        if not args.apply:return
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        backup=HOME/("backup-reply-paging-"+datetime.now().strftime("%Y%m%d-%H%M%S"));backup.mkdir()
        for n,b in old.items():
            q=backup/n;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(b)
        (backup/"state.json").write_bytes(raw_state)
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        try:
            for n,b in new.items():
                if (ROOT/n).read_bytes()!=old[n]:raise RuntimeError("SOURCE_CHANGED")
                atomic(ROOT/n,b)
            for n,b in new.items():state["files"][n]=sha(b)
            atomic(sp,json.dumps(state,ensure_ascii=False,indent=2).encode("utf-8"))
            u.verify_files(ROOT,state["files"])
        except BaseException:
            for n,b in old.items():atomic(ROOT/n,b)
            atomic(sp,raw_state);raise
        print("V2_REPLY_PAGING_HOTFIX_INSTALLED",flush=True)
        print("BACKUP="+str(backup),flush=True)
        print("Version remains 2.0.66; use hotfix-aware next release; no automatic resubmission.",flush=True)

if __name__=="__main__":
    try:main()
    except Exception as e:print("HOTFIX_STOPPED:",e,file=sys.stderr);sys.exit(1)
