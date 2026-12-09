/* V14.177 — automatic settlement for Baemin only; Coupang retains manual finance rates */
window.ksFinance175=(function finance175(){
 const cutoff='2026-12-01',channels=new Set(['baemin']),auto=(ch,d)=>d>=cutoff&&channels.has(ch),num=v=>Number.isFinite(Number(v))?Number(v):0,sum=(a,k)=>a.reduce((s,r)=>s+num(r[k]),0),shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),key=(d,ch)=>ch+'|'+d;
 function known(r){return r.ad_spend!=null&&Number.isFinite(Number(r.ad_spend))&&Number(r.ad_spend)>=0&&window.ksKnownAdSpend1499(r)}
 function fallbackRate(ch,date,cr){const a=cr.filter(x=>x.channel===ch&&x.effective_date<=date&&x.settlement_rate!=null&&Number.isFinite(Number(x.settlement_rate))).sort((a,b)=>b.effective_date.localeCompare(a.effective_date));return a.find(x=>x.scope==='day'&&x.effective_date===date)||a.find(x=>x.scope==='month'&&x.effective_date.slice(0,7)===date.slice(0,7))||a.find(x=>x.scope==='month');}
 function grossRaw(r){const f=window.ksFulfilment14109;return Math.max(0,num(r.gross)+(f?.fee(r)??0));}
 function calculate(days,sales,rates){
  const map=new Map(),salesMap=new Map(sales.map(r=>[key(r.sale_date,r.channel),r])),history=[...days.values()];
  function adEstimate(ch,date,gross){
   for(const n of [7,31]){const refs=sales.filter(r=>r.channel===ch&&r.sale_date>=shift(date,-n)&&r.sale_date<date&&r.sale_date<today()&&known(r)&&num(r.sales)>0);const base=sum(refs,'sales');if(base>0)return {amount:Math.round(gross*sum(refs,'ad_spend')/base),source:'최근 '+n+'일 매출 대비 광고비율',sample:refs.length};}
   return null;
  }
  function preRate(ch,date,d){for(const n of [7,31]){const rows=history.filter(x=>x.ch===ch&&x.d<date&&x.d>=shift(date,-n)).flatMap(x=>x.rows);const base=rows.reduce((s,r)=>s+num(r.gross)+num(r.store_tip),0);if(base>0)return (sum(rows,'net')+sum(rows,'direct_paid'))/base;}const rows=d?.rows||[],base=rows.reduce((s,r)=>s+num(r.gross)+num(r.store_tip),0);return base>0?(sum(rows,'net')+sum(rows,'direct_paid'))/base:null}
  for(const r of sales){const ch=r.channel,date=r.sale_date;if(ch==='coupang'&&date>=cutoff){const d=days.get(key(date,ch));if(d?.couponComplete){const rs=[...d.real.values()];map.set(key(date,ch),{amount:sum(rs,'actual_net'),pre:sum(rs,'net'),ad:sum(rs,'actual_ad'),estimated:rs.some(x=>x.status!=='정산완료'),source:'쿠팡 주문별 실제 정산 (광고비 차감 후)',adEstimated:false,comp:d.comp.length,actual:rs.length,estimatedOrders:0});}continue;}if(!auto(ch,date))continue;const d=days.get(key(date,ch)),rows=d?.rows||[],comp=d?.comp||[],regularGross=Math.max(0,num(r.sales)-num(r._recookGross14102)-comp.reduce((s,x)=>s+grossRaw(x.raw||x),0));
   const byId=new Set(rows.map(x=>x.order_id)),compIds=new Set(comp.map(x=>x.order_id)),unpriced=[...(d?.raw?.values()||[])].filter(x=>!byId.has(x.order_id)&&!compIds.has(x.order_id)),unknownGross=d?.raw?.size?unpriced.reduce((s,x)=>s+grossRaw(x),0):rows.length?0:regularGross;
   let pre=sum(rows,'net')+sum(rows,'direct_paid'),est=rows.some(x=>!x.actual),fallback=false;
   const adBase=Math.max(0,num(r.sales)-num(r._recookGross14102)),adActual=known(r),ad=adActual?{amount:num(r.ad_spend),source:'실제 광고비'}:adBase===0?{amount:0,source:'매출 없음'}:d?.adEstimated&&Number.isFinite(d.ad)?{amount:d.ad,source:'최근 7일 매출 대비 광고비율'}:adEstimate(ch,date,adBase);
   if(unknownGross>0){const rate=preRate(ch,date,d);if(rate!=null){pre+=Math.round(unknownGross*rate);est=true;fallback=true;}else{const cfg=fallbackRate(ch,date,rates);if(cfg){const x={amount:Math.round(regularGross*num(cfg.settlement_rate)/100),pre:null,ad:ad?.amount??null,estimated:true,source:'기존 정산율 참고 추정 (광고비 포함)',adEstimated:!adActual,comp:comp.length};map.set(key(date,ch),x);continue;}else{map.set(key(date,ch),null);continue;}}}
   if(!ad){const cfg=fallbackRate(ch,date,rates);if(cfg&&rows.length===0){map.set(key(date,ch),{amount:Math.round(regularGross*num(cfg.settlement_rate)/100),pre:null,ad:null,estimated:true,source:'기존 정산율 참고 추정 (광고비 포함)',adEstimated:true,comp:comp.length});continue;}map.set(key(date,ch),null);continue;}
   map.set(key(date,ch),{amount:pre-ad.amount,pre,ad:ad.amount,estimated:est||fallback||!adActual||ch==='coupang',source:ch==='coupang'?'패턴 예상':est?'실제·예상 혼합':rows.length?'실제 정산 반영':'일반 정산 없음',adEstimated:!adActual&&adBase>0,adSource:ad.source,comp:comp.length,actual:rows.filter(x=>x.actual).length,estimatedOrders:rows.filter(x=>!x.actual).length+unpriced.length});
  }return map;
 }
 async function prepare(owner,sales,rates,from,to){if(to<cutoff)return new Map();const lo=from<cutoff?cutoff:from,hi=to>today()?today():to;if(lo>hi)return new Map();if(!window.ksSettlement171?.financeDataset)throw Error('자동 정산 모듈을 불러오지 못했습니다.');const past=shift(lo,-7),days=await window.ksSettlement171.financeDataset(owner,past<cutoff?cutoff:past,hi,false);return calculate(days,sales,rates);}
 return {auto,prepare,calculate,key};
})();
