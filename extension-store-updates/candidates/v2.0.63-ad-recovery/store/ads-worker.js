'use strict';
const KS_STORE_ADS_KEY='ks_store_ads_config_v205', KS_STORE_ADS_STATE='ks_store_ads_state_v205';
const KS_AD_INTERVAL=600000;
const KS_AD_OWNED='ks_ad_owned_tab_v263';
const KS_AD_ROUTE='ks_ad_recovery_route_v263';
// Retain the same normal portal, same account, same cadence. Never retry access restrictions.
function ksAdTabFault(e){const s=String(e?.message||e||'');return !/제한|로그인|인증|권한|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests|NOTICE|MULTIPLE_STORES|AMBIGUOUS|DATE_ROLLOVER/i.test(s)&&/AD_SUMMARY_NOT_READY|PREPARED_AD_SUMMARY_NOT_READY|BACKGROUND_PAGE_NOT_READY|PREPARED_TAB_UNAVAILABLE|ORDER_BACKGROUND_TAB_ACTIVATED|BACKGROUND_WINDOW_NOT_MINIMIZED|DATE_PRESET_NOT_READY|DATE_APPLY_NOT_READY|TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED|No tab with id|Tab was closed|Frame was removed|AD_MENU_UNVERIFIED|PAGE_LOADING/i.test(s);}
// If a person uses the retained tab, relinquish it; never close their tab later.
chrome.tabs.onActivated.addListener(info=>{void (async()=>{const r=(await chrome.storage.session.get(KS_AD_OWNED))[KS_AD_OWNED];if(r?.id===info.tabId)await chrome.storage.session.remove(KS_AD_OWNED);})().catch(()=>{});});
async function ksAdSavedTab(){
 const r=(await chrome.storage.session.get(KS_AD_OWNED))[KS_AD_OWNED];if(!r)return null;
 try{const t=await chrome.tabs.get(r.id);const u=new URL(t.url||'about:blank');if(t.windowId!==r.windowId||t.active||u.origin!=='https://store.coupangeats.com'||u.pathname!=='/merchant/management/cmg/')throw Error('STALE_OWNED_TAB');
 if(t.discarded||t.status!=='complete'){await pcCloseOwned({id:r.id,windowId:r.windowId,orderTab:true});throw Error('STALE_OWNED_TAB');}
 const tab={id:r.id,windowId:r.windowId,orderTab:true,activated:false,managedAd:true,expectedOrigin:u.origin,expectedPath:u.pathname};pcOwnedOrder=tab;await pcWindowGuard(tab);return tab;
 }catch{await chrome.storage.session.remove(KS_AD_OWNED);return null;}
}
async function ksAdRemember(tab){if(tab?.managedAd&&tab.orderTab&&!tab.activated){await pcWindowGuard(tab);await chrome.storage.session.set({[KS_AD_OWNED]:{id:tab.id,windowId:tab.windowId}});}}
async function ksAdRelease(tab,keep){
 if(!tab)return;
 if(keep&&tab.managedAd){try{await ksAdRemember(tab);pcOwnedOrder=null;return;}catch{}}
 if(tab.managedAd){const current=(await chrome.storage.session.get(KS_AD_OWNED))[KS_AD_OWNED];if(current?.id===tab.id)await chrome.storage.session.remove(KS_AD_OWNED);}
 // Never close a user's linked tab or a tab the user has activated.
 if(tab.activated){pcOwnedOrder=null;return;}
 if(tab.managedAd){try{const current=await chrome.tabs.get(tab.id),url=new URL(current.url||'about:blank');if(current.active||current.windowId!==tab.windowId||url.origin!=='https://store.coupangeats.com'||url.pathname!=='/merchant/management/cmg/'){pcOwnedOrder=null;return;}}catch{pcOwnedOrder=null;return;}}
 await pcCloseOwned(tab);
}
async function ksAdDetachFailedLink(tab){
 if(!tab?.borrowed)return;
 const current=(await chrome.storage.session.get(PC_PREPARED))[PC_PREPARED]||{};
 if(current.coupang?.id!==tab.id)return;
 await chrome.storage.session.set({[PC_PREPARED]:{...current,coupang:null}});
 const p=(await chrome.storage.local.get('ks_prepared_portal_preferences_v228')).ks_prepared_portal_preferences_v228||{};
 await chrome.storage.local.set({ks_prepared_portal_preferences_v228:{...p,coupang:false}});
}
async function ksAdAcquire(dash,firstOfDay,route){
 const cached=await ksAdSavedTab();
 if(cached&&!firstOfDay&&route!=='window')return cached;
 if(cached)await ksAdRelease(cached,false);
 if(route==='window')return pcWindow(KS_CP_AD_URL230);
 let t=firstOfDay?await pcOrderTab(dash,KS_CP_AD_URL230):await pcPreparedOrNew(dash,'coupang',KS_CP_AD_URL230);
 if(t.orderTab&&!t.borrowed)t.managedAd=true;
 return t;
}
const ksAdKstDay=(ms=Date.now())=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(ms));
function ksAdFirstOfDay(state,now=Date.now()){const prev=Date.parse(state?.observed_at||'');return !Number.isFinite(prev)||ksAdKstDay(prev)!==ksAdKstDay(now);}
function ksAdAssertDay(day,now=Date.now()){if(ksAdKstDay(now)!==day)throw Error('DATE_ROLLOVER');}
function ksAdRecoverable(error){const s=String(error);if(/제한|로그인|인증|권한|접근\s*거부|RESTRICT|LOGIN|AUTH|PERMISSION|FORBIDDEN|ACCESS_DENIED|10057|Too Many Requests/i.test(s))return false;return ksAdTabFault(s)||ksTransientRead(s)||/DEVICE_|DATE_ROLLOVER|TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED|DATE_PRESET_NOT_READY|DATE_APPLY_NOT_READY/.test(s);}
const ksDelay=ms=>new Promise(r=>setTimeout(r,ms));
function ksPortalScreen(readText=true){const t=document.body?.innerText||'';return {ok:document.readyState==='complete'&&!document.querySelector('input[type=password]')&&!/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname)&&!/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t),text:readText?t:undefined};}
async function ksAdPage(tab,func,args=[]){await pcWindowGuard(tab);const result=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func,args});if(result?.length!==1||result[0].result===undefined)throw Error('광고 화면 응답 없음');return result[0].result;}
async function ksPortalPreflight(url){const origin=new URL(url).origin;for(const t of await chrome.tabs.query({url:origin+'/*'})){const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksPortalScreen,args:[false]});if(r?.[0]?.result?.ok!==true)throw Error('접근 제한 또는 로그인/로딩 상태 확인 필요');}}
function ksAdPortalState(){const t=document.body?.innerText||'';if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))return 'PORTAL_RESTRICTED';if(document.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname))return 'LOGIN_REQUIRED';if(document.readyState==='loading'||!document.body||!t.trim())return 'PAGE_LOADING';return 'READY';}
async function ksAdPreflight(url,delay=ksDelay){const origin=new URL(url).origin;for(let n=0;n<12;n++){let loading=false;for(const t of await chrome.tabs.query({url:origin+'/*'})){let state;try{const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksAdPortalState});state=r?.[0]?.result;}catch{state='PAGE_LOADING';}if(state==='PORTAL_RESTRICTED')throw Error('PORTAL_RESTRICTED · 실제 접근 제한 표시 · 직접 정상화 확인 필요');if(state==='LOGIN_REQUIRED')throw Error('LOGIN_REQUIRED · 로그인 화면이 열린 쿠팡 탭 확인 필요');if(state!=='READY')loading=true;}if(!loading)return;await delay(750);}throw Error('PAGE_LOADING · 열린 탭 준비 미완료 · 해당 탭 확인 필요');}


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
 // Only the supplied ordinary configurable notice; never dismiss authentication/limits.
 const modals=roots.flatMap(d=>all(d,'[data-testid="modal-contents"]'));
 if(modals.length){
  if(action!=='prepare')return null;
  if(modals.length!==1)throw Error('NOTICE_AMBIGUOUS');
  const m=modals[0],title=only(m,'[data-testid="configurable-popup-title"]');
  if(!title||!norm(title.textContent)||/로그인|인증|보안|비밀번호|동의|약관|제한|권한|결제|로그아웃/.test(norm(title.textContent)))throw Error('NOTICE_REQUIRES_REVIEW');
  const dismiss=only(m,'button[data-testid="configurable-popup-secondary-btn"]'),close=only(m,'button[data-testid="configurable-popup-close-button"]');
  if(usable(dismiss)&&norm(dismiss.textContent)==='하루 동안 보지 않기'){dismiss.click();return {notice:true};}
  if(usable(close)&&close.getAttribute('aria-label')==='Close'){close.click();return {notice:true};}
  throw Error('NOTICE_CLOSE_UNVERIFIED');
 }
 const matches=roots.flatMap(d=>all(d,'.cmgeats-widget-list').filter(s=>norm(only(s,'.widget-list-title')?.textContent)==='광고 성과 요약').map(s=>({d,s})));
 if(matches.length>1)throw Error('AD_SUMMARY_AMBIGUOUS');
 if(matches.length!==1){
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
 if(action==='prepare')return {ready:true,today:selected&&summary};
 if(action==='open'){if(!usable(button))throw Error('DATE_CONTROL_UNVERIFIED');button.click();return true;}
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
 let tab,keep=false,stage='PREFLIGHT';try{
  await ksAdPreflight(KS_CP_AD_URL230);
  stage='OPEN_WINDOW';ksAdAssertDay(day);
  // First verified read of a KST day uses a fresh owned inactive tab; do not reload a user's linked tab.
  tab=await ksAdAcquire(dash,firstOfDay,route);
  stage='PAGE_LOAD';await pcWaitPage(tab,KS_CP_AD_URL230);
  ksAdAssertDay(day);
  stage='SUMMARY_READY';let notices=0,shellCount=0;
  const checkNotice=x=>{if(x?.notice&&++notices>3)throw Error('NOTICE_NOT_CLOSED');};
  let r=await ksPollScreen(tab,ksCpControl230,['prepare',day],x=>{checkNotice(x);shellCount=x?.shell?shellCount+1:0;return x?.ready===true||shellCount>=4;},{timeout:45000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  if(!r.ready){
   if(tab.borrowed)throw Error('PREPARED_AD_SUMMARY_NOT_READY');
   stage='PORTAL_MENU';const nav=await ksAdPage(tab,ksCpControl230,['menu',day]);
   if(!nav?.clicked&&!nav?.alreadyReady)throw Error('AD_MENU_UNVERIFIED');
   if(nav.clicked){await ksDelay(1200);await pcWaitPage(tab,KS_CP_AD_URL230);}
   stage='SUMMARY_READY';r=await ksPollScreen(tab,ksCpControl230,['prepare',day],x=>{checkNotice(x);return x?.ready===true;},{timeout:45000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  }
  // New ordinary tabs have fresh data; linked tabs require a normal Apply to refresh.
  ksAdAssertDay(day);
  if(firstOfDay||!r.today||tab.borrowed||tab.managedAd){
   stage='DATE_OPEN';await ksAdPage(tab,ksCpControl230,['open',day]);
   stage='DATE_TODAY';await ksPollScreen(tab,ksCpControl230,['today',day],v=>v===true,{describe:()=> 'DATE_PRESET_NOT_READY'});
   stage='DATE_APPLY';await ksPollScreen(tab,ksCpControl230,['apply',day],v=>v===true,{describe:()=> 'DATE_APPLY_NOT_READY'});
  }
  ksAdAssertDay(day);
  stage='METRIC_READ';let previous=null;
  const metrics=await ksPollScreen(tab,ksCpControl230,['read',day],x=>{const sig=x?JSON.stringify(x):null;const ok=!!sig&&sig===previous;previous=sig;return ok;},{timeout:20000,interval:1000,describe:()=> 'TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED'});
  const observed=new Date();ksAdAssertDay(day,observed.getTime());keep=true;
  return {platform:'coupang',campaign_key:'1008661',period_start:day,period_type:'day',observed_at:observed.toISOString(),...metrics,vat_basis:'unknown',source:'pc'};
 }catch(e){if(ksAdTabFault(e)){await ksAdDetachFailedLink(tab);await chrome.storage.local.set({[KS_AD_ROUTE]:route==='window'?'tab':'window'});}throw Error(stage+' · '+String(e?.message||e));}finally{await ksAdRelease(tab,keep);}
};

function ksDuePlatforms(platforms,enabled,states,period,now=Date.now()){
 return platforms.filter(p=>enabled[p]===true&&(states[p]?.code==='RUNNING'||now-(states[p]?.at||0)>=period)).sort((a,b)=>(states[a]?.at||0)-(states[b]?.at||0));
}
async function ksAdTick(dash,cfg){
 const enabled=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};
 const states=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};
 const p=ksDuePlatforms(['coupang'],enabled,states,KS_AD_INTERVAL)[0];if(!p)return false;
 const save=async value=>{const current=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};await chrome.storage.local.set({[KS_STORE_ADS_STATE]:{...current,[p]:value}});};
 const pause=async error=>{const fresh=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};const recover=ksAdRecoverable(error);await chrome.storage.local.set({[KS_STORE_ADS_KEY]:{coupang:recover&&fresh.coupang===true}});await save({at:Date.now(),code:recover?'RECOVERY_WAIT':'PAUSED',error:String(error).slice(0,360),observed_at:states[p]?.observed_at??null});};
 if(states[p]?.code==='RUNNING'){await save({...states[p],at:Date.now(),code:'RECOVERY_WAIT',error:'업데이트/재시작 후 다음 정상 수집 주기 대기'});return true;}
 const started=Date.now();const firstOfDay=ksAdFirstOfDay(states[p],started);await save({at:started,code:'RUNNING',stage:'PORTAL_READ',observed_at:states[p]?.observed_at??null});
 let stage='PORTAL_READ';try{
  const route=(await chrome.storage.local.get(KS_AD_ROUTE))[KS_AD_ROUTE]==='window'?'window':'tab';
  const snapshot=await ksCpRead231(dash,{firstOfDay,route});stage='DB_SAVE';
  const current=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};if(current[p]!==true){await save({at:Date.now(),code:'DISABLED'});return true;}
  await save({at:started,code:'RUNNING',stage,observed_at:states[p]?.observed_at??null});const r=await ksStoreCall(dash,'adSave',{device:cfg.device,snapshot});
  await save({at:started,finished_at:Date.now(),code:'DB_VERIFIED',amount:snapshot.cumulative_spend,delta:r.delta,observed_at:snapshot.observed_at});
  if(route==='tab')await chrome.storage.local.remove(KS_AD_ROUTE);
 }catch(e){await pause(stage+' · '+String(e?.message||'확인 필요'));}return true;
}


