"""V2.0.66 reply/sync shared pagination hotfix, second revision.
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
MARKER="KS_CP_SHARED_PAGING_HOTFIX_2"

PAGING=r"""
// KS_CP_SHARED_PAGING_HOTFIX_2
function cpPagerVisible2(el){
 if(!el||!el.isConnected)return false;
 for(let e=el;e&&e!==document.documentElement;e=e.parentElement){
  const s=getComputedStyle(e);
  if(e.hidden||s.display==='none'||s.visibility==='hidden'||s.visibility==='collapse')return false;
 }
 const r=el.getBoundingClientRect();
 return r.width>0&&r.height>0;
}
function cpPagerDisabled2(el){
 return !!(el.disabled||el.hasAttribute('disabled')||el.getAttribute('aria-disabled')==='true'||el.classList.contains('disabled')||el.closest('li.disabled,li[aria-disabled="true"]'));
}
function cpPagerNumber2(el){
 const t=txt(el).trim();
 if(/^\d+$/.test(t))return Number(t);
 const a=(el.getAttribute('aria-label')||'').trim();
 const m=a.match(/^(?:page|페이지)\s*(\d+)$/i)||a.match(/^(\d+)\s*(?:page|페이지)$/i);
 return m?Number(m[1]):null;
}
function cpPagerState2(page){
 const roots=[...document.querySelectorAll('.merchant-pagination')].filter(cpPagerVisible2);
 const root=roots.length===1?roots[0]:null;
 if(!root)return {kind:roots.length>1?'AMBIGUOUS':'NOT_READY'};
 const controls=[...root.querySelectorAll('button,a,[role="button"]')].filter(cpPagerVisible2);
 const current=controls.filter(b=>b.classList.contains('active')||b.getAttribute('aria-current')==='page');
 if(current.length!==1||cpPagerNumber2(current[0])!==page)return {kind:'NOT_READY'};
 const numeric=controls.filter(b=>cpPagerNumber2(b)===page+1);
 const higher=controls.some(b=>cpPagerNumber2(b)>page);
 const next=controls.filter(b=>{
  const label=[txt(b),b.getAttribute('aria-label')||'',b.getAttribute('title')||''].map(x=>x.trim());
  return b.classList.contains('next-btn')||label.some(x=>/^(?:다음|다음 페이지|next|next page|›|>)$/i.test(x));
 });
 if(numeric.length>1||next.length>1)return {kind:'AMBIGUOUS'};
 if(numeric.length===1&&!cpPagerDisabled2(numeric[0]))return {kind:'NEXT',target:numeric[0]};
 if(next.length===1&&!cpPagerDisabled2(next[0]))return {kind:'NEXT',target:next[0]};
 if(higher)return {kind:'NOT_READY'};
 if(next.length===1&&cpPagerDisabled2(next[0]))return {kind:'LAST'};
 // A short final page without a next control can be accepted only with the current page verified.
 // A full five-row page without an explicit end signal is not evidence of the last page.
 if(next.length===0&&numeric.length===0&&rows().length>0&&rows().length<5)return {kind:'LAST'};
 return {kind:'NOT_READY'};
}
async function cpReplyNextPage(guard){
 guard();const before=cpReplySnapshot();
 let lastStable=0,target=null;
 for(let i=0;i<20;i++){
  guard();
  if(active()!==before.page)throw Error('REPLY_PAGE_LOADING_UNVERIFIED');
  const info=cpPagerState2(before.page);
  if(info.kind==='NEXT'){target=info.target;break;}
  if(info.kind==='AMBIGUOUS')throw Error('REPLY_PAGE_LOADING_AMBIGUOUS');
  if(info.kind==='LAST'){
   lastStable++;
   if(lastStable>=4)return false;
  }else lastStable=0;
  await sleep(400);
 }
 if(!target)throw Error('REPLY_PAGE_LOADING_NEXT_CONTROL_UNVERIFIED');
 target.scrollIntoView({block:'center'});await sleep(400);guard();
 const checked=cpPagerState2(before.page);
 if(active()!==before.page||checked.kind!=='NEXT')throw Error('REPLY_PAGE_LOADING_NEXT_CONTROL_CHANGED');
 checked.target.click();
 for(let i=0;i<100;i++){
  await sleep(300);guard();
  if(active()!==before.page+1||!rows().length)continue;
  let after;try{after=cpReplySnapshot();}catch{continue;}
  if(after.key===before.key||after.ids.some(id=>before.ids.includes(id)))continue;
  await sleep(700);guard();
  if(active()!==before.page+1)continue;
  let stable;try{stable=cpReplySnapshot();}catch{continue;}
  if(stable.key===after.key)return true;
 }
 throw Error('REPLY_PAGE_LOADING_NEXT_RESULT_UNVERIFIED');
}
"""

def sha(b):return hashlib.sha256(b).hexdigest()

def patch(s):
    if MARKER in s:return s
    if "KS_CP_REPLY_PAGING_HOTFIX_1" not in s:raise RuntimeError("FIRST_HOTFIX_REQUIRED")
    # Verify the actual local source and both call paths before changing anything.
    old=re.search(r"(?m)^async function nextPage\(guard=cpCheckAccess\)\{[^\r\n]*\}",s)
    if not old or not all(t in old.group() for t in ("const page=active(),before=signature()",".merchant-pagination button","target.click()","return false;")):
        raise RuntimeError("ORIGINAL_PAGER_SOURCE_MISMATCH")
    if s.count("async function cpReplyNextPage(guard){")!=1 or s.count("async function cpReplyPreflight(items,exact,guard){")!=1:
        raise RuntimeError("REPLY_PAGER_SOURCE_MISMATCH")
    # The installed sync reader has its own inline pager, captured from the actual PC.
    # Preserve the date checks, parsed rows, 15-page bound and verified coverage result.
    sync_old="""const before=signature();const buttons=[...document.querySelectorAll('.merchant-pagination button')];const next=buttons.find(b=>visible(b)&&txt(b)===String(page+1))||buttons.find(b=>visible(b)&&b.classList.contains('next-btn'));if(!next||n===14)return {reviews:[...found.values()],coverage:{pages:page,complete:!next,reason:next?'PAGE_LIMIT':'LAST_PAGE'}};checkStore();next.click();let changed=false;for(let i=0;i<80;i++){await sleep(300);cpCheckAccess();if(active()===page+1&&signature()&&signature()!==before){changed=true;break;}}if(!changed)throw Error('다음 페이지 확인 실패');"""
    sync_new="""if(n===14)return {reviews:[...found.values()],coverage:{pages:page,complete:false,reason:'PAGE_LIMIT'}};let moved;try{moved=await cpReplyNextPage(()=>{cpCheckAccess();checkStore();});}catch(e){const reason=String(e?.message||e);if(!/^REPLY_PAGE_LOADING_[A-Z_]+$/.test(reason))throw e;return {reviews:[...found.values()],coverage:{pages:page,complete:false,reason:'PAGE_LIMIT'}};}if(!moved)return {reviews:[...found.values()],coverage:{pages:page,complete:true,reason:'LAST_PAGE'}};"""
    if s.count(sync_old)!=1:raise RuntimeError("SYNC_PAGER_SOURCE_MISMATCH")
    if len(re.findall(r"\bLAST_PAGE\b",s))!=1:raise RuntimeError("ADDITIONAL_SYNC_BRANCH_REVIEW_REQUIRED")
    s=s[:old.start()]+"async function nextPage(guard=cpCheckAccess){return cpReplyNextPage(guard);}"+s[old.end():]
    a=s.index("async function cpReplyNextPage(guard){")
    b=s.index("async function cpReplyPreflight(items,exact,guard){",a)
    s=s[:a]+PAGING+s[b:]
    s=s.replace(sync_old,sync_new,1)
    if s.count(MARKER)!=1 or s.count("return cpReplyNextPage(guard);")!=1 or s.count(sync_new)!=1:raise RuntimeError("PATCH_STRUCTURE_INVALID")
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
            print("V2_SHARED_PAGING_PATCH_VERIFIED",flush=True);return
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
        print("V2_SHARED_PAGING_PREFLIGHT_PASSED",flush=True)
        if not args.apply:return
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        backup=HOME/("backup-shared-paging-"+datetime.now().strftime("%Y%m%d-%H%M%S"));backup.mkdir()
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
        print("V2_SHARED_PAGING_PATCH_VERIFIED",flush=True)
        print("BACKUP="+str(backup),flush=True)
        print("No review job submitted. Live sync and reply verification still required.",flush=True)

if __name__=="__main__":
    try:main()
    except Exception as e:print("HOTFIX_STOPPED:",e,file=sys.stderr);sys.exit(1)
