"""Staged, read-only screen adapter for the shared V3 Yogiyo page.

The host must explicitly enable a live-verified screen. No credentials, portal
clicks, DB writes, popup dismissals or browser lifecycle management here.
"""
import asyncio
from datetime import datetime, timedelta, timezone
from pathlib import Path

from incremental_reader import ScanError

KST = timezone(timedelta(hours=9))
PROOF_KEYS = ("store_verified", "all_reviews", "latest_order")
ROOT = Path(__file__).resolve().parent


def module_expression(name):
    source = (ROOT / name).read_text(encoding="utf-8")
    return "(()=>{const module={exports:{}};const require=undefined;\n" + source + "\nreturn module.exports;})()"


class YogiyoScreen:
    def __init__(self, *, live_verified=False, clock=None, sleep=asyncio.sleep):
        self.live_verified = live_verified is True
        self.clock = clock or (lambda: datetime.now(KST))
        self.sleep = sleep
        self.parser_source = (ROOT / "dom-core-screen-candidate.js").read_text(encoding="utf-8")
        self.runtime = module_expression("screen-runtime-candidate.js")
        self.contract = module_expression("screen-contract.js")
        self.read_expr = "(today)=>(" + self.runtime + ").inspect(globalThis.KSYogiyoCore,(" + self.contract + "),today)"
        self.move_expr = "(mode)=>(" + self.runtime + ").move(globalThis.KSYogiyoCore,mode)"
        self._last = None

    async def _read(self, page):
        await page.evaluate(self.parser_source)
        today = self.clock().astimezone(KST).date().isoformat()
        result = await page.evaluate(self.read_expr, today)
        if not isinstance(result, dict):
            raise ScanError("SCREEN_RESULT_UNVERIFIED")
        if result.get("code") != "SCREEN_CONTRACT_VERIFIED":
            code = result.get("code")
            if code not in {
                "BODY_NOT_READY", "WRONG_SCREEN", "PORTAL_REVIEW_REQUIRED",
                "LOGIN_REQUIRED", "AUTH_SCREEN_UNVERIFIED", "EDITOR_OR_DIALOG_UNVERIFIED",
                "STORE_UNVERIFIED", "FILTER_UNVERIFIED", "DATE_RANGE_UNVERIFIED",
                "DATE_RANGE_INVALID", "DATE_RANGE_TOO_LONG", "DATE_RANGE_NOT_CURRENT",
                "DATE_RANGE_TOO_SHORT", "REVIEW_COUNT_UNVERIFIED", "PARSER_UNVERIFIED",
                "ROWS_NOT_LOADED",
            }:
                code = "SCREEN_RESULT_UNVERIFIED"
            raise ScanError(code)
        if not all(result.get(k) is True for k in PROOF_KEYS):
            raise ScanError("SCREEN_UNVERIFIED")
        if type(result.get("expected")) is not int or not isinstance(result.get("rows"), list):
            raise ScanError("LAYOUT_UNVERIFIED")
        return result

    async def verify_screen(self, page):
        self._last = None
        # A reload can return before the review list has mounted.
        for attempt in range(5):
            try:
                result = await self._read(page)
                break
            except ScanError as exc:
                if str(exc) not in {"BODY_NOT_READY", "ROWS_NOT_LOADED", "REVIEW_COUNT_UNVERIFIED"} or attempt == 4:
                    raise
                await self.sleep(0.8)
        if result.get("at_top") is not True:
            moved = await page.evaluate(self.move_expr, "top")
            if not isinstance(moved, dict) or moved.get("code") != "SCROLL_MOVED":
                raise ScanError("SCROLL_UNVERIFIED")
            await self.sleep(0.6)
            result = await self._read(page)
        if result.get("at_top") is not True:
            raise ScanError("SCROLL_TOP_UNVERIFIED")
        self._last = result
        return {**{k: v for k, v in result.items() if k != "rows"},
                "snapshot_ids": [r.get("id") for r in result["rows"]]}

    async def verify_window(self, page):
        result = await self._read(page)
        self._last = result
        return {**{k: v for k, v in result.items() if k != "rows"},
                "snapshot_ids": [r.get("id") for r in result["rows"]]}

    async def advance(self, page):
        before = self._last or await self._read(page)
        ids = [r.get("id") for r in before["rows"]]
        period = (before.get("range_start"), before.get("range_end"), before["expected"])
        # Only move a verified scroll surface; never skip to the bottom of a virtualized list.
        for _ in range(8):
            moved = await page.evaluate(self.move_expr, "advance")
            if not isinstance(moved, dict) or moved.get("code") != "SCROLL_MOVED":
                raise ScanError("SCROLL_UNVERIFIED")
            for _ in range(4):
                await self.sleep(0.4)
                current = await self._read(page)
                if (current.get("range_start"), current.get("range_end"), current["expected"]) != period:
                    raise ScanError("DATE_OR_FILTER_CHANGED")
                seq = [r.get("id") for r in current["rows"]]
                if seq != ids:
                    if not seq or not ids or seq[0] not in ids:
                        raise ScanError("ORDER_GAP")
                    overlap = min(len(ids) - ids.index(seq[0]), len(seq))
                    if ids[ids.index(seq[0]):ids.index(seq[0])+overlap] != seq[:overlap]:
                        raise ScanError("ORDER_CHANGED")
                    self._last = current
                    return {"expected": current["expected"], "rows": current["rows"]}
            if moved.get("before") == moved.get("after"):
                break
        raise ScanError("SCROLL_NO_PROGRESS")
