import hashlib, importlib.util, sqlite3, tempfile, unittest
from pathlib import Path
from contextlib import closing
from order_review_core import ReviewStore
from order_review_incremental import IncrementalCaptureReviews, EXTRA_SOURCES
from order_review_runtime import ReviewRuntime

PARSER=Path(__file__).parent/'recovered-originals'/'KeunsonCapture_V1_7.py'
if not PARSER.is_file():PARSER=Path(__file__).parent.parent/'recovered-originals'/'KeunsonCapture_V1_7.py'
spec=importlib.util.spec_from_file_location('extra_original',PARSER)
extra=importlib.util.module_from_spec(spec);spec.loader.exec_module(extra)

class ExtraTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.root=Path(self.tmp.name);(self.root/'db').mkdir();self.db=sqlite3.connect(':memory:');self.store=ReviewStore(self.db);self.t=1000
  self.bridge=IncrementalCaptureReviews(self.root,self.store,row_limit=2,watch_limit=1,clock=lambda:self.t)
  self.path=self.root/'db'/'extra_v17.sqlite'
  with closing(sqlite3.connect(self.path)) as d,d:d.execute('CREATE TABLE processed(channel TEXT,hash TEXT,filename TEXT,status TEXT,PRIMARY KEY(channel,hash))')
 def tearDown(self):self.db.close();self.tmp.cleanup()
 def add(self,ch,i,status,day='20261203',raw=None):
  digest=hashlib.sha256(raw if raw is not None else str(i).encode()).hexdigest();name=f'{day}-{i}.prn'
  with closing(sqlite3.connect(self.path)) as d,d:d.execute('INSERT INTO processed VALUES(?,?,?,?)',(ch,digest,name,status))
  if raw is not None:
   folder=self.root/'spool'/EXTRA_SOURCES[ch];folder.mkdir(parents=True,exist_ok=True);(folder/name).write_bytes(raw)
  return digest,name
 def test_four_channels_shared_cursor_and_read_only(self):
  for i,ch in enumerate(EXTRA_SOURCES):self.add(ch,i,'review_format')
  before=self.path.read_bytes();a=self.bridge.inspect_extra();b=self.bridge.inspect_extra();self.assertEqual(sum(r['scanned'] for r in a.values()),2);self.assertEqual(sum(r['scanned'] for r in b.values()),2);self.assertEqual(self.store.open_count(),4);self.assertEqual(self.path.read_bytes(),before)
  other=IncrementalCaptureReviews(self.root,self.store);self.assertEqual(sum(r['scanned'] for r in other.inspect_extra().values()),0)
 def test_exclusions_and_unknown_channel(self):
  self.add('yogiyo',1,'review_format','20261130');self.add('ddangyo',2,'saved');self.add('naver',3,'excluded_history_or_reprint');self.add('unknown',4,'review_format')
  for _ in range(3):self.bridge.inspect_extra()
  self.assertEqual(self.store.open_count(),0);self.assertFalse(self.bridge.inspect_extra()['special']['available'])
 def test_duplicate_and_unknown_amount_are_distinct(self):
  self.add('yogiyo',1,'duplicate_or_conflict');self.add('naver',2,'review_format');self.bridge.inspect_extra();p={r['channel']:r for r in self.store.pending()}
  self.assertEqual((p['yogiyo']['kind'],p['yogiyo']['impact']),('duplicate','unknown'));self.assertEqual((p['naver']['kind'],p['naver']['impact'],p['naver']['amount']),('money','held',None))
 def test_missing_only_known_source(self):
  self.add('yogiyo',1,'saved');self.bridge.inspect_extra();self.path.unlink();r=self.bridge.inspect_extra();self.assertFalse(r['yogiyo']['available']);self.assertEqual([(p['channel'],p['kind']) for p in self.store.pending()],[('yogiyo','capture')])
 def test_recovery_requires_exact_server_and_ack_with_real_parser(self):
  raw='[고객용] 요기요\n주문번호: FABC123\n주문일자: 2026년 12월 3일(목) 오전 10:00\n배달료: 0\n합계: 9,900\n'.encode('cp949');digest,name=self.add('yogiyo',1,'duplicate_or_conflict',raw=raw);self.bridge.inspect_extra();self.t+=901
  row,_=extra.parse(raw,'yogiyo');sent={('yogiyo','FABC123','2026-12-03T10:00:00+09:00')};calls=[]
  def request(path,token):calls.append(path);return [dict(row,gross=9800)]
  runtime=ReviewRuntime(self.root,'owner',request)
  try:
   self.bridge.inspect_extra(runtime.verifier('t',set(),None,None,extra.parse));self.assertEqual(calls,[]);self.assertEqual(self.store.open_count(),1);self.t+=901
   self.bridge.inspect_extra(runtime.verifier('t',sent,None,None,extra.parse));self.assertEqual(len(calls),1);self.assertEqual(self.store.open_count(),1);self.t+=901
   runtime.request_fn=lambda *a,**k:[row];self.bridge.inspect_extra(runtime.verifier('t',sent,None,None,extra.parse));self.assertEqual(self.store.open_count(),0)
  finally:runtime.close()
 def test_watch_shared_bound(self):
  self.add('naver',1,'duplicate_or_conflict');self.add('special',2,'duplicate_or_conflict');self.bridge.inspect_extra();self.t+=901
  self.assertEqual(sum(r['watched'] for r in self.bridge.inspect_extra(lambda *a:False).values()),1)
if __name__=='__main__':unittest.main()
