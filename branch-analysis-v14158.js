/* V14.167: competitor branch snapshots, on-demand only */
(function branchApp(){
  'use strict';
  const root=document.getElementById('marketView'); if(!root)return;
  const db=()=>window.__ksSharedDb, table='branch_snapshots_v14156', snapshotFields167='id,branch,observed_date,observed_at,source_order,source_key,baemin_reviews,coupang_reviews,baemin_orders,note', names=['권선점','인계점','아주대점','망포점'], colors=['#3182f6','#16a34a','#a855f7','#e89120'];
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
  for(const [k,t] of [['all','종합분석'],['baemin','배민 분석'],['coupang','쿠팡 분석'],['estimate','판매량 추정'],['input','데이터 입력']]){const b=button(t,()=>select(k));b.dataset.branchTab=k;nav.append(b)}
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
#marketView .branch-tip-name{font-size:16px;font-weight:800;display:flex;gap:6px 12px;flex-wrap:wrap}
#marketView .branch-tip-series{display:inline-block}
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
#marketView .branch-est-switchers{display:flex;flex-wrap:wrap;align-items:flex-start;gap:12px 26px;margin:16px 0 12px}
#marketView .branch-est-choice{min-width:0;flex:0 1 auto}
#marketView .branch-est-choice>.branch-meta{display:block;font-size:12px;font-weight:650;color:#475569;margin:0 0 5px}
#marketView .branch-est-choice>.branch-switch{display:flex;flex-wrap:nowrap;align-items:center;justify-content:flex-start;gap:3px;margin:0;padding:3px;background:#f1f5f9;border-radius:10px;width:max-content;max-width:100%}
#app #marketView .branch-est-choice>.branch-switch>button{flex:0 0 auto!important;min-width:48px;min-height:36px!important;padding:7px 12px!important;margin:0!important;border:0!important;border-radius:7px!important;font-size:13px!important;line-height:1.4!important;color:#64748b!important;background:transparent!important;white-space:nowrap}
#app #marketView .branch-est-choice>.branch-switch>button[aria-pressed=true]{color:#3182f6!important;background:white!important;font-weight:750!important;box-shadow:0 1px 4px #17203312!important;text-decoration:none!important}
#app #marketView .branch-est-choice>.branch-switch>button:hover{color:#3182f6!important}
#marketView .branch-est-period{font-size:16px;font-weight:750;color:#172033;margin:14px 0 4px}
#marketView .branch-est-output{margin-top:14px}
#marketView .branch-est-adjust{border:1px solid #e5eaf0;border-radius:12px;padding:12px;margin:14px 0}
#marketView .branch-est-adjust summary{font-size:14px;font-weight:650;cursor:pointer;margin-bottom:8px;color:#3182f6}
#marketView .branch-est-adjust input{font-size:16px;margin:3px 0 8px}
#marketView .branch-est-ranking h3{font-size:16px;margin:18px 0 10px}
#marketView .branch-est-row{margin:9px 0}
#marketView .branch-est-row>.branch-line{margin:0 0 10px}
#marketView .branch-est-row>.branch-line strong{font-size:22px}
#marketView .branch-est-track{display:flex;height:18px;width:100%;background:#edf2f8;border-radius:7px;overflow:hidden}
#marketView .branch-est-platform{display:flex;justify-content:space-between;gap:5px;flex-wrap:wrap;font-size:13px;padding:6px 0;border-bottom:1px solid #edf2f8}
@media(max-width:700px){#marketView .branch-est-switchers{flex-direction:column;align-items:stretch;gap:12px;margin:12px 0}#marketView .branch-est-choice>.branch-switch{width:100%;box-sizing:border-box}#app #marketView .branch-est-choice>.branch-switch>button{flex:1 1 0!important;min-width:0;padding:8px 5px!important;min-height:40px!important}#marketView .branch-est-row>.branch-line strong{font-size:19px}#marketView .branch-est-period{font-size:14px}}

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
  function sortSnapshots167(a,b){return a.observed_date.localeCompare(b.observed_date)||String(a.observed_at||'').localeCompare(String(b.observed_at||''))||Number(a.source_order||0)-Number(b.source_order||0)||String(a.id).localeCompare(String(b.id))}
  function syncSnapshotStatus167(){setStatus('기록 '+fmt(rows.length)+'건 · 최신 자료 '+(rows.at(-1)?.observed_date||'없음')+(writable?'':' · 조회 전용'))}
  function applySnapshots167(added=[],removed=[]){const map=new Map(rows.map(r=>[r.id,r]));for(const id of removed)map.delete(id);for(const r of added)map.set(r.id,r);rows=[...map.values()].sort(sortSnapshots167);estimateRequest164++;render();syncSnapshotStatus167()}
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
    const s=section(labels[k]+' 추이',isOrders?'변경된 주문 수만 등록 · 같은 수치는 두 색 이상의 실선으로 겹쳐 표시':'기록일별 마지막 관측값 · 미기록일 보간하지 않음');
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
    const targets=[],segments=new Map(),pointGroups=new Map(),hoverSegments=[];
    function addSegment(i,x1,y1,x2,y2){
      if(x1===x2&&y1===y2)return;
      const key=[x1,y1,x2,y2].join('|'),g=segments.get(key)||{x1,y1,x2,y2,ids:[]};
      if(!g.ids.includes(i))g.ids.push(i);segments.set(key,g);
    }
    // Split horizontal order segments at every change date to expose even partial overlaps.
    if(isOrders){
      const dates=[...new Set(shown.flatMap(a=>a.map(p=>p.d)))].sort();
      shown.forEach((a,i)=>{
        for(let j=1;j<a.length;j++){
          const prev=a[j-1],p=a[j],cuts=dates.filter(d=>d>=prev.d&&d<=p.d);
          for(let q=1;q<cuts.length;q++)addSegment(i,x(cuts[q-1]),y(prev.v),x(cuts[q]),y(prev.v));
          addSegment(i,x(p.d),y(prev.v),x(p.d),y(p.v));
        }
      });
    }else shown.forEach((a,i)=>{for(let j=1;j<a.length;j++)addSegment(i,x(a[j-1].d),y(a[j-1].v),x(a[j].d),y(a[j].v))});
    // All strokes stay centered on the true value. Wide outer solid strokes and narrow inner
    // solid strokes show each color, without moving the data or implying a change.
    for(const g of segments.values()){
      if(g.ids.length>1&&g.y1===g.y2&&isOrders)hoverSegments.push(g);
      g.ids.forEach((i,j)=>node('line',{x1:g.x1,y1:g.y1,x2:g.x2,y2:g.y2,stroke:colors[i],'stroke-width':g.ids.length>1?2.5+3.2*(g.ids.length-1-j):i===0?3:2,'stroke-linecap':'butt','pointer-events':'none','data-overlap':g.ids.length}));
    }
    shown.forEach((a,i)=>{for(const p of a){const cx=x(p.d),cy=y(p.v),t={cx,cy,p,i};targets.push(t);const key=cx+'|'+cy,g=pointGroups.get(key)||[];g.push(t);pointGroups.set(key,g)}});
    for(const group of pointGroups.values())group.forEach((t,j)=>node('circle',{cx:t.cx,cy:t.cy,r:2.6+1.7*(group.length-1-j),fill:colors[t.i],'data-overlap':group.length}));
    function matching(t){
      if(isOrders)return shown.flatMap((a,i)=>{const p=a.filter(p=>p.d<=t.p.d).at(-1);return p&&p.v===t.p.v?[{i,p}]:[]});
      return (pointGroups.get(t.cx+'|'+t.cy)||[t]).map(q=>({i:q.i,p:q.p}));
    }
    const marker=node('circle',{cx:0,cy:0,r:5.5,fill:'white',stroke:'#3182f6','stroke-width':2.6,'pointer-events':'none',visibility:'hidden'});
    wrap.append(svg,tip);s.append(wrap);
    let pinned=false,active=null;
    function hideTip(){active=null;tip.hidden=true;marker.setAttribute('visibility','hidden')}
    function locate(t){const r=svg.getBoundingClientRect(),w=wrap.getBoundingClientRect();return {left:r.left-w.left+t.cx/W*r.width,top:r.top-w.top+t.cy/H*r.height}}
    function showTip(t){
      active=t;const p=locate(t),matches=matching(t);tipName.replaceChildren();for(const q of matches.length?matches:[t]){const label=el('span','branch-tip-series',names[q.i]);label.style.color=colors[q.i];tipName.append(label)}tipDate.textContent=t.p.d;tipValue.textContent=fmt(t.p.v)+(isOrders?'+':'건');tipMetric.textContent=matches.length>1?'동일 수치 · '+matches.length+'개 지점':t.p.carried?'주문 수 유지 · 마지막 변경 등록 '+t.p.from:labels[k];
      marker.setAttribute('cx',t.cx);marker.setAttribute('cy',t.cy);marker.setAttribute('stroke',colors[t.i]);marker.setAttribute('visibility','visible');tip.hidden=false;
      const width=tip.offsetWidth,height=tip.offsetHeight,available=wrap.clientWidth;
      tip.style.left=Math.max(0,Math.min(Math.max(0,available-width),p.left-width/2))+'px';
      tip.style.top=(p.top>=height+10?p.top-height-10:p.top+12)+'px';
    }
    function nearest(e,limit){const r=svg.getBoundingClientRect();if(!r.width||!r.height)return null;let best=null,distance=limit;for(const t of targets){const dx=r.left+t.cx/W*r.width-e.clientX,dy=r.top+t.cy/H*r.height-e.clientY,d=Math.hypot(dx,dy);if(d<=distance){distance=d;best=t}}
      if(isOrders&&distance>7){const xx=(e.clientX-r.left)/r.width*W,yy=(e.clientY-r.top)/r.height*H;
        for(const g of hoverSegments){const d=Math.abs(yy-g.y1)*r.height/H;if(xx<g.x1||xx>=g.x2||d>Math.min(distance,limit))continue;
          const dt=Math.floor((minT+(xx-L)/(W-L-R)*(maxT-minT))/86400000)*86400000,ds=iso(dt);
          const i=g.ids[0],p=shown[i].filter(p=>p.d<=ds).at(-1);if(!p||Math.abs(y(p.v)-g.y1)>0.001)continue;
          best={cx:xx,cy:g.y1,p:{d:ds,v:p.v,carried:true,from:p.from||p.d},i};distance=d;
        }
      }return best}
    svg.addEventListener('pointermove',e=>{if(e.pointerType==='touch'||pinned)return;const t=nearest(e,22);if(t)showTip(t);else hideTip()});
    svg.addEventListener('pointerleave',()=>{if(!pinned)hideTip()});
    svg.addEventListener('pointerdown',e=>{const t=nearest(e,e.pointerType==='touch'?30:22);if(e.pointerType==='touch'||e.pointerType==='pen'){if(!t||(pinned&&active&&active.p.d===t.p.d&&active.p.v===t.p.v&&active.i===t.i)){pinned=false;hideTip();return}pinned=true;showTip(t)}else if(t){pinned=false;showTip(t)}});
    svg.addEventListener('pointercancel',()=>{pinned=false;hideTip()});
    svg.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=false;hideTip();return}if(!['ArrowLeft','ArrowRight'].includes(e.key)||!targets.length)return;e.preventDefault();const sorted=[...targets].sort((a,b)=>a.cx-b.cx||a.i-b.i),idx=sorted.indexOf(active);showTip(sorted[Math.max(0,Math.min(sorted.length-1,idx<0?0:idx+(e.key==='ArrowRight'?1:-1)))])});
    svg.addEventListener('blur',()=>{pinned=false;hideTip()});svg.setAttribute('tabindex','0');svg.setAttribute('aria-label',labels[k]+' 지점별 추이 · 좌우 방향키로 기록 확인');
    const legend=el('div','branch-legend');names.forEach((n,i)=>{const a=el('span',''),dot=el('i','dot');dot.style.background=colors[i];a.append(dot,document.createTextNode(n));legend.append(a)});s.append(legend);return s;
  }
  // V14.209: shared review gap chart for Baemin and Coupang; independent view modes.
  const reviewGapModes209={baemin_reviews:'cumulative',coupang_reviews:'cumulative'};
  function reviewGapData209(records,days,mode='cumulative',key='baemin_reviews'){
    const step=86400000, daily=names.map(()=>new Map()),empty={dates:[],series:[[],[],[]],start:null,end:null,estimatedDays:0,actualDays:0};
    for(const r of records){
      const i=names.indexOf(r.branch),d=r.observed_date;
      if(i<0||r[key]==null||r[key]===''||!Number.isFinite(Number(r[key])))continue;
      const t=Date.parse(d+'T00:00:00Z');if(!Number.isFinite(t))continue;
      daily[i].set(t,Number(r[key]));
    }
    const times=daily.map(m=>[...m.keys()].sort((a,b)=>a-b));
    if(times.some(a=>!a.length))return empty;
    const earliest=Math.max(...times.map(a=>a[0])),end=Math.min(...times.map(a=>a.at(-1)));
    const start=days===99999?earliest:Math.max(earliest,end-days*step);
    if(start>=end)return empty;
    // Preserve exact observations; distribute each bracketed net change evenly.
    const filled=daily.map((m,i)=>{
      const out=new Map(),a=times[i];
      for(let j=0;j<a.length;j++){
        const t=a[j],v=m.get(t);
        if(t>=start-step&&t<=end)out.set(t,{v,estimated:false});
        if(j+1>=a.length)continue;
        const next=a[j+1],span=(next-t)/step,delta=m.get(next)-v;
        for(let d=Math.max(t+step,start-step);d<next&&d<=end;d+=step){
          out.set(d,{v:v+delta*(d-t)/(next-t),estimated:true});
        }
      }
      return out;
    });
    const cumulative=mode==='cumulative', dates=[],series=[[],[],[]],base=filled.map(m=>m.get(start));
    if(base.some(v=>!v))return empty;
    let estimatedDays=0,actualDays=0;
    for(let t=cumulative?start:start+step;t<=end;t+=step){
      const ownNow=filled[0].get(t),ownPrev=cumulative?base[0]:filled[0].get(t-step);
      if(!ownNow||!ownPrev)continue;
      const own=ownNow.v-ownPrev.v,values=[];
      for(let i=1;i<names.length;i++){
        const now=filled[i].get(t),prev=cumulative?base[i]:filled[i].get(t-step);
        if(!now||!prev)continue;
        const other=now.v-prev.v,estimated=ownNow.estimated||ownPrev.estimated||now.estimated||prev.estimated;
        const p={t,i,own,other,v:own-other,estimated,ownEstimated:ownNow.estimated||ownPrev.estimated,otherEstimated:now.estimated||prev.estimated};
        series[i-1].push(p);values.push(p);
      }
      if(values.length){
        const estimated=values.some(p=>p.estimated);
        dates.push({t,own,values,estimated,ownEstimated:ownNow.estimated||ownPrev.estimated});
        if(t!==start){if(estimated)estimatedDays++;else actualDays++}
      }
    }
    return {dates,series,start,end,estimatedDays,actualDays,baseEstimated:base.some(v=>v.estimated)};
  }
  function reviewGap209(key){
    const mode=reviewGapModes209[key],cumulative=mode==='cumulative',metric=cumulative?'누적':'일별',platformName=key==='coupang_reviews'?'쿠팡':'배민';
    const s=section(platformName+' · 권선점 대비 '+metric+' 리뷰 격차',cumulative?'조회 시작일 0 기준 · 권선점 누적 순증감 − 비교 지점 누적 순증감':'권선점 일별 순증감 − 비교 지점 일별 순증감 · 0 위는 권선점 우세');
    const controls=el('div','branch-switch');
    for(const [k,label] of [['cumulative','누적 격차'],['daily','일별 격차']]){
      const b=button(label,()=>{if(reviewGapModes209[key]!==k){reviewGapModes209[key]=k;s.replaceWith(reviewGap209(key))}});b.setAttribute('aria-pressed',String(mode===k));controls.append(b)
    }
    s.append(controls);
    const {dates,series,start,end,estimatedDays,actualDays,baseEstimated}=reviewGapData209(rows,period,mode,key),step=86400000,iso=t=>new Date(t).toISOString().slice(0,10);
    const signed=v=>{const n=Math.round(v*10)/10;return (n>0?'+':'')+fmt(n===0?0:n)};
    const legend=el('div','branch-legend');
    for(const i of [1,3,2]){const a=el('span',''),dot=el('i','dot');dot.style.background=colors[i];a.append(dot,document.createTextNode(names[i]));legend.append(a)}
    const estLegend=el('span','','');estLegend.append(el('span','','┄┄'),document.createTextNode('평균 추정'));legend.append(estLegend);s.append(legend);
    if(!dates.length){s.append(el('p','hint','4개 지점의 비교 가능한 기록 기간이 부족합니다.'));return s}
    s.append(el('p','hint',iso(start)+' ~ '+iso(end)+' · '+Math.round((end-start)/step)+'일'+(baseEstimated?' · 시작 기준 평균 추정':'')));
    const maxAbs=series.flat().reduce((m,p)=>Math.max(m,Math.abs(p.v)),1),tick=Math.max(1,Math.ceil(maxAbs/2)),lim=2*tick;
    const W=root.clientWidth&&root.clientWidth<570?360:720,H=240,L=40,R=12,T=18,B=30,ns='http://www.w3.org/2000/svg';
    const svg=document.createElementNS(ns,'svg');svg.setAttribute('class','branch-svg');svg.setAttribute('viewBox','0 0 '+W+' '+H);svg.setAttribute('role','img');svg.setAttribute('tabindex','0');svg.setAttribute('aria-label',platformName+' 권선점 대비 '+metric+' 리뷰 순증감 격차 · 좌우 방향키로 날짜 확인');
    const node=(tag,attrs,txt)=>{const e=document.createElementNS(ns,tag);for(const [a,v] of Object.entries(attrs))e.setAttribute(a,String(v));if(txt!=null)e.textContent=txt;svg.append(e);return e};
    const x=t=>end===start?(L+W-R)/2:L+(t-start)/(end-start)*(W-L-R),y=v=>T+(lim-v)/(2*lim)*(H-T-B);
    node('rect',{x:L,y:T,width:W-L-R,height:y(0)-T,fill:'#16a34a',opacity:'.035'});
    node('rect',{x:L,y:y(0),width:W-L-R,height:H-B-y(0),fill:'#ef4444',opacity:'.035'});
    for(const v of [-lim,-tick,0,tick,lim]){
      const yy=y(v);node('line',{x1:L,x2:W-R,y1:yy,y2:yy,stroke:v===0?'#94a3b8':'#e2e8f0','stroke-width':v===0?1.5:1});
      node('text',{x:L-6,y:yy+4,'text-anchor':'end','font-size':11,fill:'#64748b'},signed(v));
    }
    node('text',{x:W-R-3,y:T+11,'text-anchor':'end','font-size':10,fill:'#15803d'},'권선점 우세');
    node('text',{x:W-R-3,y:H-B-5,'text-anchor':'end','font-size':10,fill:'#b91c1c'},'권선점 열세');
    const tickCount=W===360?3:5;
    const ticks=[...new Set(Array.from({length:tickCount},(_,i)=>start+Math.round((end-start)/step*i/(tickCount-1))*step))];
    ticks.forEach((t,i)=>node('text',{x:x(t),y:H-9,'text-anchor':i===0?'start':i===ticks.length-1?'end':'middle','font-size':11,fill:'#64748b'},iso(t).slice(5)));
    const segments=new Map(),points=new Map();
    for(const a of series)for(let j=0;j<a.length;j++){
      const p=a[j],prev=a[j-1],cx=x(p.t),cy=y(p.v),pk=cx+'|'+cy,pg=points.get(pk)||[];pg.push(p);points.set(pk,pg);
      if(prev&&p.t-prev.t===step){const estimated=prev.estimated||p.estimated,key=[prev.t,prev.v,p.t,p.v,estimated].join('|'),g=segments.get(key)||{prev,p,estimated,ids:[]};g.ids.push(p.i);segments.set(key,g)}
    }
    for(const g of segments.values())g.ids.forEach((i,j)=>node('line',{x1:x(g.prev.t),y1:y(g.prev.v),x2:x(g.p.t),y2:y(g.p.v),stroke:colors[i],'stroke-width':2+2.1*(g.ids.length-1-j),'stroke-linecap':'round','stroke-dasharray':g.estimated?'3 3':'none',opacity:g.estimated?.8:1}));
    for(const g of points.values()){const actual=g.filter(p=>!p.estimated);actual.forEach((p,j)=>node('circle',{cx:x(p.t),cy:y(p.v),r:2.7+1.6*(actual.length-1-j),fill:colors[p.i]}))}
    const guide=node('line',{x1:0,x2:0,y1:T,y2:H-B,stroke:'#64748b','stroke-dasharray':'3 3',visibility:'hidden','pointer-events':'none'});
    const wrap=el('div','branch-chart-wrap'),tip=el('div','branch-chart-tip');tip.hidden=true;tip.style.minWidth='0';tip.style.fontSize='12px';tip.style.padding='9px 11px';tip.setAttribute('role','status');wrap.append(svg,tip);s.append(wrap);
    let active=null,pinned=false;
    function hide(){active=null;tip.hidden=true;guide.setAttribute('visibility','hidden')}
    function show(d){
      active=d;tip.replaceChildren(el('div','branch-tip-date',iso(d.t)+(d.estimated?' · 평균 추정 포함':'')),el('strong','',names[0]+' '+signed(d.own)+'건'+(d.ownEstimated?' (추정)':'')));
      for(const i of [1,3,2]){
        const p=d.values.find(v=>v.i===i),line=el('div','');
        line.textContent=names[i]+' '+(p?signed(p.other)+'건'+(p.otherEstimated?' (추정)':'')+' · 격차 '+signed(p.v)+'건'+(p.estimated?' (추정)':''):'기록 부족');line.style.color=colors[i];tip.append(line);
      }
      const cx=x(d.t);guide.setAttribute('x1',cx);guide.setAttribute('x2',cx);guide.setAttribute('visibility','visible');tip.hidden=false;
      const r=svg.getBoundingClientRect(),wr=wrap.getBoundingClientRect(),px=r.left-wr.left+cx/W*r.width;
      tip.style.left=Math.max(0,Math.min(Math.max(0,wrap.clientWidth-tip.offsetWidth),px-tip.offsetWidth/2))+'px';tip.style.top='0px';
    }
    function nearest(e){const r=svg.getBoundingClientRect();if(!r.width||e.clientY<r.top||e.clientY>r.bottom)return null;let best=null,dist=e.pointerType==='touch'?30:22;for(const d of dates){const a=Math.abs(r.left+x(d.t)/W*r.width-e.clientX);if(a<=dist){best=d;dist=a}}return best}
    svg.addEventListener('pointermove',e=>{if(pinned||e.pointerType==='touch')return;const d=nearest(e);d?show(d):hide()});
    svg.addEventListener('pointerleave',()=>{if(!pinned)hide()});
    svg.addEventListener('pointerdown',e=>{const d=nearest(e);if(!d||(pinned&&active===d)){pinned=false;hide();return}pinned=e.pointerType!=='mouse';show(d)});
    svg.addEventListener('pointercancel',()=>{pinned=false;hide()});
    svg.addEventListener('keydown',e=>{if(e.key==='Escape'){pinned=false;hide();return}if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const j=dates.indexOf(active);show(dates[Math.max(0,Math.min(dates.length-1,j<0?0:j+(e.key==='ArrowRight'?1:-1)))])});
    svg.addEventListener('blur',()=>{pinned=false;hide()});
    if(cumulative){
      const last=dates.at(-1),summary=el('div','branch-grid');
      summary.style.gridTemplateColumns='repeat(3,minmax(0,1fr))';summary.style.gap='5px';
      for(const i of [1,3,2]){
        const p=last.values.find(v=>v.i===i),c=el('div','branch-card');c.style.padding='8px';c.style.textAlign='center';
        c.append(el('span','branch-meta',names[i]+' 대비'),el('strong','',p?signed(p.v)+'건':'—'));
        c.lastChild.style.color=p?.v<0?'#b91c1c':p?.v>0?'#15803d':'#64748b';if(p?.estimated)c.append(el('span','branch-meta','평균 추정'));summary.append(c);
      }
      s.append(summary)
    }
    s.append(el('p','hint','실측 '+fmt(actualDays)+'일 · 평균 추정 포함 '+fmt(estimatedDays)+'일 · 미기록 구간은 앞뒤 실제 누적 수의 차이를 경과일로 나눠 균등 반영합니다. 점선은 추정 포함 구간이며 원본은 수정하지 않습니다. 첫 기록 이전·마지막 기록 이후는 추정하지 않으며 당일 기록은 잠정 수치입니다.'));
    return s;
  }
  function periods(){let b=el('div','branch-switch');for(const [d,t] of [[7,'최근 7일'],[30,'최근 30일'],[90,'최근 90일'],[99999,'전체']]){const x=button(t,()=>{period=d;render()});x.setAttribute('aria-pressed',String(period===d));b.append(x)}return b}
  function history(){
    let s=section('등록 이력','최근 40건 · 원본 기록은 확인일 기준으로 표시합니다.');let list=el('div','branch-history');
    for(const r of rows.slice().reverse().filter(r=>platform==='baemin'?(r.baemin_reviews!=null||r.baemin_orders!=null):r.coupang_reviews!=null).slice(0,40)){
      const a=el('div','branch-history-row'),line=el('div','branch-line'),keys=platform==='baemin'?['baemin_reviews','baemin_orders']:['coupang_reviews'];line.append(el('strong','',r.branch),el('span','branch-meta',stamp(r)));a.append(line,el('div','',keys.filter(k=>r[k]!=null).map(k=>labels[k]+' '+val(r,k)).join(' · ')));
      if(r.note)a.append(el('p','branch-warn',r.note));
      if(writable&&r.observed_at&&!r.source_key)a.append(button('이 기록 삭제',async()=>{if(saving||flight||!confirm(stamp(r)+' '+r.branch+' 기록을 삭제할까요?'))return;const g=generation,uid=owner;saving=true;try{const {data,error}=await db().from(table).delete().eq('id',r.id).eq('user_id',uid).select('id');if(error)throw error;if(g!==generation||uid!==owner)return;if(!data?.some(x=>x.id===r.id)){setStatus('삭제 확인 필요 · 기록 새로고침 후 확인하세요.',true);return}applySnapshots167([], [r.id]);}catch(e){if(g===generation)setStatus('삭제 실패: '+e.message,true)}finally{saving=false;const b=body.querySelector('.branch-save');if(b)b.disabled=!writable}},'branch-action'));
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
      e.preventDefault();if(saving||flight||!writable||!owner)return;
      const map=new Map(),now=new Date(),when=now.toISOString(),date=day(now);
      for(const {n,k,inp} of inputs){if(!inp.value.trim())continue;const v=Number(inp.value.replace(/,/g,''));if(!Number.isSafeInteger(v)||v<0||v>2147483647){setStatus(n+' 입력값을 확인하세요.',true);return}
        const prev=latest(n,k);
        if(k==='baemin_orders'&&prev?.[k]===v)continue;
        const r=map.get(n)||{user_id:owner,branch:n,observed_at:when,observed_date:date};
        r[k]=v;if(k!== 'baemin_orders'&&prev&&v<prev[k])r.note='직전 리뷰보다 감소 · 앱 표시값 원본 기록';map.set(n,r)
      }
      if(!map.size){setStatus('새로 기록할 값을 입력하세요.',true);return}
      if([...map.values()].some(r=>r.note)&&!confirm('직전보다 감소한 리뷰 수가 있습니다. 현재 앱의 표시값이 맞으면 확인을 누르세요.'))return;
      const g=generation,uid=owner;saving=true;save.disabled=true;setStatus('저장 중…');try{
        const {data,error}=await db().from(table).insert([...map.values()]).select(snapshotFields167);if(error)throw error;
        if(g!==generation||uid!==owner)return;
        if(!data||data.length!==map.size){for(const {inp} of inputs)inp.value='';setStatus('저장 응답 확인 필요 · 중복 입력하지 말고 기록 새로고침 후 확인하세요.',true);return}
        applySnapshots167(data);setStatus(data.length+'개 지점 저장 완료 · '+new Date().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}));
      }catch(e){setStatus('저장 실패: '+e.message,true)}finally{saving=false;save.disabled=!writable;if(body.contains(save))save.disabled=!writable;else{const b=body.querySelector('.branch-save');if(b)b.disabled=!writable}}
    };s.append(form);return s;
  }
  const estimate164=(function salesEstimateModule(){
  const channels=[{id:'baemin',key:'baemin_reviews',name:'배민',color:'#0d9488'},{id:'coupang',key:'coupang_reviews',name:'쿠팡',color:'#3182f6'}];
  const names=['권선점','인계점','아주대점','망포점'];
  const dateShift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
  const dayDiff=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
  function snapshots(rows){
    const m=new Map();
    for(const r of rows){for(const c of channels){if(r[c.key]==null)continue;const v=Number(r[c.key]);if(!Number.isFinite(v)||v<0)continue; m.set([r.branch,r.observed_date,c.id].join('|'),v)}}
    const days=[...new Set(rows.map(r=>r.observed_date))].filter(d=>names.every(n=>channels.every(c=>m.has([n,d,c.id].join('|'))))).sort();
    const value=(n,d,c)=>m.get([n,d,c].join('|'));
    return {days,value};
  }
  function choose(rows,targetDays,calDays,today){
    const snap=snapshots(rows),days=snap.days.filter(d=>d<=today);
    const end=days.at(-1);if(!end)return null;
    const earlier=days.filter(d=>d<end);if(!earlier.length)return null;
    const before=n=>earlier.filter(d=>d<=dateShift(end,-n)).at(-1);
    const start=targetDays===0?earlier.at(-1):before(targetDays)||earlier[0];
    const calStart=before(calDays)||earlier[0];
    return {start,end,calStart,from:start<calStart?start:calStart,to:dateShift(end,-1),snap,targetDays:dayDiff(start,end),calDays:dayDiff(calStart,end)};
  }
  function summarize(rows,start,end,channel){
    const selected=rows.filter(r=>r.channel===channel&&r.sale_date>=start&&r.sale_date<end);
    const dates=new Set(),days=dayDiff(start,end);let orders=0,sales=0,invalid=false;
    for(const r of selected){
      if(dates.has(r.sale_date)||r.orders==null||r.sales==null){invalid=true;continue}
      const rawOrders=Number(r.orders),rawSales=Number(r.sales);
      const o=rawOrders-Number(r._recookBillCount14103||0)-Number(r._nonDemandOrders14136||0);
      const a=rawSales-Number(r._recookGross14102||0)-Number(r._nonDemandGross14136||0)-Number(r._deliveryFee14109||0);
      if(!Number.isFinite(o)||!Number.isFinite(a)||o<0||a<0){invalid=true;continue}
      dates.add(r.sale_date);orders+=o;sales+=a;
    }
    return {orders,sales,days,covered:dates.size,complete:!invalid&&dates.size===days};
  }
  function analyze(plan,rows){
    const data=channels.map(c=>{
      const cal=summarize(rows,plan.calStart,plan.end,c.id),actual=summarize(rows,plan.start,plan.end,c.id);
      const delta=n=>plan.snap.value(n,plan.end,c.id)-plan.snap.value(n,plan.start,c.id);
      const reviews=plan.snap.value(names[0],plan.end,c.id)-plan.snap.value(names[0],plan.calStart,c.id);
      const rate=cal.complete&&plan.calDays>=14&&cal.orders>=100&&reviews>=10&&reviews<=cal.orders?reviews/cal.orders:null;
      const aov=rate&&cal.sales>0?cal.sales/cal.orders:null;
      return {...c,cal,actual,delta,reviews,rate,aov};
    });return data;
  }
  function estimate(data,n,manual={}){
    return data.map(c=>{
      const reviews=c.delta(n);
      const rate=manual[c.id]?.rate??c.rate,aov=manual[c.id]?.aov??c.aov;
      if(n===names[0])return {...c,reviews,orders:c.actual.complete?c.actual.orders:null,sales:c.actual.complete?c.actual.sales:null,low:null,high:null,actualFlag:true};
      if(!Number.isFinite(reviews)||reviews<0||!(rate>0&&rate<=1&&aov>0))return {...c,reviews,orders:null,sales:null,low:null,high:null,actualFlag:false};
      const orders=reviews/rate,sales=orders*aov;
      return {...c,reviews,orders,sales,low:reviews/Math.min(1,rate*1.2)*aov*.9,high:reviews/(rate*.8)*aov*1.1,actualFlag:false};
    });
  }
  return {channels,names,choose,summarize,analyze,estimate,dateShift,dayDiff};
})();

  let estimateTarget164=0,estimateCal164=60,estimateCache164=null,estimateRequest164=0,estimateManual164={},estimateMode164='all';
  function resetEstimate164(){estimateCache164=null;estimateManual164={};estimateRequest164++}
  async function estimateSales164(plan){
    const client=db(),uid=owner;
    if(!client||!uid||typeof window.ksMergeSales45!=='function')throw Error('통합 매출 기능을 불러오지 못했습니다.');
    const cached=estimateCache164;
    if(cached&&cached.owner===uid&&cached.from<=plan.from&&cached.to>=plan.to&&cached.expires>Date.now())return cached.flight;
    const entry={owner:uid,from:plan.from,to:plan.to,expires:Date.now()+270000};
    entry.flight=(async()=>{
      const manual=[];
      for(let i=0;i<10000;i+=500){
        const {data,error}=await client.from('daily_sales').select('sale_date,channel,sales,orders,notes').eq('user_id',uid).in('channel',['baemin','coupang']).gte('sale_date',plan.from).lte('sale_date',plan.to).order('sale_date').order('channel').range(i,i+499);
        if(error)throw error;manual.push(...(data||[]));if(!data||data.length<500)break;if(i===9500)throw Error('매출 조회 범위 초과');
      }
      return window.ksMergeSales45(client,uid,manual,plan.from,plan.to);
    })();
    estimateCache164=entry;entry.flight.catch(()=>{if(estimateCache164===entry)estimateCache164=null});return entry.flight;
  }
  function estimatePanel164(){
    const s=section('경쟁 지점 판매량 추정','권선점 실제 주문·상품매출 및 리뷰 순증가율 기준 · 다른 지점은 추정치');
    const choice=(label,options,selected,onchange)=>{const box=el('div','branch-est-choice');box.append(el('small','branch-meta',label));const bar=el('div','branch-switch');for(const [k,t] of options){const b=button(t,()=>onchange(k));b.setAttribute('aria-pressed',String(k===selected));bar.append(b)}box.append(bar);return box};
    const switchers=el('div','branch-est-switchers');
    switchers.append(choice('분석 기간',[[0,'최근 기록'],[7,'7일'],[30,'30일'],[90,'90일']],estimateTarget164,v=>{estimateTarget164=v;render()}),choice('권선점 환산 기준',[[30,'30일'],[60,'60일'],[90,'90일']],estimateCal164,v=>{estimateCal164=v;estimateManual164={};render()}),choice('플랫폼',[['all','전체'],['baemin','배민'],['coupang','쿠팡']],estimateMode164,v=>{estimateMode164=v;render()}));
    s.append(switchers);
    const plan=estimate164.choose(rows,estimateTarget164,estimateCal164,day(new Date()));
    if(!plan){s.append(el('p','hint','4개 지점의 배민·쿠팡 공통 리뷰 기록일이 2개 이상 필요합니다.'));return s}
    s.append(el('p','branch-est-period','리뷰 비교 '+plan.start+' ~ '+plan.end+' ('+plan.targetDays+'일)'));
    s.append(el('p','hint','매출 비교 '+plan.start+' ~ '+plan.to+' · 환산 기준 '+plan.calStart+' ~ '+plan.end+' ('+plan.calDays+'일) · 입력 시각 차이와 당일 미완료 매출을 고려해 종료일 매출은 제외합니다. 요청 기간과 정확히 일치하는 기록이 없으면 이전 공통 기록일을 사용합니다.'));
    const output=el('div','branch-est-output'),msg=el('p','hint','권선점 실제 매출 자료 조회 중…');output.append(msg);s.append(output);
    const req=++estimateRequest164,uid=owner;
    estimateSales164(plan).then(raw=>{
      if(req!==estimateRequest164||owner!==uid||tab!=='estimate')return;
      const data=estimate164.analyze(plan,raw);
      const draw=()=>{
        output.replaceChildren();
        const active=data.filter(c=>estimateMode164==='all'||c.id===estimateMode164);
        const grid=el('div','branch-grid');
        for(const c of active){
          const card=el('div','branch-card');const h=el('h3','',c.name+' 환산 기준');h.style.color=c.color;card.append(h);
          const metrics=[['리뷰 순증가율',c.rate==null?'—':(c.rate*100).toFixed(2)+'%'],['평균 객단가',c.aov==null?'—':fmt(Math.round(c.aov))+'원'],['실제 주문',c.cal.complete?fmt(c.cal.orders)+'건':'자료 부족'],['리뷰 순증가',fmt(c.reviews)+'건'],['리뷰 1건당 환산 매출',c.aov&&c.rate?fmt(Math.round(c.aov/c.rate))+'원':'—']];
          for(const [k,v] of metrics){const l=el('div','branch-line');l.append(el('span','',k),el('strong','',v));card.append(l)}
          card.append(el('p','branch-meta','매출 자료 '+c.cal.covered+'/'+c.cal.days+'일 확인'));
          if(!c.rate||!c.aov)card.append(el('p','branch-warn','표본 또는 매출 자료 부족: 자동 추정하지 않습니다. (최소 14일·주문 100건·순증 리뷰 10건)'));
          grid.append(card);
        }output.append(grid);
        const detail=el('details','branch-est-adjust');detail.open=Object.keys(estimateManual164).length>0;detail.append(el('summary','','환산 조건 직접 변경 · 시뮬레이션'));
        const manualGrid=el('div','branch-grid'),fields=[];
        for(const c of active){const box=el('div','branch-card');box.append(el('h3','',c.name));for(const [k,label,value] of [['rate','리뷰 증가율 (%)',estimateManual164[c.id]?.rate!=null?estimateManual164[c.id].rate*100:c.rate==null?'':(c.rate*100).toFixed(2)],['aov','객단가 (원)',estimateManual164[c.id]?.aov??(c.aov==null?'':Math.round(c.aov))]]){const lab=el('label','',label),input=el('input','');input.type='number';input.min='0';input.step=k==='rate'?'0.01':'1';input.inputMode='decimal';input.value=String(value);lab.append(input);box.append(lab);fields.push({c,k,input})}manualGrid.append(box)}
        detail.append(manualGrid);
        const actions=el('div','branch-switch');actions.append(button('조건 적용',()=>{const next={...estimateManual164};for(const {c,k,input} of fields){const n=Number(input.value);if(!input.value||!Number.isFinite(n)||n<=0||k==='rate'&&n>100){notice.textContent='리뷰 증가율은 0 초과 100% 이하, 객단가는 0원 초과로 입력하세요.';return}next[c.id]={...next[c.id],[k]:k==='rate'?n/100:n}}estimateManual164=next;draw()},'branch-action'),button('실측 기준 복원',()=>{estimateManual164={};draw()},'branch-action'));
        const notice=el('p','branch-warn','');detail.append(actions,notice);output.append(detail);
        const rows164=estimate164.names.map(n=>{const parts=estimate164.estimate(data,n,estimateManual164).filter(c=>estimateMode164==='all'||c.id===estimateMode164);const complete=parts.every(c=>c.orders!=null&&c.sales!=null);return {n,parts,orders:complete?parts.reduce((a,c)=>a+c.orders,0):null,sales:complete?parts.reduce((a,c)=>a+c.sales,0):null,low:complete&&n!=='권선점'?parts.reduce((a,c)=>a+c.low,0):null,high:complete&&n!=='권선점'?parts.reduce((a,c)=>a+c.high,0):null}});
        rows164.sort((a,b)=>(b.sales??-1)-(a.sales??-1));
        const ranking=el('div','branch-est-ranking');ranking.append(el('h3','','지점별 '+(estimateMode164==='all'?'배민+쿠팡':active[0].name)+' 상품매출 비교'));
        if(Object.keys(estimateManual164).length)ranking.append(el('p','branch-warn','직접 변경한 환산 조건 적용 중 · 경쟁점 추정치만 변경'));
        const max=Math.max(1,...rows164.map(r=>r.sales||0));
        for(const [i,r] of rows164.entries()){
          const box=el('div','branch-card branch-est-row'+(r.n==='권선점'?' branch-own':''));
          const title=el('div','branch-line');title.append(el('span','',r.n+(r.n==='권선점'?' · 실제':' · 추정')),el('strong','',r.sales==null?'자료 부족':fmt(Math.round(r.sales/10000))+'만원'));box.append(title);
          if(r.sales!=null){const track=el('div','branch-est-track');for(const c of r.parts){const b=el('div','');b.style.cssText='height:100%;background:'+c.color+';width:'+Math.max(0,c.sales/max*100)+'%';track.append(b)}box.append(track,el('p','branch-meta','주문 '+fmt(Math.round(r.orders))+'건'+(r.low!=null?' · 매출 시나리오 '+fmt(Math.round(r.low/10000))+'~'+fmt(Math.round(r.high/10000))+'만원':'')))}
          for(const c of r.parts){const line=el('div','branch-est-platform');line.append(el('span','',c.name+' · 리뷰 '+(c.reviews>=0?'+':'')+fmt(c.reviews)+'건'),el('span','',c.sales==null?'추정 불가':fmt(Math.round(c.orders))+'건 / '+fmt(Math.round(c.sales/10000))+'만원'));box.append(line)}
          if(estimateMode164!=='coupang'){const o=rows.filter(x=>x.branch===r.n&&x.baemin_orders!=null&&x.observed_date<=plan.end).at(-1);box.append(el('p','branch-meta','배민 6개월 표시 주문 '+(o?fmt(o.baemin_orders)+'+ · '+o.observed_date+' 등록':'자료 없음')+' (비교 참고값)'))}
          ranking.append(box);
        }
        output.append(ranking,el('p','hint','추정 주문 = 리뷰 순증가 ÷ 권선점 리뷰 순증가율 · 추정 상품매출 = 추정 주문 × 권선점 평균 객단가. 권선점은 실제 완료일 고객 주문·상품매출(재조리 보전 및 별도 배달비 제외)입니다. 추정 범위는 리뷰율 ±20%, 객단가 ±10%의 가정 시나리오이며 통계적 신뢰구간이 아닙니다. 리뷰 삭제·작성 지연·이벤트·지점별 객단가 차이가 있어 실제 경쟁점 매출과 다를 수 있습니다. 6개월 주문은 이동 집계 표시 하한으로 실제 기간 주문을 검증하는 수치가 아닙니다.'));
      };
      draw();
    }).catch(e=>{if(req===estimateRequest164&&tab==='estimate')msg.textContent='매출 조회 실패: '+e.message});
    return s;
  }
  function render(){
    for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.branchTab===tab));
    body.replaceChildren();if(!ready){body.append(el('p','hint','자료 조회 후 사용할 수 있습니다.'));return}
    if(tab==='input'){body.append(input(),history(),button('기록 새로고침',()=>load(true),'branch-action'));return}
    if(tab==='estimate'){body.append(estimatePanel164(),button('자료 새로고침',()=>load(true),'branch-action'));return}
    const keys=tab==='all'?['baemin_orders','baemin_reviews','coupang_reviews']:tab==='baemin'?['baemin_orders','baemin_reviews']:['coupang_reviews'];
    body.append(recentCards(keys),periods());
    if(tab==='all'||tab==='baemin')body.append(barChart('baemin_orders'));
    for(const k of keys.filter(k=>k!=='baemin_orders')){body.append(barChart(k,true),trend(k),reviewGap209(k))}
    if(tab==='baemin')body.append(trend('baemin_orders'));
    body.append(el('p','hint','리뷰 순증감은 삭제·표시 정책 변경도 포함한 관측 차이입니다. 판매량 추정 탭에서 권선점 실측 기준으로 별도 환산합니다. 과거 망포점 8/11 급증과 9/1 중복 날짜 기록은 원본대로 유지했습니다.'));
    body.append(button('기록 새로고침',()=>load(true),'branch-action'));
  }
  async function load(force=false){
    if(flight)return flight;if(saving||ready&&!force)return;
    const g=generation;
    flight=(async()=>{setStatus('지점 자료 조회 중…');try{
      const client=db();if(!client)throw Error('로그인 초기화 후 다시 열어주세요.');
      if(!authHook){authHook=true;client.auth.onAuthStateChange((event,session)=>{if(!session||event==='SIGNED_OUT'){generation++;resetEstimate164();ready=false;owner=null;writable=false;rows=[];body.replaceChildren();setStatus('로그인 후 조회할 수 있습니다.')}})}
      const {data:{session},error:authError}=await client.auth.getSession();if(authError)throw authError;if(!session)throw Error('로그인이 필요합니다.');
      const {data:uid,error:ownerError}=await client.rpc('store_owner_id');if(ownerError||!uid)throw ownerError||Error('조회 권한 없음');
      const all=[];for(let i=0;;i+=1000){const {data,error}=await client.from(table).select(snapshotFields167).eq('user_id',uid).order('observed_date',{ascending:true}).order('observed_at',{ascending:true,nullsFirst:true}).order('source_order').order('id').range(i,i+999);if(error)throw error;all.push(...data);if(data.length<1000)break}
      if(g!==generation)return;resetEstimate164();rows=all;owner=uid;writable=session.user.id===uid;ready=true;render();syncSnapshotStatus167();
    }catch(e){if(g===generation)setStatus('조회 실패: '+e.message,true)}})();
    try{await flight}finally{flight=null}
  }
  function open(){if(!root.classList.contains('hidden'))load()}
  new MutationObserver(open).observe(root,{attributes:true,attributeFilter:['class']});open();render();
})();
