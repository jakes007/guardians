'use server';

import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin} from '@/lib/admin-security';
import {validNotice,type Notice} from '@/lib/notice-policy';
import {deliver,sentCollection} from './delivery';

export async function publish(notice:Notice){
  if(!await sameOrigin()||!validNotice(notice))throw Error('Invalid notification');
  const admin=await requireAdmin();
  if(!await allowAttempt('notifications:'+admin.uid,12))return 'limited';
  return deliver(admin.uid,notice);
}

export async function sentHistory(){
  const admin=await requireAdmin();
  const rows=await sentCollection(admin.uid).orderBy('createdAt','desc').limit(25).get();
  return rows.docs.map(row=>({
    key:row.id,title:String(row.get('title')),message:String(row.get('message')),
    names:row.get('names') as string[],createdAt:Number(row.get('createdAt')),
    push:!!row.get('push'),accepted:row.get('accepted') as number|null
  }));
}

export async function receipts(key:string){
  const admin=await requireAdmin();
  if(!/^[a-f0-9-]{36}$/.test(key))throw Error('Invalid message');
  const row=await sentCollection(admin.uid).doc(key).get();
  if(!row.exists)throw Error('Message missing');
  const list=row.get('receipts') as {owner:string;seq:number}[];
  const db=services().db;
  const refs=list.map(p=>db.doc('notificationInboxes/'+p.owner));
  const boxes=await db.getAll(...refs,{fieldMask:['readThrough']});
  const statuses=list.map((p,i)=>Number(boxes[i].get('readThrough')||0)>=p.seq);
  const remaining=refs.flatMap((ref,i)=>statuses[i]?[]:[ref.collection('messages').doc(String(list[i].seq))]);
  if(remaining.length){
    const messages=await db.getAll(...remaining,{fieldMask:['readAt']});
    let i=0;
    return statuses.map(read=>read||!!messages[i++].get('readAt'));
  }
  return statuses;
}

export async function sources(kind:'fixture'|'player'|'club',player?:string){
  await requireAdmin();
  const db=services().db;
  if(kind==='fixture'){
    const events=await db.collection('events').orderBy('start','desc').limit(40).select('name','start','status','deleting','publicHidden').get();
    return events.docs.filter(e=>!e.get('deleting')&&!e.get('publicHidden')).map(e=>{
      const start=String(e.get('start')),name=String(e.get('name'));
      const date=start.slice(0,10).split('-').reverse().join('/')+' | '+start.slice(11,16);
      return {id:e.id,label:name,detail:date+' | '+e.get('status'),title:'New fixture | '+name,message:name+' is scheduled for '+date+'.'};
    });
  }
  if(kind!=='club'&&(kind!=='player'||!player||!/^[a-f0-9-]{36}$/.test(player)))throw Error('Choose a player');
  const entries=db.collection('clubLedger');
  const rows=await entries.orderBy('created','desc').limit(50)
    .select('day','created','category','kind',kind==='player'?'shares.'+player:'cents','note','voidedAt').get();
  return rows.docs.flatMap(row=>{
    const cents=kind==='player'?row.get('shares')?.[player!]:row.get('cents');
    if(!Number.isSafeInteger(cents)||!cents||row.get('voidedAt'))return [];
    const label=String(row.get('category')==='Other'?row.get('note'):row.get('category'));
    const amount='R '+(Math.abs(cents)/100).toFixed(2);
    const movement=kind==='club'?(cents>0?'Money in':'Money out'):(cents>0?'Charge':'Credit');
    const detail=[String(row.get('day')).split('-').reverse().join('/'),movement,amount].join(' | ');
    return [{id:row.id,label,detail,title:kind==='club'?'Club statement update':'Your statement update',message:label+' | '+detail,created:Number(row.get('created'))}];
  }).sort((a,b)=>b.created-a.created).slice(0,40);
}
