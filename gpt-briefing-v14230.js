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
const sharedSchedule=$('ksBusinessSchedule'),scheduleAnchor=document.createComment('GPT shared schedule');if(sharedSchedule)sharedSchedule.before(scheduleAnchor);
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
#app #ksGptChannelModes231{display:flex;align-items:center;gap:8px;margin-left:auto}
#app #ksGptChannelModes231 button{background:transparent!important;border:0!important;box-shadow:none!important;border-bottom:2px solid transparent!important;border-radius:0!important;color:var(--ks-muted,#64748b)!important;font-weight:450!important;min-height:44px!important;padding:4px 6px!important;white-space:nowrap}
#app #ksGptChannelModes231 button[aria-pressed=true]{color:var(--ks-blue,#2563eb)!important;border-bottom-color:var(--ks-blue,#2563eb)!important;text-decoration:none!important;font-weight:550!important}
#app #ksGptChannels231 .ksChannelGoal1498{padding:10px 0;border-bottom:1px solid var(--ks-line,#e4e9f1);min-width:0}
#app #ksGptChannels231 .ksChannelGoal1498:last-of-type{border-bottom:0}

#aiView .ksGptBody230 .aiHero44 h2{font-size:24px}#ksGptForecast231 p{margin:6px 0}#ksGptForecast231 .ksBriefText230{white-space:pre-wrap;overflow-wrap:anywhere}

#aiView .ksVisual232{min-width:0}
#aiView .ksVisualLegend232{display:flex;gap:14px;margin:0 0 12px;color:var(--ks-muted,#64748b);font-size:11px}
#aiView .ksVisualLegend232 span:before{content:'';display:inline-block;width:9px;height:9px;border-radius:3px;background:#3182f6;margin-right:5px}
#aiView .ksVisualLegend232 span[data-series="1"]:before{background:#a7bade}
#aiView .ksVisualRow232{display:grid;grid-template-columns:64px minmax(0,1fr);gap:8px;align-items:center;margin:9px 0;font-size:12px}
#aiView .ksVisualRow232>b{overflow-wrap:anywhere;font-size:12px}
#aiView .ksVisualBarRow232{display:grid;grid-template-columns:minmax(0,1fr) 96px;gap:6px;align-items:center;margin:3px 0}
#aiView .ksVisualBarRow232>span{text-align:right;white-space:nowrap;font-size:11px;font-variant-numeric:tabular-nums}
#aiView .ksVisualTrack232{height:10px;background:var(--ks-soft,#edf1f7);border-radius:4px;overflow:hidden}
#aiView .ksVisualTrack232 i{display:block;height:100%;background:#3182f6;border-radius:4px}
#aiView .ksVisualTrack232 i[data-series="1"]{background:#a7bade}
#aiView .ksVisualTrack232 i[data-negative="true"]{background:#dc2626}
#aiView .ksAction232{display:flex;gap:8px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--ks-line,#e2e8f0)}
#aiView .ksActionIcon232{display:grid;place-items:center;flex:0 0 24px;height:24px;border-radius:50%;background:var(--ks-soft,#edf1f7);color:#2563eb;font-weight:bold}
@media(max-width:450px){#aiView .ksVisualRow232{grid-template-columns:50px minmax(0,1fr);gap:5px}#aiView .ksVisualBarRow232{grid-template-columns:minmax(0,1fr) 78px}}


#aiView .ksTable233 table{min-width:0!important;width:100%;table-layout:auto;font-size:12px}
#aiView .ksTable233 th,#aiView .ksTable233 td{font-size:12px;padding:9px 4px;white-space:normal;overflow-wrap:anywhere;vertical-align:middle}
#aiView .ksTable233 .ksUp233{color:#15803d;font-weight:650}
#aiView .ksTrendGrid233{display:grid;gap:5px;margin-top:8px;align-items:end}
#aiView .ksTrendCol233{min-width:0;display:grid;grid-template-rows:20px 95px 32px;gap:4px;align-items:end;text-align:center;font-size:11px}
#aiView .ksTrendTrack233{height:95px;background:var(--ks-soft,#edf1f7);border-radius:6px;display:flex;align-items:flex-end;overflow:hidden}
#aiView .ksTrendTrack233 i{display:block;width:100%;background:#3182f6;border-radius:6px}
#aiView .ksTrendCol233 small{font-size:10px;white-space:pre-line;align-self:start}
#aiView .ksGptBody230 .aiHero44{padding:14px!important}
#aiView .ksGptBody230 .aiHero44 h2{font-size:19px;margin:4px 0}
#aiView .ksGptBody230 .ksBriefText230{font-size:13px;line-height:1.55}

`;document.head.append(style);
let gptMode='today';
let provider='gemini',meta=[],context=null,owner='',loadEpoch=0,loadedAt=0,loading=false,latestRows=[],detailsLoaded=false;
function metric(el,name,records){
 const n=records.length,err=n?records.reduce((s,r)=>s+r.error,0)/n:null;
 el.replaceChildren(node('small',name),node('strong',n?Math.max(0,100-err).toFixed(1)+'%':'—'),node('div',n?'평균 오차 '+err.toFixed(1)+'% · '+n+'일':'집계 전','hint'));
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
 basis.textContent=days.size?'최근 30일 · 동일 비교일 '+days.size+'일':'최근 30일 · 공통 비교일 집계 전';basis.title='정확도 = max(0, 100 − 평균 절대오차율). 완료일 기준.';
}
function section(title,value){
 const el=node('section',null,'panel ksBriefSection230');el.append(node('h3',title));
 if(value==null||value===''||(Array.isArray(value)&&!value.length))el.append(node('p','분석 자료 미등록','hint'));
 else if(Array.isArray(value)){const ul=node('ul');for(const item of value)ul.append(node('li',typeof item==='string'?item:JSON.stringify(item),'ksBriefText230'));el.append(ul)}
 else el.append(node('div',typeof value==='string'?value:JSON.stringify(value,null,2),'ksBriefText230'));
 content.append(el);return el;
}
function renderGptCommon(p,d){
 const data=context?.data?.owner===owner?context.data:null;
 const actualDay=day=>{const v=data?.dayMap?.get(day)||data?.historyMap?.get(day);return v?.saleCount>0&&Number.isFinite(v.sales)?v.sales:null};
 const y=shift(d,-1),f=p.forecast||{},prior=latestRows.find(r=>r.brief_date===y),v=Number.isFinite(f.sales)?f.sales:null;
 const monthly=data?.actualPeriod?.(d),hasActual=data&&[...data.dayMap].some(([day,val])=>day.startsWith(d.slice(0,7))&&day<=d&&val.saleCount>0);
 const monthActual=hasActual?monthly?.homeSales:null,profitActual=hasActual?monthly?.homeDifference:null;
 const hero=node('section',null,'panel aiHero44');hero.append(node('small','오늘의 경영 브리핑'),node('h2','오늘 매장 운영 전략'),node('div',p.today||'오늘 GPT 브리핑 미등록','ksBriefText230'));content.append(hero);
 if(p.yesterday)section('어제의 경영 브리핑 · '+y,p.yesterday);
 const cards=node('div',null,'aiGrid44');content.append(cards);
 const items=[['어제 GPT 예상 매출',prior?.first_forecast_sales??prior?.payload?.forecast?.sales,'당시 저장된 종일 예측',actualDay(y),'최종 실적'],['오늘 GPT 예상 매출',v,'GPT 독립 종일 예측',actualDay(d),'현재 실적'],['월 GPT 예상 매출',f.month_sales,'완료 실적 + 잔여 기간 GPT 전망',monthActual,'현재 월 누적 매출'],['월 GPT 예상 잠정손익',f.month_profit,'비용·정산율·추정 자료 반영',profitActual,'현재 월 잠정손익']];
 for(const [index,[label,target,hint,actual,actualLabel]] of items.entries()){
 const card=node('div',null,'aiCard44 ksGoal1495');card.dataset.kind=index===3?'profit':'sales';
 if(index===2){const head=node('div',null,'ksGoalHead193'),link=node('button','예측 변화 이력 보기 ›','ksGoalHistory193');link.type='button';link.onclick=()=>{
 const dlg=node('dialog');dlg.style.width='min(92vw,550px)';dlg.append(node('h3','GPT 월 예상매출 변화 이력'));const close=node('button','닫기','secondary');close.onclick=()=>dlg.close();dlg.append(close);
 const tbl=node('table'),thead=node('thead'),tr=node('tr');for(const v of ['예측일','월 예상 매출'])tr.append(node('th',v));thead.append(tr);tbl.append(thead);const tb=node('tbody');for(const r of meta.filter(x=>x.brief_date.startsWith(d.slice(0,7))).sort((a,b)=>b.brief_date.localeCompare(a.brief_date))){const row=node('tr');row.append(node('td',r.brief_date),node('td',money(r.month_sales)));tb.append(row)}tbl.append(tb);dlg.append(tbl);dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.append(dlg);dlg.showModal();
 };head.append(node('small',label),link);card.append(head)}else card.append(node('small',label));
 if(Number.isFinite(target))card.append(node('strong',money(target)));else if(!Number.isFinite(actual))continue;
 if(Number.isFinite(actual))card.append(node('small',actualLabel,'ksGoalActualLabel1495'),node('b',money(actual),'ksGoalActual1495'));
 const pct=Number.isFinite(actual)&&Number.isFinite(target)&&target>0?actual/target*100:null,done=pct!==null&&pct>=100;card.classList.toggle('ksGoalDone1495',done);card.classList.toggle('ksGoalMiss1498',index===0&&pct!==null&&pct<100);
 const row=node('div',null,'ksGoalRow1495');row.append(node('span',index===3?'손익 달성률':'매출 달성률'),node('b',pct===null?'—':pct.toFixed(1)+'%'));const track=node('div',null,'ksGoalTrack1495'),fill=node('i');fill.style.width=(pct===null?0:Math.min(100,Math.max(0,pct)))+'%';track.append(fill);if(pct!==null)card.append(row,track);cards.append(card)
 }
 if(provider==='gpt'&&sharedSchedule)content.append(sharedSchedule);
 const detail=node('section',null,'panel');detail.id='ksGptForecast231';detail.append(node('h2','GPT AI 매출 예측'));
 const todayBox=node('div',null,'forecast-today40');if(Number.isFinite(v)){todayBox.append(node('b','당일 예측 고정 · '+money(v)));if(Array.isArray(f.range)&&f.range.length===2&&f.range.every(Number.isFinite))todayBox.append(node('p','전망 범위 '+money(f.range[0])+' ~ '+money(f.range[1]),'hint'));if(f.short_summary)todayBox.append(node('p',f.short_summary,'ksBriefText230'));detail.append(todayBox)}
 if(f.summary||f.month_summary){const fold=node('details');fold.append(node('summary','예측 근거'));if(f.summary)fold.append(node('p',f.summary,'hint'));if(f.month_summary)fold.append(node('p',f.month_summary,'hint'));detail.append(fold)}if(Number.isFinite(v))content.append(detail);
 const cols=node('div',null,'aiCols44'),cp=node('section',null,'panel'),head=node('div',null,'ksChannelHead1498'),toolbar=node('div');toolbar.id='ksGptChannelModes231';toolbar.setAttribute('role','group');head.append(node('h2','플랫폼별 예상매출 달성 현황'),toolbar);cp.append(head);
 const host=node('div');host.id='ksGptChannels231';cp.append(host);cols.append(cp);content.append(cols);
 for(const [mode,label] of [['yesterday','어제'],['today','오늘'],['week','이번 주']]){const b=node('button',label);b.type='button';b.dataset.mode=mode;b.onclick=()=>{gptMode=mode;drawGptChannels(host,toolbar,p,d)};toolbar.append(b)}
 drawGptChannels(host,toolbar,p,d);
}
function drawGptChannels(host,toolbar,p,d){
 const shared=window.ksGptCommon231,channelNames1498=shared?.names||{baemin:'배민',coupang:'쿠팡이츠',yogiyo:'요기요',ddangyo:'땡겨요',delivery_special:'배달특급',naver:'네이버',walkin:'포장주문'},channelLogos1498=shared?.logos||{},channelKeys1498=Object.keys(channelNames1498);
 const channelMode1498=gptMode,yesterday=shift(d,-1),monday=shift(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7)),sunday=shift(monday,6);
 for(const b of toolbar.children)b.setAttribute('aria-pressed',String(b.dataset.mode===gptMode));host.replaceChildren();
 const data=context?.data?.owner===owner?context.data:null;
 const a=gptMode==='yesterday'?yesterday:gptMode==='week'?monday:d,b=gptMode==='yesterday'?yesterday:d;
 const actual=shared?.actual(data,a,b)||{values:{}};
 const valid=(g,total)=>g&&Number.isSafeInteger(total)&&total>=0&&channelKeys1498.every(k=>Number.isSafeInteger(g[k])&&g[k]>=0)&&channelKeys1498.reduce((s,k)=>s+g[k],0)===total;
 const forDay=day=>{
 const row=latestRows.find(r=>r.brief_date===day),f=row?.payload?.forecast||{},current=p.forecast||{};
 if(day<=d){const g=f.channels||f.channel_daily?.[day];return valid(g,f.sales)?g:null}
 const g=current.channel_daily?.[day];return valid(g,current.daily_sales?.[day])?g:null
 };
 let goals=null,coverage=0,required=gptMode==='week'?7:1;
 if(gptMode==='week'){const total=Object.fromEntries(channelKeys1498.map(k=>[k,0]));for(let day=monday;day<=sunday;day=shift(day,1)){const g=forDay(day);if(!g)continue;coverage++;for(const k of channelKeys1498)total[k]+=g[k]}if(coverage===required)goals=total}
 else{goals=forDay(a);coverage=goals?1:0}
 const fmt=v=>Number.isFinite(v)?Math.round(v).toLocaleString('ko-KR')+'원':'—',add=(par,tag,cls,txt)=>{const e=node(tag,txt,cls);par.append(e);return e};
  for(const k of channelKeys1498){const target=goals?.[k],v=actual.values[k],ratio=Number.isFinite(v)&&Number.isFinite(target)&&target>0?v/target*100:null,extra=target===0&&Number.isFinite(v)&&v>0,done=extra||ratio!==null&&ratio>=100,failed=channelMode1498==='yesterday'&&ratio!==null&&ratio<100;const row=add(host,'div','ksChannelGoal1498');row.dataset.result=done?'done':failed?'failed':'';const top=add(row,'div','ksChannelTop1498'),brand=add(top,'span','ksChannelBrand1498');if(channelLogos1498[k]){const img=add(brand,'img','ksChannelLogo1498');img.alt=channelNames1498[k]+' 로고';img.src=channelLogos1498[k];img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;brand.classList.add('ksLogoMissing1498')}}else{const ico=add(brand,'span','ksChannelPack1498','▣');ico.setAttribute('aria-hidden','true')}add(top,'span','ksChannelName1498',channelNames1498[k]);add(top,'strong','ksChannelPct1498',extra?'예상 초과':ratio===null?'—':ratio.toFixed(1)+'%');const amounts=add(row,'div','ksChannelAmounts1498');add(amounts,'span','', '실적 '+fmt(v));add(amounts,'span','','예상 '+fmt(target));const track=add(row,'div','ksChannelProgress1498'),fill=add(track,'i');fill.style.width=(extra?100:ratio===null?0:Math.min(100,Math.max(0,ratio)))+'%';track.setAttribute('role','progressbar');track.setAttribute('aria-label',channelNames1498[k]+' 달성률');if(ratio!==null){track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.min(100,Math.max(0,ratio))));track.setAttribute('aria-valuetext',ratio.toFixed(1)+'%')}else {track.setAttribute('aria-valuetext',extra?'예상 외 추가 매출 '+fmt(v):'예측 또는 실적 미확인');if(extra)add(row,'p','hint','예상 외 추가 매출 +'+fmt(v));}}
 let msg=gptMode==='today'?'GPT 독립 종일 예측 · 현재 실적':gptMode==='yesterday'?'어제 전체 실적 · 당시 저장한 GPT 플랫폼별 목표':'이번 주 '+monday+' ~ '+sunday+' · 월요일부터 현재까지 실적 · GPT 주간 종일 목표';
 if(coverage<required)msg='예측 집계 '+coverage+'/'+required+'일';add(host,'p','hint',msg);
}
function chart231(title,rows,unit='원',legend=['실적','GPT 예측']){
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 const data=(Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.label==='string'&&(valid(r.actual)||valid(r.pred))).slice(0,14);
 if(!data.length)return null;
 const box=node('section',null,'panel ksBriefSection230 ksVisual232');box.append(node('h3',title));
 const key=node('div',null,'ksVisualLegend232');for(const [i,label] of legend.entries()){if(!label||!data.some(r=>valid(i===0?r.actual:r.pred)))continue;const item=node('span',label);item.dataset.series=String(i);key.append(item)}box.append(key);
 const max=Math.max(1,...data.flatMap(r=>[r.actual,r.pred]).filter(valid).map(Math.abs));
 const fmt=n=>valid(n)?n.toLocaleString('ko-KR',{maximumFractionDigits:unit==='%'||unit==='시간'?1:0})+unit:'—';
 for(const r of data){const line=node('div',null,'ksVisualRow232');line.append(node('b',r.label));const bars=node('div',null,'ksVisualBars232');
 for(const [i,v] of [r.actual,r.pred].entries()){if(!valid(v))continue;const row=node('div',null,'ksVisualBarRow232'),track=node('div',null,'ksVisualTrack232'),fill=node('i');fill.dataset.series=String(i);if(v<0)fill.dataset.negative='true';fill.style.width=Math.min(100,Math.abs(v)/max*100)+'%';track.append(fill);row.append(track,node('span',fmt(v)));bars.append(row)}line.append(bars);box.append(line)}
 return box;
}
function compactTable233(t){if(!t||typeof t.title!=='string'||!Array.isArray(t.columns)||!Array.isArray(t.rows))return null;const b=node('section',null,'panel ksBriefSection230 ksTable233');b.append(node('h3',t.title));const table=node('table'),head=node('thead'),hr=node('tr');for(const x of t.columns.slice(0,4))hr.append(node('th',x));head.append(hr);table.append(head);const body=node('tbody');for(const r of t.rows.slice(0,12)){if(!Array.isArray(r))continue;const tr=node('tr');for(const x of r.slice(0,4)){const td=node('td',x);if(typeof x==='string'&&/^\+[0-9].*%$/.test(x))td.className='ksUp233';tr.append(td)}body.append(tr)}table.append(body);b.append(table);return b}
function trend233(title,rows){const a=rows.filter(r=>Number.isFinite(r.pred)&&r.pred>=0);if(!a.length)return null;const b=node('section',null,'panel ksBriefSection230 ksTrend233');b.append(node('h3',title));const g=node('div',null,'ksTrendGrid233');g.style.gridTemplateColumns='repeat('+a.length+',minmax(0,1fr))';const max=Math.max(1,...a.map(r=>r.pred));for(const r of a){const c=node('div',null,'ksTrendCol233'),track=node('div',null,'ksTrendTrack233'),fill=node('i');fill.style.height=Math.max(1,r.pred/max*100)+'%';track.append(fill);c.append(node('b',(r.pred/10000).toFixed(0)),track,node('small',r.label.replace(/ /g,'\n')));g.append(c)}b.append(node('p','단위: 만원','hint'),g);return b}
function visualSummary232(p,d){
 const data=context?.data?.owner===owner?context.data:null,f=p.forecast||{};
 const moneyVal=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 const recent=[];for(let i=7;i>=1;i--){const day=shift(d,-i),v=data?.dayMap?.get(day)||data?.historyMap?.get(day),rec=meta.find(x=>x.brief_date===day);recent.push({label:day.slice(5).replace('-','/'),actual:v?.saleCount>0?moneyVal(v.sales):null,pred:rec?.first_forecast_sales??null})}
 const historyChart=chart231('최근 7일 매출',recent);if(historyChart)content.append(historyChart);
 const days=[];for(let i=0;i<7;i++){const day=shift(d,i),target=i===0?f.sales:f.daily_sales?.[day];days.push({label:day.slice(5).replace('-','/')+[' 일',' 월',' 화',' 수',' 목',' 금',' 토'][new Date(day+'T00:00:00Z').getUTCDay()],pred:moneyVal(target)})}
 const outlook=trend233('향후 7일 매출 전망',days);if(outlook)content.append(outlook);
 if(Array.isArray(p.tables))for(const t of p.tables.slice(0,6)){const table=compactTable233(t);if(table)content.append(table)}
 if(Array.isArray(p.visuals))for(const x of p.visuals.slice(0,8)){if(!x||typeof x.title!=='string'||!Array.isArray(x.rows))continue;const c=chart231(x.title,x.rows,typeof x.unit==='string'?x.unit.slice(0,8):'원',Array.isArray(x.legend)&&x.legend.length===2?x.legend.map(String):['실적','비교']);if(c)content.append(c)}
 if(Array.isArray(p.actions)&&p.actions.length){const box=node('section',null,'panel ksBriefSection230');box.append(node('h3','오늘의 실행 사항'));for(const a of p.actions.slice(0,5)){const item=node('div',null,'ksAction232');const text=typeof a==='string'?a:a?.title;if(!text)continue;item.append(node('span',a?.priority==='high'?'!':'✓','ksActionIcon232'),node('div',text,'ksBriefText230'));box.append(item)}content.append(box)}
}
function display(){
 if(sharedSchedule&&content.contains(sharedSchedule))scheduleAnchor.after(sharedSchedule);
 content.replaceChildren();const d=date(),row=latestRows.find(r=>r.brief_date===d);
 const p=row?.payload||{};
 if(row)status.textContent='최종 갱신 '+new Date(row.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · GPT 채팅 분석 결과 · 자동 실행 없음';
 renderGptCommon(p,d);
 visualSummary232(p,d);
 const channelSection=$('ksGptChannels231')?.closest('.aiCols44');const firstVisual=content.querySelector('.ksTrend233');if(channelSection&&firstVisual)channelSection.before(firstVisual);const actions=content.querySelector('.ksAction232')?.closest('section');const hero=content.querySelector('.aiHero44');if(actions&&hero)hero.after(actions);
 for(const [label,key] of [['향후 7일 예측','seven_days'],['확인해야 할 경영 이슈','issues'],['광고·할인·정산·수익성','profitability'],['인력·재고·발주·물류','operations'],['고객·메뉴·리뷰·지점 비교','customers'],['외부환경 및 경영일정','external'],['경영 변경 효과','changes'],['운영 변경 시뮬레이션','simulation'],['데이터 누락·가정·예측 신뢰도','limitations']]){if(p[key]==null||p[key]===''||(Array.isArray(p[key])&&!p[key].length))continue;const detail=node('details',null,'panel ksBriefSection230');detail.append(node('summary',label));const el=section(label,p[key]);el.querySelector('h3')?.remove();el.classList.remove('panel');el.style.marginTop='10px';detail.append(el);content.append(detail);}
 const sources=node('details',null,'panel ksBriefSection230');sources.append(node('summary','분석 근거 및 외부 출처'));
 for(const src of Array.isArray(p.sources)?p.sources:[]){if(typeof src==='string'){sources.append(node('p',src));continue}if(!src||typeof src!=='object')continue;let u;try{u=new URL(src.url)}catch{}if(u&&['https:','http:'].includes(u.protocol)){const a=node('a',src.title||u.hostname,'ksBriefLink230');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';sources.append(a)}else sources.append(node('p',src.title||'출처 확인 필요'))}
 if(sources.querySelector('a,p'))content.append(sources);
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
  const res=await db.from('ks_gpt_briefings_v1').select('brief_date,first_forecast_sales,month_sales:payload->forecast->month_sales').eq('owner_id',uid).gte('brief_date',from).lte('brief_date',d);
  if(epoch!==loadEpoch)return;if(res.error)throw res.error;
  meta=res.data||[];refreshAccuracy();loadedAt=Date.now();
  if(provider==='gpt'){
   const r=await db.from('ks_gpt_briefings_v1').select('brief_date,updated_at,first_forecast_sales,payload').eq('owner_id',uid).lte('brief_date',d).order('brief_date',{ascending:false}).limit(8);
   if(epoch!==loadEpoch)return;if(r.error)throw r.error;
   latestRows=r.data||[];detailsLoaded=true;status.textContent='이 채팅에서 요청한 브리핑만 표시합니다. 아직 오늘 브리핑이 등록되지 않았습니다.';display();
  }
 }catch(e){if(epoch===loadEpoch){status.textContent='GPT 브리핑 조회 실패 · 새로고침해 주세요.';basis.textContent='GPT 예측 이력 조회 실패';}}
 finally{if(epoch===loadEpoch)loading=false}
}
function choose(p){provider=p;panel.dataset.ksAiProvider230=p;gem.setAttribute('aria-pressed',String(p==='gemini'));gpt.setAttribute('aria-pressed',String(p==='gpt'));body.hidden=p!=='gpt';if(p==='gpt'){display();if(loading&&!detailsLoaded){load(true);return}}else if(sharedSchedule&&content.contains(sharedSchedule))scheduleAnchor.after(sharedSchedule);if(!panel.classList.contains('hidden'))load()}
gem.onclick=()=>choose('gemini');gpt.onclick=()=>choose('gpt');reload.onclick=()=>load(true);
let gptActualSignature='';
window.ksGptForecastContext230=(data,history)=>{context={data,history:Array.isArray(history)?history:[]};refreshAccuracy();if(provider==='gpt'&&owner&&data?.owner===owner&&!panel.classList.contains('hidden')){const d=date(),m=data.actualPeriod?.(d),signature=JSON.stringify([owner,d,m?.homeSales,m?.homeDifference,data.dayMap.get(d),data.dayMap.get(shift(d,-1))]);if(signature!==gptActualSignature){gptActualSignature=signature;display()}else{const host=$('ksGptChannels231'),toolbar=$('ksGptChannelModes231');if(host&&toolbar)drawGptChannels(host,toolbar,latestRows.find(r=>r.brief_date===d)?.payload||{},d);}}};
window.addEventListener('ks-brief-owner1495',()=>{loadEpoch++;loading=false;owner='';meta=[];latestRows=[];loadedAt=0;detailsLoaded=false;context=null;refreshAccuracy();display();if(!panel.classList.contains('hidden'))setTimeout(()=>load(true),0)});
new MutationObserver(()=>{if(!panel.classList.contains('hidden'))load()}).observe(panel,{attributes:true,attributeFilter:['class']});
choose('gemini');refreshAccuracy();
})();
