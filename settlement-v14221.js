/* V14.175 - shared actual/estimated daily settlement for finance */
(function settlementUI(C){
 'use strict';
 const db=()=>window.__ksRealtimeClient,table='baemin_settlement_v14171',e=id=>document.getElementById(id),money=n=>Number(n).toLocaleString('ko-KR')+'원';
 const root=e('realtimeView');if(!root)return;
 const panel=document.createElement('section');panel.id='ksSettlement171';panel.className='panel';panel.hidden=true;
 panel.innerHTML=`<style>#ksSettlement171[hidden]{display:none!important}#realtimeView.ksSettlementActive171>:not(.ksPage46):not(.ks1493nav):not(#ksSettlement171){display:none!important}#ksSettlement171 .ks171row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#ksSettlement171 .ks171cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0}#ksSettlement171 .ks171card{background:var(--ks-soft,#f4f6fa);border-radius:12px;padding:12px;min-width:0}#ksSettlement171 .ks171card b{display:block;font-size:clamp(16px,3vw,23px);margin-top:4px;overflow-wrap:anywhere}#ksSettlement171 .ks171card small{color:var(--ks-muted,#6b7280)}#ksSettlement171 .ks171line{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid var(--ks-line,#eee);font-size:13px}#ksSettlement171 .ks171status{white-space:pre-wrap;overflow-wrap:anywhere}#ksSettlement171 .ks171warning{color:#a16207}#ksSettlement171 input[type=date]{max-width:180px}#ksSettlement171 details{margin-top:10px}#ksSettlement171 .ks171preview{border:1px solid var(--ks-line,#ddd);border-radius:12px;padding:12px;margin:12px 0}</style><div class="ks171row"><strong>배민 정산분석</strong><span style="flex:1"></span><button id="ks171file" type="button">JSON 불러오기</button><input id="ks171input" type="file" accept=".json,application/json" hidden></div><div class="ks171row"><button id="ks171today" type="button">오늘</button><button id="ks171yesterday" type="button">어제</button><input id="ks171date" type="date"><button id="ks171reload" type="button">조회</button></div><p class="hint">오늘은 예상 정산 · 어제 이전은 수집된 실제 정산예정액 우선. 입금완료와 다릅니다.</p><div id="ks171preview" class="ks171preview" hidden><strong>배민 정산자료 등록</strong><p id="ks171previewtext" class="ks171status"></p><div class="ks171row"><button type="button" id="ks171save">정산자료 저장</button><button type="button" id="ks171cancel">취소</button></div></div><p id="ks171status" class="ks171status" role="status"></p><div id="ks171results"></div>`;
 root.append(panel);const $=id=>panel.querySelector('#'+id),date=$('ks171date'),status=$('ks171status'),preview=$('ks171preview'),result=$('ks171results');date.value=C.day();date.max=C.day();date.min='2026-12-01';let pending=null,seq=0,saving=false;
 const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
 const say=t=>status.textContent=t;
 async function owner(){if(!db())throw Error('경영관리 프로그램 연결을 확인하세요.');const {data,error}=await db().auth.getSession();if(error||!data?.session?.user?.id)throw Error('경영관리 프로그램에 로그인하세요.');return data.session.user.id}
 const check=r=>{if(r.error)throw Error(r.error.message);return r.data||[]};
 async function readAll(make){const a=[];for(let i=0;i<10000;i+=500){const rows=check(await make().range(i,i+499));a.push(...rows);if(rows.length<500)return a;}throw Error('조회 범위 초과');}
 const actual=(id,d)=>readAll(()=>db().from(table).select('*').eq('owner_id',id).eq('order_date',d).order('order_id'));
 const bounds=d=>[d+'T00:00:00+09:00',C.shift(d,1)+'T00:00:00+09:00'];
 const couponPreview=node('div');couponPreview.className='ks171preview';couponPreview.hidden=true;panel.insertBefore(couponPreview,result);const dash=(function dashboard(C){
 const db=()=>window.__ksRealtimeClient, table='baemin_settlement_v14171', panel=document.getElementById('ksSettlement171'), $=id=>panel.querySelector('#'+id), end=$('ks171date'), result=$('ks171results'), status=$('ks171status');
 const day=C.day,shift=C.shift, money=n=>Math.round(n).toLocaleString('ko-KR')+'원', pct=n=>n==null?'—':n.toFixed(2)+'%', month=d=>d.slice(0,7)+'-01', monthShift=(d,n)=>{const [y,m]=d.split('-').map(Number);return new Date(Date.UTC(y,m-1+n,1)).toISOString().slice(0,10)}, last=d=>shift(monthShift(d,1),-1), cutoff='2026-12-01';
 const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n};
 const button=(t,fn,cls)=>{const b=node('button',t,cls);b.type='button';b.onclick=fn;return b};
 const bar=(host,label,v,max,tail)=>{const line=node('div',null,'ks172bar');const info=node('div',null,'ks171line');info.append(node('span',label),node('b',tail));const track=node('div',null,'ks172track'),fill=node('div');fill.style.width=Math.max(0,Math.min(100,max?v/max*100:0))+'%';track.append(fill);line.append(info,track);host.append(line)};
 const isoDay=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),sum=(rows,k)=>rows.reduce((a,r)=>a+(Number(r[k])||0),0), key=r=>r.channel+'|'+(r.order_date||isoDay(r.ordered_at))+'|'+r.order_id;
 let mode='home', calendarMonth=month(day()),seq=0,cache=null,active=false,loaded=null;
 const controls=node('div',null,'ks172controls'),tabs=node('div',null,'ks172tabs'),start=node('input');start.type='date';start.min=cutoff;start.max=day();start.value=month(day())<cutoff?cutoff:month(day());start.setAttribute('aria-label','조회 시작일');end.setAttribute('aria-label','조회 종료일');
 const row=end.parentElement;row.insertBefore(start,end);row.insertBefore(node('span','~'),end);
 const periodBtn=button('이번달',()=>{start.value=month(day());end.value=day();calendarMonth=month(day());load()});row.insertBefore(periodBtn,start);
 const monthLabel=node('strong',''),cal=node('div',null,'ks172calendar'),calendar=node('div',null,'ks172calendarWrap');const calHead=node('div',null,'ks172calhead');calHead.append(button('‹',()=>moveMonth(-1)),monthLabel,button('›',()=>moveMonth(1)));calendar.append(calHead,cal);
 panel.insertBefore(tabs,panel.firstChild.nextSibling);for(const [k,t] of [['home','홈'],['baemin','배민'],['coupang','쿠팡']]){const b=button(t,()=>{mode=k;load()});b.dataset.mode=k;tabs.append(b)}
 panel.querySelector('strong').textContent='정산분석';
 const style=node('style');style.textContent=`#ksSettlement171 .ks172tabs{display:flex;gap:18px;border-bottom:1px solid var(--ks-line,#ddd);margin:0 0 12px}#ksSettlement171 .ks172tabs button{background:transparent!important;color:var(--ks-muted,#667085)!important;border:0!important;border-radius:0!important;box-shadow:none!important;flex:1;padding:10px 8px}#ksSettlement171 .ks172tabs button[aria-pressed=true]{color:var(--ks-blue,#3182f6)!important;border-bottom:3px solid var(--ks-blue,#3182f6)!important;font-weight:800}#ksSettlement171 .ks172calhead{display:flex;align-items:center;justify-content:space-between;margin:10px 0}#ksSettlement171 .ks172calhead button{min-width:40px;background:transparent!important;color:var(--ks-text,#111)!important;box-shadow:none!important;border:1px solid var(--ks-line,#ddd)!important}#ksSettlement171 .ks172calendar{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}#ksSettlement171 .ks172calendar>*{min-width:0}#ksSettlement171 .ks172weekday{text-align:center;font-size:12px;color:var(--ks-muted,#777);padding:5px}#ksSettlement171 .ks172day{display:flex;flex-direction:column;text-align:left;gap:3px;min-height:80px;padding:7px 5px!important;background:var(--ks-soft,#f4f6fa)!important;color:var(--ks-text,#172033)!important;border:1px solid transparent!important;border-radius:9px!important;box-shadow:none!important;white-space:normal!important;font-size:12px!important}#ksSettlement171 .ks172day small{font-size:10px;overflow-wrap:anywhere}#ksSettlement171 .ks172day strong{font-size:13px}#ksSettlement171 .ks172day[data-status=complete]{background:#e5f7ed!important;color:#137447!important}#ksSettlement171 .ks172day[data-status=missing]{background:#fff1e6!important;color:#a44c16!important}#ksSettlement171 .ks172day[data-status=partial]{background:#fff7d6!important;color:#8a5b00!important}#ksSettlement171 .ks172day[data-status=estimate]{background:#e9f1ff!important;color:#245fc0!important}#ksSettlement171 .ks172day[data-selected=true]{border-color:#3182f6!important}#ksSettlement171 .ks172day:disabled{opacity:.45}#ksSettlement171 .ks172cardnotes{display:grid;gap:3px;margin-top:8px;font-size:11px}#ksSettlement171 .ks172good{color:#15803d}#ksSettlement171 .ks172bad{color:#dc2626}#ksSettlement171 .ks172section{margin-top:20px;border-top:1px solid var(--ks-line,#ddd);padding-top:14px}#ksSettlement171 .ks172section h3{font-size:15px;margin:0 0 10px}#ksSettlement171 .ks172track{height:9px;background:var(--ks-soft,#edf1f5);border-radius:9px;overflow:hidden}#ksSettlement171 .ks172track>div{height:100%;background:#3182f6;border-radius:9px}#ksSettlement171 .ks172bar{margin-bottom:8px}#ksSettlement171 .ks172bar .ks171line{border:0;padding:4px 0}#ksSettlement171 .ks172issue{display:flex;flex-wrap:wrap;gap:8px;align-items:center;border-bottom:1px solid var(--ks-line,#eee);padding:9px 0}#ksSettlement171 .ks172issue button{background:transparent!important;color:#3182f6!important;padding:4px!important;box-shadow:none!important;border:0!important;font-weight:700}#ksSettlement171 .ks172issue span{font-size:12px}#ksSettlement171 .ks172issue small{flex-basis:100%;color:#a16207}#ksSettlement171 .ks172cardlink{cursor:pointer}#ksSettlement171 .ks172legend{font-size:11px;color:var(--ks-muted,#666);margin:8px 0}#ksSettlement171 .ks172topnote{font-size:12px;color:var(--ks-muted,#666);margin:5px 0}#ksSettlement171 [hidden]{display:none!important}@media(max-width:600px){#ksSettlement171 .ks172day{min-height:65px;padding:4px 2px!important;gap:2px}#ksSettlement171 .ks172day small{font-size:9px}#ksSettlement171 .ks172calendar{gap:2px}#ksSettlement171 .ks171row input[type=date]{max-width:145px}#ksSettlement171 .ks171cards{gap:5px}#ksSettlement171 .ks171card{padding:9px}#ksSettlement171 .ks172cardnotes{font-size:10px}}`;
 style.textContent+="\n#app .main-view #ksSettlement171 .ks172calendarWrap{padding:12px;border:1px solid var(--ks-line,#e4e9f0);border-radius:16px;background:var(--ks-surface,#fff)}\n#app .main-view #ksSettlement171 .ks172calendar{gap:6px}\n#app .main-view #ksSettlement171 .ks172calhead{margin:0 0 14px}\n#app .main-view #ksSettlement171 .ks172calhead>strong{font-size:17px;letter-spacing:-.4px}\n#app .main-view #ksSettlement171 .ks172calhead>button{border:1px solid var(--ks-line,#e4e9f0)!important;background:var(--ks-surface,#fff)!important;color:var(--ks-text,#182230)!important;border-radius:10px!important;min-height:38px!important;min-width:38px!important;font-size:23px!important;padding:0!important;box-shadow:none!important}\n#app .main-view #ksSettlement171 .ks172weekday{font-weight:700;padding:7px 0;background:var(--ks-soft,#f5f7fa);border-radius:6px}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day{display:flex!important;flex-direction:column!important;align-items:flex-start!important;justify-content:flex-start!important;text-align:left!important;gap:4px!important;min-height:102px!important;padding:8px!important;border:1px solid #e1e6ed!important;border-radius:10px!important;background:#f8fafc!important;color:#344054!important;box-shadow:none!important;transform:none!important;overflow:hidden!important;white-space:normal!important;font-weight:500!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=complete]{background:#eaf7ee!important;color:#166534!important;border-color:#c9e9d2!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=partial]{background:#fff7df!important;color:#8a5500!important;border-color:#f4dda0!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=missing]{background:#fff1e8!important;color:#a34315!important;border-color:#f2d2bd!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=estimate]{background:#eaf1ff!important;color:#245bb5!important;border-color:#cdddfb!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=compensation]{background:#f3eaff!important;color:#7041ab!important;border-color:#e1cef8!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=future]{background:#fafbfc!important;color:#b4becb!important;border-color:#edf0f4!important;opacity:1!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-selected=true]:not([data-status=future]){box-shadow:inset 0 0 0 1px #3182f6!important;border-color:#3182f6!important}\n#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-today=true] .ks174date{background:#3182f6;color:#fff!important;border-radius:50%;padding:2px 6px}\n#app .main-view #ksSettlement171 .ks174date{font-size:14px!important;line-height:18px;font-weight:750}\n#app .main-view #ksSettlement171 .ks172day[data-weekday=\"0\"]:not([data-today=true]) .ks174date{color:#dc2626}\n#app .main-view #ksSettlement171 .ks172day[data-weekday=\"6\"]:not([data-today=true]) .ks174date{color:#2563eb}\n#app .main-view #ksSettlement171 .ks174state{font-weight:700;font-size:11px!important;line-height:1.25}\n#app .main-view #ksSettlement171 .ks174rate{font-weight:800;font-size:15px!important;line-height:1.2;font-variant-numeric:tabular-nums}\n#app .main-view #ksSettlement171 .ks174count{font-size:11px!important;line-height:1.2}\n#app .main-view #ksSettlement171 .ks174comp{color:#7041ab!important;font-size:10px!important;font-weight:700}\n#app .main-view #ksSettlement171 .ks174blank{background:#f8fafc;border-radius:9px}\n#app .main-view #ksSettlement171 .ks172day:focus-visible{outline:2px solid #3182f6;outline-offset:2px}\n@media(max-width:600px){#app .main-view #ksSettlement171 .ks172calendarWrap{padding:6px}#app .main-view #ksSettlement171 .ks172calendar{gap:3px}#app .main-view #ksSettlement171 .ks172calendar>button.ks172day{min-height:82px!important;padding:4px 3px!important;gap:3px!important;border-radius:7px!important}#app .main-view #ksSettlement171 .ks174date{font-size:12px!important;line-height:15px}#app .main-view #ksSettlement171 .ks174state,#app .main-view #ksSettlement171 .ks174count,#app .main-view #ksSettlement171 .ks174comp{font-size:9px!important;letter-spacing:-.5px}#app .main-view #ksSettlement171 .ks174rate{font-size:11px!important;letter-spacing:-.6px}}\n";
 style.textContent+=`#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=reviewed]{background:#e6f7ec!important;color:#166534!important;border-color:#b4e5c6!important}#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=complete]{background:#e5f4f4!important;color:#14666b!important;border-color:#b7e0e0!important}#app .main-view #ksSettlement171 .ks172calendar>button.ks172day[data-status=readerror]{background:#f0f1f3!important;color:#475569!important;border-color:#d1d5db!important}`;
panel.prepend(style);
 function moveMonth(n){const m=monthShift(calendarMonth,n);if(m<cutoff||m>month(day()))return;calendarMonth=m;start.value=m;end.value=last(m)>day()?day():last(m);load();}
 async function owner(){const {data,error}=await db().auth.getSession();if(error||!data?.session?.user?.id)throw Error('로그인이 필요합니다.');return data.session.user.id}
 async function all(make){let rows=[];for(let i=0;i<16000;i+=500){const {data,error}=await make().range(i,i+499);if(error)throw Error(error.message);rows.push(...(data||[]));if(!data||data.length<500)return rows}throw Error('조회 범위 초과 · 기간을 줄여주세요.')}
 const min=(...a)=>a.sort()[0],max=(...a)=>a.sort().at(-1);
 async function dataset(id,lo,hi,force){
  if(!force&&cache&&cache.id===id&&cache.lo<=lo&&cache.hi>=hi&&Date.now()-cache.at<270000)return cache.promise;
  const at=Date.now(),low=lo+'T00:00:00+09:00',high=shift(hi,1)+'T00:00:00+09:00';
  const rawPair=(async()=>{const hit=await window.ksSettlementRaw175?.(id,lo,hi);if(hit)return hit;return Promise.all([all(()=>db().from('printer_orders_v14').select('channel,order_id,ordered_at,kind,gross,discount,discount_known,tip,paid,delivery_base,delivery_discount').eq('owner_id',id).in('channel',['baemin','coupang']).gte('ordered_at',low).lt('ordered_at',high).order('ordered_at').order('channel').order('order_id')),
   all(()=>db().from('printer_adjustments_v16').select('channel,order_id,ordered_at,action,gross,discount,tip').eq('owner_id',id).in('channel',['baemin','coupang']).gte('ordered_at',low).lt('ordered_at',high).order('id'))]);})();
  const promise=Promise.all([rawPair,
   all(()=>db().from(table).select('order_date,order_id,ordered_at,fulfilment,gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid,net,deposit_date').eq('owner_id',id).gte('order_date',lo).lte('order_date',hi).order('order_date').order('order_id')),
   all(()=>db().from('daily_sales').select('sale_date,channel,sales,ad_spend,notes').eq('user_id',id).in('channel',['baemin','coupang']).gte('sale_date',shift(lo,-7)).lte('sale_date',hi).order('sale_date').order('channel'))
   ,all(()=>db().from('order_compensations_v1458').select('channel,order_id,ordered_at,gross,status,reason,actual_amount,deposit_date').eq('owner_id',id).in('channel',['baemin','coupang']).in('status',['pending','approved','settled']).gte('ordered_at',low).lt('ordered_at',high).order('ordered_at').order('order_id'))
   ,window.ksCoupangSettlement218.read(id,lo,hi,force).catch(err=>({error:String(err?.message||err).slice(0,240)}))
  ]).then(([[raw,edits],actual,ad,comp,couponRows])=>build(raw,edits,actual,ad,comp,couponRows));
  const entry={id,lo,hi,at,promise};cache=entry;promise.then(days=>{if(cache===entry&&!days.couponReadOK)cache=null},()=>{if(cache===entry)cache=null});return promise;
 }
 function build(raw,edits,actual,ad,comp=[],couponRows=null){
  const days=new Map(),map=new Map(edits.map(r=>[key(r),r])),compMap=new Map(comp.filter(r=>r.channel==='coupang'?['pending','approved','settled'].includes(r.status):['approved','settled'].includes(r.status)).map(r=>[key(r),r]));
  const get=(ch,d)=>{const k=ch+'|'+d;if(!days.has(k))days.set(k,{ch,d,raw:new Map(),real:new Map(),ad:null});return days.get(k)};
  for(const r of raw){const x=map.get(key(r));if(x&&['cancel','exclude'].includes(x.action))continue;const day=isoDay(r.ordered_at);get(r.channel,day).raw.set(r.order_id,x&&x.action!=='restore'?{...r,gross:x.gross,discount:x.discount,tip:x.tip,paid:null,discount_known:x.discount!=null}:r)}
  for(const a of actual)get('baemin',a.order_date).real.set(a.order_id,{...a,channel:'baemin'});
  for(const a of Array.isArray(couponRows)?couponRows:[]){const d=get('coupang',a.order_date);(d.couponRows??=[]).push(a);if(window.ksCoupangSettlement218.normal(a.status)){const adVat=Math.round(a.ad_fee/10),adGross=a.ad_fee+adVat;d.real.set(a.order_id,{...a,channel:'coupang',fulfilment:/포장|픽업/.test(a.order_type)?'pickup':'platform',discount:a.coupon+a.instant_discount,tip_discount:0,store_tip:0,direct_paid:0,actual_net:a.net,actual_ad:adGross,vat:a.vat-adVat,net:a.net+adGross});}}
  days.couponReadOK=Array.isArray(couponRows);days.couponReadError=couponRows?.error||'등록 자료를 읽지 못했습니다';
  const knownAds=ad.filter(a=>a.ad_spend!=null&&Number.isFinite(Number(a.ad_spend))&&window.ksKnownAdSpend1499(a));for(const a of knownAds){const d=days.get(a.channel+'|'+a.sale_date);if(d)d.ad=Number(a.ad_spend);}
  const hist=actual.slice().sort((a,b)=>a.order_date.localeCompare(b.order_date)),rateCache=new Map();
  for(const d of days.values()){
   if(!rateCache.has(d.d))rateCache.set(d.d,C.rate(hist.filter(r=>r.order_date>=shift(d.d,-7)&&r.order_date<d.d)));
   const rate=rateCache.get(d.d);d.rate=rate;d.rows=[];d.issues=[];d.missing=0;d.matched=0;d.unpriced=0;d.comp=[];
   for(const [id,r] of d.raw){const a=d.real.get(id);if(a){d.rows.push({...a,raw:r,actual:true});d.matched++;if(Number(r.gross)!==a.gross||d.ch==='baemin'&&r.discount_known===true&&Number(r.discount)!==a.discount||a.fulfilment==='store'&&Number(r.tip)!==a.store_tip)d.issues.push({r:a,raw:r,reasons:['실시간 주문과 금액 불일치']});continue}
    const cp=compMap.get(key(r));if(cp&&map.get(key(r))?.action==='restore'){d.comp.push({...cp,raw:r});continue;}
    d.missing++;const x=d.ch==='baemin'?C.estimate(r,rate):coupon(r);if(x)d.rows.push({...x,channel:d.ch,order_date:d.d,ordered_at:r.ordered_at,raw:r,actual:false});else{d.unpriced++;d.issues.push({r,raw:r,reasons:['정산 계산 정보 부족']})}
   }
   for(const [id,a] of d.real)if(!d.raw.has(id)){d.rows.push({...a,actual:true});d.issues.push({r:a,reasons:['정산자료에는 있으나 실시간 주문 없음 또는 제외됨']})}
   for(const a of d.rows){const reasons=[];const ratio=a.gross>0?(a.net+a.direct_paid)/a.gross:null,discount=a.gross>0?discountTotal(a)/a.gross:0;
    if(ratio!==null&&ratio<.45)reasons.push((a.actual?'정산율':'예상 정산율')+' 45% 미만');
    if(discount>=.25)reasons.push('매장부담 총 할인율 25% 이상');
    if(d.ch==='baemin'&&a.actual&&a.fulfilment==='platform'&&a.delivery_fee!==3400)reasons.push('기준 배달비 3,400원과 다름');
    if(d.ch==='baemin'&&a.actual&&a.tip_discount!==0&&a.tip_discount!==909)reasons.push('기준 배달팁 할인 패턴과 다름');
    if(d.ch==='baemin'&&a.actual&&a.fulfilment!=='unknown'){const base=Math.max(0,a.gross-a.discount-(a.fulfilment==='platform'&&a.tip_discount===909?1000:0));if(Math.abs(a.commission-Math.round(base*(a.fulfilment==='platform'?.078:.068)))>2)reasons.push('중개료 패턴 차이')}
    if(d.ch==='baemin'&&a.actual&&Math.abs(a.vat-[a.commission,a.delivery_fee,a.tip_discount,a.pg_fee].reduce((s,n)=>s+Math.round(n*.1),0))>1)reasons.push('부가세 패턴 차이');
    if(reasons.length){const existing=d.issues.find(x=>x.r.order_id===a.order_id);if(existing)existing.reasons.push(...reasons);else d.issues.push({r:a,raw:a.raw,reasons})}
   }
   d.expected=d.raw.size-d.comp.length;d.adEstimated=false;if(d.ad==null&&d.raw.size){const refs=knownAds.filter(a=>a.channel===d.ch&&a.sale_date>=shift(d.d,-7)&&a.sale_date<d.d&&Number(a.sales)>0),base=sum(refs,'sales'),gross=[...d.raw.values()].reduce((s,r)=>s+Number(r.gross||0)+(window.ksFulfilment14109?.fee(r)??0),0);if(base>0){d.ad=Math.round(gross*sum(refs,'ad_spend')/base);d.adEstimated=true;}}
   const couponGrossMatch=d.ch==='coupang'&&d.real.size>0&&d.matched===d.real.size&&d.missing===0&&d.unpriced===0&&[...d.real].every(([id,a])=>Number(d.raw.get(id)?.gross)===a.gross);
   d.couponComplete=!!couponGrossMatch&&d.d<day();if(d.ch==='coupang'&&d.real.size){const actualAd=sum([...d.real.values()],'actual_ad');if(d.couponComplete){d.ad=actualAd;d.adEstimated=false;}else if(d.ad!=null&&d.ad<actualAd){d.ad=null;d.adEstimated=true;}}
   d.state=d.d===day()?'estimate':d.ch==='coupang'?(d.couponComplete?'complete':d.real.size?'partial':'missing'):d.missing&&d.real.size===0?'missing':d.missing||d.matched!==d.real.size?'partial':d.expected===0&&d.comp.length?'compensation':'complete';
  }return days;
 }
 function coupon(r){const g=Number(r.gross),d=Number(r.discount);if(r.gross==null||r.discount==null||r.discount_known!==true||!Number.isSafeInteger(g)||!Number.isSafeInteger(d)||g<d||d<0)return null;
  // V14.224: pickup standard fee since 2026-04-01 (6.8% + VAT), no platform delivery charge.
  // Customer discount is a provisional proxy for store discount until actual settlement arrives.
  const pickup=/포장|픽업/.test(r.kind||''),commission=Math.round(g*(pickup?.068:.078)),pg_fee=Math.round((g-d)*.03),delivery_fee=pickup?0:3400,vat=Math.round((commission+pg_fee+delivery_fee)*.1);
  return {order_id:r.order_id,fulfilment:pickup?'pickup':'platform',gross:g,discount:d,commission,delivery_fee,tip_discount:0,pg_fee,vat,store_tip:0,direct_paid:0,net:g-d-commission-delivery_fee-pg_fee-vat};
 }
 const selectDays=(days,chs,lo,hi)=>[...days.values()].filter(d=>chs.includes(d.ch)&&d.d>=lo&&d.d<=hi);
 function tipDiscountGross(r){const v=Number(r.tip_discount||0);return v+Math.round(v*.1)}
 function discountTotal(r){return Number(r.discount||0)+tipDiscountGross(r)}
 function agg(ds){
  const rows=ds.flatMap(d=>d.rows),gross=sum(rows,'gross'),discount=rows.reduce((s,r)=>s+discountTotal(r),0),total=sum(rows,'net')+sum(rows,'direct_paid'),actual=rows.filter(r=>r.actual),rawN=ds.reduce((a,d)=>a+d.raw.size,0),unpriced=ds.reduce((a,d)=>a+d.unpriced,0), missingAd=ds.filter(d=>(d.raw.size||d.real.size)&&d.ad==null).length,ad=missingAd?null:ds.length?ds.reduce((a,d)=>a+(d.ad||0),0):null;
  return {ds,rows,gross,discount,total,actual,rawN,unpriced,ad,missingAd,adEstimated:ds.some(d=>d.adEstimated),comp:ds.flatMap(d=>d.comp||[]),settle:gross&&!unpriced?total/gross*100:null,discountRate:gross&&!unpriced?discount/gross*100:null,adRate:ad!=null&&gross&&!unpriced?ad/gross*100:null,netRate:ad!=null&&gross&&!unpriced?(total-ad)/gross*100:null,estimated:rows.some(r=>!r.actual),issues:ds.flatMap(d=>d.issues)};
 }
 function sec(host,label){const s=node('section',null,'ks172section');s.append(node('h3',label));host.append(s);return s}
 function compareLabel(label,now,old,better){const el=node('span',label+' —');if(now==null||old==null)return el;const diff=now-old;el.textContent=label+' '+(diff>0?'+':'')+diff.toFixed(2)+'%p';if(diff)el.className=(diff*better>0?'ks172good':'ks172bad');return el}
 function cards(host,a,dayA,prev,mtd,pmtd,e){
  const wrap=node('div',null,'ks171cards');
  for(const [label,k,better] of [['정산율 · 광고비 전','settle',1],['매장부담 총 할인율','discountRate',-1],['광고비 비중','adRate',-1],['광고비 차감 후 정산율','netRate',1]]){
   const c=node('div',null,'ks171card');c.append(node('small',label),node('b',pct(a[k])));const notes=node('div',null,'ks172cardnotes');notes.append(compareLabel('전일 대비 ('+e.slice(5)+')',dayA[k],prev[k],better),compareLabel('전월 동기간 대비',mtd[k],pmtd[k],better));c.append(notes);wrap.append(c)
  }
  host.append(wrap,node('p','선택기간 지표 · 전일 대비는 종료일 기준, 전월 대비는 종료월의 완료일 동기간 기준. 미수집·예상 포함 여부는 아래 상태에서 확인하세요.','ks172topnote'));
 }
 style.textContent+=`
#app .main-view #ksSettlement171 .ks185review{color:#b45309!important;font-size:10px!important;font-weight:750;line-height:1.25;white-space:nowrap}
@media(max-width:600px){#app .main-view #ksSettlement171 .ks185review{font-size:9px!important;letter-spacing:-.5px}}
`;
 function calendarRender(days,ch){cal.replaceChildren();monthLabel.textContent=calendarMonth.slice(0,4)+'년 '+Number(calendarMonth.slice(5,7))+'월';
  for(const [i,w] of ['일','월','화','수','목','금','토'].entries()){const n=node('div',w,'ks172weekday');if(i===0)n.style.color='#dc2626';if(i===6)n.style.color='#2563eb';cal.append(n)}
  const offset=new Date(calendarMonth+'T00:00:00Z').getUTCDay(),n=Number(last(calendarMonth).slice(8));for(let i=0;i<offset;i++)cal.append(node('div',null,'ks174blank'));
  for(let i=1;i<=n;i++){const d=calendarMonth.slice(0,8)+String(i).padStart(2,'0'),data=days.get(ch+'|'+d),future=d>day(),b=button('',()=>{start.value=end.value=d;load(false,d)},'ks172day');b.disabled=future;b.dataset.selected=String(d>=start.value&&d<=end.value);b.dataset.today=String(d===day());b.dataset.weekday=String((offset+i-1)%7);b.setAttribute('aria-label',d+' 정산 상세 조회');b.append(node('strong',String(i),'ks174date'));
   if(data&&(data.raw.size||data.real.size||data.couponRows?.length)){const a=agg([data]);const reviewCount=new Set(data.issues.map(x=>x.r.order_id)).size,lookupError=ch==='coupang'&&!days.couponReadOK,reviewed=data.state==='complete'&&!reviewCount&&!data.comp.some(r=>r.status==='pending'||r.status==='approved');const state=lookupError?'readerror':reviewed?'reviewed':data.state;b.dataset.status=state;b.append(node('small',({reviewed:'검토완료',complete:'수집완료',partial:'부분수집',missing:'미수집',estimate:'예상',compensation:'별도 보전',readerror:'조회오류'}[state]),'ks174state'),node('small',lookupError||a.settle==null?'—':pct(a.settle),'ks174rate'));if(ch==='baemin'||ch==='coupang'){b.append(node('small',lookupError?'정산 조회 재시도':data.matched+'/'+data.expected+'건','ks174count'));if(data.comp.length)b.append(node('small','보전 '+data.comp.length+'건','ks174comp'));}else b.append(node('small',data.raw.size+'건','ks174count'));if(reviewCount&&!lookupError)b.append(node('small','검토 '+reviewCount+'건','ks185review'));}
   else{b.dataset.status=future?'future':'empty';if(!future)b.append(node('small','자료 없음','ks174count'));}cal.append(b)}
  return calendar;
 }
 function receipt(x){
  const r=x.r,raw=x.raw||r.raw,dlg=node('dialog');dlg.style.cssText='width:min(92vw,600px);max-height:85vh;padding:18px;border:1px solid #ddd;border-radius:16px;overflow:auto;color:var(--ks-text,#111);background:var(--ks-surface,#fff)';
  dlg.append(node('h3','주문 영수증 · '+r.order_id),button('닫기',()=>dlg.close()),node('p','수집 자료를 재구성한 영수증입니다. 원본 이미지 또는 PDF는 서버에 저장되지 않습니다.','hint'));
  const info=node('div',null,'ksReceiptTotals186');for(const [label,value] of [['주문시간',r.ordered_at?new Date(r.ordered_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):r.order_date],['상품매출',r.gross],['상품 할인',r.discount],['중개이용료',r.commission],['배달비',r.delivery_fee],['배달팁 할인비용 (부가세 별도)',r.tip_discount],['매장부담 배달 할인 (부가세 포함)',r.tip_discount==null?null:tipDiscountGross(r)],['총 매장부담 할인 (참고)',r.tip_discount==null||r.discount==null?null:discountTotal(r)],['결제수수료',r.pg_fee],['부가세',r.vat],['가게배달팁',r.store_tip],['만나서결제',r.direct_paid],['입금예정액'+(r.actual?'':' (추정 또는 미확인)'),r.net],['입금예정일',r.deposit_date]]){const l=node('div',null,'ks171line');l.append(node('span',label),node('b',value==null?'—':typeof value==='number'?money(value):value));info.append(l)}dlg.append(info,node('p',x.reasons.join(' · '),'hint'));
  window.ksReceiptStyle186?.(dlg);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove());dlg.showModal();if(raw?.channel&&raw?.ordered_at)window.ksShowOrderItems?.(dlg,raw);
 }
function discountGroups222(ds,ch){
 const groups=new Map();let total=0,knownCustomer=0,customerSum=0,knownStore=0,storeSum=0,pairCount=0,pairCustomer=0,pairStore=0,inferred=0;
 const valid=v=>v!=null&&v!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0;
 for(const d of ds){if(d.ch!==ch)continue;const comp=new Set(d.comp.map(x=>x.order_id)),ids=new Set([...d.raw.keys(),...d.real.keys()]);
  for(const id of ids){if(comp.has(id))continue;const raw=d.raw.get(id),actual=d.real.get(id);
   const store=ch==='coupang'?(actual&&valid(actual.coupon)&&valid(actual.instant_discount)?Number(actual.coupon)+Number(actual.instant_discount):null):(actual&&valid(actual.discount)&&valid(actual.tip_discount)?discountTotal(actual):null);
   let customer=raw?.discount_known===true&&valid(raw.discount)?Number(raw.discount):null;
   if(ch==='coupang'&&customer==null&&raw&&actual&&raw.discount_known===false&&valid(raw.discount)&&valid(raw.gross)&&valid(raw.paid)&&Number(raw.tip)===0&&raw.delivery_base==null&&raw.delivery_discount==null&&actual.order_type==='배달'&&Number(raw.gross)===Number(actual.gross)&&Number(raw.gross)-Number(raw.paid)===Number(raw.discount)&&Number(raw.discount)===store){customer=Number(raw.discount);inferred++;}
   if(ch==='baemin'&&customer!=null){customer+=valid(raw.delivery_discount)?Number(raw.delivery_discount):actual&&valid(actual.tip_discount)?tipDiscountGross(actual):0;}
   if(!groups.has(customer))groups.set(customer,{customer,n:0,stores:new Map()});const g=groups.get(customer);g.n++;g.stores.set(store,(g.stores.get(store)||0)+1);
   total++;if(customer!=null){knownCustomer++;customerSum+=customer}if(store!=null){knownStore++;storeSum+=store}if(customer!=null&&store!=null){pairCount++;pairCustomer+=customer;pairStore+=store}
  }
 }
 const sorted=[...groups.values()].sort((a,b)=>(a.customer??Infinity)-(b.customer??Infinity));
 return {groups:sorted,total,knownCustomer,customerSum,knownStore,storeSum,pairCount,pairCustomer,pairStore,inferred};
}
function chart(host,a){
 const section=sec(host,'총 할인금액별 주문 분포'),g=discountGroups222(a.ds,mode),peak=Math.max(1,...g.groups.map(x=>x.n)),storeLabel=v=>v==null?'정산데이터 미수집':'가게부담 '+money(v);
 if(!g.total)section.append(node('p','자료 없음','hint'));
 for(const x of g.groups){const parts=[...x.stores].sort((a,b)=>(a[0]??Infinity)-(b[0]??Infinity));const label=x.customer==null?'고객 할인금액 미확인':x.customer===0?'확인된 할인 없음':money(x.customer)+' 할인';
  bar(section,label+(parts.length===1?' ('+storeLabel(parts[0][0])+')':''),x.n,peak,x.n+'건 · '+(x.n/g.total*100).toFixed(1)+'%');
  if(parts.length>1){const detail=node('div',null,'ks222discountDetail');detail.style.cssText='display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;color:var(--ks-muted,#667085);padding:0 0 10px 8px;';for(const [v,n] of parts)detail.append(node('span',storeLabel(v)+' '+n+'건'));section.append(detail);}
 }
 section.append(node('p','고객 확인 할인 '+money(g.customerSum)+' ('+g.knownCustomer+'/'+g.total+'건'+(g.inferred?' · 금액 대조 '+g.inferred+'건 포함':'')+') · 실제 가게부담 '+money(g.storeSum)+' ('+g.knownStore+'/'+g.total+'건)','hint'));
 if(mode==='baemin')section.append(node('p','고객 할인은 영수증의 상품 할인과 확인 가능한 배달비 할인 기준(영수증에 배달비 할인이 없으면 정산의 가게부담 배달비 할인만 포함). 가게부담은 실제 정산의 상품 할인+배달비 할인(부가세 포함). 플랫폼 지원 전체 금액은 확인되지 않을 수 있습니다.','hint'));
 else section.append(node('p','고객 할인은 수집 영수증 기준, 가게부담은 정산 쿠폰+즉시할인 기준. 미확인 금액은 합계에서 제외합니다.','hint'));
 if(g.pairCount)section.append(node('p','양쪽 확인 '+g.pairCount+'건 · 고객 확인 할인과 가게부담 차액 '+money(g.pairCustomer-g.pairStore)+' (지원 주체 미확인)','hint'));
}

 function issueList(host,a){const s=sec(host,'체크가 필요한 주문');s.append(node('p','기준: 실질 회수율 45% 미만 · 매장부담 총 할인율 25% 이상 · 정산 패턴 또는 매출 불일치. 만나서결제는 회수액에 포함합니다. 예상 주문은 추정 기준이며 미수집만으로는 경고하지 않습니다.','hint'));
  const arr=a.issues.slice().sort((x,y)=>((x.r.net??0)+(x.r.direct_paid??0))/(x.r.gross||1)-((y.r.net??0)+(y.r.direct_paid??0))/(y.r.gross||1));if(!arr.length){s.append(node('p','체크할 주문이 없습니다.','hint'));return}const list=node('div');s.append(node('p',arr.length+'건 · 주문번호 클릭 시 영수증 상세', 'ks172topnote'),list);let count=0;const more=button('더 보기',()=>draw());function draw(){for(const x of arr.slice(count,count+50)){const r=x.r,l=node('div',null,'ks172issue'),b=button(r.order_id,()=>receipt(x));l.append(b,node('span',(r.order_date||isoDay(r.ordered_at))+' · '+(r.actual?'수집':'예상')),node('span','상품 '+money(r.gross||0)),node('span','회수 '+(r.net==null?'—':money(r.net+(r.direct_paid||0)))),node('small',x.reasons.join(' · ')));list.append(l)}count+=50;more.hidden=count>=arr.length}draw();s.append(more)}
 function details(host,a){const s=sec(host,'정산 차감 내역');for(const [label,k,sign] of [['상품매출','gross',1],['상품 할인','discount',-1],['중개이용료','commission',-1],['플랫폼 배달비','delivery_fee',-1],['배달팁 할인비용 (부가세 별도)','tip_discount',-1],['결제정산수수료','pg_fee',-1],['부가세','vat',-1],['가게배달팁','store_tip',1]]){const l=node('div',null,'ks171line');l.append(node('span',label),node('b',money(sign*sum(a.rows,k))));s.append(l)}
  for(const [label,value] of [['총 매장부담 할인 (참고 · 중복 차감 없음)',money(a.discount)],['수집된 입금예정액',a.actual.length?money(a.actual.reduce((n,r)=>n+Number(r.channel==='coupang'?r.actual_net:r.net),0)):'—'],['수집된 만나서결제',a.actual.length?money(sum(a.actual,'direct_paid')):'—'],['실질 회수금액'+(a.estimated?' · 예상 포함':''),a.rows.length?money(a.total):'—'],['광고비'+(a.adEstimated?' · 예상 포함':''),a.ad==null?'미입력 또는 일부 미입력':money(a.ad)],['광고비 차감 후 회수액',a.ad==null||!a.rows.length||a.unpriced?'—':money(a.total-a.ad)]]){const l=node('div',null,'ks171line');l.append(node('span',label),node('b',value));s.append(l)}
  s.append(node('p','일반 주문 정산 기준 · 별도 재조리·취소 보전 및 실제 입금내역 미포함. 광고비는 한 번만 차감합니다. 쿠팡의 수집된 입금예정액은 광고비 차감 후 원문 금액입니다.','hint'));if(mode==='coupang'){const rows=a.ds.flatMap(d=>d.couponRows||[]),t=window.ksCoupangSettlement218.totals(rows);if(rows.length){for(const [label,value] of [['실제 가게부담 쿠폰 (수집분)',t.coupon],['실제 즉시할인 (수집분)',t.instant_discount],['실제 가게부담 할인 합계 (수집분)',t.coupon+t.instant_discount],['취소금액 (별도)',t.cancel_amount],['재주문 지급액 (별도)',t.payout]]){const line=node('div',null,'ks171line');line.append(node('span',label),node('b',money(value)));s.append(line);}}window.ksCoupangSettlement218.render(s,rows,new Map(a.ds.map(d=>[d.ch+'|'+d.d,d])),a.ds.map(d=>d.d).sort()[0]||day(),a.ds.map(d=>d.d).sort().at(-1)||day(),true);}}
 function render(days,s,e,id,loadedLo,loadedHi,selectedDate=null){
  result.replaceChildren();const chs=mode==='home'?['baemin','coupang']:[mode],a=agg(selectDays(days,chs,s,e)),da=agg(selectDays(days,chs,e,e)),p=shift(e,-1),pa=agg(selectDays(days,chs,p,p)),m=month(e),completed=e===day()?shift(e,-1):e,pm=monthShift(m,-1),pEnd=shift(pm,Math.min(Number(completed.slice(8)),Number(last(pm).slice(8)))-1),mt=completed>=m?agg(selectDays(days,chs,m,completed)):agg([]),pt=completed>=m&&pm>=cutoff?agg(selectDays(days,chs,pm,pEnd)):agg([]);
  cards(result,a,da,pa,mt,pt,e);
  const note=node('p',s+' ~ '+e+' · 실시간 '+a.rawN+'건 · 수집 정산 '+a.actual.length+'건 · 예상 '+a.rows.filter(r=>!r.actual).length+'건'+(a.comp.length?' · 별도 보전 '+a.comp.length+'건':'')+(a.unpriced?' · 계산 불가 '+a.unpriced+'건':'')+(a.adEstimated?' · 광고비 예상 포함':'')+(a.missingAd?' · 광고비 미입력 '+a.missingAd+'채널·일':''),'ks172topnote');result.append(note);
  if(mode==='home'){const h=sec(result,'채널별 정산 현황');for(const [ch,label] of [['baemin','배민'],['coupang','쿠팡']]){const g=agg(selectDays(days,[ch],s,e)),card=node('div',null,'ks171card');card.style.marginBottom='8px';card.append(button(label+' 상세 보기',()=>{mode=ch;load()}),node('b',pct(g.settle)+' · '+(g.rows.length?money(g.total):'—')),node('small',ch==='baemin'?'수집 '+g.actual.length+'건 / '+(g.rawN-g.comp.length)+'건'+(g.comp.length?' · 별도 보전 '+g.comp.length+'건':''):'실제 정산 '+g.actual.length+'건 / '+(g.rawN-g.comp.length)+'건 · 미수집 예상 별도'));h.append(card)}
   const b=selectDays(days,['baemin'],s,e).filter(d=>d.d<day()&&(d.raw.size||d.real.size)),complete=b.filter(d=>['complete','compensation'].includes(d.state)).length;h.append(node('p','배민 수집완료 '+complete+'일 / 주문자료 '+b.length+'일 · 미수집·부분수집 '+(b.length-complete)+'일','hint'));details(result,a);return;
  }
  const c=sec(result,'정산자료 수집 달력');c.append(calendarRender(days,mode),node('p','초록 검토완료(자동 기준) · 청록 수집완료(검토/보전 남음) · 노랑 부분수집 · 주황 미수집 · 파랑 예상 · 회색 조회오류 · 보라 별도 보전','ks172legend'));
  if(mode==='baemin'){const misses=a.ds.filter(d=>d.d<day()&&d.missing);if(misses.length)c.append(node('p','미등록 '+misses.length+'일 · '+misses.reduce((n,d)=>n+d.missing,0)+'건. 미수집 자체는 체크 주문에 포함하지 않습니다.','hint'))}
  else c.append(node('p','등록된 실제 정산 우선 · 미수집 주문은 예상. 픽업은 기본 중개료 6.8%, 결제료 3%, 배달비 없음(VAT 별도). 고객 할인은 가게부담으로 임시 추정하며 실제 할인·환급·계약 조건에 따라 달라질 수 있습니다. 정산예정은 입금완료와 다릅니다. 광고비 VAT는 주문별 10% 반올림으로 분리한 참고값입니다.','hint'));
  if(a.comp.length){const cp=sec(result,'별도 보전 주문 · '+a.comp.length+'건');for(const r of a.comp){const l=node('div',null,'ks172issue');l.append(button(r.order_id,()=>receipt({r:r.raw,raw:r.raw,reasons:['별도 보전 · '+(r.status==='settled'?'정산완료':r.status==='pending'?'검토중':'정산예정'),r.reason||'',r.actual_amount==null?'실제 보전금액 미확정':'보전금액 '+money(r.actual_amount)]})),node('span',isoDay(r.ordered_at)),node('span',r.status==='settled'?'정산완료':r.status==='pending'?'검토중':'정산예정'),node('span','상품 '+money(r.gross)),node('small',r.actual_amount==null?'실제 보전금액 미확정':('실제 보전금액 '+money(r.actual_amount))));cp.append(l)}cp.append(node('p','일반 정산 수집 대상 및 일반 정산율 계산에서 제외합니다. 매출 원본과 기존 보전 관리는 변경하지 않습니다.','hint'));}
  issueList(result,a);chart(result,a);
  if(['baemin','coupang'].includes(mode)&&window.ksSettlementReference180?.mountMonthly){const selectedMode=mode;
   const snapshots=new Map(),live=async(lo,hi)=>{
    let data=days;
    if(lo<loadedLo||hi>loadedHi){
     const ml=month(lo),mh=min(day(),last(month(hi))),key=ml+'|'+mh;
     if(!snapshots.has(key))snapshots.set(key,dataset(id,max(cutoff,shift(ml,-7)),mh,false));
     data=await snapshots.get(key);
    }
    if(selectedMode==='coupang'&&!data.couponReadOK)return {value:null,status:'정산자료 조회 오류'};const z=agg(selectDays(data,[selectedMode],lo,hi)),period=lo===hi?lo.slice(5):lo.slice(5)+'~'+hi.slice(5);
    if(!z.rows.length)return {value:null,status:period+' · '+(z.unpriced?'계산 불가 '+z.unpriced+'건':'자료 없음')};
    const amount=k=>sum(z.rows,k),complete=!z.estimated&&!z.unpriced&&!z.adEstimated&&!z.missingAd;
    return {value:{gross:z.gross,discount:amount('discount'),commission:amount('commission'),delivery:amount('delivery_fee'),tipDiscount:amount('tip_discount'),pg:amount('pg_fee'),vat:amount('vat'),tip:amount('store_tip'),totalDiscount:z.discount,deposit:z.actual.length?z.actual.reduce((n,r)=>n+Number(r.channel==='coupang'?r.actual_net:r.net),0):null,coupon:selectedMode==='coupang'&&z.actual.length?sum(z.actual,'coupon'):null,instant:selectedMode==='coupang'&&z.actual.length?sum(z.actual,'instant_discount'):null,direct:z.actual.length?sum(z.actual,'direct_paid'):null,pre:z.total,ad:z.ad,net:z.ad==null||z.unpriced?null:z.total-z.ad},status:period+' · '+(complete?'수집자료':'예상/일부 포함')+(z.unpriced?' · 계산불가 '+z.unpriced+'건':'')+(z.missingAd?' · 광고비 미확인':'')+(z.adEstimated?' · 광고비 예상':'')+(z.comp.length?' · 별도 보전 제외 '+z.comp.length+'건':'')};
   };
   window.ksSettlementReference180.mountMonthly(result,{owner:id,db:db(),live,day,cutoff,platform:selectedMode,selectedDate});
   const chosen=node('details');chosen.append(node('summary','상단 조회기간 정산 상세 ('+s+' ~ '+e+')'));result.append(chosen);if(selectedMode==='coupang'){chosen.addEventListener('toggle',()=>{if(chosen.open&&chosen.childNodes.length===1)details(chosen,a)});}else details(chosen,a);
  }else details(result,a);
 }
 async function load(force=false,selectedDate=null){
  const s=start.value,e=end.value,t=day();for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));$('ks171file').hidden=false;$('ks171file').textContent=mode==='coupang'?'쿠팡 JSON 불러오기':'배민 JSON 불러오기';couponPreview.hidden=mode!=='coupang'||!couponPreview.childNodes.length;
  if(!C.validDate(s)||!C.validDate(e)||s<cutoff||e>t||s>e||(Date.parse(e)-Date.parse(s))/86400000>30){status.textContent='12월 1일 이후 최대 31일 범위로 조회하세요.';return}
  if(month(e)!==calendarMonth)calendarMonth=month(e);
  const n=++seq;status.textContent='정산자료 조회 중…';try{const id=await owner(),lo=max(cutoff,min(s,calendarMonth,monthShift(month(e),-1),shift(s,-7))),hi=min(t,max(e,last(calendarMonth)));const days=await dataset(id,lo,hi,force);if(n!==seq)return;loaded=days;render(days,s,e,id,lo,hi,selectedDate);status.textContent='조회 완료';if((mode==='coupang'||mode==='home')&&!days.couponReadOK)result.prepend(node('p','쿠팡 정산 조회 실패: '+days.couponReadError,'hint'));}catch(err){if(n===seq){result.replaceChildren();status.textContent='조회 실패: '+err.message}}
 }
 $('ks171today').onclick=()=>{start.value=end.value=day();calendarMonth=month(day());load(false,end.value)};
 $('ks171yesterday').onclick=()=>{start.value=end.value=shift(day(),-1);calendarMonth=month(end.value);load(false,end.value)};
 $('ks171reload').onclick=()=>load(true);
 return {load,financeDataset:dataset,show(){active=true;load()},hide(){active=false;seq++;loaded=null;result.replaceChildren();},invalidate(){cache=null;},afterCouponImport(d){mode='coupang';start.value=end.value=d;calendarMonth=month(d);cache=null;window.dispatchEvent(new Event('ks-settlement-finance-changed'));return load(true)},mode(){return mode},afterImport(d){mode='baemin';start.value=end.value=d;calendarMonth=month(d);cache=null;return load()},onAccept(){mode='baemin';for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));$('ks171file').hidden=false;}};
})(C);
 const load=()=>dash.load();
 function accept(payload){
  if(saving)return;dash.onAccept();if(!payload||!Array.isArray(payload.orders)||payload.orders.length<1||payload.orders.length>2000){say('정산 파일 형식을 확인하세요.');return;}
  const parsed=new Map(),errors=[];for(const r of payload.orders){try{const x=C.parse(r);const k=x.order_date+'|'+x.order_id;const old=parsed.get(k);if(!old||old.captured_at<=x.captured_at)parsed.set(k,x)}catch(err){errors.push(String(r?.order_id||'미확인').slice(0,40)+' · '+err.message)}}
  const rows=[...parsed.values()];pending={rows,errors};preview.hidden=false;$('ks171save').disabled=!rows.length;
  $('ks171previewtext').textContent='등록 가능 '+rows.length+'건 / 검토·미등록 '+errors.length+'건\n'+([...new Set(rows.map(r=>r.order_date))].sort().join(', ')||'날짜 확인 필요')+'\n입금예정액 합계 '+money(C.sum(rows,'net'))+(errors.length?'\n'+errors.slice(0,20).join('\n')+(errors.length>20?'\n외 '+(errors.length-20)+'건':''):'')+'\n검토 건은 원본 JSON에 보존됩니다. 기존 주문 원본은 수정하지 않습니다.';
 }
 async function save(){
  if(!pending?.rows.length||saving)return;saving=true;$('ks171save').disabled=true;$('ks171cancel').disabled=true;const p=pending;let changed=0,unchanged=0;
  try{const id=await owner();for(const d of [...new Set(p.rows.map(r=>r.order_date))]){const old=new Map((await actual(id,d)).map(x=>[x.order_id,x])),rows=[];
    for(const x of p.rows.filter(r=>r.order_date===d)){const a=old.get(x.order_id);if(a&&(Date.parse(a.captured_at)>Date.parse(x.captured_at)||C.fields.every(k=>Number(a[k])===x[k])&&a.fulfilment===x.fulfilment&&a.deposit_date===x.deposit_date&&Date.parse(a.ordered_at)===Date.parse(x.ordered_at))){unchanged++;continue;}rows.push({...x,owner_id:id});}
    for(let i=0;i<rows.length;i+=200){const {error}=await db().from(table).upsert(rows.slice(i,i+200),{onConflict:'owner_id,order_date,order_id'});if(error)throw Error(error.message);changed+=Math.min(200,rows.length-i);}
   }
   date.value=p.rows.map(r=>r.order_date).sort().at(-1);pending=null;preview.hidden=true;await dash.afterImport(date.value);window.dispatchEvent(new Event('ks-settlement-finance-changed'));say(status.textContent+'\n저장 완료: 신규·변경 '+changed+'건 / 중복·이전 '+unchanged+'건 / 검토 미등록 '+p.errors.length+'건');
  }catch(err){say('저장 중 오류: '+err.message+' · 완료 '+changed+'건. 재시도 시 중복은 갱신하지 않습니다.');}
  finally{saving=false;$('ks171save').disabled=!pending?.rows.length;$('ks171cancel').disabled=false;}
 }
 $('ks171save').onclick=save;$('ks171cancel').onclick=()=>{pending=null;preview.hidden=true;};
 $('ks171file').onclick=()=>$('ks171input').click();$('ks171input').onchange=async ev=>{try{const f=ev.target.files[0];if(!f)return;if(f.size>12*1024*1024)throw Error('파일이 너무 큽니다.');if(dash.mode()==='coupang'){couponPreview.hidden=false;window.ksCoupangSettlement218.acceptFile(f,couponPreview,d=>dash.afterCouponImport(d));}else accept(JSON.parse(await f.text()));}catch(err){say('파일 확인 실패: '+err.message)}finally{ev.target.value=''}};
 window.ksSettlement171={show(){panel.hidden=false;dash.show()},hide(){panel.hidden=true;dash.hide();seq++;},accept,financeDataset:dash.financeDataset};
 window.addEventListener('message',ev=>{if(ev.source!==window||ev.origin!==location.origin||ev.data?.type!=='KS_BAEMIN_SETTLEMENT_171')return;if(typeof window.ksOpenSettlement171!=='function')return;window.ksOpenSettlement171();accept(ev.data.payload);});
 window.addEventListener('ks-sales-changed',()=>{dash.invalidate();window.ksCoupangSettlement218?.clear();});
})((function settlementCore(){
 const round=Math.round, num=x=>Number.isSafeInteger(Number(x))&&x!==null&&x!==''&&Number(x)>=0?Number(x):null;
 const fields=['gross','discount','commission','delivery_fee','tip_discount','pg_fee','vat','store_tip','direct_paid','net'];
 const day=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
 const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const sum=(a,k)=>a.reduce((v,r)=>v+(Number(r[k])||0),0);
 function parse(r){
  if(r?.platform!=='baemin'||! /^[A-Z][A-Z0-9-]{7,39}$/.test(r.order_id||'')||! /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.ordered_at||''))throw Error('주문 식별정보 확인 필요');
  const date=r.ordered_at.slice(0,10);if(!validDate(date)||date>=day())throw Error('어제 이전 주문만 등록 가능');
  if(!['배달완료','포장완료','픽업완료','완료','주문완료'].includes(r.status))throw Error('완료 상태 확인 필요');
  const s=String(r.raw_settlement_text||'').replace(/\r/g,'').replace(/[−–]/g,'-');
  const v=(label,required=false)=>{const m=[...s.matchAll(new RegExp('(?:^|\\n)'+label+'[ \\t]*\\n[ \\t]*([-+]?\\d[\\d,]*)원','g'))];if(m.length!==1){if(required||m.length)throw Error('정산 항목 확인: '+label);return 0;}const n=Number(m[0][1].replace(/,/g,''));if(!Number.isSafeInteger(n)||Math.abs(n)>100000000)throw Error('금액 범위 확인');return n;};
  const gross=v('주문금액',true), discount=-v('고객할인비용'),commission=-v('중개이용료'),delivery_fee=-v('배달비'),tip_discount=-v('배달팁 할인비용'),pg_fee=-v('결제정산수수료'),vat=-v('부가세'),store_tip=v('가게배달팁'),direct_paid=-v('만나서결제금액'),net=v('입금예정금액(?: \\([^\\n]*\\))?',true);
  if([gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid].some(n=>n<0)||gross-discount-commission-delivery_fee-tip_discount-pg_fee-vat+store_tip-direct_paid!==net)throw Error('새로운 정산 항목 또는 검산 불일치');
  const fulfilment=/픽업|포장/.test(r.order_type+' '+r.delivery_method)?'pickup':/가게배달|직접배달/.test(r.delivery_method)?'store':/알뜰배달|한집배달/.test(r.delivery_method)?'platform':'unknown';
  const m=s.match(/(?:^|\n)(20\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\./g),last=m?.at(-1)?.match(/(20\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\./);
  const deposit_date=last?last[1]+'-'+last[2].padStart(2,'0')+'-'+last[3].padStart(2,'0'):null;
  if(deposit_date&&!validDate(deposit_date))throw Error('입금예정일 확인 필요');
  return {order_date:date,order_id:r.order_id,ordered_at:new Date(r.ordered_at.replace(' ','T')+'+09:00').toISOString(),fulfilment,gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid,net,deposit_date,captured_at:Number.isFinite(Date.parse(r.captured_at))?new Date(r.captured_at).toISOString():new Date().toISOString()};
 }
 function rate(rows){const base=sum(rows,'gross')-sum(rows,'discount')+sum(rows,'store_tip')-sum(rows,'direct_paid');return base>0?sum(rows,'pg_fee')/base:26242/1197300}
 function estimate(r,pgRate){
  const gross=num(r.gross),discount=r.discount_known===true?num(r.discount):null;
  if(gross===null||discount===null||discount>gross)return null;
  const kind=String(r.kind||''),id=String(r.order_id||'');
  const fulfilment=/포장|픽업/.test(kind)?'pickup':id.startsWith('B')&&/가게배달|배달주문전표/.test(kind)?'store':id.startsWith('T')?'platform':'unknown';
  if(fulfilment==='unknown')return null;
  const store_tip=fulfilment==='store'?num(r.tip):0;if(store_tip===null)return null;
  const tip_discount=fulfilment==='platform'&&discount===0?909:0;
  const commission=round(Math.max(0,gross-discount-(tip_discount?1000:0))*(fulfilment==='platform'?.078:.068));
  const delivery_fee=fulfilment==='platform'?3400:0;
  const pg_fee=round(Math.max(0,gross-discount+store_tip)*pgRate);
  const vat=[commission,delivery_fee,tip_discount,pg_fee].reduce((a,b)=>a+round(b*.1),0);
  const net=gross-discount-commission-delivery_fee-tip_discount-pg_fee-vat+store_tip;
  return {order_id:id,fulfilment,gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid:0,net};
 }
 return {parse,estimate,rate,sum,day,shift,validDate,fields};
})());
