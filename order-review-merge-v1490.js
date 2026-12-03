/* V14.90-dev2 staging: piggyback review count on the existing sales RPC. No polling. */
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
 root.ksReadWalkinReview113=read;
})(typeof window==='undefined'?globalThis:window);
