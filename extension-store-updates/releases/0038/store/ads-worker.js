/* Owner-enabled normal-portal collector. Never proxies traffic, automates login,
 * changes ad settings, or retries an access-limited portal. */
'use strict';
const KS_STORE_ADS_KEY='ks_store_ads_config_v205', KS_STORE_ADS_STATE='ks_store_ads_state_v205';
const KS_AD_URL={baemin:'https://self.baemin.com/shops/14900649/ad/campaign/13711143',coupang:'https://store.coupangeats.com/merchant/management/cmg/?cmg_revamp=%2F'};
const KS_AD_INTERVAL=600000;
const ksDelay=ms=>new Promise(r=>setTimeout(r,ms));
function ksPortalScreen(readText=true){const t=document.body?.innerText||'';return {ok:document.readyState==='complete'&&!document.querySelector('input[type=password]')&&!/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname)&&!/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t),text:readText?t:undefined};}
async function ksAdPage(tab,func,args=[]){await pcWindowGuard(tab);const result=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func,args});if(result?.length!==1||result[0].result===undefined)throw Error('광고 화면 응답 없음');return result[0].result;}
async function ksPortalPreflight(url){const origin=new URL(url).origin;for(const t of await chrome.tabs.query({url:origin+'/*'})){const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksPortalScreen,args:[false]});if(r?.[0]?.result?.ok!==true)throw Error('접근 제한 또는 로그인/로딩 상태 확인 필요');}}
function ksAdPortalState(){const t=document.body?.innerText||'';if(/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))return 'PORTAL_RESTRICTED';if(document.querySelector('input[type=password]')||/\/(login|signin|auth)(?:\/|$)/i.test(location.pathname))return 'LOGIN_REQUIRED';if(document.readyState==='loading'||!document.body||!t.trim())return 'PAGE_LOADING';return 'READY';}
async function ksAdPreflight(url,delay=ksDelay){const origin=new URL(url).origin;for(let n=0;n<12;n++){let loading=false;for(const t of await chrome.tabs.query({url:origin+'/*'})){let state;try{const r=await chrome.scripting.executeScript({target:{tabId:t.id,frameIds:[0]},func:ksAdPortalState});state=r?.[0]?.result;}catch{state='PAGE_LOADING';}if(state==='PORTAL_RESTRICTED')throw Error('PORTAL_RESTRICTED · 실제 접근 제한 표시 · 직접 정상화 확인 필요');if(state==='LOGIN_REQUIRED')throw Error('LOGIN_REQUIRED · 로그인 화면이 열린 쿠팡 탭 확인 필요');if(state!=='READY')loading=true;}if(!loading)return;await delay(750);}throw Error('PAGE_LOADING · 열린 탭 준비 미완료 · 해당 탭 확인 필요');}

// No coordinates, network endpoints or hidden data. Only exact visible controls.
function ksCpAdControl(action){
 const norm=s=>String(s||'').replace(/[\s\u200b\ufeff]+/g,' ').trim();
 const visible=e=>e.getClientRects().length&&(e.ownerDocument?.defaultView||globalThis).getComputedStyle(e).visibility!=='hidden'&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
 const mainText=document.body?.innerText||'';if(location.origin!=='https://store.coupangeats.com'||location.pathname.replace(/\/$/,'')!=='/merchant/management/cmg'||document.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|이용이 제한|접속이 제한|비정상\s*동작|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(mainText))throw Error('쿠팡 접근 제한/로그인/페이지 확인 필요');
 // Only inspect ordinary rendered same-origin frames. Do not access cross-origin frames,
 // hidden controls, network data, or change browser visibility.
 const frames=[...document.querySelectorAll('iframe')].filter(e=>e.tagName==='IFRAME'&&visible(e));
 const docs=[document];let foreign=0;
 for(const f of frames){try{const d=f.contentDocument;if(!d||d.location.origin!==location.origin){foreign++;continue;}if(d.body)docs.push(d);}catch{foreign++;}}
 for(const d of docs){if(d.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|이용이 제한|접속이 제한|비정상\s*동작|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(d.body?.innerText||''))throw Error('쿠팡 접근 제한/로그인 확인 필요');}
 const summaryDocs=docs.filter(d=>/광고\s*성과\s*요약/.test(d.body?.innerText||''));
 if(summaryDocs.length>1)throw Error('광고 요약 영역 중복 · 직접 확인 필요');
 const doc=summaryDocs[0]||document,text=doc.body?.innerText||'';
 if(doc.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|이용이 제한|접속이 제한|비정상\s*동작|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(text))throw Error('쿠팡 접근 제한/로그인/페이지 확인 필요');
 const candidates=(predicate)=>[...doc.querySelectorAll('button,[role=button],[role=option],li,div,span')].filter(e=>visible(e)&&predicate(norm(e.innerText))&&![...e.children].some(c=>visible(c)&&predicate(norm(c.innerText))));
 const one=(pred,label)=>{const a=candidates(pred);if(a.length!==1)throw Error(label+' 고유 요소 확인 실패');return a[0];};
 const verifiedStore=()=>/(큰손\s*닭강정\s*권선점|\b1008661\b)/.test(text);
 const flat=norm(text),compact=flat.replace(/\s/g,'');
 const storeLabel=/^전체\s*매장\s*[（(]\s*1\s*개\s*[）)]$/;
 const single=/전체매장[（(]1개[）)]/.test(compact);
 const datePattern=/^(?:최근\s*7일|최근\s*30일|지난\s*주|지난\s*달|오늘)\s*[:：]\s*(?:20)?\d{2}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}\s*\.?(?:\s*[~～–-]\s*(?:20)?\d{2}\s*\.\s*\d{1,2}\s*\.\s*\d{1,2}\s*\.?)?$/;
 const heading=compact.includes('광고성과요약');
 if(action==='ready'){
  const dates=candidates(s=>datePattern.test(s));
  const today=dates.length===1&&/^오늘\s*[:：]/.test(norm(dates[0].innerText));
  return {ready:heading&&single&&dates.length===1,heading,single,dateControls:Math.min(dates.length,9),store:verifiedStore(),today,visibility:document.visibilityState||'unknown',readyState:document.readyState||'unknown',textSize:Math.min(999999,text.length),frames:frames.length,foreign,scope:doc===document?'main':'same-origin frame'};
 }
 if(action==='storeOpen'){one(s=>storeLabel.test(s),'매장 확인').click();return true;}
 if(action==='storeCheck')return {store:verifiedStore(),single};
 if(action==='storeClose'){one(s=>storeLabel.test(s),'매장 확인').click();return true;}
 if(action==='dateOpen'){one(s=>datePattern.test(s),'조회기간').click();return true;}
 if(action==='today'){one(s=>s==='오늘','오늘').click();return true;}
 if(action==='apply'){one(s=>s==='적용','적용').click();return true;}
 if(action==='read'){
  const dateNodes=candidates(s=>datePattern.test(s));
  if(dateNodes.length!==1||!/^오늘\s*[:：]/.test(norm(dateNodes[0].innerText)))return null;
  const selected=norm(dateNodes[0].innerText).match(/^오늘\s*[:：]\s*((?:20)?\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?$/);
  if(!selected)return null;
  const canonical='오늘: '+selected[1].slice(-2)+'.'+selected[2]+'.'+selected[3];
  // Use only rendered summary text. Both dates must be a single matching day.
  const title=/광고\s*성과\s*요약/g;const headings=[...flat.matchAll(title)];if(headings.length!==1)return null;
  const after=flat.slice(headings[0].index+headings[0][0].length).trim();
  const summary=after.match(/^(20\d{2})\s*\.\s*(\d{1,2})\s*\.\s*(\d{1,2})\s*\.?(?![\d~～–-])\s+(?=주문\s*수|매출|노출\s*수|클릭\s*수|비용|신규\s*고객)/);
  if(!summary)return null;
  const metricText=after.slice(summary[0].length);
  // Six visible labelled values, not numbers from the graph or elsewhere.
  const labels=[['주문수','주문\\s*수','건'],['매출','매출','원'],['노출수','노출\\s*수','(?:회|번)?'],['클릭수','클릭\\s*수','번'],['비용','비용','원'],['신규 고객','신규\\s*고객','명']];
  let rest=metricText;const seen=new Set(),out=[];
  for(let i=0;i<6;i++){
   const hits=labels.map(([label,pattern,unit])=>({label,m:rest.match(new RegExp('^'+pattern+'(?:\\s*[ⓘℹ])?\\s*([0-9][0-9,]*)\\s*'+unit+'(?=\\s|$)'))})).filter(x=>x.m);
   if(hits.length!==1||seen.has(hits[0].label))return null;
   const h=hits[0];seen.add(h.label);out.push(h.label+'\n'+h.m[0].slice(h.m[0].indexOf(h.m[1])));rest=rest.slice(h.m[0].length).trim();
  }
  return [canonical,'광고 성과 요약',summary[1]+'.'+summary[2]+'.'+summary[3],...out].join('\n');
 }
 throw Error('지원하지 않는 광고 화면 작업');
}
async function ksPollScreen(tab,fn,args,accept,{timeout=9000,interval=500,describe}={}){const until=Date.now()+timeout;let last;do{last=await ksAdPage(tab,fn,args);if(accept(last))return last;await ksDelay(interval);}while(Date.now()<until);throw Error(describe?describe(last):'광고 화면 데이터 확인 실패');}
function ksSummaryDiagnostic(r){return '요약 제목 '+(r?.heading?'있음':'없음')+' / 단일 매장 '+(r?.single?'있음':'없음')+' / 날짜 선택 '+(r?.dateControls??0)+'개 / 화면 '+(r?.visibility||'unknown')+' / 문서 '+(r?.readyState||'unknown')+' / 텍스트 '+(r?.textSize??0)+'자 / 프레임 '+(r?.frames??0)+'(외부 '+(r?.foreign??0)+') / '+(r?.scope||'unknown');}
async function ksAdRead(platform,dash){if(platform==='coupang')return ksCpRead231(dash);let tab,stage='PREFLIGHT';try{
 const url=KS_AD_URL[platform];if(!url)throw Error('지원하지 않는 플랫폼');if(platform==='coupang')await ksAdPreflight(url);else await ksPortalPreflight(url);stage='OPEN_WINDOW';tab=platform==='coupang'?await pcPreparedOrNew(dash,'coupang',url):await pcWindow(url);stage='PAGE_LOAD';await pcWaitPage(tab,url);stage='SUMMARY_READY';
 if(platform==='baemin'){let snapshot;for(let i=0;i<18;i++){const r=await ksAdPage(tab,ksPortalScreen);if(!r.ok)throw Error('배민 접근 제한 또는 로그인 확인 필요');if(r.text.includes('광고비')&&r.text.includes('우리가게클릭')){snapshot=KSBaeminAdParser.observation(KSBaeminAdParser.parseDetail(r.text,url),new Date());break;}await ksDelay(500);}if(!snapshot)throw Error('배민 광고 화면 확인 실패');return snapshot;}
 throw Error('지원하지 않는 광고 수집 플랫폼');
 }catch(e){throw Error(stage+' · '+String(e?.message||e));}finally{if(tab)await pcCloseOwned(tab);}}
async function ksStorePage(op,input){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('경영관리 주소 불일치');
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)throw Error('경영관리 준비 필요');const a=await db.auth.getSession(),user=a.data?.session?.user;if(a.error||!user?.id)throw Error('경영관리 로그인 필요');const read=async q=>{const r=await q;if(r.error)throw Error(r.error.message);return r.data;};
 if(op==='adSave'){
  const x=input.snapshot;const result=await read(db.rpc('ks_pc_save_ad_observation_v1',{p_device:input.device,p_snapshot:x}));if(!result?.ok||!['DB_SAVED','ALREADY_SAVED'].includes(result.code))throw Error('서버 광고 저장 확인 실패');
  const row=await read(db.from('ks_cloud_ad_observations_v1').select('cumulative_spend,budget,cpc,ad_sales,ad_orders,ad_impressions,ad_clicks,new_customers,kind,delta_spend').eq('user_id',user.id).eq('platform',x.platform).eq('campaign_key',x.campaign_key).eq('observed_at',x.observed_at).maybeSingle());
  const fields=x.platform==='baemin'?['cumulative_spend','budget','cpc']:['cumulative_spend','ad_sales','ad_orders','ad_impressions','ad_clicks','new_customers'];if(!row||fields.some(k=>Number(row[k])!==x[k]||row[k]===null))throw Error('광고 DB 대조 실패');return {ok:true,code:result.code,kind:row.kind,delta:row.delta_spend};
 }
 if(op==='claimReview'){const r=await read(db.rpc('ks_claim_mobile_review_job_v1',{p_device:input.device}));const j=Array.isArray(r)?r[0]:r;return j||null;}
 if(op==='verifyReviewJob'){
  const j=input.job;const current=await read(db.from('ks_mobile_review_jobs_v1').select('request_id,user_id,platform,action,items,approved,state,device_id,expires_at').eq('request_id',j.request_id).eq('user_id',user.id).maybeSingle());
  if(!current||current.state!=='running'||current.device_id!==input.device||current.approved!==true||current.action!=='register'||current.platform!==j.platform||JSON.stringify(current.items)!==JSON.stringify(j.items)||Date.parse(current.expires_at)<=Date.now())throw Error('승인 작업 변경 또는 만료');
  const b=j.platform==='baemin',table=b?'store_baemin_reviews':'store_coupang_reviews',id=b?'review_id':'review_key';const rows=await read(db.from(table).select(id+',reply_draft,reply_approved,'+(b?'answered':'reply_status')).eq('user_id',user.id).in(id,j.items.map(x=>x.id)));if(rows.length!==j.items.length||j.items.some(x=>!rows.some(r=>r[id]===x.id&&r.reply_approved===true&&r.reply_draft===x.text&&(b?r.answered===false:r.reply_status==='unanswered'))))throw Error('저장된 승인 초안 또는 답글 상태 변경');return true;
 }
 if(op==='reviewResult'){
  const j=input.job,b=j.platform==='baemin',table=b?'store_baemin_reviews':'store_coupang_reviews',id=b?'review_id':'review_key';let count=0;
  for(const x of input.verified){const approved=j.items.find(r=>r.id===x.id&&r.text===x.text);if(!approved)throw Error('승인된 답글과 확인 내용 불일치');const patch=b?{answered:true,reply_original:x.text,reply_approved:false,review_checked_at:new Date().toISOString(),updated_at:new Date().toISOString()}:{reply_status:'candidate',reply_candidate:x.text,reply_approved:false,updated_at:new Date().toISOString()};const r=await read(db.from(table).update(patch).eq('user_id',user.id).eq(id,x.id).eq('reply_draft',x.text).select(id+','+(b?'answered,reply_original':'reply_status,reply_candidate')).maybeSingle());if(!r||(b?r.answered!==true||r.reply_original!==x.text:r.reply_status!=='candidate'||r.reply_candidate!==x.text))throw Error('답글 DB 저장 확인 실패');count++;}
  return count;
 }
 if(op==='finishReview'){const j=input.job;const r=await read(db.from('ks_mobile_review_jobs_v1').update({state:input.state,finished_at:new Date().toISOString(),result:input.result}).eq('request_id',j.request_id).eq('user_id',user.id).eq('device_id',input.device).eq('state','running').select('state').maybeSingle());if(r?.state!==input.state)throw Error('작업 완료 상태 저장 확인 실패');return true;}
 throw Error('지원하지 않는 서버 작업');
}
async function ksStoreCall(tab,op,input){const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:ksStorePage,args:[op,input]});if(r?.length!==1||r[0].result===undefined)throw Error('경영관리 응답 없음');return r[0].result;}
// Select the longest-waiting enabled task, not the first platform in a fixed order.
function ksDuePlatforms(platforms,enabled,states,period,now=Date.now()){
 return platforms.filter(p=>enabled[p]===true&&(states[p]?.code==='RUNNING'||now-(states[p]?.at||0)>=period)).sort((a,b)=>(states[a]?.at||0)-(states[b]?.at||0));
}
async function ksAdTick(dash,cfg){
 const enabled=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};
 const states=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};
 const p=ksDuePlatforms(['baemin','coupang'],enabled,states,KS_AD_INTERVAL)[0];if(!p)return false;
 const save=async value=>{const current=(await chrome.storage.local.get(KS_STORE_ADS_STATE))[KS_STORE_ADS_STATE]||{};await chrome.storage.local.set({[KS_STORE_ADS_STATE]:{...current,[p]:value}});};
 const pause=async error=>{const fresh=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};await chrome.storage.local.set({[KS_STORE_ADS_KEY]:{...fresh,[p]:false}});await save({at:Date.now(),code:'PAUSED',error:String(error).slice(0,360)});};
 if(states[p]?.code==='RUNNING'){await pause('이전 실행 결과 미확인 · 상태 확인 필요');return true;}
 const started=Date.now();await save({at:started,code:'RUNNING',stage:'PORTAL_READ'});
 let stage='PORTAL_READ';try{
  const snapshot=await ksAdRead(p,dash);stage='DB_SAVE';
  const current=(await chrome.storage.local.get(KS_STORE_ADS_KEY))[KS_STORE_ADS_KEY]||{};if(current[p]!==true){await save({at:Date.now(),code:'DISABLED'});return true;}
  await save({at:started,code:'RUNNING',stage});const r=await ksStoreCall(dash,'adSave',{device:cfg.device,snapshot});
  await save({at:started,finished_at:Date.now(),code:'DB_VERIFIED',amount:snapshot.cumulative_spend,delta:r.delta,observed_at:snapshot.observed_at});
 }catch(e){await pause(stage+' · '+String(e?.message||'확인 필요'));}return true;
}
