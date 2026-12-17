'use strict';
// Staged authenticated management-page bridge. No service-role credentials.
async function ownerOf(db){
 const {data:a,error:e}=await db.auth.getUser();
 const {data:o,error:x}=await db.rpc("store_owner_id");
 if(e||x||!a?.user?.id||a.user.id!==o)throw Error("OWNER_UNVERIFIED");
 return o;
}

async function readKnown(db){
 const owner=await ownerOf(db), knownIds=[];
 const batch=200;
 for(let offset=0;offset<=1000;offset+=batch){
  const {data,error}=await db.from("store_yogiyo_reviews").select("review_id").eq("user_id",owner).order("review_id",{ascending:true}).range(offset,offset+batch-1);
  if(error||!Array.isArray(data)||data.length>batch||data.some(r=>typeof r.review_id!=="string"||!/^\d{5,20}$/.test(r.review_id)))throw Error("KNOWN_IDS_UNVERIFIED");
  knownIds.push(...data.map(r=>r.review_id));
  if(knownIds.length>1000||new Set(knownIds).size!==knownIds.length)throw Error("KNOWN_IDS_LIMIT_OR_DUPLICATE");
  if(data.length<batch)break;
 }
 if(await ownerOf(db)!==owner)throw Error("OWNER_CHANGED");
 return {owner,knownIds};
}

async function commitManagement(db,args,{planScan,save,commitVerifiedScan}){
 if(await ownerOf(db)!==args.owner)throw Error("OWNER_CHANGED");
 let nextCheckpoint=null;
 const result=await commitVerifiedScan({...args,db,planScan,save:async(...params)=>{
   if(await ownerOf(db)!==args.owner)throw Error("OWNER_CHANGED");
   return save(...params);
 },writeCheckpoint:async p=>{nextCheckpoint=p;}});
 if(await ownerOf(db)!==args.owner)throw Error("OWNER_CHANGED");
 return {result,nextCheckpoint};
}

async function selftest(){
 const checks=[];function check(n,v){if(!v)throw Error(n);checks.push(n);}
 let rows=Array.from({length:201},(_,i)=>({review_id:String(10000+i)})),calls=0;
 const db={auth:{getUser:async()=>({data:{user:{id:"owner"}}})},rpc:async()=>({data:"owner"}),
 from:()=>({select:()=>({eq:()=>({order:()=>({range:async(a,b)=>{calls++;return {data:rows.slice(a,b+1)};}})})})})};
 let s=await readKnown(db);check("paged_ids",s.knownIds.length===201&&calls===2);
 rows=[{review_id:"12345"},{review_id:"12345"}];try{await readKnown(db);throw Error("unexpected");}catch(e){check("duplicates_rejected",e.message==="KNOWN_IDS_LIMIT_OR_DUPLICATE");}
 const args={owner:"owner"};const deps={planScan:()=>{},save:()=>{},commitVerifiedScan:async x=>{await x.writeCheckpoint({anchor:"12345"});return {code:"YOGIYO_DB_VERIFIED"};}};
 let r=await commitManagement(db,args,deps);check("checkpoint_returned",r.nextCheckpoint.anchor==="12345");
 try{await commitManagement(db,{owner:"other"},deps);throw Error("unexpected");}catch(e){check("owner_change_rejected",e.message==="OWNER_CHANGED");}
 return checks;
}
if(typeof module!=='undefined')module.exports={readKnown,commitManagement,selftest};
if(typeof require!=='undefined'&&require.main===module)selftest().then(p=>console.log(JSON.stringify({passed:p}))).catch(e=>{console.error(e);process.exitCode=1;});
