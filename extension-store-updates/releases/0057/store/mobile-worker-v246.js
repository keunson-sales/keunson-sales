'use strict';
globalThis.ksMobileReplyBuild='2.0.57';
let ksReplyBusy248=false;globalThis.ksMobileReplyBusy=()=>ksReplyBusy248;
const KS_MOBILE_ENABLE='ks_store_mobile_enabled_v205',KS_MOBILE_STATUS='ks_store_mobile_status_v205';
const KS_MOBILE_ROUTES={baemin:'https://self.baemin.com/shops/14900649/reviews',coupang:'https://store.coupangeats.com/merchant/management/reviews'};
function ksValidateJob(j){const patterns={baemin:/^\d{5,30}$/,coupang:/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/};if(!j||!pcValidId(j.request_id)||!Object.hasOwn(patterns,j.platform)||j.action!=='register'||j.approved!==true||!Array.isArray(j.items)||!j.items.length||j.items.length>20||new Set(j.items.map(x=>x.id)).size!==j.items.length||j.items.some(x=>!patterns[j.platform].test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>(j.platform==='baemin'?5000:300)||x.text.includes('[사장님 확인 필요]')))throw Error('승인 작업 형식 오류');}


// Restore the approved V2.0.7 direct registration route. The content module validates exact review IDs, existing replies, and portal access before submission.

// Locate only explicitly approved review IDs in the normal visible list.
// Only select the visible unanswered tab; keep date range and portal access guards.

// Select the actual visible "미답변(N)" tab once; prove success by exact approved ID, not CSS classes.
function ksReplyUnanswered255(action){
 const body=document.body,t=body?.innerText||'';
 if(location.origin!=='https://self.baemin.com'||location.pathname.replace(/\/$/,'')!=='/shops/14900649/reviews'||!body||document.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|이용이 제한|접속이 제한|비정상\s*동작|잠시\s*후 다시 시도|요청 한도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const norm=s=>String(s||'').replace(/[\s\u200b\ufeff]+/g,'');
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const label=/^미답변(?:\([\d,]+\))?$/;
 const candidates=[...document.querySelectorAll('[role=tab],button')].filter(e=>visible(e)&&label.test(norm(e.innerText||e.textContent)));
 const unique=candidates.filter(e=>!candidates.some(x=>x!==e&&x.contains(e)&&x.getAttribute('role')==='tab'));
 if(unique.length!==1)return {state:unique.length?'ambiguous':'not_found',count:unique.length};
 const e=unique[0];
 if(action==='click'){
  e.scrollIntoView({block:'center',behavior:'instant'});e.click();
  return {state:'clicked',count:1};
 }
 return {state:'found',count:1};
}
async function ksReplyOpenUnanswered255(tab,expires){
 const end=Math.min(Date.now()+15000,Date.parse(expires)-5000);let last=null;
 while(Date.now()<end){
  await ksReplyWindowGuard257(tab);if((await chrome.tabs.sendMessage(tab.id,{type:'reviewGuard'}))?.ok!==true)throw Error('REVIEW_GUARD');
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReplyUnanswered255,args:['inspect']});last=r?.[0]?.result;
  if(last?.state==='ambiguous')throw Error('미답변 탭 후보 중복');
  if(last?.state==='found'){
   const clicked=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReplyUnanswered255,args:['click']});
   if(clicked?.[0]?.result?.state!=='clicked')throw Error('미답변 탭 클릭 미확인');
   await ksDelay(tab.replyForeground===true?3500:2500);return;
  }
  await ksDelay(750);
 }
 throw Error('미답변 탭 미확인 · 후보 '+(last?.count??0)+'개');
}

function ksReplyLocate254(ids,mode){
 const body=document.body,t=body?.innerText||'';
 if(location.origin!=='https://self.baemin.com'||location.pathname.replace(/\/$/,'')!=='/shops/14900649/reviews'||!body||document.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|이용이 제한|접속이 제한|비정상\s*동작|잠시\s*후 다시 시도|요청 한도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const idsOf=s=>[...new Set([...String(s||'').matchAll(/리뷰번호\s*[:：]?\s*(\d{8,})(?!\d)/g)].map(x=>x[1]))];
 const marks=idsOf(t),wanted=new Set(ids),hits=new Map(),ambiguous=new Set();
 const visible=e=>e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
 const btn=b=>visible(b)&&!b.disabled&&b.getAttribute('aria-disabled')!=='true';
 const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);let n;
 while(n=walker.nextNode()){
  const candidates=String(n.textContent||'').match(/\d{8,}/g)||[];if(!candidates.some(x=>wanted.has(x)))continue;
  for(let p=n.parentElement,depth=0;p&&p!==body&&depth<18;p=p.parentElement,depth++){
   const cardIds=idsOf(p.innerText);if(!cardIds.length)continue;if(cardIds.length!==1||!wanted.has(cardIds[0]))break;
   const id=cardIds[0],buttons=[...p.querySelectorAll('button')].filter(btn);
   const add=buttons.filter(b=>/^사장님\s*댓글\s*(등록|작성)하기$/.test(b.textContent.trim()));
   const areas=[...p.querySelectorAll('textarea')].filter(e=>visible(e)&&!e.disabled&&!e.readOnly);
   const existing=areas.length===1&&buttons.filter(b=>b.textContent.trim()==='등록').length===1&&buttons.some(b=>b.textContent.trim()==='취소')&&!buttons.some(b=>b.textContent.trim()==='수정');
   if(add.length>1){ambiguous.add(id);break;}
   if(add.length===1||existing){const node=existing?areas[0]:add[0],prev=hits.get(id);if(prev&&prev!==node)ambiguous.add(id);else hits.set(id,node);break;}
  }
 }
 const root=document.scrollingElement;
 const scroll=[...document.querySelectorAll('main,section,div')].filter(e=>e.clientHeight>200&&e.scrollHeight>e.clientHeight+50&&/auto|scroll/.test(getComputedStyle(e).overflowY)&&/리뷰번호/.test(e.innerText||'')&&visible(e)).sort((a,b)=>b.clientHeight-a.clientHeight)[0]||root;
 const info={markers:marks.length,signature:marks.join(','),targetVisible:marks.filter(x=>wanted.has(x)).length,ambiguous:ambiguous.size,scrollType:scroll===root?'root':'nested'};
 for(const id of ids){if(hits.has(id)&&!ambiguous.has(id)){hits.get(id).scrollIntoView({block:'center',behavior:'instant'});return {...info,found:true,id};}}
 if(!scroll)throw Error('REVIEW_SCROLL_UNAVAILABLE');
 const before=scroll.scrollTop;
 if(mode==='reset')scroll.scrollTop=0;
 if(mode==='advance')scroll.scrollTop=Math.min(Math.max(0,scroll.scrollHeight-scroll.clientHeight),scroll.scrollTop+Math.max(200,Math.floor(scroll.clientHeight*.85)));
 return {...info,found:false,top:scroll.scrollTop,height:scroll.scrollHeight,client:scroll.clientHeight,moved:scroll.scrollTop!==before,bottom:scroll.scrollTop+scroll.clientHeight>=scroll.scrollHeight-5};
}
async function ksReplySeek254(tab,ids,expires,firstPageOnly=false){
 const deadline=Math.min(Date.now()+90000,Date.parse(expires)-5000);let last=null,stable=0;
 for(let i=0;i<55&&Date.now()<deadline;i++){
  await ksReplyWindowGuard257(tab);const g=await chrome.tabs.sendMessage(tab.id,{type:'reviewGuard'});if(g?.ok!==true)throw Error('REVIEW_GUARD');
  const mode=i===0?'inspect':i===1?'reset':'advance';
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReplyLocate254,args:[ids,mode]});const x=r?.[0]?.result;
  if(!x||typeof x.found!=='boolean')throw Error('REVIEW_LOCATE_UNVERIFIED');
  if(x.found){if(!ids.includes(x.id))throw Error('REVIEW_ID_MISMATCH');return {id:x.id};}
  if(firstPageOnly){last=x;break;}
  const unchanged=last&&x.bottom&&!x.moved&&last.top===x.top&&last.height===x.height&&last.signature===x.signature;
  stable=unchanged?stable+1:0;last=x;if(stable>=12)break;await ksDelay(Math.min(1800,Math.max(0,deadline-Date.now())));
 }
 return {id:null,detail:'목록 '+(last?.markers??0)+'건 · 대상 '+(last?.targetVisible??0)+'건 · 중복 '+(last?.ambiguous??0)+'건 · '+(last?.scrollType||'unknown')};
}
async function ksReplyBatch254(tab,job,firstPageOnly=false){
 const verified=[],skipped=[],remaining=[...job.items];let clicked=0,phase='DONE',error='',uncertain=false;
 while(remaining.length){
  if(Date.now()+5000>=Date.parse(job.expires_at)){phase='EXPIRED_BEFORE_CLICK';break;}
  let item;
  try{
   const hit=await ksReplySeek254(tab,remaining.map(x=>x.id),job.expires_at,firstPageOnly);
   if(!hit.id){phase='LOCATE_REVIEW';error='대상 리뷰 카드 미확인 · '+hit.detail;break;}
   const i=remaining.findIndex(x=>x.id===hit.id);if(i<0)throw Error('REVIEW_ID_MISMATCH');item=remaining.splice(i,1)[0];
   await ksReplyWindowGuard257(tab);if((await chrome.tabs.sendMessage(tab.id,{type:'reviewGuard'}))?.ok!==true)throw Error('REVIEW_GUARD');
   if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('모바일 등록 사용 중지');
   if(Date.now()+1000>=Date.parse(job.expires_at))throw Error('승인 작업 만료');
  }catch(e){if(item)skipped.push(item.id);phase='LOCATE_GUARD';error=String(e?.message||'REVIEW_GUARD');break;}
  try{
   const r=await chrome.tabs.sendMessage(tab.id,{type:'KS_STORE_APPROVED_REGISTER',items:[item],expires_at:job.expires_at});
   if(!r||!Array.isArray(r.verified)||r.verified.length>1||r.verified.some(x=>x.id!==item.id||x.text!==item.text)||!Number.isInteger(r.clicked)||r.clicked<0||r.clicked>1)throw Error('등록 확인 응답 없음');
   clicked+=r.clicked;
   if(r.verified.length===1&&r.phase==='DONE'){verified.push(r.verified[0]);continue;}
   // Only proven pre-submit misses are skippable; never repeat a submission.
   if(r.verified.length===0&&r.clicked===0&&r.phase==='LOCATE_REVIEW'&&['대상 리뷰 카드 또는 입력 버튼 미확인','승인 리뷰 ID가 조회 데이터에 없음','기존 답글 또는 답글 상태 확인 필요'].includes(r.error)){
    skipped.push(item.id);phase='CONTENT_LOCATE_REVIEW';error=r.error;continue;
   }
   uncertain=true;phase=String(r.phase||'UNCONFIRMED');error=String(r.error||'등록 결과 확인 필요');break;
  }catch(e){uncertain=true;phase='UNCONFIRMED';error=String(e?.message||'등록 확인 응답 없음');break;}
 }
 skipped.push(...remaining.map(x=>x.id));
 return {verified,clicked,phase,error,safe_partial:!uncertain&&verified.length<job.items.length&&clicked<=verified.length,skipped_ids:skipped};
}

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


// Foreground is owner-authorized for Baemin reply jobs only. Scheduled reads stay unchanged.
async function ksReplyWindowGuard257(t){
 if(t?.replyForeground!==true)return pcWindowGuard(t);
 const w=await chrome.windows.get(t.windowId),a=await chrome.tabs.get(t.id);
 if(w.type!=='normal'||!w.focused||!['normal','maximized'].includes(w.state)||!a.active||a.windowId!==w.id)throw Error('REPLY_FOREGROUND_LOST');
 const u=new URL(a.url||a.pendingUrl||'about:blank');
 if(u.href!=='about:blank'&&(u.origin!=='https://self.baemin.com'||u.pathname.replace(/\/$/,'')!=='/shops/14900649/reviews'))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
}
async function ksReplyClose257(t){
 if(t?.replyForeground!==true)return pcCloseOwned(t);
 try{
  const a=await chrome.tabs.get(t.id);
  if(a.windowId!==t.windowId)return;
  const w=await chrome.windows.get(t.windowId,{populate:true});
  if(w.tabs?.length===1&&w.tabs[0].id===t.id)await chrome.windows.remove(w.id);
  else await chrome.tabs.remove(t.id);
 }catch{}
}
async function ksReplyOpenForeground257(job,url){
 if(job?.platform!=='baemin'||job.approved!==true||!globalThis.ksMobileReplyBusy?.()||url!==KS_MOBILE_ROUTES.baemin||Date.parse(job.expires_at)<=Date.now()+5000)throw Error('REPLY_FOREGROUND_NOT_AUTHORIZED');
 let w,t;
 try{
  w=await chrome.windows.create({url:'about:blank',type:'normal',state:'maximized',focused:true});
  if(w?.id==null||w.tabs?.length!==1||w.tabs[0].id==null)throw Error('REPLY_FOREGROUND_UNAVAILABLE');
  t={id:w.tabs[0].id,windowId:w.id,replyForeground:true};
  await ksReplyWindowGuard257(t);
  await chrome.tabs.update(t.id,{url});return t;
 }catch(e){if(t)await ksReplyClose257(t);throw e;}
}
async function ksReplyWaitPage257(t,url,expires){
 if(t?.replyForeground!==true)return pcWaitPage(t,url);
 const end=Math.min(Date.now()+45000,Date.parse(expires)-5000);
 while(Date.now()<end){
  await ksReplyWindowGuard257(t);
  const a=await chrome.tabs.get(t.id);
  if(a.status==='complete'&&a.url===url){
   const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:()=>({visible:document.visibilityState==='visible',width:innerWidth,height:innerHeight})});
   if(r?.[0]?.result?.visible===true&&r[0].result.width>0&&r[0].result.height>0)return;
  }
  await ksDelay(500);
 }
 throw Error('REPLY_FOREGROUND_PAGE_NOT_READY');
}


// Latest visible cards use the proven background submission path first.
// Only exact, proven pre-submit misses may move to one foreground pass.
async function ksReplyHybrid257(background,dash,cfg,job){
 const first=await ksReplyBatch254(background,job,true);
 if(first.verified.length===job.items.length||first.safe_partial!==true||first.clicked!==first.verified.length||!['LOCATE_REVIEW','CONTENT_LOCATE_REVIEW'].includes(first.phase))return first;
 const done=new Set(first.verified.map(x=>x.id)),remaining=job.items.filter(x=>!done.has(x.id));
 if(!remaining.length)return first;
 let active;
 try{
  if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE]||Date.now()+5000>=Date.parse(job.expires_at))return first;
  await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});
  await ksReplyWindowGuard257(background);
  if((await chrome.tabs.sendMessage(background.id,{type:'reviewGuard'}))?.ok!==true)return {...first,phase:'LOCATE_GUARD',error:'REVIEW_GUARD'};
  await ksReplyClose257(background);
  await ksPortalPreflight(KS_MOBILE_ROUTES.baemin);
  active=await ksReplyOpenForeground257(job,KS_MOBILE_ROUTES.baemin);
  await ksReplyWaitPage257(active,KS_MOBILE_ROUTES.baemin,job.expires_at);
  await ksReplyOpenUnanswered255(active,job.expires_at);
  await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});
  if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('모바일 등록 사용 중지');
 }catch(e){if(active)await ksReplyClose257(active);return {...first,phase:'FOREGROUND_PREPARE',error:String(e?.message||e)};}
 try{
  const second=await ksReplyBatch254(active,{...job,items:remaining});
  return {...second,verified:[...first.verified,...second.verified],clicked:first.clicked+second.clicked,safe_partial:second.safe_partial===true};
 }catch(e){return {...first,safe_partial:false,phase:'FOREGROUND_UNCONFIRMED',error:String(e?.message||e)};}
 finally{await ksReplyClose257(active);}
}

async function ksMobileRun(dash,cfg,job){let source,submitted=false;let state='failed',result={code:'NOT_STARTED',count:0};try{
 ksValidateJob(job);await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});const url=KS_MOBILE_ROUTES[job.platform];await ksPortalPreflight(url);source=await pcWindow(url);await pcWaitPage(source,url);
 const guard=job.platform==='baemin'?'reviewGuard':'cpReviewGuard';let ready=false;for(let i=0;i<30;i++){await ksReplyWindowGuard257(source);try{const r=await chrome.tabs.sendMessage(source.id,{type:guard});if(r?.ok!==true)throw Error('리뷰 로그인 또는 접근 상태 확인 필요');if(job.platform==='baemin'||r.ready){ready=true;break;}}catch(e){if(!ksReviewNoReceiver(e))throw e;}await ksDelay(500);}if(!ready)throw Error('리뷰 수신기 준비 실패');
 // Re-read approval immediately before submitting; never resubmit a running job after loss of response.
 if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('모바일 등록 사용 중지');await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await ksReplyWindowGuard257(source);submitted=true;const response=job.platform==='baemin'?await ksReplyHybrid257(source,dash,cfg,job):await chrome.tabs.sendMessage(source.id,{type:'KS_STORE_APPROVED_REGISTER',items:job.items,expires_at:job.expires_at});
 if(!response||!Array.isArray(response.verified)||response.verified.length>job.items.length||new Set(response.verified.map(x=>x.id)).size!==response.verified.length||response.verified.some(x=>!job.items.some(y=>y.id===x.id&&y.text===x.text)))throw Error('등록 확인 응답 없음');
 const count=await ksStoreCall(dash,'reviewResult',{device:cfg.device,job,verified:response.verified});if(count!==response.verified.length)throw Error('답글 저장 검증 실패');
 const safe=job.platform==='baemin'&&response.safe_partial===true&&Number.isInteger(response.clicked)&&response.clicked<=count;
 state=count===job.items.length?'done':safe?'failed':'uncertain';result={code:state==='done'?'REPLIES_DB_VERIFIED':safe?'PARTIAL_PRE_SUBMIT_VERIFIED':'PARTIAL_OR_UNCONFIRMED_DO_NOT_RETRY',count,requested:job.items.length,verified_ids:response.verified.map(x=>x.id),...(typeof response.phase==='string'?{phase:response.phase.slice(0,60)}:{}),...(Number.isInteger(response.clicked)?{clicked:response.clicked}:{}),...(typeof response.error==='string'?{error:response.error.slice(0,180)}:{})};
 }catch(e){state=submitted?'uncertain':'failed';result={code:submitted?'REGISTRATION_UNCONFIRMED_DO_NOT_RETRY':'NOT_STARTED',count:0,error:String(e?.message||'확인 필요').slice(0,160)};}
 finally{if(source)try{await ksReplyClose257(source);}catch{};try{await ksStoreCall(dash,'finishReview',{device:cfg.device,job,state,result});}catch{state='uncertain';result={code:'JOB_FINISH_UNCONFIRMED_DO_NOT_RETRY',count:0};}if(state!=='done')await chrome.storage.local.set({[KS_MOBILE_ENABLE]:false});await chrome.storage.local.set({[KS_MOBILE_STATUS]:{at:Date.now(),state,...result}});}}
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
