import builtins, contextlib, hashlib, importlib.util, io, json, os, sqlite3, sys, tempfile, types, unittest, warnings
from pathlib import Path
from unittest.mock import patch
from contextlib import closing

BASE=Path(__file__).parent

def load(name, filename):
    c3=types.ModuleType('KeunsonCapture_V1_3');c3.parse=lambda raw: (_ for _ in ()).throw(ValueError('mock parse'));c3.parse_coupang=c3.parse
    c7=types.ModuleType('KeunsonCapture_V1_7');c7.scan=lambda root:iter(());c7.parse=lambda *a: (_ for _ in ()).throw(ValueError('mock parse'))
    with patch.dict(sys.modules,{'KeunsonCapture_V1_3':c3,'KeunsonCapture_V1_7':c7}):
        spec=importlib.util.spec_from_file_location(name,BASE/filename);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
    return m

class UploaderTests(unittest.TestCase):
    def setup_root(self,base,error=True):
        root=Path(base);(root/'db').mkdir(parents=True)
        for fname in ('sales_v11.sqlite','coupang_sales_v12.sqlite'):
            with closing(sqlite3.connect(root/'db'/fname)) as d,d:
                d.execute('create table processed(hash text primary key,filename text,status text)')
                d.execute('create table orders(order_id text primary key,ordered_at text,kind text,gross integer,discount integer,paid integer,tip integer,region text,delivery_base integer,delivery_discount integer,total integer)')
                if fname=='sales_v11.sqlite':
                    d.execute('insert into orders values(?,?,?,?,?,?,?,?,?,?,?)',('ABC123456','2026-12-03 04:31:33','test-kind',9900,0,9900,0,None,None,None,None))
                    if error:d.execute('insert into processed values(?,?,?)',(hashlib.sha256(b'new-format').hexdigest(),'20261203-unknown.prn','review:encoding'))
        return root

    def cycle(self,m,root,fail_review=False):
        calls=[];dbs=[]
        def request(path,payload=None,token=None,prefer=None):
            calls.append((path,payload))
            if path.startswith('/auth/'):return {'access_token':'mock','refresh_token':'mock','expires_in':3600,'user':{'id':'mock-owner'}}
            if path.endswith('ks_sync_order_reviews_v113'):
                if fail_review:raise OSError('mock offline')
                return [{'review_key':r['review_key'],'revision':r['revision']} for r in payload['batch']]
            if path.startswith('/rest/v1/printer_orders_v14?'):return None
            raise AssertionError('unexpected request '+path)
        orig_ack=m.AckStore
        def ack(*a):
            v=orig_ack(*a);dbs.append(v.db);return v
        runtime=getattr(m,'ReviewRuntime',None)
        def review(*a):
            v=runtime(*a);dbs.append(v.db);return v
        patches={'request':request,'walkin_stage_tick':lambda *a,**k:{'sent':0},'AckStore':ack}
        if runtime:patches['ReviewRuntime']=review
        with patch.multiple(m,**patches), patch.object(sys,'argv',['uploader','--root',str(root),'--once']),patch.object(builtins,'input',return_value='fake'),patch.object(m.getpass,'getpass',return_value='fake'),contextlib.redirect_stdout(io.StringIO()) as out, warnings.catch_warnings():
            # The unchanged legacy rows() uses SQLite's context manager without close().
            warnings.simplefilter('ignore',ResourceWarning);m.main()
        for d in dbs:d.close()
        return calls,out.getvalue()
    def test_old_new_sale_payload_equal(self):
        with tempfile.TemporaryDirectory() as d:
            old=load('old','original_upload_v112.py');new=load('new','KeunsonUpload_V1_7.py')
            a,_=self.cycle(old,self.setup_root(Path(d)/'old'));b,out=self.cycle(new,self.setup_root(Path(d)/'new'))
            sales=lambda c:[p for p in c if p[0].startswith('/rest/v1/printer_orders_v14?')]
            self.assertEqual(sales(a),sales(b));self.assertEqual(len(sales(b)),1)
            self.assertIn('acknowledged: 1 local: 1',out);self.assertTrue(any(p[0].endswith('ks_sync_order_reviews_v113') for p in b))
    def test_restart_does_not_resend_unchanged(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');root=self.setup_root(d);self.cycle(m,root);calls,out=self.cycle(m,root)
            self.assertEqual([p[0] for p in calls],['/auth/v1/token?grant_type=password']);self.assertIn('acknowledged: 0 local: 1',out)
    def test_review_failure_keeps_sales_ack_and_local_review(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');root=self.setup_root(d);_,out=self.cycle(m,root,True)
            self.assertIn('Review sync failed:',out);self.assertIn('acknowledged: 1 local: 1',out)
            with closing(sqlite3.connect(next((root/'db').glob('order_review_v113_*.sqlite')))) as db:
                self.assertEqual(db.execute('select count(*) from review_outbox where ack<revision').fetchone()[0],1)
            calls,_=self.cycle(m,root);self.assertFalse(any(p[0].startswith('/rest/v1/printer_orders_v14?') for p in calls));self.assertTrue(any(p[0].endswith('ks_sync_order_reviews_v113') for p in calls))
    def test_no_error_no_review_requests(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');calls,_=self.cycle(m,self.setup_root(d,error=False));self.assertFalse(any('order_review' in p[0] for p in calls))
    def test_kiosk_menu_failure_keeps_amount(self):
        old=load('old','original_upload_v112.py');new=load('new','KeunsonUpload_V1_7.py');r=dict(sale_date='20261203',pos_no='02',create_datetime='20261203043133020001',order_no='000',print_flag='Y',order_print='영수증번호 000001\n2026-12-03 04:31:33\n총합계 9,900\n')
        a=old.parse(r);b=new.parse(r);self.assertEqual(a,b);self.assertEqual(b['state'],'sale');self.assertEqual(b['amount'],9900);self.assertIn('menu_reason',b)
    def test_kiosk_long_option_and_cancel_preserved(self):
        old=load('old','original_upload_v112.py');new=load('new','KeunsonUpload_V1_7.py');s='상품명 수량\n중 1\n9900\n┗땅콩 넣어주세요\nOO 1\n0\n-----\n'
        a=old.parse_kiosk_menu112(s,9900);b=new.parse_kiosk_menu112(s,9900);self.assertEqual(a,b);self.assertIsNone(b[1]);self.assertEqual(b[0][0]['options'][0]['quantity'],1)
        sale=dict(oid='KIOSK:20261203:02:000001',state='sale',amount=9900,ordered_at='2026-12-03T04:31:33+09:00');cancel=dict(sale,state='return',amount=-9900,ordered_at='2026-12-03T04:32:33+09:00');self.assertEqual(old.reconcile([sale,cancel]),new.reconcile([sale,cancel]));self.assertEqual(new.reconcile([sale,cancel])[0][0]['state'],'cancelled')
    def test_pos_actual_date_and_split_payment(self):
        old=load('old','original_upload_v112.py');new=load('new','KeunsonUpload_V1_7.py');r=dict(sale_date='20261201',pos_no='01',bill_no='000001',system_datetime='20261202040318',sale_flag='Y',cancel_flag='N',sale_amt=19900,card_amt=10000,cash_amt=9900,total_dc_amt=0,total_amt=19900,slip_cnt=2,org_sale_no=None)
        self.assertEqual(old.normalize(r),new.normalize(r));x=new.normalize(r);self.assertEqual(x['ordered_at'][:10],'2026-12-02');self.assertEqual(x['state'],'active');self.assertEqual(x['sale'],19900)
    def test_actual_menu_error_hook_keeps_financial_candidate(self):
        with tempfile.TemporaryDirectory() as d:
            old=load('old','original_upload_v112.py');m=load('new','KeunsonUpload_V1_7.py');root=Path(d);folder=root/'spool'/'Yogiyo';folder.mkdir(parents=True)
            path=folder/'a.prn';path.write_bytes(b'bad menu');os.utime(path,(1,1));date='2026-12-03T04:31:33+09:00';key=('yogiyo','ABC123456',date);data=[dict(channel=key[0],order_id=key[1],ordered_at=key[2],gross=9900)]
            for x in (old,m):x.receipt_identity=lambda *a:(key[1],key[2],9900);x.extract_items=lambda *a:(_ for _ in ()).throw(ValueError('bad format'))
            before=old.MenuSync(root);after=m.MenuSync(root);self.assertEqual(before.candidates(data),after.candidates(data));self.assertEqual(after.last_failures,{key:(9900,'menu_failed')})
            good=folder/'b.prn';good.write_bytes(b'good menu');os.utime(good,(1,1));items=[dict(name='x',quantity=1,amount=9900,options=[])]
            m.extract_items=lambda raw,*a:items if raw==b'good menu' else (_ for _ in ()).throw(ValueError('bad format'))
            self.assertEqual(len(after.candidates(data)),1);self.assertEqual(after.last_failures,{})
    def test_actual_walkin_review_hook_with_exact_ack(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');root=Path(d);(root/'db').mkdir();runtime=m.ReviewRuntime(root,'owner',lambda *a,**k:None)
            try:
                r=dict(sale_date='20261203',pos_no='02',create_datetime='20261203043133020001',order_no='000',print_flag='Y',order_print='영수증번호 000001\n2026-12-03 04:31:33\n총합계 9,900\n')
                m.read_pos=lambda:[];m.read_kiosk=lambda:[r];m.read_pos_menus=lambda:[];sent=[];health=[]
                def transport(batch):sent.extend(batch);return [{'order_id':x['order_id'],'fingerprint':x['fingerprint']} for x in batch]
                x=m.walkin_stage_tick(root,'owner','token',transport,lambda b:health.extend(b),runtime)
                self.assertEqual(x['sent'],1);self.assertEqual(sent[0]['sale'],9900);self.assertEqual(x['menu_pending'],1);p=runtime.store.pending()[0];self.assertEqual((p['channel'],p['kind'],p['amount'],p['impact']),('kiosk','menu',9900,'included'))
                # A later complete menu with matching ACK resolves only the menu issue.
                r['order_print']+='상품명 수량\n중 1\n9900\n-----\n';runtime.observer.begin_cycle();m.walkin_stage_tick(root,'owner','token',transport,None,runtime);self.assertEqual(runtime.store.open_count(),0)
            finally:runtime.close()
    def test_walkin_source_failure_is_visible(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');root=Path(d);(root/'db').mkdir();runtime=m.ReviewRuntime(root,'owner',lambda *a,**k:None)
            try:
                m.read_pos=lambda:(_ for _ in ()).throw(OSError('mock unavailable'))
                m.read_kiosk=lambda:[];m.read_pos_menus=lambda:[]
                result=m.walkin_stage_tick(root,'owner','token',lambda b:[],None,runtime)
                self.assertTrue(result['blocked']);self.assertEqual(result['failed_sources'],['pos'])
                self.assertEqual(runtime.store.pending()[0]['channel'],'pos');self.assertEqual(runtime.store.pending()[0]['kind'],'capture')
            finally:runtime.close()
    def test_partial_snapshot_preserves_healthy_kiosk_and_skips_health(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');root=Path(d);(root/'db').mkdir();runtime=m.ReviewRuntime(root,'owner',lambda *a,**k:None)
            try:
                m.read_pos=lambda:(_ for _ in ()).throw(OSError('mock unavailable'))
                m.read_pos_menus=lambda: self.fail('unavailable source queried again')
                m.read_kiosk=lambda:[dict(sale_date='20261203',pos_no='02',create_datetime='20261203043133020001',order_no='000',print_flag='Y',order_print='영수증번호 000001\n2026-12-03 04:31:33\n총합계 9,900\n')]
                sent=[];health=[]
                def transport(batch):sent.extend(batch);return [{'order_id':x['order_id'],'fingerprint':x['fingerprint']} for x in batch]
                result=m.walkin_stage_tick(root,'owner','token',transport,lambda b:health.extend(b),runtime)
                self.assertEqual(result['failed_sources'],['pos']);self.assertEqual(result['sent'],1);self.assertEqual(sent[0]['sale'],9900);self.assertEqual(health,[])
                runtime.observer.begin_cycle();m.read_pos=lambda:[];m.read_pos_menus=lambda:[]
                result=m.walkin_stage_tick(root,'owner','token',transport,lambda b:health.extend(b),runtime)
                self.assertFalse(result['blocked']);self.assertEqual(result['sent'],0);self.assertTrue(health)
            finally:runtime.close()
    def test_partial_snapshot_preserves_healthy_pos_and_skips_health(self):
        with tempfile.TemporaryDirectory() as d:
            m=load('new','KeunsonUpload_V1_7.py');root=Path(d);(root/'db').mkdir();runtime=m.ReviewRuntime(root,'owner',lambda *a,**k:None)
            try:
                m.read_pos=lambda:[dict(sale_date='20261201',pos_no='01',bill_no='000001',system_datetime='20261202040318',sale_flag='Y',cancel_flag='N',sale_amt=19900,card_amt=10000,cash_amt=9900,total_dc_amt=0,total_amt=19900,slip_cnt=2,org_sale_no=None)]
                m.read_pos_menus=lambda:[];m.read_kiosk=lambda:(_ for _ in ()).throw(OSError('mock unavailable'))
                sent=[];health=[]
                def transport(batch):sent.extend(batch);return [{'order_id':x['order_id'],'fingerprint':x['fingerprint']} for x in batch]
                result=m.walkin_stage_tick(root,'owner','token',transport,lambda b:health.extend(b),runtime)
                self.assertEqual(result['failed_sources'],['kiosk']);self.assertEqual(result['sent'],1);self.assertEqual(sent[0]['sale'],19900);self.assertEqual(health,[])
            finally:runtime.close()
if __name__=='__main__':unittest.main()
