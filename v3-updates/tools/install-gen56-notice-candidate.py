"""Gen56 candidate installer: pinned Gen55 baseline, offline tests, graceful activation."""
import os, sys, json, hashlib, shutil, subprocess, time, urllib.request, tempfile
from pathlib import Path

ROOT=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot")
BASE=ROOT/'v3-releases'
STATE=BASE/'active.json'
PROFILE=Path(os.environ['LOCALAPPDATA'])/'KeunsonUnifiedV3'/'profiles'/'chromium'
LOCK=PROFILE.parent.parent/'pilot.lock'
BASELINE={"core.py":"e84b45614b4f1b4bcd94d8de950ead247086b7fb78501ba8176a0865e43a272e","pilot.py":"14e73d24a6a269ebbc10c2ddae7db184d40078956ca0ba201853417af88e5f7e","release_selftest.py":"2099ef773118befdd04a9fb0bc4224711aa07c1980c98d2a218498b535f4076b"}
TOOL_SHA1={"background-v3.py":"8f667e3d81b8961f8f83a06a0f8755f470eac309","v3-startup-runner.py":"85bd721bd9e0a18ea0feaafacc324c4fa6b5b977","review-ops-v3.py":"2846f171a0a73d4b521059e58f68f5d6fdf43032"}
ADAPTER_HASH="67f4f0f5d29bc8f42df9835c1874574614c33f982d955f3cd76604209839833e"
TOOLS=tuple(TOOL_SHA1)
VERSION="0.3.56-notice-chain"
PATCHES=[["'X','×','나중에','취소','확인'","'X','×','나중에','나중에 조정','취소','확인'"],[" for i in range(min(await editors.count(),20)):\n  value=await editors.nth(i).evaluate(\"(e)=>String(e.value??e.innerText??'').trim()\")\n  if value:return None\n for label in ('닫기','팝업 닫기','창 닫기','모달 닫기','Close','close','나중에','취소','X','×','✕'):"," if await editors.count():return None\n # Explicit dismissals only; never consent, confirm, apply, or Escape.\n for label in ('오늘 하루 보지 않기','나중에 조정','나중에','닫기','팝업 닫기','창 닫기','모달 닫기','Close','close','X','×','✕'):"],[" await checked()\n await page.keyboard.press('Escape')\n return 'ESCAPE'"," return None"],["   for _ in range(4):\n    method=await dismiss_review_notice(rp,route_checked)","   for _ in range(12):\n    method=await dismiss_review_notice(rp,route_checked)"],["    notice_dismissed=0\n    while True:","    notice_dismissed=0\n    notice_deadline=None\n    while True:"],["      if dialog_since is None:dialog_since=now","      if dialog_since is None:dialog_since=now\n      if notice_deadline is None:\n       notice_deadline=now+90\n       deadline=max(deadline,notice_deadline)"],["notice_dismissed<4 and now<deadline","notice_dismissed<12 and now<notice_deadline"],["   await ops.bid_tick(ap,db_page,cfg,checked,refresh,save_observation,report,stopping)","   # Dismiss ordinary notices before any bid edit; never an edit confirmation.\n   await checked()\n   for _ in range(12):\n    if not await ap.locator(REVIEW_DIALOG_SELECTOR).count():break\n    if not await dismiss_review_notice(ap,checked):break\n    await asyncio.sleep(.8)\n   if await ap.locator(REVIEW_DIALOG_SELECTOR).count():\n    await report('error','BID_NOTICE_NEEDS_INSPECTION');return\n   await ops.bid_tick(ap,db_page,cfg,checked,refresh,save_observation,report,stopping)"]]
NOTICE_TEST="import unittest\nfrom unittest.mock import AsyncMock,MagicMock\nfrom pilot import dismiss_review_notice,REVIEW_DIALOG_SELECTOR\nclass NoticeTests(unittest.IsolatedAsyncioTestCase):\n    def setup_notice(self,body,labels,editors=0):\n        p=MagicMock(); d=MagicMock(); ds=MagicMock()\n        ds.count=AsyncMock(return_value=1);ds.nth.return_value=d;p.locator.return_value=ds\n        d.inner_text=AsyncMock(return_value=body)\n        empty=MagicMock();empty.count=AsyncMock(return_value=0)\n        ed=MagicMock();ed.count=AsyncMock(return_value=editors)\n        d.locator.side_effect=lambda s:empty if s==REVIEW_DIALOG_SELECTOR else ed\n        controls={}\n        def get(label):\n            c=MagicMock();c.filter.return_value=c;c.count=AsyncMock(return_value=int(label in labels));c.click=AsyncMock()\n            controls.setdefault(label,[]).append(c);return c\n        d.get_by_role.side_effect=lambda role,name,exact:get(name)\n        d.get_by_text.side_effect=lambda label,exact:get(label)\n        p.keyboard.press=AsyncMock()\n        return p,controls\n    async def test_safe_labels(self):\n        for label in ('오늘 하루 보지 않기','나중에 조정'):\n            p,c=self.setup_notice('일반 이벤트 안내',{label,'닫기','확인'})\n            self.assertEqual(await dismiss_review_notice(p,AsyncMock()),'CLOSE_CONTROL')\n            c[label][0].click.assert_awaited_once()\n            self.assertNotIn('확인',c)\n    async def test_security_and_editors(self):\n        for body,editors in [('본인 인증',0),('접근 제한',0),('약관 동의',0),('리뷰 답글',1)]:\n            p,c=self.setup_notice(body,{'닫기'},editors)\n            self.assertIsNone(await dismiss_review_notice(p,AsyncMock()))\n            self.assertFalse(c)\n    async def test_no_generic_confirm_or_escape(self):\n        p,c=self.setup_notice('알 수 없는 화면',{'확인','동의'})\n        self.assertIsNone(await dismiss_review_notice(p,AsyncMock()))\n        p.keyboard.press.assert_not_awaited()\n    async def test_consecutive_notices(self):\n        for i in range(10):\n            p,c=self.setup_notice('일반 이벤트 안내',{'오늘 하루 보지 않기' if i%2 else '나중에 조정'})\n            self.assertEqual(await dismiss_review_notice(p,AsyncMock()),'CLOSE_CONTROL')\nif __name__=='__main__':unittest.main()\n"
PY=ROOT/'.venv/Scripts/python.exe'
PYW=ROOT/'.venv/Scripts/pythonw.exe'
ENV={**os.environ,'KEUNSON_V3_CONFIG':str(ROOT/'config.json'),'PYTHONUTF8':'1','PYTHONDONTWRITEBYTECODE':'1'}
def sha(data):return hashlib.sha256(data).hexdigest()
def git_sha(data):return hashlib.sha1(('blob %d\0'%len(data)).encode()+data).hexdigest()
def sub_once(s,a,b):
    if s.count(a)!=1:raise RuntimeError('PATCH_CONTEXT_MISMATCH: '+a[:90])
    return s.replace(a,b,1)
def stage_candidate(stage):
    core=(stage/'core.py').read_text(encoding='utf-8')
    core=sub_once(core,"VERSION = '0.3.55-review-reconciliation'","VERSION = '"+VERSION+"'")
    (stage/'core.py').write_bytes(core.encode('utf-8'))
    pilot=(stage/'pilot.py').read_text(encoding='utf-8')
    for a,b in PATCHES:pilot=sub_once(pilot,a,b)
    (stage/'pilot.py').write_bytes(pilot.encode('utf-8'))
    (stage/'notice_selftest.py').write_bytes(NOTICE_TEST.encode('utf-8'))
    adapter=(ROOT/'review-ops-v3.py').read_bytes()
    (stage/'review_ops.py').write_bytes(adapter)
    recovery=stage/'review_recovery_selftest.py'
    if not recovery.is_file() or git_sha(recovery.read_bytes())!='c65179cf7ebaf08d3bc39f78b4a7fd2ee85b25d7':
        raise RuntimeError('GEN55_RECOVERY_TEST_UNVERIFIED')
    bg=(ROOT/'background-v3.py').read_text(encoding='utf-8')
    if bg.count(',54,55)')!=6:raise RuntimeError('BACKGROUND_GENERATION_CONTEXT')
    bg=bg.replace(',54,55)',',54,55,56)')
    bg=sub_once(bg,'55:"'+ADAPTER_HASH+'"}','55:"'+ADAPTER_HASH+'",56:"'+ADAPTER_HASH+'"}')
    runner=(ROOT/'v3-startup-runner.py').read_text(encoding='utf-8')
    expected={'generation':56,**{name:sha((stage/name).read_bytes()) for name in BASELINE}}
    lines=runner.splitlines(keepends=True)
    match=[i for i,line in enumerate(lines) if line.startswith('EXPECTED = ')]
    if len(match)!=1:raise RuntimeError('RUNNER_EXPECTED_CONTEXT')
    lines[match[0]]='EXPECTED = '+json.dumps(expected,separators=(',',':'))+'\n'
    runner=sub_once(''.join(lines),'generation=55, target=','generation=56, target=')
    payload={'background-v3.py':bg.encode('utf-8'),'v3-startup-runner.py':runner.encode('utf-8'),'review-ops-v3.py':adapter}
    for name,data in payload.items():compile(data,name,'exec')
    return payload

def atomic(path,data):
    temp=path.with_name(path.name+'.gen56-new')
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
    for args in (['release_selftest.py'],['review_recovery_selftest.py'],['notice_selftest.py'],['pilot.py','status']):
        e={**ENV,'KEUNSON_V3_REVIEW_OPS':str(stage/'review_ops.py')}
        r=subprocess.run([str(PY),*args],cwd=stage,env=e,capture_output=True,timeout=90)
        print(r.stdout.decode('utf-8',errors='replace'),flush=True)
        if r.returncode:
            print(r.stderr.decode('utf-8',errors='replace'),flush=True)
            raise RuntimeError('SELFTEST_FAILED: '+args[0])
        if args[0]=='pilot.py':
            status=json.loads(r.stdout.decode('utf-8'))
            if status.get('version')!=VERSION:raise RuntimeError('VERSION_UNVERIFIED')

def main():
    if Path.cwd()!=ROOT or not PY.is_file() or not PYW.is_file():raise RuntimeError('V3_ROOT_OR_PYTHON_MISSING')
    old=json.loads(STATE.read_text(encoding='utf-8-sig'))
    if old.get('generation')!=55 or 56 in old.get('rejected',[]):raise RuntimeError('GEN55_REQUIRED_OR_GEN56_REJECTED')
    if (BASE/'56').exists():raise RuntimeError('GEN56_DIRECTORY_EXISTS_NO_CHANGE')
    if not all((ROOT/n).is_file() for n in TOOLS):raise RuntimeError('EXISTING_TOOL_MISSING')
    for name,digest in BASELINE.items():
        path=BASE/'55'/name
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest()!=digest:
            raise RuntimeError('GEN55_BASELINE_HASH_MISMATCH: '+name)
    for name,digest in TOOL_SHA1.items():
        if git_sha((ROOT/name).read_bytes())!=digest:raise RuntimeError('GEN55_TOOL_HASH_MISMATCH: '+name)
    if sha((ROOT/'review-ops-v3.py').read_bytes())!=ADAPTER_HASH:raise RuntimeError('GEN55_ADAPTER_BASELINE_MISMATCH')
    backup=ROOT/('backup-gen55-'+time.strftime('%Y%m%d-%H%M%S'))
    activated=False
    preflight_only=sys.argv[1:] in ([],['--preflight-only'])
    if not preflight_only and sys.argv[1:]!=['--install']:raise RuntimeError('UNKNOWN_INSTALL_ARGUMENT')
    with tempfile.TemporaryDirectory(prefix='stage-gen56-',dir=BASE) as tmp:
        stage=Path(tmp)/'release'
        shutil.copytree(BASE/'55',stage,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
        payload=stage_candidate(stage)
        preflight(stage)
        print('GEN56_PREFLIGHT_PASSED',flush=True)
        if preflight_only:
            print('PREFLIGHT_ONLY_NO_CHANGE',flush=True)
            return
        backup.mkdir()
        for name in TOOLS:shutil.copy2(ROOT/name,backup/name)
        shutil.copy2(STATE,backup/'active.json')
        # Existing collector is stopped only after the candidate passes all local tests.
        stop_watch()
        print('GEN55_STOPPED_VERIFIED',flush=True)
        try:
            if json.loads(STATE.read_text(encoding='utf-8-sig'))!=old:raise RuntimeError('ACTIVE_STATE_CHANGED')
            stage.rename(BASE/'56')
            for name,data in payload.items():atomic(ROOT/name,data)
            atomic(STATE,json.dumps({'generation':56,'previous':55,'rejected':old.get('rejected',[])}).encode())
            activated=True
            start()
        except Exception:
            # Only rollback activation/install errors, not merchant login/access or uncertain writes.
            for name in TOOLS:atomic(ROOT/name,(backup/name).read_bytes())
            atomic(STATE,(backup/'active.json').read_bytes())
            start()
            raise
    if activated:
        print('GEN56_INSTALL_COMPLETE_START_REQUESTED',flush=True)
        print('BACKUP='+str(backup),flush=True)
        print('Check v3-startup-status.json and live DB report before calling the update successful.',flush=True)
        print('V2 not changed; existing Gen55 files and startup backup preserved.',flush=True)

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('GEN56_INSTALL_FAILED: '+str(e),flush=True)
        sys.exit(1)
