'use strict';
const APP='https://keunson-sales.github.io/keunson-sales/';
const PREFIX='ks_coupang_transfer_';
const TTL=30*60*1000, ACK='ks_coupang_transfer_ack_v1';
const orderKey=r=>[r.merchant_id,r.ordered_at.slice(0,10),r.order_id].join('|');
const isSource=url=>{try{const u=new URL(url);return u.origin==='https://store.coupangeats.com'&&u.pathname.startsWith('/merchant/management/orders/')}catch{return false}};
const isDest=url=>{try{const u=new URL(url);return u.origin==='https://keunson-sales.github.io'&&u.pathname==='/keunson-sales/'}catch{return false}};
async function purge(){const all=await chrome.storage.session.get(null);const keys=Object.keys(all).filter(k=>k.startsWith(PREFIX)&&Date.now()-Number(all[k]?.at)>TTL);if(keys.length)await chrome.storage.session.remove(keys);}
chrome.runtime.onMessage.addListener((m,sender,respond)=>{
 if(!['KS_COUPANG_PREPARE','KS_COUPANG_RECEIVE','KS_COUPANG_HANDOFF'].includes(m?.type))return false;
 (async()=>{
  if(m.type==='KS_COUPANG_PREPARE'){
   if(!sender.tab?.id||!isSource(sender.url))throw Error('허용된 쿠팡 주문 화면에서만 전송할 수 있습니다.');
   if(!Array.isArray(m.orders)||!m.orders.length)throw Error('전송할 자료가 없습니다.');
   const merchant=new URL(sender.url).pathname.match(/\/orders\/([^/]+)/)?.[1];
   if(!merchant||!m.orders.every(r=>String(r.merchant_id)===merchant))throw Error('매장 정보 불일치');
   const ack=(await chrome.storage.local.get(ACK))[ACK]||{};const orders=m.all===true?m.orders:m.orders.filter(r=>ack[orderKey(r)]!==r.captured_at);if(!orders.length)return {ok:true,message:'등록 확인된 자료와 동일합니다. 전체 재전송이 필요하면 전체 전송 버튼을 사용하세요.'};if(orders.length>2000)throw Error('1회 최대 2,000건입니다. JSON 백업 후 기간을 나눠 주세요.');const payload={version:'1.1.0',count:orders.length,orders};const serialized=JSON.stringify(payload);
   if(new TextEncoder().encode(serialized).length>7*1024*1024)throw Error('전송 파일이 너무 큽니다. JSON 저장을 사용해 주세요.');
   await purge();
   const token=crypto.randomUUID(),key=PREFIX+token;await chrome.storage.session.set({[key]:{at:Date.now(),payload,tabId:null,sourceTab:sender.tab.id}});
   try{const tab=await chrome.tabs.create({url:APP+'#ks-coupang-transfer='+token,active:true});const old=(await chrome.storage.session.get(key))[key];if(old)await chrome.storage.session.set({[key]:{...old,tabId:tab.id}});}catch(e){await chrome.storage.session.remove(key);throw e;}
   return {ok:true,message:orders.length+'건 등록용 자료 준비 완료. 경영관리 탭에서 미리보기 열기 → 저장을 눌러 주세요.'};
  }
  if(!sender.tab?.id||!isDest(sender.url)||!/^[a-f0-9-]{36}$/.test(m.token||''))throw Error('전송 주소 확인 필요');
  const key=PREFIX+m.token,entry=(await chrome.storage.session.get(key))[key];if(!entry||Date.now()-entry.at>TTL)throw Error('전송 자료가 만료되었습니다. 쿠팡 화면에서 다시 전송해 주세요.');
  if(entry.tabId!==sender.tab.id)throw Error('전송 대상 탭이 아닙니다. 잠시 후 다시 확인하세요.');
  if(m.type==='KS_COUPANG_RECEIVE')return {ok:true,payload:entry.payload};
  // Only the management site's verified-save event can acknowledge individual rows.
  if(!Array.isArray(m.confirmed)||m.confirmed.length>entry.payload.orders.length)throw Error('등록 확인 정보 오류');
  const accepted=new Map(entry.payload.orders.map(r=>[orderKey(r),r.captured_at]));const ack=(await chrome.storage.local.get(ACK))[ACK]||{};let n=0;for(const x of m.confirmed){if(accepted.get(x.key)===x.captured_at){ack[x.key]=x.captured_at;n++;}}const trimmed=Object.fromEntries(Object.entries(ack).sort((a,b)=>b[1].localeCompare(a[1])).slice(0,5000));await chrome.storage.local.set({[ACK]:trimmed});return {ok:true,confirmed:n};
 })().then(respond,e=>respond({ok:false,error:String(e?.message||e)}));return true;
});

// Only explicit user-initiated transfers from a Baemin tab to the exact management app.
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
 if(message?.type!=='KS_BAEMIN_SEND_171')return false;
 (async()=>{
  const u=new URL(sender.tab?.url||'about:blank');
  if(u.protocol!=='https:'||!(u.hostname==='baemin.com'||u.hostname.endsWith('.baemin.com')))throw Error('배민 주문 페이지에서만 전송할 수 있습니다.');
  const payload=message.payload;
  if(!Array.isArray(payload?.orders)||!payload.orders.length||payload.orders.length>2000||JSON.stringify(payload).length>12*1024*1024)throw Error('전송 데이터 크기 또는 형식 오류');
  const tabs=await chrome.tabs.query({url:'https://keunson-sales.github.io/keunson-sales/*'});
  const target=tabs.find(t=>{try{const p=new URL(t.url);return p.origin==='https://keunson-sales.github.io'&&['/keunson-sales/','/keunson-sales/index.html'].includes(p.pathname);}catch{return false;}});
  if(!target?.id)throw Error('경영관리 프로그램을 별도 탭에서 열고 로그인한 뒤 다시 보내세요.');
  const result=await chrome.scripting.executeScript({target:{tabId:target.id},world:'MAIN',func:(p)=>{
   if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))return false;
   if(!window.ksSettlement171||typeof window.ksOpenSettlement171!=='function')return false;
   window.postMessage({type:'KS_BAEMIN_SETTLEMENT_171',payload:p},location.origin);return true;
  },args:[payload]});
  if(!result?.[0]?.result)throw Error('경영관리 V14.171 이상이 필요합니다. 페이지를 새로고침하세요.');
  try{await chrome.tabs.update(target.id,{active:true});await chrome.windows.update(target.windowId,{focused:true});}catch{}
  return {ok:true};
 })().then(sendResponse,e=>sendResponse({ok:false,error:e.message}));return true;
});


chrome.action.onClicked.addListener(async tab=>{if(!tab.id||!tab.url)return;try{const u=new URL(tab.url);let p=null;if(u.protocol==='https:'){if(u.hostname==='baemin.com'||u.hostname.endsWith('.baemin.com'))p='baemin';else if(u.hostname==='store.coupangeats.com'&&u.pathname.startsWith('/merchant/management/orders/'))p='coupang';else if(u.hostname==='yogiyo.co.kr'||u.hostname.endsWith('.yogiyo.co.kr'))p='yogiyo';}if(!p)throw Error('배민·쿠팡·요기요 주문내역 화면에서 실행하세요.');await chrome.scripting.executeScript({target:{tabId:tab.id},files:[p+'/parser.js',p+'/collector.js']});await chrome.action.setBadgeText({tabId:tab.id,text:''});}catch(e){await chrome.action.setBadgeText({tabId:tab.id,text:'!'});await chrome.action.setTitle({tabId:tab.id,title:e.message});}});

chrome.runtime.onMessage.addListener((m,sender,respond)=>{if(m?.type!=='KS_YOGIYO_SEND_UNIFIED')return false;(async()=>{const u=new URL(sender.tab?.url||'about:blank');if(u.protocol!=='https:'||!(u.hostname==='yogiyo.co.kr'||u.hostname.endsWith('.yogiyo.co.kr')))throw Error('요기요 주문 페이지에서만 전송 가능합니다.');const p=m.payload;if(p?.schema!=='ks-yogiyo-settlement-v1'||!Array.isArray(p.orders)||!p.orders.length||p.orders.length>2000||JSON.stringify(p).length>4*1024*1024)throw Error('전송 형식 또는 용량 확인');const ts=await chrome.tabs.query({url:'https://keunson-sales.github.io/keunson-sales/*'});const t=ts.find(x=>{const v=new URL(x.url);return v.origin==='https://keunson-sales.github.io'&&['/keunson-sales/','/keunson-sales/index.html'].includes(v.pathname);});if(!t?.id)throw Error('경영관리 탭을 열고 로그인하세요.');const res=await chrome.scripting.executeScript({target:{tabId:t.id},world:'MAIN',func:(payload)=>{if(location.origin!=='https://keunson-sales.github.io'||!['/keunson-sales/','/keunson-sales/index.html'].includes(location.pathname))return false;const panel=document.querySelector('#ksSettlement171'),tab=panel?.querySelector('[data-mode=yogiyo]'),input=panel?.querySelector('#ks171input');if(!panel||panel.hidden||!panel.getClientRects().length||!tab||!input)return false;if(tab.getAttribute('aria-pressed')!=='true')tab.click();if(tab.getAttribute('aria-pressed')!=='true')return false;const dt=new DataTransfer();dt.items.add(new File([JSON.stringify(payload)],'yogiyo-settlement.json',{type:'application/json'}));input.files=dt.files;input.dispatchEvent(new Event('change',{bubbles:true}));return true;},args:[p]});if(!res?.[0]?.result)throw Error('경영관리 매출 → 정산분석 → 요기요를 열고 다시 전송하세요.');await chrome.tabs.update(t.id,{active:true});return {ok:true};})().then(respond,e=>respond({ok:false,error:e.message}));return true;});

// Isolated PC pilot: no platform requests.
importScripts('window-ready.js', 'pilot-worker-v234.js');

importScripts("review/connection.js", "review/coupang-background.js", "review/background-v244.js", "review/yogiyo-background.js");

importScripts("ads/baemin.js", "ads/snapshot.js", "store/ads-worker.js", "store/mobile-worker-v246.js", "store/review-worker-v238.js");
