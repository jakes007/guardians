// Notification-only worker: no cache, fetch interception or scoring state.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  // Only generic club alerts; never personal or financial details on a lock screen.
  event.waitUntil((async()=>{await self.registration.showNotification('Guardians',{
    body:'You have a new club update.',
    icon:'/icons/guardians-original-crest-192-v4.png',
    tag:'guardians-club-update'
  });
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows)client.postMessage({type:'guardians-notification'});
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const existing=windows.find(client=>new URL(client.url).origin===self.location.origin);
    if(existing)return existing.focus();
    return self.clients.openWindow('/home');
  })());
});
