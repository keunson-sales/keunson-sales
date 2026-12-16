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

VERSION = '0.3.5-portal-pilot'
BASE = Path(os.environ.get('LOCALAPPDATA', str(Path.home()))) / 'KeunsonUnifiedV3'
APP = 'https://keunson-sales.github.io/keunson-sales/'
ORIGINS = {'management':'https://keunson-sales.github.io', 'baemin':'https://self.baemin.com', 'coupang':'https://store.coupangeats.com', 'yogiyo':'https://ceo.yogiyo.co.kr'}
MODULES = {f'{p}.{f}': 'NOT_IMPLEMENTED' for p in ('baemin','coupang','yogiyo') for f in ('reviews','ads','reply')}
MODULES.update({'baemin.ads':'READ_ONLY_PILOT', 'baemin.reviews':'READ_ONLY_PILOT', 'baemin.bid':'NOT_IMPLEMENTED'})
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
    return {'management':APP, 'baemin.ads':prefix+'/ad/campaign/'+str(b['campaign_id']), 'baemin.reviews':prefix+'/reviews'}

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
from contextlib import asynccontextmanager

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
