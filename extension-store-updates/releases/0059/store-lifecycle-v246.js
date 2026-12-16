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
 if(op==='report'){const x=input.snapshot;if(x?.schema!==1||x.version!=='2.0.59'||JSON.stringify(x).length>4096)throw Error('REPORT_FORMAT');return !!await read(db.from(table).update({collector_status:x,collector_status_at:new Date().toISOString()}).eq('owner_id',owner).eq('device_id',device).select('device_id').maybeSingle());}
 throw Error('UNKNOWN_OPERATION');
}
async function pcCall(tab,op,input){const r=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:pcPage,args:[op,input]});if(r?.length!==1||r[0].result===undefined)throw Error('NO_PAGE_RESPONSE');return r[0].result;}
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
async function ksStoreCall(tab,op,input){const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:ksStorePage,args:[op,input]});if(r?.length!==1||r[0].result===undefined)throw Error('NO_PAGE_RESPONSE');return r[0].result;}

async function pcWindow(url){
 let w;
 try{
  w=await chrome.windows.create({url:'about:blank',focused:false,state:'minimized',type:'normal'});
  if(w?.id==null||w.tabs?.length!==1||w.tabs[0].id==null)throw Error('BACKGROUND_WINDOW_UNAVAILABLE');
  await ksConfirmMinimized(w.id, 'BACKGROUND_WINDOW_NOT_MINIMIZED');
  await chrome.tabs.update(w.tabs[0].id,{url});return {windowId:w.id,id:w.tabs[0].id};
 }catch(e){if(w?.id!=null)try{await chrome.windows.remove(w.id);}catch{}throw e;}
}
// Only ordinary inactive Coupang ad tabs are owned by this worker.
async function pcOrderTab(management,url){
 if(!['https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F','https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F%3FsourceType%3Dmp_left_navigation_bar'].includes(url))throw Error('BACKGROUND_TAB_URL_UNVERIFIED');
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
 if(platform!=='coupang')throw Error('UNSUPPORTED_PLATFORM');
 const prefs=(await chrome.storage.local.get('ks_prepared_portal_preferences_v228')).ks_prepared_portal_preferences_v228||{};
 const existing=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]||{};
 if(!existing.coupang&&prefs.coupang===true){
  const u=new URL(url),tabs=(await chrome.tabs.query({url:u.origin+'/*'})).filter(t=>{try{const v=new URL(t.url);return t.id!=null&&!t.active&&!t.discarded&&t.status==='complete'&&v.origin===u.origin&&v.pathname===u.pathname}catch{return false}});
  if(tabs.length===1)await chrome.storage.session.set({[PC_PREPARED]:{coupang:{id:tabs[0].id}}});
 }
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

const KS_STORE_ADS_KEY='ks_store_ads_config_v205', KS_STORE_ADS_STATE='ks_store_ads_state_v205';
const KS_AD_INTERVAL=600000;
const ksDelay=ms=>new Promise(r=>setTimeout(r,ms));
function ksPortalScreen(readText=true){const t=document.body?.innerText||'';return {ok:document.readyState==='complete'&&!document.querySelector('input[type=password]')&&!/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname)&&!/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t),text:readText?t:undefined};}
async function ksAdPage(tab,func,args=[]){await pcWindowGuard(tab);const result=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func,args});if(result?.length!==1||result[0].result===undefined)throw Error('광고 화면 응답 없음');return result[0].result;}
async function ksPortalPreflight(url){const origin=new URL(url).origin;for(const t of await chrome.tabs.query({url:origin+'/*'})){const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksPortalScreen,args:[false]});if(r?.[0]?.result?.ok!==true)throw Error('접근 제한 또는 로그인/로딩 상태 확인 필요');}}
function ksAdPortalState(){const t=document.body?.innerText||'';if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))return 'PORTAL_RESTRICTED';if(document.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname))return 'LOGIN_REQUIRED';if(document.readyState==='loading'||!document.body||!t.trim())return 'PAGE_LOADING';return 'READY';}
async function ksAdPreflight(url,delay=ksDelay){const origin=new URL(url).origin;for(let n=0;n<12;n++){let loading=false;for(const t of await chrome.tabs.query({url:origin+'/*'})){let state;try{const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksAdPortalState});state=r?.[0]?.result;}catch{state='PAGE_LOADING';}if(state==='PORTAL_RESTRICTED')throw Error('PORTAL_RESTRICTED · 실제 접근 제한 표시 · 직접 정상화 확인 필요');if(state==='LOGIN_REQUIRED')throw Error('LOGIN_REQUIRED · 로그인 화면이 열린 쿠팡 탭 확인 필요');if(state!=='READY')loading=true;}if(!loading)return;await delay(750);}throw Error('PAGE_LOADING · 열린 탭 준비 미완료 · 해당 탭 확인 필요');}


async function ksPollScreen(tab,fn,args,accept,{timeout=9000,interval=500,describe}={}){const until=Date.now()+timeout;let last;do{last=await ksAdPage(tab,fn,args);if(accept(last))return last;await ksDelay(interval);}while(Date.now()<until);throw Error(describe?describe(last):'광고 화면 데이터 확인 실패');}

/* V2.0.34: verified WUJIE-APP open Shadow DOM; normal portal controls only. */
'use strict';
const KS_CP_AD_URL230='https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F%3FsourceType%3Dmp_left_navigation_bar';
function ksCpControl230(action,day){
 const norm=s=>String(s||'').replace(/[\s\u200b\ufeff]+/g,' ').trim();
 const shown=e=>!!e&&e.getClientRects().length>0&&e.ownerDocument.defaultView.getComputedStyle(e).visibility!=='hidden';
 const usable=e=>shown(e)&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const all=(d,s)=>Array.from(d.querySelectorAll(s)).filter(shown);
 const only=(d,s)=>{const a=all(d,s);return a.length===1?a[0]:null;};
 const rootText=d=>d.nodeType===9?(d.body?.innerText||''):Array.from(d.children||[]).filter(e=>!['SCRIPT','STYLE','LINK','TEMPLATE'].includes(e.tagName)).map(e=>e.innerText||'').join(' ');
 const blocked=d=>{const t=rootText(d),doc=d.nodeType===9?d:d.ownerDocument;if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED');if(d.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(doc.location.pathname))throw Error('LOGIN_REQUIRED');};
 if(location.origin!=='https://store.coupangeats.com'||location.pathname.replace(/\/$/,'')!=='/merchant/management/cmg')throw Error('AD_PAGE_UNVERIFIED');
 const docs=[document];for(const f of all(document,'iframe')){try{const d=f.contentDocument;if(d?.body&&d.location.origin===location.origin)docs.push(d);}catch{}}
 const roots=[...docs];
 for(const d of docs)for(const h of d.querySelectorAll('wujie-app'))if(h.shadowRoot)roots.push(h.shadowRoot);
 for(const d of roots)blocked(d);
 // Only the supplied ordinary configurable notice; never dismiss authentication/limits.
 const modals=roots.flatMap(d=>all(d,'[data-testid="modal-contents"]'));
 if(modals.length){
  if(action!=='prepare')return null;
  if(modals.length!==1)throw Error('NOTICE_AMBIGUOUS');
  const m=modals[0],title=only(m,'[data-testid="configurable-popup-title"]');
  if(!title||!norm(title.textContent)||/로그인|인증|보안|비밀번호|동의|약관|제한|권한|결제|로그아웃/.test(norm(title.textContent)))throw Error('NOTICE_REQUIRES_REVIEW');
  const dismiss=only(m,'button[data-testid="configurable-popup-secondary-btn"]'),close=only(m,'button[data-testid="configurable-popup-close-button"]');
  if(usable(dismiss)&&norm(dismiss.textContent)==='하루 동안 보지 않기'){dismiss.click();return {notice:true};}
  if(usable(close)&&close.getAttribute('aria-label')==='Close'){close.click();return {notice:true};}
  throw Error('NOTICE_CLOSE_UNVERIFIED');
 }
 const matches=roots.flatMap(d=>all(d,'.cmgeats-widget-list').filter(s=>norm(only(s,'.widget-list-title')?.textContent)==='광고 성과 요약').map(s=>({d,s})));
 if(matches.length>1)throw Error('AD_SUMMARY_AMBIGUOUS');
 if(matches.length!==1){
  const links=all(document,'a.a-outlink').filter(a=>{
   try{const u=new URL(a.getAttribute('href'),location.href);return u.origin===location.origin&&u.pathname==='/merchant/management/cmg/'&&u.searchParams.get('cmg_revamp')==='/?sourceType=mp_left_navigation_bar'&&norm(a.querySelector('.reddot-title')?.textContent)==='광고 관리'&&(!a.target||a.target==='_self');}catch{return false;}
  });
  if(action==='prepare')return {ready:false,shell:links.length===1&&usable(links[0])};
  if(action==='menu'){if(links.length!==1||!usable(links[0]))throw Error('AD_MENU_UNVERIFIED');links[0].click();return {clicked:true};}
  return null;
 }
 if(action==='menu')return {alreadyReady:true};
 const {d,s}=matches[0];
 // Read the store selection only if a conflicting count is visible; never change it.
 const counts=[...norm(rootText(d)).matchAll(/전체\s*매장\s*[(（]\s*(\d+)\s*개\s*[)）]/g)];
 if(counts.some(x=>Number(x[1])!==1))throw Error('MULTIPLE_STORES_UNVERIFIED');
 const button=only(d,'button.calendar-dropdown-input');if(!button)return null;
 const selected=norm(only(button,'.preset-name')?.textContent)==='오늘:'&&norm(only(button,'.start-date')?.textContent)===day.slice(2).replace(/-/g,'.')&&!only(button,'.end-date');
 const summary=norm(only(s,'.widget-list-date')?.textContent)===day.replace(/-/g,'.');
 if(action==='prepare')return {ready:true,today:selected&&summary};
 if(action==='open'){if(!usable(button))throw Error('DATE_CONTROL_UNVERIFIED');button.click();return true;}
 const menu=only(d,'.date-range-select');
 if(action==='today'){if(!menu)return false;const a=all(menu,'.date-range-presets li a').filter(e=>norm(e.textContent)==='오늘');if(a.length!==1||!usable(a[0]))return false;if(!a[0].closest('li')?.classList.contains('active'))a[0].click();return true;}
 if(action==='apply'){if(!menu)return false;const a=all(menu,'.control-buttons button.ant-btn-primary').filter(e=>norm(e.textContent)==='적용');const selectedToday=all(menu,'.date-range-presets li.active a').some(e=>norm(e.textContent)==='오늘');if(!selectedToday||a.length!==1||!usable(a[0]))return false;a[0].click();return true;}
 if(action!=='read')throw Error('UNKNOWN_ACTION');if(menu||!selected||!summary)return null;
 const mapping={'주문수':'ad_orders','매출':'ad_sales','노출수':'ad_impressions','클릭수':'ad_clicks','비용':'cumulative_spend','신규 고객':'new_customers'},out={};
 for(const w of all(s,'.cmgeats-widget')){
  const label=norm(w.firstElementChild?.firstElementChild?.textContent),key=mapping[label];if(!key)continue;
  const node=only(w,'.widget-metric-data'),raw=norm(node?.textContent);if(Object.hasOwn(out,key)||!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw))return null;
  const n=Number(raw.replace(/,/g,''));if(!Number.isSafeInteger(n)||n<0)return null;out[key]=n;
 }
 return Object.keys(out).length===6?out:null;
}
async function ksCpRead231(dash){
 let tab,stage='PREFLIGHT';try{
  await ksAdPreflight(KS_CP_AD_URL230);
  stage='OPEN_WINDOW';tab=await pcPreparedOrNew(dash,'coupang',KS_CP_AD_URL230);
  stage='PAGE_LOAD';await pcWaitPage(tab,KS_CP_AD_URL230);
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  stage='SUMMARY_READY';let notices=0,shellCount=0;
  const checkNotice=x=>{if(x?.notice&&++notices>3)throw Error('NOTICE_NOT_CLOSED');};
  let r=await ksPollScreen(tab,ksCpControl230,['prepare',day],x=>{checkNotice(x);shellCount=x?.shell?shellCount+1:0;return x?.ready===true||shellCount>=4;},{timeout:45000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  if(!r.ready){
   if(tab.borrowed)throw Error('PREPARED_AD_SUMMARY_NOT_READY');
   stage='PORTAL_MENU';const nav=await ksAdPage(tab,ksCpControl230,['menu',day]);
   if(!nav?.clicked&&!nav?.alreadyReady)throw Error('AD_MENU_UNVERIFIED');
   if(nav.clicked){await ksDelay(1200);await pcWaitPage(tab,KS_CP_AD_URL230);}
   stage='SUMMARY_READY';r=await ksPollScreen(tab,ksCpControl230,['prepare',day],x=>{checkNotice(x);return x?.ready===true;},{timeout:45000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  }
  // New ordinary tabs have fresh data; linked tabs require a normal Apply to refresh.
  if(!r.today||tab.borrowed){
   stage='DATE_OPEN';await ksAdPage(tab,ksCpControl230,['open',day]);
   stage='DATE_TODAY';await ksPollScreen(tab,ksCpControl230,['today',day],v=>v===true);
   stage='DATE_APPLY';await ksPollScreen(tab,ksCpControl230,['apply',day],v=>v===true);
  }
  stage='METRIC_READ';let previous=null;
  const metrics=await ksPollScreen(tab,ksCpControl230,['read',day],x=>{const sig=x?JSON.stringify(x):null;const ok=!!sig&&sig===previous;previous=sig;return ok;},{timeout:20000,interval:1000,describe:()=> 'TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED'});
  if(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())!==day)throw Error('DATE_ROLLOVER');
  return {platform:'coupang',campaign_key:'1008661',period_start:day,period_type:'day',observed_at:new Date().toISOString(),...metrics,vat_basis:'unknown',source:'pc'};
 }catch(e){throw Error(stage+' · '+String(e?.message||e));}finally{if(tab)await pcCloseOwned(tab);}
};

function ksDuePlatforms(platforms,enabled,states,period,now=Date.now()){
 return platforms.filter(p=>enabled[p]===true&&(states[p]?.code==='RUNNING'||now-(states[p]?.at||0)>=period)).sort((a,b)=>(states[a]?.at||0)-(states[b]?.at||0));
}
async function ksAdTick(dash,cfg){
 const enabled=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};
 const states=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};
 const p=ksDuePlatforms(['coupang'],enabled,states,KS_AD_INTERVAL)[0];if(!p)return false;
 const save=async value=>{const current=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};await chrome.storage.local.set({[KS_STORE_ADS_STATE]:{...current,[p]:value}});};
 const pause=async error=>{const fresh=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};const recover=ksTransientRead(error);await chrome.storage.local.set({[KS_STORE_ADS_KEY]:{coupang:recover&&fresh.coupang===true}});await save({at:Date.now(),code:recover?'RECOVERY_WAIT':'PAUSED',error:String(error).slice(0,360),observed_at:states[p]?.observed_at??null});};
 if(states[p]?.code==='RUNNING'){await save({...states[p],at:Date.now(),code:'RECOVERY_WAIT',error:'업데이트/재시작 후 다음 정상 수집 주기 대기'});return true;}
 const started=Date.now();await save({at:started,code:'RUNNING',stage:'PORTAL_READ'});
 let stage='PORTAL_READ';try{
  const snapshot=await ksCpRead231(dash);stage='DB_SAVE';
  const current=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};if(current[p]!==true){await save({at:Date.now(),code:'DISABLED'});return true;}
  await save({at:started,code:'RUNNING',stage});const r=await ksStoreCall(dash,'adSave',{device:cfg.device,snapshot});
  await save({at:started,finished_at:Date.now(),code:'DB_VERIFIED',amount:snapshot.cumulative_spend,delta:r.delta,observed_at:snapshot.observed_at});
 }catch(e){await pause(stage+' · '+String(e?.message||'확인 필요'));}return true;
}


const KS_REVIEW_CONFIG='ks_store_reviews_config_v206',KS_REVIEW_STATE='ks_store_reviews_state_v206',KS_REVIEW_PERIOD=600000;
const KS_CP_REVIEW_URL='https://store.coupangeats.com/merchant/management/reviews';
const ksNoReceiver59=e=>/receiving end does not exist|could not establish connection/i.test(String(e?.message||e));
async function ksAutoReviewRead(p,explicitSync=false,dash=null){
 if(p!=='coupang')throw Error('UNSUPPORTED_PLATFORM');
 await ksAdPreflight(KS_CP_REVIEW_URL);
 let t;
 try{
  t=await pcWindow(KS_CP_REVIEW_URL);await pcWaitPage(t,KS_CP_REVIEW_URL);
  let ready=false;
  for(let i=0;i<30;i++){
   await pcWindowGuard(t);
   const a=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksAdPortalState});
   const state=a?.[0]?.result;if(state==='LOGIN_REQUIRED'||state==='PORTAL_RESTRICTED')throw Error(state);
   if(state!=='READY'){await ksDelay(500);continue;}
   try{const r=await chrome.tabs.sendMessage(t.id,{type:'cpReviewGuard'});if(!r?.ok)throw Error(r?.error||'쿠팡 상태 확인 필요');if(r.ready){ready=true;break;}}
   catch(e){if(!ksNoReceiver59(e))throw e;}
   await ksDelay(500);
  }
  if(!ready)throw Error('REVIEW_SCREEN_NOT_READY');
  await pcWindowGuard(t);
  const r=await chrome.tabs.sendMessage(t.id,{type:'KS_STORE_AUTO_REVIEW_READ',explicitSync});
  if(r?.ok!==true||!Array.isArray(r.reviews))throw Error(r?.error||'REVIEW_READ_FAILED');
  return {rows:r.reviews,coverage:r.coverage};
 }finally{if(t)await pcCloseOwned(t);}
}
function ksReviewCoverage59(read){
 const c=read?.coverage;
 if(!Array.isArray(read?.rows)||!c||!Number.isInteger(c.pages)||c.pages<1||c.pages>15||typeof c.complete!=='boolean')throw Error('REVIEW_SYNC_COVERAGE');
 return c;
}
async function ksReviewJob59(dash,explicitSync){
 const cfg=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};
 if(cfg.coupang!==true)throw Error('REVIEW_SYNC_DISABLED');
 const states=(await chrome.storage.local.get(KS_REVIEW_STATE))[KS_REVIEW_STATE]||{},at=Date.now(),old=states.coupang||{};
 const save=async v=>chrome.storage.local.set({[KS_REVIEW_STATE]:{coupang:v}});
 if(old.code==='RUNNING'&&!explicitSync){await save({...old,at,code:'RECOVERY_WAIT',error:'이전 조회 중단 · 다음 정상 주기'});return null;}
 await save({...old,at,code:'RUNNING'});
 try{
  const read=await ksAutoReviewRead('coupang',explicitSync,dash),coverage=ksReviewCoverage59(read);
  if((await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]?.coupang!==true)throw Error('REVIEW_SYNC_DISABLED');
  const r=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksAutoReviewSave,args:[{platform:'coupang',rows:read.rows,explicitSync:explicitSync&&coverage.complete===true}]});
  const v=r?.[0]?.result;if(!v?.ok||v.added+v.updated+v.unchanged!==v.count)throw Error('REVIEW_SYNC_SAVE_FAILED');
  const complete=coverage.complete===true&&Number(coverage.unknown||0)===0&&v.unknown===0;
  const code=complete?'DB_VERIFIED':'DB_VERIFIED_PARTIAL';
  await save({at,finished_at:Date.now(),observed_at:new Date().toISOString(),code,...v,coverage});
  return {code:complete?'REVIEW_SYNC_VERIFIED':'REVIEW_SYNC_PARTIAL',platform:'coupang',count:v.count,added:v.added,updated:v.updated,unchanged:v.unchanged,removed:v.removed,coverage};
 }catch(e){
  const recover=ksTransientRead(e),fresh=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};
  await chrome.storage.local.set({[KS_REVIEW_CONFIG]:{coupang:recover&&fresh.coupang===true}});
  await save({...old,at:Date.now(),code:recover?'RECOVERY_WAIT':'PAUSED',error:String(e?.message||e).slice(0,300)});
  if(explicitSync)throw e;return null;
 }
}
async function ksReviewTick(dash,cfg){await ksReviewJob59(dash,false);return true;}
async function ksRunReviewSync(dash,platform){if(platform!=='coupang')throw Error('REVIEW_SYNC_DISABLED');return ksReviewJob59(dash,true);}

async function ksAutoReviewSave(input){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('경영관리 주소 불일치');const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db)throw Error('경영관리 준비 필요');const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)throw Error('관리자 로그인 필요');const read=async q=>{const r=await q;if(r.error)throw Error(r.error.message);return r.data;};if(await read(db.rpc('store_owner_id'))!==uid)throw Error('관리자 권한 확인 필요');
 const {platform:p,rows}=input;const explicit=input.explicitSync===true;let removed=0;
 if(p!=='coupang'||!Array.isArray(rows)||rows.length>1000)throw Error('수집 형식 확인 필요');
 const table='store_coupang_reviews',id='review_key',mapped=new Map(),validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(x)&&Number.isFinite(Date.parse(x));
 for(const r of rows){if(r.store_id!=='1008661'||!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(r.review_key)||!validDate(r.review_date)||!['candidate','unanswered','unknown'].includes(r.reply_status))throw Error('쿠팡 리뷰 형식 확인 필요');if(r.reply_status==='unknown')continue;const x={review_key:r.review_key,review_date:r.review_date,nickname:r.nickname,rating:r.rating,review_text:r.review_text||'',order_number:r.order_number,reply_status:r.reply_status,reply_candidate:r.reply_candidate??null,source_data:r};
 if(!Number.isInteger(x.rating)||x.rating<1||x.rating>5)throw Error('별점 확인 필요');mapped.set(x[id],x);}
 let added=0,updated=0,unchanged=0;const keys=[...mapped.keys()];const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v??null;const stable=v=>JSON.stringify(canon(v));for(let i=0;i<keys.length;i+=100){const batch=keys.slice(i,i+100),fields=[...new Set(batch.flatMap(k=>Object.keys(mapped.get(k))))].concat('updated_at');const old=await read(db.from(table).select([...new Set(fields)].join(',')).eq('user_id',uid).in(id,batch));const prior=new Map((old||[]).map(x=>[x[id],x]));const inserts=[];for(const k of batch){const x=mapped.get(k),r=prior.get(k);if(!r){inserts.push({...x,user_id:uid});continue;}
 // A recent automatic read may never undo an existing posted reply; full explicit sync is separate.
 if((r.reply_status==='answered'||r.reply_status==='candidate')&&x.reply_status==='unanswered'){if(explicit&&x.source_data?.reply_available===true&&!String(x.reply_candidate||'').trim()){x.reply_approved=false;removed++;}else{delete x.reply_status;delete x.reply_candidate;delete x.source_data;}}

 const patch={};for(const [key,value] of Object.entries(x))if(key!==id&&stable(value)!==stable(r[key]))patch[key]=value;if(!Object.keys(patch).length){unchanged++;continue;}let q=db.from(table).update({...patch,updated_at:new Date().toISOString()}).eq('user_id',uid).eq(id,k);q=r.updated_at?q.eq('updated_at',r.updated_at):q.is('updated_at',null);const saved=await read(q.select(id).maybeSingle());if(!saved)throw Error('리뷰가 동시에 변경됨: 저장 검증 필요');updated++;}
 if(inserts.length){const saved=await read(db.from(table).insert(inserts).select(id));if(saved?.length!==inserts.length||inserts.some(x=>!saved.some(z=>z[id]===x[id])))throw Error('신규 리뷰 저장 검증 실패');added+=saved.length;}}
 if(added+updated)window.ksReviewPage57?.expire();return {ok:true,count:mapped.size,added,updated,unchanged,unknown:rows.length-mapped.size,removed};
}

function ksPcStatusSnapshot231(cfg,data,version){
 const ae=data[KS_STORE_ADS_KEY]||{},as=data[KS_STORE_ADS_STATE]||{},re=data[KS_REVIEW_CONFIG]||{},rs=data[KS_REVIEW_STATE]||{};
 const known=new Set(['ENABLED','DISABLED','PAUSED','RUNNING','RECOVERY_WAIT','DB_VERIFIED','DB_VERIFIED_PARTIAL']);
 const iso=t=>Number.isFinite(Number(t))&&Number(t)>0?new Date(Number(t)).toISOString():null;
 const item=(e,s,period)=>{const enabled=e===true,code=known.has(s?.code)?s.code:(enabled?'ENABLED':'DISABLED');const raw=String(s?.error||'');
 // Only known categories, never transmit a raw exception, page text or request URL.
 let error=null;if(raw){error=/제한|PORTAL_RESTRICTED|ACCESS_DENIED|FORBIDDEN/i.test(raw)?'포털 이용 제한 확인 필요':/로그인|인증|권한|LOGIN|AUTH|PERMISSION/i.test(raw)?'로그인·인증·권한 확인 필요':/SUMMARY_READY|AD_SUMMARY|요약 제목/.test(raw)?'광고 성과 본문 로딩 확인 실패':/PORTAL_MENU|AD_MENU/.test(raw)?'광고 메뉴 진입 확인 실패':/DATE_|날짜/.test(raw)?'날짜 선택 또는 적용 확인 필요':/DB_SAVE|저장|DB_VERIFY/.test(raw)?'서버 저장 확인 필요':code==='RECOVERY_WAIT'?'업데이트 후 다음 수집 대기':'상세 오류 확인 필요';}
 return {enabled,code,stage:s?.stage?ksStatusKo231(s.stage).slice(0,80):null,error,last_attempt:iso(s?.at),last_success:typeof s?.observed_at==='string'&&Number.isFinite(Date.parse(s.observed_at))?s.observed_at:code.startsWith('DB_VERIFIED')?iso(s?.finished_at||s?.at):null,next_target:enabled&&code!=='RUNNING'&&Number(s?.at)>0?iso(Number(s.at)+period):null};};
 return {schema:1,version,enabled:cfg.enabled===true,ads:Object.fromEntries(['coupang'].map(p=>[p,item(ae[p],as[p],KS_AD_INTERVAL)])),reviews:Object.fromEntries(['coupang'].map(p=>[p,{...item(re[p],rs[p],KS_REVIEW_PERIOD),...(['coupang'].includes(p)&&String(rs[p]?.code||'').startsWith('DB_VERIFIED')&&Number.isInteger(rs[p]?.count)&&rs[p].count>=0?{count:rs[p].count}:{}),...(p==='coupang'&&rs[p]?.coverage?.schema===2&&String(rs[p]?.code||'').startsWith('DB_VERIFIED')?{coverage:{scope:rs[p].coverage.scope,pages:rs[p].coverage.pages,complete:rs[p].coverage.complete,reason:rs[p].coverage.reason,new_count:rs[p].coverage.new_count,unknown:rs[p].coverage.unknown}}:{})}]))};
}

const KS_LOCAL_URL='http://127.0.0.1:17386';
const KS_LIFE_ALARM='ks_store_lifecycle_v2';
let ksLifeCheck=null,ksLifeTick=false,ksLifeDrainUntil=0;
async function ksLifeRequest(path,body){
 const c=new AbortController(),timer=setTimeout(()=>c.abort(),1500);
 try{
  const r=await fetch(KS_LOCAL_URL+path,{method:body?'POST':'GET',headers:{'X-Keunson-Extension':chrome.runtime.id,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:c.signal,cache:'no-store',credentials:'omit'});
  if(!r.ok)throw Error('LOCAL_CONTROL_UNAVAILABLE');return await r.json();
 }finally{clearTimeout(timer);}
}
function ksLifeAllowed(url){try{const u=new URL(url);return (u.origin==='https://keunson-sales.github.io'&&u.pathname.startsWith('/keunson-sales/'))||['https://store.coupangeats.com'].includes(u.origin)||(u.protocol==='chrome-extension:'&&u.hostname===chrome.runtime.id)||['about:blank','chrome://newtab/'].includes(url);}catch{return false;}}
async function ksLifeSnapshot(){
 if(!ksRuntimeVerified239())throw Error('RUNTIME_BUILD_MISMATCH');
 const w=await chrome.windows.getAll({populate:true});
 const busy=ksLifeTick||pcBusy||await ksCpBusy59();
 const cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];
 const dashboard=!!(await pcTab());
 const safe=w.length>0&&w.every(x=>x.type==='normal'&&x.state==='minimized'&&!x.focused&&Array.isArray(x.tabs)&&x.tabs.every(t=>ksLifeAllowed(t.url||t.pendingUrl||'')));
 return {version:chrome.runtime.getManifest().version,busy,safe,dashboard,enabled:cfg?.enabled===true};
}
async function ksLifePoll(){
 if(ksLifeCheck)return ksLifeCheck;
 ksLifeCheck=(async()=>{
  try{
   const c=await ksLifeRequest('/control');if(!['run','drain'].includes(c.mode)||typeof c.nonce!=='string')return 'run';
   if(c.mode==='drain')ksLifeDrainUntil=Date.now()+120000;else ksLifeDrainUntil=0;
   try{await ksLifeRequest('/status',{...await ksLifeSnapshot(),nonce:c.nonce});}catch{}
   return c.mode;
  }catch{return Date.now()<ksLifeDrainUntil?'drain':'run';}
 })();
 try{return await ksLifeCheck;}finally{ksLifeCheck=null;}
}

importScripts('review/connection.js','review/coupang-background.js','store/status-ko-v231.js');
(()=>{const dash=APP;
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(!s.url?.startsWith(dash)||!['cpQueue','cpRead','cpOpen','cpLatest','cpPending','cpAck'].includes(m.type))return; (async()=>{const url='https://store.coupangeats.com/merchant/management/reviews';if(m.type==='cpPending')return {pending:(await chrome.storage.local.get('cpPending')).cpPending||null};if(m.type==='cpAck'){const x=(await chrome.storage.local.get('cpPending')).cpPending;if(x?.id===m.list)await chrome.storage.local.remove('cpPending');return {};}if(m.type==='cpRead'){const x=await chrome.storage.local.get('cpObserved');return {reviews:Object.values(x.cpObserved||{})}}if(m.type==='cpQueue'){if(!Array.isArray(m.list)||!m.list.length||m.list.length>300||m.list.some(x=>!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>300||x.text.includes('[사장님 확인 필요]')))throw Error('승인 목록 확인 필요');await chrome.storage.local.set({cpQueue:m.list});}if(m.type==='cpLatest')return ksCpBackgroundStart();const tabs=await chrome.tabs.query({url:url+'*'});if(tabs.length)await chrome.tabs.update(tabs[0].id,{active:true});else await chrome.tabs.create({url});return {count:m.list?.length||0};})().then(reply).catch(e=>reply({error:e.message}));return true});
chrome.runtime.onMessage.addListener((m,s)=>{if(!s.url?.startsWith('https://store.coupangeats.com/merchant/management/reviews')||!['cpReady','cpFailed'].includes(m.type))return;chrome.tabs.query({url:dash+'*'}).then(ts=>Promise.all(ts.map(t=>chrome.tabs.sendMessage(t.id,{type:m.type,error:m.error}).catch(()=>{}))));});

})();

function ksValidateJob(j){if(j?.platform!=='coupang'||!pcValidId(j.request_id)||j.action!=='register'||j.approved!==true||!Array.isArray(j.items)||!j.items.length||j.items.length>20||new Set(j.items.map(x=>x.id)).size!==j.items.length||j.items.some(x=>!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>300||x.text.includes('[사장님 확인 필요]')))throw Error('APPROVAL_UNVERIFIED');}
async function ksMobileRun(dash,cfg,job){
 let source,submitted=false,state='failed',result={code:'NOT_STARTED',count:0};
 try{
  ksValidateJob(job);await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await ksAdPreflight(KS_CP_REVIEW_URL);source=await pcWindow(KS_CP_REVIEW_URL);await pcWaitPage(source,KS_CP_REVIEW_URL);
  let ready=false;for(let i=0;i<30;i++){await pcWindowGuard(source);try{const r=await chrome.tabs.sendMessage(source.id,{type:'cpReviewGuard'});if(!r?.ok)throw Error(r?.error||'REVIEW_ACCESS_UNVERIFIED');if(r.ready){ready=true;break;}}catch(e){if(!ksNoReceiver59(e))throw e;}await ksDelay(500);}
  if(!ready)throw Error('REVIEW_SCREEN_NOT_READY');
  if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('MOBILE_DISABLED');
  await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await pcWindowGuard(source);submitted=true;
  const response=await chrome.tabs.sendMessage(source.id,{type:'KS_STORE_APPROVED_REGISTER',items:job.items,expires_at:job.expires_at});
  if(!response||!Array.isArray(response.verified)||response.verified.length>job.items.length||new Set(response.verified.map(x=>x.id)).size!==response.verified.length||response.verified.some(x=>!job.items.some(y=>y.id===x.id&&y.text===x.text)))throw Error('REPLY_RESPONSE_UNVERIFIED');
  const count=await ksStoreCall(dash,'reviewResult',{device:cfg.device,job,verified:response.verified});
  if(count!==response.verified.length)throw Error('REPLY_DB_VERIFY_FAILED');state=count===job.items.length?'done':'uncertain';result={code:state==='done'?'REPLIES_DB_VERIFIED':'PARTIAL_OR_UNCONFIRMED_DO_NOT_RETRY',count,requested:job.items.length,verified_ids:response.verified.map(x=>x.id)};
 }catch(e){state=submitted?'uncertain':'failed';result={code:submitted?'REGISTRATION_UNCONFIRMED_DO_NOT_RETRY':'NOT_STARTED',count:0,error:String(e?.message||e).slice(0,160)};}
 finally{if(source)await pcCloseOwned(source);try{await ksStoreCall(dash,'finishReview',{device:cfg.device,job,state,result});}catch{state='uncertain';result={code:'JOB_FINISH_UNCONFIRMED_DO_NOT_RETRY',count:0};}if(state!=='done')await chrome.storage.local.set({[KS_MOBILE_ENABLE]:false});await chrome.storage.local.set({[KS_MOBILE_STATUS]:{at:Date.now(),state,...result}});}
}
function ksReadMigration59(config,states,now){
 const x=states?.coupang||{},raw=String(x.error||'');
 const restricted=/제한|로그인|인증|권한|접근\s*거부|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests/i.test(raw);
 // Resume only previously active reads or paused non-restricted reads, once.
 const enable=!restricted&&(config?.coupang===true||x.code==='PAUSED'||x.code==='RUNNING');
 return {config:{coupang:enable},state:{...(x.code==='PAUSED'&&enable||x.code==='RUNNING'&&enable?{...x,at:0,code:'RECOVERY_WAIT',error:'쿠팡 전용 업데이트 후 정상 조회 재개'}:x)}};
}
let ksMigration59=null;
function ksMigrate59(){if(ksMigration59)return ksMigration59;ksMigration59=(async()=>{
 const d=await chrome.storage.local.get([KS_MIG59,PC_CONFIG,KS_STORE_ADS_KEY,KS_STORE_ADS_STATE,KS_REVIEW_CONFIG,KS_REVIEW_STATE,'ks_prepared_portal_preferences_v228']);
 if(d[KS_MIG59])return;
 const now=Date.now(),a=ksReadMigration59(d[KS_STORE_ADS_KEY],d[KS_STORE_ADS_STATE],now),r=ksReadMigration59(d[KS_REVIEW_CONFIG],d[KS_REVIEW_STATE],now);
 const cfg={...(d[PC_CONFIG]||{}),dailyBaemin:false,collectAllowed:false};
 await chrome.storage.local.set({[PC_CONFIG]:cfg,[KS_STORE_ADS_KEY]:a.config,[KS_STORE_ADS_STATE]:{coupang:a.state},[KS_REVIEW_CONFIG]:r.config,[KS_REVIEW_STATE]:{coupang:r.state},ks_prepared_portal_preferences_v228:{coupang:d.ks_prepared_portal_preferences_v228?.coupang===true},[KS_MIG59]:{version:'2.0.59',at:now}});
 const session=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]||{};
 await chrome.storage.session.set({[PC_PREPARED]:session.coupang?{coupang:session.coupang}:{}});
 })().catch(e=>{ksMigration59=null;throw e;});return ksMigration59;}
let ksReport59=null;
async function ksReportLocal232(){if(ksReport59)return ksReport59;ksReport59=(async()=>{
 const cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(!cfg?.enabled||!pcValidId(cfg.device))return;
 const d=await chrome.storage.local.get([KS_REPORT59,KS_STORE_ADS_KEY,KS_STORE_ADS_STATE,KS_REVIEW_CONFIG,KS_REVIEW_STATE]);
 const snapshot=ksPcStatusSnapshot231(cfg,d,chrome.runtime.getManifest().version);snapshot.runtime_build='2.0.59';const sig=JSON.stringify(snapshot),last=d[KS_REPORT59],now=Date.now();
 if(last?.device===cfg.device&&now-last.at>=0&&((last.code==='REPORTED'&&last.sig===sig&&now-last.at<300000)||(last.code!=='REPORTED'&&now-last.at<60000)))return;
 const tab=await pcTab();let code='MANAGEMENT_TAB';if(tab)try{code=await pcCall(tab,'report',{device:cfg.device,snapshot})?'REPORTED':'REPORT_ROW_MISSING';}catch(e){code='REPORT_EXECUTION_ERROR';}
 await chrome.storage.local.set({[KS_REPORT59]:{device:cfg.device,at:now,code,...(code==='REPORTED'?{sig}:{})}});
 })();try{return await ksReport59;}finally{ksReport59=null;}}
async function ksStoreTick(dash,cfg){
 if(await ksCpBusy59())return;
 if((await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE]===true){
  try{const job=await ksStoreCall(dash,'claimReview',{device:cfg.device});if(job){await ksMobileRun(dash,cfg,job);return;}}
  catch(e){await chrome.storage.local.set({[KS_MOBILE_ENABLE]:false,[KS_MOBILE_STATUS]:{at:Date.now(),state:'failed',code:'CLAIM_FAILED',error:String(e?.message||e).slice(0,160)}});}
 }
 const d=await chrome.storage.local.get([KS_STORE_ADS_KEY,KS_STORE_ADS_STATE,KS_REVIEW_CONFIG,KS_REVIEW_STATE]),now=Date.now();
 const as=d[KS_STORE_ADS_STATE]||{},rs=d[KS_REVIEW_STATE]||{};
 const a=ksDuePlatforms(['coupang'],d[KS_STORE_ADS_KEY]||{},as,KS_AD_INTERVAL,now)[0],r=ksDuePlatforms(['coupang'],d[KS_REVIEW_CONFIG]||{},rs,KS_REVIEW_PERIOD,now)[0];
 if(a&&(!r||(as[a]?.at||0)<=(rs[r]?.at||0)))return ksAdTick(dash,cfg);if(r)return ksReviewTick(dash,cfg);
}
async function ksHandleCommand59(tab,cfg,job){
 if(!job||!['sync_coupang_reviews','check','collection_readiness'].includes(job.command))return false;
 if(!pcValidId(job.command_id))return false;
 const claim=await pcCall(tab,'claim',{device:cfg.device,id:job.command_id,command:job.command});if(!claim)return false;
 try{
  const result=job.command==='sync_coupang_reviews'?await ksRunReviewSync(tab,'coupang'):{code:'PC_READY',platform:'coupang',platform_requests:0};
  await pcCall(tab,'finish',{device:cfg.device,id:job.command_id,state:'done',result});
 }catch(e){await pcCall(tab,'finish',{device:cfg.device,id:job.command_id,state:'failed',result:{code:String(e?.message||e).slice(0,100)}});}
 return true;
}
let ksStartPromise59=null;
function ksRuntimeChecks239(){
 const m=chrome.runtime.getManifest();
 return {version:m.version==='2.0.59',worker:m.background.service_worker==='store-lifecycle-v246.js',permissions:!m.host_permissions.some(x=>!/keunson-sales\.github\.io|store\.coupangeats\.com|127\.0\.0\.1/.test(x)),coupang:typeof ksCpControl230==='function'&&typeof ksCpRead231==='function',review:typeof ksCpBackgroundStart==='function'&&m.content_scripts.some(x=>x.js.includes('review/coupang.js'))};
}
function ksRuntimeVerified239(){return Object.values(ksRuntimeChecks239()).every(Boolean);}
async function pcTick(){
 if(!ksRuntimeVerified239()||pcBusy||ksLifeTick)return;
 const mode=await ksLifePoll();if(mode==='drain'||pcBusy||ksLifeTick)return;
 pcBusy=true;ksLifeTick=true;
 try{
  await ksMigrate59();
  const cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(!cfg?.enabled||!pcValidId(cfg.device))return;
  const tab=await pcTab();if(!tab){await pcStatus('경영관리 로그인 탭 필요');return;}
  const job=await pcCall(tab,'poll',{device:cfg.device});
  if(!await ksHandleCommand59(tab,cfg,job)){await pcStatus('쿠팡 광고·리뷰 자동수집 대기');await ksStoreTick(tab,cfg);}
 }catch(e){await pcStatus('쿠팡 작업 확인 필요 · '+String(e?.message||e).slice(0,180));}
 finally{pcBusy=false;ksLifeTick=false;void ksReportLocal232().catch(()=>{});}
}
async function ksLifeMaintenance(){if(!ksRuntimeVerified239())return;const mode=await ksLifePoll();if(mode!=='drain'&&!pcBusy&&!ksLifeTick)void ksReportLocal232().catch(()=>{});}
async function ksLifeStart(){
 if(ksStartPromise59)return ksStartPromise59;
 ksStartPromise59=(async()=>{
  const checks=ksRuntimeChecks239(),verified=Object.values(checks).every(Boolean);
  await chrome.storage.local.set({ks_runtime_v239:{version:chrome.runtime.getManifest().version,verified,checks,at:Date.now()}});
  if(!verified)return;
  await ksMigrate59();
  await chrome.alarms.create(KS_LIFE_ALARM,{periodInMinutes:0.5});await chrome.alarms.create(PC_ALARM,{periodInMinutes:1});
  // Remove only known obsolete extension alarms, preserve current supervisor and collector.
  for(const a of await chrome.alarms.getAll())if(/baemin|yogiyo|bid/i.test(a.name))await chrome.alarms.clear(a.name);
  void pcTick();
 })().catch(e=>{ksStartPromise59=null;throw e;});
 return ksStartPromise59;
}
chrome.tabs.onActivated.addListener(pcOrderActivated);
chrome.alarms.onAlarm.addListener(a=>{if(a.name===PC_ALARM)void pcTick();else if(a.name===KS_LIFE_ALARM)void ksLifeMaintenance().catch(()=>{});});
chrome.runtime.onStartup.addListener(()=>void ksLifeStart().catch(()=>{}));
chrome.runtime.onInstalled.addListener(()=>void ksLifeStart().catch(()=>{}));
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type==='KS_PC_ORDER_TAB_STATE'){pcOrderState(sender).then(reply,()=>reply({ok:false,code:'BACKGROUND_STATE_UNVERIFIED'}));return true;}
 if(m?.type!=='KS_PC_PILOT_SET'||sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('pilot.html'))return false;
 (async()=>{const c=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG]||{};if(!pcValidId(c.device))c.device=crypto.randomUUID();c.enabled=m.enabled===true;c.dailyBaemin=false;c.collectAllowed=false;await chrome.storage.local.set({[PC_CONFIG]:c});if(c.enabled)void pcTick();else{const t=await pcTab();if(t)try{await pcCall(t,'disable',{device:c.device});}catch{}await pcStatus('쿠팡 자동수집 중지');}return {ok:true,config:c};})().then(reply,()=>reply({ok:false}));return true;
});
chrome.action.onClicked.addListener(async tab=>{if(!tab.id||!tab.url)return;try{if(!isSource(tab.url))throw Error('쿠팡 주문내역 화면에서 실행하세요.');await chrome.scripting.executeScript({target:{tabId:tab.id},files:['coupang/parser.js','coupang/collector.js']});await chrome.action.setBadgeText({tabId:tab.id,text:''});}catch(e){await chrome.action.setBadgeText({tabId:tab.id,text:'!'});await chrome.action.setTitle({tabId:tab.id,title:String(e?.message||e)});}});
void ksLifeStart().catch(()=>{});
