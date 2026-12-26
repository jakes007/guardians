// Notification-only worker: no cache, fetch interception or scoring state.
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    // Legacy signals still work; never trust a payload to choose a navigation target.
    let notice;
    try{notice=event.data?.json()}catch{}
    const valid=notice?.type==='guardians-notice'&&typeof notice.title==='string'&&typeof notice.body==='string'&&
      notice.title.length<=120&&notice.body.length<=1000&&/^guardians-[a-f0-9-]{36}$/.test(notice.tag);
    await self.registration.showNotification(valid?notice.title:'Guardians',{
      body:valid?notice.body:'You have a new club update.',
      icon:'/icons/guardians-original-crest-192-v4.png',
      tag:valid?notice.tag:'guardians-club-update'
    });
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows)client.postMessage({type:'guardians-notification'});
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    // Always re-enter the guarded player route. Never interrupt a scorer/admin tab.
    const destination='/player?notification=1';
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const existing=windows.find(client=>{const url=new URL(client.url);return url.origin===self.location.origin&&url.pathname==='/player'})||
      windows.find(client=>{const url=new URL(client.url);return url.origin===self.location.origin&&url.pathname==='/auth'});
    if(existing){
      try{const moved=await existing.navigate(destination);if(moved){await moved.focus();return}}catch{}
    }
    await self.clients.openWindow(destination);
  })());
});
