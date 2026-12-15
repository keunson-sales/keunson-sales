'use strict';(()=>{
 const el=document.getElementById('maintenance232');if(!el)return;
 const keys=['ks_pc_maintenance_v232','ks_cp_recovery_v234','ks_pc_report_v232','ks_runtime_v239'];
 const labels={RESTORED:'쿠팡 기존 화면 오류 자동 복구 완료',ALREADY_ENABLED:'쿠팡 활성화 유지',KEEP_DISABLED:'사용 중지 유지',KEEP_RESTRICTED:'접근 제한 또는 인증 확인 필요 · 중지 유지',KEEP_UNKNOWN:'기존 오류 확인 필요 · 중지 유지',WAIT_CONFIG:'기존 설정 확인 대기',REPORTED:'경영관리 상태 보고 완료',MANAGEMENT_TAB:'경영관리 탭 연결 필요',MANAGEMENT_NOT_READY:'경영관리 준비 대기',LOGIN_REQUIRED:'경영관리 로그인 필요',MANAGEMENT_ORIGIN:'경영관리 주소 확인 필요',REPORT_DB_ERROR:'서버 상태 저장 실패',REPORT_ROW_MISSING:'등록된 PC 확인 필요',REPORT_FORMAT:'상태 보고 형식 오류',REFERENCE_ERROR:'프로그램 참조 오류',PERMISSION_ERROR:'권한 확인 필요',TAB_OR_FRAME_GONE:'경영관리 화면 연결 종료',NO_PAGE_RESPONSE:'경영관리 응답 없음',TIMEOUT:'응답 시간 초과',REPORT_EXECUTION_ERROR:'상태 보고 실행 오류'};
 const label=x=>labels[x]||'상세 확인 필요',date=x=>x?.at?' · '+new Date(x.at).toLocaleString('ko-KR'):'';
 async function draw(){const d=await chrome.storage.local.get(keys),m=d[keys[0]],r=d[keys[2]];el.textContent='실행 코드: '+(d[keys[3]]?.verified?'V2.0.44 검증 완료':'미검증'+(d[keys[3]]?.checks?' ('+Object.entries(d[keys[3]].checks).filter(([,v])=>!v).map(([k])=>k).join(', ')+')':''))+' / 자동 복구: '+(m?label(m.code)+date(m):'실행 대기')+' / 상태 보고: '+(r?label(r.code)+(r.dbCode?' ('+r.dbCode+')':'')+date(r):'전송 대기');}
 chrome.storage.onChanged.addListener((c,area)=>{if(area==='local'&&keys.some(k=>k in c))void draw();});void draw();
})();
