/* Dialbook Pro – web CRM (Supabase) */
(()=>{
'use strict';
/* The website build this page was loaded from (set by .github/workflows/build.yml as app.js?v=N) */
const BUILD=((document.currentScript&&document.currentScript.src||'').match(/[?&]v=(\d+)/)||[])[1]||'';
/* Two looks (owner's choice, 25 Dec 2026): Workspace (grey, black and lime) and Soft (light blue-grey, with a choice of colours).
   The menu's "Look" button opens the list. Only the colours and shapes change: every page, button and rule stays the same. */
const LOOKS={ws:'Workspace',soft:'Soft'};
const lookGet=()=>{try{const v=localStorage.getItem('dbLook');return LOOKS[v]?v:'ws'}catch(e){return 'ws'}};
function lookApply(v){document.documentElement.dataset.look=v;const tc={ws:['#e9e9e6','#0f1012'],soft:['#eef2f7','#11161f']}[v];
  if(v==='soft'&&tintGet()==='phone')tc[0]='#118571';   // the phone's status bar continues the title band
  document.querySelectorAll('meta[name="theme-color"]').forEach((m,i)=>m.setAttribute('content',tc[/dark/.test(m.media||'')?1:0]))}
// Colour of the Soft look: also one team setting (data.tint), with a copy on this device. "phone" = the colours of the phone app
const TINTS={blue:'Blue',lavender:'Lavender',teal:'Teal',rose:'Rose gold',phone:'Green and blue'};
const TINT_SW={blue:'#3466e0',lavender:'#7a5af0',teal:'#0b7f75',rose:'#b24a6c',phone:'linear-gradient(135deg,#118571,#1C75C9)'};
const tintGet=()=>{try{const v=localStorage.getItem('dbTint');return TINTS[v]?v:'blue'}catch(e){return 'blue'}};
const tintApply=v=>{document.documentElement.dataset.tint=v;lookApply(lookGet())};
const tintSave=v=>{try{localStorage.setItem('dbTint',v)}catch(e){}};
tintApply(tintGet());
// The choices of the "Look and colour" window: [look, colour, name, what it is]
const LOOK_SETS=[['ws','','Workspace','Grey, black and lime'],['soft','phone','Green and blue','Like the phone app'],['soft','blue','Soft blue','Frosted glass, blue'],['soft','lavender','Lavender','Frosted glass, violet'],['soft','teal','Teal','Frosted glass, green'],['soft','rose','Rose gold','Frosted glass, rose']];
const lookNow=()=>LOOK_SETS.find(([l,t])=>l===lookGet()&&(l==='ws'||t===tintGet()))||LOOK_SETS[0];
// The look is one setting for the whole team (Settings → data.look, changed by an admin). This device keeps a copy so the page opens in the right look.
const lookSave=v=>{try{localStorage.setItem('dbLook',v)}catch(e){}};
function lookCompany(){if(!S.cfg)return;const v=S.cfg&&LOOKS[S.cfg.look]?S.cfg.look:'ws';if(v!==lookGet())lookSave(v);if(document.documentElement.dataset.look!==v)lookApply(v);
  const t=TINTS[S.cfg.tint]?S.cfg.tint:'blue';if(t!==tintGet())tintSave(t);if(document.documentElement.dataset.tint!==t)tintApply(t)}
async function lookSync(){if(!S.me||!S.cfg)return;try{const {data}=await sb.from('settings').select('look:data->>look,tint:data->>tint').eq('id',1).maybeSingle();if(!data||!('look' in data))return;const v=data.look,t=data.tint;if((v||null)!==(S.cfg.look||null)||(t||null)!==(S.cfg.tint||null)){S.cfg.look=v||undefined;S.cfg.tint=t||undefined;lookCompany();renderNav()}}catch(e){}}
/* Workspace menu: the less-used pages fan out in a half circle from the More button (pointing at it or clicking it) */
const navOk=k=>k==='designs'?isAdmin():k==='automations'?isMgr():true;
const fanItems=()=>NAV.filter(n=>!DAILY.includes(n[0])&&navOk(n[0]));
let fanT=0;
function fanOpen(btn){if(document.getElementById('fan')||!btn)return;const items=fanItems(),n=items.length;if(!n)return;
  const r=(btn.querySelector('svg')||btn).getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,R=Math.max(170,n*24);
  const pts=items.map((_,i)=>{const a=(-60+120*(n===1?.5:i/(n-1)))*Math.PI/180;return {x:cx+R*Math.cos(a),y:cy+R*Math.sin(a)}});
  const lo=Math.min(...pts.map(p=>p.y))-28,hi=Math.max(...pts.map(p=>p.y))+28,dy=lo<8?8-lo:hi>innerHeight-8?innerHeight-8-hi:0;
  const f=document.createElement('div');f.id='fan';f.setAttribute('role','menu');f.setAttribute('aria-label','More pages');
  f.innerHTML=`<div class="fan-bg" style="left:${cx}px;top:${cy+dy}px;--fr:${R+64}px"></div>`+items.map(([v,l,i],k)=>`<button type="button" class="fan-it${S.view===v?' on':''}" role="menuitem" data-act="nav" data-v="${v}" style="left:${Math.round(pts[k].x)}px;top:${Math.round(pts[k].y+dy)}px;--fx:${Math.round(cx-pts[k].x)}px;--fy:${Math.round(cy-pts[k].y-dy)}px;--fd:${k*18}ms">${ic(i)}<span>${esc(l)}</span></button>`).join('');
  document.body.appendChild(f);btn.setAttribute('aria-expanded','true');requestAnimationFrame(()=>requestAnimationFrame(()=>f.classList.add('open')))}
function fanClose(){clearTimeout(fanT);const f=document.getElementById('fan');if(f)f.remove();document.querySelectorAll('.nav-more').forEach(b=>b.setAttribute('aria-expanded','false'))}
document.addEventListener('mouseover',e=>{if(document.documentElement.dataset.look!=='ws'||innerWidth<761)return;const t=e.target.closest?e.target:null;if(!t)return;
  const more=t.closest('.side .nav-more'),inFan=t.closest('#fan');
  if(more){clearTimeout(fanT);if(!document.getElementById('fan'))fanT=setTimeout(()=>fanOpen(more),140);return}
  if(inFan){clearTimeout(fanT);return}
  if(document.getElementById('fan')){clearTimeout(fanT);fanT=setTimeout(fanClose,320)}else clearTimeout(fanT)});
document.addEventListener('pointerdown',e=>{if(document.getElementById('fan')&&!e.target.closest('#fan,.nav-more'))fanClose()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.getElementById('fan')){fanClose();$('.side .nav-more')?.focus()}});
addEventListener('resize',()=>fanClose());
/* ---------- helpers ---------- */
document.addEventListener('mouseover',e=>{const b=e.target.closest&&e.target.closest('.side [data-tip]');let tp=document.getElementById('railTip');
  if(!b||document.documentElement.dataset.look!=='ws'||innerWidth<761){if(tp)tp.hidden=true;return}
  if(!tp){tp=document.createElement('div');tp.id='railTip';tp.setAttribute('role','presentation');document.body.appendChild(tp)}
  const r=b.querySelector('svg')?.getBoundingClientRect()||b.getBoundingClientRect();tp.textContent=b.dataset.tip;tp.style.top=Math.round(r.top+r.height/2)+'px';tp.style.left=Math.round(r.right+10)+'px';tp.hidden=false});
document.addEventListener('scroll',()=>{const tp=document.getElementById('railTip');if(tp)tp.hidden=true},true);
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gid=p=>(p||'')+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const now=()=>Date.now();
const DAY=864e5;
const clone=o=>JSON.parse(JSON.stringify(o));
const sod=t=>{const d=new Date(t);d.setHours(0,0,0,0);return d.getTime()};
const ts=v=>v?new Date(v).getTime():null;
const iso=t=>new Date(t).toISOString();
const fmtD=t=>t?new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'';
const fmtDT=t=>t?new Date(t).toLocaleString('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'';
const rel=t=>{t=ts(t);if(!t)return'';const d=t-now(),m=Math.round(Math.abs(d)/6e4);if(m<1)return'just now';const s=m<60?m+'m':m<1440?Math.round(m/60)+'h':Math.round(m/1440)+'d';return d<0?s+' ago':'in '+s};
const dur=s=>{s=Math.round(s||0);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=s%60;return h?`${h}h ${m}m`:m?`${m}m ${String(x).padStart(2,'0')}s`:`${x}s`};
const mmss=s=>`${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
const inr=n=>'₹'+Number(n||0).toLocaleString('en-IN');
const pct=x=>Math.round((x||0)*100)+'%';
const pad=n=>String(n).padStart(2,'0');
const ymd=t=>{const d=new Date(t);return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
const normPhone=p=>{let d=String(p??'').trim().replace(/[^\d+]/g,'');if(!d)return'';if(d.startsWith('+'))return d;d=d.replace(/^0+/,'');if(d.length===12&&d.startsWith('91'))return'+'+d;if(d.length===10)return'+91'+d;return d};
const pkey=p=>String(p||'').replace(/\D/g,'').slice(-10);
const waLink=(p,t)=>`https://wa.me/${normPhone(p).replace(/\D/g,'')}${t?'?text='+encodeURIComponent(t):''}`;
const toLocalInput=t=>{if(!t)return'';const d=new Date(t);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,16)};
const toDateInput=t=>toLocalInput(t).slice(0,10);
const TZ=(()=>{try{const z=Intl.DateTimeFormat().resolvedOptions().timeZone||'Asia/Kolkata';return z==='Asia/Calcutta'?'Asia/Kolkata':z}catch(e){return'Asia/Kolkata'}})();
const chunk=(a,n)=>{const o=[];for(let i=0;i<a.length;i+=n)o.push(a.slice(i,i+n));return o};

const I={
fb:'<path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z"/>',
gads:'<path d="M9 4l-6 11a3 3 0 1 0 5 3l6-11"/><path d="M15 4l6 11a3 3 0 1 1-5 3L10 7"/>',
globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
route:'<circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.5 6H15a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h6.5"/>',
home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
leads:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/>',
phone:'<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
cols:'<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',
flag:'<path d="M5 21V4h11l-2 4 2 4H5"/>',
team:'<circle cx="12" cy="7" r="3.5"/><path d="M5 21a7 7 0 0 1 14 0"/>',
chart:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
qr:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM21 14v.01M14 21h.01M17 21h4v-4"/>',
gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
up:'<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>',
down:'<path d="M12 4v12M6 10l6 6 6-6M4 20h16"/>',
send:'<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
msg:'<path d="M21 12a8.5 8.5 0 0 1-12.6 7.4L3 21l1.6-5.2A8.5 8.5 0 1 1 21 12z"/>',
copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
spark:'<path d="M3 13v-1a9 9 0 0 1 18 0v1"/><path d="M3 13h3a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5a2 2 0 0 1-2-2zm18 0h-3a1 1 0 0 0-1 1v4a1 1 0 0 0 1 1h1a2 2 0 0 0 2-2z"/><path d="M19 19a3 3 0 0 1-3 3h-3"/>',
clip:'<path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6L15 6.6"/>',
file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.5-3.5a2 2 0 0 0-2.8 0L6 21"/>',
video:'<rect x="2" y="6" width="14" height="12" rx="2"/><path d="m16 10 6-3.5v11L16 14"/>',
x:'<path d="M6 6l12 12M18 6L6 18"/>',
skip:'<path d="M5 5l10 7-10 7zM19 5v14"/>',
more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
edit:'<path d="M4 20h4L19 9l-4-4L4 16z"/>',
play:'<path d="M7 4l13 8-13 8z"/>',
bldg:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 21v-4h6v4M8.5 7h.01M12 7h.01M15.5 7h.01M8.5 11h.01M12 11h.01M15.5 11h.01"/>',
pause:'<path d="M9 5v14M15 5v14"/>',
flow:'<rect x="3" y="3.5" width="7.5" height="6.5" rx="1.8"/><rect x="13.5" y="14" width="7.5" height="6.5" rx="1.8"/><path d="M10.5 6.8H14a3.2 3.2 0 0 1 3.2 3.2v4M13.5 17.2H10a3.2 3.2 0 0 1-3.2-3.2v-1.2"/>',
bolt:'<path d="M13 3L5 13.5h6L10 21l9-11.5h-6.2z"/>',
moon:'<path d="M20 14.2A8.4 8.4 0 1 1 9.8 4a6.8 6.8 0 0 0 10.2 10.2z"/>',
pin:'<path d="M12 21s7-6.1 7-11.4A7 7 0 0 0 5 9.6C5 14.9 12 21 12 21z"/><circle cx="12" cy="9.6" r="2.5"/>',
bell:'<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.6 2H4.4z"/><path d="M10 21.5h4"/>',
sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7"/>',
reply:'<path d="M9.5 6.5L4 12l5.5 5.5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/>',
sync:'<path d="M20 11a8 8 0 0 0-14.2-4L4 9M4 4.5V9h4.5M4 13a8 8 0 0 0 14.2 4L20 15M20 19.5V15h-4.5"/>',
stop:'<circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/>',
check:'<circle cx="12" cy="12" r="9"/><path d="M8 12.3l2.8 2.8L16 9.7"/>',
fire:'<path d="M12 3c.6 3.6 5.5 5.6 5.5 10.6a5.5 5.5 0 0 1-11 0c0-2.2 1.1-3.7 2.3-4.8.2 1.5.9 2.5 1.8 2.9C10.2 8.6 10.6 5.6 12 3z"/>',
mobile:'<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/>'
};
const ic=n=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

const DEF={company:'Dialbook',
  stages:[{id:'new',name:'New'},{id:'contacted',name:'Contacted'},{id:'interested',name:'Interested'},{id:'followup',name:'Follow-up'},{id:'negotiation',name:'Negotiation'},{id:'won',name:'Converted'},{id:'lost',name:'Lost'}],
  dispositions:[{id:'interested',name:'Interested',connected:true,stage:'interested',fu:true},{id:'callback',name:'Call back later',connected:true,stage:'followup',fu:true},{id:'info_shared',name:'Details shared',connected:true,stage:'contacted',fu:true},{id:'converted',name:'Converted / Sale',connected:true,stage:'won',fu:false},{id:'not_interested',name:'Not interested',connected:true,stage:'lost',fu:false},{id:'no_answer',name:'Did not pick',connected:false,stage:'',fu:true},{id:'busy',name:'Busy / Cut the call',connected:false,stage:'',fu:true},{id:'unreachable',name:'Switched off / Not reachable',connected:false,stage:'',fu:true},{id:'wrong_number',name:'Wrong number',connected:false,stage:'lost',fu:false},{id:'dnd',name:'Asked not to be contacted',connected:true,stage:'lost',fu:false},{id:'old_converted',name:'Old converted',connected:true,stage:'',fu:false,tag:'Old converted'}],
  sources:['Facebook','Google Ads','Website','Interakt','WhatsApp','IndiaMART','JustDial','Referral','Walk-in','Incoming call','Excel import'],
  templates:[{id:'t1',name:'Intro after call',channel:'whatsapp',body:'Hi {name}, this is {agent} from {company}. Thanks for your time on the call. Sharing the details we discussed.'}],
  autoCreateIncoming:true,ai:{agentId:'',fromNumber:'',startHour:10,endHour:19,maxBatch:50,agents:{}},
  languages:['English','Hindi','Tamil','Telugu','Kannada','Malayalam','Marathi','Bengali','Gujarati','Punjabi','Odia'],
  assignment:{enabled:false,fallback:'all',rules:[{id:'r1',language:'',source:'',campaign:'',mode:'speakers',agents:[]}]},
  lostReasons:['Fees too high','Not interested now','Joined another institute','Venue too far','Dates or timing not suitable','Language problem','Wanted only information','Not reachable after many calls','Wrong number','Other'],
  targets:{calls:0,connected:0,converted:0,agents:{}},scripts:[]};
const langOpts=(sel,blank)=>(blank?opt('',blank,sel):'')+(S.cfg.languages||[]).map(l=>opt(l,l,sel)).join('')+(sel&&!(S.cfg.languages||[]).includes(sel)?opt(sel,sel,sel):'');

/* ---------- state ---------- */
const CFG=window.DIALBOOK_CONFIG||{};
let sb=null;
const S={me:null,team:[],campaigns:[],cfg:clone(DEF),view:'home',
  lf:{q:'',stage:'',camp:'',agent:'',source:'',prio:'',scr:'',fu:'',lang:''},lsort:{k:'',asc:false},moreF:false,sel:new Set(),page:0,PS:(()=>{try{const v=+localStorage.getItem('dialbook.ps');return [50,100,250,500,1000].includes(v)?v:100}catch(e){return 100}})(),
  range:'7',hAgent:'',lr:{p:'',by:'src'},pf:{camp:'',agent:'',by:'stage'},rep:{from:sod(now()-6*DAY),to:sod(now()),agent:'',camp:'',preset:'d7'},
  fuAgent:'',openLead:null,dialer:null,dialSetup:{camp:'',queue:'fresh',order:'hot',who:'me'},
  pick:{},tm:{},rv:0,badge:0,sd:null,sdirty:false,ai:{camp:'',queue:'fresh',n:10}};

const member=id=>S.team.find(m=>m.id===id);
const camp=id=>S.campaigns.find(c=>c.id===id);
/* "Old converted": joined a training with us before Dialpro knew about it. It is chosen, shown and counted like a status of its own, but
   saved as Converted plus this tag (supabase/old-converted.sql): so everything that leaves Converted people alone leaves them alone too.
   OLD is never written to a lead's stage and never stands in the settings' list of stages. */
const OLD='old_converted',OLD_TAG='Old converted',OLD_ST={id:OLD,name:OLD_TAG};
const isOld=l=>!!l&&l.stage==='won'&&(l.tags||[]).includes(OLD_TAG);
const stId=l=>isOld(l)?OLD:l?.stage;                 // the status to show and to compare with
const stHist=l=>isOld(l)?OLD_TAG:l.stage;             // the status as the history (activities) writes it
const stagesX=()=>S.cfg.stages.flatMap(s=>s.id==='won'?[s,OLD_ST]:[s]);
const byStage=(q,st)=>st===OLD?q.eq('stage','won').contains('tags',[OLD_TAG]):st==='won'?q.eq('stage','won').not('tags','cs',`{"${OLD_TAG}"}`):q.eq('stage',st);
const stage=id=>id===OLD?OLD_ST:S.cfg.stages.find(s=>s.id===id);
const stageIdx=id=>Math.max(0,S.cfg.stages.findIndex(s=>s.id===id));
const stageColor=id=>id==='won'?'var(--s3)':id==='lost'?'var(--s7)':id===OLD?'var(--s8)':`var(--s${[1,2,6,4,5,8,2,6][stageIdx(id)%8]})`;
const dispo=id=>S.cfg.dispositions.find(d=>d.id===id);
const dispoTo=d=>d?.id===OLD?OLD:d?.stage||'';        // the status a call outcome leads to
const role=()=>S.me?.role||'telecaller';
const isMgr=()=>['admin','manager'].includes(role());
const isAdmin=()=>role()==='admin';
const agents=()=>S.team.filter(m=>m.active);
const left=m=>!m.active&&!!m.left_at;   // left the team: blocked, but calls and closed leads stay under the name (supabase/team-numbers.sql)
const nameOf=id=>id?(member(id)?.name||'Former member'):'Unassigned';
const callerOf=c=>c.source==='ai'?'AI agent':nameOf(c.agent_id);
const aiSetUp=()=>!!(S.cfg.ai&&S.cfg.ai.agentId);
const aiOn=()=>S.cfg.ai?.enabled!==false;
const aiReady=()=>aiSetUp()&&aiOn();
const stagePill=id=>`<span class="pill" style="color:${stageColor(id)}"><span class="dot"></span><span style="color:var(--fg)">${esc(stage(id)?.name||id||'New')}</span></span>`;
const prioLabel=p=>p?`<span class="small prio-${esc(p)}">● ${esc(p[0].toUpperCase()+p.slice(1))}</span>`:'';
/* Form screening answers (supabase/screening-answers.sql): can they attend the dates, is the fee suitable */
const SCR_D={yes:['ok','Dates: Yes'],next:['mid','Dates: Next batch'],no:['no','Dates: No']},SCR_F={yes:['ok','Fee: Yes'],discuss:['mid','Fee: Discuss'],no:['no','Fee: No']};
const scrChips=l=>[SCR_D[l.screen_dates],SCR_F[l.screen_fee]].filter(Boolean).map(([c,t])=>`<span class="chip-scr ${c}">${t}</span>`).join('');
const scrOpts=sel=>opt('','Any form answer',sel)+opt('1','Call 1st: yes to dates and fee',sel)+opt('2','Call 2nd: next batch or discuss fee',sel)+opt('3','Call last: no to dates or fee',sel)+opt('_none','No form answers',sel);
const isOpen=l=>!['won','lost'].includes(l.stage);
const srcBadge=s=>s==='phone'?'<span class="src phone">Phone app</span>':s==='ai'?'<span class="src ai">AI agent</span>':'<span class="src">Logged by hand</span>';

/* ---------- toast / confirm / errors ---------- */
let toastT;
function toast(msg){const t=$('#toast');t.textContent=msg;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,Math.min(12000,3000+String(msg).length*45))}
function fail(e){console.error(e);toast(e&&e.message?String(e.message).replace(/^DUPLICATE_LEAD: (\w)/,(_,c)=>c.toUpperCase()):'Something went wrong. Try again.')}
function arm(btn,fn,label='Click again to confirm'){
  if(btn.dataset.armed){if(now()-btn.dataset.armed<500)return;delete btn.dataset.armed;const orig=btn.dataset.orig||btn.innerHTML;btn.disabled=true;btn.textContent='Working…';
    Promise.resolve().then(fn).catch(fail).finally(()=>{btn.disabled=false;btn.innerHTML=orig;delete btn.dataset.orig});return}
  const orig=btn.innerHTML;btn.dataset.orig=orig;btn.dataset.armed=now();btn.textContent=label;
  setTimeout(()=>{if(btn.dataset.armed){delete btn.dataset.armed;delete btn.dataset.orig;btn.innerHTML=orig}},4000);
}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast('Copied')}catch(e){toast('Copy failed. Select the text and copy it.')}}
async function R(p){const r=await p;if(r.error)throw r.error;return r}
async function rpc(n,a){const{data,error}=await sb.rpc(n,a);if(error)throw error;return data}
async function fn(body){
  const{data,error}=await sb.functions.invoke('ai',{body});
  if(error){let m=error.message;try{const j=await error.context.json();if(j&&j.error)m=j.error}catch(_){}throw new Error(m)}
  if(data&&data.error)throw new Error(data.error);return data;
}
const loadingHTML='<div class="skel" aria-label="Loading"><i></i><i></i><i></i><i></i></div>';
/* Round badge with a person's initials, coloured from their name */
const avatar=(name,cls='',id)=>{const ph=id&&member(id)?.photo;if(ph&&/^data:image\/(jpeg|png|webp);base64,/.test(ph))return `<span class="av av-ph ${cls}" aria-hidden="true"><img src="${esc(ph)}" alt=""></span>`;const n=String(name||'?').trim();const ini=n.split(/\s+/).slice(0,2).map(w=>w[0]||'').join('')||'?';let h=0;for(const c of n)h=(h*31+c.charCodeAt(0))>>>0;
  return `<span class="av ${cls}" aria-hidden="true">${esc(ini)}</span>`};

/* ---------- charts ---------- */
function niceMax(v){if(v<=4)return 4;const p=Math.pow(10,Math.floor(Math.log10(v)));const n=v/p;return (n<=2?2:n<=5?5:10)*p}
function barChart(b){
  const W=640,H=210,L=34,B=24,T=10,R_=6;const mx=niceMax(Math.max(1,...b.map(x=>x.a+x.b)));
  const iw=W-L-R_,ih=H-T-B,bw=iw/Math.max(1,b.length),gap=Math.min(10,bw*.3);const tk=mx%4===0?4:5;
  let g='';for(let k=0;k<=tk;k++){const v=mx*k/tk,y=T+ih-ih*k/tk;g+=`<line x1="${L}" x2="${W-R_}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${L-6}" y="${y+3}" text-anchor="end">${Math.round(v)}</text>`}
  const every=Math.ceil(b.length/12);
  b.forEach((x,i)=>{const X=L+i*bw+gap/2,w=bw-gap,ha=ih*x.a/mx,hb=ih*x.b/mx,y0=T+ih;
    const dl=`style="animation-delay:${Math.min(i*45,700)}ms"`;g+=`<rect class="gb" ${dl} x="${X}" y="${y0-ha}" width="${w}" height="${ha}" fill="var(--c-green)" rx="3"><title>${esc(x.label)}: ${x.a} connected</title></rect><rect class="gb" ${dl} x="${X}" y="${y0-ha-hb}" width="${w}" height="${hb}" fill="var(--c-orange)" opacity=".85" rx="3"><title>${esc(x.label)}: ${x.b} not connected</title></rect>`;
    if(i%every===0)g+=`<text x="${X+w/2}" y="${H-6}" text-anchor="middle">${esc(x.label)}</text>`});
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calls over time">${g}</svg><div class="legend"><span><i style="background:var(--c-green)"></i>Connected</span><span><i style="background:var(--c-orange);opacity:.85"></i>Not connected</span></div></div>`;
}
/* Donut chart: one slice per row (its colour and share), the total in the middle */
function donut(rows,total){const R=52,C=2*Math.PI*R;let acc=0;
  const segs=total?rows.map(r=>{const len=r.v/total*C,gap=rows.length>1&&len>4?2:0,s=`<circle class="seg" cx="70" cy="70" r="${R}" stroke="${r.color}" stroke-dasharray="${(len-gap).toFixed(2)} ${(C-len+gap).toFixed(2)}" stroke-dashoffset="${(-acc).toFixed(2)}"><title>${esc(r.label)}: ${r.v}</title></circle>`;acc+=len;return s}).join(''):`<circle class="seg" cx="70" cy="70" r="${R}" stroke="var(--ring-track)"/>`;
  return `<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="${total} leads">${segs}<circle class="hole" cx="70" cy="70" r="41"/></svg><div class="dn"><b data-count="${total}">${total}</b><span>leads</span></div></div>`}
function hbars(rows){const mx=Math.max(1,...rows.map(r=>r.v));
  return rows.map((r,i)=>{const tag=r.act?'button':'div',at=r.act?` type="button" data-act="${esc(r.act)}" data-v="${esc(r.key)}" title="Show these ${r.v} leads"`:` title="${esc(r.label)}"`;
    return `<${tag} class="hbar${r.act?' hbar-btn':''}"${at} style="--d:${Math.min(i*60,600)}ms"><span class="small" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(r.label)}</span><div class="track"><div class="fill" style="width:${r.v/mx*100}%;background:${r.color||'var(--accent)'}"></div></div><span class="num small" style="text-align:right">${r.v}${r.share!=null?`<small class="hbar-share">${r.share}%</small>`:''}</span></${tag}>`}).join('')||'<p class="muted small">No data yet.</p>'}
function buckets(st,from,to){
  if(to-from<=DAY){const out=[];for(let h=8;h<=21;h++){const v=st.by_hour?.[h]||{a:0,b:0};out.push({label:(h%12||12)+(h<12?'a':'p'),a:v.a,b:v.b})}
    Object.entries(st.by_hour||{}).forEach(([h,v])=>{h=+h;if(h<8){out[0].a+=v.a;out[0].b+=v.b}if(h>21){out[13].a+=v.a;out[13].b+=v.b}});return out}
  const out=[];for(let t=from;t<to;t+=DAY){const v=st.by_day?.[ymd(t)]||{a:0,b:0};out.push({label:fmtD(t),a:v.a,b:v.b})}return out;
}

/* ---------- selects ---------- */
const opt=(v,l,sel)=>`<option value="${esc(v)}"${String(v)===String(sel??'')?' selected':''}>${esc(l)}</option>`;
const stageOpts=(sel,blank)=>(blank?opt('',blank,sel):'')+stagesX().map(s=>opt(s.id,s.name,sel)).join('');
const campOpts=(sel,blank)=>(blank?opt('',blank,sel):'')+S.campaigns.map(c=>opt(c.id,c.name,sel)).join('');
const agentOpts=(sel,blank,former)=>(blank?opt('',blank,sel):'')+agents().map(m=>opt(m.id,m.name,sel)).join('')+S.team.filter(m=>!m.active&&(m.id===sel||former&&left(m))).map(m=>opt(m.id,m.name+' (left)',sel)).join('');
const isPaper=v=>/^newspaper$/i.test(String(v||'').trim());
const srcLabel=l=>[l.source,l.source_detail].map(x=>String(x||'').trim()).filter(Boolean).filter((x,i,a)=>!i||x.toLowerCase()!==a[0].toLowerCase()).join(' · ');   // "NEWSPAPER · Dinamalar", "YOUTUBE · gold_appraiser_tn_jan27"
// "Where did you see us?" for leads added by hand from a phone call, a walk-in or a referral (saved as the source detail)
const SEEN=['Google search','YouTube','Facebook / Instagram','Newspaper','Friend / past student','Other'];
const askSeen=v=>/^(incoming call|walk[-_ ]?in(_lead)?|referral)$/i.test(String(v||'').trim());
const seenOf=l=>askSeen(l.source)?SEEN.find(x=>String(l.source_detail||'').toLowerCase().startsWith(x.toLowerCase()))||'':'';
// the ad a website enquiry came from (supabase/web-enquiry.sql saves the link's utm codes and Google's click ID)
const adInfo=l=>{const e=l.extra&&typeof l.extra==='object'?l.extra:{};
  return [e.utm_source&&'utm_source: <b>'+esc(e.utm_source)+'</b>',e.utm_campaign&&'utm_campaign: <b>'+esc(e.utm_campaign)+'</b>',e.utm_medium&&'utm_medium: '+esc(e.utm_medium),
    e.utm_content&&'utm_content: '+esc(e.utm_content),e.utm_term&&'utm_term: '+esc(e.utm_term),(e.gclid||e.gbraid||e.wbraid)&&'Google click ID saved'].filter(Boolean).join(' · ')};
// Merged sources (supabase: leads_source_upper): every "Facebook – <page>" is FACEBOOK; Phone call and Others are INCOMING CALL
const srcMerge=x=>{const u=String(x).trim().toUpperCase();return /^(FACEBOOK.*|FB( ADS?| LEADS?)?|META( ADS?| LEADS?)?)$/.test(u)?'FACEBOOK':['PHONE CALL','OTHERS','OTHER'].includes(u)?'INCOMING CALL':u};
const srcOpts=(sel,blank)=>(blank?opt('',blank,sel):'')+[...new Set([...S.cfg.sources,...(S.lsNames||[]),'Interakt','WhatsApp','Newspaper',...(sel&&sel!=='_none'?[sel]:[])].map(srcMerge))].map(s=>opt(s,s,String(sel||'').toUpperCase())).join('');   // sources are saved in capitals (supabase/sources-caps.sql)
const prioOpts=(sel,blank)=>(blank?opt('',blank,sel):'')+opt('hot','Hot',sel)+opt('warm','Warm',sel)+opt('cold','Cold',sel);
// page title with one accent letter (the Workspace look shows it in lime, like the Dashboard's ring "o")
const limeTitle=t=>{t=String(t||'');let i=t.search(/o/i),ring=i>=0;if(!ring){i=t.slice(1).search(/[aeiu]/i);i=i>=0?i+1:(t.length>1?1:0)}
  return t?`${esc(t.slice(0,i))}<span class="${ring?'ring-o':'lime-l'}">${esc(t[i])}</span>${esc(t.slice(i+1))}`:''};
const head=(title,sub,actions='')=>`<div class="page-head"><div><h1 aria-label="${esc(title)}">${limeTitle(title)}</h1>${sub?`<p class="muted">${sub}</p>`:''}</div><div class="row">${actions}</div></div>`;
const endToday=()=>sod(now())+DAY;

/* ---------- data operations ---------- */
async function addActivity(leadId,kind,text='',data={}){return R(sb.from('activities').insert({lead_id:leadId,actor_id:S.me.id,kind,text,data}))}
// Interested, Payment pending and Converted need the program they want (the batch details and reports depend on it)
const HOT_STAGES=['interested','negotiation','won'];
async function changeStage(l,to){if(!l||stId(l)===to)return;
  const {data:cur}=await R(sb.from('leads').select('id,stage,tags,campaign_id').eq('id',l.id).maybeSingle());   // as it is now: the copy on the screen can be older
  if(!cur){toast('This lead is not available to you.');return false}
  if(stId(cur)===to)return;
  const d={stage:to};l.campaign_id=cur.campaign_id;
  if(HOT_STAGES.includes(to)&&!l.campaign_id&&!l.contact_only&&progList().length){const c=await askProgram(stage(to)?.name||to);if(!c)return false;
    await rpc('set_lead_program',{p_lead:l.id,p_campaign:c});l.campaign_id=c}
  if(to===OLD||(to==='won'&&(cur.tags||[]).includes(OLD_TAG))){const un=to===OLD&&cur.stage==='won'&&await askUncount(l);if(un===null)return false;await saveOld([cur],to,un);return}
  if(!(await scrOk(l,to)))return false;
  if(to==='lost'&&S.hasLost){const r=await askLost(1,l);if(r===null)return false;if(typeof r==='object'){const x=await changeStage(l,r.stage);if(x===false)return false;if(r.unreach)await markUnreach([l.id]);return {kept:r.stage}}d.lost_reason=r}
  await R(sb.from('leads').update(d).eq('id',l.id));await addActivity(l.id,'stage',d.lost_reason?'Reason: '+d.lost_reason:'',{from:stHist(cur),to,reason:d.lost_reason||undefined})}
/* Save leads as Old converted, or make Old converted people Converted (they paid for another training: a new conversion).
   rows: id, stage and tags as they are in the database now. Leads with the same tags are saved together. un: see askUncount. */
async function saveOld(rows,to,un){
  const bare=x=>(x.tags||[]).filter(t=>t!==OLD_TAG);
  const put=async(list,tagsOf,d)=>{const g=new Map();for(const x of list){const t=tagsOf(x),k=JSON.stringify(t);if(!g.has(k))g.set(k,{t,ids:[]});g.get(k).ids.push(x.id)}
    for(const {t,ids} of g.values())for(const c of chunk(ids,200))await R(sb.from('leads').update({...d,tags:t}).in('id',c))};
  if(to===OLD){await put(rows.filter(x=>x.stage!=='won'&&(x.tags||[]).includes(OLD_TAG)),bare,{});   // an open lead that has the tag: the database takes it off when such a lead becomes Converted, so it goes first
    await put(rows,x=>[...bare(x),OLD_TAG],{stage:'won',next_follow_up_at:null})}
  else await put(rows,bare,{stage:'won'});
  for(const c of chunk(rows,200))await R(sb.from('activities').insert(c.map(x=>({lead_id:x.id,actor_id:S.me.id,kind:'stage',data:{from:stHist(x),to:to===OLD?OLD_TAG:to,...(un?{uncount:true}:{})}}))))}
/* A Converted person is marked Old converted by hand. Were they counted as a conversion by mistake (they had joined before), or did they really
   join then? Resolves with true (take it out), false (leave the count as it is) or null (closed). Not asked within a day: the database takes
   that out by itself (supabase/old-converted.sql). People on the admissions list always count. */
async function askUncount(l){
  const {data}=await R(sb.from('activities').select('created_at,actor_id,student:data->student').eq('lead_id',l.id).eq('kind','stage').eq('data->>to','won').order('created_at',{ascending:false}).limit(20));
  const e=(data||[]).find(x=>!x.student&&x.actor_id);if(!e||now()-ts(e.created_at)<DAY)return false;
  return new Promise(res=>{if(S.unRes)S.unRes(null);
    modal(`<h2>Take the conversion out of the reports?</h2><p class="small muted" style="margin-top:-6px">${esc(l.name||'This person')} counts as a conversion of ${esc(fmtD(e.created_at))} (${esc(nameOf(e.actor_id))}). If they had joined before that and it was a mistake, take it out. If they really joined then, keep it.</p>
    <div class="row" style="margin-top:14px"><button class="btn primary" id="unYes">Take it out</button><button class="btn" id="unNo">Keep it counted</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
    S.unRes=res;const done=v=>()=>{const f=S.unRes;S.unRes=null;closeModal();if(f)f(v)};$('#unYes').onclick=done(true);$('#unNo').onclick=done(false)})}
/* "May have paid": what to check, and the two answers. Shown on the lead's page and over the chat */
const payStrip=(l,where)=>mayPaid(l)?`<div class="pay-strip" role="note"><div class="ps-t"><b>May have paid</b> · ${esc(rel(l.pay_alert_at))}<span>GPay scanner: look for the payment screenshot in the chat, or ask for it. CFTI website: ask the admin, the details come by mail.</span></div><div class="ps-b">${where==='lead'?`<button type="button" class="btn sm" data-act="wa">${ic('msg')}Open chat</button>`:''}<button type="button" class="btn sm primary" data-act="payYes" data-id="${l.id}">${ic('check')}Fee is paid</button><button type="button" class="btn sm" data-act="payNo" data-id="${l.id}">Not a payment</button></div></div>`:'';
const payLead=id=>S.lead?.id===id?S.lead:S.view==='wa'&&S.wa.threadLead?.id===id?S.wa.threadLead:rmLead(id);   // the copy that is on the screen now
async function payReload(id){if(S.openLead===id)loadDrawer().catch(fail);if(S.view==='wa'&&S.wa.lead===id)await waThread(S.rv).catch(fail);else rmReload()}
/* Program for a lead moved to Interested / Payment pending / Converted: resolves with the campaign id, or null if closed */
function askProgram(what){return new Promise(res=>{if(S.progRes)S.progRes(null);
  modal(`<h2>Which program do they want?</h2><p class="small muted" style="margin-top:-6px">This lead has no program yet. A lead marked ${esc(what)} needs one, so it gets the right batch details and counts in that program's reports.</p>
  <select class="input" id="apCamp" style="margin-top:12px" aria-label="Program"><option value="">Pick the program…</option>${progList().map(c=>opt(c.id,c.name)).join('')}</select>
  <div class="row" style="margin-top:12px"><button class="btn primary" id="apSave">Save</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
  S.progRes=res;
  $('#apSave').onclick=()=>{const v=$('#apCamp').value;if(!v)return toast('Pick the program');const f=S.progRes;S.progRes=null;closeModal();if(f)f(v)}})}
/* Lost reason: resolves with the reason, null if the box was closed, or {accepted:true,stage} when the lead agreed to an
   upcoming batch instead. Before a lead is marked lost the caller offers the next batch from the Training calendar
   (owner's decision, 24 Dec 2026, asked for by the ads team). Not asked for wrong numbers, unreachable leads, "do not
   contact", fee and other reasons a later date can't fix. Several leads at once: the caller ticks that each was offered. */
const LOST_SKIP=/wrong|not reachable|unreachable|switched off|asked not|not to be contacted|don.?t call|\bdnd\b|joined|already|complet|\bjob\b|placement|not enquired|mistake|language|fee|price|cost|expensive/i;
// No answer is never Lost (ads team, 25 Dec 2026): picking a no-answer reason keeps the lead in Follow-up, next call in
// 7 days, tagged Unreachable. supabase/ads-followups.sql does the same for any other way a lead is marked Lost.
const UNREACH=/not reachable|unreachable|switched off|did ?n.?t pick|not picking|no answer|not answering|no response|not responding|cut the call|ringing/i;
const isUnreach=r=>UNREACH.test(r||'')&&!/wrong/i.test(r||'');
const unreachFu=()=>sod(now())+7*DAY+10.5*36e5;
async function markUnreach(ids){for(const c of chunk(ids,200))await rpc('leads_unreachable',{p_ids:c})}
const campKind=c=>{const n=String(c?.name||'').toLowerCase();return /solar/.test(n)?'spi':/gjsci/.test(n)?'gjsci':/audit/.test(n)?'gaa':'gac'};
async function tbLoad(max=30*60e3){if(S.tb&&S.tbAt&&now()-S.tbAt<max)return S.tb;const {data,error}=await sb.from('training_batches').select('*').order('starts');if(!error){S.tb=data||[];S.tbAt=now()}else if(!S.tb)throw error;return S.tb}
const tbFresh=()=>Promise.race([tbLoad(0).catch(()=>{}),new Promise(r=>setTimeout(r,4000))]);   // for a window that sends something: the list as it is now, but never more than 4 seconds of waiting
// batches that haven't started yet: the lead's own program, or for "venue too far" the same course in the other cities that teach in its language
function lostOffers(l,reason){const c=camp(l?.campaign_id);if(!c)return [];const t0=sod(now()),far=/far|venue|distance|travel|location/i.test(reason||''),k=campKind(c);
  return (S.tb||[]).filter(x=>tbDay(x.starts)>t0&&tbOpen(x)).map(x=>({...x,i:tbInfo(x)})).filter(x=>far?x.i.kind===k&&!!x.i.camp&&x.i.camp.id!==c.id&&(!c.language||!x.i.camp.language||x.i.camp.language===c.language):x.i.camp?.id===c.id).slice(0,far?4:3)}
const tbList=bs=>bs.map(x=>`<b>${esc(tbFmt(x.starts,x.ends))}</b>`).join(', ');
function askLost(n,l){return new Promise(async res=>{if(S.lostRes)S.lostRes(null);S.lostRes=res;S.lostCtx={n,l:n===1&&l?l:null};
  if(S.lostCtx.l?.campaign_id)await tbLoad().catch(()=>{});if(S.lostRes===res)lostReasonStep()})}
function lostReasonStep(){const {n,l}=S.lostCtx||{},rs=(S.cfg.lostReasons||[]).filter(Boolean),nb=l?lostOffers(l,''):[];
  modal(`<h2>Why was ${n>1?`this group of ${n} leads`:'this lead'} lost?</h2><p class="small muted" style="margin-top:-6px">Pick the main reason. Reports → Lost reasons shows them, so you can see what to fix (fees, venue, dates…).</p>
  <p class="small muted" style="margin:6px 0 0">Couldn't reach them? Pick “Not reachable”: the lead stays in Follow-up with the next call in 7 days, and isn't marked lost.</p>
  ${nb.length?`<div class="lost-next small">Offer the next batch before marking lost: ${tbList(nb)}</div>`:''}
  <div class="dispo-grid">${rs.map(r=>`<button type="button" class="dispo" data-act="lostPick" data-v="${esc(r)}">${esc(r)}</button>`).join('')}</div>
  <label class="field" style="margin-top:12px"><span>Or type the reason</span><input class="input" id="lostOther" placeholder="e.g. Wants online classes"></label>
  ${n>1?`<label class="lost-offered small"><input type="checkbox" id="lostOffered"><span>I offered the next batch to each of these leads. Not needed for wrong numbers, unreachable leads or “do not contact”.</span></label>`:''}
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="lostPick" data-v="">Save reason</button><button class="btn" data-act="closeMd">Cancel</button></div>`)}
function lostOfferStep(reason,opts){const c=S.lostCtx,l=c.l,pc=camp(l.campaign_id),fee=cDet(pc).fee,sf=l.screen_fee||'';c.reason=reason;c.opts=opts;
  modal(`<h2>Offer the next batch first</h2><p class="small muted" style="margin-top:-6px">Reason: <b>${esc(reason)}</b>. Before this lead is marked lost, offer ${opts.length>1?'these dates':'this batch'}. If they agree, the lead stays open.</p>
  <div class="lost-batches">${opts.map((x,i)=>`<label class="lost-b"><input type="radio" name="loB" value="${i}"><span><b>${esc(tbFmt(x.starts,x.ends))}</b> · ${esc(x.i.course)}${x.i.city?' · '+esc(x.i.city):''}${x.i.camp.id!==pc.id?' <span class="muted">(another city)</span>':''}</span></label>`).join('')}</div>
  <label class="field" style="margin-top:12px"><span>If they agree: is the fee${fee?' ('+esc(fee)+')':''} OK?</span><select class="input" id="loFee">${opt('','Pick…',sf)}${opt('yes','Yes',sf)}${opt('discuss','Wants to discuss it',sf)}${opt('no','No',sf)}</select></label>
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="lostAccept">They agreed to this batch</button><button class="btn" data-act="lostDecline">Offered: still not interested</button><button class="btn ghost" data-act="lostBack">Back</button></div>`)}
// "Not interested" on a call, but they agreed to a later batch: save the call as Interested (fee OK) or Call back later instead
function lostToOutcome(o,a){const ds=S.cfg.dispositions||[];
  if(a.unreach){const u=ds.find(d=>d.id==='unreachable')||ds.find(d=>!d.connected&&d.stage==='followup');if(u)o.outcome=u.id;o.fu=unreachFu();o.askScr=false;return}
  const m=ds.find(d=>d.connected&&d.stage===a.stage)||(a.stage==='negotiation'&&ds.find(d=>d.connected&&d.stage==='interested'))||ds.find(d=>d.connected&&d.stage==='followup')||ds.find(d=>d.connected&&d.stage!=='lost');
  if(m){o.outcome=m.id;if(!o.fu&&m.fu)o.fu=fuTime('tmr')}o.askScr=false}
/* Interested and Payment pending need both call answers (can they attend the dates, is the fee OK): the ads count a lead as
   qualified only when a call confirms them (supabase/qualified-lead.sql). Owner's decision, 24 Dec 2026. */
const SCR_STAGES=['interested','negotiation'];
const scrMissing=o=>scrStage(o.outcome)&&o.askScr&&(!o.sd||!o.sf)?'Ask both and pick the answers: can they attend the dates, and is the fee OK':'';
async function scrOk(l,to){if(!l||!SCR_STAGES.includes(to)||l.contact_only)return true;
  if(l.screen_dates===undefined||l.screen_fee===undefined){const {data}=await sb.from('leads').select('screen_dates,screen_fee,contact_only').eq('id',l.id).maybeSingle();if(!data)return true;Object.assign(l,data);if(l.contact_only)return true}
  if(l.screen_dates&&l.screen_fee)return true;return askScreen(l,stage(to)?.name||to)}
function askScreen(l,what){return new Promise(async res=>{if(S.scrRes)S.scrRes(false);S.scrRes=res;S.scrLead=l;
  if(l.campaign_id)await tbLoad().catch(()=>{});if(S.scrRes!==res)return;
  const nb=lostOffers(l,''),fee=cDet(camp(l.campaign_id)).fee,sd=l.screen_dates||'',sf=l.screen_fee||'';
  modal(`<h2>Before marking ${esc(what)}</h2><p class="small muted" style="margin-top:-6px">Ask both on the call and record the answers. The ads count a lead as qualified only when they can attend (these or the next dates) and the fee is OK.</p>
  ${nb.length?`<div class="lost-next small">Upcoming batches: ${tbList(nb)}</div>`:''}
  <div class="grid2" style="margin-top:12px"><label class="field"><span>Can they attend the dates?</span><select class="input" id="asSD">${opt('','Pick…',sd)}${opt('yes','Yes',sd)}${opt('next','Not these dates: next batch',sd)}${opt('no','No',sd)}</select></label>
  <label class="field"><span>Is the fee${fee?' ('+esc(fee)+')':''} OK?</span><select class="input" id="asSF">${opt('','Pick…',sf)}${opt('yes','Yes',sf)}${opt('discuss','Wants to discuss it',sf)}${opt('no','No',sf)}</select></label></div>
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="scrSave">Save and continue</button><button class="btn" data-act="closeMd">Cancel</button></div>`)})}
const lostDispo=id=>{const d=dispo(id);return !!S.hasLost&&!!d&&d.stage==='lost'&&id!=='dnd'&&!/wrong/i.test(d.name)};
async function assignLeads(ids,to){if(!ids.length)return;for(const c of chunk(ids,200)){await R(sb.from('leads').update({assigned_to:to||null}).in('id',c));await R(sb.from('activities').insert(c.map(id=>({lead_id:id,actor_id:S.me.id,kind:'assign',data:{to:to||''}}))))}}
/* people who take no leads in a language (Settings → Lead assignment, assignment.noLang): by the program's or the lead's own language */
const refused=(who,cid,lang)=>{const no=(S.cfg.assignment?.noLang||{})[who];if(!Array.isArray(no)||!no.length)return '';const l=[camp(cid)?.language,lang].map(x=>String(x||'').trim().toLowerCase()).filter(Boolean);return no.find(x=>l.includes(String(x).toLowerCase()))||''};   // the language they don't take, or ''
const refuses=(who,cid,lang)=>!!refused(who,cid,lang);
/* the people who call: telecallers, and others who are named in the assignment rules (a manager who calls) */
const callers=()=>{const a=agents(),r=S.cfg.assignment,on=new Set(r?.enabled?(r.rules||[]).flatMap(x=>[...(x.agents||[]),...(x.backup||[])]):[]);const c=a.filter(m=>m.role==='telecaller'||m.role==='manager'&&on.has(m.id));return c.length?c:a};
/* equal shares: each lead goes to the person with the fewest so far who speaks its language, else to anyone who takes it (null = nobody here does) */
const shareOut=(leads,ids)=>{const n=Object.fromEntries(ids.map(x=>[x,0])),low=x=>String(x||'').trim().toLowerCase(),sp=Object.fromEntries(ids.map(x=>[x,(S.team.find(m=>m.id===x)?.languages||[]).map(low)]));
  return leads.map(l=>{const la=low(camp(l.campaign_id)?.language||l.language),ok=ids.filter(x=>!refuses(x,l.campaign_id,l.language)),me=la?ok.filter(x=>sp[x].includes(la)):[];const w=(me.length?me:ok).sort((a,b)=>n[a]-n[b])[0]||null;if(w)n[w]++;return w})};
async function roundRobin(ids,agentIds){if(!agentIds.length)return toast('Pick at least one person');
  const L=[];for(const c of chunk(ids,200)){const {data}=await R(sb.from('leads').select('id,campaign_id,language').in('id',c));L.push(...data)}
  const who=shareOut(L,agentIds);for(const a of agentIds)await assignLeads(L.filter((_,i)=>who[i]===a).map(l=>l.id),a);
  const no=who.filter(x=>!x).length;toast(`${L.length-no} leads shared between ${new Set(who.filter(Boolean)).size} people`+(no?`. ${no} stay as they are: none of these people takes their language.`:''))}
async function logManualCall(leadId,{outcome,secs,note,fu}){
  return R(sb.from('calls').insert({lead_id:leadId,agent_id:S.me.id,source:'manual',direction:'outgoing',started_at:iso(now()-(secs||0)*1000),duration:secs||0,outcome,note:note||'',follow_up_at:fu?iso(fu):null}));
}
async function updateBadge(){try{const s=await rpc('lead_summary',{p_agent:isMgr()?null:S.me.id,p_campaign:null,p_tz:TZ});S.badge=(s.overdue||0)+(s.today||0);renderNav()}catch(e){}}

/* ---------- views ---------- */
const V={};

/* Today's targets: one person's progress, or the team's for managers */
function targetsCard(rows,agent){
  const has=r=>r.target&&(r.target.calls||r.target.connected||r.target.converted);
  const bar=(v,g)=>{const p=g?Math.min(100,Math.round(v/g*100)):0;return `<div class="tgt"><div class="tgt-bar"><i class="${p>=100?'done':''}" style="width:${p}%"></i></div><span class="num small">${v}${g?' / '+g:''}</span></div>`};
  if(agent){const r=rows.find(x=>x.agent===agent);if(!r||!has(r))return '';
    const it=(lbl,v,g)=>g?`<div style="flex:1;min-width:150px"><div class="small muted">${lbl}</div>${bar(v,g)}</div>`:'';
    const left=Math.max(0,(r.target.calls||0)-r.calls);
    return `<div class="card" style="margin-bottom:16px"><div class="row"><h2 style="margin:0">Today's target${agent!==S.me.id?' · '+esc(r.name):''}</h2><span class="spacer"></span><span class="small muted">${left?`${left} more calls to go`:r.target.calls?'Calls target reached':''}${r.due?` · ${r.due} follow-ups due today`:''}</span></div>
      <div class="row" style="gap:18px;margin-top:10px;flex-wrap:wrap">${it('Calls',r.calls,r.target.calls)}${it('Connected',r.connected,r.target.connected)}${it('Conversions',r.converted,r.target.converted)}</div></div>`}
  const list=rows.filter(has);if(!list.length)return '';
  return `<div class="card" style="margin-bottom:16px"><h2>Today's targets</h2><div class="tbl-wrap"><table><thead><tr><th>Caller</th><th>Calls</th><th>Connected</th><th>Conversions</th><th class="r hide-sm">Follow-ups due</th></tr></thead><tbody>
    ${list.map(r=>`<tr><td><b>${esc(r.name)}</b></td><td>${bar(r.calls,r.target.calls)}</td><td>${bar(r.connected,r.target.connected)}</td><td>${bar(r.converted,r.target.converted)}</td><td class="r num hide-sm">${r.due}</td></tr>`).join('')}</tbody></table></div></div>`}

/* The rings in the dashboard banner: today's calls, connected calls and conversions against the target */
function heroRings(rows,agent,ls){const b=$('#hRings');if(!b)return;
  const pick=agent?rows.filter(r=>r.agent===agent):rows;const sum=k=>pick.reduce((a,r)=>a+(+r[k]||0),0),goal=k=>pick.reduce((a,r)=>a+(+(r.target||{})[k]||0),0);
  const due=(ls.overdue||0)+(ls.today||0),c=sum('calls'),cg=goal('calls'),k=sum('connected'),kg=goal('connected'),v=sum('converted'),vg=goal('converted');
  const of=(n,g)=>`of ${g.toLocaleString('en-IN')} target · ${Math.round(n/g*100)}%`;
  const TI={'t-blue':'phone','t-blue2':'chart','t-green':'flag','t-orange':'clock','t-maroon':'leads'};const tile=(cls,lbl,n,sub,act)=>{const tag=act?'button':'div';return `<${tag} class="tile ${cls}"${act?` type="button" ${act}`:''}><span class="ti">${ic(TI[cls]||'chart')}</span><span class="l">${lbl}</span><b class="v num" data-count="${n}">${(+n).toLocaleString('en-IN')}</b><span class="s">${sub}</span></${tag}>`};
  b.innerHTML=tile('t-blue','Calls today',c,cg?of(c,cg):'no target set')+tile('t-blue2','Connected today',k,kg?of(k,kg):`${c?Math.round(k/c*100):0}% of calls`)+tile('t-green','Converted today',v,vg?of(v,vg):`${v===1?'lead':'leads'} won today`)+
    tile('t-orange','Follow-ups due',due,`${(ls.overdue||0).toLocaleString('en-IN')} overdue`,'data-act="nav" data-v="followups"')+tile('t-maroon','Never called',ls.fresh||0,'new leads waiting','data-act="dashFresh"');countUp(b)}
/* Line chart: calls and connected calls per day (or per hour for Today) */
function lineChart(b){
  const W=640,H=220,L=36,B=26,T=12,R_=12;const mx=niceMax(Math.max(1,...b.map(x=>x.a+x.b)));
  const iw=W-L-R_,ih=H-T-B,n=b.length,step=n>1?iw/(n-1):0;const tk=mx%4===0?4:5;
  let g='';for(let k=0;k<=tk;k++){const v=mx*k/tk,y=T+ih-ih*k/tk;g+=`<line x1="${L}" x2="${W-R_}" y1="${y}" y2="${y}" stroke="var(--line)" stroke-width="1"/><text x="${L-6}" y="${y+3}" text-anchor="end">${Math.round(v)}</text>`}
  const X=i=>n>1?L+i*step:L+iw/2,Y=v=>T+ih-ih*v/mx,base=T+ih;
  const path=vals=>{const p=vals.map((v,i)=>[X(i),Y(v)]);if(p.length<2)return `M${p[0][0]} ${p[0][1]}h1`;let d=`M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`;
    for(let i=0;i<p.length-1;i++){const p0=p[i-1]||p[i],p1=p[i],p2=p[i+1],p3=p[i+2]||p2;
      d+=` C${(p1[0]+(p2[0]-p0[0])/6).toFixed(1)} ${Math.min(base,p1[1]+(p2[1]-p0[1])/6).toFixed(1)} ${(p2[0]-(p3[0]-p1[0])/6).toFixed(1)} ${Math.min(base,p2[1]-(p3[1]-p1[1])/6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`}return d};
  const tot=b.map(x=>x.a+x.b),con=b.map(x=>x.a);
  g+=`<path class="ln" d="${path(tot)}" fill="none" stroke="var(--c-blue)" stroke-width="2.5" stroke-linecap="round"/><path class="ln" d="${path(con)}" fill="none" stroke="var(--c-green)" stroke-width="2.5" stroke-linecap="round"/>`;
  const every=Math.ceil(n/10);
  b.forEach((x,i)=>{g+=`<circle cx="${X(i).toFixed(1)}" cy="${Y(tot[i]).toFixed(1)}" r="3.5" fill="var(--surface)" stroke="var(--c-blue)" stroke-width="2"><title>${esc(x.label)}: ${tot[i]} calls, ${con[i]} connected</title></circle>`;
    if(i%every===0)g+=`<text x="${X(i).toFixed(1)}" y="${H-6}" text-anchor="${i===0?'start':i===n-1?'end':'middle'}">${esc(x.label)}</text>`});
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calls and connected calls over time">${g}</svg><div class="legend"><span><i style="background:var(--c-blue)"></i>Calls</span><span><i style="background:var(--c-green)"></i>Connected</span></div></div>`}
/* A coloured mark for a lead source (its app's colour) or a campaign */
const srcIco=s=>{s=String(s||'').toUpperCase().split(' · ')[0];
  if(/YOUTUBE/.test(s))return['#c4302b',ic('play')];
  if(/INTERAKT|WHATSAPP/.test(s))return['#128c4a',ic('msg')];if(/FACEBOOK|\bFB\b/.test(s))return['#1877f2',ic('fb')];if(/INSTAGRAM/.test(s))return['#c13584','<b>IG</b>'];
  if(/GOOGLE/.test(s))return['#4285f4',ic('gads')];if(/CHATGPT|OPENAI/.test(s))return['#10a37f','<b>AI</b>'];if(/CHAT/.test(s))return['#0e7c7b',ic('msg')];
  if(/WEB/.test(s))return['#566174',ic('globe')];if(/CALL|PHONE/.test(s))return['#566174',ic('phone')];if(/PAPER/.test(s))return['#6b2a1f','<b>N</b>'];
  if(/NOT SET|NO CAMPAIGN/.test(s))return['#a0a9b4','<b>?</b>'];return['#8a94a6',`<b>${esc(s[0]||'?')}</b>`]};
const campIco=(i,label)=>/^No campaign$/.test(label)?['#a0a9b4','<b>?</b>']:[['#1d63d8','#2e8b3a','#f26b1d','#6b2a1f','#0e7c7b','#7a4fc4','#b8860b','#566174'][i%8],`<b>${esc((String(label).split(/\s[–-]\s/).pop()||label)[0]||'?')}</b>`];
const titleCase=x=>String(x||'').toLowerCase().replace(/(^|[\s(/–-])([a-z])/g,(m,a,b)=>a+b.toUpperCase()).replace(/\bChatgpt\b/g,'ChatGPT').replace(/\bAi\b/g,'AI').replace(/\b(Msme|Gjsci|Gac|Gaa)\b/g,m=>m.toUpperCase());
/* Numbers count up from 0 when a card appears */
function countUp(root){return;   // the Ledger look shows figures as they are, without a count-up
  if(matchMedia('(prefers-reduced-motion: reduce)').matches||!$('#main.anim'))return;
  (root||document).querySelectorAll('[data-count]').forEach(el=>{const end=+el.dataset.count||0;if(end<2)return;const t0=performance.now(),D=900;
    const step=t=>{const k=Math.min(1,(t-t0)/D),e=1-Math.pow(1-k,3);el.textContent=Math.round(end*e).toLocaleString('en-IN');if(k<1)requestAnimationFrame(step)};el.textContent='0';requestAnimationFrame(step)})}

/* Dashboard "Leads received" card: its own period (Today, Yesterday, … or any dates) and By source / By campaign */
const LR_P=[['','Dashboard period'],['d0','Today'],['d1','Yesterday'],['d7','Last 7 days'],['d30','Last 30 days'],['m0','This month'],['m1','Last month'],['c','Choose dates…']];
function lrRange(){const L=S.lr,d=new Date(),y=d.getFullYear(),m=d.getMonth(),t0=sod(now());
  switch(L.p){
    case'd0':return [t0,t0+DAY,'today'];
    case'd1':return [t0-DAY,t0,'yesterday'];
    case'd7':return [t0-6*DAY,t0+DAY,'in the last 7 days'];
    case'd30':return [t0-29*DAY,t0+DAY,'in the last 30 days'];
    case'm0':return [new Date(y,m,1).getTime(),t0+DAY,'this month'];
    case'm1':return [new Date(y,m-1,1).getTime(),new Date(y,m,1).getTime(),new Date(y,m-1,1).toLocaleDateString('en-IN',{month:'long',year:'numeric'})];
    case'c':{const a=L.from??t0,b=Math.max(L.to??t0,a);return [a,sod(b)+DAY,a===sod(b)?'on '+fmtDay(a):`${fmtDay(a)} – ${fmtDay(b)}`]}
    default:{const from=S.range==='0'?t0:t0-(+S.range-1)*DAY;return [from,t0+DAY,S.range==='0'?'today':`in the last ${S.range} days`]}}}
const fmtDay=t=>new Date(t).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});
async function lrFetch(agent){const [from,to,label]=lrRange();
  // new leads that arrived in the period (the contact list of imported old data is not counted)
  const dcol=S.hasEnq?'last_enquiry_at':'created_at';   // the same date as the Leads page filter: added, or enquired again
  const rows=await fetchAll(()=>{let q=sb.from('leads').select('source,source_detail,campaign_id').gte(dcol,iso(from)).lt(dcol,iso(to)).order(dcol);if(S.hasContacts)q=q.eq('contact_only',false);if(agent)q=q.eq('assigned_to',agent);return q});
  return {rows,label,agent,from,to}}
async function lrLoad(){const c=$('#lrCard');if(!c)return;const seq=S.lr.seq=(S.lr.seq||0)+1;const agent=isMgr()?(S.hAgent||null):S.me.id;
  c.style.opacity='.6';try{const d=await lrFetch(agent);if(seq===S.lr.seq)lrShow(d)}catch(e){fail(e)}finally{if(seq===S.lr.seq)c.style.opacity=''}}
function lrShow(d){const c=$('#lrCard');if(!c)return;S.lr.data=d;const L=S.lr,camp_=L.by==='camp';
  const by={},key={};for(const l of d.rows){const k=camp_?(camp(l.campaign_id)?.name||'No campaign'):(srcLabel(l).toUpperCase()||'Source not set');by[k]=(by[k]||0)+1;
    if(!(k in key))key[k]=camp_?(l.campaign_id&&camp(l.campaign_id)?l.campaign_id:'_none'):((l.source||'').trim()?l.source:'_none')}
  // one colour per line, in order, so the donut's slices are easy to tell apart
  const tot=d.rows.length||1;
  const rows=Object.entries(by).sort((a,b)=>b[1]-a[1]).map(([label,v],i)=>({label,v,share:Math.round(v/tot*100),ico:camp_?campIco(i,label):srcIco(label),...(key[label]!=null?{act:'lrOpen',key:(camp_?'c:':'s:')+key[label]}:{})}));
  const mx=Math.max(1,...rows.map(r=>r.v)),show=x=>camp_?x:/INTERAKT/.test(x)?'WhatsApp (Interakt)':titleCase(x);
  const dates=L.p==='c'?`<label class="field" style="flex:0 1 150px"><span>From</span><input class="input" type="date" id="lrFrom" value="${toDateInput(L.from??sod(now()))}" max="${toDateInput(now())}"></label><label class="field" style="flex:0 1 150px"><span>To</span><input class="input" type="date" id="lrTo" value="${toDateInput(L.to??sod(now()))}" max="${toDateInput(now())}"></label>`:'';
  c.innerHTML=`${cardH('leads','Leads received',`${esc(d.label)}${d.agent?' · assigned to '+esc(nameOf(d.agent)):''}`,`<b class="lr-n num" data-count="${d.rows.length}">${d.rows.length.toLocaleString('en-IN')}</b>`)}
    <div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap;margin:2px 0 8px"><label class="field" style="flex:1 1 150px"><span>Period</span><select class="input" id="lrP">${LR_P.map(([v,l])=>opt(v,l,L.p)).join('')}</select></label>${dates}
      <div class="row" style="gap:4px"><button class="chip-toggle" data-act="lrBy" data-v="src" aria-pressed="${!camp_}">By source</button><button class="chip-toggle" data-act="lrBy" data-v="camp" aria-pressed="${camp_}">By campaign</button></div></div>
    ${rows.length?`<div class="lr-list">${rows.map(r=>{const tag=r.act?'button':'div';return `<${tag} class="lr-row"${r.act?` type="button" data-act="lrOpen" data-v="${esc(r.key)}" title="Show these ${r.v} leads"`:''}><span class="lr-ic" style="background:${r.ico[0]}">${r.ico[1]}</span><span class="lr-mid"><span class="lr-name">${esc(show(r.label))}</span><span class="lr-bar"><i style="width:${Math.max(2,r.v/mx*100)}%;background:${r.ico[0]}"></i></span></span><b class="num">${r.v.toLocaleString('en-IN')}</b><span class="small muted num">${r.share}%</span></${tag}>`}).join('')}</div>
      <button class="btn sm" data-act="lrOpen" data-v="" style="margin-top:10px" title="Open these leads in Leads">Open these leads</button>`:'<p class="muted small">No new leads in this period.</p>'}`;countUp(c)}

/* HOME. Two looks share this page (Workspace and Soft, switched in the menu): a bar with today's follow-ups by hour,
   today's figures, the newest leads, the next follow-ups as cards, the next lead to call with its history, calls and outcomes,
   the pipeline, upcoming batches, targets, the leaderboard and leads received. The figures come from the same queries as before.
   The cards only open a lead, call it or open its WhatsApp chat: stage changes still happen on the lead, so every rule still applies. */
const ARW='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
const hourLbl=h=>`${h%12||12} ${h<12?'am':'pm'}`;
const tmLbl=t=>new Date(t).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});
const dayLbl=t=>{const d=sod(t),t0=sod(now());return d===t0?'Today':d===t0-DAY?'Yesterday':fmtD(t)};
const agoLbl=ms=>{const m=Math.max(1,Math.round(ms/60000));return m<60?`${m} min`:m<1440?`${Math.round(m/60)} h`:`${Math.round(m/1440)} d`};
const capW=x=>x?String(x)[0].toUpperCase()+String(x).slice(1):'';
V.home={mount(){
  const chips=[['0','Today'],['7','7 days'],['30','30 days']].map(([v,l])=>`<button class="chip-toggle" data-act="range" data-v="${v}" aria-pressed="${S.range===v}">${l}</button>`).join('');
  const who=isMgr()?(S.hAgent?nameOf(S.hAgent):'Whole team'):(S.me.name||'');
  return `<div class="hb-row"><div class="hb" id="hBar"></div>${S.me?`<button type="button" class="hb-me" data-act="memberEdit" data-id="${S.me.id}" title="Your photo and details" aria-label="Your photo and details">${avatar(S.me.name,'',S.me.id)}</button>`:''}</div><div class="dash-top"><div class="grow" style="min-width:0"><h1 class="dash-word" aria-label="Dashboard">Dashb<span class="ring-o">o</span>ard</h1><div class="sub">${esc(new Date().toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long'}))} · ${esc(who)}</div></div>
    <div class="dash-ctl">${chips}${isMgr()?`<select class="input" id="hAgent" aria-label="Caller">${agentOpts(S.hAgent,'Whole team')}</select>`:''}<button class="btn hide-sm" data-act="nav" data-v="leads">${ic('leads')}Leads</button><button class="btn" data-act="nav" data-v="followups">${ic('clock')}Follow-ups</button><button class="btn go" data-act="nav" data-v="dialer">${ic('phone')}Start calling</button></div></div>
    <div id="hRings" class="tiles5"></div><div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;const to=endToday(),from=S.range==='0'?sod(now()):sod(now())-(+S.range-1)*DAY;
  const agent=isMgr()?(S.hAgent||null):S.me.id;
  const lrP=lrFetch(agent);   // the Leads received card has its own period
  const dcol=S.hasEnq?'last_enquiry_at':'created_at',t0=sod(now());
  const own=q=>agent?q.eq('assigned_to',agent):q,list=q=>S.hasContacts?q.eq('contact_only',false):q;
  S.nlCtx={agent,dcol};
  const [st,ls,fu,tp,tf,nl,nc]=await Promise.all([
    rpc('dashboard_stats',{p_from:iso(from),p_to:iso(to),p_agent:agent,p_campaign:null,p_tz:TZ}),
    rpc('lead_summary',{p_agent:agent,p_campaign:null,p_tz:TZ}),
    R(own(sb.from('leads').select('*').not('stage','in','(won,lost)').eq('dnd',false).not('next_follow_up_at','is',null).lt('next_follow_up_at',iso(now()+7*DAY)).order('pay_alert_at',{ascending:false,nullsFirst:false}).order('next_follow_up_at').limit(6))),
    sb.rpc('today_progress',{p_tz:TZ,p_all:isMgr()}).then(r=>r.data||[],()=>[]),
    // today's follow-ups, for the bar at the top: only the time and the caller
    own(sb.from('leads').select('next_follow_up_at,assigned_to').not('stage','in','(won,lost)').eq('dnd',false).gte('next_follow_up_at',iso(t0)).lt('next_follow_up_at',iso(t0+DAY)).limit(5000)).then(r=>r.data||[],()=>[]),
    // the newest leads (the same date as the Leads page: added, or enquired again); "Do not contact" leads stay off the dashboard
    nlQuery(agent,dcol,S.nlF||'all').then(r=>r.data||[],()=>[]),
    list(own(sb.from('leads').select('id',{count:'exact',head:true}).gte(dcol,iso(t0)))).then(r=>r.count||0,()=>0)]);
  if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;
  const t=st.totals||{};heroRings(tp,agent,ls);hBar(tf,agent);let html='';
  if(!ls.total&&isMgr())html+=`<div class="card" style="margin-bottom:16px"><h2>Get your calling team started</h2><div class="grid3">
    <div><b>1. Invite your team</b><p class="muted small">Send them this website's link. They create an account and you approve them in Team.</p><button class="btn" data-act="nav" data-v="team">${ic('team')}Open Team</button></div>
    <div><b>2. Import leads</b><p class="muted small">Upload an Excel or CSV file and share the leads out to callers automatically.</p><button class="btn primary" data-act="import">${ic('up')}Import leads</button></div>
    <div><b>3. Install the phone app</b><p class="muted small">It logs every call and uploads recordings on its own. Get the connection code in Settings.</p><button class="btn" data-act="nav" data-v="settings">${ic('phone')}Phone app setup</button></div></div></div>`;
  const per=S.range==='0'?'Today':S.range==='7'?'Last 7 days':'Last 30 days';
  const ss=(l,n,sub,txt)=>`<div class="ss"><span class="l">${l}</span><b class="num"${n!=null?` data-count="${n}"`:''}>${n!=null?(+n).toLocaleString('en-IN'):esc(txt)}</b><span class="s">${sub}</span></div>`;
  const good=d=>['converted','interested'].includes(d.id)||/payment|next batch/i.test(d.name||'');
  const drows=[...S.cfg.dispositions.map(d=>({label:d.name,v:st.outcomes?.[d.id]||0,color:good(d)?'var(--c-good)':d.connected?'var(--c-green)':'var(--c-orange)'})),{label:'Outcome not logged yet',v:st.outcomes?._none||0,color:'var(--c-grey)'}].filter(r=>r.v).sort((a,b)=>b.v-a.v);
  const srows=stagesX().map(s=>({id:s.id,label:s.name,v:ls.stages?.[s.id]?.n||0}));
  const bk=buckets(st,from,to),cur=S.range==='0'?Math.max(0,Math.min(bk.length-1,new Date().getHours()-8)):bk.length-1;
  const next=(fu.data||[]).find(l=>!l.dnd);
  html+=`<div class="dash-main"><div class="dm-l">
    <section class="ds"><div class="ds-h nl-h"><h2>New leads</h2><span class="ds-c"><b class="num">${nc.toLocaleString('en-IN')}</b> today</span>${nlFilters()}<span class="spacer"></span><button class="btn sm" data-act="nav" data-v="leads">See all</button></div><div id="nlBox">${nlCards(nl,dcol,S.nlF&&S.nlF!=='all'?'No leads here yet.':'')}</div></section>
    <section class="ds"><div class="ds-h"><h2>Next follow-ups</h2><span class="ds-c">Overdue first</span><span class="spacer"></span><button class="btn sm" data-act="nav" data-v="followups">See all</button></div>${taskCards(fu.data)}</section>
    <div class="dash-grid dm-charts"><div class="card dash-card ch-card">${cardH('chart',S.range==='0'?'Calls by hour':'Calls per day',`${per} · ${agent?esc(nameOf(agent)):'Whole team'}`)}
      <div class="ch-stats">${ss('Calls',t.n||0,`${t.auto||0} by phone app · ${t.ai||0} by AI`)}${ss('Connected',t.conn||0,`${pct(t.n?t.conn/t.n:0)} of calls`)}${ss('Talk time',null,`avg ${dur(t.conn?t.talk/t.conn:0)} a call`,dur(t.talk).replace(/ \d+s$/,''))}${ss('Interested',t.intr||0,`${t.conn?pct(t.intr/t.conn):'0%'} of connected`)}${ss('Converted',t.conv||0,'people joined')}</div>${barChart(bk,cur)}</div>
      <div class="card dash-card">${cardH('phone','Call outcomes',per)}${hbars(drows)}</div></div>
  </div><aside class="dm-r"><div id="hNext" class="np">${loadingHTML}</div></aside></div>`;
  html+=`<div class="card dash-card" style="margin-bottom:16px">${cardH('cols','Lead pipeline',`${(ls.total||0).toLocaleString('en-IN')} leads · ${inr(ls.stages?.won?.value)} won · ${(ls.fresh||0).toLocaleString('en-IN')} never called`,`<button class="btn sm" data-act="nav" data-v="pipeline">Open pipeline</button>`)}${pipeArrows(srows)}</div>
    <div class="card dash-card hbatch" id="hBatch" hidden></div>`;
  if(!agent)html+=targetsCard(tp,null);
  if(isMgr()&&!S.hAgent){
    const rows=[...agents().filter(m=>m.role!=='admin').map(m=>({id:m.id,name:m.name,sub:m.role,s:st.by_agent?.[m.id]||{}})),...S.team.filter(m=>left(m)&&(st.by_agent?.[m.id]?.n||st.by_agent?.[m.id]?.conv)).map(m=>({id:m.id,name:m.name,sub:'left',s:st.by_agent[m.id]})),...(st.by_agent?.ai?[{name:'AI agent',sub:'voice AI',s:st.by_agent.ai}]:[])].sort((a,b)=>(b.s.n||0)-(a.s.n||0));
    const top=Math.max(1,...rows.map(r=>r.s.n||0));
    html+=`<div class="card dash-card" style="margin-top:16px">${cardH('team','Team leaderboard','Ranked by calls in this period')}<div class="lb">${rows.map(({id,name,sub,s:x},i)=>`<div class="lb-row"><span class="lb-rank r${i+1}">${i+1}</span>${avatar(name,'',id)}<div class="grow" style="min-width:0"><div class="lb-name"><b>${esc(name)}</b> <span class="small muted">${esc(sub)}</span></div><div class="lb-bar"><span style="width:${(x.n||0)/top*100}%"></span></div></div>
      <div class="lb-stats"><span><b>${x.n||0}</b>calls</span><span><b>${pct(x.n?x.conn/x.n:0)}</b>connect</span><span class="hide-sm"><b>${dur(x.talk).replace(/ \d+s$/,'')}</b>talk</span><span class="hide-sm"><b>${x.intr||0}</b>interested</span><span><b style="color:var(--call)">${x.conv||0}</b>converted</span></div></div>`).join('')||'<p class="muted small">No calls yet.</p>'}</div></div>`;
  }
  // leads received: full width at the bottom, so the whole list of sources or campaigns fits
  html+=`<div class="card dash-card lr-wide" id="lrCard" style="margin-top:16px">${loadingHTML}</div>`;
  vb.innerHTML=html;countUp(vb);lrP.then(d=>{if(rv===S.rv)lrShow(d)}).catch(()=>{const c=$('#lrCard');if(c)c.innerHTML='<p class="muted small">Could not load the leads received.</p>'});
  npLoad(next,rv).catch(()=>{const b=$('#hNext');if(b)b.innerHTML='<p class="muted small">Could not load the next lead.</p>'});
  hBatches(rv,agent).catch(()=>{});
}};
/* the black bar at the top of the dashboard: today's follow-ups by hour, done hours first, then now, then the hours still to come */
function hBar(list,agent){const b=$('#hBar');if(!b)return;
  // the day starts at 10 am: anything booked earlier is counted in the 10 am pill
  const H0=10,n=now(),by={};for(const l of list){const h=Math.max(H0,new Date(ts(l.next_follow_up_at)).getHours());const x=by[h]=by[h]||{n:0,o:{}};x.n++;if(l.assigned_to)x.o[l.assigned_to]=(x.o[l.assigned_to]||0)+1}
  const hrs=Object.keys(by).map(Number).sort((a,b)=>a-b),nowH=new Date(n).getHours();
  const chip=h=>{const x=by[h],own=agent?[]:Object.entries(x.o).sort((a,b)=>b[1]-a[1]).slice(0,2).map(([id])=>id);
    return `<span class="hb-cl${h<nowH?' past':h===nowH?' cur':''}" title="${h===H0?'Up to 10:59 am':hourLbl(h)}: ${x.n} follow-up${x.n===1?'':'s'}${own.length?' · '+esc(own.map(nameOf).join(', ')):''}"><small>${hourLbl(h)}</small>${own.map(o=>avatar(nameOf(o),'xs',o)).join('')}<b class="num">${x.n.toLocaleString('en-IN')}</b></span>`};
  const past=hrs.filter(h=>h<nowH),fut=hrs.filter(h=>h>=nowH),left=list.filter(l=>ts(l.next_follow_up_at)>=n).length;
  b.innerHTML=`<button type="button" class="hb-in" data-act="nav" data-v="followups" title="Open Follow-ups"><span class="hb-t">Today's follow-ups</span><span class="hb-d">${ic('cal')}${esc(new Date(n).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'}))}</span>
    <span class="hb-track">${past.map(chip).join('')}<span class="hb-now"><i></i>${esc(tmLbl(n))}</span>${fut.map(chip).join('')}${!hrs.length?'<span class="hb-empty">No follow-ups booked for today</span>':!left?`<span class="hb-empty">Nothing booked after ${esc(tmLbl(n))}</span>`:''}</span>
    <span class="hb-sum"><b class="num">${list.length.toLocaleString('en-IN')}</b> today${list.length?` · <b class="num">${left.toLocaleString('en-IN')}</b> to come`:''}</span><span class="hb-go">${ARW}</span></button>`}
/* New leads on the Dashboard can be filtered: hot, warm, cold, never called, or not interested (lost) */
const NL_F=[['all','All'],['hot','Hot'],['warm','Warm'],['cold','Cold'],['fresh','Never called'],['lost','Not interested']];
function nlQuery(agent,dcol,f){let q=sb.from('leads').select('id,name,phone,city,state,source,source_detail,campaign_id,assigned_to,priority,stage,call_count,created_at,last_enquiry_at,language,dnd').eq('dnd',false);
  if(S.hasContacts)q=q.eq('contact_only',false);if(agent)q=q.eq('assigned_to',agent);
  if(['hot','warm','cold'].includes(f))q=q.eq('priority',f);else if(f==='fresh')q=q.eq('call_count',0).not('stage','in','(won,lost)');else if(f==='lost')q=q.eq('stage','lost');
  return q.order(dcol,{ascending:false}).limit(8)}
const nlFilters=()=>`<div class="nl-f" role="group" aria-label="Show new leads">${NL_F.map(([k,l])=>`<button type="button" class="chip-toggle nlf-${k}" data-act="nlF" data-v="${k}" aria-pressed="${k===(S.nlF||'all')}">${k==='all'?'':'<i></i>'}${l}</button>`).join('')}</div>`;
/* the newest leads as cards: program, when they came in, source, city and how warm they are */
function nlCards(list,dcol,none){if(!list||!list.length)return `<p class="muted small">${none||'No leads yet.'}</p>`;
  const pd={hot:5,warm:3,cold:1};
  return `<div class="nl-row">${list.map(l=>{const c=camp(l.campaign_id),t=ts(l[dcol]||l.created_at),src0=String(l.source||'').trim(),src=/INTERAKT|WHATSAPP/i.test(src0)?'WhatsApp':titleCase(src0)||'Source not set',dots=pd[l.priority]||0,d=dayLbl(t);
    return `<button type="button" class="nlc" data-act="lead" data-id="${l.id}" title="Open ${esc(l.name||'this lead')}"><span class="nlc-go">${ARW}</span>${avatar(l.name)}
      <b class="nlc-name">${esc(l.name||'Unnamed')}</b><span class="nlc-sub">${esc(c?shortProg(c.name):'No program yet')} · ${esc(d==='Today'?'came in '+tmLbl(t):d)}</span>
      <span class="nlc-k"><span>Source</span><span>${l.call_count?`${l.call_count} call${l.call_count===1?'':'s'}`:'Not called yet'}</span></span>
      <span class="nlc-v"><span class="pill-s">${esc(src)}</span><span class="nlc-dots p-${esc(l.priority||'none')}" title="${esc(capW(l.priority)||'Priority not set')}">${[0,1,2,3,4].map(i=>`<i${i<dots?' class="on"':''}></i>`).join('')}</span></span>
      <span class="nlc-v">${l.city||l.state?`<span class="pill-s">${esc(l.city||l.state)}</span>`:'<span></span>'}${isMgr()&&l.assigned_to?`<span class="nlc-own">${esc(nameOf(l.assigned_to))}</span>`:''}</span></button>`}).join('')}</div>`}
/* what the next follow-up is about, from the stage and the last call's outcome */
function taskOf(l){const o=l.last_outcome,dn=dispo(o)?.name||'',s=l.stage;
  if(mayPaid(l))return ['Check the payment','<b class="rs">₹</b>'];
  if(s==='negotiation'||/payment/i.test(dn))return ['Collect the fee','<b class="rs">₹</b>'];
  if(/next batch/i.test(dn))return ['Offer the next batch',ic('cal')];
  if(o==='callback')return ['Call back',ic('phone')];
  if(o==='info_shared')return ['Follow up on details',ic('msg')];
  if(s==='interested'||o==='interested')return ['Confirm the batch',ic('cal')];
  if(['no_answer','busy','unreachable'].includes(o))return ['Try again',ic('phone')];
  if(!l.call_count)return ['First call',ic('phone')];
  return ['Follow up',ic('clock')]}
function taskCards(list){if(!list||!list.length)return '<p class="muted small">Nothing scheduled.</p>';
  return `<div class="tc-row">${list.map((l,i)=>{const f=ts(l.next_follow_up_at),late=f<now(),[t,icn]=taskOf(l),c=camp(l.campaign_id),st=stage(l.stage);
    const tags=(l.priority?`<span class="pill-s p-${esc(l.priority)}">${esc(capW(l.priority))}</span>`:'')+(l.call_count?`<span class="pill-s">${l.call_count} call${l.call_count===1?'':'s'}</span>`:'')+scrChips(l);
    return `<div class="tkc${i===0?' first':''}${late?' late':''}"><button type="button" class="tc-open" data-act="lead" data-id="${l.id}" title="Open ${esc(l.name||'this lead')}"><span class="tc-go">${ARW}</span>${avatar(l.name)}<span class="tc-who"><b>${esc(l.name||'Unnamed')}</b><span>${esc(c?shortProg(c.name):'No program yet')}${isMgr()?' · '+esc(nameOf(l.assigned_to)):''}</span></span></button>
      <div class="tc-main"><span class="tc-ic">${icn}</span><div style="min-width:0"><b class="tc-title">${esc(t)}</b><div class="tc-due">Due ${esc(dayLbl(f)==='Today'?tmLbl(f):fmtDT(f))}${late?` · <span class="tc-late">${esc(agoLbl(now()-f))} overdue</span>`:''}</div>${tags?`<div class="tc-tags">${tags}</div>`:''}</div></div>
      <div class="tc-foot"><span class="tc-st"><small>Stage</small><span>${esc(st?.name||l.stage||'')}</span></span>${l.dnd?'<span class="small muted">Do not contact</span>':`<button type="button" class="tc-b" data-act="waOpen" data-id="${l.id}" title="Company WhatsApp" aria-label="WhatsApp ${esc(l.name||'')}">${ic('msg')}</button><a class="tc-b tc-call" href="tel:${esc(normPhone(l.phone))}" title="Call ${esc(l.name||'')}" aria-label="Call ${esc(l.name||'')}">${ic('phone')}</a>`}</div></div>`}).join('')}</div>`}
/* the next lead to call (the first follow-up), with its latest calls, notes and messages */
async function npLoad(l,rv){const b=$('#hNext');if(!b)return;
  if(!l){b.innerHTML=`<div class="np-card"><span class="np-k">Next call</span><h2 class="np-name">Nothing waiting</h2><p class="np-none">No follow-ups are due in the next 7 days. New leads show on the left as they come in.</p><div class="np-acts"><button class="np-b" data-act="nav" data-v="dialer"><i>${ic('phone')}</i><span>Start calling</span></button></div></div>`;return}
  const [cr,ar]=await Promise.all([sb.from('calls').select('started_at,duration,connected,outcome,note,agent_id').eq('lead_id',l.id).order('started_at',{ascending:false}).limit(6),
    sb.from('activities').select('kind,text,data,created_at').eq('lead_id',l.id).in('kind',['note','enquiry','created','assign','msg','stage']).order('created_at',{ascending:false}).limit(8)]);
  if(rv!==S.rv||!$('#hNext'))return;
  const KN={note:'Note',enquiry:'Enquiry',created:'Lead added',assign:'Assigned',msg:'WhatsApp'};
  const ev=[...(cr.data||[]).map(c=>({t:ts(c.started_at),k:'call',h:`Call · ${esc(dispo(c.outcome)?.name||(c.connected?'Connected':'Outcome not logged'))}`,s:[c.duration?dur(c.duration):'',c.agent_id?'by '+esc(nameOf(c.agent_id)):'',c.note?esc(c.note):''].filter(Boolean).join(' · ')})),
    ...(ar.data||[]).map(a=>{if(a.kind==='stage'){const to=a.data&&(a.data.to||a.data.stage);return to?{t:ts(a.created_at),k:'stage',h:`Moved to ${esc(stage(to)?.name||to)}`,s:''}:null}
      return a.text?{t:ts(a.created_at),k:a.kind,h:esc(KN[a.kind]||'Activity'),s:esc(a.text)}:null})].filter(Boolean).sort((x,y)=>y.t-x.t).slice(0,7);
  const f=ts(l.next_follow_up_at),c=camp(l.campaign_id),late=f<now(),place=[l.city,l.state&&l.state!==l.city?l.state:''].filter(Boolean).join(', ');
  const tags=[mayPaid(l)?'May have paid':'',capW(l.priority),l.language,c?shortProg(c.name):'',stage(l.stage)?.name||'',l.call_count?`${l.call_count} call${l.call_count===1?'':'s'}`:'',isMgr()?nameOf(l.assigned_to):''].filter(Boolean);
  b.innerHTML=`<div class="np-card"><div class="np-top"><span class="np-k">Next call</span>${late?`<span class="np-late">${esc(agoLbl(now()-f))} overdue</span>`:`<span class="np-due">Due ${esc(dayLbl(f)==='Today'?tmLbl(f):fmtDT(f))}</span>`}</div>
    ${avatar(l.name,'lg')}<h2 class="np-name">${esc(l.name||'Unnamed')}</h2><div class="np-sub"><span class="num">${esc(l.phone||'')}</span>${place?' · '+esc(place):''}</div>
    <div class="np-tags">${tags.map(x=>`<span>${esc(x)}</span>`).join('')}</div>
    <div class="np-acts">${l.dnd?'':`<a class="np-b np-call" href="tel:${esc(normPhone(l.phone))}" aria-label="Call ${esc(l.name||'')}"><i>${ic('phone')}</i><span>Call</span></a><button type="button" class="np-b" data-act="waOpen" data-id="${l.id}"><i>${ic('msg')}</i><span>WhatsApp</span></button>`}<button type="button" class="np-b" data-act="lead" data-id="${l.id}"><i>${ic('edit')}</i><span>Open lead</span></button></div></div>
    <div class="np-hist"><div class="np-hh"><h3>History</h3><button type="button" class="np-x" data-act="lead" data-id="${l.id}" title="Open the full history" aria-label="Open the full history">${ARW}</button></div>
    ${ev.length?`<ol class="np-tl">${ev.map(e=>`<li class="k-${e.k}"><span class="np-when">${esc(dayLbl(e.t))}<br>${esc(tmLbl(e.t))}</span><div class="np-ev"><b>${e.h}</b>${e.s?`<span>${e.s}</span>`:''}</div></li>`).join('')}</ol>`:'<p class="np-none">No calls or notes yet.</p>'}</div>`}
/* upcoming batches from the Training calendar: course, city, dates, days to go, and how many leads are interested or still open */
async function hBatches(rv,agent){const b=$('#hBatch');if(!b)return;const t0=sod(now());
  const up=(await tbLoad()).filter(x=>x.starts&&tbDay(x.ends||x.starts)>=t0);
  // every batch that is running or starts before the end of next month (at least the next 4)
  const lim=(()=>{const d=new Date(t0);return new Date(d.getFullYear(),d.getMonth()+2,1).getTime()})();
  const tb=up.filter((x,i)=>i<4||tbDay(x.starts)<lim),later=up.length-tb.length;
  if(rv!==S.rv||!$('#hBatch'))return;if(!tb.length){b.hidden=true;return}
  const ids=[...new Set(tb.map(x=>tbInfo(x).camp?.id).filter(Boolean))],key=ids.join(',')+'|'+(agent||'');
  if(!S.hbc||S.hbc.key!==key||now()-S.hbc.at>10*60e3){const cnt={};
    await Promise.all(ids.map(async id=>{const q=st=>{let x=sb.from('leads').select('id',{count:'exact',head:true}).eq('campaign_id',id);if(S.hasContacts)x=x.eq('contact_only',false);if(agent)x=x.eq('assigned_to',agent);return st?x.eq('stage',st):x.not('stage','in','(won,lost)')};
      const [a,o]=await Promise.all([q('interested'),q(null)]);cnt[id]={i:a.count||0,o:o.count||0}}));S.hbc={key,at:now(),cnt}}
  const miss=new Set(payMiss().map(x=>x.p.b?.uid).filter(Boolean)),wt=miss.size&&isMgr()?await payWait():{};
  if(rv!==S.rv||!$('#hBatch'))return;
  b.innerHTML=`${cardH('cal','Upcoming batches','From the Training calendar',`${later?`<span class="small muted hide-sm">${later} more later</span>`:''}<button class="btn sm" data-act="nav" data-v="training">Open Training</button>`)}<div class="bt-row">${tb.map(x=>{const i=tbInfo(x),k=i.camp&&S.hbc.cnt[i.camp.id],d=Math.round((tbDay(x.starts)-t0)/DAY);
    return `<button type="button" class="btc k-${esc(i.kind)}" data-act="nav" data-v="training" title="Open the Training calendar"><span class="btc-top"><span class="btc-when">${d>0?`in ${d} day${d===1?'':'s'}`:d===0?'Starts today':'Running now'}</span><span class="btc-kind">${esc(i.kind==='spi'?'Solar':i.kind.toUpperCase())}</span></span>
      <b class="btc-city">${esc(i.city||x.location||x.title||'')}</b><span class="btc-course">${esc(i.course)}</span><span class="btc-dates num">${esc(tbFmt(x.starts,x.ends||x.starts))}</span>${miss.has(x.uid)?`<span class="btc-miss">${ic('qr')}No payment code yet${wt[i.camp.id]?` · ${wt[i.camp.id]} waiting`:''}</span>`:''}
      ${k?`<span class="btc-n"><span><b class="num">${k.i.toLocaleString('en-IN')}</b>interested</span><span><b class="num">${k.o.toLocaleString('en-IN')}</b>open leads</span></span>`:'<span class="btc-n"><span class="muted small">No program linked yet</span></span>'}</button>`}).join('')}</div>`;b.hidden=false}
/* calls per hour or day as bars: connected at the bottom (ink), not connected above (quiet); the current hour or today in the accent */
function barChart(b,cur){const W=560,H=230,L=38,B=26,T=20,R_=6;const mx=niceMax(Math.max(1,...b.map(x=>x.a+x.b)));
  const iw=W-L-R_,ih=H-T-B,n=b.length,slot=iw/n,bw=Math.max(6,Math.min(30,slot*.56)),tk=mx%4===0?4:5,y0=T+ih,every=Math.ceil(n/12);
  let g='';for(let k=0;k<=tk;k++){const y=T+ih-ih*k/tk;g+=`<line x1="${L}" x2="${W-R_}" y1="${y}" y2="${y}" class="gl"/><text x="${L-6}" y="${y+3}" text-anchor="end">${Math.round(mx*k/tk)}</text>`}
  b.forEach((x,i)=>{const cx=L+slot*(i+.5),tot=x.a+x.b,ht=ih*tot/mx,hc=ih*x.a/mx,c=i===cur;
    g+=`<g class="bg${c?' cur':''}"><title>${esc(x.label)}: ${tot} calls, ${x.a} connected</title><rect x="${(cx-slot/2).toFixed(1)}" y="${T}" width="${slot.toFixed(1)}" height="${ih}" fill="transparent"/>`;
    if(x.b){const h=Math.max(1,ht-hc-(x.a?2:0));g+=`<rect class="b-nc" x="${(cx-bw/2).toFixed(1)}" y="${(y0-ht).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3"/>`}
    if(x.a)g+=`<rect class="b-c" x="${(cx-bw/2).toFixed(1)}" y="${(y0-hc).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1,hc).toFixed(1)}" rx="3"/>`;
    if(tot&&n<=16)g+=`<text class="bv" x="${cx.toFixed(1)}" y="${(y0-ht-5).toFixed(1)}" text-anchor="middle">${tot}</text>`;
    if(i%every===0||c)g+=`<text class="bx${c?' on':''}" x="${cx.toFixed(1)}" y="${H-6}" text-anchor="middle">${esc(x.label)}</text>`;g+='</g>'});
  return `<div class="chart bchart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Calls and connected calls">${g}</svg><div class="legend"><span><i class="lg-c"></i>Connected</span><span><i class="lg-nc"></i>Not connected</span></div></div>`}
/* Dashboard pieces: card header with icon, KPI tile, pipeline stage tiles, compact follow-up rows */
function cardH(icon,title,sub,right){return `<div class="dash-h"><span class="dash-ico">${ic(icon)}</span><div class="grow" style="min-width:0"><h2>${esc(title)}</h2>${sub?`<div class="small muted">${sub}</div>`:''}</div>${right||''}</div>`}
function kpiTile(icon,col,lbl,n,sub,txt,cls,nav){const tag=nav?'button':'div';   // nav: a page, or "@action"
  return `<${tag} class="kpi ${cls||''}${nav?' kpi-btn':''}" style="--k:${col}"${nav?(nav[0]==='@'?` type="button" data-act="${nav.slice(1)}"`:` type="button" data-act="nav" data-v="${nav}"`):''}><div class="kpi-top"><span class="lbl">${esc(lbl)}</span><span class="kpi-ico">${ic(icon)}</span></div><div class="val"${n!=null?` data-count="${n}"`:''}>${n!=null?n:esc(txt)}</div><div class="sub">${sub}</div></${tag}>`}
function pipeArrows(rows){return `<div class="stage-arrows big">${rows.map(r=>`<button type="button" class="sa ${r.id==='won'?'won':r.id==='lost'?'lost':'done'}" data-act="dashStage" data-v="${esc(r.id)}" title="Open ${esc(r.label)} leads"><b class="num" data-count="${r.v}">${r.v.toLocaleString('en-IN')}</b><small>${esc(r.label)}</small></button>`).join('')}</div>`}
function pipeTiles(rows,total){return `<div class="pipe-tiles">${rows.map(r=>`<button type="button" class="pipe-tile" style="--c:${r.color}" data-act="dashStage" data-v="${esc(r.id)}" title="Open ${esc(r.label)} leads"><span class="small">${esc(r.label)}</span><b class="num" data-count="${r.v}">${r.v.toLocaleString('en-IN')}</b><span class="pipe-pct"><i style="width:${total?Math.max(2,r.v/total*100):0}%"></i></span><span class="small muted">${total?Math.round(r.v/total*100):0}%</span></button>`).join('')}</div>`}
function fuMini(list){if(!list||!list.length)return '<p class="muted small">Nothing scheduled.</p>';
  return `<div class="fu-mini">${list.map(l=>{const f=ts(l.next_follow_up_at),late=f<now();return `<div class="fu-mini-row${late?' late':''}"><button type="button" class="fu-mini-main" data-act="lead" data-id="${l.id}">${avatar(l.name)}<span class="grow" style="min-width:0"><span class="lead-name">${esc(l.name||'Unnamed')} ${prioLabel(l.priority)}</span><span class="small muted fu-prog">${esc(camp(l.campaign_id)?.name||'No program yet')}</span><span class="small fu-when-sm ${late?'prio-hot':'muted'}">${late?'Overdue · ':''}${esc(fmtDT(f))}</span></span><span class="small fu-when ${late?'prio-hot':'muted'}">${late?'Overdue · ':''}${esc(fmtDT(f))}</span></button>${l.dnd?'':`<a class="btn sm go" href="tel:${esc(normPhone(l.phone))}" aria-label="Call ${esc(l.name||'')}">${ic('phone')}<span class="hide-sm">Call</span></a>`}</div>`}).join('')}</div>`}
function fuList(list,compact){
  if(!list||!list.length)return '<p class="muted small">Nothing scheduled.</p>';
  return `<div class="list">${list.map(l=>{const f=ts(l.next_follow_up_at),late=f<now();return `<div class="li">${avatar(l.name)}<div class="grow"><div class="lead-name">${esc(l.name||'Unnamed')} ${prioLabel(l.priority)}</div><div class="lead-phone">${esc(l.phone)}${!compact&&isMgr()?' · '+esc(nameOf(l.assigned_to)):''}</div>${!compact&&l.last_outcome?`<div class="small muted">Last: ${esc(dispo(l.last_outcome)?.name||l.last_outcome)}</div>`:''}</div>
    <span class="small ${late?'prio-hot':'muted'}">${late?'Overdue ':''}${esc(fmtDT(f))}</span>
    ${l.dnd?'':`<a class="btn sm call" href="tel:${esc(normPhone(l.phone))}">${ic('phone')}Call</a>`}<button class="btn sm" data-act="lead" data-id="${l.id}">Open</button></div>`}).join('')}</div>`;
}

/* LEADS */
/* The search box: the database looks the text up once (lead_search, with an index), then the list and the tab counters read only those leads.
   More than 100 matches, fewer than 3 letters or a database without the function: every query filters by itself, as before. */
const srchText=q=>String(q||'').replace(/[%,()*\\"]/g,' ').trim();
const srchCamps=s=>{const lc=s.toLowerCase();return S.campaigns.filter(c=>c.name.toLowerCase().includes(lc)).map(c=>c.id)};
async function leadFind(){
  const s=srchText(S.lf.q);if(s.length<3||S.noFind){S.lqHit=null;return}
  const {data,error}=await sb.rpc('lead_search',{p_q:s,p_camps:srchCamps(s)});
  if(error&&/PGRST202|lead_search/.test(`${error.code||''} ${error.message||''}`))S.noFind=true;
  if(srchText(S.lf.q)===s)S.lqHit=!error&&Array.isArray(data)?{s,ids:data}:null;   // the text may have changed while the answer was on its way
}
function leadQuery(select='*',opts,f=S.lf){
  let q=sb.from('leads').select(select,opts);
  if(!isMgr())q=q.eq('assigned_to',S.me.id);
  if(f.stage)q=byStage(q,f.stage);
  if(f.camp)q=f.camp==='_none'?q.is('campaign_id',null):q.eq('campaign_id',f.camp);
  if(f.agent)q=f.agent==='_none'?q.is('assigned_to',null):q.eq('assigned_to',f.agent);
  if(f.source)q=f.source==='_none'?q.or('source.is.null,source.eq.'):q.ilike('source',f.source.replace(/[\\%_]/g,'\\$&'));   // same source in any letter case; _none = no source
  if(f.prio)q=q.eq('priority',f.prio);
  if(f.scr)q=f.scr==='_none'?q.is('call_group',null):q.eq('call_group',+f.scr);   // calling order from the form answers
  if(f.lang)q=f.lang==='_none'?q.eq('language',''):q.eq('language',f.lang);
  if(f.fu==='due')q=q.lt('next_follow_up_at',iso(endToday())).not('stage','in','(won,lost)');
  if(f.fu==='over')q=q.lt('next_follow_up_at',iso(now())).not('stage','in','(won,lost)');
  if(f.fu==='fresh')q=q.eq('call_count',0).not('stage','in','(won,lost)');   // open leads never called (as the dashboard counts them)
  if(f.fu==='contacts')q=q.eq('contact_only',true).eq('dnd',false);
  if(S.hasContacts&&!['contacts','dnd','all'].includes(f.fu)&&!f.q.trim())q=q.eq('contact_only',false); // the contact list is hidden unless asked for or searched
  if(f.fu==='dnd')q=q.eq('dnd',true);
  // date the lead came in: added, or enquired again (from / to, both days included, local time)
  const dcol=S.hasEnq?'last_enquiry_at':'created_at';
  if(f.from)q=q.gte(dcol,iso(new Date(f.from+'T00:00:00').getTime()));
  if(f.to)q=q.lt(dcol,iso(new Date(f.to+'T00:00:00').getTime()+DAY));
  const s=srchText(f.q),hit=S.lqHit;
  if(s&&hit&&hit.s===s)q=q.in('id',hit.ids.length?hit.ids:['00000000-0000-0000-0000-000000000000']);
  else if(s){const d0=s.replace(/\D/g,''),d=d0.length>10?d0.slice(-10):d0,camps=srchCamps(s);
    // name, phone, city, company, email, course (tags), notes, source and campaign name
    q=q.or([`name.ilike.%${s}%`,`city.ilike.%${s}%`,`state.ilike.%${s}%`,`company.ilike.%${s}%`,`email.ilike.%${s}%`,`source.ilike.%${s}%`,`source_detail.ilike.%${s}%`,`note.ilike.%${s}%`,...(S.hasTagsText?[`tags_text.ilike.%${s}%`]:[]),...(camps.length?[`campaign_id.in.(${camps.join(',')})`]:[]),...(d.length>=3?[`phone_key.like.%${d}%`]:[])].join(','))}
  return q;
}
/* Leads page: quick-view tabs, sorting, "came in", row menu */
const LTABS=()=>{const pay=S.cfg.stages.find(x=>/pay/i.test(x.name));const has=id=>S.cfg.stages.some(x=>x.id===id);
  return [['all','All',{}],['fresh','Never called',{fu:'fresh'}],['first','Call first',{fu:'fresh',scr:'1'}],['due','Due today',{fu:'due'}],['over','Overdue',{fu:'over'}],['hot','Hot',{prio:'hot'}],
    ...(has('interested')?[['int','Interested',{stage:'interested'}]]:[]),...(pay?[['pay',pay.name,{stage:pay.id}]]:[])]};
const ltabOn=set=>['fu','prio','stage','scr'].every(k=>(S.lf[k]||'')===(set[k]||''));
function ltabsHTML(){const c=S.ltc||{};return LTABS().map(([id,l,set])=>`<button class="ltab${ltabOn(set)?' on':''}${id==='over'?' red':''}" role="tab" aria-selected="${ltabOn(set)}" data-act="ltab" data-v="${id}">${esc(l)}<span class="num">${c[id]??'…'}</span></button>`).join('')}
const ltBase=()=>({...S.lf,fu:'',prio:'',stage:'',scr:''});
async function ltabsCount(rv,tok){const base=ltBase();
  const rs=await Promise.all(LTABS().map(([id,,set])=>leadQuery('id',{count:'exact',head:true},{...base,...set}).then(r=>[id,r.error?'–':(r.count??0)],()=>[id,'–'])));
  if(rv!==S.rv||tok!==S.lqTok)return;S.ltc=Object.fromEntries(rs);S.ltOf=JSON.stringify(base);if(rs.some(r=>r[1]==='–'))liveDue.tabs=true;   // a count that failed is asked again with the next change
  const b=$('#ltabs');if(b)b.innerHTML=ltabsHTML()}
const thSort=(k,label)=>{const on=S.lsort.k===k;return `<button class="th-sort${on?' on':''}" data-act="lSort" data-v="${k}" title="Sort by ${esc(label.toLowerCase())}">${esc(label)}<span aria-hidden="true">${on?(S.lsort.asc?'▲':'▼'):'↕'}</span></button>`};
/* When the lead came in (added, or enquired again) and from where; never-called leads older than 30 minutes are flagged */
function cameIn(l){const t=ts(l.last_enquiry_at||l.created_at);if(!t)return '<span class="muted">—</span>';const age=now()-t;
  const flag=!l.call_count&&isOpen(l)&&!l.dnd&&!l.contact_only?(age>30*6e4?'<b class="ci late">Not called</b>':'<b class="ci new">New</b>'):'';
  return `${flag}<span class="${flag&&age>30*6e4?'ci-late':''}">${esc(rel(t))}</span>${l.source?`<div class="ci-src" title="${esc(srcLabel(l))}">${esc(srcNice(srcLabel(l)))}</div>`:''}`}
// "INCOMING CALL" → "Incoming call", "WHATSAPP" → "WhatsApp"; names that are already mixed case stay as they are
const srcNice=x=>{const t=String(x||'');
  const v=t===t.toUpperCase()?t.toLowerCase().replace(/(^|[\s(/–-])([a-z])/g,(m,a,b)=>a+b.toUpperCase()):t.replace(/\b[A-Z]{4,}\b/g,w=>w[0]+w.slice(1).toLowerCase());
  return v.replace(/\bgoogle ads\b/gi,'Google Ads').replace(/\bwhatsapp\b/gi,'WhatsApp').replace(/\bchatgpt\b/gi,'ChatGPT').replace(/\bindiamart\b/gi,'IndiaMART').replace(/\bjustdial\b/gi,'JustDial').replace(/\binterakt\b/gi,'Interakt').replace(/\bfacebook\b/gi,'Facebook').replace(/\binstagram\b/gi,'Instagram').replace(/\bgoogle\b/gi,'Google').replace(/\b(msme|gjsci)\b/gi,w=>w.toUpperCase()).replace(/\bai\b/gi,'AI')};
// Campaign cell: "Gold Appraisal Training - Chennai" → Chennai (bold) over Gold Appraisal Training
const campCell=n=>{if(!n)return '<span class="muted">—</span>';const m=String(n).match(/^(.+?)\s+[-–—]\s+(.+)$/);
  return m?`<div class="camp-city" title="${esc(n)}">${esc(m[2])}</div><div class="camp-course" title="${esc(n)}">${esc(m[1])}</div>`:`<div class="camp-city" title="${esc(n)}">${esc(n)}</div>`};
const rmLead=id=>((S.view==='followups'?S.fuLeads:S.pageLeads)||[]).find(x=>x.id===id);
const rmReload=()=>(V[S.view]?.load?V[S.view].load():Promise.resolve()).catch(fail);
function rowMenu(btn,id){$('#rowMenu')?.remove();const l=rmLead(id);if(!l)return;
  const m=document.createElement('div');m.id='rowMenu';m.className='row-menu';m.setAttribute('role','menu');m.dataset.id=id;
  const d0=new Date();const at=(days,h,mi=0)=>{const d=new Date(d0);d.setDate(d.getDate()+days);d.setHours(h,mi,0,0);return d.getTime()};
  const fus=[['In 2 hours',now()+2*36e5],['Today 5 pm',at(0,17)],['Tomorrow 11 am',at(1,11)],['In 3 days, 11 am',at(3,11)]].filter(([,t])=>t>now());
  m.innerHTML=`<div class="rm-h">${esc(l.name||'Lead')}</div>
   ${mayPaid(l)?`<div class="rm-sec">May have paid</div><div class="rm-grid"><button role="menuitem" data-act="payYes" data-id="${id}">Fee is paid</button><button role="menuitem" data-act="payNo" data-id="${id}">Not a payment</button></div>`:''}
   <div class="rm-sec">Move to stage</div><div class="rm-grid">${stagesX().filter(x=>x.id!==stId(l)).map(x=>`<button role="menuitem" data-act="rmStage" data-id="${id}" data-v="${esc(x.id)}"><span class="dot" style="background:${stageColor(x.id)}"></span>${esc(x.name)}</button>`).join('')}</div>
   <div class="rm-sec">Follow-up</div><div class="rm-grid">${fus.map(([lb,t])=>`<button role="menuitem" data-act="rmFu" data-id="${id}" data-v="${t}">${esc(lb)}</button>`).join('')}${l.next_follow_up_at?`<button role="menuitem" data-act="rmFu" data-id="${id}" data-v="0">Clear follow-up</button>`:''}</div>
   <div class="rm-sec">Priority</div><div class="rm-row">${[['hot','Hot'],['warm','Warm'],['cold','Cold'],['','None']].map(([v,lb])=>`<button role="menuitem" class="${(l.priority||'')===v?'on':''}" data-act="rmPrio" data-id="${id}" data-v="${v}">${lb}</button>`).join('')}</div>`;
  document.body.appendChild(m);const r=btn.getBoundingClientRect(),w=m.offsetWidth,h=m.offsetHeight;
  m.style.left=Math.max(8,Math.min(innerWidth-w-8,r.right-w))+'px';m.style.top=(r.bottom+6+h>innerHeight?Math.max(8,r.top-h-6):r.bottom+6)+'px';
  m.querySelector('button')?.focus()}
document.addEventListener('click',e=>{const m=$('#rowMenu');if(m&&!m.contains(e.target)&&!e.target.closest('[data-act=rowMenu]'))m.remove()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#rowMenu')?.remove()});
window.addEventListener('scroll',()=>$('#rowMenu')?.remove(),{passive:true});

// Split view (owner's Option D, 22 Dec 2026): on screens 1100px and wider, Leads is a list on the left and the chosen
// lead's full page on the right (the same page the drawer shows). "Table view" switches back; phones keep the list.
const splitPref=()=>{try{return localStorage.getItem('dp_leadview')==='split'}catch(e){return false}};
const splitOn=()=>S.view==='leads'&&innerWidth>=1100&&splitPref();
const paneEmpty=()=>`<div class="empty pane-empty"><div class="em-ic">${ic('leads')}</div><h3>Pick a lead</h3><p>Choose a lead on the left to see everything about it here.</p></div>`;
function liLead(l){const fu=ts(l.next_follow_up_at),open=isOpen(l),fuCls=!fu||!open?'':fu<now()?'over':fu<endToday()?'today':'',pn=camp(l.campaign_id)?.name;
  // Kept short on purpose, like the Option D sample: who, program and executive, and when to follow up. Everything else is on the lead page beside it.
  return `<div class="li-lead${l.id===S.openLead?' on':''}${S.sel.has(l.id)?' picked':''}" data-act="lead" data-id="${l.id}" tabindex="0" role="button" aria-label="${esc(l.name||'Lead')}">
   <div class="li-pick">${avatar(l.name)}${isMgr()?`<label class="li-sel" title="Select" aria-label="Select ${esc(l.name)}"><input type="checkbox" class="selOne" data-id="${l.id}" ${S.sel.has(l.id)?'checked':''}></label>`:''}</div>
   <div class="li-main"><div class="li-top"><span class="ln">${esc(l.name||'Unnamed')}</span>${l.priority?`<span class="prio-chip ${esc(l.priority)}">${esc(l.priority[0].toUpperCase()+l.priority.slice(1))}</span>`:''}${enqChip(l)}${l.dnd?'<span class="prio-chip hot dnd-chip">Do not contact</span>':''}</div>
    <div class="li-sub"><span class="li-prog${pn?'':' none'}" title="${esc(pn||'')}">${pn?esc(shortProg(pn)):'No program'}</span>${isMgr()?`<span class="li-who">${l.assigned_to?esc(nameOf(l.assigned_to)):'Unassigned'}</span>`:''}</div></div>
   <div class="li-right">${fu&&open?`${fuCls?`<span class="li-fu ${fuCls}">${fuCls==='over'?'Overdue':'Today'}</span>`:''}<div class="li-fud">${esc(fmtD(fu))}</div>`:'<div class="li-fud muted">No follow-up</div>'}</div></div>`}
// Option B: one line per lead. Phone, city and tags also show when you hover over the name.
const pagerHTML=(count,from,pages)=>`<div class="pager"><button class="btn sm" data-act="pg" data-v="-1" ${S.page?'':'disabled'}>Previous</button><span class="small muted">Page ${S.page+1} of ${pages} · showing ${count?from+1:0}–${Math.min(count,from+S.PS)} of ${count} leads</span><button class="btn sm" data-act="pg" data-v="1" ${S.page+1<pages?'':'disabled'}>Next</button><span class="spacer"></span><label class="row small" style="gap:6px"><span class="muted">Rows per page</span><select class="input" id="lPS" style="width:auto">${[50,100,250,500,1000].map(n=>opt(n,n,S.PS)).join('')}</select></label></div>`;
const fmtPh=p=>{const m=String(p||'').replace(/\s+/g,'').match(/^\+91(\d{5})(\d{5})$/);return m?`+91 ${m[1]} ${m[2]}`:String(p||'')};
const scrDots=l=>{const dd=SCR_D[l.screen_dates],ff=SCR_F[l.screen_fee];return `<span class="b-dots" title="${esc((dd?dd[1]:'Dates: not asked')+' · '+(ff?ff[1]:'Fee: not asked'))}"><i class="${dd?dd[0]:''}"></i><i class="${ff?ff[0]:''}"></i></span>`};
const leadsB=()=>innerWidth>760;
function leadHeadB(all){return `<tr>${isMgr()?`<th class="sel-td"><input type="checkbox" id="selAll" aria-label="Select all on this page" ${all?'checked':''}></th>`:''}<th class="b-lead">${thSort('name','Lead')}</th><th class="b-ph">Phone</th><th class="b-lang" title="Language, then the form answers: dates · fee">Lang · Form</th><th>Stage</th><th class="b-prog">Program</th><th class="b-came">${thSort('came','Came in')}</th>${isMgr()?'<th class="b-who">Assigned</th>':''}<th class="b-last">${thSort('last_call_at','Last call')}</th><th class="b-fu">${thSort('next_follow_up_at','Follow-up')}</th><th class="r b-calls" title="Calls made to or from this lead so far">${thSort('call_count','Calls')}</th><th class="r"><span class="sr-only">Actions</span></th></tr>`}
function leadRowB(l){const fu=ts(l.next_follow_up_at),open=isOpen(l),d=dispo(l.last_outcome),pn=camp(l.campaign_id)?.name;
  const fuCls=!fu||!open?'':fu<now()?'over':fu<endToday()?'today':'';
  const t=ts(l.last_enquiry_at||l.created_at),age=t?now()-t:0,flag=t&&!l.call_count&&open&&!l.dnd&&!l.contact_only?(age>30*6e4?'<b class="ci late">Not called</b>':'<b class="ci new">New</b>'):'';
  const tags=[l.contact_only?'Contact list':'',...(l.tags||[])].filter(Boolean),src=l.source?srcNice(srcLabel(l)):'';
  const tip=[l.name,fmtPh(l.phone),l.city,l.language,...tags].filter(Boolean).join(' · ');
  const oc=l.last_call_at?(d?.name||l.last_outcome||'Outcome not logged'):'';
  return `<tr class="click" data-act="lead" data-id="${l.id}">${isMgr()?`<td class="sel-td"><input type="checkbox" class="selOne" data-id="${l.id}" aria-label="Select ${esc(l.name)}" ${S.sel.has(l.id)?'checked':''}></td>`:''}
   <td class="b-lead" title="${esc(tip)}"><div class="b-lc">${avatar(l.name)}<span class="ln">${esc(l.name||'Unnamed')}</span>${l.priority?`<span class="prio-chip ${esc(l.priority)}">${esc(l.priority[0].toUpperCase()+l.priority.slice(1))}</span>`:''}${enqChip(l)}${l.dnd?'<span class="prio-chip hot dnd-chip">Do not contact</span>':''}${tags.length?`<span class="b-tag">${tags.length} tag${tags.length>1?'s':''}</span>`:''}</div></td>
   <td class="b-ph">${esc(fmtPh(l.phone))}</td>
   <td class="b-lang">${l.language?esc(l.language):'<span class="muted">—</span>'}${scrDots(l)}</td>
   <td class="b-st">${stagePill(stId(l))}</td>
   <td class="b-prog" title="${esc(pn||'')}"><div class="cut">${pn?esc(shortProg(pn)):'<span class="muted">—</span>'}</div></td>
   <td class="b-came" title="${esc(t?fmtDT(t):'')}${src?' · '+esc(srcLabel(l)):''}"><div class="cut">${t?`${flag}<span class="${flag&&age>30*6e4?'ci-late':''}">${esc(rel(t))}</span>${src?`<span class="b-src"> · ${esc(src)}</span>`:''}`:'<span class="muted">—</span>'}</div></td>
   ${isMgr()?`<td class="b-who" title="${esc(l.assigned_to?nameOf(l.assigned_to):'Unassigned')}"><div class="cut${l.assigned_to?' who-c':''}">${l.assigned_to?`${avatar(nameOf(l.assigned_to),'xs',l.assigned_to)}<span>${esc(nameOf(l.assigned_to))}</span>`:'<span class="muted">Unassigned</span>'}</div></td>`:''}
   <td class="b-last" title="${esc(oc?oc+' · '+fmtDT(l.last_call_at):'Not called yet')} · ${l.call_count||0} call${l.call_count===1?'':'s'}"><div class="cut">${oc?`<span class="oc ${d?d.connected?'ok':'no':'unk'}">${esc(oc)}</span><span class="muted"> · ${esc(rel(l.last_call_at))}</span>`:'<span class="muted">Not called yet</span>'}</div></td>
   <td class="b-fu">${fu&&open?`<span class="b-fud ${fuCls}" title="${fuCls==='over'?'Overdue':fuCls==='today'?'Today':'Next follow-up'}">${esc(fmtDT(fu))}</span>`:'<span class="muted">—</span>'}</td>
   <td class="r num b-calls${l.call_count?'':' zero'}">${l.call_count||0}</td>
   <td class="r acts-td"><div class="row-acts"><button class="btn rm-btn" data-act="rowMenu" data-id="${l.id}" title="Quick actions" aria-label="Quick actions for ${esc(l.name)}" aria-haspopup="menu">⋮</button>${l.dnd?'':`<a class="btn call" href="tel:${esc(normPhone(l.phone))}" title="Call ${esc(l.name)}" aria-label="Call ${esc(l.name)}">${ic('phone')}</a><button class="btn wa" data-act="waOpen" data-id="${l.id}" title="Company WhatsApp" aria-label="WhatsApp ${esc(l.name)}">${ic('msg')}</button>`}</div></td></tr>`}
V.leads={mount(){const f=S.lf;
  return head('Leads','<span id="lcount">&nbsp;</span>',`<button class="btn only-wide" data-act="leadView" title="${splitPref()?'Show leads as a full-width table':'Show a lead list with the chosen lead beside it'}">${splitPref()?'Table view':'Split view'}</button><button class="btn" data-act="import">${ic('up')}Import</button><button class="btn" data-act="exportLeads">${ic('down')}Export</button><button class="btn primary" data-act="addLead">${ic('plus')}Add lead</button>`)+
  `<div class="toolbar flt${S.fltOpen?' open':''}${S.moreF?' more':''}"><input class="input" id="lq" type="search" placeholder="Search name, phone, city, state, course, notes" value="${esc(f.q)}" aria-label="Search leads"><button class="btn flt-btn" data-act="fltTog" aria-expanded="${!!S.fltOpen}">Filters${['stage','camp','agent','source','prio','scr','lang','fu','from','to'].filter(k=>f[k]).length?` (${['stage','camp','agent','source','prio','scr','lang','fu','from','to'].filter(k=>f[k]).length})`:''}</button>
   <select class="input${f.camp?' on':''}" id="lf-camp" aria-label="Campaign">${campOpts(f.camp,'All campaigns')}${opt('_none','No campaign',f.camp)}</select>
   ${isMgr()?`<select class="input${f.agent?' on':''}" id="lf-agent" aria-label="Assigned to">${agentOpts(f.agent,'Anyone',true)}${opt('_none','Unassigned',f.agent)}</select>`:''}
   <div class="flt-dates${f.from||f.to?' on':''}" title="Date the lead came in: added, or enquired again"><span class="muted">${S.hasEnq?'Enquired':'Added'}</span><input class="input" type="date" id="lf-from" value="${esc(f.from||'')}" aria-label="${S.hasEnq?'Enquired':'Added'} from"><span class="muted">to</span><input class="input" type="date" id="lf-to" value="${esc(f.to||'')}" aria-label="to">${f.from||f.to?`<button class="btn sm ghost" data-act="lfDates" title="Clear dates" aria-label="Clear dates">${ic('x')}</button>`:''}</div>
   <select class="input xf${f.stage?' on':''}" id="lf-stage" aria-label="Stage">${stageOpts(f.stage,'All stages')}</select>
   <select class="input xf${f.source?' on':''}" id="lf-source" aria-label="Source">${srcOpts(f.source,'All sources')}${opt('_none','Source not set',f.source)}</select>
   <select class="input xf${f.prio?' on':''}" id="lf-prio" aria-label="Priority">${prioOpts(f.prio,'Any priority')}</select>
   <select class="input xf${f.scr?' on':''}" id="lf-scr" aria-label="Form answers: calling order">${scrOpts(f.scr)}</select>
   <select class="input xf${f.lang?' on':''}" id="lf-lang" aria-label="Language">${langOpts(f.lang,'Any language')}${opt('_none','Language not set',f.lang)}</select>
   <select class="input xf${f.fu?' on':''}" id="lf-fu" aria-label="Status">${opt('','Any status',f.fu)}${opt('fresh','Never called',f.fu)}${opt('due','Follow-up due today',f.fu)}${opt('over','Follow-up overdue',f.fu)}${S.hasContacts&&isMgr()?opt('contacts','Contact list (old data), can be messaged',f.fu)+opt('all','Everything, including the contact list',f.fu):''}${opt('dnd','Do not contact',f.fu)}</select>
   <button class="btn sm ghost more-btn" data-act="moreF" aria-expanded="${!!S.moreF}">${S.moreF?'Fewer filters':'More filters'}${!S.moreF&&['stage','source','prio','scr','lang','fu'].filter(k=>f[k]).length?` (${['stage','source','prio','scr','lang','fu'].filter(k=>f[k]).length} on)`:''}</button>
   ${['stage','camp','agent','source','prio','scr','lang','fu','from','to'].some(k=>f[k])||f.q?'<button class="btn sm ghost flt-clear" data-act="lfClear">Clear all filters</button>':''}</div><div class="ltabs" id="ltabs" role="tablist" aria-label="Quick views">${ltabsHTML()}</div>${splitOn()?`<div class="lsplit"><div id="vb" class="lsplit-list">${loadingHTML}</div><div class="lsplit-pane" id="leadPane">${paneEmpty()}</div></div>`:`<div id="vb">${loadingHTML}</div>`}`;
},async load(){
  const rv=S.rv,tok=S.lqTok=(S.lqTok||0)+1,skip=S.ltSkip&&S.ltOf===JSON.stringify(ltBase());S.ltSkip=false;const from=S.page*S.PS;await leadFind().catch(()=>{S.lqHit=null});if(rv!==S.rv||tok!==S.lqTok)return;S.ltP=skip?null:ltabsCount(rv,tok);
  const so=S.lsort,sk=so.k==='came'?(S.hasEnq?'last_enquiry_at':'created_at'):so.k;
  let lq=leadQuery('*',{count:'exact'});lq=sk?lq.order(sk,{ascending:so.asc,nullsFirst:false}).order('updated_at',{ascending:false}):lq.order('updated_at',{ascending:false});
  let res;try{res=await R(lq.range(from,from+S.PS-1))}catch(e){
    if(rv===S.rv&&tok===S.lqTok){const vb=$('#vb'),lc=$('#lcount');if(lc)lc.textContent='';if(vb)vb.innerHTML=`<div class="empty"><div class="em-ic">${ic('leads')}</div><h3>Could not load the leads</h3><p>${esc(e?.message||String(e))}. Check your internet and search again.</p></div>`}
    throw e}
  const {data,count}=res;
  if(rv!==S.rv||tok!==S.lqTok)return;S.pageLeads=data;const vb=$('#vb');if(!vb)return;
  const lc=$('#lcount');if(lc)lc.textContent=`${count} ${S.lf.q||Object.values(S.lf).some(Boolean)?'matching leads':isMgr()?'leads in total':'leads assigned to you'}`;
  let html='';
  if(S.sel.size&&isMgr())html+=`<div class="bulk"><b>${S.sel.size} selected</b>
    <select id="bk-agent" aria-label="Assign to"><option value="">Assign to…</option>${agents().map(m=>opt(m.id,m.name)).join('')}<option value="_rr">Share equally among telecallers</option><option value="_none">Unassign</option></select>
    <select id="bk-stage" aria-label="Move to stage"><option value="">Move to stage…</option>${stageOpts()}</select>
    <select id="bk-camp" aria-label="Campaign"><option value="">Add to campaign…</option>${S.campaigns.map(c=>opt(c.id,c.name)).join('')}<option value="_none">Remove campaign</option></select>
    <span class="spacer"></span><button class="btn sm" data-act="bkAuto">Assign by rules</button><button class="btn sm" data-act="bkDial">${ic('phone')}Call these</button>${aiReady()?`<button class="btn sm" data-act="bkAI">${ic('spark')}AI call these</button>`:''}<button class="btn sm danger" data-act="bkDel" style="background:var(--surface)">Delete</button><button class="btn sm ghost" data-act="bkClear" style="color:var(--bg)">Clear</button></div>`;
  if(!data.length){vb.innerHTML=html+`<div class="empty"><div class="em-ic">${ic('leads')}</div><h3>${count===0&&!Object.values(S.lf).some(Boolean)?'No leads yet':'No leads match these filters'}</h3><p>${isMgr()?'Import an Excel or CSV file, or add a lead by hand.':'Your manager has not assigned leads to you yet, or none match.'}</p></div>`;return}
  const all=data.every(l=>S.sel.has(l.id));const pages=Math.ceil(count/S.PS);
  if(splitOn()&&$('#leadPane')){const so=S.lsort;
    html+=`<div class="ls-head">${isMgr()?`<label class="li-sel"><input type="checkbox" id="selAll" aria-label="Select all on this page" ${all?'checked':''}></label>`:''}<span class="small muted">${count?from+1:0}–${Math.min(count,from+S.PS)} of ${count}</span><span class="spacer"></span>
      <select class="input" id="lsSort" aria-label="Sort by">${[['','Recently updated'],['came','Came in'],['next_follow_up_at','Follow-up'],['last_call_at','Last call'],['name','Name'],['call_count','Calls']].map(([k,t])=>opt(k,t,so.k||'')).join('')}</select>${so.k?`<button class="btn sm ghost" data-act="lsDir" title="${so.asc?'Oldest / A first':'Newest / Z first'}" aria-label="Reverse the order">${so.asc?'↑':'↓'}</button>`:''}</div>
      <div class="ls-items">${data.map(liLead).join('')}</div>
      <div class="pager"><button class="btn sm" data-act="pg" data-v="-1" ${S.page?'':'disabled'}>Previous</button><span class="small muted">Page ${S.page+1} of ${pages}</span><button class="btn sm" data-act="pg" data-v="1" ${S.page+1<pages?'':'disabled'}>Next</button></div>`;
    vb.innerHTML=html;
    const pane=$('#leadPane');if(pane&&!pane.querySelector('#dwHead')){const keep=S.openLead&&data.some(l=>l.id===S.openLead)?S.openLead:data[0]?.id;if(keep)openLead(keep)}
    return}
  if(leadsB()){html+=`<div class="tbl-wrap ltb"><table><thead>${leadHeadB(all)}</thead><tbody>${data.map(leadRowB).join('')}</tbody></table></div>
    <p class="b-legend">Form answers show as two dots after the language (dates · fee): green yes, amber next batch or discuss, red no; hover shows the words. Follow-ups in red are overdue, in amber due today. Hover over a name for phone, city and tags.</p>`+pagerHTML(count,from,pages);vb.innerHTML=html;return}
  html+=`<div class="tbl-wrap lt"><table><thead><tr>${isMgr()?`<th style="width:34px" class="sel-td"><input type="checkbox" id="selAll" aria-label="Select all on this page" ${all?'checked':''}></th>`:''}<th>${thSort('name','Lead')}</th><th>Stage</th><th class="hide-sm">${thSort('came','Came in')}</th>${isMgr()?'<th class="hide-sm">Assigned</th>':''}<th class="hide-sm">Campaign</th><th>${thSort('last_call_at','Last call')}</th><th>${thSort('next_follow_up_at','Follow-up')}</th><th class="r hide-sm hide-md" title="Calls made to or from this lead so far">${thSort('call_count','Calls')}</th><th class="r"><span class="sr-only">Actions</span></th></tr></thead><tbody>
  ${data.map(l=>{const fu=ts(l.next_follow_up_at),open=isOpen(l),d=dispo(l.last_outcome);
    const fuCls=!fu||!open?'':fu<now()?'over':fu<endToday()?'today':'';
    const tags=(l.tags||[]).filter(t=>t!=='Instagram'),ig=(l.tags||[]).includes('Instagram');
    return `<tr class="click" data-act="lead" data-id="${l.id}">${isMgr()?`<td class="sel-td"><input type="checkbox" class="selOne" data-id="${l.id}" aria-label="Select ${esc(l.name)}" ${S.sel.has(l.id)?'checked':''}></td>`:''}
   <td class="lead-td"><div class="lead-cell">${avatar(l.name)}<div><div class="lead-name"><span class="ln">${esc(l.name||'Unnamed')}</span>${l.priority?`<span class="prio-chip ${esc(l.priority)}">${esc(l.priority[0].toUpperCase()+l.priority.slice(1))}</span>`:''}${enqChip(l)}${l.dnd?'<span class="prio-chip hot dnd-chip">Do not contact</span>':''}</div>
     <div class="lead-phone">${esc(l.phone)}${l.city?`<span class="lead-city"> · ${esc(l.city)}</span>`:''}</div>
     ${l.language||l.screen_dates||l.screen_fee?`<div class="lead-meta">${l.language?`<span class="chip-lang">${esc(l.language)}</span>`:''}${scrChips(l)}</div>`:''}${tags.length||ig||l.contact_only?`<div class="lead-tagline" title="${esc([l.contact_only?'Contact list':'',...(l.tags||[])].filter(Boolean).join(' · '))}">${[l.contact_only?'Contact list':'',ig?'<span class="tl-ig">Instagram</span>':'',...tags.map(t=>esc(t))].filter(Boolean).join(' · ')}</div>`:''}</div></div></td>
   <td class="st-td">${stagePill(stId(l))}</td><td class="hide-sm came-td">${cameIn(l)}</td>${isMgr()?`<td class="hide-sm"><span class="assignee">${l.assigned_to?avatar(nameOf(l.assigned_to),'xs',l.assigned_to):''}<span>${l.assigned_to?esc(nameOf(l.assigned_to)):'<span class="muted">Unassigned</span>'}</span></span></td>`:''}<td class="hide-sm camp-td">${campCell(camp(l.campaign_id)?.name)}</td>
   <td class="small hide-sm last-td">${l.last_call_at?`<span class="oc ${d?d.connected?'ok':'no':'unk'}">${esc(d?.name||(l.last_outcome?l.last_outcome:'Outcome not logged'))}</span><div class="muted">${rel(l.last_call_at)}</div>`:'<span class="muted">Not called yet</span>'}</td>
   <td class="small fu-td">${fu&&open?`<span class="fu ${fuCls}">${fuCls==='over'?'<b>Overdue</b>':fuCls==='today'?'<b>Today</b>':'<span class="sm-only">Follow-up </span>'}<span class="fu-d">${esc(fuCls==='today'?new Date(fu).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):fmtDT(fu))}</span></span>`:'<span class="muted hide-sm">—</span>'}</td><td class="r num hide-sm hide-md calls-td${l.call_count?'':' zero'}">${l.call_count||0}</td><td class="r acts-td"><div class="row-acts"><button class="btn rm-btn" data-act="rowMenu" data-id="${l.id}" title="Quick actions" aria-label="Quick actions for ${esc(l.name)}" aria-haspopup="menu">⋮</button>${l.dnd?'':`<a class="btn call" href="tel:${esc(normPhone(l.phone))}" title="Call ${esc(l.name)}" aria-label="Call ${esc(l.name)}">${ic('phone')}</a><button class="btn wa" data-act="waOpen" data-id="${l.id}" title="Company WhatsApp" aria-label="WhatsApp ${esc(l.name)}">${ic('msg')}</button>`}</div></td></tr>`}).join('')}
  </tbody></table></div>`+pagerHTML(count,from,pages);
  vb.innerHTML=html;
}};

// Split view: switch layout when the window crosses 1100px; ↑ / ↓ move through the list, Enter opens the focused lead
let splitRT;addEventListener('resize',()=>{clearTimeout(splitRT);splitRT=setTimeout(()=>{if(S.view==='followups'&&S.me&&$('#vb')&&(!!$('#vb .fut'))!==leadsB()&&$('#vb .fut,#vb .fu-list')){V.followups.load();return}if(S.view!=='leads'||!S.me)return;const want=splitOn(),has=!!$('#leadPane');
  if(want!==has){if(!want&&S.openLead&&!$('#dw')?.innerHTML){S.openLead=null;S.lead=null}render();return}
  if(!has&&$('#vb')&&(!!$('#vb .ltb'))!==leadsB()&&$('#vb table'))V.leads.load()},250)});
document.addEventListener('keydown',e=>{if(!splitOn()||!$('#leadPane')||$('#md')?.innerHTML||$('#dw')?.innerHTML||e.altKey||e.ctrlKey||e.metaKey)return;
  if(e.key==='Enter'&&e.target.classList?.contains('li-lead')){e.preventDefault();openLead(e.target.dataset.id);return}
  if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
  const ls=S.pageLeads||[];if(!ls.length)return;let i=ls.findIndex(l=>l.id===S.openLead);
  i=e.key==='ArrowDown'?Math.min(ls.length-1,i+1):Math.max(0,i-1);e.preventDefault();openLead(ls[i].id);
  document.querySelector(`#vb .li-lead[data-id="${ls[i].id}"]`)?.scrollIntoView({block:'nearest'})});

/* FOLLOW-UPS */
V.followups={mount(){
  return head('Follow-ups','Callbacks you promised. Call the overdue ones first.',`<select class="input" id="fuCamp" style="width:auto" aria-label="Campaign">${campOpts(S.fuCamp||'','All campaigns')}</select>${isMgr()?`<select class="input" id="fuAgent" style="width:auto" aria-label="Caller">${agentOpts(S.fuAgent,'Whole team')}</select>`:''}<button class="btn call" data-act="fuDial">${ic('phone')}Call all due now</button>`)+
  `<div class="fu-tabs" id="fuTabs" role="tablist" aria-label="When">${loadingHTML}</div><div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;const agent=isMgr()?S.fuAgent:S.me.id;
  const b0=sod(now()),e=endToday(),tm=e+DAY,w=e+7*DAY;
  const R5=[['over','Overdue',null,now()],['today','Later today',now(),e],['tom','Tomorrow',e,tm],['week','Next 7 days',tm,w]];
  const base=(cnt)=>{let q=sb.from('leads').select('*',cnt?{count:'exact'}:undefined).not('stage','in','(won,lost)').eq('dnd',false);if(agent)q=q.eq('assigned_to',agent);if(S.fuCamp)q=q.eq('campaign_id',S.fuCamp);return q};
  // "May have paid" is always in the first tab, also when the next call is tomorrow because nobody answered
  const rng=(q,a,b)=>a==null?q.or(`next_follow_up_at.lt.${iso(b)},pay_alert_at.not.is.null`):q.is('pay_alert_at',null).gte('next_follow_up_at',iso(a)).lt('next_follow_up_at',iso(b));
  const counts=await Promise.all(R5.map(([,,a,b])=>rng(base(true),a,b).limit(1).then(r=>r.count||0,()=>0)));
  if(rv!==S.rv)return;
  if(!S.fuTab)S.fuTab=counts[0]?'over':'today';
  const cur=R5.find(r=>r[0]===S.fuTab)||R5[0];const lim=S.fuLim||200;
  const {data}=await R(rng(base(),cur[2],cur[3]).order('pay_alert_at',{ascending:false,nullsFirst:false}).order('next_follow_up_at',{ascending:true}).limit(lim));
  if(rv!==S.rv)return;S.fuLeads=data;
  const tb=$('#fuTabs');if(tb)tb.innerHTML=R5.map(([id,l],k)=>`<button class="fu-tab ${id}${S.fuTab===id?' on':''}" role="tab" aria-selected="${S.fuTab===id}" data-act="fuTab" data-v="${id}"><span class="fu-tab-n num">${counts[k]}</span><span>${l}</span></button>`).join('');
  const vb=$('#vb');if(!vb)return;const total=counts[R5.indexOf(cur)];
  if(!data.length){vb.innerHTML=`<div class="empty"><div class="em-ic">${ic('clock')}</div><h3>${cur[0]==='over'?'No overdue follow-ups':'Nothing scheduled'}</h3><p>${cur[0]==='over'?'Every promised callback is on time.':'Follow-ups you set after a call show up here.'}</p></div>`;return}
  // overdue: grouped by how late; others: by day
  const grp=l=>{if(mayPaid(l))return 'May have paid: check first';const f=ts(l.next_follow_up_at);if(cur[0]==='over'){const d=Math.floor((b0-sod(f))/DAY);return d>=7?'More than a week late':d>=2?'2 to 7 days late':d===1?'Yesterday':'Earlier today'}
    return cur[0]==='week'?new Date(f).toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'short'}):cur[0]==='tom'?'Tomorrow':'Later today'};
  const more=total>data.length?`<div class="pager"><span class="small muted">Showing ${data.length} of ${total}</span><button class="btn sm" data-act="fuMore">Show more</button></div>`:'';
  // wide screens: one line per lead, the last call note fills the middle
  if(leadsB()){const notes=await fuNotes(data.map(l=>l.id));if(rv!==S.rv)return;const vb2=$('#vb');if(!vb2)return;
    const cols=isMgr()?10:9;let last='',rows='';
    for(const l of data){const g=grp(l);if(g!==last){rows+=`<tr class="fu-gh"><td colspan="${cols}">${esc(g)}</td></tr>`;last=g}rows+=fuRowB(l,cur[0],notes[l.id])}
    vb2.innerHTML=`<div class="tbl-wrap ltb fut"><table><thead>${fuHeadB()}</thead><tbody>${rows}</tbody></table></div>${more}`;return}
  let last='',html='';for(const l of data){const g=grp(l);if(g!==last){html+=`<div class="fu-grp">${esc(g)}</div>`;last=g}html+=fuRow(l,cur[0])}
  vb.innerHTML=`<div class="fu-list">${html}</div>${more}`;
}};
/* The latest call note (not the automatic ones) for each lead on the Follow-ups page */
async function fuNotes(ids){const out={};
  for(let i=0;i<ids.length;i+=100){try{const{data}=await sb.from('calls').select('lead_id,note,started_at').in('lead_id',ids.slice(i,i+100)).not('note','is',null).neq('note','').not('note','ilike','Auto:%').order('started_at',{ascending:false}).limit(2000);
    for(const c of data||[])if(!out[c.lead_id]&&String(c.note).trim())out[c.lead_id]=c}catch(e){}}
  return out}
const fuLate=f=>{const m=Math.round((now()-f)/6e4);return m<60?m+' min late':m<1440?Math.round(m/60)+' h late':(Math.round(m/1440)===1?'1 day late':Math.round(m/1440)+' days late')};
function fuHeadB(){return `<tr><th class="f-due">Due</th><th class="b-lead">Lead</th><th class="b-ph">Phone</th><th class="b-lang" title="Language, then the form answers: dates · fee">Lang · Form</th><th class="b-prog">Program</th><th>Stage</th><th class="f-last">Last call · note</th><th class="r b-calls" title="Calls made to or from this lead so far">Calls</th>${isMgr()?'<th class="b-who">Assigned</th>':''}<th class="r"><span class="sr-only">Actions</span></th></tr>`}
/* One follow-up as a table row (wide screens) */
function fuRowB(l,tab,nt){const f=ts(l.next_follow_up_at||l.pay_alert_at),late=f<now(),d=dispo(l.last_outcome),pn=camp(l.campaign_id)?.name;
  const tm=new Date(f).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}),dt=new Date(f).toLocaleDateString('en-IN',{day:'numeric',month:'short'});
  const tags=[l.contact_only?'Contact list':'',...(l.tags||[])].filter(Boolean),tip=[l.name,fmtPh(l.phone),l.city,l.language,...tags].filter(Boolean).join(' · ');
  const oc=l.last_call_at?(d?.name||l.last_outcome||'Outcome not logged'):'';
  // the note from the latest call that has one, unless it only repeats the outcome ("did not pick")
  const norm=x=>String(x||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(),ntx=nt?String(nt.note).replace(/\s+/g,' ').trim():'',nn=norm(ntx);
  const showNt=nn.length>3&&!(oc&&(norm(oc).includes(nn)||nn.includes(norm(oc))));
  const lcTip=[oc?oc+' · '+fmtDT(l.last_call_at):'Not called yet',`${l.call_count||0} call${l.call_count===1?'':'s'}`,ntx?`Note (${fmtDT(nt.started_at)}): ${ntx}`:''].filter(Boolean).join('\n');
  return `<tr class="click${late?' late':''}" data-act="lead" data-id="${l.id}">
   <td class="f-due" title="Follow-up was due ${esc(fmtDT(f))}">${late?`<b class="f-late">${esc(fuLate(f))}</b><span class="f-when">${esc(sod(f)===sod(now())?tm:dt)}</span>`:`<b>${esc(tm)}</b>${tab==='over'&&sod(f)!==sod(now())?`<span class="f-when">${esc(dt)}</span>`:''}`}</td>
   <td class="b-lead" title="${esc(tip)}"><div class="b-lc">${avatar(l.name)}<span class="ln">${esc(l.name||'Unnamed')}</span>${l.priority?`<span class="prio-chip ${esc(l.priority)}">${esc(l.priority[0].toUpperCase()+l.priority.slice(1))}</span>`:''}${enqChip(l,1)}${l.dnd?'<span class="prio-chip hot dnd-chip">Do not contact</span>':''}</div></td>
   <td class="b-ph">${esc(fmtPh(l.phone))}</td>
   <td class="b-lang">${l.language?esc(l.language):'<span class="muted">—</span>'}${scrDots(l)}</td>
   <td class="b-prog" title="${esc(pn||'')}"><div class="cut">${pn?esc(shortProg(pn)):'<span class="muted">—</span>'}</div></td>
   <td class="b-st">${stagePill(stId(l))}</td>
   <td class="f-last" title="${esc(lcTip)}"><div class="cut">${oc?`<span class="oc ${d?d.connected?'ok':'no':'unk'}">${esc(oc)}</span><span class="muted"> · ${esc(rel(l.last_call_at))}</span>`:'<span class="muted">Not called yet</span>'}${showNt?`<span class="f-nt">${esc(ntx)}</span>`:''}</div></td>
   <td class="r num b-calls${l.call_count?'':' zero'}">${l.call_count||0}</td>
   ${isMgr()?`<td class="b-who" title="${esc(l.assigned_to?nameOf(l.assigned_to):'Unassigned')}"><div class="cut${l.assigned_to?' who-c':''}">${l.assigned_to?`${avatar(nameOf(l.assigned_to),'xs',l.assigned_to)}<span>${esc(nameOf(l.assigned_to))}</span>`:'<span class="muted">Unassigned</span>'}</div></td>`:''}
   <td class="r acts-td"><div class="row-acts"><button class="btn rm-btn" data-act="rowMenu" data-id="${l.id}" title="Reschedule, stage, priority" aria-label="Quick actions for ${esc(l.name)}" aria-haspopup="menu">⋮</button>${l.dnd?'':`<a class="btn call" href="tel:${esc(normPhone(l.phone))}" title="Call ${esc(l.name)}" aria-label="Call ${esc(l.name)}">${ic('phone')}</a><button class="btn wa" data-act="waOpen" data-id="${l.id}" title="WhatsApp" aria-label="WhatsApp ${esc(l.name)}">${ic('msg')}</button>`}</div></td></tr>`}
/* One follow-up row: when, who, last call, and quick actions */
function fuRow(l,tab){const f=ts(l.next_follow_up_at||l.pay_alert_at),d=dispo(l.last_outcome),late=f<now();
  const lateBy=late?fuLate(f):'';
  const c=camp(l.campaign_id);
  return `<div class="fu-row${late?' late':''}" data-act="lead" data-id="${l.id}">
   <div class="fu-when"><b>${esc(new Date(f).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}))}</b><span>${late?esc(lateBy):esc(sod(f)===sod(now())?'Today':new Date(f).toLocaleDateString('en-IN',{day:'numeric',month:'short'}))}</span>${late&&sod(f)!==sod(now())?`<span class="fu-date">${esc(new Date(f).toLocaleDateString('en-IN',{day:'numeric',month:'short'}))}</span>`:''}</div>
   ${avatar(l.name)}
   <div class="fu-main"><div class="lead-name"><span class="ln">${esc(l.name||'Unnamed')}</span>${l.priority?`<span class="prio-chip ${esc(l.priority)}">${esc(l.priority[0].toUpperCase()+l.priority.slice(1))}</span>`:''}${enqChip(l,1)}${stagePill(stId(l))}</div>
     <div class="fu-sub"><span class="lead-phone">${esc(l.phone)}</span>${c?`<span><span class="fu-dot">· </span>${esc(c.name)}</span>`:''}${l.language?`<span class="chip-lang">${esc(l.language)}</span>`:''}</div>
     <div class="fu-sub">${l.last_call_at?`<span class="oc ${d?d.connected?'ok':'no':'unk'}">${esc(d?.name||'Called')}</span><span class="muted">${esc(rel(l.last_call_at))} · ${l.call_count||0} call${l.call_count===1?'':'s'}</span>`:'<span class="muted">Not called yet</span>'}</div></div>
   ${isMgr()&&l.assigned_to?`<span class="fu-agent hide-sm">${avatar(nameOf(l.assigned_to),'xs',l.assigned_to)}<span>${esc(nameOf(l.assigned_to))}</span></span>`:''}
   <div class="row-acts">${l.dnd?'':`<a class="btn call" href="tel:${esc(normPhone(l.phone))}" title="Call ${esc(l.name)}" aria-label="Call ${esc(l.name)}">${ic('phone')}</a><button class="btn wa" data-act="waOpen" data-id="${l.id}" title="WhatsApp" aria-label="WhatsApp ${esc(l.name)}">${ic('msg')}</button>`}<button class="btn rm-btn" data-act="rowMenu" data-id="${l.id}" title="Reschedule, stage, priority" aria-label="Quick actions for ${esc(l.name)}" aria-haspopup="menu">⋮</button></div></div>`}

/* PIPELINE */
V.pipeline={mount(){const by=S.pf.by||'stage';
  const g=[['stage','Stages'],['camp','Campaigns'],...(isMgr()?[['agent','Telecallers']]:[])];
  return head('Pipeline',by==='stage'?'Leads grouped by stage. Drag a card to move the lead to another stage.':by==='camp'?'Open leads grouped by campaign.':'Open leads grouped by telecaller.',`<select class="input" id="pfCamp" style="width:auto" aria-label="Campaign">${campOpts(S.pf.camp,'All campaigns')}</select>${isMgr()?`<select class="input" id="pfAgent" style="width:auto" aria-label="Caller">${agentOpts(S.pf.agent,'Anyone')}</select>`:''}`)+
  `<div class="row pf-by" role="group" aria-label="Group by"><span class="small muted">Group by</span>${g.map(([v,l])=>`<button class="chip-toggle" data-act="pfBy" data-v="${v}" aria-pressed="${by===v}">${l}</button>`).join('')}</div><div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;const agent=isMgr()?(S.pf.agent||null):S.me.id;const by=S.pf.by||'stage';
  const base=()=>{let q=sb.from('leads').select('*',{count:'exact'}).order('updated_at',{ascending:false}).limit(40);if(S.hasContacts)q=q.eq('contact_only',false);if(agent)q=q.eq('assigned_to',agent);if(S.pf.camp)q=q.eq('campaign_id',S.pf.camp);return q};
  const PAL=['var(--s1)','var(--s2)','var(--s6)','var(--s4)','var(--s5)','var(--s8)','var(--s3)','var(--s7)'];
  let cols;
  if(by==='stage'){const summ=await rpc('lead_summary',{p_agent:agent,p_campaign:S.pf.camp||null,p_tz:TZ});
    const sx=stagesX(),rs=await Promise.all(sx.map(st=>R(byStage(base(),st.id))));
    cols=sx.map((st,i)=>({key:st.id,name:st.name,color:stageColor(st.id),rows:rs[i].data,n:summ.stages?.[st.id]?.n??rs[i].count??0,val:summ.stages?.[st.id]?.value||0,drop:true}))}
  else{const list=by==='camp'?[...S.campaigns.filter(c=>c.active!==false&&(!S.pf.camp||c.id===S.pf.camp)).map(c=>({key:c.id,name:c.name})),...(S.pf.camp?[]:[{key:'_none',name:'No campaign'}])]
      :[...agents().filter(m=>!agent||m.id===agent).map(m=>({key:m.id,name:m.name})),...(agent?[]:[{key:'_none',name:'Unassigned'}])];
    const rs=await Promise.all(list.map(c=>{let q=base().not('stage','in','(won,lost)');const col=by==='camp'?'campaign_id':'assigned_to';q=c.key==='_none'?q.is(col,null):q.eq(col,c.key);return R(q)}));
    cols=list.map((c,i)=>({...c,color:c.key==='_none'?'var(--muted)':PAL[i%PAL.length],rows:rs[i].data,n:rs[i].count||0,val:0})).filter(c=>c.n||c.key!=='_none')}
  if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;
  vb.innerHTML=cols.length?`<div class="kanban">${cols.map(c=>`<div class="col${c.drop?'':' nodrop'}" ${c.drop?`data-stage="${esc(c.key)}"`:''} style="--cc:${c.color}"><div class="col-head"><div class="grow"><b>${esc(c.name)}</b>${c.val?`<div class="small muted num">${inr(c.val)}</div>`:''}</div><span class="col-n num">${c.n}</span></div>
    <div class="col-body">${c.rows.map(l=>pfCard(l,by)).join('')||'<p class="small muted" style="text-align:center;margin:18px 0">No leads</p>'}
    ${c.n>c.rows.length?`<button class="btn sm col-more" data-act="stageLeads" data-v="${esc(by+':'+c.key)}">+${c.n-c.rows.length} more in Leads</button>`:''}</div></div>`).join('')}</div>`
    :`<div class="empty"><h3>Nothing to show</h3><p>No campaigns or telecallers match these filters.</p></div>`;
}};
/* One lead card on the Pipeline board */
function pfCard(l,by){const fu=ts(l.next_follow_up_at),open=isOpen(l),over=fu&&open&&fu<now(),today=fu&&open&&!over&&fu<endToday(),d=dispo(l.last_outcome);
  const sub=by==='stage'?(camp(l.campaign_id)?.name||''):by==='camp'?'':(camp(l.campaign_id)?.name||'');
  return `<div class="kcard${over?' over':''}" ${by==='stage'?'draggable="true"':''} data-id="${l.id}" data-act="lead" title="${esc(l.name||'')}">
   <div class="kc-top">${avatar(l.name,'sm')}<div class="grow" style="min-width:0"><div class="kc-name">${esc(l.name||'Unnamed')}</div><div class="lead-phone">${esc(l.phone)}</div></div>${l.priority?`<span class="prio-chip ${esc(l.priority)}">${esc(l.priority[0].toUpperCase()+l.priority.slice(1))}</span>`:''}</div>
   ${by!=='stage'||sub?`<div class="kc-sub">${by!=='stage'?stagePill(stId(l)):''}${sub?`<span class="kc-camp">${esc(sub)}</span>`:''}</div>`:''}
   <div class="kc-foot"><span class="grow">${fu&&open?`<span class="fu ${over?'over':today?'today':''}">${over?'<b>Overdue</b>':today?'<b>Today</b>':''}${esc(today?new Date(fu).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):fmtD(fu))}</span>`:l.last_call_at?`<span class="oc ${d?d.connected?'ok':'no':'unk'}">${esc(d?.name||'Called')}</span>`:'<span class="muted">Not called yet</span>'}</span>${isMgr()&&by!=='agent'&&l.assigned_to?`<span title="${esc(nameOf(l.assigned_to))}">${avatar(nameOf(l.assigned_to),'xs',l.assigned_to)}</span>`:''}${l.language?`<span class="chip-lang">${esc(l.language)}</span>`:''}</div></div>`}

/* TRAINING CALENDAR: batches from the Google Calendar (supabase/training-calendar.sql) */
const TB_CITY={chn:'Chennai',chennai:'Chennai',vjw:'Vijayawada',vijayawada:'Vijayawada',hyd:'Hyderabad',hyderabad:'Hyderabad',mum:'Mumbai',mumbai:'Mumbai',mys:'Mysuru',mysuru:'Mysuru',mysore:'Mysuru',blr:'Bengaluru',bangalore:'Bengaluru',bengaluru:'Bengaluru',cbe:'Coimbatore',coimbatore:'Coimbatore',madurai:'Madurai',try:'Trichy',trichy:'Trichy',trichi:'Trichy',tiruchy:'Trichy',tiruchi:'Trichy',tiruchirappalli:'Trichy',delhi:'Delhi',pune:'Pune',kolkata:'Kolkata'};
function tbInfo(b){const w=String(b.title||'').toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const city=w.map(x=>TB_CITY[x]).find(Boolean)||'';const kind=(w.includes('spi')||w.includes('solar'))?'spi':w.includes('gjsci')?'gjsci':(w.includes('gaa')||w.includes('audit'))?'gaa':'gac';
  const course=kind==='spi'?'Solar Power Installation':kind==='gaa'?'Gold Audit and Appraisal':kind==='gjsci'?'Gold Appraisal – GJSCI':'Gold Appraisal (GAC)';
  const c=S.campaigns.find(c=>{const n=c.name.toLowerCase();return city&&n.includes(city.toLowerCase().slice(0,6))&&(kind==='spi'?/solar/.test(n):kind==='gaa'?/audit/.test(n):kind==='gjsci'?/gjsci/.test(n):!/audit|gjsci|solar/.test(n))});
  return {city,kind,course,camp:c,color:kind==='spi'?'var(--s4)':kind==='gaa'?'var(--s6)':kind==='gjsci'?'var(--s5)':'var(--s2)'}}
const tbDay=d=>new Date(d+'T00:00:00').getTime();
const tbFmt=(a,b)=>{const A=new Date(tbDay(a)),B=new Date(tbDay(b));const m=x=>x.toLocaleDateString('en-IN',{month:'short'});
  return a===b?`${A.getDate()} ${m(A)} ${A.getFullYear()}`:A.getMonth()===B.getMonth()?`${A.getDate()}–${B.getDate()} ${m(B)} ${B.getFullYear()}`:`${A.getDate()} ${m(A)} – ${B.getDate()} ${m(B)} ${B.getFullYear()}`};
/* A batch's designs and payment code (supabase/batch-files.sql). MSME makes a new payment page for every batch and closes it when the
   batch starts, and posters carry the dates of one batch. So both belong to a batch, and whatever shows or sends one takes it from the
   program's next batch, never from a finished one. */
const DES=[['poster','Poster','First WhatsApp message to new enquiries, and announcements'],['pamphlet','Pamphlet 1','To send in a chat'],['pamphlet2','Pamphlet 2','To send in a chat'],
  ['reminder','Day-1 reminder','For paid students, to send in a chat before the batch'],['poster_bw','Newspaper ad','Black and white, for printing'],['pay','Payment code','Goes out with the payment messages']];
const desUrl=(b,k)=>(k==='poster'?b?.poster_url:k==='pay'?b?.designs?.pay_qr:b?.designs?.[k])||'';
const desOld=(b,k)=>{const d=b?.designs?.[k+'_d'];return !!d&&d!==b.starts&&!!desUrl(b,k)};   // the batch was moved in the calendar after this was added
const desNow=(b,k)=>desOld(b,k)?'':desUrl(b,k);   // what Dialpro sends by itself: not a picture with the old dates (program_sync does the same)
const desName=(b,k)=>{const i=tbInfo(b);return [i.kind,i.city,b.starts,k==='pay'?'payment-code':k].join('-').toLowerCase().replace(/[^a-z0-9]+/g,'-')+(desUrl(b,k).match(/\.(jpe?g|png)(?=\?|$)/i)?.[0]||'.jpg').toLowerCase()};
const desDl=(u,n)=>/\.supabase\.co\/storage\//.test(u)?`${u}${u.includes('?')?'&':'?'}download=${encodeURIComponent(n)}`:u;
const tbOpen=b=>/\b(msme|gjsci)\b/i.test(b?.title||'');   // a batch open to everyone. "IB CHN GAC" is a training held for one company: no payment page, and nobody's next batch (batch_program in supabase/batch-files.sql)
const tbOf=cid=>{const t0=sod(now());return cid?(S.tb||[]).filter(b=>tbDay(b.starts)>t0&&tbOpen(b)&&tbInfo(b).camp?.id===cid).sort((a,b)=>a.starts<b.starts?-1:a.starts>b.starts?1:!!desUrl(b,'pay')-!!desUrl(a,'pay')||(a.uid<b.uid?-1:1)):[]};   // a program's batches people can still join, the next one first (the same batch twice in the calendar: the one with a payment code)
// The payment code a program sends now. null = it never had batches in the calendar, so its messages keep their own picture
const payOf=cid=>{if(!cid||!S.tb||!S.tb.some(b=>tbOpen(b)&&tbInfo(b).camp?.id===cid)&&!cDet(camp(cid)).dates_cal)return null;const b=tbOf(cid)[0];return {b,qr:desUrl(b,'pay'),link:b?.designs?.pay_link||'',when:b?tbFmt(b.starts,b.ends):''}};
const payFlow=cid=>S.cfg.autoMsg?.campStages?.[cid]?.negotiation||'';
const payMiss=()=>S.campaigns.filter(c=>c.active&&payFlow(c.id)).map(c=>({c,p:payOf(c.id)})).filter(x=>x.p&&!x.p.qr);   // their payment messages wait
const NO_CODE='Waiting for the payment code';   // nurture_enrollments.last_error, set by the "whatsapp" function
async function payWait(){const n={};try{const {data}=await sb.from('nurture_enrollments').select('sequence_id').eq('status','active').eq('last_error',NO_CODE).limit(1000);for(const x of data||[]){const c=S.campaigns.find(c=>payFlow(c.id)===x.sequence_id);if(c)n[c.id]=(n[c.id]||0)+1}}catch(e){}return n}
// Pictures to pick from, as small tiles
const picRow=(name,L,sel)=>`<div class="pk">${L.map(f=>`<label class="pk-t"><input type="radio" name="${name}" value="${esc(f.url)}" data-n="${esc(f.file||f.name)}"${sel===f.url?' checked':''}><span class="pk-i${f.qr?' qr':''}">${/\.(jpe?g|png|webp|gif)(\?|$)/i.test(f.url)?`<img src="${esc(f.url)}" alt="" loading="lazy">`:ic('file')}</span><span class="pk-l">${esc(f.name)}${f.sub?`<small>${esc(f.sub)}</small>`:''}</span></label>`).join('')}</div>`;
const desPics=(cid,ks)=>tbOf(cid).flatMap(b=>DES.filter(([k])=>ks.includes(k)&&desUrl(b,k)).map(([k,t])=>({k,b,old:desOld(b,k),name:t,sub:desOld(b,k)?'Check the dates on it':tbFmt(b.starts,b.ends),url:desUrl(b,k),qr:k==='pay',file:`${t} ${tbFmt(b.starts,b.ends)}${/\.png(\?|$)/i.test(desUrl(b,k))?'.png':'.jpg'}`})));
/* Training calendar → "Announce to old contacts": one approved WhatsApp template, sent through Interakt to the contact list
   (old data) in daily batches. Each number gets one announcement per batch and template (supabase/batch-announce.sql). */
const TB_LANG={Chennai:'Tamil',Trichy:'Tamil',Vijayawada:'Telugu',Hyderabad:'Telugu',Mysuru:'Kannada',Mumbai:'Hindi'};
const TPL_LANG={ta:'Tamil',te:'Telugu',en:'English',hi:'Hindi',kn:'Kannada',ml:'Malayalam'};
async function tbAnnModal(uid){await tbFresh();const x=(S.tb||[]).find(b=>b.uid===uid);if(!x)return toast('That batch is no longer in the Training calendar');const i=tbInfo(x);
  let tpls=S.annTpls;
  if(!tpls){const {data,error}=await sb.from('wa_templates').select('id,name,language,params,body,header_type,header_url,status,account_id,unsupported').order('name');if(error)return fail(error);
    tpls=S.annTpls=(data||[]).filter(t=>(!t.status||/approved|synced/i.test(t.status))&&!t.unsupported)}
  if(!tpls.length)return toast('No approved WhatsApp templates yet. Sync them in Settings → WhatsApp.');
  const lang=TB_LANG[i.city]||'',code=Object.keys(TPL_LANG).find(k=>TPL_LANG[k]===lang);
  // the course's own announcement template (gac_batch_announce / gac_new_batch…) in the city's language, else English, else the seats
  // message. Only templates with one picture at the top: carousel templates (cards) come through the sync without a header and
  // WhatsApp refuses them when Dialpro sends them (error 132012).
  const pre=i.kind==='gaa'?'gaa_':'gac_',nb=t=>/new_batch|batch_announce/i.test(t.name)&&t.name.toLowerCase().startsWith(pre)&&t.header_type==='image';
  // Solar: its own announcement with the batch poster (spiinfomsg: dates, venue, name)
  const pick=(i.kind==='spi'&&(tpls.find(t=>t.name==='spiinfomsg')||tpls.find(t=>/^spi/i.test(t.name)&&t.header_type==='image')))||tpls.find(t=>nb(t)&&t.language===code)||tpls.find(t=>nb(t)&&t.language==='en')||tpls.find(t=>t.name===(i.kind==='gaa'?'gaa_seat':'gac_seats')&&t.language==='en')||tpls[0];
  if(S.view!=='training'||$('#md').innerHTML)return;   // slow line: they have opened something else meanwhile
  S.ann={uid,x,i,venue:String(x.location||(i.camp&&cDet(i.camp).venue)||'').replace(/\s*\n\s*/g,', ').replace(/,\s*,/g,','),dates:tbFmt(x.starts,x.ends)};
  modal(`<h2>Announce or remind on WhatsApp</h2><p class="small muted" style="margin-top:-6px">${esc(i.course)}${i.city?' · '+esc(i.city):''} · ${esc(S.ann.dates)}. Sent on WhatsApp through Interakt to the contact list (old data) and, if you choose, the leads of a period, in daily batches between ${esc(S.cfg.nurture?.startHour??9)}:00 and ${esc(S.cfg.nurture?.endHour??20)}:00. Each number gets it once, unless you tick “This is a reminder”. Anyone who replies comes into the Pipeline for a call. Only admins and managers can send this.</p>
  <div id="annForm"><label class="field"><span>WhatsApp template</span><select class="input" id="annTpl">${tpls.map(t=>opt(t.id,`${t.name} (${TPL_LANG[t.language]||t.language})`,pick.id)).join('')}</select></label>
  <div id="annVals"></div>
  <div class="field" style="margin-top:14px"><span>Who gets it</span>
    <label class="row" style="gap:8px"><input type="checkbox" id="annC" checked>Old contact list (old data kept for messages)</label>
    <label class="row" style="gap:8px"><input type="checkbox" id="annL">Existing leads that came in between</label>
    <div class="row" style="gap:8px;padding-left:26px"><input class="input" type="date" id="annFrom" value="${toDateInput(sod(now())-90*DAY)}" max="${toDateInput(now())}" style="width:auto" disabled><span>and</span><input class="input" type="date" id="annTo" value="${toDateInput(now())}" max="${toDateInput(now())}" style="width:auto" disabled></div>
    <div class="row" style="gap:6px;padding-left:26px">${[['30','Last 30 days'],['90','3 months'],['180','6 months'],['365','1 year'],['all','All time']].map(([v,l])=>`<button type="button" class="chip-toggle" data-act="annRange" data-v="${v}">${l}</button>`).join('')}</div>
    <label class="row" style="gap:8px;padding-left:26px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="annLost" disabled style="margin-top:3px"><span>Include Lost leads too<br><span class="small muted">Not those lost as Wrong number, Asked not to be contacted, Personal number, Joined another institute or Already completed.</span></span></label>
    <label class="row" style="gap:8px;padding-left:26px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="annBusy" disabled style="margin-top:3px"><span>Also leads already getting automatic WhatsApp follow-ups<br><span class="small muted">They get this message as well as their follow-ups.</span></span></label>
    <div class="small muted" style="padding-left:26px">Converted leads and “do not contact” numbers are never sent. Leads with no language saved are always included. To reach one program's leads, choose it under Program below.</div>
    <label class="row" style="gap:8px;margin-top:8px;flex-wrap:nowrap;align-items:flex-start"><input type="checkbox" id="annAgain" style="margin-top:3px"><span><b>This is a reminder</b>: also send to people who already got this message for this batch</span></label></div>
  <div class="grid2" style="margin-top:12px"><label class="field"><span>Language</span><select class="input" id="annLang">${langOpts(lang,'Any language')}</select></label>
  <label class="field"><span>City contains</span><input class="input" id="annCity" placeholder="blank = any city"></label>
  <label class="field"><span>Program</span><select class="input" id="annCamp">${campOpts('','Any program')}</select></label>
  <label class="field"><span>Tag</span><input class="input" id="annTag" placeholder="blank = any"></label>
  <label class="field"><span>Messages per day</span><input class="input" type="number" id="annPer" min="10" max="5000" value="250"></label>
  <label class="field"><span>Most messages in total</span><input class="input" type="number" id="annMax" min="0" placeholder="blank = everyone who matches"></label></div>
  <p class="small muted">Every message is a paid marketing message in Interakt, so check the wallet balance first. Start with about 250 a day: if many people block or report the messages, Meta lowers the number's sending limit.</p>
  <div id="annMsg" class="small" style="margin:8px 0"></div>
  <div class="row"><button class="btn" data-act="annCount">Count numbers</button><button class="btn primary" data-act="annGo">${ic('send')}Start sending</button><button class="btn ghost" data-act="closeMd">Cancel</button></div></div>`);
  annVals();$('#annTpl').onchange=annVals;
  $('#annForm').addEventListener('input',e=>{if(e.target.matches('.annP,#annHdr'))return annPrev();if(e.target.id==='annL')$('#annFrom').disabled=$('#annTo').disabled=$('#annLost').disabled=$('#annBusy').disabled=!e.target.checked;$('#annMsg').textContent=''});
  // a program's leads: the contact list has no program, so choosing one ticks the leads (all time, any language)
  $('#annCamp').addEventListener('change',e=>{if(!e.target.value)return;const l=$('#annL');
    if(!l.checked){l.checked=true;$('#annFrom').value='2000-01-01';$('#annTo').value=toDateInput(now());$$('[data-act=annRange]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.v==='all'?'true':'false'))}
    $('#annFrom').disabled=$('#annTo').disabled=$('#annLost').disabled=$('#annBusy').disabled=false;$('#annLang').value='';$('#annMsg').textContent=''})}
/* Training calendar → "Download for Interakt": one batch's people as a CSV, to send the announcement as an Interakt campaign
   with RCS fallback. Interakt offers RCS fallback only for campaigns made in its own dashboard, not for messages Dialpro
   sends through its API (supabase/interakt-download.sql). Converted, Lost and "do not contact" leads are never in it. */
async function tbIkModal(uid){const x=(S.tb||[]).find(b=>b.uid===uid);if(!x)return;const i=tbInfo(x),camp=i.camp?.id||null;
  const get=async w=>{const {data,error}=await sb.rpc('batch_interakt_list',{p_uid:uid,p_who:w,p_camp:camp});
    if(error)throw /batch_interakt_list/.test(error.message||'')?{message:'Run supabase/interakt-download.sql in Supabase first.'}:error;return data||[]};
  const [held,announced,program]=await Promise.all([get('held'),get('announced'),camp?get('program'):Promise.resolve([])]);
  const batch=`${i.city||i.course} ${tbFmt(x.starts,x.ends)}`,L=n=>n.toLocaleString('en-IN');
  S.ik={x,i,batch,lists:{held,announced,program}};
  const opts=[['held','People WhatsApp held back from this batch’s announcement','Best for RCS: WhatsApp didn’t deliver to them, so the RCS message can reach them.',held.length],
    ['announced','Everyone this batch was announced to','Everyone the WhatsApp announcement was queued for.',announced.length],
    ['program',`${i.camp?esc(i.camp.name):'This program'}: open leads`,i.camp?'Everyone in this program who isn’t Converted or Lost.':'This batch has no program in Campaigns yet.',program.length]];
  const pick=(opts.find(o=>o[3]>0)||opts[0])[0];
  modal(`<h2>Download for Interakt</h2><p class="small muted" style="margin-top:-6px">${esc(i.course)}${i.city?' · '+esc(i.city):''} · ${esc(tbFmt(x.starts,x.ends))}. A list to upload to Interakt and send as an Interakt campaign with <b>RCS fallback</b>: anyone WhatsApp holds back gets your RCS message instead. Converted, Lost and “do not contact” leads are never included.</p>
  <div class="field"><span>Who to include</span>${opts.map(([v,t,d,n])=>`<label class="row" style="gap:8px;flex-wrap:nowrap;align-items:flex-start;margin-top:6px"><input type="radio" name="ikWho" value="${v}"${v===pick?' checked':''}${n?'':' disabled'} style="margin-top:3px"><span><b>${t}</b> · ${L(n)} ${n===1?'person':'people'}<br><span class="small muted">${d}</span></span></label>`).join('')}</div>
  <div id="ikMsg" class="small" style="margin:10px 0"></div>
  <div class="row"><button class="btn primary" data-act="ikGo"${held.length||announced.length||program.length?'':' disabled'}>${ic('down')}Download the list</button><button class="btn ghost" data-act="closeMd">Close</button></div>
  <h3 style="margin:18px 0 6px">Then, in Interakt (about 10 minutes)</h3>
  <ol class="small" style="padding-left:18px;line-height:1.7;margin:0">
   <li><b>Upload the list:</b> in Interakt open <b>Contacts</b> → <b>Import</b> (upload a CSV) and choose the file. If Interakt asks which column is which, pick <b>Name</b>, <b>Country Code</b> and <b>Phone Number</b>, and import <b>Batch</b> as well.</li>
   <li><b>New campaign:</b> <b>Campaigns</b> → <b>New campaign</b> → one-time. Choose the batch announcement WhatsApp template and its poster.</li>
   <li><b>Audience:</b> only people whose <b>Batch</b> is <b>${esc(batch)}</b>. If Interakt lets you upload a CSV right on this step, you can upload the same file here instead.</li>
   <li><b>RCS:</b> <b>Advanced settings</b> → <b>Fallback channels</b> → on, then pick your approved RCS template. Keep <b>Retries off</b>: Interakt doesn’t allow both together.</li>
   <li><b>Send:</b> check the number of people matches, then send or schedule it. 10 am works best.</li></ol>
  <p class="small muted" style="margin-top:8px">The WhatsApp side still shows in each lead’s chat in Dialpro. Interakt charges about ₹0.16–0.20 per RCS message.</p>`);
  const msg=()=>{const w=$('input[name=ikWho]:checked')?.value,odd=(S.ik.lists[w]||[]).filter(r=>!r.country_code).length;
    $('#ikMsg').innerHTML=odd?`<span class="prio-warm">${odd} number${odd>1?'s look':' looks'} unusual (not a 10-digit Indian mobile), so ${odd>1?'they have':'it has'} no country code. Check ${odd>1?'them':'it'} in the file, or delete ${odd>1?'those rows':'that row'} before uploading.</span>`:''};
  msg();$$('input[name=ikWho]').forEach(r=>r.onchange=msg)}
function ikDownload(){const k=S.ik;if(!k)return;const w=$('input[name=ikWho]:checked')?.value,rows=k.lists[w]||[];if(!rows.length)return toast('Nobody to download for this choice.');
  const slug=String(k.batch).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  saveCSVRaw(`interakt-${slug}-${w==='held'?'held-back':w==='announced'?'announced':'program-leads'}.csv`,
    [['Name','Country Code','Phone Number','Batch','Program','Stage','Telecaller','Language','City'],
     ...rows.map(r=>[r.name,r.country_code,r.phone_number,k.batch,r.program,stage(r.stage)?.name||r.stage,r.telecaller,r.language,r.city])]);
  toast(`Downloaded ${rows.length.toLocaleString('en-IN')} ${rows.length===1?'person':'people'}. Next: upload the file in Interakt (steps below).`)}

// Try again for those WhatsApp held back ("healthy ecosystem": too many promotional messages from all businesses)
function annRetryModal(uid){const x=(S.tb||[]).find(b=>b.uid===uid),st=S.annSt?.[uid];if(!x||!st?.held)return;const i=tbInfo(x),n=st.held,soon=tbDay(x.starts)-sod(now())<=8*DAY;   // a week's pause may not end in time
  const wait=`<button class="btn${soon?'':' primary'}" data-act="annRetryGo" data-v="${esc(uid)}" data-when="wait">${ic('clock')}Try each when their week is over</button>`,all=`<button class="btn${soon?' primary':''}" data-act="annRetryGo" data-v="${esc(uid)}" data-when="now">${ic('send')}Try everyone now</button>`;
  modal(`<h2>Try again for people WhatsApp held back</h2><p class="small muted" style="margin-top:-6px">${esc(i.course)}${i.city?' · '+esc(i.city):''} · ${esc(tbFmt(x.starts,x.ends))}</p>
  <p><b>${n.toLocaleString('en-IN')} ${n>1?'people':'person'}</b> did not get this announcement because WhatsApp limits how many marketing messages one person gets from all businesses.</p>
  <ul class="small" style="margin:8px 0 0;padding-left:18px;line-height:1.6"><li><b>Try each when their week is over:</b> each person gets it a week after WhatsApp last blocked them. People whose week ends too close to the batch are left out.</li>
  <li><b>Try everyone now:</b> about half are usually blocked again. Blocked messages are not charged.${soon?' The batch starts soon, so this reaches more people.':''}</li></ul>
  <p class="small muted">Only these people get it again, with the announcement's latest wording and picture. Each delivered message is a paid marketing message, so check the Interakt wallet.</p>
  <div class="row" style="margin-top:12px">${soon?all+wait:wait+all}<button class="btn ghost" data-act="closeMd">Cancel</button></div>`)}
const annTpl=()=>(S.annTpls||[]).find(t=>t.id===$('#annTpl')?.value);
function annVals(){const t=annTpl(),A=S.ann;if(!t||!A)return;const n=Math.max(0,(+t.params||0)-1),d=A.i.camp?cDet(A.i.camp):{};
  const course=A.i.kind==='gaa'?'Gold Audit and Appraisal training':'Gold Appraisal training';
  const def=n===1?[`the ${course}${A.i.city?' in '+A.i.city:''} on ${A.dates}`]:[A.i.city||'',A.dates,A.venue,d.timing||'',d.fee||''];
  const hdr=t.header_type&&t.header_type!=='image'?t.header_url||'':t.header_type?desNow(A.x,'poster')||desNow(A.x,'pamphlet'):'';   // image: this batch's own poster. None yet: it has to be uploaded
  $('#annVals').innerHTML=`${n?`<div class="grid2" style="margin-top:12px">${Array.from({length:n},(_,k)=>`<label class="field"><span>Value {{${k+2}}}</span><input class="input annP" value="${esc(String(def[k]??'').replace(/\s*\n\s*/g,', '))}"></label>`).join('')}</div>`:''}
    ${t.header_type?`<label class="field" style="margin-top:12px"><span>${esc(t.header_type)} link (https)</span><input class="input" id="annHdr" value="${esc(hdr)}"></label>`:''}
    ${t.header_type==='image'?`<div class="row" style="gap:8px;margin-top:6px"><label class="btn sm">${ic('up')}Upload your ad design (JPG or PNG)<input type="file" id="annUp" accept="image/jpeg,image/png" hidden></label><span class="small muted" id="annUpMsg">${hdr?"Up to 5 MB. It is sent as the message's picture.":'This batch has no poster yet, so upload its ad design here. Up to 5 MB.'}</span></div>`
      :`<p class="small muted" style="margin-top:10px">This template has no picture at the top, so your ad design (JPG) can't go with it. Choose a template made in Interakt with <b>Header: Image</b>. Carousel (card) templates can't be sent from Dialpro.</p>`}
    <div class="small muted" style="margin-top:12px">Preview ({{1}} is each contact's first name):</div><div class="ann-prev" id="annPrev"></div>`;annPrev();
  const up=$('#annUp');if(up)up.onchange=async e=>{const f=e.target.files[0];if(!f)return;const m=$('#annUpMsg');
    if(!/^image\/(jpeg|png)$/.test(f.type)){toast('Choose a JPG or PNG picture');e.target.value='';return}
    if(f.size>5*1024*1024){toast('That picture is bigger than 5 MB. WhatsApp allows up to 5 MB.');e.target.value='';return}
    m.textContent='Uploading…';try{const path=Date.now()+'-ad-'+f.name.replace(/[^\w.\-]+/g,'_').slice(-60);
      const {error}=await sb.storage.from('wa-media').upload(path,f,{contentType:f.type,upsert:false});if(error)throw error;
      $('#annHdr').value=sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl;m.textContent='Uploaded: '+f.name;annPrev()}catch(err){m.textContent='';fail(err)}}}
function annPrev(){const t=annTpl(),b=$('#annPrev');if(!t||!b)return;const ps=['Ravi',...$$('.annP').map(x=>x.value)],h=$('#annHdr')?.value.trim()||'';
  b.innerHTML=`${t.header_type==='image'&&/^https:\/\//.test(h)?`<img src="${esc(h)}" alt="">`:t.header_type?`<div class="small muted">[${esc(t.header_type)}]</div>`:''}<div>${esc(String(t.body||t.name).replace(/\{\{(\d+)\}\}/g,(m,k)=>ps[k-1]||m))}</div>`}
function annRead(){const t=annTpl();if(!t)return null;const per=Math.round(+$('#annPer').value||0);if(per<10){toast('Numbers per day: at least 10');return null}
  const vals=$$('.annP').map(x=>x.value.replace(/\|/g,'/').replace(/\s*\n\s*/g,', ').trim());if(vals.some(v=>!v)){toast('Fill in every value of the message');return null}
  if(t.header_type==='image'&&!/^https:\/\//i.test($('#annHdr')?.value.trim()||'')){toast('This message needs a picture: upload the ad design of this batch');return null}
  const cts=$('#annC').checked,ld=$('#annL').checked;if(!cts&&!ld){toast('Choose the old contact list, leads from a period, or both');return null}
  let from=null,to=null;if(ld){const a=$('#annFrom').value||'2000-01-01',b=$('#annTo').value;if(!a||!b){toast('Choose both dates for the leads');return null}
    from=new Date(a+'T00:00:00').getTime();to=new Date(b+'T00:00:00').getTime()+DAY;if(to<=from){toast('The second date must be on or after the first');return null}}
  return {f:{p_uid:S.ann.uid,p_template:t.id,p_contacts:cts,p_from:from?iso(from):null,p_to:to?iso(to):null,p_campaign:$('#annCamp').value||null,p_language:$('#annLang').value||'',p_city:$('#annCity').value.trim(),p_tag:$('#annTag').value.trim(),p_lost:ld&&$('#annLost').checked,p_again:$('#annAgain').checked,p_busy:ld&&$('#annBusy').checked},
    params:['{first_name}',...vals].join('|'),header:$('#annHdr')?.value.trim()||'',per,limit:Math.max(0,Math.round(+$('#annMax').value||0))}}
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act,v=t.dataset.v;
  if(a!=='tbAnn'&&a!=='tbIk'&&a!=='ikGo'&&!a.startsWith('ann'))return;
  const missing=er=>/batch_announce/.test(er?.message||'')?{message:'Run supabase/batch-announce.sql in Supabase first.'}:er;
  if(a==='tbAnn'){t.disabled=true;setTimeout(()=>{t.disabled=false},8000);return tbAnnModal(v).catch(er=>fail(er)).finally(()=>{t.disabled=false})}
  if(a==='annRetry')return annRetryModal(v);
  if(a==='tbIk')return tbIkModal(v).catch(er=>fail(er));
  if(a==='ikGo')return ikDownload();
  if(a==='annRetryGo'){t.disabled=true;const force=t.dataset.when==='now';
    try{const x=await rpc('batch_announce_retry',{p_uid:v,p_at:null,p_force:force});closeModal();
      toast(x.retried?`${x.retried.toLocaleString('en-IN')} will get the announcement again ${force?'from now':'once their week is over'}`:'No one to try again: everyone has received it or is already waiting');if(S.view==='training')V.training.load()}
    catch(er){fail(/batch_announce_retry/.test(er?.message||'')?{message:'Run supabase/wa-marketing-pause.sql in Supabase first.'}:er);t.disabled=false}return}
  if(a==='annRange'){const l=$('#annL');l.checked=true;$('#annFrom').disabled=$('#annTo').disabled=$('#annLost').disabled=$('#annBusy').disabled=false;
    $('#annFrom').value=v==='all'?'2000-01-01':toDateInput(sod(now())-(+v)*DAY);$('#annTo').value=toDateInput(now());$('#annMsg').textContent='';
    $$('[data-act=annRange]').forEach(b=>b.setAttribute('aria-pressed',b===t?'true':'false'));return}
  if(a==='annNo'){$('#annMsg').textContent='';return}
  const r=annRead();if(!r)return;
  if(a==='annCount'){t.disabled=true;try{const n=await rpc('batch_announce_preview',r.f),all=(n.contacts||0)+(n.leads||0),tot=r.limit?Math.min(all,r.limit):all,days=Math.ceil(tot/r.per);
      const last=sod(now())+(Math.max(days,1)-1)*DAY,start=tbDay(S.ann.x.starts),left=Math.max(1,Math.round((start-sod(now()))/DAY)),L=x=>(+x||0).toLocaleString('en-IN');
      $('#annMsg').innerHTML=`<b>${L(tot)}</b> would get it (${L(n.contacts)} old contacts + ${L(n.leads)} leads${n.lost?`, of which ${L(n.lost)} Lost`:''}${r.limit&&all>tot?`; first ${L(tot)} only`:''})${tot?` · ${days} day${days>1?'s':''} at ${L(r.per)} a day · last messages on ${esc(fmtD(last))}`:''}.`+
        (n.busy?`<div class="small" style="margin-top:4px">${L(n.busy)} more lead${n.busy>1?'s are':' is'} left out because ${n.busy>1?'they are':'it is'} already getting automatic WhatsApp follow-ups. Tick “Also leads already getting automatic WhatsApp follow-ups” to include them.</div>`:'')+
        (!tot&&!n.busy?`<div class="small muted" style="margin-top:4px">No one matches. To reach a program's leads, choose the Program (this ticks “Existing leads”, All time and Any language), then count again.</div>`:'')+
        (tot&&last>=start?`<div class="prio-hot" style="margin-top:4px">That is after the batch starts (${esc(fmtD(start))}). To finish in time, set Messages per day to about ${L(Math.ceil(tot/left))}, if your WhatsApp sending limit allows.</div>`:'')}
    catch(er){fail(missing(er))}finally{t.disabled=false}return}
  // Start sending: count first and ask in a box that stays until answered (a "click again" button reverted after
  // 4 seconds without saying so, and announcements were never sent)
  if(a==='annGo'){t.disabled=true;try{const n=await rpc('batch_announce_preview',r.f),all=(n.contacts||0)+(n.leads||0),tot=r.limit?Math.min(all,r.limit):all,days=Math.max(1,Math.ceil(tot/r.per)),L=x=>(+x||0).toLocaleString('en-IN');
      $('#annMsg').innerHTML=tot?`<div class="ann-confirm" role="alertdialog" aria-label="Confirm sending"><b>Send this WhatsApp message to ${L(tot)} ${tot>1?'people':'person'}?</b>
        <div class="small">${L(n.contacts)} old contacts + ${L(n.leads)} leads · ${L(Math.min(tot,r.per))} today${days>1?`, then ${L(r.per)} a day for ${days-1} more day${days>2?'s':''}`:''} · between ${esc(S.cfg.nurture?.startHour??9)}:00 and ${esc(S.cfg.nurture?.endHour??20)}:00. Each message is a paid marketing message in Interakt.</div>
        <div class="row" style="margin-top:8px"><button class="btn primary" data-act="annYes">${ic('send')}Yes, start sending</button><button class="btn ghost" data-act="annNo">Not now</button></div></div>`
        :`<div class="prio-hot">No one matches, so there is nothing to send. Change who gets it and press Count numbers.</div>`;
      $('#annMsg').scrollIntoView({block:'nearest'})}
    catch(er){fail(missing(er))}finally{t.disabled=false}return}
  if(a==='annYes'){t.disabled=true;t.textContent='Starting…';try{await tbFresh();const o=S.ann.x,b=(S.tb||[]).find(y=>y.uid===o.uid);   // changed by somebody else while this window was open?
      if(!b||b.starts!==o.starts||b.ends!==o.ends||desUrl(b,'poster')!==desUrl(o,'poster')){closeModal();if(S.view==='training')V.training.load();return toast('The dates or the poster of this batch were changed in the meantime, so nothing was sent. Press “Announce or remind” again.')}
      const x=await rpc('batch_announce_send',{...r.f,p_params:r.params,p_header:r.header,p_per_day:r.per,p_limit:r.limit});closeModal();
      toast(x.added?`Sending started: ${x.added} queued${r.f.p_again?' (reminder)':''} (${x.leads} leads + ${x.contacts} old contacts), ${x.per_day} a day over ${x.days} day${x.days>1?'s':''}`:'No one new to send to: everyone who matches already got it');if(S.view==='training')V.training.load()}
    catch(er){fail(missing(er));t.disabled=false;t.textContent='Yes, start sending'}return}});
// Designs of a batch: everyone can look, download and send them; managers add and change them
async function tbDesModal(uid){
  await tbLoad();const x=(S.tb||[]).find(b=>b.uid===uid);if(!x)return toast('That batch is no longer in the Training calendar');
  const i=tbInfo(x),mgr=isMgr()&&tbDay(x.ends)>=sod(now()),H=DES.map(([k,t,w])=>{const u=desUrl(x,k),pay=k==='pay';if((!u&&!mgr)||(pay&&(!i.camp||!tbOpen(x)||(!u&&tbDay(x.starts)<=sod(now())))))return '';
    if(k==='pamphlet'&&i.kind==='gac'&&/Chennai|Trichy/.test(i.city))w='To send in a chat, and in the Tamil message of the next day';
    const tag=u?'a':'div',n=u?desName(x,k):'';
    return `<div class="ds"><${tag} class="ds-i${pay?' qr':''}${u?'':' none'}"${u?` href="${esc(u)}" target="_blank" rel="noopener" title="Open"`:''}>${u?`<img src="${esc(u)}" alt="${esc(t)}" loading="lazy">`:ic(pay?'qr':'image')}</${tag}><b>${esc(t)}</b><span class="small muted">${esc(w)}</span>${desOld(x,k)?`<span class="small tb-miss">${mgr&&(k==='poster'||k==='pamphlet')?'Added before the batch was moved, so Dialpro does not send it by itself now. Check the dates on it.':'Added before the batch was moved. Check the dates on it.'}</span>`:''}
      <span class="ds-b">${u?`<a class="btn sm" href="${esc(desDl(u,n))}" download="${esc(n)}">${ic('down')}Download</a>`:''}${mgr&&(!pay||tbDay(x.starts)>sod(now()))?`<button class="btn sm${u?' ghost':''}" data-act="${pay?'tbPay':'tbDesUp'}" data-id="${esc(i.camp?.id||'')}" data-v="${esc(uid)}" data-k="${k}">${u?'Change':'Add'}</button>`:''}${mgr&&!pay&&desOld(x,k)?`<button class="btn sm" data-act="tbDesOk" data-v="${esc(uid)}" data-k="${k}">Dates are right</button>`:''}${u&&mgr&&!pay?`<button class="btn sm ghost" data-act="tbDesDel" data-v="${esc(uid)}" data-k="${k}">Remove</button>`:''}</span></div>`}).join('');
  modal(`<h2>Designs</h2><p class="small muted" style="margin-top:-6px">${esc(i.course)}${i.city?' · '+esc(i.city):''} · ${esc(tbFmt(x.starts,x.ends))}</p>${H?`<div class="ds-g">${H}</div>`:'<p class="muted" style="margin-top:14px">There are no designs for this batch yet.</p>'}
  ${mgr?'<p class="small muted" style="margin-top:14px">JPG or PNG, up to 5 MB. Dialpro uses them until the batch starts, then it goes on with the designs of the next batch.</p>':''}<div class="row" style="margin-top:12px"><button class="btn" data-act="closeMd">Close</button></div>`);
  $('#md .modal').classList.add('ds-m');$('#md .modal').dataset.uid=uid}
document.addEventListener('click',e=>{const t=e.target.closest('[data-act=tbDes],[data-act=tbDesUp],[data-act=tbPay],[data-act=tbDesDel],[data-act=tbDesOk]');if(!t)return;const uid=t.dataset.v,k=t.dataset.k,again=async()=>{S.tbAt=0;if($('#md .ds-m')?.dataset.uid===uid)await tbDesModal(uid);if(S.view==='training')V.training.load()};
  if(t.dataset.act==='tbDesDel')return arm(t,async()=>{await rpc('training_batch_design',{p_uid:uid,p_kind:k,p_url:''});toast(k==='poster'?'Removed. Announcements of this batch that are still going out keep the old poster until you add a new one.':'Removed');await again()},'Click again to remove');
  if(t.dataset.act==='tbDesOk'){t.disabled=true;return (async()=>{const b=(S.tb||[]).find(x=>x.uid===uid);await rpc('training_batch_design',{p_uid:uid,p_kind:k,p_url:desUrl(b,k)});toast('Confirmed for the new dates');await again()})().catch(e=>{t.disabled=false;fail(e)})}
  if(t.dataset.act==='tbDes')return tbDesModal(uid).catch(fail);
  if(t.dataset.act==='tbPay')return qrModal(t.dataset.id,uid).catch(fail);
  const inp=document.createElement('input');inp.type='file';inp.accept='image/jpeg,image/png';
  inp.onchange=async()=>{const f=inp.files[0];if(!f)return;
    if(!/^image\/(jpeg|png)$/.test(f.type))return toast('Choose a JPG or PNG picture');
    if(f.size>5*1024*1024)return toast('That picture is bigger than 5 MB. WhatsApp allows up to 5 MB.');
    const was=t.innerHTML;t.disabled=true;t.textContent='Uploading…';
    try{const path=`designs/${Date.now()}-${k}-${f.name.replace(/[^\w.\-]+/g,'_').slice(-60)}`;
      const {error}=await sb.storage.from('wa-media').upload(path,f,{contentType:f.type,upsert:false});if(error)throw error;
      await rpc('training_batch_design',{p_uid:uid,p_kind:k,p_url:sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl});
      const b=(S.tb||[]).find(x=>x.uid===uid),nx=b&&tbOf(tbInfo(b).camp?.id)[0];
      toast(k!=='poster'?'Saved':nx&&nx.uid===uid?'Poster saved. New enquiries get it in their first WhatsApp message, and so do announcements of this batch that are still going out.':'Poster saved.'+(b&&tbOpen(b)&&tbDay(b.starts)>sod(now())?' New enquiries get it when the batch before this one has started.':''));
      await again()}
    catch(er){fail(er);t.disabled=false;t.innerHTML=was}};
  inp.click()});
V.training={mount(){
  return head('Training calendar','Upcoming batches from the training Google Calendar, for everyone to see while talking to leads.',isAdmin()?`<button class="btn" data-act="tbLink">${ic('cal')}Calendar link</button>`:'')+`<div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;try{await sb.rpc('training_cal_apply')}catch(e){}
  const [b,st]=await Promise.all([sb.from('training_batches').select('*').order('starts'),sb.rpc('training_cal_status')]);
  if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;
  if(b.error){vb.innerHTML=`<div class="empty"><h3>Not switched on yet</h3><p>Ask your admin to run <b>supabase/training-calendar.sql</b> in Supabase.</p></div>`;return}
  const t0=sod(now()),all=b.data||[];const up=all.filter(x=>tbDay(x.ends)>=t0);S.tb=all;S.tbAt=now();
  const ids=[...new Set(up.map(x=>tbInfo(x).camp?.id).filter(Boolean))];
  const cnt={};await Promise.all(ids.map(async id=>{const {count}=await sb.from('leads').select('id',{count:'exact',head:true}).eq('campaign_id',id).not('stage','in','(won,lost)');cnt[id]=count||0}));
  const ann={};if(isMgr()){const {data}=await sb.rpc('batch_announce_status');for(const r of data||[])ann[r.batch_uid]=r}S.annSt=ann;
  const wait=isMgr()&&payMiss().length?await payWait():{};
  if(rv!==S.rv)return;
  const s=st.data||{};
  const bar=`<div class="tb-sync small muted">${s.linked?`Synced from Google Calendar${s.last_sync?' · '+esc(rel(s.last_sync)):''}${s.last_error?` · <span class="prio-hot">${esc(s.last_error)}</span>`:''}`:`Showing the batches copied from Google Calendar on 16 Nov.${isAdmin()?' Click <b>Calendar link</b> to keep it in step automatically.':''}`}</div>`;
  const cards=up.length?up.map(x=>{const i=tbInfo(x),a=tbDay(x.starts),e=tbDay(x.ends),days=Math.round((e-a)/DAY)+1;
    const when=a<=t0&&e>=t0?'<b class="tb-when live">Running now</b>':a-t0===DAY?'<b class="tb-when soon">Starts tomorrow</b>':`<b class="tb-when${a-t0<=7*DAY?' soon':''}">In ${Math.round((a-t0)/DAY)} days</b>`;
    const d=new Date(a),n=DES.filter(([k])=>desUrl(x,k)).length,first=!!i.camp&&tbOf(i.camp.id)[0]?.uid===x.uid,w=first?wait[i.camp.id]||0:0;   // first: the batch Dialpro talks about now
    const own=!tbOpen(x),no=a>t0&&!own?[!x.poster_url&&'poster',i.camp&&!desUrl(x,'pay')&&'payment code'].filter(Boolean):[];
    return `<div class="tb-card" style="--tc:${i.color}"><div class="tb-date"><span>${esc(d.toLocaleDateString('en-IN',{month:'short'}))}</span><b>${d.getDate()}</b><span>${esc(d.toLocaleDateString('en-IN',{weekday:'short'}))}</span></div>
      <div class="tb-main"><div class="tb-title">${esc(i.course)}${i.city?` · <span>${esc(i.city)}</span>`:''}</div>
      <div class="small muted">${esc(tbFmt(x.starts,x.ends))} · ${days} day${days>1?'s':''}${i.camp&&cDet(i.camp).timing?' · '+esc(cDet(i.camp).timing):''}</div>
      ${x.location||(i.camp&&cDet(i.camp).venue)?`<div class="small">Venue: ${esc(x.location||cDet(i.camp).venue)}</div>`:''}
      <div class="small muted">Google Calendar: “${esc(x.title)}”</div></div>
      <div class="tb-side">${when}${i.camp?`<button class="btn sm" data-act="campLeads" data-id="${i.camp.id}">${cnt[i.camp.id]??0} open leads</button>`:'<span class="small muted">No campaign yet</span>'}${isMgr()&&a>t0?`<button class="btn sm" data-act="tbAnn" data-v="${esc(x.uid)}">${ic('send')}Announce or remind</button>`:''}${n||isMgr()?`<button class="btn sm tb-des" data-act="tbDes" data-v="${esc(x.uid)}">${x.poster_url?`<img src="${esc(x.poster_url)}" alt="" loading="lazy">`:ic('image')}Designs${n?` (${n})`:''}</button>`:''}${no.length?`<span class="small ${first?'tb-miss':'muted'}">No ${no.join(' or ')} yet${w?`. ${w} ${w>1?'people wait':'person waits'} for the code`:''}</span>`:''}${own&&a>t0&&i.camp?'<span class="small muted">Its title has no “MSME” or “GJSCI”, so automatic messages do not use this batch</span>':''}${e>=t0&&DES.some(([k])=>desOld(x,k))?'<span class="small tb-miss">The batch was moved. Check the dates on its designs</span>':''}${ann[x.uid]?`<span class="small muted">📣 ${ann[x.uid].sent.toLocaleString('en-IN')} sent · ${ann[x.uid].waiting.toLocaleString('en-IN')} waiting${ann[x.uid].held?` · ${ann[x.uid].held.toLocaleString('en-IN')} held back by WhatsApp`:''}</span>`:''}${isMgr()&&e>=t0&&ann[x.uid]?.held?`<button class="btn sm" data-act="annRetry" data-v="${esc(x.uid)}">↻ Try again for ${ann[x.uid].held.toLocaleString('en-IN')} held back</button>`:''}${isMgr()&&e>=t0?`<button class="btn sm" data-act="tbIk" data-v="${esc(x.uid)}">${ic('down')}Download for Interakt</button>`:''}</div></div>`}).join(''):'<div class="empty"><h3>No upcoming batches</h3><p>Add them to the training Google Calendar; they show up here within 30 minutes.</p></div>';
  // three months at a glance
  const months=[0,1,2].map(k=>{const f=new Date(new Date(t0).getFullYear(),new Date(t0).getMonth()+k,1);const y=f.getFullYear(),m=f.getMonth(),dn=new Date(y,m+1,0).getDate(),lead=(f.getDay()+6)%7;
    let cells='';for(let i=0;i<lead;i++)cells+='<i></i>';
    for(let d=1;d<=dn;d++){const t=new Date(y,m,d).getTime();const hit=all.filter(x=>tbDay(x.starts)<=t&&tbDay(x.ends)>=t);const i=hit[0]?tbInfo(hit[0]):null;
      cells+=`<span class="${t===t0?'today ':''}${hit.length?'on':''}" ${hit.length?`style="--tc:${i.color}" title="${esc(hit.map(h=>h.title).join(', '))}"`:''}>${d}</span>`}
    return `<div class="tb-month"><b>${esc(f.toLocaleDateString('en-IN',{month:'long',year:'numeric'}))}</b><div class="tb-grid">${['M','T','W','T','F','S','S'].map(x=>`<em>${x}</em>`).join('')}${cells}</div></div>`}).join('');
  vb.innerHTML=bar+`<div class="tb-wrap"><div class="tb-list">${cards}</div><div class="tb-months">${months}<div class="tb-legend small"><span style="--tc:var(--s2)">Gold Appraisal</span><span style="--tc:var(--s6)">Gold Audit</span><span style="--tc:var(--s5)">GJSCI</span></div></div></div>`;
}};
function tbLinkModal(){modal(`<h2>Training calendar link</h2><p class="small muted" style="margin-top:-6px">Dialpro reads the training dates from this Google Calendar every 30 minutes. Only events whose title has MSME, GAC, GAA, GJSCI, SPI, SOLAR, TRAINING or BATCH are shown; nothing else from the calendar is stored.</p>
  <ol class="small" style="padding-left:18px;line-height:1.7"><li>Open <b>Google Calendar</b> on a computer (the account that owns the training calendar, e.g. sathishgold24@gmail.com).</li><li><b>Settings</b> → on the left, click the calendar's name → <b>Integrate calendar</b>.</li><li>Copy <b>Secret address in iCal format</b> (ends with <i>.ics</i>) and paste it here.</li></ol>
  <label class="field"><span>Secret address in iCal format</span><input class="input mono" id="tbUrl" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autocomplete="off"></label>
  <p class="small muted">Keep this link private: anyone with it can see that calendar. It is stored where no Dialpro login can read it.</p>
  <div class="row" style="margin-top:10px"><button class="btn primary" data-act="tbSave">Save and sync now</button><button class="btn" data-act="closeMd">Cancel</button></div>`)}

/* BATCH DESIGNS (developer brief "Dialpro: batch designs from the training schedule", 24 Dec 2026)
   Admins only: an admin fills in a batch; Dialpro draws its square pamphlet (with the payment QR), two ad images (4:5 and 9:16, no QR) and the
   Day-1 reminder (PNG and PDF, with the QR) in the browser from the templates in web/designs/, and an admin approves the set.
   Downloads only: nothing here posts, sends or broadcasts anything. Database: supabase/batch-designs.sql. */
const BD_C={ga:{name:'Gold Appraisal',code:'GAC',slug:'gold-appraisal'},gaa:{name:'Gold Audit & Appraisal',code:'GAA',slug:'gold-audit-appraisal'},spi:{name:'Solar Power Installation',code:'SPI',slug:'solar-power-installation'}};
const BD_L={ta:'Tamil',te:'Telugu',kn:'Kannada',hi:'Hindi',en:'English only'};
const BD_FONT={ta:"'Baloo Thambi 2'",te:"'Baloo Tammudu 2'",kn:"'Baloo Tamma 2'",hi:"'Baloo 2'",en:"'Poppins'"};
const BD_MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const BD_MONTH=['JANUARY','FEBRUARY','MARCH','APRIL','MAY','JUNE','JULY','AUGUST','SEPTEMBER','OCTOBER','NOVEMBER','DECEMBER'];
const BD_DOW=['SUN','MON','TUE','WED','THU','FRI','SAT'];
// claim rules: designs never promise jobs or salary, never say licensed, RBI-approved or government job, and use no superlatives
const BD_BLOCK=[['placement',/\bplacements?\b/i],['job guarantee',/\bjobs?\s+guarantee/i],['guaranteed job',/\bguaranteed\s+(jobs?|employment)\b/i],['100% job',/100\s*%\s*jobs?\b/i],['salary',/\bsalar(y|ies)\b/i],['licensed',/\blicen[cs]ed\b/i],['RBI',/\bR\.?\s?B\.?\s?I\b/i],['government job',/\b(govt\.?|government)\s+jobs?\b/i],['No.1',/\bno\.?\s*1\b(?![\s,.]*\d)/i],['best',/\bbest\b/i],['leading',/\bleading\b/i],['pioneering',/\bpioneer(ing)?\b/i]];
const BD_KEN=['t1','t2','rib','banner','title','sub','cert','w1a','w1b','w2a','w2b','w3a','w3b','w4a','w4b','w5a','w5b','job'];
const BD_KCR=['title','sub','cert','w1','w2','w3','w4','w5'];
const BD_LKEYS=['reminder','govt','venue','bring','photo','aadhaar','copy','edu','eduNote','proof','proofNote','feePay','notPaid','complete','courseFee','gst','cash','qrOnly','scan','call'];
const BD_KLANG=[...BD_LKEYS,'months','days','morning','afternoon','evening'];
const BD_KN={t1:'Pamphlet title, line 1',t2:'Pamphlet title, line 2',rib:'Ribbon under the title',banner:'Certificate banner',title:'Course name',sub:'Course description',cert:'Certificate line',job:'Job line (kept for ad text; not printed on these designs)',
  w1a:'Point 1',w1b:'Point 1, small line',w2a:'Point 2',w2b:'Point 2, small line',w3a:'Point 3',w3b:'Point 3, small line',w4a:'Point 4',w4b:'Point 4, small line',w5a:'Point 5',w5b:'Point 5, small line',
  w1:'Point 1',w2:'Point 2',w3:'Point 3',w4:'Point 4',w5:'Point 5',reminder:'Important reminder',govt:'Autonomous body of the Govt. of India',venue:'Venue',bring:'Bring these on Day 1',photo:'Passport-size photo',aadhaar:'Aadhaar card',copy:'Photocopy',
  edu:'Education certificate',eduNote:'8th standard or above',proof:'Fee payment proof',proofNote:'QR receipt or screenshot',feePay:'Fee payment',notPaid:'Not paid yet?',complete:'Pay before the class starts',courseFee:'Course fee',gst:'incl. GST',cash:'Cash not accepted',
  qrOnly:'Pay by QR code only',scan:'Scan and pay',call:'Call for details',months:'Month names, January to December, with commas',days:'Weekday names, Sunday to Saturday, with commas',morning:'Morning',afternoon:'Afternoon',evening:'Evening'};
const BD_KINDS={pam:['pamphlet.html',1250,1250,'Pamphlet'],ad45:['ad.html?fmt=45',1080,1350,'Ad image 4:5'],ad916:['ad.html?fmt=916',1080,1920,'Ad image 9:16'],rem:['reminder.html',1413,2000,'Day-1 reminder']};
const bdSleep=ms=>new Promise(r=>setTimeout(r,ms));
const bdDate=s=>{const [y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const bdRx=s=>String(s).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function bdPhone(p){let d=String(p||'').replace(/\D/g,'');if(d.length===12&&d.startsWith('91'))d=d.slice(2);if(d.length===11&&d.startsWith('0'))d=d.slice(1);return /^[6-9]\d{9}$/.test(d)?d.slice(0,5)+' '+d.slice(5):null}
function bdTime(s){const m=String(s||'').trim().match(/^(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?\s*m\.?\s*(?:to|-|–|—)\s*(\d{1,2})(?:[.:](\d{2}))?\s*([ap])\.?\s*m\.?$/i);if(!m)return null;
  const mk=(h,mi,ap)=>{h=+h;mi=mi||'00';if(h<1||h>12||+mi>59)return null;ap=ap.toLowerCase();return{h,mi,ap,h24:(h%12)+(ap==='p'?12:0)}};
  const A=mk(m[1],m[2],m[3]),B=mk(m[4],m[5],m[6]);if(!A||!B||B.h24*60+ +B.mi<=A.h24*60+ +A.mi)return null;return[A,B]}
// the batch's dates in every form the designs use; lg = the class language's wording (month and weekday names)
function bdDates(b,lg){const a=bdDate(b.starts),e=bdDate(b.ends),n=Math.round((e-a)/DAY)+1,sy=a.getFullYear()===e.getFullYear(),sm=sy&&a.getMonth()===e.getMonth();
  const dm=d=>d.getDate()+' '+BD_MON[d.getMonth()],Y=d=>d.getFullYear();
  const pam=n===1?`${dm(a)} ${Y(a)}`:(sy?`${dm(a)} ${n===2?'&':'to'} ${dm(e)} ${Y(e)}`:`${dm(a)} ${Y(a)} ${n===2?'&':'to'} ${dm(e)} ${Y(e)}`);
  const lm=String(lg?.months||'').split(',').map(x=>x.trim()),ld=String(lg?.days||'').split(',').map(x=>x.trim());
  const two=(x,y,sep)=>n===1?x:x+sep+y;
  return{n,pam,
    tag:b.label?b.label.trim().toUpperCase():b.course==='ga'?'':two(BD_DOW[a.getDay()],BD_DOW[e.getDay()],n===2?' & ':' - '),
    days:two(BD_DOW[a.getDay()],BD_DOW[e.getDay()],n===2?' · ':' – '),
    daysR:lg?two(ld[a.getDay()]||'',ld[e.getDay()]||'',n===2?' · ':' – '):'',
    big:n===1?String(a.getDate()):a.getDate()+'–'+e.getDate(),
    mon:sm?`${BD_MONTH[a.getMonth()]} ${Y(a)}`:sy?`${BD_MON[a.getMonth()].toUpperCase()} – ${BD_MON[e.getMonth()].toUpperCase()} ${Y(e)}`:`${BD_MON[a.getMonth()].toUpperCase()} ${Y(a)} – ${BD_MON[e.getMonth()].toUpperCase()} ${Y(e)}`,
    monR:lg?(sm?`${lm[a.getMonth()]} ${Y(a)}`:sy?`${lm[a.getMonth()]} – ${lm[e.getMonth()]} ${Y(e)}`:`${lm[a.getMonth()]} ${Y(a)} – ${lm[e.getMonth()]} ${Y(e)}`):'',
    file:BD_MON[a.getMonth()].toUpperCase()+' '+String(Y(a)).slice(2)}}
// the address without a city, state or PIN typed at its end (the designs add "City - PIN" themselves)
function bdAddr(b){let a=String(b.address||'').trim();
  for(let i=0;i<3;i++){a=a.replace(/[\s,.–-]+$/,'').replace(/[\s,–-]*\b\d{3}\s?\d{3}$/,'');if(b.state)a=a.replace(new RegExp('[\\s,–-]*'+bdRx(b.state.trim())+'$','i'),'');a=a.replace(new RegExp('[\\s,–-]*'+bdRx(b.city.trim())+'$','i'),'')}
  return a.replace(/[\s,.–-]+$/,'')}
function bdScopes(b){return b.lang==='en'?[`course:${b.course}:en`]:[`course:${b.course}:en`,`course:${b.course}:${b.lang}`,`lang:${b.lang}`]}
function bdScopeName(s){const p=s.split(':');return p[0]==='lang'?`Reminder lines, dates and times · ${BD_L[p[1]]}`:`${BD_C[p[1]]?.name||p[1]} · ${p[2]==='en'?'English':BD_L[p[2]]}`}
const bdScopeSort=(a,b)=>(a.startsWith('lang')-b.startsWith('lang'))||a.localeCompare(b);
const bdKeys=s=>s.startsWith('lang:')?BD_KLANG:s.endsWith(':en')?BD_KEN:BD_KCR;
// fixed wording goes into the designs as HTML: everything escaped except <b>, then the batch's timing and days filled in
function bdWord(v,vars){return esc(v||'').replace(/&lt;(\/?)b&gt;/g,'<$1b>').replace(/\{(timing|time|days)\}/g,(_,k)=>esc(vars[k]||''))}
function bdBlocked(fields){for(const [lab,val,isAddr] of fields){const s=String(val||'');for(const [w,re] of BD_BLOCK){if(isAddr&&w==='No.1')continue;if(re.test(s))return `“${w}” is not allowed (${lab}). Designs must not promise jobs or salary, or say licensed, RBI-approved, government job, No.1, best or leading.`}}return ''}
// checks before a batch is saved (make=true: also what "Make designs" needs)
function bdCheck(b,make){
  if(!BD_C[b.course])return 'Pick the course';if(!BD_L[b.lang])return 'Pick the class language';
  if(String(b.city||'').trim().length<2)return 'Write the city';
  if(!/^\d{4}-\d{2}-\d{2}$/.test(b.starts||'')||!/^\d{4}-\d{2}-\d{2}$/.test(b.ends||''))return 'Pick the start and end dates';
  if(b.ends<b.starts)return 'The end date is before the start date';
  if(Math.round((bdDate(b.ends)-bdDate(b.starts))/DAY)>13)return 'A batch can be at most 14 days long. Check the dates.';
  if(!bdTime(b.timing))return 'Write the timing like 11.00 am to 5.00 pm';
  if(!String(b.venue||'').trim())return 'Write the venue name';if(!String(b.address||'').trim())return 'Write the venue address';
  if(!/^\d{6}$/.test(b.pin||''))return 'The PIN code must be 6 digits';
  if(!Number.isInteger(b.fee)||b.fee<=0)return 'The fee must be a number, like 25000';
  if(!b.phones.length)return 'Add at least one phone number';if(b.phones.length>3)return 'At most 3 phone numbers';
  if(b.phones.some(p=>!bdPhone(p)))return 'Each phone number must be a 10-digit mobile number';
  const bl=bdBlocked([['city',b.city],['state',b.state],['batch label',b.label],['timing',b.timing],['venue',b.venue],['address',b.address,true],['venue in the local language',b.venue_local]]);if(bl)return bl;
  if(make){if(!b.qr_url)return 'Upload the payment QR first (Edit batch)';if(b.lang!=='en'&&!String(b.venue_local||'').trim())return `Write the venue in ${BD_L[b.lang]} first (Edit batch)`}
  return ''}
// ads name only the next batch of a course in a city
function bdAdsSkip(b){const t0=ymd(now()),c=b.city.trim().toLowerCase();
  const o=S.bd.batches.filter(x=>x.id!==b.id&&!x.archived&&x.course===b.course&&x.city.trim().toLowerCase()===c&&x.ends>=t0&&x.starts<b.starts).sort((p,q)=>p.starts<q.starts?-1:1)[0];
  return o?`${b.city.trim()} has an earlier ${BD_C[b.course].name} batch (${fmtD(bdDate(o.starts))}). Ads name only the next batch, so this set has no ad images.`:''}
function bdNames(b){const C=BD_C[b.course],D=bdDates(b),city=b.city.trim().toUpperCase(),lab=b.label?' '+b.label.trim().toUpperCase():'',a=bdDate(b.starts);
  const clean=s=>s.replace(/[\\/:*?"<>|]+/g,'-'),slug=s=>String(s).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const ad=`${C.slug}-${slug(b.city)}${b.label?'-'+String(b.label).toLowerCase().replace(/[^a-z0-9]+/g,''):''}-${BD_MON[a.getMonth()].toLowerCase()}${String(a.getFullYear()).slice(2)}-pamphlet`;
  return{pam:clean(`MSME ${C.code} ${city}${lab} - ${D.file} PAMPHLET`)+'.png',ad45:ad+'-4x5.png',ad916:ad+'-9x16.png',rem:clean(`REMINDER ${C.code} ${city}${lab} - ${D.file}`),zip:clean(`MSME ${C.code} ${city}${lab} - ${D.file} DESIGNS`)}}
// what Dialpro fills into the templates (kept with the set, so a set can always be drawn again exactly as it was made)
function bdCompose(b){const W=S.bd.words,loc=b.lang!=='en',en=W[`course:${b.course}:en`]?.data,cr=loc?W[`course:${b.course}:${b.lang}`]?.data:{},lg=loc?W[`lang:${b.lang}`]?.data:null;
  if(!en)throw new Error(`The English wording for ${BD_C[b.course].name} is missing (Design wording).`);
  if(loc&&!cr)throw new Error(`There is no ${BD_L[b.lang]} wording for ${BD_C[b.course].name} yet. The owner adds it in Design wording.`);
  if(loc&&!lg)throw new Error(`There is no ${BD_L[b.lang]} reminder wording yet (Design wording).`);
  if(loc&&(String(lg.months||'').split(',').length!==12||String(lg.days||'').split(',').length!==7))throw new Error(`The ${BD_L[b.lang]} month or weekday names are incomplete (Design wording).`);
  const bl=bdBlocked(Object.entries(en).filter(([k])=>k!=='job').map(([k,v])=>['English wording: '+(BD_KN[k]||k),v]));if(bl)throw new Error(bl);
  const D=bdDates(b,lg),[A,B]=bdTime(b.timing),per=t=>!lg?'':t.h24<12?lg.morning:t.h24<16?lg.afternoon:lg.evening;
  const tPam=`${A.h}.${A.mi} ${A.ap}m to ${B.h}.${B.mi} ${B.ap}m`,tRem=`${A.h}:${A.mi} ${A.ap.toUpperCase()}M – ${B.h}:${B.mi} ${B.ap.toUpperCase()}M`;
  const sh=t=>`${per(t)} ${t.h}${t.mi==='00'?'':':'+t.mi}`,vars={timing:tPam,time:loc?`${sh(A)} – ${sh(B)}`:'',days:D.daysR};
  const f=v=>bdWord(v,vars),city=b.city.trim(),pin=b.pin,addr=bdAddr(b),phones=b.phones.map(bdPhone),n=Number(b.fee).toLocaleString('en-IN');
  const venue=b.venue.trim(),vCity=new RegExp('\\b'+bdRx(city)+'\\b','i').test(venue)?venue:venue+', '+city;
  const pam={course:b.course,lang:b.lang,t1:f(en.t1),t2:f(en.t2),rib:f(en.rib),banner:f(en.banner),date:esc(D.pam),tag:esc(D.tag),time:esc(tPam),
    vn:esc(venue.toUpperCase())+',',va:(addr?esc(addr)+', ':'')+`<span style="white-space:nowrap">${esc(city)} - ${esc(pin)}.</span>`,
    fee:`Rs.${n}/-`,note:b.fee_gst?'incl. GST<br>(Cash Deposit Not Allowed)':'(Cash Deposit Not Allowed)',phones:esc(phones.join(' / ')),
    why:[1,2,3,4,5].map(i=>[f(en[`w${i}a`]),f(en[`w${i}b`]),loc?f(cr[`w${i}`]):'']),qr:b.qr_url};
  const rem={lang:b.lang,en:esc(en.title).replace(/&amp;/g,"<span class='amp'>&amp;</span>"),reg:loc?f(cr.title):'',sub:f(en.sub)+(b.label?' · '+esc(b.label.trim()):''),subR:loc?f(cr.sub):'',
    days:D.days,daysR:loc?esc(D.daysR):'',big:D.big,mon:D.mon,monR:loc?esc(D.monR):'',time:tRem,timeR:loc?esc(`${per(A)} ${A.h}:${A.mi} – ${per(B)} ${B.h}:${B.mi}`):'',
    fee:'₹'+n,gst:!!b.fee_gst,phones:phones.map(esc),v:esc(vCity),vR:loc?esc(b.venue_local||''):'',
    addr:(addr?esc(addr)+', ':'')+`<span style="white-space:nowrap">${esc(city)} – ${esc(pin)}</span>`,cert:f(en.cert),certR:loc?f(cr.cert):'',qr:b.qr_url};
  const l={font:BD_FONT[b.lang],month:''};for(const k of BD_LKEYS)l[k]=loc?f(lg[k]):'';
  return{pam:{d:pam},rem:{d:rem,l},names:bdNames(b)}}
// what still needs a native check before the owner can approve; [] when nothing
function bdUnchecked(b,set){const W=S.bd.words,out=[];
  for(const s of (set?set.scopes:bdScopes(b))){if(s.endsWith(':en'))continue;const w=W[s];if(!w)out.push(bdScopeName(s)+': missing');else if(!w.checked_at)out.push(bdScopeName(s)+': not checked by a native speaker');else if(set&&new Date(w.text_at)>new Date(set.made_at))out.push(bdScopeName(s)+': changed after these designs were made');}
  if(b.lang!=='en'&&!b.venue_local_checked_at)out.push(`Venue in ${BD_L[b.lang]}: not checked by a native speaker`);
  return out}

/* drawing: each template opens in a hidden same-origin frame with the batch data after the #, and modern-screenshot
   (web/designs/modern-screenshot.js, MIT) turns it into a picture. Fonts are served from web/designs/fonts so they are drawn exactly. */
let bdQ=Promise.resolve();
const bdQrBlob={};
async function bdQrLocal(url){if(!url)return '';if(bdQrBlob[url])return bdQrBlob[url];const r=await fetch(url);if(!r.ok)throw new Error('Could not load the payment QR');return bdQrBlob[url]=URL.createObjectURL(await r.blob())}
function bdShot(kind,data,o={}){const job=bdQ.then(()=>bdShot1(kind,data,o));bdQ=job.catch(()=>{});return job}
async function bdShot1(kind,data,o){const ms=await loadScript('designs/modern-screenshot.js','modernScreenshot');const [file,w,h]=BD_KINDS[kind];
  const d=JSON.parse(JSON.stringify(kind==='rem'?data.rem:{d:data.pam.d}));d.d.qr=kind.startsWith('ad')?'':await bdQrLocal(d.d.qr);
  const f=document.createElement('iframe');f.setAttribute('aria-hidden','true');f.tabIndex=-1;f.style.cssText=`position:fixed;left:-30000px;top:0;width:${w}px;height:${h}px;border:0`;
  f.src=`designs/${file}#${encodeURIComponent(JSON.stringify(d))}`;
  try{await new Promise((res,rej)=>{f.onload=res;document.body.appendChild(f);setTimeout(()=>rej(new Error('The design template took too long to open')),30000)});
    const doc=f.contentDocument;for(let i=0;i<150&&doc.documentElement.getAttribute('data-ready')!=='1';i++)await bdSleep(100);
    if(doc.documentElement.getAttribute('data-ready')!=='1')throw new Error('The design did not finish drawing. Try again.');
    await doc.fonts.ready;await Promise.all([...doc.images].map(im=>im.complete?0:new Promise(r=>{im.onload=im.onerror=r})));await bdSleep(150);
    if(o.mark){const m=doc.createElement('div'),fs=Math.round(Math.min(w,h)*(o.mark.length>6?.075:.16));
      m.style.cssText='position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483647;display:flex;align-items:center;justify-content:center;pointer-events:none;overflow:hidden';
      m.innerHTML=`<div style="transform:rotate(-30deg);font:700 ${fs}px Poppins,sans-serif;letter-spacing:.04em;white-space:nowrap;color:rgba(196,24,24,.34);border:${Math.round(fs*.08)}px solid rgba(196,24,24,.34);border-radius:${Math.round(fs*.15)}px;padding:.08em .4em">${esc(o.mark)}</div>`;
      doc.body.appendChild(m)}
    // the drawn canvas belongs to the frame's page, and a removed frame never finishes toBlob: copy it into this page first
    const src=await ms.domToCanvas(doc.documentElement,{width:w,height:h,scale:o.scale||1,timeout:30000}),cv=document.createElement('canvas');
    cv.width=src.width;cv.height=src.height;cv.getContext('2d').drawImage(src,0,0);return cv}
  finally{f.remove()}}
const bdBlob=(cv,type='image/png',q)=>new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(new Error('Could not make the picture')),type,q));
function bdShrink(cv,w,h){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(cv,0,0,w,h);return c}
// a one-page PDF holding the reminder as a JPEG, at the size the old print-to-PDF gave (1413 × 2000 px = 1059.75 × 1500 pt)
function bdPdf(jpg,w,h){const te=new TextEncoder(),parts=[],offs=[];let len=0;const push=u=>{parts.push(u);len+=u.length},s=x=>push(te.encode(x));
  const obj=(n,dict,stream)=>{offs[n]=len;s(`${n} 0 obj\n${dict}\n`);if(stream){s('stream\n');push(stream);s('\nendstream\n')}s('endobj\n')};
  const pw=1059.75,ph=1500;push(new Uint8Array([37,80,68,70,45,49,46,52,10,37,226,227,207,211,10]));
  obj(1,'<< /Type /Catalog /Pages 2 0 R >>');obj(2,'<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  obj(3,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  obj(4,`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>`,jpg);
  const c=te.encode(`q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`);obj(5,`<< /Length ${c.length} >>`,c);
  const x=len;s('xref\n0 6\n0000000000 65535 f \n'+[1,2,3,4,5].map(i=>String(offs[i]).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`);
  return new Blob(parts,{type:'application/pdf'})}
// a zip with the files stored as they are (PNG and PDF are already compressed)
const BD_CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function bdCrc(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=BD_CRC[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
function bdZipBlob(files){const te=new TextEncoder(),parts=[],cen=[];let off=0;const d=new Date();
  const tm=(d.getHours()<<11)|(d.getMinutes()<<5)|(d.getSeconds()>>1),dt=((d.getFullYear()-1980)<<9)|((d.getMonth()+1)<<5)|d.getDate();
  for(const f of files){const nm=te.encode(f.name),crc=bdCrc(f.data),sz=f.data.length;
    const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(10,tm,true);h.setUint16(12,dt,true);h.setUint32(14,crc,true);h.setUint32(18,sz,true);h.setUint32(22,sz,true);h.setUint16(26,nm.length,true);
    parts.push(new Uint8Array(h.buffer),nm,f.data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(12,tm,true);c.setUint16(14,dt,true);c.setUint32(16,crc,true);c.setUint32(20,sz,true);c.setUint32(24,sz,true);c.setUint16(28,nm.length,true);c.setUint32(42,off,true);
    cen.push(new Uint8Array(c.buffer),nm);off+=30+nm.length+sz}
  const cs=cen.reduce((t,x)=>t+x.length,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,new Uint8Array(e.buffer)],{type:'application/zip'})}
// every file of a set, drawn at full size: [{kind,name,blob}]
async function bdFiles(set,mark,prog){const D=set.data,N=D.names,sfx=mark?' - DRAFT':'',out=[];const ks=set.no_ads?['pam','rem']:['pam','ad45','ad916','rem'];
  const nm=(n)=>mark?n.replace(/(\.[a-z]+)$/i,sfx+'$1'):n;
  for(let i=0;i<ks.length;i++){const k=ks[i];prog&&prog(`Drawing ${BD_KINDS[k][3].toLowerCase()} (${i+1} of ${ks.length})…`);
    if(k==='rem'){const cv=await bdShot('rem',D,{scale:2,mark});out.push({kind:'rem',name:nm(N.rem+'.png'),blob:await bdBlob(bdShrink(cv,1413,2000))});
      out.push({kind:'pdf',name:nm(N.rem+'.pdf'),blob:bdPdf(new Uint8Array(await (await bdBlob(cv,'image/jpeg',.92)).arrayBuffer()),cv.width,cv.height)})}
    else out.push({kind:k,name:nm(N[k]),blob:await bdBlob(await bdShot(k,D,{scale:k==='pam'?2:1,mark}))})}
  return out}

/* page */
V.designs={mount(){
  if(!isAdmin())return head('Batch designs')+'<div class="empty"><h3>For admins only</h3><p>Ask an admin for the designs.</p></div>';
  return head('Batch designs','Pamphlet, ad images and Day-1 reminder for each training batch, made from the batch details. An admin approves each set, then it downloads as one zip.',
    `${isAdmin()?`<button class="btn" data-act="bdWords">${ic('edit')}Design wording</button>`:''}<button class="btn primary" data-act="bdNew">${ic('plus')}New batch</button>`)+`<div id="vb">${loadingHTML}</div>`;
},async load(){if(!isAdmin())return;const rv=S.rv;
  try{await bdLoad()}catch(err){if(rv!==S.rv)return;const vb=$('#vb');if(vb)vb.innerHTML=`<div class="empty"><h3>Not switched on yet</h3><p>Ask your admin to run <b>supabase/batch-designs.sql</b> in Supabase.</p></div>`;console.error(err);return}
  if(rv!==S.rv)return;bdDraw()}};
async function bdLoad(){const [b,s,w]=await Promise.all([sb.from('design_batches').select('*').order('starts'),sb.from('design_sets').select('id,batch_id,status,sig,scopes,no_ads,files,made_by,made_at,approved_by,approved_at,replaced_at').order('made_at',{ascending:false}),sb.from('design_wording').select('*')]);
  for(const r of [b,s,w])if(r.error)throw r.error;
  S.bd={prev:{},data:{},arch:false,cur:null,...(S.bd||{}),batches:b.data||[],sets:s.data||[],words:Object.fromEntries((w.data||[]).map(x=>[x.scope,x]))}}
const bdBatch=id=>S.bd.batches.find(x=>x.id===id);
function bdState(b){const ss=S.bd.sets.filter(x=>x.batch_id===b.id),cur=ss.find(x=>x.status!=='replaced');
  return cur?.status==='approved'?['ok','Approved']:cur?['draft','Waiting for approval']:ss.length?['warn','Details changed · make again']:['','No designs yet']}
function bdDraw(){const vb=$('#vb');if(!vb||S.view!=='designs')return;vb.innerHTML=S.bd.cur&&bdBatch(S.bd.cur)?bdDetail(bdBatch(S.bd.cur)):bdList();if(S.bd.cur)bdPreviews()}
function bdList(){S.bd.cur=null;const t0=ymd(now()),all=S.bd.batches.filter(x=>!!x.archived===!!S.bd.arch),up=all.filter(x=>x.ends>=t0),past=all.filter(x=>x.ends<t0).reverse();
  const row=x=>{const [c,l]=bdState(x),a=bdDate(x.starts);return `<button class="bd-row" data-act="bdOpen" data-id="${x.id}"><span class="bd-day"><span>${BD_MON[a.getMonth()]}</span><b>${a.getDate()}</b></span>
    <span class="bd-main"><b>${esc(BD_C[x.course].name)} · ${esc(x.city)}${x.label?' · '+esc(x.label):''}</b><span class="small muted">${esc(bdDates(x).pam)} · ${esc(x.timing)} · ${esc(BD_L[x.lang])}</span></span><span class="pill bd-st ${c}">${esc(l)}</span></button>`};
  const narch=S.bd.batches.filter(x=>x.archived).length;
  return (all.length?`${up.length?`<div class="bd-list">${up.map(row).join('')}</div>`:''}${past.length?`<h2 class="bd-h">Finished</h2><div class="bd-list">${past.map(row).join('')}</div>`:''}`
    :`<div class="empty"><h3>${S.bd.arch?'No archived batches':'No batches yet'}</h3><p>${S.bd.arch?'':'Press <b>New batch</b> and fill in the details from the training schedule.'}</p></div>`)
    +(narch||S.bd.arch?`<p class="small" style="margin-top:14px"><button class="btn sm ghost" data-act="bdShowArch">${S.bd.arch?'Back to current batches':`Archived batches (${narch})`}</button></p>`:'')}
function bdDetail(b){const ss=S.bd.sets.filter(x=>x.batch_id===b.id),cur=ss.find(x=>x.status!=='replaced'),old=ss.filter(x=>x.status==='replaced'),C=BD_C[b.course],D=bdDates(b),loc=b.lang!=='en';
  const kv=(k,v)=>`<div><dt>${k}</dt><dd>${v}</dd></div>`,p=S.bd.prog;
  const facts=`<dl class="bd-kv">${kv('Course',esc(C.name))}${kv('City',esc(b.city)+(b.state?', '+esc(b.state):''))}${b.label?kv('Batch',esc(b.label)):''}
    ${kv('Dates',`<b>${esc(D.pam)}</b> <span class="muted">· ${D.n} day${D.n>1?'s':''}, ${esc(D.days)}</span>`)}${kv('Timing',esc(b.timing))}
    ${kv('Venue',`${esc(b.venue)}<div class="small muted">${bdAddr(b)?esc(bdAddr(b))+', ':''}${esc(b.city)} - ${esc(b.pin)}</div>`)}
    ${loc?kv(`Venue in ${BD_L[b.lang]}`,b.venue_local?`${esc(b.venue_local)}<div class="small ${b.venue_local_checked_at?'muted':'bd-bad'}">${b.venue_local_checked_at?`Checked by ${esc(b.venue_local_checked_by)} on ${esc(fmtD(b.venue_local_checked_at))}`:'Not checked by a native speaker yet'}</div>`:'<span class="bd-bad">Missing</span>'):''}
    ${kv('Fee',`<b>Rs.${Number(b.fee).toLocaleString('en-IN')}/-</b> ${b.fee_gst?'incl. GST':'<span class="muted">(GST not mentioned)</span>'}`)}${kv('Phones',b.phones.map(x=>esc(bdPhone(x)||x)).join('<br>'))}
    ${kv('Languages','English'+(loc?' + '+BD_L[b.lang]:' only'))}${b.campaign_id&&camp(b.campaign_id)?kv('Program',esc(camp(b.campaign_id).name)):''}
    ${kv('Payment QR',b.qr_url?`<img class="bd-qr" src="${esc(b.qr_url)}" alt="Payment QR code">`:'<span class="bd-bad">Not uploaded yet</span>')}</dl>`;
  let right;
  if(!cur)right=`<div class="bd-none"><p>${old.length?'The batch details changed after the last designs were made, so they were replaced. Make them again for the owner to approve.':'No designs for this batch yet.'}</p><button class="btn primary" data-act="bdMake" data-id="${b.id}">${ic('image')}Make designs</button></div>`;
  else{const un=bdUnchecked(b,cur),ok=cur.status==='approved',ks=cur.no_ads?['pam','rem']:['pam','ad45','ad916','rem'];
    right=`<div class="bd-sethead"><div><span class="pill bd-st ${ok?'ok':'draft'}">${ok?'Approved':'Waiting for approval'}</span>
      <span class="small muted">Made ${esc(fmtDT(cur.made_at))} by ${esc(nameOf(cur.made_by))}${ok?` · approved ${esc(fmtDT(cur.approved_at))} by ${esc(nameOf(cur.approved_by))}`:''}</span></div>
      <div class="row">${ok?`<button class="btn primary" data-act="bdZip" data-id="${cur.id}">${ic('down')}Download zip</button>`:`${isAdmin()?`<button class="btn primary" data-act="bdApprove" data-id="${cur.id}"${un.length?' disabled title="Everything in the list must be checked first"':''}>Approve</button>`:''}<button class="btn" data-act="bdZip" data-id="${cur.id}">${ic('down')}Download draft</button>`}
      <button class="btn ghost" data-act="bdMake" data-id="${b.id}" data-v="${ok?'approved':''}">Make again</button></div></div>
      ${!ok?`<div class="bd-checks">${un.length?`<b>Before the owner can approve</b><ul>${un.map(x=>`<li>${esc(x)}</li>`).join('')}</ul><span class="small muted">${isAdmin()?'Wording: Design wording. Venue: Edit batch.':'The owner records the native speaker’s check in Design wording; the venue check is in Edit batch.'}</span>`:`<b>Ready for approval.</b> <span class="small muted">${isAdmin()?'Look at every design next to the batch details, then approve.':'The owner looks at the designs and approves them.'}</span>`}</div>`:''}
      ${cur.no_ads?`<p class="small muted bd-noads">${esc(cur.no_ads)}</p>`:''}
      <p class="small" id="bdMsg" aria-live="polite">${p&&p.set===cur.id?esc(p.msg):''}</p>
      <div class="bd-prev">${ks.map(k=>`<figure class="bd-fig bd-${k}"><button class="bd-thumb" data-act="bdView" data-v="${k}" id="bdT-${k}" aria-label="${BD_KINDS[k][3]}, larger"><span class="small muted">Drawing…</span></button><figcaption>${BD_KINDS[k][3]}${k==='pam'||k==='rem'?' · with QR':''}</figcaption></figure>`).join('')}</div>
      ${ok&&cur.files?`<p class="small muted">Files: ${cur.files.map(f=>`<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a>`).join(' · ')}</p>`:''}`}
  const hist=old.length?`<details class="bd-hist"><summary>Earlier sets (${old.length}) · kept, marked replaced</summary><ul>${old.map(x=>`<li><span>Made ${esc(fmtDT(x.made_at))} by ${esc(nameOf(x.made_by))}${x.approved_at?` · approved ${esc(fmtDT(x.approved_at))} by ${esc(nameOf(x.approved_by))}`:' · not approved'} · replaced ${esc(fmtDT(x.replaced_at))}</span>${x.files?`<span class="small">${x.files.map(f=>`<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name)}</a>`).join(' · ')}</span>`:''}</li>`).join('')}</ul></details>`:'';
  return `<div class="row" style="margin-bottom:12px"><button class="btn sm ghost" data-act="bdBack">← All batches</button><span class="spacer"></span><button class="btn sm" data-act="bdEdit" data-id="${b.id}">${ic('edit')}Edit batch</button><button class="btn sm ghost" data-act="bdArch" data-id="${b.id}" data-v="${b.archived?'0':'1'}">${b.archived?'Bring back':'Archive'}</button></div>
    <div class="bd-wrap"><section class="card bd-facts"><h2>${esc(C.name)} · ${esc(b.city)}${b.label?' · '+esc(b.label):''}</h2><p class="small muted" style="margin:-6px 0 10px">Check the dates and fee against these details again on the day you post.</p>${facts}</section>
    <section class="card bd-sets"><h2>Designs</h2>${right}${hist}</section></div>`}
// previews: an approved set shows its stored files; a draft is drawn small, with the DRAFT mark
async function bdPreviews(){const b=bdBatch(S.bd.cur),cur=b&&S.bd.sets.find(x=>x.batch_id===b.id&&x.status!=='replaced');if(!cur)return;
  const ks=cur.no_ads?['pam','rem']:['pam','ad45','ad916','rem'],show=(k,src)=>{const el=$('#bdT-'+k);if(el){el.innerHTML=`<img src="${esc(src)}" alt="">`;el.dataset.src=src}};
  if(cur.status==='approved'&&cur.files){for(const k of ks){const f=cur.files.find(x=>x.kind===k);if(f)show(k,f.url)}return}
  const key=cur.id+'|'+bdUnchecked(b,cur).length,P=S.bd.prev[key]||(S.bd.prev[key]={});
  try{const data=await bdSetData(cur),mark=bdUnchecked(b,cur).length?'DRAFT – NOT CHECKED':'DRAFT';
    for(const k of ks){if(!P[k]){const cv=await bdShot(k,data,{scale:k==='rem'?.4:.45,mark});P[k]=cv.toDataURL('image/jpeg',.85)}if(S.bd.cur!==b.id)return;show(k,P[k])}}
  catch(err){fail(err);for(const k of ks){const el=$('#bdT-'+k);if(el&&!el.dataset.src)el.innerHTML='<span class="small bd-bad">Could not draw</span>'}}}
async function bdSetData(set){if(S.bd.data[set.id])return S.bd.data[set.id];const {data}=await R(sb.from('design_sets').select('data').eq('id',set.id).single());return S.bd.data[set.id]=data.data}
function bdView(t){const src=t.dataset.src;if(!src)return;modal(`<h2>${esc(BD_KINDS[t.dataset.v][3])}</h2><img src="${esc(src)}" alt="" style="width:100%;height:auto;border:1px solid var(--line);border-radius:8px;margin-top:8px">`)}
async function bdMake(id,btn){const b=bdBatch(id);const err=bdCheck(b,true);if(err)return toast(err);
  const data=bdCompose(b),noAds=bdAdsSkip(b),lab=btn.innerHTML;btn.disabled=true;btn.textContent='Making…';
  let sid;try{sid=await rpc('design_set_new',{p_batch:id,p_data:data,p_scopes:bdScopes(b),p_no_ads:noAds||null})}catch(er){btn.disabled=false;btn.innerHTML=lab;throw er}
  S.bd.data[sid]=data;await bdLoad();S.bd.cur=id;bdDraw();toast(noAds?'Designs made. '+noAds:'Designs made. They show a DRAFT mark until the owner approves them.')}
function bdMsg(set,msg){S.bd.prog=msg?{set,msg}:null;const el=$('#bdMsg');if(el)el.textContent=msg||''}
async function bdApprove(sid){const set=S.bd.sets.find(x=>x.id===sid),b=bdBatch(set.batch_id);const un=bdUnchecked(b,set);if(un.length)return toast(un[0]);
  try{const files=await bdFiles({...set,data:await bdSetData(set)},'',m=>bdMsg(sid,m)),up=[];
    for(let i=0;i<files.length;i++){const f=files[i];bdMsg(sid,`Saving ${f.name}…`);const ext=f.kind==='pdf'?'pdf':'png',path=`designs/${b.id}/${sid}/${Date.now()}-${i+1}-${f.kind}.${ext}`;
      const {error}=await sb.storage.from('wa-media').upload(path,f.blob,{contentType:ext==='pdf'?'application/pdf':'image/png',upsert:false});if(error)throw error;
      up.push({kind:f.kind,name:f.name,url:sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl})}
    bdMsg(sid,'Approving…');await rpc('design_approve',{p_set:sid,p_files:up});bdMsg(sid,'');await bdLoad();bdDraw();toast('Approved. The zip is ready to download.')}
  catch(err){bdMsg(sid,'');throw err}}
async function bdZip(sid,btn){const set=S.bd.sets.find(x=>x.id===sid),b=bdBatch(set.batch_id),data=await bdSetData(set),N=data.names;btn.disabled=true;
  try{let files;if(set.status==='approved'&&set.files){files=[];for(const f of set.files){bdMsg(sid,`Fetching ${f.name}…`);const r=await fetch(f.url);if(!r.ok)throw new Error('Could not fetch '+f.name);files.push({name:f.name,data:new Uint8Array(await r.arrayBuffer())})}}
    else{const fs=await bdFiles({...set,data},bdUnchecked(b,set).length?'DRAFT – NOT CHECKED':'DRAFT',m=>bdMsg(sid,m));files=[];for(const f of fs)files.push({name:f.name,data:new Uint8Array(await f.blob.arrayBuffer())})}
    bdMsg(sid,'');dlBlob(N.zip+(set.status==='approved'?'':' - DRAFT')+'.zip',bdZipBlob(files))}
  finally{bdMsg(sid,'');btn.disabled=false}}

/* New / Edit batch */
function bdForm(id){const b=id?bdBatch(id):{course:'ga',lang:'ta',fee_gst:true,phones:[]};S.bdQr=null;
  const camps=(S.campaigns||[]).filter(c=>c.active!==false||c.id===b.campaign_id);
  const f=(k,lab,v,extra='')=>`<label class="field"><span>${lab}</span><input class="input" id="bdf-${k}" value="${esc(v??'')}" ${extra}></label>`;
  modal(`<h2>${id?'Edit batch':'New batch'}</h2><p class="small muted" style="margin-top:-6px">Fill this in from the training schedule. Dialpro writes the dates, days, fee and venue lines on the designs from it.</p>
  <form id="bdForm" class="bd-form">
    <div class="grid2"><label class="field"><span>Course</span><select class="input" id="bdf-course">${Object.entries(BD_C).map(([k,c])=>opt(k,c.name,b.course)).join('')}</select></label>
      <label class="field"><span>Class language</span><select class="input" id="bdf-lang">${Object.entries(BD_L).map(([k,l])=>opt(k,l,b.lang)).join('')}</select></label></div>
    <div class="grid2">${f('city','City',b.city,'required maxlength="40"')}${f('state','State',b.state,'maxlength="40"')}</div>
    <div class="grid2">${f('label','Batch label (only if the city has two batches)',b.label,'placeholder="Batch 2" maxlength="20"')}${f('timing','Timing',b.timing,'placeholder="11.00 am to 5.00 pm" required')}</div>
    <div class="grid2">${f('starts','Start date',b.starts,'type="date" required')}${f('ends','End date',b.ends,'type="date" required')}</div>
    ${f('venue','Venue name',b.venue,'required maxlength="120" placeholder="Residency Hotel"')}
    <div class="grid2">${f('address','Venue address',b.address,'required maxlength="200"')}${f('pin','PIN code',b.pin,'inputmode="numeric" maxlength="6" required')}</div>
    <div id="bdf-locbox" class="grid2"${b.lang==='en'?' hidden':''}>${f('vlocal','Venue in the class language (for the reminder)',b.venue_local,'maxlength="160"')}
      <label class="field"><span>Checked by (a native speaker)</span><input class="input" id="bdf-vchk" value="${esc(b.venue_local_checked_by||'')}" data-was="${esc(b.venue_local_checked_by||'')}" maxlength="60" placeholder="Name"></label></div>
    <div class="grid2">${f('fee','Fee (Rs.)',b.fee,'inputmode="numeric" placeholder="25000" required')}<label class="field bd-check"><input type="checkbox" id="bdf-gst"${b.fee_gst!==false?' checked':''}><span>Fee includes GST</span></label></div>
    <div class="grid3">${[0,1,2].map(i=>f('ph'+i,`Phone ${i+1}${i?' (optional)':''}`,b.phones[i]?bdPhone(b.phones[i])||b.phones[i]:'','inputmode="tel" maxlength="16"')).join('')}</div>
    <label class="field"><span>Program in Dialpro (optional)</span><select class="input" id="bdf-camp">${opt('','None',b.campaign_id||'')}${camps.map(c=>opt(c.id,c.name,b.campaign_id||'')).join('')}</select></label>
    <div class="bd-qrbox"><div id="bdf-qrprev">${b.qr_url?`<img src="${esc(b.qr_url)}" alt="Payment QR code">`:'<span class="small muted">No QR yet</span>'}</div>
      <div><b>Payment QR</b><p class="small muted">Printed on the pamphlet and the reminder only, never on the ads. Dialpro trims it to a square with an even white border.</p>
      <div class="row"><button class="btn sm" type="button" data-act="bdQrFile">${ic('image')}Upload QR picture</button><button class="btn sm" type="button" data-act="bdQrProg">Use the program’s payment link</button></div>
      <div class="row" style="margin-top:6px"><input class="input mono" id="bdf-qrlink" placeholder="or paste a payment link: https://…" style="flex:1;min-width:200px"><button class="btn sm" type="button" data-act="bdQrLink">${ic('qr')}Make QR</button></div></div></div>
    <p class="small" id="bdf-msg"></p>
    <div class="row"><button class="btn primary" type="submit">${id?'Save':'Save batch'}</button><button class="btn" type="button" data-act="closeMd">Cancel</button></div></form>`);
  $('#bdForm').onsubmit=e=>{e.preventDefault();const t=e.submitter||$('#bdForm button[type=submit]');bdSave(id,t).catch(err=>{fail(err);t.disabled=false})}}
function bdQrShow(cv){S.bdQr=cv;const p=$('#bdf-qrprev');if(p)p.innerHTML=`<img src="${cv.toDataURL('image/png')}" alt="Payment QR code">`}
// trim a QR picture to the code itself, then put it on a square with an even white border
async function bdQrTrim(src){const img=src instanceof HTMLCanvasElement?src:await createImageBitmap(src),w=img.width,h=img.height;
  const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d',{willReadFrequently:true});g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(img,0,0);
  const px=g.getImageData(0,0,w,h).data;let x0=w,y0=h,x1=-1,y1=-1;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(y*w+x)*4;if(px[i]*.3+px[i+1]*.59+px[i+2]*.11<110){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}}
  if(x1<0)throw new Error('No QR code found in that picture');
  const bw=x1-x0+1,bh=y1-y0+1,s=Math.max(bw,bh);if(Math.min(bw,bh)/s<.9)throw new Error('That picture has more than the QR code in it. Crop it to just the QR code and upload it again.');
  const N=1000,m=Math.round(N*.06),out=document.createElement('canvas');out.width=out.height=N;const o=out.getContext('2d');o.fillStyle='#fff';o.fillRect(0,0,N,N);o.imageSmoothingEnabled=s<N-2*m?false:true;
  o.drawImage(c,(x0+x1+1)/2-s/2,(y0+y1+1)/2-s/2,s,s,m,m,N-2*m,N-2*m);return out}
async function bdQrFromLink(link){if(!/^(https?:\/\/|upi:)\S+$/i.test(link||''))throw new Error('Paste the full payment link, starting with https://');return bdQrTrim(await qrCanvas(await qrCode(link),1000,null))}
async function bdSave(id,btn){const g=k=>String($('#bdf-'+k)?.value||'').trim(),old=id?bdBatch(id):null;
  const r={course:g('course'),lang:g('lang'),city:g('city'),state:g('state')||null,label:g('label')||null,starts:g('starts'),ends:g('ends'),timing:g('timing'),venue:g('venue'),address:g('address'),
    pin:g('pin').replace(/\s/g,''),venue_local:g('vlocal')||null,fee:Number(g('fee').replace(/rs\.?|₹|,|\/-|\s/gi,'')),fee_gst:!!$('#bdf-gst')?.checked,phones:[0,1,2].map(i=>g('ph'+i)).filter(Boolean),campaign_id:g('camp')||null};
  const err=bdCheck(r,false);if(err)return toast(err);r.phones=r.phones.map(bdPhone);
  const chk=g('vchk');
  if(r.lang==='en'){r.venue_local=null;r.venue_local_checked_by=null;r.venue_local_checked_at=null}
  else if(!r.venue_local||!chk){r.venue_local_checked_by=null;r.venue_local_checked_at=null}
  else if(!old||old.venue_local!==r.venue_local||old.venue_local_checked_by!==chk||!old.venue_local_checked_at){r.venue_local_checked_by=chk;r.venue_local_checked_at=new Date().toISOString()}
  btn.disabled=true;
  if(S.bdQr){$('#bdf-msg').textContent='Saving the QR…';const path=`designs/qr/${Date.now()}-${Math.random().toString(36).slice(2,8)}.png`;
    const {error}=await sb.storage.from('wa-media').upload(path,await bdBlob(S.bdQr),{contentType:'image/png',upsert:false});if(error)throw error;r.qr_url=sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl}
  const res=id?await R(sb.from('design_batches').update(r).eq('id',id).select().single()):await R(sb.from('design_batches').insert(r).select().single());
  S.bdQr=null;closeModal();await bdLoad();S.bd.cur=res.data.id;bdDraw();
  const changed=id&&S.bd.sets.some(x=>x.batch_id===id&&x.status==='replaced'&&x.replaced_at&&now()-ts(x.replaced_at)<60000);
  toast(changed?'Saved. The designs were made from the old details, so they are marked replaced. Make them again.':'Saved')}

/* Design wording (admin): the fixed lines per course and language, with who checked each language */
function bdWordsModal(scope){const W=S.bd.words,scopes=Object.keys(W).sort(bdScopeSort);scope=W[scope]?scope:W[S.bdWs]?S.bdWs:scopes[0];S.bdWs=scope;
  const w=W[scope],en=scope.endsWith(':en'),lang=en?'':BD_L[scope.split(':').pop()];
  modal(`<h2>Design wording</h2><p class="small muted" style="margin-top:-6px">The fixed lines on every design. Changing a line removes its native-speaker check, and designs made with unchecked lines carry a DRAFT mark and can’t be approved. Fill-ins: {timing} English timing · {time} local timing · {days} local weekdays. Only &lt;b&gt; for bold.</p>
  <div class="row" style="margin:10px 0"><select class="input" id="bdwSc" style="flex:1;min-width:220px">${scopes.map(s=>opt(s,bdScopeName(s)+(s.endsWith(':en')?'':W[s].checked_at?' · checked':' · not checked'),scope)).join('')}</select><button class="btn sm" data-act="bdwAdd">Add a language for a course</button></div>
  <div class="bd-wstat ${en||w.checked_at?'':'bd-bad'} small">${en?'English: no native check needed.':w.checked_at?`Checked by ${esc(w.checked_by)} on ${esc(fmtD(w.checked_at))}.`:'Not checked by a native speaker yet.'}</div>
  <div class="bd-wgrid">${bdKeys(scope).map(k=>`<label class="field"><span>${esc(BD_KN[k]||k)}</span><input class="input bdw" data-k="${k}" value="${esc(w.data[k]??'')}"${/^(months|days)$/.test(k)?'':' maxlength="160"'}></label>`).join('')}</div>
  ${en?'':`<label class="field" style="margin-top:10px"><span>Checked by (a native ${esc(lang)} speaker)</span><input class="input" id="bdwBy" value="${esc(w.checked_by||'')}" maxlength="60"></label>`}
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="bdwSave">Save</button>${en?'':'<button class="btn" data-act="bdwSave" data-v="chk">Save and mark checked</button>'}<button class="btn" data-act="closeMd">Close</button></div>`)}
async function bdwSave(v,btn){const scope=S.bdWs,w=S.bd.words[scope],data={...w.data};$$('.bdw').forEach(el=>data[el.dataset.k]=el.value.trim());
  if(scope.startsWith('lang:')&&(data.months.split(',').length!==12||data.days.split(',').length!==7))return toast('Write 12 month names and 7 weekday names, separated by commas');
  if(scope.endsWith(':en')){const bl=bdBlocked(Object.entries(data).filter(([k])=>k!=='job').map(([k,x])=>[BD_KN[k]||k,x]));if(bl)return toast(bl)}
  const up={data};if(v==='chk'){const by=String($('#bdwBy')?.value||'').trim();if(!by)return toast('Write the name of the native speaker who checked it');up.checked_by=by;up.checked_at=new Date().toISOString()}
  btn.disabled=true;await R(sb.from('design_wording').update(up).eq('scope',scope));await bdLoad();bdWordsModal(scope);if(S.view==='designs'&&S.bd.cur)bdDraw();
  toast(v==='chk'?'Saved and marked checked':JSON.stringify(data)!==JSON.stringify(w.data)&&!scope.endsWith(':en')?'Saved. It needs a native speaker’s check again.':'Saved')}
function bdwAddModal(){const W=S.bd.words,miss=[];for(const c of Object.keys(BD_C))for(const l of ['ta','te','kn','hi'])if(!W[`course:${c}:${l}`])miss.push([`course:${c}:${l}`,`${BD_C[c].name} · ${BD_L[l]}`]);
  modal(`<h2>Add a language for a course</h2>${miss.length?`<label class="field"><span>Course and language</span><select class="input" id="bdwNew">${miss.map(([s,l])=>opt(s,l)).join('')}</select></label><p class="small muted">You then write the course lines in that language; a native speaker checks them before any design with them can be approved.</p>
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="bdwCreate">Add</button><button class="btn" data-act="bdWords">Back</button></div>`:'<p>Every course already has all four languages.</p>'}`)}
async function bdwCreate(btn){const scope=$('#bdwNew')?.value;if(!scope)return;btn.disabled=true;await R(sb.from('design_wording').insert({scope,data:Object.fromEntries(BD_KCR.map(k=>[k,'']))}));await bdLoad();bdWordsModal(scope)}
document.addEventListener('click',async e=>{const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act;if(!/^bdw?[A-Z]/.test(a))return;const id=t.dataset.id,v=t.dataset.v;
  try{switch(a){
    case'bdNew':bdForm();break;case'bdEdit':bdForm(id);break;
    case'bdOpen':S.bd.cur=id;bdDraw();window.scrollTo(0,0);break;case'bdBack':S.bd.cur=null;bdDraw();break;
    case'bdShowArch':S.bd.arch=!S.bd.arch;bdDraw();break;
    case'bdArch':arm(t,async()=>{await R(sb.from('design_batches').update({archived:v==='1'}).eq('id',id));await bdLoad();if(v==='1')S.bd.cur=null;bdDraw();toast(v==='1'?'Archived. Its designs are kept.':'Brought back')},v==='1'?'Click again to archive':'Click again to bring back');break;
    case'bdQrFile':{const inp=document.createElement('input');inp.type='file';inp.accept='image/png,image/jpeg';inp.onchange=async()=>{const fl=inp.files[0];if(!fl)return;if(fl.size>8*1024*1024)return toast('That picture is bigger than 8 MB');try{bdQrShow(await bdQrTrim(fl))}catch(er){fail(er)}};inp.click();break}
    case'bdQrProg':{const c=camp($('#bdf-camp')?.value);if(!c)return toast('Pick the program first');await tbLoad();const d0=$('#bdf-starts')?.value||'',b=tbOf(c.id).find(x=>x.starts===d0)||(d0?null:tbOf(c.id)[0]),l=payOf(c.id)?b?.designs?.pay_link:cDet(c).pay_link;if(!l)return toast(`${d0?'This batch':'That program'} has no payment link yet (Campaigns → Payment QR)`);bdQrShow(await bdQrFromLink(l));break}
    case'bdQrLink':bdQrShow(await bdQrFromLink(String($('#bdf-qrlink')?.value||'').trim()));break;
    case'bdMake':if(v==='approved')arm(t,()=>bdMake(id,t).catch(er=>{t.disabled=false;throw er}),'Click again: replaces the approved set');else await bdMake(id,t);break;
    case'bdApprove':arm(t,()=>bdApprove(id),'Click again to approve');break;
    case'bdZip':await bdZip(id,t);break;
    case'bdView':bdView(t);break;
    case'bdWords':await bdLoad();bdWordsModal();break;
    case'bdwSave':await bdwSave(v,t);break;case'bdwAdd':bdwAddModal();break;case'bdwCreate':await bdwCreate(t);break;
  }}catch(err){fail(err);t.disabled=false}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='bdwSc')bdWordsModal(t.value);if(t.id==='bdf-lang'){const bx=$('#bdf-locbox');if(bx)bx.hidden=t.value==='en'}});
document.addEventListener('input',e=>{if(e.target.id==='bdf-vlocal'){const c=$('#bdf-vchk');if(c&&c.value&&c.value===c.dataset.was)c.value=''}});


/* CAMPAIGNS */
V.campaigns={mount(){
  return head('Campaigns','Group leads by product or ad. Each campaign has its own call script and can use its own AI agent.',isMgr()?`<button class="btn primary" data-act="campEdit">${ic('plus')}New campaign</button>`:'')+`<div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;const [st]=await Promise.all([rpc('campaign_stats',{}),tbFresh()]);if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;
  if(!S.campaigns.length){vb.innerHTML=`<div class="empty"><h3>No campaigns yet</h3><p>Create one for each product or lead source you call for, then add its call script.</p></div>`;return}
  const cs=[...S.campaigns].sort((x,y)=>(courseOf(x)||'\uffff').localeCompare(courseOf(y)||'\uffff'));
  vb.innerHTML=`<div class="grid2">${cs.map(c=>{const s=st[c.id]||{n:0,called:0,intr:0,won:0,due:0};
    return `<div class="card"><div class="row"><h2 style="margin:0">${esc(c.name)}</h2><span class="spacer"></span><span class="pill" style="color:${c.active?'var(--call)':'var(--muted)'}"><span class="dot"></span><span style="color:var(--fg)">${c.active?'Active':'Paused'}</span></span></div>
    ${c.description?`<p class="muted small">${esc(c.description)}</p>`:''}
    ${(()=>{const d=cDet(c),bits=[d.course,d.fee,d.duration,d.timing,d.dates].filter(Boolean);return bits.length?`<p class="small" style="margin:6px 0 0">${bits.map(esc).join(' · ')}</p>`:''})()}
    <div class="grid3" style="margin:12px 0"><div><div class="small muted">Leads</div><b class="num">${s.n}</b></div><div><div class="small muted">Interested</div><b class="num">${s.intr}</b></div><div><div class="small muted">Converted</div><b class="num">${s.won}</b></div></div>
    <div class="small muted">${s.called} of ${s.n} called · ${s.due} follow-ups due${c.ai_agent_id?' · own AI agent':''}${(()=>{const p=payOf(c.id);return p?p.qr?` · payment code of ${esc(p.when)}`:c.active&&payFlow(c.id)?` · <span class="tb-miss">${p.b?`no payment code yet for ${esc(p.when)}`:'no coming batch in the calendar'}</span>`:'':cDet(c).pay_qr_at?' · payment QR from '+fmtD(cDet(c).pay_qr_at):''})()}</div><div class="progress" style="margin:6px 0 12px"><div style="width:${s.n?s.called/s.n*100:0}%"></div></div>
    <div class="row"><button class="btn sm call" data-act="campDial" data-id="${c.id}">${ic('phone')}Start calling</button><button class="btn sm" data-act="campLeads" data-id="${c.id}">View leads</button>${isMgr()?`<button class="btn sm ghost" data-act="campQr" data-id="${c.id}">${ic('qr')}Payment QR</button><button class="btn sm ghost" data-act="campEdit" data-id="${c.id}">${ic('edit')}Edit</button>`:''}</div></div>`}).join('')}</div>`;
}};
/* Payment QR (Campaigns → Payment QR, or Training calendar → Designs). MSME makes a new payment link for every batch: pick the batch, paste
   its link, Dialpro draws the QR, and "Use this QR" saves the picture (wa-media/qr/…) and calls training_batch_payment
   (supabase/batch-files.sql). Payment messages take the code of the program's next batch; without one they wait.
   Downloads, drawn from the link: a 2400 px PNG for print, an SVG for designers, and the WhatsApp picture. */
const QR_LIB='https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js';
async function qrCode(link){const Q=await loadScript(QR_LIB,'qrcode');if(Q.stringToBytesFuncs&&Q.stringToBytesFuncs['UTF-8'])Q.stringToBytes=Q.stringToBytesFuncs['UTF-8'];const q=Q(0,'Q');q.addData(link);q.make();return q}
const qrCap=(c,b)=>{const d=cDet(c);return[c?.name||'Payment',[b&&tbFmt(b.starts,b.ends),'Scan to pay',d.fee].filter(Boolean).join(' · ')]};
const qrBatch=()=>(S.tb||[]).find(b=>b.uid===S.qrB);
const qrCur=id=>{const b=qrBatch(),d=b?b.designs||{}:cDet(camp(id));return {b,link:d.pay_link||'',qr:d.pay_qr||'',at:b?d.pay_at:d.pay_qr_at}};   // the saved code: of the chosen batch, or of a program without batches
function qrFit(g,txt,w,px,wt){let p=px;for(;p>12;p-=2){g.font=`${wt} ${p}px Poppins,"Segoe UI",sans-serif`;if(g.measureText(txt).width<=w)break}}
async function qrCanvas(q,size,cap){   // cap: two lines printed under the code (the WhatsApp picture); none for print
  const n=q.getModuleCount(),capH=cap?Math.round(size*.16):0,box=size-capH,m=Math.floor(box/(n+8)),left=Math.floor((size-m*n)/2),top=Math.floor((box-m*n)/2);
  const cv=document.createElement('canvas');cv.width=size;cv.height=size;const g=cv.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,size,size);g.fillStyle='#000';
  for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(q.isDark(r,k))g.fillRect(left+k*m,top+r*m,m,m);
  if(cap){try{await document.fonts.load(`500 ${Math.round(size*.04)}px Poppins`)}catch(_){}
    g.textAlign='center';g.fillStyle='#23201c';qrFit(g,cap[0],size*.9,Math.round(size*.044),500);g.fillText(cap[0],size/2,box+capH*.3);
    g.fillStyle='#4d4841';qrFit(g,cap[1],size*.9,Math.round(size*.034),400);g.fillText(cap[1],size/2,box+capH*.66)}
  return cv}
function qrSvg(q){const n=q.getModuleCount(),z=4,w=n+2*z;let d='';for(let r=0;r<n;r++)for(let k=0;k<n;k++)if(q.isDark(r,k))d+=`M${k+z} ${r+z}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" width="${w*20}" height="${w*20}" shape-rendering="crispEdges"><rect width="${w}" height="${w}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`}
const cvBlob=cv=>new Promise((res,rej)=>cv.toBlob(b=>b?res(b):rej(new Error('Could not make the picture')),'image/png'));
function dlBlob(name,blob){const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
async function qrModal(id,uid){
  const c=camp(id);if(!c)return;await tbLoad();const bs=tbOf(id),b=uid?bs.find(x=>x.uid===uid):bs[0],cal=!!payOf(id);if(uid&&!b)return toast('That batch has started or is no longer in the calendar, so its payment code can’t be changed.');S.qr=null;S.qrB=b?.uid||'';S.qrC=id;
  if(cal&&!b)return modal(`<h2>Payment QR</h2><p class="muted small">${esc(c.name)}</p><p style="margin-top:12px">No batch of this program is coming up in the Training calendar. Add the next batch to the Google Calendar first. Dialpro shows it within 30 minutes, and then you can add its payment code here.</p>
    <p class="small muted">Until then this program's payment messages wait, so nobody gets the code of a finished batch.</p><div class="row" style="margin-top:14px"><button class="btn" data-act="closeMd">Close</button></div>`);
  modal(`<h2>Payment QR</h2><p class="muted small">${esc(c.name)}</p>
  <p class="small" style="margin-top:10px">${b?'MSME makes a new payment link for every batch. Paste the link of this batch':'Paste the payment link'} and press <b>Make QR code</b>. Scan the code with your phone and check ${b?'the dates on the page':'it'}, then press <b>Use this QR</b>. You can also download it for brochures, ads and pamphlets.</p>
  ${b?`<label class="field" style="margin-top:12px"><span>Batch</span><select class="input" id="qrBatch">${bs.map(x=>opt(x.uid,`${tbFmt(x.starts,x.ends)} · ${desUrl(x,'pay')?'code added':'no code yet'}`,b.uid)).join('')}</select></label>`:''}
  <form id="qrForm" class="row" style="gap:8px;margin-top:12px;align-items:flex-end;flex-wrap:wrap"><label class="field" style="flex:1;min-width:240px"><span>Payment link</span><input class="input mono" id="qrLink" value="${esc(qrCur(id).link)}" placeholder="https://…" autocomplete="off"></label><button class="btn primary" type="submit">${ic('qr')}Make QR code</button></form>
  <div id="qrOut" style="margin-top:16px"></div><p class="small muted" id="qrSeq" style="margin-top:14px"></p>`);
  if(b)$('#qrBatch').onchange=e=>{S.qr=null;$('#qrOut').innerHTML='';qrModal(id,e.target.value).catch(fail)};   // a code made for the batch before must not be saved on this one
  $('#qrForm').onsubmit=e=>{e.preventDefault();const v=($('#qrLink').value||'').trim(),k=qrCur(id);
    if(!/^(https?:\/\/|upi:)\S+$/i.test(v)){toast('Paste the full payment link, starting with https://');return}qrShow(id,v,v===k.link&&!!k.qr&&!desOld(k.b,'pay'))};
  {const k=qrCur(id);qrShow(id,k.link,!!(k.link&&k.qr)&&!desOld(k.b,'pay'))}
  const el=$('#qrSeq');if(!payFlow(id)){el.textContent='This program has no payment WhatsApp message yet (Automations → Payment details), so the QR is only kept here for downloads.';return}
  el.textContent=!b?'Sent automatically in the payment WhatsApp message when a lead of this program moves to Payment.':b===bs[0]?`Payment messages of this program carry this code until ${fmtD(tbDay(b.starts)-1)}. Without a code they wait.`:`Payment messages of this program carry this code from ${fmtD(tbDay(bs[bs.indexOf(b)-1].starts))}, when the batch before it has started.`}
async function qrShow(id,link,saved){const out=$('#qrOut');if(!out)return;const c=camp(id),k=qrCur(id);
  if(!link){out.innerHTML=`<p class="small muted">No payment code for this ${k.b?'batch':'program'} yet.</p>`;return}
  out.innerHTML='<p class="small muted">Drawing the QR code…</p>';
  try{const q=await qrCode(link),cv=await qrCanvas(q,720,qrCap(c,k.b));if(!out.isConnected)return;S.qr={id,link,q};
    out.innerHTML=`<div class="row" style="gap:16px;align-items:flex-start;flex-wrap:wrap"><img src="${cv.toDataURL('image/png')}" alt="Payment QR code" style="width:200px;height:200px;border:1px solid var(--line);border-radius:10px;background:#fff">
    <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:10px">
      ${saved?`<div class="small"><b>Saved</b>${k.at?' on '+esc(fmtD(k.at)):''}${k.b?' for '+esc(tbFmt(k.b.starts,k.b.ends)):''}</div>`:`<div class="small"><b>${desOld(k.b,'pay')&&link===k.link?'The batch was moved, and the saved picture has the old dates.':'Not saved yet.'}</b> Scan it with your phone first and check it opens the right payment page.</div><div><button class="btn primary" data-act="qrUse" data-id="${id}">Use this QR</button></div><div class="small tb-taken" id="qrTaken" role="alert"></div>`}
      <div class="small muted mono" style="word-break:break-all">${esc(link)}</div>
      <div><div class="small muted" style="margin-bottom:6px">Download</div><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn sm" data-act="qrDl" data-v="png">${ic('down')}PNG for print</button><button class="btn sm" data-act="qrDl" data-v="svg">${ic('down')}SVG for designers</button><button class="btn sm" data-act="qrDl" data-v="wa">${ic('down')}WhatsApp picture</button></div></div>
      ${saved&&k.b?`<div><button class="btn sm ghost" data-act="qrDel" data-id="${id}">Remove this code</button></div>`:''}
    </div></div>`}catch(err){out.innerHTML='';fail(err)}}
// after a change: everything that shows the code reads it again. Only the window of this batch is drawn again: another one may be open by now
async function qrDone(id,uid){S.tbAt=0;await tbLoad();const v=V[S.view];if((S.view==='training'||S.view==='campaigns')&&v?.load)v.load();if($('#qrOut')&&S.qrC===id&&S.qrB===uid)await qrModal(id,uid)}
const sendTime=()=>{const h=new Date(now()).getHours(),f=+(S.cfg.nurture?.startHour??9),t=+(S.cfg.nurture?.endHour??20);return h<f?`from ${f}:00`:h<t?'within a few minutes':`from ${f}:00 tomorrow`};   // automatic messages have sending hours
async function qrUse(id,btn,move){const Q=S.qr;if(!Q||Q.id!==id)return;btn&&(btn.disabled=true);
  try{const c=camp(id),b=qrBatch();
    if(!Q.url){const blob=await cvBlob(await qrCanvas(Q.q,1080,qrCap(c,b))),path=`qr/${id}-${Date.now()}.png`,{error}=await sb.storage.from('wa-media').upload(path,blob,{contentType:'image/png',upsert:false});if(error)throw error;
      Q.url=sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl}
    const url=Q.url;
    if(b){const r=await rpc('training_batch_payment',{p_uid:b.uid,p_link:Q.link,p_qr:url,...(move?{p_move:true}:{})}),n=+r?.waiting||0;
      toast(`Payment code saved for ${tbFmt(b.starts,b.ends)}.${n?` ${n} ${n>1?'people who waited for it get it':'person who waited for it gets it'} ${sendTime()}.`:''}`)}
    else{const r=await rpc('set_program_payment',{p_campaign:id,p_link:Q.link,p_qr:url});c.details={...cDet(c),pay_link:Q.link,pay_qr:url,pay_qr_at:new Date().toISOString()};
      toast(r?.sequences?.length?`Saved. “${r.sequences.join('”, “')}” now sends this QR.`:'Saved. This program has no payment WhatsApp message yet, so the QR is kept for downloads.')}
    await qrDone(id,b?.uid||'')}catch(err){btn&&(btn.disabled=false);const box=$('#qrTaken');
    if(!/payment link of another batch/.test(err?.message||'')||!box||S.qr!==Q)return fail(err);
    box.innerHTML=`<b>Not saved.</b> ${esc(err.message)}<div style="margin-top:8px">Was it saved there by mistake? <button class="btn sm" data-act="qrMove" data-id="${id}">Move it to ${esc(tbFmt(qrBatch().starts,qrBatch().ends))}</button></div>`}}
async function qrDel(id){const b=qrBatch();if(!b)return;try{await rpc('training_batch_payment',{p_uid:b.uid,p_link:'',p_qr:''});const L=tbOf(id),i=L.findIndex(x=>x.uid===b.uid);
  toast(i>0?`Removed. Add a new code for ${tbFmt(b.starts,b.ends)} before ${fmtD(tbDay(L[i-1].starts))}, when its payment messages start.`:`Removed. Payment messages wait until ${tbFmt(b.starts,b.ends)} has a new code.`);await qrDone(id,b.uid)}catch(err){fail(err)}}
async function qrDl(kind){const Q=S.qr;if(!Q)return;const c=camp(Q.id),b=qrBatch(),base='payment-qr-'+String(shortProg(c?.name||'program')).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'-'+(b?b.starts:new Date().toISOString().slice(0,7));
  try{if(kind==='svg')dlBlob(base+'.svg',new Blob([qrSvg(Q.q)],{type:'image/svg+xml'}));
    else dlBlob(base+(kind==='wa'?'-whatsapp':'')+'.png',await cvBlob(await qrCanvas(Q.q,kind==='wa'?1080:2400,kind==='wa'?qrCap(c,b):null)))}catch(err){fail(err)}}
function campModal(id){
  const c=id?camp(id):{name:'',description:'',script:'',ai_agent_id:'',active:true};
  modal(`<h2>${id?'Edit campaign':'New campaign'}</h2><form id="campForm" style="display:flex;flex-direction:column;gap:12px;margin-top:14px">
  <label class="field"><span>Name</span><input class="input" id="cName" required value="${esc(c.name)}"></label>
  <label class="field"><span>Description</span><input class="input" id="cDesc" value="${esc(c.description)}"></label>
  <fieldset class="cdet" style="border:1px solid var(--line);border-radius:10px;padding:10px 12px 12px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px"><legend class="small" style="padding:0 6px"><b>Course details</b> <span class="muted">· filled into call scripts, messages and AI calls as {course}, {fee}, {duration}, {timing}, {dates}, {venue}, {certificate}, {payment}, {video}</span></legend>
  ${CDET.map(([k,lb,ph])=>(k==='venue'||k==='payment')?`<label class="field" style="grid-column:1/-1"><span>${lb}</span><textarea class="input" rows="2" id="cd-${k}" placeholder="${esc(ph)}">${esc(cDet(c)[k]||'')}</textarea></label>`:`<label class="field"><span>${lb}</span><input class="input" id="cd-${k}" ${k==='course'?'list="cdCourses" ':''}value="${esc(cDet(c)[k]||'')}" placeholder="${esc(ph)}"></label>`).join('')}
  <label class="field" style="grid-column:1/-1"><span>Application form (the “Send form” button)</span><select class="input" id="cd-form">${opt('','MSME application form',cDet(c).form||'')}${opt('gjsci','GJSCI application form (Global Gold Foundation)',cDet(c).form||'')}${opt('none','No application form for this course',cDet(c).form||'')}</select></label>
  <datalist id="cdCourses">${courses().map(x=>`<option value="${esc(x)}">`).join('')}</datalist>
  <p class="small muted" style="grid-column:1/-1;margin:0">One campaign per course and city (e.g. “Gold Audit and Appraisal – Mumbai”). Use the same course name in every city so one call script can cover all of them.</p></fieldset>
  <label class="field"><span>Call script</span><textarea class="input" id="cScript" rows="8" placeholder="Opening line, questions, objections and answers. {first_name} becomes the lead's first name; {course}, {fee}, {timing}, {venue} … come from the course details above.">${esc(c.script)}</textarea></label>
  <label class="field"><span>Language of these leads (optional)</span><select class="input" id="cLang">${langOpts(c.language||'','Mixed / not set')}</select></label>
  ${isAdmin()?`<label class="field"><span>Keywords for WhatsApp and lead forms (optional)</span><input class="input" id="cKw" value="${esc((S.cfg.waKeywords||{})[id]||'')}" placeholder="e.g. Vijayawada, VJW, విజయవాడ"><span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:400">A WhatsApp enquiry (Interakt or Meta) without a campaign goes into this one when its message, or the ad it came from, contains one of these words. Separate with commas. Tip: give each ad its own pre-filled message, e.g. “Details of Vijayawada Gold Appraisal training”.<br>A Facebook lead form that is not linked to a campaign is linked to this one the first time a lead comes in when all the words of one keyword are in the form's name or its ad campaign's name, e.g. “Gold Audit Mumbai” links “Gold Audit – Mumbai Nov 26”. The keyword with the most words wins, so include the course and the city.</span></label>`:''}
  <label class="field"><span>AI agent ID for this campaign (optional)</span><input class="input mono" id="cAgent" value="${esc(c.ai_agent_id)}" placeholder="Leave empty to use the language agents from Settings"><span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:400">When set, every AI call for this campaign uses this agent, whatever the lead's language. Give a new course (e.g. Gold Audit) its own Bolna agent here; leave the GAC campaigns empty so they keep using the Tamil, Telugu and English agents.</span></label>
  <label class="row"><input type="checkbox" id="cActive" ${c.active?'checked':''}> Active</label>
  <div class="row"><button class="btn primary" type="submit">Save campaign</button><button class="btn" type="button" data-act="closeMd">Cancel</button>${id?`<span class="spacer"></span><button class="btn danger" type="button" data-act="campDel" data-id="${id}">Delete</button>`:''}</div></form>`);
  $('#campForm').onsubmit=async e=>{e.preventDefault();const d={name:$('#cName').value.trim(),description:$('#cDesc').value.trim(),script:$('#cScript').value,ai_agent_id:$('#cAgent').value.trim(),language:$('#cLang').value,active:$('#cActive').checked};if(!d.name)return;
    const det={...cDet(c)};[...CDET.map(([k])=>k),'form'].forEach(k=>{const v=($('#cd-'+k)?.value||'').trim();if(v)det[k]=v;else delete det[k]});   // details the form doesn't show are kept
    if(det.video&&!/^https:\/\/\S+$/i.test(det.video))return toast('Paste the full video link, starting with https://');
    if(Object.keys(det).length||Object.keys(cDet(c)).length)d.details=det;
    try{let cid=id;if(id)await R(sb.from('campaigns').update(d).eq('id',id));else{const {data:nc}=await R(sb.from('campaigns').insert(d).select('id').single());cid=nc.id}
      const kw=$('#cKw');if(kw&&isAdmin()&&kw.value.trim()!==((S.cfg.waKeywords||{})[id]||'')){const {data:cur}=await R(sb.from('settings').select('data').eq('id',1).single());const sd=cur.data||{};sd.waKeywords={...(sd.waKeywords||{})};if(kw.value.trim())sd.waKeywords[cid]=kw.value.trim();else delete sd.waKeywords[cid];await R(sb.from('settings').update({data:sd,updated_at:iso(now())}).eq('id',1))}
      await loadBase();closeModal();toast('Campaign saved');render()}catch(err){if(/details/.test(err?.message||''))toast('Course details need a one-time update: ask your admin to run supabase/courses.sql in Supabase.');else fail(err)}};
}

/* TEAM */
/* Phones and call recordings (supabase/phone-status.sql): what each phone says about itself, in plain words, and what it still needs. */
const RECON='Switch it on once in the phone’s own Phone app: ⋮ → Settings → Call recording → all calls. On Samsung: Record calls → Auto record calls → All calls.';
function phoneState(f){   // colour, in a word, what to do
  const t=ts(f.seen_at),rec=ts(f.newest),fresh=x=>x&&now()-ts(x)<3*DAY;
  if(!fresh(t))return['muted','No news since '+fmtD(t),'The phone is switched off or has no internet, or Dialbook is not used on it any more.'];
  if(!f.sees_calls)return['danger','Calls not allowed','Dialbook may not see the calls, so none are counted. Open Dialbook on this phone and allow “Phone and call history”.'];
  // Google's Phone app: nothing to wait for, and the reminder in the app may have been switched off for that reason
  if(f.dialer==='com.google.android.dialer'&&(!f.last_sent||f.missing>=5))return['danger','Cannot record','This phone calls with Google’s Phone app, and no other app can open its recordings. If the phone maker has its own Phone app, use that one for the calls. Otherwise this person needs another phone.'];
  if(!f.saving)return['warn','Switched off','In Dialbook on this phone: Status → tap “Saving recordings: Off”.'];
  if(!f.can_read)return['danger','Not allowed','Open Dialbook on this phone and tap Allow in the box at the top. If there is no such box: Status → Review permissions → allow “Call recordings” and “All files access”.'];
  if(f.missing<5)return f.last_sent?['call','Recordings arrive','']:['muted','Not known yet','It shows after the first answered calls.'];
  return fresh(rec)?['warn','Only some calls','The phone last saved a recording '+rel(rec)+', but not of every call. '+RECON]:['danger','Not recording',RECON+' If the phone does save recordings: in Dialbook, Status → Allow all files.'];
}
/* asked when the page is opened, then at most every 5 minutes, however often it reloads itself; a database without the function: nothing is shown */
async function teamPhones(){
  if(!isMgr())return null;if(S.phones&&now()-S.phones.at<3e5)return S.phones;
  const [list,newest]=await Promise.all([rpc('team_phones').catch(()=>null),fetch('download/version.json?t='+Date.now(),{cache:'no-store'}).then(r=>r.json()).then(o=>o.app||'').catch(()=>'')]);
  return S.phones={at:now(),list,newest};
}
function phonesCard({list,newest}){
  if(!Array.isArray(list))return'';
  const pill=([c,w])=>`<span class="pill" style="color:var(--${c})"><span class="dot"></span><span style="color:var(--fg)">${esc(w)}</span></span>`;
  const line=(st,what,more)=>`<div style="margin-top:8px"><div class="row" style="gap:4px 10px">${what?`<b>${esc(what)}</b>`:''}${pill(st)}${more?`<span class="small muted">${esc(more)}</span>`:''}</div>${st[2]?`<div class="small" style="margin-top:2px">${esc(st[2])}</div>`:''}</div>`;
  // works for every version: the round arrow is only in apps from 12 December 2026 on
  const link=m=>`<a class="btn sm" style="margin-top:8px" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Hello ${m.name}, please update the Dialbook app on your phone:\n\n1. Tap this link: ${appLinks().apk}\n2. Open the downloaded file and tap Update (or Install). If the phone asks, allow it to install apps from this source.\n\nYou stay logged in. Please do not uninstall the old app.`)}">${ic('msg')}Send the update link on WhatsApp</a>`;
  const rows=list.map(x=>{const m=member(x.id);if(!m)return'';const ps=x.phones||[];
    const sum=x.answered?`${x.recorded} of ${x.answered} answered calls in 7 days have a recording`:'No answered calls in 7 days';
    const body=ps.length?ps.map(f=>line(phoneState(f),f.model||'Phone',[f.android?'Android '+f.android:'',f.version?'app 1.'+f.version+(newest&&f.tree!==newest?' (update waiting)':''):'',f.waiting?f.waiting+' waiting to be sent':'','reported '+rel(f.seen_at)].filter(Boolean).join(' · '))).join('')
      :x.app==null?line(['muted','No phone app','They are not signed in to the phone app.'])
      :x.app?line(['warn','Update waiting','Open Dialbook on the phone and tap Update in the blue box at the top. After that the phone reports here by itself.'],'','app 1.'+x.app+(x.seen?' · used '+rel(x.seen):''))+link(m)
      :line(['warn','Old app','Open Dialbook on the phone, tap the round arrow at the top, then Update. If there is no round arrow, send them the link. After that the phone reports here by itself.'],'',x.seen?'used '+rel(x.seen):'')+link(m);
    return `<div class="li" style="align-items:flex-start">${avatar(m.name,'',m.id)}<div class="grow" style="min-width:0"><b>${esc(m.name)}</b><div class="small muted">${esc(sum)}${x.last_rec?' · last one '+esc(fmtD(x.last_rec)):''}</div>${body}</div></div>`}).join('');
  return rows?`<div class="card" id="tmPhones" style="margin-top:16px"><h2>Phones and call recordings</h2><p class="small muted" style="margin-top:-6px">Each phone reports by itself. Its recordings go straight to the company’s Dropbox.</p><div class="list">${rows}</div></div>`:'';
}
V.team={mount(){
  S.phones=null;
  return head('Team','Your callers and managers.',isMgr()?`<button class="btn" data-act="autoAll">Assign unassigned by rules</button><button class="btn" data-act="distribute">Share out leads</button>`:'')+`<div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;await loadBase();
  const t0=sod(now()),t1=endToday();
  const [a,b,wc,ph]=await Promise.all([rpc('dashboard_stats',{p_from:iso(t0),p_to:iso(t1),p_agent:null,p_campaign:null,p_tz:TZ}),rpc('dashboard_stats',{p_from:iso(t0-6*DAY),p_to:iso(t1),p_agent:null,p_campaign:null,p_tz:TZ}),workCalls(t0,t1,null),teamPhones()]);
  const wk=Object.fromEntries(workDays(wc).map(d=>[d.agent,d]));
  if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;
  const pending=S.team.filter(m=>!m.active&&!left(m)),act=S.team.filter(m=>m.active),gone=S.team.filter(left).sort((x,y)=>String(y.left_at).localeCompare(String(x.left_at)));
  let html='';
  if(pending.length&&isAdmin())html+=`<div class="card" style="margin-bottom:16px"><h2>Waiting for approval</h2><div class="list">${pending.map(m=>`<div class="li"><div class="grow"><b>${esc(m.name)}</b><div class="small muted">${esc(m.email||'')} · signed up ${esc(fmtD(m.created_at))}</div></div><select class="input" style="width:auto" id="ap-${m.id}" aria-label="Role">${opt('telecaller','Telecaller')}${opt('manager','Manager')}${opt('admin','Admin')}</select><button class="btn sm primary" data-act="approve" data-id="${m.id}">Approve</button><button class="btn sm danger" data-act="memberDel" data-id="${m.id}">Reject</button></div>`).join('')}</div></div>`;
  html+=`<div class="tbl-wrap"><table class="tm-t"><thead><tr><th>Name</th><th>Role</th><th class="hide-sm">Languages</th><th class="r">Calls today</th><th class="r hide-sm">Today: first call · last call</th><th class="r hide-sm">Idle today</th><th class="r hide-sm">Calls 7d</th><th class="r hide-sm">Connect % 7d</th><th class="r hide-sm">Talk 7d</th><th class="r hide-sm">Converted 7d</th><th></th></tr></thead><tbody>
  ${act.map(m=>{const s1=a.by_agent?.[m.id]||{},s7=b.by_agent?.[m.id]||{};return `<tr><td><div class="tm-who">${avatar(m.name,'',m.id)}<div style="min-width:0"><b>${esc(m.name)}</b>${m.id===S.me.id?' <span class="tag">You</span>':''}<div class="small muted">${esc(m.email||'')}${m.phone&&!String(m.email||'').startsWith(String(m.phone))?' · '+esc(m.phone):''}</div>${(m.more_phones||[]).length?`<div class="small muted">Also ${esc(m.more_phones.join(', '))}</div>`:''}</div></div></td><td>${esc(m.role)}</td><td class="hide-sm small">${(m.languages||[]).map(x=>`<span class="tag">${esc(x)}</span>`).join(' ')||'<span class="muted">—</span>'}</td><td class="r num">${s1.n||0}</td><td class="r num hide-sm small">${wk[m.id]?`${esc(fmtTm(wk[m.id].first))} · ${esc(rel(wk[m.id].last))}`:'<span class="muted">—</span>'}</td><td class="r num hide-sm">${wk[m.id]?dur(wk[m.id].idle):'<span class="muted">—</span>'}</td><td class="r num hide-sm">${s7.n||0}</td><td class="r num hide-sm">${pct(s7.n?s7.conn/s7.n:0)}</td><td class="r num hide-sm">${dur(s7.talk)}</td><td class="r num hide-sm">${s7.conv||0}</td><td>${isAdmin()||m.id===S.me.id?`<button class="btn sm ghost" data-act="memberEdit" data-id="${m.id}">${ic('edit')}Edit</button>`:''}</td></tr>`}).join('')}</tbody></table></div>
  <p class="small muted" style="margin-top:10px">To add someone, send them this website's address. They choose “Create account”, and you approve them here. Then they install the phone app and sign in with the same email and password.</p>`;
  if(ph)html+=phonesCard(ph);
  if(gone.length&&isMgr())html+=`<div class="card" style="margin-top:16px"><h2>Left the team</h2><p class="small muted" style="margin-top:-6px">They can't sign in any more. Their calls and closed leads stay in the reports under their name.</p><div class="list">${gone.map(m=>`<div class="li">${avatar(m.name,'',m.id)}<div class="grow"><b>${esc(m.name)}</b><div class="small muted">Left on ${esc(fmtD(m.left_at))}</div></div>${isAdmin()?`<button class="btn sm ghost" data-act="memberEdit" data-id="${m.id}">${ic('edit')}Edit</button>`:''}</div>`).join('')}</div></div>`;
  vb.innerHTML=html;
}};
/* a picked photo becomes a small square JPEG (portraits keep the top, where the face usually is) */
const photoData=f=>new Promise((ok,no)=>{if(!/^image\//.test(f.type||''))return no(new Error('not an image'));const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{const w=im.naturalWidth,h=im.naturalHeight,sz=Math.min(w,h),c=document.createElement('canvas');c.width=c.height=160;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,160,160);
    g.drawImage(im,(w-sz)/2,h>w?(h-sz)*.2:(h-sz)/2,sz,sz,0,0,160,160);URL.revokeObjectURL(u);const d=c.toDataURL('image/jpeg',.82);d.length>78000?no(new Error('too big')):ok(d)};
  im.onerror=()=>{URL.revokeObjectURL(u);no(new Error('bad image'))};im.src=u});
function memberModal(id){
  const m=member(id);if(!m)return;const self=m.id===S.me.id;
  modal(`<h2>Edit ${esc(m.name)}</h2><form id="mForm" style="display:flex;flex-direction:column;gap:12px;margin-top:14px">
  <div class="ph-edit">${avatar(m.name,'lg',m.id)}<div><div class="row" style="gap:8px"><label class="btn sm" tabindex="0">${ic('image')}${m.photo?'Change photo':'Add photo'}<input type="file" id="mPhoto" accept="image/*" hidden></label>${m.photo?'<button class="btn sm ghost" type="button" id="mPhotoDel">Remove photo</button>':''}</div><div class="small muted" style="margin-top:6px">Shows in place of the initials for the whole team</div></div></div>
  <label class="field"><span>Full name</span><input class="input" id="mName" required value="${esc(m.name)}"></label>
  <label class="field"><span>Phone</span><input class="input" id="mPhone" value="${esc(m.phone||'')}" inputmode="tel"></label>
  ${isAdmin()&&'more_phones' in m?`<label class="field"><span>Other numbers they handle</span><input class="input" id="mPhones" value="${esc((m.more_phones||[]).join(', '))}" inputmode="tel" placeholder="For example 98765 43210, 98765 43211"><span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:400">The email of each of these numbers also opens this person's Dialpro, with their own password.</span></label>`:''}
  <div class="field"><span>Languages they speak (used to assign leads)</span><div class="row">${(S.cfg.languages||[]).map(x=>`<label class="row small" style="gap:4px"><input type="checkbox" class="mLang" value="${esc(x)}" ${(m.languages||[]).includes(x)?'checked':''} ${isAdmin()?'':'disabled'}>${esc(x)}</label>`).join('')}</div></div>
  ${isAdmin()?`<label class="field"><span>Role</span><select class="input" id="mRole">${opt('telecaller','Telecaller – sees only their own leads',m.role)}${opt('manager','Manager – sees all leads and reports',m.role)}${opt('admin','Admin – also approves people and changes settings',m.role)}</select></label>
  ${self?'':`<label class="row"><input type="checkbox" id="mActive" ${m.active?'checked':''}> Can sign in</label><p class="small muted" style="margin:-6px 0 0">When someone leaves, untick this instead of pressing Remove. Their calls then stay in the reports. Give their open leads to someone else.</p>`}
  <div class="field"><span>Set a new password${self?'':' for '+esc(m.name)}</span><div class="row" style="flex-wrap:nowrap"><input class="input" id="mPass" type="text" minlength="6" autocomplete="off" placeholder="At least 6 characters" style="flex:1"><button class="btn" type="button" data-act="memberPass" data-id="${m.id}">Set password</button></div><span class="small muted" style="text-transform:none;letter-spacing:0;font-weight:400">${self?'Use this to change your own password.':'Tell them the new password; they sign in with their email and this password.'}</span></div>`:''}
  <div class="row"><button class="btn primary" type="submit">Save</button><button class="btn" type="button" data-act="closeMd">Cancel</button>${isAdmin()&&!self&&!left(m)?`<span class="spacer"></span><button class="btn danger" type="button" data-act="memberDel" data-id="${m.id}">Remove</button>`:''}</div></form>`);
  const savePhoto=async v=>{try{await R(sb.from('profiles').update({photo:v}).eq('id',m.id));await loadBase();toast(v?'Photo saved':'Photo removed');render();memberModal(m.id)}catch(err){fail(err)}};
  $('#mPhoto').onchange=async e=>{const f=e.target.files&&e.target.files[0];if(!f)return;let v;try{v=await photoData(f)}catch(err){return toast('Could not read this picture. Try a JPG or PNG photo.')}await savePhoto(v)};
  if($('#mPhotoDel'))$('#mPhotoDel').onclick=()=>savePhoto(null);
  $('#mForm').onsubmit=async e=>{e.preventDefault();const d={name:$('#mName').value.trim(),phone:$('#mPhone').value.trim()};
    if($('#mPhones')){const no=$('#mPhones').value.split(/[,;/&\n]+|\band\b/i).map(x=>x.replace(/\D/g,'')).filter(Boolean);if(no.some(x=>x.length>12))return toast('Please put a comma between the numbers.');if(no.some(x=>x.length<10))return toast('One of the other numbers is not complete. Please check it.');d.more_phones=no.map(x=>x.slice(-10))}
    if(isAdmin()){d.languages=$$('.mLang:checked').map(x=>x.value);d.role=$('#mRole').value;if($('#mActive'))d.active=$('#mActive').checked}
    try{await R(sb.from('profiles').update(d).eq('id',m.id));await loadBase();closeModal();toast('Saved');render()}catch(err){fail(err)}};
}
function distributeModal(){
  modal(`<h2>Share out leads</h2><p class="muted small">Give leads to callers one by one in turn, so everyone gets an equal share. A lead goes to people who speak its language first (Team → Edit → Languages).</p><div style="display:flex;flex-direction:column;gap:12px;margin-top:12px">
  <label class="field"><span>Which leads</span><select class="input" id="dsWhich">${opt('unassigned','Unassigned leads')}${opt('fresh','All leads never called')}${opt('open','All open leads (reassign)')}</select></label>
  <label class="field"><span>Campaign</span><select class="input" id="dsCamp">${campOpts('','Any campaign')}</select></label>
  <div class="field"><span>Give to</span>${agents().map(m=>`<label class="row"><input type="checkbox" class="dsA" value="${m.id}" ${callers().includes(m)?'checked':''}> ${esc(m.name)} <span class="small muted">${esc(m.role)}</span></label>`).join('')}</div>
  <div class="row"><button class="btn primary" data-act="dsRun">Share out</button><button class="btn" data-act="closeMd">Cancel</button></div></div>`);
}

/* WORKING TIME: first/last call, talk and idle time per caller per day (phone app and logged calls, not AI) */
const BREAK_SECS=15*60;
const fmtTm=t=>t?new Date(t).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):'';
async function workCalls(from,to,agent){const out=[];for(let i=0;;i+=1000){let q=sb.from('calls').select('agent_id,started_at,duration').neq('source','ai').not('agent_id','is',null).gte('started_at',iso(from)).lt('started_at',iso(to)).order('started_at').range(i,i+999);if(agent)q=q.eq('agent_id',agent);const {data}=await R(q);out.push(...data);if(data.length<1000)break}return out}
function workDays(calls){const g={};for(const c of calls){const st=ts(c.started_at),k=c.agent_id+'|'+sod(st);(g[k]||(g[k]={agent:c.agent_id,day:sod(st),list:[]})).list.push([st,st+(c.duration||0)*1000])}
  return Object.values(g).map(d=>{d.list.sort((a,b)=>a[0]-b[0]);const first=d.list[0][0];let end=first,talk=0,idle=0,longest=0,breaks=0;
    for(const [st,en] of d.list){const gap=Math.max(0,st-end)/1000;idle+=gap;if(gap>longest)longest=gap;if(gap>=BREAK_SECS)breaks++;talk+=(en-st)/1000;if(en>end)end=en}
    return {agent:d.agent,day:d.day,first,last:end,calls:d.list.length,talk,idle,longest,breaks,span:(end-first)/1000}}).sort((a,b)=>b.day-a.day||nameOf(a.agent).localeCompare(nameOf(b.agent)))}
// Calls day by day, by executive: rows = days, columns = callers, Grand total row and column (phone-app and logged calls, no AI calls).
// f = 'calls' (number of calls) or 'talk' (call duration in seconds).
function callDayGrid(work,f='calls'){const ags=[...new Set(work.map(d=>d.agent))].sort((a,b)=>nameOf(a).localeCompare(nameOf(b))),days=[...new Set(work.map(d=>d.day))].sort((a,b)=>a-b);
  const m={};for(const d of work){const k=d.day+'|'+d.agent;m[k]=(m[k]||0)+(d[f]||0)}
  const rows=days.map(day=>{const v=ags.map(a=>m[day+'|'+a]||0);return {day,v,tot:v.reduce((x,y)=>x+y,0)}});
  const col=ags.map((a,i)=>rows.reduce((x,r)=>x+r.v[i],0));return {ags,rows,col,all:col.reduce((x,y)=>x+y,0)}}
const hm=s=>{s=Math.round(s||0);const h=Math.floor(s/3600),m=Math.round(s%3600/60);return h?`${h}h ${String(m).padStart(2,'0')}m`:`${m}m`};
function callDayTable(work,f='calls'){const G=callDayGrid(work||[],f),show=x=>f==='talk'?hm(x):x;if(!G.rows.length)return '<p class="muted small">No calls in this range.</p>';
  return `<div class="tbl-wrap"><table class="conv-pivot"><thead><tr><th>Date</th>${G.ags.map(a=>`<th class="r">${esc(nameOf(a))}</th>`).join('')}<th class="r">Grand total</th></tr></thead><tbody>
  ${G.rows.map(r=>`<tr><td><b>${esc(fmtD(r.day))}</b></td>${r.v.map(x=>`<td class="r num">${x?show(x):'<span class="muted">0</span>'}</td>`).join('')}<td class="r num"><b>${show(r.tot)}</b></td></tr>`).join('')}
  <tr class="tot"><td><b>Grand total</b></td>${G.col.map(x=>`<td class="r num"><b>${show(x)}</b></td>`).join('')}<td class="r num"><b>${show(G.all)}</b></td></tr></tbody></table></div>`}
function exportCallDay(){const w=S.repWork;if(!w)return;const dt=t=>{const [y,m,d]=toDateInput(t).split('-').map(Number);return {v:new Date(Date.UTC(y,m-1,d)),fmt:'dd-mm-yyyy'}};
  const C=callDayGrid(w,'calls'),T=callDayGrid(w,'talk'),tm=sec=>({v:(sec||0)/86400,fmt:'[h]:mm'});
  saveXLSX(`calls-day-by-executive-${toDateInput(S.rep.from)}-to-${toDateInput(S.rep.to)}.xlsx`,[
    {name:'Calls by day',sl:false,total:C.rows.length>0,rows:[['Date',...C.ags.map(nameOf),'Grand Total'],...C.rows.map(r=>[dt(r.day),...r.v,r.tot]),['Grand Total',...C.col,C.all]]},
    {name:'Call duration by day',sl:false,total:T.rows.length>0,rows:[['Date',...T.ags.map(nameOf),'Grand Total'],...T.rows.map(r=>[dt(r.day),...r.v.map(tm),tm(r.tot)]),['Grand Total',...T.col.map(tm),tm(T.all)]]}])}
function exportWork(){const w=S.repWork;if(!w)return;saveCSV(`working-time-${toDateInput(S.rep.from)}-to-${toDateInput(S.rep.to)}.csv`,[['Date','Caller','First call','Last call ended','Calls','Talk time (min)','Idle time (min)','Idle %','Longest gap (min)','Breaks of 15 min+'],...w.map(d=>[toDateInput(d.day),nameOf(d.agent),fmtTm(d.first),fmtTm(d.last),d.calls,Math.round(d.talk/60),Math.round(d.idle/60),d.span?Math.round(d.idle/d.span*100):0,Math.round(d.longest/60),d.breaks])])}

/* CONVERSIONS: per caller by month and by program (campaign). A conversion is a lead moved to the "won" stage,
   credited to whoever moved it (by a call outcome or by hand). Conversion % = converted leads ÷ different leads they called.
   People from the admissions list (activities.data.student) count in the month their training started; the ones nobody had called have no
   caller. The Dashboard counts the same entries (dashboard_stats). A telecaller gets their own from my_conversions: some of these people are
   with somebody else by now. */
const convWho=id=>id?nameOf(id):'Direct admission (no caller)';
async function allRows(mk){const out=[];for(let i=0;;i+=1000){const {data}=await R(mk().range(i,i+999));out.push(...data);if(data.length<1000)break}return out}
const monthKey=t=>{const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`};
const monthName=k=>new Date(k+'-01T00:00').toLocaleDateString('en-IN',{month:'short',year:'numeric'});
const progName=id=>id?(camp(id)?.name||'Other program'):'No program';
async function convData(from,to,agent,campId){
  const [wins,called]=await Promise.all([
    allRows(()=>{if(!isMgr())return sb.rpc('my_conversions',{p_from:iso(from),p_to:iso(to)});let q=sb.from('activities').select('lead_id,actor_id,created_at,student:data->student,lead:leads(campaign_id,value)').eq('kind','stage').eq('data->>to','won').gte('created_at',iso(from)).lt('created_at',iso(to)).order('created_at').order('id');if(agent)q=q.eq('actor_id',agent);return q}),
    allRows(()=>{let q=sb.from('calls').select('agent_id,lead_id,started_at,lead:leads(campaign_id)').neq('source','ai').not('agent_id','is',null).gte('started_at',iso(from)).lt('started_at',iso(to)).order('started_at').order('id');if(agent)q=q.eq('agent_id',agent);return q})]);
  const g={month:{},prog:{},all:{},ptot:{},sum:{}};   // all, ptot, sum: everybody together by month, by program and in total. A person counts once there
  const row=(kind,key,agentId,label)=>{const k=key+'|'+agentId;return g[kind][k]||(g[kind][k]={key,label,agent:agentId,called:new Set(),won:new Set(),cred:new Set(),value:0})};
  const tot=(m,pc)=>[row('all',m,'*',monthName(m)),row('ptot',pc,'*',progName(pc)),row('sum','','*','')];
  for(const c of called){const pc=c.lead?.campaign_id||'';if(campId&&pc!==campId)continue;
    const m=monthKey(c.started_at);for(const r of [row('month',m,c.agent_id,monthName(m)),row('prog',pc,c.agent_id,progName(pc)),...tot(m,pc)])r.called.add(c.lead_id)}
  for(const w of wins){const pc=w.lead?.campaign_id||'',who=w.actor_id||'';if(campId&&pc!==campId)continue;
    if(!w.student&&!who)continue;
    const m=monthKey(w.created_at),t=tot(m,pc);if(who)t.forEach(r=>r.cred.add(w.lead_id));
    for(const r of [row('month',m,who,monthName(m)),row('prog',pc,who,progName(pc)),...t])if(!r.won.has(w.lead_id)){r.won.add(w.lead_id);r.value+=+w.lead?.value||0}}
  const fin=o=>Object.values(o).map(r=>({...r,called:r.called.size,won:r.won.size,cred:r.cred.size})),last=(a,b)=>!a.agent-!b.agent;   // people without a caller stand at the end
  return {month:fin(g.month).sort((a,b)=>b.key.localeCompare(a.key)||last(a,b)||b.won-a.won),prog:fin(g.prog).sort((a,b)=>a.label.localeCompare(b.label)||last(a,b)||b.won-a.won),all:fin(g.all).sort((a,b)=>b.key.localeCompare(a.key)),ptot:fin(g.ptot),sum:fin(g.sum)[0]};
}
/* Each month starts with a line for everybody together. Its % leaves out the people nobody had called */
function convTable(rows,first,all=[]){
  const tr=(r,sum)=>`<tr${sum?' style="font-weight:700"':''}><td>${esc(r.label)}</td><td><b>${sum?'Whole team':esc(convWho(r.agent))}</b></td><td class="r num">${r.called}</td><td class="r num">${r.won}</td><td class="r num">${r.called?pct((sum?r.cred:r.won)/r.called):'—'}</td><td class="r num">${r.value?inr(r.value):'—'}</td></tr>`;
  const months=new Set();
  return `<div class="tbl-wrap"><table><thead><tr><th>${first}</th><th>Caller</th><th class="r">Leads called</th><th class="r">Converted</th><th class="r">Conversion %</th><th class="r">Value</th></tr></thead><tbody>
  ${rows.map(r=>{const t=months.has(r.key)?null:all.find(x=>x.key===r.key);months.add(r.key);return (t?tr(t,1):'')+tr(r)}).join('')||'<tr><td colspan="6" class="muted">No calls or conversions in this range.</td></tr>'}</tbody></table></div>`}
// Conversions by program as a grid: one row per caller, one column per program (converted leads), then
// Grand total, Leads called and Conversion %, with a Grand Total row. Program columns use the short names.
function convPivot(cv){const prog=cv.prog;
  const progs=progSort([...new Set(prog.map(r=>r.label))]);
  const by={};for(const r of prog){const x=by[r.agent]||(by[r.agent]={agent:r.agent,won:{},called:0,value:0});x.won[r.label]=(x.won[r.label]||0)+r.won;x.called+=r.called;x.value+=r.value||0}
  const rows=Object.values(by).map(x=>({...x,name:convWho(x.agent),tot:progs.reduce((a,p)=>a+(x.won[p]||0),0)})).sort((a,b)=>!a.agent-!b.agent||a.name.localeCompare(b.name));
  const s=cv.sum||{won:0,called:0,cred:0,value:0};
  return {progs,rows,col:progs.map(p=>cv.ptot.reduce((a,r)=>a+(r.label===p?r.won:0),0)),all:s.won,called:s.called,cred:s.cred,value:s.value}}   // cred: the ones a caller brought in
function convPivotTable(cv){const P=convPivot(cv);if(!P.rows.length)return '<p class="muted small">No calls or conversions in this range.</p>';
  const th=P.progs.map(p=>`<th class="r" title="${esc(p)}">${esc(shortProg(p))}</th>`).join('');
  const pc=(w,c)=>c?pct(w/c):'—';
  return `<div class="tbl-wrap"><table class="conv-pivot"><thead><tr><th>Name</th>${th}<th class="r">Grand total</th><th class="r">Leads called</th><th class="r">Conversion %</th></tr></thead><tbody>
  ${P.rows.map(r=>`<tr><td><b>${esc(r.name)}</b></td>${P.progs.map(p=>`<td class="r num">${r.won[p]||0}</td>`).join('')}<td class="r num"><b>${r.tot}</b></td><td class="r num">${r.called}</td><td class="r num">${pc(r.tot,r.called)}</td></tr>`).join('')}
  <tr class="tot"><td><b>Grand total</b></td>${P.col.map(v=>`<td class="r num"><b>${v}</b></td>`).join('')}<td class="r num"><b>${P.all}</b></td><td class="r num"><b>${P.called}</b></td><td class="r num"><b>${pc(P.cred,P.called)}</b></td></tr></tbody></table></div>`}
function exportConv(){const c=S.repConv;if(!c)return;const P=convPivot(c),pc=(w,n)=>n?{v:w/n,fmt:'0%'}:'';
  const grid=[['Name',...P.progs.map(shortProg),'Grand Total','Leads called','Conversion %'],
    ...P.rows.map(r=>[r.name,...P.progs.map(p=>r.won[p]||0),r.tot,r.called,pc(r.tot,r.called)]),
    ['Grand Total',...P.col,P.all,P.called,pc(P.cred,P.called)]];
  const month=[['Month','Caller','Leads called','Converted','Conversion %','Value (₹)'],...c.month.map(r=>[r.label,convWho(r.agent),r.called,r.won,pc(r.won,r.called),r.value||0])];
  const whole=[['Month','Leads called','Converted','Conversion % (with a caller)','Value (₹)'],...c.all.map(r=>[r.label,r.called,r.won,pc(r.cred,r.called),r.value||0])];
  saveXLSX(`conversions-${toDateInput(S.rep.from)}-to-${toDateInput(S.rep.to)}.xlsx`,[{name:'By program',rows:grid,sl:false,total:P.rows.length>0},{name:'By month',rows:month},...(c.team?[{name:'Whole months',rows:whole}]:[])])}

/* REPORTS */
function callsQuery(){
  const r=S.rep;const inner=!!r.camp;
  let q=sb.from('calls').select(`*, lead:leads${inner?'!inner':''}(id,name,phone,campaign_id,source)`).gte('started_at',iso(r.from)).lt('started_at',iso(r.to+DAY));
  const agent=isMgr()?r.agent:S.me.id;if(agent)q=q.eq('agent_id',agent);if(r.camp)q=q.eq('lead.campaign_id',r.camp);
  return q.order('started_at',{ascending:false});
}
V.reports={mount(){const r=S.rep;
  const ranges=[['d0','Today'],['d1','Yesterday'],['d7','Last 7 days'],['m0','This month'],['m1','Last month'],['m3','Last 3 months'],['y0','This year']];
  const tabs=[['ov','Overview','chart'],['conv','Conversions & lost','flag'],['speed','Speed to lead','clock'],['work','Working time & transfers','team'],['log','Call log','phone'],['recv','Leads received','leads'],...(isMgr()?[['ads','Weekly ads counts','target']]:[])];const cur=S.repTab||'ov';
  return head('Reports','How the team is calling and converting, for any period.',`<button class="btn" data-act="repDl">${ic('down')}Download</button>`)+
  `<div class="card rep-filters"><div class="row" style="gap:6px">${ranges.map(([k,l])=>`<button class="chip-toggle" data-act="rRange" data-v="${k}" aria-pressed="${r.preset===k}">${l}</button>`).join('')}</div>
   <div class="row" style="margin-top:12px;gap:12px;align-items:flex-end"><label class="field" style="flex:0 1 160px"><span>From</span><input class="input" type="date" id="rFrom" value="${toDateInput(r.from)}"></label><label class="field" style="flex:0 1 160px"><span>To</span><input class="input" type="date" id="rTo" value="${toDateInput(r.to)}"></label>
   ${isMgr()?`<label class="field" style="flex:0 1 200px"><span>Caller</span><select class="input" id="rAgent">${agentOpts(r.agent,'Whole team',true)}</select></label>`:''}<label class="field" style="flex:1 1 220px"><span>Program</span><select class="input" id="rCamp">${campOpts(r.camp,'All programs')}</select></label></div></div>
  <div class="set-tabs" role="tablist" style="margin-top:16px">${tabs.map(([k,l,i])=>`<button role="tab" data-act="repTab" data-v="${k}" aria-selected="${cur===k}">${ic(i)}${l}</button>`).join('')}</div>
  <div id="vb">${loadingHTML}</div>`;
},async load(){
  const rv=S.rv;const r=S.rep;const from=r.from,to=r.to+DAY;
  const [st,cl,wc,cv]=await Promise.all([rpc('dashboard_stats',{p_from:iso(from),p_to:iso(to),p_agent:isMgr()?(r.agent||null):S.me.id,p_campaign:r.camp||null,p_tz:TZ}),R(callsQuery().limit(200)),workCalls(from,to,isMgr()?(r.agent||null):S.me.id),convData(from,to,isMgr()?(r.agent||null):S.me.id,r.camp||null)]);
  if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;S.repStats=st;const work=S.repWork=workDays(wc);S.repConv=cv;cv.team=isMgr()&&!r.agent;
  const t=st.totals||{};const ag=[...(isMgr()?(r.agent?S.team.filter(m=>m.id===r.agent):S.team.filter(m=>m.active||(left(m)&&(st.by_agent?.[m.id]?.n||st.by_agent?.[m.id]?.conv)))):[S.me]).map(m=>({name:m.name+(left(m)?' (left)':''),s:st.by_agent?.[m.id]||{}})),...(st.by_agent?.ai&&!r.agent?[{name:'AI agent',s:st.by_agent.ai}]:[])];
  const mx=Math.max(1,...ag.map(x=>x.s.n||0));const ranked=ag.slice().sort((a,b)=>(b.s.conv||0)-(a.s.conv||0)||(b.s.n||0)-(a.s.n||0));
  const drows=[...S.cfg.dispositions.map(d=>({label:d.name,v:st.outcomes?.[d.id]||0,color:d.connected?'var(--c-green)':'var(--c-orange)'})),{label:'Outcome not logged yet',v:st.outcomes?._none||0,color:'var(--s8)'}].filter(x=>x.v).sort((a,b)=>b.v-a.v);
  const per=`${fmtD(from)}${to-from>DAY?' – '+fmtD(to-DAY):''}`;
  vb.innerHTML=`<div class="set-body rep-body" data-cur="${S.repTab||'ov'}" style="display:flex;flex-direction:column;gap:16px">
  <div data-tab="ov"><p class="small muted" style="margin:0 0 10px">${esc(per)}${r.agent?' · '+esc(nameOf(r.agent)):''}${r.camp?' · '+esc(camp(r.camp)?.name||''):''}</p><div class="kpis" style="margin:0">
    <div class="kpi"><div class="lbl">Calls</div><div class="val">${t.n||0}</div><div class="sub">${t.auto||0} phone app · ${t.ai||0} AI</div></div>
    <div class="kpi"><div class="lbl">Connected</div><div class="val">${t.conn||0}</div><div class="sub">${pct(t.n?t.conn/t.n:0)} of calls</div></div>
    <div class="kpi"><div class="lbl">Talk time</div><div class="val">${dur(t.talk).replace(/ \d+s$/,'')}</div><div class="sub">avg ${dur(t.conn?t.talk/t.conn:0)} a call</div></div>
    <div class="kpi"><div class="lbl">Interested</div><div class="val">${t.intr||0}</div><div class="sub">${t.conn?pct(t.intr/t.conn):'0%'} of connected</div></div>
    <div class="kpi" style="--k:var(--call)"><div class="lbl">Converted</div><div class="val" style="color:var(--call)">${t.conv||0}</div><div class="sub">people joined</div></div>
    <div class="kpi"><div class="lbl">Recorded</div><div class="val">${t.recorded||0}</div><div class="sub">calls with audio</div></div></div></div>
  <div data-tab="ov"><div class="dash-grid"><div class="card"><h2>${to-from<=DAY?'Calls by hour':'Calls per day'}</h2>${barChart(buckets(st,from,to))}</div><div class="card"><h2>Call outcomes</h2>${drows.length?hbars(drows):'<p class="muted small">No calls in this period.</p>'}</div></div></div>
  <div class="card" data-tab="ov"><h2>Caller leaderboard</h2><p class="small muted" style="margin-top:-6px">Ranked by conversions, then calls.</p><div class="tbl-wrap"><table><thead><tr><th style="width:36px">#</th><th>Caller</th><th style="min-width:180px">Calls</th><th class="r">Connected</th><th class="r hide-sm">Talk time</th><th class="r hide-sm hide-md">Avg call</th><th class="r">Interested</th><th class="r">Converted</th><th class="r hide-sm hide-md">Follow-ups</th></tr></thead><tbody>
  ${ranked.map(({name,s},i)=>`<tr><td class="num">${i+1}</td><td><div class="lead-cell">${avatar(name,'sm')}<b>${esc(name)}</b></div></td><td><div class="tgt"><div class="tgt-bar"><i style="width:${Math.round((s.n||0)/mx*100)}%;background:var(--accent)"></i></div><span class="num small">${s.n||0}</span></div></td><td class="r num">${s.conn||0} <span class="small muted">${pct(s.n?s.conn/s.n:0)}</span></td><td class="r num hide-sm">${dur(s.talk)}</td><td class="r num hide-sm hide-md">${dur(s.conn?s.talk/s.conn:0)}</td><td class="r num">${s.intr||0}</td><td class="r num"><b style="color:${s.conv?'var(--call)':'inherit'}">${s.conv||0}</b></td><td class="r num hide-sm hide-md">${s.fus||0}</td></tr>`).join('')||'<tr><td colspan="9" class="muted">No callers.</td></tr>'}</tbody></table></div></div>
  <div class="card" data-tab="conv"><h2>Conversions by month</h2><p class="small muted">A conversion is a person who joined: a lead moved to Converted (by a call outcome such as Converted / Sale, or by hand), credited to the person who moved it. People from the admissions list count in the month their training started; the ones nobody had called stand under Direct admission. Old converted does not count. Conversion % = converted leads ÷ different leads that person called. Value is the leads' deal value.</p>${convTable(cv.month,'Month',cv.team?cv.all:[])}</div>
  <div class="card" data-tab="conv"><h2>Conversions by program</h2><p class="small muted">Converted leads per caller and program (program is the lead's campaign). Leads called and Conversion % are over all programs. In the Grand total every person counts once, also when two callers spoke to them.</p>${convPivotTable(cv)}</div>
  <div class="card" data-tab="conv" id="rLost"><h2>Lost reasons</h2><p class="small muted">Loading…</p></div>
  <div class="card" data-tab="speed" id="rSpeed"><h2>Speed to lead</h2><p class="small muted">Loading…</p></div>
  <div data-tab="recv" id="rRecv"><div class="card"><h2>Leads received</h2><p class="small muted">Loading…</p></div></div>
  ${isMgr()?'<div data-tab="ads" id="rAds"><div class="card"><h2>Weekly ads counts</h2><p class="small muted">Loading…</p></div></div>':''}
  <div class="card" data-tab="work"><h2>Working time</h2><p class="small muted">Per caller per day, from their phone-app and logged calls (all campaigns). Idle time is the time between the end of one call and the start of the next; a gap of 15 minutes or more counts as a break.</p><div class="tbl-wrap"><table><thead><tr><th>Date</th><th>Caller</th><th class="r">First call</th><th class="r">Last call ended</th><th class="r">Calls</th><th class="r">Talk time</th><th class="r">Idle time</th><th class="r">Idle %</th><th class="r hide-sm">Longest gap</th><th class="r hide-sm">Breaks</th></tr></thead><tbody>
  ${work.slice(0,150).map(d=>`<tr><td class="small">${esc(fmtD(d.day))}</td><td><b>${esc(nameOf(d.agent))}</b></td><td class="r num">${esc(fmtTm(d.first))}</td><td class="r num">${esc(fmtTm(d.last))}</td><td class="r num">${d.calls}</td><td class="r num">${dur(d.talk)}</td><td class="r num">${dur(d.idle)}</td><td class="r num">${pct(d.span?d.idle/d.span:0)}</td><td class="r num hide-sm">${dur(d.longest)}</td><td class="r num hide-sm">${d.breaks}</td></tr>`).join('')||'<tr><td colspan="10" class="muted">No calls in this range.</td></tr>'}</tbody></table></div>${work.length>150?'<p class="small muted">Showing the latest 150 rows. Download the Working time CSV for all of them.</p>':''}</div>
  ${isMgr()?'<div class="card" data-tab="work" id="rTransfers"><h2>Lead transfers</h2><p class="small muted">Loading…</p></div>':''}
  <div class="card" data-tab="log"><h2>Calls day by day, by executive</h2><p class="small muted" style="margin-top:-6px">Calls each person made each day, from the phone app and calls logged by hand, all programs. AI calls are not included.</p>${callDayTable(work)}</div>
  <div class="card" data-tab="log"><h2>Call duration day by day, by executive</h2><p class="small muted" style="margin-top:-6px">Total talk time of those calls, in hours and minutes. The download gives it as h:mm so the totals add up in Excel.</p>${callDayTable(work,'talk')}</div>
  <div class="card" data-tab="log"><h2>Call outcomes</h2><div class="tbl-wrap"><table><thead><tr><th>Outcome</th><th class="r">Calls</th><th class="r">Share</th></tr></thead><tbody>${[...S.cfg.dispositions,{id:'_none',name:'Outcome not logged yet'}].map(d=>{const n=st.outcomes?.[d.id]||0;return `<tr><td>${esc(d.name)}</td><td class="r num">${n}</td><td class="r num">${t.n?pct(n/t.n):'0%'}</td></tr>`}).join('')}</tbody></table></div></div>
  <div class="card" data-tab="log"><h2>Call log</h2><div class="tbl-wrap"><table><thead><tr><th>When</th><th>Lead</th><th class="hide-sm">Caller</th><th>Outcome</th><th class="r">Duration</th><th class="hide-sm">Recording</th></tr></thead><tbody>${cl.data.map(c=>`<tr class="click" data-act="lead" data-id="${c.lead_id}"><td class="small">${esc(fmtDT(c.started_at))}<div>${srcBadge(c.source)}</div></td><td><b>${esc(c.lead?.name||'')}</b><div class="lead-phone">${esc(c.lead?.phone||'')}</div></td><td class="hide-sm">${esc(callerOf(c))}</td><td class="small">${esc(dispo(c.outcome)?.name||(c.outcome?c.outcome:'Not logged'))}${c.note?`<div class="muted">${esc(c.note.slice(0,70))}</div>`:''}</td><td class="r num">${dur(c.duration)}</td><td class="hide-sm small">${c.recording_path||c.recording_url?'Yes':'<span class="muted">—</span>'}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">No calls in this range.</td></tr>'}</tbody></table></div>${cl.data.length>=200?'<p class="small muted">Showing the latest 200 calls. Download the CSV for all of them.</p>':''}</div></div>`;
  loadSpeed(from,to,isMgr()?(r.agent||null):S.me.id).catch(e=>{const b=$('#rSpeed');if(b)b.innerHTML='<h2>Speed to lead</h2><p class="small muted">'+(/speed_to_lead|function/i.test(e.message)?'Run supabase/conversion.sql in Supabase to see this report.':esc(e.message))+'</p>'});
  loadLost(from,to,isMgr()?(r.agent||null):S.me.id,r.camp||null).catch(e=>{const b=$('#rLost');if(b)b.innerHTML='<h2>Lost reasons</h2><p class="small muted">'+(/lost_reasons|function/i.test(e.message)?'Run supabase/sales-tools.sql in Supabase to see this report.':esc(e.message))+'</p>'});
  if(isMgr())loadTransfers(from,to).catch(e=>{const b=$('#rTransfers');if(b)b.innerHTML='<h2>Lead transfers</h2><p class="small muted">'+esc(e.message)+'</p>'});
  if((S.repTab||'ov')==='recv')V.reports.recv();
  if((S.repTab||'ov')==='ads'&&isMgr())V.reports.ads();
},recv(){loadRecv().catch(e=>{const b=$('#rRecv');if(b)b.innerHTML='<div class="card"><h2>Leads received</h2><p class="small muted">'+esc(e.message)+'</p></div>'})},
ads(){loadAds().catch(e=>{const b=$('#rAds');if(b)b.innerHTML='<div class="card"><h2>Weekly ads counts</h2><p class="small muted">'+(/ads_week_counts|function/i.test(e.message)?'Run supabase/dnd-and-web-counts.sql in Supabase to see this report.':esc(e.message))+'</p></div>'})}};
/* Weekly ads counts (asked for by the ads team, 25 Dec 2026): leads that came in during one Monday–Sunday week, per Meta
   form and per WhatsApp program, and where they stand now. Counts only, so they can be passed on (supabase/dnd-and-web-counts.sql). */
const wkStart=t=>{const d=sod(t);return d-((new Date(d).getDay()+6)%7)*DAY};
const adsWk=()=>S.adsWk??wkStart(now())-7*DAY;
const wkLabel=a=>{const A=new Date(a),B=new Date(a+6*DAY),m=x=>x.toLocaleDateString('en-IN',{month:'short'});return `Mon ${A.getDate()} ${m(A)} – Sun ${B.getDate()} ${m(B)} ${B.getFullYear()}`};
const ADS_COLS=['n','contacted','qualified','paid','lost'];
const sumAds=a=>a.reduce((t,x)=>{for(const k of [...ADS_COLS,'repeat'])t[k]+=x[k]||0;return t},{n:0,repeat:0,contacted:0,qualified:0,paid:0,lost:0});
async function loadAds(){
  const from=adsWk(),to=from+7*DAY;
  const d=await rpc('ads_week_counts',{p_from:iso(from),p_to:iso(to)});const b=$('#rAds');if(!b||from!==adsWk())return;
  const rows=d?.rows||[],F=rows.filter(x=>x.kind==='form'),W=rows.filter(x=>x.kind==='wa').map(x=>({...x,name:shortProg(x.name)})),
    G=['YouTube','Google Search','No ad details'].map(n=>rows.find(x=>x.kind==='web'&&x.name===n)).filter(Boolean),
    O=sumAds(rows.filter(x=>x.kind==='other')),all=sumAds([...F,...W,...G]);
  const tbl=(title,first,list)=>`<div class="card"><h2>${title}</h2>${list.length?`<div class="tbl-wrap"><table style="table-layout:fixed"><colgroup><col style="width:34%"><col span="5"></colgroup><thead><tr><th>${first}</th><th class="r">New leads</th><th class="r">Contacted</th><th class="r">Qualified</th><th class="r">Paid</th><th class="r">Lost</th></tr></thead><tbody>
    ${list.map(x=>`<tr><td><b>${esc(x.name)}</b></td>${ADS_COLS.map(k=>`<td class="r num">${x[k]||'<span class="muted">0</span>'}</td>`).join('')}</tr>`).join('')}
    ${list.length>1?`<tr class="tot"><td><b>Total</b></td>${ADS_COLS.map(k=>`<td class="r num"><b>${sumAds(list)[k]}</b></td>`).join('')}</tr>`:''}</tbody></table></div>`:'<p class="muted small">None this week.</p>'}</div>`;
  S.adsText=adsText(from,d?.at,F,W,G,all);
  b.innerHTML=`<div style="display:flex;flex-direction:column;gap:16px">
  <div class="card"><div class="row" style="justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
    <div><h2 style="margin:0">${esc(wkLabel(from))}</h2><p class="small muted" style="margin:4px 0 0">As of ${esc(fmtDT(d?.at||now()))}. This tab has its own week; the dates, caller and program above don't apply.</p></div>
    <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="adsWk" data-v="-1">Previous week</button><button class="btn sm" data-act="adsWk" data-v="1"${to>now()?' disabled':''}>Next week</button><button class="btn sm primary" data-act="adsCopy">${ic('copy')}Copy for the ads team</button></div></div>
    <p class="small muted" style="margin:12px 0 0">New leads: everyone who enquired that week, including ${all.repeat} who had enquired before. The other columns show where those leads stand now. Contacted: spoken to on an answered call. Qualified: an answered call confirmed the dates and the fee, or they paid. Paid: converted. Lost: marked lost. People who had joined a training before (Old converted) count only as new leads.</p></div>
  ${tbl('Meta lead forms','Form',F)}
  ${tbl('WhatsApp, by program','Program',W)}
  ${tbl('Website enquiry form','Ad',G)}
  ${O.n?`<p class="small muted" style="margin:0">Not included: ${O.n} lead${O.n===1?'':'s'} from other sources that week (phone calls, other website enquiries, walk-ins, newspaper).</p>`:''}</div>`}
function adsText(from,at,F,W,G,all){
  const line=x=>`${x.name}: ${ADS_COLS.map(k=>x[k]||0).join(' / ')}`;
  const sec=(t,l)=>l.length?[t,...l.map(line),...(l.length>1?[line({...sumAds(l),name:'Total'})]:[])].join('\n'):'';
  return [`Dialpro weekly counts, ${wkLabel(from)} (as of ${fmtDT(at||now())})`,'New leads / Contacted / Qualified / Paid / Lost',
    sec('Meta lead forms',F),sec('WhatsApp, by program',W),sec('Website enquiry form',G),
    `New leads: everyone who enquired that week, including ${all.repeat} who had enquired before. The other numbers show where those leads stand now. Counts only.`]
    .filter(Boolean).join('\n\n')}
/* Leads received: every lead that came in during the period (new, or an older lead who enquired again), by executive.
   Counts leads, not calls, so it answers "how many Chennai leads came in since the 8th and what happened to them". */
const recvKey=()=>{const r=S.rep;return [r.from,r.to,isMgr()?(r.agent||''):S.me.id,r.camp||''].join('|')};
async function recvData(){
  const r=S.rep,key=recvKey();if(S.repRecv?.key===key)return S.repRecv;
  const from=r.from,to=r.to+DAY,a=iso(from),b=iso(to),agent=isMgr()?(r.agent||null):S.me.id;
  const rows=await allRows(()=>{let q=sb.from('leads').select('id,name,phone,city,state,language,source,source_detail,utm_source:extra->>utm_source,utm_campaign:extra->>utm_campaign,assigned_to,campaign_id,stage,tags,priority,call_count,last_call_at,last_outcome,next_follow_up_at,lost_reason,created_at,last_enquiry_at')
    .not('contact_only','is',true).or(`and(created_at.gte.${a},created_at.lt.${b}),and(last_enquiry_at.gte.${a},last_enquiry_at.lt.${b})`).order('created_at').order('id');
    if(agent)q=q.eq('assigned_to',agent);if(r.camp)q=q.eq('campaign_id',r.camp);return q});
  const pay=id=>id==='negotiation'||/pay/i.test(stage(id)?.name||'');
  const list=rows.map(l=>{const c=+new Date(l.created_at),isNew=c>=from&&c<to;
    const old=isOld(l),won=l.stage==='won'&&!old,lost=l.stage==='lost',shut=won||old||lost,intr=!shut&&(l.stage==='interested'||pay(l.stage));
    return {...l,isNew,recv:isNew?l.created_at:l.last_enquiry_at,who:nameOf(l.assigned_to),won,old,lost,intr,
      uncalled:!(l.call_count>0)&&!shut,follow:!shut&&!intr,hot:l.priority==='hot'}})
    .sort((x,y)=>x.who.localeCompare(y.who)||new Date(x.recv)-new Date(y.recv));
  const tally=(keyOf)=>{const m=new Map();for(const l of list){const k=keyOf(l);const t=m.get(k)||{k,n:0,uncalled:0,follow:0,intr:0,won:0,old:0,lost:0,hot:0};
    t.n++;if(l.uncalled)t.uncalled++;if(l.follow)t.follow++;if(l.intr)t.intr++;if(l.won)t.won++;if(l.old)t.old++;if(l.lost)t.lost++;if(l.hot)t.hot++;m.set(k,t)}
    return [...m.values()].sort((x,y)=>y.n-x.n||String(x.k).localeCompare(String(y.k)))};
  const tot=tally(()=>'all')[0]||{n:0,uncalled:0,follow:0,intr:0,won:0,old:0,lost:0,hot:0};
  S.repRecv={key,from,to,list,tot,news:list.filter(l=>l.isNew).length,byWho:tally(l=>l.who),bySrc:tally(l=>srcLabel(l)||'Not set'),
    byProg:tally(l=>camp(l.campaign_id)?.name||'No program'),byDay:tally(l=>toDateInput(l.recv))};
  return S.repRecv}
// Leads received day by day, by program: rows = days, columns = programs (short names), Grand total row and column.
function recvDayGrid(list){
  const progs=progSort([...new Set(list.map(l=>camp(l.campaign_id)?.name||'No program'))]),days=[...new Set(list.map(l=>toDateInput(l.recv)))].sort();
  const m={};for(const l of list){const k=toDateInput(l.recv)+'|'+(camp(l.campaign_id)?.name||'No program');m[k]=(m[k]||0)+1}
  const rows=days.map(d=>{const v=progs.map(p=>m[d+'|'+p]||0);return {day:d,v,tot:v.reduce((a,b)=>a+b,0)}});
  const col=progs.map((p,i)=>rows.reduce((a,r)=>a+r.v[i],0));
  return {progs,rows,col,all:col.reduce((a,b)=>a+b,0)}}
function recvDayTable(list){const G=recvDayGrid(list);if(!G.rows.length)return '<p class="muted small">No leads came in during these dates.</p>';
  return `<div class="tbl-wrap"><table class="conv-pivot"><thead><tr><th>Date</th>${G.progs.map(p=>`<th class="r" title="${esc(p)}">${esc(shortProg(p))}</th>`).join('')}<th class="r">Grand total</th></tr></thead><tbody>
  ${G.rows.map(r=>`<tr><td><b>${esc(fmtD(new Date(r.day+'T00:00').getTime()))}</b></td>${r.v.map(x=>`<td class="r num">${x||'<span class="muted">0</span>'}</td>`).join('')}<td class="r num"><b>${r.tot}</b></td></tr>`).join('')}
  <tr class="tot"><td><b>Grand total</b></td>${G.col.map(x=>`<td class="r num"><b>${x}</b></td>`).join('')}<td class="r num"><b>${G.all}</b></td></tr></tbody></table></div>`}
async function loadRecv(){
  const d=await recvData();const b=$('#rRecv');if(!b||d.key!==recvKey())return;const r=S.rep,t=d.tot;
  const per=`${fmtD(d.from)}${d.to-d.from>DAY?' – '+fmtD(d.to-DAY):''}`;
  const cr=x=>x.n?pct(x.won/x.n):'0%',oc=t.old>0;   // oc: the column for Old converted, only when there are any
  const row=(lab,x,bold)=>`<tr${bold?' style="font-weight:700"':''}><td>${bold?lab:`<b>${esc(lab)}</b>`}</td><td class="r num">${x.n}</td><td class="r num">${x.n-x.uncalled}</td><td class="r num ${x.uncalled?'prio-hot':''}">${x.uncalled}</td><td class="r num hide-sm">${x.follow}</td><td class="r num hide-sm">${x.intr}</td><td class="r num"><b style="color:${x.won?'var(--call)':'inherit'}">${x.won}</b></td>${oc?`<td class="r num">${x.old}</td>`:''}<td class="r num">${x.lost}</td><td class="r num hide-sm hide-md">${x.hot}</td><td class="r num">${cr(x)}</td></tr>`;
  const thead=first=>`<thead><tr><th>${first}</th><th class="r">Leads</th><th class="r">Called or spoken to</th><th class="r">Not called yet</th><th class="r hide-sm">Following up</th><th class="r hide-sm">Interested / payment pending</th><th class="r">Converted</th>${oc?'<th class="r">Old converted</th>':''}<th class="r">Lost</th><th class="r hide-sm hide-md">Hot</th><th class="r">Conversion</th></tr></thead>`;
  const small=(title,rows,first)=>`<div class="card"><h2>${title}</h2><div class="tbl-wrap"><table><thead><tr><th>${first}</th><th class="r">Leads</th><th class="r">Not called yet</th><th class="r">Converted</th><th class="r">Lost</th></tr></thead><tbody>
    ${rows.map(x=>`<tr><td>${esc(first==='Day'?fmtD(new Date(x.k+'T00:00').getTime()):x.k)}</td><td class="r num">${x.n}</td><td class="r num ${x.uncalled?'prio-hot':''}">${x.uncalled}</td><td class="r num">${x.won}</td><td class="r num">${x.lost}</td></tr>`).join('')}</tbody></table></div></div>`;
  const waiting=d.list.filter(l=>l.uncalled).sort((x,y)=>new Date(x.recv)-new Date(y.recv));
  const days=d.byDay.slice().sort((x,y)=>x.k.localeCompare(y.k));
  b.innerHTML=`<div style="display:flex;flex-direction:column;gap:16px">
  <p class="small muted" style="margin:0">${esc(per)}${r.agent&&isMgr()?' · '+esc(nameOf(r.agent)):''}${r.camp?' · '+esc(camp(r.camp)?.name||''):' · all programs'} · leads that came in during these dates: new enquiries, and older leads who enquired again. Download gives the full list, grouped by executive.</p>
  <div class="kpis" style="margin:0">
    <div class="kpi"><div class="lbl">Leads received</div><div class="val">${t.n}</div><div class="sub">${d.news} new · ${t.n-d.news} enquired again</div></div>
    <div class="kpi"><div class="lbl">Called or spoken to</div><div class="val">${t.n-t.uncalled}</div><div class="sub">${t.n?pct((t.n-t.uncalled)/t.n):'0%'} of leads</div></div>
    <div class="kpi"><div class="lbl">Not called yet</div><div class="val" style="color:${t.uncalled?'var(--hot,#c0392b)':'inherit'}">${t.uncalled}</div><div class="sub">still open, no call logged</div></div>
    <div class="kpi"><div class="lbl">Interested / payment pending</div><div class="val">${t.intr}</div><div class="sub">${t.follow} still following up</div></div>
    <div class="kpi" style="--k:var(--call)"><div class="lbl">Converted</div><div class="val" style="color:var(--call)">${t.won}</div><div class="sub">${cr(t)} of leads received${oc?` · ${t.old} more had joined before`:''}</div></div>
    <div class="kpi"><div class="lbl">Lost</div><div class="val">${t.lost}</div><div class="sub">${t.n?pct(t.lost/t.n):'0%'} of leads received</div></div></div>
  <div class="card"><h2>By executive</h2><p class="small muted" style="margin-top:-6px">Who each lead is assigned to now. Following up, Interested / payment pending, Converted${oc?', Old converted (joined a training before)':''} and Lost add up to Leads. Not called yet = still open with no call logged (someone who rang in and paid counts as spoken to).</p>
    <div class="tbl-wrap"><table>${thead('Executive')}<tbody>${d.byWho.map(x=>row(x.k,x)).join('')||`<tr><td colspan="${oc?11:10}" class="muted">No leads came in during these dates.</td></tr>`}${d.byWho.length>1?row('Total',t,true):''}</tbody></table></div></div>
  ${waiting.length?`<div class="card"><h2>Not called yet (${waiting.length})</h2><p class="small muted" style="margin-top:-6px">Oldest first. Tap a lead to open it.</p><div class="tbl-wrap"><table><thead><tr><th>Received</th><th>Lead</th><th>Executive</th><th class="hide-sm">Program</th><th class="hide-sm">Source</th></tr></thead><tbody>
    ${waiting.slice(0,100).map(l=>`<tr class="click" data-act="lead" data-id="${l.id}"><td class="small">${esc(fmtDT(l.recv))}</td><td><b>${esc(l.name||'')}</b><div class="lead-phone">${esc(l.phone||'')}</div></td><td>${esc(l.who)}</td><td class="hide-sm small">${esc(camp(l.campaign_id)?.name||'No program')}</td><td class="hide-sm small">${esc(srcLabel(l))}</td></tr>`).join('')}</tbody></table></div></div>`:''}
  <div class="dash-grid">${small('By source',d.bySrc,'Source')}${r.camp?small('By day',days,'Day'):small('By program',d.byProg,'Program')}</div>
  ${r.camp?'':`<div class="card"><h2>Day by day, by program</h2><p class="small muted" style="margin-top:-6px">Leads received each day for each program: new enquiries and older leads who enquired again.</p>${recvDayTable(d.list)}</div>`}</div>`}
async function exportRecv(kind){
  const d=await recvData(),dp=id=>S.cfg.dispositions.find(x=>x.id===id)?.name||id||'';
  const nm=`leads-received-${toDateInput(d.from)}-to-${toDateInput(d.to-DAY)}${S.rep.camp?'-'+(camp(S.rep.camp)?.name||'').replace(/[^\w]+/g,'-'):''}`;
  if(kind==='day'){const G=recvDayGrid(d.list),dt=k=>{const [y,m,dd]=k.split('-').map(Number);return {v:new Date(Date.UTC(y,m-1,dd)),fmt:'dd-mm-yyyy'}};
    return saveXLSX(nm+'-day-by-program.xlsx',[{name:'Day by program',sl:false,total:G.rows.length>0,rows:[['Date',...G.progs.map(shortProg),'Grand Total'],
      ...G.rows.map(r=>[dt(r.day),...r.v,r.tot]),['Grand Total',...G.col,G.all]]}])}
  if(kind==='sum')return saveCSV(nm+'-by-executive.csv',[['Executive','Leads received','Called or spoken to','Not called yet','Following up','Interested / payment pending','Converted','Old converted','Lost','Hot','Conversion %'],
    ...[...d.byWho,{...d.tot,k:'Total'}].map(x=>[x.k,x.n,x.n-x.uncalled,x.uncalled,x.follow,x.intr,x.won,x.old,x.lost,x.hot,x.n?Math.round(x.won/x.n*100):0])]);
  saveCSV(nm+'.csv',[['Executive','Received','New or repeat','Name','Phone','City','State','Language','Source','Ad source (utm_source)','Ad campaign (utm_campaign)','Program','Stage','Priority','Calls so far','Last call','Last call result','Next follow-up','Lost reason'],
    ...d.list.map(l=>[l.who,fmtDT(l.recv),l.isNew?'New':'Enquired again',l.name||'',l.phone||'',l.city||'',l.state||'',l.language||'',srcLabel(l),l.utm_source||'',l.utm_campaign||'',camp(l.campaign_id)?.name||'',stage(stId(l))?.name||l.stage||'',
      l.priority||'',l.call_count||0,fmtDT(l.last_call_at),l.call_count>0?dp(l.last_outcome):(l.uncalled?'Not called yet':'No call logged'),fmtDT(l.next_follow_up_at),l.lost_reason||''])])}
async function loadSpeed(from,to,agent){
  const rows=await rpc('speed_to_lead',{p_from:iso(from),p_to:iso(to),p_agent:agent});const b=$('#rSpeed');if(!b)return;
  const mins=m=>m==null?'—':m<60?Math.round(m)+' min':m<1440?(m/60).toFixed(1)+' h':(m/1440).toFixed(1)+' days';
  const tot=rows.reduce((a,x)=>({leads:a.leads+x.leads,w15:a.w15+x.within_15,u1:a.u1+x.uncalled_1h}),{leads:0,w15:0,u1:0});
  b.innerHTML=`<h2>Speed to lead</h2><p class="small muted">New enquiries (forms, ads, WhatsApp) that came in during this period, and how fast the first call was made. Leads called within 15 minutes convert far better. Goal: 80% within 15 minutes, none waiting over an hour.</p>
  ${tot.u1?`<div class="banner" style="margin:8px 0"><b>${tot.u1} new ${tot.u1===1?'lead has':'leads have'} waited over an hour without a call.</b><span>Open Calling mode → New leads, never called → Hot leads first.</span></div>`:''}
  <div class="tbl-wrap"><table><thead><tr><th>Caller</th><th class="r">New leads</th><th class="r">Called</th><th class="r">Median time to first call</th><th class="r">Within 15 min</th><th class="r">Within 1 hour</th><th class="r">Not called yet</th></tr></thead><tbody>
  ${rows.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td class="r num">${x.leads}</td><td class="r num">${x.called}</td><td class="r num">${mins(x.median_min)}</td><td class="r num">${pct(x.leads?x.within_15/x.leads:0)}</td><td class="r num">${pct(x.leads?x.within_60/x.leads:0)}</td><td class="r num ${x.uncalled_1h?'prio-hot':''}">${x.uncalled}${x.uncalled_1h?` (${x.uncalled_1h} over 1 h)`:''}</td></tr>`).join('')||'<tr><td colspan="7" class="muted">No new enquiries in this period.</td></tr>'}</tbody></table></div>
  ${tot.leads?`<p class="small muted" style="margin-top:6px">Team: ${pct(tot.w15/tot.leads)} of ${tot.leads} new leads called within 15 minutes.</p>`:''}`;
}
async function loadLost(from,to,agent,campId){
  const d=await rpc('lost_reasons',{p_from:iso(from),p_to:iso(to),p_agent:agent,p_campaign:campId&&campId!=='_none'?campId:null});const b=$('#rLost');if(!b)return;
  const colors=['var(--s7)','var(--warn)','var(--s5)','var(--s4)','var(--s6)','var(--s8)','var(--s2)','var(--s1)'];
  const top=(rows,key)=>{const g={};for(const x of rows){const k=x[key]||'';(g[k]=g[k]||{n:0,r:[]}).n+=x.n;g[k].r.push(x)}return Object.entries(g).sort((a,b)=>b[1].n-a[1].n).map(([k,v])=>({k,n:v.n,r:v.r.sort((a,b)=>b.n-a.n)}))};
  const tbl=(rows,key,lbl,name)=>`<div class="tbl-wrap"><table><thead><tr><th>${lbl}</th><th class="r">Lost</th><th>Main reasons</th></tr></thead><tbody>${top(rows,key).map(g=>`<tr><td><b>${esc(name(g.k))}</b></td><td class="r num">${g.n}</td><td class="small">${g.r.slice(0,3).map(x=>`${esc(x.reason)} (${x.n})`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`;
  b.innerHTML=`<h2>Lost reasons</h2><p class="small muted">Leads marked Lost in this period and why. If one reason leads (fees, venue, dates), fix that in the offer or the script.</p>
  ${d.total?`<div class="grid2" style="align-items:start"><div>${hbars(d.reasons.map((x,i)=>({label:x.reason,v:x.n,color:colors[i%colors.length]})))}<p class="small muted">${d.total} leads lost</p></div>
  <div>${tbl(d.by_campaign,'campaign','Program',k=>camp(k)?.name||'No program')}</div></div>${isMgr()&&!agent?`<h3 style="margin-top:14px">By caller</h3>${tbl(d.by_agent,'agent','Caller',k=>k?nameOf(k):'Unassigned')}`:''}`:'<p class="muted small">No leads were lost in this period.</p>'}`;
}
async function loadTransfers(from,to){
  const {data,error}=await sb.from('activities').select('created_at,actor_id,data,lead:leads(name,phone)').eq('kind','assign').eq('data->>transfer','true')
    .gte('created_at',iso(from)).lt('created_at',iso(to)).order('created_at',{ascending:false}).limit(500);
  const b=$('#rTransfers');if(!b)return;if(error)throw error;S.repTransfers=data;
  b.innerHTML=`<div class="row"><h2 style="margin:0">Lead transfers</h2><span class="spacer"></span>${data.length?`<button class="btn sm" data-act="expTransfers">${ic('down')}CSV</button>`:''}</div>
  <p class="small muted">Leads one person passed to another (Transfer to a colleague), with the reason.</p>
  <div class="tbl-wrap"><table><thead><tr><th>When</th><th>Lead</th><th>From</th><th>To</th><th class="hide-sm">By</th><th>Reason</th></tr></thead><tbody>
  ${data.map(a=>`<tr><td class="small">${esc(fmtDT(a.created_at))}</td><td><b>${esc(a.lead?.name||'')}</b><div class="lead-phone">${esc(a.lead?.phone||'')}</div></td><td>${esc(nameOf(a.data.from))}</td><td>${esc(nameOf(a.data.to))}</td><td class="hide-sm">${esc(nameOf(a.actor_id))}</td><td class="small">${esc(a.data.note||'')}</td></tr>`).join('')||'<tr><td colspan="6" class="muted">No transfers in this range.</td></tr>'}</tbody></table></div>`;
}

/* MSME application form: a link the candidate fills in and prints (web/forms/msme-application.html) */
const sfRel=()=>document.querySelector('input[name=sfRel]:checked')?.value||'child';
const formLink=(l,child)=>{const base=location.origin+location.pathname.replace(/[^/]*$/,'');const q=new URLSearchParams();if(l.name)q.set('n',l.name);if(child){q.set('c',child);q.set('r',sfRel())}if(l.phone)q.set('p',l.phone);const co=courseOf(camp(l.campaign_id));if(co)q.set('k',co);return base+'forms/'+(formKind(l)==='gjsci'?'gjsci':'msme')+'-application.html?'+q}
function sfUpdate(){const l=S.lead,b=$('#sfMsg');if(!l||!b)return;const c=($('#sfChild')?.value||'').trim();const rl=$('#sfRel');if(rl)rl.hidden=!c;const url=formLink(l,c),msg=formMsg(l,url,c);
  b.textContent=msg;$('#sfWa').href=waLink(l.phone,msg);$('#sfOpen').href=url}
const formKind=l=>cDet(camp(l.campaign_id)).form||'';
const formName=l=>formKind(l)==='gjsci'?'GJSCI':'MSME';
const formMsg=(l,url,child)=>`Hello${firstName(l.name)&&' '+firstName(l.name)}, here is the ${formName(l)} application form for the ${courseOf(camp(l.campaign_id))||'Gold Appraisal'} course${child?` for ${child}`:''}. Please fill it on your phone, tap "Print / Save as PDF", sign the printed ${formKind(l)==='gjsci'?'pages':'form'} and bring ${formKind(l)==='gjsci'?'them':'it'} on the first day of class with your photo, Aadhaar xerox and qualification certificate xerox:\n${url}`;

/* Certificate specimen: the course's sample certificate (Campaigns → Edit), sent as a link on WhatsApp */
const certLinks=l=>{const base=location.origin+location.pathname.replace(/[^/]*$/,'');return String(cDet(camp(l.campaign_id)).specimen||'').split(/[\s,]+/).filter(Boolean).map(x=>/^https?:\/\//.test(x)?x:base+x.replace(/^\/+/,''))};
const certMsg=l=>{const d=cDet(camp(l.campaign_id)),co=d.course||camp(l.campaign_id)?.name||'our';return `Hello${firstName(l.name)&&' '+firstName(l.name)}, here is a specimen (sample) of the certificate you receive after completing the ${co} course${d.cert?`, issued by ${d.cert}`:''}:\n${certLinks(l).join('\n')}`};

/* TEAM CHAT: messages between telecallers, managers and admins */
S.tc={ch:'team',inbox:[],share:null};
const tcDm=uid=>'dm:'+[S.me.id,uid].sort().join(':');
const tcName=ch=>ch==='team'?'Everyone':nameOf(ch.split(':').slice(1).find(x=>x!==S.me.id));
async function tcBadge(){try{const n=await rpc('team_unread',{});if(n!==S.tcUnread){S.tcUnread=n||0;renderNav()}}catch(e){}}
function tcLive(ev){const m=ev&&ev.new;if(S.view==='chat'){if(m&&m.channel===S.tc.ch)tcThread();tcLoadInbox().then(tcList).catch(()=>{})}else if(m&&m.sender_id!==S.me.id){tcBadge();if(m.channel==='team'||m.channel.includes(S.me.id))toast(`${nameOf(m.sender_id)}: ${String(m.body||'').slice(0,60)}`)}}
async function tcLoadInbox(){const {data,error}=await sb.rpc('team_inbox');if(error)throw error;S.tc.inbox=data||[]}
V.chat={live:false,mount(){
  return `<div class="tc-page">`+head('Team chat','Quick messages between telecallers, managers and admins. Share a lead so a colleague can open it in one tap.')+
  `<div class="wa-wrap tc" id="tcWrap"><div class="wa-list"><div id="tcList" style="overflow:auto;flex:1">${loadingHTML}</div></div>
   <div class="wa-thread"><div class="wa-head" id="tcHead"></div><div class="wa-msgs" id="tcMsgs">${loadingHTML}</div>
   <div class="wa-comp"><div id="tcShare"></div><form id="tcForm" class="row" style="align-items:flex-end;flex-wrap:nowrap"><input type="file" id="tcFile" hidden accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv"><button class="btn" type="button" data-act="tcAttach" title="Attach a photo or file (up to 10 MB)" aria-label="Attach a photo or file" style="min-height:42px">${ic('clip')}</button><textarea class="input" id="tcText" rows="1" placeholder="Type a message" style="min-height:42px;max-height:140px;flex:1"></textarea><button class="btn primary" type="submit">${ic('msg')}Send</button></form></div></div></div></div>`;
},async load(){
  try{await tcLoadInbox()}catch(e){const b=$('#tcList');if(b)b.innerHTML=`<div class="empty" style="margin:12px"><h3>Not switched on yet</h3><p>Ask your admin to run <b>supabase/team-chat.sql</b> in Supabase.</p></div>`;const m=$('#tcMsgs');if(m)m.innerHTML='';return}
  if(S.tc.share)$('#tcWrap')?.classList.add('wa-open');
  tcList();await tcThread();
  const f=$('#tcForm');if(f){f.onsubmit=e=>{e.preventDefault();tcSend()};$('#tcText').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();tcSend()}}
    $('#tcFile').onchange=e=>{tcPickFile(e.target.files[0]);e.target.value=''};
    $('#tcText').onpaste=e=>{const fl=[...(e.clipboardData?.files||[])][0];if(fl){e.preventDefault();tcPickFile(fl)}}}   // paste a screenshot
}};
function tcList(){const b=$('#tcList');if(!b)return;const by={};for(const x of S.tc.inbox)by[x.channel]=x;
  /* people who left stay in the list while there are messages, so that nothing unread is hidden */
  const people=[...agents().filter(m=>m.id!==S.me.id).map(m=>({id:m.id,ch:tcDm(m.id),name:m.name,sub:m.role})),...S.team.filter(m=>!m.active&&by[tcDm(m.id)]?.last_at).map(m=>({id:m.id,ch:tcDm(m.id),name:m.name+' (left)',sub:''}))];
  const rows=[{ch:'team',name:'Everyone',sub:'whole team'},...people].map(r=>({...r,x:by[r.ch]})).sort((a,b)=>a.ch==='team'?-1:b.ch==='team'?1:(ts(b.x?.last_at)||0)-(ts(a.x?.last_at)||0)||a.name.localeCompare(b.name));
  b.innerHTML=rows.map(r=>`<button class="wa-conv ${S.tc.ch===r.ch?'on':''}" data-act="tcPick" data-v="${esc(r.ch)}">${r.ch==='team'?`<span class="av" style="background:var(--side)">${ic('team')}</span>`:avatar(r.name,'',r.id)}
    <span class="grow"><span class="row" style="flex-wrap:nowrap"><b class="wa-name grow">${esc(r.name)}</b>${r.x?.last_at?`<span class="small muted">${esc(fmtWhen(r.x.last_at))}</span>`:''}</span>
    <span class="row" style="flex-wrap:nowrap"><span class="small muted wa-snip grow">${r.x?.last_body?esc((r.x.last_sender===S.me.id?'You: ':'')+r.x.last_body):esc(r.sub||'')}</span>${r.x?.unread?`<span class="badge" style="background:var(--s2)">${r.x.unread}</span>`:''}</span></span></button>`).join('');
}
async function tcThread(keep){const ch=S.tc.ch;const h=$('#tcHead');if(!h)return;
  h.innerHTML=`<button class="btn sm ghost wa-back" data-act="tcBack" aria-label="Back">←</button>${ch==='team'?`<span class="av sm" style="background:var(--side)">${ic('team')}</span>`:avatar(tcName(ch),'sm',ch.split(':').slice(1).find(x=>x!==S.me.id))}<div class="grow"><b>${esc(tcName(ch))}</b><div class="small muted">${ch==='team'?'Everyone in the team sees these messages':'Private chat'}</div></div>`;
  tcShareBar();
  if(keep)return;
  const {data,error}=await sb.from('team_messages').select('*, lead:leads(id,name,phone)').eq('channel',ch).order('created_at',{ascending:false}).limit(300);
  const box=$('#tcMsgs');if(!box||S.tc.ch!==ch)return;if(error){box.innerHTML=`<p class="small muted">${esc(error.message)}</p>`;return}
  const ms=(data||[]).reverse();let last='';
  box.innerHTML=ms.length?ms.map(m=>{const me=m.sender_id===S.me.id;const day=new Date(ts(m.created_at)).toDateString();const sep=day!==last?`<div class="small muted" style="text-align:center;margin:8px 0">${esc(new Date(ts(m.created_at)).toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'}))}</div>`:'';last=day;
    return sep+`<div class="bub ${me?'out':''}">${!me&&ch==='team'?`<span style="margin-right:6px">${avatar(nameOf(m.sender_id),'sm',m.sender_id)}</span>`:''}<div class="bub-in">${!me&&ch==='team'?`<div class="small" style="font-weight:600;color:var(--accent)">${esc(nameOf(m.sender_id))}</div>`:''}${m.file?.path?(/^image\//.test(m.file.type||'')?`<a data-tcf="${esc(m.file.path)}" target="_blank" rel="noopener" style="display:block;margin:2px 0 4px"><img data-tcf="${esc(m.file.path)}" alt="${esc(m.file.name||'Photo')}" style="display:block;max-width:240px;max-height:240px;border-radius:10px;background:var(--surface2);min-width:80px;min-height:60px;object-fit:cover"></a>`:`<a class="btn sm" data-tcf="${esc(m.file.path)}" target="_blank" rel="noopener" style="margin:2px 0 4px">${ic('file')}${esc(m.file.name||'File')} <span class="muted">${m.file.size?fileSize(m.file.size):''}</span></a>`):''}${m.body&&!(m.file&&m.body==='📎 '+m.file.name)?`<div class="bub-t">${esc(m.body)}</div>`:''}
      ${m.lead?`<button class="btn sm" style="margin-top:6px" data-act="lead" data-id="${m.lead.id}">${ic('leads')}${esc(m.lead.name||m.lead.phone)}</button>`:m.lead_id?'<div class="small muted">Lead not available to you</div>':''}
      <div class="bub-meta">${esc(new Date(ts(m.created_at)).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}))}${me||isAdmin()?` · <button class="btn sm ghost" style="padding:0 4px;font-size:.7rem" data-act="tcDel" data-id="${m.id}">delete</button>`:''}</div></div></div>`}).join(''):`<div class="empty" style="margin:16px"><div class="em-ic">${ic('msg')}</div><h3>No messages yet</h3><p>${ch==='team'?'Say hello to the team.':'Start the conversation.'}</p></div>`;
  box.scrollTop=box.scrollHeight;S.tc.files={};for(const m of ms)if(m.file?.path)S.tc.files[m.id]=m.file.path;
  tcSignFiles(box).then(()=>{box.querySelectorAll('img[data-tcf]').forEach(i=>i.addEventListener('load',()=>{if(box.scrollHeight-box.scrollTop-box.clientHeight<400)box.scrollTop=box.scrollHeight},{once:true}))}).catch(()=>{});
  const before=S.tc.inbox.find(x=>x.channel===ch)?.unread;
  try{await rpc('team_mark_read',{p_channel:ch});const x=S.tc.inbox.find(x=>x.channel===ch);if(x)x.unread=0;if(before)tcList();tcBadge()}catch(e){}
}
function tcShareBar(){const sh=$('#tcShare');if(!sh)return;const f=S.tc.file;
  sh.innerHTML=(S.tc.share?`<div class="row small" style="margin-bottom:8px"><span class="tag">Lead: ${esc(S.tc.share.name)}</span><button class="btn sm ghost" data-act="tcUnshare">Remove</button></div>`:'')+
    (f?`<div class="row small" style="margin-bottom:8px;flex-wrap:nowrap">${f.prev?`<img src="${f.prev}" alt="" style="height:44px;width:44px;object-fit:cover;border-radius:6px">`:`<span class="file-ic">${ic('file')}</span>`}<span class="grow" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(f.file.name)} <span class="muted">· ${fileSize(f.file.size)}</span></span><button class="btn sm ghost" data-act="tcUnfile">Remove</button></div>`:'')}
const fileSize=n=>n>=1048576?(n/1048576).toFixed(1)+' MB':Math.max(1,Math.round(n/1024))+' KB';
function tcPickFile(file){if(!file)return;if(file.size>10485760)return toast('That file is over 10 MB. Send a smaller one.');
  if(S.tc.file?.prev)URL.revokeObjectURL(S.tc.file.prev);S.tc.file={file,prev:/^image\//.test(file.type)?URL.createObjectURL(file):''};tcShareBar();$('#tcText')?.focus()}
const tcFolder=ch=>ch.replace(/:/g,'_');   // "dm:a:b" → folder "dm_a_b" (supabase/team-files.sql)
async function tcSend(){const t=$('#tcText');let body=(t?.value||'').trim();const att=S.tc.file;if(!body&&!S.tc.share&&!att)return;
  const btn=$('#tcForm button[type=submit]');if(btn)btn.disabled=true;
  try{let file=null;
    if(att){const f=att.file,name=(f.name||'photo.png').replace(/[^\w.\- ]+/g,'_').slice(-80)||'file';
      const path=`${tcFolder(S.tc.ch)}/${crypto.randomUUID()}-${name}`;
      const up=await sb.storage.from('team-files').upload(path,f,{contentType:f.type||'application/octet-stream'});
      if(up.error)throw new Error(/bucket|not found/i.test(up.error.message)?'Photos and files need a one-time setup: ask your admin to run supabase/team-files.sql in Supabase.':up.error.message);
      file={path,name:f.name||name,type:f.type||'',size:f.size};if(!body)body='📎 '+file.name}
    const row={channel:S.tc.ch,sender_id:S.me.id,body,lead_id:S.tc.share?.id||null,...(file?{file}:{})};t.value='';
    const ins=await sb.from('team_messages').insert(row);
    if(ins.error){if(file)sb.storage.from('team-files').remove([file.path]).catch(()=>{});throw new Error(/file/.test(ins.error.message)?'Photos and files need a one-time setup: ask your admin to run supabase/team-files.sql in Supabase.':ins.error.message)}
    S.tc.share=null;if(att?.prev)URL.revokeObjectURL(att.prev);S.tc.file=null;tcShareBar();await tcThread();await tcLoadInbox();tcList()}
  catch(e){if(t&&!t.value)t.value=body.startsWith('📎 ')&&att?'':body;fail(e)}finally{if(btn)btn.disabled=false}}
/* Files in the thread: private, so each gets a link that works for an hour */
async function tcSignFiles(box){const els=[...box.querySelectorAll('[data-tcf]')];if(!els.length)return;
  const paths=[...new Set(els.map(e=>e.dataset.tcf))];const {data}=await sb.storage.from('team-files').createSignedUrls(paths,3600);
  const url={};for(const d of data||[])if(d.signedUrl)url[d.path]=d.signedUrl;
  for(const e of els){const u=url[e.dataset.tcf];if(!u){e.classList.add('muted');e.title='This file is no longer available';continue}
    if(e.tagName==='IMG')e.src=u;else e.href=u}}

/* AI CALLING */
const waitLbl=m=>{m=+m||30;return m>=60&&m%60===0?`${m/60} hour${m===60?'':'s'}`:`${m} minutes`};
V.ai={mount(){
  const a=S.ai;
  return head('AI calling','An AI voice agent calls your leads, talks to them, and logs the outcome, summary, transcript and recording here.')+
  `<div class="card" style="margin-bottom:16px;max-width:760px"><div class="row"><div class="grow"><h2 style="margin:0">AI calling is ${aiOn()?'<span style="color:var(--call)">ON</span>':'<span class="prio-hot">OFF</span>'}</h2><p class="small muted" style="margin:4px 0 0">${aiOn()?'Managers can start AI calling lists, and AI call buttons show on leads.':'No AI calls can be started by anyone until an admin turns it on. Calls already in progress finish normally.'}</p></div>
    ${isAdmin()?`<button class="btn ${aiOn()?'danger':'primary'}" data-act="aiToggle">${aiOn()?'Turn AI calling off':'Turn AI calling on'}</button>`:''}</div></div>`+
  (()=>{const bk=S.cfg.ai?.backup||{};return `<div class="card" style="margin-bottom:16px;max-width:760px"><div class="row"><div class="grow"><h2 style="margin:0">Backup calls for hot leads: ${bk.enabled?'<span style="color:var(--call)">ON</span>':'<span class="prio-hot">OFF</span>'}</h2>
    <p class="small muted" style="margin:4px 0 0">When a customer taps <b>Interested</b> or <b>Reserve my seat</b> on WhatsApp, they become Hot and their telecaller gets a 🔥 message in Team chat. If nobody calls them within ${esc(waitLbl(bk.minutes||30))} of working time (${S.cfg.ai?.startHour??10}:00–${S.cfg.ai?.endHour??19}:00, nights don't count), the AI agent calls them once: at most ${esc(bk.dailyCap||30)} a day, never before ${S.cfg.ai?.startHour??10}:30. It stops for the day if Bolna refuses 3 calls in a row. <span id="aiBkToday"></span></p>
    ${bk.enabled&&!aiOn()?'<p class="small prio-hot" style="margin:6px 0 0">AI calling is off above, so no backup calls go out.</p>':''}</div>
    ${isAdmin()?`<button class="btn ${bk.enabled?'danger':'primary'}" data-act="aiBackup">${bk.enabled?'Turn backup off':'Turn backup on'}</button>`:''}</div></div>`})()+
  (!aiSetUp()?`<div class="banner warn"><b>Not set up yet.</b><span>Add your Bolna agent ID in Settings → AI calling, and your Bolna API key in Supabase. The setup guide walks you through it.</span>${isAdmin()?'<button class="btn sm" data-act="nav" data-v="settings">Open Settings</button>':''}</div>`:'')+
  (isMgr()?`<div class="card" style="margin-bottom:16px;max-width:760px"><h2>Start an AI calling list</h2><div class="grid3">
    <label class="field"><span>Campaign</span><select class="input" id="aiCamp">${campOpts(a.camp,'All campaigns')}</select></label>
    <label class="field"><span>Who to call</span><select class="input" id="aiQueue">${opt('fresh','New leads, never called',a.queue)}${opt('due','Follow-ups due today',a.queue)}${opt('open','Any open lead',a.queue)}</select></label>
    <label class="field"><span>How many</span><input class="input" type="number" id="aiN" min="1" max="${S.cfg.ai?.maxBatch||50}" value="${a.n}"></label></div>
    <p class="small muted">Calls go out between ${S.cfg.ai?.startHour??10}:00 and ${S.cfg.ai?.endHour??19}:00 IST, skip leads marked DND, and use the campaign's own AI agent when it has one. Only call people who have agreed to hear from you.</p>
    <div class="row"><button class="btn primary" data-act="aiStart" ${aiReady()?'':'disabled'}>${ic('spark')}Start AI calls</button><span id="aiMsg" class="small"></span></div></div>`:'')+
  `<div class="card"><div class="row"><h2 style="margin:0">Recent AI calls</h2><span class="spacer"></span><button class="btn sm" data-act="reload">Refresh</button></div><div id="vb" style="margin-top:12px">${loadingHTML}</div></div>`;
},async load(){
  const rv=S.rv;const {data}=await R(sb.from('ai_calls').select('*, lead:leads(id,name,phone)').order('created_at',{ascending:false}).limit(100));
  if(rv!==S.rv)return;const vb=$('#vb');if(!vb)return;
  const t0=new Date();t0.setHours(0,0,0,0);const bkT=$('#aiBkToday');if(bkT)bkT.textContent=`Today: ${data.filter(a=>a.auto&&ts(a.created_at)>=t0.getTime()).length} backup call(s).`;
  if(!data.length){vb.innerHTML='<p class="muted">No AI calls yet.</p>';return}
  const color=s=>s==='completed'?'var(--call)':['failed','error','balance-low'].includes(s)?'var(--danger)':['no-answer','busy','canceled','stopped'].includes(s)?'var(--warn)':'var(--accent)';
  vb.innerHTML=`<div class="tbl-wrap"><table><thead><tr><th>When</th><th>Lead</th><th>Status</th><th>Outcome</th><th class="hide-sm">Summary</th></tr></thead><tbody>${data.map(a=>`<tr class="click" data-act="lead" data-id="${a.lead_id}"><td class="small">${esc(fmtDT(a.created_at))}</td><td><b>${esc(a.lead?.name||'')}</b><div class="lead-phone">${esc(a.lead?.phone||'')}</div></td><td><span class="pill" style="color:${color(a.status)}"><span class="dot"></span><span style="color:var(--fg)">${esc(a.status)}</span></span>${a.auto?'<div class="small muted">Automatic backup (hot lead not called)</div>':''}${a.error?`<div class="small prio-hot">${esc(a.error.slice(0,90))}</div>`:''}</td><td class="small">${esc(dispo(a.outcome)?.name||a.outcome||'—')}</td><td class="hide-sm small muted">${esc((a.summary||'').slice(0,140))}</td></tr>`).join('')}</tbody></table></div>`;
}};

/* SETTINGS */
function setPath(o,p,v){const k=p.split('.');let x=o;for(let i=0;i<k.length-1;i++)x=x[isNaN(k[i])?k[i]:+k[i]];x[k[k.length-1]]=v}
const connCode=()=>btoa(JSON.stringify({u:CFG.url,k:CFG.anonKey}));
/* links and a ready welcome message for a new team member */
const SITE='https://dialpro.globalgoldfoundation.com/';
const appLinks=()=>{const here=location.origin+location.pathname.replace(/[^/]*$/,''),web=/^https:\/\/(dialpro\.globalgoldfoundation\.com|ggfacademy\.github\.io\/dialbook)\//.test(here)?SITE:here;return {web,apk:web+'download/dialbook.apk'}};
const appShareMsg=()=>{const {web,apk}=appLinks();return `Welcome to Dialpro, the ${S.cfg.company||'Global Gold Foundation'} calling app.\n\n1. Open ${web} on your computer or phone and tap "Create account" with your email. We will approve you.\n2. Android phone: install the app from ${apk} and sign in with the same email.\n3. When the phone app asks for a connection code, paste this:\n${connCode()}`};
function shareCard(){const {web,apk}=appLinks(),msg=appShareMsg();
  return `<div class="card share-app"><h2>Share the app with a new user</h2><p class="small muted" style="margin-top:-6px">Send these to a new team member. After they create an account, approve them on the Team page.</p>
  <div class="share-rows"><div class="share-row"><span class="share-k">Website</span><a class="share-v" href="${esc(web)}" target="_blank" rel="noopener">${esc(web)}</a><button class="btn sm" data-act="copy" data-v="${esc(web)}">${ic('copy')}Copy</button></div>
  <div class="share-row"><span class="share-k">Android app</span><a class="share-v" href="${esc(apk)}">${esc(apk)}</a><button class="btn sm" data-act="copy" data-v="${esc(apk)}">${ic('copy')}Copy</button></div></div>
  <div class="row" style="margin-top:12px"><a class="btn primary" href="https://wa.me/?text=${encodeURIComponent(msg)}" target="_blank" rel="noopener">${ic('msg')}Share on WhatsApp</a><button class="btn" data-act="copy" data-v="${esc(msg)}">${ic('copy')}Copy welcome message</button>${navigator.share?'<button class="btn" data-act="shareApp">Share…</button>':''}</div></div>`}
V.settings={live:false,mount(){
  const phone=`<div class="card"><h2>Phone app</h2><p class="small muted" style="margin-top:-6px">The Android app logs every call to and from your leads with its real duration, uploads the phone's call recording, and asks the caller for the outcome.</p>
    <div class="row" style="margin-bottom:10px"><a class="btn primary" href="download/dialbook.apk">${ic('down')}Download Android app</a><a class="btn" href="training/#telecaller" target="_blank" rel="noopener">${ic('video')}Telecaller training (video)</a>${isMgr()?`<a class="btn" href="training/#admin" target="_blank" rel="noopener">${ic('video')}Admin training (video)</a>`:''}<button class="btn" data-act="copy" data-v="${esc(connCode())}">${ic('copy')}Copy connection code</button></div>
    <p class="small">Connection code (paste it into the app the first time it opens):</p><div class="code-box">${esc(connCode())}</div></div>`;
  if(!isAdmin())return head('Settings','')+`<div style="display:flex;flex-direction:column;gap:16px">${isMgr()?shareCard():''}<div id="waSet">${loadingHTML}</div>${phone}<div class="empty"><h3>Only admins can change settings</h3></div></div>`;
  const fresh=!S.sd;if(fresh)S.sd=clone(S.cfg);const d=S.sd;d.ai=d.ai||clone(DEF.ai);d.ai.agents=d.ai.agents||{};d.languages=d.languages||clone(DEF.languages);d.assignment=d.assignment||clone(DEF.assignment);d.assignment.rules=d.assignment.rules||[];d.scripts=d.scripts||[];d.lostReasons=d.lostReasons||clone(DEF.lostReasons);d.targets=d.targets||{calls:0,connected:0,converted:0};d.targets.agents=d.targets.agents||{};agents().forEach(m=>{d.targets.agents[m.id]=d.targets.agents[m.id]||{}});if(fresh)S.sd0=clone(d);   // sd0: as it was opened, so that saving writes only what was changed here
 
  const stOpts=sel=>opt('','No stage change',sel)+d.stages.map(s=>opt(s.id,'→ '+s.name,sel)).join('');
  const cur=S.setTab||'biz';const tabs=[['biz','Business','home'],['msg','WhatsApp & messages','msg'],['src','Lead sources','leads'],['calls','Calls & stages','phone'],['team','Targets & scripts','chart'],['ai','AI calling','spark']];
  return head('Settings','Shape the CRM around how your team sells.',`<button class="btn primary" data-act="saveSet" ${S.sdirty?'':'disabled'}>Save changes</button>`)+`<div class="set-tabs" role="tablist">${tabs.map(([k,l,i])=>`<button role="tab" data-act="setTab" data-v="${k}" aria-selected="${cur===k}">${ic(i)}${l}</button>`).join('')}</div><div class="set-body" data-cur="${cur}" style="display:flex;flex-direction:column;gap:16px">
  <div data-tab="biz">${shareCard()}</div>
  <div class="card" data-tab="biz"><h2>Business</h2><label class="field" style="max-width:420px"><span>Company name (used in messages and by the AI agent)</span><input class="input" data-sp="company" value="${esc(d.company)}"></label>
  <label class="row" style="margin-top:12px"><input type="checkbox" data-sp="autoCreateIncoming" ${d.autoCreateIncoming?'checked':''}> When an unknown number messages the company WhatsApp, add it as a new lead</label>
  <p class="small muted" style="margin:6px 0 0 26px">Phone calls: only calls with leads are saved and recorded. After a call with a number that is not in the CRM, the phone app asks the telecaller “Add as lead” or “Personal call”. Personal calls are never saved.</p></div>
  <div id="waSet" data-tab="msg">${loadingHTML}</div>
  ${autoCard('msg','Automatic messages','Welcome messages, missed-call and payment messages, the away message and the questions Dialpro asks are all on one page now, each with its own switch.')}
  <div data-tab="biz">${phone}</div>
  <div class="card" data-tab="ai"><h2>AI calling</h2><label class="row" style="margin:-4px 0 10px"><input type="checkbox" data-sp="ai.enabled" ${d.ai.enabled!==false?'checked':''}> <b>AI calling is on</b> <span class="small muted">(untick to stop anyone starting AI calls)</span></label><p class="small muted" style="margin-top:-6px">Uses Bolna voice agents. Create the agent at bolna.ai, then paste its ID here. The API key goes into Supabase secrets, never here.</p>
  <div class="grid2"><label class="field"><span>Default Bolna agent ID</span><input class="input mono" data-sp="ai.agentId" value="${esc(d.ai.agentId)}"></label><label class="field"><span>Caller ID number (optional)</span><input class="input mono" data-sp="ai.fromNumber" value="${esc(d.ai.fromNumber)}" placeholder="+91…"></label>
  <label class="field"><span>Start calling at (hour, IST)</span><input class="input" type="number" min="0" max="23" data-sp="ai.startHour" value="${esc(d.ai.startHour)}"></label><label class="field"><span>Stop calling at (hour, IST)</span><input class="input" type="number" min="1" max="24" data-sp="ai.endHour" value="${esc(d.ai.endHour)}"></label>
  <label class="field"><span>Most calls per list</span><input class="input" type="number" min="1" max="200" data-sp="ai.maxBatch" value="${esc(d.ai.maxBatch)}"></label></div>
  <p class="small muted" style="margin-top:14px">Backup calls for hot leads nobody has called are on the <button class="au-link" data-act="nav" data-v="automations">Automations</button> page.</p>
  <h3 style="margin-top:16px">Agent for each language</h3><p class="small muted">Leads are called by their campaign's own agent when it has one (Campaigns → Edit, e.g. a separate agent for a new course), otherwise by the agent for their language (for example a Tamil-speaking agent for Tamil leads), otherwise by the default agent. Ready-made Tamil, Telugu and Kannada prompts are in the ai-agents folder of the package.</p>
  <div class="grid3">${d.languages.map(x=>`<label class="field"><span>${esc(x)}</span><input class="input mono" data-sp="ai.agents.${esc(x)}" value="${esc(d.ai.agents[x]||'')}" placeholder="Bolna agent ID"></label>`).join('')}</div></div>
  <div data-tab="src" class="ls-jump-host">${lsJump()}</div>
  <div data-tab="src">${assignmentCard(d)}</div>
  <div id="lsSet" data-tab="src">${loadingHTML}</div>
  <div class="card" data-tab="calls"><h2>Call outcomes</h2><p class="small muted" style="margin-top:-6px">“Connected” counts toward connect rate. The stage moves the lead automatically. “Ask follow-up” pre-fills a callback time.</p>
  ${d.dispositions.map((x,i)=>`<div class="set-row"><input class="input" data-sp="dispositions.${i}.name" value="${esc(x.name)}" aria-label="Outcome name"><label class="row small"><input type="checkbox" data-sp="dispositions.${i}.connected" ${x.connected?'checked':''}>Connected</label>${x.id===OLD?`<span class="small muted">→ ${OLD_TAG}, never a follow-up and not a new conversion</span><span></span><span class="small muted">fixed</span></div>`:`<select class="input" data-sp="dispositions.${i}.stage" aria-label="Moves lead to">${stOpts(x.stage)}</select><label class="row small"><input type="checkbox" data-sp="dispositions.${i}.fu" ${x.fu?'checked':''}>Ask follow-up</label><button class="btn sm ghost" data-act="setDel" data-v="dispositions.${i}" aria-label="Remove">${ic('x')}</button></div>`}`).join('')}
  <button class="btn sm" data-act="setAdd" data-v="dispositions">${ic('plus')}Add outcome</button></div>
  <div class="card" data-tab="calls"><h2>Lead stages</h2>${d.stages.map((x,i)=>`<div class="row" style="margin-bottom:8px"><input class="input" style="max-width:320px" data-sp="stages.${i}.name" value="${esc(x.name)}" aria-label="Stage name">${['won','lost','new'].includes(x.id)?'<span class="small muted">fixed</span>':`<button class="btn sm ghost" data-act="setUp" data-v="${i}" aria-label="Move up">↑</button><button class="btn sm ghost" data-act="setDel" data-v="stages.${i}" aria-label="Remove">${ic('x')}</button>`}</div>`).join('')}
  <button class="btn sm" data-act="setAdd" data-v="stages">${ic('plus')}Add stage</button></div>
  <div class="card" data-tab="calls"><h2>Lost reasons</h2><p class="small muted" style="margin-top:-6px">When a lead is marked Lost, the caller picks one of these. Reports → Lost reasons shows which come up most.</p><label class="field" style="max-width:420px"><span>One per line</span><textarea class="input" rows="8" data-sp="lostReasonsText">${esc(d.lostReasons.join('\n'))}</textarea></label></div>
  <div class="card" data-tab="team"><h2>Daily targets</h2><p class="small muted" style="margin-top:-6px">Each telecaller sees today's progress on the dashboard and in the phone app. Leave a box empty (or 0) for no target. A person's own numbers replace the team numbers.</p>
  <div class="tbl-wrap"><table><thead><tr><th>Who</th><th class="r">Calls a day</th><th class="r">Connected calls</th><th class="r">Conversions</th></tr></thead><tbody>
  <tr><td><b>Whole team (default)</b></td>${['calls','connected','converted'].map(k=>`<td class="r"><input class="input num" style="width:90px;text-align:right" type="number" min="0" data-sp="targets.${k}" value="${esc(d.targets[k]||'')}" aria-label="Team ${k}"></td>`).join('')}</tr>
  ${agents().filter(m=>m.role==='telecaller').map(m=>`<tr><td>${esc(m.name)}</td>${['calls','connected','converted'].map(k=>`<td class="r"><input class="input num" style="width:90px;text-align:right" type="number" min="0" data-sp="targets.agents.${m.id}.${k}" value="${esc(d.targets.agents[m.id]?.[k]||'')}" placeholder="${esc(d.targets[k]||'')}" aria-label="${esc(m.name)} ${k}"></td>`).join('')}</tr>`).join('')}</tbody></table></div></div>
  <div class="card" data-tab="team"><h2>Call scripts</h2><p class="small muted" style="margin-top:-6px">What to say on the call, shown in Calling mode, on the lead and in the phone app. The best match is used: campaign and language, then campaign, then course and language, then course (one script for every city of a course), then the script under Campaigns → Edit, then language only, then a general one. Use ${TPLHELP}; they are filled from the lead and its campaign's course details.</p>
  ${d.scripts.map((x,i)=>`<div class="set-item"><div class="row"><input class="input" style="max-width:240px" data-sp="scripts.${i}.name" value="${esc(x.name)}" aria-label="Script name" placeholder="Name, e.g. GAC Telugu"><select class="input" style="width:auto" data-sp="scripts.${i}.campaign_id" aria-label="Program">${opt('','Any program',x.campaign_id)}${S.campaigns.map(c=>opt(c.id,c.name,x.campaign_id)).join('')}</select>${courses().length||x.course?`<select class="input" style="width:auto" data-sp="scripts.${i}.course" aria-label="Course">${opt('','Any course',x.course)}${[...new Set([...courses(),x.course].filter(Boolean))].map(g=>opt(g,g,x.course)).join('')}</select>`:''}<select class="input" style="width:auto" data-sp="scripts.${i}.language" aria-label="Language">${opt('','Any language',x.language)}${d.languages.map(g=>opt(g,g,x.language)).join('')}</select><button class="btn sm ghost" data-act="setDel" data-v="scripts.${i}" aria-label="Remove">${ic('x')}</button></div><textarea class="input" rows="8" data-sp="scripts.${i}.body" aria-label="Script" placeholder="Opening: Hello {first_name}, I am {agent} from {company}…&#10;Questions to ask…&#10;If they say the fee is high: …">${esc(x.body||'')}</textarea></div>`).join('')}
  <button class="btn sm" data-act="setAdd" data-v="scripts">${ic('plus')}Add script</button></div>
  <div class="card" data-tab="biz"><h2>Languages</h2><label class="field" style="max-width:420px"><span>Languages your team works in, one per line</span><textarea class="input" rows="6" data-sp="languagesText">${esc(d.languages.join('\n'))}</textarea></label><p class="small muted">Save to update the language lists everywhere.</p></div>
  <div class="card" data-tab="src"><h2>Source names</h2><label class="field" style="max-width:420px"><span>One per line (used in lists and filters)</span><textarea class="input" rows="6" data-sp="sourcesText">${esc(d.sources.join('\n'))}</textarea></label></div>
  <div class="card" data-tab="msg"><h2>Saved replies and quick messages</h2><p class="small muted" style="margin-top:-6px">Ready-made texts. WhatsApp ones are the <b>Saved replies</b> in the WhatsApp inbox (sent from the company number), and on a lead they open in the phone's WhatsApp or SMS app. Use ${TPLHELP} and {phone}; course details come from the lead's campaign (Campaigns → Edit). Approved WhatsApp API templates are managed under WhatsApp above.</p>
  ${d.templates.map((x,i)=>`<div class="set-item"><div class="row"><input class="input" style="max-width:260px" data-sp="templates.${i}.name" value="${esc(x.name)}" aria-label="Template name"><select class="input" style="width:auto" data-sp="templates.${i}.channel" aria-label="Channel">${opt('whatsapp','WhatsApp',x.channel)}${opt('sms','SMS',x.channel)}</select><button class="btn sm ghost" data-act="setDel" data-v="templates.${i}" aria-label="Remove">${ic('x')}</button></div><textarea class="input" rows="3" data-sp="templates.${i}.body" aria-label="Message">${esc(x.body)}</textarea></div>`).join('')}
  <button class="btn sm" data-act="setAdd" data-v="templates">${ic('plus')}Add saved reply</button></div></div>`;
}};

/* The automatic messages have their own page (Automations): Settings only points there */
const autoCard=(tab,t,x)=>`<div class="card" data-tab="${tab}"><h2>${t}</h2><p class="small muted" style="margin-top:-6px">${x}</p><div class="row"><button class="btn" data-act="nav" data-v="automations">${ic('flow')}Open Automations</button></div></div>`;
// Outside office hours and on holidays whatsapp-webhook answers with this (settings.away; days 0 = Sunday … 6 = Saturday)
const AWAY_TEXT='Hi {first_name}, thank you for your message. Our office is closed right now. We are open Monday to Saturday, 9:30 am to 7 pm, and will reply as soon as we are back.';
V.settings.load=async()=>{setDecor();Promise.allSettled([waSettings(),isAdmin()&&lsSettings()]).then(setDecor)};
/* Settings: every card becomes a colour-coded section with an icon, and each tab gets a jump bar to its sections
   (Lead sources builds its own). Runs again after the parts that load later (WhatsApp, Lead sources). */
const SET_SEC={'My WhatsApp':['phone','#1fa855'],'Company WhatsApp numbers':['msg','#1fa855'],'Business':['home','var(--accent)'],'Languages':['globe','var(--s6)'],'Phone app':['phone','var(--s2)'],'WhatsApp':['msg','#1fa855'],
  'Automatic messages':['flow','var(--s5)'],'Saved replies and quick messages':['copy','var(--s2)'],'AI calling':['spark','var(--s5)'],
  'Call outcomes':['phone','var(--s2)'],'Lead stages':['cols','var(--s3)'],'Lost reasons':['x','var(--s7)'],'Daily targets':['target','var(--s4)'],
  'Call scripts':['edit','var(--s6)'],'Source names':['leads','var(--s8)'],'Training calendar link':['cal','var(--s6)'],"Team members' linked WhatsApp":['team','#1fa855'],'WhatsApp gateway (for QR linking)':['msg','var(--s8)'],'Kumud Gemstones WhatsApp templates':['spark','var(--s7)']};
const SET_SHORT={'Saved replies and quick messages':'Saved replies','Kumud Gemstones WhatsApp templates':'Kumud templates','WhatsApp gateway (for QR linking)':'WhatsApp gateway',"Team members' linked WhatsApp":'Linked WhatsApp'};
function setDecor(){
  const body=$('.set-body');if(!body)return;
  const tabs={};
  [...body.querySelectorAll('.card')].forEach(card=>{
    const tabEl=card.closest('[data-tab]');const tab=tabEl?tabEl.dataset.tab:'';if(!tab)return;
    if(!card.classList.contains('ls-sec')){
      const h=[...card.children].find(x=>x.tagName==='H2')||card.querySelector(':scope>.row>h2');if(!h)return;
      const title=h.textContent.trim();const [icon,c]=SET_SEC[title]||['gear','var(--s1)'];
      card.classList.add('ls-sec','set-sec');card.style.setProperty('--c',c);
      if(!card.id)card.id='sec-'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
      if(h.parentElement!==card){   // heading shares a row with buttons: keep the row, add the icon
        const row=h.parentElement;row.classList.add('ls-head');const i=document.createElement('span');i.className='ls-ico';i.innerHTML=ic(icon);row.insertBefore(i,row.firstChild);
      }else{
        const hd=document.createElement('div');hd.className='ls-head';hd.innerHTML=`<span class="ls-ico">${ic(icon)}</span><div class="grow"></div>`;
        h.replaceWith(hd);hd.querySelector('.grow').appendChild(h);
        const p=hd.nextElementSibling;if(p&&p.matches('p.small.muted')&&p.textContent.length<260){p.style.margin='0';hd.querySelector('.grow').appendChild(p)}
      }
    }
    if(tab!=='src'){const h2=card.querySelector('.ls-head h2');if(h2)(tabs[tab]=tabs[tab]||[]).push([card.id,h2.textContent.trim(),card.style.getPropertyValue('--c')||'var(--s1)',SET_SEC[h2.textContent.trim()]?.[0]||'gear'])}
  });
  Object.entries(tabs).forEach(([tab,list])=>{
    body.querySelectorAll(`.ls-jump-host[data-tab="${tab}"]`).forEach(x=>x.remove());
    if(list.length<2)return;
    const host=document.createElement('div');host.className='ls-jump-host';host.dataset.tab=tab;
    host.innerHTML=`<nav class="ls-jump" aria-label="Sections">${list.map(([id,t,c,i])=>`<button class="ls-chip" style="--c:${c}" data-act="lsJump" data-v="${esc(id)}">${ic(i)}${esc(SET_SHORT[t]||t)}</button>`).join('')}</nav>`;
    const first=body.querySelector(`[data-tab="${tab}"]`);if(first)body.insertBefore(host,first);
  });
}
/* ---------- modal & drawer ---------- */
function modal(html){if(S.view==='automations'&&!$('#md').innerHTML)S.mdFrom=document.activeElement;histMark('md');$('#md').innerHTML=`<div class="overlay modal-ov" data-act="closeMd"></div><div class="modal" role="dialog" aria-modal="true"><button class="btn sm ghost x" data-act="closeMd" aria-label="Close">${ic('x')}</button>${html}</div>`;setTimeout(()=>$('#md .modal input:not([type=checkbox]),#md .modal select')?.focus(),30)}
function closeModal(){$('#md').innerHTML='';const bk=S.mdFrom;S.mdFrom=null;if(bk&&S.view==='automations')(bk.isConnected?bk:auSame($('#main'),bk.dataset))?.focus?.({preventScroll:true});if(S.lostRes){const f=S.lostRes;S.lostRes=null;f(null)}if(S.progRes){const f=S.progRes;S.progRes=null;f(null)}if(S.scrRes){const f=S.scrRes;S.scrRes=null;f(false)}if(S.unRes){const f=S.unRes;S.unRes=null;f(null)}}
function fuTime(v){const d=new Date();const at11=n=>{d.setDate(d.getDate()+n);d.setHours(11,0,0,0);return d.getTime()};return v==='1h'?now()+36e5:v==='3h'?now()+3*36e5:v==='tmr'?at11(1):v==='2d'?at11(2):v==='7d'?at11(7):null}
function outcomeForm(p,noTimer,lead){const ds=S.cfg.dispositions;
  const btn=d=>{const to=dispoTo(d),sn=to?stage(to)?.name||'':'';return `<button type="button" class="dispo" data-act="pick" data-p="${p}" data-v="${d.id}" aria-pressed="false" title="${d.connected?'Connected':'Not connected'}${sn?' · moves the lead to '+esc(sn):''}"${sn?` style="--sc:${stageColor(to)}"`:''}><i></i>${esc(d.name)}</button>`};
  // Grouped by the Connected setting of each outcome (Settings > Call outcomes), which is also what the reports count as a connected call.
  const grp=(t,cls,list)=>list.length?`<div class="dispo-grp ${cls}"><div class="dispo-h">${t}</div><div class="dispo-grid">${list.map(btn).join('')}</div></div>`:'';
  return `<div class="dispo-field" role="group" aria-label="Call outcome">${grp('Connected','ok',ds.filter(d=>d.connected))}${grp('Not connected','no',ds.filter(d=>!d.connected))}<div class="dispo-hint" id="${p}Hint">Pick what happened on the call. The dot shows the stage the lead moves to.</div></div>
<div id="${p}Prog">${needProg(lead)?progAskHTML(p):''}</div>
<div id="${p}Scr" hidden>${scrAskHTML(p,lead)}</div>
<div class="call-extra">${noTimer?'':`<div class="ce-grp"><span class="ce-l">Duration</span><input class="input mono" id="${p}Dur" value="00:00" aria-label="Call duration (mm:ss)" title="Minutes:seconds"><button type="button" class="btn sm" data-act="timer" data-p="${p}" id="${p}TBtn">Start timer</button></div>`}
<div class="ce-grp"><span class="ce-l">Next follow-up</span><input class="input" type="datetime-local" id="${p}Fu" aria-label="Next follow-up"><span class="fuq-row" role="group" aria-label="Quick follow-up">${[['1h','1 hr'],['3h','3 hrs'],['tmr','Tomorrow'],['2d','2 days'],['7d','1 week'],['none','None']].map(([v,l])=>`<button type="button" class="fuq" data-act="fuq" data-p="${p}" data-v="${v}">${l}</button>`).join('')}</span></div></div>
<textarea class="input lc-note" id="${p}Note" rows="2" aria-label="Notes" placeholder="Notes: what did they say? Budget, timeline, objections"></textarea>`}
function parseDur(s){s=String(s||'').trim();if(s.includes(':')){const[a,b]=s.split(':');return(+a||0)*60+(+b||0)}return Math.round((+s||0)*60)}
function tStart(p){const t=S.tm[p]||(S.tm[p]={});if(t.iv)return;t.start=now()-parseDur($('#'+p+'Dur')?.value)*1000;t.iv=setInterval(()=>{const s=Math.round((now()-t.start)/1000);const inp=$('#'+p+'Dur');if(!inp){tStop(p);return}inp.value=mmss(s);const big=$('#'+p+'Big');if(big)big.textContent=mmss(s)},1000);const b=$('#'+p+'TBtn');if(b)b.textContent='Stop timer';$('#'+p+'Big')?.classList.add('live')}
function tStop(p){const t=S.tm[p];if(t&&t.iv){clearInterval(t.iv);t.iv=null}const b=$('#'+p+'TBtn');if(b)b.textContent='Start timer';$('#'+p+'Big')?.classList.remove('live')}
function readOutcome(p){const old=S.pick[p]===OLD,fv=old?'':$('#'+p+'Fu').value,pc=old?null:$('#'+p+'Camp'),sb=$('#'+p+'Scr');return{outcome:S.pick[p],   // Old converted: no follow-up and no program (a program would start its welcome messages)
  secs:$('#'+p+'Dur')?parseDur($('#'+p+'Dur').value):0,note:$('#'+p+'Note').value.trim(),fu:fv?new Date(fv).getTime():null,askProg:!!pc,camp:pc?.value||'',
  askScr:!!(sb&&!sb.hidden),sd:$('#'+p+'SD')?.value||'',sf:$('#'+p+'SF')?.value||''}}
// Interested / Payment pending: can they attend the dates, is the fee OK. A call that confirms both (these or the next dates,
// fee Yes) is what the ads count as a qualified lead (supabase/qualified-lead.sql). Starts from the form answers.
const scrStage=o=>['interested','negotiation'].includes(dispo(o)?.stage);
function scrAskHTML(p,l){const d=l?.screen_dates||'',f=l?.screen_fee||'';return `<div class="grid2" style="margin-top:12px"><label class="field"><span>Can they attend the dates?</span><select class="input" id="${p}SD">${opt('','Not asked',d)}${opt('yes','Yes',d)}${opt('next','Not these dates: next batch',d)}${opt('no','No',d)}</select></label><label class="field"><span>Is the fee OK?</span><select class="input" id="${p}SF">${opt('','Not asked',f)}${opt('yes','Yes',f)}${opt('discuss','Wants to discuss it',f)}${opt('no','No',f)}</select></label></div><div class="small muted" style="margin-top:4px">Can attend (these or the next dates) and fee Yes: the ads count this as a qualified lead.</div>`}
// The lead can reload while a call is being logged: an answer that was picked but is not saved yet stays
function scrAsk(p,l){const b=$('#'+p+'Scr');if(!b)return;const d=l?.screen_dates||'',f=l?.screen_fee||'',keep=(id,was,v)=>{const x=$('#'+p+id)?.value;return was!==undefined&&x!==undefined&&x!==was?x:v};
  b.innerHTML=scrAskHTML(p,{screen_dates:keep('SD',b.dataset.d,d),screen_fee:keep('SF',b.dataset.f,f)});b.dataset.d=d;b.dataset.f=f}
async function saveScr(leadId,o){if(o.askScr)await rpc('set_lead_screening',{p_lead:leadId,p_dates:o.sd,p_fee:o.sf})}
// A lead without a program (a new caller, a "Hello! Can I get more info on this?" chat): ask which one they want
const progList=()=>S.campaigns.filter(c=>c.active!==false);
/* "Others" (another city, job seekers…): a campaign telecallers can pick, but never offered on WhatsApp and with no welcome messages */
const isOthersCamp=c=>c?.details?.kind==='others'||/^others?$/i.test(String(c?.name||'').trim());
const needProg=l=>!!(l&&!l.campaign_id&&!l.contact_only&&progList().length);
function progAskHTML(p){return `<div class="field prog-ask" style="margin-top:12px"><span>Which program do they want?</span><select class="input" id="${p}Camp" aria-label="Which program do they want?"><option value="">Pick the program…</option>${progList().map(c=>opt(c.id,c.name)).join('')}<option value="_unsure">Not sure yet</option></select><div class="small muted" style="margin-top:4px">This lead has no program yet. Picking one also starts that program's welcome messages on WhatsApp.</div></div>`}
function progAsk(p,l){const box=$('#'+p+'Prog');if(!box)return;if(!needProg(l)){box.innerHTML='';return}if(!$('#'+p+'Camp'))box.innerHTML=progAskHTML(p)}
// The program is needed unless the lead is lost; "Not sure yet" is not enough for Interested, Payment pending or Converted.
// Returns what to tell the person, or '' when nothing is missing.
const progMissing=o=>{const d=dispo(o.outcome);if(!o.askProg||!d?.connected||d.stage==='lost')return '';
  if(!o.camp)return 'Pick the program they want, or Not sure yet';
  if(o.camp==='_unsure'&&HOT_STAGES.includes(d.stage))return `“Not sure yet” isn’t enough for ${d.name}: pick the program they want`;return ''};
async function saveProg(leadId,o){if(o.camp&&o.camp!=='_unsure')await rpc('set_lead_program',{p_lead:leadId,p_campaign:o.camp})}

// A number that came in more than once: "3× enquired" chip in the lists, and the Enquiry and call history card on the lead page.
// may have paid and nobody has checked it yet (supabase/payment-alert.sql)
const mayPaid=l=>!!(l&&l.pay_alert_at&&isOpen(l)&&!l.dnd);
const payChip=l=>mayPaid(l)?`<span class="prio-chip pay" title="${esc('May have paid ('+fmtDT(l.pay_alert_at)+'). Check it first.')}">Paid?</span>`:'';
const enqChip=(l,noPay)=>(noPay?'':payChip(l))+(l&&l.enquiry_count>0?`<span class="prio-chip enq" title="This number enquired ${l.enquiry_count+1} times">${l.enquiry_count+1}×<span class="enq-w"> enquired</span></span>`:'');
// Complete history on the lead page: every enquiry, call (with follow-up kept or not), WhatsApp message, stage change,
// transfer and note in one timeline, newest first, with filters and an Excel download.
function histEvents(l,{enq,calls,acts,wa,ai}){
  const ev=[],nm=id=>id?nameOf(id)||'':'',calls2=(calls||[]).slice().sort((x,y)=>ts(x.started_at)-ts(y.started_at));
  const via=a=>{const d=a.data||{};return String(d.source||String(a.text||'').replace(/^Enquired again via\s*/i,'').split(/[:\n(]/)[0]).trim()};
  const det=a=>{const d=a.data||{},x=d.extra||{};return [...new Set([d.detail,x.form,x.course,x.program,x.campaign,x.campaign_name,x.ad_name,x.city].filter(v=>v&&typeof v!=='object').map(String))].join(' · ')};
  const created=(enq||[]).filter(a=>a.kind==='created').pop();
  ev.push({at:l.created_at,k:'enq',what:'First enquiry',by:'',detail:[created?.text||srcLabel(l),camp(l.campaign_id)?.name].filter(Boolean).join(' · ')});
  for(const a of (enq||[]).filter(a=>a.kind==='enquiry'))ev.push({at:a.created_at,k:'enq',what:'Enquired again',by:'',detail:[via(a),det(a)].filter(Boolean).join(' · ')});
  calls2.forEach((c,i)=>{const d=dispo(c.outcome),dir=c.direction==='incoming'?'Incoming call':c.direction==='missed'?'Missed call':c.direction==='rejected'?'Rejected call':'Outgoing call';
    let fu='',fuDone='';
    if(c.follow_up_at){fu=fmtDT(c.follow_up_at);const nx=calls2.slice(i+1).find(x=>ts(x.started_at)>ts(c.started_at));
      if(nx){const late=ts(nx.started_at)-ts(c.follow_up_at);fuDone=`Called ${fmtDT(nx.started_at)} by ${nx.source==='ai'?'AI agent':nm(nx.agent_id)}${late>2*36e5?` (late by ${rel(new Date(Date.now()-late).toISOString()).replace(/ ago$/,'')})`:''}`}
      else fuDone=ts(c.follow_up_at)<Date.now()?'Not called yet: overdue':'Due, not called yet'}
    ev.push({at:c.started_at,k:'call',what:dir,by:c.source==='ai'?'AI agent':nm(c.agent_id),dur:+c.duration||0,
      outcome:d?.name||(c.outcome||'Outcome not logged'),fu,fuDone,note:c.note||'',rec:!!(c.recording_path||c.recording_url),
      detail:[d?.name||(c.outcome?c.outcome:'Outcome not logged'),c.duration?dur(c.duration):'not connected',c.note].filter(Boolean).join(' · ')})});
  for(const x of (ai||[]))ev.push({at:x.created_at,k:'call',what:'AI call',by:'AI agent',outcome:x.outcome||x.status||'',detail:[x.outcome||x.status,x.summary||x.error].filter(Boolean).join(' · ')});
  for(const m of (wa||[])){const out=m.direction==='out';
    ev.push({at:m.created_at,k:'wa',what:out?'WhatsApp sent':'WhatsApp received',by:out?(m.sender_id?nm(m.sender_id):'Automatic'):(l.name||'Customer'),
      outcome:out?(m.status==='failed'?'Failed'+(m.error?': '+m.error:''):m.status?m.status[0].toUpperCase()+m.status.slice(1):''):'',
      detail:(m.template_name?`[${m.template_name}] `:'')+String(m.body||'').replace(/^\{"richCardDetails".*$/s,'RCS card').replace(/\s+/g,' ').slice(0,220)})}
  for(const a of (acts||[])){
    if(a.kind==='stage'){const d=a.data||{};ev.push({at:a.created_at,k:'stage',what:'Stage changed',by:nm(a.actor_id),detail:`${stage(d.from)?.name||d.from||'—'} → ${stage(d.to)?.name||d.to||'—'}${a.text?' · '+a.text:''}`})}
    else if(a.kind==='assign'){const d=a.data||{};ev.push({at:a.created_at,k:'stage',what:'Assigned',by:nm(a.actor_id)||(d.auto?'Automatic':''),detail:`${d.from?nm(d.from)+' → ':''}${nm(d.to)||'—'}${d.note?' · '+d.note:''}`})}
    else if(a.kind==='note')ev.push({at:a.created_at,k:'stage',what:'Note',by:nm(a.actor_id),detail:String(a.text||'')})}
  return ev.sort((x,y)=>ts(y.at)-ts(x.at))}
function histCard(l,src){
  const ev=histEvents(l,src);S.histLead={l,ev};
  const n=k=>ev.filter(e=>e.k===k).length,callsN=ev.filter(e=>e.k==='call').length,talk=ev.reduce((a,e)=>a+(e.dur||0),0);
  const waOut=ev.filter(e=>e.what==='WhatsApp sent').length,waIn=ev.filter(e=>e.what==='WhatsApp received').length,fus=ev.filter(e=>e.fu).length;
  const times=Math.max((l.enquiry_count||0)+1,n('enq'));
  const chip=(v,t)=>`<button class="ltab${v==='all'?' on':''}" data-act="histF" data-v="${v}">${t}</button>`;
  const ico={call:'phone',wa:'msg',enq:'leads',stage:'flag'};
  return `<div class="card" style="margin-top:14px"><div class="row"><h2 style="margin:0">Complete history</h2><span class="spacer"></span><button class="btn sm" data-act="histDl">${ic('down')}Download</button></div>
    <p class="small muted" style="margin:6px 0 10px">${times>1?`Enquired <b>${times} times</b> · `:'Enquired once · '}${callsN} call${callsN===1?'':'s'}${talk?` (${dur(talk)} talk time)`:''} · ${waOut} WhatsApp sent, ${waIn} received · ${fus} follow-up${fus===1?'':'s'} set</p>
    <div class="row hist-chips" style="gap:6px;flex-wrap:wrap;margin-bottom:8px">${chip('all','All')}${chip('call','Calls')}${chip('wa','WhatsApp')}${chip('enq','Enquiries')}${chip('stage','Stages & notes')}</div>
    <div class="tbl-wrap hist-scroll" id="histTbl" data-f="all"><table><thead><tr><th>When</th><th>What</th><th class="hide-sm">By</th><th>Details</th></tr></thead><tbody>
    ${ev.map(e=>`<tr data-k="${e.k}"><td class="small" style="white-space:nowrap">${esc(fmtDT(e.at))}</td><td class="small" style="white-space:nowrap"><span class="hist-k ${e.k}">${ic(ico[e.k])}</span>${esc(e.what)}</td><td class="small hide-sm">${esc(e.by||'')}</td>
      <td class="small">${esc(e.detail||'')}${e.k==='wa'&&e.outcome?` <span class="muted">· ${esc(e.outcome)}</span>`:''}${e.fu?`<div class="hist-fu">Follow-up set for ${esc(e.fu)} → <b>${esc(e.fuDone)}</b></div>`:''}${e.rec?' <span class="muted">· recording</span>':''}</td></tr>`).join('')}
    </tbody></table></div></div>`}
function histDownload(){const h=S.histLead;if(!h)return;const {l,ev}=h,tm=sec=>sec?{v:sec/86400,fmt:'[h]:mm:ss'}:'';
  const kind={call:'Call',wa:'WhatsApp',enq:'Enquiry',stage:'Stage / note'};
  saveXLSX(`history-${String(l.name||'lead').replace(/[^\w]+/g,'-').slice(0,40)}-${toDateInput(Date.now())}.xlsx`,[{name:'Lead history',rows:[
    ['When','Type','What','By','Details','Call duration','Outcome / status','Follow-up set for','Follow-up call made'],
    ...ev.map(e=>[fmtDT(e.at),kind[e.k]||'',e.what,e.by||'',e.k==='call'?(e.note||''):e.detail||'',e.k==='call'?tm(e.dur):'',e.outcome||'',e.fu||'',e.fuDone||''])]}])}
function openLead(id){const pane=splitOn()?$('#leadPane'):null;
  if(!pane)histMark('dw');S.openLead=id;S.pick.dw=null;tStop('dw');
  const inner=`<div id="dwHead">${loadingHTML}</div>
    <div class="dw-cols"><aside class="dw-left"><div id="dwProf"></div><div id="dwBatch"></div></aside><div class="dw-right"><div id="dwTiles"></div><div id="dwSig"></div><div id="dwScript"></div>
    <div class="card log-call" style="margin-top:14px"><div class="lc-head"><h2>Log a call</h2><span class="small muted">For calls from other phones. Calls made with the phone app are logged on their own.</span></div><div class="lc-body">${outcomeForm('dw')}<div class="lc-foot"><button class="btn primary" data-act="saveCall" data-p="dw">Save call</button></div></div></div>
    <div class="card" style="margin-top:14px"><h2>Details</h2><div id="dwInfo"></div></div>
    <div id="dwNu"></div>
    <div id="dwHist"></div>
     <div class="card" style="margin-top:14px"><h2>Activity</h2><div class="row" style="margin:10px 0 14px;align-items:flex-start"><textarea class="input" id="dwNoteAdd" rows="2" placeholder="Add a note" style="flex:1;min-height:44px"></textarea><button class="btn" data-act="addNote">Add note</button></div><div id="dwTl"></div></div>
    <div class="card" style="margin-top:14px"><div class="row"><h2 style="margin:0">AI assistant</h2><span class="spacer"></span><button class="btn sm" data-act="aiAssist">${ic('route')}Suggest next step</button></div><div id="aiOut" class="small muted" style="margin-top:8px">Reads this lead's calls, transcripts and notes and suggests what to do next, with a ready-to-send message.</div></div>
    <div class="row" style="margin-top:14px"><button class="btn sm" data-act="leadTransfer">${ic('team')}Transfer to a colleague</button><button class="btn sm" data-act="tcShare">${ic('msg')}Share in team chat</button><button class="btn sm" data-act="sendForm">${ic('up')}Send application form</button><button class="btn sm" data-act="sendCert">${ic('send')}Send certificate sample</button><span class="spacer"></span>${isMgr()?`<button class="btn sm danger" data-act="leadDel">Delete lead</button>`:''}</div></div></div>`;
  if(pane){$('#dw').innerHTML='';pane.innerHTML=`<div class="lead-pane" role="region" aria-label="Lead details">${inner}</div>`;pane.scrollTop=0;
    $$('#vb .li-lead').forEach(x=>x.classList.toggle('on',x.dataset.id===id))}
  else $('#dw').innerHTML=`<div class="overlay" data-act="closeDw"></div><div class="drawer dw-wide" role="dialog" aria-modal="true" aria-label="Lead details">
    <button class="btn sm ghost x" data-act="closeDw" aria-label="Close">${ic('x')}</button>${inner}</div>`;
  loadDrawer().catch(fail);
}
function closeDrawer(){tStop('dw');S.openLead=null;S.lead=null;$('#dw').innerHTML='';const p=$('#leadPane');if(p)p.innerHTML=paneEmpty()}
async function loadDrawer(){
  const id=S.openLead;if(!id)return;S.dwDue=false;
  const [lr,cr,ar,air,wr,er,hr]=await Promise.all([sb.from('leads').select('*').eq('id',id).maybeSingle(),sb.from('calls').select('*').eq('lead_id',id).order('started_at',{ascending:false}).limit(100),sb.from('activities').select('*').eq('lead_id',id).order('created_at',{ascending:false}).limit(100),sb.from('ai_calls').select('*').eq('lead_id',id).is('call_id',null).order('created_at',{ascending:false}).limit(5),
    sb.from('wa_messages').select('body,created_at').eq('lead_id',id).eq('direction','in').order('created_at',{ascending:false}).limit(40).then(r=>r,()=>({data:[]})),
    sb.from('activities').select('kind,text,data,created_at',{count:'exact'}).eq('lead_id',id).in('kind',['enquiry','created']).order('created_at',{ascending:false}).limit(200).then(r=>r,()=>({data:[],count:0})),
    sb.from('wa_messages').select('direction,body,template_name,status,error,created_at,sender_id').eq('lead_id',id).order('created_at',{ascending:false}).limit(300).then(r=>r,()=>({data:[]}))]);
  if(S.openLead!==id)return;
  if(lr.error){S.dwDue=true;throw lr.error}const l=lr.data;if(!l){closeDrawer();toast('This lead is not available to you.');return}
  S.lead=l;nuLeadBox(l).catch(()=>{});progAsk('dw',l);scrAsk('dw',l);
  const aiOk=aiReady()&&(isMgr()||l.assigned_to===S.me.id)&&!l.dnd;
  const prog=camp(l.campaign_id),det=cDet(prog),lost=l.stage==='lost';
  const old=isOld(l),order=S.cfg.stages.filter(x=>x.id!=='lost').map(x=>x.id==='won'&&old?OLD_ST:x),ci=order.findIndex(x=>x.id===stId(l));   // the last arrow says Converted or Old converted
  const tg=(t,c)=>`<span class="tg ${c||''}">${t}</span>`;
  $('#dwHead').innerHTML=`<div class="dw-title"><h1>${esc(l.name||'Unnamed')}</h1>${prog?`<span class="dw-prog">· ${esc(prog.name)}</span>`:''}</div>
    <div class="dw-tags">${l.priority?tg('● '+esc(l.priority[0].toUpperCase()+l.priority.slice(1)),'tg-'+esc(l.priority)):''}${srcLabel(l)?tg(esc(titleCase(srcLabel(l)))):''}${l.language?tg(esc(l.language)):''}${(l.city||l.state)?tg(esc([l.city,l.state&&l.state!==l.city?l.state:''].filter(Boolean).join(', '))):''}${scrChips(l)}${(l.tags||[]).map(x=>tg(esc(x))).join('')}${l.dnd?tg('Do not contact','tg-hot'):''}${l.contact_only?tg('Contact list'):''}</div>
    <div class="sa-row"><div class="stage-arrows" role="group" aria-label="Stage">${order.map((x,i)=>`<button type="button" class="sa ${lost?'next':i<ci?'done':i===ci?'cur':'next'}" data-act="dwStage" data-v="${esc(x.id)}" aria-pressed="${!lost&&i===ci}" title="${i===ci&&!lost?'Current stage':'Move to '+esc(x.name)}">${esc(x.name)}</button>`).join('')}</div><button type="button" class="sa-lost${lost?' on':''}" data-act="dwStage" data-v="lost" title="${lost?'This lead is lost':'Mark this lead lost'}">${lost?'Lost':'Mark lost'}</button>${old?'':`<button type="button" class="sa-lost" data-act="dwStage" data-v="${OLD}" title="Joined a training with us before: no more follow-ups, not counted as a new conversion">Old converted</button>`}</div>
    ${lost&&l.lost_reason?`<div class="small muted" style="margin-top:6px">Lost: ${esc(l.lost_reason)}</div>`:''}${payStrip(l,'lead')}`;
  const enq=l.last_enquiry_at||l.created_at,days=Math.max(0,Math.floor((now()-ts(enq))/DAY));
  const fuAt=l.next_follow_up_at?ts(l.next_follow_up_at):0,fuLate=fuAt&&fuAt<now()&&!['won','lost'].includes(l.stage);
  const pf=(k,v)=>`<div class="pf"><span class="l">${k}</span><span class="v">${v}</span></div>`;
  $('#dwProf').innerHTML=`<div class="card prof"><div class="prof-top">${avatar(l.name,'lg')}<div style="min-width:0"><h2>${esc(l.name||'Unnamed')}</h2><div class="small muted">Enquired ${esc(fmtDT(enq))}</div><div class="small muted">${esc(titleCase(srcLabel(l))||'Source not set')}</div></div></div>
    <div class="prof-acts">${l.dnd?`<button class="pa pa-call" type="button" disabled title="The customer asked not to be contacted">${ic('phone')}<span>Do not call</span></button>`:`<a class="pa pa-call" href="tel:${esc(normPhone(l.phone))}" data-act="dial" data-p="dw">${ic('phone')}<span>Call</span></a>`}<button class="pa pa-wa" data-act="wa">${ic('msg')}<span>WhatsApp</span></button><button class="pa pa-edit" data-act="editLead">${ic('edit')}<span>Edit</span></button>${aiOk?`<button class="pa pa-ai" data-act="aiOne">${ic('spark')}<span>AI call</span></button>`:`<button class="pa pa-form" data-act="sendForm">${ic('up')}<span>Form</span></button>`}</div>
    ${pf('Phone',`<span class="num dial-phone">${esc(l.phone)}</span><button class="btn sm ghost" data-act="copy" data-v="${esc(l.phone)}" aria-label="Copy the number">${ic('copy')}</button>`)}
    ${l.alt_phone?pf('Alternate phone',`<span class="num">${esc(l.alt_phone)}</span>`):''}
    ${pf('City · Language',esc([[l.city,l.state&&l.state!==l.city?l.state:''].filter(Boolean).join(', '),l.language].filter(Boolean).join(' · '))||'<span class="muted">Not set</span>')}
    ${pf('Program',prog?`<span class="lnk">${esc(prog.name)}</span>`:'<span class="muted">No program yet</span>')}
    ${pf('Telecaller',esc(nameOf(l.assigned_to)))}
    ${pf('Next follow-up',l.next_follow_up_at?`<span class="${fuLate?'prio-hot':''}">${fuLate?'Overdue · ':''}${esc(fmtDT(l.next_follow_up_at))}</span>`:'<span class="muted">Not set</span>')}</div>`;
  {const cl=certLinks(l),img=cl.find(u=>/\.(jpe?g|png|webp|gif)(\?|$)/i.test(u));
   $('#dwBatch').innerHTML=prog&&(det.dates||det.fee||det.course)?`<div class="card batch"><h3>Batch to offer</h3>${img?`<img src="${esc(img)}" alt="Certificate specimen" loading="lazy">`:''}
    <div class="b-t">${esc(det.course||prog.name)}${det.dates?' · '+esc(det.dates):''}</div>
    <div class="small muted">${esc([det.duration,det.timing,det.fee].filter(Boolean).join(' · '))}</div>${det.cert?`<div class="small muted">Certificate: ${esc(det.cert)}</div>`:''}${det.venue?`<div class="small muted">Venue: ${esc(det.venue)}</div>`:''}
    <div class="b-f">${scrChips(l)||'<span class="small muted">Dates and fee not asked yet</span>'}</div>
    <div class="row" style="margin-top:10px;gap:6px"><button class="btn sm" data-act="sendCert">${ic('send')}Send certificate</button><button class="btn sm" data-act="sendForm">${ic('up')}Send form</button></div></div>`:''}
  {const talk=cr.data.reduce((a,c)=>a+(c.connected?(+c.duration||0):0),0);
   const fuTxt=!fuAt?'Not set':fuLate?(()=>{const d=Math.floor((now()-fuAt)/DAY);return d?`${d} day${d>1?'s':''} late`:'Overdue'})():rel(l.next_follow_up_at);
   $('#dwTiles').innerHTML=`<div class="tiles4"><div class="tile t-blue"><span class="l">Days since enquiry</span><b class="v num">${days<1?'Today':days}</b></div><div class="tile t-blue2"><span class="l">Calls made</span><b class="v num">${l.call_count||0}</b></div><div class="tile t-green"><span class="l">Talk time</span><b class="v num">${dur(talk)}</b></div><div class="tile ${fuLate?'t-orange':'t-slate'}"><span class="l">Next follow-up</span><b class="v">${esc(fuTxt)}</b></div></div>`}
  {const SD={yes:['ok','Yes'],next:['mid','Next batch'],no:['no','No']},SF={yes:['ok','Yes'],discuss:['mid','Wants to discuss'],no:['no','No']};
   const taps=(wr.data||[]).filter(m=>/^(interested|not interested|reserve my seat|send payment link|call me( back)?|course details|stop)$/i.test(String(m.body||'').trim())).slice(0,3);
   const lastC=cr.data.find(c=>c.outcome)||cr.data[0];
   const chipOf=(map,v)=>map[v]?`<span class="chip-scr ${map[v][0]}">${map[v][1]}</span>`:'<span class="small muted">Not asked yet</span>';
   $('#dwSig').innerHTML=`<div class="card sig"><h3><span class="sig-ic">${ic('target')}</span>Interest signals</h3><div class="sig-g">
     <div><div class="l">Can attend the dates</div>${chipOf(SD,l.screen_dates)}<div class="l" style="margin-top:10px">Fee${det.fee?' · '+esc(det.fee):''}</div>${chipOf(SF,l.screen_fee)}${l.screen_use?`<div class="l" style="margin-top:10px">Will use the training for</div><div>${esc(l.screen_use)}</div>`:''}</div>
     <div><div class="l">Tapped on WhatsApp</div>${taps.length?taps.map(m=>`<div class="sig-tap">${ic('flag')}<span>${esc(String(m.body).trim())} · ${esc(fmtD(m.created_at))}</span></div>`).join(''):'<span class="small muted">No buttons tapped yet</span>'}</div>
     <div><div class="l">Last call${lastC?` · ${esc(fmtDT(lastC.started_at))} · ${dur(lastC.duration)} · ${esc(callerOf(lastC))}`:''}</div>${lastC?`<div><b>${esc(dispo(lastC.outcome)?.name||'Outcome not logged')}</b>${lastC.note?`<div class="small" style="white-space:pre-wrap;margin-top:2px">${esc(lastC.note)}</div>`:''}</div>`:'<span class="small muted">Not called yet</span>'}</div></div></div>`}
  if(/^incoming call$/i.test(l.source||''))$('#dwHead').insertAdjacentHTML('beforeend',`<div class="card" style="margin-top:12px;padding:10px 12px"><div class="row"><span class="small grow">Added after a phone call. Personal call, not a customer?</span><button class="btn sm" data-act="markPersonal">This is a personal number</button></div></div>`);
  {const sc=scriptFor(l),b=$('#dwScript');if(b)b.innerHTML=sc?`<details class="card" style="margin-top:14px" ${S.scriptOpen?'open':''} data-act="scriptTog"><summary><b>Call script</b> <span class="small muted">· ${esc(sc.title)}</span></summary><div class="script" style="margin-top:8px">${esc(fillTpl(sc.body,l))}</div></details>`:''}
  const f=(k,v)=>`<div><div class="small muted">${k}</div><div>${v||'<span class="muted">—</span>'}</div></div>`;
  $('#dwInfo').innerHTML=`<div class="grid2">
    <label class="field"><span>Stage</span><select class="input" data-lset="stage">${stageOpts(stId(l))}</select></label>
    <label class="field"><span>Priority</span><select class="input" data-lset="priority">${prioOpts(l.priority,'Not set')}</select></label>
    <label class="field"><span>Language</span><select class="input" data-lset="language">${langOpts(l.language||'','Not set')}</select></label>
    <div class="grid2" style="gap:8px"><label class="field"><span>City</span><input class="input" data-lset="city" value="${esc(l.city||'')}" placeholder="Ask on the call" autocomplete="off"></label><label class="field"><span>State</span><input class="input" data-lset="state" list="stList" value="${esc(l.state||'')}" placeholder="Filled from the city" autocomplete="off"></label></div>
    <label class="field"><span>Can attend the dates?</span><select class="input" data-lset="screen_dates">${opt('','Not asked yet',l.screen_dates||'')}${opt('yes','Yes',l.screen_dates)}${opt('next','Not these dates: next batch',l.screen_dates)}${opt('no','No',l.screen_dates)}</select></label>
    <label class="field"><span>Is the fee suitable?</span><select class="input" data-lset="screen_fee">${opt('','Not asked yet',l.screen_fee||'')}${opt('yes','Yes',l.screen_fee)}${opt('discuss','Wants to discuss it',l.screen_fee)}${opt('no','No',l.screen_fee)}</select></label>
    ${isMgr()?`<label class="field"><span>Assigned to</span><select class="input" data-lset="assigned_to">${agentOpts(l.assigned_to||'','Unassigned')}</select></label><label class="field"><span>Campaign</span><select class="input" data-lset="campaign_id">${campOpts(l.campaign_id||'','No campaign')}</select></label>`:f('Assigned to',esc(nameOf(l.assigned_to)))+f('Campaign',esc(camp(l.campaign_id)?.name||''))}
    ${f('Next follow-up',l.next_follow_up_at?esc(fmtDT(l.next_follow_up_at))+` <span class="small muted">(${rel(l.next_follow_up_at)})</span>`:'')}
    ${f('Calls made',`<span class="num">${l.call_count}</span>${l.last_call_at?' · last '+rel(l.last_call_at):''}`)}
    ${f('Alternate phone',esc(l.alt_phone))}${f('Email',esc(l.email))}${f('Company',esc(l.company))}
    ${f('Source',esc(srcLabel(l)))}${adInfo(l)?f('Ad',adInfo(l)):''}${l.screen_use?f('Will use the training for',esc(l.screen_use)):''}${f('Deal value',+l.value?inr(l.value):'')}${f('Added',esc(fmtDT(l.created_at)))}${l.last_enquiry_at&&ts(l.last_enquiry_at)-ts(l.created_at)>36e5?f('Last enquiry',esc(fmtDT(l.last_enquiry_at))):''}${f('Tags',(l.tags||[]).map(t=>`<span class="tag">${esc(t)}</span>`).join(' '))}</div>
    <label class="row" style="margin-top:12px"><input type="checkbox" data-lset="dnd" ${l.dnd?'checked':''}> Do not contact: the customer asked us to stop (blocks calls, AI calls, WhatsApp and nurture)</label>
    ${l.note?`<div style="margin-top:12px"><div class="small muted">Notes</div><div style="white-space:pre-wrap">${esc(l.note)}</div></div>`:''}`;
  const items=[...cr.data.map(c=>({at:ts(c.started_at),c})),...ar.data.map(a=>({at:ts(a.created_at),a})),...air.data.map(x=>({at:ts(x.created_at),x}))].sort((a,b)=>b.at-a.at);
  {const h=$('#dwHist');if(h)h.innerHTML=histCard(l,{enq:er.data||[],calls:cr.data||[],acts:ar.data||[],wa:hr.data||[],ai:air.data||[]});}
  $('#dwTl').innerHTML=items.length?`<div class="timeline">${items.map(it=>{
    if(it.c){const c=it.c,d=dispo(c.outcome);const canLog=!c.outcome&&(isMgr()||c.agent_id===S.me.id);
      return `<div class="tl ${c.connected?'call-ok':'call-no'}"><b>${c.direction==='incoming'?'Incoming':c.direction==='missed'?'Missed':c.direction==='rejected'?'Rejected':'Call'} · ${esc(d?.name||(c.outcome||'Outcome not logged'))}</b> <span class="num small">${dur(c.duration)}</span> ${srcBadge(c.source)}
        ${c.follow_up_at?`<div class="small">Follow-up set for ${esc(fmtDT(c.follow_up_at))}</div>`:''}${c.note?`<div style="white-space:pre-wrap">${esc(c.note)}</div>`:''}
        ${c.recording_path?`<div data-rec="${esc(c.recording_path)}"><button class="btn sm" data-act="playRec" data-v="${esc(c.recording_path)}">${ic('play')}Play recording</button></div>`:''}
        ${c.recording_url?`<audio controls preload="none" src="${esc(c.recording_url)}"></audio>`:''}
        ${c.transcript?`<details class="tx"><summary>Transcript</summary><pre>${esc(c.transcript)}</pre></details>`:''}
        ${canLog?`<div style="margin-top:4px"><button class="btn sm primary" data-act="logPending" data-id="${c.id}">Add outcome</button></div>`:''}
        <div class="meta">${esc(callerOf(c))} · ${esc(fmtDT(c.started_at))}</div></div>`}
    if(it.x)return `<div class="tl"><b>AI call ${esc(it.x.status)}</b>${it.x.error?`<div class="small prio-hot">${esc(it.x.error)}</div>`:''}<div class="meta">${esc(fmtDT(it.x.created_at))}</div></div>`;
    const a=it.a;let txt='';
    if(a.kind==='stage')txt=`Moved from <b>${esc(stage(a.data.from)?.name||a.data.from||'New')}</b> to <b>${esc(stage(a.data.to)?.name||a.data.to)}</b>`;
    else if(a.kind==='assign')txt=a.data.transfer?`Transferred from <b>${esc(nameOf(a.data.from))}</b> to <b>${esc(nameOf(a.data.to))}</b>${a.data.note?' · '+esc(a.data.note):''}`:a.data.to?`Assigned to <b>${esc(nameOf(a.data.to))}</b>`:'Unassigned';
    else if(a.kind==='msg')txt=`Sent ${a.data.channel==='sms'?'SMS':'WhatsApp'} · ${esc(a.text)}`;
    else if(a.kind==='created')txt=`Lead added${a.text?' · '+esc(a.text):''}`;
    else if(a.kind==='ai')txt=esc(a.text);
    else txt=`<div style="white-space:pre-wrap">${esc(a.text)}</div>`;
    return `<div class="tl">${txt}<div class="meta">${esc(nameOf(a.actor_id))} · ${esc(fmtDT(a.created_at))}</div></div>`}).join('')}</div>`:'<p class="muted small">No activity yet.</p>';
}
function pendingModal(callId){
  modal(`<h2>Add call outcome</h2><div style="margin-top:12px">${outcomeForm('pm',true,S.lead)}</div><div class="row" style="margin-top:12px"><button class="btn primary" data-act="savePending" data-id="${callId}">Save</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
}
function leadModal(id){
  const l=id?S.lead:{name:'',phone:'',stage:'new',assigned_to:isMgr()?'':S.me.id,source:'',campaign_id:S.lf.camp&&S.lf.camp!=='_none'?S.lf.camp:'',tags:[]},st0=stId(l),tags0=[...(l.tags||[])],agent0=l.assigned_to||null;   // as they were when the window opened
  modal(`<h2>${id?'Edit lead':'Add lead'}</h2><form id="lForm" style="display:flex;flex-direction:column;gap:12px;margin-top:14px">
  <div class="grid2"><label class="field"><span>Name</span><input class="input" id="fName" value="${esc(l.name)}" required></label><label class="field"><span>Phone</span><input class="input" id="fPhone" value="${esc(l.phone)}" inputmode="tel" required></label>
  <label class="field"><span>Alternate phone</span><input class="input" id="fAlt" value="${esc(l.alt_phone||'')}" inputmode="tel"></label><label class="field"><span>Email</span><input class="input" id="fEmail" type="email" value="${esc(l.email||'')}"></label>
  <label class="field"><span>City</span><input class="input" id="fCity" value="${esc(l.city||'')}"></label><label class="field"><span>State</span><input class="input" id="fState" list="stList" value="${esc(l.state||'')}" placeholder="Filled from the city" autocomplete="off"></label>
  <label class="field" style="grid-column:1/-1"><span>Company</span><input class="input" id="fCompany" value="${esc(l.company||'')}"></label>
  <label class="field"><span>Source${id?'':' *'}</span><select class="input" id="fSource"${id?'':' required'}>${srcOpts(l.source,id?'Not set':'Choose where they came from')}${l.source&&!S.cfg.sources.includes(l.source)?opt(l.source,l.source,l.source):''}</select></label><label class="field"><span>Campaign${id?'':' *'}</span><select class="input" id="fCamp"${id?'':' required'}>${campOpts(l.campaign_id||'',id?'No campaign':'Choose the program')}</select></label>
  <label class="field" id="fSeenBox"${askSeen(l.source)?'':' style="display:none"'}><span>Where did you see us?${id?'':' *'}</span><select class="input" id="fSeen">${opt('',id?'Not set':'Ask the caller','')}${SEEN.map(x=>opt(x,x,seenOf(l))).join('')}</select></label>
  <label class="field" id="fPaperBox"${isPaper(l.source)||seenOf(l)==='Newspaper'?'':' style="display:none"'}><span id="fPaperLbl">Which newspaper?${isPaper(l.source)?' *':''}</span><input class="input" id="fPaper" list="fPaperList" value="${esc(isPaper(l.source)?l.source_detail||'':seenOf(l)==='Newspaper'?String(l.source_detail||'').split(' · ')[1]||'':'')}" placeholder="e.g. Dinamalar, The Hindu" autocomplete="off"><datalist id="fPaperList"></datalist></label>
  ${isMgr()?`<label class="field"><span>Assigned to</span><select class="input" id="fAgent">${agentOpts(l.assigned_to||'','Unassigned')}</select></label>`:''}<label class="field"><span>Stage</span><select class="input" id="fStage">${stageOpts(stId(l))}</select></label>
  <label class="field"><span>Priority</span><select class="input" id="fPrio">${prioOpts(l.priority,'Not set')}</select></label><label class="field"><span>Language</span><select class="input" id="fLang">${langOpts(l.language||'','Not set')}</select></label><label class="field"><span>Deal value (₹)</span><input class="input" id="fValue" type="number" min="0" value="${esc(+l.value||'')}"></label></div>
  <label class="field"><span>Tags (comma separated)</span><input class="input" id="fTags" value="${esc((l.tags||[]).join(', '))}"></label>
  <label class="field"><span>Notes</span><textarea class="input" id="fNote">${esc(l.note||'')}</textarea></label><p id="fMsg" class="small prio-hot"></p>
  <div class="row"><button class="btn primary" type="submit" id="fSave">${id?'Save changes':'Add lead'}</button><button class="btn" type="button" data-act="closeMd">Cancel</button></div></form>`);
  // newspaper names already used, so everyone spells them the same way
  const srcBoxes=()=>{const v=$('#fSource').value,ask=askSeen(v),paper=isPaper(v)||(ask&&$('#fSeen').value==='Newspaper');
    $('#fSeenBox').style.display=ask?'':'none';$('#fPaperBox').style.display=paper?'':'none';$('#fPaperLbl').textContent='Which newspaper?'+(isPaper(v)?' *':'');return paper};
  $('#fSource').onchange=()=>{srcBoxes();if(isPaper($('#fSource').value))$('#fPaper').focus();else if(askSeen($('#fSource').value))$('#fSeen').focus()};
  $('#fSeen').onchange=()=>{if(srcBoxes())$('#fPaper').focus()};
  rpc('newspaper_names').then(n=>{const dl=$('#fPaperList');if(dl)dl.innerHTML=(n||[]).map(x=>`<option value="${esc(x)}">`).join('')}).catch(()=>{});
  $('#lForm').onsubmit=async e=>{e.preventDefault();
    const d={name:$('#fName').value.trim(),phone:normPhone($('#fPhone').value),alt_phone:normPhone($('#fAlt').value),email:$('#fEmail').value.trim(),city:$('#fCity').value.trim(),state:$('#fState').value.trim()||null,company:$('#fCompany').value.trim(),source:$('#fSource').value,campaign_id:$('#fCamp').value||null,stage:$('#fStage').value,priority:$('#fPrio').value,language:$('#fLang').value,value:+$('#fValue').value||0,tags:$('#fTags').value.split(',').map(s=>s.trim()).filter(Boolean),note:$('#fNote').value.trim()};
    if(isMgr())d.assigned_to=$('#fAgent').value||null;else if(!id)d.assigned_to=S.me.id;if(!id&&!d.assigned_to)delete d.assigned_to;
    if(pkey(d.phone).length<6){$('#fMsg').textContent='Enter a valid phone number.';return}
    // a lead added by hand needs both, so reports can say where it came from and which program it is for
    if(!id&&!d.source){$('#fMsg').textContent='Choose the Source: where this person heard about us.';return}
    if(!id&&!d.campaign_id){$('#fMsg').textContent="Choose the Campaign: the program they want. Ask them if you're not sure.";return}
    const sameSrc=!!id&&String(d.source||'').toLowerCase()===String(S.lead.source||'').toLowerCase(),seen=$('#fSeen').value,paper=$('#fPaper').value.trim();
    d.source_detail=isPaper(d.source)?paper:askSeen(d.source)&&seen?(seen==='Newspaper'&&paper?'Newspaper · '+paper:seen):sameSrc?(S.lead.source_detail||''):'';
    if(!id&&askSeen(d.source)&&!seen){$('#fMsg').textContent='Ask the caller where they saw us, and choose it in "Where did you see us?".';$('#fSeen').focus();return}
    if(isPaper(d.source)&&!d.source_detail){$('#fMsg').textContent='Type which newspaper they saw the ad in.';$('#fPaper').focus();return}
    try{
      // one lead per number (supabase/no-duplicates.sql): a number already in Dialpro is updated, never added again.
      // The lookup also finds other telecallers' leads and the contact list, which this person can't see.
      if(!id||pkey(d.phone)!==pkey(S.lead.phone)){const ex=await rpc('lead_lookup',{p_phone:d.phone});
        if(ex&&ex.id!==id){if(id){$('#fMsg').textContent=`${ex.name||'Another lead'} already has this number${ex.agent?` (${ex.agent})`:''}. Two leads can't share a number.`;return}
          return dupLeadModal(ex,d)}}
      if(id){const {data:c}=await R(sb.from('leads').select('id,stage,tags').eq('id',id).maybeSingle());if(!c){closeModal();return toast('This lead is not available to you.')}
        // Status, tags and caller: only what was changed in this window is written, on top of what they are now. The phone app or somebody else may have changed them while it was open
        const has=c.tags||[],gone=tags0.filter(t=>!d.tags.includes(t)),more=d.tags.filter(t=>!tags0.includes(t)),tags=[...has.filter(t=>!gone.includes(t)),...more.filter(t=>!has.includes(t))],bare=tags.filter(t=>t!==OLD_TAG);
        const ol={...S.lead,campaign_id:d.campaign_id||S.lead.campaign_id},was=stId(c);let to=d.stage===st0?was:d.stage,why=null,un=false,out=false;delete d.stage;delete d.tags;
        if(isMgr()&&(d.assigned_to||null)===agent0)delete d.assigned_to;
        if(to==='won'&&was==='won'&&more.includes(OLD_TAG))to=OLD;   // the tag typed by hand means the status
        if(to==='lost'&&was!=='lost'&&S.hasLost){const r=await askLost(1,ol);if(r===null)to=was;else if(typeof r==='object'){to=r.stage;d.campaign_id=ol.campaign_id;un=!!r.unreach}else why=r}
        if(to!==was&&!(await scrOk(ol,to)))to=was;
        if(to===OLD&&was==='won'){out=await askUncount(ol);if(out===null)to=was}
        if(to!==was&&(to===OLD||(to==='won'&&has.includes(OLD_TAG))))await saveOld([{id,stage:c.stage,tags:has.includes(OLD_TAG)?[...bare,OLD_TAG]:bare}],to,out);
        else{if(to!==was)d.stage=to;if(gone.length||more.length)d.tags=to===OLD?[...bare,OLD_TAG]:to==='won'?bare:tags}
        await R(sb.from('leads').update(d).eq('id',id));if(d.stage)await addActivity(id,'stage','',{from:stHist(c),to});if(why)await rpc('set_lost_reason',{p_lead:id,p_reason:why});if(un)await markUnreach([id]);if('assigned_to' in d)await addActivity(id,'assign','',{to:d.assigned_to||''});closeModal();toast('Lead updated');loadDrawer()}
      else{d.created_by=S.me.id;if(d.stage===OLD){d.stage='won';d.tags=[...d.tags.filter(t=>t!==OLD_TAG),OLD_TAG]}
        const {data}=await R(sb.from('leads').insert(d).select('id').single());
        if(stId(d)==='won')await addActivity(data.id,'stage','',{from:'new',to:'won',added:true}).catch(()=>{});   // added as Converted: a conversion like any other (the reports count these entries)
        /* a language this person doesn't take: the database has handed the lead on (supabase/no-lang.sql) */
        if(!isMgr()&&refuses(S.me.id,d.campaign_id,d.language)){closeModal();toast(`Lead added. It went to a caller who takes ${refused(S.me.id,d.campaign_id,d.language)} leads.`);if(S.view==='leads')V.leads.load();return}
        await addActivity(data.id,'created',d.source);closeModal();toast('Lead added');openLead(data.id);if(S.view==='leads')V.leads.load()}
    }catch(err){fail(err)}
  };
}
/* A number already in Dialpro: show that lead and let the person change its status there, even when it is another
   telecaller's (it stays theirs, and a note says who changed it). What was typed fills only details the lead lacks. */
function dupLeadModal(ex,d){
  const was=stId(ex),co=!!ex.contact_only,mine=ex.can_open||co,gone=!co&&S.team.some(m=>m.id===ex.assigned_to&&!m.active);
  modal(`<h2>${co?'This number is in the contact list':'This number is already a lead'}</h2>
  <p class="small muted" style="margin-top:-6px">${co?'It came from old data and is nobody’s lead yet. Update it to make it your lead.':'A number can be added only once. Update this lead instead of adding a new one.'}</p>
  <div class="card" style="margin-top:12px;padding:12px 14px"><b>${esc(ex.name||'No name')}</b> <span class="muted">${esc(ex.phone||'')}</span>
    <div class="small" style="margin-top:6px;line-height:1.7">Status: <b>${esc(stage(was)?.name||ex.stage||'')}</b><br>${co?'Not assigned to anyone yet':`With: <b>${esc(ex.agent||'nobody yet')}</b>${gone?' (left the team)':''}`}<br>Program: ${esc(ex.program||'not set')}<br>Source: ${esc(srcLabel(ex)||'not set')} · added ${esc(fmtD(ex.created_at))}</div></div>
  <label class="field" style="margin-top:12px"><span>Change its status</span><select class="input" id="dxStage">${(mine?stagesX():S.cfg.stages.map(s=>s.id==='won'&&was===OLD?OLD_ST:s)).map(s=>opt(s.id,s.name,was)).join('')}</select></label>
  <p class="small muted" style="margin-top:6px">The program, source, city, state, email and language you typed are added only where this lead has none.${!co&&!ex.can_open?(gone?' With an open status it goes to you, or to a caller who takes its language.':` It stays with ${esc(ex.agent||'its telecaller')}.`):''}</p>
  <p id="dxMsg" class="small prio-hot"></p>
  <div class="row" style="margin-top:8px"><button class="btn primary" id="dxSave">${co?'Make it my lead':'Update this lead'}</button>${ex.can_open?'<button class="btn" id="dxOpen">Open lead</button>':''}<button class="btn" data-act="closeMd">Cancel</button></div>`);
  if($('#dxOpen'))$('#dxOpen').onclick=()=>{closeModal();openLead(ex.id)};
  $('#dxSave').onclick=async()=>{
    let to=$('#dxStage').value,un=false;const btn=$('#dxSave');
    const patch={name:d.name,source:d.source,source_detail:d.source_detail||'',campaign_id:d.campaign_id||'',city:d.city,email:d.email,language:d.language};
    if(co&&isMgr()&&d.assigned_to)patch.assigned_to=d.assigned_to;
    const exl={...ex,campaign_id:d.campaign_id||ex.campaign_id||null};
    if(to==='lost'&&ex.stage!=='lost'&&S.hasLost){const r=await askLost(1,exl);if(r===null)to=was;else if(typeof r==='object'){to=r.stage;patch.campaign_id=exl.campaign_id||'';un=!!r.unreach}else patch.lost_reason=r}
    if(to!==was&&!(await scrOk(exl,to)))to=was;
    const old=to!==was&&(to===OLD||(was===OLD&&to==='won'));   // the database function knows only the real stages: this page saves Old converted itself
    if(btn)btn.disabled=true;
    try{const r=await rpc('lead_update_existing',{p_lead:ex.id,p_stage:to===was||old?null:to,p_patch:patch});if(old&&r.can_open)await changeStage({...ex,stage:r.stage},to);if(un)await markUnreach([ex.id]).catch(()=>{});closeModal();
      toast(old&&!r.can_open?`The lead went to ${r.agent||'another telecaller'}, who can mark it ${stage(to).name}.`:r.can_open?'Lead updated':`Status updated. The lead stays with ${r.agent||'its telecaller'}.`);
      if(r.can_open)openLead(r.id);if(S.view==='leads')V.leads.load()}
    catch(err){if(btn)btn.disabled=false;fail(err)}};
}
/* The best call script for a lead: program + language, program, course + language, course, the program's own script (Campaigns), language, general */
function scriptFor(l){const c=camp(l.campaign_id),co=courseOf(c),lang=(l.language||'').toLowerCase();let best=null,bs=-1;
  for(const x of S.cfg.scripts||[]){if(!(x.body||'').trim())continue;if(x.campaign_id&&x.campaign_id!==l.campaign_id)continue;if(x.course&&x.course!==co)continue;if(x.language&&x.language.toLowerCase()!==lang)continue;
    const sc=(x.campaign_id?8:x.course?4:0)+(x.language?2:0);if(sc>bs){bs=sc;best=x}}
  if(best&&bs>=4)return{title:best.name||'Call script',body:best.body};
  if(c&&(c.script||'').trim())return{title:c.name,body:c.script};
  return best?{title:best.name||'Call script',body:best.body}:null}
/* A campaign's course details (Campaigns → Edit): filled into scripts and messages as {course}, {fee} … */
const CDET=[['course','Course name','e.g. Gold Audit and Appraisal'],['fee','Course fee','e.g. Rs. 25,000 including GST'],['duration','Duration','e.g. 2 full days'],['timing','Class timing','e.g. 11 am to 5 pm'],['dates','Dates','e.g. 7 and 8 November 2026'],['venue','Venue','Hall name and full address'],['cert','Certificate given by','e.g. MSME Technology Development Centre, Chennai – or GJSCI'],['specimen','Certificate specimen (image)','File in the media folder, e.g. media/certificate-msme.jpg, or a full link. Several: separate with spaces'],['payment','How to pay','e.g. QR on the MSME website link, or DD in the name of “Director, MSME TDC Chennai”'],['video','Training video (YouTube link)','https://youtu.be/… – sent on WhatsApp after an enquiry'],['ai_name','Name the AI caller uses','e.g. Divya – said where a Bolna agent prompt has {agent}']];
const cDet=c=>(c&&c.details&&typeof c.details==='object')?c.details:{};
const courseOf=c=>cDet(c).course||'';
const courses=()=>[...new Set(S.campaigns.map(courseOf).filter(Boolean))].sort();
/* First name for a greeting, '' when there is no real name ("New caller 1234", "Unnamed", ".", an email address, a saying, a company).
   The WhatsApp function has the same rule (firstNameOf). */
const NO_NAME=/^(whatsapp|new caller|unnamed|unknown|no name|hi|hello|ok|yes|no)[\s\d]*$|\S@\S|\b(my|is|am|the|love|life|family|army|number|rules?|work|namah|business|group|marketing|school|college|estate|jewel\w*|gold|limited|ltd|pvt|enterprises?|traders?|company|computers?|engineering|management|stores?|shop|fashions?|finance|bank|services|solutions|academy|institute)\b/i;
function firstName(n){n=String(n||'').normalize('NFKC').trim();if(NO_NAME.test(n))return'';
  const p=n.split(/[\s.]+/).map(w=>w.replace(/(\p{L})\d.*$/u,'$1').replace(/[^\p{L}\p{M}\u200c\u200d'-]|[\ufe00-\ufe0f]/gu,'').replace(/^\P{L}+|['\u200c\u200d-]+$/gu,'')).filter(w=>w.length>1&&!/^(dr|mr|mrs|ms|miss|prof|adv|advocate|er|ca|smt)$/i.test(w));
  return p.find(w=>w.length>2)||p[0]||''}
function tplVars(l){const c=camp(l.campaign_id),d=cDet(c),first=firstName(l.name)||'there';
  return{first_name:first,name:first,program:c?.name||'',course:d.course||c?.name||'',fee:d.fee||'',duration:d.duration||'',timing:d.timing||'',dates:d.dates||'',venue:d.venue||'',certificate:d.cert||'',payment:d.payment||'',video:d.video||'',city:l.city||'',agent:S.me.name||'our team',company:S.cfg.company||'',phone:l.phone||''}}
function fillTpl(b,l){const v=tplVars(l);return String(b).replace(/\{(first_name|name|program|course|fee|duration|timing|dates|venue|certificate|payment|video|city|agent|company|phone)\}/g,(_m,k)=>v[k])}
// a saved reply with {video} is only offered for programs that have a training video
const tplFits=(t,l)=>!/\{video\}/.test(t.body||'')||!!(l&&cDet(camp(l.campaign_id)).video);
const TPLHELP='{first_name}, {course}, {fee}, {duration}, {timing}, {dates}, {venue}, {certificate}, {payment}, {video}, {city}, {program}, {agent} and {company}';
function msgModal(){
  const l=S.lead;if(!l)return;const ph=normPhone(l.phone);
  modal(`<h2>Message ${esc(l.name)}</h2><p class="muted small">Opens WhatsApp or your SMS app with the message filled in.</p><div class="list" style="margin-top:12px">
  ${S.cfg.templates.filter(t=>tplFits(t,l)).map(t=>{const txt=fillTpl(t.body,l);const href=t.channel==='sms'?`sms:${ph}?body=${encodeURIComponent(txt)}`:waLink(ph,txt);return `<div class="li" style="flex-direction:column;align-items:stretch"><div class="row"><b>${esc(t.name)}</b><span class="pill">${t.channel==='sms'?'SMS':'WhatsApp'}</span><span class="spacer"></span><a class="btn sm ${t.channel==='sms'?'':'call'}" href="${esc(href)}" target="_blank" rel="noopener" data-act="msgSent" data-v="${esc(t.name)}" data-p="${t.channel}">Open ${t.channel==='sms'?'SMS':'WhatsApp'}</a><button class="btn sm" data-act="copy" data-v="${esc(txt)}">${ic('copy')}Copy</button></div><div class="small muted">${esc(txt)}</div></div>`}).join('')}
  <div class="li"><b class="grow">Blank WhatsApp chat</b><a class="btn sm" href="${esc(waLink(ph))}" target="_blank" rel="noopener">Open WhatsApp</a></div></div>`);
}

/* ---------- calling mode ---------- */
function queueQuery(select='id',opts){
  const d=S.dialSetup;let q=sb.from('leads').select(select,opts).not('stage','in','(won,lost)').eq('dnd',false);if(S.hasContacts)q=q.eq('contact_only',false);
  if(d.camp)q=q.eq('campaign_id',d.camp);
  if(!isMgr()||d.who==='me')q=q.eq('assigned_to',S.me.id);
  if(d.queue==='fresh')q=q.eq('call_count',0);
  else if(d.queue==='due')q=q.lt('next_follow_up_at',iso(endToday()));
  else q=q.or(`last_call_at.is.null,last_call_at.lt.${iso(sod(now()))}`);
  return q;
}
async function startDialer(ids){if(!ids.length)return toast('No leads to call in this list');S.dialer={ids,i:0,saved:0,conn:0,skipped:0,start:now()};S.pick.dc=null;go('dialer')}
V.dialer={live:false,mount(){
  const D=S.dialer;
  if(!D){const d=S.dialSetup;
    return head('Calling mode','One lead at a time: call, pick the outcome, set the follow-up, next.')+`<div class="card" style="max-width:640px"><h2>Build your calling list</h2><div style="display:flex;flex-direction:column;gap:12px">
    <label class="field"><span>Campaign</span><select class="input" id="dsC">${campOpts(d.camp,'All campaigns')}</select></label>
    <div class="field"><span>Who to call</span><div class="row">${[['fresh','New leads, never called'],['due','Follow-ups due today'],['open','All open leads not called today']].map(([v,l])=>`<button class="chip-toggle" data-act="dsQ" data-v="${v}" aria-pressed="${d.queue===v}">${l}</button>`).join('')}</div></div>
    ${isMgr()?`<label class="field"><span>Whose leads</span><select class="input" id="dsW">${opt('me','Leads assigned to me',d.who)}${opt('all','All leads',d.who)}</select></label>`:''}
    <label class="field"><span>Order</span><select class="input" id="dsO">${opt('old','Oldest first',d.order)}${opt('new','Newest first',d.order)}${opt('hot','Hot leads first',d.order)}</select></label>
    <div class="row"><button class="btn call lg" data-act="dStart" id="dStartBtn" disabled>${ic('phone')}Counting leads…</button></div>
    <p class="small muted">Tip: on a phone, the Dialbook Android app logs calls and recordings for you automatically.</p></div></div>`}
  if(D.i>=D.ids.length)return head('Calling mode','List finished')+`<div class="card" style="max-width:560px"><h2>List done</h2><div class="grid3" style="margin:12px 0"><div><div class="small muted">Calls logged</div><b class="num" style="font-size:1.6rem">${D.saved}</b></div><div><div class="small muted">Connected</div><b class="num" style="font-size:1.6rem">${D.conn}</b></div><div><div class="small muted">Skipped</div><b class="num" style="font-size:1.6rem">${D.skipped}</b></div></div><p class="muted small">Time in session: ${dur((now()-D.start)/1000)}</p><div class="row"><button class="btn primary" data-act="dEnd">Build another list</button><button class="btn" data-act="nav" data-v="followups">See follow-ups</button></div></div>`;
  return head('Calling mode',`Lead ${D.i+1} of ${D.ids.length} · ${D.saved} logged`,`<button class="btn" data-act="dEnd">End session</button>`)+`<div class="progress" style="margin-bottom:16px"><div style="width:${D.i/D.ids.length*100}%"></div></div><div id="vb">${loadingHTML}</div>`;
},async load(){
  const D=S.dialer;
  if(!D){const {count}=await R(queueQuery('id',{count:'exact',head:true}));const b=$('#dStartBtn');if(b){b.innerHTML=`${ic('phone')}Start calling ${Math.min(count,500)} leads`;b.disabled=!count}return}
  if(D.i>=D.ids.length)return;
  const rv=S.rv;const id=D.ids[D.i];
  const [lr,cr]=await Promise.all([sb.from('leads').select('*').eq('id',id).maybeSingle(),sb.from('calls').select('*').eq('lead_id',id).order('started_at',{ascending:false}).limit(5)]);
  if(rv!==S.rv)return;
  const l=lr.data;if(!l){D.i++;render();return}
  S.dialLead=l;const c=camp(l.campaign_id);const vb=$('#vb');if(!vb)return;
  vb.innerHTML=`<div class="dialer"><div class="dial-card">
    <div class="row">${stagePill(stId(l))}${prioLabel(l.priority)}${scrChips(l)}<span class="spacer"></span><span class="small muted">${esc([srcLabel(l),c?.name,l.city].filter(Boolean).join(' · '))}</span></div>
    <div class="dial-name" style="margin-top:8px">${esc(l.name||'Unnamed')}</div><div class="dial-phone">${esc(l.phone)}</div>
    ${l.call_count?`<div class="small muted">Called ${l.call_count} time${l.call_count>1?'s':''} · last: ${esc(dispo(l.last_outcome)?.name||'')} ${rel(l.last_call_at)}</div>`:'<div class="small muted">First call</div>'}
    <div class="row" style="margin-top:14px"><a class="btn call lg" href="tel:${esc(normPhone(l.phone))}" data-act="dial" data-p="dc">${ic('phone')}Call now</a><button class="btn" data-act="waDial">${ic('msg')}WhatsApp</button><button class="btn" data-act="copy" data-v="${esc(l.phone)}">${ic('copy')}Copy</button><button class="btn ghost" data-act="dSkip">${ic('skip')}Skip</button></div>
    <div class="row" style="margin:16px 0 4px;align-items:baseline"><span class="timer" id="dcBig">00:00</span><span class="small muted">the timer starts when you tap Call now</span></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">${outcomeForm('dc',false,l)}
    <div class="row" style="margin-top:14px"><button class="btn primary lg" data-act="saveCall" data-p="dc">Save and next lead</button><button class="btn" data-act="lead" data-id="${l.id}">Full details</button></div></div>
  <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
    ${(()=>{const sc=scriptFor(l);return `<div class="card"><h2>Call script${sc?' · '+esc(sc.title):''}</h2><div class="script">${sc?esc(fillTpl(sc.body,l)):'No script for this lead yet. Add one in Settings → Call scripts (by program and language), or under Campaigns → Edit.'}</div></div>`})()}
    ${l.note?`<div class="card"><h2>About this lead</h2><p style="white-space:pre-wrap;margin:0">${esc(l.note)}</p></div>`:''}
    <div class="card"><h2>Recent calls</h2>${cr.data.length?cr.data.map(x=>`<div class="small" style="margin-bottom:8px"><b>${esc(dispo(x.outcome)?.name||'Outcome not logged')}</b> · ${dur(x.duration)} ${srcBadge(x.source)}<div class="muted">${esc(callerOf(x))} · ${esc(fmtDT(x.started_at))}</div>${x.note?`<div>${esc(x.note)}</div>`:''}</div>`).join(''):'<p class="muted small">No calls yet.</p>'}</div></div></div>`;
}};
async function saveCall(p){
  const leadId=p==='dc'?S.dialLead?.id:S.openLead;if(!leadId)return;
  const o=readOutcome(p);if(!o.outcome)return toast('Pick a call outcome first');
  if(progMissing(o))return toast(progMissing(o));
  if(scrMissing(o))return toast(scrMissing(o));
  let why=null,un=false;if(lostDispo(o.outcome)){why=await askLost(1,p==='dc'?S.dialLead:S.lead);if(why===null)return;if(typeof why==='object'){un=!!why.unreach;lostToOutcome(o,why);why=null}}
  tStop(p);
  try{await logManualCall(leadId,o);if(why&&S.hasLost)await rpc('set_lost_reason',{p_lead:leadId,p_reason:why});if(un)await markUnreach([leadId]);await saveProg(leadId,o);await saveScr(leadId,o)}catch(e){return fail(e)}
  toast('Call saved'+(o.fu?' · follow-up '+fmtDT(o.fu):''));
  if(p==='dc'){const D=S.dialer;D.saved++;if(dispo(o.outcome)?.connected)D.conn++;D.i++;S.pick.dc=null;render()}
  else{S.pick.dw=null;$$('#dw .dispo').forEach(b=>b.setAttribute('aria-pressed','false'));$('#dwDur').value='00:00';$('#dwNote').value='';$('#dwFu').value='';const sx=$('#dwScr');if(sx){sx.removeAttribute('data-d');sx.removeAttribute('data-f')}loadDrawer()}
}

/* ---------- import / export ---------- */
const FIELDS=[['alt_phone','Alternate phone',/alt|alternate|second|other/i],['email','Email',/mail/i],['company','Company',/company|business|firm|organi[sz]ation/i],['phone','Phone (required)',/phone|mobile|contact.?n|number|whatsapp|cell/i],['name','Name',/name|customer|contact|lead/i],['state','State',/\bstate\b|province/i],['city','City',/city|location|place|area|town|district/i],['source','Source',/source|platform|channel/i],['campaign','Campaign (program name)',/campaign|program|batch/i],['tags','Tags',/\btags?\b|product|interest|course|service/i],['note','Notes',/note|remark|comment|message|requirement|query/i],['value','Deal value',/value|amount|budget|price/i],['language','Language',/lang|bhasha/i]];
function parseCSV(text){
  const first=text.split(/\r?\n/)[0]||'';const cnt=c=>(first.match(new RegExp(c,'g'))||[]).length;const dl=cnt(';')>cnt(',')?';':cnt('\t')>cnt(',')?'\t':',';
  const rows=[];let row=[],f='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}
    else if(c==='"')q=true;else if(c===dl){row.push(f);f=''}
    else if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;row.push(f);rows.push(row);row=[];f=''}else f+=c}
  if(f||row.length){row.push(f);rows.push(row)}
  return rows.filter(r=>r.some(x=>String(x).trim()));
}
function loadXLSX(){return new Promise((res,rej)=>{if(window.XLSX)return res(window.XLSX);const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';s.onload=()=>res(window.XLSX);s.onerror=()=>rej(new Error('Could not load the Excel reader. Save the file as CSV and try again.'));document.head.appendChild(s)})}
function importModal(){
  modal(`<h2>Import leads</h2><p class="muted small">Upload an Excel (.xlsx) or CSV file with column names in the first row. There is no limit on how many leads you keep.</p>
  <label class="field" style="margin-top:14px"><span>File</span><input class="input" type="file" id="impFile" accept=".csv,.xlsx,.xls,.txt"></label><p id="impMsg" class="small muted"></p>
  <details style="margin-top:8px"><summary class="small">Or paste rows from Excel</summary><textarea class="input" id="impPaste" rows="5" placeholder="Name, Phone, City&#10;Asha Rao, 9876543210, Pune"></textarea><button class="btn sm" data-act="impPaste" style="margin-top:6px">Use pasted rows</button></details>`);
  $('#impFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;$('#impMsg').textContent='Reading '+file.name+'…';
    try{let rows;if(/\.xlsx?$/i.test(file.name)){const X=await loadXLSX();const wb=X.read(await file.arrayBuffer(),{type:'array'});rows=X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{header:1,raw:false,defval:''})}else rows=parseCSV(await file.text());
      rows=rows.filter(r=>r.some(x=>String(x).trim()));if(rows.length<2)throw new Error('That file needs a header row and at least one lead.');mapStep(rows)}
    catch(err){$('#impMsg').textContent=err.message}};
}
function mapStep(rows){
  const hdr=rows[0].map(h=>String(h).trim());const body=rows.slice(1);S.imp={hdr,body};const used=new Set();const guess={};
  const EXACT={name:/^(full[ _]?name|name|customer name|lead name)$/i,phone:/^(phone[ _]?number|phone|mobile( number)?|whatsapp( number)?)$/i,campaign:/^campaign[ _]?name$|^campaign$|^program$/i,city:/^city$/i,state:/^state$/i,source:/^(source|platform)$/i,email:/^e-?mail$/i,language:/^(preferred_)?language\??$/i};
  for(const k of Object.keys(EXACT)){const i=hdr.findIndex((h,j)=>!used.has(j)&&EXACT[k].test(h));if(i>=0){guess[k]=i;used.add(i)}}
  for(const[k,,re]of FIELDS){if(guess[k]!==undefined)continue;const i=hdr.findIndex((h,j)=>!used.has(j)&&re.test(h)&&!/(^|_)(id|ad_name|adset_name|form_name|url)$/i.test(h)&&!/\?\s*$/.test(h));if(i>=0){guess[k]=i;used.add(i)}}
  if(guess.phone===undefined){const i=hdr.findIndex((h,j)=>!used.has(j)&&body.slice(0,5).some(r=>pkey(r[j]).length===10));if(i>=0)guess.phone=i}
  const colOpts=sel=>opt('','— skip —',sel===undefined?'':sel)+hdr.map((h,i)=>opt(i,h||'Column '+(i+1),sel)).join('');
  const order=['name','phone',...FIELDS.map(f=>f[0]).filter(k=>k!=='name'&&k!=='phone')];
  modal(`<h2>Match your columns</h2><p class="muted small">${body.length} rows found.</p>
  <div class="grid2" style="margin-top:12px">${order.map(k=>{const f=FIELDS.find(x=>x[0]===k);return `<label class="field"><span>${f[1]}</span><select class="input imap" data-k="${k}">${colOpts(guess[k])}</select></label>`}).join('')}</div>
  <h3 style="margin-top:16px">Import options</h3><div class="grid2" style="margin-top:8px">
  <label class="field"><span>Add to campaign</span><select class="input" id="iCamp">${campOpts(S.lf.camp&&S.lf.camp!=='_none'?S.lf.camp:'','No campaign')}</select></label>
  <label class="field"><span>Source (if the file has none)</span><select class="input" id="iSrc">${srcOpts('Excel import','Not set')}</select></label>
  <label class="field"><span>Assign to</span><select class="input" id="iAssign">${isMgr()?(S.hasContacts?opt('_contacts','Don’t assign: contact list for messages only (old data)'):'')+(S.cfg.assignment?.enabled?opt('','Use assignment rules (language, source…)'):'')+opt('rr','Share equally among telecallers')+opt('',S.cfg.assignment?.enabled?'Leave unassigned (rules still apply)':'Leave unassigned')+agents().map(m=>opt(m.id,m.name)).join(''):opt(S.me.id,'Me')}</select></label>
  <label class="field"><span>Duplicates</span><select class="input" id="iDup">${opt('skip','Skip numbers already in the CRM')}${isMgr()?opt('update','Update numbers already in the CRM: new enquiry today, history kept'):''}</select></label></div>
  <p id="iMsg" class="small muted" style="margin-top:12px"></p><div class="row"><button class="btn primary" data-act="impRun" id="iRun">Import leads</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
  const upd=()=>{const r=prepImport();$('#iMsg').textContent=`${r.list.length} rows ready${r.dupFile?`, ${r.dupFile} repeated numbers in the file skipped`:''}${r.bad?`, ${r.bad} rows without a valid phone skipped`:''}. Numbers already in the CRM are checked when you import.`};
  $$('.imap,#iDup').forEach(s=>s.onchange=upd);upd();
}
function prepImport(){
  const m={};$$('.imap').forEach(s=>{if(s.value!=='')m[s.dataset.k]=+s.value});
  const skip=$('#iDup').value!=='keep';const list=[];let dupFile=0,bad=0;const seen=new Set();
  for(const r of S.imp.body){const g=k=>m[k]===undefined?'':String(r[m[k]]??'').trim();const ph=normPhone(g('phone'));const k=pkey(ph);
    if(k.length<6){bad++;continue}if(skip&&seen.has(k)){dupFile++;continue}seen.add(k);
    let note=g('note'),language=g('language');
    // form questions (columns ending with "?") go into the notes, e.g. "your profession: jewellery business"
    const qa=S.imp.hdr.map((h,j)=>[h,j]).filter(([h,j])=>/\?\s*$/.test(h)&&!Object.values(m).includes(j)&&String(r[j]??'').trim()).map(([h,j])=>`${h.replace(/[_?]+/g,' ').trim()}: ${String(r[j]).replace(/_/g,' ').replace(/\uFFFD/g,'').replace(/\s+/g,' ').trim()}`);
    if(qa.length)note=[note,...qa].filter(Boolean).join('\n');
    language=language.replace(/_/g,' ').trim();if(language)language=language[0].toUpperCase()+language.slice(1).toLowerCase();
    // a Notes cell that is just a language name ("Telugu") is used as the language
    if(!language&&note&&(S.cfg.languages||[]).some(x=>x.toLowerCase()===note.toLowerCase())){language=note;note=''}
    const cn=g('campaign').toLowerCase();const campaign_id=cn?(S.campaigns.find(c=>c.name.trim().toLowerCase()===cn)?.id||null):null;
    const src0=g('source');const source=/^fb$|^facebook$/i.test(src0)?'Facebook':/^ig$|^instagram$/i.test(src0)?'Instagram':src0;
    list.push({name:g('name')||'Unnamed',phone:ph,alt_phone:normPhone(g('alt_phone')),email:g('email'),city:g('city'),state:g('state')||null,company:g('company'),source,tags:g('tags')?g('tags').split(/[,;|]/).map(s=>s.trim()).filter(Boolean):[],note,language,value:+(g('value').replace(/[^\d.]/g,''))||0,campaign_id})}
  return{list,dupFile,bad};
}
async function runImport(btn){
  let {list}=prepImport();if(!list.length)return toast('Nothing to import');
  const cid=$('#iCamp').value||null,src=$('#iSrc').value,as=$('#iAssign').value,mode=$('#iDup').value,skip=mode!=='keep';
  btn.disabled=true;let dups=0,updated=0;
  try{
    if(skip){btn.textContent='Checking duplicates…';const exist=new Set();
      for(const c of chunk(list.map(l=>pkey(l.phone)),300)){(await rpc('existing_phone_keys',{p_keys:c})||[]).forEach(k=>exist.add(k))}
      const old=list.filter(l=>exist.has(pkey(l.phone)));list=list.filter(l=>!exist.has(pkey(l.phone)));dups=old.length;
      if(mode==='update'&&old.length){
        // same changes for many numbers are sent together
        const groups=new Map();
        for(const l of old){const patch={};const c=l.campaign_id||cid;if(c)patch.campaign_id=c;if(l.source)patch.source=l.source;if(l.language)patch.language=l.language;
          if(!Object.keys(patch).length)continue;const key=JSON.stringify(patch);if(!groups.has(key))groups.set(key,{patch,keys:[]});groups.get(key).keys.push(pkey(l.phone))}
        for(const {patch,keys} of groups.values())for(const c of chunk(keys,200)){await R(sb.from('leads').update(patch).in('phone_key',c));btn.textContent=`Updating… ${updated}`}
        // every existing number in the file counts as a new enquiry today: due for a call today, history kept
        const oldKeys=[...new Set(old.map(l=>pkey(l.phone)))];const notes=new Map(old.map(l=>[pkey(l.phone),l]));
        for(const c of chunk(oldKeys,200)){
          const {data:ex}=await R(sb.from('leads').select('id,phone_key,stage').in('phone_key',c));
          await R(sb.from('leads').update({next_follow_up_at:iso(now()),contact_only:false}).in('phone_key',c).neq('stage','won'));
          const acts=ex.map(x=>{const l=notes.get(x.phone_key)||{};return{lead_id:x.id,actor_id:S.me.id,kind:'enquiry',text:'Enquired again'+(l.source?' via '+l.source:'')+' (import)'+(l.note?': '+l.note.replace(/\n/g,' · ').slice(0,400):''),data:{source:l.source||src||'Import'}}});
          if(acts.length)await R(sb.from('activities').insert(acts));updated+=ex.length;btn.textContent=`Updating… ${updated}`}
        dups=Math.max(0,dups-updated)}}
    const pool=callers();
    const contacts=as==='_contacts';
    const turn=as==='rr'?shareOut(list.map(d=>({campaign_id:d.campaign_id||cid,language:d.language})),pool.map(m=>m.id)):[];
    const rows=list.map((d,i)=>{const r={...d,source:d.source||src,campaign_id:d.campaign_id||cid,created_by:S.me.id,assigned_to:contacts?null:as==='rr'?turn[i]:(as||null)};if(contacts)r.contact_only=true;if(!r.assigned_to)delete r.assigned_to;return r});
    let done=0;for(const c of chunk(rows,500)){await R(sb.from('leads').insert(c));done+=c.length;btn.textContent=`Importing… ${done}/${rows.length}`}
    closeModal();toast(`${rows.length} ${contacts?'contacts added to the contact list':'leads imported'}${updated?`, ${updated} existing leads updated`:''}${dups?`, ${dups} already in the CRM skipped`:''}`);if(contacts)S.lf.fu='contacts';go('leads');
  }catch(e){btn.disabled=false;btn.textContent='Import leads';fail(e)}
}
const csvCell=v=>{v=v==null?'':String(v);return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
function saveCSVRaw(name,rows){const csv='﻿'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1000)}
// Reports download as formatted Excel (navy header with filters, banded rows, Sl No, phone numbers kept as text).
// Files meant for importing elsewhere (e.g. Interakt) use saveCSVRaw.
const XL={navy:'FF1F2D4F',band:'FFF2F4F8',line:'FFD5DBE5',white:'FFFFFFFF',total:'FFDCE6F2',font:'Poppins',size:10};
// Downloads show programs short: "Gold Appraisal Training - Chennai" → "GAC Chennai", "Gold Audit and Appraisal – Mysuru" → "GAA Mysuru",
// "Solar Power Installation Training - Trichy" → "SPI Trichy", "GJSCI GAC - Chennai" → "GJSCI GAC Chennai". Other text is left as it is.
function shortProg(v){const s=String(v??''),m=s.match(/^(.+?)\s+[-–—]\s+(.+)$/);if(!m)return v;const c=m[1].trim(),city=m[2].trim();
  const k=/^gold\s+appraisal(\s+training)?$/i.test(c)?'GAC':/^gold\s+audit\s+(and|&)\s+appraisal(\s+training)?$/i.test(c)?'GAA':/^solar\s+power\s+installation(\s+training)?$/i.test(c)?'SPI':/^gjsci\s+gac$/i.test(c)?'GJSCI GAC':'';
  return k?k+' '+city:v}
const progRank=x=>{const t=String(shortProg(x));return x==='No program'?9:/^GAC /.test(t)?0:/^GAA /.test(t)?1:/^SPI /.test(t)?2:/^GJSCI /.test(t)?3:5};
const progSort=list=>list.slice().sort((a,b)=>progRank(a)-progRank(b)||String(shortProg(a)).localeCompare(String(shortProg(b))));
function xlSheetName(name){const t=String(name).replace(/\.(csv|xlsx)$/i,'').replace(/-\d{4}-\d{2}-\d{2}.*$/,'').replace(/[-_]+/g,' ').replace(/[\[\]:*?\/\\]/g,' ').trim()||'Report';return (t[0].toUpperCase()+t.slice(1)).slice(0,31)}
// saveXLSX(name, rows) makes one sheet; saveXLSX(name, [{name, rows, sl, total}, …]) makes several.
// rows[0] is the header row. A cell may be {v:0.25, fmt:'0%'} to set its number format.
// sl:false leaves out the Sl No column; total:true styles the last row as a Grand Total.
async function saveXLSX(name,sheets){
  if(!sheets||!sheets.length)return;
  if(Array.isArray(sheets[0]))sheets=[{name:xlSheetName(name),rows:sheets}];
  let X;try{X=await loadScript('https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js','ExcelJS')}
  catch(e){toast('Could not load the Excel maker, so this downloads as a plain CSV file.');return saveCSVRaw(name.replace(/\.xlsx$/i,'.csv'),sheets[0].rows.map(r=>r.map(v=>v&&typeof v==='object'?v.v:v)))}
  try{
    const wb=new X.Workbook();wb.creator=S.cfg?.company||'Dialpro';wb.created=new Date();
    for(const sh of sheets)if(sh.rows&&sh.rows.length)xlSheet(wb,sh);
    const buf=await wb.xlsx.writeBuffer(),a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([buf],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));a.download=name;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);
  }catch(e){fail(e)}
}
function xlSheet(wb,{name,rows,sl,total}){
  const [head,...body]=rows;sl=sl!==false&&!/^(#|s\.?\s*no\.?|sl\.?\s*no\.?)$/i.test(String(head[0]??'').trim());
  const H=sl?['Sl No',...head]:head.slice(),pc=H.map(h=>/program|campaign/i.test(String(h))&&!/^ad/i.test(String(h)));
  const last=body.length-1,B=body.map((r,i)=>(sl?[total&&i===last?'':i+1,...r]:r).map((v,c)=>v==null?'':pc[c]&&typeof v==='string'?shortProg(v):v));
  const n=H.length;
  const ws=wb.addWorksheet(String(name||'Report').replace(/[\[\]:*?\/\\]/g,' ').slice(0,31),{views:[{state:'frozen',xSplit:Math.min(n,sl?2:1),ySplit:1}],
    pageSetup:{orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:.4,right:.4,top:.5,bottom:.5,header:.3,footer:.3}}});
  const val=v=>v&&typeof v==='object'&&'v' in v?v.v:v,show=v=>v&&typeof v==='object'&&'v' in v?(v.v instanceof Date?'00-00-0000':/%/.test(v.fmt||'')?Math.round(v.v*100)+'%':/h\]?:mm/.test(v.fmt||'')?'000:00':String(v.v)):v;
  ws.addRow(H);B.forEach(r=>ws.addRow(r.map(val)));
  const len=v=>Math.max(0,...String(show(v)??'').split('\n').map(x=>x.length)),edge={style:'thin',color:{argb:XL.line}},box={top:edge,left:edge,bottom:edge,right:edge};
  const wrapCol=[],boldCol=1+(k=>k<0?H.findIndex(h=>/^(lead|executive|caller)$/i.test(String(h).trim())):k)(H.findIndex(h=>/^name$/i.test(String(h).trim())));
  for(let c=1;c<=n;c++){let m=0;for(const r of B){const l=len(r[c-1]);if(l>m)m=l}
    const w=Math.min(Math.round((Math.max(m,Math.min(len(H[c-1]),14),4)+3)*1.05),52);ws.getColumn(c).width=w;wrapCol[c]=m+3>48}   // Poppins 10 is a little wider than Excel's default font
  const hr=ws.getRow(1);hr.height=32;
  for(let c=1;c<=n;c++){const cell=hr.getCell(c);cell.font={name:XL.font,size:XL.size,bold:true,color:{argb:XL.white}};
    cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:XL.navy}};cell.alignment={vertical:'middle',horizontal:c>1&&B.length&&typeof val(B[0][c-1])==='number'&&!(sl&&c===1)?'right':'left',wrapText:true};cell.border=box}
  for(let r=2;r<=B.length+1;r++){const row=ws.getRow(r),band=r%2===1,isTot=total&&r===B.length+1;
    for(let c=1;c<=n;c++){const cell=row.getCell(c),raw=B[r-2][c-1],v=cell.value;cell.font={name:XL.font,size:XL.size,bold:isTot||c===boldCol};
      cell.border=isTot?{...box,top:{style:'medium',color:{argb:XL.navy}}}:box;
      if(isTot)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:XL.total}};else if(band)cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:XL.band}};
      cell.alignment={vertical:'top',wrapText:!!wrapCol[c],horizontal:typeof v==='number'?'right':'left'};
      if(raw&&typeof raw==='object'&&raw.fmt)cell.numFmt=raw.fmt;
      else if(typeof v==='number')cell.numFmt=Number.isInteger(v)?(sl&&c===1?'0':'#,##0'):'#,##0.00'}}
  ws.autoFilter={from:{row:1,column:1},to:{row:Math.max(1,B.length+(total?0:1)),column:n}};
}
function saveCSV(name,rows){return saveXLSX(String(name).replace(/\.csv$/i,'.xlsx'),rows)}
async function fetchAll(mk,onProg){const out=[];for(let p=0;;p++){const {data}=await R(mk().range(p*1000,p*1000+999));out.push(...data);onProg&&onProg(out.length);if(data.length<1000)break}return out}
async function exportLeads(){toast('Preparing export…');try{
  await leadFind().catch(()=>{S.lqHit=null});const ls=await fetchAll(()=>leadQuery('*').order('created_at'));
  saveCSV(`leads-${toDateInput(now())}.csv`,[['Name','Phone','Alternate phone','Email','City','State','Company','Source','Campaign','Assigned to','Stage','Priority','Deal value','Tags','Notes','Calls','Last outcome','Last call','Next follow-up','Added','Do not call'],...ls.map(l=>[l.name,l.phone,l.alt_phone,l.email,l.city,l.state||'',l.company,l.source,camp(l.campaign_id)?.name||'',nameOf(l.assigned_to),stage(stId(l))?.name||l.stage,l.priority,l.value||'',(l.tags||[]).join('; '),l.note,l.call_count,dispo(l.last_outcome)?.name||'',fmtDT(l.last_call_at),fmtDT(l.next_follow_up_at),fmtDT(l.created_at),l.dnd?'Yes':''])])}catch(e){fail(e)}}
async function exportCalls(){toast('Preparing export…');try{
  const cs=await fetchAll(()=>callsQuery());
  saveCSV(`call-log-${toDateInput(S.rep.from)}-to-${toDateInput(S.rep.to)}.csv`,[['Date & time','Lead','Phone','Caller','Logged by','Direction','Outcome','Connected','Duration (sec)','Follow-up','Notes','Recording'],...cs.map(c=>[new Date(c.started_at).toLocaleString('en-IN'),c.lead?.name,c.lead?.phone,callerOf(c),c.source==='phone'?'Phone app':c.source==='ai'?'AI agent':'By hand',c.direction,dispo(c.outcome)?.name||c.outcome||'',c.connected?'Yes':'No',c.duration,fmtDT(c.follow_up_at),c.note,c.recording_path||c.recording_url?'Yes':''])])}catch(e){fail(e)}}
function exportAgents(){const st=S.repStats;if(!st)return;saveCSV(`caller-summary-${toDateInput(S.rep.from)}-to-${toDateInput(S.rep.to)}.csv`,[['Caller','Calls','Connected','Connect %','Talk time (min)','Avg call (sec)','Interested','Converted','Follow-ups set'],...[...S.team.map(m=>[m.name,st.by_agent?.[m.id]]),['AI agent',st.by_agent?.ai]].filter(x=>x[1]).map(([n,s])=>[n,s.n,s.conn,Math.round(s.n?s.conn/s.n*100:0),Math.round(s.talk/60),Math.round(s.conn?s.talk/s.conn:0),s.intr,s.conv,s.fus])])}

/* ---------- navigation & render ---------- */
const NAV=[['home','Dashboard','home'],['leads','Leads','leads'],['dialer','Calling mode','phone'],['followups','Follow-ups','clock'],['wa','WhatsApp','msg'],['chat','Team chat','team'],['pipeline','Pipeline','cols'],['campaigns','Campaigns','flag'],['training','Training calendar','cal'],['designs','Batch designs','image'],['automations','Automations','flow'],['ai','AI calling','spark'],['team','Team','team'],['reports','Reports','chart'],['settings','Settings','gear']];
const TABS=['home','leads','dialer','followups','wa'];
const DAILY=[...TABS,'chat'];
function renderNav(){
  const badge=v=>v==='chat'&&S.tcUnread?`<span class="badge chat">${S.tcUnread>99?'99+':S.tcUnread}</span>`:v==='followups'&&S.badge?`<span class="badge">${S.badge>99?'99+':S.badge}</span>`:v==='wa'&&S.wa&&S.wa.unread?`<span class="badge wa">${S.wa.unread>99?'99+':S.wa.unread}</span>`:'';
  const cur=v=>S.view===v?' aria-current="page"':'';
  fanClose();const btn=([v,l,i],m)=>`<button class="nav-btn${m?' nav-m':''}" data-act="nav" data-v="${v}" aria-label="${esc(l)}" data-tip="${esc(l)}"${cur(v)}>${ic(i)}<span>${l}</span>${badge(v)}</button>`;
  $('#sideNav').innerHTML=`<div class="nav-group">Daily work</div>${NAV.filter(n=>DAILY.includes(n[0])).map(n=>btn(n)).join('')}<div class="nav-group">Manage</div>${fanItems().map(n=>btn(n,1)).join('')}<button class="nav-btn nav-more" data-act="fanTog" aria-label="More pages" aria-haspopup="menu" aria-expanded="false">${ic('more')}<span>More</span></button>`;
  $('#tabNav').innerHTML=TABS.map(v=>{const[,l,i]=NAV.find(n=>n[0]===v);return `<button data-act="nav" data-v="${v}"${cur(v)}>${ic(i)}<span>${v==='dialer'?'Call':v==='followups'?'Follow-ups':l}</span>${badge(v)}</button>`}).join('')+`<button data-act="moreNav"${TABS.includes(S.view)?'':' aria-current="page"'}>${ic('more')}<span>More</span>${S.tcUnread?`<span class="badge" style="background:var(--s2)">${S.tcUnread>99?'99+':S.tcUnread}</span>`:''}</button>`;
  $('#brandName').textContent=S.cfg.company||'Dialbook';{const gl=/global gold/i.test(S.cfg.company||''),lg=$('#brandLogo'),mk=$('.brand-mark');if(lg)lg.hidden=!gl;$('#brandName').hidden=gl;if(mk)mk.hidden=gl}$('#meName').innerHTML=S.me?`${avatar(S.me.name,'sm',S.me.id)}<span>${esc(S.me.name||'')}</span>`:'';if(S.me){$('#meName').dataset.act='memberEdit';$('#meName').dataset.id=S.me.id}$('#meRole').textContent=role()[0].toUpperCase()+role().slice(1);$('#meName').title=S.me?`${S.me.name||''} · ${$('#meRole').textContent} · your photo and details`:'';document.documentElement.dataset.view=S.view;lookCompany();
  {const lb=$('#lookBtn');if(lb){lb.hidden=!isAdmin();lb.innerHTML=`${ic('image')}<span>Look: ${lookNow()[2]}</span>`;lb.title='Choose the look and colour for everyone'}}
}
let animT;function render(){const v=V[S.view]||V.home;S.rv++;const mn=$('#main');mn.classList.add('anim');clearTimeout(animT);animT=setTimeout(()=>mn.classList.remove('anim'),3500);mn.innerHTML=v.mount();renderNav();liveDue.page=liveDue.tabs=S.ltSkip=false;liveRead.page=liveRead.tabs=now();if(v.load)v.load().catch(fail)}
function go(v,o={}){if(v!=='leads'&&S.openLead&&!$('#dw')?.innerHTML){tStop('dw');S.openLead=null;S.lead=null}if(v!=='settings'){S.sd=null;S.sdirty=false}if(v!=='leads')S.sel.clear();S.view=v;render();window.scrollTo(0,0);
  // each page is a step in the browser history, so the phone's Back button goes to the previous page instead of leaving
  if(!o.back)try{const h=v==='home'?'':'#'+v,st=history.state||{},url=h||location.pathname+location.search;if(location.hash!==h&&!st.md&&!st.dw)history.pushState({v},'',url);else history.replaceState({v},'',url)}catch(e){}}
/* Back button: close an open window or lead first, then go to the previous page */
const histMark=k=>{try{if(!(history.state||{})[k])history.pushState({...(history.state||{}),v:S.view,[k]:1},'',location.hash)}catch(e){}};
const histUnmark=k=>{try{if((history.state||{})[k])history.back()}catch(e){}};
window.addEventListener('popstate',e=>{if(!S.me)return;const st=e.state||{};
  if($('#md')?.innerHTML&&!st.md)closeModal();
  if($('#dw')?.innerHTML&&!st.dw)closeDrawer();
  const h=(location.hash||'').slice(1),v=V[h]?h:h.startsWith('wa:')?'wa':'home';
  if(v==='automations'&&st.tab&&st.tab!==S.au.tab){S.au.tab=st.tab;if(v===S.view)auRender()}
  if(v===S.view)return;
  if(S.view==='settings'&&S.sdirty&&S.sdSave!==JSON.stringify(S.sd)&&!confirm('Leave Settings without saving your changes?')){try{history.pushState({v:'settings'},'','#settings')}catch(_){}return}
  go(v,{back:true})});
let liveT;
document.addEventListener('focusout',e=>{if(S.dwStale&&e.target.closest&&e.target.closest('#dwInfo')){S.dwStale=false;setTimeout(()=>{const ae=document.activeElement;if(S.openLead&&!(ae&&ae.closest&&ae.closest('#dwInfo')&&ae.matches('input:not([type=checkbox]),textarea,select')))loadDrawer().catch(()=>{})},400)}});
/* Something changed in the database (a lead, call or message). While WhatsApp messages go out, hundreds of changes come in a row, and a page that
   is open all day must not read everything again each time. So a change only refreshes what it concerns: the WhatsApp badge (a customer wrote, or
   a chat was read), the Follow-ups badge (leads and calls) and the open page if it shows such data. What was changed on this page, and a call
   made with one's own phone, shows after 1.5 seconds; changes by others as often as LIVE_GAP says: lists every 20 seconds, chats every 8, pages with totals once a minute (later if a
   reload is slow). Never while a reload is still running. A page in a background tab waits until it is opened again. An open lead or chat reloads
   only when that person's own data changed (S.dwDue, S.wa.due); the chat on the screen always updates at once. */
const LIVE_GAP={wa:8e3,ai:8e3,leads:20e3,followups:20e3,pipeline:20e3},LIVE_PART={wa:8e3,fu:20e3,tabs:60e3};
const liveGap=k=>LIVE_PART[k]||LIVE_GAP[S.view]||60e3;
const liveDue={},liveRead={};   // what waits for its turn, and when each was read last. wa, fu: the two badges; page; tabs: the counts on the tabs of the Leads page
let liveBusy=false,liveMore=false,liveSoon=false,liveNext=0,liveLast=0,liveAt=0,avAt=0,ownAt=0;
const liveWait=()=>Math.min(S.openLead&&S.dwDue&&!listening()?0:Infinity,...Object.keys(liveDue).filter(k=>liveDue[k]).map(k=>(liveRead[k]||0)+liveGap(k)-now()));
function onLive(p){
  let soon=false;
  if(p){const msg=p.table==='wa_messages',id=(p.table==='leads'?p.new?.id||p.old?.id:p.new?.lead_id||p.old?.lead_id)||'?';   // whose change it is; '?' = not told (a deleted call)
    if(id==='?'||id===S.openLead)S.dwDue=true;if(id==='?'||id===S.wa.lead)S.wa.due=true;
    if(!msg)liveDue.fu=true;else if(p.new?.direction!=='out')liveDue.wa=true;
    if(V[S.view]?.live!==false&&(!msg||S.view==='wa')){liveDue.page=true;if(S.view==='leads')liveDue.tabs=true}
    soon=now()-ownAt<6e3||(p.table==='calls'&&p.new?.agent_id===S.me.id)||(msg&&S.view==='wa'&&id===S.wa.lead)}
  const w=liveWait();if(w===Infinity&&!liveMore)return;   // it concerns nothing on this page
  liveSoon=liveSoon||soon;if(document.hidden||liveBusy){liveMore=true;return}
  const at=now()+Math.max(1500,liveSoon?(liveRead.page||0)+3e3-now():Math.max(w,Math.min(30e3,liveNext-now())));
  if(liveT&&liveAt<=at)return;   // already on its way
  clearTimeout(liveT);liveAt=at;liveT=setTimeout(liveLoad,at-now());
}
async function liveLoad(){
  liveT=0;if(document.hidden){liveMore=true;return}
  const t0=now(),soon=liveSoon,v=V[S.view],jobs=[],turn=k=>{if(!liveDue[k]||(!soon&&t0-(liveRead[k]||0)<liveGap(k)))return false;liveDue[k]=false;liveRead[k]=t0;return true};
  liveBusy=true;liveMore=liveSoon=false;
  {const fu=turn('fu'),wa=turn('wa');if(fu)jobs.push(updateBadge());if(wa||(fu&&!isMgr()))jobs.push(waBadge())}   // a lead that is handed on takes its unread chat along
  if(v&&v.live!==false&&v.load&&!$('#md').innerHTML){
    if(turn('page')){
      if(S.view==='wa'&&S.wa.lead&&!S.wa.due&&now()-(S.wa.at||0)<60e3&&$('#waMsgs'))S.wa.skipThread=true;   // only the list changed
      S.ltSkip=S.view==='leads'&&!turn('tabs');
      jobs.push((async()=>{const rv=S.rv;try{await v.load();await S.ltP}catch(e){if(rv===S.rv)liveDue.page=true;throw e}})())}   // could not be read: tried again
    else if(S.view==='leads'&&turn('tabs'))jobs.push(ltabsCount(S.rv,S.lqTok))}
  if(S.openLead&&S.dwDue&&!listening()){const ae=document.activeElement;if(ae&&ae.matches&&ae.matches('#dwInfo input:not([type=checkbox]),#dwInfo textarea,#dwInfo select'))S.dwStale=true;else jobs.push((async()=>loadDrawer())())}
  await Promise.race([Promise.allSettled(jobs),new Promise(r=>setTimeout(r,45e3))]);   // a request that never answers must not stop the refresh
  liveBusy=false;liveNext=now()+Math.max(t0-liveLast<20e3?8e3:1500,Math.min(now()-t0,6e3)*5);liveLast=t0;
  if(liveMore||liveWait()<Infinity)onLive();
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)return;const w=liveT||liveMore;clearTimeout(liveT);liveT=0;liveNext=0;for(const k in liveRead)liveRead[k]=0;if(w)onLive()});
/* What this page writes itself (not the questions that are sent like a change, nor the marks it sets on its own) */
const ASKS=/\/rpc\/(dashboard_stats|lead_summary|today_progress|campaign_stats|ads_week_counts|speed_to_lead|automation_overview|wa_unread_count|wa_conversations|wa_lead_pause|wa_mark_read|wa_sequence_report|team_inbox|team_unread|team_mark_read|lead_search|lead_lookup|existing_phone_keys|lost_reasons|newspaper_names|login_email|request_access|training_cal_apply|training_cal_status|openai_capi_status|meta_capi_status|batch_announce_preview|batch_announce_status|batch_interakt_list|contact_batch_preview|contact_batch_waiting)$|\/functions\/v1\/recordings/;
function dbFetch(u,o){const url=String(u?.url||u).split('?')[0],r=fetch(u,o);
  if(!/^(GET|HEAD)$/i.test(o?.method||'GET')&&/\/(rest|functions)\/v1\//.test(url)&&!ASKS.test(url)){ownAt=now();r.then(()=>{ownAt=now()},()=>{})}
  return r}
// A call recording that is playing in an open lead (or was paused less than a minute ago) is not cut off by a refresh
const listening=()=>$$('#dwTl audio').some(a=>!a.ended&&(!a.paused||(a.currentTime>0&&now()-avAt<60e3)));
document.addEventListener('timeupdate',()=>{avAt=now()},true);
document.addEventListener('ended',()=>{if(S.openLead&&S.dwDue)onLive()},true);
document.addEventListener('pause',()=>setTimeout(()=>{if(S.openLead&&S.dwDue)onLive()},61e3),true);
/* The settings without the call scripts, plus the scripts. The scripts are 104 of the settings' 111 KB and rarely change, and the free server
   plan counts every download: this browser keeps a copy and fetches them only when their version is a new one (supabase/settings-lite.sql).
   When that file has not been run, everything comes at once, as before. */
const SCRIPTS='dp_scripts';
async function loadCfg(){
  const row=c=>sb.from('settings').select(c).eq('id',1).maybeSingle();
  const {data:r,error}=await row('data:settings_lite,v:scripts_ver');
  if(error)return (await R(row('data'))).data?.data||{};
  if(!r?.v)return r?.data||{};                                   // no scripts, or no settings yet
  let k=S.scripts;if(k?.v!==r.v)try{k=JSON.parse(localStorage.getItem(SCRIPTS)||'null')}catch(e){k=null}
  if(k?.v!==r.v||!Array.isArray(k.s)){const {data:n}=await R(row('s:data->scripts,v:scripts_ver'));k={v:n.v,s:Array.isArray(n.s)?n.s:[]};
    try{localStorage.setItem(SCRIPTS,JSON.stringify(k))}catch(e){}}   // no room or no storage: they are kept as long as the page is open
  S.scripts=k;return {...r.data,scripts:clone(k.s)}}
async function loadBase(){
  const [t,c,cfg]=await Promise.all([R(sb.from('profiles').select('*').order('created_at')),R(sb.from('campaigns').select('*').order('created_at',{ascending:false})),loadCfg()]);
  S.team=t.data;S.campaigns=c.data;S.cfg={...clone(DEF),...cfg};S.cfg.ai={...DEF.ai,...(S.cfg.ai||{})};
  const me=S.team.find(m=>m.id===S.me.id);if(me)S.me=me;
  if(S.hasContacts===undefined){const {error}=await sb.from('leads').select('contact_only').limit(1);S.hasContacts=!error}
  if(S.hasTagsText===undefined){const {error}=await sb.from('leads').select('tags_text').limit(1);S.hasTagsText=!error}
  if(S.hasEnq===undefined){const {error}=await sb.from('leads').select('last_enquiry_at').limit(1);S.hasEnq=!error}
  if(S.hasLost===undefined){const {error}=await sb.from('leads').select('lost_reason').limit(1);S.hasLost=!error}
}

/* ---------- sign in ---------- */
function showAuth(msg){
  $('#app').hidden=true;const a=$('#auth');a.hidden=false;
  a.innerHTML=`<form class="auth" id="authForm"><div class="brand"><img class="auth-logo" src="media/ggf-emblem.png" alt="Global Gold Foundation"><span>Dialbook</span></div>
  <div class="row"><button type="button" class="chip-toggle" data-act="authMode" data-v="in" aria-pressed="${S.authMode!=='up'}">Sign in</button><button type="button" class="chip-toggle" data-act="authMode" data-v="up" aria-pressed="${S.authMode==='up'}">Create account</button></div>
  ${S.authMode==='up'?'<label class="field"><span>Your full name</span><input class="input" id="aName" required autocomplete="name"></label>':''}
  <label class="field"><span>Email</span><input class="input" id="aEmail" type="email" required autocomplete="email"></label>
  <label class="field"><span>Password</span><input class="input" id="aPass" type="password" required minlength="6" autocomplete="${S.authMode==='up'?'new-password':'current-password'}"></label>
  <p class="small ${msg&&msg.ok?'':'prio-hot'}" id="aMsg">${esc(msg?.text||'')}</p>
  <button class="btn primary lg" type="submit">${S.authMode==='up'?'Create account':'Sign in'}</button>
  ${S.authMode!=='up'?'<button type="button" class="btn ghost sm" data-act="authForgot">Forgot password?</button>':''}
  ${S.authMode==='up'?'<p class="small muted">The first account becomes the admin. Everyone after that is approved by the admin in Team.</p>':''}</form>`;
  $('#authForm').onsubmit=async e=>{e.preventDefault();const email=$('#aEmail').value.trim(),password=$('#aPass').value;const m=$('#aMsg');m.className='small muted';m.textContent='Please wait…';
    try{
      if(S.authMode==='up'){const {data,error}=await sb.auth.signUp({email,password,options:{data:{name:$('#aName').value.trim()}}});if(error)throw error;if(!data.session){S.authMode='in';return showAuth({ok:true,text:'Account created. Check your email to confirm it, then sign in.'})}}
      else{const {error}=await sb.auth.signInWithPassword({email:await loginMail(email),password});if(error)throw error}
      await afterLogin();
    }catch(err){m.className='small prio-hot';m.textContent=err.message==='Invalid login credentials'?'Wrong email or password.':err.message}};
}
/* a caller with several mobile numbers can use the email of any of them (function login_email in supabase/team-numbers.sql) */
async function loginMail(typed){try{const {data}=await sb.rpc('login_email',{p_email:typed});return typeof data==='string'&&data?data:typed}catch(_){return typed}}
function showNewPass(){
  $('#app').hidden=true;const a=$('#auth');a.hidden=false;
  a.innerHTML=`<form class="auth" id="npForm"><div class="brand"><img class="auth-logo" src="media/ggf-emblem.png" alt="Global Gold Foundation"><span>Dialbook</span></div><h2>Set a new password</h2>
  <label class="field"><span>New password</span><input class="input" id="np1" type="password" required minlength="6" autocomplete="new-password"></label>
  <label class="field"><span>Type it again</span><input class="input" id="np2" type="password" required minlength="6" autocomplete="new-password"></label>
  <p class="small prio-hot" id="npMsg"></p><button class="btn primary lg" type="submit">Save new password</button></form>`;
  $('#npForm').onsubmit=async e=>{e.preventDefault();const m=$('#npMsg'),p1=$('#np1').value,p2=$('#np2').value;
    if(p1!==p2){m.textContent='The two passwords are not the same.';return}
    m.className='small muted';m.textContent='Please wait…';
    const {error}=await sb.auth.updateUser({password:p1});
    if(error){m.className='small prio-hot';m.textContent=error.message;return}
    S.recovery=false;try{history.replaceState(null,'',location.pathname)}catch(_){}
    toast('Password changed');afterLogin().catch(err=>{fail(err);showAuth()});};
}
function showPending(email){
  $('#app').hidden=true;const a=$('#auth');a.hidden=false;
  a.innerHTML=`<div class="auth"><div class="brand"><img class="auth-logo" src="media/ggf-emblem.png" alt="Global Gold Foundation"><span>Dialbook</span></div><h2>Waiting for approval</h2><p>Your account <b>${esc(email)}</b> is created. Ask your admin to approve you in <b>Team</b>, then press Check again.</p><p class="small muted">Wrong email? Press <b>Sign out</b>, then <b>Create account</b> with the right one.</p><div class="row"><button class="btn primary" data-act="recheck">Check again</button><button class="btn" data-act="logout">Sign out</button></div></div>`;
}
function showSetupMissing(){const a=$('#auth');a.hidden=false;a.innerHTML=`<div class="auth"><h2>Almost there</h2><p>Open <b>config.js</b> and paste your Supabase project URL and anon key. The setup guide shows where to find them.</p></div>`}
let subscribed=false;
async function afterLogin(){
  const {data:{user}}=await sb.auth.getUser();if(!user)return showAuth();
  let {data:p}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle();
  if(!p){await sb.rpc('request_access');({data:p}=await sb.from('profiles').select('*').eq('id',user.id).maybeSingle())}
  if(!p||!p.active)return showPending(user.email);
  S.me=p;await loadBase();
  $('#auth').hidden=true;$('#app').hidden=false;
  const h=(location.hash||'').slice(1);if(V[h])S.view=h;else if(h.startsWith('wa:')&&/^[0-9a-f-]{36}$/i.test(h.slice(3))){S.view='wa';S.wa.lead=h.slice(3)}
  await loadWa();await loadSourceNames();
  render();updateBadge();waBadge();tcBadge();
  if(!subscribed){subscribed=true;sb.channel('dialbook').on('postgres_changes',{event:'*',schema:'public',table:'leads'},onLive).on('postgres_changes',{event:'*',schema:'public',table:'calls'},onLive).on('postgres_changes',{event:'*',schema:'public',table:'ai_calls'},onLive).on('postgres_changes',{event:'*',schema:'public',table:'wa_messages'},onLive).on('postgres_changes',{event:'INSERT',schema:'public',table:'team_messages'},tcLive).subscribe()}
}

/* ---------- events ---------- */
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;
  const a=t.dataset.act,id=t.dataset.id,v=t.dataset.v,p=t.dataset.p;
  if(a==='lead'&&e.target.closest('input,select,textarea,a,label.li-sel,button:not([data-act="lead"])'))return;
  try{switch(a){
    case'fanTog':{if(document.getElementById('fan'))fanClose();else{fanOpen(t);setTimeout(()=>$('#fan .fan-it')?.focus({preventScroll:true}),60)}break}
    case'nav':fanClose();if(S.view==='settings'&&v!=='settings'&&S.sdirty&&S.sdSave!==JSON.stringify(S.sd)&&!confirm('Leave Settings without saving your changes?'))break;closeModal();go(v);break;
    case'waOpen':openChat(id);break;
    case'sendForm':{const l=S.lead;if(!l)break;if(cDet(camp(l.campaign_id)).form==='none'){toast('This course has no application form (Campaigns → Edit → Application form).');break}
      modal(`<h2>Send the ${formName(l)} application form</h2><p class="small muted" style="margin-top:-6px">The candidate fills it on the phone, taps <b>Print / Save as PDF</b>, signs it and brings it on the first day. Names and number are filled in from here.</p>
      <label class="field" style="margin:10px 0"><span>Candidate's name – only if someone else attends the class (e.g. ${esc((l.name||'the lead').split(' ')[0])}'s son or daughter)</span><input class="input" id="sfChild" placeholder="Leave empty if ${esc(l.name||'this person')} attends"></label>
      <div class="row small" id="sfRel" style="margin:-4px 0 8px;gap:14px" hidden><span class="muted">The candidate is ${esc((l.name||'the lead').split(' ')[0])}'s</span><label class="row" style="gap:4px"><input type="radio" name="sfRel" value="child" checked> son / daughter</label><label class="row" style="gap:4px"><input type="radio" name="sfRel" value="friend"> friend / relative</label></div>
      <div class="script" id="sfMsg" style="margin:10px 0"></div>
      <div class="row"><a class="btn call" id="sfWa" data-act="sfLog" target="_blank" rel="noopener">${ic('msg')}Send on WhatsApp</a><button class="btn" data-act="sfCopy">${ic('copy')}Copy message</button><a class="btn" id="sfOpen" target="_blank" rel="noopener">Open the form</a><a class="btn ghost" href="media/msme-application-form.pdf" target="_blank" rel="noopener">${ic('down')}Blank PDF</a></div>`);
      sfUpdate();break}
    case'sendCert':{const l=S.lead;if(!l)break;if(!certLinks(l).length){toast(isMgr()?'Add the certificate specimen in Campaigns → Edit for this course first.':'No certificate sample for this course yet. Ask your manager to add it.');break}
      const msg=certMsg(l);modal(`<h2>Send the certificate sample</h2><p class="small muted" style="margin-top:-6px">A specimen of the certificate for this course. It opens in WhatsApp with the message ready.</p>
      <div class="row" style="gap:8px;flex-wrap:wrap;margin:10px 0">${certLinks(l).map(u=>/\.(png|jpe?g|webp|gif)(\?|$)/i.test(u)?`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Certificate specimen" style="max-height:180px;max-width:100%;border:1px solid var(--line);border-radius:8px"></a>`:`<a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a>`).join('')}</div>
      <div class="script" style="margin:10px 0">${esc(msg)}</div>
      <div class="row"><a class="btn call" href="${esc(waLink(l.phone,msg))}" data-act="certLog" target="_blank" rel="noopener">${ic('msg')}Send on WhatsApp</a><button class="btn" data-act="certCopy">${ic('copy')}Copy message</button></div>`);break}
    case'certLog':{const l=S.lead;if(l)addActivity(l.id,'msg','Certificate sample',{channel:'whatsapp'}).catch(()=>{});break}
    case'certCopy':{const l=S.lead;if(!l)break;copyText(certMsg(l));addActivity(l.id,'msg','Certificate sample (copied)',{channel:'whatsapp'}).catch(()=>{});break}
    case'sfLog':{const l=S.lead;if(!l)break;const c=($('#sfChild')?.value||'').trim();addActivity(l.id,'msg',formName(l)+' application form link'+(c?' · candidate: '+c+(sfRel()==='child'?' (son/daughter)':' (friend/relative)'):''),{channel:'whatsapp',candidate:c||undefined}).catch(()=>{});break}
    case'sfCopy':{const l=S.lead;if(!l)break;const c=($('#sfChild')?.value||'').trim();copyText(formMsg(l,formLink(l,c),c));addActivity(l.id,'msg',formName(l)+' application form link (copied)'+(c?' · candidate: '+c+(sfRel()==='child'?' (son/daughter)':' (friend/relative)'):''),{channel:'whatsapp',candidate:c||undefined}).catch(()=>{});break}
    case'repTab':{S.repTab=v;const b=$('.rep-body');if(b)b.dataset.cur=v;$$('.set-tabs [data-act=repTab]').forEach(x=>x.setAttribute('aria-selected',String(x.dataset.v===v)));if(v==='recv')V.reports.recv();if(v==='ads')V.reports.ads();break}
    case'adsWk':{S.adsWk=adsWk()+(+v)*7*DAY;const b=$('#rAds');if(b)b.innerHTML='<div class="card"><h2>Weekly ads counts</h2><p class="small muted">Loading…</p></div>';V.reports.ads();break}
    case'adsCopy':if(S.adsText)copyText(S.adsText);break;
    case'rRange':{const d=new Date(),y=d.getFullYear(),m=d.getMonth();let a,b=d;
      if(v==='d0')a=d;else if(v==='d1'){a=new Date(y,m,d.getDate()-1);b=a}else if(v==='d7')a=new Date(y,m,d.getDate()-6);else if(v==='y0')a=new Date(y,0,1);
      else{a=new Date(y,m-(v==='m1'?1:v==='m3'?2:0),1);if(v==='m1')b=new Date(y,m,0)}
      Object.assign(S.rep,{from:sod(a.getTime()),to:sod(b.getTime()),preset:v});render();break}
    case'repDl':modal(`<h2>Download</h2><p class="small muted" style="margin-top:-6px">For the period and filters you picked. Opens in Excel.</p><div class="list" style="margin-top:12px">
      <button class="li btn" style="justify-content:flex-start" data-act="expCalls">${ic('phone')}Call log (every call)</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expAgents">${ic('team')}Caller summary</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expWork">${ic('clock')}Working time</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expConv">${ic('flag')}Conversions</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expRecvSum">${ic('leads')}Leads received – by executive</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expRecvDay">${ic('leads')}Leads received – day by day, by program</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expCallDay">${ic('phone')}Calls and call duration – day by day, by executive</button>
      <button class="li btn" style="justify-content:flex-start" data-act="expRecv">${ic('leads')}Leads received – every lead</button></div>`);break;
    case'tcShare':{if(!S.lead)break;S.tc.share={id:S.lead.id,name:S.lead.name||S.lead.phone};closeDrawer();go('chat');break}
    case'tcPick':S.tc.ch=v;$('#tcWrap')?.classList.add('wa-open');tcList();tcThread();break;
    case'tcBack':$('#tcWrap')?.classList.remove('wa-open');break;
    case'tcUnshare':S.tc.share=null;tcThread(true);break;
    case'tcDel':arm(t,async()=>{await R(sb.from('team_messages').delete().eq('id',id));const fp=S.tc.files?.[id];if(fp)sb.storage.from('team-files').remove([fp]).catch(()=>{});tcThread()},'Delete?');break;
    case'tcAttach':$('#tcFile')?.click();break;
    case'tcUnfile':{if(S.tc.file?.prev)URL.revokeObjectURL(S.tc.file.prev);S.tc.file=null;tcShareBar();break}
    case'fltTog':{S.fltOpen=!S.fltOpen;const tb=t.closest('.toolbar');tb.classList.toggle('open',S.fltOpen);t.setAttribute('aria-expanded',String(S.fltOpen));break}
    case'setTab':{S.setTab=v;const b=$('.set-body');if(b)b.dataset.cur=v;$$('.set-tabs button').forEach(x=>x.setAttribute('aria-selected',String(x.dataset.v===v)));window.scrollTo(0,0);break}
    case'moreNav':modal(`<h2>More</h2><div class="list" style="margin-top:12px">${NAV.filter(([k])=>!TABS.includes(k)&&navOk(k)).map(([k,l,i])=>`<button class="li btn" style="justify-content:flex-start" data-act="nav" data-v="${k}">${ic(i)}${l}</button>`).join('')}${isAdmin()?`<button class="li btn" style="justify-content:flex-start" data-act="lookPick">${ic('image')}Look: ${lookNow()[2]}</button>`:''}<button class="li btn" style="justify-content:flex-start" data-act="logout">Sign out</button></div>`);break;
    case'authMode':S.authMode=v;showAuth();break;
    case'authForgot':{const email=($('#aEmail')?.value||'').trim(),m=$('#aMsg');if(!email){m.className='small prio-hot';m.textContent='Type your email above, then press Forgot password.';break}
      m.className='small muted';m.textContent='Please wait…';const {error}=await sb.auth.resetPasswordForEmail(await loginMail(email),{redirectTo:location.origin+location.pathname});
      if(error){m.className='small prio-hot';m.textContent=error.message}else{m.className='small';m.textContent='If this email has an account, a reset link is on its way. Open it on this device to set a new password.'}break}
    case'recheck':afterLogin();break;
    case'nlF':{const f=NL_F.some(([k])=>k===t.dataset.v)?t.dataset.v:'all';S.nlF=f;const box=$('#nlBox'),c=S.nlCtx;if(!box||!c)break;
      document.querySelectorAll('[data-act="nlF"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===f)));box.style.opacity='.5';
      try{const {data,error}=await nlQuery(c.agent,c.dcol,f);if(error)throw error;if(S.nlF!==f)break;box.innerHTML=nlCards(data||[],c.dcol,f==='all'?'':'No leads here yet.')}catch(err){toast('Could not load these leads: '+err.message)}
      box.style.opacity='';break}
    case'lookPick':{if(!isAdmin())break;const cur=lookNow();modal(`<h2>Look and colour</h2><p class="small muted">It changes for everyone in the team. Pages, buttons and data stay the same.</p><div class="tint-grid">${LOOK_SETS.map(x=>{const [l,t,n,d]=x,on=x===cur;return `<button class="tint-opt${on?' on':''}" data-act="lookSet" data-look="${l}" data-tint="${t}" aria-pressed="${on}"><span class="tint-sw t-${t||l}"><i style="background:${t?TINT_SW[t]:'#cdf265'}"></i></span><b>${n}</b><span class="small muted">${on?'In use':d}</span></button>`}).join('')}</div>`);break}
    case'lookSet':{if(!isAdmin())break;const x=LOOK_SETS.find(([l,c])=>l===t.dataset.look&&c===t.dataset.tint);if(!x||x===lookNow()){closeModal();break}const [nx,tn,name]=x;t.disabled=true;
      try{const {data:cur}=await R(sb.from('settings').select('data').eq('id',1).single());const d=cur.data||{};d.look=nx;if(tn)d.tint=tn;await R(sb.from('settings').update({data:d,updated_at:iso(now())}).eq('id',1));S.cfg.look=nx;if(tn)S.cfg.tint=tn}catch(err){t.disabled=false;toast('Could not change the look: '+err.message);break}
      lookSave(nx);if(tn)tintSave(tn);lookApply(nx);tintApply(tintGet());closeModal();render();toast(`${name} for everyone`);break}
    case'logout':closeModal();closeDrawer();await sb.auth.signOut();S.me=null;S.scripts=null;try{localStorage.removeItem(SCRIPTS)}catch(e){}showAuth();break;
    case'range':S.range=v;render();break;
    case'lrBy':S.lr.by=v;if(S.lr.data)lrShow(S.lr.data);break;
    case'lrOpen':{const d=S.lr.data;if(!d)break;// the Leads page with the same period, caller and the campaign or source clicked
      S.lf={...S.lf,q:'',stage:'',prio:'',scr:'',lang:'',fu:'',camp:'',source:'',agent:isMgr()?(d.agent||''):S.lf.agent,from:toDateInput(d.from),to:toDateInput(d.to-DAY)};
      if(v.startsWith('c:'))S.lf.camp=v.slice(2);else if(v.startsWith('s:'))S.lf.source=v.slice(2);
      S.page=0;S.sel.clear();S.fltOpen=true;go('leads');break}
    case'reload':V[S.view].load().catch(fail);break;
    case'lead':openLead(id);break;
    case'closeDw':closeDrawer();histUnmark('dw');break;
    case'closeMd':closeModal();histUnmark('md');break;
    case'scriptTog':setTimeout(()=>{S.scriptOpen=!!t.open},0);break;
    case'import':importModal();break;
    case'impPaste':{const r=parseCSV($('#impPaste').value);if(r.length<2)return toast('Paste a header row and at least one lead');mapStep(r);break}
    case'impRun':runImport(t);break;
    case'exportLeads':exportLeads();break;
    case'expCalls':exportCalls();break;
    case'expAgents':exportAgents();break;
    case'expWork':exportWork();break;
    case'expConv':exportConv();break;
    case'expRecv':closeModal();exportRecv('list').catch(e=>toast(e.message,'err'));break;
    case'expRecvSum':closeModal();exportRecv('sum').catch(e=>toast(e.message,'err'));break;
    case'expRecvDay':closeModal();exportRecv('day').catch(e=>toast(e.message,'err'));break;
    case'expCallDay':closeModal();exportCallDay();break;
    case'histF':{const t=$('#histTbl');if(t)t.dataset.f=v;$$('.hist-chips .ltab').forEach(x=>x.classList.toggle('on',x.dataset.v===v));break}
    case'histDl':histDownload();break;
    case'addLead':leadModal();break;
    case'editLead':leadModal(S.openLead);break;
    case'dwStage':{const l=S.lead;if(!l||v===stId(l))break;const r=await changeStage(l,v);if(r!==false&&!r?.kept)toast('Saved');loadDrawer();break}
    case'pg':S.page=Math.max(0,S.page+(+v));S.sel.clear();V.leads.load().catch(fail);window.scrollTo(0,0);break;
    case'bkClear':S.sel.clear();V.leads.load();break;
    case'bkDel':arm(t,async()=>{const ids=[...S.sel];for(const c of chunk(ids,200))await R(sb.from('leads').delete().in('id',c));S.sel.clear();toast(ids.length+' leads deleted');V.leads.load()},`Delete ${S.sel.size}? Click again`);break;
    case'bkDial':startDialer([...S.sel]);break;
    case'bkAI':{t.disabled=true;const r=await fn({action:'call',lead_ids:[...S.sel],limit:S.sel.size});toast(`${r.queued} AI calls started${r.errors.length?`, ${r.errors.length} failed`:''}`);S.sel.clear();V.leads.load();break}
    case'stageLeads':{const [k,key]=v.includes(':')?v.split(':'):['stage',v];S.lf={q:'',stage:k==='stage'?key:'',camp:k==='camp'?key:S.pf.camp,agent:k==='agent'?key:S.pf.agent,source:'',prio:'',fu:''};S.page=0;go('leads');break}
    case'pfBy':S.pf.by=v;render();break;
    case'copy':copyText(v);break;
    case'shareApp':navigator.share({title:'Dialpro',text:appShareMsg()}).catch(()=>{});break;
    case'dashFresh':S.lf={...S.lf,q:'',stage:'',prio:'',scr:'',lang:'',fu:'fresh',camp:'',source:'',from:'',to:'',agent:isMgr()?(S.hAgent||''):S.lf.agent};S.page=0;S.sel.clear();go('leads');break;
    case'dashStage':S.lf={...S.lf,q:'',stage:v,prio:'',scr:'',lang:'',fu:'',camp:'',source:'',from:'',to:'',agent:isMgr()?(S.hAgent||''):S.lf.agent};S.page=0;S.sel.clear();go('leads');break;
    case'lsJump':{const el=document.getElementById(v);if(el)el.scrollIntoView({behavior:'smooth',block:'start'});break}
    case'wa':if(waUsable().length)openChat(S.openLead);else msgModal();break;
    case'waDial':S.lead=S.dialLead;msgModal();break;
    case'msgSent':if(S.lead)addActivity(S.lead.id,'msg',v,{channel:p}).catch(()=>{});break;
    case'dial':if(p)tStart(p);break;
    case'pick':S.pick[p]=v;$$(`.dispo[data-p="${p}"]`).forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.v===v)));{const h=$('#'+p+'Hint'),d=dispo(v);if(h&&d){const sn=d.stage?stage(d.stage)?.name:'';const cl=p==='dc'?S.dialLead:S.lead;h.textContent=v===OLD&&cl?.stage==='won'&&!isOld(cl)?`${d.name}: this person is Converted already. If they count as a conversion, they stay Converted and counted.`:v===OLD?`${d.name}: they joined a training with us before. No more follow-ups, and it does not count as a new conversion.`:`${d.name}: ${d.connected?'connected':'not connected'} call${sn?', moves the lead to '+sn:''}.`;h.classList.add('on')}}{const sb=$('#'+p+'Scr'),pb=$('#'+p+'Prog');if(sb)sb.hidden=!scrStage(v);if(pb)pb.hidden=v===OLD}
      {const d=dispo(v);const fi=$('#'+p+'Fu');if(d&&fi){if(d.fu&&!fi.value)fi.value=toLocalInput(d.connected?fuTime('tmr'):fuTime('3h'));if(!d.fu)fi.value=''}}break;
    case'timer':(S.tm[p]&&S.tm[p].iv)?tStop(p):tStart(p);break;
    case'fuq':$('#'+p+'Fu').value=v==='none'?'':toLocalInput(fuTime(v));break;
    case'saveCall':saveCall(p);break;
    case'logPending':S.pick.pm=null;pendingModal(id);break;
    case'savePending':{const o=readOutcome('pm');if(!o.outcome)return toast('Pick a call outcome first');if(progMissing(o))return toast(progMissing(o));if(scrMissing(o))return toast(scrMissing(o));let why=null,un=false;if(lostDispo(o.outcome)){why=await askLost(1,S.lead);if(why===null)return toast('Not saved: pick a reason, or a different outcome');if(typeof why==='object'){un=!!why.unreach;lostToOutcome(o,why);why=null}}
      await rpc('set_call_outcome',{p_call:id,p_outcome:o.outcome,p_note:o.note,p_follow_up:o.fu?iso(o.fu):null});if(why&&S.hasLost&&S.lead)await rpc('set_lost_reason',{p_lead:S.lead.id,p_reason:why});if(un&&S.lead)await markUnreach([S.lead.id]);if(S.lead){await saveProg(S.lead.id,o);await saveScr(S.lead.id,o)}closeModal();toast('Outcome saved');loadDrawer();break}
    case'lostPick':{const r=v||($('#lostOther')?.value||'').trim();if(!r)return toast('Pick or type a reason');const c=S.lostCtx||{};
      if(isUnreach(r)){const f=S.lostRes;S.lostRes=null;closeModal();toast('Not reachable: kept in Follow-up, next call in 7 days');if(f)f({accepted:true,stage:'followup',unreach:true});break}
      if(!LOST_SKIP.test(r)){if(c.n>1&&!$('#lostOffered')?.checked)return toast('Offer the next batch to each of these leads first, then tick the box');
        const opts=c.l?lostOffers(c.l,r):[];if(opts.length){lostOfferStep(r,opts);break}}
      const f=S.lostRes;S.lostRes=null;closeModal();if(f)f(r);break}
    case'lostBack':lostReasonStep();break;
    case'lostDecline':{const c=S.lostCtx||{};t.disabled=true;
      if(c.l)await addActivity(c.l.id,'note',`Offered the next batch (${(c.opts||[]).map(x=>tbFmt(x.starts,x.ends)).join(', ')}): still not interested`,{offer:'declined'}).catch(()=>{});
      const f=S.lostRes;S.lostRes=null;closeModal();if(f)f(c.reason);break}
    case'lostAccept':{const c=S.lostCtx||{},l=c.l,i=$('input[name=loB]:checked')?.value,fee=$('#loFee')?.value||'';
      if(!l)break;if(i==null)return toast('Pick the batch they agreed to');if(!fee)return toast('Pick whether the fee is OK');
      const b=c.opts[+i],own=b.i.camp.id===l.campaign_id,first=lostOffers(l,'')[0],dates=own&&first&&first.uid===b.uid?'yes':'next';
      t.disabled=true;
      try{if(!own){await rpc('set_lead_program',{p_lead:l.id,p_campaign:b.i.camp.id});l.campaign_id=b.i.camp.id}
        await rpc('set_lead_screening',{p_lead:l.id,p_dates:dates,p_fee:fee});l.screen_dates=dates;l.screen_fee=fee;
        await addActivity(l.id,'note',`Offered the next batch: agreed to ${tbFmt(b.starts,b.ends)}${b.i.city?' in '+b.i.city:''} · fee ${fee==='yes'?'OK':fee==='discuss'?'to discuss':'not OK'}`,{offer:'accepted',batch:b.uid})}
      catch(er){t.disabled=false;return fail(er)}
      const to=fee==='yes'?(l.stage==='negotiation'?'negotiation':'interested'):'followup';
      const f=S.lostRes;S.lostRes=null;closeModal();toast(fee==='yes'?'Kept open as Interested: they agreed to a batch':'Kept open for follow-up: they agreed to a batch');if(f)f({accepted:true,stage:to});break}
    case'scrSave':{const l=S.scrLead,sd=$('#asSD')?.value||'',sf=$('#asSF')?.value||'';if(!l)break;if(!sd||!sf)return toast('Pick both answers');
      t.disabled=true;try{await rpc('set_lead_screening',{p_lead:l.id,p_dates:sd,p_fee:sf});l.screen_dates=sd;l.screen_fee=sf}catch(er){t.disabled=false;return fail(er)}
      const f=S.scrRes;S.scrRes=null;closeModal();if(f)f(true);break}
    case'playRec':{const box=t.parentElement;t.disabled=true;
      try{const url=await recUrl(v);if(!box.isConnected)break;
        /* the kind of file is named for iPhones; when it does not play, the button comes back */
        box.innerHTML=`<audio controls autoplay><source src="${esc(url)}"${/\.(m4a|mp4)$/i.test(v)?' type="audio/mp4"':''}></audio>`;
        const no=()=>{if(!box.isConnected||t.isConnected)return;box.replaceChildren(t);t.disabled=false;toast('This recording could not be played. Please try again.')};
        box.querySelector('source').onerror=no;box.querySelector('audio').onerror=no}catch(e){t.disabled=false;throw e}break}
    case'addNote':{const tx=$('#dwNoteAdd').value.trim();if(!tx||!S.openLead)return;await addActivity(S.openLead,'note',tx);$('#dwNoteAdd').value='';loadDrawer();break}
    case'expTransfers':saveCSV(`lead-transfers-${toDateInput(S.rep.from)}-to-${toDateInput(S.rep.to)}.csv`,[['Date & time','Lead','Phone','From','To','By','Reason'],...(S.repTransfers||[]).map(a=>[new Date(a.created_at).toLocaleString('en-IN'),a.lead?.name||'',a.lead?.phone||'',nameOf(a.data.from),nameOf(a.data.to),nameOf(a.actor_id),a.data.note||''])]);break;
    case'leadTransfer':{const l=S.lead;if(!l)break;const others=agents().filter(m=>m.id!==l.assigned_to&&!refuses(m.id,l.campaign_id,l.language));
      modal(`<h2>Transfer ${esc(l.name||'this lead')}</h2><p class="small muted">The lead, its calls and notes move to your colleague. ${isMgr()?'':'You will no longer see it. '}Admins see every transfer in Reports.</p>
        <label class="field" style="margin-top:12px"><span>Give it to</span><select class="input" id="trTo">${opt('','Choose…')}${others.map(m=>opt(m.id,m.name+((m.languages||[]).length?' ('+m.languages.join(', ')+')':''))).join('')}</select></label>
        <label class="field" style="margin-top:10px"><span>Reason (required)</span><input class="input" id="trNote" placeholder="e.g. Telugu lead"></label>
        <p id="trMsg" class="small prio-hot"></p><div class="row"><button class="btn primary" data-act="leadTransferGo">Transfer</button><button class="btn" data-act="closeMd">Cancel</button></div>`);break}
    case'leadTransferGo':{const to=$('#trTo').value,note=$('#trNote').value.trim(),m=$('#trMsg');if(!to){m.textContent='Choose a colleague.';break}if(note.length<2){m.textContent='Add a short reason, e.g. "Telugu lead".';break}
      t.disabled=true;const {error}=await sb.rpc('transfer_lead',{p_lead:S.openLead,p_to:to,p_note:note});t.disabled=false;
      if(error){m.textContent=/transfer_lead|function/i.test(error.message)?'Ask your admin to run supabase/transfer.sql first.':error.message;break}
      closeModal();toast('Transferred to '+nameOf(to));if(isMgr())loadDrawer().catch(fail);else{closeDrawer();const v2=V[S.view];if(v2.load)v2.load();waBadge();updateBadge()}break}
    case'markPersonal':arm(t,async()=>{const lid=S.openLead;const {error}=await sb.rpc('mark_personal',{p_lead:lid});
      if(error){toast(/mark_personal|function/i.test(error.message)?'Ask your admin to run supabase/personal-calls.sql first':error.message);return}
      closeDrawer();toast('Removed. Calls with this number from your phone will not be logged again.');const v2=V[S.view];if(v2.load)v2.load()},'Click again: delete this lead');break;
    case'leadDel':arm(t,async()=>{const lid=S.openLead;closeDrawer();await R(sb.from('leads').delete().eq('id',lid));toast('Lead deleted');const v2=V[S.view];if(v2.load)v2.load()});break;
    case'aiOne':{t.disabled=true;const r=await fn({action:'call',lead_ids:[S.openLead],limit:1});toast(r.queued?'AI call started. The result will appear here.':(r.errors[0]||'Could not start the call'));loadDrawer();break}
    case'aiAssist':{const out=$('#aiOut');out.className='ai-out';out.textContent='Thinking…';t.disabled=true;try{const r=await fn({action:'assist',lead_id:S.openLead});out.textContent=r.text}catch(err){out.textContent=err.message}t.disabled=false;break}
    case'aiBackup':{if(!isAdmin())break;t.disabled=true;const {data:cur}=await R(sb.from('settings').select('data').eq('id',1).single());const d=cur.data||{};const was=!!d.ai?.backup?.enabled;d.ai={...(d.ai||{}),backup:{minutes:30,dailyCap:30,...(d.ai?.backup||{}),enabled:!was}};await R(sb.from('settings').update({data:d,updated_at:iso(now())}).eq('id',1));S.sd=null;S.sdirty=false;await loadBase();toast(!was?'Backup calls turned on':'Backup calls turned off');render();break}
    case'aiToggle':{if(!isAdmin())break;t.disabled=true;const {data:cur}=await R(sb.from('settings').select('data').eq('id',1).single());const d=cur.data||{};d.ai={...(d.ai||{}),enabled:!aiOn()};await R(sb.from('settings').update({data:d,updated_at:iso(now())}).eq('id',1));S.sd=null;S.sdirty=false;await loadBase();toast(d.ai.enabled?'AI calling turned on':'AI calling turned off');render();break}
    case'aiStart':{const n=Math.max(1,+$('#aiN').value||1);S.ai={camp:$('#aiCamp').value,queue:$('#aiQueue').value,n};t.disabled=true;$('#aiMsg').textContent='Starting calls…';
      try{const r=await fn({action:'call',filter:{campaign:S.ai.camp||null,queue:S.ai.queue},limit:n});$('#aiMsg').textContent=`${r.queued} calls started.${r.errors.length?' '+r.errors.length+' failed: '+r.errors.slice(0,2).join('; '):''}`;V.ai.load()}catch(err){$('#aiMsg').textContent=err.message}t.disabled=false;break}
    case'campEdit':campModal(id);break;
case'campQr':qrModal(id).catch(fail);break;case'qrUse':qrUse(id,t);break;case'qrMove':arm(t,()=>qrUse(id,t,true),'Click again to move it');break;case'qrDel':arm(t,()=>qrDel(id),'Click again to remove');break;case'qrDl':qrDl(v);break;
    case'campDel':arm(t,async()=>{await R(sb.from('campaigns').delete().eq('id',id));await loadBase();closeModal();toast('Campaign deleted. Its leads were kept.');render()});break;
    case'lfDates':S.lf.from='';S.lf.to='';S.page=0;S.sel.clear();render();break;
    case'ltab':{const tb=LTABS().find(x=>x[0]===v);if(!tb)break;S.lf={...S.lf,fu:'',prio:'',stage:'',scr:'',...tb[2]};S.page=0;S.sel.clear();render();break}
    case'lsDir':{S.lsort={...S.lsort,asc:!S.lsort.asc};S.page=0;V.leads.load().catch(fail);break}
    case'leadView':{try{localStorage.setItem('dp_leadview',splitPref()?'table':'split')}catch(er){}if(S.openLead&&!$('#dw')?.innerHTML){S.openLead=null;S.lead=null}render();break}
    case'lSort':{const so=S.lsort;S.lsort=so.k!==v?{k:v,asc:v==='name'}:so.asc===(v==='name')?{k:v,asc:!so.asc}:{k:'',asc:false};S.page=0;V.leads.load().catch(fail);break}
    case'moreF':S.moreF=!S.moreF;render();break;
    case'rowMenu':rowMenu(t,id);break;
    case'tbLink':tbLinkModal();break;
    case'tbSave':{const u=($('#tbUrl')?.value||'').trim();if(!u)return toast('Paste the link first');t.disabled=true;
      try{await rpc('training_cal_set_url',{p_url:u});closeModal();toast('Saved. Reading the calendar…');setTimeout(()=>{if(S.view==='training')V.training.load().catch(fail)},6000)}catch(e){t.disabled=false;fail(e)}break}
    case'fuTab':S.fuTab=v;S.fuLim=200;V.followups.load().catch(fail);break;
    case'fuMore':S.fuLim=(S.fuLim||200)+200;V.followups.load().catch(fail);break;
    case'rmStage':{$('#rowMenu')?.remove();const l=rmLead(id);if(!l)break;const r=await changeStage(l,v);if(r===false)break;if(!r?.kept)toast(`${l.name||'Lead'} moved to ${stage(v)?.name||v}`);rmReload();break}
    case'rmFu':{$('#rowMenu')?.remove();const l=rmLead(id);if(!l)break;const tt=+v;
      await R(sb.from('leads').update({next_follow_up_at:tt?iso(tt):null,...(mayPaid(l)&&(!tt||tt>endToday())?{pay_alert_at:null}:{})}).eq('id',id));await addActivity(id,'note',tt?'Follow-up set for '+fmtDT(tt):'Follow-up cleared');toast(tt?'Follow-up '+fmtDT(tt):'Follow-up cleared');rmReload();break}
    case'payYes':{$('#rowMenu')?.remove();const {data:l}=await R(sb.from('leads').select('*').eq('id',id).maybeSingle());if(!l){toast('This lead is not available to you.');break}const r=await changeStage(l,'won');if(r===false)break;toast(`${l.name||'Lead'} is Converted`);await payReload(id);break}
    case'payNo':{const l=payLead(id);$('#rowMenu')?.remove();await R(sb.from('leads').update({pay_alert_at:null}).eq('id',id));await addActivity(id,'note','Checked: not a payment');if(l)l.pay_alert_at=null;toast('Taken off the top of Follow-ups');await payReload(id);break}
    case'rmPrio':{$('#rowMenu')?.remove();await R(sb.from('leads').update({priority:v}).eq('id',id));toast(v?'Marked '+v[0].toUpperCase()+v.slice(1):'Priority cleared');rmReload();break}
    case'lfClear':S.lf={...S.lf,q:'',stage:'',camp:'',agent:'',source:'',prio:'',scr:'',lang:'',fu:'',from:'',to:''};S.page=0;S.sel.clear();render();break;
    case'campLeads':S.lf={q:'',stage:'',camp:id,agent:'',source:'',prio:'',scr:'',fu:''};S.page=0;go('leads');break;
    case'campDial':S.dialSetup.camp=id;S.dialer=null;go('dialer');break;
    case'memberEdit':memberModal(id);break;
    case'memberPass':{const pw=$('#mPass').value;if(pw.length<6)return toast('Use at least 6 characters');t.disabled=true;
      const {error}=await sb.rpc('set_member_password',{p_id:id,p_password:pw});t.disabled=false;
      if(error){toast(/set_member_password|function/i.test(error.message)?'Run supabase/team.sql in Supabase → SQL Editor first':error.message);break}
      $('#mPass').value='';toast('Password changed');break}
    case'memberDel':arm(t,async()=>{const{error}=await sb.rpc('remove_member',{p_id:id});if(error){if(!/remove_member|function/i.test(error.message))throw error;await R(sb.from('profiles').delete().eq('id',id))}await loadBase();closeModal();toast('Removed. Their leads are now unassigned.');render()});break;
    case'approve':{await R(sb.from('profiles').update({active:true,role:$('#ap-'+id).value}).eq('id',id));toast('Approved');render();break}
    case'distribute':distributeModal();break;
    case'dsRun':{const ids=$$('.dsA:checked').map(x=>x.value);if(!ids.length)return toast('Pick at least one person');t.disabled=true;const n=await rpc('distribute_leads',{p_which:$('#dsWhich').value,p_campaign:$('#dsCamp').value||null,p_agents:ids});closeModal();toast(`${n} leads shared out`);render();break}
    case'fuDial':{const agent=isMgr()?S.fuAgent:S.me.id;let q=sb.from('leads').select('id').not('stage','in','(won,lost)').eq('dnd',false).lt('next_follow_up_at',iso(endToday())).order('pay_alert_at',{ascending:false,nullsFirst:false}).order('next_follow_up_at').limit(500);if(agent)q=q.eq('assigned_to',agent);if(S.fuCamp)q=q.eq('campaign_id',S.fuCamp);const {data}=await R(q);startDialer(data.map(x=>x.id));break}
    case'dsQ':S.dialSetup.queue=v;render();break;
    case'dStart':{t.disabled=true;const d=S.dialSetup;let q=queueQuery('id');q=d.order==='new'?q.order('created_at',{ascending:false}):d.order==='hot'?(d.queue==='fresh'?q.order('priority_rank').order('created_at',{ascending:false}):q.order('priority_rank').order('next_follow_up_at',{nullsFirst:false})):d.queue==='due'?q.order('pay_alert_at',{ascending:false,nullsFirst:false}).order('next_follow_up_at'):q.order('created_at');const {data}=await R(q.limit(500));startDialer(data.map(x=>x.id));break}
    case'dSkip':tStop('dc');S.dialer.skipped++;S.dialer.i++;S.pick.dc=null;render();break;
    case'dEnd':tStop('dc');S.dialer=null;render();break;
    case'saveSet':{S.sdSave=JSON.stringify(S.sd);try{const ch=new Set(Object.keys(S.sd).filter(k=>JSON.stringify(S.sd[k])!==JSON.stringify(S.sd0?.[k]))),d=clone(S.sd);delete d.languagesText;delete d.sourcesText;delete d.lostReasonsText;

      if(d.targets){const num=x=>{const n=Math.round(+x);return n>0?n:''};const T=d.targets;['calls','connected','converted'].forEach(k=>T[k]=num(T[k]));for(const [uid,o] of Object.entries(T.agents||{})){['calls','connected','converted'].forEach(k=>{o[k]=num(o[k]);if(o[k]==='')delete o[k]});if(!Object.keys(o).length)delete T.agents[uid]}}
      d.scripts=(d.scripts||[]).filter(x=>(x.body||'').trim());d.sources=d.sources.filter(Boolean);d.languages=(d.languages||[]).filter(Boolean);(d.assignment?.rules||[]).forEach(r=>{if(r.mode!=='people')r.agents=[]});['startHour','endHour','maxBatch'].forEach(k=>d.ai[k]=+d.ai[k]||DEF.ai[k]);
      // Write only what was changed on this page. Everything else keeps its newest value: other admins, the Automations page and the look are saved at once
      const cur=(await R(sb.from('settings').select('data').eq('id',1).maybeSingle())).data?.data||{},own=['look','tint','autoMsg','away','askProgram','askPlace','nurture','speedToLead','notNow','dailySummary'];
      new Set([...Object.keys(d),...Object.keys(cur),...own]).forEach(k=>{if(!own.includes(k)&&ch.has(k))return;if(k in cur)d[k]=cur[k];else if(own.includes(k))delete d[k]});if(cur.ai?.backup)d.ai.backup=cur.ai.backup;
      if(ch.has('scripts')&&Array.isArray(cur.scripts)){const was=new Map((S.sd0?.scripts||[]).map(x=>[x.id,JSON.stringify(x)])),mine=new Map(d.scripts.map(x=>[x.id,x])),same=x=>was.get(x.id)===JSON.stringify(x);   // call scripts one by one: another admin's new and changed ones stay
        d.scripts=[...cur.scripts.filter(x=>mine.has(x.id)||!was.has(x.id)).map(x=>{const m=mine.get(x.id);return m&&!same(m)?m:x}),...d.scripts.filter(x=>!cur.scripts.some(y=>y.id===x.id)&&!same(x))]}
      await R(sb.from('settings').update({data:d,updated_at:iso(now())}).eq('id',1));if(JSON.stringify(S.sd)===S.sdSave){S.sdirty=false;S.sd=null}await loadBase();toast('Settings saved');if(S.view==='settings'&&!S.sdirty)render()}
      catch(e){throw S.view==='settings'?e:new Error('Your changes in Settings may not be saved. Please open Settings and check them.')}finally{S.sdSave=0}break}
    case'setAdd':{const d=S.sd;if(v==='dispositions')d.dispositions.push({id:gid('d'),name:'New outcome',connected:true,stage:'',fu:false});if(v==='stages')d.stages.splice(d.stages.length-2,0,{id:gid('s'),name:'New stage'});if(v==='templates')d.templates.push({id:gid('t'),name:'New template',channel:'whatsapp',body:'Hi {name}, '});if(v==='scripts')d.scripts.push({id:gid('sc'),name:'',campaign_id:'',language:'',body:''});S.sdirty=true;render();break}
    case'setDel':{const[k,i]=v.split('.');if(k==='stages'){const sid=S.sd.stages[+i].id;const {count}=await R(sb.from('leads').select('id',{count:'exact',head:true}).eq('stage',sid));if(count)return toast(`${count} leads are in this stage. Move them first.`)}S.sd[k].splice(+i,1);S.sdirty=true;render();break}
    case'setUp':{const i=+v;const s=S.sd.stages;if(i>1&&!['won','lost'].includes(s[i-1].id)){[s[i-1],s[i]]=[s[i],s[i-1]];S.sdirty=true;render()}break}
  }}catch(err){fail(err);if(t.disabled)t.disabled=false}
});
let qT;
document.addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='lq'){S.lf.q=t.value;S.page=0;clearTimeout(qT);qT=setTimeout(()=>V.leads.load().catch(fail),/^\s*\S{1,2}\s*$/.test(t.value)?1500:350)}   // one or two letters are searched the slow way: only when nothing more is typed
  else if(t.dataset.sp&&t.type!=='checkbox'&&t.tagName!=='SELECT'){if(t.dataset.sp==='sourcesText')S.sd.sources=t.value.split('\n').map(s=>s.trim());else if(t.dataset.sp==='languagesText')S.sd.languages=t.value.split('\n').map(s=>s.trim()).filter(Boolean);else if(t.dataset.sp==='lostReasonsText')S.sd.lostReasons=t.value.split('\n').map(s=>s.trim()).filter(Boolean);else if(t.dataset.sp.startsWith('ai.agents.')){S.sd.ai.agents[t.dataset.sp.slice(10)]=t.value.trim()}else setPath(S.sd,t.dataset.sp,t.value);if(!S.sdirty){S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false}}
});
document.addEventListener('change',async e=>{
  const t=e.target,id=t.id;
  try{
  if(id==='hAgent'){S.hAgent=t.value;return V.home.load()}
  if(id==='lrP'){S.lr.p=t.value;if(t.value==='c'&&S.lr.from==null){S.lr.from=sod(now());S.lr.to=sod(now())}return lrLoad()}
  if(id==='lrFrom'||id==='lrTo'){if(!t.value)return;const v=new Date(t.value+'T00:00').getTime();if(id==='lrFrom'){S.lr.from=v;if((S.lr.to??v)<v)S.lr.to=v}else{S.lr.to=v;if((S.lr.from??v)>v)S.lr.from=v}return lrLoad()}
  if(id&&id.startsWith('lf-')){S.lf[id.slice(3)]=t.value;S.page=0;S.sel.clear();return render()}   // re-draw so the chosen filters are highlighted and "Clear all filters" shows
  if(id==='lsSort'){const k=t.value;S.lsort={k,asc:k==='name'||k==='next_follow_up_at'};S.page=0;return V.leads.load()}
  if(id==='selAll'){(S.pageLeads||[]).forEach(l=>t.checked?S.sel.add(l.id):S.sel.delete(l.id));return V.leads.load()}
  if(t.classList.contains('selOne')){t.checked?S.sel.add(t.dataset.id):S.sel.delete(t.dataset.id);return V.leads.load()}
  if(id==='bk-agent'||id==='bk-stage'||id==='bk-camp'){const v=t.value;if(!v)return;const ids=[...S.sel];t.disabled=true;
    if(id==='bk-agent'){if(v==='_rr')await roundRobin(ids,callers().map(m=>m.id));else{await assignLeads(ids,v==='_none'?null:v);toast(`${ids.length} leads assigned`)}}
    if(id==='bk-stage'){const d={stage:v},rows=[];let un=false;   // rows: the leads as they are now
      for(const c of chunk(ids,200)){const {data}=await R(sb.from('leads').select('id,stage,tags,screen_dates,screen_fee,contact_only').in('id',c));rows.push(...(data||[]))}
      let todo=rows;
      if(SCR_STAGES.includes(v)){todo=rows.filter(x=>x.contact_only||(x.screen_dates&&x.screen_fee));
        if(!todo.length){t.disabled=false;t.value='';return toast(`None of these leads has both call answers (dates and fee). Open each lead and record them before marking ${stage(v)?.name||v}.`)}}
      if(v==='lost'&&S.hasLost){let one=null;if(ids.length===1){const {data}=await sb.from('leads').select('id,stage,campaign_id,screen_dates,screen_fee').eq('id',ids[0]).maybeSingle();one=data}
        const r=await askLost(ids.length,one);if(r===null){t.disabled=false;t.value='';return}if(typeof r==='object'){d.stage=r.stage;un=!!r.unreach}else d.lost_reason=r}
      const to=d.stage,moved=todo.filter(x=>stId(x)!==to),both=to===OLD?moved:to==='won'?moved.filter(isOld):[],rest=todo.filter(x=>to==='won'?!isOld(x):to!==OLD);
      if(both.length)await saveOld(both,to);
      for(const c of chunk(rest,200)){await R(sb.from('leads').update(d).in('id',c.map(x=>x.id)));const h=c.filter(x=>stId(x)!==to);   // no entry for a lead that was there already: it would count as converted again
        if(h.length)await R(sb.from('activities').insert(h.map(x=>({lead_id:x.id,actor_id:S.me.id,kind:'stage',data:{from:stHist(x),to}}))))}
      if(un)await markUnreach(todo.map(x=>x.id));toast(un?`${todo.length} leads kept in Follow-up, next call in 7 days`:`${moved.length} leads moved`+(todo.length>moved.length?` · ${todo.length-moved.length} already there`:'')+(todo.length<rows.length?` · ${rows.length-todo.length} left as they were: no dates or fee answer yet`:''))}
    if(id==='bk-camp'){for(const c of chunk(ids,200))await R(sb.from('leads').update({campaign_id:v==='_none'?null:v}).in('id',c));toast(`${ids.length} leads updated`)}
    S.sel.clear();return V.leads.load()}
  if(id==='fuAgent'){S.fuAgent=t.value;S.fuTab='';return V.followups.load()}
  if(id==='fuCamp'){S.fuCamp=t.value;S.fuTab='';return V.followups.load()}
  if(id==='pfCamp'){S.pf.camp=t.value;return V.pipeline.load()}
  if(id==='pfAgent'){S.pf.agent=t.value;return V.pipeline.load()}
  if(id==='rFrom'||id==='rTo'){if(!t.value)return;S.rep[id==='rFrom'?'from':'to']=new Date(t.value+'T00:00').getTime();if(S.rep.to<S.rep.from)S.rep.to=S.rep.from;S.rep.preset='';$$('[data-act=rRange]').forEach(x=>x.setAttribute('aria-pressed','false'));return V.reports.load()}
  if(id==='rAgent'){S.rep.agent=t.value;return V.reports.load()}
  if(id==='lPS'){S.PS=+t.value||100;try{localStorage.setItem('dialbook.ps',String(S.PS))}catch(e){}S.page=0;return V.leads.load()}
  if(id==='rPreset'&&t.value){const d=new Date(),y=d.getFullYear(),m=d.getMonth(),k=t.value;const start=k==='y0'?new Date(y,0,1):new Date(y,m-(k==='m1'?1:k==='m3'?2:k==='m6'?5:0),1);const end=k==='m1'?new Date(y,m,0):d;
    S.rep.from=sod(start.getTime());S.rep.to=sod(end.getTime());if($('#rFrom'))$('#rFrom').value=toDateInput(S.rep.from);if($('#rTo'))$('#rTo').value=toDateInput(S.rep.to);return V.reports.load()}
  if(id==='rCamp'){S.rep.camp=t.value;return V.reports.load()}
  if(id==='dsC'){S.dialSetup.camp=t.value;return V.dialer.load()}
  if(id==='dsW'){S.dialSetup.who=t.value;return V.dialer.load()}
  if(id==='dsO'){S.dialSetup.order=t.value;return}
  if(t.dataset.lset){const l=S.lead;if(!l)return;const k=t.dataset.lset;const v=t.type==='checkbox'?t.checked:(t.value||null);
    if(k==='stage'){if(await changeStage(l,v)===false)return loadDrawer()}else if(k==='assigned_to'){await assignLeads([l.id],v)}else{if((k==='city'||k==='state')&&(v||'')===(l[k]||''))return;await R(sb.from('leads').update({[k]:(k==='priority'||k==='language'||k==='city')?(v||''):(k==='state'?(v||'').trim()||null:v)}).eq('id',l.id))}
    toast('Saved');return loadDrawer()}
  if(t.dataset.sp){const v=t.type==='checkbox'?t.checked:t.value;setPath(S.sd,t.dataset.sp,v);S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false}
  }catch(err){fail(err);if(t.dataset&&t.dataset.lset&&S.lead)loadDrawer();if(id==='bk-agent'||id==='bk-stage'||id==='bk-camp'){t.disabled=false;t.value='';if(S.view==='leads')V.leads.load()}}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('#md').innerHTML){closeModal();histUnmark('md')}else if(S.openLead&&$('#dw')?.innerHTML){closeDrawer();histUnmark('dw')}}});
let dragId=null;
document.addEventListener('dragstart',e=>{const c=e.target.closest&&e.target.closest('.kcard');if(!c)return;dragId=c.dataset.id;try{e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move'}catch(_){}});
document.addEventListener('dragover',e=>{const c=e.target.closest&&e.target.closest('.col[data-stage]');if(!c||!dragId)return;e.preventDefault();$$('.col.over').forEach(x=>x!==c&&x.classList.remove('over'));c.classList.add('over')});
document.addEventListener('drop',async e=>{const c=e.target.closest&&e.target.closest('.col[data-stage]');$$('.col.over').forEach(x=>x.classList.remove('over'));if(!c||!dragId)return;e.preventDefault();const lid=dragId;dragId=null;
  try{const {data:l}=await R(sb.from('leads').select('id,stage,tags,name,campaign_id,contact_only').eq('id',lid).single());if(stId(l)!==c.dataset.stage){const r=await changeStage(l,c.dataset.stage);if(r===false)return V.pipeline.load();if(!r?.kept)toast(`${l.name} moved to ${stage(c.dataset.stage)?.name}`);V.pipeline.load()}}catch(err){fail(err)}});
document.addEventListener('dragend',()=>{dragId=null;$$('.col.over').forEach(x=>x.classList.remove('over'))});


/* =================================================================== */
/* WhatsApp: team inbox, templates, connected numbers, QR login         */
/* =================================================================== */
S.wa={accounts:[],templates:[],lead:null,f:{unread:false,agent:'',q:'',acc:''},gateway:false,gatewayUrl:'',sendAcc:'',unread:0,qrPoll:null,loaded:false};
const PROV={meta:'WhatsApp Business API (Meta)',twilio:'Twilio WhatsApp',custom:'Other WhatsApp API',qr:'Own WhatsApp (QR)'};
async function waFn(body){const{data,error}=await sb.functions.invoke('whatsapp',{body});if(error){let m=error.message;try{const j=await error.context.json();if(j&&j.error)m=j.error}catch(_){}throw new Error(m)}if(data&&data.error)throw new Error(data.error);return data}
async function loadWa(){
  try{const [a,t]=await Promise.all([R(sb.from('wa_accounts').select('*').order('created_at')),R(sb.from('wa_templates').select('*').order('name'))]);S.wa.accounts=a.data;S.wa.templates=t.data;S.wa.loaded=true}
  catch(e){if(!S.wa.loaded){S.wa.accounts=[];S.wa.templates=[];S.wa.missing=true}}
}
async function waBadge(){try{S.wa.unread=await rpc('wa_unread_count',{})||0;renderNav()}catch(e){}}
const waUsable=()=>S.wa.accounts.filter(a=>(a.shared||a.owner_id===S.me.id)&&a.status==='connected');
// Templates that can't be sent yet or any more (waiting for Meta, rejected, paused …)
const tplOff=t=>/REJECTED|DISABLED|PAUSED|PENDING|IN_APPEAL|DELETED|LIMIT_EXCEEDED/i.test(t.status||'');
const waNeedsTemplate=(acc,lastIn)=>acc&&(acc.provider==='meta'||acc.provider==='twilio')&&(!lastIn||now()-ts(lastIn)>24*36e5);
function openChat(leadId){S.wa.lead=leadId;closeDrawer();closeModal();go('wa')}
/* A failed WhatsApp message: a plain-language reason, with the provider's own words under "Details" */
/* Which WhatsApp a message went through: the company number (Interakt / Meta / Twilio…) or an employee's own WhatsApp
   linked with a QR code. Every message shows it, so nobody mixes up the two. */
const waChan=a=>a&&a.provider==='qr'?'own':'biz';
const waChanName=a=>!a?'Company number':a.provider==='qr'?(!a.owner_id?'Own WhatsApp':`${a.owner_id===S.me.id?'Your':(nameOf(a.owner_id)||'Staff').split(' ')[0]+"'s"} own WhatsApp`):'Company number';
const waChanTag=(a,pre='')=>`<span class="ch-tag ch-${waChan(a)}">${ic(waChan(a)==='own'?'mobile':'bldg')}${esc(pre+(pre?waChanName(a).replace(/^(Your|Company)/,w=>w.toLowerCase()):waChanName(a)))}</span>`;
const waBothKinds=()=>S.wa.accounts.some(a=>a.provider==='qr')&&S.wa.accounts.some(a=>a.provider!=='qr');
function waErrHTML(err){const e=String(err||'');let why='The provider did not accept this message.';
  let t=e.match(/no approved template found with name '([^']+)' and language '([^']+)'/i);
  if(t)why=`Template “${t[1]}” (${t[2]}) is not approved in Interakt under this exact name and language. Check Interakt → Templates, then Settings → WhatsApp → Templates here.`;
  else if(/re-?engagement|24.?hour|outside.*window|131047/i.test(e))why='More than 24 hours since the customer last wrote: only an approved template can be sent.';
  else if(/not.*(a )?whatsapp|invalid.*(number|phone)|131026|incapable/i.test(e))why='This number does not seem to be on WhatsApp.';
  else if(/balance|credit|wallet|insufficient/i.test(e))why='Not enough balance in the WhatsApp provider account.';
  else if(/param|variable|placeholder/i.test(e))why='The template values do not match the template (number of {{1}}, {{2}}… values).';
  else if(/unauth|token|api key|401|403/i.test(e))why='The WhatsApp provider rejected the API key. Check Settings → WhatsApp.';
  else if(/ecosystem|131049/i.test(e))why='WhatsApp held this back: this person has had many marketing messages lately (from all businesses). Please call them. After a block, Dialpro pauses automatic marketing messages to that person for a week.';
  else if(/experiment|130472/i.test(e))why='WhatsApp is testing “no marketing messages” on this number. Please call them. Dialpro pauses automatic marketing messages to that person for 30 days.';
  else if(/undeliverable|user not found|not available for the organization|131026/i.test(e))why='This number does not seem to be on WhatsApp, or cannot receive messages.';
  else if(/stop receiving marketing|opted.?out|131050/i.test(e))why='This person has turned off marketing messages from us on WhatsApp.';
  else if(/did not answer within|answered (504|524)|time-?out|timed out/i.test(e))why='The WhatsApp provider did not answer in time. The message may still have arrived, so please check with the customer before you send it again.';
  else if(/something went wrong|answered 5\d\d|503|upstream/i.test(e))why='WhatsApp or the provider had a problem at that moment. Send it again.';
  return `<div class="wa-err"><b>Not delivered</b><span>${esc(why)}</span><details><summary>Details</summary>${esc(e)}</details></div>`}
// A message's text, or for a picture / video sent as a file ("📎 name, caption, link") the picture itself
// (a photo or file from a customer has its link in media_url, supabase/payment-alert.sql; before 29 Dec 2026 only the word "None" was saved)
const MEDIA={image:'📷 Photo',video:'🎬 Video',document:'📄 File',audio:'🎤 Voice message',sticker:'Sticker',media:'📎 File'};
const mediaTxt=b=>{const t=String(b||'').trim(),k=(t.match(/^\[([a-z]+)\]$/)||[])[1];return t==='None'?'📎 Photo or file':k&&MEDIA[k]||t};
function waBodyHTML(m){let b=String(m.body||'');const k=m.media_type,own=/^https:\/\/\S+$/.test(m.media_url||'')?m.media_url:'';
  if(k&&(b.trim()==='None'||/^\[[a-z]+\]$/.test(b.trim())))b='';
  const url=own||((k==='image'||k==='video')?(b.match(/https:\/\/\S+/g)||[]).pop():'');
  if(!url)return k&&!b?`<span class="bub-t"><i>${MEDIA[k]||MEDIA.media}</i></span>${m.direction==='in'?`<span class="bub-na">${waChan(S.wa.accounts.find(a=>a.id===m.account_id))==='own'?'Open it in WhatsApp on that phone':'Open it in Interakt'}</span>`:''}`:`<span class="bub-t">${esc(b)||'<i>(empty)</i>'}</span>`;
  const cap=own?b.trim():b.split('\n').filter(x=>!x.startsWith('📎')&&x.trim()!==url).join('\n').trim(),name=(b.match(/^📎 (.+)$/m)||[])[1]||'',u=esc(url);
  return (k==='image'||k==='sticker'?`<a href="${u}" target="_blank" rel="noopener" title="Open full size"><img class="bub-img" src="${u}" alt="${esc(name||'Picture')}" loading="lazy"></a>`
    :k==='video'?`<video class="bub-img" src="${u}" controls preload="metadata"></video>`
    :k==='audio'?`<audio class="bub-aud" src="${u}" controls preload="none"></audio>`
    :`<a class="bub-file" href="${u}" target="_blank" rel="noopener">${ic('file')}<span>Open the file</span></a>`)+(cap?`<span class="bub-t">${esc(cap)}</span>`:'')}
function tick(s){return s==='read'?'<span title="Read" style="color:var(--accent)">✓✓</span>':s==='delivered'?'<span title="Delivered">✓✓</span>':s==='failed'?'<span title="Not sent" class="prio-hot">!</span>':s==='queued'?'<span title="Sending">…</span>':'<span title="Sent">✓</span>'}
function fmtWhen(t){t=ts(t);if(!t)return'';return sod(t)===sod(now())?new Date(t).toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}):fmtD(t)}

V.wa={mount(){
  const setupHint=!S.wa.accounts.length?`<div class="banner"><b>No WhatsApp connected yet.</b><span>${isAdmin()?'Connect your company number (WhatsApp Business API or any provider), or link your own WhatsApp with a QR code.':'Ask your admin to connect the company number, or link your own WhatsApp with a QR code.'}</span><button class="btn sm primary" data-act="nav" data-v="settings">Open WhatsApp settings</button></div>`:'';
  const f=S.wa.f;
  return head('WhatsApp',(isMgr()?'Every chat your team has with leads, in one place.':'Your chats with your leads.')+(waBothKinds()?`<span class="wa-legend">${waChanTag(S.wa.accounts.find(a=>a.provider!=='qr'))}${waChanTag({provider:'qr',owner_id:''})}</span>`:''),`<button class="btn" data-act="nav" data-v="settings">${ic('gear')}WhatsApp settings</button>`)+setupHint+
  `<div class="wa-wrap ${S.wa.lead?'wa-open':''}" id="waWrap"><div class="wa-list"><div class="wa-tools"><input class="input" id="waQ" type="search" placeholder="Search name or number" value="${esc(f.q)}" aria-label="Search chats">
    <div class="row wa-frow"><div class="wa-seg" role="group" aria-label="Which chats to show"><button type="button" data-act="waShow" data-v="all" aria-pressed="${!f.unread}">All</button><button type="button" data-act="waShow" data-v="unread" aria-pressed="${!!f.unread}">Unread</button></div>${isMgr()?`<select class="input" id="waAgent" style="width:auto;flex:1" aria-label="Employee">${agentOpts(f.agent,'All employees')}</select>`:''}</div>
    ${S.wa.accounts.length>1?`<select class="input" id="waAccF" aria-label="WhatsApp number">${opt('','All numbers',f.acc)}${S.wa.accounts.map(a=>opt(a.id,a.provider==='qr'?`${a.owner_id===S.me.id?'My':nameOf(a.owner_id).split(' ')[0]+"'s"} WhatsApp`:`${a.name}${a.phone?' · '+a.phone:''}`,f.acc)).join('')}</select>`:''}</div>
    <div id="waConvs">${S.wa.convHTML&&S.wa.convKey===waConvKey()?S.wa.convHTML:loadingHTML}</div></div>
    <div class="wa-thread" id="waThread">${S.wa.lead?loadingHTML:'<div class="empty" style="margin:16px">Pick a chat on the left, or press WhatsApp on any lead to start one.</div>'}</div></div>`;
},async load(){
  const rv=S.rv;if(!S.wa.loaded)await loadWa();
  const f=S.wa.f;const th=S.wa.lead&&!S.wa.skipThread?waThread(rv).catch(()=>{}):null;S.wa.skipThread=false;   // the open chat loads at the same time as the list
  const convs=await rpc('wa_conversations',{p_agent:isMgr()?(f.agent||null):null,p_account:f.acc||null,p_unread:f.unread,p_search:f.q.trim(),p_limit:200});
  if(rv!==S.rv)return;const box=$('#waConvs');if(!box)return;
  const both=waBothKinds();
  box.innerHTML=convs.length?convs.map(c=>{const who=c.last_dir==='out'?(c.last_sender===S.me.id?'You':c.last_sender?nameOf(c.last_sender).split(' ')[0]:'Auto'):'';
    return `<button class="wa-conv ${S.wa.lead===c.lead_id?'on':''}${c.unread?' unread':''}" data-act="waOpen" data-id="${c.lead_id}">${avatar(c.lead_name||c.phone)}
    <span class="grow"><span class="wa-l1"><b class="wa-name">${esc(c.lead_name||c.phone)}</b><span class="wa-time">${esc(fmtWhen(c.last_at))}</span></span>
    <span class="wa-l2"><span class="wa-snip">${both?waChanTag(S.wa.accounts.find(a=>a.id===c.last_account)):''}${who?`<span class="wa-who">${esc(who)}:</span> `:''}${esc(mediaTxt(c.last_body).replace(/\s+/g,' ').slice(0,90))}</span>${c.unread?`<span class="wa-unread">${c.unread}</span>`:''}</span>
    ${isMgr()&&c.assigned_to?`<span class="wa-agent">${avatar(nameOf(c.assigned_to),'xs',c.assigned_to)}${esc(nameOf(c.assigned_to))}</span>`:''}</span></button>`}).join(''):`<div class="wa-none"><p class="muted small">${f.q?`No ${f.unread?'unread ':''}chats match “${esc(f.q.trim())}”.`:f.unread?'No unread chats.':'No chats yet.'}</p>${f.unread?'<button class="btn sm" data-act="waShow" data-v="all">Show all chats</button>':''}</div>`;
  S.wa.convHTML=box.innerHTML;S.wa.convKey=waConvKey();
  if(th)await th;
}};
const waConvKey=()=>{const f=S.wa.f;return [S.me&&S.me.id,f.agent||'',f.acc||'',f.unread?1:0,(f.q||'').trim()].join('|')};

/* Show a list again, replacing only the entries that changed (each entry is one element): the others keep their picture and a playing video */
function patchList(box,parts){
  const old=box._parts||[],kids=[...box.children],el=h=>{const t=document.createElement('template');t.innerHTML=h;return t.content};box._parts=parts;
  if(!old.length||kids.length!==old.length){box.innerHTML=parts.join('');return}
  if(parts.length===old.length){parts.forEach((h,i)=>{if(h!==old[i])kids[i].replaceWith(el(h))});return}
  let a=0,z=0;while(a<old.length&&a<parts.length&&old[a]===parts[a])a++;
  while(z<old.length-a&&z<parts.length-a&&old[old.length-1-z]===parts[parts.length-1-z])z++;
  kids.slice(a,old.length-z).forEach(k=>k.remove());box.insertBefore(el(parts.slice(a,parts.length-z).join('')),kids[old.length-z]||null);
}
/* The open chat. A refresh leaves alone what has not changed: the reply being typed and the place in older messages. jump = a message was sent from here */
async function waThread(rv,jump){
  const id=S.wa.lead;S.wa.due=false;const [lr,mr,ar,pr]=await Promise.all([sb.from('leads').select('*').eq('id',id).maybeSingle(),sb.from('wa_messages').select('*').eq('lead_id',id).order('created_at',{ascending:false}).limit(300),
    sb.from('activities').select('text,created_at').eq('lead_id',id).like('text','Came from an ad%').order('created_at',{ascending:false}).limit(1),
    sb.rpc('wa_lead_pause',{p_lead:id})]);   // until when WhatsApp marketing to them is paused (supabase/wa-marketing-pause.sql)
  if(rv!==S.rv||S.wa.lead!==id)return;const th=$('#waThread');if(!th)return;
  const same=S.wa.threadLead?.id===id&&!!$('#waMsgs');   // this chat is on the screen already
  if(lr.error||mr.error){S.wa.due=true;if(!same)th.innerHTML='<div class="empty" style="margin:16px">Could not load this chat. Check your internet and open it again.</div>';return}
  const l=lr.data;if(!l){th.innerHTML='<div class="empty" style="margin:16px">This lead is not available to you.</div>';return}
  S.wa.at=now();const msgs=(mr.data||[]).reverse();const lastIn=[...msgs].reverse().find(m=>m.direction==='in')?.created_at;
  const usable=waUsable();
  if(!S.wa.sendAcc||!usable.find(a=>a.id===S.wa.sendAcc)){const lastAcc=[...msgs].reverse().find(m=>m.account_id&&usable.find(a=>a.id===m.account_id))?.account_id;S.wa.sendAcc=lastAcc||usable[0]?.id||''}
  const acc=S.wa.accounts.find(a=>a.id===S.wa.sendAcc);
  const mixed=new Set(msgs.map(m=>waChan(S.wa.accounts.find(x=>x.id===m.account_id)))).size>1;   // this chat used both the company number and someone's own WhatsApp
  let lastDay='';const parts=[];msgs.forEach(m=>{const a=S.wa.accounts.find(x=>x.id===m.account_id);const dd=new Date(ts(m.created_at));const day=dd.toDateString();const out=m.direction==='out';
    const sep=day!==lastDay?`<div class="wa-day"><span>${esc(day===new Date().toDateString()?'Today':day===new Date(now()-DAY).toDateString()?'Yesterday':dd.toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short'}))}</span></div>`:'';lastDay=day;
    if(sep)parts.push(sep);parts.push(`<div class="bub ${m.direction} ch-${waChan(a)}${m.error?' has-err':''}"><div class="bub-in">${m.template_name?`<span class="bub-tpl">${ic('flag')}Template · ${esc(m.template_name)}</span>`:''}${waBodyHTML(m)}${m.error?waErrHTML(m.error):''}
    <div class="bub-meta" title="${esc((a?a.name+' · ':'')+fmtDT(m.created_at))}">${out?waChanTag(a):mixed?waChanTag(a,'to '):''}<span class="bub-when">${out?esc(m.sender_id?nameOf(m.sender_id).split(' ')[0]:'Automatic')+' · ':''}${esc(dd.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'}))} ${out?tick(m.status):''}</span></div></div></div>`)});
  if(!msgs.length)parts.push('<p class="muted small" style="text-align:center">No messages yet. Say hello, or send an approved template.</p>');
  const needT=waNeedsTemplate(acc,lastIn);
  // the Facebook/Instagram ad the chat came from ("Hello! Can I get more info on this?" says nothing by itself)
  const adTxt=ar?.data?.[0]?.text||'',adBody=((adTxt.match(/ body: (.*?)(?: · (?:headline|media_type|image_url|video_url):|$)/s)||[])[1]||(adTxt.match(/ headline: (.*?)(?: · |$)/s)||[])[1]||'').split('\n').map(x=>x.trim()).filter(Boolean)[0]||'';
  const adNote=adTxt?`<div class="wa-adnote">Came from a Facebook/Instagram ad${adBody?`: “${esc(adBody.slice(0,140))}”`:''}${camp(l.campaign_id)?`<br>Program: <b>${esc(camp(l.campaign_id).name)}</b>`:'<br><b>Program not known: ask which training and which city.</b>'}</div>`:'';
  const strip=payStrip(l,'chat');
  const headH=`<div class="wa-head"><button class="btn sm ghost wa-back" data-act="waBack" aria-label="Back to chats">‹</button>${avatar(l.name||l.phone)}<div class="grow" style="min-width:0"><div class="wa-hname"><b>${esc(l.name||'Unnamed')}</b>${stagePill(stId(l))}<span id="waWin"></span></div><div class="small muted wa-hsub">${esc(l.phone)}${camp(l.campaign_id)?' · '+esc(camp(l.campaign_id).name):' · <b class="wa-noprog">Program not known: ask which training and city</b>'}${isMgr()&&l.assigned_to?' · '+esc(nameOf(l.assigned_to)):''}</div></div><button class="btn sm" data-act="lead" data-id="${l.id}">${ic('leads')}<span class="hide-sm">Open lead</span></button>${l.dnd?'':`<a class="btn sm call" href="tel:${esc(normPhone(l.phone))}" aria-label="Call ${esc(l.name||'')}">${ic('phone')}</a>`}</div>`;
  if(!same)th.innerHTML=headH+'<div id="waPay"></div><div class="wa-msgs" id="waMsgs"></div><div class="wa-comp" id="waComp"></div>';
  else if(S.wa.headH!==headH)th.querySelector('.wa-head').outerHTML=headH;
  S.wa.headH=headH;{const w=$('#waPay');if(w&&w._h!==strip){w._h=strip;w.innerHTML=strip}}
  // the newest message stays in view, unless somebody scrolled up to read older ones
  const mb=$('#waMsgs'),end=()=>{mb.scrollTop=mb.scrollHeight};if(!mb.onscroll)mb.onscroll=()=>{mb._up=mb.scrollHeight-mb.scrollTop-mb.clientHeight>80};
  if(jump)mb._up=false;patchList(mb,adNote?[adNote,...parts]:parts);if(!mb._up)end();
  $$('#waMsgs .bub-img').forEach(im=>{if(im._end)return;im._end=true;im.addEventListener(im.tagName==='IMG'?'load':'loadedmetadata',()=>{if(!mb._up)end()},{once:true})});
  const win=$('#waWin');if(win){const left=lastIn?ts(lastIn)+DAY-now():0;win.innerHTML=!acc||acc.provider==='qr'?'':left>0?`<span class="wa-win ok" title="Free messages are allowed until ${esc(fmtDT(ts(lastIn)+DAY))}"><span class="wa-win-l">Reply window · </span>${left>36e5?Math.floor(left/36e5)+'h':Math.max(1,Math.round(left/6e4))+'m'} left</span>`:'<span class="wa-win tpl" title="The customer has not messaged in the last 24 hours">Template only</span>'}
  const pz=S.wa.pause=pr&&!pr.error&&pr.data&&ts(pr.data)>now()?ts(pr.data):0,off=pz>now()+365*DAY;
  const compH=typed=>usable.length?`<div class="wa-tbar"><label class="wa-from ch-${waChan(acc)}">${ic(waChan(acc)==='own'?'mobile':'bldg')}<span>From</span><select class="input" id="waAcc" aria-label="Send from">${usable.map(a=>opt(a.id,a.provider==='qr'?waChanName(a):`Company number · ${a.name}`,S.wa.sendAcc)).join('')}</select></label><button class="btn sm" data-act="waTpl">${ic('flag')}Template</button><button class="btn sm" data-act="waSaved" ${needT?'disabled title="Only templates can be sent until the customer replies"':''}>${ic('msg')}Saved replies</button><button class="btn sm" data-act="waAttach" ${needT?'disabled title="Only templates can be sent until the customer replies"':''}>📎 File</button><span class="spacer"></span><a class="btn sm ghost wa-ext" href="${esc(waLink(l.phone))}" target="_blank" rel="noopener" title="Opens WhatsApp on your own phone or computer. Messages sent there come from your own number and are not saved in Dialpro.">↗<span> Open in my WhatsApp app</span></a></div>
    ${pz?`<p class="wa-note wa-paused">${ic('pause')}<span>${off?'This person turned off marketing messages from us on WhatsApp.':`WhatsApp is blocking marketing messages to this person, so they are paused until <b>${esc(fmtD(pz))}</b>.`} Payment templates still go. Please call.</span></p>`:''}
    ${needT?`<p class="wa-note">This customer has not messaged this number in the last 24 hours, so WhatsApp only allows an approved <b>template</b> right now.</p>`:''}
    <div class="wa-input"><textarea class="input" id="waText" rows="1" placeholder="${needT?'Pick a template to start the chat':'Type a message'}" ${needT?'disabled':''}>${esc(typed)}</textarea><button class="btn primary wa-send" data-act="waSend" ${needT?'disabled':''} aria-label="Send">${ic('send')}</button></div>`
    :`<p class="small muted" style="margin:0">No WhatsApp number is ready to send from. <button class="btn sm" data-act="nav" data-v="settings">Connect one</button> <a class="btn sm ghost" href="${esc(waLink(l.phone))}" target="_blank" rel="noopener">Open in WhatsApp app</a></p>`;
  if(!same||S.wa.compH!==compH('')){const ta=$('#waText'),at=ta&&document.activeElement===ta?[ta.selectionStart,ta.selectionEnd]:null;
    $('#waComp').innerHTML=compH(ta?.value||'');const t2=$('#waText');if(at&&t2&&!t2.disabled){t2.focus({preventScroll:true});t2.setSelectionRange(...at)}}
  S.wa.compH=compH('');S.wa.threadLead=l;if(!mb._up)end();
  if(msgs.some(m=>m.direction==='in'&&!m.read_at)){rpc('wa_mark_read',{p_lead:id}).then(waBadge).catch(()=>{})}
}
async function waSendText(btn){
  const t=$('#waText');const text=t.value.trim();if(!text)return;btn.disabled=true;
  try{await waFn({action:'send',lead_id:S.wa.lead,account_id:$('#waAcc').value,text});t.value='';await waThread(S.rv,true);S.wa.skipThread=true;V.wa.load()}catch(e){fail(e)}finally{btn.disabled=false}
}
/* Attach a file (brochure, certificate sample, poster…) in a WhatsApp chat. Files live in the public "wa-media"
   storage bucket (supabase/wa-media.sql), shared by the whole team. Only inside the 24-hour reply window. */
const fileKind=n=>/\.(png|jpe?g|webp|gif)$/i.test(n)?'image':/\.(mp4|3gp)$/i.test(n)?'video':'document';
const fileShort=n=>String(n).replace(/^\d{13}-/,'');
async function waAttachModal(){
  const l=S.wa.threadLead;if(!l)return;S.wa.att=null;
  let up='';
  modal(`<h2>Send a file</h2><p class="small muted" style="margin-top:-6px">Pick a file, add a line if you like, and send. It goes from the selected company number.</p>
  <div id="waOwn">${loadingHTML}</div>
  <p class="small" style="margin:12px 0 4px"><b>Files library</b> <span class="muted">(brochures, posters, forms – shared with the team)</span></p><div class="list" id="waLib">${loadingHTML}</div>
  <label class="field" style="margin-top:12px"><span>Upload a new file (PDF, photo or video, up to 16 MB)</span><input class="input" type="file" id="waUp" accept="image/*,application/pdf,video/mp4,.doc,.docx,.xls,.xlsx,.ppt,.pptx"></label>
  <label class="field" style="margin-top:10px"><span>Message with the file (optional)</span><input class="input" id="waCap" placeholder="e.g. Here is the brochure for the ${esc(courseOf(camp(l.campaign_id))||'course')}"></label>
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="waAttSend">Send file</button><button class="btn" data-act="closeMd">Cancel</button><span class="small muted" id="waAttMsg"></span></div>`);
  $('#waUp').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>16*1024*1024){toast('That file is bigger than 16 MB.');e.target.value='';return}
    $('#waAttMsg').textContent='Uploading…';
    try{const path=Date.now()+'-'+f.name.replace(/[^\w.\-]+/g,'_').slice(-80);const {error}=await sb.storage.from('wa-media').upload(path,f,{contentType:f.type||undefined,upsert:false});
      if(error)throw /not found|bucket/i.test(error.message)?new Error('File sending needs a one-time update: ask your admin to run supabase/wa-media.sql in Supabase.'):error;
      $('#waAttMsg').textContent='Uploaded.';up=path;await waLibLoad(path)}catch(err){$('#waAttMsg').textContent='';fail(err)}};
  const bx=$('#waOwn');await tbFresh();if(!bx.isConnected)return;
  const own=[...desPics(l.campaign_id,['poster','pamphlet','pamphlet2','pay','reminder']),...certLinks(l).map(u=>({name:'Certificate sample',file:'Certificate sample – '+decodeURIComponent(u.split('/').pop()),url:u}))],pw=payOf(l.campaign_id);
  bx.innerHTML=own.length?`<p class="small" style="margin:12px 0 6px"><b>For this course</b>${pw?.b&&!pw.qr?` <span class="muted">(no payment code for ${esc(pw.when)} yet)</span>`:''}</p>${picRow('waAtt',own)}`:'';
  waLibLoad(up);
}
async function waLibLoad(sel){const box=$('#waLib');if(!box)return;
  const {data,error}=await sb.storage.from('wa-media').list('',{limit:200,sortBy:{column:'created_at',order:'desc'}});
  if(error){box.innerHTML=`<p class="small muted">${/not found|bucket/i.test(error.message)?'Not switched on yet: ask your admin to run supabase/wa-media.sql.':esc(error.message)}</p>`;return}
  const files=(data||[]).filter(f=>f.id!==null&&f.name&&!f.name.startsWith('.')),pub=n=>sb.storage.from('wa-media').getPublicUrl(n).data.publicUrl;   // id null = a folder (designs, qr)
  // Posters and ads of batches that are over carry old dates, codes and phone numbers: folded away, not deleted
  const live=new Set((S.tb||[]).filter(b=>tbDay(b.starts)>sod(now())).flatMap(b=>DES.map(([k])=>desUrl(b,k)))),old=f=>sel!==f.name&&!live.has(pub(f.name))&&(/^\d{13}-(poster|ad)-/.test(f.name)||(/msme[ _-]?(gac|gaa|spi)/i.test(f.name)&&/\.(jpe?g|png|webp)$/i.test(f.name)&&!/brochure|certificate|specimen|form/i.test(f.name)&&now()-ts(f.created_at)>14*DAY));
  const row=f=>{const url=pub(f.name),k=fileKind(f.name);
    return `<label class="li" style="gap:8px"><input type="radio" name="waAtt" value="${esc(url)}" data-n="${esc(fileShort(f.name))}" ${sel===f.name?'checked':''}> <span class="grow">${ic(k==='image'?'image':k==='video'?'video':'file')}${esc(fileShort(f.name))}</span><a class="btn sm ghost" href="${esc(url)}" target="_blank" rel="noopener">View</a>${isMgr()?`<button class="btn sm ghost" type="button" data-act="waLibDel" data-v="${esc(f.name)}" aria-label="Delete">${ic('x')}</button>`:''}</label>`},a=files.filter(f=>!old(f)),z=files.filter(old);
  box.innerHTML=files.length?a.map(row).join('')+(z.length?`<details class="lib-old"><summary>Other posters and ads (${z.length}). Check the dates before you send one</summary><div class="list">${z.map(row).join('')}</div></details>`:'')
    :'<p class="small muted">No files yet. Upload the brochure below; it stays here for everyone.</p>'}
// A payment template is about the city in its text ("… Mumbai batch"), whatever program the lead is in; the others are about the lead's program
// The pictures the template window offers for a message, the one it chooses, and a line when it can not choose the right one
function tplPics(t,l){const own=t.header_url||'',cid=tplProg(t,l),p=payOf(cid),nb=tbOf(cid)[0],
    want=/promo|tamil/i.test(t.name)?'pamphlet':'poster',best=L=>{const N=L.filter(f=>!f.old);return N.find(f=>f.k===want)||N.find(f=>f.k==='poster'||f.k==='pamphlet')};
  if(/job|placement|hybrid/i.test(t.name)||/placement drive|hybrid mode/i.test(t.body||''))return {pics:[],pick:own,note:''};   // job posts and the hybrid adverts keep their own picture
  if(!S.tb)return {pics:[],pick:'',note:`Dialpro could not load the list of batches, so it does not know the right ${isPayTpl(t)?'payment code':'picture'}. Close this window and open it again.`};
  if(isPayTpl(t)){const pick=(p?p.qr:cid?cDet(camp(cid)).pay_qr||(tplCity(t)?own:''):'')||'',add=isMgr()?' Add it in Campaigns → Payment QR.':' Ask your manager to add it (Campaigns → Payment QR).';
    return {pics:desPics(cid,['pay']),pick,note:pick?'':p?(p.b?`The batch of ${p.when} has no payment code yet.`:'No batch of this program is planned yet, so there is no payment code.')+add:cid?'This program has no payment code yet.'+add
      :'This message does not fit the program of this lead, so Dialpro does not know the right payment code. Choose the payment message of the right city, or set the lead’s program first.'}}
  // nothing for a coming batch yet: the sample certificate, as in the first message of the welcome flow
  const cert=(id,pics,of)=>{const u=certLinks({campaign_id:id}).find(u=>/\.(jpe?g|png)(\?|$)/i.test(u))||'';
    return {pics:[...(u?[{k:'cert',name:'Certificate sample',url:u}]:[]),...pics],pick:u,note:`There is no poster ${of}yet${u?', so the sample certificate goes with this message':''}. You can pick another picture.`}};
  const mine=own?'This picture came with the message. Check the dates on it before you send it.':'';
  if(!cid){const k=tplKind(t),L=S.campaigns.filter(c=>c.active&&!isOthersCamp(c)&&(!k||campKind(c)===k)),cal=k&&L.find(c=>payOf(c.id)),pics=L.map(c=>{const b=tbOf(c.id)[0],f=b&&best(desPics(c.id,['poster','pamphlet']).filter(f=>f.b===b));return f&&{...f,name:tbInfo(b).city}}).filter(Boolean).sort((a,b)=>a.b.starts<b.b.starts?-1:1);
    return pics.length?{pics,pick:'',note:'Choose the city this person asks about.'}:cal?cert(cal.id,[],'of a coming batch '):{pics,pick:own,note:mine}}   // the city is not known
  const pics=desPics(cid,['poster','pamphlet','pamphlet2','reminder']),f=best(pics.filter(f=>f.b===nb));
  return f?{pics,pick:f.url,note:''}:p?cert(cid,pics,nb?`for the batch of ${p.when} `:''):{pics,pick:own,note:mine}}
const isPayTpl=t=>t?.header_type==='image'&&/^payment/i.test(t.name||'');
const tplKind=t=>{const x=`${t.name} ${t.body||''}`.toLowerCase();return /solar|^spi/.test(x)?'spi':/gjsci/.test(x)?'gjsci':/gold[ _]audit|^gaa/.test(x)?'gaa':/appraisal|^gac|^msmegac/.test(x)?'gac':/\b25,?000/.test(x)?'gaa':/\b15,?000/.test(x)?'gac':/\b9,?000/.test(x)?'spi':''};   // the course: by its name, else by the fee
const tplCity=t=>{const x=String(t.body||'').replace(/(TDC,?|payable at)\s+Chennai/gi,''),L=[...new Set(Object.values(TB_CITY))].filter(c=>x.includes(c));return L.length===1?L[0]:''};   // "Director, MSME TDC Chennai" is not the city
const tplProg=(t,l)=>{const own=camp(l?.campaign_id),k=tplKind(t),y=tplCity(t),fits=c=>!isOthersCamp(c)&&(!k||campKind(c)===k)&&(!y||c.name.includes(y));
  if(own&&fits(own))return own.id;
  const m=y?S.campaigns.filter(fits):[];return (m.find(c=>c.active)||m[0])?.id||''};
async function waTemplateModal(){
  const accId=$('#waAcc')?.value||S.wa.sendAcc;const acc=S.wa.accounts.find(a=>a.id===accId);const l=S.wa.threadLead;
  const list=S.wa.templates.filter(t=>t.account_id===accId&&!tplOff(t)&&!t.unsupported);   // not carousels Dialpro can't send
  if(!list.length)return modal(`<h2>No templates yet</h2><p class="muted">${acc&&acc.provider==='meta'?'Make one in Settings → WhatsApp → Templates → New template. It can be sent once Meta approves it.':acc&&acc.provider==='twilio'?'Create and get templates approved in your provider, then press “Sync templates” in Settings → WhatsApp.':'Add message templates for this number in Settings → WhatsApp.'}</p>`);
  modal(`<h2>Send a template</h2><label class="field" style="margin-top:12px"><span>Template</span><select class="input" id="tplSel">${list.map(t=>opt(t.id,`${t.name} (${t.language})${t.status&&t.status!=='APPROVED'?' · '+t.status:''}`)).join('')}</select></label><div id="tplBody" style="margin-top:12px">${loadingHTML}</div><div class="row" style="margin-top:12px"><button class="btn primary" data-act="waTplSend" disabled>Send template</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
  const draw=()=>{const t=list.find(x=>x.id===$('#tplSel').value);const n=t.params||0;const first=l?firstName(l.name)||'there':'';
    // the picture: the payment code or a design of the coming batch; the template's own picture is often one of an earlier batch
    const img=t.header_type==='image',{pics,pick,note}=img?tplPics(t,l):{pics:[],pick:'',note:''};
    $('#tplBody').innerHTML=(img?`${note?`<p class="wa-note wa-paused">${ic(isPayTpl(t)?'qr':'image')}<span>${esc(note)}</span></p>`:''}${pics.length?`<div class="field"><span>Picture</span>${picRow('tplPic',pics,pick)}</div>`:''}<details class="tpl-own"${pics.length||note?'':' open'}><summary>Use another picture (link)</summary><input class="input mono" id="tplHUrl" aria-label="Link to the picture" value="${esc(pick)}"></details>`
      :t.header_type?`<label class="field"><span>${esc(t.header_type[0].toUpperCase()+t.header_type.slice(1))} link</span><input class="input mono" id="tplHUrl" value="${esc(t.header_url||'')}"></label>`:'')+(n?`<div class="grid2">${Array.from({length:n},(_,i)=>`<label class="field"><span>Value {{${i+1}}}</span><input class="input tplP" data-i="${i}" value="${esc(i===0?first:i===1?(S.cfg.company||''):'')}"></label>`).join('')}</div>`:'')+`<p class="small muted" style="margin-top:10px">Preview</p>${img?'<div class="tpl-pic" id="tplPic"></div>':''}<div class="ai-out" id="tplPrev"></div>`;
    if(S.wa.pause&&t.category==='MARKETING')$('#tplBody').insertAdjacentHTML('afterbegin',`<p class="wa-note wa-paused">${ic('pause')}<span>${S.wa.pause>now()+365*DAY?'This person turned off marketing messages, so WhatsApp will not deliver this one.':'WhatsApp blocked the last marketing message to this person, and more than half of the next ones are blocked too.'} Send a payment template, or call them.</span></p>`);
    const prev=()=>{const ps=$$('.tplP').map(x=>x.value);$('#tplPrev').textContent=String(t.body||t.name).replace(/\{\{(\d+)\}\}/g,(m,k)=>ps[k-1]||m)};
    $$('.tplP').forEach(x=>x.oninput=prev);prev();
    const h=$('#tplHUrl'),go=$('[data-act=waTplSend]'),pic=()=>{const u=h.value.trim(),ok=/^https:\/\//i.test(u),bx=$('#tplPic');go.disabled=!ok;if(!bx)return;bx.innerHTML=ok?`<img src="${esc(u)}" alt="Picture of the message">`:'<span class="small muted">No picture yet</span>';const im=bx.querySelector('img');if(im)im.onerror=()=>{bx.innerHTML=`<span class="small tb-miss">This picture can't be opened any more. ${pics.length?'Pick one above.':'Paste the link of another one.'}</span>`}};
    go.disabled=false;if(h){h.oninput=()=>{$$('input[name=tplPic]').forEach(r=>r.checked=r.value===h.value.trim());pic()};$$('input[name=tplPic]').forEach(r=>r.onchange=()=>{h.value=r.value;pic()});pic()}};
  const bx=$('#tplBody');await tbFresh();if(!bx.isConnected)return;
  $('#tplSel').onchange=draw;draw();
}
async function waTemplateSend(btn){
  btn.disabled=true;
  try{await waFn({action:'send',lead_id:S.wa.lead,account_id:$('#waAcc')?.value||S.wa.sendAcc,template_id:$('#tplSel').value,params:$$('.tplP').map(x=>x.value),header_url:$('#tplHUrl')?.value.trim()||undefined});closeModal();toast('Template sent');await waThread(S.rv,true);S.wa.skipThread=true;V.wa.load()}
  catch(e){fail(e);btn.disabled=false}
}

/* ---------------- Settings: WhatsApp ---------------- */
async function waSettings(){
  const box=$('#waSet');if(!box)return;
  await loadWa();
  try{const st=await waFn({action:'status'});S.wa.gateway=st.gateway;S.wa.gatewayUrl=st.gatewayUrl||''}catch(e){S.wa.fnMissing=e.message}
  if(!$('#waSet'))return;
  if(S.wa.missing){box.innerHTML=`<div class="card"><h2>WhatsApp</h2><p class="muted">The WhatsApp add-on is not installed yet. Run <b>supabase/whatsapp.sql</b> and add the two WhatsApp functions (see the setup guide).</p></div>`;return}
  const mine=S.wa.accounts.find(a=>a.provider==='qr'&&a.owner_id===S.me.id);
  const pill=s=>`<span class="pill" style="color:${s==='connected'?'var(--call)':s==='setup'?'var(--warn)':'var(--danger)'}"><span class="dot"></span><span style="color:var(--fg)">${s==='connected'?'Connected':s==='setup'?'Waiting':'Not connected'}</span></span>`;
  const company=S.wa.accounts.filter(a=>a.provider!=='qr');const personal=S.wa.accounts.filter(a=>a.provider==='qr'&&a.owner_id!==S.me.id);
  let h=`<div class="card"><h2>My WhatsApp</h2><p class="small muted" style="margin-top:-6px">Link the WhatsApp on your own phone by scanning a QR code, like WhatsApp Web. Chats with your leads then appear in the CRM, and your admin can see them. Personal chats are never saved.</p>
    ${S.wa.gateway?(mine?`<div class="row">${pill(mine.status)}<b>${esc(mine.phone||mine.name)}</b><span class="spacer"></span>${mine.status!=='connected'?`<button class="btn sm primary" data-act="waQr">Scan QR code</button>`:''}<button class="btn sm" data-act="waQrLogout" data-id="${mine.id}">Disconnect</button><button class="btn sm danger" data-act="waAccDel" data-id="${mine.id}">Remove</button></div>`:`<button class="btn primary" data-act="waQr">Link my WhatsApp</button>`)
      :`<p class="small">${isAdmin()?'To use this, set up the WhatsApp gateway below first.':'Your admin has not set up QR linking yet.'}</p>`}
    <p class="small muted" style="margin-top:10px">Linking a personal number uses an unofficial connection. WhatsApp may ban numbers that send bulk or unwanted messages. Use it for one-to-one follow-ups only, and use the Business API for campaigns.</p></div>`;
  if(isAdmin()){
    h+=`<div class="card"><div class="row"><h2 style="margin:0">Company WhatsApp numbers</h2><span class="spacer"></span><button class="btn primary sm" data-act="waConnect">${ic('plus')}Connect a number</button></div>
      <p class="small muted">Everyone on the team can send from these numbers. Replies go to the lead's owner, and admins see every chat.</p>
      ${company.length?`<div class="list">${company.map(a=>`<div class="li"><div class="grow"><b>${esc(a.name)}</b> ${pill(a.status)}<div class="small muted">${esc(PROV[a.provider])}${a.phone?' · '+esc(a.phone):''} · ${S.wa.templates.filter(t=>t.account_id===a.id).length} templates</div></div>
        <button class="btn sm" data-act="waTest" data-id="${a.id}">Test</button><button class="btn sm" data-act="waTpls" data-id="${a.id}">Templates</button><button class="btn sm" data-act="waHook" data-id="${a.id}">Webhook</button><button class="btn sm ghost" data-act="waConnect" data-id="${a.id}">${ic('edit')}Edit</button><button class="btn sm danger" data-act="waAccDel" data-id="${a.id}">Remove</button></div>`).join('')}</div>`:'<p class="muted small">No company number yet.</p>'}</div>`;
    h+=`<div class="card"><div class="row"><h2 style="margin:0">Kumud Gemstones WhatsApp templates</h2><span class="spacer"></span><button class="btn primary sm" data-act="waKuOpen">Open</button></div>
      <p class="small muted">Make and check Kumud's own WhatsApp templates with Meta, using Kumud's own WhatsApp account. Kept apart from GGF: Kumud's templates never show up in GGF's numbers, send lists or sequences.</p></div>`;
    if(personal.length)h+=`<div class="card"><h2>Team members' linked WhatsApp</h2><div class="list">${personal.map(a=>`<div class="li"><div class="grow"><b>${esc(nameOf(a.owner_id))}</b> ${pill(a.status)}<div class="small muted">${esc(a.phone||'')}</div></div><button class="btn sm" data-act="waTpls" data-id="${a.id}">Templates</button><button class="btn sm danger" data-act="waAccDel" data-id="${a.id}">Remove</button></div>`).join('')}</div></div>`;
    h+=`<div class="card"><h2>WhatsApp gateway (for QR linking)</h2><p class="small muted" style="margin-top:-6px">QR linking runs through Evolution API, a free program you host on a small server. The setup guide shows how. Paste its address and API key here.</p>
      <div class="grid2"><label class="field"><span>Gateway address</span><input class="input mono" id="gwUrl" autocomplete="off" value="${esc(S.wa.gatewayUrl)}" placeholder="https://wa.yourcompany.com"></label><label class="field"><span>Gateway API key</span><input class="input mono" id="gwKey" type="password" autocomplete="new-password" placeholder="${S.wa.gateway?'Saved. Type to replace':'API key'}"></label></div>
      <div class="row" style="margin-top:10px"><button class="btn" data-act="waGwSave">Save gateway</button>${S.wa.gateway?'<span class="small" style="color:var(--call)">Gateway connected</span>':''}</div></div>`;
  }
  box.innerHTML=`<div style="display:flex;flex-direction:column;gap:16px">${h}</div>`;
}
function waConnectModal(id){
  const a=id?S.wa.accounts.find(x=>x.id===id):null;const c=a?.config||{};const p=a?.provider||S.wa.newProv||'meta';S.wa.newProv=p;
  const f=(k,l,v,ph='',type='text',hint='')=>`<label class="field"><span>${l}</span><input class="input ${type==='password'?'':'mono'}" data-wf="${k}" type="${type}" value="${esc(v||'')}" placeholder="${esc(ph)}" autocomplete="${type==='password'?'new-password':'off'}">${hint?`<small class="muted">${hint}</small>`:''}</label>`;
  const ta=(k,l,v,ph)=>`<label class="field"><span>${l}</span><textarea class="input mono" data-wf="${k}" rows="3" placeholder="${esc(ph)}">${esc(v||'')}</textarea></label>`;
  const keep=a?'Saved. Leave empty to keep':'';
  let fields='';
  if(p==='meta')fields=f('config.phone_number_id','Phone number ID',c.phone_number_id,'e.g. 1234567890','text','WhatsApp Manager → API setup')+f('config.waba_id','WhatsApp Business Account ID',c.waba_id,'e.g. 1098765432')+f('secrets.token','Permanent access token','',keep||'EAAG…','password','From a System User in Meta Business settings')+f('secrets.app_secret','App secret (optional)','',keep||'Adds signature checking')+f('config.api_version','Graph API version',c.api_version||'v23.0');
  if(p==='twilio')fields=f('config.account_sid','Account SID',c.account_sid,'AC…')+f('secrets.auth_token','Auth token','',keep||'Auth token','password')+f('config.from','WhatsApp sender number',c.from,'+91…')+f('config.messaging_service_sid','Messaging Service SID (optional)',c.messaging_service_sid,'MG…');
  if(p==='custom')fields=`<p class="small muted" style="grid-column:1/-1">Works with most WhatsApp providers (Interakt, AiSensy, Gupshup, WATI, 360dialog, your own server…). Copy the “send message” example from their API page. Use {{to_digits}}, {{to}}, {{text}}, {{template}}, {{language}}, {{param1}}, {{param2}}… and {{secret.token}} where your values go.</p>`+
    f('config.url','Send message URL',c.url,'https://api.provider.com/v1/messages')+`<label class="field"><span>Method</span><select class="input" data-wf="config.method">${opt('POST','POST',c.method||'POST')}${opt('PUT','PUT',c.method)}</select></label>`+
    f('secrets.token','API key / token','',keep||'Your provider API key','password')+ta('config.headers','Headers (JSON)',c.headers,'{"Authorization":"Bearer {{secret.token}}"}')+
    ta('config.text_body','Text message body (JSON)',c.text_body,'{"to":"{{to_digits}}","type":"text","text":"{{text}}"}')+ta('config.template_body','Template message body (JSON)',c.template_body,'{"to":"{{to_digits}}","template":"{{template}}","params":{{params_json}}}')+
    ta('config.media_body','File message body (JSON, optional – for Attach file)',c.media_body,'Interakt: {"countryCode":"+91","phoneNumber":"{{to_local}}","type":"{{media_type}}","data":{"message":"{{text}}","mediaUrl":"{{media_url}}","fileName":"{{file_name}}"}}')+
    f('config.id_path','Where the message ID is in the answer',c.id_path,'e.g. data.id or messages.0.id')+
    `<p class="small muted" style="grid-column:1/-1;margin-bottom:0"><b>Make templates in Dialbook (optional).</b> Templates are made with Meta directly and come into ${/interakt/i.test(c.url||'')?'Interakt':'the provider'} with its Sync. In Meta Business settings → System users, give a system user full control of this number's WhatsApp account and generate a token for your Meta app with <span class="mono">whatsapp_business_management</span>. Paste the token: Dialbook finds the account by itself.</p>`+
    f('secrets.meta_token','Meta access token','',keep||'EAAG… (only for making templates)','password')+f('config.waba_id','WhatsApp Business Account ID (optional)',c.waba_id,'Leave empty: found from the token','text',c.waba_id?'Found and checked':'')+
    `<p class="small muted" style="grid-column:1/-1;margin-bottom:0">Incoming messages (optional): where the provider puts each field in its webhook.</p>`+
    f('config.inbound.list_path','List of messages',c.inbound?.list_path,'e.g. messages (empty if one per call)')+f('config.inbound.from_path','Sender number',c.inbound?.from_path,'e.g. from')+f('config.inbound.text_path','Message text',c.inbound?.text_path,'e.g. text.body')+f('config.inbound.id_path','Message ID',c.inbound?.id_path,'e.g. id')+f('config.inbound.name_path','Sender name',c.inbound?.name_path,'e.g. contact.name')+f('config.inbound.status_id_path','Status: message ID',c.inbound?.status_id_path,'e.g. message_id')+f('config.inbound.status_path','Status: value',c.inbound?.status_path,'e.g. status');
  modal(`<h2>${a?'Edit':'Connect'} a WhatsApp number</h2>
    ${a?'':`<div class="row" style="margin:12px 0">${['meta','twilio','custom'].map(k=>`<button class="chip-toggle" data-act="waProv" data-v="${k}" aria-pressed="${p===k}">${PROV[k]}</button>`).join('')}</div>`}
    ${p==='meta'?'<p class="small muted">The official WhatsApp Business Platform from Meta. Needs a verified Meta Business account and a number registered for the API.</p>':''}
    <div class="grid2" style="margin-top:10px">${f('name','Name shown in the CRM',a?.name||(p==='meta'?'Company WhatsApp':''),'e.g. Sales WhatsApp')}${f('phone','Phone number',a?.phone,'+91…')}${fields}</div>
    <label class="row" style="margin-top:10px"><input type="checkbox" id="waShared" ${a?.shared===false?'':'checked'}> Everyone on the team can send from this number</label>
    <p id="waMsg" class="small prio-hot"></p><div class="row"><button class="btn primary" data-act="waSaveAcc" data-id="${a?.id||''}">Save and connect</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
}
async function waSaveAccount(btn){
  const out={config:{},secrets:{}};const put=(o,path,v)=>{const k=path.split('.');let x=o;for(let i=0;i<k.length-1;i++)x=x[k[i]]=x[k[i]]||{};x[k[k.length-1]]=v};
  $$('[data-wf]').forEach(el=>{const v=el.value.trim();if(v!=='')put(out,el.dataset.wf,v)});
  const id=btn.dataset.id;const old=id?S.wa.accounts.find(x=>x.id===id):null;
  const cfg={...(old?.config||{}),...out.config};if(old&&out.config.inbound)cfg.inbound={...(old.config.inbound||{}),...out.config.inbound};
  if(cfg.headers){try{JSON.parse(cfg.headers)}catch(e){$('#waMsg').textContent='Headers must be valid JSON, like {"Authorization":"Bearer {{secret.token}}"}';return}}
  btn.disabled=true;$('#waMsg').textContent='';
  try{const r=await waFn({action:'save_account',id:id||undefined,name:out.name||old?.name||'WhatsApp',phone:out.phone||old?.phone||'',provider:old?.provider||S.wa.newProv,shared:$('#waShared').checked,config:cfg,secrets:out.secrets});
    await loadWa();waHookModal(r.account.id,true);waSettings();if(r.note)toast(r.note);
    if(r.account.provider!=='custom')waFn({action:'test_account',account_id:r.account.id}).then(t=>toast(t.message)).catch(e=>toast('Saved, but the test failed: '+e.message));
  }catch(e){$('#waMsg').textContent=e.message;btn.disabled=false}
}
function waHookModal(id,fresh){
  const a=S.wa.accounts.find(x=>x.id===id);if(!a)return;const url=`${CFG.url}/functions/v1/whatsapp-webhook?a=${a.id}&t=${a.webhook_token}`;
  const how=a.provider==='meta'?`In Meta for Developers → your app → WhatsApp → Configuration → Webhook, press Edit. Paste the Callback URL and the Verify token, press Verify and save. Then subscribe to the <b>messages</b> field, and to <b>message_template_status_update</b> so templates show as approved here as soon as Meta approves them.`
    :a.provider==='twilio'?`In Twilio Console → Messaging → your WhatsApp sender, set “When a message comes in” to this URL (POST). Delivery updates are set up automatically.`
    :`In your provider's dashboard, set this URL as the webhook for incoming messages and delivery updates.`;
  modal(`<h2>${fresh?'Saved. One last step':'Webhook for '+esc(a.name)}</h2><p>${how}</p>
    <label class="field" style="margin-top:12px"><span>Callback / webhook URL</span><div class="code-box">${esc(url)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(url)}" style="margin-top:6px">${ic('copy')}Copy URL</button>
    ${a.provider==='meta'?`<label class="field" style="margin-top:12px"><span>Verify token</span><div class="code-box">${esc(a.webhook_token)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(a.webhook_token)}" style="margin-top:6px">${ic('copy')}Copy token</button>`:''}
    <p class="small muted" style="margin-top:12px">Keep this URL private. Anyone with it could send fake messages into the CRM.</p>
    ${(a.provider==='meta'||a.provider==='twilio')?`<div class="row" style="margin-top:12px"><button class="btn primary" data-act="waSync" data-id="${a.id}">Sync approved templates now</button></div>`:''}`);
}
function waTemplatesModal(id){
  const a=S.wa.accounts.find(x=>x.id===id);if(!a)return;const list=S.wa.templates.filter(t=>t.account_id===id);
  const meta=a.provider==='meta',mt=meta||(a.provider==='custom'&&!!a.config?.waba_id),manual=a.provider==='custom'||a.provider==='qr',canSync=!manual||(a.provider==='custom'&&/api\.interakt\.ai/i.test(a.config?.url||''));
  modal(`<h2>Templates · ${esc(a.name)}</h2>${mt&&!meta?'<p class="small muted">Make a template here and it goes to Meta for approval. Once Meta approves it, press Sync in Interakt\'s Templates page, then Sync here, and it can be sent.</p>':manual?'<p class="small muted">Add the templates approved with your provider (or, for your own WhatsApp, ready-made messages). Use {{1}}, {{2}} for values filled in when sending.</p>':meta?'<p class="small muted">Make a template here and it goes to Meta for approval, usually within minutes (at most a day). Templates made in WhatsApp Manager come in with Sync.</p>':'<p class="small muted">Templates are created and approved in your provider. Press Sync to fetch the latest.</p>'}
    <div class="row" style="margin:10px 0;gap:8px">${mt?`<button class="btn primary sm" data-act="waTplNew" data-id="${id}">${ic('plus')}New template</button>`:''}${canSync?`<button class="btn ${meta?'':'primary '}sm" data-act="waSync" data-id="${id}">Sync ${meta?'status from Meta':`approved templates from ${a.provider==='custom'?'Interakt':'the provider'}`}</button>`:''}</div>
    <div class="list">${list.map(t=>`<div class="li" style="align-items:flex-start"><div class="grow"><b>${esc(t.name)}</b> <span class="small muted">${esc(t.language)} · </span>${tplStatus(t.status)}<span class="small muted">${t.category?' · '+esc(t.category):''}${t.header_type?' · '+esc(t.header_type)+' header':''}</span>${t.unsupported?`<div class="small" style="color:#b42318;margin:2px 0"><b>Can't be sent from Dialpro.</b> ${esc(t.unsupported)}</div>`:''}<div class="small" style="white-space:pre-wrap">${esc(t.body)}</div></div>${mt?`${/PENDING|REJECTED|PAUSED|DISABLED|APPEAL/i.test(t.status||'')?`<button class="btn sm ghost" data-act="waTplInfo" data-id="${t.id}" data-v="${id}">${/REJECTED/i.test(t.status)?'Why?':'Check'}</button>`:''}<button class="btn sm ghost" data-act="waTplCopy" data-id="${t.id}" data-v="${id}" title="New template starting from this one">Copy</button>`:''}<button class="btn sm ghost" data-act="${mt?'waTplDelMeta':'waTplDel'}" data-id="${t.id}" data-v="${id}" aria-label="Delete"${mt?' title="Deletes it at Meta too"':''}>${ic('x')}</button></div>`).join('')||'<p class="muted small">No templates yet.</p>'}</div>
    ${manual&&!mt?`<h3 style="margin-top:16px">Add a template</h3><div class="grid2" style="margin-top:8px"><label class="field"><span>Template name</span><input class="input mono" id="ntName" placeholder="e.g. followup_1"></label><label class="field"><span>Language code</span><input class="input mono" id="ntLang" value="en"></label></div>
      <label class="field" style="margin-top:8px"><span>Message</span><textarea class="input" id="ntBody" rows="3" placeholder="Hi {{1}}, thanks for your interest in {{2}}."></textarea></label>
      <div class="grid2" style="margin-top:8px"><label class="field"><span>Header</span><select class="input" id="ntHType">${opt('','None (or text)','')}${opt('image','Image','')}${opt('video','Video','')}${opt('document','Document (PDF)','')}</select></label><label class="field"><span>Header file link</span><input class="input mono" id="ntHUrl" placeholder="https://… (public link to the image, video or PDF)"></label></div>
      <p class="small muted" style="margin-top:4px">Buttons (links, quick replies) approved with the template are sent automatically.</p><button class="btn sm primary" data-act="waTplAdd" data-id="${id}" style="margin-top:8px">Add template</button>`:''}`);
}
/* Report for a sequence or announcement: per step, sent / delivered / read / replied / failed (supabase/wa-report.sql) */
async function waReportModal(seqId){
  const q=(S.nu?.seqs||[]).find(x=>x.id===seqId);
  modal(`<h2>Report · ${esc(nuLabel(q)||'Messages')}</h2><div id="rpBox">${loadingHTML}</div>`);
  let rows;try{const {data,error}=await sb.rpc('wa_sequence_report',{p_seq:seqId});if(error)throw error;rows=data||[]}
  catch(e){const b=$('#rpBox');if(b)b.innerHTML=`<p class="prio-hot small">${/wa_sequence_report/.test(e.message||'')?'Run <b>supabase/wa-report.sql</b> in the Supabase SQL editor first.':esc(e.message)}</p>`;return}
  const b=$('#rpBox');if(!b)return;
  const pc=(n,of)=>of?`<span class="muted small"> ${Math.round(n*100/of)}%</span>`:'';const L=x=>(+x||0).toLocaleString('en-IN');
  b.innerHTML=rows.length?`<p class="small muted">${L(rows[0].enrolled)} people joined. Delivered, read, replied and failed are out of the messages sent. Replied means they wrote back within 3 days.</p>
    <div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>No.</th><th>Message</th><th class="r">Sent</th><th class="r">Delivered</th><th class="r">Read</th><th class="r">Replied</th><th class="r">Failed</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><td>${r.step}</td><td>${esc(tplNice(nuTpl((q?.steps||[])[r.step-1])||{name:r.template},(q?.steps||[])[r.step-1]))}</td><td class="r">${L(r.sent)}</td><td class="r">${L(r.delivered)}${pc(r.delivered,r.sent)}</td><td class="r">${L(r.read)}${pc(r.read,r.sent)}</td><td class="r">${L(r.replied)}${pc(r.replied,r.sent)}</td><td class="r">${L(r.failed)}${pc(r.failed,r.sent)}</td></tr>`).join('')}</tbody></table></div>
    ${rows.some(r=>(r.fail_reasons||[]).length)?`<h3 style="margin-top:14px">Why messages failed</h3>${rows.filter(r=>(r.fail_reasons||[]).length).map(r=>`<div class="small" style="margin-top:6px">${rows.length>1?`<b>Message ${r.step}</b><br>`:''}${r.fail_reasons.slice(0,5).map(f=>`${L(f.n)} × ${esc(failWhy(f.reason))}`).join('<br>')}</div>`).join('')}`:''}`
    :'<p class="muted small">No messages yet.</p>';
}
/* Plain-words explanation for the common WhatsApp refusals */
function failWhy(r){const s=String(r||'');
  if(/healthy ecosystem/i.test(s))return 'Held back by WhatsApp: the person has had many marketing messages lately (from any business). Not charged. Dialpro pauses marketing messages to them for a week; payment templates still go, and a call works best.';
  if(/wallet/i.test(s))return 'Interakt wallet was empty. Recharge it, then resend.';
  if(/experiment/i.test(s))return 'Held back by WhatsApp: the person is in a WhatsApp test group that gets no marketing messages.';
  if(/undeliverable/i.test(s))return 'Not delivered: the number is not on WhatsApp or could not receive it.';
  if(/No approved template/i.test(s))return 'The template was not approved for this number when it was sent.';
  if(/variable valu/i.test(s))return 'A template value was empty or wrong.';
  if(/did not answer within|answered 5\d\d/i.test(s))return 'The WhatsApp provider had a problem at that moment.';
  return s}
/* ---------------- Template builder (numbers connected straight to Meta) ---------------- */
const tplStatus=s=>{const u=String(s||'').toUpperCase(),c=/APPROVED|SYNCED/.test(u)?'var(--call)':/PENDING|APPEAL/.test(u)?'var(--warn)':'var(--danger)';
  const l={APPROVED:'Approved',PENDING:'Waiting for Meta',REJECTED:'Rejected',PAUSED:'Paused by Meta',DISABLED:'Disabled by Meta',IN_APPEAL:'In appeal',SYNCED:'Synced'}[u]||u||'—';
  return `<span class="pill" style="color:${c};font-size:.7rem;padding:1px 8px"><span class="dot"></span><span style="color:var(--fg)">${esc(l)}</span></span>`};
const TB_LANGS=[['en','English'],['en_US','English (US)'],['hi','Hindi'],['te','Telugu'],['ta','Tamil'],['kn','Kannada'],['ml','Malayalam'],['mr','Marathi'],['gu','Gujarati'],['bn','Bengali'],['pa','Punjabi'],['ur','Urdu']];
const tbVars=b=>{let n=0;for(const m of String(b||'').matchAll(/\{\{\s*(\d+)\s*\}\}/g))n=Math.max(n,+m[1]);return n};
function waTplBuilder(accId,pre={}){
  const ku=accId==='kumud',a=ku?{name:'Kumud Gemstones'}:S.wa.accounts.find(x=>x.id===accId);if(!a)return;
  S.wa.tb={acc:accId,buttons:(pre.buttons||[]).map(b=>({...b})),examples:pre.examples||[]};
  const hT=pre.header?.type||'none';
  modal(`<h2>New template · ${esc(a.name)}</h2>
    <p class="small muted">Meta checks every template before it can be sent. <b>Utility</b> is for updates a person expects (${ku?'order confirmed, dispatched, payment received':'batch dates, payment received, class reminder'}) and costs less; anything that promotes ${ku?'a product or offer':'a course'} is <b>Marketing</b>. Meta moves a template to Marketing if it promotes.</p>
    <div class="grid2" style="margin-top:10px">
      <label class="field"><span>Template name</span><input class="input mono" id="tbName" value="${esc(pre.name||'')}" placeholder="e.g. batch_reminder_te" maxlength="512"></label>
      <label class="field"><span>Language</span><select class="input" id="tbLang">${TB_LANGS.map(([k,l])=>opt(k,l,pre.language||'en')).join('')}</select></label>
      <label class="field"><span>Category</span><select class="input" id="tbCat">${opt('MARKETING','Marketing',pre.category||'MARKETING')}${opt('UTILITY','Utility',pre.category)}</select></label>
      <label class="field"><span>Header (optional)</span><select class="input" id="tbHType">${opt('none','None',hT)}${opt('text','Text',hT)}${opt('image','Image (JPG / PNG, up to 5 MB)',hT)}${opt('video','Video (MP4, up to 16 MB)',hT)}${opt('document','Document (PDF)',hT)}</select></label>
    </div>
    <label class="field" id="tbHTextF" style="margin-top:8px"><span>Header text (up to 60 characters)</span><input class="input" id="tbHText" maxlength="60" value="${esc(pre.header?.text||'')}"></label>
    <div id="tbHUrlF" style="margin-top:8px"><label class="field"><span>Header file link</span><input class="input mono" id="tbHUrl" value="${esc(pre.header?.url||'')}" placeholder="https://… public link; Meta reviews this sample and it is sent by default"></label>
      <div class="row" style="gap:8px;margin-top:6px"><label class="btn sm">${ic('up')}<span id="tbUpL">Upload the file</span><input type="file" id="tbUp" hidden></label><span class="small muted" id="tbUpMsg">No link yet? Upload the file here and Dialbook makes a public link for it.</span></div></div>
    <label class="field" style="margin-top:8px"><span>Message <span class="muted" id="tbCount"></span></span><textarea class="input" id="tbBody" rows="5" maxlength="1024" placeholder="${ku?'Hi {{1}}, your order {{2}} has been dispatched. It will reach you by {{3}}.':'Hi {{1}}, your Gold Appraisal batch in {{2}} starts on {{3}}. Reply YES to reserve your seat.'}">${esc(pre.body||'')}</textarea></label>
    <div class="row" style="margin-top:4px;gap:6px"><button class="btn sm" data-act="waTbVar">+ Add value {{n}}</button><span class="small muted">Values are filled in when sending (name, city, date …). *bold* and _italic_ work.</span></div>
    <div id="tbEx" style="margin-top:8px"></div>
    <label class="field" style="margin-top:8px"><span>Footer (optional, up to 60 characters)</span><input class="input" id="tbFoot" maxlength="60" value="${esc(pre.footer||'')}" placeholder="e.g. Reply STOP to unsubscribe"></label>
    <h3 style="margin-top:14px">Buttons <span class="small muted">(optional)</span></h3>
    <div id="tbBtns"></div>
    <div class="row" style="margin-top:6px;gap:6px"><button class="btn sm" data-act="waTbBtn" data-v="QUICK_REPLY">+ Quick reply</button><button class="btn sm" data-act="waTbBtn" data-v="URL">+ Website link</button><button class="btn sm" data-act="waTbBtn" data-v="PHONE_NUMBER">+ Call button</button>${ku?'<button class="btn sm" data-act="waTbBtn" data-v="CATALOG">+ View catalogue</button><button class="btn sm" data-act="waTbBtn" data-v="MPM">+ Product list</button>':''}</div>
    ${ku?'<p class="small muted" style="margin-top:4px"><b>View catalogue</b> opens Kumud\'s Meta catalogue in WhatsApp (no header: WhatsApp shows a product picture). <b>Product list</b> shows up to 30 chosen products, picked when sending (needs a text header). Either must be the only button, and the catalogue must be connected in WhatsApp Manager → Catalogue.</p>':''}
    <h3 style="margin-top:14px">Preview</h3>
    <div style="background:var(--surface2);border-radius:12px;padding:12px"><div class="bub"><div class="bub-in" id="tbPrev" style="max-width:100%"></div></div></div>
    <p id="tbMsg" class="small prio-hot" style="margin-top:8px"></p>
    <div class="row" style="margin-top:8px;gap:8px"><button class="btn primary" data-act="waTbSend">Send to Meta for approval</button><button class="btn ghost" data-act="${ku?'waKuOpen':'waTpls'}" data-id="${accId}">Back</button></div>`);
  const name=$('#tbName');name.oninput=()=>{const p=name.selectionStart;name.value=name.value.toLowerCase().replace(/[\s-]+/g,'_').replace(/[^a-z0-9_]/g,'');name.setSelectionRange(p,p)};
  $('#tbHType').onchange=tbDraw;['#tbHText','#tbHUrl','#tbFoot'].forEach(q=>$(q).oninput=tbPrev);$('#tbBody').oninput=tbDraw;
  $('#tbUp').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;const ht=$('#tbHType').value,m=$('#tbUpMsg');
    const rule={image:[/^image\/(jpeg|png)$/,5,'a JPG or PNG picture'],video:[/^video\/mp4$/,16,'an MP4 video'],document:[/^application\/pdf$/,50,'a PDF']}[ht];if(!rule)return;
    if(!rule[0].test(f.type))return toast('Pick '+rule[2]+' for this header.');
    if(f.size>rule[1]*1024*1024)return toast('That file is bigger than '+rule[1]+' MB.'+(ht==='document'?' Make the PDF smaller (for example with an online “compress PDF” tool) and try again.':''));
    m.textContent='Uploading '+f.name+'…';
    try{const path=Date.now()+'-'+f.name.replace(/[^\w.\-]+/g,'_').slice(-80);const {error}=await sb.storage.from('wa-media').upload(path,f,{contentType:f.type,upsert:false});
      if(error)throw /not found|bucket/i.test(error.message)?new Error('Uploads need a one-time setup: run supabase/wa-media.sql in Supabase.'):/size|large/i.test(error.message)?new Error('Supabase refused a file this big. Make it smaller and try again.'):error;
      $('#tbHUrl').value=sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl;m.textContent='Uploaded: '+f.name+'. The link is filled in above.';tbPrev()}catch(err){m.textContent='';fail(err)}};
  tbDraw();
}
function tbRead(){const tb=S.wa.tb;
  $$('.tbEx').forEach(x=>tb.examples[+x.dataset.i]=x.value);
  $$('.tbBtn').forEach(r=>{const b=tb.buttons[+r.dataset.i];if(!b)return;b.text=r.querySelector('.tbBT').value;const u=r.querySelector('.tbBU');if(u)b[b.type==='URL'?'url':'phone']=u.value})}
function tbDraw(){if(!$('#tbBody'))return;tbRead();const tb=S.wa.tb,ht=$('#tbHType').value,n=tbVars($('#tbBody').value);
  $('#tbHTextF').style.display=ht==='text'?'':'none';$('#tbHUrlF').style.display=['image','video','document'].includes(ht)?'':'none';
  $('#tbUp').accept={image:'image/jpeg,image/png',video:'video/mp4',document:'application/pdf'}[ht]||'';$('#tbUpL').textContent={image:'Upload picture',video:'Upload video',document:'Upload PDF'}[ht]||'Upload the file';
  $('#tbEx').innerHTML=n?`<div class="small muted" style="margin-bottom:4px">Samples for Meta's review (real-looking values, not “test”):</div><div class="grid2">${Array.from({length:n},(_,i)=>`<label class="field"><span>{{${i+1}}}</span><input class="input tbEx" data-i="${i}" value="${esc(tb.examples[i]||'')}" placeholder="${esc(['Ravi','Vijayawada','15 December','₹9,999'][i]||'sample')}"></label>`).join('')}</div>`:'';
  $('#tbBtns').innerHTML=tb.buttons.map((b,i)=>`<div class="row tbBtn" data-i="${i}" style="gap:6px;margin-top:6px;align-items:flex-end">
    <label class="field" style="flex:1"><span>${{QUICK_REPLY:'Quick reply',URL:'Website button',PHONE_NUMBER:'Call button',CATALOG:'Catalogue button',MPM:'Product list button'}[b.type]} text</span><input class="input tbBT" maxlength="25" value="${esc(b.text||'')}" placeholder="${{QUICK_REPLY:'e.g. Reserve my seat',URL:'e.g. See details',PHONE_NUMBER:'e.g. Call us',CATALOG:'e.g. View catalogue',MPM:'e.g. View items'}[b.type]}"></label>
    ${b.type!=='URL'&&b.type!=='PHONE_NUMBER'?'':`<label class="field" style="flex:1.4"><span>${b.type==='URL'?'Link':'Phone number'}</span><input class="input mono tbBU" value="${esc(b.type==='URL'?b.url||'':b.phone||'')}" placeholder="${b.type==='URL'?'https://…':'+91 …'}"></label>`}
    <button class="btn sm ghost" data-act="waTbBtnDel" data-v="${i}" aria-label="Remove button">${ic('x')}</button></div>`).join('');
  $$('#tbBtns input,#tbEx input').forEach(x=>x.oninput=tbPrev);
  tbPrev()}
function tbPrev(){const p=$('#tbPrev');if(!p)return;tbRead();const tb=S.wa.tb,ht=$('#tbHType').value,body=$('#tbBody').value;
  $('#tbCount').textContent=`${body.length}/1024`;
  const fmt=x=>esc(x).replace(/\*([^*\n]+)\*/g,'<b>$1</b>').replace(/_([^_\n]+)_/g,'<i>$1</i>');
  const filled=body.replace(/\{\{\s*(\d+)\s*\}\}/g,(m,k)=>tb.examples[k-1]?`\u0001${tb.examples[k-1]}\u0002`:m);
  const head=ht==='text'?`<div style="font-weight:700;margin-bottom:4px">${esc($('#tbHText').value)}</div>`
    :ht==='image'&&/^https:/.test($('#tbHUrl').value)?`<img src="${esc($('#tbHUrl').value)}" alt="" style="max-width:100%;border-radius:8px;margin-bottom:6px">`
    :ht!=='none'&&ht!=='text'?`<div class="small muted" style="padding:18px;text-align:center;background:var(--surface2);border-radius:8px;margin-bottom:6px">${ht==='video'?'Video':ht==='document'?'PDF':'Image'}</div>`:'';
  const btns=tb.buttons.filter(b=>b.text).map(b=>`<div style="border-top:1px solid var(--line);padding:6px 0 2px;text-align:center;color:var(--call);font-weight:600">${b.type==='URL'?'↗ ':b.type==='PHONE_NUMBER'||b.type==='CATALOG'||b.type==='MPM'?'':'↩ '}${esc(b.text)}</div>`).join('');
  p.innerHTML=head+`<span class="bub-t">${fmt(filled).replace(/\u0001/g,'<b style="background:color-mix(in srgb,var(--warn) 25%,transparent)">').replace(/\u0002/g,'</b>')||'<span class="muted">Your message</span>'}</span>`+($('#tbFoot').value?`<div class="small muted" style="margin-top:4px">${esc($('#tbFoot').value)}</div>`:'')+(btns?`<div style="margin-top:6px">${btns}</div>`:'')}
async function tbSend(btn){tbRead();const tb=S.wa.tb,ht=$('#tbHType').value,body=$('#tbBody').value.trim(),n=tbVars(body);
  const template={name:$('#tbName').value.trim(),language:$('#tbLang').value,category:$('#tbCat').value,body,examples:tb.examples.slice(0,n),footer:$('#tbFoot').value.trim(),
    header:{type:ht,text:$('#tbHText').value.trim(),url:$('#tbHUrl').value.trim()},buttons:tb.buttons.filter(b=>String(b.text||'').trim())};
  btn.disabled=true;btn.textContent='Sending to Meta…';$('#tbMsg').textContent='';
  if(tb.acc==='kumud'){try{await waFn({action:'kumud_create',template});toast("Sent to Meta. Once approved, press Sync in Kumud's Interakt to use it there.");kumudModal()}
    catch(e){$('#tbMsg').textContent=e.message;btn.disabled=false;btn.textContent='Send to Meta for approval'}return}
  try{const r=await waFn({action:'create_template',account_id:tb.acc,template});await loadWa();
    const acc=S.wa.accounts.find(x=>x.id===tb.acc);toast(acc?.provider!=='meta'?'Sent to Meta. Once approved, press Sync in Interakt, then Sync here.':/APPROVED/i.test(r.template.status)?'Approved by Meta: ready to send':'Sent to Meta. It can be used once approved.');waTemplatesModal(tb.acc)}
  catch(e){$('#tbMsg').textContent=e.message;btn.disabled=false;btn.textContent='Send to Meta for approval'}}
/* Kumud Gemstones: its own templates, straight at Meta with Kumud's token (never mixed with GGF's numbers) */
async function kumudModal(edit){
  modal(`<h2>Kumud Gemstones · WhatsApp templates</h2><p class="small muted">Kumud's own templates, made with Meta using Kumud's WhatsApp account. They stay separate from GGF. Once Meta approves one, press <b>Sync</b> in Kumud's Interakt Templates page to use it there.</p><div id="kuBox">${loadingHTML}</div>`);
  let c;try{c=await waFn({action:'kumud_get'})}catch(e){const b=$('#kuBox');if(b)b.innerHTML=`<p class="prio-hot small">${/Unknown action|kumud/i.test(e.message)&&!/Connect/.test(e.message)?'Redeploy the <b>whatsapp</b> function in Supabase first (Edge Functions → whatsapp).':esc(e.message)}</p>`;return}
  const b=$('#kuBox');if(!b)return;const on=!!(c.has_token&&c.waba_id);
  b.innerHTML=(on&&!edit?`<div class="row" style="gap:8px;margin:8px 0"><span class="pill" style="color:var(--call)"><span class="dot"></span><span style="color:var(--fg)">Connected</span></span><span class="small">${esc(c.phone)} · WhatsApp account ${esc(c.waba_id)}</span><span class="spacer"></span><button class="btn sm ghost" data-act="waKuEdit">${ic('edit')}Change</button></div>`
    :`<h3 style="margin-top:10px">Connect Kumud's WhatsApp</h3>
    <div class="grid2" style="margin-top:6px"><label class="field"><span>Kumud's WhatsApp number</span><input class="input" id="kuPhone" value="${esc(c.phone||'')}" placeholder="+91 …" autocomplete="off"></label>
    <label class="field"><span>Meta access token (Kumud)</span><input class="input mono" id="kuTok" type="password" autocomplete="new-password" placeholder="${c.has_token?'Saved. Type to replace':'System user token with whatsapp_business_management'}"></label></div>
    <label class="field" style="margin-top:8px"><span>WhatsApp Business Account ID (optional, found automatically when possible)</span><input class="input mono" id="kuWaba" value="${esc(c.waba_id||'')}" autocomplete="off" placeholder="digits only"></label>
    <p class="small muted" style="margin-top:4px">Token: Kumud's Meta Business settings → System users → a system user with Kumud's WhatsApp account assigned (full control) → Generate new token → tick <b>whatsapp_business_management</b>.</p>
    <p id="kuMsg" class="small prio-hot"></p>
    <div class="row" style="gap:8px"><button class="btn primary sm" data-act="waKuSave">Save and check</button>${on?'<button class="btn ghost sm" data-act="waKuOpen">Cancel</button>':''}</div>`)
    +(on?`<div class="row" style="margin:12px 0 8px;gap:8px"><button class="btn primary sm" data-act="waKuNew">${ic('plus')}New template</button><button class="btn sm" data-act="waKuOpen">Refresh</button></div><div id="kuList">${loadingHTML}</div>`:'');
  if(!on||edit)return;
  try{const r=await waFn({action:'kumud_templates'});S.ku={list:r.templates||[]}}catch(e){const l=$('#kuList');if(l)l.innerHTML=`<p class="prio-hot small">${esc(e.message)}</p>`;return}
  const l=$('#kuList');if(!l)return;
  l.innerHTML=`<div class="list">${S.ku.list.map((t,i)=>`<div class="li" style="align-items:flex-start"><div class="grow"><b>${esc(t.name)}</b> <span class="small muted">${esc(t.language)} · </span>${tplStatus(t.status)}<span class="small muted">${t.category?' · '+esc(t.category):''}${t.header_type?' · '+esc(t.header_type)+' header':''}</span>${t.reason?`<div class="small" style="color:#b42318;margin:2px 0">Meta's reason: ${esc(t.reason.replace(/_/g,' ').toLowerCase())}</div>`:''}<div class="small" style="white-space:pre-wrap">${esc(t.body)}</div></div>
    <button class="btn sm ghost" data-act="waKuCopy" data-v="${i}" title="New template starting from this one">Copy</button><button class="btn sm ghost" data-act="waKuDel" data-v="${i}" aria-label="Delete" title="Deletes it at Meta">${ic('x')}</button></div>`).join('')||'<p class="muted small">No templates yet.</p>'}</div>`}
function loadScript(src,globalName){return new Promise((res,rej)=>{if(window[globalName])return res(window[globalName]);const s=document.createElement('script');s.src=src;s.onload=()=>res(window[globalName]);s.onerror=()=>rej(new Error('Could not load '+src));document.head.appendChild(s)})}
async function waQrModal(){
  modal(`<h2>Link your WhatsApp</h2><ol class="small" style="padding-left:18px;line-height:1.7"><li>Open WhatsApp on your phone.</li><li>Tap <b>⋮ Menu</b> (Android) or <b>Settings</b> (iPhone) → <b>Linked devices</b> → <b>Link a device</b>.</li><li>Point your phone at this code.</li></ol>
    <div id="qrBox" style="display:grid;place-items:center;min-height:280px;background:#fff;border-radius:12px;padding:12px">${loadingHTML}</div><p id="qrMsg" class="small muted" style="text-align:center"></p>`);
  const tick=async(fresh)=>{
    if(!$('#qrBox'))return waQrStop();
    try{
      if(fresh){const r=await waFn({action:'qr_start'});S.wa.qrAcc=r.account_id;await loadWa();
        if(r.state==='open'){return waQrDone()}
        const box=$('#qrBox');if(!box)return;box.innerHTML='';
        if(r.qr_image){box.innerHTML=`<img src="${esc(r.qr_image.startsWith('data:')?r.qr_image:'data:image/png;base64,'+r.qr_image)}" alt="WhatsApp QR code" style="width:260px;height:260px">`}
        else if(r.qr_code){const Q=await loadScript('https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js','QRCode');new Q(box,{text:r.qr_code,width:260,height:260,correctLevel:Q.CorrectLevel.L})}
        else box.innerHTML='<p class="muted">Waiting for the code…</p>';
        $('#qrMsg').textContent=r.pairing_code?`Or link with phone number instead: code ${r.pairing_code}`:'The code refreshes by itself.';
      }else{const s=await waFn({action:'qr_status',account_id:S.wa.qrAcc});if(s.state==='open')return waQrDone()}
    }catch(e){const m=$('#qrMsg');if(m){m.textContent=e.message;m.className='small prio-hot'}}
  };
  waQrStop();await tick(true);let n=0;
  S.wa.qrPoll=setInterval(()=>{n++;tick(n%12===0)},3000);
}
function waQrStop(){if(S.wa.qrPoll){clearInterval(S.wa.qrPoll);S.wa.qrPoll=null}}
async function waQrDone(){waQrStop();const b=$('#qrBox');if(b)b.innerHTML=`<div style="text-align:center;color:var(--call)"><div style="font-size:3rem">✓</div><b>WhatsApp linked</b></div>`;$('#qrMsg').textContent='Chats with your leads will now appear in WhatsApp.';await loadWa();waSettings();setTimeout(closeModal,1800)}

/* =================================================================== */
/* AUTOMATIONS: everything Dialpro does by itself, on one page           */
/* =================================================================== */
/* Tab "All automations" is one list in plain words: when it happens, what Dialpro does, who it is for, the last 7 days, on or off.
   Tab "Lead nurture" draws each program's welcome messages as connected boxes (further down). The numbers and last runs come from
   automation_overview (supabase/automations.sql); the switches change the same settings and flows that the senders read. */
S.au={tab:'all',g:'',ov:null,ready:false,busy:{},sv:0};   // sv counts what this page saved, see auLoad
S.nu={seqs:[],missing:false,err:false,wait:{},rep:{},repAt:{},sel:''};
async function nuLoad(){
  const sv=S.au.sv;try{const {data}=await R(sb.from('nurture_sequences').select('*').order('created_at'));if(sv!==S.au.sv)return nuLoad();S.nu.seqs=data;S.nu.missing=S.nu.err=false}
  catch(e){S.nu.missing=/^(42P01|PGRST205)$/.test(e?.code||'');S.nu.err=!S.nu.missing;if(S.nu.missing)S.nu.seqs=[]}   // no internet is not “not installed”
}
async function auLoad(){
  const sv=S.au.sv;await Promise.all([nuLoad(),auBase().catch(()=>{}),S.wa.loaded?0:loadWa(),tbLoad().catch(()=>{}),
    (async()=>{try{const {data,error}=await sb.rpc('automation_overview');if(sv===S.au.sv||!S.au.ov)S.au.ov=error?S.au.ov||{}:data||{}}catch(e){S.au.ov=S.au.ov||{}}})(),
    (async()=>{const w={};try{const {data}=await sb.rpc('contact_batch_waiting');for(const x of data||[])w[x.sequence_id]=x}catch(e){}S.nu.wait=w})()]);
  if(sv!==S.au.sv)return auLoad();   // something was saved while this was being read: the answer may be older than that
  S.au.ready=true;
}
// The newest settings and programs, read in the same queue as the switches are saved: an older answer never replaces a newer switch
const auBase=()=>cfgTurn(loadBase);
// Change settings from this page: read the newest row, change only what this window is about, save. One at a time, or a second
// quick click would write back what the first one changed
let cfgQ=Promise.resolve();
const cfgTurn=fn=>{const p=cfgQ.then(fn);cfgQ=Promise.race([p.catch(()=>{}),new Promise(r=>setTimeout(r,15e3))]);return p};   // a request that never answers blocks the next one for 15 s at most
const cfgPatch=fn=>cfgTurn(()=>cfgWrite(fn));
async function cfgWrite(fn){
  const {data}=await R(sb.from('settings').select('data').eq('id',1).maybeSingle()),d=clone(data?.data||{});fn(d);
  await R(sb.from('settings').update({data:d,updated_at:iso(now())}).eq('id',1));S.cfg={...clone(DEF),...d};S.cfg.ai={...DEF.ai,...(S.cfg.ai||{})};
}
const cfgGet=(p,def)=>{const v=p.split('.').reduce((o,k)=>o==null?undefined:o[k],S.cfg);return v===undefined||v===null||v===''?def:v};
const cfgPut=(d,p,v)=>{const k=p.split('.');let o=d;k.slice(0,-1).forEach(x=>{o=o[x]=o[x]&&typeof o[x]==='object'?o[x]:{}});o[k[k.length-1]]=v};

/* ---------- names, samples and previews of messages ---------- */
const nuSeq=id=>S.nu.seqs.find(q=>q.id===id);
const nuTpl=st=>S.wa.templates.find(t=>t.id===st?.template_id);
const nuAccounts=()=>S.wa.accounts.filter(a=>a.provider!=='qr');
/* one line in the program's language, the same as VIDEO_LINE in supabase/functions/whatsapp/index.ts */
const VID_LINE={Tamil:'பயிற்சி, சான்றிதழ், கட்டணம் பற்றிய முழு விவரங்கள் இந்த வீடியோவில் உள்ளன.',Telugu:'శిక్షణ, సర్టిఫికేట్, ఫీజు గురించిన పూర్తి వివరాలు ఈ వీడియోలో ఉన్నాయి.',Kannada:'ತರಬೇತಿ, ಪ್ರಮಾಣಪತ್ರ ಮತ್ತು ಶುಲ್ಕದ ಸಂಪೂರ್ಣ ವಿವರಗಳು ಈ ವೀಡಿಯೊದಲ್ಲಿವೆ.',Hindi:'ट्रेनिंग, सर्टिफिकेट और फीस की पूरी जानकारी इस वीडियो में है।'};
const vidOf=c=>/^https:\/\/\S+$/i.test(String(cDet(c).video||'').trim())?String(cDet(c).video).trim():'';
const LANGN={en:'English',ta:'Tamil',te:'Telugu',hi:'Hindi',kn:'Kannada',ml:'Malayalam',mr:'Marathi'};
const TPL_NICE=[[/^ga[ac]_batch_announce/,'Batch details and poster'],[/^ga[ac]_new_batch/,'New batch dates'],[/^payment/,'Payment QR code'],
  [/^gac_promo_tamil|^gactamil/,'Why join (Tamil)'],[/^gac_promo_telugu/,'Why join (Telugu)'],[/^gac_(eng_)?promo|^gac_eng/,'Why join'],
  [/^gac_details$/,'Venue, fee and timing'],[/_enquiry_details$|^ga[ac]_welcome/,'Training details'],[/^gac_career$/,'Career video'],
  [/^ga[ac]_seats?$/,'Few seats left'],[/^gac_last_call$|^gaa_reminder$/,'Last reminder'],[/^gaa_who$/,'Who the training is for'],
  [/^new_enq_msg$/,'Asks for their city and state'],[/^missed_call/,'We tried calling you'],[/^batch_reminder$/,'Training starts tomorrow'],[/^reminder_upcoming/,'Training and fee reminder']];
// A message's name in plain words: the name given in its box, a known template, else the template's own name (or its first words, for names like “spijul26”)
function tplNice(t,st){
  if(st&&st.label)return st.label;const n=String(t?.name||'');if(!n)return 'Choose a message';
  const m=TPL_NICE.find(([re])=>re.test(n)),open=n.includes('_')?'':String(t.body||'').replace(/\{\{\d+\}\}/g,'').replace(/^\s*(hi|hello|dear|namaste)?[^\p{L}]*/iu,'').split(/\s+/).slice(0,5).join(' ');
  const s=m?m[1]:(open||n.replace(/_+/g,' ').trim()).replace(/^./,x=>x.toUpperCase());
  return s+(t.language&&t.language!=='en'&&!/\((Tamil|Telugu|Hindi|Kannada)\)/.test(s)?` (${LANGN[t.language]||t.language})`:'');
}
// A flow's name: its program ("GAC Chennai"), "Everyone else" for the general one, or its own name for single messages
function nuLabel(q){
  if(!q)return '';const c=camp(q.campaign_id);if(!q.auto_enroll||(q.campaign_id&&!c))return q.name;const x=[q.language,q.cities].filter(Boolean).join(', '),s=(c?shortProg(c.name):x?'Any program':'Everyone else')+(x?` · ${x}`:'');
  return S.nu.seqs.some(o=>o.id!==q.id&&o.auto_enroll&&o.campaign_id===q.campaign_id&&(o.language||'')===(q.language||'')&&(o.cities||'')===(q.cities||''))?`${s} (${q.name})`:s;
}
// The message as a customer sees it, with a sample person and the program's own details
function nuSample(q,st,t,cid){
  const c=camp(cid||q?.campaign_id),d=cDet(c),line=x=>String(x||'').replace(/\s*\n\s*/g,', ');
  const v={first_name:'Priya',name:'Priya Kumar',city:'Madurai',program:c?.name||'Gold Appraisal Training - Chennai',course:d.course||c?.name||'Gold Appraisal',fee:line(d.fee),duration:line(d.duration),timing:line(d.timing),dates:line(d.dates),
    venue:line(d.venue),certificate:line(d.cert),payment:line(d.payment),video:vidOf(c),video_note:'',address:line(q?.address||d.venue),company:S.cfg.company,agent:S.me.name,phone:'98765 43210'};
  const ps=String(st?.params??'').split('|').map(x=>x.trim().replace(/\{(\w+)\}/g,(m,k)=>k in v?v[k]:m));
  return String(t?.body||'').replace(/\{\{(\d+)\}\}/g,(m,k)=>ps[k-1]||'…');
}
const waHtml=s=>esc(String(s||'').replace(/\n[ \t]*\n[\s]*/g,'\n\n').trim()).replace(/\*([^*\n]+)\*/g,'<b>$1</b>').replace(/(https:\/\/[^\s<]+)/g,'<u>$1</u>');
function auBub(text,o={}){
  const h=o.type,u=o.url;return `<div class="au-chat"><div class="au-bub">${h==='image'?(u?`<img src="${esc(u)}" alt="Picture sent with the message" loading="lazy">`:`<span class="au-pic">${ic('image')}Picture</span>`):h==='video'?`<span class="au-pic v">${ic('play')}Video</span>`:h?`<span class="au-pic">${ic('file')}${esc(h[0].toUpperCase()+h.slice(1))}</span>`:''}<span class="t">${waHtml(text)}</span></div></div>`;
}
// The program a single message belongs to, for its preview: the one that uses it
const nuCid=q=>q.campaign_id||(S.au.ov?.countdown||[]).find(x=>x.seq===q.id||x.paid_seq===q.id)?.campaign_id||Object.entries(S.cfg.autoMsg?.campStages||{}).find(([c,x])=>camp(c)&&Object.values(x||{}).includes(q.id))?.[0];
const nuBub=(q,st,cid)=>{const t=nuTpl(st);return t?auBub(nuSample(q,st,t,cid||nuCid(q)),{type:t.header_type,url:stPic(q,st,t)}):'<p class="small muted">This message has no template yet.</p>'};
// The picture a message goes out with. Payment messages take the code of the program's next batch at the moment they are sent
const payStep=(q,t)=>isPayTpl(t)?payOf(nuCid(q)):null;
const stPic=(q,st,t)=>{const p=payStep(q,t);return p?p.qr:st.header_url||t?.header_url||''};
// The first welcome message has a poster, and a reply stops the flow; as a normal chat message it has no button (the same words as chatText in supabase/functions/whatsapp)
const nuPoster=q=>{const st=(q?.steps||[])[0],t=nuTpl(st),u=st?.header_url||t?.header_url||'';return q?.stop_on_reply!==false&&t?.header_type==='image'&&/^https:\/\//i.test(u)?u:''};
const chatWords=s=>String(s||'').replace(/\btap\s+\*[^*\n]+\*\s+or\s+reply\b/gi,'Reply').replace(/\btap\s+below\b[^\n]*/gi,'').replace(/క్రింది బటన్ నొక్కండి లేదా\s*/g,'').trim();
// A picture that can't be loaded shows a quiet box instead of a broken image
document.addEventListener('error',e=>{const i=e.target;if(i&&i.tagName==='IMG'&&i.closest('.au-bub,.fl-th')){const s=document.createElement('span');s.className='au-pic';s.innerHTML=ic('image')+(i.closest('.fl-th')?'':'Picture');i.replaceWith(s)}},true);

/* ---------- the list ---------- */
const AU_G=[['enq','When someone enquires','From the first message until a caller takes over'],['call','Calls and stages','After a call, and when a lead moves to a new stage'],['batch','Before a batch','Timed from the Training calendar'],
  ['team','For your team','Messages in Team chat, so that nobody is missed'],['back','Behind the scenes','Quiet jobs that keep dates, programs and ads up to date']];
// Scheduled jobs and the longest normal gap between two runs, in minutes
const AU_JOB={'dialbook-nurture':10,'dialbook-fb-fetch':45,'training-cal-fetch':75,'program-sync':135,'campaign-autolink':75,'meta-capi':20,'openai-capi':15,'speed-to-lead':20,'batch-countdown':1500,'notnow-reopen':1500,'daily-summary':1500};
// Late: it failed, has not run for much longer than usual, or is not scheduled at all. A job that never ran yet (at = null) is not late.
function auLate(j){const o=S.au.ov,x=o?.jobs?.[j];if(!o?.jobs||!Object.keys(o.jobs).length)return false;if(!x)return !!AU_JOB[j];if(!x.at)return false;return !x.ok||(!!AU_JOB[j]&&(new Date(o.at)-new Date(x.at))/6e4>AU_JOB[j])}
const auRan=j=>{const x=S.au.ov?.jobs?.[j];return x?.at?fmtTm(x.at):''};
const hr12=h=>{h=+h||0;return h===24?'midnight':`${h%12||12} ${h<12?'am':'pm'}`};
const auHours=()=>`${hr12(cfgGet('nurture.startHour',9))} to ${hr12(cfgGet('nurture.endHour',20))}`;
const nuFlows=()=>{const rank=q=>(q.active?0:20)+(q.campaign_id?progRank(camp(q.campaign_id)?.name):8);return S.nu.seqs.filter(q=>q.auto_enroll).sort((a,b)=>rank(a)-rank(b)||String(a.created_at).localeCompare(String(b.created_at)))};
// Drawn as boxes: flows that new leads start, and every other one with more than one message
const nuBoxed=()=>[...nuFlows(),...S.nu.seqs.filter(q=>!q.auto_enroll&&(q.steps||[]).length>1)];
const stName=id=>S.cfg.stages.find(s=>s.id===id)?.name||id;
// Every message used when a lead moves to this stage: the general one and each program's own
const stSeqs=sid=>{const am=S.cfg.autoMsg||{};return [...new Set([am.stages?.[sid],...Object.values(am.campStages||{}).map(x=>x?.[sid])].filter(Boolean))].map(nuSeq).filter(Boolean)};
const nuLive=qs=>qs.filter(q=>q&&q.active&&(q.steps||[]).length);
const listAnd=(a,w='and')=>a.length<2?a.join(''):`${a.slice(0,-1).join(', ')} ${w} ${a[a.length-1]}`;
const minTxt=m=>{m=+m||0;return m>=60&&m%60===0?`${m/60} hour${m===60?'':'s'}`:m>90?`${Math.floor(m/60)} h ${m%60} min`:`${m} minutes`};
// The login that sends the Team chat reminders: it can't write to itself, so this person gets none
const firstAdmin=()=>S.team.find(m=>m.role==='admin'&&m.active);
const batchDay=x=>x?new Date(x+'T00:00:00').toLocaleDateString('en-IN',{day:'numeric',month:'short'}):'';

function auRows(){
  const c=S.cfg,am=c.autoMsg||{},off=am.off||{},ov=S.au.ov||{},n=ov.n||{},cd=ov.countdown;
  const N=(k,one,many)=>n[k]===undefined?null:{v:+n[k],u:+n[k]===1?one:many};
  const sent=qs=>ov.sent?{v:[...new Set(qs.filter(Boolean))].reduce((a,q)=>a+(+ov.sent[q.id]||0),0),u:'sent'}:null;
  const flows=nuFlows(),on=nuLive(flows),far=Math.max(0,...on.flatMap(q=>q.steps.map(s=>+s.day||0)));
  const vids=progSort(progList().filter(vidOf).map(p=>p.name)).map(shortProg),aw=c.away||{},sp=c.speedToLead||{},nn=c.notNow||{},bk=c.ai?.backup||{};
  const missed=nuSeq(am.missed),D=['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'];
  const closed=[0,1,2,3,4,5,6].filter(i=>!(aw.days||[1,2,3,4,5,6]).includes(i)).map(i=>D[i]),hol=String(aw.holidays||'').split(/[\n,]+/).filter(x=>x.trim()).length,t12=t=>{const[h,m]=String(t).split(':');return `${+h%12||12}${+m?':'+m:''} ${+h<12?'am':'pm'}`};
  const closedTxt=listAnd([`before ${t12(aw.start||'09:30')}`,`after ${t12(aw.end||'19:00')}`,...closed.map(d=>'on '+d),...(hol?[`on the ${hol===1?'holiday':hol+' holidays'} you entered`]:[])],'or');
  const cdQ=(cd||[]).map(x=>nuSeq(x.seq)).filter(Boolean),pdQ=(cd||[]).map(x=>nuSeq(x.paid_seq)).filter(Boolean),cdOn=cdQ.filter(q=>q.active).length,pdOn=pdQ.filter(q=>q.active).length;
  const next=(cd||[]).filter(x=>x.next&&nuSeq(x.seq)?.active)[0];
  const st=(sid,o)=>{const qs=stSeqs(sid),up=nuLive(qs).length;return {id:'stage:'+sid,g:'call',when:`A lead becomes ${stName(sid)}: by a caller, an AI call or the customer's own reply`,who:'That lead, at most once a day',n:sent(qs),on:up>0&&off[sid]!==true,sw:1,state:up&&up<qs.length&&off[sid]!==true?`${up} of ${qs.length} messages on`:'',job:'dialbook-nurture',msg:1,...o}};
  const extra=c.stages.filter(s=>!['new','won','lost','interested','negotiation'].includes(s.id)),used=extra.filter(s=>stSeqs(s.id).length),noAns=dispo('no_answer')?.name||'Did not pick';
  const rows=[
    {id:'chats',g:'enq',ic:'msg',t:'New WhatsApp chats',when:'An unknown number writes to the company WhatsApp',does:'Adds it as a new lead',who:'Every new number',n:N('newchat','lead','leads'),on:c.autoCreateIncoming!==false,sw:1},
    {id:'fb',g:'enq',ic:'fb',t:'Facebook and Instagram forms',when:'Someone fills in a form on Facebook or Instagram',does:'Adds the lead at once, with their answers. Every 15 minutes it also looks for missed ones',who:'New form leads',n:N('facebook','lead','leads'),ran:'dialbook-fb-fetch',on:null,job:'dialbook-fb-fetch'},
    {id:'web',g:'enq',ic:'globe',t:'Website and ad page forms',when:'Someone fills in a form on your website, or on a Google, YouTube or ChatGPT ad page',does:'Adds the lead at once, with the program and the ad it came from',who:'New form leads',n:N('web','lead','leads'),on:null},
    {id:'answers',g:'enq',ic:'target',t:'Answers in the form',when:'A new form lead has answered the dates and fee questions',does:'Yes to both makes the lead Hot, any No makes it Cold, anything else Warm',who:'New form leads',n:N('answers','lead','leads'),on:null},
    {id:'assign',g:'enq',ic:'route',t:'Give the lead to a caller',when:'A new lead arrives',does:'Picks a caller by your rules, and puts the lead in their list',who:'Every new lead',n:N('new_leads','new lead with a caller','new leads with a caller'),on:c.assignment?.enabled!==false},
    {id:'welcome',g:'enq',ic:'flow',t:'Welcome messages',when:far?`Right away, then a few more in the next ${far} days`:'Right away',does:'Sends the batch poster, the payment QR code and reminders, one by one',who:'New leads of each program, also ones you add or import, until they write to you',n:sent(flows),on:on.length>0,state:`${on.length} of ${flows.length} on`,job:'dialbook-nurture',open:'Open Lead nurture'},
    {id:'poster',g:'enq',ic:'image',t:'Poster for people who write first',when:'A new lead writes on WhatsApp before the first welcome message went out',does:'Sends the poster with the dates, the venue and the fee in that chat. The other welcome messages stop, as after every reply',who:'New leads of a program that has a poster, once each',n:N('poster','poster','posters'),on:c.nurture?.poster!==false&&on.some(nuPoster),sw:1,job:'dialbook-nurture',msg:1},
    {id:'video',g:'enq',ic:'video',t:'Training video',when:'About 2 minutes after the first welcome message',does:'Sends the YouTube video about the training, the certificate and the fees',who:vids.length?`New leads of ${listAnd(vids)}`:'No program has a video link yet',n:N('video','sent','sent'),sub:vids.length?'Others get the link in the first message':'',on:vids.length>0,job:'dialbook-nurture',msg:1,set:1},
    {id:'city',g:'enq',ic:'flag',t:'Which city?',when:'Someone writes on WhatsApp and the program is not clear',does:"Asks which city's training they want. The answer sets the program and starts its welcome messages",who:'WhatsApp chats without a program, once each',n:N('ask_city','person asked','people asked'),on:c.askProgram?.on!==false,sw:1,msg:1},
    {id:'screen',g:'enq',ic:'cal',t:'Dates and fee',when:'The customer has answered “Which city?”',does:'Asks if they can attend the next batch and if the fee is OK. Yes to both makes the lead Hot',who:'Chats that were asked “Which city?”',n:N('ask_screen','person asked','people asked'),on:c.askProgram?.on!==false&&c.askProgram?.screening!==false,sw:1,msg:1},
    {id:'place',g:'enq',ic:'pin',t:'Where do they live?',when:'Someone writes on WhatsApp and we do not know their State',does:'Asks for their town and state, and saves the answer on the lead',who:'WhatsApp chats, once each',n:N('ask_place','person asked','people asked'),on:c.askPlace?.on!==false,sw:1,msg:1},
    {id:'agent',g:'enq',ic:'moon',t:'AI assistant after office hours',when:`Someone writes while the office is closed: ${closedTxt}`,does:'Answers from your course details, and leaves a note for the team',who:'Anyone who writes a text to the company number',n:N('agent','reply','replies'),on:ov.agent?ov.agent.whatsapp_mode==='on'&&ov.agent.enabled!=='false':undefined,sw:ov.agent&&ov.agent.whatsapp_mode?1:0,hide:!!(ov.agent&&!ov.agent.whatsapp_mode)},
    {id:'away',g:'enq',ic:'clock',t:'Away message',when:'The office is closed and the AI assistant does not answer',does:'Tells them when you will be back',who:'Anyone who writes, once in 12 hours',n:N('away','sent','sent'),on:!!aw.on,sw:1,msg:1,set:1},
    {id:'again',g:'enq',ic:'leads',t:'Someone enquires again',when:'A number that is already a lead fills in a form again',does:'Keeps one lead with its full history, and makes it due for a call now. A Lost lead becomes New',who:'The same caller as before',n:N('again','lead','leads'),on:null},
    {id:'oldc',g:'enq',ic:'reply',t:'Old contacts come back',when:'Someone from the old contact list writes or enquires, or a caller phones them',does:'Moves them to your leads and gives them to a caller',who:'Old numbers kept only for messages',n:N('oldc','lead','leads'),on:null},
    {id:'replies',g:'enq',ic:'check',t:'Understands short replies',when:'A customer writes YES, PAY, CALL, LATER or STOP',does:'Moves the lead. YES, PAY and CALL also tell the caller. After STOP nobody contacts them again',who:'Every WhatsApp reply',n:N('replies','reply','replies'),on:null},

    {id:'phone',g:'call',ic:'mobile',t:'Calls from the phone app',when:"A caller's phone makes or gets a call with a lead",does:'Saves the call and its recording, and asks the caller for the result. The first answered call moves a New lead to Contacted',who:'Calls with leads. Other numbers are not saved',n:N('phone','call','calls'),on:null},
    {id:'missed',g:'call',ic:'phone',t:'Missed-call message',when:'A call to a lead does not connect',does:'Tells them on WhatsApp that you tried to call, and asks for a good time',who:'The person called, once in 2 days',n:sent([missed]),on:nuLive([missed]).length>0&&off.missed!==true,sw:1,job:'dialbook-nurture',msg:1,set:1},
    {id:'noans',g:'call',ic:'clock',t:'Unanswered calls',when:'A call from the phone app is not answered',does:`Saves “${noAns}” and plans the next call 3 hours later`,who:"The lead's caller, in Follow-ups",n:N('noanswer','call','calls'),on:null},
    {id:'back',g:'call',ic:'bell',t:'A lead called and nobody answered',when:'A call from a lead is missed or cut',does:'Makes the lead due for a call now, with a note to call back',who:"The lead's caller",n:N('callback','call','calls'),on:null},
    {id:'unreach',g:'call',ic:'pause',t:'Unreachable leads stay open',when:'A caller marks a lead Lost because nobody answers',does:'Keeps it in Follow-up, to call again after 7 days',who:'Leads nobody could reach',n:null,on:null},
    st('interested',{ic:'file',t:'Training details',does:'Sends the fee and timing, for Gold Appraisal also the venue. Plans a call for tomorrow 11 am if none is planned',set:1}),
    st('negotiation',{ic:'qr',t:'Payment details',does:"Sends the payment QR code of that city's next batch. Plans a call for tomorrow 11 am if none is planned",set:1}),
    ...(extra.length?[{id:'stages',g:'call',ic:'cols',t:'Messages for other stages',when:`A lead moves to ${listAnd((used.length?used:extra).map(s=>s.name),'or')}`,does:used.length?'Sends the message you chose for that stage. Plans a call for tomorrow 11 am if none is planned':'Nothing yet. You can choose a message for these stages',who:'That lead, at most once a day',n:used.length?sent(used.flatMap(s=>stSeqs(s.id))):null,on:used.some(s=>nuLive(stSeqs(s.id)).length&&off[s.id]!==true),state:used.length?'':'Not used',set:1}]:[]),
    {id:'speed',g:'call',ic:'bolt',t:'First-call reminder',when:`A new lead is not called within ${minTxt(sp.minutes||30)}`,does:`Reminds the caller in Team chat, and tells the managers ${minTxt(sp.escalateMinutes||90)} later`,who:`Callers, then admins and managers, ${hr12(sp.startHour||9)} to ${hr12(sp.endHour||20)}`,n:n.speed===undefined?null:{v:+n.speed,u:'reminders'},on:sp.enabled!==false,sw:1,job:'speed-to-lead',set:1},
    {id:'backup',g:'call',ic:'spark',t:'AI backup call',when:`A hot lead is not called within ${minTxt(bk.minutes||30)} of calling time`,does:'The AI agent calls them once',who:`Hot leads from WhatsApp, up to ${bk.dailyCap||30} a day`,n:N('backup','call','calls'),on:!!bk.enabled&&c.ai?.enabled!==false,sw:1,set:1},

    {id:'countdown',g:'batch',ic:'cal',t:'Batch reminders',when:'7, 3 and 1 days before a batch, at 10:07 am. Gold Audit: only 7 and 3 days',does:'Reminds them to book their seat before the batch starts',who:'Leads of that city who have not paid, but not New ones',n:sent(cdQ),sub:!cdOn?'':next?`Next: ${batchDay(next.next)}, ${next.city}`:cd?.length?'No batch in the calendar':'',on:cd?cdOn>0:undefined,sw:cd?1:0,state:cdOn&&cdOn<cdQ.length?`${cdOn} of ${cdQ.length} cities`:'',job:'batch-countdown',msg:1,set:1},
    {id:'paid',g:'batch',ic:'bldg',t:'Reminder for paid students',when:'The day before the batch, at 10:07 am',does:'Sends the venue, the time and what to bring',who:`Converted students${pdQ.length?` in ${listAnd(cd.filter(x=>nuSeq(x.paid_seq)).map(x=>x.city).sort())}`:''}`,n:sent(pdQ),on:cd?pdOn>0:undefined,sw:cd?1:0,state:pdOn&&pdOn<pdQ.length?`${pdOn} of ${pdQ.length} cities`:'',job:'batch-countdown',msg:1,set:1},
    {id:'newbatch',g:'batch',ic:'plus',t:'New batch, waiting leads',when:'You add a batch to the Training calendar',does:'Leads who wanted a later batch go back to Follow-ups, and their caller is told',who:'Leads marked for a later batch',n:N('newbatch','lead','leads'),on:null,job:'training-cal-fetch'},
    {id:'notnow',g:'batch',ic:'sync',t:'“Not now” leads come back',when:`From ${nn.days||14} to 3 days before their city's next batch, at 9:37 am`,does:'Puts them back in Follow-ups for one more call',who:`Leads a caller marked “Not interested now”${+(nn.rest??14)?` at least ${nn.rest??14} days ago`:''}, up to ${nn.cap||15} a day for each caller. Not people who wrote “Not interested” themselves`,n:N('notnow','lead','leads'),sub:+n.notnow===0?'Next check 9:37 am':'',on:nn.on!==false,sw:1,job:'notnow-reopen',set:1},

    {id:'hot',g:'team',ic:'fire',t:'Hot lead alert',when:'A customer writes YES, PAY or CALL',does:'Sends “🔥 call now” in Team chat',who:"The lead's caller",n:N('hot','alert','alerts'),on:null},
    {id:'payalert',g:'team',ic:'qr',t:'Payment alert',when:'A customer writes that they have paid, or sends a photo or file after they got the payment code',does:'Tells the caller in Team chat to check the payment, and puts the lead on top of Follow-ups until it is checked',who:"The lead's caller",n:N('payalert','alert','alerts'),on:c.payAlert?.enabled!==false,sw:1},
    {id:'summary',g:'team',ic:'sun',t:'Morning summary',when:'Every day at 9:20 am',does:"Sends each caller today's numbers and the first 5 people to call. Admins and managers get one line about each caller",who:'Callers, admins and managers',n:N('summary','message','messages'),sub:+n.summary===0?'Next: 9:20 am':'',on:c.dailySummary?.enabled!==false,sw:1,job:'daily-summary'},

    {id:'cal',g:'back',ic:'cal',t:'Training calendar',when:'Every 30 minutes',does:'Copies your batches from Google Calendar',who:'Events with MSME, GAC, GAA, Training or Batch in the title',ran:'training-cal-fetch',on:null,job:'training-cal-fetch'},
    {id:'sync',g:'back',ic:'sync',t:'Dates in your messages',when:'Every hour',does:"Puts the next batch's dates in the program, and the dates and poster in its first welcome message",who:'The Gold programs of the 6 cities',ran:'program-sync',on:null,job:'program-sync'},
    {id:'link',g:'back',ic:'target',t:'Find the program',when:'Every 30 minutes, and with every new chat',does:'Finds the program from the ad, the form or what they wrote',who:'Leads of the last 60 days without a program',n:N('autolink','lead','leads'),on:null,job:'campaign-autolink'},
    {id:'pause',g:'back',ic:'stop',t:'Marketing pause',when:'WhatsApp does not deliver a marketing message, because that person already gets many',does:"Skips that person's welcome and batch messages for a week. Payment, missed-call and training details messages still go",who:'Only that person',n:n.paused_now===undefined?null:{v:+n.paused_now,u:+n.paused_now===1?'person paused now':'people paused now'},on:null},
    {id:'meta',g:'back',ic:'chart',t:'Results for Meta ads',when:'Every 5 minutes',does:'Tells Meta which leads were reached, qualified, paid or lost, so the ads find better leads',who:'Leads from Facebook, Instagram and WhatsApp ads',ran:'meta-capi',on:null,job:'meta-capi'},
    {id:'gpt',g:'back',ic:'chart',t:'Results for ChatGPT ads',when:'Every 2 minutes',does:'Tells ChatGPT ads when their page brings an enquiry',who:'New leads from the ChatGPT ads page',ran:'openai-capi',on:null,job:'openai-capi'},
    {id:'aires',g:'back',ic:'spark',t:'AI call results',when:'An AI call ends',does:'Saves its recording, summary and result on the lead',who:'Leads the AI called',ran:'ai-sync',on:null,job:'ai-sync'}];
  return rows.filter(r=>!r.hide);
}
const auSwitch=(id,on,l)=>{const b=id in S.au.busy;return `<label class="au-sw" data-act="auNop"><input type="checkbox" role="switch" data-act="auSw" data-id="${esc(id)}" ${(b?S.au.busy[id]:on)?'checked':''}${b?' disabled':''} aria-label="${esc(l)}"><i></i></label>`};
const auState=r=>r.on===null?'<span class="au-st">Always on</span>':r.on===undefined?'<span class="au-st">Not known now</span>':r.sw&&isAdmin()?auSwitch(r.id,r.on,r.t)+(r.state?`<span class="au-s2">${esc(r.state)}</span>`:''):`<span class="au-st ${r.on?'on':'off'}">${esc(r.state||(r.on?'On':'Off'))}</span>`;
function auNum(r){
  if(r.on!==false&&auLate(r.job))return `<span class="au-late">Did not run on time</span>`;
  const run=r.ran&&auRan(r.ran)?`<small>last check ${auRan(r.ran)}</small>`:'',x=r.n;
  return x?`<b>${x.v.toLocaleString('en-IN')}</b> <span>${esc(x.u)}</span>${r.sub?`<small>${esc(r.sub)}</small>`:run}`:run?run.replace('<small>last','<span>Last').replace('</small>','</span>'):'<span>–</span>';
}
// "Right now": late jobs, and what a schedule cannot see (a Facebook page or the calendar that answers with an error, stuck messages)
function auHealth(rows){
  const ov=S.au.ov||{},late=rows.filter(r=>r.job&&r.on!==false&&auLate(r.job)),bad=ov.bad||[],fb=bad.filter(x=>x.k==='fb');
  if(!ov.jobs||!Object.keys(ov.jobs).length)return {bad:1,L:[{t:'Could not check just now'}]};
  const L=[...(bad.some(x=>x.k==='stuck')?[{t:'Messages are waiting too long'}]:[]),...(fb.length?[{t:`Facebook: ${fb.length===1?fb[0].name:`${fb.length} pages`} cannot be read`,go:'src'}]:[]),...(bad.some(x=>x.k==='cal')?[{t:'The Google Calendar cannot be read',nav:'training'}]:[]),...payMiss().map(x=>({t:x.p.b?`No payment code for ${shortProg(x.c.name)}, ${x.p.when}`:`No coming batch for ${shortProg(x.c.name)}: payment messages wait`,nav:'training'})),
    ...(late.length?[{t:late.length===1?`“${late[0].t}” did not run on time`:`${late.length} automations did not run on time`}]:[])];
  return L.length?{bad:1,L}:{L:[{t:'No problems'}]};
}
function auListHTML(){
  const rows=auRows(),ov=S.au.ov||{},n=ov.n||{},g=S.au.g,H=auHealth(rows),adm=isAdmin();
  const total=Object.values(ov.sent||{}).reduce((a,b)=>a+(+b||0),0)+['ask_city','ask_screen','ask_place','agent','away','video','poster'].reduce((a,k)=>a+(+n[k]||0),0);
  const can=rows.filter(r=>r.state!=='Not used'),cell=(l,v,x='')=>`<div><span>${l}</span><b>${v}${x}</b></div>`;
  // one line for each problem, with its own dot and link; the link stays beside the last word
  const pb=x=>{const i=x.t.lastIndexOf(' ')+1,go=x.go&&adm?['auGo',x.go]:x.nav?['nav',x.nav]:null;return `<div class="au-pb"><i class="au-dot${H.bad?' bad':''}"></i><div>${esc(x.t.slice(0,i))}<span class="nw">${esc(x.t.slice(i))}${go?` <button class="au-link" data-act="${go[0]}" data-v="${go[1]}">Open</button>`:''}</span></div></div>`};
  return `<div class="card au-top">${cell('Right now',`<div>${H.L.map(pb).join('')}</div>`)}
    ${cell('Switched on',ov.countdown?`${can.filter(r=>r.on===null||r.on===true).length} of ${can.length}`:'–')}${cell('Messages, last 7 days',ov.sent?total.toLocaleString('en-IN'):'–')}${cell('Welcome and reminder messages go out',auHours(),adm?'<button class="au-link" data-act="nuHours">Change</button>':'')}</div>
  ${nuWaitHTML()}<div class="au-gs" role="group" aria-label="Show">${[['','All'],...AU_G.map(x=>[x[0],x[1]])].map(([k,l])=>`<button class="chip-toggle" data-act="auG" data-v="${k}" aria-pressed="${g===k}">${l}</button>`).join('')}</div>
  <div class="tbl-wrap au-w"><table class="au-t"><thead><tr><th>Automation</th><th>When it happens</th><th>What Dialpro does</th><th>Who it is for</th><th>Last 7 days</th><th>On or off</th></tr></thead>
  ${AU_G.filter(x=>!g||x[0]===g).map(([k,l,s])=>`<tbody><tr class="au-g"><td colspan="6"><b>${l}</b><span>${s}</span></td></tr>${rows.filter(r=>r.g===k).map(r=>`<tr class="au-r${r.on===false?' is-off':''}" data-act="auOpen" data-id="${esc(r.id)}"><td><div class="au-n"><span class="au-ic">${ic(r.ic)}</span><button type="button" data-act="auOpen" data-id="${esc(r.id)}"><b>${esc(r.t)}</b><small>${r.open||(r.set&&adm?'See or change it':r.msg?'See the message':'Details')}</small></button></div></td><td data-l="When">${esc(r.when)}</td><td data-l="What">${esc(r.does)}</td><td data-l="For">${esc(r.who)}</td><td data-l="Last 7 days" class="au-c">${auNum(r)}</td><td class="au-o">${auState(r)}</td></tr>`).join('')}</tbody>`).join('')}</table></div>`;
}
V.automations={live:false,mount(){
  if(!isMgr())return head('Automations','')+'<div class="empty"><h3>Only admins and managers can see this page</h3></div>';
  return head('Automations',`Everything Dialpro does by itself: when it happens, what is sent and to whom. Open a row or a box to see the message${isAdmin()?' or change it':''}.`)+`<div class="au-tabs" role="group" aria-label="Automations">${[['all','All automations','cols'],['flow','Lead nurture','flow']].map(([k,l,i])=>`<button class="chip-toggle" data-act="auTab" data-v="${k}" aria-pressed="${S.au.tab===k}">${ic(i)}${l}</button>`).join('')}</div><div id="auBody">${auBody()}</div>`},
  async load(){if(!isMgr())return;flAfter();await auLoad();auRender()}};
const auBody=()=>!S.au.ready?loadingHTML:S.nu.missing?'<div class="empty"><h3>Not installed yet</h3><p>Run supabase/nurture.sql in the Supabase SQL editor and redeploy the whatsapp function.</p></div>'
  :(S.nu.err&&!S.nu.seqs.length)||!S.wa.loaded?'<div class="empty"><h3>This page could not be loaded</h3><p>Check your internet connection, then try again.</p><button class="btn" data-act="auTry">Try again</button></div>':S.au.tab==='flow'?nuTabHTML():auListHTML();
// The same button or switch after the page was drawn again (for people who use the keyboard)
const auSame=(box,d)=>d&&d.act?[...box.querySelectorAll(`button[data-act="${d.act}"],input[data-act="${d.act}"]`)].find(x=>x.dataset.id===d.id&&x.dataset.v===d.v):null;
// Draw the page again. The open fold, the scrolled rows of buttons and the keyboard's place stay as they were
function auRender(){
  const b=$('#auBody');if(!b)return;const f=document.activeElement,k=b.contains(f)?{...f.dataset}:null,fold=$('.au-old')?.open,L=['.au-gs','.fl-chips'],at=L.map(s=>$(s)?.scrollLeft||0);
  b.innerHTML=auBody();$$('.au-tabs .chip-toggle').forEach(x=>x.setAttribute('aria-pressed',x.dataset.v===S.au.tab));
  if(fold&&$('.au-old'))$('.au-old').open=true;
  L.forEach((s,i)=>{const e=$(s),c=e&&e.querySelector('[aria-pressed=true]');if(!e)return;e.scrollLeft=at[i];if(!c)return;const x=e.getBoundingClientRect(),y=c.getBoundingClientRect();if(y.left<x.left||y.right>x.right)e.scrollLeft+=y.left-x.left-12});
  auSame(b,k)?.focus({preventScroll:true});flAfter();
}
// From the boxes, Back returns to the list; going to and fro leaves only one step behind
function auTab(t){
  if(S.view!=='automations'){S.au.tab=t;return go('automations')}
  const st=history.state||{};if(t==='all'&&S.au.tab==='flow'&&st.tab==='flow'&&!st.md)return history.back();
  if(t==='flow'&&S.au.tab==='all')try{history.replaceState({...st,tab:'all'},'');history.pushState({v:'automations',tab:'flow'},'','#automations')}catch(e){}
  S.au.tab=t;auRender();window.scrollTo(0,0);
}

/* ---------- one automation: how it works, the message itself and its settings ---------- */
const auField=(k,l,def,o={})=>`<label class="field"><span>${l}</span><input class="input" type="${o.type||'text'}" data-k="${k}" value="${esc(cfgGet(k,def))}" ${o.attr||''}></label>`;
// A setting written as a sentence: "Remind the caller after [30] minutes"
const auNumF=(k,before,def,after,min,max)=>`<label class="au-num"><span>${before}</span><input class="input" type="number" required data-k="${k}" data-min="${min}" data-max="${max}" min="${min}" max="${max}" value="${esc(cfgGet(k,def))}"><span>${after}</span></label>`;
const auHrF=(k,before,def,from,to)=>`<label class="au-num"><span>${before}</span><select class="input" data-k="${k}" data-num>${Array.from({length:to-from+1},(_,i)=>i+from).map(h=>opt(h,h===24?'midnight':hr12(h),+cfgGet(k,def))).join('')}</select></label>`;
// Texts that Dialpro writes itself
const AU_FIXED='<p class="small muted" style="margin:8px 0 0">The wording is fixed. Names, dates, fee and cities are filled in automatically.</p>';
const auNote=t=>`<p class="au-how">${t}</p>`;
const auProgs=()=>progSort(progList().filter(c=>!isOthersCamp(c)).map(c=>c.name)).map(n=>S.campaigns.find(c=>c.name===n));
// Messages that can be picked for a call or a stage: single messages first, the old batch announcements last
const nuPick=(sel,blank)=>{const L=S.nu.seqs.filter(q=>!q.auto_enroll),ann=q=>/^(Announcement|Batch countdown|Paid students)/.test(q.name),o=q=>opt(q.id,`${q.name}${q.active?'':' (off)'}`,sel||'');
  const a=L.filter(q=>!ann(q)),b=L.filter(ann),f=nuFlows();return opt('',blank,sel||'')+a.map(o).join('')+(b.length?`<optgroup label="Batch messages">${b.map(o).join('')}</optgroup>`:'')+(f.length?`<optgroup label="Lead nurture flows">${f.map(q=>opt(q.id,nuLabel(q)+(q.active?'':' (off)'),sel||'')).join('')}</optgroup>`:'')};
const nuFirst=(q,cid)=>q?nuBub(q,(q.steps||[])[0]||{},cid):'';
// The message picked in a list, shown under it (folded in the lists with one message for each program)
const auPv=(q,cid,fold)=>!q?'':fold?`<details class="au-pv"><summary>See the message</summary>${nuFirst(q,cid)}${nuEditBtn(q)}</details>`:`<div class="au-pv">${nuFirst(q,cid)}${nuEditBtn(q)}</div>`;
const nuEditBtn=q=>q&&isAdmin()?`<button type="button" class="btn sm" data-act="nuMsg" data-id="${q.id}" data-v="0">${ic('edit')}Edit this message</button>`:'';

/* The messages batch_countdown_run sends 7, 3 and 1 days before (supabase/conversion-boost.sql) */
const AU_CD={gac:[[7,'451c07a4-2ced-41ee-8b9f-0beb64784b37','{first_name}|the Gold Appraisal training in {city} starting {start}'],[3,'1cf2fcbf-69c6-47d7-b1d9-2af50b32905a','{first_name}|{start}|{city}'],[1,'fa3b5e44-4dad-4ece-bc99-1a4251a1e1fa','{first_name}|the {city} batch starting {start}']],
  gaa:[[7,'cd662146-7322-4924-bc09-dba6061eb614','{first_name}'],[3,'b7249bbf-4d53-4d93-ac76-dd40cf2cfa5a','{first_name}']]};
const AU_WHO={gac:{7:'Contacted, Follow-up, Interested and Payment pending',3:'Interested and Payment pending',1:'Follow-up, Interested and Payment pending'},gaa:{7:'Contacted, Follow-up, Interested and Payment pending',3:'Follow-up, Interested and Payment pending'}};

function auMore(id){
  const c=S.cfg,adm=isAdmin(),ov=S.au.ov||{},am=c.autoMsg||{};
  if(id.startsWith('stage:')||id==='stages'){
    const sids=id==='stages'?c.stages.filter(s=>!['new','won','lost','interested','negotiation'].includes(s.id)).map(s=>s.id):[id.slice(6)];
    const row=(sid,cid,name,sel,blank)=>{const q=nuSeq(sel);return `<div class="au-p"><div class="au-p1"><b>${esc(name)}</b>${adm?`<select class="input" data-k="${cid?`autoMsg.campStages.${cid}.${sid}`:`autoMsg.stages.${sid}`}">${nuPick(sel,blank)}</select>`:`<span>${esc(q?q.name:blank)}</span>`}</div>${auPv(q,cid,true)}</div>`};
    // what a reply just before it does: the tick “Stop when they reply on WhatsApp” in each message's settings
    const sq=nuLive([...new Set(sids.flatMap(s=>stSeqs(s)))]),rs=sq.filter(q=>q.stop_on_reply!==false),rep=!sq.length?'':!rs.length?' It goes out even if the customer writes something just before it.':rs.length===sq.length?' If the customer writes just before it goes out, it is not sent: your team is then in the chat.':` If the customer writes just before it goes out, ${listAnd(rs.map(q=>`“${esc(q.name)}”`))} ${rs.length===1?'is':'are'} not sent.`;
    return {how:(id==='stages'?'Choose a message for a program, or leave “No message”. ':'Each program has its own message. ')+'If a program has no message, or this is switched off, no call is planned either.'+(id==='stage:negotiation'?' The code always belongs to the program’s next batch. If it is not in Dialpro yet, the message waits until a manager adds it in Campaigns → Payment QR.':'')+(id==='stages'?'':' When the customer wrote YES or PAY, the call is due now, not tomorrow.')+rep,form:adm,
      html:sids.map(sid=>{const gen=am.stages?.[sid]||'';return `<h3>${sids.length>1?`When a lead moves to “${esc(stName(sid))}”`:'Message for each program'}</h3><div class="au-ps">${[...auProgs(),...progList().filter(p=>isOthersCamp(p)&&am.campStages?.[p.id]?.[sid])].map(p=>row(sid,p.id,shortProg(p.name),am.campStages?.[p.id]?.[sid],gen?'Same as “Any other program”':'No message')).join('')}${row(sid,'','Any other program',gen,'No message')}</div>`}).join('')};
  }
  switch(id){
    case'chats':return {how:'The lead gets the number, the WhatsApp name and the whole chat. If this is off, such chats are not saved, and these people get no automatic answer: no questions, no assistant, no away message.'};
    case'web':return {how:'The form pages and other connected forms are in Settings, with the program each one belongs to.',go:['src','Lead sources in Settings']};
    case'answers':return {how:'This decides who is called first: Hot leads are at the top of the Leads page and in Calling mode.'};
    case'phone':return {how:'After a call with a number that is not in Dialpro, the app asks “Add as lead” or “Personal call”. Personal calls are never saved.'};
    case'again':return {how:'The same number never becomes two leads. The program and the caller stay as they were, and the welcome messages do not start again. A Converted or Old converted student only gets a note. On WhatsApp, a Lost lead stays Lost unless they write YES or PAY.'};
    case'oldc':return {how:'Old numbers are kept out of the calling lists until the person shows interest again. Anyone who asked not to be contacted stays blocked.'};
    case'unreach':return {how:'The lead gets the tag “Unreachable”. The tag goes away as soon as a call connects.'};
    case'assign':return {how:'Dialpro reads your rules from top to bottom and uses the first one that fits. It goes by the program’s language. Paused callers are left out, and the lead is due for a call now. If the program becomes clear only later, the lead moves to a caller who speaks that language, unless someone has already spoken to them.',go:['src','Open the rules in Settings']};
    case'video':{const ps=auProgs();
      const once=progSort(nuLive(nuFlows()).filter(q=>(q.steps||[]).slice(1).some(x=>String(x.params||'').includes('{video_note}'))).map(q=>camp(q.campaign_id)).filter(c=>c&&vidOf(c)).map(c=>c.name)).map(shortProg),
        sets=[...new Set(ps.map(vidOf).filter(Boolean))].map(u=>ps.filter(x=>vidOf(x)===u));
      return {how:`Every new lead of these programs gets it, however they came in. If they wrote on WhatsApp in the last day, the video is its own message. If not, its link is in the first welcome message.${once.length?` Leads who never got the link get it with a later welcome message (“Only a few seats are left”: ${esc(listAnd(once))}).`:''} Other leads you already had get it when they enquire again and write on WhatsApp, at most once in 30 days.`,form:adm,save:'video',
        html:`<h3>Video link for each program</h3>${adm?'<p class="small muted">Paste a YouTube link to start sending it for a program. Empty the box to stop.</p>':''}<div class="au-ps">${ps.map(x=>`<label class="au-p1"><b>${esc(shortProg(x.name))}</b>${adm?`<input class="input" data-vid="${x.id}" value="${esc(cDet(x).video||'')}" placeholder="https://youtu.be/…">`:`<span>${esc(cDet(x).video||'No video')}</span>`}</label>`).join('')}</div>
          ${sets.length?`<h3>The message</h3>${sets.map(g=>`${sets.length>1?`<p class="small muted" style="margin:10px 0 4px">${esc(listAnd(g.map(x=>shortProg(x.name))))}</p>`:''}${auBub(`🎥 *${cDet(g[0]).course||'Our'} training – full details*\n\nThis video explains the complete training, the certificate and the fees:\n${vidOf(g[0])}${VID_LINE[g[0].language]?'\n\n'+VID_LINE[g[0].language]:''}\n\nAny questions? Just reply here.`)}`).join('')}${AU_FIXED}`:''}`}}
    case'poster':{const qs=nuLive(nuFlows()).filter(nuPoster),q=qs[0];
      return {how:`Some new leads write to you before their first welcome message went out: right after they filled in a form, with a second message in the chat, or at night. That counts as a reply, so their welcome messages stop before the first one. They still get its poster, as a normal chat message: within 2 minutes, or from ${hr12(cfgGet('nurture.startHour',9))} if they write at night. Nothing is sent when your team has already answered, or when a picture is already in the chat. The training video still follows, if the program has one. WhatsApp’s marketing limit does not apply here.`,
        html:q?`<h3>The message${qs.length>1?`, for example for ${esc(nuLabel(q))}`:''}</h3>${auBub(chatWords(nuSample(q,q.steps[0],nuTpl(q.steps[0]))),{type:'image',url:nuPoster(q)})}<p class="small muted" style="margin:8px 0 0">It is always the same as the first welcome message of the program. Dates and poster come from the Training calendar.</p>`:'<p class="small muted">No welcome flow that is on starts with a poster.</p>'}}
    case'city':{const ps=progList().filter(x=>!isOthersCamp(x)).slice().sort((x,y)=>x.name.localeCompare(y.name)).map((x,i)=>{const ct=(x.name.split(/\s[-–]\s/).pop()||x.name).trim();
        return `${i+1}. ${ct} – ${/solar/i.test(x.name)?'Solar Power Installation':/audit/i.test(x.name)?'Gold Audit & Appraisal':'Gold Appraisal'}${(x.language||(/mumbai/i.test(ct)?'Hindi':''))?` (${x.language||'Hindi'})`:''}`});
      return {how:'Asked once, and not while someone on the team is replying in that chat. The list is your active programs in Campaigns.',html:`<h3>The message</h3>${auBub(`Hi Priya, thank you for your interest in our training 🙏\nWhich city's training would you like to join? Please reply with the number:\n\n${ps.join('\n')}`)}${AU_FIXED}`}}
    case'screen':{const p=auProgs().find(x=>cDet(x).dates)||auProgs()[0],d=cDet(p),ct=p?String(p.name).split(/\s[-–]\s/).pop():'Chennai',b=tbOf(p?.id)[0];
      return {how:'One question at a time. Any No makes the lead Cold, anything else Warm. After a No to the dates, the fee is not asked. Last, Dialpro asks where they live, if the State is empty, and says thank you. The dates come from the Training calendar and the fee from Campaigns.',
        html:`<h3>The two questions</h3>${auBub(`Thank you Priya 🙏\nThe next ${ct} batch is on ${b?tbFmt(b.starts,b.ends||b.starts):d.dates||'6–9 Jan 2027'}.\nCan you attend these dates? Please reply with the number:\n\n1. Yes\n2. I'll join the next batch\n3. No`)}${auBub(`The course fee is ${String(d.fee||'Rs. 15,000').replace(/\s*\n\s*/g,', ')}.\nIs the fee OK for you? Please reply with the number:\n\n1. Yes\n2. I'd like to discuss it\n3. No`)}${AU_FIXED}`}}
    case'place':return {how:'Asked once, about 40 seconds after their message, so it comes after the assistant’s answer. In chats that were asked “Which city?”, it is the last question instead. The reply fills City and State. A reply that is not a place is left for the team.',html:`<h3>The message</h3>${auBub('Hi Priya, may we know where you live? 🙏\nPlease reply with your town or city and state, for example: *Madurai, Tamil Nadu*')}${AU_FIXED}`};
    case'agent':return {how:`It answers from the course details in Campaigns and your saved answers, up to 15 times to one person in 12 hours. It stays quiet while someone on the team is replying. The office hours are the ones in “Away message”. Pictures, files, and chats where Dialpro is asking its own questions get the away message instead. ${c.away?.on?'If the assistant is off or cannot answer, the away message goes.':'If the assistant is off or cannot answer, nobody answers: the away message is off too.'}`};
    case'away':{const w=c.away||{},on=new Set(w.days||[1,2,3,4,5,6]);
      return {how:'Sent once in 12 hours to the same person, and not while someone on the team is replying. Only the company number sends it, never a personal WhatsApp. These office hours also decide when the AI assistant answers.',form:adm,save:'away',
        html:`<h3>The message</h3>${adm?`<textarea class="input" rows="4" data-k="away.text" aria-label="Away message">${esc(w.text||AWAY_TEXT)}</textarea><p class="small muted">{first_name} becomes the person's name, {program} their training and {company} your company name.</p>`:auBub(w.text||AWAY_TEXT)}
          <h3>Office hours</h3>${adm?`<p class="small muted">If you change these, write the new hours in the message above too.</p><div class="grid2">${auField('away.start','Opens','09:30',{type:'time'})}${auField('away.end','Closes','19:00',{type:'time'})}</div><div class="au-days" role="group" aria-label="Working days">${['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((n,i)=>`<label><input type="checkbox" data-day="${i}" ${on.has(i)?'checked':''}><span>${n}</span></label>`).join('')}</div>
          <label class="field" style="margin-top:12px"><span>Holidays, closed all day. One on each line, day first: 26-01-2027</span><textarea class="input mono" rows="3" data-k="away.holidays" placeholder="26-01-2027">${esc(w.holidays||'')}</textarea></label><p class="small muted">${String(w.holidays||'').trim()?'':'No dates entered: on a public holiday Dialpro treats the office as open. '}If Interakt also has a working-hours reply switched on, switch that one off. Otherwise people get two answers.</p>`:`<p>${esc(w.start||'09:30')} to ${esc(w.end||'19:00')}</p>`}`}}
    case'replies':return {how:'Read the moment they arrive, day and night. Longer messages are left for the team and the assistant.',html:`<div class="tbl-wrap"><table class="au-w2"><thead><tr><th>They write</th><th>Dialpro does</th></tr></thead><tbody>${[['YES, Interested, Reserve my seat','Moves the lead to Interested, marks it Hot, sends the training details and tells the caller to call now'],['PAY, QR code, Payment details','Moves the lead to Payment pending, sends the payment details and tells the caller. If it is already Payment pending, only the caller is told'],['CALL, Fees, Details','Marks the lead Hot and tells the caller to call now'],['LATER, Next batch, Not now','Takes the planned call away and tags the lead “Next batch”. It comes back only when you add another batch for that city'],['Not interested, Not needed','Moves the lead to Lost: “Not interested now”'],['STOP, Unsubscribe','Do not contact: no more messages and no more calls']].map(([a,b])=>`<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</tbody></table></div>`};
    case'missed':{const q=nuSeq(am.missed);const no=c.dispositions.filter(d=>!d.connected&&!['wrong','wrong_number','dnd'].includes(d.id)).map(d=>`“${esc(d.name)}”`);return {how:`Goes out when the caller saves ${listAnd(no,'or')}, when a call from the phone app is not answered, or when an AI call is not answered. Not for a wrong number or “do not call”.`,form:adm,
      html:`<h3>The message</h3>${adm?`<select class="input" data-k="autoMsg.missed" aria-label="Message">${nuPick(am.missed,'No message')}</select>`:''}${auPv(q)}`}}
    case'noans':return {how:'After 4 pm, the next call is planned for 10:30 the next morning. If a call is already planned, that one stays.'};
    case'back':return {how:'It shows in Follow-ups under Overdue, as “Earlier today”, below the older overdue leads. The lead has the note “Lead called and the call was missed – call back now”.'};
    case'speed':return {how:`Works only ${adm?'between the two times below':`from ${hr12(cfgGet('speedToLead.startHour',9))} to ${hr12(cfgGet('speedToLead.endHour',20))}`}. Leads that came in the evening are counted from the next morning. Leads who said No to the dates or the fee get no reminder.${firstAdmin()?` ${esc(firstAdmin().name)} gets none, because they are sent from that login.`:''}`,form:adm,html:adm?`<h3>Times</h3><div class="au-nums">${auNumF('speedToLead.minutes','Remind the caller after',30,'minutes',5,600)}${auNumF('speedToLead.yesMinutes','After',15,'minutes, if they said yes to the dates and the fee',5,600)}${auNumF('speedToLead.escalateMinutes','Tell the managers after',90,'more minutes',5,600)}${auHrF('speedToLead.startHour','Start at',9,5,23)}${auHrF('speedToLead.endHour','Stop at',20,6,24)}</div>`:''};
    case'backup':{const h=+(c.ai?.startHour??10);return {how:`For people who wrote YES, PAY or CALL on WhatsApp. Only ${hr12(h)} to ${hr12(c.ai?.endHour??19)} counts, on every day, also Sundays and holidays. It never calls before ${h%12||12}:30 ${h<12?'am':'pm'}. Programs without an AI agent in Campaigns are not called.`,form:adm,html:adm?`<h3>Limits</h3><div class="au-nums">${auNumF('ai.backup.minutes','Wait',30,'minutes for a caller',5,600)}${auNumF('ai.backup.dailyCap','At most',30,'AI backup calls a day',1,200)}</div>`:'',go:['ai','AI calling settings']}}
    case'countdown':{const cd=ov.countdown||[],dt=batchDay,tab=k=>{const x=cd.find(y=>y.kind===k&&y.batch)||cd.find(y=>y.kind===k);if(!x)return '';const s=x.batch?dt(x.batch)+' '+String(x.batch).slice(0,4):'6 Jan 2027';
        return `<h3>${k==='gac'?'Gold Appraisal':'Gold Audit and Appraisal'}: the messages</h3>${AU_CD[k].map(([d,t,p])=>{const tp=S.wa.templates.find(y=>y.id===t);return tp?`<div class="au-cd"><b>${d===1?'1 day before':`${d} days before`}</b><span class="small muted">To ${AU_WHO[k][d]}</span>${auBub(nuSample(null,{params:p.replace(/\{city\}/g,x.city).replace(/\{start\}/g,s)},tp),{type:tp.header_type,url:tp.header_url})}</div>`:''}).join('')}`};
      return {how:'Leads who enquired in the last 90 days. Anyone who got another WhatsApp from you in the last 20 hours is left out. Switching it off also stops the ones that are just going out.',html:`<h3>Cities</h3><div class="au-ps">${cd.map(x=>{const q=nuSeq(x.seq);return q?`<div class="au-p1"><b>${esc((x.kind==='gaa'?'GAA ':'GAC ')+x.city)}</b><span class="grow small muted">${x.batch?`Batch on ${dt(x.batch)}${x.next?`, next reminder ${dt(x.next)}`:', all reminders sent'}`:'No batch in the calendar'}</span>${adm?auSwitch('seq:'+q.id,q.active,'Batch reminders for '+x.city):`<span class="au-st ${q.active?'on':'off'}">${q.active?'On':'Off'}</span>`}</div>`:''}).join('')}</div>${tab('gac')}${tab('gaa')}${AU_FIXED}`}}
    case'paid':{const cd=(ov.countdown||[]).filter(x=>nuSeq(x.paid_seq)),x=cd[0],q=x&&nuSeq(x.paid_seq);return {how:'For students marked Converted in the last 60 days, after the last batch in that city. Dialpro does not know which batch they paid for: someone who paid for a later batch gets it too, so please tell them. The venue comes from the program in Campaigns.',html:`<h3>Cities</h3><div class="au-ps">${cd.map(y=>{const s=nuSeq(y.paid_seq);return `<div class="au-p1"><b>GAC ${esc(y.city)}</b><span class="grow"></span>${adm?auSwitch('seq:'+s.id,s.active,'Reminder for paid students in '+y.city):`<span class="au-st ${s.active?'on':'off'}">${s.active?'On':'Off'}</span>`}</div>`}).join('')}</div>${q?`<h3>The message</h3>${auPv(q,x.campaign_id)}`:''}`}}
    case'newbatch':return {how:`It looks for leads whose last call was saved as “${esc(dispo('dmus3m2jevdnn7p')?.name||'Will attend next batch')}”, leads who wrote LATER, and leads lost in the last 180 days because the dates did not suit them. They are due for a call now, even if a later call was planned, and their caller is told in Team chat.`};
    case'notnow':{const rest=+cfgGet('notNow.rest',14);return {how:`Each lead comes back with a note that names the batch. ${rest?`Whoever said no is left alone for ${rest} day${rest===1?'':'s'} first.`:'Someone marked Lost in these days comes back the next morning.'} If their caller has left, the lead goes to someone else.`,form:adm,html:adm?`<h3>Limits</h3><div class="au-nums">${auNumF('notNow.days','Bring them back',14,'days before the next batch',4,60)}${auNumF('notNow.rest','Leave them alone for',14,'days after they said no',0,90)}${auNumF('notNow.cap','At most',15,'leads a day for each caller',1,200)}${auNumF('notNow.gap','The same person again only after',60,'days',7,365)}${auNumF('notNow.age','Only people lost in the last',180,'days',14,730)}</div>`:''}}
    case'hot':return {how:`Sent at once, at most once in 2 hours for the same lead.${c.ai?.backup?.enabled&&c.ai?.enabled!==false?' If nobody calls in time, the AI backup call takes over.':''}`};
    case'payalert':return {how:`Fees are paid outside Dialpro, so somebody has to look. With the GPay scanner, the customer sends the screenshot on WhatsApp: the caller checks it, or asks for it. On the CFTI website, the details come to the admin by mail. The lead stays on top until it is Converted, a caller has spoken to the customer, or somebody presses “Not a payment”. The stage does not change by itself, and the customer gets no message.`};
    case'summary':return {how:`The numbers: payment pending, interested, due today and overdue leads, new leads not called yet, and yesterday’s calls.${firstAdmin()?` ${esc(firstAdmin().name)} gets none, because the messages are sent from that login, but can read them all in Team chat.`:''}`};
    case'fb':return {how:'Leads come in with the ad and the form name. In Settings you choose the pages, and the program of each form.',go:['src','Lead sources in Settings']};
    case'cal':return {how:'A new batch shows here within half an hour. Write the title like “MSME GAC CHN” or “MSME GAA MUMBAI”: without MSME and the city, no reminders go out.',nav:['training','Open the Training calendar']};
    case'sync':return {how:'When a batch starts, the messages move on to the next batch in the calendar. If there is none, the first message says “To be announced” instead of the dates, so add the next batch in time. Add a poster to every batch: without one, its pamphlet or the sample certificate goes out instead. The venue is not taken from the calendar: when the hall changes, change it in Campaigns too. A new city, or a program with a new name, must be set up first.',nav:['training','Open the Training calendar']};
    case'link':return {how:'It never changes a program that is already set. Leads older than 2 days are only sorted: they get no welcome messages.'};
    case'pause':return {how:'WhatsApp limits how many marketing messages a person gets from all businesses together. Sending again right away fails most of the time, so Dialpro waits a week, or until the person writes to you. People who turned off marketing messages in WhatsApp get none of them any more.'};
    case'meta':return {how:'Qualified means: a caller has spoken to them, they are Interested, and they said yes to the fee and to these dates or the next batch. For WhatsApp ads Meta hears only of the new chat, qualified and paid. For a paid student the fee is sent too, never your notes.'};
    case'gpt':return {how:'So you can see in ChatGPT ads which ad worked. Someone who was already a lead is not counted.'};
    case'aires':return {how:'If a result does not arrive, Dialpro asks for it every 10 minutes, from 9:30 am to 8:20 pm. The result moves the lead just like a caller’s outcome does.',nav:['ai','Open AI calling']};
  }
  return {how:''};
}
// Window style, with the focus on the window itself and not on its first box
function auWin(...c){const w=$('#md .modal');w.classList.add('au-m',...c);w.tabIndex=-1;w.scrollTop=0;setTimeout(()=>{if($('#md .modal')===w)w.focus({preventScroll:true})},45)}
function auOpen(id){
  if(id==='welcome')return auTab('flow');
  const r=auRows().find(x=>x.id===id);if(!r)return;S.au.open=id;const m=auMore(id),g=AU_G.find(x=>x[0]===r.g)[1];
  modal(`<div class="au-dh"><span class="au-ic">${ic(r.ic)}</span><div class="grow"><h2>${esc(r.t)}</h2><p>${g}</p></div><div class="au-o">${auState(r)}</div></div>
    <dl class="au-f"><div><dt>When</dt><dd>${esc(r.when)}</dd></div><div><dt>Who it is for</dt><dd>${esc(r.who)}</dd></div><div><dt>Last 7 days</dt><dd class="au-c">${auNum(r)}</dd></div></dl>
    <p class="au-do">${esc(r.does)}.</p>${m.how?auNote(m.how):''}
    ${m.form?`<form id="auForm" data-id="${esc(id)}" data-save="${m.save||''}">${m.html||''}<div class="row au-end"><button class="btn primary">Save</button><button type="button" class="btn" data-act="closeMd">Cancel</button></div></form>`:(m.html||'')+`<div class="row au-end">${m.go&&isAdmin()?`<button class="btn" data-act="auGo" data-v="${m.go[0]}">${m.go[1]}</button>`:''}${m.nav?`<button class="btn" data-act="nav" data-v="${m.nav[0]}">${m.nav[1]}</button>`:''}<button class="btn" data-act="closeMd">Close</button></div>`}
    ${m.form&&m.go?`<button class="au-link" data-act="auGo" data-v="${m.go[0]}">${m.go[1]}</button>`:''}`);
  auWin();
}
// The switch of one automation. Messages that were chosen stay chosen while it is off.
async function auSet(id,on){
  const r=auRows().find(x=>x.id===id),am=S.cfg.autoMsg||{},say=t=>toast(`${t}: ${on?'on':'off'}`);
  if(id.startsWith('flow:'))return nuFlowSet(id.slice(5),on);
  if(id.startsWith('seq:')){const q=nuSeq(id.slice(4)),cd=(S.au.ov?.countdown||[]).find(x=>x.seq===q.id);if(!cd)return nuFlowSet(q.id,on);await nuActive([q.id],on);return toast(`Batch reminders for ${cd.city} ${on?'are on':'are off'}`)}
  if(id==='missed'||id.startsWith('stage:')){const k=id==='missed'?'missed':id.slice(6),pick=$$('#auForm select[data-k^="autoMsg."]'),chosen=()=>(k==='missed'?[nuSeq((S.cfg.autoMsg||{}).missed)]:stSeqs(k)).filter(q=>q&&(q.steps||[]).length);let ms=chosen();
    if(on&&!ms.length){if(!pick.some(s=>s.value)){auRender();auOpen(id);return toast('Choose a message first, then switch it on.')}
      await cfgPatch(d=>pick.forEach(s=>cfgPut(d,s.dataset.k,s.value)));ms=chosen()}
    if(on&&!ms.some(q=>q.active))await nuActive(ms.map(q=>q.id),true);
    await cfgPatch(d=>{const a=d.autoMsg=d.autoMsg||{missed:'',stages:{}};a.off={...(a.off||{})};if(on)delete a.off[k];else a.off[k]=true});return say(r.t)}
  if(id==='countdown'||id==='paid'){const key=id==='paid'?'paid_seq':'seq',ids=(S.au.ov?.countdown||[]).map(x=>x[key]).filter(nuSeq);await nuActive(ids,on);return say(r.t)}
  if(id==='agent'){const {data}=await R(sb.from('support_agent_config').update({value:on?'on':'off'}).eq('key','whatsapp_mode').select('key'));if(!data?.length)throw new Error('Could not change the assistant.');S.au.ov.agent.whatsapp_mode=on?'on':'off';return say(r.t)}
  const P={chats:'autoCreateIncoming',poster:'nurture.poster',city:'askProgram.on',screen:'askProgram.screening',place:'askPlace.on',away:'away.on',speed:'speedToLead.enabled',backup:'ai.backup.enabled',notnow:'notNow.on',payalert:'payAlert.enabled',summary:'dailySummary.enabled'}[id];if(!P)return;
  if(id==='poster'&&on&&!nuLive(nuFlows()).some(nuPoster)){auRender();return toast('No welcome flow that is on starts with a poster. Switch one on in Lead nurture first.')}
  if(id==='screen'&&on&&S.cfg.askProgram?.on===false){auRender();return toast('Switch on “Which city?” first: these questions follow its answer.')}
  if(id==='backup'&&on&&S.cfg.ai?.enabled===false){auRender();return toast('AI calling is switched off in Settings → AI calling. Switch it on there first.')}
  if(id==='away'&&on&&!String(S.cfg.away?.text||'').trim())return cfgPatch(d=>{d.away={text:AWAY_TEXT,start:'09:30',end:'19:00',days:[1,2,3,4,5,6],holidays:'',...(d.away||{}),on:true};if(!String(d.away.text||'').trim())d.away.text=AWAY_TEXT}).then(()=>say(r.t));
  await cfgPatch(d=>cfgPut(d,P,on));say(r.t);
}
// People still waiting for a batch reminder are taken out when it is switched off: later they would get its old date. The next
// batch's reminder adds them again. In the other flows people wait until the flow is on again.
async function nuActive(ids,on){
  if(!ids.length)return;await R(sb.from('nurture_sequences').update({active:on}).in('id',ids));S.nu.seqs.forEach(q=>{if(ids.includes(q.id))q.active=on});S.au.sv++;
  const rem=on?[]:ids.filter(id=>(S.au.ov?.countdown||[]).some(x=>x.seq===id||x.paid_seq===id));
  if(rem.length){await R(sb.from('nurture_enrollments').update({status:'stopped',stop_reason:'Reminder switched off'}).in('sequence_id',rem).eq('status','active'));rem.forEach(id=>{const f=S.au.ov?.flows?.[id];if(f)f.active=0})}
}
const auShut=win=>{if($('#md .modal')===win){closeModal();histUnmark('md')}};
async function auSave(f){
  const btn=f.querySelector('.btn.primary'),win=$('#md .modal');btn.disabled=true;
  try{
    if(f.dataset.save==='video'){
      const ch=[...f.querySelectorAll('[data-vid]')].map(i=>({c:camp(i.dataset.vid),v:i.value.trim()})).filter(x=>x.c&&x.v!==String(cDet(x.c).video||'').trim());
      if(ch.some(x=>x.v&&!/^https:\/\/\S+$/i.test(x.v)))return toast('The link must start with https://, for example https://youtu.be/…');
      for(const x of ch){const {data}=await R(sb.from('campaigns').select('details').eq('id',x.c.id).maybeSingle()),d={...(data?.details||{})};d.video=x.v;await R(sb.from('campaigns').update({details:d}).eq('id',x.c.id));x.c.details=d}
    }else{
      const all=[...f.querySelectorAll('[data-k]')].map(i=>[i.dataset.k,i.type==='number'?Math.min(+i.dataset.max,Math.max(+i.dataset.min,Math.round(+i.value)||+i.dataset.min)):'num' in i.dataset?+i.value:i.value,i.tagName==='SELECT'?!i.selectedOptions[0]?.defaultSelected:i.value!==i.defaultValue]),get=k=>all.find(x=>x[0]===k)?.[1],vals=all.filter(x=>x[2]);
      if(f.dataset.save==='away'){const days=[...f.querySelectorAll('[data-day]')].filter(x=>x.checked).map(x=>+x.dataset.day);
        if(!String(get('away.text')).trim())return toast('Write the away message first.');if(!days.length)return toast('Tick at least one working day.');if(String(get('away.end'))<=String(get('away.start')))return toast('“Closes” must be later than “Opens”. For 6 pm pick 06:00 PM.');
        const bad=String(get('away.holidays')||'').split(/[\n,]+/).map(x=>x.trim()).find(x=>x&&!/^((0[1-9]|[12]\d|3[01])[-/](0[1-9]|1[0-2])[-/]\d{4}|\d{4}[-/](0[1-9]|1[0-2])[-/](0[1-9]|[12]\d|3[01]))( |$)/.test(x));if(bad)return toast(`Write the holiday like 26-01-2027. “${bad}” cannot be read.`);
        if([...f.querySelectorAll('[data-day]')].some(x=>x.checked!==x.defaultChecked))vals.push(['away.days',days])}
      for(const [x,y] of [['speedToLead.startHour','speedToLead.endHour'],['nurture.startHour','nurture.endHour']])if(get(y)!==undefined&&get(y)<=get(x))return toast('The end must be later than the start.');
      if(!vals.length){auShut(win);return toast('Nothing was changed')}
      await cfgPatch(d=>vals.forEach(([k,v])=>cfgPut(d,k,v)));
    }
    auShut(win);toast('Saved');auRender();
  }finally{btn.disabled=false}
}
document.addEventListener('submit',e=>{if(e.target.id==='auForm'){e.preventDefault();auSave(e.target).catch(fail)}});
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act,id=t.dataset.id,v=t.dataset.v;
  if(!a.startsWith('au'))return;
  try{switch(a){
    case'auTab':auTab(v);break;
    case'auG':S.au.g=v;auRender();break;
    case'auOpen':auOpen(id);break;
    case'auTry':S.au.ready=false;auRender();await auLoad();auRender();break;
    case'auGo':closeModal();S.setTab=v;go('settings');break;
    case'auSw':{const on=t.checked,inWin=!!t.closest('#md');t.disabled=true;S.au.busy[id]=on;let er;try{await auSet(id,on);S.au.sv++}catch(err){er=err;t.checked=!on}delete S.au.busy[id];const keep=$('#md .au-m');auRender();if(keep){const x=keep.querySelector('.au-dh .au-o'),r=auRows().find(y=>y.id===S.au.open);if(x&&r)x.innerHTML=auState(r);keep.querySelectorAll('input[data-act=auSw][data-id^="seq:"]').forEach(i=>{const q=nuSeq(i.dataset.id.slice(4));if(q)i.checked=!!q.active})}t.disabled=false;if(er)fail(er);
      const at=document.activeElement;if(!at||at===document.body||!at.isConnected)$(`${inWin?'#md':'#auBody'} input[data-act=auSw][data-id="${id}"]`)?.focus({preventScroll:true});break}
  }}catch(err){fail(err)}
});

/* ---------- LEAD NURTURE: each program's welcome messages as connected boxes ---------- */
const flWhen=(st,i,steps,auto=true)=>{const d=+st.day||0;return i>0&&d===(+steps[i-1].day||0)?'1 hour later':d===0?'Right away':d===1?'Next day':`${d} days after ${auto?'enquiry':'the start'}`};
// The first message of a program's flow: city, dates, venue and poster are filled in from the Training calendar every hour (program_sync)
const nuSynced=(q,i)=>{if(i!==0||!q?.auto_enroll||!q.campaign_id)return false;const st=(q.steps||[])[0],d=cDet(camp(q.campaign_id)).dates;return !!d&&/_batch_announce$/.test(nuTpl(st)?.name||'')&&String(st.params||'').split('|')[2]===d};
const nuSelQ=()=>{const f=nuBoxed();return f.find(q=>q.id===S.nu.sel)||f[0]};
function flThumb(q,st,t){
  if(!t?.header_type)return '';if(t.header_type!=='image')return `<span class="fl-th v">${ic(t.header_type==='video'?'play':'file')}</span>`;
  const u=stPic(q,st,t);return `<span class="fl-th${/^payment|_qr/i.test(t.name)?' qr':''}">${u?`<img src="${esc(u)}" alt="" loading="lazy">`:ic('image')}</span>`;
}
function flStat(q,i){
  const r=S.nu.rep[q.id];if(r===null)return '<span>Numbers could not be read</span>';if(!r)return '<span class="muted">…</span>';const x=r.find(y=>y.step===i+1);if(!x||!+x.sent)return '<span>Not sent yet</span>';
  return `<span><b>${(+x.sent).toLocaleString('en-IN')}</b> sent</span><span><b>${Math.round(100*x.read/x.sent)}%</b> read</span>${+x.failed?`<span class="bad"><b>${(+x.failed).toLocaleString('en-IN')}</b> not delivered</span>`:''}`;
}
const tplBad=t=>!t?'':t.unsupported?String(t.unsupported):tplOff(t)?'WhatsApp does not accept it at the moment.':'';
function nuCanvas(q){
  const steps=q.steps||[],c=camp(q.campaign_id),w=S.au.ov?.flows?.[q.id]?.wait||{},vid=c?vidOf(c):'',adm=isAdmin(),only=[q.language&&`${q.language} leads`,q.cities&&`from ${q.cities}`].filter(Boolean).join(' ');
  const add=i=>adm&&!(i===0&&nuSynced(q,0))?` data-add="${i}"`:'';
  const by=q.auto_enroll?[]:nuUses(q.id).map(u=>u.w+(u.t?` (${u.t})`:'')),N=[`<div class="fl-n start"><span class="fl-top"><span class="fl-w">Start</span></span><span class="fl-big">${ic('leads')}</span><b>${q.auto_enroll?'New lead':by.length?'An automation starts it':'You start it'}</b><span class="fl-x">${!q.auto_enroll?esc(by.join('. ')||'By hand, from a lead or with “More”'):c?`For ${esc(c.name)}: from WhatsApp, a form, an ad or a call, or added or imported by you`:'The program is not known yet, or has no messages of its own'}${only?`. Only ${esc(only)}`:''}</span></div>`];
  steps.forEach((st,i)=>{
    const t=nuTpl(st),pc=payStep(q,t),n=+w[i]||0,txt=t?nuSample(q,st,t,nuCid(q)).replace(/\*/g,'').replace(/\s+/g,' ').trim():'Pick the message to send here';
    N.push(`<button type="button" class="fl-n${t?'':' todo'}${t?.header_type?' pic':''}" data-act="nuMsg" data-id="${q.id}" data-v="${i}"${add(i)}><span class="fl-top"><span class="fl-w">${flWhen(st,i,steps,q.auto_enroll)}</span>${n?`<span class="fl-q" title="People who get this message next">${n} waiting</span>`:''}</span>${flThumb(q,st,t)}<b>${esc(tplNice(t,st))}</b><span class="fl-x">${esc(txt)}</span>${tplBad(t)?'<span class="fl-bad">Can’t be sent now</span>':pc&&!pc.qr?`<span class="fl-bad">${pc.b?`No payment code for ${esc(pc.when)} yet`:'No coming batch, so no payment code'}. It is sent as soon as the code is added</span>`:''}<span class="fl-st" data-i="${i}">${flStat(q,i)}</span></button>`);
    if(i===0&&vid&&q.auto_enroll)N.push(`<button type="button" class="fl-n vid pic" data-act="auOpen" data-id="video"><span class="fl-top"><span class="fl-w">2 minutes later</span></span><span class="fl-th v">${ic('play')}</span><b>Training video</b><span class="fl-x">The YouTube video, if they wrote on WhatsApp in the last day. If not, its link is in the first message</span></button>`);
  });
  if(!steps.length&&adm)N.push(`<button type="button" class="fl-n todo" data-act="nuAdd" data-id="${q.id}" data-v="0"><span class="fl-big">${ic('plus')}</span><b>Add the first message</b><span class="fl-x">Pick an approved WhatsApp message and the day it goes out</span></button>`);
  if(steps.length)N.push(`<div class="fl-n end"${add(steps.length)}><span class="fl-top"><span class="fl-w">After the last message</span></span><span class="fl-big">${ic('phone')}</span><b>${q.end_followup!==false?'The caller follows up':'The flow ends'}</b><span class="fl-x">${q.end_followup!==false?"Still no reply? The lead is due for a call the same day, in the caller's Follow-ups, unless a call is already planned":'Nothing more is sent'}</span></div>`);
  return `<div class="fl-cv${adm?' can':''}"><svg class="fl-svg" aria-hidden="true"></svg><div class="fl-g">${N.join('')}</div></div>`;
}
// Contact lists that are being sent, a few hundred a day: one line for each, on top of both tabs
const nuWaitHTML=()=>Object.values(S.nu.wait).filter(k=>nuSeq(k.sequence_id)).map(k=>`<p class="fl-wait top">${ic('clock')}<span>Contact list: <b>${(+k.waiting).toLocaleString('en-IN')}</b> numbers are waiting for “${esc(nuLabel(nuSeq(k.sequence_id)))}”, ${nuSeq(k.sequence_id).active?`the next batch goes ${esc(fmtDT(k.next_at))}`:'which is off. They go out after you switch it on'}.</span>${isAdmin()?`<button class="btn sm" data-act="nuCBCancel" data-id="${k.sequence_id}">Cancel waiting</button>`:''}</p>`).join('');
function nuTabHTML(){
  const flows=nuBoxed(),q=nuSelQ(),adm=isAdmin(),ov=S.au.ov||{},fl=q&&ov.flows?.[q.id]||{},c=q&&camp(q.campaign_id),len=(q?.steps||[]).length;if(q)S.nu.sel=q.id;
  const others=S.nu.seqs.filter(x=>!flows.includes(x)),cds=new Set((ov.countdown||[]).map(x=>x.seq)),sys=x=>cds.has(x.id)||/^Batch countdown/.test(x.name),ann=others.filter(x=>sys(x)||/^Announcement/.test(x.name));
  const ord=x=>{const u=nuUses(x.id)[0];return u?u.o*100+(u.p??50):9e3},sing=others.filter(x=>!ann.includes(x)).sort((a,b)=>ord(a)-ord(b)||a.name.localeCompare(b.name)),T=x=>(+x||0).toLocaleString('en-IN');
  const act=x=>`<div class="row" style="gap:6px">${sys(x)?'':`<button class="btn sm" data-act="nuMsg" data-id="${x.id}" data-v="0">${adm?ic('edit')+'Edit':'See it'}</button>`}<button class="btn sm" data-act="nuMore" data-id="${x.id}" aria-label="More for ${esc(x.name)}">${ic('more')}</button></div>`;
  const uses=x=>{const g={};nuUses(x.id).forEach(u=>(g[u.w]=g[u.w]||[]).push(u.t));return Object.entries(g).map(([w,l])=>l[0]?`${w}: ${listAnd(l)}`:w).join('. ')||(/^Announcement/.test(x.name)?'Sent by hand from the Training calendar':'By hand, from a lead')};
  const row=x=>{const st=(x.steps||[])[0],t=nuTpl(st),left=+ov.flows?.[x.id]?.active||0;return `<tr${x.active?'':' class="is-off"'}><td><b>${esc(x.name)}</b></td><td data-l="Message">${esc(sys(x)?'Changes by itself before each batch':st?tplNice(t,st):'No message yet')}</td><td data-l="Sent when">${esc(uses(x))}</td><td data-l="Last 7 days" class="au-c">${ov.sent?`<b>${T(ov.sent[x.id])}</b> <span>sent</span>`:'–'}${left?`<small>${T(left)} still to go</small>`:''}</td><td class="au-o">${adm?auSwitch('seq:'+x.id,x.active,x.name):`<span class="au-st ${x.active?'on':'off'}">${x.active?'On':'Off'}</span>`}</td><td>${act(x)}</td></tr>`};
  const table=list=>`<div class="tbl-wrap au-w"><table class="au-t au-t2"><thead><tr><th>Name</th><th>Message</th><th>Sent when</th><th>Last 7 days</th><th>On/off</th><th></th></tr></thead><tbody>${list.map(row).join('')}</tbody></table></div>`;
  return `${nuWaitHTML()}<p class="muted fl-lead">These are the welcome messages. Each program has its own flow: a set of messages, sent one by one. Choose one:</p>
  <div class="fl-chips" role="group" aria-label="Flow">${flows.map(x=>`<button class="chip-toggle" data-act="nuSel" data-id="${x.id}" aria-pressed="${q&&x.id===q.id}"><i class="${x.active?'':'off'}"></i>${esc(nuLabel(x))}${x.active?'':' (off)'}</button>`).join('')}${adm?`<button class="chip-toggle add" data-act="nuFlow">${ic('plus')}New flow</button>`:''}</div>
  ${q?`<div class="card fl-card"><div class="fl-h"><div class="grow"><h2>${esc(c&&q.auto_enroll?c.name:nuLabel(q))}</h2><p class="muted">${len===1?'1 message.':`${len||'No'} messages${len&&c&&q.auto_enroll&&vidOf(c)?' and the training video':''}${len?`, one by one${q.stop_on_reply!==false?', until they reply':''}`:' yet'}.`} ${ov.flows?`<b>${T(fl.active)}</b> people in it now, ${T(fl.ended)} finished or stopped.`:''}${q.auto_enroll&&q.name!==nuLabel(q)?` On a lead’s page it is called “${esc(q.name)}”.`:''}</p></div>
      <div class="row fl-act">${adm?`<span class="fl-on">${q.active?'On':'Off'}${auSwitch('flow:'+q.id,q.active,'Flow for '+nuLabel(q))}</span>`:`<span class="au-st ${q.active?'on':'off'}">${q.active?'On':'Off'}</span>`}<button class="btn sm" data-act="waReport" data-id="${q.id}">${ic('chart')}Report</button>${adm?`<button class="btn sm" data-act="nuFlow" data-id="${q.id}">${ic('gear')}Flow settings</button><button class="btn sm" data-act="nuMore" data-id="${q.id}">${ic('more')}More</button>`:''}</div></div>
    ${!q.active&&+fl.active?`<p class="fl-wait">${ic('pause')}<span><b>${T(fl.active)}</b> people are still in it. They get the rest of their messages, one a day, when it is on again.</span>${adm?`<button class="btn sm" data-act="nuEnd" data-id="${q.id}">Stop their messages</button>`:''}</p>`:''}
    ${nuCanvas(q)}
    ${len?`<p class="small muted fl-key">${adm?'Press + to add a message between two boxes. ':''}“Waiting” = people who get that message next. “Sent”, “read” and “not delivered” count everyone since this flow began, also when another automation sent them the same message.${q.auto_enroll&&nuPoster(q)?' Posters sent in the chat to people who wrote first are counted in “All automations”, not here.':''}</p>`:''}
    <div class="fl-notes"><div>${ic('stop')}<p><b>What stops it</b>${q.stop_on_reply!==false?`They write to you on WhatsApp, even before the first message goes out${S.cfg.nurture?.poster!==false&&q.auto_enroll&&nuPoster(q)?' (then they still get its poster in the chat)':''}. Or the lead becomes Converted or Lost, or asks not to be contacted. Answers to the automatic questions (city, dates, fee, where they live) do not stop it.`:'The lead becomes Converted or Lost, or asks not to be contacted. A reply does not stop it.'}</p></div>
      <div>${ic('pause')}<p><b>Why “not delivered”?</b>WhatsApp holds back marketing messages to people who already get many, from any company. Dialpro then sends that person no marketing messages for a week. ${len>1?'The ones due in that week are left out and do not come later. ':'This one then goes out after that week. '}Payment messages still go.</p></div>
      <div>${ic('clock')}<p><b>Sent from ${auHours()}</b>A message planned for later goes out the next morning.${adm?`<span class="row" style="gap:12px;margin-top:4px"><button class="au-link" data-act="nuHours">Change hours</button><button class="au-link" data-act="nuRun">Send what is ready now</button></span><span id="nuMsg" class="small muted"></span>`:''}</p></div></div></div>`:'<div class="empty"><h3>No flows yet</h3><p>Make one for a program, and every new lead of that program gets its messages.</p></div>'}
  <div class="au-sec"><div class="grow"><h2>Single messages</h2><p class="muted">One message each, sent by the automations in the list, or by hand.</p></div>${adm?`<button class="btn sm" data-act="nuFlow" data-v="single">${ic('plus')}New message</button>`:''}</div>
  ${sing.length?table(sing):'<div class="empty"><p>No single messages yet.</p></div>'}
  ${ann.length?`<details class="au-old"><summary>Batch reminders and announcements (${ann.length})</summary>${table(ann)}</details>`:''}`;
}
// Where a flow or single message is used, so it is not removed while something needs it
function nuUses(id){
  // w = when it is sent, t = for which program or city, o and p = its place in the table
  const am=S.cfg.autoMsg||{},u=[],P=[...auProgs(),...progList().filter(isOthersCamp)],no=k=>am.off?.[k]===true?' (switched off in All automations)':'';if(am.missed===id)u.push({w:'A call does not connect'+no('missed'),t:'',o:0});
  S.cfg.stages.forEach((s,i)=>{const w=`Lead becomes ${s.name}${no(s.id)}`;P.forEach((c,p)=>{if(am.campStages?.[c.id]?.[s.id]===id)u.push({w,t:shortProg(c.name),o:1+i,p})});if(am.stages?.[s.id]===id)u.push({w,t:'any program',o:1+i})});
  (S.au.ov?.countdown||[]).forEach((x,p)=>{if(x.seq===id)u.push({w:x.kind==='gaa'?'7 and 3 days before a batch':'7, 3 and 1 days before a batch',t:x.city,sys:1,o:40,p});if(x.paid_seq===id)u.push({w:'The day before the batch',t:x.city,sys:1,o:30,p})});return u;
}

/* ---------- the lines between the boxes ---------- */
function flDraw(){
  const cv=$('.fl-cv'),svg=cv&&cv.querySelector('.fl-svg');if(!svg)return;const o=cv.getBoundingClientRect(),ns=[...cv.querySelectorAll('.fl-n')];if(!o.width)return;
  const P=ns.map(n=>{const r=n.getBoundingClientRect();return{x:r.left-o.left,y:r.top-o.top,w:r.width,h:r.height}}),one=P.length>1&&P.every(p=>Math.abs(p.x-P[0].x)<3),PY=26,G=21,r=11;
  let d='',adds='';
  for(let i=1;i<ns.length;i++){
    const a=P[i-1],b=P[i];let mx,my,p;
    if(one){mx=a.x+a.w/2;const y1=a.y+a.h+5,y2=b.y-8;p=`M${mx} ${y1}V${y2}`;my=(y1+y2)/2-1}
    else if(Math.abs(a.y-b.y)<6){const x1=a.x+a.w+5,x2=b.x-8;my=a.y+PY;p=`M${x1} ${my}H${x2}`;mx=(x1+x2)/2-1}
    else{const y1=a.y+PY,y2=b.y+PY,xr=a.x+a.w+G,xl=b.x-G;my=(a.y+a.h+b.y)/2;mx=(xr+xl)/2;
      p=`M${a.x+a.w+5} ${y1}H${xr-r}Q${xr} ${y1} ${xr} ${y1+r}V${my-r}Q${xr} ${my} ${xr-r} ${my}H${xl+r}Q${xl} ${my} ${xl} ${my+r}V${y2-r}Q${xl} ${y2} ${xl+r} ${y2}H${b.x-8}`}
    d+=`<path d="${p}" marker-end="url(#flA)"/>`;
    if(ns[i].dataset.add!==undefined)adds+=`<button type="button" class="fl-add" data-act="nuAdd" data-id="${S.nu.sel}" data-v="${ns[i].dataset.add}" style="left:${mx}px;top:${my}px" aria-label="Add a message before “${esc(ns[i].querySelector('b')?.textContent||'')}”" title="Add a message here">${ic('plus')}</button>`;
  }
  svg.setAttribute('viewBox',`0 0 ${o.width} ${o.height}`);svg.innerHTML=`<defs><marker id="flA" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path class="a" d="M1 1l5.5 3L1 7z"/></marker></defs>${d}`;
  cv.classList.toggle('one',one);cv.querySelectorAll('.fl-add').forEach(x=>x.remove());cv.insertAdjacentHTML('beforeend',adds);
}
let flRO,flRaf;const flSoon=()=>{cancelAnimationFrame(flRaf);flRaf=requestAnimationFrame(flDraw)};
addEventListener('resize',flSoon);
// After the tab is drawn: lines, then the numbers of each message (they take a second)
function flAfter(){
  const g=$('.fl-g');if(!g)return;flDraw();if(flRO)flRO.disconnect();if(window.ResizeObserver){flRO=new ResizeObserver(flSoon);flRO.observe(g)}
  const q=nuSelQ();if(!q||now()-(S.nu.repAt[q.id]||0)<12e4)return;S.nu.repAt[q.id]=now();
  sb.rpc('wa_sequence_report',{p_seq:q.id}).then(({data,error})=>{S.nu.rep[q.id]=error?S.nu.rep[q.id]||null:data||[];if(error)delete S.nu.repAt[q.id];if(S.nu.sel===q.id)$$('.fl-st').forEach(x=>{x.innerHTML=flStat(q,+x.dataset.i)})}).catch(()=>{delete S.nu.repAt[q.id]});
}

/* ---------- one message: when, which, its values and its picture, with a live preview ---------- */
const NU_CHIP=[['first_name','First name'],['name','Full name'],['city','Their town'],['program','Program'],['address','Venue'],['dates','Batch dates'],['fee','Fee'],['video','Video link'],['agent','Caller'],['company','Company']];
// "Venue: {{2}}" → "Venue"; "Hi {{1}}" → "Name"
function slotName(body,n){
  const b=String(body||''),i=b.indexOf(`{{${n}}}`),pre=i<0?'':b.slice(0,i).split('\n').pop().replace(/[*_]/g,'');
  if(/(^|\s)(hi|hello|dear|namaste|வணக்கம்|నమస్తే|नमस्ते)[\s,]*$/i.test(pre))return 'Name';const m=pre.match(/([A-Za-z][A-Za-z ]{1,22}?)\s*[:–-]\s*$/);if(m)return m[1].trim();
  const w=pre.replace(/[^\p{L}\p{M} ]/gu,' ').trim().split(/\s+/).slice(-3).join(' ');return w?`After “${w}”`:`Value ${n}`;
}
function nuMsgOpen(id,i,at){
  const q=nuSeq(id);if(!q)return;const steps=q.steps||[],prev=steps[at-1],next=steps[at];
  const st=i>=0?clone(steps[i]||{day:0,params:'{first_name}'}):{day:at<1?0:next?Math.floor(((+prev.day||0)+(+next.day||0))/2):(+prev.day||0)+2,params:'{first_name}',template_id:''};
  S.nu.ed={id,i:i>=0&&steps[i]?i:-1,at:at||0,st,was:clone(st),base:JSON.stringify(steps.map(s=>[+s.day||0,s.template_id||'']))};nuMsgDraw();
}
function nuMsgDraw(){
  const E=S.nu.ed,q=nuSeq(E.id),st=E.st,t=nuTpl(st),adm=isAdmin(),steps=q.steps||[],syn=E.i===0&&nuSynced(q,0)&&st.template_id===steps[0].template_id,flow=q.auto_enroll||steps.length>1||(E.i<0&&steps.length>0)||+st.day>0;
  const used=new Set(S.nu.seqs.flatMap(x=>(x.steps||[]).map(s=>s.template_id))),ok=S.wa.templates.filter(x=>x.id===st.template_id||(x.account_id===(q.account_id||x.account_id)&&!tplOff(x)&&!x.unsupported));
  const o=x=>opt(x.id,`${tplNice(x)}  ·  ${x.name}`,st.template_id||''),by=(a,b)=>tplNice(a).localeCompare(tplNice(b)),n=+t?.params||0,ps=String(st.params??'').split('|').map(x=>x.trim());
  const rep=E.i>=0&&(S.nu.rep[q.id]||[]).find(x=>x.step===E.i+1),pay=t&&t.category!=='MARKETING',pc=payStep(q,t);
  const facts=syn?String(steps[0].params||'').replace('{video_note}','').split('|').slice(1).map((v,k)=>`<div><dt>${['City','Dates','Venue'][k]||'Value'}</dt><dd>${esc(v)}</dd></div>`).join(''):'';
  modal(`<div class="au-dh"><span class="au-ic">${ic('msg')}</span><div class="grow"><h2>${E.i<0?'New message':esc(tplNice(t,st))}</h2><p>${esc(nuLabel(q))}${flow&&E.i>=0?` · message ${E.i+1} of ${steps.length}`:''}</p></div></div>
  <div class="mu"><form id="muForm" class="mu-f" novalidate>
    ${!adm?`<p class="au-how">Only admins can change messages.</p>`:`
    ${syn?`<div class="au-auto">${ic('cal')}<p><b>Filled in automatically</b>Dates and poster come from the Training calendar and are checked every hour. The venue comes from the program in Campaigns. This message always goes first, right away.</p></div><dl class="au-f one">${facts}</dl>`
      :flow?`<label class="field"><span>Send it</span><span class="mu-day"><input class="input" type="number" id="muDay" min="0" max="365" value="${esc(st.day??0)}"><span id="muDayT"></span></span></label>`:''}
    <label class="field"><span>Message</span><select class="input" id="muTpl">${opt('','Choose a message',st.template_id||'')}<optgroup label="Already in your flows">${ok.filter(x=>used.has(x.id)).sort(by).map(o).join('')}</optgroup><optgroup label="All other approved messages">${ok.filter(x=>!used.has(x.id)).sort(by).map(o).join('')}</optgroup></select></label>
    <p class="small muted mu-why">WhatsApp approves every text, so the words can't be changed here. Choose another message, or make a new one in Settings → WhatsApp & messages → Templates.</p>
    ${n&&!syn?`<div class="mu-v"><span class="mu-l">What goes in the message</span>${Array.from({length:n},(_,k)=>`<label><span>${esc(slotName(t.body,k+1))}</span><input class="input muP" value="${esc(ps[k]??'')}"></label>`).join('')}<div class="mu-c">${NU_CHIP.map(([k,l])=>`<button type="button" class="chip-toggle" data-act="nuVar" data-v="${k}">${l}</button>`).join('')}</div><p class="small muted">Words in { } are filled in for each person: {first_name} becomes Priya. To use another detail, click in a box, then a button. You can also type your own text.</p></div>`:''}
    ${pc?`<div class="au-auto">${ic('qr')}<p><b>The payment code is filled in automatically</b>${pc.qr?`Now it is the code of the batch of ${esc(pc.when)}. When that batch starts, Dialpro goes on with the code of the next one.`:pc.b?`The batch of ${esc(pc.when)} has no code yet, so this message waits until a manager adds it.`:'No batch of this program is planned yet, so this message waits.'} Codes are added in Campaigns → Payment QR.</p></div>`:''}
    ${t?.header_type&&!syn&&!pc?`<label class="field"><span>${t.header_type==='image'?'Picture':t.header_type==='video'?'Video':'File'} (link)</span><input class="input" id="muHdr" value="${esc(st.header_url||'')}" placeholder="Empty = the message's own ${t.header_type==='image'?'picture':esc(t.header_type)}"></label><div class="row" style="gap:8px;margin-top:-6px"><label class="btn sm">${ic('up')}Upload from this computer<input type="file" id="muUp" accept="${t.header_type==='image'?'image/jpeg,image/png':t.header_type==='video'?'video/mp4':'application/pdf'}" hidden></label><span class="small muted" id="muUpM">${t.header_type==='image'?'JPG or PNG, up to 5 MB':t.header_type==='video'?'MP4, up to 16 MB':'PDF, up to 16 MB'}</span></div>`:''}
    <label class="field"><span>Your name for it (only the team sees this)</span><input class="input" id="muName" maxlength="40" value="${esc(st.label||'')}" placeholder="${esc(t?tplNice(t):'')}"></label>`}
  </form><div class="mu-p"><span class="mu-l">What the customer sees</span><div id="muPrev"></div>${tplBad(t)?`<p class="small fl-bad">This message can’t be sent now: ${esc(tplBad(t))} Choose another one.</p>`:''}${t?`<p class="small muted">${pay?'A service message: WhatsApp does not limit these.':'A marketing message: WhatsApp may not deliver it to people who already get many.'}</p>`:''}
    ${rep&&+rep.sent?`<div class="mu-n"><div><b>${(+rep.sent).toLocaleString('en-IN')}</b>sent</div><div><b>${Math.round(100*rep.read/rep.sent)}%</b>read</div><div><b>${(+rep.replied).toLocaleString('en-IN')}</b>replied</div><div><b>${(+rep.failed).toLocaleString('en-IN')}</b>not delivered</div></div>${(rep.fail_reasons||[])[0]?`<p class="small muted">${esc(failWhy(rep.fail_reasons[0].reason))}</p>`:''}`:''}</div></div>
  <div class="row au-end">${adm?`<button class="btn primary" form="muForm" data-act="nuMsgSave">Save</button>`:''}<button class="btn" data-act="closeMd">${adm?'Cancel':'Close'}</button><span class="spacer"></span>${adm&&E.i>=0&&flow&&!syn?`<button class="btn danger" data-act="nuMsgDel">Remove this message</button>`:''}${!flow?`<button class="btn" data-act="nuMore" data-id="${q.id}">More options</button>`:''}</div>`);
  auWin('wide');nuMsgPrev();
  const up=$('#muUp');if(up)up.onchange=async e=>{const f=e.target.files[0],m=$('#muUpM'),max=t.header_type==='image'?5:16;if(!f)return;if(f.size>max*1024*1024){e.target.value='';return toast(`That file is bigger than ${max} MB. WhatsApp allows up to ${max} MB.`)}
    const hb=$('#muHdr'),sv=$('[data-act="nuMsgSave"]');sv.disabled=true;m.textContent='Uploading…';try{const path=`${Date.now()}-flow-${f.name.replace(/[^\w.\-]+/g,'_').slice(-60)}`,{error}=await sb.storage.from('wa-media').upload(path,f,{contentType:f.type,upsert:false});if(error)throw error;if(!hb.isConnected)return;hb.value=sb.storage.from('wa-media').getPublicUrl(path).data.publicUrl;m.textContent='Uploaded';nuMsgPrev()}catch(err){m.textContent='';if(hb.isConnected)fail(err)}finally{sv.disabled=false}};
}
function nuMsgRead(){
  const E=S.nu.ed,st=E.st;if(!$('#muForm'))return;const day=$('#muDay');if(day)st.day=Math.min(365,Math.max(0,Math.round(+day.value||0)));if($('#muTpl'))st.template_id=$('#muTpl').value||null;
  const ps=$$('.muP');if(ps.length)st.params=ps.map(x=>x.value.trim().replace(/\|/g,'/')).join('|');const h=$('#muHdr');if(h){if(h.value.trim())st.header_url=h.value.trim();else delete st.header_url}
  const nm=$('#muName');if(nm){if(nm.value.trim())st.label=nm.value.trim();else delete st.label}
}
function nuMsgPrev(){
  nuMsgRead();const E=S.nu.ed,q=nuSeq(E.id),b=$('#muPrev'),t=nuTpl(E.st);if(b)b.innerHTML=t?nuBub(q,E.st):'<div class="au-chat"><p class="small muted">Choose a message to see it here.</p></div>';
  const T=$('#muDayT');if(T){const d=+E.st.day||0,w=q.auto_enroll?'the enquiry':'the start',others=(q.steps||[]).filter((_,k)=>k!==E.i),same=others.some((s,k)=>(+s.day||0)===d&&(E.i<0?k<E.at:k<E.i));T.textContent=d===0?(same?`days after ${w}: the same day, 1 hour after the message before it`:`days after ${w}: right away`):`day${d===1?'':'s'} after ${w}${same?', 1 hour after the message before it':''}`}
}
// Save one message. The flow's newest messages are read first and only what was changed here is written, so a change made
// meanwhile (another admin, a new payment QR, the hourly batch dates) is never lost;
// nurture_steps_save keeps everyone's place in the flow.
const nuMsgSave=async del=>{if(S.nu.saving)return toast('The last change is still being saved. Press the button again in a moment.');S.nu.saving=1;const b=$('[data-act="nuMsgSave"]');let r;if(b)b.disabled=true;
  try{r=await nuMsgSave1(del)}finally{S.nu.saving=0;if(b)b.disabled=false}
  if(r){auRender();if(r!==true)toast(r);await auLoad();auRender()}};   // saved (true) or someone else changed it (the text to show): then read the page again, without holding up the next save
async function nuMsgSave1(del){
  nuMsgRead();const E=S.nu.ed,st=E.st,q=nuSeq(E.id),win=$('#md .modal'),shut=()=>auShut(win);
  if(!del){const t=nuTpl(st);if(!t)return toast('Choose a message first.');const n=+t.params||0,ps=String(st.params??'').split('|');const k=Array.from({length:n},(_,i)=>i).find(i=>!String(ps[i]??'').trim());if(k!==undefined)return toast(`Fill in “${slotName(t.body,k+1)}”. WhatsApp refuses a message with an empty part.`);
    if(st.header_url&&!/^https:\/\//i.test(st.header_url))return toast('The picture or video link must start with https://');st.params=ps.slice(0,n).join('|')}
  const {data}=await R(sb.from('nurture_sequences').select('steps').eq('id',E.id).maybeSingle()),cur=data?.steps||[];
  if(JSON.stringify(cur.map(s=>[+s.day||0,s.template_id||'']))!==E.base){const x=nuSeq(E.id);if(x)x.steps=cur;shut();return 'Someone changed this flow a moment ago. This is the newest version: please make your change again.'}
  const syn=E.i===0&&nuSynced(q,0)&&cur[0]?.template_id===st.template_id;let L=cur.map((s,k)=>({s,o:k}));
  if(del)L.splice(E.i,1);else if(E.i>=0){const s={...cur[E.i]};(syn?['label']:['day','template_id','params','header_url','label']).forEach(k=>{if((st[k]??'')===(E.was[k]??''))return;if(st[k]===undefined||st[k]===null||st[k]==='')delete s[k];else s[k]=st[k]});L[E.i]={s,o:E.i}}else L.splice(E.at,0,{s:st,o:-1});
  if(!L.length&&q.active&&q.auto_enroll)return toast('A flow that is on needs a message. Switch the flow off first.');
  L=L.map((x,k)=>({...x,k})).sort((a,b)=>(+a.s.day||0)-(+b.s.day||0)||a.k-b.k);
  const moved=await rpc('nurture_steps_save',{p_seq:E.id,p_steps:L.map(x=>x.s),p_from:L.map(x=>x.o)}),nq=nuSeq(E.id);S.au.sv++;if(nq)nq.steps=L.map(x=>x.s);   // on the page at once: the next box opens with them
  if(L.length>1)S.nu.sel=E.id;if(!q.auto_enroll&&L.length>1&&cur.length<2)window.scrollTo(0,0);shut();delete S.nu.rep[E.id];delete S.nu.repAt[E.id];{const f=S.au.ov?.flows?.[E.id];if(f?.wait)f.wait=Object.fromEntries(L.map((x,k)=>[k,f.wait[x.o]||0]))}   // the people who wait stay with their message
  toast(`${del?'Message removed':'Saved'}${+moved?`. ${moved} people in this flow keep their place`:''}`);return true;
}

/* ---------- flow settings, more actions, sending hours ---------- */
function nuFlowModal(q,single){
  const isNew=!q,accs=nuAccounts();q=q||{name:'',language:'',cities:'',address:'',active:false,auto_enroll:!single,stop_on_reply:!single,end_followup:!single,campaign_id:null,account_id:accs[0]?.id||null,steps:[]};S.nu.fe={id:q.id,single:!!single,auto:q.auto_enroll};
  const ck=(id,on,t,s)=>`<label class="au-ck"><input type="checkbox" id="${id}" ${on?'checked':''}><span><b>${t}</b>${s}</span></label>`,flow=q.auto_enroll;
  const more=`<h3>Which leads</h3><div class="grid2"><label class="field"><span>Program</span><select class="input" id="nuCamp">${campOpts(q.campaign_id||'','Any program')}</select></label><label class="field"><span>Language</span><select class="input" id="nuLang">${langOpts(q.language||'','Any language')}</select></label></div>
      <label class="field"><span>Cities the leads live in (empty = any)</span><input class="input" id="nuCities" value="${esc(q.cities||'')}" placeholder="e.g. Chennai, Chengalpattu"></label><p class="small muted">${flow?'A lead gets one flow: the one that fits best. Program counts most, then language, then city.':'Only used when you add leads you already have, or send it to the contact list.'}</p>
      <h3>How it runs</h3>${ck('nuAuto',q.auto_enroll,'Start it for every new lead',flow?'Untick it to start it by hand, from a lead.':'Leave this unticked for messages that the other automations send.')}${ck('nuStop',q.stop_on_reply!==false,'Stop when they reply on WhatsApp','The team then answers in the chat.')}${ck('nuEnd',q.end_followup!==false,'Call them after the last message',"The lead is due in the caller's Follow-ups, unless a call is already planned.")}`;
  modal(`<div class="au-dh"><span class="au-ic">${ic(flow?'flow':'msg')}</span><div class="grow"><h2>${isNew?(flow?'New flow':'New message'):(flow?'Flow settings':'Message settings')}</h2><p>${isNew?(flow?'First say who it is for. Then add the messages.':'Give it a name. Then choose the message.'):esc(nuLabel(q))}</p></div></div>
  <div class="au-form">
    <label class="field"><span>Name (only the team sees this)</span><input class="input" id="nuName" value="${esc(q.name||'')}" placeholder="${flow?'e.g. Gold Appraisal, Chennai':'e.g. Payment - Chennai'}"></label>
    ${flow?more:''}
    <label class="field"><span>Venue address, for the “Venue, fee and timing” message (empty = the program's venue)</span><textarea class="input" id="nuAddr" rows="2">${esc(q.address||'')}</textarea></label>
    ${accs.length>1?`<label class="field"><span>Send from</span><select class="input" id="nuAcc">${accs.map(a=>opt(a.id,a.name,q.account_id||'')).join('')}</select></label>`:''}
    ${flow?'':`<details class="au-adv"><summary>More settings</summary><div>${more}</div></details>`}
  </div><p id="nuErr" class="small prio-hot"></p>
  <div class="row au-end"><button class="btn primary" data-act="nuFlowSave">${isNew?'Next: add a message':'Save'}</button><button class="btn" data-act="closeMd">Cancel</button>${isNew?'':`<span class="spacer"></span><button class="btn danger" data-act="nuDel" data-id="${q.id}">Delete</button>`}</div>`);
  auWin();if(isNew)setTimeout(()=>$('#nuName')?.focus(),60);
}
// Two switched-on flows for the same leads: only the older one would ever run
const nuTwin=q=>S.nu.seqs.find(o=>o.id!==q.id&&o.active&&o.auto_enroll&&q.auto_enroll&&(o.campaign_id||null)===(q.campaign_id||null)&&(o.language||'')===(q.language||'')&&(o.cities||'').trim()===(q.cities||'').trim()&&(o.steps||[]).length);
async function nuFlowSave(){
  const F=S.nu.fe,win=$('#md .modal'),same=()=>$('#md .modal')===win,q=F.id?nuSeq(F.id):null,err=m=>{$('#nuErr').textContent=m},val=(id,d)=>{const e=$('#'+id);return e?(e.type==='checkbox'?e.checked:e.value.trim()):d};
  const row={name:val('nuName',''),campaign_id:val('nuCamp',q?.campaign_id||'')||null,language:val('nuLang',q?.language||'')||'',cities:val('nuCities',q?.cities||''),address:val('nuAddr',''),account_id:val('nuAcc',q?.account_id||nuAccounts()[0]?.id||'')||null,
    auto_enroll:val('nuAuto',q?!!q.auto_enroll:F.auto),stop_on_reply:val('nuStop',q?q.stop_on_reply!==false:!F.single),end_followup:val('nuEnd',q?q.end_followup!==false:!F.single)};
  if(!row.name)return err('Give it a name.');if(!row.account_id)return err('Connect a company WhatsApp number first (Settings → WhatsApp & messages).');
  if(q){const far=(q.steps||[]).filter(x=>nuTpl(x)?.account_id!==row.account_id).length;if(q.active&&row.account_id!==q.account_id&&far)return err(`${far} of its messages belong to another WhatsApp number. Switch it off, change the number, then choose each message again.`);
    const tw=q.active&&nuTwin({...q,...row});if(tw)return err(`“${nuLabel(tw)}” already sends messages to these leads. Switch one of the two off first.`);
    await R(sb.from('nurture_sequences').update(row).eq('id',q.id));S.au.sv++;auShut(win);toast('Saved');await nuLoad();return auRender()}
  const {data}=await R(sb.from('nurture_sequences').insert({...row,active:false,steps:[]}).select().maybeSingle());S.au.sv++;await nuLoad();if(row.auto_enroll&&data)S.nu.sel=data.id;S.au.tab='flow';auRender();
  if(same()){if(data)nuMsgOpen(data.id,-1,0);else auShut(win)}toast(row.auto_enroll?'Flow made. Add its messages, then switch it on.':'Saved. Now choose the message, then switch it on.');
}
async function nuFlowSet(id,on){
  const q=nuSeq(id);if(!q)return;
  if(on){if(!(q.steps||[]).length){toast('Add a message first.');return false}if(q.steps.some(s=>!nuTpl(s))){toast('One of the boxes has no message yet. Click it and choose one.');return false}
    if(q.steps.some(s=>nuTpl(s).account_id!==q.account_id)){toast('One of the boxes has a message of another WhatsApp number. Click it and choose one.');return false}
    const tw=nuTwin(q);if(tw){toast(`“${nuLabel(tw)}” already sends messages to these leads. Switch that one off first.`);return false}}
  await nuActive([id],on);
  if(q.auto_enroll){const gen=nuFlows().find(x=>x.active&&!x.campaign_id&&!x.language&&!x.cities&&x.id!==id),n=+S.au.ov?.flows?.[id]?.active||0;
    toast(on?`${nuLabel(q)} is on. New leads get these messages.`:`${nuLabel(q)} is off.${gen?` New leads get “${nuLabel(gen)}” instead.`:' New leads get no messages.'}${n?` The ${n} people in it wait until it is on again.`:''}`)}
  else toast(`${q.name}: ${on?'on':'off'}`);return true;
}
function nuMoreModal(id){
  const q=nuSeq(id);if(!q)return;const adm=isAdmin(),b=(a,i,t,s)=>`<button class="au-mi" data-act="${a}" data-id="${id}">${ic(i)}<span><b>${t}</b>${s}</span></button>`;
  modal(`<h2>${esc(nuLabel(q))}</h2><div class="au-menu">${b('waReport','chart','Report','Sent, delivered, read and replied for each message, and why some were not delivered')}${adm?`${b('nuExisting','leads','Add leads you already have','Start it for open leads that came in lately')}${S.hasContacts?b('nuContacts','up','Send to the contact list','Old numbers kept for messages, a few hundred a day'):''}${b('nuFlow','gear',q.auto_enroll?'Flow settings':'Settings',q.auto_enroll?'Name, which leads, when it stops':'Name and venue address')}${(S.au.ov?.countdown||[]).some(x=>x.seq===id)||/^Batch countdown/.test(q.name)?'':b('nuAdd','plus',(q.steps||[]).length>1||q.auto_enroll?'Add a message at the end':'Add another message after this one','It goes out some days later')}${+S.au.ov?.flows?.[id]?.active?b('nuEnd','stop','Stop it for the people in it',`${(+S.au.ov.flows[id].active).toLocaleString('en-IN')} people get no more of these messages`):''}`:''}</div>`);
  const x=$('[data-act="nuAdd"]',$('#md'));if(x)x.dataset.v=(q.steps||[]).length;auWin();
}
function nuExModal(id){
  const q=nuSeq(id);if(!q)return;if(!q.active)return toast('Switch it on first.');
  const who=`${q.language?q.language+' ':''}leads${q.campaign_id?` of ${shortProg(camp(q.campaign_id)?.name)}`:''}`;
  modal(`<h2>Add leads you already have</h2><p class="au-how">Starts “${esc(nuLabel(q))}” for open ${esc(who)} who are not in it yet. They begin with the first message. Every delivered WhatsApp message costs money, so start with a few days.</p>
    <div class="au-nums"><label class="au-num"><span>Leads that came in during the last</span><input class="input" type="number" id="nuDays" min="1" max="365" value="30"><span>days</span></label></div>
    <div class="row au-end"><button class="btn primary" data-act="nuExGo" data-id="${id}">Add these leads</button><button class="btn" data-act="closeMd">Cancel</button></div>`);auWin();
}
function nuHoursModal(){
  modal(`<h2>When messages go out</h2><p class="au-how">These hours are for messages Dialpro starts by itself: welcome messages, the training video, reminders, missed-call, training details and payment messages. When a customer writes, Dialpro can answer at any time: its questions, the AI assistant and the away message.</p><form id="auForm" data-id="hours"><div class="au-nums">${auHrF('nurture.startHour','From',9,0,23)}${auHrF('nurture.endHour','To',20,1,24)}</div><div class="row au-end"><button class="btn primary">Save</button><button type="button" class="btn" data-act="closeMd">Cancel</button></div></form>`);auWin();
}

/* Send a sequence to the contact list (old data), a batch a day */
function nuContactsModal(id){const q=S.nu.seqs.find(x=>x.id===id);if(!q)return;if(!q.active)return toast('Switch it on first.');
  S.nu.cb=id;
  modal(`<h2>Send “${esc(nuLabel(q))}” to the contact list</h2><p class="small muted" style="margin-top:-6px">For the old data kept for messages. The numbers are sent in daily batches from the company WhatsApp number, between ${esc(S.cfg.nurture?.startHour??9)}:00 and ${esc(S.cfg.nurture?.endHour??20)}:00. Anyone who replies comes into the Pipeline with their history, for a call.</p>
  <div class="grid2"><label class="field"><span>Program of the contacts</span><select class="input" id="cbCamp">${campOpts(q.campaign_id||'','Any program')}</select></label>
  <label class="field"><span>Language</span><select class="input" id="cbLang">${langOpts(q.language||'','Any language')}</select></label>
  <label class="field"><span>City contains</span><input class="input" id="cbCity" placeholder="e.g. Hyderabad (blank = any)"></label>
  <label class="field"><span>Tag</span><input class="input" id="cbTag" placeholder="blank = any"></label>
  <label class="field"><span>Numbers per day</span><input class="input" type="number" id="cbPer" min="10" max="5000" value="200"></label>
  <label class="field"><span>Most numbers in total</span><input class="input" type="number" id="cbMax" min="0" placeholder="blank = all that match"></label></div>
  <p class="small muted">Start small (100–250 a day). A new WhatsApp number can message about 250 new people a day; if many people block or report the messages, Meta lowers your limit. Send only to people who gave you their number.</p>
  <div id="cbMsg" class="small" style="margin:8px 0"></div>
  <div class="row"><button class="btn" data-act="nuCBPrev">Count numbers</button><button class="btn primary" id="cbGo" data-act="nuCBGo" disabled>Start sending</button><button class="btn ghost" data-act="closeMd">Cancel</button></div>`)}
function nuCBRead(){const per=Math.round(+$('#cbPer').value||0);if(per<10)return toast('Numbers per day: at least 10'),null;
  return {seq:S.nu.cb,camp:$('#cbCamp').value||null,lang:$('#cbLang').value||'',city:$('#cbCity').value.trim(),tag:$('#cbTag').value.trim(),per,limit:Math.max(0,Math.round(+$('#cbMax').value||0))}}
async function nuLeadBox(l){
  const box=$('#dwNu');if(!box)return;
  const {data,error}=await sb.from('nurture_enrollments').select('*, seq:nurture_sequences(name,steps)').eq('lead_id',l.id).order('enrolled_at',{ascending:false}).limit(5);
  if(error||S.openLead!==l.id||!$('#dwNu'))return;
  if(!S.nu.seqs.length)await nuLoad();
  const can=isMgr()||l.assigned_to===S.me.id;const act=(data||[]).find(e=>e.status==='active'&&e.last_error!==NO_CODE);   // who only waits for a payment code can still be put into another flow
  const startable=S.nu.seqs.filter(q=>q.active&&(q.steps||[]).length&&!/^(Announcement|Batch countdown)/.test(q.name)).sort((x,y)=>(y.auto_enroll?1:0)-(x.auto_enroll?1:0));
  if(!(data||[]).length&&!(can&&startable.length&&!act))return box.innerHTML='';
  box.innerHTML=`<div class="card" style="margin-top:14px"><h2>Lead nurture</h2>${(data||[]).map(e=>{const n=(e.seq?.steps||[]).length;return `<div class="row small" style="margin-top:6px"><div class="grow"><b>${esc(e.seq?.name||'Messages')}</b> · ${e.status==='active'?`message ${Math.min(e.step+1,n)} of ${n}, ${e.last_error===NO_CODE?'waits for the payment code of the next batch':`next ${esc(fmtDT(e.next_at))}`}${e.last_error&&e.last_error!==NO_CODE?` <span class="prio-hot">(retrying: ${esc(e.last_error.slice(0,80))})</span>`:''}`:e.status==='done'?'finished':`stopped${e.stop_reason?': '+esc(e.stop_reason):''}`}</div>${e.status==='active'&&can?`<button class="btn sm" data-act="nuStopLead" data-id="${e.id}">Stop</button>`:''}</div>`}).join('')}
    ${can&&!act&&startable.length?`<div class="row" style="margin-top:10px"><select class="input" id="nuPick" style="width:auto">${startable.map(q=>opt(q.id,q.name)).join('')}</select><button class="btn sm" data-act="nuStartLead">Start</button></div>`:''}</div>`;
}
/* what each button does */
const nuBack=async()=>{S.au.sv++;if(S.view==='automations'){await auLoad();auRender()}};
document.addEventListener('focusin',e=>{if(e.target.classList?.contains('muP'))S.nu.fld=e.target});
document.addEventListener('submit',e=>{if(e.target.id==='muForm')e.preventDefault()});   // its Save button does the saving, also for Enter
document.addEventListener('input',e=>{if(e.target.closest?.('#muForm')&&e.target.id!=='muTpl')nuMsgPrev()});
document.addEventListener('change',e=>{
  if(e.target.id==='muTpl'){const was=nuTpl(S.nu.ed.st);nuMsgRead();const st=S.nu.ed.st,t=nuTpl(st),ps=String(st.params||'').split('|').map(x=>x.trim()),D={Name:'{first_name}',Venue:'{address}',Dates:'{dates}',City:'{city}',Fee:'{fee}'};
    const old={};if(was)ps.forEach((x,k)=>{const n=slotName(was.body,k+1);if(k<(+was.params||0)&&!(n in old))old[n]=x});
    if(t)st.params=Array.from({length:+t.params||0},(_,k)=>{const n=slotName(t.body,k+1);return old[n]||D[n]||''}).join('|');delete st.header_url;
    const w=S.nu.ed.was;if(t&&w.template_id===t.id){st.params=w.params;if(w.header_url)st.header_url=w.header_url}   // the message this box had: with its own picture (Trichy's payment QR is not Chennai's) and words
    nuMsgDraw();setTimeout(()=>$('#muTpl')?.focus({preventScroll:true}),60);return}
  // another message picked for a call or a stage: show that one
  const s=e.target.closest?.('#auForm select[data-k^="autoMsg."]');if(!s)return;const cid=(s.dataset.k.match(/^autoMsg\.campStages\.([^.]+)\./)||[])[1],p=s.closest('.au-p1'),h=auPv(nuSeq(s.value),cid,!!p),d=(s.closest('.au-p')||s.closest('form')).querySelector('.au-pv');
  if(!d){if(h)(p||s).insertAdjacentHTML('afterend',h)}else if(!h)d.remove();else d.outerHTML=d.open?h.replace('<details','<details open'):h;
});
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act,id=t.dataset.id,v=t.dataset.v;
  if(!a.startsWith('nu'))return;
  try{switch(a){
    case'nuSel':S.nu.sel=id;auRender();break;
    case'nuMsg':{const f=$('#auForm');if(f&&[...f.querySelectorAll('select[data-k]')].some(x=>x.selectedOptions[0]&&!x.selectedOptions[0].defaultSelected)&&!confirm('Open the message without saving your choice?'))break;nuMsgOpen(id,+v||0);break}
    case'nuEnd':arm(t,async()=>{await R(sb.from('nurture_enrollments').update({status:'stopped',stop_reason:nuSeq(id)?.active?`Stopped by ${S.me.name}`:'Flow switched off'}).eq('sequence_id',id).eq('status','active'));closeModal();histUnmark('md');toast('Their messages are stopped');await nuBack()},'Click again to stop');break;
    case'nuAdd':nuMsgOpen(id,-1,+v||0);break;
    case'nuVar':{const x=S.nu.fld&&document.contains(S.nu.fld)?S.nu.fld:$('.muP');if(!x)break;const p=x.selectionStart??x.value.length,z=x.selectionEnd??p,w=`{${v}}`;x.value=x.value.slice(0,p)+w+x.value.slice(z);x.focus();x.selectionStart=x.selectionEnd=p+w.length;nuMsgPrev();break}
    case'nuMsgSave':await nuMsgSave();break;
    case'nuMsgDel':arm(t,()=>nuMsgSave(true),'Click again to remove');break;
    case'nuFlow':nuFlowModal(id?nuSeq(id):null,v==='single');break;
    case'nuFlowSave':t.disabled=true;try{await nuFlowSave()}finally{t.disabled=false}break;
    case'nuMore':nuMoreModal(id);break;
    case'nuHours':nuHoursModal();break;
    case'nuDel':{if(!S.au.ov?.countdown)return toast('Dialpro could not read where this is used. Open the page again, then try once more.');const u=nuUses(id);if(u.length)return toast(`Still in use: ${u.map(x=>x.w+(x.t?` (${x.t})`:'')).join(', ')}. ${u.some(x=>x.sys)?'Switch it off instead.':'Choose another message there first.'}`);
      const n=+S.au.ov?.flows?.[id]?.active||0;arm(t,async()=>{await R(sb.from('nurture_sequences').delete().eq('id',id));closeModal();histUnmark('md');toast('Deleted');if(S.nu.sel===id)S.nu.sel='';await nuBack()},n?`${n} people are in it. Delete?`:'Click again to delete');break}
    case'nuExisting':nuExModal(id);break;
    case'nuExGo':{const d=Math.max(1,Math.round(+$('#nuDays').value||30)),win=$('#md .modal');t.disabled=true;try{const n=await rpc('nurture_enroll_existing',{p_seq:id,p_days:d});auShut(win);toast(n?`${n} leads added to “${nuLabel(nuSeq(id))}”`:'No new leads to add: they are all in it already, or none match.');await nuBack()}finally{t.disabled=false}break}
    case'nuContacts':nuContactsModal(id);break;
    case'nuCBPrev':case'nuCBGo':{const f=nuCBRead();if(!f)break;t.disabled=true;try{
      if(a==='nuCBPrev'){const n=await rpc('contact_batch_preview',{p_seq:f.seq,p_campaign:f.camp,p_language:f.lang,p_city:f.city,p_tag:f.tag});const tot=f.limit?Math.min(n,f.limit):n;
        $('#cbMsg').innerHTML=n?`<b>${n}</b> contact-list numbers match.${f.limit&&n>f.limit?` The first ${f.limit} will be sent.`:''} At ${f.per} a day this takes <b>${Math.ceil(tot/f.per)} day${Math.ceil(tot/f.per)>1?'s':''}</b>.`:'No contact-list numbers match (numbers already in a running flow, or that already got this one, are left out).';$('#cbGo').disabled=!n}
      else{const r=await rpc('contact_batch_send',{p_seq:f.seq,p_campaign:f.camp,p_language:f.lang,p_city:f.city,p_tag:f.tag,p_per_day:f.per,p_limit:f.limit});closeModal();histUnmark('md');toast(`${r.added} numbers queued: ${r.per_day} a day for ${r.days} day${r.days>1?'s':''}`);await nuBack()}
    }catch(e){fail(/contact_batch/.test(e.message)?{message:'Run supabase/sales-tools.sql in Supabase first.'}:e)}finally{t.disabled=false}break}
    case'nuCBCancel':arm(t,async()=>{const n=await rpc('contact_batch_cancel',{p_seq:id});toast(`${n} waiting numbers removed`);await nuBack()},'Click again to cancel');break;
    case'nuRun':{t.disabled=true;const m=$('#nuMsg');if(m)m.textContent='Sending…';try{const r=await waFn({action:'nurture_run'})||{};toast(r.skipped||`${(r.sent||0)+(r.posters||0)} sent, ${r.failed||0} failed, ${Math.max(0,(r.stopped||0)-(r.posters||0))} stopped, ${r.done||0} finished`)}finally{t.disabled=false}await nuBack();break}
    case'nuStopLead':await R(sb.from('nurture_enrollments').update({status:'stopped',stop_reason:`Stopped by ${S.me.name}`}).eq('id',id));toast('Stopped');if(S.lead)nuLeadBox(S.lead);break;
    case'nuStartLead':{const q=S.nu.seqs.find(x=>x.id===$('#nuPick').value);if(!q||!S.lead)break;const first=+(q.steps?.[0]?.day||0);
      await R(sb.from('nurture_enrollments').upsert({sequence_id:q.id,lead_id:S.lead.id,step:0,status:'active',stop_reason:null,attempts:0,last_error:null,last_sent_at:null,enrolled_at:iso(now()),next_at:iso(now()+first*DAY)},{onConflict:'sequence_id,lead_id'}));toast('Sequence started');nuLeadBox(S.lead);break}
  }}catch(err){fail(err)}
});

/* ---------------- events ---------------- */
document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act,id=t.dataset.id,v=t.dataset.v;
  if(!a.startsWith('wa'))return;
  try{switch(a){
    case'waOpen':S.wa.lead=id;$('#waWrap')?.classList.add('wa-open');$$('.wa-conv').forEach(x=>x.classList.toggle('on',x.dataset.id===id));$('#waThread').innerHTML=loadingHTML;await waThread(S.rv);break;
    case'waBack':S.wa.lead=null;$('#waWrap')?.classList.remove('wa-open');break;
    case'waShow':S.wa.f.unread=t.dataset.v==='unread';$$('.wa-seg [data-act=waShow]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.v==='unread')===S.wa.f.unread));V.wa.load();break;
    case'waSend':await waSendText(t);break;
    case'waAttach':await waAttachModal();break;
    case'waReport':await waReportModal(id);break;
    case'waSaved':{const l=S.wa.threadLead,list=(S.cfg.templates||[]).filter(x=>x.channel!=='sms'&&(x.body||'').trim()&&tplFits(x,l));
      modal(`<h2>Saved replies</h2><p class="small muted">Tap one to put it in the message box. You can change it before sending.</p>
        ${list.length>5?`<input class="input" id="svQ" type="search" placeholder="Search" style="margin-top:8px" aria-label="Search saved replies">`:''}
        <div class="list" style="margin-top:10px">${list.map((x,i)=>`<button class="li sv-item" data-act="waSavedPick" data-v="${(S.cfg.templates||[]).indexOf(x)}" style="flex-direction:column;align-items:stretch;text-align:left;cursor:pointer;width:100%"><b>${esc(x.name)}</b><span class="small muted" style="white-space:pre-wrap">${esc(fillTpl(x.body,l).slice(0,220))}</span></button>`).join('')||'<p class="muted small">No saved replies yet.</p>'}</div>
        ${isAdmin()?'<p class="small muted" style="margin-top:10px">Add or change them in Settings → WhatsApp & messages → Saved replies.</p>':''}`);
      const q=$('#svQ');if(q)q.oninput=()=>{const w=q.value.toLowerCase();$$('.sv-item').forEach(b=>b.style.display=b.textContent.toLowerCase().includes(w)?'':'none')};break}
    case'waSavedPick':{const x=(S.cfg.templates||[])[+v];if(!x)break;closeModal();const ta=$('#waText');if(!ta)break;ta.value=fillTpl(x.body,S.wa.threadLead);ta.focus();ta.dispatchEvent(new Event('input',{bubbles:true}));break}
    case'waLibDel':arm(t,async()=>{const {error}=await sb.storage.from('wa-media').remove([v]);if(error)throw error;toast('File deleted');waLibLoad()});break;
    case'waAttSend':{const r=document.querySelector('input[name=waAtt]:checked');if(!r){toast('Pick a file or upload one.');break}
      t.disabled=true;try{await waFn({action:'send',lead_id:S.wa.lead,account_id:$('#waAcc')?.value||S.wa.sendAcc,text:$('#waCap').value.trim(),media:{url:r.value,name:r.dataset.n,type:fileKind(r.value.split('?')[0])}});closeModal();toast('File sent');await waThread(S.rv,true);S.wa.skipThread=true;V.wa.load()}catch(e){fail(e)}finally{t.disabled=false}break}
    case'waTpl':await waTemplateModal();break;
    case'waTplSend':await waTemplateSend(t);break;
    case'waConnect':S.wa.newProv=S.wa.newProv||'meta';waConnectModal(id);break;
    case'waProv':S.wa.newProv=v;waConnectModal();break;
    case'waSaveAcc':await waSaveAccount(t);break;
    case'waHook':waHookModal(id);break;
    case'waTest':{t.disabled=true;const r=await waFn({action:'test_account',account_id:id});toast(r.message);t.disabled=false;waSettings();break}
    case'waTpls':waTemplatesModal(id);break;
    case'waSync':{t.disabled=true;t.textContent='Syncing…';const r=await waFn({action:'sync_templates',account_id:id});await loadWa();toast(`${r.count} templates synced`);waTemplatesModal(id);waSettings();break}
    case'waTplAdd':{const name=$('#ntName').value.trim(),body=$('#ntBody').value.trim();if(!name||!body)return toast('Add a name and the message');let n=0;for(const m of body.matchAll(/\{\{(\d+)\}\}/g))n=Math.max(n,+m[1]);
      const htype=$('#ntHType').value,hurl=$('#ntHUrl').value.trim();if(htype&&!/^https:\/\//i.test(hurl))return toast('Add a public https link to the header file');
      await R(sb.from('wa_templates').insert({account_id:id,name,language:$('#ntLang').value.trim()||'en',body,params:n,status:'APPROVED',...(htype?{header_type:htype,header_url:hurl}:{})}));await loadWa();waTemplatesModal(id);break}
    case'waTplNew':waTplBuilder(id);break;
    case'waTplCopy':{const x=S.wa.templates.find(q=>q.id===id);if(!x)break;
      waTplBuilder(v,{name:x.name.replace(/_v\d+$/,'')+'_v2',language:x.language,category:x.category,body:x.body,header:x.header_type?{type:x.header_type,url:x.header_url}:undefined});break}
    case'waTplInfo':{t.disabled=true;const r=await waFn({action:'template_info',template_id:id});await loadWa();waTemplatesModal(v);
      toast(r.next||(r.reason?`Meta: ${String(r.status).toLowerCase()}. Reason: ${r.reason.replace(/_/g,' ').toLowerCase()}`:`Meta: ${String(r.status).toLowerCase()}`));break}
    case'waTplDelMeta':arm(t,async()=>{await waFn({action:'delete_template',template_id:id});await loadWa();waTemplatesModal(v);toast('Deleted at Meta. The same name can be used again after 30 days.')},'Delete at Meta?');break;
    case'waTbVar':{const ta=$('#tbBody'),n=tbVars(ta.value)+1,p=ta.selectionStart??ta.value.length;ta.value=ta.value.slice(0,p)+`{{${n}}}`+ta.value.slice(ta.selectionEnd??p);ta.focus();tbDraw();break}
    case'waTbBtn':{tbRead();const bs=S.wa.tb.buttons;
      const shopB=x=>x==='CATALOG'||x==='MPM';
      if(shopB(v)&&bs.length)return toast('A catalogue button must be the only button. Remove the other buttons first.');if(bs.some(b=>shopB(b.type)))return toast('A catalogue button must be the only button.');
      if(shopB(v)){$('#tbCat').value='MARKETING';$('#tbHType').value=v==='MPM'?'text':'none'}
      if(bs.length>=10)return toast('At most 10 buttons.');if(v==='URL'&&bs.filter(b=>b.type==='URL').length>=2)return toast('At most 2 website buttons.');if(v==='PHONE_NUMBER'&&bs.some(b=>b.type==='PHONE_NUMBER'))return toast('Only one call button.');
      bs.push({type:v,text:''});bs.sort((x,y)=>(x.type==='QUICK_REPLY'?0:1)-(y.type==='QUICK_REPLY'?0:1));tbDraw();break}
    case'waTbBtnDel':tbRead();S.wa.tb.buttons.splice(+v,1);tbDraw();break;
    case'waTbSend':await tbSend(t);break;
    case'waKuOpen':kumudModal();break;
    case'waKuEdit':kumudModal(true);break;
    case'waKuSave':{const m=$('#kuMsg');m.textContent='';t.disabled=true;t.textContent='Checking with Meta…';
      try{const r=await waFn({action:'kumud_save',phone:$('#kuPhone').value.trim(),token:$('#kuTok').value.trim()||undefined,waba_id:$('#kuWaba').value.trim()});toast(r.note||'Saved');kumudModal()}
      catch(e){m.textContent=e.message;t.disabled=false;t.textContent='Save and check'}break}
    case'waKuNew':waTplBuilder('kumud');break;
    case'waKuCopy':{const x=S.ku?.list?.[+v];if(!x)break;const ht=['image','video','document','text'].includes(x.header_type)?x.header_type:'none';
      waTplBuilder('kumud',{name:x.name.replace(/_v\d+$/,'')+'_v2',language:x.language,category:x.category,body:x.body,footer:x.footer,header:ht==='none'?undefined:{type:ht,text:x.header_text,url:''},
        buttons:(x.buttons||[]).filter(b=>['QUICK_REPLY','URL','PHONE_NUMBER','CATALOG','MPM'].includes(b.type)).map(b=>({type:b.type,text:b.text,...(b.type==='URL'?{url:b.url}:b.type==='PHONE_NUMBER'?{phone:b.phone}:{})}))});break}
    case'waKuDel':{const x=S.ku?.list?.[+v];if(!x)break;arm(t,async()=>{await waFn({action:'kumud_delete',name:x.name,id:x.id});toast('Deleted at Meta. The same name can be used again after 30 days.');kumudModal()},'Delete at Meta?');break}
    case'waTplDel':arm(t,async()=>{await R(sb.from('wa_templates').delete().eq('id',id));await loadWa();waTemplatesModal(v)},'Delete?');break;
    case'waAccDel':arm(t,async()=>{await waFn({action:'delete_account',id});await loadWa();toast('Removed');waSettings()},'Click again to remove');break;
    case'waQr':await waQrModal();break;
    case'waQrLogout':{await waFn({action:'qr_logout',account_id:id});await loadWa();toast('Disconnected');waSettings();break}
    case'waGwSave':{t.disabled=true;await waFn({action:'set_gateway',url:$('#gwUrl').value.trim(),api_key:$('#gwKey').value.trim()});toast('Gateway saved');waSettings();break}
  }}catch(err){fail(err);t.disabled=false}
});
document.addEventListener('input',e=>{if(e.target.id==='waQ'){S.wa.f.q=e.target.value;clearTimeout(S.wa.qT);S.wa.qT=setTimeout(()=>V.wa.load().catch(fail),350)}});
document.addEventListener('change',e=>{if(e.target.id==='waAgent'){S.wa.f.agent=e.target.value;V.wa.load().catch(fail)}if(e.target.id==='waAcc'){S.wa.sendAcc=e.target.value;waThread(S.rv,true).catch(fail)}if(e.target.id==='waAccF'){S.wa.f.acc=e.target.value;V.wa.load().catch(fail)}});
document.addEventListener('keydown',e=>{if(e.target.id==='waText'&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();const b=$('[data-act="waSend"]');if(b&&!b.disabled)waSendText(b)}});


/* =================================================================== */
/* Lead sources (Facebook pages, Google Ads, websites) + assignment      */
/* =================================================================== */
S.ls={sources:[],fb:null,base:''};S.lsNames=[];
/* A call recording: today's are still in Supabase, all others were moved to the owner's Dropbox at night (function "recordings") */
async function recUrl(path){
  const s=await sb.storage.from('recordings').createSignedUrl(path,3600);if(s.data?.signedUrl)return s.data.signedUrl;
  const{data,error}=await sb.functions.invoke('recordings',{body:{action:'play',path}});
  if(error){let m=error.message;try{const j=await error.context.json();if(j&&j.error)m=j.error}catch(_){}throw new Error(m)}
  if(!data?.url)throw new Error(data?.error||'This recording could not be opened.');return data.url}
async function lsFn(body){const{data,error}=await sb.functions.invoke('leadsources',{body});if(error){let m=error.message;try{const j=await error.context.json();if(j&&j.error)m=j.error}catch(_){}throw new Error(m)}if(data&&data.error)throw new Error(data.error);return data}
async function loadSourceNames(){if(!isMgr())return;try{const{data}=await R(sb.from('lead_sources').select('id,name,kind').order('created_at'));S.lsNames=data.map(x=>x.name)}catch(e){S.lsNames=[]}}
const ruleWt=(r,id)=>{const w=parseInt((r.weights||{})[id],10);return w>1?Math.min(w,9):1};
function assignmentCard(d){
  const a=d.assignment;const srcNames=[...new Set([...(d.sources||[]),...S.lsNames])];
  const on=a.enabled, np=(a.paused||[]).length;
  return `<div class="card ls-sec" id="sec-assign" style="--c:var(--accent)">${lsHead('route','Lead assignment',`${on?'On':'Off'} · ${a.rules.length} rule${a.rules.length===1?'':'s'}${np?` · ${np} paused`:''}`,on?'ok':'off')}<p class="small muted">New leads without an owner (from Facebook, Google Ads, website forms, imports) are given to someone automatically. Rules are checked from top to bottom. The first rule that matches, and has someone available, wins. People in a rule take turns; someone with a bigger share gets more turns.</p>
  <label class="row" style="margin-bottom:10px"><input type="checkbox" data-sp="assignment.enabled" ${a.enabled?'checked':''}> <b>Assign new leads automatically</b></label>
  ${a.rules.map((r,i)=>`<div class="rule-box"><div class="row small muted" style="margin-bottom:6px"><b style="color:var(--fg)">Rule ${i+1}</b><span class="spacer"></span><button class="btn sm ghost" data-act="ruleUp" data-v="${i}" aria-label="Move up" ${i?'':'disabled'}>↑</button><button class="btn sm ghost" data-act="ruleDel" data-v="${i}" aria-label="Remove rule">${ic('x')}</button></div>
    <div class="grid3"><label class="field"><span>When language is</span><select class="input" data-sp="assignment.rules.${i}.language">${opt('','Any language',r.language)}${(d.languages||[]).map(x=>opt(x,x,r.language)).join('')}</select></label>
    <label class="field"><span>and source is</span><select class="input" data-sp="assignment.rules.${i}.source">${opt('','Any source',r.source)}${srcNames.map(x=>opt(x,x,r.source)).join('')}</select></label>
    <label class="field"><span>and campaign is</span><select class="input" data-sp="assignment.rules.${i}.campaign">${opt('','Any campaign',r.campaign)}${S.campaigns.map(c=>opt(c.id,c.name,r.campaign)).join('')}</select></label></div>
    <label class="field" style="margin-top:8px"><span>Give the lead to</span><select class="input" data-sp="assignment.rules.${i}.mode">${opt('speakers',"Telecallers who speak the lead's language",r.mode||'speakers')}${opt('people','These people',r.mode)}</select></label>
    ${r.mode==='people'?`<div class="row" style="margin-top:8px">${agents().map(m=>`<label class="row small" style="gap:4px"><input type="checkbox" class="ruleAg" data-i="${i}" value="${m.id}" ${(r.agents||[]).includes(m.id)?'checked':''}>${esc(m.name)}${(m.languages||[]).length?` <span class="muted">(${esc(m.languages.join(', '))})</span>`:''}</label>`).join('')}</div>
    <div style="margin-top:10px"><b class="small">Share of leads</b> <span class="small muted">(2× gets two leads for every one lead of someone on 1×)</span>
    <div class="row" style="margin-top:6px">${agents().map(m=>{const w=ruleWt(r,m.id);return `<label class="row small" style="gap:4px" ${(r.agents||[]).includes(m.id)?'':'hidden'}>${esc(m.name)} <select class="input ruleWt" data-i="${i}" data-id="${m.id}" style="width:auto;padding:3px 6px" aria-label="Share for ${esc(m.name)}">${[...new Set([1,2,3,4,5,w])].sort((a,b)=>a-b).map(n=>`<option value="${n}" ${w===n?'selected':''}>${n}×</option>`).join('')}</select></label>`}).join('')}</div></div>
    <div style="margin-top:10px"><b class="small">Backup people</b> <span class="small muted">(get these leads only when everyone above is paused or has reached the limit)</span>
    <div class="row" style="margin-top:6px">${agents().map(m=>`<label class="row small" style="gap:4px" ${(r.agents||[]).includes(m.id)?'hidden':''}><input type="checkbox" class="ruleBk" data-i="${i}" value="${m.id}" ${(r.backup||[]).includes(m.id)?'checked':''}>${esc(m.name)}${(m.languages||[]).length?` <span class="muted">(${esc(m.languages.join(', '))})</span>`:''}</label>`).join('')}</div></div>
    <label class="field" style="margin-top:8px;max-width:360px"><span>Limit: untouched new leads per person</span><input class="input" type="number" min="1" max="999" inputmode="numeric" data-sp="assignment.rules.${i}.cap" value="${esc(String(r.cap??''))}" placeholder="No limit"></label>
    <p class="small muted" style="margin:4px 0 0">Someone with this many new leads still in “New”, with no call or result logged (last 14 days), is skipped until they catch up${(r.backup||[]).length?'. When everyone above is at the limit, the backup people take turns':''}.</p>`:`<p class="small muted" style="margin:6px 0 0">Speakers: ${esc(agents().filter(m=>m.role==='telecaller'&&(!r.language||(m.languages||[]).includes(r.language))).map(m=>m.name+((m.languages||[]).length?` (${m.languages.join(', ')})`:' (no languages set)')).join(' · ')||'no telecallers yet')}</p>`}
  </div>`).join('')}
  <div class="row" style="margin-top:10px"><button class="btn sm" data-act="ruleAdd">${ic('plus')}Add rule</button><span class="spacer"></span>
  <label class="field" style="min-width:240px"><span>If no rule matches</span><select class="input" data-sp="assignment.fallback">${opt('all','Share among all telecallers',a.fallback)}${opt('none','Leave unassigned for a manager',a.fallback)}</select></label></div>
  ${(a.fallback||'all')==='all'?`<div style="margin-top:8px"><b class="small">Leave out of this sharing</b> <span class="small muted">(e.g. someone who takes one language only; this also covers WhatsApp leads whose program isn't known yet)</span>
  <div class="row" style="margin-top:6px">${agents().filter(m=>m.role==='telecaller').map(m=>`<label class="row small" style="gap:4px"><input type="checkbox" class="fbSkip" value="${m.id}" ${(a.fallbackSkip||[]).includes(m.id)?'checked':''}>${esc(m.name)}</label>`).join('')}</div></div>`:''}
  <div style="margin-top:12px"><b class="small">Pause new leads for</b> <span class="small muted">(e.g. on leave or phone not working; they keep their current leads and can still log in)</span>
  <div class="row" style="margin-top:6px">${agents().filter(m=>m.role==='telecaller'||(a.rules||[]).some(r=>(r.agents||[]).includes(m.id)||(r.backup||[]).includes(m.id))).map(m=>`<label class="row small" style="gap:4px"><input type="checkbox" class="asPause" value="${m.id}" ${(a.paused||[]).includes(m.id)?'checked':''}>${esc(m.name)}</label>`).join('')}</div></div>
  <div style="margin-top:12px"><b class="small">Never give these leads</b> <span class="small muted">(a lead counts when its program's language or its own language matches; automatic assignment skips the person, and moving such a lead to them is refused)</span>
  <div class="row" style="margin-top:6px;gap:6px;flex-wrap:wrap">${Object.entries(a.noLang||{}).flatMap(([id,ls])=>(Array.isArray(ls)?ls:[]).map(l=>{const m=agents().find(x=>x.id===id);return `<span class="pill" style="gap:6px">${esc(m?m.name:'Former member')} · ${esc(l)} leads<button class="btn sm ghost" data-act="nlDel" data-v="${esc(id)}|${esc(l)}" aria-label="Remove: ${esc(m?m.name:'')} ${esc(l)}" style="padding:0 4px;min-height:0">${ic('x')}</button></span>`})).join('')||'<span class="small muted">No one is blocked from any language.</span>'}</div>
  <div class="row" style="margin-top:6px;gap:6px"><select class="input" id="nlWho" style="width:auto" aria-label="Person">${agents().map(m=>opt(m.id,m.name,'')).join('')}</select><select class="input" id="nlLang" style="width:auto" aria-label="Language">${(d.languages||[]).map(x=>opt(x,x+' leads','')).join('')}</select><button class="btn sm" data-act="nlAdd">${ic('plus')}Block</button></div></div>
  <p class="small muted">Set each telecaller's languages in Team → Edit. Leads get their language from the form's language question, the source's or campaign's default language, the import file, or by hand.</p></div>`;
}
/* Settings → Lead sources: each kind of source is its own coloured section, with a jump bar to reach it */
const LS_SECS=[['sec-assign','Lead assignment','route','var(--accent)'],['sec-fb','Facebook & Instagram','fb','#1877f2'],['sec-google','Google Ads','gads','#1e8e3e'],['sec-web','Website & others','globe','var(--s6)'],['sec-track','Conversion tracking','target','var(--s5)']];
function lsJump(){return `<nav class="ls-jump" aria-label="Lead source sections">${LS_SECS.map(([id,t,i,c])=>`<button class="ls-chip" style="--c:${c}" data-act="lsJump" data-v="${id}">${ic(i)}${esc(t)}</button>`).join('')}</nav>`}
function lsHead(icon,title,summary,state){
  const st={ok:['Working','var(--call)'],warn:['Check','var(--warn)'],off:['Off','var(--muted)'],none:['Not set up','var(--muted)']}[state]||null;
  return `<div class="ls-head"><span class="ls-ico">${ic(icon)}</span><div class="grow"><h2>${esc(title)}</h2>${summary?`<div class="small muted">${summary}</div>`:''}</div>${st?`<span class="pill" style="color:${st[1]}"><span class="dot"></span><span style="color:var(--fg)">${st[0]}</span></span>`:''}</div>`;
}
function lsSum(list){
  if(!list.length)return {txt:'Nothing connected yet',state:'none'};
  const leads=list.reduce((a,s)=>a+(s.lead_count||0),0), bad=list.filter(s=>s.active&&s.last_error).length, off=list.filter(s=>!s.active).length;
  const last=list.map(s=>s.last_lead_at).filter(Boolean).sort().pop();
  return {txt:`${list.length} connected · ${leads.toLocaleString('en-IN')} leads${last?' · last '+rel(last):''}${off?` · ${off} paused`:''}`,state:bad?'warn':off===list.length?'off':'ok'};
}
const lsPill=s=>`<span class="pill" style="color:${s.active?(s.last_error?'var(--warn)':'var(--call)'):'var(--muted)'}"><span class="dot"></span><span style="color:var(--fg)">${s.active?(s.last_error?'Check':'Receiving'):'Paused'}</span></span>`;
function lsRow(s){
  const c=s.config||{};
  return `<div class="src-row${s.active?'':' paused'}"><div class="row"><b class="src-name">${esc(s.name)}</b>${lsPill(s)}<span class="spacer"></span><span class="src-count"><b>${(s.lead_count||0).toLocaleString('en-IN')}</b> leads${s.last_lead_at?`<span class="muted"> · last ${rel(s.last_lead_at)}</span>`:''}</span></div>
    ${s.last_error?`<div class="small prio-hot">Last problem: ${esc(s.last_error)}</div>`:''}
    <div class="row" style="margin-top:6px"><label class="field" style="flex:1 1 150px"><span>Default language</span><select class="input lsLang" data-id="${s.id}">${langOpts(c.default_language||'','From the form / none')}</select></label>
    <label class="field" style="flex:1 1 150px"><span>Add to campaign</span><select class="input lsCamp" data-id="${s.id}">${campOpts(c.campaign_id||'','No campaign')}</select></label></div>
    <div class="row" style="margin-top:6px">${s.kind==='facebook'?`<button class="btn sm" data-act="lsForms" data-id="${s.id}">Forms</button><button class="btn sm" data-act="lsFetch" data-id="${s.id}">Fetch last 7 days</button>`:`<button class="btn sm" data-act="lsHook" data-id="${s.id}">Connection details</button>`}
    <button class="btn sm" data-act="lsTest" data-id="${s.id}">Send test lead</button><button class="btn sm ghost" data-act="lsToggle" data-id="${s.id}">${s.active?'Pause':'Resume'}</button><button class="btn sm danger" data-act="lsDel" data-id="${s.id}">Remove</button></div></div>`;
}
async function lsSettings(){
  const box=$('#lsSet');if(!box)return;
  let st;
  try{st=await lsFn({action:'status'});const{data}=await R(sb.from('lead_sources').select('*').order('created_at'));S.ls.sources=data;S.lsNames=data.map(x=>x.name)}
  catch(e){if($('#lsSet'))box.innerHTML=`<div class="card"><h2>Lead sources</h2><p class="muted">Lead sources are not installed yet. Run <b>supabase/leadsources.sql</b> and add the <b>leadsources</b> and <b>leads-webhook</b> functions (setup guide, Step 9).</p><p class="small muted">${esc(e.message)}</p></div>`;return}
  S.ls.fb=st.facebook;S.ls.base=st.webhook_base;if(!$('#lsSet'))return;
  const by=k=>S.ls.sources.filter(s=>s.kind===k);const fb=S.ls.fb;
  const sf=lsSum(by('facebook')),sg=lsSum(by('google')),sw=lsSum(by('webhook'));
  box.innerHTML=`<p class="small muted ls-note">New leads arrive within seconds, get their language, and are assigned by the rules above. A number already in Dialbook is not duplicated: the existing lead is marked for a call today.</p>
  <div class="card ls-sec" id="sec-fb" style="--c:#1877f2">${lsHead('fb','Facebook & Instagram lead ads',sf.txt,fb.configured?sf.state:'none')}
    ${fb.configured?`<p class="small">Connected as <b>${esc(fb.account||'your Facebook account')}</b>. <button class="btn sm" data-act="fbSetup">Facebook settings</button> <button class="btn sm primary" data-act="fbPages">${ic('plus')}Add Pages</button></p>`
      :`<p class="small muted">Connect any number of Facebook Pages. Leads from their Facebook and Instagram lead forms come in automatically.</p><button class="btn primary sm" data-act="fbSetup">Set up Facebook</button>`}
    <div class="src-list">${by('facebook').map(lsRow).join('')||(fb.configured?'<p class="small muted">No Pages added yet.</p>':'')}</div></div>
  <div class="card ls-sec" id="sec-google" style="--c:#1e8e3e">${lsHead('gads','Google Ads lead forms',sg.txt,sg.state)}
    <p class="small muted">Leads from the lead form inside your Google ads. (The Google Ads enquiry page on your website also saves its leads as GOOGLE ADS.)</p>
    <div class="src-list">${by('google').map(lsRow).join('')}</div>
    <button class="btn sm" data-act="lsAdd" data-v="google">${ic('plus')}Add a Google Ads lead form</button></div>
  <div class="card ls-sec" id="sec-web" style="--c:var(--s6)">${lsHead('globe','Website, ChatGPT ad page and other tools',sw.txt,sw.state)}
    <p class="small muted">Website forms, enquiry pages, IndiaMART, JustDial, Zapier and others, each with its own address and key.</p>
    <div class="src-list">${by('webhook').map(lsRow).join('')}</div>
    <button class="btn sm" data-act="lsAdd" data-v="webhook">${ic('plus')}Add a website or other source</button></div>
  <div class="card ls-sec" id="sec-track" style="--c:var(--s5)">${lsHead('target','Conversion tracking','What Dialbook reports back to the ad platforms. Only IDs and stages are sent, never names or numbers.')}
    <div class="ct-grid"><div class="ct-tile" id="capiSt"><b>Meta – lead forms</b><div class="small muted">Loading…</div></div><div class="ct-tile" id="capiWa"><b>Meta – WhatsApp ad chats</b><div class="small muted">Loading…</div></div><div class="ct-tile" id="oaiSt"><b>ChatGPT Ads</b><div class="small muted">Loading…</div></div></div></div>`;
  capiStatus();oaiStatus();
}
/* ChatGPT Ads Conversions API (supabase/openai-capi.sql): lead_created events for new CHATGPT leads */
async function oaiStatus(){
  const box=$('#oaiSt');if(!box)return;
  let st;try{const{data,error}=await sb.rpc('openai_capi_status');if(error)throw error;st=data}catch(e){return}
  if(!st)return;const c=st.counts||{};
  const on=st.pixel_set&&st.key_set;
  box.innerHTML=ctTile('ChatGPT Ads',on?(c.error?'warn':'ok'):'none',on?`New CHATGPT enquiries → <span class="mono">lead_created</span>${st.validate_only?' (test mode)':''}`:`Waiting for the ${!st.key_set?'API key':''}${!st.key_set&&!st.pixel_set?' and ':''}${!st.pixel_set?'Pixel ID':''} in Supabase`,
    [['Sent',c.sent||0],['Waiting',(c.queued||0)+(c.sending||0)]],st.last_ok,c.error?`${c.error} not accepted${st.last_error?': '+st.last_error:''}`:'');
}
function ctTile(title,state,sub,stats,last,err){
  const st={ok:['On','var(--call)'],warn:['Check','var(--warn)'],off:['Off','var(--muted)'],none:['Not set up','var(--muted)']}[state];
  return `<div class="row"><b>${esc(title)}</b><span class="spacer"></span><span class="pill" style="color:${st[1]}"><span class="dot"></span><span style="color:var(--fg)">${st[0]}</span></span></div>
    <div class="small muted">${sub}</div><div class="ct-stats">${stats.map(([k,v])=>`<span><b>${(+v||0).toLocaleString('en-IN')}</b>${esc(k)}</span>`).join('')}</div>
    ${last?`<div class="small muted">Last sent ${esc(fmtD(last))}</div>`:''}${err?`<div class="small prio-hot">${esc(err)}</div>`:''}`;
}
/* Meta conversion tracking (supabase/meta-capi.sql): what Dialbook has reported back to Meta about Facebook / Instagram leads */
async function capiStatus(){
  const box=$('#capiSt');if(!box)return;
  let st;try{const{data,error}=await sb.rpc('meta_capi_status');if(error)throw error;st=data}catch(e){return}
  if(!st)return;
  const n=(ev,stt='sent')=>st.counts?.[ev+':'+stt]||0, errOf=w=>Object.entries(st.counts||{}).filter(([k])=>k.endsWith(':error')&&k.startsWith('WA ')===w).reduce((a,[,v])=>a+v,0);
  const on=!!(st.dataset_id&&st.enabled), ef=errOf(false), ew=errOf(true);
  box.innerHTML=ctTile('Meta – lead forms',on?(ef?'warn':'ok'):'off',on?`Dataset ${esc(st.dataset_id)} · Meta's lead ID + stage`:'Off',
    [['LeadSubmitted',n('LeadSubmitted')],['Contacted',n('Contacted')],['Unreachable',n('Unreachable')],['QualifiedLead',n('QualifiedLead')],['RegistrationPaid',n('RegistrationPaid')],['Lost',n('Lost')],['WrongNumber',n('WrongNumber')]],st.last_ok,ef?`${ef} not accepted${st.last_error?': '+st.last_error:''}`:'');
  const wb=$('#capiWa');
  if(wb){const waiting=['LeadSubmitted','QualifiedLead','Purchase'].reduce((a,e)=>a+n('WA '+e,'queued')+n('WA '+e,'sending'),0);
    wb.innerHTML=ctTile('Meta – WhatsApp ad chats',st.waba_set&&on?(ew?'warn':'ok'):'none',st.waba_set?`${st.wa_clicks||0} chats with Meta's click ID`:'Waiting for the WhatsApp account to be connected',
      [['LeadSubmitted',n('WA LeadSubmitted')],['QualifiedLead',n('WA QualifiedLead')],['Purchase',n('WA Purchase')],['Waiting',waiting]],null,ew?`${ew} not accepted`:'')}
}
function fbSetupModal(){
  const fb=S.ls.fb||{};
  modal(`<h2>Set up Facebook lead ads</h2><ol class="small" style="padding-left:18px;line-height:1.6"><li>In <b>developers.facebook.com</b>, open (or create) a <b>Business</b> app. Copy <b>App secret</b> from App settings → Basic.</li><li>In Business settings → System users, create an admin system user, give it your Pages and ad account, and generate a token for the app with: <span class="mono">leads_retrieval, pages_manage_metadata, pages_show_list, pages_read_engagement, pages_manage_ads, ads_management, business_management</span>.</li><li>Paste both below and save.</li></ol>
  <div class="grid2" style="margin-top:10px"><label class="field"><span>App secret</span><input class="input" id="fbSecret" type="password" autocomplete="new-password" placeholder="${fb.has_secret?'Saved. Leave empty to keep':''}"></label><label class="field"><span>Access token</span><input class="input" id="fbToken" type="password" placeholder="${fb.has_token?'Saved. Leave empty to keep':'EAAG…'}"></label>
  <label class="field"><span>Graph API version</span><input class="input mono" id="fbVer" value="${esc(fb.api_version||'v23.0')}"></label></div>
  <p id="fbMsg" class="small prio-hot"></p><div class="row"><button class="btn primary" data-act="fbSave">Save</button><button class="btn" data-act="closeMd">Cancel</button></div>
  ${fb.verify_token?fbHookHtml():''}`);
}
function fbHookHtml(){const fb=S.ls.fb;return `<div class="card" style="margin-top:14px"><b>Last step, once:</b> in your app → <b>Webhooks</b> → choose <b>Page</b> → Subscribe to this object, paste these two values, verify, then subscribe to the <b>leadgen</b> field. Also open Meta Business Suite → Settings → Integrations → <b>Leads access</b> and allow this app for your Pages.
  <label class="field" style="margin-top:10px"><span>Callback URL</span><div class="code-box">${esc(fb.webhook_url)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(fb.webhook_url)}" style="margin-top:4px">${ic('copy')}Copy</button>
  <label class="field" style="margin-top:10px"><span>Verify token</span><div class="code-box">${esc(fb.verify_token)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(fb.verify_token)}" style="margin-top:4px">${ic('copy')}Copy</button></div>`}
async function fbPagesModal(){
  modal(`<h2>Add Facebook Pages</h2><div id="fbPg">${loadingHTML}</div>`);
  try{const r=await lsFn({action:'fb_pages'});const box=$('#fbPg');if(!box)return;
    box.innerHTML=r.pages.length?`<p class="small muted">Pick the Pages whose lead forms should come into the CRM.</p><div class="list" style="margin-top:8px">${r.pages.map(p=>`<label class="li"><input type="checkbox" class="fbPick" value="${esc(p.id)}" ${p.connected?'checked disabled':''}><span class="grow"><b>${esc(p.name)}</b><div class="small muted">${esc(p.category||'')}${p.connected?' · already added':''}${p.can_advertise?'':' · this token cannot advertise on this Page'}</div></span></label>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="fbConnect">Add selected Pages</button><button class="btn" data-act="closeMd">Cancel</button></div><div id="fbRes" class="small" style="margin-top:8px"></div>`
      :'<p class="muted">This token cannot see any Pages. Give the system user access to your Pages in Business settings, then try again.</p>';
  }catch(e){const box=$('#fbPg');if(box)box.innerHTML=`<p class="prio-hot">${esc(e.message)}</p>`}
}
async function fbFormsModal(id){
  const s=S.ls.sources.find(x=>x.id===id);modal(`<h2>Forms on ${esc(s.config.page_name||s.name)}</h2><div id="fbFm">${loadingHTML}</div>`);
  try{const r=await lsFn({action:'fb_forms',source_id:id});const f=s.config.forms||{};const box=$('#fbFm');if(!box)return;
    box.innerHTML=r.forms.length?`<p class="small muted">Newest forms first. Set a language or campaign per form. Empty = use the Page's default. A “language” question in the form always wins. A form made on another Page shows under that Page.</p><div class="list" style="margin-top:8px">${r.forms.map(x=>`<div class="li" style="flex-direction:column;align-items:stretch"><div class="row"><b>${esc(x.name)}</b><span class="small muted">${esc(x.status||'')}${x.locale?' · '+esc(x.locale):''}${x.created_time?' · made '+esc(fmtD(String(x.created_time).replace(/([+-]\d\d)(\d\d)$/,'$1:$2'))):''}</span></div>
      <div class="row"><select class="input fmLang" data-f="${esc(x.id)}" data-n="${esc(x.name)}" style="flex:1">${langOpts(f[x.id]?.language||'','Page default language')}</select><select class="input fmCamp" data-f="${esc(x.id)}" style="flex:1">${campOpts(f[x.id]?.campaign_id||'','Page default campaign')}</select></div>${f[x.id]?.linked_by&&f[x.id]?.campaign_id?`<div class="small muted">Linked automatically by ${esc(f[x.id].linked_by)}</div>`:''}</div>`).join('')}</div>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-act="fbFormsSave" data-id="${id}">Save</button><button class="btn" data-act="closeMd">Cancel</button></div>`:'<p class="muted">No lead forms on this Page yet.</p>'}
  catch(e){const box=$('#fbFm');if(box)box.innerHTML=`<p class="prio-hot">${esc(e.message)}</p>`}
}
function lsAddModal(kind){
  modal(`<h2>${kind==='google'?'Add a Google Ads lead form':'Add a website or other source'}</h2><div class="grid2" style="margin-top:12px">
  <label class="field"><span>Name (shown as the lead source)</span><input class="input" id="lsName" value="${kind==='google'?'Google Ads':'Website'}"></label>
  <label class="field"><span>Default language</span><select class="input" id="lsLangNew">${langOpts('','From the form / none')}</select></label>
  <label class="field"><span>Add to campaign</span><select class="input" id="lsCampNew">${campOpts('','No campaign')}</select></label></div>
  <div class="row" style="margin-top:12px"><button class="btn primary" data-act="lsCreate" data-v="${kind}">Create</button><button class="btn" data-act="closeMd">Cancel</button></div>`);
}
function lsHookModal(id){
  const s=S.ls.sources.find(x=>x.id===id);if(!s)return;
  if(s.kind==='google'){const url=`${S.ls.base}?s=${s.id}`;
    modal(`<h2>Connect ${esc(s.name)}</h2><ol class="small" style="padding-left:18px;line-height:1.6"><li>In Google Ads, open <b>Campaigns → Assets → Lead forms</b> and open your lead form.</li><li>Under <b>Lead delivery / Export leads from Google Ads</b>, choose <b>Webhook integration</b>.</li><li>Paste the <b>Webhook URL</b> and <b>Key</b> below, then press <b>Send test data</b>. A test lead appears in Leads within seconds.</li><li>Repeat for each lead form (or add a separate source per form to give each its own language).</li></ol>
      <label class="field" style="margin-top:10px"><span>Webhook URL</span><div class="code-box">${esc(url)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(url)}" style="margin-top:4px">${ic('copy')}Copy</button>
      <label class="field" style="margin-top:10px"><span>Key</span><div class="code-box">${esc(s.token)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(s.token)}" style="margin-top:4px">${ic('copy')}Copy</button>
      <p class="small muted" style="margin-top:10px">Tip: add a question like “Preferred language” to the form; Dialbook reads it and assigns the lead to a telecaller who speaks it.</p>`);
  }else{const url=`${S.ls.base}?s=${s.id}&t=${s.token}`;const ex=`curl -X POST '${url}' -H 'Content-Type: application/json' -d '{"name":"Asha Rao","phone":"9876543210","email":"asha@example.com","city":"Chennai","language":"Tamil","message":"Need a home loan"}'`;
    modal(`<h2>Connect ${esc(s.name)}</h2><p class="small">Send new leads to this address (POST, as JSON or form data). Fields are recognised by their usual names: name, phone / mobile, email, city, language, message. IndiaMART “Push API” leads are understood as they are.</p>
      <label class="field" style="margin-top:10px"><span>Lead address (keep it private)</span><div class="code-box">${esc(url)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(url)}" style="margin-top:4px">${ic('copy')}Copy</button>
      <label class="field" style="margin-top:10px"><span>Example for your web developer</span><div class="code-box">${esc(ex)}</div></label><button class="btn sm" data-act="copy" data-v="${esc(ex)}" style="margin-top:4px">${ic('copy')}Copy example</button>
      <p class="small muted" style="margin-top:10px">Zapier / Make / Pabbly: use a “Webhook → POST” step with this address. WordPress (Contact Form 7, Elementor, WPForms): use a webhook add-on with this address.</p>`);}
}
async function lsSave(id,patch){const s=S.ls.sources.find(x=>x.id===id);await lsFn({action:'source_save',id,kind:s.kind,name:patch.name||s.name,active:patch.active??s.active,config:patch.config||{}});await lsSettings()}

document.addEventListener('click',async e=>{
  const t=e.target.closest('[data-act]');if(!t)return;const a=t.dataset.act,id=t.dataset.id,v=t.dataset.v;
  const mine=['ruleAdd','ruleDel','nlAdd','nlDel','ruleUp','bkAuto','autoAll','fbSetup','fbSave','fbPages','fbConnect','lsForms','fbFormsSave','lsFetch','lsHook','lsTest','lsToggle','lsDel','lsAdd','lsCreate'];
  if(!mine.includes(a))return;
  try{switch(a){
    case'nlAdd':{const who=$('#nlWho')?.value,lang=$('#nlLang')?.value;if(!who||!lang)break;const as=S.sd.assignment;as.noLang={...(as.noLang||{})};const ls=as.noLang[who]||[];if(!ls.includes(lang))as.noLang[who]=[...ls,lang];S.sdirty=true;render();break}
    case'nlDel':{const [who,lang]=String(v).split('|');const as=S.sd.assignment;if(as.noLang&&as.noLang[who]){const ls=as.noLang[who].filter(x=>x!==lang);as.noLang={...as.noLang};if(ls.length)as.noLang[who]=ls;else delete as.noLang[who]}S.sdirty=true;render();break}
    case'ruleAdd':S.sd.assignment.rules.push({id:gid('r'),language:'',source:'',campaign:'',mode:'speakers',agents:[]});S.sdirty=true;render();break;
    case'ruleDel':S.sd.assignment.rules.splice(+v,1);S.sdirty=true;render();break;
    case'ruleUp':{const r=S.sd.assignment.rules,i=+v;if(i>0){[r[i-1],r[i]]=[r[i],r[i-1]];S.sdirty=true;render()}break}
    case'bkAuto':{const n=await rpc('auto_assign_leads',{p_ids:[...S.sel]});toast(n?`${n} leads assigned by the rules`:'No rule matched. Check Settings → Lead assignment is switched on.');S.sel.clear();V.leads.load();break}
    case'autoAll':{t.disabled=true;const n=await rpc('auto_assign_leads',{p_ids:null});toast(n?`${n} unassigned leads assigned`:'Nothing assigned. Switch on Settings → Lead assignment, and set team languages.');t.disabled=false;break}
    case'fbSetup':fbSetupModal();break;
    case'fbSave':{t.disabled=true;$('#fbMsg').textContent='';try{const r=await lsFn({action:'fb_setup',app_secret:$('#fbSecret').value.trim(),user_token:$('#fbToken').value.trim(),api_version:$('#fbVer').value.trim()});await lsSettings();fbSetupModal();toast(r.account?`Connected as ${r.account}`:'Saved')}catch(err){$('#fbMsg').textContent=err.message;t.disabled=false}break}
    case'fbPages':await fbPagesModal();break;
    case'fbConnect':{const ids=$$('.fbPick:checked:not(:disabled)').map(x=>x.value);if(!ids.length)return toast('Pick at least one Page');t.disabled=true;t.textContent='Adding…';const r=await lsFn({action:'fb_connect',page_ids:ids});$('#fbRes').innerHTML=r.results.map(x=>`<div class="${x.ok?'':'prio-hot'}">${x.ok?'✓':'✗'} ${esc(x.page)}${x.error?': '+esc(x.error):''}</div>`).join('');t.textContent='Done';await lsSettings();break}
    case'lsForms':await fbFormsModal(id);break;
    case'fbFormsSave':{const s=S.ls.sources.find(x=>x.id===id);const forms={...(s.config.forms||{})};$$('.fmLang').forEach(el=>{const f=el.dataset.f;forms[f]={...(forms[f]||{}),name:el.dataset.n,language:el.value}});$$('.fmCamp').forEach(el=>{const f=el.dataset.f;const was=forms[f]?.campaign_id||'';forms[f]={...(forms[f]||{}),campaign_id:el.value};if(el.value!==was)delete forms[f].linked_by});await lsSave(id,{config:{forms}});closeModal();toast('Saved');break}
    case'lsFetch':{t.disabled=true;t.textContent='Fetching…';let r;try{r=await lsFn({action:'fb_fetch',source_id:id,days:7})}finally{t.disabled=false;t.textContent='Fetch last 7 days'}toast(`${r.created||0} new leads, ${r.existing||0} repeat enquiries, ${r.duplicate||0} already in the CRM`+(r.skipped?`, ${r.skipped} skipped (no phone or email; Meta test leads use dummy data)`:''));await lsSettings();break}
    case'lsHook':lsHookModal(id);break;
    case'lsTest':{t.disabled=true;const r=await lsFn({action:'test_lead',source_id:id});toast(r.assigned_name?`Test lead created and given to ${r.assigned_name}`:'Test lead created (not assigned: no rule matched)');await lsSettings();break}
    case'lsToggle':{const s=S.ls.sources.find(x=>x.id===id);await lsSave(id,{active:!s.active});break}
    case'lsDel':arm(t,async()=>{await lsFn({action:'source_delete',id});toast('Source removed. Its leads are kept.');await lsSettings()},'Click again to remove');break;
    case'lsAdd':lsAddModal(v);break;
    case'lsCreate':{t.disabled=true;const r=await lsFn({action:'source_save',kind:v,name:$('#lsName').value.trim(),config:{default_language:$('#lsLangNew').value,campaign_id:$('#lsCampNew').value}});await lsSettings();lsHookModal(r.source.id);break}
  }}catch(err){fail(err);t.disabled=false}
});
document.addEventListener('change',async e=>{
  const t=e.target;
  try{
    if(t.classList.contains('lsLang')){await lsSave(t.dataset.id,{config:{default_language:t.value}});toast('Saved');return}
    if(t.classList.contains('lsCamp')){await lsSave(t.dataset.id,{config:{campaign_id:t.value}});toast('Saved');return}
    if(t.classList.contains('asPause')){const as=S.sd.assignment;as.paused=(as.paused||[]).filter(x=>x!==t.value);if(t.checked)as.paused.push(t.value);S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false;return}
    if(t.classList.contains('fbSkip')){const a=S.sd.assignment;a.fallbackSkip=(a.fallbackSkip||[]).filter(x=>x!==t.value);if(t.checked)a.fallbackSkip.push(t.value);S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false;return}
    if(t.classList.contains('ruleWt')){const r=S.sd.assignment.rules[+t.dataset.i];const w={...(r.weights||{})};const v=+t.value;if(v>1)w[t.dataset.id]=v;else delete w[t.dataset.id];if(Object.keys(w).length)r.weights=w;else delete r.weights;S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false;return}
    if(t.classList.contains('ruleBk')){const r=S.sd.assignment.rules[+t.dataset.i];r.backup=(r.backup||[]).filter(x=>x!==t.value);if(t.checked)r.backup.push(t.value);S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false;return}
    if(t.classList.contains('ruleAg')){const r=S.sd.assignment.rules[+t.dataset.i];r.agents=r.agents||[];if(t.checked){if(!r.agents.includes(t.value))r.agents.push(t.value);r.backup=(r.backup||[]).filter(x=>x!==t.value)}else r.agents=r.agents.filter(x=>x!==t.value);
      {const bk=$(`.ruleBk[data-i="${t.dataset.i}"][value="${t.value}"]`);if(bk){bk.checked=false;bk.closest('label').hidden=t.checked}}
      {const wt=$(`.ruleWt[data-i="${t.dataset.i}"][data-id="${t.value}"]`);if(wt){wt.closest('label').hidden=!t.checked;if(!t.checked){wt.value='1';if(r.weights){delete r.weights[t.value];if(!Object.keys(r.weights).length)delete r.weights}}}}S.sdirty=true;const b=$('[data-act="saveSet"]');if(b)b.disabled=false;return}
    if(t.dataset.sp&&(/^assignment\.rules\.\d+\.(mode|language)$/.test(t.dataset.sp)||t.dataset.sp==='assignment.fallback'))render();
  }catch(err){fail(err)}
});

/* ---------- boot ---------- */
async function boot(){
  if(!CFG.url||!CFG.anonKey||/YOUR-/.test(CFG.url+CFG.anonKey))return showSetupMissing();
  if(!window.supabase)return showAuth({text:'Could not load the sign-in library. Check your internet connection and reload.'});
  S.recovery=/type=recovery/.test(location.hash);
  sb=window.supabase.createClient(CFG.url,CFG.anonKey,{global:{fetch:dbFetch}});
  sb.auth.onAuthStateChange(ev=>{if(ev==='PASSWORD_RECOVERY'){S.recovery=true;setTimeout(showNewPass,0)}});
  const {data:{session}}=await sb.auth.getSession();
  if(!session)return showAuth(/error_description=/.test(location.hash)?{text:'That reset link has expired or was already used. Press Forgot password again.'}:undefined);
  if(S.recovery)return showNewPass();
  afterLogin().catch(e=>{fail(e);showAuth()});
}
/* A newer website build is out (version.json): offer a refresh. Checked every 5 minutes and when the tab is opened again. */
// Nothing open (no lead, form, ticked rows, unsaved settings, call timer or typing): safe to load the new version by itself.
const updIdle=()=>!S.openLead&&!$('#md')?.innerHTML&&!$('#dw')?.innerHTML&&S.view!=='dialer'&&!S.sdirty&&!(S.sel&&S.sel.size)&&!Object.values(S.tm||{}).some(t=>t&&t.iv)&&!document.activeElement?.matches?.('input,textarea,select')&&![...document.querySelectorAll('textarea')].some(x=>x.value.trim());
// a fresh address, so a phone that cached the old page still fetches the new one; tried once per version (no reload loop)
// after an update reload, tidy the address: drop the ?u= number (it has done its job) and the #home of the Dashboard
try{const q=new URLSearchParams(location.search),hadU=q.has('u');q.delete('u');const qs=q.toString(),hs=location.hash==='#home'?'':location.hash;
  if(hadU||hs!==location.hash)history.replaceState(history.state,'',location.pathname+(qs?'?'+qs:'')+hs)}catch(e){}
function updLoad(v){try{sessionStorage.setItem('updTo',v)}catch(e){}location.replace(location.pathname+'?u='+encodeURIComponent(v)+location.hash)}
async function checkUpdate(){if(!BUILD)return;try{const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'});if(!r.ok)return;const v=String((await r.json()).v||'');
  let tried='';try{tried=sessionStorage.getItem('updTo')||''}catch(e){}
  if(v&&v!==BUILD&&tried!==v&&S.me&&updIdle())return updLoad(v);
  if(v&&v!==BUILD&&!$('#updBar')){const b=document.createElement('div');b.id='updBar';b.setAttribute('role','status');b.style.cssText='position:fixed;top:12px;left:50%;transform:translateX(-50%);z-index:70;background:var(--navy,#0f1f4b);color:#fff;padding:10px 12px 10px 16px;border-radius:10px;display:flex;gap:12px;align-items:center;box-shadow:0 6px 24px rgba(0,0,0,.25);max-width:calc(100% - 32px);font-weight:500';
    b.innerHTML='<span>A new version of Dialbook is ready.</span><button class="btn sm primary" type="button">Refresh</button><button class="btn sm ghost" type="button" aria-label="Later" style="color:#fff">Later</button>';
    const [ok,later]=b.querySelectorAll('button');ok.onclick=()=>updLoad(v);later.onclick=()=>b.remove();document.body.appendChild(b)}}catch(e){/* offline */}}
setInterval(checkUpdate,5*60e3);setTimeout(checkUpdate,15e3);document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkUpdate();lookSync()}});
document.addEventListener('input',e=>{if(e.target.id==='sfChild'||e.target.name==='sfRel')sfUpdate()});
boot();
})();
