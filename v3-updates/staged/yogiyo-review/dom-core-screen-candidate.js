/* V1.6.0 pilot: pure DOM helpers. No network, no persistent timers. */
(()=>{
'use strict';
const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
const txt=e=>e?.innerText??e?.textContent??'';
const ids=s=>[...String(s).matchAll(/리뷰\s*ID\s*[:：]?\s*(\d{5,20})(?!\d)/gi)].map(m=>m[1]);
const visible=e=>!!e&&e.getClientRects().length>0&&!e.disabled&&e.getAttribute('aria-disabled')!=='true';
const buttons=(root,label)=>[...root.querySelectorAll('button,[role="button"]')].filter(e=>visible(e)&&norm(txt(e))===label);
function cards(root=document){
 const labels=[...root.querySelectorAll('body *')].filter(e=>e.children.length===0&&/리뷰\s*ID/i.test(norm(txt(e))));
 const map=new Map();
 for(const label of labels){let best=null;for(let e=label.parentElement;e&&e!==document.body;e=e.parentElement){const t=txt(e),keys=ids(t);if(new Set(keys).size>1)break;if(keys.length===1&&/주문\s*메뉴/.test(t)&&(/댓글쓰기|도움이 되었어요|사장님/.test(t))){if(/(?:\*{2,}|별점|\b[0-5]\s*점)/.test(t)||/\d+\s*(?:분|시간|일)\s*전|\d{4}[.\-/]\d{1,2}[.\-/]\d{1,2}/.test(t)){best=e;break;}}}if(best){const id=ids(txt(best))[0];if(!map.has(id))map.set(id,best);}}
 return map;
}
function dateOf(s,now=new Date()){
 const v=norm(s); const m=v.match(/^(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})\.?$/);const kst=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);
 if(m){const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3]));if(d.getUTCFullYear()!==+m[1]||d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[3])return null;return d.toISOString().slice(0,10);}
 if(/^(방금|방금 전|오늘)$/.test(v))return kst(now);
 if(v==='어제')return kst(new Date(+now-86400000));
 const rel=v.match(/^(\d+)\s*(분|시간|일)\s*전$/);return rel?kst(new Date(+now-Number(rel[1])*({분:60000,시간:3600000,일:86400000}[rel[2]]))):null;
}
function yellow(c){const m=String(c).match(/rgba?\(\s*(\d+)[, ]+\s*(\d+)[, ]+\s*(\d+)/);return !!m&&+m[1]>=200&&+m[2]>=115&&+m[2]<=230&&+m[3]<=115&&+m[1]>=+m[2];}
function ratingOf(card){
 const out=new Set();for(const e of card.querySelectorAll('[aria-label],[title]')){for(const a of ['aria-label','title']){const s=e.getAttribute(a)||'';const m=s.match(/(?:별점|평점)\s*[:：]?\s*([1-5])(?:\s*점|\s*\/\s*5|$)|^([1-5])\s*(?:점|out of 5)$/i);if(m)out.add(Number(m[1]||m[2]));}}if(out.size===1)return [...out][0];if(out.size>1)return null;
 const glyph=(txt(card).match(/★{1,5}/g)||[]);if(glyph.length===1)return glyph[0].length;
 const icons=[...card.querySelectorAll('svg')].filter(s=>[...s.querySelectorAll('path,polygon,use,circle')].some(p=>yellow(getComputedStyle(p).fill)||yellow(getComputedStyle(p).color)));
 // Only count a compact, aligned group of 1–5 yellow icons; avoid unrelated colored SVGs.
 if(icons.length>=1&&icons.length<=5){const r=icons.map(e=>e.getBoundingClientRect());if(r.every(x=>x.width<=32&&x.height<=32&&Math.abs(x.top-r[0].top)<=5)&&r.every((x,i)=>!i||x.left>r[i-1].left))return icons.length;}
 return null;
}
function photoCount(card){
 // Confirmed by the owner-provided V1.6.3 structure report. Do not count unrelated images.
 return [...card.querySelectorAll('img[class*="ReviewItem__Image-"]')].filter(i=>i.getClientRects().length>0).length;
}
function parse(card,id,now=new Date()){
 const raw=txt(card),line=raw.split(/\n+/).map(norm).filter(Boolean);const keys=ids(raw);if(keys.length!==1||keys[0]!==id)throw Error('리뷰 ID 범위 불일치');
 const marker=raw.match(/리뷰\s*ID\s*[:：]?\s*\d{5,20}(?!\d)/i);if(!marker)throw Error('리뷰 ID 확인 실패');
 const pre=raw.slice(0,marker.index);const post=raw.slice(marker.index+marker[0].length);const nick=pre.split(/\n+/).map(norm).find(s=>/^[^\s*]{1,30}\*{2,}[^\s]*$/.test(s))||'';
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
globalThis.KSYogiyoCore={norm,txt,ids,visible,buttons,cards,dateOf,ratingOf,photoCount,parse,total,snapshot,equivalent};
})();