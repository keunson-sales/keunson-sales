'use strict';
// Offline staged scan planner; no portal navigation or DB access.
// A nextAnchor is only a candidate until the sink verifies the DB write.
function planScan(windows, {expected, anchor=null, knownIds=[], cutoff=null, atTop=false}={}) {
  const fail=reason=>({code:"SCAN_UNVERIFIED",reason,ready:false});
  const idOK=x=>typeof x==="string"&&/^[0-9]{5,20}$/.test(x);
  const dayOK=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
  if(!atTop||!Number.isSafeInteger(expected)||expected<0||!Array.isArray(windows)||!windows.length||!Array.isArray(knownIds)||knownIds.some(x=>!idOK(x))||(anchor!==null&&!idOK(anchor))||(cutoff!==null&&!dayOK(cutoff)))return fail("INPUT_UNVERIFIED");
  const known=new Set(knownIds), ids=[], rows=new Map();
  if(anchor!==null&&!known.has(anchor))return fail("ANCHOR_NOT_IN_DB");
  for(const w of windows){
    if(!Array.isArray(w)||(!w.length&&(expected!==0||windows.length!==1)))return fail("WINDOW_EMPTY");
    const seq=w.map(r=>r?.id);
    if(seq.some(x=>!idOK(x))||new Set(seq).size!==seq.length||w.some(r=>!dayOK(r.review_date)))return fail("WINDOW_INVALID");
    let overlap=0;
    if(ids.length){
      const start=ids.indexOf(seq[0]);
      if(start<0)return fail("ORDER_GAP");
      overlap=Math.min(ids.length-start,seq.length);
      for(let i=0;i<overlap;i++)if(ids[start+i]!==seq[i]||rows.get(seq[i]).review_date!==w[i].review_date)return fail("ORDER_CHANGED");
      if(start+overlap!==ids.length && seq.length>overlap)return fail("ORDER_CHANGED");
    }
    for(let i=overlap;i<seq.length;i++){
      const row=w[i], prev=rows.get(ids[ids.length-1]);
      if(rows.has(row.id)||prev&&row.review_date>prev.review_date)return fail("LATEST_ORDER_UNVERIFIED");
      ids.push(row.id);rows.set(row.id,row);
    }
    if(ids.length>expected)return fail("TOTAL_MISMATCH");
  }
  const complete=ids.length===expected;
  if(complete&&expected===0&&known.size)return fail("EMPTY_WITH_EXISTING_DB");
  const found=anchor!==null&&rows.has(anchor);
  if(complete&&anchor!==null&&!found)return fail("ANCHOR_MISSING");
  const tail=rows.get(ids[ids.length-1])?.review_date??null;
  const newRows=ids.map(id=>rows.get(id)).filter(r=>!known.has(r.id));
  const syncCovered=cutoff!==null&&(complete||tail!==null&&tail<cutoff);
  // Rows saved in a previous partial attempt are known in DB but still need order repair.
  const pendingHead=found?ids.slice(0,ids.indexOf(anchor)).map(id=>rows.get(id)):[];
  const dayCovered=complete||![...newRows,...pendingHead].some(r=>r.review_date===tail);
  const ready=(complete||found)&&dayCovered&&(cutoff===null||syncCovered);
  if(!ready)return {code:"SCAN_MORE",ready:false,seen:ids.length,anchorFound:found};
  const selected=ids.map(id=>rows.get(id)).filter(r=>!known.has(r.id)||cutoff!==null&&r.review_date>=cutoff);
  // Send whole verified date groups separately. Sink must compare against DB's full date ID set.
  const affected=new Set((anchor===null&&complete?ids.map(id=>rows.get(id)):[...selected,...pendingHead]).map(r=>r.review_date)), groups=new Map();
  for(const id of ids){
    const d=rows.get(id).review_date;
    if(!affected.has(d)||!complete&&d===tail)continue;
    if(!groups.has(d))groups.set(d,[]);
    groups.get(d).push(id);
  }
  return {code:"SCAN_READY",ready:true,complete,syncCovered,seen:ids.length,newCount:newRows.length,rows:selected,observedRows:ids.map(id=>rows.get(id)),days:[...groups].map(([day,ids])=>({day,ids})),nextAnchor:ids[0]??null};
}

function selftest(){
 const row=(id,day="2026-12-17")=>({id:String(id),review_date:day});
 const a=row(10001),b=row(10002),c=row(10003,"2026-12-16"),d=row(10004,"2026-12-15"),e=row(10005,"2026-12-14"),n=row(99999);
 const options={expected:6,anchor:a.id,knownIds:[a.id,b.id,c.id,d.id,e.id],atTop:true};
 const checks=[];
 function check(name, condition){if(!condition)throw Error(name);checks.push(name);}
 let p=planScan([[n,a,b]],options);check("wait_for_day_boundary",p.code==="SCAN_MORE");
 p=planScan([[n,a,b],[b,c]],options);check("incremental_stop",p.ready&&p.rows.length===1&&p.rows[0].id===n.id&&p.nextAnchor===n.id);
 check("preserve_web_order",p.days.length===1&&p.days[0].ids.join(",")===[n.id,a.id,b.id].join(","));
 check("known_order_evidence_separate_from_writes",p.observedRows.length===4&&p.rows.length===1);
 p=planScan([[a,b]],{...options,expected:5});check("no_new_no_write",p.ready&&p.rows.length===0&&p.days.length===0);
 const retry={...options,knownIds:[n.id,...options.knownIds]};
 p=planScan([[n,a,b]],retry);check("partial_retry_waits_for_boundary",p.code==="SCAN_MORE");
 p=planScan([[n,a,b],[b,c]],retry);check("partial_retry_repairs_order",p.ready&&p.rows.length===0&&p.days[0].ids[0]===n.id);
 p=planScan([[n,a,b],[c,d]],options);check("reject_gap",p.reason==="ORDER_GAP");
 p=planScan([[n,a,b],[a,c,b]],options);check("reject_changed_order",p.reason==="ORDER_CHANGED");
 p=planScan([[c,a]],options);check("reject_date_inversion",p.reason==="LATEST_ORDER_UNVERIFIED");
 p=planScan([[n,b,c,d,e]],{...options,expected:5});check("missing_anchor",p.reason==="ANCHOR_MISSING");
 p=planScan([[n,a,b,c,d]],{...options,cutoff:"2026-12-15"});check("sync_needs_boundary",p.code==="SCAN_MORE");
 p=planScan([[n,a,b,c,d],[d,e]],{...options,cutoff:"2026-12-15"});check("sync_recent_three_days",p.ready&&p.syncCovered&&p.rows.length===5&&p.days.length===3);
 p=planScan([[a,b,c,d,e]],{...options,expected:5,anchor:null});check("restart_without_anchor_full_seed",p.ready&&p.rows.length===0&&p.nextAnchor===a.id);
 check("initial_seed_orders_existing_dates",p.days.length===4);
 p=planScan([[]],{expected:0,atTop:true,knownIds:[a.id]});check("empty_with_db",p.reason==="EMPTY_WITH_EXISTING_DB");
 p=planScan([[]],{expected:0,atTop:true});check("genuine_empty",p.ready&&p.nextAnchor===null);
 p=planScan([[a]],{...options,atTop:false});check("requires_top",p.reason==="INPUT_UNVERIFIED");
 return checks;
}
if(typeof module!=='undefined')module.exports={planScan,selftest};
if(typeof require!=='undefined'&&require.main===module)console.log(JSON.stringify({passed:selftest()}));
