/* V14.90-dev4 staging: piggyback review count on the existing sales RPC. No polling. */
(function(root){
 const cooldown=new Map();
 const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
 function reviewSummary(data){
  const n=data.review_count;
  if(!nonnegative(n))return null;
  const orders=data.review_order_count,unknown=data.review_unknown_count,sources=data.review_source_count;
  if([orders,unknown,sources].every(nonnegative)&&orders+unknown+sources<=n&&(n===0||orders+unknown+sources>0))return {orders,unknown,sources,records:n};
  return n; // Compatible with the earlier staging RPC.
 }
 async function read(db,owner,lo,hi){
  const rows=[];let count=null,combined=false;
  for(let offset=0;offset<100000;offset+=500){
   let page;
   if(combined|| (offset===0&&(cooldown.get(owner)||0)<=Date.now())){
    try{
     const res=await db.rpc('ks_walkin_review_totals_v113',{p_from:lo,p_to:hi,p_owner:owner,p_offset:offset});
     if(res.error||!Array.isArray(res.data?.rows)||res.data.rows.length>500)throw Error('combined sales unavailable');
     page=res.data.rows;combined=true;
     if(offset===0){count=reviewSummary(res.data);cooldown.delete(owner);}
    }catch(e){
     if(offset!==0)throw e;
     cooldown.set(owner,Date.now()+900000);
    }
   }
   if(!combined){
    const res=await db.rpc('ks_walkin_totals_v112',{p_from:lo,p_to:hi}).range(offset,offset+499);
    if(res.error)throw Error(res.error.message);
    page=res.data||[];
   }
   rows.push(...page);
   if(page.length<500)return {rows,count};
  }
  throw Error('워킹 조회 한도 초과');
 }
 const liveCooldown=new Map();
 // Replace only the first existing live-order page; never issue a count-only request.
 async function livePage(db,owner,day,offset,signal,legacy){
  if(offset!==0||(liveCooldown.get(owner)||0)>Date.now())return {response:await legacy(),count:null};
  try{
   const res=await db.rpc('ks_live_orders_review_v113',{p_day:day}).abortSignal(signal);
   if(signal.aborted)throw Error('조회 응답 시간 초과');
   if(res.error||!Array.isArray(res.data?.rows)||res.data.rows.length>500)throw Error('combined live orders unavailable');
   liveCooldown.delete(owner);
   return {response:res.data.rows.some(r=>!Object.hasOwn(r,'kind')||(r.channel==='yogiyo'&&(!Object.hasOwn(r,'delivery_base')||!Object.hasOwn(r,'delivery_discount'))))?await legacy():{data:res.data.rows,error:null},count:reviewSummary(res.data)};
  }catch(e){
   if(signal.aborted)throw e;
   liveCooldown.set(owner,Date.now()+900000);
   return {response:await legacy(),count:null};
  }
 }
 root.ksReadLiveReview113=livePage;
 root.ksReadWalkinReview113=read;
})(typeof window==='undefined'?globalThis:window);
