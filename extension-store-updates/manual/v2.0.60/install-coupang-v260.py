"""One-time reviewed V2.0.60 installation; never terminates a browser."""
import json
import os
import re
import subprocess
import sys
from pathlib import Path

import updater as u

HOME = Path(__file__).resolve().parent
ROOT = Path(r'C:\KeunsonExtension')
V3_PROFILE = Path(os.environ['LOCALAPPDATA']) / 'KeunsonUnifiedV3' / 'profiles' / 'chromium'
PIN = '4d57117aac7677153903417fdeb9bed149df627d'
SOURCE = '0d08008bb9369903203383dfdb63be824b6234f8'
MANIFEST_SHA = '9911caceebf08748925e95167df9c706185ba999ca000ddd262fce9aac06b355'
OLD_HOSTS = {'https://keunson-sales.github.io/*', 'https://self.baemin.com/*', 'https://store.coupangeats.com/*', 'https://ceo.yogiyo.co.kr/*', 'http://127.0.0.1/*'}
V59_HOSTS = OLD_HOSTS - {'https://self.baemin.com/*', 'https://ceo.yogiyo.co.kr/*'}
NEW_HOSTS = V59_HOSTS - {'http://127.0.0.1/*'}


def v2_closed():
    """Fail closed unless every Chrome process is proven to belong to V3."""
    try:
        cmd = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[Text.Encoding]::UTF8; $p=@(Get-CimInstance Win32_Process -Filter \"Name='chrome.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine); ConvertTo-Json -InputObject $p -Compress"
        r = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command', cmd], capture_output=True, timeout=20, creationflags=0x08000000)
        if r.returncode or not r.stdout.strip():
            return False
        rows = json.loads(r.stdout.decode('utf-8-sig'))
        if not isinstance(rows, list):
            return False
        by_pid = {x['ProcessId']: x for x in rows}
        if len(by_pid) != len(rows):
            return False
        if not rows:
            return True
        roots = set()
        for x in rows:
            c = x.get('CommandLine') or ''
            if not c:
                return False
            if '--type=' not in c:
                m = re.search(r'(?:^|\s)"?--user-data-dir=(?:"([^"]+)"|([^"\s]+))"?', c, re.I)
                if not m or os.path.normcase(os.path.abspath(m.group(1) or m.group(2))) != os.path.normcase(str(V3_PROFILE)):
                    return False
                roots.add(x['ProcessId'])
        if not roots:
            return False
        for x in rows:
            pid = x['ProcessId']
            seen = set()
            while pid not in roots:
                if pid in seen or pid not in by_pid:
                    return False
                seen.add(pid)
                pid = by_pid[pid]['ParentProcessId']
        return True
    except Exception:
        return False


def main():
    if Path(u.__file__).resolve().parent != HOME or HOME != Path(os.environ['LOCALAPPDATA']) / 'KeunsonExtensionAuto':
        raise RuntimeError('Run only from the existing V2 updater folder')
    # Refuse installation unless the old automatic update task is disabled.
    task = subprocess.run(['powershell.exe', '-NoProfile', '-NonInteractive', '-Command',
        "$ErrorActionPreference='Stop'; (Get-ScheduledTask -TaskName 'KeunsonExtensionUpdateV1').State.ToString()"],
        capture_output=True, timeout=20, creationflags=0x08000000)
    if task.returncode or task.stdout.strip() != b'Disabled':
        raise RuntimeError('Disable KeunsonExtensionUpdateV1 first')
    with u.lock(HOME):
        state = u.read_json(HOME / 'state.json')
        cfg = u.read_json(HOME / 'store-config.json')
        if Path(state['root']).resolve() != ROOT.resolve() or Path(cfg['root']).resolve() != ROOT.resolve() or cfg['profile'] != 'Default':
            raise RuntimeError('Unexpected V2 installation or profile')
        if state['generation'] == 60 and state['version'] == '2.0.60':
            u.verify_files(ROOT, state['files'])
            print('V2_ALREADY_INSTALLED 2.0.60')
            return
        if (state['generation'], state['version']) not in {(58, '2.0.58'), (59, '2.0.59')}:
            raise RuntimeError('Expected V2.0.58 or V2.0.59')
        if (HOME / 'transaction.json').exists() or (HOME / 'pending.json').exists():
            raise RuntimeError('Existing update transaction/pending release: inspect before installing')
        u.verify_files(ROOT, state['files'])
        if not v2_closed():
            raise RuntimeError('V2_OR_UNKNOWN_CHROME_RUNNING: close ordinary Chrome only; do not close V3')
        # The shared local updater defaults to the office channel; select the
        # store channel in this one manual process only, without editing updater.py.
        u.CHANNEL = 'extension-store-updates/'
        raw = u.fetch(u.REPO + PIN + '/extension-store-updates/manual/v2.0.60/manifest.json', 128000)
        info = json.loads(raw)
        for f in info.get('files', []):
            if not 0 < f['size'] <= u.MAX_FILE:
                raise RuntimeError(f"File size limit: {f['name']} ({f['size']} > {u.MAX_FILE})")
        m = u.parse_release(raw, state)
        if not m or m['generation'] != 60 or m['version'] != '2.0.60' or m['source_commit'] != SOURCE:
            raise RuntimeError('Unexpected candidate manifest')
        mf = next(f for f in m['files'] if f['name'] == 'manifest.json')
        if mf['sha256'] != MANIFEST_SHA or mf['size'] != 1352:
            raise RuntimeError('Unreviewed permission manifest')
        original_check = u.check_manifest

        def reviewed_check(old, new, version):
            if version != '2.0.60' or set(old.get('host_permissions', [])) not in (OLD_HOSTS, V59_HOSTS) or set(new.get('host_permissions', [])) != NEW_HOSTS:
                raise RuntimeError('Unexpected host permission change')
            for c in new.get('content_scripts', []):
                for match in c.get('matches', []):
                    if not match.startswith(('https://keunson-sales.github.io/keunson-sales/', 'https://store.coupangeats.com/merchant/management/')):
                        raise RuntimeError('Unexpected content script origin')
            # Preserve every other existing updater validation. The only exception is
            # this explicitly reviewed reduction of host permissions.
            original_check(old, dict(new, host_permissions=old['host_permissions']), version)

        def pinned_download(url, max_bytes):
            if url == u.REPO + 'main/' + u.CHANNEL + 'manifest.json':
                return raw
            if not url.startswith(u.REPO + SOURCE + '/extension-store-updates/releases/0060/'):
                raise RuntimeError('Unexpected download location')
            return u.fetch(url, max_bytes)

        u.check_manifest = reviewed_check
        try:
            staged = u.stage(HOME, state, download=pinned_download)
            if staged != m:
                raise RuntimeError('Candidate staging mismatch')
            print('V2_CANDIDATE_HASHES_VERIFIED', flush=True)
            if not u.apply(HOME, state, staged, closed=v2_closed):
                raise RuntimeError('V2 reopened before swap; installation stopped')
            (HOME / 'pending.json').unlink(missing_ok=True)
            current = u.read_json(HOME / 'state.json')
            u.verify_files(ROOT, current['files'])
            if current['version'] != '2.0.60':
                raise RuntimeError('Version not verified')
            print('V2_INSTALL_VERIFIED 2.0.60', flush=True)
        finally:
            u.check_manifest = original_check
            if not (HOME / 'transaction.json').exists():
                (HOME / 'pending.json').unlink(missing_ok=True)


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('V2_INSTALL_STOPPED:', str(e), file=sys.stderr)
        sys.exit(1)
