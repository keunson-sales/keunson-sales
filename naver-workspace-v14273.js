/* Naver server workspace: owner-scoped read-only status, existing filebox untouched. */
(()=>{'use strict';
const root=document.getElementById('filesView');if(!root||document.getElementById('ksNaverWorkspace273'))return;
const items=[
['매장 PC 장애 감시','부분 구현','기존 PC·서버 상태 DB 연동 및 화면 5분 확인. 서버 독립 감시 타이머 설치·검증 필요.'],
['Supabase 자동 백업','설계','매일 압축 백업·무결성 검사·보존 기간 및 외부 복사본 구성 필요.'],
['정산 데이터 검증','기존 기능 활용','기존 주문건수 검증과 연계 예정. 서버 일일 대조·부분취소 검증 필요.'],
['매출 데이터 사전 집계','설계','변경 날짜만 재집계하고 기존 통계와 대조.'],
['광고 효율 분석','기존 기능 활용','기존 광고 분석 활용. 서버 시간대별 비용·매출 집계 추가 필요.'],
['매출 예측','기존 기능 활용','기존 AI 예측 유지. 서버 예측 및 최초 예측 고정·검증 필요.'],
['재고·발주 예측','기존 기능 활용','기존 재고관리와 연결. 단위 환산·소진량 검증 필요.'],
['이상 매출 감지','설계','요일·시간대 비교, 데이터 미수집 구분 후 경보.'],
['물류 기상특보 감시','기존 기능 활용','기존 기상 기능 유지. 서버 정기 실행 및 알림 연동 필요.'],
['과거 데이터 보관','설계','압축 보관·복원 검증 우선. 원본 자동 삭제 금지.'],
['경영실적 자동 보고서','설계','일간·주간·월간 확정/잠정 구분 및 보고서 생성.']
];
const n=(tag,t,cls)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;if(cls)x.className=cls;return x;};
const sec=n('section',null,'panel');sec.id='ksNaverWorkspace273';const style=n('style');style.textContent='#ksNaverWorkspace273 .nvHead{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}#ksNaverWorkspace273 .nvRow{display:grid;grid-template-columns:1fr auto;gap:4px 12px;padding:10px 0;border-bottom:1px solid var(--ks-line,#e2e8f0)}#ksNaverWorkspace273 .nvRow p{grid-column:1/-1;margin:0;font-size:12px;color:var(--ks-muted,#64748b);overflow-wrap:anywhere}#ksNaverWorkspace273 .nvPill{font-size:11px;white-space:nowrap;color:#475569;background:#e2e8f0;border-radius:5px;padding:3px 7px;align-self:start}#ksNaverWorkspace273 .nvOk{color:#047857}#ksNaverWorkspace273 .nvWarn{color:#b45309}#ksNaverWorkspace273 .nvErr{color:#b91c1c}#ksNaverWorkspace273 .nvMuted{color:var(--ks-muted,#64748b)}#ksNaverWorkspace273 .nvList{margin:6px 0 14px}#ksNaverWorkspace273 h3{font-size:15px;margin:18px 0 6px}';
document.head.append(style);
const head=n('div',null,'nvHead'),h=n('h2','서버 활용 개발 현황'),refresh=n('button','상태 새로고침','secondary');refresh.type='button';head.append(h,refresh);sec.append(head,n('p','11개 과제 · 기존 기능 활용 5개, 부분 구현 1개, 설계 5개 · 서버 전체 설치 완료 아님','note'));
const list=n('div',null,'nvList');for(const [i,[name,state,desc]] of items.entries()){const row=n('div',null,'nvRow');row.append(n('strong',(i+1)+'. '+name),n('span',state,'nvPill'),n('p',desc));list.append(row);}sec.append(list);
sec.append(n('h3','실시간 수집 상태'),n('p','이 화면을 열어 둔 동안 5분마다 DB 저장·최근 수집 시각을 조회합니다. 포털 재접속·수집 실행은 하지 않습니다.','note'));
const info=n('p','조회 대기','nvMuted');info.setAttribute('role','status');const data=n('div',null,'nvList');sec.append(info,data);
sec.append(n('h3','서버 자원 / 파일 보관'),n('p','CPU 1 vCPU · RAM 1GB · 실제 디스크 용량 및 남은 공간은 서버 확인 필요. 파일보관함은 기존 Supabase Storage를 그대로 사용합니다. 유료 자원 추가·파일 이전·원본 삭제는 하지 않습니다.','note'));
root.insertBefore(sec,root.querySelector('section.panel'));
const fmt=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미확인';
const age=t=>t&&Number.isFinite(Date.parse(t))?Math.max(0,(Date.now()-Date.parse(t))/60000):Infinity;
const platforms={baemin:'배민',coupang:'쿠팡',yogiyo:'요기요'},tasks={ads:'광고',reviews:'리뷰',settlement:'주문·정산'};
function add(title,state,desc,cls='nvMuted'){const row=n('div',null,'nvRow');row.append(n('strong',title),n('span',state,cls),n('p',desc));data.append(row);}
let busy=false,last=0,seq=0;
const visible=()=>!document.hidden&&!root.classList.contains('hidden')&&!document.getElementById('app')?.classList.contains('hidden');
async function load(force=false){if(!visible()||busy||(!force&&Date.now()-last<300000))return;const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)return;busy=true;refresh.disabled=true;const run=++seq;data.replaceChildren();info.textContent='상태 조회 중';try{const s=await db.auth.getSession(),uid=s.data?.session?.user?.id;if(s.error||!uid)throw Error('관리자 로그인 필요');const own=await db.rpc('store_owner_id');if(own.error||own.data!==uid)throw Error('매장 관리자 전용');const [pc,cloud]=await Promise.all([db.from('ks_pc_transfer_pilot_v1').select('enabled,heartbeat_at,collector_status_at,collector_status').eq('owner_id',uid).eq('enabled',true).order('heartbeat_at',{ascending:false}).limit(2),db.from('ks_cloud_collection_status_v1').select('platform,task,reported_at,last_uploaded_at,last_success_at,state,error_code,collector_generation').eq('user_id',uid)]);if(!visible()||run!==seq)return;
if(pc.error)add('매장 PC','조회 실패','PC 상태를 확인하지 못했습니다.','nvErr');else{const p=pc.data?.[0];const fresh=age(p?.heartbeat_at)<=5;add('매장 PC 연결',!p?'미확인':fresh?'연결 확인':'갱신 지연','최근 연결 '+fmt(p?.heartbeat_at)+' · 확장 버전 '+(p?.collector_status?.version||'미확인'),fresh?'nvOk':'nvWarn');if(p){const st=p.collector_status||{};for(const task of ['ads','reviews'])for(const [key,label] of Object.entries(platforms)){const r=st[task]?.[key];if(!r){add('PC '+label+' '+tasks[task],'미구성','수집 상태 보고 없음');continue;}const success=age(r.last_success)<=15&&age(p.collector_status_at)<=15&&fresh;const ok=r.enabled&&r.code==='DB_VERIFIED'&&success;const state=!r.enabled?'중지':r.code==='DB_VERIFIED_PARTIAL'?'부분 검증':ok?'DB 저장 확인':r.code==='DB_VERIFIED'?'갱신 지연':'확인 필요';add('PC '+label+' '+tasks[task],state,'최근 성공 '+fmt(r.last_success)+' · '+String(r.code||'상태 미확인'),ok?'nvOk':r.enabled?'nvWarn':'nvMuted');}}}
if(cloud.error)add('네이버 서버','조회 실패','서버 상태를 확인하지 못했습니다.','nvErr');else{const rows=cloud.data||[],latest=rows.map(r=>r.reported_at).filter(Boolean).sort().at(-1);add('네이버 서버 상태 보고',age(latest)<=20?'최근 보고 확인':'보고 지연','최근 보고 '+fmt(latest)+' · 세대 '+(Math.max(0,...rows.map(r=>Number(r.collector_generation)||0))||'미확인'),age(latest)<=20?'nvOk':'nvWarn');for(const r of rows){const inactive=['paused','not_configured'].includes(r.state);const recent=age(r.last_uploaded_at)<=(r.task==='settlement'?1500:15);const ok=r.state==='ok'&&recent&&age(r.reported_at)<=20;const state=inactive?(r.state==='paused'?'중지':'미구성'):ok?'최근 저장 확인':r.state==='restricted'?'접근 제한':r.state==='error'?'오류':r.state==='running'?'실행 보고':'확인 필요';add('서버 '+(platforms[r.platform]||r.platform)+' '+(tasks[r.task]||r.task),state,'최근 저장 '+fmt(r.last_uploaded_at)+' · '+(r.error_code||r.state||'미확인'),ok?'nvOk':inactive?'nvMuted':'nvWarn');}}
info.textContent='조회 '+fmt(new Date().toISOString())+' · 저장 상태 보고 기준 (주문 전체 대조 검증과 별개)';
}catch(e){data.replaceChildren();info.textContent='조회 실패 · 관리자 로그인 및 연결 확인';}finally{busy=false;refresh.disabled=false;last=Date.now();}}
refresh.onclick=()=>void load(true);new MutationObserver(()=>{if(visible())void load()}).observe(root,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',()=>{if(visible())void load()});setInterval(()=>{if(visible())void load()},300000);void load();
})();