/* Naver server workspace: owner-scoped read-only status, existing filebox untouched. */
(()=>{'use strict';
const root=document.getElementById('filesView');if(!root||document.getElementById('ksNaverWorkspace273'))return;
const items=[
['매장 PC 장애 감시','watchdog','5분마다 PC 연결·수집 기록·서버 자원 확인. 독립 감시 서비스 및 푸시 알림은 별도 검증 필요.'],
['Supabase 자동 백업','backup','55개 업무 테이블 압축 저장·해시 검증. DB 스키마·인증·파일보관함 및 외부 복원은 별도.'],
['정산 데이터 검증','settlement','최근 3일 POS와 플랫폼 정산 주문번호·금액 대조. 취소·부분취소는 추가 검토 대상.'],
['매출 데이터 사전 집계','aggregation','10분 단위 POS 원본 시간대별 사전 집계. 공식 합산 매출과 별개.'],
['광고 효율 분석','ads','수집 출처·기간·VAT별 광고 지표 및 관측 구간 광고비 집계. 중복 합산 금지.'],
['매출 예측','forecast','전일까지 동일 요일 POS 중앙값 참고 예측과 기존 AI 예측 비교. 기존 최초 예측 유지.'],
['재고·발주 예측','inventory','실재고 최근 기록·0재고·미입력·오래된 실사 확인. 사용량·발주 예측은 충분한 실사 필요.'],
['이상 매출 감지','anomaly','동일 요일 같은 시각 POS 매출 중앙값 대비 70% 미만 경고 후보. 수집 누락 확인 필요.'],
['물류 기상특보 감시','logistics','기존 물류 대표 지점 예보 최신 여부·위험 신호 확인. 실제 특보 및 배송 여부와 별개.'],
['과거 데이터 보관','archive','월별 압축 스냅샷 3개 보관. 원본 삭제·DB 용량 절감은 복원 검증 전 수행하지 않음.'],
['경영실적 자동 보고서','reports','일간·주간·월간 POS 참고 보고서. 공식 정산·손익은 기존 경영실적 유지.']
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
document.head.append(style);
const head=n('div',null,'nvHead'),h=n('h2','서버 운영 현황'),refresh=n('button','새로고침','secondary nvRefresh');refresh.type='button';head.append(h,refresh);sec.append(head);
const metrics=n('div',null,'nvMetrics'),metric={};
for(const [key,title] of [['server','서버 감시'],['pc','매장 PC'],['disk','디스크 여유'],['progress','개발 현황']]){const box=n('div',null,'nvMetric nvCard'),value=n('strong',key==='progress'?'11개 과제':'미확인'),sub=n('span',key==='progress'?'전체 완료 전':'조회 대기');box.append(n('small',title),value,sub);metrics.append(box);metric[key]={value,sub,box};}sec.append(metrics);
function setMetric(key,value,sub,cls='nvMuted'){const m=metric[key];if(!m)return;m.value.textContent=value;m.value.className=cls;m.sub.textContent=sub;m.box.dataset.tone=cls;}
const info=n('p','조회 대기','nvInfo nvMuted');info.setAttribute('role','status');sec.append(info);const legend=n('div',null,'nvLegend');for(const [label,cls] of [['정상','nvOk'],['검토','nvWarn'],['문제','nvErr'],['중지·대기','nvMuted']])legend.append(n('span',label,cls));sec.append(legend);
const tabs=n('div',null,'nvTabs');tabs.setAttribute('role','tablist');tabs.setAttribute('aria-label','네이버서버 메뉴');sec.append(tabs);
const progress=n('div'),status=n('div');progress.id='nvProgress273';status.id='nvStatus273';
progress.setAttribute('role','tabpanel');status.setAttribute('role','tabpanel');
const buttons=[];
function selectTab(i){buttons.forEach((b,j)=>b.setAttribute('aria-selected',String(i===j)));progress.classList.toggle('nvHidden',i!==0);status.classList.toggle('nvHidden',i!==1);if(filePanel)filePanel.classList.toggle('nvHidden',i!==2);}
for(const [i,label] of ['개발 현황','수집 상세','파일보관함'].entries()){const b=n('button',label);b.type='button';b.setAttribute('role','tab');b.onclick=()=>selectTab(i);tabs.append(b);buttons.push(b);}
const ph=n('div',null,'nvProgressHead'),progressSummary=n('span','결과 조회 대기 · 11개 과제');ph.append(progressSummary,n('span','항목을 누르면 상세'));progress.append(ph);
const counts=n('div',null,'nvCounts'),countBoxes={};for(const [key,label,cls] of [['ok','정상','nvOk'],['review','검토','nvWarn'],['error','문제','nvErr'],['waiting','대기','nvMuted']]){const box=n('div',null,'nvCard'),value=n('strong','—');box.dataset.tone=cls;box.append(value,n('small',label));counts.append(box);countBoxes[key]=value;}progress.append(counts);const list=n('div',null,'nvGrid');const progressRows=[];
for(const [i,[name,state,desc]] of items.entries()){const row=n('details',null,'nvTask nvCard'),summary=n('summary');row.dataset.tone='nvMuted';summary.append(n('strong',name),n('span','배포 확인 중','nvPill nvState nvMuted'));row.append(summary,n('p',desc));list.append(row);progressRows.push(row);}
progress.append(list);
const data=n('div',null,'nvList');const statusGroups={};function resetGroups(){data.replaceChildren();for(const [key,label] of [['system','서버·PC 연결'],['pc','매장 PC 수집'],['cloud','네이버 서버 직접 수집']]){const group=n('section',null,'nvStatusGroup'),grid=n('div',null,'nvGrid');group.append(n('h3',label),grid);data.append(group);statusGroups[key]=grid;}}status.append(n('p','5분마다 최신 보고 조회 · 자동 재접속이나 재수집 없음','nvInfo nvMuted'),data);
const resource=n('details',null,'nvTask');resource.append(n('summary','서버 자원 및 저장 정책'),n('p','1 vCPU · RAM 1GB · 기존 Supabase 파일보관함 유지. 서버 디스크 여유 2GiB 미만은 확인 필요. 자동 삭제·유료 자원 추가 없음.'));status.append(resource);
sec.append(progress,status);root.insertBefore(sec,filePanel);selectTab(0);
const fmt=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미확인';
const age=t=>t&&Number.isFinite(Date.parse(t))?Math.max(0,(Date.now()-Date.parse(t))/60000):Infinity;
const platforms={baemin:'배민',coupang:'쿠팡',yogiyo:'요기요'},tasks={ads:'광고',reviews:'리뷰',settlement:'주문·정산'};
function add(title,state,desc,cls='nvMuted'){
const row=n('div',null,'nvRow nvCard');row.dataset.tone=cls;row.append(n('strong',title),n('span',state,'nvState '+cls),n('p',desc));const key=title.startsWith('PC ')?'pc':title.startsWith('서버 ')&&!['서버 5분 감시','서버 디스크','서버 메모리·타이머'].includes(title)?'cloud':'system';(statusGroups[key]||data).append(row);
if(title==='서버 5분 감시')setMetric('server',state==='보고 수신 확인'?'정상 보고':state==='조회 실패'?'조회 실패':'확인 필요',desc,cls);
if(title==='매장 PC 연결'||title==='매장 PC')setMetric('pc',state==='연결 확인'?'연결 정상':state,desc,cls);
if(title==='서버 디스크')setMetric('disk',state,desc,cls);
}
const money=v=>v==null?'미확인':Number(v).toLocaleString('ko-KR')+'원';
const count=v=>v==null?'미확인':Number(v).toLocaleString('ko-KR');
function summarize(key,r){const x=r.result||{};
 if(r.state==='error')return '서버 실행 오류 · '+(x.code||'원인 확인 필요');
 if(r.state==='no_data')return '분석에 필요한 데이터 부족 · '+(x.source||'추가 자료 확인 필요');
 if((key==='backup'||key==='archive')&&['collecting','waiting_backup'].includes(x.phase))return (key==='backup'?'분할 백업 진행 중':'백업 완료 대기')+' · '+count(x.tables)+'/'+count(x.total_tables)+'개 테이블 · '+count(x.rows)+'건'+(x.current_table?' · '+x.current_table:'');
 if(key==='backup'||key==='archive')return (x.filename||'압축 파일')+' · '+count(x.tables)+'개 테이블 / '+count(x.rows)+'건 · '+(Number(x.bytes)/1048576).toFixed(1)+'MiB · 읽기 및 해시 검증';
 if(key==='settlement')return '최근 3일 대조 '+count(x.days?.length)+'개 날짜·채널 · 검토 후보 '+count(x.review_candidates)+'건 (부분취소 등 포함 가능)';
 if(key==='aggregation')return '오늘 POS 참고 금액 '+money(x.gross)+' · '+count(x.orders)+'건 · '+count(x.hourly?.length)+'개 시간대·채널';
 if(key==='ads')return '광고 지표 '+count(x.campaigns?.length)+'개 · 광고비 관측 구간 '+count(x.observed_intervals?.length)+'개 · 출처별 구분';
 if(key==='forecast')return '동일 요일 POS 참고 예측 '+money(x.pos_reference)+' · 표본 '+count(x.samples)+'일 · 기존 AI 예측 '+count(x.existing_forecast?.length)+'개';
 if(key==='inventory')return '실사 '+count(x.measured)+' / '+count(x.items)+'개 · 0재고 '+count(x.zero_count)+'개 · 미입력 '+count(x.unmeasured)+'개 · 3일 초과 '+count(x.stale_names?.length)+'개';
 if(key==='anomaly')return '동일 요일 대비 '+(x.ratio_pct==null?'미확인':x.ratio_pct+'%')+' · '+(x.signal==='review'?'매출 감소 확인 필요':x.signal==='within_threshold'?'기준 범위':'비교 자료 부족')+' · 표본 '+count(x.samples)+'일';
 if(key==='logistics')return '예보 '+count(x.covered)+'/'+count(x.total)+'개 지점 · '+(x.fresh?'최신':'갱신 확인 필요')+' · 위험 신호 '+count(x.risks?.length)+'건';
 if(key==='reports')return '전일까지 POS 참고 · 일 '+money(x.daily?.gross)+' / 주 '+money(x.weekly?.gross)+' / 월 '+money(x.monthly?.gross);
 return '실행 결과 저장';
}
function renderProjects(rows,error,watchdogOK){
 let ok=0,partial=0,other=0,waiting=0,errors=0;const map=new Map((rows||[]).map(r=>[r.task,r]));
 for(const [i,[name,key,desc]] of items.entries()){
  const el=progressRows[i],pill=el.querySelector('.nvPill'),detail=el.querySelector('p');
  if(key==='watchdog'){const tone=watchdogOK?'nvOk':'nvWarn';pill.textContent=watchdogOK?'감시 정상':'감시 확인';pill.className='nvPill nvState '+tone;el.dataset.tone=tone;if(watchdogOK)ok++;else other++;continue;}
  const r=map.get(key);let label='배포 확인 중',color='nvMuted',body=desc;
  if(error){label='조회 실패';color='nvWarn';other++;}
  else if(!r){waiting++;}
  else{
   const limit=['aggregation','ads','anomaly'].includes(key)?30:['inventory','logistics'].includes(key)?150:1800;
   const stale=age(r.checked_at)>limit;
   if(r.state==='error'){label='실행 오류';color='nvErr';errors++;}
   else if(stale){label='갱신 확인';color='nvWarn';other++;}
   else if(r.state==='ok'){label='실행 정상';color='nvOk';ok++;}
   else if(r.state==='partial'){label=r.result?.phase==='collecting'?'백업 진행 중':r.result?.phase==='waiting_backup'?'백업 완료 대기':r.result?.phase==='verified'?'저장 검증 완료':'부분 실행 · 검토';color='nvWarn';partial++;}
   else{label='자료 부족';color='nvWarn';other++;}
   body=summarize(key,r)+' · '+fmt(r.checked_at)+'\n'+desc;
  }
  pill.textContent=label;pill.className='nvPill nvState '+color;el.dataset.tone=color;detail.textContent=body;detail.style.whiteSpace='pre-line';
 }
 progressSummary.textContent='11개 과제 · 실행 상태 기준';countBoxes.ok.textContent=ok;countBoxes.review.textContent=partial+other;countBoxes.error.textContent=errors;countBoxes.waiting.textContent=waiting;setMetric('progress',ok+'/11 정상','검토 '+(partial+other)+' · 문제 '+errors,errors?'nvErr':partial+other?'nvWarn':waiting?'nvMuted':'nvOk');
}
let busy=false,last=0,seq=0;
const visible=()=>!document.hidden&&!root.classList.contains('hidden')&&!document.getElementById('app')?.classList.contains('hidden');
async function load(force=false){if(!visible()||busy||(!force&&Date.now()-last<300000))return;const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)return;busy=true;refresh.disabled=true;const run=++seq;resetGroups();info.textContent='상태 조회 중';setMetric('server','미확인','최근 보고 조회 중');setMetric('pc','미확인','최근 연결 조회 중');setMetric('disk','미확인','서버 감시 결과 조회 중');try{const s=await db.auth.getSession(),uid=s.data?.session?.user?.id;if(s.error||!uid)throw Error('관리자 로그인 필요');const own=await db.rpc('store_owner_id');if(own.error||own.data!==uid)throw Error('매장 관리자 전용');let pc,cloud;const [w,projects,livePC]=await Promise.all([db.from('ks_naver_watchdog_v1').select('checked_at,snapshot').eq('user_id',uid).maybeSingle(),db.from('ks_naver_task_results_v1').select('task,checked_at,state,result').eq('user_id',uid).limit(10),db.from('ks_pc_transfer_pilot_v1').select('enabled,heartbeat_at,collector_status_at,collector_status').eq('owner_id',uid).eq('enabled',true).order('heartbeat_at',{ascending:false}).limit(2)]);const snap=w.data?.snapshot,stamp=w.data?.checked_at;const current=!!snap&&age(stamp)<=15;pc=livePC;if(current){cloud={data:snap.cloud||[],error:!snap.cloud_read_ok};}else{cloud=await db.from('ks_cloud_collection_status_v1').select('platform,task,reported_at,last_uploaded_at,last_success_at,state,error_code,collector_generation').eq('user_id',uid);}if(!visible()||run!==seq)return;
const rs=snap?.server;if(!rs)setMetric('disk','3.0GiB','12/15 13:04 실측 · 이전 정보','nvMuted');const first=progressRows[0];if(first){first.querySelector('.nvPill').textContent=current&&rs?.generation>=28?'보고 수신':'배포 확인 중';first.querySelector('p').textContent=current&&rs?.generation>=28?'서버 감시 보고 수신 확인 '+fmt(stamp)+' · 런타임 타이머 기준 (독립 감시 서비스 미설치).':'Gen28 서버 감시 코드 배포 등록 · 실제 보고 수신 확인 전.';}renderProjects(projects.data,projects.error,current&&rs?.generation>=28);add('서버 5분 감시',current?'보고 수신 확인':w.error?'조회 실패':'미보고·갱신 지연','최근 감시 '+fmt(stamp)+' · '+(rs?'Gen'+rs.generation:'Gen28 적용 확인 전'),current?'nvOk':w.error?'nvErr':'nvWarn');if(rs){const free=Number(rs.disk_free_mb),total=Number(rs.disk_total_mb),pct=total>0?Math.round((1-free/total)*100):0;add('서버 디스크',free<2048?'여유 공간 부족':'여유 '+(free/1024).toFixed(1)+'GiB','사용 '+pct+'% · 총 '+(total/1024).toFixed(1)+'GiB · '+fmt(stamp),!current?'nvWarn':free<1024?'nvErr':free<2048?'nvWarn':'nvOk');add('서버 메모리·타이머',current?'상태 확인':'이전 보고','가용 '+rs.memory_available_mb+'MiB / '+rs.memory_total_mb+'MiB · CPU 부하 '+rs.load_1m+' · runtime '+rs.runtime_timer+' · update '+rs.update_timer,!current?'nvWarn':rs.runtime_timer==='failed'||rs.update_timer==='failed'?'nvErr':rs.runtime_timer==='active'&&rs.update_timer==='active'?'nvOk':'nvWarn');}
if(pc.error)add('매장 PC','조회 실패','PC 상태를 확인하지 못했습니다.','nvErr');else{const p=pc.data?.[0];const fresh=age(p?.heartbeat_at)<=7;add('매장 PC 연결',!p?'미확인':fresh?'연결 확인':'연결 확인 필요','최근 연결 '+fmt(p?.heartbeat_at)+' · 확장 버전 '+(p?.collector_status?.version||'미확인'),fresh?'nvOk':'nvWarn');if(p){const st=p.collector_status||{};for(const task of ['ads','reviews'])for(const [key,label] of Object.entries(platforms)){const r=st[task]?.[key];if(!r){add('PC '+label+' '+tasks[task],'미구성','수집 상태 보고 없음');continue;}const due=Date.parse(r.next_target||'');const success=Date.parse(r.last_success||'');const deadline=Number.isFinite(due)?due+5*60000:Number.isFinite(success)?success+15*60000:null;const verified=['DB_VERIFIED','DB_VERIFIED_PARTIAL'].includes(r.code);const overdue=deadline!==null&&Date.now()>deadline;const running=typeof r.code==='string'&&(/RUNNING|IN_PROGRESS/.test(r.code));let state,cls;if(!r.enabled){state='수집 중지';cls='nvMuted';}else if(running){state='수집 진행 중';cls='nvWarn';}else if(verified&&Number.isFinite(success)&&!overdue){state=r.code==='DB_VERIFIED_PARTIAL'?'부분 검증':'DB 저장 확인';cls=r.code==='DB_VERIFIED_PARTIAL'?'nvWarn':'nvOk';}else if(verified&&overdue){state='수집 갱신 지연';cls='nvWarn';}else if(/ERROR|FAILED|FAILURE|RESTRICT|AUTH_REQUIRED|ACCESS_DENIED/i.test(String(r.code||''))){state='수집 오류';cls='nvErr';}else{state='확인 필요';cls='nvWarn';}add('PC '+label+' '+tasks[task],state,'최근 성공 '+fmt(r.last_success)+(Number.isFinite(due)&&r.enabled?' · 다음 예정 '+fmt(r.next_target):'')+' · '+String(r.code||'상태 미확인'),cls);}}}
if(cloud.error)add('네이버 서버','조회 실패','서버 상태를 확인하지 못했습니다.','nvErr');else{const rows=cloud.data||[],latest=rows.map(r=>r.reported_at).filter(Boolean).sort().at(-1);add('네이버 서버 상태 보고',age(latest)<=20?'최근 보고 확인':'보고 지연','최근 보고 '+fmt(latest)+' · 세대 '+(Math.max(0,...rows.map(r=>Number(r.collector_generation)||0))||'미확인'),age(latest)<=20?'nvOk':'nvWarn');for(const r of rows){const inactive=['paused','not_configured'].includes(r.state);const recent=age(r.last_uploaded_at)<=(r.task==='settlement'?1500:15);const ok=r.state==='ok'&&recent&&age(r.reported_at)<=20;const state=inactive?(r.state==='paused'?'중지':'미구성'):ok?'최근 저장 확인':r.state==='restricted'?'접근 제한':r.state==='error'?'오류':r.state==='running'?'실행 보고':'확인 필요';add('서버 '+(platforms[r.platform]||r.platform)+' '+(tasks[r.task]||r.task),state,'최근 저장 '+fmt(r.last_uploaded_at)+' · '+(r.error_code||r.state||'미확인'),ok?'nvOk':inactive?'nvMuted':['error','restricted'].includes(r.state)?'nvErr':'nvWarn');}}
info.textContent='최근 조회 '+fmt(new Date().toISOString())+' · PC 실시간 DB / '+(current?'서버 감시 보고':'서버 기존 DB 보고');
}catch(e){data.replaceChildren();info.textContent='조회 실패 · 관리자 로그인 및 연결 확인';renderProjects([],true,false);setMetric('server','조회 실패','연결 확인 필요','nvErr');setMetric('pc','미확인','조회 실패','nvWarn');setMetric('disk','미확인','조회 실패','nvWarn');}finally{busy=false;refresh.disabled=false;last=Date.now();}}
refresh.onclick=()=>void load(true);new MutationObserver(()=>{if(visible())void load()}).observe(root,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',()=>{if(visible())void load()});setInterval(()=>{if(visible())void load()},300000);void load();
})();