/* Independent local recovery and owner-only status reporting. No merchant requests here. */
'use strict';
const KS_MAINT232='ks_pc_maintenance_v232',KS_MIG232='ks_cp_recovery_v234',KS_REPORT232='ks_pc_report_v232';
const KS_CFG232='ks_store_ads_config_v205',KS_ADS232='ks_store_ads_state_v205';
let ksMaint232InFlight=null,ksReport232InFlight=null;
function ksRecoveryDecision232(config,states){
 const p=states?.coupang,e=String(p?.error||'');
 if(config?.coupang===true)return 'ALREADY_ENABLED';
 if(config?.coupang!==false||p?.code!=='PAUSED')return 'KEEP_DISABLED';
 if(/제한|로그인|인증|권한|접근\s*거부|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests/i.test(e))return 'KEEP_RESTRICTED';
 if(/^PORTAL_READ · SUMMARY_READY · (?:요약 제목 없음 \/ 단일 매장 없음 \/ 날짜 선택 0개(?: \/|$)|AD_SUMMARY_NOT_READY(?:$| ·))/u.test(e))return 'RESTORED';
 return 'KEEP_UNKNOWN';
}
async function ksRestoreLocal232(){
 const d=await chrome.storage.local.get([KS_CFG232,KS_ADS232,KS_MIG232]);
 if(d[KS_MIG232]?.version==='2.0.34')return d[KS_MIG232];
 if(!d[KS_CFG232]||!d[KS_ADS232])return {code:'WAIT_CONFIG'};
 const c=d[KS_CFG232],s=d[KS_ADS232],code=ksRecoveryDecision232(c,s),at=Date.now();
 const result={version:'2.0.34',code,at};
 const patch={[KS_MIG232]:result,ks_cp_ad_migration_v231:true};
 if(code==='RESTORED'){
  patch[KS_CFG232]={...c,coupang:true};
  // Keep the old attempt time, so the normal 10-minute scheduler governs the next read.
  patch[KS_ADS232]={...s,coupang:{at:Number(s.coupang.at)||at,code:'RECOVERY_WAIT',error:'광고 본문 Shadow DOM 탐색 수정 · 정상 수집 주기에 자동 재개'}};
 }
 await chrome.storage.local.set(patch);return result;
}
// A separate, self-contained function runs only in the authenticated management page.
async function ksReportPage232(device,snapshot){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))return {ok:false,code:'MANAGEMENT_ORIGIN'};
 const db=window.__ksRealtimeClient;if(!db)return {ok:false,code:'MANAGEMENT_NOT_READY'};
 const {data,error}=await db.auth.getSession();const owner=data?.session?.user?.id;if(error||!owner)return {ok:false,code:'LOGIN_REQUIRED'};
 if(!/^[0-9a-f-]{36}$/i.test(device)||snapshot?.schema!==1||snapshot.version!=='2.0.56'||JSON.stringify(snapshot).length>4096)return {ok:false,code:'REPORT_FORMAT'};
 const r=await db.from('ks_pc_transfer_pilot_v1').update({collector_status:snapshot,collector_status_at:new Date().toISOString()}).eq('owner_id',owner).eq('device_id',device).select('device_id').maybeSingle();
 if(r.error)return {ok:false,code:'REPORT_DB_ERROR',dbCode:/^[A-Z0-9]{3,12}$/.test(r.error.code||'')?r.error.code:null};
 return {ok:!!r.data,code:r.data?'REPORTED':'REPORT_ROW_MISSING'};
}
function ksReportError232(e){const m=String(e?.message||'');return /permission|권한|Cannot access/i.test(m)?'PERMISSION_ERROR':/No tab|closed|frame/i.test(m)?'TAB_OR_FRAME_GONE':/timeout|timed out/i.test(m)?'TIMEOUT':e?.name==='ReferenceError'?'REFERENCE_ERROR':'REPORT_EXECUTION_ERROR';}
async function ksReportLocal232(){
 if(ksReport232InFlight)return ksReport232InFlight;
 ksReport232InFlight=(async()=>{
  const cfg=(await chrome.storage.local.get('ks_pc_pilot_config')).ks_pc_pilot_config;
  if(!cfg?.enabled||!pcValidId(cfg.device))return;
  const d=await chrome.storage.local.get([KS_REPORT232,KS_CFG232,KS_ADS232,'ks_store_reviews_config_v206','ks_store_reviews_state_v206','ks_baemin_bid_observer_v242','ks_baemin_bid_auto_v243']);
  const last=d[KS_REPORT232],now=Date.now();
  let snapshot,sig,result;
  try{
   if(!ksRuntimeVerified239())throw Error('RUNTIME_BUILD_MISMATCH');snapshot=ksPcStatusSnapshot231(cfg,d,chrome.runtime.getManifest().version);snapshot.runtime_build='2.0.56';const bid=d.ks_baemin_bid_observer_v242;if(bid?.read_only===true&&typeof bid.code==='string')snapshot.bid_preview=bid;const auto=d.ks_baemin_bid_auto_v243;if(auto?.automatic===true&&typeof auto.code==='string')snapshot.bid_auto=auto;sig=JSON.stringify(snapshot);
   // Successful unchanged reports: 5 minutes. Failed reports: no more than once a minute.
   if(last?.device===cfg.device&&now-last.at>=0&&((last.code==='REPORTED'&&last.sig===sig&&now-last.at<300000)||(last.code!=='REPORTED'&&now-last.at<60000)))return;
   const tab=await pcTab();
   if(!tab)result={ok:false,code:'MANAGEMENT_TAB'};
   else {const rows=await chrome.scripting.executeScript({target:{tabId:tab.id},world:'MAIN',func:ksReportPage232,args:[cfg.device,snapshot]});result=rows?.[0]?.result||{ok:false,code:'NO_PAGE_RESPONSE'};}
  }catch(e){result={ok:false,code:ksReportError232(e)};}
  await chrome.storage.local.set({[KS_REPORT232]:{device:cfg.device,at:now,code:result?.code||'REPORT_EXECUTION_ERROR',dbCode:result?.dbCode||null,...(result?.ok?{sig}:{} )}});
 })();
 try{return await ksReport232InFlight;}finally{ksReport232InFlight=null;}
}
async function ksMaintain232(){
 if(ksMaint232InFlight)return ksMaint232InFlight;
 ksMaint232InFlight=(async()=>{
  try{const recovery=await ksRestoreLocal232();const old=(await chrome.storage.local.get(KS_MAINT232))[KS_MAINT232];if(old?.code!==recovery.code)await chrome.storage.local.set({[KS_MAINT232]:{at:Date.now(),code:recovery.code}});}
  catch(e){await chrome.storage.local.set({[KS_MAINT232]:{at:Date.now(),code:ksReportError232(e)}});}
 })();
 try{return await ksMaint232InFlight;}finally{ksMaint232InFlight=null;}
}
