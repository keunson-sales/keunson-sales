'use strict';
// Staged orchestration only: callbacks must be bound to the verified portal and store-owned checkpoint.
async function commitVerifiedScan({windows,expected,knownIds,checkpoint,cutoff=null,atTop,liveVerified,db,writeCheckpoint,planScan,save,now}){
 if(liveVerified!==true)throw Error("LIVE_VERIFICATION_REQUIRED");
 if(typeof writeCheckpoint!=="function"||!checkpoint||typeof now!=="string"||!Number.isFinite(Date.parse(now)))throw Error("CHECKPOINT_REQUIRED");
 const plan=planScan(windows,{expected,knownIds,anchor:checkpoint.anchor??null,cutoff,atTop});
 if(!plan.ready)return {code:plan.code,reason:plan.reason,seen:plan.seen,checkpointAdvanced:false};
 const sync=cutoff!==null;
 // No writes or readback on a no-new, non-sync run with no order changes.
 const result=plan.rows.length||plan.days.length||sync
   ?await save(db,plan.rows,plan.days,{liveVerified:true,complete:plan.complete,sync,syncCovered:plan.syncCovered,observedRows:plan.observedRows})
   :{code:"YOGIYO_DB_VERIFIED",changed:0,checked:0,order:{saved:0,skipped:0}};
 if(result?.code!=="YOGIYO_DB_VERIFIED"||sync&&result.sync_verified!==true)return {code:"YOGIYO_DB_PARTIAL",checkpointAdvanced:false,changed:result?.changed??0};
 const next={anchor:plan.nextAnchor,lastSync:sync?now:checkpoint.lastSync??null};
 if(next.anchor!==checkpoint.anchor||next.lastSync!==(checkpoint.lastSync??null)){
   await writeCheckpoint(next);
   return {code:"YOGIYO_DB_VERIFIED",checkpointAdvanced:true,changed:result.changed,newCount:plan.newCount,sync_verified:sync,seen:plan.seen};
 }
 return {code:"YOGIYO_DB_VERIFIED",checkpointAdvanced:false,changed:result.changed,newCount:plan.newCount,sync_verified:sync,seen:plan.seen};
}
async function selftest(planScan){
 const a={id:"10001",review_date:"2026-12-17"},n={id:"10002",review_date:"2026-12-17"},b={id:"10003",review_date:"2026-12-16"};
 const checks=[];function check(n,v){if(!v)throw Error(n);checks.push(n);}
 let writes=[],calls=[];
 const opts={windows:[[n,a,b]],expected:3,knownIds:[a.id,b.id],checkpoint:{anchor:a.id,lastSync:null},atTop:true,liveVerified:true,now:"2026-12-17T06:40:00Z",planScan,db:{},writeCheckpoint:async p=>writes.push(p),save:async(db,rows,days,opts)=>{calls.push({rows,days,opts});return {code:"YOGIYO_DB_VERIFIED",changed:rows.length,sync_verified:opts.sync};}};
 let x=await commitVerifiedScan(opts);check("verified_commit_advances_anchor",x.checkpointAdvanced&&writes[0].anchor===n.id&&calls[0].rows.length===1);
 writes=[];calls=[];x=await commitVerifiedScan({...opts,save:async()=>({code:"YOGIYO_DB_PARTIAL",changed:1})});check("partial_keeps_checkpoint",!x.checkpointAdvanced&&!writes.length);
 writes=[];calls=[];x=await commitVerifiedScan({...opts,windows:[[n]],expected:3});check("incomplete_scan_no_write",x.code==="SCAN_MORE"&&!writes.length&&!calls.length);
 writes=[];calls=[];x=await commitVerifiedScan({...opts,windows:[[a]],expected:2});check("no_new_skips_db",x.changed===0&&!calls.length&&!writes.length);
 writes=[];calls=[];x=await commitVerifiedScan({...opts,cutoff:"2026-12-15"});check("sync_updates_timestamp_after_verified",x.sync_verified&&writes[0].lastSync===opts.now);
 writes=[];calls=[];x=await commitVerifiedScan({...opts,cutoff:"2026-12-15",save:async()=>({code:"YOGIYO_DB_VERIFIED",sync_verified:false})});check("unverified_sync_keeps_checkpoint",!x.checkpointAdvanced&&!writes.length);
 writes=[];calls=[];try{await commitVerifiedScan({...opts,liveVerified:false});throw Error("unexpected success");}catch(e){check("live_gate",e.message==="LIVE_VERIFICATION_REQUIRED"&&!writes.length&&!calls.length);}
 return checks;
}
if(typeof module!=='undefined')module.exports={commitVerifiedScan,selftest};
if(typeof require!=='undefined'&&require.main===module)selftest(require('./incremental-plan.js').planScan).then(p=>console.log(JSON.stringify({passed:p}))).catch(e=>{console.error(e);process.exitCode=1;});
