/* GPT delegated permission settings: owner-only, requested scopes only.
 * No task execution or delegated credential is enabled by this UI. */
(()=>{
'use strict';
const scopes=[
 ['status_read','수집기 상태 확인','매장 PC 및 수집 결과 확인'],
 ['ads_collect','광고 수집','광고 자료 수집 요청'],
 ['reviews_collect','리뷰 수집','리뷰 자료 수집 요청'],
 ['approved_replies','승인된 리뷰 답글 등록','승인된 기존 초안만 등록 요청'],
 ['orders_collect','주문·정산 수집','주문 및 정산 자료 수집 요청'],
 ['baemin_bid','배민 입찰가 변경','실제 광고비에 영향을 주는 기능']
];
const table='ks_gpt_remote_preferences_v1';
const db=()=>window.__ksSharedDb||window.__ksRealtimeClient;
const make=(tag,text)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;return x};
const button=(text,fn)=>{const x=make('button',text);x.type='button';x.className='secondary';x.addEventListener('click',fn);return x};
const unwrap=r=>{if(r.error)throw Error(r.error.message||'저장 또는 조회 실패');return r.data};
async function owner(){
 const client=db();if(!client)throw Error('경영관리 연결 준비 중');
 const s=unwrap(await client.auth.getSession()),u=s?.session?.user?.id;
 if(!u||unwrap(await client.rpc('store_owner_id'))!==u)throw Error('매장 소유자 로그인 필요');
 return {client,u};
}
let dialog,status,save,clear,boxes=[],epoch=0,busy=false,loaded=false,loadedOwner=null;
function lock(){for(const x of boxes)x.disabled=busy||!loaded;save.disabled=clear.disabled=busy||!loaded;}
function message(t){status.textContent=t;}
async function read(){
 const token=++epoch;busy=true;loaded=false;loadedOwner=null;lock();message('권한 설정 조회 중…');
 for(const x of boxes)x.checked=false;
 try{
  const {client,u}=await owner();
  const row=unwrap(await client.from(table).select('requested_scopes').eq('owner_id',u).maybeSingle());
  if(token!==epoch||!dialog.open)return;
  for(const x of boxes)x.checked=(row?.requested_scopes||[]).includes(x.value);
  loaded=true;loadedOwner=u;message('저장된 설정 · 실행 연결 대기');
 }catch(e){if(token===epoch)message('조회 실패: '+e.message);}
 finally{if(token===epoch){busy=false;lock();}}
}
async function persist(removeAll){
 if(busy||!loaded)return;
 const wanted=removeAll?[]:boxes.filter(x=>x.checked).map(x=>x.value);
 if(!confirm(removeAll?'모든 원격 실행 희망 권한을 해제할까요?':'선택한 기능의 권한 설정을 저장할까요? 아직 실제 원격 실행은 연결되지 않습니다.'))return;
 const token=epoch;busy=true;lock();message('저장 중…');
 try{
  const {client,u}=await owner();
  if(u!==loadedOwner)throw Error('계정 변경됨. 메뉴를 다시 열어 주세요.');
  const row=unwrap(await client.from(table).upsert({owner_id:u,requested_scopes:wanted},{onConflict:'owner_id'}).select('requested_scopes').single());
  if(token!==epoch||!dialog.open)return;
  if(!row||wanted.length!==row.requested_scopes.length||wanted.some(x=>!row.requested_scopes.includes(x)))throw Error('저장 결과 확인 필요');
  for(const x of boxes)x.checked=wanted.includes(x.value);
  message(removeAll?'모든 희망 권한 해제 완료 · 실제 실행 미연결':'설정 저장 확인 · 실제 실행 미연결');
 }catch(e){if(token===epoch)message('저장 실패: '+e.message);}
 finally{if(token===epoch){busy=false;lock();}}
}
function open(){
 if(!dialog){
  dialog=make('dialog');dialog.id='ksGptRemotePermissionsV1';dialog.setAttribute('aria-labelledby','ksGptPermissionTitle');
  const title=make('h2','GPT 원격 실행 권한');title.id='ksGptPermissionTitle';
  const header=make('div');header.className='ksGptPermHeader';header.append(title,button('닫기',()=>dialog.close()));
  const info=make('p','현재 상태: 음성 실행 연결 전. 아래 항목은 소유자가 향후 허용할 기능을 선택하는 설정입니다. 별도 인증 연결 및 소유자 활성화 전에는 실제 수집·등록·입찰 변경을 실행하지 않습니다.');
  const fields=make('fieldset');fields.append(make('legend','기능별 희망 권한'));
  for(const [id,name,description] of scopes){
   const label=make('label'),x=make('input');x.type='checkbox';x.value=id;
   const desc=make('span');desc.append(make('strong',name),make('small',description));
   label.append(x,desc);fields.append(label);boxes.push(x);
  }
  const actions=make('div');actions.className='ksGptPermActions';save=button('설정 저장',()=>persist(false));clear=button('모두 해제',()=>persist(true));actions.append(save,clear);
  status=make('p');status.setAttribute('role','status');dialog.append(header,info,fields,actions,status);document.body.append(dialog);
  dialog.addEventListener('close',()=>{++epoch;loaded=false;loadedOwner=null;busy=false;for(const x of boxes)x.checked=false;lock();});
 }
 if(!dialog.open){dialog.showModal();void read();}
}
function mount(){
 const account=document.getElementById('account');if(!account||document.getElementById('ksGptPermissionOpen'))return;
 const b=button('GPT 원격 권한',open);b.id='ksGptPermissionOpen';account.append(b);
 const logout=document.getElementById('logout');logout?.addEventListener('click',()=>{if(dialog?.open)dialog.close()});
}
const style=make('style');style.textContent='#ksGptRemotePermissionsV1{width:min(520px,94vw);max-height:90dvh;overflow:auto;padding:18px;border:1px solid #cbd5e1;border-radius:14px;background:var(--ks-surface,#fff);color:var(--ks-text,#17243b)}#ksGptRemotePermissionsV1::backdrop{background:#0f172a66}#ksGptRemotePermissionsV1 .ksGptPermHeader,#ksGptRemotePermissionsV1 .ksGptPermActions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#ksGptRemotePermissionsV1 h2{flex:1;margin:0}#ksGptRemotePermissionsV1 p{font-size:13px;line-height:1.6}#ksGptRemotePermissionsV1 fieldset{border:0;padding:0;margin:10px 0}#ksGptRemotePermissionsV1 legend{font-size:13px;font-weight:700;margin-bottom:8px}#ksGptRemotePermissionsV1 label{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #cbd5e1;cursor:pointer}#ksGptRemotePermissionsV1 input[type=checkbox]{width:20px;height:20px;flex:0 0 20px}#ksGptRemotePermissionsV1 small{display:block;margin-top:3px;font-weight:400;line-height:1.4}#ksGptPermissionOpen{font-size:12px;white-space:nowrap}';
document.head.append(style);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();