'use strict';
// No fetch interception or business data caching. Keep the existing live web app unchanged.
self.addEventListener('install',()=>{});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('push',e=>{
  let p={};try{p=e.data?.json()||{};}catch{}
  const body=typeof p.body==='string'?p.body.slice(0,180):'경영관리에서 새로운 알림을 확인하세요.';
  e.waitUntil(self.registration.showNotification('큰손닭강정 경영관리',{body,icon:'./pwa-icon-192.png',tag:typeof p.tag==='string'?p.tag.slice(0,100):'ks-notice',data:{open:'notifications'}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const target=new URL('./?ksNotifications=1',self.registration.scope).href;
  e.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const w of windows){
      if(w.url.startsWith(self.registration.scope)){
        await w.focus();w.postMessage({type:'KS_OPEN_NOTIFICATIONS'});return;
      }
    }
    await self.clients.openWindow(target);
  })());
});