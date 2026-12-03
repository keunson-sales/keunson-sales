(()=> {
  const CUTOFF='2026-12-01',TABLE='phone_delivery_orders_v14101',cache=new Map(),day=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),today=()=>day(Date.now()),next=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
  const missing=e=>['42P01','PGRST205'].includes(String(e?.code))||(/phone_delivery_orders_v14101/.test(String(e?.message))&&/schema cache|does not exist|could not find/i.test(String(e?.message)));
  const normalize=r=>({...r,order_id:'PHONE:'+r.id,source:'phone',sale:Number(r.sale),delivery_fee:Number(r.delivery_fee),card:r.payment==='card'?Number(r.sale)+Number(r.delivery_fee):0,cash:r.payment==='cash'?Number(r.sale)+Number(r.delivery_fee):0});
  function clear(){cache.clear()}
  async function read(db,owner,from,to,details=false,required=false){
    if(!owner||!from||!to||to<CUTOFF)return [];
    from=from<CUTOFF?CUTOFF:from;to=to>today()?today():to;if(from>to)return [];
    const now=Date.now();
    for(const [k,v] of cache)if(v.expires<=now)cache.delete(k);
    let entry=!required&&[...cache.values()].find(v=>v.owner===owner&&v.from<=from&&v.to>=to&&(v.details||!details));
    if(!entry){
      const key=JSON.stringify([owner,from,to,details]);
      entry={owner,from,to,details,expires:now+270000,flight:null};
      const current=entry;
      current.flight=(async()=>{
        let rows=[];const start=new Date(from+'T00:00:00+09:00').toISOString(),end=new Date(next(to)+'T00:00:00+09:00').toISOString();
        for(let i=0;i<100000;i+=500){
          const res=await db.from(TABLE).select('id,ordered_at,payment,sale,delivery_fee,state,revision'+(details?',items':'')).eq('owner_id',owner).gte('ordered_at',start).lt('ordered_at',end).order('ordered_at').order('id').range(i,i+499);
          if(res.error){if(missing(res.error)){current.expires=Date.now()+60000;return {available:false,rows:[]}}throw Error('전화배달 조회 실패: '+res.error.message)}
          rows.push(...(res.data||[]));if((res.data||[]).length<500)return {available:true,rows:rows.map(normalize)};
        }throw Error('전화배달 조회 범위를 줄여 주세요.');
      })();
      cache.set(key,current);current.flight.catch(()=>{if(cache.get(key)===current)cache.delete(key)});while(cache.size>16)cache.delete(cache.keys().next().value);
    }
    const result=await entry.flight;
    if(!result.available&&required)throw Error('전화배달 기능 설치 필요 · Supabase SQL Editor에서 phone_delivery_v14101.sql을 실행하세요.');
    return result.rows.filter(r=>day(r.ordered_at)>=from&&day(r.ordered_at)<=to);
  }
  function merge(owner,base,raw,from,to){
    const groups=new Map(),rows=base.map(r=>({...r}));
    for(const r of new Map(raw.map(x=>[x.id,x])).values()){
      const date=day(r.ordered_at);if(r.state!=='active'||date<from||date>to||date<CUTOFF)continue;
      const sale=Number(r.sale),fee=Number(r.delivery_fee);if(!Number.isSafeInteger(sale)||sale<=0||!Number.isSafeInteger(fee)||fee<0)throw Error('전화배달 주문 금액 검증 실패');
      const a=groups.get(date)||{sales:0,orders:0,fee:0};a.sales+=sale;a.orders++;a.fee+=fee;groups.set(date,a);
    }
    const existing=new Map(rows.flatMap((r,i)=>r.channel==='walkin'?[[r.sale_date,i]]:[]));
    for(const r of rows){if(r.channel!=='walkin'||r.sale_date<from||r.sale_date>to)continue;if(r._phoneSales14101!==undefined){r.sales=Number(r.sales||0)-r._phoneSales14101;r.orders=Number(r.orders||0)-r._phoneOrders14101;delete r._phoneSales14101;delete r._phoneOrders14101;delete r._phoneFee14101}}
    for(const [date,a] of groups){
      const i=existing.get(date),baseRow=i===undefined?{user_id:owner,sale_date:date,channel:'walkin',sales:0,orders:0,ad_sales:null,ad_spend:null,ad_orders:null,ad_clicks:null,ad_impressions:null,notes:'[광고데이터미입력]',_salesSource:'realtime'}:rows[i];
      const r={...baseRow,sales:Number(baseRow.sales||0)+a.sales,orders:Number(baseRow.orders||0)+a.orders,_phoneSales14101:a.sales,_phoneOrders14101:a.orders,_phoneFee14101:a.fee};if(i===undefined)rows.push(r);else rows[i]=r;
    }
    return rows.sort((a,b)=>b.sale_date.localeCompare(a.sale_date)||a.channel.localeCompare(b.channel));
  }
  function validate(items,fee){
    if(!Array.isArray(items)||items.length<1||items.length>100)throw Error('상품은 1~100개 항목까지 입력하세요.');
    let total=0;
    const lines=items.map((x,i)=>{
      const name=String(x.name??'').trim(),p=String(x.price??'').replace(/,/g,'').trim(),q=String(x.quantity??'').replace(/,/g,'').trim();
      const price=Number(p),quantity=Number(q);
      if(!name||name.length>200||!p||!q||!Number.isSafeInteger(price)||price<0||price>10000000||!Number.isSafeInteger(quantity)||quantity<1||quantity>1000)throw Error('상품 '+(i+1)+'의 이름, 판매가, 수량을 확인하세요.');
      total+=price*quantity;if(!Number.isSafeInteger(total)||total>100000000)throw Error('상품 금액 한도 초과');return {name,price,quantity};
    });
    const raw=String(fee??'').replace(/,/g,'').trim(),delivery=raw===''?0:Number(raw);
    if(!Number.isSafeInteger(delivery)||delivery<0||delivery>1000000||total<=0)throw Error('상품매출 및 배달비를 확인하세요.');
    return {items:lines,sale:total,fee:delivery,paid:total+delivery};
  }
  window.ksPhoneDelivery14101={read,merge,validate,clear,day,today,normalize,cutoff:CUTOFF};
  window.addEventListener?.('ks-sales-changed',clear);
})();
