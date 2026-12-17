"""Gen54-compatible integration candidate; no automatic activation.
The host supplies a verified screen adapter and existing shared-engine safe slots.
"""
from pathlib import Path
from urllib.parse import urlsplit
from yogiyo_adapter import YogiyoAdapter
from incremental_reader import IncrementalReader
from management_callbacks import ManagementCallbacks, Checkpoints
from yogiyo_status import YogiyoStatus
from yogiyo_schedule import YogiyoSchedule

MANAGEMENT_URL = "https://keunson-sales.github.io/keunson-sales/"
MANAGEMENT_ORIGIN = "https://keunson-sales.github.io"
# Reserve time before the next main collection cycle. Actual latency still
# requires live validation (DB calls may exceed the scan's soft time budget).
MIN_IDLE_SECONDS = 180

def build_runtime(engine, guard, *, state_directory, version, screen=None,
                  enabled=False, portal_permission_confirmed=False,
                  order_rpc_verified=False, clock=None):
    # Until the real portal and RPC have been verified, this returns None.
    if not (enabled and portal_permission_confirmed and order_rpc_verified):
        return None
    if screen is None or getattr(screen, "live_verified", False) is not True:
        return None
    for name in ("verify_screen", "verify_window", "advance"):
        if not callable(getattr(screen,name,None)):
            return None
    async def get_management_page():
        # Reuse the existing page only. Do not open another browser or tab.
        page=engine.pages.get("management")
        if page is None or page.is_closed():
            raise RuntimeError("MANAGEMENT_NOT_READY")
        return page
    async def guard_management(page):
        await guard(page, MANAGEMENT_ORIGIN)
        if urlsplit(page.url).path.rstrip("/") != "/keunson-sales":
            raise RuntimeError("MANAGEMENT_NOT_READY")
    callbacks=ManagementCallbacks(get_page=get_management_page,guard=guard_management,
                                  checkpoints=Checkpoints(Path(state_directory)/"yogiyo-checkpoints"))
    reader=IncrementalReader(load_state=callbacks.load_state,advance=screen.advance,
                             verify_window=screen.verify_window,commit=callbacks.commit)
    kw={} if clock is None else {"clock":clock}
    adapter=YogiyoAdapter(engine,guard,screen.verify_screen,enabled=True,
                          incremental_reader=reader,**kw)
    report=YogiyoStatus(get_management_page,guard_management,version)
    return YogiyoSchedule(adapter,report,enabled=True,**kw)

async def poll_idle(runtime, *, baemin_cycle_started, deadline, now,
                    stopping, critical_work_pending):
    if runtime is None:
        return "DISABLED"
    if stopping or critical_work_pending or deadline-now < MIN_IDLE_SECONDS:
        return "DEFERRED"
    runtime.align(baemin_cycle_started)
    # Call only from the host-owned idle section, not an independent process.
    try:
        return await runtime.poll(safe_slot=True,stopping=False)
    except Exception:
        return "YOGIYO_TASK_ERROR"
