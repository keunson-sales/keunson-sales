import asyncio
import unittest
from playwright.async_api import async_playwright
from popup_recovery import dismiss_read_popups

class PopupTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.pw=await async_playwright().start()
        self.browser=await self.pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
        self.page=await self.browser.new_page()
    async def asyncTearDown(self):
        await self.browser.close();await self.pw.stop()
    async def run_case(self,html,state,clicks=None,timeout=2):
        await self.page.set_content(html)
        async def verify():pass
        result=await dismiss_read_popups(self.page,verify,timeout=timeout)
        self.assertEqual(result.state,state,result)
        if clicks is not None:self.assertEqual(result.clicks,clicks,result)
    async def test_unknown_text(self):
        await self.run_case('<div role="dialog">처음 보는 행사 문구<button onclick="this.parentElement.remove()">닫기</button></div>','DISMISSED',1)
    async def test_icon(self):
        await self.run_case('<div role="dialog">새 소식<button aria-label="Close popup" onclick="this.parentElement.remove()"><svg width="10" height="10"></svg></button></div>','DISMISSED',1)
    async def test_stack(self):
        await self.run_case('<div role="dialog">하나<button onclick="this.parentElement.remove()">닫기</button></div><div role="dialog">둘<button onclick="this.parentElement.remove()">오늘 하루 보지 않기</button></div>','DISMISSED',2)
    async def test_custom(self):
        await self.run_case('<div class="new-popup" style="position:fixed;top:20px;left:20px;width:250px;height:160px;background:white">새 문구<button data-testid="modal-close" onclick="this.parentElement.remove()">×</button></div>','DISMISSED',1)
    async def test_hidden(self):
        await self.run_case('<div role="dialog" style="display:none">유령<button>닫기</button></div>','CLEAR',0)
    async def test_disappearing(self):
        await self.run_case('<div role="dialog" id="notice">자동 사라짐</div><script>setTimeout(()=>notice.remove(),350)</script>','DISMISSED',0)
    async def test_auth(self):
        await self.run_case('<div role="dialog">본인 인증<button>닫기</button></div>','BLOCKED',0)
    async def test_consent(self):
        await self.run_case('<div role="dialog">필수 약관 동의<button>닫기</button></div>','BLOCKED',0)
    async def test_editor(self):
        await self.run_case('<div role="dialog"><textarea></textarea><button>닫기</button></div>','BLOCKED',0)
    async def test_no_close(self):
        await self.run_case('<div role="dialog">알 수 없는 동작<button>확인</button></div>','UNRESOLVED',0,timeout=.7)
    async def test_submit(self):
        await self.run_case('<form role="dialog">새 문구<button type="submit">닫기</button></form>','UNRESOLVED',0,timeout=.7)
    async def test_sensitive_sibling(self):
        await self.run_case('<div role="dialog">일반<button>닫기</button></div><div role="dialog">결제 정보<button>닫기</button></div>','BLOCKED',0)
    async def test_iframe(self):
        await self.run_case('''<iframe srcdoc='<div role="dialog">새 문구<button onclick="this.parentElement.remove()">닫기</button></div>'></iframe>''','DISMISSED',1)
    async def test_checkbox(self):
        await self.run_case('<div role="dialog">공지<input type="checkbox"><button onclick="this.parentElement.remove()">오늘 하루 보지 않기</button></div>','DISMISSED',1)
    async def test_sensitive_parent(self):
        await self.run_case('<div role="dialog">필수 약관 동의<div role="dialog">새 소식<button>닫기</button></div></div>','BLOCKED',0)
    async def test_unnamed_overlay(self):
        await self.run_case('<div style="position:fixed;inset:20%;background:white">새로운 공지<button onclick="this.parentElement.remove()">닫기</button></div>','DISMISSED',1)
if __name__=='__main__':unittest.main()
