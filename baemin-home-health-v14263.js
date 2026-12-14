/* Baemin home collection health. Owner-only RPC; three rows, visible-tab polling. */
(function(){
'use strict';
const id='ksBaeminHealth263', account=document.getElementById('account'), who=document.getElementById('who'), header=document.querySelector('body>header>.flex'), headerTitle=header?.firstElementChild;
if(!account||!who||!headerTitle||document.getElementById(id))return;
const section=document.createElement('div');section.id=id;section.hidden=true;
const labels={ads:['광고','매시 50분'],reviews:['리뷰·댓글','매시 00·30분 / 04시 동기화'],settlement:['주문·정산','05시 / 일시 오류 시 1시간 후']};
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!=null)e.textContent=txt;if(cls)e.className=cls;return e};
const styles=document.createElement('style');styles.textContent='#ksBaeminHealth263{display:flex;align-items:center;flex-wrap:wrap;gap:4px 9px;padding:0!important;margin:0!important;position:relative;flex:0 0 auto;border:0!important;box-shadow:none!important;background:transparent!important;min-height:0!important}#ksBaeminHealth263[hidden]{display:none!important}#ksBaeminHealth263 .ksHHead{display:flex;align-items:center;gap:4px;flex:none;margin:0}#ksBaeminHealth263 .ksHHead h2{margin:0!important;font-size:10px!important;font-weight:650;white-space:nowrap}#ksBaeminHealth263 .ksHRefresh{font-size:10px;color:#2563eb;background:transparent!important;border:0!important;box-shadow:none!important;padding:2px 3px!important;min-height:20px!important;white-space:nowrap}#ksBaeminHealth263 .ksHGrid{display:flex;align-items:center;gap:10px;flex-wrap:wrap}#ksBaeminHealth263 .ksHItem{border:0!important;padding:0!important;display:inline-flex;align-items:center;gap:3px;font-size:11px;white-space:nowrap;cursor:pointer;background:none!important;box-shadow:none!important;color:var(--ks-text,#17243b);min-height:20px!important;border-radius:0!important}#ksBaeminHealth263 .ksHDot{flex:none;width:7px;height:7px;border-radius:50%;background:currentColor}#ksBaeminHealth263 .green{color:#047857}#ksBaeminHealth263 .orange{color:#b45309}#ksBaeminHealth263 .red{color:#b91c1c}#ksBaeminHealth263 .gray{color:var(--ks-muted,#64748b)}#ksBaeminHealth263 .ksHNote{font-size:10px;color:var(--ks-muted,#64748b);margin:4px 0}#ksBaeminHealth263 details{position:absolute;right:0;top:calc(100% + 5px);z-index:1000;width:min(420px,85vw);box-sizing:border-box;padding:10px 12px;border:1px solid var(--ks-line,#e2e8f0);border-radius:10px;background:var(--ks-surface,#fff);box-shadow:0 4px 14px #0002;font-size:11px;color:var(--ks-muted,#64748b);margin:0;white-space:normal}#ksBaeminHealth263 details p{font-size:11px!important;line-height:1.5!important}#ksBaeminHealth263 details:not([open]){display:none}#ksBaeminHealth263 details summary{cursor:pointer}#ksBaeminHealth263 details p{margin:4px 0;line-height:1.5}#ksBaeminHealth263 .ksHDetailToggle{font-size:10px!important;background:none!important;border:0!important;box-shadow:none!important;padding:2px 3px!important;min-height:20px!important;color:#64748b!important;margin-left:auto;white-space:nowrap}@media(min-width:1000px){#account:not(.hidden){flex-wrap:wrap;gap:4px 8px;justify-content:flex-end}#account #ksBaeminHealth263{flex-basis:100%;justify-content:flex-end}}@media(max-width:999px){#ksBaeminHealth263{margin-top:3px!important;gap:3px 5px}#ksBaeminHealth263 details{left:0;right:auto}#ksBaeminHealth263 .ksHGrid{gap:6px}#ksBaeminHealth263 .ksHRefresh{display:none}}@media(max-width:420px){#ksBaeminHealth263{gap:3px 6px}#ksBaeminHealth263 .ksHGrid{gap:6px}#ksBaeminHealth263 .ksHItem,#ksBaeminHealth263 .ksHHead h2{font-size:10px}#ksBaeminHealth263 .ksHRefresh{display:none}}';
document.head.append(styles);
const head=node('div',null,'ksHHead'), title=node('h2','배민 자동수집'), refresh=node('button','새로고침','ksHRefresh');refresh.type='button';head.append(title,refresh);
const grid=node('div',null,'ksHGrid'), note=node('p','조회 대기','ksHNote'), detail=node('details'), summary=node('summary','상세 상태'), detailBody=node('div');const toggle=node('button','상세 ▾','ksHDetailToggle');toggle.type='button';toggle.setAttribute('aria-expanded','false');function showDetail(open){detail.open=open;toggle.textContent=open?'닫기 ▴':'상세 ▾';toggle.setAttribute('aria-expanded',String(open))}toggle.onclick=()=>showDetail(!detail.open);detail.append(summary,detailBody,note);detail.addEventListener('toggle',()=>{toggle.textContent=detail.open?'닫기 ▴':'상세 ▾';toggle.setAttribute('aria-expanded',String(detail.open))});section.append(head,grid,toggle,detail);const mobile=window.matchMedia('(max-width:999px)');function place(){if(mobile.matches){headerTitle.append(section)}else{account.append(section)}}place();mobile.addEventListener?.('change',place);
const dateTime=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미확인';
const ms=t=>typeof t==='string'?Date.parse(t):NaN;
function previousDue(task,now){
 const k=new Date(now+9*3600000);k.setUTCSeconds(0,0);
 if(task==='ads'){if(k.getUTCMinutes()<50)k.setUTCHours(k.getUTCHours()-1);k.setUTCMinutes(50)}
 else if(task==='reviews')k.setUTCMinutes(k.getUTCMinutes()<30?0:30);
 else{k.setUTCHours(5,0,0,0);if(k.getTime()>now+9*3600000)k.setUTCDate(k.getUTCDate()-1)}
 return k.getTime()-9*3600000;
}
function classify(r,now){
 if(!r)return ['gray','미확인'];
 const count=Number.isSafeInteger(r.consecutive_failures)?r.consecutive_failures:null;
 const queued=r.queue_state==='pending'&&r.queue_action==='test', claimed=r.queue_state==='claimed'&&r.queue_action==='test';
 const running=(r.state==='running'&&now-ms(r.last_attempt_at)<25*60000)||claimed;
 if(count!==null&&count>=5)return ['red',running?'5회 이상 실패 · 수집 중':r.retry_pending?'5회 이상 실패 · 재시도 대기':'5회 이상 실패'];
 if(running)return ['orange',claimed&&r.state!=='running'?'실행 요청 처리 중':'수집 중'];
 if(queued)return ['gray','수집 대기'];
 if(r.state==='restricted'||['AUTH_OR_ACCESS_CHECK','ACCESS_REVIEW_REQUIRED','BAEMIN_ACCESS_REVIEW_REQUIRED','HTTP_401','HTTP_403','HTTP_429','PORTAL_UNAVAILABLE'].includes(r.error_code))return ['orange','접근 오류 · 중단'];
 if(r.state==='error')return ['orange',r.retry_pending?'재시도 대기':'오류 · 중단'];
 if(r.state==='paused')return ['gray',r.queue_state==='pending'?'활성화 대기':'중단'];
 if(r.state==='not_configured')return ['gray','설정 전'];
 if(r.state==='running')return ['gray','실행 상태 미확인'];
 const last=ms(r.last_success_at||r.last_observed_at),due=previousDue(r.task,now),grace=r.task==='settlement'?20:5;
 if(!Number.isFinite(ms(r.reported_at))||now-ms(r.reported_at)>(r.task==='settlement'?13*3600000:25*60000))return ['gray','서버 상태 미확인'];
 if(r.state==='ok'&&Number.isFinite(last)&&last>=due)return ['green','정상 수집'];
 if(r.state==='ok'&&now<due+grace*60000)return ['gray','예정 수집 확인 중'];
 if(r.state==='ok')return ['orange','예정 수집 미확인'];
 return ['gray','미확인'];
}
function render(rows,error){
 const now=Date.now(),map=new Map((rows||[]).map(r=>[r.task,r]));grid.replaceChildren();detailBody.replaceChildren();
 for(const [task,[name,schedule]] of Object.entries(labels)){
  const r=map.get(task),[color,label]=error?['gray','조회 실패']:classify(r,now),card=node('button',null,'ksHItem'),dot=node('span',null,'ksHDot '+color);card.type='button';dot.setAttribute('aria-hidden','true');card.append(dot,node('span',name));card.title=name+' · '+label;card.setAttribute('aria-label',name+' '+label);card.onclick=()=>showDetail(!detail.open);
  grid.append(card);
  const failures=Number.isSafeInteger(r?.consecutive_failures)?' · 연속 실패 '+r.consecutive_failures+'회':r&&['error','restricted'].includes(r.state)?' · 실패 횟수 미확인':'';
  const line=node('p');line.append(node('strong',name+' · '+label,color),document.createTextNode(' · '+schedule+' · 최근 성공 '+dateTime(r?.last_success_at||r?.last_observed_at)+' · 최근 확인 '+dateTime(r?.reported_at)+' · 최근 저장 '+dateTime(r?.last_uploaded_at)+' · 다음 '+dateTime(r?.next_run_at)+failures+(r?.error_code?' · '+r.error_code:'')));detailBody.append(line);
 }
 note.textContent=error?'서버 상태 조회 실패 · 정상으로 간주하지 않습니다.':'확인 '+dateTime(new Date(now).toISOString())+' · 실제 연속 실패 5회 이상은 빨강';
}
let owner='',busy=false,epoch=0,bound=false,last=0;
const db=()=>window.__ksRealtimeClient||window.__ksSharedDb;
const visible=()=>!document.hidden&&!section.hidden&&!document.getElementById('app')?.classList.contains('hidden');
async function load(force=false){
 if(!owner||!visible()||busy||(!force&&Date.now()-last<60000))return;
 busy=true;const n=epoch;
 try{const {data,error}=await db().rpc('ks_baemin_home_health_v1');if(n!==epoch)return;if(error||!Array.isArray(data)||!data.length){render([],true);return}render(data,false)}
 catch{if(n===epoch)render([],true)}
 finally{busy=false;last=Date.now()}
}
function session(s){
 const uid=s?.user?.id||'',isOwner=!!uid&&String(s?.user?.email||'').toLowerCase()==='fcorea@naver.com';
 if((isOwner?uid:'')===owner)return;owner=isOwner?uid:'';epoch++;last=0;section.hidden=!owner;render([],false);if(owner)setTimeout(()=>load(true),0);
}
function bind(){if(bound||!db())return;bound=true;db().auth.onAuthStateChange((_e,s)=>session(s));db().auth.getSession().then(({data})=>session(data?.session)).catch(()=>{});}
refresh.onclick=()=>load(true);
document.querySelectorAll('[data-main-tab]').forEach(b=>b.addEventListener('click',()=>setTimeout(()=>load(),0)));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
window.addEventListener('load',bind);bind();setInterval(()=>{bind();load()},60000);
})();