"""Verified Gen73 -> Gen74 identity recovery. Build from installed, hash-checked sources."""
import ast,base64,gzip,hashlib,json,os,re,sys,urllib.request
from pathlib import Path
URL='https://raw.githubusercontent.com/keunson-sales/keunson-sales/0af21ee88c69220f4395b66ef5095e21d1704c81/v3-updates/manual-releases/73/Gen73-reply-readiness-update.py'
HASH='8a373e338b37373870fa9ca2ed6af66f9aaaf10cee70df4b75ac1afa16c7280d'
ROOT=Path(r'C:\KeunsonUnifiedV3\keunson-v3-pilot')
VERSION='0.3.74-reply-identity'
def sha(b):return hashlib.sha256(b).hexdigest()
def one(s,a,b):
    if s.count(a)!=1:raise RuntimeError('PATCH_CONTEXT_MISMATCH: '+a[:80])
    return s.replace(a,b,1)
def build(template,root):
    if sha(template)!=HASH:raise RuntimeError('GEN73_TEMPLATE_HASH_MISMATCH')
    t=template.decode('utf8');tree=ast.parse(t)
    p=next(ast.literal_eval(n.value) for n in tree.body if isinstance(n,ast.Assign) and any(isinstance(x,ast.Name) and x.id=='PAYLOAD' for x in n.targets))
    old=json.loads(gzip.decompress(base64.b64decode(p))); m=old['new_manifest'];source=root/'v3-releases'/'73'
    oldroot={**old['root_old'],**old['root_new']}
    def read(path,h):
        b=path.read_bytes()
        if sha(b)!=h:raise RuntimeError('GEN73_FILE_HASH_MISMATCH: '+str(path))
        return b.decode('utf8')
    ops=read(source/'bid_ops_gen63.py',m['bid_ops_gen63.py'])
    ops=one(ops,"            if len(rows)!=1:return None\n            r=rows[0];s=r.get('structured')\n            if not s or r.get('rating')!=saved['rating'] or norm(s.get('nickname'))!=norm(saved['nickname']) or norm(s.get('contents'))!=norm(saved['contents']):return None", "            if len(rows)!=1:\n                log('REPLY_IDENTITY_DIAGNOSTIC','baemin.reviews',{'matches':len(rows)})\n                return None\n            r=rows[0];s=r.get('structured')\n            flags={'structured':bool(s),'rating_match':r.get('rating')==saved['rating'],'nickname_match':bool(s) and norm(s.get('nickname'))==norm(saved['nickname']),'contents_match':bool(s) and norm(s.get('contents'))==norm(saved['contents'])}\n            if not all(flags.values()):\n                log('REPLY_IDENTITY_DIAGNOSTIC','baemin.reviews',flags)\n                return None")
    batch=read(source/'reply_batch_gen70.py',m['reply_batch_gen70.py'])
    batch=one(batch,'async def poll_reply_group(',"def identity_retry_allowed(record,progress):\n    return (record.get('prior_code')=='REPLY_IDENTITY_UNVERIFIED' and progress.get('stage')=='VERIFY_IDENTITY' and record.get('sent') is False and record.get('verify') is False and not progress.get('opened') and not progress.get('sent') and not progress.get('verify'))\n\nasync def poll_reply_group(")
    batch=one(batch,"        records.append(record)\n        code=record['prior_code']", "        if identity_retry_allowed(record,progress) and recoveries<2 and not stopping():\n            recoveries+=1\n            log('REPLY_IDENTITY_FRESH_RECHECK','baemin.reviews',{'attempt':recoveries})\n            try:\n                async with asyncio.timeout(70):\n                    await checked()\n                    if await page.locator(ops.DIALOG).count() or await page.locator('textarea:visible').count():raise PilotError('REPLY_EDITOR_UNVERIFIED')\n                    await prepare_reply(None)\n                    await checked()\n                    if await page.locator(ops.DIALOG).count() or await page.locator('textarea:visible').count():raise PilotError('REPLY_EDITOR_UNVERIFIED')\n                progress={}\n                async with asyncio.timeout(ops.REPLY_JOB_TIMEOUT):\n                    record=await ops.register_one(page,db,job,reply_checked,evidence,stopping,prepare_once,progress)\n            except Exception as e:\n                record=record_for(job,progress,reason(e))\n        records.append(record)\n        code=record['prior_code']")
    pilot=read(source/'pilot.py',m['pilot.py']);pilot=one(pilot,m['bid_ops_gen63.py'],sha(ops.encode()))
    pilot=one(pilot,"    if not media.active:await media.start()\n    await prepare_reply(reuse_key=key)","    if key is None:\n     if media.active:await asyncio.wait_for(media.stop(),10)\n    elif not media.active:await media.start()\n    await prepare_reply(reuse_key=key)")
    core=one(read(source/'core.py',m['core.py']),'0.3.73-reply-readiness',VERSION)
    tests="""import unittest
from reply_batch_gen70 import identity_retry_allowed
class Identity(unittest.TestCase):
 def test_exact_preclick_failure(self):
  r={'prior_code':'REPLY_IDENTITY_UNVERIFIED','sent':False,'verify':False};p={'stage':'VERIFY_IDENTITY'}
  self.assertTrue(identity_retry_allowed(r,p))
  for change in ({'sent':True},{'verify':True},{'prior_code':'PORTAL_RESTRICTED'},{'prior_code':'TimeoutError'},{'prior_code':'LOGIN_REQUIRED'}):self.assertFalse(identity_retry_allowed({**r,**change},p))
  for change in ({'stage':'SUBMIT_PREFLIGHT'},{'opened':True},{'sent':True},{'verify':True}):self.assertFalse(identity_retry_allowed(r,{**p,**change}))
"""
    changes={'core.py':core,'pilot.py':pilot,'bid_ops_gen63.py':ops,'reply_batch_gen70.py':batch,'test_gen74_identity.py':tests}
    newm={**m,'generation':74,**{n:sha(s.encode()) for n,s in changes.items()}}
    runner=read(root/'v3-startup-runner.py',oldroot['v3-startup-runner.py']);runner=one(runner,'EXPECTED = '+repr(m),'EXPECTED = '+repr(newm));runner=runner.replace('V3_GEN73_HASH_MISMATCH','V3_GEN74_HASH_MISMATCH');runner=one(runner,'generation=73','generation=74')
    bg=read(root/'background-v3.py',oldroot['background-v3.py']);bg=bg.replace(',72,73)',',72,73,74)');h=oldroot['review-ops-v3.py'];bg=one(bg,'73:"'+h+'"}', '73:"'+h+'",74:"'+h+'"}')
    rootfiles={'v3-startup-runner.py':runner,'background-v3.py':bg}
    for n,s in {**changes,**rootfiles}.items():compile(s,n,'exec')
    enc=lambda d:{n:base64.b64encode(s.encode()).decode() for n,s in d.items()}
    data={'root_old':oldroot,'root_new':{n:sha(s.encode()) for n,s in rootfiles.items()},'old_manifest':m,'new_manifest':newm,'release_files':enc(changes),'root_files':enc(rootfiles)}
    b64=base64.b64encode(gzip.compress(json.dumps(data,separators=(',',':')).encode(),mtime=0)).decode()
    # Preserve the verified Gen73 installer's tested stage/rollback path, with only the generation and changed file allowlist updated.
    t=one(t, 'PAYLOAD='+repr(p),'PAYLOAD='+repr(b64))
    # Replace old/new references in non-payload lines, not in encoded contents.
    lines=t.splitlines(True)
    for i,line in enumerate(lines):
        if line.startswith('PAYLOAD='):continue
        line=re.sub(r'(?i)gen(72|73)',lambda x:x.group(0)[:-2]+str(int(x.group(1))+1),line)
        line=line.replace('0.3.73-reply-readiness',VERSION)
        line=line.replace("source=BASE/'72';dest=BASE/'73'","source=BASE/'73';dest=BASE/'74'")
        line=line.replace("get('generation')==73","get('generation')==74").replace("get('generation')!=72","get('generation')!=73").replace("or 73 in state['rejected']","or 74 in state['rejected']").replace("'generation':73,'previous':72","'generation':74,'previous':73").replace("current()['generation']!=73","current()['generation']!=74")
        # Regression suite must retain previous tests rather than renaming them.
        if "tests=['test_page_lifecycle'" in line:
            line=line.replace("'test_gen73','test_gen74_reply_ready'","'test_gen72','test_gen73_reply_ready','test_gen74_identity'")
        if "if name not in ('core.py'" in line:line="            if name not in ('core.py','pilot.py','bid_ops_gen63.py','reply_batch_gen70.py','test_gen74_identity.py'):raise RuntimeError('UNEXPECTED_RELEASE_FILE')\n"
        lines[i]=line
    result=''.join(lines);compile(result,'Gen74-installer','exec')
    return result,changes
if __name__=='__main__':
    if os.name!='nt':raise SystemExit('WINDOWS_STORE_PC_REQUIRED')
    try:
        with urllib.request.urlopen(URL,timeout=30) as response: template=response.read(300000)
        result,_=build(template,ROOT)
        print('GEN74_PATCH_SOURCE_VERIFIED',flush=True)
        exec(compile(result,'Gen74-installer','exec'),{'__name__':'__main__'})
    except Exception as e:raise SystemExit('GEN74_BUILD_STOPPED: '+str(e))
