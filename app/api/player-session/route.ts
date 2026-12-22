import {cookies} from 'next/headers';
import {currentPlayer,memberCookieName,services} from '@/lib/guardians';
import {digest} from '@/lib/admin-security';

export const maxDuration = 60;

export async function GET(request:Request){
  const headers={'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform'};
  const player=await currentPlayer();
  const session=(await cookies()).get(memberCookieName)?.value;
  if(!player || !session) return new Response('data: ended\n\n',{headers});
  const {db,auth}=services();
  const {exp}=await auth.verifySessionCookie(session);
  const encoder=new TextEncoder();
  let stop=()=>{};
  let cancelled=false;
  const stream=new ReadableStream({
    start(controller){
      let closed=false;
      let unsubscribe=()=>{};
      const send=(value:string)=>controller.enqueue(encoder.encode('data: '+value+'\n\n'));
      const heartbeat=setInterval(()=>{if(!closed)send('active')},15000);
      const timeout=setTimeout(()=>stop(),52000);
      const expiry=setTimeout(()=>finish(true),Math.max(0,exp*1000-Date.now()));
      function finish(ended=false){
        if(closed)return;
        closed=true;
        unsubscribe();
        clearInterval(heartbeat);clearTimeout(timeout);clearTimeout(expiry);
        request.signal.removeEventListener('abort',stop);
        if(cancelled)return;
        if(ended)send('ended');
        controller.close();
      }
      stop=()=>finish();
      if(request.signal.aborted)return stop();
      request.signal.addEventListener('abort',stop,{once:true});
      // One listener for this player's link, with no score or ledger reads.
      unsubscribe=db.doc('playerAuthIndex/'+digest(player.uid)).onSnapshot(row=>{
        if(closed)return;
        if(row.get('playerId')!==player.playerId)finish(true);
        else send('active');
      },()=>stop());
    },
    cancel(){cancelled=true;stop()}
  });
  return new Response(stream,{headers});
}
