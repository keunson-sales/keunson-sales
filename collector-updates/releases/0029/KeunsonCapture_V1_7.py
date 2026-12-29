"""V1.7 additional platform parser; keeps V1.3 TCP capture running."""
import re, datetime as dt, pathlib, sqlite3, hashlib, time
CHANNELS={'Yogiyo':'yogiyo','Ddangyo':'ddangyo','Special':'special','Naver':'naver'}
KNOWN='20261130-211107-255632-60d8aa95325d41bf8ad507d09d94a65a.prn'
def parse(raw,c):
 s=raw.decode('cp949','strict'); s=re.sub(r'\x1b[!aEM].|\x1d[!B].|\x1b[@2i]|\x1dV.', '',s); s=s.replace('\x00','').replace('\r','')
 if '테스트' in s: raise ValueError('test')
 def one(p):
  a=re.findall(p,s,re.M)
  if len(a)!=1: raise ValueError('missing_or_ambiguous_field')
  return a[0]
 def amt(p):return int(one(p).replace(',',''))
 base=tip=dd=total=None; region=None
 if c=='yogiyo':
  if '[고객용]' not in s or '요기요' not in s:raise ValueError('not_customer')
  oid=one(r'^주문번호:\s*(F[A-Z0-9]+)\s*$'); y,m,d,ap,h,mi=one(r'^주문일자:\s*(\d{4})년 (\d+)월 (\d+)일\([^)]*\) (오전|오후) (\d+):(\d+)\s*$'); date=dt.datetime(int(y),int(m),int(d),int(h)%12+12*(ap=='오후'),int(mi)); base=amt(r'^배달료:\s*([\d,]+)\s*$'); total=amt(r'^합계:\s*([\d,]+)\s*$'); gross=total-base; dd=base if '표기된 배달료는 요기요가 지원합니다' in s else 0; tip=base-dd
  v=re.search(r'\(지번\)[^\n]*?\s([가-힣0-9]+동)(?:\s|\()',s); region=v.group(1) if v else None
 elif c=='special':
  if '영수증 (' not in s or '배달특급' not in s:raise ValueError('not_receipt')
  oid=one(r'^주문NO\s*:\s*(\d{15,25})\s*$'); date=dt.datetime.fromisoformat(one(r'^주문시간\s*:\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\s*$')); base=amt(r'^배달비\s+([\d,]+)\s*$'); total=amt(r'^총 결제금액\s+([\d,]+)\s*$'); gross=total-base; tip=base
 elif c=='ddangyo':
  if '[땡겨요]' not in s or '(고객용)' not in s:raise ValueError('not_customer')
  oid=one(r'^주문번호\s+([A-Z0-9-]+)\s*$'); date=dt.datetime.strptime(one(r'^주문일시\s+(20\d\d\.\d\d\.\d\d \d\d:\d\d)\s*$'),'%Y.%m.%d %H:%M'); base=amt(r'^배달비\s+([\d,]+)\s*$'); total=amt(r'^주문합계\s+([\d,]+)\s*$'); gross=total-base; tip=base
 elif c=='naver':
  if '포장주문' not in s:raise ValueError('not_pickup')
  oid='pickup-'+one(r'^픽업번호\s*:\s*(\d+)\s*$'); date=dt.datetime.fromisoformat(one(r'^주문접수시간\s*:\s*(20\d\d-\d\d-\d\d \d\d:\d\d:\d\d)\s*$')); gross=total=amt(r'^합계\s+([\d,]+)\s*$'); tip=base=dd=0
 else:raise ValueError('channel')
 if gross<=0 or tip<0 or re.search(r'^(?:할인금액|쿠폰할인|상품할인|즉시할인)\s*[: ]',s,re.M):raise ValueError('amount_review')
 return dict(channel=c,order_id=oid,ordered_at=date.isoformat(sep=' '),kind='포장' if c=='naver' else '영수증',gross=gross,discount=0,paid=gross,tip=tip,delivery_base=base,delivery_discount=dd,total=total,region=region,discount_known=False), ('재출력' in s or '재발행' in s)
# V1.28 candidate: preserve cutoff, parser and duplicate rules; cache only committed files.
_seen_extra_v128={}
def scan(root, only=None):
 # only is a set of (folder, basename) from the committed capture journal.
 # Return only verified matching rows in targeted mode; full mode preserves old contract.
 import json
 with sqlite3.connect(root/'db'/'extra_v17.sqlite',timeout=30) as db:
  db.execute('create table if not exists config (cutoff text)'); db.execute('create table if not exists processed (channel text, hash text, filename text, status text, primary key(channel,hash))');db.execute('create table if not exists orders (channel text, order_id text, ordered_at text, payload text, primary key(channel,order_id,ordered_at))')
  r=db.execute('select cutoff from config').fetchone()
  if not r:
   cutoff=dt.datetime.now().isoformat();db.execute('insert into config values (?)',(cutoff,));db.commit()
  else:cutoff=r[0]
  delta=[]; present=set()
  for folder,c in CHANNELS.items():
   paths=sorted((root/'spool'/folder).glob('*.prn')) if only is None else [root/'spool'/folder/n for f,n in sorted(only) if f==folder and pathlib.Path(n).name==n and n.endswith('.prn')]
   for p in paths:
    try: st=p.stat()
    except FileNotFoundError:
     if only is not None:raise
     continue
    if time.time()-st.st_mtime<3:continue
    sig=(st.st_size,st.st_mtime_ns,st.st_ctime_ns); present.add(p)
    if only is None and _seen_extra_v128.get(p)==sig:continue
    raw=p.read_bytes(); h=hashlib.sha256(raw).hexdigest()
    prior=db.execute('select status from processed where channel=? and hash=?',(c,h)).fetchone()
    if prior:
     if only is not None and prior[0]=='saved':
      row,reprint=parse(raw,c)
      saved=db.execute('select payload from orders where channel=? and order_id=? and ordered_at=?',(c,row['order_id'],row['ordered_at'])).fetchone()
      if not reprint and saved and json.loads(saved[0])==row:delta.append(row)
     _seen_extra_v128[p]=sig
     continue
    try:
     row,reprint=parse(raw,c); capture=dt.datetime.strptime(p.name[:15],'%Y%m%d-%H%M%S'); order=dt.datetime.fromisoformat(row['ordered_at']); age=(capture-order).total_seconds()
     if reprint or (p.name!=KNOWN and (capture<dt.datetime.fromisoformat(cutoff) or not -60<=age<=300)):status='excluded_history_or_reprint'
     else:
      cur=db.execute('insert or ignore into orders values (?,?,?,?)',(c,row['order_id'],row['ordered_at'],json.dumps(row,ensure_ascii=False)));status='saved' if cur.rowcount else 'duplicate_or_conflict'
    except (ValueError,UnicodeError):status='review_format'
    db.execute('insert into processed values (?,?,?,?)',(c,h,p.name,status));db.commit();_seen_extra_v128[p]=sig
    if status=='saved' and only is not None:delta.append(row)
    print(c,p.name,status,flush=True)
  if only is None:
   for p in list(_seen_extra_v128):
    if p not in present:del _seen_extra_v128[p]
   return [json.loads(x[0]) for x in db.execute('select payload from orders')]
  return delta
if __name__=='__main__':
 import argparse
 p=argparse.ArgumentParser();p.add_argument('--root',default=r'C:\KeunsonCapture');p.add_argument('--once',action='store_true');a=p.parse_args()
 while True:
  scan(pathlib.Path(a.root))
  if a.once:break
  time.sleep(5)
