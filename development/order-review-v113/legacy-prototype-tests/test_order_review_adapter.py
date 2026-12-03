import hashlib,sqlite3,tempfile,unittest
from pathlib import Path
from order_review_core import ReviewStore
from order_review_adapter import inspect_verified_capture,sync_reviews
class AdapterTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);(self.root/'db').mkdir();self.db=sqlite3.connect(':memory:');self.store=ReviewStore(self.db)
 def tearDown(self):self.db.close();self.tmp.cleanup()
 def seed(self,filename,rows):
  with sqlite3.connect(self.root/'db'/filename) as d:
   d.execute('create table processed(hash text,filename text,status text)');d.executemany('insert into processed values(?,?,?)',[(hashlib.sha256(str(i).encode()).hexdigest(),f,s) for i,(f,s) in enumerate(rows)])
 def test_filters(self):
  self.seed('sales_v11.sqlite',[('20261130-a.prn','review:encoding'),('20261203-a.prn','review:encoding'),('20261203-b.prn','review:not_customer_receipt'),('20261203-c.prn','saved'),('20261203-d.prn','conflict_review')]);self.assertEqual(inspect_verified_capture(self.root,self.store)['baemin'],2);self.assertEqual(self.store.open_count(),2);inspect_verified_capture(self.root,self.store);self.assertEqual(self.store.open_count(),2)
 def test_missing_channel_not_falsely_connected(self):
  self.assertEqual(inspect_verified_capture(self.root,self.store),{'baemin':0,'coupang':0});self.assertEqual(self.store.open_count(),0)
 def test_isolated_error(self):
  (self.root/'db'/'sales_v11.sqlite').touch();self.seed('coupang_sales_v12.sqlite',[('20261203-a.prn','review:amount_mismatch')]);self.assertEqual(inspect_verified_capture(self.root,self.store),{'baemin':None,'coupang':1});self.assertEqual(self.store.open_count(),2)
 def test_transport(self):
  self.seed('sales_v11.sqlite',[('20261203-a.prn','review:encoding')]);inspect_verified_capture(self.root,self.store)
  def request(path,payload,token):
   self.assertEqual(path,'/rest/v1/rpc/ks_sync_order_reviews_v113');return payload['batch']
  self.assertEqual(sync_reviews(self.store,request,'mock'),1);self.assertEqual(sync_reviews(self.store,request,'mock'),0)
if __name__=='__main__':unittest.main()
