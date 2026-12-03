"""Observe validated financial/menu results without adding a source DB query."""
import json, re
from datetime import datetime
from order_review_core import stable_key, CHANNELS

DELIVERY_REVIEW_CHANNELS=CHANNELS-{'pos','kiosk'}

def safe_order_id(value):
    return value if isinstance(value,str) and re.fullmatch(r'[A-Za-z0-9:-]{1,80}',value) else None

def safe_review_time(value):
    try:
        if isinstance(value,str) and datetime.fromisoformat(value).tzinfo is not None:return value
    except ValueError:pass
    return None

def review_amount(value):
    return value if type(value) is int and value>=0 else None

class ReviewObserver:
    def __init__(self,store):
        self.store=store;self.active={};self.left=50
        for key,body in store.db.execute('SELECT key,payload FROM review_outbox'):
            p=json.loads(body)
            if p['status']=='open' and (p['channel'] in ('pos','kiosk') or p['kind']=='menu'):
                self.active[key]={k:v for k,v in p.items() if k!='status'}

    def begin_cycle(self):self.left=50

    def put(self,channel,identity,kind,reason,impact,amount=None,order_id=None,ordered_at=None):
        key=stable_key(channel,identity,kind)
        p=dict(channel=channel,kind=kind,reason=reason,impact=impact,amount=review_amount(amount),order_id=safe_order_id(order_id),ordered_at=safe_review_time(ordered_at))
        if self.active.get(key)==p:return key
        if self.left<=0:return key
        self.store.observe(identity=identity,**p);self.active[key]=p;self.left-=1
        return key

    def close(self,key):
        if key in self.active and self.left>0:
            self.store.resolve(key,verified=True);del self.active[key];self.left-=1

    def source_failed(self,channel):
        self.put(channel,'local-walkin-source','capture','capture_failed','unknown')

    def source_ok(self,channel):
        self.close(stable_key(channel,'local-walkin-source','capture'))

    def delivery(self,failures,valid,conflicts,sale_acks,menu_acks,verify):
        for key,(gross,reason) in failures.items():
            channel,oid,stamp=key
            if channel not in DELIVERY_REVIEW_CHANNELS or stamp[:10]<'2026-12-01':continue
            self.put(channel,json.dumps([oid,stamp],separators=(',',':')),'menu',reason,'included' if key in sale_acks else 'unknown',gross,oid,stamp)
        for k,p in list(self.active.items()):
            if p['kind']!='menu' or p['channel'] not in DELIVERY_REVIEW_CHANNELS:continue
            key=(p['channel'],p['order_id'],p['ordered_at'])
            if self.left>0 and key not in failures and key not in conflicts and key in valid and key in menu_acks and verify(key,valid[key]):self.close(k)

    def walkin(self,unexpected,candidates,verified):
        # Same order/refund group can contain several events. Choose a deterministic
        # representative so a repeated snapshot does not create changing revisions.
        issues={};blocked=set();checks=0;by_oid={r['oid']:r for r in candidates}
        for r in unexpected:
            ch=r.get('source');oid=r.get('oid');identity=oid or r.get('event')
            if ch not in ('pos','kiosk') or not isinstance(identity,str) or not identity:continue
            if oid:blocked.add(oid)
            reason=str(r.get('reason') or r.get('state') or '')
            if reason in ('unresolved_refund','return_review'):kind,code='cancel','unresolved_refund'
            elif reason=='transaction_type_unverified':kind,code='cancel','unknown_cancel'
            elif reason=='duplicate_or_missing_sale':kind,code='duplicate','duplicate_conflict'
            elif reason=='receipt_decode':kind,code='money','encoding'
            elif reason=='not_printed':kind,code='capture','capture_failed'
            elif reason=='missing_receipt_or_amount':kind,code='money','unknown_amount' if not r.get('amount_present') else 'parse_failed'
            elif r.get('source')=='pos' and type(r.get('sale')) is int and type(r.get('card')) is int and type(r.get('cash')) is int and r['card']+r['cash']!=r['sale']:kind,code='money','amount_mismatch'
            else:kind,code='money','parse_failed'
            amount=review_amount(r.get('sale',r.get('amount'))) if kind in ('cancel','duplicate') else None
            entry=(ch,identity,kind,code,'unknown',amount,oid,r.get('ordered_at'))
            k=stable_key(ch,identity,kind);old=issues.get(k)
            priority=lambda x:(x[5] is None,str(x[7] or ''),x[3],x[5] or 0)
            if old is None or priority(entry)<priority(old):issues[k]=entry
        for oid,r in by_oid.items():
            if r.get('state')!='active' or r.get('items') or oid in blocked:continue
            ch=r['source'];k=stable_key(ch,oid,'menu');old=self.active.get(k)
            amt=review_amount(r.get('sale'));stamp=r.get('ordered_at')
            # For an unchanged acknowledged menu-only issue no local ACK reread is needed.
            already=old and old['impact']=='included' and old['amount']==amt and old['ordered_at']==stamp
            included=bool(already)
            if not included and checks<50 and self.left>0:
                checks+=1;included=verified(r)
            issues[k]=(ch,oid,'menu','menu_failed','included' if included else 'unknown',amt,oid,stamp)
        for k,entry in issues.items():self.put(*entry)
        for k,p in list(self.active.items()):
            if self.left<=0:break
            if p['channel'] not in ('pos','kiosk') or k in issues:continue
            oid=p['order_id'];r=by_oid.get(oid)
            if not r or oid in blocked or (p['kind']=='menu' and r.get('state')=='active' and not r.get('items')):continue
            if verified(r):self.close(k)
