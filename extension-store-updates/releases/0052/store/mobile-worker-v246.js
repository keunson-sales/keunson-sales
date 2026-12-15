'use strict';
globalThis.ksMobileReplyBuild='2.0.52';
let ksReplyBusy248=false;globalThis.ksMobileReplyBusy=()=>ksReplyBusy248;
const KS_MOBILE_ENABLE='ks_store_mobile_enabled_v205',KS_MOBILE_STATUS='ks_store_mobile_status_v205';
const KS_MOBILE_ROUTES={baemin:'https://self.baemin.com/shops/14900649/reviews',coupang:'https://store.coupangeats.com/merchant/management/reviews'};
function ksValidateJob(j){const patterns={baemin:/^\d{5,30}$/,coupang:/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/};if(!j||!pcValidId(j.request_id)||!Object.hasOwn(patterns,j.platform)||j.action!=='register'||j.approved!==true||!Array.isArray(j.items)||!j.items.length||j.items.length>20||new Set(j.items.map(x=>x.id)).size!==j.items.length||j.items.some(x=>!patterns[j.platform].test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>(j.platform==='baemin'?5000:300)||x.text.includes('[사장님 확인 필요]')))throw Error('승인 작업 형식 오류');}


// Only the visible merchant UI. Do not infer that an unanswered-only filter is active
// from a missing answer, an empty list, a CSS color, or a changed response alone.
function ksReplyFilter250(action){
 const body=document.body,t=body?.innerText||'';
 if(location.origin!=='https://self.baemin.com'||location.pathname.replace(/\/$/,'')!=='/shops/14900649/reviews'||!body||document.querySelector('input[type=password]')||/비정상\s*동작|접속이 제한|이용이 제한|과도한 요청|요청이 너무 많|요청 한도|잠시\s*후 다시 시도|Access Denied|Too Many Requests|Forbidden|10057/i.test(t))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const norm=s=>String(s||'').replace(/[\s\u200b\ufeff]+/g,' ').trim();
 const isFilter=s=>/^(?:미\s*답변(?:\s*(?:리뷰|만|리뷰만))?(?:\s*보기)?|답변\s*(?:대기|안\s*함|없음)(?:\s*리뷰)?|답글\s*(?:미등록|없음)|댓글\s*(?:미등록|없음)|(?:사장님\s*)?(?:답글|댓글)(?:을|이)?\s*(?:작성하지 않은|등록하지 않은|없는)\s*리뷰)(?:\s*(?:\(\s*[\d,]+\s*(?:건|개)?\s*\)|[\d,]+\s*(?:건|개)?))?$/.test(norm(s));
 const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const insideReview=e=>{for(let p=e;p&&p!==body;p=p.parentElement){if(!/리뷰번호\s*[:：]?\s*\d{8,}/.test(p.innerText||''))continue; const ids=new Set([...String(p.innerText||'').matchAll(/리뷰번호\s*[:：]?\s*(\d{8,})/g)].map(m=>m[1]));if(ids.size!==1)break; if(p.contains(e)&&p.querySelectorAll('button').length&&[...p.querySelectorAll('button')].some(b=>/^사장님\s*댓글\s*(등록|작성|추가)하기$/.test(norm(b.textContent)))){if(p.querySelectorAll('input[type=radio],input[type=checkbox],[role=tab],[role=radiogroup],[role=tablist],select').length===0)return true;}break;}return false;};
 const isOn=e=>{
  if(!e)return false;
  if(e.tagName==='INPUT'&&/^(checkbox|radio)$/.test(e.type))return e.checked===true;
  if(['aria-selected','aria-pressed','aria-checked'].some(k=>e.getAttribute(k)==='true'))return true;
  if(['checked','active','selected','on'].includes(String(e.getAttribute('data-state')||'').toLowerCase()))return true;
  if(e.getAttribute('data-selected')==='true'||e.getAttribute('data-active')==='true'||e.getAttribute('aria-current')==='true')return true;
  return String(e.className||'').split(/\s+/).some(x=>/^(?:active|selected|is-active|is-selected|checked)$/.test(x));
 };
 const labels=e=>[e.getAttribute('aria-label'),e.innerText,e.textContent,e.getAttribute('title'),...(e.labels?[...e.labels].map(l=>l.innerText||l.textContent):[])].some(isFilter);
 // A hidden native control can sit inside a custom label or role wrapper.
 const ownInput=e=>{const list=[...e.querySelectorAll('input[type=radio],input[type=checkbox]')];return list.length===1?list[0]:null;};
 const explicitOn=(e,input,label)=>{
  if(input)return input.checked===true;
  const states=[e,label].filter(Boolean);
  for(const x of [...states]){
   for(const y of x.querySelectorAll('[role=radio],[role=checkbox],[role=tab],[role=switch],[aria-checked],[aria-selected],[aria-pressed],[data-state]')){
    if(labels(y)||(!norm(y.innerText)&&!norm(y.getAttribute('aria-label'))))states.push(y);
   }
   const p=x.parentElement;
   if(p&&labels(p)&&!insideReview(p)&&p.matches('label,button,[role=button],[role=radio],[role=checkbox],[role=tab],[role=switch]'))states.push(p);
  }
  return states.some(isOn);
 };
 const selector='button,[role=button],[role=tab],[role=radio],[role=checkbox],[role=switch],label,input[type=radio],input[type=checkbox],[aria-selected],[aria-pressed],[aria-checked],[data-state],[data-selected],[data-active]';
 const candidates=[];
 for(const e of document.querySelectorAll(selector)){
  if(!labels(e)||insideReview(e))continue;
  const input=e.tagName==='INPUT'?e:e.tagName==='LABEL'?(e.control||ownInput(e)):ownInput(e);
  const label=input&&input.labels?[...input.labels].find(l=>visible(l)&&labels(l)):null;
  const wrapper=e.closest('label,button,[role=button],[role=tab],[role=radio],[role=checkbox],[role=switch]');
  const target=label||(wrapper&&visible(wrapper)&&labels(wrapper)?wrapper:null)||(visible(e)?e:null)||(input&&visible(input)?input:null);
  if(!visible(target)||input?.disabled)continue;
  const selected=explicitOn(e,input,label);
  const rank=label&&target===label?3:wrapper&&target===wrapper?2:1;
  candidates.push({el:e,target,identity:input||target,selected,rank,kind:input?'input':e.getAttribute('role')||e.tagName.toLowerCase()});
 }
 for(const select of document.querySelectorAll('select')){
  if(!visible(select)||insideReview(select))continue;
  const choices=[...select.options].filter(o=>!o.disabled&&isFilter(o.textContent));
  if(choices.length===1)candidates.push({el:select,target:select,identity:select,option:choices[0],selected:select.value===choices[0].value,kind:'select'});
  else if(choices.length>1)return {state:'ambiguous',count:choices.length};
 }
 const unique=[];
 for(const x of candidates){const same=unique.find(y=>x.identity===y.identity||x.target.contains(y.target)||y.target.contains(x.target));if(same){same.selected ||= x.selected;if((x.rank||0)>(same.rank||0)){same.target=x.target;same.rank=x.rank;same.kind=x.kind;}}else unique.push(x);}
 const diagnostic={count:unique.length,markers:(t.match(/리뷰번호\s*[:：]?\s*\d{8,}/g)||[]).length,unanswered:[...document.querySelectorAll('button')].filter(b=>visible(b)&&/^사장님\s*댓글\s*(등록|작성)하기$/.test(norm(b.textContent))).length};
 if(unique.length!==1)return {...diagnostic,state:unique.length?'ambiguous':'not_found'};
 const x=unique[0];if(x.selected)return {...diagnostic,state:'selected',kind:x.kind};
 if(action!=='apply')return {...diagnostic,state:'not_selected',kind:x.kind};
 if(x.option){const set=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value')?.set;if(!set)throw Error('FILTER_SELECT_UNVERIFIED');set.call(x.el,x.option.value);x.el.dispatchEvent(new Event('input',{bubbles:true}));x.el.dispatchEvent(new Event('change',{bubbles:true}));}
 else {x.target.scrollIntoView({block:'center'});x.target.click();}
 return {...diagnostic,state:'clicked',kind:x.kind};
}
async function ksReplyApplyFilter250(tab,expires){
 const deadline=Math.min(Date.now()+25000,Date.parse(expires)-5000);
 const read=async action=>{
  await pcWindowGuard(tab);
  const g=await chrome.tabs.sendMessage(tab.id,{type:'reviewGuard'});if(g?.ok!==true)throw Error('REVIEW_GUARD');
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReplyFilter250,args:[action]});
  const x=r?.[0]?.result;if(!x||typeof x.state!=='string')throw Error('FILTER_RESULT_UNVERIFIED');return x;
 };
 let x=null,applied=false,stable=0;
 while(Date.now()<deadline){
  x=await read('inspect');
  if(x.state==='ambiguous')throw Error('미답변 필터 후보 중복 · 등록 전 중단');
  if(x.state==='selected'){if(++stable>=2)return x;}else{stable=0;if(x.state==='not_selected'&&!applied){const a=await read('apply');if(a.state!=='clicked'&&a.state!=='selected')throw Error('미답변 필터 상태 변경 · 등록 전 중단');applied=true;}}
  await ksDelay(1250);
 }
 throw Error('미답변 필터 확인 실패 · '+(x?.state||'not_ready')+' · 후보 '+(x?.count??0)+'개 · 유형 '+(x?.kind||'unknown')+' · 등록 전 중단');
}
async function ksReplyCheckFilter250(tab){
 await pcWindowGuard(tab);
 const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReplyFilter250,args:['inspect']});
 if(r?.[0]?.result?.state!=='selected')throw Error('미답변 필터 선택 상태 미확인');
}

function ksReplyLocate245(ids,mode){
 if(location.origin!=='https://self.baemin.com'||location.pathname.replace(/\/$/,'')!=='/shops/14900649/reviews')throw Error('REVIEW_ORIGIN');
 const body=document.body,t=body?.innerText||'';
 if(!body||document.querySelector('input[type=password]')||/비정상\s*동작|접속이 제한|이용이 제한|과도한 요청|Access Denied|Too Many Requests|Forbidden|10057/i.test(t))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const idsOf=s=>[...new Set([...String(s||'').matchAll(/리뷰번호\s*[:：]?\s*(\d{8,})(?!\d)/g)].map(x=>x[1]))];
 const marks=idsOf(t),wanted=new Set(ids),visibleTargets=marks.filter(id=>wanted.has(id));
 const buttonOK=b=>!b.disabled&&b.getClientRects().length>0&&/^사장님\s*댓글\s*(등록|작성)하기$/.test((b.textContent||'').trim());
 const buttons=[...document.querySelectorAll('button')].filter(buttonOK),hits=[];
 if(visibleTargets.length)for(const b of buttons){
  for(let p=b.parentElement,k=1;p&&p!==body&&k<=16;p=p.parentElement,k++){
   const cardIds=idsOf(p.innerText);
   if(!cardIds.length)continue;
   if(cardIds.length!==1||!wanted.has(cardIds[0]))break;
   const own=[...p.querySelectorAll('button')].filter(buttonOK);
   if(own.length===1&&own[0]===b)hits.push({id:cardIds[0],b});
   break;
  }
 }
 const root=document.scrollingElement,counts=new Map();
 const addAncestors=node=>{for(let p=node?.parentElement;p&&p!==body;p=p.parentElement){
  if(p.clientHeight>150&&p.scrollHeight>p.clientHeight+5&&/auto|scroll/.test(getComputedStyle(p).overflowY)&&p.getClientRects().length)counts.set(p,(counts.get(p)||0)+1);
 }};
 for(const b of buttons.slice(0,12))addAncestors(b);
 if(!counts.size&&marks.length){const walker=document.createTreeWalker(body,NodeFilter.SHOW_TEXT);let n,found=0;while((n=walker.nextNode())&&found<12){if(/리뷰번호|\d{8,}/.test(n.textContent||'')){addAncestors(n);found++;}}}
 const scroll=[...counts].sort((a,b)=>b[1]-a[1]||b[0].clientHeight-a[0].clientHeight)[0]?.[0]||root;
 const info={markers:marks.length,signature:marks.join(','),unanswered:buttons.length,targetVisible:visibleTargets.length,target:scroll===root?'root':'reviews',visibility:document.visibilityState};
 if(hits.some((h,i)=>hits.findIndex(z=>z.id===h.id)!==i))return {...info,found:false,ambiguous:true};
 if(hits.length){hits[0].b.scrollIntoView({block:'center',behavior:'instant'});return {...info,found:true,id:hits[0].id};}
 if(!scroll)throw Error('REVIEW_SCROLL_UNAVAILABLE');
 if(mode==='reset')scroll.scrollTop=0;
 else if(mode==='advance'){const next=Math.min(Math.max(0,scroll.scrollHeight-scroll.clientHeight),scroll.scrollTop+Math.max(200,Math.floor(scroll.clientHeight*.85)));if(Math.abs(next-scroll.scrollTop)>1)scroll.scrollTop=next;}
 return {...info,found:false,top:scroll.scrollTop,height:scroll.scrollHeight,client:scroll.clientHeight};
}
async function ksReplySeek245(tab,ids,expires,first){
 const deadline=Math.min(Date.now()+180000,Date.parse(expires)-5000);
 let old=null,unchangedSince=0,last=null;
 for(let n=0;Date.now()<deadline&&n<80;n++){
  await ksReplyCheckFilter250(tab);
  const g=await chrome.tabs.sendMessage(tab.id,{type:'reviewGuard'});if(g?.ok!==true)throw Error('REVIEW_GUARD');
  const mode=n===0?(first?'reset':'inspect'):'advance';
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksReplyLocate245,args:[ids,mode]});
  const x=r?.[0]?.result;if(!x)throw Error('REVIEW_LOCATE_UNVERIFIED');last=x;
  if(x.found){if(!ids.includes(x.id))throw Error('REVIEW_ID_MISMATCH');return {found:true,id:x.id};}
  if(x.ambiguous)return {found:false,detail:'중복 대상 카드'};
  const same=old&&Math.abs(x.top-old.top)<2&&x.height===old.height&&x.signature===old.signature&&x.unanswered===old.unanswered;
  unchangedSince=same?(unchangedSince||Date.now()):0;old=x;
  if(unchangedSince&&Date.now()-unchangedSince>=30000)break;
  await ksDelay(Math.min(2500,Math.max(0,deadline-Date.now())));
 }
 return {found:false,detail:'리뷰 '+(last?.markers??0)+'건 · 미답변 '+(last?.unanswered??0)+'개 · 대상 '+(last?.targetVisible??0)+'건 · '+(last?.target||'unknown')+' · '+(last?.visibility||'unknown')+' · 30초 로딩 확인'};
}
async function ksReplyBatch245(tab,job){
 const verified=[],skipped=[],remaining=[...job.items];let clicked=0,phase='DONE',error='',uncertain=false,first=true;
 while(remaining.length){
  if(Date.parse(job.expires_at)<=Date.now()+5000){phase='EXPIRED_BEFORE_CLICK';skipped.push(...remaining.map(x=>x.id));break;}
  let item;
  try{
   const located=await ksReplySeek245(tab,remaining.map(x=>x.id),job.expires_at,first);first=false;
   if(!located.found){skipped.push(...remaining.map(x=>x.id));phase='LOCATE_REVIEW';error='대상 리뷰 카드 미확인 · '+located.detail;break;}
   const i=remaining.findIndex(x=>x.id===located.id);if(i<0)throw Error('REVIEW_ID_MISMATCH');item=remaining.splice(i,1)[0];
  }catch(e){phase='LOCATE_GUARD';error=String(e?.message||'REVIEW_GUARD');skipped.push(...remaining.map(x=>x.id));break;}
  if(Date.parse(job.expires_at)<=Date.now()+1000){phase='EXPIRED_BEFORE_CLICK';skipped.push(item.id,...remaining.map(x=>x.id));break;}
  try{
   await ksReplyCheckFilter250(tab);
   const r=await chrome.tabs.sendMessage(tab.id,{type:'KS_STORE_APPROVED_REGISTER',items:[item],expires_at:job.expires_at});
   if(!r||!Array.isArray(r.verified)||r.verified.length>1||r.verified.some(x=>x.id!==item.id))throw Error('등록 확인 응답 없음');
   if(r.verified.length===1&&r.clicked===1){verified.push(r.verified[0]);clicked++;continue;}
   if(r.verified.length===0&&r.clicked===0&&r.phase==='LOCATE_REVIEW'&&r.error==='대상 리뷰 카드 또는 입력 버튼 미확인'){skipped.push(item.id);phase='CONTENT_LOCATE_REVIEW';error='화면 대상 확인 완료 · 기존 등록 모듈에서 '+r.error;continue;}
   if(Number.isInteger(r.clicked))clicked+=r.clicked;uncertain=true;phase=String(r.phase||'UNCONFIRMED');error=String(r.error||'등록 결과 확인 필요');break;
  }catch(e){uncertain=true;phase='UNCONFIRMED';error=String(e?.message||'등록 확인 응답 없음');break;}
 }return {verified,clicked,phase,error,safe_partial:!uncertain&&verified.length<job.items.length&&clicked===verified.length,skipped_ids:skipped};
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

async function ksMobileRun(dash,cfg,job){let source,submitted=false;let state='failed',result={code:'NOT_STARTED',count:0};try{
 ksValidateJob(job);await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});const url=KS_MOBILE_ROUTES[job.platform];await ksPortalPreflight(url);source=await pcWindow(url);await pcWaitPage(source,url);
 const guard=job.platform==='baemin'?'reviewGuard':'cpReviewGuard';let ready=false;for(let i=0;i<30;i++){await pcWindowGuard(source);try{const r=await chrome.tabs.sendMessage(source.id,{type:guard});if(r?.ok!==true)throw Error('리뷰 로그인 또는 접근 상태 확인 필요');if(job.platform==='baemin'||r.ready){ready=true;break;}}catch(e){if(!ksReviewNoReceiver(e))throw e;}await ksDelay(500);}if(!ready)throw Error('리뷰 수신기 준비 실패');
 if(job.platform==='baemin')await ksReplyApplyFilter250(source,job.expires_at);
 // Re-read approval immediately before submitting; never resubmit a running job after loss of response.
 if(!(await chrome.storage.local.get(KS_MOBILE_ENABLE))[KS_MOBILE_ENABLE])throw Error('모바일 등록 사용 중지');await ksStoreCall(dash,'verifyReviewJob',{device:cfg.device,job});await pcWindowGuard(source);submitted=true;const response=job.platform==='baemin'?await ksReplyBatch245(source,job):await chrome.tabs.sendMessage(source.id,{type:'KS_STORE_APPROVED_REGISTER',items:job.items,expires_at:job.expires_at});
 if(!response||!Array.isArray(response.verified)||response.verified.length>job.items.length||new Set(response.verified.map(x=>x.id)).size!==response.verified.length)throw Error('등록 확인 응답 없음');
 const count=await ksStoreCall(dash,'reviewResult',{device:cfg.device,job,verified:response.verified});if(count!==response.verified.length)throw Error('답글 저장 검증 실패');
 const safe=job.platform==='baemin'&&response.safe_partial===true&&response.clicked===count;state=count===job.items.length?'done':safe?'failed':'uncertain';result={code:state==='done'?'REPLIES_DB_VERIFIED':safe?'PARTIAL_PRE_SUBMIT_VERIFIED':'PARTIAL_OR_UNCONFIRMED_DO_NOT_RETRY',count,requested:job.items.length,verified_ids:response.verified.map(x=>x.id),...(typeof response.phase==='string'?{phase:response.phase.slice(0,60)}:{}),...(Number.isInteger(response.clicked)?{clicked:response.clicked}:{}),...(typeof response.error==='string'?{error:response.error.slice(0,180)}:{})};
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
