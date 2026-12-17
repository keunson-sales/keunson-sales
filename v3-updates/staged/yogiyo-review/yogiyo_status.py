"""Owner-scoped V3 status writer; does not collect portal data."""
import re

TASK = 'yogiyo.reviews'
EXPR = """async r=>{
 const db=window.__ksRealtimeClient;
 if(!db)return false;
 const {data:a,error:e}=await db.auth.getUser();
 const uid=a?.user?.id;
 const {data:o,error:x}=await db.rpc('store_owner_id');
 if(e||x||!uid||uid!==o)return false;
 const row={...r,owner_id:uid,checked_at:new Date().toISOString()};
 const {data,error}=await db.from('ks_v3_collection_status_v1').upsert(row,{onConflict:'owner_id,task'}).select('task,state,code,checked_at').single();
 return !error&&data?.task===row.task&&data?.state===row.state&&data?.code===row.code&&Date.parse(data?.checked_at)===Date.parse(row.checked_at);
}"""

class YogiyoStatus:
    def __init__(self, get_page, guard, version):
        self.get_page=get_page
        self.guard=guard
        self.version=version
    async def __call__(self, task, state, code, checked=None, new=None, changed=None):
        if task!=TASK or state not in ('ok','error','stopped') or not isinstance(code,str) or not re.fullmatch(r'[A-Z_]{1,100}',code):
            return False
        if any(v is not None and (type(v) is not int or v<0) for v in (checked,new,changed)):
            return False
        try:
            page=await self.get_page()
            await self.guard(page)
            return (await page.evaluate(EXPR,{'task':TASK,'state':state,'code':code,'app_version':self.version,'checked_count':checked,'new_count':new,'changed_count':changed})) is True
        except Exception:
            return False
