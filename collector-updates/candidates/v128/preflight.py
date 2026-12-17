"""Offline V1.28 preflight. No live DB writes, credentials, browser, POS or network calls.
Download candidate modules separately, into this script's directory.
"""
import argparse, contextlib, hashlib, io, json, os, pathlib, shutil, sqlite3, subprocess, sys, tempfile, time, urllib.request
from types import SimpleNamespace

MODULES=('KeunsonCapture_V1_3.py','KeunsonCapture_V1_7.py','KeunsonUpload_V1_7.py')
EXPECTED={
 'KeunsonCapture_V1_3.py':'228c6a636d664163ede3086f1a2c7402e852b21be93af04f6d359e66f9501c27',
 'KeunsonCapture_V1_7.py':'d84b13513f95afed770921c027228d3c9b3a500ce35a917df4dc723722bb2584',
 'KeunsonUpload_V1_7.py':'f7f08c5688c2af8fa8523cfede3de6da25a5d7132e5043f8bf44092dee727673',
}
FOLDERS=('Baemin','Coupang','Yogiyo','Ddangyo','Special','Naver')
DBS=('capture.sqlite','sales_v11.sqlite','coupang_sales_v12.sqlite','extra_v17.sqlite')
FIELDS=('gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known','region')
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def snapshot(src,dst):
    (dst/'db').mkdir(parents=True)
    (dst/'logs').mkdir()
    count=0;skipped=0
    for folder in FOLDERS:
        target=dst/'spool'/folder
        target.mkdir(parents=True)
        for p in (src/'spool'/folder).glob('*.prn'):
            try:
                before=p.stat()
                if time.time()-before.st_mtime<3:skipped+=1;continue
                shutil.copy2(p,target/p.name)
                after=p.stat()
                if (before.st_size,before.st_mtime_ns)!=(after.st_size,after.st_mtime_ns):
                    (target/p.name).unlink();skipped+=1;continue
                count+=1
            except FileNotFoundError:skipped+=1
    for name in DBS:
        source=src/'db'/name
        if not source.is_file():raise RuntimeError('Missing database: '+name)
        with contextlib.closing(sqlite3.connect(source.resolve().as_uri()+'?mode=ro',uri=True,timeout=10)) as a, contextlib.closing(sqlite3.connect(dst/'db'/name)) as b:
            a.backup(b,pages=128,sleep=.05)
    return count,skipped

def offline_worker(code,root,result,candidate):
    def forbidden(*a,**k):raise AssertionError('External network/child process forbidden in offline worker')
    urllib.request.urlopen=forbidden
    sys.path.insert(0,str(code))
    import KeunsonCapture_V1_3 as c
    import KeunsonUpload_V1_7 as u
    started=time.perf_counter()
    with contextlib.redirect_stdout(io.StringIO()):
        sys.argv=[str(code/MODULES[0]),'--root',str(root),'--once']
        c.main()
        rows=list(u.rows(root))
        menus=u.MenuSync(root).candidates(rows)
    def key(r):return (r['channel'],r['order_id'],r['ordered_at'])
    records={key(r):r for r in rows}
    if len(records)!=len(rows):raise AssertionError('Duplicate order identity in full result')
    out={'rows':list(records.values()),'menus':[list(k) for k,v in menus],'elapsed':round(time.perf_counter()-started,3)}
    if candidate:
        fast=u.FastDeliveryV128(root)
        with sqlite3.connect(root/'db'/'capture.sqlite') as db:
            events=[]
            for folder in FOLDERS:
                events.extend(db.execute('SELECT seq,folder,filename,signature FROM capture_event_v128 WHERE folder=? ORDER BY seq DESC LIMIT 12',(folder,)).fetchall())
        with contextlib.redirect_stdout(io.StringIO()):
            delta=fast.prepare(events,set())
        assert delta,'No verified fast-path test orders in local snapshot'
        for r in delta:
            original=records[key(r)]
            assert all(r.get(k)==original.get(k) for k in FIELDS),'Fast/full money mismatch'
            if r.get('items') is not None:
                assert sum(i['amount']+sum(o['amount'] for o in i.get('options',[])) for i in r['items'])==r['gross'],'Menu sum mismatch'
        assert len({key(r) for r in delta})==len(delta)
        class Store:
            def __init__(self):self.acks={}
            def save(self,kind,keys):self.acks.setdefault(kind,set()).update(keys)
        row=delta[0]; k=fast.key(row);owner='offline-test'
        def run_mock(mode):
            sent=set();store=Store();menu=SimpleNamespace(sent=set());special=set();calls=[]
            def transport(path,payload=None,token=None,prefer=None,method=None):
                calls.append(path)
                if mode=='offline':raise OSError('simulated offline')
                if mode=='mismatch':return [dict(row,owner_id=owner,gross=row['gross']+1)]
                if mode=='duplicate' and payload is not None:return []
                return [dict(row,owner_id=owner)]
            with contextlib.redirect_stdout(io.StringIO()):
                try:n=fast.upload([row],owner,'offline-token',store,sent,menu,special,transport)
                except (ValueError,OSError):
                    assert mode in ('offline','mismatch') and not sent and not store.acks
                else:
                    assert mode in ('success','duplicate') and n==1 and k in sent and k in store.acks['order']
                    assert k in menu.sent if row.get('items') is not None else k not in menu.sent
                    if mode=='duplicate':assert len(calls)==2
                    with contextlib.redirect_stdout(io.StringIO()):
                        assert all(fast.key(v)!=k for v in fast.prepare(events,sent))
        for mode in ('success','duplicate','mismatch','offline'):run_mock(mode)
        c.refresh_snapshot_v128(root)
        for folder in FOLDERS:list(c.changed_files_v128(root,folder,'offline-test'))
        c.refresh_snapshot_v128(root)
        assert all(not list(c.changed_files_v128(root,f,'offline-test')) for f in FOLDERS)
        # An actual new file in the scratch tree must be detected, and then skipped.
        probe=root/'spool'/'Baemin'/'20990101-000000-test.prn';probe.write_bytes(b'test')
        os.utime(probe,(time.time()-5,time.time()-5))
        c.refresh_snapshot_v128(root);assert list(c.changed_files_v128(root,'Baemin','offline-test'))==[probe]
        c.refresh_snapshot_v128(root);assert not list(c.changed_files_v128(root,'Baemin','offline-test'))
        out.update(fast_orders=len(delta),fast_channels=sorted({r['channel'] for r in delta}),mock_tests=4,unchanged_scan='PASS',change_detect='PASS')
    result.write_text(json.dumps(out,ensure_ascii=False),encoding='utf-8')

def find_review(root,key):
    if not key:return
    for p in (root/'db').glob('order_review_v113_*.sqlite'):
        try:
            with contextlib.closing(sqlite3.connect(p.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as db:
                for ch,digest,filename,kind in db.execute("SELECT channel,digest,filename,kind FROM review_capture_watch WHERE channel='coupang' AND kind='money'"):
                    actual=hashlib.sha256(json.dumps([ch,digest,kind],separators=(',',':')).encode()).hexdigest()
                    if actual==key:print('COUPANG_REVIEW_FILE:',filename,'EXISTS:',(root/'spool'/'Coupang'/filename).is_file())
        except sqlite3.Error:continue

def main():
    a=argparse.ArgumentParser()
    a.add_argument('--root',default=r'C:\KeunsonCapture')
    a.add_argument('--home',default=str(pathlib.Path(os.environ.get('LOCALAPPDATA',''))/'KeunsonAuto'))
    a.add_argument('--review-key',default='')
    a.add_argument('--worker',nargs=4)
    args=a.parse_args()
    if args.worker:
        code,root,result,mode=args.worker
        offline_worker(pathlib.Path(code),pathlib.Path(root),pathlib.Path(result),mode=='candidate')
        return
    root=pathlib.Path(args.root);home=pathlib.Path(args.home);candidate=pathlib.Path(__file__).resolve().parent
    find_review(root,args.review_key)
    mismatches=[]
    for n in MODULES:
        actual=sha(home/n)
        print('BASELINE',n,'MATCH' if actual==EXPECTED[n] else 'DIFFERENT',actual)
        if actual!=EXPECTED[n]:mismatches.append(n)
        compile((candidate/n).read_bytes(),str(candidate/n),'exec')
    print('CANDIDATE_COMPILE: PASS')
    if mismatches:
        print('BLOCKED_BASELINE_MISMATCH:',','.join(mismatches));return
    with tempfile.TemporaryDirectory(prefix='ks-v128-offline-') as td:
        temp=pathlib.Path(td)
        count,skipped=snapshot(root,temp/'snapshot')
        print('SNAPSHOT_FILES:',count,'SKIPPED_UNSTABLE:',skipped,flush=True)
        for name,code in [('baseline',home),('candidate',candidate)]:
            r=temp/name
            shutil.copytree(temp/'snapshot',r)
            result=temp/(name+'.json')
            # Worker imports only copied modules; never executes the live supervisor.
            modulecopy=temp/(name+'-code');modulecopy.mkdir()
            for n in MODULES:shutil.copy2(code/n,modulecopy/n)
            child=subprocess.run([sys.executable,'-B',str(pathlib.Path(__file__).resolve()),'--worker',str(modulecopy),str(r),str(result),name],capture_output=True,text=True,encoding='utf-8',errors='replace',timeout=300)
            if child.returncode!=0:
                print('OFFLINE_TEST_FAILED:',name,child.stderr[-2400:]);return
            print('OFFLINE_WORKER:',name,'PASS',flush=True)
        old=json.loads((temp/'baseline.json').read_text(encoding='utf-8'))
        new=json.loads((temp/'candidate.json').read_text(encoding='utf-8'))
        def key(r):return (r['channel'],r['order_id'],r['ordered_at'])
        a={key(r):r for r in old['rows']};b={key(r):r for r in new['rows']}
        missing=a.keys()-b.keys();added=b.keys()-a.keys()
        changed=[k for k in a.keys()&b.keys() if any(a[k].get(f)!=b[k].get(f) for f in FIELDS)]
        print('ORDER_COUNTS:',len(a),len(b),'MISSING:',len(missing),'ADDED:',len(added),'MONEY_OR_REGION_CHANGED:',len(changed))
        for ch in ('baemin','coupang','yogiyo','ddangyo','special','naver'):
            def summary(d):return [sum(1 for r in d.values() if r['channel']==ch)]+[sum((r.get(f) or 0) for r in d.values() if r['channel']==ch) for f in ('gross','discount','paid','total')]
            print('CHANNEL',ch,'OLD',summary(a),'NEW',summary(b))
        oldmenus={tuple(k) for k in old['menus']};newmenus={tuple(k) for k in new['menus']}
        print('MENU_CANDIDATES:',len(oldmenus),len(newmenus),'NEW:',len(newmenus-oldmenus),'LOST:',len(oldmenus-newmenus))
        print('FAST_PATH:',new['fast_orders'],new['fast_channels'],'MOCK_TESTS:',new['mock_tests'],'UNCHANGED_SCAN:',new['unchanged_scan'],'CHANGE_DETECTION:',new['change_detect'])
        print('OFFLINE_SECONDS:',old['elapsed'],new['elapsed'])
        print('PREFLIGHT_RESULT:', 'PASS' if not missing and not added and not changed and not (oldmenus-newmenus) else 'REVIEW_DIFF_REQUIRED')
    print('Live DB, running programs, deployment manifest and credentials were not changed.')
if __name__=='__main__':main()
