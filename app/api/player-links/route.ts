import {currentAdmin, services} from '@/lib/guardians';
import {validLoginTime} from '@/lib/player-login';
import {readLoginNotices,loginNoticeKey,loginNoticeWindowMs} from '@/lib/player-login-notice';

export const maxDuration=300;

export async function GET(request:Request){
  const admin=await currentAdmin();
  if(!admin)return new Response(null,{status:403});
  const headers={'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform'};
  const encoder=new TextEncoder();
  let stop=()=>{};
  const stream=new ReadableStream({
    start(controller){
      let closed=false;
      const noticesSent=new Set<string>();
      let unsubscribe=()=>{};
      const heartbeat=setInterval(()=>controller.enqueue(encoder.encode(': active\n\n')),15000);
      const timeout=setTimeout(()=>finish(true),Math.min(240000,Math.max(0,admin.exp*1000-Date.now())));
      let verifying=false;
      const recheck=setInterval(async()=>{if(closed||verifying)return;verifying=true;try{const current=await currentAdmin();if(!current||current.uid!==admin.uid)finish(true)}catch{finish(true)}finally{verifying=false}},52000);
      function finish(close:boolean){
        if(closed)return;
        closed=true;
        clearInterval(heartbeat);
        clearTimeout(timeout);clearInterval(recheck);
        request.signal.removeEventListener('abort',stop);
        unsubscribe();
        if(close)controller.close();
      }
      stop=()=>finish(false);
      if(request.signal.aborted)return finish(true);
      request.signal.addEventListener('abort',stop,{once:true});
      // Only listen to linked players. The first snapshot also reconciles missed changes.
      unsubscribe=services().db.collection('players').where('linkedAt','>',0).onSnapshot(snapshot=>{
        if(closed)return;
        const linked=snapshot.docs.filter(doc=>doc.get('authUid'));
        const ids=linked.map(doc=>doc.id);
        controller.enqueue(encoder.encode('retry: 1000\ndata: '+JSON.stringify(ids)+'\n\n'));
        // Keep the existing IDs message compatible with older clients. Only
        // admin-only event-local IDs and valid timestamps enter the second event.
        const logins=Object.fromEntries(linked.flatMap(doc=>{const time=doc.get('lastLoginAt');return validLoginTime(time)?[[doc.id,time]]:[]}));
        if(Object.keys(logins).length)controller.enqueue(encoder.encode('event: login\ndata: '+JSON.stringify(logins)+'\n\n'));
        // The Players page already subscribes here. Reuse its existing read
        // for new-login notifications rather than opening a second listener.
        const fresh=readLoginNotices(linked,Date.now()-loginNoticeWindowMs).filter(notice=>{const key=loginNoticeKey(notice);if(noticesSent.has(key))return false;noticesSent.add(key);return true});
        if(fresh.length)controller.enqueue(encoder.encode('event: login-notice\ndata: '+JSON.stringify(fresh)+'\n\n'));
      },()=>finish(true));
    },
    cancel(){stop()}
  });
  return new Response(stream,{headers});
}
