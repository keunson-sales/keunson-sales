(function gptBriefModule(){
'use strict';
const $=id=>document.getElementById(id);
const date=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const shift=(d,n)=>new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
const money=n=>n==null||!Number.isFinite(Number(n))?'—':Math.round(Number(n)).toLocaleString('ko-KR')+'원';
const node=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=String(txt);if(cls)n.className=cls;return n};
const brandPaths234={gemini:"M11.04 19.32Q12 21.51 12 24q0-2.49.93-4.68.96-2.19 2.58-3.81t3.81-2.55Q21.51 12 24 12q-2.49 0-4.68-.93a12.3 12.3 0 0 1-3.81-2.58 12.3 12.3 0 0 1-2.58-3.81Q12 2.49 12 0q0 2.49-.96 4.68-.93 2.19-2.55 3.81a12.3 12.3 0 0 1-3.81 2.58Q2.49 12 0 12q2.49 0 4.68.96 2.19.93 3.81 2.55t2.55 3.81",gpt:"M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z"};
function brand234(p){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('class','ksAiBrand234');path.setAttribute('d',brandPaths234[p]);path.setAttribute('fill',p==='gemini'?'#4285f4':'currentColor');svg.append(path);return svg}
window.ksAiBrand236=brand234;
const panel=$('aiView');if(!panel||$('ksAiProviders230'))return;
const bar=node('section',null,'panel ksAiTop230');bar.id='ksAiProviders230';
const h=node('h2','AI 예측 정확도');h.style.margin='0 0 8px';const accHead239=node('div',null,'ksAccHead239'),period239=node('div',null,'ksAccPeriod239');accHead239.append(h,period239);bar.append(accHead239);let accDays239=7;for(const days of [7,30]){const b=node('button','최근 '+days+'일');b.type='button';b.dataset.days=String(days);b.setAttribute('aria-pressed',String(days===7));b.onclick=()=>{accDays239=days;for(const x of period239.children)x.setAttribute('aria-pressed',String(Number(x.dataset.days)===days));refreshAccuracy()};period239.append(b)}
const grid=node('div',null,'ksAiGrid230');bar.append(grid);
const gm=node('button',null,'ksAiMetric230'),gp=node('button',null,'ksAiMetric230');gm.type=gp.type='button';grid.append(gm,gp);
const basis=node('p','최근 30일 · 최초 당일 예측과 완료 매출 비교','hint');bar.append(basis);
const nav=node('div',null,'ksAiNav230');nav.setAttribute('role','group');nav.setAttribute('aria-label','AI 선택');
const gem=node('button'),gpt=node('button');gem.type=gpt.type='button';
for(const [b,p,name] of [[gem,'gemini','Gemini'],[gpt,'gpt','GPT']]){b.append(brand234(p));b.setAttribute('aria-label',name);b.title=name;}
nav.append(gem,gpt);bar.prepend(nav);
const reload=node('button','GPT 브리핑 새로고침','secondary');reload.type='button';
const body=node('section',null,'ksGptBody230');body.hidden=true;
const control=node('div',null,'flex between');control.append(node('h2','GPT 경영 브리핑'),reload);body.append(control);
const status=node('p','이 채팅에서 요청한 브리핑만 표시합니다.','hint');status.setAttribute('role','status');body.append(status);
const content=node('div');body.append(content);
panel.prepend(bar,body);
const sharedSchedule=$('ksBusinessSchedule'),scheduleAnchor=document.createComment('GPT shared schedule');if(sharedSchedule)sharedSchedule.before(scheduleAnchor);
const legacy=[...panel.children].filter(n=>n!==bar&&n!==body);
legacy.forEach(n=>n.classList.add('ksGeminiLegacy230'));
const style=node('style');style.textContent=`
#aiView[data-ks-ai-provider230=gpt]>.ksGeminiLegacy230{display:none!important}
#aiView .ksGptBody230[hidden]{display:none!important}
#aiView .ksAiGrid230{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
#aiView .ksAiMetric230{border:1px solid var(--ks-line,#dce5f1);border-radius:12px;padding:10px;min-width:0;overflow-wrap:anywhere}
#aiView .ksAiMetric230 strong{display:block;font-size:24px;margin:4px 0}
#aiView .ksAiNav230{display:flex;gap:0;border-bottom:1px solid var(--ks-line,#ddd)}
#aiView .ksAiNav230 button{flex:1;min-width:0;border:0!important;box-shadow:none!important;background:transparent!important;color:var(--ks-muted,#64748b)!important;border-radius:0!important}
#aiView .ksAiNav230 button[aria-pressed=true]{color:var(--ks-blue,#2563eb)!important;border-bottom:3px solid var(--ks-blue,#2563eb)!important;font-weight:750}
#aiView .ksGptBody230 .ksBriefText230{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.75}
#aiView .ksGptBody230 .ksBriefSection230{margin:0 0 12px;min-width:0}
#aiView .ksGptBody230 h2{margin:0;font-size:18px}
#aiView .ksGptBody230 h3{font-size:16px;margin:0 0 8px}
#aiView .ksGptBody230 .ksBriefForecast230{font-size:24px;font-weight:750}
#aiView .ksGptBody230 .ksBriefLink230{display:block;overflow-wrap:anywhere;margin:6px 0}
#app #ksGptChannelModes231{display:flex;align-items:center;gap:8px;margin-left:auto}
#app #ksGptChannelModes231 button{background:transparent!important;border:0!important;box-shadow:none!important;border-bottom:2px solid transparent!important;border-radius:0!important;color:var(--ks-muted,#64748b)!important;font-weight:450!important;min-height:44px!important;padding:4px 6px!important;white-space:nowrap}
#app #ksGptChannelModes231 button[aria-pressed=true]{color:var(--ks-blue,#2563eb)!important;border-bottom-color:var(--ks-blue,#2563eb)!important;text-decoration:none!important;font-weight:550!important}
#app #ksGptChannels231 .ksChannelGoal1498{padding:10px 0;border-bottom:1px solid var(--ks-line,#e4e9f1);min-width:0}
#app #ksGptChannels231 .ksChannelGoal1498:last-of-type{border-bottom:0}

#aiView .ksGptBody230 .aiHero44 h2{font-size:24px}#ksGptForecast231 p{margin:6px 0}#ksGptForecast231 .ksBriefText230{white-space:pre-wrap;overflow-wrap:anywhere}

#aiView .ksVisual232{min-width:0}
#aiView .ksVisualLegend232{display:flex;gap:14px;margin:0 0 12px;color:var(--ks-muted,#64748b);font-size:11px}
#aiView .ksVisualLegend232 span:before{content:'';display:inline-block;width:9px;height:9px;border-radius:3px;background:#3182f6;margin-right:5px}
#aiView .ksVisualLegend232 span[data-series="1"]:before{background:#a7bade}
#aiView .ksVisualRow232{display:grid;grid-template-columns:64px minmax(0,1fr);gap:8px;align-items:center;margin:9px 0;font-size:12px}
#aiView .ksVisualRow232>b{overflow-wrap:anywhere;font-size:12px}
#aiView .ksVisualBarRow232{display:grid;grid-template-columns:minmax(0,1fr) 96px;gap:6px;align-items:center;margin:3px 0}
#aiView .ksVisualBarRow232>span{text-align:right;white-space:nowrap;font-size:11px;font-variant-numeric:tabular-nums}
#aiView .ksVisualTrack232{height:10px;background:var(--ks-soft,#edf1f7);border-radius:4px;overflow:hidden}
#aiView .ksVisualTrack232 i{display:block;height:100%;background:#3182f6;border-radius:4px}
#aiView .ksVisualTrack232 i[data-series="1"]{background:#a7bade}
#aiView .ksVisualTrack232 i[data-negative="true"]{background:#dc2626}
#aiView .ksAction232{display:flex;gap:8px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--ks-line,#e2e8f0)}
#aiView .ksActionIcon232{display:grid;place-items:center;flex:0 0 24px;height:24px;border-radius:50%;background:var(--ks-soft,#edf1f7);color:#2563eb;font-weight:bold}
@media(max-width:450px){#aiView .ksVisualRow232{grid-template-columns:50px minmax(0,1fr);gap:5px}#aiView .ksVisualBarRow232{grid-template-columns:minmax(0,1fr) 78px}}


#aiView .ksTable233 table{min-width:0!important;width:100%;table-layout:auto;font-size:12px}
#aiView .ksTable233 th,#aiView .ksTable233 td{font-size:12px;padding:9px 4px;white-space:normal;overflow-wrap:anywhere;vertical-align:middle}
#aiView .ksTable233 .ksUp233{color:#15803d;font-weight:650}
#aiView .ksTrendGrid233{display:grid;gap:5px;margin-top:8px;align-items:end}
#aiView .ksTrendCol233{min-width:0;display:grid;grid-template-rows:20px 95px 32px;gap:4px;align-items:end;text-align:center;font-size:11px}
#aiView .ksTrendTrack233{height:95px;background:var(--ks-soft,#edf1f7);border-radius:6px;display:flex;align-items:flex-end;overflow:hidden}
#aiView .ksTrendTrack233 i{display:block;width:100%;background:#3182f6;border-radius:6px}
#aiView .ksTrendCol233 small{font-size:10px;white-space:pre-line;align-self:start}
#aiView .ksGptBody230 .aiHero44{padding:14px!important}
#aiView .ksGptBody230 .aiHero44 h2{font-size:19px;margin:4px 0}
#aiView .ksGptBody230 .ksBriefText230{font-size:13px;line-height:1.55}


#app #aiView .ksAiTop230{padding:8px 12px!important;margin-bottom:10px!important}
#app #aiView .ksAiTop230 h2{font-size:12px!important;line-height:1.2;margin:7px 0 4px!important}
#app #aiView .ksAiTop230 .ksAiNav230{width:100%;justify-content:flex-start;gap:8px}
#app #aiView .ksAiTop230 .ksAiNav230 button{flex:0 0 64px;min-height:36px!important;padding:5px 12px!important;display:grid;place-items:center}
#app #aiView .ksAiBrand234{width:22px;height:22px;display:inline-block;flex:none;vertical-align:middle}
#app #aiView .ksAiTop230 .ksAiMetric230{display:flex;align-items:center;gap:7px;text-align:left;min-height:42px!important;padding:6px 9px!important;background:var(--ks-surface,#fff)!important;border:1px solid var(--ks-line,#dce5f1)!important;color:inherit!important;box-shadow:none!important;border-radius:9px!important}
#app #aiView .ksAiTop230 .ksAiMetric230 strong{font-size:17px!important;line-height:1.1;margin:0!important;white-space:nowrap}
#app #aiView .ksAiTop230 .ksAiMetric230 .hint{margin:0!important;font-size:10px;line-height:1.2;flex:1}
#app #aiView .ksAiTop230 .ksAiMetric230 .ksAccArrow234{margin-left:auto;color:var(--ks-muted,#64748b)}
#app #aiView .ksAiTop230>p.hint{margin:4px 0 0!important;font-size:10px}
#app #aiView .ksGptBody230 .ksAIWorkspace48{margin-bottom:12px}
#app #aiView .ksGptBody230 .ksAIWorkspace48>.aiHero44{margin:0}
.ksAccDialog234{width:min(94vw,640px);max-height:85vh;overflow:auto;padding:16px!important}
.ksAccDialog234 .ksAccHeader234{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ksAccDialog234 .ksAccRow234{display:grid;grid-template-columns:minmax(65px,1fr) 1fr 1fr 60px;gap:5px;padding:9px 0;border-bottom:1px solid var(--ks-line,#dce5f1);font-size:12px;align-items:center}
.ksAccDialog234 .ksAccRow234>*:not(:first-child){text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
@media(max-width:450px){#app #aiView .ksAiTop230 .ksAiMetric230{gap:4px;flex-wrap:wrap}#app #aiView .ksAiTop230 .ksAiMetric230 .hint{flex-basis:100%;order:4}#app #aiView .ksAiTop230 .ksAiBrand234{width:19px;height:19px}.ksAccDialog234 .ksAccRow234{font-size:11px;grid-template-columns:minmax(55px,1fr) 1fr 1fr 42px}}

#app #aiView .ksGptBody230 .ksAIWorkspace48 .aiHero44{min-height:0!important;padding:14px!important}
#app #aiView .ksGptBody230 .ksAIWorkspace48 .aiHero44 small{display:block;margin:8px 0 3px;font-size:11px;opacity:.9}
#app #aiView .ksBriefGroup236,#app #aiView .ksBriefKey236{padding:12px!important;margin:0 0 10px!important}
#app #aiView .ksBriefGroup236 h3,#app #aiView .ksBriefKey236 h3{font-size:15px!important;margin:0 0 7px!important}
#app #aiView .ksBriefTiles236{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
#app #aiView .ksBriefTile236{display:flex!important;align-items:center;justify-content:space-between;gap:7px;text-align:left!important;min-height:44px!important;padding:9px!important;border:1px solid var(--ks-line,#dce5f1)!important;border-radius:8px!important;background:var(--ks-surface,#fff)!important;color:var(--ks-text,#17243b)!important;box-shadow:none!important;overflow-wrap:anywhere}
#app #aiView .ksBriefTile236 strong{font-size:12px;line-height:1.4;font-weight:650}
#app #aiView .ksBriefTile236 span{color:#3182f6;font-size:18px}
#app #aiView .ksBriefOpen236{border:0!important;background:transparent!important;box-shadow:none!important;padding:5px!important;min-height:32px!important;font-size:12px!important;color:#3182f6!important}
#app #aiView .aiHero44 .ksBriefOpen236{color:white!important;text-decoration:underline}
#app #aiView .ksBriefKeyGrid236{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}
#app #aiView .ksBriefKeyItem236{padding:8px;background:var(--ks-soft,#f4f6fa);border-radius:8px;min-width:0;overflow-wrap:anywhere}
#app #aiView .ksBriefKeyItem236 small{display:block;font-size:11px;color:var(--ks-muted,#64748b)}
#app #aiView .ksBriefKeyItem236 strong{display:block;font-size:16px;margin-top:3px}
.ksBriefDialog236{width:min(94vw,760px)!important;max-height:88dvh;overflow:auto;padding:14px!important;box-sizing:border-box;color:var(--ks-text,#17243b);background:var(--ks-surface,#fff)}
.ksBriefDialogHead236{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}
.ksBriefDialogHead236 h3{margin:0;font-size:16px}
.ksBriefDialog236 .ksBriefText230{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.65;font-size:13px}
.ksBriefDialog236 .ksBriefField236{margin:7px 0}.ksBriefDialog236 li{margin:5px 0}
.ksBriefDialog236 .ksTable233{overflow:auto;padding:8px!important}.ksBriefDialog236 table{width:100%;min-width:0;font-size:12px}.ksBriefDialog236 td,.ksBriefDialog236 th{padding:7px 4px;white-space:normal;overflow-wrap:anywhere}
.ksBriefDialog236 .ksVisualRow232{display:grid;grid-template-columns:64px minmax(0,1fr);gap:8px;align-items:center;margin:9px 0;font-size:12px}
.ksBriefDialog236 .ksVisualBarRow232{display:grid;grid-template-columns:minmax(0,1fr) 92px;gap:5px;align-items:center;margin:3px 0}.ksBriefDialog236 .ksVisualTrack232{height:10px;background:#edf1f7;border-radius:4px;overflow:hidden}.ksBriefDialog236 .ksVisualTrack232 i{display:block;height:100%;background:#3182f6}.ksBriefDialog236 .ksVisualTrack232 i[data-series="1"]{background:#a7bade}.ksBriefDialog236 .ksVisualTrack232 i[data-negative="true"]{background:#dc2626}.ksBriefDialog236 .ksVisualLegend232{display:flex;gap:10px;font-size:11px}.ksBriefDialog236 .ksVisualLegend232 span:before{content:'';display:inline-block;width:8px;height:8px;background:#3182f6;margin-right:4px}.ksBriefDialog236 .ksVisualLegend232 span[data-series="1"]:before{background:#a7bade}
.ksBriefDialog236 .ksTrendGrid233{display:grid;gap:4px;align-items:end}.ksBriefDialog236 .ksTrendCol233{min-width:0;display:grid;grid-template-rows:20px 95px 32px;gap:3px;text-align:center;font-size:11px}.ksBriefDialog236 .ksTrendTrack233{height:95px;background:#edf1f7;display:flex;align-items:flex-end}.ksBriefDialog236 .ksTrendTrack233 i{display:block;width:100%;background:#3182f6}.ksBriefDialog236 .ksTrendCol233 small{white-space:pre-line;font-size:10px}.ksBriefDialog236 .ksBriefLink230{display:block;overflow-wrap:anywhere;margin:7px 0}
@media(max-width:600px){#app #aiView .ksBriefKeyGrid236{grid-template-columns:repeat(2,minmax(0,1fr))}#app #aiView .ksBriefTile236{padding:7px!important}#app #aiView .ksBriefKeyItem236 strong{font-size:15px}}

#app #aiView .ksBriefFocus237{padding:12px!important;margin:0 0 10px!important}
#app #aiView .ksBriefFocus237 h3{font-size:16px!important;margin:0!important}
#app #aiView .ksBriefFocus237>.hint{font-size:10px!important;line-height:1.4;margin:7px 0 0!important}
#app #aiView .ksBriefFocusRow237{display:flex!important;align-items:center;justify-content:space-between;gap:8px;width:100%!important;text-align:left!important;padding:10px 2px!important;margin:0!important;border:0!important;border-bottom:1px solid var(--ks-line,#e2e8f0)!important;border-radius:0!important;background:transparent!important;color:var(--ks-text,#17243b)!important;box-shadow:none!important;white-space:normal!important}
#app #aiView .ksBriefFocusRow237>div{min-width:0;flex:1}
#app #aiView .ksBriefFocusTop237{display:flex;align-items:center;gap:7px;flex-wrap:wrap}
#app #aiView .ksBriefFocusTop237 strong{font-size:14px;line-height:1.45}
#app #aiView .ksBriefFocusTag237{font-size:10px;color:#9a3412;background:#fff1e6;border-radius:4px;padding:2px 5px;white-space:nowrap}
#app #aiView .ksBriefFocusTag237[data-kind="change"]{color:#1d4ed8;background:#e9f1ff}
#app #aiView .ksBriefFocusText237{font-size:12px!important;font-weight:450;line-height:1.5;margin:4px 0 0!important;color:var(--ks-muted,#475569)!important;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
#app #aiView .ksBriefFocusArrow237{color:#3182f6;font-size:20px;flex:none}
#app #aiView .ksBriefWorkspace237{display:grid!important;grid-template-columns:minmax(0,1fr) minmax(0,1fr)!important;gap:14px!important;align-items:start!important}
#app #aiView .ksBriefStrategy238,#app #aiView .ksBriefChannels238{min-width:0}
#app #aiView .ksBriefStrategy238>.aiHero44{margin:0 0 10px!important}
#app #aiView .ksBriefChannels238{display:block!important}
#app #aiView .ksBriefChannels238>.panel{margin:0!important}
@media(max-width:999px){#app #aiView .ksBriefWorkspace237{grid-template-columns:minmax(0,1fr)!important;gap:10px!important}#app #aiView .ksBriefChannels238{grid-row:1}#app #aiView .ksBriefStrategy238{grid-row:2}}
#app #aiView .ksBriefWorkspace237 .aiHero44{min-height:0!important}
#app #aiView .ksBriefOptional237{padding:10px 12px!important;margin:0 0 8px!important}
#app #aiView .ksBriefOptional237>summary{font-size:13px;cursor:pointer;font-weight:650}
#app #aiView .ksBriefOptional237>.panel{padding:0!important;margin-top:9px!important;box-shadow:none!important}
#app #aiView .ksBriefAll237{width:100%!important;background:transparent!important;color:#3182f6!important;border:1px solid var(--ks-line,#dce5f1)!important;box-shadow:none!important;padding:9px!important;min-height:38px!important;font-size:12px!important}
.ksBriefDialog236 .ksBriefAllFold237{border-bottom:1px solid var(--ks-line,#e2e8f0);padding:8px 0}
.ksBriefDialog236 .ksBriefAllFold237>summary{font-size:13px;font-weight:650;cursor:pointer;padding:4px 0}
.ksBriefDialog236 .ksBriefAllFold237>div{margin-top:8px}
.ksBriefDialog236 .ksBriefFocusDetail237{border-bottom:1px solid var(--ks-line,#e2e8f0);padding:9px 0}
.ksBriefDialog236 .ksBriefFocusDetail237 h4{font-size:12px;color:var(--ks-muted,#64748b);margin:0 0 5px}

#app #aiView .ksAccHead239{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:5px 0}
#app #aiView .ksAccHead239 h2{margin:0!important}
#app #aiView .ksAccPeriod239{display:flex;gap:3px}
#app #aiView .ksAccPeriod239 button{padding:4px 8px!important;min-height:30px!important;font-size:11px!important;border:0!important;border-radius:6px!important;background:transparent!important;color:#64748b!important;box-shadow:none!important}
#app #aiView .ksAccPeriod239 button[aria-pressed=true]{background:#e9f1ff!important;color:#2563eb!important;font-weight:700!important}
.ksAccDialog234 .ksAccClickable239{width:100%;background:transparent!important;color:inherit!important;text-align:left!important;border:0!important;border-bottom:1px solid #e2e8f0!important;border-radius:0!important;box-shadow:none!important;padding:9px 0!important;font-weight:450;min-height:38px}
.ksAccDialog234 .ksAccClickable239 b{font-size:12px;text-align:left}
.ksAccDialog234 .ksAccTable239{overflow:auto}
.ksAccDialog234 .ksAccTable239 table{min-width:0;width:100%;font-size:11px;white-space:nowrap}
.ksAccDialog234 .ksAccTable239 td,.ksAccDialog234 .ksAccTable239 th{padding:7px 4px;text-align:right}
.ksAccDialog234 .ksAccTable239 td:first-child,.ksAccDialog234 .ksAccTable239 th:first-child{text-align:left}
`;document.head.append(style);
let gptMode='today';
let provider='gemini',meta=[],context=null,owner='',loadEpoch=0,loadedAt=0,loading=false,latestRows=[],detailsLoaded=false;
let accRecords234={gemini:[],gpt:[]},channelCache234=null,channelFlight239=null;
const keys239=['baemin','coupang','yogiyo','ddangyo','delivery_special','naver','walkin'];
function validChannels234(g,total,keys=keys239){return !!g&&Number.isSafeInteger(total)&&total>=0&&keys.every(k=>Number.isSafeInteger(g[k])&&g[k]>=0)&&keys.reduce((v,k)=>v+g[k],0)===total}
function summary239(rows,mode='wape'){
 const n=rows.length,pred=rows.reduce((s,r)=>s+r.pred,0),actual=rows.reduce((s,r)=>s+r.actual,0),abs=rows.reduce((s,r)=>s+Math.abs(r.pred-r.actual),0),nonzero=rows.filter(r=>r.actual>0);
 const e=mode==='mape'?(nonzero.length?nonzero.reduce((s,r)=>s+Math.abs(r.pred-r.actual)/r.actual*100,0)/nonzero.length:null):actual>0?abs/actual*100:null;
 return {n,pred,actual,abs,mae:n?abs/n:null,zero:n-nonzero.length,error:e,accuracy:e===null?null:Math.max(0,100-e)};
}
const percent239=v=>v==null?'—':v.toFixed(1)+'%';
function metric(el,name,records){const v=summary239(records,'mape'),p=name==='Gemini'?'gemini':'gpt';el.setAttribute('aria-label',name+' 예측 정확도 상세');el.title=name+' 예측 정확도 상세';el.replaceChildren(brand234(p),node('strong',percent239(v.accuracy)),node('div',v.n?v.n+'/'+accDays239+'일 · 오차 '+percent239(v.error)+(v.n<3?' · 표본 부족':''):'집계 전','hint'),node('span','›','ksAccArrow234'))}
function channelActual239(data,d,k){
 const v=data?.dayMap?.get(d)||data?.historyMap?.get(d);
 if(!(v?.saleCount>0)||!Number.isFinite(v.sales)||v.sales<=0)return null;
 const a=v.channels?.[k]?.sales;
 if(Number.isFinite(a)&&a>=0)return {actual:a,inferred:false};
 // For completed observed store days after live collection began, absent channel is zero collected sales.
 // This is not proof of platform-side completeness; distinguish from an explicit zero.
 if(d>='2026-12-01'&&v.channels&&a==null)return {actual:0,inferred:true};
 return null;
}
async function snapshots239(uid,now){
 const key=uid+'|'+now;if(channelCache234?.key===key&&Date.now()-channelCache234.at<300000)return channelCache234.rows;if(channelFlight239?.key===key)return channelFlight239.job;
 const db=window.__ksSharedDb;if(!db)throw Error('DB unavailable');
 const job=(async()=>{const r=await db.from('ks_ai_channel_forecast_v14239').select('forecast_date,provider,total,baemin,coupang,yogiyo,ddangyo,delivery_special,naver,walkin,source').eq('owner_id',uid).gte('forecast_date',shift(now,-30)).lt('forecast_date',now);if(r.error)throw r.error;const rows=r.data||[];if(context?.data?.owner===uid)channelCache234={key,at:Date.now(),rows};return rows})();
 channelFlight239={key,job};try{return await job}finally{if(channelFlight239?.job===job)channelFlight239=null}
}
function detail239(dlg,host,title,rows,mode,back){
 host.replaceChildren();const btn=node('button','‹ 플랫폼 목록','secondary');btn.type='button';btn.onclick=back;host.append(btn,node('h4',title));const v=summary239(rows,mode);
 host.append(node('p','비교 '+v.n+'일 · 예상 '+money(v.pred)+' / 실적 '+money(v.actual)+' · 절대오차 합계 '+money(v.abs)+' · 일평균 오차 '+money(v.mae),'hint'));
 if(!rows.length){host.append(node('p','공용 예측 기록과 완료 매출이 함께 있는 날짜가 없습니다.','hint'));return}
 const wrap=node('div',null,'ksAccTable239'),t=node('table'),thead=node('thead'),hr=node('tr');for(const x of ['날짜','예상','실적','차이','정확도'])hr.append(node('th',x));thead.append(hr);t.append(thead);const body=node('tbody');
 for(const r of [...rows].sort((a,b)=>b.date.localeCompare(a.date))){const tr=node('tr'),diff=r.pred-r.actual;for(const x of [r.date.slice(5),money(r.pred),money(r.actual)+(r.inferred?'*':''),(diff>0?'+':'')+money(diff),r.actual>0?percent239(Math.max(0,100-Math.abs(diff)/r.actual*100)):'—'])tr.append(node('td',x));body.append(tr)}t.append(body);wrap.append(t);host.append(wrap);
 host.append(node('p','차이 = 예상 − 실제. 일별 정확도는 실제 매출이 0원이면 산정하지 않지만 기간 절대오차에는 포함합니다.'+(rows.some(r=>r.inferred)?' * 수집된 매출 0원(해당 채널 행 없음), 플랫폼 원본 미대조.':'')+(rows.some(r=>r.source?.endsWith('shared'))?' 최초 공용 저장값 기준이며 저장 시작 전 최초 채널 배분은 확인할 수 없습니다.':''),'hint'));
}
async function showAccuracy234(p){
 const data=context?.data,uid=data?.owner||'',name=p==='gemini'?'Gemini':'GPT',records=[...(accRecords234[p]||[])],now=date(),days=accDays239,shared=window.ksGptCommon231;
 const dlg=node('dialog',null,'ksAccDialog234'),head=node('div',null,'ksAccHeader234'),title=node('h3',name+' 예측 정확도 · 최근 '+days+'일'),close=node('button','닫기','secondary');close.type='button';close.onclick=()=>dlg.close();head.append(title,close);dlg.append(head);
 const note=node('p','당일 제외 · 전체는 일별 MAPE, 플랫폼은 기간 WAPE · 행 클릭 시 일별 산출 근거','hint'),out=node('div');dlg.append(note,out);dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.append(dlg);dlg.showModal();
 if(!uid||!shared){out.textContent='비교 자료 조회 대기';return}
 let stored=[],readError=false;try{out.textContent='공용 플랫폼 예측 이력 조회 중';stored=await snapshots239(uid,now)}catch{readError=true}
 if(!dlg.isConnected||context?.data?.owner!==uid){if(dlg.open)dlg.close();return}
 const all=[];
 const render=()=>{out.replaceChildren();const header=node('div',null,'ksAccRow234');for(const label of ['플랫폼','정확도','일평균 오차','비교일'])header.append(node('b',label));out.append(header);
 function addRow(label,rows,mode){const v=summary239(rows,mode),b=node('button',null,'ksAccRow234 ksAccClickable239');b.type='button';b.append(node('b',label+' ›'),node('strong',v.actual===0&&v.n?'매출 없음':percent239(v.accuracy)),node('span',money(v.mae)),node('span',v.n+'/'+days+'일'));b.title=v.n?(mode==='wape'?'기간 오차율 '+percent239(v.error):'평균 오차율 '+percent239(v.error))+' · '+v.zero+'일 0원'+(v.n<3?' · 표본 부족':''):'자료 없음';b.onclick=()=>detail239(dlg,out,label+' · 일별 산출 근거',rows,mode,render);out.append(b)}
 addRow('전체 매출',records,'mape');
 for(const k of Object.keys(shared.names)){const rows=[];for(const rec of records){const snap=stored.find(x=>x.provider===p&&x.forecast_date===rec.date&&x.total===rec.pred);const actual=channelActual239(data,rec.date,k);if(snap&&actual&&validChannels234(snap,rec.pred))rows.push({date:rec.date,pred:snap[k],actual:actual.actual,inferred:actual.inferred,source:snap.source})}all.push(rows.length);addRow(shared.names[k],rows,'wape')}
 out.append(node('p','플랫폼 정확도 = max(0, 100 − 기간 절대오차 합계 ÷ 기간 실제매출 합계 × 100). 기간 실적 0원은 정확도 미산정. 소액 채널은 정확도와 일평균 오차금액을 함께 보세요.','hint'));
 out.append(node('p','수집 매출이 있는 완료일의 미기록 채널은 2026-12-01 이후 수집 기준 0원으로 처리합니다. 실제 플랫폼 미수집 여부는 별도 확인이 필요합니다. 채널별 최초 공용 기록은 12/10부터 순차 축적됩니다.','hint'));
 if(readError)out.append(node('p','공용 플랫폼 예측 조회 실패 · 다시 열어 주세요.','hint'));else if(!all.some(Boolean))out.append(node('p','완료된 공용 채널 예측 비교일 없음 · 신규 기록 축적 중. 과거 브라우저 기록은 최초값 검증이 안 되어 제외했습니다.','hint'));
 };
 render();
}
gm.onclick=()=>showAccuracy234('gemini');gp.onclick=()=>showAccuracy234('gpt');
function refreshAccuracy(){
 const now=date(),from=shift(now,-accDays239),data=context?.data;
 const records=(rows)=>rows.filter(r=>r.date>=from&&r.date<now&&r.pred!=null&&Number.isFinite(Number(r.pred))&&Number(r.pred)>=0).map(r=>{const v=data?.dayMap?.get(r.date)||data?.historyMap?.get(r.date),actual=Number(v?.sales);return v?.saleCount>0&&actual>0&&Number.isFinite(actual)?{date:r.date,pred:Number(r.pred),actual}:null}).filter(Boolean);
 const a=records((context?.history||[]).map(r=>({date:r.date,pred:r.ai}))),b=records(meta.map(r=>({date:r.brief_date,pred:r.first_forecast_sales})));
 const days=new Set(a.filter(r=>b.some(q=>q.date===r.date)).map(r=>r.date));accRecords234={gemini:days.size?a.filter(r=>days.has(r.date)):a,gpt:days.size?b.filter(r=>days.has(r.date)):b};
 metric(gm,'Gemini',accRecords234.gemini);metric(gp,'GPT',accRecords234.gpt);basis.textContent='최근 '+accDays239+'일 · '+(days.size?'동일 비교일 '+days.size+'일':'공통 비교일 없음 · 각 AI 별도 집계');basis.title='전체 정확도 = max(0, 100 − 일별 평균 절대오차율). 플랫폼은 기간 WAPE.';
}
function section(title,value){
 const el=node('section',null,'panel ksBriefSection230');el.append(node('h3',title));
 if(value==null||value===''||(Array.isArray(value)&&!value.length))el.append(node('p','분석 자료 미등록','hint'));
 else if(Array.isArray(value)){const ul=node('ul');for(const item of value)ul.append(node('li',typeof item==='string'?item:JSON.stringify(item),'ksBriefText230'));el.append(ul)}
 else el.append(node('div',typeof value==='string'?value:JSON.stringify(value,null,2),'ksBriefText230'));
 content.append(el);return el;
}
function openGptExplain241(p,d,index,label,target,actual,prior){
 const api=window.ksForecastExplain241;if(!api)return;const m=api.money;
 api.open(label,target,actual,ui=>{
 const {p:line,section,table}=ui,f=index===0?prior?.payload?.forecast||{}:p.forecast||{},day=index===0?shift(d,-1):d;
 if(!Number.isFinite(target)){line('저장된 예측 자료가 없습니다.','hint');return}
 if(index===0||index===1){
 if(f.sales!==target){line('표시된 최초 예측값과 현재 저장된 설명이 일치하지 않아 상세 근거를 표시할 수 없습니다.','hint');return}
 section('저장된 예측 근거');line(day+' · '+(f.as_of||f.basis||'저장 시점 정보 미등록'));if(f.basis&&f.as_of)line(f.basis);
 if(f.summary||f.short_summary)line(f.summary||f.short_summary);else line('상세 판단 근거 미등록','hint');
 if(Array.isArray(f.range)&&f.range.length===2&&f.range.every(Number.isFinite))line('전망 범위 '+m(f.range[0])+' ~ '+m(f.range[1]));
 const ch=f.channels||f.channel_daily?.[day];if(validChannels234(ch,target)){section('플랫폼별 구성');table(['플랫폼','예상액'],keys239.map(k=>[window.ksGptCommon231?.names?.[k]||k,m(ch[k])]))}
 line('당시 GPT에 저장된 설명입니다. 최초 배분과 설명이 나중에 수정되었는지는 확인되지 않을 수 있습니다.','hint');return
 }
 if(index===2){
 section('월 예상매출 근거');if(f.month_summary)line(f.month_summary);
 const end=d.slice(0,7)+'-'+String(new Date(Number(d.slice(0,4)),Number(d.slice(5,7)),0).getDate()).padStart(2,'0'),days=[];for(let t=d;t<=end;t=shift(t,1))days.push(t);
 const rows=days.map(t=>[t,f.daily_sales?.[t]??(t===d?f.sales:null)]),complete=rows.every(r=>Number.isFinite(r[1])),rest=complete?rows.reduce((s,r)=>s+r[1],0):null;
 table(['구분','금액'],[['오늘~월말 저장 예측 합계',m(rest)],['월 예상액에서 잔여 전망을 뺀 금액',m(Number.isFinite(rest)?target-rest:null)],['월 예상매출',m(target)]]);
 line('두 번째 금액은 저장 월 예상액에서 일별 전망 합계를 뺀 역산값이며, 당시 완료 실적 원본과 동일한지는 별도 확인이 필요합니다. GPT 월 예측은 브리핑 저장 시점 기준입니다.','hint');section('일별 예상매출');table(['날짜','예상액'],rows.map(r=>[r[0].slice(5),m(r[1])]));return
 }
 section('저장된 예상손익 근거');table(['항목','금액'],[['월 예상매출',m(f.month_sales)],['월 예상 잠정손익',m(target)],['예상 손익률',Number.isFinite(f.month_sales)&&f.month_sales>0?(100*target/f.month_sales).toFixed(1)+'%':'—']]);
 if(f.profit_summary||f.month_profit_summary)line(f.month_profit_summary||f.profit_summary);else line('월 손익의 원가·인건비·정산·운영비 세부 금액은 이 브리핑에 별도로 저장되지 않았습니다. 임의로 비용을 역산해 배분하지 않습니다.','hint');
 if(f.summary)line(f.summary);if(f.month_summary)line(f.month_summary);
 line('GPT 예상 손익은 저장된 브리핑 값이며 프로그램의 실시간 Gemini 잠정손익 계산과 기준이 다를 수 있습니다.','hint');
 });
}
function renderGptCommon(p,d){
 const data=context?.data?.owner===owner?context.data:null;
 const actualDay=day=>{const v=data?.dayMap?.get(day)||data?.historyMap?.get(day);return v?.saleCount>0&&Number.isFinite(v.sales)?v.sales:null};
 const y=shift(d,-1),f=p.forecast||{},prior=latestRows.find(r=>r.brief_date===y),v=Number.isFinite(f.sales)?f.sales:null;
 const monthly=data?.actualPeriod?.(d),hasActual=data&&[...data.dayMap].some(([day,val])=>day.startsWith(d.slice(0,7))&&day<=d&&val.saleCount>0);
 const monthActual=hasActual?monthly?.homeSales:null,profitActual=hasActual?monthly?.homeDifference:null;
 const hero=node('section',null,'panel aiHero44');hero.append(node('small','오늘의 경영 브리핑'),node('h2','오늘 매장 운영 전략'),node('div',typeof p.today==='string'&&p.today?p.today.slice(0,140)+(p.today.length>140?'…':''):'오늘 GPT 브리핑 미등록','ksBriefText230'));if(p.yesterday)hero.append(node('small','어제 핵심 결과'),node('div',String(p.yesterday).slice(0,180)+(String(p.yesterday).length>180?'…':''),'ksBriefText230'));if(p.today||p.yesterday){const more=node('button','경영 브리핑 전문 보기 ›','ksBriefOpen236');more.type='button';more.onclick=()=>openBrief236('경영 브리핑',host=>{appendValue236(host,'어제 경영 결과',p.yesterday);appendValue236(host,'오늘 운영 전략',p.today)});hero.append(more)}
 const cards=node('div',null,'aiGrid44');content.append(cards);
 const items=[['어제 GPT 예상 매출',prior?.first_forecast_sales??prior?.payload?.forecast?.sales,'당시 저장된 종일 예측',actualDay(y),'최종 실적'],['오늘 GPT 예상 매출',v,'GPT 독립 종일 예측',actualDay(d),'현재 실적'],['월 GPT 예상 매출',f.month_sales,'완료 실적 + 잔여 기간 GPT 전망',monthActual,'현재 월 누적 매출'],['월 GPT 예상 잠정손익',f.month_profit,'비용·정산율·추정 자료 반영',profitActual,'현재 월 잠정손익']];
 for(const [index,[label,target,hint,actual,actualLabel]] of items.entries()){
 const card=node('div',null,'aiCard44 ksGoal1495');card.dataset.kind=index===3?'profit':'sales';
 if(index===2){const head=node('div',null,'ksGoalHead193'),link=node('button','예측 변화 이력 보기 ›','ksGoalHistory193');link.type='button';link.onclick=()=>{
 const dlg=node('dialog',null,'ksGptMonth285'),head=node('div',null,'ksGptMonthHead285'),title=node('h3','GPT 월 예상매출 변화 이력');const close=node('button','닫기','secondary');close.type='button';close.onclick=()=>dlg.close();head.append(title,close);dlg.append(head);
 const tbl=node('table'),thead=node('thead'),tr=node('tr');for(const v of ['예측일','월 예상 매출'])tr.append(node('th',v));thead.append(tr);tbl.append(thead);const tb=node('tbody');for(const r of meta.filter(x=>x.brief_date.startsWith(d.slice(0,7))).sort((a,b)=>b.brief_date.localeCompare(a.brief_date))){const row=node('tr');row.append(node('td',r.brief_date),node('td',money(r.month_sales)));tb.append(row)}tbl.append(tb);tbl.classList.add('ksDlgFit285');dlg.append(tbl);dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.append(dlg);dlg.showModal();
 };head.append(node('small',label),link);card.append(head)}else card.append(node('small',label));
 card.append(node('strong',money(target)),node('p',hint,'hint'),node('small',actualLabel,'ksGoalActualLabel1495'),node('b',money(actual),'ksGoalActual1495'));
 const pct=Number.isFinite(actual)&&Number.isFinite(target)&&target>0?actual/target*100:null,done=pct!==null&&pct>=100;card.classList.toggle('ksGoalDone1495',done);card.classList.toggle('ksGoalMiss1498',index===0&&pct!==null&&pct<100);
 const row=node('div',null,'ksGoalRow1495');row.append(node('span',index===3?'손익 달성률':'매출 달성률'),node('b',pct===null?'—':pct.toFixed(1)+'%'));const track=node('div',null,'ksGoalTrack1495'),fill=node('i');fill.style.width=(pct===null?0:Math.min(100,Math.max(0,pct)))+'%';track.append(fill);card.append(row,track);if(pct!==null)card.append(node('small',done?'목표 달성 · 초과 '+money(actual-target):'목표까지 '+money(target-actual),'hint'));window.ksForecastExplain241?.bind(card,()=>openGptExplain241(p,d,index,label,target,actual,prior));cards.append(card)
 }
 if(provider==='gpt'&&sharedSchedule){const fold=node('details',null,'panel ksBriefOptional237');fold.append(node('summary','경영일정 · 등록 정보 보기'),sharedSchedule);content.append(fold)}
 const detail=node('section',null,'panel');detail.id='ksGptForecast231';detail.append(node('h2','GPT AI 매출 예측'));
 const todayBox=node('div',null,'forecast-today40');if(Number.isFinite(v)){todayBox.append(node('b','당일 예측 고정 · '+money(v)));if(Array.isArray(f.range)&&f.range.length===2&&f.range.every(Number.isFinite))todayBox.append(node('p','전망 범위 '+money(f.range[0])+' ~ '+money(f.range[1]),'hint'));if(f.short_summary)todayBox.append(node('p',f.short_summary,'ksBriefText230'));detail.append(todayBox)}
 if(f.summary||f.month_summary){const more=node('button','예측 근거 보기 ›','ksBriefOpen236');more.type='button';more.onclick=()=>openBrief236('예측 근거',host=>{appendValue236(host,'일별 예측',f.summary);appendValue236(host,'월간 예측',f.month_summary)});detail.append(more)}
 const cols=node('div',null,'aiCols44'),cp=node('section',null,'panel'),head=node('div',null,'ksChannelHead1498'),toolbar=node('div');toolbar.id='ksGptChannelModes231';toolbar.setAttribute('role','group');head.append(node('h2','플랫폼별 예상매출 달성 현황'),toolbar);cp.append(head);
 const host=node('div');host.id='ksGptChannels231';cp.append(host);cols.append(cp);const workspace=node('div',null,'ksAIWorkspace48 ksBriefWorkspace237');const strategy=node('div',null,'ksBriefStrategy238');strategy.append(hero);cols.classList.add('ksBriefChannels238');workspace.append(strategy,cols);cards.after(workspace);
 for(const [mode,label] of [['yesterday','어제'],['today','오늘'],['week','이번 주']]){const b=node('button',label);b.type='button';b.dataset.mode=mode;b.onclick=()=>{gptMode=mode;drawGptChannels(host,toolbar,p,d)};toolbar.append(b)}
 drawGptChannels(host,toolbar,p,d);
}
function drawGptChannels(host,toolbar,p,d){
 const shared=window.ksGptCommon231,channelNames1498=shared?.names||{baemin:'배민',coupang:'쿠팡이츠',yogiyo:'요기요',ddangyo:'땡겨요',delivery_special:'배달특급',naver:'네이버',walkin:'포장주문'},channelLogos1498=shared?.logos||{},channelKeys1498=Object.keys(channelNames1498);
 const channelMode1498=gptMode,yesterday=shift(d,-1),monday=shift(d,-((new Date(d+'T00:00:00Z').getUTCDay()+6)%7)),sunday=shift(monday,6);
 for(const b of toolbar.children)b.setAttribute('aria-pressed',String(b.dataset.mode===gptMode));host.replaceChildren();
 const data=context?.data?.owner===owner?context.data:null;
 const a=gptMode==='yesterday'?yesterday:gptMode==='week'?monday:d,b=gptMode==='yesterday'?yesterday:d;
 const actual=shared?.actual(data,a,b)||{values:{}};
 const valid=(g,total)=>g&&Number.isSafeInteger(total)&&total>=0&&channelKeys1498.every(k=>Number.isSafeInteger(g[k])&&g[k]>=0)&&channelKeys1498.reduce((s,k)=>s+g[k],0)===total;
 const forDay=day=>{
 const row=latestRows.find(r=>r.brief_date===day),f=row?.payload?.forecast||{},current=p.forecast||{};
 if(day<=d){const g=f.channels||f.channel_daily?.[day];return valid(g,f.sales)?g:null}
 const g=current.channel_daily?.[day];return valid(g,current.daily_sales?.[day])?g:null
 };
 let goals=null,coverage=0,required=gptMode==='week'?7:1;
 if(gptMode==='week'){const total=Object.fromEntries(channelKeys1498.map(k=>[k,0]));for(let day=monday;day<=sunday;day=shift(day,1)){const g=forDay(day);if(!g)continue;coverage++;for(const k of channelKeys1498)total[k]+=g[k]}if(coverage===required)goals=total}
 else{goals=forDay(a);coverage=goals?1:0}
 const fmt=v=>Number.isFinite(v)?Math.round(v).toLocaleString('ko-KR')+'원':'—',add=(par,tag,cls,txt)=>{const e=node(tag,txt,cls);par.append(e);return e};
  for(const k of channelKeys1498){const target=goals?.[k],v=actual.values[k],ratio=Number.isFinite(v)&&Number.isFinite(target)&&target>0?v/target*100:null,extra=target===0&&Number.isFinite(v)&&v>0,done=extra||ratio!==null&&ratio>=100,failed=channelMode1498==='yesterday'&&ratio!==null&&ratio<100;const row=add(host,'div','ksChannelGoal1498');row.dataset.result=done?'done':failed?'failed':'';const top=add(row,'div','ksChannelTop1498'),brand=add(top,'span','ksChannelBrand1498');if(channelLogos1498[k]){const img=add(brand,'img','ksChannelLogo1498');img.alt=channelNames1498[k]+' 로고';img.src=channelLogos1498[k];img.loading='lazy';img.referrerPolicy='no-referrer';img.onerror=()=>{img.hidden=true;brand.classList.add('ksLogoMissing1498')}}else{const ico=add(brand,'span','ksChannelPack1498','▣');ico.setAttribute('aria-hidden','true')}add(top,'span','ksChannelName1498',channelNames1498[k]);add(top,'strong','ksChannelPct1498',extra?'예상 초과':ratio===null?'—':ratio.toFixed(1)+'%');const amounts=add(row,'div','ksChannelAmounts1498');add(amounts,'span','', '실적 '+fmt(v));add(amounts,'span','','예상 '+fmt(target));const track=add(row,'div','ksChannelProgress1498'),fill=add(track,'i');fill.style.width=(extra?100:ratio===null?0:Math.min(100,Math.max(0,ratio)))+'%';track.setAttribute('role','progressbar');track.setAttribute('aria-label',channelNames1498[k]+' 달성률');if(ratio!==null){track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(Math.min(100,Math.max(0,ratio))));track.setAttribute('aria-valuetext',ratio.toFixed(1)+'%')}else {track.setAttribute('aria-valuetext',extra?'예상 외 추가 매출 '+fmt(v):'예측 또는 실적 미확인');if(extra)add(row,'p','hint','예상 외 추가 매출 +'+fmt(v));}}
 let msg=gptMode==='today'?'GPT 독립 종일 예측 · 현재 실적':gptMode==='yesterday'?'어제 전체 실적 · 당시 저장한 GPT 플랫폼별 목표':'이번 주 '+monday+' ~ '+sunday+' · 월요일부터 현재까지 실적 · GPT 주간 종일 목표';
 if(coverage<required)msg='예측 집계 '+coverage+'/'+required+'일';add(host,'p','hint',msg);
}
function chart231(title,rows,unit='원',legend=['실적','GPT 예측']){
 const valid=v=>typeof v==='number'&&Number.isFinite(v);
 const data=(Array.isArray(rows)?rows:[]).filter(r=>r&&typeof r.label==='string'&&(valid(r.actual)||valid(r.pred))).slice(0,14);
 if(!data.length)return null;
 const box=node('section',null,'panel ksBriefSection230 ksVisual232');box.append(node('h3',title));
 const key=node('div',null,'ksVisualLegend232');for(const [i,label] of legend.entries()){if(!label||!data.some(r=>valid(i===0?r.actual:r.pred)))continue;const item=node('span',label);item.dataset.series=String(i);key.append(item)}box.append(key);
 const max=Math.max(1,...data.flatMap(r=>[r.actual,r.pred]).filter(valid).map(Math.abs));
 const fmt=n=>valid(n)?n.toLocaleString('ko-KR',{maximumFractionDigits:unit==='%'||unit==='시간'?1:0})+unit:'—';
 for(const r of data){const line=node('div',null,'ksVisualRow232');line.append(node('b',r.label));const bars=node('div',null,'ksVisualBars232');
 for(const [i,v] of [r.actual,r.pred].entries()){if(!valid(v))continue;const row=node('div',null,'ksVisualBarRow232'),track=node('div',null,'ksVisualTrack232'),fill=node('i');fill.dataset.series=String(i);if(v<0)fill.dataset.negative='true';fill.style.width=Math.min(100,Math.abs(v)/max*100)+'%';track.append(fill);row.append(track,node('span',fmt(v)));bars.append(row)}line.append(bars);box.append(line)}
 return box;
}
function compactTable233(t,full=false){if(!t||typeof t.title!=='string'||!Array.isArray(t.columns)||!Array.isArray(t.rows))return null;const b=node('section',null,'panel ksBriefSection230 ksTable233');b.append(node('h3',t.title));const table=node('table'),head=node('thead'),hr=node('tr');for(const x of (full?t.columns:t.columns.slice(0,4)))hr.append(node('th',x));head.append(hr);table.append(head);const body=node('tbody');for(const r of (full?t.rows:t.rows.slice(0,12))){if(!Array.isArray(r))continue;const tr=node('tr');for(const x of (full?r:r.slice(0,4))){const td=node('td',x);if(typeof x==='string'&&/^\+[0-9].*%$/.test(x))td.className='ksUp233';tr.append(td)}body.append(tr)}table.append(body);b.append(table);return b}
function trend233(title,rows){const a=rows.filter(r=>Number.isFinite(r.pred)&&r.pred>=0);if(!a.length)return null;const b=node('section',null,'panel ksBriefSection230 ksTrend233');b.append(node('h3',title));const g=node('div',null,'ksTrendGrid233');g.style.gridTemplateColumns='repeat('+a.length+',minmax(0,1fr))';const max=Math.max(1,...a.map(r=>r.pred));for(const r of a){const c=node('div',null,'ksTrendCol233'),track=node('div',null,'ksTrendTrack233'),fill=node('i');fill.style.height=Math.max(1,r.pred/max*100)+'%';track.append(fill);c.append(node('b',(r.pred/10000).toFixed(0)),track,node('small',r.label.replace(/ /g,'\n')));g.append(c)}b.append(node('p','단위: 만원','hint'),g);return b}
const briefFieldLabels237={title:'',summary:'요약',description:'내용',detail:'상세',details:'상세',reason:'판단 근거',basis:'판단 근거',evidence:'근거',action:'조치',recommendation:'권장 조치',impact:'영향',actual:'실적',previous:'비교 실적',forecast:'전망',date:'날짜',source:'출처',note:'참고',message:'내용',value:'수치',status:'상태'};
const briefMeta237=new Set(['priority','severity','level','id','key','type','category','rank','score','icon']);
function briefPlain237(v){
 if(typeof v==='string'||typeof v==='number')return String(v);
 if(Array.isArray(v))return v.map(briefPlain237).filter(Boolean).join(' · ');
 if(v&&typeof v==='object')return Object.entries(v).filter(([k])=>!briefMeta237.has(k.toLowerCase())).map(([,x])=>briefPlain237(x)).filter(Boolean).join(' · ');
 return '';
}
function appendValue236(host,title,value){
 if(value==null||value===''||(Array.isArray(value)&&!value.length))return;
 if(title)host.append(node('h4',title));
 function append(parent,v,depth=0){if(v==null)return;if(typeof v==='object'&&depth<8){if(Array.isArray(v)){const ul=node('ul');for(const item of v){if(!briefPlain237(item))continue;const li=node('li');append(li,item,depth+1);ul.append(li)}if(ul.childElementCount)parent.append(ul)}else{for(const [key,x] of Object.entries(v)){if(briefMeta237.has(key.toLowerCase())||x==null||x==='')continue;const label=briefFieldLabels237[key]??(/[가-힣]/.test(key)?key:'');const item=node('div',null,'ksBriefField236');if(label)item.append(node('b',label));append(item,x,depth+1);if(item.childElementCount)parent.append(item)}}}else{const t=typeof v==='object'?briefPlain237(v):String(v);if(t)parent.append(node('div',t,'ksBriefText230'))}}
 append(host,value);
}
function openBrief236(title,render){
 const dlg=node('dialog',null,'ksBriefDialog236'),head=node('div',null,'ksBriefDialogHead236'),close=node('button','닫기','secondary');close.type='button';close.onclick=()=>dlg.close();head.append(node('h3',title),close);const host=node('div',null,'ksBriefDialogBody236');dlg.append(head,host);render(host);dlg.addEventListener('close',()=>dlg.remove(),{once:true});document.body.append(dlg);dlg.showModal();
}
const briefSections237=[['향후 7일 예측','seven_days'],['확인해야 할 경영 이슈','issues'],['광고·할인·정산·수익성','profitability'],['인력·재고·발주·물류','operations'],['고객·메뉴·리뷰·지점 비교','customers'],['외부환경 및 경영일정','external'],['경영 변경 효과','changes'],['운영 변경 시뮬레이션','simulation'],['데이터 누락·가정·예측 신뢰도','limitations']];
function briefTopic237(t){
 if(/입찰가|광고비|광고주문|ROAS|클릭률|광고 효율|광고단가/i.test(t.slice(0,100)))return ['ads','광고비·입찰가 확인'];
 if(/할인|한그릇|나홀로|1인.?메뉴|1인.?세트|건당.?이익|마진|손익|정산/.test(t.slice(0,60)))return ['margin','할인·수익성 확인'];
 if(/새벽|아침|점심|오후|저녁|시간대|피크|17시|13시/.test(t.slice(0,70)))return ['time','시간대별 매출 변화'];
 if(/객단가|주문수|주문 수|주문 건|매출|주문/.test(t.slice(0,70)))return ['sales','매출·주문·객단가 변화'];
 if(/재고|발주|물류|입고|대설|인력|직원|안전|위생/.test(t))return ['ops','운영·재고·물류 확인'];
 if(/리뷰|별점|고객|배달지역/.test(t))return ['customer','고객·리뷰 변화'];
 return ['other','기타 중요 확인사항'];
}
function delta237(t){
 let score=0;
 for(const m of String(t).matchAll(/([+\-−])\s*(\d+(?:\.\d+)?)\s*%\s*(p|포인트)?/gi)){const n=Number(m[2]),pp=!!m[3];if(pp&&n>=2)score=Math.max(score,n*10);else if(!pp&&n>=20)score=Math.max(score,n)}
 return score;
}
function focusItems237(p){
 const groups=new Map();
 const add=(raw,kind,score)=>{const t=briefPlain237(raw).trim();if(!t)return;const [key,label]=briefTopic237(t);const row=groups.get(key)||{key,label,score:0,high:false,items:[]};if(row.items.some(x=>x.text===t))return;row.items.push({text:t,raw,kind,score});row.score=Math.max(row.score,score);row.high||=kind==='check';groups.set(key,row)};
 for(const a of Array.isArray(p.actions)?p.actions:[]){const level=String(a?.priority||a?.severity||'').toLowerCase();if(['high','critical','urgent','중요','긴급','높음'].includes(level))add(a,'check',level==='critical'||level==='urgent'||level==='긴급'?1000:500)}
 for(const issue of Array.isArray(p.issues)?p.issues:[]){const t=briefPlain237(issue);const level=String(issue?.priority||issue?.severity||'').toLowerCase();const score=delta237(t);if(['critical','urgent','high','긴급','중요'].includes(level))add(issue,'check',500);else if(score>0)add(issue,'change',score)}
 // Explicit serious missing data in the saved issue/limitation section only; not a general keyword sweep.
 for(const value of Array.isArray(p.limitations)?p.limitations:[]){const t=briefPlain237(value);if(/미수집|미산출/.test(t)&&/실제 광고효율|실제 광고비|실제 정산|가게 할인 부담|가게부담 할인/.test(t)&&!(/확정 손익과 구분/.test(t))){const row=groups.get('ads');if(row){if(!row.items.some(x=>x.text===t))row.items.push({text:t,raw:value,kind:'check',score:100})}else add(value,'check',200)}}
 return [...groups.values()].sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key)).map(row=>({...row,items:row.items.sort((a,b)=>b.score-a.score)}));
}
function compactFocus237(p){
 const all=focusItems237(p),box=node('section',null,'panel ksBriefFocus237'),head=node('div',null,'ksBriefDialogHead236');head.append(node('h3','오늘 확인할 핵심 이슈'),node('small',all.length?'우선 '+Math.min(4,all.length)+'개':'중요 항목 미등록','hint'));box.append(head);
 for(const row of all.slice(0,4)){const btn=node('button',null,'ksBriefFocusRow237');btn.type='button';const main=node('div'),top=node('div',null,'ksBriefFocusTop237'),tag=node('span',row.high?'확인 필요':'큰 변화','ksBriefFocusTag237');tag.dataset.kind=row.high?'check':'change';top.append(tag,node('strong',row.label));main.append(top);const first=row.items[0].text;main.append(node('p',first,'ksBriefFocusText237'));btn.append(main,node('span','›','ksBriefFocusArrow237'));btn.onclick=()=>openBrief236(row.label,host=>{for(const item of row.items){const part=node('section',null,'ksBriefFocusDetail237');part.append(node('h4',item.kind==='check'?'확인할 사항':'변화 및 근거'));appendValue236(part,null,item.raw);host.append(part)}});box.append(btn)}
 if(!all.length)box.append(node('p','저장된 브리핑에서 기준에 해당하는 중요 이슈를 찾지 못했습니다. 자료 부족은 정상 상태를 의미하지 않습니다.','hint'));
 box.append(node('p','저장된 GPT 브리핑 기준 · 중요 조치, 명시된 변화율 ±20% 이상 또는 ±2%p 이상을 우선 표시합니다.','hint'));
 return box;
}
function lazySection237(host,label,draw){const fold=node('details',null,'ksBriefAllFold237');fold.append(node('summary',label));let ready=false;fold.addEventListener('toggle',()=>{if(fold.open&&!ready){ready=true;const body=node('div');draw(body);fold.append(body)}});host.append(fold)}
function fullAnalysis237(p,d,host){
 const data=context?.data?.owner===owner?context.data:null,f=p.forecast||{},moneyVal=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
 if(p.yesterday||p.today)lazySection237(host,'경영 브리핑 전문',body=>{appendValue236(body,'어제 결과',p.yesterday);appendValue236(body,'오늘 전략',p.today)});
 if(Array.isArray(p.actions)&&p.actions.length)lazySection237(host,'전체 실행 사항',body=>appendValue236(body,null,p.actions));
 if(f.summary||f.month_summary||f.short_summary)lazySection237(host,'예측 근거 및 전망 범위',body=>{if(Array.isArray(f.range)&&f.range.length===2&&f.range.every(Number.isFinite))body.append(node('p',money(f.range[0])+' ~ '+money(f.range[1])));appendValue236(body,'오늘 전망',f.short_summary);appendValue236(body,'일별 예측',f.summary);appendValue236(body,'월간 예측',f.month_summary)});
 const recent=[];for(let i=7;i>=1;i--){const day=shift(d,-i),v=data?.dayMap?.get(day)||data?.historyMap?.get(day),rec=meta.find(x=>x.brief_date===day);recent.push({label:day.slice(5).replace('-','/'),actual:v?.saleCount>0?moneyVal(v.sales):null,pred:rec?.first_forecast_sales??null})}
 const days=[];for(let i=0;i<7;i++){const day=shift(d,i),target=i===0?f.sales:f.daily_sales?.[day];days.push({label:day.slice(5).replace('-','/')+[' 일',' 월',' 화',' 수',' 목',' 금',' 토'][new Date(day+'T00:00:00Z').getUTCDay()],pred:moneyVal(target)})}
 if(recent.some(r=>Number.isFinite(r.actual)||Number.isFinite(r.pred)))lazySection237(host,'최근 7일 매출',body=>{const x=chart231('최근 7일 매출',recent);if(x)body.append(x)});
 if(days.some(r=>Number.isFinite(r.pred)))lazySection237(host,'향후 7일 매출 전망',body=>{const x=trend233('향후 7일 매출 전망',days);if(x)body.append(x)});
 for(const t of Array.isArray(p.tables)?p.tables:[]){if(!t||typeof t.title!=='string'||!Array.isArray(t.rows)||!Array.isArray(t.columns))continue;lazySection237(host,t.title,body=>{const x=compactTable233(t,true);if(x)body.append(x)})}
 for(const x of Array.isArray(p.visuals)?p.visuals:[]){if(!x||typeof x.title!=='string'||!Array.isArray(x.rows))continue;lazySection237(host,x.title,body=>{const c=chart231(x.title,x.rows,typeof x.unit==='string'?x.unit.slice(0,8):'원',Array.isArray(x.legend)&&x.legend.length===2?x.legend.map(String):['실적','비교']);if(c)body.append(c)})}
 for(const [label,key] of briefSections237){if(p[key]==null||p[key]===''||(Array.isArray(p[key])&&!p[key].length))continue;lazySection237(host,label,body=>appendValue236(body,null,p[key]))}
 if(Array.isArray(p.sources)&&p.sources.length)lazySection237(host,'분석 근거 및 외부 출처',body=>{for(const src of p.sources){if(typeof src==='string'){body.append(node('p',src));continue}if(!src||typeof src!=='object')continue;let u;try{u=new URL(src.url)}catch{}if(u&&['https:','http:'].includes(u.protocol)){const a=node('a',src.title||u.hostname,'ksBriefLink230');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';body.append(a)}else body.append(node('p',src.title||'출처 확인 필요'))}});
 if(!host.childElementCount)host.append(node('p','저장된 상세 분석이 없습니다.','hint'));
}
function display(){
 if(sharedSchedule&&content.contains(sharedSchedule))scheduleAnchor.after(sharedSchedule);
 content.replaceChildren();const d=date(),row=latestRows.find(r=>r.brief_date===d),p=row?.payload||{};
 if(row)status.textContent='최종 갱신 '+new Date(row.updated_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · GPT 채팅 분석 결과 · 자동 실행 없음';
 renderGptCommon(p,d);
 if(row){const focus=compactFocus237(p),strategy=content.querySelector('.ksBriefStrategy238');if(strategy)strategy.append(focus);else content.append(focus)}
 const more=node('button','전체 분석 보기 ›','ksBriefAll237');more.type='button';more.onclick=()=>openBrief236('전체 경영 분석',host=>fullAnalysis237(p,d,host));content.append(more);
}
async function load(force=false){
 if(loading&&!force)return;const db=window.__ksSharedDb;if(!db)return;
 const epoch=++loadEpoch;loading=true;
 try{
  const {data:{session}}=await db.auth.getSession();if(epoch!==loadEpoch)return;
  const uid=session?.user?.id||'';if(!uid){meta=[];latestRows=[];owner='';refreshAccuracy();display();return}
  if(uid!==owner){owner=uid;meta=[];latestRows=[];loadedAt=0;detailsLoaded=false;refreshAccuracy();display()}
  if(!force&&Date.now()-loadedAt<60000&&(provider!=='gpt'||detailsLoaded))return;
  const d=date(),from=shift(d,-30);
  const res=await db.from('ks_gpt_briefings_v1').select('brief_date,first_forecast_sales,month_sales:payload->forecast->month_sales').eq('owner_id',uid).gte('brief_date',from).lte('brief_date',d);
  if(epoch!==loadEpoch)return;if(res.error)throw res.error;
  meta=res.data||[];refreshAccuracy();loadedAt=Date.now();
  if(provider==='gpt'){
   const r=await db.from('ks_gpt_briefings_v1').select('brief_date,updated_at,first_forecast_sales,payload').eq('owner_id',uid).lte('brief_date',d).order('brief_date',{ascending:false}).limit(8);
   if(epoch!==loadEpoch)return;if(r.error)throw r.error;
   latestRows=r.data||[];detailsLoaded=true;status.textContent='이 채팅에서 요청한 브리핑만 표시합니다. 아직 오늘 브리핑이 등록되지 않았습니다.';display();
  }
 }catch(e){if(epoch===loadEpoch){status.textContent='GPT 브리핑 조회 실패 · 새로고침해 주세요.';basis.textContent='GPT 예측 이력 조회 실패';}}
 finally{if(epoch===loadEpoch)loading=false}
}
function choose(p){provider=p;panel.dataset.ksAiProvider230=p;gem.setAttribute('aria-pressed',String(p==='gemini'));gpt.setAttribute('aria-pressed',String(p==='gpt'));body.hidden=p!=='gpt';if(p==='gpt'){display();if(loading&&!detailsLoaded){load(true);return}}else if(sharedSchedule&&content.contains(sharedSchedule))scheduleAnchor.after(sharedSchedule);if(!panel.classList.contains('hidden'))load()}
gem.onclick=()=>choose('gemini');gpt.onclick=()=>choose('gpt');reload.onclick=()=>load(true);
let gptActualSignature='';
window.ksGptForecastContext230=(data,history)=>{context={data,history:Array.isArray(history)?history:[]};refreshAccuracy();if(provider==='gpt'&&owner&&data?.owner===owner&&!panel.classList.contains('hidden')){const d=date(),m=data.actualPeriod?.(d),signature=JSON.stringify([owner,d,m?.homeSales,m?.homeDifference,data.dayMap.get(d),data.dayMap.get(shift(d,-1))]);if(signature!==gptActualSignature){gptActualSignature=signature;display()}else{const host=$('ksGptChannels231'),toolbar=$('ksGptChannelModes231');if(host&&toolbar)drawGptChannels(host,toolbar,latestRows.find(r=>r.brief_date===d)?.payload||{},d);}}};
window.addEventListener('ks-brief-owner1495',()=>{loadEpoch++;loading=false;owner='';meta=[];latestRows=[];loadedAt=0;detailsLoaded=false;channelCache234=null;channelFlight239=null;context=null;refreshAccuracy();display();if(!panel.classList.contains('hidden'))setTimeout(()=>load(true),0)});
new MutationObserver(()=>{if(!panel.classList.contains('hidden'))load()}).observe(panel,{attributes:true,attributeFilter:['class']});
choose('gemini');refreshAccuracy();
})();
