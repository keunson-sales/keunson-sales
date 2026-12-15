/* Owner-enabled review reads. Ordinary minimized Chrome windows only. No login automation,
 * access-limit bypass, automatic replies, or deletion of existing reply state. */
'use strict';
const KS_REVIEW_CONFIG='ks_store_reviews_config_v206',KS_REVIEW_STATE='ks_store_reviews_state_v206',KS_REVIEW_PERIOD=600000;
const KS_BAEMIN_AUTO_REVIEW_DAYS236=2;
const KS_REVIEW_URL={baemin:'https://self.baemin.com/shops/14900649/reviews',coupang:'https://store.coupangeats.com/merchant/management/reviews',yogiyo:'https://ceo.yogiyo.co.kr/reviews'};
async function ksYogiyoAccess(tab=null){
 const origin='https://ceo.yogiyo.co.kr';
 if(!await chrome.permissions.contains({origins:[origin+'/*']}))throw Error('YOGIYO_HOST_PERMISSION · 크롬 확장프로그램 사이트 액세스에서 ceo.yogiyo.co.kr 허용 필요');
 if(tab){const t=await chrome.tabs.get(tab.id);let u;try{u=new URL(t.url||'about:blank');}catch{throw Error('YOGIYO_PAGE_UNKNOWN');}
  if(u.origin!==origin||!/^\/reviews\/?$/.test(u.pathname))throw Error('YOGIYO_PAGE_REDIRECT · '+(u.protocol==='https:'?u.hostname:'브라우저 페이지')+' · 로그인/리뷰 주소 확인');}
}
async function ksYogiyoPermissionError(e,tab=null){
 if(!/Cannot access contents|host permission|not allowed to access|Cannot access a chrome/i.test(String(e?.message||e)))throw e;
 await ksYogiyoAccess(tab);throw Error('YOGIYO_INJECTION_DENIED · ceo.yogiyo.co.kr 사이트 액세스 및 크롬 프로필 권한 확인');
}

// Owner-scoped DB inventory. Only IDs and dates are transferred to the worker.
async function ksCpReviewKnown249(){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db)throw Error('MANAGEMENT_NOT_READY');
 const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)throw Error('LOGIN_REQUIRED');
 const own=await db.rpc('store_owner_id');if(own.error||own.data!==uid)throw Error('OWNER_REQUIRED');
 const cutoff=new Date(Date.now()-8*86400000).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
 const r=await db.from('store_coupang_reviews').select('review_key,review_date').eq('user_id',uid).gte('review_date',cutoff).limit(1000);
 if(r.error||!Array.isArray(r.data)||r.data.length>=1000)throw Error('REVIEW_DB_INVENTORY_UNVERIFIED');
 const rows=r.data;if(rows.some(x=>!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(x.review_key)||!/^\d{4}-\d{2}-\d{2}$/.test(x.review_date)))throw Error('REVIEW_DB_INVENTORY_UNVERIFIED');
 return rows;
}
// DOM only, based on the existing Coupang row parser and date/pagination controls.
// No API calls, hidden data, synthetic response, page reload, or reply registration.
function ksCpReviewPage249(action,expected=null){
 const txt=e=>e?.textContent?.trim()||'',body=document.body,t=body?.innerText||'';
 if(location.origin!=='https://store.coupangeats.com'||location.pathname.replace(/\/$/,'')!=='/merchant/management/reviews')throw Error('REVIEW_ORIGIN');
 if(!body||document.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 if(!/\b1008661\b/.test(t))throw Error('REVIEW_STORE_UNVERIFIED');
 const visible=b=>!!(b&&!b.disabled&&b.getAttribute('aria-disabled')!=='true'&&!b.classList.contains('hide-btn')&&b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden');
 const rows=()=>[...document.querySelectorAll('tr')].filter(r=>r.querySelector('td .eqn7l9b4'));
 const active=()=>Number(txt(document.querySelector('.merchant-pagination button.active')));
 function range(){
  const a=Number(document.querySelector('input[name="startDate"]')?.value),b=Number(document.querySelector('input[name="endDate"]')?.value);
  if(!Number.isFinite(a)||!Number.isFinite(b)||a<=0||b<=0||b-a<5*86400000||b-a>8*86400000)throw Error('REVIEW_DATE_RANGE_UNVERIFIED');
  const day=x=>new Date(x).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  const start=day(a),end=day(b),today=day(Date.now()),tomorrow=day(Date.now()+86400000);
  if(![today,tomorrow].includes(end)||start>=today)throw Error('REVIEW_DATE_RANGE_UNVERIFIED');
  return {a,b,start,end,today};
 }
 function parse(r,list){
  const [left,right]=r.querySelectorAll(':scope > td');if(!left||!right)throw Error('REVIEW_ROW_UNVERIFIED');
  const fields={};right.querySelectorAll('.eqn7l9b4 li').forEach(li=>fields[txt(li.querySelector('strong'))]=txt(li.querySelector('p')));
  const order=fields['주문번호']?.match(/^([A-Z0-9]+)\s*[ㆍ·]/i)?.[1],orderDate=fields['주문번호']?.match(/\d{4}-\d{2}-\d{2}/)?.[0],date=txt(left.querySelector('.eqn7l9b8')),nickname=txt(left.querySelector('b')),stars=left.querySelectorAll('svg path[fill="#FFC400" i]').length;
  if(!order||!orderDate||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!nickname||stars<1||stars>5)throw Error('REVIEW_ROW_UNVERIFIED');
  const canReply=[...right.querySelectorAll('button')].some(b=>visible(b)&&txt(b)==='사장님 댓글 등록하기');
  const next=r.nextElementSibling,replyCandidate=next&&!list.includes(next)&&/사장님/.test(txt(next))?txt(next):null;
  return {platform:'coupang',store_id:'1008661',review_key:'1008661:'+orderDate+':'+order+':'+date,order_number:order,order_date:orderDate,review_date:date,nickname,order_count:Number(txt(left.querySelectorAll('b')[1]).match(/\d+/)?.[0])||null,rating:stars,review_text:txt(right.querySelector('.eqn7l9b5')),menu:fields['주문메뉴'],delivery_type:fields['수령방식'],image_urls:[...right.querySelectorAll('.eqn7l9b3 img')].map(i=>i.src),reply_available:canReply,reply_candidate:replyCandidate,reply_status:canReply?'unanswered':replyCandidate?'candidate':'unknown'};
 }
 if(action==='open'){
  const trigger=document.querySelector('input[name="startDate"]')?.parentElement?.querySelector('div');
  if(!visible(trigger))throw Error('REVIEW_DATE_CONTROL_UNVERIFIED');trigger.click();return true;
 }
 if(action==='choose'){
  const options=[...document.querySelectorAll('button,li,div,span')].filter(x=>visible(x)&&['최근 1주일','최근 1주','1주일'].includes(txt(x))&&!Array.from(x.children).some(c=>txt(c)===txt(x)));
  if(options.length!==1)throw Error('REVIEW_DATE_OPTION_UNVERIFIED');options[0].click();return true;
 }
 if(action==='query'){
  const dates=range(),q=[...document.querySelectorAll('button')].filter(x=>visible(x)&&txt(x)==='조회');if(q.length!==1)throw Error('REVIEW_QUERY_UNVERIFIED');q[0].click();return dates;
 }
 const dates=range();if(!expected||dates.a!==expected.a||dates.b!==expected.b)throw Error('REVIEW_DATE_CHANGED');
 const p=active(),list=rows(),nav=[...document.querySelectorAll('.merchant-pagination button')];
 if(!Number.isInteger(p)||p<1||!list.length||!nav.length)return {ready:false};
 const result=list.map(r=>parse(r,list));
 if(result.some(x=>x.review_date<dates.start||x.review_date>dates.today)||new Set(result.map(x=>x.review_key)).size!==result.length)throw Error('REVIEW_PAGE_UNVERIFIED');
 const sig=result.map(x=>x.review_key).join('|'),numbered=nav.filter(b=>visible(b)&&/^\d+$/.test(txt(b))),higher=numbered.some(b=>Number(txt(b))>p);
 const direct=nav.filter(b=>visible(b)&&txt(b)===String(p+1)),arrows=nav.filter(b=>b.classList.contains('next-btn')),enabledArrows=arrows.filter(visible);
 if(direct.length>1||enabledArrows.length>1)throw Error('REVIEW_NEXT_AMBIGUOUS');
 const next=direct[0]||enabledArrows[0],last=!next&&!higher&&arrows.length===1&&!visible(arrows[0]);
 if(action==='next'){
  if(expected.page!==p||expected.signature!==sig||!next)throw Error('REVIEW_NEXT_UNVERIFIED');
  next.scrollIntoView({block:'center'});next.click();return true;
 }
 if(action!=='inspect')throw Error('REVIEW_ACTION_UNVERIFIED');
 return {ready:true,page:p,signature:sig,rows:result,hasNext:!!next,last};
}
// A known overlap is only a verified incremental boundary, never proof of seven-day coverage.
function ksCpReviewDecision249(state,rows,known,latest,manual,last){
 let sorted=state.sorted!==false,prev=state.previous||null,unknown=state.unknown||0;
 const pageKeys=new Set();
 for(const r of rows){
  if(prev&&r.review_date>prev)sorted=false;prev=r.review_date;
  if(r.reply_status==='unknown')unknown++;
  if(state.seen.has(r.review_key)||pageKeys.has(r.review_key))throw Error('REVIEW_PAGE_DUPLICATE');
  pageKeys.add(r.review_key);
 }
 const allKnown=rows.length>0&&rows.every(r=>known.has(r.review_key)&&r.reply_status!=='unknown');
 const streak=allKnown?(state.streak||0)+1:0;
 for(const k of pageKeys)state.seen.add(k);
 Object.assign(state,{sorted,previous:prev,unknown,streak});
 if(last)return {complete:unknown===0,reason:unknown?'UNKNOWN_ROWS':'LAST_PAGE'};
 if(!manual&&sorted&&unknown===0&&streak>=2&&latest&&prev<latest)return {complete:true,reason:'KNOWN_OVERLAP'};
 return null;
}
async function ksCpReviewScan249(tab,dash,manual){
 const known=new Set();let latest=null;
 if(!manual){const a=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksCpReviewKnown249});const rows=a?.[0]?.result;if(!Array.isArray(rows))throw Error('REVIEW_DB_INVENTORY_UNVERIFIED');for(const x of rows){known.add(x.review_key);if(!latest||x.review_date>latest)latest=x.review_date;}}
 const call=async(action,expected=null)=>{
  await pcWindowGuard(tab);
  const g=await chrome.tabs.sendMessage(tab.id,{type:'cpReviewGuard'});if(g?.ok!==true)throw Error('쿠팡 리뷰 접근 또는 로그인 확인 필요');
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksCpReviewPage249,args:[action,expected]});
  if(r?.length!==1||r[0].result===undefined)throw Error('REVIEW_PAGE_UNVERIFIED');return r[0].result;
 };
 const waitPage=async(dates,page,prior)=>{
  const end=Date.now()+45000;let prev=null;
  while(Date.now()<end){const x=await call('inspect',dates);if(x?.ready&&x.page===page&&x.signature!==prior){
    if(prev===x.signature)return x;prev=x.signature;
   }else prev=null;
   await ksDelay(1500);
  }throw Error('REVIEW_PAGE_LOAD_TIMEOUT');
 };
 const started=Date.now(),limit=manual?100:15,timeLimit=manual?240000:150000;
 await call('open');await ksDelay(700);await call('choose');await ksDelay(600);const dates=await call('query');await ksDelay(2500);
 let current=await waitPage(dates,1,null),pages=0,decision=null;
 const state={seen:new Set(),sorted:true,unknown:0,streak:0,previous:null},out=[];
 while(current){
  if(out.length+current.rows.length>1000){decision={complete:false,reason:'ROW_LIMIT'};break;}
  pages++;decision=ksCpReviewDecision249(state,current.rows,known,latest,manual,current.last);out.push(...current.rows);
  if(decision)break;
  if(!current.hasNext){decision={complete:false,reason:'END_UNVERIFIED'};break;}
  if(pages>=limit){decision={complete:false,reason:'PAGE_LIMIT'};break;}
  if(Date.now()-started>=timeLimit){decision={complete:false,reason:'TIME_LIMIT'};break;}
  await call('next',{...dates,page:current.page,signature:current.signature});
  current=await waitPage(dates,current.page+1,current.signature);
 }
 if(!pages||!decision)throw Error('REVIEW_COVERAGE_UNVERIFIED');
 return {rows:out,coverage:{schema:2,scope:manual?'recent_7_days':'new_reviews',pages,complete:decision.complete,reason:decision.reason,known:out.filter(r=>known.has(r.review_key)).length,new_count:manual?null:out.filter(r=>!known.has(r.review_key)&&r.reply_status!=='unknown').length,unknown:state.unknown,sorted:state.sorted}};
}
function ksCpCoverage249(v,manual){
 const scope=manual?'recent_7_days':'new_reviews',reasons=['LAST_PAGE','KNOWN_OVERLAP','UNKNOWN_ROWS','PAGE_LIMIT','TIME_LIMIT','ROW_LIMIT','END_UNVERIFIED'];
 return v?.schema===2&&v.scope===scope&&Number.isInteger(v.pages)&&v.pages>=1&&v.pages<=(manual?100:15)&&typeof v.complete==='boolean'&&Number.isInteger(v.unknown)&&v.unknown>=0&&reasons.includes(v.reason)&&v.complete===(v.unknown===0&&(v.reason==='LAST_PAGE'||(!manual&&v.reason==='KNOWN_OVERLAP'&&v.sorted===true)));
}

async function ksAutoReviewRead(p,explicitSync=false,dash=null){const url=KS_REVIEW_URL[p];if(!url)throw Error('지원하지 않는 플랫폼');if(p==='yogiyo')await ksYogiyoAccess();try{await ksPortalPreflight(url);}catch(e){if(p==='yogiyo')await ksYogiyoPermissionError(e);throw e;}if(p==='baemin'){const r=await globalThis.ksBaeminCollectRecent(explicitSync?7:KS_BAEMIN_AUTO_REVIEW_DAYS236,null,!explicitSync);if(!Array.isArray(r?.reviews))throw Error('배민 수집 응답 확인 필요');return explicitSync?{rows:r.reviews,explicitUnanswered:r.explicitUnanswered||[],coverage:{days:r.days,unknown:r.unknown,cutoff:r.cutoff,reason:r.reason,reached:r.reached,windowMode:r.windowMode,scrollMode:r.scrollMode,diagnostics:r.diagnostics}}:r.reviews;}
 let t;try{t=await pcWindow(url);try{await pcWaitPage(t,url);}catch(e){if(p==='yogiyo'&&e?.message==='PORTAL_RESTRICTED'){let u;try{u=new URL((await chrome.tabs.get(t.id)).url||'about:blank');}catch{}const code=!u?'주소 확인 불가':/login|signin|auth/i.test(u.pathname)?'로그인 화면 이동':u.origin!==new URL(url).origin?'다른 사이트로 이동':'리뷰 주소와 다른 경로로 이동';throw Error('PORTAL_RESTRICTED · '+code+' · 정상 접속 직접 확인 필요');}throw e;}if(p==='yogiyo')await ksYogiyoAccess(t);let ready=false;for(let i=0;i<30;i++){await pcWindowGuard(t);const a=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksPortalScreen,args:[false]});if(a?.[0]?.result?.ok!==true)throw Error('로그인 또는 접근 제한 확인 필요');if(p==='coupang'){try{const r=await chrome.tabs.sendMessage(t.id,{type:'cpReviewGuard'});if(!r?.ok)throw Error(r?.error||'쿠팡 상태 확인 필요');if(r.ready){ready=true;break;}}catch(e){if(!ksReviewNoReceiver(e))throw e;}}else{const q=await chrome.scripting.executeScript({target:{tabId:t.id},func:()=>!!document.getElementById('ks-yg-pilot')});if(q?.[0]?.result===true){ready=true;break;}}await ksDelay(500);}if(!ready)throw Error('리뷰 화면 준비 실패');await pcWindowGuard(t);if(p==='coupang')return await ksCpReviewScan249(t,dash,explicitSync);const r=await chrome.tabs.sendMessage(t.id,{type:'KS_STORE_AUTO_REVIEW_READ'});if(r?.ok!==true||!Array.isArray(r.reviews))throw Error(r?.error||'리뷰 수집 실패');return p==='coupang'?{rows:r.reviews,coverage:r.coverage}:r.reviews;}catch(e){if(p==='yogiyo')await ksYogiyoPermissionError(e,t);throw e;}finally{if(t?.windowId!=null)try{await chrome.windows.remove(t.windowId);}catch{}}}
// Runs only in the logged-in management page. Never transports session tokens out of the page.
async function ksAutoReviewSave(input){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('경영관리 주소 불일치');const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db)throw Error('경영관리 준비 필요');const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)throw Error('관리자 로그인 필요');const read=async q=>{const r=await q;if(r.error)throw Error(r.error.message);return r.data;};if(await read(db.rpc('store_owner_id'))!==uid)throw Error('관리자 권한 확인 필요');
 const {platform:p,rows}=input;const explicit=input.explicitSync===true;const explicitIds=new Set(explicit&&Array.isArray(input.explicitUnanswered)?input.explicitUnanswered:[]);let removed=0;if(!['baemin','coupang','yogiyo'].includes(p)||!Array.isArray(rows)||rows.length>1000)throw Error('수집 형식 확인 필요');const b=p==='baemin',c=p==='coupang',table=b?'store_baemin_reviews':c?'store_coupang_reviews':'store_yogiyo_reviews',id=c?'review_key':'review_id';const mapped=new Map(),validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(x)&&Number.isFinite(Date.parse(x));
 for(const r of rows){let x;if(b){if(String(r.shopNumber)!=='14900649'||!/^\d{5,30}$/.test(String(r.id))||!validDate(r.createdAt)||!Array.isArray(r.comments)||typeof r.contents!=='string')throw Error('배민 리뷰 형식 확인 필요');const photos=(r.images||[]).filter(x=>x.displayStatus==='DISPLAY'&&typeof x.imageUrl==='string'&&/^https:\/\//i.test(x.imageUrl)).sort((a,b)=>(a.sequence||0)-(b.sequence||0)).map(x=>x.imageUrl);x={review_id:String(r.id),nickname:String(r.memberNickname||'').slice(0,200),rating:r.rating,contents:r.contents,created_at_text:r.createdAt,answered:r.comments.length>0,image_urls:photos};if(!r.comments.length)x.reply_original=null;else if(r.comments.some(c=>typeof c.contents==='string'&&c.contents.trim()))x.reply_original=r.comments.map(c=>c.contents||'').filter(Boolean).join('\n\n');if(Number.isInteger(r.orderCount)&&r.orderCount>0)x.order_count=r.orderCount;
 }else if(c){if(r.store_id!=='1008661'||!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(r.review_key)||!validDate(r.review_date)||!['candidate','unanswered','unknown'].includes(r.reply_status))throw Error('쿠팡 리뷰 형식 확인 필요');if(r.reply_status==='unknown')continue;x={review_key:r.review_key,review_date:r.review_date,nickname:r.nickname,rating:r.rating,review_text:r.review_text||'',order_number:r.order_number,reply_status:r.reply_status,reply_candidate:r.reply_candidate??null,source_data:r};
 }else{if(r.platform!=='yogiyo'||!/^\d{5,20}$/.test(String(r.id))||!validDate(r.review_date)||!['answered','unanswered'].includes(r.reply_status)||r.warnings?.length)throw Error('요기요 리뷰 형식 확인 필요');x={review_id:String(r.id),review_date:r.review_date,nickname:r.nickname,rating:r.rating,review_text:r.review_text||'',menu:r.menu||'',photo_count:r.photo_count||0,reply_status:r.reply_status,reply_text:r.reply_text||'',reply_date:r.reply_date||null,warnings:[]};}
 if(!Number.isInteger(x.rating)||x.rating<1||x.rating>5)throw Error('별점 확인 필요');mapped.set(x[id],x);}
 let added=0,updated=0,unchanged=0;const keys=[...mapped.keys()];const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v??null;const stable=v=>JSON.stringify(canon(v));for(let i=0;i<keys.length;i+=100){const batch=keys.slice(i,i+100),fields=[...new Set(batch.flatMap(k=>Object.keys(mapped.get(k))))].concat('updated_at');const old=await read(db.from(table).select([...new Set(fields)].join(',')).eq('user_id',uid).in(id,batch));const prior=new Map((old||[]).map(x=>[x[id],x]));const inserts=[];for(const k of batch){const x=mapped.get(k),r=prior.get(k);if(!r){inserts.push({...x,user_id:uid});continue;}
 // A recent automatic read may never undo an existing posted reply; full explicit sync is separate.
 if(b&&r.answered&&!x.answered){if(explicit&&explicitIds.has(k)&&x.reply_original===null){x.reply_approved=false;removed++;}else{delete x.answered;delete x.reply_original;}}if(!b&&(r.reply_status==='answered'||r.reply_status==='candidate')&&x.reply_status==='unanswered'){if(explicit&&c&&x.source_data?.reply_available===true&&!String(x.reply_candidate||'').trim()){x.reply_approved=false;removed++;}else{delete x.reply_status;delete x.reply_candidate;delete x.reply_text;delete x.reply_date;if(c)delete x.source_data;}}
 const patch={};for(const [key,value] of Object.entries(x))if(key!==id&&stable(value)!==stable(r[key]))patch[key]=value;if(!Object.keys(patch).length){unchanged++;continue;}let q=db.from(table).update({...patch,updated_at:new Date().toISOString()}).eq('user_id',uid).eq(id,k);q=r.updated_at?q.eq('updated_at',r.updated_at):q.is('updated_at',null);const saved=await read(q.select(id).maybeSingle());if(!saved)throw Error('리뷰가 동시에 변경됨: 저장 검증 필요');updated++;}
 if(inserts.length){const saved=await read(db.from(table).insert(inserts).select(id));if(saved?.length!==inserts.length||inserts.some(x=>!saved.some(z=>z[id]===x[id])))throw Error('신규 리뷰 저장 검증 실패');added+=saved.length;}}
 if(added+updated)window.ksReviewPage57?.expire();return {ok:true,count:mapped.size,added,updated,unchanged,unknown:rows.length-mapped.size,removed};
}
async function ksReviewTick(dash,cfg){const enabled=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{},states=(await chrome.storage.local.get(KS_REVIEW_STATE))[KS_REVIEW_STATE]||{};const due=['baemin','coupang','yogiyo'].filter(p=>enabled[p]===true&&(states[p]?.code==='RUNNING'||Date.now()-(states[p]?.at||0)>=KS_REVIEW_PERIOD)).sort((a,b)=>(states[a]?.at||0)-(states[b]?.at||0));if(!due.length)return false;const p=due[0],at=Date.now();try{if(states[p]?.code==='RUNNING')throw Error('이전 작업 결과 미확인');states[p]={at,code:'RUNNING'};await chrome.storage.local.set({[KS_REVIEW_STATE]:states});const readResult=await ksAutoReviewRead(p,false,dash);const rows=Array.isArray(readResult)?readResult:readResult?.rows;const coverage=p==='coupang'&&!Array.isArray(readResult)?readResult?.coverage:null;if(!Array.isArray(rows))throw Error('리뷰 수집 형식 확인 필요');if(p==='coupang'&&!ksCpCoverage249(coverage,false))throw Error('쿠팡 수집 범위 확인 필요');const current=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};if(current[p]!==true)throw Error('자동수집 중지됨');const result=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksAutoReviewSave,args:[{platform:p,rows}]});const v=result?.[0]?.result;if(!v?.ok||v.added+v.updated+v.unchanged!==v.count)throw Error('서버 저장 확인 실패');states[p]={at,finished_at:Date.now(),code:coverage?.complete===false||v.unknown>0&&p==='coupang'?'DB_VERIFIED_PARTIAL':'DB_VERIFIED',...v,...(coverage?{coverage}: {})};}catch(e){states[p]={at,code:'PAUSED',error:String(e?.message||'확인 필요').slice(0,300)};const fresh=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};await chrome.storage.local.set({[KS_REVIEW_CONFIG]:{...fresh,[p]:false}});}await chrome.storage.local.set({[KS_REVIEW_STATE]:states});return true;}

// Explicit owner request; uses the same normal portal session and minimized windows.
async function ksRunReviewSync(dash,platform){
 const enabled=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};
 if(!['baemin','coupang'].includes(platform)||enabled[platform]!==true)throw Error('REVIEW_SYNC_DISABLED');
 if(globalThis.ksBaeminReviewBusy?.()||ksCpStarting||await ksCpRead()||(await chrome.storage.session.get('bulk')).bulk?.active)throw Error('REVIEW_SYNC_BUSY');
 const states=(await chrome.storage.local.get(KS_REVIEW_STATE))[KS_REVIEW_STATE]||{},at=Date.now();
 try{
 const read=await ksAutoReviewRead(platform,true,dash),rows=read?.rows;if(!Array.isArray(rows))throw Error('REVIEW_SYNC_READ_FAILED');
 if(platform==='coupang'&&!ksCpCoverage249(read.coverage,true))throw Error('REVIEW_SYNC_COVERAGE');
 if(platform==='baemin'){const res=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksBaeminExpected234,args:[read.coverage.cutoff]});const expected=res?.[0]?.result;if(!Array.isArray(expected))throw Error('REVIEW_SYNC_COVERAGE');read.coverage=ksReviewCoverage234(expected,rows,read.coverage);}
 const fresh=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};if(fresh[platform]!==true)throw Error('REVIEW_SYNC_DISABLED');
 const raw=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksAutoReviewSave,args:[{platform,rows,explicitSync:true,explicitUnanswered:read.explicitUnanswered||[]}]});
 const v=raw?.[0]?.result;if(!v?.ok||v.added+v.updated+v.unchanged!==v.count)throw Error('REVIEW_SYNC_SAVE_FAILED');
 const code=read.coverage?.complete===false||platform==='coupang'&&v.unknown>0?'REVIEW_SYNC_PARTIAL':'REVIEW_SYNC_VERIFIED';
 states[platform]={at,finished_at:Date.now(),code:code==='REVIEW_SYNC_PARTIAL'?'DB_VERIFIED_PARTIAL':'DB_VERIFIED',...v,...(read.coverage?{coverage:read.coverage}:{})};await chrome.storage.local.set({[KS_REVIEW_STATE]:states});
 return {code,platform,count:v.count,added:v.added,updated:v.updated,unchanged:v.unchanged,removed:v.removed,scope:'observed_recent_7_days',coverage:read.coverage};
 }catch(e){states[platform]={at,code:'PAUSED',error:String(e?.message||'확인 필요').slice(0,300)};const fresh=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};await chrome.storage.local.set({[KS_REVIEW_CONFIG]:{...fresh,[platform]:false},[KS_REVIEW_STATE]:states});throw e;}
}

// Compare actual observed IDs with the existing recent review inventory. No absence-based changes.
async function ksBaeminExpected234(cutoff){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname)||!/^\d{4}-\d{2}-\d{2}$/.test(cutoff||''))throw Error('REVIEW_SYNC_COVERAGE');
 const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db)throw Error('MANAGEMENT_NOT_READY');const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)throw Error('LOGIN_REQUIRED');
 const r=await db.from('store_baemin_reviews').select('review_id').eq('user_id',uid).gte('created_at_text',cutoff).limit(1000);if(r.error||!Array.isArray(r.data)||r.data.length===1000)throw Error('REVIEW_SYNC_COVERAGE');return r.data.map(x=>String(x.review_id));
}
function ksReviewCoverage234(expected,rows,coverage){const ids=new Set(rows.map(x=>String(x.id))),known=new Set(expected);const missing=[...known].filter(id=>!ids.has(id)).length;return {...coverage,expected:known.size,observed:ids.size,missing,complete:coverage.reached===true&&coverage.unknown===0&&missing===0};}
