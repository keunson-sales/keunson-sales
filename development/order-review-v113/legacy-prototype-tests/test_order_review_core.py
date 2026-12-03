import unittest, sqlite3, tempfile
from pathlib import Path
from order_review_core import ReviewStore, CHANNELS
class Tests(unittest.TestCase):
    def setUp(self):self.db=sqlite3.connect(':memory:');self.s=ReviewStore(self.db)
    def add(self,**kw):return self.s.observe(**(dict(channel='kiosk',identity='event1',kind='menu',reason='menu_failed',impact='included',amount=9900,order_id='000001')|kw))
    def test_channels(self):
        for ch in CHANNELS:self.add(channel=ch)
        self.assertEqual(self.s.open_count(),8)
    def test_duplicate(self):
        self.add();self.add();self.assertEqual(len(self.s.pending()),1);self.assertEqual(self.s.pending()[0]['revision'],1)
    def test_money_preserved(self):
        self.add();self.assertEqual(self.s.pending()[0]['amount'],9900);self.assertEqual(self.s.pending()[0]['impact'],'included')
    def test_unknown(self):
        self.add(kind='money',reason='unknown_amount',impact='held',amount=None);self.assertIsNone(self.s.pending()[0]['amount'])
    def test_separate(self):
        self.add();self.add(kind='money',reason='unknown_amount',impact='held',amount=None);self.assertEqual(self.s.open_count(),2)
    def test_failed_transfer(self):
        self.add()
        def fail(batch):raise OSError()
        with self.assertRaises(OSError):self.s.sync(fail)
        self.assertEqual(len(self.s.pending()),1)
    def test_ack(self):
        self.add();self.assertEqual(self.s.sync(lambda b:b),1);self.assertEqual(self.s.pending(),[]);self.assertEqual(self.s.open_count(),1)
    def test_wrong_ack(self):
        self.add();self.assertEqual(self.s.sync(lambda b:[dict(review_key=b[0]['review_key'],revision=99)]),0);self.assertEqual(len(self.s.pending()),1)
    def test_resolve(self):
        k=self.add();self.s.sync(lambda b:b);self.s.resolve(k,True);self.assertEqual(self.s.open_count(),0);self.assertEqual(self.s.pending()[0]['revision'],2);self.assertEqual(self.db.execute('select count(*) from review_history').fetchone()[0],2)
    def test_unverified(self):
        k=self.add()
        with self.assertRaises(ValueError):self.s.resolve(k)
        self.assertEqual(self.s.open_count(),1)
    def test_reopen(self):
        k=self.add();self.s.resolve(k,True);self.add();self.assertEqual(self.s.open_count(),1);self.assertEqual(self.s.pending()[0]['revision'],3)
    def test_privacy(self):
        self.add(identity='private raw text');self.assertNotIn('private raw text',str(self.s.pending()))
        with self.assertRaises(ValueError):self.add(reason='customer name')
    def test_persistence(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'review.sqlite';db=sqlite3.connect(p);s=ReviewStore(db);s.observe('pos','a','money','unknown_amount','held');db.close();db=sqlite3.connect(p);self.assertEqual(ReviewStore(db).open_count(),1);db.close()
    def test_batch(self):
        for i in range(61):self.add(identity=str(i))
        self.assertEqual(len(self.s.pending()),50);self.s.sync(lambda b:b);self.assertEqual(len(self.s.pending()),11)
    def test_late_ack(self):
        k=self.add()
        def transport(b):self.s.resolve(k,True);return b
        self.s.sync(transport);self.assertEqual(self.s.pending()[0]['revision'],2)
    def test_no_sales_mutation(self):
        self.db.execute('create table orders(amount integer)');self.db.execute('insert into orders values(9900)');self.add();self.s.sync(lambda b:b);self.assertEqual(self.db.execute('select amount from orders').fetchone()[0],9900)
if __name__=='__main__':unittest.main()
