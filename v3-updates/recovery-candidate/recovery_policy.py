"""Pure policy for a future V3 watchdog and transactional update coordinator.
This file makes no network, process, credential or database mutations.
"""
from dataclasses import dataclass
from enum import Enum

class Action(str, Enum):
    HEALTHY='HEALTHY'
    OBSERVE='OBSERVE'
    RESTART='RESTART'
    ROLLBACK='ROLLBACK'
    OPERATOR='OPERATOR'
    RECONCILE='RECONCILE'

# Explicit recoverable read-side failures, never arbitrary exit codes.
TRANSIENT=frozenset({'LAYOUT_OR_LOADING_UNVERIFIED','READ_SCREEN_RECOVERY_TIMEOUT',
                     'REVIEW_DIALOG_NEEDS_INSPECTION','READ_POPUP_UNRESOLVED',
                     'READ_TIMEOUT','BROWSER_CRASH_VERIFIED','NETWORK_TIMEOUT'})
AUTH=frozenset({'LOGIN_REQUIRED','MANAGEMENT_LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED',
                'PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','READ_POPUP_BLOCKED'})
INSTALL=frozenset({'V3_ENGINE_HASH_MISMATCH','V3_ADAPTER_HASH_MISMATCH','STARTUP_IMPORT_ERROR',
                   'V3_GENERATION_REVIEW_REQUIRED','CANDIDATE_REGRESSION_VERIFIED'})

@dataclass(frozen=True)
class Decision:
    action: Action
    reason: str
    delay_seconds: int=0

@dataclass(frozen=True)
class Incident:
    code: str
    phase: str # read, write, unknown, install, idle
    process_alive: bool
    lock_clear: bool
    write_state: str # clear, pending, unknown
    restarts_last_hour: int=0
    candidate_active: bool=False
    previous_verified: bool=False
    operator_stopped: bool=False

def decide(i):
    if i.operator_stopped:return Decision(Action.OBSERVE,'INTENTIONAL_STOP')
    if i.code in AUTH:return Decision(Action.OPERATOR,'AUTH_OR_SECURITY_REQUIRES_USER')
    if i.write_state!='clear' or i.phase in ('write','unknown'):
        return Decision(Action.RECONCILE,'VERIFY_PRIOR_WRITE_BEFORE_RETRY')
    if i.process_alive:return Decision(Action.OBSERVE,'COLLECTOR_STILL_OWNS_PROCESS')
    if not i.lock_clear:return Decision(Action.OPERATOR,'PROCESS_OR_LOCK_NOT_VERIFIED')
    if i.code in INSTALL:
        if i.candidate_active and i.previous_verified:return Decision(Action.ROLLBACK,'CANDIDATE_REGRESSION')
        return Decision(Action.OPERATOR,'INSTALL_BASELINE_NOT_VERIFIED')
    if i.code not in TRANSIENT:return Decision(Action.OPERATOR,'UNCLASSIFIED_EXIT')
    if i.phase not in ('read','idle'):return Decision(Action.OPERATOR,'UNVERIFIED_READ_PHASE')
    if i.restarts_last_hour>=3:return Decision(Action.OPERATOR,'RESTART_BUDGET_EXHAUSTED')
    return Decision(Action.RESTART,'BOUNDED_TRANSIENT_RECOVERY',(30,120,300)[i.restarts_last_hour])

@dataclass(frozen=True)
class Report:
    task: str
    version: str
    checked_at: float # epoch seconds, not local display time
    code: str
    state: str

EXPECTED={'baemin.ads':'AD_DB_VERIFIED','baemin.reviews':'REVIEW_DB_VERIFIED'}

def candidate_health(reports, version, started_at, now, *, minimum_gap=300, max_age=900):
    """Two distinct actual verified read cycles per required module.
    Old version, old reports and later failures cannot validate a candidate.
    Reports must come from trusted durable observations, not synthetic status writes.
    """
    if not version or started_at>now:return Decision(Action.OBSERVE,'CANDIDATE_START_UNVERIFIED')
    for task,code in EXPECTED.items():
        rows=sorted((r for r in reports if r.task==task and r.version==version and started_at<=r.checked_at<=now),key=lambda r:r.checked_at)
        if not rows:return Decision(Action.OBSERVE,'MISSING_'+task)
        if rows[-1].code!=code or rows[-1].state!='ok':return Decision(Action.OBSERVE,'LATEST_FAILURE_'+task)
        if now-rows[-1].checked_at>max_age:return Decision(Action.OBSERVE,'STALE_'+task)
        # Require two successes after the most recent failure, spaced apart.
        last_bad=max((r.checked_at for r in rows if r.code!=code or r.state!='ok'),default=started_at-1)
        good=sorted({r.checked_at for r in rows if r.code==code and r.state=='ok' and r.checked_at>last_bad})
        if len(good)<2 or good[-1]-good[0]<minimum_gap:return Decision(Action.OBSERVE,'NEED_TWO_CYCLES_'+task)
    return Decision(Action.HEALTHY,'BOTH_MODULES_VERIFIED_TWICE')
