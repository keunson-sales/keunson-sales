'use strict';
// Independent, restricted device credential. Secret and pending payloads are held in
// extension-origin IndexedDB, never exposed to portal or dashboard content scripts.
const KS_V2_URL='https://yeabulnezsjvhlvifjbp.supabase.co';
const KS_V2_PAIRED='ks_v2_paired_v261';
let ksV2DbPromise;
function ksV2Db(){if(!ksV2DbPromise)ksV2DbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('ks-coupang-device-v261',1);r.onupgradeneeded=()=>r.result.createObjectStore('local');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(Error('DEVICE_LOCAL_STORAGE'));}).catch(e=>{ksV2DbPromise=null;throw e;});return ksV2DbPromise;}
async function ksV2Local(key,mode='get',value){const db=await ksV2Db();return new Promise((resolve,reject)=>{const tx=db.transaction('local',mode==='get'?'readonly':'readwrite'),s=tx.objectStore('local');const r=mode==='get'?s.get(key):mode==='delete'?s.delete(key):s.put(value,key);let v; r.onsuccess=()=>v=r.result;tx.oncomplete=()=>resolve(v);tx.onabort=tx.onerror=()=>reject(Error('DEVICE_LOCAL_STORAGE'));});}
const ksV2Hex=buf=>Array.from(new Uint8Array(buf),x=>x.toString(16).padStart(2,'0')).join('');
function ksV2PublicKey(k){if(typeof k!=='string')return false;if(/^sb_publishable_[A-Za-z0-9_-]+$/.test(k))return true;try{return k.split('.').length===3&&JSON.parse(atob(k.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon';}catch{return false;}}
async function ksV2PairPage(device,hash){
 if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))return {ok:false,code:'OWNER_LOGIN_REQUIRED'};
 const db=window.__ksRealtimeClient||window.__ksSharedDb;if(!db)return {ok:false,code:'MANAGEMENT_NOT_READY'};
 try{const a=await db.auth.getSession(),uid=a.data?.session?.user?.id;if(a.error||!uid)return {ok:false,code:'OWNER_LOGIN_REQUIRED'};const o=await db.rpc('store_owner_id');if(o.error||o.data!==uid)return {ok:false,code:'OWNER_REQUIRED'};
 const url=String(db.supabaseUrl||'').replace(/\/$/,'');const key=db.supabaseKey;
 if(url!=='https://yeabulnezsjvhlvifjbp.supabase.co'||typeof key!=='string'||key.startsWith('sb_secret_'))return {ok:false,code:'PROJECT_UNVERIFIED'};
 if(!key.startsWith('sb_publishable_')){try{if(JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role!=='anon')return {ok:false,code:'PUBLIC_KEY_REQUIRED'};}catch{return {ok:false,code:'PUBLIC_KEY_REQUIRED'};}}
 const r=await db.rpc('ks_v2_coupang_pair_v1',{p_device:device,p_hash:hash});return r.error||r.data?.ok!==true?{ok:false,code:'DEVICE_PAIR_FAILED'}:{ok:true,key};
 }catch{return {ok:false,code:'DEVICE_PAIR_FAILED'};}
}
async function ksV2Pair(){
 if(pcBusy)throw Error('수집 작업 중입니다. 완료 후 연결하세요.');
 const cfg=(await chrome.storage.local.get(PC_CONFIG))[PC_CONFIG]||{};if(!pcValidId(cfg.device))cfg.device=crypto.randomUUID();
 await chrome.storage.local.set({[PC_CONFIG]:cfg});
 const tab=await pcTab();if(!tab)throw Error('경영관리 관리자 로그인 탭을 한 번 열어 주세요.');
 const token=ksV2Hex(crypto.getRandomValues(new Uint8Array(32))),hash=ksV2Hex(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token)));
 const r=(await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:ksV2PairPage,args:[cfg.device,hash]}))?.[0]?.result;
 if(!r?.ok||!ksV2PublicKey(r.key))throw Error(r?.code||'DEVICE_PAIR_FAILED');
 await ksV2Local('credential','put',{device:cfg.device,key:r.key,token});
 await chrome.storage.local.set({[KS_V2_PAIRED]:{device:cfg.device,at:Date.now()}});
 return true;
}
async function ksV2Credential(device){const x=await ksV2Local('credential');return x?.device===device&&ksV2PublicKey(x.key)&&/^[a-f0-9]{64}$/.test(x.token||'')?x:null;}
async function ksV2Call(device,op,data={}){
 const c=await ksV2Credential(device);if(!c)throw Error('DEVICE_PAIR_REQUIRED');
 const {device:ignored,...payload}=data;const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),20000);
 try{const headers={'apikey':c.key,'Content-Type':'application/json'};if(!c.key.startsWith('sb_publishable_'))headers.Authorization='Bearer '+c.key;
 const r=await fetch(KS_V2_URL+'/rest/v1/rpc/ks_v2_coupang_device_v1',{method:'POST',headers,body:JSON.stringify({p_device:device,p_token:c.token,p_op:op,p_data:payload}),signal:ctrl.signal,redirect:'error',cache:'no-store',credentials:'omit'});
 if(!r.ok){let x={};try{x=await r.json();}catch{}if(r.status===401||r.status===403||x.code==='42501')throw Error('DEVICE_AUTH_REQUIRED');const code=String(x.message||'');if(['stale observation','invalid snapshot','conflicting observation','EXPLICIT_SYNC_NOT_APPROVED','REVIEW_FORMAT','AD_DB_VERIFY_FAILED','DEVICE_PAYLOAD_INVALID'].includes(code))throw Error('DEVICE_DB_REVIEW_REQUIRED: '+code);throw Error('DEVICE_DB_UNAVAILABLE '+r.status);}
 return await r.json();
 }catch(e){if(String(e?.message||'').startsWith('DEVICE_'))throw e;throw Error('DEVICE_NETWORK_UNAVAILABLE');}finally{clearTimeout(timer);}
}
// One durable outstanding batch per type. Never replace an unacknowledged batch.
async function ksV2Persist(device,op,data){
 const key='pending:'+op,existing=await ksV2Local(key);if(existing)throw Error('DEVICE_PENDING_SAVE');
 if(new TextEncoder().encode(JSON.stringify(data)).length>1800000)throw Error('DEVICE_PAYLOAD_TOO_LARGE');
 const entry={device,op,data};await ksV2Local(key,'put',entry);
 return ksV2Deliver(key,entry);
}
async function ksV2Deliver(key,entry){
 const r=await ksV2Call(entry.device,entry.op,entry.data);
 if(!r?.ok||(entry.op==='adSave'&&!['DB_SAVED','ALREADY_SAVED'].includes(r.code))||(entry.op==='reviewSave'&&r.added+r.updated+r.unchanged!==r.count))throw Error('DEVICE_DB_VERIFY_FAILED');
 await ksV2Local(key,'delete');return r;
}
async function ksV2FlushPending(cfg){
 for(const op of ['adSave','reviewSave']){
 const key='pending:'+op,x=await ksV2Local(key);if(!x)continue;
 if(x.device!==cfg.device)throw Error('DEVICE_PENDING_OWNER_MISMATCH');
 // An interrupted explicit sync must not undo a posted reply without its live command.
 if(op==='reviewSave'&&x.data.explicitSync){x.data.explicitSync=false;await ksV2Local(key,'put',x);}
 const r=await ksV2Deliver(key,x);
 const now=Date.now();if(op==='adSave'){const a=x.data.snapshot;await chrome.storage.local.set({[KS_STORE_ADS_STATE]:{coupang:{at:Date.parse(a.observed_at)||now,finished_at:now,code:'DB_VERIFIED',amount:a.cumulative_spend,delta:r.delta,observed_at:a.observed_at}}});}
 else{const c=x.data.coverage;const complete=c?.complete===true&&Number(c.unknown||0)===0&&r.unknown===0;await chrome.storage.local.set({[KS_REVIEW_STATE]:{coupang:{at:Date.parse(x.data.observed_at)||now,finished_at:now,observed_at:x.data.observed_at,code:complete?'DB_VERIFIED':'DB_VERIFIED_PARTIAL',...r,coverage:c}}});}
 }
}
async function ksV2OwnerReady(tab){if(!tab)return false;try{return (await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'MAIN',func:async()=>{try{const db=window.__ksRealtimeClient||window.__ksSharedDb;const a=await db.auth.getSession();return !!a.data?.session?.user?.id&&!a.error;}catch{return false;}}}))?.[0]?.result===true;}catch{return false;}}
