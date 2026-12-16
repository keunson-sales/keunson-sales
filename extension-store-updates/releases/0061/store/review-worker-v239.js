'use strict';
const KS_REVIEW_CONFIG='ks_store_reviews_config_v206',KS_REVIEW_STATE='ks_store_reviews_state_v206',KS_REVIEW_PERIOD=600000;
const KS_CP_REVIEW_URL='https://store.coupangeats.com/merchant/management/reviews';
const ksNoReceiver59=e=>/receiving end does not exist|could not establish connection/i.test(String(e?.message||e));
async function ksAutoReviewRead(p,explicitSync=false,dash=null){
 if(p!=='coupang')throw Error('UNSUPPORTED_PLATFORM');
 await ksAdPreflight(KS_CP_REVIEW_URL);
 let t;
 try{
  t=await pcWindow(KS_CP_REVIEW_URL);await pcWaitPage(t,KS_CP_REVIEW_URL);
  let ready=false;
  for(let i=0;i<30;i++){
   await pcWindowGuard(t);
   const a=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksAdPortalState});
   const state=a?.[0]?.result;if(state==='LOGIN_REQUIRED'||state==='PORTAL_RESTRICTED')throw Error(state);
   if(state!=='READY'){await ksDelay(500);continue;}
   try{const r=await chrome.tabs.sendMessage(t.id,{type:'cpReviewGuard'});if(!r?.ok)throw Error(r?.error||'쿠팡 상태 확인 필요');if(r.ready){ready=true;break;}}
   catch(e){if(!ksNoReceiver59(e))throw e;}
   await ksDelay(500);
  }
  if(!ready)throw Error('REVIEW_SCREEN_NOT_READY');
  await pcWindowGuard(t);
  const r=await chrome.tabs.sendMessage(t.id,{type:'KS_STORE_AUTO_REVIEW_READ',explicitSync});
  if(r?.ok!==true||!Array.isArray(r.reviews))throw Error(r?.error||'REVIEW_READ_FAILED');
  return {rows:r.reviews,coverage:r.coverage};
 }finally{if(t)await pcCloseOwned(t);}
}
function ksReviewCoverage59(read){
 const c=read?.coverage;
 if(!Array.isArray(read?.rows)||!c||!Number.isInteger(c.pages)||c.pages<1||c.pages>15||typeof c.complete!=='boolean')throw Error('REVIEW_SYNC_COVERAGE');
 return c;
}
async function ksReviewJob59(dash,explicitSync){
 const cfg=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};
 if(cfg.coupang!==true)throw Error('REVIEW_SYNC_DISABLED');
 const states=(await chrome.storage.local.get(KS_REVIEW_STATE))[KS_REVIEW_STATE]||{},at=Date.now(),old=states.coupang||{};
 const save=async v=>chrome.storage.local.set({[KS_REVIEW_STATE]:{coupang:v}});
 if(old.code==='RUNNING'&&!explicitSync){await save({...old,at,code:'RECOVERY_WAIT',error:'이전 조회 중단 · 다음 정상 주기'});return null;}
 await save({...old,at,code:'RUNNING'});
 try{
  const read=await ksAutoReviewRead('coupang',explicitSync,dash),coverage=ksReviewCoverage59(read);
  if((await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]?.coupang!==true)throw Error('REVIEW_SYNC_DISABLED');
  const device=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG]?.device;
  const v=await ksV2Persist(device,'reviewSave',{rows:read.rows,explicitSync:explicitSync&&coverage.complete===true,coverage,observed_at:new Date().toISOString()});if(!v?.ok||v.added+v.updated+v.unchanged!==v.count)throw Error('REVIEW_SYNC_SAVE_FAILED');
  const complete=coverage.complete===true&&Number(coverage.unknown||0)===0&&v.unknown===0;
  const code=complete?'DB_VERIFIED':'DB_VERIFIED_PARTIAL';
  await save({at,finished_at:Date.now(),observed_at:new Date().toISOString(),code,...v,coverage});
  return {code:complete?'REVIEW_SYNC_VERIFIED':'REVIEW_SYNC_PARTIAL',platform:'coupang',count:v.count,added:v.added,updated:v.updated,unchanged:v.unchanged,removed:v.removed,coverage};
 }catch(e){
  const recover=ksTransientRead(e)||/DEVICE_/.test(String(e?.message||e)),fresh=(await chrome.storage.local.get(KS_REVIEW_CONFIG))[KS_REVIEW_CONFIG]||{};
  await chrome.storage.local.set({[KS_REVIEW_CONFIG]:{coupang:recover&&fresh.coupang===true}});
  await save({...old,at:Date.now(),code:recover?'RECOVERY_WAIT':'PAUSED',error:String(e?.message||e).slice(0,300)});
  if(explicitSync)throw e;return null;
 }
}
async function ksReviewTick(dash,cfg){await ksReviewJob59(dash,false);return true;}
async function ksRunReviewSync(dash,platform){if(platform!=='coupang')throw Error('REVIEW_SYNC_DISABLED');return ksReviewJob59(dash,true);}

async function ksAutoReviewSave(input){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('경영관리 주소 불일치');const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db)throw Error('경영관리 준비 필요');const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)throw Error('관리자 로그인 필요');const read=async q=>{const r=await q;if(r.error)throw Error(r.error.message);return r.data;};if(await read(db.rpc('store_owner_id'))!==uid)throw Error('관리자 권한 확인 필요');
 const {platform:p,rows}=input;const explicit=input.explicitSync===true;let removed=0;
 if(p!=='coupang'||!Array.isArray(rows)||rows.length>1000)throw Error('수집 형식 확인 필요');
 const table='store_coupang_reviews',id='review_key',mapped=new Map(),validDate=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}(?:T|$)/.test(x)&&Number.isFinite(Date.parse(x));
 for(const r of rows){if(r.store_id!=='1008661'||!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(r.review_key)||!validDate(r.review_date)||!['candidate','unanswered','unknown'].includes(r.reply_status))throw Error('쿠팡 리뷰 형식 확인 필요');if(r.reply_status==='unknown')continue;const x={review_key:r.review_key,review_date:r.review_date,nickname:r.nickname,rating:r.rating,review_text:r.review_text||'',order_number:r.order_number,reply_status:r.reply_status,reply_candidate:r.reply_candidate??null,source_data:r};
 if(!Number.isInteger(x.rating)||x.rating<1||x.rating>5)throw Error('별점 확인 필요');mapped.set(x[id],x);}
 let added=0,updated=0,unchanged=0;const keys=[...mapped.keys()];const canon=v=>Array.isArray(v)?v.map(canon):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canon(v[k])])):v??null;const stable=v=>JSON.stringify(canon(v));for(let i=0;i<keys.length;i+=100){const batch=keys.slice(i,i+100),fields=[...new Set(batch.flatMap(k=>Object.keys(mapped.get(k))))].concat('updated_at');const old=await read(db.from(table).select([...new Set(fields)].join(',')).eq('user_id',uid).in(id,batch));const prior=new Map((old||[]).map(x=>[x[id],x]));const inserts=[];for(const k of batch){const x=mapped.get(k),r=prior.get(k);if(!r){inserts.push({...x,user_id:uid});continue;}
 // A recent automatic read may never undo an existing posted reply; full explicit sync is separate.
 if((r.reply_status==='answered'||r.reply_status==='candidate')&&x.reply_status==='unanswered'){if(explicit&&x.source_data?.reply_available===true&&!String(x.reply_candidate||'').trim()){x.reply_approved=false;removed++;}else{delete x.reply_status;delete x.reply_candidate;delete x.source_data;}}

 const patch={};for(const [key,value] of Object.entries(x))if(key!==id&&stable(value)!==stable(r[key]))patch[key]=value;if(!Object.keys(patch).length){unchanged++;continue;}let q=db.from(table).update({...patch,updated_at:new Date().toISOString()}).eq('user_id',uid).eq(id,k);q=r.updated_at?q.eq('updated_at',r.updated_at):q.is('updated_at',null);const saved=await read(q.select(id).maybeSingle());if(!saved)throw Error('리뷰가 동시에 변경됨: 저장 검증 필요');updated++;}
 if(inserts.length){const saved=await read(db.from(table).insert(inserts).select(id));if(saved?.length!==inserts.length||inserts.some(x=>!saved.some(z=>z[id]===x[id])))throw Error('신규 리뷰 저장 검증 실패');added+=saved.length;}}
 if(added+updated)window.ksReviewPage57?.expire();return {ok:true,count:mapped.size,added,updated,unchanged,unknown:rows.length-mapped.size,removed};
}

function ksPcStatusSnapshot231(cfg,data,version){
 const ae=data[KS_STORE_ADS_KEY]||{},as=data[KS_STORE_ADS_STATE]||{},re=data[KS_REVIEW_CONFIG]||{},rs=data[KS_REVIEW_STATE]||{};
 const known=new Set(['ENABLED','DISABLED','PAUSED','RUNNING','RECOVERY_WAIT','DB_VERIFIED','DB_VERIFIED_PARTIAL']);
 const iso=t=>Number.isFinite(Number(t))&&Number(t)>0?new Date(Number(t)).toISOString():null;
 const item=(e,s,period)=>{const enabled=e===true,code=known.has(s?.code)?s.code:(enabled?'ENABLED':'DISABLED');const raw=String(s?.error||'');
 // Only known categories, never transmit a raw exception, page text or request URL.
 let error=null;if(raw){error=/제한|PORTAL_RESTRICTED|ACCESS_DENIED|FORBIDDEN/i.test(raw)?'포털 이용 제한 확인 필요':/로그인|인증|권한|LOGIN|AUTH|PERMISSION/i.test(raw)?'로그인·인증·권한 확인 필요':/SUMMARY_READY|AD_SUMMARY|요약 제목/.test(raw)?'광고 성과 본문 로딩 확인 실패':/PORTAL_MENU|AD_MENU/.test(raw)?'광고 메뉴 진입 확인 실패':/DATE_|날짜/.test(raw)?'날짜 선택 또는 적용 확인 필요':/DB_SAVE|저장|DB_VERIFY/.test(raw)?'서버 저장 확인 필요':code==='RECOVERY_WAIT'?'업데이트 후 다음 수집 대기':'상세 오류 확인 필요';}
 return {enabled,code,stage:s?.stage?ksStatusKo231(s.stage).slice(0,80):null,error,last_attempt:iso(s?.at),last_success:typeof s?.observed_at==='string'&&Number.isFinite(Date.parse(s.observed_at))?s.observed_at:code.startsWith('DB_VERIFIED')?iso(s?.finished_at||s?.at):null,next_target:enabled&&code!=='RUNNING'&&Number(s?.at)>0?iso(Number(s.at)+period):null};};
 return {schema:1,version,enabled:cfg.enabled===true,ads:Object.fromEntries(['coupang'].map(p=>[p,item(ae[p],as[p],KS_AD_INTERVAL)])),reviews:Object.fromEntries(['coupang'].map(p=>[p,{...item(re[p],rs[p],KS_REVIEW_PERIOD),...(['coupang'].includes(p)&&String(rs[p]?.code||'').startsWith('DB_VERIFIED')&&Number.isInteger(rs[p]?.count)&&rs[p].count>=0?{count:rs[p].count}:{}),...(p==='coupang'&&rs[p]?.coverage?.schema===2&&String(rs[p]?.code||'').startsWith('DB_VERIFIED')?{coverage:{scope:rs[p].coverage.scope,pages:rs[p].coverage.pages,complete:rs[p].coverage.complete,reason:rs[p].coverage.reason,new_count:rs[p].coverage.new_count,unknown:rs[p].coverage.unknown}}:{})}]))};
}

// Manual update build: no local supervisor or remote update polling.
importScripts('review/connection.js','review/coupang-background.js','store/status-ko-v231.js');
(()=>{const dash=APP;
chrome.runtime.onMessage.addListener((m,s,reply)=>{if(!s.url?.startsWith(dash)||!['cpQueue','cpRead','cpOpen','cpLatest','cpPending','cpAck'].includes(m.type))return; (async()=>{const url='https://store.coupangeats.com/merchant/management/reviews';if(m.type==='cpPending')return {pending:(await chrome.storage.local.get('cpPending')).cpPending||null};if(m.type==='cpAck'){const x=(await chrome.storage.local.get('cpPending')).cpPending;if(x?.id===m.list)await chrome.storage.local.remove('cpPending');return {};}if(m.type==='cpRead'){const x=await chrome.storage.local.get('cpObserved');return {reviews:Object.values(x.cpObserved||{})}}if(m.type==='cpQueue'){if(!Array.isArray(m.list)||!m.list.length||m.list.length>300||m.list.some(x=>!/^1008661:\d{4}-\d{2}-\d{2}:[A-Z0-9]+:\d{4}-\d{2}-\d{2}$/.test(x.id)||typeof x.text!=='string'||!x.text.trim()||x.text.length>300||x.text.includes('[사장님 확인 필요]')))throw Error('승인 목록 확인 필요');await chrome.storage.local.set({cpQueue:m.list});}if(m.type==='cpLatest')return ksCpBackgroundStart();const tabs=await chrome.tabs.query({url:url+'*'});if(tabs.length)await chrome.tabs.update(tabs[0].id,{active:true});else await chrome.tabs.create({url});return {count:m.list?.length||0};})().then(reply).catch(e=>reply({error:e.message}));return true});
chrome.runtime.onMessage.addListener((m,s)=>{if(!s.url?.startsWith('https://store.coupangeats.com/merchant/management/reviews')||!['cpReady','cpFailed'].includes(m.type))return;chrome.tabs.query({url:dash+'*'}).then(ts=>Promise.all(ts.map(t=>chrome.tabs.sendMessage(t.id,{type:m.type,error:m.error}).catch(()=>{}))));});

})();

