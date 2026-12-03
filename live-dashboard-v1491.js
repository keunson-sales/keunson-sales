/* KEUNSON V14.91 — dashboard module; read-only, no independent polling. */
(function install(root){
  'use strict';
  const CHANNELS=[['baemin','배민','배민','#18a6a2'],['coupang','쿠팡이츠','CE','#d85a30'],['yogiyo','요기요','요기','#e93866'],['ddangyo','땡겨요','땡','#e97d23'],['special','배달특급','특급','#385fc8'],['naver','네이버','N','#0ba953'],['walkin','포장주문','포장','#64748b']];
  const CUTOFF='2026-12-01', DAY=86400000, cache=new Map();
  const day=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*DAY).toISOString().slice(0,10);
  const start=d=>Date.parse(d+'T00:00:00+09:00');
  const stamp=t=>new Date(t).getTime();
  const amount=x=>Number.isFinite(Number(x))?Number(x):0;
  const format=n=>Math.round(n).toLocaleString('ko-KR');
  const money=n=>n==null?'—':format(n)+'원';
  const rate=(n,d)=>d>0?n/d*100:null;
  const pct=n=>n==null?'—':n.toFixed(1)+'%';
  const key=r=>JSON.stringify([r.channel,r.order_id,stamp(r.ordered_at)]);
  function historyDays(d){
    const prev=shift(d,-1),same=Array.from({length:7},(_,i)=>shift(d,-7*(i+1))).filter(x=>x>=CUTOFF);
    return {prev:prev>=CUTOFF?prev:null,same,dates:[prev,...same].filter(x=>x>=CUTOFF)};
  }
  function adjusted(raw,edits){
    const latest=new Map(edits.map(x=>[key(x),x]));
    return raw.flatMap(r=>{const x=latest.get(key(r));if(!x||x.action==='restore')return [r];if(['cancel','exclude'].includes(x.action))return [];return [{...r,gross:x.gross,discount:x.discount,paid:x.gross-x.discount,tip:x.tip,discount_known:true}]});
  }
  function walkin(raw){return raw.filter(r=>r.state==='active').map(r=>({channel:'walkin',order_id:r.order_id,ordered_at:r.ordered_at,gross:r.sale,paid:r.sale,discount:0,discount_known:false,tip:0,source:r.source}));}
  function summarize(rows,d,limit=DAY,channel='all'){
    const hours=Array(24).fill(0);let gross=0,orders=0,discount=0,paid=0,tip=0,unknown=false;
    const base=start(d);
    for(const r of rows){
      if(channel!=='all'&&r.channel!==channel)continue;
      const ms=stamp(r.ordered_at)-base;
      if(!Number.isFinite(ms)||ms<0||ms>=limit||ms>=DAY)continue;
      const v=amount(r.gross);hours[Math.floor(ms/3600000)]+=v;gross+=v;orders++;discount+=amount(r.discount);paid+=amount(r.paid);tip+=amount(r.tip);unknown||=r.discount_known===false;
    }
    return {gross,orders,discount,paid,tip,unknown,hours,aov:orders?gross/orders:null,discountRate:rate(discount,gross)};
  }
  function comparisons(current,d,history,limit,channel='all'){
    const s=summarize(current,d,limit,channel);
    const h=historyDays(d),previous=h.prev&&history?.get(h.prev),samples=h.same.map(date=>({date,data:history?.get(date)})).filter(x=>x.data?.observed);
    const full=previous?.observed?summarize(previous.rows,h.prev,DAY,channel):null;
    const prior=previous?.observed?summarize(previous.rows,h.prev,limit,channel):null;
    const totals=samples.map(x=>summarize(x.data.rows,x.date,DAY,channel));
    const mean=totals.length?Array.from({length:24},(_,i)=>totals.reduce((v,x)=>v+x.hours[i],0)/totals.length):null;
    const meanToNow=samples.length?samples.reduce((v,x)=>v+summarize(x.data.rows,x.date,limit,channel).gross,0)/samples.length:null;
    return {current:s,prior,full,mean,meanToNow,samples:samples.length};
  }
  async function readPages(db,owner,table,columns,order,dates,signal){
    if(!dates.length)return [];
    const ranges=dates.map(d=>[new Date(start(d)).toISOString(),new Date(start(d)+DAY).toISOString()]);
    const result=[];
    for(let offset=0;offset<10000;offset+=500){
      let q=db.from(table).select(columns).eq('owner_id',owner);
      if(ranges.length===1)q=q.gte('ordered_at',ranges[0][0]).lt('ordered_at',ranges[0][1]);
      else q=q.or(ranges.map(([a,b])=>'and(ordered_at.gte.'+a+',ordered_at.lt.'+b+')').join(','));
      for(const k of order)q=q.order(k);
      const r=await q.range(offset,offset+499).abortSignal(signal);
      if(r.error)throw Error(r.error.message||'조회 실패');
      if(!Array.isArray(r.data)||signal.aborted)throw Error('조회 중단');
      result.push(...r.data);
      if(r.data.length<500)return result;
    }
    throw Error('비교 자료 조회 한도');
  }
  const readWalkin=(db,owner,dates,signal)=>readPages(db,owner,'walkin_orders_v110','order_id,ordered_at,source,state,sale,card,cash',['ordered_at','order_id'],dates,signal);
  async function history(db,owner,d,signal){
    const {dates}=historyDays(d);
    if(!dates.length)return new Map();
    const k=JSON.stringify([owner,d]),hit=cache.get(k);
    if(hit&&hit.expires>Date.now())return hit.promise;
    const promise=(async()=>{
      const [raw,edits,w]=await Promise.all([
        readPages(db,owner,'printer_orders_v14','channel,order_id,ordered_at,gross,discount,paid,tip,discount_known',['ordered_at','channel','order_id'],dates,signal),
        readPages(db,owner,'printer_adjustments_v16','id,channel,order_id,ordered_at,action,gross,discount,tip',['id'],dates,signal),
        readWalkin(db,owner,dates,signal)]);
      const by=new Map(dates.map(d=>[d,{observed:false,rows:[]}]));
      for(const r of [...raw,...w]){const v=by.get(day(r.ordered_at));if(v)v.observed=true;}
      for(const r of [...adjusted(raw,edits),...walkin(w)])by.get(day(r.ordered_at))?.rows.push(r);
      return by;
    })();
    const entry={expires:Date.now()+3600000,promise};cache.set(k,entry);
    promise.catch(()=>{if(cache.get(k)===entry)cache.delete(k)});
    while(cache.size>12)cache.delete(cache.keys().next().value);
    return promise;
  }
  let ai=null,currentMount=null,selection='all',scope='',tipNode=null,tipAnchor=null,eventsReady=false;
  const el=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;return x};
  const add=(parent,tag,cls,txt)=>{const x=el(tag,cls,txt);parent.append(x);return x};
  function hideTip(){if(tipNode)tipNode.hidden=true;tipAnchor=null;}
  function tooltip(anchor,txt,toggle=false){
    if(toggle&&tipAnchor===anchor&&!tipNode?.hidden){hideTip();return;}
    if(!tipNode){tipNode=el('div','ks1491tip');tipNode.id='ks1491tip';tipNode.setAttribute('role','tooltip');document.body.append(tipNode);}
    tipNode.textContent=txt;tipNode.hidden=false;tipAnchor=anchor;
  }
  function bindTip(b,txt){
    b.setAttribute('aria-label',txt);b.setAttribute('aria-describedby','ks1491tip');
    b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')tooltip(b,txt);});
    b.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')hideTip();});
    b.addEventListener('focus',()=>{if(matchMedia('(hover: hover)').matches||b.matches(':focus-visible'))tooltip(b,txt);});
    b.addEventListener('blur',hideTip);
    b.addEventListener('click',e=>{e.stopPropagation();tooltip(b,txt);});
  }
  function info(parent,txt){const b=add(parent,'button','ks1491info','ⓘ');b.type='button';bindTip(b,txt);}
  function diff(a,b){return b!=null&&b>0?(a-b)/b*100:null;}
  function change(parent,a,b){const p=diff(a,b);const x=add(parent,'strong','ks1491delta',p==null?'—':(p>0?'+':'')+pct(p));if(p!=null)x.dataset.dir=p>0?'up':p<0?'down':'flat';return x;}
  function kpi(host,label,help,cls=''){
    const card=add(host,'section','ks1491kpi '+cls),head=add(card,'div','ks1491label',label);info(head,help);return card;
  }
  function compareMetric(card,value,prior,unit='원'){
    const row=add(card,'div','ks1491metric');add(row,'strong','ks1491value',value==null?'—':format(value)+unit);
    const side=add(row,'div','ks1491side');change(side,value??0,prior);add(side,'small','',prior==null?'전일 —':'(전일 '+format(prior)+unit+')');
  }
  function setAI(value){ai=value;if(currentMount?.alive())currentMount.paintAI();}
  function invalidate(){cache.clear();}
  function reset(){invalidate();ai=null;currentMount=null;selection='all';scope='';hideTip();}
  function style(){
    if(document.getElementById('ks1491style'))return;
    const s=el('style');s.id='ks1491style';s.textContent=`
#app #plStats.ks1491stats{display:grid!important;grid-template-columns:repeat(6,minmax(0,1fr))!important;gap:12px;align-items:stretch;margin:14px 0}
.ks1491kpi,.ks1491card{border:1px solid var(--ks-line,#dfe6f1);background:var(--ks-surface,#fff);border-radius:17px;padding:17px;min-width:0;box-shadow:0 2px 7px #14243d07}
.ks1491kpi{grid-column:span 2;color:var(--ks-text,#17243b)}.ks1491kpi.hero,.ks1491kpi.ai{grid-column:span 3}.ks1491kpi.hero{background:linear-gradient(125deg,#102c57,#194e99);color:white;border-color:transparent}.ks1491kpi.ai{background:linear-gradient(130deg,#eef5ff,#dbeafe);color:#143568}
.ks1491label{display:flex;align-items:center;gap:5px;font-size:14px;font-weight:700;margin-bottom:10px}.ks1491metric{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.ks1491value{font-size:clamp(20px,2.2vw,32px);font-weight:800;letter-spacing:-.8px;font-variant-numeric:tabular-nums;white-space:nowrap}.ks1491side{text-align:right;display:grid;gap:3px}.ks1491side small,.ks1491muted{font-size:11px;color:#64748b;line-height:1.4}.hero .ks1491side small,.hero .ks1491label{color:#e4efff}.ks1491delta{font-size:15px;font-weight:800;color:#64748b;white-space:nowrap}.ks1491delta[data-dir=up]{color:#07834b}.ks1491delta[data-dir=down]{color:#dc4c53}.hero .ks1491delta[data-dir=up]{color:#a7f3d0}.hero .ks1491delta[data-dir=down]{color:#fecaca}.ks1491rate{font-size:18px;color:#2563eb;font-weight:800}
#app #plStats .ks1491info,#app #plTables .ks1491info{padding:0!important;min-height:24px!important;min-width:24px!important;border:0!important;border-radius:50%!important;background:transparent!important;color:inherit!important;font-size:15px!important;line-height:24px!important}
.ks1491progress{height:7px;background:#c9d8ef;border-radius:10px;overflow:hidden;margin-top:7px}.ks1491progress i{display:block;height:100%;background:#2473ed;border-radius:10px}.ks1491sub{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:8px 24px;font-size:12px;color:var(--ks-muted,#64748b);padding:0 4px}
.ks1491grid{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(0,1fr);gap:14px;margin:18px 0}.ks1491head{display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:12px}.ks1491head h3{font-size:16px;margin:0!important;display:flex;align-items:center;gap:3px}.ks1491legend{display:flex;flex-wrap:wrap;gap:10px;font-size:11px;color:var(--ks-muted,#64748b)}.ks1491legend span{display:flex;align-items:center;gap:4px;white-space:nowrap}.ks1491legend i{display:inline-block;width:11px;height:11px;border-radius:3px;background:#2469e8}.ks1491legend .avg{background:#dbe8ff}.ks1491legend .prev{height:2px;background:#7967cc;border-radius:0}.ks1491legend .vertical{width:2px;height:12px;background:#7967cc}
.ks1491graph{display:grid;grid-template-columns:43px minmax(0,1fr);gap:5px;margin-top:14px;min-width:0}.ks1491axis{display:flex;flex-direction:column;justify-content:space-between;height:202px;font-size:10px;text-align:right;color:var(--ks-muted,#64748b)}.ks1491plot{position:relative;height:202px;display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;border-bottom:1px solid #dce5f4;background:repeating-linear-gradient(to top,transparent 0,transparent calc(25% - 1px),#e5eaf3 calc(25% - 1px),#e5eaf3 25%)}.ks1491plot button{position:relative;min-width:0!important;width:100%;min-height:0!important;height:100%;margin:0!important;padding:0!important;border:0!important;background:transparent!important;border-radius:5px!important}.ks1491plot button:focus-visible{outline:2px solid #7967cc;outline-offset:1px}.ks1491bar{position:absolute;bottom:0;left:0;right:0;background:#dbe8ff;border-radius:4px 4px 0 0;pointer-events:none}.ks1491bar.real{left:12%;right:12%;background:linear-gradient(0deg,#2157dc,#3688f4)}.ks1491line{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:2;overflow:visible}.ks1491hours{display:grid;grid-template-columns:repeat(24,minmax(0,1fr));gap:3px;font-size:10px;color:var(--ks-muted,#64748b);text-align:center;margin:7px 0 0 48px}.ks1491channels{display:grid;gap:5px}.ks1491channel{display:grid!important;grid-template-columns:30px minmax(46px,auto) minmax(20px,1fr) auto;gap:7px;align-items:center;width:100%;text-align:left!important;border:1px solid transparent!important;border-radius:10px!important;background:transparent!important;color:var(--ks-text,#17243b)!important;padding:7px 3px!important;min-height:48px!important;margin:0!important}#app #plTables .ks1491channel[aria-pressed=true]{background:#edf4ff!important;border-color:#a6c5fb!important;color:#16478e!important}.ks1491icon{display:grid;place-items:center;width:28px;height:28px;border-radius:8px;color:white;font-size:10px;font-weight:800;letter-spacing:-.4px}.ks1491track{height:16px;position:relative;background:#f0f3f9;border-radius:8px;min-width:0}.ks1491track i{display:block;position:absolute;left:0;top:0;bottom:0;border-radius:8px;background:#dbe8ff}.ks1491track i.real{top:3px;bottom:3px;background:linear-gradient(90deg,#2157dc,#3688f4)}.ks1491track i.mark{width:2px!important;top:-3px;bottom:-3px;background:#7967cc;z-index:2;border-radius:2px}.ks1491channel .ks1491side{font-size:12px;white-space:nowrap}.ks1491channel .ks1491delta{font-size:11px}.ks1491guide{grid-column:1/-1;font-size:12px;color:var(--ks-muted,#64748b)}.ks1491guide summary{cursor:pointer;font-weight:700}.ks1491guide p{margin:8px 0;line-height:1.65}.ks1491tip{position:fixed!important;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:2147483000;max-width:min(90vw,440px);width:max-content;white-space:pre-line;pointer-events:none;padding:12px 15px;color:#fff;background:#24344d;border-radius:12px;font-size:13px;line-height:1.6;box-shadow:0 5px 18px #14243d33}.ks1491tip[hidden]{display:none!important}
@media(max-width:1100px){.ks1491grid{grid-template-columns:1fr}.ks1491kpi{padding:13px}.ks1491metric{gap:5px}}
@media(max-width:600px){#app #plStats.ks1491stats{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:8px}.ks1491kpi.hero,.ks1491kpi.ai,.ks1491kpi.discount{grid-column:1/-1}.ks1491kpi{grid-column:span 1;padding:13px}.ks1491card{padding:11px}.ks1491value{font-size:22px}.ks1491kpi:not(.hero):not(.ai):not(.discount) .ks1491metric{display:grid;gap:4px}.ks1491kpi:not(.hero):not(.ai):not(.discount) .ks1491side{text-align:left}.ks1491grid{gap:10px}.ks1491plot,.ks1491axis{height:160px}.ks1491graph{grid-template-columns:33px minmax(0,1fr)}.ks1491plot,.ks1491hours{gap:1px}.ks1491hours{margin-left:38px}.ks1491hours span:nth-child(even){visibility:hidden}.ks1491channel{grid-template-columns:28px 55px minmax(10px,1fr) auto;gap:5px;font-size:12px}.ks1491head{gap:8px}.ks1491head h3{font-size:15px}.ks1491legend{font-size:10px;gap:7px}.ks1491channel .ks1491side{font-size:11px}}
`;document.head.append(s);
    if(!eventsReady){eventsReady=true;document.addEventListener('pointerdown',e=>{if(tipAnchor&&!tipAnchor.contains(e.target))hideTip();});document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip();});root.addEventListener('ks-sales-changed',invalidate);document.getElementById('logout')?.addEventListener('click',reset);}
  }
  function draw(ctx){
    const {owner,d,rows,history:hist,limit,walkKnown,historyOK,walkRows,alive}=ctx;
    if(!alive())return;style();hideTip();
    const mountScope=JSON.stringify([owner,d]);if(scope!==mountScope){scope=mountScope;selection='all';}
    const stats=document.getElementById('plStats'),tables=document.getElementById('plTables');
    const old=tables.querySelector('.ks-viz-grid,.ks1491grid');if(!old)return;
    const c=comparisons(rows,d,hist,limit),s=c.current,full=c.full,prior=c.prior;
    stats.classList.add('ks1491stats');stats.replaceChildren();
    const sales=kpi(stats,d===day(Date.now())?'오늘 상품매출':'상품매출','수집된 배달 상품매출과 포장 결제액 기준. 전일 대비는 같은 시각까지의 누적 매출입니다. 미수집 주문은 포함하지 않습니다.','hero');
    compareMetric(sales,s.gross,walkKnown?prior?.gross:null);
    const heroSide=sales.querySelector('.ks1491side');heroSide.prepend(el('small','','전일 대비'));
    const forecast=kpi(stats,'AI 예상 매출','AI 경영관리에서 기존에 계산된 하루 전체 AI 예측입니다. 저장된 AI 예측이 없으면 표시하지 않으며 새 AI 요청을 실행하지 않습니다.','ai');
    const forecastBody=add(forecast,'div','');
    function paintAI(){if(!alive())return;forecastBody.replaceChildren();const target=ai?.owner===owner&&ai.date===d&&Number.isFinite(ai.sales)&&ai.sales>0?ai.sales:null;const r=add(forecastBody,'div','ks1491metric');add(r,'strong','ks1491value',money(target));const side=add(r,'div','ks1491side');add(side,'small','','달성률');add(side,'strong','',target&&walkKnown?pct(s.gross/target*100):'—');const prog=add(forecastBody,'div','ks1491progress');add(prog,'i').style.width=(target&&walkKnown?Math.min(100,Math.max(0,s.gross/target*100)):0)+'%';}
    currentMount={alive,paintAI};paintAI();
    compareMetric(kpi(stats,'주문수','전일 같은 시각까지의 정상 주문 건수와 비교합니다. 취소·제외 주문은 제외합니다.'),s.orders,walkKnown?prior?.orders:null,'건');
    compareMetric(kpi(stats,'객단가','현재 상품매출 ÷ 정상 주문수. 전일 값은 전일 하루 전체의 평균 객단가입니다.'),s.aov,walkKnown?full?.aov:null);
    const discount=kpi(stats,'고객할인','확인된 고객 할인액입니다. 할인율은 표시 상품매출 대비 확인된 할인액으로 계산합니다. 포장 결제액의 할인 전 금액 및 할인 미확인 주문은 별도로 수집되지 않아 실제 전체 할인율과 차이가 있을 수 있습니다. 전일은 하루 전체입니다.','discount');
    const dr=add(discount,'div','ks1491metric'),left=add(dr,'div',''),right=add(dr,'div','ks1491side');
    add(left,'strong','ks1491value',money(s.discount));add(left,'div','ks1491muted',full&&walkKnown?'(전일 '+money(full.discount)+')':'전일 —');add(right,'strong','ks1491rate',s.discountRate==null?'—':s.discountRate.toFixed(2)+'%');add(right,'small','',full?.discountRate!=null&&walkKnown?'(전일 '+full.discountRate.toFixed(2)+'%)':'전일 —');
    const sub=add(stats,'div','ks1491sub');add(sub,'span','','할인 후 상품매출 '+money(s.paid)+(s.unknown?' · 잠정':''));add(sub,'span','','고객 배달비 '+money(s.tip));if(!walkKnown)add(sub,'span','','포장 조회 불가 · 배달 수집분만 표시');else add(sub,'span','','포장 결제액 포함 · 미수집 주문 제외');
    const grid=el('div','ks1491grid'),hour=add(grid,'section','ks1491card'),platform=add(grid,'section','ks1491card');
    const guide=add(grid,'details','ks1491guide');add(guide,'summary','','그래프 안내');add(guide,'p','','오늘: 선택일 수집 매출 · 평균: 이전 같은 요일 중 주문 자료가 있는 최대 7일의 시간대별 평균 · 전일: 전날 실제 시간대별 수집 매출. 플랫폼별 비교는 선택일과 같은 시각까지의 누적액입니다. 자료 없음과 실제 0원은 다릅니다. 평균·전일은 수집된 자료 기준이며 완전한 매출을 보장하지 않습니다.');
    function legend(parent,vertical,avgN,hasPrev){
      const l=add(parent,'div','ks1491legend');for(const [cl,t,show] of [['','오늘',true],['avg','평균'+(avgN?' ('+avgN+'일)':''),avgN>0],[vertical?'vertical':'prev','전일',hasPrev]])if(show){const x=add(l,'span');add(x,'i',cl);x.append(document.createTextNode(t));}
    }
    function hourly(){
      hour.replaceChildren();const cc=comparisons(rows,d,hist,limit,selection),v=cc.current.hours,p=cc.full?.hours,a=cc.mean;
      const head=add(hour,'div','ks1491head'),h=add(head,'h3','',selection==='all'?'시간대별 상품매출':CHANNELS.find(x=>x[0]===selection)[1]+' 시간대별 매출');info(h,'오늘 막대는 수집된 실적입니다. 평균은 같은 요일의 과거 자료 최대 7일, 전일 선은 전날 각 시간대 매출입니다. 진행 중인 시간은 현재까지의 실적입니다.');
      legend(head,false,cc.samples,!!p);
      const maxValue=Math.max(1,...v,...(p||[]),...(a||[])),step=Math.max(1,Math.pow(10,Math.floor(Math.log10(maxValue)))/2),max=Math.ceil(maxValue/step)*step;
      const gr=add(hour,'div','ks1491graph'),axis=add(gr,'div','ks1491axis');for(let i=4;i>=0;i--)add(axis,'span','',max>=10000?(max*i/4/10000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'만':format(max*i/4));
      const plot=add(gr,'div','ks1491plot');
      for(let i=0;i<24;i++){
        const b=add(plot,'button');b.type='button';
        if(a)add(b,'i','ks1491bar').style.height=100*a[i]/max+'%';
        add(b,'i','ks1491bar real').style.height=100*v[i]/max+'%';
        bindTip(b,String(i).padStart(2,'0')+'시 · '+(selection==='all'?'전체':CHANNELS.find(x=>x[0]===selection)[1])+'\n오늘 '+money(v[i])+'\n전일 '+money(p?.[i])+'\n평균 '+money(a?.[i]));
      }
      if(p){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 240 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('class','ks1491line');svg.setAttribute('aria-hidden','true');const points=p.map((n,i)=>(i*10+5)+','+(100-100*n/max)).join(' ');for(const [stroke,width] of [['#ffffff',3],['#7967cc',1.5]]){const line=document.createElementNS(ns,'polyline');for(const [k,v] of Object.entries({points,fill:'none',stroke,'stroke-width':width,'vector-effect':'non-scaling-stroke','stroke-linejoin':'round','stroke-linecap':'round'}))line.setAttribute(k,v);svg.append(line);}plot.append(svg);}
      const labels=add(hour,'div','ks1491hours');for(let i=0;i<24;i++)add(labels,'span','',String(i).padStart(2,'0'));
      if(!historyOK)add(hour,'p','ks1491muted','비교 자료 조회 실패 · 현재 매출만 표시');else if(!cc.samples)add(hour,'p','ks1491muted','같은 요일 평균 자료가 쌓이면 자동 표시됩니다.');
    }
    function platforms(){
      platform.replaceChildren();const head=add(platform,'div','ks1491head'),h=add(head,'h3','','플랫폼별 상품매출');info(h,'플랫폼 아이콘 또는 행을 누르면 시간대별 그래프가 해당 채널로 변경됩니다. 다시 누르면 전체 매출로 복귀합니다. 전일과 평균은 같은 시각까지의 누적액입니다.');
      legend(head,true,c.samples,!!c.prior);
      const list=add(platform,'div','ks1491channels'),data=CHANNELS.map(ch=>({ch,...comparisons(rows,d,hist,limit,ch[0])}));
      const max=Math.max(1,...data.flatMap(x=>[x.current.gross,x.prior?.gross||0,x.meanToNow||0]));
      for(const x of data){const [k,name,icon,color]=x.ch,b=add(list,'button','ks1491channel');b.type='button';b.dataset.channel=k;b.setAttribute('aria-pressed',String(selection===k));b.setAttribute('aria-label',name+' 시간대별 매출 표시');const ic=add(b,'span','ks1491icon',icon);ic.style.background=color;add(b,'span','',name);const track=add(b,'span','ks1491track');if(x.meanToNow!=null)add(track,'i').style.width=100*x.meanToNow/max+'%';add(track,'i','real').style.width=100*x.current.gross/max+'%';if(x.prior){const m=add(track,'i','mark');m.style.left='calc('+100*x.prior.gross/max+'% - 1px)';}const side=add(b,'span','ks1491side');add(side,'strong','',k==='walkin'&&!walkKnown?'—':money(x.current.gross));change(side,x.current.gross,k==='walkin'&&!walkKnown?null:x.prior?.gross);b.onclick=ev=>{selection=selection===k?'all':k;hourly();platforms();hideTip();if(ev.detail===0)platform.querySelector('[data-channel="'+k+'"]')?.focus();if(matchMedia('(max-width:600px)').matches)hour.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};b.addEventListener('pointerenter',ev=>{if(ev.pointerType==='mouse')tooltip(b,name+'\n오늘 '+money(k==='walkin'&&!walkKnown?null:x.current.gross)+'\n전일 '+money(x.prior?.gross)+'\n평균 '+money(x.meanToNow));});b.addEventListener('pointerleave',hideTip);}
      const footer=add(platform,'div','ks1491head');const all=add(footer,'button','secondary','전체 보기');all.type='button';all.onclick=()=>{selection='all';hourly();platforms();};
      const detail=add(footer,'button','secondary','포장 주문 상세');detail.type='button';detail.onclick=()=>root.ksOpenChannelSales?.('walkin',d);
      if(walkKnown){const p=walkRows.filter(r=>r.state==='active'&&r.source==='pos'),k=walkRows.filter(r=>r.state==='active'&&r.source==='kiosk');add(platform,'p','ks1491muted','포스 '+p.length+'건 · '+money(p.reduce((v,r)=>v+amount(r.sale),0))+' / 키오스크 '+k.length+'건 · '+money(k.reduce((v,r)=>v+amount(r.sale),0)));}else add(platform,'p','ks1491muted','포장 수집 자료 조회 불가');
    }
    hourly();platforms();old.replaceWith(grid);
    const status=document.getElementById('plStatus');if(status)status.textContent+=' · '+(walkKnown?'포장 정상 '+walkRows.filter(r=>r.state==='active').length+'건':'포장 자료 미확인');
  }
  async function render({db,owner,d,delivery,alive}){
    if(!alive())return;
    const signal=AbortSignal.timeout(16000);
    const [w,h]=await Promise.allSettled([d>=CUTOFF?readWalkin(db,owner,[d],signal):Promise.reject(Error('수집 시작 이전')),history(db,owner,d,signal)]);
    if(!alive())return;
    const walkKnown=w.status==='fulfilled',walkRows=walkKnown?w.value:[],historyOK=h.status==='fulfilled'&&walkKnown;
    const rows=[...delivery,...walkin(walkRows)];
    const limit=d===day(Date.now())?Math.max(0,Math.min(DAY,Date.now()-start(d))):DAY;
    draw({owner,d,rows,history:historyOK?h.value:new Map(),limit,walkKnown,walkRows,historyOK,alive});
  }
  const api={render,setAI,invalidate,reset,historyDays,adjusted,walkin,summarize,comparisons,readPages,history};
  root.ksLiveDashboard1491=api;return api;
})(globalThis);
