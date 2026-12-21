'use strict';
const APP='https://keunson-sales.github.io/keunson-sales/';
const PREFIX='ks_coupang_transfer_';
const TTL=30*60*1000, ACK='ks_coupang_transfer_ack_v1';
const orderKey=r=>[r.merchant_id,r.ordered_at.slice(0,10),r.order_id].join('|');
const isSource=url=>{try{const u=new URL(url);return u.origin==='https://store.coupangeats.com'&&u.pathname.startsWith('/merchant/management/orders/')}catch{return false}};
const isDest=url=>{try{const u=new URL(url);return u.origin==='https://keunson-sales.github.io'&&u.pathname==='/keunson-sales/'}catch{return false}};
async function purge(){const all=await chrome.storage.session.get(null);const keys=Object.keys(all).filter(k=>k.startsWith(PREFIX)&&Date.now()-Number(all[k]?.at)>TTL);if(keys.length)await chrome.storage.session.remove(keys);}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
 if(!['KS_COUPANG_PREPARE','KS_COUPANG_RECEIVE','KS_COUPANG_HANDOFF'].includes(m?.type))return false;
 (async()=>{
  if(m.type==='KS_COUPANG_PREPARE'){
   if(!sender.tab?.id||!isSource(sender.url))throw Error('허용된 쿠팡 주문 화면에서만 전송할 수 있습니다.');
   if(!Array.isArray(m.orders)||!m.orders.length)throw Error('전송할 자료가 없습니다.');
   const merchant=new URL(sender.url).pathname.match(/\/orders\/([^/]+)/)?.[1];
   if(!merchant||!m.orders.every(r=>String(r.merchant_id)===merchant))throw Error('매장 정보 불일치');
   const ack=(await chrome.storage.local.get(ACK))[ACK]||{};const orders=m.all===true?m.orders:m.orders.filter(r=>ack[orderKey(r)]!==r.captured_at);if(!orders.length)return {ok:true,message:'등록 확인된 자료와 동일합니다. 전체 재전송이 필요하면 전체 전송 버튼을 사용하세요.'};if(orders.length>2000)throw Error('1회 최대 2,000건입니다. JSON 백업 후 기간을 나눠 주세요.');const payload={version:'1.1.0',count:orders.length,orders};const serialized=JSON.stringify(payload);
   if(new TextEncoder().encode(serialized).length>7*1024*1024)throw Error('전송 파일이 너무 큽니다. JSON 저장을 사용해 주세요.');
   await purge();
   const token=crypto.randomUUID(),key=PREFIX+token;await chrome.storage.session.set({[key]:{at:Date.now(),payload,tabId:null,sourceTab:sender.tab.id}});
   try{const tab=await chrome.tabs.create({url:APP+'#ks-coupang-transfer='+token,active:true});const old=(await chrome.storage.session.get(key))[key];if(old)await chrome.storage.session.set({[key]:{...old,tabId:tab.id}});}catch(e){await chrome.storage.session.remove(key);throw e;}
   return {ok:true,message:orders.length+'건 등록용 자료 준비 완료. 경영관리 탭에서 미리보기 열기 → 저장을 눌러 주세요.'};
  }
  if(!sender.tab?.id||!isDest(sender.url)||!/^[a-f0-9-]{36}$/.test(m.token||''))throw Error('전송 주소 확인 필요');
  const key=PREFIX+m.token,entry=(await chrome.storage.session.get(key))[key];if(!entry||Date.now()-entry.at>TTL)throw Error('전송 자료가 만료되었습니다. 쿠팡 화면에서 다시 전송해 주세요.');
  if(entry.tabId!==sender.tab.id)throw Error('전송 대상 탭이 아닙니다. 잠시 후 다시 확인하세요.');
  if(m.type==='KS_COUPANG_RECEIVE')return {ok:true,payload:entry.payload};
  // Only the management site's verified-save event can acknowledge individual rows.
  if(!Array.isArray(m.confirmed)||m.confirmed.length>entry.payload.orders.length)throw Error('등록 확인 정보 오류');
  const accepted=new Map(entry.payload.orders.map(r=>[orderKey(r),r.captured_at]));const ack=(await chrome.storage.local.get(ACK))[ACK]||{};let n=0;for(const x of m.confirmed){if(accepted.get(x.key)===x.captured_at){ack[x.key]=x.captured_at;n++;}}const trimmed=Object.fromEntries(Object.entries(ack).sort((a,b)=>b[1].localeCompare(a[1])).slice(0,5000));await chrome.storage.local.set({[ACK]:trimmed});return {ok:true,confirmed:n};
 })().then(respond,e=>respond({ok:false,error:String(e?.message||e)}));return true;
});


importScripts('window-ready.js');

const PC_CONFIG='ks_pc_pilot_config',PC_STATUS='ks_pc_pilot_status',PC_ALARM='ks_pc_transfer_pilot';
const KS_MOBILE_ENABLE='ks_store_mobile_enabled_v205',KS_MOBILE_STATUS='ks_store_mobile_status_v205';
const KS_REPORT59='ks_pc_report_v232',KS_MIG59='ks_coupang_only_migration_v259';
let pcBusy=false,pcOwnedOrder=null;
const KS_READ_OWNED264='ks_read_owned_tabs_v264';
const ksReadPath264=u=>{try{const x=new URL(u);return x.origin==='https://store.coupangeats.com'&&['/merchant/management/cmg/','/merchant/management/reviews'].includes(x.pathname);}catch{return false;}};
async function ksReadRecords264(){return (await chrome.storage.session.get(KS_READ_OWNED264))[KS_READ_OWNED264]||{};}
let ksReadWrite264=Promise.resolve();
function ksReadMutate264(fn){const next=ksReadWrite264.then(async()=>{const r=await ksReadRecords264();if(fn(r)!==false)await chrome.storage.session.set({[KS_READ_OWNED264]:r});});ksReadWrite264=next.catch(()=>{});return next;}
async function ksReadRemember264(t,url){if(!ksReadPath264(url))return;await ksReadMutate264(r=>{r[t.id]={id:t.id,windowId:t.windowId,orderTab:!!t.orderTab,url,created:Date.now()};});}
async function ksReadForget264(id){await ksReadMutate264(r=>{if(!r[id])return false;delete r[id];});}
async function ksReadClose264(record){
 const saved=(await ksReadRecords264())[record.id];
 if(!saved||saved.windowId!==record.windowId||saved.created!==record.created)return false;
 let t,w;try{t=await chrome.tabs.get(saved.id);w=await chrome.windows.get(saved.windowId,{populate:true});}catch{await ksReadForget264(saved.id);return false;}
 if(t.windowId!==saved.windowId||!(ksReadPath264(t.url)||t.url==='about:blank')||(t.pendingUrl&&!(ksReadPath264(t.pendingUrl)||t.pendingUrl==='about:blank'))){await ksReadForget264(saved.id);return false;}
 if(saved.orderTab){if(t.active){await ksReadForget264(saved.id);return false;}}
 else if(w.state!=='minimized'||w.focused||w.tabs?.length!==1||w.tabs[0]?.id!==saved.id){await ksReadForget264(saved.id);return false;}
 const latest=(await ksReadRecords264())[saved.id];if(!latest||latest.created!==saved.created)return false;
 try{if(saved.orderTab)await chrome.tabs.remove(saved.id);else await chrome.windows.remove(saved.windowId);}catch{return false;}
 await ksReadForget264(saved.id);if(pcOwnedOrder?.id===saved.id)pcOwnedOrder=null;return true;
}
chrome.tabs.onActivated.addListener(info=>{void (async()=>{const r=(await ksReadRecords264())[info.tabId];if(r?.orderTab)await ksReadForget264(info.tabId);})().catch(()=>{});});
chrome.windows.onFocusChanged.addListener(id=>{void (async()=>{for(const r of Object.values(await ksReadRecords264()))if(!r.orderTab&&r.windowId===id)await ksReadForget264(r.id);})().catch(()=>{});});
chrome.tabs.onRemoved.addListener(id=>{void ksReadForget264(id).catch(()=>{});});
const pcValidId=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const pcStatus=async text=>chrome.storage.local.set({[PC_STATUS]:{text,at:new Date().toISOString()}});
async function pcTab(){return (await chrome.tabs.query({url:APP+'*'})).find(t=>{try{const u=new URL(t.url);return u.origin==='https://keunson-sales.github.io'&&['/keunson-sales/','/keunson-sales/index.html'].includes(u.pathname)&&t.id!=null}catch{return false}});}
async function ksCpBusy59(){return (typeof ksCpStarting!=='undefined'&&!!ksCpStarting)||(typeof ksCpRead==='function'&&!!(await ksCpRead()));}
function ksTransientRead(e){const s=String(e?.message||e||'');return !/제한|로그인|인증|권한|접근\s*거부|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests/i.test(s)&&/AD_SUMMARY_NOT_READY|SUMMARY_READY|PAGE_LOADING|BACKGROUND_PAGE_NOT_READY|REVIEW_SCREEN_NOT_READY|PREPARED_AD_SUMMARY_NOT_READY|ORDER_BACKGROUND_TAB_ACTIVATED|PREPARED_TAB_UNAVAILABLE|이전.*결과 미확인|업데이트\/재시작/i.test(s);}
async function pcPage(op,input){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)throw Error('MANAGEMENT_NOT_READY');
 const a=await db.auth.getSession(),owner=a.data?.session?.user?.id;if(a.error||!owner)throw Error('LOGIN_REQUIRED');
 const read=async q=>{const {data,error}=await q;if(error)throw Error(error.message);return data;};
 if(await read(db.rpc('store_owner_id'))!==owner)throw Error('OWNER_REQUIRED');
 const table='ks_pc_transfer_pilot_v1',device=input.device;
 if(!/^[0-9a-f-]{36}$/i.test(device||''))throw Error('DEVICE_INVALID');
 const row=()=>db.from(table).select('device_id,enabled,heartbeat_at,command_id,command,state,expires_at').eq('owner_id',owner).eq('device_id',device);
 if(op==='poll'){
  let r=await read(row().maybeSingle());
  if(!r){await read(db.from(table).insert({device_id:device,enabled:true,heartbeat_at:new Date().toISOString()}));return null;}
  if(!r.enabled||Date.now()-Date.parse(r.heartbeat_at)>=300000)await read(db.from(table).update({enabled:true,heartbeat_at:new Date().toISOString()}).eq('owner_id',owner).eq('device_id',device));
  return r.state==='pending'&&r.command_id&&Date.parse(r.expires_at)>Date.now()?r:null;
 }
 if(op==='disable'){await read(db.from(table).update({enabled:false}).eq('owner_id',owner).eq('device_id',device));return true;}
 if(op==='claim'){
  if(input.command!=='sync_coupang_reviews'&&input.command!=='check'&&input.command!=='collection_readiness')throw Error('UNSUPPORTED_COMMAND');
  return await read(db.from(table).update({state:'running',finished_at:null}).eq('owner_id',owner).eq('device_id',device).eq('command_id',input.id).eq('command',input.command).eq('state','pending').gt('expires_at',new Date().toISOString()).select('command_id').maybeSingle());
 }
 if(op==='finish'){const r=await read(db.from(table).update({state:input.state,result:input.result,finished_at:new Date().toISOString()}).eq('owner_id',owner).eq('device_id',device).eq('command_id',input.id).eq('state','running').select('state').maybeSingle());return r?.state===input.state;}
 if(op==='report'){const x=input.snapshot;if(x?.schema!==1||x.version!=='2.0.66'||JSON.stringify(x).length>4096)throw Error('REPORT_FORMAT');return !!await read(db.from(table).update({collector_status:x,collector_status_at:new Date().toISOString()}).eq('owner_id',owner).eq('device_id',device).select('device_id').maybeSingle());}
 throw Error('UNKNOWN_OPERATION');
}
async function pcCall(tab,op,input){return ksV2Call(input.device,op,input);}
async function ksStorePage(op,input){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)throw Error('MANAGEMENT_NOT_READY');const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)throw Error('LOGIN_REQUIRED');
 const read=async q=>{const r=await q;if(r.error)throw Error(r.error.message);return r.data;};
 if(await read(db.rpc('store_owner_id'))!==uid)throw Error('OWNER_REQUIRED');
 if(op==='adSave'){
  const x=input.snapshot;if(x?.platform!=='coupang'||x.campaign_key!=='1008661')throw Error('PLATFORM_UNVERIFIED');
  const r=await read(db.rpc('ks_pc_save_ad_observation_v1',{p_device:input.device,p_snapshot:x}));if(!r?.ok||!['DB_SAVED','ALREADY_SAVED'].includes(r.code))throw Error('AD_DB_SAVE_FAILED');
  const fields=['cumulative_spend','ad_sales','ad_orders','ad_impressions','ad_clicks','new_customers'];
  const row=await read(db.from('ks_cloud_ad_observations_v1').select([...fields,'kind','delta_spend'].join(',')).eq('user_id',uid).eq('platform','coupang').eq('campaign_key','1008661').eq('observed_at',x.observed_at).maybeSingle());
  if(!row||fields.some(k=>row[k]===null||Number(row[k])!==x[k]))throw Error('AD_DB_VERIFY_FAILED');
  return {ok:true,code:r.code,kind:row.kind,delta:row.delta_spend};
 }
 const table='ks_mobile_review_jobs_v1',j=input.job;
 if(op==='claimReview'){const r=await read(db.rpc('ks_claim_coupang_mobile_review_job_v1',{p_device:input.device}));return (Array.isArray(r)?r[0]:r)||null;}
 if(j?.platform!=='coupang'||j.approved!==true)throw Error('REPLY_PLATFORM_UNVERIFIED');
 if(op==='verifyReviewJob'){
  const current=await read(db.from(table).select('request_id,user_id,platform,action,items,approved,state,device_id,expires_at').eq('request_id',j.request_id).eq('user_id',uid).maybeSingle());
  if(!current||current.state!=='running'||current.device_id!==input.device||current.approved!==true||current.action!=='register'||current.platform!=='coupang'||JSON.stringify(current.items)!==JSON.stringify(j.items)||Date.parse(current.expires_at)<=Date.now())throw Error('APPROVAL_UNVERIFIED');
  const rows=await read(db.from('store_coupang_reviews').select('review_key,reply_draft,reply_approved,reply_status').eq('user_id',uid).in('review_key',j.items.map(x=>x.id)));
  if(rows.length!==j.items.length||j.items.some(x=>!rows.some(r=>r.review_key===x.id&&r.reply_approved===true&&r.reply_draft===x.text&&r.reply_status==='unanswered')))throw Error('DRAFT_UNVERIFIED');return true;
 }
 if(op==='reviewResult'){
  let count=0;for(const x of input.verified){if(!j.items.some(r=>r.id===x.id&&r.text===x.text))throw Error('APPROVAL_UNVERIFIED');
   const r=await read(db.from('store_coupang_reviews').update({reply_status:'candidate',reply_candidate:x.text,reply_approved:false,updated_at:new Date().toISOString()}).eq('user_id',uid).eq('review_key',x.id).eq('reply_draft',x.text).select('review_key,reply_status,reply_candidate').maybeSingle());
   if(!r||r.reply_status!=='candidate'||r.reply_candidate!==x.text)throw Error('REPLY_DB_VERIFY_FAILED');count++;}
  return count;
 }
 if(op==='finishReview'){const r=await read(db.from(table).update({state:input.state,finished_at:new Date().toISOString(),result:input.result}).eq('request_id',j.request_id).eq('user_id',uid).eq('platform','coupang').eq('device_id',input.device).eq('state','running').select('state').maybeSingle());if(r?.state!==input.state)throw Error('REPLY_FINISH_UNVERIFIED');return true;}
 throw Error('UNKNOWN_OPERATION');
}
async function ksStoreCall(tab,op,input){if(op==='adSave')return ksV2Persist(input.device,op,{snapshot:input.snapshot});const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:ksStorePage,args:[op,input]});if(r?.length!==1||r[0].result===undefined)throw Error('NO_PAGE_RESPONSE');return r[0].result;}

async function pcWindow(url,purpose='read'){
 let w;
 try{
  w=await chrome.windows.create({url:'about:blank',focused:false,state:'minimized',type:'normal'});
  if(w?.id==null||w.tabs?.length!==1||w.tabs[0].id==null)throw Error('BACKGROUND_WINDOW_UNAVAILABLE');
  const t={windowId:w.id,id:w.tabs[0].id};if(purpose==='read'){await ksReadRemember264(t,url);t.readOwned=true;}
  await ksConfirmMinimized(w.id, 'BACKGROUND_WINDOW_NOT_MINIMIZED');
  await chrome.tabs.update(t.id,{url});return t;
 }catch(e){if(w?.id!=null){const r=w.tabs?.[0]?.id!=null?(await ksReadRecords264())[w.tabs[0].id]:null;if(r)await ksReadClose264(r);else if(purpose==='reply')try{await chrome.windows.remove(w.id);}catch{}}throw e;}
}
// Only ordinary inactive Coupang ad tabs are owned by this worker.
async function pcOrderTab(management,url){
 if(!['https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F','https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F%3FsourceType%3Dmp_left_navigation_bar'].includes(url))throw Error('BACKGROUND_TAB_URL_UNVERIFIED');
 const w=management?.windowId!=null?await chrome.windows.get(management.windowId):(await chrome.windows.getAll({windowTypes:['normal']})).find(x=>x.type==='normal');
 if(!w)return pcWindow(url);
 if(w.type!=='normal'||!['normal','maximized','fullscreen','minimized'].includes(w.state))throw Error('ORDER_BACKGROUND_TAB_UNAVAILABLE');
 let t;try{
  t=await chrome.tabs.create({windowId:w.id,url:'about:blank',active:false});
  if(t?.id==null||t.active||t.windowId!==w.id)throw Error('ORDER_BACKGROUND_TAB_UNAVAILABLE');
  const owned={id:t.id,windowId:w.id,orderTab:true,activated:false,readOwned:true};pcOwnedOrder=owned;
  await ksReadRemember264(owned,url);
  await pcWindowGuard(owned);await chrome.tabs.update(t.id,{url});return owned;
 }catch(e){if(t?.id!=null){const r=(await ksReadRecords264())[t.id];if(r)await ksReadClose264(r);}throw e;}
}
// Explicitly linked, user-initialized portal tab; never navigate/close/activate it.
const PC_PREPARED='ks_prepared_portal_tabs_v224';
async function pcPreparedOrNew(management,platform,url){
 if(platform!=='coupang')throw Error('UNSUPPORTED_PLATFORM');
 const prefs=(await chrome.storage.local.get('ks_prepared_portal_preferences_v228')).ks_prepared_portal_preferences_v228||{};
 const existing=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]||{};
 if(!existing.coupang&&prefs.coupang===true){
  const u=new URL(url),tabs=(await chrome.tabs.query({url:u.origin+'/*'})).filter(t=>{try{const v=new URL(t.url);return t.id!=null&&!t.active&&!t.discarded&&t.status==='complete'&&v.origin===u.origin&&v.pathname===u.pathname}catch{return false}});
  if(tabs.length===1)await chrome.storage.session.set({[PC_PREPARED]:{coupang:{id:tabs[0].id}}});
 }
 const linked=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]?.[platform];
 if(!linked)return pcOrderTab(management,url);
 let t,w;try{t=await chrome.tabs.get(linked.id);w=await chrome.windows.get(t.windowId);}catch{await chrome.storage.session.set({[PC_PREPARED]:{}});return pcOrderTab(management,url);}
 const expected=new URL(url),actual=new URL(t.url||'about:blank');
 if(t.active||t.status!=='complete'||actual.origin!==expected.origin||actual.pathname!==expected.pathname||w.type!=='normal'||!['normal','maximized','fullscreen','minimized'].includes(w.state))throw Error('PREPARED_TAB_UNAVAILABLE');
 const borrowed={id:t.id,windowId:t.windowId,orderTab:true,activated:false,borrowed:true,expectedOrigin:expected.origin,expectedPath:expected.pathname};
 pcOwnedOrder=borrowed;
 try{await pcWindowGuard(borrowed);return borrowed;}catch(e){pcOwnedOrder=null;throw e;}
}
async function pcCloseOwned(t){
 if(t?.readOwned){const r=(await ksReadRecords264())[t.id];if(r)await ksReadClose264(r);if(pcOwnedOrder?.id===t.id)pcOwnedOrder=null;return;}
 if(t?.borrowed){if(pcOwnedOrder?.id===t.id)pcOwnedOrder=null;return;}
 if(t?.orderTab){try{const a=await chrome.tabs.get(t.id);if(!a.active&&a.windowId===t.windowId)await chrome.tabs.remove(t.id);}catch{}finally{if(pcOwnedOrder?.id===t.id)pcOwnedOrder=null;}return;}
 if(t?.windowId!=null)try{await chrome.windows.remove(t.windowId);}catch{}
}
async function pcWindowGuard(t){
 if(t.readOwned){const r=(await ksReadRecords264())[t.id];if(!r||r.windowId!==t.windowId)throw Error('ORDER_BACKGROUND_TAB_ACTIVATED');}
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
async function pcWaitPage(t,url){
 const deadline=Date.now()+45000;
 while(Date.now()<deadline){
  await pcWindowGuard(t);const a=await chrome.tabs.get(t.id);
  if(a.status==='complete'){
   const u=new URL(a.url||'about:blank');
   if(u.href!=='about:blank'&&u.origin!==new URL(url).origin)throw Error('PORTAL_RESTRICTED');
   if(u.origin===new URL(url).origin){
    if(u.pathname!==new URL(url).pathname)throw Error('PORTAL_RESTRICTED');return;
   }
  }
  await new Promise(r=>setTimeout(r,1000));
 }
 throw Error('BACKGROUND_PAGE_NOT_READY');
}

importScripts('store/pc-report-v231.js','store/ads-worker.js','store/review-worker-v239.js','store/mobile-worker-v246.js');
