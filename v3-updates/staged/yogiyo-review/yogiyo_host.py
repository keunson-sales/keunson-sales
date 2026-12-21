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
                  order_rpc_verified=False, probe_only=False, expected_owner=None, clock=None):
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
    async def load_owned():
        state = await callbacks.load_state()
        if expected_owner is not None and state.get('owner') != expected_owner:
            raise RuntimeError('YOGIYO_OWNER_CHANGED')
        return state
    async def load_probe():
        state = await load_owned()
        # Force full current-window coverage in probe mode; no checkpoint is changed.
        return {**state, "checkpoint": {"anchor": None, "lastSync": None}}
    async def commit_probe(*, windows, expected, known_ids, checkpoint, cutoff, observed_at):
        rows = {}
        for window in windows:
            for row in window:
                rows[row["id"]] = row
        if len(rows) != expected:
            return {"code":"YOGIYO_SCAN_UNVERIFIED","reason":"PROBE_COVERAGE_UNVERIFIED"}
        page = await get_management_page()
        await guard_management(page)
        result = await page.evaluate("""async ({rows,owner})=>{
          const db=window.__ksRealtimeClient;
          if(!db)return {code:'MANAGEMENT_NOT_READY'};
          const {data:a,error:e}=await db.auth.getUser();
          const {data:o,error:x}=await db.rpc('store_owner_id');
          if(e||x||!owner||a?.user?.id!==owner||o!==owner)return {code:'OWNER_UNVERIFIED'};
          const ids=rows.map(r=>r.id), found=[];
          for(let i=0;i<ids.length;i+=100){
            const q=await db.from('store_yogiyo_reviews').select('review_id,review_date,rating,nickname').eq('user_id',owner).in('review_id',ids.slice(i,i+100));
            if(q.error||!Array.isArray(q.data))return {code:'PROBE_DB_READ_ERROR'};
            found.push(...q.data);
          }
          const expected=new Map(rows.map(r=>[r.id,r]));
          let matched=0,mismatched=0;
          for(const r of found){
            const p=expected.get(r.review_id);
            if(p&&p.review_date===r.review_date&&p.rating===r.rating&&p.nickname===r.nickname)matched++;
            else mismatched++;
          }
          return {code:mismatched?'PROBE_DB_MAPPING_UNVERIFIED':matched||!rows.length?'YOGIYO_PROBE_VERIFIED':'PROBE_NO_KNOWN_ANCHOR',
                  checked:rows.length,matched,mismatched,newCount:rows.length-found.length};
        }""", {"rows":[{k:r[k] for k in ("id","review_date","rating","nickname")} for r in rows.values()],
               "owner":callbacks.state["owner"]})
        if not isinstance(result,dict) or result.get("code")!="YOGIYO_PROBE_VERIFIED":
            return {"code":"YOGIYO_SCAN_UNVERIFIED","reason":result.get("code","PROBE_RESULT_UNVERIFIED") if isinstance(result,dict) else "PROBE_RESULT_UNVERIFIED"}
        return {**result,"seen":len(rows),"changed":0,"checkpointAdvanced":False}
    reader=IncrementalReader(load_state=load_probe if probe_only else load_owned,advance=screen.advance,
                             verify_window=screen.verify_window,commit=commit_probe if probe_only else callbacks.commit)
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
