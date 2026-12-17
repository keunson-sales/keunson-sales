import unittest
from datetime import datetime, timezone
from tempfile import TemporaryDirectory
from unittest.mock import patch
from pathlib import Path
from incremental_reader import IncrementalReader, ScanError
from management_callbacks import Checkpoints, ManagementCallbacks, ManagementError

OWNER='12345678-1234-1234-1234-123456789012'
NOW=datetime(2026,12,17,16,0,tzinfo=timezone.utc)
PROOF=dict.fromkeys(('store_verified','all_reviews','latest_order','at_top'),True)
FIRST={'expected':3,'rows':[{'id':'10003'}]}
SECOND={'expected':3,'rows':[{'id':'10003'},{'id':'10002'},{'id':'10001'}]}
class Page:
    def __init__(self, results): self.results=iter(results); self.calls=[]
    async def evaluate(self, expression, args=None):
        self.calls.append(args); return next(self.results)

class TestReader(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.calls=[]; self.proof=PROOF.copy(); self.next=SECOND; self.state={'knownIds':['10001'],'checkpoint':{'anchor':'10001','lastSync':None}}
        async def load(): return self.state
        async def advance(page): return self.next
        async def verify(page): return self.proof
        async def commit(**kwargs): self.calls.append(kwargs); return {'code':'YOGIYO_DB_VERIFIED'}
        with patch.object(Path,'read_text',return_value='mock planner'):
            self.reader=IncrementalReader(load_state=load,advance=advance,verify_window=verify,commit=commit,clock=lambda:NOW)
    async def guard(self,page): pass
    async def run_scan(self,results,first=FIRST,evidence=PROOF,guard=None):
        return await self.reader.run(Page(results),first,evidence=evidence,guard=guard or self.guard)
    async def test_two_windows_commit_and_kst(self):
        await self.run_scan([{'code':'SCAN_MORE'},{'ready':True}]);self.assertEqual(len(self.calls[0]['windows']),2);self.assertEqual(self.calls[0]['cutoff'],'2026-12-16')
    async def test_recent_sync_not_due(self):
        self.state['checkpoint']['lastSync']=NOW.isoformat();await self.run_scan([{'ready':True}]);self.assertIsNone(self.calls[0]['cutoff'])
    async def test_same_window_stops(self):
        self.next=FIRST
        with self.assertRaisesRegex(ScanError,'SCROLL_NO_PROGRESS'): await self.run_scan([{'code':'SCAN_MORE'}])
        self.assertFalse(self.calls)
    async def test_changed_total_stops(self):
        self.next={**SECOND,'expected':4}
        with self.assertRaisesRegex(ScanError,'TOTAL_OR_LAYOUT_CHANGED'): await self.run_scan([{'code':'SCAN_MORE'}])
        self.assertFalse(self.calls)
    async def test_unverified_window_stops(self):
        self.proof['latest_order']=False
        with self.assertRaisesRegex(ScanError,'WINDOW_UNVERIFIED'): await self.run_scan([])
        self.assertFalse(self.calls)
    async def test_gap_no_commit(self):
        r=await self.run_scan([{'code':'SCAN_UNVERIFIED','reason':'ORDER_GAP'}]);self.assertEqual(r['reason'],'ORDER_GAP');self.assertFalse(self.calls)
    async def test_window_limit(self):
        self.reader.max_windows=1
        with self.assertRaisesRegex(ScanError,'SCAN_WINDOW_LIMIT'): await self.run_scan([{'code':'SCAN_MORE'}])
        self.assertFalse(self.calls)
    async def test_final_guard_blocks_commit(self):
        count=0
        async def guard(page):
            nonlocal count
            count+=1
            if count==2: raise RuntimeError('PORTAL_RESTRICTED')
        with self.assertRaisesRegex(RuntimeError,'PORTAL_RESTRICTED'): await self.run_scan([{'ready':True}],guard=guard)
        self.assertFalse(self.calls)

class TestCheckpoint(unittest.IsolatedAsyncioTestCase):
    async def setup_callbacks(self, response):
        self.tmp=TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.cp=Checkpoints(self.tmp.name)
        self.page=Page([{'owner':OWNER,'knownIds':['10001']},response])
        async def get_page(): return self.page
        async def guard(page): pass
        with patch.object(Path,'read_text',return_value='mock module'):
            self.cb=ManagementCallbacks(get_page=get_page,guard=guard,checkpoints=self.cp)
        self.state=await self.cb.load_state()
    async def commit(self):
        return await self.cb.commit(windows=[FIRST['rows']],expected=3,known_ids=self.state['knownIds'],checkpoint=self.state['checkpoint'],cutoff=None,observed_at=NOW.isoformat())
    async def test_verified_persist_restart(self):
        next_cp={'anchor':'10003','lastSync':None}
        await self.setup_callbacks({'result':{'code':'YOGIYO_DB_VERIFIED','checkpointAdvanced':True},'nextCheckpoint':next_cp})
        await self.commit();self.assertEqual(Checkpoints(self.tmp.name).load(OWNER),next_cp)
    async def test_partial_no_advance(self):
        await self.setup_callbacks({'result':{'code':'YOGIYO_DB_PARTIAL','checkpointAdvanced':False},'nextCheckpoint':None})
        await self.commit();self.assertEqual(self.cp.load(OWNER),self.state['checkpoint'])
    async def test_bad_ack_no_advance(self):
        await self.setup_callbacks({'result':{'code':'YOGIYO_DB_PARTIAL','checkpointAdvanced':True},'nextCheckpoint':{'anchor':'10003','lastSync':None}})
        with self.assertRaisesRegex(ManagementError,'CHECKPOINT_UNVERIFIED'): await self.commit()
        self.assertEqual(self.cp.load(OWNER),self.state['checkpoint'])
    async def test_concurrent_checkpoint_change(self):
        await self.setup_callbacks({});self.cp.save(OWNER,{'anchor':'10002','lastSync':None})
        with self.assertRaisesRegex(ManagementError,'CHECKPOINT_CHANGED'): await self.commit()
    async def test_owner_isolation(self):
        await self.setup_callbacks({});self.cp.save(OWNER,{'anchor':'10002','lastSync':None})
        other='22345678-1234-1234-1234-123456789012';self.assertIsNone(self.cp.load(other)['anchor'])
    async def test_invalid_checkpoint_rejected(self):
        await self.setup_callbacks({})
        with self.assertRaisesRegex(ManagementError,'CHECKPOINT_INVALID'): self.cp.save(OWNER,{'anchor':'bad','lastSync':None})

if __name__=='__main__': unittest.main()
