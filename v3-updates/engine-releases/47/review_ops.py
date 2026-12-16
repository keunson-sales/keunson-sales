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

async def poll_reply(page,db,checked,evidence,stopping,after_reply=None,prepare_reply=None):
    if stopping() or page is None or page.is_closed():return False
    # Fast empty poll uses current session and RLS. Only claim a newly approved V3 job.
    job=await db.evaluate("""async ()=>{
      const d=window.__ksRealtimeClient;if(!d)return null;
      const s=await d.auth.getSession(),u=s.data?.session?.user?.id;if(s.error||!u)return null;
      const q=await d.from('ks_v3_baemin_reply_jobs_v1').select('request_id,items,expires_at').eq('user_id',u).eq('state','pending').gt('expires_at',new Date().toISOString()).order('created_at').limit(1);
      if(q.error||!q.data?.length)return null;
      const a=await d.auth.getUser(),o=await d.rpc('store_owner_id');
      if(a.error||a.data?.user?.id!==u||o.error||o.data!==u)return null;
      return {uid:u,...q.data[0]};
    }""")
    if not job:return False
    device_file=BASE/'v3-reply-device.txt'
    if not device_file.exists():device_file.write_text(str(uuid.uuid4()),encoding='ascii')
    device=str(uuid.UUID(device_file.read_text(encoding='ascii').strip()))
    claimed=await db.evaluate("""async ({j,device})=>{
      const d=window.__ksRealtimeClient;
      const r=await d.from('ks_v3_baemin_reply_jobs_v1').update({state:'running',device_id:device,started_at:new Date().toISOString()}).eq('user_id',j.uid).eq('request_id',j.request_id).eq('state','pending').gt('expires_at',new Date().toISOString()).select('request_id,items,expires_at,device_id').maybeSingle();
      if(r.error||!r.data||r.data.device_id!==device)return null;
      return {...r.data,uid:j.uid};
    }""",{'j':job,'device':device})
    if not claimed:return False
    job=claimed
    sent=False;done=False;code='REPLY_UNVERIFIED';card=None;opened=False
    key='';text=''
    try:
        items=job['items']
        if len(items)!=1:raise PilotError('REPLY_JOB_INVALID')
        key=str(items[0]['id']);text=items[0]['text']
        if not re.fullmatch(r'\d{10,30}',key) or not isinstance(text,str) or not text.strip() or len(text)>5000 or '[사장님 확인 필요]' in text:raise PilotError('REPLY_JOB_INVALID')
        expires=datetime.fromisoformat(job['expires_at'].replace('Z','+00:00'))
        async def approved():
            check=await db.evaluate("""async ({j,key,text})=>{
              const d=window.__ksRealtimeClient;
              const [r,old,cur]=await Promise.all([d.from('store_baemin_reviews').select('review_id,answered,reply_original,reply_draft,reply_approved,updated_at,nickname,rating,contents,created_at_text').eq('user_id',j.uid).eq('review_id',key).maybeSingle(),d.from('ks_mobile_review_jobs_v1').select('state,expires_at').eq('user_id',j.uid).eq('platform','baemin').filter('items','cs',JSON.stringify([{id:key}])).in('state',['pending','running','uncertain']).limit(20),d.from('ks_v3_baemin_reply_jobs_v1').select('state,device_id,expires_at').eq('user_id',j.uid).eq('request_id',j.request_id).single()]);
              if(r.error||old.error||cur.error)return {diagnostic:'REPLY_APPROVAL_QUERY_ERROR',review:r.error?.code||null,legacy:old.error?.code||null,job:cur.error?.code||null};
              if(!r.data||cur.data?.state!=='running'||cur.data.device_id!==j.device_id||Date.parse(cur.data.expires_at)<=Date.now())return {diagnostic:'REPLY_APPROVAL_JOB_UNVERIFIED'};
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
        if prepare_reply is not None:
            await prepare_reply()
        else:
            await checked()
            if await page.locator(DIALOG).count():raise PilotError('REPLY_DIALOG_UNVERIFIED')
            await page.reload(wait_until='domcontentloaded',timeout=25000)
            await asyncio.sleep(1.5)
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
            # Recent reviews are covered by the existing three-day sync.
            # Let that single fresh read verify persistence and write the DB.
            cutoff=(datetime.now(timezone(timedelta(hours=9))).date()-timedelta(days=2)).strftime('%Y%m%d')
            if after_reply is not None and key[:8]>=cutoff:
                raise PilotError('REPLY_AWAITING_POST_SYNC')
            current=None
            for _ in range(12):
                await asyncio.sleep(.5)
                current=await observed()
                if current and current['answered'] and norm(current.get('reply_original'))==norm(text):break
            if not current or not current['answered'] or norm(current.get('reply_original'))!=norm(text):raise PilotError('REPLY_PORTAL_RESULT_UNVERIFIED')
            # Verify persistence from a normal fresh page, not just optimistic UI.
            if prepare_reply is not None:
                await prepare_reply()
            else:
                await checked()
                await page.reload(wait_until='domcontentloaded',timeout=25000)
                await asyncio.sleep(1.5)
            await seek(page,key,checked,expires)
            current=await observed()
            if not current or not current['answered'] or norm(current.get('reply_original'))!=norm(text):raise PilotError('REPLY_PERSISTENCE_UNVERIFIED')
        ok=await db.evaluate("""async ({j,key,text,actual})=>{
          const d=window.__ksRealtimeClient,n=x=>String(x??'').replace(/\\s+/g,' ').trim();
          const q=await d.from('store_baemin_reviews').select('answered,reply_original,reply_draft,updated_at').eq('user_id',j.uid).eq('review_id',key).single();
          if(q.error)return false;
          if(q.data.answered)return n(q.data.reply_original)===n(actual);
          if(q.data.reply_draft!==text)return false;
          const now=new Date().toISOString(),r=await d.from('store_baemin_reviews').update({answered:true,reply_original:actual,reply_approved:false,reply_updated_at:now,review_checked_at:now,updated_at:now}).eq('user_id',j.uid).eq('review_id',key).eq('answered',false).eq('reply_draft',text).eq('updated_at',q.data.updated_at).select('answered,reply_original').maybeSingle();
          return !r.error&&r.data?.answered===true&&n(r.data.reply_original)===n(actual);
        }""",{'j':job,'key':key,'text':text,'actual':current['reply_original']})
        if not ok:raise PilotError('REPLY_DB_VERIFY_ERROR')
        done=True;code='REPLY_DB_VERIFIED'
    except Exception as e:
        code=str(e) if isinstance(e,PilotError) else type(e).__name__
        if opened and not sent and card is not None:
            try:
                await checked()
                cancel=card.get_by_role('button',name='취소',exact=True).filter(visible=True)
                if await cancel.count()==1:await cancel.click(timeout=3000)
            except Exception:pass
    # A click can succeed even when the old immediate verification throws.
    # Run the existing read-only portal sync once, never submit a second time.
    sync_code=None; prior_code=code; blocked=None
    blocked_codes=('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED','WATCH_STOPPING')
    if (sent or done) and after_reply is not None and code not in blocked_codes and not stopping():
        try:
            await after_reply()
            sync_code='REVIEW_SYNC_VERIFIED'
            actual=await db.evaluate("""async ({j,key})=>{
              const d=window.__ksRealtimeClient;
              const q=await d.from('store_baemin_reviews').select('answered,reply_original').eq('user_id',j.uid).eq('review_id',key).maybeSingle();
              return q.error?null:q.data;
            }""",{'j':job,'key':key})
            if actual and actual.get('answered') is True and norm(actual.get('reply_original'))==norm(text):
                done=True;code='REPLY_DB_VERIFIED'
            elif not done:
                code='REPLY_SYNC_TARGET_UNVERIFIED'
        except Exception as e:
            sync_code=str(e) if isinstance(e,PilotError) else type(e).__name__
            if sync_code in blocked_codes:blocked=sync_code
            if not done:code='REPLY_POST_SYNC_UNVERIFIED'
            log('V3_REPLY_POST_SYNC_ERROR','baemin.reviews',{'code':sync_code,'prior_code':prior_code})
    state='done' if done else 'uncertain' if sent else 'failed'
    result={'count':int(done),'code':code,'clicked':int(sent),'error':None if done else code,'sync_code':sync_code,'prior_code':prior_code}
    try:
        finished=await db.evaluate("""async ({j,state,result})=>{
          const d=window.__ksRealtimeClient,r=await d.from('ks_v3_baemin_reply_jobs_v1').update({state,finished_at:new Date().toISOString(),result}).eq('user_id',j.uid).eq('request_id',j.request_id).eq('device_id',j.device_id).eq('state','running').select('state').maybeSingle();
          return !r.error&&r.data?.state===state;
        }""",{'j':job,'state':state,'result':result})
    except Exception:finished=False
    log('V3_REPLY_JOB_RESULT','baemin.reviews',{'state':state,'code':code,'result_saved':finished,'clicked':sent,'verified':done})
    if blocked and blocked!='WATCH_STOPPING':raise PilotError(blocked)
    if code in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise PilotError(code)
    return done
