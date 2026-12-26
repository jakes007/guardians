import {currentAdmin,currentPlayer,services} from '@/lib/guardians';
import {allowAttempt,digest,encrypt,sameOrigin} from '@/lib/admin-security';
import {newPushKeys,parsePushSubscription} from '@/lib/push-enrollment';

const headers={'Cache-Control':'private, no-store'};
let publicKeyPromise:Promise<string>|undefined;

function publicKey(){
  if(!publicKeyPromise){
    const {db}=services(),ref=db.doc('notificationConfig/webPush');
    publicKeyPromise=db.runTransaction(async tx=>{
      const record=await tx.get(ref),existing=record.get('publicKey');
      if(typeof existing==='string')return existing;
      const pair=newPushKeys();
      tx.create(ref,{publicKey:pair.publicKey,privateKey:encrypt(pair.privateKey)});
      return pair.publicKey;
    }).catch(error=>{publicKeyPromise=undefined;throw error});
  }
  return publicKeyPromise;
}

export async function POST(request:Request){
  if(!await sameOrigin())return new Response(null,{status:403,headers});
  if(Number(request.headers.get('content-length'))>4096)return new Response(null,{status:400,headers});
  const body=await request.json().catch(()=>null);
  if(body?.action!=='key'&&body?.action!=='subscribe'&&body?.action!=='unsubscribe')return new Response(null,{status:400,headers});
  if(body.role!=='admin'&&body.role!=='player')return new Response(null,{status:400,headers});
  const admin=body.role==='admin'?await currentAdmin():null,player=body.role==='player'?await currentPlayer():null;
  if(!admin&&!player)return new Response(null,{status:401,headers});
  const uid=admin?.uid||player!.uid,role=admin?'admin':'player';
  if(body.owner!==digest('push:'+role+':'+uid))return new Response(null,{status:401,headers});
  try{
    if(body.action==='key')return Response.json({publicKey:await publicKey()},{headers});
    if(body.action==='unsubscribe'){
      const hashes=body.endpointHashes;
      if(!Array.isArray(hashes)||hashes.length<1||hashes.length>2||hashes.some(v=>typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)))return new Response(null,{status:400,headers});
      if(!await allowAttempt('web-push-optout:'+uid,12))return new Response(null,{status:429,headers});
      const {db}=services();
      await db.runTransaction(async tx=>{
        const refs=[...new Set<string>(hashes)].map(hash=>db.doc('pushSubscriptions/'+hash));
        const records=await tx.getAll(...refs,{fieldMask:['uid','role','playerId']});
        for(const record of records){
          if(record.exists&&record.get('uid')===uid&&record.get('role')===role&&(!player||record.get('playerId')===player.playerId))tx.delete(record.ref);
        }
      });
      return new Response(null,{status:204,headers});
    }
    const subscription=parsePushSubscription(body.subscription);
    if(!subscription)return new Response(null,{status:400,headers});
    if(!await allowAttempt('web-push:'+uid,12))return new Response(null,{status:429,headers});
    // A device endpoint belongs to only one account at a time. Never trust identity from the browser.
    await services().db.doc('pushSubscriptions/'+digest(subscription.endpoint)).set({
      uid,role,...(player?{playerId:player.playerId}:{}),
      subscription:encrypt(JSON.stringify(subscription)),updatedAt:Date.now(),
    });
    return new Response(null,{status:204,headers});
  }catch{return new Response(null,{status:503,headers})}
}
