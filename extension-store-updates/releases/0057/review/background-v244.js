(()=>{
// V1.5.8: latest collection only, using Korea calendar dates. Full collection is unchanged.
function latestDate(value){
 const m=String(value||'').match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
 if(!m)return null;
 const y=Number(m[1]),mo=Number(m[2]),d=Number(m[3]),v=new Date(Date.UTC(y,mo-1,d));
 if(v.getUTCFullYear()!==y||v.getUTCMonth()!==mo-1||v.getUTCDate()!==d)return null;
 return v.toISOString().slice(0,10);
}
function latestCutoff(now=new Date(),days=7){
 const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
 return new Date(Date.parse(day+'T00:00:00Z')-(days-1)*86400000).toISOString().slice(0,10);
}
function latestState(now=new Date(),days=7){
 return {tab:null,rows:new Map(),seen:new Set(),cutoff:latestCutoff(now,days),days,ui:new Map(),captures:0,lastDate:null,descending:true,hasDescending:false,invalid:false,reached:false};
}
function latestCapture(state,items){
 const fresh=[];
 for(const r of items){
  if(String(r.shopNumber)!=='14900649'||!/^\d+$/.test(String(r.id)))continue;
  const id=String(r.id),date=latestDate(r.createdAt);
  if(!date){state.invalid=true;state.descending=false;}
  // Keep unparseable dates rather than silently discarding potentially recent reviews.
  if(!date||date>=state.cutoff)state.rows.set(id,r);else state.rows.delete(id);
  if(!state.seen.has(id)){state.seen.add(id);fresh.push(date);}
 }
 if(fresh.length){
  for(const date of fresh){
   if(!date)continue;
   if(state.lastDate){if(date>state.lastDate)state.descending=false;if(date<state.lastDate)state.hasDescending=true;}
   state.lastDate=date;
  }
  // Require an entirely older batch and observed descending order before stopping early.
  state.reached=state.descending&&state.hasDescending&&!state.invalid&&fresh.every(d=>d&&d<state.cutoff);
 }
 state.captures++;
}
function latestProgress(state){return {seen:state.seen.size,count:state.rows.size,captures:state.captures,cutoff:state.cutoff,days:state.days,reached:state.replyTargets?[...state.replyTargets].every(id=>state.seen.has(id)&&state.ui.has(id)):state.reached,invalid:state.invalid,descending:state.descending};}
// Only an explicit per-review portal button may override a stale comment array.
function reconcileLatest(state){const reviews=[];let uiUnanswered=0,unknown=0;for(const r of state.rows.values()){const observed=state.ui.get(String(r.id));if(observed==='unanswered'){reviews.push({...r,comments:[]});uiUnanswered++;continue;}if(!Array.isArray(r.comments)||(observed==='answered'&&!r.comments.length)){unknown++;continue;}reviews.push(r);}return {reviews,uiUnanswered,unknown};}
const dash='https://keunson-sales.github.io/keunson-sales/',shop='https://self.baemin.com/shops/14900649/reviews';let pending=null;let queue=Promise.resolve();globalThis.ksBaeminReviewBuild='2.0.56';globalThis.ksBaeminReviewBusy=()=>!!pending;async function collectRecent(days=7,syncTab=null,firstPageOnly=false){if(globalThis.ksMobileReplyBusy?.())throw Error('승인 답글 등록 진행 중');if(pending)throw Error('이미 수집 중');pending=latestState(new Date(),days);pending.firstPageOnly=firstPageOnly===true;try{const {bulk}=await chrome.storage.session.get('bulk');if(bulk?.active)throw Error('전체 수집을 먼저 중지하세요');const tabs=await chrome.tabs.query({url:shop+'*'});for(const t of tabs)await ksReviewExistingGuard(t);if(syncTab){const owned=await pcOrderTab(syncTab,'about:blank');pending.owned=owned;pending.tab=owned.id;await pcWindowGuard(owned);await chrome.tabs.update(owned.id,{url:shop});}else{const w=await chrome.windows.create({url:'about:blank',focused:false,state:'minimized',type:'normal'});pending.windowId=w?.id;if(w?.id==null||w.tabs?.length!==1||w.tabs[0].id==null)throw Error('전용 수집 창 생성 실패');await ksConfirmMinimized(w.id,'전용 창 최소화 확인 실패: 업무 화면 보호를 위해 중단');pending.tab=w.tabs[0].id;await chrome.tabs.update(pending.tab,{url:shop});}for(let i=0;i<60&&!pending.captures&&!pending.blocked;i++)await new Promise(r=>setTimeout(r,500));if(pending.blocked)throw Error('배민 이용 제한 감지: 수집 중단');if(!pending.captures)throw Error('리뷰 조회 없음: 배민 로그인 및 화면 확인');if(pending.owned)await pcWindowGuard(pending.owned);await ksReviewGuardMessage(pending.tab,'전용 리뷰 창',{attempts:12});if(pending.blocked)throw Error('배민 이용 제한 감지: 수집 중단');let result=pending.firstPageOnly?{ok:true,reason:'first_page'}:null;if(!pending.firstPageOnly&&pending.seen.size){try{result=await chrome.tabs.sendMessage(pending.tab,{type:'latestScroll',explicitSync:!!syncTab});}catch(e){throw Error('리뷰 추가 로딩 통신: '+e.message);}if(!result?.ok)throw Error(result?.error||'추가 리뷰 로딩 실패');await new Promise(r=>setTimeout(r,800));}if(pending.blocked)throw Error('배민 이용 제한 감지: 수집 중단');if(pending.owned)await pcWindowGuard(pending.owned);const {reviews,uiUnanswered,unknown}=reconcileLatest(pending);await chrome.storage.session.set({reviews});return {reviews,count:reviews.length,uiUnanswered,unknown,days:pending.days,cutoff:pending.cutoff,collectorVersion:'1.6.5',windowMode:pending.owned?'inactive_tab':'minimized_window',scrollMode:pending.firstPageOnly?'first_page':syncTab?'explicit':'latest',diagnostics:result?.diagnostics||null,reason:result?.reason||'unknown',reached:pending.reached===true,explicitUnanswered:reviews.filter(r=>pending.ui.get(String(r.id))==='unanswered').map(r=>String(r.id))}}catch(e){if(pending?.rows.size){try{await chrome.storage.session.set({reviews:[...pending.rows.values()]})}catch{}}throw e}finally{if(pending?.owned)await pcCloseOwned(pending.owned);if(pending?.windowId!=null)try{await chrome.windows.remove(pending.windowId)}catch{}pending=null}}
globalThis.ksBaeminCollectRecent=collectRecent;

// Reuse the existing latest-review capture session and explicit-scroll content module.
// A fresh, owned inactive tab is retained only for this owner-approved reply batch.
// No new portal API calls, no retry after access restriction, no change to scheduled collection.
async function prepareReply256(management,job){
 if(!globalThis.ksMobileReplyBusy?.()||pending||job?.platform!=='baemin'||job.approved!==true||!Array.isArray(job.items)||!job.items.length||job.items.length>20)throw Error('REPLY_PREPARATION_UNAVAILABLE');
 const ids=job.items.map(x=>String(x.id)),until=Math.min(Date.now()+120000,Date.parse(job.expires_at)-15000);
 if(ids.some(id=>!/^\d{5,30}$/.test(id))||new Set(ids).size!==ids.length||!Number.isFinite(until)||until<=Date.now())throw Error('REPLY_PREPARATION_INVALID');
 const {bulk}=await chrome.storage.session.get('bulk');if(bulk?.active)throw Error('전체 수집을 먼저 중지하세요');
 pending=latestState(new Date(),7);pending.firstPageOnly=false;pending.replyTargets=new Set(ids);
 let owned=null,success=false;
 try{
  for(const t of await chrome.tabs.query({url:shop+'*'}))await ksReviewExistingGuard(t);
  owned=await pcOrderTab(management,'about:blank');pending.owned=owned;pending.tab=owned.id;
  await pcWindowGuard(owned);await chrome.tabs.update(owned.id,{url:shop});await pcWaitPage(owned,shop);
  while(!pending.captures&&!pending.blocked&&Date.now()<until){await pcWindowGuard(owned);await new Promise(r=>setTimeout(r,500));}
  if(pending.blocked)throw Error('배민 이용 제한 감지: 등록 준비 중단');
  if(!pending.captures)throw Error('리뷰 조회 데이터 미확인');
  await ksReviewGuardMessage(owned.id,'전용 답글 준비 탭',{attempts:12});
  await ksReplyOpenUnanswered255(owned,job.expires_at);
  if(pending.blocked)throw Error('배민 이용 제한 감지: 등록 준비 중단');
  await pcWindowGuard(owned);
  const r=await chrome.tabs.sendMessage(owned.id,{type:'latestScroll',explicitSync:true,replyDeadline:until});
  if(!r?.ok||pending.blocked)throw Error(r?.error||'답글 목록 추가 로딩 실패');
  await pcWindowGuard(owned);
  const captured=ids.filter(id=>pending.seen.has(id)).length,ui=ids.filter(id=>pending.ui.has(id)).length;
  if(!captured||!ui)throw Error('승인 리뷰 준비 미확인 · 수집 '+captured+'/'+ids.length+' · 화면 '+ui+' · 전체 '+pending.seen.size+'건 · '+String(r.reason||'unknown').slice(0,30));
  success=true;return owned;
 }finally{pending=null;if(!success&&owned)await pcCloseOwned(owned);}
}
globalThis.ksBaeminReplyPrepare256=prepareReply256;

chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type==='reviewRestricted'&&s.url?.startsWith(shop)&&pending&&s.tab?.id===pending.tab){pending.blocked=true;return}if(m.type==='capture'&&s.url?.startsWith(shop)){queue=queue.catch(()=>{}).then(async()=>{const {bulk}=await chrome.storage.session.get('bulk');const captured=m.reviews.slice(0,100).filter(r=>String(r.shopNumber)==='14900649');if(s.tab?.id!=null)await chrome.storage.session.set({['lastCapture_'+s.tab.id]:captured});if(!bulk?.active)return;const map=new Map(bulk.rows.map(r=>[String(r.id),r]));for(const r of m.reviews.slice(0,100))if(String(r.shopNumber)==='14900649')map.set(String(r.id),r);bulk.rows=[...map.values()];await chrome.storage.session.set({bulk});});}if(m.type==='capture'&&s.url?.startsWith(shop)&&pending&&s.tab?.id===pending.tab&&Array.isArray(m.reviews)){if(!pending.firstPageOnly||!pending.captures)latestCapture(pending,pending.firstPageOnly?m.reviews.slice(0,10):m.reviews);return}if(m.type==='latestUiState'&&s.url?.startsWith(shop)){if(pending&&s.tab?.id===pending.tab&&Array.isArray(m.states)){for(const v of m.states){if(/^\d+$/.test(String(v.id))&&['answered','unanswered'].includes(v.status))pending.ui.set(String(v.id),v.status);}}reply({ok:true});return}if(m.type==='latestProgress'&&s.url?.startsWith(shop)){if(pending?.owned&&s.tab?.id===pending.tab){pcWindowGuard(pending.owned).then(()=>reply(pending.blocked?{error:'배민 이용 제한 감지: 수집 중단'}:latestProgress(pending)),()=>reply({error:'전용 비활성 탭 상태 확인 필요'}));return true;}reply(pending&&s.tab?.id===pending.tab?(pending.blocked?{error:'배민 이용 제한 감지: 수집 중단'}:latestProgress(pending)):{error:'최근 리뷰 수집 세션 없음'});return}if(!s.url?.startsWith(dash))return;if(['bulkStart','bulkStop','bulkRead','bulkReset','bulkStatus'].includes(m.type)){queue=queue.catch(()=>{}).then(async()=>{let {bulk}=await chrome.storage.session.get('bulk');bulk=bulk||{active:false,rows:[]};if(m.type==='bulkStart'){if(globalThis.ksMobileReplyBusy?.())throw Error('승인 답글 등록 진행 중');if(pending)throw Error('최근 리뷰 수집을 먼저 완료하세요');bulk.active=true;await chrome.storage.session.set({bulk});const tabs=await chrome.tabs.query({url:shop+'*'});if(tabs.length){await chrome.tabs.update(tabs[0].id,{active:true});await chrome.tabs.reload(tabs[0].id)}else await chrome.tabs.create({url:shop});}if(m.type==='bulkStop')bulk.active=false;if(m.type==='bulkReset')bulk={active:false,rows:[]};await chrome.storage.session.set({bulk});reply({reviews:m.type==='bulkRead'?bulk.rows:[],count:bulk.rows.length,active:bulk.active});}).catch(e=>reply({error:e.message}));return true}if(m.type==='getReviews'){chrome.storage.session.get('reviews').then(reply);return true}if(!['collect','collectReplyState'].includes(m.type))return;collectRecent(7).then(reply,e=>reply({error:e.message}));return true});
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type==='replyQueue'&&s.url?.startsWith(dash)){(async()=>{if(!Array.isArray(m.list)||m.list.length>3000||m.list.some(x=>!/^\d+$/.test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>5000||x.text.includes('[사장님 확인 필요]')))throw Error('등록 목록 확인 필요');const previous=await chrome.storage.session.get('replyDone');await chrome.storage.session.set({replyQueue:m.list.map(x=>({...x,id:String(x.id)})),replyDone:(previous.replyDone||[]).filter(id=>!m.list.some(r=>String(r.id)===String(id)))});const tabs=await chrome.tabs.query({url:shop+'*'});if(tabs.length)await chrome.tabs.update(tabs[0].id,{active:true});else await chrome.tabs.create({url:shop});reply({count:m.list.length})})().catch(e=>reply({error:e.message}));return true}if(m.type==='replyQueueRead'&&s.url?.startsWith(shop)){chrome.storage.session.get(['replyQueue','replyDone']).then(x=>reply({list:(x.replyQueue||[]).filter(r=>!(x.replyDone||[]).includes(r.id)),total:(x.replyQueue||[]).length}));return true}});
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type==='capture'&&s.url?.startsWith(shop)&&Array.isArray(m.reviews)){queue=queue.catch(()=>{}).then(async()=>{const {replyQueue=[],replyDone=[]}=await chrome.storage.session.get(['replyQueue','replyDone']);const ids=new Set(replyQueue.map(r=>r.id));const done=new Set(replyDone);for(const r of m.reviews)if(String(r.shopNumber)==='14900649'&&ids.has(String(r.id))&&r.comments?.length)done.add(String(r.id));if(done.size!==replyDone.length){await chrome.storage.session.set({replyDone:[...done]});if(s.tab?.id)chrome.tabs.sendMessage(s.tab.id,{type:'replyQueueChanged'}).catch(()=>{});}}); }if(m.type==='replyResults'&&s.url?.startsWith(dash)){chrome.storage.session.get('replyDone').then(x=>reply({done:x.replyDone||[]}));return true}});
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type!=='replyObserved'||!s.url?.startsWith(shop))return;queue=queue.catch(()=>{}).then(async()=>{const {replyQueue=[],replyDone=[]}=await chrome.storage.session.get(['replyQueue','replyDone']);const id=String(m.id);if(!replyQueue.some(r=>String(r.id)===id))throw Error('등록 대기 목록에 없는 리뷰');if(!replyDone.includes(id)){await chrome.storage.session.set({replyDone:[...replyDone,id]});if(s.tab?.id)chrome.tabs.sendMessage(s.tab.id,{type:'replyQueueChanged'}).catch(()=>{})}reply({ok:true})}).catch(e=>reply({error:e.message}));return true});
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(!s.url?.startsWith(shop)||!["autoStatus","autoPause","autoStart"].includes(m.type))return;queue=queue.catch(()=>{}).then(async()=>{let {bulk}=await chrome.storage.session.get("bulk");if(m.type==="autoStart"){if(globalThis.ksMobileReplyBusy?.())throw Error("승인 답글 등록 진행 중");if(pending)throw Error("최근 리뷰 수집을 먼저 완료하세요");const key='lastCapture_'+s.tab.id;const cached=(await chrome.storage.session.get(key))[key]||[];if(!cached.length)throw Error('조회된 리뷰 없음: 날짜를 다시 적용한 후 시작하세요');bulk=bulk||{active:false,rows:[]};const map=new Map(bulk.rows.map(r=>[String(r.id),r]));for(const r of cached)map.set(String(r.id),r);bulk.rows=[...map.values()];bulk.active=true;await chrome.storage.session.set({bulk});}if(m.type==="autoPause"&&bulk){bulk.active=false;await chrome.storage.session.set({bulk})}reply({active:!!bulk?.active,count:bulk?.rows?.length||0})}).catch(e=>reply({error:e.message}));return true});
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(!s.url?.startsWith(dash)||!['cpQueue','cpRead','cpOpen','cpLatest','cpPending','cpAck'].includes(m.type))return; (async()=>{const url='https://store.coupangeats.com/merchant/management/reviews';if(m.type==='cpPending')return {pending:(await chrome.storage.local.get('cpPending')).cpPending||null};if(m.type==='cpAck'){const x=(await chrome.storage.local.get('cpPending')).cpPending;if(x?.id===m.list)await chrome.storage.local.remove('cpPending');return {};}if(m.type==='cpRead'){const x=await chrome.storage.local.get('cpObserved');return {reviews:Object.values(x.cpObserved||{})}}if(m.type==='cpQueue'){if(!Array.isArray(m.list)||!m.list.length||m.list.length>300||m.list.some(x=>!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>300||x.text.includes('[사장님 확인 필요]')))throw Error('승인 목록 확인 필요');await chrome.storage.local.set({cpQueue:m.list});}if(m.type==='cpLatest'){if(globalThis.ksMobileReplyBusy?.())throw Error('승인 답글 등록 진행 중');return ksCpBackgroundStart();}const tabs=await chrome.tabs.query({url:url+'*'});if(tabs.length)await chrome.tabs.update(tabs[0].id,{active:true});else await chrome.tabs.create({url});return {count:m.list?.length||0};})().then(reply).catch(e=>reply({error:e.message}));return true});

chrome.runtime.onMessage.addListener((m,s)=>{if(!s.url?.startsWith('https://store.coupangeats.com/merchant/management/reviews')||!['cpReady','cpFailed'].includes(m.type))return;chrome.tabs.query({url:dash+'*'}).then(ts=>Promise.all(ts.map(t=>chrome.tabs.sendMessage(t.id,{type:m.type,error:m.error}).catch(()=>{}))));});



})();
