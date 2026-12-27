const ICON = '/icons/icon-192.png', BADGE = '/icons/badge-96.png';
const APP_PAGES = /^\/(find|offer|trips|profile|admin)/;
const APPLE = /safari/i.test(self.navigator.userAgent) && !/chrome|chromium|android/i.test(self.navigator.userAgent);
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
const appWindows = async () => (await self.clients.matchAll({type:'window',includeUncontrolled:true}))
  .filter(w=>new URL(w.url).origin===self.location.origin);

async function display(m) {
  const eta = m.kind === 'eta';
  const tag = eta ? 'ridezy-eta-' + m.rideId : 'ridezy-' + (m.event || 'app') + '-' + (m.tag || Date.now());
  if (eta) {
    const previous = await self.registration.getNotifications({tag});
    if (m.close) { previous.forEach(n=>n.close()); return; }
    if (previous.some(n=>n.data?.minutes===m.minutes)) return;
  }
  await self.registration.showNotification(eta ? 'Ridezy · ~'+m.minutes+' mins away' : m.title,{
    body:eta?'Host is heading to your pickup · Tap for live map':m.body,
    icon:ICON,badge:BADGE,tag,renotify:!eta,silent:eta,
    requireInteraction:eta,data:{minutes:m.minutes, booking:m.booking, event:eta?'heading':m.event}
  });
}
self.addEventListener('message',e=>{
  if (['eta','alert'].includes(e.data?.kind)) e.waitUntil(display(e.data));
});
// From the server, whether or not Ridezy is open.
self.addEventListener('push',e=>e.waitUntil((async()=>{
  let m; try { m=e.data.json(); } catch { m={title:'Ridezy',body:'You have a new alert.'}; }
  const looking=(await appWindows()).filter(w=>w.visibilityState==='visible' && APP_PAGES.test(new URL(w.url).pathname));
  looking.forEach(w=>w.postMessage({kind:'refresh'}));
  // The open page shows it. Apple stops alerts from apps that don't always show one, so there it appears in both.
  if (!looking.length || APPLE) await display(m);
})()));
self.addEventListener('notificationclick',e=>{
  const {booking,event}=e.notification.data||{};
  if(!e.notification.tag.startsWith('ridezy-eta-')) e.notification.close();
  const url=event==='admin'?'/admin':booking?'/trips?'+new URLSearchParams({booking,panel:event||''}):'/find#alerts';
  e.waitUntil((async()=>{
    const app=(await appWindows()).find(w=>APP_PAGES.test(new URL(w.url).pathname));
    if(app){await app.focus();app.postMessage({kind:'open-trip',booking,event});}
    else await self.clients.openWindow(url);
  })());
});
