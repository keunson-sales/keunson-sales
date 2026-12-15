(()=>{
 const listener=e=>{
  if(e.source!==window||e.origin!==location.origin)return;
  let message;
  if(e.data?.type==='KS_CAPTURE_V2'&&Array.isArray(e.data.reviews))message={type:'capture',reviews:e.data.reviews};
  else if(e.data?.type==='KS_REVIEW_RESTRICTED')message={type:'reviewRestricted'};
  else return;
  try{
   if(!chrome.runtime?.id){window.removeEventListener('message',listener);return;}
   Promise.resolve(chrome.runtime.sendMessage(message)).catch(()=>{});
  }catch{window.removeEventListener('message',listener);}
 };
 window.addEventListener('message',listener);
})();
