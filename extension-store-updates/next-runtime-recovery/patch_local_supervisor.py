"""One-time local supervisor patch; NOT an extension update or a Chrome policy change.
Apply only after Windows test of the next release. Existing lock, backups, hashes,
graceful-close and rollback remain unchanged. Never download or execute remote code.
"""
import os,pathlib,ast,sys
P=pathlib.Path

def transform(s):
    edits=[
      ("self.sample=None;self.lock=threading.Lock()", "self.sample=None;self.recovery_version=None;self.lock=threading.Lock()"),
      ("self.mode=mode;self.nonce=secrets.token_hex(16);self.sample=None", "self.mode=mode;self.nonce=secrets.token_hex(16);self.sample=None;self.recovery_version=None"),
      ("    def get(self):\n        with self.lock:return {'mode':self.mode,'nonce':self.nonce}", """    def start_recovery(self,version):
        with self.lock:
            self.mode='drain';self.nonce=secrets.token_hex(16);self.sample=None;self.recovery_version=version
            return self.nonce
    def get(self):
        with self.lock:
            s=self.sample
            recent=bool(s and time.monotonic()-s['at']<=8)
            return {'mode':self.mode,'nonce':self.nonce,'recovery_version':self.recovery_version,
                    'worker_verified':bool(recent and s['version']==self.recovery_version),
                    'worker_busy':bool(recent and s['busy'])}"""),
      ("def launch(cfg):", "def launch(cfg,recovery_url=None):"),
      ("'--no-first-run',DASH],startupinfo=si", "'--no-first-run',*([recovery_url] if recovery_url else []),DASH],startupinfo=si"),
      ("        if u.chrome_closed():\n            try:\n                if not launch(cfg):raise u.UpdateError('Chrome start not confirmed')", """        recovery=False
        if u.chrome_closed():
            try:
                current=u.read_json(home/'state.json')
                recovery=bool(applied and all(n in current['files'] for n in ('store-startup-recovery.html','store-startup-recovery.js')))
                recovery_url=None
                if recovery:
                    nonce=ctl.start_recovery(current['version'])
                    recovery_url='chrome-extension://'+cfg['extension_id']+'/store-startup-recovery.html?version='+current['version']+'&nonce='+nonce
                if not launch(cfg,recovery_url):raise u.UpdateError('Chrome start not confirmed')"""),
      ("        sample=wait_until(lambda:ctl.recent(state_version(home)),50)", """        if recovery:
            # A fresh, minimized launch only. Drain stays active until the correct
            # worker responds; the separate extension page can reload once if stale.
            checked=wait_until(lambda:ctl.recent(state_version(home)),65)
            ctl.set_mode('run')
            if not checked:
                report(home,'STARTUP_RECOVERY_UNVERIFIED',version=state_version(home));return
        sample=wait_until(lambda:ctl.recent(state_version(home)),50)""")
    ]
    for old,new in edits:
        if s.count(old)!=1:raise RuntimeError('Supervisor version differs; no changes applied: '+old[:70])
        s=s.replace(old,new,1)
    ast.parse(s)
    return s

def main():
    if os.name!='nt':raise RuntimeError('Windows only')
    home=P(os.environ['LOCALAPPDATA'])/'KeunsonExtensionAuto'
    sys.path.insert(0,str(home))
    import updater as u
    target=home/'supervisor.py';backup=home/'supervisor.before-startup-recovery.py'
    with u.lock(home):
        old=target.read_text(encoding='utf-8')
        if 'def start_recovery(self,version):' in old:print('Already patched');return
        updated=transform(old)
        if backup.exists():raise RuntimeError('Backup already exists; inspect before replacing')
        backup.write_bytes(target.read_bytes())
        tmp=home/'supervisor.startup-recovery.tmp';tmp.write_text(updated,encoding='utf-8')
        os.replace(tmp,target)
    print('Supervisor patch applied. Existing task and V2.0.56 unchanged. Recovery activates only after a future verified release containing both page files.')
if __name__=='__main__':main()
