/* Naver server workspace: owner-scoped read-only status, existing filebox untouched. */
(()=>{'use strict';
const root=document.getElementById('filesView');if(!root||document.getElementById('ksNaverWorkspace273'))return;
const items=[
['매장 PC 장애 감시','watchdog','Supabase 독립 감시 5분 · 서버·PC 장애 분리 진단 · 내부 작업 자동 재시도. 전원·접근 제한은 직접 점검.'],
['Supabase 자동 백업','backup','55개 업무 테이블 압축·해시·격리 복구 검사. PostgreSQL 스키마·인증·파일보관함 및 운영 DB 복원은 별도.'],
['정산 데이터 검증','settlement','최근 완료 3일, 30분마다 대조. 날짜 전체 미수집과 개별 주문 차이를 분리.'],
['매출 데이터 사전 집계','aggregation','10분마다 저장 매출·조정 POS·포장·전화·재조리 통합 집계. 시간대별 상세는 POS 기준.'],
['광고 효율 분석','ads','출처·기간·VAT별 관측값과 최근 28일 유효 광고 실적 비교. 중복 합산 금지.'],
['매출 예측','forecast','과거 일별 저장 매출과 최근 통합 집계 기반 동일 요일 예측. 기존 AI 최초 예측 유지.'],
['재고·발주 예측','inventory','실재고 최근 기록·0재고·미입력·오래된 실사 확인. 사용량·발주 예측은 충분한 실사 필요.'],
['이상 매출 감지','anomaly','조정 POS의 동일 요일·동일 시각 기준 비교. 평일 그룹 보조 지표는 참고용, 표본 부족 시 경고 보류.'],
['물류 기상특보 감시','logistics','기존 물류 대표 지점 예보 최신 여부·위험 신호 확인. 실제 특보 및 배송 여부와 별개.'],
['과거 데이터 보관','archive','월별 압축 스냅샷 3개 보관. 원본 삭제·DB 용량 절감은 복원 검증 전 수행하지 않음.'],
['경영실적 자동 보고서','reports','전일까지 통합 매출 일·주·월 보고서. 기존 경영현황의 확정/추정 손익과 대조.']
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
style.textContent+="\n#ksNaverWorkspace273{--nv-ok:#166534;--nv-ok-bg:#f0fdf4;--nv-ok-line:#86efac;--nv-warn:#9a3412;--nv-warn-bg:#fff7ed;--nv-warn-line:#fdba74;--nv-err:#b91c1c;--nv-err-bg:#fef2f2;--nv-err-line:#fca5a5;--nv-muted:#475569;--nv-muted-bg:#f8fafc;--nv-muted-line:#cbd5e1}\n#ksNaverWorkspace273 .nvCard{--nv-tone:var(--nv-muted);--nv-fill:var(--nv-muted-bg);--nv-line:var(--nv-muted-line);box-sizing:border-box;min-width:0;border:1px solid var(--nv-line)!important;border-radius:7px!important;background:var(--nv-fill)!important;color:#17243b!important;padding:10px!important;box-shadow:none!important;margin:0!important}\n#ksNaverWorkspace273 .nvCard[data-tone=\"nvOk\"]{--nv-tone:var(--nv-ok);--nv-fill:var(--nv-ok-bg);--nv-line:var(--nv-ok-line)}\n#ksNaverWorkspace273 .nvCard[data-tone=\"nvWarn\"]{--nv-tone:var(--nv-warn);--nv-fill:var(--nv-warn-bg);--nv-line:var(--nv-warn-line)}\n#ksNaverWorkspace273 .nvCard[data-tone=\"nvErr\"]{--nv-tone:var(--nv-err);--nv-fill:var(--nv-err-bg);--nv-line:var(--nv-err-line)}\n#ksNaverWorkspace273 .nvCard strong,#ksNaverWorkspace273 .nvCard small{color:#17243b!important}\n#ksNaverWorkspace273 .nvCard .nvState,#ksNaverWorkspace273 .nvMetric strong{color:var(--nv-tone)!important;font-weight:750!important}\n#ksNaverWorkspace273 .nvCard .nvState{display:block;font-size:12px;white-space:normal;line-height:1.35}\n#ksNaverWorkspace273 .nvCard .nvState::before{content:\"\";display:inline-block;width:7px;height:7px;border-radius:50%;background:currentColor;margin-right:5px;vertical-align:1px}\n#ksNaverWorkspace273 .nvCard p,#ksNaverWorkspace273 .nvMetric span{color:#475569!important}\n#ksNaverWorkspace273 .nvMetrics{gap:8px;margin:6px 0 10px}\n#ksNaverWorkspace273 .nvMetric{min-height:86px}\n#ksNaverWorkspace273 .nvMetric strong{font-size:19px!important;line-height:1.25;margin:5px 0 3px}\n#ksNaverWorkspace273 .nvMetric small{font-size:12px!important;font-weight:600}\n#ksNaverWorkspace273 .nvMetric span{font-size:11px!important;line-height:1.35}\n#ksNaverWorkspace273 .nvLegend{display:flex;gap:12px;flex-wrap:wrap;font-size:11px;margin:7px 0 9px;color:#475569}\n#ksNaverWorkspace273 .nvLegend span::before{content:\"\";display:inline-block;width:8px;height:8px;border-radius:2px;background:currentColor;margin-right:4px}\n#ksNaverWorkspace273 .nvGrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:8px;margin:6px 0 12px}\n#ksNaverWorkspace273 .nvTask.nvCard{min-height:76px;position:relative}\n#ksNaverWorkspace273 .nvTask.nvCard summary{display:grid!important;grid-template-columns:minmax(0,1fr) 10px;gap:7px 4px;padding:0!important;align-items:start;list-style:none}\n#ksNaverWorkspace273 .nvTask.nvCard summary strong{grid-column:1;font-size:13px!important;line-height:1.35;min-height:18px}\n#ksNaverWorkspace273 .nvTask.nvCard summary .nvState{grid-column:1;grid-row:2}\n#ksNaverWorkspace273 .nvTask.nvCard summary::after{grid-column:2;grid-row:1;color:#64748b;font-size:15px}\n#ksNaverWorkspace273 .nvTask.nvCard p{margin:9px 0 0!important;padding-top:8px;border-top:1px solid var(--nv-line);font-size:11px!important;line-height:1.55}\n#ksNaverWorkspace273 .nvRow.nvCard{display:flex;flex-direction:column;align-items:flex-start;gap:5px;min-height:85px}\n#ksNaverWorkspace273 .nvRow.nvCard strong{font-size:13px!important}\n#ksNaverWorkspace273 .nvRow.nvCard p{font-size:11px!important;line-height:1.4}\n#ksNaverWorkspace273 .nvStatusGroup{margin:10px 0 16px}\n#ksNaverWorkspace273 .nvStatusGroup h3{font-size:13px!important;margin:0 0 6px!important}\n#ksNaverWorkspace273 .nvProgressHead{font-size:11px;flex-wrap:wrap}\n#ksNaverWorkspace273 .nvCounts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin:6px 0 9px}\n#ksNaverWorkspace273 .nvCounts .nvCard{padding:6px!important;text-align:center}\n#ksNaverWorkspace273 .nvCounts strong{display:block;font-size:18px;color:var(--nv-tone)!important}\n#ksNaverWorkspace273 .nvCounts small{font-size:11px}\n@media(max-width:740px){#ksNaverWorkspace273 .nvGrid{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#ksNaverWorkspace273 .nvMetrics{grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}#ksNaverWorkspace273 .nvCard{padding:8px!important}#ksNaverWorkspace273 .nvTask.nvCard{min-height:68px}#ksNaverWorkspace273 .nvTask.nvCard summary strong{font-size:12px!important}#ksNaverWorkspace273 .nvMetric strong{font-size:17px!important}}\n";
style.textContent+="\n#ksNaverWorkspace273 .nvTask.nvCard summary .nvAdvice{grid-column:1/-1;grid-row:3;font-size:11px;line-height:1.4;overflow-wrap:anywhere;color:#9a3412!important;font-weight:500}\n#ksNaverWorkspace273 .nvTask.nvCard summary .nvAdvice[hidden]{display:none!important}\n#ksNaverWorkspace273 .nvLegacy{border:1px solid var(--ks-line,#e2e8f0)!important;border-radius:8px!important;padding:9px!important;margin:12px 0!important;background:none!important;box-shadow:none!important}\n#ksNaverWorkspace273 .nvLegacy>summary{cursor:pointer;font-weight:600;font-size:13px;line-height:1.5;color:var(--ks-muted,#64748b)}\n#ksNaverWorkspace273 .nvLegacy .nvGrid{margin:8px 0 0}\n#ksNaverWorkspace273 .nvProgressHead .nvAdviceCount{color:#9a3412;font-size:11px}\n";
document.head.append(style);
const head=n('div',null,'nvHead'),h=n('h2','서버 운영 현황'),refresh=n('button','새로고침','secondary nvRefresh');refresh.type='button';head.append(h,refresh);sec.append(head);
const metrics=n('div',null,'nvMetrics'),metric={};
for(const [key,title] of [['server','서버 감시'],['pc','매장 PC'],['disk','디스크 여유'],['progress','개발 현황']]){const box=n('div',null,'nvMetric nvCard'),value=n('strong',key==='progress'?'11개 과제':'미확인'),sub=n('span',key==='progress'?'전체 완료 전':'조회 대기');box.append(n('small',title),value,sub);metrics.append(box);metric[key]={value,sub,box};}sec.append(metrics);
const faultSummary=n('div',null,'nvCard');faultSummary.hidden=true;faultSummary.setAttribute('role','status');sec.append(faultSummary);const liveFaults=[];
function setMetric(key,value,sub,cls='nvMuted'){const m=metric[key];if(!m)return;m.value.textContent=value;m.value.className=cls;m.sub.textContent=sub;m.box.dataset.tone=cls;}
const info=n('p','조회 대기','nvInfo nvMuted');info.setAttribute('role','status');sec.append(info);const legend=n('div',null,'nvLegend');for(const [label,cls] of [['정상','nvOk'],['검토','nvWarn'],['문제','nvErr'],['중지·대기','nvMuted']])legend.append(n('span',label,cls));sec.append(legend);
const tabs=n('div',null,'nvTabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','서버 메뉴');sec.append(tabs);
const progress=n('div'),status=n('div');progress.id='nvProgress273';status.id='nvStatus273';
progress.setAttribute('role','tabpanel');status.setAttribute('role','tabpanel');
const buttons=[];
function selectTab(i){buttons.forEach((b,j)=>b.setAttribute('aria-selected',String(i===j)));progress.classList.toggle('nvHidden',i!==0);status.classList.toggle('nvHidden',i!==1);if(filePanel)filePanel.classList.toggle('nvHidden',i!==2);}
for(const [i,label] of ['개발 현황','수집 상세','파일보관함'].entries()){const b=n('button',label);b.type='button';b.setAttribute('role','tab');b.onclick=()=>selectTab(i);tabs.append(b);buttons.push(b);}
const ph=n('div',null,'nvProgressHead'),progressSummary=n('span','결과 조회 대기 · 11개 과제');const adviceCount=n('span','','nvAdviceCount');ph.append(progressSummary,adviceCount,n('span','항목을 누르면 상세'));progress.append(ph);
const counts=n('div',null,'nvCounts'),countBoxes={};for(const [key,label,cls] of [['ok','정상','nvOk'],['review','검토','nvWarn'],['error','문제','nvErr'],['waiting','대기','nvMuted']]){const box=n('div',null,'nvCard'),value=n('strong','—');box.dataset.tone=cls;box.append(value,n('small',label));counts.append(box);countBoxes[key]=value;}progress.append(counts);const list=n('div',null,'nvGrid');const progressRows=[];
for(const [i,[name,state,desc]] of items.entries()){const row=n('details',null,'nvTask nvCard'),summary=n('summary');row.dataset.tone='nvMuted';const advice=n('small','','nvAdvice');advice.hidden=true;summary.append(n('strong',name),n('span','배포 확인 중','nvPill nvState nvMuted'),advice);row.append(summary,n('p',desc));list.append(row);progressRows.push(row);}
progress.append(list);
const data=n('div',null,'nvList');const statusGroups={};function resetGroups(){liveFaults.length=0;faultSummary.hidden=true;faultSummary.replaceChildren();const wasOpen=data.querySelector('.nvLegacy')?.open===true;data.replaceChildren();for(const [key,label] of [['system','서버·PC 연결'],['pc','매장 PC 수집'],['orders','실시간 주문 수집'],['orderPlatforms','플랫폼별 주문 수집']]){const group=n('section',null,'nvStatusGroup'),grid=n('div',null,'nvGrid');group.append(n('h3',label),grid);data.append(group);statusGroups[key]=grid;}const legacy=n('details',null,'nvLegacy'),grid=n('div',null,'nvGrid');legacy.open=wasOpen;legacy.append(n('summary','기존 서버 직접 수집 이력 보기'),n('p','현재 매장 PC 수집과 별개인 서버 직접 접속 이력입니다. 미구성·중지·접근 제한 등 마지막 기록은 보존합니다.','nvInfo nvMuted'),grid);data.append(legacy);statusGroups.cloud=grid;}status.append(n('p','5분마다 최신 보고 조회 · 자동 재접속이나 재수집 없음','nvInfo nvMuted'),data);
const resource=n('details',null,'nvTask');resource.append(n('summary','서버 자원 및 저장 정책'),n('p','1 vCPU · RAM 1GB · 기존 Supabase 파일보관함 유지. 서버 디스크 여유 2GiB 미만은 확인 필요. 자동 삭제·유료 자원 추가 없음.'));status.append(resource);
sec.append(progress,status);root.insertBefore(sec,filePanel);selectTab(0);
const fmt=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미확인';
const age=t=>t&&Number.isFinite(Date.parse(t))?Math.max(0,(Date.now()-Date.parse(t))/60000):Infinity;
const platforms={baemin:'배민',coupang:'쿠팡',yogiyo:'요기요'},tasks={ads:'광고',reviews:'리뷰',settlement:'주문·정산'};
function add(title,state,desc,cls='nvMuted',groupOverride=null){
const row=n('div',null,'nvRow nvCard');row.dataset.tone=cls;row.append(n('strong',title),n('span',state,'nvState '+cls),n('p',desc));const key=groupOverride||(title.startsWith('PC ')?'pc':title.startsWith('서버 ')&&!['서버 5분 감시','서버 디스크','서버 메모리·타이머'].includes(title)?'cloud':'system');(statusGroups[key]||data).append(row);
if(key!=='cloud'&&['nvErr','nvWarn'].includes(cls)&&title!=='독립 장애 감시'&&title!=='주문 데이터 검증'&&key!=='orderPlatforms')liveFaults.push({title,state,cls,row});
if(title==='서버 5분 감시')setMetric('server',state==='보고 수신 확인'?'정상 보고':state==='조회 실패'?'조회 실패':'확인 필요',desc,cls);
if(title==='매장 PC 연결'||title==='매장 PC')setMetric('pc',state==='연결 확인'?'연결 정상':state,desc,cls);
if(title==='서버 디스크')setMetric('disk',state,desc,cls);
}

function renderFaultSummary(){
 faultSummary.replaceChildren();faultSummary.hidden=false;
 const v2lost=liveFaults.some(x=>x.title==='쿠팡 V2 연결'&&x.cls==='nvErr');
 const grouped=liveFaults.filter(x=>!v2lost||!/^쿠팡 (광고|리뷰) V2$/.test(x.title));
 const bad=grouped.filter(x=>x.cls==='nvErr'),warn=grouped.filter(x=>x.cls==='nvWarn'),list=[...bad,...warn];
 faultSummary.dataset.tone=bad.length?'nvErr':warn.length?'nvWarn':'nvOk';
 faultSummary.append(n('strong',list.length?'수집·서버 상태 확인 필요 · 오류 '+bad.length+' / 검토 '+warn.length:'수집·서버 연결 정상'));
 if(list.length){for(const x of list){const b=n('button',x.title+' · '+x.state);b.type='button';b.className='secondary';b.style.cssText='display:block;text-align:left;margin:5px 0;color:inherit;white-space:normal';b.onclick=()=>{selectTab(1);x.row.scrollIntoView({block:'center'});};faultSummary.append(b);}}
}
function pcConnectionState(stamps,complete=true){
 const valid=stamps.map(t=>Date.parse(t||'')).filter(t=>Number.isFinite(t)&&t<=Date.now()+60000);
 if(!valid.length)return {state:'미확인',cls:'nvMuted',last:null};
 const last=new Date(Math.max(...valid)).toISOString(),a=age(last);
 return {last,state:a<=7?'연결 확인':!complete?'일부 보고 확인 필요':a>=15?'전체 통신 보고 중단':'연결 확인 필요',cls:a<=7?'nvOk':complete&&a>=15?'nvErr':'nvWarn'};
}
function v2ConnectionState(p){
 if(!p?.collector_status)return {state:'미구성',cls:'nvMuted'};
 const a=age(p.heartbeat_at),b=age(p.collector_status_at);
 if(a>=15||b>=25)return {state:'통신·상태 보고 중단',cls:'nvErr'};
 if(a>7||b>15)return {state:'보고 갱신 지연',cls:'nvWarn'};
 return {state:'연결 확인',cls:'nvOk'};
}
function renderOrderCollector(result){
 const put=(title,state,desc,tone,group='orders')=>add(title,state,desc,tone,group);
 const labels={baemin:'배민',coupang:'쿠팡',yogiyo:'요기요',ddangyo:'땡겨요',special:'배달특급',naver:'네이버'};
 const dur=v=>v!=null&&Number.isFinite(Number(v))&&Number(v)>=0?(Number(v)<60?Number(v).toFixed(1)+'초':Math.floor(Number(v)/60)+'분 '+Math.round(Number(v)%60)+'초'):'미확인';
 if(result?.error||!result?.data){put('주문 수집 상태','조회 실패','주문 상태 보고를 확인하지 못했습니다. 기존 수집은 변경하지 않습니다.','nvWarn');return;}
 const x=result.data,h=x.heartbeat,review=x.review||{},delays=x.delays||{};
 const fresh=!!h&&age(h.reported_at)<=12;
 const captureFresh=fresh&&h.capture_state==='ok'&&age(h.capture_checked_at)<=13;
 const captureBad=fresh&&h.capture_state==='stale';
 const state=!h?'상태 보고 대기':!fresh?'보고 갱신 지연':captureBad?'수집 확인 필요':h.audit_state==='error'?'전송 확인 필요':captureFresh&&h.audit_state==='ok'?'수집·전송 확인':'부분 상태 확인';
 put('주문 수집기',state,h?'V'+h.version+' · Gen'+h.generation+' · 최근 보고 '+fmt(h.reported_at)+' · 영수증 수집 '+fmt(h.capture_checked_at):'독립 상태 보고 수신 전 · 최근 주문만으로 가동 여부를 판단하지 않습니다.',!h?'nvMuted':!fresh||captureBad||!captureFresh?'nvWarn':h.audit_state==='error'?'nvErr':'nvOk');
 const pending=h?.pending_orders;
 const fastState=!h?'상태 보고 대기':!fresh?'보고 갱신 지연':h.fast_error?'즉시 전송 확인 필요':h.audit_state==='error'?'검증 오류':h.fast_last_at?'즉시 전송 기록 확인':'신규 주문 대기';
 const fastDesc=(h?'최근 즉시 전송 '+fmt(h.fast_last_at)+' · 실행 중 확인 '+(h.fast_verified_count??0)+'건'+(pending!=null?' · 미확인 전송 '+pending+'건':'')+'\n':'')+'오늘 최근 '+(delays.sample_count??0)+'건 주문→DB 평균 '+dur(delays.mean_seconds)+' (기존 방식 포함)';
 put('실시간 주문 전송',fastState,fastDesc,!h?'nvMuted':!fresh||h.fast_error||Number(pending)>0?'nvWarn':h.audit_state==='error'?'nvErr':'nvOk');
 const sourceState=v=>v==='ok'?'확인':v==='error'?'오류':'미확인';
 const walkinBad=h&&[h.pos_state,h.kiosk_state].includes('error');
 const walkinGood=fresh&&h.pos_state==='ok'&&h.kiosk_state==='ok';
 put('POS·키오스크',!h?'상태 보고 대기':!fresh?'보고 갱신 지연':walkinBad?'수집 확인 필요':walkinGood?'5분 검증 확인':'미확인',h?'POS '+sourceState(h.pos_state)+' · 키오스크 '+sourceState(h.kiosk_state)+' · 기존 5분 처리\n검토 '+(h.walkin_review??'미확인')+'건 · 메뉴 미확인 '+(h.walkin_menu_pending??'미확인')+'건':'기존 5분 처리 · 독립 보고 수신 전',!h?'nvMuted':walkinGood?'nvOk':'nvWarn');
 const total=Number(review.total);
 put('주문 데이터 검증',Number.isFinite(total)?total?'검토 필요 '+total+'건':'검토 필요 없음':'미확인',Number.isFinite(total)?'금액 '+(review.money??0)+' · 메뉴 '+(review.menu??0)+' · 전송 '+(review.transfer??0)+' · 기타 '+(review.other??0)+' · 기존 검토 화면 기준':'검토 건수 조회 전',!Number.isFinite(total)?'nvMuted':total?'nvWarn':'nvOk');
 for(const p of x.platforms||[]){
  const count=Number(p.today_count)||0,miss=Number(p.menu_missing)||0;
  const title=labels[p.channel]||p.channel;
  const desc='오늘 '+count+'건'+(miss?' · 메뉴 미확인 '+miss+'건':'')+'\n최근 주문 '+fmt(p.last_order)+' · 저장 '+fmt(p.last_received)+'\n주문→DB '+dur(p.delay_seconds);
  put(title,count?'오늘 저장 '+count+'건':'오늘 저장 주문 없음',desc,miss?'nvWarn':count?'nvOk':'nvMuted','orderPlatforms');
 }
}
const money=v=>v==null?'미확인':Number(v).toLocaleString('ko-KR')+'원';
const count=v=>v==null?'미확인':Number(v).toLocaleString('ko-KR');
function summarize(key,r){const x=r.result||{};
 if(r.state==='error')return '서버 실행 오류 · '+(x.code||'원인 확인 필요');
 if(r.state==='no_data'&&key!=='anomaly')return '분석에 필요한 데이터 부족 · '+(x.source||'추가 자료 확인 필요');
 if((key==='backup'||key==='archive')&&['collecting','waiting_backup'].includes(x.phase))return (key==='backup'?'분할 백업 진행 중':'백업 완료 대기')+' · '+count(x.tables)+'/'+count(x.total_tables)+'개 테이블 · '+count(x.rows)+'건'+(x.current_table?' · '+x.current_table:'');
 if(key==='backup'||key==='archive')return (x.filename||'압축 파일')+' · '+count(x.tables)+'개 테이블 / '+count(x.rows)+'건 · '+(Number(x.bytes)/1048576).toFixed(1)+'MiB · 읽기 및 해시 검증'+(x.restore_check?.state==='verified'?'\n격리 복구 검사 '+count(x.restore_check.rows)+'건 · '+fmt(x.restore_check.checked_at):'');
 if(key==='settlement')return '최근 3일 대조 '+count(x.days?.length)+'개 날짜·채널 · 개별 대조 후보 '+count(x.review_candidates)+'건'+(Array.isArray(x.missing_settlement_dates)?'\n날짜 단위 미수집 '+x.missing_settlement_dates.length+'일·채널 / '+count(x.missing_settlement_orders)+'건\n'+x.missing_settlement_dates.map(v=>v.sale_day+' '+(platforms[v.channel]||v.channel)+' '+count(v.orders)+'건').join('\n'):' (미수집 포함)');
 if(key==='aggregation')return (x.basis_version===2?'오늘 통합 참고 매출 ':'오늘 POS 참고 금액 ')+money(x.gross)+' · '+count(x.orders)+'건'+(x.basis_version===2?'\n'+(x.channels||[]).map(v=>(platforms[v.channel]||v.channel)+' '+money(v.gross)+' / '+count(v.orders)+'건').join('\n'):'')+'\nPOS 시간대 자료 '+count(x.hourly?.length)+'개';
 if(key==='ads')return '광고 지표 '+count(x.campaigns?.length)+'개 · 관측 구간 '+count(x.observed_intervals?.length)+'개\n'+(x.efficiency||[]).map(v=>(platforms[v.channel]||v.channel)+' '+count(v.days)+'일 · ROAS '+(v.roas_pct??'—')+'% · 주문당 '+money(v.cost_per_order)).join('\n');
 if(key==='forecast')return '동일 요일 '+(x.basis_version===2?'통합':'POS')+' 참고 예측 '+money(x.integrated_reference??x.pos_reference)+' · 표본 '+count(x.samples)+'일 · 기존 AI 예측 '+count(x.existing_forecast?.length)+'개';
 if(key==='inventory')return '실사 '+count(x.measured)+' / '+count(x.items)+'개 · 0재고 '+count(x.zero_count)+'개 · 미입력 '+count(x.unmeasured)+'개 · 3일 초과 '+count(x.stale_names?.length)+'개'+(x.missing_names?.length?'\n미입력: '+x.missing_names.join(', '):'')+(x.stale_names?.length?'\n실사 갱신: '+x.stale_names.join(', '):'');
 if(key==='anomaly')return '동일 요일 대비 '+(x.ratio_pct==null?'미확인':x.ratio_pct+'%')+' · '+(x.signal==='review'?'매출 감소 확인 필요':x.signal==='within_threshold'?'기준 범위':'비교 자료 부족')+' · 표본 '+count(x.samples)+'일'+(x.reference_ratio_pct!=null?'\n동일 요일 참고 '+x.reference_ratio_pct+'%':'')+(x.peer_ratio_pct!=null?'\n요일군 참고 '+x.peer_ratio_pct+'% · '+count(x.peer_samples)+'일 (확정 경고 아님)':'');
 if(key==='logistics')return '예보 '+count(x.covered)+'/'+count(x.total)+'개 지점 · '+(x.fresh?'최신':'갱신 확인 필요')+' · 위험 신호 '+count(x.risks?.length)+'건';
 if(key==='reports')return '전일까지 '+(x.basis_version===2?'통합 매출':'POS 참고')+' · 일 '+money(x.daily?.gross)+' / 주 '+money(x.weekly?.gross)+' / 월 '+money(x.monthly?.gross);
 return '실행 결과 저장';
}
function projectPresentation(key,r,stale){
 const x=r.result||{},hasNumber=v=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v)),hasList=v=>Array.isArray(v)&&v.length>0;
 const info=(label,advice='')=>({label,color:'nvOk',advice});
 const review=(label,advice='')=>({label,color:'nvWarn',advice});
 if(r.state==='error')return {label:x.recovery?.state==='retry_scheduled'?'복구 재시도 예정':x.recovery?.state==='manual_review'?'복구 실패 · 검토':'실행 오류',color:'nvErr',advice:''};
 if(stale)return review('갱신 확인','최근 실행 결과 갱신 필요');
 if((key==='backup'||key==='archive')&&['collecting','waiting_backup'].includes(x.phase))return {label:x.phase==='collecting'?'백업 진행 중':'백업 완료 대기',color:'nvMuted',advice:hasNumber(x.tables)?x.tables+'/'+(x.total_tables||55)+'개 테이블 처리':''};
 if((key==='backup'||key==='archive')&&x.phase==='verified'&&Number(x.tables)===55&&typeof x.sha256==='string'&&/^[a-f0-9]{64}$/i.test(x.sha256)&&hasNumber(x.bytes)&&Number(x.bytes)>0)return info(x.restore_check?.state==='verified'?'데이터 복구 검사 정상':'저장 검증 정상',x.restore_check?.state==='verified'?(key==='archive'?'월별 업무자료 복구 검사 완료':'업무자료 격리 복구 완료'):(key==='backup'?'격리 복구 검사 확인 전':'월별 보관 완료 · 원본 유지'));
 if(key==='settlement'&&['partial','ok'].includes(r.state)&&hasList(x.days)&&hasNumber(x.review_candidates))return info('대조 실행 정상',[x.missing_settlement_dates?.length?'정산 미수집 '+x.missing_settlement_dates.length+'일·채널':'',Number(x.review_candidates)>0?'개별 '+count(x.review_candidates)+'건 확인':''].filter(Boolean).join(' · '));
 if(key==='aggregation'&&['partial','ok'].includes(r.state)&&Array.isArray(x.hourly)&&hasNumber(x.gross)&&hasNumber(x.orders))return info('집계 실행 정상',x.basis_version===2?'통합 매출 · 기존 경영현황 대조':'POS 기준 · 통합 결과 확인 전');
 if(key==='ads'&&['partial','ok'].includes(r.state)&&(hasList(x.campaigns)||hasList(x.efficiency)))return info('분석 실행 정상',hasList(x.efficiency)?'채널별 ROAS·주문당 광고비 분석 완료':'시간대별 실제 수익성 보완 필요');
 if(key==='forecast'&&['partial','ok'].includes(r.state)&&(hasNumber(x.samples)||hasList(x.existing_forecast)))return info('예측 점검 정상',hasNumber(x.samples)&&Number(x.samples)<4?'동일 요일 비교 표본 '+count(x.samples)+'일 · 기존 AI 예측 유지':x.basis_version===2?'동일 요일 '+count(x.samples)+'일 확보 · AI 예측 유지':'공식 예측과 별도 참고 지표');
 if(key==='inventory'&&['partial','ok'].includes(r.state)&&hasNumber(x.items)&&hasNumber(x.measured)&&hasNumber(x.unmeasured))return info('재고 점검 정상',[Number(x.unmeasured)>0?count(x.unmeasured)+'개 미입력':'',x.stale_names?.length?count(x.stale_names.length)+'개 실사 재확인':''].filter(Boolean).join(' · ')||'소진량·발주 검증 별도');
 if(key==='anomaly'&&x.signal==='insufficient'&&hasNumber(x.samples)&&['no_data','partial','ok'].includes(r.state))return info('감지 점검 정상','동일 요일 '+count(x.samples)+'일'+(x.peer_samples>=4?' · 요일군 '+count(x.peer_samples)+'일 참고':'')+' · 확정 경고 보류');
 if(key==='anomaly'&&['partial','ok'].includes(r.state)&&['review','within_threshold'].includes(x.signal))return info('감지 점검 정상',x.signal==='review'?'매출 감소 후보 · 실제 수집 확인':'POS 참고 지표');
 if(key==='reports'&&['partial','ok'].includes(r.state)&&x.through&&(x.daily||x.weekly||x.monthly))return info('보고서 생성 정상',x.basis_version===2?'통합 보고서 · 경영현황 대조':'공식 정산·손익 대조 별도');
 if(key==='logistics'&&r.state==='ok')return info('실행 정상',x.risks?.length?'예보 위험 신호 '+count(x.risks.length)+'건 확인 필요':'');
 if(r.state==='ok')return info('실행 정상');
 if(r.state==='no_data')return review('자료 부족','분석 자료 확인 필요');
 return review('검증 필요','실행 결과 범위 확인 필요');
}
function renderProjects(rows,error,watchdogOK,generation,owner){
 let ok=0,review=0,waiting=0,errors=0,advisories=0;const map=new Map((rows||[]).map(r=>[r.task,r]));
 for(const [i,[name,key,desc]] of items.entries()){
  const el=progressRows[i],pill=el.querySelector('.nvPill'),detail=el.querySelector('p'),advice=el.querySelector('.nvAdvice');advice.hidden=true;advice.textContent='';
  if(key==='watchdog'){const health=map.get('recovery_monitor'),x=health?.result||{},fresh=health&&age(health.checked_at)<=15;const tone=error?'nvErr':!fresh?'nvWarn':health.state==='error'?'nvErr':health.state==='partial'?'nvWarn':'nvOk';pill.textContent=tone==='nvOk'?'독립 감시 정상':tone==='nvErr'?'장애 감지':'검토 필요';pill.className='nvPill nvState '+tone;el.dataset.tone=tone;detail.style.whiteSpace='pre-line';const labels={SERVER_HEARTBEAT:'네이버 서버 보고 지연',PC_HEARTBEAT:'매장 PC 전체 연결 지연',V2_HEARTBEAT:'쿠팡 V2 연결 지연',PC_ads_coupang:'쿠팡 V2 광고 갱신 지연',PC_reviews_coupang:'쿠팡 V2 리뷰 갱신 지연',SERVER_DISK:'디스크 여유 부족',SERVER_MEMORY:'메모리 부족',TIMER_runtime:'실행 타이머 이상',TIMER_update:'업데이트 타이머 이상'};const messages=(x.incidents||[]).map(z=>labels[z.code]||((items.find(v=>v[1]===z.task)?.[0]||z.code)+' '+(z.severity==='error'?'오류':'확인 필요')));detail.textContent=(fresh?'독립 감시 '+fmt(health.checked_at)+' · 문제 '+(x.error_count||0)+' / 검토 '+(x.review_count||0):'독립 감시 보고 확인 필요')+'\n'+(messages.length?messages.join('\n')+'\n':'')+(generation>=31?'내부 작업 자동 재시도 적용':'Gen31 자동 재시도 적용 확인 중')+'\n'+desc;if(tone==='nvOk')ok++;else if(tone==='nvErr')errors++;else review++;continue;}
  const r=map.get(key);let label='배포 확인 중',color='nvMuted',body=desc,advisory='';
  if(error){label='조회 실패';color='nvErr';}
  else if(r){
   const limit=['aggregation','ads','anomaly'].includes(key)?30:['inventory','logistics'].includes(key)?150:1800;
   const p=projectPresentation(key,r,age(r.checked_at)>limit);label=p.label;color=p.color;advisory=p.advice;
   body=summarize(key,r)+' · '+fmt(r.checked_at)+(r.result?.recovery?.state==='retry_scheduled'?'\n다음 복구 예정 '+fmt(r.result.recovery.retry_after):r.result?.recovery?.state==='retry_succeeded'?'\n자동 복구 후 결과 저장 확인':r.result?.recovery?.state==='manual_review'?'\n반복 실패: 직접 점검 필요':'')+'\n'+desc;
  }
  if(key==='reports'&&r?.result?.basis_version===2&&color==='nvOk'&&owner){
    const h=window.__homeTrendData,x=r.result,day=x.through,expected=x.monthly?.expected_days;
    try{if(h?.owner===owner&&typeof h.actualPeriod==='function'&&day?.slice(0,7)===new Date(Date.now()).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}).slice(0,7)&&Number(h.year)===Number(day.slice(0,4))&&Number(h.month)===Number(day.slice(5,7))&&Number(expected)>0){
      let covered=0;for(const [d,v] of h.dayMap||[])if(d.slice(0,7)===day.slice(0,7)&&d<=day&&Number(v.saleCount)>0)covered++;
      const t=h.actualPeriod(day),a=t?.homeSales,b=x.monthly?.gross;if(covered>=expected&&a!=null&&b!=null&&Number.isFinite(Number(a))&&Number.isFinite(Number(b))){
        const diff=Math.round(Number(a)-Number(b));advisory=diff===0?'경영현황 월매출 일치':'경영현황 월매출 차이 '+money(diff);body+='\n경영현황 전일까지 매출 '+money(a)+' · 차이 '+money(diff)+'\n기존 경영현황 잠정손익 '+money(t.homeDifference)+' (기존 계산 기준)';
        if(diff!==0){label='집계 차이 확인';color='nvWarn';}
      }
    }}catch{}
  }
  if(color==='nvOk')ok++;else if(color==='nvWarn')review++;else if(color==='nvErr')errors++;else waiting++;
  if(advisory){advice.textContent=advisory;advice.hidden=false;if(color==='nvOk')advisories++;}
  pill.textContent=label;pill.className='nvPill nvState '+color;el.dataset.tone=color;detail.textContent=body;detail.style.whiteSpace='pre-line';
 }
 progressSummary.textContent='11개 과제 · 프로그램 실행 상태';adviceCount.textContent=advisories?'정상 중 분석·검증 참고 '+advisories+'개':'';countBoxes.ok.textContent=ok;countBoxes.review.textContent=review;countBoxes.error.textContent=errors;countBoxes.waiting.textContent=waiting;setMetric('progress',ok+'/11 정상','검토 '+review+' · 문제 '+errors+(waiting?' · 대기 '+waiting:''),errors?'nvErr':review?'nvWarn':waiting?'nvMuted':'nvOk');
}
let busy=false,last=0,seq=0;
const visible=()=>!document.hidden&&!root.classList.contains('hidden')&&!document.getElementById('app')?.classList.contains('hidden');
async function load(force=false){if(!visible()||busy||(!force&&Date.now()-last<300000))return;const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)return;busy=true;refresh.disabled=true;const run=++seq;resetGroups();info.textContent='상태 조회 중';setMetric('server','미확인','최근 보고 조회 중');setMetric('pc','미확인','최근 연결 조회 중');setMetric('disk','미확인','서버 감시 결과 조회 중');try{const s=await db.auth.getSession(),uid=s.data?.session?.user?.id;if(s.error||!uid)throw Error('관리자 로그인 필요');const own=await db.rpc('store_owner_id');if(own.error||own.data!==uid)throw Error('매장 관리자 전용');let pc,cloud;const [w,projects,livePC,baeminAd,v3,orderHealth]=await Promise.all([db.from('ks_naver_watchdog_v1').select('checked_at,snapshot').eq('user_id',uid).maybeSingle(),db.from('ks_naver_task_results_v1').select('task,checked_at,state,result').eq('user_id',uid).limit(11),db.from('ks_pc_transfer_pilot_v1').select('enabled,heartbeat_at,collector_status_at,collector_status').eq('owner_id',uid).eq('enabled',true).order('heartbeat_at',{ascending:false}).limit(2),db.from('ks_cloud_ad_observations_v1').select('observed_at,cumulative_spend,delta_spend').eq('user_id',uid).eq('platform','baemin').order('observed_at',{ascending:false}).limit(1),db.from('ks_v3_collection_status_v1').select('task,app_version,state,code,checked_at,checked_count,new_count,changed_count').eq('owner_id',uid).limit(10),db.rpc('ks_get_order_collector_health_v1').then(r=>r,e=>({error:e}))]);const snap=w.data?.snapshot,stamp=w.data?.checked_at;const current=!!snap&&age(stamp)<=15;pc=livePC;if(current){cloud={data:snap.cloud||[],error:!snap.cloud_read_ok};}else{cloud=await db.from('ks_cloud_collection_status_v1').select('platform,task,reported_at,last_uploaded_at,last_success_at,state,error_code,collector_generation').eq('user_id',uid);}if(!visible()||run!==seq)return;
const rs=snap?.server;if(!rs)setMetric('disk','미확인','최근 서버 자원 보고 없음','nvMuted');renderProjects(projects.data,projects.error,current&&rs?.generation>=28,rs?.generation,uid);const health=projects.data?.find(x=>x.task==='recovery_monitor');if(health){const fresh=age(health.checked_at)<=15,rc=health.result||{};add('독립 장애 감시',!fresh?'갱신 확인':health.state==='ok'?'정상':health.state==='error'?'장애 감지':'검토 필요','최근 점검 '+fmt(health.checked_at)+' · 문제 '+(rc.error_count||0)+' / 검토 '+(rc.review_count||0),!fresh?'nvWarn':health.state==='ok'?'nvOk':health.state==='error'?'nvErr':'nvWarn');}add('서버 5분 감시',current?'보고 수신 확인':w.error?'조회 실패':'미보고·갱신 지연','최근 감시 '+fmt(stamp)+' · '+(rs?'Gen'+rs.generation:'Gen28 적용 확인 전'),current?'nvOk':w.error?'nvErr':'nvWarn');if(rs){const free=Number(rs.disk_free_mb),total=Number(rs.disk_total_mb),pct=total>0?Math.round((1-free/total)*100):0;add('서버 디스크',free<2048?'여유 공간 부족':'여유 '+(free/1024).toFixed(1)+'GiB','사용 '+pct+'% · 총 '+(total/1024).toFixed(1)+'GiB · '+fmt(stamp),!current?'nvWarn':free<1024?'nvErr':free<2048?'nvWarn':'nvOk');add('서버 메모리·타이머',current?'상태 확인':'이전 보고','가용 '+rs.memory_available_mb+'MiB / '+rs.memory_total_mb+'MiB · CPU 부하 '+rs.load_1m+' · runtime '+rs.runtime_timer+' · update '+rs.update_timer,!current?'nvWarn':rs.runtime_timer==='failed'||rs.update_timer==='failed'?'nvErr':rs.runtime_timer==='active'&&rs.update_timer==='active'?'nvOk':'nvWarn');}
const activeV2=(pc.data||[]).find(p=>p.collector_status)||null;
const v3stamps=(v3.data||[]).map(v=>v.checked_at),orderStamp=orderHealth.data?.heartbeat?.reported_at;
const globalPC=pcConnectionState([activeV2?.heartbeat_at,orderStamp,...v3stamps],!pc.error&&!v3.error&&!orderHealth.error);
add('매장 PC 연결',globalPC.state,'종합 최근 보고 '+fmt(globalPC.last)+' · 주문 수집기·배민 V3·쿠팡 V2 기준',globalPC.cls);
const v2link=v2ConnectionState(activeV2);
add('쿠팡 V2 연결',pc.error?'조회 실패':v2link.state,'최근 연결 '+fmt(activeV2?.heartbeat_at)+' · 상태 보고 '+fmt(activeV2?.collector_status_at)+' · V'+(activeV2?.collector_status?.version||'미확인'),pc.error?'nvWarn':v2link.cls,'pc');
const st=activeV2?.collector_status||{};for(const task of ['ads','reviews'])for(const [key,label] of Object.entries(platforms)){if(key==='baemin'){const v=v3.data?.find(r=>r.task==='baemin.'+task),sync=v3.data?.find(r=>r.task==='baemin.review_sync'),ad=baeminAd.data?.[0],name='배민 '+tasks[task]+' V3';if(v){const fresh=age(v.checked_at)<=15,ok=v.state==='ok'&&fresh;const status=v.state==='stopped'?'수집 중지':!fresh?'수집 갱신 지연':ok?'수집 정상':v.state==='partial'?'확인 필요':'수집 오류';let desc='최근 확인 '+fmt(v.checked_at)+' · '+v.app_version+' · '+v.code;if(task==='reviews'){desc+=' · 확인 '+(v.checked_count??0)+'건 / 신규 '+(v.new_count??0)+'건';desc+=sync?' · 3일 동기화 '+fmt(sync.checked_at)+' '+(sync.state==='ok'?(age(sync.checked_at)<=195?'완료':'갱신 지연')+' ('+(sync.checked_count??0)+'건 / 변경 '+(sync.changed_count??0)+'건)':'확인 필요 ('+sync.code+')'):' · 3일 동기화 대기';}else if(ad)desc+=' · 최근 DB 저장 '+fmt(ad.observed_at);add(name,status,desc,ok?'nvOk':v.state==='stopped'?'nvMuted':v.state==='error'&&fresh?'nvErr':'nvWarn','pc');}else if(task==='ads'){const recent=age(ad?.observed_at)<=15;add(name,baeminAd.error?'조회 실패':!ad?'저장 미확인':recent?'최근 저장 확인':'저장 갱신 지연','최근 DB 저장 '+fmt(ad?.observed_at)+' · V3 상태 보고 대기',baeminAd.error?'nvErr':recent?'nvOk':'nvWarn','pc');}else add(name,v3.error?'상태 조회 실패':'상태 보고 대기','V3 상태 보고 수신 전',v3.error?'nvErr':'nvMuted','pc');continue;}const r=st[task]?.[key];if(!r){add(label+' '+tasks[task]+' V2','미구성','수집 상태 보고 없음','nvMuted','pc');continue;}const due=Date.parse(r.next_target||'');const success=Date.parse(r.last_success||'');const deadline=Number.isFinite(due)?due+5*60000:Number.isFinite(success)?success+15*60000:null;const verified=['DB_VERIFIED','DB_VERIFIED_PARTIAL'].includes(r.code);const overdue=deadline!==null&&Date.now()>deadline;const running=typeof r.code==='string'&&(/RUNNING|IN_PROGRESS/.test(r.code));let state,cls;const explicitError=/ERROR|FAILED|FAILURE|RESTRICT|AUTH_REQUIRED|LOGIN_REQUIRED|ACCESS_DENIED/i.test(String(r.code||''))||/로그인|인증|제한|LOGIN_REQUIRED|AUTH_REQUIRED|PORTAL_RESTRICTED|ACCESS_DENIED/i.test(String(r.error||''));if(explicitError){state='수집 오류';cls='nvErr';}else if(!r.enabled){state='수집 중지';cls='nvMuted';}else if(key==='coupang'&&v2link.cls==='nvErr'){state='V2 연결 중단 · 수집 미확인';cls='nvErr';}else if(Number.isFinite(success)&&age(r.last_success)>=60){state='수집 장시간 지연';cls='nvErr';}else if(running){state='수집 진행 중';cls='nvWarn';}else if(verified&&Number.isFinite(success)&&!overdue){state='수집 정상';cls='nvOk';}else if(verified&&overdue){state='수집 갱신 지연';cls='nvWarn';}else if(/ERROR|FAILED|FAILURE|RESTRICT|AUTH_REQUIRED|ACCESS_DENIED/i.test(String(r.code||''))){state='수집 오류';cls='nvErr';}else{state='확인 필요';cls='nvWarn';}add(label+' '+tasks[task]+' V2',state,'최근 성공 '+fmt(r.last_success)+(Number.isFinite(due)&&r.enabled?' · 다음 예정 '+fmt(r.next_target):'')+' · '+(r.code==='DB_VERIFIED_PARTIAL'?'DB 부분 검증 완료 (DB_VERIFIED_PARTIAL)':String(r.code||'상태 미확인')),cls,'pc');}
renderOrderCollector(orderHealth);
renderFaultSummary();
if(cloud.error)add('기존 직접 수집 이력','조회 실패','직접 수집 이력을 확인하지 못했습니다.','nvMuted','cloud');else{const rows=cloud.data||[],latest=rows.map(r=>r.reported_at).filter(Boolean).sort().at(-1);add('네이버 서버 상태 보고',age(latest)<=20?'최근 보고 확인':'보고 지연','최근 보고 '+fmt(latest)+' · 세대 '+(Math.max(0,...rows.map(r=>Number(r.collector_generation)||0))||'미확인'),age(latest)<=20?'nvOk':'nvWarn');for(const r of rows){const inactive=['paused','not_configured'].includes(r.state);const recent=age(r.last_uploaded_at)<=(r.task==='settlement'?1500:15);const ok=r.state==='ok'&&recent&&age(r.reported_at)<=20;const state=inactive?(r.state==='paused'?'중지':'미구성'):ok?'최근 저장 확인':r.state==='restricted'?'접근 제한':r.state==='error'?'오류':r.state==='running'?'실행 보고':'확인 필요';add('서버 '+(platforms[r.platform]||r.platform)+' '+(tasks[r.task]||r.task),state,'최근 저장 '+fmt(r.last_uploaded_at)+' · '+(r.error_code||r.state||'미확인'),'nvMuted','cloud');}}
info.textContent='최근 조회 '+fmt(new Date().toISOString())+' · PC 실시간 DB / '+(current?'서버 감시 보고':'서버 기존 DB 보고');
}catch(e){data.replaceChildren();faultSummary.hidden=true;info.textContent='조회 실패 · 관리자 로그인 및 연결 확인';renderProjects([],true,false);setMetric('server','조회 실패','연결 확인 필요','nvErr');setMetric('pc','미확인','조회 실패','nvWarn');setMetric('disk','미확인','조회 실패','nvWarn');}finally{busy=false;refresh.disabled=false;last=Date.now();}}
refresh.onclick=()=>void load(true);new MutationObserver(()=>{if(visible())void load()}).observe(root,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',()=>{if(visible())void load()});setInterval(()=>{if(visible())void load()},300000);void load();
})();