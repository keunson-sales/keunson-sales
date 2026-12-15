'use strict';
// Optional read-only observer. No merchant navigation or mutation; one lookup per verified ad observation.
const KS_BID_OBS242='ks_baemin_bid_observer_v242';
let ksBidInFlight242=false;
function ksBidDue242(rows,now){
 if(!Array.isArray(rows)||rows.length!==7)throw Error('SCHEDULE_SHAPE');
 for(const day of rows){if(!Array.isArray(day)||day.length>48)throw Error('SCHEDULE_SHAPE');const seen=new Set();for(const r of day){if(!r||typeof r.time!=='string'||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(r.time)||seen.has(r.time))throw Error('SCHEDULE_TIME');if(typeof r.price!=='string'||!/^[1-9]\d{1,3}$/.test(r.price)||+r.price<50||+r.price>1000)throw Error('SCHEDULE_PRICE');seen.add(r.time);}}
 if(!Number.isFinite(now))throw Error('CLOCK_INVALID');
 const d=new Date(now+9*3600000),day=(d.getUTCDay()+6)%7,midnight=Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-9*3600000;
 for(let i=0;i<=7;i++)for(const r of rows[(day-i+7)%7].slice().sort((a,b)=>b.time.localeCompare(a.time))){const [h,m]=r.time.split(':').map(Number),at=midnight-i*86400000+(h*60+m)*60000;if(at<=now)return {price:+r.price,at};}return null;
}
async function ksBidDbRead242(observedAt){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))throw Error('MANAGEMENT_ORIGIN');
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)throw Error('MANAGEMENT_NOT_READY');
 const a=await db.auth.getSession(),owner=a.data?.session?.user?.id;if(a.error||!owner)throw Error('LOGIN_REQUIRED');
 const q=await db.from('ks_baemin_bid_schedule_v1').select('schedule,updated_at').eq('user_id',owner).maybeSingle();if(q.error)throw Error('SCHEDULE_READ_FAILED');
 const r=await db.from('ks_cloud_ad_observations_v1').select('cpc,observed_at').eq('user_id',owner).eq('platform','baemin').eq('campaign_key','13711143').eq('observed_at',observedAt).maybeSingle();if(r.error||!r.data)throw Error('OBSERVATION_NOT_VERIFIED');
 return {schedule:q.data?.schedule??null,revision:q.data?.updated_at??null,cpc:r.data.cpc,observed_at:r.data.observed_at};
}
async function ksBidObserve242(){
 if(ksBidInFlight242)return;ksBidInFlight242=true;let stamp=null;
 try{
  const d=await chrome.storage.local.get([KS_BID_OBS242,'ks_store_ads_state_v205','ks_store_ads_config_v205','ks_pc_pilot_config']);
  const ad=d.ks_store_ads_state_v205?.baemin,prior=d[KS_BID_OBS242];if(!d.ks_pc_pilot_config?.enabled||d.ks_store_ads_config_v205?.baemin!==true||ad?.code!=='DB_VERIFIED'||!ad.observed_at||!Number.isFinite(Date.parse(ad.observed_at))||prior?.observed_at===ad.observed_at)return;
  const tab=await pcTab();if(!tab)return;stamp=ad.observed_at;await chrome.storage.local.set({[KS_BID_OBS242]:{code:'READING',observed_at:stamp,at:Date.now(),read_only:true}});
  const r=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:ksBidDbRead242,args:[stamp]});
  const x=r?.[0]?.result;if(!x||Date.parse(x.observed_at)!==Date.parse(stamp)||x.cpc==null||!Number.isInteger(Number(x.cpc))||Number(x.cpc)<50||Number(x.cpc)>1000)throw Error('OBSERVATION_NOT_VERIFIED');
  const target=x.schedule?ksBidDue242(x.schedule,Date.parse(stamp)):null;
  const result={code:!target?'NO_SCHEDULE':target.price===Number(x.cpc)?'MATCHED':'CHANGE_REQUIRED',current:Number(x.cpc),target:target?.price??null,scheduled_at:target?new Date(target.at).toISOString():null,observed_at:stamp,at:Date.now(),read_only:true};
  await chrome.storage.local.set({[KS_BID_OBS242]:result});
 }catch(e){if(stamp)try{await chrome.storage.local.set({[KS_BID_OBS242]:{code:'PREVIEW_ERROR',error:String(e?.message||'UNKNOWN').slice(0,120),observed_at:stamp,at:Date.now(),read_only:true}});}catch{}}
 finally{ksBidInFlight242=false;}
}
