import sqlite3,unittest
from order_review_core import ReviewStore
from order_review_observer import ReviewObserver
T='2026-12-03T04:31:33+09:00';K='KIOSK:20261203:02:000001';P='POS:20261203:01:000001'
class ObserverTests(unittest.TestCase):
 def setUp(self):self.db=sqlite3.connect(':memory:');self.s=ReviewStore(self.db);self.o=ReviewObserver(self.s)
 def tearDown(self):self.db.close()
 def walk(self,oid=K,items=None):return dict(oid=oid,source='kiosk' if oid.startswith('KIOSK') else 'pos',state='active',ordered_at=T,sale=9900,items=items or [])
 def test_walkin_menu_preserves_amount_and_verified_impact(self):
  self.o.walkin([], [self.walk()],lambda r:True);r=self.s.pending()[0];self.assertEqual((r['kind'],r['amount'],r['impact']),('menu',9900,'included'))
 def test_walkin_menu_no_ack_no_claim(self):
  self.o.walkin([], [self.walk()],lambda r:False);self.assertEqual(self.s.pending()[0]['impact'],'unknown')
 def test_unresolved_refund_group_stable(self):
  a=dict(oid=K,source='kiosk',state='sale',amount=9900,ordered_at=T,reason='unresolved_refund');b=dict(a,state='return',amount=-2000,ordered_at='2026-12-03T04:33:33+09:00');self.o.walkin([a,b],[],lambda r:False);self.o.walkin([b,a],[],lambda r:False);self.assertEqual(self.s.open_count(),1);self.assertEqual(self.s.pending()[0]['revision'],1);self.assertEqual(self.s.pending()[0]['amount'],9900)
 def test_verified_resolution_and_restart(self):
  self.o.walkin([], [self.walk()],lambda r:True);self.o=ReviewObserver(self.s);self.o.walkin([], [self.walk(items=[{'name':'x'}])],lambda r:False);self.assertEqual(self.s.open_count(),1);self.o.walkin([], [self.walk(items=[{'name':'x'}])],lambda r:True);self.assertEqual(self.s.open_count(),0)
 def test_source_failure_recovery(self):
  self.o.source_failed('pos');self.assertEqual(self.s.open_count(),1);self.o.source_ok('pos');self.assertEqual(self.s.open_count(),0)
 def test_delivery_menu_review_all_six_channels(self):
  keys={(ch,'ABC123456',T):(9900,'menu_failed') for ch in ('baemin','coupang','yogiyo','ddangyo','special','naver')};self.o.delivery(keys,{},set(),set(keys),set(),lambda *a:False);self.assertEqual(self.s.open_count(),6);self.assertTrue(all(r['impact']=='included' for r in self.s.pending()))
 def test_delivery_menu_requires_verified_server_recovery(self):
  k=('baemin','ABC123456',T);self.o.delivery({k:(9900,'menu_failed')},{},set(),{k},set(),lambda *a:False);self.o.delivery({},{k:{}},set(),{k},{k},lambda *a:False);self.assertEqual(self.s.open_count(),1);self.o.delivery({},{k:{}},set(),{k},{k},lambda *a:True);self.assertEqual(self.s.open_count(),0)
 def test_conflict_does_not_auto_resolve(self):
  k=('baemin','ABC123456',T);self.o.delivery({k:(9900,'duplicate_conflict')},{k:{}},{k},{k},{k},lambda *a:True);self.assertEqual(self.s.open_count(),1)
 def test_bounded_changes(self):
  a={('baemin',f'ABC{i}',T):(9900,'menu_failed') for i in range(80)};self.o.delivery(a,{},set(),set(),set(),lambda *a:False);self.assertEqual(self.s.open_count(),50);self.o.begin_cycle();self.o.delivery(a,{},set(),set(),set(),lambda *a:False);self.assertEqual(self.s.open_count(),80)
if __name__=='__main__':unittest.main()
