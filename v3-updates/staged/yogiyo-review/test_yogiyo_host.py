import unittest
from types import SimpleNamespace
from yogiyo_host import build_runtime, poll_idle

class Tests(unittest.IsolatedAsyncioTestCase):
    async def test_default_disabled(self):
        self.assertIsNone(build_runtime(None,None,state_directory=".",version="test"))
    async def test_missing_verified_screen_disabled(self):
        self.assertIsNone(build_runtime(None,None,state_directory=".",version="test",enabled=True,portal_permission_confirmed=True,order_rpc_verified=True))
    async def test_missing_permission_disabled(self):
        self.assertIsNone(build_runtime(None,None,state_directory=".",version="test",enabled=True,order_rpc_verified=True,screen=SimpleNamespace(live_verified=True)))
    async def test_idle_budget(self):
        class Runtime:
            def __init__(self): self.calls=0
            def align(self, t): self.start=t
            async def poll(self,**kw): self.calls+=1;return "OK"
        r=Runtime()
        a=dict(baemin_cycle_started=0,deadline=600,now=500,stopping=False,critical_work_pending=False)
        self.assertEqual(await poll_idle(r,**a),"DEFERRED")
        self.assertEqual(r.calls,0)
        a["now"]=300
        a["critical_work_pending"]=True
        self.assertEqual(await poll_idle(r,**a),"DEFERRED")
        a["critical_work_pending"]=False
        self.assertEqual(await poll_idle(r,**a),"OK")
        self.assertEqual(r.calls,1)
    async def test_exception_isolated(self):
        class Runtime:
            def align(self,t): pass
            async def poll(self,**kw): raise RuntimeError("mock")
        self.assertEqual(await poll_idle(Runtime(),baemin_cycle_started=0,deadline=600,now=300,stopping=False,critical_work_pending=False),"YOGIYO_TASK_ERROR")

if __name__=="__main__": unittest.main()
