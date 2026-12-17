const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=p=>fs.readFileSync(p,'utf8');
const src=read('ad-analysis-v143-live.js');
const block=(s,a,b)=>{const start=s.indexOf(a),end=s.indexOf(b,start+1);assert.ok(start>=0&&end>start,a);return s.slice(start,end)};
const num=x=>x==null?null:Number(x);
const {liveSummarize143,cloudHours263}=vm.runInNewContext(block(src,'function cloudHours263(','function renderCloudHours263(')+block(src,'function liveSummarize143(','async function liveRead143(')+';({liveSummarize143,cloudHours263})',{num});
const day='2026-12-17',iso=s=>day+'T'+s+'+09:00',cut=Date.parse(iso('12:00:00'));
function cp(time,cum,delta=null,from=null,kind=delta==null?'baseline':delta<0?'correction':delta===0?'unchanged':'increase'){return {platform:'coupang',campaign_key:'1008661',period_type:'day',period_start:day,observed_at:iso(time),interval_start:from?iso(from):null,cumulative_spend:cum,delta_spend:delta,kind,vat_basis:'unknown'}}
const total=x=>x.bins.reduce((n,b)=>n+(b.spend||0),0),gap=x=>x.bins.reduce((n,b)=>n+(b.gapSpend||0),0);
let x=liveSummarize143([cp('07:23:15',0),cp('08:55:25.373',0,0,'07:23:15'),cp('09:05:26.472',2010,2010,'08:55:25.373')],day,'coupang',cut,[],true);
assert.equal(x.spend,2010);assert.equal(total(x),2010);assert.equal(gap(x),0);assert.equal(x.bins[0].spend,null);assert.equal(x.bins[8].spend,918);assert.equal(x.bins[9].spend,1092);
x=liveSummarize143([cp('04:00:00',4000),cp('04:10:00',4500,500,'04:00:00')],day,'coupang',cut,[],true);
assert.equal(total(x),4500);assert.equal(gap(x),4000);assert.equal(x.unallocated,0);assert.equal(x.bins[2].gapSpend,1000);assert.equal(x.bins[2].valid,false);assert.equal(x.bins[4].gapSpend,0);
x=liveSummarize143([cp('00:00:00',0),cp('02:00:00',1200,1200,'00:00:00'),cp('02:10:00',1300,100,'02:00:00')],day,'coupang',cut,[],true);
assert.equal(total(x),1300);assert.equal(gap(x),1200);assert.equal(x.bins[0].gapSpend,600);assert.equal(x.bins[1].gapSpend,600);assert.equal(x.bins[2].gapSpend,0);
const bm=(...args)=>({...cp(...args),platform:'baemin',campaign_key:'13711143',period_type:'month',period_start:'2026-12-01',vat_basis:'excluded'});
x=liveSummarize143([bm('00:00:00',100000),bm('02:00:00',101200,1200,'00:00:00'),bm('02:10:00',101300,100,'02:00:00')],day,'baemin',cut,[],true);
assert.ok(Math.abs(total(x)-1430)<1e-8);assert.ok(Math.abs(gap(x)-1320)<1e-8);assert.ok(Math.abs(x.spend-1430)<1e-8);assert.equal(x.bins[0].valid,false);
x=liveSummarize143([bm('07:00:00',100000)],day,'baemin',cut,[],true);
assert.equal(x.bins[0].spend,null);assert.equal(x.spend,null);
x=liveSummarize143([cp('00:00:00',0),cp('01:00:00',600,600,'00:00:00'),cp('01:10:00',500,-100,'01:00:00')],day,'coupang',cut,[],true);
assert.equal(x.spend,500);assert.equal(x.unallocated,-100);assert.equal(x.bins[1].correction,true);
const bins=cloudHours263([bm('00:00:00',100000),bm('02:00:00',101200,1200,'00:00:00')],day,[],true);
assert.equal(bins[0].gapSpend,600);assert.equal(bins[0].complete,false);
const ld=read('live-dashboard-v14179.js');
const defaultMode=vm.runInNewContext(block(ld,'function defaultCompareMode260(','function historyDays(')+';defaultCompareMode260');
for(let i=14;i<=20;i++)assert.equal(defaultMode('2026-12-'+i),'week');
assert.ok(ld.includes("compareMode=compareMode==='week'?'prev':'week'"));
const bp=read('business-upgrades-v14281.js');
const profitEstimate=vm.runInNewContext(block(bp,'function profitEstimate(','async function profitBox(')+';profitEstimate',{
num,profitData:()=>({m:{finance:()=>({settled:328492,operating:66405,ads:0})},d:day,v:{sales:560600},snap:{at:0}}),historicalFoodRate:()=>({rate:35})});
for(const h of [0,6,9.85,12,24]){const a=profitEstimate({labor:103454,hours:h,staff:1},h);assert.equal(a.operating,Math.round(66405*h/24));assert.equal(a.net,328492-Math.round(560600*.35)-103454-a.operating)}
const cg=read('congestion-preview-v14285.js'),pwa=read('ks-pwa-v1.js'),css=read('ks-pwa-v1.css'),html=read('index.html');
assert.ok(cg.includes("Math.round(score)+'%'"));assert.ok(cg.includes('ksCgMenuControls')&&cg.includes('ksCgMenuName')&&cg.includes('width:70px!important'));assert.ok(cg.includes("settingsButton.innerHTML='<svg")&&cg.includes('button:hover'));
assert.ok(pwa.includes("b=button('',open,'ks-header-icon')")&&pwa.includes('aria-haspopup'));assert.ok(css.includes('#ksHeaderActions #ksPwaOpen'));
for(const needle of ['APP_VERSION="14.284"','data-main-tab="files" type="button">서버 관리','files:\'서버 관리\'','pwa-icon-192.png?v=2','ad-analysis-v143-live.js?v=52','live-dashboard-v14179.js?v=14.284-batch1','business-upgrades-v14281.js?v=5','congestion-preview-v14285.js?v=8','ks-pwa-v1.js?v=4','ks-pwa-v1.css?v=2'])assert.ok(html.includes(needle),needle);
let n=0;for(const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){if(/\bsrc\s*=/.test(m[1])||/type\s*=\s*["'](?:application\/(?:json|ld\+json)|module)/.test(m[1]))continue;new vm.Script(m[2],{filename:'index-inline-'+(++n)+'.js'})}
console.log('PASS: ad allocation / daily totals / corrections / 0 baseline / default comparison / operating expenses / UI references / '+n+' inline scripts');
