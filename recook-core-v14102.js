(()=>{
 const table='order_recooks_combined_v14135',cutoff='2026-12-01',day=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),today=()=>day(Date.now()),next=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10),cache=new Map();
 const names={baemin:'배민',coupang:'쿠팡이츠',yogiyo:'요기요'},labels={unsubmitted:'신청 전',pending:'검토중',approved:'정산예정',settled:'정산완료',rejected:'보전불가',store:'가게 부담'};
 const missing=e=>['42P01','PGRST205','PGRST202'].includes(String(e?.code));
 const active=r=>r.burden==='platform'&&['approved','settled'].includes(r.status);
 const gross=r=>active(r)?Number(r.gross):0;
 const demand=r=>Math.max(0,Number(r.sales||0)-Number(r._recookGross14102||0));
 const demandOrders=r=>Math.max(0,Number(r.orders||0)-Number(r._recookBillCount14103||0));
 const countable=r=>r._recook14102?active(r):true;
 const clear=()=>cache.clear();
 async function read(db,uid,from,to,details=false,required=false){
  if(!uid||!from||!to||to<cutoff)return [];from=from<cutoff?cutoff:from;to=to>today()?today():to;if(from>to)return [];
  const now=Date.now();for(const [k,v] of cache)if(v.expires<=now)cache.delete(k);
  let hit=!required&&[...cache.values()].find(v=>v.uid===uid&&v.from<=from&&v.to>=to&&(v.details||!details));
  if(!hit){const key=JSON.stringify([uid,from,to,details]);hit={uid,from,to,details,expires:now+270000};const entry=hit;
   entry.flight=(async()=>{const rows=[];for(let i=0;i<100000;i+=500){const res=await db.from(table).select('id,channel,original_order_id,original_ordered_at,order_id,ordered_at,gross,burden,status,reason,actual_amount,deposit_date'+(details?',items':'')).eq('owner_id',uid).gte('ordered_at',new Date(from+'T00:00:00+09:00').toISOString()).lt('ordered_at',new Date(next(to)+'T00:00:00+09:00').toISOString()).order('ordered_at').order('id').range(i,i+499);
    if(res.error){if(missing(res.error)){entry.expires=Date.now()+60000;return {ok:false,rows:[]}}throw Error('재조리 조회 실패: '+res.error.message)}
    rows.push(...(res.data||[]));if((res.data||[]).length<500)return {ok:true,rows};
   }throw Error('재조리 조회 범위 초과')})();
   cache.set(key,entry);entry.flight.catch(()=>{if(cache.get(key)===entry)cache.delete(key)});while(cache.size>12)cache.delete(cache.keys().next().value);
  }
  const result=await hit.flight;if(!result.ok&&required)throw Error('재조리 DB 설치 필요 · Supabase에서 order_recook_v14102.sql 실행');return result.rows.filter(r=>day(r.ordered_at)>=from&&day(r.ordered_at)<=to);
 }
 function merge(uid,base,raw,from,to){
  const rows=base.map(r=>({...r})),index=new Map(rows.map((r,i)=>[r.sale_date+'|'+r.channel,i])),groups=new Map();
  for(const r of rows){if(r.sale_date<from||r.sale_date>to)continue;if(r._recookGross14102!==undefined){r.sales=demand(r);r.orders=demandOrders(r);delete r._recookGross14102;delete r._recookCount14102;delete r._recookBillCount14103}}
  for(const r of new Map(raw.map(r=>[r.id,r])).values()){const date=day(r.ordered_at);if(date<from||date>to||date<cutoff)continue;const n=Number(r.gross);if(!Number.isSafeInteger(n)||n<=0)throw Error('재조리 금액 확인 필요');const k=date+'|'+r.channel,g=groups.get(k)||{date,channel:r.channel,gross:0,count:0,billCount:0};g.gross+=gross(r);g.count++;if(active(r))g.billCount++;groups.set(k,g)}
  for(const [k,g] of groups){const i=index.get(k),r=i===undefined?{user_id:uid,sale_date:g.date,channel:g.channel,sales:0,orders:0,ad_sales:null,ad_spend:null,ad_orders:null,notes:'[광고데이터미입력]',_salesSource:'realtime'}:rows[i];const merged={...r,sales:Number(r.sales||0)+g.gross,orders:Number(r.orders||0)+g.billCount,_recookGross14102:g.gross,_recookCount14102:g.count,_recookBillCount14103:g.billCount};if(i===undefined)rows.push(merged);else rows[i]=merged}
  return rows.sort((a,b)=>b.sale_date.localeCompare(a.sale_date)||a.channel.localeCompare(b.channel));
 }
 function liveRows(rows){return rows.map(r=>({...r,_recook14102:true,gross:gross(r),referenceGross:Number(r.gross),discount:0,paid:0,tip:0,discount_known:true,region:String(r.id).startsWith('resend:')?'재발송':'재조리'}))}
 window.ksRecook14102={read,merge,liveRows,clear,day,today,active,gross,demand,demandOrders,countable,names,labels,cutoff};
 window.addEventListener('ks-sales-changed',clear);
})();
