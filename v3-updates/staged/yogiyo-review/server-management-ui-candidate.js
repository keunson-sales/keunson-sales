'use strict';
// Candidate patch for the reviewed UI baseline; do not deploy until V3 is validated.
function yogiyoV3Status(row,ageMinutes,fmt){
 const blocked=/PORTAL_RESTRICTED|PORTAL_REVIEW_REQUIRED|HTTP_RESTRICTED/.test(row.code||"");
 const login=/LOGIN_REQUIRED|ORIGIN_OR_AUTH_REQUIRED/.test(row.code||"");
 const partial=row.state==="partial"||row.code==="YOGIYO_DB_PARTIAL";
 const stopped=row.state==="stopped";
 const fresh=Number.isFinite(ageMinutes)&&ageMinutes<=15;
 const ok=row.state==="ok"&&row.code==="YOGIYO_DB_VERIFIED"&&fresh;
 const status=stopped?"수집 중지":blocked?"접근 제한":login?"로그인 확인 필요":partial?"부분 수집":!fresh?"수집 갱신 지연":ok?"수집 정상":row.state==="error"?"수집 오류":"확인 필요";
 const cls=stopped?"nvMuted":blocked?"nvErr":login||partial?"nvWarn":ok?"nvOk":fresh&&row.state==="error"?"nvErr":"nvWarn";
 let desc="최근 확인 "+fmt(row.checked_at)+" · "+(row.app_version||"버전 미확인")+" · "+(row.code||"상태 미확인");
 if(Number.isInteger(row.checked_count))desc+=" · 확인 "+row.checked_count+"건";
 if(Number.isInteger(row.new_count))desc+=" / 신규 "+row.new_count+"건";
 if(Number.isInteger(row.changed_count))desc+=" / 변경 "+row.changed_count+"건";
 return {status,cls,desc};
}
const BASE_BLOB='47f3531fb6f41346edd7f9ad2a06d0c9d0c56806';
const ANCHOR="const r=st[task]?.[key];if(!r){add(label+' '+tasks[task]+' V2'";
function patch(source){if(source.split(ANCHOR).length!==2)throw Error('UI_BASE_CHANGED');return source.replace(ANCHOR,"if(key==='yogiyo'&&task==='reviews'){const v=v3.data?.find(r=>r.task==='yogiyo.reviews');if(v){const s=(function yogiyoV3Status(row,ageMinutes,fmt){\n const blocked=/PORTAL_RESTRICTED|PORTAL_REVIEW_REQUIRED|HTTP_RESTRICTED/.test(row.code||\"\");\n const login=/LOGIN_REQUIRED|ORIGIN_OR_AUTH_REQUIRED/.test(row.code||\"\");\n const partial=row.state===\"partial\"||row.code===\"YOGIYO_DB_PARTIAL\";\n const stopped=row.state===\"stopped\";\n const fresh=Number.isFinite(ageMinutes)&&ageMinutes<=15;\n const ok=row.state===\"ok\"&&row.code===\"YOGIYO_DB_VERIFIED\"&&fresh;\n const status=stopped?\"수집 중지\":blocked?\"접근 제한\":login?\"로그인 확인 필요\":partial?\"부분 수집\":!fresh?\"수집 갱신 지연\":ok?\"수집 정상\":row.state===\"error\"?\"수집 오류\":\"확인 필요\";\n const cls=stopped?\"nvMuted\":blocked?\"nvErr\":login||partial?\"nvWarn\":ok?\"nvOk\":fresh&&row.state===\"error\"?\"nvErr\":\"nvWarn\";\n let desc=\"최근 확인 \"+fmt(row.checked_at)+\" · \"+(row.app_version||\"버전 미확인\")+\" · \"+(row.code||\"상태 미확인\");\n if(Number.isInteger(row.checked_count))desc+=\" · 확인 \"+row.checked_count+\"건\";\n if(Number.isInteger(row.new_count))desc+=\" / 신규 \"+row.new_count+\"건\";\n if(Number.isInteger(row.changed_count))desc+=\" / 변경 \"+row.changed_count+\"건\";\n return {status,cls,desc};\n})(v,age(v.checked_at),fmt);add('요기요 리뷰 V3',s.status,s.desc,s.cls,'pc');continue;}}"+ANCHOR);}
if(typeof module!=='undefined')module.exports={yogiyoV3Status,patch,BASE_BLOB};
