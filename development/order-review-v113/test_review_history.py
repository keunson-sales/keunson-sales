import sqlite3, unittest
from order_review_core import ReviewStore

class HistoryTests(unittest.TestCase):
    def setUp(self): self.db=sqlite3.connect(':memory:'); self.store=ReviewStore(self.db); self.sent=[]
    def tearDown(self): self.db.close()
    def add(self,identity):return self.store.observe('pos',identity,'money','parse_failed','held')
    def ack(self,batch):self.sent.extend(batch);return batch
    def test_fast_recovery_preserves_open_then_resolved(self):
        k=self.add('a');self.store.resolve(k,verified=True)
        self.assertEqual(self.store.sync(self.ack),1);self.assertEqual(self.sent[0]['status'],'open');self.assertEqual(self.sent[0]['revision'],1)
        self.assertEqual(self.store.sync(self.ack),1);self.assertEqual(self.sent[1]['status'],'resolved');self.assertEqual(self.sent[1]['revision'],2);self.assertEqual(self.store.sync(self.ack),0)
    def test_conflict_does_not_starve_other_order(self):
        k=self.add('a');self.assertEqual(self.store.sync(lambda _:[]),0);self.assertEqual(self.store.last_rejected,1)
        other=self.add('b');self.assertEqual(self.store.sync(self.ack),1);self.assertEqual(self.sent[0]['review_key'],other)
        self.assertEqual(self.store.pending()[0]['review_key'],k);self.assertEqual(self.store.sync(self.ack),0)
        with self.db:self.db.execute('UPDATE review_send_retry SET retry_at=0')
        self.assertEqual(self.store.sync(self.ack),1);self.assertEqual(self.store.pending(),[])
    def test_wrong_revision_not_acknowledged(self):
        k=self.add('a');self.store.resolve(k,verified=True)
        self.assertEqual(self.store.sync(lambda _:[dict(review_key=k,revision=2)]),0);self.assertEqual(self.db.execute('SELECT ack FROM review_outbox').fetchone()[0],0)
    def test_exact_ack_then_next_revision(self):
        k=self.add('a');self.store.sync(self.ack);self.store.resolve(k,verified=True);self.assertEqual(self.store.sync(self.ack),1);self.assertEqual([r['revision'] for r in self.sent],[1,2]);self.assertEqual(self.sent[0]['first_seen'],self.sent[1]['first_seen'])
if __name__=='__main__':unittest.main()
