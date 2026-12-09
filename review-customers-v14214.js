/* V14.214 — Baemin nickname counts and three-review classification. */
(function(root){
'use strict';
const specs={
 baemin:{name:'배민',table:'store_baemin_reviews',id:'review_id',date:'created_at_text',compact:'review_id,nickname,created_at_text,rating,contents',detail:'review_id,nickname,created_at_text,rating,contents,answered,reply_original'},
 coupang:{name:'쿠팡이츠',table:'store_coupang_reviews',id:'review_key',date:'review_date',compact:'review_key,nickname,review_date,rating,order_count:source_data->order_count',detail:'review_key,nickname,review_date,rating,review_text,order_number,reply_status,reply_candidate,order_count:source_data->order_count,order_date:source_data->order_date,menu:source_data->menu,delivery_type:source_data->delivery_type'},
 yogiyo:{name:'요기요',table:'store_yogiyo_reviews',id:'review_id',date:'review_date',compact:'review_id,nickname,review_date,rating',detail:'review_id,nickname,review_date,rating,review_text,menu,reply_status,reply_text'}
};
const norm=v=>typeof v==='string'?v.trim():'',count=v=>{if(v==null||v==='')return null;const n=Number(String(v).replace(/[\s,]/g,'').replace(/회(?:주문)?$/,''));return Number.isSafeInteger(n)&&n>0?n:null},day=v=>{const m=String(v||'').match(/^(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);return m?m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0'):''};
function pattern211(text){
 const v=String(text||'').normalize('NFC').trim().replace(/\s+/g,' ').replace(/[~～.!！。?？\s]+$/g,'').trim();
 return v.length>=5&&v.length<=160&&!/(전화|주소|연락처|계좌|아드님|따님|아들|딸|아이|가족|남편|아내|병원|질병|알레르기|임신|학교|회사|\d{3,}|@)/.test(v)?v:null;
}
function decisions211(v){
 const excluded=new Set(Array.isArray(v?.excluded)?v.excluded.filter(x=>typeof x==='string'):[]);
 const groups=new Map(),conflicts=new Set();
 for(const g of Array.isArray(v?.groups)?v.groups:[]){if(typeof g?.id!=='string'||!Array.isArray(g.ids))continue;for(const id of g.ids){if(typeof id!=='string'||excluded.has(id))continue;if(groups.has(id)&&groups.get(id)!==g.id)conflicts.add(id);else groups.set(id,g.id)}}
 for(const id of conflicts){groups.delete(id);excluded.add(id)}
 return {groups,excluded};
}
function candidates211(rows,settings){
 const d=decisions211(settings),m=new Map();
 for(const r of rows){const id=String(r.id),p=pattern211(r.text);if(!p||!r.date||d.excluded.has(id))continue;if(!m.has(p))m.set(p,[]);m.get(p).push(r)}
 const patterns=[];
 for(const [p,rr] of m){const g=new Set(rr.map(r=>d.groups.get(String(r.id))).filter(Boolean));if(g.size>1||rows.some(r=>d.excluded.has(String(r.id))&&pattern211(r.text)===p))continue;const days=new Set(rr.map(r=>r.date));if(rr.length>=4&&days.size>=4)patterns.push({pattern:p,ids:rr.map(r=>String(r.id)),count:rr.length})}
 return {patterns,groups:d.groups,excluded:d.excluded};
}
function repeat211(current,prior,settings){
 const d=decisions211(settings),id=String(current.id);if(d.excluded.has(id))return null;
 const gid=d.groups.get(id),p=pattern211(current.text);if(!p)return null;
 const same=prior.filter(r=>pattern211(r.text)===p),safe=same.filter(r=>!d.excluded.has(String(r.id)));
 if(gid){const own=safe.filter(r=>d.groups.get(String(r.id))===gid);return own.length?{kind:'owner',count:own.length}:null}
 if(same.some(r=>d.excluded.has(String(r.id))))return null;
 const gids=new Set(safe.map(r=>d.groups.get(String(r.id))).filter(Boolean));if(gids.size>1)return null;
 const days=new Set(safe.map(r=>r.date));if(safe.length>=4&&days.size>=4)return {kind:'pattern',count:safe.length};
 return null;
}



function baeminRows211(rows){return rows.filter(r=>r.platform==='baemin').map(r=>({id:String(r.review_id),text:r.contents||'',date:day(r.created_at_text)}))}
function analyze211(rows,settings){
 const rr=baeminRows211(rows),a=candidates211(rr,settings),confirmed=new Map();for(const r of rr){const gid=a.groups.get(r.id);if(gid){if(!confirmed.has(gid))confirmed.set(gid,[]);confirmed.get(gid).push(r.id)}}
 const auto=new Set(a.patterns.flatMap(x=>x.ids).filter(id=>!a.groups.has(id))),excluded=rr.filter(r=>a.excluded.has(r.id)).length,variants=new Set(rr.map(r=>pattern211(r.text)).filter(Boolean)).size;
 return {confirmed,auto,patterns:a.patterns,excluded,variants,total:rr.length,mixed:rr.length>=4&&variants>=3&&auto.size<rr.length*.75};
}
function change211(settings,selected,mode,gid){
 const ids=new Set(selected.map(String)),d=decisions211(settings),groups=new Map();
 for(const [id,g] of d.groups)if(!ids.has(id)){if(!groups.has(g))groups.set(g,[]);groups.get(g).push(id)}
 const excluded=new Set([...d.excluded].filter(id=>!ids.has(id)));
 if(mode==='confirm'){if(!gid||!ids.size)throw Error('그룹을 선택하세요');groups.set(gid,[...(groups.get(gid)||[]),...ids])}
 else if(mode==='exclude'){for(const id of ids)excluded.add(id)}else if(mode!=='reset')throw Error('분류 선택 확인');
 return {groups:[...groups].map(([id,ids])=>({id,ids})),excluded:[...excluded]};
}
function groups(data){
 const map=new Map(),seen=new Set();
 for(const r of data){const name=norm(r.nickname),p=r.platform,spec=specs[p];if(!spec||!name||r[spec.id]==null)continue;const key=p+':'+r[spec.id];if(seen.has(key))continue;seen.add(key);let g=map.get(name);if(!g){g={name,rows:[],counts:{baemin:0,coupang:0,yogiyo:0},latest:'',first:'',ratingSum:0,rated:0,orderCount:null};map.set(name,g)}
 const d=day(r[spec.date]),rating=Number(r.rating);g.rows.push(r);g.counts[p]++;if(d){if(!g.first||d<g.first)g.first=d;if(d>g.latest)g.latest=d}if(rating>=1&&rating<=5){g.ratingSum+=rating;g.rated++}const n=count(r.order_count);if(p==='coupang'&&n!=null)g.orderCount=Math.max(g.orderCount||0,n);
 }
 return [...map.values()];
}
function filtered(gs,query,p,sort){const q=norm(query).toLocaleLowerCase('ko-KR');return gs.filter(g=>(!q||g.name.toLocaleLowerCase('ko-KR').includes(q))&&(p==='all'||g.counts[p]>0)).sort((a,b)=>(sort==='recent'?b.latest.localeCompare(a.latest)||b.rows.length-a.rows.length:b.rows.length-a.rows.length||b.latest.localeCompare(a.latest))||a.name.localeCompare(b.name,'ko'))}
root.ksCustomer201={groups,filtered,analyze211,change211};if(typeof document==='undefined')return;
const E=id=>document.getElementById(id),el=(tag,t,cls)=>{const n=document.createElement(tag);if(t!=null)n.textContent=t;if(cls)n.className=cls;return n},add=(p,tag,t,cls)=>{const n=el(tag,t,cls);p.append(n);return n},button=(t,fn,cls='secondary')=>{const n=el('button',t,cls);n.type='button';n.onclick=fn;return n},fmt=n=>Number(n).toLocaleString('ko-KR');
let cache=null,flight=null,epoch=0,panel=null,search=null,platform=null,sort=null,list=null,stats=null,status=null,more=null,cap=50,sessionOwner=null,detailCache=new Map(),activeDialog=null,settings211=new Map(),settingsReady211=false;
async function session(){const db=root.__ksSharedDb;if(!db)throw Error('DB 연결 준비 중');const {data,error}=await db.auth.getSession();if(error||!data?.session?.user?.id)throw Error('로그인 필요');const owner=data.session.user.id;if(sessionOwner!==owner){reset();sessionOwner=owner}return {db,owner};}
function reset(){epoch++;cache=null;flight=null;detailCache.clear();settings211.clear();settingsReady211=false;classUntil213=0;classFlight213=null;nickRows214.clear();nickFlight214=null;if(activeDialog?.open)activeDialog.close();if(list)list.replaceChildren();if(stats)stats.replaceChildren();if(status)status.textContent='조회 대기';sessionOwner=null;}
async function pages(db,owner,p,columns,nicks){const spec=specs[p],out=[];for(let i=0;i<30000;i+=500){let q=db.from(spec.table).select(columns).eq('user_id',owner);if(nicks){if(!nicks.length)return [];q=nicks.length===1?q.eq('nickname',nicks[0]):q.in('nickname',nicks)}const {data,error}=await q.order(spec.id).range(i,i+499);if(error)throw Error(error.message);if(!Array.isArray(data))throw Error('리뷰 조회 실패');out.push(...data.map(r=>({...r,platform:p})));if(data.length<500)return out}throw Error('리뷰 조회 범위 초과')}


const table211='ks_baemin_review_groups_v14211',columns213='nickname,decisions,manual_status,ai_status,ai_signature,ai_reason,ai_review_count',status213=['same','mixed','uncertain'];
function signature213(rows){
 let h=2166136261;for(const r of [...rows].sort((a,b)=>String(a.review_id).localeCompare(String(b.review_id)))){for(const c of JSON.stringify([r.review_id,r.created_at_text,r.contents])){h^=c.charCodeAt(0);h=Math.imul(h,16777619)}}return rows.length+':'+(h>>>0).toString(16);
}
function effective213(cfg,signature){
 if(cfg?.manual_status==='same')return 'same';
 if(cfg?.manual_status==='different')return 'mixed';
 const d=decisions211(cfg?.decisions);if(d.excluded.size||new Set(d.groups.values()).size>1)return 'mixed';
 return cfg?.ai_signature===signature&&status213.includes(cfg.ai_status)?cfg.ai_status:null;
}

let classFlight213=null,classUntil213=0,analysisBusy213=false,analysisBtn213=null;
const labels213={same:['AI 동일고객 추정','auto'],mixed:['중복 닉네임','mixed']};
function display213(cfg,rows){
 if(!rows||rows.length<3)return null;
 if(cfg?.manual_status==='same')return ['동일고객','owner'];
 if(cfg?.manual_status==='different')return ['중복 닉네임','mixed'];
 const valid=effective213(cfg,signature213(rows));
 return labels213[valid]||null;
}
async function allSettings211(db,owner){const map=new Map();for(let i=0;i<30000;i+=500){const {data,error}=await db.from(table211).select(columns213).eq('user_id',owner).order('nickname').range(i,i+499);if(error||!Array.isArray(data))throw Error(error?.message||'분류 조회 실패');for(const r of data)map.set(r.nickname,r);if(data.length<500)return map}throw Error('분류 조회 범위 초과')}
function setBadge213(node,label){node.replaceChildren();if(label){node.textContent=label[0];node.className='kc211-tag kc211-'+label[1];node.hidden=false}else node.hidden=true;}

let nickRows214=new Map(),nickFlight214=null,nickTimer214=null;
function knownRows214(name){const v=nickRows214.get(name);return v&&v.until>Date.now()?v.rows:null;}
function repaintBadges213(){
 for(const n of document.querySelectorAll('[data-kc213-name]')){
 const name=n.dataset.kc213Name,rows=knownRows214(name),cfg=settings211.get(name);
 const count=n.parentElement?.querySelector('.kc214-count');
 if(count)count.textContent=rows?'('+rows.length.toLocaleString('ko-KR')+')':'';
 setBadge213(n,rows&&settingsReady211?display213(cfg,rows):null);
 }
}
function queueNick214(){
 if(nickTimer214!==null)return;
 nickTimer214=setTimeout(()=>{nickTimer214=null;loadVisible214()},0);
}
async function loadVisible214(){
 if(nickFlight214)return;
 try{
 const {db,owner}=await session(),run=epoch;
 const names=[...new Set([...document.querySelectorAll('[data-kc213-name]')].map(n=>n.dataset.kc213Name))].filter(n=>n&&!knownRows214(n));
 if(!names.length){repaintBadges213();return;}
 const job=(async()=>{
 for(let i=0;i<names.length;i+=50){
 const chunk=names.slice(i,i+50),rows=await pages(db,owner,'baemin',specs.baemin.compact,chunk);
 if(run!==epoch)return;
 const by=new Map(chunk.map(n=>[n,[]]));
 for(const r of rows){if(by.has(r.nickname))by.get(r.nickname).push(r);}
 const until=Date.now()+300000;
 for(const [name,rr] of by)nickRows214.set(name,{rows:rr,until});
 repaintBadges213();
 }
 })();
 nickFlight214=job;
 try{await job;}finally{if(nickFlight214===job)nickFlight214=null;}
 if(run===epoch&&[...document.querySelectorAll('[data-kc213-name]')].some(n=>!knownRows214(n.dataset.kc213Name)))queueNick214();
 }catch(e){if(nickFlight214)nickFlight214=null;console.warn('배민 닉네임 리뷰수 조회 실패',e?.message);}
}
async function refreshClassifications(force=false){try{const {db,owner}=await session();if(!force&&classUntil213>Date.now()){repaintBadges213();return}if(classFlight213)return classFlight213;const run=epoch;const job=(async()=>{const map=await allSettings211(db,owner);if(run!==epoch)return;settings211=map;settingsReady211=true;classUntil213=Date.now()+300000;repaintBadges213();if(cache&&!panel.hidden)draw()})();classFlight213=job;try{await job}finally{if(classFlight213===job)classFlight213=null}}catch{settingsReady211=false;repaintBadges213()}}
function tags211(parent,g){if(!settingsReady211||!g.counts.baemin||platform?.value&&platform.value!=='all'&&platform.value!=='baemin')return;const rr=g.rows.filter(r=>r.platform==='baemin'),label=display213(settings211.get(g.name),rr);if(!label)return;const w=add(parent,'div',null,'kc211-tags');const t=add(w,'span');setBadge213(t,label);if(settings211.get(g.name)?.ai_reason&&label[1]==='auto')t.title=settings211.get(g.name).ai_reason;}
function validName213(n){return typeof n==='string'&&n.trim()===n&&n.length>=2&&n.length<=200&&!/[*＊•●…]/.test(n)&&!/^(고객|고객님|익명|비공개|알수없음|사용자|손님|미확인)$/.test(n.replace(/\s+/g,''))}
async function callAnalysis213(names){const {db,owner}=await session();const {data}=await db.auth.getSession(),s=data?.session;if(s?.user?.id!==owner||s.user.email!=='fcorea@naver.com')throw Error('관리자 로그인 필요');const r=await fetch('https://yeabulnezsjvhlvifjbp.supabase.co/functions/v1/review-ai',{method:'POST',headers:{Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode:'classify-baemin',nicknames:names})});const j=await r.json();if(!r.ok)throw Error(j.error||'AI 분석 실패');await refreshClassifications(true);return j}
function pending213(g){const rr=g.rows.filter(r=>r.platform==='baemin'),cfg=settings211.get(g.name);return validName213(g.name)&&rr.length>=3&&rr.length<=60&&rr.every(r=>r.nickname===g.name)&&effective213(cfg,signature213(rr))===null;}
async function batch213(){if(analysisBusy213||!cache||!settingsReady211)return;const gs=filtered(cache.groups,search.value,platform.value,sort.value).filter(pending213),names=gs.slice(0,10).map(g=>g.name);if(!names.length){status.textContent='현재 검색 조건의 AI 분석 대상 없음';return}analysisBusy213=true;if(analysisBtn213)analysisBtn213.disabled=true;status.textContent='AI 고객 분석 '+names.length+'개 닉네임…';try{const j=await callAnalysis213(names);status.textContent='AI 분석 '+j.analyzed+'개 완료 · '+j.skipped+'개 제외 · 다음 분석은 버튼을 다시 눌러주세요.'}catch(e){status.textContent=e.message}finally{analysisBusy213=false;if(analysisBtn213)analysisBtn213.disabled=false}}
async function manager211(host,rows,name,db,owner,dlg,onChange){
 const rr=rows.filter(r=>r.platform==='baemin');if(!rr.length)return null;
 const run=epoch,box=add(host,'section',null,'kc211-manager');add(box,'h3','배민 · 동일고객 분류');add(box,'p','같은 닉네임의 리뷰 기록 전체에 적용됩니다. 추정은 실제 고객 ID 확인이 아닙니다.','kc201-note');
 const note=add(box,'p','분류 조회 중…','kc201-note'),bar=add(box,'div',null,'kc211-tools');
 const get=()=>db.from(table211).select(columns213).eq('user_id',owner).eq('nickname',name).maybeSingle();const first=await get();if(first.error){note.textContent='분류 조회 실패 · '+first.error.message;return null}if(run!==epoch||!dlg.open)return null;
 let cfg=first.data||{},saving=false;const {data:auth}=await db.auth.getSession(),canWrite=auth?.session?.user?.id===owner&&auth?.session?.user?.email==='fcorea@naver.com';const valid=validName213(name)&&rr.every(r=>r.nickname===name);
 const choose=button('동일고객',()=>save('same')),exclude=button('중복 닉네임',()=>save('different')),resetBtn=button('AI 판단으로 변경',()=>save('auto')),analyze=button('AI 분석',async()=>{if(saving||!canWrite||!valid)return;saving=true;redraw();let msg='';try{const j=await callAnalysis213([name]);const x=await get();if(x.error)throw Error(x.error.message);cfg=x.data||{};msg=j.analyzed?'AI 분석 완료':'이미 분석되었거나 분석 근거 부족';}catch(e){msg=e.message}finally{saving=false;redraw();if(msg)note.textContent+=' · '+msg;onChange()}});
 bar.append(choose,exclude,resetBtn,analyze);
 function redraw(){const label=display213(cfg,rr);note.textContent=(label?.[0]||(rr.length<3?'리뷰 3건부터 분류':'AI 분석 대기 / 판단 보류'))+' · 배민 리뷰 '+rr.length+'건'+(cfg.ai_reason&&cfg.ai_signature===signature213(rr)&&cfg.manual_status!=='same'&&cfg.manual_status!=='different'?' · '+cfg.ai_reason:'');for(const btn of [choose,exclude,resetBtn])btn.disabled=!canWrite||!valid||saving||rr.length<3;choose.classList.toggle('kc213-selected',cfg.manual_status==='same');exclude.classList.toggle('kc213-selected',cfg.manual_status==='different');resetBtn.classList.toggle('kc213-selected',!cfg.manual_status||cfg.manual_status==='auto');analyze.disabled=!canWrite||!valid||saving||rr.length<3||effective213(cfg,signature213(rr))!==null;}
 async function save(mode){if(saving||!canWrite||!valid||rr.length<3||run!==epoch||!dlg.open)return;saving=true;redraw();let msg='';try{const {error}=await db.from(table211).upsert({user_id:owner,nickname:name,manual_status:mode,updated_at:new Date().toISOString()},{onConflict:'user_id,nickname'});if(error)throw Error(error.message);const x=await get();if(x.error)throw Error(x.error.message);if(run!==epoch||!dlg.open)return;cfg=x.data||{};settings211.set(name,cfg);repaintBadges213();if(cache)draw();onChange();}catch(e){msg=e.message}finally{saving=false;redraw();if(msg)note.textContent+=' · '+msg}}
 redraw();return {decorate(){}};
}
function init(){if(panel)return true;panel=E('customerPanel201');if(!panel)return false;const css=el('style');css.textContent='#customerPanel201{min-width:0}#customerPanel201[hidden]{display:none!important}.kc201-link{background:none!important;border:0!important;color:#2563eb!important;font-weight:700;padding:0!important;min-height:0!important;text-align:left;white-space:normal;overflow-wrap:anywhere;cursor:pointer;text-decoration:none}.kc201-link:hover{text-decoration:underline}.kc201-controls{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:14px 0}.kc201-controls input{flex:1 1 220px;min-width:0;width:auto}.kc201-controls select{width:auto;max-width:100%}.kc201-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:12px 0}.kc201-stat{background:var(--ks-soft,#f1f5f9);padding:12px;border-radius:12px;min-width:0}.kc201-stat strong{display:block;font-size:22px;margin-top:6px}.kc201-row{display:grid;grid-template-columns:minmax(120px,1.2fr) minmax(150px,1fr) minmax(140px,1fr) auto;align-items:center;gap:12px;padding:13px 5px;border-bottom:1px solid var(--ks-line,#e2e8f0);overflow-wrap:anywhere}.kc201-row small{display:block;color:#64748b;margin-top:4px}.kc201-dialog{width:min(820px,94vw);max-height:88vh;overflow:auto;box-sizing:border-box;border:1px solid #dbe2ea;border-radius:16px;padding:18px}.kc201-dialog::backdrop{background:#0006}.kc201-dhead{display:flex;justify-content:space-between;align-items:center;gap:8px}.kc201-detail{border:1px solid #e2e8f0;border-radius:12px;padding:13px;margin:10px 0;overflow-wrap:anywhere}.kc201-reply{background:#f1f5f9;border-radius:8px;padding:10px;white-space:pre-wrap}.kc201-text{white-space:pre-wrap}.kc201-note{font-size:12px;color:#64748b;line-height:1.6}.kc201-tags{display:flex;gap:8px;flex-wrap:wrap}.kc201-tags span{font-size:12px;color:#475569}@media(max-width:600px){.kc201-row{grid-template-columns:minmax(0,1fr) auto;gap:5px 8px}.kc201-row>div:nth-child(3){grid-column:1/-1}.kc201-row>button:last-child{grid-column:2;grid-row:1}.kc201-stats{gap:5px}.kc201-stat{padding:8px}.kc201-stat strong{font-size:17px}.kc201-dialog{padding:12px}.kc201-controls select{flex:1;min-width:0}}';document.head.append(css);const extra=el('style');extra.textContent='.kc211-tags,.kc211-tools,.kc211-select,.kc211-pattern{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:5px 0}.kc211-tag{font-size:11px;line-height:1.5;padding:2px 6px;border-radius:5px;background:#f1f5f9;color:#475569}.kc211-owner{background:#e8efff;color:#1d4ed8}.kc211-auto{background:#e6f4ed;color:#18734b}.kc211-mixed{background:#fff4de;color:#9a6200}.kc211-excluded{background:#f1f5f9;color:#64748b}.kc211-manager{border:1px solid #dbe2ea;border-radius:12px;padding:10px;margin:10px 0}.kc211-manager h3{margin:0 0 6px}.kc211-tools button,.kc211-pattern button{font-size:12px;padding:6px!important;min-height:30px!important}.kc211-tools select{width:auto;max-width:100%}.kc211-pattern{justify-content:space-between;font-size:12px}.kc211-select label{display:flex;align-items:center;gap:4px;margin:0}.kc211-select input{width:16px!important;min-width:16px!important;height:16px!important;margin:0!important}';extra.textContent+='.kc213-name{display:inline-flex;flex-wrap:wrap;align-items:center;gap:5px;max-width:100%} .kc214-count{font-size:inherit;color:inherit;white-space:nowrap;font-weight:500}.kc213-selected{background:#2563eb!important;color:#fff!important}.kc211-tag[hidden]{display:none!important}';document.head.append(extra);
 add(panel,'h2','고객관리');add(panel,'p','이름·닉네임이 같은 리뷰를 플랫폼 구분 없이 묶은 참고 자료입니다. 동명이인이 섞일 수 있으며 실제 고객 식별 또는 누적 주문 확정 자료가 아닙니다.','kc201-note');
 stats=add(panel,'div',null,'kc201-stats');const tools=add(panel,'div',null,'kc201-controls');search=add(tools,'input');search.type='search';search.placeholder='고객 이름 / 닉네임 검색';search.setAttribute('aria-label','고객 이름 검색');platform=add(tools,'select');platform.setAttribute('aria-label','플랫폼');for(const [p,n] of [['all','전체 플랫폼'],...Object.entries(specs).map(([p,s])=>[p,s.name])]){const o=add(platform,'option',n);o.value=p}sort=add(tools,'select');sort.setAttribute('aria-label','정렬');for(const [p,n] of [['count','리뷰 많은 순'],['recent','최근 리뷰 순']]){const o=add(sort,'option',n);o.value=p}analysisBtn213=button('AI 고객 분석 (10개)',batch213);tools.append(analysisBtn213,button('새로고침',()=>load(true)));status=add(panel,'p','조회 대기','kc201-note');status.setAttribute('role','status');list=add(panel,'div');more=button('더 보기',()=>{cap+=50;draw()});more.hidden=true;panel.append(more);search.oninput=platform.onchange=sort.onchange=()=>{cap=50;draw()};E('logout')?.addEventListener('click',reset);return true;}
function draw(){if(!panel||!cache)return;const all=cache.groups,gs=filtered(all,search.value,platform.value,sort.value);if(analysisBtn213){analysisBtn213.hidden=!['all','baemin'].includes(platform.value);analysisBtn213.disabled=analysisBusy213||!settingsReady211;}stats.replaceChildren();for(const [label,value] of [['이름 그룹',all.length],['리뷰 2건 이상',all.filter(g=>g.rows.length>1).length],['저장 리뷰',cache.total]]){const c=add(stats,'div',null,'kc201-stat');add(c,'small',label);add(c,'strong',fmt(value))}status.textContent='검색 '+fmt(gs.length)+'개 · '+fmt(Math.min(cap,gs.length))+'개 표시'+(cache.errors.length?' · 일부 조회 실패: '+cache.errors.join(' / '):'')+(cache.unmatched?' · 이름 미확인 '+fmt(cache.unmatched)+'건 제외':'');list.replaceChildren();for(const g of gs.slice(0,cap)){const row=add(list,'div',null,'kc201-row'),a=add(row,'div');const link=button(g.name,()=>open(g.name,g),'kc201-link');a.append(link);if(g.counts.baemin&&['all','baemin'].includes(platform.value)){add(a,'span',' ('+g.counts.baemin.toLocaleString('ko-KR')+')','kc214-count');}tags211(a,g);add(a,'small','리뷰 '+fmt(g.rows.length)+'건 · 평균 '+(g.rated?(g.ratingSum/g.rated).toFixed(2):'—')+'점');const tags=add(row,'div',null,'kc201-tags');for(const [p,n] of Object.entries(g.counts))if(n)add(tags,'span',specs[p].name+' '+n+'건');const dates=add(row,'div');add(dates,'small','최근 '+(g.latest||'—'));if(g.orderCount!=null)add(dates,'small','쿠팡 표시 주문횟수 최대 '+g.orderCount+'회');row.append(button('기록 보기',()=>open(g.name,g)))}if(!gs.length)add(list,'p','일치하는 이름이 없습니다.','kc201-note');more.hidden=gs.length<=cap;}
async function load(force=false){if(!init())return;try{const {db,owner}=await session();if(force)detailCache.clear();if(!force&&cache&&cache.owner===owner&&cache.expires>Date.now()){draw();return}if(flight)return flight;const run=epoch;status.textContent='저장 리뷰의 이름 목록 조회 중…';const job=(async()=>{const ps=Object.keys(specs),[results,settings]=await Promise.all([Promise.allSettled(ps.map(p=>pages(db,owner,p,specs[p].compact))),allSettings211(db,owner).then(v=>({v})).catch(e=>({error:e.message}))]);if(run!==epoch)return;settingsReady211=!!settings.v;if(settings.v){settings211=settings.v;classUntil213=Date.now()+300000;repaintBadges213();}const data=results.flatMap(r=>r.status==='fulfilled'?r.value:[]),errors=results.flatMap((r,i)=>r.status==='rejected'?[specs[ps[i]].name]:[]);if(settings.error)errors.push('배민 분류');const gs=groups(data);if(results[0].status==='fulfilled'){const until=Date.now()+300000,by=new Map();for(const r of results[0].value){if(!by.has(r.nickname))by.set(r.nickname,[]);by.get(r.nickname).push(r)}for(const [n,rr] of by)nickRows214.set(n,{rows:rr,until});repaintBadges213();}cache={owner,groups:gs,total:data.length,unmatched:data.filter(r=>!norm(r.nickname)).length,errors,expires:Date.now()+300000};cap=50;draw()})();flight=job;try{await job}finally{if(flight===job)flight=null}}catch(e){status.textContent='조회 실패: '+e.message}}
function nickname(value,p){const name=norm(value);if(!name)return el('strong','닉네임 미확인');const link=button(value,()=>open(name,null,value),'kc201-link');if(p!=='baemin')return link;const w=el('span',null,'kc213-name'),badge=el('span'),count=el('span',null,'kc214-count');badge.dataset.kc213Name=value;const rows=knownRows214(value);count.textContent=rows?'('+rows.length.toLocaleString('ko-KR')+')':'';w.append(link,count,badge);setBadge213(badge,settingsReady211&&rows?display213(settings211.get(value),rows):null);queueNick214();if(!classFlight213&&classUntil213<=Date.now())refreshClassifications();return w}
async function open(name,g,rawName){name=norm(name);if(!name)return;try{const {db,owner}=await session();if(activeDialog?.open)activeDialog.close();const dlg=el('dialog',null,'kc201-dialog');activeDialog=dlg;const header=add(dlg,'div',null,'kc201-dhead');add(header,'h2',name+' · 기록');header.append(button('닫기',()=>dlg.close()));add(dlg,'p','같은 이름으로 저장된 리뷰의 참고용 모음입니다. 실제 동일인이나 전체 주문 이력으로 확정하지 않습니다.','kc201-note');const body=add(dlg,'div');add(body,'p','기록 조회 중…','kc201-note');dlg.addEventListener('close',()=>{if(activeDialog===dlg)activeDialog=null;dlg.remove()});document.body.append(dlg);dlg.showModal();const run=epoch,group=g||cache?.groups.find(x=>x.name===name),ps=Object.keys(specs),nickMap=Object.fromEntries(ps.map(p=>[p,group?[...new Set(group.rows.filter(r=>r.platform===p).map(r=>r.nickname))]:[...new Set([rawName||name,name])]]));const key=JSON.stringify([owner,name,nickMap]);let hit=detailCache.get(key);if(!hit||hit.expires<Date.now()){const job=Promise.allSettled(ps.map(p=>pages(db,owner,p,specs[p].detail,nickMap[p])));hit={expires:Date.now()+300000,job};detailCache.set(key,hit);while(detailCache.size>12)detailCache.delete(detailCache.keys().next().value)}
 const results=await hit.job;if(run!==epoch||!dlg.open)return;const rows=results.flatMap(r=>r.status==='fulfilled'?r.value:[]).filter(r=>norm(r.nickname)===name).sort((a,b)=>String(b[specs[b.platform].date]||'').localeCompare(String(a[specs[a.platform].date]||''))),errors=results.flatMap((r,i)=>r.status==='rejected'?[specs[ps[i]].name]:[]);if(errors.length)detailCache.delete(key);body.replaceChildren();const summary=groups(rows)[0];add(body,'p','저장 리뷰 '+rows.length+'건'+(summary?.latest?' · '+summary.first+' ~ '+summary.latest:'')+(errors.length?' · 조회 실패 '+errors.join(', '):''));add(body,'p','쿠팡은 주문번호로 실제 주문내역을 확인할 수 있습니다. 배민·요기요는 현재 저장된 리뷰 기록만 표시합니다.','kc201-note');const managerHost=add(body,'div'),resultsBox=add(body,'div'),moreBtn=button('더 보기',()=>{limit+=30;render()});body.append(moreBtn);let limit=30,manager=null;function render(){resultsBox.replaceChildren();for(const r of rows.slice(0,limit)){const card=add(resultsBox,'article',null,'kc201-detail'),p=r.platform;manager?.decorate(card,r);add(card,'strong',specs[p].name+' · '+(day(r[specs[p].date])||'날짜 미확인')+' · '+(r.rating?r.rating+'점':'별점 미확인'));const n=count(r.order_count);if(n!=null)add(card,'p','플랫폼 표시 누적 주문 '+n+'회','kc201-note');if(r.menu)add(card,'p','주문 메뉴: '+r.menu);if(r.order_number){add(card,'p','주문번호: '+r.order_number+(r.order_date?' · '+r.order_date:''),'kc201-note');card.append(button('주문내역 보기',()=>{if(typeof root.ksReviewOrder==='function')root.ksReviewOrder(r.order_number,r.order_date);else alert('주문 조회 기능 준비 중')}))}add(card,'p',(p==='baemin'?r.contents:r.review_text)||'별점만 등록한 리뷰','kc201-text');let reply=p==='baemin'&&r.answered?r.reply_original:p==='coupang'&&r.reply_status==='candidate'?r.reply_candidate:p==='yogiyo'&&r.reply_status==='answered'?r.reply_text:null;if(reply)add(card,'p','사장님 답글\n'+reply,'kc201-reply')}moreBtn.hidden=rows.length<=limit;if(!rows.length)add(resultsBox,'p','저장된 기록이 없습니다.','kc201-note')}render();if(!errors.includes('배민')){manager=await manager211(managerHost,rows,name,db,owner,dlg,render);if(run===epoch&&dlg.open)render();}
 }catch(e){if(activeDialog?.open){const p=add(activeDialog,'p','조회 실패: '+e.message,'kc201-note')}else alert('고객 기록 조회 실패: '+e.message)}}
Object.assign(root.ksCustomer201,{load,nickname,open,reset,refreshClassifications});if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(window);