"""Gen66 conservative lean browser update, verified base, offline tests, safe activation. No portal work by installer."""
import ast, hashlib, json, os, pathlib, re, shutil, subprocess, sys, time, importlib.util, base64, gzip, tempfile
from pathlib import Path
ROOT=Path(r'C:\KeunsonUnifiedV3\keunson-v3-pilot')
BASE=ROOT/'v3-releases'
TASK='KeunsonV3BaeminStartup'
OLD_BACKGROUND='efbe9ef0b4776d5fc6e2df707fedf1b56a5bcbbb41bc6bdf1bac4f3150e66b8c'
NEW_BACKGROUND='73f66a0b7fc507879e45ff0140a3e85e1fd93b8f3fa94260f2cd2b9ecfbe8da4'
OLD_RUNNER='8aff04f02add5c6e96f39ce6cae076e58c8eb7dc25fba8078d82a570f7016deb'
NEW_RUNNER='12b6cb254107da02ab6eb84c1d8f17e3243c951b60dd3920f4f9dfbe08bd6898'
SUPERVISOR='015b60c2caf480ef79b263c4b3ca847117f5aafac95c1ef8fa1497410bfb8922'

ADAPTER="67f4f0f5d29bc8f42df9835c1874574614c33f982d955f3cd76604209839833e"

def digest(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def verify(p,sha):
    if not p.is_file() or digest(p)!=sha:raise RuntimeError('HASH_MISMATCH: '+str(p))
def ps(command):
    r=subprocess.run(['powershell.exe','-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; "+command],capture_output=True,timeout=30,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
    if r.returncode:raise RuntimeError('POWERSHELL_FAILED: '+r.stderr.decode('utf8',errors='replace')[-300:])
    return r.stdout.decode('utf-8-sig').strip()
def task_info():
    return json.loads(ps("$t=@(Get-ScheduledTask -TaskName 'KeunsonV3BaeminStartup'); if($t.Count -ne 1){throw 'TASK_NOT_UNIQUE'}; ConvertTo-Json -Compress -Depth 4 -InputObject @{path=$t[0].TaskPath;state=[string]$t[0].State;actions=@($t[0].Actions | Select-Object Execute,Arguments)}"))
def task_cmd(verb,task):
    path=task['path'].replace("'","''")
    ps(f"{verb}-ScheduledTask -TaskName '{TASK}' -TaskPath '{path}' | Out-Null")
def snapshot():
    rows=json.loads(ps("ConvertTo-Json -Compress -Depth 3 -InputObject @(Get-CimInstance Win32_Process | Where-Object {$_.Name -match '^(chrome|chromium|python|pythonw)(\\.exe)?$'} | Select-Object ProcessId,ParentProcessId,Name,CommandLine)"))
    return rows if isinstance(rows,list) else [rows]
def processes():
    root=os.path.normcase(str(ROOT)); profile=os.path.normcase(str(Path(os.environ['LOCALAPPDATA'])/'KeunsonUnifiedV3'/'profiles'/'chromium')); runner=os.path.normcase(str(ROOT/'v3-startup-runner.py'))
    found=[]; runners=[]
    for row in snapshot():
        c=os.path.normcase(row.get('CommandLine') or ''); pid=row['ProcessId']
        if pid==os.getpid():continue
        if profile in c or (root in c and any(x in c for x in ('background-v3.py','v3-startup-runner.py','supervisor.py'))) or ('pilot.py' in c and 'baemin.watch' in c):
            found.append(pid)
        if runner in c and re.fullmatch(r'pythonw?(?:\.exe)?',row.get('Name',''),re.I):runners.append(pid)
    return found,runners

def atomic(path,data):
    tmp=path.with_name(path.name+'.gen66-tmp');tmp.write_bytes(data);os.replace(tmp,path)
PATCH_DATA=(Path(__file__).resolve().parent/'gen66-patch.b64').read_text(encoding='ascii')

def manifest_from_runner(b):
    tree=ast.parse(b.decode('utf-8-sig'))
    for node in tree.body:
        if isinstance(node,ast.Assign) and any(isinstance(t,ast.Name) and t.id=='EXPECTED' for t in node.targets):
            return ast.literal_eval(node.value)
    raise RuntimeError('RUNNER_MANIFEST_MISSING')

def prepare_background(b):
    if hashlib.sha256(b).hexdigest()!=OLD_BACKGROUND:raise RuntimeError('BACKGROUND_HASH_MISMATCH')
    if b.count(b',64,65)')!=6:raise RuntimeError('BACKGROUND_LAYOUT_CHANGED')
    b=b.replace(b',64,65)',b',64,65,66)')
    a=('65:"'+ADAPTER+'"}').encode()
    if b.count(a)!=1:raise RuntimeError('ADAPTER_ALLOWLIST_CHANGED')
    b=b.replace(a,a[:-1]+(',66:"'+ADAPTER+'"}').encode())
    if hashlib.sha256(b).hexdigest()!=NEW_BACKGROUND:raise RuntimeError('NEW_BACKGROUND_HASH_MISMATCH')
    compile(b,'background-v3.py','exec');return b

def prepare_release(runner,source,stage):
    old=manifest_from_runner(runner)
    if old.get('generation')!=65:raise RuntimeError('GEN65_RUNNER_REQUIRED')
    for name,h in old.items():
        if name!='generation':verify(source/name,h)
    patch=json.loads(gzip.decompress(base64.b64decode(PATCH_DATA)))
    shutil.copytree(source,stage,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
    expected={**old,'generation':66}
    for name,spec in patch['changes'].items():
        verify(stage/name,spec['old'])
        lines=(stage/name).read_bytes().decode('utf8').splitlines(keepends=True)
        for i,j,new in reversed(spec['edits']):lines[i:j]=[new]
        (stage/name).write_bytes(''.join(lines).encode('utf8'));verify(stage/name,spec['new']);expected[name]=spec['new']
    (stage/'test_gen66.py').write_bytes(patch['test'].encode('utf8'));verify(stage/'test_gen66.py',patch['test_sha']);expected['test_gen66.py']=patch['test_sha']
    new_runner=re.sub(r'^EXPECTED = .*$',lambda m:'EXPECTED = '+repr(expected),runner.decode().replace('\r\n','\n'),flags=re.M).replace('V3_GEN65_HASH_MISMATCH','V3_GEN66_HASH_MISMATCH').replace('generation=65, target="baemin.watch"','generation=66, target="baemin.watch"').encode()
    if hashlib.sha256(new_runner).hexdigest()!=NEW_RUNNER:raise RuntimeError('NEW_RUNNER_HASH_MISMATCH')
    compile(new_runner,'v3-startup-runner.py','exec')
    for name,h in expected.items():
        if name!='generation':verify(stage/name,h)
    for f in stage.rglob('*.py'):compile(f.read_bytes(),str(f),'exec')
    return new_runner,expected

def offline_tests(stage,sv):
    sv.validate(stage)
    env={k:v for k,v in os.environ.items() if not k.startswith('KEUNSON_V3_')}
    env.update({'KEUNSON_V3_CONFIG':str(ROOT/'config.json'),'PYTHONUTF8':'1','PYTHONDONTWRITEBYTECODE':'1'})
    for args in (['auth_review_selftest.py'],['-m','unittest','test_page_lifecycle','test_python_integration','test_yogiyo_host','test_yogiyo_schedule','test_yogiyo_status','test_gen61.Maintenance','test_gen61.Status','test_gen61.DatePure','test_gen62.Recovery','test_gen63.Retry','test_gen63.Workflow','test_gen64.Apply','test_gen64.Review','test_gen65.Progress','test_gen66.Lean']):
        r=subprocess.run([sys.executable,*args],cwd=stage,env=env,capture_output=True,text=True,encoding='utf8',errors='replace',timeout=90,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        if r.returncode:print(r.stdout[-2000:]);print(r.stderr[-2000:]);raise RuntimeError('LOCAL_SELFTEST_FAILED')
        print('PASS: '+' '.join(args),flush=True)

def main():
    if os.name!='nt' or not ROOT.is_dir():raise RuntimeError('STORE_V3_ROOT_REQUIRED')
    active=BASE/'active.json';runner=ROOT/'v3-startup-runner.py';bg=ROOT/'background-v3.py';source=BASE/'65';dest=BASE/'66'
    before=active.read_bytes();state=json.loads(before.decode('utf8'))
    if state.get('generation')==66:
        verify(runner,NEW_RUNNER);verify(bg,NEW_BACKGROUND)
        for name,h in manifest_from_runner(runner.read_bytes()).items():
            if name!='generation':verify(dest/name,h)
        print('GEN66_ALREADY_ACTIVE; LIVE_COLLECTION_NOT_YET_VERIFIED',flush=True);return
    if state.get('generation')!=65 or not isinstance(state.get('rejected'),list) or 66 in state['rejected']:raise RuntimeError('ACTIVE_GEN65_REQUIRED')
    verify(runner,OLD_RUNNER);verify(bg,OLD_BACKGROUND);verify(ROOT/'review-ops-v3.py',ADAPTER);verify(ROOT/'supervisor.py',SUPERVISOR)
    next_bg=prepare_background(bg.read_bytes())
    spec=importlib.util.spec_from_file_location('v3_supervisor_verified',ROOT/'supervisor.py');sv=importlib.util.module_from_spec(spec);spec.loader.exec_module(sv)
    # Stage and validate while the currently running collector remains untouched.
    with tempfile.TemporaryDirectory(dir=BASE,prefix='gen66-stage-') as tmp:
        stage=Path(tmp)/'release';next_runner,expected=prepare_release(runner.read_bytes(),source,stage)
        offline_tests(stage,sv)
        if active.read_bytes()!=before:raise RuntimeError('ACTIVE_CHANGED_DURING_STAGE')
        if dest.exists():
            for name,h in expected.items():
                if name!='generation':verify(dest/name,h)
        else:stage.rename(dest)
    print('GEN66_ENGINE_VERIFIED',flush=True)
    task=task_info()
    if task['state']=='Disabled':raise RuntimeError('STARTUP_TASK_DISABLED_REVIEW_REQUIRED')
    action=task.get('actions',[])
    if len(action)!=1 or os.path.normcase(str(runner)) not in os.path.normcase(action[0].get('Arguments') or ''):raise RuntimeError('STARTUP_TASK_ACTION_UNVERIFIED')
    flags=[];disabled=False;switched=False;start_requested=False
    lock=Path(os.environ['LOCALAPPDATA'])/'KeunsonUnifiedV3'/'pilot.lock'
    backup=ROOT/('gen66-backup-'+time.strftime('%Y%m%d-%H%M%S'))
    try:
        task_cmd('Disable',task);disabled=True
        found,runners=processes()
        if (found or lock.exists()) and not runners:
            print('V3_STOP_IN_PROGRESS_CHECKING',flush=True)
            deadline=time.monotonic()+45
            while time.monotonic()<deadline and (processes()[0] or lock.exists()):time.sleep(2)
            if processes()[0] or lock.exists():raise RuntimeError('V3_RUNNING_OWNER_UNVERIFIED_NO_FORCE_STOP')
        if runners:
            for pid in runners:
                flag=ROOT/('v3-review-stop-'+str(pid)+'.flag')
                if not flag.exists():flag.touch();flags.append(flag)
            print('GEN65_GRACEFUL_STOP_REQUESTED',flush=True)
            deadline=time.monotonic()+300
            while time.monotonic()<deadline:
                found,_=processes()
                if not found and not lock.exists():break
                time.sleep(2)
            else:raise RuntimeError('GEN65_STOP_NOT_CONFIRMED_NO_FORCE_STOP')
        found,_=processes()
        if found or lock.exists():raise RuntimeError('V3_STILL_RUNNING')
        # Explicit portal/auth restriction exits require operator review, not an automatic restart.
        status_path=ROOT/'v3-startup-status.json'
        if status_path.exists():
            status=json.loads(status_path.read_text(encoding='utf-8-sig'))
            if status.get('code') not in ('V3_STOPPED','V3_ALREADY_RUNNING'):raise RuntimeError('STARTUP_STATUS_REVIEW_REQUIRED: '+str(status.get('code')))
            if runners and status.get('code')!='V3_STOPPED':raise RuntimeError('GRACEFUL_STOP_STATUS_UNVERIFIED')
        elif runners:raise RuntimeError('STOP_STATUS_MISSING')
        with sv.lock():
            if active.read_bytes()!=before or processes()[0] or lock.exists():raise RuntimeError('ACTIVE_CHANGED_OR_RUNNING')
            backup.mkdir()
            for f in (active,runner,bg):shutil.copy2(f,backup/f.name)
            try:
                atomic(bg,next_bg);atomic(runner,next_runner)
                atomic(active,json.dumps({**state,'generation':66,'previous':65}).encode('utf8'))
                verify(bg,NEW_BACKGROUND);verify(runner,NEW_RUNNER)
                if sv.current()['generation']!=66:raise RuntimeError('ACTIVE_GENERATION_VERIFY_FAILED')
                switched=True
            except Exception:
                for f in (active,runner,bg):atomic(f,(backup/f.name).read_bytes())
                print('GEN65_FILES_RESTORED',flush=True);raise
        print('GEN66_ACTIVATED: '+str(backup),flush=True)
        task_cmd('Enable',task);disabled=False
        start=time.time();task_cmd('Start',task);start_requested=True
        print('GEN66_START_REQUESTED; CHECKING_LIVE_HEARTBEAT',flush=True)
        from datetime import datetime
        log=ROOT/'background-baemin-watch.log';deadline=time.monotonic()+180
        while time.monotonic()<deadline:
            if log.exists() and log.stat().st_mtime>=start:
                for line in reversed(log.read_text(encoding='utf8',errors='replace').splitlines()[-300:]):
                    try:e=json.loads(line)
                    except ValueError:continue
                    if e.get('version')=='0.3.66-lean-browser' and e.get('code')=='WATCH_HEARTBEAT_REPORTED' and datetime.fromisoformat(e['at'].replace('Z','+00:00')).timestamp()>=start and task_info()['state']=='Running':
                        print('GEN66_LIVE_HEARTBEAT_VERIFIED',flush=True);return
            if status_path.exists() and status_path.stat().st_mtime>=start:
                st=json.loads(status_path.read_text(encoding='utf-8-sig'))
                if st.get('code') in ('V3_ALREADY_RUNNING','V3_STARTUP_STOPPED','V3_EXITED_REVIEW_REQUIRED','V3_STOPPED'):break
            time.sleep(3)
        print('GEN66_LIVE_NOT_VERIFIED; DO_NOT_FORCE_RESTART',flush=True)
        if status_path.exists():print(status_path.read_text(encoding='utf-8-sig'),flush=True)
        raise RuntimeError('LIVE_HEARTBEAT_NOT_VERIFIED')
    finally:
        try:
            if not processes()[0] and not lock.exists():
                for f in flags:f.unlink(missing_ok=True)
        finally:
            if disabled:
                task_cmd('Enable',task)
        if not switched and backup.exists():print('BACKUP: '+str(backup),flush=True)
        if not switched:print('GEN66_NOT_ACTIVATED; CHECK_GEN65_STATE_BEFORE_RESTART',flush=True)
        elif not start_requested:print('GEN66_ACTIVE; START_NOT_CONFIRMED; DO_NOT_FORCE_RESTART',flush=True)

if __name__=='__main__':
    try:main()
    except Exception as exc:print('ACTIVATION_STOPPED: '+str(exc),flush=True);sys.exit(2)
