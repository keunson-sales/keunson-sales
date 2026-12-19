"""Read-only browser popup recovery. No consent, submission, or auth actions.
Candidate for integration into V3; run only during verified read phases.
"""
import asyncio
import re
import time
from dataclasses import dataclass

# The document text is not a whitelist: unseen notice copy is allowed.
# Sensitive flows are fail-closed even when an apparent close button exists.
SENSITIVE = re.compile(
    r'본인\s*인증|추가\s*인증|보안\s*인증|인증번호|비밀번호|로그인\s*(?:필요|만료|해|하|다시)|'
    r'(?:접근|접속|이용)\s*(?:제한|차단)|비정상\s*(?:동작|접근)|과도한\s*요청|'
    r'약관|동의|개인정보\s*(?:수집|제공)|결제|구매\s*확정|삭제|'
    r'(?:입찰가|광고\s*(?:비|금액|예산|모드|상태))\s*(?:변경|수정|설정|저장)|'
    r'광고\s*(?:종료|중단|해지|시작|재개)|'
    r'password|sign\s*in|log\s*in|verify\s*(?:your|identity)|verification\s*code|'
    r'captcha|access\s*denied|too\s*many\s*requests|consent|terms\s*of\s*service|'
    r'payment|purchase|delete|submit\s*(?:review|reply)', re.I)
CLOSE = re.compile(r'^(?:닫기|팝업\s*닫기|창\s*닫기|모달\s*닫기|오늘\s*하루\s*보지\s*않기|'
                   r'오늘\s*보지\s*않기|다시\s*보지\s*않기|나중에(?:\s*조정)?|건너뛰기|'
                   r'close(?:\s*(?:dialog|modal|popup|window))?|dismiss|not\s*now|maybe\s*later|'
                   r'skip|no\s*thanks|[x×✕✖])$', re.I)
CLOSE_ID = re.compile(r'^(?:(?:modal|dialog|popup|notice|overlay)[-_ ]?close|close[-_ ]?(?:modal|dialog|popup|notice|overlay)|btn[-_ ]?close|close[-_ ]?button|close)$', re.I)

@dataclass(frozen=True)
class RecoveryResult:
    state: str
    clicks: int = 0
    reason: str = ''

# A read-only snapshot uses paths, not DOM mutations or hidden-content removal.
# Native HTML/ARIA dialogs and conventional fixed-position custom modal layers.
SCAN = r'''() => {
 const vis=e=>{if(!e||!e.isConnected||e.closest('[hidden],[inert],[aria-hidden="true"]'))return false;
  const r=e.getBoundingClientRect(),s=getComputedStyle(e);
  return r.width>0&&r.height>0&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&s.visibility==='visible'&&s.display!=='none'&&Number(s.opacity)>0;};
 const path=e=>{const p=[];while(e&&e.nodeType===1){let n=1,s=e;while((s=s.previousElementSibling))n++;
  p.unshift(CSS.escape(e.localName)+':nth-child('+n+')');e=e.parentElement;}return p.join(' > ');};
 const controls='button,[role=button],a[aria-label],a[title],input[type=button]';
 const sem='dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true]';
 const raw=[...document.querySelectorAll(sem)].filter(vis);
 const custom=new Set(document.querySelectorAll('[class*="modal" i],[class*="popup" i],[class*="overlay" i],[class*="dialog" i],[data-modal],[data-popup]'));
 for(const [x,y] of [[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75]]){
  for(let e=document.elementFromPoint(innerWidth*x,innerHeight*y);e&&e!==document.body;e=e.parentElement){
   if(getComputedStyle(e).position==='fixed')custom.add(e);
  }
 }
 for(const e of custom){
  if(!vis(e)||raw.some(x=>x===e||x.contains(e)||e.contains(x)))continue;
  const s=getComputedStyle(e),r=e.getBoundingClientRect();
  if(s.position!=='fixed'||r.width<120||r.height<70||!e.querySelector(controls))continue;
  raw.push(e);
 }
 return raw.filter(e=>!raw.some(x=>x!==e&&e.contains(x))).slice(0,20).map(e=>({
  path:path(e), text:raw.filter(x=>x===e||x.contains(e)).map(x=>x.innerText||'').join('\n').slice(0,16000),
  sensitiveControl:raw.filter(x=>x===e||x.contains(e)).some(a=>[...a.querySelectorAll('textarea,[contenteditable=true],input:not([type=button]):not([type=submit]):not([type=checkbox]):not([type=radio]):not([type=hidden])')].some(vis)),
  controls:[...e.querySelectorAll(controls)].filter(x=>vis(x)&&!x.disabled&&x.getAttribute('aria-disabled')!=='true'&&getComputedStyle(x).pointerEvents!=='none').slice(0,40).map(x=>({
   path:path(x), text:(x.innerText||x.value||'').trim().slice(0,150),aria:x.getAttribute('aria-label')||'',title:x.title||'',testid:x.getAttribute('data-testid')||'',id:x.id||'',className:typeof x.className==='string'?x.className:'',type:x.getAttribute('type')||'',href:x.getAttribute('href')||''
  }))
 }));
}'''

def _close_control(c):
    # Explicitly reject submit and navigation controls, even if styled as close.
    if c.get('type','').lower() == 'submit' or c.get('href','') not in ('','#','javascript:void(0)','javascript:void(0);'):
        return False
    labels=[str(c.get(k,'')).strip() for k in ('text','aria','title') if c.get(k)]
    if any(SENSITIVE.search(x) for x in labels): return False
    if labels and any(not CLOSE.fullmatch(x) for x in labels): return False
    if any(CLOSE.fullmatch(x) for x in labels): return True
    ids=[str(c.get(k,'')) for k in ('testid','id')]+str(c.get('className','')).split()
    return any(CLOSE_ID.fullmatch(x) for x in ids)

async def _scan(page):
    rows=[]
    for frame in page.frames:
        try: items=await frame.evaluate(SCAN)
        except Exception:
            # A detached frame is harmless; an unreadable live frame is not.
            if frame.is_detached(): continue
            raise
        rows.extend((frame,item) for item in items)
    return rows

async def dismiss_read_popups(page, verify, *, timeout=12.0, max_clicks=12):
    """Bounded recovery. verify() must validate origin, account and read phase.
    It must raise on access/auth restriction; the caller must preserve that stop.
    Does not hide overlays, force clicks, submit forms or handle unknown consent.
    """
    end=time.monotonic()+timeout
    clicks=0
    had_popup=False
    while time.monotonic()<end and clicks<max_clicks:
        await verify()
        rows=await _scan(page)
        if not rows:
            return RecoveryResult('DISMISSED' if had_popup else 'CLEAR',clicks)
        had_popup=True
        if any(SENSITIVE.search(x['text']) or x['sensitiveControl'] for _,x in rows):
            return RecoveryResult('BLOCKED',clicks,'SENSITIVE_OR_EDITABLE_DIALOG')
        candidates=[]
        for frame,item in reversed(rows):
            for control in item['controls']:
                if _close_control(control):candidates.append((frame,item,control))
        if not candidates:
            # Allow an animated or already-closing dialog to disappear.
            await asyncio.sleep(.25)
            continue
        progressed=False
        for frame,item,control in candidates:
            if time.monotonic()>=end:break
            await verify()
            # Re-read the document before clicking; a selector can be reused by a new dialog.
            fresh=await _scan(page)
            if any(SENSITIVE.search(x['text']) or x['sensitiveControl'] for _,x in fresh):
                return RecoveryResult('BLOCKED',clicks,'SENSITIVE_OR_EDITABLE_DIALOG')
            match=next((x for f,x in fresh if f==frame and x==item),None)
            if match is None:progressed=True;break
            loc=frame.locator(control['path'])
            try:
                await loc.click(timeout=max(100,min(900,int((end-time.monotonic())*1000))))
                clicks+=1
                progressed=True
                await asyncio.sleep(.25)
                break
            except Exception as e:
                if type(e).__name__!='TimeoutError':raise
        if not progressed:await asyncio.sleep(.25)
    await verify()
    rows=await _scan(page)
    if not rows:return RecoveryResult('DISMISSED' if had_popup else 'CLEAR',clicks)
    if any(SENSITIVE.search(x['text']) or x['sensitiveControl'] for _,x in rows):
        return RecoveryResult('BLOCKED',clicks,'SENSITIVE_OR_EDITABLE_DIALOG')
    return RecoveryResult('UNRESOLVED',clicks,'BOUNDED_RECOVERY_EXHAUSTED')
