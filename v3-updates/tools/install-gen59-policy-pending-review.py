"""Gen59: verified Gen58 baseline; defer explicit nonpublic policy-pending review cards."""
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
VERSION="0.3.59-policy-pending-review"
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

AUTH_MODULE="\"\"\"Bounded read-side recovery. No auth bypass or unverified review writes.\"\"\"\nimport asyncio\nimport re\nfrom urllib.parse import urlsplit\n\n\nasync def auth_screen_state(page, expected, origin, auth_pattern, *, pauses=12, sleep=asyncio.sleep):\n    \"\"\"Wait only for the existing page to finish initializing. No login or reload.\"\"\"\n    for i in range(pauses + 1):\n        if origin(page.url) != expected:\n            return 'ORIGIN_CHANGED'\n        if not auth_pattern.search(urlsplit(page.url).path) and not await page.locator('input[type=password]:visible').count():\n            if origin(page.url) != expected:\n                return 'ORIGIN_CHANGED'\n            return 'READY'\n        if i < pauses:\n            await sleep(1)\n    return 'LOGIN_REQUIRED'\n\n\ndef photo_evidence_only_failure(error, rows):\n    d = getattr(error, 'details', {})\n    return (str(error) == 'REVIEW_DB_MAPPING_UNVERIFIED'\n            and d.get('known_verified', 0) > 0\n            and d.get('structured_matches', 0) > 0\n            and d.get('structured_mismatches') == 0\n            and d.get('photo_count_matches') == 0\n            and d.get('photo_count_mismatches') == 0\n            and d.get('missing', 0) > 0\n            and (d.get('nonempty_matches', 0) > 0 or not any((r.get('structured') or {}).get('contents') for r in rows))\n            and any((r.get('structured') or {}).get('image_urls') for r in rows))\n\n\nasync def collect_known_photo_anchors(page, read_cards, checked, known, seen, previous, *, sleep=asyncio.sleep, max_scrolls=4):\n    \"\"\"Only collect existing IDs for independent validation, never new writes.\"\"\"\n    known, seen, previous = set(known), set(seen), set(previous)\n    for step in range(max_scrolls + 1):\n        await checked()\n        data = await read_cards(page)\n        ids = data.get('ordered_ids') or []\n        current = set(ids)\n        if not ids or not previous.intersection(current):\n            return []\n        anchors = [r for r in data.get('cards', [])\n                   if r.get('review_id') in known and r.get('review_id') not in seen\n                   and r.get('rating') in (1, 2, 3, 4, 5)\n                   and (r.get('structured') or {}).get('image_urls')]\n        if anchors:\n            return anchors[:10]\n        if step == max_scrolls:\n            break\n        last = ids[-1]\n        if not re.fullmatch(r'\\d{10,30}', last):\n            return []\n        loc = page.get_by_text(re.compile(r'^\\s*리뷰\\s*번호\\s*[:：]?\\s*' + re.escape(last) + r'\\s*$')).filter(visible=True)\n        if await loc.count() != 1:\n            return []\n        await checked()\n        await loc.scroll_into_view_if_needed(timeout=5000)\n        box = await loc.bounding_box()\n        if not box:\n            return []\n        await page.mouse.move(box['x'] + box['width']/2, box['y'] + box['height']/2)\n        await page.mouse.wheel(0, 650)\n        previous = current\n        await sleep(1)\n    return []\n\n\nasync def store_with_extra_photo_evidence(rows, observed, known, anchor, store, collect, error_type):\n    \"\"\"Retry only a verified pre-write evidence failure. Keep all original checks.\"\"\"\n    try:\n        return await store(rows, observed, [anchor]), False\n    except error_type as error:\n        if not photo_evidence_only_failure(error, rows):\n            raise\n        original = error\n    extra = await collect(set(known), {r['review_id'] for r in observed}, {r['review_id'] for r in observed} | {anchor})\n    if not extra:\n        raise original\n    allowed = set(known) - {r['review_id'] for r in observed}\n    if any(r.get('review_id') not in allowed or not (r.get('structured') or {}).get('image_urls') for r in extra):\n        raise original\n    # Existing bridge rechecks owner, known IDs, matching fields and photo counts;\n    # the only rows eligible for insert remain the original new rows.\n    return await store(rows, list(observed) + extra, [anchor]), True\n"
AUTH_TEST="import re\nimport unittest\nfrom types import SimpleNamespace\nfrom unittest.mock import AsyncMock, MagicMock\nfrom auth_review_recovery import auth_screen_state, photo_evidence_only_failure, collect_known_photo_anchors, store_with_extra_photo_evidence\n\nclass E(Exception):\n    def __init__(self, code='REVIEW_DB_MAPPING_UNVERIFIED', **details):\n        super().__init__(code)\n        self.details=details\n\nD=dict(known_verified=1,structured_matches=4,structured_mismatches=0,photo_count_matches=0,photo_count_mismatches=0,missing=2,nonempty_matches=3)\nNEW=[{'review_id':'111111111111','structured':{'contents':'test','image_urls':['https://example.test/new']}}]\nOLD=[{'review_id':'222222222222','rating':5,'structured':{'contents':'test','image_urls':[]}}]\nEXTRA=[{'review_id':'333333333333','rating':5,'structured':{'contents':'test','image_urls':['https://example.test/old']}}]\n\nclass Tests(unittest.IsolatedAsyncioTestCase):\n    def page(self, counts):\n        p=MagicMock();p.url='https://example.test/app';p.locator.return_value.count=AsyncMock(side_effect=counts)\n        return p\n    async def test_initial_ready(self):\n        self.assertEqual(await auth_screen_state(self.page([0]),'https://example.test',lambda x:x.split('/app')[0],re.compile('/login'),sleep=AsyncMock()),'READY')\n    async def test_transient(self):\n        self.assertEqual(await auth_screen_state(self.page([1,1,0]),'https://example.test',lambda x:x.split('/app')[0],re.compile('/login'),sleep=AsyncMock()),'READY')\n    async def test_real_login(self):\n        self.assertEqual(await auth_screen_state(self.page([1,1,1]),'https://example.test',lambda x:x.split('/app')[0],re.compile('/login'),pauses=2,sleep=AsyncMock()),'LOGIN_REQUIRED')\n    async def test_wrong_origin(self):\n        p=self.page([0]);self.assertEqual(await auth_screen_state(p,'https://other.test',lambda x:x.split('/app')[0],re.compile('/login'),sleep=AsyncMock()),'ORIGIN_CHANGED');p.locator.assert_not_called()\n    async def test_photo_only(self): self.assertTrue(photo_evidence_only_failure(E(**D),NEW))\n    async def test_actual_mismatch(self): self.assertFalse(photo_evidence_only_failure(E(**{**D,'structured_mismatches':1}),NEW))\n    async def test_photo_mismatch(self): self.assertFalse(photo_evidence_only_failure(E(**{**D,'photo_count_mismatches':1}),NEW))\n    async def test_not_photo(self): self.assertFalse(photo_evidence_only_failure(E(**D),OLD))\n    async def test_insert_failure_no_retry(self):\n        s=AsyncMock(side_effect=E('REVIEW_DB_INSERT_ERROR',**D));c=AsyncMock(return_value=EXTRA)\n        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[OLD[0]['review_id'],EXTRA[0]['review_id']],OLD[0]['review_id'],s,c,E)\n        c.assert_not_awaited()\n    async def test_original_success(self):\n        s=AsyncMock(return_value={'verified_new':1});c=AsyncMock()\n        r=await store_with_extra_photo_evidence(NEW,OLD,[],OLD[0]['review_id'],s,c,E)\n        self.assertEqual(r,({'verified_new':1},False));c.assert_not_awaited()\n    async def test_extra_evidence(self):\n        s=AsyncMock(side_effect=[E(**D),{'verified_new':1}]);c=AsyncMock(return_value=EXTRA)\n        r=await store_with_extra_photo_evidence(NEW,OLD,[OLD[0]['review_id'],EXTRA[0]['review_id']],OLD[0]['review_id'],s,c,E)\n        self.assertEqual(r,({'verified_new':1},True));self.assertEqual(s.await_args.args,(NEW,OLD+EXTRA,[OLD[0]['review_id']]))\n    async def test_unresolved(self):\n        s=AsyncMock(side_effect=E(**D));c=AsyncMock(return_value=[])\n        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[],OLD[0]['review_id'],s,c,E)\n        self.assertEqual(s.await_count,1)\n    async def test_unknown_anchor(self):\n        s=AsyncMock(side_effect=E(**D));c=AsyncMock(return_value=EXTRA)\n        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[],OLD[0]['review_id'],s,c,E)\n        self.assertEqual(s.await_count,1)\n    async def test_retry_still_unverified(self):\n        s=AsyncMock(side_effect=[E(**D),E(**D)]);c=AsyncMock(return_value=EXTRA)\n        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[EXTRA[0]['review_id']],OLD[0]['review_id'],s,c,E)\n        self.assertEqual(s.await_count,2)\n    async def test_collect_visible(self):\n        p=MagicMock();read=AsyncMock(return_value={'ordered_ids':[OLD[0]['review_id'],EXTRA[0]['review_id']],'cards':OLD+EXTRA})\n        self.assertEqual(await collect_known_photo_anchors(p,read,AsyncMock(),[EXTRA[0]['review_id']],[OLD[0]['review_id']],[OLD[0]['review_id']]),EXTRA)\n    async def test_collect_continuity(self):\n        p=MagicMock();read=AsyncMock(return_value={'ordered_ids':[EXTRA[0]['review_id']],'cards':EXTRA})\n        self.assertEqual(await collect_known_photo_anchors(p,read,AsyncMock(),[EXTRA[0]['review_id']],[],[OLD[0]['review_id']]),[])\n    async def test_scroll_once(self):\n        p=MagicMock();p.mouse.move=AsyncMock();p.mouse.wheel=AsyncMock();loc=p.get_by_text.return_value.filter.return_value;loc.count=AsyncMock(return_value=1);loc.scroll_into_view_if_needed=AsyncMock();loc.bounding_box=AsyncMock(return_value={'x':1,'y':1,'width':10,'height':10})\n        read=AsyncMock(side_effect=[{'ordered_ids':[OLD[0]['review_id']],'cards':OLD},{'ordered_ids':[OLD[0]['review_id'],EXTRA[0]['review_id']],'cards':OLD+EXTRA}])\n        self.assertEqual(await collect_known_photo_anchors(p,read,AsyncMock(),[EXTRA[0]['review_id']],[OLD[0]['review_id']],[OLD[0]['review_id']],sleep=AsyncMock()),EXTRA)\n        p.mouse.wheel.assert_awaited_once_with(0,650)\n\nif __name__=='__main__':unittest.main()\n"
CORE58_PATCHES=[["    if origin(page.url)!=expected: raise PilotError('ORIGIN_OR_AUTH_REQUIRED')\n    if AUTH.search(urlsplit(page.url).path) or await page.locator('input[type=password]:visible').count(): raise PilotError('LOGIN_REQUIRED')","    from auth_review_recovery import auth_screen_state\n    site=next((k for k,v in ORIGINS.items() if v==expected),'unknown')\n    state=await auth_screen_state(page,expected,origin,AUTH)\n    if state!='READY':\n        code='LOGIN_REQUIRED' if state=='LOGIN_REQUIRED' else 'ORIGIN_OR_AUTH_REQUIRED'\n        log('AUTH_SCREEN_CONFIRMED',site,{'site':site,'reason':code,'db_write':False})\n        raise PilotError(code,{'site':site})"]]
PILOT58_PATCHES=[["if(o||owner!==uid)return {code:'MANAGEMENT_OWNER_UNVERIFIED'};\nconst {data,error}=await db.from('store_baemin_reviews').select('review_id').eq('user_id',uid).order('review_id',{ascending:false}).limit(100);","if(o||owner!==uid)return {code:'MANAGEMENT_OWNER_UNVERIFIED'};\nif(!window.__ksV3AuthRefreshStarted&&typeof db.auth.startAutoRefresh==='function'){\ntry{await db.auth.startAutoRefresh();window.__ksV3AuthRefreshStarted=true;}catch{}\n}\nconst {data,error}=await db.from('store_baemin_reviews').select('review_id').eq('user_id',uid).order('review_id',{ascending:false}).limit(100);"],["return {code:ids.length?'REVIEW_DB_CONNECTED':'REVIEW_DB_BASELINE_MISSING',ids};","return {code:ids.length?'REVIEW_DB_CONNECTED':'REVIEW_DB_BASELINE_MISSING',ids,auth_refresh:window.__ksV3AuthRefreshStarted===true};"],[" if result['code']!='REVIEW_DB_CONNECTED':raise PilotError(result['code'])\n log('REVIEW_DB_CONNECTED','baemin.reviews',{'known_ids':len(result['ids']),'db_write':False})"," if result['code']!='REVIEW_DB_CONNECTED':\n  if result['code']=='MANAGEMENT_LOGIN_REQUIRED':log('AUTH_SESSION_UNVERIFIED','management',{'site':'management','db_write':False})\n  raise PilotError(result['code'])\n log('REVIEW_DB_CONNECTED','baemin.reviews',{'known_ids':len(result['ids']),'auth_refresh':result.get('auth_refresh',False),'db_write':False})"],["      db_result=await review_db_store(db_page,new_rows,cards,[anchor_id])","      from auth_review_recovery import collect_known_photo_anchors,store_with_extra_photo_evidence\n      async def store_checked(rows,observed,known):\n       return await review_db_store(db_page,rows,observed,known)\n      async def collect_checked(known,seen,previous):\n       return await collect_known_photo_anchors(page,review_card_evidence,check_review_scroll,known,seen,previous)\n      db_result,photo_recovered=await store_with_extra_photo_evidence(new_rows,cards,known_reviews,anchor_id,store_checked,collect_checked,PilotError)\n      if photo_recovered:\n       scroll_count=max(scroll_count,1)\n       log('REVIEW_PHOTO_EVIDENCE_RECOVERED',module,{'verified_new':db_result['verified_new'],'photo_count_matches':db_result['photo_count_matches'],'db_write':db_result['db_write']})"]]
NOTICE57_EXTRA="    async def test_multiple_sibling_notices(self):\n        p,c=self.setup_notice('일반 이벤트 안내',{'닫기'})\n        p.locator.return_value.count=AsyncMock(return_value=2)\n        self.assertEqual(await dismiss_review_notice(p,AsyncMock()),'CLOSE_CONTROL')\n        c['닫기'][0].click.assert_awaited_once()\n    async def test_multiple_sensitive_notices(self):\n        p,c=self.setup_notice('본인 인증',{'닫기'})\n        p.locator.return_value.count=AsyncMock(return_value=2)\n        self.assertIsNone(await dismiss_review_notice(p,AsyncMock()))\n        self.assertFalse(c)\n"
def verify_gen57(tool_root=ROOT):
    for name,digest in BASELINE.items():
        path=BASE/'55'/name
        if not path.is_file() or sha(path.read_bytes())!=digest:
            raise RuntimeError('GEN55_BASELINE_HASH_MISMATCH: '+name)
    core=(BASE/'55'/'core.py').read_text(encoding='utf-8')
    core=sub_once(core,"VERSION = '0.3.55-review-reconciliation'","VERSION = '0.3.57-popup-recovery'")
    pilot=(BASE/'55'/'pilot.py').read_text(encoding='utf-8')
    for a,b in PATCHES+RECOVERY_PATCHES:pilot=sub_once(pilot,a,b)
    notice=sub_once(NOTICE_TEST,"if __name__=='__main__':unittest.main()",NOTICE57_EXTRA+"if __name__=='__main__':unittest.main()")
    checks={'core.py':core.encode('utf-8'),'pilot.py':pilot.encode('utf-8'),'release_selftest.py':(BASE/'55'/'release_selftest.py').read_bytes(),'notice_selftest.py':notice.encode('utf-8')}
    for name,data in checks.items():
        if (BASE/'57'/name).read_bytes()!=data:raise RuntimeError('GEN57_BASELINE_MISMATCH: '+name)
    if sha((ROOT/'review-ops-v3.py').read_bytes())!=ADAPTER_HASH or sha((BASE/'57'/'review_ops.py').read_bytes())!=ADAPTER_HASH:
        raise RuntimeError('GEN57_ADAPTER_BASELINE_MISMATCH')
    if git_sha((BASE/'57'/'review_recovery_selftest.py').read_bytes())!='c65179cf7ebaf08d3bc39f78b4a7fd2ee85b25d7':
        raise RuntimeError('GEN57_RECOVERY_TEST_UNVERIFIED')
    expected={'generation':57,**{name:sha((BASE/'57'/name).read_bytes()) for name in BASELINE}}
    backups=[d for d in ROOT.glob('backup-gen55-*') if all((d/n).is_file() and git_sha((d/n).read_bytes())==h for n,h in TOOL_SHA1.items())]
    if not backups:raise RuntimeError('VERIFIED_GEN55_BACKUP_NOT_FOUND')
    old=backups[-1]
    bg=(old/'background-v3.py').read_text(encoding='utf-8')
    if bg.count(',54,55)')!=6:raise RuntimeError('BACKGROUND_GENERATION_CONTEXT')
    bg=bg.replace(',54,55)',',54,55,56,57)')
    bg=sub_once(bg,'55:"'+ADAPTER_HASH+'"}','55:"'+ADAPTER_HASH+'",56:"'+ADAPTER_HASH+'",57:"'+ADAPTER_HASH+'"}')
    runner=(old/'v3-startup-runner.py').read_text(encoding='utf-8')
    lines=runner.splitlines(keepends=True)
    match=[i for i,line in enumerate(lines) if line.startswith('EXPECTED = ')]
    if len(match)!=1:raise RuntimeError('RUNNER_EXPECTED_CONTEXT')
    lines[match[0]]='EXPECTED = '+json.dumps(expected,separators=(',',':'))+'\n'
    runner=sub_once(''.join(lines),'generation=55, target=','generation=57, target=')
    for name,data in {'background-v3.py':bg,'v3-startup-runner.py':runner}.items():
        if (tool_root/name).read_bytes()!=data.encode('utf-8'):raise RuntimeError('GEN57_TOOL_BASELINE_MISMATCH: '+name)

def build_gen58_payload(stage,tool_root):
    core=(stage/'core.py').read_text(encoding='utf-8')
    core=sub_once(core,"VERSION = '0.3.57-popup-recovery'","VERSION = '0.3.58-auth-review-evidence'")
    for a,b in CORE58_PATCHES:core=sub_once(core,a,b)
    (stage/'core.py').write_bytes(core.encode('utf-8'))
    pilot=(stage/'pilot.py').read_text(encoding='utf-8')
    for a,b in PILOT58_PATCHES:pilot=sub_once(pilot,a,b)
    (stage/'pilot.py').write_bytes(pilot.encode('utf-8'))
    for name,content,digest in [('auth_review_recovery.py',AUTH_MODULE,'fbc93a8ee083e5f439ab51f60c5e64f395a92499'),('auth_review_selftest.py',AUTH_TEST,'9c6e2244583fb7317aa288a996f80e0c6f589809')]:
        data=content.encode('utf-8')
        if git_sha(data)!=digest:raise RuntimeError('AUTH_REVIEW_TESTED_BYTES_MISMATCH: '+name)
        (stage/name).write_bytes(data)
    adapter=(ROOT/'review-ops-v3.py').read_bytes()
    bg=(tool_root/'background-v3.py').read_text(encoding='utf-8')
    if bg.count(',56,57)')!=6:raise RuntimeError('BACKGROUND_GENERATION_CONTEXT')
    bg=bg.replace(',56,57)',',56,57,58)')
    bg=sub_once(bg,'57:"'+ADAPTER_HASH+'"}','57:"'+ADAPTER_HASH+'",58:"'+ADAPTER_HASH+'"}')
    runner=(tool_root/'v3-startup-runner.py').read_text(encoding='utf-8')
    expected={'generation':58,**{name:sha((stage/name).read_bytes()) for name in (*BASELINE,'auth_review_recovery.py','auth_review_selftest.py')}}
    lines=runner.splitlines(keepends=True)
    match=[i for i,line in enumerate(lines) if line.startswith('EXPECTED = ')]
    if len(match)!=1:raise RuntimeError('RUNNER_EXPECTED_CONTEXT')
    lines[match[0]]='EXPECTED = '+json.dumps(expected,separators=(',',':'))+'\n'
    runner=sub_once(''.join(lines),'generation=57, target=','generation=58, target=')
    payload={'background-v3.py':bg.encode('utf-8'),'v3-startup-runner.py':runner.encode('utf-8'),'review-ops-v3.py':adapter}
    for name,data in payload.items():compile(data,name,'exec')
    return payload


PATCH59=[["const row={review_id:keys[0],created_at_text:d,rating,rating_source,star_groups:stars.groups,reply_marker:replyMarker,structured:structure(n,leaf,keys[0],d),unanswered:Array.from(n.querySelectorAll('button,[role=button]')).some(e=>vis(e)&&/^사장님\\s*댓글\\s*등록하기$/.test(tx(e))),raw_card_text:t};","const structured=structure(n,leaf,keys[0],d);\nconst compact=t.replace(/\\s+/g,'');\nconst moderation_pending=!structured&&!replyMarker&&compact.includes('작성된리뷰는운영정책위반가능성이있어검토중이에요')&&compact.includes('검토중에는공개되지않고,가게별점에도반영되지않아요')&&compact.includes('원문보기');\nconst row={review_id:keys[0],created_at_text:d,rating,rating_source,star_groups:stars.groups,reply_marker:replyMarker,structured,moderation_pending,unanswered:Array.from(n.querySelectorAll('button,[role=button]')).some(e=>vis(e)&&/^사장님\\s*댓글\\s*등록하기$/.test(tx(e))),raw_card_text:t};"],["if(!best||(!best.rating&&rating)||(Boolean(best.rating)===Boolean(rating)&&((!best.structured&&row.structured)||(!best.reply_marker&&replyMarker)||(!best.star_groups.length&&stars.groups.length))))best=row;","if(moderation_pending){best=row;break;}\nif(!best||(!best.rating&&rating)||(Boolean(best.rating)===Boolean(rating)&&((!best.structured&&row.structured)||(!best.reply_marker&&replyMarker)||(!best.star_groups.length&&stars.groups.length))))best=row;"],["if(!prior||(!prior.rating&&best.rating)||(Boolean(prior.rating)===Boolean(best.rating)&&((!prior.structured&&best.structured)||(!prior.reply_marker&&best.reply_marker)||(!prior.star_groups.length&&best.star_groups.length))))cards.set(best.review_id,best);","if(best.moderation_pending){cards.set(best.review_id,best);continue;}\nif(prior?.moderation_pending)continue;\nif(!prior||(!prior.rating&&best.rating)||(Boolean(prior.rating)===Boolean(best.rating)&&((!prior.structured&&best.structured)||(!prior.reply_marker&&best.reply_marker)||(!prior.star_groups.length&&best.star_groups.length))))cards.set(best.review_id,best);"],["def review_prefix(data,known):\n ordered=list(dict.fromkeys(data['ordered_ids']))\n keys=set(known)\n for i,k in enumerate(ordered):\n  if k in keys:return ordered[:i],True\n return ordered,False","def review_pending_ids(data):\n return {r['review_id'] for r in data.get('cards',[]) if r.get('moderation_pending') is True and not r.get('structured') and not r.get('unanswered')}\n\ndef review_prefix(data,known):\n pending=review_pending_ids(data)\n ordered=[k for k in dict.fromkeys(data['ordered_ids']) if k not in pending]\n keys=set(known)\n for i,k in enumerate(ordered):\n  if k in keys:return ordered[:i],True\n return ordered,False"],["  if order_trace is not None:order_trace.append({'ordered_ids':list(data['ordered_ids']),'order_at_top':data.get('order_at_top') is True})","  pending=review_pending_ids(data)\n  if pending:log('REVIEW_POLICY_PENDING_SKIPPED','baemin.reviews',{'count':len(pending)})\n  if order_trace is not None:order_trace.append({'ordered_ids':list(data['ordered_ids']),'order_at_top':data.get('order_at_top') is True,'pending_ids':sorted(pending)})"],["   return [gathered[k] for k in ordered],anchor,scrolls,next((k for k in data['ordered_ids'] if k in set(known)),None)","   return [gathered[k] for k in ordered],anchor,scrolls,next((k for k in data['ordered_ids'] if k in set(known) and k not in pending),None)"],[" absent=len(set(seeds['recent'])-{r['review_id'] for r in recent})"," pending_seen={k for window in order_trace for k in window.get('pending_ids',[])}\n absent=len(set(seeds['recent'])-{r['review_id'] for r in recent}-pending_seen)"],["      result['structured_cards']=sum(bool(r.get('structured')) for r in cards)","      result['structured_cards']=sum(bool(r.get('structured')) for r in cards)\n      result['policy_pending_cards']=len(review_pending_ids(review_data))"]]
PENDING_TEST="import unittest\nfrom pilot import review_prefix,review_pending_ids,review_db_payload,review_card_evidence\nfrom core import PilotError\ndef row(k,pending=False,structured=None):\n    return {'review_id':k,'moderation_pending':pending,'structured':structured,'unanswered':False}\nclass PendingTests(unittest.TestCase):\n    def test_mixed_order(self):\n        d={'ordered_ids':['a','p','b','old'],'cards':[row('a'),row('p',True),row('b'),row('old')]}\n        self.assertEqual(review_prefix(d,['old']),(['a','b'],True))\n    def test_pending_known_not_anchor(self):\n        d={'ordered_ids':['p','a','old'],'cards':[row('p',True),row('a'),row('old')]}\n        self.assertEqual(review_prefix(d,['p','old']),(['a'],True))\n    def test_pending_only(self):\n        d={'ordered_ids':['p','old'],'cards':[row('p',True),row('old')]}\n        self.assertEqual(review_prefix(d,['old']),([],True))\n    def test_unknown_malformed_not_skipped(self):\n        d={'ordered_ids':['a','old'],'cards':[row('a'),row('old')]}\n        self.assertEqual(review_prefix(d,['old']),(['a'],True))\n        with self.assertRaises(PilotError):review_db_payload(d['cards'][0])\n    def test_released_not_skipped(self):\n        d={'ordered_ids':['p','old'],'cards':[row('p',False,{'nickname':'normal'}),row('old')]}\n        self.assertEqual(review_prefix(d,['old']),(['p'],True))\n    def test_conflicting_flag_fails_closed(self):\n        self.assertEqual(review_pending_ids({'cards':[row('a',True,{'nickname':'normal'})]}),set())\n    def test_sync_coverage(self):\n        pending=review_pending_ids({'cards':[row('p',True)]})\n        self.assertEqual({'p','other','present'}-{'present'}-pending,{'other'})\nclass BrowserPendingTests(unittest.IsolatedAsyncioTestCase):\n    async def test_visible_notice_only(self):\n        from playwright.async_api import async_playwright\n        notice='작성된 리뷰는 운영정책 위반 가능성이 있어 검토 중이에요. 검토 중에는 공개되지 않고, 가게 별점에도 반영되지 않아요'\n        async with async_playwright() as p:\n            browser=await p.chromium.launch(channel='chrome',headless=True)\n            try:\n                page=await browser.new_page()\n                def card(k,body):\n                    return '<article><div>고객 <span aria-label=\"별점 5점\">★★★★★</span> 2026년 12월 21일 <div>리뷰번호 '+k+'</div></div><div>'+body+'</div></article>'\n                normal=card('2026122100013260','일반 리뷰')\n                pending=card('2026122100032969',notice+'<button>원문보기</button>')\n                unclear=card('2026122100040000','검토 중이에요<button>원문보기</button>')\n                await page.set_content(normal+pending+unclear)\n                d=await review_card_evidence(page)\n                self.assertEqual(review_pending_ids(d),{'2026122100032969'})\n                self.assertEqual(review_prefix(d,['2026122100040000']),(['2026122100013260'],True))\n                await page.set_content(normal+card('2026122100032969','일반 공개 리뷰')+unclear)\n                d=await review_card_evidence(page)\n                self.assertEqual(review_pending_ids(d),set())\n                self.assertEqual(review_prefix(d,['2026122100040000']),(['2026122100013260','2026122100032969'],True))\n            finally:await browser.close()\nif __name__=='__main__':unittest.main()\n"
def verify_gen58():
    candidates=[]
    for backup in ROOT.glob('backup-gen57-*'):
        try:
            if json.loads((backup/'active.json').read_text(encoding='utf-8-sig')).get('generation')!=57:continue
            verify_gen57(backup)
            with tempfile.TemporaryDirectory(prefix='verify-gen58-',dir=BASE) as tmp:
                stage=Path(tmp)/'release'
                shutil.copytree(BASE/'57',stage,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
                expected=build_gen58_payload(stage,backup)
                for p in stage.iterdir():
                    if p.is_file() and p.suffix=='.py' and (BASE/'58'/p.name).read_bytes()!=p.read_bytes():
                        raise RuntimeError('GEN58_FILE_MISMATCH: '+p.name)
                for name,data in expected.items():
                    if (ROOT/name).read_bytes()!=data:raise RuntimeError('GEN58_TOOL_MISMATCH: '+name)
            return
        except (OSError,ValueError,RuntimeError) as e:candidates.append(str(e))
    raise RuntimeError('GEN58_VERIFIED_BACKUP_REQUIRED: '+'; '.join(candidates[-3:]))

def stage_candidate(stage):
    core=(stage/'core.py').read_text(encoding='utf-8')
    core=sub_once(core,"VERSION = '0.3.58-auth-review-evidence'","VERSION = '"+VERSION+"'")
    (stage/'core.py').write_bytes(core.encode('utf-8'))
    pilot=(stage/'pilot.py').read_text(encoding='utf-8')
    for a,b in PATCH59:pilot=sub_once(pilot,a,b)
    (stage/'pilot.py').write_bytes(pilot.encode('utf-8'))
    (stage/'policy_pending_selftest.py').write_bytes(PENDING_TEST.encode('utf-8'))
    bg=(ROOT/'background-v3.py').read_text(encoding='utf-8')
    if bg.count(',57,58)')!=6:raise RuntimeError('BACKGROUND_GENERATION_CONTEXT')
    bg=bg.replace(',57,58)',',57,58,59)')
    bg=sub_once(bg,'58:"'+ADAPTER_HASH+'"}','58:"'+ADAPTER_HASH+'",59:"'+ADAPTER_HASH+'"}')
    runner=(ROOT/'v3-startup-runner.py').read_text(encoding='utf-8')
    expected={'generation':59,**{name:sha((stage/name).read_bytes()) for name in (*BASELINE,'auth_review_recovery.py','auth_review_selftest.py','policy_pending_selftest.py')}}
    lines=runner.splitlines(keepends=True)
    match=[i for i,line in enumerate(lines) if line.startswith('EXPECTED = ')]
    if len(match)!=1:raise RuntimeError('RUNNER_EXPECTED_CONTEXT')
    lines[match[0]]='EXPECTED = '+json.dumps(expected,separators=(',',':'))+'\n'
    runner=sub_once(''.join(lines),'generation=58, target=','generation=59, target=')
    payload={'background-v3.py':bg.encode('utf-8'),'v3-startup-runner.py':runner.encode('utf-8'),'review-ops-v3.py':(ROOT/'review-ops-v3.py').read_bytes()}
    for name,data in payload.items():compile(data,name,'exec')
    return payload

def atomic(path,data):
    temp=path.with_name(path.name+'.gen59-new')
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
    for args in (['release_selftest.py'],['review_recovery_selftest.py'],['notice_selftest.py'],['auth_review_selftest.py'],['policy_pending_selftest.py'],['pilot.py','status']):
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
    if old.get('generation')!=58 or 59 in old.get('rejected',[]):raise RuntimeError('GEN58_REQUIRED_OR_GEN59_REJECTED')
    if (BASE/'59').exists():raise RuntimeError('GEN59_DIRECTORY_EXISTS_NO_CHANGE')
    verify_gen58()
    backup=ROOT/('backup-gen58-'+time.strftime('%Y%m%d-%H%M%S'))
    activated=False
    preflight_only=sys.argv[1:] in ([],['--preflight-only'])
    if not preflight_only and sys.argv[1:]!=['--install']:raise RuntimeError('UNKNOWN_INSTALL_ARGUMENT')
    with tempfile.TemporaryDirectory(prefix='stage-gen59-',dir=BASE) as tmp:
        stage=Path(tmp)/'release'
        shutil.copytree(BASE/'58',stage,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
        payload=stage_candidate(stage)
        preflight(stage)
        print('GEN59_PREFLIGHT_PASSED',flush=True)
        if preflight_only:
            print('PREFLIGHT_ONLY_NO_CHANGE',flush=True)
            return
        backup.mkdir()
        for name in TOOLS:shutil.copy2(ROOT/name,backup/name)
        shutil.copy2(STATE,backup/'active.json')
        # Existing collector is stopped only after the candidate passes all local tests.
        stop_watch()
        print('GEN58_STOPPED_VERIFIED',flush=True)
        try:
            if json.loads(STATE.read_text(encoding='utf-8-sig'))!=old:raise RuntimeError('ACTIVE_STATE_CHANGED')
            stage.rename(BASE/'59')
            for name,data in payload.items():atomic(ROOT/name,data)
            atomic(STATE,json.dumps({'generation':59,'previous':58,'rejected':old.get('rejected',[])}).encode())
            activated=True
            start()
        except Exception:
            # Only rollback activation/install errors, not merchant login/access or uncertain writes.
            for name in TOOLS:atomic(ROOT/name,(backup/name).read_bytes())
            atomic(STATE,(backup/'active.json').read_bytes())
            start()
            raise
    if activated:
        print('GEN59_INSTALL_COMPLETE_START_REQUESTED',flush=True)
        print('BACKUP='+str(backup),flush=True)
        print('Check v3-startup-status.json and live DB report before calling the update successful.',flush=True)
        print('V2 not changed; existing Gen58 files and startup backup preserved.',flush=True)

if __name__=='__main__':
    try:main()
    except Exception as e:
        print('GEN59_INSTALL_FAILED: '+str(e),flush=True)
        sys.exit(1)
