'use strict';
// Offline mocked DB tests: no external connection.
async function testBridge(save){
 const row=(id,day="2026-12-17")=>({id,review_date:day,platform:"yogiyo",nickname:"가**",rating:5,review_text:"좋아요",menu:"닭강정",photo_count:0,reply_status:"unanswered",reply_text:"",reply_date:null,warnings:[]});
 const a=row("10001"),n=row("10002");
 const passed=[];
 function check(name,ok){if(!ok)throw Error(name);passed.push(name);}
 function mock({skip=false,oldAnswered=false}={}){
   const calls=[],records=new Map();
   const db={auth:{getUser:async()=>({data:{user:{id:"owner"}}})},
     rpc:async(name,p)=>{calls.push({name,p});if(name==="store_owner_id")return {data:"owner"};if(name==="ks_yogiyo_sync_v14189"){for(const r of p.p_rows)records.set(r.id,{...r,review_id:r.id,...(oldAnswered?{reply_status:"answered",reply_text:"기존 답글",reply_date:"2026-12-17"}:{})});return {data:p.p_rows.length};}if(name==="ks_yogiyo_save_order_v3")return {data:{saved:skip?0:p.p_days.length,skipped:skip?p.p_days.length:0}};throw Error("unexpected RPC");},
     from:()=>({select:()=>({eq:()=>({in:async(k,ids)=>({data:ids.map(id=>records.get(id))})})})})};
   return {db,calls};
 }
 let x=mock(),days=[{day:n.review_date,ids:[n.id,a.id]}],opts={liveVerified:true,observedRows:[n,a]};
 let out=await save(x.db,[n],days,opts);
 check("new_only_write_and_full_order",out.code==="YOGIYO_DB_VERIFIED"&&x.calls.find(v=>v.name==="ks_yogiyo_sync_v14189").p.p_rows.length===1&&x.calls.find(v=>v.name==="ks_yogiyo_save_order_v3").p.p_days[0].ids.length===2);
 x=mock({skip:true});out=await save(x.db,[n],days,opts);check("order_mismatch_is_partial",out.code==="YOGIYO_DB_PARTIAL"&&!out.sync_verified);
 x=mock();out=await save(x.db,[],[],{liveVerified:true});check("no_new_no_mutation",!x.calls.some(v=>v.name!=="store_owner_id")&&out.changed===0);
 x=mock({oldAnswered:true});out=await save(x.db,[n],[],{...opts,sync:true,syncCovered:true});check("preserved_reply_is_not_sync_success",out.code==="YOGIYO_DB_PARTIAL"&&out.unresolved===1&&!out.sync_verified);
 x=mock();out=await save(x.db,[n],days,{...opts,sync:true,syncCovered:true});check("verified_recent_sync",out.sync_verified===true);
 x=mock();try{await save(x.db,[n],[{day:n.review_date,ids:[a.id,n.id]}],opts);throw Error("unexpected success");}catch(e){check("reject_unverified_order_before_db",e.message==="ORDER_COVERAGE_INVALID"&&x.calls.length===0);}
 x=mock();try{await save(x.db,[n],days,{...opts,liveVerified:false});throw Error("unexpected success");}catch(e){check("live_verification_gate",e.message==="LIVE_VERIFICATION_REQUIRED"&&x.calls.length===0);}
 return passed;
}
if(typeof module!=='undefined')module.exports={testBridge};
if(typeof require!=='undefined'&&require.main===module)testBridge(require('./db-bridge.js').save).then(p=>console.log(JSON.stringify({passed:p}))).catch(e=>{console.error(e);process.exitCode=1;});
