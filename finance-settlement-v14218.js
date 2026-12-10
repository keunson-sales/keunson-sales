/* V14.243 — Baemin and Coupang automatic settlement; preserve order-level actual net and estimate only residual gross. */
window.ksFinance175=(function finance175(){
 const cutoff='2026-12-01',channels=new Set(['baemin','coupang','yogiyo']),auto=(ch,d)=>d>=cutoff&&channels.has(ch),num=v=>Number.isFinite(Number(v))?Number(v):0,sum=(a,k)=>a.reduce((s,r)=>s+num(r[k]),0),shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),key=(d,ch)=>ch+'|'+d;
 function known(r){return r.ad_spend!=null&&Number.isFinite(Number(r.ad_spend))&&Number(r.ad_spend)>=0&&window.ksKnownAdSpend1499(r)}
 function fallbackRate(ch,date,cr){const a=cr.filter(x=>x.channel===ch&&x.effective_date<=date&&x.settlement_rate!=null&&Number.isFinite(Number(x.settlement_rate))).sort((a,b)=>b.effective_date.localeCompare(a.effective_date));return a.find(x=>x.scope==='day'&&x.effective_date===date)||a.find(x=>x.scope==='month'&&x.effective_date.slice(0,7)===date.slice(0,7))||a.find(x=>x.scope==='month');}
 function grossRaw(r){const f=window.ksFulfilment14109;return Math.max(0,num(r.gross)+(f?.fee(r)??0));}
 function couponActual243(x){return x&&x.actual_net!=null&&Number.isFinite(Number(x.actual_net))&&Number.isFinite(Number(x.gross))&&Number(x.gross)>0&&x.actual_ad!=null&&Number.isFinite(Number(x.actual_ad))&&Number(x.actual_ad)>=0}
 function couponHistory243(history,date){
  for(const n of [7,30]){const refs=history.filter(d=>d.ch==='coupang'&&d.d<date&&d.d>=shift(date,-n)&&d.d<today()).flatMap(d=>[...(d.real?.values()||[])].filter(x=>couponActual243(x)&&d.raw?.has(x.order_id)&&Number(d.raw.get(x.order_id).gross)===Number(x.gross)));
   const gross=sum(refs,'gross'),net=sum(refs,'actual_net'),ad=sum(refs,'actual_ad');if(gross>0&&net>=0&&net<=gross&&ad<=gross)return {gross,net,ad,rate:net/gross,adRate:ad/gross,n,orders:refs.length};
  }return null;
 }
 function couponFinance243(r,d,history,rates){
  const date=r.sale_date,comp=d?.comp||[],compIds=new Set(comp.map(x=>x.order_id)),compGross=comp.reduce((n,x)=>n+grossRaw(x.raw||x),0),regularGross=Math.max(0,num(r.sales)-num(r._recookGross14102)-compGross);
  const raw=d?.raw||new Map(),actual=[],estRows=[];let conflict=0;
  for(const [id,x] of d?.real||[]){if(!couponActual243(x)||compIds.has(id))continue;const a=raw.get(id);if(a&&Number(a.gross)!==Number(x.gross)){conflict++;continue}if(!a&&raw.size){conflict++;continue}actual.push(x)}
  const actualGross=sum(actual,'gross'),actualNet=sum(actual,'actual_net'),actualAd=sum(actual,'actual_ad');
  if(actualGross>regularGross)return null; // never double count or shrink a verified settlement to force reconciliation.
  const residual=regularGross-actualGross,actualIds=new Set(actual.map(x=>x.order_id));
  for(const x of d?.rows||[]){if(x.actual||actualIds.has(x.order_id)||compIds.has(x.order_id)||!raw.has(x.order_id)||!Number.isFinite(x.net)||!Number.isFinite(x.gross)||x.gross<=0||Number(raw.get(x.order_id).gross)!==x.gross)continue;estRows.push(x)}
  const estGross=sum(estRows,'gross'),hist=couponHistory243(history,date),cfg=fallbackRate('coupang',date,rates),manual=cfg&&Number.isFinite(Number(cfg.settlement_rate))&&Number(cfg.settlement_rate)>=0?Number(cfg.settlement_rate)/100:null;
  if(estGross>residual)return null;
  let adRate=hist?.adRate??null,adSource=hist?'최근 '+hist.n+'일 수집 주문 광고비율':'';
  // A completed day's entered total ad spend is used only for its uncollected share.
  if(residual>0&&known(r)&&num(r.ad_spend)>=actualAd){adRate=(num(r.ad_spend)-actualAd)/residual;adSource='등록 일별 광고비 잔여분';if(adRate>1){adRate=hist?.adRate??null;adSource=hist?'최근 수집 주문 광고비율':''}}
  if(adRate===null&&actualGross>0&&actualAd<=actualGross){adRate=actualAd/actualGross;adSource='당일 수집 주문 광고비율'}
  let expected=0,estimatedAd=0,unpriced=residual,method=[],adUnknown=false;
  if(estGross>0&&adRate!==null){const a=Math.round(estGross*adRate);expected+=sum(estRows,'net')-a;estimatedAd+=a;unpriced-=estGross;method.push('주문별 예상')}
  if(unpriced>0){const rate=hist?.rate??manual;if(rate===null||rate===undefined)return null;expected+=Math.round(unpriced*rate);if(adRate!==null)estimatedAd+=Math.round(unpriced*adRate);else adUnknown=true;method.push(hist?'최근 '+hist.n+'일 실제 정산율':'기존 예비 정산율')}
  // A verified zero-sales day with recorded advertising expense must still carry that expense.
  const zeroAd=regularGross===0&&known(r)?num(r.ad_spend):0;
  const ad=adUnknown?null:actualAd+estimatedAd+zeroAd;
  const estimated=residual>0||actual.some(x=>x.status!=='정산완료')||conflict>0;
  return {rateGross:regularGross,amount:actualNet+expected-zeroAd,pre:ad===null?null:actualNet+expected-zeroAd+ad,ad,estimated,source:residual?'쿠팡 실제·예상 혼합 · '+method.join(' / '):actual.length?'쿠팡 주문별 수집 정산':'일반 정산 없음',adEstimated:residual>0&&(!known(r)||adSource!=='등록 일별 광고비 잔여분'||adUnknown),adSource,comp:comp.length,actual:actual.length,actualGross,actualNet,estimatedGross:residual,estimatedNet:expected,estimatedOrders:Math.max(0,raw.size-comp.length-actual.length),conflict};
 }
 function calculate(days,sales,rates){
  const map=new Map(),salesMap=new Map(sales.map(r=>[key(r.sale_date,r.channel),r])),history=[...days.values()];
  function adEstimate(ch,date,gross){
   for(const n of [7,31]){const refs=sales.filter(r=>r.channel===ch&&r.sale_date>=shift(date,-n)&&r.sale_date<date&&r.sale_date<today()&&known(r)&&num(r.sales)>0);const base=sum(refs,'sales');if(base>0)return {amount:Math.round(gross*sum(refs,'ad_spend')/base),source:'최근 '+n+'일 매출 대비 광고비율',sample:refs.length};}
   return null;
  }
  function preRate(ch,date,d){for(const n of [7,31]){const rows=history.filter(x=>x.ch===ch&&x.d<date&&x.d>=shift(date,-n)).flatMap(x=>x.rows);const base=rows.reduce((s,r)=>s+num(r.gross)+num(r.store_tip),0);if(base>0)return (sum(rows,'net')+sum(rows,'direct_paid'))/base;}const rows=d?.rows||[],base=rows.reduce((s,r)=>s+num(r.gross)+num(r.store_tip),0);return base>0?(sum(rows,'net')+sum(rows,'direct_paid'))/base:null}
  for(const r of sales){const ch=r.channel,date=r.sale_date;if(ch==='coupang'&&date>=cutoff){map.set(key(date,ch),couponFinance243(r,days.get(key(date,ch)),history,rates));continue;}if(!auto(ch,date))continue;const d=days.get(key(date,ch)),rows=d?.rows||[],comp=d?.comp||[],regularGross=Math.max(0,num(r.sales)-num(r._recookGross14102)-comp.reduce((s,x)=>s+grossRaw(x.raw||x),0));
   const byId=new Set(rows.map(x=>x.order_id)),compIds=new Set(comp.map(x=>x.order_id)),unpriced=[...(d?.raw?.values()||[])].filter(x=>!byId.has(x.order_id)&&!compIds.has(x.order_id)),unknownGross=d?.raw?.size?unpriced.reduce((s,x)=>s+grossRaw(x),0):rows.length?0:regularGross;
   let pre=sum(rows,'net')+sum(rows,'direct_paid'),est=rows.some(x=>!x.actual),fallback=false;
   const adBase=Math.max(0,num(r.sales)-num(r._recookGross14102)),adActual=known(r),ad=adActual?{amount:num(r.ad_spend),source:'실제 광고비'}:adBase===0?{amount:0,source:'매출 없음'}:d?.adEstimated&&Number.isFinite(d.ad)?{amount:d.ad,source:'최근 7일 매출 대비 광고비율'}:adEstimate(ch,date,adBase);
   if(unknownGross>0){const rate=preRate(ch,date,d);if(rate!=null){pre+=Math.round(unknownGross*rate);est=true;fallback=true;}else{const cfg=fallbackRate(ch,date,rates);if(cfg){const x={rateGross:regularGross,amount:Math.round(regularGross*num(cfg.settlement_rate)/100),pre:null,ad:ad?.amount??null,estimated:true,source:'기존 정산율 참고 추정 (광고비 포함)',adEstimated:!adActual,comp:comp.length};map.set(key(date,ch),x);continue;}else{map.set(key(date,ch),null);continue;}}}
   if(!ad){const cfg=fallbackRate(ch,date,rates);if(cfg&&rows.length===0){map.set(key(date,ch),{rateGross:regularGross,amount:Math.round(regularGross*num(cfg.settlement_rate)/100),pre:null,ad:null,estimated:true,source:'기존 정산율 참고 추정 (광고비 포함)',adEstimated:true,comp:comp.length});continue;}map.set(key(date,ch),null);continue;}
   map.set(key(date,ch),{rateGross:regularGross,amount:pre-ad.amount,pre,ad:ad.amount,estimated:est||fallback||!adActual||ch==='coupang',source:ch==='coupang'?'패턴 예상':est?'실제·예상 혼합':rows.length?'실제 정산 반영':'일반 정산 없음',adEstimated:!adActual&&adBase>0,adSource:ad.source,comp:comp.length,actual:rows.filter(x=>x.actual).length,estimatedOrders:rows.filter(x=>!x.actual).length+unpriced.length});
  }return map;
 }
 async function prepare(owner,sales,rates,from,to){if(to<cutoff)return new Map();const lo=from<cutoff?cutoff:from,hi=to>today()?today():to;if(lo>hi)return new Map();if(!window.ksSettlement171?.financeDataset)throw Error('자동 정산 모듈을 불러오지 못했습니다.');const past=shift(lo,-30),days=await window.ksSettlement171.financeDataset(owner,past<cutoff?cutoff:past,hi,false);const map=calculate(days,sales.filter(r=>r.channel!=='yogiyo'),rates);if(sales.some(r=>r.channel==='yogiyo'&&r.sale_date>=lo&&r.sale_date<=hi)){try{const K=window.ksYogiyo245,yg=await K.load(owner,past<cutoff?cutoff:past,hi);for(const r of sales.filter(r=>r.channel==='yogiyo'&&r.sale_date>=lo&&r.sale_date<=hi))map.set(key(r.sale_date,'yogiyo'),K.finance(r,yg.get(r.sale_date),yg,rates));}catch(err){for(const r of sales.filter(r=>r.channel==='yogiyo'&&r.sale_date>=lo&&r.sale_date<=hi))map.set(key(r.sale_date,'yogiyo'),null);}}return map;}
 function summarize(records){let sales=0,net=0,pre=0,ad=0,estimated=false,adEstimated=false,missing=0,missingAd=0,missingPre=0,expected=0;for(const r of records){const g=num(r.sales),a=r.auto175,spend=num(r.ads);if(!g&&!spend&&!a)continue;sales+=a&&Number.isFinite(a.rateGross)?a.rateGross:g;if(!a||!Number.isFinite(a.amount)){missing++;continue;}net+=a.amount;if(a.ad==null)missingAd++;else ad+=a.ad;if(a.pre==null)missingPre++;else pre+=a.pre;estimated=estimated||!!a.estimated;adEstimated=adEstimated||!!a.adEstimated;expected+=num(a.estimatedOrders);}return {sales,net,pre:missing||missingPre?null:pre,ad:missing||missingAd?null:ad,rate:!missing&&sales>0?net/sales*100:null,estimated,adEstimated,missing,expected};}
 let viewCache=null;
 async function readView(owner,from,to,force=false){const lo=from<cutoff?cutoff:from,hi=to>today()?today():to;if(lo>hi)return {rows:[],map:new Map()};if(!force&&viewCache?.owner===owner&&viewCache.lo<=lo&&viewCache.hi>=hi&&Date.now()-viewCache.at<270000)return viewCache.promise;
 const db=window.__ksRealtimeClient||window.__ksSharedDb,past=shift(lo,-31),rateFrom=past.slice(0,7)+'-01';
 async function read(make){let out=[];for(let i=0;i<20000;i+=500){const {data,error}=await make().range(i,i+499);if(error)throw Error(error.message);out.push(...(data||[]));if(!data||data.length<500)return out;}throw Error('정산율 조회 범위 초과');}
 const promise=(async()=>{const [manual,rates]=await Promise.all([read(()=>db.from('daily_sales').select('user_id,sale_date,channel,sales,orders,ad_spend,notes').eq('user_id',owner).gte('sale_date',past).lte('sale_date',hi).order('sale_date').order('channel')),read(()=>db.from('finance_channel_rates').select('channel,scope,effective_date,settlement_rate').eq('user_id',owner).gte('effective_date',rateFrom).lte('effective_date',hi).order('effective_date').order('channel'))]);const sales=await window.ksMergeSales45(db,owner,manual,past,hi),map=await prepare(owner,sales,rates,lo,hi);return {rows:sales.filter(r=>auto(r.channel,r.sale_date)&&r.sale_date>=lo&&r.sale_date<=hi).map(r=>({...r,ads:known(r)?num(r.ad_spend):0,auto175:map.get(key(r.sale_date,r.channel))})),map};})();const entry={owner,lo,hi,at:Date.now(),promise};viewCache=entry;promise.catch(()=>{if(viewCache===entry)viewCache=null});return promise;}
 if(typeof window.addEventListener==='function')for(const ev of ['ks-sales-changed','ks-settlement-finance-changed'])window.addEventListener(ev,()=>{viewCache=null});
 return {auto,prepare,calculate,key,couponFinance243,summarize,readView};
})();
