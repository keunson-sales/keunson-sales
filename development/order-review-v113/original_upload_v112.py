"""Read-only V1.3 SQLite uploader. No printer or existing sales writes."""
import argparse, datetime as dt, getpass, json, pathlib, re, sqlite3, time
import urllib.request, urllib.error, urllib.parse
from KeunsonCapture_V1_7 import scan
URL='https://yeabulnezsjvhlvifjbp.supabase.co'
KEY='sb_publishable_iUAPQw0AKcfcHJEVDqruKA_pMLpxuWp'
TABLE='printer_orders_v14'
KST=dt.timezone(dt.timedelta(hours=9))

def request(path, payload=None, token=None, prefer=None):
    headers={'apikey':KEY,'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    if prefer: headers['Prefer']=prefer
    req=urllib.request.Request(URL+path,data=None if payload is None else json.dumps(payload,ensure_ascii=False).encode(),headers=headers)
    with urllib.request.urlopen(req,timeout=30) as r:
        body=r.read(); return json.loads(body) if body else None

def rows(root):
    for channel, filename in [('baemin','sales_v11.sqlite'),('coupang','coupang_sales_v12.sqlite')]:
        path=root/'db'/filename
        with sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=10) as db:
            db.row_factory=sqlite3.Row
            for raw in db.execute('SELECT * FROM orders ORDER BY ordered_at'):
                r=dict(raw); r['channel']=channel
                r['ordered_at']=dt.datetime.fromisoformat(r['ordered_at']).replace(tzinfo=KST).isoformat()
                if not re.fullmatch(r'[가-힣0-9]{1,15}동',r.get('region') or ''):r['region']=None
                yield {k:r.get(k) for k in ('channel','order_id','ordered_at','kind','gross','discount','paid','tip','delivery_base','delivery_discount','total','region')} | {'discount_known':True}
    for r in scan(root):
        r['ordered_at']=dt.datetime.fromisoformat(r['ordered_at']).replace(tzinfo=KST).isoformat()
        yield r

# V1.9 menu extraction, independent of money capture.
from KeunsonCapture_V1_3 import parse as parse_baemin, parse_coupang
from KeunsonCapture_V1_7 import parse as parse_extra

def receipt_identity(raw, channel):
    if channel=='baemin':
        x=parse_baemin(raw); return x[0],x[1],x[3]
    if channel=='coupang':
        x=parse_coupang(raw); return x[0],x[1],x[2]
    x,_=parse_extra(raw,channel); return x['order_id'],x['ordered_at'],x['gross']

def extract_items(raw,channel,gross):
    s=raw.decode('cp949','strict').replace('\r','')
    s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','')
    if '테스트' in s: raise ValueError('test')
    sections=re.split(r'-{20,}',s)
    indices=[i for i,v in enumerate(sections[:-1]) if re.search(r'메\s*뉴(?:\s*명)?\s*수\s*량\s*(?:금\s*액|가\s*격)',v)]
    if len(indices)!=1:raise ValueError('menu header')
    block=sections[indices[0]+1]
    items=[]; last=None; group=''; pending='';
    def add(name,q,amount,is_option):
        nonlocal last
        name=re.sub(r'\s+',' ',name).strip(); name=re.sub(r'^\[\s+','[',name)
        if not name or not re.search('[가-힣A-Za-z]',name) or len(name)>300:raise ValueError('name')
        if q is not None and not 1<=q<=999:raise ValueError('quantity')
        if is_option:
            if not items:raise ValueError('orphan option')
            last={'name':name,'quantity':q,'amount':amount}
            if group:last['group']=group
            items[-1]['options'].append(last)
        else:
            last={'name':name,'quantity':q,'amount':amount,'options':[]};items.append(last)
    if channel=='baemin':
        # CR fragments split digits across columns; spaces delimit the quantity and amount.
        records=re.split(r'(?m)^\s*└\s*',block)
        # Multiple main menu lines may occur between options. Split at lines with explicit quantity and amount.
        for line in block.splitlines():
            line=line.strip()
            if not line or line=='-':continue
            opt=line.startswith('└'); line=line.lstrip('└').strip()
            if opt:
                pending=line
                # If the option has no amount on this line, wait for next numeric line.
                if not re.search(r'\s{2,}\d[\d,\s]*$',line):continue
                name,amount=re.split(r'\s{2,}(?=\d[\d,\s]*$)',line,maxsplit=1)
                add(name,None,int(re.sub(r'[,\s]','',amount)),True);pending='';continue
            if pending:
                if re.fullmatch(r'[\d,\s]+',line):add(pending,None,int(re.sub(r'[,\s]','',line)),True);pending='';continue
                raise ValueError('unresolved option')
            m=re.fullmatch(r'(.+?)\s{2,}(\d+)\s{2,}([\d,\s]+)',line)
            if not m:raise ValueError('main format')
            add(m[1],int(m[2]),int(re.sub(r'[,\s]','',m[3])),False)
        if pending:raise ValueError('pending')
    else:
        for rawline in block.splitlines():
            line=rawline.strip()
            if not line:continue
            if re.match(r'^(배달료|배달비|합계|주문합계)\s*:',line):break
            if channel=='special' and line.startswith('-'):
                group=line[1:].strip();continue
            m=re.fullmatch(r'(.+?)\s+(\d+)\s+([\d,]+)',line)
            # Yogiyo zero-price options have a blank amount column.
            if not m and channel=='yogiyo' and line.startswith('-'):
                z=re.fullmatch(r'(.+?)\s{2,}(\d+)',line)
                if z:m=(None,z[1],z[2],'0')
            if m:
                name=m[1];opt=name.startswith(('+','-',':'));name=name[1:].strip() if opt else name
                if not opt:group=''
                add(name,int(m[2]),int(m[3].replace(',','')),opt)
            elif last is not None and not line.startswith(('+','-',':')):
                # preserve printed continuation without guessing word spacing
                if re.search(r'\s{2,}\d+$',line):raise ValueError('ambiguous line')
                last['name']+=' '+line
                if len(last['name'])>300:raise ValueError('long name')
            else:raise ValueError('unparsed menu')
    if not items or len(items)>100 or sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items)!=gross:raise ValueError('menu total mismatch')
    return items

class MenuSync:
    def __init__(self,root):
        self.root=root;self.files={};self.sent=set()
    def candidates(self,data):
        known={(r['channel'],r['order_id'],dt.datetime.fromisoformat(r['ordered_at']).replace(tzinfo=KST).isoformat()):r for r in data}
        candidates={}; conflicts=set()
        for folder,channel in [('Baemin','baemin'),('Coupang','coupang'),('Yogiyo','yogiyo'),('Ddangyo','ddangyo'),('Special','special'),('Naver','naver')]:
            for p in (self.root/'spool'/folder).glob('*.prn'):
                try:
                    stat=p.stat();sig=(stat.st_mtime_ns,stat.st_size)
                    if time.time()-stat.st_mtime<3:continue
                    old=self.files.get(p)
                    if old is None or old[0]!=sig:
                        value=None
                        try:
                            raw=p.read_bytes();oid,when,gross=receipt_identity(raw,channel)
                            when=dt.datetime.fromisoformat(when).replace(tzinfo=KST).isoformat()
                            value=((channel,oid,when),gross,extract_items(raw,channel,gross))
                        except (ValueError,UnicodeError,IndexError):pass
                        self.files[p]=(sig,value)
                    value=self.files[p][1]
                    if value is None:continue
                    key,gross,items=value
                    if key not in known or known[key]['gross']!=gross:continue
                    if key in candidates and candidates[key]['items']!=items:conflicts.add(key)
                    candidates[key]={'channel':key[0],'order_id':key[1],'ordered_at':key[2],'gross':gross,'items':items}
                except OSError:continue
        return [(k,v) for k,v in candidates.items() if k not in conflicts and k not in self.sent]
    def sync(self,data,token):
        pending=self.candidates(data)
        for i in range(0,len(pending),50):
            batch=pending[i:i+50]; result=request('/rest/v1/rpc/ks_fill_order_items_v1',{'p_rows':[v for k,v in batch]},token)
            ack={(v['channel'],v['order_id'],dt.datetime.fromisoformat(v['ordered_at']).astimezone(KST).isoformat()) for v in (result or [])}
            self.sent.update(ack)
        if pending:print('V1.9 menu candidates:',len(pending),'acknowledged:',len(self.sent),flush=True)


class AckStore:
    # Separate local checkpoint, never modify capture databases.
    def __init__(self,root,owner):
        self.owner=owner
        self.db=sqlite3.connect(root/'db'/'upload_ack_v192.sqlite',timeout=10)
        self.db.execute('CREATE TABLE IF NOT EXISTS ack (owner TEXT, kind TEXT, channel TEXT, oid TEXT, ordered TEXT, PRIMARY KEY(owner,kind,channel,oid,ordered))')
        self.db.commit()
    def load(self,kind):
        return set(self.db.execute('SELECT channel,oid,ordered FROM ack WHERE owner=? AND kind=?',(self.owner,kind)))
    def save(self,kind,keys):
        with self.db:
            self.db.executemany('INSERT OR IGNORE INTO ack VALUES (?,?,?,?,?)',((self.owner,kind,*k) for k in keys))

def main():
    p=argparse.ArgumentParser(); p.add_argument('--root',default=r'C:\KeunsonCapture'); p.add_argument('--preview',action='store_true'); p.add_argument('--once',action='store_true'); a=p.parse_args(); root=pathlib.Path(a.root)
    if a.preview:
        data=list(rows(root))
        for c in ('baemin','coupang','yogiyo','ddangyo','special','naver'):
            rr=[r for r in data if r['channel']==c]; print(c,len(rr),sum(r['gross'] for r in rr),sum(r['discount'] for r in rr),sum(r['paid'] for r in rr))
        print('Validated menu orders:',len(MenuSync(root).candidates(data)))
        return
    email=input('Supabase login email: ').strip(); password=getpass.getpass('Password (hidden): ')
    session=None; owner=None; store=None; sent=set(); menu=MenuSync(root); expiry=0; failures=0; menu_retry={}
    print('V1.12.0 staging uploader + persistent ack + auth recovery; V1.3 must stay running',flush=True)
    def install_session(s):
        nonlocal session,owner,store,sent,expiry
        uid=s['user']['id'] if s.get('user') else owner
        if not uid or (owner and owner!=uid):raise ValueError('Account changed')
        if store is None:
            store=AckStore(root,uid); sent=store.load('order'); menu.sent=store.load('menu'); owner=uid
        session=s; expiry=time.monotonic()+max(10,int(s.get('expires_in',3600))-120)
    def login():
        install_session(request('/auth/v1/token?grant_type=password',{'email':email,'password':password}))
        print('Supabase login verified.',flush=True)
    while True:
        delay=300
        try:
            if session is None:login()
            elif time.monotonic()>=expiry:
                try:install_session(request('/auth/v1/token?grant_type=refresh_token',{'refresh_token':session['refresh_token']}))
                except urllib.error.HTTPError as e:
                    if e.code not in (400,401,403):raise
                    session=None
                    print('Refresh rejected; attempting fresh login once',flush=True)
                    login()
            token=session['access_token']
            data=list(rows(root)); pending=[r for r in data if (r['channel'],r['order_id'],r['ordered_at']) not in sent]
            for i in range(0,len(pending),100):
                batch=pending[i:i+100]
                request('/rest/v1/'+TABLE+'?on_conflict=owner_id,channel,order_id,ordered_at',[dict(r,owner_id=owner) for r in batch],token,'resolution=ignore-duplicates,return=minimal')
                keys={(r['channel'],r['order_id'],r['ordered_at']) for r in batch}; store.save('order',keys); sent.update(keys)
            candidates=[]
            try:
                candidates=[(k,v) for k,v in menu.candidates(data) if time.monotonic()>=menu_retry.get(k,0)]
                for i in range(0,len(candidates),50):
                    batch=candidates[i:i+50]
                    result=request('/rest/v1/rpc/ks_fill_order_items_v1',{'p_rows':[v for k,v in batch]},token)
                    requested={k for k,v in batch}
                    ack={(v['channel'],v['order_id'],dt.datetime.fromisoformat(v['ordered_at']).astimezone(KST).isoformat()) for v in (result or [])}&requested
                    store.save('menu',ack); menu.sent.update(ack)
                    for k in requested-ack:menu_retry[k]=time.monotonic()+3600
                    if batch:print('Menu acknowledged:',len(ack),'of',len(batch),flush=True)
            except urllib.error.HTTPError as e:
                print('Menu sync failed: HTTP',e.code,'; sales upload unaffected',flush=True)
                if e.code==401:session=None
                for k,v in candidates:menu_retry[k]=time.monotonic()+3600
            except Exception as e:
                print('Menu sync failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            try:
                walkin_status=walkin_stage_tick(root,owner,token)
                if walkin_status.get('sent') or walkin_status.get('blocked') or walkin_status.get('review') or walkin_status.get('menu_pending'):
                    print('V1.12.0 walkin stage:',walkin_status,flush=True)
            except Exception as e:
                print('Walkin stage failed:',type(e).__name__,'; delivery upload unaffected',flush=True)
            print(dt.datetime.now().strftime('%H:%M:%S'),'acknowledged:',len(pending),'local:',len(data),flush=True)
            failures=0
        except (urllib.error.HTTPError,OSError,sqlite3.Error,ValueError,KeyError,TypeError) as e:
            failures+=1; delay=min(1800,300*2**min(failures-1,3))
            if isinstance(e,urllib.error.HTTPError):
                if e.code==401:session=None
                print('HTTP',e.code,'; local orders retained; retry in',delay//60,'min',flush=True)
            else:print(type(e).__name__,'; local orders retained; retry in',delay//60,'min',flush=True)
        if a.once:break
        time.sleep(delay)
import argparse, datetime as dt, json, os, pathlib, sqlite3, subprocess
from decimal import Decimal
CUTOFF = '20261201'
PSQL = 'C:\\PGSQL10\\bin\\psql.exe'
POS_SQL = "SELECT COALESCE(json_agg(q),'[]'::json) FROM (\n SELECT sale_date,pos_no,bill_no,system_datetime,log_datetime,total_amt,sale_amt,\n net_amt,total_dc_amt,card_amt,cash_amt,slip_cnt,sale_flag,cancel_flag,org_sale_no\n FROM public.sle_sale_header WHERE pos_no='01' AND sale_date >= '20261130'\n ORDER BY sale_date,bill_no LIMIT 20001) q"

def read_pos(psql=PSQL):
    env = dict(os.environ, PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000', PGCLIENTENCODING='UTF8')
    p = subprocess.run([psql, '-X', '-w', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', '5432', '-U', 'postgres', '-d', 'easypos', '-c', POS_SQL], env=env, capture_output=True, timeout=12, check=True)
    data = json.loads(p.stdout.decode('utf-8'), parse_float=Decimal)
    if len(data) > 20000:
        raise ValueError('snapshot limit reached')
    return data

def money(v):
    n = Decimal(str(v))
    if not n.is_finite() or n != n.to_integral_value() or n < 0:
        raise ValueError('invalid money')
    return int(n)

def normalize(r):
    day = str(r['sale_date'])
    pos = str(r['pos_no'])
    bill = str(r['bill_no'])
    dt.datetime.strptime(day, '%Y%m%d')
    if pos != '01' or not bill.isdigit():
        raise ValueError('invalid identifier')
    t = dt.datetime.strptime(str(r['system_datetime']), '%Y%m%d%H%M%S')
    if t.strftime('%Y%m%d') < CUTOFF:
        return None
    flags = (r['sale_flag'], r['cancel_flag'])
    state = {('Y', 'N'): 'active', ('Y', 'Y'): 'cancelled', ('N', 'N'): 'return_review'}.get(flags, 'review')
    sale = money(r['sale_amt'])
    card = money(r['card_amt'])
    cash = money(r['cash_amt'])
    discount = money(r['total_dc_amt'])
    total = money(r['total_amt'])
    if state == 'active' and (card + cash != sale or sale <= 0):
        state = 'review'
    return dict(oid=f'POS:{day}:{pos}:{bill}', source='pos', business_date=day, ordered_at=t.isoformat() + '+09:00', state=state, sale=sale, card=card, cash=cash, discount=discount, total=total, slips=int(r['slip_cnt']), original=r.get('org_sale_no'))

def stage_pos(db, records):
    normalized = {}
    for raw in records:
        row = normalize(raw)
        if row is None:
            continue
        key = row['oid']
        if key in normalized and normalized[key] != row:
            raise ValueError('conflicting sale key')
        normalized[key] = row
    db.execute('CREATE TABLE IF NOT EXISTS pos_stage (oid TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1)')
    changes = 0
    with db:
        for key, row in normalized.items():
            payload = json.dumps(row, sort_keys=True, ensure_ascii=False)
            cur = db.execute('INSERT INTO pos_stage(oid,payload) VALUES(?,?) ON CONFLICT(oid) DO UPDATE SET payload=excluded.payload,revision=pos_stage.revision+1 WHERE pos_stage.payload<>excluded.payload', (key, payload))
            changes += cur.rowcount
    return (changes, list(normalized.values()))

import argparse, datetime as dt, json, os, pathlib, re, sqlite3, subprocess
KIOSK_SQL = "SELECT COALESCE(json_agg(q),'[]'::json) FROM (SELECT sale_date,pos_no,create_datetime,order_no,encode(convert_to(order_print,'UTF8'),'hex') AS print_hex,print_flag FROM public.ord_order_print WHERE pos_no='02' AND sale_date >= '20261130' ORDER BY create_datetime LIMIT 20001) q"

def read_kiosk(psql=PSQL):
    env = dict(os.environ, PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000', PGCLIENTENCODING='UTF8')
    p = subprocess.run([psql, '-X', '-w', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', '127.0.0.1', '-p', '5432', '-U', 'postgres', '-d', 'easypos', '-c', KIOSK_SQL], env=env, capture_output=True, timeout=12, check=True)
    rows = json.loads(p.stdout.decode('utf-8'))
    if len(rows) > 20000:
        raise ValueError('snapshot limit reached')
    return rows

import re
def parse_kiosk_menu112(s, total):
    header = re.search(r'(?m)^ *상품명 +수량 *$', s)
    if not header:
        return [], 'menu_header'
    items, labels = [], []
    ended = False
    for line in s[header.end():].splitlines():
        line = line.strip()
        if not line:
            continue
        if re.fullmatch(r'-{5,}', line):
            ended = True
            break
        if not re.fullmatch(r'-?\d[\d,]*', line):
            labels.append(line)
            continue
        # A numeric-only line is a price only after a label with quantity.
        matches = [(i, re.fullmatch(r'(.+?)\s+(-?\d+)\s*(취소)?', x)) for i,x in enumerate(labels)]
        matches = [(i,m) for i,m in matches if m]
        if len(matches) != 1:
            return [], 'menu_quantity'
        i,m = matches[0]
        name = ''.join(labels[:i]+[m.group(1)]+labels[i+1:])
        qty, cost = int(m.group(2)), int(line.replace(',', ''))
        if qty == 0 or bool(m.group(3)) != (qty < 0) or (qty > 0 and cost < 0) or (qty < 0 and cost > 0):
            return [], 'menu_sign'
        option = name.startswith(('┗','▶'))
        name = name.lstrip('┗▶ ').strip()
        if not name or len(name)>300:
            return [], 'menu_name'
        item = dict(name=name,quantity=qty,amount=cost)
        if option:
            if not items:
                return [], 'menu_orphan_option'
            items[-1]['options'].append(item)
        else:
            items.append(dict(item,options=[]))
        labels = []
    if not ended or labels or not items:
        return [], 'menu_incomplete'
    if sum(i['amount']+sum(o['amount'] for o in i['options']) for i in items)!=total:
        return [], 'menu_total_mismatch'
    return items, None

import datetime as dt

def clean(s):
    s = re.sub(r'\x1b[!aEM-][\s\S]|\x1d[!B][\s\S]|\x1b[@2i]|\x1dV.', '', s)
    return s.replace('\r', '').replace('\x00', '')

def parse(r):
    day = str(r['sale_date'])
    pos = str(r['pos_no'])
    stamp = str(r['create_datetime'])
    dt.datetime.strptime(day, '%Y%m%d')
    t = dt.datetime.strptime(stamp[:14], '%Y%m%d%H%M%S')
    if pos != '02' or not stamp.isdigit():
        raise ValueError('invalid source')
    event = f"KIOSK:{day}:{pos}:{stamp}:{r['order_no']}"
    out = dict(event=event, day=day, source='kiosk', ordered_at=t.isoformat() + '+09:00', state='review')
    if t.strftime('%Y%m%d') < '20261201':
        return dict(out, state='test_excluded', reason='before_cutoff')
    if r['print_flag'] != 'Y':
        return dict(out, reason='not_printed')
    try:
        raw = bytes.fromhex(r['print_hex']).decode('utf-8', errors='strict') if 'print_hex' in r else r['order_print']
        s = clean(raw)
    except (ValueError, TypeError, KeyError, AttributeError):
        return dict(out, reason='receipt_decode')

    def one(pattern):
        m = re.findall(pattern, s, re.M)
        return m[0] if len(m) == 1 else None
    bill = one(r'^\s*영수증번호\s*[:：]?\s*(\d{6})\s*$')
    original = one(r'^\s*원거래번호\s*[:：]?\s*(\d{6})\s*$')
    amount = one(r'^\s*(?:상품\s*총합계액|총금액|총합계)\s*[:：]?\s*(-?(?:\d{1,3}(?:,\d{3})+|\d+))\s*원?\s*$')
    if bill and original:
        return dict(out, reason='ambiguous_receipt')
    if amount is None or (bill is None and original is None):
        return dict(out, reason='missing_receipt_or_amount', receipt_present=bool(bill or original), amount_present=amount is not None)
    n = int(amount.replace(',', ''))
    target = original or bill
    out.update(oid=f'KIOSK:{day}:{pos}:{target}', amount=n)
    if day == '20261202' and pos == '02' and bill == '000005' and not original and str(r['order_no']) == '006' and stamp.startswith('202612022151') and n == 500:
        return dict(out, state='test_excluded')
    # Keep financial identity and time validation independent of menu layout.
    times = re.findall(r'\b(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\b', s)
    if len(times) != 1:
        return dict(out, reason='receipt_time_missing_or_ambiguous')
    try:
        receipt_time = dt.datetime.fromisoformat(times[0])
    except ValueError:
        return dict(out, reason='receipt_time_invalid')
    if receipt_time.date() != t.date() or abs((receipt_time-t).total_seconds()) > 120:
        return dict(out, reason='receipt_time_mismatch')
    if n > 0 and bill and not original and '취소' not in s:
        out['state'] = 'sale'
    elif n < 0 and original and '취소' in s:
        out['state'] = 'return'
    else:
        return dict(out, reason='transaction_type_unverified')
    # Menu parsing cannot invalidate a financially verified receipt.
    try:
        items, error = parse_kiosk_menu112(s, n)
    except (ValueError, TypeError, OverflowError):
        items, error = [], 'menu_parse_error'
    if items:
        out['items'] = items
    if error:
        out['menu_reason'] = error
    wait = re.search(r'\[주문\(대기\)번호\]\s*(\d+)', s)
    if wait:
        out['waiting_no'] = wait.group(1)
    return out


def matching_items(sale, refund):
    def signature(event, sign):
        return sorted(((i['name'], sign*i['quantity'], sign*i['amount'], tuple(sorted((o['name'], sign*o['quantity'], sign*o['amount']) for o in i['options']))) for i in event.get('items', [])))
    return signature(sale, 1) == signature(refund, -1)


def reconcile(events):
    groups = {}
    review = []
    for e in events:
        if e['state'] == 'review':
            review.append(e)
            continue
        if e['state'] == 'test_excluded':
            continue
        groups.setdefault(e['oid'], []).append(e)
    results = []
    for oid, rows in groups.items():
        sales = [r for r in rows if r['state'] == 'sale']
        refunds = [r for r in rows if r['state'] == 'return']
        if len(sales) != 1:
            review.extend(dict(r, reason='duplicate_or_missing_sale') for r in rows)
            continue
        s = sales[0]
        n = s['amount']
        if not refunds:
            state = 'active'
        elif len(refunds) == 1 and refunds[0]['amount'] == -n and refunds[0]['ordered_at'] >= s['ordered_at']:
            # A unique exact full reversal is supported by the original receipt ID,
            # amount and ordering. Conflicting available item details still block it.
            if s.get('items') and refunds[0].get('items') and not matching_items(s, refunds[0]):
                state = 'review'
            else:
                state = 'cancelled'
        else:
            state = 'review'
        if state == 'review':
            review.extend(dict(r, reason='unresolved_refund') for r in rows)
        results.append(dict(oid=oid, source='kiosk', ordered_at=s['ordered_at'], state=state, sale=n, items=s.get('items', [])))
    return results, review

def stage_kiosk(db, rows):
    events = {}
    for raw in rows:
        e = parse(raw)
        if e['event'] in events and events[e['event']] != e:
            raise ValueError('conflicting event')
        events[e['event']] = e
    db.execute('CREATE TABLE IF NOT EXISTS kiosk_events(event TEXT PRIMARY KEY,payload TEXT NOT NULL)')
    with db:
        for e in events.values():
            db.execute('INSERT INTO kiosk_events VALUES (?,?) ON CONFLICT(event) DO UPDATE SET payload=excluded.payload WHERE payload<>excluded.payload', (e['event'], json.dumps(e, sort_keys=True, ensure_ascii=False)))
        return reconcile([json.loads(r[0]) for r in db.execute('SELECT payload FROM kiosk_events')])

import hashlib
import json
import sqlite3
from pathlib import Path


def canonical(row):
    return json.dumps(row, sort_keys=True, ensure_ascii=False, separators=(',', ':'))


def candidate(row):
    source = row['source']
    if source not in ('pos', 'kiosk') or not row['oid'].startswith({'pos':'POS:', 'kiosk':'KIOSK:'}[source]):
        raise ValueError('invalid source')
    if row['state'] not in ('active', 'cancelled'):
        return None
    sale = row['sale']
    if type(sale) is not int or sale <= 0:
        raise ValueError('invalid sale amount')
    # Explicit cancelled flag: zero gross alone would still count as one order.
    payload = dict(channel='walkin', order_id=row['oid'], ordered_at=row['ordered_at'],
                   source=source, state=row['state'], sale=sale,
                   card=row.get('card') if source=='pos' else sale,
                   cash=row.get('cash') if source=='pos' else 0)
    if row.get('items'):payload['items']=row['items']
    return payload


class WalkinSync:
    def __init__(self, db, owner):
        if not owner: raise ValueError('owner required')
        self.db, self.owner = db, owner
        db.execute('CREATE TABLE IF NOT EXISTS walkin_ack (owner TEXT NOT NULL, oid TEXT NOT NULL, fingerprint TEXT NOT NULL, ordered_at TEXT NOT NULL, PRIMARY KEY(owner,oid))')
        db.commit()

    def pending(self, rows):
        unique = {}
        for r in rows:
            oid = r['oid']
            if oid in unique and unique[oid] != r:
                raise ValueError('conflicting staged rows')
            unique[oid] = r
        out = []
        for oid,r in unique.items():
            p = candidate(r)
            if p is None: continue
            sig = hashlib.sha256(canonical(p).encode()).hexdigest()
            old = self.db.execute('SELECT fingerprint,ordered_at FROM walkin_ack WHERE owner=? AND oid=?',(self.owner,oid)).fetchone()
            if old and old[1] != p['ordered_at']:
                raise ValueError('order timestamp changed; review required')
            if old and old[0] == sig: continue
            out.append(dict(p, fingerprint=sig))
        return out

    def sync(self, rows, transport):
        """Transport is a mock until atomic server RPC is verified.
        Expected ack: list of {order_id, fingerprint}; only exact acks persisted.
        Server must atomically upsert by stable identity and reflect cancellation
        in all aggregation paths; retry of same payload must be idempotent.
        """
        pending = self.pending(rows)
        count = 0
        for i in range(0,len(pending),50):
            batch = pending[i:i+50]
            ack = transport(batch)
            accepted = {(r['order_id'],r['fingerprint']) for r in ack}
            with self.db:
                for p in batch:
                    if (p['order_id'],p['fingerprint']) not in accepted: continue
                    self.db.execute('INSERT INTO walkin_ack VALUES(?,?,?,?) ON CONFLICT(owner,oid) DO UPDATE SET fingerprint=excluded.fingerprint, ordered_at=excluded.ordered_at',(self.owner,p['order_id'],p['fingerprint'],p['ordered_at']))
                    count += 1
        return count

from contextlib import closing

# Staging table only. Never activate financial totals here.

POS_MENU_SQL = """SELECT COALESCE(json_agg(q),'[]'::json) FROM (
 SELECT d.sale_date,d.pos_no,d.bill_no,d.detail_no,d.parent_detail_no,d.sub_menu_flag,d.item_code,d.qty,d.sale_amt,
 COALESCE(NULLIF(btrim(d.alter_item_name),''),(SELECT CASE WHEN count(DISTINCT m.item_name)=1 THEN min(m.item_name) END FROM public.mst_item m WHERE m.item_code=d.item_code)) AS name
 FROM public.sle_sale_detail d WHERE d.pos_no='01' AND d.sale_date >= '20261130'
 ORDER BY d.sale_date,d.bill_no,d.detail_no LIMIT 50001) q"""

def read_pos_menus(psql=PSQL):
    env=dict(os.environ,PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=5000',PGCLIENTENCODING='UTF8')
    p=subprocess.run([psql,'-X','-w','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U','postgres','-d','easypos','-c',POS_MENU_SQL],env=env,capture_output=True,timeout=12,check=True)
    rows=json.loads(p.stdout.decode('utf-8'),parse_float=Decimal)
    if len(rows)>50000:raise ValueError('menu snapshot limit')
    return rows

def pos_menu_groups(rows):
    groups={}
    for r in rows:
        oid='POS:'+':'.join(str(r[k]) for k in ('sale_date','pos_no','bill_no'))
        name=str(r.get('name') or '').strip()
        if not name or len(name)>300:continue
        try:
            qty=Decimal(str(r['qty'])); amount=Decimal(str(r['sale_amt']))
            if not qty.is_finite() or qty<=0 or not amount.is_finite() or amount!=amount.to_integral_value() or amount<0:continue
            q=int(qty) if qty==qty.to_integral_value() else float(qty)
        except (ValueError,ArithmeticError,KeyError):continue
        groups.setdefault(oid,[]).append(dict(name=name,quantity=q,amount=int(amount),detail_no=str(r['detail_no']),parent_detail_no=str(r.get('parent_detail_no') or ''),options=[]))
    result={}
    for oid,lines in groups.items():
        by={r['detail_no']:r for r in lines}
        if len(by)!=len(lines):continue
        roots=[]
        for r in lines:
            parent=r['parent_detail_no']
            item={k:r[k] for k in ('name','quantity','amount','options')}
            if parent and parent!=r['detail_no'] and parent in by and not by[parent]['parent_detail_no'] in by:
                by[parent]['options'].append(item)
            else:roots.append(item)
        result[oid]=roots
    return result

def confirmed_pos_return(row, originals):
    # Only the observed full-return format; verify unique original, full amount and later time.
    org=str(row.get('original') or '')
    matches=[r for r in originals if r['state']=='cancelled' and org.startswith(r['business_date']) and org.endswith('01'+r['oid'].split(':')[-1]) and row['sale']==r['sale'] and row['ordered_at']>=r['ordered_at']]
    return len(matches)==1

def walkin_health(rows, reviews, today):
    days={}
    def group(day):
        return days.setdefault(day,dict(sale_date=day,review_count=0,collected_count=0,active_count=0,active_sales=0))
    group(today)
    # Known historical missing-price days remain explicitly incomplete.
    group('2026-12-01')['review_count']+=3
    group('2026-12-02')['review_count']+=4
    for r in rows:
        g=group(r['ordered_at'][:10]);g['collected_count']+=1
        if r['state']=='active':g['active_count']+=1;g['active_sales']+=r['sale']
    for r in reviews:
        if r.get('ordered_at'):group(r['ordered_at'][:10])['review_count']+=1
    return list(days.values())

def walkin_stage_tick(root, owner, token, transport=None, health_transport=None):
    folder=root/'db'
    with closing(sqlite3.connect(folder/'easypos_stage_v110.sqlite',timeout=5)) as local:
        _,pos=stage_pos(local,read_pos())
        kiosk,reviews=stage_kiosk(local,read_kiosk())
        pos=[json.loads(r[0]) for r in local.execute('SELECT payload FROM pos_stage')]
    legacy={'KIOSK:20261201:02:20261201121512020001:001','KIOSK:20261201:02:20261201133357020001:002','KIOSK:20261201:02:20261201183955020001:003','KIOSK:20261202:02:20261202141819020001:000','KIOSK:20261202:02:20261202155928020001:001','KIOSK:20261202:02:20261202204454020001:002','KIOSK:20261202:02:20261202204732020001:003'}
    unexpected=[e for e in reviews if e.get('event') not in legacy or e.get('reason')!='missing_receipt_or_amount']
    for r in pos:
        if r['state']=='return_review' and confirmed_pos_return(r,pos):continue
        if r['state'] not in ('active','cancelled'):unexpected.append(r)
    candidates=[r for r in pos+kiosk if r['state'] in ('active','cancelled') and r['sale']>0 and (r['source']=='kiosk' or r['card']+r['cash']==r['sale'])]
    bad=[r for r in pos+kiosk if r['state'] in ('active','cancelled') and r not in candidates]
    unexpected.extend(bad)
    try:
        menus=pos_menu_groups(read_pos_menus())
        for r in candidates:
            if r['source']=='pos' and r['oid'] in menus:r['items']=menus[r['oid']]
    except Exception as e:
        print('Walkin menu read failed:',type(e).__name__,'; financial sync unaffected',flush=True)
    if transport is None:
        transport=lambda batch:request('/rest/v1/rpc/ks_sync_walkin_v111',{'batch':batch},token)
        health_transport=lambda batch:request('/rest/v1/rpc/ks_report_walkin_v111',{'batch':batch},token)
    with closing(sqlite3.connect(folder/'walkin_ack_v110.sqlite',timeout=5)) as ack:
        sent=WalkinSync(ack,owner).sync(candidates,transport)
    if health_transport:
        health=walkin_health(candidates,unexpected,dt.datetime.now(KST).date().isoformat())
        for i in range(0,len(health),62):health_transport(health[i:i+62])
    from collections import Counter
    review_reasons=Counter(str(r.get('reason') or r.get('state') or 'unknown') for r in unexpected)
    menu_pending=sum(1 for r in candidates if not r.get('items'))
    return {'blocked':False,'review':len(unexpected),'sent':sent,'legacy_review':len(reviews),'candidates':len(candidates),'menu_pending':menu_pending,'review_reasons':dict(review_reasons)}

if __name__=='__main__':
    try:main()
    except KeyboardInterrupt:pass
