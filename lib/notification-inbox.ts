import 'server-only';
import {services} from './guardians';

const pageSize=25;
const number=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:0;
const inbox=(owner:string)=>services().db.doc('notificationInboxes/'+owner);
export async function unreadNotifications(owner:string){
  const summary=await inbox(owner).get();
  return number(summary.get('unread'));
}

export async function listNotifications(owner:string,before?:number){
  const ref=inbox(owner),summary=await ref.get();
  const unread=number(summary.get('unread')),through=number(summary.get('readThrough'));
  if(!number(summary.get('lastSeq')))return {items:[],unread,next:null};
  let query=ref.collection('messages').orderBy('seq','desc');
  if(before!==undefined)query=query.startAfter(before);
  const page=await query.limit(pageSize+1).get();
  const items=page.docs.slice(0,pageSize).map(doc=>{
    const seq=number(doc.get('seq'));
    return {seq,title:String(doc.get('title')||'Club update'),message:String(doc.get('message')||''),
      createdAt:number(doc.get('createdAt')),read:seq<=through||!!doc.get('readAt')};
  });
  return {items,unread,next:page.docs.length>pageSize?items.at(-1)!.seq:null};
}

export async function readNotification(owner:string,seq:number|'all'){
  const {db}=services(),ref=inbox(owner);
  return db.runTransaction(async tx=>{
    const summary=await tx.get(ref),unread=number(summary.get('unread')),through=number(summary.get('readThrough'));
    if(!unread)return 0;
    if(seq==='all'){
      // One watermark update, independent of how many messages exist.
      tx.update(ref,{unread:0,readThrough:number(summary.get('lastSeq'))});
      return 0;
    }
    if(seq<=through||seq>number(summary.get('lastSeq')))return unread;
    const messageRef=ref.collection('messages').doc(String(seq)),message=await tx.get(messageRef);
    if(!message.exists||message.get('readAt'))return unread;
    tx.update(messageRef,{readAt:Date.now()});
    tx.update(ref,{unread:unread-1});
    return unread-1;
  });
}

// Server-only entry point for future authorized event rules. A notification is
// assigned a sequence atomically with its unread count; no client can publish.
export async function appendNotification(owner:string,title:string,message:string){
  if(!/^[a-f0-9]{64}$/.test(owner)||!title.trim()||title.length>120||message.length>1000)throw Error('Invalid notification');
  const {db}=services(),ref=inbox(owner);
  return db.runTransaction(async tx=>{
    const summary=await tx.get(ref),seq=number(summary.get('lastSeq'))+1;
    tx.set(ref,{lastSeq:seq,unread:number(summary.get('unread'))+1,readThrough:number(summary.get('readThrough'))});
    tx.create(ref.collection('messages').doc(String(seq)),{seq,title:title.trim(),message:message.trim(),createdAt:Date.now(),readAt:null});
    return seq;
  });
}
