/* V14.116 — on-demand merchant delivery analysis; read only. */
(function install(root){
'use strict';
const names={baemin:'배민',coupang:'쿠팡이츠',yogiyo:'요기요',ddangyo:'땡겨요',special:'배달특급',phone:'전화배달'};
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+86400000*n).toISOString().slice(0,10);
const start=d=>new Date(d+'T00:00:00+09:00').toISOString();
const day=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
const key=r=>JSON.stringify([r.channel,r.order_id,Date.parse(r.ordered_at)]);
const money=n=>n==null?'미확인':Math.round(n).toLocaleString('ko-KR')+'원';
function classify(r){return root.ksFulfilment14109.classify(r);}
const amount=v=>v==null||v===''?null:Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
function customerPayment(r){
 const paid=amount(r.paid),tip=amount(r.tip);
 if(paid===null||tip===null)return null;
 if(r.discount_known!==false)return {value:paid+tip,estimated:false};
 if(r.channel!=='yogiyo'||classify(r)!=='store')return null;
 const gross=amount(r.gross),base=amount(r.delivery_base),deliveryDiscount=amount(r.delivery_discount),total=amount(r.total),discount=amount(r.discount);
 if([gross,base,deliveryDiscount,total,discount].some(x=>x===null)||discount>gross||paid!==gross-discount||deliveryDiscount>base||tip!==base-deliveryDiscount||total!==paid+base)return null;
 return {value:total-deliveryDiscount,estimated:true};
}
function summarize(raw,edits,phoneRows=[]){
 const phone=new Map();for(const r of phoneRows){if(r.state!=='active'||!r.id)continue;const gross=Number(r.sale),tip=Number(r.delivery_fee);if(!Number.isSafeInteger(gross)||gross<=0||r.delivery_fee==null||!Number.isSafeInteger(tip)||tip<0||!Number.isFinite(Date.parse(r.ordered_at)))throw Error('전화배달 주문 금액 검증 실패');phone.set(r.id,{channel:'phone',order_id:'PHONE:'+r.id,ordered_at:r.ordered_at,kind:'전화배달',gross,discount:0,paid:gross,tip,discount_known:true});}
 raw=[...raw,...phone.values()];
 const latest=new Map(edits.map(r=>[key(r),r])),seen=new Set(),by={},days={};
 const fresh=()=>({count:0,inferred:0,fee:0,missing:0,unknown:0,platform:0,pickup:0,gross:0,paid:0,paidMissing:0,paidEstimated:0});
 const total=fresh();
 for(const r of raw){
   if(!Object.hasOwn(names,r.channel)||seen.has(key(r)))continue;
   seen.add(key(r));const x=latest.get(key(r));if(x&&['cancel','exclude'].includes(x.action))continue;
   const v=x&&x.action!=='restore'?{...r,gross:x.gross,discount:x.discount,tip:x.tip,paid:Number(x.gross)-Number(x.discount),discount_known:true}:r;
   const c=classify(v),p=by[r.channel]??(by[r.channel]=fresh()),q=days[day(r.ordered_at)]??(days[day(r.ordered_at)]=fresh());
   for(const a of [total,p,q]){
     if(c==='store'){a.count++;a.gross+=Number(v.gross)||0;if(v.tip==null||v.tip===''||!Number.isFinite(Number(v.tip))||Number(v.tip)<0)a.missing++;else a.fee+=Number(v.tip);const payment=customerPayment(v);if(payment===null)a.paidMissing++;else{a.paid+=payment.value;if(payment.estimated)a.paidEstimated++;}}
     else if(c==='unknown')a.unknown++;else if(c==='platform'||c==='platform_untyped')a.platform++;else if(c==='pickup')a.pickup++;
   }
 }
 return {total,by,days};
}
function deliveryItems(items){return items.filter(i=>/배달\s*대행/.test(i.name??''))}
function costFor(items,snaps,from,to){
 const candidates=deliveryItems(items),unknown=(reason,extra={})=>({value:null,cumulative:null,asOf:null,coveredTo:null,reason,...extra});
 if(from.slice(0,7)!==to.slice(0,7))return unknown('비용은 같은 달 안에서 조회해야 합니다.');
 if(!candidates.length)return unknown('운영비에 배달대행 항목이 없습니다.');
 if(candidates.some(i=>i.cost_type!=='cumulative'))return unknown('배달대행 비용이 누적 실적비로 등록되어야 합니다.');
 const valid=x=>x&&x.cumulative_amount!=null&&x.cumulative_amount!==''&&Number.isFinite(Number(x.cumulative_amount))&&Number(x.cumulative_amount)>=0;
 const sets=candidates.map(i=>snaps.filter(x=>x.cost_key===i.cost_key&&x.as_of_date.startsWith(to.slice(0,7))&&x.as_of_date<=to).sort((a,b)=>a.as_of_date.localeCompare(b.as_of_date)));
 const latest=sets.map(a=>a.at(-1));
 if(!latest.every(valid))return unknown('운영비 배달대행사 누적액 미입력');
 const cumulative=latest.reduce((n,x)=>n+Number(x.cumulative_amount),0);
 const dates=[...new Set(latest.map(x=>x.as_of_date))],asOf=dates.length===1?dates[0]:null;
 const extra={cumulative,asOf,dates,coveredTo:null};
 if(!asOf)return unknown('배달대행 항목별 마지막 기준일이 달라 기간 비용 비교 불가',extra);
 if(asOf<from)return unknown('선택 기간의 비용 미입력 · 월 누적액은 마지막 등록 기준',extra);
 const prior=sets.map(a=>from.endsWith('-01')?{cumulative_amount:0}:a.find(x=>x.as_of_date===shift(from,-1)));
 if(!prior.every(valid)||latest.some((x,j)=>Number(x.cumulative_amount)<Number(prior[j].cumulative_amount)))return unknown('선택 기간 시작 전일의 누적액이 없어 기간 비용 계산 불가',extra);
 const value=cumulative-prior.reduce((n,x)=>n+Number(x.cumulative_amount),0);
 return {...extra,value,coveredTo:asOf,reason:'운영비 → 배달대행사 누적 실적비 · '+from+' ~ '+asOf+' 실제 비용'+(asOf<to?' (이후 비용 미입력)':'')};
}
root.ksStoreDelivery14105={classify,summarize,costFor,customerPayment};
if(typeof document==='undefined')return;
const node=(tag,t)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;return x};
const button=(t,fn)=>{const b=node('button',t);b.type='button';b.className='secondary';b.onclick=fn;return b};
let dialog=null;
const cache=new Map();
for(const event of ['ks-sales-changed','ks-phone-saved14101','operating-costs-updated'])root.addEventListener?.(event,()=>cache.clear());
async function pages(db,table,cols,owner,from,to,signal,order){
 const out=[];
 for(let offset=0;offset<15000;offset+=500){
  let q=db.from(table).select(cols).eq('owner_id',owner).gte('ordered_at',start(from)).lt('ordered_at',start(shift(to,1)));
  for(const k of order)q=q.order(k);
  const r=await q.range(offset,offset+499).abortSignal(signal);if(r.error)throw Error(r.error.message);out.push(...r.data);if(r.data.length<500)return out;
 }
 throw Error('조회 한도 초과 · 기간을 줄여 주세요.');
}
async function loadCosts(db,owner,from,to,signal){
 const a=await db.from('operating_cost_items').select('cost_key,name,cost_type').eq('user_id',owner).abortSignal(signal);if(a.error)throw Error(a.error.message);
 const items=a.data.filter(i=>/배달\s*대행/.test(i.name??''));
 if(!items.length||items.some(i=>i.cost_type!=='cumulative')||from.slice(0,7)!==to.slice(0,7))return costFor(items,[],from,to);
 const b=await db.from('operating_cost_snapshots').select('cost_key,as_of_date,cumulative_amount').eq('user_id',owner).in('cost_key',items.map(i=>i.cost_key)).gte('as_of_date',to.slice(0,7)+'-01').lte('as_of_date',to).abortSignal(signal);
 if(b.error)throw Error(b.error.message);return costFor(items,b.data,from,to);
}
function show(mode){
 if(dialog?.open)return;let seq=0,ctrl=null;
 const d=node('dialog');dialog=d;d.style.cssText='width:min(94vw,720px);max-height:88dvh;overflow:auto;border:1px solid #dbe4ef;border-radius:16px;padding:16px;box-sizing:border-box';
 const head=node('div');head.className='flex between';head.append(node('h3','배달 수익·비용 관리'),button('닫기',()=>d.close()));d.append(head);
 const from=node('input'),to=node('input');for(const x of [from,to]){x.type='date';x.min='2026-12-01';x.max=today();x.style.cssText='width:100%;min-width:0;font-size:16px'}
 const selected=document.getElementById('plDate')?.value||today();from.value=selected.slice(0,7)+'-01';to.value=selected;
 const fields=node('div');fields.style.cssText='display:grid;grid-template-columns:1fr 1fr;gap:8px';for(const [label,x] of [['시작일',from],['종료일',to]]){const l=node('label',label);l.append(x);fields.append(l)}d.append(fields);
 const toolbar=node('div');toolbar.className='flex';toolbar.style.margin='12px 0';const set=(a,b)=>{from.value=a;to.value=b;void refresh(false)};
 toolbar.append(button('오늘',()=>set(today(),today())),button('어제',()=>set(shift(today(),-1),shift(today(),-1))),button('이번 달',()=>set(today().slice(0,7)+'-01',today())),button('지난달',()=>{const last=shift(today().slice(0,7)+'-01',-1);set(last.slice(0,7)+'-01',last)}),button('조회',()=>refresh(true)));d.append(toolbar);
 const status=node('p');status.className='hint';status.setAttribute('role','status');const body=node('div');d.append(status,body);
 const note=node('p','배달대행 비용은 운영비의 배달대행사 누적 실적비를 그대로 사용합니다. 별도 입력할 필요가 없습니다. 고객 배달비에는 전화배달을 합산하며 취소·재조리·미수집 주문은 제외합니다.');note.className='hint';d.append(note);
 function table(title,headers,rows){body.append(node('h4',title));const w=node('div');w.className='scroll';const t=node('table');const h=t.createTHead().insertRow();for(const v of headers)h.append(node('th',v));const b=t.createTBody();for(const r of rows){const tr=b.insertRow();for(const v of r)tr.append(node('td',String(v)))}w.append(t);body.append(w)}
 function paint(data){body.replaceChildren();const {total:a,by,days}=data.stats,c=data.cost;const complete=!a.missing&&!a.unknown&&a.count>0;const matched=c.coveredTo?Object.entries(days).filter(([k])=>k<=c.coveredTo).map(([,v])=>v):[];const matchedFee=matched.reduce((n,v)=>n+v.fee,0),matchedCount=matched.reduce((n,v)=>n+v.count,0),matchedOK=matched.length>0&&matched.every(v=>!v.missing&&!v.unknown);const net=matchedOK&&c.value!=null?c.value-matchedFee:null;
 const grid=node('div');grid.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';for(const [k,v] of [['가게배달 주문',a.count+'건'+(a.inferred?' · 추정 '+a.inferred+'건':'')],['확인된 고객 배달비',money(a.fee)],['배달대행사 월 누적액',money(c.cumulative)],['누적액 기준일',c.asOf||'미확인'],['조회 기간 실제 대행비',money(c.value)],['동일 기준일까지 고객 배달비',c.value!=null&&matchedOK?money(matchedFee):'미확인'],['매장 실부담 배달비',money(net)],['건당 고객 배달비',complete?money(a.fee/a.count):'미확인'],['건당 실제 대행비',c.value!=null&&matchedOK&&matchedCount?money(c.value/matchedCount):'미확인'],...(a.unknown?[['유형 확인 필요',a.unknown+'건']]:[])]){const card=node('div');card.className='home-stat';card.append(node('small',k),node('strong',v));grid.append(card)}body.append(grid);
 const p=node('p',c.reason+' · 실부담은 비용 입력 기준일까지의 고객 배달비만 차감합니다. 비용에는 재조리 등 다른 대행 이용료가 포함될 수 있어 개별 채널별 순부담으로 확정하지 않습니다. 요기요는 원본 영수증으로 확인된 가게배달만 배달료를 매출에 합산합니다. 유형 보정 전 주문은 가게배달 비용 분석에서 제외될 수 있습니다. 요기요의 할인 여부가 미확인이어도 영수증 합계·상품금액·배달료가 일치하면 고객결제 추정금액을 표시합니다. 쿠팡이츠 배달은 플랫폼 배달로 집계합니다. '+(a.missing?'배달비 미확인 '+a.missing+'건. ':'')+(a.unknown?'유형 미확인 주문은 제외합니다. ':'')+(a.inferred?'가게배달 추정 '+a.inferred+'건은 결제금액에 배달팁이 포함된 주문이며 실제 정산 주체는 미확정입니다. ':''));p.className='hint';body.append(p);
 table('채널별 가게배달',['채널','건수','상품매출','고객 배달비','총 고객결제 추정',...(a.unknown?['유형 확인 필요']:[])],Object.entries(names).filter(([k])=>k!=='coupang').map(([k,v])=>{const s=by[k]||{count:0,gross:0,fee:0,missing:0,unknown:0,paid:0,paidMissing:0};return [v,s.count+(s.inferred?' (추정 '+s.inferred+')':''),money(s.gross),money(s.fee)+(s.missing?' + 미확인':''),s.paidMissing?(s.paidMissing<s.count?money(s.paid)+' + 미확인 '+s.paidMissing+'건':'미확인'):money(s.paid)+(s.paidEstimated?' (추정)':''),...(a.unknown?[s.unknown]:[])]}));
 table('일별 배달비',['날짜','가게배달','확인 배달비','배달비 미확인',...(a.unknown?['유형 확인 필요']:[])],Object.entries(days).sort().map(([k,s])=>[k,s.count+'건'+(s.inferred?' (추정 '+s.inferred+')':''),money(s.fee),s.missing,...(a.unknown?[s.unknown]:[])]));
 }
 async function refresh(force){const a=from.value,b=to.value;const n=++seq;ctrl?.abort();body.replaceChildren();if(!a||!b||a<'2026-12-01'||b>today()||a>b||Date.parse(b)-Date.parse(a)>30*86400000){status.textContent='2026-12-01 이후 최대 31일 범위로 선택하세요.';return}ctrl=new AbortController();const signal=ctrl.signal;const timer=setTimeout(()=>ctrl.abort(),30000);status.textContent='배달비 자료 조회 중…';try{const db=root.__ksRealtimeClient;if(!db)throw Error('서버 연결 준비 중');const auth=await db.auth.getSession();const owner=auth.data?.session?.user?.id;if(auth.error||!owner)throw Error('로그인 필요');const k=JSON.stringify([owner,a,b]),hit=cache.get(k);let data=hit?.expires>Date.now()&&!force?hit.data:null;
 if(!data){const [raw,edits,cost,phone]=await Promise.all([pages(db,'printer_orders_v14','channel,order_id,ordered_at,kind,gross,discount,paid,tip,discount_known,delivery_base,delivery_discount,total',owner,a,b,signal,['ordered_at','channel','order_id']),pages(db,'printer_adjustments_v16','id,channel,order_id,ordered_at,action,gross,discount,tip',owner,a,b,signal,['id']),loadCosts(db,owner,a,b,signal).catch(()=>({value:null,reason:'운영비 조회 실패'})),root.ksPhoneDelivery14101.read(db,owner,a,b,false,true)]);data={stats:summarize(raw,edits,phone),cost};if(signal.aborted)return;cache.set(k,{data,expires:Date.now()+300000});while(cache.size>4)cache.delete(cache.keys().next().value)}
 if(n!==seq||!d.open||signal.aborted)return;paint(data);status.textContent=a+' ~ '+b+' · 자동수집 및 등록된 전화배달 기준 (미수집 주문 미포함)';
 }catch(e){if(n===seq&&d.open)status.textContent='조회 실패: '+(signal.aborted?'응답 시간 초과':e.message);}finally{clearTimeout(timer)}}
 d.addEventListener('close',()=>{seq++;ctrl?.abort();d.remove();if(dialog===d)dialog=null});document.body.append(d);d.showModal();
 if(mode==='month'){const m=document.getElementById('opMonth')?.value||today().slice(0,7);from.value=m+'-01';to.value=m===today().slice(0,7)?today():shift(shift(m+'-01',32).slice(0,7)+'-01',-1);if(to.value.slice(0,7)!==m)to.value=shift(new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5,7)),1)).toISOString().slice(0,10),-1);}
 void refresh(false);
}
for(const [id,mode] of [['ksStoreDeliveryOpen14105','day'],['ksStoreDeliveryOp14105','month']])document.getElementById(id)?.addEventListener('click',()=>show(mode));
})(window);
