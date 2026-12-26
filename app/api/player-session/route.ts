import {currentPlayer,services} from '@/lib/guardians';
import {digest} from '@/lib/admin-security';
import {findMemberGrant,memberIdleDeadline} from '@/lib/member-session-policy';

export const maxDuration = 300;

export async function GET(request:Request){
  const headers={'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform'};
  let player:Awaited<ReturnType<typeof currentPlayer>>;
  try{player=await currentPlayer(true)}catch{return new Response(null,{status:503,headers})}
  if(!player) return new Response('data: ended\n\n',{headers});
  const {db}=services();
  const encoder=new TextEncoder();
  let stop=()=>{};
  let cancelled=false;
  const stream=new ReadableStream({
    start(controller){
      let closed=false;
      let unsubscribe=()=>{};
      const send=(value:string)=>controller.enqueue(encoder.encode('data: '+value+'\n\n'));
      const heartbeat=setInterval(()=>{if(!closed)send('active')},15000);
      const timeout=setTimeout(()=>stop(),240000);
      let verifying=false;
      const recheck=setInterval(async()=>{
        if(closed||verifying)return;verifying=true;
        try{const current=await currentPlayer(true);if(!current||current.uid!==player.uid||current.sessionHash!==player.sessionHash)finish(true)}
        catch{stop()}finally{verifying=false}
      },52000);
      let expiry=setTimeout(()=>finish(true),Math.max(0,player.sessionIdleExpiresAt-Date.now()));
      function finish(ended=false){
        if(closed)return;
        closed=true;
        unsubscribe();
        clearInterval(heartbeat);clearTimeout(timeout);clearTimeout(expiry);clearInterval(recheck);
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
        const grant=findMemberGrant(row.get('sessions'),player.sessionHash,Date.now());
        if(row.get('playerId')!==player.playerId||!grant)finish(true);
        else{clearTimeout(expiry);expiry=setTimeout(()=>finish(true),Math.max(0,memberIdleDeadline(grant)-Date.now()));send('active')}
      },()=>stop());
    },
    cancel(){cancelled=true;stop()}
  });
  return new Response(stream,{headers});
}
