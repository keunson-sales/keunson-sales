import unittest
from yogiyo_schedule import YogiyoSchedule, status_for

class Adapter:
    blocked = False
    def __init__(self):
        self.calls = 0
        self.result = {'code':'YOGIYO_DB_VERIFIED','seen':2,'newCount':0,'changed':0}
    async def tick(self):
        self.calls += 1
        if self.result['code'] == 'YOGIYO_BLOCKED': self.blocked = True
        return self.result

class Tests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.now = 0
        self.a = Adapter()
        self.reports = []
        self.ack = True
        async def report(*args):
            self.reports.append(args)
            return self.ack
        self.s = YogiyoSchedule(self.a, report, enabled=True, clock=lambda:self.now)
        self.s.align(0)
    async def test_offset_and_interval(self):
        self.now=299; await self.s.poll(safe_slot=True); self.assertEqual(self.a.calls,0)
        self.now=300; await self.s.poll(safe_slot=True); self.assertEqual(self.a.calls,1)
        self.now=899; await self.s.poll(safe_slot=True); self.assertEqual(self.a.calls,1)
        self.now=900; await self.s.poll(safe_slot=True); self.assertEqual(self.a.calls,2)
    async def test_busy_and_stopping(self):
        self.now=300; await self.s.poll(); await self.s.poll(safe_slot=True,stopping=True); self.assertEqual(self.a.calls,0)
        self.now=400; await self.s.poll(safe_slot=True); self.assertEqual(self.s.next_due,1000)
    async def test_disabled(self):
        self.s.enabled=False; self.now=300; await self.s.poll(safe_slot=True); self.assertEqual(self.a.calls,0)
    async def test_zero_reviews_is_ok(self):
        self.now=300; await self.s.poll(safe_slot=True); self.assertEqual(self.reports[-1],('yogiyo.reviews','ok','YOGIYO_DB_VERIFIED',2,0,0))
    async def test_restriction_no_retry(self):
        self.a.result={'code':'YOGIYO_BLOCKED','reason':'PORTAL_RESTRICTED'}
        self.now=300; await self.s.poll(safe_slot=True); self.now=900; await self.s.poll(safe_slot=True)
        self.assertEqual(self.a.calls,1); self.assertEqual(self.reports[-1][2],'PORTAL_RESTRICTED')
    async def test_status_retry_without_collection(self):
        self.ack=False; self.now=300; await self.s.poll(safe_slot=True); self.assertIsNotNone(self.s.pending_status)
        self.ack=True; self.now=301; await self.s.poll(safe_slot=True); self.assertIsNotNone(self.s.pending_status)
        self.now=360; await self.s.poll(safe_slot=True); self.assertEqual(self.a.calls,1); self.assertIsNone(self.s.pending_status)
    async def test_partial_and_read_only_not_ok(self):
        self.assertEqual(status_for({'code':'YOGIYO_DB_PARTIAL'})[0],'error')
        self.assertEqual(status_for({'code':'YOGIYO_READ_STAGED'})[0],'error')
    async def test_no_duplicate_while_busy(self):
        self.now=300
        async with self.s.lock: await self.s.poll(safe_slot=True)
        self.assertEqual(self.a.calls,0)

if __name__=='__main__': unittest.main()
