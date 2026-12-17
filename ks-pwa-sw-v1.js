'use strict';
// No fetch interception or business data caching. Keep the existing live web app unchanged.
self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
function noticeRoute(body='',tag='',kind=''){
 const x=String(body)+' '+String(tag)+' '+String(kind);
 if(['pc_offline','collection_failure','update_result'].includes(kind)||/v2:incident:|v2:update\.|collect:|pc:|매장 PC|수집 상태|수집 장애|정상 복구|업데이트 결과/i.test(x))return 'server';
 if(kind==='inventory_low'||/v2:inventory\.|실사 재고|재고 부족/i.test(x))return 'inventory';
 if(kind==='weather_alert'||/v2:weather\.|물류.*(?:예보|기상|위험)/i.test(x))return 'weather';
 if(kind==='congestion'||/v1:congestion:|매장 (?:매우 )?혼잡|매장 혼잡도 정상 복귀/.test(x))return 'congestion';
 if(['sales_goal','sales_drop'].includes(kind)||/v2:sales\.|혼잡|매출 목표|매출 급감|매출 감소 확인|sales_goal|sales_drop|congestion/i.test(x))return 'live';
 if(['daily_report','operation_schedule'].includes(kind)||/임대료|수도계량기|납부|schedule:|operation_schedule|경영실적|daily_report/i.test(x))return 'home';
 if(kind==='ad_anomaly'||/v2:ad\.|광고 효율|ad_anomaly/i.test(x))return 'ads';
 if(['low_review','new_review','reply_result','rating_change'].includes(kind)||/리뷰|답글|댓글|review|reply|별점/i.test(x)){
  if(/배민|baemin/i.test(x))return 'baemin';
  if(/쿠팡|coupang/i.test(x))return 'coupang';
  if(/요기요|yogiyo/i.test(x))return 'yogiyo';
  return 'reviews';
 }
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