(()=>{
 const R=window.ksRecook14102, e=id=>document.getElementById(id), names=R.names, key=r=>JSON.stringify([r.channel,r.order_id,Date.parse(r.ordered_at)]), num=x=>Number(x)||0;
 const day=t=>R.day(t), money=n=>Math.round(n).toLocaleString('ko-KR')+'원', time=t=>new Date(t).toLocaleTimeString('ko-KR',{timeZone:'Asia/Seoul',hour12:false});
 function reconcile(raw,edits,recooks,manual,expected=null){
  const unique=[...new Map(raw.map(r=>[key(r),r])).values()],latest=new Map();for(const a of edits.slice().sort((a,b)=>Number(a.id)-Number(b.id)))latest.set(key(a),a);
  const cancelled=[],excluded=[],active=[],orphan=[],ids=new Map();
  for(const r of unique){const a=latest.get(key(r));const v={...r,adjustment:a||null};if(a?.action==='cancel')cancelled.push(v);else if(a?.action==='exclude')excluded.push(v);else active.push(v);const x=ids.get(r.order_id)||[];x.push(v);ids.set(r.order_id,x)}
  const rawKeys=new Set(unique.map(key));for(const a of latest.values())if(!rawKeys.has(key(a)))orphan.push(a);
  const distinctRecooks=[...new Map(recooks.map(r=>[r.id,r])).values()],bill=distinctRecooks.filter(R.active),fixed=manual&&!String(manual.notes||'').startsWith('[실시간매출연동]'),base=fixed?num(manual.orders):active.length;
  return {raw:unique,active,cancelled,excluded,orphan,duplicates:[...ids.values()].filter(x=>x.length>1),recooks:distinctRecooks,bill,manual:manual||null,fixed,base,total:base+bill.length,customerDelta:expected==null?null:active.length-expected,rawDelta:expected==null?null:unique.length-expected,displayDelta:expected==null?null:base-expected};
 }
 window.ksAuditReconcile14103=reconcile;
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.onclick=fn;return b};
 const node=(tag,t)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;return n};
 function field(label,input){const n=node('label',label);n.append(input);return n}
 async function pages(make){let out=[];for(let i=0;i<100000;i+=500){const r=await make().range(i,i+499);if(r.error)throw Error(r.error.message);out.push(...(r.data||[]));if((r.data||[]).length<500)return out}throw Error('조회 범위 초과')}
 let current=null;
 function show(channel='baemin',date=R.today()){
  if(current?.open){current.focus();return}
  const d=node('dialog');current=d;d.className='fin-dialog';d.style.cssText='width:min(94vw,660px);max-height:88dvh;overflow:auto;padding:16px;box-sizing:border-box';
  const close=button('닫기',()=>d.close()),heading=node('h3','주문건수 검증');d.append(heading,close,node('p','조회만 합니다. 기존 주문, 취소 및 매출 데이터는 변경하지 않습니다. 12월 3일 배민 55건은 비교용으로 미리 입력한 값이며 실제 건수가 변하면 수정하세요.'));
  const ctrl=node('div');ctrl.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0';
  const ch=node('select');for(const [k,v] of Object.entries(names)){const o=node('option',v);o.value=k;ch.append(o)}ch.value=names[channel]?channel:'baemin';
  const dt=node('input');dt.type='date';dt.min=R.cutoff;dt.max=R.today();dt.value=date>=R.cutoff&&date<=dt.max?date:dt.max;
  const expected=node('input');expected.type='number';expected.min='0';expected.step='1';expected.inputMode='numeric';expected.placeholder='플랫폼 주문 수';
  if(ch.value==='baemin'&&dt.value==='2026-12-03')expected.value='55';
  ctrl.append(field('플랫폼',ch),field('조회일',dt),field('플랫폼 정상 주문수 (직접 입력 · 재배달 제외)',expected));for(const n of ctrl.querySelectorAll('input,select'))n.style.cssText='width:100%;min-width:0;font-size:16px';
  const status=node('p'),summary=node('div'),details=node('div');let state=null,seq=0;const query=button('검증 조회',load);ctrl.append(query);d.append(ctrl,status,summary,details);
  const compare=node('details'),compareTitle=node('summary','플랫폼 주문번호 직접 대조 (선택)'),instruction=node('p','플랫폼 정상 주문번호 전체를 한 줄에 하나씩 입력하세요. 프로그램의 전체 원본 주문번호와 정확히 일치해야 합니다. 일부 번호·다른 형식이면 누락처럼 보일 수 있습니다.'),input=node('textarea'),compareOut=node('div');input.rows=4;input.style.width='100%';input.placeholder='주문번호 1줄에 1개';compare.append(compareTitle,instruction,input,button('주문번호 대조',()=>{compareOut.replaceChildren();if(!state)return;const entered=[...new Set(input.value.split(/[\n,]+/).map(x=>x.trim()).filter(Boolean))];if(!entered.length){compareOut.textContent='주문번호를 입력하세요.';return}const rawIds=new Set(state.raw.map(r=>r.order_id));const activeIds=new Set(state.active.map(r=>r.order_id));const missing=entered.filter(x=>!rawIds.has(x)),inactive=entered.filter(x=>rawIds.has(x)&&!activeIds.has(x));compareOut.append(node('p','입력 '+entered.length+'건 · 원본 미일치 '+missing.length+'건 · 취소·제외 일치 '+inactive.length+'건'));if(missing.length)compareOut.append(node('p','원본 미일치: '+missing.join(', ')));if(inactive.length)compareOut.append(node('p','취소·제외: '+inactive.join(', ')));if(entered.length!==(Number(expected.value)||0))compareOut.append(node('p','전체 주문번호가 입력되지 않았을 수 있습니다.'))}),compareOut);d.append(compare);document.body.append(d);
  function card(label,value){const x=node('div');x.style.cssText='border-bottom:1px solid var(--ks-line,#ddd);display:flex;justify-content:space-between;gap:8px;padding:8px 0;align-items:center';x.append(node('span',label),node('strong',String(value)));return x}
  function render(){
   if(!state)return;const x=reconcile(state.inputRaw,state.inputEdits,state.inputRecooks,state.inputManual,expected.value.trim()===''?null:Number(expected.value));Object.assign(state,x);summary.replaceChildren();details.replaceChildren();
   const validExpected=expected.value.trim()!==''&&Number.isSafeInteger(Number(expected.value))&&Number(expected.value)>=0;
   for(const [l,v] of [['원본 수집 주문',x.raw.length+'건'],['취소 처리','-'+x.cancelled.length+'건'],['제외 처리','-'+x.excluded.length+'건'],['정상 고객 주문 (수집 기준)',x.active.length+'건'],['일별 저장 주문수',x.manual?num(x.manual.orders)+'건 · '+(x.fixed?'확정 매출 우선':'실시간 연동'):'없음'],['매출 반영 고객 주문',x.base+'건'],['보상 대상 재조리','+'+x.bill.length+'건'],['최종 매출 주문수 (현재 DB 기준)',x.total+'건'],['플랫폼 실제 정상 주문수',validExpected?expected.value+'건':'미입력'],['고객 주문 차이 (매출 반영 − 플랫폼)',validExpected?(x.displayDelta>0?'+':'')+x.displayDelta+'건':'—']])summary.append(card(l,v));
   const diagnosis=node('p');diagnosis.style.fontWeight='600';
   if(!validExpected)diagnosis.textContent='플랫폼 정상 주문수를 입력하면 차이를 계산합니다.';
   else if(x.displayDelta===0&&x.active.length!==Number(expected.value))diagnosis.textContent='표시용 확정 주문수는 일치하지만 실제 수집 주문수는 다릅니다. 원본과 취소·제외 내역을 확인하세요.';else if(x.displayDelta===0)diagnosis.textContent='현재 DB 기준 정상 고객 주문수가 일치합니다. 재조리는 별도 합산됩니다.';
   else if(x.fixed&&x.base!==x.active.length)diagnosis.textContent='확정 일별 주문수가 실시간 정상 수집 주문수와 다릅니다. 확정값 우선 적용으로 인한 차이를 확인하세요.';
   else if(x.rawDelta===0&&x.customerDelta<0)diagnosis.textContent='원본 수집 수는 플랫폼과 같고 취소·제외로 정상 집계 수가 감소했습니다. 아래 처리 내역을 확인하세요. 동일 주문인지 확인 후 복원해야 합니다.';
   else if(x.rawDelta<0)diagnosis.textContent='원본 수집부터 '+Math.abs(x.rawDelta)+'건 부족합니다. 배민 주문번호 대조로 미수집 후보를 찾아야 합니다. 취소·제외도 함께 확인하세요.';
   else diagnosis.textContent='수집 건수와 정상 주문수가 다릅니다. 플랫폼의 정상 주문 범위 및 취소·제외 내역을 대조해야 합니다.';
   summary.append(diagnosis);
   if(state.recookError)summary.append(node('p','재조리 자료 미확인: '+state.recookError+' · 재조리 합계는 확정할 수 없습니다.'));
   function group(title,list,describe,expanded=false){const g=node('details');g.open=expanded;g.style.cssText='border-top:1px solid var(--ks-line,#ddd);padding:12px 0';g.append(node('summary',title+' ('+list.length+'건)'));if(!list.length)g.append(node('p','없음'));for(const r of list){const p=node('p',describe(r));p.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;margin:8px 0';g.append(p)}details.append(g)}
   const line=r=>time(r.ordered_at)+' · '+r.order_id+' · '+money(num(r.gross))+(r.adjustment?' · '+r.adjustment.action+' · '+String(r.adjustment.reason||'사유 없음'):'');
   group('취소 주문',x.cancelled,line,!!x.cancelled.length);group('제외 주문',x.excluded,line,!!x.excluded.length);
   group('재조리 주문',x.recooks,r=>time(r.ordered_at)+' · '+r.order_id+' · '+money(num(r.gross))+' · '+(R.labels[r.status]||r.status)+' · '+(R.active(r)?'매출 주문 포함':'조리 기록만'),!!x.recooks.length);
   group('동일 주문번호·다른 시간 (검토용)',x.duplicates,a=>a.map(line).join('\n'));
   group('원본 없는 수정 기록 (검토용)',x.orphan,a=>time(a.ordered_at)+' · '+a.order_id+' · '+a.action+' · '+String(a.reason||''));
   group('전체 원본 주문번호',x.raw,line);
  }
  async function load(){
   const token=++seq;state=null;summary.replaceChildren();details.replaceChildren();compareOut.replaceChildren();status.textContent='서버 원본 조회 중…';query.disabled=true;
   try{
    const db=window.__ksRealtimeClient;if(!db)throw Error('서버 연결 준비 중');const auth=await db.auth.getSession(),uid=auth.data?.session?.user?.id;if(auth.error||!uid)throw Error('로그인 필요');
    const channel=ch.value,date=dt.value;if(!names[channel]||!date||date<R.cutoff||date>R.today())throw Error('조회 날짜와 플랫폼 확인 필요');
    const start=new Date(date+'T00:00:00+09:00').toISOString(),end=new Date(Date.parse(start)+86400000).toISOString();
    const get=(table,cols)=>db.from(table).select(cols).eq('owner_id',uid).eq('channel',channel).gte('ordered_at',start).lt('ordered_at',end);
    window.ksClearReadCache?.('daily_sales');const [raw,edits,manual,rec]=await Promise.all([pages(()=>get('printer_orders_v14','channel,order_id,ordered_at,gross').order('ordered_at').order('order_id')),pages(()=>get('printer_adjustments_v16','id,channel,order_id,ordered_at,action,reason').order('id')),db.from('daily_sales').select('channel,sale_date,orders,sales,notes').eq('user_id',uid).eq('channel',channel).eq('sale_date',date).maybeSingle(),R.read(db,uid,date,date,false,true).then(rows=>({rows:rows.filter(r=>r.channel===channel),error:null})).catch(x=>({rows:[],error:x.message}))]);
    if(manual.error)throw Error(manual.error.message);if(token!==seq||!d.open)return;
    state={inputRaw:raw,inputEdits:edits,inputRecooks:rec.rows,inputManual:manual.data,recookError:rec.error};status.textContent=date+' · '+names[channel]+' · '+time(Date.now())+' 조회 완료';render();
   }catch(x){if(token===seq&&d.open)status.textContent='검증 실패: '+x.message}finally{if(token===seq)query.disabled=false}
  }
  function changed(){seq++;state=null;summary.replaceChildren();details.replaceChildren();compareOut.replaceChildren();query.disabled=false;status.textContent='검증 조회를 눌러주세요.';expected.value=ch.value==='baemin'&&dt.value==='2026-12-03'?'55':''}
  expected.oninput=render;ch.onchange=dt.onchange=changed;d.addEventListener('close',()=>{seq++;d.remove();if(current===d)current=null});d.showModal();void load()
 }
 window.ksOpenOrderAudit14103=show;
 const b=e('ksOrderAuditOpen14103');if(b)b.onclick=()=>show('baemin',e('plDate')?.value||R.today());
})();
