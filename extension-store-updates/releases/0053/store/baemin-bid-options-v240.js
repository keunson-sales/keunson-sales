'use strict';
(()=> {
 const b=document.getElementById('ksBidPreview240'),out=document.getElementById('ksBidState240');
 if(!b||!out)return;
 const api=globalThis.KSBaeminBidCandidate240;
 const one=async(patterns,code)=>{
  const tabs=await chrome.tabs.query({url:patterns});
  const ready=tabs.filter(t=>t.id!=null&&t.status==='complete');
  if(ready.length!==1)throw Error(code);
  return ready[0];
 };
 const inject=async(tab,func,world='ISOLATED')=>{
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world,func});
  if(r?.length!==1||r[0].result===undefined)throw Error('PAGE_RESPONSE_UNVERIFIED');
  return r[0].result;
 };
 b.onclick=async()=>{
  b.disabled=true;out.textContent='검증 중 · 읽기 전용';
  try{
   if(!api)throw Error('PREVIEW_MODULE_NOT_LOADED');
   const dash=await one(['https://keunson-sales.github.io/keunson-sales/','https://keunson-sales.github.io/keunson-sales/index.html'],'MANAGEMENT_TAB_UNVERIFIED');
   const row=await inject(dash,api.readSchedule,'MAIN');
   if(!row){out.textContent='저장된 예약 일정 없음';return;}
   api.validate(row.schedule);
   const target=api.due(row.schedule);
   if(!target){out.textContent='저장된 예약 없음';return;}
   const portal=await one(['https://self.baemin.com/shops/14900649/ad/campaign','https://self.baemin.com/shops/14900649/ad/campaign/13711143'],'BAEMIN_TAB_UNVERIFIED');
   const observed=await inject(portal,api.readPortal);
   const result=api.preview(row.schedule,observed);
   const money=n=>n.toLocaleString('ko-KR')+'원';
   out.textContent='현재 '+money(result.current)+' / 예약 '+money(result.target.price)+' / 월 예산 '+money(result.monthlyBudget)+' · '+(result.code==='ALREADY_MATCHED'?'일치':'변경 필요')+' · 읽기 전용, 실제 변경 없음';
  }catch(e){out.textContent='검증 중단 · '+String(e?.message||'화면 확인 필요').slice(0,160);}
  finally{b.disabled=false;}
 };
})();
