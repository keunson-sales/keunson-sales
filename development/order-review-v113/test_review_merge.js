const {test}=require('node:test');const assert=require('node:assert/strict');
require('./order-review-merge-v1490.js');const read=globalThis.ksReadWalkinReview113;
function mock(pages,legacy){const calls=[];return {calls,rpc(name,args){calls.push([name,args]);if(name==='ks_walkin_review_totals_v113')return Promise.resolve(pages.shift());return {range:(a,b)=>{calls.push(['range',a,b]);return Promise.resolve(legacy.shift());}};}};}
const row={sale_date:'2026-12-03',active_sales:9900,active_count:1};const combined=(rows,count)=>({data:{rows,review_count:count},error:null});
test('single request returns exact sales and review count',async()=>{const d=mock([combined([row],3)],[]);assert.deepEqual(await read(d,'a','2026-12-01','2026-12-03'),{rows:[row],count:3});assert.equal(d.calls.length,1);});
test('zero remains zero',async()=>{const d=mock([combined([],0)],[]);assert.deepEqual(await read(d,'b','2026-12-01','2026-12-03'),{rows:[],count:0});});
test('missing count does not become zero',async()=>{const d=mock([combined([row],null)],[]);assert.equal((await read(d,'c','2026-12-01','2026-12-03')).count,null);});
test('missing SQL falls back to original request and cools down',async()=>{const d=mock([{error:{code:'PGRST202'}}],[{data:[row]},{data:[row]}]);assert.deepEqual(await read(d,'d','2026-12-01','2026-12-03'),{rows:[row],count:null});await read(d,'d','2026-12-01','2026-12-03');assert.equal(d.calls.filter(x=>x[0]==='ks_walkin_review_totals_v113').length,1);});
test('paginates without count-only requests',async()=>{const d=mock([combined(Array(500).fill(row),7),combined([row],null)],[]);const r=await read(d,'e','2026-12-01','2026-12-03');assert.equal(r.rows.length,501);assert.equal(r.count,7);assert.deepEqual(d.calls.map(x=>x[1].p_offset),[0,500]);});
test('midpage failure cannot mix legacy and combined rows',async()=>{const d=mock([combined(Array(500).fill(row),3),{error:{}}],[]);await assert.rejects(read(d,'f','2026-12-01','2026-12-03'));assert.equal(d.calls.length,2);});
test('bad count cannot masquerade as valid zero',async()=>{const d=mock([combined([row],-1)],[]);assert.equal((await read(d,'g','2026-12-01','2026-12-03')).count,null);});
test('legacy errors propagate to existing manual fallback',async()=>{const d=mock([{error:{}}],[{error:{message:'offline'}}]);await assert.rejects(read(d,'h','2026-12-01','2026-12-03'),/offline/);});
