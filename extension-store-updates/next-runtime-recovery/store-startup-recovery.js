'use strict';
// Dedicated local startup page; independent of the service worker.
// Only a freshly applied, verified release authorized by the local supervisor may reload.
async function ksStartupRecovery({control,wait,loadMarker,saveMarker,reload,close,version,nonce,now=()=>Date.now()}){
 if(!/^2\.0\.\d+$/.test(version||'')||!/^[a-f0-9]{32}$/.test(nonce||''))return 'INVALID';
 const allowed=c=>c?.mode==='drain'&&c.nonce===nonce&&c.recovery_version===version;
 const end=now()+14000;
 let c=await control();
 if(!allowed(c))return 'NOT_AUTHORIZED';
 while(now()<end){
  if(c.worker_verified===true){await close();return 'VERIFIED';}
  await wait(1000);c=await control();
  if(!allowed(c))return 'NOT_AUTHORIZED';
 }
 const key='ks_startup_reload_'+version;
 if(await loadMarker(key)){await close();return 'ALREADY_ATTEMPTED';}
 await saveMarker(key,{version,at:now()});
 c=await control();
 if(!allowed(c))return 'NOT_AUTHORIZED';
 if(c.worker_verified===true){await close();return 'VERIFIED';}
 if(c.worker_busy===true)return 'BUSY';
 reload();return 'RELOAD_REQUESTED';
}
async function ksStartupControl(){
 const r=await fetch('http://127.0.0.1:17386/control',{headers:{'X-Keunson-Extension':chrome.runtime.id},cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(1500)});
 if(!r.ok)throw Error('LOCAL_CONTROL_UNAVAILABLE');return r.json();
}
if(typeof chrome!=='undefined'&&typeof location!=='undefined'){
 const params=new URLSearchParams(location.search);
 void ksStartupRecovery({
  control:ksStartupControl,wait:ms=>new Promise(r=>setTimeout(r,ms)),
  loadMarker:async k=>(await chrome.storage.local.get(k))[k],
  saveMarker:async(k,v)=>chrome.storage.local.set({[k]:v}),
  reload:()=>chrome.runtime.reload(),
  close:async()=>{const t=await chrome.tabs.getCurrent();if(t?.id!=null)await chrome.tabs.remove(t.id);},
  version:params.get('version'),nonce:params.get('nonce')
 }).then(s=>{document.body.textContent='Keunson startup: '+s;},()=>{document.body.textContent='Keunson startup: verification unavailable';});
}
