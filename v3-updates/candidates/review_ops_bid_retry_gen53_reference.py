"""V3 only. Normal rendered review cards, explicit approved reply jobs."""
import asyncio, re, uuid, time
from datetime import datetime, timezone, timedelta
from core import BASE, PilotError, log
JOBS='ks_v3_baemin_reply_jobs_v1'
DIALOG='[role=dialog]:visible,[role=alertdialog]:visible,dialog[open]:visible,[aria-modal=true]:visible'
def stamp():return datetime.now(timezone.utc).isoformat()
def norm(s):return ' '.join(str(s or '').split())
def idloc(page,key):
    return page.get_by_text(re.compile(r'^\s*리뷰\s*번호\s*[:：]?\s*'+re.escape(key)+r'\s*$')).filter(visible=True)

async def card_for(page,key):
    loc=idloc(page,key)
    if await loc.count()!=1:return None
    for _ in range(14):
        text=await loc.inner_text(timeout=3000)
        ids=set(re.findall(r'리뷰\s*번호\s*[:：]?\s*(\d{10,30})(?!\d)',text))
        if len(ids)>1:return None
        if ids=={key}:
            a=loc.get_by_role('button',name='사장님 댓글 등록하기',exact=True).filter(visible=True)
            b=loc.get_by_role('button',name='사장님 댓글 추가하기',exact=True).filter(visible=True)
            ed=loc.locator('textarea:visible')
            if await a.count()+await b.count()==1 or await ed.count()==1:return loc
        loc=loc.locator('xpath=..')
    return None

async def hydrate_photos(page,row,checked):
    s=row.get('structured')
    if not s or s.get('image_urls'):return
    key=row['review_id']
    await checked()
    card=await card_for(page,key)
    if card is None:return
    await idloc(page,key).scroll_into_view_if_needed(timeout=4000)
    await asyncio.sleep(.35)
    # Only real, rendered review CDN thumbnails in the unique card.
    for _ in range(2):
        await checked()
        result=await card.evaluate(r"""e=>{
          const vis=x=>x.getClientRects().length&&getComputedStyle(x).visibility!=='hidden';
          const bs=[...e.querySelectorAll('button')].filter(b=>vis(b)&&/^사장님\s*댓글\s*(?:등록|추가)하기$/.test(b.innerText.trim()));
          if(bs.length!==1)return [];
          const y=bs[0].getBoundingClientRect().y;
          return [...new Set([...e.querySelectorAll('img')].filter(x=>{const b=x.getBoundingClientRect();return vis(x)&&b.width>=48&&b.height>=48&&b.y<y}).map(x=>x.currentSrc||x.src).filter(x=>/^https:\/\/bmreview\.cdn\.baemin\.com\//i.test(x)))];
        }""")
        if result:
            s['image_urls']=result[:20]
            log('REVIEW_PHOTO_HYDRATED','baemin.reviews',{'count':len(s['image_urls'])})
            return
        # Scroll the card itself into the viewport, not merely the ID line.
        await card.scroll_into_view_if_needed(timeout=4000)
        await asyncio.sleep(.35)

async def seek(page,key,checked,expires):
    end=min(time.monotonic()+90,time.monotonic()+max(0,(expires-datetime.now(timezone.utc)).total_seconds()-5))
    previous=None;stale=0
    for _ in range(40):
        if time.monotonic()>=end:break
        await checked()
        target=idloc(page,key)
        count=await target.count()
        if count>1:raise PilotError('REPLY_ID_AMBIGUOUS')
        if count==1:
            await target.scroll_into_view_if_needed(timeout=5000)
            card=await card_for(page,key)
            if card is None:raise PilotError('REPLY_CARD_UNVERIFIED')
            return card
        text=await page.locator('body').inner_text(timeout=5000)
        ids=list(dict.fromkeys(re.findall(r'리뷰\s*번호\s*[:：]?\s*(\d{10,30})(?!\d)',text)))
        if not ids:break
        stale=stale+1 if ids==previous else 0
        if stale>=4:break
        previous=ids
        last=idloc(page,ids[-1])
        if await last.count()!=1:break
        await last.scroll_into_view_if_needed(timeout=5000)
        box=await last.bounding_box()
        if not box:break
        await page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
        await page.mouse.wheel(0,750)
        await asyncio.sleep(1)
    raise PilotError('REPLY_TARGET_NOT_FOUND')

BLOCKED=('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED','WATCH_STOPPING','WRONG_SCREEN','STORE_UNVERIFIED','REVIEW_PAGE_UNAVAILABLE','REVIEW_DIALOG_NEEDS_INSPECTION','REPLY_EDITOR_STILL_OPEN')

def batch_jobs(rows):
    if not rows:return []
    created=rows[0]['created_at']
    if any(r['created_at']!=created for r in rows):raise PilotError('REPLY_BATCH_MIXED')
    return sorted(rows,key=lambda r:str((r.get('items') or [{}])[0].get('id','')),reverse=True)

async def claim_batch(db,device):
    # One UI call = one INSERT statement = one transaction timestamp.
    # Atomically claim every pending member before any portal interaction.
    # Pagination is transport only; there is no maximum batch size.
    result=await db.evaluate("""async device=>{
      const d=window.__ksRealtimeClient;if(!d)return {rows:[]};
      const s=await d.auth.getSession(),u=s.data?.session?.user?.id;if(s.error||!u)return {rows:[]};
      const base=()=>d.from('ks_v3_baemin_reply_jobs_v1');
      const q=await base().select('created_at').eq('user_id',u).eq('platform','baemin').eq('approved',true).eq('state','pending').gt('expires_at',new Date().toISOString()).order('created_at').limit(1);
      if(q.error)return {error:'REPLY_BATCH_QUERY_ERROR'};
      if(!q.data?.length)return {rows:[]};
      const a=await d.auth.getUser(),o=await d.rpc('store_owner_id');
      if(a.error||a.data?.user?.id!==u||o.error||o.data!==u)return {error:'REPLY_OWNER_UNVERIFIED'};
      const created=q.data[0].created_at,started=new Date().toISOString();
      const c=await base().update({state:'running',device_id:device,started_at:started}).eq('user_id',u).eq('platform','baemin').eq('created_at',created).eq('approved',true).eq('state','pending').gt('expires_at',started);
      if(c.error)return {error:'REPLY_BATCH_CLAIM_ERROR'};
      const rows=[];let cursor=null;
      for(;;){
        let req=base().select('request_id,items,expires_at,created_at,device_id,started_at').eq('user_id',u).eq('created_at',created).eq('device_id',device).eq('started_at',started).eq('state','running').order('request_id').limit(100);
        if(cursor)req=req.gt('request_id',cursor);
        const r=await req;if(r.error)return {error:'REPLY_BATCH_READ_ERROR'};
        if(!r.data?.length)break;
        rows.push(...r.data.map(x=>({...x,uid:u})));cursor=r.data[r.data.length-1].request_id;
      }
      return {rows};
    }""",device)
    if result.get('error'):raise PilotError(result['error'])
    return batch_jobs(result.get('rows') or [])

async def register_one(page,db,job,checked,evidence,stopping,prepare_once):
    sent=False;verify=False;code='REPLY_UNVERIFIED';card=None;opened=False;saved=None
    key='';text=''
    try:
        items=job['items']
        if len(items)!=1:raise PilotError('REPLY_JOB_INVALID')
        key=str(items[0]['id']);text=items[0]['text']
        if not re.fullmatch(r'\d{10,30}',key) or not isinstance(text,str) or not text.strip() or len(text)>5000 or '[사장님 확인 필요]' in text:raise PilotError('REPLY_JOB_INVALID')
        # Pending expiry controls claim time, not the duration of an already approved batch.
        expires=datetime.now(timezone.utc)+timedelta(seconds=100)
        async def approved():
            check=await db.evaluate("""async ({j,key,text})=>{
              const d=window.__ksRealtimeClient;
              const [r,old,cur]=await Promise.all([d.from('store_baemin_reviews').select('review_id,answered,reply_original,reply_draft,reply_approved,updated_at,nickname,rating,contents,created_at_text').eq('user_id',j.uid).eq('review_id',key).maybeSingle(),d.from('ks_mobile_review_jobs_v1').select('state,expires_at').eq('user_id',j.uid).eq('platform','baemin').filter('items','cs',JSON.stringify([{id:key}])).in('state',['pending','running','uncertain']).limit(20),d.from('ks_v3_baemin_reply_jobs_v1').select('state,device_id,expires_at,started_at').eq('user_id',j.uid).eq('request_id',j.request_id).single()]);
              if(r.error||old.error||cur.error)return {diagnostic:'REPLY_APPROVAL_QUERY_ERROR',review:r.error?.code||null,legacy:old.error?.code||null,job:cur.error?.code||null};
              if(!r.data||cur.data?.state!=='running'||cur.data.device_id!==j.device_id||!cur.data.started_at||Date.parse(cur.data.started_at)>=Date.parse(cur.data.expires_at))return {diagnostic:'REPLY_APPROVAL_JOB_UNVERIFIED'};
              if(!Array.isArray(old.data)||old.data.some(x=>x.state!=='pending'||Date.parse(x.expires_at)>Date.now()))return {diagnostic:'REPLY_LEGACY_JOB_UNRESOLVED'};
              if(r.data.answered)return r.data;
              return r.data.reply_approved===true&&r.data.reply_draft===text?r.data:{diagnostic:'REPLY_APPROVAL_DRAFT_CHANGED'};
            }""",{'j':job,'key':key,'text':text})
            if check and check.get('diagnostic'):
                log('REPLY_APPROVAL_DIAGNOSTIC','baemin.reviews',check)
                raise PilotError(check['diagnostic'])
            return check
        saved=await approved()
        if not saved:raise PilotError('REPLY_APPROVAL_CHANGED')
        await prepare_once()
        await checked()
        card=await seek(page,key,checked,expires)
        async def observed():
            await checked()
            data=await evidence(page)
            rows=[x for x in data['cards'] if x['review_id']==key]
            if len(rows)!=1:return None
            r=rows[0];s=r.get('structured')
            if not s or r.get('rating')!=saved['rating'] or norm(s.get('nickname'))!=norm(saved['nickname']) or norm(s.get('contents'))!=norm(saved['contents']):return None
            return s
        current=await observed()
        if not current:raise PilotError('REPLY_IDENTITY_UNVERIFIED')
        if current['answered']:
            if norm(current.get('reply_original'))!=norm(text):raise PilotError('REPLY_ALREADY_ANSWERED_DIFFERENT')
            verify=True;code='REPLY_ALREADY_PRESENT'
        else:
            if saved['answered']:raise PilotError('REPLY_DB_ALREADY_ANSWERED')
            btn=card.get_by_role('button',name='사장님 댓글 등록하기',exact=True).filter(visible=True)
            if await btn.count()!=1:raise PilotError('REPLY_REGISTER_CONTROL_UNVERIFIED')
            await checked()
            await btn.click(timeout=5000)
            opened=True
            await asyncio.sleep(.4)
            await checked()
            card=await card_for(page,key)
            if card is None or await page.locator(DIALOG).count():raise PilotError('REPLY_EDITOR_UNVERIFIED')
            editor=card.locator('textarea:visible')
            submit=card.get_by_role('button',name='등록',exact=True).filter(visible=True)
            cancel=card.get_by_role('button',name='취소',exact=True).filter(visible=True)
            if await editor.count()!=1 or await submit.count()!=1 or await cancel.count()!=1:raise PilotError('REPLY_EDITOR_UNVERIFIED')
            await editor.fill(text,timeout=5000)
            if await editor.input_value()!=text or not await submit.is_enabled():raise PilotError('REPLY_TEXT_UNVERIFIED')
            saved=await approved()
            if not saved or saved['answered'] or stopping():raise PilotError('REPLY_APPROVAL_CHANGED')
            await checked()
            # Never repeat a click, even when the response times out.
            sent=True
            await submit.click(timeout=5000)
            verify=True;code='REPLY_AWAITING_POST_SYNC'
            # Wait only for the editor to close before moving to the next card.
            # No reload, read-back sync, or repeat submit within this loop.
            await editor.wait_for(state='hidden',timeout=10000)
            await checked()
    except Exception as e:
        code=str(e) if isinstance(e,PilotError) else type(e).__name__
        if opened and not sent and card is not None:
            try:
                await checked()
                cancel=card.get_by_role('button',name='취소',exact=True).filter(visible=True)
                if await cancel.count()==1:await cancel.click(timeout=3000)
            except Exception:pass
    return {'job':job,'key':key,'text':text,'saved':saved,'sent':sent,'verify':verify or sent,'prior_code':code}

async def verify_older_reply(page,db,record,checked,evidence):
    # The common sync has already refreshed the page once. Older approved
    # targets are verified on that same fresh document, never clicked again.
    job=record['job'];key=record['key'];text=record['text'];saved=record['saved']
    if not saved:return False
    await seek(page,key,checked,datetime.now(timezone.utc)+timedelta(seconds=100))
    await checked()
    data=await evidence(page)
    rows=[r for r in data['cards'] if r['review_id']==key]
    if len(rows)!=1:return False
    r=rows[0];current=r.get('structured')
    if not current or r.get('rating')!=saved['rating'] or norm(current.get('nickname'))!=norm(saved['nickname']) or norm(current.get('contents'))!=norm(saved['contents']):return False
    if not current.get('answered') or norm(current.get('reply_original'))!=norm(text):return False
    ok=await db.evaluate("""async ({j,key,text,actual})=>{
      const d=window.__ksRealtimeClient,n=x=>String(x??'').replace(/\\s+/g,' ').trim();
      const q=await d.from('store_baemin_reviews').select('answered,reply_original,reply_draft,updated_at').eq('user_id',j.uid).eq('review_id',key).single();
      if(q.error)return false;
      if(q.data.answered)return n(q.data.reply_original)===n(actual);
      if(q.data.reply_draft!==text)return false;
      const now=new Date().toISOString(),r=await d.from('store_baemin_reviews').update({answered:true,reply_original:actual,reply_approved:false,reply_updated_at:now,review_checked_at:now,updated_at:now}).eq('user_id',j.uid).eq('review_id',key).eq('answered',false).eq('reply_draft',text).eq('updated_at',q.data.updated_at).select('answered,reply_original').maybeSingle();
      return !r.error&&r.data?.answered===true&&n(r.data.reply_original)===n(actual);
    }""",{'j':job,'key':key,'text':text,'actual':current['reply_original']})
    return bool(ok)

async def readback_reply_targets(page,db,records,checked,evidence,stopping,resolve_uncertain=False):
    # Read-only portal reconciliation, with independent DB verification per target.
    # No editor, submit, or reply text input is ever used by this function.
    verified=0
    for record in sorted(records,key=lambda r:r['key'],reverse=True):
        if stopping():break
        try:
            if not await verify_older_reply(page,db,record,checked,evidence):
                log('REPLY_READBACK_TARGET_UNVERIFIED','baemin.reviews',{})
                continue
            if resolve_uncertain:
                j=record['job']
                result={'count':1,'code':'REPLY_DB_VERIFIED','clicked':1,'error':None,'resolution':'PORTAL_READBACK_ONLY','original_result':j['result']}
                ok=await db.evaluate("""async ({j,result})=>{
                  const d=window.__ksRealtimeClient;
                  const q=await d.from('ks_v3_baemin_reply_jobs_v1').update({state:'done',result,finished_at:new Date().toISOString()}).eq('user_id',j.uid).eq('request_id',j.request_id).eq('state','uncertain').eq('device_id',j.device_id).select('state').maybeSingle();
                  return !q.error&&q.data?.state==='done';
                }""",{'j':j,'result':result})
                if not ok:
                    log('REPLY_READBACK_JOB_SAVE_UNVERIFIED','baemin.reviews',{})
                    continue
            verified+=1
            log('REPLY_READBACK_TARGET_VERIFIED','baemin.reviews',{'recovered':resolve_uncertain,'verified':verified})
        except PilotError as e:
            if str(e) in BLOCKED:raise
            log('REPLY_READBACK_TARGET_ERROR','baemin.reviews',{'code':str(e)})
        except Exception as e:
            log('REPLY_READBACK_TARGET_ERROR','baemin.reviews',{'code':type(e).__name__})
    return verified

async def pending_readback(db):
    # Only previously clicked, unresolved jobs. Never claim or requeue these jobs.
    result=await db.evaluate("""async ()=>{
      const d=window.__ksRealtimeClient;if(!d)return {error:'MANAGEMENT_LOGIN_REQUIRED'};
      const a=await d.auth.getUser(),u=a.data?.user?.id,o=await d.rpc('store_owner_id');
      if(a.error||o.error||!u||o.data!==u)return {error:'REPLY_OWNER_UNVERIFIED'};
      const q=await d.from('ks_v3_baemin_reply_jobs_v1').select('request_id,items,device_id,started_at,result,created_at').eq('user_id',u).eq('platform','baemin').eq('state','uncertain').eq('result->>clicked','1').in('result->>code',['REPLY_POST_SYNC_UNVERIFIED','REPLY_SYNC_TARGET_UNVERIFIED']).gte('created_at',new Date(Date.now()-30*86400000).toISOString()).order('created_at',{ascending:false}).limit(100);
      if(q.error)return {error:'REPLY_READBACK_QUERY_ERROR'};
      if(!q.data?.length)return {records:[]};
      const jobs=q.data.filter(j=>Array.isArray(j.items)&&j.items.length===1&&j.device_id&&j.started_at&&typeof j.items[0].text==='string'&&/^\d{10,30}$/.test(j.items[0].id));
      const ids=[...new Set(jobs.map(j=>j.items[0].id))];
      if(!ids.length)return {records:[]};
      const r=await d.from('store_baemin_reviews').select('review_id,answered,reply_original,reply_draft,nickname,rating,contents,created_at_text').eq('user_id',u).in('review_id',ids);
      if(r.error)return {error:'REPLY_READBACK_REVIEW_QUERY_ERROR'};
      const by=new Map((r.data||[]).map(x=>[x.review_id,x]));
      const records=[];
      for(const j of jobs){const x=j.items[0],saved=by.get(x.id);if(!saved)continue;if(saved.reply_draft!==x.text&&!(saved.answered&&String(saved.reply_original||'').replace(/\s+/g,' ').trim()===x.text.replace(/\s+/g,' ').trim()))continue;records.push({job:{...j,uid:u},key:x.id,text:x.text,saved});}
      return {records};
    }""")
    if result.get('error'):raise PilotError(result['error'])
    return result.get('records') or []

async def finish_job(db,record,done,sync_code):
    job=record['job'];sent=record['sent'];prior_code=record['prior_code']
    state='done' if done else 'uncertain' if sent or record['verify'] else 'failed'
    code='REPLY_DB_VERIFIED' if done else ('REPLY_SYNC_TARGET_UNVERIFIED' if sync_code=='REVIEW_SYNC_VERIFIED' and record['verify'] else 'REPLY_POST_SYNC_UNVERIFIED' if record['verify'] else prior_code)
    result={'count':int(done),'code':code,'clicked':int(sent),'error':None if done else code,'sync_code':sync_code,'prior_code':prior_code}
    try:
        finished=await db.evaluate("""async ({j,state,result})=>{
          const d=window.__ksRealtimeClient,r=await d.from('ks_v3_baemin_reply_jobs_v1').update({state,finished_at:new Date().toISOString(),result}).eq('user_id',j.uid).eq('request_id',j.request_id).eq('device_id',j.device_id).eq('state','running').select('state').maybeSingle();
          return !r.error&&r.data?.state===state;
        }""",{'j':job,'state':state,'result':result})
    except Exception:finished=False
    log('V3_REPLY_JOB_RESULT','baemin.reviews',{'state':state,'code':code,'result_saved':finished,'clicked':sent,'verified':done})
    return finished

async def poll_reply(page,db,checked,evidence,stopping,after_reply=None,prepare_reply=None,settle_reply=None):
    if stopping() or page is None or page.is_closed():return False
    if after_reply is None or prepare_reply is None:raise PilotError('REPLY_BATCH_CALLBACK_REQUIRED')
    device_file=BASE/'v3-reply-device.txt'
    if not device_file.exists():device_file.write_text(str(uuid.uuid4()),encoding='ascii')
    device=str(uuid.UUID(device_file.read_text(encoding='ascii').strip()))
    batch=await claim_batch(db,device)
    if not batch:return False
    prepared=False
    async def prepare_once():
        nonlocal prepared
        if not prepared:
            await prepare_reply()
            prepared=True
    records=[];blocked=None;sync_code=None;verified={}
    log('V3_REPLY_BATCH_STARTED','baemin.reviews',{'count':len(batch)})
    for position,job in enumerate(batch):
        if stopping() or blocked:
            records.append({'job':job,'key':str(job['items'][0]['id']),'text':job['items'][0]['text'],'saved':None,'sent':False,'verify':False,'prior_code':blocked or 'WATCH_STOPPING'})
            continue
        record=await register_one(page,db,job,checked,evidence,stopping,prepare_once)
        records.append(record)
        if record['prior_code'] in BLOCKED:
            blocked=record['prior_code'];continue
        if prepared and position+1<len(batch):
            try:
                await checked()
                if settle_reply is not None:await settle_reply()
                if await page.locator(DIALOG).count() or await page.locator('textarea:visible').count():
                    blocked='REPLY_EDITOR_STILL_OPEN'
            except Exception as e:
                blocked=str(e) if isinstance(e,PilotError) else 'REPLY_SCREEN_UNVERIFIED'
    targets=[r for r in records if r['verify']]
    log('V3_REPLY_BATCH_REGISTERED','baemin.reviews',{'claimed':len(records),'clicked':sum(r['sent'] for r in records),'verify':len(targets),'blocked':blocked})
    hard_block=blocked in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED','WATCH_STOPPING','WRONG_SCREEN','STORE_UNVERIFIED','REVIEW_PAGE_UNAVAILABLE')
    if targets and not hard_block and not stopping():
        try:
            await after_reply(targets)
            sync_code='REVIEW_SYNC_VERIFIED'
        except Exception as e:
            sync_code=str(e) if isinstance(e,PilotError) else type(e).__name__
            if sync_code in BLOCKED:blocked=sync_code
            log('V3_REPLY_POST_SYNC_ERROR','baemin.reviews',{'code':sync_code})
        # Preserve independently verified DB rows even when a later target fails.
        try:
            verified=await db.evaluate("""async ({uid,ids})=>{
              const d=window.__ksRealtimeClient;
              const rows=[];
              for(let i=0;i<ids.length;i+=100){
                const q=await d.from('store_baemin_reviews').select('review_id,answered,reply_original').eq('user_id',uid).in('review_id',ids.slice(i,i+100));
                if(q.error)throw Error('REPLY_DB_READ_ERROR');
                rows.push(...(q.data||[]));
              }
              return Object.fromEntries(rows.map(r=>[r.review_id,r]));
            }""",{'uid':targets[0]['job']['uid'],'ids':[r['key'] for r in targets]})
        except Exception as e:
            log('V3_REPLY_DB_READBACK_ERROR','baemin.reviews',{'code':type(e).__name__})
    done_count=0
    for record in records:
        actual=(verified or {}).get(record['key'])
        done=bool(record['verify'] and actual and actual.get('answered') is True and norm(actual.get('reply_original'))==norm(record['text']))
        if await finish_job(db,record,done,sync_code if record['verify'] else None) and done:done_count+=1
    log('V3_REPLY_BATCH_FINISHED','baemin.reviews',{'claimed':len(records),'verified':done_count,'sync_code':sync_code,'blocked':blocked})
    if blocked in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise PilotError(blocked)
    return bool(records)

BID_PORTAL=r"""([action,args])=>(function ksBidPortal243(action,args={}){
 const text=document.body?.innerText||'';
 if(location.origin!=='https://self.baemin.com'||location.pathname.replace(/\/$/,'')!==args.path)throw Error('PORTAL_ORIGIN');
 if(document.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(text))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim(),visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none',active=e=>visible(e)&&!e.disabled&&!e.readOnly&&e.getAttribute('aria-disabled')!=='true';
 if(!/^\/shops\/\d+\/ad\/campaign\/\d+$/.test(args.path)||location.pathname.replace(/\/$/,'')!==args.path)throw Error('STORE_CAMPAIGN_UNVERIFIED');
 const title=/광고\s*(?:금액\s*(?:수정|변경)|비\s*[·ㆍ/]?\s*예산\s*(?:변경|설정|수정))/;
 // Post-submit inspection is distinct from edit validation. Do not assume every modal closes.
 if(action==='postState'||action==='confirm'||action==='keepManual'){
  const positive=/^(?:(?:네[,.]?\s*)?(?:확인|적용|변경|수정)(?:하기|할게요|하겠습니다|합니다|할래요)?|예|네)$/;
  const negative=/^(?:취소|아니요|돌아가기|닫기|나중에)$/;
  const blocked=/약관|동의|본인\s*인증|로그인|비밀번호|결제\s*수단|자동\s*결제|추가\s*결제|광고\s*(?:종료|중단|해지|시작|재개)|스마트\s*모드로\s*변경|광고\s*모드\s*변경/;
  const subject=/(?:광고\s*(?:금액|비(?:\s*[·ㆍ/]\s*예산)?\s*설정)|클릭당\s*(?:희망\s*)?광고\s*금액|입찰가|희망가)/;
  const prompt=/(?:변경|수정|적용|저장|설정).{0,70}(?:하시겠|할까요|하겠|하시나요|하시려|진행하시|맞나요|확인해|할게요|하시겠어요)|(?:변경|수정|적용|저장|설정)(?:할|하시겠)[^?？]{0,40}[?？]/;
  const completed=/(?:변경|수정|적용|저장|설정)(?:이|가|을|를)?\s*(?:정상적으로\s*)?(?:완료|되었|됐|했습니다|하였습니다)/;
  const btns=[...document.querySelectorAll('button,[role=button]')].filter(e=>visible(e)&&!e.closest('[aria-hidden=true],[inert]'));
  const inputs=[...document.querySelectorAll('input[type=text]')].filter(visible);
  const bids=inputs.filter(e=>/^50원\s*~\s*1000원까지$/.test(e.placeholder));
  const budgets=inputs.filter(e=>/^5만\s*~\s*1000만원까지$/.test(e.placeholder));
  const num=e=>Number(String(e?.value??'').replace(/,/g,''));
  const retained=bids.length===1&&budgets.length===1&&num(bids[0])===args.target&&num(budgets[0])===args.budget;
  const isBtn=e=>active(e)&&!e.closest('[aria-hidden=true],[inert]')&&getComputedStyle(e).pointerEvents!=='none';
  const dialogs=[...document.querySelectorAll('[role=dialog],[role=alertdialog],dialog[open],[aria-modal=true]')].filter(e=>visible(e)&&!e.closest('[aria-hidden=true],[inert]'));
  // Observed 2026-12-16: a separate upsell appears after Apply.
  // Only the exact ordinary ad-setting prompt may be accepted; never enable smart mode.
  const upsells=dialogs.filter(d=>{
   const t=norm(d.innerText),bs=btns.filter(b=>d.contains(b)).map(b=>norm(b.innerText)).filter(Boolean);
   return /^스마트\s*모드를\s*사용하면\s*예산\s*내에서\s*자동으로\s*최적의\s*희망가로\s*운영돼요[.!]?\s*설정\s*유지\s*스마트\s*모드\s*켜기$/.test(t)
     &&bs.length===2&&bs.includes('설정 유지')&&bs.includes('스마트 모드 켜기')&&!blocked.test(t);
  });
  const keep=upsells.length===1?btns.filter(b=>upsells[0].contains(b)&&isBtn(b)&&norm(b.innerText)==='설정 유지'):[];
  const editDialog=retained?dialogs.filter(d=>d.contains(bids[0])&&d.contains(budgets[0])&&title.test(norm(d.innerText))):[];
  const manual=editDialog.length===1&&[...editDialog[0].querySelectorAll('input[type=radio]:checked')].some(r=>{
   let t=norm(r.closest('label')?.innerText||[...(r.labels||[])].map(x=>x.innerText).join(' '));
   if(/수동\s*설정\s*모드/.test(t)&&!/스마트\s*모드/.test(t))return true;
   for(let p=r.parentElement,i=0;p&&p!==editDialog[0]&&i<5;p=p.parentElement,i++){t=norm(p.innerText);if(/수동\s*설정\s*모드/.test(t)&&!/스마트\s*모드/.test(t))return true;}
   return false;
  });
  if(upsells.length){
   const ready=upsells.length===1&&keep.length===1&&manual&&dialogs.length===2;
   const signature=norm(upsells[0].innerText)+'|'+args.target+'|'+args.budget;
   if(action==='keepManual'){
    if(!ready||signature!==args.signature)throw Error('MANUAL_KEEP_UNVERIFIED');
    document.querySelectorAll('[data-ks-bid-keep]').forEach(e=>e.removeAttribute('data-ks-bid-keep'));
    keep[0].setAttribute('data-ks-bid-keep','1');return true;
   }
   if(action==='postState'&&ready)return {code:'KEEP_MANUAL_READY',signature};
   if(action==='postState')return {code:'MANUAL_KEEP_UNVERIFIED',dialogs:dialogs.length,retained,manual};
   throw Error('MANUAL_KEEP_UNVERIFIED');
  }
  if(action==='keepManual')throw Error('MANUAL_KEEP_UNVERIFIED');
  const valid=[],finished=[];
  for(const b of btns.filter(e=>isBtn(e)&&positive.test(norm(e.innerText)))){
   for(let p=b.parentElement,i=0;p&&p!==document.body&&p!==document.documentElement&&i<10;p=p.parentElement,i++){
    const t=norm(p.innerText),within=btns.filter(e=>p.contains(e)),isModal=dialogs.includes(p);
    if(!t||t.length>1500)break;
    if(within.filter(e=>positive.test(norm(e.innerText))&&isBtn(e)).length!==1)continue;
    const cancel=within.filter(e=>negative.test(norm(e.innerText))&&isBtn(e)).length;
    if(!isModal&&cancel!==1)continue;
    if([...p.querySelectorAll('input')].some(visible))continue;
    if(blocked.test(t))break;
    const amounts=[...t.matchAll(/(?:^|[^0-9,])(\d[\d,]*)\s*원/g)].map(m=>Number(m[1].replace(/,/g,'')));
    const targetShown=amounts.includes(args.target);
    const labelled=[...t.matchAll(/(?:클릭당\s*(?:희망\s*)?광고\s*금액|입찰가|희망가)\s*[:：]?\s*(\d[\d,]*)\s*원/g)].map(m=>Number(m[1].replace(/,/g,'')));
    const money=[...t.matchAll(/(?:월\s*)?예산\s*[:：]?\s*(\d[\d,]*)\s*원/g)].map(m=>Number(m[1].replace(/,/g,'')));
    if(labelled.some(n=>n!==args.target)||money.some(n=>n!==args.budget))break;
    if(amounts.some(n=>![args.target,args.before,args.budget].includes(n)))break;
    const identifiable=subject.test(t)&&(retained||targetShown);
    const explicitAmount=isModal&&targetShown&&/(?:금액|설정값|입찰가)/.test(t);
    if(!identifiable&&!explicitAmount)continue;
    if(completed.test(t)&&!prompt.test(t)&&isModal){finished.push(p);break;}
    if(!prompt.test(t))continue;
    if(cancel!==1&&!isModal)continue;
    valid.push({b,signature:t+'|'+norm(b.innerText)});break;
   }
  }
  const v=valid.length===1?valid[0]:null;
  if(action==='confirm'){
   if(!v||v.signature!==args.signature)throw Error('CONFIRMATION_CHANGED_OR_UNVERIFIED');
   v.b.click();return true;
  }
  if(v)return {code:'CONFIRM_READY',signature:v.signature};
  if(finished.length===1&&valid.length===0)return {code:'SUCCESS_NOTICE'};
  const possible=btns.filter(e=>positive.test(norm(e.innerText))&&isBtn(e)).length;
  if(dialogs.some(e=>!bids.some(b=>e.contains(b)))||valid.length>1)return {code:'UNRECOGNIZED_DIALOG',dialogs:dialogs.length,buttons:possible,details:dialogs.slice(0,4).map(d=>({text:norm(d.innerText).slice(0,500),buttons:btns.filter(b=>d.contains(b)).map(b=>norm(b.innerText).slice(0,80)).slice(0,10)}))};
  if(bids.length||budgets.length)return {code:'EDIT_STILL_OPEN',dialogs:dialogs.length,buttons:possible};
  return {code:'DETAIL_VISIBLE',dialogs:dialogs.length};
 }
 if(action==='open'){
  if(title.test(text)&&[...document.querySelectorAll('input[type=text]')].some(e=>visible(e)&&/^50원\s*~\s*1000원까지$/.test(e.placeholder)))throw Error('EDIT_ALREADY_OPEN');
  const exact=/^(?:광고비\s*[·ㆍ/]?\s*예산\s*(?:변경|수정)|입찰가 변경|광고 금액 수정|광고금액 수정|광고 금액 변경|광고금액 변경|희망가 변경|클릭당 희망 광고금액 변경|희망 광고금액 변경)$/;
  const candidates=[...document.querySelectorAll('button,[role=button]')].filter(e=>active(e)&&exact.test(norm(e.innerText)));
  let matches=candidates;
  if(!matches.length){matches=[...document.querySelectorAll('button,[role=button]')].filter(e=>{if(!active(e)||norm(e.innerText)!=='변경')return false;let p=e.parentElement;for(let i=0;p&&i<3;i++,p=p.parentElement){const s=norm(p.innerText);if(s.length<500&&/클릭당\s*(?:희망\s*)?광고금액|입찰가|희망가/.test(s)&&!/(?:월 예산|카테고리|광고 노출)/.test(s))return true;}return false;});}
  if(matches.length!==1)throw Error('EDIT_BUTTON_UNVERIFIED');
  document.querySelectorAll('[data-ks-bid-open]').forEach(e=>e.removeAttribute('data-ks-bid-open'));matches[0].setAttribute('data-ks-bid-open','1');return true;
 }
 const inputs=[...document.querySelectorAll('input[type=text]')].filter(active);
 const bids=inputs.filter(e=>/^50원\s*~\s*1000원까지$/.test(e.placeholder)),budgets=inputs.filter(e=>/^5만\s*~\s*1000만원까지$/.test(e.placeholder));
 if(action==='dialogClosed')return !bids.length&&!budgets.length&&![...document.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].some(visible);
 if(bids.length!==1||budgets.length!==1||!title.test(text))throw Error('EDIT_DIALOG_UNVERIFIED');
 const bid=bids[0],budget=budgets[0];let scope=bid.parentElement;
 while(scope&&scope!==document.body&&(!scope.contains(budget)||![...scope.querySelectorAll('button[type=submit]')].some(e=>visible(e)&&norm(e.innerText)==='적용')||!title.test(scope.innerText||'')))scope=scope.parentElement;
 if(!scope||scope===document.body||scope===document.documentElement)throw Error('EDIT_SCOPE_UNVERIFIED');
 const radios=[...scope.querySelectorAll('input[type=radio]:checked')];if(radios.length!==1)throw Error('MODE_UNVERIFIED');
 let manual=false;const r=radios[0];
 const label=norm(r.closest('label')?.innerText||[...(r.labels||[])].map(e=>e.innerText).join(' '));if(/수동 설정 모드/.test(label)&&!/스마트 모드/.test(label))manual=true;
 for(let p=r.parentElement,i=0;!manual&&p&&p!==scope&&i<5;i++,p=p.parentElement){const s=norm(p.innerText);if(/수동 설정 모드/.test(s)&&!/스마트 모드/.test(s))manual=true;}
 if(!manual)throw Error('MANUAL_MODE_UNVERIFIED');
 const buttons=[...scope.querySelectorAll('button[type=submit]')].filter(e=>active(e)&&norm(e.innerText)==='적용');
 const num=e=>{const s=String(e.value).replace(/,/g,'');if(!/^\d+$/.test(s))throw Error('AMOUNT_FORMAT');return Number(s);};
 const cpc=num(bid),monthly=num(budget);
 if(cpc<50||cpc>1000||monthly<50000||monthly>10000000)throw Error('AMOUNT_RANGE');
 if(action==='read')return {cpc,budget:monthly,mode:'manual',ready:buttons.length===1};
 if(!Number.isInteger(args.target)||args.target<50||args.target>1000||monthly!==args.budget)throw Error('BUDGET_OR_TARGET_MISMATCH');
 if(action==='fill'){
  if(cpc!==args.before)throw Error('CURRENT_CPC_CHANGED');
  document.querySelectorAll('[data-ks-bid-input]').forEach(e=>e.removeAttribute('data-ks-bid-input'));bid.setAttribute('data-ks-bid-input','1');return true;
 }
 if(action==='submit'){
  if(cpc!==args.target||buttons.length!==1)throw Error('SUBMIT_FIELDS_UNVERIFIED');
  document.querySelectorAll('[data-ks-bid-apply]').forEach(e=>e.removeAttribute('data-ks-bid-apply'));buttons[0].setAttribute('data-ks-bid-apply','1');return true;
 }
 throw Error('UNKNOWN_ACTION');
})(action,args)"""


# Owner-saved Baemin CPC schedule; ordinary rendered merchant controls only.
import json as _bid_json, os as _bid_os
BID_KST=timezone(timedelta(hours=9))
BID_RESTRICTED={'PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED','WRONG_SCREEN','WATCH_STOPPING'}

def bid_due(schedule,revision,now):
    if schedule is None:return None
    if not isinstance(schedule,list) or len(schedule)!=7:raise PilotError('BID_SCHEDULE_SHAPE')
    if not isinstance(revision,str):raise PilotError('BID_SCHEDULE_REVISION')
    saved=datetime.fromisoformat(revision.replace('Z','+00:00'))
    if saved.tzinfo is None:raise PilotError('BID_SCHEDULE_REVISION')
    days=[]
    for day in schedule:
        if not isinstance(day,list):raise PilotError('BID_SCHEDULE_SHAPE')
        parsed={}
        for r in day:
            t=r.get('time') if isinstance(r,dict) else None
            p=r.get('price') if isinstance(r,dict) else None
            if not isinstance(t,str) or not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d',t) or t in parsed:raise PilotError('BID_SCHEDULE_TIME')
            if not isinstance(p,str) or not re.fullmatch(r'[1-9]\d{1,3}',p) or not 50<=int(p)<=1000:raise PilotError('BID_SCHEDULE_PRICE')
            parsed[t]=int(p)
        days.append(parsed)
    local=now.astimezone(BID_KST)
    for i in range(8):
        d=local.date()-timedelta(days=i)
        for t,price in sorted(days[d.weekday()].items(),reverse=True):
            at=datetime.combine(d,datetime.strptime(t,'%H:%M').time(),BID_KST)
            if at<=local:
                # Apply only the latest effective owner-saved slot. Do not replay older slots.
                if at<saved:return None
                return {'slot':at.isoformat(),'price':price,'revision':revision}
    return None

def bid_retry_delay(state, now):
    # Retry only proven pre-submit transient failures; never retry a possibly submitted write.
    if state.get('code')!='BID_FAILED_NO_WRITE':return None
    if state.get('stage') not in ('PREFLIGHT','OPEN_EDIT','EDIT_VALUES','FILL_CPC'):return None
    error=str(state.get('error',''))
    if not any(part in ('TimeoutError','BID_PORTAL_TimeoutError') for part in error.split(':')) and error!='BID_PREFLIGHT_DETAIL:BID_PREFLIGHT_DETAIL':return None
    try:
        at=datetime.fromisoformat(state['at'].replace('Z','+00:00'))
        if at.tzinfo is None:return None
        attempts=int(state.get('attempts',1))
        if attempts<1:return None
    except (KeyError,TypeError,ValueError):return None
    # First retry after 5 minutes, subsequent repeated timeouts at 30-minute intervals.
    return max(0,(at+timedelta(minutes=5 if attempts<3 else 30)-now).total_seconds())

def bid_panel(body):
    lines=[x.strip() for x in body.splitlines() if x.strip()]
    def money(label,signed=False):
        key=re.sub(r'\s+','',label)
        out=[]
        for i,line in enumerate(lines[:-1]):
            if re.sub(r'\s+','',line)!=key:continue
            m=re.fullmatch(r'\s*([-−–]?)\s*([\d,]+)\s*원(?:\s*\(\s*[\d.]+\s*%\))?\s*',lines[i+1])
            if m and (signed or not m.group(1)):out.append((-1 if m.group(1) else 1)*int(m.group(2).replace(',','')))
        return out[0] if len(out)==1 else None
    bid=money('클릭당 희망 광고금액')
    budget=money('예산')
    debit=money('사용금액',True)
    remaining=money('잔액 (잔액 비율)')
    if remaining is None:remaining=money('잔액')
    if '우리가게클릭' not in re.sub(r'\s+','',body) or not isinstance(bid,int) or not 50<=bid<=1000 or not isinstance(budget,int) or not 50000<=budget<=10000000 or debit is None or debit>0 or remaining is None or remaining<0 or budget+debit!=remaining:
        raise PilotError('BID_DETAIL_UNVERIFIED')
    return {'cpc':bid,'budget':budget,'signed_spend':debit,'cumulative_spend':-debit,'remaining':remaining,'arithmetic_verified':True,'period_type':'month','vat_basis':'excluded'}

async def bid_schedule(db):
    row=await db.evaluate("""async ()=>{
      const d=window.__ksRealtimeClient;if(!d)return {error:true};
      const s=await d.auth.getSession(),u=s.data?.session?.user?.id;if(s.error||!u)return {error:true};
      const a=await d.auth.getUser(),o=await d.rpc('store_owner_id');
      if(a.error||a.data?.user?.id!==u||o.error||o.data!==u)return {error:true};
      const q=await d.from('ks_baemin_bid_schedule_v1').select('schedule,updated_at').eq('user_id',u).maybeSingle();
      if(q.error)return {error:true};
      return {schedule:q.data?.schedule??null,revision:q.data?.updated_at??null,uid:u};
    }""")
    if not row or row.get('error'):raise PilotError('BID_SCHEDULE_READ_FAILED')
    return row

async def bid_tick(page,db,cfg,checked,refresh,save_observation,report,stopping):
    if page is None or page.is_closed() or stopping():return
    campaign=str(cfg['baemin']['campaign_id'])
    path='/shops/'+str(cfg['baemin']['shop_id'])+'/ad/campaign/'+campaign
    statefile=BASE/('bid-state-'+str(cfg['baemin']['shop_id'])+'-'+campaign+'.json')
    stage='SCHEDULE';submitted=False;state=None
    async def record(code,extra=None,persist=True):
        nonlocal state
        data={**(state or {}),**(extra or {}),'code':code,'stage':stage,'at':stamp()}
        if persist:
            tmp=statefile.with_suffix('.tmp')
            with tmp.open('w',encoding='utf-8') as f:
                _bid_json.dump(data,f,ensure_ascii=False)
                f.flush();_bid_os.fsync(f.fileno())
            _bid_os.replace(tmp,statefile)
            state=data
        log(code,'baemin.bid',{k:v for k,v in data.items() if k in ('slot','target','before','current','budget','stage','error','post_state','confirmed')})
    async def portal(action,args=None):
        await checked()
        try:return await page.evaluate(BID_PORTAL,[action,{'path':path,**(args or {})}])
        except Exception as e:
            msg=str(e)
            for code in ('PORTAL_RESTRICTED_OR_LOGIN','PORTAL_ORIGIN','STORE_CAMPAIGN_UNVERIFIED','EDIT_ALREADY_OPEN','EDIT_BUTTON_UNVERIFIED','EDIT_DIALOG_UNVERIFIED','EDIT_SCOPE_UNVERIFIED','MODE_UNVERIFIED','MANUAL_MODE_UNVERIFIED','AMOUNT_FORMAT','AMOUNT_RANGE','BUDGET_OR_TARGET_MISMATCH','CURRENT_CPC_CHANGED','INPUT_SETTER_UNVERIFIED','SUBMIT_FIELDS_UNVERIFIED','CONFIRMATION_CHANGED_OR_UNVERIFIED'):
                if code in msg:
                    if code=='PORTAL_RESTRICTED_OR_LOGIN':raise PilotError('PORTAL_REVIEW_REQUIRED') from None
                    if code=='PORTAL_ORIGIN':raise PilotError('WRONG_SCREEN') from None
                    raise PilotError(code) from None
            raise PilotError('BID_PORTAL_'+type(e).__name__) from None
    async def wait_for(read,accept,seconds,code):
        end=time.monotonic()+seconds;last=code
        while time.monotonic()<end:
            if stopping():raise PilotError('WATCH_STOPPING')
            try:
                v=await read()
                if accept(v):return v
            except PilotError as e:
                if str(e) in BID_RESTRICTED:raise
                last=str(e)
            await asyncio.sleep(.4)
        raise PilotError(code+':'+last)
    async def detail():
        body=await checked()
        if await page.locator(DIALOG).count():raise PilotError('BID_DETAIL_DIALOG_OPEN')
        if await page.get_by_placeholder(re.compile(r'^50원\s*~\s*1000원까지$')).filter(visible=True).count():raise PilotError('BID_EDIT_STILL_OPEN')
        return bid_panel(body)
    async def authorized():
        fresh=await bid_schedule(db)
        latest=bid_due(fresh['schedule'],fresh['revision'],datetime.now(timezone.utc))
        if fresh['uid']!=owner or latest!=target or stopping():raise PilotError('BID_SCHEDULE_CHANGED')
    try:
        row=await bid_schedule(db);owner=row['uid']
        target=bid_due(row['schedule'],row['revision'],datetime.now(timezone.utc))
        if statefile.exists():
            state=_bid_json.loads(statefile.read_text(encoding='utf-8'))
            if not isinstance(state,dict) or state.get('owner')!=owner:raise PilotError('BID_STATE_OWNER_UNVERIFIED')
        # A restart never repeats a submitted slot. Read the real value first.
        if state and state.get('code') in ('BID_SUBMITTING','BID_RESULT_UNCERTAIN','BID_READBACK_MISMATCH'):
            stage='RECOVERY_READBACK'
            actual=await wait_for(detail,lambda v:bool(v),12,'BID_RECOVERY_DETAIL')
            if actual['cpc']==state.get('target') and actual['budget']==state.get('budget'):
                await save_observation(actual)
                await record('BID_APPLIED_VERIFIED',{'current':actual['cpc']})
                await report('ok','BID_APPLIED_VERIFIED')
            else:
                # Never re-submit an uncertain slot. Once a newer owner-authorized slot
                # is due, a verified ordinary detail screen permits the next slot only.
                if target is not None and target['slot']!=state.get('slot') and actual['budget']==state.get('budget'):
                    old_slot=datetime.fromisoformat(state['slot'])
                    if datetime.fromisoformat(target['slot'])>old_slot:
                        log('BID_PREVIOUS_UNCERTAIN_NEW_SLOT','baemin.bid',{'current':actual['cpc'],'target':target['price']})
                        state=None
                    else:
                        await record('BID_READBACK_MISMATCH',{'current':actual['cpc']})
                        await report('error','BID_READBACK_MISMATCH')
                        return
                else:
                    await record('BID_READBACK_MISMATCH',{'current':actual['cpc']})
                    await report('error','BID_READBACK_MISMATCH')
                    return
            if state is not None:return
        if target is None:
            await report('ok' if row['schedule'] is not None else 'stopped','BID_WAIT_NEXT_SLOT' if row['schedule'] is not None else 'BID_NO_SCHEDULE')
            return
        attempts=1
        if state and state.get('slot')==target['slot'] and state.get('revision')==target['revision']:
            if state.get('code') in ('BID_APPLIED_VERIFIED','BID_ALREADY_MATCHED'):
                # Verify actual CPC, not just the previous result. Respect a later manual edit.
                stage='VERIFY_EXISTING'
                actual=await wait_for(detail,lambda v:bool(v),12,'BID_VERIFY_EXISTING_DETAIL')
                await report('ok' if actual['cpc']==target['price'] else 'error',
                             'BID_APPLIED_VERIFIED' if actual['cpc']==target['price'] else 'BID_VERIFIED_DRIFT')
                return
            retry=bid_retry_delay(state,datetime.now(timezone.utc))
            if retry is None or retry>0:
                await report('error',state.get('code','BID_RESULT_UNCERTAIN'))
                return
            attempts=int(state.get('attempts',1))+1
            # Preflight will re-read the actual price and refuse ambiguous dialogs.
        stage='PREFLIGHT'
        state={'owner':owner,'slot':target['slot'],'target':target['price'],'revision':target['revision'],'attempts':attempts}
        before=await wait_for(detail,lambda v:bool(v),12,'BID_PREFLIGHT_DETAIL')
        state.update({'before':before['cpc'],'budget':before['budget']})
        if before['cpc']==target['price']:
            await record('BID_ALREADY_MATCHED',{'current':before['cpc']})
            await report('ok','BID_ALREADY_MATCHED')
            return
        await report('partial','BID_CHECKING')
        stage='OPEN_EDIT'
        # The collector already has the service-management campaign detail open.
        await portal('open')
        await page.locator('[data-ks-bid-open="1"]').click(timeout=5000)
        stage='EDIT_VALUES'
        edit=await wait_for(lambda:portal('read'),lambda v:v and v.get('ready'),12,'BID_EDIT_NOT_READY')
        if edit['cpc']!=before['cpc'] or edit['budget']!=before['budget'] or edit['mode']!='manual':raise PilotError('BID_EDIT_VALUES_MISMATCH')
        args={'before':before['cpc'],'budget':before['budget'],'target':target['price']}
        stage='FILL_CPC'
        await portal('fill',args)
        field=page.locator('[data-ks-bid-input="1"]')
        await field.fill(str(target['price']),timeout=5000)
        await field.blur(timeout=3000)
        await wait_for(lambda:portal('read'),lambda v:v and v.get('ready') and v.get('cpc')==target['price'] and v.get('budget')==before['budget'] and v.get('mode')=='manual',5,'BID_FILL_UNVERIFIED')
        stage='SCHEDULE_RECHECK'
        await authorized()
        stage='CLICK_APPLY'
        await record('BID_SUBMITTING')
        submitted=True
        await portal('submit',args)
        await page.locator('[data-ks-bid-apply="1"]').click(timeout=5000)
        stage='POST_APPLY'
        confirmed=False;kept_manual=False;post=None;deadline=time.monotonic()+35
        while time.monotonic()<deadline:
            if stopping():raise PilotError('WATCH_STOPPING')
            post=await portal('postState',args)
            if post.get('code') in ('DETAIL_VISIBLE','SUCCESS_NOTICE'):break
            if post.get('code')=='KEEP_MANUAL_READY' and not kept_manual:
                stage='KEEP_MANUAL_RECHECK'
                await authorized()
                stage='KEEP_MANUAL_MODE'
                await portal('keepManual',{**args,'signature':post['signature']})
                await record('BID_SUBMITTING',{'kept_manual':True})
                kept_manual=True
                await page.locator('[data-ks-bid-keep="1"]').click(timeout=5000)
                log('BID_MANUAL_MODE_KEPT','baemin.bid',{'target':target['price'],'budget':before['budget']})
                stage='POST_KEEP_MANUAL'
            if post.get('code')=='CONFIRM_READY' and not confirmed:
                stage='CONFIRM_RECHECK'
                await authorized()
                stage='CLICK_CONFIRM'
                await record('BID_SUBMITTING',{'confirmed':True})
                confirmed=True
                await portal('confirm',{**args,'signature':post['signature']})
                stage='POST_CONFIRM'
            await asyncio.sleep(.7)
        stage='READBACK'
        post_code=post.get('code') if post else 'UNKNOWN'
        log('BID_POST_APPLY_SCREEN','baemin.bid',{'post_state':post_code,'confirmed':confirmed,'kept_manual':kept_manual,'dialog_count':post.get('dialogs') if post else None,'button_count':post.get('buttons') if post else None})
        # Do not dismiss or accept an unidentified confirmation. A normal
        # detail reload is allowed only when the editor/confirmation closed.
        if post_code not in ('DETAIL_VISIBLE','SUCCESS_NOTICE'):
            try:await page.screenshot(path=str(BASE/'v3-bid-post-apply-latest.png'))
            except Exception:pass
            log('BID_POST_APPLY_DIAGNOSTIC','baemin.bid',{'stage':stage,'details':post.get('details',[]) if post else []})
            raise PilotError('BID_POST_'+post_code)
        stage='RELOAD_VERIFY'
        await refresh()
        after=await wait_for(detail,lambda v:v and v.get('cpc')==target['price'] and v.get('budget')==before['budget'],20,'BID_READBACK_MISMATCH')
        stage='DB_VERIFY'
        await save_observation(after)
        await record('BID_APPLIED_VERIFIED',{'current':after['cpc'],'confirmed':confirmed,'kept_manual':kept_manual})
        await report('ok','BID_APPLIED_VERIFIED')
    except Exception as e:
        code=str(e) if isinstance(e,PilotError) else type(e).__name__
        if code in BID_RESTRICTED:
            if submitted:await record('BID_RESULT_UNCERTAIN',{'error':code})
            await report('error',code)
            raise
        if stage=='VERIFY_EXISTING':
            log('BID_VERIFY_EXISTING_FAILED','baemin.bid',{'stage':stage,'error':code})
            await report('error','BID_VERIFY_EXISTING_FAILED:'+code)
            return
        uncertain=submitted or bool(state and state.get('code') in ('BID_SUBMITTING','BID_RESULT_UNCERTAIN','BID_READBACK_MISMATCH'))
        result='BID_RESULT_UNCERTAIN' if uncertain else 'BID_FAILED_NO_WRITE'
        if state and state.get('slot') and stage!='SCHEDULE':
            await record(result,{'error':code})
        else:log(result,'baemin.bid',{'stage':stage,'error':code})
        await report('error',result+':'+stage+':'+code)
