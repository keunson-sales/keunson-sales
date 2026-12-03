import tempfile,unittest,hashlib
from pathlib import Path
from order_review_runtime import ReviewRuntime
class Tests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);(self.root/'db').mkdir();self.calls=[];self.clock=0
  def request(path,payload,token):self.calls.append((path,payload,token));return payload['batch']
  self.runtime=ReviewRuntime(self.root,'owner-a',request,lambda:self.clock)
 def tearDown(self):self.runtime.close();self.tmp.cleanup()
 def add(self):return self.runtime.store.observe('baemin','a','money','parse_failed','held')
 def test_no_pending_no_network(self):
  self.runtime.inspect();self.assertEqual(self.runtime.flush('token'),0);self.assertEqual(self.calls,[])
 def test_changed_only(self):
  self.add();self.assertEqual(self.runtime.flush('token'),1);self.add();self.assertEqual(self.runtime.flush('token'),0);self.assertEqual(len(self.calls),1)
 def test_backoff_preserves_records(self):
  self.add();original=self.runtime.request_fn
  def fail(*a):self.calls.append('failure');raise OSError('offline')
  self.runtime.request_fn=fail
  with self.assertRaises(OSError):self.runtime.flush('token')
  self.assertEqual(len(self.runtime.store.pending()),1);self.assertEqual(self.runtime.flush('token'),0);self.assertEqual(len(self.calls),1)
  self.clock=3601;self.runtime.request_fn=original;self.assertEqual(self.runtime.flush('token'),1)
 def test_account_isolation(self):
  self.add();other=ReviewRuntime(self.root,'owner-b',self.runtime.request_fn)
  try:self.assertEqual(other.store.open_count(),0)
  finally:other.close()
 def test_no_raw_identity_transmitted(self):
  self.add();self.runtime.flush('token');self.assertNotIn('filename',str(self.calls));self.assertNotIn('owner-a',str(self.calls))
 def test_recovery_needs_ack_and_exact_server_amount(self):
  p=self.root/'spool'/'Baemin';p.mkdir(parents=True);raw=b'test';filename='20261203-a.prn';(p/filename).write_bytes(raw);digest=hashlib.sha256(raw).hexdigest()
  parse=lambda _:('ABC123456','2026-12-03 10:00:00','kind',9900,0,9900,0,None)
  sent={('baemin','ABC123456','2026-12-03T10:00:00+09:00')}
  calls=[]
  def server(path,token):calls.append(path);return [dict(gross=9900,discount=0,paid=9800,tip=0)]
  self.runtime.request_fn=server
  self.assertFalse(self.runtime.verifier('t',set(),parse,parse)('baemin',digest,filename));self.assertEqual(calls,[])
  self.assertFalse(self.runtime.verifier('t',sent,parse,parse)('baemin',digest,filename));self.assertEqual(len(calls),1)
  self.runtime.request_fn=lambda *a,**k:[dict(gross=9900,discount=0,paid=9900,tip=0)]
  self.assertTrue(self.runtime.verifier('t',sent,parse,parse)('baemin',digest,filename))
 def test_recovery_call_limit(self):
  p=self.root/'spool'/'Baemin';p.mkdir(parents=True);raw=b'test';filename='20261203-a.prn';(p/filename).write_bytes(raw);digest=hashlib.sha256(raw).hexdigest()
  parse=lambda _:('ABC123456','2026-12-03 10:00:00','kind',9900,0,9900,0,None)
  sent={('baemin','ABC123456','2026-12-03T10:00:00+09:00')};calls=[]
  def server(*a,**k):calls.append(1);return []
  self.runtime.request_fn=server;verify=self.runtime.verifier('t',sent,parse,parse)
  for _ in range(5):self.assertFalse(verify('baemin',digest,filename))
  self.assertEqual(len(calls),2)
if __name__=='__main__':unittest.main()
