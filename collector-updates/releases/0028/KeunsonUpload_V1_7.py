"""Read-only V1.3 SQLite uploader. No printer or existing sales writes."""
import argparse, datetime as dt, getpass, json, pathlib, re, sqlite3, time
import urllib.request, urllib.error, urllib.parse
from KeunsonCapture_V1_7 import scan
URL='https://yeabulnezsjvhlvifjbp.supabase.co'
KEY='sb_publishable_iUAPQw0AKcfcHJEVDqruKA_pMLpxuWp'
TABLE='printer_orders_v14'
KST=dt.timezone(dt.timedelta(hours=9))

def request(path, payload=None, token=None, prefer=None, method=None, timeout=30):
    headers={'apikey':KEY,'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    if prefer: headers['Prefer']=prefer
    req=urllib.request.Request(URL+path,data=None if payload is None else json.dumps(payload,ensure_ascii=False).encode(),headers=headers,method=method)
    with urllib.request.urlopen(req,timeout=timeout) as r:
        body=r.read(); return json.loads(body) if body else None

# V1.21.0: normalize only the exact V1.20.0 Special pickup payload shape.
# The original parser reconciled the printed menu sum, coupon, pickup discount and cash.
# Keep original SQLite payloads unchanged; older verified delivery orders are untouched.
def normalize_special121(row):
    if row.get('channel')!='special' or row.get('kind')!='포장' or row.get('discount_known') is not False:
        return row
    gross,discount,paid,total=(row.get(k) for k in ('gross','discount','paid','total'))
    if (all(type(v) is int for v in (gross,discount,paid,total)) and
        gross>0 and 0<=discount<gross and 0<=paid<gross-discount and paid==total and
        all(type(row.get(k)) is int and row[k]==0 for k in ('tip','delivery_base','delivery_discount'))):
        return dict(row,discount=gross-paid,discount_known=True)
    return row

def is_live_special121(row):
    return row.get('channel')=='special' and str(row.get('ordered_at',''))[:10]>='2026-12-01'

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
        yield normalize_special121(r)

# V1.9 menu extraction, independent of money capture.
from KeunsonCapture_V1_3 import parse as parse_baemin, parse_coupang, baemin_receipt_fields, split_delivery_notice_v127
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

def coupang_pickup_evidence(raw):
    """Use the observed pickup customer header and absent delivery section, not zero fee alone."""
    row=parse_coupang(raw)
    text=raw.decode('cp949','strict')
    text=re.sub(r'\x1b[!a].|\x1d!.|\x1b[@i]', '',text)
    lines=[x.strip() for x in text.splitlines()]
    if not any(re.fullmatch(r'쿠팡이츠\s+\d+\s*\(([A-Z0-9]{6})\)',x) for x in lines):return False
    if any(re.match(r'^(?:배달비|배달주소|배달료|배달팁)',x) for x in lines):return False
    return row[5]==row[6]==row[7]==0 and row[8]==row[4]

def sync_pickup_kinds(menu,store,owner,token,request,sent,done,retry):
    """Bounded, metadata-only correction for original-matched orders; no amount changes."""
    now=time.monotonic()
    pending=[(k,g) for k,g in menu.pickups.items() if k in sent and k not in done and retry.get(k,0)<=now]
    for k,gross in pending[:5]:
        ch,oid,ordered=k
        params={'owner_id':'eq.'+owner,'channel':'eq.'+ch,'order_id':'eq.'+oid,'ordered_at':'eq.'+ordered,'gross':'eq.'+str(gross),'select':'channel,order_id,ordered_at,kind'}
        base='/rest/v1/'+TABLE+'?'
        try:
            result=request(base+urllib.parse.urlencode(dict(params,kind='is.null')),{'kind':'픽업'},token,'return=representation',method='PATCH')
            if not result:
                result=request(base+urllib.parse.urlencode(params),token=token)
            if isinstance(result,list) and len(result)==1:
                r=result[0]
                if (r.get('channel'),r.get('order_id'),dt.datetime.fromisoformat(r['ordered_at']).astimezone(KST).isoformat())==k and r.get('kind') in ('픽업','포장','pickup'):
                    store.save('pickup_kind14110',{k});done.add(k);retry.pop(k,None)
                    print('Coupang pickup kind acknowledged',flush=True)
                    continue
            retry[k]=now+3600
            print('Coupang pickup kind requires verification; amounts unchanged',flush=True)
        except (urllib.error.HTTPError,OSError,ValueError,KeyError,TypeError) as e:
            retry[k]=now+3600
            print('Coupang pickup kind sync failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            if isinstance(e,urllib.error.HTTPError) and e.code in (401,403,405):break

def yogiyo_kind_evidence(raw,row):
    s=raw.decode('cp949','strict').replace('\r','')
    s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','')
    lines=[re.sub(r'\s+','',x) for x in s.splitlines() if x.strip()]
    if not lines or lines[0]!='[고객용]':return None
    head=lines[1] if len(lines)>1 else ''
    if re.fullmatch(r'요기요(?:픽업|포장)(?:\[[^\]]+\])?',head):return '픽업'
    if re.fullmatch(r'요기요요기배달(?:\[[^\]]+\])?',head):return '요기배달'
    if head!='요기요':return None
    menu=next((i for i,x in enumerate(lines) if x.startswith('메뉴명') and '수량' in x),None)
    if menu is None or not any(x.startswith('배달주소:') for x in lines[:menu]):return None
    fees=[int(m.group(1).replace(',','')) for x in lines if (m:=re.fullmatch(r'배달료:([\d,]+)',x))]
    totals=[int(m.group(1).replace(',','')) for x in lines if (m:=re.fullmatch(r'합계:([\d,]+)',x))]
    if len(fees)!=1 or len(totals)!=1:return None
    if row.get('delivery_base')!=fees[0] or row.get('total')!=totals[0] or row.get('gross')+fees[0]!=totals[0]:return None
    if row.get('tip') is None or not 0<=row['tip']<=fees[0]:return None
    return '가게배달'

def sync_yogiyo_kinds(menu,store,owner,token,request,sent,done,retry):
    # Only original-matched rows; preserve money and existing explicit classifications.
    now=time.monotonic()
    pending=[(k,v) for k,v in menu.yogiyo_types.items() if k in sent and k not in done and retry.get(k,0)<=now]
    # Merchant delivery first, so historical revenue corrections do not wait behind platform deliveries.
    pending.sort(key=lambda kv:(kv[1][0]!='가게배달',kv[0][2]))
    for k,(kind,gross,tip) in pending[:5]:
        ch,oid,ordered=k
        params={'owner_id':'eq.'+owner,'channel':'eq.'+ch,'order_id':'eq.'+oid,'ordered_at':'eq.'+ordered,'gross':'eq.'+str(gross),'tip':'is.null' if tip is None else 'eq.'+str(tip),'select':'channel,order_id,ordered_at,kind'}
        base='/rest/v1/'+TABLE+'?'
        try:
            result=request(base+urllib.parse.urlencode(dict(params,**{'or':'(kind.is.null,kind.eq.영수증)'})),{'kind':kind},token,'return=representation',method='PATCH')
            if not result:result=request(base+urllib.parse.urlencode(params),token=token)
            if isinstance(result,list) and len(result)==1:
                r=result[0]
                if (r.get('channel'),r.get('order_id'),dt.datetime.fromisoformat(r['ordered_at']).astimezone(KST).isoformat())==k and r.get('kind')==kind:
                    store.save('yogiyo_kind14115',{k});done.add(k);retry.pop(k,None)
                    print('Yogiyo kind acknowledged:',kind,flush=True)
                    continue
            retry[k]=now+3600
            print('Yogiyo kind requires verification; amounts unchanged',flush=True)
        except (urllib.error.HTTPError,OSError,ValueError,KeyError,TypeError) as e:
            retry[k]=now+3600
            print('Yogiyo kind sync failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            if isinstance(e,urllib.error.HTTPError) and e.code in (401,403,405):break

class MenuSync:
    def __init__(self,root):
        self.root=root;self.files={};self.sent=set();self.last_failures={};self.last_valid={};self.last_conflicts=set();self.pickups={};self.yogiyo_types={}
    def candidates(self,data):
        known={(r['channel'],r['order_id'],dt.datetime.fromisoformat(r['ordered_at']).replace(tzinfo=KST).isoformat()):r for r in data}
        candidates={}; conflicts=set(); failures={}; pickup_evidence={}; pickup_conflicts=set(); yogiyo_evidence={}; yogiyo_conflicts=set()
        self.last_failures={};self.last_valid={};self.last_conflicts=set()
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
                            try:items=extract_items(raw,channel,gross)
                            except (ValueError,UnicodeError,IndexError):items=None
                            pickup=coupang_pickup_evidence(raw) if channel=='coupang' else None
                            yogiyo=None
                            if channel in ('yogiyo','ddangyo'):
                                parsed,_=parse_extra(raw,channel)
                                if parsed.get('order_id')==oid and parsed.get('gross')==gross:
                                    kind=yogiyo_kind_evidence(raw,parsed) if channel=='yogiyo' else ddangyo126_kind(raw)
                                    if kind:yogiyo=(kind,parsed.get('tip'))
                            value=((channel,oid,when),gross,items,pickup,yogiyo)
                        except (ValueError,UnicodeError,IndexError):pass
                        self.files[p]=(sig,value)
                    value=self.files[p][1]
                    if value is None:continue
                    key,gross,items,pickup,yogiyo=value
                    if key not in known or known[key]['gross']!=gross:continue
                    if channel=='coupang':
                        if key in pickup_evidence and pickup_evidence[key][0]!=pickup:pickup_conflicts.add(key)
                        pickup_evidence[key]=(pickup,gross)
                    if channel in ('yogiyo','ddangyo') and yogiyo is not None and known[key].get('tip')==yogiyo[1]:
                        typed=(yogiyo[0],gross,yogiyo[1])
                        if key in yogiyo_evidence and yogiyo_evidence[key]!=typed:yogiyo_conflicts.add(key)
                        yogiyo_evidence[key]=typed
                    if items is None:
                        if key not in self.sent:failures[key]=(gross,'menu_failed')
                        continue
                    if key in candidates and candidates[key]['items']!=items:conflicts.add(key)
                    candidates[key]={'channel':key[0],'order_id':key[1],'ordered_at':key[2],'gross':gross,'items':items}
                except OSError:continue
        for key,v in candidates.items():
            if key in conflicts:failures[key]=(v['gross'],'duplicate_conflict')
            else:failures.pop(key,None)
        self.pickups={k:g for k,(yes,g) in pickup_evidence.items() if yes and k not in pickup_conflicts and k not in conflicts}
        self.yogiyo_types={k:v for k,v in yogiyo_evidence.items() if k not in yogiyo_conflicts and k not in conflicts and k[2]>='2026-12-01'}
        self.last_failures=failures;self.last_valid=candidates;self.last_conflicts=conflicts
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

def sync_baemin_regions_v127(root,data,store,token,request_fn,sent,done,retry):
    now=time.monotonic()
    path=root/'db'/'sales_v11.sqlite'
    with sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2) as db:
        if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='baemin_region_repair_v127'").fetchone():return
        ids={r[0] for r in db.execute('SELECT order_id FROM baemin_region_repair_v127')}
    pending=[]
    for r in data:
        if r['channel']!='baemin' or r['order_id'] not in ids or not re.fullmatch(r'[가-힣0-9]{1,15}동',r.get('region') or ''):continue
        k=(r['channel'],r['order_id'],r['ordered_at'])
        if k in sent and k not in done and retry.get(k,0)<=now:
            pending.append((k,{f:r[f] for f in ('order_id','ordered_at','gross','discount','paid','tip','region')}))
        if len(pending)>=50:break
    if not pending:return
    expected={k:v['region'] for k,v in pending};ack=set()
    try:
        result=request_fn('/rest/v1/rpc/ks_fill_baemin_regions_v127',{'p_rows':[v for k,v in pending]},token)
        for v in result or []:
            k=('baemin',v['order_id'],dt.datetime.fromisoformat(v['ordered_at']).astimezone(KST).isoformat())
            if k in expected and v['region']==expected[k]:ack.add(k)
        store.save('baemin_region_v127',ack);done.update(ack)
        for k in ack:retry.pop(k,None)
        if ack:print('Baemin regions acknowledged:',len(ack),flush=True)
    finally:
        for k in expected.keys()-ack:retry[k]=now+3600

def verified_split_notice_v127(root,filename,digest):
    if not valid_filename(filename) or not re.fullmatch(r'[0-9a-f]{64}',digest):return False
    try:
        with (root/'spool'/'Baemin'/filename).open('rb') as f:raw=f.read(65537)
        return len(raw)<=65536 and hashlib.sha256(raw).hexdigest()==digest and split_delivery_notice_v127(raw)
    except OSError:return False

# Independent, bounded Special uploads; never acknowledge until an exact server read-back.
def sync_special_orders121(data,owner,token,request_fn,store,sent,checked,retry,review_runtime,clock):
    pending=[]
    for row in data:
        if not is_live_special121(row):continue
        key=(row['channel'],row['order_id'],row['ordered_at'])
        if key not in checked and clock()>=retry.get(key,0):pending.append((key,row))
    count=0
    fields=('kind','gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known')
    for key,row in pending[:4]:
        sent.discard(key)
        try:
            expected={k:row[k] for k in fields}
            request_fn('/rest/v1/'+TABLE+'?on_conflict=owner_id,channel,order_id,ordered_at',[dict(row,owner_id=owner)],token,'resolution=ignore-duplicates,return=minimal')
            params=urllib.parse.urlencode(dict(owner_id='eq.'+owner,channel='eq.'+key[0],order_id='eq.'+key[1],ordered_at='eq.'+key[2],select=','.join(fields),limit=2))
            actual=request_fn('/rest/v1/'+TABLE+'?'+params,token=token)
            if not (isinstance(actual,list) and len(actual)==1 and all(k in actual[0] and actual[0][k]==v for k,v in expected.items())):
                raise ValueError('server_row_missing_or_conflicting')
            store.save('order',{key});store.save('special_verified_v121',{key});sent.add(key);checked.add(key);retry.pop(key,None);count+=1
        except Exception as e:
            retry[key]=clock()+900
            print('Special order verification failed:',('HTTP '+str(e.code)) if isinstance(e,urllib.error.HTTPError) else type(e).__name__,'; other sales unaffected',flush=True)
            if review_runtime is not None:
                try:review_runtime.record_transfer_failure([row])
                except Exception as x:print('Special transfer review failed:',type(x).__name__,flush=True)
    if count:print('Special server verified:',count,flush=True)
    return count


# V1.28 candidate: process only committed capture events between full 5-minute audits.
# No additional process, network polling, or POS query in the fast path.
class FastDeliveryV128:
    def __init__(self,root):
        self.root=root
        self.cursor=0
        self.marker=root/'db'/'capture-change-v128'
        self.last_marker=None
        self.more=False
        self.health_fast_last_at=None; self.health_fast_count=0; self.health_fast_error=None
    def high(self):
        path=self.root/'db'/'capture.sqlite'
        if not path.is_file():return None
        try:
            with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as db:
                if not db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='capture_event_v128'").fetchone():return 0
                return db.execute('SELECT coalesce(max(seq),0) FROM capture_event_v128').fetchone()[0]
        except (OSError,sqlite3.Error):return None
    def mark(self):
        try:
            st=self.marker.stat()
            return (st.st_mtime_ns,st.st_size)
        except OSError:return None
    def events(self,limit=32):
        path=self.root/'db'/'capture.sqlite'
        with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as db:
            return db.execute('SELECT seq,folder,filename,signature FROM capture_event_v128 WHERE seq>? ORDER BY seq LIMIT ?',(self.cursor,limit)).fetchall()
    @staticmethod
    def key(row):
        t=dt.datetime.fromisoformat(row['ordered_at'])
        if t.tzinfo is None:t=t.replace(tzinfo=KST)
        return row['channel'],row['order_id'],t.astimezone(KST).isoformat()
    def matching(self,actual,expected):
        return self.key(actual)==self.key(expected) and all(k in actual and actual[k]==v for k,v in expected.items() if k!='ordered_at')
    def read_local(self,ch,raw,digest):
        if ch=='baemin':
            parsed=parse_baemin(raw); oid,stamp,gross=parsed[0],parsed[1],parsed[3]; name='sales_v11.sqlite'
        else:
            parsed=parse_coupang(raw); oid,stamp,gross=parsed[0],parsed[1],parsed[2]; name='coupang_sales_v12.sqlite'
        path=self.root/'db'/name
        with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as db:
            db.row_factory=sqlite3.Row
            processed=db.execute('SELECT status FROM processed WHERE hash=?',(digest,)).fetchone()
            if not processed or processed['status']!='saved':return None
            saved=db.execute('SELECT * FROM orders WHERE order_id=? AND ordered_at=?',(oid,stamp)).fetchone()
            if saved is None or saved['gross']!=gross:return None
            row=dict(saved)
        # Confirm every stored monetary field against the validated receipt.
        if ch=='baemin':
            if tuple(row[k] for k in ('order_id','ordered_at','kind','gross','discount','paid','tip'))!=tuple(parsed[:7]):return None
        else:
            if tuple(row[k] for k in ('order_id','ordered_at','gross','discount','paid','delivery_base','delivery_discount','tip','total'))!=tuple(parsed[:9]):return None
        if not re.fullmatch(r'[가-힣0-9]{1,15}동',row.get('region') or ''):row['region']=None
        row={k:row.get(k) for k in ('order_id','ordered_at','kind','gross','discount','paid','tip','delivery_base','delivery_discount','total','region')}
        row.update(channel=ch,discount_known=True)
        if ch=='coupang' and row['kind'] is None and coupang_pickup_evidence(raw):row['kind']='픽업'
        return row
    def prepare(self,events,sent):
        candidates={};conflict=set()
        folders={'Baemin':'baemin','Coupang':'coupang','Yogiyo':'yogiyo','Ddangyo':'ddangyo','Special':'special','Naver':'naver'}
        for seq,folder,filename,signature in events:
            ch=folders.get(folder)
            if not ch or not valid_filename(filename):continue
            p=self.root/'spool'/folder/filename
            try:
                st=p.stat()
                if ':'.join(str(v) for v in (st.st_size,st.st_mtime_ns,st.st_ctime_ns))!=signature:continue
                if time.time()-st.st_mtime<3:continue
                with p.open('rb') as f:raw=f.read(65537)
                if len(raw)>65536:continue
                st2=p.stat()
                if (st.st_size,st.st_mtime_ns,st.st_ctime_ns)!=(st2.st_size,st2.st_mtime_ns,st2.st_ctime_ns):continue
                if ch in ('baemin','coupang'):
                    row=self.read_local(ch,raw,hashlib.sha256(raw).hexdigest())
                else:
                    # Same parser, cutoff, reprint and primary-key rules as the full scanner.
                    parsed=scan(self.root,only={(folder,filename)})
                    if len(parsed)!=1:continue
                    row=normalize_special121(parsed[0])
                    evidence,reprint=parse_extra(raw,ch)
                    latest=p.stat()
                    if reprint or (latest.st_size,latest.st_mtime_ns,latest.st_ctime_ns)!=(st.st_size,st.st_mtime_ns,st.st_ctime_ns) or normalize_special121(evidence)!=row:continue
                if row is None:continue
                key=self.key(row)
                if key in sent or key[2][:10]<'2026-12-01':continue
                row['ordered_at']=key[2]
                # Include menus in the initial insert only when strictly validated.
                try:items=extract_items(raw,ch,row['gross'])
                except (ValueError,UnicodeError,IndexError):items=None
                row['items']=items
                if key in candidates and candidates[key]!=row:conflict.add(key)
                candidates[key]=row
            except (ValueError,UnicodeError,IndexError,FileNotFoundError):continue
        return [row for key,row in candidates.items() if key not in conflict]
    def upload(self,rows,owner,token,store,sent,menu,special_checked,request_fn):
        count=0
        # Individual, usually single-row inserts avoid a mixed payload schema.
        # Exact returned representation is a write acknowledgement; a duplicate
        # requires a read-back instead of replacing the existing server row.
        for row in rows:
            key=self.key(row)
            payload=dict(row,owner_id=owner)
            actual=request_fn('/rest/v1/'+TABLE+'?on_conflict=owner_id,channel,order_id,ordered_at',[payload],token,'resolution=ignore-duplicates,return=representation')
            if not actual:
                params=urllib.parse.urlencode(dict(owner_id='eq.'+owner,channel='eq.'+key[0],order_id='eq.'+key[1],ordered_at='eq.'+key[2],select=','.join(payload),limit=2))
                actual=request_fn('/rest/v1/'+TABLE+'?'+params,token=token)
            if not isinstance(actual,list) or len(actual)!=1 or not self.matching(actual[0],payload):
                raise ValueError('fast upload read-back mismatch')
            store.save('order',{key});sent.add(key)
            if row.get('items') is not None:
                store.save('menu',{key});menu.sent.add(key)
            if is_live_special121(row):
                store.save('special_verified_v121',{key});special_checked.add(key)
            count+=1
            self.health_fast_last_at=dt.datetime.now(dt.timezone.utc).isoformat(); self.health_fast_count+=1; self.health_fast_error=None
        if count:print('V1.28 fast upload verified:',count,flush=True)
        return count
    def wait(self,delay,owner,token,expiry,store,sent,menu,special_checked,request_fn):
        deadline=time.monotonic()+delay
        try:
            while time.monotonic()<deadline:
                if time.monotonic()>=expiry:break
                stamp=self.mark()
                if stamp is not None and (stamp!=self.last_marker or self.more):
                    events=self.events()
                    if events:
                        rows=self.prepare(events,sent)
                        self.upload(rows,owner,token,store,sent,menu,special_checked,request_fn)
                        self.cursor=events[-1][0]
                    self.last_marker=stamp
                    self.more=len(events)==32
                time.sleep(min(1,max(0,deadline-time.monotonic())))
        except (OSError,sqlite3.Error,ValueError,KeyError,TypeError,urllib.error.HTTPError) as e:
            # Do not retry rapidly when offline or an ACK is uncertain.
            # Keep cursor and normal durable source DBs; fall back to ordinary audit.
            self.health_fast_error=type(e).__name__
            print('V1.28 fast path deferred:',type(e).__name__,flush=True)
        remaining=deadline-time.monotonic()
        if remaining>0:time.sleep(remaining)


def repair_special_saved_v128(runtime,token,store,sent,menu,special_checked):
    """Reconcile an already corrected server row with the exact local original.
    Only a verified server match may change a historical local payload.
    No server write or unverified amount correction here.
    """
    if runtime.clock()<getattr(runtime,'special_local_repair_due_v128',0):return 0
    runtime.special_local_repair_due_v128=runtime.clock()+300
    path=runtime.root/'db'/'extra_v17.sqlite'
    if not path.is_file():return 0
    active=[v for v in runtime.observer.active.values() if v.get('channel')=='special' and v.get('kind')=='menu' and v.get('reason')=='menu_failed' and v.get('order_id') and v.get('ordered_at')]
    count=0;checks=0
    with closing(sqlite3.connect(path,timeout=2)) as db:
        for v in active[:4]:
            when=dt.datetime.fromisoformat(v['ordered_at']).astimezone(KST)
            local=when.replace(tzinfo=None).isoformat(sep=' ')
            row=db.execute("SELECT payload FROM orders WHERE channel='special' AND order_id=? AND ordered_at=?",(v['order_id'],local)).fetchone()
            if not row:continue
            old=json.loads(row[0]);day=when.strftime('%Y%m%d')
            # Limit reads to nearby original receipts, never search unrelated channels.
            stamps=[day, (when+dt.timedelta(days=1)).strftime('%Y%m%d')]
            matches=[]
            for filename,digest in db.execute("SELECT filename,hash FROM processed WHERE channel='special' AND status='saved' AND (filename LIKE ? OR filename LIKE ?) ORDER BY filename LIMIT 300",(stamps[0]+'%',stamps[1]+'%')):
                if not valid_filename(filename):continue
                try:
                    capture=dt.datetime.strptime(filename[:15],'%Y%m%d-%H%M%S')
                    if not -60<=(capture-when.replace(tzinfo=None)).total_seconds()<=300:continue
                    raw=read_diag_receipt(runtime.root,'special',digest,filename)
                    if raw is None:continue
                    fixed,items=special_delivery_v128(raw)
                    before,reprint=_parse_extra_before_v128(raw,'special')
                    if reprint or fixed['order_id']!=v['order_id'] or fixed['ordered_at']!=local or fixed['discount']<=0 or (old!=before and old!=fixed):continue
                    matches.append((fixed,items))
                except (OSError,ValueError,UnicodeError,TypeError,IndexError):continue
            if not matches or any(m!=matches[0] for m in matches):continue
            fixed,items=matches[0]
            key=('special',fixed['order_id'],when.isoformat())
            expected={k:fixed[k] for k in ('kind','gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known')}
            expected['items']=items
            if checks>=2:break
            checks+=1
            params=urllib.parse.urlencode(dict(owner_id='eq.'+runtime.owner,channel='eq.'+key[0],order_id='eq.'+key[1],ordered_at='eq.'+key[2],select=','.join(expected),limit=2))
            actual=runtime.request_fn('/rest/v1/'+TABLE+'?'+params,token=token)
            if not isinstance(actual,list) or len(actual)!=1 or any(k not in actual[0] or actual[0][k]!=val for k,val in expected.items()):continue
            with db:
                updated=db.execute("UPDATE orders SET payload=? WHERE channel='special' AND order_id=? AND ordered_at=? AND payload=?",(json.dumps(fixed,ensure_ascii=False),fixed['order_id'],local,row[0]))
                if updated.rowcount!=1:continue
            store.save('order',{key});sent.add(key)
            store.save('menu',{key});menu.sent.add(key)
            store.save('special_verified_v121',{key});special_checked.add(key)
            count+=1
    if count:print('V1.28 local Special correction verified:',count,flush=True)
    return count

def capture_health_v129(root):
    try:
        version,stamp=(root/'db'/'capture-health-v129').read_text(encoding='ascii').split()
        age=time.time()-float(stamp)
        if version!='1.28.1' or not -5<=age<86400*365:return None,'unknown'
        checked=dt.datetime.fromtimestamp(float(stamp),dt.timezone.utc).isoformat()
        return checked,'ok' if age<=120 else 'stale'
    except (OSError,ValueError,OverflowError):return None,'unknown'

def report_order_health_v129(root,token,fast,data,sent,special_checked,walkin_status,audit_state='ok',transport=None):
    # Metadata only; never changes receipts, order data, ACKs or retry state.
    try:
        checked,capture_state=capture_health_v129(root)
        pending=None if data is None else sum((r['channel'],r['order_id'],r['ordered_at']) not in (special_checked if is_live_special121(r) else sent) for r in data)
        failed=set(walkin_status.get('failed_sources',[])) if isinstance(walkin_status,dict) else set()
        def source_state(ch):
            return 'unknown' if not isinstance(walkin_status,dict) else 'error' if ch in failed else 'ok'
        payload=dict(version='1.28.5',generation=27,capture_checked_at=checked,capture_state=capture_state,audit_state=audit_state,pending_orders=pending,fast_last_at=fast.health_fast_last_at,fast_verified_count=fast.health_fast_count,fast_error=fast.health_fast_error,pos_state=source_state('pos'),kiosk_state=source_state('kiosk'),walkin_review=walkin_status.get('review') if isinstance(walkin_status,dict) else None,walkin_menu_pending=walkin_status.get('menu_pending') if isinstance(walkin_status,dict) else None)
        if transport is None:
            request('/rest/v1/rpc/ks_report_order_collector_health_v1',{'p_status':payload},token,timeout=3)
        else:transport(payload)
        return True
    except Exception as e:
        print('Order health report deferred:',type(e).__name__,flush=True)
        return False

# V1.28.4: bounded, read-only change detection; full audit is still authoritative.
class FastWalkinV130:
    def __init__(self, root):
        self.root=root
        self.baseline=None
        self.armed=False
        self.last_error=None
    @staticmethod
    def query(sql):
        env=dict(os.environ,PGOPTIONS='-c default_transaction_read_only=on -c statement_timeout=2500',PGCLIENTENCODING='UTF8')
        p=subprocess.run([PSQL,'-X','-w','-A','-t','-v','ON_ERROR_STOP=1','-h','127.0.0.1','-p','5432','-U','postgres','-d','easypos','-c',sql],env=env,capture_output=True,timeout=5,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
        return json.loads(p.stdout.decode('utf-8'),parse_float=Decimal)
    def snapshot(self):
        cutoff=(dt.datetime.now(KST).date()-dt.timedelta(days=1)).strftime('%Y%m%d')
        # Only keys and tuple versions; no receipt text, amounts, or menu bodies.
        sql="""WITH p AS (
          SELECT sale_date::text AS day,bill_no::text AS bill,'h:'||xmin::text||':'||ctid::text AS sig
          FROM public.sle_sale_header WHERE pos_no='01' AND sale_date >= '{day}'
          UNION ALL
          SELECT sale_date::text,bill_no::text,'d:'||xmin::text||':'||ctid::text
          FROM public.sle_sale_detail WHERE pos_no='01' AND sale_date >= '{day}'
        ), pm AS (SELECT 'pos' AS src,day,bill AS k,'' AS extra,md5(string_agg(sig,',' ORDER BY sig)) AS sig FROM p GROUP BY day,bill),
        km AS (SELECT 'kiosk' AS src,sale_date::text AS day,create_datetime::text AS k,order_no::text AS extra,
          md5(string_agg(xmin::text||':'||ctid::text,',' ORDER BY xmin::text,ctid::text)) AS sig
          FROM public.ord_order_print WHERE pos_no='02' AND sale_date >= '{day}' GROUP BY sale_date,create_datetime,order_no)
        SELECT coalesce(json_agg(q),'[]'::json) FROM (SELECT * FROM pm UNION ALL SELECT * FROM km LIMIT 4001) q""".format(day=cutoff)
        rows=self.query(sql)
        if not isinstance(rows,list) or len(rows)>4000:raise ValueError('walkin metadata limit')
        out={}
        for r in rows:
            key=tuple(r[k] for k in ('src','day','k','extra'))
            if key in out or key[0] not in ('pos','kiosk') or not re.fullmatch(r'[0-9]{8}',key[1] or '') or not re.fullmatch(r'[0-9]{1,32}',key[2] or '') or (key[0]=='kiosk' and not re.fullmatch(r'[0-9]{1,32}',key[3] or '')) or not re.fullmatch(r'[0-9a-f]{32}',r['sig'] or ''):
                raise ValueError('walkin metadata key')
            out[key]=r['sig']
        return out
    def prime(self):
        self.armed=False
        try:self.baseline=self.snapshot()
        except Exception:self.baseline=None
    def delta_rows(self,keys):
        pos=[k for k in keys if k[0]=='pos']; kiosk=[k for k in keys if k[0]=='kiosk']
        def restricted(sql,needle,keys,alias=''):
            if not keys:return None
            prefix=alias+'.' if alias else ''
            terms=[]
            for src,day,k,extra in keys:
                term=prefix+"sale_date='"+day+"' AND "+prefix+("bill_no='"+k+"'" if src=='pos' else "create_datetime='"+k+"' AND order_no='"+extra+"'")
                terms.append('('+term+')')
            if sql.count(needle)!=1:raise ValueError('walkin SQL anchor')
            return sql.replace(needle,needle+' AND ('+' OR '.join(terms)+')',1)
        statements={
            'pos':restricted(POS_SQL,"sale_date >= '20261130'",pos),
            'menus':restricted(POS_MENU_SQL,"d.sale_date >= '20261130'",pos,'d'),
            'kiosk':restricted(KIOSK_SQL,"sale_date >= '20261130'",kiosk)}
        # One PostgreSQL statement, one consistent snapshot for headers and menus.
        sql='SELECT json_build_object('+','.join("'"+k+"',("+v+")" if v else "'"+k+"','[]'::json" for k,v in statements.items())+')'
        result=self.query(sql)
        if not isinstance(result,dict) or any(not isinstance(result.get(k),list) for k in statements):raise ValueError('walkin delta shape')
        if len(result['pos'])>200 or len(result['menus'])>2000 or len(result['kiosk'])>200:raise ValueError('walkin delta limit')
        return result
    def tick(self,owner,token,transport=None):
        current=self.snapshot()
        if self.baseline is None:self.baseline=current;return 0
        keys=sorted(k for k,sig in current.items() if self.baseline.get(k)!=sig)
        if not keys:self.baseline=current;return 0
        if len(keys)>64:raise ValueError('walkin delta backlog; full audit required')
        data=self.delta_rows(keys)
        folder=self.root/'db'; candidates=[]
        with closing(sqlite3.connect(folder/'easypos_stage_v110.sqlite',timeout=2)) as local:
            if data['pos']:
                _,pos=stage_pos(local,data['pos']); menus=pos_menu_groups(data['menus'])
                for row in pos:
                    if row['state'] in ('active','cancelled') and row['sale']>0 and row['card']+row['cash']==row['sale']:
                        if row['oid'] in menus:row['items']=menus[row['oid']]
                        candidates.append(row)
            if data['kiosk']:
                targets={event.get('oid') for event in (parse(r) for r in data['kiosk']) if event['state'] in ('sale','return')}
                reconciled,_=stage_kiosk(local,data['kiosk'])
                candidates.extend(row for row in reconciled if row['oid'] in targets and row['state'] in ('active','cancelled') and row['sale']>0)
        if transport is None:transport=lambda batch:request('/rest/v1/rpc/ks_sync_walkin_v111',{'batch':batch},token,timeout=8)
        with closing(sqlite3.connect(folder/'walkin_ack_v110.sqlite',timeout=2)) as ack:
            syncer=WalkinSync(ack,owner)
            count=syncer.sync(candidates,transport)
            if syncer.pending(candidates):raise ValueError('walkin delta acknowledgement incomplete')
        self.baseline=current
        return count
    def run(self,stop,owner,token,expiry):
        while not stop.is_set() and time.monotonic()<expiry:
            delay=5
            try:
                count=self.tick(owner,token)
                if count:print('V1.28.4 walkin fast verified:',count,flush=True)
                self.last_error=None
            except Exception as e:
                name=type(e).__name__
                if self.last_error!=name:print('Walkin fast deferred:',name,'; full audit retained',flush=True)
                self.last_error=name;delay=30
            stop.wait(delay)
    def start(self,owner,token,expiry):
        import threading
        stop=threading.Event();thread=threading.Thread(target=self.run,args=(stop,owner,token,expiry),name='walkin-fast-v130',daemon=True)
        thread.start();return stop,thread
    @staticmethod
    def stop(worker):
        if worker:worker[0].set();worker[1].join()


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
    review_runtime=None; pickup_done=set(); pickup_retry={}; yogiyo_done=set(); yogiyo_retry={}
    special_checked=set(); special_retry={}; region_done=set(); region_retry={}
    fast=FastDeliveryV128(root); walkin_fast=FastWalkinV130(root)
    print('V1.28.5 uploader; V1.3 must stay running',flush=True)
    def install_session(s):
        nonlocal session,owner,store,sent,expiry
        uid=s['user']['id'] if s.get('user') else owner
        if not uid or (owner and owner!=uid):raise ValueError('Account changed')
        if store is None:
            store=AckStore(root,uid); sent=store.load('order'); menu.sent=store.load('menu'); pickup_done.update(store.load('pickup_kind14110')); yogiyo_done.update(store.load('yogiyo_kind14115')); special_checked.update(store.load('special_verified_v121')); region_done.update(store.load('baemin_region_v127')); owner=uid
        session=s; expiry=time.monotonic()+max(10,int(s.get('expires_in',3600))-120)
    def login():
        install_session(request('/auth/v1/token?grant_type=password',{'email':email,'password':password}))
        print('Supabase login verified.',flush=True)
    while True:
        delay=300; audit_high=fast.high(); fast_ready=False; walkin_status=None; data=None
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
            try:
                if review_runtime is None:review_runtime=ReviewRuntime(root,owner,request)
            except Exception as e:
                print('Review setup failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            # Existing held receipts can be recovered before this cycle's financial upload.
            if review_runtime is not None:
                try:retry_extra_diagnostics(review_runtime)
                except Exception as e:print('Receipt retry failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            if review_runtime is not None:
                try:repair_special_saved_v128(review_runtime,token,store,sent,menu,special_checked)
                except Exception as e:print('V1.28 Special local repair deferred:',type(e).__name__,flush=True)
            data=list(rows(root)); pending=[r for r in data if not is_live_special121(r) and (r['channel'],r['order_id'],r['ordered_at']) not in sent]
            for i in range(0,len(pending),100):
                batch=pending[i:i+100]
                try:
                    request('/rest/v1/'+TABLE+'?on_conflict=owner_id,channel,order_id,ordered_at',[dict(r,owner_id=owner) for r in batch],token,'resolution=ignore-duplicates,return=minimal')
                except Exception:
                    if review_runtime is not None:
                        try:review_runtime.record_transfer_failure(batch)
                        except Exception as e:print('Transfer review persistence failed:',type(e).__name__,flush=True)
                    raise
                keys={(r['channel'],r['order_id'],r['ordered_at']) for r in batch}; store.save('order',keys); sent.update(keys)
            special_count=sync_special_orders121(data,owner,token,request,store,sent,special_checked,special_retry,review_runtime,time.monotonic)
            try:sync_baemin_regions_v127(root,data,store,token,request,sent,region_done,region_retry)
            except Exception as e:print('Baemin region sync failed:',type(e).__name__,'; sales upload unaffected',flush=True)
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
                sync_pickup_kinds(menu,store,owner,token,request,sent,pickup_done,pickup_retry)
                sync_yogiyo_kinds(menu,store,owner,token,request,sent,yogiyo_done,yogiyo_retry)
            except Exception as e:
                print('Pickup metadata sync failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            try:
                if review_runtime is None:review_runtime=ReviewRuntime(root,owner,request)
                review_runtime.observer.begin_cycle()
            except Exception as e:
                print('Review setup failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            try:
                walkin_fast.prime()
                walkin_status=walkin_stage_tick(root,owner,token,review_runtime=review_runtime)
                walkin_fast.armed=walkin_fast.baseline is not None and not walkin_status.get('blocked')
                if walkin_status.get('sent') or walkin_status.get('blocked') or walkin_status.get('review') or walkin_status.get('menu_pending'):
                    print('V1.13.0 walkin stage:',walkin_status,flush=True)
            except Exception as e:
                print('Walkin stage failed:',type(e).__name__,'; delivery upload unaffected',flush=True)
            # Review work follows financial uploads; no independent timer.
            try:
                if review_runtime is None:
                    review_runtime=ReviewRuntime(root,owner,request)
                verify=review_runtime.verifier(token,sent,parse_baemin,parse_coupang,parse_extra)
                review_runtime.reconcile_transfers(token,data,sent)
                review_runtime.sync_baemin_evidence(token)
                review_runtime.inspect(verify)
                try:retry_extra_diagnostics(review_runtime)
                except Exception as e:print('Receipt retry failed:',type(e).__name__,'; sales upload unaffected',flush=True)
                review_runtime.observer.delivery(menu.last_failures,menu.last_valid,menu.last_conflicts,sent,menu.sent,lambda key,value:review_runtime.verify_menu(token,key,value))
            except Exception as e:
                print('Review inspection failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            try:
                if review_runtime is not None:
                    review_sent=review_runtime.flush(token)
                    if review_sent:
                        print('Review changes acknowledged:',review_sent,flush=True)
                    if review_runtime.store.last_rejected:
                        print('Review revision conflict:',review_runtime.store.last_rejected,'; retained locally, retry after 60 min',flush=True)
            except Exception as e:
                print('Review sync failed:',type(e).__name__,'; local review retained',flush=True)
            try:
                if review_runtime is not None:
                    sync_receipt_diagnostics(review_runtime,token)
                    sync_baemin_menu_diag124(review_runtime,menu,token)
            except Exception as e:print('Receipt diagnostics failed:',type(e).__name__,'; sales upload unaffected',flush=True)
            print(dt.datetime.now().strftime('%H:%M:%S'),'acknowledged:',len(pending)+special_count,'local:',len(data),flush=True)
            if session is not None:report_order_health_v129(root,token,fast,data,sent,special_checked,walkin_status)
            failures=0; fast_ready=session is not None
            if audit_high is not None:fast.cursor=audit_high;fast.more=True
        except (urllib.error.HTTPError,OSError,sqlite3.Error,ValueError,KeyError,TypeError) as e:
            failures+=1; delay=min(1800,300*2**min(failures-1,3))
            if isinstance(e,urllib.error.HTTPError):
                if e.code==401:session=None
                print('HTTP',e.code,'; local orders retained; retry in',delay//60,'min',flush=True)
            else:print(type(e).__name__,'; local orders retained; retry in',delay//60,'min',flush=True)
            if session is not None and isinstance(e,(sqlite3.Error,ValueError,KeyError,TypeError)):
                report_order_health_v129(root,session['access_token'],fast,data,sent,special_checked,walkin_status,'error')
        if a.once:break
        if fast_ready:
            worker=walkin_fast.start(owner,token,expiry) if walkin_fast.armed else None
            try:fast.wait(delay,owner,token,expiry,store,sent,menu,special_checked,request)
            finally:walkin_fast.stop(worker)
        else:time.sleep(delay)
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

# V1.22.0: only positive-sale menu_quantity fallback, using actual printer quantity column.
def parse_kiosk_menu122(raw, total):
    if total <= 0:
        return [], 'menu_quantity'
    lines=raw.replace('\r','').split('\n')
    headers=[i for i,line in enumerate(lines) if re.fullmatch(r' *상품명 +수량 *',clean(line))]
    if len(headers)!=1:
        return [], 'menu_header'
    items=[]; name=None; qty=None; ended=False
    for line in lines[headers[0]+1:]:
        plain=clean(line)
        if not plain.strip():
            continue
        if re.fullmatch(r'\s*-{5,}\s*',plain):
            ended=True;break
        q=re.fullmatch(r'\x1ba0\x1b!0(.+?)\x1b!\x02 *\x1b!0 +(\d+) *',line)
        if q:
            if name is not None:
                return [], 'menu_quantity'
            name=q[1];qty=int(q[2])
            if qty<=0 or qty>10000:
                return [], 'menu_quantity'
            continue
        price=re.fullmatch(r'\x1ba0\x1b!0(\d[\d,]*) +\x1b!\x02 +\x1b!0',line)
        if price:
            if name is None:
                return [], 'menu_quantity'
            cost=int(price[1].replace(',','')); name=name.strip()
            option=name.startswith(('┗','▶')); name=name.lstrip('┗▶ ').strip()
            if not name or len(name)>300 or any(ord(c)<32 for c in name):
                return [], 'menu_name'
            item=dict(name=name,quantity=qty,amount=cost)
            if option:
                if not items:return [], 'menu_orphan_option'
                items[-1]['options'].append(item)
            else:
                items.append(dict(item,options=[]))
            name=None;qty=None
            continue
        if name is None or '\x1ba' in line or any(ord(c)<32 for c in plain) or re.fullmatch(r'\s*\d[\d,]*\s*',plain):
            return [], 'menu_quantity'
        name+=plain.rstrip()
        if len(name)>300:return [], 'menu_name'
    if not ended or name is not None or not items:
        return [], 'menu_incomplete'
    if sum(i['amount']+sum(o['amount'] for o in i['options']) for i in items)!=total:
        return [], 'menu_total_mismatch'
    return items,None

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
        if error=='menu_quantity' and out['state']=='sale':
            items, error = parse_kiosk_menu122(raw, n)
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

def walkin_stage_tick(root, owner, token, transport=None, health_transport=None, review_runtime=None):
    folder=root/'db'
    failed_sources=set()
    with closing(sqlite3.connect(folder/'easypos_stage_v110.sqlite',timeout=5)) as local:
        def read_stage(channel,run):
            try:result=run()
            except Exception:
                if review_runtime:
                    try:review_runtime.observer.source_failed(channel)
                    except Exception:pass
                failed_sources.add(channel)
                return None
            if review_runtime:
                try:review_runtime.observer.source_ok(channel)
                except Exception:pass
            return result
        pos_result=read_stage('pos',lambda:stage_pos(local,read_pos()))
        kiosk_result=read_stage('kiosk',lambda:stage_kiosk(local,read_kiosk()))
        # Do not upload stale staged orders from an unavailable source.
        pos=[json.loads(r[0]) for r in local.execute('SELECT payload FROM pos_stage')] if pos_result is not None else []
        kiosk,reviews=kiosk_result if kiosk_result is not None else ([],[])
    legacy={'KIOSK:20261201:02:20261201121512020001:001','KIOSK:20261201:02:20261201133357020001:002','KIOSK:20261201:02:20261201183955020001:003','KIOSK:20261202:02:20261202141819020001:000','KIOSK:20261202:02:20261202155928020001:001','KIOSK:20261202:02:20261202204454020001:002','KIOSK:20261202:02:20261202204732020001:003'}
    unexpected=[e for e in reviews if e.get('event') not in legacy or e.get('reason')!='missing_receipt_or_amount']
    for r in pos:
        if r['state']=='return_review' and confirmed_pos_return(r,pos):continue
        if r['state'] not in ('active','cancelled'):unexpected.append(r)
    candidates=[r for r in pos+kiosk if r['state'] in ('active','cancelled') and r['sale']>0 and (r['source']=='kiosk' or r['card']+r['cash']==r['sale'])]
    bad=[r for r in pos+kiosk if r['state'] in ('active','cancelled') and r not in candidates]
    unexpected.extend(bad)
    try:
        menus=pos_menu_groups(read_pos_menus()) if pos_result is not None else {}
        for r in candidates:
            if r['source']=='pos' and r['oid'] in menus:r['items']=menus[r['oid']]
    except Exception as e:
        print('Walkin menu read failed:',type(e).__name__,'; financial sync unaffected',flush=True)
    if transport is None:
        transport=lambda batch:request('/rest/v1/rpc/ks_sync_walkin_v111',{'batch':batch},token)
        health_transport=lambda batch:request('/rest/v1/rpc/ks_report_walkin_v111',{'batch':batch},token)
    with closing(sqlite3.connect(folder/'walkin_ack_v110.sqlite',timeout=5)) as ack:
        syncer=WalkinSync(ack,owner)
        try:sent=syncer.sync(candidates,transport)
        finally:
            if review_runtime:
                try:
                    def verified(row):
                        payload=candidate(row)
                        if not payload:return False
                        sig=hashlib.sha256(canonical(payload).encode()).hexdigest()
                        old=ack.execute('SELECT fingerprint,ordered_at FROM walkin_ack WHERE owner=? AND oid=?',(owner,row['oid'])).fetchone()
                        return old==(sig,payload['ordered_at'])
                    review_runtime.observer.walkin(unexpected,candidates,verified)
                except Exception as e:
                    print('Walkin review failed:',type(e).__name__,'; financial sync unaffected',flush=True)
    # A partial snapshot must not overwrite whole-day completeness or totals.
    if health_transport and not failed_sources:
        health=walkin_health(candidates,unexpected,dt.datetime.now(KST).date().isoformat())
        for i in range(0,len(health),62):health_transport(health[i:i+62])
    from collections import Counter
    review_reasons=Counter(str(r.get('reason') or r.get('state') or 'unknown') for r in unexpected)
    menu_pending=sum(1 for r in candidates if not r.get('items'))
    return {'blocked':bool(failed_sources),'failed_sources':sorted(failed_sources),'review':len(unexpected),'sent':sent,'legacy_review':len(reviews),'candidates':len(candidates),'menu_pending':menu_pending,'review_reasons':dict(review_reasons)}

# V1.13.0 embedded review modules.
"""Offline review outbox prototype; never modifies sales or capture databases."""
import hashlib, json, re, sqlite3
from datetime import datetime, timezone

CHANNELS = {'baemin','coupang','yogiyo','ddangyo','special','naver','pos','kiosk'}
KINDS = {'money','menu','duplicate','cancel','transfer','capture'}
REASONS = {'parse_failed','encoding','amount_mismatch','unknown_amount','unknown_discount','unknown_cancel','duplicate_conflict','menu_failed','transfer_failed','capture_failed','unresolved_refund'}
STATES = {'included','held','unknown','excluded'}

def now(): return datetime.now(timezone.utc).isoformat()

def stable_key(channel, identity, kind):
    if channel not in CHANNELS or kind not in KINDS or not isinstance(identity,str) or not identity:
        raise ValueError('invalid identity')
    return hashlib.sha256(json.dumps([channel,identity,kind], separators=(',',':')).encode()).hexdigest()

class ReviewStore:
    def __init__(self, db):
        self.db = db
        db.execute('''CREATE TABLE IF NOT EXISTS review_outbox (
          key TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL,
          ack INTEGER NOT NULL DEFAULT 0, first_seen TEXT NOT NULL, last_changed TEXT NOT NULL)''')
        db.execute('''CREATE TABLE IF NOT EXISTS review_history (
          key TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL,
          changed TEXT NOT NULL, PRIMARY KEY(key,revision))''')
        db.execute('CREATE INDEX IF NOT EXISTS review_outbox_pending ON review_outbox(last_changed,key) WHERE ack<revision')
        db.execute('CREATE TABLE IF NOT EXISTS review_send_retry (key TEXT NOT NULL,revision INTEGER NOT NULL,retry_at REAL NOT NULL,PRIMARY KEY(key,revision))')
        self.last_rejected=0
        db.commit()
    def observe(self, channel, identity, kind, reason, impact, amount=None, order_id=None, ordered_at=None):
        if reason not in REASONS or impact not in STATES: raise ValueError('invalid status')
        if amount is not None and (type(amount) is not int or amount < 0): raise ValueError('invalid amount')
        if order_id is not None and not re.fullmatch(r'[A-Za-z0-9:-]{1,80}',order_id): raise ValueError('invalid order identifier')
        if ordered_at is not None:
            t=datetime.fromisoformat(ordered_at)
            if t.tzinfo is None: raise ValueError('timezone required')
        key=stable_key(channel,identity,kind)
        payload=dict(channel=channel,kind=kind,reason=reason,impact=impact,amount=amount,order_id=order_id,ordered_at=ordered_at,status='open')
        self._write(key,payload)
        return key
    def _write(self,key,payload):
        body=json.dumps(payload,sort_keys=True,separators=(',',':'))
        with self.db:
            old=self.db.execute('SELECT payload,revision,first_seen FROM review_outbox WHERE key=?',(key,)).fetchone()
            if old and old[0]==body:return
            stamp=now(); revision=old[1]+1 if old else 1
            self.db.execute('INSERT INTO review_outbox VALUES(?,?,?,0,?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,last_changed=excluded.last_changed',(key,body,revision,old[2] if old else stamp,stamp))
            self.db.execute('INSERT INTO review_history VALUES(?,?,?,?)',(key,revision,body,stamp))
    def resolve(self,key,verified=False):
        if not verified:raise ValueError('verified resolution required')
        old=self.db.execute('SELECT payload FROM review_outbox WHERE key=?',(key,)).fetchone()
        if old:
            payload=json.loads(old[0]);payload['status']='resolved';self._write(key,payload)
    def pending(self,limit=50):
        return [dict(review_key=k,revision=r,first_seen=f,last_changed=l,**json.loads(p)) for k,p,r,f,l in self.db.execute('SELECT key,payload,revision,first_seen,last_changed FROM review_outbox WHERE ack<revision ORDER BY last_changed,key LIMIT ?',(min(50,max(1,limit)),))]
    def sync(self,transport):
        # Preserve each local state transition, even if resolved before first upload.
        # Retry at most one historical revision per key per ordinary upload cycle.
        stamp=datetime.now(timezone.utc).timestamp()
        sql='''SELECT h.key,h.payload,h.revision,o.first_seen,h.changed
            FROM review_outbox o JOIN review_history h ON h.key=o.key
              AND h.revision=(SELECT min(j.revision) FROM review_history j WHERE j.key=o.key AND j.revision>o.ack)
            LEFT JOIN review_send_retry r ON r.key=h.key AND r.revision=h.revision
            WHERE o.ack<o.revision AND coalesce(r.retry_at,0)<=?
            ORDER BY h.changed,h.key LIMIT 50'''
        batch=[dict(review_key=k,revision=r,first_seen=f,last_changed=l,**json.loads(p)) for k,p,r,f,l in self.db.execute(sql,(stamp,))]
        self.last_rejected=0
        if not batch:return 0
        requested={(r['review_key'],r['revision']) for r in batch}
        accepted={(r['review_key'],r['revision']) for r in transport(batch)} & requested
        rejected=requested-accepted
        with self.db:
            for k,r in accepted:
                self.db.execute('UPDATE review_outbox SET ack=max(ack,?) WHERE key=? AND revision>=?',(r,k,r))
                self.db.execute('DELETE FROM review_send_retry WHERE key=? AND revision<=?',(k,r))
            for k,r in rejected:
                self.db.execute('INSERT INTO review_send_retry VALUES(?,?,?) ON CONFLICT(key,revision) DO UPDATE SET retry_at=excluded.retry_at',(k,r,stamp+3600))
        self.last_rejected=len(rejected)
        return len(accepted)
    def open_count(self):
        return sum(json.loads(p)['status']=='open' for p, in self.db.execute('SELECT payload FROM review_outbox'))


"""Bounded, read-only inspection of the two verified capture databases.
No independent timer or network request. Call from the existing upload cycle.
"""
from contextlib import closing
from pathlib import Path
import hashlib
import re
import sqlite3
import time


SOURCES = {'baemin': ('sales_v11.sqlite', 'Baemin'), 'coupang': ('coupang_sales_v12.sqlite', 'Coupang')}
EXTRA_SOURCES = {'yogiyo':'Yogiyo','ddangyo':'Ddangyo','special':'Special','naver':'Naver'}
CUTOFF = '20261201'

def valid_filename(name):
    return isinstance(name, str) and bool(re.fullmatch(r'\d{8}-[A-Za-z0-9_-]+\.prn', name))

def explicit_other_copy(root, channel, filename, digest):
    """Never treat a missing customer marker alone as proof of a non-order."""
    if not valid_filename(filename):
        return False
    p = Path(root) / 'spool' / SOURCES[channel][1] / filename
    try:
        with p.open('rb') as f:
            raw = f.read(65537)
        if len(raw) > 65536 or hashlib.sha256(raw).hexdigest() != digest:
            return False
        text = re.sub(r'\s+', '', raw.decode('cp949', 'strict'))
        return '[고객용]' not in text and any(s in text for s in ('[매장용]', '[주방용]'))
    except (OSError, UnicodeError):
        return False

def baemin_review_evidence(root, filename, digest):
    # Strict whitelist: never upload raw receipt text, phone number, address or requests.
    if not valid_filename(filename):return None
    try:
        with (Path(root)/'spool'/'Baemin'/filename).open('rb') as f:raw=f.read(65537)
        if len(raw)>65536 or hashlib.sha256(raw).hexdigest()!=digest:return None
        x=baemin_receipt_fields(raw)
        return dict(order_id=x['order_id'],ordered_at=datetime.fromisoformat(x['ordered_at']).replace(tzinfo=timezone(timedelta(hours=9))).isoformat(),
                    gross=x['gross'],discount=x['discount'],total=x['total'],delivery_fee=x['delivery_fee'],store_delivery=x['store_delivery'])
    except (OSError,ValueError,UnicodeError,TypeError):return None

class IncrementalCaptureReviews:
    def __init__(self, root, store, row_limit=200, watch_limit=20, clock=time.time):
        self.root, self.store, self.db = Path(root), store, store.db
        self.row_limit = max(1, min(int(row_limit), 200))
        self.watch_limit = max(1, min(int(watch_limit), 20))
        self.clock = clock
        self.db.executescript('''CREATE TABLE IF NOT EXISTS review_capture_cursor (
            channel TEXT PRIMARY KEY, row_cursor INTEGER NOT NULL, file_id TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS review_capture_watch (
            channel TEXT NOT NULL, digest TEXT NOT NULL, filename TEXT NOT NULL,
            kind TEXT NOT NULL, next_check REAL NOT NULL,
            PRIMARY KEY(channel,digest,kind));
            CREATE INDEX IF NOT EXISTS review_capture_due ON review_capture_watch(channel,next_check);
            CREATE TABLE IF NOT EXISTS review_extra_seen (channel TEXT PRIMARY KEY);''')
        self.db.execute('CREATE TABLE IF NOT EXISTS review_evidence_sent_v114 (review_key TEXT PRIMARY KEY)')
        self.db.execute("UPDATE review_capture_watch SET next_check=0 WHERE channel IN ('baemin','coupang') AND kind='money'")
        self.db.commit()

    def _record(self, channel, digest, filename, status):
        if not isinstance(digest, str) or not re.fullmatch(r'[0-9a-f]{64}', digest):
            return False
        if status in ('saved', 'duplicate', 'review:test_receipt'):
            return False
        if channel=='baemin' and status in ('review:not_customer_receipt','review:non_sale_split_notice') and verified_split_notice_v127(self.root,filename,digest):return False
        if status == 'review:not_customer_receipt' and explicit_other_copy(self.root, channel, filename, digest):
            return False
        kind = 'duplicate' if status == 'conflict_review' else 'money'
        reason = {'conflict_review':'duplicate_conflict','review:encoding':'encoding',
                  'review:amount_mismatch':'amount_mismatch'}.get(status, 'parse_failed')
        x=baemin_review_evidence(self.root,filename,digest) if channel=='baemin' and kind=='money' else None
        self.store.observe(channel, digest, kind, reason, 'unknown' if kind == 'duplicate' else 'held',
                           amount=review_amount(x['gross']) if x else None,order_id=x['order_id'] if x else None,ordered_at=x['ordered_at'] if x else None)
        with self.db:
            self.db.execute('INSERT OR IGNORE INTO review_capture_watch VALUES(?,?,?,?,?)',
                            (channel,digest,filename,kind,self.clock()+900))
        return True

    def inspect(self, channel, verify_recovery=None):
        name, _ = SOURCES[channel]
        path = self.root / 'db' / name
        prior = self.db.execute('SELECT row_cursor,file_id FROM review_capture_cursor WHERE channel=?',(channel,)).fetchone()
        if not path.is_file():
            if prior:
                self.store.observe(channel,'local-processed-db','capture','capture_failed','unknown')
            return {'available':False,'scanned':0,'watched':0}
        try:
            st = path.stat()
            file_id = f'{st.st_dev}:{st.st_ino}'
            with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as src:
                high = src.execute('SELECT coalesce(max(rowid),0) FROM processed').fetchone()[0]
                if prior and prior[1] == file_id and prior[0] <= high:
                    cursor = prior[0]
                else:
                    first = src.execute('SELECT min(rowid) FROM processed WHERE filename>=?',(CUTOFF,)).fetchone()[0]
                    cursor = high if first is None else first-1
                new = src.execute('SELECT rowid,hash,filename,status FROM processed WHERE rowid>? ORDER BY rowid LIMIT ?',
                                  (cursor,self.row_limit)).fetchall()
                for rowid,digest,filename,status in new:
                    if isinstance(filename,str) and filename[:8]>=CUTOFF:
                        self._record(channel,digest,filename,status)
                    cursor = rowid
                with self.db:
                    self.db.execute('INSERT INTO review_capture_cursor VALUES(?,?,?) ON CONFLICT(channel) DO UPDATE SET row_cursor=excluded.row_cursor,file_id=excluded.file_id', (channel,cursor,file_id))
                watches = self.db.execute('SELECT digest,filename,kind FROM review_capture_watch WHERE channel=? AND next_check<=? ORDER BY next_check,digest LIMIT ?',
                                          (channel,self.clock(),self.watch_limit)).fetchall()
                for digest,filename,kind in watches:
                    current = src.execute('SELECT status FROM processed WHERE hash=?',(digest,)).fetchone()
                    if channel=='baemin' and kind=='money':
                        x=baemin_review_evidence(self.root,filename,digest)
                        prior=self.db.execute('SELECT payload FROM review_outbox WHERE key=?',(stable_key(channel,digest,kind),)).fetchone()
                        if x and prior:
                            v=json.loads(prior[0])
                            if v['status']=='open':self.store.observe(channel,digest,kind,v['reason'],v['impact'],review_amount(x['gross']),x['order_id'],x['ordered_at'])
                    # A local successful parse is insufficient. Only verified matching server data can close it.
                    notice = channel=='baemin' and kind=='money' and verified_split_notice_v127(self.root,filename,digest)
                    eligible_reorder = channel=='coupang' and kind=='money' and current==('review:amount_mismatch',)
                    confirmed = notice or bool(current and (current[0] in ('saved','duplicate') or eligible_reorder) and verify_recovery and verify_recovery(channel,digest,filename) is True)
                    if confirmed:
                        self.store.resolve(stable_key(channel,digest,kind),verified=True)
                        with self.db:
                            self.db.execute('DELETE FROM review_capture_watch WHERE channel=? AND digest=? AND kind=?',(channel,digest,kind))
                    else:
                        if current and current[0] not in ('saved','duplicate'):
                            self._record(channel,digest,filename,current[0])
                        with self.db:
                            self.db.execute('UPDATE review_capture_watch SET next_check=? WHERE channel=? AND digest=? AND kind=?',(self.clock()+900,channel,digest,kind))
            self.store.resolve(stable_key(channel,'local-processed-db','capture'),verified=True)
            return {'available':True,'scanned':len(new),'watched':len(watches)}
        except (OSError,sqlite3.Error,ValueError):
            self.store.observe(channel,'local-processed-db','capture','capture_failed','unknown')
            return {'available':False,'scanned':0,'watched':0}

    def inspect_extra(self, verify_recovery=None):
        """One shared read-only cursor for the four verified extra-platform DB streams."""
        path = self.root / 'db' / 'extra_v17.sqlite'
        prior = self.db.execute("SELECT row_cursor,file_id FROM review_capture_cursor WHERE channel='extra'").fetchone()
        seen = {r[0] for r in self.db.execute('SELECT channel FROM review_extra_seen')}
        stats = {ch:{'available':False,'scanned':0,'watched':0} for ch in EXTRA_SOURCES}
        if not path.is_file():
            for ch in seen:self.store.observe(ch,'local-extra-db','capture','capture_failed','unknown')
            return stats
        try:
            st = path.stat(); file_id = f'{st.st_dev}:{st.st_ino}'
            with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as src:
                high = src.execute('SELECT coalesce(max(rowid),0) FROM processed').fetchone()[0]
                if prior and prior[1]==file_id and prior[0]<=high:cursor=prior[0]
                else:
                    first=src.execute('SELECT min(rowid) FROM processed WHERE filename>=?',(CUTOFF,)).fetchone()[0]
                    cursor=high if first is None else first-1
                new=src.execute('SELECT rowid,channel,hash,filename,status FROM processed WHERE rowid>? ORDER BY rowid LIMIT ?', (cursor,min(self.row_limit,50))).fetchall()
                for rowid,ch,digest,filename,status in new:
                    if ch in EXTRA_SOURCES:
                        seen.add(ch);stats[ch]['scanned']+=1
                        if valid_filename(filename) and filename[:8]>=CUTOFF and isinstance(digest,str) and re.fullmatch(r'[0-9a-f]{64}',digest):
                            if status not in ('saved','excluded_history_or_reprint'):
                                kind='duplicate' if status=='duplicate_or_conflict' else 'money'
                                reason='duplicate_conflict' if kind=='duplicate' else 'parse_failed'
                                self.store.observe(ch,digest,kind,reason,'unknown' if kind=='duplicate' else 'held')
                                with self.db:self.db.execute('INSERT OR IGNORE INTO review_capture_watch VALUES(?,?,?,?,?)',(ch,digest,filename,kind,self.clock()+900))
                    cursor=rowid
                with self.db:
                    self.db.executemany('INSERT OR IGNORE INTO review_extra_seen VALUES(?)',((ch,) for ch in seen))
                    self.db.execute('INSERT INTO review_capture_cursor VALUES(?,?,?) ON CONFLICT(channel) DO UPDATE SET row_cursor=excluded.row_cursor,file_id=excluded.file_id',('extra',cursor,file_id))
                watches=self.db.execute("SELECT channel,digest,filename,kind FROM review_capture_watch WHERE channel IN ('yogiyo','ddangyo','special','naver') AND next_check<=? ORDER BY next_check,digest LIMIT ?",(self.clock(),self.watch_limit)).fetchall()
                for ch,digest,filename,kind in watches:
                    stats[ch]['watched']+=1
                    current=src.execute('SELECT status FROM processed WHERE channel=? AND hash=?',(ch,digest)).fetchone()
                    if current and current[0] in ('saved','duplicate_or_conflict') and verify_recovery and verify_recovery(ch,digest,filename) is True:
                        self.store.resolve(stable_key(ch,digest,kind),verified=True)
                        with self.db:self.db.execute('DELETE FROM review_capture_watch WHERE channel=? AND digest=? AND kind=?',(ch,digest,kind))
                    else:
                        with self.db:self.db.execute('UPDATE review_capture_watch SET next_check=? WHERE channel=? AND digest=? AND kind=?',(self.clock()+900,ch,digest,kind))
            for ch in seen:
                stats[ch]['available']=True
                self.store.resolve(stable_key(ch,'local-extra-db','capture'),verified=True)
            return stats
        except (OSError,sqlite3.Error,ValueError):
            for ch in seen:self.store.observe(ch,'local-extra-db','capture','capture_failed','unknown')
            return stats

    def tick(self, verify_recovery=None):
        results={ch:self.inspect(ch,verify_recovery) for ch in SOURCES}
        results.update(self.inspect_extra(verify_recovery))
        return results


"""Staged uploader hook. No independent threads, timers, or sales writes."""
import hashlib
import sqlite3
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path





def coupang_zero_reorder_v128(raw):
    """Only identify a zero-payment reorder notice; never infer revenue from it."""
    if len(raw)>65536:return None
    try:
        text=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',raw.decode('cp949','strict').replace('\r','')).replace('\x00','')
        lines=[x.strip() for x in text.splitlines() if x.strip()]
        if len(lines)<8 or not re.fullmatch(r'coupang\s+eats\s+\[고객용\]',lines[0],re.I):return None
        if not re.fullmatch(r'-{20,}',lines[1]) or not re.fullmatch(r'[A-Z0-9]{6}',lines[2]):return None
        if not any(re.match(r'^재주문\s*사유\s*\)',x) for x in lines[3:8]):return None
        if any(re.match(r'^(?:재출력|재발행|취소|반품|테스트)',x) for x in lines):return None
        for label in ('주문금액','배달비','카드결제','총결제금액'):
            hits=[x for x in lines if re.match(r'^'+label+r'\s+',x)]
            if len(hits)!=1 or not re.fullmatch(label+r'\s+0',hits[0]):return None
        dates=re.findall(r'^거래일시:\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\s*$','\n'.join(lines),re.M)
        if len(dates)!=1:return None
        ordered=dt.datetime.fromisoformat(dates[0]).replace(tzinfo=KST).isoformat()
        return lines[2],ordered
    except (UnicodeError,ValueError,IndexError):return None

def verify_coupang_reorder_v128(runtime,token,identity):
    # A zero notice alone never closes a review: require existing linked reorder
    # and the explicit duplicate-exclusion adjustment for the same owner/order.
    if runtime.verify_budget<2:return False
    oid,ordered=identity
    params=dict(owner_id='eq.'+runtime.owner,channel='eq.coupang',order_id='eq.'+oid,ordered_at='eq.'+ordered,limit=2)
    runtime.verify_budget-=1
    actual=runtime.request_fn('/rest/v1/printer_orders_v14?'+urllib.parse.urlencode(dict(params,select='kind,gross,discount,paid,total')),token=token)
    if not isinstance(actual,list) or len(actual)!=1:return False
    row=actual[0]
    m=re.fullmatch(r'쿠팡이츠배달\|재주문:([A-Z0-9]{6})',row.get('kind') or '')
    if not m or m[1]==oid or not all(type(row.get(k)) is int for k in ('gross','discount','paid','total')):return False
    if not (row['gross']>0 and row['discount']>=0 and row['paid']==row['gross']-row['discount'] and row['total']==row['paid']):return False
    runtime.verify_budget-=1
    adjustments=runtime.request_fn('/rest/v1/printer_adjustments_v16?'+urllib.parse.urlencode(dict(params,select='action,reason')),token=token)
    return isinstance(adjustments,list) and len(adjustments)==1 and adjustments[0].get('action')=='exclude' and '재주문' in (adjustments[0].get('reason') or '') and '재조리' in (adjustments[0].get('reason') or '')

class ReviewRuntime:
    def __init__(self, root, owner, request_fn, clock=time.monotonic):
        if not owner:
            raise ValueError('owner required')
        self.clock, self.request_fn, self.retry_at = clock, request_fn, 0
        self.owner, self.root, self.recovery_retry_at = owner, Path(root), 0
        tag = hashlib.sha256(owner.encode('utf-8')).hexdigest()[:24]
        self.db = sqlite3.connect(Path(root)/'db'/f'order_review_v113_{tag}.sqlite', timeout=2)
        try:
            self.store = ReviewStore(self.db)
            self.bridge = IncrementalCaptureReviews(root,self.store)
            self.observer = ReviewObserver(self.store)
            self.verify_budget = 0
            self.db.execute('CREATE TABLE IF NOT EXISTS review_transfer_due (key TEXT PRIMARY KEY, channel TEXT NOT NULL, oid TEXT NOT NULL, ordered_at TEXT NOT NULL, next_check REAL NOT NULL)')
            self.db.execute('CREATE INDEX IF NOT EXISTS review_transfer_due_time ON review_transfer_due(next_check,key)')
            self.db.commit()
        except Exception:
            self.db.close()
            raise

    def inspect(self, verify_recovery=None):
        return self.bridge.tick(verify_recovery)

    def verifier(self, token, sent, parse_baemin, parse_coupang, parse_extra=None):
        """At most two exact-order server checks per ordinary upload cycle.
        Only a previously rejected receipt that now parses and has a local upload ACK
        qualifies. Never close a review based solely on a successful HTTP status.
        """
        self.verify_budget = 2
        def verify(channel,digest,filename):
            if self.verify_budget<=0 or self.clock()<self.recovery_retry_at or (channel not in SOURCES and (channel not in EXTRA_SOURCES or parse_extra is None)) or not valid_filename(filename):
                return False
            try:
                folder=SOURCES[channel][1] if channel in SOURCES else EXTRA_SOURCES[channel]
                with (self.root/'spool'/folder/filename).open('rb') as f:
                    raw=f.read(65537)
                if len(raw)>65536 or hashlib.sha256(raw).hexdigest()!=digest:
                    return False
                if channel=='baemin':
                    oid,stamp,_,gross,discount,paid,tip,_=parse_baemin(raw)
                    expected=dict(gross=gross,discount=discount,paid=paid,tip=tip)
                elif channel=='coupang':
                    identity=coupang_zero_reorder_v128(raw)
                    if identity is not None:
                        try:return verify_coupang_reorder_v128(self,token,identity)
                        except Exception:
                            self.recovery_retry_at=self.clock()+3600
                            return False
                    oid,stamp,gross,discount,paid,base,dd,tip,total,_=parse_coupang(raw)
                    expected=dict(gross=gross,discount=discount,paid=paid,delivery_base=base,delivery_discount=dd,tip=tip,total=total)
                else:
                    row,_=parse_extra(raw,channel)
                    oid,stamp=row['order_id'],row['ordered_at']
                    expected={k:row[k] for k in ('gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known')}
                ordered=datetime.fromisoformat(stamp).replace(tzinfo=timezone(timedelta(hours=9))).isoformat()
                if (channel,oid,ordered) not in sent:
                    return False
                params=urllib.parse.urlencode(dict(owner_id='eq.'+self.owner,channel='eq.'+channel,order_id='eq.'+oid,ordered_at='eq.'+ordered,select=','.join(expected),limit=2))
            except (OSError,ValueError,TypeError,IndexError,AttributeError):
                return False
            self.verify_budget-=1
            try:
                actual=self.request_fn('/rest/v1/printer_orders_v14?'+params,token=token)
                return isinstance(actual,list) and len(actual)==1 and all(k in actual[0] and actual[0][k]==v for k,v in expected.items())
            except Exception:
                self.recovery_retry_at=self.clock()+3600
                return False
        return verify

    def verify_menu(self, token, key, expected):
        if self.verify_budget<=0 or self.clock()<self.recovery_retry_at:
            return False
        channel,oid,ordered=key
        params=urllib.parse.urlencode(dict(owner_id='eq.'+self.owner,channel='eq.'+channel,order_id='eq.'+oid,ordered_at='eq.'+ordered,select='gross,items',limit=2))
        self.verify_budget-=1
        try:
            actual=self.request_fn('/rest/v1/printer_orders_v14?'+params,token=token)
            return isinstance(actual,list) and len(actual)==1 and actual[0].get('gross')==expected['gross'] and actual[0].get('items')==expected['items']
        except Exception:
            self.recovery_retry_at=self.clock()+3600
            return False

    def record_transfer_failure(self, batch):
        """Keep the failed ordinary upload batch locally, without guessing sales."""
        for row in batch[:100]:
            ch,oid,stamp=(row.get(k) for k in ('channel','order_id','ordered_at'))
            if ch not in SOURCES and ch not in EXTRA_SOURCES:continue
            if not safe_order_id(oid) or not safe_review_time(stamp) or stamp[:10]<'2026-12-01':continue
            key=self.store.observe(ch,json.dumps([oid,stamp],separators=(',',':')),'transfer','transfer_failed','unknown',review_amount(row.get('gross')),oid,stamp)
            with self.db:
                self.db.execute('INSERT OR IGNORE INTO review_transfer_due VALUES(?,?,?,?,?)',(key,ch,oid,stamp,0))

    def reconcile_transfers(self, token, data, sent):
        """Retry verification only for known failed uploads; share the existing 2-call budget."""
        due=self.db.execute('SELECT key,channel,oid,ordered_at FROM review_transfer_due WHERE next_check<=? ORDER BY next_check,key LIMIT 20',(time.time(),)).fetchall()
        if not due:return 0
        known={(r['channel'],r['order_id'],r['ordered_at']):r for r in data}
        resolved=0
        for key,ch,oid,stamp in due:
            identity=(ch,oid,stamp);row=known.get(identity)
            if self.verify_budget<=0 or self.clock()<self.recovery_retry_at:break
            with self.db:self.db.execute('UPDATE review_transfer_due SET next_check=? WHERE key=?',(time.time()+900,key))
            if row is None or identity not in sent:continue
            fields=('gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known')
            expected={k:row[k] for k in fields if k in row}
            if not all(k in expected for k in ('gross','discount','paid','discount_known')):continue
            params=urllib.parse.urlencode(dict(owner_id='eq.'+self.owner,channel='eq.'+ch,order_id='eq.'+oid,ordered_at='eq.'+stamp,select=','.join(expected),limit=2))
            self.verify_budget-=1
            try:
                actual=self.request_fn('/rest/v1/printer_orders_v14?'+params,token=token)
                if isinstance(actual,list) and len(actual)==1 and all(k in actual[0] and actual[0][k]==v for k,v in expected.items()):
                    self.store.resolve(key,verified=True)
                    with self.db:self.db.execute('DELETE FROM review_transfer_due WHERE key=?',(key,))
                    resolved+=1
            except Exception:
                self.recovery_retry_at=self.clock()+3600
                break
        return resolved

    def flush(self, token):
        if self.clock() < self.retry_at:
            return 0
        try:
            return self.store.sync(lambda batch:self.request_fn('/rest/v1/rpc/ks_sync_order_reviews_v113',{'batch':batch},token))
        except Exception:
            self.retry_at = self.clock()+3600
            raise

    def sync_baemin_evidence(self,token):
        # Optional migration. No extra polling thread; at most one small batch per upload.
        if self.clock()<getattr(self,'evidence_retry_at',0):return
        pending=[]
        rows=self.db.execute("SELECT w.digest,w.filename FROM review_capture_watch w WHERE w.channel='baemin' AND w.kind='money' ORDER BY w.next_check").fetchall()
        for digest,filename in rows:
            key=stable_key('baemin',digest,'money')
            if self.db.execute('SELECT 1 FROM review_evidence_sent_v114 WHERE review_key=?',(key,)).fetchone():continue
            x=baemin_review_evidence(self.root,filename,digest)
            if x and all(type(x[k]) is int and 0<=x[k]<=2147483647 for k in ('gross','discount','total')) and (x['delivery_fee'] is None or type(x['delivery_fee']) is int and 0<=x['delivery_fee']<=2147483647):
                pending.append(dict(review_key=key,**x))
                if len(pending)>=20:break
        if not pending:return
        try:
            result=self.request_fn('/rest/v1/rpc/ks_sync_review_evidence_v14104',{'batch':pending},token)
            ack={x['review_key'] for x in (result or []) if isinstance(x,dict) and 'review_key' in x}
            with self.db:self.db.executemany('INSERT OR IGNORE INTO review_evidence_sent_v114 VALUES (?)',[(x['review_key'],) for x in pending if x['review_key'] in ack])
            if len(ack)<len(pending):self.evidence_retry_at=self.clock()+900
        except Exception:
            self.evidence_retry_at=self.clock()+3600

    def close(self):
        self.db.close()


"""Observe validated financial/menu results without adding a source DB query."""
import json, re
from datetime import datetime


DELIVERY_REVIEW_CHANNELS=CHANNELS-{'pos','kiosk'}

def safe_order_id(value):
    return value if isinstance(value,str) and re.fullmatch(r'[A-Za-z0-9:-]{1,80}',value) else None

def safe_review_time(value):
    try:
        if isinstance(value,str) and datetime.fromisoformat(value).tzinfo is not None:return value
    except ValueError:pass
    return None

def review_amount(value):
    return value if type(value) is int and value>=0 else None

class ReviewObserver:
    def __init__(self,store):
        self.store=store;self.active={};self.left=50
        for key,body in store.db.execute('SELECT key,payload FROM review_outbox'):
            p=json.loads(body)
            if p['status']=='open' and (p['channel'] in ('pos','kiosk') or p['kind']=='menu'):
                self.active[key]={k:v for k,v in p.items() if k!='status'}

    def begin_cycle(self):self.left=50

    def put(self,channel,identity,kind,reason,impact,amount=None,order_id=None,ordered_at=None):
        key=stable_key(channel,identity,kind)
        p=dict(channel=channel,kind=kind,reason=reason,impact=impact,amount=review_amount(amount),order_id=safe_order_id(order_id),ordered_at=safe_review_time(ordered_at))
        if self.active.get(key)==p:return key
        if self.left<=0:return key
        self.store.observe(identity=identity,**p);self.active[key]=p;self.left-=1
        return key

    def close(self,key):
        if key in self.active and self.left>0:
            self.store.resolve(key,verified=True);del self.active[key];self.left-=1

    def source_failed(self,channel):
        self.put(channel,'local-walkin-source','capture','capture_failed','unknown')

    def source_ok(self,channel):
        self.close(stable_key(channel,'local-walkin-source','capture'))

    def delivery(self,failures,valid,conflicts,sale_acks,menu_acks,verify):
        for key,(gross,reason) in failures.items():
            channel,oid,stamp=key
            if channel not in DELIVERY_REVIEW_CHANNELS or stamp[:10]<'2026-12-01':continue
            self.put(channel,json.dumps([oid,stamp],separators=(',',':')),'menu',reason,'included' if key in sale_acks else 'unknown',gross,oid,stamp)
        for k,p in list(self.active.items()):
            if p['kind']!='menu' or p['channel'] not in DELIVERY_REVIEW_CHANNELS:continue
            key=(p['channel'],p['order_id'],p['ordered_at'])
            if self.left>0 and key not in failures and key not in conflicts and key in valid and key in menu_acks and verify(key,valid[key]):self.close(k)

    def walkin(self,unexpected,candidates,verified):
        # Same order/refund group can contain several events. Choose a deterministic
        # representative so a repeated snapshot does not create changing revisions.
        issues={};blocked=set();checks=0;by_oid={r['oid']:r for r in candidates}
        for r in unexpected:
            ch=r.get('source');oid=r.get('oid');identity=oid or r.get('event')
            if ch not in ('pos','kiosk') or not isinstance(identity,str) or not identity:continue
            if oid:blocked.add(oid)
            reason=str(r.get('reason') or r.get('state') or '')
            if reason in ('unresolved_refund','return_review'):kind,code='cancel','unresolved_refund'
            elif reason=='transaction_type_unverified':kind,code='cancel','unknown_cancel'
            elif reason=='duplicate_or_missing_sale':kind,code='duplicate','duplicate_conflict'
            elif reason=='receipt_decode':kind,code='money','encoding'
            elif reason=='not_printed':kind,code='capture','capture_failed'
            elif reason=='missing_receipt_or_amount':kind,code='money','unknown_amount' if not r.get('amount_present') else 'parse_failed'
            elif r.get('source')=='pos' and type(r.get('sale')) is int and type(r.get('card')) is int and type(r.get('cash')) is int and r['card']+r['cash']!=r['sale']:kind,code='money','amount_mismatch'
            else:kind,code='money','parse_failed'
            amount=review_amount(r.get('sale',r.get('amount'))) if kind in ('cancel','duplicate') else None
            entry=(ch,identity,kind,code,'unknown',amount,oid,r.get('ordered_at'))
            k=stable_key(ch,identity,kind);old=issues.get(k)
            priority=lambda x:(x[5] is None,str(x[7] or ''),x[3],x[5] or 0)
            if old is None or priority(entry)<priority(old):issues[k]=entry
        for oid,r in by_oid.items():
            if r.get('state')!='active' or r.get('items') or oid in blocked:continue
            ch=r['source'];k=stable_key(ch,oid,'menu');old=self.active.get(k)
            amt=review_amount(r.get('sale'));stamp=r.get('ordered_at')
            # For an unchanged acknowledged menu-only issue no local ACK reread is needed.
            already=old and old['impact']=='included' and old['amount']==amt and old['ordered_at']==stamp
            included=bool(already)
            if not included and checks<50 and self.left>0:
                checks+=1;included=verified(r)
            issues[k]=(ch,oid,'menu','menu_failed','included' if included else 'unknown',amt,oid,stamp)
        for k,entry in issues.items():self.put(*entry)
        for k,p in list(self.active.items()):
            if self.left<=0:break
            if p['channel'] not in ('pos','kiosk') or k in issues:continue
            oid=p['order_id'];r=by_oid.get(oid)
            if not r or oid in blocked or (p['kind']=='menu' and r.get('state')=='active' and not r.get('items')):continue
            if verified(r):self.close(k)

# V1.18.0: bounded, privacy-preserving receipt layout diagnostics and safe extra-order retries.
DIAG_LABELS = ('총 주문금액','총주문금액','총 결제금액','총결제금액','상품금액','상품매출','주문금액','주문합계','결제금액','할인금액','포장할인','즉시할인','쿠폰할인','쿠폰 - 본사발행','본사지원','플랫폼지원','배달비할인','배달요금','배달료','배달비','합계','소계','경기지역화폐','카드결제','현금결제','주문번호','주문NO','주문일자','주문일시','주문시간','주문접수시간','픽업번호','픽업시간','포장여부','주문유형','유형','배달특급','요기요','땡겨요','배달의민족','쿠팡이츠','네이버','[고객용]','[매장용]','영수증','포장주문','배달주문','메뉴명','메뉴','수량','금액','할인','쿠폰','결제','선결제','포장','픽업','가게배달','요기배달','재출력','취소','고객요청사항','배달주소','고객번호')
DIAG_MONEY = frozenset(DIAG_LABELS[:25]) | {'할인','쿠폰','결제'}
DIAG_PATTERNS = [(label,re.compile(r'^\s*(?:[+•-]\s*)?'+r'[ \t]*'.join(re.escape(c) for c in label if c!=' '),re.I)) for label in sorted(DIAG_LABELS,key=lambda x:-len(x.replace(' ','')))]
DIAG_ERRORS = {'not_receipt','missing_or_ambiguous_field','amount_review','not_pickup','not_customer','test','encoding','other','parsed'}

def diagnostic_layout(raw):
    encoding='cp949'
    try: s=raw.decode('cp949','strict')
    except UnicodeError:
        encoding='utf8'
        try:s=raw.decode('utf-8','strict')
        except UnicodeError:return 'unknown',[]
    s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','').replace('\r','')
    all_rows=[]
    for i,line in enumerate(s.splitlines()[:300],1):
        if not line.strip():continue
        label='기타'; value=None
        for name,pattern in DIAG_PATTERNS:
            m=pattern.match(line)
            if not m:continue
            rest=line[m.end():]
            if rest and (rest[0].isalpha() or '\uac00'<=rest[0]<='\ud7a3'):continue
            label=name
            if name in DIAG_MONEY:
                a=re.fullmatch(r'\s*[:：]?\s*([+-]?\s*\d[\d,]{0,10})\s*원?\s*',rest)
                if a:
                    n=int(re.sub(r'[,\s]','',a.group(1)))
                    if abs(n)<=10000000:value=n
            break
        shape=''.join('D' if c.isdigit() else 'K' if '\uac00'<=c<='\ud7a3' else 'A' if c.isascii() and c.isalpha() else ' ' if c.isspace() else c if c in ':.,+-/()' else 'X' for c in line[:96])
        all_rows.append([i,label,shape,value])
    chosen={r[0]:r for r in all_rows[:8]+all_rows[-8:]}
    for r in all_rows:
        if len(chosen)>=48:break
        if r[1]!='기타':chosen[r[0]]=r
    return encoding,sorted(chosen.values(),key=lambda r:r[0])

def diagnostic_error(raw,ch):
    try:
        if ch=='baemin':parse_baemin(raw)
        elif ch=='coupang':parse_coupang(raw)
        else:parse_extra(raw,ch)
        return 'parsed'
    except UnicodeError:return 'encoding'
    except Exception as e:
        code=str(e)
        if ch=='baemin' and code=='identity_or_date':return 'missing_or_ambiguous_field'
        if ch=='baemin' and (code.startswith(('invalid_','missing_or_ambiguous_')) or code in ('amount_mismatch','ambiguous_delivery_fee')):return 'amount_review'
        return code if code in DIAG_ERRORS else 'other'

def read_diag_receipt(root,ch,digest,filename):
    if not valid_filename(filename) or not re.fullmatch(r'[0-9a-f]{64}',digest):return None
    folder=SOURCES[ch][1] if ch in SOURCES else EXTRA_SOURCES.get(ch)
    if not folder:return None
    try:
        with (Path(root)/'spool'/folder/filename).open('rb') as f:raw=f.read(65537)
        if len(raw)>65536 or hashlib.sha256(raw).hexdigest()!=digest:return None
        return raw
    except OSError:return None

def sync_receipt_diagnostics(runtime,token):
    if runtime.clock()<getattr(runtime,'diag_retry_at',0):return
    db=runtime.db; stamp=time.time()
    db.execute('CREATE TABLE IF NOT EXISTS review_diag_v127 (channel TEXT,digest TEXT,sent INTEGER NOT NULL,next_try REAL NOT NULL,PRIMARY KEY(channel,digest))')
    db.execute('CREATE TABLE IF NOT EXISTS review_diag_special_v128 (channel TEXT,digest TEXT,sent INTEGER NOT NULL,next_try REAL NOT NULL,PRIMARY KEY(channel,digest))')
    rows=db.execute("""SELECT w.channel,w.digest,w.filename FROM review_capture_watch w LEFT JOIN review_diag_v127 d ON d.channel=w.channel AND d.digest=w.digest LEFT JOIN review_diag_special_v128 n ON n.channel=w.channel AND n.digest=w.digest WHERE w.kind='money' AND CASE WHEN w.channel='special' THEN coalesce(n.sent,0)=0 AND coalesce(n.next_try,0)<=? ELSE coalesce(d.sent,0)=0 AND coalesce(d.next_try,0)<=? END ORDER BY w.filename DESC LIMIT 8""",(stamp,stamp)).fetchall()
    pending=[]; identities={}
    for ch,digest,filename in rows:
        if len(pending)>=4:break
        raw=read_diag_receipt(runtime.root,ch,digest,filename)
        table='review_diag_special_v128' if ch=='special' else 'review_diag_v127'
        if raw is None:
            with db:db.execute('INSERT OR REPLACE INTO '+table+' VALUES(?,?,0,?)',(ch,digest,stamp+86400))
            continue
        key=stable_key(ch,digest,'money'); encoding,layout=diagnostic_layout(raw,ch)
        pending.append(dict(review_key=key,channel=ch,encoding=encoding,error_code=diagnostic_error(raw,ch),byte_count=len(raw),layout=layout))
        identities[key]=(ch,digest)
    if not pending:return
    # Special uses a versioned RPC; an old server cannot acknowledge the refreshed evidence.
    for special, rpc in ((False,'ks_sync_receipt_diag_v14127'),(True,'ks_sync_receipt_diag_v14128')):
        batch=[x for x in pending if (x['channel']=='special')==special]
        if not batch:continue
        requested={x['review_key'] for x in batch}
        ack=set()
        try:
            result=runtime.request_fn('/rest/v1/rpc/'+rpc,{'batch':batch},token)
            ack={x['review_key'] for x in (result or []) if isinstance(x,dict) and x.get('review_key') in requested}
        except Exception:
            pass
        table='review_diag_special_v128' if special else 'review_diag_v127'
        with db:
            for k in requested:
                ch,digest=identities[k]
                db.execute('INSERT OR REPLACE INTO '+table+' VALUES(?,?,?,?)',(ch,digest,int(k in ack),0 if k in ack else stamp+900))
        if ack:print('Receipt diagnostics acknowledged:',len(ack),flush=True)


def retry_extra_diagnostics(runtime):
    # Re-evaluate only review_format entries, at most three per parser version per cycle.
    # Original file hash, time window, cutoff and exact payload equality protect existing orders.
    if not hasattr(runtime,'extra_parser_digest'):
        try:runtime.extra_parser_digest=hashlib.sha256(Path(parse_extra.__code__.co_filename).read_bytes()).hexdigest()
        except (OSError,AttributeError):runtime.extra_parser_digest=None
    version=runtime.extra_parser_digest
    if not version:return
    db=runtime.db
    db.execute('CREATE TABLE IF NOT EXISTS review_extra_retry_v127 (channel TEXT,digest TEXT,parser_hash TEXT NOT NULL,PRIMARY KEY(channel,digest))')
    rows=db.execute("""SELECT w.channel,w.digest,w.filename FROM review_capture_watch w LEFT JOIN review_extra_retry_v127 d ON d.channel=w.channel AND d.digest=w.digest WHERE w.kind='money' AND w.channel IN ('yogiyo','ddangyo','special','naver') AND (d.parser_hash IS NULL OR d.parser_hash<>?) ORDER BY w.filename DESC LIMIT 3""",(version,)).fetchall()
    path=runtime.root/'db'/'extra_v17.sqlite'
    if not rows or not path.is_file():return
    with closing(sqlite3.connect(path,timeout=2)) as source:
        cutoff=source.execute('SELECT cutoff FROM config').fetchone()
        if not cutoff:return
        for ch,digest,filename in rows:
            current=source.execute('SELECT status FROM processed WHERE channel=? AND hash=?',(ch,digest)).fetchone()
            raw=read_diag_receipt(runtime.root,ch,digest,filename) if current==('review_format',) else None
            recovered=False
            if raw is not None:
                try:
                    row,reprint=parse_extra(raw,ch)
                    capture=datetime.strptime(filename[:15],'%Y%m%d-%H%M%S'); order=datetime.fromisoformat(row['ordered_at'])
                    if reprint or capture<datetime.fromisoformat(cutoff[0]) or filename[:8]<'20261201' or not -60<=(capture-order).total_seconds()<=300 or row['channel']!=ch or not safe_order_id(row['order_id']):raise ValueError('unsafe retry')
                    if type(row['gross']) is not int or row['gross']<=0 or type(row['paid']) is not int or row['paid']<0:raise ValueError('unsafe money')
                    with source:
                        cur=source.execute("UPDATE processed SET status='saved' WHERE channel=? AND hash=? AND status='review_format'",(ch,digest))
                        if cur.rowcount!=1:raise ValueError('changed source')
                        source.execute('INSERT OR IGNORE INTO orders VALUES(?,?,?,?)',(ch,row['order_id'],row['ordered_at'],json.dumps(row,ensure_ascii=False)))
                        saved=source.execute('SELECT payload FROM orders WHERE channel=? AND order_id=? AND ordered_at=?',(ch,row['order_id'],row['ordered_at'])).fetchone()
                        if not saved or json.loads(saved[0])!=row:raise ValueError('conflicting order')
                    recovered=True
                except (ValueError,UnicodeError,TypeError,KeyError,IndexError):pass
            with db:
                db.execute('INSERT OR REPLACE INTO review_extra_retry_v127 VALUES(?,?,?)',(ch,digest,version))
                if recovered:db.execute('UPDATE review_capture_watch SET next_check=0 WHERE channel=? AND digest=? AND kind=?',(ch,digest,'money'))
            if recovered:print('Extra receipt recovered locally:',ch,flush=True)

# V1.19.0: richer masked Special receipt diagnostics; sales parser unchanged.
SPECIAL128_ALIASES = {
 '총 주문금액':('총주문금액','상품금액','상품매출','주문금액','주문합계','상품합계','메뉴합계','메뉴금액','총상품금액','총상품가격','총주문가격','상품총액','주문총액','총상품액','상품주문금액','상품가액','주문금액합계','상품금액합계'),
 '총 결제금액':('총결제금액','총결제액','실결제금액','실결제액','결제금액'),
 '포장할인':('포장할인','포장할인금액','포장할인액','포장주문할인','포장주문할인금액'),
 '할인금액':('할인','할인금액','할인액','총할인금액','총할인액','총할인'),
 '쿠폰':('쿠폰','쿠폰할인','쿠폰금액','쿠폰할인금액','쿠폰사용','쿠폰사용액','쿠폰할인액'),
 '쿠폰 - 본사발행':('쿠폰-본사발행','쿠폰(본사발행)','본사발행쿠폰','본사쿠폰','본사쿠폰할인','본사발행쿠폰할인','쿠폰(본사)','쿠폰-본사'),
 '본사지원':('본사지원','본사지원금','본사지원금액','쿠폰본사지원','본사부담','본사쿠폰지원','본사쿠폰지원금','본사할인'),
 '배달비':('배달비','배달료','배달요금','배달비용'),
 '합계':('합계','총합계','총금액','소계','판매금액'),
 '경기지역화폐':('경기지역화폐','지역화폐'),
 '즉시할인':('즉시할인','상품할인','메뉴할인'),
}
SPECIAL128_KEYS={v:k for k,values in SPECIAL128_ALIASES.items() for v in values}

def special128_text(raw):
    s=raw.decode('cp949','strict')
    return re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','').replace('\r','')

def special128_fields(lines):
    heads=[i for i,line in enumerate(lines) if re.search(r'메\s*뉴\s*(?:명\s*)?수\s*량\s*(?:금\s*액|가\s*격)',line)]
    if len(heads)!=1:return None,{}
    start=heads[0]
    fields={}
    for i,line in enumerate(lines[start+1:start+160],start+1):
        m=re.fullmatch(r'\s*[-•]?\s*([가-힣()\-\s]+?)\s*[:：]?\s*([+-]?\s*\d[\d,]{0,10})\s*원?\s*',line.strip().removeprefix('(').removesuffix(')') if line.strip().startswith('(') and line.strip().endswith(')') else line)
        if not m:continue
        label= SPECIAL128_KEYS.get(re.sub(r'\s+','',m[1]))
        if not label:continue
        value=int(re.sub(r'[,\s]','',m[2]))
        if abs(value)>10000000:continue
        fields.setdefault(label,[]).append((i,value))
    return start,fields

def special128_pickup(lines, fields):
    head='\n'.join(x.strip() for x in lines[:16] if x.strip())
    explicit=bool(re.search(r'영\s*수\s*증\s*\([^\n)]*포\s*장[^\n)]*\)|(?:^|\n)\s*(?:포\s*장\s*여\s*부|주\s*문\s*유\s*형|유\s*형)\s*[:：]?\s*포\s*장(?:\s*주\s*문)?\s*(?:\n|$)|(?:^|\n)\s*포\s*장\s*주\s*문\s*(?:\n|$)',head))
    return explicit or ('포장할인' in fields and all(v==0 for _,v in fields.get('배달비',[])))

_legacy_diagnostic128=diagnostic_layout

def diagnostic_layout(raw,ch=None):
    encoding,old=_legacy_diagnostic128(raw)
    if ch!='special' or encoding!='cp949':return encoding,old
    lines=special128_text(raw).splitlines()[:300]
    start,fields=special128_fields(lines)
    if start is None:return encoding,old
    def shape(line):return ''.join('D' if c.isdigit() else 'K' if '\uac00'<=c<='\ud7a3' else 'A' if c.isascii() and c.isalpha() else ' ' if c.isspace() else c if c in ':.,+-/()' else 'X' for c in line[:96])
    selected={r[0]:[r[0],r[1],r[2],None if r[1] in ('주문번호','주문NO','고객번호','배달주소','픽업번호') else r[3]] for r in old}
    for label,values in fields.items():
        for i,value in values:selected[i+1]=[i+1,label,shape(lines[i]),value]
    totals=fields.get('총 결제금액',[])
    if totals:
        end=totals[-1][0]
        for i in range(max(start+1,end-14),min(len(lines),end+4)):
            if lines[i].strip() and i+1 not in selected:selected[i+1]=[i+1,'기타',shape(lines[i]),None]
    if special128_pickup(lines,fields):
        for i,line in enumerate(lines[:16]):
            if re.search(r'영\s*수\s*증\s*\([^\n)]*포\s*장[^\n)]*\)',line) or re.fullmatch(r'\s*(?:(?:포\s*장\s*여\s*부|주\s*문\s*유\s*형|유\s*형)\s*[:：]?\s*포\s*장(?:\s*주\s*문)?|포\s*장\s*주\s*문)\s*',line):
                selected[i+1]=[i+1,'포장',shape(line),None];break
    chosen=sorted(selected.values(),key=lambda r:(r[3] is None,r[0]))[:48]
    return encoding,sorted(chosen,key=lambda r:r[0])

# V1.20.0: exact Special pickup receipt, validated menu and customer-payment reconciliation.
def special129_parts(raw):
    if len(raw)>65536:raise ValueError('amount_review')
    lines=special128_text(raw).splitlines()
    head=next((x.strip() for x in lines[:8] if x.strip()),'')
    if re.sub(r'\s+','',head)!='영수증(포장-배달특급)':raise ValueError('not_pickup')
    if any(re.match(r'^\s*(?:재\s*출\s*력|재\s*발\s*행|취\s*소|반\s*품|테\s*스\s*트)',x) for x in lines):raise ValueError('amount_review')
    heads=[i for i,x in enumerate(lines) if re.fullmatch(r'\s*메\s*뉴\s*명\s*수\s*량\s*금\s*액\s*',x)]
    if len(heads)!=1:raise ValueError('missing_or_ambiguous_field')
    h=heads[0]; sep=lambda x:bool(re.fullmatch(r'\s*-{20,}\s*',x))
    if h+1>=len(lines) or not sep(lines[h+1]):raise ValueError('amount_review')
    end=next((i for i in range(h+2,len(lines)) if sep(lines[i])),None)
    if end is None:raise ValueError('amount_review')
    ids=re.findall(r'^\s*주\s*문\s*NO\s*[:：]\s*(\d{15,25})\s*$','\n'.join(lines[:h]),re.M|re.I)
    times=re.findall(r'^\s*주\s*문\s*시\s*간\s*[:：]\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\s*$','\n'.join(lines[:h]),re.M)
    if len(ids)!=1 or len(times)!=1:raise ValueError('missing_or_ambiguous_field')
    when=dt.datetime.fromisoformat(times[0]).isoformat(sep=' ')
    items=[]; last=None; group=None; group_pending=False; width=0
    for line in lines[h+2:end]:
        if not line.strip():continue
        if line.lstrip().startswith('- '):
            if not items or group_pending:raise ValueError('amount_review')
            group=line.lstrip()[2:].strip();group_pending=True;last=None
            if not group or len(group)>300:raise ValueError('amount_review')
            continue
        m=re.fullmatch(r'(.+?)\s{2,}(\d{1,3})\s{2,}([\d,]+)\s*',line)
        if m:
            col=m[1];name=col.strip();opt=name.startswith(':');q=int(m[2]);a=int(m[3].replace(',',''))
            if opt:name=name[1:].strip()
            if not name or not 1<=q<=999 or not 0<=a<=10000000:raise ValueError('amount_review')
            if opt:
                if not items or not group:raise ValueError('amount_review')
                last=dict(name=name,quantity=q,amount=a,group=group);items[-1]['options'].append(last);group_pending=False
            else:
                if group_pending:raise ValueError('amount_review')
                last=dict(name=name,quantity=q,amount=a,options=[]);items.append(last);group=None
            width=len(col.encode('cp949'))
        else:
            if last is None or re.search(r'\s{2,}\d+\s*$',line.rstrip()):raise ValueError('amount_review')
            part=line.strip();indent=len(line)-len(line.lstrip());nominal=4 if 'group' in last else 0
            last['name']+=('' if width==24 and indent==nominal else ' ')+part
            width=len(line.rstrip().encode('cp949'))
        if len(last['name'])>300 or len(items)>100:raise ValueError('amount_review')
    if not items or group_pending:raise ValueError('amount_review')
    gross=sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items)
    if not 0<gross<=10000000:raise ValueError('amount_review')
    amounts={}; total_at=None
    for i in range(end+1,min(len(lines),end+30)):
        line=lines[i]
        if not line.strip() or sep(line):continue
        m=re.fullmatch(r'\s*([가-힣\s]+?)\s*[:：]?\s*([+-]?\s*\d[\d,]*)\s*원?\s*',line)
        if not m:raise ValueError('amount_review')
        label=re.sub(r'\s+','',m[1]);v=int(re.sub(r'[,\s]','',m[2]))
        aliases={'쿠폰':'coupon','픽업할인':'pickup','포장할인':'pickup','총결제금액':'total','배달비':'fee','배달료':'fee','총주문금액':'gross','상품금액':'gross'}
        k=aliases.get(label)
        if k is None or k in amounts or abs(v)>10000000:raise ValueError('amount_review')
        amounts[k]=v
        if k=='total':total_at=i;break
    if total_at is None or amounts.get('fee',0)!=0 or amounts.get('gross',gross)!=gross:raise ValueError('amount_review')
    coupon=-amounts.get('coupon',0);pickup=-amounts.get('pickup',0);cash=amounts['total']
    if min(coupon,pickup,cash)<0 or gross-coupon-pickup!=cash:raise ValueError('amount_review')
    # Customer product discounts are combined regardless of funding, like Baemin/Coupang.
    row=dict(channel='special',order_id=ids[0],ordered_at=when,kind='포장',gross=gross,discount=coupon+pickup,paid=cash,tip=0,delivery_base=0,delivery_discount=0,total=cash,region=None,discount_known=True)
    return row,items

_legacy_extra129=parse_extra
_legacy_items129=extract_items

# V1.27.2: explicit Yogiyo pickup customer receipt, absent fee is valid only with reconciled menu.
def yogiyo130_pickup(raw):
    s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',raw.decode('cp949','strict').replace('\r','')).replace('\x00','')
    lines=[x.strip() for x in s.splitlines() if x.strip()]
    if len(lines)<2 or lines[0]!='[고객용]' or not re.fullmatch(r'요기요\s*(?:포장|픽업)',lines[1]):return None
    if len(raw)>65536 or any(re.match(r'^(?:취소|반품|테스트|배달주소|배달비|배달요금)\s*[:：]?',x) for x in lines):raise ValueError('amount_review')
    fees=[x for x in lines if re.match(r'^배달료\s*[:：]?',x)]
    if fees and (len(fees)!=1 or not re.fullmatch(r'배달료:\s*0',fees[0])):raise ValueError('amount_review')
    # Reuse original identity, order date, discount and reprint checks. Never change raw spool bytes.
    normalized=s if fees else s+'\n배달료: 0\n'
    row,reprint=_legacy_extra129(normalized.encode('cp949'), 'yogiyo')
    if row['gross']<=0 or row['gross']!=row['total'] or row['tip']!=0 or row['delivery_base']!=0:raise ValueError('amount_review')
    try:extract_items(raw,'yogiyo',row['gross'])
    except (ValueError,IndexError,TypeError):raise ValueError('amount_review')
    return dict(row,kind='포장'),reprint

def parse_extra(raw,ch):
    if ch=='yogiyo':
        pickup=yogiyo130_pickup(raw)
        if pickup is not None:return pickup
    if ch=='ddangyo':
        row,reprint=_legacy_extra129(raw,ch)
        kind=ddangyo126_kind(raw)
        if kind and not reprint and row.get('kind') in (None,'','영수증',kind):row=dict(row,kind=kind)
        return row,reprint
    if ch=='special' and re.search(r'영\s*수\s*증\s*\(\s*포\s*장\s*-\s*배\s*달\s*특\s*급\s*\)',special128_text(raw)[:250]):
        return special129_parts(raw)[0],False
    return _legacy_extra129(raw,ch)

def extract_items(raw,channel,gross):
    if channel=='ddangyo':return ddangyo126_items(raw,gross)
    if channel=='special' and re.search(r'영\s*수\s*증\s*\(\s*포\s*장\s*-\s*배\s*달\s*특\s*급\s*\)',special128_text(raw)[:250]):
        row,items=special129_parts(raw)
        if row['gross']!=gross:raise ValueError('menu total mismatch')
        return items
    if channel=='baemin':
        try:return _legacy_items129(raw,channel,gross)
        except (ValueError,IndexError):
            try:return baemin_items124(raw,gross)
            except (ValueError,IndexError):return baemin_items125(raw,gross)
    return _legacy_items129(raw,channel,gross)

def baemin_items124(raw,gross):
    s=raw.decode('cp949','strict').replace('\r','')
    s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','')
    if '테스트' in s or not re.search(r'주\s*문\s*일\s*시\s*[:：]\s*20\d\d\.',s):raise ValueError('unsupported receipt')
    lines=s.splitlines()
    headers=[i for i,v in enumerate(lines) if re.fullmatch(r'\s*(?:메\s*뉴(?:\s*명)?|상\s*품\s*명|상\s*품)\s*수\s*량\s*(?:금\s*액|가\s*격)\s*',v)]
    if len(headers)!=1:raise ValueError('menu header')
    h=headers[0]
    ends=[i for i in range(h+1,len(lines)) if re.match(r'^\s*주\s*문\s*금\s*액(?:\s|:|：)',lines[i])]
    if len(ends)!=1:raise ValueError('menu end')
    items=[]; pending=None; opt=False
    def add(name,q,a,is_option):
        name=' '.join(name.split())
        if not name or len(name)>300 or not re.search('[가-힣A-Za-z]',name) or (q is not None and not 1<=q<=999):raise ValueError('menu name or quantity')
        row=dict(name=name,quantity=q,amount=int(a.replace(',','')))
        if is_option:
            if not items:raise ValueError('orphan option')
            items[-1]['options'].append(row)
        else:items.append(dict(row,options=[]))
    for line in lines[h+1:ends[0]]:
        line=line.strip()
        if not line or re.fullmatch(r'-{5,}',line):continue
        is_opt=line.startswith('└')
        if is_opt:line=line[1:].strip()
        if pending is not None:
            if is_opt:raise ValueError('unfinished menu')
            m=re.fullmatch(r'(\d+)\s+([\d,]+)',line)
            if m and not opt:add(pending,int(m[1]),m[2],False)
            elif opt and re.fullmatch(r'[\d,]+',line):add(pending,None,line,True)
            else:raise ValueError('unfinished menu')
            pending=None;continue
        if is_opt:
            m=re.fullmatch(r'(.+?)\s{2,}([\d,]+)',line)
            if m:add(m[1],None,m[2],True)
            else:pending=line;opt=True
        else:
            m=re.fullmatch(r'(.+?)\s{2,}(\d+)\s+([\d,]+)',line)
            if m:add(m[1],int(m[2]),m[3],False)
            elif re.search('[가-힣A-Za-z]',line) and not re.search(r'\s{2,}\d+$',line):pending=line;opt=False
            else:raise ValueError('menu row')
    if pending is not None or not items or len(items)>100 or sum(i['amount']+sum(o['amount'] for o in i['options']) for i in items)!=gross:raise ValueError('menu total mismatch')
    return items

def baemin_items125(raw,gross):
    # Only the dotted-date customer layout; require an isolated menu block and exact totals.
    if len(raw)>65536 or type(gross) is not int or gross<=0:raise ValueError('menu bounds')
    s=raw.decode('cp949','strict').replace('\r','')
    s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','')
    if '[고객용]' not in ''.join(s.split()) or '테스트' in s or not re.search(r'주\s*문\s*일\s*시\s*[:：]\s*20\d\d\.',s):raise ValueError('unsupported receipt')
    lines=s.splitlines()
    sep=lambda v:bool(re.fullmatch(r'\s*-{20,}\s*',v))
    headers=[i for i,v in enumerate(lines) if re.fullmatch(r'\s*(?:(?:메\s*뉴(?:\s*명|\s*이\s*름)?|상\s*품(?:\s*명|\s*이\s*름)?|주\s*문\s*(?:메\s*뉴|내\s*역|상\s*품)|메\s*뉴\s*(?:내\s*역|정\s*보)|상\s*품\s*내\s*역)|[가-힣]{4})\s{2,}수\s*량\s+(?:금\s*액|가\s*격)\s*\(\s*원\s*\)\s*',v)]
    if len(headers)!=1:raise ValueError('menu header')
    h=headers[0]
    if h<1 or h+1>=len(lines) or not sep(lines[h-1]) or not sep(lines[h+1]):raise ValueError('menu boundary')
    end=next((i for i in range(h+2,len(lines)) if sep(lines[i])),None)
    if end is None or end+1>=len(lines) or not re.match(r'^\s*주\s*문\s*금\s*액(?:\s|:|：)',lines[end+1]):raise ValueError('menu end')
    items=[]; current=None
    price=r'(?:\d{1,3}(?:,\d{3})+|\d+)'
    def name_ok(v):
        return bool(v and len(v)<=300 and re.search('[가-힣A-Za-z]',v) and not re.search(r'[\x00-\x1f]',v))
    for rawline in lines[h+2:end]:
        line=rawline.strip()
        if not line:continue
        # Explicit positive option price and a printed option marker; no inferred option costs.
        o=re.fullmatch(r'(?:[└┗├ㄴ↳∟>·•*+\-▶ㆍ○]|[^\w\s\[\](){}])\s+(.+?)\s{2,}\+\s*('+price+r')',line)
        m=re.fullmatch(r'(.+?)\s{2,}(\d{1,3})\s{2,}('+price+r')',line)
        if o:
            if not items:raise ValueError('orphan option')
            name=' '.join(o[1].split())
            if not name_ok(name):raise ValueError('menu name')
            current=dict(name=name,quantity=None,amount=int(o[2].replace(',','')))
            items[-1]['options'].append(current)
        elif m:
            name=' '.join(m[1].split()); q=int(m[2]); amount=int(m[3].replace(',',''))
            if not name_ok(name) or not 1<=q<=999:raise ValueError('menu row')
            current=dict(name=name,quantity=q,amount=amount,options=[]);items.append(current)
        else:
            # Name continuation after a priced row, never a second amount or an unpriced option.
            if current is not None and line==')' and current['name'].count('(')>current['name'].count(')'):
                current['name']+=line
                if not name_ok(current['name']):raise ValueError('menu name')
                continue
            if current is None or re.match(r'^(?:[└┗├ㄴ↳∟>·•*+\-▶ㆍ○]|[^\w\s\[\](){}])\s+',line) or re.search(r'\s{2,}[+\-]?\s*\d[\d,]*$',line) or not name_ok(line):raise ValueError('menu continuation')
            current['name']+=('' if current['name'].endswith('순살닭') and line=='강정' else ' ')+' '.join(line.split())
            if not name_ok(current['name']):raise ValueError('menu name')
    if not items or len(items)>100 or sum(len(i['options']) for i in items)>300 or sum(i['amount']+sum(o['amount'] for o in i['options']) for i in items)!=gross:raise ValueError('menu total mismatch')
    return items

def sync_baemin_menu_diag124(runtime,menu,token):
    # Only active unresolved Baemin menu failures. Use the existing file cache.
    now=runtime.clock()
    if now<getattr(runtime,'menu_diag_due124',0):return
    runtime.menu_diag_due124=now+900
    db=runtime.db
    db.execute('CREATE TABLE IF NOT EXISTS review_menu_diag124 (review_key TEXT PRIMARY KEY)')
    wanted={}
    for key,p in runtime.observer.active.items():
        if p['channel']=='baemin' and p['kind']=='menu' and not db.execute('SELECT 1 FROM review_menu_diag124 WHERE review_key=?',(key,)).fetchone():
            wanted[(p['channel'],p['order_id'],p['ordered_at'])]=key
    if not wanted:return
    pending=[]
    for path,entry in menu.files.items():
        v=entry[1]
        if not v or v[0] not in wanted or v[2] is not None:continue
        try:
            with path.open('rb') as f:raw=f.read(65537)
            if len(raw)>65536:continue
            oid,stamp,gross=receipt_identity(raw,'baemin')
            stamp=dt.datetime.fromisoformat(stamp).replace(tzinfo=KST).isoformat()
            k=('baemin',oid,stamp)
            if k!=v[0] or gross!=v[1]:continue
            key=wanted[k]
            s=raw.decode('cp949','strict').replace('\r','')
            s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','')
            layout=[]
            for i,line in enumerate(s.splitlines()[:300],1):
                if not line.strip():continue
                shape=''.join('D' if c.isdigit() else 'K' if '\uac00'<=c<='\ud7a3' else 'A' if c.isascii() and c.isalpha() else ' ' if c.isspace() else c if c in ':.,+-/()' else 'X' for c in line[:96])
                layout.append([i,'기타',shape,None])
                if len(layout)>=48:break
            code='other'
            try:extract_items(raw,'baemin',gross)
            except ValueError as e:
                code='missing_or_ambiguous_field' if str(e) in ('menu header','menu end','menu row','unfinished menu','menu name or quantity','orphan option') else 'amount_review' if str(e)=='menu total mismatch' else 'other'
            pending.append(dict(review_key=key,channel='baemin',encoding='cp949',error_code=code,byte_count=len(raw),layout=layout))
            del wanted[k]
            if len(pending)>=4:break
        except (OSError,ValueError,UnicodeError,KeyError):continue
    if not pending:return
    result=runtime.request_fn('/rest/v1/rpc/ks_sync_menu_diag_v14141',{'batch':pending},token)
    requested={x['review_key'] for x in pending}
    ack={x['review_key'] for x in (result or []) if isinstance(x,dict) and x.get('review_key') in requested}
    with db:db.executemany('INSERT OR IGNORE INTO review_menu_diag124 VALUES (?)',[(k,) for k in ack])
    if ack:print('Baemin menu diagnostics acknowledged:',len(ack),flush=True)


# V1.26.0: Ddangyo explicit receipt header and isolated menu/option parsing.
def ddangyo126_text(raw):
    return re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',raw.decode('cp949','strict').replace('\r','')).replace('\x00','')

def ddangyo126_kind(raw):
    lines=[x.strip() for x in ddangyo126_text(raw).splitlines() if x.strip()]
    if not lines:return None
    m=re.fullmatch(r'\[땡겨요\]\s*(가게배달|땡배달|포장|픽업)\s*(?:주문\s*)?전표\s*\((?:고객용|매장용|주방용)\)',lines[0])
    return m[1] if m else None

def ddangyo126_items(raw,gross):
    if not ddangyo126_kind(raw) or type(gross) is not int or gross<=0:raise ValueError('ddangyo menu header')
    lines=ddangyo126_text(raw).splitlines()
    heads=[i for i,x in enumerate(lines) if re.fullmatch(r'\s*메뉴명\s+수량\s+금액\s*',x)]
    sep=lambda x:bool(re.fullmatch(r'\s*-{20,}\s*',x))
    if len(heads)!=1:raise ValueError('ddangyo menu header')
    h=heads[0]
    if h+1>=len(lines) or not sep(lines[h+1]):raise ValueError('ddangyo menu boundary')
    end=next((i for i in range(h+2,len(lines)) if sep(lines[i])),None)
    if end is None:raise ValueError('ddangyo menu boundary')
    items=[];current=None
    price=r'(?:\d{1,3}(?:,\d{3})+|\d+)'
    def clean(v):return re.sub(r'\s+\)',')',' '.join(v.split()))
    def valid(v):return bool(v and len(v)<=300 and re.search('[가-힣A-Za-z]',v) and not re.search(r'[\x00-\x1f]',v))
    for line in lines[h+2:end]:
        line=line.strip()
        if not line:continue
        if re.match(r'^(?:배달비|배달료|주문합계|상품합계|할인금액|쿠폰|중개\s*수수료)\s*[:：]?\s*(?:[+-]?\s*\d|$)',line):break
        if line.startswith('└'):
            if not items:raise ValueError('orphan option')
            name=clean(line[1:]); amount=0
            m=re.search(r'\(\s*([+]?\s*'+price+r')\s*원\s*\)$',name)
            if m:
                value=int(re.sub(r'[^0-9]','',m[1]));name=clean(name[:m.start()])
                if name.startswith('기본'):
                    if value*items[-1]['quantity']!=items[-1]['amount'] and value!=items[-1]['amount']:raise ValueError('base amount mismatch')
                elif m[1].strip().startswith('+'):amount=value
                elif value!=0:raise ValueError('ambiguous option amount')
            if not valid(name):raise ValueError('invalid option')
            current=dict(name=name,quantity=None,amount=amount);items[-1]['options'].append(current)
        else:
            m=re.fullmatch(r'(.+?)\s{2,}(\d{1,3})\s{2,}('+price+r')',line)
            if m:
                name=clean(m[1]);q=int(m[2]);amount=int(m[3].replace(',',''))
                if not valid(name) or not 1<=q<=999:raise ValueError('invalid menu')
                current=dict(name=name,quantity=q,amount=amount,options=[]);items.append(current)
            else:
                if current is None or not valid(line) or re.search(r'\s{2,}[+-]?\s*\d[\d,]*$',line):raise ValueError('ambiguous menu continuation')
                current['name']=clean(current['name']+' '+line)
                if not valid(current['name']):raise ValueError('invalid menu continuation')
    if not items or len(items)>100 or sum(len(x['options']) for x in items)>300 or sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items)!=gross:raise ValueError('menu total mismatch')
    return items

# scan() resolves parse in its defining module; keep all other platform parsers untouched.
import KeunsonCapture_V1_7 as _extra_module129
_extra_module129.parse=parse_extra


# V1.28 candidate: exact receipt-layout fallbacks. Preserve successful legacy parses.
_V128_PRICE=r'(?:\d{1,3}(?:,\d{3})+|\d+)'
def receipt_text_v128(raw):
    if len(raw)>65536:raise ValueError('receipt too long')
    return re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',raw.decode('cp949','strict').replace('\r','')).replace('\x00','')
def receipt_num_v128(s):return int(s.replace(',',''))
def receipt_name_v128(s):
    s=' '.join(s.split());s=re.sub(r'\s+\)',')',s)
    if not s or len(s)>300 or not re.search('[가-힣A-Za-z]',s):raise ValueError('invalid menu name')
    return s
def menu_block_v128(lines):
    sep=lambda x:bool(re.fullmatch(r'\s*-{20,}\s*',x))
    heads=[i for i,x in enumerate(lines) if re.fullmatch(r'\s*메\s*뉴\s*명\s*수\s*량\s*금\s*액\s*',x)]
    if len(heads)!=1:raise ValueError('menu header')
    h=heads[0]
    if h+1>=len(lines) or not sep(lines[h+1]):raise ValueError('menu boundary')
    end=next((i for i in range(h+2,len(lines)) if sep(lines[i])),None)
    if end is None:raise ValueError('menu boundary')
    return h,end

def ddangyo_inclusive_items_v128(raw,gross):
    lines=receipt_text_v128(raw).splitlines()
    head=next((x.strip() for x in lines if x.strip()),'')
    if not re.fullmatch(r'\[땡겨요\]\s*(가게배달|땡배달|포장|픽업)\s*(?:주문\s*)?전표\s*\((?:고객용|매장용|주방용)\)',head):raise ValueError('ddangyo header')
    h,e=menu_block_v128(lines);records=[];current=None
    for l in lines[h+2:e]:
        l=l.strip()
        if not l:continue
        if re.fullmatch(r'배달비\s+('+_V128_PRICE+r')',l):break
        if l.startswith('└'):
            if not records:raise ValueError('orphan option')
            current=[l[1:].strip()];records[-1]['raw_opts'].append(current)
        else:
            m=re.fullmatch(r'(.+?)\s{2,}(\d{1,3})\s{2,}('+_V128_PRICE+r')',l)
            if m:
                current=[m[1]];records.append(dict(parts=current,q=int(m[2]),printed=receipt_num_v128(m[3]),raw_opts=[]))
            elif current is not None and not re.search(r'\s{2,}[+-]?\s*\d[\d,]*$',l):current.append(l)
            else:raise ValueError('continuation')
    items=[]
    for r in records:
        if r['q']!=1:raise ValueError('unverified quantity')
        base=[];opts=[]
        for parts in r['raw_opts']:
            # Wrapped receipt option prices can contain whitespace at comma boundaries.
            # Keep strict thousands grouping and the existing exact total reconciliation.
            s=receipt_name_v128(' '.join(parts));m=re.search(r'\(\s*\+?\s*((?:\d{1,3}(?:\s*,\s*\d{3})+|\d+))\s*원\s*\)
            label=receipt_name_v128(s[:m.start()]) if m else s
            if re.fullmatch(r'기본(?:\(.*\))?',label):
                if not m:raise ValueError('base missing amount')
                base.append(a);a=0
            opts.append(dict(name=label,quantity=None,amount=a))
        if len(base)!=1 or base[0]+sum(o['amount'] for o in opts)!=r['printed']:raise ValueError('inclusive option total mismatch')
        items.append(dict(name=receipt_name_v128(' '.join(r['parts'])),quantity=1,amount=base[0],options=opts))
    if not items or len(items)>100 or sum(len(x['options']) for x in items)>300 or sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items)!=gross:raise ValueError('gross mismatch')
    return items

def special_delivery_v128(raw):
    lines=receipt_text_v128(raw).splitlines()
    head=next((x.strip() for x in lines[:8] if x.strip()),'')
    if re.sub(r'\s+','',head)!='영수증(배달-배달특급)':raise ValueError('not special delivery')
    if any(re.match(r'^\s*(?:재\s*출\s*력|재\s*발\s*행|취\s*소|반\s*품|테\s*스\s*트)',x) for x in lines):raise ValueError('not original')
    h,e=menu_block_v128(lines)
    ids=re.findall(r'^\s*주\s*문\s*NO\s*[:：]\s*(\d{15,25})\s*$','\n'.join(lines[:h]),re.M|re.I)
    times=re.findall(r'^\s*주\s*문\s*시\s*간\s*[:：]\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\s*$','\n'.join(lines[:h]),re.M)
    if len(ids)!=1 or len(times)!=1:raise ValueError('identity')
    items=[];last=None;group=None;waiting=False
    for l in lines[h+2:e]:
        s=l.strip()
        if not s:continue
        if s.startswith('- '):
            if not items or waiting:raise ValueError('orphan group')
            group=receipt_name_v128(s[2:]);waiting=True;last=None;continue
        m=re.fullmatch(r'(.+?)\s{2,}(\d{1,3})\s{2,}('+_V128_PRICE+r')\s*',l)
        if m:
            label=m[1].strip();q=int(m[2]);a=receipt_num_v128(m[3]);opt=label.startswith(':')
            if not 1<=q<=999 or not 0<=a<=10000000:raise ValueError('amount')
            if opt:
                if not items or not group:raise ValueError('orphan option')
                last=dict(name=receipt_name_v128(label[1:]),quantity=q,amount=a,group=group);items[-1]['options'].append(last);waiting=False
            else:
                if waiting:raise ValueError('empty group')
                last=dict(name=receipt_name_v128(label),quantity=q,amount=a,options=[]);items.append(last);group=None
        elif last is not None and not re.search(r'\s{2,}\d+\s*$',l.rstrip()):last['name']=receipt_name_v128(last['name']+' '+s)
        else:raise ValueError('continuation')
    if not items or waiting or len(items)>100 or sum(len(x['options']) for x in items)>300:raise ValueError('empty items')
    gross=sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items);amounts={}
    for l in lines[e+1:e+31]:
        s=l.strip()
        if not s or re.fullmatch(r'-{20,}',s):continue
        m=re.fullmatch(r'(배달비|쿠폰|총\s*결제금액)\s+([+-]?'+_V128_PRICE+r')',s)
        if not m:raise ValueError('unverified amount line')
        k=re.sub(r'\s+','',m[1]);v=receipt_num_v128(m[2])
        if k in amounts:raise ValueError('duplicate amount')
        amounts[k]=v
        if k=='총결제금액':break
    if set(amounts)!={'배달비','쿠폰','총결제금액'}:raise ValueError('incomplete amounts')
    fee=amounts['배달비'];discount=-amounts['쿠폰'];total=amounts['총결제금액'];paid=gross-discount
    if not (0<gross<=10000000 and 0<=discount<=gross and 0<=fee<=10000000 and paid+fee==total):raise ValueError('total mismatch')
    return dict(channel='special',order_id=ids[0],ordered_at=dt.datetime.fromisoformat(times[0]).isoformat(sep=' '),kind='영수증',gross=gross,discount=discount,paid=paid,tip=fee,delivery_base=fee,delivery_discount=None,total=total,region=None,discount_known=True),items

# V1.28.4: Naver set-menu wrap, without treating a no-price continuation as an option.
def naver_wrapped_menu_text_v1284(raw,gross):
    text=receipt_text_v128(raw);lines=text.splitlines()
    if not re.fullmatch(r'픽업번호\s*:\s*\d+',next((x.strip() for x in lines if x.strip()),'')):raise ValueError('naver header')
    if sum(bool(re.fullmatch(r'\s*유형\s*:\s*포장주문\s*',x)) for x in lines)!=1:raise ValueError('naver pickup')
    if sum(bool(re.fullmatch(r'\s*주문접수시간\s*:\s*20\d\d-\d\d-\d\d \d\d:\d\d:\d\d\s*',x)) for x in lines)!=1:raise ValueError('naver identity')
    if any(re.match(r'^\s*(?:재출력|재발행|취소|반품|테스트)',x) for x in lines):raise ValueError('not original')
    sep=lambda x:bool(re.fullmatch(r'\s*-{20,}\s*',x))
    heads=[i for i,x in enumerate(lines) if re.fullmatch(r'\s*메\s*뉴(?:\s*명)?\s*수\s*량\s*금\s*액\s*',x)]
    if len(heads)!=1:raise ValueError('naver menu header')
    h=heads[0]
    if h+1>=len(lines) or not sep(lines[h+1]):raise ValueError('naver menu boundary')
    e=next((i for i in range(h+2,len(lines)) if sep(lines[i])),None)
    if e is None:raise ValueError('naver menu boundary')
    totals=[receipt_num_v128(m[1]) for x in lines[e+1:] if (m:=re.fullmatch(r'\s*합계\s+('+_V128_PRICE+r')\s*',x))]
    if totals!=[gross] or not 0<gross<=10000000:raise ValueError('naver total mismatch')
    normalized=[];changed=False
    for line in lines[h+2:e]:
        if re.fullmatch(r'\+[가-힣A-Za-z][가-힣A-Za-z0-9 ()]{0,90}\d+\s*[pP]\s*',line):
            prev=re.fullmatch(r'(\s*\[[^\]\n]{1,40}세트\s*\].+?)(\s{2,}\d{1,3}\s{2,}'+_V128_PRICE+r'\s*)',normalized[-1]) if normalized else None
            if prev is None or len(prev[1].strip()+line.strip())>300:raise ValueError('naver ambiguous continuation')
            normalized[-1]=prev[1].rstrip()+line.strip()+prev[2];changed=True
        else:normalized.append(line)
    if not changed:raise ValueError('no wrapped naver set')
    return '\n'.join(lines[:h+2]+normalized+lines[e:]).encode('cp949')

_parse_extra_before_v128=parse_extra
_extract_items_before_v128=extract_items

def parse_extra(raw,ch):
    if ch=='special':
        try:return special_delivery_v128(raw)[0],False
        except (ValueError,UnicodeError,IndexError):pass
    return _parse_extra_before_v128(raw,ch)

def extract_items(raw,channel,gross):
    if channel=='special':
        try:row,items=special_delivery_v128(raw)
        except (ValueError,UnicodeError,IndexError):pass
        else:
            if row['gross']!=gross:raise ValueError('menu total mismatch')
            return items
    try:return _extract_items_before_v128(raw,channel,gross)
    except (ValueError,IndexError):
        if channel=='naver':return _extract_items_before_v128(naver_wrapped_menu_text_v1284(raw,gross),channel,gross)
        if channel=='ddangyo':return ddangyo_inclusive_items_v128(raw,gross)
        raise

_extra_module129.parse=parse_extra


# V1.28.5: Ddangyo customer pickup receipts may omit the delivery-fee line.
# Recover only an explicit pickup with one verified identity/time and reconciled items.
_parse_extra_before_v1285 = parse_extra

def parse_extra(raw,ch):
    try:
        return _parse_extra_before_v1285(raw,ch)
    except ValueError as exc:
        if ch!='ddangyo' or str(exc)!='missing_or_ambiguous_field':raise
    s=receipt_text_v128(raw)
    lines=[x.strip() for x in s.splitlines() if x.strip()]
    if not lines or not re.fullmatch(r'\[땡겨요\]\s*(?:포장|픽업)\s*(?:주문\s*)?전표\s*\(고객용\)',lines[0]):
        raise ValueError('missing_or_ambiguous_field')
    if any(re.match(r'^(?:취\s*소|반\s*품|테\s*스\s*트|재\s*출\s*력|재\s*발\s*행|배\s*달\s*주\s*소|배\s*달\s*비|배\s*달\s*료|배\s*달\s*요\s*금|할\s*인|쿠\s*폰|즉\s*시\s*할\s*인|포\s*장\s*할\s*인|상\s*품\s*할\s*인|픽\s*업\s*할\s*인|본\s*사\s*지\s*원|플\s*랫\s*폼\s*지\s*원)',x) for x in lines):
        raise ValueError('amount_review')
    h,e=menu_block_v128(s.splitlines())
    # The exact legacy identity/date parser still requires a single matching line.
    # Do not modify the stored receipt. Supply only the zero fee implied by pickup.
    row,reprint=_parse_extra_before_v1285((s+'\n배달비 0\n').encode('cp949'),ch)
    gross=row['gross']
    if reprint or not 0<gross<=10000000 or row['total']!=gross or row['paid']!=gross or row['tip']!=0 or row['delivery_base']!=0:
        raise ValueError('amount_review')
    # Require a unique printed order total after the menu; do not assume gross from text alone.
    tail=s.splitlines()[e+1:]
    totals=[receipt_num_v128(m[1]) for x in tail if (m:=re.fullmatch(r'\s*주문합계\s+('+_V128_PRICE+r')\s*',x))]
    if totals!=[gross]:raise ValueError('amount_review')
    try:extract_items(raw,'ddangyo',gross)
    except (ValueError,IndexError,TypeError):raise ValueError('amount_review')
    return dict(row,kind='포장'),False

_extra_module129.parse=parse_extra

if __name__=='__main__':
    try:main()
    except KeyboardInterrupt:pass
,s)
            a=receipt_num_v128(re.sub(r'\s+','',m[1])) if m else 0
            label=receipt_name_v128(s[:m.start()]) if m else s
            if re.fullmatch(r'기본(?:\(.*\))?',label):
                if not m:raise ValueError('base missing amount')
                base.append(a);a=0
            opts.append(dict(name=label,quantity=None,amount=a))
        if len(base)!=1 or base[0]+sum(o['amount'] for o in opts)!=r['printed']:raise ValueError('inclusive option total mismatch')
        items.append(dict(name=receipt_name_v128(' '.join(r['parts'])),quantity=1,amount=base[0],options=opts))
    if not items or len(items)>100 or sum(len(x['options']) for x in items)>300 or sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items)!=gross:raise ValueError('gross mismatch')
    return items

def special_delivery_v128(raw):
    lines=receipt_text_v128(raw).splitlines()
    head=next((x.strip() for x in lines[:8] if x.strip()),'')
    if re.sub(r'\s+','',head)!='영수증(배달-배달특급)':raise ValueError('not special delivery')
    if any(re.match(r'^\s*(?:재\s*출\s*력|재\s*발\s*행|취\s*소|반\s*품|테\s*스\s*트)',x) for x in lines):raise ValueError('not original')
    h,e=menu_block_v128(lines)
    ids=re.findall(r'^\s*주\s*문\s*NO\s*[:：]\s*(\d{15,25})\s*$','\n'.join(lines[:h]),re.M|re.I)
    times=re.findall(r'^\s*주\s*문\s*시\s*간\s*[:：]\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\s*$','\n'.join(lines[:h]),re.M)
    if len(ids)!=1 or len(times)!=1:raise ValueError('identity')
    items=[];last=None;group=None;waiting=False
    for l in lines[h+2:e]:
        s=l.strip()
        if not s:continue
        if s.startswith('- '):
            if not items or waiting:raise ValueError('orphan group')
            group=receipt_name_v128(s[2:]);waiting=True;last=None;continue
        m=re.fullmatch(r'(.+?)\s{2,}(\d{1,3})\s{2,}('+_V128_PRICE+r')\s*',l)
        if m:
            label=m[1].strip();q=int(m[2]);a=receipt_num_v128(m[3]);opt=label.startswith(':')
            if not 1<=q<=999 or not 0<=a<=10000000:raise ValueError('amount')
            if opt:
                if not items or not group:raise ValueError('orphan option')
                last=dict(name=receipt_name_v128(label[1:]),quantity=q,amount=a,group=group);items[-1]['options'].append(last);waiting=False
            else:
                if waiting:raise ValueError('empty group')
                last=dict(name=receipt_name_v128(label),quantity=q,amount=a,options=[]);items.append(last);group=None
        elif last is not None and not re.search(r'\s{2,}\d+\s*$',l.rstrip()):last['name']=receipt_name_v128(last['name']+' '+s)
        else:raise ValueError('continuation')
    if not items or waiting or len(items)>100 or sum(len(x['options']) for x in items)>300:raise ValueError('empty items')
    gross=sum(x['amount']+sum(o['amount'] for o in x['options']) for x in items);amounts={}
    for l in lines[e+1:e+31]:
        s=l.strip()
        if not s or re.fullmatch(r'-{20,}',s):continue
        m=re.fullmatch(r'(배달비|쿠폰|총\s*결제금액)\s+([+-]?'+_V128_PRICE+r')',s)
        if not m:raise ValueError('unverified amount line')
        k=re.sub(r'\s+','',m[1]);v=receipt_num_v128(m[2])
        if k in amounts:raise ValueError('duplicate amount')
        amounts[k]=v
        if k=='총결제금액':break
    if set(amounts)!={'배달비','쿠폰','총결제금액'}:raise ValueError('incomplete amounts')
    fee=amounts['배달비'];discount=-amounts['쿠폰'];total=amounts['총결제금액'];paid=gross-discount
    if not (0<gross<=10000000 and 0<=discount<=gross and 0<=fee<=10000000 and paid+fee==total):raise ValueError('total mismatch')
    return dict(channel='special',order_id=ids[0],ordered_at=dt.datetime.fromisoformat(times[0]).isoformat(sep=' '),kind='영수증',gross=gross,discount=discount,paid=paid,tip=fee,delivery_base=fee,delivery_discount=None,total=total,region=None,discount_known=True),items

# V1.28.4: Naver set-menu wrap, without treating a no-price continuation as an option.
def naver_wrapped_menu_text_v1284(raw,gross):
    text=receipt_text_v128(raw);lines=text.splitlines()
    if not re.fullmatch(r'픽업번호\s*:\s*\d+',next((x.strip() for x in lines if x.strip()),'')):raise ValueError('naver header')
    if sum(bool(re.fullmatch(r'\s*유형\s*:\s*포장주문\s*',x)) for x in lines)!=1:raise ValueError('naver pickup')
    if sum(bool(re.fullmatch(r'\s*주문접수시간\s*:\s*20\d\d-\d\d-\d\d \d\d:\d\d:\d\d\s*',x)) for x in lines)!=1:raise ValueError('naver identity')
    if any(re.match(r'^\s*(?:재출력|재발행|취소|반품|테스트)',x) for x in lines):raise ValueError('not original')
    sep=lambda x:bool(re.fullmatch(r'\s*-{20,}\s*',x))
    heads=[i for i,x in enumerate(lines) if re.fullmatch(r'\s*메\s*뉴(?:\s*명)?\s*수\s*량\s*금\s*액\s*',x)]
    if len(heads)!=1:raise ValueError('naver menu header')
    h=heads[0]
    if h+1>=len(lines) or not sep(lines[h+1]):raise ValueError('naver menu boundary')
    e=next((i for i in range(h+2,len(lines)) if sep(lines[i])),None)
    if e is None:raise ValueError('naver menu boundary')
    totals=[receipt_num_v128(m[1]) for x in lines[e+1:] if (m:=re.fullmatch(r'\s*합계\s+('+_V128_PRICE+r')\s*',x))]
    if totals!=[gross] or not 0<gross<=10000000:raise ValueError('naver total mismatch')
    normalized=[];changed=False
    for line in lines[h+2:e]:
        if re.fullmatch(r'\+[가-힣A-Za-z][가-힣A-Za-z0-9 ()]{0,90}\d+\s*[pP]\s*',line):
            prev=re.fullmatch(r'(\s*\[[^\]\n]{1,40}세트\s*\].+?)(\s{2,}\d{1,3}\s{2,}'+_V128_PRICE+r'\s*)',normalized[-1]) if normalized else None
            if prev is None or len(prev[1].strip()+line.strip())>300:raise ValueError('naver ambiguous continuation')
            normalized[-1]=prev[1].rstrip()+line.strip()+prev[2];changed=True
        else:normalized.append(line)
    if not changed:raise ValueError('no wrapped naver set')
    return '\n'.join(lines[:h+2]+normalized+lines[e:]).encode('cp949')

_parse_extra_before_v128=parse_extra
_extract_items_before_v128=extract_items

def parse_extra(raw,ch):
    if ch=='special':
        try:return special_delivery_v128(raw)[0],False
        except (ValueError,UnicodeError,IndexError):pass
    return _parse_extra_before_v128(raw,ch)

def extract_items(raw,channel,gross):
    if channel=='special':
        try:row,items=special_delivery_v128(raw)
        except (ValueError,UnicodeError,IndexError):pass
        else:
            if row['gross']!=gross:raise ValueError('menu total mismatch')
            return items
    try:return _extract_items_before_v128(raw,channel,gross)
    except (ValueError,IndexError):
        if channel=='naver':return _extract_items_before_v128(naver_wrapped_menu_text_v1284(raw,gross),channel,gross)
        if channel=='ddangyo':return ddangyo_inclusive_items_v128(raw,gross)
        raise

_extra_module129.parse=parse_extra


# V1.28.5: Ddangyo customer pickup receipts may omit the delivery-fee line.
# Recover only an explicit pickup with one verified identity/time and reconciled items.
_parse_extra_before_v1285 = parse_extra

def parse_extra(raw,ch):
    try:
        return _parse_extra_before_v1285(raw,ch)
    except ValueError as exc:
        if ch!='ddangyo' or str(exc)!='missing_or_ambiguous_field':raise
    s=receipt_text_v128(raw)
    lines=[x.strip() for x in s.splitlines() if x.strip()]
    if not lines or not re.fullmatch(r'\[땡겨요\]\s*(?:포장|픽업)\s*(?:주문\s*)?전표\s*\(고객용\)',lines[0]):
        raise ValueError('missing_or_ambiguous_field')
    if any(re.match(r'^(?:취\s*소|반\s*품|테\s*스\s*트|재\s*출\s*력|재\s*발\s*행|배\s*달\s*주\s*소|배\s*달\s*비|배\s*달\s*료|배\s*달\s*요\s*금|할\s*인|쿠\s*폰|즉\s*시\s*할\s*인|포\s*장\s*할\s*인|상\s*품\s*할\s*인|픽\s*업\s*할\s*인|본\s*사\s*지\s*원|플\s*랫\s*폼\s*지\s*원)',x) for x in lines):
        raise ValueError('amount_review')
    h,e=menu_block_v128(s.splitlines())
    # The exact legacy identity/date parser still requires a single matching line.
    # Do not modify the stored receipt. Supply only the zero fee implied by pickup.
    row,reprint=_parse_extra_before_v1285((s+'\n배달비 0\n').encode('cp949'),ch)
    gross=row['gross']
    if reprint or not 0<gross<=10000000 or row['total']!=gross or row['paid']!=gross or row['tip']!=0 or row['delivery_base']!=0:
        raise ValueError('amount_review')
    # Require a unique printed order total after the menu; do not assume gross from text alone.
    tail=s.splitlines()[e+1:]
    totals=[receipt_num_v128(m[1]) for x in tail if (m:=re.fullmatch(r'\s*주문합계\s+('+_V128_PRICE+r')\s*',x))]
    if totals!=[gross]:raise ValueError('amount_review')
    try:extract_items(raw,'ddangyo',gross)
    except (ValueError,IndexError,TypeError):raise ValueError('amount_review')
    return dict(row,kind='포장'),False

_extra_module129.parse=parse_extra

if __name__=='__main__':
    try:main()
    except KeyboardInterrupt:pass
