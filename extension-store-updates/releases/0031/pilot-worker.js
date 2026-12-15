'use strict';
const PC_PILOT='ks_pc_transfer_pilot_v1', PC_ALARM='ks_pc_transfer_pilot', PC_CONFIG='ks_pc_pilot_config', PC_STATUS='ks_pc_pilot_status';
const PC_CACHE='ks_baemin_settlement_v1_records', PC_DAILY='ks_baemin_daily_v214';
let pcBusy=false;
let pcOwnedOrder=null;
const pcDiagCodes=new Set(["REVIEW_SYNC_DISABLED","REVIEW_SYNC_BUSY","REVIEW_SYNC_READ_FAILED","REVIEW_SYNC_COVERAGE","REVIEW_SYNC_SAVE_FAILED","CACHE_FORMAT", "CONTENT_PANEL_DETACHED", "CONTENT_PANEL_UNVERIFIED", "CONTENT_PARSER_MISSING", "CONTENT_HANDSHAKE_FAILED", "CONTENT_VERSION_MISMATCH", "CACHE_MISSING_OR_INCOMPLETE", "CACHE_SIZE", "CACHE_STATUS_REVIEW", "CACHE_VERIFY_MISMATCH", "CALENDAR_APPLY_UNVERIFIED", "COLLECTION_ERROR", "COLLECTION_TIMEOUT", "COLLECTION_UNCONFIRMED", "COLLECTOR_BUSY", "DATE_CELL_UNVERIFIED", "CALENDAR_CLOSE_UNVERIFIED","DATE_DIALOG_UNVERIFIED", "DATE_END_CELL_UNVERIFIED", "DATE_FIELD_UNVERIFIED", "DATE_FILTER_UNVERIFIED", "DATE_MODE_UNVERIFIED", "DATE_SELECTION_UNVERIFIED", "DB_VERIFY_MISMATCH", "DB_VERIFY_UNCONFIRMED", "DISABLED", "EXISTING_PREVIEW", "FINANCIAL_FORMAT", "FIRST_PAGE_REQUIRED", "INVALID_COMMAND", "INVALID_DATE", "INVALID_PROGRESS", "LOCAL_APPROVAL_REQUIRED", "LOGIN_REQUIRED", "MANAGEMENT_NOT_READY", "MANAGEMENT_ORIGIN", "MANAGEMENT_SAVE_REVIEW", "NO_PAGE_RESPONSE", "ORDER_DATE_UNVERIFIED", "ORDER_PAGE_UNVERIFIED", "ORDER_TOOLBAR_UNVERIFIED", "PERIOD_APPLY_UNVERIFIED", "PILOT_ERROR", "PORTAL_RESTRICTED", "PROGRESS_NOT_CONFIRMED", "REPEATED_ORDER", "SAVE_ACK_UNCONFIRMED", "SETTLEMENT_NOT_READY", "SINGLE_PORTAL_TAB_REQUIRED", "STORE_APPLY_UNVERIFIED", "STORE_SELECTION_RESET", "STORE_DIALOG_STILL_OPEN", "STORE_TOOLBAR_MISSING_AFTER_APPLY", "STORE_ALL_AFTER_APPLY", "STORE_LABEL_UNCONFIRMED", "STORE_DIALOG_UNVERIFIED", "STORE_FILTER_UNVERIFIED", "STORE_ID_UNVERIFIED", "STORE_NOT_VERIFIED", "STORE_SELECTION_UNVERIFIED", "STORE_SELECT_UNVERIFIED", "UNKNOWN_OPERATION", "BACKGROUND_WINDOW_UNAVAILABLE", "BACKGROUND_WINDOW_NOT_MINIMIZED", "BACKGROUND_PAGE_NOT_READY", "ORDER_BACKGROUND_TAB_UNAVAILABLE", "ORDER_BACKGROUND_TAB_ACTIVATED", "ORDER_BACKGROUND_STATE_UNVERIFIED", "PREPARED_TAB_UNAVAILABLE"]);
const pcDiagNames=new Set(['Error','TypeError','ReferenceError','RangeError','SyntaxError','DOMException','AbortError','TimeoutError','NotAllowedError','SecurityError','InvalidStateError']);
function pcDiagnostic(e,fallback='PILOT_ERROR'){
 const m=String(e?.message||'');const name=pcDiagNames.has(e?.name)?e.name:'UnknownError';
 const kind=/receiving end does not exist|could not establish connection/i.test(m)?'NO_RECEIVER':/message (?:port|channel) closed|asynchronous response/i.test(m)?'MESSAGE_CHANNEL_CLOSED':/cannot access contents|missing host permission|permission denied/i.test(m)?'PERMISSION_ERROR':/extension context invalidated/i.test(m)?'CONTEXT_INVALIDATED':/no tab with id|frame was removed|tab was closed/i.test(m)?'TAB_OR_FRAME_GONE':/timed? ?out|timeout/i.test(m)?'TIMEOUT':name;
 return {code:pcDiagCodes.has(m)?m:fallback,error_type:kind};
}

const pcStatus=async(text)=>chrome.storage.local.set({[PC_STATUS]:{text,at:new Date().toISOString()}});
const pcValidId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
async function pcTab(){const ts=await chrome.tabs.query({url:'https://keunson-sales.github.io/keunson-sales/*'});return ts.find(t=>{try{const u=new URL(t.url);return u.origin==='https://keunson-sales.github.io'&&['/keunson-sales/','/keunson-sales/index.html'].includes(u.pathname)&&t.id!=null;}catch{return false;}});}
// This function is executed in the existing logged-in management tab. No tokens leave the page.
async function pcPage(op,input){
 const table='ks_pc_transfer_pilot_v1';
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksRealtimeClient;if(!db)throw Error('MANAGEMENT_NOT_READY');
 const {data:session,error:authError}=await db.auth.getSession();if(authError||!session?.session?.user?.id)throw Error('LOGIN_REQUIRED');
 const owner=session.session.user.id, device=input.device;
 const read=async(q)=>{const {data,error}=await q;if(error)throw Error(error.message);return data;};
 if(op==='ready')return !!window.ksSettlement171&&typeof window.ksOpenSettlement171==='function';
 if(op==='poll'){
  let r=await read(db.from(table).select('device_id,enabled,heartbeat_at,command_id,command,target_date,target_end_date,expires_at,state,result').eq('device_id',device).maybeSingle());
  const now=new Date().toISOString();
  if(!r){await read(db.from(table).insert({device_id:device,enabled:true,heartbeat_at:now}));return null;}
  if(!r.enabled||Date.now()-Date.parse(r.heartbeat_at)>=300000)await read(db.from(table).update({enabled:true,heartbeat_at:now}).eq('device_id',device));
  if(r.state!=='pending'||!r.command_id||Date.parse(r.expires_at)<=Date.now())return null;
  return r;
 }
 if(op==='dailyQueue'){
  // Same owner-only existing command slot; do not displace a remote request.
  const r=await read(db.from(table).select('device_id,enabled,command_id,state,expires_at').eq('owner_id',owner).eq('device_id',device).maybeSingle());
  if(!r?.enabled||r.state==='running'||(r.state==='pending'&&Date.parse(r.expires_at)>Date.now()))return null;
  const id=crypto.randomUUID(), payload={command_id:id,command:'collect_visible_orders',target_date:input.date,target_end_date:null,expires_at:new Date(Date.now()+600000).toISOString(),state:'pending',finished_at:null,result:{daily_schedule:'05:00 KST',run_day:input.day}};
  let q=db.from(table).update(payload).eq('owner_id',owner).eq('device_id',device).eq('enabled',true).eq('state',r.state);
  q=r.command_id?q.eq('command_id',r.command_id):q.is('command_id',null);
  return await read(q.select('device_id,enabled,command_id,command,target_date,target_end_date,expires_at,state,result').maybeSingle());
 }
 if(op==='collectorReport'){
  const x=input.snapshot;if(!x||x.schema!==1||!/^2\.0\.\d+$/.test(x.version)||JSON.stringify(x).length>4096||!/^[0-9a-f-]{36}$/i.test(device))throw Error('상태 보고 형식 확인 필요');
  const r=await read(db.from(table).update({collector_status:x,collector_status_at:new Date().toISOString()}).eq('owner_id',owner).eq('device_id',device).select('device_id').maybeSingle());return !!r;
 }
 if(op==='disable'){await read(db.from(table).update({enabled:false}).eq('device_id',device));return true;}
 if(op==='claim')return await read(db.from(table).update({state:'running',finished_at:null}).eq('device_id',device).eq('command_id',input.id).eq('state','pending').gt('expires_at',new Date().toISOString()).select('command_id').maybeSingle());
 if(op==='finish'){await read(db.from(table).update({state:input.state,result:input.result,finished_at:new Date().toISOString()}).eq('device_id',device).eq('command_id',input.id).eq('state','running'));return true;}
 if(op==='readiness'){
  const rows=await read(db.rpc('ks_baemin_home_health_v1'));
  const tasks=['ads','reviews','settlement'];
  const items=tasks.map(task=>{const r=Array.isArray(rows)?rows.find(x=>x.task===task):null;return {task,state:r?.state||'unknown',error_code:r?.error_code||null,reported_at:r?.reported_at||null};});
  return {code:'COLLECTION_STATUS',tasks:items,platform_requests:0};
 }
 if(op==='continue'){
  const q=await read(db.from(table).update({state:'pending',result:input.result,finished_at:null}).eq('device_id',device).eq('command_id',input.id).eq('state','running').select('command_id').maybeSingle());
  if(!q)throw Error('PROGRESS_NOT_CONFIRMED');return true;
 }
 if(op==='transfer'){
  if(!window.ksSettlement171||typeof window.ksOpenSettlement171!=='function')throw Error('SETTLEMENT_NOT_READY');
  const rows=input.rows, date=input.date;
  if(!Array.isArray(rows)||!rows.length||rows.length>2000||JSON.stringify(rows).length>12*1024*1024)throw Error('CACHE_SIZE');
  // Use existing parser/save workflow; reject if any expected amount cannot be verified.
  const amount=(raw,label)=>{const m=[...String(raw).replace(/\r/g,'').matchAll(new RegExp('(?:^|\\n)'+label+'[ \\t]*\\n[ \\t]*([-+]?\\d[\\d,]*)원','g'))];if(m.length!==1)throw Error('FINANCIAL_FORMAT');return Number(m[0][1].replace(/,/g,''));};
  const expected=new Map();for(const r of rows){if(r.platform!=='baemin'||r.ordered_at?.slice(0,10)!==date||r.capture_status!=='raw_financial'||expected.has(r.order_id))throw Error('CACHE_FORMAT');expected.set(r.order_id,{gross:amount(r.raw_settlement_text,'주문금액'),net:amount(r.raw_settlement_text,'입금예정금액(?: \\([^\\n]*\\))?')});}
  if(document.querySelector('#ks171save')?.disabled===false&&!document.querySelector('#ks171preview')?.hidden)throw Error('EXISTING_PREVIEW');
  const before=document.getElementById('ks235ImportState')?.textContent||'';
  window.ksOpenSettlement171();window.ksSettlement171.accept({version:'1.1.2',count:rows.length,orders:rows},true);
  const deadline=Date.now()+90000;let savedMessage='';
  while(Date.now()<deadline){const msg=document.getElementById('ks235ImportState')?.textContent||'';if(/서버 저장 실패|확인 후 수동 저장 필요|전송 실패|이전 미저장 자료|저장 진행 중/.test(msg)&&msg!==before)throw Error('MANAGEMENT_SAVE_REVIEW');if(/서버 저장 확인/.test(msg)&&msg!==before){savedMessage=msg;break;}await new Promise(r=>setTimeout(r,750));}
  if(!savedMessage)throw Error('SAVE_ACK_UNCONFIRMED');
  const ids=[...expected.keys()];let verified=0;for(let i=0;i<ids.length;i+=100){const actual=await read(db.from('baemin_settlement_v14171').select('order_id,gross,net').eq('owner_id',owner).eq('order_date',date).in('order_id',ids.slice(i,i+100)));for(const r of actual||[]){const e=expected.get(r.order_id);if(e&&Number(r.gross)===e.gross&&Number(r.net)===e.net)verified++;}}
  if(verified!==ids.length)throw Error('DB_VERIFY_MISMATCH');return {code:'DB_VERIFIED',count:verified,date};
 }
 throw Error('UNKNOWN_OPERATION');
}
async function pcCall(tab,op,input){const r=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:pcPage,args:[op,input]});if(!r?.length||r[0].result===undefined)throw Error('NO_PAGE_RESPONSE');return r[0].result;}
const pcDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x+'T00:00:00Z'))&&new Date(x+'T00:00:00Z').toISOString().slice(0,10)===x;
const pcShift=x=>new Date(Date.parse(x+'T00:00:00Z')+86400000).toISOString().slice(0,10);
// KST is UTC+09 year round. Date arithmetic is independent of PC timezone.
function pcDailyPlan(now,state){
 const k=new Date(now+9*3600000),day=k.toISOString().slice(0,10),hour=k.getUTCHours();
 const first=state?.first_day|| (hour<5?day:pcShift(day));
 return {first_day:first,day,date:new Date(Date.parse(day+'T00:00:00Z')-86400000).toISOString().slice(0,10),due:hour>=5&&day>=first&&state?.run_day!==day};
}
async function pcDailyJob(tab,cfg){
 if(!cfg.collectAllowed||cfg.dailyBaemin===false)return null;
 let state=(await chrome.storage.local.get(PC_DAILY))[PC_DAILY]||{};
 const plan=pcDailyPlan(Date.now(),state);
 if(!state.first_day){state={...state,first_day:plan.first_day};await chrome.storage.local.set({[PC_DAILY]:state});}
 if(!plan.due)return null;
 if(globalThis.ksBaeminReviewBusy?.()||ksCpStarting||await ksCpRead()||(await chrome.storage.session.get('bulk')).bulk?.active)return null;
 const job=await pcCall(tab,'dailyQueue',{device:cfg.device,day:plan.day,date:plan.date});
 if(job)await pcDailyState(job,'QUEUED');
 return job;
}
async function pcDailyState(job,code,result){
 if(job?.result?.daily_schedule!=='05:00 KST')return;
 const state=(await chrome.storage.local.get(PC_DAILY))[PC_DAILY]||{};
 await chrome.storage.local.set({[PC_DAILY]:{...state,run_day:job.result.run_day,date:job.target_date,command_id:job.command_id,code,at:new Date().toISOString(),result:result||null}});
}
function pcDayRows(cache,date){
 const done=new Set(['배달완료','포장완료','픽업완료','완료','주문완료']);
 const all=Object.values(cache).filter(r=>r?.ordered_at?.slice(0,10)===date);
 if(all.some(r=>!done.has(r.status)&&!/취소/.test(r.status||'')))throw Error('CACHE_STATUS_REVIEW');
 const rows=all.filter(r=>done.has(r.status));
 if(!rows.length||rows.some(r=>r.capture_status!=='raw_financial'||r.platform!=='baemin'||!r.order_id)||new Set(rows.map(r=>r.order_id)).size!==rows.length)throw Error('CACHE_MISSING_OR_INCOMPLETE');
 return rows;
}
function pcCacheSummary(cache){
 const dates=new Map();for(const r of Object.values(cache)){const d=r?.ordered_at?.slice(0,10);if(pcDate(d))dates.set(d,(dates.get(d)||0)+1);}
 return [...dates].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,20).map(([date,count])=>({date,count}));
}

// No browser focus or foreground fallback. The owned job window is ordinary Chrome,
// using the same approved profile, with no proxy, identity or access changes.
async function pcWindow(url){
 let w;
 try{
  w=await chrome.windows.create({url:'about:blank',focused:false,state:'minimized',type:'normal'});
  if(w?.id==null||w.tabs?.length!==1||w.tabs[0].id==null)throw Error('BACKGROUND_WINDOW_UNAVAILABLE');
  await ksConfirmMinimized(w.id, 'BACKGROUND_WINDOW_NOT_MINIMIZED');
  await chrome.tabs.update(w.tabs[0].id,{url});return {windowId:w.id,id:w.tabs[0].id};
 }catch(e){if(w?.id!=null)try{await chrome.windows.remove(w.id);}catch{}throw e;}
}
// For Baemin order collection use an owned inactive tab in the ordinary browser window.
// Never activate the tab or use a minimized-window fallback. If the user opens it, stop.
async function pcOrderTab(management,url='https://self.baemin.com/orders/history'){
 if(!['https://self.baemin.com/orders/history','https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F','https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F%3FsourceType%3Dmp_left_navigation_bar','https://keunson-sales.github.io/keunson-sales/'].includes(url))throw Error('BACKGROUND_TAB_URL_UNVERIFIED');
 const w=await chrome.windows.get(management.windowId);
 if(w.type!=='normal'||!['normal','maximized','fullscreen','minimized'].includes(w.state))throw Error('ORDER_BACKGROUND_TAB_UNAVAILABLE');
 let t;try{
  t=await chrome.tabs.create({windowId:w.id,url:'about:blank',active:false});
  if(t?.id==null||t.active||t.windowId!==w.id)throw Error('ORDER_BACKGROUND_TAB_UNAVAILABLE');
  const owned={id:t.id,windowId:w.id,orderTab:true,activated:false};pcOwnedOrder=owned;
  await pcWindowGuard(owned);await chrome.tabs.update(t.id,{url});return owned;
 }catch(e){if(t?.id!=null)await pcCloseOwned({id:t.id,windowId:w.id,orderTab:true});throw e;}
}
// Explicitly linked, user-initialized portal tab; never navigate/close/activate it.
const PC_PREPARED='ks_prepared_portal_tabs_v224';
async function pcPreparedOrNew(management,platform,url){
 const linked=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]?.[platform];
 if(!linked)return pcOrderTab(management,url);
 let t,w;try{t=await chrome.tabs.get(linked.id);w=await chrome.windows.get(t.windowId);}catch{throw Error('PREPARED_TAB_UNAVAILABLE');}
 const expected=new URL(url),actual=new URL(t.url||'about:blank');
 if(t.active||t.status!=='complete'||actual.origin!==expected.origin||actual.pathname!==expected.pathname||w.type!=='normal'||!['normal','maximized','fullscreen','minimized'].includes(w.state))throw Error('PREPARED_TAB_UNAVAILABLE');
 const borrowed={id:t.id,windowId:t.windowId,orderTab:true,activated:false,borrowed:true,expectedOrigin:expected.origin,expectedPath:expected.pathname};
 pcOwnedOrder=borrowed;
 try{await pcWindowGuard(borrowed);return borrowed;}catch(e){pcOwnedOrder=null;throw e;}
}
async function pcCloseOwned(t){
 if(t?.borrowed){if(pcOwnedOrder?.id===t.id)pcOwnedOrder=null;return;}
 if(t?.orderTab){try{const a=await chrome.tabs.get(t.id);if(!a.active&&a.windowId===t.windowId)await chrome.tabs.remove(t.id);}catch{}finally{if(pcOwnedOrder?.id===t.id)pcOwnedOrder=null;}return;}
 if(t?.windowId!=null)try{await chrome.windows.remove(t.windowId);}catch{}
}
async function pcWindowGuard(t){
 if(t.orderTab){const a=await chrome.tabs.get(t.id);if(t.activated||a.active||a.windowId!==t.windowId)throw Error('ORDER_BACKGROUND_TAB_ACTIVATED');if(t.borrowed){const u=new URL(a.url||'about:blank');if(u.origin!==t.expectedOrigin||u.pathname!==t.expectedPath)throw Error('PREPARED_TAB_UNAVAILABLE');}return;}
 const w=await chrome.windows.get(t.windowId);if(w.state!=='minimized'||w.focused)throw Error('BACKGROUND_WINDOW_NOT_MINIMIZED');
}
// Use browser-owned tab metadata, not document.visibilityState. Never activate a tab.
function pcOrderActivated(info){if(pcOwnedOrder?.id===info.tabId)pcOwnedOrder.activated=true;}
async function pcOrderState(sender){
 const t=pcOwnedOrder;
 if(!t||sender.id!==chrome.runtime.id||sender.tab?.id!==t.id||sender.frameId!==0)return {ok:false,code:'ORDER_BACKGROUND_STATE_UNVERIFIED'};
 try{await pcWindowGuard(t);return {ok:true};}catch(e){return {ok:false,code:e.message==='ORDER_BACKGROUND_TAB_ACTIVATED'?e.message:'ORDER_BACKGROUND_STATE_UNVERIFIED'};}
}
async function pcWaitPage(t,url,management=false){
 const deadline=Date.now()+45000;
 while(Date.now()<deadline){
  await pcWindowGuard(t);const a=await chrome.tabs.get(t.id);
  if(a.status==='complete'){
   const u=new URL(a.url||'about:blank');
   if(u.href!=='about:blank'&&u.origin!==new URL(url).origin)throw Error('PORTAL_RESTRICTED');
   if(u.origin===new URL(url).origin){
    if(management){try{if(await pcCall(t,'ready',{}))return;}catch{}}
    else {if(u.pathname!==new URL(url).pathname)throw Error('PORTAL_RESTRICTED');return;}
   }
  }
  await new Promise(r=>setTimeout(r,1000));
 }
 throw Error('BACKGROUND_PAGE_NOT_READY');
}
async function pcCheckExistingPortal(){
 const ts=await chrome.tabs.query({url:'https://self.baemin.com/*'});
 for(const t of ts){
  const r=await chrome.scripting.executeScript({target:{tabId:t.id},func:()=>({restricted:/과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|Too Many Requests|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시후 다시 시도|잠시 후 다시 시도|Access Denied|Forbidden/i.test(document.body?.innerText||'')||/\/(login|signin)(?:\/|$)/i.test(location.pathname),busy:document.querySelector('#ks-baemin-settlement-host')?.shadowRoot?.getElementById('stop')?.disabled===false})});
  if(!r?.length||!r[0].result)throw Error('NO_PAGE_RESPONSE');
  if(r[0].result.restricted)throw Error('PORTAL_RESTRICTED');
  if(r[0].result.busy)throw Error('COLLECTOR_BUSY');
 }
}

// A normal time slice is not an access error. Only continue after verified DB save and measurable progress.
function pcOrderContinuation(job,outcome,saved,now=Date.now()){
 if(outcome?.code!=='PAGE_SCAN_PARTIAL'||outcome.reason!=='TIME_SLICE'||saved?.code!=='DB_VERIFIED')return null;
 const previous=job.result?.code==='ORDER_SLICE_PROGRESS'?job.result:null;
 const slices=previous?.slices||0;
 if(!Number.isInteger(slices)||slices<0||slices>=2||!Number.isSafeInteger(saved.count)||saved.count<= (previous?.count||0)||Date.parse(job.expires_at)-now<240000)return null;
 return {code:'ORDER_SLICE_PROGRESS',slices:slices+1,count:saved.count,pages:outcome.pages,seen:outcome.seen,date:job.target_date,...(job.result?.daily_schedule==='05:00 KST'?{daily_schedule:'05:00 KST',run_day:job.result.run_day}:{})};
}
async function pcTick(){
 if(pcBusy)return;pcBusy=true;let tab,job,cfg,ownedWindow,claimed=false,progress=null,stage='CONFIG',sourceDiag=null;
 try{
  cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(!cfg?.enabled||!pcValidId(cfg.device))return;
  stage='MANAGEMENT_TAB';tab=await pcTab();if(!tab){await pcStatus('경영관리 탭 및 로그인 필요');return;}
  stage='POLL';job=await pcCall(tab,'poll',{device:cfg.device});await ksPcReport231(tab,cfg).catch(()=>{});if(!job){stage='DAILY_SCHEDULE';job=await pcDailyJob(tab,cfg);}if(!job){await pcStatus('원격 지시 대기 · 설정된 광고/리뷰 작업 확인');await ksStoreTick(tab,cfg);return;}
  if(!pcValidId(job.command_id)||!['check','transfer_cached','transfer_cached_range','collection_readiness','collect_visible_orders','sync_baemin_reviews','sync_coupang_reviews'].includes(job.command))throw Error('INVALID_COMMAND');
  stage='CLAIM';const claim=await pcCall(tab,'claim',{device:cfg.device,id:job.command_id});if(!claim)return;claimed=true;await pcDailyState(job,'RUNNING');
  stage='LOCAL_CONFIG';const current=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(!current?.enabled||current.device!==cfg.device||(job.result?.daily_schedule==='05:00 KST'&&current.dailyBaemin===false))throw Error('DISABLED');
  if(['sync_baemin_reviews','sync_coupang_reviews'].includes(job.command)){stage='REVIEW_SYNC';const platform=job.command==='sync_baemin_reviews'?'baemin':'coupang';const result=await ksRunReviewSync(tab,platform);await pcCall(tab,'finish',{device:cfg.device,id:job.command_id,state:'done',result});await pcStatus('댓글 동기화 완료 · '+platform+' · '+result.count+'건');return;}
  stage='CACHE_READ';const cache=(await chrome.storage.local.get(PC_CACHE))[PC_CACHE]||{};
  let result={code:'PC_READY',cached_count:Object.keys(cache).length,days:pcCacheSummary(cache)};
  if(job.command==='collection_readiness'){stage='READINESS';result=await pcCall(tab,'readiness',{device:cfg.device});}
  if(job.command==='collect_visible_orders'){
   stage='COLLECT_INPUT';const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),date=job.target_date;
   if(!pcDate(date)||date>=today)throw Error('INVALID_DATE');
   stage='LOCAL_PERMISSION';if(!current.collectAllowed||!await chrome.permissions.contains({origins:['https://self.baemin.com/*']}))throw Error('LOCAL_APPROVAL_REQUIRED');
   stage='PORTAL_PREFLIGHT';await pcCheckExistingPortal();
   stage='BACKGROUND_WINDOW';ownedWindow=await pcPreparedOrNew(tab,'baemin','https://self.baemin.com/orders/history');
   const source=ownedWindow;
   stage='BACKGROUND_PAGE';await pcWaitPage(source,'https://self.baemin.com/orders/history');
   await pcStatus('배민 주문 수집 · 비활성 전용 탭');
   stage='SCRIPT_INJECTION';const injected=await chrome.scripting.executeScript({target:{tabId:source.id,frameIds:[0]},files:['baemin/parser.js','baemin/collector.js']});
   const main=injected?.find(x=>x.frameId===0);
   if(!main)throw Error('CONTENT_HANDSHAKE_FAILED');
   const destination=main.documentId?{documentId:main.documentId}:{frameId:0};
   stage='CONTENT_HANDSHAKE';const handshake=await chrome.tabs.sendMessage(source.id,{type:'KS_PC_COLLECTOR_PING'},destination);
   if(handshake?.version!=='1.0.20')throw Error('CONTENT_VERSION_MISMATCH');
   if(!handshake.ok||handshake.code!=='CONTENT_READY')throw Error(pcDiagCodes.has(handshake.code)?handshake.code:'CONTENT_HANDSHAKE_FAILED');
   // Only dispatch once, after confirming the listener in the same document.
   stage='CONTENT_MESSAGE';await pcWindowGuard(source);const response=await chrome.tabs.sendMessage(source.id,{type:'KS_PC_COLLECT_VISIBLE',date,backgroundTab:true},destination);
   if(!response?.ok){const d=response?.diagnostic;const allowed=['CONTENT_START','LOCAL_PERMISSION','PORTAL_GUARD','FILTER_PREPARE','STORE_FILTER','STORE_SELECT_COMMIT','STORE_APPLY','STORE_APPLY_VERIFY','DATE_FILTER','DATE_PICK_START','DATE_PICK_END','CALENDAR_APPLY','PERIOD_APPLY','FILTER_VERIFY','COLLECTION_RUN','COLLECTION_INIT','COLLECTION_PAGE','COLLECTION_DETAIL','COLLECTION_CACHE','COLLECTION_PAGINATION','COLLECTION_FINAL'];if(d&&allowed.includes(d.stage)&&pcDiagNames.has(d.error_type))sourceDiag={stage:d.stage,error_type:d.error_type};if(sourceDiag&&d?.period){const v=d.period;sourceDiag.period=Object.fromEntries(['calendar','outer','field_exact','expanded','hidden','apply_enabled','calendar_closed_signal','target_day_selected'].filter(k=>typeof v[k]==='boolean').map(k=>[k,v[k]]));}throw Error(response?.code||'COLLECTION_UNCONFIRMED');}
   stage='COLLECTION_RESPONSE';const outcome=response.result;
   if(!outcome||!Array.isArray(outcome.ids)||!outcome.ids.length)throw Error('COLLECTION_UNCONFIRMED');
   stage='COLLECTION_CACHE_VERIFY';const fresh=(await chrome.storage.local.get(PC_CACHE))[PC_CACHE]||{};
   const ids=new Set(outcome.ids);const rows=Object.values(fresh).filter(r=>ids.has(r.order_id)&&r.ordered_at?.slice(0,10)===date&&r.platform==='baemin'&&r.capture_status==='raw_financial');
   if(rows.length!==ids.size)throw Error('CACHE_VERIFY_MISMATCH');
   stage='BACKGROUND_MANAGEMENT';await pcWindowGuard(source);if(source.borrowed){await pcCloseOwned(source);ownedWindow=await pcOrderTab(tab,'https://keunson-sales.github.io/keunson-sales/');}else await chrome.tabs.update(source.id,{url:'https://keunson-sales.github.io/keunson-sales/'});await pcWaitPage(ownedWindow,'https://keunson-sales.github.io/keunson-sales/',true);
   stage='MANAGEMENT_SAVE';const saved=await pcCall(ownedWindow,'transfer',{device:cfg.device,date,rows});if(saved?.code!=='DB_VERIFIED'||saved.count!==rows.length)throw Error('DB_VERIFY_UNCONFIRMED');
   result={code:outcome.code==='PAGE_SCAN_FINISHED'?'COLLECTION_DB_VERIFIED':'PARTIAL_COLLECTION_DB_VERIFIED',date,count:saved.count,pages:outcome.pages,seen:outcome.seen,scope:'verified_visible_orders_only',...(outcome.reason==='TIME_SLICE'?{reason:'TIME_SLICE'}:{})};
   const continuation=pcOrderContinuation(job,outcome,saved);
   if(continuation){await pcCall(tab,'continue',{device:cfg.device,id:job.command_id,result:continuation});await pcStatus('배민 정산 '+saved.count+'건 서버 검증 · 동일 요청 다음 구간 대기');return;}

  }
  if(job.command==='transfer_cached'||job.command==='transfer_cached_range'){
   const today=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),start=job.target_date,end=job.command==='transfer_cached_range'?job.target_end_date:start;
   if(!pcDate(start)||!pcDate(end)||start>end||end>=today)throw Error('INVALID_DATE');
   const range=job.command==='transfer_cached_range';
   if(range){
    // Range jobs are split by date. No new portal navigation or collection.
    // Validate all requested dates before first write; incomplete cache is not a complete day.
    const prev=job.result||{};
    const resumed=prev.code==='RANGE_PROGRESS';
    progress=resumed?{code:'RANGE_PROGRESS',next_date:prev.next_date,days_verified:prev.days_verified,count:prev.count}:{code:'RANGE_PROGRESS',next_date:start,days_verified:0,count:0};
    if(!pcDate(progress.next_date)||progress.next_date<start||progress.next_date>end||!Number.isSafeInteger(progress.days_verified)||progress.days_verified<0||!Number.isSafeInteger(progress.count)||progress.count<0||progress.days_verified!==Math.round((Date.parse(progress.next_date)-Date.parse(start))/86400000))throw Error('INVALID_PROGRESS');
    const allDates=new Set(Object.values(cache).map(r=>r?.ordered_at?.slice(0,10)));
    for(let d=start;d<=end;d=pcShift(d)){if(!allDates.has(d))throw Error('CACHE_MISSING_OR_INCOMPLETE');pcDayRows(cache,d);}
   }
   stage='CACHE_VALIDATE';const date=range?progress.next_date:start,rows=pcDayRows(cache,date);
   stage='MANAGEMENT_SAVE';result=await pcCall(tab,'transfer',{device:cfg.device,date,rows});if(result?.code!=='DB_VERIFIED'||result.count!==rows.length)throw Error('DB_VERIFY_UNCONFIRMED');
   if(range){
    progress.days_verified++;progress.count+=result.count;
    if(date<end){progress.next_date=pcShift(date);await pcCall(tab,'continue',{device:cfg.device,id:job.command_id,result:progress});await pcStatus('범위 전송 진행 · '+progress.days_verified+'일 · '+progress.count+'건 검증');return;}
    result={code:'DB_RANGE_VERIFIED',start_date:start,end_date:end,count:progress.count,days_verified:progress.days_verified,scope:'cached_rows_only'};
   }
  }
  stage='FINISH';if(job.result?.daily_schedule==='05:00 KST')result={...result,daily_schedule:'05:00 KST',run_day:job.result.run_day};await pcCall(tab,'finish',{device:cfg.device,id:job.command_id,state:'done',result});await pcDailyState(job,result.code==='COLLECTION_DB_VERIFIED'?'DONE':'PARTIAL',result);await pcStatus('원격 작업 완료 · '+result.code+' · '+(result.count??result.cached_count??0)+'건');
 }catch(e){const diagnostic=pcDiagnostic(e);const code=diagnostic.code;const detail={stage:sourceDiag?.stage||stage,error_type:sourceDiag?.error_type||diagnostic.error_type,version:chrome.runtime.getManifest().version,...(sourceDiag?.period?{period:sourceDiag.period}:{})};if(code==='PORTAL_RESTRICTED'&&cfg){cfg.collectAllowed=false;await chrome.storage.local.set({[PC_CONFIG]:cfg});}if(claimed&&job&&tab&&cfg){const failure={code,...detail,...(progress?{days_verified:progress.days_verified,count:progress.count}: {}),...(job.result?.daily_schedule==='05:00 KST'?{daily_schedule:'05:00 KST',run_day:job.result.run_day}:{})};try{await pcCall(tab,'finish',{device:cfg.device,id:job.command_id,state:'failed',result:failure});}catch{}try{await pcDailyState(job,'FAILED',failure);}catch{}}await pcStatus('원격 작업 확인 필요 · '+code+' · '+detail.stage+' · '+detail.error_type+' · V'+detail.version);}
 finally{await pcCloseOwned(ownedWindow);if(tab&&cfg?.enabled)await ksPcReport231(tab,cfg).catch(()=>{});pcBusy=false;}
}
chrome.tabs.onActivated.addListener(pcOrderActivated);
chrome.alarms.onAlarm.addListener(a=>{if(a.name===PC_ALARM)void pcTick();});
async function pcRestore(){const c=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(c?.enabled){await chrome.alarms.create(PC_ALARM,{periodInMinutes:1});void pcTick();}}
chrome.runtime.onStartup.addListener(()=>void pcRestore());chrome.runtime.onInstalled.addListener(()=>void pcRestore());
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type==='KS_PC_ORDER_TAB_STATE'){pcOrderState(sender).then(reply,()=>reply({ok:false,code:'ORDER_BACKGROUND_STATE_UNVERIFIED'}));return true;}
 if(m?.type!=='KS_PC_PILOT_SET')return false;
 if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('pilot.html'))return false;
 (async()=>{let c=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG]||{};if(!pcValidId(c.device))c.device=crypto.randomUUID();c.enabled=m.enabled===true;await chrome.storage.local.set({[PC_CONFIG]:c});if(c.enabled){await chrome.alarms.create(PC_ALARM,{periodInMinutes:1});void pcTick();}else{await chrome.alarms.clear(PC_ALARM);const t=await pcTab();if(t)try{await pcCall(t,'disable',{device:c.device});}catch{}await pcStatus('원격 지시 중지');}return c;})().then(c=>reply({ok:true,config:c}),()=>reply({ok:false}));return true;
});
