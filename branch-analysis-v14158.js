/* V14.160: competitor branch snapshots, on-demand only */
(function branchApp(){
  'use strict';
  const root=document.getElementById('marketView'); if(!root)return;
  const db=()=>window.__ksSharedDb, table='branch_snapshots_v14156', names=['권선점','인계점','아주대점','망포점'], colors=['#3182f6','#16a34a','#a855f7','#e89120'];
  const labels={baemin_orders:'배민 최근 6개월 주문',baemin_reviews:'배민 전체 리뷰',coupang_reviews:'쿠팡 전체 리뷰'};
  const fmt=v=>v==null?'—':Number(v).toLocaleString('ko-KR');
  const val=(r,k)=>r?fmt(r[k])+(k==='baemin_orders'?'+':'건'):'—';
  const day=ts=>new Date(ts).toLocaleDateString('sv-SE',{timeZone:'Asia/Seoul'});
  const stamp=r=>!r?'기록 없음':r.observed_at?new Date(r.observed_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false}):r.observed_date+' · 시각 미기록';
  const el=(tag,cls,txt)=>{let n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n};
  const button=(txt,fn,cls='')=>{let b=el('button',cls,txt);b.type='button';b.onclick=fn;return b};
  const section=(title,sub)=>{let s=el('section','panel');s.append(el('h2','',title));if(sub)s.append(el('p','hint',sub));return s};
  let rows=[], owner=null, writable=false, tab='all',platform='baemin',period=30,flight=null, generation=0, authHook=false,saving=false,ready=false;
  const nav=el('div','ksSub46 branch-nav'), body=el('div','branch-body'), status=el('p','branch-status hint','탭을 열면 최신 자료를 불러옵니다.');
  status.setAttribute('role','status');
  root.replaceChildren(nav,status,body);
  function select(k){tab=k;render()}
  for(const [k,t] of [['all','종합분석'],['baemin','배민 분석'],['coupang','쿠팡 분석'],['input','데이터 입력']]){const b=button(t,()=>select(k));b.dataset.branchTab=k;nav.append(b)}
  const style=el('style');style.textContent=`
#marketView .branch-status{margin:8px 2px 14px;line-height:1.5}
#marketView .branch-nav{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:12px}
#marketView .branch-nav button,#marketView .branch-switch button{background:transparent!important;color:#667085!important;box-shadow:none!important;border:0!important;border-bottom:2px solid transparent!important;border-radius:0!important;min-height:40px;padding:8px 12px!important;flex:1;white-space:nowrap;font-size:14px}
#marketView .branch-nav button[aria-pressed=true],#marketView .branch-switch button[aria-pressed=true]{color:#3182f6!important;border-bottom-color:#3182f6!important;font-weight:800}
#marketView .branch-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#marketView .branch-card{border:1px solid #e5eaf0;background:#fff;border-radius:14px;padding:15px;min-width:0}
#marketView .branch-own{border-color:#bdd7ff;background:#f7faff}
#marketView .branch-card h3{margin:0 0 10px;font-size:15px}
#marketView .branch-line{display:flex;gap:10px;justify-content:space-between;align-items:center;margin:9px 0;font-size:13px}
#marketView .branch-line strong{font-size:17px;white-space:nowrap;font-variant-numeric:tabular-nums}
#marketView .branch-meta{font-size:11px;color:#8793a4;display:block;line-height:1.5}
#marketView .branch-bar-row{display:grid;grid-template-columns:65px minmax(0,1fr) 84px;gap:8px;align-items:center;margin:10px 0;font-size:13px}
#marketView .branch-track{height:12px;border-radius:5px;background:#edf2f8;overflow:hidden}
#marketView .branch-bar-row strong{text-align:right;font-variant-numeric:tabular-nums}
#marketView .branch-switch{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0 14px}
#marketView .branch-entry{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px;margin:12px 0}
#marketView .branch-entry input{width:100%;font-size:16px;text-align:right;margin-top:5px;min-height:42px}
#marketView .branch-entry label{font-size:12px;color:#475569;margin:0}
#marketView .branch-entry .branch-card{padding:13px}
#marketView .branch-entry h3{grid-column:1/-1}
#marketView .branch-svg{width:100%;height:auto;display:block;margin-top:10px;overflow:visible}
#marketView .branch-chart-wrap{position:relative;min-width:0}
#marketView .branch-chart-tip{position:absolute;z-index:30;pointer-events:none;background:#fff;color:#172033;border:1px solid #cbd5e1;border-radius:12px;box-shadow:0 5px 18px #0f172a26;padding:12px 15px;min-width:145px;max-width:100%;white-space:nowrap;line-height:1.45;font-size:14px}
#marketView .branch-chart-tip[hidden]{display:none!important}
#marketView .branch-tip-name{font-size:16px;font-weight:800}
#marketView .branch-tip-date{font-size:13px;color:#475569;margin:2px 0 3px}
#marketView .branch-tip-value{display:block;font-size:22px;font-weight:850;font-variant-numeric:tabular-nums;letter-spacing:-.5px;color:#172033}
#marketView .branch-tip-metric{font-size:12px;color:#475569;margin-top:2px}
#marketView .branch-svg:focus-visible{outline:2px solid #3182f6;outline-offset:3px}

#marketView .branch-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;margin:8px 0}
#marketView .branch-legend span{display:flex;align-items:center;gap:4px}
#marketView .branch-action{background:transparent!important;color:#3182f6!important;border:0!important;box-shadow:none!important;padding:8px 4px!important}
#marketView .branch-history{max-height:480px;overflow:auto}
#marketView .branch-history-row{padding:11px 0;border-bottom:1px solid #e5eaf0;font-size:13px}
#marketView .branch-history-row .branch-line{margin:3px 0}
#marketView .branch-save{width:100%;margin-top:14px;min-height:44px}
#marketView .branch-warn{color:#b45309;font-size:12px}
@media(max-width:600px){#marketView .branch-nav button,#marketView .branch-switch button{padding:8px 3px!important;font-size:12px}#marketView .branch-card{padding:11px}#marketView .branch-grid{gap:7px}#marketView .branch-line{flex-wrap:wrap;gap:3px}#marketView .branch-line strong{font-size:16px}#marketView .branch-entry{grid-template-columns:1fr}#marketView .branch-entry .branch-card{padding:13px}#marketView .branch-entry .branch-line{flex-wrap:nowrap}#marketView .branch-bar-row{grid-template-columns:57px minmax(0,1fr) 72px;gap:6px}}
`; document.head.append(style);
  const latest=(n,k,until)=>rows.filter(r=>r.branch===n&&r[k]!=null&&(!until||r.observed_date<=until)).at(-1);
  function sameDates(k){const ds=names.map(n=>new Set(rows.filter(r=>r.branch===n&&r[k]!=null).map(r=>r.observed_date)));return [...ds[0]].filter(d=>ds.every(s=>s.has(d))).sort()}
  function compare(k){
    const dates=sameDates(k), end=dates.at(-1);
    if(!end)return null;
    const cutoff=new Date(Date.parse(end+'T00:00:00Z')-period*86400000).toISOString().slice(0,10);
    const start=period===99999?dates[0]:dates.filter(d=>d<=cutoff).at(-1);
    if(!start||start===end)return null;
    const days=Math.round((Date.parse(end)-Date.parse(start))/86400000);
    const results=names.map(n=>({n,v:latest(n,k,end)[k]-latest(n,k,start)[k]})).sort((a,b)=>b.v-a.v);
    return {start,end,days,results};
  }
  function setStatus(t,error=false){status.textContent=t;status.classList.toggle('error',error)}
  function recentCards(keys){
    const s=section('지점별 최신 기록','각 지점의 최근 확인 수치이며 기록일이 다를 수 있습니다.');const grid=el('div','branch-grid');
    for(const [i,n] of names.entries()){
      const c=el('div','branch-card'+(!i?' branch-own':''));c.append(el('h3','',n+(!i?' · 우리 매장':'')));
      for(const k of keys){const r=latest(n,k),line=el('div','branch-line');line.append(el('span','',labels[k]),el('strong','',val(r,k)));c.append(line,el('small','branch-meta',stamp(r)))}
      grid.append(c)
    }s.append(grid);return s;
  }
  function barChart(k, growth=false){
    const cmp=growth?compare(k):null;
    const s=section(growth?labels[k]+' 순증감':labels[k]+' 비교',growth?(cmp?cmp.start+' ~ '+cmp.end+' · '+cmp.days+'일 · 4개 지점 공통 기록일 기준':'비교 가능한 공통 기준일이 부족합니다.'):'각 지점 최신 기록 기준 · 확인일은 상단 참조');
    const items=growth?(cmp?.results||[]):names.map(n=>({n,v:latest(n,k)?.[k]})).filter(x=>x.v!=null).sort((a,b)=>b.v-a.v);
    const max=Math.max(1,...items.map(x=>Math.abs(x.v)));
    for(const x of items){let line=el('div','branch-bar-row'),track=el('div','branch-track'),bar=el('div','');bar.style.cssText='height:100%;border-radius:5px;width:'+Math.abs(x.v)/max*100+'%;background:'+(x.v<0?'#db7e80':colors[names.indexOf(x.n)]);track.append(bar);line.append(el('span','',x.n),track,el('strong','',(growth&&x.v>0?'+':'')+fmt(x.v)+(k==='baemin_orders'&&!growth?'+':'건')));s.append(line)}
    if(growth&&cmp&&k!=='baemin_orders'){const own=items.find(x=>x.n===names[0]);const rank=1+items.filter(x=>x.v>own.v).length;s.append(el('p','hint','권선점 '+rank+'위 · 일평균 '+(own.v/cmp.days).toFixed(1)+'건 순증'))}
    if(k==='baemin_orders')s.append(el('p','hint','+는 앱에 표시된 하한값입니다. 실제 판매량이나 기간 신규 주문 수와 동일하지 않습니다.'));
    return s;
  }
  function trend(k){
    const isOrders=k==='baemin_orders';
    const s=section(labels[k]+' 추이',isOrders?'실선·점: 실제 등록값 · 점선: 마지막 등록값 유지(재확인 미기록)':'기록일별 마지막 관측값 · 미기록일 보간하지 않음');
    const series=names.map(n=>{const m=new Map();for(const r of rows)if(r.branch===n&&r[k]!=null)m.set(r.observed_date,r[k]);return [...m].map(([d,v])=>({d,v}))});
    const all=series.flat();if(!all.length){s.append(el('p','hint','표시할 기록 없음'));return s}
    const observedEnd=Math.max(...all.map(x=>Date.parse(x.d)));
    const end=isOrders?Math.max(observedEnd,...rows.filter(r=>r.baemin_reviews!=null||r.baemin_orders!=null).map(r=>Date.parse(r.observed_date))):observedEnd;
    const earliest=Math.min(...all.map(x=>Date.parse(x.d))),start=period===99999?earliest:Math.max(earliest,end-period*86400000);
    const iso=t=>new Date(t).toISOString().slice(0,10);
    const shown=series.map(a=>{
      const inRange=a.filter(x=>Date.parse(x.d)>=start&&Date.parse(x.d)<=end);
      if(!isOrders)return inRange;
      const prior=a.filter(x=>Date.parse(x.d)<start).at(-1);
      if(prior&&(!inRange.length||Date.parse(inRange[0].d)>start))inRange.unshift({d:iso(start),v:prior.v,carried:true,from:prior.d});
      const last=inRange.at(-1);
      if(last&&Date.parse(last.d)<end)inRange.push({d:iso(end),v:last.v,carried:true,from:last.from||last.d});
      return inRange;
    }), pts=shown.flat();if(!pts.length){s.append(el('p','hint','표시할 기록 없음'));return s}
    const minT=isOrders?start:Math.min(...pts.map(x=>Date.parse(x.d))),maxT=isOrders?end:Math.max(...pts.map(x=>Date.parse(x.d))),maxV=Math.max(1,...pts.map(x=>x.v));
    const W=620,H=215,L=52,R=12,T=12,B=34,ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('class','branch-svg');svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('role','img');svg.setAttribute('aria-label',labels[k]+' 지점별 추이');
    const node=(tag,attrs,txt)=>{const e=document.createElementNS(ns,tag);for(const [a,v] of Object.entries(attrs))e.setAttribute(a,String(v));if(txt!=null)e.textContent=txt;svg.append(e);return e};
    const x=d=>L+(Date.parse(d)-minT)/Math.max(1,maxT-minT)*(W-L-R), y=v=>T+(1-v/maxV)*(H-T-B);
    for(let j=0;j<=4;j++){const v=maxV*j/4,yy=y(v);node('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:'#e2e8f0'});node('text',{x:L-6,y:yy+4,'text-anchor':'end','font-size':10,fill:'#8793a4'},fmt(Math.round(v)))}
    const dateLabel=d=>new Date(d).toISOString().slice(5,10);node('text',{x:L,y:H-10,'font-size':11,fill:'#64748b'},dateLabel(minT));if(maxT!==minT)node('text',{x:W-R,y:H-10,'text-anchor':'end','font-size':11,fill:'#64748b'},dateLabel(maxT));
    const wrap=el('div','branch-chart-wrap'),tip=el('div','branch-chart-tip'),tipName=el('div','branch-tip-name'),tipDate=el('div','branch-tip-date'),tipValue=el('strong','branch-tip-value'),tipMetric=el('div','branch-tip-metric');
    tip.hidden=true;tip.setAttribute('role','status');tip.append(tipName,tipDate,tipValue,tipMetric);
    const targets=[];
    shown.forEach((a,i)=>{
      if(!a.length)return;
      if(isOrders){
        for(let j=1;j<a.length;j++){
          const prev=a[j-1],p=a[j],dash=p.carried||prev.carried;
          const attrs={stroke:colors[i],fill:'none','stroke-width':i===0?3:2,'stroke-linejoin':'round'};
          if(dash)attrs['stroke-dasharray']='5 4';
          node('polyline',{...attrs,points:[x(prev.d)+','+y(prev.v),x(p.d)+','+y(prev.v),x(p.d)+','+y(p.v)].join(' ')});
        }
      }else node('polyline',{points:a.map(p=>x(p.d)+','+y(p.v)).join(' '),stroke:colors[i],fill:'none','stroke-width':i===0?3:2,'stroke-linejoin':'round'});
      for(const p of a){const cx=x(p.d),cy=y(p.v);node('circle',p.carried?{cx,cy,r:3.2,fill:'white',stroke:colors[i],'stroke-width':1.6}:{cx,cy,r:2.6,fill:colors[i]});targets.push({cx,cy,p,i})}
    });
    const marker=node('circle',{cx:0,cy:0,r:5.5,fill:'white',stroke:'#3182f6','stroke-width':2.6,'pointer-events':'none',visibility:'hidden'});
    wrap.append(svg,tip);s.append(wrap);
    let pinned=false,active=null;
    function hideTip(){active=null;tip.hidden=true;marker.setAttribute('visibility','hidden')}
    function locate(t){const r=svg.getBoundingClientRect(),w=wrap.getBoundingClientRect();return {left:r.left-w.left+t.cx/W*r.width,top:r.top-w.top+t.cy/H*r.height}}
    function showTip(t){
      active=t;const p=locate(t);tipName.textContent=names[t.i];tipName.style.color=colors[t.i];tipDate.textContent=t.p.d;tipValue.textContent=fmt(t.p.v)+(k==='baemin_orders'?'+':'건');tipMetric.textContent=t.p.carried?'마지막 등록 '+t.p.from+' · 유지값':labels[k];
      marker.setAttribute('cx',t.cx);marker.setAttribute('cy',t.cy);marker.setAttribute('stroke',colors[t.i]);marker.setAttribute('visibility','visible');tip.hidden=false;
      const width=tip.offsetWidth,height=tip.offsetHeight,available=wrap.clientWidth;
      tip.style.left=Math.max(0,Math.min(Math.max(0,available-width),p.left-width/2))+'px';
      tip.style.top=(p.top>=height+10?p.top-height-10:p.top+12)+'px';
    }
    function nearest(e,limit){const r=svg.getBoundingClientRect();if(!r.width||!r.height)return null;let best=null,distance=limit;for(const t of targets){const dx=r.left+t.cx/W*r.width-e.clientX,dy=r.top+t.cy/H*r.height-e.clientY,d=Math.hypot(dx,dy);if(d<=distance){distance=d;best=t}}return best}
    svg.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||pinned)return;const t=nearest(e,22);if(t)showTip(t);else hideTip()});
    svg.addEventListener('pointerleave',()=>{if(!pinned)hideTip()});
    svg.addEventListener('pointerdown',e=>{const t=nearest(e,e.pointerType==='touch'?30:22);if(e.pointerType==='touch'||e.pointerType==='pen'){if(!t||(pinned&&active===t)){pinned=false;hideTip();return}pinned=true;showTip(t)}else if(t){pinned=false;showTip(t)}});
    svg.addEventListener('pointercancel',()=>{pinned=false;hideTip()});
    svg.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=false;hideTip();return}if(!['ArrowLeft','ArrowRight'].includes(e.key)||!targets.length)return;e.preventDefault();const sorted=[...targets].sort((a,b)=>a.cx-b.cx||a.i-b.i),idx=sorted.indexOf(active);showTip(sorted[Math.max(0,Math.min(sorted.length-1,idx<0?0:idx+(e.key==='ArrowRight'?1:-1)))])});
    svg.addEventListener('blur',()=>{pinned=false;hideTip()});svg.setAttribute('tabindex','0');svg.setAttribute('aria-label',labels[k]+' 지점별 추이 · 좌우 방향키로 기록 확인');
    const legend=el('div','branch-legend');names.forEach((n,i)=>{const a=el('span',''),dot=el('i','dot');dot.style.background=colors[i];a.append(dot,document.createTextNode(n));legend.append(a)});s.append(legend);return s;
  }
  function periods(){let b=el('div','branch-switch');for(const [d,t] of [[7,'최근 7일'],[30,'최근 30일'],[90,'최근 90일'],[99999,'전체']]){const x=button(t,()=>{period=d;render()});x.setAttribute('aria-pressed',String(period===d));b.append(x)}return b}
  function history(){
    let s=section('등록 이력','최근 40건 · 원본 기록은 확인일 기준으로 표시합니다.');let list=el('div','branch-history');
    for(const r of rows.slice().reverse().filter(r=>platform==='baemin'?(r.baemin_reviews!=null||r.baemin_orders!=null):r.coupang_reviews!=null).slice(0,40)){
      const a=el('div','branch-history-row'),line=el('div','branch-line'),keys=platform==='baemin'?['baemin_reviews','baemin_orders']:['coupang_reviews'];line.append(el('strong','',r.branch),el('span','branch-meta',stamp(r)));a.append(line,el('div','',keys.filter(k=>r[k]!=null).map(k=>labels[k]+' '+val(r,k)).join(' · ')));
      if(r.note)a.append(el('p','branch-warn',r.note));
      if(writable&&r.observed_at&&!r.source_key)a.append(button('이 기록 삭제',async()=>{if(saving||!confirm(stamp(r)+' '+r.branch+' 기록을 삭제할까요?'))return;saving=true;try{const {error}=await db().from(table).delete().eq('id',r.id).eq('user_id',owner);if(error)throw error;await load(true)}catch(e){setStatus('삭제 실패: '+e.message,true)}finally{saving=false}},'branch-action'));
      list.append(a)
    }s.append(list);return s;
  }
  function input(){
    let s=section('플랫폼별 실적 입력','저장하는 현재 시각(한국시간)으로 기록합니다. 하루에 여러 번 입력할 수 있습니다.');
    const switcher=el('div','branch-switch');for(const [p,t] of [['baemin','배달의민족'],['coupang','쿠팡이츠']]){const b=button(t,()=>{platform=p;render()});b.setAttribute('aria-pressed',String(platform===p));switcher.append(b)}s.append(switcher);
    const field=platform==='baemin'?'baemin_reviews':'coupang_reviews',form=el('form',''),grid=el('div','branch-entry'),inputs=[];
    for(const [i,n] of names.entries()){
      const c=el('div','branch-card'+(!i?' branch-own':''));c.append(el('h3','',n+(!i?' · 우리 매장':'')));
      for(const k of (platform==='baemin'?[field,'baemin_orders']:[field])){
        const r=latest(n,k), lab=el('label','',labels[k]+(k==='baemin_orders'?' (변경 시만)':'')), inp=el('input','');
        inp.type='text';inp.inputMode='numeric';inp.autocomplete='off';inp.placeholder=k==='baemin_orders'?'변경 없으면 공란':'현재 전체 리뷰 수';inp.disabled=!writable;inp.maxLength=16;
        inp.addEventListener('input',()=>{const raw=inp.value.replace(/[^0-9]/g,'');inp.value=raw?Number(raw).toLocaleString('ko-KR'):''});
        lab.append(inp,el('small','branch-meta','직전 '+val(r,k)+' · '+stamp(r)));c.append(lab);inputs.push({n,k,inp});
      }grid.append(c)
    }form.append(grid);
    if(platform==='baemin')form.append(el('p','hint','6개월 주문 수가 13,000+로 바뀌었다면 13000만 입력하세요. 변경이 없으면 공란으로 두면 됩니다.'));
    const save=el('button','branch-save',writable?'현재 수치 저장':'조회 전용 계정');save.type='submit';save.disabled=!writable||saving;form.append(save);
    form.onsubmit=async e=>{
      e.preventDefault();if(saving||!writable||!owner)return;
      const map=new Map(),now=new Date(),when=now.toISOString(),date=day(now);
      for(const {n,k,inp} of inputs){if(!inp.value.trim())continue;const v=Number(inp.value.replace(/,/g,''));if(!Number.isSafeInteger(v)||v<0||v>2147483647){setStatus(n+' 입력값을 확인하세요.',true);return}
        const prev=latest(n,k);
        if(k==='baemin_orders'&&prev?.[k]===v)continue;
        const r=map.get(n)||{user_id:owner,branch:n,observed_at:when,observed_date:date};
        r[k]=v;if(k!== 'baemin_orders'&&prev&&v<prev[k])r.note='직전 리뷰보다 감소 · 앱 표시값 원본 기록';map.set(n,r)
      }
      if(!map.size){setStatus('새로 기록할 값을 입력하세요.',true);return}
      if([...map.values()].some(r=>r.note)&&!confirm('직전보다 감소한 리뷰 수가 있습니다. 현재 앱의 표시값이 맞으면 확인을 누르세요.'))return;
      saving=true;save.disabled=true;setStatus('저장 중…');try{
        const {error}=await db().from(table).insert([...map.values()]);if(error)throw error;
        const count=map.size;await load(true);setStatus(count+'개 지점 저장 완료 · '+new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}));
      }catch(e){setStatus('저장 실패: '+e.message,true)}finally{saving=false;save.disabled=!writable;if(body.contains(save))save.disabled=!writable;else{const b=body.querySelector('.branch-save');if(b)b.disabled=!writable}}
    };s.append(form);return s;
  }
  function render(){
    for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.branchTab===tab));
    body.replaceChildren();if(!ready){body.append(el('p','hint','자료 조회 후 사용할 수 있습니다.'));return}
    if(tab==='input'){body.append(input(),history());return}
    const keys=tab==='all'?['baemin_orders','baemin_reviews','coupang_reviews']:tab==='baemin'?['baemin_orders','baemin_reviews']:['coupang_reviews'];
    body.append(recentCards(keys),periods());
    if(tab==='all'||tab==='baemin')body.append(barChart('baemin_orders'));
    for(const k of keys.filter(k=>k!=='baemin_orders'))body.append(barChart(k,true),trend(k));
    if(tab==='baemin')body.append(trend('baemin_orders'));
    body.append(el('p','hint','리뷰 순증감은 삭제·표시 정책 변경도 포함한 관측 차이입니다. 실제 주문 수나 매출로 환산하지 않습니다. 과거 망포점 8/11 급증과 9/1 중복 날짜 기록은 원본대로 유지했습니다.'));
    body.append(button('기록 새로고침',()=>load(true),'branch-action'));
  }
  async function load(force=false){
    if(flight)return flight;if(ready&&!force)return;
    const g=generation;
    flight=(async()=>{setStatus('지점 자료 조회 중…');try{
      const client=db();if(!client)throw Error('로그인 초기화 후 다시 열어주세요.');
      if(!authHook){authHook=true;client.auth.onAuthStateChange((event,session)=>{if(!session||event==='SIGNED_OUT'){generation++;ready=false;owner=null;writable=false;rows=[];body.replaceChildren();setStatus('로그인 후 조회할 수 있습니다.')}})}
      const {data:{session},error:authError}=await client.auth.getSession();if(authError)throw authError;if(!session)throw Error('로그인이 필요합니다.');
      const {data:uid,error:ownerError}=await client.rpc('store_owner_id');if(ownerError||!uid)throw ownerError||Error('조회 권한 없음');
      const all=[];for(let i=0;;i+=1000){const {data,error}=await client.from(table).select('id,branch,observed_date,observed_at,source_order,source_key,baemin_reviews,coupang_reviews,baemin_orders,note').eq('user_id',uid).order('observed_date',{ascending:true}).order('observed_at',{ascending:true,nullsFirst:true}).order('source_order').order('id').range(i,i+999);if(error)throw error;all.push(...data);if(data.length<1000)break}
      if(g!==generation)return;rows=all;owner=uid;writable=session.user.id===uid;ready=true;render();setStatus('기록 '+fmt(rows.length)+'건 · 최신 자료 '+(rows.at(-1)?.observed_date||'없음')+(writable?'':' · 조회 전용'));
    }catch(e){if(g===generation)setStatus('조회 실패: '+e.message,true)}})();
    try{await flight}finally{flight=null}
  }
  function open(){if(!root.classList.contains('hidden'))load()}
  new MutationObserver(open).observe(root,{attributes:true,attributeFilter:['class']});open();render();
})();
