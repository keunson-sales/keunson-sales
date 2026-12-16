'use strict';
// No fetch interception or business data caching. Keep the existing live web app unchanged.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function noticeRoute(body='',tag='',kind=''){
 const x=String(body)+' '+String(tag)+' '+String(kind);
 if(/리뷰|답글|댓글|review|reply/i.test(x)&&!/수집|collect/i.test(x)){
  if(/배민|baemin/i.test(x))return 'baemin';
  if(/쿠팡|coupang/i.test(x))return 'coupang';
  if(/요기요|yogiyo/i.test(x))return 'yogiyo';
  return 'reviews';
 }
 if(/혼잡|매출 목표|매출 급감|sales_goal|sales_drop|congestion/i.test(x))return 'live';
 if(/임대료|수도계량기|납부|schedule:|operation_schedule|경영실적|daily_report/i.test(x))return 'home';
 if(/광고 효율|ad_anomaly/i.test(x))return 'ads';
 return 'notifications';
}
self.addEventListener('push',e=>{
  let p={};try{p=e.data?.json()||{};}catch{}
  const body=typeof p.body==='string'?p.body.slice(0,180):'경영관리에서 새로운 알림을 확인하세요.';
  e.waitUntil(self.registration.showNotification('큰손닭강정 경영관리',{body,icon:'./pwa-icon-192.png',tag:typeof p.tag==='string'?p.tag.slice(0,100):'ks-notice',data:{open:'notifications',route:noticeRoute(body,p.tag,p.kind)}}));
});
self.addEventListener('notificationclick',e=>{
  e.notification.close();
  const route=e.notification.data?.route||noticeRoute(e.notification.body,e.notification.tag);const url=new URL('./?ksNotifications=1',self.registration.scope);url.searchParams.set('ksNoticeRoute',route);const target=url.href;
  e.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const w of windows){
      if(w.url.startsWith(self.registration.scope)){
        await w.focus();w.postMessage({type:'KS_OPEN_NOTIFICATIONS',route});return;
      }
    }
    await self.clients.openWindow(target);
  })());
});