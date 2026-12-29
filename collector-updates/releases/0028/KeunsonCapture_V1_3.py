import socketserver, threading, sqlite3, pathlib, datetime, uuid, os, hashlib, time
ROOT=None; CHANNELS=['Baemin','Coupang','Yogiyo','Ddangyo','Special','Naver']
# V1.28 candidate: one metadata-only snapshot per pass; cache only completed work.
_snapshot_v128 = {}
_by_channel_v128 = {}
_seen_v128 = {}
_changed_v128 = False
_dirty_v128 = {}
def refresh_snapshot_v128(root):
    global _snapshot_v128, _by_channel_v128, _changed_v128
    new = {}; grouped={}
    for channel in CHANNELS:
        folder = root/'spool'/channel
        bucket=grouped.setdefault(channel,{})
        with os.scandir(folder) as entries:
            for entry in entries:
                if not entry.name.endswith('.prn') or not entry.is_file(follow_symlinks=False):continue
                try: st = entry.stat(follow_symlinks=False)
                except FileNotFoundError:continue
                if time.time()-st.st_mtime<3:continue
                path=pathlib.Path(entry.path)
                sig=(st.st_size,st.st_mtime_ns,st.st_ctime_ns)
                new[path]=sig; bucket[path]=sig
    _changed_v128 = _changed_v128 or new != _snapshot_v128
    for path,sig in new.items():
        if _snapshot_v128.get(path)!=sig:_dirty_v128[path]=sig
    for path in list(_dirty_v128):
        if path not in new:del _dirty_v128[path]
    _snapshot_v128 = new; _by_channel_v128=grouped
    for seen in _seen_v128.values():
        for path in list(seen):
            if path not in new:del seen[path]

def changed_files_v128(root,channel,purpose):
    seen=_seen_v128.setdefault(purpose,{})
    pending=[(path,sig) for path,sig in _by_channel_v128.get(channel,{}).items() if seen.get(path)!=sig]
    for path,sig in sorted(pending):
        yield path
        # Generator resumes only after processing succeeded or reached a safe skip.
        # A later changed signature is picked up on the next pass.
        seen[path]=sig

def publish_events_v128(root):
    # Called only after the money scan has committed. Append-only journal is local.
    if not _dirty_v128:return
    pending=list(_dirty_v128.items())
    with sqlite3.connect(root/'db'/'capture.sqlite',timeout=5) as db:
        db.execute('CREATE TABLE IF NOT EXISTS capture_event_v128 (seq INTEGER PRIMARY KEY AUTOINCREMENT, folder TEXT NOT NULL, filename TEXT NOT NULL, signature TEXT NOT NULL, UNIQUE(folder,filename,signature))')
        db.executemany('INSERT OR IGNORE INTO capture_event_v128(folder,filename,signature) VALUES (?,?,?)',((p.parent.name,p.name,':'.join(str(x) for x in sig)) for p,sig in pending))
    for path,sig in pending:
        if _dirty_v128.get(path)==sig:_dirty_v128.pop(path,None)
def index():
    with sqlite3.connect(ROOT/'db'/'capture.sqlite',timeout=30) as db:
        db.execute('CREATE TABLE IF NOT EXISTS jobs (path TEXT PRIMARY KEY, channel TEXT, sha256 TEXT, bytes INTEGER)')
        for c in CHANNELS:
            for p in changed_files_v128(ROOT,c,'index'):
                if db.execute('SELECT 1 FROM jobs WHERE path=?',(str(p),)).fetchone():continue
                b=p.read_bytes(); db.execute('INSERT OR IGNORE INTO jobs VALUES (?,?,?,?)',(str(p),c,hashlib.sha256(b).hexdigest(),len(b)))
class Handler(socketserver.BaseRequestHandler):
    def handle(self):
        c=self.server.channel; p=ROOT/'spool'/c/(datetime.datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'-'+uuid.uuid4().hex+'.part')
        self.request.settimeout(60)
        try:
            with p.open('xb') as f:
                while True:
                    b=self.request.recv(65536)
                    if not b: break
                    f.write(b); f.flush(); os.fsync(f.fileno())
            if p.stat().st_size: p.rename(p.with_suffix('.prn'))
            else: p.unlink()
        except Exception as e:
            with (ROOT/'logs'/'errors.log').open('a',encoding='utf8') as f: f.write(f'{datetime.datetime.now()} {c} {type(e).__name__}\n')
class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address=True; daemon_threads=True

import argparse, csv, datetime as dt, hashlib, pathlib, re, sqlite3, time

def baemin_order_datetime_v123(compact):
    dates=[]
    for x in compact:
        m=re.fullmatch(r'(20\d\d)-(\d{2})-(\d{2})(\d{2}):(\d{2}):(\d{2})',x)
        if m:
            dates.append(dt.datetime(*map(int,m.groups())))
            continue
        m=re.fullmatch(r'주문일시[:：](20\d\d)\.(\d{1,2})\.(\d{1,2})\.?(오전|오후)(\d{1,2}):(\d{2}):(\d{2})',x)
        if m:
            y,mo,d,ampm,h,mi,se=m.groups(); h=int(h)
            if not 1<=h<=12:raise ValueError('identity_or_date')
            dates.append(dt.datetime(int(y),int(mo),int(d),h%12+(12 if ampm=='오후' else 0),int(mi),int(se)))
    if len(set(dates))!=1:raise ValueError('identity_or_date')
    return dates[0].isoformat(sep=' ')

def baemin_region_v127(compact):
    found=[]
    for i,x in enumerate(compact):
        m=re.fullmatch(r'배달주소[:：](.*)',x)
        if m:
            v=m.group(1) or (compact[i+1] if i+1<len(compact) else '')
            found.append(v if re.fullmatch(r'[가-힣0-9]{1,15}동',v) else None)
    return found[0] if len(found)==1 else None

def split_delivery_notice_v127(raw):
    try:
        s=raw.decode('cp949','strict')
        s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s).replace('\x00','')
        lines=[''.join(x.split()) for x in s.splitlines() if x.strip()]
        if len(lines)!=7:return False
        m=re.fullmatch(r'분리포장된주문이에요\.\(([1-9]\d?)/([1-9]\d?)\)',lines[2])
        return bool(lines[0]=='분리배달(알뜰·한집배달)' and re.fullmatch(r'-{10,}',lines[1]) and m and 1<=int(m[1])<=int(m[2]) and int(m[2])>=2 and lines[3]=='빠진상품/음식이없는지확인해주세요.' and re.fullmatch(r'-{10,}',lines[4]) and re.fullmatch(r'배달번호:[A-Z0-9]{8}',lines[5]) and re.fullmatch(r'주문번호:[A-Z0-9]{4}',lines[6]))
    except (UnicodeError,ValueError):return False

def record_region_v127(db,old,row):
    if old[:7]!=row[:7] or (old[7] and row[7] and old[7]!=row[7]):return False
    if not old[7] and row[7]:
        db.execute("UPDATE orders SET region=? WHERE order_id=? AND (region IS NULL OR region='')",(row[7],row[0]))
        db.execute('INSERT OR IGNORE INTO baemin_region_repair_v127 VALUES (?)',(row[0],))
    return True

def repair_regions_v127(root,db,limit=40):
    state=db.execute('SELECT cursor,high FROM baemin_region_cursor_v127 WHERE id=1').fetchone()
    if state is None:
        first,high=db.execute("SELECT min(rowid),max(rowid) FROM processed WHERE filename>='20261207'").fetchone()
        state=(0,0) if first is None else (first-1,high)
        with db:db.execute('INSERT INTO baemin_region_cursor_v127 VALUES (1,?,?)',state)
    cursor,high=state
    if cursor>=high:return
    pending=db.execute('SELECT rowid,hash,filename,status FROM processed WHERE rowid>? AND rowid<=? ORDER BY rowid LIMIT ?',(cursor,high,limit)).fetchall()
    with db:
        for rid,digest,filename,status in pending:
            cursor=rid
            if status not in ('saved','duplicate') or filename[:8]<'20261207' or not re.fullmatch(r'\d{8}-[A-Za-z0-9_-]+\.prn',filename):continue
            try:
                with (root/'spool'/'Baemin'/filename).open('rb') as f:raw=f.read(65537)
                if len(raw)>65536 or hashlib.sha256(raw).hexdigest()!=digest:continue
                row=parse(raw)
                if not row[7] or row[1][:10]<'2026-12-07':continue
                old=db.execute('SELECT order_id,ordered_at,kind,gross,discount,paid,tip,region FROM orders WHERE order_id=?',(row[0],)).fetchone()
                if old and not old[7]:record_region_v127(db,old,row)
            except (OSError,ValueError,UnicodeError):continue
        db.execute('UPDATE baemin_region_cursor_v127 SET cursor=? WHERE id=1',(cursor if pending else high,))

def baemin_receipt_fields(raw):
    s=raw.decode('cp949',errors='strict').replace('\r','')
    lines=[' '.join(x.split()) for x in s.split('\n')]
    compact=[''.join(x.split()) for x in lines]
    if not any('[고객용]' in x for x in compact): raise ValueError('not_customer_receipt')
    def field(label, required=True):
        hits=[x[len(label):].lstrip(':') for x in compact if x.startswith(label)]
        if not hits and not required:return None
        if len(hits)!=1:raise ValueError('missing_or_ambiguous_'+label)
        return hits[0]
    def amount(label, required=True, gross=False):
        x=field(label,required)
        if x is None:return None
        if gross:
            original=next(x for x in lines if ''.join(x.split()).startswith(label))
            m=re.search(r'(?<!\d)(\d{1,3}(?:,\d{3})+|\d+)\s*원?$',original)
            if m:x=m.group(1)
        if not re.fullmatch(r'-?\d[\d,]*',x):raise ValueError('invalid_'+label)
        return int(x.replace(',',''))
    ids=[re.fullmatch(r'주문번호:([A-Z0-9]{8,25})',x) for x in compact]
    ids=[m.group(1) for m in ids if m]
    if len(ids)!=1:raise ValueError('identity_or_date')
    try:date=baemin_order_datetime_v123(compact)
    except ValueError:raise ValueError('identity_or_date') from None
    gross=amount('주문금액',gross=True); total=amount('총결제금액'); discount=abs(amount('할인금액',False) or 0)
    kind=next((x for x in compact if x.endswith('주문전표')), '')
    # Do not infer merchant delivery solely from the arithmetic difference.
    store_delivery=bool(re.fullmatch(r'가게배달(?:주문전표)?',kind) or any(x in ('가게배달','가게배달주문전표','배달유형:가게배달','배달방식:가게배달') for x in compact))
    # Exact fee labels only; never interpret a delivery-discount line as a fee.
    def exact_fee(label):
        hits=[m.group(1) for x in compact if (m:=re.fullmatch(re.escape(label)+r':?(-?\d[\d,]*)원?',x))]
        if len(hits)>1:raise ValueError('ambiguous_delivery_fee')
        return int(hits[0].replace(',','')) if hits else None
    tip=exact_fee('배달팁') if store_delivery else amount('배달팁',False)
    fee=exact_fee('배달비') if store_delivery else None
    if store_delivery and tip is not None and fee is not None and tip!=fee:raise ValueError('ambiguous_delivery_fee')
    delivery_fee=tip if tip is not None else fee
    region=baemin_region_v127(compact)
    return dict(order_id=ids[0],ordered_at=date,kind=kind,gross=gross,discount=discount,total=total,delivery_fee=delivery_fee,store_delivery=store_delivery,region=region)

def parse(raw):
    if split_delivery_notice_v127(raw):raise ValueError('non_sale_split_notice')
    x=baemin_receipt_fields(raw)
    gross,discount,total,tip=x['gross'],x['discount'],x['total'],x['delivery_fee']
    paid=gross-discount
    kind=x['kind']
    if gross<=0 or paid<0 or total<0 or (tip is not None and tip<0):raise ValueError('amount_mismatch')
    if not kind:raise ValueError('missing_receipt_type')
    if total!=paid:
        # Accept only an explicitly printed positive fee and an exact sum, never pickup.
        if not (tip is not None and tip>0 and total==paid+tip and (kind=='배달주문전표' or (x['store_delivery'] and '포장' not in kind))):raise ValueError('amount_mismatch')
        if x['store_delivery']:
            kind='가게배달주문전표'
        else:
            # An exact sum proves the customer paid the fee, not who receives it.
            compact=[''.join(v.split()) for v in raw.decode('cp949','strict').splitlines()]
            platform=any(v in ('배민배달','배민배달주문전표','배달유형:배민배달','배달방식:배민배달','한집배달','알뜰배달') for v in compact)
            kind='플랫폼배달주문전표' if platform else '가게배달추정주문전표'
    return (x['order_id'],x['ordered_at'],kind,gross,discount,paid,tip,x['region'])

def scan_baemin(root,db):
    for p in changed_files_v128(root,'Baemin','baemin'):
        raw=p.read_bytes(); h=hashlib.sha256(raw).hexdigest()
        if db.execute('SELECT 1 FROM processed WHERE hash=?',(h,)).fetchone():continue
        try:
            row=parse(raw)
            old=db.execute('SELECT order_id,ordered_at,kind,gross,discount,paid,tip,region FROM orders WHERE order_id=?',(row[0],)).fetchone()
            if old is None:
                db.execute('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?)',row); status='saved'
            else:status='duplicate' if record_region_v127(db,old,row) else 'conflict_review'
        except (ValueError,UnicodeError) as e:status='review:'+str(e) if isinstance(e,ValueError) and not isinstance(e,UnicodeError) else 'review:encoding'
        db.execute('INSERT INTO processed VALUES (?,?,?)',(h,p.name,status)); db.commit()
        print(p.name,status,flush=True)


def recover_baemin_amounts(root,db,limit=20):
    # Only retry formerly held amount mismatches from the live-sales period.
    # Keep all prior successful orders intact. One attempt per receipt/version.
    db.execute('CREATE TABLE IF NOT EXISTS amount_recovery_v115 (hash TEXT PRIMARY KEY)')
    pending=db.execute("SELECT p.hash,p.filename FROM processed p LEFT JOIN amount_recovery_v115 a ON a.hash=p.hash WHERE p.status='review:amount_mismatch' AND p.filename>='20261201' AND a.hash IS NULL ORDER BY p.filename LIMIT ?",(limit,)).fetchall()
    for h,filename in pending:
        if not re.fullmatch(r'\d{8}-[A-Za-z0-9_-]+\.prn',filename):
            with db:db.execute('INSERT OR IGNORE INTO amount_recovery_v115 VALUES (?)',(h,))
            continue
        p=root/'spool'/'Baemin'/filename
        try:
            raw=p.read_bytes()
            if hashlib.sha256(raw).hexdigest()!=h:raise OSError('hash mismatch')
        except OSError:
            with db:db.execute('INSERT OR IGNORE INTO amount_recovery_v115 VALUES (?)',(h,))
            continue
        try:row=parse(raw)
        except (ValueError,UnicodeError):
            with db:db.execute('INSERT OR IGNORE INTO amount_recovery_v115 VALUES (?)',(h,))
            continue
        with db:
            old=db.execute('SELECT order_id,ordered_at,kind,gross,discount,paid,tip,region FROM orders WHERE order_id=?',(row[0],)).fetchone()
            if old is None:
                db.execute('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?)',row);status='saved'
            elif old==row:status='duplicate'
            else:status='conflict_review'
            # Keep the old held record on a conflict; do not create a second review key.
            if status in ('saved','duplicate'):
                db.execute("UPDATE processed SET status=? WHERE hash=? AND status='review:amount_mismatch'",(status,h))
            db.execute('INSERT OR IGNORE INTO amount_recovery_v115 VALUES (?)',(h,))
        print('Amount recovery:',filename,status,flush=True)

def recover_baemin_identity_v123(root,db,limit=3):
    # Retry only held identity/date receipts; never reopen a successful order.
    db.execute('CREATE TABLE IF NOT EXISTS identity_recovery_v123 (hash TEXT PRIMARY KEY)')
    rows=db.execute("SELECT p.hash,p.filename FROM processed p LEFT JOIN identity_recovery_v123 a ON a.hash=p.hash WHERE p.status='review:identity_or_date' AND p.filename>='20261201' AND a.hash IS NULL ORDER BY p.filename LIMIT ?",(limit,)).fetchall()
    for h,filename in rows:
        try:
            if not re.fullmatch(r'\d{8}-\d{6}-[A-Za-z0-9_-]+\.prn',filename):raise ValueError('filename')
            p=root/'spool'/'Baemin'/filename
            with p.open('rb') as f:raw=f.read(65537)
            if len(raw)>65536 or hashlib.sha256(raw).hexdigest()!=h:raise ValueError('hash')
            compact=[''.join(x.split()) for x in raw.decode('cp949','strict').splitlines()]
            if any(re.match(r'^(?:재출력|재발행|테스트|취소|반품)',x) for x in compact):raise ValueError('not original')
            row=parse(raw)
            captured=dt.datetime.strptime(filename[:15],'%Y%m%d-%H%M%S')
            ordered=dt.datetime.fromisoformat(row[1])
            if not -60<=(captured-ordered).total_seconds()<=300 or ordered.date()<dt.date(2026,12,1):raise ValueError('time window')
        except (OSError,ValueError,UnicodeError):
            with db:db.execute('INSERT OR IGNORE INTO identity_recovery_v123 VALUES (?)',(h,))
            continue
        with db:
            old=db.execute('SELECT order_id,ordered_at,kind,gross,discount,paid,tip,region FROM orders WHERE order_id=?',(row[0],)).fetchone()
            status='saved' if old is None else 'duplicate' if old==row else 'conflict_review'
            if status in ('saved','duplicate'):
                if old is None:db.execute('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?)',row)
                db.execute("UPDATE processed SET status=? WHERE hash=? AND status='review:identity_or_date'",(status,h))
            db.execute('INSERT OR IGNORE INTO identity_recovery_v123 VALUES (?)',(h,))
        print('Identity recovery:',filename,status,flush=True)

def parse_coupang(raw):
    s=raw.decode('cp949','strict')
    if 'coupang eats' not in s or '[고객용]' not in s: raise ValueError('not_customer_receipt')
    if '테스트' in s: raise ValueError('test_receipt')
    s=re.sub(r'\x1b[!a].|\x1d!.|\x1b[@i]', '',s)
    lines=[x.strip() for x in s.splitlines()]
    def one(pattern,optional=False):
        hits=[m.group(1) for x in lines if (m:=re.fullmatch(pattern,x))]
        if not hits and optional:return None
        if len(hits)!=1:raise ValueError('missing_or_ambiguous_field')
        return hits[0]
    def amount(label,optional=False):
        v=one(re.escape(label)+r'\s+(-?\d[\d,]*)',optional)
        return None if v is None else int(v.replace(',',''))
    # V1.3.1: pickup customer receipts print the ID within a header.
    oid=one(r'([A-Z0-9]{6})',True)
    pickup_id=one(r'쿠팡이츠\s+\d+\s*\(([A-Z0-9]{6})\)',True)
    if oid and pickup_id and oid!=pickup_id:raise ValueError('ambiguous_order_id')
    oid=oid or pickup_id
    if not oid:raise ValueError('missing_or_ambiguous_field')
    date=one(r'거래일시:\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)')
    dt.datetime.strptime(date,'%Y-%m-%d %H:%M:%S')
    gross=amount('주문금액'); base=amount('배달비',bool(pickup_id)); discount=amount('할인금액',True); dd=amount('배달비할인',True); total=amount('총결제금액')
    if base is None:
        # Only the observed alternate header may omit the delivery charge.
        # A delivery-related field or address means manual review is safer.
        if dd is not None or any(re.match(r'^(?:배달비|배달주소|배달료|배달팁)',x) for x in lines):raise ValueError('missing_delivery_fee')
        base=0
    discount=0 if discount is None else -discount; dd=0 if dd is None else -dd
    paid=gross-discount; tip=base-dd
    if gross<=0 or min(discount,dd,paid,tip,base,total)<0 or paid+tip!=total:raise ValueError('amount_mismatch')
    return oid,date,gross,discount,paid,base,dd,tip,total,None

def scan_coupang(root,db):
    for p in changed_files_v128(root,'Coupang','coupang'):
        raw=p.read_bytes()
        h=hashlib.sha256(raw).hexdigest()
        prior=db.execute('SELECT status FROM processed WHERE hash=?',(h,)).fetchone()
        if prior:
            # Revisit only previously rejected, newly supported customer receipts.
            # Do not reopen successful records or unrelated historical failures.
            if prior[0]!='review:missing_or_ambiguous_field' or p.name[:8]<'20261201':continue
            try:
                t=raw.decode('cp949','strict')
                if '[고객용]' not in t or not re.search(r'쿠팡이츠\s+\d+\s*\([A-Z0-9]{6}\)',t):continue
                if '재출력' in t or '재발행' in t:continue
                parsed=parse_coupang(raw)
                captured=dt.datetime.strptime(p.name[:15],'%Y%m%d-%H%M%S')
                ordered=dt.datetime.fromisoformat(parsed[1])
                if not -60<=(captured-ordered).total_seconds()<=300:continue
            except (ValueError,UnicodeError):continue
        try:
            row=parse_coupang(raw)
            old=db.execute('SELECT * FROM orders WHERE order_id=? AND ordered_at=?',row[:2]).fetchone()
            if old is None:db.execute('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?)',row);status='saved'
            else:status='duplicate' if old==row else 'conflict_review'
        except UnicodeError:status='review:encoding'
        except ValueError as e:status='review:'+str(e)
        if prior:db.execute('UPDATE processed SET status=? WHERE hash=?',(status,h))
        else:db.execute('INSERT INTO processed VALUES (?,?,?)',(h,p.name,status))
        db.commit();print(p.name,status,flush=True)


def export(db, prefix, version):
    success=True
    for table in ('orders','processed'):
        cur=db.execute('SELECT * FROM '+table)
        target=ROOT/f'{prefix}_{table}_{version}.csv'; tmp=target.with_suffix('.tmp')
        try:
            with tmp.open('w',encoding='utf-8-sig',newline='') as f:
                w=csv.writer(f); w.writerow([x[0] for x in cur.description]); w.writerows(cur)
            tmp.replace(target)
        except PermissionError:
            success=False
            print('Close CSV in Excel to refresh',flush=True)
    return success

def write_capture_health_v129(root):
    try:
        target=root/'db'/'capture-health-v129'
        tmp=target.with_suffix('.tmp')
        tmp.write_text('1.28.1 '+str(time.time()),encoding='ascii')
        tmp.replace(target)
        return True
    except OSError:
        return False

def main():
    global ROOT, _changed_v128
    a=argparse.ArgumentParser(); a.add_argument('--root',default=r'C:\KeunsonCapture'); a.add_argument('--once',action='store_true',help='Offline validation: no TCP listeners'); args=a.parse_args()
    ROOT=pathlib.Path(args.root)
    for folder in ['spool','logs','db']+[f'spool/{c}' for c in CHANNELS]: (ROOT/folder).mkdir(parents=True,exist_ok=True)
    servers=[]; capture_threads=[]
    try:
        if not args.once:
            for i,c in enumerate(CHANNELS):
                s=Server(('127.0.0.1',19101+i),Handler); s.channel=c; servers.append(s)
            for s in servers:
                thread=threading.Thread(target=s.serve_forever,daemon=True); thread.start(); capture_threads.append(thread)
        with sqlite3.connect(ROOT/'db'/'sales_v11.sqlite',timeout=30) as b, sqlite3.connect(ROOT/'db'/'coupang_sales_v12.sqlite',timeout=30) as c:
            b.execute('CREATE TABLE IF NOT EXISTS orders(order_id TEXT PRIMARY KEY,ordered_at TEXT,kind TEXT,gross INTEGER,discount INTEGER,paid INTEGER,tip INTEGER,region TEXT)')
            c.execute('CREATE TABLE IF NOT EXISTS orders(order_id TEXT,ordered_at TEXT,gross INTEGER,discount INTEGER,paid INTEGER,delivery_base INTEGER,delivery_discount INTEGER,tip INTEGER,total INTEGER,region TEXT,PRIMARY KEY(order_id,ordered_at))')
            for db in (b,c):
                db.execute('CREATE TABLE IF NOT EXISTS processed(hash TEXT PRIMARY KEY,filename TEXT,status TEXT)'); db.commit()
            b.execute('CREATE TABLE IF NOT EXISTS baemin_region_repair_v127 (order_id TEXT PRIMARY KEY)')
            b.execute('CREATE TABLE IF NOT EXISTS baemin_region_cursor_v127 (id INTEGER PRIMARY KEY,cursor INTEGER NOT NULL,high INTEGER NOT NULL)'); b.commit()
            print('V1.3.5 (Baemin region and split notice) '+('offline validation' if args.once else 'Capture ready: 19101-19106')+'; local only',flush=True)
            exported={}; export_retry={}; recovery_due=0
            previous_changes=(-1,-1); health_due=0
            while True:
                try:
                    refresh_snapshot_v128(ROOT)
                    index(); scan_baemin(ROOT,b); scan_coupang(ROOT,c)
                    publish_events_v128(ROOT)
                    # Notify before optional CSV/repair work. SQLite journal is authoritative.
                    if not args.once and _changed_v128:
                        try:
                            target=ROOT/'db'/'capture-change-v128'
                            tmp=target.with_suffix('.tmp')
                            tmp.write_text(str(time.time_ns()),encoding='ascii')
                            tmp.replace(target)
                            _changed_v128=False
                        except OSError:pass
                    now=time.monotonic()
                    if args.once or now>=recovery_due:
                        recover_baemin_amounts(ROOT,b); recover_baemin_identity_v123(ROOT,b); repair_regions_v127(ROOT,b)
                        recovery_due=now+300
                    for db,prefix,version in ((b,'baemin','v11'),(c,'coupang','v12')):
                        changes=db.total_changes
                        if (args.once or exported.get(prefix)!=changes) and now>=export_retry.get(prefix,0):
                            if export(db,prefix,version):
                                exported[prefix]=changes; export_retry.pop(prefix,None)
                            else:export_retry[prefix]=now+300
                    changes=(b.total_changes,c.total_changes)
                    if not args.once and (_changed_v128 or changes!=previous_changes):
                        # Small atomic marker for a future independent upload fast path.
                        # No order content or network traffic.
                        try:
                            target=ROOT/'db'/'capture-change-v128'
                            tmp=target.with_suffix('.tmp')
                            tmp.write_text(str(time.time_ns()),encoding='ascii')
                            tmp.replace(target)
                            _changed_v128=False; previous_changes=changes
                        except OSError:pass
                    if not args.once and now>=health_due:
                        health_due=now+60
                        if len(capture_threads)==6 and all(t.is_alive() for t in capture_threads):write_capture_health_v129(ROOT)
                    if args.once:
                        print('Baemin:',b.execute('SELECT count(*) FROM orders').fetchone()[0],'Coupang:',c.execute('SELECT count(*) FROM orders').fetchone()[0]); break
                except (OSError,sqlite3.Error) as e:
                    # A failed commit or partial scan must never advance the in-memory checkpoint.
                    _seen_v128.clear()
                    if args.once: raise
                    print('Retry:',type(e).__name__,flush=True)
                time.sleep(5)
    except KeyboardInterrupt: pass
    finally:
        for s in servers: s.server_close()
if __name__=='__main__':main()
