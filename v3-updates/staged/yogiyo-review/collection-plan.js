/* Staged pure collection logic. Not wired to production or authorized portal access. */
'use strict';
function mergeWindow(previous, next) {
  if (!Array.isArray(next) || !next.length || new Set(next).size !== next.length || next.some(id => typeof id !== 'string' || !/^\d{5,20}$/.test(id))) throw Error('INVALID_WINDOW');
  if (!previous.length) return [...next];
  const start = previous.indexOf(next[0]);
  if (start < 0) throw Error('ORDER_GAP');
  const overlap = Math.min(previous.length - start, next.length);
  for (let i=0;i<overlap;i++) if(previous[start+i]!==next[i]) throw Error('ORDER_CHANGED');
  const merged = previous.concat(next.slice(overlap));
  if(new Set(merged).size!==merged.length) throw Error('DUPLICATE_ID');
  return merged;
}
function verifiedDays(ids, rows, {atTop=false, complete=false, cutoff=null}={}) {
  if (!atTop) throw Error('TOP_UNVERIFIED');
  const map = new Map();
  for(const r of rows) {
    if(map.has(r.id)) throw Error('DUPLICATE_ROW');
    map.set(r.id,r);
  }
  const groups = new Map(); let prev='9999-99-99';
  for(const id of ids) {
    const r=map.get(id), day=r?.review_date;
    if(!r || typeof day!=='string' || !/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(Date.parse(day)) || new Date(day).toISOString().slice(0,10)!==day || day>prev) throw Error('LATEST_ORDER_UNVERIFIED');
    prev=day;
    if(!groups.has(day)) groups.set(day,[]);
    groups.get(day).push(id);
  }
  const result=[];
  for(const [day, group] of groups) if((complete||day!==prev)&&(!cutoff||day>=cutoff)) result.push({day,ids:group});
  return result;
}
function changedRows(rows, known) {
  return rows.filter(r=>known.get(r.id)!==JSON.stringify(r));
}
const INTERVAL_MS=600000, SYNC_MS=10800000;
function due(now, last, lastSync) {
  return {collect:last===null||now-last>=INTERVAL_MS,sync:lastSync===null||now-lastSync>=SYNC_MS};
}
if(typeof module!=='undefined')module.exports={mergeWindow,verifiedDays,changedRows,due,INTERVAL_MS,SYNC_MS};
