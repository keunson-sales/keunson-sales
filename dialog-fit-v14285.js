/* V14.285: responsive read-only popup tables. No business-data queries or mutations. */
(function(){'use strict';
const pending=new Set(),observed=new WeakSet();
let scheduled=false;
const normalize=s=>String(s||'').replace(/\s+/g,' ').trim();
function classify(table){
 const head=table.tHead,rows=Array.from(table.tBodies).flatMap(b=>Array.from(b.rows));
 if(table.querySelector('table')||table.closest('form')||table.querySelector('input,select,textarea,[contenteditable=true]'))return null;
 const header=head?.rows.length===1?Array.from(head.rows[0].cells):!head&&table.rows[0]&&Array.from(table.rows[0].cells).every(c=>c.tagName==='TH')?Array.from(table.rows[0].cells):null;
 if(!header){if(!head&&rows.length&&rows.every(r=>r.cells.length===2&&Array.from(r.cells).every(c=>c.colSpan===1&&c.rowSpan===1)))return {header:[],labels:['',''],body:rows};return null;}
 if(header.length<2||header.some(c=>c.colSpan!==1||c.rowSpan!==1))return null;
 const labels=header.map(c=>normalize(c.innerText||c.textContent));
 if(labels.some(s=>!s))return null;
 const body=[...rows,...Array.from(table.tFoot?.rows||[])].filter(r=>r!==header[0].parentElement);
 if(body.some(r=>{const cells=Array.from(r.cells);return cells.length!==header.length&&!(cells.length===1&&cells[0].colSpan===header.length)||cells.some(c=>c.rowSpan!==1)||(cells.length===header.length&&cells.some(c=>c.colSpan!==1));}))return null;
 return {header,labels,body};
}
function layoutMode(cols,width){return cols<=2?'fit':width<Math.max(340,cols*110)?'stack':'fit'}
function apply(d){
 if(!d.isConnected||!d.open||d.id==='ksMobileMenu80')return;
 if(ro&&!observed.has(d)){observed.add(d);ro.observe(d);}
 for(const t of d.querySelectorAll('table')){
  if(t.closest('dialog')!==d)continue;
  const info=classify(t);if(!info){t.classList.remove('ksDlgFit285','ksDlgStack285');continue;}
  const {header,labels,body}=info,cols=labels.length;
  const parent=t.parentElement,available=Math.min(d.clientWidth-parseFloat(getComputedStyle(d).paddingLeft||0)-parseFloat(getComputedStyle(d).paddingRight||0),parent.clientWidth||Infinity);
  const mode=layoutMode(cols,available);
  t.classList.toggle('ksDlgFit285',mode==='fit');t.classList.toggle('ksDlgStack285',mode==='stack');
  t.setAttribute('role','table');
  for(const h of header){h.setAttribute('role','columnheader');h.scope='col';}
  for(const r of body){r.setAttribute('role','row');const cells=Array.from(r.cells);r.classList.toggle('ksDlgMessage285',cells.length!==cols);
    if(cells.length!==cols)continue;
    cells.forEach((c,i)=>{if(labels[i]&&c.dataset.ksDlgLabel285!==labels[i])c.dataset.ksDlgLabel285=labels[i];c.setAttribute('role',c.tagName==='TH'?'rowheader':'cell');});
  }
  if(parent!==d&&parent.children.length===1)parent.classList.add('ksDlgTableHost285');
 }
}
function queue(d){if(!d||!d.open)return;pending.add(d);if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;const batch=[...pending];pending.clear();batch.forEach(apply);});}}
const ro=typeof ResizeObserver==='function'?new ResizeObserver(entries=>entries.forEach(e=>queue(e.target))):null;
function inspect(n){if(n.nodeType!==1)return;if(n.matches('dialog[open]'))queue(n);n.querySelectorAll('dialog[open]').forEach(queue);}
const mo=new MutationObserver(records=>{for(const r of records){if(r.type==='attributes'){if(r.target.tagName!=='DIALOG')continue;if(r.target.open)queue(r.target);else if(ro) {ro.unobserve(r.target);observed.delete(r.target);}continue;}const d=r.target.nodeType===1?r.target.closest('dialog[open]'):null;if(d)queue(d);for(const n of r.addedNodes)inspect(n);}});
mo.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open']});
document.querySelectorAll('dialog[open]').forEach(queue);
window.addEventListener('resize',()=>document.querySelectorAll('dialog[open]').forEach(queue),{passive:true});
})();