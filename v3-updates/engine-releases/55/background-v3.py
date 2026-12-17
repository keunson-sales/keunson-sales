"""One-shot V3 test on a separate Windows desktop; no engine updates."""
import argparse
import ctypes as C
from ctypes import wintypes as W
import json
import os
from pathlib import Path
import subprocess
import sys
import time
import msvcrt

U=C.WinDLL("user32",use_last_error=True)
K=C.WinDLL("kernel32",use_last_error=True)
class Startup(C.Structure):
    _fields_=[("cb",W.DWORD),("lpReserved",W.LPWSTR),("lpDesktop",W.LPWSTR),
              ("lpTitle",W.LPWSTR),("dwX",W.DWORD),("dwY",W.DWORD),
              ("dwXSize",W.DWORD),("dwYSize",W.DWORD),("dwXCountChars",W.DWORD),
              ("dwYCountChars",W.DWORD),("dwFillAttribute",W.DWORD),("dwFlags",W.DWORD),
              ("wShowWindow",W.WORD),("cbReserved2",W.WORD),("lpReserved2",C.c_void_p),
              ("hStdInput",W.HANDLE),("hStdOutput",W.HANDLE),("hStdError",W.HANDLE)]
class Proc(C.Structure):
    _fields_=[("hProcess",W.HANDLE),("hThread",W.HANDLE),("dwProcessId",W.DWORD),("dwThreadId",W.DWORD)]
U.CreateDesktopW.argtypes=[W.LPCWSTR,W.LPCWSTR,C.c_void_p,W.DWORD,W.DWORD,C.c_void_p]
U.CreateDesktopW.restype=W.HANDLE
U.CloseDesktop.argtypes=[W.HANDLE]
U.CloseDesktop.restype=W.BOOL
K.CreateProcessW.argtypes=[W.LPCWSTR,W.LPWSTR,C.c_void_p,C.c_void_p,W.BOOL,W.DWORD,C.c_void_p,W.LPCWSTR,C.POINTER(Startup),C.POINTER(Proc)]
K.CreateProcessW.restype=W.BOOL
K.WaitForSingleObject.argtypes=[W.HANDLE,W.DWORD]
K.WaitForSingleObject.restype=W.DWORD
K.GetExitCodeProcess.argtypes=[W.HANDLE,C.POINTER(W.DWORD)]
K.GetExitCodeProcess.restype=W.BOOL
K.CloseHandle.argtypes=[W.HANDLE]
K.CloseHandle.restype=W.BOOL
ENUM=C.WINFUNCTYPE(W.BOOL,W.HWND,W.LPARAM)
U.EnumDesktopWindows.argtypes=[W.HANDLE,ENUM,W.LPARAM]
U.EnumDesktopWindows.restype=W.BOOL
U.GetClassNameW.argtypes=[W.HWND,W.LPWSTR,C.c_int]
U.GetClassNameW.restype=C.c_int

def browser_windows(desktop):
    found=[]
    @ENUM
    def inspect(hwnd,unused):
        buf=C.create_unicode_buffer(256)
        U.GetClassNameW(hwnd,buf,len(buf))
        if buf.value=="Chrome_WidgetWin_1":found.append(1)
        return True
    if not U.EnumDesktopWindows(desktop,inspect,0):return 0
    return len(found)

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--date")
    p.add_argument("--ad-write",action="store_true",help="Only after the V2 Baemin ad writer has stopped")
    p.add_argument("--bid-write",action="store_true",help="Apply owner schedule; only after V2 bid writer is stopped")
    p.add_argument("--watch",action="store_true",help="Keep the review tab and DB tab alive; refresh every ten minutes")
    p.add_argument("--target",choices=("baemin.scan","baemin.watch","baemin.ads","baemin.reviews","baemin.settlement"),default="baemin.scan")
    args=p.parse_args()
    from datetime import date
    day=date.fromisoformat(args.date).isoformat() if args.date else None
    if args.watch and args.target not in ("baemin.reviews","baemin.watch"):p.error("--watch requires baemin.reviews or baemin.watch")
    if args.ad_write and args.target not in ("baemin.ads","baemin.watch"):p.error("--ad-write requires baemin.ads or baemin.watch")
    if args.bid_write and (not args.watch or not args.ad_write or args.target!="baemin.watch"):p.error("--bid-write requires baemin.watch --watch --ad-write")
    if args.date and args.target!='baemin.settlement':p.error('--date is only for settlement')
    root=Path(__file__).resolve().parent
    if not (root/"supervisor.py").is_file():
        raise SystemExit("Run from the V3 pilot directory.")
    active=json.loads((root/"v3-releases"/"active.json").read_text(encoding="utf-8"))
    if active.get("generation") not in (22,23,24,25,26,27,28,29,30,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55) or (active.get("generation")==22 and args.target!="baemin.settlement"):
        raise SystemExit("Install the supported V3 generation.")
    if args.watch and (active.get("generation") not in (34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55) or (args.target=="baemin.watch" and active.get("generation") not in (35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55))):raise SystemExit("Install Gen35 for combined watch.")
    if args.ad_write and active.get("generation") not in (37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55):raise SystemExit("Install Gen37 first.")
    os.environ.pop("KEUNSON_V3_REVIEW_OPS",None)
    if active.get("generation") in (43,44,45,46,47,48,49,50,51,52,53,54,55):
        import hashlib
        adapter=root/"review-ops-v3.py"
        if not adapter.is_file() or hashlib.sha256(adapter.read_bytes()).hexdigest()!={43:"c505d85e9f71b397514d3824274125440019750552e472701308a59dc94b238b",44:"69d4f08fdf3114a09f2fcbf06bb7a5fbd8e2fbf40b747a389ff5b214999a40c0",45:"3b89174b3485e54cc41c4085597ab391b1c0ac7661f5ae3acfb4e61f51e0d54a",46:"04e3e2ddc67e136a2fcfe7092c02e2c45f53cc26490f4ce3edfb89e86bcd77a2",47:"9edb03065d6e809580d18c1abb13defc20e64c5fce65f0d3d47ec4c1e33ed10b",48:"6267656ea18873a1350796e0ebb3feba214a85e0f777967d27cd82d4086f8173",49:"f247983ddc8d97ee1f0791cf04c27632c0246d6e5703e03e0c17bea7b06f82dd",50:"00028cecbb8398faccdebffb0828b7ef45511b7028b6cf895e51fc9708a83f89",51:"551bd46db1b531d4e0efa84366328c87d5e2e758d98fca195add88396f72bc98",52:"4de0a2f746bc0320dca9aa46904c0c39438397d563f7334c4995659b32fb9a59",53:"4de0a2f746bc0320dca9aa46904c0c39438397d563f7334c4995659b32fb9a59",54:"4de0a2f746bc0320dca9aa46904c0c39438397d563f7334c4995659b32fb9a59",55:"67f4f0f5d29bc8f42df9835c1874574614c33f982d955f3cd76604209839833e"}[active["generation"]]:
            raise SystemExit("Install the matching verified review-ops-v3.py first.")
        compile(adapter.read_bytes(),str(adapter),"exec")
        os.environ["KEUNSON_V3_REVIEW_OPS"]=str(adapter)
    if args.bid_write and active.get("generation") not in (50,51,52,53,54,55):raise SystemExit("Install Gen50 first.")
    os.environ["KEUNSON_V3_BID_WRITE"]="1" if args.bid_write else "0"
    name="KeunsonV3Test_"+str(os.getpid())
    stop_file=root/("v3-review-stop-"+str(os.getpid())+".flag")
    stop_file.unlink(missing_ok=True)
    desk=U.CreateDesktopW(name,None,None,0,0x01ff,None)
    if not desk:raise C.WinError(C.get_last_error())
    pi=Proc()
    log=root/("background-"+args.target.replace(".","-")+(("-"+day) if day else "")+".log")
    # Normal headed Chromium, same V3 profile, no restriction bypass.
    # Never switch the user's desktop; never retry a rejected portal.
    print(json.dumps({"code":"DESKTOP_CREATED","date":day,"desktop":name}),flush=True)
    try:
        with log.open("wb") as out, open(os.devnull,"rb") as inp:
            ih=msvcrt.get_osfhandle(inp.fileno())
            oh=msvcrt.get_osfhandle(out.fileno())
            os.set_handle_inheritable(ih,True)
            os.set_handle_inheritable(oh,True)
            si=Startup()
            si.cb=C.sizeof(si)
            si.lpDesktop="winsta0\\"+name
            si.dwFlags=0x100
            si.hStdInput=ih
            si.hStdOutput=oh
            si.hStdError=oh
            child_python=Path(sys.executable)
            if child_python.name.lower()=="pythonw.exe":child_python=child_python.with_name("python.exe")
            if not child_python.is_file():raise RuntimeError("CONSOLE_PYTHON_MISSING")
            cmd=[str(child_python),"-u",str(root/"supervisor.py"),"run","auto",args.target,"--single-store-confirmed"]
            if day:cmd.extend(["--date",day])
            os.environ["PYTHONUTF8"]="1"
            os.environ["KEUNSON_V3_AD_WRITE"]="1" if args.ad_write else "0"
            if args.watch:
                os.environ["KEUNSON_V3_REVIEW_WATCH"]="1"
                os.environ["KEUNSON_V3_STOP_FILE"]=str(stop_file)
            command=C.create_unicode_buffer(subprocess.list2cmdline(cmd))
            try:
                ok=K.CreateProcessW(str(child_python),command,None,None,True,0x08000000,None,str(root),C.byref(si),C.byref(pi))
                if not ok:raise C.WinError(C.get_last_error())
            finally:
                os.set_handle_inheritable(ih,False)
                os.set_handle_inheritable(oh,False)
            K.CloseHandle(pi.hThread)
            pi.hThread=None
            observed=0
            offset=0
            while True:
                try:
                    observed=max(observed,browser_windows(desk))
                    result=K.WaitForSingleObject(pi.hProcess,250)
                    with log.open('rb') as reader:
                        reader.seek(offset)
                        chunk=reader.read()
                        end=chunk.rfind(b'\n')
                        if end>=0:
                            print(chunk[:end+1].decode('utf-8',errors='replace'),end='',flush=True)
                            offset+=end+1
                    if result==0:break
                    if result!=258:raise C.WinError(C.get_last_error())
                except KeyboardInterrupt:
                    if args.watch:
                        stop_file.touch()
                        print('REVIEW_WATCH_STOP_REQUESTED',flush=True)
                    else:raise
            code=W.DWORD()
            if not K.GetExitCodeProcess(pi.hProcess,C.byref(code)):
                raise C.WinError(C.get_last_error())
        with log.open("rb") as reader:
            reader.seek(offset)
            print(reader.read().decode("utf-8",errors="replace"),end="",flush=True)
        print(json.dumps({"code":"DESKTOP_TEST_FINISHED","child_exit":code.value,"chromium_windows_observed":observed,"date":day}),flush=True)
        return code.value
    finally:
        if pi.hThread:K.CloseHandle(pi.hThread)
        if pi.hProcess:K.CloseHandle(pi.hProcess)
        U.CloseDesktop(desk)
        if args.watch:stop_file.unlink(missing_ok=True)

if __name__=="__main__":
    sys.exit(main())
