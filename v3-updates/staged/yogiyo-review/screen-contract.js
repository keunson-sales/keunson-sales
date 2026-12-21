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
