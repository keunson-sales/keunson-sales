'use strict';
const KS_STORE_ADS_KEY='ks_store_ads_config_v205', KS_STORE_ADS_STATE='ks_store_ads_state_v205';
const KS_AD_INTERVAL=600000;
const KS_AD_ROUTE='ks_ad_recovery_route_v263';
function ksAdTabFault(e){const s=String(e?.message||e||'');return !/제한|로그인|인증|권한|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests|NOTICE_REQUIRES_REVIEW|NOTICE_CLOSE_UNVERIFIED|NOTICE_AMBIGUOUS|MULTIPLE_STORES|AMBIGUOUS|DATE_ROLLOVER/i.test(s)&&/AD_SUMMARY_NOT_READY|PREPARED_AD_SUMMARY_NOT_READY|BACKGROUND_PAGE_NOT_READY|PREPARED_TAB_UNAVAILABLE|ORDER_BACKGROUND_TAB_ACTIVATED|BACKGROUND_WINDOW_NOT_MINIMIZED|DATE_PRESET_NOT_READY|DATE_APPLY_NOT_READY|TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED|No tab with id|Tab was closed|Frame was removed|AD_MENU_UNVERIFIED|PAGE_LOADING|ORDINARY_NOTICE_STUCK|AD_SCRIPT_NO_RESPONSE/i.test(s);}
async function ksAdAcquire(dash,firstOfDay,route){
 if(route==='window')return pcWindow(KS_CP_AD_URL230);
 return pcOrderTab(dash,KS_CP_AD_URL230);
}
const ksAdKstDay=(ms=Date.now())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
function ksAdFirstOfDay(state,now=Date.now()){const prev=Date.parse(state?.observed_at||'');return !Number.isFinite(prev)||ksAdKstDay(prev)!==ksAdKstDay(now);}
function ksAdAssertDay(day,now=Date.now()){if(ksAdKstDay(now)!==day)throw Error('DATE_ROLLOVER');}
function ksAdRecoverable(error){const s=String(error);if(/제한|로그인|인증|권한|접근\s*거부|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests/i.test(s))return false;return ksAdTabFault(s)||ksTransientRead(s)||/DEVICE_|DATE_ROLLOVER|TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED|DATE_PRESET_NOT_READY|DATE_APPLY_NOT_READY/.test(s);}
const ksDelay=ms=>new Promise(r=>setTimeout(r,ms));
function ksPortalScreen(readText=true){const t=document.body?.innerText||'';return {ok:document.readyState==='complete'&&!document.querySelector('input[type=password]')&&!/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname)&&!/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t),text:readText?t:undefined};}
async function ksAdPage(tab,func,args=[]){await pcWindowGuard(tab);const result=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func,args});if(result?.length!==1||result[0].result===undefined)throw Error('AD_SCRIPT_NO_RESPONSE');return result[0].result;}
async function ksPortalPreflight(url){const origin=new URL(url).origin;for(const t of await chrome.tabs.query({url:origin+'/*'})){const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksPortalScreen,args:[false]});if(r?.[0]?.result?.ok!==true)throw Error('접근 제한 또는 로그인/로딩 상태 확인 필요');}}
function ksAdPortalState(){const t=document.body?.innerText||'';if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))return 'PORTAL_RESTRICTED';if(document.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname))return 'LOGIN_REQUIRED';if(document.readyState==='loading'||!document.body||!t.trim())return 'PAGE_LOADING';return 'READY';}
async function ksReadState264(t){
 if(t.discarded)return 'PAGE_LOADING';
 let timeout;try{
  const r=await Promise.race([chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksAdPortalState}),new Promise(resolve=>{timeout=setTimeout(()=>resolve(null),2500);})]);
  const state=r?.[0]?.result;return state==='PORTAL_RESTRICTED'||state==='LOGIN_REQUIRED'?state:(t.status==='loading'?'PAGE_LOADING':state||'PAGE_LOADING');
 }catch{return 'PAGE_LOADING';}finally{clearTimeout(timeout);}
}
async function ksAdPreflight(url,delay=ksDelay){
 const origin=new URL(url).origin;
 for(let pass=0;pass<2;pass++){
  let pending=[];
  for(let n=0;n<4;n++){
   pending=[];
   const candidates=await chrome.tabs.query({url:origin+'/*'});
   for(const {t,state} of await Promise.all(candidates.map(async t=>({t,state:await ksReadState264(t)})))){
    if(state==='PORTAL_RESTRICTED')throw Error('PORTAL_RESTRICTED · 실제 접근 제한 표시 · 직접 정상화 확인 필요');
    if(state==='LOGIN_REQUIRED')throw Error('LOGIN_REQUIRED · 로그인 화면이 열린 쿠팡 탭 확인 필요');
    if(state!=='READY')pending.push(t);
   }
   if(!pending.length)break;
   if(n<3)await delay(750);
  }
  const owned=await ksReadRecords264();
  let removed=0;
  // Serialized jobs: any tracked read at preflight is stale. Never close a user
  // tab or an explicit restriction/login screen.
  for(const r of Object.values(owned)){
   const t=await chrome.tabs.get(r.id).catch(()=>null);
   if(!t){await ksReadForget264(r.id);continue;}
   if(ksReadPath264(t.url)){
    const state=await ksReadState264(t);
    if(state==='PORTAL_RESTRICTED'||state==='LOGIN_REQUIRED')throw Error(state);
   }
   if(await ksReadClose264(r))removed++;
  }
  if(removed&&pass===0)continue;
  if(pending.length)throw Error('PAGE_LOADING · USER_OR_UNKNOWN_TAB_LOADING · 사용자 또는 소유권 미확인 쿠팡 탭 확인 필요');
  return;
 }
}



async function ksPollScreen(tab,fn,args,accept,{timeout=9000,interval=500,describe}={}){const until=Date.now()+timeout;let last;do{last=await ksAdPage(tab,fn,args);if(accept(last))return last;await ksDelay(interval);}while(Date.now()<until);throw Error(describe?describe(last):'광고 화면 데이터 확인 실패');}

/* V2.0.34: verified WUJIE-APP open Shadow DOM; normal portal controls only. */
'use strict';
const KS_CP_AD_URL230='https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F%3FsourceType%3Dmp_left_navigation_bar';
function ksCpControl230(action,day){
 const norm=s=>String(s||'').replace(/[\s\u200b\ufeff]+/g,' ').trim();
 const shown=e=>!!e&&e.getClientRects().length>0&&e.ownerDocument.defaultView.getComputedStyle(e).visibility!=='hidden';
 const usable=e=>shown(e)&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const all=(d,s)=>Array.from(d.querySelectorAll(s)).filter(shown);
 const only=(d,s)=>{const a=all(d,s);return a.length===1?a[0]:null;};
 const rootText=d=>d.nodeType===9?(d.body?.innerText||''):Array.from(d.children||[]).filter(e=>!['SCRIPT','STYLE','LINK','TEMPLATE'].includes(e.tagName)).map(e=>e.innerText||'').join(' ');
 const blocked=d=>{const t=rootText(d),doc=d.nodeType===9?d:d.ownerDocument;if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED');if(d.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(doc.location.pathname))throw Error('LOGIN_REQUIRED');};
 if(location.origin!=='https://store.coupangeats.com'||location.pathname.replace(/\/$/,'')!=='/merchant/management/cmg')throw Error('AD_PAGE_UNVERIFIED');
 const docs=[document];for(const f of all(document,'iframe')){try{const d=f.contentDocument;if(d?.body&&d.location.origin===location.origin)docs.push(d);}catch{}}
 const roots=[...docs];
 for(const d of docs)for(const h of d.querySelectorAll('wujie-app'))if(h.shadowRoot)roots.push(h.shadowRoot);
 for(const d of roots)blocked(d);
 // Only dismiss ordinary announcements using a real visible dismissal control.
 // Never approve, accept, bypass a security prompt, or remove overlays from the DOM.
 const sensitive=/로그인|로그아웃|인증|보안|비밀번호|동의|약관|제한|권한|결제|계약|개인정보|계정|차단|캡차|captcha|sign.?in|sign.?out|password|verification|consent|permission|payment|terms|privacy|access denied/i;
 const ordinary=/공지|안내|이벤트|혜택|프로모션|점검|업데이트|광고|소식|notice|announcement|promotion|maintenance|update/i;
 const modalSelector='[data-testid="modal-contents"],[role="dialog"],[role="alertdialog"],[aria-modal="true"],.ant-modal-content,dialog[open]';
 const candidates=[...new Set(roots.flatMap(d=>all(d,modalSelector)))];
 const modals=candidates.filter(m=>!candidates.some(n=>n!==m&&n.contains(m)));
 let nonblockingNotice=false;
 for(const m of modals){
  const title=norm(m.querySelector('[data-testid="configurable-popup-title"],[role="heading"],.ant-modal-title,h1,h2,h3')?.textContent||m.getAttribute('aria-label'));
  const body=norm(m.innerText||m.textContent);
  if(m.getAttribute('role')==='alertdialog'||sensitive.test(title+' '+body)||m.querySelector('input,select,textarea,[contenteditable="true"]'))throw Error('NOTICE_REQUIRES_REVIEW');
  if(!title||!ordinary.test(title))throw Error('NOTICE_REQUIRES_REVIEW');
  if(action==='read'){nonblockingNotice=true;continue;}
  const controls=all(m,'button,[role="button"]').filter(usable);
  const dismiss=controls.filter(e=>/^(?:오늘 하루 보지 않기|오늘 하루 그만 보기|하루 동안 보지 않기|오늘 하루 다시 보지 않기|오늘 하루 안 보기|오늘은 보지 않기|오늘 그만 보기|오늘 다시 보지 않기|do not show again today)$/i.test(norm(e.textContent)));
  const close=controls.filter(e=>/^(?:닫기|close|×|✕|✖)$/i.test(norm(e.textContent))||/^(?:닫기|close)$/i.test(norm(e.getAttribute('aria-label')))||e.getAttribute('data-testid')==='configurable-popup-close-button'&&norm(e.getAttribute('aria-label'))==='Close');
  if(dismiss.length===1){dismiss[0].click();return {notice:true};}
  if(dismiss.length===0&&close.length===1){close[0].click();return {notice:true};}
  // If the underlying screen already has a verified current-day result, prepare/read
  // may proceed without touching the ordinary notice. No controls are clicked through it.
  if(action==='prepare'){nonblockingNotice=true;continue;}
  throw Error('NOTICE_CLOSE_UNVERIFIED');
 }
 const matches=roots.flatMap(d=>all(d,'.cmgeats-widget-list').filter(s=>norm(only(s,'.widget-list-title')?.textContent)==='광고 성과 요약').map(s=>({d,s})));
 if(matches.length>1)throw Error('AD_SUMMARY_AMBIGUOUS');
 if(matches.length!==1){
  if(nonblockingNotice)throw Error('NOTICE_CLOSE_UNVERIFIED');
  const links=all(document,'a.a-outlink').filter(a=>{
   try{const u=new URL(a.getAttribute('href'),location.href);return u.origin===location.origin&&u.pathname==='/merchant/management/cmg/'&&u.searchParams.get('cmg_revamp')==='/?sourceType=mp_left_navigation_bar'&&norm(a.querySelector('.reddot-title')?.textContent)==='광고 관리'&&(!a.target||a.target==='_self');}catch{return false;}
  });
  if(action==='prepare')return {ready:false,shell:links.length===1&&usable(links[0])};
  if(action==='menu'){if(links.length!==1||!usable(links[0]))throw Error('AD_MENU_UNVERIFIED');links[0].click();return {clicked:true};}
  return null;
 }
 if(action==='menu')return {alreadyReady:true};
 const {d,s}=matches[0];
 // Read the store selection only if a conflicting count is visible; never change it.
 const counts=[...norm(rootText(d)).matchAll(/전체\s*매장\s*[(（]\s*(\d+)\s*개\s*[)）]/g)];
 if(counts.some(x=>Number(x[1])!==1))throw Error('MULTIPLE_STORES_UNVERIFIED');
 const button=only(d,'button.calendar-dropdown-input');if(!button)return null;
 const selected=norm(only(button,'.preset-name')?.textContent)==='오늘:'&&norm(only(button,'.start-date')?.textContent)===day.slice(2).replace(/-/g,'.')&&!only(button,'.end-date');
 const summary=norm(only(s,'.widget-list-date')?.textContent)===day.replace(/-/g,'.');
 if(action==='prepare'){if(nonblockingNotice&&!(selected&&summary))throw Error('NOTICE_CLOSE_UNVERIFIED');return {ready:true,today:selected&&summary};}
 if(action==='open'){if(only(d,'.date-range-select'))return true;if(!usable(button))throw Error('DATE_CONTROL_UNVERIFIED');button.click();return true;}
 const menu=only(d,'.date-range-select');
 if(action==='today'){if(!menu)return false;const a=all(menu,'.date-range-presets li a').filter(e=>norm(e.textContent)==='오늘');if(a.length!==1||!usable(a[0]))return false;a[0].click();return true;}
 if(action==='apply'){if(!menu)return false;const a=all(menu,'.control-buttons button.ant-btn-primary').filter(e=>norm(e.textContent)==='적용');const selectedToday=all(menu,'.date-range-presets li.active a').some(e=>norm(e.textContent)==='오늘');if(!selectedToday||a.length!==1||!usable(a[0]))return false;a[0].click();return true;}
 if(action!=='read')throw Error('UNKNOWN_ACTION');if(menu||!selected||!summary)return null;
 const mapping={'주문수':'ad_orders','매출':'ad_sales','노출수':'ad_impressions','클릭수':'ad_clicks','비용':'cumulative_spend','신규 고객':'new_customers'},out={};
 for(const w of all(s,'.cmgeats-widget')){
  const label=norm(w.firstElementChild?.firstElementChild?.textContent),key=mapping[label];if(!key)continue;
  const node=only(w,'.widget-metric-data'),raw=norm(node?.textContent);if(Object.hasOwn(out,key)||!/^(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(raw))return null;
  const n=Number(raw.replace(/,/g,''));if(!Number.isSafeInteger(n)||n<0)return null;out[key]=n;
 }
 return Object.keys(out).length===6?out:null;
}
async function ksCpRead231(dash,{firstOfDay=false,route='tab'}={}){
 const day=ksAdKstDay();
 let tab,stage='PREFLIGHT';try{
  await ksAdPreflight(KS_CP_AD_URL230);
  stage='OPEN_WINDOW';ksAdAssertDay(day);
  // First verified read of a KST day uses a fresh owned inactive tab; do not reload a user's linked tab.
  tab=await ksAdAcquire(dash,firstOfDay,route);
  stage='PAGE_LOAD';await pcWaitPage(tab,KS_CP_AD_URL230);
  ksAdAssertDay(day);
  stage='SUMMARY_READY';let notices=0,shellCount=0;
  const checkNotice=x=>{if(x?.notice&&++notices>5)throw Error('ORDINARY_NOTICE_STUCK');return !!x?.notice;};
  const poll=(action,accept,opts)=>ksPollScreen(tab,ksCpControl230,[action,day],x=>{ksAdAssertDay(day);return !checkNotice(x)&&accept(x);},opts);
  // Allow the SPA's midnight/date rollover and embedded body time to settle.
  // Only use the normal menu once, after sustained shell-only observation.
  let r=await poll('prepare',x=>{shellCount=x?.shell?shellCount+1:0;return x?.ready===true||shellCount>=30;},{timeout:75000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  if(!r.ready){
   stage='PORTAL_MENU';
   const nav=await poll('menu',x=>x?.clicked||x?.alreadyReady,{timeout:15000,interval:1000,describe:()=> 'AD_MENU_UNVERIFIED'});
   if(nav.clicked){await ksDelay(1200);await pcWaitPage(tab,KS_CP_AD_URL230);}
   stage='SUMMARY_READY';r=await poll('prepare',x=>x?.ready===true,{timeout:75000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  }
  ksAdAssertDay(day);
  // Fresh tab: if both visible date controls already prove today, no unnecessary
  // calendar reopening even for the first successful observation after midnight.
  if(!r.today){
   stage='DATE_OPEN';await poll('open',v=>v===true,{timeout:15000,interval:1000,describe:()=> 'DATE_PRESET_NOT_READY'});
   stage='DATE_TODAY';await poll('today',v=>v===true,{timeout:15000,interval:1000,describe:()=> 'DATE_PRESET_NOT_READY'});
   stage='DATE_APPLY';await poll('apply',v=>v===true,{timeout:15000,interval:1000,describe:()=> 'DATE_APPLY_NOT_READY'});
  }
  ksAdAssertDay(day);
  stage='METRIC_READ';let previous=null;
  const metrics=await poll('read',x=>{const sig=x?JSON.stringify(x):null;const ok=!!sig&&sig===previous;previous=sig;return ok;},{timeout:30000,interval:1000,describe:()=> 'TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED'});
  const observed=new Date();ksAdAssertDay(day,observed.getTime());
  return {platform:'coupang',campaign_key:'1008661',period_start:day,period_type:'day',observed_at:observed.toISOString(),...metrics,vat_basis:'unknown',source:'pc'};
 }catch(e){if(ksAdTabFault(e)){await chrome.storage.local.set({[KS_AD_ROUTE]:route==='window'?'tab':'window'});}throw Error(stage+' · '+String(e?.message||e));}finally{if(tab)await pcCloseOwned(tab);}
};

function ksDuePlatforms(platforms,enabled,states,period,now=Date.now()){
 return platforms.filter(p=>enabled[p]===true&&(states[p]?.code==='RUNNING'||(Number.isFinite(states[p]?.retry_at)?now>=states[p].retry_at:now-(states[p]?.at||0)>=period))).sort((a,b)=>(states[a]?.at||0)-(states[b]?.at||0));
}
async function ksAdTick(dash,cfg){
 const enabled=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};
 const states=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};
 const p=ksDuePlatforms(['coupang'],enabled,states,KS_AD_INTERVAL)[0];if(!p)return false;
 const save=async value=>{const current=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};await chrome.storage.local.set({[KS_STORE_ADS_STATE]:{...current,[p]:value}});};
 const pause=async error=>{const fresh=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};const recover=ksAdRecoverable(error);const failures=(Number(states[p]?.failures)||0)+1;const now=Date.now();const retry_at=recover&&failures<=2&&/AD_SUMMARY_NOT_READY|AD_MENU_UNVERIFIED|ORDINARY_NOTICE_STUCK|TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED|DATE_ROLLOVER/.test(error)?now+120000:null;await chrome.storage.local.set({[KS_STORE_ADS_KEY]:{coupang:recover&&fresh.coupang===true}});await save({at:now,code:recover?'RECOVERY_WAIT':'PAUSED',error:String(error).slice(0,360),observed_at:states[p]?.observed_at??null,failures,...(retry_at?{retry_at}:{})});};
 if(states[p]?.code==='RUNNING'){await save({...states[p],at:Date.now(),code:'RECOVERY_WAIT',error:'업데이트/재시작 후 다음 정상 수집 주기 대기'});return true;}
 const started=Date.now();const firstOfDay=ksAdFirstOfDay(states[p],started);await save({at:started,code:'RUNNING',stage:'PORTAL_READ',observed_at:states[p]?.observed_at??null,failures:Number(states[p]?.failures)||0});
 let stage='PORTAL_READ';try{
  const route=(await chrome.storage.local.get(KS_AD_ROUTE))[KS_AD_ROUTE]==='window'?'window':'tab';
  const snapshot=await ksCpRead231(dash,{firstOfDay,route});stage='DB_SAVE';
  const current=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};if(current[p]!==true){await save({at:Date.now(),code:'DISABLED'});return true;}
  await save({at:started,code:'RUNNING',stage,observed_at:states[p]?.observed_at??null});const r=await ksStoreCall(dash,'adSave',{device:cfg.device,snapshot});
  await save({at:started,finished_at:Date.now(),code:'DB_VERIFIED',amount:snapshot.cumulative_spend,delta:r.delta,observed_at:snapshot.observed_at});
  if(route==='tab')await chrome.storage.local.remove(KS_AD_ROUTE);
 }catch(e){await pause(stage+' · '+String(e?.message||'확인 필요'));}return true;
}


