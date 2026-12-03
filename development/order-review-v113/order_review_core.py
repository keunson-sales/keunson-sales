"""Offline review outbox prototype; never modifies sales or capture databases."""
import hashlib, json, re, sqlite3
from datetime import datetime, timezone

CHANNELS = {'baemin','coupang','yogiyo','ddangyo','special','naver','pos','kiosk'}
KINDS = {'money','menu','duplicate','cancel','transfer','capture'}
REASONS = {'parse_failed','encoding','amount_mismatch','unknown_amount','unknown_discount','unknown_cancel','duplicate_conflict','menu_failed','transfer_failed','capture_failed','unresolved_refund'}
STATES = {'included','held','unknown','excluded'}

def now(): return datetime.now(timezone.utc).isoformat()

def stable_key(channel, identity, kind):
    if channel not in CHANNELS or kind not in KINDS or not isinstance(identity,str) or not identity:
        raise ValueError('invalid identity')
    return hashlib.sha256(json.dumps([channel,identity,kind], separators=(',',':')).encode()).hexdigest()

class ReviewStore:
    def __init__(self, db):
        self.db = db
        db.execute('''CREATE TABLE IF NOT EXISTS review_outbox (
          key TEXT PRIMARY KEY, payload TEXT NOT NULL, revision INTEGER NOT NULL,
          ack INTEGER NOT NULL DEFAULT 0, first_seen TEXT NOT NULL, last_changed TEXT NOT NULL)''')
        db.execute('''CREATE TABLE IF NOT EXISTS review_history (
          key TEXT NOT NULL, revision INTEGER NOT NULL, payload TEXT NOT NULL,
          changed TEXT NOT NULL, PRIMARY KEY(key,revision))''')
        db.execute('CREATE INDEX IF NOT EXISTS review_outbox_pending ON review_outbox(last_changed,key) WHERE ack<revision')
        db.execute('CREATE TABLE IF NOT EXISTS review_send_retry (key TEXT NOT NULL,revision INTEGER NOT NULL,retry_at REAL NOT NULL,PRIMARY KEY(key,revision))')
        self.last_rejected=0
        db.commit()
    def observe(self, channel, identity, kind, reason, impact, amount=None, order_id=None, ordered_at=None):
        if reason not in REASONS or impact not in STATES: raise ValueError('invalid status')
        if amount is not None and (type(amount) is not int or amount < 0): raise ValueError('invalid amount')
        if order_id is not None and not re.fullmatch(r'[A-Za-z0-9:-]{1,80}',order_id): raise ValueError('invalid order identifier')
        if ordered_at is not None:
            t=datetime.fromisoformat(ordered_at)
            if t.tzinfo is None: raise ValueError('timezone required')
        key=stable_key(channel,identity,kind)
        payload=dict(channel=channel,kind=kind,reason=reason,impact=impact,amount=amount,order_id=order_id,ordered_at=ordered_at,status='open')
        self._write(key,payload)
        return key
    def _write(self,key,payload):
        body=json.dumps(payload,sort_keys=True,separators=(',',':'))
        with self.db:
            old=self.db.execute('SELECT payload,revision,first_seen FROM review_outbox WHERE key=?',(key,)).fetchone()
            if old and old[0]==body:return
            stamp=now(); revision=old[1]+1 if old else 1
            self.db.execute('INSERT INTO review_outbox VALUES(?,?,?,0,?,?) ON CONFLICT(key) DO UPDATE SET payload=excluded.payload,revision=excluded.revision,last_changed=excluded.last_changed',(key,body,revision,old[2] if old else stamp,stamp))
            self.db.execute('INSERT INTO review_history VALUES(?,?,?,?)',(key,revision,body,stamp))
    def resolve(self,key,verified=False):
        if not verified:raise ValueError('verified resolution required')
        old=self.db.execute('SELECT payload FROM review_outbox WHERE key=?',(key,)).fetchone()
        if old:
            payload=json.loads(old[0]);payload['status']='resolved';self._write(key,payload)
    def pending(self,limit=50):
        return [dict(review_key=k,revision=r,first_seen=f,last_changed=l,**json.loads(p)) for k,p,r,f,l in self.db.execute('SELECT key,payload,revision,first_seen,last_changed FROM review_outbox WHERE ack<revision ORDER BY last_changed,key LIMIT ?',(min(50,max(1,limit)),))]
    def sync(self,transport):
        # Preserve each local state transition, even if resolved before first upload.
        # Retry at most one historical revision per key per ordinary upload cycle.
        stamp=datetime.now(timezone.utc).timestamp()
        sql='''SELECT h.key,h.payload,h.revision,o.first_seen,h.changed
            FROM review_outbox o JOIN review_history h ON h.key=o.key
              AND h.revision=(SELECT min(j.revision) FROM review_history j WHERE j.key=o.key AND j.revision>o.ack)
            LEFT JOIN review_send_retry r ON r.key=h.key AND r.revision=h.revision
            WHERE o.ack<o.revision AND coalesce(r.retry_at,0)<=?
            ORDER BY h.changed,h.key LIMIT 50'''
        batch=[dict(review_key=k,revision=r,first_seen=f,last_changed=l,**json.loads(p)) for k,p,r,f,l in self.db.execute(sql,(stamp,))]
        self.last_rejected=0
        if not batch:return 0
        requested={(r['review_key'],r['revision']) for r in batch}
        accepted={(r['review_key'],r['revision']) for r in transport(batch)} & requested
        rejected=requested-accepted
        with self.db:
            for k,r in accepted:
                self.db.execute('UPDATE review_outbox SET ack=max(ack,?) WHERE key=? AND revision>=?',(r,k,r))
                self.db.execute('DELETE FROM review_send_retry WHERE key=? AND revision<=?',(k,r))
            for k,r in rejected:
                self.db.execute('INSERT INTO review_send_retry VALUES(?,?,?) ON CONFLICT(key,revision) DO UPDATE SET retry_at=excluded.retry_at',(k,r,stamp+3600))
        self.last_rejected=len(rejected)
        return len(accepted)
    def open_count(self):
        return sum(json.loads(p)['status']=='open' for p, in self.db.execute('SELECT payload FROM review_outbox'))
