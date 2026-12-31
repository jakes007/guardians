import 'server-only';
import * as webpush from 'web-push';
import {services} from '@/lib/guardians';
import {decrypt,digest} from '@/lib/admin-security';
import {parsePushSubscription} from '@/lib/push-enrollment';
import {noticeDeviceAlert,type Notice} from '@/lib/notice-policy';

export function recipient(row:FirebaseFirestore.DocumentSnapshot){
  const uid=row.get('authUid');
  if(!row.exists||typeof uid!=='string'||!uid)return null;
  const name=[row.get('firstName'),row.get('surname')].filter(Boolean).join(' ');
  return {id:row.id,name,link:digest(JSON.stringify([row.id,uid,name,row.get('linkedAt')]))};
}

export function sentCollection(uid:string){
  return services().db.collection('notificationSenders').doc(digest(uid)).collection('sent');
}

export async function readSentHistory(uid:string,latestOnly=false){
  const rows=await sentCollection(uid).orderBy('createdAt','desc').limit(latestOnly===true?1:25).get();
  return rows.docs.map(row=>({
    key:row.id,title:String(row.get('title')),message:String(row.get('message')),
    names:row.get('names') as string[],createdAt:Number(row.get('createdAt')),
    push:!!row.get('push'),accepted:row.get('accepted') as number|null
  }));
}

export async function deliver(admin:string,notice:Notice){
  const {db}=services(),sent=sentCollection(admin).doc(notice.key);
  const {push}=notice,title=notice.title.trim(),message=notice.message.trim();
  const signature=digest(JSON.stringify([title,message,push,notice.source,notice.to.map(p=>p.link)]));
  const result=await db.runTransaction(async tx=>{
    const previous=await tx.get(sent);
    if(previous.exists)return previous.get('signature')===signature?'already':'changed';
    if(notice.source){
      const {kind,id,player}=notice.source;
      const source=await tx.get(db.collection(kind==='fixture'?'events':'clubLedger').doc(id));
      if(!source.exists||source.get('publicHidden')||source.get('deleting')||source.get('voidedAt'))return 'changed';
      if(kind==='player'&&(notice.to.length!==1||notice.to[0].id!==player||!source.get('shares')?.[player!]))return 'changed';
      if(kind==='club'&&!source.get('cents'))return 'changed';
    }
    const players=await tx.getAll(...notice.to.map(p=>db.doc('players/'+p.id)),{fieldMask:['authUid','firstName','surname','linkedAt']});
    const recipients=players.map(recipient);
    if(recipients.some((p,i)=>!p||p.link!==notice.to[i].link))return 'changed';
    const uids=players.map(p=>String(p.get('authUid')));
    if(new Set(uids).size!==uids.length)return 'changed';
    const boxes=await tx.getAll(...uids.map(uid=>db.doc('notificationInboxes/'+digest('push:player:'+uid))));
    const createdAt=Date.now();
    const receipts=[];
    const unreadCounts=new Map<string,number>();
    for(const [i,box] of boxes.entries()){
      const seq=(box.get('lastSeq')||0)+1;
      receipts.push({owner:box.id,seq});
      const unread=(box.get('unread')||0)+1;
      unreadCounts.set(players[i].id,unread);
      tx.set(box.ref,{lastSeq:seq,unread},{merge:true});
      tx.create(box.ref.collection('messages').doc(String(seq)),{seq,title,message,createdAt,readAt:null});
    }
    tx.create(sent,{title,message,createdAt,receipts,names:recipients.map(p=>p!.name),signature,push,accepted:null});
    return new Map(players.map((row,i)=>[row.id,{uid:uids[i],unread:unreadCounts.get(row.id)!}]));
  });
  if(typeof result==='string')return result;
  if(!push)return 'inbox';
  // Push is optional. Financial messages use a generic signal; device failure cannot roll back or repeat the inbox.
  try{
    const accepted=await alertDevices(result,notice);
    await sent.update({accepted});
    return accepted;
  }catch{return 'unknown'}
}

async function alertDevices(targets:Map<string,{uid:string;unread:number}>,notice:Notice){
  const {db}=services(),config=await db.doc('notificationConfig/webPush').get();
  if(!config.exists)return 0;
  const vapidDetails={subject:'mailto:guardiansdc@hotmail.com',publicKey:config.get('publicKey'),privateKey:decrypt(config.get('privateKey'))};
  const ids=[...targets.keys()];
  let accepted=0;
  for(let i=0;i<ids.length;i+=30){
    const rows=await db.collection('pushSubscriptions').where('playerId','in',ids.slice(i,i+30)).get();
    await Promise.all(rows.docs.map(async row=>{
      const target=targets.get(row.get('playerId'));
      if(row.get('role')!=='player'||!target||target.uid!==row.get('uid'))return;
      try{
        const device=parsePushSubscription(JSON.parse(decrypt(row.get('subscription'))));
        if(!device||digest(device.endpoint)!==row.id)return;
        await webpush.sendNotification(device,JSON.stringify(noticeDeviceAlert(notice,target.unread)),{vapidDetails,TTL:3600,timeout:5000});
        accepted++;
      }catch(error){
        if([404,410].includes((error as {statusCode?:number})?.statusCode||0)){
          await row.ref.delete({lastUpdateTime:row.updateTime}).catch(()=>{});
        }
      }
    }));
  }
  return accepted;
}
