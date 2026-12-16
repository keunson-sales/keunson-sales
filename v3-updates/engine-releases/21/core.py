"""Common browser and local diagnostic core."""
import argparse
import asyncio
import json
import os
import re
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright

VERSION = '0.3.21-default-range-pilot'
BASE = Path(os.environ.get('LOCALAPPDATA', str(Path.home()))) / 'KeunsonUnifiedV3'
APP = 'https://keunson-sales.github.io/keunson-sales/'
ORIGINS = {'management':'https://keunson-sales.github.io', 'baemin':'https://self.baemin.com', 'coupang':'https://store.coupangeats.com', 'yogiyo':'https://ceo.yogiyo.co.kr'}
MODULES = {f'{p}.{f}': 'NOT_IMPLEMENTED' for p in ('baemin','coupang','yogiyo') for f in ('reviews','ads','reply')}
MODULES.update({'baemin.ads':'MANUAL_SCREEN_PILOT', 'baemin.reviews':'MANUAL_SCREEN_PILOT', 'yogiyo.reviews':'MANUAL_SCREEN_PILOT', 'baemin.bid':'NOT_IMPLEMENTED', 'coupang.ads':'EXISTING_EXTENSION_READ_ONLY', 'coupang.reviews':'EXISTING_EXTENSION_READ_ONLY'})
# A broad word match is evidence of ambiguity, not proof of a blocked page.
RESTRICTION_RULES = {
    'ABNORMAL_ACTIVITY_NOTICE': re.compile(r'비정상\s*동작(?:이)?\s*감지', re.I),
    'TEMPORARY_ACCESS_NOTICE': re.compile(r'(?:서비스\s*)?(?:이용|접속|접근)(?:이|이용이)?\s*(?:일시적으로\s*|잠시\s*)?제한(?:되었|됐|돼요|됩니다|되어|되었습니다|됩니다)', re.I),
    'REQUEST_LIMIT_NOTICE': re.compile(r'과도한\s*요청|요청이\s*너무\s*많', re.I),
    'HTTP_ERROR_TITLE': re.compile(r'^\s*(?:403\s+Forbidden|429\s+Too Many Requests|Access Denied|Forbidden|Too Many Requests|10057)\s*$', re.I | re.M),
}
RESTRICT = re.compile(r'\b10057\b|비정상\s*동작|접근(?:이)?\s*제한|접속(?:이)?\s*제한|이용(?:이)?\s*제한|과도한 요청|요청이 너무 많|잠시\s*후 다시 시도|too many requests|access denied|forbidden', re.I)

AUTH = re.compile(r'/login(?:/|$)|/signin(?:/|$)|/auth(?:/|$)', re.I)

class PilotError(Exception):
    def __init__(self, code, details=None):
        super().__init__(code)
        self.details = details or {}


def restriction_evidence(text, status=None):
    markers = [key for key, rule in RESTRICTION_RULES.items() if rule.search(text)]
    if status in (403, 429): markers.append('HTTP_'+str(status))
    if markers: return 'PORTAL_RESTRICTED', markers
    if RESTRICT.search(text): return 'PORTAL_REVIEW_REQUIRED', ['AMBIGUOUS_NOTICE']
    return None, []


def screen_evidence(text, status=None):
    code, markers = restriction_evidence(text, status)
    compact = re.sub(r'\s+', '', text)
    return {'http_status':status, 'restriction_code':code, 'markers':markers,
            'text_length':len(text), 'campaign_heading': '우리가게클릭' in compact,
            'ad_cost_label':'광고비' in compact, 'cpc_label':'클릭당희망광고금액' in compact,
            'budget_label':'예산' in compact, 'spend_label':'사용금액' in compact,
            'review_marker':'리뷰번호' in compact}


def utc(): return datetime.now(timezone.utc).isoformat()

def origin(url):
    u=urlsplit(url)
    return f'{u.scheme}://{u.netloc}'

def config():
    path=Path(os.environ.get('KEUNSON_V3_CONFIG', str(Path(__file__).with_name('config.json'))))
    cfg=json.loads(path.read_text(encoding='utf-8-sig'))
    b=cfg['baemin']
    if not re.fullmatch(r'\d{1,30}', str(b['shop_id'])) or not re.fullmatch(r'\d{1,30}', str(b['campaign_id'])): raise PilotError('CONFIG_INVALID')
    if not isinstance(b['store_name'], str) or not b['store_name'].strip(): raise PilotError('CONFIG_INVALID')
    return cfg

def routes(cfg):
    b=cfg['baemin']; prefix=ORIGINS['baemin']+'/shops/'+str(b['shop_id'])
    return {'management':APP, 'baemin.ads':prefix+'/ad/campaign/'+str(b['campaign_id']), 'baemin.reviews':prefix+'/reviews', 'yogiyo.reviews':ORIGINS['yogiyo']+'/reviews', 'baemin.settlement':ORIGINS['baemin']+'/orders/history'}

def log(code, module, result=None):
    # Fixed fields only. No HTML, URLs, cookies, review IDs, customer data or exception text.
    BASE.mkdir(parents=True, exist_ok=True)
    row={'version':VERSION,'at':utc(),'module':module,'code':code,'result':result or {}}
    with sqlite3.connect(BASE/'pilot.sqlite',timeout=5) as db:
        db.execute('CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY, at TEXT NOT NULL, module TEXT NOT NULL, code TEXT NOT NULL, result TEXT NOT NULL)')
        db.execute('INSERT INTO events(at,module,code,result) VALUES(?,?,?,?)',(row['at'],module,code,json.dumps(row['result'],ensure_ascii=False)))
        db.execute('DELETE FROM events WHERE id NOT IN (SELECT id FROM events ORDER BY id DESC LIMIT 200)')
    print(json.dumps(row, ensure_ascii=False),flush=True)
    return row

class Engine:
    def __init__(self,pw,profile,mode='chromium',headed=False,executable=None):
        self.pw=pw;self.profile=profile;self.mode=mode;self.headed=headed;self.executable=executable;self.pages={};self.responses={};self.ctx=None;self.lock=asyncio.Lock()
    async def start(self):
        opts={'headless':not self.headed,'viewport':{'width':1280,'height':900},'locale':'ko-KR','timezone_id':'Asia/Seoul','accept_downloads':False}
        if self.headed:
            opts.pop('viewport');opts['no_viewport']=True
        if self.executable: opts['executable_path']=self.executable
        elif self.mode=='chromium':opts['channel']='chromium'
        self.ctx=await self.pw.chromium.launch_persistent_context(str(self.profile),**opts)
        self.ctx.set_default_timeout(12000)
        return self
    async def page(self,key,url):
        async with self.lock:
            p=self.pages.get(key)
            if not p or p.is_closed():
                p=self.ctx.pages[0] if not self.pages and self.ctx.pages and self.ctx.pages[0].url=='about:blank' else await self.ctx.new_page()
                self.pages[key]=p
                response=await p.goto(url,wait_until='domcontentloaded',timeout=25000)
                self.responses[key]=response.status if response else None
            return p
    async def close(self):
        try:
            if self.ctx: await self.ctx.close()
        finally:
            self.ctx=None
            self.pages.clear()
            self.responses.clear()

async def guard(page, expected, status=None):
    if status in (403,429):
        raise PilotError('PORTAL_RESTRICTED', {'http_status':status,'markers':['HTTP_'+str(status)]})
    if origin(page.url)!=expected: raise PilotError('ORIGIN_OR_AUTH_REQUIRED')
    if AUTH.search(urlsplit(page.url).path) or await page.locator('input[type=password]:visible').count(): raise PilotError('LOGIN_REQUIRED')
    text=await page.locator('body').inner_text(timeout=12000)
    if expected != ORIGINS['management']:
        code, markers=restriction_evidence(text,status)
        if code: raise PilotError(code, screen_evidence(text,status))
    return text


# Long-lived page manager. Only management is approved for unattended use in this pilot.
# Delivery portals stay manual until permission and compatibility are established.
from contextlib import asynccontextmanager, closing

class PageManager:
    def __init__(self, engine):
        self.engine = engine
        self.locks = {}
        self.states = {}
        self.closing = False

    @asynccontextmanager
    async def task(self, key, url):
        if key != 'management' or url != APP:
            raise PilotError('PORTAL_AUTOMATION_REVIEW_REQUIRED')
        lock = self.locks.setdefault(key, asyncio.Lock())
        async with lock:
            if self.closing:
                raise PilotError('ENGINE_DRAINING')
            if self.states.get(key) == 'BLOCKED':
                raise PilotError('PAGE_REVIEW_REQUIRED')
            self.states[key] = 'RUNNING'
            try:
                page = await self.engine.page(key, url)
                await guard(page, ORIGINS['management'], self.engine.responses.get(key))
                yield page
                self.states[key] = 'READY'
            except PilotError as e:
                self.states[key] = 'BLOCKED' if str(e) in ('PORTAL_RESTRICTED', 'PORTAL_REVIEW_REQUIRED', 'LOGIN_REQUIRED', 'ORIGIN_OR_AUTH_REQUIRED') else 'ERROR'
                raise
            except BaseException:
                self.states[key] = 'ERROR'
                raise

    async def close(self):
        self.closing = True
        # Drain owned page tasks before shutting down the shared context.
        for lock in self.locks.values():
            async with lock:
                pass
        await self.engine.close()

    def status(self):
        return {'pages': len(self.engine.pages), 'states': dict(self.states), 'draining': self.closing}

# A single, owner-driven connection check. It never navigates a portal, reads
# review/advertising data, submits forms, or retries an access restriction.
PORTAL_NAMES = ('baemin', 'coupang', 'yogiyo')
PORTAL_CHOICES = {'1':'MANUAL_READY', '2':'LOGIN_REQUIRED', '3':'PORTAL_RESTRICTED', '4':'OTHER_ERROR', '0':'NOT_CHECKED'}

def portal_links(cfg):
    return {'baemin':routes(cfg)['baemin.ads'],
            'coupang':ORIGINS['coupang']+'/merchant/management/reviews',
            'yogiyo':ORIGINS['yogiyo']+'/reviews'}

def portal_report(urls, choices):
    if len(choices)!=3 or any(c not in PORTAL_CHOICES for c in choices):
        raise PilotError('INVALID_MANUAL_CHOICES')
    result={}
    for platform,choice in zip(PORTAL_NAMES,choices):
        paths=[urlsplit(u).path for u in urls if origin(u)==ORIGINS[platform]]
        seen=bool(paths)
        code=PORTAL_CHOICES[choice]
        if code=='MANUAL_READY' and not any(not AUTH.search(path) and path not in ('','/') for path in paths):
            code='SCREEN_NOT_CONFIRMED'
        result[platform]={'code':code,'origin_seen':seen,'automatic_access':'NOT_VERIFIED','store_verified':False}
    return {'platforms':result,'manual_only':True,'db_write':False,'portal_requests_by_program':False}

def save_portal_report(result):
    BASE.mkdir(parents=True,exist_ok=True)
    dest=BASE/'portal-readiness.json'; tmp=dest.with_suffix('.tmp')
    tmp.write_text(json.dumps({'at':utc(),**result},ensure_ascii=False),encoding='utf8')
    os.replace(tmp,dest)


def parse_portal_choices(value):
    value=value.strip()
    return list(value) if re.fullmatch(r'[0-4]{3}',value) else value.split()

def extension_freshness(code, timestamp, now=None):
    if code != 'DB_VERIFIED':
        return 'NOT_VERIFIED'
    try:
        now=now or datetime.now(timezone.utc)
        stamp=datetime.fromisoformat(timestamp.replace('Z','+00:00'))
        age=(now-stamp).total_seconds()
        return 'FRESH' if 0 <= age <= 900 else 'STALE'
    except (ValueError, TypeError, AttributeError):
        return 'UNKNOWN'

async def coupang_saved_data(page):
    """Read only owner-scoped management records; never open a delivery portal."""
    if origin(page.url)!=ORIGINS['management']:
        raise PilotError('MANAGEMENT_ORIGIN_REQUIRED')
    data=await page.evaluate("""async () => {
      const db=window.__ksRealtimeClient;
      if(!db)return {code:'MANAGEMENT_NOT_READY'};
      const {data:auth,error}=await db.auth.getSession();
      const owner=auth?.session?.user?.id;
      if(error||!owner)return {code:'LOGIN_REQUIRED'};
      const day=new Date(Date.now()+9*3600000).toISOString().slice(0,10);
      const since=new Date(Date.now()-15*60000).toISOString();
      const devices=await db.from('ks_pc_transfer_pilot_v1')
        .select('collector_status,collector_status_at')
        .eq('owner_id',owner).eq('enabled',true)
        .gte('collector_status_at',since).limit(2);
      const ad=await db.from('ks_cloud_ad_observations_v1')
        .select('observed_at,period_start,period_type,cumulative_spend,ad_sales,ad_orders,ad_impressions,ad_clicks,vat_basis')
        .eq('user_id',owner).eq('platform','coupang').eq('collection_source','pc')
        .eq('period_type','day').eq('period_start',day)
        .order('observed_at',{ascending:false}).limit(1);
      const review=await db.from('store_coupang_reviews')
        .select('updated_at').eq('user_id',owner)
        .order('updated_at',{ascending:false}).limit(1);
      const d=devices.data?.length===1&&!devices.error?devices.data[0]:null;
      const clean=x=>x?{code:x.code||null,enabled:x.enabled===true,last_success:x.last_success||null}:null;
      return {code:'READ_ONLY',day,device_state:devices.error?'READ_ERROR':!d?(devices.data?.length>1?'MULTIPLE_ACTIVE':'NO_FRESH_DEVICE'):'ONE_ACTIVE',
        status_at:d?.collector_status_at||null,extension_version:d?.collector_status?.version||null,
        ads:clean(d?.collector_status?.ads?.coupang),reviews:clean(d?.collector_status?.reviews?.coupang),
        platform_health:{baemin:{ads:clean(d?.collector_status?.ads?.baemin),reviews:clean(d?.collector_status?.reviews?.baemin)},yogiyo:{ads:clean(d?.collector_status?.ads?.yogiyo),reviews:clean(d?.collector_status?.reviews?.yogiyo)}},
        ad_record:ad.error?null:ad.data?.[0]||null,ad_read_error:!!ad.error,
        review_updated_at:review.error?null:review.data?.[0]?.updated_at||null,review_read_error:!!review.error};
    }""")
    if data.get('code')!='READ_ONLY':
        return {'code':data.get('code','READ_ERROR'),'db_write':False,'portal_requests':0}
    for key in ('ads','reviews'):
        item=data.get(key)
        if isinstance(item,dict):
            item['freshness']=extension_freshness(item.get('code'),item.get('last_success'))
    for platform in (data.get('platform_health') or {}).values():
        for item in platform.values():
            if isinstance(item,dict):
                item['freshness']=extension_freshness(item.get('code'),item.get('last_success'))
    data.update({'source':'existing_extension_saved_records','db_write':False,
                 'portal_requests':0,'remote_commands':0,'reply':'NOT_IMPLEMENTED'})
    return data


# Offline-testable screen classification; no clicks, navigation, reloads or writes.
# Exact known labels are intentionally conservative; unknown dialogs fail closed.
def screen_state(target, text, dialogs, path_ok, store_ok):
    restriction, markers = restriction_evidence(text)
    if restriction:
        return {'state':restriction,'markers':markers,'write_ready':False}
    compact=re.sub(r'\s+','',text)
    if not path_ok:
        state='WRONG_SCREEN'
    elif dialogs:
        state='DIALOG_REVIEW_REQUIRED'
    elif not store_ok:
        state='STORE_UNVERIFIED'
    elif target.endswith('.ads'):
        labels=('우리가게클릭','입찰가','클릭당희망광고금액')
        state='READ_LABELS_PRESENT' if any(x in compact for x in labels) and ('광고비' in compact or '사용금액' in compact) else 'LAYOUT_OR_LOADING_UNVERIFIED'
    elif target.endswith('.reviews'):
        empty=any(x in compact for x in ('리뷰가없습니다','등록된리뷰가없습니다','작성된리뷰가없습니다'))
        review=any(x in compact for x in ('리뷰번호','리뷰관리','리뷰목록','리뷰답변'))
        state='EMPTY_NOTICE_PRESENT' if empty else 'REVIEW_LABELS_PRESENT' if review else 'LAYOUT_OR_LOADING_UNVERIFIED'
    else:
        state='UNKNOWN_TARGET'
    return {'state':state,'dialog_count':len(dialogs),'path_matches':bool(path_ok),'store_visible':bool(store_ok),'write_ready':False,'coverage_verified':False}

async def manual_screen_state(page, target, expected_url, store_name):
    platform=target.split('.')[0]
    if platform not in ('baemin','yogiyo') or origin(page.url)!=ORIGINS[platform]:
        raise PilotError('ORIGIN_OR_AUTH_REQUIRED')
    text=await guard(page,ORIGINS[platform])
    dialogs=await page.locator('[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible, [aria-modal=true]:visible').count()
    path_ok=urlsplit(page.url).path.rstrip('/')==urlsplit(expected_url).path.rstrip('/')
    store_ok=bool(store_name) and ''.join(store_name.split()) in ''.join(text.split())
    result=screen_state(target,text,[True]*min(dialogs,100),path_ok,store_ok)
    result.update({'manual_only':True,'portal_requests_by_program':False,'db_write':False})
    return result


# V3 settlement staging: operator-opened rendered details only.
# No automatic portal navigation, clicks, retries, or production database writes.
from datetime import date, timedelta


def settlement_day(value=None):
    # Fixed KST offset avoids a tzdata dependency on Windows.
    from datetime import timedelta
    today=(datetime.now(timezone.utc)+timedelta(hours=9)).date()
    try: day=date.fromisoformat(value) if value else today-timedelta(days=1)
    except ValueError: raise PilotError('INVALID_SETTLEMENT_DATE') from None
    if day>=today: raise PilotError('INVALID_SETTLEMENT_DATE')
    return day.isoformat()


def settlement_record(text, target_day, store):
    code,_=restriction_evidence(text)
    if code: raise PilotError(code)
    def one(label, pattern):
        values=re.findall(r'(?m)^\s*(?:'+label+r')\s*[:：]?\s*('+pattern+r')\s*$',text)
        if len(values)!=1: raise PilotError('SETTLEMENT_FIELD_UNVERIFIED',{'field':label})
        return values[0]
    if not store or ''.join(store.split()) not in ''.join(text.split()):
        raise PilotError('STORE_UNVERIFIED')
    oid=one('주문번호|주문 번호',r'[A-Za-z0-9-]{5,40}')
    ds=one('주문일시|주문 일시|주문일자|주문 일자|주문일',r'\d{4}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2}\.?\s*(?:(?:오전|오후)\s*)?(?:\d{1,2}:\d{2}(?::\d{2})?)?')
    y,m,d=map(int,re.findall(r'\d+',ds)[:3])
    try: actual=date(y,m,d).isoformat()
    except ValueError: raise PilotError('INVALID_ORDER_DATE') from None
    if actual!=target_day: raise PilotError('ORDER_DATE_MISMATCH')
    gross=int(one('주문금액|주문 금액',r'[0-9][0-9,]*\s*원').replace(',','').replace('원','').strip())
    net=int(one(r'입금예정금액(?:\s*\([^\n]*\))?|입금 예정 금액',r'[-+]?[0-9][0-9,]*\s*원').replace(',','').replace('원','').strip())
    if gross>100000000 or abs(net)>100000000: raise PilotError('AMOUNT_UNVERIFIED')
    return {'order_id':oid,'order_date':actual,'gross':gross,'net':net}


def stage_settlement(record, shop_id, path=None):
    if path is None:
        BASE.mkdir(parents=True,exist_ok=True);path=BASE/'v3-settlement-stage.sqlite'
    with closing(sqlite3.connect(path,timeout=3)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS stage(shop_id TEXT, order_id TEXT, order_date TEXT, gross INTEGER, net INTEGER, captured_at TEXT, PRIMARY KEY(shop_id,order_id))')
        key=(str(shop_id),record['order_id']); fields=(record['order_date'],record['gross'],record['net'])
        old=db.execute('SELECT order_date,gross,net FROM stage WHERE shop_id=? AND order_id=?',key).fetchone()
        if old is not None and old!=fields: raise PilotError('STAGED_ORDER_CONFLICT')
        if old is None: db.execute('INSERT INTO stage VALUES(?,?,?,?,?,?)',(*key,*fields,utc()))
        n,gross,net=db.execute('SELECT COUNT(*),COALESCE(SUM(gross),0),COALESCE(SUM(net),0) FROM stage WHERE shop_id=? AND order_date=?',(str(shop_id),record['order_date'])).fetchone()
    return {'state':'LOCAL_STAGED' if old is None else 'ALREADY_STAGED','day':record['order_date'],'count':n,'gross':gross,'net':net,'coverage_verified':False,'db_write':False,'local_stage_write':old is None}


async def capture_settlement(page,cfg,day):
    # Guard the page before reading a unique visible detail; do not combine a
    # list row from one order with a settlement total from another order.
    if origin(page.url)!=ORIGINS['baemin'] or urlsplit(page.url).path.rstrip('/')!='/orders/history':
        raise PilotError('WRONG_SETTLEMENT_SCREEN')
    body=await guard(page,ORIGINS['baemin'])
    dialogs=page.locator('[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible, [aria-modal=true]:visible')
    n=await dialogs.count()
    if n>1: raise PilotError('DETAIL_SCOPE_UNVERIFIED')
    text=await dialogs.first.inner_text(timeout=5000) if n==1 else body
    # Only retain explicitly verified financial fields, never raw customer text.
    row=settlement_record(text,day,cfg['baemin']['store_name'])
    return stage_settlement(row,cfg['baemin']['shop_id'])

 
# V3-only coverage journal. A visible list is not proof of full-day coverage.
def observe_order_list(rows, day, store, shop_id, path=None):
    if path is None:
        BASE.mkdir(parents=True,exist_ok=True);path=BASE/'v3-settlement-stage.sqlite'
    ids=set(); skipped=0
    for text in rows:
        code,_=restriction_evidence(text)
        if code:raise PilotError(code)
        if not store or ''.join(store.split()) not in ''.join(text.split()):
            skipped+=1;continue
        oid=re.findall(r'(?m)^\s*(?:주문번호|주문 번호)\s*[:：]?\s*([A-Za-z0-9-]{5,40})\s*$',text)
        dates=re.findall(r'(?m)^\s*(?:주문일시|주문 일시|주문일자|주문 일자|주문일)\s*[:：]?\s*(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})',text)
        try:valid=len(dates)==1 and date(*map(int,dates[0])).isoformat()==day
        except ValueError:valid=False
        if len(oid)!=1 or not valid:skipped+=1;continue
        ids.add(oid[0])
    if not ids:raise PilotError('ORDER_LIST_UNVERIFIED',{'visible_rows':len(rows),'unverified_rows':skipped})
    with closing(sqlite3.connect(path,timeout=3)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS expected(shop_id TEXT,order_date TEXT,order_id TEXT,PRIMARY KEY(shop_id,order_date,order_id))')
        db.executemany('INSERT OR IGNORE INTO expected VALUES(?,?,?)',[(str(shop_id),day,i) for i in ids])
    return {**settlement_progress(shop_id,day,path),'observed_this_read':len(ids),'unverified_rows':skipped}


def settlement_progress(shop_id, day, path=None):
    if path is None:
        BASE.mkdir(parents=True,exist_ok=True);path=BASE/'v3-settlement-stage.sqlite'
    with closing(sqlite3.connect(path,timeout=3)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS expected(shop_id TEXT,order_date TEXT,order_id TEXT,PRIMARY KEY(shop_id,order_date,order_id))')
        db.execute('CREATE TABLE IF NOT EXISTS stage(shop_id TEXT, order_id TEXT, order_date TEXT, gross INTEGER, net INTEGER, captured_at TEXT, PRIMARY KEY(shop_id,order_id))')
        key=(str(shop_id),day)
        expected={r[0] for r in db.execute('SELECT order_id FROM expected WHERE shop_id=? AND order_date=?',key)}
        saved=list(db.execute('SELECT order_id,gross,net FROM stage WHERE shop_id=? AND order_date=?',key))
    matched=expected&{r[0] for r in saved}
    return {'state':'LOCAL_PROGRESS','day':day,'observed_count':len(expected),'matched_count':len(matched),'missing_count':len(expected-matched),'staged_count':len(saved),'gross':sum(r[1] for r in saved),'net':sum(r[2] for r in saved),'coverage_verified':False,'db_write':False}



# Headers identify columns; values need not repeat the header or store name.
def parse_order_table(rows, day, store):
    def compact(s):return re.sub(r'\s+','',s)
    header=None; ids=set(); verified=set(); rejected=0
    for cells in rows:
        if not isinstance(cells,list) or not all(isinstance(x,str) for x in cells):continue
        labels=[compact(x) for x in cells]
        if '주문번호' in labels and any(x in labels for x in ('주문시각','주문일시','주문일자')):
            idcols=[i for i,x in enumerate(labels) if x=='주문번호']
            datecols=[i for i,x in enumerate(labels) if x in ('주문시각','주문일시','주문일자')]
            storecols=[i for i,x in enumerate(labels) if x in ('가게명','매장명','가게','매장')]
            header=(idcols[0],datecols[0],storecols[0] if len(storecols)==1 else None,len(cells)) if len(idcols)==len(datecols)==1 else None
            continue
        if not header:continue
        oi,di,si,width=header
        if len(cells)!=width:continue
        candidates=re.findall(r'(?m)^\s*([A-Z0-9-]{5,40})\s*$',cells[oi])
        ds=re.findall(r'(?<!\d)(\d{4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})(?!\d)',cells[di])
        try:valid=len(ds)==1 and date(*map(int,ds[0])).isoformat()==day
        except ValueError:valid=False
        if len(candidates)!=1 or not valid:rejected+=1;continue
        oid=candidates[0];ids.add(oid)
        if si is not None and store and compact(cells[si])==compact(store):verified.add(oid)
    return ids,verified,rejected


async def capture_order_list(page,cfg,day):
    if origin(page.url)!=ORIGINS['baemin'] or urlsplit(page.url).path.rstrip('/')!='/orders/history':
        raise PilotError('WRONG_SETTLEMENT_SCREEN')
    body=await guard(page,ORIGINS['baemin'])
    if await page.locator('[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible, [aria-modal=true]:visible').count():
        raise PilotError('DIALOG_REVIEW_REQUIRED')
    rows=await page.evaluate("""() => {
      const visible=e=>!!(e.getClientRects().length && getComputedStyle(e).visibility!=='hidden' && getComputedStyle(e).display!=='none');
      return Array.from(document.querySelectorAll('tr,[role=row]')).filter(visible).slice(0,1001)
        .map(r=>Array.from(r.children).filter(c=>visible(c)&&c.matches('td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]')).map(c=>(c.innerText||'').trim()));
    }""")
    if len(rows)>1000:raise PilotError('ORDER_LIST_TOO_LARGE')
    ids,verified,rejected=parse_order_table(rows,day,cfg['baemin']['store_name'])
    summary=re.findall(r'주문\s*수\s*([0-9,]+)\s*건',body)
    info={'visible_rows':len(rows),'parsed_orders':len(ids),'store_verified_orders':len(verified),'unverified_rows':rejected,'screen_total':int(summary[0].replace(',','')) if len(summary)==1 else None,'coverage_verified':False,'db_write':False}
    if not ids:raise PilotError('ORDER_TABLE_LAYOUT_UNVERIFIED',info)
    if not verified or ids!=verified:
        return {'state':'ORDER_LIST_READ_STORE_UNVERIFIED',**info}
    # Reuse the established journal only for explicitly identified store rows.
    canonical=[cfg['baemin']['store_name']+'\n주문번호 '+i+'\n주문일시 '+day for i in sorted(verified)]
    return {**observe_order_list(canonical,day,cfg['baemin']['store_name'],cfg['baemin']['shop_id']),**info}


# Operator confirms the store filter once per V3 browser session. The journal
# remains local; a confirmation is not a claim of automatic store verification.
def settlement_filter_marker(body, store):
    compact=re.sub(r'\s+','',body)
    if store and re.sub(r'\s+','',store) in compact:return 'TARGET_STORE_TEXT'
    if '음식배달가게전체' in compact:return 'ALL_FOOD_STORES'
    raise PilotError('STORE_FILTER_UNRECOGNIZED')


async def settlement_session(page,cfg):
    if origin(page.url)!=ORIGINS['baemin'] or urlsplit(page.url).path.rstrip('/')!='/orders/history':
        raise PilotError('WRONG_SETTLEMENT_SCREEN')
    body=await guard(page,ORIGINS['baemin'])
    if await page.locator('[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible, [aria-modal=true]:visible').count():
        raise PilotError('DIALOG_REVIEW_REQUIRED')
    return {'page':page,'marker':settlement_filter_marker(body,cfg['baemin']['store_name'])}


async def confirmed_order_rows(page,cfg,session):
    if not session or session['page'] is not page:raise PilotError('STORE_SESSION_CONFIRM_REQUIRED')
    current=await settlement_session(page,cfg)
    if current['marker']!=session['marker']:raise PilotError('STORE_SESSION_CONFIRM_REQUIRED')
    body=await guard(page,ORIGINS['baemin'])
    if session.get('automatic'):
        if session.get('blocked'):raise PilotError('PORTAL_RESTRICTED')
        if session.get('default_range'):
            marker,window=verify_default_range(body,session['day'],cfg['baemin']['store_name'],session['single_store'])
            if marker!=session['marker'] or window!=session['window']:raise PilotError('ORDER_FILTER_CHANGED')
        else:
            verify_yesterday_filter(body,session['day'],cfg['baemin']['store_name'],session['single_store'])
    rows=await page.evaluate("""() => {
      const visible=e=>!!(e.getClientRects().length && getComputedStyle(e).visibility!=='hidden' && getComputedStyle(e).display!=='none');
      return Array.from(document.querySelectorAll('tr,[role=row]')).filter(visible).slice(0,1001)
        .map(r=>Array.from(r.children).filter(c=>visible(c)&&c.matches('td,th,[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]')).map(c=>(c.innerText||'').trim()));
    }""")
    if len(rows)>1000:raise PilotError('ORDER_LIST_TOO_LARGE')
    return body,rows


def confirmed_table_ids(rows,day,store):
    ids,verified,rejected=parse_order_table(rows,day,store)
    # If a store column actually exists, enforce it. Otherwise use the
    # operator-confirmed filter and do not demand a store name in each row.
    has_store_col=any('주문번호' in [re.sub(r'\s+','',x) for x in r] and
        any(re.sub(r'\s+','',x) in ('가게명','매장명','가게','매장') for x in r) for r in rows)
    if has_store_col and ids!=verified:raise PilotError('STORE_COLUMN_MISMATCH')
    if not ids:raise PilotError('ORDER_TABLE_LAYOUT_UNVERIFIED',{'visible_rows':len(rows),'unverified_rows':rejected})
    return ids,rejected


def journal_order_ids(ids,shop_id,day,path=None):
    if path is None:
        BASE.mkdir(parents=True,exist_ok=True);path=BASE/'v3-settlement-stage.sqlite'
    with closing(sqlite3.connect(path,timeout=3)) as db, db:
        db.execute('CREATE TABLE IF NOT EXISTS expected(shop_id TEXT,order_date TEXT,order_id TEXT,PRIMARY KEY(shop_id,order_date,order_id))')
        db.executemany('INSERT OR IGNORE INTO expected VALUES(?,?,?)',[(str(shop_id),day,i) for i in ids])
    return settlement_progress(shop_id,day,path)


async def capture_confirmed_list(page,cfg,day,session):
    body,rows=await confirmed_order_rows(page,cfg,session)
    ids,rejected=confirmed_table_ids(rows,day,cfg['baemin']['store_name'])
    summary=re.findall(r'주문\s*수\s*([0-9,]+)\s*건',body)
    return {**journal_order_ids(ids,cfg['baemin']['shop_id'],day),'visible_rows':len(rows),'parsed_orders':len(ids),
            'unverified_rows':rejected,'screen_total':int(summary[0].replace(',','')) if len(summary)==1 else None,
            'store_basis':'OPERATOR_CONFIRMED_FILTER'}


def parse_inline_settlements(rows,day,store):
    allowed,_=confirmed_table_ids(rows,day,store)
    header=None; current=None; sections={}
    for cells in rows:
        labels=[re.sub(r'\s+','',x) for x in cells]
        if '주문번호' in labels and any(x in labels for x in ('주문시각','주문일시','주문일자')):
            header=cells;current=None;continue
        if header is None:continue
        if len(cells)==len(header):
            ids,_,_=parse_order_table([header,cells],day,store)
            current=next(iter(ids)) if len(ids)==1 and ids<=allowed else None
            if current:sections.setdefault(current,[])
        elif current and cells:
            sections[current].append('\n'.join(cells))
    records=[];incomplete=0
    for oid,parts in sections.items():
        text='\n'.join(parts)
        if '정산정보' not in re.sub(r'\s+','',text):continue
        code,_=restriction_evidence(text)
        if code:raise PilotError(code)
        def amount(label, signed=False):
            values=re.findall(r'(?m)^\s*(?:'+label+r')\s*[:：]?\s*('+ (r'[-+]?' if signed else '') +r'[0-9][0-9,]*)\s*원\s*$',text)
            if len(values)!=1:return None
            return int(values[0].replace(',',''))
        gross=amount(r'주문\s*금액')
        net=amount(r'입금\s*예정\s*금액(?:\s*\([^\n]*\))?',True)
        if gross is None or net is None or gross>100000000 or abs(net)>100000000:
            incomplete+=1;continue
        records.append({'order_id':oid,'order_date':day,'gross':gross,'net':net})
    return records,incomplete


async def capture_confirmed_detail(page,cfg,day,session):
    _,rows=await confirmed_order_rows(page,cfg,session)
    records,incomplete=parse_inline_settlements(rows,day,cfg['baemin']['store_name'])
    if not records:raise PilotError('INLINE_SETTLEMENT_UNVERIFIED',{'expanded_incomplete':incomplete,'visible_rows':len(rows)})
    if len(records)!=1:raise PilotError('DETAIL_SCOPE_UNVERIFIED',{'readable_details':len(records)})
    return {**stage_settlement(records[0],cfg['baemin']['shop_id']),'store_basis':'OPERATOR_CONFIRMED_FILTER'}


# V3 batch pilot, started by the operator on the normal, authenticated page.
# Only ordinary visible read controls are used; never force clicks or retry a restriction.
FIN_FIELDS=(('주문금액',1),('고객할인비용',1),('중개이용료',1),('배달비',1),
            ('배달팁 할인비용',1),('결제정산수수료',1),('부가세',1),
            ('가게배달팁',1),('만나서결제금액',1),('입금예정금액',1))


def full_order_payload(rows,day,store):
    ids,_=confirmed_table_ids(rows,day,store)
    header=None; current=None; records={}; sections={}
    for cells in rows:
        labels=[re.sub(r'\s+','',x) for x in cells]
        if '주문번호' in labels and any(x in labels for x in ('주문시각','주문일시','주문일자')):
            header=cells;current=None;continue
        if not header:continue
        if len(cells)==len(header):
            found,_,_=parse_order_table([header,cells],day,store)
            current=next(iter(found)) if len(found)==1 and found<=ids else None
            if current:
                records[current]=dict(zip([re.sub(r'\s+','',x) for x in header],cells))
                sections[current]=[]
        elif current and cells:sections[current].append('\n'.join(cells))
    result=[]; rejected=0
    for oid,meta in records.items():
        text='\n'.join(sections[oid]).replace('\r','').replace('−','-').replace('–','-')
        try:
            if '정산정보' not in re.sub(r'\s+','',text):raise ValueError()
            finance=text.split('정산정보',1)[1] if '정산정보' in text else text
            raw=[]; values={}
            for label,_ in FIN_FIELDS:
                pattern=re.escape(label) if label!='입금예정금액' else r'입금예정금액(?:[ \t]*\([^\n]*\))?'
                matches=re.findall(r'(?m)^[ \t]*(?:\([A-E]\)[ \t]*)?('+pattern+r')[ \t]*[:：]?[ \t]*(?:\n[ \t]*)?([-+]?[0-9][0-9,]*)[ \t]*원[ \t]*$',finance)
                if len(matches)>1 or (not matches and label in ('주문금액','입금예정금액')):raise ValueError()
                if matches:
                    v=int(matches[0][1].replace(',',''))
                    if abs(v)>100000000:raise ValueError()
                    values[label]=v;raw.extend((label,str(v)+'원'))
                else:values[label]=0
            if any(values[k]>0 for k in ('고객할인비용','중개이용료','배달비','배달팁 할인비용','결제정산수수료','부가세','만나서결제금액')):raise ValueError()
            if values['주문금액']<0 or values['가게배달팁']<0:raise ValueError()
            if sum(values[k] for k in values if k!='입금예정금액')!=values['입금예정금액']:raise ValueError()
            dt=next(meta[k] for k in ('주문시각','주문일시','주문일자') if k in meta)
            mt=re.search(r'(오전|오후)?\s*(\d{1,2}):(\d{2}):(\d{2})',dt)
            if not mt:raise ValueError()
            ap,h,m,s=mt.groups();h=int(h);m=int(m);s=int(s)
            if ap:
                if not 1<=h<=12:raise ValueError()
                h=h%12+(12 if ap=='오후' else 0)
            if not (0<=h<24 and 0<=m<60 and 0<=s<60):raise ValueError()
            status=[x.strip() for x in meta['주문번호'].splitlines() if x.strip() in ('배달완료','포장완료','픽업완료','완료','주문완료')]
            if len(status)!=1 or not re.fullmatch(r'[A-Z][A-Z0-9-]{7,39}',oid):raise ValueError()
            method=meta.get('수령방법','').strip()
            service=meta.get('광고·서비스','').strip()
            if method=='배달' and '가게배달' in re.sub(r'\s+','',service):
                method='가게배달'
            if not re.search(r'픽업|포장|가게배달|직접배달|알뜰배달|한집배달',method):raise ValueError()
            # Only explicitly shown deposit dates are retained.
            deposit=re.findall(r'(?m)^[ \t]*(20\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\.',finance)
            if deposit:
                y,mo,d=map(int,deposit[-1]);date(y,mo,d);raw.append(f'{y}. {mo}. {d}.')
            result.append({'platform':'baemin','order_id':oid,'ordered_at':f'{day} {h:02}:{m:02}:{s:02}',
                'status':status[0],'order_type':method,'delivery_method':method,
                'raw_settlement_text':'\n'.join(raw),'captured_at':utc(),
                'gross':values['주문금액'],'net':values['입금예정금액']})
        except (ValueError,StopIteration,KeyError,TypeError):
            rejected+=1
    return result,len(ids)-len(result)


def batch_path(shop,day):
    if not re.fullmatch(r'\d{1,30}',str(shop)):raise PilotError('CONFIG_INVALID')
    BASE.mkdir(parents=True,exist_ok=True)
    return BASE/f'v3-baemin-batch-{shop}-{day}.json'


def batch_read(shop,day):
    p=batch_path(shop,day)
    if not p.exists():return {}
    d=json.loads(p.read_text(encoding='utf8'))
    if d.get('day')!=day or d.get('shop')!=str(shop):raise PilotError('BATCH_IDENTITY_MISMATCH')
    return {r['order_id']:r for r in d['orders']}


def batch_write(shop,day,records):
    p=batch_path(shop,day); old=batch_read(shop,day)
    for r in records:
        prior=old.get(r['order_id'])
        if prior and any(prior[k]!=r[k] for k in ('ordered_at','raw_settlement_text','status','delivery_method')):
            raise PilotError('BATCH_ORDER_CONFLICT')
        old[r['order_id']]=r
    tmp=p.with_suffix('.tmp')
    tmp.write_text(json.dumps({'shop':str(shop),'day':day,'orders':list(old.values())},ensure_ascii=False),encoding='utf8')
    os.replace(tmp,p)
    return old


def total_on_screen(body):
    x=re.findall(r'주문\s*수\s*([0-9,]+)\s*건',body)
    if len(x)!=1:raise PilotError('ORDER_TOTAL_UNVERIFIED')
    n=int(x[0].replace(',',''))
    if not 1<=n<=2000:raise PilotError('ORDER_TOTAL_UNVERIFIED')
    return n


async def unique_click(page,label):
    for candidates in (page.get_by_role('button',name=label,exact=True).or_(page.get_by_role('link',name=label,exact=True)),page.get_by_text(label,exact=True)):
        candidates=candidates.filter(visible=True)
        n=await candidates.count()
        if n==1:
            await candidates.click(timeout=5000)
            return
        if n>1:raise PilotError('READ_CONTROL_UNVERIFIED',{'control':label})
    raise PilotError('READ_CONTROL_UNVERIFIED',{'control':label})


async def read_full_page(page,cfg,day,session):
    body,rows=await confirmed_order_rows(page,cfg,session)
    ids,rejected=confirmed_table_ids(rows,day,cfg['baemin']['store_name'])
    if session.get('automatic') and rejected:raise PilotError('ORDER_DATE_OR_ID_UNVERIFIED',{'rejected':rejected})
    total=total_on_screen(body)
    records,missing=full_order_payload(rows,day,cfg['baemin']['store_name'])
    if missing:
        # Preserve already verified details even if expansion cannot proceed.
        batch_write(cfg['baemin']['shop_id'],day,records)
        journal_order_ids(ids,cfg['baemin']['shop_id'],day)
        if session.get('blocked'):raise PilotError('PORTAL_RESTRICTED')
        await unique_click(page,'모두 펼쳐보기')
        deadline=asyncio.get_running_loop().time()+15
        while True:
            body,rows=await confirmed_order_rows(page,cfg,session)
            current,_=confirmed_table_ids(rows,day,cfg['baemin']['store_name'])
            if current!=ids or total_on_screen(body)!=total:raise PilotError('ORDER_PAGE_CHANGED')
            records,missing=full_order_payload(rows,day,cfg['baemin']['store_name'])
            if not missing or asyncio.get_running_loop().time()>=deadline:break
            await asyncio.sleep(0.5)
    saved=batch_write(cfg['baemin']['shop_id'],day,records)
    journal_order_ids(ids,cfg['baemin']['shop_id'],day)
    return ids,total,len(records),missing,len(saved)


async def collect_batch(page,cfg,day,session):
    # Start at page 1; the caller confirms the selected date and store.
    seen=set();total=None
    for number in range(1,201):
        ids,n,count,missing,saved=await read_full_page(page,cfg,day,session)
        if total is None:total=n
        if n!=total or seen&ids or len(seen|ids)>total:raise PilotError('PAGE_COVERAGE_MISMATCH')
        seen.update(ids)
        log('BATCH_PAGE_PROGRESS','baemin.settlement',{'page':number,'seen':len(seen),'total':total,'page_read':count,'page_missing':missing,'saved':saved,'db_write':False})
        if missing:raise PilotError('PAGE_FINANCIAL_FIELDS_UNVERIFIED',{'page':number,'missing':missing,'saved':saved})
        if len(seen)==total:
            full=batch_read(cfg['baemin']['shop_id'],day)
            if set(full)!=seen:raise PilotError('BATCH_COVERAGE_MISMATCH')
            return {'state':'BATCH_READY','total':total,'count':len(full),'gross':sum(r['gross'] for r in full.values()),'net':sum(r['net'] for r in full.values()),'db_write':False}
        await guard(page,ORIGINS['baemin'])
        if session.get('blocked'):raise PilotError('PORTAL_RESTRICTED')
        await unique_click(page,str(number+1))
        deadline=asyncio.get_running_loop().time()+15
        while True:
            _,rows=await confirmed_order_rows(page,cfg,session)
            try:next_ids,_=confirmed_table_ids(rows,day,cfg['baemin']['store_name'])
            except PilotError as e:
                if str(e)!='ORDER_TABLE_LAYOUT_UNVERIFIED':raise
                next_ids=set()
            if next_ids and not next_ids&seen:break
            if asyncio.get_running_loop().time()>=deadline:raise PilotError('NEXT_PAGE_UNCONFIRMED',{'page':number+1})
            await asyncio.sleep(0.5)
    raise PilotError('BATCH_PAGE_LIMIT')


async def upload_verified_batch(engine,cfg,day,ready,interactive=True):
    shop=cfg['baemin']['shop_id'];data=batch_read(shop,day)
    if not ready or ready.get('state')!='BATCH_READY' or len(data)!=ready.get('total'):
        raise PilotError('FULL_BATCH_REQUIRED')
    # Existing management importer checks all financial fields before saving.
    page=await engine.page('management',APP)
    async def authenticated():
        try:
            await guard(page,ORIGINS['management'])
        except PilotError as e:
            if str(e)=='LOGIN_REQUIRED':return False
            raise
        return await page.evaluate("""async ()=>{const db=window.__ksRealtimeClient;if(!db)return false;const {data,error}=await db.auth.getSession();return !error&&!!data?.session?.user?.id;}""")
    if not await authenticated():
        if not interactive:raise PilotError('MANAGEMENT_LOGIN_REQUIRED')
        print('V3 브라우저의 경영관리에서 직접 로그인하세요. 권선점 계정인지 확인한 다음 PowerShell에서 Enter를 누르세요.',flush=True)
        await asyncio.to_thread(input)
        if not await authenticated():raise PilotError('LOGIN_REQUIRED')
    await page.wait_for_function("()=>!!window.ksSettlement171&&typeof window.ksOpenSettlement171==='function'&&!!window.__ksRealtimeClient",timeout=15000)
    payload={'version':'1.1.2','orders':list(data.values()),'count':len(data)}
    result=await page.evaluate("""async payload=>{
      const db=window.__ksRealtimeClient;
      const {data:auth,error}=await db.auth.getSession();const owner=auth?.session?.user?.id;
      if(error||!owner)return {code:'LOGIN_REQUIRED'};
      if(document.querySelector('#ks171save')?.disabled===false&&!document.querySelector('#ks171preview')?.hidden)return {code:'EXISTING_PREVIEW'};
      const before=document.querySelector('#ks235ImportState')?.textContent||'';
      window.ksOpenSettlement171();window.ksSettlement171.accept(payload,true);
      const end=Date.now()+90000;
      while(Date.now()<end){
        const msg=document.querySelector('#ks235ImportState')?.textContent||'';
        if(msg!==before&&/수동 저장 필요|저장 실패|전송 실패|이전 미저장/.test(msg))return {code:'IMPORT_REVIEW_REQUIRED'};
        if(msg!==before&&/서버 저장 확인/.test(msg))break;
        await new Promise(r=>setTimeout(r,500));
      }
      const expected=new Map(payload.orders.map(r=>[r.order_id,r]));const ids=[...expected.keys()];
      let verified=0;
      for(let i=0;i<ids.length;i+=100){
        const {data,error}=await db.from('baemin_settlement_v14171').select('order_id,gross,net').eq('owner_id',owner).eq('order_date',payload.orders[0].ordered_at.slice(0,10)).in('order_id',ids.slice(i,i+100));
        if(error)return {code:'DB_READ_ERROR'};
        for(const row of data||[]){const e=expected.get(row.order_id);if(e&&Number(row.gross)===e.gross&&Number(row.net)===e.net)verified++;}
      }
      return {code:verified===ids.length?'DB_VERIFIED':'DB_VERIFY_UNCONFIRMED',count:verified,total:ids.length};
    }""",payload)
    return result


def journal_expected(shop,day):
    path=BASE/'v3-settlement-stage.sqlite'
    if not path.exists():raise PilotError('NO_PRIOR_BATCH')
    with closing(sqlite3.connect(path,timeout=3)) as db:
        return {r[0] for r in db.execute('SELECT order_id FROM expected WHERE shop_id=? AND order_date=?',(str(shop),day))}


async def resume_batch_page(page,cfg,day,session):
    # Recover only a missing page of a previously enumerated complete day.
    body,rows=await confirmed_order_rows(page,cfg,session)
    ids,_=confirmed_table_ids(rows,day,cfg['baemin']['store_name'])
    total=total_on_screen(body)
    shop=cfg['baemin']['shop_id']
    expected=journal_expected(shop,day)
    full=batch_read(shop,day)
    if len(expected)!=total or not set(full)<=expected or not ids<=expected or not expected-set(full)<=ids:
        raise PilotError('RESUME_PAGE_UNVERIFIED',{'total':total,'previous_seen':len(expected),'saved':len(full),'missing':len(expected-set(full))})
    if expected-set(full):
        ids,n,count,missing,saved=await read_full_page(page,cfg,day,session)
        if n!=total or not ids<=expected:raise PilotError('PAGE_COVERAGE_MISMATCH')
        full=batch_read(shop,day)
        if missing or set(full)!=expected:
            raise PilotError('PAGE_FINANCIAL_FIELDS_UNVERIFIED',{'missing':len(expected-set(full)),'saved':len(full)})
    if set(full)!=expected:raise PilotError('BATCH_COVERAGE_MISMATCH')
    return {'state':'BATCH_READY','total':total,'count':len(full),'gross':sum(r['gross'] for r in full.values()),'net':sum(r['net'] for r in full.values()),'db_write':False,'resumed':True}


def recovered_ready(shop,day,expected_count):
    expected=journal_expected(shop,day)
    full=batch_read(shop,day)
    if not 1<=expected_count<=2000 or len(expected)!=expected_count or set(full)!=expected:
        raise PilotError('FULL_BATCH_REQUIRED',{'expected_count':expected_count,'journal_count':len(expected),'saved_count':len(full)})
    if any(r.get('platform')!='baemin' or r.get('ordered_at','')[:10]!=day for r in full.values()):
        raise PilotError('BATCH_IDENTITY_MISMATCH')
    return {'state':'BATCH_READY','total':expected_count,'count':len(full),'gross':sum(r['gross'] for r in full.values()),'net':sum(r['net'] for r in full.values()),'db_write':False,'resumed':True}


def selected_calendar_day(body,day):
    # Read the numeric date/range in the order filter, never depend on
    # today's/yesterday's preset wording. Reject a different or mixed range.
    head=body.split('주문번호',1)[0]
    pattern=r'(?<!\d)(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})(?!\d)\s*\.?'
    matches=list(re.finditer(pattern,head))
    if not matches:return False
    dates=[]
    try:
        for match in matches:dates.append(date(*map(int,match.groups())).isoformat())
    except ValueError:return False
    if any(x!=day for x in dates):return False
    # A compact second endpoint may omit the year, e.g. 2026.12.15 - 12.16.
    tail=head[matches[-1].end():]
    short=re.match(r'\s*(?:\([월화수목금토일]\))?\s*[~～–—-]\s*(\d{1,2})\s*[./월]\s*(\d{1,2})(?!\d)',tail)
    if short:
        try:return date(int(day[:4]),*map(int,short.groups())).isoformat()==day
        except ValueError:return False
    if re.match(r'\s*(?:\([월화수목금토일]\))?\s*[~～–—-]',tail):return False
    return True


def yesterday_heading(body,day):
    return selected_calendar_day(body,day)


async def one_visible(locators,code):
    for loc in locators:
        loc=loc.filter(visible=True)
        n=await loc.count()
        if n==1:return loc
        if n>1:raise PilotError(code,{'candidate_count':n})
    return None


async def wait_control(make,checked,code,seconds=10):
    deadline=asyncio.get_running_loop().time()+seconds
    while True:
        await checked()
        loc=await make()
        if loc is not None:return loc
        if asyncio.get_running_loop().time()>=deadline:raise PilotError(code)
        await asyncio.sleep(0.25)


def month_heading_pattern(y,m):
    return re.compile(r'^\s*'+str(y)+r'\s*(?:년|[./-])\s*0?'+str(m)+r'\s*(?:월|\.)?\s*\Z')


async def month_panel(page,y,m):
    header=await one_visible((page.get_by_text(month_heading_pattern(y,m)),),'CALENDAR_MONTH_AMBIGUOUS')
    if header is None:return None
    # The closest ancestor with a full set of day-number controls is the
    # month panel. Do not choose a number from an unrelated order row.
    scope=header
    any_month=re.compile(r'^\s*20\d{2}\s*(?:년|[./-])\s*\d{1,2}\s*(?:월|\.)?\s*\Z')
    for _ in range(7):
        scope=scope.locator('xpath=..')
        if await scope.count()!=1:break
        if await scope.get_by_text(any_month).filter(visible=True).count()!=1:break
        n=0
        for v in ('1','7','14','21','28'):
            if await scope.get_by_text(v,exact=True).filter(visible=True).count():n+=1
        if n==5:return scope
    return None


async def numeric_date_control(page,y,m,d):
    # Prefer a complete date exposed in a real button's accessible name.
    pattern=re.compile(r'^\s*'+str(y)+r'\s*(?:년|[./-])\s*0?'+str(m)+r'\s*(?:월|[./-])\s*0?'+str(d)+r'\s*(?:일|\.)?\s*(?:\([월화수목금토일]\)|[월화수목금토일]요일)?\s*\Z')
    loc=await one_visible((page.get_by_role('button',name=pattern),page.get_by_role('gridcell',name=pattern)),'CALENDAR_DATE_AMBIGUOUS')
    if loc is not None:return loc
    panel=await month_panel(page,y,m)
    if panel is None:return None
    return await one_visible((panel.get_by_role('button',name=str(d),exact=True),panel.get_by_text(str(d),exact=True)),'CALENDAR_DATE_AMBIGUOUS')


async def choose_numeric_date(page,day,checked):
    # Date range selector observed in the period dialog. The selected day
    # is a numeric calendar cell, clicked separately as start and end.
    y,m,d=map(int,day.split('-'))
    period=page.get_by_text('기간',exact=True).filter(visible=True)
    # Restrict the input lookup to the visible period dialog. The date field
    # can be an HTML input: its value is not included in get_by_text().
    scope=period
    dialog=None
    for _ in range(9):
        scope=scope.locator('xpath=..')
        if await scope.count()!=1:break
        if await scope.get_by_text('날짜',exact=True).filter(visible=True).count()==1 and await scope.get_by_role('button',name='적용',exact=True).filter(visible=True).count()==1:
            dialog=scope
            break
    if dialog is None:raise PilotError('PERIOD_DIALOG_SCOPE_UNVERIFIED')
    log('AUTO_PERIOD_DIALOG_READY','baemin.settlement',{'day':day,'db_write':False})
    range_pattern=re.compile(r'^\s*20\d{2}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}\.?\s*(?:\([월화수목금토일]\))?\s*[~～–—-]\s*(?:20\d{2}\s*\.\s*)?\d{1,2}\s*\.\s*\d{1,2}\.?\s*(?:\([월화수목금토일]\))?\s*\Z')
    async def range_value(loc):
        return await loc.evaluate("(e)=> e.matches('input') ? e.value : (e.innerText || '')")
    async def range_control():
        fields=dialog.locator('input:not([type=password])').filter(visible=True)
        matches=[]
        n=await fields.count()
        if n>20:raise PilotError('DATE_INPUT_SCOPE_UNVERIFIED')
        for i in range(n):
            field=fields.nth(i)
            if range_pattern.fullmatch(await range_value(field)):matches.append(field)
        if len(matches)>1:raise PilotError('DATE_RANGE_AMBIGUOUS')
        if matches:return matches[0]
        return await one_visible((dialog.get_by_role('button',name=range_pattern),dialog.get_by_text(range_pattern)),'DATE_RANGE_AMBIGUOUS')
    async def click_step(loc,code):
        await checked()
        try:
            await loc.click(timeout=8000)
        except Exception as e:
            if type(e).__name__=='TimeoutError':raise PilotError(code,{'day':day}) from None
            raise
    # When the date tab is already selected, leave it alone.
    rng=await range_control()
    if rng is None:
        date_tab=lambda:one_visible((dialog.get_by_role('tab',name='날짜',exact=True),dialog.get_by_role('button',name='날짜',exact=True),dialog.get_by_text('날짜',exact=True)),'DATE_TAB_AMBIGUOUS')
        tab=await wait_control(date_tab,checked,'DATE_TAB_UNVERIFIED')
        await click_step(tab,'DATE_TAB_CLICK_TIMEOUT')
        rng=await wait_control(range_control,checked,'DATE_RANGE_CONTROL_UNVERIFIED')
    log('AUTO_DATE_RANGE_FOUND','baemin.settlement',{'day':day,'db_write':False})
    # Click the actual date range input or its uniquely identified button.
    # A normal click on the readonly value opens the same calendar as a user.
    await click_step(rng,'DATE_RANGE_CLICK_TIMEOUT')
    log('AUTO_DATE_RANGE_CLICKED','baemin.settlement',{'day':day,'db_write':False})
    # For historical dates, move backwards using explicitly named month
    # controls. Never guess an unlabeled arrow or click an unrelated day.
    any_month=re.compile(r'^\s*(20\d{2})\s*(?:년|[./-])\s*(\d{1,2})\s*(?:월|\.)?\s*\Z')
    previous=re.compile(r'^\s*(?:이전\s*(?:달|월)|지난\s*달|Previous\s+month)\s*\Z',re.I)
    deadline=asyncio.get_running_loop().time()+15
    for _ in range(61):
        await checked()
        cell=await numeric_date_control(page,y,m,d)
        if cell is not None:break
        headings=await page.get_by_text(any_month).filter(visible=True).all_inner_texts()
        months=[]
        for h in headings:
            match=any_month.fullmatch(h)
            if match:months.append(tuple(map(int,match.groups())))
        if months and (y,m)<min(months):
            back=await one_visible((page.get_by_role('button',name=previous),page.locator('button[title]').filter(has_text=previous)),'CALENDAR_NAV_AMBIGUOUS')
            if back is None:raise PilotError('CALENDAR_PREVIOUS_MONTH_UNVERIFIED')
            await checked();await back.click(timeout=5000)
            await asyncio.sleep(0.3)
        else:
            if asyncio.get_running_loop().time()>=deadline:raise PilotError('CALENDAR_DATE_UNVERIFIED',{'day':day,'visible_months':len(months)})
            await asyncio.sleep(0.25)
    else:raise PilotError('CALENDAR_MONTH_LIMIT')
    if cell is None:raise PilotError('CALENDAR_DATE_UNVERIFIED',{'day':day})
    log('AUTO_CALENDAR_DATE_FOUND','baemin.settlement',{'day':day,'db_write':False})
    await checked()
    if not await cell.is_enabled():raise PilotError('CALENDAR_DATE_DISABLED',{'day':day})
    await cell.click(timeout=5000)
    log('AUTO_CALENDAR_START_SELECTED','baemin.settlement',{'day':day,'db_write':False})
    await asyncio.sleep(0.25)
    async def same_cell():return await numeric_date_control(page,y,m,d)
    cell=await wait_control(same_cell,checked,'CALENDAR_END_DATE_UNVERIFIED')
    if not await cell.is_enabled():raise PilotError('CALENDAR_DATE_DISABLED',{'day':day})
    await checked();await cell.click(timeout=5000)
    log('AUTO_CALENDAR_END_SELECTED','baemin.settlement',{'day':day,'db_write':False})
    # First Apply belongs to the calendar; require an unambiguous visible
    # button (if two are visible, use the nearest verified calendar panel).
    async def inner_apply():
        panel=await month_panel(page,y,m)
        if panel is not None:
            scope=panel
            for _ in range(5):
                buttons=scope.get_by_role('button',name='적용',exact=True).filter(visible=True)
                n=await buttons.count()
                if n==1:return buttons
                if n>1:break
                scope=scope.locator('xpath=..')
        return await one_visible((page.get_by_role('button',name='적용',exact=True),),'CALENDAR_APPLY_AMBIGUOUS')
    apply=await wait_control(inner_apply,checked,'CALENDAR_APPLY_UNVERIFIED')
    await checked();await apply.click(timeout=5000)
    log('AUTO_CALENDAR_APPLIED','baemin.settlement',{'day':day,'db_write':False})
    # Verify that the period dialog remains and the selected range now
    # displays the requested numeric day before applying its outer filter.
    deadline=asyncio.get_running_loop().time()+10
    while True:
        await checked()
        rng=await range_control()
        if await period.count()==1 and rng is not None and selected_calendar_day(await range_value(rng),day):break
        if asyncio.get_running_loop().time()>=deadline:raise PilotError('CALENDAR_RANGE_UNVERIFIED',{'day':day})
        await asyncio.sleep(0.25)
    async def outer_apply():return await one_visible((page.get_by_role('button',name='적용',exact=True),),'DATE_APPLY_AMBIGUOUS')
    apply=await wait_control(outer_apply,checked,'DATE_APPLY_UNVERIFIED')
    await checked();await apply.click(timeout=5000)
    log('AUTO_DATE_APPLIED','baemin.settlement',{'day':day,'db_write':False})
    deadline=asyncio.get_running_loop().time()+20
    while True:
        body=await checked()
        if not await period.count() and selected_calendar_day(body,day) and re.search(r'주문\s*수\s*[\d,]+\s*건',body):return body
        if asyncio.get_running_loop().time()>=deadline:raise PilotError('DATE_FILTER_UNVERIFIED',{'day':day})
        await asyncio.sleep(0.5)


def verify_yesterday_filter(body,day,store,single_store=False):
    if not yesterday_heading(body,day):raise PilotError('YESTERDAY_DATE_UNVERIFIED',{'day':day})
    # Check only the filter header, not order contents or the merchant menu.
    head=body.split('주문번호',1)[0]
    compact=re.sub(r'\s+','',head)
    if not all(s in compact for s in ('전체결제방법','전체광고·서비스','배달완료')):
        raise PilotError('ORDER_FILTER_UNVERIFIED')
    if '음식배달가게전체' in compact:
        if not single_store:raise PilotError('SINGLE_STORE_CONFIRM_REQUIRED')
        return 'ALL_FOOD_STORES'
    if re.sub(r'\s+','',store) in compact:return 'TARGET_STORE_TEXT'
    raise PilotError('STORE_FILTER_UNRECOGNIZED')


def default_range_dates(body):
    head=body.split('주문번호',1)[0]
    pattern=r'(?<!\d)(20\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?\s*(?:\([월화수목금토일]\))?\s*(?:[~～–—-]\s*(?:(20\d{2})\s*\.\s*)?(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?)?'
    matches=list(re.finditer(pattern,head))
    if len(matches)!=1:raise PilotError('DEFAULT_RANGE_UNVERIFIED')
    y,m,d,y2,m2,d2=matches[0].groups()
    try:
        lo=date(int(y),int(m),int(d))
        hi=date(int(y2 or y),int(m2),int(d2)) if m2 else lo
        if not y2 and hi<lo:hi=date(int(y)+1,int(m2),int(d2))
    except ValueError:raise PilotError('DEFAULT_RANGE_UNVERIFIED') from None
    if hi<lo or (hi-lo).days>6:raise PilotError('DEFAULT_RANGE_UNVERIFIED')
    return lo.isoformat(),hi.isoformat()


def verify_default_range(body,day,store,single_store=False):
    lo,hi=default_range_dates(body)
    if not lo<=day<=hi:
        raise PilotError('TARGET_OUTSIDE_DEFAULT_RANGE',{'day':day,'from':lo,'to':hi})
    head=body.split('주문번호',1)[0]
    compact=re.sub(r'\s+','',head)
    # Preserve the same store/payment/service scope as the verified
    # single-day collector. All-status screens are handled row by row.
    if not all(s in compact for s in ('전체결제방법','전체광고·서비스')):
        raise PilotError('ORDER_FILTER_UNVERIFIED',{'payment_all':'전체결제방법' in compact,'service_all':'전체광고·서비스' in compact})
    if '음식배달가게전체' in compact:
        if not single_store:raise PilotError('SINGLE_STORE_CONFIRM_REQUIRED')
        return 'ALL_FOOD_STORES',(lo,hi)
    if re.sub(r'\s+','',store) in compact:return 'TARGET_STORE_TEXT',(lo,hi)
    raise PilotError('STORE_FILTER_UNRECOGNIZED')


def mixed_order_rows(rows,day,store):
    # Return every order ID/date in display order, and a separate table
    # containing ONLY the target day's completed orders and their details.
    header=None; meta=None; entries=[]; target_rows=[]; seen=set(); keep=False; cancelled=0
    for cells in rows:
        labels=[re.sub(r'\s+','',x) for x in cells]
        if '주문번호' in labels and any(x in labels for x in ('주문시각','주문일시','주문일자')):
            idcols=[i for i,x in enumerate(labels) if x=='주문번호']
            dtcols=[i for i,x in enumerate(labels) if x in ('주문시각','주문일시','주문일자')]
            sc=[i for i,x in enumerate(labels) if x in ('가게명','매장명','가게','매장')]
            if len(idcols)!=1 or len(dtcols)!=1 or len(sc)>1:raise PilotError('ORDER_TABLE_LAYOUT_UNVERIFIED')
            header=cells;meta=(idcols[0],dtcols[0],sc[0] if sc else None)
            target_rows.append(cells);keep=False;continue
        if header is None:continue
        if len(cells)!=len(header):
            if keep and cells:target_rows.append(cells)
            continue
        keep=False
        oi,di,si=meta
        # Use the proven multiline order ID pattern; status can precede ID.
        ids=re.findall(r'(?m)^\s*([A-Z0-9-]{5,40})[ \t]*$',cells[oi])
        ds=re.findall(r'(?<!\d)(\d{4})\s*[./-]\s*(\d{1,2})\s*[./-]\s*(\d{1,2})(?!\d)',cells[di])
        if len(ids)!=1 or len(ds)!=1:raise PilotError('ORDER_DATE_OR_ID_UNVERIFIED')
        try:actual=date(*map(int,ds[0])).isoformat()
        except ValueError:raise PilotError('ORDER_DATE_OR_ID_UNVERIFIED') from None
        oid=ids[0]
        if oid in seen:raise PilotError('DUPLICATE_ORDER_ON_PAGE')
        if si is not None and re.sub(r'\s+','',cells[si])!=re.sub(r'\s+','',store):raise PilotError('STORE_COLUMN_MISMATCH')
        seen.add(oid);entries.append((oid,actual))
        if actual!=day:continue
        states={x.strip() for x in cells[oi].splitlines()}
        if states&{'배달완료','포장완료','픽업완료','완료','주문완료'}:
            keep=True;target_rows.append(cells)
        elif states&{'주문취소','취소','취소완료','배달취소'}:
            cancelled+=1
        else:raise PilotError('TARGET_ORDER_STATUS_UNVERIFIED')
    if not entries:raise PilotError('ORDER_TABLE_LAYOUT_UNVERIFIED')
    return entries,target_rows,cancelled


def check_page_order(entries,previous=None):
    days=[x[1] for x in entries]
    if (previous is not None and days[0]>previous) or any(a<b for a,b in zip(days,days[1:])):
        raise PilotError('ORDER_SORT_UNVERIFIED')
    return days[-1]


async def collect_default_range(page,cfg,day,session):
    store=cfg['baemin']['store_name'];shop=cfg['baemin']['shop_id']
    seen=set();target=set();previous=None;total=None;cancelled=0;boundary=False
    for number in range(1,201):
        body,rows=await confirmed_order_rows(page,cfg,session)
        entries,subset,excluded=mixed_order_rows(rows,day,store)
        ids={x[0] for x in entries}
        current_total=total_on_screen(body)
        if total is None:total=current_total
        if current_total!=total or seen&ids or len(seen|ids)>total:raise PilotError('PAGE_COVERAGE_MISMATCH')
        previous=check_page_order(entries,previous)
        if any(not session['window'][0]<=x[1]<=session['window'][1] for x in entries):raise PilotError('ORDER_OUTSIDE_VISIBLE_RANGE')
        seen.update(ids);cancelled+=excluded
        expected,_,rejected=parse_order_table(subset,day,store)
        if rejected:raise PilotError('TARGET_ROW_UNVERIFIED')
        if expected:
            if target&expected:raise PilotError('DUPLICATE_TARGET_ORDER')
            target.update(expected)
            journal_order_ids(expected,shop,day)
            records,missing=full_order_payload(subset,day,store)
            if records:batch_write(shop,day,records)
            if missing:
                # Expand only pages that contain the requested date, and
                # parse/store only the target rows.
                if session.get('blocked'):raise PilotError('PORTAL_RESTRICTED')
                await guard(page,ORIGINS['baemin'])
                await unique_click(page,'모두 펼쳐보기')
                deadline=asyncio.get_running_loop().time()+15
                while True:
                    body,rows=await confirmed_order_rows(page,cfg,session)
                    now,subset,excluded_now=mixed_order_rows(rows,day,store)
                    if now!=entries or excluded_now!=excluded or total_on_screen(body)!=total:raise PilotError('ORDER_PAGE_CHANGED')
                    records,missing=full_order_payload(subset,day,store)
                    if not missing or asyncio.get_running_loop().time()>=deadline:break
                    await asyncio.sleep(0.5)
                if records:batch_write(shop,day,records)
                if missing:raise PilotError('PAGE_FINANCIAL_FIELDS_UNVERIFIED',{'page':number,'missing':missing})
        log('DEFAULT_RANGE_PAGE','baemin.settlement',{'page':number,'listed':len(seen),'range_total':total,'target_seen':len(target),'cancelled_excluded':cancelled,'db_write':False})
        # Stop at the older-date boundary only after checking monotonic
        # date order across every observed row and page.
        if previous<day:
            boundary=True;break
        if len(seen)==total:
            boundary=True;break
        await guard(page,ORIGINS['baemin'])
        if session.get('blocked'):raise PilotError('PORTAL_RESTRICTED')
        await unique_click(page,str(number+1))
        deadline=asyncio.get_running_loop().time()+15
        while True:
            _,next_rows=await confirmed_order_rows(page,cfg,session)
            try:next_entries,_,_=mixed_order_rows(next_rows,day,store)
            except PilotError as e:
                if str(e)!='ORDER_TABLE_LAYOUT_UNVERIFIED':raise
                next_entries=[]
            if next_entries and not {x[0] for x in next_entries}&seen:break
            if asyncio.get_running_loop().time()>=deadline:raise PilotError('NEXT_PAGE_UNCONFIRMED',{'page':number+1})
            await asyncio.sleep(0.5)
    if not boundary:raise PilotError('BATCH_PAGE_LIMIT')
    if not target:return {'code':'ZERO_ORDERS_REVIEW','day':day,'cancelled_excluded':cancelled,'db_write':False}
    full=batch_read(shop,day)
    if set(full)!=target:raise PilotError('BATCH_COVERAGE_MISMATCH',{'target_count':len(target),'saved_count':len(full)})
    return {'state':'BATCH_READY','total':len(target),'count':len(full),'gross':sum(r['gross'] for r in full.values()),'net':sum(r['net'] for r in full.values()),'cancelled_excluded':cancelled,'coverage_basis':'DESCENDING_DATE_BOUNDARY','db_write':False}


async def auto_yesterday(engine,cfg,day,single_store=False):
    day=settlement_day(day)
    page=await engine.page('baemin.settlement',routes(cfg)['baemin.settlement'])
    session={'page':page,'automatic':True,'default_range':True,'day':day,'single_store':single_store,'blocked':False}
    def observe(response):
        if origin(response.url)==ORIGINS['baemin'] and response.status in (403,429):session['blocked']=True
    page.on('response',observe)
    async def checked():
        if session['blocked']:raise PilotError('PORTAL_RESTRICTED')
        return await guard(page,ORIGINS['baemin'],engine.responses.get('baemin.settlement'))
    body=await checked()
    if urlsplit(page.url).path.rstrip('/')!='/orders/history':raise PilotError('WRONG_SETTLEMENT_SCREEN')
    log('AUTO_ORDER_SCREEN','baemin.settlement',{'day':day,'db_write':False})
    deadline=asyncio.get_running_loop().time()+25
    while True:
        body=await checked()
        head=body.split('주문번호',1)[0]
        if re.search(r'주문\s*수\s*[\d,]+\s*건',head) and re.search(r'20\d{2}\.\s*\d{1,2}\.\s*\d{1,2}',head):break
        if asyncio.get_running_loop().time()>=deadline:raise PilotError('ORDER_SCREEN_NOT_READY',{'day':day})
        await asyncio.sleep(0.5)
    session['marker'],session['window']=verify_default_range(body,day,cfg['baemin']['store_name'],single_store)
    actual=await settlement_session(page,cfg)
    if actual['marker']!=session['marker']:raise PilotError('STORE_SESSION_CONFIRM_REQUIRED')
    log('DEFAULT_RANGE_VERIFIED','baemin.settlement',{'day':day,'from':session['window'][0],'to':session['window'][1],'db_write':False})
    if re.search(r'주문\s*수\s*0\s*건',body):return {'code':'ZERO_ORDERS_REVIEW','day':day,'db_write':False}
    ready=await collect_default_range(page,cfg,day,session)
    if ready.get('state')!='BATCH_READY':return ready
    log(ready['state'],'baemin.settlement',ready)
    if session['blocked']:raise PilotError('PORTAL_RESTRICTED')
    return await upload_verified_batch(engine,cfg,day,ready,interactive=False)
