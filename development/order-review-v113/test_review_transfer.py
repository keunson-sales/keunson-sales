import tempfile, unittest
from pathlib import Path
from order_review_runtime import ReviewRuntime

class TransferTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(); self.root=Path(self.temp.name); (self.root/'db').mkdir()
        self.calls=[]; self.actual=[]
        def request(path,token): self.calls.append(path); return self.actual
        self.runtime=ReviewRuntime(self.root,'owner',request)
        self.row=dict(channel='baemin',order_id='ABC123',ordered_at='2026-12-03T10:00:00+09:00',gross=9900,discount=1000,paid=8900,tip=0,delivery_base=None,delivery_discount=None,total=None,discount_known=True)
        self.key=('baemin','ABC123',self.row['ordered_at'])
    def tearDown(self): self.runtime.close(); self.temp.cleanup()
    def due(self):
        with self.runtime.db:self.runtime.db.execute('UPDATE review_transfer_due SET next_check=0')
    def verify(self,sent):
        self.runtime.verifier('t',sent,None,None)
        return self.runtime.reconcile_transfers('t',[self.row],sent)
    def test_normal_no_network(self): self.assertEqual(self.verify({self.key}),0); self.assertEqual(self.calls,[])
    def test_failure_dedup_and_unacked_no_query(self):
        self.runtime.record_transfer_failure([self.row]); self.runtime.record_transfer_failure([self.row]); self.assertEqual(self.runtime.store.open_count(),1)
        self.assertEqual(self.verify(set()),0); self.assertEqual(self.calls,[])
        self.assertEqual(self.runtime.store.pending()[0]['impact'],'unknown')
    def test_ack_requires_server_amount(self):
        self.runtime.record_transfer_failure([self.row]); self.actual=[dict(self.row,paid=9999)]; self.assertEqual(self.verify({self.key}),0); self.assertEqual(self.runtime.store.open_count(),1)
        self.due(); self.actual=[self.row]; self.assertEqual(self.verify({self.key}),1); self.assertEqual(self.runtime.store.open_count(),0)
    def test_missing_fields_not_acknowledged(self):
        self.runtime.record_transfer_failure([self.row]); self.actual=[dict(gross=9900)]; self.assertEqual(self.verify({self.key}),0)
    def test_restart_persistence(self):
        self.runtime.record_transfer_failure([self.row]); self.runtime.close(); self.runtime=ReviewRuntime(self.root,'owner',lambda *a,**k:[self.row]); self.assertEqual(self.verify({self.key}),1)
    def test_shared_budget(self):
        rows=[dict(self.row,order_id='ABC'+str(i)) for i in range(5)]; self.runtime.record_transfer_failure(rows); self.runtime.verify_budget=2
        self.runtime.reconcile_transfers('t',rows,{(r['channel'],r['order_id'],r['ordered_at']) for r in rows}); self.assertEqual(len(self.calls),2)
    def test_pre_cutoff_and_invalid_identity(self):
        self.runtime.record_transfer_failure([dict(self.row,ordered_at='2026-11-30T10:00:00+09:00'),dict(self.row,order_id='invalid id')]); self.assertEqual(self.runtime.store.open_count(),0)
if __name__=='__main__':unittest.main()
