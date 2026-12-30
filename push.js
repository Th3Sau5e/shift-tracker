// Keeps the reminder service in step with the schedule. Only alert times go there: no pay, names or places.
const Push=(()=>{
const KEY='work-tracker-push',load=()=>{try{return JSON.parse(localStorage.getItem(KEY))??{}}catch(e){return{}}};
let wired=false,P=load(),busy=null,again=false,timer,planOf=()=>[],changed=()=>{};
const put=o=>{P={...P,...o};try{localStorage.setItem(KEY,JSON.stringify(P))}catch(e){}changed()};
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const call=async(path,method='GET',body,keepalive=false)=>{const r=await fetch(P.url+path,{method,keepalive,headers:body?{'Content-Type':'application/json'}:{},body:body&&JSON.stringify(body)});if(!r.ok)throw Object.assign(new Error('status'),{status:r.status});return r.json()};
const supported=()=>'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
const subscribe=async()=>{const reg=await navigator.serviceWorker.ready,key=bytes(P.key),old=await reg.pushManager.getSubscription();
  if(old){const k=old.options?.applicationServerKey&&new Uint8Array(old.options.applicationServerKey);if(!k||k.length===key.length&&k.every((v,i)=>v===key[i]))return old;await old.unsubscribe()}
  return reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key})};
// Sends the coming alerts if anything is different from last time.
const run=async quick=>{if(!P.on)return;
  if(Notification.permission!=='granted')return put({err:'denied'});
  const alerts=planOf(),sub=(quick&&P.sub)||JSON.parse(JSON.stringify(await subscribe())),sig=JSON.stringify([sub.endpoint,alerts]);
  if(sig===P.sig&&!P.err)return;
  await call('/phone/'+P.id,'PUT',{subscription:{endpoint:sub.endpoint,keys:sub.keys},alerts,sent:Date.now()},quick);
  put({sig,sub,err:null,until:alerts.at(-1)?.at??null})};
const sync=quick=>{clearTimeout(timer);if(busy){again=true;return busy}
  return busy=run(quick).catch(e=>{console.error(e);put({err:'later'})}).finally(()=>{busy=null;if(again){again=false;sync()}})};
const clean=u=>{try{const x=new URL(/^https?:/.test(u.trim())?u.trim():'https://'+u.trim());return x.origin}catch(e){return null}};
return{supported,
  start(plan,onChange){planOf=plan;changed=onChange;if(!P.on)return;sync();if(wired)return;wired=true;
    addEventListener('saved',()=>{clearTimeout(timer);timer=setTimeout(sync,1200)});addEventListener('online',()=>sync());
    document.addEventListener('visibilitychange',()=>sync(document.visibilityState==='hidden'))},
  get state(){return P},
  // Asks for permission first: iPhone only shows that question right after a tap.
  async on(url){if(!supported())return'support';const u=clean(url);if(!u)return'url';
    const ok=await Notification.requestPermission();if(ok!=='granted')return'denied';
    const was=P;P={...P,url:u};let k;try{k=await call('/key')}catch(e){P=was;return'url'}
    if(k?.service!=='work-tracker-reminders'){P=was;return'url'}
    put({key:k.key,id:P.id??Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join(''),on:true,sig:null,err:null});
    await sync();if(P.err){put({on:false});return'later'}
    this.start(planOf,changed);return null},
  async off(){try{await call('/phone/'+P.id,'DELETE')}catch(e){put({err:'later'});return false}
    try{await(await(await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe()}catch(e){}put({on:false,sig:null,sub:null,until:null,err:null});return true},
  async test(){try{await sync();await call(`/phone/${P.id}/test`,'POST');return true}catch(e){return false}}};
})();
