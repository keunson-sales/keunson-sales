/* Draft pure congestion calculation. No UI/network side effects.
 * Owner-confirmed main workload: one fryer, three baskets; parallel frying,
 * sequential seasoning/weighing/packing. First main 6 min, each additional
 * main +3 min (includes margin). Completion is an estimate, not POS status.
 * Feed only normalized, deduplicated real orders; eligible:false excludes
 * cancelled/non-work records. A separate verified adapter must map menu
 * aliases, sets/options and side preparation minutes; 0 is allowed only
 * when known to have no side work. Unknown inputs fail closed.
 * sourceFresh and historyComplete must be verified by the caller, including
 * carry-in orders. Thresholds for 5/10/15-minute metrics require calibration
 * from actual orders; no threshold is asserted as calibrated here.
 * Default weights are relative and normalize to 100. Max rolling-window
 * ratio per metric prevents adding overlapping windows. Main metric uses
 * estimated remaining workload, including carryover. Side metric uses recent
 * preparation load, not confirmed outstanding work. Alert eligibility is
 * only a gate; server-side deduplication, persistence and delivery are not
 * implemented in this module.
 */
function createCongestionEngine(){
  const defaults=Object.freeze({orders:35,main:35,side:20,paid:10});
  const windows=[5,10,15], keys=Object.keys(defaults), MIN=60000;
  function normalizeWeights(input=defaults){
    const raw=Object.fromEntries(keys.map(k=>[k,Number(input[k]??defaults[k])]));
    if(keys.some(k=>!Number.isFinite(raw[k])||raw[k]<0||raw[k]>100))throw new Error('Invalid congestion weight');
    const total=keys.reduce((n,k)=>n+raw[k],0);
    if(!total)throw new Error('At least one weight must be positive');
    return Object.fromEntries(keys.map(k=>[k,raw[k]/total*100]));
  }
  function mainCompletion(count){
    if(!Number.isInteger(count)||count<0)throw new Error('Invalid main quantity');
    return count===0?0:6+(count-1)*3;
  }
  function calculate({orders=[],nowMs,weights=defaults,thresholds,sourceFresh=false,historyComplete=false}={}){
    if(!Number.isFinite(nowMs))throw new Error('nowMs required');
    const w=normalizeWeights(weights), invalid=[], seen=new Set(), rows=[];
    for(const r of orders){
      if(r?.eligible===false)continue;
      if(!r||r.eligible!==true||typeof r.key!=='string'||!r.key||!Number.isFinite(r.atMs)||r.atMs>nowMs){invalid.push('invalid-order');continue}
      if(seen.has(r.key)){invalid.push('duplicate-order');continue}
      seen.add(r.key);
      if(!Number.isInteger(r.mainQuantity)||r.mainQuantity<0||typeof r.sideWorkMinutes!=='number'||!Number.isFinite(r.sideWorkMinutes)||r.sideWorkMinutes<0||typeof r.paid!=='number'||!Number.isFinite(r.paid)||r.paid<0){invalid.push('incomplete-menu-or-payment');continue}
      rows.push(r);
    }
    rows.sort((a,b)=>a.atMs-b.atMs||a.key.localeCompare(b.key));
    function workload(list){
      let end=-Infinity;
      for(const r of list){
        if(!r.mainQuantity)continue;
        const first=Math.max(r.atMs+6*MIN,end+3*MIN);
        end=first+(r.mainQuantity-1)*3*MIN;
      }
      return Math.max(0,(end-nowMs)/MIN);
    }
    const carryover=workload(rows);
    const metrics=Object.fromEntries(windows.map(m=>{
      const list=rows.filter(r=>r.atMs>nowMs-m*MIN);
      return [m,{orders:list.length,main:workload(list),mainQuantity:list.reduce((a,r)=>a+r.mainQuantity,0),side:list.reduce((a,r)=>a+r.sideWorkMinutes,0),paid:list.reduce((a,r)=>a+r.paid,0)}];
    }));
    const reasons=[...new Set(invalid)];
    if(!sourceFresh)reasons.push('source-not-fresh');
    if(!historyComplete)reasons.push('history-incomplete');
    for(const m of windows)for(const k of keys)if(w[k]>0&&!(typeof thresholds?.[m]?.[k]==='number'&&Number.isFinite(thresholds[m][k])&&thresholds[m][k]>0))reasons.push('thresholds-not-calibrated');
    if(reasons.length)return {weights:w,metrics,mainRemainingMinutes:carryover,score:null,components:null,alertEligible:false,reasons:[...new Set(reasons)]};
    const components=Object.fromEntries(keys.map(k=>{
      if(!w[k])return [k,0];
      const max=Math.max(...windows.map(m=>100*metrics[m][k]/thresholds[m][k]),k==='main'?100*carryover/thresholds[15].main:0);
      return [k,Math.min(200,max)];
    }));
    const score=keys.reduce((a,k)=>a+w[k]*components[k]/100,0);
    return {weights:w,metrics,mainRemainingMinutes:carryover,score,components,alertEligible:score>=100,reasons:[]};
  }
  return {defaults,normalizeWeights,mainCompletion,calculate};
}
const ksCongestionEngine=createCongestionEngine();
if(typeof module!=='undefined'&&module.exports)module.exports=ksCongestionEngine;
if(typeof window!=='undefined')window.ksCongestionEngine=ksCongestionEngine;
