'use strict';
// Staging only; not wired into production. Live screen and durable journal adapters required.
module.exports=(function replyBatchModule() {
  'use strict';
  const same=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.replace(/\r\n/g,'\n').trim()===b.replace(/\r\n/g,'\n').trim();
  const idOk=x=>typeof x==='string'&&/^\d{5,20}$/.test(x);
  // The caller must use an atomic durable claim per owner/store/review, not an in-memory flag.
  // A claim is never released after a possible click; only verified readback may resolve it.
  async function runBatch({jobs,owner,store,verifiedStore,portal,journal,liveVerified=false,approved=false}) {
    if(!liveVerified||!approved||typeof store!=='string'||!/^\d+$/.test(store)||store!==verifiedStore||typeof owner!=='string'||!owner)throw Error('YOGIYO_BATCH_DISABLED');
    if(!Array.isArray(jobs)||!jobs.length||jobs.length>50)throw Error('BATCH_SIZE_INVALID');
    const ids=new Set();
    for(const j of jobs){
      if(!j||j.owner!==owner||j.store!==store||j.platform!=='yogiyo'||j.approved!==true||!idOk(j.id)||ids.has(j.id)||typeof j.text!=='string'||!j.text.trim()||j.text.length>1000||j.text.includes('[사장님 확인 필요]'))throw Error('BATCH_JOB_INVALID');
      ids.add(j.id);
    }
    for(const n of ['guard','find','submitOnce','reload'])if(typeof portal?.[n]!=='function')throw Error('PORTAL_CONTRACT_INVALID');
    for(const n of ['claim','record'])if(typeof journal?.[n]!=='function')throw Error('JOURNAL_CONTRACT_INVALID');
    const attempts=[],results=[];let stopped=false;
    for(const j of jobs){
      if(stopped)break;
      const key={owner,store,platform:'yogiyo',id:j.id};
      try{
        await portal.guard();
        const r=await portal.find(j.id);
        if(!r||r.id!==j.id||!Array.isArray(r.warnings)||r.warnings.length||!['answered','unanswered'].includes(r.reply_status)){
          results.push({id:j.id,code:'REVIEW_UNVERIFIED'});continue;
        }
        if(r.reply_status==='answered'){
          results.push({id:j.id,code:same(r.reply_text,j.text)?'ALREADY_PRESENT':'EXISTING_REPLY_DIFFERENT'});
          attempts.push({j,key,clicked:false});continue;
        }
        // Journal claim must also check current approved job/text and reject all prior in-flight/uncertain attempts.
        if(await journal.claim(key,j)!==true){results.push({id:j.id,code:'CLAIM_REJECTED'});continue;}
        attempts.push({j,key,clicked:true});
        // Any error after claim is ambiguous. Never click again within this batch or on restart.
        const readback=await portal.submitOnce(j);
        if(!readback||readback.id!==j.id||readback.reply_status!=='answered'||!Array.isArray(readback.warnings)||readback.warnings.length||!same(readback.reply_text,j.text))throw Error('SUBMIT_READBACK_UNVERIFIED');
      }catch{
        results.push({id:j.id,code:'NEEDS_RECONCILIATION'});
        stopped=true;
      }
    }
    // Exactly one reload after the batch. Never reload between individual submissions.
    if(attempts.length){
      try{
        await portal.guard();await portal.reload();await portal.guard();
        for(const {j,key,clicked} of attempts){
          try{
            const r=await portal.find(j.id);
            const verified=!!r&&r.id===j.id&&r.reply_status==='answered'&&Array.isArray(r.warnings)&&!r.warnings.length&&same(r.reply_text,j.text);
            if(verified){
              // The journal adapter must commit verified portal text and job result atomically.
              if(await journal.record(key,{code:'VERIFIED',replyText:r.reply_text,job:j})!==true)throw Error('JOURNAL_WRITE_UNVERIFIED');
              results.push({id:j.id,code:'VERIFIED'});
            }else if(clicked){
              await journal.record(key,{code:'NEEDS_RECONCILIATION',job:j});
              results.push({id:j.id,code:'NEEDS_RECONCILIATION'});
            }
          }catch{results.push({id:j.id,code:'NEEDS_RECONCILIATION'});}
        }
      }catch{
        for(const {j} of attempts)results.push({id:j.id,code:'NEEDS_RECONCILIATION'});
      }
    }
    const final=new Map(results.map(r=>[r.id,r]));
    return jobs.map(j=>final.get(j.id)||{id:j.id,code:'NOT_ATTEMPTED'});
  }
  // DOM-only helper derived from the archived pilot. No navigation, no background timers.
  // locate must return the unique review card after bounded traversal; verifyScreen must check owner/store and current portal.
  function makePortal({core,locate,verifyScreen,reload,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
    const guard=async(editorId=null)=>{
      if(location.origin!=='https://ceo.yogiyo.co.kr'||!/^\/reviews\/?$/.test(location.pathname)||await verifyScreen({editorId})!==true)throw Error('SCREEN_UNVERIFIED');
    };
    const cardFor=async id=>{
      await guard();const card=await locate(id);
      if(!card||core.ids(core.txt(card)).length!==1||core.ids(core.txt(card))[0]!==id)return null;
      return card;
    };
    const find=async id=>{const card=await cardFor(id);return card?core.parse(card,id):null;};
    async function submitOnce(j){
      let card=await cardFor(j.id);
      if(!card)throw Error('CARD_NOT_FOUND');
      const row=core.parse(card,j.id);
      if(row.reply_status!=='unanswered'||!Array.isArray(row.warnings)||row.warnings.length)throw Error('REVIEW_CHANGED');
      const open=core.buttons(card,'댓글쓰기');
      if(open.length!==1)throw Error('OPEN_BUTTON_UNVERIFIED');
      open[0].click();await sleep(450);await guard(j.id);
      card=core.cards().get(j.id);
      if(!card||core.ids(core.txt(card)).length!==1||core.ids(core.txt(card))[0]!==j.id)throw Error('EDITOR_CARD_UNVERIFIED');
      const areas=[...card.querySelectorAll('textarea')].filter(core.visible);
      if(areas.length!==1)throw Error('EDITOR_UNVERIFIED');
      const a=areas[0];Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(a,j.text);
      a.dispatchEvent(new Event('input',{bubbles:true}));a.dispatchEvent(new Event('change',{bubbles:true}));
      await sleep(200);await guard(j.id);
      const current=core.cards().get(j.id);
      if(!current||current!==card||!card.contains(a)||a.value!==j.text)throw Error('INPUT_CHANGED');
      const submit=core.buttons(card,'등록');
      if(submit.length!==1)throw Error('SUBMIT_UNVERIFIED');
      submit[0].click();
      for(let n=0;n<24;n++){
        await sleep(500);await guard(j.id);
        const c=core.cards().get(j.id);
        if(c){const r=core.parse(c,j.id);if(r.reply_status==='answered'&&Array.isArray(r.warnings)&&!r.warnings.length&&same(r.reply_text,j.text))return r;}
      }
      throw Error('SUBMIT_READBACK_UNVERIFIED');
    }
    return {guard,find,submitOnce,reload};
  }
  return {runBatch,makePortal};
})();
