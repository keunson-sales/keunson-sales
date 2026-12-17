"""Start the installed V3 watch once at Windows user logon, without updating it."""
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import runpy
import subprocess
import sys
import time
import traceback

ROOT = Path(__file__).resolve().parent
BASE = Path(os.environ["LOCALAPPDATA"]) / "KeunsonUnifiedV3"
PROFILE = BASE / "profiles" / "chromium"
STATUS = ROOT / "v3-startup-status.json"
LOG = ROOT / "v3-startup.log"
ARGS = ["--target", "baemin.watch", "--watch", "--ad-write", "--bid-write"]
EXPECTED = {"generation":54,"core.py":"6e6860bb50496bd825ebfe371e032bf370080e7bf1c794e56e8f6b40bfbfc0fa","pilot.py":"7a1363d2d3bd7a09065e501f4209a1bb8a4f893d25e86ee0ddae3a3a3364de2f","release_selftest.py":"2099ef773118befdd04a9fb0bc4224711aa07c1980c98d2a218498b535f4076b"}
ADAPTER_HASH = "4de0a2f746bc0320dca9aa46904c0c39438397d563f7334c4995659b32fb9a59"

def status(code, **extra):
    data = {"code": code, "at": time.strftime("%Y-%m-%d %H:%M:%S"), **extra}
    tmp = STATUS.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False) + "\n", encoding="utf-8")
    os.replace(tmp, STATUS)
    print(json.dumps(data, ensure_ascii=False), flush=True)

def process_snapshot():
    cmd = r"""$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8
$all=@(Get-CimInstance Win32_Process | Where-Object {$_.Name -match '^(chrome|chromium|python|pythonw)(\.exe)?$'} | Select-Object ProcessId,ParentProcessId,Name,CommandLine)
$b=(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToUniversalTime()
ConvertTo-Json -InputObject @{processes=$all;boot=$b.ToString('o')} -Compress -Depth 4"""
    r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", cmd], capture_output=True, timeout=25, creationflags=0x08000000)
    if r.returncode or not r.stdout.strip():
        raise RuntimeError("PROCESS_CHECK_FAILED")
    value = json.loads(r.stdout.decode("utf-8-sig"))
    if not isinstance(value.get("processes"), list) or not value.get("boot"):
        raise RuntimeError("PROCESS_CHECK_FAILED")
    return value

def running(snapshot):
    profile = os.path.normcase(str(PROFILE))
    root = os.path.normcase(str(ROOT))
    runner = os.path.normcase(str(ROOT / "v3-startup-runner.py"))
    rows = {item["ProcessId"]: item for item in snapshot["processes"]}
    own = os.getpid()
    # Windows venv pythonw.exe may launch a second pythonw.exe with the same
    # script path. Ignore ONLY the current process and its matching Python
    # launcher ancestors, not siblings or independently started collectors.
    ignore = {own}
    pid = rows.get(own, {}).get("ParentProcessId", os.getppid())
    while pid in rows and pid not in ignore:
        item = rows[pid]
        command = os.path.normcase(item.get("CommandLine") or "")
        if not re.fullmatch(r"pythonw?(?:\.exe)?", item.get("Name", ""), re.I) or runner not in command:
            break
        ignore.add(pid)
        pid = item.get("ParentProcessId")
    matches = []
    for item in snapshot["processes"]:
        if item["ProcessId"] in ignore:
            continue
        c = os.path.normcase(item.get("CommandLine") or "")
        reason = ("V3_BROWSER_PROFILE" if profile in c else
                  "V3_PYTHON_PROCESS" if root in c and any(x in c for x in ("background-v3.py", "v3-startup-runner.py", "supervisor.py")) else None)
        if reason:
            matches.append({"pid": item["ProcessId"], "name": item["Name"], "reason": reason})
    return matches

def check_lock(snapshot):
    lock = BASE / "pilot.lock"
    if not lock.exists():
        return
    from datetime import datetime
    boot = datetime.fromisoformat(snapshot["boot"].replace("Z", "+00:00")).timestamp()
    if lock.stat().st_mtime >= boot:
        raise RuntimeError("PILOT_LOCK_PRESENT_CURRENT_BOOT")
    # Never remove a current-boot lock, or a lock while another V3 is visible.
    fresh = process_snapshot()
    if running(fresh):
        raise RuntimeError("V3_ALREADY_RUNNING")
    if not lock.exists():
        return
    if lock.is_symlink() or lock.stat().st_mtime >= boot:
        raise RuntimeError("PILOT_LOCK_RECHECK_FAILED")
    stale = BASE / ("pilot.lock.before-boot-" + time.strftime("%Y%m%d-%H%M%S"))
    if stale.exists():
        raise RuntimeError("STALE_LOCK_BACKUP_EXISTS")
    lock.rename(stale)
    status("STALE_PREBOOT_LOCK_PRESERVED")

def main():
    if ROOT != Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot"):
        raise RuntimeError("V3_ROOT_MISMATCH")
    for f in ("background-v3.py", "supervisor.py", "review-ops-v3.py"):
        if not (ROOT / f).is_file():
            raise RuntimeError("V3_FILE_MISSING: " + f)
    active = json.loads((ROOT / "v3-releases" / "active.json").read_text(encoding="utf-8-sig"))
    if active.get("generation") != EXPECTED["generation"]:
        raise RuntimeError("V3_GENERATION_REVIEW_REQUIRED")
    release=ROOT/"v3-releases"/str(EXPECTED["generation"])
    for name,digest in EXPECTED.items():
        if name=="generation":continue
        path=release/name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
            raise RuntimeError("V3_ENGINE_HASH_MISMATCH: "+name)
    adapter = ROOT / "review-ops-v3.py"
    if hashlib.sha256(adapter.read_bytes()).hexdigest() != ADAPTER_HASH:
        raise RuntimeError("V3_ADAPTER_HASH_MISMATCH")
    compile(adapter.read_bytes(), str(adapter), "exec")
    compile((ROOT / "background-v3.py").read_bytes(), str(ROOT / "background-v3.py"), "exec")
    snap = process_snapshot()
    found = running(snap)
    if found:
        status("V3_ALREADY_RUNNING", processes=found)
        return 0
    check_lock(snap)
    found = running(process_snapshot())
    if found:
        status("V3_ALREADY_RUNNING", processes=found)
        return 0
    status("V3_STARTING", generation=54, target="baemin.watch")
    sys.argv = [str(ROOT / "background-v3.py"), *ARGS]
    try:
        runpy.run_path(str(ROOT / "background-v3.py"), run_name="__main__")
        code = 0
    except SystemExit as e:
        code = e.code if isinstance(e.code, int) else 1
        if e.code and not isinstance(e.code, int):
            print(str(e.code), flush=True)
    status("V3_EXITED_REVIEW_REQUIRED" if code else "V3_STOPPED", exit_code=code)
    # No automatic restart on an access restriction, login failure or unexpected exit.
    return code

if __name__ == "__main__":
    if LOG.exists() and LOG.stat().st_size > 2000000:
        os.replace(LOG, ROOT / "v3-startup.previous.log")
    # Existing detailed collection log is written by background-v3.py.
    with LOG.open("a", encoding="utf-8", buffering=1) as stream:
        sys.stdout = stream
        sys.stderr = stream
        try:
            result = main()
        except Exception as e:
            status("V3_STARTUP_STOPPED", error=str(e)[:250])
            traceback.print_exc()
            result = 1
    sys.exit(result)
