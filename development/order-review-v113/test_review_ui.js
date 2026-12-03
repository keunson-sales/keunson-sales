const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const source=fs.readFileSync(__dirname+'/order-review-ui-v1490.js','utf8');
function fixture(){
 let auth,reads=0;const ids={};
 class Element{constructor(tag){this.tag=tag;this.children=[];this.style={};this.hidden=false;this.open=false;this.textContent='';this.listeners={};} append(...nodes){this.children.push(...nodes);}prepend(n){this.children.unshift(n);}replaceChildren(...nodes){this.children=nodes;}addEventListener(k,fn){this.listeners[k]=fn;}showModal(){this.open=true;}close(){this.open=false;}}
 for(const id of ['homeView','salesView','logout'])ids[id]=new Element(id);
 const document={readyState:'complete',body:new Element('body'),createElement:t=>new Element(t),getElementById:id=>ids[id]};
 const db={auth:{onAuthStateChange:fn=>{auth=fn;}},from(){reads++;const q={select(){return q;},eq(){return q;},order(){return q;},range(){return Promise.resolve({data:[],error:null});}};return q;}};
 const window={__ksSharedDb:db};vm.runInNewContext(source,{window,document,Number});
 const button=()=>ids.homeView.children[0],other=()=>ids.salesView.children[0];
 return {window,button,other,auth:(id)=>auth('SIGNED_IN',id?{user:{id}}:null),logout:()=>ids.logout.listeners.click(),reads:()=>reads,dialog:()=>document.body.children[0]};
}
test('initial and zero counts fully hidden, no queries',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',0);assert.equal(f.button().hidden,true);assert.equal(f.other().style.display,'none');assert.equal(f.reads(),0);});
test('positive count appears on both views, no count request',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',3);assert.equal(f.button().hidden,false);assert.equal(f.button().textContent,f.other().textContent);assert.match(f.button().textContent,/3건/);assert.equal(f.reads(),0);});
test('zero removes previous warning',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',1);f.window.ksPublishReviewCount113('a',0);assert.equal(f.button().textContent,'');assert.equal(f.button().style.display,'none');});
test('unknown count preserves warning without false zero',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',2);f.window.ksPublishReviewCount113('a',null);assert.match(f.button().textContent,/최신 확인 필요/);});
test('logout and account switching clear prior warning',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',2);f.logout();f.auth('b');f.window.ksPublishReviewCount113('a',4);assert.equal(f.button().hidden,true);});
test('detail fetched only on click, empty result removes warning',async()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',1);assert.equal(f.reads(),0);await f.button().onclick();assert.equal(f.reads(),1);assert.equal(f.dialog().open,false);assert.equal(f.button().hidden,true);});
test('identified orders, unidentified receipts and source errors are separate',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',{orders:2,unknown:1,sources:1,records:7});assert.match(f.button().textContent,/검토가 필요한 주문 2건/);assert.match(f.button().textContent,/주문 식별 미확인 1건/);assert.match(f.button().textContent,/수집·전송 장애 1건/);assert.equal(f.reads(),0);});
test('source issue alone is visible and grouped zero hides',()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',{orders:0,unknown:0,sources:1,records:1});assert.equal(f.button().hidden,false);assert.match(f.button().textContent,/수집·전송 장애 1건/);f.window.ksPublishReviewCount113('a',{orders:0,unknown:0,sources:0,records:0});assert.equal(f.button().hidden,true);});
test('an older empty detail result cannot hide a newly published warning',async()=>{const f=fixture();f.auth('a');f.window.ksPublishReviewCount113('a',1);const open=f.button().onclick();f.window.ksPublishReviewCount113('a',2);await open;assert.match(f.button().textContent,/2건/);});
