"""Opt-in Yogiyo scheduling candidate. Host must grant a safe shared-engine slot."""
import asyncio
import re
import time

TASK = 'yogiyo.reviews'
INTERVAL = 600
OFFSET = 300
STATUS_RETRY = 60


def status_for(result):
    code = result.get('code', '') if isinstance(result, dict) else ''
    if code in ('NOT_DUE', 'NOT_ACTIVE'):
        return None
    if code == 'YOGIYO_PROBE_VERIFIED':
        return ('ok', code, result.get('seen'), result.get('newCount'), 0)
    if code == 'YOGIYO_DB_VERIFIED':
        return ('ok', code, result.get('seen'), result.get('newCount'), result.get('changed'))
    if code == 'YOGIYO_DB_PARTIAL':
        return ('error', code, None, None, result.get('changed'))
    reason = result.get('reason', '') if isinstance(result, dict) else ''
    if not isinstance(reason, str) or not re.fullmatch(r'[A-Z_]{1,80}', reason):
        reason = ''
    if code not in ('YOGIYO_BLOCKED', 'YOGIYO_READ_ERROR', 'YOGIYO_SCAN_UNVERIFIED', 'YOGIYO_READ_STAGED'):
        code = 'YOGIYO_RESULT_UNVERIFIED'
    return ('error', reason or code, None, None, None)


class YogiyoSchedule:
    def __init__(self, adapter, report, *, enabled=False, clock=time.monotonic):
        self.adapter = adapter
        self.report = report
        self.enabled = enabled
        self.clock = clock
        self.next_due = None
        self.pending_status = None
        self.status_retry_at = 0
        self.lock = asyncio.Lock()

    def align(self, baemin_cycle_started):
        if self.next_due is None:
            self.next_due = baemin_cycle_started + OFFSET

    async def poll(self, *, safe_slot=False, stopping=False):
        # The host owns the shared management page and prioritizes Baemin jobs.
        # Never create another background task or force-cancel an active DB write.
        if not self.enabled or stopping or not safe_slot or self.lock.locked():
            return 'DEFERRED'
        async with self.lock:
            if self.pending_status is not None and self.clock() >= self.status_retry_at:
                await self._flush_status()
            now = self.clock()
            if self.next_due is None or now < self.next_due:
                return 'NOT_DUE'
            if self.adapter.blocked:
                return 'BLOCKED'
            self.next_due = now + INTERVAL
            try:
                result = await self.adapter.tick()
                status = status_for(result)
            except Exception:
                status = ('error', 'YOGIYO_TASK_ERROR', None, None, None)
            if status is None:
                return 'NOT_ACTIVE'
            self.pending_status = status
            await self._flush_status()
            return status[1]

    async def _flush_status(self):
        self.status_retry_at = self.clock() + STATUS_RETRY
        try:
            # A failed status report must not rerun the collector or affect Baemin.
            acknowledged = await self.report(TASK, *self.pending_status)
            if acknowledged is True:
                self.pending_status = None
        except Exception:
            pass
