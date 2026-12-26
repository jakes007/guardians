import {currentAdmin,services} from '@/lib/guardians';
import {readLoginNotices,loginNoticeKey,loginNoticeWindowMs} from '@/lib/player-login-notice';
import {validLoginTime} from '@/lib/player-login';

export const maxDuration=300;
export async function GET(request:Request){
  const admin=await currentAdmin();
  if(!admin)return new Response(null,{status:403});
  const now=Date.now(),requested=Number(new URL(request.url).searchParams.get('since'));
  const since=Math.max(now-loginNoticeWindowMs,validLoginTime(requested)?Math.min(now,requested):now);
  const encoder=new TextEncoder();
  let stop=()=>{};
  const stream=new ReadableStream({
    start(controller){
      let closed=false,unsubscribe=()=>{};
      const sent=new Set<string>();
      const heartbeat=setInterval(()=>{if(!closed)controller.enqueue(encoder.encode(': active\n\n'))},15000);
      const timeout=setTimeout(()=>finish(true),Math.min(240000,Math.max(0,admin.exp*1000-Date.now())));
      let verifying=false;
      const recheck=setInterval(async()=>{if(closed||verifying)return;verifying=true;try{const current=await currentAdmin();if(!current||current.uid!==admin.uid)finish(true)}catch{finish(true)}finally{verifying=false}},52000);
      function finish(close:boolean){
        if(closed)return;
        closed=true;clearInterval(heartbeat);clearTimeout(timeout);clearInterval(recheck);unsubscribe();
        request.signal.removeEventListener('abort',stop);
        if(close)controller.close();
      }
      stop=()=>finish(false);
      if(request.signal.aborted)return finish(true);
      request.signal.addEventListener('abort',stop,{once:true});
      // One small recent-login query, not the entire registry. No event writes,
      // polling, player heartbeat, or additional read for the name.
      unsubscribe=services().db.collection('players').where('lastLoginAt','>',since).orderBy('lastLoginAt','desc').limit(100).onSnapshot(snapshot=>{
        if(closed)return;
        const fresh=readLoginNotices(snapshot.docs,since).filter(notice=>{const key=loginNoticeKey(notice);if(sent.has(key))return false;sent.add(key);return true});
        if(fresh.length)controller.enqueue(encoder.encode('retry: 1500\ndata: '+JSON.stringify(fresh)+'\n\n'));
      },()=>finish(true));
    },
    cancel(){stop()}
  });
  return new Response(stream,{headers:{'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform'}});
}
