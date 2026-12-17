(()=>{
'use strict';
const groups=[["매출",[["sales_goal","매출 목표 달성 (GPT 최초 예상 기준)"],["sales_drop","매출 급감"],["daily_report","일일 경영실적"]]],["리뷰",[["low_review","3점 이하 리뷰"],["rating_change","평균 별점 변경 (저장 리뷰)"],["reply_result","답글 등록 결과"],["new_review","일반 신규 리뷰"]]],["운영",[["congestion","매장 혼잡도 · 24시간"],["ad_anomaly","광고 효율 이상"],["inventory_low","재고 부족"],["operation_schedule","납부 및 운영 일정"],["weather_alert","물류 기상 위험 (예보)"]]],["시스템",[["pc_offline","매장 PC 연결 끊김"],["collection_failure","자동수집 실패"],["update_result","업데이트 결과 (정상 보고 기준)"]]]];
const defaults=Object.freeze({"sales_goal":true,"sales_drop":true,"congestion":true,"daily_report":true,"low_review":true,"rating_change":true,"reply_result":true,"ad_anomaly":true,"inventory_low":true,"operation_schedule":true,"weather_alert":true,"pc_offline":true,"collection_failure":true,"new_review":false,"update_result":false,"quiet_hours":true});
const $=id=>document.getElementById(id);
let owner=null,dialog=null,registration=null,installPrompt=null,busy=false;
const regPromise='serviceWorker' in navigator?navigator.serviceWorker.register('./ks-pwa-sw-v1.js',{scope:'./'}).then(r=>registration=r).catch(()=>null):Promise.resolve(null);
function readSettings(){let r={};try{r=JSON.parse(localStorage.getItem('ks-pwa-prefs-v1:'+owner)||'{}')||{};}catch{}return Object.fromEntries(Object.keys(defaults).map(k=>[k,typeof r[k]==='boolean'?r[k]:defaults[k]]));}
function saveSettings(s){localStorage.setItem('ks-pwa-prefs-v1:'+owner,JSON.stringify(s));}
async function checkOwner(){const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db?.auth)return null;try{const a=await db.auth.getSession(),u=a.data?.session?.user?.id;if(a.error||!u)return null;const o=await db.rpc('store_owner_id');return !o.error&&o.data===u?u:null;}catch{return null;}}
function standalone(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
function status(t){if($('ksPwaStatus'))$('ksPwaStatus').textContent=t;}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function button(label,fn,cls='secondary'){const n=node('button',label,cls);n.type='button';n.addEventListener('click',fn);return n;}

const liveKinds=new Set([...groups.flatMap(g=>g[1].map(x=>x[0])),"quiet_hours"]);
let remoteKey=null,remoteRegistered=false,remoteOwner=null,remoteEpoch=0,saveQueue=Promise.resolve();
function deviceId(){
 const k="ks-pwa-device-v1:"+owner;let id=localStorage.getItem(k);
 if(!id){id=crypto.randomUUID();localStorage.setItem(k,id);}
 return id;
}
async function remote(action,payload={},id=null){
 const db=window.__ksSharedDb||window.__ksRealtimeClient;
 if(!owner||!db?.functions)throw Error("OWNER_REQUIRED");
 const body={action,device_id:id||deviceId(),...payload};
 const r=await db.functions.invoke("ks-push-alerts-v1",{body});
 if(r.error||!r.data?.ok)throw Error(r.data?.code||"PUSH_REQUEST_FAILED");
 return r.data;
}
function remoteStatus(t){const n=$("ksPwaRemoteStatus");if(n)n.textContent=t;}
function controls(){
 const a=$("ksPwaEnable"),b=$("ksPwaDisable"),c=$("ksPwaServerTest");
 if(a)a.disabled=busy||!remoteKey||!registration?.active||!registration.pushManager;
 if(b)b.disabled=busy||!remoteRegistered;
 if(c)c.disabled=busy||!remoteRegistered;
}
function decodeKey(k){return Uint8Array.from(atob(k.replace(/-/g,"+").replace(/_/g,"/")+"=".repeat((4-k.length%4)%4)),c=>c.charCodeAt(0));}
function listStatus(t){const n=$("ksPwaListStatus");if(n)n.textContent=t;}
function noticeRoute(body='',tag='',kind=''){
 const x=String(body)+' '+String(tag)+' '+String(kind);
 if(['pc_offline','collection_failure','update_result'].includes(kind)||/v2:incident:|v2:update\.|collect:|pc:|매장 PC|수집 상태|수집 장애|정상 복구|업데이트 결과/i.test(x))return 'server';
 if(kind==='inventory_low'||/v2:inventory\.|실사 재고|재고 부족/i.test(x))return 'inventory';
 if(kind==='weather_alert'||/v2:weather\.|물류.*(?:예보|기상|위험)/i.test(x))return 'weather';
 if(kind==='congestion'||/v1:congestion:|매장 (?:매우 )?혼잡|매장 혼잡도 정상 복귀/.test(x))return 'congestion';
 if(['sales_goal','sales_drop'].includes(kind)||/v2:sales\.|혼잡|매출 목표|매출 급감|매출 감소 확인|sales_goal|sales_drop|congestion/i.test(x))return 'live';
 if(['daily_report','operation_schedule'].includes(kind)||/임대료|수도계량기|납부|schedule:|operation_schedule|경영실적|daily_report/i.test(x))return 'home';
 if(kind==='ad_anomaly'||/v2:ad\.|광고 효율|ad_anomaly/i.test(x))return 'ads';
 if(['low_review','new_review','reply_result','rating_change'].includes(kind)||/리뷰|답글|댓글|review|reply|별점/i.test(x)){
  if(/배민|baemin/i.test(x))return 'baemin';
  if(/쿠팡|coupang/i.test(x))return 'coupang';
  if(/요기요|yogiyo/i.test(x))return 'yogiyo';
  return 'reviews';
 }
 return 'notifications';
}
const routeNames=new Set(['baemin','coupang','yogiyo','reviews','live','congestion','home','ads','server','inventory','weather','notifications']);
let routePending=null,routeRunning=false;
function requestNoticeRoute(value){
 routePending=routeNames.has(value)?value:'notifications';
 void consumeNoticeRoute();
}
async function consumeNoticeRoute(){
 if(routeRunning||!routePending||!isSignedIn()||document.readyState!=='complete')return;
 routeRunning=true;
 try{
  if(!await checkOwner()||!isSignedIn()){routePending=null;return;}
  const r=routePending;routePending=null;
  const sub={baemin:'cpBaemin',coupang:'cpCoupang',yogiyo:'ygTab',reviews:'rhTab'}[r];
  const main=sub?'review':(r==='live'||r==='congestion')?'realtime':r==='home'?'home':r==='ads'?'sales':r==='server'?'files':r==='inventory'?'purchase':r==='weather'?'ai':null;
  const tab=main&&document.querySelector('[data-main-tab="'+main+'"]');
  if(!tab||(sub&&!$(sub)?.onclick)){await open();return}
  if(dialog?.open)dialog.close();
  tab.click();
  if(sub){$(sub).click();if(r==='baemin')$('rvReload')?.click();}
  if(r==='ads')Array.from(document.querySelectorAll('.ks1493nav button')).find(b=>b.textContent.trim()==='광고분석')?.click();
  window.scrollTo(0,0);
  if(r==='congestion'){
   for(let i=0;i<30;i++){
    const b=$('ksCongestionHeader285');
    if(b&&!b.hidden){b.click();return;}
    await new Promise(resolve=>setTimeout(resolve,250));
   }
   await open();return;
  }
  if(r==='inventory'){document.querySelector('#invTabs251 [data-inv-mode="stock"]')?.click();$('ksInv251')?.scrollIntoView({block:'start'});}
  if(r==='server'){document.querySelectorAll('#ksNaverWorkspace273 .nvTabs button')[1]?.click();$('ksNaverWorkspace273')?.scrollIntoView({block:'start'});}
  if(r==='weather')$('ksLogisticsBrief217')?.scrollIntoView({block:'start'});
 }catch{routePending=null;await open()}finally{routeRunning=false;if(routePending&&isSignedIn())void consumeNoticeRoute();}
}

function displayHistory(result){
 const host=$("ksPwaHistory");if(!host)return;host.replaceChildren();
 const list=result.history||[];
 listStatus((result.registered?"이 기기 연결됨":"이 기기 미등록")+" · 최근 "+list.length+"건 · "+new Date().toLocaleTimeString("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit"})+" 확인");
 if(!list.length){host.append(node("p",result.registered?"아직 실제 매장 이벤트 발송 내역이 없습니다.":"알림 설정에서 원격 알림을 연결해 주세요."));return;}
 const labels={accepted:"발송 서비스 접수",failed:"실패",expired:"구독 만료",uncertain:"결과 미확인",sending:"처리 결과 확인 필요"};
 for(const h of list){
  const row=node("div",undefined,"ksPwaLine");
  const left=node("div");const kindLabel=groups.flatMap(g=>g[1]).find(item=>item[0]===h.kind)?.[1];left.append(node("span",h.body||"알림"),node("p",(kindLabel?kindLabel+" · ":"")+new Date(h.checked_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})));
  row.append(left,node("span",labels[h.state]||"확인 필요"));const dest=noticeRoute(h.body,"",h.kind);if(dest!=="notifications"){row.append(button("바로가기",()=>requestNoticeRoute(dest)));}host.append(row);
 }
}
async function refreshRemote(init=false){
 const epoch=remoteEpoch,u=owner;
 try{
  if(init){
   await regPromise;
   const k=await remote("public_key");
   if(epoch!==remoteEpoch||u!==owner)return;
   remoteKey=decodeKey(k.public_key);
  }
  const r=await remote("status");
  if(epoch!==remoteEpoch||u!==owner)return;
  const sub=await registration?.pushManager?.getSubscription();
  if(epoch!==remoteEpoch||u!==owner)return;
  remoteRegistered=!!r.registered;
  remoteOwner=u;
  if(r.registered&&!sub)remoteStatus("서버 등록은 있으나 이 기기 구독이 없습니다. 원격 알림을 다시 연결하세요.");
  else if(r.registered)remoteStatus("이 기기 원격 알림 연결됨. 발송 서비스 접수와 실제 기기 표시는 구분됩니다.");
  else remoteStatus("아직 이 기기는 원격 알림 미등록입니다. 원격 알림 연결을 눌러 주세요.");
  const h=r.worker,n=$("ksPwaWorker");if(n)n.textContent=h?"네이버 연동 최근 확인: "+new Date(h.checked_at).toLocaleString("ko-KR",{timeZone:"Asia/Seoul"})+" · "+(h.state==="ok"&&Date.now()-Date.parse(h.checked_at)<900000?"정상":"확인 필요"):"네이버 발송 작업 확인 전";
  displayHistory(r);
 }catch{if(epoch===remoteEpoch&&u===owner){remoteStatus("원격 알림 서비스 확인 실패 · 잠시 후 다시 열어 주세요.");listStatus("발송 내역 조회 실패 · 새로고침을 눌러 주세요.");}}
 finally{controls();}
}
function saveRemoteSettings(){
 const u=owner;
 if(!remoteRegistered||remoteOwner!==u)return;
 saveQueue=saveQueue.catch(()=>{}).then(async()=>{
  if(!owner||owner!==u||!remoteRegistered)return;
  try{await remote("prefs",{prefs:readSettings()});if(owner===u)status("이 기기 및 서버에 설정 저장됨");}
  catch{if(owner===u)status("기기 설정은 저장됐으나 서버 저장 실패 · 원격 알림 연결을 다시 눌러 주세요.");}
 });
}
async function enableRemote(){
 if(busy||!owner||!remoteKey||!registration?.active)return;
 if(/iPhone|iPad|iPod/i.test(navigator.userAgent)&&!standalone()){remoteStatus("아이폰 Safari에서 홈 화면에 추가한 경영관리 앱으로 실행하세요.");return;}
 busy=true;controls();
 try{
  if(!registration.pushManager)throw Error("PUSH_UNSUPPORTED");
  let sub=await registration.pushManager.getSubscription();
  if(sub){
   const oldKey=sub.options?.applicationServerKey;
   if(oldKey&&String(new Uint8Array(oldKey))!==String(remoteKey)){await sub.unsubscribe();sub=null;}
  }
  if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:remoteKey});
  await remote("register",{subscription:sub.toJSON(),prefs:readSettings()});
  remoteRegistered=true;remoteOwner=owner;
  remoteStatus("원격 알림 연결 완료 · 서버 발송 테스트를 눌러 실제 수신을 확인하세요.");
  await refreshRemote();
 }catch{remoteStatus("원격 알림 연결 실패 · 홈 화면 앱, 알림 권한, 인터넷을 확인하고 다시 시도하세요.");}
 finally{busy=false;controls();}
}
async function disableRemote(){
 if(busy||!owner)return;busy=true;controls();
 try{
  await remote("disable");remoteRegistered=false;
  const sub=await registration?.pushManager?.getSubscription();if(sub)await sub.unsubscribe();
  remoteStatus("이 기기의 원격 알림 연결 해제 완료");await refreshRemote();
 }catch{remoteStatus("연결 해제를 확인하지 못했습니다. 다시 시도하세요.");}
 finally{busy=false;controls();}
}
async function serverTest(){
 if(busy||!remoteRegistered||!owner)return;busy=true;controls();
 try{await remote("test");remoteStatus("서버가 푸시 서비스에 테스트 발송을 접수했습니다. 기기 화면에서 수신을 확인하세요.");}
 catch{remoteStatus("테스트 발송 확인 실패 · 1분 후 다시 시도하고 기기 권한을 확인하세요.");}
 finally{busy=false;controls();}
}
function line(key,label,prefs){
 const l=node("label",undefined,"ksPwaLine");l.append(node("span",label+(liveKinds.has(key)?"":" · 발송 준비 중")));
 const c=node("input");c.type="checkbox";c.checked=prefs[key];
 c.addEventListener("change",()=>{if(!owner)return;try{const v=readSettings();v[key]=c.checked;saveSettings(v);status(remoteRegistered?"기기 저장 완료 · 서버 저장 중":"기기 설정 저장됨 · 원격 알림 연결 시 반영");saveRemoteSettings();}catch{c.checked=!c.checked;status("설정 저장 실패");}});
 l.append(c);return l;
}
function isSignedIn(){const a=$('app');return !!a&&!a.classList.contains('hidden')&&!a.hidden;}
async function test(){if(!owner||!isSignedIn()||busy)return;busy=true;try{
 if(!('Notification'in window)||!('serviceWorker'in navigator)){status('이 브라우저에서 알림을 지원하지 않습니다. 아이폰은 홈 화면 앱에서 실행하세요.');return;}
 if(!registration?.active){status('알림 서비스 준비 중입니다. 앱을 다시 열고 테스트하세요.');return;}
 const permission=await Notification.requestPermission();if(permission!=='granted'){status('알림 권한이 허용되지 않았습니다. 아이폰 설정을 확인하세요.');return;}
 await registration.showNotification('큰손닭강정 경영관리',{body:'이 기기의 알림 표시 테스트입니다. 실제 매장 이벤트나 서버 발송이 아닙니다.',icon:'./pwa-icon-192.png',tag:'ks-local-test',data:{open:'notifications'}});
 status('기기 자체 알림 표시 요청 완료 · 서버 발송 테스트와 별개입니다');
 }catch{status('알림 테스트 실패 · 홈 화면 앱 및 기기 권한 확인');}finally{busy=false;}}
async function open(){if(!isSignedIn())return;const u=await checkOwner();if(!isSignedIn()||!u){owner=null;return;}owner=u;
 if(dialog?.open)return;
 remoteEpoch++;remoteKey=null;remoteRegistered=false;remoteOwner=null;
 if(!dialog){dialog=node('dialog');dialog.id='ksPwaDialog';document.body.append(dialog);}
 dialog.replaceChildren();
 const header=node('div',undefined,'ksPwaHeader');header.append(node('h2','알림'),button('닫기',()=>dialog.close()));dialog.append(header);
 dialog.append(node('p','원격 알림 3차: 매출·리뷰·운영·시스템 14개 항목 연동. 확인된 자료만 발송하며 서버 상태·복구 알림을 제공합니다.','ksPwaNotice'));
 dialog.append(node('p',standalone()?'홈 화면 앱으로 실행 중':'아이폰: Safari 공유 → 홈 화면에 추가 → 앱으로 열기.'));
 const actions=node('div',undefined,'ksPwaButtons');
 if(installPrompt)actions.append(button('앱 설치',async()=>{const p=installPrompt;installPrompt=null;if(p)await p.prompt();}));
 actions.append(button('기기 알림 테스트',test),button('기본 설정 복원',()=>{try{saveSettings({...defaults});saveRemoteSettings();dialog.close();open();}catch{status('저장 실패');}}));dialog.append(actions);
 const remoteActions=node("div",undefined,"ksPwaButtons");
 for(const [id,label,fn] of [["ksPwaEnable","원격 알림 연결",enableRemote],["ksPwaServerTest","서버 발송 테스트",serverTest],["ksPwaDisable","연결 해제",disableRemote],["ksPwaRefresh","상태 새로고침",()=>refreshRemote(!remoteKey)]]){
  const b=button(label,fn);b.id=id;remoteActions.append(b);
 }
 dialog.append(remoteActions);
 const remoteText=node("p","서버 연결 상태 확인 중","ksPwaNotice");remoteText.id="ksPwaRemoteStatus";remoteText.setAttribute("role","status");dialog.append(remoteText);
 const worker=node("p","네이버 발송 작업 확인 중");worker.id="ksPwaWorker";dialog.append(worker);
 const p=node('p','설정은 기기별로 저장됩니다. 원격 알림 연결 시 서버에도 반영합니다.');p.id='ksPwaStatus';p.setAttribute('role','status');dialog.append(p);
 const prefs=readSettings();for(const [title,items]of groups){dialog.append(node('h3',title));for(const [k,label]of items)dialog.append(line(k,label,prefs));}
 dialog.append(node('h3','야간 설정'),line('quiet_hours','00:00~07:00 일반 알림 제한',prefs),node('p','일반 알림은 07시 이후 발송합니다. 매장 혼잡·수집 장애·PC 통신 중단·복구 등 긴급 알림은 야간에도 발송합니다.'));
 const settings=node('section');settings.id='ksPwaSettingsPanel';
 while(header.nextSibling)settings.append(header.nextSibling);
 const tabs=node('div',undefined,'ksPwaButtons');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','알림 화면 선택');
 const inbox=node('section');inbox.id='ksPwaInboxPanel';
 const listButton=button('알림 목록',()=>switchPanel(true)),settingsButton=button('알림 설정',()=>switchPanel(false));
 function switchPanel(showList){
  inbox.hidden=!showList;settings.hidden=showList;
  listButton.setAttribute('aria-pressed',String(showList));settingsButton.setAttribute('aria-pressed',String(!showList));
  for(const [b,active] of [[listButton,showList],[settingsButton,!showList]]){b.style.fontWeight=active?'700':'400';b.style.borderBottom=active?'2px solid currentColor':'';}
  dialog.scrollTop=0;
 }
 tabs.append(listButton,settingsButton);dialog.append(tabs);
 const listHead=node('div',undefined,'ksPwaHeader');listHead.append(node('h3','최근 알림'),button('새로고침',()=>refreshRemote(!remoteKey)));inbox.append(listHead);
 const listState=node('p','발송 내역 확인 중','ksPwaNotice');listState.id='ksPwaListStatus';listState.setAttribute('role','status');inbox.append(listState);
 inbox.append(node('p','최근 서버 발송 내역 최대 20건입니다. 발송 서비스 접수는 실제 기기 표시와 다르며, 테스트 알림은 이 목록에 기록되지 않습니다.'));
 const hist=node('div');hist.id='ksPwaHistory';inbox.append(hist);
 dialog.append(inbox,settings);switchPanel(true);
 dialog.showModal();controls();refreshRemote(true);
}
function mount(){const host=$('ksHeaderActions');if(!host)return;let b=$('ksPwaOpen');if(!b){b=button('',open,'ks-header-icon');b.id='ksPwaOpen';b.title='알림';b.setAttribute('aria-label','경영관리 알림');b.setAttribute('aria-haspopup','dialog');b.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/></svg>';host.append(b);}b.hidden=!isSignedIn();if(!isSignedIn()){owner=null;if(dialog?.open)dialog.close();}}
function boot(){mount();const a=$('app');if(a)new MutationObserver(mount).observe(a,{attributes:true,attributeFilter:['class','hidden']});$('logout')?.addEventListener('click',()=>{if(owner){remote('disable').catch(()=>{});registration?.pushManager?.getSubscription().then(s=>s?.unsubscribe()).catch(()=>{});}remoteEpoch++;remoteRegistered=false;remoteKey=null;owner=null;if(dialog?.open)dialog.close();},true);const url=new URL(location.href);if(url.searchParams.has('ksNotifications')){const r=url.searchParams.get('ksNoticeRoute')||'notifications';url.searchParams.delete('ksNotifications');url.searchParams.delete('ksNoticeRoute');history.replaceState(history.state,'',url);requestNoticeRoute(r);}if(a)new MutationObserver(()=>{if(isSignedIn()&&routePending)void consumeNoticeRoute();}).observe(a,{attributes:true,attributeFilter:['class','hidden']});window.addEventListener('load',()=>{void consumeNoticeRoute();},{once:true});}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='KS_OPEN_NOTIFICATIONS')requestNoticeRoute(e.data.route||'notifications');});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();