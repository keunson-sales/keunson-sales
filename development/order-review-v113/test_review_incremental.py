import hashlib, sqlite3, tempfile, unittest
from pathlib import Path
from contextlib import contextmanager, closing
from order_review_core import ReviewStore
from order_review_incremental import IncrementalCaptureReviews

class Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);(self.root/'db').mkdir();(self.root/'spool'/'Baemin').mkdir(parents=True)
  self.db=sqlite3.connect(':memory:');self.store=ReviewStore(self.db);self.t=1000
  self.bridge=IncrementalCaptureReviews(self.root,self.store,row_limit=2,watch_limit=1,clock=lambda:self.t)
 def tearDown(self):self.db.close();self.tmp.cleanup()
 @contextmanager
 def source(self,ch='baemin'):
  p=self.root/'db'/('sales_v11.sqlite' if ch=='baemin' else 'coupang_sales_v12.sqlite')
  with closing(sqlite3.connect(p)) as d, d:
   d.execute('create table if not exists processed(hash text primary key,filename text,status text)');yield d
 def add(self,i,status='review:encoding',day='20261203',raw=None,ch='baemin'):
  filename=f'{day}-{i}.prn';digest=hashlib.sha256(raw if raw is not None else str(i).encode()).hexdigest()
  with self.source(ch) as d:d.execute('insert into processed values(?,?,?)',(digest,filename,status))
  if raw is not None:(self.root/'spool'/'Baemin'/filename).write_bytes(raw)
  return digest
 def test_incremental_no_repeat(self):
  for i in range(5):self.add(i)
  self.assertEqual(self.bridge.inspect('baemin')['scanned'],2);self.assertEqual(self.bridge.inspect('baemin')['scanned'],2);self.assertEqual(self.bridge.inspect('baemin')['scanned'],1);self.assertEqual(self.bridge.inspect('baemin')['scanned'],0);self.assertEqual(self.store.open_count(),5)
 def test_past_not_backfilled(self):
  self.add(1,day='20261130');self.add(2);self.assertEqual(self.bridge.inspect('baemin')['scanned'],1);self.assertEqual(self.store.open_count(),1)
 def test_noncustomer_unknown_not_silent(self):
  self.add(1,'review:not_customer_receipt');self.bridge.inspect('baemin');self.assertEqual(self.store.open_count(),1)
 def test_explicit_other_copy(self):
  self.add(1,'review:not_customer_receipt',raw='[매장용]'.encode('cp949'));self.bridge.inspect('baemin');self.assertEqual(self.store.open_count(),0)
 def test_wrong_hash_no_exclusion(self):
  self.add(1,'review:not_customer_receipt');(self.root/'spool'/'Baemin'/'20261203-1.prn').write_bytes('[매장용]'.encode('cp949'));self.bridge.inspect('baemin');self.assertEqual(self.store.open_count(),1)
 def test_verified_recovery_only(self):
  digest=self.add(1);self.bridge.inspect('baemin');
  with self.source() as d:d.execute('update processed set status=? where hash=?',('saved',digest))
  self.t+=901;self.bridge.inspect('baemin');self.assertEqual(self.store.open_count(),1)
  self.t+=901;self.bridge.inspect('baemin',lambda *a:True);self.assertEqual(self.store.open_count(),0)
 def test_watch_bound(self):
  self.add(1);self.add(2);self.bridge.inspect('baemin');self.t+=901;self.assertEqual(self.bridge.inspect('baemin')['watched'],1)
 def test_missing_source_not_healthy(self):
  self.assertFalse(self.bridge.inspect('baemin')['available']);self.assertEqual(self.store.open_count(),0)
 def test_existing_source_failure_isolated(self):
  (self.root/'db'/'sales_v11.sqlite').touch();self.add(1,ch='coupang');r=self.bridge.tick();self.assertFalse(r['baemin']['available']);self.assertTrue(r['coupang']['available']);self.assertEqual(self.store.open_count(),2)
 def test_capture_db_read_only(self):
  self.add(1);p=self.root/'db'/'sales_v11.sqlite';before=p.read_bytes();self.bridge.inspect('baemin');self.assertEqual(p.read_bytes(),before)
 def test_saved_and_test_excluded(self):
  self.add(1,'saved');self.add(2,'review:test_receipt');self.bridge.inspect('baemin');self.assertEqual(self.store.open_count(),0)
 def test_restarts_resume(self):
  self.add(1);self.bridge.inspect('baemin');other=IncrementalCaptureReviews(self.root,self.store);self.assertEqual(other.inspect('baemin')['scanned'],0)
if __name__=='__main__':unittest.main()
