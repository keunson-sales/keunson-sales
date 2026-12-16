/* Baemin manual collection. Owner-only RPC, explicit requests and bounded visible-tab status checks. */
(function(){
'use strict';
const id='ksBaeminHealth263', account=document.getElementById('account'), who=document.getElementById('who'), header=document.querySelector('body>header>.flex'), headerTitle=header?.firstElementChild;
if(!account||!who||!headerTitle||document.getElementById(id))return;
const section=document.createElement('div');section.id=id;section.hidden=true;
const labels={ads:'광고',reviews:'리뷰·댓글',settlement:'주문·정산'};
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const styles=document.createElement('style');styles.textContent='#ksBaeminHealth263{display:flex;align-items:center;flex-wrap:wrap;gap:4px 9px;padding:0!important;margin:0!important;position:relative;flex:0 0 auto;border:0!important;box-shadow:none!important;background:transparent!important;min-height:0!important}#ksBaeminHealth263[hidden]{display:none!important}#ksBaeminHealth263 .ksHHead{display:flex;align-items:center;gap:4px;flex:none;margin:0}#ksBaeminHealth263 .ksHHead h2{margin:0!important;font-size:10px!important;font-weight:650;white-space:nowrap}#ksBaeminHealth263 .ksHRefresh{font-size:10px;color:#2563eb;background:transparent!important;border:0!important;box-shadow:none!important;padding:2px 3px!important;min-height:20px!important;white-space:nowrap}#ksBaeminHealth263 .ksHGrid{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#ksBaeminHealth263 .ksHItem{border:0!important;padding:0!important;display:inline-flex;align-items:center;gap:3px;font-size:11px;white-space:nowrap;cursor:pointer;background:none!important;box-shadow:none!important;color:var(--ks-text,#17243b);min-height:20px!important;border-radius:0!important}#ksBaeminHealth263 .ksHDot{flex:none;width:7px;height:7px;border-radius:50%;background:currentColor}#ksBaeminHealth263 .green{color:#047857}#ksBaeminHealth263 .orange{color:#b45309}#ksBaeminHealth263 .red{color:#b91c1c}#ksBaeminHealth263 .gray{color:var(--ks-muted,#64748b)}#ksBaeminHealth263 .ksHNote{font-size:10px;color:var(--ks-muted,#64748b);margin:4px 0}#ksBaeminHealth263 details{position:absolute;right:0;top:calc(100% + 5px);z-index:1000;width:min(420px,85vw);box-sizing:border-box;padding:10px 12px;border:1px solid var(--ks-line,#e2e8f0);border-radius:10px;background:var(--ks-surface,#fff);box-shadow:0 4px 14px #0002;font-size:11px;color:var(--ks-muted,#64748b);margin:0;white-space:normal}#ksBaeminHealth263 details p{font-size:11px!important;line-height:1.5!important}#ksBaeminHealth263 details:not([open]){display:none}#ksBaeminHealth263 details summary{cursor:pointer}#ksBaeminHealth263 details p{margin:4px 0;line-height:1.5}#ksBaeminHealth263 .ksHDetailToggle{font-size:10px!important;background:none!important;border:0!important;box-shadow:none!important;padding:2px 3px!important;min-height:20px!important;color:#64748b!important;margin-left:auto;white-space:nowrap}@media(min-width:1000px){#account:not(.hidden){flex-wrap:wrap;gap:4px 8px;justify-content:flex-end}#account #ksBaeminHealth263{flex-basis:100%;justify-content:flex-end}}@media(max-width:999px){#ksBaeminHealth263{margin-top:3px!important;gap:3px 5px}#ksBaeminHealth263 details{left:0;right:auto}#ksBaeminHealth263 .ksHGrid{gap:6px}#ksBaeminHealth263 .ksHRefresh{display:none}}@media(max-width:420px){#ksBaeminHealth263{gap:3px 6px}#ksBaeminHealth263 .ksHGrid{gap:6px}#ksBaeminHealth263 .ksHItem,#ksBaeminHealth263 .ksHHead h2{font-size:10px}#ksBaeminHealth263 .ksHRefresh{display:none}}';

styles.textContent+='#ksBaeminHealth263 .ksHCollect{border:0!important;border-radius:7px!important;background:#2563eb!important;color:#fff!important;font-size:12px!important;font-weight:650;padding:7px 12px!important;min-height:32px!important;cursor:pointer}#ksBaeminHealth263 .ksHCollect:disabled{opacity:.5;cursor:default}#ksBaeminHealth263 .ksHResult{white-space:pre-line;overflow-wrap:anywhere}#ksBaeminHealth263 .ksHItem[aria-pressed=true]{font-weight:700}';
document.head.append(styles);
const head=node('div',null,'ksHHead'), title=node('h2','배민 수집'), refresh=node('button','새로고침','ksHRefresh');refresh.type='button';head.append(title,refresh);
const grid=node('div',null,'ksHGrid'), note=node('p','자동수집 중지 · 버튼으로만 요청','ksHNote'), detail=node('details'), summary=node('summary','수동 수집'), detailBody=node('div'), result=node('p','','ksHResult'), collect=node('button','데이터 수집','ksHCollect'), toggle=node('button','상세 ▾','ksHDetailToggle');
collect.type=toggle.type='button';result.setAttribute('role','status');result.setAttribute('aria-live','polite');
toggle.setAttribute('aria-expanded','false');
function showDetail(open){detail.open=open;toggle.textContent=open?'닫기 ▴':'상세 ▾';toggle.setAttribute('aria-expanded',String(open))}
toggle.onclick=()=>showDetail(!detail.open);
detail.append(summary,detailBody,collect,result,note);
detail.addEventListener('toggle',()=>{toggle.textContent=detail.open?'닫기 ▴':'상세 ▾';toggle.setAttribute('aria-expanded',String(detail.open))});
section.append(head,grid,toggle,detail);
const mobile=window.matchMedia('(max-width:999px)');
function place(){const root=document.getElementById('filesView');if(root){root.prepend(section);return}if(mobile.matches)headerTitle.append(section);else account.append(section)}
place();mobile.addEventListener?.('change',place);
const dateTime=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미확인';
let owner='',busy=false,epoch=0,bound=false,last=0,selected='ads',rows=[],healthError=false,active=null,requestBusy=false,pollBusy=false,lastPoll=0,messages={};
const db=()=>window.__ksRealtimeClient||window.__ksSharedDb;
const visible=()=>!document.hidden&&!section.hidden&&!document.getElementById('app')?.classList.contains('hidden');
const storageKey=()=>id+':manual:'+owner;
const validTask=t=>Object.prototype.hasOwnProperty.call(labels,t);
function persist(){try{if(active)sessionStorage.setItem(storageKey(),JSON.stringify(active));else sessionStorage.removeItem(storageKey())}catch{}}
function restore(){try{const a=JSON.parse(sessionStorage.getItem(storageKey())||'null');return a&&validTask(a.task)&&typeof a.id==='string'&&/^[a-f0-9-]{36}$/i.test(a.id)?a:null}catch{return null}}
const accessCodes=new Set(['AUTH_OR_ACCESS_CHECK','ACCESS_REVIEW_REQUIRED','BAEMIN_ACCESS_REVIEW_REQUIRED','ACCESS_RESTRICTION_CONFIRMED','HTTP_401','HTTP_403','HTTP_429','UNEXPECTED_DESTINATION']);
const needsRecovery=r=>r?.state==='restricted'||accessCodes.has(r?.error_code);
function classify(r,task){
 if(r?.state==='running'&&Date.now()-Date.parse(r.last_attempt_at)<25*60000)return ['orange','수집 중'];
 if(active?.task===task){if(active.verify)return ['orange',active.state==='claimed'?'접근 복구 확인 중':'복구 확인 요청 대기'];if(active.state==='claimed'||r?.queue_state==='claimed')return ['orange','서버 실행 확인 중'];return ['gray','서버 실행 대기 중'];}
 if(r?.queue_state==='claimed')return ['orange','서버 실행 확인 중'];
 if(r?.queue_state==='pending')return ['gray','서버 실행 대기 중'];
 if(!r)return ['gray',healthError?'상태 조회 실패':'미확인'];
 if(['PORTAL_UNAVAILABLE','PORTAL_COOLDOWN'].includes(r.error_code))return ['orange','최근 서비스 오류'];
 if(r.state==='restricted'||accessCodes.has(r.error_code))return ['orange','배민 접근 제한·로그인 확인 필요'];
 if(r.state==='error')return [Number(r.consecutive_failures)>=5?'red':'orange','최근 수집 오류'];
 if(r.last_success_at||r.last_observed_at)return ['green','최근 수집 기록 있음'];
 if(r.collector_generation<17)return ['gray','서버 업데이트 필요'];
 return ['gray','수동 수집 대기'];
}
function render(){
 const map=new Map(rows.map(r=>[r.task,r]));grid.replaceChildren();detailBody.replaceChildren();
 for(const [task,name] of Object.entries(labels)){
  const [color,label]=classify(map.get(task),task),card=node('button',null,'ksHItem'),dot=node('span',null,'ksHDot '+color);card.type='button';dot.setAttribute('aria-hidden','true');card.append(dot,node('span',name));card.title=name+' · '+label;card.setAttribute('aria-label',name+' '+label);card.setAttribute('aria-pressed',String(selected===task));card.onclick=()=>{selected=task;render();showDetail(true)};grid.append(card);
 }
 const r=map.get(selected),[color,label]=classify(r,selected);
 summary.textContent=labels[selected]+' 수동 수집';
 detailBody.append(node('p',label,color));
 detailBody.append(node('p','최근 성공 '+dateTime(r?.last_success_at||r?.last_observed_at)+' · 최근 저장 '+dateTime(r?.last_uploaded_at)));
 if(r?.error_code&&r.error_code!=='REMOTE_PAUSED')detailBody.append(node('p','최근 상태: '+r.error_code));
 detailBody.append(node('p',selected==='settlement'?'전날까지 미수집·부분수집 주문만 확인합니다. 누락이 없으면 배민에 접속하지 않습니다. 1회 최대 3일 처리.':selected==='reviews'?'현재 리뷰와 댓글을 1회 수집합니다. 댓글을 자동 등록하지 않습니다.':'현재 광고 정보를 1회 조회합니다.'));
 if(r&&r.collector_generation<17)detailBody.append(node('p','수동 전용 서버 업데이트 적용 확인 전입니다.'));
 const other=rows.some(x=>x.queue_state==='claimed'||x.queue_state==='pending'||x.state==='running');
 collect.disabled=!!active||requestBusy||other||!owner;
 collect.textContent=requestBusy?'요청 확인 중':(active||other)?(active?.task===selected||r?.queue_state||r?.state==='running'?label:'다른 수집 요청 처리 중'):needsRecovery(r)?'접근 복구 확인':'데이터 수집';
 if(needsRecovery(r))detailBody.append(node('p','배민에서 허용된 접근 복구를 확인한 뒤 버튼으로 한 번 검증합니다. 정상 화면 확인 시 기존 보호 상태를 해제합니다.'));
 result.textContent=messages[selected]||'';
 note.textContent='자동수집·자동 재시도 중지 · '+(healthError?'상태 조회 실패':'상태 확인 '+dateTime(new Date().toISOString()));
}
function resultText(d,task,verify=false){
 const code=String(d?.code||'');
 if(d.state==='no_missing'||code==='NO_MISSING_DATES')return '모든 주문정산 데이터가 수집되었습니다. 배민 접속 없음.';
 if(d.state==='update_pending')return '필요한 서버 업데이트가 아직 확인되지 않았습니다. 요청하지 않았습니다.';
 if(d.state==='confirmation_required')return '배민의 허용된 접근 복구 확인이 필요합니다.';
 if(verify){
  if(code==='ACCESS_VERIFIED_MANUAL_ONLY'||code==='NO_ACCESS_HOLD')return '접근 복구 확인 완료 · 이전 보호 상태 해제. 데이터 수집 버튼을 눌러 수집해 주세요.';
  if(['ACCESS_HOLD_COOLDOWN','VERIFICATION_COOLDOWN'].includes(code))return '접근 확인 대기 조건이 아직 충족되지 않았습니다. 이번 요청은 접속하지 않았습니다.';
  if(d.state==='pending'||d.state==='claimed')return '접근 복구 확인 요청 · '+(d.state==='pending'?'실행 대기':'서버 확인 중');
  if(d.state==='failed'){const hits=d.diagnostic?.evidence?.auth_matches;return '정상 접근 복구를 확인하지 못했습니다. ('+code+')'+(Array.isArray(hits)&&hits.length?' · '+hits.join(', '):'');}
 }
 if(d.state==='busy')return '다른 수집 요청이 진행 중입니다. 중복 요청하지 않았습니다.';
 if(d.state==='expired')return '서버가 요청을 받지 못해 만료되었습니다. 실행 완료가 아닙니다.';
 if(d.state==='unknown')return '서버 실행 결과를 확인하지 못했습니다. 최근 저장 및 누락 여부를 확인해 주세요.';
 if(d.state==='pending'||d.state==='claimed')return (d.state==='pending'?'서버 요청 등록 · 실행 대기 중 (수집 시작 전)':'서버 요청 수신 · 실제 수집 시작 여부 확인 중')+(Number.isFinite(d.remaining_orders)?' · 미수집 '+d.remaining_orders+'건':'');
 if(code==='PORTAL_UNAVAILABLE')return '배민 서비스 화면을 확인하지 못했습니다. 일시 오류로 기록했습니다. 추가 서비스 오류 대기시간은 없으며 자동 재시도하지 않습니다.';
 if(code==='PORTAL_COOLDOWN')return '이전 수집기 버전의 서비스 오류 대기 응답입니다. 새 수집기 적용 여부를 확인해 주세요.';
 if(code==='COOLDOWN')return '최근 수집 요청 이후 5분 이내입니다. 자동 재시도하지 않습니다.';
 if(accessCodes.has(code))return '배민 접근 제한 또는 로그인 확인 필요 · 이번 수집 중단. 허용된 접근 복구 확인 후 다시 요청해 주세요. ('+code+')';
 const changed=Number.isFinite(d.changed)?' · 저장 '+d.changed+'건':'';
 const remaining=Number.isFinite(d.remaining_orders)?' · 남은 '+d.remaining_orders+'건'+(Number.isFinite(d.remaining_days)?' / '+d.remaining_days+'일':''):'';
 if(code==='SETTLEMENT_BACKLOG_REMAINS'||code==='SETTLEMENT_PARTIAL')return '일부 수집'+changed+remaining+'\n잔여 자료는 확인 후 다시 데이터 수집을 눌러 주세요.';
 if(d.state==='done')return (task==='ads'?'광고 조회 완료 · 저장 시각 별도 확인':'수집 완료')+changed+remaining;
 return '수집 실패'+changed+remaining+(code?' ('+code+')':'')+' · 자동 재시도 없음';
}
async function load(force=false){
 if(!owner||!visible()||busy||(!force&&Date.now()-last<60000))return;
 busy=true;const n=epoch;
 try{const {data,error}=await db().rpc('ks_baemin_home_health_v1');if(n!==epoch)return;healthError=!!error||!Array.isArray(data)||!data.length;if(!healthError)rows=data;render()}
 catch{if(n===epoch){healthError=true;render()}}
 finally{busy=false;last=Date.now()}
}
async function checkRequest(force=false){
 if(!active||!owner||!visible()||pollBusy||(!force&&Date.now()-lastPoll<10000))return;
 pollBusy=true;lastPoll=Date.now();const n=epoch,a=active;
 try{const {data,error}=await db().rpc(a.verify?'ks_baemin_verify_v1':'ks_baemin_manual_v1',a.verify?{p_task:a.task,p_confirmed:false,p_request_id:a.id}:{p_task:a.task,p_request_id:a.id});if(n!==epoch||active?.id!==a.id)return;
  if(error||!data||typeof data.state!=='string'){messages[a.task]='수집 결과 조회 실패 · 완료 여부 미확인';return}
  messages[a.task]=resultText(data,a.task,!!a.verify);
  if(['pending','claimed'].includes(data.state)){const moved=active.state!==data.state;active.state=data.state;persist();if(moved)void load(true)}else{active=null;persist();void load(true)}
 }catch{if(n===epoch)messages[a.task]='수집 결과 조회 실패 · 완료 여부 미확인'}
 finally{pollBusy=false;if(n===epoch)render()}
}
collect.onclick=async()=>{
 if(!owner||requestBusy||active||collect.disabled)return;
 const task=selected,n=epoch,verify=needsRecovery(rows.find(r=>r.task===task));
 if(verify&&!window.confirm('배민에서 허용된 자동수집 접근이 복구된 것을 확인했나요? 확인한 경우에만 현재 상태를 한 번 검증합니다. 정상 접근 확인 전에는 데이터를 수집하지 않습니다.'))return;
 requestBusy=true;messages[task]=verify?'접근 복구 검증 요청 중':'미수집 및 서버 상태 확인 중';render();
 try{
  const {data,error}=await db().rpc(verify?'ks_baemin_verify_v1':'ks_baemin_manual_v1',verify?{p_task:task,p_confirmed:true,p_request_id:null}:{p_task:task,p_request_id:null});
  if(n!==epoch)return;
  if(error||!data||typeof data.state!=='string'){messages[task]='요청 결과 미확인 · 상태를 확인한 뒤 다시 요청해 주세요.';void load(true);return}
  messages[task]=resultText(data,task,verify);
  if(data.state==='pending'&&typeof data.id==='string'){active={task,id:data.id,state:'pending',verify};persist();lastPoll=0;void checkRequest(true)}
 }catch{if(n===epoch){messages[task]='요청 결과 미확인 · 상태를 확인한 뒤 다시 요청해 주세요.';void load(true)}}
 finally{requestBusy=false;if(n===epoch)render()}
};
function session(s){
 const uid=s?.user?.id||'',isOwner=!!uid&&String(s?.user?.email||'').toLowerCase()==='fcorea@naver.com';
 if((isOwner?uid:'')===owner)return;
 owner=isOwner?uid:'';epoch++;last=0;lastPoll=0;rows=[];messages={};healthError=false;section.hidden=!owner;active=owner?restore():null;
 if(active){selected=active.task;messages[selected]='기존 수집 요청 결과 확인 중'}
 render();if(owner)setTimeout(()=>{load(true);checkRequest(true)},0);
}
function bind(){if(bound||!db())return;bound=true;db().auth.onAuthStateChange((_e,s)=>session(s));db().auth.getSession().then(({data})=>session(data?.session)).catch(()=>{})}
refresh.onclick=()=>{load(true);checkRequest(true)};
document.querySelectorAll('[data-main-tab]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>{load();checkRequest()},0)));
document.addEventListener('visibilitychange',()=>{if(!document.hidden){load();checkRequest(true)}});
window.addEventListener('load',bind);bind();setInterval(()=>{bind();load();if(active)checkRequest()},10000);
})();
