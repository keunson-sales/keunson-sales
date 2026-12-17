'use strict';
// Staging only. Call with authenticated management client, never with service-role credentials.
function prepare(rows, {sync=false, complete=false}={}) {
 const out=[],seen=new Set();
 if(!Array.isArray(rows)||rows.length>1000)throw Error('ROWS_INVALID');
 for(const r of rows){
  if(!r||typeof r.id!=='string'||!/^\d{5,20}$/.test(r.id)||seen.has(r.id))throw Error('ID_INVALID');
  seen.add(r.id);
  if(typeof r.review_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.review_date)||!Number.isFinite(Date.parse(r.review_date))||new Date(r.review_date).toISOString().slice(0,10)!==r.review_date)throw Error('DATE_INVALID');
  if(r.platform!=='yogiyo'||!Number.isInteger(r.rating)||r.rating<1||r.rating>5||!String(r.nickname||'').trim()||!String(r.menu||'').trim()||typeof r.review_text!=='string'||!Number.isInteger(r.photo_count)||r.photo_count<0||!Array.isArray(r.warnings)||r.warnings.length||!['answered','unanswered'].includes(r.reply_status))throw Error('FIELDS_UNVERIFIED');
  if(r.reply_status==='answered'&&(!String(r.reply_text||'').trim()||typeof r.reply_date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.reply_date)||!Number.isFinite(Date.parse(r.reply_date))||new Date(r.reply_date).toISOString().slice(0,10)!==r.reply_date))throw Error('REPLY_UNVERIFIED');
  if(r.reply_status==='unanswered'&&(r.reply_text||r.reply_date))throw Error('REPLY_CONFLICT');
  const p={id:r.id,review_date:r.review_date,nickname:r.nickname,rating:r.rating,review_text:r.review_text,menu:r.menu,photo_count:r.photo_count,reply_status:r.reply_status,reply_text:r.reply_text||'',reply_date:r.reply_date||null,warnings:[]};
  // A mere absence of a reply is not sufficient to confirm its deletion.
  if(sync&&complete&&r.reply_status==='unanswered'&&r.explicit_unanswered_verified===true)p.delete_confirmed=true;
  out.push(p);
 }
 return out;
}
async function save(db, rows, days, opts={}) {
 if(opts.liveVerified!==true)throw Error('LIVE_VERIFICATION_REQUIRED');
 const payload=prepare(rows,opts);
 if(!Array.isArray(days)||days.length>31)throw Error('ORDER_INVALID');
 const byId=new Map(payload.map(r=>[r.id,r]));
 for(const d of days)if(!d||!Array.isArray(d.ids)||!d.ids.length||new Set(d.ids).size!==d.ids.length||d.ids.some(id=>byId.get(id)?.review_date!==d.day))throw Error('ORDER_COVERAGE_INVALID');
 const {data:auth,error:a}=await db.auth.getUser();
 const uid=auth?.user?.id;
 const {data:owner,error:o}=await db.rpc('store_owner_id');
 if(a||o||!uid||uid!==owner)throw Error('OWNER_UNVERIFIED');
 let changed=0;
 for(let i=0;i<payload.length;i+=100){
  const {data,error}=await db.rpc('ks_yogiyo_sync_v14189',{p_rows:payload.slice(i,i+100)});
  if(error||!Number.isInteger(data)||data<0||data>Math.min(100,payload.length-i))throw Error('REVIEW_SAVE_UNVERIFIED');
  changed+=data;
 }
 // Read back every submitted ID. Preserve previously answered replies unless deletion was verified.
 for(let i=0;i<payload.length;i+=100){
  const batch=payload.slice(i,i+100);
  const {data,error}=await db.from('store_yogiyo_reviews').select('review_id,review_date,nickname,rating,review_text,menu,photo_count,reply_status,reply_text,reply_date').eq('user_id',uid).in('review_id',batch.map(r=>r.id));
  if(error||!Array.isArray(data))throw Error('READBACK_FAILED');
  const found=new Map(data.map(r=>[r.review_id,r]));
  for(const p of batch){
   const x=found.get(p.id);
   if(!x||x.review_date!==p.review_date||x.nickname!==p.nickname||x.rating!==p.rating||x.review_text!==p.review_text||x.menu!==p.menu||x.photo_count!==p.photo_count)throw Error('READBACK_MISMATCH');
   if(p.reply_status==='unanswered'&&!p.delete_confirmed&&x.reply_status==='answered')continue;
   if(x.reply_status!==p.reply_status||x.reply_text!==p.reply_text||(x.reply_date||null)!==p.reply_date)throw Error('REPLY_READBACK_MISMATCH');
  }
 }
 let order={saved:0,skipped:0};
 if(days.length){
  const {data,error}=await db.rpc('ks_yogiyo_save_order_v3',{p_days:days});
  if(error||!Number.isInteger(data?.saved)||!Number.isInteger(data?.skipped)||data.saved<0||data.skipped<0||data.saved+data.skipped!==days.length)throw Error('ORDER_SAVE_UNVERIFIED');
  order=data;
 }
 return {code:'YOGIYO_DB_VERIFIED',checked:payload.length,changed,order};
}
if(typeof module!=='undefined')module.exports={prepare,save};
