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

VERSION = '0.3.3-engine-pilot'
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
