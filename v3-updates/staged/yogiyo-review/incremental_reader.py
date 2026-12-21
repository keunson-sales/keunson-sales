"""Staging browser scan driver. No portal access unless explicitly called by a verified adapter."""
from datetime import datetime, timedelta, timezone
from pathlib import Path
import time

KST = timezone(timedelta(hours=9))
SYNC_SECONDS = 10800

class ScanError(Exception):
    pass

class IncrementalReader:
    def __init__(self, *, load_state, advance, verify_window, commit, clock=None,
                 monotonic=time.monotonic, max_windows=40, max_seconds=90):
        self.load_state = load_state
        self.advance = advance
        self.verify_window = verify_window
        self.commit = commit
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self.monotonic = monotonic
        self.max_windows = max_windows
        self.max_seconds = max_seconds
        self.planner = Path(__file__).with_name("incremental-plan.js").read_text(encoding="utf-8")
        # Execute the checked-in pure planner in the current page, not an external script.
        self.expression = "(args)=>{const module={exports:{}};const require=undefined;\n" + self.planner + "\nreturn module.exports.planScan(args.windows,args.options);}"
 
    async def run(self, page, first, *, evidence, guard):
        if not all(evidence.get(k) is True for k in ("store_verified","all_reviews","latest_order","at_top")):
            raise ScanError("SCREEN_UNVERIFIED")
        state = await self.load_state()
        if not isinstance(state,dict) or not isinstance(state.get("knownIds"),list) or not isinstance(state.get("checkpoint"),dict):
            raise ScanError("CHECKPOINT_UNVERIFIED")
        checkpoint = state["checkpoint"]
        now = self.clock()
        last = checkpoint.get("lastSync")
        if last is None:
            sync = True
        else:
            last_dt = datetime.fromisoformat(last.replace("Z","+00:00"))
            if last_dt.tzinfo is None or last_dt > now:
                raise ScanError("CHECKPOINT_TIME_INVALID")
            sync = (now-last_dt).total_seconds() >= SYNC_SECONDS
        cutoff = (now.astimezone(KST).date()-timedelta(days=2)).isoformat() if sync else None
        expected = first.get("expected")
        if type(expected) is not int or expected < 0:
            raise ScanError("TOTAL_OR_LAYOUT_CHANGED")
        # The real screen contract supplies the observed period and total.
        # Do not advance a checkpoint if midnight or a filter change invalidates them.
        period = (evidence.get("range_start"), evidence.get("range_end"))
        strict_period = any(v is not None for v in period)
        if strict_period:
            if not all(isinstance(v, str) for v in period) or period[1] != now.astimezone(KST).date().isoformat():
                raise ScanError("DATE_RANGE_NOT_CURRENT")
            if evidence.get("expected") != expected:
                raise ScanError("TOTAL_OR_LAYOUT_CHANGED")
            if sync and period[0] > cutoff:
                raise ScanError("SYNC_RANGE_INCOMPLETE")
        options = {"expected":expected,"anchor":checkpoint.get("anchor"),"knownIds":state["knownIds"],"cutoff":cutoff,"atTop":True}
        windows = []
        started = self.monotonic()
        snap = first
        for index in range(self.max_windows):
            if self.monotonic()-started > self.max_seconds:
                raise ScanError("SCAN_TIME_LIMIT")
            await guard(page)
            proof = await self.verify_window(page)
            if not all(proof.get(k) is True for k in ("store_verified","all_reviews","latest_order")):
                raise ScanError("WINDOW_UNVERIFIED")
            if strict_period and (
                (proof.get("range_start"), proof.get("range_end")) != period
                or proof.get("expected") != expected
                or self.clock().astimezone(KST).date().isoformat() != period[1]
            ):
                raise ScanError("DATE_OR_FILTER_CHANGED")
            if not isinstance(snap,dict) or type(snap.get("expected")) is not int or snap["expected"] != expected or not isinstance(snap.get("rows"),list):
                raise ScanError("TOTAL_OR_LAYOUT_CHANGED")
            if "snapshot_ids" in proof and proof["snapshot_ids"] != [r.get("id") for r in snap["rows"]]:
                raise ScanError("SCREEN_CHANGED_BEFORE_SCAN")
            windows.append(snap["rows"])
            plan = await page.evaluate(self.expression, {"windows":windows,"options":options})
            if not isinstance(plan,dict):
                raise ScanError("PLANNER_RESULT_INVALID")
            if plan.get("ready") is True:
                # Final guard prevents committing a scan after the screen is restricted.
                await guard(page)
                if strict_period:
                    final_proof = await self.verify_window(page)
                    if (not all(final_proof.get(k) is True for k in ("store_verified","all_reviews","latest_order"))
                        or (final_proof.get("range_start"), final_proof.get("range_end")) != period
                        or final_proof.get("expected") != expected
                        or self.clock().astimezone(KST).date().isoformat() != period[1]):
                        raise ScanError("DATE_OR_FILTER_CHANGED")
                if self.monotonic()-started > self.max_seconds:
                    raise ScanError("SCAN_TIME_LIMIT")
                return await self.commit(windows=windows, expected=expected, known_ids=state["knownIds"],
                    checkpoint=checkpoint, cutoff=cutoff, observed_at=now.isoformat())
            if plan.get("code") != "SCAN_MORE":
                return {"code":"YOGIYO_SCAN_UNVERIFIED","reason":plan.get("reason"),"checkpointAdvanced":False}
            if index+1 >= self.max_windows:
                break
            # Caller must verify the scroll container and wait for stable DOM.
            next_snap = await self.advance(page)
            if not isinstance(next_snap,dict):
                raise ScanError("SCROLL_UNVERIFIED")
            if [r.get("id") for r in next_snap.get("rows",[]) if isinstance(r,dict)] == [r.get("id") for r in snap["rows"] if isinstance(r,dict)]:
                raise ScanError("SCROLL_NO_PROGRESS")
            snap = next_snap
        raise ScanError("SCAN_WINDOW_LIMIT")
