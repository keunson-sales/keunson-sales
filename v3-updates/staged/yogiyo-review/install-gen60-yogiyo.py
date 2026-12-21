"""Gen60 Yogiyo probe candidate. Default preflight only; no portal or DB access.
Explicit --install-probe stages a verified collector on the store PC after all tests pass.
No automatic reply posting. Existing Gen59 and V2 are preserved.
"""
import ast
import hashlib
import json
import os
from pathlib import Path
import runpy
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

ROOT=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot")
BASE=ROOT/"v3-releases"
STATE=BASE/"active.json"
LOCAL=Path(os.environ["LOCALAPPDATA"])/"KeunsonUnifiedV3"
PY=ROOT/".venv/Scripts/python.exe"
PYW=ROOT/".venv/Scripts/pythonw.exe"
VERSION="0.3.60-yogiyo-probe"
REPO="https://raw.githubusercontent.com/keunson-sales/keunson-sales/"
BASE_REV="7367efd883dffe074a7ee5a37f665c27030b6fdf"
BASE_INSTALLER="v3-updates/tools/install-gen59-policy-pending-review.py"
BASE_INSTALLER_SHA="508900f065b7defa00d3b893b419c3042b5b7522"
STAGE_REV="5e838bc039b9efaa6160bd73ae23357c53be42d5"
STAGE_DIR="v3-updates/staged/yogiyo-review/"
FILES={"dom-core-screen-candidate.js":"ef1b0d6c77cc67503be91799c5d7bc8cc7922a82","screen-contract.js":"e1f8ab6b584747d0e6a90c0d654b3d53da413a6c","screen-runtime-candidate.js":"395760cc39bb69d9cbe600ec5c09d98f2c10469a","incremental-plan.js":"7fe8f2069c4735b5a5dd5f501093e43583e92d7b","scan-sink.js":"d47b593354741ddfe6e176be1dcdb047eb5b3193","db-bridge.js":"86d50dd206dbf222cd5bd5d9f0aada9b6897f1ee","management-bridge.js":"0d518d8f5163915a0f1a911dabcd974c6c71bc2b","incremental_reader.py":"c999e867de7c60ae4cbe2bfaf44b37fd42e331e9","management_callbacks.py":"5162b1d7eb98b68a6cbf3598a14b706c3d98110c","yogiyo_adapter.py":"cef6d1e267d931641fe0b67ee2352606cdc0b3e1","yogiyo_screen.py":"61b4b15552047542525e1249e80449c14abc5504","yogiyo_host.py":"9e4d75b406b56574c32732b62228aca6c9b27b65","yogiyo_schedule.py":"fcca84766dd32e8f0659f64d08bc4371202473c7","yogiyo_status.py":"585645c9365f98691304c3871084b18c85ce5bb0","yogiyo_integration.py":"30e4e8605ac52a4bb3d96a38df71c34f6b3b3224","test_page_lifecycle.py":"832860ae50d6656a4061f76a5646c34e3234ef4a","test_python_integration.py":"478782bc4a2d87a5b5fda9cc2ee661fedfd5ff54","test_yogiyo_host.py":"3f342805cb55651e1bb819eeeddf3693d4435dfc","test_yogiyo_schedule.py":"7eba188c3a44f05e0d13e0b80910659811041537","test_yogiyo_status.py":"925f3cf40c9ed1afce24d544d2eb6b14f686ac63","yogiyo_browser_selftest.py":"26ed8de1a6b3eacb02fc0a53c741f5a048be6b48"}
TOOLS=("background-v3.py","v3-startup-runner.py","review-ops-v3.py")
ENV={**os.environ,"PYTHONUTF8":"1","PYTHONDONTWRITEBYTECODE":"1","KEUNSON_V3_CONFIG":str(ROOT/"config.json")}

def sha(b): return hashlib.sha256(b).hexdigest()
def blob(b): return hashlib.sha1(("blob %d\0"%len(b)).encode()+b).hexdigest()
def once(s,a,b):
    if s.count(a)!=1: raise RuntimeError("PATCH_CONTEXT_MISMATCH: "+a[:80])
    return s.replace(a,b,1)
def download(rev,path,digest):
    u=REPO+rev+"/"+path
    with urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"KeunsonGen60Preflight","Cache-Control":"no-cache"}),timeout=30) as r:
        b=r.read(1000001)
    if len(b)>1000000 or blob(b)!=digest: raise RuntimeError("DOWNLOAD_HASH_MISMATCH: "+path)
    return b
def same(path,b):
    if not path.is_file() or path.read_bytes()!=b: raise RuntimeError("GEN59_BASELINE_MISMATCH: "+path.name)
def atomic(path,b):
    t=path.with_name(path.name+".gen60-new")
    t.write_bytes(b)
    os.replace(t,path)
def runner_expected(text,expected):
    lines=text.splitlines(keepends=True)
    ix=[i for i,l in enumerate(lines) if l.startswith("EXPECTED = ")]
    if len(ix)!=1:raise RuntimeError("RUNNER_CONTEXT_MISMATCH")
    lines[ix[0]]="EXPECTED = "+json.dumps(expected,separators=(",",":"))+"\n"
    return "".join(lines)

def verify_gen59(old,temp):
    # Reconstruct the active 59 bytes from the pinned, published 55 baseline and
    # the actual 59 installer patches. Do not downgrade to the stale Gen53 manifest.
    for name,h in old["BASELINE"].items():
        p=BASE/"55"/name
        if not p.is_file() or sha(p.read_bytes())!=h:raise RuntimeError("GEN55_BASELINE_MISMATCH: "+name)
    core=(BASE/"55"/"core.py").read_text(encoding="utf-8")
    core=once(core,"VERSION = '0.3.55-review-reconciliation'","VERSION = '0.3.57-popup-recovery'")
    core=once(core,"VERSION = '0.3.57-popup-recovery'","VERSION = '0.3.58-auth-review-evidence'")
    for a,b in old["CORE58_PATCHES"]:core=once(core,a,b)
    core=once(core,"VERSION = '0.3.58-auth-review-evidence'","VERSION = '0.3.59-policy-pending-review'")
    pilot=(BASE/"55"/"pilot.py").read_text(encoding="utf-8")
    for a,b in old["PATCHES"]+old["RECOVERY_PATCHES"]+old["PILOT58_PATCHES"]+old["PATCH59"]:
        pilot=once(pilot,a,b)
    notice=once(old["NOTICE_TEST"],"if __name__=='__main__':unittest.main()",old["NOTICE57_EXTRA"]+"if __name__=='__main__':unittest.main()")
    checks={"core.py":core.encode(),"pilot.py":pilot.encode(),
      "release_selftest.py":(BASE/"55"/"release_selftest.py").read_bytes(),
      "notice_selftest.py":notice.encode(),
      "auth_review_recovery.py":old["AUTH_MODULE"].encode(),
      "auth_review_selftest.py":old["AUTH_TEST"].encode(),
      "policy_pending_selftest.py":old["PENDING_TEST"].encode()}
    for name,b in checks.items():same(BASE/"59"/name,b)
    adapter=(ROOT/"review-ops-v3.py").read_bytes()
    if sha(adapter)!=old["ADAPTER_HASH"]:raise RuntimeError("GEN59_REVIEW_ADAPTER_MISMATCH")
    same(BASE/"59"/"review_ops.py",adapter)
    if blob((BASE/"59"/"review_recovery_selftest.py").read_bytes())!="c65179cf7ebaf08d3bc39f78b4a7fd2ee85b25d7":raise RuntimeError("GEN59_RECOVERY_TEST_MISMATCH")
    bg=download(BASE_REV,"v3-updates/engine-releases/55/background-v3.py",old["TOOL_SHA1"]["background-v3.py"]).decode("utf-8")
    if bg.count(",54,55)")!=6:raise RuntimeError("BACKGROUND_CONTEXT_MISMATCH")
    bg=bg.replace(",54,55)",",54,55,56,57,58,59)")
    h=old["ADAPTER_HASH"]
    bg=once(bg,'55:"'+h+'"}',','.join(str(i)+':"'+h+'"' for i in range(55,60))+'}')
    runner=download(BASE_REV,"v3-updates/engine-releases/55/v3-startup-runner.py",old["TOOL_SHA1"]["v3-startup-runner.py"]).decode("utf-8")
    expected={"generation":59,**{name:sha((BASE/"59"/name).read_bytes()) for name in (*old["BASELINE"],"auth_review_recovery.py","auth_review_selftest.py","policy_pending_selftest.py")}}
    runner=once(runner_expected(runner,expected),"generation=55, target=","generation=59, target=")
    same(ROOT/"background-v3.py",bg.encode())
    same(ROOT/"v3-startup-runner.py",runner.encode())
    return core,pilot,bg,runner,adapter

def stage_candidate(stage,old,temp):
    core,pilot,bg,runner,adapter=verify_gen59(old,temp)
    shutil.copytree(BASE/"59",stage,ignore=shutil.ignore_patterns("__pycache__","*.pyc"))
    core=once(core,"VERSION = '0.3.59-policy-pending-review'","VERSION = '"+VERSION+"'")
    pilot=once(pilot," db_page=None\n cycle=0"," db_page=None\n yg_runtime=None\n yg_last_code=None\n cycle=0")
    # Existing Baemin bid, reply and settlement operations run before the
    # optional Yogiyo task. No independent timer, browser or worker process.
    hook="""    if live and db_enabled and db_page and target=='baemin.watch' and not stopping():
     try:
      if yg_runtime is None:
       from yogiyo_integration import YogiyoIntegration
       yg_runtime=YogiyoIntegration(engine,guard,state_directory=BASE,version=__import__('core').VERSION)
      yg_code=await yg_runtime.poll(baemin_cycle_started=started,deadline=deadline,stopping=stopping(),critical_work_pending=restricted)
      if yg_code not in ('DEFERRED','NOT_DUE','NOT_ACTIVE','DISABLED') and yg_code!=yg_last_code:
       log('YOGIYO_MODULE_STATE','yogiyo.reviews',{'code':yg_code})
       yg_last_code=yg_code
     except Exception as e:
      if yg_last_code!='YOGIYO_INTEGRATION_ERROR':
       log('YOGIYO_INTEGRATION_ERROR','yogiyo.reviews',{'reason':type(e).__name__})
       yg_last_code='YOGIYO_INTEGRATION_ERROR'
"""
    anchor="    await asyncio.sleep(min(2,max(0,deadline-time.monotonic())))"
    pilot=once(pilot,anchor,hook+anchor)
    (stage/"core.py").write_bytes(core.encode())
    (stage/"pilot.py").write_bytes(pilot.encode())
    for n,digest in FILES.items():
        p=stage/n
        if p.exists():raise RuntimeError("YOGIYO_FILE_COLLISION: "+n)
        p.write_bytes(download(STAGE_REV,STAGE_DIR+n,digest))
    if bg.count(",57,58,59)")!=6:raise RuntimeError("GEN60_BACKGROUND_CONTEXT")
    bg=bg.replace(",57,58,59)",",57,58,59,60)")
    h=old["ADAPTER_HASH"]
    bg=once(bg,'59:"'+h+'"}','59:"'+h+'",60:"'+h+'"}')
    expected={"generation":60,**{name:sha((stage/name).read_bytes()) for name in (*old["BASELINE"],"auth_review_recovery.py","auth_review_selftest.py","policy_pending_selftest.py",*FILES)}}
    runner=once(runner_expected(runner,expected),"generation=59, target=","generation=60, target=")
    anchor='    adapter = ROOT / "review-ops-v3.py"'
    runner=once(runner,anchor,'''    for name,digest in EXPECTED.items():
        if name=="generation":continue
        file=ROOT/"v3-releases"/"60"/name
        if not file.is_file() or hashlib.sha256(file.read_bytes()).hexdigest()!=digest:
            raise RuntimeError("V3_GEN60_HASH_MISMATCH: "+name)
'''+anchor)
    payload={"background-v3.py":bg.encode(),"v3-startup-runner.py":runner.encode(),"review-ops-v3.py":adapter}
    for n,b in payload.items():compile(b,n,"exec")
    return payload

def preflight(stage):
    for p in stage.rglob("*.py"):compile(p.read_bytes(),str(p),"exec")
    tests=[["release_selftest.py"],["review_recovery_selftest.py"],["notice_selftest.py"],["auth_review_selftest.py"],["policy_pending_selftest.py"],["-m","unittest","test_page_lifecycle","test_python_integration","test_yogiyo_host","test_yogiyo_schedule","test_yogiyo_status"],["yogiyo_browser_selftest.py"],["pilot.py","status"]]
    for args in tests:
        e={**ENV,"KEUNSON_V3_REVIEW_OPS":str(stage/"review_ops.py")}
        r=subprocess.run([str(PY),*args],cwd=stage,env=e,capture_output=True,timeout=120)
        print(r.stdout.decode("utf-8",errors="replace"),flush=True)
        print(r.stderr.decode("utf-8",errors="replace"),flush=True)
        if r.returncode:raise RuntimeError("SELFTEST_FAILED: "+args[0])
        if args[0]=="pilot.py" and json.loads(r.stdout.decode("utf-8")).get("version")!=VERSION:raise RuntimeError("GEN60_VERSION_UNVERIFIED")

def main():
    args=sys.argv[1:]
    install=args==["--install-probe","--portal-permission-confirmed"]
    if args not in ([],["--preflight-only"]) and not install:raise RuntimeError("UNKNOWN_ARGUMENTS")
    if Path.cwd()!=ROOT or not PY.is_file() or not PYW.is_file():raise RuntimeError("STORE_V3_ROOT_OR_PYTHON_MISSING")
    active=json.loads(STATE.read_text(encoding="utf-8-sig"))
    if active.get("generation")!=59 or 60 in active.get("rejected",[]):raise RuntimeError("GEN59_REQUIRED_OR_GEN60_REJECTED")
    if (BASE/"60").exists():raise RuntimeError("GEN60_ALREADY_EXISTS_NO_CHANGE")
    mode=LOCAL/"yogiyo-v3-mode.json"
    proof=LOCAL/"yogiyo-v3-probe.json"
    if install and (mode.exists() or proof.exists()):raise RuntimeError("EXISTING_YOGIYO_STATE_REVIEW_REQUIRED")
    with tempfile.TemporaryDirectory(prefix="stage-gen60-",dir=BASE) as tmp:
        temp=Path(tmp);oldfile=temp/"verified-gen59-installer.py"
        oldfile.write_bytes(download(BASE_REV,BASE_INSTALLER,BASE_INSTALLER_SHA))
        old=runpy.run_path(str(oldfile))
        stage=temp/"release"
        payload=stage_candidate(stage,old,temp)
        preflight(stage)
        print("GEN60_PREFLIGHT_PASSED",flush=True)
        if not install:
            print("PREFLIGHT_ONLY_NO_CHANGE",flush=True)
            return
        backup=ROOT/("backup-gen59-"+time.strftime("%Y%m%d-%H%M%S"))
        backup.mkdir()
        for n in TOOLS:shutil.copy2(ROOT/n,backup/n)
        shutil.copy2(STATE,backup/"active.json")
        old["stop_watch"]()
        try:
            if json.loads(STATE.read_text(encoding="utf-8-sig"))!=active:raise RuntimeError("ACTIVE_STATE_CHANGED")
            for n in TOOLS:same(ROOT/n,(backup/n).read_bytes())
            stage.rename(BASE/"60")
            for n,b in payload.items():atomic(ROOT/n,b)
            atomic(STATE,json.dumps({"generation":60,"previous":59,"rejected":active.get("rejected",[])}).encode())
            LOCAL.mkdir(parents=True,exist_ok=True)
            atomic(mode,json.dumps({"mode":"probe","store_id":"1521681","portal_permission_confirmed":True}).encode())
            old["start"]()
        except Exception:
            for n in TOOLS:atomic(ROOT/n,(backup/n).read_bytes())
            atomic(STATE,(backup/"active.json").read_bytes())
            mode.unlink(missing_ok=True)
            old["start"]()
            raise
    print("GEN60_PROBE_INSTALL_COMPLETE_START_REQUESTED",flush=True)
    print("BACKUP="+str(backup),flush=True)
    print("Probe mode: no review rows or merchant replies are written. Verify the live DB status before enabling collection.",flush=True)

if __name__=="__main__":
    try:main()
    except Exception as e:
        print("GEN60_FAILED: "+str(e),flush=True)
        sys.exit(1)
