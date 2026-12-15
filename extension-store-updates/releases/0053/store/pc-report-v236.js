/* Latest owner-only PC status; no raw portal content, credentials or cumulative log. */
'use strict';
const KS_PC_REPORT231='ks_pc_latest_report_v231';
function ksPcStatusSnapshot231(cfg,data,version){
 const ae=data[KS_STORE_ADS_KEY]||{},as=data[KS_STORE_ADS_STATE]||{},re=data[KS_REVIEW_CONFIG]||{},rs=data[KS_REVIEW_STATE]||{};
 const known=new Set(['ENABLED','DISABLED','PAUSED','RUNNING','RECOVERY_WAIT','DB_VERIFIED','DB_VERIFIED_PARTIAL']);
 const iso=t=>Number.isFinite(Number(t))&&Number(t)>0?new Date(Number(t)).toISOString():null;
 const item=(e,s,period)=>{const enabled=e===true,code=known.has(s?.code)?s.code:(enabled?'ENABLED':'DISABLED');const raw=String(s?.error||'');
 // Only known categories, never transmit a raw exception, page text or request URL.
 let error=null;if(raw){error=/제한|PORTAL_RESTRICTED|ACCESS_DENIED|FORBIDDEN/i.test(raw)?'포털 이용 제한 확인 필요':/로그인|인증|권한|LOGIN|AUTH|PERMISSION/i.test(raw)?'로그인·인증·권한 확인 필요':/SUMMARY_READY|AD_SUMMARY|요약 제목/.test(raw)?'광고 성과 본문 로딩 확인 실패':/PORTAL_MENU|AD_MENU/.test(raw)?'광고 메뉴 진입 확인 실패':/DATE_|날짜/.test(raw)?'날짜 선택 또는 적용 확인 필요':/DB_SAVE|저장|DB_VERIFY/.test(raw)?'서버 저장 확인 필요':code==='RECOVERY_WAIT'?'업데이트 후 다음 수집 대기':'상세 오류 확인 필요';}
 return {enabled,code,stage:s?.stage?ksStatusKo231(s.stage).slice(0,80):null,error,last_attempt:iso(s?.at),last_success:typeof s?.observed_at==='string'&&Number.isFinite(Date.parse(s.observed_at))?s.observed_at:code.startsWith('DB_VERIFIED')?iso(s?.finished_at||s?.at):null,next_target:enabled&&code!=='RUNNING'&&Number(s?.at)>0?iso(Number(s.at)+period):null};};
 return {schema:1,version,enabled:cfg.enabled===true,ads:Object.fromEntries(['baemin','coupang'].map(p=>[p,item(ae[p],as[p],KS_AD_INTERVAL)])),reviews:Object.fromEntries(['baemin','coupang','yogiyo'].map(p=>[p,{...item(re[p],rs[p],KS_REVIEW_PERIOD),...(['baemin','coupang'].includes(p)&&String(rs[p]?.code||'').startsWith('DB_VERIFIED')&&Number.isInteger(rs[p]?.count)&&rs[p].count>=0?{count:rs[p].count}:{}),...(p==='coupang'&&rs[p]?.coverage?.schema===2&&String(rs[p]?.code||'').startsWith('DB_VERIFIED')?{coverage:{scope:rs[p].coverage.scope,pages:rs[p].coverage.pages,complete:rs[p].coverage.complete,reason:rs[p].coverage.reason,new_count:rs[p].coverage.new_count,unknown:rs[p].coverage.unknown}}:{})}]))};
}
async function ksPcReport231(tab,cfg){
 if(!cfg?.enabled||!pcValidId(cfg.device))return;
 const keys=[KS_PC_REPORT231,KS_STORE_ADS_KEY,KS_STORE_ADS_STATE,KS_REVIEW_CONFIG,KS_REVIEW_STATE];const d=await chrome.storage.local.get(keys),snapshot=ksPcStatusSnapshot231(cfg,d,chrome.runtime.getManifest().version),sig=JSON.stringify(snapshot),last=d[KS_PC_REPORT231],now=Date.now();
 if(last?.device===cfg.device&&last.sig===sig&&now-last.at<300000)return;
 if(await pcCall(tab,'collectorReport',{device:cfg.device,snapshot})===true)await chrome.storage.local.set({[KS_PC_REPORT231]:{device:cfg.device,sig,at:now}});
}
