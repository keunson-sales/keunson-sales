"""Gen55 isolated reconciliation tests. No browser/network calls."""
import unittest
from unittest.mock import AsyncMock,patch
from pilot import ops
class RecoveryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.assertIsNotNone(ops)
        self.key='2026121700052642'
        self.record={'key':self.key,'text':'Original reply','saved':{'rating':5,'nickname':'test','contents':'review'},'job':{'uid':'owner','request_id':'job','device_id':'device','result':{'clicked':1}}}
        self.page=AsyncMock()
        self.db=AsyncMock()
        self.db.evaluate.return_value=True
        self.checked=AsyncMock()
    def evidence(self,text='Edited reply',answered=True,nickname='test'):
        return AsyncMock(return_value={'cards':[{'review_id':self.key,'rating':5,'structured':{'nickname':nickname,'contents':'review','answered':answered,'reply_original':text}}]})
    async def test_immediate_exact_required(self):
        with patch.object(ops,'seek',new_callable=AsyncMock):
            self.assertFalse(await ops.verify_older_reply(self.page,self.db,self.record,self.checked,self.evidence()))
            self.db.evaluate.assert_not_called()
    async def test_changed_reply_recovery(self):
        with patch.object(ops,'seek',new_callable=AsyncMock),patch.object(ops,'log'):
            self.assertEqual(await ops.readback_reply_targets(self.page,self.db,[self.record],self.checked,self.evidence(),lambda:False,resolve_uncertain=True),1)
        args=self.db.evaluate.call_args_list
        self.assertEqual(args[0].args[1]['actual'],'Edited reply')
        self.assertEqual(args[1].args[1]['result']['code'],'REPLY_PORTAL_CHANGED_VERIFIED')
    async def test_exact_reply(self):
        with patch.object(ops,'seek',new_callable=AsyncMock):
            self.assertTrue(await ops.verify_older_reply(self.page,self.db,self.record,self.checked,self.evidence('Original reply')))
        self.assertEqual(self.record['readback_resolution'],'PORTAL_READBACK_ONLY')
    async def test_unanswered_empty_or_wrong_identity_not_resolved(self):
        with patch.object(ops,'seek',new_callable=AsyncMock):
            for evidence in (self.evidence('',False),self.evidence('',True),self.evidence(nickname='other')):
                self.assertFalse(await ops.verify_older_reply(self.page,self.db,self.record,self.checked,evidence,allow_changed=True))
        self.db.evaluate.assert_not_called()
    async def test_unverified_db_not_resolved(self):
        self.db.evaluate.return_value=False
        with patch.object(ops,'seek',new_callable=AsyncMock),patch.object(ops,'log'):
            self.assertEqual(await ops.readback_reply_targets(self.page,self.db,[self.record],self.checked,self.evidence(),lambda:False,resolve_uncertain=True),0)
        self.assertEqual(self.db.evaluate.await_count,1)
if __name__=='__main__':unittest.main()
