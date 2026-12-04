/* V14.109 — shared fulfilment and merchant delivery revenue; raw amounts stay intact. */
(function(root){
'use strict';
const n=v=>v==null||v===''?null:Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
function classify(r){
 const ch=r.channel==='delivery_special'?'special':r.channel,k=String(r.kind??'').replace(/\s/g,''),id=String(r.order_id??'').toUpperCase();
 if(r._recook14102)return 'recook';
 if(r.source==='phone'||ch==='phone')return 'store';
 if(/포장|픽업|pickup|takeout/i.test(k)||ch==='naver'||ch==='walkin'||r.source==='pos'||r.source==='kiosk')return 'pickup';
 const store=/가게배달|매장배달|store_delivery/i.test(k),platform=/배민배달|요기배달|땡배달|쿠팡이츠배달|플랫폼배달|한집배달|알뜰배달|platform_delivery/i.test(k);
 if(ch==='baemin'){
  if((id.startsWith('T')&&store)||(id.startsWith('B')&&platform)||store&&platform)return 'unknown';
  if(id.startsWith('B')&&(store||k==='배달주문전표'))return 'store';
  if(id.startsWith('T')&&platform)return 'platform';
  if(store&&!/추정/.test(k))return 'store';
  if(platform)return 'platform';
  return 'unknown';
 }
 if(ch==='coupang')return k?'platform':'platform_untyped';
 if(store&&platform)return 'unknown';
 if(ch==='special')return 'store';
 if(ch==='yogiyo')return store?'store':'platform';
 if(ch==='ddangyo')return store?'store':platform?'platform':'unknown';
 return 'unknown';
}
function customerFee(r){return classify(r)==='store'?n(r.source==='phone'&&r.delivery_fee!=null?r.delivery_fee:r.tip):0}
function supportedFee(r){
 if(r.channel!=='yogiyo'||classify(r)!=='store')return 0;
 const base=n(r.delivery_base),discount=n(r.delivery_discount),tip=n(r.tip);
 // Receipt parser records explicit Yogiyo delivery support in delivery_discount.
 return base!==null&&discount!==null&&tip!==null&&discount>0&&base===tip+discount?discount:0;
}
function fee(r){const customer=customerFee(r);return customer===null?null:customer+supportedFee(r)}
const product=r=>n(r.gross)??0;
const gross=r=>product(r)+(fee(r)??0);
const paid=r=>{const p=n(r.paid)??Math.max(0,product(r)-(n(r.discount)??0));return p+(r.source==='phone'&&r._phonePaidIncludesFee?p===product(r)?(fee(r)??0):0:fee(r)??0)};
const dailyProduct=r=>Math.max(0,(n(r.sales)??0)-(n(r._deliveryFee14109)??0));
const labels={store:'가게배달',platform:'플랫폼 배달',platform_untyped:'쿠팡이츠 · 유형 미기록',pickup:'픽업·포장',unknown:'유형 확인 필요',recook:'재조리'};
root.ksFulfilment14109={classify,fee,customerFee,supportedFee,product,gross,paid,dailyProduct,labels};
})(typeof window==='undefined'?globalThis:window);
