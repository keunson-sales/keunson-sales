(()=>{
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const guard=()=>location.origin==='https://self.baemin.com'&&location.pathname.replace(/\/$/,'')==='/shops/14900649/reviews'&&!/과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|Too Many Requests|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시후 다시 시도|잠시 후 다시 시도|Access Denied|Forbidden/i.test(document.body?.innerText||'')&&!document.querySelector('input[type=password]');
 function assertGuard(){if(!guard())throw Error('배민 리뷰 로그인 또는 이용 제한 확인 필요');}
 let latestRunning=false, latestStop=false, running=false, lastCapture=0, panel, label;
 window.addEventListener('message',e=>{if(e.source===window&&e.origin===location.origin&&e.data?.type==='KS_CAPTURE_V2'&&e.data.reviews?.length)lastCapture=Date.now()});
 function status(t){if(!panel){panel=document.createElement('aside');panel.style.cssText='position:fixed;right:16px;top:100px;z-index:99998;background:white;border:1px solid #94a3b8;border-radius:10px;padding:12px;font:14px sans-serif;box-shadow:0 2px 12px #0002';label=document.createElement('div');const stop=document.createElement('button');stop.textContent='수집 중지';stop.onclick=async()=>{if(latestRunning){latestStop=true;status('최근 리뷰 수집 중지 요청');return}await chrome.runtime.sendMessage({type:'autoPause'});status('수집 중지 요청 · 수집분 유지')};const start=document.createElement('button');start.textContent='현재 조회 기간 전체 수집';start.style.cssText='display:block;margin:6px 0;padding:6px;cursor:pointer';start.onclick=async()=>{try{const result=await chrome.runtime.sendMessage({type:'autoStart'});if(result?.error)throw Error(result.error);status('수집 시작 · '+result.count+'건');run()}catch(e){status('수집 시작 실패 · '+e.message)}};panel.append(label,start,stop);document.body.append(panel)}label.textContent=t;}
 function scroller(){const root=document.scrollingElement;const candidates=[...document.querySelectorAll('main,section,div')].filter(e=>e.clientHeight>200&&e.scrollHeight>e.clientHeight+50&&/auto|scroll/.test(getComputedStyle(e).overflowY)&&/리뷰번호/.test(e.innerText||''));return candidates.sort((a,b)=>b.clientHeight-a.clientHeight)[0]||root;}
 async function run(){if(latestRunning||running||!document.body)return;running=true;try{let s=await chrome.runtime.sendMessage({type:'autoStatus'});if(s?.error)throw Error(s.error);if(!s?.active){if(!panel)status('현재 조회 기간 수집 대기 · '+(s?.count||0)+'건');return;}let idleSince=0;while(s.active){const el=scroller();if(!el)throw Error('스크롤 영역 없음');const before=[el.scrollTop,el.scrollHeight,s.count,lastCapture];status('전체 리뷰 수집 중 · '+s.count+'건');el.scrollTop=el.scrollHeight; const started=Date.now(); await sleep(500); while(lastCapture===before[3] && el.scrollHeight===before[1] && Date.now()-started<2500){await sleep(150);}s=await chrome.runtime.sendMessage({type:'autoStatus'});if(!s?.active){status('수집 중지 · '+(s?.count||0)+'건');return}const changed=el.scrollTop!==before[0]||el.scrollHeight!==before[1]||s.count!==before[2];idleSince=changed?0:(idleSince||Date.now());if(idleSince&&Date.now()-idleSince>=15000){await chrome.runtime.sendMessage({type:'autoPause'});status('추가 로딩 없음 · '+s.count+'건 · 전체 건수 확인 후 일괄 저장');return;}}}catch(e){try{await chrome.runtime.sendMessage({type:'autoPause'})}catch{}status('수집 중단 · '+e.message)}finally{running=false}}
 // New IDs, not repeated capture timestamps, drive the latest collector.
 async function progress(){assertGuard();const p=await chrome.runtime.sendMessage({type:'latestProgress'});if(p?.error||!p)throw Error(p?.error||'수집 상태 확인 실패');return p;}
 // Match an explicit reply button to exactly one visible review number; never infer absence.
 function snapshotReplyStates(){const found=new Map(),ambiguous=new Set(),walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);let n;while(n=walker.nextNode()){if(!/\d{8,}/.test(n.textContent||''))continue;for(let p=n.parentElement,depth=0;p&&p!==document.body&&depth<9;p=p.parentElement,depth++){const t=p.innerText||'';if(!t.includes('리뷰번호'))continue;const ids=[...new Set([...t.matchAll(/리뷰번호\s*[:：]?\s*(\d{8,})/g)].map(x=>x[1]))];if(ids.length!==1)break;const buttons=[...p.querySelectorAll('button')].filter(b=>b.getClientRects().length&&!b.disabled).map(b=>b.textContent.trim());const answered=buttons.some(t=>/^사장님\s*댓글\s*추가하기$/.test(t))||t.includes('사장님 댓글 추가하기');const unanswered=buttons.filter(t=>/^사장님\s*댓글\s*(등록|작성)하기$/.test(t)).length===1;if(answered===unanswered)continue;const id=ids[0],status=answered?'answered':'unanswered';if(found.has(id)&&found.get(id)!==status)ambiguous.add(id);found.set(id,status);break;}}return [...found].filter(([id])=>!ambiguous.has(id)).map(([id,status])=>({id,status}));}
 async function captureUi(){const states=snapshotReplyStates();if(states.length)await chrome.runtime.sendMessage({type:'latestUiState',states});}
 async function latestSyncScroll(replyDeadline=null){
  assertGuard();
  const state=await chrome.runtime.sendMessage({type:'autoStatus'});
  if(state?.error)throw Error(state.error);
  if(state?.active)throw Error('전체 수집을 먼저 중지하세요');
  const check=()=>{if(latestStop)throw Error('최근 리뷰 수집 중지 · 다시 실행해 주세요');assertGuard();};
  let p=await progress();
  await captureUi();
  const deadline=Number.isFinite(replyDeadline)?Math.min(Date.now()+240000,replyDeadline):Date.now()+240000;
  while(Date.now()<deadline){
   check();
   if(p.reached){await captureUi();return {ok:true,reason:'date',count:p.count};}
   const el=scroller();if(!el)throw Error('스크롤 영역 없음');
   const before={seen:p.seen,height:el.scrollHeight,top:el.scrollTop};
   const bottom=()=>el.scrollTop+el.clientHeight>=el.scrollHeight-5;
   status('최근 '+(p.days||7)+'일 리뷰 동기화 · '+p.count+'건');
   if(!bottom())el.scrollTop=Math.min(el.scrollHeight,el.scrollTop+Math.max(200,Math.floor(el.clientHeight*0.85)));
   await sleep(500);check();await captureUi();
   const waitUntil=Math.min(deadline,Date.now()+(bottom()?20000:1000));
   do{
    check();p=await progress();
    if(p.reached){await captureUi();return {ok:true,reason:'date',count:p.count};}
    if(p.seen>before.seen||el.scrollHeight>before.height){await captureUi();break;}
    if(Date.now()>=waitUntil){
     if(bottom()){await captureUi();return {ok:true,reason:'idle',count:p.count};}
     break;
    }
    await sleep(750);
   }while(true);
   if(!bottom()&&el.scrollTop===before.top&&el.scrollHeight===before.height&&p.seen===before.seen)
    return {ok:true,reason:'scroll_no_movement',count:p.count};
  }
  return {ok:true,reason:'time_limit',count:p.count};
 }
 // Bounded numeric diagnostic snapshot. Never return review IDs, text, URLs or customer data.
 function ksScrollSnap238(el,p){
  try{
   const n=x=>Number.isFinite(Number(x))?Math.round(Number(x)):null;
   const root=document.scrollingElement;
   return {target:el===root?'root':'nested',top:n(el.scrollTop),height:n(el.scrollHeight),client:n(el.clientHeight),rootTop:n(root?.scrollTop),rootHeight:n(root?.scrollHeight),rootClient:n(root?.clientHeight),seen:n(p.seen),count:n(p.count),captures:n(p.captures),markers:(document.body?.innerText||'').match(/리뷰번호\s*[:：]?\s*\d{8,}/g)?.length||0,visibility:['hidden','visible','prerender'].includes(document.visibilityState)?document.visibilityState:'unknown'};
  }catch{return null;}
 }
 function ksScrollRecord238(d,b,a){
  if(!b||!a)return;
  d.rounds++;
  if(a.top!==b.top)d.moved++;
  if(a.height!==b.height)d.heightChanges++;
  if(a.captures!==b.captures)d.captureChanges++;
  if(a.seen!==b.seen)d.seenChanges++;
  if(d.samples.length>=3)d.samples.splice(1,1);
  d.samples.push({before:b,after:a});
 }
 async function latestScroll(explicitSync=false,replyDeadline=null){
  if(explicitSync)return latestSyncScroll(replyDeadline);
  assertGuard();  const state=await chrome.runtime.sendMessage({type:'autoStatus'});
  if(state?.error)throw Error(state.error);
  if(state?.active)throw Error('전체 수집을 먼저 중지하세요');
  let p=await progress(),idle=0;await sleep(650);await captureUi();
  const diagnostics={schema:1,rounds:0,moved:0,heightChanges:0,captureChanges:0,seenChanges:0,samples:[]};
  const finish=reason=>({ok:true,reason,count:p.count,diagnostics});
  if(p.reached)return finish('date');
  for(let i=0;i<(p.days===30?76:24);i++){
   if(latestStop)throw Error('최근 리뷰 수집 중지 · 다시 실행해 주세요');
   const el=scroller();if(!el)throw Error('스크롤 영역 없음');
   const before={seen:p.seen,height:el.scrollHeight,top:el.scrollTop};
   const snap=ksScrollSnap238(el,p);
   status('최근 '+(p.days||7)+'일 리뷰 수집 중 · '+p.count+'건 · '+p.cutoff+' 이후');
   assertGuard();el.scrollTop=explicitSync?Math.min(el.scrollHeight,el.scrollTop+Math.max(200,Math.floor(el.clientHeight*0.85))):el.scrollHeight;
   await sleep(500);
   const started=Date.now();
   do{
    if(latestStop)throw Error('최근 리뷰 수집 중지 · 다시 실행해 주세요');
    p=await progress();
    if(p.reached){await sleep(400);await captureUi();status('최근 '+(p.days||7)+'일 수집 완료 · '+p.count+'건');ksScrollRecord238(diagnostics,snap,ksScrollSnap238(el,p));return finish('date');}
    if(p.seen!==before.seen||el.scrollHeight!==before.height)break;
    if(Date.now()-started>=2300)break;
    await sleep(400);
   }while(true);
   await captureUi();ksScrollRecord238(diagnostics,snap,ksScrollSnap238(el,p));const moved=el.scrollTop!==before.top;
   const atBottom=el.scrollTop+el.clientHeight>=el.scrollHeight-5;
   const changed=p.seen!==before.seen||el.scrollHeight!==before.height||moved;
   idle=!changed&&atBottom?idle+1:0;
   if(idle>=3){status('추가 신규 리뷰 없음 · '+p.count+'건 수집 · 화면 기준');return finish('idle');}
  }
  throw Error('최근 리뷰 자동 수집 한도 도달: 배민 화면에서 해당 기간 조회 후 다시 시도하세요');
 }
 chrome.runtime.onMessage.addListener((m,s,reply)=>{if(s.id!==chrome.runtime.id)return;if(m.type==='reviewGuard'){reply({ok:guard()&&!latestRunning&&!running});return false;}if(m.type!=='latestScroll')return;if(latestRunning||running){reply({error:'다른 수집 진행 중'});return}latestRunning=true;latestStop=false;(async()=>{try{reply(await latestScroll(m.explicitSync===true,Number.isFinite(m.replyDeadline)?m.replyDeadline:null))}catch(e){status('최근 리뷰 수집 중단 · '+e.message);reply({error:e.message})}finally{latestRunning=false}})();return true});
 if(document.body)run();else document.addEventListener('DOMContentLoaded',run,{once:true});
 setInterval(run,10000);
})();
