'use strict';(()=>{
 const key='ks_prepared_portal_tabs_v224',pref='ks_prepared_portal_preferences_v228';
 const targets={baemin:'https://self.baemin.com/orders/history',coupang:'https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F'};
 const el=id=>document.getElementById(id);
 const exact=(t,url)=>{try{const a=new URL(t.url),b=new URL(url);return a.origin===b.origin&&a.pathname===b.pathname;}catch{return false;}};
 async function draw(){const links=(await chrome.storage.session.get(key))[key]||{},prefs=(await chrome.storage.local.get(pref))[pref]||{};for(const [p,n] of [['baemin','Baemin'],['coupang','Coupang']])el('prepared'+n).textContent=links[p]?'연결됨 (현재 브라우저 세션)':prefs[p]===true?'연결 설정 유지 · 정상 조회 탭 확인 대기':'미연결 · 기본 비활성 새 탭 사용';}
 for(const [p,n] of [['baemin','Baemin'],['coupang','Coupang']]){
  el('link'+n).onclick=async()=>{try{const url=targets[p],ts=(await chrome.tabs.query({url:new URL(url).origin+'/*'})).filter(t=>exact(t,url));if(ts.length!==1||ts[0].active||ts[0].status!=='complete')throw Error('정상 조회한 해당 포털 탭 1개를 열고 설정 화면으로 돌아오세요.');const links=(await chrome.storage.session.get(key))[key]||{};await chrome.storage.session.set({[key]:{...links,[p]:{id:ts[0].id}}});const prefs=(await chrome.storage.local.get(pref))[pref]||{};await chrome.storage.local.set({[pref]:{...prefs,[p]:true}});await draw();}catch(e){el('prepared'+n).textContent=e.message;}};
  el('unlink'+n).onclick=async()=>{const links=(await chrome.storage.session.get(key))[key]||{};delete links[p];await chrome.storage.session.set({[key]:links});const prefs=(await chrome.storage.local.get(pref))[pref]||{};await chrome.storage.local.set({[pref]:{...prefs,[p]:false}});await draw();};
 }void draw();})();
