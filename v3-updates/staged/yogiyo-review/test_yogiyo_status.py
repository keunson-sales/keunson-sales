import unittest
from yogiyo_status import YogiyoStatus

class Tests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.calls=[]
        self.ack=True
        self.blocked=False
        async def get_page(): return self
        async def guard(page):
            if self.blocked: raise RuntimeError('LOGIN_REQUIRED')
        self.report=YogiyoStatus(get_page,guard,'staging')
    async def evaluate(self,expr,row):
        self.calls.append(row)
        return self.ack
    async def test_zero_is_preserved(self):
        self.assertTrue(await self.report('yogiyo.reviews','ok','YOGIYO_DB_VERIFIED',2,0,0))
        self.assertEqual(self.calls[0]['new_count'],0)
    async def test_other_task_rejected(self):
        self.assertFalse(await self.report('baemin.reviews','ok','YOGIYO_DB_VERIFIED'));self.assertFalse(self.calls)
    async def test_invalid_count_rejected(self):
        self.assertFalse(await self.report('yogiyo.reviews','ok','YOGIYO_DB_VERIFIED',-1));self.assertFalse(self.calls)
    async def test_guard_failure(self):
        self.blocked=True
        self.assertFalse(await self.report('yogiyo.reviews','error','LOGIN_REQUIRED'));self.assertFalse(self.calls)
    async def test_ack_required(self):
        self.ack=False
        self.assertFalse(await self.report('yogiyo.reviews','error','YOGIYO_DB_PARTIAL'))

if __name__=='__main__': unittest.main()
