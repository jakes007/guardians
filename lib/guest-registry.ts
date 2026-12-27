import type {Names} from './fixtures';
import {traceCost} from './cost-trace';
import {guestNameKey,guestIdPattern} from './event-guests';
import {FieldPath} from 'firebase-admin/firestore';

// Guest documents are immutable name-only entries. Their name snapshots live in plan.guests,
// so a scorer or public feed never needs to read this collection.
export async function syncGuestRegistry(tx:FirebaseFirestore.Transaction,db:FirebaseFirestore.Firestore,next:Names,previous:Names={}){return traceCost('guest.sync',async cost=>{
  const entries=Object.entries(next).filter(([id,name])=>previous[id]!==name);
  if(!entries.length)return true;
  const refs=entries.map(([id])=>db.doc('guestPlayers/'+id));
  cost.read(refs.length);const docs=await tx.getAll(...refs);
  if(docs.some((doc,i)=>doc.exists&&(typeof doc.get('name')!=='string'||guestNameKey(doc.get('name'))!==guestNameKey(entries[i][1]))))return false;
  for(let i=0;i<docs.length;i++)if(!docs[i].exists){queryCache=undefined;cost.write();tx.create(refs[i],{name:entries[i][1],createdAt:Date.now()})}
  return true;
})}
export async function readGuestRegistry(db:FirebaseFirestore.Firestore){return traceCost('guest.catalog',async cost=>{
  const rows=await db.collection('guestPlayers').orderBy('name').select('name').get();
  cost.query(rows.docs.length);return rows.docs.map(doc=>({id:doc.id,name:String(doc.get('name'))}));
})}

export type GuestCursor={name:string;id:string};
let queryCache:{rows:{id:string;name:string}[];until:number}|undefined;
export async function readGuestPage(db:FirebaseFirestore.Firestore,query:string,cursor:GuestCursor|null){
  if(typeof query!=='string'||query.length>82||cursor&&(typeof cursor.name!=='string'||cursor.name.length>82||!guestIdPattern.test(cursor.id)))throw Error('Invalid guest query');
  const ordered=db.collection('guestPlayers').orderBy('name').orderBy(FieldPath.documentId()).select('name');
  const term=guestNameKey(query);let rows:{id:string;name:string}[];
  if(!term)rows=await traceCost('guest.page',async cost=>{const docs=(await (cursor?ordered.startAfter(cursor.name,cursor.id):ordered).limit(25).get()).docs;cost.query(docs.length);return docs.map(doc=>({id:doc.id,name:String(doc.get('name'))}))});
  else{if(!queryCache||queryCache.until<Date.now())queryCache={rows:await readGuestRegistry(db),until:Date.now()+15000};const all=queryCache.rows;const start=cursor?all.findIndex(r=>r.id===cursor.id&&r.name===cursor.name)+1:0;rows=all.slice(start).filter(r=>guestNameKey(r.name).includes(term)).slice(0,25)}
  const page=rows.slice(0,24);return {rows:page,next:rows.length>24?page.at(-1)!:null};
}
