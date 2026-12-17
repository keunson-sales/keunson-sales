"""Gen54 manual installer: stage, test, gracefully stop, activate, start. No portal calls in preflight."""
import os, sys, json, hashlib, shutil, subprocess, time, urllib.request, tempfile
from pathlib import Path

ROOT=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot")
BASE=ROOT/'v3-releases'
STATE=BASE/'active.json'
PROFILE=Path(os.environ['LOCALAPPDATA'])/'KeunsonUnifiedV3'/'profiles'/'chromium'
LOCK=PROFILE.parent.parent/'pilot.lock'
REV='6e68703e25458c272a1abfae43cb68a05b1026f2'
URL='https://raw.githubusercontent.com/keunson-sales/keunson-sales/'+REV+'/v3-updates/'
HASHES={"core.py":"6e6860bb50496bd825ebfe371e032bf370080e7bf1c794e56e8f6b40bfbfc0fa","pilot.py":"7a1363d2d3bd7a09065e501f4209a1bb8a4f893d25e86ee0ddae3a3a3364de2f","release_selftest.py":"2099ef773118befdd04a9fb0bc4224711aa07c1980c98d2a218498b535f4076b"}
BASELINE={"core.py":"f12e4d0b7edc724ea1e3deed6e215ac387e5039672c098e0b1121f9896c4c525","pilot.py":"725f59b97f268bee3ed47a41b96bd5a5da5e371ff96a41af6aa88bd6f0a384a8","release_selftest.py":"b51026fddd8eed8a1e524dc18dadb99ff090f0eb8b29b082f4458c730379d354"}
TOOLS={"background-v3.py":["engine-releases/54/background-v3.py","84b9f42fe5b9a8115c9cad44532fbaad603b3c42"],"v3-startup-runner.py":["engine-releases/54/v3-startup-runner.py","1deed91ae35ec07cc0b867f1fca50bc413029514"],"review-ops-v3.py":["engine-releases/53/review_ops.py","8679a0a4bcedfba30f92957317a153b0578c1cd1"]}
PY=ROOT/'.venv/Scripts/python.exe'
PYW=ROOT/'.venv/Scripts/pythonw.exe'
ENV={**os.environ,'KEUNSON_V3_CONFIG':str(ROOT/'config.json'),'PYTHONUTF8':'1','PYTHONDONTWRITEBYTECODE':'1'}
# Do not allow a proxy/redirect to substitute bytes; all files are pinned.
def download(path,expected,git=False):
    with urllib.request.urlopen(urllib.request.Request(URL+path,headers={'User-Agent':'KeunsonGen54Installer','Cache-Control':'no-cache'}),timeout=30) as r:
        data=r.read(1000001)
    if len(data)>1000000:raise RuntimeError('FILE_LIMIT: '+path)
    actual=hashlib.sha1(('blob %d\0'%len(data)).encode()+data).hexdigest() if git else hashlib.sha256(data).hexdigest()
    if actual!=expected:raise RuntimeError('HASH_MISMATCH: '+path)
    compile(data,path,'exec')
    return data

def atomic(path,data):
    temp=path.with_name(path.name+'.gen54-new')
    temp.write_bytes(data)
    os.replace(temp,path)

def snapshot():
    ps=r"""$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $r=@(Get-CimInstance Win32_Process | Where-Object {$_.Name -match '^(chrome|chromium|python|pythonw)(\.exe)?$'} | Select-Object ProcessId,ParentProcessId,Name,CommandLine); ConvertTo-Json -InputObject $r -Compress -Depth 3"""
    r=subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',ps],capture_output=True,timeout=25,check=True)
    rows=json.loads(r.stdout.decode('utf-8-sig'))
    if not isinstance(rows,list):raise RuntimeError('PROCESS_CHECK_FAILED')
    return rows

def related(rows):
    found=[]
    for row in rows:
        if row['ProcessId']==os.getpid():continue
        c=(row.get('CommandLine') or '').lower()
        if str(PROFILE).lower() in c or (str(ROOT).lower() in c and any(s in c for s in ('v3-startup-runner.py','background-v3.py','supervisor.py','pilot.py'))):
            found.append(row)
    return found

def stop_watch():
    rows=snapshot()
    found=related(rows)
    launch=[r for r in found if ('v3-startup-runner.py' in (r.get('CommandLine') or '').lower() or ('background-v3.py' in (r.get('CommandLine') or '').lower() and '--watch' in (r.get('CommandLine') or '').lower()))]
    if found and not launch:raise RuntimeError('V3_OTHER_TASK_RUNNING_NO_CHANGE')
    flags=[ROOT/('v3-review-stop-%d.flag'%r['ProcessId']) for r in launch]
    for flag in flags:flag.touch()
    end=time.monotonic()+150
    while time.monotonic()<end:
        if not related(snapshot()) and not LOCK.exists():
            for flag in flags:flag.unlink(missing_ok=True)
            return
        time.sleep(2)
    for flag in flags:flag.unlink(missing_ok=True)
    raise RuntimeError('V3_STOP_NOT_VERIFIED_NO_INSTALL; check existing watcher')

def start():
    subprocess.Popen([str(PYW),str(ROOT/'v3-startup-runner.py')],cwd=ROOT,env=ENV,creationflags=0x08000000)

def preflight(stage):
    for p in stage.rglob('*.py'):compile(p.read_bytes(),str(p),'exec')
    for args in (['release_selftest.py'],['pilot.py','status']):
        e={**ENV,'KEUNSON_V3_REVIEW_OPS':str(stage/'review_ops.py')}
        r=subprocess.run([str(PY),*args],cwd=stage,env=e,capture_output=True,timeout=90)
        print(r.stdout.decode('utf-8',errors='replace'),flush=True)
        if r.returncode:
            print(r.stderr.decode('utf-8',errors='replace'),flush=True)
            raise RuntimeError('SELFTEST_FAILED: '+args[0])
        if args[0]=='pilot.py':
            status=json.loads(r.stdout.decode('utf-8'))
            if status.get('version')!='0.3.54-review-portal-order':raise RuntimeError('VERSION_UNVERIFIED')

def main():
    if Path.cwd()!=ROOT or not PY.is_file() or not PYW.is_file():raise RuntimeError('V3_ROOT_OR_PYTHON_MISSING')
    old=json.loads(STATE.read_text(encoding='utf-8-sig'))
    if old.get('generation')!=53 or 54 in old.get('rejected',[]):raise RuntimeError('GEN53_REQUIRED_OR_GEN54_REJECTED')
    if (BASE/'54').exists():raise RuntimeError('GEN54_DIRECTORY_EXISTS_NO_CHANGE')
    if not all((ROOT/n).is_file() for n in TOOLS):raise RuntimeError('EXISTING_TOOL_MISSING')
    for name,digest in BASELINE.items():
        path=BASE/'53'/name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
            raise RuntimeError('GEN53_BASELINE_HASH_MISMATCH: '+name)
    backup=ROOT/('backup-gen53-'+time.strftime('%Y%m%d-%H%M%S'))
    activated=False
    preflight_only=sys.argv[1:]==['--preflight-only']
    if sys.argv[1:] and not preflight_only:raise RuntimeError('UNKNOWN_INSTALL_ARGUMENT')
    with tempfile.TemporaryDirectory(prefix='stage-gen54-',dir=BASE) as tmp:
        stage=Path(tmp)/'release'
        shutil.copytree(BASE/'53',stage,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
        for name,sha in HASHES.items():
            (stage/name).write_bytes(download('engine-releases/54/'+name,sha))
        payload={name:download(path,sha,True) for name,(path,sha) in TOOLS.items()}
        (stage/'review_ops.py').write_bytes(payload['review-ops-v3.py'])
        preflight(stage)
        print('GEN54_PREFLIGHT_PASSED',flush=True)
        if preflight_only:
            print('PREFLIGHT_ONLY_NO_CHANGE',flush=True)
            return
        backup.mkdir()
        for name in TOOLS:shutil.copy2(ROOT/name,backup/name)
        shutil.copy2(STATE,backup/'active.json')
        # Existing collector is stopped only after the candidate passes all local tests.
        stop_watch()
        print('GEN53_STOPPED_VERIFIED',flush=True)
        try:
            if json.loads(STATE.read_text(encoding='utf-8-sig'))!=old:raise RuntimeError('ACTIVE_STATE_CHANGED')
            stage.rename(BASE/'54')
            for name,data in payload.items():atomic(ROOT/name,data)
            atomic(STATE,json.dumps({'generation':54,'previous':53,'rejected':old.get('rejected',[])}).encode())
            activated=True
            start()
        except Exception:
            # Only rollback activation/install errors, not merchant login/access or uncertain writes.
            for name in TOOLS:atomic(ROOT/name,(backup/name).read_bytes())
            atomic(STATE,(backup/'active.json').read_bytes())
            start()
            raise
    if activated:
        print('GEN54_INSTALL_COMPLETE_START_REQUESTED',flush=True)
        print('BACKUP='+str(backup),flush=True)
        print('Check v3-startup-status.json and live DB report before calling the update successful.',flush=True)
        print('V2 not changed; existing Gen53 files and startup backup preserved.',flush=True)

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('GEN54_INSTALL_FAILED: '+str(e),flush=True)
        sys.exit(1)
