(function gptBriefModule(){
'use strict';
const $=id=>document.getElementById(id);
const date=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const money=n=>n==null||!Number.isFinite(Number(n))?'—':Math.round(Number(n)).toLocaleString('ko-KR')+'원';
const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=String(txt);if(cls)n.className=cls;return n};
const panel=$('aiView');if(!panel||$('ksAiProviders230'))return;
const bar=node('section',null,'panel ksAiTop230');bar.id='ksAiProviders230';
const h=node('h2','AI 예측 정확도');h.style.margin='0 0 8px';bar.append(h);
const grid=node('div',null,'ksAiGrid230');bar.append(grid);
const gm=node('div',null,'ksAiMetric230'),gp=node('div',null,'ksAiMetric230');grid.append(gm,gp);
const basis=node('p','최근 30일 · 최초 당일 예측과 완료 매출 비교','hint');bar.append(basis);
const nav=node('div',null,'ksAiNav230');nav.setAttribute('role','group');nav.setAttribute('aria-label','AI 선택');
const gem=node('button','Gemini'),gpt=node('button','GPT');gem.type=gpt.type='button';nav.append(gem,gpt);bar.append(nav);
const reload=node('button','GPT 브리핑 새로고침','secondary');reload.type='button';
const body=node('section',null,'ksGptBody230');body.hidden=true;
const control=node('div',null,'flex between');control.append(node('h2','GPT 경영 브리핑'),reload);body.append(control);
const status=node('p','이 채팅에서 요청한 브리핑만 표시합니다.','hint');status.setAttribute('role','status');body.append(status);
const content=node('div');body.append(content);
panel.prepend(bar,body);
const legacy=[...panel.children].filter(n=>n!==bar&&n!==body);
legacy.forEach(n=>n.classList.add('ksGeminiLegacy230'));
const style=node('style');style.textContent=`
#aiView[data-ks-ai-provider230=gpt]>.ksGeminiLegacy230{display:none!important}
#aiView .ksGptBody230[hidden]{display:none!important}
#aiView .ksAiGrid230{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#aiView .ksAiMetric230{border:1px solid var(--ks-line,#dce5f1);border-radius:12px;padding:10px;min-width:0;overflow-wrap:anywhere}
#aiView .ksAiMetric230 strong{display:block;font-size:24px;margin:4px 0}
#aiView .ksAiNav230{display:flex;gap:0;border-bottom:1px solid var(--ks-line,#ddd)}
#aiView .ksAiNav230 button{flex:1;min-width:0;border:0!important;box-shadow:none!important;background:transparent!important;color:var(--ks-muted,#64748b)!important;border-radius:0!important}
#aiView .ksAiNav230 button[aria-pressed=true]{color:var(--ks-blue,#2563eb)!important;border-bottom:3px solid var(--ks-blue,#2563eb)!important;font-weight:750}
#aiView .ksGptBody230 .ksBriefText230{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.75}
#aiView .ksGptBody230 .ksBriefSection230{margin:0 0 12px;min-width:0}
#aiView .ksGptBody230 h2{margin:0;font-size:18px}
#aiView .ksGptBody230 h3{font-size:16px;margin:0 0 8px}
#aiView .ksGptBody230 .ksBriefForecast230{font-size:24px;font-weight:750}
#aiView .ksGptBody230 .ksBriefLink230{display:block;overflow-wrap:anywhere;margin:6px 0}
`;document.head.append(style);
let provider='gemini',meta=[],context=null,owner='',loadEpoch=0,loadedAt=0,loading=false,latestRows=[],detailsLoaded=false;
function metric(el,name,records){
 const n=records.length,err=n?records.reduce((s,r)=>s+r.error,0)/n:null;
 el.replaceChildren(node('small',name),node('strong',n?Math.max(0,100-err).toFixed(1)+'%':'—'),node('div',n?'평균 절대오차 '+err.toFixed(1)+'% · '+n+'일':'비교 가능한 이력 없음','hint'));
}
function refreshAccuracy(){
 const now=date(),from=shift(now,-30),data=context?.data;
 const records=(rows)=>rows.filter(r=>r.date>=from&&r.date<now&&r.pred!=null&&Number.isFinite(Number(r.pred))).map(r=>{
  const v=data?.dayMap?.get(r.date)||data?.historyMap?.get(r.date),a=Number(v?.sales);
  return v?.saleCount>0&&a>0&&Number.isFinite(a)?{date:r.date,error:Math.abs(Number(r.pred)-a)/a*100}:null;
 }).filter(Boolean);
 const a=records((context?.history||[]).map(r=>({date:r.date,pred:r.ai})));
 const b=records(meta.map(r=>({date:r.brief_date,pred:r.first_forecast_sales})));
 const days=new Set(a.filter(r=>b.some(q=>q.date===r.date)).map(r=>r.date));
 metric(gm,'Gemini',days.size?a.filter(r=>days.has(r.date)):a);
 metric(gp,'GPT',days.size?b.filter(r=>days.has(r.date)):b);
 basis.textContent=days.size?'최근 30일 · 동일 비교일 '+days.size+'일 · 정확도 = max(0, 100 − 평균 절대오차율) · Gemini 기존 이력 기준 / GPT 최초 당일 예측':'최근 30일 · 동일 비교일 없음 (각 AI 개별 표본, 직접 비교 불가) · 정확도 = max(0, 100 − 평균 절대오차율) · 완료일 매출만';
}
function section(title,value){
 const el=node('section',null,'panel ksBriefSection230');el.append(node('h3',title));
 if(value==null||value===''||(Array.isArray(value)&&!value.length))el.append(node('p','분석 자료 미등록','hint'));
 else if(Array.isArray(value)){const ul=node('ul');for(const item of value)ul.append(node('li',typeof item==='string'?item:JSON.stringify(item),'ksBriefText230'));el.append(ul)}
 else el.append(node('div',typeof value==='string'?value:JSON.stringify(value,null,2),'ksBriefText230'));
 content.append(el);return el;
}
function display(){
 content.replaceChildren();const d=date(),row=latestRows.find(r=>r.brief_date===d);
 if(!row){section('어제 브리핑 · '+shift(d,-1),null);section('오늘 브리핑 · '+d,null);section('오늘 및 향후 매출 예측',null);if(latestRows[0])section('최근 등록 브리핑 · '+latestRows[0].brief_date,latestRows[0].payload?.today||'지난 브리핑이 저장되어 있습니다.');return}
 const p=row.payload||{};
 status.textContent='최종 갱신 '+new Date(row.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · GPT 채팅 분석 결과 · 자동 실행 없음';
 section('어제 경영 결과 · '+shift(d,-1),p.yesterday);
 section('오늘 운영 전략 · '+d,p.today);
 const f=p.forecast||{},box=section('오늘 및 향후 매출·손익 예측',f.summary||null);
 const metrics=node('div',null,'ksAiGrid230');
 for(const [label,val] of [['오늘 예상 매출',f.sales],['오늘 예상 영업이익',f.profit],['월 예상 매출',f.month_sales],['월 예상 영업이익',f.month_profit]]){
  const cell=node('div',null,'ksAiMetric230');cell.append(node('small',label),node('strong',money(val),'ksBriefForecast230'));metrics.append(cell);
 }box.append(metrics);
 if(row.first_forecast_sales!=null)box.append(node('p','정확도 평가용 최초 예측 '+money(row.first_forecast_sales),'hint'));
 for(const [label,key] of [['향후 7일 예측','seven_days'],['확인해야 할 경영 이슈','issues'],['광고·할인·정산·수익성','profitability'],['인력·재고·발주·물류','operations'],['고객·메뉴·리뷰·지점 비교','customers'],['외부환경 및 경영일정','external'],['경영 변경 효과','changes'],['운영 변경 시뮬레이션','simulation'],['데이터 누락·가정·예측 신뢰도','limitations']])section(label,p[key]);
 const sources=node('section',null,'panel ksBriefSection230');sources.append(node('h3','분석 근거 및 외부 출처'));
 for(const src of Array.isArray(p.sources)?p.sources:[]){if(typeof src==='string'){sources.append(node('p',src));continue}if(!src||typeof src!=='object')continue;let u;try{u=new URL(src.url)}catch{}if(u&&['https:','http:'].includes(u.protocol)){const a=node('a',src.title||u.hostname,'ksBriefLink230');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';sources.append(a)}else sources.append(node('p',src.title||'출처 확인 필요'))}
 if(!sources.querySelector('a,p'))sources.append(node('p','출처 미등록','hint'));content.append(sources);
}
async function load(force=false){
 if(loading&&!force)return;const db=window.__ksSharedDb;if(!db)return;
 const epoch=++loadEpoch;loading=true;
 try{
  const {data:{session}}=await db.auth.getSession();if(epoch!==loadEpoch)return;
  const uid=session?.user?.id||'';if(!uid){meta=[];latestRows=[];owner='';refreshAccuracy();display();return}
  if(uid!==owner){owner=uid;meta=[];latestRows=[];loadedAt=0;detailsLoaded=false;refreshAccuracy();display()}
  if(!force&&Date.now()-loadedAt<60000&&(provider!=='gpt'||detailsLoaded))return;
  const d=date(),from=shift(d,-30);
  const res=await db.from('ks_gpt_briefings_v1').select('brief_date,first_forecast_sales').eq('owner_id',uid).gte('brief_date',from).lte('brief_date',d);
  if(epoch!==loadEpoch)return;if(res.error)throw res.error;
  meta=res.data||[];refreshAccuracy();loadedAt=Date.now();
  if(provider==='gpt'){
   const r=await db.from('ks_gpt_briefings_v1').select('brief_date,updated_at,first_forecast_sales,payload').eq('owner_id',uid).lte('brief_date',d).order('brief_date',{ascending:false}).limit(1);
   if(epoch!==loadEpoch)return;if(r.error)throw r.error;
   latestRows=r.data||[];detailsLoaded=true;status.textContent='이 채팅에서 요청한 브리핑만 표시합니다. 아직 오늘 브리핑이 등록되지 않았습니다.';display();
  }
 }catch(e){if(epoch===loadEpoch){status.textContent='GPT 브리핑 조회 실패 · 새로고침해 주세요.';basis.textContent='GPT 예측 이력 조회 실패';}}
 finally{if(epoch===loadEpoch)loading=false}
}
function choose(p){provider=p;panel.dataset.ksAiProvider230=p;gem.setAttribute('aria-pressed',String(p==='gemini'));gpt.setAttribute('aria-pressed',String(p==='gpt'));body.hidden=p!=='gpt';if(p==='gpt')display();if(!panel.classList.contains('hidden'))load()}
gem.onclick=()=>choose('gemini');gpt.onclick=()=>choose('gpt');reload.onclick=()=>load(true);
window.ksGptForecastContext230=(data,history)=>{context={data,history:Array.isArray(history)?history:[]};refreshAccuracy()};
window.addEventListener('ks-brief-owner1495',()=>{loadEpoch++;loading=false;owner='';meta=[];latestRows=[];loadedAt=0;detailsLoaded=false;context=null;refreshAccuracy();display();if(!panel.classList.contains('hidden'))setTimeout(()=>load(true),0)});
new MutationObserver(()=>{if(!panel.classList.contains('hidden'))load()}).observe(panel,{attributes:true,attributeFilter:['class']});
choose('gemini');refreshAccuracy();
})();
