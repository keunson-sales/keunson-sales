'use strict';
globalThis.ksMobileReplyBuild='2.0.53';
let ksReplyBusy248=false;globalThis.ksMobileReplyBusy=()=>ksReplyBusy248;
const KS_MOBILE_ENABLE='ks_store_mobile_enabled_v205',KS_MOBILE_STATUS='ks_store_mobile_status_v205';
const KS_MOBILE_ROUTES={baemin:'https://self.baemin.com/shops/14900649/reviews',coupang:'https://store.coupangeats.com/merchant/management/reviews'};
function ksValidateJob(j){const patterns={baemin:/^\d{5,30}$/,coupang:/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/};if(!j||!pcValidId(j.request_id)||!Object.hasOwn(patterns,j.platform)||j.action!=='register'||j.approved!==true||!Array.isArray(j.items)||!j.items.length||j.items.length>20||new Set(j.items.map(x=>x.id)).size!==j.items.length||j.items.some(x=>!patterns[j.platform].test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>(j.platform==='baemin'?5000:300)||x.text.includes('[사장님 확인 필요]')))throw Error('승인 작업 형식 오류');}


// Restore the approved V2.0.7 direct registration route. The content module validates exact review IDs, existing replies, and portal access before submission.
async function ksMobileRecover245(dash,cfg){
 const key='ks_mobile_recovery_20261215_v245',d=await chrome.storage.local.get([key,KS_MOBILE_ENABLE,KS_MOBILE_STATUS]);
 if(d[key]||d[KS_MOBILE_ENABLE]!==false)return;
 const x=d[KS_MOBILE_STATUS],ids=['2026121501414509','2026121500061450','2026121402194635','2026121402227912','2026121402245888','2026121401846585'];
 if(x?.state!=='uncertain'||x.phase!=='LOCATE_REVIEW'||x.clicked!==6||x.count!==6||x.requested!==10||JSON.stringify(x.verified_ids)!==JSON.stringify(ids)||Math.abs(Number(x.at)-Date.parse('2026-12-15T07:53:40.591Z'))>120000)return;
 const r=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:async device=>{
  if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))return false;
  const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)return false;
  const a=await db.auth.getSession(),u=a.data?.session?.user?.id;if(a.error||!u)return false;
  const p=await db.from('ks_pc_transfer_pilot_v1').select('device_id').eq('owner_id',u).eq('device_id',device).eq('enabled',true).maybeSingle();if(p.error||!p.data)return false;
  const j=await db.from('ks_mobile_review_jobs_v1').select('state,result').eq('user_id',u).eq('request_id','c40f644b-0819-4641-9aec-b3417db4581b').maybeSingle();
  return !j.error&&j.data?.state==='failed'&&j.data?.result?.resolution==='VERIFIED_PARTIAL_PRE_SUBMIT';
 },args:[cfg.device]});
 if(r?.[0]?.result===true){const latest=await chrome.storage.local.get([KS_MOBILE_ENABLE,KS_MOBILE_STATUS,key]);if(latest[key]||latest[KS_MOBILE_ENABLE]!==false||latest[KS_MOBILE_STATUS]?.at!==x.at)return;await chrome.storage.local.set({[key]:true,[KS_MOBILE_ENABLE]:true,[KS_MOBILE_STATUS]:{...x,state:'failed',code:'PARTIAL_PRE_SUBMIT_VERIFIED',at:Date.now()}});}
}

async function ksMobileRun(dash,cfg,job){let source,submitted=false;let state='failed',result={code:'NOT_STARTED',count:0};try{
 ksValidateJob(job);await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});const url=KS_MOBILE_ROUTES[job.platform];await ksPortalPreflight(url);source=await pcWindow(url);await pcWaitPage(source,url);
 const guard=job.platform==='baemin'?'reviewGuard':'cpReviewGuard';let ready=false;for(let i=0;i<30;i++){await pcWindowGuard(source);try{const r=await chrome.tabs.sendMessage(source.id,{type:guard});if(r?.ok!==true)throw Error('리뷰 로그인 또는 접근 상태 확인 필요');if(job.platform==='baemin'||r.ready){ready=true;break;}}catch(e){if(!ksReviewNoReceiver(e))throw e;}await ksDelay(500);}if(!ready)throw Error('리뷰 수신기 준비 실패');
 // Re-read approval immediately before submitting; never resubmit a running job after loss of response.
 if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('모바일 등록 사용 중지');await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await pcWindowGuard(source);submitted=true;const response=await chrome.tabs.sendMessage(source.id,{type:'KS_STORE_APPROVED_REGISTER',items:job.items,expires_at:job.expires_at});
 if(!response||!Array.isArray(response.verified)||response.verified.length>job.items.length||new Set(response.verified.map(x=>x.id)).size!==response.verified.length||response.verified.some(x=>!job.items.some(y=>y.id===x.id&&y.text===x.text)))throw Error('등록 확인 응답 없음');
 const count=await ksStoreCall(dash,'reviewResult',{device:cfg.device,job,verified:response.verified});if(count!==response.verified.length)throw Error('답글 저장 검증 실패');
 const safe=false; // Preserve the original conservative stop for incomplete or uncertain results.
 state=count===job.items.length?'done':safe?'failed':'uncertain';result={code:state==='done'?'REPLIES_DB_VERIFIED':safe?'PARTIAL_PRE_SUBMIT_VERIFIED':'PARTIAL_OR_UNCONFIRMED_DO_NOT_RETRY',count,requested:job.items.length,verified_ids:response.verified.map(x=>x.id),...(typeof response.phase==='string'?{phase:response.phase.slice(0,60)}:{}),...(Number.isInteger(response.clicked)?{clicked:response.clicked}:{}),...(typeof response.error==='string'?{error:response.error.slice(0,180)}:{})};
 }catch(e){state=submitted?'uncertain':'failed';result={code:submitted?'REGISTRATION_UNCONFIRMED_DO_NOT_RETRY':'NOT_STARTED',count:0,error:String(e?.message||'확인 필요').slice(0,160)};}
 finally{if(source?.windowId!=null)try{await chrome.windows.remove(source.windowId);}catch{};try{await ksStoreCall(dash,'finishReview',{device:cfg.device,job,state,result});}catch{state='uncertain';result={code:'JOB_FINISH_UNCONFIRMED_DO_NOT_RETRY',count:0};}if(state!=='done'&&result.code!=='PARTIAL_PRE_SUBMIT_VERIFIED')await chrome.storage.local.set({[KS_MOBILE_ENABLE]:false});await chrome.storage.local.set({[KS_MOBILE_STATUS]:{at:Date.now(),state,...result}});}}
async function ksStoreTick(dash,cfg){
 // The legacy order worker owns this scheduling slot. Do not overlap a known review collector.
 if(globalThis.ksBaeminReviewBusy?.()||ksCpStarting||await ksCpRead())return;
 const bulk=(await chrome.storage.session.get('bulk')).bulk;if(bulk?.active)return;
 try{await ksMobileRecover245(dash,cfg);}catch(e){console.warn('Optional mobile reconciliation unavailable',e?.name);}
 if((await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE]===true){ksReplyBusy248=true;try{const job=await ksStoreCall(dash,'claimReview',{device:cfg.device});if(job){await ksMobileRun(dash,cfg,job);return;}}catch(e){await chrome.storage.local.set({[KS_MOBILE_ENABLE]:false,[KS_MOBILE_STATUS]:{at:Date.now(),state:'failed',code:'CLAIM_FAILED',error:String(e?.message||'확인 필요').slice(0,160)}});}finally{ksReplyBusy248=false;}}
 // One task per turn; compare the oldest due ad and review across both groups.
 // A slow review or the fixed Baemin order must not continually displace Coupang.
 const get=async k=>(await chrome.storage.local.get(k))[k]||{};
 const [ae,as,re,rs]=await Promise.all([get(KS_STORE_ADS_KEY),get(KS_STORE_ADS_STATE),get(KS_REVIEW_CONFIG),get(KS_REVIEW_STATE)]);
 const now=Date.now(),a=ksDuePlatforms(['baemin','coupang'],ae,as,KS_AD_INTERVAL,now)[0],r=ksDuePlatforms(['baemin','coupang','yogiyo'],re,rs,KS_REVIEW_PERIOD,now)[0];
 if(a&&(!r||(as[a]?.at||0)<=(rs[r]?.at||0))){await ksAdTick(dash,cfg);return;}
 if(r)await ksReviewTick(dash,cfg);
}
