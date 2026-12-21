'use strict';
function ksValidateJob(j){if(j?.platform!=='coupang'||!pcValidId(j.request_id)||j.action!=='register'||j.approved!==true||!Array.isArray(j.items)||!j.items.length||j.items.length>20||new Set(j.items.map(x=>x.id)).size!==j.items.length||j.items.some(x=>!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>300||x.text.includes('[사장님 확인 필요]')))throw Error('APPROVAL_UNVERIFIED');}
async function ksMobileRun(dash,cfg,job){
 let source,submitted=false,state='failed',result={code:'NOT_STARTED',count:0};
 try{
  ksValidateJob(job);await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await ksAdPreflight(KS_CP_REVIEW_URL);source=await pcWindow(KS_CP_REVIEW_URL,'reply');await pcWaitPage(source,KS_CP_REVIEW_URL);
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
 await chrome.storage.local.set({[PC_CONFIG]:cfg,[KS_STORE_ADS_KEY]:a.config,[KS_STORE_ADS_STATE]:{coupang:a.state},[KS_REVIEW_CONFIG]:r.config,[KS_REVIEW_STATE]:{coupang:r.state},ks_prepared_portal_preferences_v228:{coupang:d.ks_prepared_portal_preferences_v228?.coupang===true},[KS_MIG59]:{version:'2.0.66',at:now}});
 const session=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]||{};
 await chrome.storage.session.set({[PC_PREPARED]:session.coupang?{coupang:session.coupang}:{}});
 })().catch(e=>{ksMigration59=null;throw e;});return ksMigration59;}
let ksReport59=null;
async function ksReportLocal232(){if(ksReport59)return ksReport59;ksReport59=(async()=>{
 const cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(!cfg?.enabled||!pcValidId(cfg.device))return;
 const d=await chrome.storage.local.get([KS_REPORT59,KS_STORE_ADS_KEY,KS_STORE_ADS_STATE,KS_REVIEW_CONFIG,KS_REVIEW_STATE]);
 const snapshot=ksPcStatusSnapshot231(cfg,d,chrome.runtime.getManifest().version);snapshot.runtime_build='2.0.66';
 for(const [key,state] of [['ads',d[KS_STORE_ADS_STATE]?.coupang],['reviews',d[KS_REVIEW_STATE]?.coupang]]){
  const raw=String(state?.error||'');if(/USER_OR_UNKNOWN_TAB_LOADING/.test(raw))snapshot[key].coupang.error='사용자 또는 소유권 미확인 쿠팡 탭 로딩 미완료';
  else if(/NOTICE_REQUIRES_REVIEW|NOTICE_CLOSE_UNVERIFIED/.test(raw))snapshot[key].coupang.error='안전한 자동 닫기 확인 불가 · 안내 또는 확인 팝업 점검 필요';
  else if(/ORDINARY_NOTICE_STUCK/.test(raw))snapshot[key].coupang.error='일반 안내 팝업 반복 · 자동 재시도';
  else if(/PAGE_LOADING|BACKGROUND_PAGE_NOT_READY/.test(raw))snapshot[key].coupang.error='쿠팡 탭 로딩 미완료';
  if(key==='ads'&&Number.isFinite(state?.retry_at))snapshot[key].coupang.next_target=new Date(state.retry_at).toISOString();
 }
 const sig=JSON.stringify(snapshot),last=d[KS_REPORT59],now=Date.now();
 if(last?.device===cfg.device&&now-last.at>=0&&((last.code==='REPORTED'&&last.sig===sig&&now-last.at<300000)||(last.code!=='REPORTED'&&now-last.at<60000)))return;
 let code='DEVICE_PAIR_REQUIRED';if(await ksV2Credential(cfg.device))try{code=await pcCall(null,'report',{device:cfg.device,snapshot})?'REPORTED':'REPORT_ROW_MISSING';}catch(e){code='REPORT_EXECUTION_ERROR';}
 await chrome.storage.local.set({[KS_REPORT59]:{device:cfg.device,at:now,code,...(code==='REPORTED'?{sig}:{})}});
 })();try{return await ksReport59;}finally{ksReport59=null;}}
async function ksStoreTick(dash,cfg){
 if(await ksCpBusy59())return;
 if((await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE]===true&&await ksV2OwnerReady(dash)){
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
 return {version:m.version==='2.0.66',worker:m.background.service_worker==='store-lifecycle-v246.js',permissions:!m.host_permissions.some(x=>!['https://keunson-sales.github.io/*','https://store.coupangeats.com/*','https://yeabulnezsjvhlvifjbp.supabase.co/*'].includes(x)),coupang:typeof ksCpControl230==='function'&&typeof ksCpRead231==='function',review:typeof ksCpBackgroundStart==='function'&&m.content_scripts.some(x=>x.js.includes('review/coupang.js'))};
}
function ksRuntimeVerified239(){return Object.values(ksRuntimeChecks239()).every(Boolean);}
async function pcTick(){
 if(!ksRuntimeVerified239()||pcBusy)return;
 pcBusy=true;
 try{
  await ksMigrate59();
  const cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG];if(!cfg?.enabled||!pcValidId(cfg.device))return;
  if(!await ksV2Credential(cfg.device)){await pcStatus('수집기 전용 연결 필요 · 최초 1회 관리자 인증');return;}
  const tab=await pcTab();const job=await pcCall(null,'poll',{device:cfg.device});await ksV2FlushPending(cfg);
  if(!await ksHandleCommand59(tab,cfg,job)){await pcStatus('쿠팡 광고·리뷰 자동수집 대기');await ksStoreTick(tab,cfg);}
 }catch(e){await pcStatus('쿠팡 작업 확인 필요 · '+String(e?.message||e).slice(0,180));}
 finally{pcBusy=false;void ksReportLocal232().catch(()=>{});}
}
async function ksLifeStart(){
 if(ksStartPromise59)return ksStartPromise59;
 ksStartPromise59=(async()=>{
  const checks=ksRuntimeChecks239(),verified=Object.values(checks).every(Boolean);
  await chrome.storage.local.set({ks_runtime_v239:{version:chrome.runtime.getManifest().version,verified,checks,at:Date.now()}});
  if(!verified)return;
  await ksMigrate59();
  await chrome.alarms.clear('ks_store_lifecycle_v2');await chrome.alarms.create(PC_ALARM,{periodInMinutes:1});
  // Remove only known obsolete extension alarms, preserve current supervisor and collector.
  for(const a of await chrome.alarms.getAll())if(/baemin|yogiyo|bid/i.test(a.name))await chrome.alarms.clear(a.name);
  void pcTick();
 })().catch(e=>{ksStartPromise59=null;throw e;});
 return ksStartPromise59;
}
chrome.tabs.onActivated.addListener(pcOrderActivated);
chrome.alarms.onAlarm.addListener(a=>{if(a.name===PC_ALARM)void pcTick();});
chrome.runtime.onStartup.addListener(()=>void ksLifeStart().catch(()=>{}));
chrome.runtime.onInstalled.addListener(()=>void ksLifeStart().catch(()=>{}));
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
 if(m?.type==='KS_PC_ORDER_TAB_STATE'){pcOrderState(sender).then(reply,()=>reply({ok:false,code:'BACKGROUND_STATE_UNVERIFIED'}));return true;}
 if(m?.type==='KS_V2_BOOTSTRAP_V266'){
  const prefix=chrome.runtime.getURL('pilot.html')+'?ks-start=';
  if(sender.id!==chrome.runtime.id||!String(sender.url||'').startsWith(prefix)||!/^[a-f0-9]{32}$/.test(String(sender.url).slice(prefix.length)))return false;
  (async()=>{const ready=ksRuntimeVerified239();if(ready){await ksLifeStart();void pcTick();}return {ready,version:chrome.runtime.getManifest().version,runtime_build:'2.0.66'};})().then(reply,()=>reply({ready:false}));return true;
 }
 if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('pilot.html'))return false;
 if(m?.type==='KS_V2_PAIR'){ksV2Pair().then(()=>{reply({ok:true});void pcTick();},e=>reply({ok:false,error:String(e?.message||e)}));return true;}
 if(m?.type!=='KS_PC_PILOT_SET')return false;
 (async()=>{const c=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG]||{};if(!pcValidId(c.device))c.device=crypto.randomUUID();c.enabled=m.enabled===true;c.dailyBaemin=false;c.collectAllowed=false;await chrome.storage.local.set({[PC_CONFIG]:c});if(c.enabled)void pcTick();else{try{await pcCall(null,'disable',{device:c.device});}catch{}await pcStatus('쿠팡 자동수집 중지');}return {ok:true,config:c};})().then(reply,()=>reply({ok:false}));return true;
});
chrome.action.onClicked.addListener(async tab=>{if(!tab.id||!tab.url)return;try{if(!isSource(tab.url))throw Error('쿠팡 주문내역 화면에서 실행하세요.');await chrome.scripting.executeScript({target:{tabId:tab.id},files:['coupang/parser.js','coupang/collector.js']});await chrome.action.setBadgeText({tabId:tab.id,text:''});}catch(e){await chrome.action.setBadgeText({tabId:tab.id,text:'!'});await chrome.action.setTitle({tabId:tab.id,title:String(e?.message||e)});}});
void ksLifeStart().catch(()=>{});
