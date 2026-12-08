/* V14.171 - Baemin settlement, user-confirmed import */
(function settlementUI(C){
 'use strict';
 const db=()=>window.__ksRealtimeClient,table='baemin_settlement_v14171',e=id=>document.getElementById(id),money=n=>Number(n).toLocaleString('ko-KR')+'원';
 const root=e('realtimeView');if(!root)return;
 const panel=document.createElement('section');panel.id='ksSettlement171';panel.className='panel';panel.hidden=true;
 panel.innerHTML=`<style>#ksSettlement171[hidden]{display:none!important}#realtimeView.ksSettlementActive171>:not(.ksPage46):not(.ks1493nav):not(#ksSettlement171){display:none!important}#ksSettlement171 .ks171row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}#ksSettlement171 .ks171cards{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:14px 0}#ksSettlement171 .ks171card{background:var(--ks-soft,#f4f6fa);border-radius:12px;padding:12px;min-width:0}#ksSettlement171 .ks171card b{display:block;font-size:clamp(16px,3vw,23px);margin-top:4px;overflow-wrap:anywhere}#ksSettlement171 .ks171card small{color:var(--ks-muted,#6b7280)}#ksSettlement171 .ks171line{display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-bottom:1px solid var(--ks-line,#eee);font-size:13px}#ksSettlement171 .ks171status{white-space:pre-wrap;overflow-wrap:anywhere}#ksSettlement171 .ks171warning{color:#a16207}#ksSettlement171 input[type=date]{max-width:180px}#ksSettlement171 details{margin-top:10px}#ksSettlement171 .ks171preview{border:1px solid var(--ks-line,#ddd);border-radius:12px;padding:12px;margin:12px 0}</style><div class="ks171row"><strong>배민 정산분석</strong><span style="flex:1"></span><button id="ks171file" type="button">JSON 불러오기</button><input id="ks171input" type="file" accept=".json,application/json" hidden></div><div class="ks171row"><button id="ks171today" type="button">오늘</button><button id="ks171yesterday" type="button">어제</button><input id="ks171date" type="date"><button id="ks171reload" type="button">조회</button></div><p class="hint">오늘은 예상 정산 · 어제 이전은 수집된 실제 정산예정액 우선. 입금완료와 다릅니다.</p><div id="ks171preview" class="ks171preview" hidden><strong>배민 정산자료 등록</strong><p id="ks171previewtext" class="ks171status"></p><div class="ks171row"><button type="button" id="ks171save">정산자료 저장</button><button type="button" id="ks171cancel">취소</button></div></div><p id="ks171status" class="ks171status" role="status"></p><div id="ks171results"></div>`;
 root.append(panel);const $=id=>panel.querySelector('#'+id),date=$('ks171date'),status=$('ks171status'),preview=$('ks171preview'),result=$('ks171results');date.value=C.day();date.max=C.day();date.min='2026-12-01';let pending=null,seq=0,saving=false;
 const node=(tag,t,cls)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;if(cls)n.className=cls;return n;};
 const say=t=>status.textContent=t;
 async function owner(){if(!db())throw Error('경영관리 프로그램 연결을 확인하세요.');const {data,error}=await db().auth.getSession();if(error||!data?.session?.user?.id)throw Error('경영관리 프로그램에 로그인하세요.');return data.session.user.id}
 const check=r=>{if(r.error)throw Error(r.error.message);return r.data||[]};
 async function readAll(make){const a=[];for(let i=0;i<10000;i+=500){const rows=check(await make().range(i,i+499));a.push(...rows);if(rows.length<500)return a;}throw Error('조회 범위 초과');}
 const actual=(id,d)=>readAll(()=>db().from(table).select('*').eq('owner_id',id).eq('order_date',d).order('order_id'));
 const bounds=d=>[d+'T00:00:00+09:00',C.shift(d,1)+'T00:00:00+09:00'];
 async function load(){
  const d=date.value;if(!C.validDate(d)||d>'2026-12-31'&&d>C.day()||d>C.day()||d<'2026-12-01'){say('유효한 조회일을 선택하세요.');return;}const n=++seq;result.replaceChildren();say('조회 중…');
  try{
   const id=await owner(),[lo,hi]=bounds(d),past=C.shift(d,-7);
   const [real,raw,edits,rates,ads]=await Promise.all([
    actual(id,d),
    readAll(()=>db().from('printer_orders_v14').select('order_id,ordered_at,kind,gross,discount,discount_known,tip').eq('owner_id',id).eq('channel','baemin').gte('ordered_at',lo).lt('ordered_at',hi).order('order_id')),
    readAll(()=>db().from('printer_adjustments_v16').select('order_id,ordered_at,action,gross,discount,tip').eq('owner_id',id).eq('channel','baemin').gte('ordered_at',lo).lt('ordered_at',hi).order('id')),
    readAll(()=>db().from(table).select('gross,discount,store_tip,direct_paid,pg_fee').eq('owner_id',id).gte('order_date',past).lt('order_date',d).order('order_date').order('order_id')),
    db().from('daily_sales').select('ad_spend,notes').eq('user_id',id).eq('sale_date',d).eq('channel','baemin')
   ]);
   if(n!==seq)return;const adRows=check(ads),ad=adRows.length===1&&adRows[0].ad_spend!=null&&!/\[광고데이터미입력\]|\[광고빈항목:[^\]]*ad_spend/.test(String(adRows[0].notes||''))?Number(adRows[0].ad_spend):null;
   const rate=C.rate(rates),am=new Map(real.map(r=>[r.order_id,r])),em=new Map(edits.map(r=>[r.order_id,r])),rawMap=new Map(),issues=[],est=[];
   for(const r0 of raw){const edit=em.get(r0.order_id);if(edit&&['cancel','exclude'].includes(edit.action))continue;const r=edit&&edit.action!=='restore'?{...r0,gross:edit.gross,discount:edit.discount,tip:edit.tip,discount_known:edit.discount!=null}:r0;rawMap.set(r.order_id,r);const a=am.get(r.order_id);if(a){if(Number(r.gross)!==a.gross||r.discount_known&&Number(r.discount)!==a.discount||a.fulfilment==='store'&&Number(r.tip)!==a.store_tip)issues.push(r.order_id+' · 금액 차이');continue;}const x=C.estimate(r,rate);if(x)est.push(x);else issues.push(r.order_id+' · 예상 계산에 필요한 정보 부족');if(d<C.day())issues.push(r.order_id+' · 정산 미수집');}
   for(const a of real)if(!rawMap.has(a.order_id))issues.push(a.order_id+' · 실시간 주문 없음 또는 취소 상태');
   const rows=[...real,...est],total=C.sum(rows,'net')+C.sum(real,'direct_paid'),gross=C.sum(rows,'gross'),complete=rawMap.size>0&&real.length===rawMap.size&&est.length===0&&!issues.length;
   const cards=node('div',undefined,'ks171cards');const add=(label,value)=>{const c=node('div',undefined,'ks171card');c.append(node('small',label),node('b',value));cards.append(c)};
   add('수집된 입금예정액 · '+real.length+'건',real.length?money(C.sum(real,'net')):'—');add('수집된 만나서결제',real.length?money(C.sum(real,'direct_paid')):'—');add(complete?'실질 회수금액 · 수집 기준':'실질 회수금액 · 예상 포함',rows.length?money(total):'—');add('광고비 차감 후 회수금액',ad===null||!rows.length?'광고비 미입력':money(total-ad));result.append(cards);
   const details=node('div');for(const [label,k,sign] of [['상품매출','gross',1],['고객할인','discount',-1],['중개이용료','commission',-1],['플랫폼 배달비','delivery_fee',-1],['배달팁 할인비용','tip_discount',-1],['결제정산수수료','pg_fee',-1],['부가세','vat',-1],['가게배달팁','store_tip',1]]){const line=node('div',undefined,'ks171line');line.append(node('span',label),node('b',money(sign*C.sum(rows,k))));details.append(line);}
   for(const [label,value] of [['입력된 광고비',ad===null?'미입력':money(ad)],['광고비 차감 전 회수율',gross?(total/gross*100).toFixed(2)+'%':'—'],['예상 결제수수료율',(rate*100).toFixed(3)+'% · '+(rates.length?`최근 7일 ${rates.length}건`:'12/7 표본 기준')],['입금예정일',([...new Set(real.map(r=>r.deposit_date).filter(Boolean))].sort().join(', ')||'—')]]){const line=node('div',undefined,'ks171line');line.append(node('span',label),node('b',value));details.append(line);}
   result.append(details,node('p','예상액은 실질 회수금액 기준입니다. 만나서결제 여부·배달팁 할인 조건·결제수단은 영수증만으로 확인되지 않을 수 있습니다. 별도 재조리 보전 및 실제 입금은 포함하지 않습니다.','hint'));
   if(issues.length){const det=node('details');det.append(node('summary','검토 필요 '+issues.length+'항목','ks171warning'));for(const t of issues)det.append(node('div',t,'ks171line'));result.append(det);}
   say((complete?'정산자료 대조 완료':d===C.day()?'오늘 예상 정산':'일부 또는 전체 예상 정산')+' · 실시간 '+rawMap.size+'건 / 정산 '+real.length+'건 / 예상 '+est.length+'건'+(issues.length?' · 검토 '+issues.length+'항목':''));
  }catch(err){if(n===seq)say('조회 실패: '+err.message);}
 }
 function accept(payload){
  if(saving)return;if(!payload||!Array.isArray(payload.orders)||payload.orders.length<1||payload.orders.length>2000){say('정산 파일 형식을 확인하세요.');return;}
  const parsed=new Map(),errors=[];for(const r of payload.orders){try{const x=C.parse(r);const k=x.order_date+'|'+x.order_id;const old=parsed.get(k);if(!old||old.captured_at<=x.captured_at)parsed.set(k,x)}catch(err){errors.push(String(r?.order_id||'미확인').slice(0,40)+' · '+err.message)}}
  const rows=[...parsed.values()];pending={rows,errors};preview.hidden=false;$('ks171save').disabled=!rows.length;
  $('ks171previewtext').textContent='등록 가능 '+rows.length+'건 / 검토·미등록 '+errors.length+'건\n'+([...new Set(rows.map(r=>r.order_date))].sort().join(', ')||'날짜 확인 필요')+'\n입금예정액 합계 '+money(C.sum(rows,'net'))+(errors.length?'\n'+errors.slice(0,20).join('\n')+(errors.length>20?'\n외 '+(errors.length-20)+'건':''):'')+'\n검토 건은 원본 JSON에 보존됩니다. 기존 주문 원본은 수정하지 않습니다.';
 }
 async function save(){
  if(!pending?.rows.length||saving)return;saving=true;$('ks171save').disabled=true;$('ks171cancel').disabled=true;const p=pending;let changed=0,unchanged=0;
  try{const id=await owner();for(const d of [...new Set(p.rows.map(r=>r.order_date))]){const old=new Map((await actual(id,d)).map(x=>[x.order_id,x])),rows=[];
    for(const x of p.rows.filter(r=>r.order_date===d)){const a=old.get(x.order_id);if(a&&(Date.parse(a.captured_at)>Date.parse(x.captured_at)||C.fields.every(k=>Number(a[k])===x[k])&&a.fulfilment===x.fulfilment&&a.deposit_date===x.deposit_date&&Date.parse(a.ordered_at)===Date.parse(x.ordered_at))){unchanged++;continue;}rows.push({...x,owner_id:id});}
    for(let i=0;i<rows.length;i+=200){const {error}=await db().from(table).upsert(rows.slice(i,i+200),{onConflict:'owner_id,order_date,order_id'});if(error)throw Error(error.message);changed+=Math.min(200,rows.length-i);}
   }
   date.value=p.rows.map(r=>r.order_date).sort().at(-1);pending=null;preview.hidden=true;await load();say(status.textContent+'\n저장 완료: 신규·변경 '+changed+'건 / 중복·이전 '+unchanged+'건 / 검토 미등록 '+p.errors.length+'건');
  }catch(err){say('저장 중 오류: '+err.message+' · 완료 '+changed+'건. 재시도 시 중복은 갱신하지 않습니다.');}
  finally{saving=false;$('ks171save').disabled=!pending?.rows.length;$('ks171cancel').disabled=false;}
 }
 $('ks171save').onclick=save;$('ks171cancel').onclick=()=>{pending=null;preview.hidden=true;};$('ks171today').onclick=()=>{date.value=C.day();load()};$('ks171yesterday').onclick=()=>{date.value=C.shift(C.day(),-1);load()};$('ks171reload').onclick=load;
 $('ks171file').onclick=()=>$('ks171input').click();$('ks171input').onchange=async ev=>{try{const f=ev.target.files[0];if(!f)return;if(f.size>12*1024*1024)throw Error('파일이 너무 큽니다.');accept(JSON.parse(await f.text()));}catch(err){say('파일 확인 실패: '+err.message)}finally{ev.target.value=''}};
 window.ksSettlement171={show(){panel.hidden=false;load()},hide(){panel.hidden=true;seq++;},accept};
 window.addEventListener('message',ev=>{if(ev.source!==window||ev.origin!==location.origin||ev.data?.type!=='KS_BAEMIN_SETTLEMENT_171')return;if(typeof window.ksOpenSettlement171!=='function')return;window.ksOpenSettlement171();accept(ev.data.payload);});
 window.addEventListener('ks-sales-changed',()=>{if(!panel.hidden)load()});
})((function settlementCore(){
 const round=Math.round, num=x=>Number.isSafeInteger(Number(x))&&x!==null&&x!==''&&Number(x)>=0?Number(x):null;
 const fields=['gross','discount','commission','delivery_fee','tip_discount','pg_fee','vat','store_tip','direct_paid','net'];
 const day=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
 const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const sum=(a,k)=>a.reduce((v,r)=>v+(Number(r[k])||0),0);
 function parse(r){
  if(r?.platform!=='baemin'||! /^[A-Z][A-Z0-9-]{7,39}$/.test(r.order_id||'')||! /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(r.ordered_at||''))throw Error('주문 식별정보 확인 필요');
  const date=r.ordered_at.slice(0,10);if(!validDate(date)||date>=day())throw Error('어제 이전 주문만 등록 가능');
  if(!['배달완료','포장완료','픽업완료','완료','주문완료'].includes(r.status))throw Error('완료 상태 확인 필요');
  const s=String(r.raw_settlement_text||'').replace(/\r/g,'').replace(/[−–]/g,'-');
  const v=(label,required=false)=>{const m=[...s.matchAll(new RegExp('(?:^|\\n)'+label+'[ \\t]*\\n[ \\t]*([-+]?\\d[\\d,]*)원','g'))];if(m.length!==1){if(required||m.length)throw Error('정산 항목 확인: '+label);return 0;}const n=Number(m[0][1].replace(/,/g,''));if(!Number.isSafeInteger(n)||Math.abs(n)>100000000)throw Error('금액 범위 확인');return n;};
  const gross=v('주문금액',true), discount=-v('고객할인비용'),commission=-v('중개이용료'),delivery_fee=-v('배달비'),tip_discount=-v('배달팁 할인비용'),pg_fee=-v('결제정산수수료'),vat=-v('부가세'),store_tip=v('가게배달팁'),direct_paid=-v('만나서결제금액'),net=v('입금예정금액(?: \\([^\\n]*\\))?',true);
  if([gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid].some(n=>n<0)||gross-discount-commission-delivery_fee-tip_discount-pg_fee-vat+store_tip-direct_paid!==net)throw Error('새로운 정산 항목 또는 검산 불일치');
  const fulfilment=/픽업|포장/.test(r.order_type+' '+r.delivery_method)?'pickup':/가게배달|직접배달/.test(r.delivery_method)?'store':/알뜰배달|한집배달/.test(r.delivery_method)?'platform':'unknown';
  const m=s.match(/(?:^|\n)(20\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\./g),last=m?.at(-1)?.match(/(20\d{2})\.\s*(\d{1,2})\.\s*(\d{1,2})\./);
  const deposit_date=last?last[1]+'-'+last[2].padStart(2,'0')+'-'+last[3].padStart(2,'0'):null;
  if(deposit_date&&!validDate(deposit_date))throw Error('입금예정일 확인 필요');
  return {order_date:date,order_id:r.order_id,ordered_at:new Date(r.ordered_at.replace(' ','T')+'+09:00').toISOString(),fulfilment,gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid,net,deposit_date,captured_at:Number.isFinite(Date.parse(r.captured_at))?new Date(r.captured_at).toISOString():new Date().toISOString()};
 }
 function rate(rows){const base=sum(rows,'gross')-sum(rows,'discount')+sum(rows,'store_tip')-sum(rows,'direct_paid');return base>0?sum(rows,'pg_fee')/base:26242/1197300}
 function estimate(r,pgRate){
  const gross=num(r.gross),discount=r.discount_known===true?num(r.discount):null;
  if(gross===null||discount===null||discount>gross)return null;
  const kind=String(r.kind||''),id=String(r.order_id||'');
  const fulfilment=/포장|픽업/.test(kind)?'pickup':id.startsWith('B')&&/가게배달|배달주문전표/.test(kind)?'store':id.startsWith('T')?'platform':'unknown';
  if(fulfilment==='unknown')return null;
  const store_tip=fulfilment==='store'?num(r.tip):0;if(store_tip===null)return null;
  const tip_discount=fulfilment==='platform'&&discount===0?909:0;
  const commission=round(Math.max(0,gross-discount-(tip_discount?1000:0))*(fulfilment==='platform'?.078:.068));
  const delivery_fee=fulfilment==='platform'?3400:0;
  const pg_fee=round(Math.max(0,gross-discount+store_tip)*pgRate);
  const vat=[commission,delivery_fee,tip_discount,pg_fee].reduce((a,b)=>a+round(b*.1),0);
  const net=gross-discount-commission-delivery_fee-tip_discount-pg_fee-vat+store_tip;
  return {order_id:id,fulfilment,gross,discount,commission,delivery_fee,tip_discount,pg_fee,vat,store_tip,direct_paid:0,net};
 }
 return {parse,estimate,rate,sum,day,shift,validDate,fields};
})());
