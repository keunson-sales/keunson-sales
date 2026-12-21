/* KEUNSON V14.179 — merchant discount: Baemin actual settlement first; receipt/estimate otherwise. */
(function install(root){
  'use strict';
  const CHANNELS=[['baemin','배민','배민','#18a6a2'],['coupang','쿠팡이츠','CE','#d85a30'],['yogiyo','요기요','요기','#e93866'],['ddangyo','땡겨요','땡','#e97d23'],['special','배달특급','특급','#385fc8'],['naver','네이버','N','#0ba953'],['walkin','포장주문','포장','#64748b']];
  const CUTOFF='2026-12-01', DAY=86400000, cache=new Map(),settlementDiscountCache=new Map();
  const DELIVERY=new Set(['baemin','coupang','yogiyo','ddangyo','special']);
  // App Store artwork (platform-published); Coupang Eats logo as reproduced in MK.
  // Image requests are separate from Supabase and carry no referrer or business data.
  const LOGOS={
    baemin:'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/aa/df/bf/aadfbf52-4262-a13b-16b3-ffd24a2dfcb1/AppIcon-Default-0-0-1x_U007ephone-0-1-0-sRGB-85-220.png/1200x630wa.png',
    coupang:'https://pimg.mk.co.kr/news/cms/202405/09/news-p.v1.20240401.c68cfab6870643208f5cb9dc091e8109_P1.png',
    yogiyo:'https://is1-ssl.mzstatic.com/image/thumb/Purple116/v4/71/d4/27/71d427a5-c1dd-ad41-e3cc-305db906484c/AppIcon-0-0-1x_U007emarketing-0-0-0-7-0-0-sRGB-0-0-0-GLES2_U002c0-512MB-85-220-0-0.png/1200x630wa.png',
    ddangyo:'https://is5-ssl.mzstatic.com/image/thumb/Purple112/v4/a1/1b/5d/a11b5d41-8176-6fcf-ef1b-62a96c5ecb92/AppIcon-0-1x_U007emarketing-0-7-0-85-220.png/1200x630wa.png',
    special:'https://is1-ssl.mzstatic.com/image/thumb/Purple211/v4/c1/91/1e/c1911e61-84d6-e7ea-95fa-28dc4f3508f0/AppIcon-0-0-1x_U007emarketing-0-11-0-85-220.png/1200x630wa.png',
    naver:'https://is1-ssl.mzstatic.com/image/thumb/Purple221/v4/b4/67/65/b467651f-4060-3e3a-5ac8-62784f163084/AppIcon-0-0-1x_U007epad-0-1-0-sRGB-0-85-220.png/1200x630wa.png'
  };
  const logoFailed=new Set();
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
  function defaultCompareMode260(d){return 'threeWeeks';}
  const compareLabels={threeWeeks:'최근 3주 동요일 평균',week:'지난주 동요일',prev:'어제'};
  const nextCompareMode=mode=>mode==='threeWeeks'?'week':mode==='week'?'prev':'threeWeeks';
  function historyDays(d){
    const prev=shift(d,-1),week=shift(d,-7),twoWeeks=shift(d,-14),threeWeeks=shift(d,-21);
    return {prev:prev>=CUTOFF?prev:null,week:week>=CUTOFF?week:null,twoWeeks:twoWeeks>=CUTOFF?twoWeeks:null,threeWeeks:threeWeeks>=CUTOFF?threeWeeks:null,dates:[prev,week,twoWeeks,threeWeeks].filter(x=>x>=CUTOFF)};
  }
  function adjusted(raw,edits){
    const latest=new Map(edits.map(x=>[key(x),x]));
    return raw.flatMap(r=>{const x=latest.get(key(r));if(!x||x.action==='restore')return [r];if(['cancel','exclude'].includes(x.action))return [];return [{...r,gross:x.gross,discount:x.discount,paid:x.gross-x.discount,tip:x.tip,discount_known:true}]});
  }
  function walkin(raw){return raw.filter(r=>r.state==='active').map(r=>({channel:'walkin',order_id:r.order_id,ordered_at:r.ordered_at,gross:r.sale,paid:Number(r.sale),discount:0,discount_known:r.source==='phone',tip:r.source==='phone'?Number(r.delivery_fee||0):0,source:r.source}));}
  function merchantDiscount(r,d){
    const product=amount(r.discount);
    if(d<CUTOFF||r.channel!=='baemin')return {value:product,estimated:false,unknown:r.discount_known===false};
    if(r._recook14102)return {value:0,estimated:false,unknown:false};
    const a=r._merchantDiscount179;
    if(a)return {value:amount(a.discount)+amount(a.tip_discount)+Math.round(amount(a.tip_discount)*.1),estimated:false,unknown:false};
    const explicit=r.delivery_discount!=null&&r.delivery_discount!==''&&Number.isFinite(Number(r.delivery_discount))&&Number(r.delivery_discount)>=0;
    if(explicit)return {value:product+Number(r.delivery_discount),estimated:false,unknown:r.discount_known===false};
    // Dec 1–7 validated pattern: platform delivery with no product discount has 1,000 won delivery discount.
    // A receipt with nonzero product discount is not given an additional estimated delivery discount.
    const id=String(r.order_id||'').toUpperCase(),kind=String(r.kind||'');
    const platform=id.startsWith('T')&&!/포장|픽업|가게배달|매장배달/.test(kind);
    const assumed=platform&&r.discount_known===true&&product===0?1000:0;
    return {value:product+assumed,estimated:assumed>0,unknown:r.discount_known===false};
  }
  async function settlementDiscounts(db,owner,dates,signal){
    const wanted=[...new Set(dates.filter(d=>d>=CUTOFF&&d<day(Date.now())))];
    const result=new Map(),missing=[];
    for(const d of wanted){const k=JSON.stringify([owner,d]),hit=settlementDiscountCache.get(k);if(hit&&hit.expires>Date.now())result.set(d,hit.rows);else missing.push(d);}
    if(!missing.length)return result;
    const found=new Map(missing.map(d=>[d,new Map()]));
    for(let i=0;i<10000;i+=500){
      const res=await db.from('baemin_settlement_v14171').select('order_date,order_id,discount,tip_discount').eq('owner_id',owner).in('order_date',missing).order('order_date').order('order_id').range(i,i+499).abortSignal(signal);
      if(res.error||!Array.isArray(res.data)||signal.aborted)throw Error(res.error?.message||'정산 할인 조회 실패');
      for(const r of res.data)found.get(r.order_date)?.set(r.order_id,r);
      if(res.data.length<500){for(const [d,rows] of found){result.set(d,rows);settlementDiscountCache.set(JSON.stringify([owner,d]),{rows,expires:Date.now()+270000});}while(settlementDiscountCache.size>16)settlementDiscountCache.delete(settlementDiscountCache.keys().next().value);return result;}
    }
    throw Error('정산 할인 조회 한도');
  }
  function attachDiscounts(rows,d,maps){
    const actual=maps.get(d);if(!actual?.size)return rows;
    return rows.map(r=>r.channel==='baemin'&&!r._recook14102&&actual.has(r.order_id)?{...r,_merchantDiscount179:actual.get(r.order_id)}:r);
  }
  function summarize(rows,d,limit=DAY,channel='all'){
    const hours=Array(24).fill(0);let gross=0,productGross=0,orders=0,customerOrders=0,recooks=0,recookBills=0,recookGross=0,discount=0,paid=0,tip=0,unknown=false,discountEstimated=0,discountUnknown=false;
    const base=start(d);
    for(const r of rows){
      if(channel==='delivery'?!DELIVERY.has(r.channel):channel!=='all'&&r.channel!==channel)continue;
      const ms=stamp(r.ordered_at)-base;
      if(!Number.isFinite(ms)||ms<0||ms>=limit||ms>=DAY)continue;
      const v=root.ksFulfilment14109.gross(r);hours[Math.floor(ms/3600000)]+=v;gross+=v;if(r._recook14102){recooks++;recookGross+=v;if(root.ksRecook14102.countable(r)){orders++;recookBills++}}else{orders++;customerOrders++}productGross+=amount(r.gross);const disc=merchantDiscount(r,d);discount+=disc.value;if(disc.estimated)discountEstimated++;discountUnknown||=disc.unknown;paid+=root.ksFulfilment14109.paid(r);tip+=root.ksFulfilment14109.fee(r)??0;unknown||=r.discount_known===false;
    }
    return {gross,orders,customerOrders,recooks,recookBills,recookGross,discount,paid,tip,unknown,discountEstimated,discountUnknown,hours,aov:orders?productGross/orders:null,discountRate:rate(discount,productGross-recookGross)};
  }
  function comparisons(current,d,history,limit,channel='all'){
    const s=summarize(current,d,limit,channel);
    const h=historyDays(d),previous=h.prev&&history?.get(h.prev),weekly=h.week&&history?.get(h.week);
    const full=previous?.observed?summarize(previous.rows,h.prev,DAY,channel):null;
    const prior=previous?.observed?summarize(previous.rows,h.prev,limit,channel):null;
    const week=weekly?.observed?summarize(weekly.rows,h.week,limit,channel):null;
    return {current:s,prior,full,week};
  }
  function averageComparisons(items){
    if(items.some(x=>!x)||!items.length)return null;
    if(items.length===1)return items[0];
    const result={};
    for(const k of Object.keys(items[0])){
      if(k==='hours'){result.hours=items[0].hours.map((_,i)=>items.reduce((sum,x)=>sum+x.hours[i],0)/items.length);continue;}
      if(typeof items[0][k]==='boolean'){result[k]=items.some(x=>x[k]);continue;}
      const values=items.map(x=>x[k]).filter(Number.isFinite);
      result[k]=values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
    }
    return result;
  }
  function selectedComparison(current,d,history,limit,channel='all',mode='prev'){
    const dates=mode==='threeWeeks'?[shift(d,-21),shift(d,-14),shift(d,-7)]:[shift(d,mode==='week'?-7:-1)];
    const label=compareLabels[mode]||compareLabels.prev,date=dates.at(-1),dateText=dates.map(x=>x.slice(5).replace('-','/')).join(' · ');
    const read=(cutoff)=>averageComparisons(dates.map(date=>{
      const entry=date>=CUTOFF?history?.get(date):null;
      return entry?.observed?summarize(entry.rows,date,cutoff,channel):null;
    }));
    return {date,dates,dateText,label,current:summarize(current,d,limit,channel),prior:read(limit),full:read(DAY)};
  }
  const groupModes=[['1','1시간'],['2','2시간'],['3','3시간'],['4','4시간'],['period','시간 구분']];
  function timeGroups(mode){
    if(mode==='period')return [{from:0,to:6,label:'야간'},{from:6,to:11,label:'아침'},{from:11,to:13,label:'점심'},{from:13,to:17,label:'오후'},{from:17,to:24,label:'저녁'}];
    const n=[1,2,3,4].includes(Number(mode))?Number(mode):1;
    return Array.from({length:24/n},(_,i)=>({from:i*n,to:(i+1)*n,label:n===1?String(i).padStart(2,'0'):String(i*n).padStart(2,'0')+'~'+String((i+1)*n).padStart(2,'0')}));
  }
  const groupLabel=g=>String(g.from).padStart(2,'0')+':00 ~ '+String(g.to).padStart(2,'0')+':00';
  const grouped=(hours,groups,limit)=>hours?groups.map(g=>g.from*3600000>=limit?null:hours.slice(g.from,g.to).reduce((a,b)=>a+b,0)):null;
  function rangeTotals(v,p,partial,a,b){
    const lo=Math.min(a,b),hi=Math.max(a,b);
    const sum=values=>{const items=values?.slice(lo,hi+1).filter(n=>n!=null);return items?.length?items.reduce((s,n)=>s+n,0):null;};
    return {lo,hi,actual:sum(v),full:sum(p),prior:sum(partial)};
  }
  let salesRange=null;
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
  const readWalkin=async(db,owner,dates,signal)=>{const wanted=new Set(dates),sorted=dates.slice().sort();if(!sorted.length)return [];const [raw,phone]=await Promise.all([readPages(db,owner,'walkin_orders_v110','order_id,ordered_at,source,state,sale,card,cash',['ordered_at','order_id'],dates,signal),root.ksPhoneDelivery14101.read(db,owner,sorted[0],sorted.at(-1))]);return [...raw,...phone.filter(r=>wanted.has(day(r.ordered_at)))];};
  async function history(db,owner,d,signal){
    const {dates}=historyDays(d);
    if(!dates.length)return new Map();
    const k=JSON.stringify([owner,d]),hit=cache.get(k);
    if(hit&&hit.expires>Date.now())return hit.promise;
    const promise=(async()=>{
      const [raw,edits,w,recooks]=await Promise.all([
        readPages(db,owner,'printer_orders_v14','channel,order_id,ordered_at,kind,gross,discount,paid,tip,discount_known,delivery_base,delivery_discount',['ordered_at','channel','order_id'],dates,signal),
        readPages(db,owner,'printer_adjustments_v16','id,channel,order_id,ordered_at,action,gross,discount,tip',['id'],dates,signal),
        readWalkin(db,owner,dates,signal),root.ksRecook14102.read(db,owner,dates.slice().sort()[0],dates.slice().sort().at(-1))]);
      const by=new Map(dates.map(d=>[d,{observed:false,rows:[]}]));
      for(const r of [...raw,...w,...recooks]){const v=by.get(day(r.ordered_at));if(v)v.observed=true;}
      for(const r of [...adjusted(raw,edits),...walkin(w),...root.ksRecook14102.liveRows(recooks)])by.get(day(r.ordered_at))?.rows.push(r);
      return by;
    })();
    const entry={expires:Date.now()+3600000,promise};cache.set(k,entry);
    promise.catch(()=>{if(cache.get(k)===entry)cache.delete(k)});
    while(cache.size>12)cache.delete(cache.keys().next().value);
    return promise;
  }
  let ai=null,aiProvider236='gemini',gptCache236=new Map(),gptFlights236=new Map(),aiEpoch236=0,currentMount=null,selection='all',groupMode='1',compareMode='threeWeeks',scope='',tipNode=null,tipAnchor=null,eventsReady=false;
  const el=(tag,cls,txt)=>{const x=document.createElement(tag);if(cls)x.className=cls;if(txt!=null)x.textContent=txt;return x};
  const add=(parent,tag,cls,txt)=>{const x=el(tag,cls,txt);parent.append(x);return x};
  function hideTip(){if(tipNode)tipNode.hidden=true;tipAnchor=null;}
  function tipPosition(anchor,event){
    if(!tipNode||tipNode.hidden)return;
    const touch=event?.pointerType==='touch'||(event?.pointerType!=='mouse'&&matchMedia('(hover: none)').matches);
    if(touch){tipNode.style.left='50%';tipNode.style.top='max(14px, env(safe-area-inset-top))';tipNode.style.transform='translateX(-50%)';return;}
    const rect=anchor.getBoundingClientRect();
    const pointer=Number.isFinite(event?.clientX)&&Number.isFinite(event?.clientY)&&(event?.type!=='click'||event?.detail!==0);
    const x=pointer?event.clientX:rect.left+rect.width/2;
    const y=pointer?event.clientY:rect.bottom;
    tipNode.style.transform='none';
    const w=tipNode.offsetWidth,h=tipNode.offsetHeight;
    tipNode.style.left=Math.max(8,Math.min(x+13,root.innerWidth-w-8))+'px';
    tipNode.style.top=Math.max(8,Math.min(y+h+16<root.innerHeight?y+14:y-h-14,root.innerHeight-h-8))+'px';
  }
  function tooltip(anchor,txt,event){
    if(!tipNode){tipNode=el('div','ks1491tip');tipNode.id='ks1491tip';tipNode.setAttribute('role','tooltip');document.body.append(tipNode);}
    tipNode.textContent=txt;tipNode.hidden=false;tipAnchor=anchor;tipPosition(anchor,event);
  }
  function bindTip(b,txt){
    b.setAttribute('aria-label',txt);b.setAttribute('aria-describedby','ks1491tip');
    b.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')tooltip(b,txt,e);});
    b.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&tipAnchor===b)tipPosition(b,e);});
    b.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')hideTip();});
    b.addEventListener('focus',()=>{if(b.matches(':focus-visible'))tooltip(b,txt);});
    b.addEventListener('blur',hideTip);
    b.addEventListener('click',e=>{e.stopPropagation();tooltip(b,txt,e);});
  }
  function info(parent,txt){const b=add(parent,'button','ks1491info','ⓘ');b.type='button';bindTip(b,txt);}
  function diff(a,b){return b!=null&&b>0?(a-b)/b*100:null;}
  function change(parent,a,b){const p=diff(a,b);const x=add(parent,'strong','ks1491delta',p==null?'—':(p>0?'+':'')+pct(p));if(p!=null)x.dataset.dir=p>0?'up':p<0?'down':'flat';return x;}
  function kpi(host,label,help,cls=''){
    const card=add(host,'section','ks1491kpi '+cls),head=add(card,'div','ks1491label',label);info(head,help);return card;
  }
  function compactCompareLabel293(label){return label===compareLabels.threeWeeks?'3주 평균':label===compareLabels.week?'지난주 동요일':label;}
  function comparisonNote293(host,tag,cls,label,value){
    const note=add(host,tag,(cls?cls+' ':'')+'ksCompareNote293');
    note.title=label+' '+value;
    const short=compactCompareLabel293(label);
    add(note,'span','ksCompareFull293',label);add(note,'span','ksCompareShort293',short);
    add(note,'span','ksCompareNumber293',value);return note;
  }
  function compareMetric(card,value,prior,unit='원',label='전일'){
    const row=add(card,'div','ks1491metric');add(row,'strong','ks1491value',value==null?'—':format(value)+unit);
    const side=add(row,'div','ks1491side');change(side,value??0,prior);comparisonNote293(side,'small','',card.classList.contains('hero')?'비교 매출':label,prior==null?'—':(unit==='건'?prior.toLocaleString('ko-KR',{maximumFractionDigits:1}):format(prior))+unit);
  }

  const channelKeys236=CHANNELS.map(x=>x[0]==='special'?'delivery_special':x[0]);
  function validChannels236(g,total){return !!g&&Number.isSafeInteger(total)&&total>=0&&channelKeys236.every(k=>Number.isSafeInteger(g[k])&&g[k]>=0)&&channelKeys236.reduce((sum,k)=>sum+g[k],0)===total}
  function geminiChannels236(owner,d,total){try{const snap=JSON.parse(localStorage.getItem('ks-channel-goals1498:'+owner)||'{}')[d];return snap?.total===total&&validChannels236(snap.channels,total)?snap.channels:null}catch{return null}}
  function currentForecast236(owner,d,p){if(p==='gpt')return gptCache236.get(JSON.stringify([owner,d]))?.value||null;if(ai?.owner!==owner||ai?.date!==d)return null;return {...ai,channels:validChannels236(ai.channels,ai.sales)?ai.channels:geminiChannels236(owner,d,ai.sales)}}
  async function readGpt236(db,owner,d,force=false){const key=JSON.stringify([owner,d]),cached=gptCache236.get(key);if(!force&&cached&&Date.now()-cached.at<300000)return cached.value;if(gptFlights236.has(key))return gptFlights236.get(key);const epoch=aiEpoch236;const job=(async()=>{const r=await db.from('ks_gpt_briefings_v1').select('brief_date,sales:payload->forecast->sales,channels:payload->forecast->channels,day_channels:payload->forecast->channel_daily').eq('owner_id',owner).eq('brief_date',d).maybeSingle();if(r.error)throw r.error;const sales=r.data?.sales,channels=r.data?.channels||r.data?.day_channels?.[d],valid=Number.isSafeInteger(sales)&&sales>=0;const value={owner,date:d,sales:valid?sales:null,channels:valid&&validChannels236(channels,sales)?channels:null};if(epoch===aiEpoch236){gptCache236.set(key,{at:Date.now(),value});while(gptCache236.size>10)gptCache236.delete(gptCache236.keys().next().value)}return value})();gptFlights236.set(key,job);try{return await job}finally{if(gptFlights236.get(key)===job)gptFlights236.delete(key)}}
  function aiLogo236(p){const logo=root.ksAiBrand236?.(p);if(logo){logo.style.width='19px';logo.style.height='19px';logo.style.flex='none';return logo}return el('span','',p==='gpt'?'GPT':'Gemini')}
  function setAI(value){if(ai?.owner===value?.owner&&ai?.date===value?.date&&Number.isFinite(ai?.sales)&&!Number.isFinite(value?.sales))return;ai=value;if(currentMount?.alive())currentMount.paintAI();}
  async function readSavedAI(db,d){
    if(d!==day(Date.now()))return {sales:null,message:'오늘 날짜의 예측만 조회할 수 있습니다.'};
    const r=await db.rpc('ks_ai_forecast_v1',{p_action:'get'}).abortSignal(AbortSignal.timeout(15000));
    if(r.error)throw Error(r.error.message||'AI 예상 매출 조회 실패');
    const state=r.data;
    if(!state||state.date!==d||state.schema_version!==2)throw Error('예측 자료 확인 필요');
    const v=state.result?.method==='independent'?state.result.sales?.[d]:null;
    return {sales:Number.isSafeInteger(v)&&v>0&&v<=100000000?v:null,message:Number.isSafeInteger(v)&&v>0&&v<=100000000?'':'저장된 AI 예측 없음 · AI 경영관리에서 분석 실행'};
  }
  function invalidate(){cache.clear();settlementDiscountCache.clear();}
  function reset(){root.__ksLiveProfitSnapshot284=null;invalidate();ai=null;aiProvider236='gemini';aiEpoch236++;gptCache236.clear();gptFlights236.clear();currentMount=null;selection='all';groupMode='1';compareMode='threeWeeks';scope='';salesRange=null;hideTip();}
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

#printerLive #plStatus[hidden]{display:none!important}
.ks1492clickable{cursor:pointer}.ks1492clickable:hover{border-color:#a8c7fa}.ks1492aiAction{display:inline-block!important;background:transparent!important;color:#2459a4!important;border:0!important;padding:5px 0!important;margin:6px 0 0!important;font-size:11px!important;min-height:26px!important;text-align:left!important}
.ks1491icon{position:relative;overflow:hidden}.ks1492logo{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:cover;background:#fff;border-radius:8px}
@media(min-width:1101px){.ks1491grid{align-items:stretch}.ks1491grid>.ks1491card:first-child{display:flex;flex-direction:column}.ks1491graph{flex:1;min-height:300px;grid-template-rows:minmax(300px,1fr)}.ks1491axis,.ks1491plot{height:auto;min-height:300px}.ks1491hours{margin-top:7px}.ks1491channel{min-height:42px!important;padding:4px 3px!important}.ks1491channels{gap:3px}}

 .ks1494groups{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:3px}.ks170compareLabel{font-size:12px;color:var(--ks-muted,#64748b);line-height:1.4}.ks1491kpi.hero{position:relative;cursor:pointer}.ks170heroHint{font-size:11px;color:#dbeafe;margin-top:8px;display:flex;align-items:center;justify-content:flex-end;gap:5px}.ks170heroHint span{font-size:14px}#app #plStats .ks170heroHit{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important;padding:0!important;min-height:0!important;border:0!important;border-radius:17px!important;background:transparent!important;box-shadow:none!important;z-index:1!important;cursor:pointer!important}#app #plStats .ks170heroHit:hover{background:#ffffff08!important}#app #plStats .ks170heroHit:focus-visible{outline:2px solid #b8d7ff!important;outline-offset:-4px!important}#app #plStats .hero .ks1491info{position:relative;z-index:2}.ks1494groups select{width:auto!important;min-width:96px!important;font-size:12px!important;padding:5px 8px!important}
#app #plTables .ks1491hours button{display:block!important;min-width:0!important;min-height:24px!important;width:100%!important;background:transparent!important;color:var(--ks-muted,#64748b)!important;border:0!important;padding:2px 0!important;font-size:10px!important;line-height:1.2!important;box-shadow:none!important}
@media(max-width:600px){#app #plTables .ks1491hours[data-group="1"] button:nth-child(even){visibility:hidden}#app #plTables .ks1491hours:not([data-group="1"]) button{visibility:visible;font-size:9px!important}}

.ksForecastBrand236{display:inline-flex;align-items:center;justify-content:center}
#app .ksForecastToggle236{margin-left:auto!important;border:0!important;background:transparent!important;box-shadow:none!important;color:#2563eb!important;font-size:19px!important;padding:2px 6px!important;min-height:32px!important}
.ksForecastChannelNote236{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--ks-muted,#64748b);margin:4px 0 7px}
.ksForecastChannel236{grid-column:2/-1;display:flex;justify-content:space-between;align-items:center;font-size:11px;color:var(--ks-muted,#64748b);line-height:1.25}
.ksForecastChannel236 b{color:#2563eb;font-weight:650}

/* Compact KPI comparison text. A number and its unit are never split. */
#app #plStats .ksCompareNote293{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:flex-end;column-gap:4px;row-gap:0;min-width:0;max-width:100%;line-height:1.4}
#app #plStats .ksCompareNote293>span{white-space:nowrap!important;word-break:normal!important;overflow-wrap:normal!important}
#app #plStats .ksCompareShort293{display:none}
#app #plStats .discount .ks1491metric>div:first-child .ksCompareNote293{justify-content:flex-start}
#app #plStats .ks1491kpi .ks1491side{min-width:0}
@media(max-width:600px){
 #app #plStats.ks1491stats{gap:7px!important;margin:10px 0!important}
 #app #plStats .ks1491kpi{padding:11px 12px!important;min-width:0!important}
 #app #plStats .ks1491label{font-size:13px!important;margin-bottom:5px!important;gap:3px!important}
 #app #plStats .ks1491kpi:not(.hero):not(.ai):not(.discount) .ks1491metric{display:grid!important;grid-template-columns:minmax(0,1fr);gap:3px!important}
 #app #plStats .ks1491kpi:not(.hero):not(.ai):not(.discount) .ks1491side{text-align:left!important;justify-items:start;gap:3px}
 #app #plStats .ksCompareNote293{font-size:clamp(10px,2.8vw,12px)!important;letter-spacing:-.025em;justify-content:flex-start}
 #app #plStats .ksCompareFull293{display:none}
 #app #plStats .ksCompareShort293{display:inline}
 #app #plStats .ks1491kpi:not(.hero):not(.ai):not(.discount) .ks1491value{font-size:clamp(18px,5.7vw,24px)!important;letter-spacing:-.04em}
 #app #plStats .ks1491kpi.hero .ks1491metric{display:grid!important;grid-template-columns:minmax(0,1fr);gap:4px!important}
 #app #plStats .hero .ks1491side{display:grid!important;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;gap:2px 6px;text-align:left!important}
 #app #plStats .hero .ksHeroCompare293{grid-column:1/-1;font-size:11px!important;line-height:1.35;white-space:normal;word-break:keep-all;overflow-wrap:normal}
 #app #plStats .hero .ks1491delta{grid-column:2;grid-row:2;justify-self:end}
 #app #plStats .hero .ksCompareNote293{grid-column:1;grid-row:2;justify-content:flex-start}
 #app #plStats .ks170heroHint{margin-top:5px!important;font-size:10px!important}
 #app #plStats .discount .ks1491metric{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,auto);gap:6px!important;align-items:start}
 #app #plStats .discount .ks1491metric>div{min-width:0}
 #app #plStats .discount .ks1491side{text-align:right!important;justify-items:end}
 #app #plStats .discount .ks1491side .ksCompareNote293{justify-content:flex-end}
 #app #plStats .discount .ks1491muted:not(.ksCompareNote293){font-size:11px!important;word-break:keep-all;overflow-wrap:normal}
 #app #plStats .ks1491kpi.ai .ks1491muted{font-size:11px!important;word-break:keep-all}
}
`;document.head.append(s);
    if(!eventsReady){eventsReady=true;document.addEventListener('pointerdown',e=>{if(tipAnchor&&!tipAnchor.contains(e.target))hideTip();});document.addEventListener('keydown',e=>{if(e.key==='Escape')hideTip();});root.addEventListener('ks-sales-changed',invalidate);root.addEventListener('ks-settlement-finance-changed',invalidate);document.getElementById('logout')?.addEventListener('click',reset);}
  }
  function liveProfitSnapshot(ctx,total){
    const {owner,d,rows,limit,walkKnown}=ctx,channels=Object.create(null),base=start(d);
    for(const r of rows){
      const ms=stamp(r.ordered_at)-base;
      if(!Number.isFinite(ms)||ms<0||ms>=limit||ms>=DAY)continue;
      const ch=r.channel==='special'?'delivery_special':r.channel;
      if(!ch)continue;
      const v=root.ksFulfilment14109.gross(r),z=channels[ch]||(channels[ch]={sales:0,recook:0});
      z.sales+=v;if(r._recook14102)z.recook+=v;
    }
    if(Object.values(channels).reduce((n,z)=>n+z.sales,0)!==total.gross)return null;
    return {owner,date:d,gross:total.gross,channels,walkKnown,at:Date.now()};
  }
  function draw(ctx){
    const {db,owner,d,rows,history:hist,limit,walkKnown,historyOK,walkRows,alive,renderBreakdowns}=ctx;
    if(!alive())return;style();hideTip();
    const mountScope=JSON.stringify([owner,d]);if(scope!==mountScope){scope=mountScope;selection='all';salesRange=null;compareMode=defaultCompareMode260(d);}
    const stats=document.getElementById('plStats'),tables=document.getElementById('plTables');
    const old=tables.querySelector('.ks-viz-grid,.ks1491grid');if(!old)return;
    const s=summarize(rows,d,limit),ds=summarize(rows,d,limit,'delivery');
    stats.classList.add('ks1491stats');stats.replaceChildren();
    const sales=kpi(stats,d===day(Date.now())?'오늘 매출':'매출','수집된 상품매출과 가게배달 배달비, 포장 결제액 기준. 모든 요일은 최근 3주 동요일 평균을 기본 비교합니다. 매출 카드를 누르면 지난주 동요일 → 어제 → 최근 3주 동요일 평균 순서로 페이지 전체 비교 기준이 전환됩니다. 매출과 주문수는 같은 시각까지 비교합니다. 미수집 주문은 포함하지 않습니다.','hero');
    const heroHit=add(sales,'button','ks170heroHit');heroHit.type='button';
    const heroHint=add(sales,'div','ks170heroHint');heroHint.setAttribute('aria-hidden','true');
    const forecast=kpi(stats,'AI 예상 매출','카드를 누르면 Gemini와 GPT의 저장된 종일 예상매출을 전환합니다. 신규 AI 분석은 실행하지 않습니다.','ai');
    const forecastLabel=forecast.querySelector('.ks1491label'),brand=el('span','ksForecastBrand236');forecastLabel.prepend(brand);
    const toggle=add(forecastLabel,'button','ksForecastToggle236','↔');toggle.type='button';
    const forecastBody=add(forecast,'div','');
    let aiLoading=false,aiNotice='',mounted236=false,request236=0;
    const canRead=d===day(Date.now())&&!root.__storeReadOnly?.();
    function selectedForecast236(){return canRead?currentForecast236(owner,d,aiProvider236):null}
    function paintAI(){if(!alive())return;const p=aiProvider236,name=p==='gpt'?'GPT':'Gemini';brand.replaceChildren(aiLogo236(p));brand.title=name;brand.setAttribute('aria-label',name);toggle.setAttribute('aria-label',name+' 선택됨 · 다른 AI로 전환');toggle.title=name+' → '+(p==='gpt'?'Gemini':'GPT');forecastBody.replaceChildren();const saved=selectedForecast236(),target=saved?.sales??null,r=add(forecastBody,'div','ks1491metric');add(r,'strong','ks1491value',money(target));const side=add(r,'div','ks1491side');add(side,'small','','달성률');add(side,'strong','',target>0&&walkKnown?pct(s.gross/target*100):'—');const prog=add(forecastBody,'div','ks1491progress');add(prog,'i').style.width=(target>0&&walkKnown?Math.min(100,Math.max(0,s.gross/target*100)):0)+'%';
      if(canRead){const action=add(forecastBody,'button','ks1492aiAction',aiLoading?'조회 중…':'저장 예측 다시 조회');action.type='button';action.disabled=aiLoading;action.onclick=e=>{e.stopPropagation();refreshAI(true);};add(forecastBody,'div','ks1491muted',aiNotice||(!saved||saved.sales==null?'저장된 '+name+' 예측 없음 · 카드 클릭으로 전환':!saved.channels?'플랫폼별 예측 미확보':'카드 클릭으로 AI 전환'));}
      else add(forecastBody,'div','ks1491muted','오늘 저장 예측만 표시');
    }
    function repaint236(){paintAI()}
    async function refreshAI(force=false){if(!canRead||!alive())return;const p=aiProvider236,seq=++request236;aiLoading=true;aiNotice='';repaint236();try{if(p==='gpt'){await readGpt236(db,owner,d,force)}else{const r=await readSavedAI(db,d);if(!alive()||seq!==request236)return;const channels=geminiChannels236(owner,d,r.sales);ai={owner,date:d,sales:r.sales,channels};aiNotice=r.message;}}catch(e){if(alive()&&seq===request236)aiNotice='조회 실패 · 다시 조회해 주세요';}finally{if(alive()&&seq===request236){aiLoading=false;repaint236()}}}
    function switch236(){if(!canRead)return;request236++;aiLoading=false;aiNotice='';aiProvider236=aiProvider236==='gemini'?'gpt':'gemini';repaint236();const saved=selectedForecast236();if(!saved||saved.sales==null)void refreshAI(false);else if(aiProvider236==='gpt'){const hit=gptCache236.get(JSON.stringify([owner,d]));if(!hit||Date.now()-hit.at>=300000)void refreshAI(false)}}
    toggle.disabled=!canRead;toggle.onclick=e=>{e.stopPropagation();switch236()};
    if(canRead){forecast.classList.add('ks1492clickable');forecast.onclick=e=>{if(!e.target.closest('button'))switch236();};}
    currentMount={alive,paintAI:repaint236};paintAI();
    const orders=kpi(stats,'주문수','정상 고객 주문과 보상 대상 재조리를 합산합니다. 취소·제외 및 가게 부담·보전불가 재조리는 제외합니다. 선택한 비교일의 같은 시각까지 비교합니다.');
    const aov=kpi(stats,'객단가','배민·쿠팡이츠·요기요·땡겨요·배달특급의 상품매출 ÷ 매출 집계용 주문수(보상 대상 재조리 포함). 포장과 네이버 제외. 선택한 비교일의 하루 전체 평균입니다.');
    const discount=kpi(stats,'매장부담 할인','배민은 실제 정산자료의 상품 할인 + 배달비 할인(부가세 포함)을 우선 사용합니다. 미수집 주문은 영수증 할인과 확인된 배달비 할인, 또는 검증된 1,000원 예상 패턴을 적용합니다. 쿠팡·요기요·땡겨요·배달특급은 기존 영수증 할인 기준이며 지원 주체 미확인 금액이 포함될 수 있습니다. 포장·네이버 제외. 비교일 하루 전체 기준입니다.','discount');
    function paintComparison(){
      const c=selectedComparison(rows,d,hist,limit,'all',compareMode),df=selectedComparison(rows,d,hist,limit,'delivery',compareMode).full,label=c.label,prior=c.prior;
      for(const card of [sales,orders,aov,discount])card.querySelector('.ks1491metric')?.remove();
      compareMetric(sales,s.gross,walkKnown?prior?.gross:null,'원',label);
      const heroSide=sales.querySelector('.ks1491side');heroSide.prepend(el('small','ksHeroCompare293',label+' 대비 · '+c.dateText));
      sales.append(heroHint);heroHint.replaceChildren();add(heroHint,'span','','↔');heroHint.append(document.createTextNode('눌러서 '+compareLabels[nextCompareMode(compareMode)]+' 비교'));
      heroHit.setAttribute('aria-label',label+' 대비 '+c.dateText+' · 누르면 '+compareLabels[nextCompareMode(compareMode)]+' 비교로 변경');heroHit.removeAttribute('aria-pressed');
      compareMetric(orders,s.orders,walkKnown?prior?.orders:null,'건',label);compareMetric(aov,ds.aov,df?.aov,'원',label);
      const dr=add(discount,'div','ks1491metric'),left=add(dr,'div',''),right=add(dr,'div','ks1491side');
      add(left,'strong','ks1491value',money(ds.discount));comparisonNote293(left,'div','ks1491muted',label,df?money(df.discount):'—');if(df?.discountEstimated)add(left,'div','ks1491muted','비교일 예상 할인 포함');add(right,'strong','ks1491rate',ds.discountRate==null?'—':ds.discountRate.toFixed(2)+'%');comparisonNote293(right,'small','',label,df?.discountRate!=null?df.discountRate.toFixed(2)+'%':'—');if(ds.discountEstimated||ds.discountUnknown||ctx.discountLookupFailed)add(left,'div','ks1491muted',[ds.discountEstimated?'예상 할인 '+ds.discountEstimated+'건':null,ds.discountUnknown?'일부 할인 미확인':null,ctx.discountLookupFailed?'정산 조회 실패 · 영수증 기준':null].filter(Boolean).join(' · '));
    }
    const sub=add(stats,'div','ks1491sub');add(sub,'span','','할인 후 매출 '+money(s.paid)+(s.unknown?' · 잠정':''));if(s.recooks)add(sub,'span','','고객 주문 '+s.customerOrders+'건 + 보상 대상 재조리 '+s.recookBills+'건 = '+s.orders+'건 · 전체 재조리 '+s.recooks+'건 · 상품매출 '+money(s.recookGross));if(!walkKnown)add(sub,'span','','포장 조회 불가 · 배달 수집분만 표시');
    const grid=el('div','ks1491grid'),hour=add(grid,'section','ks1491card'),platform=add(grid,'section','ks1491card');
    const guide=add(grid,'details','ks1491guide');add(guide,'summary','','그래프 안내');add(guide,'p','','상단 매출 카드를 누르면 최근 3주 동요일 평균 → 지난주 동요일 → 어제 순서로 전환됩니다. 매출·주문수·판매채널별 누적액은 같은 시각까지 비교하고, 객단가·매장부담 할인은 비교일 하루 전체 기준입니다. 3주 평균은 세 날짜의 일별 지표 평균이며, 시간대 그래프도 세 날짜의 시간대별 평균입니다. 세 날짜 중 수집 자료가 없는 날이 있으면 3주 평균을 표시하지 않습니다.');
    function legend(parent,vertical,label,hasPrior){
      const l=add(parent,'div','ks1491legend');for(const [cl,t,show] of [['','당일',true],[vertical?'vertical':'prev',label,hasPrior]])if(show){const x=add(l,'span');add(x,'i',cl);x.append(document.createTextNode(t));}
    }
    function hourly(){
      hour.replaceChildren();const cc=selectedComparison(rows,d,hist,limit,selection,compareMode),groups=timeGroups(groupMode),v=grouped(cc.current.hours,groups,limit),compareDate=cc.dateText,compareLabel=cc.label,comparison=cc.full,p=grouped(comparison?.hours,groups,DAY),partial=grouped(cc.prior?.hours,groups,limit);
      const head=add(hour,'div','ks1491head'),h=add(head,'h3','',selection==='all'?'시간대별 매출':CHANNELS.find(x=>x[0]===selection)[1]+' 시간대별 매출');info(h,'당일 막대와 선택한 비교일의 종일 매출 선을 비교합니다. 그래프를 좌우로 드래그하면 선택 구간 합산 매출을 확인할 수 있습니다. 진행 중인 시간 묶음은 비교일 동시간 금액도 표시합니다.');
      const lg=add(head,'div','ks1491legend');for(const [cl,label,show] of [['','당일',true],['prev',compareLabel+'(종일)',!!p]])if(show){const x=add(lg,'span');add(x,'i',cl);x.append(document.createTextNode(label));}
      const controls=add(hour,'div','ks1494groups');add(controls,'span','ks170compareLabel','비교 기준 · '+compareLabel+' ('+compareDate+')');const sel=add(controls,'select');sel.setAttribute('aria-label','시간대 묶음');for(const [k,label] of groupModes){const o=add(sel,'option','',label);o.value=k;}sel.value=groupMode;sel.onchange=()=>changeGroup(sel.value);
      const maxValue=Math.max(1,...v.map(x=>x??0),...(p||[]).map(x=>x??0)),step=Math.max(1,Math.pow(10,Math.floor(Math.log10(maxValue)))/2),max=Math.ceil(maxValue/step)*step;
      const gr=add(hour,'div','ks1491graph'),axis=add(gr,'div','ks1491axis');for(let i=4;i>=0;i--)add(axis,'span','',max>=10000?(max*i/4/10000).toLocaleString('ko-KR',{maximumFractionDigits:1})+'만':format(max*i/4));
      const plot=add(gr,'div','ks1491plot');plot.style.gridTemplateColumns='repeat('+groups.length+',minmax(0,1fr))';
      const msg=(g,i)=>groupLabel(g)+' · '+(selection==='all'?'전체':CHANNELS.find(x=>x[0]===selection)[1])+'\n당일 '+money(v[i])+'\n'+compareLabel+' '+compareDate+' '+money(p?.[i])+(g.from*3600000<limit&&g.to*3600000>limit&&partial?.[i]!=null?'\n비교일 동시간 '+money(partial[i]):'');
      for(let i=0;i<groups.length;i++){
        const b=add(plot,'button');b.type='button';
        if(v[i]!=null)add(b,'i','ks1491bar real').style.height=100*v[i]/max+'%';
        bindTip(b,msg(groups[i],i));
      }
      if(p){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 '+groups.length*10+' 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('class','ks1491line');svg.setAttribute('aria-hidden','true');const points=p.map((n,i)=>n==null?null:(i*10+5)+','+(100-100*n/max)).filter(Boolean).join(' ');if(points){for(const [stroke,width] of [['#ffffff',3],['#7967cc',1.5]]){const line=document.createElementNS(ns,'polyline');for(const [k,v] of Object.entries({points,fill:'none',stroke,'stroke-width':width,'vector-effect':'non-scaling-stroke','stroke-linejoin':'round','stroke-linecap':'round'}))line.setAttribute(k,v);svg.append(line);}if(p.filter(n=>n!=null).length===1){const dot=document.createElementNS(ns,'circle');dot.setAttribute('cx','5');dot.setAttribute('cy',String(100-100*p[0]/max));dot.setAttribute('r','0.9');dot.setAttribute('fill','#7967cc');svg.append(dot);}plot.append(svg);}}
      const labels=add(hour,'div','ks1491hours');labels.style.gridTemplateColumns='repeat('+groups.length+',minmax(0,1fr))';labels.dataset.group=groupMode;groups.forEach((g,i)=>{const b=add(labels,'button','',g.label);b.type='button';bindTip(b,msg(g,i));});
      // Use the existing chart values; no additional queries. Keep the range on live refresh.
      const rangeKey=JSON.stringify([scope,groupMode]);
      const bars=Array.from(plot.querySelectorAll('button'));
      plot.style.touchAction='pan-y';plot.style.userSelect='none';plot.style.cursor='crosshair';
      bars.forEach(b=>{b.style.cursor='crosshair';b.style.touchAction='pan-y';});
      const hint=add(hour,'p','ks1491muted','그래프를 좌우로 드래그하면 구간 합산 매출이 표시됩니다.');
      hint.style.margin='5px 0 0';
      const panel=add(hour,'div','ks1491rangeSummary');
      panel.hidden=true;panel.style.cssText='margin-top:8px;padding:9px 10px;border:1px solid #b7cdfa;border-radius:9px;background:var(--ks-soft,#f1f6ff);font-size:12px;line-height:1.5';
      const row=add(panel,'div');row.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:8px';
      const rangeTitle=add(row,'strong');
      const clear=add(row,'button','secondary','해제');clear.type='button';clear.style.cssText='font-size:11px;min-height:24px;padding:2px 8px';
      const amounts=add(panel,'div');amounts.style.cssText='display:flex;flex-wrap:wrap;align-items:center;gap:3px 13px;margin-top:4px';amounts.setAttribute('aria-live','polite');
      const clock=h=>String(h).padStart(2,'0')+':00';
      function paintRange(a,b){
        const t=rangeTotals(v,p,partial,a,b);
        salesRange={key:rangeKey,a:t.lo,b:t.hi};
        bars.forEach((bar,i)=>{const chosen=i>=t.lo&&i<=t.hi;bar.style.setProperty('background',chosen?'rgba(59,130,246,.14)':'transparent','important');bar.setAttribute('aria-pressed',String(chosen));});
        rangeTitle.textContent=clock(groups[t.lo].from)+' ~ '+clock(groups[t.hi].to)+' 합산 매출';
        amounts.replaceChildren();
        add(amounts,'strong','','당일 '+money(t.actual));
        add(amounts,'span','',compareLabel+' '+money(t.full));
        const incomplete=groups[t.hi].to*3600000>limit;
        if(incomplete&&t.prior!=null)add(amounts,'span','','비교일 동시간 '+money(t.prior));
        const comparable=incomplete?t.prior:t.full;
        if(t.actual!=null&&comparable!=null){
          const delta=t.actual-comparable,rate=comparable>0?delta/comparable*100:null;
          const sign=n=>n>0?'+':'';
          const deltaNode=add(amounts,'strong','',(incomplete?'동시간 대비 ':'대비 ')+sign(delta)+money(delta)+(rate==null?'':' ('+sign(rate)+rate.toFixed(1)+'%)'));
          deltaNode.style.color=delta>0?'#176b40':delta<0?'#b42318':'';
        }
        if(incomplete)add(amounts,'span','',t.actual==null?'미도래 시간대 · 당일 매출 없음':'당일 현재 시각까지 집계');
        panel.hidden=false;hint.hidden=true;
      }
      function clearRange(){
        salesRange=null;panel.hidden=true;hint.hidden=false;hideTip();
        bars.forEach(bar=>{bar.style.setProperty('background','transparent','important');bar.setAttribute('aria-pressed','false');});
      }
      clear.onclick=clearRange;
      if(salesRange?.key===rangeKey&&salesRange.b<groups.length)paintRange(salesRange.a,salesRange.b);
      else if(salesRange)clearRange();
      let gesture=null,suppressClick=false;
      const indexAt=x=>{
        const rect=plot.getBoundingClientRect();
        return Math.max(0,Math.min(groups.length-1,Math.floor((x-rect.left)/Math.max(rect.width,1)*groups.length)));
      };
      plot.addEventListener('pointerdown',e=>{
        if(!e.isPrimary||e.button!==0)return;
        suppressClick=false;gesture={id:e.pointerId,x:e.clientX,y:e.clientY,start:indexAt(e.clientX),last:null,drag:false};
      });
      plot.addEventListener('pointermove',e=>{
        if(!gesture||gesture.id!==e.pointerId)return;
        const dx=Math.abs(e.clientX-gesture.x),dy=Math.abs(e.clientY-gesture.y);
        if(!gesture.drag){
          if(dx<6||dx<dy)return;
          gesture.drag=true;suppressClick=true;hideTip();
          try{plot.setPointerCapture(e.pointerId);}catch{}
        }
        e.stopPropagation();hideTip();
        const idx=indexAt(e.clientX);
        if(gesture.last!==idx){gesture.last=idx;paintRange(gesture.start,idx);}
      },true);
      plot.addEventListener('pointerup',e=>{
        if(!gesture||gesture.id!==e.pointerId)return;
        if(gesture.drag){paintRange(gesture.start,indexAt(e.clientX));hideTip();e.preventDefault();}
        gesture=null;
      });
      plot.addEventListener('pointercancel',()=>{gesture=null;hideTip();});
      plot.addEventListener('lostpointercapture',e=>{if(e.target===plot)gesture=null;});
      plot.addEventListener('pointerleave',()=>{if(gesture&&!gesture.drag)gesture=null;});
      plot.addEventListener('click',e=>{if(suppressClick&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();hideTip();suppressClick=false;}},true);
      plot.addEventListener('keydown',e=>{
        if(e.key==='Escape'){clearRange();return;}
        if(!e.shiftKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
        const i=bars.indexOf(e.target);if(i<0)return;
        e.preventDefault();hideTip();const next=Math.max(0,Math.min(groups.length-1,i+(e.key==='ArrowLeft'?-1:1)));
        const anchor=salesRange?.key===rangeKey?(i===salesRange.a?salesRange.b:salesRange.a):i;
        bars[next].focus();hideTip();paintRange(anchor,next);
      });
      if(!historyOK)add(hour,'p','ks1491muted','비교 자료 조회 실패 · 현재 매출만 표시');else if(!comparison)add(hour,'p','ks1491muted',compareDate+' 시간대별 수집 자료 없음 · 현재 매출만 표시');
    }
    function changeGroup(value){if(!groupModes.some(([k])=>k===value))return;groupMode=value;hideTip();hourly();breakdowns();}
    function breakdowns(){renderBreakdowns?.(rows.filter(r=>{const t=stamp(r.ordered_at)-start(d);return t>=0&&t<limit;}),timeGroups(groupMode),walkKnown,groupLabel,bindTip,{mode:groupMode,modes:groupModes,onChange:changeGroup});}
    function platforms(){
      platform.replaceChildren();const head=add(platform,'div','ks1491head'),h=add(head,'h3','','판매채널별 매출');info(h,'플랫폼 아이콘 또는 행을 누르면 시간대별 그래프가 해당 채널로 변경됩니다. 다시 누르면 전체 매출로 복귀합니다. 선택한 비교일의 같은 시각까지 누적액을 비교합니다.');
      const c=selectedComparison(rows,d,hist,limit,'all',compareMode);legend(head,true,c.label,!!c.prior);
      const list=add(platform,'div','ks1491channels'),data=CHANNELS.map(ch=>({ch,...selectedComparison(rows,d,hist,limit,ch[0],compareMode)}));
      const max=Math.max(1,...data.flatMap(x=>[x.current.gross,x.prior?.gross||0]));
      for(const x of data){const [k,name,icon,color]=x.ch,b=add(list,'button','ks1491channel');b.type='button';b.dataset.channel=k;b.setAttribute('aria-pressed',String(selection===k));b.setAttribute('aria-label',name+' 시간대별 매출 표시');const ic=add(b,'span','ks1491icon',icon);ic.style.background=color;if(LOGOS[k]&&!logoFailed.has(k)){const img=add(ic,'img','ks1492logo');img.alt='';img.referrerPolicy='no-referrer';img.decoding='async';img.loading='lazy';img.onerror=()=>{logoFailed.add(k);img.remove();};img.src=LOGOS[k];}add(b,'span','',name);const track=add(b,'span','ks1491track');add(track,'i','real').style.width=100*x.current.gross/max+'%';if(x.prior){const m=add(track,'i','mark');m.style.left='calc('+100*x.prior.gross/max+'% - 1px)';}const side=add(b,'span','ks1491side');add(side,'strong','',k==='walkin'&&!walkKnown?'—':money(x.current.gross));change(side,x.current.gross,k==='walkin'&&!walkKnown?null:x.prior?.gross);b.onclick=ev=>{selection=selection===k?'all':k;hourly();platforms();hideTip();if(ev.detail===0)platform.querySelector('[data-channel="'+k+'"]')?.focus();if(matchMedia('(max-width:600px)').matches)hour.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};b.addEventListener('pointerenter',ev=>{if(ev.pointerType==='mouse')tooltip(b,name+'\n오늘 '+money(k==='walkin'&&!walkKnown?null:x.current.gross)+'\n'+c.label+' ('+c.dateText+') '+money(x.prior?.gross),ev);});b.addEventListener('pointermove',ev=>{if(ev.pointerType==='mouse'&&tipAnchor===b)tipPosition(b,ev);});b.addEventListener('pointerleave',hideTip);}
      const footer=add(platform,'div','ks1491head');const all=add(footer,'button','secondary','전체 보기');all.type='button';all.onclick=()=>{selection='all';hourly();platforms();};
      if(walkKnown){const p=walkRows.filter(r=>r.state==='active'&&r.source==='pos'),k=walkRows.filter(r=>r.state==='active'&&r.source==='kiosk');add(platform,'p','ks1491muted','포스 '+p.length+'건 · '+money(p.reduce((v,r)=>v+amount(r.sale),0))+' / 키오스크 '+k.length+'건 · '+money(k.reduce((v,r)=>v+amount(r.sale),0))+' / 전화배달 '+walkRows.filter(r=>r.state==='active'&&r.source==='phone').length+'건 · '+money(walkRows.filter(r=>r.state==='active'&&r.source==='phone').reduce((v,r)=>v+amount(r.sale),0)));}else add(platform,'p','ks1491muted','포장 수집 자료 조회 불가');
    }
    heroHit.onclick=()=>{compareMode=nextCompareMode(compareMode);hideTip();paintComparison();hourly();platforms();};
    paintComparison();hourly();platforms();old.replaceWith(grid);mounted236=true;breakdowns();if(canRead&&aiProvider236==='gpt'){const hit=gptCache236.get(JSON.stringify([owner,d]));if(!hit||Date.now()-hit.at>=300000)void refreshAI(false);}
    root.__ksLiveProfitSnapshot284=liveProfitSnapshot(ctx,s);root.dispatchEvent(new Event('ks-live-profit-updated284'));
    const status=document.getElementById('plStatus');if(status){status.hidden=walkKnown&&rows.length>0;if(!walkKnown){status.textContent='포장 수집 자료 조회 실패 · 배달 매출만 표시';status.hidden=false;}else if(!rows.length){status.textContent='수집 자료 없음 · 실제 매출 0원 확정 아님';status.hidden=false;}}
  }
  async function prepare({db,owner,d,delivery}){
    const signal=AbortSignal.timeout(16000);
    const [w,h,a]=await Promise.allSettled([d>=CUTOFF?readWalkin(db,owner,[d],signal):Promise.reject(Error('수집 시작 이전')),history(db,owner,d,signal),settlementDiscounts(db,owner,[d,...historyDays(d).dates],signal)]);
    const walkKnown=w.status==='fulfilled',walkRows=walkKnown?w.value:[],historyOK=h.status==='fulfilled'&&walkKnown;
    const maps=a.status==='fulfilled'?a.value:new Map(),hist=historyOK?new Map([...h.value].map(([date,entry])=>[date,{...entry,rows:attachDiscounts(entry.rows,date,maps)}])):new Map();return {db,owner,d,rows:attachDiscounts([...delivery,...walkin(walkRows)],d,maps),history:hist,walkKnown,walkRows,historyOK,discountLookupFailed:a.status!=='fulfilled'};
  }
  function commit(prepared,{alive,renderBreakdowns}){
    if(!alive())return false;
    const d=prepared.d,limit=d===day(Date.now())?Math.max(0,Math.min(DAY,Date.now()-start(d))):DAY;
    draw({...prepared,limit,alive,renderBreakdowns});return true;
  }
  async function render({db,owner,d,delivery,alive,renderBreakdowns}){
    if(!alive())return;
    const prepared=await prepare({db,owner,d,delivery});
    return commit(prepared,{alive,renderBreakdowns});
  }
  const api={render,prepare,commit,setAI,invalidate,reset,historyDays,adjusted,walkin,summarize,comparisons,selectedComparison,readPages,history,readSavedAI,timeGroups,groupLabel,grouped,rangeTotals};
  root.ksLiveDashboard1491=api;return api;
})(globalThis);
