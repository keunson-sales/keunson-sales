"""Read-only bridge for the two verified capture databases. Not yet installed."""
from contextlib import closing
import re, sqlite3
from pathlib import Path
from order_review_core import ReviewStore

SOURCES={'baemin':'sales_v11.sqlite','coupang':'coupang_sales_v12.sqlite'}

def inspect_processed(root,store,channel):
    path=Path(root)/'db'/SOURCES[channel]
    if not path.is_file():return 0
    n=0
    with closing(sqlite3.connect(path.resolve().as_uri()+'?mode=ro',uri=True,timeout=5)) as db:
        for digest,filename,status in db.execute('SELECT hash,filename,status FROM processed WHERE filename>=?',('20261201',)):
            if not re.fullmatch('[0-9a-f]{64}',digest):continue
            # Non-customer copies and explicit test receipts are intentionally ignored.
            if status in ('review:not_customer_receipt','review:test_receipt'):continue
            if status in ('saved','duplicate'):
                # Local parse recovery alone does not prove server receipt; leave open.
                continue
            if status=='conflict_review':
                store.observe(channel,digest,'duplicate','duplicate_conflict','unknown');n+=1
            elif status.startswith('review:'):
                reason={'review:encoding':'encoding','review:amount_mismatch':'amount_mismatch'}.get(status,'parse_failed')
                store.observe(channel,digest,'money',reason,'held');n+=1
    return n

def inspect_verified_capture(root,store):
    results={}
    for ch in SOURCES:
        try:results[ch]=inspect_processed(root,store,ch)
        except (OSError,sqlite3.Error,ValueError):
            store.observe(ch,'local-processed-db','capture','capture_failed','unknown');results[ch]=None
    return results

def sync_reviews(store,request,token):
    return store.sync(lambda batch:request('/rest/v1/rpc/ks_sync_order_reviews_v113',{'batch':batch},token))
