"""Bounded, read-only inspection of the two verified capture databases.
No independent timer or network request. Call from the existing upload cycle.
"""
from contextlib import closing
from pathlib import Path
import hashlib
import re
import sqlite3
import time
from order_review_core import ReviewStore, stable_key

SOURCES = {'baemin': ('sales_v11.sqlite', 'Baemin'), 'coupang': ('coupang_sales_v12.sqlite', 'Coupang')}
CUTOFF = '20261201'

def valid_filename(name):
    return isinstance(name, str) and bool(re.fullmatch(r'\d{8}-[A-Za-z0-9_-]+\.prn', name))

def explicit_other_copy(root, channel, filename, digest):
    """Never treat a missing customer marker alone as proof of a non-order."""
    if not valid_filename(filename):
        return False
    p = Path(root) / 'spool' / SOURCES[channel][1] / filename
    try:
        with p.open('rb') as f:
            raw = f.read(65537)
        if len(raw) > 65536 or hashlib.sha256(raw).hexdigest() != digest:
            return False
        text = re.sub(r'\s+', '', raw.decode('cp949', 'strict'))
        return '[고객용]' not in text and any(s in text for s in ('[매장용]', '[주방용]'))
    except (OSError, UnicodeError):
        return False

class IncrementalCaptureReviews:
    def __init__(self, root, store, row_limit=200, watch_limit=20, clock=time.time):
        self.root, self.store, self.db = Path(root), store, store.db
        self.row_limit = max(1, min(int(row_limit), 200))
        self.watch_limit = max(1, min(int(watch_limit), 20))
        self.clock = clock
        self.db.executescript('''CREATE TABLE IF NOT EXISTS review_capture_cursor (
            channel TEXT PRIMARY KEY, row_cursor INTEGER NOT NULL, file_id TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS review_capture_watch (
            channel TEXT NOT NULL, digest TEXT NOT NULL, filename TEXT NOT NULL,
            kind TEXT NOT NULL, next_check REAL NOT NULL,
            PRIMARY KEY(channel,digest,kind));
            CREATE INDEX IF NOT EXISTS review_capture_due ON review_capture_watch(channel,next_check);''')
        self.db.commit()

    def _record(self, channel, digest, filename, status):
        if not isinstance(digest, str) or not re.fullmatch(r'[0-9a-f]{64}', digest):
            return False
        if status in ('saved', 'duplicate', 'review:test_receipt'):
            return False
        if status == 'review:not_customer_receipt' and explicit_other_copy(self.root, channel, filename, digest):
            return False
        kind = 'duplicate' if status == 'conflict_review' else 'money'
        reason = {'conflict_review':'duplicate_conflict','review:encoding':'encoding',
                  'review:amount_mismatch':'amount_mismatch'}.get(status, 'parse_failed')
        self.store.observe(channel, digest, kind, reason, 'unknown' if kind == 'duplicate' else 'held')
        with self.db:
            self.db.execute('INSERT OR IGNORE INTO review_capture_watch VALUES(?,?,?,?,?)',
                            (channel,digest,filename,kind,self.clock()+900))
        return True

    def inspect(self, channel, verify_recovery=None):
        name, _ = SOURCES[channel]
        path = self.root / 'db' / name
        prior = self.db.execute('SELECT row_cursor,file_id FROM review_capture_cursor WHERE channel=?',(channel,)).fetchone()
        if not path.is_file():
            if prior:
                self.store.observe(channel,'local-processed-db','capture','capture_failed','unknown')
            return {'available':False,'scanned':0,'watched':0}
        try:
            st = path.stat()
            file_id = f'{st.st_dev}:{st.st_ino}'
            with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=2)) as src:
                high = src.execute('SELECT coalesce(max(rowid),0) FROM processed').fetchone()[0]
                if prior and prior[1] == file_id and prior[0] <= high:
                    cursor = prior[0]
                else:
                    first = src.execute('SELECT min(rowid) FROM processed WHERE filename>=?',(CUTOFF,)).fetchone()[0]
                    cursor = high if first is None else first-1
                new = src.execute('SELECT rowid,hash,filename,status FROM processed WHERE rowid>? ORDER BY rowid LIMIT ?',
                                  (cursor,self.row_limit)).fetchall()
                for rowid,digest,filename,status in new:
                    if isinstance(filename,str) and filename[:8]>=CUTOFF:
                        self._record(channel,digest,filename,status)
                    cursor = rowid
                with self.db:
                    self.db.execute('INSERT INTO review_capture_cursor VALUES(?,?,?) ON CONFLICT(channel) DO UPDATE SET row_cursor=excluded.row_cursor,file_id=excluded.file_id', (channel,cursor,file_id))
                watches = self.db.execute('SELECT digest,filename,kind FROM review_capture_watch WHERE channel=? AND next_check<=? ORDER BY next_check,digest LIMIT ?',
                                          (channel,self.clock(),self.watch_limit)).fetchall()
                for digest,filename,kind in watches:
                    current = src.execute('SELECT status FROM processed WHERE hash=?',(digest,)).fetchone()
                    # A local successful parse is insufficient. Only verified matching server data can close it.
                    confirmed = bool(current and current[0] in ('saved','duplicate') and verify_recovery and verify_recovery(channel,digest,filename) is True)
                    if confirmed:
                        self.store.resolve(stable_key(channel,digest,kind),verified=True)
                        with self.db:
                            self.db.execute('DELETE FROM review_capture_watch WHERE channel=? AND digest=? AND kind=?',(channel,digest,kind))
                    else:
                        if current and current[0] not in ('saved','duplicate'):
                            self._record(channel,digest,filename,current[0])
                        with self.db:
                            self.db.execute('UPDATE review_capture_watch SET next_check=? WHERE channel=? AND digest=? AND kind=?',(self.clock()+900,channel,digest,kind))
            self.store.resolve(stable_key(channel,'local-processed-db','capture'),verified=True)
            return {'available':True,'scanned':len(new),'watched':len(watches)}
        except (OSError,sqlite3.Error,ValueError):
            self.store.observe(channel,'local-processed-db','capture','capture_failed','unknown')
            return {'available':False,'scanned':0,'watched':0}

    def tick(self, verify_recovery=None):
        return {ch:self.inspect(ch,verify_recovery) for ch in SOURCES}
