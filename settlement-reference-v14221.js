/* V14.183 — visually grouped settlement recovery subtotal, ads and final total */
(function reference180(root){
 const table='baemin_settlement_reference_v14180',schema='ks-baemin-reference-v1',prefix=['platform','store','pickup'],fields=['platform_gross','platform_commission','platform_discount','platform_delivery','platform_pg','platform_vat','store_gross','store_commission','store_discount','store_tip','store_pg','store_vat','pickup_gross','pickup_commission','pickup_discount','pickup_pg','pickup_vat','ad','net'];
 const cache=new Map(),money=n=>n==null?'—':Math.round(n).toLocaleString('ko-KR')+'원',pct=n=>n==null?'—':n.toFixed(2)+'%',pp=n=>n==null?'—':(n>0?'+':'')+n.toFixed(2)+'%p';
 const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 const sum=(rows,k)=>rows.reduce((s,r)=>s+(r[k]??0),0),ratio=(a,b)=>b>0?a/b*100:null;
 function validate(p){
  if(p?.schema!==schema||p.date_basis!=='sales'||!Array.isArray(p.rows)||!p.rows.length||p.rows.length>2000)throw Error('과거 정산 참고자료 형식이 아닙니다.');
  const rows=p.rows.map(r=>{if(!validDate(r.start)||!validDate(r.end)||r.start>r.end||!Number.isSafeInteger(r.group)||r.group<1||r.group>2000)throw Error('매출일 또는 원본 구간 확인 필요');const x={start:r.start,end:r.end,group:r.group};for(const k of fields){if(r[k]!==null&&(!Number.isSafeInteger(r[k])||Math.abs(r[k])>100000000000))throw Error('금액 확인: '+r.start+' '+k);x[k]=r[k];}if(x.net==null||fields.slice(0,-1).reduce((n,k)=>n+(x[k]??0),0)!==x.net)throw Error('정산 합계 불일치: '+r.start);return x;}).sort((a,b)=>a.start.localeCompare(b.start));
  for(let i=1;i<rows.length;i++)if(rows[i-1].end>=rows[i].start)throw Error('매출 기간 중복: '+rows[i].start);
  return {schema,date_basis:'sales',source:String(p.source||'배민 정산.xlsx').slice(0,100),rows};
 }
 function stats(rows,ch='all'){
  const ps=ch==='all'?prefix:[ch],s=k=>ps.reduce((v,p)=>v+sum(rows,p+'_'+k),0);
  const gross=s('gross'),commission=-s('commission'),discount=-s('discount'),delivery=-s('delivery'),pg=-s('pg'),vat=-s('vat'),tip=s('tip'),ad=ch==='all'?-sum(rows,'ad'):null,pre=gross-commission-discount-delivery-pg-vat+tip,net=ch==='all'?sum(rows,'net'):null;
  const coverage=rows.reduce((n,r)=>n+Math.round((Date.parse(r.end)-Date.parse(r.start))/86400000)+1,0);
  const blanks=rows.reduce((n,r)=>n+ps.reduce((a,p)=>a+(Number(r[p+'_gross'])>0?fields.filter(k=>k.startsWith(p+'_')&&r[k]===null).length:0),0),0);
  return {gross,commission,discount,delivery,pg,vat,tip,ad,pre,net,coverage,blanks,commissionRate:ratio(commission,gross),commissionAfterDiscount:ratio(commission,gross-discount),pgRate:ratio(pg,gross),discountRate:ratio(discount,gross),deliveryRate:ratio(delivery,gross),vatRate:ratio(vat,gross),adRate:ad==null?null:ratio(ad,gross),preRate:ratio(pre,gross),netRate:net==null?null:ratio(net,gross),feeRate:ratio(commission+pg+vat,gross)};
 }
 function groups(rows,mode='original',ch='all'){
  const map=new Map();for(const r of rows){const cross=r.start.slice(0,7)!==r.end.slice(0,7),key=mode==='original'?'g'+r.group:cross?r.start+'~'+r.end:r.start.slice(0,7);if(!map.has(key))map.set(key,[]);map.get(key).push(r);}
  return [...map].map(([key,rs])=>({key,start:rs[0].start,end:rs.at(-1).end,rows:rs,label:mode==='original'?rs[0].start.slice(5).replace('-','/')+'~'+rs.at(-1).end.slice(5).replace('-','/'):key.length===7?key.slice(0,4)+'년 '+Number(key.slice(5))+'월':rs[0].start.slice(5)+'~'+rs.at(-1).end.slice(5)+' (월경계)',...stats(rs,ch)}));
 }
 const node=(tag,t,cls)=>{const e=document.createElement(tag);if(t!=null)e.textContent=t;if(cls)e.className=cls;return e};
 const button=(t,fn)=>{const b=node('button',t);b.type='button';b.onclick=fn;return b};
 function mount(host,{owner,db,current}){
  if(!owner||!db)return;const section=node('section',null,'ks172section'),row=node('div',null,'ks171row');row.append(node('h3','과거 정산 통계 · 참고용'),button('과거 정산 비교 열기',()=>open(owner,db,current)));section.append(row,node('p','엑셀 매출일 기준 자료 전용. 경영현황·손익·자동 정산율·매출·AI에는 반영하지 않습니다.','hint'));host.append(section);
 }
 async function open(owner,db,current){
  if(document.getElementById('ksReference180'))return;
  const dlg=node('dialog');dlg.id='ksReference180';dlg.style.cssText='width:min(96vw,1020px);max-height:90vh;overflow:auto;border:1px solid #dce2ec;border-radius:16px;padding:16px;background:var(--ks-surface,#fff);color:var(--ks-text,#172033)';
  const style=node('style');style.textContent=`#ksReference180 .ksr-controls{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:12px 0}#ksReference180 .ksr-controls select{max-width:100%;width:auto}#ksReference180 .ksr-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}#ksReference180 .ksr-card{border:1px solid var(--ks-line,#e5e7eb);border-radius:12px;padding:12px;background:var(--ks-soft,#f5f7fb);min-width:0}#ksReference180 .ksr-card b{display:block;font-size:21px;overflow-wrap:anywhere;margin:5px 0}#ksReference180 .ksr-card small,#ksReference180 .ksr-note{font-size:12px;color:var(--ks-muted,#667085)}#ksReference180 .ksr-scroll{overflow:auto;margin:10px 0}#ksReference180 table{border-collapse:collapse;width:100%;font-size:12px;white-space:nowrap}#ksReference180 td,#ksReference180 th{padding:8px;border-bottom:1px solid var(--ks-line,#e4e7ec);text-align:right}#ksReference180 td:first-child,#ksReference180 th:first-child{text-align:left}#ksReference180 th{background:var(--ks-soft,#f1f5f9)}#ksReference180 .ksr-chart{display:grid;gap:9px}#ksReference180 .ksr-track{height:11px;border-radius:8px;background:var(--ks-soft,#e9eef5);overflow:hidden}#ksReference180 .ksr-fill{height:100%;background:#3182f6;border-radius:8px}#ksReference180 .ksr-barhead{display:flex;justify-content:space-between;gap:8px;font-size:12px}#ksReference180 .ksr-up{color:#c0392b}#ksReference180 .ksr-down{color:#16803c}#ksReference180 h3{font-size:16px;margin:18px 0 8px}#ksReference180 .ksr-link{color:#3182f6;background:none;border:0;padding:0;text-align:left;cursor:pointer} @media(max-width:600px){#ksReference180{padding:10px!important}#ksReference180 .ksr-cards{grid-template-columns:repeat(2,minmax(0,1fr))}#ksReference180 .ksr-card{padding:9px}#ksReference180 .ksr-card b{font-size:17px}}`;
  const head=node('div',null,'ksr-controls'),title=node('strong','배민 과거 정산 비교');title.style.flex='1';head.append(title,button('닫기',()=>dlg.close()));
  const info=node('p','참고자료 전용 · 매출일 기준 · 원본 엑셀 기록만 분석합니다. 실제 수수료율 변경 또는 과다청구 여부를 단정하지 않습니다.','ksr-note');
  const tools=node('div',null,'ksr-controls'),file=node('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
  const status=node('p','참고자료 확인 중…','ksr-note'),body=node('div');let payload=null,loading=false,closed=false;
  const choose=(options,value)=>{const x=node('select');for(const [v,l] of options){const o=node('option',l);o.value=v;x.append(o)}x.value=value;return x};
  const grouping=choose([['original','원본 집계구간'],['month','달력월 · 월경계 분리']],'original'),channel=choose([['all','전체'],['platform','배민배달'],['store','가게배달'],['pickup','픽업']],'all'),metric=choose([['commissionRate','중개이용료 비중'],['commissionAfterDiscount','할인 후 금액 대비 중개료'],['pgRate','결제수수료 비중'],['feeRate','중개·결제·부가세 합계 비중'],['discountRate','고객할인율'],['deliveryRate','배달비 비중'],['vatRate','부가세 비중'],['adRate','광고비 비중'],['preRate','광고비 전 정산율'],['netRate','광고비 차감 후 정산율']],'commissionRate');
  const selected=choose([],'');
  const imp=button('참고자료 JSON 등록',()=>file.click()),reload=button('참고자료 새로고침',()=>read(true));tools.append(imp,reload,file);
  const filters=node('div',null,'ksr-controls');filters.append(grouping,channel,metric,selected);
  dlg.append(style,head,info,tools,status,filters,body);document.body.append(dlg);dlg.addEventListener('close',()=>{closed=true;dlg.remove()});dlg.showModal();
  const note=t=>node('p',t,'ksr-note');
  const guard=async()=>{const r=await db.auth.getSession();if(r.error||r.data?.session?.user?.id!==owner||closed)throw Error('로그인 계정 또는 화면이 변경되었습니다.');};
  async function read(force=false){if(loading||closed)return;loading=true;reload.disabled=imp.disabled=true;try{await guard();const hit=cache.get(owner);if(!force&&hit&&Date.now()-hit.at<300000)payload=hit.p;else{const r=await db.from(table).select('payload,updated_at').eq('owner_id',owner).maybeSingle();if(r.error)throw Error(r.error.message);payload=r.data?.payload?validate(r.data.payload):null;cache.set(owner,{p:payload,at:Date.now()});}if(closed)return;render();}catch(e){if(!closed)status.textContent='참고자료 조회 실패: '+e.message;}finally{loading=false;imp.disabled=reload.disabled=false;}}
  file.onchange=async()=>{const f=file.files?.[0];file.value='';if(!f||loading||closed)return;loading=true;imp.disabled=reload.disabled=true;try{if(root.__storeReadOnly?.())throw Error('읽기 전용 계정입니다.');if(f.size>1000000)throw Error('파일 크기 제한을 초과했습니다.');const p=validate(JSON.parse(await f.text()));await guard();if(payload&&!confirm('기존 과거 정산 참고자료만 새 파일로 교체할까요? 운영자료는 변경하지 않습니다.'))return;const {error}=await db.from(table).upsert({owner_id:owner,payload:p,updated_at:new Date().toISOString()},{onConflict:'owner_id'});if(error)throw Error(error.message);payload=p;cache.set(owner,{p,at:Date.now()});if(!closed)render();}catch(e){if(!closed)status.textContent='등록 실패: '+e.message;}finally{loading=false;imp.disabled=reload.disabled=false;}};
  function render(){
   body.replaceChildren();filters.hidden=!payload;if(!payload){status.textContent='등록된 참고자료가 없습니다. 변환한 JSON을 한 번 등록해 주세요.';return;}
   const ch=channel.value,mode=grouping.value,gs=groups(payload.rows,mode,ch),lastKey=selected.value;selected.replaceChildren();for(const g of gs){const o=node('option',g.label);o.value=g.key;selected.append(o)}selected.value=gs.some(g=>g.key===lastKey)?lastKey:gs.at(-1).key;
   status.textContent=payload.source+' · '+payload.rows[0].start+' ~ '+payload.rows.at(-1).end+' · '+payload.rows.length+'개 기록 · 원본합계 검산 완료';
   const idx=gs.findIndex(g=>g.key===selected.value),g=gs[idx],prev=gs[idx-1];if(!g)return;
   const metricLabel=metric.selectedOptions[0]?.textContent||'',cards=node('div',null,'ksr-cards');
   for(const [label,k,cost] of [['광고비 전 정산율','preRate',false],['광고비 차감 후 정산율','netRate',false],['중개이용료 비중','commissionRate',true],['결제수수료 비중','pgRate',true],['고객할인율','discountRate',true],['광고비 비중','adRate',true]]){
    const c=node('div',null,'ksr-card'),delta=g[k]!=null&&prev?.[k]!=null?g[k]-prev[k]:null,d=node('small','직전 구간 대비 '+pp(delta));if(delta)d.className=(delta*(cost?1:-1)>0?'ksr-up':'ksr-down');c.append(node('small',label),node('b',pct(g[k])),d);cards.append(c);
   }body.append(node('h3',g.label+' · '+g.coverage+'일 자료'),cards,note('상품매출 '+money(g.gross)+' · 광고비 차감 후 회수액 '+money(g.net)+(g.blanks?' · 매출 있는 유형의 일부 원본 비용칸 공란 '+g.blanks+'개':'')+' · 광고비는 전체 유형만 집계'));
   if(prev&&g.commissionRate!=null&&prev.commissionRate!=null){const diff=g.commission-g.gross*prev.commissionRate/100;body.append(note('중개이용료: 직전 구간의 매출 대비 비중을 현재 매출에 적용한 경우와 비교해 '+money(Math.abs(diff))+(diff>=0?' 더 높음':' 더 낮음')+'. 단순 비중 비교이며 부당청구액이 아닙니다. 할인·주문유형 구성 차이의 영향이 있습니다.'));}
   body.append(node('h3',metricLabel+' 추이'));const chart=node('div',null,'ksr-chart'),max=Math.max(1,...gs.map(x=>Math.abs(x[metric.value]??0)));
   for(const x of gs){const line=node('div'),h=node('div',null,'ksr-barhead'),t=node('div',null,'ksr-track'),fill=node('div',null,'ksr-fill');h.append(node('span',x.label),node('b',pct(x[metric.value])));fill.style.width=Math.min(100,Math.abs(x[metric.value]??0)/max*100)+'%';if(x.key===g.key)fill.style.background='#1458b5';t.append(fill);line.append(h,t);chart.append(line)}body.append(chart);
   body.append(node('h3','구간별 비용 및 정산 비교'));const scroll=node('div',null,'ksr-scroll'),tableEl=node('table'),thead=node('thead'),hr=node('tr');for(const h of ['매출기간','기록일','상품매출','중개료','중개료 비중','결제수수료','결제 비중','할인율','배달비 비중','부가세 비중','광고비 비중','정산율(광고비 후)'])hr.append(node('th',h));thead.append(hr);tableEl.append(thead);const tb=node('tbody');
   for(const x of gs){const tr=node('tr'),td=node('td'),b=button(x.label,()=>{selected.value=x.key;render()});b.className='ksr-link';td.append(b);tr.append(td);for(const v of [x.coverage+'일',money(x.gross),money(x.commission),pct(x.commissionRate),money(x.pg),pct(x.pgRate),pct(x.discountRate),pct(x.deliveryRate),pct(x.vatRate),pct(x.adRate),pct(x.netRate)])tr.append(node('td',v));tb.append(tr)}tableEl.append(tb);scroll.append(tableEl);body.append(scroll);
   const details=node('details');details.append(node('summary','선택 구간 원본 매출일·기간별 내역 '+g.rows.length+'개'));const sc=node('div',null,'ksr-scroll'),t=node('table'),h=node('tr');for(const v of ['매출일/기간','상품매출','중개료','할인','배달비','결제수수료','부가세','가게배달팁','광고비','정산액'])h.append(node('th',v));t.append(h);
   for(const r of g.rows){const z=stats([r],ch),tr=node('tr');for(const v of [r.start+(r.start!==r.end?' ~ '+r.end:''),money(z.gross),money(z.commission),money(z.discount),money(z.delivery),money(z.pg),money(z.vat),money(z.tip),money(z.ad),money(z.net)])tr.append(node('td',v));t.append(tr)}sc.append(t);details.append(sc);body.append(details);
   if(current&&ch==='all'){body.append(node('h3','현재 정산분석 선택기간 · 별도 참고'),note(current.period+' · '+(current.estimated?'예상 포함':'수집자료 기준')+' · 상품매출 '+money(current.gross)+' · 중개료 비중 '+pct(ratio(current.commission,current.gross))+' · 결제수수료 비중 '+pct(ratio(current.pg,current.gross))+' · 광고비 차감 후 정산율 '+pct(current.netRate)+'. 과거 엑셀과 비용 분류 및 기간이 다를 수 있어 직접 합산하지 않습니다.'));}
   body.append(note('모든 비중은 기간 합계 금액 ÷ 상품매출 합계 기준(가중평균). 원본 집계구간은 월 경계가 섞일 수 있으며 달력월 모드는 경계 구간을 별도로 표시합니다. 날짜별로 임의 배분하지 않습니다. 원본 공란은 합계에서 0처럼 취급되나 실제 0원 여부는 확인되지 않았습니다. 과거 엑셀은 배달팁 할인 항목이 별도 분리되어 있지 않습니다.'));
  }
  grouping.onchange=channel.onchange=metric.onchange=selected.onchange=render;read();
 }
 function monthlyComparison(host,{owner,db,live,day,cutoff,platform='baemin',selectedDate=null}){const isCoupon=platform==='coupang',firstMonth=isCoupon?cutoff.slice(0,7):'2026-04',firstDate=isCoupon?cutoff:'2026-04-24',stateKey=owner+'|'+platform;
 const section=node('section',null,'ks172section ks182comparison'),title=node('h3','정산 차감내역 · 월별 / 일별 비교'),head=node('div',null,'ks171row'),help=node('p','비교군 A는 선택한 월, 이번달은 1일부터 오늘 현재까지, 일별은 선택한 매출일 기준입니다. 금액 아래 비중은 할인 전 상품매출 대비입니다.','hint');
 const overview=button('전체 보기',()=>showAll());head.append(title,overview);section.append(head,help);host.append(section);
 const style=node('style');style.textContent="\n#app #ksSettlement171 .ks182comparison{min-width:0;max-width:100%;box-sizing:border-box}\n#app #ksSettlement171 .ks181scroll{width:100%;min-width:0;max-width:100%;box-sizing:border-box;overflow-x:auto;border:1px solid var(--ks-line,#e2e8f0);border-radius:12px}\n#app #ksSettlement171 table.ks181table{width:100%!important;min-width:0!important;max-width:100%!important;table-layout:fixed!important;border-collapse:separate;border-spacing:0;font-size:13px;white-space:normal!important}\n#app #ksSettlement171 .ks181table th,#app #ksSettlement171 .ks181table td{min-width:0!important;padding:10px 8px;border-bottom:1px solid var(--ks-line,#e2e8f0);vertical-align:middle;text-align:right;white-space:normal!important;overflow-wrap:anywhere;box-sizing:border-box}\n#app #ksSettlement171 .ks181table th:first-child,#app #ksSettlement171 .ks181table td:first-child{width:25%;text-align:left;background:var(--ks-surface,#fff)}\n#app #ksSettlement171 .ks181table th{background:var(--ks-soft,#f4f6fa);font-weight:700;vertical-align:top}\n#app #ksSettlement171 .ks181table th:nth-child(3),#app #ksSettlement171 .ks181table td:nth-child(3){background:#3182f60b}\n#app #ksSettlement171 .ks181table th small,#app #ksSettlement171 .ks181table td small{display:block;color:var(--ks-muted,#667085);font-size:11px;line-height:1.35;margin-top:3px;white-space:normal;font-weight:400}\n#app #ksSettlement171 .ks181table td b{display:block;font-variant-numeric:tabular-nums;white-space:normal;overflow-wrap:anywhere;font-size:13px;line-height:1.35}\n#app #ksSettlement171 .ks182picker{position:relative;display:block;width:100%;max-width:100%;min-width:0;margin:5px 0 0;padding:6px 3px;border:1px solid var(--ks-line,#dce2e9);border-radius:7px;background:var(--ks-surface,#fff);box-sizing:border-box;text-align:center;color:var(--ks-text,#17243b);font-size:12px;line-height:1.4;white-space:nowrap;overflow:hidden}\n#app #ksSettlement171 .ks182picker input{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;max-width:100%!important;min-width:0!important;min-height:0!important;margin:0!important;padding:0!important;border:0!important;opacity:0!important;cursor:pointer;box-sizing:border-box!important;font-size:16px!important;z-index:2}\n#app #ksSettlement171 .ks182picker:focus-within{outline:2px solid #3182f6;outline-offset:-2px}\n#app #ksSettlement171 .ks182pickertext{display:block;pointer-events:none;white-space:nowrap}\n#app #ksSettlement171 .ks182status{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:5px;margin:7px 0 0;color:var(--ks-muted,#667085);font-size:11px;line-height:1.35}\n#app #ksSettlement171 .ks182status>div{min-width:0;overflow-wrap:anywhere;padding:5px 6px;border-radius:6px;background:var(--ks-soft,#f4f6fa)}\n#app #ksSettlement171 .ks181table tr.ks181total td{font-weight:750;border-top:1px solid var(--ks-line,#dce2e9)}\n#app #ksSettlement171 .ks181table tr.ks181total td b{color:var(--ks-blue,#3182f6)}\n#app #ksSettlement171 .ks181table td .ks181higher{color:#dc2626}#app #ksSettlement171 .ks181table td .ks181lower{color:#15803d}\n@media(max-width:760px){\n #app #ksSettlement171 .ks181table th,#app #ksSettlement171 .ks181table td{padding:8px 3px!important;font-size:11px!important;line-height:1.3}\n #app #ksSettlement171 .ks181table th:first-child,#app #ksSettlement171 .ks181table td:first-child{width:25%;position:static}\n #app #ksSettlement171 .ks181table td b{font-size:clamp(9px,2.65vw,12px)!important;letter-spacing:-.2px}\n #app #ksSettlement171 .ks181table td small,#app #ksSettlement171 .ks181table th small{font-size:10px!important;letter-spacing:-.2px}\n #app #ksSettlement171 .ks181table .ks182unit{display:none}\n #app #ksSettlement171 .ks182picker{font-size:11px!important;padding:6px 1px;min-height:28px}\n #app #ksSettlement171 .ks182status{font-size:10px}\n}\n"+"\n#app #ksSettlement171 .ks182comparison>.ks171row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:nowrap}#app #ksSettlement171 .ks182comparison>.ks171row h3{margin:0!important}#app #ksSettlement171 .ks182comparison>.ks171row button{white-space:nowrap!important;flex:none}#app #ksSettlement171 .ks181table th .ks182picker{max-width:150px;margin-left:auto}#app #ksSettlement171 .ks181table th{overflow:hidden}#app #ksSettlement171 .ks182picker input::-webkit-calendar-picker-indicator{position:absolute;inset:0;width:100%;height:100%;margin:0;padding:0;cursor:pointer} @media(max-width:760px){#app #ksSettlement171 .ks182comparison>.ks171row h3{font-size:13px!important}#app #ksSettlement171 .ks181table th .ks182picker{max-width:100%}}";style.textContent+="\n#app #ksSettlement171 .ks181table tr.ks183calc td{background:color-mix(in srgb,var(--ks-surface,#fff) 88%,#3182f6 12%);border-bottom-color:color-mix(in srgb,var(--ks-line,#e2e8f0) 75%,#3182f6 25%)}\n#app #ksSettlement171 .ks181table tr.ks183calc td:nth-child(3){background:color-mix(in srgb,var(--ks-surface,#fff) 83%,#3182f6 17%)}\n#app #ksSettlement171 .ks181table tr.ks183pre td{border-top:2px solid #82a9df;font-weight:750}\n#app #ksSettlement171 .ks181table tr.ks183ad td:first-child{font-weight:650}\n#app #ksSettlement171 .ks181table tr.ks183net td{background:color-mix(in srgb,var(--ks-surface,#fff) 77%,#3182f6 23%);border-top:2px solid #82a9df;border-bottom:2px solid #82a9df;font-weight:800}\n#app #ksSettlement171 .ks181table tr.ks183net td:nth-child(3){background:color-mix(in srgb,var(--ks-surface,#fff) 70%,#3182f6 30%)}\n#app #ksSettlement171 .ks181table tr.ks183net td b{color:var(--ks-blue,#2563eb);font-weight:800}\n";section.append(style);
 const scroll=node('div',null,'ks181scroll scroll'),t=node('table',null,'ks181table'),thead=node('thead'),hr=node('tr'),body=node('tbody'),note=node('p','','hint');
 const today=day(),month=today.slice(0,7),prev=new Date(Date.parse(month+'-01T00:00:00Z')-86400000).toISOString().slice(0,7);
 const memory=monthlyComparison.state||(monthlyComparison.state=new Map()),saved=memory.get(stateKey)||{};
 const aInput=node('input');aInput.type='month';aInput.min=firstMonth;aInput.max=month;aInput.value=saved.month||(prev<firstMonth?firstMonth:prev);aInput.setAttribute('aria-label','비교군 A 월 선택');
 const dInput=node('input');dInput.type='date';dInput.min=firstDate;dInput.max=today;dInput.value=selectedDate&&validDate(selectedDate)&&selectedDate>=firstDate&&selectedDate<=today?selectedDate:(saved.date||today);dInput.setAttribute('aria-label','일별 매출일 선택');
 const statusA=node('small','조회 중'),statusM=node('small',month+'-01 ~ '+today),statusD=node('small','조회 중');
 function picker(control){const wrap=node('div',null,'ks182picker'),label=node('span','','ks182pickertext');wrap.append(label,control);return {wrap,label};}
 const ap=picker(aInput),dp=picker(dInput);
 function labels(){ap.label.textContent=aInput.value?aInput.value.slice(0,4)+'.'+aInput.value.slice(5,7)+' ▾':'월 선택 ▾';dp.label.textContent=dInput.value?dInput.value.slice(5).replace('-','/')+' ▾':'날짜 ▾';}
 function th(label,control){const x=node('th',label);if(control)x.append(control);return x}
 const item=node('th','정산 항목');item.append(node('small','단위: 원'));
 const mt=th('이번달');mt.append(node('small',month.slice(5)+'월 누적'));
 hr.append(item,th('비교군 A',ap.wrap),mt,th('일별',dp.wrap));thead.append(hr);t.append(thead,body);scroll.append(t);
 const statuses=node('div',null,'ks182status');for(const [label,s] of [['비교군 A',statusA],['이번달',statusM],['일별',statusD]]){const x=node('div');x.append(node('b',label),node('br'),s);statuses.append(x);}section.append(scroll,statuses,note);labels();
 const rowspec=[['상품매출','gross',1],['상품 할인 / 원본 할인','discount',-1],['중개이용료','commission',-1],['플랫폼 배달비','delivery',-1],['배달팁 할인비용 (VAT 별도)','tipDiscount',-1],['결제정산수수료','pg',-1],['부가세','vat',-1],['가게배달팁','tip',1],['총 매장부담 할인 (참고)','totalDiscount',-1],['수집된 입금예정액','deposit',1],['수집된 만나서결제','direct',1],['실질 회수금액','pre',1,true],['광고비','ad',-1],['광고비 차감 후 회수액','net',1,true]];
 if(isCoupon){rowspec.splice(2,0,['가게부담 쿠폰 (수집분)','coupon',-1],['즉시할인 (수집분)','instant',-1]);}
 let seq=0;
 async function reference(){if(isCoupon)return null;const hit=cache.get(owner);if(hit&&Date.now()-hit.at<300000)return hit.p;const r=await db.from(table).select('payload').eq('owner_id',owner).maybeSingle();if(r.error)throw Error(r.error.message);const p=r.data?.payload?validate(r.data.payload):null;cache.set(owner,{p,at:Date.now()});return p;}
 function historical(p,lo,hi){
  if(!p)return {value:null,status:'참고자료 미등록'};
  const overlap=p.rows.filter(r=>r.start<=hi&&r.end>=lo),rs=overlap.filter(r=>r.start>=lo&&r.end<=hi),excluded=overlap.filter(r=>!rs.includes(r));
  if(!rs.length)return {value:null,status:excluded.length?'원본 합산기간 · 일별 분리 불가':'기록 없음',excluded:excluded.map(r=>r.start+'~'+r.end)};
  const z=stats(rs);return {value:{...z,tipDiscount:null,totalDiscount:null,deposit:null,direct:null},status:rs[0].start.slice(5)+'~'+rs.at(-1).end.slice(5)+' · '+z.coverage+'일 · 참고자료',excluded:excluded.map(r=>r.start+'~'+r.end)};
 }
 const endMonth=m=>new Date(Date.UTC(Number(m.slice(0,4)),Number(m.slice(5)),0)).toISOString().slice(0,10);
 async function get(lo,hi,p){
  if(hi<cutoff)return isCoupon?{value:null,status:'쿠팡 정산자료 없음'}:historical(p,lo,hi);
  const x=await live(lo,hi);return {value:x?.value??null,status:x?.status||'기록 없음'};
 }
 function paint(cols){
  body.replaceChildren();
  for(const [label,k,sign,total] of rowspec){const tr=node('tr',null,[total?'ks181total':'',k==='pre'?'ks183calc ks183pre':k==='ad'?'ks183calc ks183ad':k==='net'?'ks183calc ks183net':''].filter(Boolean).join(' '));tr.append(node('td',label));for(let i=0;i<3;i++){const v=cols[i]?.value,n=v?.[k],td=node('td');const val=node('b',n==null?'—':Math.round(sign*n).toLocaleString('ko-KR'));if(n!=null)val.append(node('span','원','ks182unit'));td.append(val);if(n!=null&&k!=='gross'&&v.gross>0){const r=n/v.gross*100;td.append(node('small',pct(r)));if(i===1&&cols[0]?.value?.[k]!=null&&cols[0].value.gross>0&&['discount','commission','delivery','pg','vat','ad','pre','net'].includes(k)){const delta=r-cols[0].value[k]/cols[0].value.gross*100;const better=['pre','net'].includes(k)?delta>0:delta<0;const s=node('small','A 대비 '+pp(delta));if(delta)s.className=better?'ks181lower':'ks181higher';td.append(s)}}tr.append(td)}body.append(tr)}
 }
 async function refresh(){
  const n=++seq,m=aInput.value,d=dInput.value;labels();memory.set(stateKey,{month:m,date:d});
  if(!/^\d{4}-\d{2}$/.test(m)||m<firstMonth||m>month||!validDate(d)||d<firstDate||d>today){note.textContent='조회 가능한 월과 날짜를 선택하세요.';return;}
  statusA.textContent=statusD.textContent='조회 중';statusM.textContent='조회 중';paint([]);
  const need=!isCoupon&&(m+'-01'<cutoff||d<cutoff);let p=null,refErr='';
  if(need)try{p=await reference()}catch(e){refErr=e.message}
  const reqs=[[m+'-01',m===month?today:endMonth(m)],[month+'-01',today],[d,d]];
  const res=await Promise.allSettled(reqs.map(([lo,hi])=>get(lo,hi,p)));if(n!==seq||!section.isConnected)return;
  const cols=res.map(x=>x.status==='fulfilled'?x.value:{value:null,status:'조회 실패: '+x.reason.message});if(refErr){for(let i=0;i<3;i++)if(reqs[i][1]<cutoff)cols[i].status='참고자료 조회 실패: '+refErr}
  [statusA,statusM,statusD].forEach((el,i)=>el.textContent=cols[i].status);paint(cols);
  const excluded=[...new Set(cols.flatMap(x=>x.excluded||[]))];note.textContent=isCoupon?'쿠팡 주문별 실제 정산 우선 · 미수집분 예상 포함 가능 · 쿠폰과 즉시할인은 수집분 참고(중복 차감 없음) · 입금예정액은 광고비 차감 후 원문 금액.':'과거 엑셀은 참고용이며 손익·매출·자동 정산율에 반영하지 않습니다. 과거 배달팁 할인 및 입금/만나서결제 분리 정보는 없어 — 표시합니다. 원본 할인과 현재 상품 할인은 분류 차이가 있을 수 있습니다. 이번달은 당일 예상 포함 가능, 일별은 선택일 기준입니다.'+(excluded.length?' 월경계 또는 합산기간 제외(임의 배분 없음): '+excluded.join(', '):'');
 }
 async function showAll(){
  if(document.getElementById('ksReference182All'))return;
  const dlg=node('dialog');dlg.id='ksReference182All';
  dlg.style.cssText='width:min(98vw,1450px);max-width:98vw;max-height:92vh;max-height:92dvh;box-sizing:border-box;padding:12px;border:1px solid var(--ks-line,#dce2e9);border-radius:14px;background:var(--ks-surface,#fff);color:var(--ks-text,#17243b);overflow:auto';
  const css=node('style');css.textContent=`
#ksReference182All::backdrop{background:#17243b80}
#ksReference182All .ks182allhead{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px}
#ksReference182All .ks182allhead strong{font-size:16px}
#ksReference182All p{font-size:11px!important;line-height:1.45;margin:6px 0;color:var(--ks-muted,#64748b)}
#ksReference182All .ks182allscroll{max-width:100%;min-width:0;overflow:auto;max-height:70vh;max-height:70dvh;border:1px solid var(--ks-line,#e2e8f0);border-radius:8px}
#ksReference182All table{width:max-content;min-width:100%;border-spacing:0;border-collapse:separate;table-layout:auto;font-size:11px!important}
#ksReference182All th,#ksReference182All td{padding:6px 7px!important;font-size:11px!important;white-space:nowrap;text-align:right;vertical-align:middle;line-height:1.35;border-bottom:1px solid var(--ks-line,#e2e8f0);font-variant-numeric:tabular-nums}
#ksReference182All td b{font-size:11px!important;font-weight:650}
#ksReference182All th{position:sticky;top:0;background:var(--ks-soft,#f1f5f9);z-index:2}
#ksReference182All th:first-child,#ksReference182All td:first-child{position:sticky;left:0;z-index:1;text-align:left;background:var(--ks-surface,#fff);white-space:normal;min-width:112px;max-width:140px;box-shadow:2px 0 3px #00000008}
#ksReference182All th:first-child{z-index:3;background:var(--ks-soft,#f1f5f9)}
#ksReference182All th:last-child,#ksReference182All td:last-child{background:#3182f60d}
#ksReference182All th:last-child{background:#eaf2ff}
#ksReference182All small{display:block;color:var(--ks-muted,#64748b);font-size:9px!important;line-height:1.3}
#ksReference182All tr.ks181total td{border-top:1px solid var(--ks-line,#dce2e9);font-weight:700}
#ksReference182All tr.ks181total td:not(:first-child) b{color:var(--ks-blue,#3182f6)}
#ksReference182All tr.ks183calc td{background:color-mix(in srgb,var(--ks-surface,#fff) 88%,#3182f6 12%);border-bottom-color:color-mix(in srgb,var(--ks-line,#e2e8f0) 75%,#3182f6 25%)}
#ksReference182All tr.ks183calc td:last-child{background:color-mix(in srgb,var(--ks-surface,#fff) 83%,#3182f6 17%)}
#ksReference182All tr.ks183pre td{border-top:2px solid #82a9df;font-weight:750}
#ksReference182All tr.ks183ad td:first-child{font-weight:650}
#ksReference182All tr.ks183net td{background:color-mix(in srgb,var(--ks-surface,#fff) 77%,#3182f6 23%);border-top:2px solid #82a9df;border-bottom:2px solid #82a9df;font-weight:800}
#ksReference182All tr.ks183net td:last-child{background:color-mix(in srgb,var(--ks-surface,#fff) 70%,#3182f6 30%)}
#ksReference182All tr.ks183net td b{color:var(--ks-blue,#2563eb);font-weight:800}

@media(max-width:760px){#ksReference182All{padding:8px!important}#ksReference182All th,#ksReference182All td{padding:5px!important;font-size:10px!important}#ksReference182All td b{font-size:10px!important}#ksReference182All th:first-child,#ksReference182All td:first-child{min-width:86px;max-width:100px}#ksReference182All .ks182allhead strong{font-size:14px}}
`;
  const head=node('div',null,'ks182allhead');head.append(node('strong','월별 정산 차감내역 전체 보기'),button('닫기',()=>dlg.close()));
  const msg=node('p','조회 중…'),wrap=node('div',null,'ks182allscroll'),foot=node('p','단위: 원 · 각 비용 및 회수액 아래 비율은 상품매출 대비입니다. 가로로 밀어 다른 월을 볼 수 있습니다.');
  dlg.append(css,head,foot,msg,wrap);document.body.append(dlg);dlg.addEventListener('close',()=>dlg.remove(),{once:true});dlg.showModal();
  try{
   const p=await reference().catch(()=>null);
   const months=[];for(let cursor=firstMonth;cursor<=month;){months.push(cursor);const [y,m]=cursor.split('-').map(Number);cursor=new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);}
   const results=await Promise.allSettled(months.map(m=>get(m+'-01',m===month?today:endMonth(m),p)));
   if(!dlg.isConnected||!dlg.open)return;
   const cols=results.map(r=>r.status==='fulfilled'?r.value:{value:null,status:'조회 실패'});
   const tab=node('table'),thd=node('thead'),hr=node('tr'),bd=node('tbody');hr.append(node('th','정산 항목'));
   for(let i=0;i<months.length;i++){const m=months[i],th=node('th',m.slice(0,4)+'.'+m.slice(5)+(m===month?' (이번달)':''));th.append(node('small',cols[i].status));hr.append(th);}
   thd.append(hr);tab.append(thd,bd);
   for(const [label,k,sign,total] of rowspec){const tr=node('tr',null,[total?'ks181total':'',k==='pre'?'ks183calc ks183pre':k==='ad'?'ks183calc ks183ad':k==='net'?'ks183calc ks183net':''].filter(Boolean).join(' '));tr.append(node('td',label));for(const col of cols){const v=col.value,n=v?.[k],td=node('td');td.append(node('b',n==null?'—':Math.round(sign*n).toLocaleString('ko-KR')));if(n!=null&&k!=='gross'&&v.gross>0)td.append(node('small',pct(n/v.gross*100)));tr.append(td);}bd.append(tr);}
   wrap.replaceChildren(tab);const excluded=[...new Set(cols.flatMap(x=>x.excluded||[]))];msg.textContent=isCoupon?'쿠팡 등록자료 기준 · 미수집분 예상 포함 가능 · 미확인 항목은 — 표시':'과거 자료는 참고용 · 이번달은 오늘까지 예상 포함 가능 · 원본에 없는 항목은 — 표시'+(excluded.length?' · 월경계 합산자료 제외: '+excluded.join(', '):'')+(!p?' · 과거 자료 미등록 또는 조회 실패':'');
   wrap.scrollLeft=wrap.scrollWidth;
  }catch(err){if(dlg.isConnected)msg.textContent='조회 실패: '+err.message;}
 }
 aInput.onchange=dInput.onchange=refresh;refresh();
}
 root.ksSettlementReference180={mount,validate,stats,groups,mountMonthly:monthlyComparison};
})(window);
