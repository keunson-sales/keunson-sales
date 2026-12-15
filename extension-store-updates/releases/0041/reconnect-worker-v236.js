'use strict';
importScripts('background-v236.js');
// Reconnect existing collector pages once per installed version, not a collection retry.
const KS_RECONNECT_KEY='ks_extension_reconnect_v1';
let ksReconnectPromise;
function ksReconnectTarget(url){
 try{
  const u=new URL(url),p=u.pathname.replace(/\/$/,'');
  if(u.origin==='https://keunson-sales.github.io')return ['/keunson-sales','/keunson-sales/index.html'].includes(p)&&!u.hash.startsWith('#ks-coupang-transfer=');
  if(u.origin==='https://self.baemin.com')return ['/orders/history','/shops/14900649/reviews','/shops/14900649/ad/campaign/13711143'].includes(p);
  if(u.origin==='https://store.coupangeats.com')return ['/merchant/management/reviews','/merchant/management/cmg'].includes(p)||p.startsWith('/merchant/management/orders/');
  if(u.origin==='https://ceo.yogiyo.co.kr')return /^\/(reviews|orders)(\/|$)/.test(p);
 }catch{}return false;
}
function ksReconnectSafe(){
 const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
 if(!document.body||document.readyState!=='complete')return false;
 if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|Too Many Requests|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Access Denied|Forbidden/i.test(document.body.innerText||''))return false;
 if([...document.querySelectorAll('input[type=password],dialog[open],[role=dialog],[aria-modal=true]')].some(visible))return false;
 for(const e of document.querySelectorAll('textarea,input,select,[contenteditable=true]')){
  if(!visible(e))continue;
  if(e.isContentEditable&&(e.textContent||'').trim())return false;
  if(e.tagName==='TEXTAREA'&&e.value.trim())return false;
  if(e.tagName==='INPUT'&&(e.type==='file'?e.files?.length:['checkbox','radio'].includes(e.type)?e.checked!==e.defaultChecked:['text','search','number','email','tel','url'].includes(e.type)&&e.value!==e.defaultValue))return false;
  if(e.tagName==='SELECT'&&[...e.options].some(o=>o.selected!==o.defaultSelected)&&[...e.options].some(o=>o.defaultSelected))return false;
 }
 const a=document.activeElement;
 return !a||!visible(a)||!a.matches('input,textarea,select,[contenteditable=true]');
}
async function ksReconnectTab(tab){
 try{
  if(tab.discarded||tab.status!=='complete')return 'SKIPPED';
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReconnectSafe});
  if(r?.[0]?.result!==true)return 'SKIPPED';
  const fresh=await chrome.tabs.get(tab.id);
  if(fresh.url!==tab.url||fresh.status!=='complete'||fresh.discarded)return 'SKIPPED';
  await chrome.tabs.reload(tab.id);
  for(let i=0;i<24;i++){
   await new Promise(r=>setTimeout(r,500));
   const t=await chrome.tabs.get(tab.id);
   if(t.status==='complete')return 'RELOADED';
  }
  return 'LOAD_PENDING';
 }catch{return 'FAILED';}
}
function ksReconnectOnce(){
 if(ksReconnectPromise)return ksReconnectPromise;
 ksReconnectPromise=(async()=>{
  const version=chrome.runtime.getManifest().version;
  const previous=(await chrome.storage.local.get(KS_RECONNECT_KEY))[KS_RECONNECT_KEY];
  if(previous?.version===version)return;
  // Mark first: never repeatedly reload a restricted, editing or failed tab.
  await chrome.storage.local.set({[KS_RECONNECT_KEY]:{version,state:'STARTED',at:Date.now()}});
  const tabs=(await chrome.tabs.query({url:['https://self.baemin.com/*','https://store.coupangeats.com/*','https://ceo.yogiyo.co.kr/*','https://keunson-sales.github.io/keunson-sales/*']})).filter(t=>t.id!=null&&ksReconnectTarget(t.url));
  const outcomes=await Promise.all(tabs.map(ksReconnectTab));
  const counts={};for(const x of outcomes)counts[x]=(counts[x]||0)+1;
  await chrome.storage.local.set({[KS_RECONNECT_KEY]:{version,state:'DONE',at:Date.now(),counts}});
 })().catch(()=>{});
 return ksReconnectPromise;
}
// Recovery only for previously enabled, non-posting scheduled reads.
const KS_RECOVERY_KEY='ks_update_read_recovery_v1';
let ksRecoveryPromise;
function ksRecoveryPlan(enabled,states,platforms,legacyError,migrate,now){
 const config={...enabled},next={...states};let changed=false;const restored=[];
 for(const p of platforms){const x=states[p];if(!x)continue;
  const interrupted=config[p]===true&&x.code==='RUNNING';
  const legacy=migrate&&config[p]===false&&x.code==='PAUSED'&&x.error===legacyError;
  if(!interrupted&&!legacy)continue;
  if(legacy)config[p]=true;
  // A new scheduled observation, never an immediate replay of an old write.
  next[p]={...x,at:now,code:'RECOVERY_WAIT',error:'업데이트/재시작 후 다음 정상 수집 주기 대기'};
  changed=true;restored.push(p);
 }
 return {config,next,changed,restored};
}
function ksRecoverReads(){
 if(ksRecoveryPromise)return ksRecoveryPromise;
 ksRecoveryPromise=(async()=>{
  const keys=[KS_RECOVERY_KEY,KS_STORE_ADS_KEY,KS_STORE_ADS_STATE,KS_REVIEW_CONFIG,KS_REVIEW_STATE];
  const d=await chrome.storage.local.get(keys),version=chrome.runtime.getManifest().version,now=Date.now();
  const migrate=d[KS_RECOVERY_KEY]?.version!==version;
  const ad=ksRecoveryPlan(d[KS_STORE_ADS_KEY]||{},d[KS_STORE_ADS_STATE]||{},['baemin','coupang'],'이전 실행 결과 미확인 · 상태 확인 필요',migrate,now);
  const review=ksRecoveryPlan(d[KS_REVIEW_CONFIG]||{},d[KS_REVIEW_STATE]||{},['baemin','coupang','yogiyo'],'이전 작업 결과 미확인',migrate,now);
  const patch={};
  if(ad.changed){patch[KS_STORE_ADS_KEY]=ad.config;patch[KS_STORE_ADS_STATE]=ad.next;}
  if(review.changed){patch[KS_REVIEW_CONFIG]=review.config;patch[KS_REVIEW_STATE]=review.next;}
  if(migrate||ad.changed||review.changed)patch[KS_RECOVERY_KEY]={version,at:now,ads:ad.restored,reviews:review.restored};
  if(Object.keys(patch).length)await chrome.storage.local.set(patch);
 })().catch(e=>{ksRecoveryPromise=undefined;throw e;});
 return ksRecoveryPromise;
}
// Only restore an explicitly selected prepared-tab preference, by exact URL;
// never reopen/activate a restricted or user-selected tab on this path.
const KS_PREPARED_PREF='ks_prepared_portal_preferences_v228';
const ksOriginalPrepared=pcPreparedOrNew;
pcPreparedOrNew=async function(management,platform,url){
 const session=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]||{};
 const prefs=(await chrome.storage.local.get(KS_PREPARED_PREF))[KS_PREPARED_PREF]||{};
 if(session[platform]&&prefs[platform]!==false&&prefs[platform]!==true){await chrome.storage.local.set({[KS_PREPARED_PREF]:{...prefs,[platform]:true}});}
 if(!session[platform]&&prefs[platform]===true){
  const u=new URL(url);const ts=(await chrome.tabs.query({url:u.origin+'/*'})).filter(t=>{try{const v=new URL(t.url);return t.id!=null&&!t.active&&!t.discarded&&t.status==='complete'&&v.origin===u.origin&&v.pathname===u.pathname;}catch{return false;}});
  if(ts.length===1){
   const t=ts[0],w=await chrome.windows.get(t.windowId);
   if(w.type==='normal'&&['normal','maximized','fullscreen','minimized'].includes(w.state)){
    const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksPortalScreen,args:[false]});
    if(r?.[0]?.result?.ok===true)await chrome.storage.session.set({[PC_PREPARED]:{...session,[platform]:{id:t.id}}});
   }
  }
 }
 return ksOriginalPrepared(management,platform,url);
};
// Reconnect existing pages and recover stale reads before scheduling any work.
const ksOriginalPcTick=pcTick,ksOriginalPcRestore=pcRestore;
pcTick=async function(){if(pcBusy)return;try{await ksReconnectOnce();await ksRecoverReads();}catch(e){await pcStatus('업데이트 복구 확인 필요 · '+String(e?.message||e).slice(0,120));return;}return ksOriginalPcTick();};
pcRestore=async function(){try{await ksReconnectOnce();await ksRecoverReads();}catch(e){await pcStatus('업데이트 복구 확인 필요 · '+String(e?.message||e).slice(0,120));}return ksOriginalPcRestore();};
