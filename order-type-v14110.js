/* V14.110: order fulfilment lookup, loaded only on explicit query. */
(function(root){
'use strict';
const F=root.ksFulfilment14109, day=t=>new Date(t).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'}),today=()=>day(Date.now()),shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10),start=d=>new Date(d+'T00:00:00+09:00').toISOString(),key=r=>JSON.stringify([r.channel,r.order_id,Date.parse(r.ordered_at)]),money=n=>Number(n).toLocaleString('ko-KR')+'원';
function selectRows(raw,edits,kind){
 const latest=new Map(edits.map(x=>[key(x),x]));
 return [...new Map(raw.map(r=>[key(r),r])).values()].flatMap(r=>{const x=latest.get(key(r));if(x&&['cancel','exclude'].includes(x.action))return [];const v=x&&x.action!=='restore'?{...r,gross:x.gross,discount:x.discount,paid:Number(x.gross)-Number(x.discount),tip:x.tip}:r;const type=F.classify(v);return kind==='all'||kind===type?[{...v,type}]:[]});
}
root.ksOrderType14110={selectRows};
if(typeof document==='undefined')return;
const node=(tag,t)=>{const x=document.createElement(tag);if(t!=null)x.textContent=t;return x},button=(t,fn)=>{const b=node('button',t);b.type='button';b.className='secondary';b.onclick=fn;return b},names={baemin:'배민',coupang:'쿠팡이츠',yogiyo:'요기요',ddangyo:'땡겨요',special:'배달특급',naver:'네이버'};
async function pages(db,owner,table,cols,ch,a,b,signal,sort){let out=[];for(let i=0;i<15000;i+=500){let q=db.from(table).select(cols).eq('owner_id',owner).eq('channel',ch).gte('ordered_at',start(a)).lt('ordered_at',start(shift(b,1)));for(const k of sort)q=q.order(k);const r=await q.range(i,i+499).abortSignal(signal);if(r.error)throw Error(r.error.message);out.push(...(r.data||[]));if(r.data.length<500)return out}throw Error('조회 기간을 줄여 주세요.')}
let dialog;
function open(){
 if(dialog?.open)return;
 let seq=0,ctrl=null;
 const d=node('dialog');dialog=d;d.style.cssText='width:min(94vw,760px);max-height:88dvh;overflow:auto;border:1px solid #dbe4ef;border-radius:16px;padding:16px;box-sizing:border-box';
 const head=node('div');head.className='flex between';head.append(node('h3','주문 유형별 조회'),button('닫기',()=>d.close()));d.append(head);
 const from=node('input'),to=node('input'),channel=node('select'),kind=node('select');for(const x of [from,to]){x.type='date';x.min='2026-12-01';x.max=today();x.style.width='100%'}from.value=today().slice(0,7)+'-01';to.value=today();
 for(const [k,v] of Object.entries(names)){const o=node('option',v);o.value=k;channel.append(o)}channel.value='coupang';
 for(const [k,v] of [['pickup','픽업·포장'],['platform','플랫폼 배달'],['store','가게배달'],['platform_untyped','쿠팡 유형 미기록'],['unknown','유형 확인 필요'],['all','전체']]){const o=node('option',v);o.value=k;kind.append(o)}kind.value='pickup';
 const fields=node('div');fields.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';for(const [t,x] of [['시작일',from],['종료일',to],['플랫폼',channel],['주문 유형',kind]]){const l=node('label',t);l.append(x);fields.append(l)}d.append(fields);
 const tools=node('div');tools.className='flex';tools.style.margin='10px 0';tools.append(button('오늘',()=>{from.value=to.value=today();load()}),button('이번 달',()=>{from.value=today().slice(0,7)+'-01';to.value=today();load()}),button('조회',load));d.append(tools);
 const status=node('p','기간과 유형을 선택하고 조회하세요.');status.className='hint';status.setAttribute('role','status');const host=node('div');d.append(status,host);
 const hint=node('p','원본 주문 및 수정 내역 기준. 취소·제외는 집계하지 않습니다. 쿠팡 픽업은 영수증 확인 후 유형만 보완되며 미기록 주문을 픽업으로 추정하지 않습니다.');hint.className='hint';d.append(hint);
 let cached=null;
 function paint(raw,edits,k){host.replaceChildren();const rows=selectRows(raw,edits,k),untyped=raw.filter(r=>F.classify(r)==='platform_untyped').length;status.textContent=rows.length+'건 · 상품매출 '+money(rows.reduce((n,r)=>n+F.product(r),0))+' · 매출 '+money(rows.reduce((n,r)=>n+F.gross(r),0))+(untyped?' · 유형 미기록 '+untyped+'건':'');if(!rows.length){host.append(node('p','조건에 해당하는 확인된 주문이 없습니다.'));return}const w=node('div');w.className='scroll';const t=node('table'),tr=t.createTHead().insertRow();for(const h of ['주문시간','주문번호','유형','상품매출','할인 후 매출'])tr.append(node('th',h));const b=t.createTBody();for(const r of rows.slice().reverse()){const tr=b.insertRow();for(const x of [new Date(r.ordered_at).toLocaleString('sv-SE',{timeZone:'Asia/Seoul'}),r.order_id,F.labels[r.type],money(F.product(r)),money(F.paid(r))])tr.append(node('td',x))}w.append(t);host.append(w)}
 async function load(){const n=++seq,a=from.value,b=to.value,ch=channel.value;ctrl?.abort();if(!a||!b||a<'2026-12-01'||a>b||b>today()||Date.parse(b)-Date.parse(a)>92*86400000){status.textContent='2026-12-01 이후 최대 93일 범위를 선택하세요.';return}const k=JSON.stringify([a,b,ch]);if(cached?.k===k&&cached.until>Date.now()){paint(cached.raw,cached.edits,kind.value);return}ctrl=new AbortController();const signal=ctrl.signal,timer=setTimeout(()=>ctrl.abort(),30000);status.textContent='조회 중…';try{const db=root.__ksRealtimeClient;if(!db)throw Error('서버 연결 준비 중');const auth=await db.auth.getSession(),owner=auth.data?.session?.user?.id;if(auth.error||!owner)throw Error('로그인 필요');const [raw,edits]=await Promise.all([pages(db,owner,'printer_orders_v14','channel,order_id,ordered_at,kind,gross,discount,paid,tip,delivery_base,delivery_discount',ch,a,b,signal,['ordered_at','order_id']),pages(db,owner,'printer_adjustments_v16','channel,order_id,ordered_at,action,gross,discount,tip',ch,a,b,signal,['id'])]);if(n!==seq||!d.open||signal.aborted)return;cached={k,raw,edits,until:Date.now()+60000};paint(raw,edits,kind.value)}catch(e){if(n===seq&&d.open)status.textContent='조회 실패: '+(signal.aborted?'시간 초과':e.message)}finally{clearTimeout(timer)}}
 d.addEventListener('close',()=>{seq++;ctrl?.abort();d.remove();dialog=null});document.body.append(d);d.showModal();
}
document.getElementById('ksOrderTypeOpen14110')?.addEventListener('click',open);
})(window);
