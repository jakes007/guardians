import {randomBytes,randomInt} from 'node:crypto';
import {services} from '@/lib/guardians';
import {allowAttempt,digest,sameOrigin} from '@/lib/admin-security';
import {advance,startTarget,practiceTargets,type Race} from '@/lib/practice';

type Room=Race & {keys:string[]};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
const visible=({target,wins,winner,expires}:Race)=>({target,wins,winner,expires});
export async function POST(request:Request){
  if(!await sameOrigin()||!request.headers.get('content-type')?.startsWith('application/json'))return reply({},403);
  try{
    const raw=await request.text();
    if(raw.length>1024)return reply({},400);
    const {action,code,token,target,visits,roomTarget,backend}=JSON.parse(raw);
    // Old clients omit the explicit starting target and still begin at 171.
    const selected=roomTarget===undefined?startTarget:roomTarget;
    if(action==='create'&&!practiceTargets.includes(selected))return reply({error:'Choose a valid practice target.'},400);
    if(action==='join'&&(typeof code!=='string'||!/^\d{4}$/.test(code)))return reply({error:'Enter the four-digit room code.'},400);
    const db=services().db,rooms=db.collection('practiceRooms');
    const now=Date.now();
    if(action==='create'||action==='join'){
      const ip=(request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for'))?.split(',')[0]||'unknown';
      if(!await allowAttempt('practice:'+ip,20))return reply({error:'Too many room requests. Try again later.'},429);
    }
    if(process.env.GUARDIANS_SERVER_CREDENTIAL){
      const {viewerDatabaseUrl}=await import('@/lib/viewer-presence');
      if(viewerDatabaseUrl()){
        const validCode=typeof code==='string'&&/^\d{4}$/.test(code),validToken=typeof token==='string'&&/^[a-f0-9]{48}$/.test(token);
        const {createRealtimeRoom,realtimeRoomAction}=await import('@/lib/practice-realtime');
        if(action==='create'){
          const result=await createRealtimeRoom(selected,async code=>{const previous=await rooms.doc(digest(code)).get();return previous.exists&&previous.get('expires')>now});
          return reply(result,'error' in result?503:200);
        }
        if(validCode&&(action==='join'||validToken)){
          const result=await realtimeRoomAction(action,code,token,target,visits);
          if(result)return reply(result,'error' in result?action==='read'?410:400:200);
          if(backend==='realtime')return reply({error:'Room closed.'},410);
        }
      }
    }
    if(action==='create'){
      // Remove abandoned rooms in small batches. A normal host exit deletes immediately.
      const stale=await rooms.where('expires','<=',now).limit(8).select().get();
      if(stale.size){
        const batch=db.batch();
        stale.forEach(d=>batch.delete(d.ref,{lastUpdateTime:d.updateTime}));
        await batch.commit().catch(()=>undefined);
      }
      const token=randomBytes(24).toString('hex');
      const room:Room={target:selected,winner:0,wins:[0,0,0],expires:now+3*3600000,keys:[digest(token)]};
      // Create atomically rather than checking for a code and then overwriting
      // a room. Retry only on a collision, with no extra reads.
      for(let attempt=0;attempt<8;attempt++){
        const code=String(randomInt(1000,10000));
        try{await rooms.doc(digest(code)).create(room);return reply({...visible(room),code,token,board:1})}
        catch(error){const reason=(error as {code?:number|string}).code;if(reason!==6&&reason!=='already-exists'&&reason!=='ALREADY_EXISTS')throw error}
      }
      return reply({error:'No room code available. Try again.'},503);
    }
    // Already-connected legacy eight-digit rooms keep working until they expire.
    if(typeof code!=='string'||!/^\d{4}(?:\d{4})?$/.test(code))return reply({error:'Enter the four-digit room code.'},400);
    const ref=rooms.doc(digest(code));
    if(action!=='join'&&(typeof token!=='string'||!/^([a-f0-9]{48})$/.test(token)))return reply({},403);
    if(action==='read'){
      const room=(await ref.get()).data() as Room|undefined;
      if(!room||room.expires<=now||!room.keys.includes(digest(token)))return reply({error:'Room closed.'},410);
      return reply(visible(room));
    }
    const result=await db.runTransaction(async tx=>{
      const room=(await tx.get(ref)).data() as Room|undefined;
      if(!room||room.expires<=now)return {error:'Room not found or expired.'};
      if(action==='join'){
        const index=room.keys.indexOf('')<0?room.keys.length:room.keys.indexOf('');
        if(index>=3)return {error:'All three boards are in use.'};
        const secret=randomBytes(24).toString('hex');
        room.keys[index]=digest(secret);
        tx.update(ref,{keys:room.keys});
        return {...visible(room),code,token:secret,board:index+1};
      }
      const board=room.keys.indexOf(digest(token))+1;
      if(!board)return {error:'Board disconnected.'};
      if(action==='leave'){
        if(board===1)tx.delete(ref);
        else {room.keys[board-1]='';tx.update(ref,{keys:room.keys})}
        return {left:true};
      }
      if(action!=='finish'||!room.target)return visible(room);
      const next=advance(room,target,board,visits);
      if(next!==room)tx.update(ref,visible(next));
      return visible(next);
    });
    return reply(result,'error' in result?400:200);
  }catch{return reply({error:'Connection interrupted. Try again.'},503)}
}
