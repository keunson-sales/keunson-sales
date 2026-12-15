'use strict';
importScripts('reconnect-worker-v244.js','store/coupang-ad-v234.js','store/status-ko-v231.js','store/pc-report-v236.js','store/maintenance-v244.js');
try{importScripts('store/baemin-bid-observer-v242.js');}catch(e){console.warn('Optional bid observer unavailable',e?.name);}
try{importScripts('store/baemin-bid-auto-v244.js');}catch(e){console.warn('Optional bid auto unavailable',e?.name);}
async function ksBidSafeAuto243(){try{if(typeof ksBidAutoTick243==='function')await ksBidAutoTick243();}catch(e){console.warn('Optional bid auto failed',e?.name);}}
function ksBidAfter242(){try{if(typeof ksBidObserve242==='function')void ksBidObserve242().catch(()=>{});}catch{}}
function ksRuntimeChecks239(){
 const m=chrome.runtime.getManifest();
 return {
  version:m.version==='2.0.58',
  worker:m.background.service_worker==='store-lifecycle-v246.js',
  coupang:typeof ksCpControl230==='function'&&ksCpControl230.toString().includes('shadowRoot'),
  reviewDays:typeof KS_BAEMIN_AUTO_REVIEW_DAYS236==='number'&&KS_BAEMIN_AUTO_REVIEW_DAYS236===2,
  reviewRead:typeof ksAutoReviewRead==='function'&&ksAutoReviewRead.toString().includes('ksBaeminCollectRecent(explicitSync?7:KS_BAEMIN_AUTO_REVIEW_DAYS236,null,!explicitSync)'),
  reviewScript:m.content_scripts.some(x=>x.js.includes('review/auto-v238.js')),
  reviewDiagnostics:typeof ksAutoReviewRead==='function'&&ksAutoReviewRead.toString().includes('diagnostics:r.diagnostics'),
  reviewCoverage:typeof ksReviewCoverage234==='function'&&typeof ksRunReviewSync==='function'&&ksRunReviewSync.toString().includes('ksReviewCoverage234'),
  cpReviewIncremental:typeof ksCpReviewScan249==='function'&&typeof ksCpReviewKnown249==='function',
  reviewBuild:globalThis.ksBaeminReviewBuild==='2.0.56'&&typeof globalThis.ksBaeminReplyPrepare256==='function',
  replySearch:typeof ksReplyOpenForeground257==='function'&&typeof ksReplyWindowGuard257==='function'&&typeof ksReplyOpenUnanswered255==='function'&&typeof ksReplyLocate254==='function'&&typeof ksReplyBatch254==='function'&&typeof ksReplyHybrid257==='function'&&ksMobileRun.toString().includes('ksReplyHybrid257')&&ksReplyHybrid257.toString().includes('ksReplyBatch254')&&m.content_scripts.some(x=>x.js.includes('review/assist.js')),
  mobileBuild:globalThis.ksMobileReplyBuild==='2.0.58',
  workerPath:self.location.pathname.endsWith('/store-lifecycle-v246.js')
 };
}
function ksRuntimeVerified239(){return Object.values(ksRuntimeChecks239()).every(Boolean);}
// Local supervisor only: no portal requests, no credentials, no remote control commands.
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
function ksLifeAllowed(url){try{const u=new URL(url);return (u.origin==='https://keunson-sales.github.io'&&u.pathname.startsWith('/keunson-sales/'))||['https://self.baemin.com','https://store.coupangeats.com','https://ceo.yogiyo.co.kr'].includes(u.origin)||(u.protocol==='chrome-extension:'&&u.hostname===chrome.runtime.id)||['about:blank','chrome://newtab/'].includes(url);}catch{return false;}}
async function ksLifeSnapshot(){
 if(!ksRuntimeVerified239())throw Error('RUNTIME_BUILD_MISMATCH');
 const w=await chrome.windows.getAll({populate:true});
 const busy=ksLifeTick||pcBusy||!!globalThis.ksBaeminReviewBusy?.()||ksCpStarting||!!(await ksCpRead())||!!(await chrome.storage.session.get('bulk')).bulk?.active;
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
const ksLifeOriginalTick=pcTick;
pcTick=async function(){
 if(!ksRuntimeVerified239()||ksLifeTick||pcBusy)return;
 // A separate alarm can report busy while a scheduled read/write is running.
 const mode=await ksLifePoll();if(mode==='drain'||ksLifeTick||pcBusy)return;
 ksLifeTick=true;try{await ksMaintain232();const result=await ksLifeOriginalTick();await ksBidSafeAuto243();return result;}finally{ksLifeTick=false;void ksReportLocal232().catch(()=>{});ksBidAfter242();}
};
async function ksLifeMaintenance(){if(!ksRuntimeVerified239())return;const mode=await ksLifePoll();if(mode!=='drain'&&!pcBusy&&!ksLifeTick){await ksMaintain232();void ksReportLocal232().catch(()=>{});ksBidAfter242();}}

// Only recover a stale manifest once when the newly loaded worker can prove its own build.
// Never reload during an active collection/approved reply or on an access restriction.
let ksStaleRecovery255=false;
async function ksRecoverStaleManifest255(checks){
 if(ksStaleRecovery255)return false;
 ksStaleRecovery255=true;
 try{
 const target='2.0.58',loaded=chrome.runtime.getManifest().version;
 if(globalThis.ksMobileReplyBuild!==target||loaded===target&&checks.worker===true&&checks.workerPath===true||Object.entries(checks).some(([k,v])=>!['version','worker','workerPath'].includes(k)&&v!==true))return false;
 if(!/^2\.0\.\d+$/.test(loaded)||Number(loaded.split('.')[2])>58)return false;
 if(ksLifeTick||pcBusy||globalThis.ksMobileReplyBusy?.()||globalThis.ksBaeminReviewBusy?.()||ksCpStarting||await ksCpRead()||(await chrome.storage.session.get('bulk')).bulk?.active)return false;
 const key='ks_stale_manifest_reload_v258',d=await chrome.storage.local.get(key);
 if(d[key])return false;
 await chrome.storage.local.set({[key]:{at:Date.now(),loaded,target}});
 chrome.runtime.reload();return true;
 }finally{ksStaleRecovery255=false;}
}

async function ksLifeStart(){const checks=ksRuntimeChecks239(),verified=Object.values(checks).every(Boolean);await chrome.storage.local.set({ks_runtime_v239:{version:chrome.runtime.getManifest().version,verified,checks,at:Date.now()}});if(!verified){await ksRecoverStaleManifest255(checks);return;}await chrome.alarms.create(KS_LIFE_ALARM,{periodInMinutes:0.5});await ksLifeMaintenance();}
chrome.alarms.onAlarm.addListener(a=>{if(a.name===KS_LIFE_ALARM)void ksLifeMaintenance().catch(()=>{});});
chrome.runtime.onStartup.addListener(()=>void ksLifeStart().catch(()=>{}));chrome.runtime.onInstalled.addListener(()=>void ksLifeStart().catch(()=>{}));
void ksLifeStart().catch(()=>{});
