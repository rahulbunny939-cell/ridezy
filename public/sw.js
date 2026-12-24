const RIDEZY_LOGO_URL = '/favicon.svg';
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
async function display(m) {
  const eta = m.kind === 'eta';
  const tag = (eta ? 'ridezy-eta-' : 'ridezy-') + m.rideId;
  if (eta) {
    const previous = await self.registration.getNotifications({tag});
    if (m.close) { previous.forEach(n=>n.close()); return; }
    if (previous.some(n=>n.data?.minutes===m.minutes)) return;
  }
  await self.registration.showNotification(eta ? 'Ridezy · ~'+m.minutes+' mins away' : m.title,{
    body:eta?'Host is heading to your pickup · Tap for live map':m.body,
    icon:RIDEZY_LOGO_URL,badge:RIDEZY_LOGO_URL,tag,renotify:!eta,silent:eta,
    requireInteraction:eta,data:{minutes:m.minutes, booking:m.booking, panel:eta?'heading':m.panel}
  });
}
self.addEventListener('message',e=>{
  if (['eta','alert'].includes(e.data?.kind)) e.waitUntil(display(e.data));
});
self.addEventListener('notificationclick',e=>{
  const {booking,panel}=e.notification.data||{};
  if(!e.notification.tag.startsWith('ridezy-eta-')) e.notification.close();
  const url='/trips?'+new URLSearchParams({booking:booking||'',panel:panel||''});
  e.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const app=windows.find(w=>new URL(w.url).origin===self.location.origin);
    if(app){await app.focus();app.postMessage({kind:'open-trip',booking,panel});}
    else await self.clients.openWindow(url);
  })());
});
