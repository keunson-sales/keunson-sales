/* Naver server workspace: owner-scoped read-only status, existing filebox untouched. */
(()=>{'use strict';
const root=document.getElementById('filesView');if(!root||document.getElementById('ksNaverWorkspace273'))return;
const items=[
['매장 PC 장애 감시','부분 구현','Gen28 서버 감시 코드 배포 등록. 실제 서버 보고 수신 여부는 아래에서 확인.'],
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
const filePanel=root.querySelector('section.panel');
const sec=n('section',null,'panel');sec.id='ksNaverWorkspace273';const style=n('style');
style.textContent=
'#ksNaverWorkspace273{padding:12px!important;margin:8px 0 12px!important}'+
'#filesView .nvHidden{display:none!important}'+
'#ksNaverWorkspace273 .nvHead{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}'+
'#ksNaverWorkspace273 .nvHead h2{font-size:16px!important;margin:0!important}'+
'#ksNaverWorkspace273 .nvRefresh{font-size:12px!important;min-height:30px!important;padding:4px 8px!important;white-space:nowrap}'+
'#ksNaverWorkspace273 .nvMetrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:6px 0 10px}'+
'#ksNaverWorkspace273 .nvMetric{border:1px solid var(--ks-line,#e2e8f0);border-radius:9px;padding:8px;min-width:0;line-height:1.3}'+
'#ksNaverWorkspace273 .nvMetric small{font-size:11px;display:block;color:var(--ks-muted,#64748b)}'+
'#ksNaverWorkspace273 .nvMetric strong{font-size:15px;display:block;margin:4px 0 2px;overflow-wrap:anywhere}'+
'#ksNaverWorkspace273 .nvMetric span{display:block;font-size:10px;color:var(--ks-muted,#64748b);overflow-wrap:anywhere}'+
'#ksNaverWorkspace273 .nvTabs{display:flex;gap:4px;border-bottom:1px solid var(--ks-line,#e2e8f0);margin:10px 0 6px}'+
'#ksNaverWorkspace273 .nvTabs button{flex:1;min-height:38px!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;color:var(--ks-muted,#64748b)!important;font-size:13px!important;font-weight:600;padding:6px 2px!important;white-space:nowrap;border-bottom:2px solid transparent!important}'+
'#ksNaverWorkspace273 .nvTabs button[aria-selected=true]{color:#2563eb!important;border-bottom-color:#2563eb!important}'+
'#ksNaverWorkspace273 .nvRow{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:3px 8px;padding:7px 0;border-bottom:1px solid var(--ks-line,#e2e8f0);font-size:12px;min-width:0}'+
'#ksNaverWorkspace273 .nvRow strong{font-size:13px;font-weight:600;overflow-wrap:anywhere}'+
'#ksNaverWorkspace273 .nvRow p{grid-column:1/-1;margin:0!important;font-size:11px;color:var(--ks-muted,#64748b);overflow-wrap:anywhere;line-height:1.5}'+
'#ksNaverWorkspace273 .nvPill{font-size:11px;white-space:nowrap;color:var(--ks-muted,#475569)}'+
'#ksNaverWorkspace273 .nvOk{color:#047857!important}#ksNaverWorkspace273 .nvWarn{color:#b45309!important}#ksNaverWorkspace273 .nvErr{color:#b91c1c!important}#ksNaverWorkspace273 .nvMuted{color:var(--ks-muted,#64748b)!important}'+
'#ksNaverWorkspace273 .nvList{margin:0 0 6px}#ksNaverWorkspace273 .nvInfo{font-size:11px!important;margin:5px 0!important;line-height:1.45}'+
'#ksNaverWorkspace273 .nvTask{border:0!important;border-bottom:1px solid var(--ks-line,#e2e8f0)!important;padding:0!important;margin:0!important;background:none!important;box-shadow:none!important;border-radius:0!important}'+
'#ksNaverWorkspace273 .nvTask summary{display:grid!important;grid-template-columns:20px minmax(0,1fr) auto 10px;align-items:center;gap:5px;cursor:pointer;list-style:none;font-size:12px;padding:8px 0;line-height:1.4}'+
'#ksNaverWorkspace273 .nvTask summary::-webkit-details-marker{display:none}#ksNaverWorkspace273 .nvTask summary::after{content:"›";color:#94a3b8;font-size:15px}#ksNaverWorkspace273 .nvTask[open] summary::after{transform:rotate(90deg)}'+
'#ksNaverWorkspace273 .nvTask p{font-size:11px!important;color:var(--ks-muted,#64748b);margin:0 0 7px 25px!important;line-height:1.5}'+
'#ksNaverWorkspace273 .nvTask strong{font-size:13px;font-weight:600;overflow-wrap:anywhere}#ksNaverWorkspace273 .nvNum{font-size:11px;color:var(--ks-muted,#64748b)}'+
'#ksNaverWorkspace273 .nvProgressHead{display:flex;justify-content:space-between;gap:6px;align-items:center;padding:6px 0;font-size:11px;color:var(--ks-muted,#64748b)}'+
'#ksNaverWorkspace273 .nvGroup{margin-top:9px}#ksNaverWorkspace273 .nvGroup h3{font-size:13px!important;margin:8px 0 0!important}'+
'@media(max-width:600px){#ksNaverWorkspace273 .nvMetrics{grid-template-columns:repeat(2,minmax(0,1fr))}#ksNaverWorkspace273 .nvMetric{padding:7px}#ksNaverWorkspace273 .nvMetric strong{font-size:14px}#ksNaverWorkspace273 .nvTask summary{padding:7px 0}#ksNaverWorkspace273 .nvTask strong{font-size:12px}}';
document.head.append(style);
const head=n('div',null,'nvHead'),h=n('h2','서버 운영 현황'),refresh=n('button','새로고침','secondary nvRefresh');refresh.type='button';head.append(h,refresh);sec.append(head);
const metrics=n('div',null,'nvMetrics'),metric={};
for(const [key,title] of [['server','서버 감시'],['pc','매장 PC'],['disk','디스크 여유'],['progress','개발 현황']]){const box=n('div',null,'nvMetric'),value=n('strong',key==='progress'?'11개 과제':'미확인'),sub=n('span',key==='progress'?'전체 완료 전':'조회 대기');box.append(n('small',title),value,sub);metrics.append(box);metric[key]={value,sub};}sec.append(metrics);
function setMetric(key,value,sub,cls='nvMuted'){const m=metric[key];if(!m)return;m.value.textContent=value;m.value.className=cls;m.sub.textContent=sub;}
const info=n('p','조회 대기','nvInfo nvMuted');info.setAttribute('role','status');sec.append(info);
const tabs=n('div',null,'nvTabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','네이버서버 메뉴');sec.append(tabs);
const progress=n('div'),status=n('div');progress.id='nvProgress273';status.id='nvStatus273';
progress.setAttribute('role','tabpanel');status.setAttribute('role','tabpanel');
const buttons=[];
function selectTab(i){buttons.forEach((b,j)=>b.setAttribute('aria-selected',String(i===j)));progress.classList.toggle('nvHidden',i!==0);status.classList.toggle('nvHidden',i!==1);if(filePanel)filePanel.classList.toggle('nvHidden',i!==2);}
for(const [i,label] of ['개발 현황','수집 상세','파일보관함'].entries()){const b=n('button',label);b.type='button';b.setAttribute('role','tab');b.onclick=()=>selectTab(i);tabs.append(b);buttons.push(b);}
const ph=n('div',null,'nvProgressHead'),progressSummary=n('span','완료 0 / 11 · 진행 1 · 기존 연계 5 · 설계 5');ph.append(progressSummary,n('span','항목을 누르면 상세'));progress.append(ph);
const list=n('div',null,'nvList');const progressRows=[];
for(const [i,[name,state,desc]] of items.entries()){const row=n('details',null,'nvTask'),summary=n('summary');summary.append(n('span',String(i+1),'nvNum'),n('strong',name),n('span',i===0?'배포 확인 중':state==='기존 기능 활용'?'기존 연계':'설계','nvPill '+(i===0?'nvWarn':'')));row.append(summary,n('p',desc));list.append(row);progressRows.push(row);}
progress.append(list);
const data=n('div',null,'nvList');status.append(n('p','5분마다 최신 보고 조회 · 자동 재접속이나 재수집 없음','nvInfo nvMuted'),data);
const resource=n('details',null,'nvTask');resource.append(n('summary','서버 자원 및 저장 정책'),n('p','1 vCPU · RAM 1GB · 기존 Supabase 파일보관함 유지. 서버 디스크 여유 2GiB 미만은 확인 필요. 자동 삭제·유료 자원 추가 없음.'));status.append(resource);
sec.append(progress,status);root.insertBefore(sec,filePanel);selectTab(0);
const fmt=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미확인';
const age=t=>t&&Number.isFinite(Date.parse(t))?Math.max(0,(Date.now()-Date.parse(t))/60000):Infinity;
const platforms={baemin:'배민',coupang:'쿠팡',yogiyo:'요기요'},tasks={ads:'광고',reviews:'리뷰',settlement:'주문·정산'};
function add(title,state,desc,cls='nvMuted'){
const row=n('div',null,'nvRow');row.append(n('strong',title),n('span',state,cls),n('p',desc));data.append(row);
if(title==='서버 5분 감시')setMetric('server',state==='보고 수신 확인'?'정상 보고':state==='조회 실패'?'조회 실패':'확인 필요',desc,cls);
if(title==='매장 PC 연결'||title==='매장 PC')setMetric('pc',state==='연결 확인'?'연결 정상':state,desc,cls);
if(title==='서버 디스크')setMetric('disk',state,desc,cls);
}
let busy=false,last=0,seq=0;
const visible=()=>!document.hidden&&!root.classList.contains('hidden')&&!document.getElementById('app')?.classList.contains('hidden');
async function load(force=false){if(!visible()||busy||(!force&&Date.now()-last<300000))return;const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)return;busy=true;refresh.disabled=true;const run=++seq;data.replaceChildren();info.textContent='상태 조회 중';setMetric('server','미확인','최근 보고 조회 중');setMetric('pc','미확인','최근 연결 조회 중');setMetric('disk','미확인','서버 감시 결과 조회 중');try{const s=await db.auth.getSession(),uid=s.data?.session?.user?.id;if(s.error||!uid)throw Error('관리자 로그인 필요');const own=await db.rpc('store_owner_id');if(own.error||own.data!==uid)throw Error('매장 관리자 전용');let pc,cloud;const w=await db.from('ks_naver_watchdog_v1').select('checked_at,snapshot').eq('user_id',uid).maybeSingle();const snap=w.data?.snapshot,stamp=w.data?.checked_at;const current=!!snap&&age(stamp)<=15;if(current){pc={data:snap.pc?[snap.pc]:[],error:!snap.pc_read_ok};cloud={data:snap.cloud||[],error:!snap.cloud_read_ok};}else{[pc,cloud]=await Promise.all([db.from('ks_pc_transfer_pilot_v1').select('enabled,heartbeat_at,collector_status_at,collector_status').eq('owner_id',uid).eq('enabled',true).order('heartbeat_at',{ascending:false}).limit(2),db.from('ks_cloud_collection_status_v1').select('platform,task,reported_at,last_uploaded_at,last_success_at,state,error_code,collector_generation').eq('user_id',uid)]);}if(!visible()||run!==seq)return;
const rs=snap?.server;if(!rs)setMetric('disk','3.0GiB','12/15 13:04 실측 · 이전 정보','nvMuted');const first=progressRows[0];if(first){first.querySelector('.nvPill').textContent=current&&rs?.generation>=28?'보고 수신':'배포 확인 중';first.querySelector('p').textContent=current&&rs?.generation>=28?'서버 감시 보고 수신 확인 '+fmt(stamp)+' · 런타임 타이머 기준 (독립 감시 서비스 미설치).':'Gen28 서버 감시 코드 배포 등록 · 실제 보고 수신 확인 전.';}add('서버 5분 감시',current?'보고 수신 확인':w.error?'조회 실패':'미보고·갱신 지연','최근 감시 '+fmt(stamp)+' · '+(rs?'Gen'+rs.generation:'Gen28 적용 확인 전'),current?'nvOk':'nvWarn');if(rs){const free=Number(rs.disk_free_mb),total=Number(rs.disk_total_mb),pct=total>0?Math.round((1-free/total)*100):0;add('서버 디스크',free<2048?'여유 공간 부족':'여유 '+(free/1024).toFixed(1)+'GiB','사용 '+pct+'% · 총 '+(total/1024).toFixed(1)+'GiB · '+fmt(stamp),!current||free<2048?'nvWarn':'nvOk');add('서버 메모리·타이머',current?'상태 확인':'이전 보고','가용 '+rs.memory_available_mb+'MiB / '+rs.memory_total_mb+'MiB · CPU 부하 '+rs.load_1m+' · runtime '+rs.runtime_timer+' · update '+rs.update_timer,current&&rs.runtime_timer==='active'&&rs.update_timer==='active'?'nvOk':'nvWarn');}
if(pc.error)add('매장 PC','조회 실패','PC 상태를 확인하지 못했습니다.','nvErr');else{const p=pc.data?.[0];const fresh=age(p?.heartbeat_at)<=5;add('매장 PC 연결',!p?'미확인':fresh?'연결 확인':'갱신 지연','최근 연결 '+fmt(p?.heartbeat_at)+' · 확장 버전 '+(p?.collector_status?.version||'미확인'),fresh?'nvOk':'nvWarn');if(p){const st=p.collector_status||{};for(const task of ['ads','reviews'])for(const [key,label] of Object.entries(platforms)){const r=st[task]?.[key];if(!r){add('PC '+label+' '+tasks[task],'미구성','수집 상태 보고 없음');continue;}const success=age(r.last_success)<=15&&age(p.collector_status_at)<=15&&fresh;const ok=r.enabled&&r.code==='DB_VERIFIED'&&success;const state=!r.enabled?'중지':r.code==='DB_VERIFIED_PARTIAL'?'부분 검증':ok?'DB 저장 확인':r.code==='DB_VERIFIED'?'갱신 지연':'확인 필요';add('PC '+label+' '+tasks[task],state,'최근 성공 '+fmt(r.last_success)+' · '+String(r.code||'상태 미확인'),ok?'nvOk':r.enabled?'nvWarn':'nvMuted');}}}
if(cloud.error)add('네이버 서버','조회 실패','서버 상태를 확인하지 못했습니다.','nvErr');else{const rows=cloud.data||[],latest=rows.map(r=>r.reported_at).filter(Boolean).sort().at(-1);add('네이버 서버 상태 보고',age(latest)<=20?'최근 보고 확인':'보고 지연','최근 보고 '+fmt(latest)+' · 세대 '+(Math.max(0,...rows.map(r=>Number(r.collector_generation)||0))||'미확인'),age(latest)<=20?'nvOk':'nvWarn');for(const r of rows){const inactive=['paused','not_configured'].includes(r.state);const recent=age(r.last_uploaded_at)<=(r.task==='settlement'?1500:15);const ok=r.state==='ok'&&recent&&age(r.reported_at)<=20;const state=inactive?(r.state==='paused'?'중지':'미구성'):ok?'최근 저장 확인':r.state==='restricted'?'접근 제한':r.state==='error'?'오류':r.state==='running'?'실행 보고':'확인 필요';add('서버 '+(platforms[r.platform]||r.platform)+' '+(tasks[r.task]||r.task),state,'최근 저장 '+fmt(r.last_uploaded_at)+' · '+(r.error_code||r.state||'미확인'),ok?'nvOk':inactive?'nvMuted':'nvWarn');}}
info.textContent='최근 조회 '+fmt(new Date().toISOString())+' · '+(current?'서버 감시 보고 기준':'기존 DB 보고 기준');
}catch(e){data.replaceChildren();info.textContent='조회 실패 · 관리자 로그인 및 연결 확인';setMetric('server','조회 실패','연결 확인 필요','nvErr');setMetric('pc','미확인','조회 실패','nvWarn');setMetric('disk','미확인','조회 실패','nvWarn');}finally{busy=false;refresh.disabled=false;last=Date.now();}}
refresh.onclick=()=>void load(true);new MutationObserver(()=>{if(visible())void load()}).observe(root,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',()=>{if(visible())void load()});setInterval(()=>{if(visible())void load()},300000);void load();
})();