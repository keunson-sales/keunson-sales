import re
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock
from auth_review_recovery import auth_screen_state, photo_evidence_only_failure, collect_known_photo_anchors, store_with_extra_photo_evidence

class E(Exception):
    def __init__(self, code='REVIEW_DB_MAPPING_UNVERIFIED', **details):
        super().__init__(code)
        self.details=details

D=dict(known_verified=1,structured_matches=4,structured_mismatches=0,photo_count_matches=0,photo_count_mismatches=0,missing=2,nonempty_matches=3)
NEW=[{'review_id':'111111111111','structured':{'contents':'test','image_urls':['https://example.test/new']}}]
OLD=[{'review_id':'222222222222','rating':5,'structured':{'contents':'test','image_urls':[]}}]
EXTRA=[{'review_id':'333333333333','rating':5,'structured':{'contents':'test','image_urls':['https://example.test/old']}}]

class Tests(unittest.IsolatedAsyncioTestCase):
    def page(self, counts):
        p=MagicMock();p.url='https://example.test/app';p.locator.return_value.count=AsyncMock(side_effect=counts)
        return p
    async def test_initial_ready(self):
        self.assertEqual(await auth_screen_state(self.page([0]),'https://example.test',lambda x:x.split('/app')[0],re.compile('/login'),sleep=AsyncMock()),'READY')
    async def test_transient(self):
        self.assertEqual(await auth_screen_state(self.page([1,1,0]),'https://example.test',lambda x:x.split('/app')[0],re.compile('/login'),sleep=AsyncMock()),'READY')
    async def test_real_login(self):
        self.assertEqual(await auth_screen_state(self.page([1,1,1]),'https://example.test',lambda x:x.split('/app')[0],re.compile('/login'),pauses=2,sleep=AsyncMock()),'LOGIN_REQUIRED')
    async def test_wrong_origin(self):
        p=self.page([0]);self.assertEqual(await auth_screen_state(p,'https://other.test',lambda x:x.split('/app')[0],re.compile('/login'),sleep=AsyncMock()),'ORIGIN_CHANGED');p.locator.assert_not_called()
    async def test_photo_only(self): self.assertTrue(photo_evidence_only_failure(E(**D),NEW))
    async def test_actual_mismatch(self): self.assertFalse(photo_evidence_only_failure(E(**{**D,'structured_mismatches':1}),NEW))
    async def test_photo_mismatch(self): self.assertFalse(photo_evidence_only_failure(E(**{**D,'photo_count_mismatches':1}),NEW))
    async def test_not_photo(self): self.assertFalse(photo_evidence_only_failure(E(**D),OLD))
    async def test_insert_failure_no_retry(self):
        s=AsyncMock(side_effect=E('REVIEW_DB_INSERT_ERROR',**D));c=AsyncMock(return_value=EXTRA)
        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[OLD[0]['review_id'],EXTRA[0]['review_id']],OLD[0]['review_id'],s,c,E)
        c.assert_not_awaited()
    async def test_original_success(self):
        s=AsyncMock(return_value={'verified_new':1});c=AsyncMock()
        r=await store_with_extra_photo_evidence(NEW,OLD,[],OLD[0]['review_id'],s,c,E)
        self.assertEqual(r,({'verified_new':1},False));c.assert_not_awaited()
    async def test_extra_evidence(self):
        s=AsyncMock(side_effect=[E(**D),{'verified_new':1}]);c=AsyncMock(return_value=EXTRA)
        r=await store_with_extra_photo_evidence(NEW,OLD,[OLD[0]['review_id'],EXTRA[0]['review_id']],OLD[0]['review_id'],s,c,E)
        self.assertEqual(r,({'verified_new':1},True));self.assertEqual(s.await_args.args,(NEW,OLD+EXTRA,[OLD[0]['review_id']]))
    async def test_unresolved(self):
        s=AsyncMock(side_effect=E(**D));c=AsyncMock(return_value=[])
        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[],OLD[0]['review_id'],s,c,E)
        self.assertEqual(s.await_count,1)
    async def test_unknown_anchor(self):
        s=AsyncMock(side_effect=E(**D));c=AsyncMock(return_value=EXTRA)
        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[],OLD[0]['review_id'],s,c,E)
        self.assertEqual(s.await_count,1)
    async def test_retry_still_unverified(self):
        s=AsyncMock(side_effect=[E(**D),E(**D)]);c=AsyncMock(return_value=EXTRA)
        with self.assertRaises(E):await store_with_extra_photo_evidence(NEW,OLD,[EXTRA[0]['review_id']],OLD[0]['review_id'],s,c,E)
        self.assertEqual(s.await_count,2)
    async def test_collect_visible(self):
        p=MagicMock();read=AsyncMock(return_value={'ordered_ids':[OLD[0]['review_id'],EXTRA[0]['review_id']],'cards':OLD+EXTRA})
        self.assertEqual(await collect_known_photo_anchors(p,read,AsyncMock(),[EXTRA[0]['review_id']],[OLD[0]['review_id']],[OLD[0]['review_id']]),EXTRA)
    async def test_collect_continuity(self):
        p=MagicMock();read=AsyncMock(return_value={'ordered_ids':[EXTRA[0]['review_id']],'cards':EXTRA})
        self.assertEqual(await collect_known_photo_anchors(p,read,AsyncMock(),[EXTRA[0]['review_id']],[],[OLD[0]['review_id']]),[])
    async def test_scroll_once(self):
        p=MagicMock();p.mouse.move=AsyncMock();p.mouse.wheel=AsyncMock();loc=p.get_by_text.return_value.filter.return_value;loc.count=AsyncMock(return_value=1);loc.scroll_into_view_if_needed=AsyncMock();loc.bounding_box=AsyncMock(return_value={'x':1,'y':1,'width':10,'height':10})
        read=AsyncMock(side_effect=[{'ordered_ids':[OLD[0]['review_id']],'cards':OLD},{'ordered_ids':[OLD[0]['review_id'],EXTRA[0]['review_id']],'cards':OLD+EXTRA}])
        self.assertEqual(await collect_known_photo_anchors(p,read,AsyncMock(),[EXTRA[0]['review_id']],[OLD[0]['review_id']],[OLD[0]['review_id']],sleep=AsyncMock()),EXTRA)
        p.mouse.wheel.assert_awaited_once_with(0,650)

if __name__=='__main__':unittest.main()
