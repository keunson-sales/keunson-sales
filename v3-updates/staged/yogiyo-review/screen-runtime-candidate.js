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
