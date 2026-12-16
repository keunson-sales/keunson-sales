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
            # Confirm all requested texts from the DB after the single fresh sync.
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
            sync_code=str(e) if isinstance(e,PilotError) else type(e).__name__
            if sync_code in BLOCKED:blocked=sync_code
            log('V3_REPLY_POST_SYNC_ERROR','baemin.reviews',{'code':sync_code})
    done_count=0
    for record in records:
        actual=(verified or {}).get(record['key'])
        done=bool(record['verify'] and actual and actual.get('answered') is True and norm(actual.get('reply_original'))==norm(record['text']))
        if await finish_job(db,record,done,sync_code if record['verify'] else None) and done:done_count+=1
    log('V3_REPLY_BATCH_FINISHED','baemin.reviews',{'claimed':len(records),'verified':done_count,'sync_code':sync_code,'blocked':blocked})
    if blocked in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise PilotError(blocked)
    return bool(records)
