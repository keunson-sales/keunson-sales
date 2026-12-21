"""Offline tests: no browser, network, portal or DB access."""
import asyncio
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from pathlib import Path
from yogiyo_adapter import YogiyoAdapter, KEY, URL

class Clock:
    now = 0
    def __call__(self): return self.now

class FakePage:
    def __init__(self):
        self.url, self.closed, self.reloads = URL, False, 0
        self.notice, self.status = None, 200
        self.listeners = {}
    def on(self, event, callback): self.listeners[event] = callback
    def is_closed(self): return self.closed
    async def close(self): self.closed = True
    async def reload(self, **kwargs):
        self.reloads += 1
        return SimpleNamespace(status=self.status)
    async def evaluate(self, source):
        if 'expected:KSYogiyoCore.total()' in source:
            return {'expected': 1, 'rows': [{'id':'12345'}]}

class FakeEngine:
    def __init__(self):
        self.baemin = FakePage()
        self.pages = {'baemin.reviews': self.baemin}
        self.responses = {}
        self.opens = 0
    async def page(self, key, url):
        assert key == KEY and url == URL
        p = self.pages.get(key)
        if p is None or p.is_closed():
            p = self.pages[key] = FakePage()
            self.responses[key] = p.status
            self.opens += 1
        return p
    async def close(self): raise AssertionError('shared engine closed')

async def guard(page, origin, status=None):
    if page.notice: raise RuntimeError(page.notice)

async def verify(page):
    return dict.fromkeys(('store_verified','all_reviews','latest_order','at_top'), True)

class Lifecycle(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.clock, self.engine = Clock(), FakeEngine()
        self.sync = []
        async def sink(rows, *, complete, sync):
            self.sync.append(sync)
            return {'code':'YOGIYO_DB_VERIFIED','sync_verified':sync and complete}
        with patch.object(Path, 'read_text', return_value='mock parser'):
            self.adapter = YogiyoAdapter(self.engine, guard, verify, enabled=True, clock=self.clock, on_snapshot=sink)
    async def tick(self, t):
        self.clock.now = t
        return await self.adapter.tick()
    async def test_disabled_default_behavior(self):
        self.adapter.enabled = False
        self.assertEqual((await self.tick(0))['code'], 'NOT_ACTIVE')
        self.assertEqual(self.engine.opens, 0)
    async def test_10min_refresh_60min_recycle(self):
        await self.tick(0)
        old = self.adapter.page
        self.assertEqual((await self.tick(599))['code'],'NOT_DUE')
        for t in range(600,3600,600): await self.tick(t)
        self.assertEqual(old.reloads,5)
        self.assertEqual(self.engine.opens,1)
        await self.tick(3600)
        self.assertTrue(old.closed)
        self.assertIsNot(self.adapter.page,old)
        self.assertEqual(self.adapter.page.reloads,0)
        self.assertEqual(self.engine.opens,2)
        self.assertFalse(self.engine.baemin.closed)
    async def test_sync_survives_recycle(self):
        for t in range(0,10801,600): await self.tick(t)
        self.assertEqual(self.sync.count(True),2)
        self.assertEqual(self.adapter.last_sync,10800)
    async def test_restriction_not_recycled(self):
        await self.tick(0)
        old = self.adapter.page
        old.notice = 'PORTAL_RESTRICTED'
        self.assertEqual(await self.tick(3600), {'code':'YOGIYO_BLOCKED','reason':'PORTAL_RESTRICTED'})
        self.assertEqual((await self.tick(4200))['code'],'NOT_ACTIVE')
        self.assertFalse(old.closed)
        self.assertEqual(self.engine.opens,1)
    async def test_http_429_stops(self):
        await self.tick(0)
        self.adapter.page.status = 429
        self.assertEqual((await self.tick(600))['reason'],'HTTP_RESTRICTED')
        self.assertEqual((await self.tick(1200))['code'],'NOT_ACTIVE')
    async def test_async_http_429_stops_only_yogiyo(self):
        await self.tick(0)
        self.adapter.page.listeners['response'](SimpleNamespace(url=URL,status=429))
        self.assertEqual((await self.tick(600))['reason'],'HTTP_RESTRICTED')
        self.assertFalse(self.engine.baemin.closed)
    async def test_closed_page_recovers(self):
        await self.tick(0)
        await self.adapter.page.close()
        await self.tick(600)
        self.assertEqual(self.engine.opens,2)
        self.assertFalse(self.engine.baemin.closed)
    async def test_busy_sink_not_interrupted(self):
        started, release = asyncio.Event(), asyncio.Event()
        async def slow_sink(*args, **kwargs):
            started.set()
            await release.wait()
            return {'code':'YOGIYO_DB_VERIFIED'}
        self.adapter.on_snapshot = slow_sink
        task = asyncio.create_task(self.tick(0))
        await started.wait()
        try:
            self.assertEqual((await self.tick(3600))['code'],'NOT_ACTIVE')
            self.assertFalse(self.adapter.page.closed)
        finally:
            release.set()
            await task
    async def test_screen_requires_verification(self):
        async def bad(page): return {'store_verified':False}
        self.adapter.verify_screen = bad
        self.assertEqual((await self.tick(0))['reason'],'SCREEN_UNVERIFIED')
        self.assertFalse(self.sync)

if __name__ == '__main__': unittest.main()
