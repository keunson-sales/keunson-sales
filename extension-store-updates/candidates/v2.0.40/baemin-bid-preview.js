'use strict';
// V2.0.40 candidate: read-only bid schedule/portal validation.
// No portal navigation, input changes, form submission, or retries.
(function(root){
 const SHOP='14900649', CAMPAIGN='13711143';
 function validate(schedule){
  if(!Array.isArray(schedule)||schedule.length!==7)throw Error('SCHEDULE_SHAPE');
  for(const day of schedule){
   if(!Array.isArray(day)||day.length>48)throw Error('SCHEDULE_SHAPE');
   const seen=new Set();
   for(const row of day){
    if(!row||typeof row.time!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(row.time)||seen.has(row.time))throw Error('SCHEDULE_TIME');
    if(typeof row.price!=='string'||!/^\d{2,4}$/.test(row.price)||!Number.isInteger(+row.price)||+row.price<50||+row.price>1000)throw Error('SCHEDULE_PRICE');
    seen.add(row.time);
   }
  }
  return true;
 }
 function due(schedule,now=Date.now()){
  validate(schedule);
  if(!Number.isFinite(now))throw Error('CLOCK_INVALID');
  const kst=new Date(now+9*3600000);
  const weekday=(kst.getUTCDay()+6)%7;
  const midnight=Date.UTC(kst.getUTCFullYear(),kst.getUTCMonth(),kst.getUTCDate())-9*3600000;
  for(let back=0;back<7;back++){
   const rows=schedule[(weekday-back+7)%7].slice().sort((a,b)=>b.time.localeCompare(a.time));
   for(const row of rows){
    const [h,m]=row.time.split(':').map(Number);
    const at=midnight-back*86400000+(h*60+m)*60000;
    if(at<=now)return {at,price:+row.price,time:row.time,weekday:(weekday-back+7)%7,key:new Date(at).toISOString()};
   }
  }
  return null;
 }
 async function readSchedule(){
  if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('DASHBOARD_ORIGIN');
  const db=window.__ksSharedDb||window.__ksRealtimeClient;
  if(!db)throw Error('DASHBOARD_NOT_READY');
  const a=await db.auth.getSession(),owner=a.data?.session?.user?.id;
  if(a.error||!owner)throw Error('LOGIN_REQUIRED');
  const r=await db.from('ks_baemin_bid_schedule_v1').select('schedule,updated_at').eq('user_id',owner).maybeSingle();
  if(r.error)throw Error('SCHEDULE_READ_FAILED');
  return r.data;
 }
 function readPortal(){
  const t=document.body?.innerText||'';
  const p=location.pathname.replace(/\/$/,'');
  if(location.origin!=='https://self.baemin.com'||!['/shops/14900649/ad/campaign','/shops/14900649/ad/campaign/13711143'].includes(p))throw Error('PORTAL_ORIGIN');
  if(document.querySelector('input[type=password]')||/10057|과도한 요청|비정상\s*동작|이용이 제한|접속이 제한|잠시\s*후 다시 시도|Too Many Requests|Access Denied|Forbidden/i.test(t))throw Error('PORTAL_RESTRICTED_OR_LOGIN');
  if(!/큰손\s*닭강정\s*권선점/.test(t)||!/\b13711143\b/.test(t)||!/광고\s*금액\s*수정/.test(t))throw Error('STORE_CAMPAIGN_OR_DIALOG_UNVERIFIED');
  const visible=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'&&!e.disabled&&!e.readOnly&&e.getAttribute('aria-disabled')!=='true';
  const one=(list,code)=>{if(list.length!==1)throw Error(code);return list[0];};
  const inputs=[...document.querySelectorAll('input[type=text]')].filter(visible);
  const bid=one(inputs.filter(e=>/^50원\s*~\s*1000원까지$/.test(e.placeholder)),'BID_INPUT_UNVERIFIED');
  const budget=one(inputs.filter(e=>/^5만\s*~\s*1000만원까지$/.test(e.placeholder)),'BUDGET_INPUT_UNVERIFIED');
  const form=bid.closest('form');
  if(!form||!form.contains(budget))throw Error('FORM_SCOPE_UNVERIFIED');
  const apply=one([...form.querySelectorAll('button[type=submit]')].filter(e=>visible(e)&&e.innerText.trim()==='적용'),'APPLY_UNVERIFIED');
  const radios=[...form.querySelectorAll('input[type=radio]:checked')];
  if(radios.length!==1)throw Error('MODE_UNVERIFIED');
  const label=radios[0].closest('label')?.innerText||[...(radios[0].labels||[])].map(x=>x.innerText).join(' ');
  if(!/수동\s*설정\s*모드/.test(label))throw Error('MANUAL_MODE_UNVERIFIED');
  const number=e=>{const s=e.value.replace(/,/g,'');if(!/^\d+$/.test(s))throw Error('AMOUNT_FORMAT');return Number(s);};
  const cpc=number(bid),monthlyBudget=number(budget);
  if(cpc<50||cpc>1000||monthlyBudget<50000||monthlyBudget>10000000)throw Error('AMOUNT_RANGE');
  return {shop:'14900649',campaign:'13711143',mode:'manual',cpc,monthlyBudget,applyReady:!!apply,dryRun:true};
 }
 function preview(schedule,portal,now=Date.now()){
  const target=due(schedule,now);
  if(!portal||portal.shop!==SHOP||portal.campaign!==CAMPAIGN||portal.mode!=='manual'||!portal.applyReady||portal.dryRun!==true||!Number.isInteger(portal.cpc)||portal.cpc<50||portal.cpc>1000||!Number.isInteger(portal.monthlyBudget)||portal.monthlyBudget<50000||portal.monthlyBudget>10000000)throw Error('PORTAL_UNVERIFIED');
  return {code:!target?'NO_SCHEDULE':target.price===portal.cpc?'ALREADY_MATCHED':'DRY_RUN_CHANGE_REQUIRED',target,current:portal.cpc,monthlyBudget:portal.monthlyBudget,dryRun:true};
 }
 const api={validate,due,readSchedule,readPortal,preview};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.KSBaeminBidCandidate240=api;
})(globalThis);
