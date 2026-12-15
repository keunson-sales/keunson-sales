'use strict';
const assert=require('node:assert/strict');
const {validate,due,preview}=require('./baemin-bid-preview.js');
const schedule=Array.from({length:7},()=>[]);
schedule[0]=[{time:'00:00',price:'370'},{time:'17:00',price:'540'}];
schedule[6]=[{time:'23:00',price:'50'}];
const at=s=>Date.parse(s+'+09:00');
assert.equal(validate(schedule),true);
assert.equal(due(schedule,at('2026-12-14T00:00:00')).price,370);
assert.equal(due(schedule,at('2026-12-14T17:00:00')).price,540);
assert.equal(due(schedule,at('2026-12-13T23:59:00')).price,50);
assert.equal(due(schedule,at('2026-12-15T09:00:00')).price,540);
assert.equal(due(Array.from({length:7},()=>[])),null);
for(const price of ['49','1001','0','50.5']){
 const bad=structuredClone(schedule);bad[0][0].price=price;
 assert.throws(()=>validate(bad),/SCHEDULE_PRICE/);
}
const duplicate=structuredClone(schedule);duplicate[0].push({time:'00:00',price:'1000'});
assert.throws(()=>validate(duplicate),/SCHEDULE_TIME/);
const portal={shop:'14900649',campaign:'13711143',mode:'manual',cpc:370,monthlyBudget:3000000,applyReady:true,dryRun:true};
assert.equal(preview(schedule,portal,at('2026-12-14T00:00:00')).code,'ALREADY_MATCHED');
assert.equal(preview(schedule,portal,at('2026-12-14T17:00:00')).code,'DRY_RUN_CHANGE_REQUIRED');
assert.throws(()=>preview(schedule,{...portal,mode:'smart'}),/PORTAL_UNVERIFIED/);
assert.throws(()=>preview(schedule,{...portal,campaign:'other'}),/PORTAL_UNVERIFIED/);

const weekly=Array.from({length:7},()=>[]);
weekly[0]=[{time:'17:00',price:'540'}];
assert.equal(due(weekly,at('2026-12-14T16:59:00')).at,at('2026-12-07T17:00:00'));
assert.equal(due(weekly,at('2026-12-14T17:00:00')).at,at('2026-12-14T17:00:00'));
const leadingZero=structuredClone(weekly);leadingZero[0][0].price='050';
assert.throws(()=>validate(leadingZero),/SCHEDULE_PRICE/);
console.log('Baemin bid preview pure logic tests passed');
