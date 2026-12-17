"""Staging management-page callbacks and per-owner atomic checkpoint persistence."""
import hashlib
import json
import os
import re
import tempfile
from pathlib import Path
from datetime import datetime

class ManagementError(Exception):
    pass

def module_expression(name):
    source = Path(__file__).with_name(name).read_text(encoding="utf-8")
    return "(()=>{const module={exports:{}};const require=undefined;\n"+source+"\nreturn module.exports;})()"

def valid_checkpoint(data):
    if not isinstance(data,dict) or set(data)!={"anchor","lastSync"}:
        raise ManagementError("CHECKPOINT_INVALID")
    anchor,last = data["anchor"],data["lastSync"]
    if anchor is not None and (not isinstance(anchor,str) or not re.fullmatch(r"[0-9]{5,20}",anchor)):
        raise ManagementError("CHECKPOINT_INVALID")
    if last is not None:
        if not isinstance(last,str):
            raise ManagementError("CHECKPOINT_INVALID")
        try:
            d=datetime.fromisoformat(last.replace("Z","+00:00"))
        except ValueError:
            raise ManagementError("CHECKPOINT_INVALID") from None
        if d.tzinfo is None:
            raise ManagementError("CHECKPOINT_INVALID")
    return data

class Checkpoints:
    def __init__(self, directory):
        self.directory=Path(directory)
    def path(self, owner):
        if not isinstance(owner,str) or not re.fullmatch(r"[a-fA-F0-9-]{36}",owner):
            raise ManagementError("OWNER_INVALID")
        name=hashlib.sha256(owner.encode()).hexdigest()
        return self.directory / (name+".json")
    def load(self, owner):
        p=self.path(owner)
        if not p.exists():
            return {"anchor":None,"lastSync":None}
        return valid_checkpoint(json.loads(p.read_text(encoding="utf-8")))
    def save(self, owner, data):
        valid_checkpoint(data)
        p=self.path(owner)
        p.parent.mkdir(parents=True,exist_ok=True)
        temp=None
        try:
            with tempfile.NamedTemporaryFile(mode="w",encoding="utf-8",dir=p.parent,delete=False) as f:
                temp=Path(f.name)
                json.dump(data,f,separators=(",",":"))
                f.flush()
                os.fsync(f.fileno())
            os.replace(temp,p)
        finally:
            if temp is not None and temp.exists():
                temp.unlink()

class ManagementCallbacks:
    def __init__(self, *, get_page, guard, checkpoints):
        self.get_page=get_page
        self.guard=guard
        self.checkpoints=checkpoints
        self.state=None
        bridge=module_expression("management-bridge.js")
        planner=module_expression("incremental-plan.js")
        sink=module_expression("scan-sink.js")
        dbbridge=module_expression("db-bridge.js")
        self.read_expr="async()=>{const db=window.__ksRealtimeClient;if(!db)throw Error('MANAGEMENT_NOT_READY');return ("+bridge+").readKnown(db);}"
        self.commit_expr="async args=>{const db=window.__ksRealtimeClient;if(!db)throw Error('MANAGEMENT_NOT_READY');return ("+bridge+").commitManagement(db,args,{planScan:("+planner+").planScan,save:("+dbbridge+").save,commitVerifiedScan:("+sink+").commitVerifiedScan});}"
    async def load_state(self):
        self.state=None
        page=await self.get_page()
        await self.guard(page)
        data=await page.evaluate(self.read_expr)
        if not isinstance(data,dict) or not isinstance(data.get("knownIds"),list):
            raise ManagementError("DB_SEED_UNVERIFIED")
        owner=data.get("owner")
        checkpoint=self.checkpoints.load(owner)
        self.state={"owner":owner,"knownIds":data["knownIds"],"checkpoint":checkpoint}
        return self.state
    async def commit(self, *, windows, expected, known_ids, checkpoint, cutoff, observed_at):
        state=self.state
        self.state=None
        if state is None or state["knownIds"]!=known_ids or state["checkpoint"]!=checkpoint:
            raise ManagementError("SCAN_STATE_MISMATCH")
        if self.checkpoints.load(state["owner"])!=checkpoint:
            raise ManagementError("CHECKPOINT_CHANGED")
        page=await self.get_page()
        await self.guard(page)
        payload={"owner":state["owner"],"knownIds":known_ids,"checkpoint":checkpoint,"windows":windows,
                 "expected":expected,"cutoff":cutoff,"now":observed_at,"atTop":True,"liveVerified":True}
        data=await page.evaluate(self.commit_expr,payload)
        if not isinstance(data,dict) or not isinstance(data.get("result"),dict):
            raise ManagementError("DB_RESULT_UNVERIFIED")
        result=data["result"]
        next_checkpoint=data.get("nextCheckpoint")
        if result.get("checkpointAdvanced") is True:
            if result.get("code")!="YOGIYO_DB_VERIFIED" or next_checkpoint is None:
                raise ManagementError("CHECKPOINT_UNVERIFIED")
            if self.checkpoints.load(state["owner"])!=checkpoint:
                raise ManagementError("CHECKPOINT_CHANGED")
            self.checkpoints.save(state["owner"],next_checkpoint)
        elif next_checkpoint is not None:
            raise ManagementError("CHECKPOINT_UNVERIFIED")
        return result
