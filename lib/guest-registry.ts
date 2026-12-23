import type {Names} from './fixtures';
import {guestNameKey} from './event-guests';

// Guest documents are immutable name-only entries. Their name snapshots live in plan.guests,
// so a scorer or public feed never needs to read this collection.
export async function syncGuestRegistry(tx:FirebaseFirestore.Transaction,db:FirebaseFirestore.Firestore,next:Names,previous:Names={}){
  const entries=Object.entries(next).filter(([id,name])=>previous[id]!==name);
  if(!entries.length)return true;
  const refs=entries.map(([id])=>db.doc('guestPlayers/'+id));
  const docs=await tx.getAll(...refs);
  if(docs.some((doc,i)=>doc.exists&&(typeof doc.get('name')!=='string'||guestNameKey(doc.get('name'))!==guestNameKey(entries[i][1]))))return false;
  for(let i=0;i<docs.length;i++)if(!docs[i].exists)tx.create(refs[i],{name:entries[i][1],createdAt:Date.now()});
  return true;
}
export async function readGuestRegistry(db:FirebaseFirestore.Firestore){
  const rows=await db.collection('guestPlayers').orderBy('name').select('name').get();
  return rows.docs.map(doc=>({id:doc.id,name:String(doc.get('name'))}));
}
