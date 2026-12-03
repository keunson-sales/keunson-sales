/* V14.90 staging: piggyback review count on the existing sales RPC. No polling. */
(function(root){
 const cooldown=new Map();
 async function read(db,owner,lo,hi){
  const rows=[];let count=null,combined=false;
  for(let offset=0;offset<100000;offset+=500){
   let page;
   if(combined|| (offset===0&&(cooldown.get(owner)||0)<=Date.now())){
    try{
     const res=await db.rpc('ks_walkin_review_totals_v113',{p_from:lo,p_to:hi,p_owner:owner,p_offset:offset});
     if(res.error||!Array.isArray(res.data?.rows)||res.data.rows.length>500)throw Error('combined sales unavailable');
     page=res.data.rows;combined=true;
     if(offset===0){const n=res.data.review_count;count=Number.isSafeInteger(n)&&n>=0?n:null;cooldown.delete(owner);}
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
