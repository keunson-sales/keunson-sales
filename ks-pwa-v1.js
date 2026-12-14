(()=>{
'use strict';
const groups=[["매출",[["sales_goal","매출 목표 달성"],["sales_drop","매출 급감"],["daily_report","일일 경영실적"]]],["리뷰",[["low_review","3점 이하 리뷰"],["rating_change","평균 별점 변경"],["reply_result","답글 등록 결과"],["new_review","일반 신규 리뷰"]]],["운영",[["ad_anomaly","광고 효율 이상"],["inventory_low","재고 부족"],["operation_schedule","납부 및 운영 일정"],["weather_alert","물류 기상특보"]]],["시스템",[["pc_offline","매장 PC 연결 끊김"],["collection_failure","자동수집 실패"],["update_result","업데이트 결과"]]]];
const defaults=Object.freeze({"sales_goal":true,"sales_drop":true,"daily_report":true,"low_review":true,"rating_change":true,"reply_result":true,"ad_anomaly":true,"inventory_low":true,"operation_schedule":true,"weather_alert":true,"pc_offline":true,"collection_failure":true,"new_review":false,"update_result":false,"quiet_hours":true});
const $=id=>document.getElementById(id);
let owner=null,dialog=null,registration=null,installPrompt=null,busy=false;
const regPromise='serviceWorker' in navigator?navigator.serviceWorker.register('./ks-pwa-sw-v1.js',{scope:'./'}).then(r=>registration=r).catch(()=>null):Promise.resolve(null);
function readSettings(){let r={};try{r=JSON.parse(localStorage.getItem('ks-pwa-prefs-v1:'+owner)||'{}')||{};}catch{}return Object.fromEntries(Object.keys(defaults).map(k=>[k,typeof r[k]==='boolean'?r[k]:defaults[k]]));}
function saveSettings(s){localStorage.setItem('ks-pwa-prefs-v1:'+owner,JSON.stringify(s));}
async function checkOwner(){const db=window.__ksSharedDb||window.__ksRealtimeClient;if(!db?.auth)return null;try{const a=await db.auth.getSession(),u=a.data?.session?.user?.id;if(a.error||!u)return null;const o=await db.rpc('store_owner_id');return !o.error&&o.data===u?u:null;}catch{return null;}}
function standalone(){return matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;}
function status(t){if($('ksPwaStatus'))$('ksPwaStatus').textContent=t;}
function node(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function button(label,fn,cls='secondary'){const n=node('button',label,cls);n.type='button';n.addEventListener('click',fn);return n;}
function line(key,label,prefs){const l=node('label',undefined,'ksPwaLine');l.append(node('span',label));const c=node('input');c.type='checkbox';c.checked=prefs[key];c.addEventListener('change',()=>{if(!owner)return;try{const v=readSettings();v[key]=c.checked;saveSettings(v);status('이 기기에 저장됨 · 서버 연동 전');}catch{c.checked=!c.checked;status('설정 저장 실패');}});l.append(c);return l;}
function isSignedIn(){const a=$('app');return !!a&&!a.classList.contains('hidden')&&!a.hidden;}
async function test(){if(!owner||!isSignedIn()||busy)return;busy=true;try{
 if(!('Notification'in window)||!('serviceWorker'in navigator)){status('이 브라우저에서 알림을 지원하지 않습니다. 아이폰은 홈 화면 앱에서 실행하세요.');return;}
 if(!registration?.active){status('알림 서비스 준비 중입니다. 앱을 다시 열고 테스트하세요.');return;}
 const permission=await Notification.requestPermission();if(permission!=='granted'){status('알림 권한이 허용되지 않았습니다. 아이폰 설정을 확인하세요.');return;}
 await registration.showNotification('큰손닭강정 경영관리',{body:'이 기기의 알림 표시 테스트입니다. 실제 매장 이벤트나 서버 발송이 아닙니다.',icon:'./pwa-icon-192.png',tag:'ks-local-test',data:{open:'notifications'}});
 status('기기 알림 표시 요청 완료 · 네이버 서버 원격 발송은 아직 미연결');
 }catch{status('알림 테스트 실패 · 홈 화면 앱 및 기기 권한 확인');}finally{busy=false;}}
async function open(){if(!isSignedIn())return;const u=await checkOwner();if(!isSignedIn()||!u){owner=null;return;}owner=u;
 if(dialog?.open)return;
 if(!dialog){dialog=node('dialog');dialog.id='ksPwaDialog';document.body.append(dialog);}
 dialog.replaceChildren();
 const header=node('div',undefined,'ksPwaHeader');header.append(node('h2','알림 설정'),button('닫기',()=>dialog.close()));dialog.append(header);
 dialog.append(node('p','1차 적용: 앱 설치 및 기기 알림 테스트. 네이버 서버 발송과 알림 내역은 아직 연결되지 않았습니다.','ksPwaNotice'));
 dialog.append(node('p',standalone()?'홈 화면 앱으로 실행 중':'아이폰: Safari 공유 → 홈 화면에 추가 → 앱으로 열기.'));
 const actions=node('div',undefined,'ksPwaButtons');
 if(installPrompt)actions.append(button('앱 설치',async()=>{const p=installPrompt;installPrompt=null;if(p)await p.prompt();}));
 actions.append(button('알림 표시 테스트',test),button('기본 설정 복원',()=>{try{saveSettings({...defaults});dialog.close();open();}catch{status('저장 실패');}}));dialog.append(actions);
 const p=node('p','설정은 이 기기 및 로그인 계정에 저장됩니다.');p.id='ksPwaStatus';p.setAttribute('role','status');dialog.append(p);
 const prefs=readSettings();for(const [title,items]of groups){dialog.append(node('h3',title));for(const [k,label]of items)dialog.append(line(k,label,prefs));}
 dialog.append(node('h3','야간 설정'),line('quiet_hours','00:00~07:00 일반 알림 제한',prefs),node('p','긴급 장애 및 물류 특보 제외 예정. 실제 야간 발송 제어는 서버 연동 후 적용됩니다.'));
 dialog.showModal();
}
function mount(){const host=$('ksHeaderActions');if(!host)return;let b=$('ksPwaOpen');if(!b){b=button('알림',open);b.id='ksPwaOpen';b.setAttribute('aria-label','경영관리 알림 설정');host.append(b);}b.hidden=!isSignedIn();if(!isSignedIn()){owner=null;if(dialog?.open)dialog.close();}}
function boot(){mount();const a=$('app');if(a)new MutationObserver(mount).observe(a,{attributes:true,attributeFilter:['class','hidden']});$('logout')?.addEventListener('click',()=>{owner=null;if(dialog?.open)dialog.close();});if(new URL(location.href).searchParams.has('ksNotifications')){if(isSignedIn())open();else{const ob=new MutationObserver(()=>{if(isSignedIn()){ob.disconnect();open();}});if(a)ob.observe(a,{attributes:true,attributeFilter:['class','hidden']});}}}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;});
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='KS_OPEN_NOTIFICATIONS')open();});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();