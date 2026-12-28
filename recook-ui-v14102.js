(()=>{
 const R=window.ksRecook14102,e=id=>document.getElementById(id),db=()=>window.__ksRealtimeClient,fmt=n=>Number(n||0).toLocaleString('ko-KR')+'원';
 const isFuture212=r=>r.status==='settled'&&!!r.deposit_date&&r.deposit_date>R.today(),state212=r=>isFuture212(r)?'정산확정 · '+r.deposit_date+' 입금예정':(R.labels[r.status]||r.status),matches212=(r,s)=>s==='all'||(s==='approved'?(r.status==='approved'||isFuture212(r)):s==='settled'?r.status==='settled'&&!isFuture212(r):r.status===s);
 const recookPending=r=>['unsubmitted','pending'].includes(r.status),recookProcessable=r=>r.burden==='platform'&&['unsubmitted','pending','approved'].includes(r.status),recookDisplayGross=r=>recookPending(r)?fmt(r.referenceGross??r.gross)+' (미반영)':fmt(R.gross(r));
 const node=(tag,t)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;return x};
 const button=(t,fn,cls='secondary')=>{const x=node('button',t);x.type='button';x.className=cls;x.onclick=fn;return x};
 const field=(t,input)=>{const l=node('label',t);l.append(input);return l};
 const dialog=(title)=>{const d=node('dialog');d.className='fin-dialog';d.style.cssText='width:min(94vw,600px);max-height:85dvh;overflow:auto';d.append(node('h3',title));document.body.append(d);d.addEventListener('close',()=>d.remove());d.showModal();return d};
 const page=e('ksCompPage60');if(!page)return;
 const section=node('section');section.id='ksRecookSection14102';section.style.marginTop='24px';const title=node('h3','재조리 관리'),hint=node('p','상품매출은 원래 판매가 · 실제 보상금은 입금일 추가 정산 · 보상 대상 재조리는 매출 주문수에 포함 · 실제 고객 주문수와 분리');hint.className='hint';
 const status=node('p','조회 대기'),wrap=node('div');wrap.className='ks-comp-table';const table=node('table'),head=table.createTHead().insertRow();for(const t of ['재조리일','플랫폼','주문번호','부담','상품매출','확정 보상금','상태','사유','관리'])head.append(node('th',t));const body=table.createTBody();wrap.append(table);
 let rows=[],limit=50,seq=0,busy=false;
 const more=button('50건 더 보기',()=>{limit+=50;draw()});more.hidden=true;
 section.append(title,hint,status,wrap,more);page.append(section);
 const open=()=>!e('app').classList.contains('hidden')&&!e('realtimeView').classList.contains('hidden')&&!page.classList.contains('ksOff46');
 async function owner(){const u=await db().auth.getSession();if(u.error||!u.data?.session?.user)throw Error('로그인 필요');return u.data.session.user.id}
 function draw(){body.replaceChildren();for(const r of rows.slice(0,limit)){const tr=body.insertRow();for(const v of [R.day(r.ordered_at),R.names[r.channel]||r.channel,button(r.order_id,()=>detail(r),'ks-comp-link'),r.burden==='store'?'가게':R.names[r.channel],recookDisplayGross(r),r.actual_amount==null?'—':fmt(r.actual_amount),state212(r),r.reason,button(recookProcessable(r)&&!window.__storeReadOnly?.()?'처리':'상세',()=>detail(r),'ks-comp-link')]){const td=tr.insertCell();if(v instanceof Node)td.append(v);else td.textContent=v}}
 if(!rows.length){const td=body.insertRow().insertCell();td.colSpan=9;td.textContent='조회 조건에 해당하는 재조리 내역이 없습니다.'}
 more.hidden=rows.length<=limit;
 const pending=rows.filter(r=>r.status==='approved'||isFuture212(r));status.textContent=rows.length+'건 · 정산예정 '+pending.length+'건 · 재조리 상품매출 '+fmt(rows.reduce((a,r)=>a+R.gross(r),0))+' · 실제 보상금 '+fmt(rows.reduce((a,r)=>a+(isFuture212(r)?0:Number(r.actual_amount||0)),0));
 }
 async function refresh(){if(!open())return;const n=++seq;status.textContent='재조리 조회 중…';try{const uid=await owner(),from=e('ksCompFrom59')?.value||R.cutoff,to=e('ksCompTo59')?.value||R.today(),platform=e('ksCompPlatform59')?.value||'all',state=e('ksCompState59')?.value||'all';const data=await R.read(db(),uid,from,to,true,true);if(n!==seq||!open())return;rows=data.filter(r=>!String(r.id).startsWith('resend:')&&(platform==='all'||r.channel===platform)&&matches212(r,state)).sort((a,b)=>Date.parse(b.ordered_at)-Date.parse(a.ordered_at));limit=50;draw()}catch(x){if(n===seq)status.textContent='재조리 조회 실패: '+x.message}}
 async function notify(){R.clear();window.ksClearReadCache?.('settlement_extras');window.ksLiveDashboard1491?.invalidate();window.ksNotifySales?.();window.dispatchEvent(new Event('ks-recook-saved14102'));try{await window.ksReloadExtras58?.()}catch(x){console.warn(x)}window.ksRefreshRealtime59?.();if(open())void refresh()}
 function detail(r){if(busy)return;const d=dialog('재조리 · '+r.order_id),msg=node('p'),actions=node('div');actions.className='flex';let processing=false;const close=button('닫기',()=>{if(!processing)d.close()});d.append(close,node('p',(R.names[r.channel]||r.channel)+' · '+state212(r)),node('p','원래 상품금액 '+fmt(r.referenceGross??r.gross)+' / 재조리 상품매출 '+fmt(r._recook14102?r.gross:R.gross(r))),node('p','부담: '+(r.burden==='store'?'가게':R.names[r.channel])+' · '+r.reason),node('p',(isFuture212(r)?'확정 보상금 ':'보상금 ')+(r.actual_amount==null?(r.status==='settled'?'합산 지급 · 개별 금액 미확인 (기타정산 참조)':'미확정'):fmt(r.actual_amount))+(r.deposit_date?(isFuture212(r)?' · 입금예정일 ':' · 입금일 ')+r.deposit_date:'')));
 const items=node('div');items.append(node('h4','재조리 메뉴'));for(const x of Array.isArray(r.items)?r.items:[]){items.append(node('p',String(x.name||'메뉴명 미확인')+' × '+String(x.quantity??x.qty??'미확인')));for(const o of Array.isArray(x.options)?x.options:[])items.append(node('p','└ '+String(o.name||'')))}if(!Array.isArray(r.items)||!r.items.length)items.append(node('p','원주문 메뉴 정보 미수집 또는 상세 조회 필요'));d.append(items);
 if(!recookProcessable(r)||window.__storeReadOnly?.())return;
 const amount=node('input');amount.type='number';amount.min='1';amount.step='1';amount.inputMode='numeric';amount.placeholder='확정 보상금';
 const date=node('input');date.type='date';date.value=R.today();date.min=R.day(r.ordered_at);
 if(r.status==='approved')d.append(field('확정 보상금 (원)',amount),field('입금일 / 입금예정일',date),node('p','정산완료해도 재조리 상품매출은 원래 판매가 그대로 유지됩니다.'));else d.append(node('p','신청 전·검토중에는 추가 매출 및 매출 주문수를 반영하지 않습니다. 실제 플랫폼 신청 또는 보상 승인 사실을 확인한 경우에만 상태를 변경하세요.'));d.append(msg,actions);
 async function process(action){if(processing)return;const a=Number(amount.value);if(action==='settle'&&(!Number.isSafeInteger(a)||a<=0||a>2147483647||!date.value||date.value<date.min)){msg.textContent='실제 보상금과 입금일을 확인하세요.';return}if(!confirm(action==='settle'?(date.value>R.today()?fmt(a)+' · '+date.value+' 입금예정 등록? 상품매출은 유지됩니다.':fmt(a)+' 정산 처리? 상품매출은 유지됩니다.'):action==='submit'?'실제로 플랫폼에 정산 신청을 완료했나요? 경영관리 상태만 검토중으로 변경합니다.':action==='approve'?'플랫폼의 실제 보상 승인을 확인했나요? 정산예정으로 변경하고 재조리 상품매출과 매출 주문수 1건을 반영합니다.':'플랫폼의 보전불가 결과를 확인했나요? 원주문 및 재조리 기록은 유지합니다.'))return;
  processing=busy=true;for(const b of d.querySelectorAll('button'))b.disabled=true;
  try{const res=await db().rpc('ks_recook_v14102',{p_id:r.id,p_action:action,p_amount:action==='settle'?a:null,p_deposit_date:action==='settle'?date.value:null});if(res.error)throw Error(res.error.message);if(res.data?.status!==({settle:'settled',reject:'rejected',submit:'pending',approve:'approved'}[action]))throw Error('저장 결과 확인 필요');d.close();await notify()}catch(x){msg.textContent='처리 결과 확인 필요: '+x.message}finally{processing=busy=false;for(const b of d.querySelectorAll('button'))b.disabled=false}
 }
 const save212=button('정산완료',()=>process('settle'),'primary');date.addEventListener('change',()=>{save212.textContent=date.value>R.today()?'입금예정 등록':'정산완료'});if(r.status==='approved')actions.append(save212);else{if(r.status==='unsubmitted')actions.append(button('신청 완료 확인 → 검토중',()=>process('submit')));actions.append(button('보상 승인 확인 → 정산예정',()=>process('approve'),'primary'));}actions.append(button('보전불가',()=>process('reject'),'danger'));d.addEventListener('cancel',ev=>{if(processing)ev.preventDefault()});
 }
 window.ksRecookDetail14102=async r=>{try{if(String(r.id).startsWith('resend:')){const uid=await owner();const result=await db().from('coupang_resend_details_v14135').select('review_key,occurred_at,original_order_id,original_ordered_at,status,actual_amount,deposit_date,resend_order_id,reference_gross,recognized_gross,items').eq('owner_id',uid).eq('review_key',String(r.id).slice(7)).single();if(result.error)throw result.error;resendDetail(result.data);return;}const uid=await owner(),date=R.day(r.ordered_at),all=await R.read(db(),uid,date,date,true,true),found=all.find(x=>x.id===r.id);if(!found)throw Error('재조리 상세를 찾지 못했습니다.');detail(found)}catch(x){alert(x.message)}};

 // V14.134: zero-price Coupang re-delivery never enters the sales or customer-order aggregation.
 const resendSection=node('section');resendSection.id='ksResendSection14134';resendSection.style.marginTop='24px';
 const resendStatus=node('p','조회 대기'),resendWrap=node('div');resendWrap.className='ks-comp-table';
 const resendTable=node('table'),resendHead=resendTable.createTHead().insertRow();
 for(const t of ['재발송 발생일','플랫폼','원주문번호','상품매출','확정 보상금','상태','관리'])resendHead.append(node('th',t));
 const resendBody=resendTable.createTBody();resendWrap.append(resendTable);
 const resendHint=node('p','오배달 재발송 · 고객 추가 결제 0원 · 원주문 연결 후 보상 대상 상품매출 및 매출 주문수 반영 · 실제 고객 주문수 제외');resendHint.className='hint';
 let resendRows=[],resendSeq=0,resendLimit=50;
 const resendMore=button('50건 더 보기',()=>{resendLimit+=50;drawResends()});resendMore.hidden=true;
 resendSection.append(node('h3','쿠팡이츠 오배달 재발송 관리'),resendHint,resendStatus,resendWrap,resendMore);page.append(resendSection);
 function drawResends(){
  resendBody.replaceChildren();
  for(const r of resendRows.slice(0,resendLimit)){const tr=resendBody.insertRow();for(const v of [R.day(r.occurred_at),'쿠팡이츠',(r.original_order_id||'연결 필요')+(r.resend_order_id?' → '+r.resend_order_id:''),r.reference_gross==null?'연결 필요':fmt(r.recognized_gross),r.actual_amount==null?(r.status==='settled'?'합산 지급':'미확정'):fmt(r.actual_amount),state212(r),button(r.status==='approved'&&!window.__storeReadOnly?.()?'처리':'상세',()=>resendDetail(r),'ks-comp-link')]){const td=tr.insertCell();if(v instanceof Node)td.append(v);else td.textContent=v}}
  if(!resendRows.length){const td=resendBody.insertRow().insertCell();td.colSpan=7;td.textContent='조회 조건에 해당하는 재발송 내역이 없습니다.'}
  resendMore.hidden=resendRows.length<=resendLimit;
  resendStatus.textContent='재발송 조리 '+resendRows.length+'건 · 정산예정 '+resendRows.filter(r=>r.status==='approved'||isFuture212(r)).length+'건 · 실제 보상금 '+fmt(resendRows.reduce((a,r)=>a+(isFuture212(r)?0:Number(r.actual_amount||0)),0));
 }
 async function refreshResends(){
  if(!open())return;const seq=++resendSeq;resendStatus.textContent='재발송 조회 중…';
  try{const uid=await owner(),from=e('ksCompFrom59')?.value||R.cutoff,to=e('ksCompTo59')?.value||R.today(),platform=e('ksCompPlatform59')?.value||'all',state=e('ksCompState59')?.value||'all';
   if(platform!=='all'&&platform!=='coupang'){resendRows=[];drawResends();return}
   if(!from||!to||from>to)throw Error('조회 기간 확인 필요');
   const end=new Date(Date.parse(to+'T00:00:00+09:00')+86400000).toISOString(),all=[];
   for(let offset=0;offset<10000;offset+=500){let q=db().from('coupang_resend_details_v14135').select('review_key,occurred_at,original_order_id,original_ordered_at,status,actual_amount,deposit_date,resend_order_id,reference_gross,recognized_gross').eq('owner_id',uid).gte('occurred_at',new Date(from+'T00:00:00+09:00').toISOString()).lt('occurred_at',end).order('occurred_at',{ascending:false}).order('review_key').range(offset,offset+499);if(state==='approved')q=q.or('status.eq.approved,and(status.eq.settled,deposit_date.gt.'+R.today()+')');else if(state==='settled')q=q.eq('status','settled').lte('deposit_date',R.today());else if(state!=='all')q=q.eq('status',state);const res=await q;if(res.error)throw res.error;all.push(...(res.data||[]));if((res.data||[]).length<500)break;}
   if(seq!==resendSeq||!open())return;resendRows=all;resendLimit=50;drawResends();
  }catch(x){if(seq===resendSeq)resendStatus.textContent='재발송 조회 실패: '+x.message}
 }
 function resendDetail(r){
  if(busy)return;const d=dialog('쿠팡이츠 오배달 재발송'),msg=node('p'),actions=node('div');let processing=false;
  const close=button('닫기',()=>{if(!processing)d.close()});
  d.append(close,node('p','발생: '+new Date(r.occurred_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})),node('p','원주문: '+(r.original_order_id||'연결 필요')),node('p','재주문: '+(r.resend_order_id||'번호 미확인')),node('p','상품매출 '+(r.reference_gross==null?'원주문 연결 필요':fmt(r.recognized_gross))+' · 고객 추가 결제 0원 · 고객 주문수 추가 없음 · 재발송 조리 1건'),node('p','상태: '+(state212(r))+' · 실제 보상금 '+(r.actual_amount==null?(r.status==='settled'?'합산 지급 · 개별 금액 미확인 (기타정산 참조)':'미확정'):fmt(r.actual_amount))+(r.deposit_date?(isFuture212(r)?' · 입금예정일 ':' · 입금일 ')+r.deposit_date:'')));
  if(r.status!=='approved'||window.__storeReadOnly?.())return;
  const order=node('input');order.type='text';order.maxLength=80;order.value=r.original_order_id||'';order.placeholder='쿠팡 원주문번호';
  const amount=node('input');amount.type='number';amount.min='1';amount.step='1';amount.inputMode='numeric';amount.placeholder='확정 보상금';
  const date=node('input');date.type='date';date.value=R.today();date.min=R.day(r.occurred_at);
  async function process(action){
   if(processing)return;const a=Number(amount.value);
   if(action==='link'&&!order.value.trim()){msg.textContent='원주문번호를 입력하세요.';return}
   if(action==='settle'&&(!Number.isSafeInteger(a)||a<=0||a>2147483647||!date.value||date.value<date.min)){msg.textContent='실제 입금액과 입금일을 확인하세요.';return}
   if(!confirm(action==='link'?'이 원주문번호로 연결하고 해당 상품매출을 반영할까요?':action==='settle'?(date.value>R.today()?fmt(a)+' · '+date.value+' 입금예정으로 등록할까요?':fmt(a)+' 입금액을 추가 정산금으로 등록할까요? 기존 상품매출은 변경하지 않습니다.'):'보전불가로 처리할까요? 추가 상품매출은 제외하고 재발송 기록은 유지합니다.'))return;
   processing=busy=true;for(const b of d.querySelectorAll('button'))b.disabled=true;
   try{const res=await db().rpc('ks_coupang_resend_v14134',{p_review_key:r.review_key,p_action:action,p_order_id:action==='link'?order.value.trim():null,p_amount:action==='settle'?a:null,p_deposit_date:action==='settle'?date.value:null});if(res.error)throw res.error;if(res.data?.review_key!==r.review_key||action==='settle'&&res.data.status!=='settled'||action==='reject'&&res.data.status!=='rejected'||action==='link'&&res.data.original_order_id!==order.value.trim())throw Error('저장 결과 확인 필요');d.close();await notify();window.dispatchEvent(new Event('ks-resend-saved14134'));}catch(x){msg.textContent='처리 실패: '+x.message}finally{processing=busy=false;for(const b of d.querySelectorAll('button'))b.disabled=false}
  }
  d.append(field('원주문번호 (선택 · 발생 전 48시간 이내)',order),button('원주문 연결',()=>process('link')),field('확정 보상금 (원)',amount),field('입금일 / 입금예정일',date),node('p','상품매출은 내부 관리용 원래 판매가 · 정산완료 시 실제 보상금만 추가 정산 및 손익에 반영'),msg,actions);
  actions.className='flex';const save212=button('정산완료',()=>process('settle'),'primary');date.addEventListener('change',()=>{save212.textContent=date.value>R.today()?'입금예정 등록':'정산완료'});actions.append(save212,button('보전불가',()=>process('reject'),'danger'));d.addEventListener('cancel',ev=>{if(processing)ev.preventDefault()});
 }
 window.addEventListener('ks-resend-saved14134',()=>{if(open())void refreshResends()});
 let resendVisible=false;const resendObserver=new MutationObserver(()=>{const v=open();if(v&&!resendVisible)void refreshResends();if(!v&&resendVisible)resendSeq++;resendVisible=v});for(const n of [page,e('realtimeView'),e('app')])resendObserver.observe(n,{attributes:true,attributeFilter:['class']});
 // Shared filters are applied together by the unified list.
 e('logout').addEventListener('click',()=>{resendSeq++;resendRows=[];resendBody.replaceChildren()});
 window.ksRecookRefresh14102=refresh;window.ksRecookNotify14102=notify;
 let visible=false;const observer=new MutationObserver(()=>{const v=open();if(v&&!visible)void refresh();if(!v&&visible)seq++;visible=v});for(const n of [page,e('realtimeView'),e('app')])observer.observe(n,{attributes:true,attributeFilter:['class']});
 // Shared filters are applied together by the unified list.
 window.addEventListener('ks-recook-saved14102',()=>{if(open())void refresh()});e('logout').addEventListener('click',()=>{seq++;rows=[];body.replaceChildren();R.clear()});

 // Unified display only. Keep existing query, detail dialogs, RPCs and sales rules.
 const cancelBody=e('ksCompRows58'),cancelStatus=e('ksCompStatus58'),cancelMore=e('ksCompMore58'),filters=page.querySelector('.ks-comp-filters');
 if(!cancelBody||!cancelStatus||!cancelMore||!filters)return;
 const cancelWrap=cancelBody.closest('.ks-comp-table');if(!cancelWrap)return;
 const unified=node('section');unified.id='ksCompUnifiedView';unified.style.marginTop='12px';
 const summary=node('p','조회 대기');summary.setAttribute('role','status');
 const explanation=node('p','취소 보전 및 재조리·재발송을 함께 관리합니다. 정산예정 대상 금액은 실제 보상금이 아닙니다. 신청 전·검토중·가게 부담 재조리는 상품매출 제외.');explanation.className='hint';
 const kindSelect=node('select');kindSelect.id='ksCompUnifiedKind';kindSelect.setAttribute('aria-label','처리 유형');
 for(const [value,label] of [['all','전체'],['cancel','취소 보전'],['recook','재조리'],['resend','오배달 재발송']]){const op=node('option',label);op.value=value;kindSelect.append(op)}
 filters.prepend(field('처리 유형',kindSelect));
 const tableWrap=node('div');tableWrap.className='ks-comp-table';
 const mergedTable=node('table');mergedTable.style.minWidth='1080px';const mergedHead=mergedTable.createTHead().insertRow();
 for(const h of ['발생일','유형','플랫폼','주문번호','부담','대상 금액','확정 보상금','상태','사유','관리'])mergedHead.append(node('th',h));
 const mergedBody=mergedTable.createTBody();tableWrap.append(mergedTable);
 let unifiedLimit=50,queued=false;
 const unifiedMore=button('50건 더 보기',()=>{unifiedLimit+=50;if(['all','cancel'].includes(kindSelect.value)&&!cancelMore.hidden&&!cancelMore.disabled)cancelMore.click();renderUnified()});unifiedMore.hidden=true;
 unified.append(explanation,summary,tableWrap,unifiedMore);page.append(unified);
 const style=node('style');style.textContent=`
 #ksCompPage60 .ksCompUnifiedSource{display:none!important}
 #ksCompUnifiedView td:nth-child(4),#ksCompUnifiedView td:nth-child(5){text-align:center!important}
 #ksCompUnifiedView td:nth-child(6),#ksCompUnifiedView td:nth-child(7){text-align:right!important;white-space:nowrap!important;min-width:92px!important;font-variant-numeric:tabular-nums}
 #ksCompUnifiedView td:nth-child(8){text-align:center}
 #ksCompUnifiedView td:nth-child(9){text-align:left;white-space:normal;overflow-wrap:anywhere;min-width:145px;max-width:240px}
 #ksCompUnifiedView td:nth-child(10){text-align:center}
 #ksCompUnifiedView td:nth-child(2){font-weight:600}
 #ksCompUnifiedView tr[data-state="unsubmitted"] td:nth-child(8),#ksCompUnifiedView tr[data-state="pending"] td:nth-child(8){color:var(--ks-warning,#b45309)}
 #ksCompUnifiedView tr[data-state="approved"] td:nth-child(8){color:var(--ks-blue,#2563eb)}
 #ksCompUnifiedView tr[data-state="settled"] td:nth-child(8){color:#15803d}
 #ksCompUnifiedView tr[data-state="rejected"] td:nth-child(8){color:#b91c1c}
 `;document.head.append(style);
 for(const source of [cancelWrap,cancelStatus,cancelMore,section,resendSection])source.classList.add('ksCompUnifiedSource');
 const parseMoney=txt=>{const t=String(txt||'').trim();return /^-?[\d,]+원$/.test(t)?Number(t.replace(/[^\d-]/g,'')):null};
 const rawText=cell=>String(cell?.textContent||'').trim();
 const forward=cell=>{const copy=node('span');for(const x of cell.childNodes)copy.append(x.cloneNode(true));const src=[...cell.querySelectorAll('button')],dst=[...copy.querySelectorAll('button')];dst.forEach((b,i)=>b.onclick=()=>{if(src[i]&&!src[i].disabled)src[i].click()});return copy};
 const reasonCell=value=>{const t=String(value||'').trim();if(!t)return '—';if(Array.from(t).length<=36)return t;const d=node('details');d.className='ks-comp-reason';d.append(node('summary',Array.from(t).slice(0,36).join('')+'…'),node('p',t));return d};
 function cancelRecords(){
  return [...cancelBody.rows].filter(tr=>tr.cells.length===8).map((tr,i)=>{const c=[...tr.cells],state=c[5].querySelector('[data-state]')?.dataset.state||'';
   return {kind:'cancel',date:rawText(c[0]),ordinal:i,state,target:parseMoney(rawText(c[3])),actual:parseMoney(rawText(c[4])),values:[rawText(c[0]),'취소 보전',rawText(c[1]),forward(c[2]),'—',rawText(c[3]),rawText(c[4]),forward(c[5]),forward(c[6]),forward(c[7])]};});
 }
 function recookRecords(){return rows.map((r,i)=>{const future=isFuture212(r),date=R.day(r.ordered_at),state=future?'approved':r.status,target=R.gross(r);
  return {kind:'recook',date,ordinal:i,state,target,actual:r.actual_amount==null?null:Number(r.actual_amount),values:[date,'재조리',R.names[r.channel]||r.channel,button(r.order_id,()=>detail(r),'ks-comp-link'),r.burden==='store'?'가게':R.names[r.channel],recookDisplayGross(r),r.actual_amount==null?'—':fmt(r.actual_amount),state212(r),reasonCell(r.reason),button(recookProcessable(r)&&!window.__storeReadOnly?.()?'처리':'상세',()=>detail(r),'ks-comp-link')]};});}
 function resendRecords(){return resendRows.map((r,i)=>{const date=R.day(r.occurred_at),state=isFuture212(r)?'approved':r.status,target=r.reference_gross==null?null:Number(r.recognized_gross);
  return {kind:'resend',date,ordinal:i,state,target,actual:r.actual_amount==null?null:Number(r.actual_amount),values:[date,'오배달 재발송','쿠팡이츠',button((r.original_order_id||'연결 필요')+(r.resend_order_id?' → '+r.resend_order_id:''),()=>resendDetail(r),'ks-comp-link'),'쿠팡이츠',target==null?'연결 필요':fmt(target),r.actual_amount==null?(r.status==='settled'?'합산 지급':'—'):fmt(r.actual_amount),state212(r),r.status==='settled'&&r.actual_amount==null?'오배달 재발송 · 합산 지급 (기타정산 참조)':'오배달 재발송',button(r.status==='approved'&&!window.__storeReadOnly?.()?'처리':'상세',()=>resendDetail(r),'ks-comp-link')]};});}
 function renderUnified(){
  if(!open())return;
  mergedBody.replaceChildren();
  if(cancelStatus.textContent==='조회 조건 변경'){summary.textContent='조회 조건 변경 · 조회 버튼을 눌러주세요.';unifiedMore.hidden=true;return;}
  const wanted=kindSelect.value;
  const selected=[['cancel',cancelStatus,cancelRecords],['recook',status,recookRecords],['resend',resendStatus,resendRecords]].filter(([k])=>wanted==='all'||wanted===k);
  const pendingSources=selected.filter(([,st])=>/조회 중|조회 대기|인증 확인/.test(st.textContent||''));
  const failedSources=selected.filter(([,st])=>/실패|연결되지 않았습니다|설치 필요/.test(st.textContent||''));
  const ready=selected.filter(x=>!pendingSources.includes(x)&&!failedSources.includes(x));
  const all=ready.flatMap(([, ,fn])=>fn()).sort((a,b)=>b.date.localeCompare(a.date)||a.kind.localeCompare(b.kind)||a.ordinal-b.ordinal);
  for(const r of all.slice(0,unifiedLimit)){const tr=mergedBody.insertRow();tr.dataset.state=r.state;for(const v of r.values){const td=tr.insertCell();if(v instanceof Node)td.append(v);else td.textContent=v}}
  if(!all.length){const td=mergedBody.insertRow().insertCell();td.colSpan=10;td.textContent=pendingSources.length?'조회 중…':failedSources.length?'조회 오류 · 다시 조회해 주세요.':'조회 조건에 해당하는 내역이 없습니다.'}
  const waiting=all.filter(r=>r.state==='approved'),confirmed=all.filter(r=>r.state==='settled'),checking=all.filter(r=>['pending','appeal'].includes(r.state)),unsubmitted=all.filter(r=>r.state==='unsubmitted');
  const targets=waiting.reduce((n,r)=>n+(r.actual??r.target??0),0),paid=confirmed.reduce((n,r)=>n+(r.actual??0),0);
  const moreCancel=['all','cancel'].includes(wanted)&&!cancelMore.hidden;
  summary.textContent=all.length+'건 조회 · 신청 전 '+unsubmitted.length+'건 · 검토중 '+checking.length+'건 · 정산예정 '+waiting.length+'건 / '+fmt(targets)+' · 정산완료 '+confirmed.length+'건 / '+fmt(paid)+(confirmed.some(r=>r.actual==null)?' · 합산 지급건은 기타정산 별도 확인':'')+(waiting.some(r=>r.actual==null&&r.target==null)?' · 금액 미확인 포함':'')+(moreCancel?' · 조회된 내역 기준':'')+(pendingSources.length?' · 일부 조회 중':'')+(failedSources.length?' · '+failedSources.map(([,st])=>st.textContent).join(' / '):'');
  unifiedMore.hidden=all.length<=unifiedLimit&&!moreCancel;unifiedMore.disabled=moreCancel&&cancelMore.disabled;
 }
 function scheduleUnified(){if(queued)return;queued=true;queueMicrotask(()=>{queued=false;renderUnified()})}
 const observerUnified=new MutationObserver(scheduleUnified);
 for(const n of [cancelBody,cancelStatus,cancelMore,status,resendStatus])observerUnified.observe(n,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['hidden','disabled']});
 kindSelect.addEventListener('change',()=>{unifiedLimit=50;renderUnified()});
 filters.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b||!['조회','초기화'].includes(b.textContent.trim()))return;unifiedLimit=50;if(b.textContent.trim()==='초기화')kindSelect.value='all';void refresh();void refreshResends();scheduleUnified()});
 e('logout').addEventListener('click',()=>{mergedBody.replaceChildren();summary.textContent='조회 대기';unifiedLimit=50;kindSelect.value='all'});
 const unifiedVisibility=new MutationObserver(()=>{if(open())scheduleUnified();else{mergedBody.replaceChildren();unifiedLimit=50}});
 for(const n of [page,e('realtimeView'),e('app')])unifiedVisibility.observe(n,{attributes:true,attributeFilter:['class']});
 if(open()){void refresh();void refreshResends();scheduleUnified()}
})();
