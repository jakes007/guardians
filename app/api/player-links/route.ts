import {currentAdmin, services} from '@/lib/guardians';

export const maxDuration=60;

export async function GET(request:Request){
  const admin=await currentAdmin();
  if(!admin)return new Response(null,{status:403});
  const headers={'Content-Type':'text/event-stream','Cache-Control':'private, no-store, no-transform'};
  const encoder=new TextEncoder();
  let stop=()=>{};
  const stream=new ReadableStream({
    start(controller){
      let closed=false;
      let unsubscribe=()=>{};
      const heartbeat=setInterval(()=>controller.enqueue(encoder.encode(': active\n\n')),15000);
      const timeout=setTimeout(()=>finish(true),Math.min(52000,Math.max(0,admin.exp*1000-Date.now())));
      function finish(close:boolean){
        if(closed)return;
        closed=true;
        clearInterval(heartbeat);
        clearTimeout(timeout);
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
        const ids=snapshot.docs.filter(doc=>doc.get('authUid')).map(doc=>doc.id);
        controller.enqueue(encoder.encode('retry: 1000\ndata: '+JSON.stringify(ids)+'\n\n'));
      },()=>finish(true));
    },
    cancel(){stop()}
  });
  return new Response(stream,{headers});
}
