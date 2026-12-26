import {randomBytes,randomInt} from 'node:crypto';
import {advance,type Race,type Visit} from './practice';
import {digest} from './admin-security';
import {privateRealtimeResponse} from './viewer-presence';
type Room=Race&{keys:string[]};
const root='practiceRooms/v1';
const visible=({target,wins,winner,expires}:Race)=>({target,wins,winner,expires});
const roomPath=(code:string)=>root+'/'+digest(code);
const request=privateRealtimeResponse;
async function snapshot(path:string){
  const res=await request(path,'GET',undefined,'',{'X-Firebase-ETag':'true'});
  if(!res.ok)throw Error('Room unavailable');
  const etag=res.headers.get('etag');if(!etag)throw Error('Missing room revision');
  return {room:await res.json() as Room|null,etag};
}
async function change(path:string,etag:string,value:Room|null){
  const res=await request(path,value===null?'DELETE':'PUT',value??undefined,'',{'If-Match':etag});
  if(res.status===412)return false;
  if(!res.ok)throw Error('Room unavailable');return true;
}
// A room expires, never grows a visit log, and can be atomically replaced after expiry.
// Legacy Firestore codes remain available during their original 3-hour lifetime.
export async function createRealtimeRoom(target:number,legacyOccupied:(code:string)=>Promise<boolean>){
  const now=Date.now(),token=randomBytes(24).toString('hex');
  const room:Room={target,winner:0,wins:[0,0,0],expires:now+3*3600000,keys:[digest(token)]};
  for(let i=0;i<8;i++){
    const code=String(randomInt(1000,10000));
    const path=roomPath(code),old=await snapshot(path);
    if(old.room&&old.room.expires>now)continue;
    if(await legacyOccupied(code))continue;
    if(await change(path,old.etag,room))return {...visible(room),code,token,board:1,backend:'realtime' as const};
  }
  return {error:'No room code available. Try again.'};
}
// A missing node may belong to a pre-deployment Firestore room. An explicit new
// client never falls back to Firestore for its own expired/disconnected room.
export async function realtimeRoomAction(action:string,code:string,token:string|undefined,target:number,visits:Visit[]){
  const path=roomPath(code);
  if(action==='read'){
    const res=await request(path);if(!res.ok)throw Error('Room unavailable');
    const room=await res.json() as Room|null;if(!room)return null;
    if(room.expires<=Date.now()||!token||!room.keys.includes(digest(token)))return {error:'Room closed.'};
    return visible(room);
  }
  for(let attempt=0;attempt<6;attempt++){
    const {room,etag}=await snapshot(path);if(!room)return null;
    if(room.expires<=Date.now()){await change(path,etag,null);return {error:'Room not found or expired.'}}
    if(action==='join'){
      const free=room.keys.indexOf(''),index=free<0?room.keys.length:free;
      if(index>=3)return {error:'All three boards are in use.'};
      const secret=randomBytes(24).toString('hex');room.keys[index]=digest(secret);
      if(await change(path,etag,room))return {...visible(room),code,token:secret,board:index+1,backend:'realtime' as const};
      continue;
    }
    const board=token?room.keys.indexOf(digest(token))+1:0;if(!board)return {error:'Board disconnected.'};
    if(action==='leave'){
      if(board!==1)room.keys[board-1]='';
      if(await change(path,etag,board===1?null:room))return {left:true};continue;
    }
    if(action!=='finish'||!room.target)return visible(room);
    const next=advance(room,target,board,visits);if(next===room)return visible(room);
    if(await change(path,etag,{...room,...next}))return visible(next);
  }
  throw Error('Room changed repeatedly');
}
