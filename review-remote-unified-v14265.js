/* Platform-tab remote review operations; uses existing owner session and queues. */
(()=>{
'use strict';
const jobs='ks_mobile_review_jobs_v1',v3jobs='ks_v3_baemin_reply_jobs_v1',pcs='ks_pc_transfer_pilot_v1';
const names={baemin:'배민',coupang:'쿠팡'};
const cmd={baemin:'sync_baemin_reviews',coupang:'sync_coupang_reviews'};
const phase={pending:'서버 접수 · 매장 PC 대기',running:'매장 PC 실행 중',done:'등록 확인 완료',failed:'실행 실패',uncertain:'결과 확인 필요 · 자동 재등록 금지',expired:'요청 만료'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const time=t=>new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
function explain(e){const m=String(e?.message||e||'작업 실패');if(m.includes('unresolved prior job'))return '이전 등록 결과 확인이 필요한 리뷰입니다. 해당 리뷰의 실제 답글 상태를 먼저 확인하세요.';if(m.includes('review state or saved draft changed'))return '리뷰 또는 승인 답글이 변경됐습니다. 새로고침 후 확인하세요.';return m;}
async function read(q){const r=await q;if(r.error)throw Error(explain(r.error));return r.data;}
async function ctx(db){const s=await db.auth.getSession();const u=s.data?.session?.user?.id;if(s.error||!u||await read(db.rpc('store_owner_id'))!==u)throw Error('매장 관리자 로그인 필요');return u;}
function reviewMessage(r){if(!r)return '원격 등록 기록 없음';const state=r.state==='pending'&&Date.parse(r.expires_at)<=Date.now()?'expired':r.state;return (phase[state]||state)+(Number.isInteger(r.result?.count)?' · 확인 '+r.result.count+'건':'')+(r.result?.error?' · '+r.result.error:'')+' · '+time(r.finished_at||r.created_at);}
function syncMessage(r){if(!r)return '동기화 요청 없음';const x=r.result||{};if(r.state==='pending'&&Date.parse(r.expires_at)<=Date.now())return '동기화 요청 만료';if(r.state==='pending')return '동기화 요청 접수 · 매장 PC 대기';if(r.state==='running')return '댓글 동기화 실행 중';if(r.state==='failed')return '동기화 실패 · '+(x.code||'확인 필요')+' · '+(x.stage||'');if(r.state==='done')return '동기화 '+(x.code==='REVIEW_SYNC_PARTIAL'?'부분 완료':'완료 (확인한 범위)')+' · '+(x.count??0)+'건 · 신규 '+(x.added??0)+' · 변경 '+(x.updated??0)+' · 삭제된 답글 확인 '+(x.removed??0)+' · '+time(r.finished_at);return '동기화 상태 '+r.state;}

function plan(p,rows,{pending,checked}={}){
 const risk=/불만|실망|별로|맛없|맛 없|누락|오배송|늦었|늦게|차갑|식었|딱딱|눅눅|짜요|너무 짜|너무 달|냄새|이물|환불|아쉽|불친절|안 왔|안왔|부족|질겨|질기|배달.*문제|배달.*문자|다시는|안 익|덜 익|상했|배탈|신고|비위생|아팠|취소|못 먹/;
 const personal=/\d{2,3}[- .]\d{3,4}[- .]\d{4}|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i;
 const result={items:[],missing:0,review:0,invalid:0,pending:0};
 for(const r of rows){
  if(!(p==='baemin'?pending(r):r.reply_status==='unanswered'))continue;
  result.pending++;
  const text=String(r.reply_draft||'').trim(),source=String((p==='baemin'?r.contents:r.review_text)||'');
  if(!text){result.missing++;continue;}
  if(text!==r.reply_draft||[...text].length>(p==='baemin'?5000:300)){result.invalid++;continue;}
  if(text.includes('[사장님 확인 필요]')){result.review++;continue;}
  const risky=Number(r.rating)!==5||risk.test(source)||personal.test(source)||personal.test(text)||(p==='baemin'&&checked(r));
  if(risky&&r.reply_approved!==true){result.review++;continue;}
  result.items.push({id:String(p==='baemin'?r.review_id:r.review_key),text});
 }
 return result;
}
function planNote(x){return [x.review?'개별 검토 필요 '+x.review+'건':null,x.missing?'초안 없음 '+x.missing+'건':null,x.invalid?'초안 저장/길이 확인 '+x.invalid+'건':null].filter(Boolean).join(' · ');}

async function readIds(db,table,columns,u,idColumn,ids){
 const rows=[];
 for(let i=0;i<ids.length;i+=100){const chunk=await read(db.from(table).select(columns).eq('user_id',u).in(idColumn,ids.slice(i,i+100)));rows.push(...(chunk||[]));}
 return rows;
}
async function submitBaeminBatch(db,u,items,notify,onAccepted=()=>{},perItem=()=>{}){
 const jobsToInsert=items.map(x=>({request_id:crypto.randomUUID(),user_id:u,platform:'baemin',action:'register',items:[{id:x.id,text:x.text}],approved:true}));
 // One atomic insert preserves one call's transaction timestamp for V3.
 // No count cap, and no returning-row cap can truncate the submission.
 await read(db.from(v3jobs).insert(jobsToInsert));
 const req=jobsToInsert.map(x=>x.request_id);
 onAccepted();
 notify('V3 '+req.length+'건 접수 · 전체 등록 후 동기화');
 while(!document.hidden){
  await wait(10000);
  const states=await readIds(db,v3jobs,'request_id,state,created_at,finished_at,expires_at,result',u,'request_id',req);
  if(states.length!==req.length)throw Error('등록 상태 조회 불완전 · 중복 요청 금지');
  const byId=new Map(states.map(s=>[s.request_id,s]));
  const counts={pending:0,running:0,done:0,failed:0,uncertain:0,expired:0};
  for(const s of states){const state=s.state==='pending'&&Date.parse(s.expires_at)<=Date.now()?'expired':s.state;if(state in counts)counts[state]++;}
  const summary=req.length===1?reviewMessage(states[0]):'선택 '+req.length+'건 · 완료 '+counts.done+' · 실패 '+counts.failed+' · 확인 필요 '+counts.uncertain+' · 만료 '+counts.expired+' · 진행/대기 '+(counts.pending+counts.running);
  notify(summary);
  for(let k=0;k<req.length;k++)perItem(k,byId.get(req[k]));
  if(!counts.pending&&!counts.running)return summary;
 }
 return '등록 요청 접수됨 · 전체 작업 완료 후 저장 리뷰 확인';
}
async function queue(db,p,items,notify,excluded=''){const u=await ctx(db);if(!names[p]||!Array.isArray(items))throw Error('지원하지 않는 플랫폼');const unique=[...new Map(items.map(x=>[String(x.id),{id:String(x.id),text:String(x.text||'').trim()}])).values()];if(!unique.length)throw Error('승인된 미답변이 없습니다. 리뷰 내용을 검토하고 승인하세요.');if(unique.some(x=>!x.text||x.text.includes('[사장님 확인 필요]')||x.text.length>(p==='baemin'?5000:300)))throw Error('승인 답글 내용을 확인하세요.');
 const queueTable=p==='baemin'?v3jobs:jobs;if(p==='baemin'){const h=await read(db.from('ks_v3_collection_status_v1').select('app_version,state,checked_at').eq('owner_id',u).eq('task','baemin.reviews').maybeSingle());if(!h||Number(h.app_version?.split('.')[2]?.split('-')[0])<49||h.state!=='ok'||Date.now()-Date.parse(h.checked_at)>900000)throw Error('배민 V3 댓글 등록 준비 상태 확인 필요');}const active=await read(db.from(queueTable).select('items,state,expires_at').eq('user_id',u).eq('platform',p).in('state',['pending','running','uncertain']).limit(100));const blocked=new Set((active||[]).filter(x=>x.state!=='pending'||Date.parse(x.expires_at)>Date.now()).flatMap(x=>(x.items||[]).map(y=>y.id)));const available=unique.filter(x=>!blocked.has(x.id));const blockedCount=unique.length-available.length;const max=p==='baemin'?available.length:20;const chosen=available.slice(0,max);if(!chosen.length)throw Error('선택한 리뷰는 이전 등록 결과 확인이 필요합니다. 실제 포털 답글 상태를 먼저 확인하세요.'+(excluded?' · '+excluded:''));
 const extra=(excluded?' · '+excluded:'')+(blockedCount?' · 이전 작업 확인 필요 '+blockedCount+'건 제외':'')+(available.length>max?' · '+max+'건 먼저 등록 (나머지는 다음 요청)':'');if(!confirm(names[p]+'의 답글 '+chosen.length+'건을 검토하셨나요? 확인하면 일괄 승인하여 실제 배달앱에 등록합니다.'+extra))return '등록 취소 · 승인 초안 유지';
 if(p==='baemin')return (await submitBaeminBatch(db,u,chosen,notify))+extra;
 const id=crypto.randomUUID();const row=await read(db.from(queueTable).insert({request_id:id,user_id:u,platform:p,action:'register',items:chosen,approved:true}).select('request_id,state,created_at,expires_at').single());if(row.state!=='pending')throw Error('등록 요청 접수 확인 실패');notify((p==='baemin'?'V3':'서버')+' 접수 · '+chosen.length+'건'+extra);
 for(let i=0;i<12&&!document.hidden;i++){await wait(10000);const r=await read(db.from(queueTable).select('state,result,created_at,expires_at,finished_at').eq('user_id',u).eq('request_id',id).single());if(!['pending','running'].includes(r.state))return reviewMessage(r)+extra;notify(reviewMessage(r));}return '등록 요청 접수됨 · 결과는 저장 리뷰 새로고침에서 확인하세요'+extra;
}
async function sync(db,p,notify){const u=await ctx(db);if(p==='baemin'){const h=await read(db.from('ks_v3_collection_status_v1').select('state,code,checked_at,checked_count,changed_count').eq('owner_id',u).eq('task','baemin.review_sync').maybeSingle());return h?'V3 3시간 자동 동기화 · 최근 '+time(h.checked_at)+' · '+h.state+' · '+(h.checked_count??0)+'건 확인 / '+(h.changed_count??0)+'건 변경':'V3 3시간 자동 동기화 상태 보고 대기';}if(!cmd[p])throw Error('지원하지 않는 플랫폼');const d=await read(db.from(pcs).select('device_id,enabled,heartbeat_at,state,command_id,command,expires_at').eq('owner_id',u).eq('enabled',true).gte('heartbeat_at',new Date(Date.now()-600000).toISOString()).order('heartbeat_at',{ascending:false}).limit(2));if(d?.length!==1)throw Error('연결된 매장 PC 한 대가 필요합니다. 경영관리 로그인과 원격 지시를 확인하세요.');const x=d[0];if(x.state==='running'||(x.state==='pending'&&Date.parse(x.expires_at)>Date.now()))throw Error('다른 원격 작업이 진행 중입니다. 완료 후 다시 요청하세요.');if(!confirm(names[p]+' 댓글 상태를 매장 PC에서 다시 확인할까요?\n'+(p==='baemin'?'최근 7일 내 확인 가능한 리뷰':'최근 7일 최대 15페이지 (초과 시 부분 완료)')+'\n확인된 리뷰만 변경하며 초안은 보존합니다. V2.0.12 이상 필요.'))return '동기화 취소';
 const id=crypto.randomUUID(),payload={command_id:id,command:cmd[p],target_date:null,target_end_date:null,expires_at:new Date(Date.now()+600000).toISOString(),state:'pending',finished_at:null,result:{}};let q=db.from(pcs).update(payload).eq('owner_id',u).eq('device_id',x.device_id).eq('enabled',true).eq('state',x.state);q=x.command_id?q.eq('command_id',x.command_id):q.is('command_id',null);const row=await read(q.select('command_id').maybeSingle());if(row?.command_id!==id)throw Error('다른 작업이 시작됐습니다. 다시 조회하세요.');notify('동기화 요청 접수 · 매장 PC 대기');
 for(let i=0;i<12&&!document.hidden;i++){await wait(10000);const r=await read(db.from(pcs).select('command_id,state,result,expires_at,finished_at').eq('device_id',x.device_id).eq('owner_id',u).single());if(r.command_id!==id)return '동기화 작업이 변경됨 · 저장 리뷰 새로고침';if(!['pending','running'].includes(r.state))return syncMessage(r);notify(syncMessage(r));}return '동기화 요청 접수됨 · 결과는 저장 리뷰 새로고침에서 확인하세요';
}
async function last(db,p){const u=await ctx(db);const r=await read(db.from(p==='baemin'?v3jobs:jobs).select('state,result,created_at,expires_at,finished_at').eq('user_id',u).eq('platform',p).order('created_at',{ascending:false}).limit(1));if(p==='baemin'){const h=await read(db.from('ks_v3_collection_status_v1').select('state,code,checked_at,checked_count,changed_count').eq('owner_id',u).eq('task','baemin.review_sync').maybeSingle());return (r?.length?'V3 '+reviewMessage(r[0]):'V3 등록 요청 없음')+(h?' / 3일 동기화 '+time(h.checked_at)+' · '+h.state+' · '+(h.checked_count??0)+'건':'');}const s=await read(db.from(pcs).select('state,result,expires_at,finished_at').eq('owner_id',u).eq('command',cmd[p]).order('heartbeat_at',{ascending:false}).limit(1));return (r?.length?reviewMessage(r[0]):'등록 요청 없음')+(s?.length?' / '+syncMessage(s[0]):'');}

/* Single approved Baemin card registration. Do not repurpose the approval checkbox. */
let singleBusy=false;
function addSingleButtons(){
 const list=document.getElementById('rvList');if(!list)return;
 for(const card of list.querySelectorAll(':scope > .rv-card')){
  const meta=card.querySelector(':scope > .rv-meta'),body=card.querySelector(':scope > .rv-body');
  if(!meta||!body||body.querySelector('[data-v3-single-reply]'))continue;
  const date=meta.querySelector('p.muted')?.textContent||'';
  const m=date.match(/·\s*(\d{10,30})\s*$/);if(!m)continue;
  const area=body.querySelector('textarea');
  const bar=Array.from(body.querySelectorAll('.flex')).find(e=>Array.from(e.querySelectorAll('button')).some(b=>b.textContent.trim()==='승인 답글 복사'));
  if(!area||!bar)continue;
  const key=m[1],button=document.createElement('button'),out=document.createElement('span');
  button.type='button';button.textContent='이 리뷰만 등록';button.dataset.v3SingleReply=key;
  button.title='이 리뷰번호에 저장된 승인 답글만 V3로 전송합니다.';
  out.dataset.v3RegisterResult='true';out.style.cssText='font-size:12px;color:var(--ks-text);align-self:center;white-space:normal';
  button.onclick=async()=>{
   if(singleBusy||selectedBusy)return;
   singleBusy=true;button.disabled=true;
   const notify=s=>{out.textContent=s;const h=document.getElementById('rvAiStatus');if(h)h.textContent=s;};
   try{
    const db=window.__ksRealtimeClient;if(!db)throw Error('경영관리 로그인 확인 필요');
    const u=await ctx(db);
    const row=await read(db.from('store_baemin_reviews').select('review_id,nickname,answered,reply_approved,reply_draft,created_at_text').eq('user_id',u).eq('review_id',key).maybeSingle());
    if(!row||row.review_id!==key||row.answered)throw Error('이미 등록됐거나 리뷰 상태가 변경됐습니다. 저장 리뷰를 새로고침하세요.');
    if(row.reply_approved!==true||!row.reply_draft||area.value!==row.reply_draft)throw Error('현재 초안을 저장하고 승인한 뒤 다시 등록하세요.');
    const day=String(row.created_at_text||'').slice(0,10);
    const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const age=(Date.parse(today)-Date.parse(day))/86400000;
    if(!Number.isFinite(age)||age<0||age>=30)throw Error('답글 등록 가능 기간을 확인하세요.');
    const result=await queue(db,'baemin',[{id:key,text:row.reply_draft}],notify,'대상 '+String(row.nickname||'고객')+' / '+key);
    notify(result);
    if(result.includes('등록 확인 완료')){button.textContent='등록 완료';return;}
   }catch(e){notify(explain(e));}
   finally{singleBusy=false;button.disabled=button.textContent==='등록 완료';}
  };
  bar.append(button,out);
 }
}
/* Explicit selection: only visible, checked Baemin review cards are submitted. */
let selectedBusy=false;
function selectionCards(){
 const list=document.getElementById('rvList');
 return list?[...list.querySelectorAll(':scope > .rv-card')].map(card=>{
  const cb=card.querySelector('[data-v3-register-select]'),area=card.querySelector('.rv-body textarea');
  return cb&&area?{cb,area,key:cb.dataset.v3RegisterSelect,card}:null;
 }).filter(Boolean):[];
}
function updateSelection(){
 const count=selectionCards().filter(x=>x.cb.checked&&!x.cb.disabled).length;
 const b=document.getElementById('rvRegister');
 if(b){const label='선택 답글 등록 ('+count+'건)';if(b.textContent!==label)b.textContent=label;b.disabled=selectedBusy||singleBusy||!count;}
}
async function registerSelected(){
 if(selectedBusy||singleBusy)return;
 const picked=selectionCards().filter(x=>x.cb.checked&&!x.cb.disabled);
 if(!picked.length)return;
 const status=s=>{const h=document.getElementById('rvAiStatus');if(h)h.textContent=s;const n=document.getElementById('rvRegisterStatus81');if(n){n.hidden=false;n.textContent=s;}};
 selectedBusy=true;updateSelection();
 try{
  const db=window.__ksRealtimeClient;if(!db)throw Error('경영관리 로그인 확인 필요');
  const u=await ctx(db);
  const h=await read(db.from('ks_v3_collection_status_v1').select('app_version,state,checked_at').eq('owner_id',u).eq('task','baemin.reviews').maybeSingle());
  if(!h||Number(h.app_version?.split('.')[2]?.split('-')[0])<49||h.state!=='ok'||Date.now()-Date.parse(h.checked_at)>900000)throw Error('V3 Gen49 이상 실행 및 정상 수집 확인 후 등록하세요.');
  const keys=picked.map(x=>x.key);
  if(new Set(keys).size!==keys.length)throw Error('선택 리뷰번호 중복');
  const rows=await readIds(db,'store_baemin_reviews','review_id,nickname,answered,reply_approved,reply_draft,created_at_text,rating,contents,review_checked_at',u,'review_id',keys);
  const byId=new Map((rows||[]).map(r=>[String(r.review_id),r]));
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const pending=r=>{const age=(Date.parse(today)-Date.parse(String(r.created_at_text||'').slice(0,10)))/86400000;return !r.answered&&Number.isFinite(age)&&age>=0&&age<30;};
  const chosen=picked.map(x=>{
   const r=byId.get(x.key);
   if(!r||!pending(r)||!r.reply_draft||x.area.value!==r.reply_draft||r.reply_draft.trim()!==r.reply_draft)throw Error('저장된 미답변 초안을 확인하세요: '+x.key);
   const q=plan('baemin',[r],{pending,checked:x=>!!x.review_checked_at?false:x.rating<5});
   if(q.items.length!==1)throw Error('답글 내용 확인 및 승인 필요: '+(r.nickname||x.key));
   return {row:r,id:x.key,text:r.reply_draft};
  });
  // Require explicit approval of exactly these items, not a broad pending list.
  if(!confirm('선택한 '+chosen.length+'건만 배민에 실제 등록할까요?\n\n'+chosen.map(x=>(x.row.nickname||'고객')+' ('+x.id+')\n'+x.text).join('\n\n')))return status('등록 취소 · 초안 유지');
  await submitBaeminBatch(db,u,chosen,status,()=>{for(const x of picked)x.cb.checked=false;},(k,s)=>{const out=picked[k].card.querySelector('[data-v3-register-result]');if(out&&s)out.textContent=reviewMessage(s);});
 }catch(e){status(explain(e));}finally{selectedBusy=false;updateSelection();}
}
function prepareSelection(){
 const list=document.getElementById('rvList'),b=document.getElementById('rvRegister');if(!list||!b)return;
 if(!b.dataset.v3SelectedOnly){b.dataset.v3SelectedOnly='true';b.onclick=registerSelected;}
 for(const card of list.querySelectorAll(':scope > .rv-card')){
  const meta=card.querySelector(':scope > .rv-meta'),body=card.querySelector(':scope > .rv-body');if(!meta||!body)continue;
  const area=body.querySelector('textarea'),old=meta.querySelector('input[type=checkbox]');
  const key=meta.querySelector('p.muted')?.textContent.match(/·\s*(\d{10,30})\s*$/)?.[1];
  if(!area||!old||!key)continue;
  let cb=old;
  if(!old.dataset.v3RegisterSelect){
   cb=old.cloneNode(false);cb.checked=false;cb.dataset.v3RegisterSelect=key;cb.setAttribute('aria-label','배민 답글 등록 대상 선택');old.replaceWith(cb);
   cb.addEventListener('change',updateSelection);
   const refresh=()=>{const value=area.value;const disabled=!value.trim()||value.includes('[사장님 확인 필요]')||value.length>5000;if(cb.disabled!==disabled)cb.disabled=disabled;if(disabled)cb.checked=false;updateSelection();};
   area.addEventListener('input',refresh);
  }
  const value=area.value,disabled=!value.trim()||value.includes('[사장님 확인 필요]')||value.length>5000;
  if(cb.disabled!==disabled)cb.disabled=disabled;if(disabled)cb.checked=false;
 }
 updateSelection();
}
function initSingleButtons(){
 const list=document.getElementById('rvList');if(!list)return;
 let scheduled=false;
 const observer=new MutationObserver(()=>{if(scheduled)return;scheduled=true;queueMicrotask(()=>{scheduled=false;addSingleButtons();prepareSelection();});});
 observer.observe(list,{childList:true,subtree:true});
 addSingleButtons();prepareSelection();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initSingleButtons,{once:true});else initSingleButtons();

window.ksRemoteReview211={queue,sync,last,explain,plan,planNote};
})();