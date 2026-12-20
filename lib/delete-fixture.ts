import type {DocumentReference, Firestore} from 'firebase-admin/firestore';

// All event-owned records are direct children. Include legacy collections too.
// Every board write reads the event first, so concurrent writes conflict with
// the transaction instead of recreating a board after the event is gone.
export async function deleteFixtureData(db:Firestore,ref:DocumentReference,revision:number){
  if(!/^events\/[a-f0-9]{64}$/.test(ref.path)||!Number.isSafeInteger(revision))return false;
  const collections=new Set(['rounds','games','stations','access']);
  for(const child of await ref.listCollections())collections.add(child.id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return true;
    if((doc.get('revision')??0)!==revision)return false;
    const children=await Promise.all([...collections].map(name=>tx.get(ref.collection(name).select())));
    for(const group of children)for(const record of group.docs)tx.delete(record.ref);
    tx.delete(ref);
    return true;
  });
}
