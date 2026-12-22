/* Draft pure congestion calculation. No UI/network side effects.
 * Owner-confirmed main workload: one fryer, three baskets; parallel frying,
 * sequential seasoning/weighing/packing. First main 6 min, each additional
 * main +3 min (includes margin). Completion is an estimate, not POS status.
 * Feed only normalized, deduplicated real orders; eligible:false excludes
 * cancelled/non-work records. A separate verified adapter must map menu
 * aliases, sets/options and side preparation minutes; 0 is allowed only
 * when known to have no side work. Unmapped named foods get a provisional
 * 4-minute side task. Missing/malformed menu details get a provisional
 * main task; invalid order identity/payment and stale collection still fail closed.
 * sourceFresh and historyComplete must be verified by the caller, including
 * carry-in orders. Thresholds for 5/10/15-minute metrics require calibration
 * from actual orders; no threshold is asserted as calibrated here.
 * Default weights are relative and normalize to 100. Max rolling-window
 * ratio per metric prevents adding overlapping windows. Main metric uses
 * estimated remaining workload, including carryover. Side metric uses the parallel basket schedule,
 * not summed menu durations. Alert eligibility is
 * only a gate; server-side deduplication, persistence and delivery are not
 * implemented in this module.
 */
function createCongestionEngine(){
  const defaults=Object.freeze({orders:25,main:30,side:20,paid:25});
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
  // Three independent baskets, 30 seconds between successive batches.
  // Reserve the nominal menu cycle, including existing handling allowance.
  // Main weighing/seasoning/packing is a separate serial station.
  function simulate(orders,nowMs){
    const baskets=[-Infinity,-Infinity,-Infinity],jobs=[],seen=new Set();
    let mainFinish=-Infinity;
    const rows=orders.filter(r=>r.eligible===true).slice().sort((a,b)=>a.atMs-b.atMs||a.key.localeCompare(b.key));
    for(const r of rows){
      if(seen.has(r.key)||!Number.isFinite(r.atMs)||r.atMs>nowMs||!Number.isInteger(r.mainQuantity)||r.mainQuantity<0||!Number.isFinite(r.sideWorkMinutes)||r.sideWorkMinutes<0)return null;
      seen.add(r.key);
      const batches=Array.isArray(r.sideBatches)?r.sideBatches:[];
      const extra=Number(r.comboExtraMinutes||0),combos=Number(r.comboCount||0);
      if(!Number.isFinite(extra)||extra<0||!Number.isInteger(combos)||combos<0||combos>r.mainQuantity||(!combos&&extra!==0))return null;
      if(batches.some(x=>!Number.isFinite(x.fry)||x.fry<=0||!Number.isFinite(x.finish)||x.finish<0))return null;
      if(Math.abs(batches.reduce((s,x)=>s+x.fry+x.finish,0)+extra-r.sideWorkMinutes)>1e-6)return null;
      const tasks=[];
      for(let i=0;i<r.mainQuantity;i++)tasks.push({kind:'main',cycle:6,extra:i<combos?extra/combos:0});
      for(const x of batches)tasks.push({kind:'side',cycle:x.fry+x.finish,extra:0});
      for(const t of tasks){
        const free=baskets.findIndex(v=>v<=r.atMs);
        const i=free>=0?free:baskets.indexOf(Math.min(...baskets));
        const begin=Math.max(r.atMs,baskets[i]),cycleEnd=begin+t.cycle*MIN;
        // Compute serial main finishing chronologically below, as a later
        // arriving main job can use another basket and be ready sooner.
        baskets[i]=cycleEnd+.5*MIN;
        jobs.push({key:r.key,atMs:r.atMs,basket:i,kind:t.kind,begin,cycleEnd,finish:cycleEnd,extra:t.extra});
      }
    }
    for(const j of jobs.filter(t=>t.kind==='main').sort((a,b)=>a.begin-b.begin)){
      const ready=j.begin+2.5*MIN;
      mainFinish=Math.max(mainFinish,ready)+((mainFinish>=ready?3:3.5)+j.extra)*MIN;
      j.finish=Math.max(j.cycleEnd,mainFinish);
    }
    const remaining=list=>Math.max(0,...list.map(t=>(t.finish-nowMs)/MIN));
    // Do not count a future queued task as presently occupying a basket.
    const active=new Set(jobs.filter(t=>t.begin<=nowMs&&t.cycleEnd>nowMs).map(t=>t.basket));
    return {jobs,remainingMinutes:remaining(jobs),mainRemainingMinutes:remaining(jobs.filter(t=>t.kind==='main')),sideRemainingMinutes:remaining(jobs.filter(t=>t.kind==='side')),activeBaskets:active.size,waitingBaskets:jobs.filter(t=>t.begin>nowMs).length,nextBasketMinutes:Math.max(0,(Math.min(...baskets)-nowMs)/MIN)};
  }
  function calculate({orders=[],nowMs,weights=defaults,thresholds,sourceFresh=false,historyComplete=false}={}){
    if(!Number.isFinite(nowMs))throw new Error('nowMs required');
    const w=normalizeWeights(weights),invalid=[],seen=new Set(),rows=[];
    for(const r of orders){
      if(r?.eligible===false)continue;
      if(!r||r.eligible!==true||typeof r.key!=='string'||!r.key||!Number.isFinite(r.atMs)||r.atMs>nowMs){invalid.push('invalid-order');continue}
      if(seen.has(r.key)){invalid.push('duplicate-order');continue}
      seen.add(r.key);
      if(!Number.isInteger(r.mainQuantity)||r.mainQuantity<0||typeof r.sideWorkMinutes!=='number'||!Number.isFinite(r.sideWorkMinutes)||r.sideWorkMinutes<0||typeof r.paid!=='number'||!Number.isFinite(r.paid)||r.paid<0){invalid.push('incomplete-menu-or-payment');continue}
      rows.push(r);
    }
    const schedule=simulate(rows,nowMs);if(!schedule)invalid.push('incomplete-menu-or-payment');
    const main=schedule?.mainRemainingMinutes??0,side=schedule?.sideRemainingMinutes??0;
    const metrics=Object.fromEntries(windows.map(m=>{
      const list=rows.filter(r=>r.atMs>nowMs-m*MIN),recent=(schedule?.jobs||[]).filter(t=>t.atMs>nowMs-m*MIN);
      const remaining=kind=>Math.max(0,...recent.filter(t=>t.kind===kind).map(t=>(t.finish-nowMs)/MIN));
      return [m,{orders:list.length,main:remaining('main'),mainQuantity:list.reduce((a,r)=>a+r.mainQuantity,0),side:remaining('side'),paid:list.reduce((a,r)=>a+r.paid,0)}];
    }));
    const reasons=[...new Set(invalid)];
    if(!sourceFresh)reasons.push('source-not-fresh');
    if(!historyComplete)reasons.push('history-incomplete');
    for(const m of windows)for(const k of keys)if(w[k]>0&&!(typeof thresholds?.[m]?.[k]==='number'&&Number.isFinite(thresholds[m][k])&&thresholds[m][k]>0))reasons.push('thresholds-not-calibrated');
    if(reasons.length)return {weights:w,metrics,mainRemainingMinutes:main,sideRemainingMinutes:side,schedule,score:null,components:null,alertEligible:false,reasons:[...new Set(reasons)]};
    const components=Object.fromEntries(keys.map(k=>{
      if(!w[k])return [k,0];
      const carry=k==='main'?main:k==='side'?side:0;
      return [k,Math.min(200,Math.max(...windows.map(m=>100*metrics[m][k]/thresholds[m][k]),carry?100*carry/thresholds[15][k]:0))];
    }));
    const score=keys.reduce((a,k)=>a+w[k]*components[k]/100,0);
    return {weights:w,metrics,mainRemainingMinutes:main,sideRemainingMinutes:side,schedule,score,components,alertEligible:score>=100,reasons:[]};
  }
  function estimateCompletion(orders,nowMs){return simulate(orders,nowMs);}
  return {defaults,normalizeWeights,mainCompletion,calculate,estimateCompletion};
}
const ksCongestionEngine=createCongestionEngine();
if(typeof module!=='undefined'&&module.exports)module.exports=ksCongestionEngine;
if(typeof window!=='undefined')window.ksCongestionEngine=ksCongestionEngine;

function createPreviewAdapter(){
 // Seconds before final 30-second per-portion allowance.
 // Same-family batches of up to three portions are a provisional model.
 const rules=[
 [/버팔로|윙봉|윙&스틱|윙스틱|윙콤보/,280],
 [/새우강정|새우튀김/,480],
 [/감자튀김|웨지감자|18cm감자|감자스틱|감자/,270],
 [/고구마치즈스틱|칠리스치즈스틱|칠리치즈스틱|치즈스틱/,150],
 [/치즈츄로스|치즈츄러스|치즈추로스|치즈치로스|츄로스|츄러스/,150],
 [/치즈볼/,390], [/만두/,150], [/김말이/,210], [/소떡소떡/,210]
 ];
 const clean=s=>String(s||'').replace(/\s+/g,'').toLowerCase();
 const family=s=>rules.findIndex(([re])=>re.test(clean(s)));
 // Registered beverage/liquor names need no fryer time; do not change food classification.
 const beverage=s=>/펩시|사이다|콜라|음료|맥주|소주/.test(s)||/^(?:\[주류\]|\[음료\])/.test(s)||/^(?:참이슬(?:후레쉬|후레시|오리지널)?|새로|카스(?:캔|병|라이트)?|테라(?:제로)?|처음처럼|진로|하이트|클라우드|켈리|생수|환타|스프라이트|웰치스|밀키스)(?:$|\(|\[|\d|병|캔|추가|신분증)/.test(s);
 const side=s=>{const i=family(s);return i<0?null:(rules[i][1]+30)/60};
 // Local POS/kiosk receipts use short product names and may expose options as separate lines.
 function classify(items,menuTimes=new Map(),localSource=''){
   const localMain=s=>/^(?:(?:큰|작은)?컵(?:강정)?|콜강정|소|중|대|특대|반반)(?:사이즈)?$/.test(s)||/큰손순살|순살후라이드/.test(s);
   const localOption=s=>/^(?:땅콩(?:넣어주세요oo|빼주세요xx)|해당없음|기본|(?:\(새우\))?(?:순한맛|약간매운맛|중간매운맛|매운맛|간장맛|핫간장맛|허니버터맛|치즈맛|쁘링스맛|디진다매운맛))$/.test(s);
   if(!Array.isArray(items)||!items.length)return {mainQuantity:0,sideWorkMinutes:0,unknown:1};
   let mainQuantity=0,sideWorkMinutes=0,unknown=0,comboCount=0,provisional=0;const sideBatches=[],unmapped=new Map();
   const batches=new Map();
   const add=(s,q)=>{const i=family(localSource&&/치폴레포테이도|치폴레포테이토/.test(s)?'감자튀김':s);if(i<0)return false;const a=batches.get(i)||{count:0,seconds:rules[i][1]};a.count+=q;batches.set(i,a);return true};
   for(const item of items){
     const name=clean(item?.name),qty=Number(item?.quantity);
     if(!name||!Number.isInteger(qty)||qty<1||qty>100){unknown++;continue}
     if(localSource==='pos'&&Number(item.amount)===0&&(localOption(name)||name==='순살후라이드'))continue;
     const kim=/김규원/.test(name)&&/닭강정/.test(name)&&/새우강정/.test(name);
     const main=(/닭강정|빅손순살|순살치킨/.test(name)||(localSource&&localMain(name)))&&!/비조리/.test(name);
     if(kim){mainQuantity+=qty;sideWorkMinutes+=2.5*qty;comboCount+=qty}
     else if(main){mainQuantity+=qty*(/두마리|2마리/.test(name)?2:1);if(/새우강정/.test(name))add('새우강정',qty)}
     else if(!add(name,qty)&&!beverage(name)&&!/랜치소스|시즈닝|소스추가|무추가|치킨무|물티슈|젓가락|공기밥|비조리/.test(name)){
       const original=String(item.name).trim();
       if(name.length>400||original.length>400){unknown++;continue}
       const saved=menuTimes.get(name);
       const minutes=saved&&Number.isFinite(Number(saved.minutes))?Number(saved.minutes):4;
       if(!saved)unmapped.set(name,original);
       if(!saved?.confirmed)provisional+=qty;
       if(minutes>0){const finish=Math.min(.5,minutes/2),fry=minutes-finish;for(let i=0;i<qty;i++)sideBatches.push({fry,finish});sideWorkMinutes+=minutes*qty;}
     }
     for(const opt of Array.isArray(item.options)?item.options:[]){
       const s=clean(opt?.name);if(!s)continue;
       const q=Number(opt?.quantity??1);if(!Number.isInteger(q)||q<1||q>100){unknown++;continue}
       if(/뿌리기|소스추가|치즈마요|소스선택/.test(s))continue;
       const i=family(s);if(i<0)continue;
       if(/새우강정/.test(name)&&/새우강정|새우튀김/.test(s))continue;
       if(!main&&family(name)===i&&!/추가|리뷰|약속|증정|쿠폰/.test(s))continue;
       add(s,q*qty);
     }
   }
   for(const b of batches.values()){
     for(let n=b.count;n>0;n-=3){const fry=b.seconds/60,finish=Math.min(n,3)*.5;sideBatches.push({fry,finish});sideWorkMinutes+=fry+finish;}
   }
   return {mainQuantity,sideWorkMinutes,unknown,sideBatches,comboCount,comboExtraMinutes:comboCount*2.5,provisional,unmapped};
 }
 // Menu detail loss must not suppress the entire ETA for the 90-minute history.
 function classifyForSchedule(items,menuTimes=new Map(),localSource=''){
   const mapped=classify(items,menuTimes,localSource);
   const missing=mapped.unknown||0;
   // Each missing item is modeled conservatively as one standard six-minute main.
   return {...mapped,mainQuantity:mapped.mainQuantity+missing,estimatedMenu:missing};
 }
 return {classify,side,classifyForSchedule};
}

function congestionHealthStatus(h,failed,nowMs){
  if(failed)return '상태 조회 실패';
  if(!h)return '수집기 상태 보고 대기';
  const fresh=(t,max)=>{const age=nowMs-Date.parse(t);return Number.isFinite(age)&&age>=-30000&&age<=max*60000};
  if(!fresh(h.reported_at,12))return '수집기 상태 보고 지연';
  if(h.capture_state!=='ok'||!fresh(h.capture_checked_at,13))return '주문 수집 확인 필요';
  if(h.audit_state!=='ok'||h.fast_error||h.pending_orders==null||!Number.isInteger(Number(h.pending_orders))||Number(h.pending_orders)!==0)return '주문 전송 확인 필요';
  if(h.pos_state==='error'||h.kiosk_state==='error')return 'POS·키오스크 수집 확인 필요';
  return '';
}

(()=>{'use strict';
const E=window.ksCongestionEngine,A=createPreviewAdapter(),$=id=>document.getElementById(id),db=()=>window.__ksRealtimeClient||window.__ksSharedDb;
const header=document.querySelector('body>header>.flex'),host=header?.firstElementChild;
if(!host||!E||$('ksCongestionHeader285'))return;
const labels={orders:'주문 집중도',main:'닭강정 조리 부담',side:'사이드 남은 조리 부담',paid:'주문 금액'};
const thresholds={5:{orders:3,main:12,side:8,paid:59395},10:{orders:5,main:18,side:12,paid:82050},15:{orders:6,main:24,side:16,paid:103550}};
const el=(t,s)=>{const n=document.createElement(t);if(s!=null)n.textContent=s;return n},button=(s,fn)=>{const b=el('button',s);b.type='button';b.onclick=fn;return b};
const style=el('style');style.textContent='#ksCongestionHeader285{display:flex;align-items:center;gap:6px;border:0!important;background:transparent!important;box-shadow:none!important;color:var(--ks-text,#17243b)!important;padding:3px 0!important;min-height:22px!important;font-size:11px!important;max-width:100%}#ksCongestionHeader285[hidden]{display:none!important}.ksCgTrack{width:76px;height:6px;border-radius:8px;background:#d1d5db;overflow:hidden;display:inline-block}.ksCgFill{height:100%;display:block;width:0;background:#16a34a;transition:width .2s,background .2s}#ksCongestionDialog285{width:min(92vw,430px);max-height:82dvh;overflow:auto;padding:16px;border:1px solid var(--ks-line,#ddd);border-radius:14px;background:var(--ks-surface,#fff);color:var(--ks-text,#17243b)}#ksCongestionDialog285::backdrop{background:#0006}.ksCgRow{display:flex;justify-content:space-between;gap:8px;align-items:center;margin:8px 0}.ksCgRow button{min-height:32px!important;font-size:12px!important;padding:5px 8px!important}.ksCgSlider{width:100%;accent-color:#2563eb}.ksCgNote{font-size:11px;line-height:1.5;color:var(--ks-muted,#64748b)}.ksCgGrid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center;font-size:12px}.ksCgGrid>div{border:1px solid var(--ks-line,#ddd);border-radius:7px;padding:7px 3px}#ksCongestionDialog285 [hidden]{display:none!important}';style.textContent+='#ksCongestionDialog285 .ksCgEta{display:grid;justify-items:center;gap:5px;padding:14px 8px;margin:8px 0 10px;border-radius:10px;background:var(--ks-soft,#f1f5f9);text-align:center}#ksCongestionDialog285 .ksCgEta>span{font-size:14px;font-weight:650}#ksCongestionDialog285 .ksCgEtaValue{font-size:36px;line-height:1.15;letter-spacing:-1px;font-variant-numeric:tabular-nums}#ksCongestionDialog285 .ksCgEta small{font-size:11px;color:var(--ks-muted,#64748b)}#ksCongestionDialog285 .ksCgGrid{gap:4px;font-size:11px}#ksCongestionDialog285 .ksCgGrid>div{min-width:0;padding:5px 2px;line-height:1.25}#ksCongestionDialog285 .ksCgGrid p{font-size:11px;margin:3px 0!important;line-height:1.25}#ksCongestionDialog285 .ksCgGrid small{font-size:9px;white-space:nowrap;letter-spacing:-.35px}#ksCongestionDialog285 .ksCgRecap,#ksCongestionDialog285 .ksCgNote{font-size:11px;margin:7px 0;text-align:center;line-height:1.4}#ksCongestionDialog285>section:not(.ksCgEta){border-top:1px solid var(--ks-line,#ddd);margin-top:10px;padding-top:8px}';style.textContent+=`#ksCongestionDialog285 button{background:transparent!important;color:var(--ks-text,#17243b)!important;border:0!important;box-shadow:none!important;min-width:0!important;width:auto!important;white-space:nowrap!important;border-radius:7px!important;padding:7px 10px!important;cursor:pointer}#ksCongestionDialog285 button:hover,#ksCongestionDialog285 button:active{background:var(--ks-soft,#eef2f7)!important}#ksCongestionDialog285 button:focus-visible{outline:2px solid var(--ks-blue,#2563eb);outline-offset:2px}#ksCongestionDialog285 button:disabled{opacity:.45;cursor:default}#ksCongestionDialog285 .ksCgHead>strong{flex:1;min-width:0}#ksCongestionDialog285 .ksCgMenuRow{display:grid;gap:6px;padding:9px 0;border-bottom:1px solid var(--ks-line,#e5e7eb);min-width:0}#ksCongestionDialog285 .ksCgMenuName{min-width:0;overflow-wrap:anywhere;word-break:keep-all;font-size:13px;font-weight:650}#ksCongestionDialog285 .ksCgMenuControls{display:flex;align-items:center;gap:7px;min-width:0}#ksCongestionDialog285 .ksCgMenuState{flex:1;min-width:0;font-size:11px;color:var(--ks-muted,#64748b)}#ksCongestionDialog285 .ksCgMenuState.is-confirmed{color:#15803d}#ksCongestionDialog285 .ksCgMenuControls input{width:70px!important;min-width:0!important;max-width:80px!important;flex:0 1 70px!important;box-sizing:border-box}#ksCongestionDialog285 .ksCgMenuControls>span:not(.ksCgMenuState),#ksCongestionDialog285 .ksCgMenuControls>button{flex:none}#ksCongestionDialog285{box-sizing:border-box;max-width:calc(100vw - 24px)}`;style.textContent+=`
#ksCongestionDialog285 .ksCgEditorRow1222{display:grid!important;grid-template-columns:minmax(0,1fr) 74px!important;align-items:center!important;gap:10px!important;width:100%!important;min-width:0!important;max-width:100%!important;padding:5px 0!important;margin:0!important;border-bottom:1px solid var(--ks-line,#e5e7eb);box-sizing:border-box}
#ksCongestionDialog285 .ksCgEditorRow1222:last-child{border-bottom:0}
#ksCongestionDialog285 .ksCgEditorLeft1222{display:flex!important;flex-direction:column!important;min-width:0!important;gap:0!important}
#ksCongestionDialog285 .ksCgEditorName1222{font-size:13px!important;font-weight:650;line-height:1.35;white-space:normal!important;word-break:keep-all;overflow-wrap:anywhere;min-width:0}
#ksCongestionDialog285 .ksCgEditorMeta1222{display:flex!important;align-items:center!important;gap:8px!important;min-width:0!important;flex-wrap:wrap}
#ksCongestionDialog285 .ksCgEditorState1222{font-size:11px!important;color:#a16207;white-space:nowrap}
#ksCongestionDialog285 .ksCgEditorState1222.is-confirmed{color:#15803d}
#ksCongestionDialog285 .ksCgEditorSave1222{align-items:center!important;justify-content:center!important;flex:none!important;cursor:pointer;line-height:1.2!important;text-decoration:none}
#ksCongestionDialog285 .ksCgEditorSave1222:hover,#ksCongestionDialog285 .ksCgEditorSave1222:active{text-decoration:underline}
#ksCongestionDialog285 .ksCgEditorSave1222:disabled{opacity:.45!important}
#ksCongestionDialog285 .ksCgEditorTime1222{display:grid!important;grid-template-columns:minmax(0,1fr) 14px!important;align-items:center!important;gap:4px!important;width:74px!important;min-width:0!important;max-width:100%!important}
#ksCongestionDialog285 .ksCgEditorTime1222>span{font-size:12px!important;white-space:nowrap;color:var(--ks-muted,#64748b)}
#ksCongestionDialog285 .ksCgEditorTime1222>input.ksCgEditorInput1222{display:block!important;width:100%!important;min-width:0!important;max-width:100%!important;height:36px!important;min-height:36px!important;padding:4px 1px!important;margin:0!important;box-sizing:border-box!important;border:0!important;border-bottom:1px solid var(--ks-line,#cbd5e1)!important;border-radius:0!important;background:transparent!important;box-shadow:none!important;text-align:center!important;font-size:16px!important;font-variant-numeric:tabular-nums;color:var(--ks-text,#17243b)!important}
`;document.head.append(style);
const b=button('',()=>{if(!owner)return;if(!d.open){settings.hidden=true;settingsButton.setAttribute('aria-expanded','false');d.showModal()}render();requestRefresh()});b.id='ksCongestionHeader285';b.hidden=true;b.setAttribute('aria-label','매장 혼잡도 상세 (시범)');
const title=el('span','혼잡도'),track=el('span'),fill=el('span'),scoreText=el('span','조회 대기');track.className='ksCgTrack';fill.className='ksCgFill';track.append(fill);b.append(title,track,scoreText);host.append(b);
const d=el('dialog');d.id='ksCongestionDialog285';document.body.append(d);
const head=el('div');head.className='ksCgRow';const settingsButton=button('',()=>{settings.hidden=!settings.hidden;settingsButton.setAttribute('aria-expanded',String(!settings.hidden))});settingsButton.title='설정';settingsButton.setAttribute('aria-label','혼잡도 설정');settingsButton.setAttribute('aria-expanded','false');settingsButton.innerHTML='<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M10 2h4l.5 2.5 2 .8 2.1-1.4 2.5 2.5-1.4 2.1.8 2 2.5.5v3l-2.5.5-.8 2 1.4 2.1-2.5 2.5-2.1-1.4-2 .8-.5 2.5h-4l-.5-2.5-2-.8-2.1 1.4-2.5-2.5 1.4-2.1-.8-2L2 14v-4l2.5-.5.8-2L3.9 5.4l2.5-2.5 2.1 1.4 2-.8z"/></svg>';head.classList.add('ksCgHead');head.append(el('strong','매장 혼잡도 · 시범'),settingsButton,button('닫기',()=>d.close()));d.append(head);
const msg=el('p'),details=el('div'),grid=el('div'),settings=el('section'),note=el('p');
msg.className=note.className='ksCgNote';grid.className='ksCgGrid';settings.hidden=true;
const eta=el('section'),etaValue=el('strong','—'),etaSub=el('small','수집된 주문 기준 · 추정'),recap=el('p');
eta.className='ksCgEta';etaValue.className='ksCgEtaValue';recap.className='ksCgRecap';
eta.append(el('span','조리완료 예상시간'),etaValue,etaSub);
const menuSection=el('details'),menuSummary=el('summary','미분류 메뉴 조리시간'),menuList=el('div'),menuStatus=el('p');
menuStatus.className='ksCgNote';
menuSection.append(menuSummary,menuStatus,menuList);
d.append(eta,grid,recap,msg,menuSection,settings);settings.append(details,note);
const inputs={},vals={};
for(const k of Object.keys(labels)){const row=el('div');row.className='ksCgRow';const l=el('label',labels[k]),v=el('strong'),x=el('input');x.type='range';x.min='0';x.max='100';x.step='1';x.className='ksCgSlider';x.id='ksCgWeight-'+k;l.htmlFor=x.id;row.append(l,v);settings.append(row,x);inputs[k]=x;vals[k]=v;x.oninput=()=>{const next={...weights,[k]:Number(x.value)};if(!Object.values(next).some(Boolean))return render();weights=next;save();saveState.textContent='변경됨 · 가중치 저장을 누르면 모든 기기에 적용';render()};}
let alertThreshold=75;
const alertRow=el('div');alertRow.className='ksCgRow';const alertLabel=el('label','혼잡 알림 기준'),alertValue=el('strong','75%'),alertSlider=el('input');alertSlider.type='range';alertSlider.min='60';alertSlider.max='95';alertSlider.step='5';alertSlider.value='75';alertSlider.id='ksCgAlertThreshold';alertSlider.className='ksCgSlider';alertLabel.htmlFor=alertSlider.id;alertRow.append(alertLabel,alertValue);settings.append(alertRow,alertSlider,el('p','기준 이상 2분 지속 또는 조리 예상 15분 이상 지속 · 100% 또는 20분 이상은 다음 서버 확인 때 긴급 알림. 야간 포함.'));alertSlider.oninput=()=>{alertThreshold=Number(alertSlider.value);alertValue.textContent=alertThreshold+'%';saveState.textContent='변경됨 · 설정 저장을 누르면 모든 기기에 적용';};
const saveState=el('p','서버 설정 확인 중');saveState.className='ksCgNote';const saveBtn=button('설정 저장',()=>void saveServer());settings.append(button('추천값 초기화',()=>{weights={...E.defaults};alertThreshold=75;alertSlider.value='75';alertValue.textContent='75%';save();render();void saveServer()}),saveBtn,saveState);
note.textContent='실제 수집 주문만 반영 · 5/10/15분 중 최대 집중도 · 바구니 3개 동시 조리, 바구니 재사용 30초 · 닭강정 첫 6분, 추가 계량·포장 3분 · 치즈스틱·츄로스·만두 3분, 감자 5분, 버팔로 5분10초, 치즈볼 7분, 새우·김규원 세트 8분30초 (준비·계량·포장 여유 포함) · 김말이·소떡 및 동시 조리 용량은 임시 추정 · 주문/금액 기준은 12/3~15 주문서 95백분위 · 조리 기준은 임시값 · 배달·키오스크·POS·전화배달 수집 주문 포함, 미수집 주문 제외 가능 · 자동 푸시 미연결 · 가중치 저장 후 다른 기기 새로고침';
let channel=null,connected=false,refreshTimer=null,refreshPending=false,owner='',epoch=0,busy=false,weights={...E.defaults},data=null,err='조회 대기',bound=false,prefsBusy=false,prefsReady=false;
let collectorHealth=null,healthFailed=false,healthBusy=false,healthLastAttempt=0;
let menuRecords=new Map(),menuListSignature='',menuSaving=false;const menuTable='ks_congestion_menu_times_v1';
const key=r=>JSON.stringify([r.channel,r.order_id,Date.parse(r.ordered_at)]);
const storeKey=()=> 'ks-congestion-preview-v1:'+owner;
function save(){if(!owner)return;try{localStorage.setItem(storeKey(),JSON.stringify(weights))}catch{}}
function restore(){try{const w=JSON.parse(localStorage.getItem(storeKey())||'null');if(w){E.normalizeWeights(w);return Object.fromEntries(Object.keys(labels).map(k=>[k,Number(w[k]??E.defaults[k])]))}}catch{}return {...E.defaults}}
const format=n=>Math.round(n).toLocaleString('ko-KR');
async function loadServer(){const u=owner,n=epoch;prefsReady=false;saveBtn.disabled=true;[...Object.values(inputs),alertSlider].forEach(x=>x.disabled=true);try{const r=await db().from('ks_congestion_weights_v1').select('orders_weight,main_weight,side_weight,paid_weight,alert_threshold').eq('owner_id',u).maybeSingle();if(n!==epoch||u!==owner)return;if(r.error)throw r.error;weights=r.data?Object.fromEntries(Object.keys(labels).map(k=>[k,Number(r.data[k+'_weight'])])):{...E.defaults};E.normalizeWeights(weights);alertThreshold=Number(r.data?.alert_threshold??75);alertSlider.value=String(alertThreshold);alertValue.textContent=alertThreshold+'%';save();prefsReady=true;saveState.textContent='서버 기준 가중치 · 모든 기기 공통';}catch{if(n===epoch)saveState.textContent='서버 설정 조회 실패 · 이 기기의 참고값만 표시';}finally{if(n===epoch){saveBtn.disabled=!prefsReady;[...Object.values(inputs),alertSlider].forEach(x=>x.disabled=!prefsReady);render()}}}
async function saveServer(){if(!owner||!prefsReady||prefsBusy)return;const u=owner,n=epoch,w={...weights},threshold=alertThreshold;prefsBusy=true;saveBtn.disabled=true;[...Object.values(inputs),alertSlider].forEach(x=>x.disabled=true);saveState.textContent='서버 저장 중';try{const payload={owner_id:u,updated_at:new Date().toISOString(),alert_threshold:threshold,...Object.fromEntries(Object.entries(w).map(([k,v])=>[k+'_weight',v]))};const r=await db().from('ks_congestion_weights_v1').upsert(payload,{onConflict:'owner_id'}).select('orders_weight,main_weight,side_weight,paid_weight,alert_threshold').single();if(n!==epoch||u!==owner)return;if(r.error||Number(r.data?.alert_threshold)!==threshold||Object.keys(w).some(k=>r.data?.[k+'_weight']!==w[k]))throw Error('저장 확인 실패');saveState.textContent='서버 저장 확인 · 다른 기기는 새로고침 시 반영';}catch{if(n===epoch)saveState.textContent='서버 저장 실패 · 다시 저장해 주세요';}finally{prefsBusy=false;if(n===epoch){saveBtn.disabled=false;[...Object.values(inputs),alertSlider].forEach(x=>x.disabled=false)}}}
function renderMenuList(){
 const all=[...menuRecords.values()].sort((a,b)=>Number(a.confirmed)-Number(b.confirmed)||a.menu_name.localeCompare(b.menu_name,'ko'));
 const pending=all.filter(x=>!x.confirmed).length;
 menuSummary.textContent='미분류 메뉴 조리시간 · 확인 '+pending+'건 / 전체 '+all.length+'건';
 const signature=JSON.stringify(all);
 if(signature===menuListSignature)return;
 menuListSignature=signature;menuList.replaceChildren();
 if(!all.length){menuList.append(el('p','저장된 메뉴 없음'));return}
 for(const r of all){
   const row=el('div');row.className='ksCgEditorRow1222';
   const label=el('div',r.menu_name);label.className='ksCgEditorName1222';
   const input=el('input');input.type='text';input.inputMode='decimal';input.autocomplete='off';input.className='ksCgEditorInput1222';input.value=String(r.minutes);input.setAttribute('aria-label',r.menu_name+' 조리시간(분)');
   const save=button('저장',async()=>{
     if(menuSaving||!owner)return;
     const raw=input.value.trim().replace(',','.');const v=Number(raw);if(!/^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw)||!Number.isFinite(v)||v<0||v>120||Math.abs(v*100-Math.round(v*100))>1e-6){menuStatus.textContent='0~120분 (소수점 두 자리까지) 입력해 주세요';return}
     const u=owner,n=epoch;menuSaving=true;save.disabled=true;menuStatus.textContent='저장 중';
     try{
       const res=await db().from(menuTable).update({minutes:v,confirmed:true}).eq('owner_id',u).eq('menu_key',r.menu_key).select('menu_key,menu_name,minutes,confirmed,first_seen_at').single();
       if(n!==epoch)return;if(res.error||!res.data||Number(res.data.minutes)!==v||!res.data.confirmed)throw Error('저장 확인 실패');
       menuRecords.set(r.menu_key,res.data);menuStatus.textContent='저장 완료 · 예상시간 재계산';renderMenuList();requestRefresh();
     }catch{if(n===epoch)menuStatus.textContent='저장 실패 · 다시 시도해 주세요'}
     finally{menuSaving=false;save.disabled=false}
   });
   const left=el('div');left.className='ksCgEditorLeft1222';
   const meta=el('div');meta.className='ksCgEditorMeta1222';
   const status=el('span',r.confirmed?'수정 완료':'임시');status.className='ksCgEditorState1222';if(r.confirmed)status.classList.add('is-confirmed');
   save.className='ksCgEditorSave1222';save.setAttribute('aria-label',r.menu_name+' 조리시간 저장');
   for(const [prop,value] of Object.entries({display:'inline-flex',visibility:'visible',color:'#2563eb',background:'transparent',border:'0', 'box-shadow':'none', 'border-radius':'0',width:'auto','min-width':'40px','min-height':'32px',padding:'0 4px',margin:'0','font-size':'13px','font-weight':'650','white-space':'nowrap'}))save.style.setProperty(prop,value,'important');
   meta.append(status,save);left.append(label,meta);
   const time=el('div');time.className='ksCgEditorTime1222';time.append(input,el('span','분'));
   input.addEventListener('keydown',ev=>{if(ev.key==='Enter'){ev.preventDefault();save.click()}});
   row.append(left,time);menuList.append(row);
 }
}
function render(){
 const norm=E.normalizeWeights(weights);for(const k of Object.keys(labels)){inputs[k].value=String(weights[k]);vals[k].textContent=norm[k].toFixed(0)+'%'}
 const now=Date.now();
 const reason=!connected?'실시간 주문 연결 확인 필요':!data?err:congestionHealthStatus(collectorHealth,healthFailed,now);
 const fresh=!!data&&connected&&!reason;
 let result=null;if(data){result=E.calculate({orders:data.rows,nowMs:now,weights,thresholds,sourceFresh:fresh,historyComplete:true})}
 const score=result?.score;const color=score==null?'#94a3b8':score>=100?'#dc2626':score>=75?'#f97316':score>=50?'#eab308':'#16a34a';
 fill.style.background=color;fill.style.width=score==null?'0%':Math.min(100,score)+'%';scoreText.textContent=score==null?'확인 필요':Math.round(score)+'%';scoreText.style.color=color;scoreText.title=score==null?(reason||'주문 항목 정보 확인 필요'):'수집된 주문 기준 · 추정';
 const estimate=fresh?result?.schedule:null;
 const unfinishedKeys=new Set((estimate?.jobs||[]).filter(j=>j.finish>now).map(j=>j.key));
 const missingActive=(data?.rows||[]).filter(r=>r.estimatedMenu>0&&unfinishedKeys.has(r.key)).length;
 const provisionalActive=(data?.rows||[]).filter(r=>r.provisional>0&&unfinishedKeys.has(r.key)).reduce((n,r)=>n+r.provisional,0);
 const minutes=estimate?Math.ceil(estimate.remainingMinutes):null;
 etaValue.textContent=minutes==null?'확인 필요':minutes===0?'0분':minutes+'분 남음';
 etaValue.style.color=minutes==null?'#64748b':minutes>=15?'#dc2626':minutes>=8?'#b45309':'#15803d';
 etaSub.textContent=minutes==null?(reason||'주문 항목 정보 확인 필요'):minutes===0?'조리 대기 주문 없음 · 수집 주문 기준 추정':(missingActive?'메뉴 정보 누락 '+missingActive+'건 · 닭강정 기준 임시 추정':provisionalActive?'미분류 메뉴 '+provisionalActive+'개 · 임시 조리시간 포함':'바구니 3개 · 교체 30초 · 실제 완료 미확인');
 const clock=t=>new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
 msg.textContent=data?(data.latestOrderAt?'최근 주문 '+clock(data.latestOrderAt):'최근 주문 없음')+' · '+(fresh?'수집 정상':reason||'확인 필요'):err;
 recap.textContent=result?.schedule?'바구니 '+result.schedule.activeBaskets+'/3개 조리 중 · 투입 대기 '+result.schedule.waitingBaskets+'개 · 사이드 남은 '+result.schedule.sideRemainingMinutes.toFixed(1)+'분':'';
 
 details.replaceChildren();grid.replaceChildren();
 if(result){for(const k of Object.keys(labels)){const r=el('div');r.className='ksCgRow';const n=el('span',labels[k]);const v=el('strong',result.components?Math.round(result.components[k])+'점':'—');r.append(n,v);details.append(r)}
 for(const m of [5,10,15]){const v=result.metrics[m],cell=el('div');cell.append(el('strong',m+'분'),el('p',v.orders+'건'),el('p',format(v.paid)+'원'),el('small','닭 '+v.mainQuantity+'개 · 사이드 잔여 '+v.side.toFixed(1)+'분'));grid.append(cell)}
 }
}
async function session(s){
 const uid=s?.user?.id||'',n=++epoch;stopChannel();owner='';b.hidden=true;data=null;collectorHealth=null;healthFailed=false;healthLastAttempt=0;healthBusy=false;menuRecords=new Map();menuListSignature='';menuStatus.textContent='';renderMenuList();if(d.open)d.close();if(!uid)return;
 try{const r=await db().rpc('store_owner_id');if(n!==epoch||r.error||r.data!==uid)return;owner=uid;weights=restore();b.hidden=false;err='조회 대기';render();void loadServer();startChannel();requestRefresh();void refreshHealth(true)}catch{}
}
function stopChannel(){
 connected=false;window.dispatchEvent(new CustomEvent('ks-order-stream-v14291',{detail:{connected:false}}));refreshPending=false;clearTimeout(refreshTimer);refreshTimer=null;
 const old=channel;channel=null;if(old)void db().removeChannel(old);
}
function requestRefresh(){
 if(!owner)return;
 refreshPending=true;
 if(busy||document.hidden||refreshTimer)return;
 refreshTimer=setTimeout(()=>{refreshTimer=null;void refresh()},900);
}
function startChannel(){
 if(!owner||channel||document.hidden)return;
 const u=owner,n=epoch;
 const ch=db().channel('ks-congestion-orders-'+u+'-'+n);channel=ch;
 const event=p=>{if(n!==epoch||channel!==ch||p.new?.owner_id!==u)return;const t=Date.parse(p.new?.ordered_at);if((Number.isFinite(t)&&t>=Date.now()-90*60000)||p.table==='walkin_orders_v110'||p.table==='phone_delivery_orders_v14101')requestRefresh();if(Number.isFinite(t)&&new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'})===new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}))window.dispatchEvent(new CustomEvent('ks-order-stream-v14291',{detail:{owner:u,table:p.table,changed:true}}))};
 for(const [table,type] of [['printer_orders_v14','INSERT'],['printer_orders_v14','UPDATE'],['printer_adjustments_v16','INSERT'],['walkin_orders_v110','INSERT'],['walkin_orders_v110','UPDATE'],['phone_delivery_orders_v14101','INSERT'],['phone_delivery_orders_v14101','UPDATE']]){
   ch.on('postgres_changes',{event:type,schema:'public',table,filter:'owner_id=eq.'+u},event);
 }
 ch.subscribe(status=>{if(n!==epoch||channel!==ch)return;connected=status==='SUBSCRIBED';window.dispatchEvent(new CustomEvent('ks-order-stream-v14291',{detail:{owner:u,connected}}));if(connected)requestRefresh();else render()});
}
// The independent collector reports even when no new order arrives.
 // Poll only its single owner-scoped health row, not the 90-minute order history.
async function refreshHealth(force=false){
 if(!owner||document.hidden||healthBusy||(!force&&Date.now()-healthLastAttempt<60000))return;
 const u=owner,n=epoch;healthBusy=true;healthLastAttempt=Date.now();
 const previous=congestionHealthStatus(collectorHealth,healthFailed,Date.now());
 try{
   const r=await db().from('ks_order_collector_health_v1').select('reported_at,capture_checked_at,capture_state,audit_state,pending_orders,fast_error,pos_state,kiosk_state').eq('owner_id',u).maybeSingle();
   if(n!==epoch||u!==owner)return;
   if(r.error)throw r.error;
   collectorHealth=r.data;healthFailed=false;
 }catch{if(n===epoch&&u===owner)healthFailed=true;}
 finally{
   if(n===epoch&&u===owner){
     healthBusy=false;
     if(!congestionHealthStatus(collectorHealth,healthFailed,Date.now())&&(previous||!data))requestRefresh();
     render();
   }
 }
}
async function refresh(){
 if(!owner||busy||document.hidden||!refreshPending)return;
 const u=owner,n=epoch;busy=true;refreshPending=false;
 try{
 const from=new Date(Date.now()-90*60000).toISOString();
 const [raw,edits,menuRes,walkin,phone]=await Promise.all([
 db().from('printer_orders_v14').select('channel,order_id,ordered_at,kind,gross,paid,discount,items,received_at').eq('owner_id',u).gte('ordered_at',from).order('ordered_at').limit(500),
 db().from('printer_adjustments_v16').select('channel,order_id,ordered_at,action,id,gross,discount').eq('owner_id',u).gte('ordered_at',from).order('id').limit(500),
 db().from(menuTable).select('menu_key,menu_name,minutes,confirmed,first_seen_at').eq('owner_id',u).limit(1000).then(r=>r,()=>({error:true})),
 db().from('walkin_orders_v110').select('source,order_id,ordered_at,state,sale,items').eq('owner_id',u).gte('ordered_at',from).order('ordered_at').limit(500),
 db().from('phone_delivery_orders_v14101').select('id,ordered_at,state,sale,delivery_fee,items').eq('owner_id',u).gte('ordered_at',from).order('ordered_at').limit(500)
 ]);
 if(n!==epoch)return;if(raw.error||edits.error||walkin.error||phone.error)throw Error('주문 조회 실패');
 if([raw,edits,walkin,phone].some(r=>r.data.length>=500))throw Error('조회 한도 초과');
 if(!menuRes.error&&menuRes.data.length<1000){menuRecords=new Map(menuRes.data.map(r=>[r.menu_key,r]));menuStatus.textContent='미등록 메뉴는 4분으로 임시 계산 · 0분 입력도 가능';}
 else menuStatus.textContent='메뉴 목록 조회 실패 또는 한도 초과 · 기존값 및 임시 4분으로 계산';
 const latest=new Map(edits.data.map(r=>[key(r),r])),rows=[],newMenus=new Map();let unknown=0,provisional=0;
 // Match live sales' separation of delivery, POS/kiosk and manually entered phone orders.
 const localRows=[
   ...walkin.data.filter(r=>r.state==='active'&&['pos','kiosk'].includes(r.source)).map(r=>({...r,channel:r.source,localSource:r.source,paid:Number(r.sale)})),
   ...phone.data.filter(r=>r.state==='active').map(r=>({...r,channel:'phone',localSource:'phone',order_id:'PHONE:'+r.id,paid:Number(r.sale)}))
 ];
 const canonical=new Map();
 for(const r of raw.data)canonical.set(key(r),r);
 for(const r of localRows)canonical.set(key(r),r);
 for(const r of canonical.values()){const x=r.localSource?null:latest.get(key(r));if(['cancel','exclude'].includes(x?.action)||/재조리/.test(String(r.kind||'')+' '+String(r.order_id||'')))continue;
 const mapped=A.classifyForSchedule(r.items,menuRecords,r.localSource||'');unknown+=mapped.unknown;provisional+=mapped.provisional||0;for(const [k,v] of mapped.unmapped||[])newMenus.set(k,v);const amount=x&&x.action!=='restore'&&x.gross!=null?Number(x.gross)-Number(x.discount||0):r.paid==null?Number(r.gross)-Number(r.discount||0):Number(r.paid);
 rows.push({key:key(r),atMs:Date.parse(r.ordered_at),eligible:true,mainQuantity:mapped.mainQuantity,sideWorkMinutes:mapped.sideWorkMinutes,sideBatches:mapped.sideBatches||[],comboCount:mapped.comboCount||0,comboExtraMinutes:mapped.comboExtraMinutes||0,estimatedMenu:mapped.estimatedMenu||0,provisional:mapped.provisional||0,paid:Math.max(0,amount)});
 }
 const latestOrderAt=rows.reduce((m,r)=>Math.max(m,r.atMs),0);
 const signature=JSON.stringify(rows);
 const at=data?.signature===signature?data.at:Date.now();
 data={rows,unknown,provisional,at,signature,latestOrderAt};err='참고용 · 실조리 완료정보 미연동';
 if(newMenus.size){
   try{
     const payload=[...newMenus].map(([menu_key,menu_name])=>({owner_id:u,menu_key,menu_name}));
     const write=await db().from(menuTable).upsert(payload,{onConflict:'owner_id,menu_key',ignoreDuplicates:true});
     if(n!==epoch)return;if(write.error)throw write.error;
     const read=await db().from(menuTable).select('menu_key,menu_name,minutes,confirmed,first_seen_at').eq('owner_id',u).in('menu_key',[...newMenus.keys()]);
     if(n!==epoch)return;if(read.error)throw read.error;
     for(const r of read.data)menuRecords.set(r.menu_key,r);
     if(read.data.some(r=>r.confirmed||Number(r.minutes)!==4))requestRefresh();
   }catch{if(n===epoch)menuStatus.textContent='미분류 목록 저장 실패 · 계산은 임시 4분으로 계속'}
 }
 if(n===epoch)renderMenuList();
 }catch(e){if(n===epoch){data=null;err='혼잡도 조회 실패'}}finally{busy=false;if(n===epoch)render();if(refreshPending)requestRefresh()}
}
function bind(){if(bound||!db()?.auth)return;bound=true;db().auth.onAuthStateChange((event,s)=>{if(event==='TOKEN_REFRESHED'&&s?.user?.id===owner)return;setTimeout(()=>session(s),0)});db().auth.getSession().then(r=>session(r.data?.session)).catch(()=>{})}
window.addEventListener('ks-sales-changed',()=>requestRefresh());window.addEventListener('load',bind);bind();document.addEventListener('visibilitychange',()=>{if(document.hidden){stopChannel()}else{startChannel();requestRefresh();void refreshHealth(true);render()}});setInterval(()=>{bind();if(!document.hidden&&owner){void refreshHealth();render()}},15000);$('logout')?.addEventListener('click',()=>{stopChannel();owner='';epoch++;data=null;collectorHealth=null;healthFailed=false;healthBusy=false;healthLastAttempt=0;menuRecords=new Map();menuListSignature='';renderMenuList();b.hidden=true;if(d.open)d.close()});
})();