(()=>{
 const R=window.ksRecook14102,e=id=>document.getElementById(id),db=()=>window.__ksRealtimeClient,fmt=n=>Number(n||0).toLocaleString('ko-KR')+'원';
 const node=(tag,t)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;return x};
 const button=(t,fn,cls='secondary')=>{const x=node('button',t);x.type='button';x.className=cls;x.onclick=fn;return x};
 const field=(t,input)=>{const l=node('label',t);l.append(input);return l};
 const dialog=(title)=>{const d=node('dialog');d.className='fin-dialog';d.style.cssText='width:min(94vw,600px);max-height:85dvh;overflow:auto';d.append(node('h3',title));document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d};
 const page=e('ksCompPage60');if(!page)return;
 const section=node('section');section.id='ksRecookSection14102';section.style.marginTop='24px';const title=node('h3','재조리 관리'),hint=node('p','상품매출은 원래 판매가 · 실제 보상금은 입금일 추가 정산 · 보상 대상 재조리는 매출 주문수에 포함 · 실제 고객 주문수와 분리');hint.className='hint';
 const status=node('p','조회 대기'),wrap=node('div');wrap.className='ks-comp-table';const table=node('table'),head=table.createTHead().insertRow();for(const t of ['재조리일','플랫폼','주문번호','부담','상품매출','실제 보상금','상태','사유','관리'])head.append(node('th',t));const body=table.createTBody();wrap.append(table);
 let rows=[],limit=50,seq=0,busy=false;
 const more=button('50건 더 보기',()=>{limit+=50;draw()});more.hidden=true;
 section.append(title,hint,status,wrap,more);page.append(section);
 const open=()=>!e('app').classList.contains('hidden')&&!e('realtimeView').classList.contains('hidden')&&!page.classList.contains('ksOff46');
 async function owner(){const u=await db().auth.getSession();if(u.error||!u.data?.session?.user)throw Error('로그인 필요');return u.data.session.user.id}
 function draw(){body.replaceChildren();for(const r of rows.slice(0,limit)){const tr=body.insertRow();for(const v of [R.day(r.ordered_at),R.names[r.channel]||r.channel,button(r.order_id,()=>detail(r),'ks-comp-link'),r.burden==='store'?'가게':R.names[r.channel],fmt(R.gross(r)),r.actual_amount==null?'—':fmt(r.actual_amount),R.labels[r.status]||r.status,r.reason,button(r.status==='approved'&&!window.__storeReadOnly?.()?'처리':'상세',()=>detail(r),'ks-comp-link')]){const td=tr.insertCell();if(v instanceof Node)td.append(v);else td.textContent=v}}
 if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=9;td.textContent='조회 조건에 해당하는 재조리 내역이 없습니다.'}
 more.hidden=rows.length<=limit;
 const pending=rows.filter(r=>r.status==='approved');status.textContent=rows.length+'건 · 정산예정 '+pending.length+'건 · 재조리 상품매출 '+fmt(rows.reduce((a,r)=>a+R.gross(r),0))+' · 실제 보상금 '+fmt(rows.reduce((a,r)=>a+Number(r.actual_amount||0),0));
 }
 async function refresh(){if(!open())return;const n=++seq;status.textContent='재조리 조회 중…';try{const uid=await owner(),from=e('ksCompFrom59')?.value||R.cutoff,to=e('ksCompTo59')?.value||R.today(),platform=e('ksCompPlatform59')?.value||'all',state=e('ksCompState59')?.value||'all';const data=await R.read(db(),uid,from,to,true,true);if(n!==seq||!open())return;rows=data.filter(r=>(platform==='all'||r.channel===platform)&&(state==='all'||r.status===state)).sort((a,b)=>Date.parse(b.ordered_at)-Date.parse(a.ordered_at));limit=50;draw()}catch(x){if(n===seq)status.textContent='재조리 조회 실패: '+x.message}}
 async function notify(){R.clear();window.ksClearReadCache?.('settlement_extras');window.ksLiveDashboard1491?.invalidate();window.ksNotifySales?.();window.dispatchEvent(new Event('ks-recook-saved14102'));try{await window.ksReloadExtras58?.()}catch(x){console.warn(x)}window.ksRefreshRealtime59?.();if(open())void refresh()}
 function detail(r){if(busy)return;const d=dialog('재조리 · '+r.order_id),msg=node('p'),actions=node('div');actions.className='flex';let processing=false;const close=button('닫기',()=>{if(!processing)d.close()});d.append(close,node('p',(R.names[r.channel]||r.channel)+' · '+R.labels[r.status]),node('p','원래 상품금액 '+fmt(r.referenceGross??r.gross)+' / 재조리 상품매출 '+fmt(r._recook14102?r.gross:R.gross(r))),node('p','부담: '+(r.burden==='store'?'가게':R.names[r.channel])+' · '+r.reason),node('p','실제 보상금 '+(r.actual_amount==null?'미확정':fmt(r.actual_amount))+(r.deposit_date?' · 입금일 '+r.deposit_date:'')));
 const items=node('div');items.append(node('h4','재조리 메뉴'));for(const x of Array.isArray(r.items)?r.items:[]){items.append(node('p',String(x.name||'메뉴명 미확인')+' × '+String(x.quantity??x.qty??'미확인')));for(const o of Array.isArray(x.options)?x.options:[])items.append(node('p','└ '+String(o.name||'')))}if(!Array.isArray(r.items)||!r.items.length)items.append(node('p','원주문 메뉴 정보 미수집 또는 상세 조회 필요'));d.append(items);
 if(r.status!=='approved'||window.__storeReadOnly?.())return;
 const amount=node('input');amount.type='number';amount.min='1';amount.step='1';amount.inputMode='numeric';amount.placeholder='실제 입금액';
 const date=node('input');date.type='date';date.value=R.today();date.min=R.day(r.ordered_at);date.max=R.today();
 d.append(field('실제 보상금 (원)',amount),field('입금일',date),node('p','정산완료해도 재조리 상품매출은 원래 판매가 그대로 유지됩니다.'),msg,actions);
 async function process(action){if(processing)return;const a=Number(amount.value);if(action==='settle'&&(!Number.isSafeInteger(a)||a<=0||a>2147483647||!date.value||date.value<date.min||date.value>date.max)){msg.textContent='실제 보상금과 입금일을 확인하세요.';return}if(!confirm(action==='settle'?fmt(a)+' 실제 정산 처리? 상품매출은 유지됩니다.':'보전불가 처리? 추가 상품매출만 제외하며 원주문 및 재조리 기록은 유지합니다.'))return;
  processing=busy=true;for(const b of d.querySelectorAll('button'))b.disabled=true;
  try{const res=await db().rpc('ks_recook_v14102',{p_id:r.id,p_action:action,p_amount:action==='settle'?a:null,p_deposit_date:action==='settle'?date.value:null});if(res.error)throw Error(res.error.message);if(res.data?.status!==(action==='settle'?'settled':'rejected'))throw Error('저장 결과 확인 필요');d.close();await notify()}catch(x){msg.textContent='처리 결과 확인 필요: '+x.message}finally{processing=busy=false;for(const b of d.querySelectorAll('button'))b.disabled=false}
 }
 actions.append(button('정산완료',()=>process('settle'),'primary'),button('보전불가',()=>process('reject'),'danger'));d.addEventListener('cancel',ev=>{if(processing)ev.preventDefault()});
 }
 window.ksRecookDetail14102=async r=>{try{const uid=await owner(),date=R.day(r.ordered_at),all=await R.read(db(),uid,date,date,true,true),found=all.find(x=>x.id===r.id);if(!found)throw Error('재조리 상세를 찾지 못했습니다.');detail(found)}catch(x){alert(x.message)}};
 window.ksRecookRefresh14102=refresh;window.ksRecookNotify14102=notify;
 let visible=false;const observer=new MutationObserver(()=>{const v=open();if(v&&!visible)void refresh();if(!v&&visible)seq++;visible=v});for(const n of [page,e('realtimeView'),e('app')])observer.observe(n,{attributes:true,attributeFilter:['class']});
 for(const id of ['ksCompFrom59','ksCompTo59','ksCompPlatform59','ksCompState59'])e(id)?.addEventListener('change',()=>{if(open())void refresh()});
 window.addEventListener('ks-recook-saved14102',()=>{if(open())void refresh()});e('logout').addEventListener('click',()=>{seq++;rows=[];body.replaceChildren();R.clear()});
})();
