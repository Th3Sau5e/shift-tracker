// Keeps a copy of the app so that it opens offline, and shows reminders. What the person enters isn't kept here.
const NAME='work-tracker-1',CORE=['./','app.css','app.js','push.js','reader.js','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(CORE.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(l=>Promise.all(l.filter(n=>n.startsWith('work-tracker-')&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
// The app's files come from the internet when it answers quickly, so updates arrive by themselves. The big text reader is kept after its first use.
const wait=ms=>new Promise((_,no)=>setTimeout(()=>no(new Error('slow')),ms));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin)return;
  e.respondWith((async()=>{const c=await caches.open(NAME),old=await c.match(e.request,{ignoreSearch:true});if(old&&u.pathname.includes('/lib/'))return old;
    const net=fetch(e.request,{cache:'no-cache'}).then(async r=>{if(r.ok)await c.put(u.origin+u.pathname,r.clone());return r});if(!old)return net;
    net.catch(()=>{});try{const r=await Promise.race([net,wait(2500)]);return r.ok?r:old}catch(x){return old}})())});
self.addEventListener('push',e=>{let n;try{n=e.data.json().notification}catch(x){}n??={title:'Work Tracker',body:'Check your next clock time.'};
  e.waitUntil(self.registration.showNotification(n.title,{body:n.body,tag:n.tag,lang:'en',icon:'icon-192.png'}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(l=>l[0]?l[0].focus():self.clients.openWindow('./')))});
