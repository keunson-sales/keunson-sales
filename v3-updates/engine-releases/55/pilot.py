"""Independent read-only V3 pilot CLI."""
import argparse, asyncio, json, os, sys
from playwright.async_api import async_playwright
from core import report_v3_status, VERSION, BASE, ORIGINS, MODULES, PilotError, config, routes, log, Engine, guard, screen_evidence, origin, PageManager, PORTAL_NAMES, portal_links, portal_report, save_portal_report, parse_portal_choices, coupang_saved_data, manual_screen_state, settlement_day, capture_settlement, capture_order_list, settlement_progress, settlement_session, capture_confirmed_list, capture_confirmed_detail, collect_batch, upload_verified_batch, resume_batch_page, recovered_ready, auto_yesterday
from adapters.baemin_ads import ads, find_money, parse_amounts
from adapters.baemin_reviews import reviews
from adapters.management import management
ops=None
if os.environ.get('KEUNSON_V3_REVIEW_OPS'):
 import importlib.util,hashlib,pathlib
 opath=pathlib.Path(os.environ['KEUNSON_V3_REVIEW_OPS'])
 if hashlib.sha256(opath.read_bytes()).hexdigest()!='67f4f0f5d29bc8f42df9835c1874574614c33f982d955f3cd76604209839833e':raise RuntimeError('V3_REVIEW_OPS_HASH')
 spec=importlib.util.spec_from_file_location('review_ops_v3',opath)
 ops=importlib.util.module_from_spec(spec)
 spec.loader.exec_module(ops)

async def inspect_all(engine,cfg):
 from html import escape
 landing=engine.ctx.pages[0] if engine.ctx.pages else await engine.ctx.new_page()
 links=portal_links(cfg)
 names={'baemin':'배달의민족 광고','coupang':'쿠팡이츠 리뷰','yogiyo':'요기요 리뷰'}
 items=''.join(f'<li><a target="_blank" rel="noopener noreferrer" href="{escape(links[p],quote=True)}">{names[p]}</a></li>' for p in PORTAL_NAMES)
 await landing.set_content('<meta charset="utf-8"><title>V3 연결 확인</title><h1>배달앱 수동 접속 확인</h1><p>링크를 직접 클릭하고 로그인 및 매장 화면을 확인하세요. 제한 안내가 나오면 재시도하지 마세요.</p><ul>'+items+'</ul><p>확인 후 PowerShell에서 결과를 입력하세요.</p>')
 print('브라우저에서 배민/쿠팡/요기요 링크를 각각 직접 열어 확인하세요.',flush=True)
 print('결과를 배민 쿠팡 요기요 순서로 입력: 1=정상 화면, 2=로그인 필요, 3=접근 제한, 4=기타 오류, 0=미확인',flush=True)
 print('예: 1 1 2',flush=True)
 choices=parse_portal_choices(await asyncio.to_thread(input))
 urls=[p.url for p in engine.ctx.pages if not p.is_closed()]
 result=portal_report(urls,choices)
 save_portal_report(result)
 log('MANUAL_PORTAL_CHECK', 'management',result)

async def review_card_evidence(page):
 return await page.evaluate(r"""() => {
const vis=e=>!!(e.getClientRects().length && getComputedStyle(e).visibility!=='hidden' && getComputedStyle(e).display!=='none');
const tx=e=>(e.innerText||'').trim();
const pattern=/리뷰\s*번호\s*[:：]?\s*([0-9]{10,30})(?![0-9])/g;
const ids=s=>Array.from(new Set(Array.from(s.matchAll(pattern),x=>x[1])));
const date=/20\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}(?!\d)/;
const score=/(?:별점|평점|별)\s*[:：]?\s*([1-5])(?:\s*점|(?:\s*\/\s*5))?|([1-5])\s*점(?:\s*만점)?/;
const reply=/미답변|답변\s*등록|답변\s*작성|답변하기|답글\s*작성|답글\s*쓰기|답글쓰기|답글\s*달기|답글달기|답글\s*등록|댓글\s*작성|사장님\s*(?:답글|댓글|답변)|답변\s*완료|답글\s*수정|답변\s*수정/;
const scoreLabel=v=>{
const s=(v||'').trim();
const m=s.match(/^(?:별점|평점|별)\s*[:：]?\s*([1-5])(?:\.0)?(?:\s*점|\s*\/\s*5|\s*개)?$|^([1-5])(?:\.0)?\s*(?:\/\s*5|점\s*만점|개\s*별|out of 5 stars)$|^(?:star rating|rating)\s*[:：]?\s*([1-5])(?:\.0)?(?:\s*\/\s*5)?$/i);
return m?Number(m[1]||m[2]||m[3]):null;
};
const rgb=s=>{const m=(s||'').match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);return m?m.slice(1,4).map(Number):null};
const tone=s=>{
const c=rgb(s);
if(!c)return 'other';
const [r,g,b]=c;
if(r>=150&&g>=65&&r>b+65&&g>b+25)return 'warm';
if(Math.max(...c)-Math.min(...c)<30&&Math.min(...c)>=150)return 'gray';
return 'other';
};
function starEvidence(n){
const candidates=[], groups=[];
for(const parent of Array.from(n.querySelectorAll('*')).slice(0,1500)){
if(parent.children.length!==5||!vis(parent))continue;
const icons=Array.from(parent.children).map(c=>c.matches('svg')?c:c.querySelector('svg'));
if(icons.some(e=>!e||!vis(e)))continue;
const sig=icons.map(e=>Array.from(e.querySelectorAll('path,polygon')).map(x=>x.getAttribute('d')||x.getAttribute('points')||'').join('|'));
const box=icons.map(e=>e.getBoundingClientRect());
if(box.some(b=>b.width<5||b.width>40||b.height<5||b.height>40)||box.some(b=>Math.abs(b.y-box[0].y)>4)||!box.every((b,i)=>!i||b.x>box[i-1].x))continue;
const colors=icons.map(e=>{
const paints=Array.from(e.querySelectorAll('path,polygon')).map(x=>getComputedStyle(x).fill).filter(x=>x&&x!=='none'&&x!=='rgba(0, 0, 0, 0)');
return paints[0]||getComputedStyle(e).color;
});
const tones=colors.map(tone);
const semantic=[parent,...icons].some(e=>['aria-label','title','data-testid','class'].some(k=>/(?:star|rating|별점|평점)/i.test(e.getAttribute(k)||'')));
const polygon=icons.every(e=>Array.from(e.querySelectorAll('polygon')).some(x=>(x.getAttribute('points')||'').trim().split(/[\s,]+/).length===20));
const sameShape=!!sig[0]&&sig.every(x=>x===sig[0]);
const filled=tones.filter(x=>x==='warm').length;
const baeminGold=colors.some(c=>c==='rgb(255, 198, 0)');
const dateNearby=Array.from(n.querySelectorAll('*')).some(e=>e.children.length===0&&date.test(tx(e))&&vis(e)&&(()=>{const b=e.getBoundingClientRect();return Math.abs(b.y+ b.height/2-(box[0].y+box[0].height/2))<=10&&b.x>=box[4].right-3&&b.x-box[4].right<140;})());
const recognizable=semantic||polygon||(sameShape&&baeminGold&&dateNearby);
groups.push({icon_count:5,semantic_star:semantic,ten_vertex_polygon:polygon,same_shape:sameShape,tones,colors:colors.map(x=>/^rgba?\([\d.,\s]+\)$/.test(x)?x:'other')});
if(recognizable&&filled>=1&&tones.every((x,i)=>x===(i<filled?'warm':'gray')))candidates.push(filled);
}
return {scores:Array.from(new Set(candidates)),groups:groups.slice(0,5)};
}
function structure(n,leaf,id,d){
const leftRect=leaf.getBoundingClientRect();
const controls=Array.from(n.querySelectorAll('button,[role=button]')).filter(vis);
const buttons=controls.filter(e=>/^사장님\s*댓글\s*등록하기$/.test(tx(e)));
const edits=controls.filter(e=>/^(?:사장님\s*댓글\s*)?수정(?:하기)?$/.test(tx(e)));
const headers=Array.from(n.querySelectorAll('*')).filter(e=>vis(e)&&e.children.length===0&&/^사장님(?:\s*댓글)?$/.test(tx(e)));
const adds=controls.filter(e=>/^사장님\s*댓글\s*추가하기$/.test(tx(e)));
const deletes=controls.filter(e=>/^삭제(?:하기)?$/.test(tx(e)));
const answered=buttons.length===0&&adds.length===1&&edits.length===1&&deletes.length===1&&headers.length===1;
if(buttons.length!==1&&!answered)return null;
const button=answered?headers[0]:buttons[0];
let left=leaf, right=button;
while(left.parentElement&&left.parentElement!==n)left=left.parentElement;
while(right.parentElement&&right.parentElement!==n)right=right.parentElement;
if(left===right||left===n||right===n||!left.contains(leaf)||!right.contains(button))return null;
const lb=left.getBoundingClientRect(),rb=right.getBoundingClientRect();
if(rb.x<leftRect.x+40||rb.x<lb.right-12)return null;
const meta=tx(left);
const di=meta.indexOf(d);
if(di<0||!ids(meta).includes(id))return null;
let nickname=meta.slice(0,di).replace(/(?:한그릇|알뜰배달|한집배달|가게배달|배민배달|포장주문|포장|배달완료)/g,' ').replace(/\d+\s*회\s*(?:주문한\s*고객|주문고객|주문)/g,' ').replace(/[★☆]/g,' ').replace(/\s+/g,' ').trim();
if(!nickname||nickname.length>60||/리뷰번호|사장님\s*댓글|주문메뉴/.test(nickname))return null;
const rightText=tx(right);
const stop=rightText.search(/(?:^|\n)\s*(?:주문메뉴|배달리뷰|사장님\s*댓글(?:\s*등록하기)?)(?:\s|$)/);
if(stop<0)return null;
const contents=rightText.slice(0,stop).trim();
if(contents.length>10000||/리뷰번호|사장님\s*댓글\s*등록하기/.test(contents))return null;
const buttonRect=button.getBoundingClientRect();
const image_urls=[];
for(const im of Array.from(right.querySelectorAll('img')).filter(vis)){
const b=im.getBoundingClientRect();
if(b.width<48||b.height<48||b.y>=buttonRect.y)continue;
const url=im.currentSrc||im.src||'';
if(!/^https:\/\//i.test(url))return null;
if(!image_urls.includes(url))image_urls.push(url);
}
if(image_urls.length>20)return null;
const orderMatch=meta.match(/(\d+)\s*회\s*(?:주문한\s*고객|주문고객|주문)/);
let reply_original=null;
if(answered){
let group=button;
while(group.parentElement&&group!==right&&!group.contains(edits[0]))group=group.parentElement;
if(group===right||!group.contains(edits[0])||!group.contains(deletes[0])||group.contains(adds[0]))return null;
const dateLine=/^20\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}\s*(?:일|\.)?$/;
const lines=tx(group).split('\n').map(s=>s.trim()).filter(Boolean);
const header=lines.shift()?.match(/^사장님(?:\s*댓글)?(?:\s+(.*))?$/);
if(!header||!dateLine.test(header[1]||lines.shift()||''))return null;
const action=/^(?:수정(?:하기)?|삭제(?:하기)?)$/;
if(!action.test(lines.at(-1)||'')||!action.test(lines.at(-2)||''))return null;
lines.splice(-2);
reply_original=lines.join('\n').trim();
if(!reply_original||reply_original.length>10000)return null;
}
return {nickname,contents,answered,image_urls,order_count:orderMatch?Number(orderMatch[1]):null,reply_original};
}
const cards=new Map();
const leaves=Array.from(document.querySelectorAll('body *')).filter(e=>/리뷰\s*번호/.test(e.textContent||'')&&!Array.from(e.children).some(c=>/리뷰\s*번호/.test(c.textContent||''))&&vis(e));
for(const leaf of leaves.slice(0,300)){
let n=leaf,best=null;
for(let i=0;n&&i<12&&n!==document.body;i++,n=n.parentElement){
if(!vis(n))continue;
const t=tx(n),keys=ids(t);
if(keys.length>1||t.length>20000)break;
if(keys.length!==1||!date.test(t))continue;
const d=t.match(date)?.[0]||null;
const labelScores=[];
for(const el of [n,...Array.from(n.querySelectorAll('[aria-label],[title],[alt],[role=meter],[role=slider],[data-rating]')).slice(0,250)]){
if(!vis(el))continue;
for(const v of [el.getAttribute('aria-label'),el.getAttribute('title'),el.getAttribute('alt')]){
const r=scoreLabel(v);
if(r!==null)labelScores.push(r);
}
if(/^(?:meter|slider)$/.test(el.getAttribute('role')||'')&&el.getAttribute('aria-valuemax')==='5'&&/^[1-5]$/.test(el.getAttribute('aria-valuenow')||''))labelScores.push(Number(el.getAttribute('aria-valuenow')));
}
const stars=starEvidence(n);
const unique=Array.from(new Set([...labelScores,...stars.scores]));
const rating=unique.length===1?unique[0]:null;
const rating_source=rating===null?null:labelScores.includes(rating)?'SEMANTIC_LABEL':'STAR_GROUP';
const replyMarker=reply.test(t)||/사장님\s*댓글\s*등록하기/.test(t);
const row={review_id:keys[0],created_at_text:d,rating,rating_source,star_groups:stars.groups,reply_marker:replyMarker,structured:structure(n,leaf,keys[0],d),unanswered:Array.from(n.querySelectorAll('button,[role=button]')).some(e=>vis(e)&&/^사장님\s*댓글\s*등록하기$/.test(tx(e))),raw_card_text:t};
if(!best||(!best.rating&&rating)||(Boolean(best.rating)===Boolean(rating)&&((!best.structured&&row.structured)||(!best.reply_marker&&replyMarker)||(!best.star_groups.length&&stars.groups.length))))best=row;
if(rating&&replyMarker&&row.structured)break;
}
if(best){
const prior=cards.get(best.review_id);
if(!prior||(!prior.rating&&best.rating)||(Boolean(prior.rating)===Boolean(best.rating)&&((!prior.structured&&best.structured)||(!prior.reply_marker&&best.reply_marker)||(!prior.star_groups.length&&best.star_groups.length))))cards.set(best.review_id,best);
}
}
const body=tx(document.body),labels=['사장님 댓글 등록하기','사장님 댓글 수정하기','미답변','미답변 리뷰','답변하지 않은 리뷰','답변하기','답변 작성','답변 등록','답글 작성','답글 쓰기','답글쓰기','답글 달기','답글달기','답글 등록','댓글 작성','답글 수정','답변 수정','전체 리뷰','최신순','다음','더보기'];
const controls={};
for(const e of Array.from(document.querySelectorAll('button,a,[role=button],[role=tab],label')).filter(vis)){
const name=(tx(e)||e.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim();
for(const label of labels)if(name===label||new RegExp('^'+label+'\\s*\\(?[0-9,]+\\)?$').test(name))controls[label]=(controls[label]||0)+1;
}
let orderAtTop=Boolean(leaves.length)&&Number(document.scrollingElement?.scrollTop||0)<=2;
for(let n=leaves[0];orderAtTop&&n;n=n.parentElement){if(Number(n.scrollTop||0)>2)orderAtTop=false;}
return {order_at_top:orderAtTop,cards:Array.from(cards.values()).slice(0,200),ordered_ids:ids(body),review_ids_visible:ids(body).length,review_number_labels:(body.match(/리뷰\s*번호/g)||[]).length,dated_text_count:(body.match(/20\d{2}\s*[.\-/년]\s*\d{1,2}\s*[.\-/월]\s*\d{1,2}(?!\d)/g)||[]).length,visible_controls:controls,explicit_empty:/리뷰가\s*없습니다|등록된\s*리뷰가\s*없습니다|작성된\s*리뷰가\s*없습니다/.test(body)};
}""")

REVIEW_DIALOG_SELECTOR='[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible, [aria-modal=true]:visible'

async def review_dialog_info(page):
 import re
 dialogs=page.locator(REVIEW_DIALOG_SELECTOR)
 summary=[]
 for i in range(min(await dialogs.count(),5)):
  d=dialogs.nth(i)
  text=await d.inner_text(timeout=5000)
  compact=re.sub(r'\s+','',text)
  labels=[x for x in ('공지','안내','알림','리뷰관리','리뷰번호','리뷰상세','새로운기능','이용방법','로그인','인증','접근제한','동의','약관','답글','답변','등록','삭제','수정','저장','신고') if x in compact]
  buttons={}
  for label in ('닫기','팝업 닫기','창 닫기','Close','X','×','나중에','취소','확인','동의','등록','저장','삭제','오늘 하루 보지 않기'):
   n=await d.get_by_role('button',name=label,exact=True).filter(visible=True).count()
   if n:buttons[label]=n
  editor=await d.locator('textarea:visible,input:visible,[contenteditable=true]:visible').count()
  summary.append({'index':i,'labels':labels,'buttons':buttons,'editable_controls':editor})
 return summary

async def dismiss_review_notice(page,checked):
 import re
 dialogs=page.locator(REVIEW_DIALOG_SELECTOR)
 count=await dialogs.count()
 if not count:return None
 inner=[]
 for i in range(min(count,10)):
  d=dialogs.nth(i)
  if not await d.locator(REVIEW_DIALOG_SELECTOR).count():inner.append(d)
 if count>10 or len(inner)!=1:return None
 dialog=inner[0]
 body=await dialog.inner_text(timeout=5000)
 if re.search(r'로그인\s*(?:이|을|해|하|필요|만료)|(?:본인|추가|보안|휴대폰|문자)\s*인증|인증번호|비밀번호|접근\s*제한|이용\s*제한|비정상\s*동작|(?:필수|서비스|개인정보)\s*(?:약관|동의)|약관\s*동의|동의\s*(?:필요|해주세요|해야)',body):return None
 editors=dialog.locator('textarea:visible,[contenteditable=true]:visible,input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):visible')
 for i in range(min(await editors.count(),20)):
  value=await editors.nth(i).evaluate("(e)=>String(e.value??e.innerText??'').trim()")
  if value:return None
 for label in ('닫기','팝업 닫기','창 닫기','모달 닫기','Close','close','나중에','취소','X','×','✕'):
  close=dialog.get_by_role('button',name=label,exact=True).filter(visible=True)
  n=await close.count()
  if n==0:
   close=dialog.get_by_text(label,exact=True).filter(visible=True)
   n=await close.count()
  if n!=1:continue
  await checked()
  try:await close.click(timeout=3000)
  except Exception as e:
   if type(e).__name__=='TimeoutError':continue
   raise
  return 'CLOSE_CONTROL'
 await checked()
 await page.keyboard.press('Escape')
 return 'ESCAPE'

def review_checkpoint(shop):
 import sqlite3
 with sqlite3.connect(BASE/'v3-review-stage.sqlite',timeout=3) as db:
  db.execute('CREATE TABLE IF NOT EXISTS checkpoint(shop TEXT PRIMARY KEY, ids TEXT NOT NULL)')
  db.execute('CREATE TABLE IF NOT EXISTS review_stage(shop TEXT NOT NULL, review_id TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(shop,review_id))')
  r=db.execute('SELECT ids FROM checkpoint WHERE shop=?',(str(shop),)).fetchone()
  return json.loads(r[0]) if r else []

def review_prefix(data,known):
 ordered=list(dict.fromkeys(data['ordered_ids']))
 keys=set(known)
 for i,k in enumerate(ordered):
  if k in keys:return ordered[:i],True
 return ordered,False

def stage_review_increment(shop,rows,known,anchor_found,bootstrap):
 import sqlite3
 if not bootstrap and not anchor_found:raise PilotError('REVIEW_PREVIOUS_ID_NOT_FOUND')
 if any(r.get('rating') not in (1,2,3,4,5) or not r.get('created_at_text') for r in rows):
  raise PilotError('REVIEW_CARD_FIELDS_UNVERIFIED')
 ids=list(dict.fromkeys([r['review_id'] for r in rows]+list(known)))[:100]
 with sqlite3.connect(BASE/'v3-review-stage.sqlite',timeout=3) as db:
  for r in rows:
   db.execute('INSERT INTO review_stage(shop,review_id,payload) VALUES(?,?,?) ON CONFLICT(shop,review_id) DO UPDATE SET payload=excluded.payload',(str(shop),r['review_id'],json.dumps(r,ensure_ascii=False)))
  if ids:db.execute('INSERT INTO checkpoint(shop,ids) VALUES(?,?) ON CONFLICT(shop) DO UPDATE SET ids=excluded.ids',(str(shop),json.dumps(ids)))
 return len(ids)

async def review_increment(page,initial,known,checked,order_trace=None):
 import re
 data=initial
 gathered={}
 hydrated=set()
 ordered=[]
 anchor=False
 scrolls=0
 for step in range(21):
  await checked()
  prefix,anchor=review_prefix(data,known)
  if order_trace is not None:order_trace.append({'ordered_ids':list(data['ordered_ids']),'order_at_top':data.get('order_at_top') is True})
  if ordered and not set(ordered).intersection(data['ordered_ids']):
   raise PilotError('REVIEW_SCROLL_CONTINUITY_UNVERIFIED',{'scrolls':scrolls})
  byid={r['review_id']:r for r in data['cards']}
  for k in prefix:
   if k not in ordered:ordered.append(k)
   r=byid.get(k)
   if r and r.get('rating') in (1,2,3,4,5):
    prior=gathered.get(k)
    if prior and prior.get('structured') and r.get('structured') and len(prior['structured']['image_urls'])>len(r['structured']['image_urls']):
     r['structured']['image_urls']=prior['structured']['image_urls']
    if ops and k not in hydrated and r.get('structured') and not r['structured']['image_urls']:
     hydrated.add(k)
     try:await ops.hydrate_photos(page,r,checked)
     except PilotError:raise
     except Exception:log('REVIEW_PHOTO_LOAD_UNVERIFIED','baemin.reviews',{})
    gathered[k]=r
  if any(k not in gathered for k in ordered):
   raise PilotError('REVIEW_CARD_FIELDS_UNVERIFIED',{'identified_cards':len(ordered),'rated_cards':len(gathered),'scrolls':scrolls})
  if anchor or not known:
   return [gathered[k] for k in ordered],anchor,scrolls,next((k for k in data['ordered_ids'] if k in set(known)),None)
  if step==20 or not data['ordered_ids']:break
  last=data['ordered_ids'][-1]
  loc=page.get_by_text(re.compile(r'^\s*리뷰\s*번호\s*[:：]?\s*'+re.escape(last)+r'\s*$')).filter(visible=True)
  if await loc.count()!=1:raise PilotError('REVIEW_SCROLL_TARGET_UNVERIFIED',{'scrolls':scrolls})
  await loc.scroll_into_view_if_needed(timeout=5000)
  box=await loc.bounding_box()
  if not box:raise PilotError('REVIEW_SCROLL_TARGET_UNVERIFIED')
  await page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2)
  await page.mouse.wheel(0,650)
  scrolls+=1
  before=set(data['ordered_ids'])
  changed=False
  for _ in range(10):
   await asyncio.sleep(0.5)
   await checked()
   candidate=await review_card_evidence(page)
   if set(candidate['ordered_ids'])-before:
    data=candidate
    wanted,_=review_prefix(data,known)
    good={r['review_id'] for r in data['cards'] if r.get('rating') in (1,2,3,4,5)}
    if set(wanted)<=good:
     changed=True
     break
  if not changed:break
 raise PilotError('REVIEW_PREVIOUS_ID_NOT_FOUND',{'scrolls':scrolls,'new_ids_seen':len(ordered),'checkpoint_advanced':False})

async def review_db_seed(engine):
 page=await engine.page('management',__import__('core').APP)
 await guard(page,ORIGINS['management'])
 await page.wait_for_function("()=>!!window.__ksRealtimeClient",timeout=15000)
 result=await page.evaluate("""async ()=>{
const db=window.__ksRealtimeClient;
const {data:auth,error:a}=await db.auth.getUser();
const uid=auth?.user?.id;
if(a||!uid)return {code:'MANAGEMENT_LOGIN_REQUIRED'};
const {data:owner,error:o}=await db.rpc('store_owner_id');
if(o||owner!==uid)return {code:'MANAGEMENT_OWNER_UNVERIFIED'};
const {data,error}=await db.from('store_baemin_reviews').select('review_id').eq('user_id',uid).order('review_id',{ascending:false}).limit(100);
if(error)return {code:'REVIEW_DB_READ_ERROR'};
const ids=(data||[]).map(r=>r.review_id).filter(v=>/^\\d{10,30}$/.test(v));
return {code:ids.length?'REVIEW_DB_CONNECTED':'REVIEW_DB_BASELINE_MISSING',ids};
}""")
 if result['code']!='REVIEW_DB_CONNECTED':raise PilotError(result['code'])
 log('REVIEW_DB_CONNECTED','baemin.reviews',{'known_ids':len(result['ids']),'db_write':False})
 return page,result['ids']

def review_db_payload(row):
 import re
 from datetime import date
 s=row.get('structured')
 if not s or (s.get('answered') is False and not row.get('unanswered')) or (s.get('answered') is True and not s.get('reply_original')):
  raise PilotError('REVIEW_STRUCTURED_FIELDS_UNVERIFIED')
 m=re.fullmatch(r'(\d{4})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})',row['created_at_text'])
 if not m:raise PilotError('REVIEW_DATE_UNVERIFIED')
 day=date(*map(int,m.groups())).isoformat()
 if not s['nickname'] or row['rating'] not in (1,2,3,4,5):
  raise PilotError('REVIEW_STRUCTURED_FIELDS_UNVERIFIED')
 return dict(review_id=row['review_id'],nickname=s['nickname'],rating=row['rating'],contents=s['contents'],created_at_text=day,answered=s['answered'],image_urls=s['image_urls'],order_count=s['order_count'],reply_original=s.get('reply_original'))

async def review_db_store(page,rows,observed,known,sync=False):
 await guard(page,ORIGINS['management'])
 payload=[]
 for row in rows:
  payload.append(review_db_payload(row))
 observed_payload=[]
 for r in observed:
  try:observed_payload.append(review_db_payload(r))
  except PilotError:pass
 result=await page.evaluate("""async ({rows,observed,known,sync})=>{
const db=window.__ksRealtimeClient;
const {data:auth,error:a}=await db.auth.getUser();
const uid=auth?.user?.id;
const {data:owner,error:o}=await db.rpc('store_owner_id');
if(a||o||!uid||owner!==uid)return {code:'MANAGEMENT_OWNER_UNVERIFIED'};
const checkIds=Array.from(new Set([...known,...rows.map(r=>r.review_id),...observed.map(r=>r.review_id)])).slice(0,300);
const existing=new Map();
for(let i=0;i<checkIds.length;i+=60){
const {data,error}=await db.from('store_baemin_reviews').select('review_id,nickname,rating,contents,created_at_text,answered,image_urls,reply_original,updated_at').eq('user_id',uid).in('review_id',checkIds.slice(i,i+60));
if(error)return {code:'REVIEW_DB_READ_ERROR'};
for(const r of data||[])existing.set(r.review_id,r);
}
const norm=x=>String(x??'').replace(/\\s+/g,' ').trim();
let matched=0, mismatch=0, nonemptyMatched=0, photoMatched=0, photoMismatch=0, answeredMatched=0;
for(const r of observed){
const e=existing.get(r.review_id);
if(!e)continue;
const same=norm(r.nickname)===norm(e.nickname)&&r.rating===e.rating&&norm(r.contents)===norm(e.contents)&&String(e.created_at_text||'').slice(0,10)===r.created_at_text;
if(same){matched++;if(r.contents)nonemptyMatched++;if(Array.isArray(e.image_urls)&&e.image_urls.length===r.image_urls.length){if(r.image_urls.length)photoMatched++}else photoMismatch++;if(r.answered&&e.answered&&norm(r.reply_original)===norm(e.reply_original))answeredMatched++}else mismatch++;
}
const missing=rows.filter(r=>!existing.has(r.review_id));
let changed=0;
if(rows.some(r=>r.answered&&(!existing.has(r.review_id)||sync&&(!existing.get(r.review_id).answered||norm(existing.get(r.review_id).reply_original)!==norm(r.reply_original))))&&answeredMatched<1)return {code:'REVIEW_REPLY_MAPPING_UNVERIFIED',answered_matches:answeredMatched,answered_seen:rows.filter(r=>r.answered).length};
if(sync&&(mismatch>0||matched<1&&rows.length))return {code:'REVIEW_SYNC_MAPPING_UNVERIFIED',structured_matches:matched,structured_mismatches:mismatch};
const baseline=known.filter(k=>existing.has(k)).length;
const evidence={known_verified:baseline,structured_matches:matched,structured_mismatches:mismatch,nonempty_matches:nonemptyMatched,photo_count_matches:photoMatched,photo_count_mismatches:photoMismatch,requested_new:rows.length,missing:missing.length,existing_preserved:rows.length-missing.length};
if(!baseline)return {code:'REVIEW_DB_BASELINE_MISSING',...evidence};
if(missing.length&&(matched<1||mismatch>0||missing.some(r=>r.contents)&&nonemptyMatched===0||missing.some(r=>r.image_urls.length)&&photoMatched===0))return {code:'REVIEW_DB_MAPPING_UNVERIFIED',...evidence};
if(missing.length){
const now=new Date().toISOString();
const batch=missing.map(r=>({...r,user_id:uid,review_checked_at:now,updated_at:now}));
const {error}=await db.from('store_baemin_reviews').upsert(batch,{onConflict:'user_id,review_id',ignoreDuplicates:true});
if(error)return {code:'REVIEW_DB_INSERT_ERROR',...evidence};
}
if(sync){
for(const r of rows){
const e=existing.get(r.review_id);
if(!e||e.answered===r.answered&&norm(e.reply_original)===norm(r.reply_original))continue;
const patch={answered:r.answered,reply_original:r.reply_original,review_checked_at:new Date().toISOString(),updated_at:new Date().toISOString()};
if(r.answered){patch.reply_approved=false;patch.reply_updated_at=patch.review_checked_at;}
const {data,error}=await db.from('store_baemin_reviews').update(patch).eq('user_id',uid).eq('review_id',r.review_id).eq('updated_at',e.updated_at).select('answered,reply_original').maybeSingle();
if(error||!data||data.answered!==r.answered||norm(data.reply_original)!==norm(r.reply_original))return {code:'REVIEW_SYNC_UPDATE_UNVERIFIED',changed};
changed++;
}
}
let verified=0;
const expected=new Map(missing.map(r=>[r.review_id,r]));
for(let i=0;i<missing.length;i+=60){
const {data,error}=await db.from('store_baemin_reviews').select('review_id,nickname,rating,contents,created_at_text,answered,image_urls,reply_original,order_count').eq('user_id',uid).in('review_id',missing.slice(i,i+60).map(r=>r.review_id));
if(error)return {code:'REVIEW_DB_VERIFY_ERROR',...evidence};
for(const r of data||[]){
const e=expected.get(r.review_id);
if(e&&r.rating===e.rating&&norm(r.nickname)===norm(e.nickname)&&norm(r.contents)===norm(e.contents)&&String(r.created_at_text).slice(0,10)===e.created_at_text&&Array.isArray(r.image_urls)&&JSON.stringify(r.image_urls)===JSON.stringify(e.image_urls)&&r.answered===e.answered&&r.order_count===e.order_count&&norm(r.reply_original)===norm(e.reply_original))verified++;
}
}
return {code:verified===missing.length?'REVIEW_DB_VERIFIED':'REVIEW_DB_VERIFY_ERROR',...evidence,verified_new:verified,changed,db_write:missing.length>0||changed>0};
}""",{'rows':payload,'observed':observed_payload,'known':known,'sync':sync})
 log(result['code'],'baemin.reviews',{k:v for k,v in result.items() if k!='code'})
 if result['code']!='REVIEW_DB_VERIFIED':raise PilotError(result['code'],{k:v for k,v in result.items() if k!='code'})
 return result

async def ad_db_bridge(engine,cfg,panel,observed_at,write):
 from datetime import datetime,timezone,timedelta
 campaign=str(cfg['baemin']['campaign_id'])
 if not panel['arithmetic_verified'] or not panel['cpc'] or panel['cpc']<=0:raise PilotError('AD_BUDGET_UNVERIFIED')
 period=datetime.fromisoformat(observed_at).astimezone(timezone(timedelta(hours=9))).date().replace(day=1).isoformat()
 page=await engine.page('management',__import__('core').APP)
 await guard(page,ORIGINS['management'])
 await page.wait_for_function("()=>!!window.__ksRealtimeClient",timeout=15000)
 result=await page.evaluate("""async ({campaign,period,observed,panel,write})=>{
const db=window.__ksRealtimeClient;
const {data:auth,error:a}=await db.auth.getUser();
const uid=auth?.user?.id;
const {data:owner,error:o}=await db.rpc('store_owner_id');
if(a||o||!uid||owner!==uid)return {code:'MANAGEMENT_OWNER_UNVERIFIED'};
const table='ks_cloud_ad_observations_v1';
const cols='observed_at,period_start,period_type,interval_start,cumulative_spend,delta_spend,budget,cpc,vat_basis,kind,collection_source';
const query=()=>db.from(table).select(cols).eq('user_id',uid).eq('platform','baemin').eq('campaign_key',campaign);
const latest=()=>query().order('observed_at',{ascending:false}).limit(1);
const {data:rows,error:r}=await latest();
if(r)return {code:'AD_DB_READ_ERROR'};
const prev=rows?.[0];
if(prev&&(prev.period_type!=='month'||prev.vat_basis!=='excluded'||prev.period_start>period))return {code:'AD_DB_CONTRACT_UNVERIFIED'};
if(prev&&Date.parse(prev.observed_at)>=Date.parse(observed))return {code:'AD_OBSERVATION_SUPERSEDED',db_write:false};
const same=prev?.period_start===period;
const delta=same?panel.cumulative_spend-Number(prev.cumulative_spend):null;
if(delta!==null&&!Number.isSafeInteger(delta))return {code:'AD_DB_CONTRACT_UNVERIFIED'};
const row={user_id:uid,platform:'baemin',campaign_key:campaign,observed_at:observed,period_start:period,period_type:'month',interval_start:same?prev.observed_at:null,cumulative_spend:panel.cumulative_spend,delta_spend:delta,budget:panel.budget,cpc:panel.cpc,vat_basis:'excluded',kind:delta===null?'baseline':delta>0?'increase':delta<0?'correction':'unchanged',collection_source:'pc'};
const info={previous_observed_at:prev?.observed_at??null,previous_spend:prev?.cumulative_spend??null,observed_at:observed,period_start:period,cumulative_spend:row.cumulative_spend,delta_spend:delta,delta_vat_included:delta===null?null:Math.round(delta*1.1),budget:row.budget,cpc:row.cpc,vat_basis:row.vat_basis,kind:row.kind};
if(!write)return {code:'AD_DB_PREVIEW',...info,db_write:false};
const {data:last,error:l}=await latest();
if(l)return {code:'AD_DB_READ_ERROR'};
if((last?.[0]?.observed_at??null)!==(prev?.observed_at??null))return {code:'AD_OBSERVATION_SUPERSEDED',db_write:false};
const {error:i}=await db.from(table).insert(row);
if(i)return {code:'AD_DB_INSERT_ERROR'};
const {data:back,error:v}=await query().eq('observed_at',observed).limit(1);
const b=back?.[0];
if(v||!b||!['period_start','period_type','cumulative_spend','delta_spend','budget','cpc','vat_basis','kind','collection_source'].every(k=>b[k]===row[k])||(row.interval_start===null?b.interval_start!==null:Date.parse(b.interval_start)!==Date.parse(row.interval_start)))return {code:'AD_DB_VERIFY_ERROR'};
return {code:'AD_DB_VERIFIED',...info,db_write:true};
}""",{'campaign':campaign,'period':period,'observed':observed_at,'panel':panel,'write':write})
 if result['code'] not in ('AD_DB_PREVIEW','AD_DB_VERIFIED','AD_OBSERVATION_SUPERSEDED'):raise PilotError(result['code'])
 log(result['code'],'baemin.ads',result)
 return result

def review_portal_order_days(rows,windows):
 """Only publish complete observed day groups, preserving portal order."""
 from datetime import date
 import re
 if not windows or windows[0].get('order_at_top') is not True:return []
 merged=[]
 for window in windows:
  ids=window.get('ordered_ids') or []
  if not ids or len(set(ids))!=len(ids) or any(not isinstance(k,str) or not re.fullmatch(r'[0-9]{10,30}',k) for k in ids):return []
  if not merged:merged=list(ids);continue
  if ids[0] not in merged:return []
  pos=merged.index(ids[0])
  overlap=min(len(ids),len(merged)-pos)
  if merged[pos:pos+overlap]!=ids[:overlap]:return []
  if len(ids)>overlap:merged.extend(ids[overlap:])
  if len(set(merged))!=len(merged):return []
 def keyday(k):
  return date(int(k[:4]),int(k[4:6]),int(k[6:8])).isoformat()
 try:days=[keyday(k) for k in merged]
 except (ValueError,TypeError):return []
 if days!=sorted(days,reverse=True):return []
 verified={}
 invalid=set()
 for row in rows:
  try:
   v=review_db_payload(row)
   key=v['review_id']
   if key in verified or keyday(key)!=v['created_at_text']:invalid.add(key)
   else:verified[key]=v['created_at_text']
  except (PilotError,ValueError,TypeError,KeyError):
   if isinstance(row,dict):invalid.add(row.get('review_id'))
 groups={}
 for key,day in zip(merged,days):groups.setdefault(day,[]).append(key)
 # The oldest visible day may be truncated; a following older day is
 # required as a boundary. The RPC additionally checks exact DB coverage.
 return [{'day':day,'ids':ids} for day,ids in groups.items() if day!=days[-1] and all(verified.get(k)==day and k not in invalid for k in ids)]

async def save_review_portal_order(db_page,days):
 if not days:return {'saved':0,'skipped':0}
 result={'saved':0,'skipped':len(days),'code':'REVIEW_ORDER_SAVE_UNVERIFIED'}
 try:
  value=await db_page.evaluate("""async days=>{
const db=window.__ksRealtimeClient;
if(!db)return null;
const {data,error}=await db.rpc('ks_save_review_portal_order_v1',{p_platform:'baemin',p_days:days});
if(error||!data)return null;
if(data.saved)window.ksReviewPage57?.expire();
return data;
}""",days)
  if isinstance(value,dict) and all(type(value.get(k)) is int and value[k]>=0 for k in ('saved','skipped')) and value['saved']+value['skipped']==len(days):
   result={'saved':value['saved'],'skipped':value['skipped']}
 except Exception:
  pass
 log('REVIEW_PORTAL_ORDER','baemin.reviews',result)
 return result

async def review_order_filter_evidence(page):
 return await page.evaluate(r"""() => {
const vis=e=>!!e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
const kind=e=>{const t=(e.innerText||'').replace(/\s+/g,'');if(/^전체(?:리뷰)?(?:\(?[\d,]+(?:개|건)?\)?)?$/.test(t))return 'all';if(/^(?:미답변|답변완료|답변|차단|신고|숨김|삭제|블라인드)(?:리뷰)?(?:\(?[\d,]+(?:개|건)?\)?)?$/.test(t))return 'other';return ''};
const leaves=Array.from(document.querySelectorAll('body *')).filter(e=>vis(e)&&kind(e)&&!Array.from(e.children).some(c=>vis(c)&&kind(c)));
const groups=[];
for(const leaf of leaves.filter(e=>kind(e)==='all')){
let a=leaf;
for(let i=0;i<6&&a.parentElement;i++,a=a.parentElement){
const peers=Array.from(a.parentElement.children).filter(e=>vis(e)&&kind(e));
if(peers.length<2||peers.length>5||peers.filter(e=>kind(e)==='all').length!==1)continue;
const box=a.getBoundingClientRect();
if(!peers.every(e=>Math.abs(e.getBoundingClientRect().y-box.y)<20))continue;
const nodes=e=>[e,...Array.from(e.querySelectorAll('*')).filter(vis).slice(0,30)];
const selected=e=>nodes(e).some(n=>['aria-selected','aria-pressed','aria-checked'].some(k=>n.getAttribute(k)==='true')||n.getAttribute('data-state')==='active'||n.matches('input:checked')||/(?:^|[\s_-])(?:active|selected|current)(?:$|[\s_-])/i.test(typeof n.className==='string'?n.className:''));
const opaque=c=>!/transparent|rgba\(0,\s*0,\s*0,\s*0\)/.test(c);
const underline=e=>nodes(e).some(n=>{const s=getComputedStyle(n);if(n.getBoundingClientRect().width<box.width*.5)return false;
if(parseFloat(s.borderBottomWidth)>=1&&s.borderBottomStyle!=='none'&&opaque(s.borderBottomColor))return true;
return ['::before','::after'].some(k=>{const t=getComputedStyle(n,k);return !['none','normal'].includes(t.content)&&parseFloat(t.height)>=1&&parseFloat(t.height)<=5&&parseFloat(t.width)>=box.width*.5&&parseFloat(t.bottom)<=3&&opaque(t.backgroundColor)});
});
const report=peers.map(e=>({kind:kind(e),selected:selected(e),underline:underline(e)}));
const explicit=report.filter(x=>x.selected),lines=report.filter(x=>x.underline);
groups.push({ok:explicit.length===1?explicit[0].kind==='all':explicit.length===0&&lines.length===1&&lines[0].kind==='all',peers:report});
}
}
return {ok:groups.some(x=>x.ok),groups:groups.slice(0,6),all_labels:leaves.filter(e=>kind(e)==='all').length};
}""")

async def review_sync_recent(page,db_page,initial,checked):
 from datetime import datetime,timezone,timedelta
 today=datetime.now(timezone(timedelta(hours=9))).date()
 cutoff=today-timedelta(days=2)
 key=cutoff.strftime('%Y%m%d')
 await checked()

 proof=await review_order_filter_evidence(page)
 log('REVIEW_SYNC_FILTER_EVIDENCE','baemin.reviews',proof)
 if not proof['ok']:
  await page.screenshot(path=str(BASE/'v3-review-sync-latest.png'),full_page=False,timeout=8000)
  raise PilotError('REVIEW_SYNC_ALL_FILTER_UNVERIFIED')
 initial=await review_card_evidence(page)
 seeds=await db_page.evaluate("""async (key)=>{
const db=window.__ksRealtimeClient;
const {data:a,error:e}=await db.auth.getUser();
const uid=a?.user?.id;
const {data:o,error:x}=await db.rpc('store_owner_id');
if(e||x||!uid||o!==uid)return null;
const q=()=>db.from('store_baemin_reviews').select('review_id').eq('user_id',uid);
const [older,recent]=await Promise.all([q().lt('review_id',key).order('review_id',{ascending:false}).limit(100),q().gte('review_id',key).limit(301)]);
if(older.error||recent.error||recent.data.length>300)return null;
return {older:older.data.map(r=>r.review_id),recent:recent.data.map(r=>r.review_id)};
}""",key)
 if not seeds or not seeds['older']:raise PilotError('REVIEW_SYNC_BOUNDARY_UNVERIFIED')
 order_trace=[]
 rows,found,scrolls,anchor=await review_increment(page,initial,seeds['older'],checked,order_trace=order_trace)
 if not found or not anchor or len(rows)>299:raise PilotError('REVIEW_SYNC_BOUNDARY_UNVERIFIED')
 recent=[]
 for r in rows:
  if r['review_id'][:8]<key:continue
  try:v=review_db_payload(r)
  except PilotError:
   log('REVIEW_SYNC_CARD_UNVERIFIED','baemin.reviews',{'review_id':r['review_id'],'rated':bool(r.get('rating')),'unanswered':r.get('unanswered'),'structured':bool(r.get('structured'))})
   (BASE/'v3-review-sync-card-local.json').write_text(json.dumps(r,ensure_ascii=False),encoding='utf-8')
   raise
  if not cutoff.isoformat()<=v['created_at_text']<=today.isoformat() or r['review_id'][:8]!=v['created_at_text'].replace('-',''):raise PilotError('REVIEW_SYNC_DATE_UNVERIFIED')
  recent.append(r)
 absent=len(set(seeds['recent'])-{r['review_id'] for r in recent})
 if absent:raise PilotError('REVIEW_SYNC_COVERAGE_UNVERIFIED',{'missing_existing':absent,'observed':len(recent)})
 await checked()
 if not (await review_order_filter_evidence(page))['ok']:raise PilotError('REVIEW_SYNC_FILTER_CHANGED')
 try:result=await review_db_store(db_page,recent,recent,[anchor],sync=True)
 except PilotError:
  (BASE/'v3-review-sync-mapping-local.json').write_text(json.dumps([(r['review_id'],r['structured']['reply_original']) for r in recent if r['structured']['answered']][:10],ensure_ascii=False),encoding='utf-8')
  raise
 order_days=review_portal_order_days(recent,order_trace)
 order_result=await save_review_portal_order(db_page,order_days)
 return {'checked':len(recent),'new':result['verified_new'],'changed':result.get('changed',0),'scrolls':scrolls,'db_write':result['db_write'],'order_result':order_result}


async def scan_baemin(engine,cfg,urls,target,single_store_confirmed=False):
 import re
 from urllib.parse import urlsplit
 targets=('baemin.reviews','baemin.ads') if target=='baemin.watch' else ('baemin.ads','baemin.reviews') if target=='baemin.scan' else (target,)
 restricted=False
 def observe(response):
  nonlocal restricted
  if origin(response.url)==ORIGINS['baemin'] and response.status in (403,429):restricted=True
 import time
 interval=600
 cycles=2 if target=='baemin.watch' else 1
 live=target in ('baemin.reviews','baemin.watch') and os.environ.get('KEUNSON_V3_REVIEW_WATCH')=='1'
 db_enabled=target=='baemin.reviews' or (target=='baemin.watch' and live)
 ad_write=os.environ.get('KEUNSON_V3_AD_WRITE')=='1'
 stop_path=__import__('pathlib').Path(os.environ['KEUNSON_V3_STOP_FILE']) if live else None
 def stopping():return bool(stop_path and stop_path.exists())
 db_page=None
 cycle=0
 next_sync=0
 next_readback=0
 next_reply_poll=0
 next_bid_poll=0
 bid_enabled=live and ad_write and os.environ.get('KEUNSON_V3_BID_WRITE')=='1'
 bid_report_cache=None
 async def bid_poll():
  nonlocal bid_report_cache
  from datetime import datetime,timezone
  from core import bid_tab_needed
  async def report(state,code):
   nonlocal bid_report_cache
   now=time.monotonic()
   if bid_report_cache and bid_report_cache[:2]==(state,code) and now-bid_report_cache[2]<600:return
   await report_v3_status(engine,'baemin.bid',state,code)
   bid_report_cache=(state,code,now)
  if restricted:raise PilotError('PORTAL_RESTRICTED')
  if stopping():return
  # Poll the owner-saved schedule without opening any merchant tab.
  try:
   row=await ops.bid_schedule(db_page)
   due=ops.bid_due(row['schedule'],row['revision'],datetime.now(timezone.utc))
   campaign=str(cfg['baemin']['campaign_id'])
   statefile=BASE/('bid-state-'+str(cfg['baemin']['shop_id'])+'-'+campaign+'.json')
   prior=json.loads(statefile.read_text(encoding='utf-8')) if statefile.exists() else None
  except Exception as e:
   code=str(e) if isinstance(e,PilotError) else type(e).__name__
   await report('error','BID_SCHEDULE_CHECK:'+code)
   return
  if prior is not None and (not isinstance(prior,dict) or prior.get('owner')!=row['uid']):
   await report('error','BID_STATE_OWNER_UNVERIFIED');return
  if not bid_tab_needed(prior,due):
   if due is None:
    await report('ok' if row['schedule'] is not None else 'stopped','BID_WAIT_NEXT_SLOT' if row['schedule'] is not None else 'BID_NO_SCHEDULE')
   else:
    code=prior.get('code','BID_RESULT_UNCERTAIN')
    await report('ok' if code in ('BID_APPLIED_VERIFIED','BID_ALREADY_MATCHED') else 'error',code)
   return
  # Open a separate, temporary bid tab in the existing authenticated context.
  key='baemin.bid'
  try:
   ap=await engine.page(key,urls['baemin.ads'])
   ap.on('response',observe)
   async def checked():
    if restricted:raise PilotError('PORTAL_RESTRICTED')
    if stopping():raise PilotError('WATCH_STOPPING')
    if urlsplit(ap.url).path.rstrip('/')!=urlsplit(urls['baemin.ads']).path.rstrip('/'):raise PilotError('WRONG_SCREEN')
    return await guard(ap,ORIGINS['baemin'],engine.responses.get(key))
   async def refresh():
    await checked()
    r=await ap.reload(wait_until='domcontentloaded',timeout=25000)
    engine.responses[key]=r.status if r else None
   async def save_observation(panel):
    r=await ad_db_bridge(engine,cfg,panel,__import__('core').utc(),True)
    if not r.get('db_write'):raise PilotError('BID_AD_DB_UNVERIFIED')
    await report_v3_status(engine,'baemin.ads','ok','AD_DB_VERIFIED')
   await ops.bid_tick(ap,db_page,cfg,checked,refresh,save_observation,report,stopping)
  except PilotError as e:
   if str(e) in ops.BID_RESTRICTED:raise
   await report('error','BID_TAB_ERROR:'+str(e))
  except Exception as e:
   await report('error','BID_TAB_ERROR:'+type(e).__name__)
  finally:
   ap=engine.pages.pop(key,None)
   engine.responses.pop(key,None)
   if ap is not None and not ap.is_closed():
    try:await ap.close()
    except Exception:pass
 def review_screen_checks(rp):
  # Bind the verified store to this document; scrolling need not repeat a
  # brittle header text check, but origin, path and restriction checks remain.
  verified_document=None
  async def route_checked():
   if restricted:raise PilotError('PORTAL_RESTRICTED')
   if stopping():raise PilotError('WATCH_STOPPING')
   if rp is None or rp.is_closed():raise PilotError('REVIEW_PAGE_UNAVAILABLE')
   body=await guard(rp,ORIGINS['baemin'],engine.responses.get('baemin.reviews'))
   expected='/shops/'+str(cfg['baemin']['shop_id'])+'/reviews'
   if urlsplit(rp.url).path.rstrip('/')!=expected or urlsplit(urls['baemin.reviews']).path.rstrip('/')!=expected:raise PilotError('WRONG_SCREEN')
   return body
  async def checked():
   await route_checked()
   if verified_document is None or await rp.evaluate("()=>performance.timeOrigin")!=verified_document:raise PilotError('STORE_UNVERIFIED')
  async def settle_dialogs(allow_refresh=False):
   # A short-lived UI element is not itself a portal restriction. Reuse the
   # existing review notice diagnostics and normal close procedure.
   if not await rp.locator(REVIEW_DIALOG_SELECTOR).count():return
   deadline_notice=time.monotonic()+3
   while time.monotonic()<deadline_notice:
    await route_checked()
    if not await rp.locator(REVIEW_DIALOG_SELECTOR).count():return
    await asyncio.sleep(.5)
   details=await review_dialog_info(rp)
   log('REVIEW_DIALOG_DETECTED','baemin.reviews',{'dialogs':details,'phase':'before_refresh' if allow_refresh else 'ready','db_write':False})
   sensitive={'로그인','인증','접근제한','동의','약관'}
   if any(sensitive.intersection(d['labels']) for d in details):raise PilotError('PORTAL_REVIEW_REQUIRED')
   if allow_refresh:
    # Normal reload is the first step of synchronization. Do not reject an
    # ordinary transient dialog before that reload.
    return
   for _ in range(4):
    method=await dismiss_review_notice(rp,route_checked)
    if not method:break
    await asyncio.sleep(.8)
    await route_checked()
    remaining=await rp.locator(REVIEW_DIALOG_SELECTOR).count()
    log('REVIEW_DIALOG_CLOSE_ATTEMPT','baemin.reviews',{'method':method,'remaining':remaining,'db_write':False})
    if not remaining:return
   try:await rp.screenshot(path=str(BASE/'v3-review-dialog-latest.png'),timeout=5000)
   except Exception:pass
   raise PilotError('REVIEW_DIALOG_NEEDS_INSPECTION',{'dialogs':details})
  async def prepare():
   nonlocal verified_document
   verified_document=None
   await route_checked()
   await settle_dialogs(allow_refresh=True)
   response=await rp.reload(wait_until='domcontentloaded',timeout=25000)
   engine.responses['baemin.reviews']=response.status if response else None
   deadline_ready=time.monotonic()+30
   stable_ids=None
   while True:
    body=await route_checked()
    if await rp.locator(REVIEW_DIALOG_SELECTOR).count():
     await settle_dialogs()
     stable_ids=None
     continue
    if ''.join(cfg['baemin']['store_name'].split()) in ''.join(body.split()):
     data=await review_card_evidence(rp)
     ids=tuple(data['ordered_ids'])
     if ids and ids==stable_ids:
      verified_document=await rp.evaluate("()=>performance.timeOrigin")
      await checked()
      log('REPLY_SCREEN_PREPARED','baemin.reviews',{'store_verified':True,'route_verified':True})
      return
     stable_ids=ids
    if time.monotonic()>=deadline_ready:raise PilotError('STORE_UNVERIFIED')
    await asyncio.sleep(.5)
  return prepare,checked,settle_dialogs
 async def run_review_sync(rp,trigger,records=None):
  nonlocal next_sync
  from datetime import datetime,timezone,timedelta
  prepare,checked,settle_dialogs=review_screen_checks(rp)
  async def sync_checked():
   await checked()
   if await rp.locator(REVIEW_DIALOG_SELECTOR).count():await settle_dialogs()
  try:
   # Both scheduled and post-registration sync always refresh here, once.
   log('REVIEW_SYNC_STARTED','baemin.reviews',{'trigger':trigger,'targets':len(records or [])})
   await prepare()
   await sync_checked()
   if trigger in ('reply','recovery'):
    # One fresh document; verify only approved target IDs, independently.
    wanted=len(records or [])
    verified=await ops.readback_reply_targets(rp,db_page,records or [],sync_checked,review_card_evidence,stopping,resolve_uncertain=trigger=='recovery')
    code='REVIEW_SYNC_VERIFIED' if verified==wanted else 'REPLY_READBACK_PARTIAL'
    log(code,'baemin.reviews',{'trigger':trigger,'targets':wanted,'verified':verified})
    await report_v3_status(engine,'baemin.review_sync','ok' if verified==wanted else 'partial',code,verified,0,verified)
    return {'checked':verified,'new':0,'changed':verified,'scrolls':0,'db_write':bool(verified)}
   sync_result=await review_sync_recent(rp,db_page,None,sync_checked)
   cutoff=(datetime.now(timezone(timedelta(hours=9))).date()-timedelta(days=2)).strftime('%Y%m%d')
   older=[r for r in (records or []) if r['key'][:8]<cutoff]
   older_verified=0
   for record in sorted(older,key=lambda r:r['key'],reverse=True):
    try:
     if await ops.verify_older_reply(rp,db_page,record,sync_checked,review_card_evidence):older_verified+=1
    except PilotError as e:
     if str(e) in ops.BLOCKED:raise
     log('REPLY_OLDER_SYNC_UNVERIFIED','baemin.reviews',{'code':str(e)})
    except Exception as e:log('REPLY_OLDER_SYNC_UNVERIFIED','baemin.reviews',{'code':type(e).__name__})
   next_sync=time.monotonic()+10800
   log('REVIEW_SYNC_VERIFIED','baemin.reviews',{**sync_result,'trigger':trigger,'older_targets':len(older),'older_verified':older_verified})
   await report_v3_status(engine,'baemin.review_sync','ok','REVIEW_SYNC_VERIFIED',sync_result['checked']+older_verified,sync_result['new'],sync_result['changed'])
   return sync_result
  except Exception as e:
   code=str(e) if isinstance(e,PilotError) else type(e).__name__
   if trigger=='scheduled':next_sync=time.monotonic()+600
   log('REVIEW_SYNC_PARTIAL','baemin.reviews',{'reason':code,'trigger':trigger})
   await report_v3_status(engine,'baemin.review_sync','partial',code)
   raise
 # Daily settlement scheduling shares the existing browser and pilot lock.
 # This is a candidate change; validate against the store PC before release.
 from datetime import datetime, timezone, timedelta
 kst=timezone(timedelta(hours=9))
 settlement_poll_at=0
 settlement_state_path=BASE/'settlement-schedule-v1.json'
 async def settlement_tick():
  nonlocal settlement_poll_at
  if not (live and target=='baemin.watch' and db_enabled and ad_write and db_page) or stopping():return
  if time.monotonic()<settlement_poll_at:return
  settlement_poll_at=time.monotonic()+60
  now=datetime.now(kst)
  day=__import__('core').scheduled_settlement_day(now)
  if day is None:return
  key=str(cfg['baemin']['shop_id'])+':'+day
  try:
   ledger=json.loads(settlement_state_path.read_text(encoding='utf-8')) if settlement_state_path.exists() else {}
   if not isinstance(ledger,dict):raise ValueError('invalid ledger')
   prior=ledger.get(key,{})
   if prior.get('state') in ('verified','blocked','review'):return
   if prior.get('attempted_at') and now<datetime.fromisoformat(prior['attempted_at'])+timedelta(hours=1):return
   if restricted:return
   # Save intent before accessing the portal: a restart cannot create a rapid retry.
   def save(state,code):
    ledger[key]={'state':state,'code':code,'attempted_at':datetime.now(kst).isoformat()}
    # Retain only the recent entries for this installation.
    if len(ledger)>35:
     for old_key in sorted(ledger,key=lambda k:ledger[k].get('attempted_at',''))[:-35]:del ledger[old_key]
    tmp=settlement_state_path.with_suffix('.tmp')
    tmp.write_text(json.dumps(ledger,ensure_ascii=False),encoding='utf-8')
    os.replace(tmp,settlement_state_path)
   save('running','STARTED')
  except Exception as e:
   log('SETTLEMENT_SCHEDULE_STATE_ERROR','baemin.settlement',{'day':day,'code':type(e).__name__})
   return
  state='error';code='UNEXPECTED_ERROR';count=None
  try:
   log('DAILY_SETTLEMENT_STARTED','baemin.settlement',{'day':day})
   await report_v3_status(engine,'baemin.settlement','running','DAILY_SETTLEMENT_STARTED')
   result=await auto_yesterday(engine,cfg,day,single_store_confirmed)
   code=str(result.get('code') or result.get('state') or 'UNVERIFIED')
   if code=='DB_VERIFIED':
    state='verified';count=result.get('count')
   elif code in ('ZERO_ORDERS_REVIEW','IMPORT_REVIEW_REQUIRED','EXISTING_PREVIEW','DB_READ_ERROR','DB_VERIFY_UNCONFIRMED'):
    state='review'
  except PilotError as e:
   code=str(e)
   if code in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED','MANAGEMENT_LOGIN_REQUIRED','STORE_UNVERIFIED','SINGLE_STORE_CONFIRM_REQUIRED','STORE_SESSION_CONFIRM_REQUIRED'):
    state='blocked'
  except Exception as e:
   code=type(e).__name__
  finally:
   # Only close the order-history tab created for this task.
   page=engine.pages.pop('baemin.settlement',None)
   engine.responses.pop('baemin.settlement',None)
   if page is not None and not page.is_closed():
    try:await page.close()
    except Exception:pass
  if code in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED','MANAGEMENT_LOGIN_REQUIRED'):
   state='blocked'
  try:save(state,code)
  except Exception as e:log('SETTLEMENT_SCHEDULE_STATE_ERROR','baemin.settlement',{'day':day,'code':type(e).__name__})
  log('DAILY_SETTLEMENT_RESULT','baemin.settlement',{'day':day,'state':state,'code':code,'count':count})
  await report_v3_status(engine,'baemin.settlement','ok' if state=='verified' else 'error',code,count)
  if code in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):
   raise PilotError(code)
 if live and ops is None:raise PilotError('V3_REVIEW_OPS_REQUIRED')
 if live:log('REVIEW_WATCH_STARTED',target,{'interval_seconds':interval,'reuse_tabs':True,'db_write_enabled':True,'modules':list(targets),'ad_db_write_enabled':ad_write})
 while (live or cycle<cycles) and not stopping():
  cycle+=1
  started=time.monotonic()
  results=[]
  cycle_db_write=False
  for module in targets:
   if stopping():break
   try:
    if restricted:raise PilotError('PORTAL_RESTRICTED')
    page=engine.pages.get(module)
    if page is not None and not page.is_closed():
     if origin(page.url)!=ORIGINS['baemin'] or urlsplit(page.url).path.rstrip('/')!=urlsplit(urls[module]).path.rstrip('/'):
      raise PilotError('WRONG_SCREEN',{'module':module})
     await guard(page,ORIGINS['baemin'])
     if restricted:raise PilotError('PORTAL_RESTRICTED')
     log('BAEMIN_TAB_REFRESH',module,{'cycle':cycle,'db_write':False})
     response=await page.reload(wait_until='domcontentloaded',timeout=25000)
     engine.responses[module]=response.status if response else None
    else:
     log('BAEMIN_SCREEN_OPENING',module,{'cycle':cycle,'db_write':False})
     page=await engine.page(module,urls[module])
     page.on('response',observe)
    deadline=asyncio.get_running_loop().time()+35
    review_data=None
    if module=='baemin.reviews' and db_enabled:
     db_page,known_reviews=await review_db_seed(engine)
    else:
     known_reviews=review_checkpoint(cfg['baemin']['shop_id']) if module=='baemin.reviews' else []
    stable_ids=None
    ad_ready_since=None
    dialog_since=None
    notice_dismissed=0
    while True:
     if restricted:raise PilotError('PORTAL_RESTRICTED')
     body=await guard(page,ORIGINS['baemin'],engine.responses.get(module))
     from core import screen_state
     expected_path=urlsplit(urls[module]).path.rstrip('/')
     path_ok=(origin(page.url)==ORIGINS['baemin'] and urlsplit(page.url).path.rstrip('/')==expected_path)
     shop_prefix='/shops/'+str(cfg['baemin']['shop_id'])+'/'
     route_ok=path_ok and expected_path.startswith(shop_prefix)
     dialogs=await page.locator('[role=dialog]:visible, [role=alertdialog]:visible, dialog[open]:visible, [aria-modal=true]:visible').count()
     store_name_visible=''.join(cfg['baemin']['store_name'].split()) in ''.join(body.split())
     state=screen_state(module,body,[True]*min(dialogs,100),path_ok,route_ok)
     state['store_visible']=store_name_visible
     state['shop_route_verified']=route_ok
     if route_ok and dialogs:
      now=asyncio.get_running_loop().time()
      if dialog_since is None:dialog_since=now
      if now-dialog_since<3:
       await asyncio.sleep(0.5)
       continue
      details=await review_dialog_info(page)
      log('REVIEW_DIALOG_DETECTED',module,{'dialog_count':dialogs,'dialogs':details,'db_write':False})
      async def check_notice():
       if restricted:raise PilotError('PORTAL_RESTRICTED')
       await guard(page,ORIGINS['baemin'],engine.responses.get(module))
      method=await dismiss_review_notice(page,check_notice) if notice_dismissed<4 and now<deadline else None
      if method:
       notice_dismissed+=1
       await asyncio.sleep(0.8)
       remaining=await page.locator(REVIEW_DIALOG_SELECTOR).count()
       log('REVIEW_DIALOG_CLOSE_ATTEMPT',module,{'method':method,'attempt':notice_dismissed,'remaining':remaining,'db_write':False})
       if remaining==0:
        log('REVIEW_NOTICE_DISMISSED',module,{'db_write':False})
       dialog_since=None
       continue
      screenshot=BASE/'v3-review-dialog-latest.png'
      saved=False
      try:
       await page.screenshot(path=str(screenshot),timeout=5000)
       saved=True
      except Exception:
       pass
      raise PilotError('REVIEW_DIALOG_NEEDS_INSPECTION',{'dialogs':details,'local_screenshot_saved':saved,'db_write':False})
     dialog_since=None
     if module=='baemin.reviews' and route_ok and not dialogs:
      review_data=await review_card_evidence(page)
      keys=tuple(sorted(r['review_id'] for r in review_data['cards']))
      prefix,matched=review_prefix(review_data,known_reviews)
      rated_ids={r['review_id'] for r in review_data['cards'] if r['rating'] is not None}
      ready=(bool(review_data['ordered_ids']) and set(prefix)<=rated_ids) or (review_data['explicit_empty'] and not review_data['review_ids_visible'] and store_name_visible and not known_reviews)
      keys=tuple(review_data['ordered_ids'])
      if ready and stable_ids==keys:break
      stable_ids=keys if ready else None
      if asyncio.get_running_loop().time()>=deadline:
       break
     elif module=='baemin.ads' and state['state']=='READ_LABELS_PRESENT':
      now=asyncio.get_running_loop().time()
      if ad_ready_since is None:ad_ready_since=now
      if now-ad_ready_since>=5 or now>=deadline:break
     if state['state'] in ('WRONG_SCREEN','DIALOG_REVIEW_REQUIRED') or asyncio.get_running_loop().time()>=deadline:
      raise PilotError(state['state'],{'module':module,'path_matches':state['path_matches'],'store_visible':state['store_visible'],'shop_route_verified':state.get('shop_route_verified',False),'labels':{k:v for k,v in screen_evidence(body).items() if k in ('campaign_heading','ad_cost_label','cpc_label','budget_label','spend_label','review_marker')}})
     await asyncio.sleep(0.5)
    if restricted:raise PilotError('PORTAL_RESTRICTED')
    evidence=screen_evidence(body)
    result={'screen_state':state['state'],'store_verified':state['store_visible'],'shop_route_verified':state['shop_route_verified'],'identity_basis':'STORE_NAME_AND_ROUTE' if state['store_visible'] else 'CONFIGURED_SHOP_ROUTE_READ_ONLY','path_verified':state['path_matches'],'db_write':False,'reply_sent':False,'coverage_verified':False}
    import hashlib
    import tempfile
    snapshot={'module':module,'captured_at':__import__('datetime').datetime.now(__import__('datetime').timezone.utc).isoformat(),'text':body[:200000]}
    if review_data is not None:snapshot['review_cards']=review_data['cards']
    dst=BASE/('v3-'+module.replace('.','-')+'-latest-local.json')
    with tempfile.NamedTemporaryFile(mode='w',encoding='utf-8',dir=BASE,delete=False) as tmp:
     json.dump(snapshot,tmp,ensure_ascii=False)
     name=tmp.name
    os.replace(name,dst)
    if module=='baemin.ads':
     result['amounts']=parse_amounts(body)
     result['campaign_heading']=evidence['campaign_heading']
     result['today_label_present']='오늘' in body
     result['month_label_present']='이번 달' in body or '이번달' in body
     lines=[x.strip() for x in body.splitlines() if x.strip()]
     def panel_money(label, signed=False):
      matches=[]
      key=re.sub(r'\s+','',label)
      for i,line in enumerate(lines):
       if re.sub(r'\s+','',line)!=key:continue
       if i+1>=len(lines):continue
       val=lines[i+1]
       m=re.fullmatch(r'\s*([-−–]?)\s*([\d,]+)\s*원(?:\s*\(\s*[\d.]+\s*%\s*\))?\s*',val)
       if m and (signed or not m.group(1)):
        matches.append((-1 if m.group(1) else 1)*int(m.group(2).replace(',','')))
      return matches[0] if len(matches)==1 else None
     budget=panel_money('예산')
     debit=panel_money('사용금액',True)
     remaining=panel_money('잔액 (잔액 비율)')
     if remaining is None:remaining=panel_money('잔액')
     bid=panel_money('클릭당 희망 광고금액')
     valid_budget=bool(evidence['campaign_heading'] and route_ok and budget is not None and budget>0 and debit is not None and debit<=0 and remaining is not None and remaining>=0 and budget+debit==remaining)
     from core import utc
     observed_at=utc()
     result['budget_panel']={'cpc':bid,'budget':budget,'signed_spend':debit,'cumulative_spend':abs(debit) if valid_budget else None,'remaining':remaining,'arithmetic_verified':valid_budget,'period_type':'month','vat_basis':'excluded'}
     result['budget_spend_verified']=valid_budget
     if not valid_budget or not bid:
      log('AD_BUDGET_UNVERIFIED',module,{'budget_panel':result['budget_panel'],'db_write':False})
      raise PilotError('AD_BUDGET_UNVERIFIED')
     result['amounts'].update({'monthly_budget':budget,'monthly_spend':abs(debit),'cpc':bid})
     log('AD_READ_PILOT',module,{'cycle':cycle,'budget_panel':result['budget_panel'],'budget_spend_verified':True,'db_write':False})
     if restricted:raise PilotError('PORTAL_RESTRICTED')
     db_result=await ad_db_bridge(engine,cfg,result['budget_panel'],observed_at,ad_write)
     cycle_db_write=cycle_db_write or db_result['db_write']
     result.update({'ad_db_write':db_result['db_write'],'db_write':db_result['db_write'],'ad_db_status':db_result['code']})
     if ad_write:await report_v3_status(engine,module,'ok' if db_result['db_write'] else 'partial',db_result['code'])
    else:
     if review_data is None:raise PilotError('REVIEW_LAYOUT_UNVERIFIED')
     cards=review_data['cards']
     dated=len(cards)
     rated=sum(r['rating'] is not None for r in cards)
     replies=sum(r['reply_marker'] for r in cards)
     result.update({'review_number_labels':review_data['review_number_labels'],'review_ids_visible':review_data['review_ids_visible'],'dated_cards':dated,'rated_cards':rated,'reply_marker_cards':replies,'date_text_count':review_data['dated_text_count'],'visible_controls':review_data['visible_controls'],'explicit_empty':review_data['explicit_empty'],'local_snapshot':True})
     result['rating_sources']={source:sum(r['rating_source']==source for r in cards) for source in ('SEMANTIC_LABEL','STAR_GROUP')}
     prefix,matched=review_prefix(review_data,known_reviews)
     rated_ids={r['review_id'] for r in cards if r['rating'] is not None}
     complete=bool(review_data['ordered_ids']) and set(prefix)<=rated_ids
     if not complete and not (review_data['explicit_empty'] and not review_data['review_ids_visible'] and state['store_visible']):
      try:
       await page.screenshot(path=str(BASE/'v3-review-rating-latest.png'),full_page=True,timeout=8000)
       result['local_screenshot_saved']=True
      except Exception:result['local_screenshot_saved']=False
      log('REVIEW_DATA_PARTIAL' if dated else 'REVIEW_DATA_NOT_FOUND',module,result)
      raise PilotError('REVIEW_CARD_FIELDS_UNVERIFIED',{'identified_cards':dated,'rated_cards':rated,'db_write':False})
     async def check_review_scroll():
      if restricted:raise PilotError('PORTAL_RESTRICTED')
      await guard(page,ORIGINS['baemin'],engine.responses.get(module))
      if origin(page.url)!=ORIGINS['baemin'] or urlsplit(page.url).path.rstrip('/')!=urlsplit(urls[module]).path.rstrip('/'):
       raise PilotError('WRONG_SCREEN')
      if await page.locator(REVIEW_DIALOG_SELECTOR).count():raise PilotError('REVIEW_DIALOG_NEEDS_INSPECTION')
     await check_review_scroll()
     new_rows,anchor_found,scroll_count,anchor_id=await review_increment(page,review_data,known_reviews,check_review_scroll)
     await check_review_scroll()
     if db_enabled:
      if restricted:raise PilotError('PORTAL_RESTRICTED')
      if not state['store_visible']:raise PilotError('STORE_UNVERIFIED')
      if not anchor_found:raise PilotError('REVIEW_PREVIOUS_ID_NOT_FOUND')
      result['structured_cards']=sum(bool(r.get('structured')) for r in cards)
      db_result=await review_db_store(db_page,new_rows,cards,[anchor_id])
      # Reuse the already-read first page; no new portal request/scroll.
      # Leave order untouched on partial coverage, other filters, or DB errors.
      if scroll_count==0:
       order_days=review_portal_order_days(cards,[review_data])
       if order_days:
        await check_review_scroll()
        try:order_filter_ok=(await review_order_filter_evidence(page)).get('ok') is True
        except Exception:order_filter_ok=False
        if order_filter_ok:result['order_result']=await save_review_portal_order(db_page,order_days)
      cycle_db_write=cycle_db_write or db_result['db_write']
      result.update({'db_write':db_result['db_write'],'db_verified':True,'db_verified_new':db_result['verified_new'],'db_structured_matches':db_result['structured_matches'],'db_structured_mismatches':db_result['structured_mismatches']})
     checkpoint_count=stage_review_increment(cfg['baemin']['shop_id'],new_rows,known_reviews,anchor_found,not known_reviews)
     result.update({'new_cards':len(new_rows),'previous_id_found':anchor_found,'initial_local_baseline':not known_reviews,'scroll_count':scroll_count,'checkpoint_count':checkpoint_count,'checkpoint_scope':'DB_VERIFIED' if db_enabled else 'LOCAL_TEST_ONLY','unanswered_new_cards':sum(r.get('unanswered',False) for r in new_rows)})
     log('REVIEW_LOCAL_CARD_READ',module,result)
     if db_enabled:
      await report_v3_status(engine,module,'ok','REVIEW_DB_VERIFIED',len(cards),db_result['verified_new'])
     recovered_now=False
     # Full sync takes priority when due, even with unresolved jobs.
     if live and db_enabled and time.monotonic()>=next_readback and time.monotonic()<next_sync:
      next_readback=time.monotonic()+600
      try:
       unresolved=await ops.pending_readback(db_page)
       if unresolved:
        recovered_now=True
        rr=await run_review_sync(page,'recovery',unresolved)
        cycle_db_write=cycle_db_write or rr['db_write']
      except PilotError as e:
       if str(e) in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise
       log('REPLY_READBACK_RECOVERY_ERROR','baemin.reviews',{'code':str(e)})
      except Exception as e:
       log('REPLY_READBACK_RECOVERY_ERROR','baemin.reviews',{'code':type(e).__name__})
     if live and db_enabled and not recovered_now and time.monotonic()>=next_sync:
      next_sync=time.monotonic()+600
      try:
       sync_result=await run_review_sync(page,'scheduled')
       cycle_db_write=cycle_db_write or sync_result['db_write']
      except PilotError as e:
       if str(e) in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise
      except Exception:pass
    if restricted:raise PilotError('PORTAL_RESTRICTED')
    result['open_tabs']=len(engine.ctx.pages)
    result['cycle']=cycle
    log('BAEMIN_SCREEN_READ',module,result)
    results.append(module)
   except PilotError as e:
    if live:await report_v3_status(engine,module,'error',str(e))
    retryable={'REVIEW_DB_READ_ERROR','REVIEW_DB_INSERT_ERROR','REVIEW_DB_VERIFY_ERROR','REVIEW_CARD_FIELDS_UNVERIFIED','REVIEW_STRUCTURED_FIELDS_UNVERIFIED','REVIEW_DB_MAPPING_UNVERIFIED','REVIEW_REPLY_MAPPING_UNVERIFIED','REVIEW_PREVIOUS_ID_NOT_FOUND','REVIEW_SCROLL_TARGET_UNVERIFIED','REVIEW_SCROLL_CONTINUITY_UNVERIFIED','LAYOUT_OR_LOADING_UNVERIFIED','AD_BUDGET_UNVERIFIED','AD_DB_READ_ERROR','AD_DB_INSERT_ERROR','AD_DB_VERIFY_ERROR'}
    if not live or str(e) not in retryable:raise
    log('COLLECTION_MODULE_FAILED',module,{'cycle':cycle,'reason':str(e),'next_regular_cycle':True})
   except Exception as e:
    if live:await report_v3_status(engine,module,'error',type(e).__name__)
    if not live or type(e).__name__!='TimeoutError':raise
    log('COLLECTION_MODULE_FAILED',module,{'cycle':cycle,'reason':'TIMEOUT','next_regular_cycle':True})
  log('BAEMIN_CYCLE_COMPLETE',target,{'cycle':cycle,'modules':results,'open_tabs':len(engine.ctx.pages),'elapsed_seconds':round(time.monotonic()-started,2),'db_write':cycle_db_write,'reply_sent':False})
  await settlement_tick()
  if (live or cycle<cycles) and not stopping():
   deadline=started+interval
   log('BAEMIN_TABS_IDLE',target,{'next_cycle':cycle+1,'interval_seconds':interval,'open_tabs':len(engine.ctx.pages),'db_write':False})
   while time.monotonic()<deadline and not stopping():
    if restricted:raise PilotError('PORTAL_RESTRICTED')
    if bid_enabled and db_page and ops and time.monotonic()>=next_bid_poll:
     next_bid_poll=time.monotonic()+60
     try:await bid_poll()
     except PilotError:raise
     except Exception as e:log('BID_POLL_ERROR','baemin.bid',{'code':type(e).__name__})
    await settlement_tick()
    if live and db_enabled and db_page and ops and time.monotonic()>=next_reply_poll:
     next_reply_poll=time.monotonic()+60
     rp=engine.pages.get('baemin.reviews')
     prepare_reply,reply_checked,settle_reply=review_screen_checks(rp)
     async def after_reply_sync(records):
      return await run_review_sync(rp,'reply',records)
     try:await ops.poll_reply(rp,db_page,reply_checked,review_card_evidence,stopping,after_reply=after_reply_sync,prepare_reply=prepare_reply,settle_reply=settle_reply)
     except PilotError:raise
     except Exception as e:log('V3_REPLY_POLL_ERROR','baemin.reviews',{'code':type(e).__name__})
    await asyncio.sleep(min(2,max(0,deadline-time.monotonic())))
 if live:
  for module in targets:await report_v3_status(engine,module,'stopped','WATCH_STOPPED')
  if bid_enabled:await report_v3_status(engine,'baemin.bid','stopped','WATCH_STOPPED')
  log('REVIEW_WATCH_STOPPED',target,{'cycles':cycle,'normal_stop':True})
 else:log('BAEMIN_READ_TEST_COMPLETE',target,{'modules':results,'cycles':cycles,'db_write':cycle_db_write,'reply_sent':False})

async def run(args):
 cfg=config();urls=routes(cfg);BASE.mkdir(parents=True,exist_ok=True)
 profile=BASE/'profiles'/args.mode
 if args.command=='auto' and (args.target not in ('baemin.settlement','baemin.ads','baemin.reviews','baemin.scan','baemin.watch') or args.mode!='chromium'):raise PilotError('AUTO_TARGET_UNSUPPORTED')
 if args.command=='login' and args.mode=='shell':raise PilotError('LOGIN_REQUIRES_FULL_BROWSER')
 if args.target!='management' and args.command=='probe':
  raise PilotError('PORTAL_AUTOMATION_REVIEW_REQUIRED', {'prior_headless_result':'PORTAL_RESTRICTED','db_write':False})
 if args.target!='management' and args.command=='login':
  raise PilotError('USE_MANUAL_INSPECT', {'db_write':False})
 if args.command=='inspect' and (args.target not in ('management','baemin.ads','baemin.reviews','yogiyo.reviews','baemin.settlement') or args.mode!='chromium'):
  raise PilotError('INSPECT_MANUAL_ONLY')
 lock=BASE/'pilot.lock'
 try: fd=os.open(lock,os.O_CREAT|os.O_EXCL|os.O_WRONLY);os.write(fd,str(os.getpid()).encode());os.close(fd)
 except FileExistsError: raise PilotError('PILOT_LOCKED') from None
 try:
  async with async_playwright() as pw:
   engine=Engine(pw,profile,args.mode,args.command in ('login','inspect','auto'))
   try:
    await engine.start()
    if args.command=='auto':
     if args.target!='baemin.settlement':
      await scan_baemin(engine,cfg,urls,args.target,args.single_store_confirmed);return
     day=settlement_day(args.date)
     result=await auto_yesterday(engine,cfg,day,args.single_store_confirmed)
     log(result['code'],args.target,result)
     if result['code']!='DB_VERIFIED':raise PilotError(result['code'])
     return
    if args.command=='inspect' and args.target=='management':
     await inspect_all(engine,cfg);return
    if args.command=='inspect' and args.target=='baemin.settlement':
     day=settlement_day(args.date)
     print('V3 전용 브라우저에서 직접 주문내역을 열고 '+day+' 권선점 주문 상세를 선택하세요.',flush=True)
     print(urls[args.target],flush=True)
     print('가게 필터에서 권선점만 선택했거나 등록된 음식배달 가게가 권선점 하나임을 확인한 뒤 c 입력.',flush=True)
     print('c: 매장 확인 / l: 주문 목록 / Enter: 열린 상세 1건 저장 / s: 진행 현황 / q: 종료.',flush=True)
     print('a: 첫 페이지부터 전체 수집 / r: 누락된 현재 페이지 보완 / u: 전체 검증 후 경영관리 저장',flush=True)
     print('u 39: 재시작 후 이미 검증된 39건을 경영관리에 저장 (배민 접속 불필요)',flush=True)
     session=None;ready=None
     while True:
      choice=(await asyncio.to_thread(input)).strip().lower()
      if choice=='q':return
      if choice=='s':
       log('LOCAL_PROGRESS',args.target,settlement_progress(cfg['baemin']['shop_id'],day));continue
      if choice=='u' or choice.startswith('u '):
       try:
        if choice.startswith('u '):
         count_text=choice[2:].strip()
         if not count_text.isdecimal():raise PilotError('EXPECTED_COUNT_REQUIRED')
         ready=recovered_ready(cfg['baemin']['shop_id'],day,int(count_text))
         log(ready['state'],args.target,ready)
        result=await upload_verified_batch(engine,cfg,day,ready)
        log(result['code'],args.target,result)
       except PilotError as e:
        log(str(e),args.target,e.details)
       except Exception as e:
        log('MANAGEMENT_UPLOAD_ERROR',args.target,{'type':type(e).__name__})
       continue
      if choice not in ('','l','c','a','r'):continue
      tabs=[tab for tab in engine.ctx.pages if not tab.is_closed() and origin(tab.url)==ORIGINS['baemin']]
      if len(tabs)!=1:
       log('MANUAL_TAB_NOT_UNIQUE',args.target,{'matching_tabs':len(tabs)});continue
      try:
       if choice=='r':
        ready=None
        ready=await asyncio.wait_for(resume_batch_page(tabs[0],cfg,day,session),timeout=60)
        log(ready['state'],args.target,ready);continue
       if choice=='a':
        ready=None
        ready=await asyncio.wait_for(collect_batch(tabs[0],cfg,day,session),timeout=300)
        log(ready['state'],args.target,ready);continue
       if choice=='c':
        ready=None
        session=await asyncio.wait_for(settlement_session(tabs[0],cfg),timeout=20)
        log('STORE_SESSION_CONFIRMED',args.target,{'basis':'OPERATOR_CONFIRMED_FILTER','db_write':False});continue
       reader=capture_confirmed_list if choice=='l' else capture_confirmed_detail
       result=await asyncio.wait_for(reader(tabs[0],cfg,day,session),timeout=20)
      except asyncio.TimeoutError:
       log('SETTLEMENT_READ_TIMEOUT',args.target,{'coverage_verified':False});continue
      except PilotError as e:
       if str(e) in ('PORTAL_RESTRICTED','PORTAL_REVIEW_REQUIRED','LOGIN_REQUIRED','ORIGIN_OR_AUTH_REQUIRED'):raise
       log(str(e),args.target,e.details);continue
      log(result['state'],args.target,result)
      log('LOCAL_PROGRESS',args.target,settlement_progress(cfg['baemin']['shop_id'],day))
     return
    if args.command=='inspect':
     p=engine.ctx.pages[0] if engine.ctx.pages else await engine.ctx.new_page()
     print('전용 브라우저에서 아래 주소를 직접 열고 화면을 확인한 뒤 Enter. 자동 접속/새로고침/클릭은 하지 않습니다.',flush=True)
     print(urls[args.target],flush=True)
     await asyncio.to_thread(input)
     platform=args.target.split('.')[0]
     candidates=[tab for tab in engine.ctx.pages if not tab.is_closed() and origin(tab.url)==ORIGINS[platform]]
     if len(candidates)!=1: raise PilotError('MANUAL_TAB_NOT_UNIQUE',{'matching_tabs':len(candidates)})
     p=candidates[0]
     text=await guard(p,ORIGINS[platform])
     result=screen_evidence(text)
     result['screen_state']=await manual_screen_state(p,args.target,urls[args.target],cfg['baemin']['store_name'])
     from urllib.parse import urlsplit
     result.update({'target_path_matches':urlsplit(p.url).path.rstrip('/')==urlsplit(urls[args.target]).path.rstrip('/'), 'store_name_visible': ''.join(cfg['baemin']['store_name'].split()) in ''.join(text.split()), 'db_write':False, 'manual_inspection':True, 'headless_verified':False})
     if args.target=='baemin.ads' and result['target_path_matches'] and result['campaign_heading'] and result['screen_state']['state']=='READ_LABELS_PRESENT':
      result['amounts']=parse_amounts(text)
      result['identity_verified']=result['store_name_visible']
     log('MANUAL_SCREEN_DIAGNOSTIC',args.target,result);return
    if args.command=='login':
     await engine.page(args.target,urls[args.target]);print('전용 브라우저에서 직접 로그인하세요. 비밀번호나 쿠키를 채팅에 보내지 마세요. 완료 후 이 창에서 Enter.',flush=True)
     await asyncio.to_thread(input)
     await guard(engine.pages[args.target],ORIGINS['management' if args.target=='management' else 'baemin'])
     log('LOGIN_WINDOW_CLOSED',args.target,{'verified_session':False});return
    if args.command=='probe' and args.target=='management':
     manager=PageManager(engine)
     try:
      async with manager.task('management', urls['management']) as p:
       await p.wait_for_load_state('load',timeout=20000)
       result=await management(p)
       try:
        result['coupang_saved_data']=await coupang_saved_data(p)
       except Exception as e:
        result['coupang_saved_data']={'code':'READ_ERROR','type':type(e).__name__,'db_write':False,'portal_requests':0}
      async with manager.task('management', urls['management']) as reused:
       result['page_reused']=reused is p
      result['page_manager']=manager.status()
      log('READ_VERIFIED' if all(v.startswith('READ_OK') for v in result['tables'].values()) else 'PILOT_READ_PARTIAL',args.target,result)
     finally:
      await manager.close()
     return
    if args.command=='probe':
     p=await engine.page(args.target,urls[args.target]);await p.wait_for_load_state('load',timeout=20000)
     result=await (management(p) if args.target=='management' else ads(p,cfg) if args.target=='baemin.ads' else reviews(p,cfg))
     code='READ_VERIFIED' if args.target=='management' and all(v.startswith('READ_OK') for v in result['tables'].values()) else 'PILOT_READ_PARTIAL' if not result.get('complete') else 'PILOT_READ_MATCHED'
     log(code,args.target,result)
   finally: await engine.close()
 finally: lock.unlink(missing_ok=True)

def main():
 p=argparse.ArgumentParser();p.add_argument('command',choices=['login','probe','status','inspect','auto']);p.add_argument('target',nargs='?',choices=['management','baemin.ads','baemin.reviews','yogiyo.reviews','baemin.settlement','baemin.scan','baemin.watch'],default='management');p.add_argument('--mode',choices=['chromium','shell'],default='chromium');p.add_argument('--allow-portal-read',action='store_true');p.add_argument('--date');p.add_argument('--single-store-confirmed',action='store_true');a=p.parse_args()
 if a.command=='status':
  from ad_rules import VERSION as ad_rules_version
  print(json.dumps({'version':VERSION,'ad_rules_version':ad_rules_version,'modules':MODULES,'settlement':'MANUAL_LOCAL_STAGING_PILOT'},ensure_ascii=False,indent=2));return
 try:asyncio.run(run(a))
 except PilotError as e:log(str(e),a.target,e.details);sys.exit(2)
 except Exception as e:log('ENGINE_OR_NETWORK_ERROR',a.target,{'type':type(e).__name__});sys.exit(3)

if __name__=='__main__':main()
