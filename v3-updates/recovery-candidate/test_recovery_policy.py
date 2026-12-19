import unittest
from dataclasses import replace
from recovery_policy import *

class RecoveryPolicyTests(unittest.TestCase):
    def setUp(self):
        self.i=Incident('READ_TIMEOUT','read',False,True,'clear')
        self.rows=[Report(task,'57',t,code,'ok') for task,code in EXPECTED.items() for t in (100,700)]
    def test_restart_backoff(self):
        self.assertEqual([decide(replace(self.i,restarts_last_hour=k)).delay_seconds for k in range(3)],[30,120,300])
    def test_restart_budget(self): self.assertEqual(decide(replace(self.i,restarts_last_hour=3)).action,Action.OPERATOR)
    def test_operator_stop(self): self.assertEqual(decide(replace(self.i,operator_stopped=True)).action,Action.OBSERVE)
    def test_login(self): self.assertEqual(decide(replace(self.i,code='LOGIN_REQUIRED')).action,Action.OPERATOR)
    def test_access(self): self.assertEqual(decide(replace(self.i,code='PORTAL_RESTRICTED')).action,Action.OPERATOR)
    def test_pending_write(self): self.assertEqual(decide(replace(self.i,write_state='pending')).action,Action.RECONCILE)
    def test_unknown_phase(self): self.assertEqual(decide(replace(self.i,phase='unknown')).action,Action.RECONCILE)
    def test_alive(self): self.assertEqual(decide(replace(self.i,process_alive=True)).action,Action.OBSERVE)
    def test_lock(self): self.assertEqual(decide(replace(self.i,lock_clear=False)).action,Action.OPERATOR)
    def test_unclassified(self): self.assertEqual(decide(replace(self.i,code='UNKNOWN')).action,Action.OPERATOR)
    def test_rollback(self): self.assertEqual(decide(replace(self.i,code='STARTUP_IMPORT_ERROR',phase='install',candidate_active=True,previous_verified=True)).action,Action.ROLLBACK)
    def test_no_rollback_login(self): self.assertEqual(decide(replace(self.i,code='LOGIN_REQUIRED',candidate_active=True,previous_verified=True)).action,Action.OPERATOR)
    def test_healthy(self): self.assertEqual(candidate_health(self.rows,'57',99,800).action,Action.HEALTHY)
    def test_old_version(self): self.assertEqual(candidate_health(self.rows,'58',99,800).action,Action.OBSERVE)
    def test_before_start(self): self.assertEqual(candidate_health(self.rows,'57',101,800).action,Action.OBSERVE)
    def test_duplicate(self): self.assertEqual(candidate_health(self.rows[:1]*4+self.rows[2:],'57',99,800).action,Action.OBSERVE)
    def test_later_failure(self): self.assertEqual(candidate_health(self.rows+[Report('baemin.ads','57',750,'ERROR','error')],'57',99,800).action,Action.OBSERVE)
    def test_stale(self): self.assertEqual(candidate_health(self.rows,'57',99,1700).action,Action.OBSERVE)
    def test_one_module(self): self.assertEqual(candidate_health(self.rows[:2],'57',99,800).action,Action.OBSERVE)
if __name__=='__main__':unittest.main()
