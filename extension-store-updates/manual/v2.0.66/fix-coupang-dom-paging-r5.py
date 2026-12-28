"""V2.0.66 reply/sync shared pagination hotfix R5.
Local verified patch only. Never submits reviews, modifies review data, or changes browser profiles.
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

ROOT=Path(r"C:\KeunsonExtension")
HOME=Path(os.environ["LOCALAPPDATA"])/"KeunsonExtensionAuto"
V3_PROFILE=Path(os.environ["LOCALAPPDATA"])/"KeunsonUnifiedV3"/"profiles"/"chromium"
NAME="review/coupang.js"
MARKER="KS_CP_SHARED_PAGING_HOTFIX_4"

PAGING=r"""
// KS_CP_SHARED_PAGING_HOTFIX_4
function cpPagerEligible3(el){
 if(!el||!el.isConnected)return false;
 for(let e=el;e&&e!==document.documentElement;e=e.parentElement){
  const css=getComputedStyle(e);
  if(e.hidden||e.getAttribute('aria-hidden')==='true'||e.hasAttribute('inert')||e.classList.contains('hide-btn')||css.display==='none'||css.visibility==='hidden'||css.visibility==='collapse')return false;
 }
 return true;
}
function cpPagerDisabled2(el){
 return !!(el.disabled||el.hasAttribute('disabled')||el.getAttribute('aria-disabled')==='true'||el.classList.contains('disabled')||el.closest('li.disabled,li[aria-disabled="true"]'));
}
function cpPagerNumber2(el){
 const t=String(el.textContent||'').trim();
 return /^\d+$/.test(t)?Number(t):null;
}
function cpPagerState2(page){
 // The actual portal uses div.merchant-pagination > ul > li > button.
 // Do not require viewport/layout visibility: background minimized tabs can have no layout.
 const roots=[...document.querySelectorAll('div.merchant-pagination')].filter(cpPagerEligible3);
 if(roots.length!==1)return {kind:roots.length>1?'AMBIGUOUS':'ROOT_NOT_READY'};
 const controls=[...roots[0].querySelectorAll(':scope > ul > li > button')].filter(cpPagerEligible3);
 const current=controls.filter(b=>b.classList.contains('active')||b.getAttribute('aria-current')==='page');
 if(current.length!==1||cpPagerNumber2(current[0])!==page)return {kind:'ACTIVE_NOT_READY'};
 const numeric=controls.filter(b=>cpPagerNumber2(b)===page+1);
 const higher=controls.some(b=>cpPagerNumber2(b)>page);
 const next=controls.filter(b=>{
  const label=[b.textContent||'',b.getAttribute('aria-label')||'',b.getAttribute('title')||''].map(x=>x.trim());
  return b.classList.contains('next-btn')||label.some(x=>/^(?:다음|다음 페이지|next|next page|›|>)$/i.test(x));
 });
 // The right arrow may control page groups, and be disabled while numeric pages remain.
 if(numeric.length>1)return {kind:'AMBIGUOUS'};
 if(numeric.length===1&&!cpPagerDisabled2(numeric[0]))return {kind:'NEXT',target:numeric[0]};
 if(numeric.length===1||higher)return {kind:'NUMERIC_NOT_READY'};
 if(next.length>1)return {kind:'AMBIGUOUS'};
 if(next.length===1&&!cpPagerDisabled2(next[0]))return {kind:'NEXT',target:next[0]};
 if(next.length===1&&cpPagerDisabled2(next[0]))return {kind:'LAST'};
 if(rows().length>0&&rows().length<5)return {kind:'LAST'};
 return {kind:'END_NOT_VERIFIED'};
}

// Use the same unique visible-by-CSS pager for all page-number checks.
// Minimized windows need no viewport geometry.
function cpPagerCurrent5(){
 const roots=[...document.querySelectorAll('div.merchant-pagination')].filter(cpPagerEligible3);
 if(roots.length!==1)return 0;
 const controls=[...roots[0].querySelectorAll(':scope > ul > li > button')].filter(cpPagerEligible3);
 const selected=controls.filter(b=>b.classList.contains('active')||b.getAttribute('aria-current')==='page');
 return selected.length===1?(cpPagerNumber2(selected[0])||0):0;
}
function cpPagerBusy5(){
 const roots=[...document.querySelectorAll('div.merchant-pagination')].filter(cpPagerEligible3);
 if(roots.length!==1)return true;
 if(roots[0].closest('[aria-busy="true"]'))return true;
 return [...document.querySelectorAll('[aria-busy="true"],[role="progressbar"]')].some(cpPagerEligible3);
}
async function cpReplyNextPage(guard){
 guard();const before=cpReplySnapshot();
 let lastStable=0,target=null,kind='ROOT_NOT_READY';
 for(let i=0;i<30;i++){
  guard();
  if(active()!==before.page)throw Error('REPLY_PAGE_LOADING_ACTIVE_CHANGED');
  const info=cpPagerState2(before.page);kind=info.kind;
  if(kind==='NEXT'&&!cpPagerBusy5()){target=info.target;break;}
  if(kind==='AMBIGUOUS')throw Error('REPLY_PAGE_LOADING_AMBIGUOUS');
  if(kind==='LAST'&&!cpPagerBusy5()){if(++lastStable>=4)return false;}else lastStable=0;
  await sleep(500);
 }
 if(!target)throw Error('REPLY_PAGE_LOADING_'+kind);
 let progressed=false,lastReason='STAYED_ON_PAGE';
 for(let attempt=0;attempt<2;attempt++){
  guard();
  const current=cpReplySnapshot();
  if(current.page!==before.page||current.key!==before.key||cpPagerBusy5())throw Error('REPLY_PAGE_LOADING_PRECLICK_CHANGED');
  let info=cpPagerState2(before.page);
  if(info.kind!=='NEXT')throw Error('REPLY_PAGE_LOADING_NEXT_CONTROL_CHANGED');
  // Restore the known normal scroll-and-click sequence for the first and only
  // bounded retry; never click a different page or repeat after any transition.
  info.target.scrollIntoView({block:'center'});await sleep(400);guard();
  info=cpPagerState2(before.page);
  const pre=cpReplySnapshot();
  if(pre.page!==before.page||pre.key!==before.key||info.kind!=='NEXT'||cpPagerBusy5())throw Error('REPLY_PAGE_LOADING_NEXT_CONTROL_CHANGED');
  info.target.click();
  const until=Date.now()+45000;
  let stableKey=null,stableSince=0,stableCount=0;
  do{
   await sleep(500);guard();
   const page=active(),busy=cpPagerBusy5();
   let after=null;try{after=cpReplySnapshot();}catch{}
   if(page>0&&page!==before.page||after&&after.key!==before.key||busy)progressed=true;
   if(page>0&&page!==before.page&&page!==before.page+1)throw Error('REPLY_PAGE_LOADING_UNEXPECTED_PAGE');
   let reason=page===before.page?'STAYED_ON_PAGE':page!==before.page+1?'ACTIVE_NOT_READY':!after?'IDENTITY_INVALID':after.key===before.key?'ROWS_UNCHANGED':after.ids.some(id=>before.ids.includes(id))?'ROWS_OVERLAP':busy?'STILL_BUSY':'STABLE_PENDING';
   lastReason=reason;
   if(reason==='STABLE_PENDING'){
    if(stableKey!==after.key){stableKey=after.key;stableSince=Date.now();stableCount=1;}
    else if(++stableCount>=3&&Date.now()-stableSince>=1000)return true;
   }else{stableKey=null;stableSince=0;stableCount=0;}
  }while(Date.now()<until);
  // A retry is permitted only if the same original page and exact rows were
  // observed throughout and no loading state was seen. Otherwise stop.
  if(progressed||attempt===1)break;
  guard();const unchanged=cpReplySnapshot();
  if(unchanged.page!==before.page||unchanged.key!==before.key||cpPagerBusy5())break;
 }
 throw Error('REPLY_PAGE_LOADING_'+lastReason);
}
"""

def sha(b):return hashlib.sha256(b).hexdigest()

def patch(s):
    if MARKER in s:
        if s.count(MARKER)!=1 or s.count("const active=()=>cpPagerCurrent5();")!=1:
            raise RuntimeError("PATCH_MARKER_INCONSISTENT")
        return s
    if s.count("// KS_CP_SHARED_PAGING_HOTFIX_3")!=1:
        raise RuntimeError("DOM_PAGER_R4_REQUIRED")
    if s.count("async function nextPage(guard=cpCheckAccess){return cpReplyNextPage(guard);}")!=1:
        raise RuntimeError("SHARED_PAGER_LINK_MISMATCH")
    a=s.index("// KS_CP_SHARED_PAGING_HOTFIX_3")
    b=s.index("async function cpReplyPreflight(items,exact,guard){",a)
    old=s[a:b]
    if not all(x in old for x in ("function cpPagerEligible3","function cpPagerState2","async function cpReplyNextPage","REPLY_PAGE_LOADING_NEXT_RESULT_UNVERIFIED")):
        raise RuntimeError("SHARED_PAGER_SOURCE_MISMATCH")
    anchor="const active=()=>Number(txt(document.querySelector('.merchant-pagination button.active')));"
    if s.count(anchor)!=1:
        raise RuntimeError("ACTIVE_PAGE_SOURCE_MISMATCH")
    if s.count("pager_error:reason")!=1:
        raise RuntimeError("SYNC_DIAGNOSTIC_ANCHOR_MISMATCH")
    s=s[:a]+PAGING+"\n"+s[b:]
    s=s.replace(anchor,"const active=()=>cpPagerCurrent5();",1)
    if s.count(MARKER)!=1:
        raise RuntimeError("PATCH_STRUCTURE_INVALID")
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
        path=ROOT/NAME;old=path.read_bytes()
        if state["files"].get(NAME)!=sha(old):raise RuntimeError("SOURCE_HASH_MISMATCH")
        text=old.decode("utf-8-sig")
        if MARKER in text:
            print("V2_DOM_PAGING_R5_VERIFIED",flush=True);return
        if "KS_CP_REPLY_PAGING_HOTFIX_1" not in (ROOT/"store/mobile-worker-v246.js").read_text(encoding="utf-8-sig"):raise RuntimeError("FIRST_WORKER_HOTFIX_REQUIRED")
        fixed=patch(text)
        new=(b"\xef\xbb\xbf" if old.startswith(b"\xef\xbb\xbf") else b"")+fixed.encode("utf-8")
        if new==old or patch(fixed)!=fixed:raise RuntimeError("PATCH_IDEMPOTENCE_FAILED")
        node=shutil.which("node")
        if not node:
            q=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot\.venv\Lib\site-packages\playwright\driver\node.exe")
            if q.is_file():node=str(q)
        if not node:raise RuntimeError("NODE_SYNTAX_CHECK_NOT_AVAILABLE")
        with tempfile.TemporaryDirectory() as tmp:
            q=Path(tmp)/"coupang.js";q.write_bytes(new);subprocess.run([node,"--check",str(q)],check=True)
        print("V2_DOM_PAGING_R5_PREFLIGHT_PASSED",flush=True)
        if not args.apply:return
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        backup=HOME/("backup-dom-paging-r5-"+datetime.now().strftime("%Y%m%d-%H%M%S"));backup.mkdir()
        q=backup/NAME;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(old)
        (backup/"state.json").write_bytes(raw_state)
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        try:
            if path.read_bytes()!=old or sp.read_bytes()!=raw_state:raise RuntimeError("SOURCE_CHANGED")
            atomic(path,new);state["files"][NAME]=sha(new)
            atomic(sp,json.dumps(state,ensure_ascii=False,indent=2).encode("utf-8"))
            u.verify_files(ROOT,state["files"])
        except BaseException:
            atomic(path,old);atomic(sp,raw_state);raise
        print("V2_DOM_PAGING_R5_VERIFIED",flush=True)
        print("BACKUP="+str(backup),flush=True)
        print("No review job submitted. Live sync and reply verification still required.",flush=True)

if __name__=="__main__":
    try:main()
    except Exception as e:print("HOTFIX_STOPPED:",e,file=sys.stderr);sys.exit(1)
