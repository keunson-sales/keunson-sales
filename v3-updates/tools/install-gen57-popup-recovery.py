"""Gen57: verified Gen56 baseline; bounded read recovery, popup race and module isolation."""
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
VERSION="0.3.57-popup-recovery"
PATCHES=[["'X','×','나중에','취소','확인'","'X','×','나중에','나중에 조정','취소','확인'"],[" for i in range(min(await editors.count(),20)):\n  value=await editors.nth(i).evaluate(\"(e)=>String(e.value??e.innerText??'').trim()\")\n  if value:return None\n for label in ('닫기','팝업 닫기','창 닫기','모달 닫기','Close','close','나중에','취소','X','×','✕'):"," if await editors.count():return None\n # Explicit dismissals only; never consent, confirm, apply, or Escape.\n for label in ('오늘 하루 보지 않기','나중에 조정','나중에','닫기','팝업 닫기','창 닫기','모달 닫기','Close','close','X','×','✕'):"],[" await checked()\n await page.keyboard.press('Escape')\n return 'ESCAPE'"," return None"],["   for _ in range(4):\n    method=await dismiss_review_notice(rp,route_checked)","   for _ in range(12):\n    method=await dismiss_review_notice(rp,route_checked)"],["    notice_dismissed=0\n    while True:","    notice_dismissed=0\n    notice_deadline=None\n    while True:"],["      if dialog_since is None:dialog_since=now","      if dialog_since is None:dialog_since=now\n      if notice_deadline is None:\n       notice_deadline=now+90\n       deadline=max(deadline,notice_deadline)"],["notice_dismissed<4 and now<deadline","notice_dismissed<12 and now<notice_deadline"],["   await ops.bid_tick(ap,db_page,cfg,checked,refresh,save_observation,report,stopping)","   # Dismiss ordinary notices before any bid edit; never an edit confirmation.\n   await checked()\n   for _ in range(12):\n    if not await ap.locator(REVIEW_DIALOG_SELECTOR).count():break\n    if not await dismiss_review_notice(ap,checked):break\n    await asyncio.sleep(.8)\n   if await ap.locator(REVIEW_DIALOG_SELECTOR).count():\n    await report('error','BID_NOTICE_NEEDS_INSPECTION');return\n   await ops.bid_tick(ap,db_page,cfg,checked,refresh,save_observation,report,stopping)"]]
RECOVERY_PATCHES=[[" if count>10 or len(inner)!=1:return None\n dialog=inner[0]\n body=await dialog.inner_text(timeout=5000)"," if count>10 or not inner:return None\n if len(inner)>1:\n  for d in inner:\n   t=await d.inner_text(timeout=5000)\n   if re.search(r'로그인|인증|비밀번호|접근\\s*제한|이용\\s*제한|약관|동의|결제|광고\\s*(?:종료|중단|해지|시작|재개)|스마트\\s*모드',t):return None\n   if await d.locator('textarea:visible,[contenteditable=true]:visible,input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):visible').count():return None\n dialog=inner[-1]\n body=await dialog.inner_text(timeout=5000)"],["    notice_deadline=None\n    while True:","    notice_deadline=None\n    recovery_attempts=0\n    async def recover_read_page(reason):\n     nonlocal page,deadline,stable_ids,ad_ready_since,dialog_since,notice_dismissed,notice_deadline,recovery_attempts,review_data\n     while recovery_attempts<2:\n      if restricted or stopping():return False\n      await guard(page,ORIGINS['baemin'],engine.responses.get(module))\n      if origin(page.url)!=ORIGINS['baemin'] or urlsplit(page.url).path.rstrip('/')!=urlsplit(urls[module]).path.rstrip('/'):return False\n      dialogs_now=page.locator(REVIEW_DIALOG_SELECTOR)\n      if await dialogs_now.count():\n       info=await review_dialog_info(page)\n       # Navigation recovery is permitted only for ordinary, dismissible notices.\n       if any(d['editable_controls'] or {'로그인','인증','접근제한','동의','약관','답글','답변','등록','삭제','수정','저장','신고'}.intersection(d['labels']) for d in info):return False\n       if not info or any(not {'닫기','오늘 하루 보지 않기','나중에','Close','X','×'}.intersection(d['buttons']) for d in info):return False\n       for i in range(await dialogs_now.count()):\n        t=await dialogs_now.nth(i).inner_text(timeout=5000)\n        if __import__('re').search(r'로그인|인증|비밀번호|접근\\s*제한|이용\\s*제한|약관|동의|결제|광고\\s*(?:종료|중단|해지|시작|재개)|스마트\\s*모드',t):return False\n      recovery_attempts+=1\n      log('READ_SCREEN_RECOVERY',module,{'reason':reason,'attempt':recovery_attempts,'db_write':False})\n      try:\n       if recovery_attempts==1:\n        response=await page.reload(wait_until='domcontentloaded',timeout=25000)\n        engine.responses[module]=response.status if response else None\n       else:\n        await page.close()\n        engine.pages.pop(module,None)\n        engine.responses.pop(module,None)\n        page=await engine.page(module,urls[module])\n        page.on('response',observe)\n      except Exception as e:\n       if isinstance(e,PilotError) or type(e).__name__!='TimeoutError':raise\n       log('READ_SCREEN_RECOVERY_TIMEOUT',module,{'attempt':recovery_attempts})\n       if page.is_closed():return False\n       continue\n      deadline=asyncio.get_running_loop().time()+35\n      stable_ids=None\n      ad_ready_since=None\n      dialog_since=None\n      notice_dismissed=0\n      notice_deadline=None\n      review_data=None\n      return True\n     return False\n    while True:"],["      details=await review_dialog_info(page)\n      log('REVIEW_DIALOG_DETECTED'","      try:details=await review_dialog_info(page)\n      except Exception as e:\n       if type(e).__name__!='TimeoutError' or await page.locator(REVIEW_DIALOG_SELECTOR).count():raise\n       details=[]\n      if not await page.locator(REVIEW_DIALOG_SELECTOR).count():\n       dialog_since=None\n       deadline=max(deadline,asyncio.get_running_loop().time()+15)\n       log('NOTICE_ALREADY_CLOSED',module,{'db_write':False})\n       continue\n      log('REVIEW_DIALOG_DETECTED'"],["      method=await dismiss_review_notice(page,check_notice) if notice_dismissed<12 and now<notice_deadline else None\n      if method:","      try:method=await dismiss_review_notice(page,check_notice) if notice_dismissed<12 and now<notice_deadline else None\n      except Exception as e:\n       if type(e).__name__!='TimeoutError' or await page.locator(REVIEW_DIALOG_SELECTOR).count():raise\n       method=None\n      if not method:\n       await asyncio.sleep(.5)\n       if not await page.locator(REVIEW_DIALOG_SELECTOR).count():\n        dialog_since=None\n        deadline=max(deadline,asyncio.get_running_loop().time()+15)\n        log('NOTICE_ALREADY_CLOSED',module,{'db_write':False})\n        continue\n       if await recover_read_page('NOTICE_STILL_VISIBLE'):continue\n      if method:"],["     if state['state'] in ('WRONG_SCREEN','DIALOG_REVIEW_REQUIRED') or asyncio.get_running_loop().time()>=deadline:","     if state['state']!='READ_LABELS_PRESENT':ad_ready_since=None\n     if module=='baemin.ads' and route_ok and not dialogs and state['state']=='LAYOUT_OR_LOADING_UNVERIFIED' and asyncio.get_running_loop().time()>=deadline:\n      if await recover_read_page('AD_LABELS_NOT_READY'):continue\n     if state['state'] in ('WRONG_SCREEN','DIALOG_REVIEW_REQUIRED') or asyncio.get_running_loop().time()>=deadline:"],["'AD_DB_INSERT_ERROR','AD_DB_VERIFY_ERROR'}\n    if not live or str(e) not in retryable:raise\n    log('COLLECTION_MODULE_FAILED',module,{'cycle':cycle,'reason':str(e),'next_regular_cycle':True})","'AD_DB_INSERT_ERROR','AD_DB_VERIFY_ERROR','REVIEW_DIALOG_NEEDS_INSPECTION'}\n    if not live or str(e) not in retryable:raise\n    diagnostic=e.details if str(e) in ('LAYOUT_OR_LOADING_UNVERIFIED','REVIEW_DIALOG_NEEDS_INSPECTION') else {}\n    log('COLLECTION_MODULE_FAILED',module,{'cycle':cycle,'reason':str(e),'details':diagnostic,'next_regular_cycle':True})"],["    if live and db_enabled and db_page and ops and time.monotonic()>=next_reply_poll:","    if live and db_enabled and db_page and ops and 'baemin.reviews' in results and time.monotonic()>=next_reply_poll:"],["    if not method:break\n    await asyncio.sleep(.8)\n    await route_checked()","    if not method:\n     if not await rp.locator(REVIEW_DIALOG_SELECTOR).count():return\n     break\n    await asyncio.sleep(.8)\n    await route_checked()"],["   try:await rp.screenshot(path=str(BASE/'v3-review-dialog-latest.png'),timeout=5000)","   if not await rp.locator(REVIEW_DIALOG_SELECTOR).count():return\n   try:await rp.screenshot(path=str(BASE/'v3-review-dialog-latest.png'),timeout=5000)"]]
NOTICE_TEST="import unittest\nfrom unittest.mock import AsyncMock,MagicMock\nfrom pilot import dismiss_review_notice,REVIEW_DIALOG_SELECTOR\nclass NoticeTests(unittest.IsolatedAsyncioTestCase):\n    def setup_notice(self,body,labels,editors=0):\n        p=MagicMock(); d=MagicMock(); ds=MagicMock()\n        ds.count=AsyncMock(return_value=1);ds.nth.return_value=d;p.locator.return_value=ds\n        d.inner_text=AsyncMock(return_value=body)\n        empty=MagicMock();empty.count=AsyncMock(return_value=0)\n        ed=MagicMock();ed.count=AsyncMock(return_value=editors)\n        d.locator.side_effect=lambda s:empty if s==REVIEW_DIALOG_SELECTOR else ed\n        controls={}\n        def get(label):\n            c=MagicMock();c.filter.return_value=c;c.count=AsyncMock(return_value=int(label in labels));c.click=AsyncMock()\n            controls.setdefault(label,[]).append(c);return c\n        d.get_by_role.side_effect=lambda role,name,exact:get(name)\n        d.get_by_text.side_effect=lambda label,exact:get(label)\n        p.keyboard.press=AsyncMock()\n        return p,controls\n    async def test_safe_labels(self):\n        for label in ('오늘 하루 보지 않기','나중에 조정'):\n            p,c=self.setup_notice('일반 이벤트 안내',{label,'닫기','확인'})\n            self.assertEqual(await dismiss_review_notice(p,AsyncMock()),'CLOSE_CONTROL')\n            c[label][0].click.assert_awaited_once()\n            self.assertNotIn('확인',c)\n    async def test_security_and_editors(self):\n        for body,editors in [('본인 인증',0),('접근 제한',0),('약관 동의',0),('리뷰 답글',1)]:\n            p,c=self.setup_notice(body,{'닫기'},editors)\n            self.assertIsNone(await dismiss_review_notice(p,AsyncMock()))\n            self.assertFalse(c)\n    async def test_no_generic_confirm_or_escape(self):\n        p,c=self.setup_notice('알 수 없는 화면',{'확인','동의'})\n        self.assertIsNone(await dismiss_review_notice(p,AsyncMock()))\n        p.keyboard.press.assert_not_awaited()\n    async def test_consecutive_notices(self):\n        for i in range(10):\n            p,c=self.setup_notice('일반 이벤트 안내',{'오늘 하루 보지 않기' if i%2 else '나중에 조정'})\n            self.assertEqual(await dismiss_review_notice(p,AsyncMock()),'CLOSE_CONTROL')\nif __name__=='__main__':unittest.main()\n"
PY=ROOT/'.venv/Scripts/python.exe'
PYW=ROOT/'.venv/Scripts/pythonw.exe'
ENV={**os.environ,'KEUNSON_V3_CONFIG':str(ROOT/'config.json'),'PYTHONUTF8':'1','PYTHONDONTWRITEBYTECODE':'1'}
def sha(data):return hashlib.sha256(data).hexdigest()
def git_sha(data):return hashlib.sha1(('blob %d\0'%len(data)).encode()+data).hexdigest()
def sub_once(s,a,b):
    if s.count(a)!=1:raise RuntimeError('PATCH_CONTEXT_MISMATCH: '+a[:90])
    return s.replace(a,b,1)
def verify_gen56():
    import ast
    for name,digest in BASELINE.items():
        path=BASE/'55'/name
        if not path.is_file() or sha(path.read_bytes())!=digest:
            raise RuntimeError('GEN55_BASELINE_HASH_MISMATCH: '+name)
    core=(BASE/'55'/'core.py').read_text(encoding='utf-8')
    core=sub_once(core,"VERSION = '0.3.55-review-reconciliation'","VERSION = '0.3.56-notice-chain'")
    pilot=(BASE/'55'/'pilot.py').read_text(encoding='utf-8')
    for a,b in PATCHES:pilot=sub_once(pilot,a,b)
    for name,data in {'core.py':core.encode('utf-8'),'pilot.py':pilot.encode('utf-8'),'release_selftest.py':(BASE/'55'/'release_selftest.py').read_bytes(),'notice_selftest.py':NOTICE_TEST.encode('utf-8')}.items():
        if (BASE/'56'/name).read_bytes()!=data:raise RuntimeError('GEN56_BASELINE_MISMATCH: '+name)
    if sha((ROOT/'review-ops-v3.py').read_bytes())!=ADAPTER_HASH or sha((BASE/'56'/'review_ops.py').read_bytes())!=ADAPTER_HASH:
        raise RuntimeError('GEN56_ADAPTER_BASELINE_MISMATCH')
    if git_sha((BASE/'56'/'review_recovery_selftest.py').read_bytes())!='c65179cf7ebaf08d3bc39f78b4a7fd2ee85b25d7':
        raise RuntimeError('GEN56_RECOVERY_TEST_UNVERIFIED')
    expected={'generation':56,**{name:sha((BASE/'56'/name).read_bytes()) for name in BASELINE}}
    backups=[d for d in ROOT.glob('backup-gen55-*') if all((d/n).is_file() and git_sha((d/n).read_bytes())==h for n,h in TOOL_SHA1.items())]
    if not backups:raise RuntimeError('VERIFIED_GEN55_BACKUP_NOT_FOUND')
    old=backups[-1]
    bg=(old/'background-v3.py').read_text(encoding='utf-8')
    if bg.count(',54,55)')!=6:raise RuntimeError('BACKGROUND_GENERATION_CONTEXT')
    bg=bg.replace(',54,55)',',54,55,56)')
    bg=sub_once(bg,'55:"'+ADAPTER_HASH+'"}','55:"'+ADAPTER_HASH+'",56:"'+ADAPTER_HASH+'"}')
    runner=(old/'v3-startup-runner.py').read_text(encoding='utf-8')
    lines=runner.splitlines(keepends=True)
    match=[i for i,line in enumerate(lines) if line.startswith('EXPECTED = ')]
    if len(match)!=1:raise RuntimeError('RUNNER_EXPECTED_CONTEXT')
    lines[match[0]]='EXPECTED = '+json.dumps(expected,separators=(',',':'))+'\n'
    runner=sub_once(''.join(lines),'generation=55, target=','generation=56, target=')
    for n,data in {'background-v3.py':bg,'v3-startup-runner.py':runner}.items():
        if (ROOT/n).read_bytes()!=data.encode('utf-8'):raise RuntimeError('GEN56_TOOL_BASELINE_MISMATCH: '+n)

def stage_candidate(stage):
    core=(stage/'core.py').read_text(encoding='utf-8')
    core=sub_once(core,"VERSION = '0.3.56-notice-chain'","VERSION = '"+VERSION+"'")
    (stage/'core.py').write_bytes(core.encode('utf-8'))
    pilot=(stage/'pilot.py').read_text(encoding='utf-8')
    for a,b in RECOVERY_PATCHES:pilot=sub_once(pilot,a,b)
    (stage/'pilot.py').write_bytes(pilot.encode('utf-8'))
    notice=(stage/'notice_selftest.py').read_text(encoding='utf-8')
    extra="""    async def test_multiple_sibling_notices(self):
        p,c=self.setup_notice('일반 이벤트 안내',{'닫기'})
        p.locator.return_value.count=AsyncMock(return_value=2)
        self.assertEqual(await dismiss_review_notice(p,AsyncMock()),'CLOSE_CONTROL')
        c['닫기'][0].click.assert_awaited_once()
    async def test_multiple_sensitive_notices(self):
        p,c=self.setup_notice('본인 인증',{'닫기'})
        p.locator.return_value.count=AsyncMock(return_value=2)
        self.assertIsNone(await dismiss_review_notice(p,AsyncMock()))
        self.assertFalse(c)
"""
    notice=sub_once(notice,"if __name__=='__main__':unittest.main()",extra+"if __name__=='__main__':unittest.main()")
    (stage/'notice_selftest.py').write_bytes(notice.encode('utf-8'))
    adapter=(ROOT/'review-ops-v3.py').read_bytes()
    bg=(ROOT/'background-v3.py').read_text(encoding='utf-8')
    if bg.count(',55,56)')!=6:raise RuntimeError('BACKGROUND_GENERATION_CONTEXT')
    bg=bg.replace(',55,56)',',55,56,57)')
    bg=sub_once(bg,'56:"'+ADAPTER_HASH+'"}','56:"'+ADAPTER_HASH+'",57:"'+ADAPTER_HASH+'"}')
    runner=(ROOT/'v3-startup-runner.py').read_text(encoding='utf-8')
    expected={'generation':57,**{name:sha((stage/name).read_bytes()) for name in BASELINE}}
    lines=runner.splitlines(keepends=True)
    match=[i for i,line in enumerate(lines) if line.startswith('EXPECTED = ')]
    if len(match)!=1:raise RuntimeError('RUNNER_EXPECTED_CONTEXT')
    lines[match[0]]='EXPECTED = '+json.dumps(expected,separators=(',',':'))+'\n'
    runner=sub_once(''.join(lines),'generation=56, target=','generation=57, target=')
    payload={'background-v3.py':bg.encode('utf-8'),'v3-startup-runner.py':runner.encode('utf-8'),'review-ops-v3.py':adapter}
    for name,data in payload.items():compile(data,name,'exec')
    return payload

def atomic(path,data):
    temp=path.with_name(path.name+'.gen57-new')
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
    if old.get('generation')!=56 or 57 in old.get('rejected',[]):raise RuntimeError('GEN56_REQUIRED_OR_GEN57_REJECTED')
    if (BASE/'57').exists():raise RuntimeError('GEN57_DIRECTORY_EXISTS_NO_CHANGE')
    verify_gen56()
    backup=ROOT/('backup-gen56-'+time.strftime('%Y%m%d-%H%M%S'))
    activated=False
    preflight_only=sys.argv[1:] in ([],['--preflight-only'])
    if not preflight_only and sys.argv[1:]!=['--install']:raise RuntimeError('UNKNOWN_INSTALL_ARGUMENT')
    with tempfile.TemporaryDirectory(prefix='stage-gen57-',dir=BASE) as tmp:
        stage=Path(tmp)/'release'
        shutil.copytree(BASE/'56',stage,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
        payload=stage_candidate(stage)
        preflight(stage)
        print('GEN57_PREFLIGHT_PASSED',flush=True)
        if preflight_only:
            print('PREFLIGHT_ONLY_NO_CHANGE',flush=True)
            return
        backup.mkdir()
        for name in TOOLS:shutil.copy2(ROOT/name,backup/name)
        shutil.copy2(STATE,backup/'active.json')
        # Existing collector is stopped only after the candidate passes all local tests.
        stop_watch()
        print('GEN56_STOPPED_VERIFIED',flush=True)
        try:
            if json.loads(STATE.read_text(encoding='utf-8-sig'))!=old:raise RuntimeError('ACTIVE_STATE_CHANGED')
            stage.rename(BASE/'57')
            for name,data in payload.items():atomic(ROOT/name,data)
            atomic(STATE,json.dumps({'generation':57,'previous':56,'rejected':old.get('rejected',[])}).encode())
            activated=True
            start()
        except Exception:
            # Only rollback activation/install errors, not merchant login/access or uncertain writes.
            for name in TOOLS:atomic(ROOT/name,(backup/name).read_bytes())
            atomic(STATE,(backup/'active.json').read_bytes())
            start()
            raise
    if activated:
        print('GEN57_INSTALL_COMPLETE_START_REQUESTED',flush=True)
        print('BACKUP='+str(backup),flush=True)
        print('Check v3-startup-status.json and live DB report before calling the update successful.',flush=True)
        print('V2 not changed; existing Gen56 files and startup backup preserved.',flush=True)

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('GEN57_INSTALL_FAILED: '+str(e),flush=True)
        sys.exit(1)
