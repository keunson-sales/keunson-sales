(()=>{
 const P=window.ksPhoneDelivery14101,e=id=>document.getElementById(id),d=e('phoneDelivery14101'),form=e('pdForm14101'),host=e('pdItems14101'),status=e('pdStatus14101'),db=()=>window.__ksRealtimeClient,fmt=v=>Number(v||0).toLocaleString('ko-KR')+'원';
 let selected=null,orderId=null,revision=0,ready=false,busy=false,seq=0,owner='',listRows=[],dirty=false;
 const txt=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n};
 const button=(label,fn,cls='secondary')=>{const b=txt('button',label);b.type='button';b.className=cls;b.onclick=fn;return b};
 const clock=()=>new Date().toLocaleString('sv-SE',{timeZone:'Asia/Seoul',hourCycle:'h23'}).slice(11,16);
 const local=t=>new Date(t).toLocaleString('sv-SE',{timeZone:'Asia/Seoul',hourCycle:'h23'});
 const readonly=()=>!!window.__storeReadOnly?.();
 function say(t,error=false){status.textContent=t;status.className=error?'error':'hint'}
 function controls(){e('pdSave14101').disabled=!ready||busy||readonly();e('pdAdd14101').disabled=busy||readonly();e('pdNew14101').disabled=busy||readonly();e('pdLoad14101').disabled=busy;for(const n of form.querySelectorAll('input,select'))n.disabled=busy||readonly();for(const b of host.querySelectorAll('button'))b.disabled=busy||readonly();e('pdClose14101').disabled=busy;}
 function values(){return [...host.children].map(row=>({name:row.querySelector('[data-name]').value,price:row.querySelector('[data-price]').value,quantity:row.querySelector('[data-qty]').value}))}
 function recalc(){let total=0;for(const row of host.children){const price=Number(row.querySelector('[data-price]').value.replace(/,/g,'')),qty=Number(row.querySelector('[data-qty]').value),amount=Number.isSafeInteger(price)&&price>=0&&Number.isSafeInteger(qty)&&qty>0?price*qty:0;row.querySelector('[data-line]').textContent=fmt(amount);total+=amount}const raw=Number(e('pdFee14101').value.replace(/,/g,'')),fee=Number.isSafeInteger(raw)&&raw>=0?raw:0;e('pdSubtotal14101').textContent=fmt(total);e('pdTotal14101').textContent=fmt(total+fee)}
 function addLine(item={name:'',price:'',quantity:1}){
   const row=txt('div');row.className='pd14101line';
   const fields=txt('div');fields.className='pd14101fields';
   for(const [key,label,value,kind] of [['name','상품명',item.name,'text'],['price','판매가(원)',item.price,'text'],['qty','수량',item.quantity,'number']]){
     const l=txt('label',label),input=txt('input');input.dataset[key]='';input.type=kind;input.value=value??'';input.required=true;
     if(key==='name'){input.maxLength=200;input.placeholder='상품명 입력'}else if(key==='price'){input.inputMode='numeric';input.placeholder='0';input.addEventListener('blur',()=>{const v=input.value.replace(/,/g,'').trim();if(/^\d+$/.test(v)&&Number.isSafeInteger(Number(v)))input.value=Number(v).toLocaleString('ko-KR')})}else{input.min='1';input.max='1000';input.step='1';input.inputMode='numeric'}
     l.append(input);fields.append(l)
   }
   const bottom=txt('div');bottom.className='pd14101bottom';const amount=txt('strong','0원');amount.dataset.line='';bottom.append(txt('span','상품 총금액'),amount,button('삭제',()=>{if(busy||readonly())return;if(host.children.length===1){host.replaceChildren();addLine()}else row.remove();dirty=true;recalc()}));
   row.append(fields,bottom);host.append(row);recalc();controls();
 }
 function reset(date=P.today()){
   selected=null;revision=0;orderId=crypto.randomUUID();dirty=false;e('pdDate14101').value=date;e('pdTime14101').value=date===P.today()?clock():'12:00';e('pdPayment14101').value='card';e('pdFee14101').value='0';host.replaceChildren();addLine();e('pdMode14101').textContent='신규 전화배달 주문';e('pdSave14101').textContent='배달주문 저장';recalc();controls();
 }
 async function auth(){const client=db();if(!client)throw Error('서버 연결 준비 중');const r=await client.auth.getUser();if(r.error||!r.data?.user)throw Error('로그인 필요');return r.data.user.id;}
 function renderList(){
   const out=e('pdList14101');out.replaceChildren();const active=listRows.filter(r=>r.state==='active');e('pdListTotal14101').textContent=active.length+'건 · 상품매출 '+fmt(active.reduce((n,r)=>n+r.sale,0))+' · 고객 배달비 '+fmt(active.reduce((n,r)=>n+r.delivery_fee,0));
   if(!listRows.length){out.append(txt('p','해당 날짜에 저장된 전화배달 주문이 없습니다.'));return}
   for(const r of listRows.slice().reverse()){
     const card=txt('div');card.className='pd14101history';
     card.append(txt('strong',local(r.ordered_at).slice(11,16)+' · '+(r.payment==='card'?'만나서 카드':'만나서 현금')+(r.state==='cancelled'?' · 취소':'')));
     const items=txt('div',(r.items||[]).map(x=>x.name+' × '+x.quantity).join(', '));items.className='hint';card.append(items,txt('div','상품 '+fmt(r.sale)+' / 배달비 '+fmt(r.delivery_fee)+' / 결제 '+fmt(r.sale+r.delivery_fee)));
     if(!readonly()&&r.state==='active'){const actions=txt('div');actions.className='flex';actions.append(button('수정',()=>edit(r)),button('주문 취소',()=>cancel(r),'danger'));card.append(actions)}
     out.append(card)
   }
 }
 async function loadList(force=false){const n=++seq,date=e('pdListDate14101').value;ready=false;controls();say('전화배달 주문 조회 중…');try{
   const uid=await auth();if(!date||date<P.cutoff||date>P.today())throw Error('조회 날짜를 확인하세요.');
   const rows=await P.read(db(),uid,date,date,true,force);if(n!==seq||!d.open)return;owner=uid;listRows=rows;ready=true;renderList();say('전화배달 주문을 등록할 수 있습니다. 기존 포스·키오스크에 포함된 주문은 중복 등록하지 마세요.');
 }catch(x){if(n===seq&&d.open){listRows=[];e('pdList14101').replaceChildren();e('pdListTotal14101').textContent='';say(x.message,true)}}finally{if(n===seq)controls()}}
 function edit(r){if(busy||readonly()||(dirty&&!confirm('입력 중인 내용을 버리고 수정할까요?')))return;selected=r;orderId=r.id;revision=r.revision;const t=local(r.ordered_at);e('pdDate14101').value=t.slice(0,10);e('pdTime14101').value=t.slice(11,16);e('pdPayment14101').value=r.payment;e('pdFee14101').value=String(r.delivery_fee);host.replaceChildren();for(const item of r.items||[])addLine(item);if(!host.children.length)addLine();e('pdMode14101').textContent='등록 주문 수정';e('pdSave14101').textContent='수정 저장';dirty=false;recalc();controls();form.scrollIntoView({block:'start',behavior:'smooth'})}
 function notify(){P.clear();window.ksLiveDashboard1491?.invalidate();window.ksNotifySales?.();window.dispatchEvent(new Event('ks-phone-saved14101'))}
 async function cancel(r){if(busy||!ready||readonly()||!confirm('전화배달 주문 '+fmt(r.sale)+'을 취소할까요? 상품매출과 주문건수에서 제외되며 취소 기록은 유지됩니다.'))return;busy=true;controls();try{
   const uid=await auth();if(uid!==owner)throw Error('로그인 계정이 변경됐습니다.');
   const res=await db().rpc('ks_save_phone_delivery_v14101',{p_id:r.id,p_expected_revision:r.revision,p_ordered_at:null,p_payment:null,p_items:null,p_delivery_fee:null,p_cancel:true});if(res.error)throw Error(res.error.message);if(res.data?.id!==r.id||res.data?.state!=='cancelled')throw Error('취소 결과 확인 필요');
   if(orderId===r.id)reset(e('pdListDate14101').value);notify();await loadList(true);if(ready)say('취소 완료 · 매출 및 주문건수에서 제외됩니다.');
 }catch(x){say('취소 결과 확인 필요: '+x.message,true)}finally{busy=false;controls()}}
 form.addEventListener('input',()=>{dirty=true;recalc()});
 form.addEventListener('submit',async ev=>{ev.preventDefault();if(!ready||busy||readonly())return;let saved=false;
   try{const data=P.validate(values(),e('pdFee14101').value),date=e('pdDate14101').value,time=e('pdTime14101').value;if(!date||date<P.cutoff||date>P.today()||!/^\d{2}:\d{2}$/.test(time))throw Error('주문일과 시간을 확인하세요.');
     let ordered=new Date(date+'T'+time+':00+09:00');if(selected&&local(selected.ordered_at).slice(0,16)===date+' '+time)ordered=new Date(selected.ordered_at);
     if(!Number.isFinite(ordered.getTime())||ordered.getTime()>Date.now()+60000)throw Error('미래 주문은 등록할 수 없습니다.');
     const payment=e('pdPayment14101').value;if(!['card','cash'].includes(payment))throw Error('결제 방식을 확인하세요.');
     busy=true;controls();say('저장 중…');const uid=await auth();if(uid!==owner)throw Error('로그인 계정이 변경됐습니다.');
     const res=await db().rpc('ks_save_phone_delivery_v14101',{p_id:orderId,p_expected_revision:revision,p_ordered_at:ordered.toISOString(),p_payment:payment,p_items:data.items,p_delivery_fee:data.fee,p_cancel:false});
     if(res.error)throw Error(res.error.message);if(res.data?.id!==orderId||Number(res.data?.sale)!==data.sale||res.data.state!=='active')throw Error('서버 저장 결과 확인 필요');
     saved=true;notify();e('pdListDate14101').value=date;reset(date);await loadList(true);say('저장 완료 · 포장주문 상품매출 '+fmt(data.sale)+' / 고객 배달비 '+fmt(data.fee)+(ready?'':' · 목록 다시 조회 필요'));
   }catch(x){say((saved?'저장은 완료됐으나 재조회 실패: ':'저장 실패 또는 결과 확인 필요: ')+x.message,true)}finally{busy=false;controls()}
 });
 e('pdAdd14101').onclick=()=>{if(busy||readonly())return;if(host.children.length>=100)return say('상품은 최대 100개 항목까지 가능합니다.',true);addLine();dirty=true;host.lastElementChild.querySelector('input')?.focus()};
 e('pdNew14101').onclick=()=>{if(!busy&&!readonly()&&(!dirty||confirm('입력 중인 내용을 지울까요?')))reset(e('pdListDate14101').value||P.today())};
 e('pdLoad14101').onclick=()=>{if(!busy)loadList(true)};e('pdListDate14101').onchange=()=>{if(!busy)loadList(true)};
 e('pdClose14101').onclick=()=>{if(!busy&&(!dirty||confirm('저장하지 않은 내용을 닫을까요?')))d.close()};d.addEventListener('cancel',ev=>{if(busy||dirty&&!confirm('저장하지 않은 내용을 닫을까요?'))ev.preventDefault()});d.addEventListener('close',()=>{seq++;ready=false;owner='';listRows=[]});
 window.ksOpenPhoneDelivery14101=(date=P.today())=>{if(d.open)return;if(date<P.cutoff||date>P.today())date=P.today();e('pdDate14101').max=P.today();e('pdListDate14101').max=P.today();e('pdListDate14101').value=date;reset(date);d.showModal();loadList(true)};
 e('pdOpen14101').onclick=()=>{if(!readonly())window.ksOpenPhoneDelivery14101(e('sale_date').value||P.today())};
 e('logout').addEventListener('click',()=>{seq++;P.clear();if(d.open)d.close();owner='';listRows=[];ready=false;dirty=false;host.replaceChildren()});
})();
