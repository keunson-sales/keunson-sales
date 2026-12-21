"""Offline Chromium fixture: no remote navigation, account access or DB writes."""
import asyncio
from pathlib import Path
from playwright.async_api import async_playwright

ROOT=Path(__file__).resolve().parent

def expression(name):
    source=(ROOT/name).read_text(encoding="utf-8")
    return "(()=>{const module={exports:{}};const require=undefined;\n"+source+"\nreturn module.exports;})()"

def card(id, nickname, stars):
    return f'''<div class="ReviewItem__Container-fixture">
    <div><h6 class="Typography__StyledTypography-fixture">{nickname}</h6>
    <div class="ReviewItem__RatingContainer-fixture"><div class="RatingGroup__Container-fixture">
    <div role="img" aria-label="rating: {stars} of 5" class="StarRate__Container-fixture">★</div>
    </div><p>2026.12.21</p></div></div>
    <div>주문 메뉴</div><div>닭강정</div><div>리뷰 ID {id}</div>
    <div>맛있어요</div><div>도움이 되었어요.</div>
    <div>사장님</div><div>2026.12.21</div><div>수정 삭제</div><div>감사합니다</div></div>'''

async def main():
    async with async_playwright() as p:
        browser=await p.chromium.launch(channel="chrome",headless=True)
        try:
            page=await browser.new_page()
            # No external requests, even if this fixture is edited in future.
            await page.route("**/*",lambda route:route.abort())
            await page.set_content('''<div role="menu" class="StoreSelector__SelectedStore-fixture">큰손닭강정-권선점
            <p class="StoreSelector__StoreNumber-fixture">ID 1521681</p></div>
            <div class="FilterSet__Container-fixture">
            <select style="display:none"><option selected>최신순</option><option>인기순</option></select>
            직접 설정<input type="text" class="CustomTextField__NativeInput-fixture" value="2026.11.22  ~  2026.12.21">
            <ul><li class="InnerTab__TabItem-fixture expvkr" style="background:white">전체 (2)</li>
            <li class="InnerTab__TabItem-fixture bzuUxY" style="background:transparent">미답변 (0)</li></ul></div>
            <div id="fixture-list">'''+card("12345","고객",5)+"</div>")
            await page.evaluate((ROOT/"dom-core-screen-candidate.js").read_text(encoding="utf-8"))
            runtime=expression("screen-runtime-candidate.js")
            contract=expression("screen-contract.js")
            inspect="()=>("+runtime+").inspect(KSYogiyoCore,("+contract+"),'2026-12-21',document,{origin:'https://ceo.yogiyo.co.kr',pathname:'/reviews'})"
            result=await page.evaluate(inspect)
            assert result["code"]=="SCREEN_CONTRACT_VERIFIED",result.get("code")
            assert result["detected"]==1 and result["expected"]==2
            assert result["range_start"]=="2026-11-22" and result["range_end"]=="2026-12-21"
            assert result["rows"][0]["nickname"]=="고객" and result["rows"][0]["rating"]==5
            assert result["rows"][0]["reply_status"]=="answered"
            await page.locator("#fixture-list").evaluate("(e,s)=>e.insertAdjacentHTML('beforeend',s)",card("12346","김**",4))
            result=await page.evaluate(inspect)
            assert result["detected"]==2 and result["rows"][1]["rating"]==4
            assert not any(x["warnings"] for x in result["rows"])
            # Negative filter test: selection must not silently fall back.
            await page.locator("select").evaluate("e=>e.selectedIndex=1")
            assert (await page.evaluate(inspect))["code"]=="FILTER_UNVERIFIED"
            await page.locator("select").evaluate("e=>e.selectedIndex=0")
            await page.locator("input").evaluate("e=>e.value='2026.11.22 ~ 2026.12.20'")
            assert (await page.evaluate(inspect))["code"]=="DATE_RANGE_NOT_CURRENT"
            c=await page.evaluate("()=>("+contract+").selftest()")
            planner=expression("incremental-plan.js")
            a=await page.evaluate("()=>("+planner+").selftest()")
            b=await page.evaluate("async()=>await ("+expression("scan-sink.js")+").selftest(("+planner+").planScan)")
            m=await page.evaluate("async()=>await ("+expression("management-bridge.js")+").selftest()")
            print(f"YOGIYO_CHROMIUM_FIXTURE_PASSED; JS_SELFTESTS={len(c)+len(a)+len(b)+len(m)}")
        finally:
            await browser.close()

if __name__=="__main__":asyncio.run(main())
