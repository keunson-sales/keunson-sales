"""Staged uploader hook. No independent threads, timers, or sales writes."""
import hashlib
import json
import sqlite3
import time
import urllib.parse
from datetime import datetime, timedelta, timezone
from pathlib import Path
from order_review_core import ReviewStore
from order_review_incremental import IncrementalCaptureReviews, SOURCES, EXTRA_SOURCES, valid_filename
from order_review_observer import ReviewObserver, safe_order_id, safe_review_time, review_amount

class ReviewRuntime:
    def __init__(self, root, owner, request_fn, clock=time.monotonic):
        if not owner:
            raise ValueError('owner required')
        self.clock, self.request_fn, self.retry_at = clock, request_fn, 0
        self.owner, self.root, self.recovery_retry_at = owner, Path(root), 0
        tag = hashlib.sha256(owner.encode('utf-8')).hexdigest()[:24]
        self.db = sqlite3.connect(Path(root)/'db'/f'order_review_v113_{tag}.sqlite', timeout=2)
        try:
            self.store = ReviewStore(self.db)
            self.bridge = IncrementalCaptureReviews(root,self.store)
            self.observer = ReviewObserver(self.store)
            self.verify_budget = 0
            self.db.execute('CREATE TABLE IF NOT EXISTS review_transfer_due (key TEXT PRIMARY KEY, channel TEXT NOT NULL, oid TEXT NOT NULL, ordered_at TEXT NOT NULL, next_check REAL NOT NULL)')
            self.db.execute('CREATE INDEX IF NOT EXISTS review_transfer_due_time ON review_transfer_due(next_check,key)')
            self.db.commit()
        except Exception:
            self.db.close()
            raise

    def inspect(self, verify_recovery=None):
        return self.bridge.tick(verify_recovery)

    def verifier(self, token, sent, parse_baemin, parse_coupang, parse_extra=None):
        """At most two exact-order server checks per ordinary upload cycle.
        Only a previously rejected receipt that now parses and has a local upload ACK
        qualifies. Never close a review based solely on a successful HTTP status.
        """
        self.verify_budget = 2
        def verify(channel,digest,filename):
            if self.verify_budget<=0 or self.clock()<self.recovery_retry_at or (channel not in SOURCES and (channel not in EXTRA_SOURCES or parse_extra is None)) or not valid_filename(filename):
                return False
            try:
                folder=SOURCES[channel][1] if channel in SOURCES else EXTRA_SOURCES[channel]
                with (self.root/'spool'/folder/filename).open('rb') as f:
                    raw=f.read(65537)
                if len(raw)>65536 or hashlib.sha256(raw).hexdigest()!=digest:
                    return False
                if channel=='baemin':
                    oid,stamp,_,gross,discount,paid,tip,_=parse_baemin(raw)
                    expected=dict(gross=gross,discount=discount,paid=paid,tip=tip)
                elif channel=='coupang':
                    oid,stamp,gross,discount,paid,base,dd,tip,total,_=parse_coupang(raw)
                    expected=dict(gross=gross,discount=discount,paid=paid,delivery_base=base,delivery_discount=dd,tip=tip,total=total)
                else:
                    row,_=parse_extra(raw,channel)
                    oid,stamp=row['order_id'],row['ordered_at']
                    expected={k:row[k] for k in ('gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known')}
                ordered=datetime.fromisoformat(stamp).replace(tzinfo=timezone(timedelta(hours=9))).isoformat()
                if (channel,oid,ordered) not in sent:
                    return False
                params=urllib.parse.urlencode(dict(owner_id='eq.'+self.owner,channel='eq.'+channel,order_id='eq.'+oid,ordered_at='eq.'+ordered,select=','.join(expected),limit=2))
            except (OSError,ValueError,TypeError,IndexError,AttributeError):
                return False
            self.verify_budget-=1
            try:
                actual=self.request_fn('/rest/v1/printer_orders_v14?'+params,token=token)
                return isinstance(actual,list) and len(actual)==1 and all(k in actual[0] and actual[0][k]==v for k,v in expected.items())
            except Exception:
                self.recovery_retry_at=self.clock()+3600
                return False
        return verify

    def verify_menu(self, token, key, expected):
        if self.verify_budget<=0 or self.clock()<self.recovery_retry_at:
            return False
        channel,oid,ordered=key
        params=urllib.parse.urlencode(dict(owner_id='eq.'+self.owner,channel='eq.'+channel,order_id='eq.'+oid,ordered_at='eq.'+ordered,select='gross,items',limit=2))
        self.verify_budget-=1
        try:
            actual=self.request_fn('/rest/v1/printer_orders_v14?'+params,token=token)
            return isinstance(actual,list) and len(actual)==1 and actual[0].get('gross')==expected['gross'] and actual[0].get('items')==expected['items']
        except Exception:
            self.recovery_retry_at=self.clock()+3600
            return False

    def record_transfer_failure(self, batch):
        """Keep the failed ordinary upload batch locally, without guessing sales."""
        for row in batch[:100]:
            ch,oid,stamp=(row.get(k) for k in ('channel','order_id','ordered_at'))
            if ch not in SOURCES and ch not in EXTRA_SOURCES:continue
            if not safe_order_id(oid) or not safe_review_time(stamp) or stamp[:10]<'2026-12-01':continue
            key=self.store.observe(ch,json.dumps([oid,stamp],separators=(',',':')),'transfer','transfer_failed','unknown',review_amount(row.get('gross')),oid,stamp)
            with self.db:
                self.db.execute('INSERT OR IGNORE INTO review_transfer_due VALUES(?,?,?,?,?)',(key,ch,oid,stamp,0))

    def reconcile_transfers(self, token, data, sent):
        """Retry verification only for known failed uploads; share the existing 2-call budget."""
        due=self.db.execute('SELECT key,channel,oid,ordered_at FROM review_transfer_due WHERE next_check<=? ORDER BY next_check,key LIMIT 20',(time.time(),)).fetchall()
        if not due:return 0
        known={(r['channel'],r['order_id'],r['ordered_at']):r for r in data}
        resolved=0
        for key,ch,oid,stamp in due:
            identity=(ch,oid,stamp);row=known.get(identity)
            if self.verify_budget<=0 or self.clock()<self.recovery_retry_at:break
            with self.db:self.db.execute('UPDATE review_transfer_due SET next_check=? WHERE key=?',(time.time()+900,key))
            if row is None or identity not in sent:continue
            fields=('gross','discount','paid','tip','delivery_base','delivery_discount','total','discount_known')
            expected={k:row[k] for k in fields if k in row}
            if not all(k in expected for k in ('gross','discount','paid','discount_known')):continue
            params=urllib.parse.urlencode(dict(owner_id='eq.'+self.owner,channel='eq.'+ch,order_id='eq.'+oid,ordered_at='eq.'+stamp,select=','.join(expected),limit=2))
            self.verify_budget-=1
            try:
                actual=self.request_fn('/rest/v1/printer_orders_v14?'+params,token=token)
                if isinstance(actual,list) and len(actual)==1 and all(k in actual[0] and actual[0][k]==v for k,v in expected.items()):
                    self.store.resolve(key,verified=True)
                    with self.db:self.db.execute('DELETE FROM review_transfer_due WHERE key=?',(key,))
                    resolved+=1
            except Exception:
                self.recovery_retry_at=self.clock()+3600
                break
        return resolved

    def flush(self, token):
        if self.clock() < self.retry_at:
            return 0
        try:
            return self.store.sync(lambda batch:self.request_fn('/rest/v1/rpc/ks_sync_order_reviews_v113',{'batch':batch},token))
        except Exception:
            self.retry_at = self.clock()+3600
            raise

    def close(self):
        self.db.close()
