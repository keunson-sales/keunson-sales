"""V2.0.66 R7 durable reply dispatch. Preserves R6 pager and never automatically resubmits an interrupted request."""
import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from datetime import datetime
from pathlib import Path

ROOT=Path(r"C:\KeunsonExtension")
HOME=Path(os.environ["LOCALAPPDATA"])/"KeunsonExtensionAuto"
V3_PROFILE=Path(os.environ["LOCALAPPDATA"])/"KeunsonUnifiedV3"/"profiles"/"chromium"
NAME="review/coupang.js"
WORKER="store/mobile-worker-v246.js"
LIFE="store-lifecycle-v246.js"
MARKER="KS_CP_REPLY_ASYNC_ADAPTER_R7"
WORKER_MARKER="KS_CP_REPLY_DURABLE_R7"

ADAPTER=r"""
// KS_CP_REPLY_ASYNC_ADAPTER_R7
let cpR7Active=null;
async function cpR7Progress(phase,page,clicked=0,confirmedClicks=0){
 const r=cpR7Active;if(!r)return;
 await chrome.storage.local.set({[r.key]:{token:r.token,request_id:r.request_id,stage:'RUNNING',phase,page:Number.isInteger(page)?page:0,clicked,confirmedClicks,at:Date.now()}});
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type!=='KS_R7_REGISTER'||sender.id!==chrome.runtime.id)return false;
 const valid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(x);
 if(!valid(m.token)||!valid(m.request_id)||!Array.isArray(m.items)||!m.items.length||m.items.length>20||!Number.isFinite(Date.parse(m.expires_at))||Date.now()>=Date.parse(m.expires_at)){reply({ok:false});return false;}
 if(cpR7Active){reply({ok:cpR7Active.token===m.token,token:m.token});return false;}
 const r={token:m.token,request_id:m.request_id,key:'ks_coupang_reply_result_r7_'+m.token};
 cpR7Active=r;
 (async()=>{
  // A repeated message or page reload must not repeat a possibly submitted job.
  const previous=(await chrome.storage.local.get(r.key))[r.key];
  if(previous){reply({ok:false});return;}
  await cpR7Progress('VALIDATE',0);
  reply({ok:true,token:r.token});
  let response;
  try{response=await cpRemoteRegister(m.items,m.expires_at);}
  catch{response={verified:[],phase:'R7_ADAPTER_INTERRUPTED'};}
  await chrome.storage.local.set({[r.key]:{token:r.token,request_id:r.request_id,stage:'RESULT',response,at:Date.now()}});
  try{await chrome.runtime.sendMessage({type:'KS_R7_WAKE',token:r.token});}catch{}
 })().catch(()=>{try{reply({ok:false});}catch{}});
 return true;
});

"""
WORKER_CODE=r"""
// KS_CP_REPLY_DURABLE_R7
const KS_R7_JOURNAL='ks_coupang_reply_journal_r7',KS_R7_SESSION='ks_coupang_reply_window_r7';
const ksR7Key=r=>'ks_coupang_reply_result_r7_'+r.token;
async function ksR7Get(){return (await chrome.storage.local.get(KS_R7_JOURNAL))[KS_R7_JOURNAL]||null;}
async function ksR7Put(r){await chrome.storage.local.set({[KS_R7_JOURNAL]:r});return r;}
async function ksR7Payload(r){
 const x=(await chrome.storage.local.get(ksR7Key(r)))[ksR7Key(r)];
 return x?.token===r.token&&x.request_id===r.job.request_id?x:null;
}
function ksR7Result(r,response){
 const j=r.job,v=response?.verified;
 if(!Array.isArray(v)||v.length>j.items.length||new Set(v.map(x=>x.id)).size!==v.length||v.some(x=>!j.items.some(y=>y.id===x.id&&y.text===x.text)))throw Error('REPLY_RESPONSE_UNVERIFIED');
 const state=v.length===j.items.length?'done':'uncertain';
 const result={code:state==='done'?'REPLIES_DB_VERIFIED':'PARTIAL_OR_UNCONFIRMED_DO_NOT_RETRY',count:v.length,requested:j.items.length,verified_ids:v.map(x=>x.id)};
 const phase=String(response.phase||''),reason=String(response.error||'');
 if(/^[A-Z_]{1,48}$/.test(phase))result.phase=phase;
 if(/^REPLY_[A-Z_]{1,64}$/.test(reason))result.failure_code=reason;
 if(Number.isInteger(response.page)&&response.page>=0&&response.page<=30)result.page=response.page;
 if(Number.isInteger(response.clicked)&&response.clicked>=0&&response.clicked<=j.items.length)result.clicked=response.clicked;
 if(Number.isInteger(response.confirmedClicks)&&response.confirmedClicks>=0&&response.confirmedClicks<=response.clicked)result.confirmed_clicks=response.confirmedClicks;
 const zero=state==='uncertain'&&v.length===0&&result.clicked===0&&result.confirmed_clicks===0&&['PREFLIGHT_SCAN','PREFLIGHT_RESET'].includes(phase)&&/^REPLY_PAGE_LOADING_[A-Z_]+$/.test(result.failure_code||'');
 if(zero)result.code='ZERO_CLICK_PREFLIGHT_FAILURE';
 return {state:zero?'failed':state,result,safe:zero,verified:v};
}
async function ksR7Close(r){
 if(!r.tab)return;
 const saved=(await chrome.storage.session.get(KS_R7_SESSION))[KS_R7_SESSION];
 if(saved?.token!==r.token||saved.id!==r.tab.id||saved.windowId!==r.tab.windowId)return;
 try{
  const t=await chrome.tabs.get(saved.id),w=await chrome.windows.get(saved.windowId,{populate:true});
  const u=new URL(t.url||'about:blank');
  if(t.windowId===saved.windowId&&w.state==='minimized'&&!w.focused&&w.tabs?.length===1&&w.tabs[0]?.id===saved.id&&u.origin==='https://store.coupangeats.com'&&u.pathname==='/merchant/management/reviews')await chrome.windows.remove(saved.windowId);
 }catch{}
 await chrome.storage.session.remove(KS_R7_SESSION);
}
chrome.windows.onFocusChanged.addListener(id=>{void (async()=>{
 const x=(await chrome.storage.session.get(KS_R7_SESSION))[KS_R7_SESSION];
 if(x?.windowId===id)await chrome.storage.session.remove(KS_R7_SESSION);
})().catch(()=>{});});
function ksR7Outcome(r,state,code){return {...r,stage:'FINISH',outcome:{state,result:{code,count:0,requested:r.job.items.length},safe:false}};}
async function ksR7Finish(dash,cfg,r){
 const o=r.outcome,j=r.job;
 const current=await ksStoreCall(dash,'reviewState',{device:cfg.device,job:j});
 if(current.state==='running')await ksStoreCall(dash,'finishReview',{device:cfg.device,job:j,state:o.state,result:o.result});
 else if(!['done','failed','uncertain'].includes(current.state))throw Error('REPLY_FINISH_STATE_UNVERIFIED');
 // Acknowledgement may have been lost after the server committed: verify again, never resubmit.
 const checked=await ksStoreCall(dash,'reviewState',{device:cfg.device,job:j});
 if(!['done','failed','uncertain'].includes(checked.state))throw Error('REPLY_FINISH_UNVERIFIED');
 if(checked.state!=='done'&&!o.safe)await chrome.storage.local.set({[KS_MOBILE_ENABLE]:false});
 await chrome.storage.local.set({[KS_MOBILE_STATUS]:{at:Date.now(),state:checked.state,...checked.result}});
 await ksR7Close(r);
 await chrome.storage.local.remove([KS_R7_JOURNAL,ksR7Key(r)]);
}
async function ksR7Resume(dash,cfg){
 let r=await ksR7Get();
 if(!r){
  if(!await ksV2OwnerReady(dash))return false;
  const old=await ksStoreCall(dash,'runningReview',{device:cfg.device});
  if(!old)return false;
  if(Date.parse(old.expires_at)+60000>Date.now())return true;
  // A pre-R7 orphan has no local submit proof. Do not release it as failed or retry it.
  r=ksR7Outcome({job:old,device:cfg.device,token:crypto.randomUUID()},'uncertain','R7_EXPIRED_UNTRACKED_DO_NOT_RETRY');
  await ksR7Put(r);
 }
 if(r.device!==cfg.device){await pcStatus('R7_DEVICE_MISMATCH');return true;}
 if(r.stage==='PREPARING')r=await ksR7Put(ksR7Outcome(r,'failed','R7_INTERRUPTED_BEFORE_DISPATCH'));
 if(r.stage==='DISPATCHED'){
  const p=await ksR7Payload(r);
  if(p?.stage==='RESULT'){
   try{const o=ksR7Result(r,p.response);r=await ksR7Put({...r,stage:'APPLYING',outcome:o});}
   catch{r=await ksR7Put(ksR7Outcome(r,'uncertain','R7_RESULT_UNVERIFIED_DO_NOT_RETRY'));}
  }else if(Date.now()>Date.parse(r.job.expires_at)+60000){
   r=await ksR7Put(ksR7Outcome(r,'uncertain','R7_EXPIRED_NO_RESULT_DO_NOT_RETRY'));
  }else return true;
 }
 if(!await ksV2OwnerReady(dash)){
  await pcStatus('R7_RESULT_WAITING_FOR_OWNER_LOGIN');
  // No posting is permitted after the request expiry. Independent reads may recover.
  return Date.now()<=Date.parse(r.job.expires_at)+60000;
 }
 if(r.stage==='APPLYING'){
  const o=r.outcome;
  // This operation is idempotent and never overwrites an already answered review.
  // On a transient DB failure the journal remains APPLYING, with no new portal submit.
  if(o.verified.length){
   try{const n=await ksStoreCall(dash,'reviewResult',{device:cfg.device,job:r.job,verified:o.verified});if(n!==o.verified.length)throw Error('REPLY_DB_VERIFY_FAILED');}
   catch(e){
    const attempts=(r.applyAttempts||0)+1;
    if(attempts<3&&!/REPLY_DB_CONFLICT|APPROVAL_UNVERIFIED/.test(String(e?.message||e))){await ksR7Put({...r,applyAttempts:attempts});return true;}
    const stop=ksR7Outcome(r,'uncertain','R7_DB_RECONCILE_UNVERIFIED_DO_NOT_RETRY');
    stop.outcome.result.portal_verified_ids=o.verified.map(x=>x.id);
    stop.outcome.result.portal_verified_count=o.verified.length;
    r=await ksR7Put(stop);
   }
  }
  if(r.stage==='APPLYING')r=await ksR7Put({...r,stage:'FINISH'});
 }
 if(r.stage==='FINISH'){await ksR7Finish(dash,cfg,r);return true;}
 return true;
}
async function ksMobileRun(dash,cfg,job){
 let r={job,device:cfg.device,token:crypto.randomUUID(),stage:'PREPARING',created:Date.now()},source;
 try{
  ksValidateJob(job);await ksR7Put(r);
  await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await ksAdPreflight(KS_CP_REVIEW_URL);
  source=await pcWindow(KS_CP_REVIEW_URL,'reply');
  r=await ksR7Put({...r,tab:{id:source.id,windowId:source.windowId}});
  await chrome.storage.session.set({[KS_R7_SESSION]:{token:r.token,id:source.id,windowId:source.windowId}});
  await pcWaitPage(source,KS_CP_REVIEW_URL);
  let ready=false;for(let i=0;i<30;i++){await pcWindowGuard(source);try{const x=await chrome.tabs.sendMessage(source.id,{type:'cpReviewGuard'});if(!x?.ok)throw Error(x?.error||'REVIEW_ACCESS_UNVERIFIED');if(x.ready){ready=true;break;}}catch(e){if(!ksNoReceiver59(e))throw e;}await ksDelay(500);}
  if(!ready)throw Error('REVIEW_SCREEN_NOT_READY');
  if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('MOBILE_DISABLED');
  await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await pcWindowGuard(source);
  if(Date.now()>=Date.parse(job.expires_at))throw Error('REPLY_EXPIRED');
  // Persist intent BEFORE sending a one-time short dispatch. Never send it again.
  r=await ksR7Put({...r,stage:'DISPATCHED'});
  const ack=await chrome.tabs.sendMessage(source.id,{type:'KS_R7_REGISTER',request_id:job.request_id,token:r.token,items:job.items,expires_at:job.expires_at});
  if(ack?.ok!==true||ack.token!==r.token)await pcStatus('R7_DISPATCH_ACK_UNCONFIRMED');
  // Do not hold a service worker event open while the content script scans pages.
 }catch(e){
  // A lost acknowledgement is NOT proof of zero submit. Keep DISPATCHED until result or expiry.
  if(r.stage==='DISPATCHED'){await pcStatus('R7_DISPATCH_UNCONFIRMED');return;}
  r=await ksR7Put(ksR7Outcome(r,'failed','R7_NOT_STARTED'));
  await ksR7Resume(dash,cfg);
 }
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type!=='KS_R7_WAKE'||sender.id!==chrome.runtime.id||sender.frameId!==0)return false;
 (async()=>{const r=await ksR7Get();if(r?.token!==m.token||r.tab?.id!==sender.tab?.id)return {ok:false};return {ok:true};})().then(x=>{reply(x);if(x.ok)void pcTick();},()=>reply({ok:false}));return true;
});

"""
EXTRA_PAGE=r"""
 if(op==='runningReview'){
  const r=await read(db.from(table).select('request_id,user_id,platform,action,items,approved,state,device_id,expires_at').eq('user_id',uid).eq('platform','coupang').eq('device_id',input.device).eq('state','running').order('started_at').limit(1).maybeSingle());
  return r||null;
 }
 if(op==='reviewState'){
  const r=await read(db.from(table).select('request_id,user_id,platform,action,items,approved,state,device_id,expires_at,result').eq('user_id',uid).eq('platform','coupang').eq('device_id',input.device).eq('request_id',j?.request_id).maybeSingle());
  if(!r||r.approved!==true||r.action!=='register'||JSON.stringify(r.items)!==JSON.stringify(j.items))throw Error('APPROVAL_UNVERIFIED');
  return {state:r.state,result:r.result};
 }

"""
REVIEW_RESULT=r"""
 if(op==='reviewResult'){
  let count=0;for(const x of input.verified){
   if(!j.items.some(r=>r.id===x.id&&r.text===x.text))throw Error('APPROVAL_UNVERIFIED');
   const q=()=>db.from('store_coupang_reviews').select('review_key,reply_status,reply_candidate,reply_draft,reply_approved').eq('user_id',uid).eq('review_key',x.id).maybeSingle();
   let row=await read(q());
   if(row&&['candidate','answered'].includes(row.reply_status)&&row.reply_candidate===x.text){count++;continue;}
   if(!row||row.reply_status!=='unanswered'||row.reply_approved!==true||row.reply_draft!==x.text)throw Error('REPLY_DB_CONFLICT');
   await read(db.from('store_coupang_reviews').update({reply_status:'candidate',reply_candidate:x.text,reply_approved:false,updated_at:new Date().toISOString()}).eq('user_id',uid).eq('review_key',x.id).eq('reply_draft',x.text).eq('reply_status','unanswered').eq('reply_approved',true));
   row=await read(q());if(!row||!['candidate','answered'].includes(row.reply_status)||row.reply_candidate!==x.text)throw Error('REPLY_DB_VERIFY_FAILED');count++;
  }
  return count;
 }

"""
REPORT=r"""
 const rr=await ksR7Get(),rp=rr?await ksR7Payload(rr):null;
 snapshot.reply_build='R7';
 if(rr){const p=rp?.stage==='RUNNING'?rp:null;snapshot.reply={state:rr.stage,phase:p?.phase||null,page:p?.page||0,clicked:p?.clicked||0,confirmed:p?.confirmedClicks||0,progress_at:p?.at?new Date(p.at).toISOString():null,requested:rr.job.items.length};}
 else{const last=(await chrome.storage.local.get(KS_MOBILE_STATUS))[KS_MOBILE_STATUS];snapshot.reply={state:last?.state||'idle',code:last?.code||null,at:last?.at?new Date(last.at).toISOString():null,count:Number.isInteger(last?.count)?last.count:0};}

"""

def sha(b):return hashlib.sha256(b).hexdigest()

def one(s,a,b):
    if s.count(a)!=1:raise RuntimeError("SOURCE_ANCHOR_MISMATCH: "+a[:90])
    return s.replace(a,b,1)

def patch(s):
    if MARKER in s:
        if s.count(MARKER)!=1:raise RuntimeError("ADAPTER_MARKER_INVALID")
        return s
    if s.count("KS_CP_SHARED_PAGING_HOTFIX_5")!=1 or s.count("async function cpRemoteRegister(items,expires)")!=1:
        raise RuntimeError("R6_ADAPTER_REQUIRED")
    s=one(s,"guard();const p=cpReplySnapshot();pages++;","guard();const p=cpReplySnapshot();pages++;await cpR7Progress('PREFLIGHT_SCAN',p.page);")
    a=s.index("async function cpRemoteRegister(items,expires)")
    b=s.index("chrome.runtime.onMessage.addListener",a)
    f=s[a:b]
    f=one(f,"for(let i=0;i<30&&pending.size;i++){","for(let i=0;i<30&&pending.size;i++){await cpR7Progress('REGISTER_SCAN',active(),clicked,confirmedClicks);")
    f=one(f,"confirmedClicks++;verified.push(r);","confirmedClicks++;verified.push(r);await cpR7Progress('REGISTER_CONFIRMED',active(),clicked,confirmedClicks);")
    return s[:a]+f+"\n"+ADAPTER+"\n"+s[b:]

def patch_worker(s):
    if WORKER_MARKER in s:
        if s.count(WORKER_MARKER)!=1:raise RuntimeError("WORKER_MARKER_INVALID")
        return s
    if s.count("KS_CP_ZERO_CLICK_PREFLIGHT_R6")!=1:raise RuntimeError("R6_WORKER_REQUIRED")
    a=s.index("async function ksMobileRun(")
    b=s.index("function ksReadMigration59",a)
    s=s[:a]+WORKER_CODE+"\n"+s[b:]
    s=one(s,"const sig=JSON.stringify(snapshot),last=d[KS_REPORT59],now=Date.now();",REPORT+"\n const sig=JSON.stringify(snapshot),last=d[KS_REPORT59],now=Date.now();")
    return one(s,"await ksV2FlushPending(cfg);","await ksV2FlushPending(cfg);\n  if(await ksR7Resume(tab,cfg))return;")

def patch_life(s):
    if "if(op==='runningReview')" in s:
        if s.count("if(op==='runningReview')")!=1 or s.count("if(op==='reviewState')")!=1 or s.count("REPLY_DB_CONFLICT")!=1:raise RuntimeError("LIFE_MARKER_INVALID")
        return s
    a=" if(j?.platform!=='coupang'||j.approved!==true)throw Error('REPLY_PLATFORM_UNVERIFIED');"
    s=one(s,a,EXTRA_PAGE+a)
    a=s.index(" if(op==='reviewResult'){")
    b=s.index(" if(op==='finishReview'){",a)
    return s[:a]+REVIEW_RESULT+s[b:]

def v2_closed():
    cmd="$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $p=@(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine); ConvertTo-Json -InputObject $p -Compress"
    r=subprocess.run(["powershell.exe","-NoProfile","-NonInteractive","-Command",cmd],capture_output=True,timeout=20,creationflags=0x08000000)
    if r.returncode or not r.stdout.strip():return False
    rows=json.loads(r.stdout.decode("utf-8-sig"))
    if not isinstance(rows,list):return False
    if not rows:return True
    by={x["ProcessId"]:x for x in rows};roots=set()
    for x in rows:
        c=x.get("CommandLine") or ""
        if not c:return False
        if "--type=" not in c:
            m=re.search(r'(?:^|\s)"?--user-data-dir=(?:"([^"]+)"|([^"\s]+))"?',c,re.I)
            if not m or os.path.normcase(os.path.abspath(m.group(1) or m.group(2)))!=os.path.normcase(str(V3_PROFILE)):return False
            roots.add(x["ProcessId"])
    for x in rows:
        pid=x["ProcessId"];seen=set()
        while pid not in roots:
            if pid in seen or pid not in by:return False
            seen.add(pid);pid=by[pid]["ParentProcessId"]
    return bool(roots)

def atomic(path,raw):
    fd,tmp=tempfile.mkstemp(prefix=path.name+".",suffix=".tmp",dir=path.parent)
    try:
        with os.fdopen(fd,"wb") as f:f.write(raw);f.flush();os.fsync(f.fileno())
        os.replace(tmp,path)
    finally:Path(tmp).unlink(missing_ok=True)


def main():
    p=argparse.ArgumentParser();p.add_argument("--apply",action="store_true");args=p.parse_args()
    sys.path.insert(0,str(HOME));import updater as u
    if Path(u.__file__).resolve().parent!=HOME:raise RuntimeError("UPDATER_PATH_UNVERIFIED")
    with u.lock(HOME):
        sp=HOME/"state.json";raw_state=sp.read_bytes();state=json.loads(raw_state)
        if (state.get("generation"),state.get("version"))!=(66,"2.0.66") or Path(state["root"]).resolve()!=ROOT.resolve():raise RuntimeError("EXPECTED_V2_0_66")
        if (HOME/"transaction.json").exists() or (HOME/"pending.json").exists():raise RuntimeError("UPDATE_IN_PROGRESS")
        if json.loads((ROOT/"manifest.json").read_bytes())["version"]!="2.0.66":raise RuntimeError("MANIFEST_MISMATCH")
        u.verify_files(ROOT,state["files"])
        old={n:(ROOT/n).read_bytes() for n in (NAME,WORKER,LIFE)}
        if any(state["files"].get(n)!=sha(b) for n,b in old.items()):raise RuntimeError("SOURCE_HASH_MISMATCH")
        new={}
        for n,fn in ((NAME,patch),(WORKER,patch_worker),(LIFE,patch_life)):
            b=old[n]
            fixed=fn(b.decode("utf-8-sig"))
            if fn(fixed)!=fixed:raise RuntimeError("PATCH_IDEMPOTENCE_FAILED")
            new[n]=(b"\xef\xbb\xbf" if b.startswith(b"\xef\xbb\xbf") else b"")+fixed.encode("utf-8")
        if new==old:
            print("V2_REPLY_DURABLE_R7_VERIFIED",flush=True);return
        node=shutil.which("node")
        if not node:
            q=Path(r"C:\KeunsonUnifiedV3\keunson-v3-pilot\.venv\Lib\site-packages\playwright\driver\node.exe")
            if q.is_file():node=str(q)
        if not node:raise RuntimeError("NODE_SYNTAX_CHECK_NOT_AVAILABLE")
        with tempfile.TemporaryDirectory() as tmp:
            for n,b in new.items():
                q=Path(tmp)/Path(n).name;q.write_bytes(b);subprocess.run([node,"--check",str(q)],check=True)
        print("V2_REPLY_DURABLE_R7_PREFLIGHT_PASSED",flush=True)
        if not args.apply:return
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        backup=HOME/("backup-reply-durable-r7-"+datetime.now().strftime("%Y%m%d-%H%M%S"));backup.mkdir()
        for n,b in old.items():
            q=backup/n;q.parent.mkdir(parents=True,exist_ok=True);q.write_bytes(b)
        (backup/"state.json").write_bytes(raw_state)
        if not v2_closed():raise RuntimeError("CLOSE_ORDINARY_CHROME_ONLY")
        try:
            if sp.read_bytes()!=raw_state or any((ROOT/n).read_bytes()!=b for n,b in old.items()):raise RuntimeError("SOURCE_CHANGED")
            for n,b in new.items():
                atomic(ROOT/n,b);state["files"][n]=sha(b)
            atomic(sp,json.dumps(state,ensure_ascii=False,indent=2).encode("utf-8"))
            u.verify_files(ROOT,state["files"])
        except BaseException:
            for n,b in old.items():atomic(ROOT/n,b)
            atomic(sp,raw_state);raise
        print("V2_REPLY_DURABLE_R7_VERIFIED",flush=True)
        print("BACKUP="+str(backup),flush=True)
        print("No review job submitted. R7 live verification still required. Old expired untracked jobs remain uncertain, never retried.",flush=True)


if __name__=="__main__":
    try:main()
    except Exception as e:print("HOTFIX_STOPPED:",e,file=sys.stderr);sys.exit(1)
