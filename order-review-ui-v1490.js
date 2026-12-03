/* V14.90-dev3 staging: use only the count returned by existing sales queries. */
(function(){
 const names={baemin:'배달의민족',coupang:'쿠팡이츠',yogiyo:'요기요',ddangyo:'땡겨요',special:'배달특급',naver:'네이버',pos:'일반 포스',kiosk:'키오스크'};
 const kinds={money:'매출 금액',menu:'메뉴',duplicate:'중복',cancel:'취소',transfer:'전송',capture:'수집'};
 const reasons={parse_failed:'영수증 분석 실패',encoding:'문자 해석 실패',amount_mismatch:'금액 불일치',unknown_amount:'금액 미확인',unknown_discount:'할인 미확인',unknown_cancel:'취소 미확인',duplicate_conflict:'중복 의심',menu_failed:'메뉴 분석 실패',transfer_failed:'전송 실패',capture_failed:'수집 실패',unresolved_refund:'반품 확인 필요'};
 const impact={included:'매출 반영',held:'매출 보류',unknown:'반영 여부 미확인',excluded:'매출 제외'};
 let uid=null,pending=null,last=null,epoch=0,publishRevision=0,openRevision=0,buttons=[],dialog;
 const node=(tag,text)=>{const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e;};
 const nonnegative=n=>Number.isSafeInteger(n)&&n>=0;
 const kst=t=>t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',hour12:false}):'미확인';
 const won=n=>n==null?'미확인':Number(n).toLocaleString('ko-KR')+'원';
 function validSummary(v){return v&&typeof v==='object'&&[v.orders,v.unknown,v.sources,v.records].every(nonnegative)&&v.orders+v.unknown+v.sources<=v.records&&(v.records===0||v.orders+v.unknown+v.sources>0);}
 function describe(v){
  if(nonnegative(v))return v>0?`검토가 필요한 주문 기록 ${v}건`:'';
  if(!validSummary(v))return '';
  return [v.orders>0?`검토가 필요한 주문 ${v.orders}건`:'',v.unknown>0?`주문 식별 미확인 ${v.unknown}건`:'',v.sources>0?`수집·전송 장애 ${v.sources}건`:''].filter(Boolean).join(' · ');
 }
 function display(count){
  if(nonnegative(count)||validSummary(count))last=count;
  const description=describe(last);
  buttons.forEach(b=>{const show=!!description;b.hidden=!show;b.style.display=show?'block':'none';b.textContent=show?`⚠ ${description}${count===null?' · 최신 확인 필요':''} 〉`:'';});
 }
 function clear(){epoch++;last=null;pending=null;display(null);if(dialog?.open)dialog.close();}
 window.ksPublishReviewCount113=(owner,count)=>{if(!owner)return;if(uid===owner){publishRevision++;display(count);}else if(uid===null)pending={owner,count};};
 async function open(status='open'){
  const db=window.__ksSharedDb;if(!db||!uid||dialog.open)return;const owner=uid,ticket=epoch,countTicket=publishRevision,openTicket=++openRevision;
  dialog.replaceChildren();const close=node('button','닫기');close.type='button';close.onclick=()=>dialog.close();dialog.append(close,node('h3',status==='open'?'검토가 필요한 주문 기록':'검토 완료 이력'));dialog.showModal();
  const switcher=node('button',status==='open'?'검토 완료 이력':'검토 필요 목록');switcher.type='button';switcher.onclick=()=>{dialog.close();return open(status==='open'?'resolved':'open').catch(()=>{if(dialog.open)dialog.append(node('p','조회 실패 · 다시 열어 주세요.'));});};dialog.append(switcher);
  const list=node('div','조회 중…');dialog.append(list);let offset=0;
  async function page(){
   const {data,error}=await db.from('order_review_v113').select('channel,order_id,ordered_at,amount,kind,reason,impact,first_seen,last_changed,status,review_key').eq('owner_id',owner).eq('status',status).order('last_changed',{ascending:false}).order('review_key').range(offset,offset+49);
   if(ticket!==epoch||openTicket!==openRevision||owner!==uid||!dialog.open)return;
   if(error)throw error;
   if(offset===0)list.replaceChildren();
   if(!data.length&&offset===0){if(status==='open'){if(countTicket===publishRevision)display(0);dialog.close();}else list.append(node('p','완료된 검토 기록이 없습니다.'));return;}
   for(const r of data){const d=node('details');d.append(node('summary',`${names[r.channel]||r.channel} · ${r.order_id||'주문번호 미확인'} · ${r.amount==null?'금액 미확인':Number(r.amount).toLocaleString('ko-KR')+'원'}`));for(const [k,v] of Object.entries({'오류 유형':kinds[r.kind]||r.kind,'원인':reasons[r.reason]||r.reason,'매출 반영':impact[r.impact]||'미확인','실제 결제시간':kst(r.ordered_at),'최초 발견':kst(r.first_seen),'상태 변경':kst(r.last_changed),'처리 상태':r.status==='resolved'?'검증 완료':'검토 필요'}))d.append(node('p',`${k}: ${v}`));if(r.channel==='baemin'&&r.kind==='money'){const b=node('button','금액 검증 상세');b.type='button';const detail=node('div');b.onclick=async()=>{b.disabled=true;detail.textContent='조회 중…';try{const {data,error}=await db.from('order_review_evidence_v14104').select('order_id,ordered_at,gross,discount,total,delivery_fee,store_delivery').eq('owner_id',owner).eq('review_key',r.review_key).maybeSingle();if(error)throw error;if(!data){detail.textContent='상세 자료가 아직 전송되지 않았습니다. 원본 영수증이 매장 PC에 있으면 다음 업로드에서 확인합니다.';return}detail.replaceChildren();const diff=Number(data.total)-(Number(data.gross)-Number(data.discount));for(const [k,v] of Object.entries({'주문번호':data.order_id,'주문시간 (한국시간)':kst(data.ordered_at),'배달 유형':data.store_delivery?'가게배달 명시':'가게배달 미확인','상품금액':won(data.gross),'할인금액':won(data.discount),'고객 배달비':won(data.delivery_fee),'총결제금액':won(data.total),'상품 결제액과 총결제금액 차이':won(diff)}))detail.append(node('p',k+': '+v));detail.append(node('p',data.store_delivery&&data.delivery_fee>0&&diff===Number(data.delivery_fee)?'가게배달 금액 일치 · 중복 검증 후 자동 복구 대상':'자동 복구 조건 미충족 · 실제 영수증과 대조 필요'));}catch(x){detail.textContent=['42P01','PGRST205'].includes(x.code)?'상세 검증 DB 설치 필요 · V14.104 SQL 실행 후 조회하세요.':'조회 실패: '+x.message}finally{b.disabled=false}};d.append(b,detail)}list.append(d);}
   if(data.length===50){const more=node('button','50건 더 보기');more.type='button';more.onclick=()=>{more.disabled=true;offset+=50;page().then(()=>more.remove()).catch(()=>{offset-=50;more.disabled=false;list.append(node('p','조회 실패 · 다시 시도해 주세요.'));});};list.append(more);}
  }
  await page();
 }
 function init(){
  if(buttons.length)return;
  for(const id of ['homeView','salesView','realtimeView']){const parent=document.getElementById(id);if(!parent)continue;const b=node('button');b.type='button';b.hidden=true;b.style.cssText='display:none;width:100%;text-align:left;padding:12px;margin:0 0 8px;border:1px solid #d97706;border-radius:12px;background:transparent;color:#b45309;font-weight:600';b.onclick=()=>open().catch(()=>{if(dialog.open)dialog.append(node('p','조회 실패 · 다시 열어 주세요.'));});parent.prepend(b);buttons.push(b);}
  // Completed history remains available inside the review dialog; no standalone sales button.
  dialog=node('dialog');dialog.style.cssText='max-width:min(92vw,640px);max-height:80vh;overflow:auto';document.body.append(dialog);
  document.getElementById('logout')?.addEventListener('click',()=>{uid=null;clear();});
  const db=window.__ksSharedDb;if(db)db.auth.onAuthStateChange((_event,session)=>{const owner=session?.user?.id||null;if(owner!==uid){const previous=pending;clear();uid=owner;if(owner&&previous?.owner===owner)display(previous.count);}});
  display(last);
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
