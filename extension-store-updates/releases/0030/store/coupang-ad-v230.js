/* V2.0.30: ordinary visible Coupang advertising controls, verified DOM. */
'use strict';
const KS_CP_AD_URL230='https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F%3FsourceType%3Dmp_left_navigation_bar';
function ksCpControl230(action,day){
 const norm=s=>String(s||'').replace(/[\s\u200b\ufeff]+/g,' ').trim();
 const shown=e=>!!e&&e.getClientRects().length>0&&e.ownerDocument.defaultView.getComputedStyle(e).visibility!=='hidden';
 const usable=e=>shown(e)&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const all=(d,s)=>Array.from(d.querySelectorAll(s)).filter(shown);
 const only=(d,s)=>{const a=all(d,s);return a.length===1?a[0]:null;};
 const blocked=d=>{const t=d.body?.innerText||'';if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED');if(d.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(d.location.pathname))throw Error('LOGIN_REQUIRED');};
 if(location.origin!=='https://store.coupangeats.com'||location.pathname.replace(/\/$/,'')!=='/merchant/management/cmg')throw Error('AD_PAGE_UNVERIFIED');
 const docs=[document];for(const f of all(document,'iframe')){try{const d=f.contentDocument;if(d?.body&&d.location.origin===location.origin)docs.push(d);}catch{}}
 for(const d of docs)blocked(d);
 // Only the supplied ordinary configurable notice; never dismiss authentication/limits.
 const modals=docs.flatMap(d=>all(d,'[data-testid="modal-contents"]'));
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
 const matches=docs.flatMap(d=>all(d,'.cmgeats-widget-list').filter(s=>norm(only(s,'.widget-list-title')?.textContent)==='광고 성과 요약').map(s=>({d,s})));
 if(matches.length>1)throw Error('AD_SUMMARY_AMBIGUOUS');if(matches.length!==1)return null;
 const {d,s}=matches[0];
 // Read the store selection only if a conflicting count is visible; never change it.
 const counts=[...norm(d.body.innerText).matchAll(/전체\s*매장\s*[(（]\s*(\d+)\s*개\s*[)）]/g)];
 if(counts.some(x=>Number(x[1])!==1))throw Error('MULTIPLE_STORES_UNVERIFIED');
 const button=only(d,'button.calendar-dropdown-input');if(!button)return null;
 const selected=norm(only(button,'.preset-name')?.textContent)==='오늘:'&&norm(only(button,'.start-date')?.textContent)===day.slice(2).replace(/-/g,'.')&&!only(button,'.end-date');
 const summary=norm(only(s,'.widget-list-date')?.textContent)===day.replace(/-/g,'.');
 if(action==='prepare')return {ready:true,today:selected&&summary};
 if(action==='open'){if(!usable(button))throw Error('DATE_CONTROL_UNVERIFIED');button.click();return true;}
 const menu=only(d,'.date-range-select');
 if(action==='today'){if(!menu)return false;const a=all(menu,'.date-range-presets li a').filter(e=>norm(e.textContent)==='오늘');if(a.length!==1||!usable(a[0]))return false;if(!a[0].closest('li')?.classList.contains('active'))a[0].click();return true;}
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
const ksAdReadBefore230=ksAdRead;
ksAdRead=async function(platform,dash){
 if(platform!=='coupang')return ksAdReadBefore230(platform,dash);
 let tab,stage='PREFLIGHT';try{
  await ksAdPreflight(KS_CP_AD_URL230);
  stage='OPEN_WINDOW';tab=await pcPreparedOrNew(dash,'coupang',KS_CP_AD_URL230);
  stage='PAGE_LOAD';await pcWaitPage(tab,KS_CP_AD_URL230);
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  stage='SUMMARY_READY';let notices=0;
  const r=await ksPollScreen(tab,ksCpControl230,['prepare',day],x=>{if(x?.notice&&++notices>3)throw Error('NOTICE_NOT_CLOSED');return x?.ready===true;},{timeout:45000,interval:1000,describe:()=> 'AD_SUMMARY_NOT_READY'});
  // New ordinary tabs have fresh data; linked tabs require a normal Apply to refresh.
  if(!r.today||tab.borrowed){
   stage='DATE_OPEN';await ksAdPage(tab,ksCpControl230,['open',day]);
   stage='DATE_TODAY';await ksPollScreen(tab,ksCpControl230,['today',day],v=>v===true);
   stage='DATE_APPLY';await ksPollScreen(tab,ksCpControl230,['apply',day],v=>v===true);
  }
  stage='METRIC_READ';let previous=null;
  const metrics=await ksPollScreen(tab,ksCpControl230,['read',day],x=>{const sig=x?JSON.stringify(x):null;const ok=!!sig&&sig===previous;previous=sig;return ok;},{timeout:20000,interval:1000,describe:()=> 'TODAY_SUMMARY_OR_SIX_METRICS_UNVERIFIED'});
  if(new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())!==day)throw Error('DATE_ROLLOVER');
  return {platform:'coupang',campaign_key:'1008661',period_start:day,period_type:'day',observed_at:new Date().toISOString(),...metrics,vat_basis:'unknown',source:'pc'};
 }catch(e){throw Error(stage+' · '+String(e?.message||e));}finally{if(tab)await pcCloseOwned(tab);}
};
// Restore only a previously enabled read paused by the specifically corrected UI errors.
// Never reactivate explicit disable, authentication, access restrictions, or unknown errors.
const ksAdTickBefore230=ksAdTick;
ksAdTick=async function(dash,cfg){
 const key='ks_cp_ad_migration_v230',d=await chrome.storage.local.get([key,KS_STORE_ADS_KEY,KS_STORE_ADS_STATE]);
 if(!d[key]){
  const c=d[KS_STORE_ADS_KEY]||{},s=d[KS_STORE_ADS_STATE]||{},p=s.coupang,e=String(p?.error||'');
  const eligible=c.coupang===false&&p?.code==='PAUSED'&&/^PORTAL_READ · SUMMARY_READY · (?:ORDER_BACKGROUND_TAB_ACTIVATED|요약 제목 )/.test(e)&&!/제한|로그인|인증|권한|RESTRICT|LOGIN|AUTH|PERMISSION/i.test(e);
  const patch={[key]:true};if(eligible){patch[KS_STORE_ADS_KEY]={...c,coupang:true};patch[KS_STORE_ADS_STATE]={...s,coupang:{at:Date.now(),code:'RECOVERY_WAIT',error:'광고 화면 구조 수정 · 다음 정상 수집 주기 대기'}};}
  await chrome.storage.local.set(patch);
 }
 return ksAdTickBefore230(dash,cfg);
};
