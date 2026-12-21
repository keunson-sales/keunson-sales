"""Optional shared-engine integration. No portal reply submission, no extra browser."""
import json
import time
from pathlib import Path
from yogiyo_host import build_runtime, poll_idle, MIN_IDLE_SECONDS
from yogiyo_screen import YogiyoScreen

STORE = "1521681"
CONFIG = "yogiyo-v3-mode.json"
PROOF = "yogiyo-v3-probe.json"

class YogiyoIntegration:
    def __init__(self, engine, guard, *, state_directory, version, clock=time.monotonic):
        self.engine=engine
        self.guard=guard
        self.directory=Path(state_directory)
        self.version=version
        self.clock=clock
        self.runtime=None
        self.mode=None
        self.owner=None
        self.next_check=0

    def requested_mode(self):
        try:
            cfg=json.loads((self.directory/CONFIG).read_text(encoding="utf-8"))
        except (OSError,ValueError):
            return None
        if not isinstance(cfg,dict) or cfg.get("store_id")!=STORE or cfg.get("portal_permission_confirmed") is not True:
            return None
        mode=cfg.get("mode")
        if mode=="probe":
            return mode
        if mode=="collect":
            try:
                proof=json.loads((self.directory/PROOF).read_text(encoding="utf-8"))
            except (OSError,ValueError):
                return None
            if isinstance(proof,dict) and proof.get("version")==self.version and proof.get("store_id")==STORE and proof.get("code")=="YOGIYO_PROBE_VERIFIED" and isinstance(proof.get("owner"),str):
                return mode
        return None

    async def rpc_ready(self):
        page=self.engine.pages.get("management")
        if page is None or page.is_closed():
            return False
        await self.guard(page,"https://keunson-sales.github.io")
        if page.url.rstrip("/").split("?")[0]!="https://keunson-sales.github.io/keunson-sales":
            # URL may include the site's fragment; verify the origin/path separately below.
            from urllib.parse import urlsplit
            u=urlsplit(page.url)
            if u.scheme!="https" or u.netloc!="keunson-sales.github.io" or u.path.rstrip("/")!="/keunson-sales":
                return False
        return await page.evaluate("""async()=>{
          const db=window.__ksRealtimeClient;if(!db)return false;
          const {data:a,error:e}=await db.auth.getUser();
          const {data:o,error:x}=await db.rpc('store_owner_id');
          if(e||x||!a?.user?.id||a.user.id!==o)return false;
          // Empty array: validates RPC and ownership without storing any row.
          const r=await db.rpc('ks_yogiyo_save_order_v3',{p_days:[]});
          return !r.error&&r.data?.saved===0&&r.data?.skipped===0?o:false;
        }""")

    async def poll(self, *, baemin_cycle_started, deadline, stopping, critical_work_pending):
        now=self.clock()
        if stopping or critical_work_pending or deadline-now<MIN_IDLE_SECONDS:
            return "DEFERRED"
        if now>=self.next_check:
            self.next_check=now+60
            desired=self.requested_mode()
            if desired!=self.mode:
                self.runtime=None
                self.mode=None
            if desired and self.runtime is None:
                try:
                    owner=await self.rpc_ready()
                    if not isinstance(owner,str) or not owner:
                        return "YOGIYO_DB_NOT_READY"
                    if desired=="collect" and json.loads((self.directory/PROOF).read_text(encoding="utf-8")).get("owner")!=owner:
                        return "YOGIYO_PROBE_OWNER_CHANGED"
                    self.owner=owner
                    self.runtime=build_runtime(self.engine,self.guard,state_directory=self.directory,
                        version=self.version,screen=YogiyoScreen(live_verified=True),
                        enabled=True,portal_permission_confirmed=True,order_rpc_verified=True,
                        probe_only=desired=="probe",expected_owner=owner,clock=self.clock)
                    if self.runtime is not None:
                        self.mode=desired
                except Exception:
                    return "YOGIYO_INIT_ERROR"
        if self.runtime is None:
            return "DISABLED"
        result=await poll_idle(self.runtime,baemin_cycle_started=baemin_cycle_started,
            deadline=deadline,now=self.clock(),stopping=stopping,critical_work_pending=critical_work_pending)
        if self.mode=="probe" and result=="YOGIYO_PROBE_VERIFIED":
            # Store only version and aggregate success, not review contents or credentials.
            self.directory.mkdir(parents=True,exist_ok=True)
            p=self.directory/PROOF
            t=p.with_suffix(".tmp")
            t.write_text(json.dumps({"version":self.version,"store_id":STORE,"code":result,"owner":self.owner}),encoding="utf-8")
            t.replace(p)
        return result
