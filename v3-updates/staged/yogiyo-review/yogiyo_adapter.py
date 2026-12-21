"""Staged Yogiyo review adapter: read-only, explicitly enabled after verification.
Uses the existing V3 Engine. Never starts or stops the common browser.
"""
import asyncio
import re
import time
from pathlib import Path
from urllib.parse import urlsplit
from incremental_reader import ScanError

KEY = "yogiyo.reviews"
URL = "https://ceo.yogiyo.co.kr/reviews"
INTERVAL = 600
SYNC_INTERVAL = 10800
PAGE_MAX_AGE = 3600
BLOCK_CODES = {"PORTAL_RESTRICTED", "PORTAL_REVIEW_REQUIRED", "LOGIN_REQUIRED", "ORIGIN_OR_AUTH_REQUIRED"}

class YogiyoReadError(Exception):
    pass

class YogiyoAdapter:
    def __init__(self, engine, guard, verify_screen, *, enabled=False, clock=time.monotonic, on_snapshot=None, incremental_reader=None):
        self.engine = engine
        self.guard = guard
        self.verify_screen = verify_screen
        self.enabled = enabled
        self.clock = clock
        self.on_snapshot = on_snapshot
        self.incremental_reader = incremental_reader
        self.page = None
        self.page_opened_at = None
        self.last_attempt = None
        self.last_sync = None
        self.blocked = False
        self.restricted = False
        self.lock = asyncio.Lock()
        self.source = Path(__file__).with_name("dom-core-screen-candidate.js").read_text(encoding="utf-8")

    async def tick(self):
        if not self.enabled or self.blocked or self.lock.locked():
            return {"code": "NOT_ACTIVE"}
        async with self.lock:
            now = self.clock()
            if self.last_attempt is not None and now - self.last_attempt < INTERVAL:
                return {"code": "NOT_DUE"}
            self.last_attempt = now
            try:
                return await self._read()
            except Exception as exc:
                reason = str(exc)
                code = reason if isinstance(exc, (YogiyoReadError, ScanError)) or reason in BLOCK_CODES else type(exc).__name__
                if reason in BLOCK_CODES or reason == "HTTP_RESTRICTED":
                    self.blocked = True
                return {"code": "YOGIYO_BLOCKED" if self.blocked else "YOGIYO_READ_ERROR", "reason": code[:80] if re.fullmatch(r"[A-Z_]{1,80}", code) else type(exc).__name__}

    def observe_response(self, response):
        if urlsplit(response.url).netloc == "ceo.yogiyo.co.kr" and response.status in (403, 429):
            self.restricted = True

    async def checked(self, page, status=None):
        if self.restricted:
            raise YogiyoReadError("HTTP_RESTRICTED")
        await self.guard(page, "https://ceo.yogiyo.co.kr", status)
        if self.restricted:
            raise YogiyoReadError("HTTP_RESTRICTED")

    async def _read(self):
        # Called only inside the adapter lock: never interrupts a read or its sink.
        # Guard before recycling so a restriction/login notice is not discarded.
        if self.page is not None and not self.page.is_closed():
            await self.checked(self.page)
            if self.page_opened_at is not None and self.clock() - self.page_opened_at >= PAGE_MAX_AGE:
                # Close only the owned Yogiyo page, not the persistent context.
                # Engine.page() replaces its closed cached page on the next call.
                await self.page.close()
                self.page = None
                self.page_opened_at = None
        if self.page is None or self.page.is_closed():
            opened_at = self.clock()
            self.page = await self.engine.page(KEY, URL)
            self.page_opened_at = opened_at
            self.page.on("response", self.observe_response)
            status = self.engine.responses.get(KEY)
        else:
            response = await self.page.reload(wait_until="domcontentloaded", timeout=25000)
            status = response.status if response else None
        if status in (403,429):
            raise YogiyoReadError("HTTP_RESTRICTED")
        await self.checked(self.page, status)
        if urlsplit(self.page.url).path.rstrip("/") != "/reviews":
            raise YogiyoReadError("WRONG_SCREEN")
        # Must be supplied by a verified current portal adapter; default is not enabled.
        evidence = await self.verify_screen(self.page)
        if not all(evidence.get(k) is True for k in ("store_verified","all_reviews","latest_order","at_top")):
            raise YogiyoReadError("SCREEN_UNVERIFIED")
        await self.page.evaluate(self.source)
        snap = await self.page.evaluate("""()=>({expected:KSYogiyoCore.total(),rows:KSYogiyoCore.snapshot()})""")
        if not isinstance(snap,dict) or type(snap.get("expected")) is not int or not isinstance(snap.get("rows"),list):
            raise YogiyoReadError("LAYOUT_UNVERIFIED")
        rows = snap["rows"]
        ids = [r.get("id") for r in rows]
        if any(not isinstance(k,str) or not re.fullmatch(r"[0-9]{5,20}",k) for k in ids) or len(set(ids))!=len(ids) or len(ids)>snap["expected"]:
            raise YogiyoReadError("ID_COVERAGE_UNVERIFIED")
        if "expected" in evidence and evidence["expected"] != snap["expected"]:
            raise YogiyoReadError("TOTAL_OR_LAYOUT_CHANGED")
        if "snapshot_ids" in evidence and evidence["snapshot_ids"] != ids:
            raise YogiyoReadError("SCREEN_CHANGED_BEFORE_SCAN")
        if not rows and snap["expected"]:
            raise YogiyoReadError("ROWS_NOT_LOADED")
        if self.incremental_reader is not None:
            async def verify_guard(page):
                await self.checked(page)
                if urlsplit(page.url).path.rstrip("/") != "/reviews":
                    raise YogiyoReadError("WRONG_SCREEN")
            return await self.incremental_reader.run(self.page, snap, evidence=evidence, guard=verify_guard)
        complete = len(rows) == snap["expected"]
        now = self.clock()
        sync = self.last_sync is None or now - self.last_sync >= SYNC_INTERVAL
        if self.on_snapshot is not None:
            result = await self.on_snapshot(rows, complete=complete, sync=sync)
            if not isinstance(result, dict):
                raise YogiyoReadError("SINK_RESULT_INVALID")
            if complete and sync and result.get("code") == "YOGIYO_DB_VERIFIED" and result.get("sync_verified") is True:
                self.last_sync = now
            return result
        return {"code":"YOGIYO_READ_STAGED","expected":snap["expected"],"detected":len(rows),"complete":complete,"db_write":False}
