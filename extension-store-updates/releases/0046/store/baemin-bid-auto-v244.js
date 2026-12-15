'use strict';
// Single store PC, owner-saved weekly schedule. Only normal rendered merchant controls.
// No changes to budgets, modes, ad activation, access checks or existing collector state.
const KS_BID_AUTO243='ks_baemin_bid_auto_v243',KS_BID_URL243='https://self.baemin.com/shops/14900649/ad/campaign/13711143';
let ksBidChecking243=false,ksBidPollAt243=0;
function ksBidEligible243(schedule,revision,now,prior){
 const target=schedule?ksBidDue242(schedule,now):null;
 if(!target)return {code:'NO_SCHEDULE'};
 const saved=Date.parse(revision);
 if(!Number.isFinite(saved))throw Error('SCHEDULE_REVISION_INVALID');
 if(target.at<saved||now-target.at>15*60000)return {code:'WAIT_NEXT_SLOT'};
 if(prior?.blocked||['SUBMITTING','UNCERTAIN'].includes(prior?.code))return {code:'BLOCKED'};
 if(Number(prior?.slot_ms||0)>=target.at)return {code:'ALREADY_HANDLED'};
 return {code:'DUE',target};
}
async function ksBidSchedule243(device){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)throw Error('MANAGEMENT_NOT_READY');
 const a=await db.auth.getSession(),owner=a.data?.session?.user?.id;if(a.error||!owner)throw Error('LOGIN_REQUIRED');
 const d=await db.from('ks_pc_transfer_pilot_v1').select('device_id,enabled').eq('owner_id',owner).eq('device_id',device).maybeSingle();if(d.error||!d.data||d.data.enabled!==true)throw Error('DEVICE_NOT_ENABLED');
 const q=await db.from('ks_baemin_bid_schedule_v1').select('schedule,updated_at').eq('user_id',owner).maybeSingle();if(q.error)throw Error('SCHEDULE_READ_FAILED');
 return {schedule:q.data?.schedule??null,revision:q.data?.updated_at??null};
}
function ksBidPortal243(action,args={}){
 const text=document.body?.innerText||'';
 if(location.origin!=='https://self.baemin.com'||!['/shops/14900649/ad/campaign','/shops/14900649/ad/campaign/13711143'].includes(location.pathname.replace(/\/$/,'')))throw Error('PORTAL_ORIGIN');
 if(document.querySelector('input[type=password]')||/10057|과도한 요청|요청이 너무 많|서비스 이용이 일시적으로 제한|접속이 제한|요청 한도|비정상\s*동작|이용이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(text))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const norm=s=>String(s||'').replace(/\s+/g,' ').trim(),visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none',active=e=>visible(e)&&!e.disabled&&!e.readOnly&&e.getAttribute('aria-disabled')!=='true';
 const identity=()=>/큰손\s*닭강정\s*권선점/.test(text)||location.pathname.replace(/\/$/,'')==='/shops/14900649/ad/campaign/13711143';
 if(!identity()||(!/\b13711143\b/.test(text)&&!location.pathname.endsWith('/13711143')))throw Error('STORE_CAMPAIGN_UNVERIFIED');
 const title=/광고\s*금액\s*수정/;
 // Post-submit inspection is distinct from edit validation. Do not assume every modal closes.
 if(action==='postState'||action==='confirm'){
  const positive=/^(?:확인|적용|변경|수정|적용하기|변경하기|수정하기|예)$/;
  const negative=/^(?:취소|아니요|돌아가기)$/;
  const prompt=/(?:광고\s*금액|클릭당\s*(?:희망\s*)?광고\s*금액|입찰가|희망가).{0,100}(?:변경|수정|적용|설정).{0,65}(?:하시겠|할까요|하겠|하시나요|하시겠습니까|진행하시|하시려|맞나요|확인해)/;
  const btns=[...document.querySelectorAll('button,[role=button]')].filter(e=>visible(e)&&!e.closest('[aria-hidden=true],[inert]'));
  const inputs=[...document.querySelectorAll('input[type=text]')].filter(visible);
  const bids=inputs.filter(e=>/^50원\s*~\s*1000원까지$/.test(e.placeholder));
  const budgets=inputs.filter(e=>/^5만\s*~\s*1000만원까지$/.test(e.placeholder));
  const num=e=>Number(String(e?.value??'').replace(/,/g,''));
  const retained=bids.length===1&&budgets.length===1&&num(bids[0])===args.target&&num(budgets[0])===args.budget;
  const isBtn=e=>active(e)&&!e.closest('[aria-hidden=true],[inert]')&&getComputedStyle(e).pointerEvents!=='none';
  const valid=[];
  for(const b of btns.filter(e=>isBtn(e)&&positive.test(norm(e.innerText)))){
   for(let p=b.parentElement,i=0;p&&p!==document.body&&p!==document.documentElement&&i<8;p=p.parentElement,i++){
    const t=norm(p.innerText),within=btns.filter(e=>p.contains(e));
    if(!t||t.length>1100)break;
    if(within.filter(e=>negative.test(norm(e.innerText))&&isBtn(e)).length!==1||within.filter(e=>positive.test(norm(e.innerText))&&isBtn(e)).length!==1)continue;
    if(!prompt.test(t)||/약관|동의|본인\s*인증|자동\s*결제|결제\s*수단|광고\s*(?:종료|중단|해지)|스마트\s*모드로\s*변경/.test(t))break;
    if([...p.querySelectorAll('input')].some(visible))break;
    const targetShown=new RegExp('(?:^|[^0-9,])'+String(args.target)+'\\s*원').test(t);
    const labelled=[...t.matchAll(/(?:클릭당\s*(?:희망\s*)?광고\s*금액|입찰가|희망가)\s*[:：]?\s*(\d[\d,]*)\s*원/g)].map(m=>Number(m[1].replace(/,/g,'')));
    const money=[...t.matchAll(/월\s*예산\s*[:：]?\s*(\d[\d,]*)\s*원/g)].map(m=>Number(m[1].replace(/,/g,'')));
    if((!retained&&!targetShown)||labelled.some(n=>n!==args.target)||money.some(n=>n!==args.budget))break;
    valid.push({b,signature:t.slice(0,400)+'|'+norm(b.innerText)});break;
   }
  }
  const v=valid.length===1?valid[0]:null;
  if(action==='confirm'){
   if(!v||v.signature!==args.signature)throw Error('CONFIRMATION_CHANGED_OR_UNVERIFIED');
   v.b.click();return true;
  }
  if(v)return {code:'CONFIRM_READY',signature:v.signature};
  const dialogs=[...document.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].filter(e=>visible(e)&&!e.closest('[aria-hidden=true],[inert]'));
  const possible=btns.filter(e=>positive.test(norm(e.innerText))&&isBtn(e)).length;
  // Do not click a generic confirmation or a browser security/login prompt.
  if(dialogs.some(e=>!bids.some(b=>e.contains(b)))||valid.length>1)return {code:'UNRECOGNIZED_DIALOG',dialogs:Math.min(dialogs.length,9),buttons:Math.min(possible,9)};
  if(bids.length||budgets.length)return {code:'EDIT_STILL_OPEN',dialogs:Math.min(dialogs.length,9),buttons:Math.min(possible,9)};
  return {code:'DETAIL_VISIBLE',dialogs:Math.min(dialogs.length,9)};
 }
 if(action==='open'){
  if(title.test(text)&&[...document.querySelectorAll('input[type=text]')].some(e=>visible(e)&&/^50원\s*~\s*1000원까지$/.test(e.placeholder)))throw Error('EDIT_ALREADY_OPEN');
  const exact=/^(?:입찰가 변경|광고 금액 수정|광고금액 수정|광고 금액 변경|광고금액 변경|희망가 변경|클릭당 희망 광고금액 변경|희망 광고금액 변경)$/;
  const candidates=[...document.querySelectorAll('button,[role=button]')].filter(e=>active(e)&&exact.test(norm(e.innerText)));
  let matches=candidates;
  if(!matches.length){matches=[...document.querySelectorAll('button,[role=button]')].filter(e=>{if(!active(e)||norm(e.innerText)!=='변경')return false;let p=e.parentElement;for(let i=0;p&&i<3;i++,p=p.parentElement){const s=norm(p.innerText);if(s.length<500&&/클릭당\s*(?:희망\s*)?광고금액|입찰가|희망가/.test(s)&&!/(?:월 예산|카테고리|광고 노출)/.test(s))return true;}return false;});}
  if(matches.length!==1)throw Error('EDIT_BUTTON_UNVERIFIED');
  matches[0].click();return true;
 }
 const inputs=[...document.querySelectorAll('input[type=text]')].filter(active);
 const bids=inputs.filter(e=>/^50원\s*~\s*1000원까지$/.test(e.placeholder)),budgets=inputs.filter(e=>/^5만\s*~\s*1000만원까지$/.test(e.placeholder));
 if(action==='dialogClosed')return !bids.length&&!budgets.length&&![...document.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].some(visible);
 if(bids.length!==1||budgets.length!==1||!title.test(text))throw Error('EDIT_DIALOG_UNVERIFIED');
 const bid=bids[0],budget=budgets[0];let scope=bid.parentElement;
 while(scope&&scope!==document.body&&(!scope.contains(budget)||![...scope.querySelectorAll('button[type=submit]')].some(e=>visible(e)&&norm(e.innerText)==='적용')||!title.test(scope.innerText||'')))scope=scope.parentElement;
 if(!scope||scope===document.body||scope===document.documentElement)throw Error('EDIT_SCOPE_UNVERIFIED');
 const radios=[...scope.querySelectorAll('input[type=radio]:checked')];if(radios.length!==1)throw Error('MODE_UNVERIFIED');
 let manual=false;const r=radios[0];
 const label=norm(r.closest('label')?.innerText||[...(r.labels||[])].map(e=>e.innerText).join(' '));if(/수동 설정 모드/.test(label)&&!/스마트 모드/.test(label))manual=true;
 for(let p=r.parentElement,i=0;!manual&&p&&p!==scope&&i<5;i++,p=p.parentElement){const s=norm(p.innerText);if(/수동 설정 모드/.test(s)&&!/스마트 모드/.test(s))manual=true;}
 if(!manual)throw Error('MANUAL_MODE_UNVERIFIED');
 const buttons=[...scope.querySelectorAll('button[type=submit]')].filter(e=>active(e)&&norm(e.innerText)==='적용');
 const num=e=>{const s=String(e.value).replace(/,/g,'');if(!/^\d+$/.test(s))throw Error('AMOUNT_FORMAT');return Number(s);};
 const cpc=num(bid),monthly=num(budget);
 if(cpc<50||cpc>1000||monthly<50000||monthly>10000000)throw Error('AMOUNT_RANGE');
 if(action==='read')return {cpc,budget:monthly,mode:'manual',ready:buttons.length===1};
 if(!Number.isInteger(args.target)||args.target<50||args.target>1000||monthly!==args.budget)throw Error('BUDGET_OR_TARGET_MISMATCH');
 if(action==='fill'){
  if(cpc!==args.before)throw Error('CURRENT_CPC_CHANGED');
  const setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')?.set;if(!setter)throw Error('INPUT_SETTER_UNVERIFIED');
  bid.focus();setter.call(bid,String(args.target));bid.dispatchEvent(new Event('input',{bubbles:true}));bid.dispatchEvent(new Event('change',{bubbles:true}));bid.blur();return true;
 }
 if(action==='submit'){
  if(cpc!==args.target||buttons.length!==1)throw Error('SUBMIT_FIELDS_UNVERIFIED');
  buttons[0].click();return true;
 }
 throw Error('UNKNOWN_ACTION');
}
async function ksBidScreen243(tab,action,args={}){
 await pcWindowGuard(tab);const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},func:ksBidPortal243,args:[action,args]});if(r?.length!==1||r[0].result===undefined)throw Error('BID_SCREEN_UNCONFIRMED');return r[0].result;
}
async function ksBidDetail243(tab){
 await pcWindowGuard(tab);const t=await chrome.tabs.get(tab.id);if(t.status!=='complete'||new URL(t.url).pathname!=='/shops/14900649/ad/campaign/13711143')throw Error('DETAIL_NOT_READY');
 const r=await ksAdPage(tab,ksPortalScreen);if(!r.ok)throw Error('PORTAL_RESTRICTED_OR_LOGIN');
 const x=KSBaeminAdParser.observation(KSBaeminAdParser.parseDetail(r.text,KS_BID_URL243),new Date());
 if(String(x.campaign_key)!=='13711143'||!Number.isInteger(x.cpc)||x.cpc<50||x.cpc>1000||!Number.isInteger(x.budget)||x.budget<50000||x.budget>10000000)throw Error('DETAIL_UNVERIFIED');
 return {cpc:x.cpc,budget:x.budget};
}
async function ksBidWait243(read,accept,ms=9000){
 const end=Date.now()+ms;let last;do{try{last=await read();if(accept(last))return last;}catch(e){if(/RESTRICT|LOGIN|ORIGIN|MINIMIZED|ACTIVATED/.test(String(e?.message||'')))throw e;last=null;}await ksDelay(400);}while(Date.now()<end);throw Error('BID_SCREEN_NOT_READY');
}
async function ksBidReadSchedule243(dash,cfg){
 const result=await Promise.race([chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksBidSchedule243,args:[cfg.device]}),new Promise((_,reject)=>setTimeout(()=>reject(Error('SCHEDULE_TIMEOUT')),6000))]);if(result?.length!==1||!result[0].result)throw Error('SCHEDULE_RESPONSE_UNVERIFIED');return result[0].result;
}
// Recover only the explicitly reviewed 2026-12-15 16:30 slot; never replay it.
function ksBidManualMatch244(prior,observed){
 return prior?.code==='UNCERTAIN'&&prior.blocked===true&&prior.slot_ms===1797319800000&&prior.error==='BID_SCREEN_NOT_READY'&&prior.target===540&&prior.budget===3000000&&observed&&Number(observed.cpc)===540&&Number(observed.budget)===3000000&&Date.parse(observed.observed_at)>Number(prior.at);
}
async function ksBidRecoveryRead244(device,stamp){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)throw Error('MANAGEMENT_NOT_READY');
 const a=await db.auth.getSession(),owner=a.data?.session?.user?.id;if(a.error||!owner)throw Error('LOGIN_REQUIRED');
 const d=await db.from('ks_pc_transfer_pilot_v1').select('device_id,enabled').eq('owner_id',owner).eq('device_id',device).maybeSingle();
 if(d.error||d.data?.enabled!==true)throw Error('DEVICE_NOT_ENABLED');
 const r=await db.from('ks_cloud_ad_observations_v1').select('cpc,budget,observed_at').eq('user_id',owner).eq('platform','baemin').eq('campaign_key','13711143').eq('observed_at',stamp).maybeSingle();
 if(r.error||!r.data)throw Error('RECOVERY_OBSERVATION_UNVERIFIED');return r.data;
}
async function ksBidRecoverManual244(dash,cfg,prior,ad){
 if(prior?.slot_ms!==1797319800000||prior?.error!=='BID_SCREEN_NOT_READY'||!ad?.observed_at||Date.parse(ad.observed_at)<=Number(prior.at))return null;
 const r=await chrome.scripting.executeScript({target:{tabId:dash.id,frameIds:[0]},world:'MAIN',func:ksBidRecoveryRead244,args:[cfg.device,ad.observed_at]});
 const observed=r?.[0]?.result;
 if(!ksBidManualMatch244(prior,observed))return null;
 return {automatic:true,code:'REVIEWED',blocked:false,slot_ms:prior.slot_ms,scheduled_at:prior.scheduled_at,current:540,target:540,budget:3000000,observed_at:observed.observed_at,at:Date.now(),stage:'MANUAL_MATCH_VERIFIED'};
}
async function ksBidAutoTick243(){
 if(ksBidChecking243||Date.now()-ksBidPollAt243<55000)return;
 ksBidChecking243=true;ksBidPollAt243=Date.now();let tab,state=null,submitted=false;
 const save=async x=>{state=x;await chrome.storage.local.set({[KS_BID_AUTO243]:x});};
 try{
  const d=await chrome.storage.local.get([KS_BID_AUTO243,'ks_pc_pilot_config','ks_store_ads_config_v205','ks_store_ads_state_v205']),cfg=d.ks_pc_pilot_config;let prior=d[KS_BID_AUTO243];
  if(prior?.code==='SUBMITTING'){await save({...prior,code:'UNCERTAIN',blocked:true,error:'PREVIOUS_SUBMIT_UNCONFIRMED',at:Date.now()});return;}
  if(!cfg?.enabled||!pcValidId(cfg.device)||d.ks_store_ads_config_v205?.baemin!==true||d.ks_store_ads_state_v205?.baemin?.code!=='DB_VERIFIED')return;
  if(pcBusy||globalThis.ksBaeminReviewBusy?.()||ksCpStarting||await ksCpRead()||(await chrome.storage.session.get('bulk')).bulk?.active)return;
  const dash=await pcTab();if(!dash)return;
  if(prior?.blocked){const recovered=await ksBidRecoverManual244(dash,cfg,prior,d.ks_store_ads_state_v205.baemin);if(!recovered)return;await save(recovered);prior=recovered;state=null;}
  const row=await ksBidReadSchedule243(dash,cfg),now=Date.now(),decision=ksBidEligible243(row.schedule,row.revision,now,prior);
  if(decision.code!=='DUE'){
   if(!prior&&['NO_SCHEDULE','WAIT_NEXT_SLOT'].includes(decision.code))await save({code:decision.code,at:now,automatic:true});
   return;
  }
  const target=decision.target,base={automatic:true,slot_ms:target.at,scheduled_at:new Date(target.at).toISOString(),target:target.price,at:now};
  await save({...base,code:'CHECKING',stage:'PREFLIGHT'});
  await ksPortalPreflight(KS_BID_URL243);
  tab=await pcWindow(KS_BID_URL243);await pcWaitPage(tab,KS_BID_URL243);
  const before=await ksBidWait243(()=>ksBidDetail243(tab),x=>!!x);
  if(before.cpc===target.price){await save({...base,code:'ALREADY_MATCHED',current:before.cpc,budget:before.budget,at:Date.now()});return;}
  await save({...base,code:'CHECKING',stage:'OPEN_EDIT',current:before.cpc,budget:before.budget});
  await ksBidScreen243(tab,'open');
  const edit=await ksBidWait243(()=>ksBidScreen243(tab,'read'),x=>!!x&&x.ready);
  if(edit.cpc!==before.cpc||edit.budget!==before.budget||edit.mode!=='manual')throw Error('EDIT_VALUES_MISMATCH');
  const args={before:before.cpc,budget:before.budget,target:target.price};
  await save({...base,code:'CHECKING',stage:'FILL_CPC',current:before.cpc,budget:before.budget});
  await ksBidScreen243(tab,'fill',args);
  const filled=await ksBidWait243(()=>ksBidScreen243(tab,'read'),x=>x?.ready&&x.cpc===target.price&&x.budget===before.budget,2500);
  if(filled.mode!=='manual')throw Error('MODE_UNVERIFIED');
  const fresh=await ksBidReadSchedule243(dash,cfg),latest=ksBidEligible243(fresh.schedule,fresh.revision,Date.now(),null),freshConfig=await chrome.storage.local.get(['ks_pc_pilot_config','ks_store_ads_config_v205']);
  if(fresh.revision!==row.revision||latest.code!=='DUE'||latest.target.at!==target.at||latest.target.price!==target.price||freshConfig.ks_pc_pilot_config?.enabled!==true||freshConfig.ks_store_ads_config_v205?.baemin!==true)throw Error('SCHEDULE_OR_CONFIG_CHANGED');
  await save({...base,code:'SUBMITTING',stage:'CLICK_APPLY',current:before.cpc,budget:before.budget,at:Date.now()});submitted=true;
  await ksBidScreen243(tab,'submit',args);
  await save({...state,stage:'POST_APPLY',at:Date.now()});
  // Recognize a separate, explicitly bid-related confirmation if present.
  // Never use a generic OK button, never repeat the first Apply click.
  let post=null,confirmed=false;
  const deadline=Date.now()+20000;
  do{
   post=await ksBidScreen243(tab,'postState',args);
   if(post?.code==='DETAIL_VISIBLE')break;
   if(post?.code==='CONFIRM_READY'){
    if(confirmed){await ksDelay(700);continue;}
    const verify=await ksBidReadSchedule243(dash,cfg),due=ksBidEligible243(verify.schedule,verify.revision,Date.now(),null),config=await chrome.storage.local.get(['ks_pc_pilot_config','ks_store_ads_config_v205']);
    if(verify.revision!==row.revision||due.code!=='DUE'||due.target.at!==target.at||due.target.price!==target.price||config.ks_pc_pilot_config?.enabled!==true||config.ks_store_ads_config_v205?.baemin!==true)throw Error('SCHEDULE_OR_CONFIG_CHANGED');
    await save({...state,stage:'CLICK_CONFIRM',post_state:post.code,at:Date.now()});confirmed=true;
    await ksBidScreen243(tab,'confirm',{...args,signature:post.signature});
    await save({...state,stage:'AFTER_CONFIRM',at:Date.now()});
   }
   await ksDelay(700);
  }while(Date.now()<deadline);
  // For an unverified open confirmation, do not accept or click it. A single ordinary read-back
  // can still establish whether the requested value is already saved.
  await save({...state,stage:'READBACK',post_state:post?.code||'UNKNOWN',confirm_clicked:confirmed,at:Date.now()});
  await pcWindowGuard(tab);await chrome.tabs.reload(tab.id);await pcWaitPage(tab,KS_BID_URL243);
  let lastRead=null,after;try{after=await ksBidWait243(async()=>{lastRead=await ksBidDetail243(tab);return lastRead;},x=>x?.cpc===target.price&&x.budget===before.budget,15000);}catch(e){if(String(e?.message||'')!=='BID_SCREEN_NOT_READY')throw e;throw Error('READBACK_MISMATCH_'+(post?.code||'UNKNOWN')+'_'+(lastRead?.cpc??'UNKNOWN'));}
  await save({...base,code:'APPLIED_VERIFIED',stage:'READBACK_VERIFIED',post_state:post?.code||'UNKNOWN',confirm_clicked:confirmed,before:before.cpc,current:after.cpc,budget:after.budget,at:Date.now()});
 }catch(e){
  if(state){const error=String(e?.message||'UNKNOWN').slice(0,120);try{await save({...state,code:submitted?'UNCERTAIN':'FAILED_NO_WRITE',blocked:submitted||/RESTRICT|LOGIN|ACCESS|접근 제한|로그인/.test(error),error,at:Date.now()});}catch{}}
  else console.warn('Optional bid schedule check failed',e?.name);
 }finally{if(tab)await pcCloseOwned(tab).catch(()=>{});ksBidChecking243=false;}
}
