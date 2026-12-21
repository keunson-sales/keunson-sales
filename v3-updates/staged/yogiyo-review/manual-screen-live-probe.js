/* Read-only diagnostic, no clicks, navigation, scrolling, network or DB writes.
No review IDs, customer names, review text, or reply text are returned. */
(()=>{const previous=globalThis.KSYogiyoCore;try{
/* V1.6.0 pilot: pure DOM helpers. No network, no persistent timers. */
(()=>{
'use strict';
const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
const txt=e=>e?.innerText??e?.textContent??'';
const ids=s=>[...String(s).matchAll(/리뷰\s*ID\s*[:：]?\s*(\d{5,20})(?!\d)/gi)].map(m=>m[1]);
const visible=e=>!!e&&e.getClientRects().length>0&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
const buttons=(root,label)=>[...root.querySelectorAll('button,[role="button"]')].filter(e=>visible(e)&&norm(txt(e))===label);
function cards(root=document){
 const map=new Map();
 for(const card of root.querySelectorAll('[class*="ReviewItem__Container-"]')){
  const keys=ids(txt(card));
  if(keys.length!==1)throw Error('REVIEW_CARD_ID_UNVERIFIED');
  if(map.has(keys[0]))throw Error('REVIEW_CARD_DUPLICATE');
  map.set(keys[0],card);
 }
 return map;
}
function dateOf(s,now=new Date()){
 const v=norm(s); const m=v.match(/^(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})\.?$/);const kst=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
 if(m){const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));if(d.getUTCFullYear()!==+m[1]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[3])return null;return d.toISOString().slice(0,10);}
 if(/^(방금|방금 전|오늘)$/.test(v))return kst(now);
 if(v==='어제')return kst(new Date(+now-86400000));
 const rel=v.match(/^(\d+)\s*(분|시간|일)\s*전$/);return rel?kst(new Date(+now-Number(rel[1])*({분:60000,시간:3600000,일:86400000}[rel[2]]))):null;
}
function ratingOf(card){
 // The real portal exposes the numeric rating on the dedicated StarRate element.
 const stars=[...card.querySelectorAll('[role="img"][class*="StarRate__Container-"]')];
 if(stars.length!==1)return null;
 const m=(stars[0].getAttribute('aria-label')||'').match(/^rating:\s*([1-5])\s+of\s+5$/i);
 return m?Number(m[1]):null;
}
function nicknameOf(card){
 const rating=[...card.querySelectorAll('[class*="ReviewItem__RatingContainer-"]')];
 if(rating.length!==1)return '';
 const parent=rating[0].parentElement;
 if(!parent||!card.contains(parent))return '';
 const headings=[...parent.children].filter(e=>e.tagName==='H6'&&e.className.includes('Typography__StyledTypography-'));
 if(headings.length!==1)return '';
 const name=String(txt(headings[0])).trim();
 return name&&name.length<=200&&!/[\r\n]/.test(name)?name:'';
}
function photoCount(card){
 // Confirmed by the owner-provided V1.6.3 structure report. Do not count unrelated images.
 return [...card.querySelectorAll('img[class*="ReviewItem__Image-"]')].filter(i=>i.getClientRects().length>0).length;
}
function parse(card,id,now=new Date()){
 const raw=txt(card),line=raw.split(/\n+/).map(norm).filter(Boolean);const keys=ids(raw);if(keys.length!==1||keys[0]!==id)throw Error('리뷰 ID 범위 불일치');
 const marker=raw.match(/리뷰\s*ID\s*[:：]?\s*\d{5,20}(?!\d)/i);if(!marker)throw Error('리뷰 ID 확인 실패');
 const pre=raw.slice(0,marker.index);const post=raw.slice(marker.index+marker[0].length);const nick=nicknameOf(card);
 const dateRaw=line.find(s=>dateOf(s,now));const review_date=dateRaw?dateOf(dateRaw,now):null;
 const menu=norm(pre.split(/주문\s*메뉴/).slice(1).join('주문 메뉴'));
 const open=buttons(card,'댓글쓰기');const help=post.match(/(?:\d+\s*명에게\s*)?도움이\s*되었어요\.?/);const owner=post.match(/(?:^|\n)\s*사장님\s*(\d{4}[.\-/]\s*\d{1,2}[.\-/]\s*\d{1,2})\.?\s*수정\s*삭제\s*([\s\S]*)$/);
 const bodyText=help?post.slice(0,help.index).trim():'';
 // The portal-generated rating-only label is not customer-authored review text.
 const review_text=norm(bodyText)==='별점만 등록한 고객이에요.'?'':bodyText;
 const editorOpen=[...card.querySelectorAll('textarea,[contenteditable=true],[role=textbox]')].some(visible);
 const reply_text=owner?owner[2].trim():'';const reply_status=editorOpen?'unknown':owner&&reply_text&&!open.length?'answered':open.length===1&&help&&!owner?'unanswered':'unknown';
 const rating=ratingOf(card);const warnings=[];if(!nick)warnings.push('닉네임');if(!review_date)warnings.push('작성일');if(!rating)warnings.push('별점');if(!menu)warnings.push('주문메뉴');if(!help)warnings.push('본문 경계');if(reply_status==='unknown')warnings.push('답글 상태');
 return {id,platform:'yogiyo',nickname:nick,review_date,menu,rating,review_text,reply_status,reply_text,reply_date:owner?dateOf(owner[1],now):null,photo_count:photoCount(card),warnings};
}
function total(root=document){const m=txt(root.body||root).match(/전체\s*\(\s*([\d,]+)\s*\)/);return m?Number(m[1].replace(/,/g,'')):null;}
function snapshot(root=document){return [...cards(root)].map(([id,c])=>parse(c,id));}
function equivalent(a,b){return norm(a)===norm(b);}
globalThis.KSYogiyoCore={norm,txt,ids,visible,buttons,cards,dateOf,ratingOf,nicknameOf,photoCount,parse,total,snapshot,equivalent};
})();
const contract=(()=>{const module={exports:{}};const require=undefined;
'use strict';
// Screenshot-derived contract; requires independently verified DOM controls. No portal requests.
function rangeFromLabel(label,today){
 const asDay=s=>{const m=String(s).match(/^(\d{4})\.\s*(\d{1,2})\.\s*(\d{1,2})\.?$/);if(!m)return null;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));return d.getUTCFullYear()===+m[1]&&d.getUTCMonth()===+m[2]-1&&d.getUTCDate()===+m[3]?d.toISOString().slice(0,10):null;};
 const m=String(label).match(/^\s*(?:직접\s*설정\s*)?(\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?)\s*[~～]\s*(\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?)\s*$/);
 if(!m)return {code:"DATE_RANGE_UNVERIFIED"};
 const start=asDay(m[1]),end=asDay(m[2]);
 if(!start||!end||start>end)return {code:"DATE_RANGE_INVALID"};
 const days=(Date.parse(end)-Date.parse(start))/86400000+1;
 if(days>180)return {code:"DATE_RANGE_TOO_LONG"};
 if(end!==today)return {code:"DATE_RANGE_NOT_CURRENT",start,end,days};
 if(days<3)return {code:"DATE_RANGE_TOO_SHORT",start,end,days};
 return {code:"DATE_RANGE_VERIFIED",start,end,days};
}

function parseCount(label,kind){
 const rx=kind==="period"?/^\s*전체\s*\(\s*([\d,]+)\s*\)\s*$/:kind==="unanswered"?/^\s*미답변\s*\(\s*([\d,]+)\s*\)\s*$/:kind==="lifetime"?/^\s*리뷰\s+([\d,]+)\s*$/:null;
 const m=rx&&String(label).match(rx);if(!m||!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/.test(m[1]))return null;
 const count=Number(m[1].replace(/,/g,""));return Number.isSafeInteger(count)?count:null;
}

function verifyEvidence(e,today,shopId){
 if(!e||e.origin!=="https://ceo.yogiyo.co.kr"||e.path!=="/reviews")return {code:"WRONG_SCREEN"};
 if(e.restricted===true)return {code:"PORTAL_REVIEW_REQUIRED"};
 if(e.loginRequired===true)return {code:"LOGIN_REQUIRED"};
 if(e.restricted!==false||e.loginRequired!==false)return {code:"AUTH_SCREEN_UNVERIFIED"};
 if(e.editorOpen!==false||e.dialogOpen!==false)return {code:"EDITOR_OR_DIALOG_UNVERIFIED"};
 if(typeof shopId!=="string"||!/^\d+$/.test(shopId)||e.selectedShopId!==shopId)return {code:"STORE_UNVERIFIED"};
 if(e.allSelected!==true||e.sortLabel!=="최신순"||e.sortVerified!==true)return {code:"FILTER_UNVERIFIED"};
 const range=rangeFromLabel(e.rangeLabel,today);if(range.code!=="DATE_RANGE_VERIFIED")return range;
 const expected=parseCount(e.periodLabel,"period"),unanswered=parseCount(e.unansweredLabel,"unanswered"),lifetime=parseCount(e.lifetimeLabel,"lifetime");
 if(expected===null||unanswered===null||unanswered>expected||lifetime!==null&&lifetime<expected)return {code:"REVIEW_COUNT_UNVERIFIED"};
 return {code:"SCREEN_CONTRACT_VERIFIED",store_verified:true,all_reviews:true,latest_order:true,at_top:e.atTop===true,expected,unanswered,lifetime,range_start:range.start,range_end:range.end};
}

function selftest(){
 const e={origin:"https://ceo.yogiyo.co.kr",path:"/reviews",restricted:false,loginRequired:false,editorOpen:false,dialogOpen:false,selectedShopId:"1521681",allSelected:true,sortLabel:"최신순",sortVerified:true,rangeLabel:"직접 설정 2026.11.18 ~ 2026.12.17",periodLabel:"전체 (44)",unansweredLabel:"미답변 (1)",lifetimeLabel:"리뷰 190",atTop:true};
 const go=(x={})=>verifyEvidence({...e,...x},"2026-12-17","1521681");
 const passed=[];function t(name,ok){if(!ok)throw Error(name);passed.push(name);}
 let v=go();t("period_not_lifetime",v.expected===44&&v.lifetime===190&&v.unanswered===1);
 t("date_window",v.range_start==="2026-11-18"&&v.range_end==="2026-12-17");
 t("wrong_store",go({selectedShopId:"123"}).code==="STORE_UNVERIFIED");
 t("editor_open",go({editorOpen:true}).code==="EDITOR_OR_DIALOG_UNVERIFIED");
 t("unconfirmed_editor",go({editorOpen:undefined}).code==="EDITOR_OR_DIALOG_UNVERIFIED");
 t("unanswered_filter",go({allSelected:false}).code==="FILTER_UNVERIFIED");
 t("sort_unverified",go({sortVerified:false}).code==="FILTER_UNVERIFIED");
 t("stale_range",go({rangeLabel:"2026.11.17 ~ 2026.12.16"}).code==="DATE_RANGE_NOT_CURRENT");
 t("180_day_limit",go({rangeLabel:"2026.04.25 ~ 2026.12.17"}).code==="DATE_RANGE_TOO_LONG");
 t("invalid_date",go({rangeLabel:"2026.11.31 ~ 2026.12.17"}).code==="DATE_RANGE_INVALID");
 t("three_days_minimum",go({rangeLabel:"2026.12.16 ~ 2026.12.17"}).code==="DATE_RANGE_TOO_SHORT");
 t("count_conflict",go({unansweredLabel:"미답변 (45)"}).code==="REVIEW_COUNT_UNVERIFIED");
 t("lifetime_not_substitute",go({periodLabel:"리뷰 190"}).code==="REVIEW_COUNT_UNVERIFIED");
 t("restriction_stops",go({restricted:true}).code==="PORTAL_REVIEW_REQUIRED");
 t("unknown_auth_stops",go({loginRequired:undefined}).code==="AUTH_SCREEN_UNVERIFIED");
 t("scroll_top_proof",go({atTop:false}).at_top===false);
 t("real_zero_period",go({periodLabel:"전체 (0)",unansweredLabel:"미답변 (0)"}).expected===0);
 return passed;
}
if(typeof module!=='undefined')module.exports={rangeFromLabel,parseCount,verifyEvidence,selftest};
if(typeof require!=='undefined'&&require.main===module)console.log(JSON.stringify({passed:selftest()}));

return module.exports;})();
const runtime=(()=>{const module={exports:{}};const require=undefined;
'use strict';
// Conservative staging adapter: no click, no auto-login, no popup suppression, no network.
module.exports=(function screenRuntime(){
  'use strict';
  const STORE='1521681';
  const compact=s=>String(s||'').replace(/[\s\-–]/g,'');
  const norm=s=>String(s||'').replace(/\s+/g,' ').trim();
  const text=e=>norm(e?.innerText??e?.textContent);
  const visible=e=>!!e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden';
  const active=e=>e.getAttribute('aria-selected')==='true'||e.getAttribute('aria-pressed')==='true'||e.getAttribute('aria-checked')==='true'||e.getAttribute('data-state')==='active'||e.selected===true||e.checked===true;
  // No inferred active state from CSS colors. Require the actual active control.
  function scrollContainer(cards,doc=document){
    const list=[...cards.values()];
    if(!list.length)return doc.scrollingElement;
    const chain=[];
    for(let e=list[0].parentElement;e&&e!==doc.body;e=e.parentElement){
      if(/^(auto|scroll)$/.test(getComputedStyle(e).overflowY)&&e.scrollHeight>e.clientHeight+4&&list.every(c=>e.contains(c)))chain.push(e);
    }
    const root=doc.scrollingElement;
    // Nested independently scrollable regions need a verified adapter, not a guess.
    if(chain.length>1||chain.length===1&&root&&root.scrollHeight>root.clientHeight+4)return null;
    return chain[0]||root;
  }
  // Read the selected period from the unique filter container only.
  function periodCandidates(filter){
    if(!filter)return [];
    const range=/(\d{4}\s*[.\/-]\s*\d{1,2}\s*[.\/-]\s*\d{1,2}\.?)\s*[~～〜–—-]\s*(\d{4}\s*[.\/-]\s*\d{1,2}\s*[.\/-]\s*\d{1,2}\.?)/g;
    const single=/^\s*(\d{4}\s*[.\/-]\s*\d{1,2}\s*[.\/-]\s*\d{1,2}\.?)\s*$/;
    const canonical=x=>x.replace(/\s+/g,'').replace(/[\/-]/g,'.').replace(/\.$/,'');
    const out=new Set(), fields=[];
    const add=x=>{
      for(const m of String(x||'').matchAll(range))out.add(canonical(m[1])+' ~ '+canonical(m[2]));
    };
    add(filter.innerText);
    for(const el of filter.querySelectorAll('input,button,[role="button"],[aria-label],[title]')){
      if(!visible(el))continue;
      if(el.tagName==='INPUT'&&['text','date','search'].includes(el.type)){
        add(el.value);
        const m=String(el.value||'').match(single);
        if(m)fields.push(canonical(m[1]));
      }
      add(el.getAttribute('aria-label'));add(el.getAttribute('title'));
      if(el.tagName==='BUTTON'||el.getAttribute('role')==='button')add(el.innerText);
    }
    if(fields.length===2)out.add(fields.join(' ~ '));
    else if(fields.length!==0&&out.size===0)return [];
    return [...out];
  }
  function evidence(core,doc=document,loc=location){
    const body=doc.body;
    if(!body)return {code:'BODY_NOT_READY'};
    const bodyText=body.innerText||'';
    const filters=[...doc.querySelectorAll('[class*="FilterSet__Container-"]')].filter(visible);
    const filter=filters.length===1?filters[0]:null;
    const all=filter?[...filter.querySelectorAll('li[class*="InnerTab__TabItem-"]')].filter(e=>visible(e)&&/^전체\s*\([\d,]+\)$/.test(text(e))):[];
    const pending=filter?[...filter.querySelectorAll('li[class*="InnerTab__TabItem-"]')].filter(e=>visible(e)&&/^미답변\s*\([\d,]+\)$/.test(text(e))):[];
    // Observed active/inactive class tokens and contrasting backgrounds, 2026-12-21.
    // Do not guess a new class mapping if the portal restyles the tabs.
    const allSelected=all.length===1&&pending.length===1&&(
      (active(all[0])&&!active(pending[0]))||
      (!active(pending[0])&&all[0].classList.contains('expvkr')&&pending[0].classList.contains('bzuUxY')&&
       getComputedStyle(all[0]).backgroundColor==='rgb(255, 255, 255)'&&
       getComputedStyle(pending[0]).backgroundColor==='rgba(0, 0, 0, 0)')
    );
    // Native option.innerText may be empty or differ in a closed select.
    const optionText=o=>norm(o?.label||o?.textContent||o?.text||'');
    const selects=filter?[...filter.querySelectorAll('select')].filter(e=>!e.multiple&&[...e.options].some(o=>optionText(o)==='최신순')):[];
    // The observed native select is hidden; its unique selected option is still authoritative.
    const sortSelect=selects.length===1?selects[0]:null;
    const latest=sortSelect&&sortSelect.selectedIndex>=0?sortSelect.options[sortSelect.selectedIndex]:null;
    const stores=[...doc.querySelectorAll('[role="menu"][class*="StoreSelector__SelectedStore-"]')].filter(e=>visible(e)&&compact(text(e)).includes(compact('큰손닭강정 권선점'))&&[...e.querySelectorAll('[class*="StoreSelector__StoreNumber-"]')].some(n=>/^ID\.?\s*1521681$/.test(text(n))));
    const ranges=periodCandidates(filter);
    const unanswered=[...new Set((bodyText.match(/미답변\s*\(\s*[\d,]+\s*\)/g)||[]).map(norm))];
    const lifetime=(bodyText.match(/(?:^|\n)\s*리뷰\s+([\d,]+)\s*(?:\n|$)/)||[])[1];
    const editorOpen=[...doc.querySelectorAll('textarea,[contenteditable=true],[role=textbox]')].some(visible);
    const dialogOpen=[...doc.querySelectorAll('[role=dialog],dialog[open],[aria-modal=true]')].some(visible);
    const cards=core.cards(doc);
    const scroller=scrollContainer(cards,doc);
    return {origin:loc.origin,path:loc.pathname.replace(/\/$/,''),
      restricted:/비정상\s*동작|접근(?:이)?\s*제한|접속(?:이)?\s*제한|과도한\s*요청|too many requests|access denied|forbidden/i.test(bodyText),
      loginRequired:[...doc.querySelectorAll('input[type=password]')].some(visible),
      selectedShopId:stores.length===1?STORE:null,
      allSelected,
      sortLabel:latest?optionText(latest):null,
      sortVerified:!!latest&&latest.selected===true&&sortSelect.value===latest.value&&optionText(latest)==='최신순',
      rangeLabel:ranges.length===1?ranges[0]:'',
      periodLabel:all.length===1?text(all[0]):'',
      unansweredLabel:pending.length===1?text(pending[0]):'',
      lifetimeLabel:lifetime?'리뷰 '+lifetime:'',
      editorOpen,dialogOpen,atTop:!!scroller&&Math.abs(scroller.scrollTop)<2};
  }
  function inspect(core,contract,today,doc=document,loc=location){
    const e=evidence(core,doc,loc);
    if(e.code)return e;
    const proof=contract.verifyEvidence(e,today,STORE);
    if(proof.code!=='SCREEN_CONTRACT_VERIFIED')return proof;
    const rows=core.snapshot(doc);
    if(core.total(doc)!==proof.expected||rows.length>proof.expected||rows.some(r=>!Array.isArray(r.warnings)||r.warnings.length)||new Set(rows.map(r=>r.id)).size!==rows.length)return {code:'PARSER_UNVERIFIED'};
    if(proof.expected>0&&!rows.length)return {code:'ROWS_NOT_LOADED'};
    return {...proof,detected:rows.length,rows};
  }
  function move(core,mode,doc=document){
    const scroller=scrollContainer(core.cards(doc),doc);
    if(!scroller)return {code:'SCROLL_UNVERIFIED'};
    const before=scroller.scrollTop;
    if(mode==='top')scroller.scrollTop=0;
    else if(mode==='advance'){
      // Live verification: the list appends 50 -> 53 when reaching the bottom.
      // The Python reader checks ID overlap, order, period and total before accepting any rows.
      scroller.scrollTop=Math.max(0,scroller.scrollHeight-scroller.clientHeight);
    }
    else return {code:'SCROLL_MODE_INVALID'};
    return {code:'SCROLL_MOVED',before,after:scroller.scrollTop};
  }
  return {evidence,inspect,move,scrollContainer,periodCandidates};
})();

return module.exports;})();
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const core=globalThis.KSYogiyoCore;
const e=runtime.evidence(core);
const proof=e.code?e:contract.verifyEvidence(e,today,'1521681');
const rows=core.snapshot();
const warnings={},ratings={};for(const r of rows){for(const w of r.warnings||[])warnings[w]=(warnings[w]||0)+1;ratings[r.rating??'unknown']=(ratings[r.rating??'unknown']||0)+1;}
const verified=runtime.inspect(core,contract,today);
const result={code:verified.code,screen:proof.code,today,expected:core.total(),detected:rows.length,all_selected:e.allSelected===true,latest_verified:e.sortVerified===true,store_verified:e.selectedShopId==='1521681',at_top:e.atTop===true,range_start:proof.range_start??null,range_end:proof.range_end??null,warnings,ratings,answered:rows.filter(r=>r.reply_status==='answered').length,unanswered:rows.filter(r=>r.reply_status==='unanswered').length,unknown:rows.filter(r=>r.reply_status==='unknown').length,db_write:false,portal_write:false};
result.sort_controls=[...document.querySelectorAll('[class*="FilterSet__Container-"] select')].map(el=>({selected_index:el.selectedIndex,visible:el.getClientRects().length>0,options:[...el.options].map(o=>({label:o.label,text:o.textContent,selected:o.selected}))}));
const mask=s=>String(s||'').trim().replace(/[^\s*]/gu,'x');
result.nickname_exceptions=rows.filter(r=>r.warnings.includes('닉네임')).slice(0,3).map(r=>{
 const card=core.cards().get(r.id);
 const star=card?.querySelector('[role="img"][class*="StarRate__Container-"]');
 let el=star;const chain=[];
 for(let i=0;el&&el!==card&&i<5;i++,el=el.parentElement){
  chain.push({tag:el.tagName,cls:el.getAttribute('class'),children:[...el.children].slice(0,6).map(n=>({tag:n.tagName,cls:n.getAttribute('class'),pattern:mask(n.innerText).slice(0,60)}))});
 }
 return {prefix_patterns:core.txt(card).split(/주문\s*메뉴/)[0].split(/\n+/).map(mask).filter(Boolean).slice(0,6),chain};
});
const scroller=runtime.scrollContainer(core.cards());
result.scroll=scroller?{top:Math.round(scroller.scrollTop),height:scroller.clientHeight,scroll_height:scroller.scrollHeight}:null;

const dateFilter=document.querySelector('[class*="FilterSet__Container-"]');
result.range_candidates=runtime.periodCandidates(dateFilter);
result.date_controls=[...dateFilter?.querySelectorAll('input,button,[role="button"],[aria-label],[title]')||[]].filter(el=>[el.value,el.innerText,el.getAttribute('aria-label'),el.getAttribute('title')].some(v=>/\d{4}\s*[.\/-]\s*\d{1,2}\s*[.\/-]\s*\d{1,2}/.test(String(v||'')))).map(el=>({tag:el.tagName,cls:el.getAttribute('class'),visible:el.getClientRects().length>0,dates:[el.value,el.innerText,el.getAttribute('aria-label'),el.getAttribute('title')].map(v=>String(v||'').match(/\d{4}\s*[.\/-]\s*\d{1,2}\s*[.\/-]\s*\d{1,2}/g)||[])}));

console.log(JSON.stringify(result,null,2));return result;
}catch(e){const result={code:'PROBE_ERROR',type:e?.name||'Error',db_write:false,portal_write:false};console.log(JSON.stringify(result));return result;}finally{if(previous===undefined)delete globalThis.KSYogiyoCore;else globalThis.KSYogiyoCore=previous;}})();
