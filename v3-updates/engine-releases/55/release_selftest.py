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



from core import screen_state, manual_screen_state
class ScreenResilienceTests(unittest.IsolatedAsyncioTestCase):
    def test_labels_not_position(self):
        for text in ('우리가게클릭\n광고비 100원\n입찰가 370원','입찰가 370원\n다른 메뉴\n광고비 100원\n우리가게클릭'):
            self.assertEqual(screen_state('baemin.ads',text,[],True,True)['state'],'READ_LABELS_PRESENT')
    def test_dialog_never_auto_confirmed(self):
        r=screen_state('baemin.ads','우리가게클릭 광고비', [True],True,True)
        self.assertEqual(r['state'],'DIALOG_REVIEW_REQUIRED');self.assertFalse(r['write_ready'])
    def test_restriction_precedes_dialog(self):
        self.assertEqual(screen_state('yogiyo.reviews','Access Denied',[True],True,True)['state'],'PORTAL_RESTRICTED')
    def test_wrong_store_and_screen(self):
        self.assertEqual(screen_state('yogiyo.reviews','리뷰관리',[],True,False)['state'],'STORE_UNVERIFIED')
        self.assertEqual(screen_state('baemin.reviews','리뷰번호',[],False,True)['state'],'WRONG_SCREEN')
    def test_empty_not_complete(self):
        r=screen_state('yogiyo.reviews','등록된 리뷰가 없습니다',[],True,True)
        self.assertEqual(r['state'],'EMPTY_NOTICE_PRESENT');self.assertFalse(r['coverage_verified'])
    def test_loading_not_empty(self):
        self.assertEqual(screen_state('yogiyo.reviews','불러오는 중',[],True,True)['state'],'LAYOUT_OR_LOADING_UNVERIFIED')
    async def test_manual_no_actions(self):
        page=AsyncMock();page.url='https://ceo.yogiyo.co.kr/reviews'
        # locator() is synchronous in Playwright.
        from unittest.mock import Mock
        page.locator=Mock(return_value=AsyncMock());page.locator.return_value.count.return_value=1
        with patch('core.guard',new_callable=AsyncMock,return_value='큰손닭강정 권선점 리뷰관리'):
            r=await manual_screen_state(page,'yogiyo.reviews',page.url,'큰손닭강정 권선점')
        self.assertEqual(r['state'],'DIALOG_REVIEW_REQUIRED');page.goto.assert_not_called();page.reload.assert_not_called();self.assertFalse(r['db_write'])



import tempfile
from pathlib import Path
from unittest.mock import Mock
from core import settlement_record, stage_settlement, capture_settlement
T='큰손닭강정 권선점\n주문번호\nABC123\n주문일시\n2026.12.15 12:00\n주문금액\n19,900원\n입금예정금액\n12,345원'
D='2026-12-15'; S='큰손닭강정 권선점'
class SettlementTests(unittest.IsolatedAsyncioTestCase):
    def test_parse(self):
        self.assertEqual(settlement_record(T,D,S),{'order_id':'ABC123','order_date':D,'gross':19900,'net':12345})
    def test_wrong_day(self):
        with self.assertRaisesRegex(PilotError,'ORDER_DATE_MISMATCH'): settlement_record(T,'2026-12-14',S)
    def test_wrong_store(self):
        with self.assertRaisesRegex(PilotError,'STORE_UNVERIFIED'): settlement_record(T,D,'다른 매장')
    def test_multiple(self):
        with self.assertRaisesRegex(PilotError,'SETTLEMENT_FIELD_UNVERIFIED'): settlement_record(T+'\n'+T,D,S)
    def test_incomplete(self):
        with self.assertRaisesRegex(PilotError,'SETTLEMENT_FIELD_UNVERIFIED'): settlement_record(T.replace('12,345원',''),D,S)
    def test_blocked(self):
        with self.assertRaisesRegex(PilotError,'PORTAL_RESTRICTED'): settlement_record(T+'\nAccess Denied',D,S)
    def test_stage(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'stage.sqlite';r=settlement_record(T,D,S)
            self.assertEqual(stage_settlement(r,'123',p)['count'],1)
            self.assertEqual(stage_settlement(r,'123',p)['state'],'ALREADY_STAGED')
            with self.assertRaisesRegex(PilotError,'STAGED_ORDER_CONFLICT'): stage_settlement({**r,'net':123},'123',p)
            self.assertFalse(stage_settlement(r,'123',p)['db_write'])
    async def test_read_only_page(self):
        p=AsyncMock();p.url='https://self.baemin.com/orders/history';p.locator=Mock(return_value=AsyncMock());p.locator.return_value.count.return_value=0
        with patch('core.guard',new_callable=AsyncMock,return_value=T),patch('core.stage_settlement',return_value={'count':1}):
            self.assertEqual((await capture_settlement(p,{'baemin':{'store_name':S,'shop_id':'123'}},D))['count'],1)
        p.goto.assert_not_called();p.reload.assert_not_called();p.locator.return_value.click.assert_not_called()



from core import observe_order_list, settlement_progress, capture_order_list
def order_list_row(i,day=D,store=S):return f'{store}\n주문번호 {i}\n주문일시 {day} 12:00'
class ProgressTests(unittest.IsolatedAsyncioTestCase):
    def test_seen_and_missing(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'stage.sqlite'
            r=observe_order_list([order_list_row('ABC123'),order_list_row('ABC124'),order_list_row('ABC123')],D,S,'123',p)
            self.assertEqual((r['observed_count'],r['missing_count']),(2,2))
            stage_settlement({'order_id':'ABC123','order_date':D,'gross':19900,'net':12345},'123',p)
            r=settlement_progress('123',D,p)
            self.assertEqual((r['matched_count'],r['missing_count'],r['gross']),(1,1,19900))
            self.assertFalse(r['coverage_verified']);self.assertFalse(r['db_write'])
    def test_wrong_date_store(self):
        with tempfile.TemporaryDirectory() as tmp:
            p=Path(tmp)/'stage.sqlite'
            r=observe_order_list([order_list_row('ABC123'),order_list_row('ABC124','2026-12-14'),order_list_row('ABC125',store='다른 매장')],D,S,'123',p)
            self.assertEqual((r['observed_count'],r['unverified_rows']),(1,2))
    def test_restricted(self):
        with self.assertRaisesRegex(PilotError,'PORTAL_RESTRICTED'):observe_order_list(['Access Denied'],D,S,'123')
    def test_unverified(self):
        with self.assertRaisesRegex(PilotError,'ORDER_LIST_UNVERIFIED'):observe_order_list(['주문번호 ABC123'],D,S,'123')
    async def test_popup(self):
        p=AsyncMock();p.url='https://self.baemin.com/orders/history';p.locator=Mock(return_value=AsyncMock());p.locator.return_value.count.return_value=1
        with patch('core.guard',new_callable=AsyncMock):
            with self.assertRaisesRegex(PilotError,'DIALOG_REVIEW_REQUIRED'):await capture_order_list(p,{'baemin':{'store_name':S,'shop_id':'123'}},D)
        p.goto.assert_not_called();p.reload.assert_not_called()




from core import parse_order_table
class OrderTableTests(unittest.TestCase):
    def test_screenshot_layout(self):
        rows=[['주문번호','주문시각','광고·서비스','결제타입'],['배달완료\nT2IU0001MFH1','2026. 12. 15. (화)\n오후 11:58:10','배민배달','바로결제'],['주문정보']]
        ids,verified,rejected=parse_order_table(rows,'2026-12-15','큰손닭강정 권선점')
        self.assertEqual(ids,{'T2IU0001MFH1'});self.assertEqual(verified,set());self.assertEqual(rejected,0)
    def test_reordered_headers(self):
        rows=[['가게명','주문시각','주문번호'],['큰손닭강정 권선점','2026. 12. 15.','ABC123'],['다른 가게','2026. 12. 15.','ABC124'],['큰손닭강정 권선점','2026. 12. 14.','ABC125']]
        ids,verified,rejected=parse_order_table(rows,'2026-12-15','큰손닭강정 권선점')
        self.assertEqual(ids,{'ABC123','ABC124'});self.assertEqual(verified,{'ABC123'});self.assertEqual(rejected,1)
    def test_no_header(self):
        self.assertEqual(parse_order_table([['ABC123','2026.12.15']],D,S),(set(),set(),0))



from core import confirmed_table_ids,parse_inline_settlements,settlement_filter_marker,journal_order_ids
class SessionStoreTests(unittest.TestCase):
    def test_no_store_column(self):
        rows=[['주문번호','주문시각'],['배달완료\nABC123','2026. 12. 15. (화)']]
        self.assertEqual(confirmed_table_ids(rows,D,S),({'ABC123'},0))
    def test_store_conflict(self):
        rows=[['주문번호','주문시각','가게명'],['ABC123','2026. 12. 15.','다른 매장']]
        with self.assertRaisesRegex(PilotError,'STORE_COLUMN_MISMATCH'):confirmed_table_ids(rows,D,S)
    def test_inline_no_store_label(self):
        rows=[['주문번호','주문시각'],['배달완료\nABC123','2026. 12. 15. (화)'],['주문정보\n정산정보\n주문금액\n19,900원\n입금예정금액\n12,345원'],['ABC124','2026. 12. 15.']]
        self.assertEqual(parse_inline_settlements(rows,D,S),([{'order_id':'ABC123','order_date':D,'gross':19900,'net':12345}],0))
    def test_not_payment_as_gross(self):
        rows=[['주문번호','주문시각'],['ABC123','2026.12.15'],['정산정보\n총 결제금액\n19,900원\n입금예정금액\n12,345원']]
        self.assertEqual(parse_inline_settlements(rows,D,S),([],1))
    def test_filter(self):
        self.assertEqual(settlement_filter_marker('음식배달 가게 전체',S),'ALL_FOOD_STORES')
        with self.assertRaisesRegex(PilotError,'STORE_FILTER_UNRECOGNIZED'):settlement_filter_marker('주문내역',S)



from core import full_order_payload,total_on_screen
class BatchTests(unittest.TestCase):
    def test_financial_payload(self):
        rows=[['주문번호','주문시각','수령방법'],['배달완료\nT2IU0001MFH1','2026. 12. 15. (화)\n오후 11:58:10','알뜰배달'],['정산정보\n주문금액\n18,400원\n중개이용료\n-8,299원\n입금예정금액\n10,101원']]
        r,missing=full_order_payload(rows,D,S)
        self.assertEqual(missing,0);self.assertEqual(r[0]['ordered_at'],'2026-12-15 23:58:10');self.assertEqual(r[0]['net'],10101)
        self.assertEqual(total_on_screen('주문 수 39건'),39)
    def test_bad_balance(self):
        rows=[['주문번호','주문시각','수령방법'],['배달완료\nT2IU0001MFH1','2026. 12. 15. (화)\n오후 11:58:10','알뜰배달'],['정산정보\n주문금액\n18,400원\n입금예정금액\n10,101원']]
        self.assertEqual(full_order_payload(rows,D,S),([],1))



class DirectPaymentTests(unittest.TestCase):
    def test_store_direct_payment(self):
        rows=[['주문번호','주문시각','광고·서비스','결제타입','수령방법'],['배달완료\nB2IU000K1I','2026. 12. 15. (화)\n오전 04:03:00','가게배달','만나서결제','배달'],['정산정보\n주문금액\n21,900원\n중개이용료\n-1,489원\n가게배달팁\n3,100원\n(D)부가세\n-149원\n(E)만나서결제금액\n-25,000원\n입금예정금액 (A+B+C+D+E)\n-1,638원']]
        records,missing=full_order_payload(rows,D,S)
        self.assertEqual(missing,0)
        self.assertEqual(records[0]['gross'],21900)
        self.assertEqual(records[0]['net'],-1638)
        self.assertEqual(records[0]['delivery_method'],'가게배달')
        self.assertIn('만나서결제금액\n-25000원',records[0]['raw_settlement_text'])


from core import recovered_ready
class UploadResumeTests(unittest.TestCase):
    def test_complete(self):
        with patch('core.journal_expected',return_value={'A'}),patch('core.batch_read',return_value={'A':{'platform':'baemin','ordered_at':D+' 01:00:00','gross':100,'net':50}}):
            self.assertEqual(recovered_ready('123',D,1)['count'],1)
            with self.assertRaisesRegex(PilotError,'FULL_BATCH_REQUIRED'):recovered_ready('123',D,2)
    def test_missing(self):
        with patch('core.journal_expected',return_value={'A','B'}),patch('core.batch_read',return_value={'A':{}}):
            with self.assertRaisesRegex(PilotError,'FULL_BATCH_REQUIRED'):recovered_ready('123',D,2)

from core import yesterday_heading,verify_yesterday_filter
class YesterdayFilterTests(unittest.TestCase):
    def test_exact_date_and_scope(self):
        body='어제\n2026. 12. 15. (화)\n음식배달 가게 전체\n배달완료\n전체 결제방법\n전체 광고·서비스\n주문번호'
        self.assertTrue(yesterday_heading(body,D))
        self.assertEqual(verify_yesterday_filter(body,D,S,True),'ALL_FOOD_STORES')
        with self.assertRaisesRegex(PilotError,'SINGLE_STORE_CONFIRM_REQUIRED'):verify_yesterday_filter(body,D,S)
        with self.assertRaisesRegex(PilotError,'YESTERDAY_DATE_UNVERIFIED'):verify_yesterday_filter(body,'2026-12-14',S,True)
    def test_wrong_filter(self):
        body='어제\n2026. 12. 15. (화)\n음식배달 가게 전체\n전체 광고·서비스\n주문번호'
        with self.assertRaisesRegex(PilotError,'ORDER_FILTER_UNVERIFIED'):verify_yesterday_filter(body,D,S,True)

from core import default_range_dates,mixed_order_rows,check_page_order
class DefaultRangeTests(unittest.TestCase):
    def test_range(self):
        self.assertEqual(default_range_dates('날짜 직접 선택\n2026. 12. 10. (목) ~ 2026. 12. 16. (수)\n주문번호'),('2026-12-10','2026-12-16'))
        self.assertEqual(default_range_dates('2026. 12. 10~12. 16\n주문번호'),('2026-12-10','2026-12-16'))
    def test_mixed(self):
        rows=[['주문번호','주문시각','수령방법'],['배달완료\nT2IU0001MFH2','2026. 12. 16. (수)\n오전 01:00:00','알뜰배달'],['배달완료\nT2IU0001MFH1','2026. 12. 15. (화)\n오후 11:58:10','알뜰배달'],['정산정보\n주문금액\n18,400원\n중개이용료\n-8,299원\n입금예정금액\n10,101원'],['주문취소\nT2IU0001MFH3','2026. 12. 15. (화)\n오후 10:00:00','알뜰배달'],['배달완료\nT2IU0001MFH4','2026. 12. 14. (월)\n오후 10:00:00','알뜰배달']]
        entries,subset,cancelled=mixed_order_rows(rows,D,S)
        self.assertEqual(len(entries),4)
        self.assertEqual(cancelled,1)
        self.assertEqual(check_page_order(entries),'2026-12-14')
        records,missing=full_order_payload(subset,D,S)
        self.assertEqual(missing,0)
        self.assertEqual([r['order_id'] for r in records],['T2IU0001MFH1'])
        with self.assertRaisesRegex(PilotError,'ORDER_SORT_UNVERIFIED'):check_page_order(entries[::-1])

from core import scheduled_settlement_day,bid_tab_needed
from datetime import datetime, timezone, timedelta
class DailyTaskPolicyTests(unittest.TestCase):
    def test_daily_boundary(self):
        kst=timezone(timedelta(hours=9))
        self.assertIsNone(scheduled_settlement_day(datetime(2026,12,17,4,59,tzinfo=kst)))
        self.assertEqual(scheduled_settlement_day(datetime(2026,12,17,5,0,tzinfo=kst)),'2026-12-16')
        self.assertEqual(scheduled_settlement_day(datetime(2026,12,17,8,54,tzinfo=kst)),'2026-12-16')
        self.assertEqual(scheduled_settlement_day(datetime(2027,1,1,5,0,tzinfo=kst)),'2026-12-31')
    def test_bid_tab_gate(self):
        due={'slot':'a'}
        self.assertFalse(bid_tab_needed(None,None))
        self.assertTrue(bid_tab_needed(None,due))
        self.assertFalse(bid_tab_needed({'slot':'a','code':'BID_APPLIED_VERIFIED'},due))
        self.assertTrue(bid_tab_needed({'slot':'a','code':'BID_RESULT_UNCERTAIN'},None))
        self.assertTrue(bid_tab_needed({'slot':'a','code':'BID_ALREADY_MATCHED'},{'slot':'b'}))


from pilot import review_portal_order_days, save_review_portal_order
class ReviewPortalOrderTests(unittest.IsolatedAsyncioTestCase):
    A='2026121700000011'
    B='2026121700000099'
    C='2026121600000002'
    E='2026121500000003'
    def row(self,key,day=None):
        d=day or key[:4]+'-'+key[4:6]+'-'+key[6:8]
        return {'review_id':key,'created_at_text':d,'rating':5,'unanswered':True,'structured':{'nickname':'test','contents':'test','answered':False,'image_urls':[],'order_count':1,'reply_original':None}}
    def win(self,*keys,top=False):
        return {'ordered_ids':list(keys),'order_at_top':top}
    def test_portal_order_not_id_order(self):
        rows=[self.row(self.B),self.row(self.A),self.row(self.C)]
        self.assertEqual(review_portal_order_days(rows,[self.win(self.A,self.B,self.C,top=True)]),[{'day':'2026-12-17','ids':[self.A,self.B]}])
    def test_scroll_overlap(self):
        rows=[self.row(k) for k in (self.A,self.B,self.C)]
        self.assertEqual(review_portal_order_days(rows,[self.win(self.A,self.B,top=True),self.win(self.B,self.C,self.E)]),[{'day':'2026-12-17','ids':[self.A,self.B]},{'day':'2026-12-16','ids':[self.C]}])
    def test_reordered_overlap_rejected(self):
        rows=[self.row(k) for k in (self.A,self.B,self.C)]
        self.assertEqual(review_portal_order_days(rows,[self.win(self.A,self.B,top=True),self.win(self.B,self.A,self.C)]),[])
    def test_no_boundary_no_save(self):
        self.assertEqual(review_portal_order_days([self.row(self.A),self.row(self.B)],[self.win(self.A,self.B,top=True)]),[])
    def test_missing_or_wrong_date_no_save(self):
        self.assertEqual(review_portal_order_days([self.row(self.A)],[self.win(self.A,self.B,self.C,top=True)]),[])
        self.assertEqual(review_portal_order_days([self.row(self.A),self.row(self.B,'2026-12-16')],[self.win(self.A,self.B,self.C,top=True)]),[])
    def test_not_top_or_wrong_sort(self):
        rows=[self.row(k) for k in (self.A,self.B,self.C)]
        self.assertEqual(review_portal_order_days(rows,[self.win(self.A,self.B,self.C)]),[])
        self.assertEqual(review_portal_order_days(rows,[self.win(self.C,self.A,self.B,top=True)]),[])
    async def test_rpc_failure_does_not_break_collection(self):
        page=AsyncMock()
        page.evaluate.side_effect=RuntimeError('db offline')
        with patch('pilot.log'):
            r=await save_review_portal_order(page,[{'day':'2026-12-17','ids':[self.A]}])
        self.assertEqual(r,{'saved':0,'skipped':1,'code':'REVIEW_ORDER_SAVE_UNVERIFIED'})
    async def test_rpc_verified_result(self):
        page=AsyncMock()
        page.evaluate.return_value={'saved':1,'skipped':0}
        days=[{'day':'2026-12-17','ids':[self.A,self.B]}]
        with patch('pilot.log'):
            self.assertEqual(await save_review_portal_order(page,days),{'saved':1,'skipped':0})
        self.assertEqual(page.evaluate.call_args.args[1],days)
        self.assertIn('ks_save_review_portal_order_v1',page.evaluate.call_args.args[0])
    async def test_empty_no_rpc(self):
        page=AsyncMock()
        self.assertEqual(await save_review_portal_order(page,[]),{'saved':0,'skipped':0})
        page.evaluate.assert_not_called()

if __name__=='__main__':unittest.main()
