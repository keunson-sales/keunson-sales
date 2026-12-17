const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8'),src=read('dialog-fit-v14285.js'),css=read('dialog-fit-v14285.css'),html=read('index.html'),gpt=read('gpt-briefing-v14234.js');
const mode=vm.runInNewContext(src.match(/function layoutMode\([^]*?\n(?=function apply)/)[0]+';layoutMode');
for(const width of [240,320,480,800])assert.equal(mode(2,width),'fit');
assert.equal(mode(4,300),'stack');assert.equal(mode(4,480),'fit');assert.equal(mode(8,640),'stack');assert.equal(mode(8,1000),'fit');
assert.ok(html.includes('APP_VERSION="14.285"')&&html.includes('dialog-fit-v14285.js?v=1')&&html.includes('dialog-fit-v14285.css?v=1'));
assert.ok(gpt.includes("node('dialog',null,'ksGptMonth285')")&&gpt.includes("tbl.classList.add('ksDlgFit285')"));
assert.ok(css.includes('min-width:0!important')&&css.includes('data-ks-dlg-label285')&&css.includes('grid-template-columns:repeat(2,minmax(0,1fr))'));
assert.ok(src.includes("table.closest('form')")&&src.includes("table.querySelector('input,select,textarea,[contenteditable=true]')"));
let n=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){if(/\bsrc\s*=/.test(m[1])||/type\s*=\s*["'](?:application\/(?:json|ld\+json)|module)/.test(m[1]))continue;new vm.Script(m[2],{filename:'index-inline-'+(++n)+'.js'})}
console.log('PASS popup layout mode, UI integration, input-table exclusions and '+n+' inline scripts');
