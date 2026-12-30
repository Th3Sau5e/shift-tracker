{
const $=i=>document.getElementById(i),DAY=864e5;
const NAMES=['Clock in','Clock out for lunch','Clock back in','Clock out'];
const HEADS=['Shift starts','Lunch starts','Lunch ends','Shift ends'];
const icon=(p,s=24)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;
const BELL='<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>';
const TABS=[['today','Today','<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'],['schedule','Schedule','<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M8 3v4M16 3v4"/>'],['pay','Pay','<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M15 6v12" stroke-dasharray="2 3"/><path d="M7 12h4"/>'],['alerts','Alerts',BELL]];

// ---- saved on this device only
const KEY='shift-tracker';
const plan=(on,t=[540,720,780,1020])=>({on,t:[...t]});   // minutes after midnight
const EMPTY=()=>({v:3,ready:false,week:[0,1,2,3,4,5,6].map(i=>plan(i>0&&i<6)),days:{},punch:{},alerts:[true,true,true,true],hours:{},rate:0,otr:0,lag:6,hols:[],
  pay0:'',gross0:0,extra:0,extraNext:false,paid:[]});
// Rebuilds saved or pasted data field by field, so a damaged or hostile code can't put anything unexpected on the page.
const tidy=o=>{const n=(v,a,z,d=0)=>Number.isFinite(v)?Math.min(z,Math.max(a,v)):d,s=(v,m=60)=>typeof v==='string'?v.slice(0,m):'',T=(t,d)=>Array.isArray(t)&&t.length===4&&t.every((x,i)=>Number.isInteger(x)&&x>=0&&x<1440&&(!i||x>t[i-1]))?[...t]:d;
  const K=v=>/^\d{4}-\d\d-\d\d$/.test(v)&&!isNaN(new Date(v)),E=EMPTY(),map=(m,f)=>Object.fromEntries(Object.entries(m&&typeof m==='object'?m:{}).filter(([k])=>K(k)).map(([k,v])=>[k,f(v)]).filter(([,v])=>v!=null));
  if(!o||typeof o!=='object'||!Array.isArray(o.week)||o.week.length!==7)return null;
  return{...E,ready:!!o.ready,week:o.week.map((w,i)=>plan(!!w?.on,T(w?.t,E.week[i].t))),
    days:map(o.days,e=>{const t=T(e?.t);if(!t||!['work','off','hol'].includes(e.k))return null;const ap=e.ap&&Number.isInteger(e.ap.a)&&Number.isInteger(e.ap.b)?{n:s(e.ap.n,40),a:n(e.ap.a,0,1439),b:n(e.ap.b,0,1439),away:!!e.ap.away}:null;
      return{k:e.k,t,...(e.ot>0?{ot:n(e.ot,0,12),otw:e.otw==='before'?'before':'after'}:{}),...(e.ph>0?{ph:n(e.ph,0,24)}:{}),...(ap?{ap}:{})}}),
    punch:map(o.punch,p=>Array.isArray(p)&&p.length===4?p.map(x=>Number.isInteger(x)&&x>=0&&x<1440?x:null):null),
    alerts:[0,1,2,3].map(i=>o.alerts?.[i]!==false),hours:map(o.hours,h=>Number.isFinite(h)?n(h,0,200):null),
    rate:n(o.rate,0,500),otr:n(o.otr,0,750),lag:[-1,6,13].includes(o.lag)?o.lag:6,hols:(Array.isArray(o.hols)?o.hols:[]).filter(h=>K(h?.d)).slice(0,200).map(h=>({d:h.d,n:s(h.n)||'Holiday'})),
    pay0:K(o.pay0)?o.pay0:'',gross0:n(o.gross0,0,1e7),extra:n(o.extra,0,1e4),extraNext:!!o.extraNext,
    paid:(Array.isArray(o.paid)?o.paid:[]).filter(p=>K(p?.d)).slice(-60).map(p=>({d:p.d,gross:n(p.gross,0,1e6),net:n(p.net,0,1e6),extra:n(p.extra,0,1e4),est:!!p.est}))}};
let S=EMPTY(),unread=false;
try{const raw=localStorage.getItem(KEY);if(raw){S=tidy(JSON.parse(raw))??S;if(!S.ready)localStorage.setItem(KEY+'-unread',raw)}}catch(e){unread=true}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));unread=false}catch(e){unread=true}dispatchEvent(new Event('saved'))};
// Everything as one line of text, to move it to another phone or keep a copy.
const toCode=o=>'WT1.'+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const fromCode=c=>{try{c=c.replace(/\s+/g,'');if(!c.startsWith('WT1.'))return null;const b=atob(c.slice(4).replace(/-/g,'+').replace(/_/g,'/'));return tidy(JSON.parse(new TextDecoder().decode(Uint8Array.from(b,x=>x.charCodeAt(0)))))}catch(e){return null}};

// ---- dates and times
const mid=(d,n=0)=>{d=new Date(d);return new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)};
const key=d=>[d.getFullYear(),d.getMonth()+1,d.getDate()].map(v=>String(v).padStart(2,'0')).join('-');
const num=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY;
const at=(d,m)=>+new Date(d.getFullYear(),d.getMonth(),d.getDate(),0,m);
const say=(d,o={weekday:'short',month:'short',day:'numeric'})=>new Date(d).toLocaleDateString('en-US',o);
const clock=m=>{m=(m+1440)%1440;const h=Math.floor(m/60);return (h%12||12)+':'+String(m%60).padStart(2,'0')+(h<12?' AM':' PM')};
const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const mins=s=>/^\d\d:\d\d/.test(s)?+s.slice(0,2)*60+ +s.slice(3,5):null;
const hrs=v=>+v.toFixed(2)+' h';
const inDays=n=>n===0?'today':n===1?'tomorrow':'in '+n+' days';
const esc=v=>String(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
// A day entry: k 'work' | 'off' | 'hol', t the regular times, ot overtime hours (otw 'after' | 'before'), ph paid hours when not working, ap an appointment.
// shift() is the day as it will be worked: its t includes the overtime, so the alerts move with it.
const usual=d=>S.week[d.getDay()];
const shift=d=>{const e=S.days[key(d)]??usual(d),k=e.k??(e.on?'work':'off'),on=k==='work',ot=on?e.ot||0:0,t=[...e.t];if(ot)e.otw==='before'?t[0]-=ot*60:t[3]+=ot*60;return{on,k,t,base:e.t,ot,otw:e.otw??'after',ph:on?0:e.ph||0,ap:e.ap??null}};
const span=t=>(t[1]-t[0]+t[3]-t[2])/60;
// Hours of one day. Overtime is what was entered, or anything over 8 hours in the day.
const dayHours=d=>{const s=shift(d);if(!s.on)return{reg:0,ot:0,paid:s.ph};let w=span(s.base);
  if(s.ap?.away)w-=[[0,1],[2,3]].reduce((a,[i,j])=>a+Math.max(0,Math.min(s.ap.b,s.base[j])-Math.max(s.ap.a,s.base[i])),0)/60;
  return{reg:Math.min(8,w),ot:s.ot+Math.max(0,w-8),paid:0}};
// A week from Sunday: regular hours over 40 also become overtime.
const weekHours=sun=>{const x=[0,1,2,3,4,5,6].map(i=>dayHours(mid(sun,i))).reduce((a,h)=>({reg:a.reg+h.reg,ot:a.ot+h.ot,paid:a.paid+h.paid})),o=Math.max(0,x.reg-40);return{reg:x.reg-o,ot:x.ot+o,paid:x.paid}};

// Common holidays. None counts as a day off until it is switched on.
const nth=(y,m,wd,n)=>{const f=new Date(y,m,1);return new Date(y,m,1+(wd-f.getDay()+7)%7+(n-1)*7)};
const lastMon=y=>{const f=new Date(y,5,0);return new Date(y,4,31-(f.getDay()+6)%7)};
const easter=y=>{const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),h=(19*a+b-d-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30,l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7,m=Math.floor((a+11*h+22*l)/451),q=h+l-7*m+114;return new Date(y,Math.floor(q/31)-1,q%31+1)};
const HOL={},holsOf=y=>HOL[y]??=[[new Date(y,0,1),'New Year’s Day'],[new Date(y,0,6),'Three Kings Day'],[nth(y,0,1,3),'Martin Luther King Jr. Day'],[nth(y,1,1,3),'Presidents’ Day'],[mid(easter(y),-2),'Good Friday'],[lastMon(y),'Memorial Day'],[new Date(y,5,19),'Juneteenth'],[new Date(y,6,4),'Independence Day'],[nth(y,8,1,1),'Labor Day'],[nth(y,9,1,2),'Columbus Day'],[new Date(y,10,11),'Veterans Day'],[nth(y,10,4,4),'Thanksgiving'],[new Date(y,11,25),'Christmas Day']];
const holName=d=>S.hols.find(h=>h.d===key(d))?.n??holsOf(d.getFullYear()).find(h=>key(h[0])===key(d))?.[1];
const dateOf=k=>{const[y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)};
// Marks a day as a paid holiday, or puts it back. An appointment on that day stays.
const setHol=(d,on)=>{const o=S.days[key(d)];if(on)S.days[key(d)]={...holDay(d),...(o?.ap?{ap:{...o.ap,away:false}}:{})};else if(o?.ap)S.days[key(d)]={k:usual(d).on?'work':'off',t:usual(d).t,ap:o.ap};else delete S.days[key(d)]};
const holDay=d=>({k:'hol',t:usual(d).t,ph:usual(d).on?span(usual(d).t):8});
const kind=(d,s)=>s.k==='hol'?holName(d)??'Paid holiday':s.ph?'Paid day off':'Day off';
const nextShift=(from,first=0)=>{for(let i=first;i<60;i++){const d=mid(from,i);if(shift(d).on)return d}return null};

const now=()=>Date.now();
// The real punches happen in another app. Each time fills in from the schedule once it passes, unless it was corrected by hand.
const fixed=d=>S.punch[key(d)]??[];
const punches=d=>{const s=shift(d),f=fixed(d),n=now();return s.on?s.t.map((x,i)=>n>=at(d,x)?f[i]??x:null):[]};
const setPunch=(d,i,m)=>{const p=[0,1,2,3].map(k=>fixed(d)[k]??null);p[i]=m;S.punch[key(d)]=p;save()};

// ---- pay. A check comes every 14 days, counted from a payday the person gives. No payday, no estimates.
const cents=v=>Math.round(v*100+1e-6)/100;
const usd=v=>v.toLocaleString('en-US',{style:'currency',currency:'USD'});
const payOn=()=>S.rate>0&&!!S.pay0,last=()=>num(dateOf(S.pay0));
const nextPay=()=>last()+14*Math.max(1,Math.ceil((num(new Date())-last())/14));
const fromNum=n=>{const d=new Date(n*DAY);return new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())};
// The two weeks a check pays for end about S.lag days before payday, on a Saturday.
const period=day=>{const e=fromNum(day-S.lag),z=mid(e,-((e.getDay()+1)%7));return[mid(z,-13),z]};
const check=day=>{const a=period(day)[0],w=[weekHours(a),weekHours(mid(a,7))],reg=w[0].reg+w[1].reg,ot=w[0].ot+w[1].ot,paid=w[0].paid+w[1].paid;
  const plan=reg+paid,h=S.hours[key(fromNum(day))]??plan,base=cents(h*S.rate),otp=cents(ot*S.otr),gross=cents(base+otp),extra=(Math.abs((day-last())/14)%2===1)===S.extraNext?S.extra:0,ss=cents(gross*.062),med=cents(gross*.0145),tax=cents(ss+med);
  return{day,h,plan,paid,ot,otp,base,gross,extra,ss,med,tax,net:cents(gross-tax+extra)}};
// Keeps each estimate once its payday has passed, so later changes don't rewrite it.
const keepPaid=()=>{if(!payOn())return;let d=Math.max(last(),...S.paid.map(p=>num(dateOf(p.d))))+14,add=false;for(;d<num(new Date());d+=14){const c=check(d);S.paid.push({d:key(fromNum(d)),gross:c.gross,net:c.net,extra:c.extra,est:true});add=true}if(add)save()};
const total=()=>cents(S.paid.filter(p=>p.d>S.pay0).reduce((a,p)=>a+p.gross,S.gross0));
const payDate=(day,o)=>{const d=new Date(day*DAY);return say(new Date(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()),o)};

const bar=(s,mark)=>{const a=Math.min(540,s.t[0]),z=Math.max(1260,s.t[3]),x=m=>(m-a)/(z-a)*100;return `<div class="bar" aria-hidden="true">${[[0,1],[2,3]].map(([i,j])=>`<i style="left:${x(s.t[i])}%;width:${x(s.t[j])-x(s.t[i])}%"></i>`).join('')}${mark}</div>`};

const ICONS=['<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6L7 7M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4"/>','<path d="M7 3v7a2.5 2.5 0 0 0 5 0V3M9.5 3v18M17 21v-7h-2.5V7c0-2 1-4 2.500-4z"/>','<path d="M4 12h13M12 6l6 6-6 6M21 5v14"/>','<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4 8.500 8.500 0 1 0 20 14.500z"/>'];
// The shift as an arc: the sun moves from clock in to clock out, the thin dashed part is lunch.
const dial=(s,m)=>{const a=s.t[0],z=s.t[3],pt=x=>{const q=Math.PI*(1-(x-a)/(z-a));return[180+150*Math.cos(q),176-150*Math.sin(q)].map(v=>v.toFixed(1)).join(' ')};
  const arc=(f,t,o)=>t<=f?'':`<path d="M${Array.from({length:25},(_,i)=>pt(f+(t-f)*i/24)).join('L')}" ${o}/>`;const c=Math.min(z,Math.max(a,m)),[x,y]=pt(c).split(' ');
  return arc(s.t[0]+4,s.t[1]-10,'stroke-opacity=".28"')+arc(s.t[2]+10,s.t[3]-4,'stroke-opacity=".28"')+arc(s.t[1]+8,s.t[2]-8,'stroke-width="3" stroke-dasharray="1 8" stroke-opacity=".8"')
  +arc(s.t[0]+4,Math.min(c,s.t[1]-10),'')+arc(s.t[2]+10,Math.min(c,s.t[3]-4),'')+`<g stroke="none" fill="#ffd84a"><circle cx="${x}" cy="${y}" r="24" opacity=".25"/><circle cx="${x}" cy="${y}" r="14"/></g>`};
const air=h=>h>=7&&h<18?'<svg class="air" viewBox="0 0 400 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g opacity=".1"><circle cx="52" cy="118" r="34"/><circle cx="92" cy="104" r="44"/><circle cx="136" cy="122" r="30"/><rect x="20" y="118" width="146" height="34" rx="17"/><circle cx="318" cy="262" r="32"/><circle cx="356" cy="250" r="42"/><rect x="286" y="262" width="130" height="32" rx="16"/></g></svg>'
  :'<svg class="air" viewBox="0 0 400 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+[[30,90],[70,50],[118,120],[160,64],[212,84],[262,46],[300,110],[352,70],[376,150],[22,190],[90,176],[330,200]].map(([x,y],i)=>`<circle cx="${x}" cy="${y}" r="${i%3?1.6:2.6}" opacity=".7"/>`).join('')+'</svg>';
const sky=h=>h>=7&&h<18?'':'style="background:linear-gradient(170deg,#0a1a5c,#2450b8)"';
const hr=m=>clock(m).replace(':00','');
const apText=a=>`${esc(a.n||'Appointment')}, ${hr(a.a)} to ${hr(a.b)}`;
let tab='today',week=0,view={};
// ---- reminders with the app closed
const installed=()=>navigator.standalone===true||matchMedia('(display-mode: standalone)').matches,iphone=()=>'standalone'in navigator;
const remindersOn=()=>!!Push.state.on&&Push.state.err!=='denied';
// Every alert in the coming months, as the moment to send it, which punch, and the minute of the punch.
const alertPlan=()=>{const out=[],n=now(),t=mid(n);for(let i=0;i<150&&out.length<400;i++){const d=mid(t,i),s=shift(d);if(s.on)s.t.forEach((x,k)=>{const a=at(d,x-5);if(S.alerts[k]&&a>n)out.push({at:a,i:k,m:x})})}return out};
const PWHY={support:'This browser can’t receive reminders. On iPhone, open the app from your Home Screen, with iOS 16.4 or later.',denied:'Notifications are off for Work Tracker. Turn them on in Settings, under Notifications, then try again.',url:'That address didn’t answer as your reminder service. Check it and your connection.',later:'I couldn’t reach your reminder service. Check your connection and try again.'};
const nudge=()=>{const u=unread?'<p class="warn">This browser isn’t saving what you enter. Turn off Private Browsing, or free up space.</p>':'';
  return u+(Push.state.err==='denied'&&Push.state.on?`<p class="warn">${PWHY.denied}</p>`:Push.state.on?(Push.state.err?'<p class="warn">Your last change hasn’t reached your reminders yet. It will be sent when you’re online with the app open.</p>':''):'<button class="warn" data-tab="alerts"><b>Reminders aren’t set up yet.</b> Tap to turn them on.</button>')};
const alertNote=()=>remindersOn()?'These arrive with the app closed. Your phone needs internet at that moment. Focus and Silent mode can still quiet them.':'Until you turn on reminders below, alerts only show while the app is open.';
const alertSetup=()=>{const p=Push.state;return `<section><h2>Reminders on your Lock Screen</h2>${p.on?`<p class="sample" style="margin:4px 0 12px">${p.err?PWHY[p.err]:p.until?`On, and set through ${say(p.until,{month:'long',day:'numeric'})}. Opening the app adds more.`:'On, but there are no coming shifts.'}</p><button class="out" id="ptest">Send a test in 5 seconds</button><p class="sample" id="pmsg" role="status" style="margin-top:8px"></p><button class="link" id="poff" style="width:100%">Turn off reminders</button>`
  :iphone()&&!installed()?'<p class="sample" style="margin-top:4px">Add this app to your Home Screen first: tap Share in Safari, then Add to Home Screen. Then open it from there.</p>'
  :`<p class="sample" style="margin:4px 0 12px">Paste the address of your reminder service. Only your alert times are sent there.</p><input class="box" type="url" id="purl" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://….workers.dev" aria-label="Reminder service address" value="${esc(p.url??'')}"><button class="go" id="pon" style="margin-top:10px">Turn on reminders</button><p class="sample" id="pmsg" role="status" style="margin-top:8px"></p>`}</section>`};
const welcome=()=>`<section class="top" style="padding-bottom:70px"><h1>Work Tracker</h1><p class="dim" style="margin-top:8px">Your schedule, clock reminders and next paycheck.</p></section><div class="body">${iphone()&&!installed()?`<section><h2>Add it to your Home Screen</h2><ol class="steps"><li>Tap <b>Share</b> in Safari. It may be under the <b>•••</b> button.</li><li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li><li>Open Work Tracker from your Home Screen and set it up there.</li></ol><p class="sample">The Home Screen app keeps its own data, so don’t set it up here in Safari.</p></section>`
  :`<section><h2>Set it up</h2><p class="sample" style="margin:4px 0 14px">What you enter stays on this phone.</p><button class="go" id="paste" style="margin:0">Paste my setup code</button><button class="out" id="fresh" style="margin-top:12px">Start without a code</button></section>`}</div>`;
// What Today shows: this shift, or the next one once it is over or on a day off.
const look=()=>{
  const n=now(),today=mid(n),s=shift(today),p=punches(today);const i=s.on?s.t.findIndex(x=>n<at(today,x)):-1;
  if(s.on&&i>=0)return{d:today,s,p,i,live:true};
  const d=nextShift(n,1);return{d,s:d&&shift(d),p:[],i:0,live:false,done:s.on,today,ts:s,tp:p};
};
const soon=v=>v.live&&now()>=at(v.d,v.s.t[v.i]-5);
const fmt=ms=>{const a=Math.floor(Math.abs(ms)/1000),h=Math.floor(a/3600),m=Math.floor(a/60)%60,s=a%60;return h?`${h}h ${String(m).padStart(2,'0')}m`:`${m}:${String(s).padStart(2,'0')}`};
const workedNow=(p,m)=>{let t=0;if(p[0]!=null)t+=Math.max(0,Math.min(m,p[1]??m)-p[0]);if(p[2]!=null)t+=Math.max(0,Math.min(m,p[3]??m)-p[2]);return Math.max(0,t)};

const draw={
today(){
  const v=view=look(),c=payOn()?check(nextPay()):null,n=num(new Date());
  const d2=v.live||v.done?(v.live?v.d:v.today):v.d,s2=v.done?v.ts:v.s,p2=v.done?v.tp:v.p;
  const demoRow=`<div class="row demo"><span class="dim">${say(now(),{weekday:'long',month:'long',day:'numeric'})+(x=>x.on?'':', '+kind(mid(now()),x).toLowerCase())(shift(mid(now())))}</span></div>`;
  const H=new Date(now()).getHours();
  return `<section class="top" ${sky(H)}>${air(H)}${demoRow}${v.d?`<div id="dial"><svg viewBox="0 0 360 200" stroke="#fff" aria-hidden="true" id="arc"></svg><div id="mid"><h1><span id="lead"></span></h1><div id="cd" role="timer"></div><p id="sub"></p></div></div><div class="ends"><span>${hr(v.s.t[0])}</span><span>${hr(v.s.t[3])}</span></div>${v.live?`<p class="rem">${icon(BELL,20)}${soon(v)?`${NAMES[v.i]} at ${clock(v.s.t[v.i])}`:S.alerts[v.i]?remindersOn()?`Reminder at ${clock(v.s.t[v.i]-5)}`:`${NAMES[v.i]} at ${clock(v.s.t[v.i])}`:'Reminder is off'}</p>`:''}`:'<h1>No shifts set</h1><p class="dim">Add your work days in Schedule.</p>'}</section>
  <div class="body">${nudge()}${d2?`<section class="card"><h2>${say(d2,{weekday:'long',month:'short',day:'numeric'})}</h2>${s2.ot?`<p class="dim">Includes ${hrs(s2.ot)} of overtime</p>`:''}${s2.ap?`<p class="dim">${apText(s2.ap)}</p>`:''}<ul>${NAMES.map((name,i)=>`<li class="${v.live&&i===v.i?'next':''}"><span class="ic2 ${v.live&&i===v.i?'sun':''}">${icon(ICONS[i],22)}</span><span><b>${name}</b><small>${clock(s2.t[i])}</small></span>${p2[i]!=null?`<input class="stamp" type="time" id="p${i}" data-p="${i}" value="${hhmm(p2[i])}" aria-label="${name}, change the time">`:''}</li>`).join('')}</ul>${p2.some(x=>x!=null)?'<p class="sample" style="padding-bottom:10px">Times fill in from your schedule. Tap one to correct it if you were early or late.</p>':''}</section>`:''}
  <section class="two tiles" style="gap:12px"><div><span class="dim">Worked today</span><strong id="wk"></strong></div><div><span class="dim">Earned today</span><strong id="er"></strong></div></section>
  ${c?`<button class="slip" data-tab="pay"><span>Next paycheck<strong>${usd(c.net)}</strong></span><span>${payDate(c.day,{month:'short',day:'numeric'})}<br>${inDays(c.day-n)}</span></button>`:'<button class="out" id="paysetup">Set up your pay</button>'}</div>`;
},
schedule(){
  const t=mid(Date.now()),sun=mid(t,week*7-t.getDay()),days=[0,1,2,3,4,5,6].map(i=>mid(sun,i)),w=weekHours(sun),own=S.hols.map(h=>[dateOf(h.d),esc(h.n)]).filter(h=>h[0]>=t),common=[t.getFullYear(),t.getFullYear()+1].flatMap(holsOf).filter(h=>h[0]>=t),hols=own.length?[...own,...common.filter(c=>shift(c[0]).k==='hol'&&!own.some(o=>key(o[0])===key(c[0])))].sort((a,b)=>a[0]-b[0]):common.slice(0,5);
  return `<section class="top"><div class="row"><button class="rnd" id="prev" aria-label="Previous week">${icon('<path d="M15 5l-7 7 7 7"/>',20)}</button><div style="text-align:center"><h1 style="font-size:24px">${say(sun,{month:'short',day:'numeric'})} to ${say(days[6],{month:'short',day:'numeric'})}</h1><button id="this" class="dim" style="min-height:24px">${week===0?'This week':week===1?'Next week':week===-1?'Last week':'Back to this week'}</button></div><button class="rnd" id="fwd" aria-label="Next week">${icon('<path d="M9 5l7 7-7 7"/>',20)}</button></div>
  <div class="two" style="margin-top:20px"><div><span class="dim">Scheduled</span><strong>${hrs(w.reg+w.ot+w.paid)}</strong></div><div><span class="dim">Gross for the week</span><strong>${usd(cents((w.reg+w.paid)*S.rate+w.ot*S.otr))}</strong></div></div></section>
  <div class="body" style="gap:16px"><p class="sample">Tap any day to edit it.</p><div>${days.map(d=>{const s=shift(d),pd=S.pay0&&num(d)>=last()&&(num(d)-last())%14===0,sm=x=>`<small style="font-weight:400">${x}</small>`;return `<button class="day ${s.on?'':'free'} ${key(d)===key(t)?'now':''}" data-day="${+d}"><span class="d">${say(d,{weekday:'short'})}<b>${d.getDate()}</b></span><span class="row"><span>${s.on?hr(s.t[0])+' to '+hr(s.t[3])+sm(`Lunch ${hr(s.t[1])} to ${hr(s.t[2])}`):kind(d,s)+(s.ph?sm(hrs(s.ph)+' paid'):'')}${s.ap?sm(apText(s.ap)):''}</span><span class="tags">${pd?'<span class="tag">Payday</span>':''}${s.ot?`<span class="tag ot">+${hrs(s.ot)} overtime</span>`:''}</span></span>${s.on?bar(s,s.ap?`<i style="background:var(--sun);left:${Math.max(0,(s.ap.a-Math.min(540,s.t[0]))/(Math.max(1260,s.t[3])-Math.min(540,s.t[0]))*100)}%;width:${(s.ap.b-s.ap.a)/(Math.max(1260,s.t[3])-Math.min(540,s.t[0]))*100}%"></i>`:''):'<span></span>'}</button>`}).join('')}</div>
  <button class="out" id="add">Add time off, appointment or overtime</button>
  <section style="margin-top:8px"><h2>Upcoming holidays</h2><p class="sample" style="margin-top:4px">${own.length?'From the list you uploaded. ':''}Switch on the ones you get off with pay. Those days have no clock alerts.</p><button class="out" id="up" style="margin-top:12px">${own.length?'Upload a new list':'Upload a holiday list'}</button><p class="sample" style="margin-top:8px">Photo, PDF, Word or text file. It is read on your device and costs nothing.</p><ul class="list" style="margin-top:4px">${hols.map(([d,n],i)=>`<li style="min-height:64px"><label for="h${i}" style="flex:1"><b style="font-weight:600">${n}</b><br><span class="dim">${say(d)}${usual(d).on?'':', already a day off'}</span></label><input class="sw" type="checkbox" role="switch" id="h${i}" data-h="${+d}" ${shift(d).k==='hol'?'checked':''}></li>`).join('')}</ul>${own.length?'<button class="link" id="unlist" style="width:100%">Remove uploaded list</button>':''}</section></div>`;
},
pay(){
  if(!payOn())return `<section class="top"><h1>Your pay</h1><p class="dim" style="margin-top:8px">Add your hourly pay and last payday to see your next paycheck.</p></section><div class="body"><button class="go" id="paysetup" style="margin:0">Set up your pay</button></div>`;
  const c=check(nextPay()),n=num(new Date()),more=[1,2,3,4,5].map(i=>check(c.day+14*i)),hol=new Date(c.day*DAY);
  return `<section class="top"><p class="dim">Next paycheck, estimated</p><h1 class="n" style="font-size:clamp(46px,15vw,58px)">${usd(c.net)}</h1><p style="color:var(--pale);font-weight:700">${payDate(c.day)}, ${inDays(c.day-n)}</p>${hol.getUTCMonth()===0&&hol.getUTCDate()===1?'<p class="dim" style="font-size:15px;margin-top:8px">New Year’s Day is a bank holiday, so it may arrive a day early.</p>':''}</section>
  <section class="stub"><span class="dim" style="color:#ffffffd0">Total gross, up to the ${payDate(c.day-14,{month:'short',day:'numeric'})} check</span><br><strong>${usd(total())}</strong></section>
  <div class="body"><section><h2>What makes up this check</h2><div class="split" aria-hidden="true"><i style="flex:${c.net}"></i><i style="flex:${c.tax}"></i></div><div class="row dim" style="font-size:14px"><span>You keep ${usd(c.net)}</span><span>Taxes ${usd(c.tax)}</span></div><ul class="list" style="margin-top:8px">
  <li style="min-height:64px"><span>Regular hours<span class="dim" style="display:block;font-size:14px">${c.h!==c.plan?`Changed by you`:c.paid?`Includes ${hrs(c.paid)} paid time off`:'From your schedule'}</span></span><span class="row"><button class="rnd" id="less" aria-label="One hour less">${icon('<path d="M6 12h12"/>',18)}</button><span class="n" style="min-width:44px;text-align:center;font-weight:700">${hrs(c.h)}</span><button class="rnd" id="plus" aria-label="One hour more">${icon('<path d="M6 12h12M12 6v12"/>',18)}</button></span></li>
  ${c.h!==c.plan?`<li><span class="dim">Your schedule says ${hrs(c.plan)}</span><button class="link" id="sched">Use schedule</button></li>`:''}
  <li><span>Regular pay at ${usd(S.rate)}</span><span class="n">${usd(c.base)}</span></li><li><span>Overtime, ${hrs(c.ot)} at ${usd(S.otr)}</span><span class="n">${usd(c.otp)}</span></li><li><span>Social Security tax</span><span class="n">${usd(-c.ss)}</span></li><li><span>Medicare tax</span><span class="n">${usd(-c.med)}</span></li>${S.extra?`<li><span>Extra money</span><span class="n">${usd(c.extra)}</span></li>`:''}</ul></section>
  <section><h2>Pay settings</h2><div style="margin-top:8px"><div class="f" style="border:0"><span>Hourly pay<small>${usd(S.rate)}${S.extra?`, and ${usd(S.extra)} extra every other check`:''}</small></span><button class="link" id="paysetup">Change</button></div><div class="f"><span><label for="otr">Overtime rate an hour</label><small>${S.otr===cents(S.rate*1.5)?'1.5 times your pay. An estimate until HR confirms it':'Set by you'}</small></span><input type="number" inputmode="decimal" id="otr" min="0" max="500" step="0.01" value="${S.otr.toFixed(2)}"></div>
  <div class="f"><span><label for="lag">Work paid on ${payDate(c.day,{month:'short',day:'numeric'})}</label><small>${say(period(c.day)[0],{month:'short',day:'numeric'})} to ${say(period(c.day)[1],{month:'short',day:'numeric'})}</small></span><select id="lag">${[[-1,'Up to that week'],[6,'Up to 1 week before'],[13,'Up to 2 weeks before']].map(([v,n])=>`<option value="${v}" ${S.lag===v?'selected':''}>${n}</option>`).join('')}</select></div></div></section>
  <section><h2>Already paid</h2><ul class="list" style="margin-top:8px">${S.paid.slice(-4).reverse().map(m=>{const x=[m.extra?usd(m.extra)+' extra':'',m.est?'estimated':''].filter(Boolean).join(', ');return `<li><span>${say(dateOf(m.d))}${x?` <span class="dim" style="font-size:14px">${x}</span>`:''}</span><span class="n">${usd(m.net)}</span></li>`}).join('')||'<li class="dim">Checks show here after each payday.</li>'}</ul></section>
  <section><h2>Coming up, estimated</h2><ul class="list" style="margin-top:8px">${more.map(m=>`<li><span>${payDate(m.day)}${m.extra||m.ot?` <span class="dim" style="font-size:14px">with ${[m.ot?hrs(m.ot)+' overtime':'',m.extra?usd(m.extra)+' extra':''].filter(Boolean).join(' and ')}</span>`:''}</span><span class="n">${usd(m.net)}</span></li>`).join('')}</ul></section>
  <p class="sample">These are estimates. They follow your schedule and take out Social Security and Medicare, but no income tax. Overtime also counts anything over 8 hours in a day or 40 in a week.</p></div>`;
},
alerts(){
  const d=nextShift(now()),s=d?shift(d):{t:plan(true).t};
  return `<section class="top"><h1>5 minutes before every punch</h1><p class="dim" style="margin-top:8px">${d?'Alert times for '+say(d,{weekday:'long',month:'short',day:'numeric'})+'.':'Add a shift in Schedule to get alert times.'}</p></section>
  <div class="body"><ul class="list">${NAMES.map((n,i)=>`<li style="min-height:80px"><span class="ic2">${icon(ICONS[i],22)}</span><span style="flex:1"><label for="a${i}" style="font-weight:600;display:block">${n}</label><span class="dim">Alert at ${clock(s.t[i]-5)}</span></span><button class="link" data-try="${i}" aria-label="Test the ${n} alert" style="padding:0 6px">Test</button><input class="sw" type="checkbox" role="switch" id="a${i}" data-a="${i}" ${S.alerts[i]?'checked':''}></li>`).join('')}</ul>
  <p class="sample">${alertNote()}</p>${alertSetup()}<section><h2>Your data</h2><p class="sample" style="margin:4px 0 12px">Everything you enter is saved in this app on this phone. Copy it as a code to keep a backup or move to a new phone. The code holds your pay and schedule, so keep it private.</p><button class="out" id="copycode">Copy my backup code</button><button class="link" id="paste" style="width:100%">Restore from a code</button></section></div>`;
}};

const render=(top)=>{const m=$('main'),y=m.scrollTop;m.innerHTML=S.ready?draw[tab]():welcome();$('nav').hidden=!S.ready;m.scrollTop=top?0:y;
  $('nav').innerHTML=TABS.map(([id,n,p])=>`<button data-tab="${id}" ${id===tab?'aria-current="page"':''}>${icon(p)}${n}</button>`).join('');tick()};

// ---- alerts
let hide;const fired=new Set();
const notify=i=>{const d=nextShift(now()),s=d?shift(d):{t:plan(true).t};$('note').innerHTML=`<span class="ic">${icon(BELL)}</span><span><b>${NAMES[i]} at ${clock(s.t[i])}</b><span class="dim">${['Your shift starts','Lunch starts','Lunch ends','Your shift ends'][i]} in 5 minutes. Use your computer.</span></span>`;$('note').classList.add('on');clearTimeout(hide);hide=setTimeout(()=>$('note').classList.remove('on'),7000)};

let sig='';
const tick=()=>{
  const n=now(),t=mid(n),s=shift(t),p=punches(t),m=(n-+t)/6e4;
  if(S.ready&&s.on)s.t.forEach((x,i)=>{const w=at(t,x-5),k=key(t)+i+x;if(S.alerts[i]&&p[i]==null&&n>=w&&n<w+6e4&&!fired.has(k)){fired.add(k);notify(i)}});
  if(!S.ready||tab!=='today')return;
  const v=look(),g=[v.d&&+v.d,v.i,v.live,v.done,soon(v)].join();
  if(sig!==g){sig=g;return render()}
  if(v.d){const due=at(v.d,v.s.t[v.i]),late=n>=due;
    $('lead').textContent=v.live?HEADS[v.i]+(late?' was':' in'):'Next shift in';
    $('cd').textContent=fmt(due-n);
    $('sub').textContent=(late?'ago, at ':v.live?'at ':say(v.d,{weekday:'long'})+' at ')+clock(v.s.t[v.i]);
    const a=v.live?Math.floor(m):v.s.t[0],k=a+'|'+v.s.t;if($('arc').dataset.k!==k){$('arc').dataset.k=k;$('arc').innerHTML=dial(v.s,a)}}
  const w=workedNow(p,Math.floor(m));$('wk').textContent=Math.floor(w/60)+'h '+String(w%60).padStart(2,'0')+'m';$('er').textContent=usd(cents(Math.min(480,w)/60*S.rate+Math.max(0,w-480)/60*S.otr));
};

// ---- edit a day
let ed=null,job=0;
const row=(id,label,input,note='')=>`<div class="f" id="r-${id}"><span><label for="${id}">${label}</label>${note&&`<small>${note}</small>`}</span>${input}</div>`;
const sw=(id,on)=>`<input class="sw" type="checkbox" role="switch" id="${id}" ${on?'checked':''}>`;
const time=(id,v)=>`<input type="time" id="${id}" value="${v==null?'':hhmm(v)}">`;
const openDay=(d,draft)=>{ed=d;const s=draft??(x=>({...x,t:x.base}))(shift(d)),wd=say(d,{weekday:'long'}),u=usual(d);
  $('sheet').innerHTML=`<form id="form" novalidate><h2 tabindex="-1" autofocus style="font-size:23px;margin-bottom:8px;outline:0">${say(d,{weekday:'long',month:'long',day:'numeric'})}</h2>
  ${row('dt','Date',`<input type="date" id="dt" value="${key(d)}">`)}
  <div class="seg three">${[['work','Work'],['off','Day off'],['hol','Paid holiday']].map(([v,n])=>`<label><input type="radio" name="k" value="${v}" ${s.k===v?'checked':''}>${n}</label>`).join('')}</div>
  <div id="g-work">${NAMES.map((n,i)=>row('t'+i,n,time('t'+i,s.t[i]))).join('')}
  ${row('ot','Overtime hours',`<input type="number" inputmode="decimal" id="ot" min="0" max="12" step="0.25" value="${s.ot||''}" placeholder="0">`,'Added on top of the times above')}
  ${row('otw','When',`<select id="otw"><option value="after">After shift</option><option value="before" ${s.otw==='before'?'selected':''}>Before shift</option></select>`)}</div>
  ${row('pd','Paid day off',sw('pd',s.ph>0),'Vacation, sick or personal time')}
  ${row('ph','Hours paid',`<input type="number" inputmode="decimal" id="ph" min="0" max="24" step="0.25" value="${s.ph||(u.on?span(u.t):8)}">`)}
  ${row('thru','Last day off',`<input type="date" id="thru" value="${s.thru??key(d)}" min="${key(d)}">`,'For more than one day in a row')}
  ${row('ap','Appointment',sw('ap',s.ap))}
  <div id="g-ap">${row('an','What is it',`<input type="text" id="an" maxlength="40" value="${esc(s.ap?.n??'')}" placeholder="Dentist">`)}${row('aa','From',time('aa',s.ap?.a))}${row('ab','To',time('ab',s.ap?.b))}${row('aw','Unpaid time away from work',sw('aw',s.ap?.away))}</div>
  <div class="seg" id="g-scope"><label><input type="radio" name="scope" value="day" ${draft?.every?'':'checked'}>Only this day</label><label><input type="radio" name="scope" value="every" ${draft?.every?'checked':''}>Every ${wd}</label></div>
  <p id="err" role="alert"></p><button class="go" style="margin-top:6px">Save day</button>${S.days[key(d)]?`<button type="button" id="reset" class="link" style="width:100%">Back to my usual ${wd}</button>`:''}<button type="button" id="cancel" class="link" style="width:100%">Cancel</button></form>`;
  parts();if(!$('sheet').open)$('sheet').showModal()};
const pick=n=>document.querySelector(`#form [name=${n}]:checked`).value;
// Show only the fields that fit the kind of day.
const parts=()=>{const k=pick('k'),h=(id,on)=>{$(id).hidden=!on};h('g-work',k==='work');h('r-otw',+$('ot').value>0);h('r-pd',k==='off');h('r-ph',k==='hol'||k==='off'&&$('pd').checked);h('r-thru',k==='off');h('g-ap',$('ap').checked);h('r-aw',k==='work');h('g-scope',k!=='hol')};
const draftOf=()=>{const k=pick('k');return{k,on:k==='work',t:[0,1,2,3].map(i=>mins($('t'+i).value)),ot:Math.max(0,+$('ot').value||0),otw:$('otw').value,ph:k==='hol'||k==='off'&&$('pd').checked?Math.min(24,Math.max(0,+$('ph').value||0)):0,thru:$('thru').value,ap:$('ap').checked?{n:$('an').value.trim(),a:mins($('aa').value),b:mins($('ab').value),away:$('aw').checked}:null,every:pick('scope')==='every'}};
$('sheet').addEventListener('submit',e=>{e.preventDefault();if(!ed)return;const f=draftOf(),bad=m=>{$('err').textContent=m;$('err').scrollIntoView({block:'nearest'})},w=f.k==='work';
  if(w&&f.t.some((v,i)=>v==null||i&&v<=f.t[i-1]))return bad('Each time needs to be later than the one above it.');
  if(w&&f.ot&&(f.otw==='before'?f.t[0]-f.ot*60<0:f.t[3]+f.ot*60>1439))return bad('Overtime has to start and end on the same day.');
  if(f.ap&&(f.ap.a==null||f.ap.b==null||f.ap.b<=f.ap.a))return bad('The appointment needs a start and a later end.');
  if(f.ap)f.ap.away=f.ap.away&&w;
  const t=w?f.t:usual(ed).t,x={k:f.k,t,...(w&&f.ot?{ot:f.ot,otw:f.otw}:{}),...(f.ph?{ph:f.ph}:{}),...(f.ap?{ap:f.ap}:{})};
  if(f.every&&f.k!=='hol'){S.week=S.week.map((o,i)=>i===ed.getDay()?{on:w,t}:o);if(x.ot||x.ph||x.ap)S.days[key(ed)]=x;else delete S.days[key(ed)]}
  else{S.days[key(ed)]=x;if(f.k==='off'&&f.thru>key(ed))for(let i=1;i<=60;i++){const d=mid(ed,i);if(key(d)>f.thru)break;if(usual(d).on)S.days[key(d)]={k:'off',t:usual(d).t,...(f.ph?{ph:f.ph}:{})}}}
  done(ed)});
const done=d=>{week=Math.round((num(mid(d,-d.getDay()))-num(mid(Date.now(),-new Date().getDay())))/7);save();$('sheet').close();render()};
$('sheet').addEventListener('input',e=>{if(ed&&e.target.id!=='dt')parts()});
$('sheet').addEventListener('change',e=>{if(!ed)return;if(e.target.id==='dt'&&/^\d{4}-/.test(e.target.value)){const[y,m,d]=e.target.value.split('-').map(Number);openDay(new Date(y,m-1,d))}else parts()});
$('sheet').addEventListener('close',()=>{ed=null;job++});
$('sheet').addEventListener('click',e=>{if(e.target.id==='reset'){delete S.days[key(ed)];done(ed)}else if(e.target.id==='cancel'||e.target===$('sheet'))$('sheet').close()});

// ---- upload a holiday list: read it, let the person check it, then save
const showSheet=html=>{ed=null;$('sheet').innerHTML=html;if(!$('sheet').open)$('sheet').showModal();$('sheet').scrollTop=0};
const title=t=>`<h2 tabindex="-1" autofocus style="font-size:23px;margin-bottom:8px;outline:0">${t}</h2>`;
const WHY={type:'I can’t read that kind of file. Try a photo, a screenshot, a PDF, a Word .docx or a text file.',big:'That file is over 40 MB. Try a screenshot of the page with the holidays.',load:'The text reader didn’t load. Check your connection and try again.'};
const askText=(text,msg)=>`<section><h2>${msg}</h2><p class="sample" style="margin-top:4px">Fix or type the dates here, one holiday on each line, such as New Year’s Day January 1, 2027.</p><textarea id="raw" aria-label="Text from the file">${esc(text)}</textarea><button type="button" class="out" id="again" style="margin-top:8px">Find dates in this text</button></section>`;
const review=(text,old=0)=>{const{found,past}=Reader.parse(text);
  if(!found.length)return showSheet(title('No upcoming holidays found')+`<p class="dim" style="margin-bottom:16px">${past?'Every date in it has already passed.':text.trim()?'I could read some text but no dates.':'I couldn’t read any text. A sharper, straight-on photo may work.'}</p>`+askText(text,'Text from your file')+'<button type="button" id="cancel" class="link" style="width:100%">Cancel</button>');
  showSheet(title('Check your holidays')+`<p class="dim">Untick anything you don’t get off with pay, and fix any wrong date.${past?` ${past} past ${past===1?'date was':'dates were'} left out.`:''}</p>
  <form id="hform" novalidate style="margin-top:12px">${found.map((f,i)=>`<div class="hrow"><input type="checkbox" id="c${i}" data-i="${i}" aria-label="Add ${esc(f.name)}" ${f.on?'checked':''}><div><input type="text" id="n${i}" aria-label="Name" maxlength="60" value="${esc(f.name)}"><input type="date" id="d${i}" aria-label="Date" value="${key(f.d)}"></div><small id="s${i}"></small></div>`).join('')}
  <p id="err" role="alert"></p><button class="go" id="hsave" style="margin-top:6px"></button></form><details style="margin-top:14px"><summary class="link" style="min-height:44px;cursor:pointer">Something missing?</summary>${askText(text,'Text from your file')}</details><button type="button" id="cancel" class="link" style="width:100%">Cancel</button>`);
  const odd=found.map(f=>f.odd),sync=()=>{let n=0;found.forEach((f,i)=>{const v=$('d'+i).value,d=v&&dateOf(v);n+=$('c'+i).checked;$('s'+i).textContent=!d?'Needs a date':say(d,{weekday:'long',month:'long',day:'numeric',year:'numeric'})+(usual(d).on?'':', already a day off')+(odd[i]&&v===key(f.d)?'. The weekday in the file is different, so check this one':'')});$('hsave').textContent=n?`Add ${n} ${n===1?'holiday':'holidays'}`:'Add holidays'};
  sync();$('hform').oninput=sync;
  $('hform').onsubmit=e=>{e.preventDefault();const list=new Map();for(let i=0;i<found.length;i++)if($('c'+i).checked){const v=$('d'+i).value;if(!/^\d{4}-\d\d-\d\d$/.test(v)){$('err').textContent='One of the holidays needs a date.';return}list.set(v,$('n'+i).value.trim()||'Holiday')}
    if(!list.size){$('err').textContent='Tick at least one holiday.';return}
    for(const h of S.hols)if(!list.has(h.d)&&h.d>=key(new Date())&&shift(dateOf(h.d)).k==='hol')setHol(dateOf(h.d),false);
    S.hols=[...list].map(([d,n])=>({d,n})).sort((a,b)=>a.d<b.d?-1:1);
    // A holiday on a usual day off is listed but not counted as paid hours until it is switched on.
    for(const h of S.hols){const d=dateOf(h.d);if(usual(d).on)setHol(d,true)}
    save();$('sheet').close();render()}};
$('pickfile').addEventListener('change',async e=>{const files=[...e.target.files];e.target.value='';if(!files.length)return;
  showSheet(title('Reading your file')+'<p class="dim" id="step" aria-live="polite">Opening it</p><div class="prog"><i></i></div><button type="button" id="cancel" class="link" style="width:100%">Cancel</button>');const me=++job;
  try{const out=[];for(const f of files){out.push(await Reader.read(f,m=>{if(me===job&&$('step'))$('step').textContent=m+(files.length>1?` (file ${files.indexOf(f)+1} of ${files.length})`:'')}));if(me!==job)return}review(out.join('\n'))}
  catch(x){console.error(x);if(me!==job)return;showSheet(title('That didn’t work')+`<p class="dim" style="margin-bottom:16px">${WHY[x.message]??'I couldn’t open that file. If it has a password, remove it first, or try a screenshot.'}</p>`+askText('','Or type them in')+'<button type="button" id="cancel" class="link" style="width:100%">Close</button>')}});
$('sheet').addEventListener('click',e=>{if(e.target.id==='again')review($('raw').value)});

const go=t=>{tab=TABS.some(x=>x[0]===t)?t:'today';if(location.hash!=='#'+tab)try{history.replaceState(null,'','#'+tab)}catch(e){}render(true)};
const hours=by=>{const d=nextPay();S.hours[key(fromNum(d))]=Math.min(80,Math.max(0,check(d).h+by));save();render()};
$('app').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const x=b.dataset;
  if(b.id==='paysetup')openPay();else if(b.id==='paste')openPaste();else if(b.id==='copycode')copyCode(b);else if(b.id==='fresh'){S.ready=true;save();go('schedule')}
  else if(b.id==='pon')turnOn(b);else if(b.id==='ptest')testPush(b);else if(b.id==='poff'){if(confirm('Turn off reminders?')){b.disabled=true;Push.off().then(ok=>{if(!ok&&$('pmsg'))$('pmsg').textContent=PWHY.later})}}
  else if(x.tab)go(x.tab);else if(x.day)openDay(new Date(+x.day));else if(x.try)notify(+x.try);
  else if(b.id==='prev'){week--;render()}else if(b.id==='fwd'){week++;render()}else if(b.id==='this'){week=0;render()}
  else if(b.id==='up')$('pickfile').click();else if(b.id==='unlist'){for(const h of S.hols)if(shift(dateOf(h.d)).k==='hol')setHol(dateOf(h.d),false);S.hols=[];save();render()}
  else if(b.id==='add')openDay(mid(Date.now()));else if(b.id==='sched'){delete S.hours[key(fromNum(nextPay()))];save();render()}
  else if(b.id==='less')hours(-1);else if(b.id==='plus')hours(1);else if(b.id==='note')b.classList.remove('on')});
$('main').addEventListener('change',e=>{const x=e.target.dataset;
  if(x.a){S.alerts=S.alerts.map((v,i)=>i===+x.a?e.target.checked:v);save()}
  if(x.h){setHol(new Date(+x.h),e.target.checked);save();render()}
  if(e.target.id==='otr'){const v=+e.target.value;if(v>0)S.otr=Math.min(500,cents(v));save();render()}
  if(e.target.id==='lag'){S.lag=+e.target.value;save();render()}
  if(x.p){const v=look();setPunch(v.done?v.today:v.d,+x.p,mins(e.target.value));sig='';render()}});
addEventListener('hashchange',()=>go(location.hash.slice(1)));
// ---- pay setup, setup codes and reminders
const openPay=()=>{showSheet(title('Your pay')+`<form id="pform" novalidate>${row('prate','Hourly pay',`<input type="number" inputmode="decimal" id="prate" min="0" max="500" step="0.01" value="${S.rate||''}" placeholder="0.00">`)}
  ${row('pday','A payday',`<input type="date" id="pday" value="${S.pay0}">`,'Your last one. Checks count every 2 weeks from it')}
  ${row('pgross','Total gross on that check',`<input type="number" inputmode="decimal" id="pgross" min="0" step="0.01" value="${S.gross0||''}" placeholder="0.00">`,'Optional, all checks so far')}
  ${row('pextra','Extra every other check',`<input type="number" inputmode="decimal" id="pextra" min="0" step="0.01" value="${S.extra||''}" placeholder="0.00">`,'Such as phone or internet money')}
  ${row('pnext','The check after that payday has it',sw('pnext',S.extraNext))}
  <p id="err" role="alert"></p><button class="go" style="margin-top:6px">Save pay</button><button type="button" id="cancel" class="link" style="width:100%">Cancel</button></form>`);
  $('pform').onsubmit=e=>{e.preventDefault();const v=i=>Math.max(0,cents(+$(i).value||0)),rate=v('prate'),d=$('pday').value;
    if(!(rate>0&&rate<=500))return $('err').textContent='Enter your hourly pay.';
    if(!/^\d{4}-/.test(d)||dateOf(d)>new Date()||num(new Date())-num(dateOf(d))>400)return $('err').textContent='Enter a payday from the past year.';
    if(!S.otr||S.otr===cents(S.rate*1.5))S.otr=cents(rate*1.5);
    if(d!==S.pay0)S.paid=S.paid.filter(p=>!p.est&&p.d<=d);
    Object.assign(S,{rate,pay0:d,gross0:v('pgross'),extra:v('pextra'),extraNext:$('pnext').checked});save();keepPaid();$('sheet').close();render()}};
const openPaste=()=>{showSheet(title('Paste your code')+`<p class="dim">It starts with WT1.${S.ready?' This replaces everything in the app now.':''}</p><form id="cform"><textarea id="raw" class="box" aria-label="Code" autocapitalize="off" autocorrect="off" spellcheck="false" style="margin-top:12px"></textarea><p id="err" role="alert"></p><button class="go" style="margin-top:6px">Use this code</button><button type="button" id="cancel" class="link" style="width:100%">Cancel</button></form>`);
  $('cform').onsubmit=e=>{e.preventDefault();const o=fromCode($('raw').value);if(!o)return $('err').textContent='That code isn’t complete. Copy all of it and paste again.';S={...o,ready:true};save();keepPaid();$('sheet').close();go('today')}};
const copyCode=async b=>{const c=toCode(S);try{await navigator.clipboard.writeText(c);b.textContent='Copied'}catch(e){showSheet(title('Your backup code')+`<p class="dim">Select all of it and copy.</p><textarea class="box" readonly aria-label="Backup code">${c}</textarea><button type="button" id="cancel" class="link" style="width:100%">Done</button>`)}};
const turnOn=async b=>{b.disabled=true;$('pmsg').textContent='Connecting';const why=await Push.on($('purl').value);if(why&&$('pmsg')){$('pmsg').textContent=PWHY[why];b.disabled=false}else render()};
const testPush=async b=>{b.disabled=true;$('pmsg').textContent='Sending';const ok=await Push.test();if($('pmsg'))$('pmsg').textContent=ok?'Lock your phone now to see it.':PWHY.later;b.disabled=false};
const start=()=>{if(S.ready)keepPaid();Push.start(alertPlan,()=>{if(S.ready&&!$('sheet').open&&document.activeElement?.tagName!=='INPUT')render()});go(location.hash.slice(1));setInterval(tick,250);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){if(S.ready)keepPaid();if(!$('sheet').open&&document.activeElement?.tagName!=='INPUT')render()}});
  if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.error(e));navigator.storage?.persist?.().catch(()=>{})};
start();
}
