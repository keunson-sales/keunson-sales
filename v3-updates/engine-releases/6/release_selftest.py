import unittest
from adapters.baemin_ads import parse_amounts,find_money
from core import restriction_evidence
class Tests(unittest.TestCase):
    def test_values(self):
        r=parse_amounts('클릭당 희망 광고금액\n540원\n월 예산\n3,000,000원\n월 누적 광고비 531,110원')
        self.assertEqual((r['cpc'],r['monthly_budget'],r['monthly_spend'],r['today_spend']),(540,3000000,531110,None))
    def test_unknown(self):
        r=parse_amounts('예산\n3,000,000원\n사용금액\n531,110원');self.assertEqual(r['unclassified_spend'],531110);self.assertIsNone(r['today_spend']);self.assertIsNone(r['monthly_spend'])
    def test_duplicates(self):self.assertIsNone(find_money('입찰가 540원\n입찰가 370원',['입찰가']))
    def test_missing(self):self.assertIsNone(find_money('입찰가\n다른 항목\n540원',['입찰가']))
    def test_restriction(self):self.assertEqual(restriction_evidence('비정상 동작이 감지되어 잠시 이용이 제한돼요')[0],'PORTAL_RESTRICTED')
from core import PageManager, PilotError, APP
import asyncio
from unittest.mock import AsyncMock, patch

class PageTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.engine = AsyncMock()
        self.engine.pages = {}
        self.engine.responses = {}
        self.manager = PageManager(self.engine)

    async def test_reuse_serialized(self):
        active = 0
        async def run():
            nonlocal active
            async with self.manager.task('management', APP):
                active += 1
                self.assertEqual(active, 1)
                await asyncio.sleep(0)
                active -= 1
        with patch('core.guard', new_callable=AsyncMock):
            await asyncio.gather(run(), run())
        self.assertEqual(self.manager.status()['states']['management'], 'READY')

    async def test_portal_not_opened(self):
        with self.assertRaisesRegex(PilotError, 'PORTAL_AUTOMATION_REVIEW_REQUIRED'):
            async with self.manager.task('baemin.ads', 'https://self.baemin.com'):
                self.fail('unexpected portal task')
        self.engine.page.assert_not_called()

    async def test_block_latched(self):
        with patch('core.guard', new_callable=AsyncMock, side_effect=PilotError('LOGIN_REQUIRED')):
            with self.assertRaisesRegex(PilotError, 'LOGIN_REQUIRED'):
                async with self.manager.task('management', APP):
                    pass
            with self.assertRaisesRegex(PilotError, 'PAGE_REVIEW_REQUIRED'):
                async with self.manager.task('management', APP):
                    pass
        self.engine.page.assert_awaited_once()

    async def test_drain(self):
        await self.manager.close()
        self.engine.close.assert_awaited_once()
        with self.assertRaisesRegex(PilotError, 'ENGINE_DRAINING'):
            async with self.manager.task('management', APP):
                pass


from core import portal_report
class PortalTests(unittest.TestCase):
    def test_manual_only(self):
        r=portal_report(['https://self.baemin.com/shops/123/reviews','https://store.coupangeats.com/merchant/management/reviews','https://ceo.yogiyo.co.kr/reviews'],['1','1','1'])
        self.assertTrue(all(v['code']=='MANUAL_READY' and v['automatic_access']=='NOT_VERIFIED' for v in r['platforms'].values()))
        self.assertFalse(r['portal_requests_by_program'])
    def test_wrong_origin(self):
        r=portal_report(['https://self.baemin.com.example.org/shops/123'],['1','0','0'])
        self.assertEqual(r['platforms']['baemin']['code'],'SCREEN_NOT_CONFIRMED')
    def test_restriction_preserved(self):
        r=portal_report([],['3','2','0'])
        self.assertEqual(r['platforms']['baemin']['code'],'PORTAL_RESTRICTED')
        self.assertEqual(r['platforms']['coupang']['code'],'LOGIN_REQUIRED')
    def test_login_not_ready(self):
        self.assertEqual(portal_report(['https://ceo.yogiyo.co.kr/login'],['0','0','1'])['platforms']['yogiyo']['code'],'SCREEN_NOT_CONFIRMED')
    def test_invalid(self):
        with self.assertRaisesRegex(PilotError,'INVALID_MANUAL_CHOICES'):portal_report([],['1'])


from core import parse_portal_choices, extension_freshness, coupang_saved_data
from datetime import datetime, timezone

class SavedDataTests(unittest.IsolatedAsyncioTestCase):
    def test_choices(self):
        self.assertEqual(parse_portal_choices('131'),['1','3','1'])
        self.assertEqual(parse_portal_choices('1 3 1'),['1','3','1'])

    def test_freshness(self):
        now=datetime(2026,12,16,1,20,tzinfo=timezone.utc)
        self.assertEqual(extension_freshness('DB_VERIFIED','2026-12-16T01:15:00Z',now),'FRESH')
        self.assertEqual(extension_freshness('DB_VERIFIED','2026-12-16T00:15:00Z',now),'STALE')
        self.assertEqual(extension_freshness('PAUSED',None,now),'NOT_VERIFIED')

    async def test_saved_only(self):
        page=AsyncMock()
        page.url=APP
        page.evaluate.return_value={'code':'READ_ONLY','ads':{'code':'PAUSED'},'reviews':None}
        data=await coupang_saved_data(page)
        self.assertEqual(data['portal_requests'],0)
        self.assertEqual(data['remote_commands'],0)
        self.assertFalse(data['db_write'])
        script=page.evaluate.call_args.args[0]
        self.assertNotIn('.update(',script)
        self.assertNotIn('.insert(',script)
        self.assertNotIn('.rpc(',script)
        page.goto.assert_not_called()

    async def test_wrong_origin(self):
        page=AsyncMock()
        page.url='https://store.coupangeats.com/'
        with self.assertRaisesRegex(PilotError,'MANAGEMENT_ORIGIN_REQUIRED'):
            await coupang_saved_data(page)
        page.evaluate.assert_not_called()

if __name__=='__main__':unittest.main()
