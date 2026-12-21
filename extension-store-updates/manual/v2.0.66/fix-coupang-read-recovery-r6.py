"""V2.0.66 bounded read recovery. No reply submission; preserve user tabs and security guards."""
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
NAMES=("store/ads-worker.js","review/coupang.js","store/review-worker-v239.js")
MARKER="KS_CP_READ_RECOVERY_HOTFIX_5"
def sha(b):return hashlib.sha256(b).hexdigest()
def once(s,a,b):
    if s.count(a)!=1:raise RuntimeError("SOURCE_ANCHOR_MISMATCH:"+a[:70])
    return s.replace(a,b,1)
def patch(name,s):
    if MARKER in s:return s
    if name==NAMES[0]:
        # Never close or navigate an unowned user tab. Keep explicit restriction/login guards.
        # A discarded tab or an idle, fully loaded background tab with no pending navigation
        # is not an in-flight collection request. The newly acquired target is checked separately.
        s=once(s,"if(state!=='READY')pending.push(t);", """if(state!=='READY'){
     let w=null;try{w=await chrome.windows.get(t.windowId);}catch{}
     const idleBackground=!!w&&!w.focused&&(t.discarded===true||(!t.pendingUrl&&t.status==='complete'));
     const idleInactive=t.active===false&&(t.discarded===true||(!t.pendingUrl&&t.status==='complete'));
     if(!idleBackground&&!idleInactive)pending.push(t);
    }""")
    elif name==NAMES[1]:
        if s.count("// KS_CP_REVIEW_COVERAGE_HOTFIX_4")!=1:raise RuntimeError("R5_REQUIRED")
        a=s.index("async function cpReadRecentPages(day){")
        b=s.index("async function latest",a)
        old=s[a:b]
        fixed=once(old,"const found=new Map();","const found=new Map(),deadline=Date.now()+95000;")
        fixed=once(fixed,"if(n===39)return","if(Date.now()>=deadline)return {reviews:[...found.values()],coverage:{pages:page,complete:false,reason:'TIME_BUDGET'}};if(n===39)return")
        fixed=once(fixed,"()=>{cpCheckAccess();checkStore();}","()=>{cpCheckAccess();checkStore();if(Date.now()>=deadline)throw Error('REPLY_PAGE_LOADING_TIME_BUDGET');}")
        s=s[:a]+fixed+s[b:]
    elif name==NAMES[2]:
        if s.count("// KS_CP_REVIEW_COVERAGE_HOTFIX_4")!=1:raise RuntimeError("R5_REQUIRED")
        s=once(s,"const r=await chrome.tabs.sendMessage(t.id,{type:'KS_STORE_AUTO_REVIEW_READ',explicitSync});", """let readTimer;let r;
  try{r=await Promise.race([chrome.tabs.sendMessage(t.id,{type:'KS_STORE_AUTO_REVIEW_READ',explicitSync}),new Promise((_,reject)=>{readTimer=setTimeout(()=>reject(Error('REVIEW_PAGE_LOADING_READ_TIMEOUT')),150000);})]);}
  finally{clearTimeout(readTimer);}""")
        # Coverage failures remain errors, but diagnostics distinguish missing/invalid bounds.
        s=once(s,"if(!Array.isArray(read?.rows)||!c||!Number.isInteger(c.pages)||c.pages<1||c.pages>40||typeof c.complete!=='boolean')throw Error('REVIEW_SYNC_COVERAGE');", """if(!Array.isArray(read?.rows)||!c||!Number.isInteger(c.pages)||c.pages<1||c.pages>40||typeof c.complete!=='boolean')throw Error('REVIEW_SYNC_COVERAGE · '+(!c?'MISSING':!Number.isInteger(c.pages)?'PAGES_INVALID':c.pages<1||c.pages>40?'PAGES_OUT_OF_RANGE':typeof c.complete!=='boolean'?'COMPLETE_INVALID':'ROWS_INVALID'));""")
        # Do not convert an incomplete read into full sync, or change any reply state policy.
    else:raise RuntimeError("UNEXPECTED_FILE")
    s="// "+MARKER+"\n"+s
    if s.count(MARKER)!=1:raise RuntimeError("PATCH_STRUCTURE_INVALID")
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
        old={n:(ROOT/n).read_bytes() for n in NAMES}
        if any(state["files"].get(n)!=sha(old[n]) for n in NAMES):raise RuntimeError("SOURCE_HASH_MISMATCH")
        if all(MARKER in b.decode("utf-8-sig") for b in old.values()):
            print("V2_READ_RECOVERY_PATCH_VERIFIED",flush=True);return
        if any(MARKER in b.decode("utf-8-sig") for b in old.values()):raise RuntimeError("PARTIAL_PATCH")
        new={}
        for n,b in old.items():
            fixed=patch(n,b.decode("utf-8-sig"))
            if patch(n,fixed)!=fixed:raise RuntimeError("PATCH_IDEMPOTENCE_FAILED")
            new[n]=(b"\xef\xbb\xbf" if b.startswith(b"\xef\xbb\xbf") else b"")+fixed.encode("utf-8")
        node=shutil.which("node")
        if not node:
            q=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot\.venv\Lib\site-packages\playwright\driver\node.exe")
            if q.is_file():node=str(q)
        if not node:raise RuntimeError("NODE_SYNTAX_CHECK_NOT_AVAILABLE")
        with tempfile.TemporaryDirectory() as tmp:
            for n,b in new.items():
                q=Path(tmp)/Path(n).name;q.write_bytes(b);subprocess.run([node,"--check",str(q)],check=True)
        print("V2_READ_RECOVERY_PREFLIGHT_PASSED",flush=True)
        if not args.apply:return
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        backup=HOME/("backup-read-recovery-"+datetime.now().strftime("%Y%m%d-%H%M%S"));backup.mkdir()
        for n,b in old.items():
            q=backup/n;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(b)
        (backup/"state.json").write_bytes(raw_state)
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        try:
            if sp.read_bytes()!=raw_state or any((ROOT/n).read_bytes()!=b for n,b in old.items()):raise RuntimeError("SOURCE_CHANGED")
            for n,b in new.items():atomic(ROOT/n,b);state["files"][n]=sha(b)
            atomic(sp,json.dumps(state,ensure_ascii=False,indent=2).encode("utf-8"))
            u.verify_files(ROOT,state["files"])
        except BaseException:
            for n,b in old.items():atomic(ROOT/n,b)
            atomic(sp,raw_state);raise
        print("V2_READ_RECOVERY_PATCH_VERIFIED",flush=True)
        print("BACKUP="+str(backup),flush=True)
        print("No reply submitted. Live ad/review success and coverage must be verified.",flush=True)

if __name__=="__main__":
    try:main()
    except Exception as e:print("HOTFIX_STOPPED:",e,file=sys.stderr);sys.exit(1)
