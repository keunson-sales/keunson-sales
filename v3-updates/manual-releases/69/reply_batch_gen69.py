"""Gen69: claim one approved group, submit sequentially, reconcile once."""
import asyncio, uuid
from datetime import datetime, timezone
from core import BASE, PilotError, log

MAX_GROUP=100
# Claim the whole approval group before its deadline. Individual rows and the
# durable pre-click marker remain intact; never claim expired or uncertain rows.
CLAIM=r'''async ({device,max})=>{
 const d=window.__ksRealtimeClient;if(!d)return {rows:[]};
 const a=await d.auth.getUser(),u=a.data?.user?.id,o=await d.rpc('store_owner_id');
 if(a.error||o.error||!u||o.data!==u)return {error:'REPLY_OWNER_UNVERIFIED'};
 const base=()=>d.from('ks_v3_baemin_reply_jobs_v1');
 const active=await base().select('request_id').eq('user_id',u).eq('platform','baemin').eq('state','running').limit(1);
 if(active.error)return {error:'REPLY_ACTIVE_QUERY_ERROR'};
 if(active.data?.length)return {error:'REPLY_PRIOR_RUNNING_UNRESOLVED'};
 const now=new Date().toISOString();
 const pending=()=>base().select('request_id,items,created_at').eq('user_id',u).eq('platform','baemin').eq('approved',true).eq('state','pending').gt('expires_at',now);
 const first=await pending().order('created_at').limit(1);
 if(first.error)return {error:'REPLY_BATCH_QUERY_ERROR'};
 if(!first.data?.length)return {rows:[]};
 const created=first.data[0].created_at;
 const q=await pending().eq('created_at',created).order('request_id').limit(max+1);
 if(q.error)return {error:'REPLY_BATCH_READ_ERROR'};
 const rows=q.data||[];
 if(rows.length>max||rows.some(x=>!Array.isArray(x.items)||x.items.length!==1||!/^\d{10,30}$/.test(String(x.items[0].id))))return {error:'REPLY_BATCH_INVALID'};
 if(new Set(rows.map(x=>String(x.items[0].id))).size!==rows.length)return {error:'REPLY_BATCH_DUPLICATE'};
 const started=new Date().toISOString();
 const c=await base().update({state:'running',device_id:device,started_at:started}).eq('user_id',u).eq('platform','baemin').eq('created_at',created).eq('approved',true).eq('state','pending').gt('expires_at',started).in('request_id',rows.map(x=>x.request_id)).select('request_id,items,expires_at,created_at,device_id,started_at');
 if(c.error)return {error:'REPLY_BATCH_CLAIM_ERROR'};
 return {rows:(c.data||[]).map(x=>({...x,uid:u}))};
}'''

async def claim_group(db,device):
    result=await db.evaluate(CLAIM,{'device':device,'max':MAX_GROUP})
    if result.get('error')=='REPLY_PRIOR_RUNNING_UNRESOLVED':
        log('REPLY_PRIOR_RUNNING_UNRESOLVED','baemin.reviews',{'deferred':True})
        return []
    if result.get('error'):raise PilotError(result['error'])
    rows=result.get('rows') or []
    return sorted(rows,key=lambda j:str(j['items'][0]['id']),reverse=True)

async def poll_reply_group(ops,page,db,checked,evidence,stopping,after_reply,prepare_reply,settle_reply=None):
    if stopping() or page is None or page.is_closed():return False
    device_file=BASE/'v3-reply-device.txt'
    if not device_file.exists():device_file.write_text(str(uuid.uuid4()),encoding='ascii')
    device=str(uuid.UUID(device_file.read_text(encoding='ascii').strip()))
    batch=await asyncio.wait_for(claim_group(db,device),ops.REPLY_DB_TIMEOUT)
    if not batch:return False
    records=[];prepared=False;blocked=None;sync_code=None
    log('V3_REPLY_GROUP_STARTED','baemin.reviews',{'count':len(batch)})
    def record_for(job,progress,code):
        item=job['items'][0]
        return {'job':job,'key':str(item['id']),'text':item['text'],'saved':progress.get('saved'),'sent':bool(progress.get('sent')),'verify':bool(progress.get('sent') or progress.get('verify')),'prior_code':code}
    for job in batch:
        progress={}
        if stopping():blocked=blocked or 'WATCH_STOPPING'
        if blocked:
            records.append(record_for(job,progress,'REPLY_GROUP_STOPPED_BEFORE_SUBMIT'))
            continue
        async def prepare_once():
            nonlocal prepared
            if not prepared:
                await prepare_reply(str(job['items'][0]['id']))
                prepared=True
        async def reply_checked():
            await checked()
            if not progress.get('opened') and not progress.get('sent') and settle_reply is not None and await page.locator(ops.DIALOG).count():
                await settle_reply()
                await checked()
        try:
            async with asyncio.timeout(ops.REPLY_JOB_TIMEOUT):
                record=await ops.register_one(page,db,job,reply_checked,evidence,stopping,prepare_once,progress)
        except TimeoutError:
            record=record_for(job,progress,'REPLY_JOB_DEADLINE')
        except Exception as e:
            record=record_for(job,progress,str(e) if isinstance(e,PilotError) else type(e).__name__)
        records.append(record)
        code=record['prior_code']
        if code in ops.BLOCKED:blocked=code
        # An unknown dialog or still-open editor must not be mistaken for the next card.
        # A timeout with a clean screen may continue; no repeated submit of this item.
        if not blocked and prepared:
            try:
                async with asyncio.timeout(10):
                    await checked()
                    if await page.locator('textarea:visible').count():blocked='REPLY_EDITOR_STILL_OPEN'
                    elif await page.locator(ops.DIALOG).count():blocked='REVIEW_DIALOG_NEEDS_INSPECTION'
            except Exception as e:blocked=str(e) if isinstance(e,PilotError) else type(e).__name__
        log('V3_REPLY_GROUP_PROGRESS','baemin.reviews',{'processed':len(records),'total':len(batch),'clicked':sum(r['sent'] for r in records),'blocked':blocked})
    targets=[r for r in records if r['verify']]
    if targets and not blocked and not stopping():
        try:
            log('V3_REPLY_GROUP_POST_SYNC','baemin.reviews',{'targets':len(targets)})
            async with asyncio.timeout(min(1200,max(90,45+45*len(targets)))):
                result=await after_reply(targets)
                sync_code='REVIEW_SYNC_VERIFIED' if result and result.get('checked')==len(targets) else 'REPLY_READBACK_PARTIAL'
        except Exception as e:
            sync_code=str(e) if isinstance(e,PilotError) else type(e).__name__
            if sync_code in ops.BLOCKED:blocked=sync_code
    # verify_older_reply sets readback_resolution only after exact portal+DB readback.
    # Per-item success remains independent even if another target could not be read.
    done_count=0;saved_count=0
    for record in records:
        done=bool(record.get('readback_resolution')=='PORTAL_READBACK_ONLY')
        try:
            saved=await asyncio.wait_for(ops.finish_job(db,record,done,sync_code if record['verify'] else None),ops.REPLY_DB_TIMEOUT)
        except Exception:saved=False
        saved_count+=int(bool(saved));done_count+=int(bool(saved and done))
    log('V3_REPLY_GROUP_FINISHED','baemin.reviews',{'count':len(records),'verified':done_count,'saved':saved_count,'sync_code':sync_code,'blocked':blocked})
    if blocked in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise PilotError(blocked)
    return True
