'use strict';
const el=id=>document.getElementById(id);
const K={cfg:'ks_pc_pilot_config',status:'ks_pc_pilot_status',ad:'ks_store_ads_config_v205',adState:'ks_store_ads_state_v205',review:'ks_store_reviews_config_v206',reviewState:'ks_store_reviews_state_v206',mobile:'ks_store_mobile_enabled_v205',mobileState:'ks_store_mobile_status_v205',report:'ks_pc_report_v232',prepared:'ks_prepared_portal_tabs_v224',pref:'ks_prepared_portal_preferences_v228',paired:'ks_v2_paired_v261'};
const desc=x=>x?[x.code,x.stage,x.error,x.finished_at?new Date(x.finished_at).toLocaleString('ko-KR'):''].filter(Boolean).join(' · '):'미확인';
async function draw(){const d=await chrome.storage.local.get(Object.values(K));el('status').textContent=(d[K.cfg]?.enabled?'활성화':'중지')+' · '+(d[K.status]?.text||'');el('autoAd').checked=d[K.ad]?.coupang===true;el('autoReview').checked=d[K.review]?.coupang===true;el('autoMobile').checked=d[K.mobile]===true;el('stateAd').textContent=desc(d[K.adState]?.coupang);el('stateReview').textContent=desc(d[K.reviewState]?.coupang);el('stateMobile').textContent=desc(d[K.mobileState]);el('report').textContent='경영관리 상태 보고 · '+desc(d[K.report]);const s=await chrome.storage.session.get(K.prepared);el('prepared').textContent=s[K.prepared]?.coupang?'연결됨':'연결 없음';el('paired').textContent=d[K.paired]?.device===d[K.cfg]?.device&&d[K.paired]?.at?'수집기 전용 연결 완료':'최초 1회 연결 필요';}
async function enable(v){const r=await chrome.runtime.sendMessage({type:'KS_PC_PILOT_SET',enabled:v});if(!r?.ok)throw Error('설정 실패');await draw();}
el('on').onclick=()=>enable(true).catch(e=>el('status').textContent=e.message);
el('off').onclick=()=>enable(false).catch(e=>el('status').textContent=e.message);
async function setRead(key,state,v){const d=await chrome.storage.local.get(state),old=d[state]?.coupang||{};await chrome.storage.local.set({[key]:{coupang:v},[state]:{coupang:{...old,at:v?0:Date.now(),code:v?'ENABLED':'DISABLED',error:null}}});await draw();}
el('autoAd').onchange=()=>setRead(K.ad,K.adState,el('autoAd').checked);
el('autoReview').onchange=()=>setRead(K.review,K.reviewState,el('autoReview').checked);
el('autoMobile').onchange=async()=>{await chrome.storage.local.set({[K.mobile]:el('autoMobile').checked});await draw();};
el('link').onclick=async()=>{try{const tabs=(await chrome.tabs.query({url:'https://store.coupangeats.com/merchant/management/cmg/*'})).filter(t=>{try{return !t.active&&!t.discarded&&t.status==='complete'&&new URL(t.url).pathname==='/merchant/management/cmg/'}catch{return false}});if(tabs.length!==1)throw Error('정상 쿠팡 광고 탭을 하나만 열고 다른 탭으로 이동해 주세요.');await chrome.storage.session.set({[K.prepared]:{coupang:{id:tabs[0].id}}});await chrome.storage.local.set({[K.pref]:{coupang:true}});await draw();}catch(e){el('prepared').textContent=e.message;}};
el('unlink').onclick=async()=>{await chrome.storage.session.set({[K.prepared]:{}});await chrome.storage.local.set({[K.pref]:{coupang:false}});await draw();};
chrome.storage.onChanged.addListener(()=>void draw().catch(()=>{}));void draw().catch(e=>el('status').textContent=e.message);

el('pair').onclick=async()=>{el('pair').disabled=true;try{const r=await chrome.runtime.sendMessage({type:'KS_V2_PAIR'});if(!r?.ok)throw Error(r?.error||'연결 실패');await draw();}catch(e){el('paired').textContent=e.message;}finally{el('pair').disabled=false;}};
