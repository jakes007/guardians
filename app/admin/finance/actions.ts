'use server';
import {requireAdmin,services} from '@/lib/guardians';
import {sameOrigin,allowAttempt,digest} from '@/lib/admin-security';
import {allocation,clubDay,type Draft,type Entry} from '@/lib/ledger';

const valid=(id:string)=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
export async function accountsData(){
  await requireAdmin();
  const {db}=services();
  const [entries,players]=await Promise.all([db.collection('clubLedger').orderBy('created','desc').get(),
    db.collection('players').select('firstName','surname').get()]);
  const names:Record<string,string>={};
  for(const p of players.docs)names[p.id]=p.get('firstName')+' '+p.get('surname');
  const rows:Entry[]=entries.docs.map(doc=>{
    const r=doc.data();
    return {id:doc.id,created:r.created,day:r.day||clubDay(r.created),kind:r.kind||(r.cents<0?'Expense':'Payment'),
      note:r.note,category:r.category,cents:r.cents,shares:r.shares||{},names:r.names||{},voided:!!r.voidedAt};
  });
  return {rows,names};
}

export async function postEntry(d:Draft){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!d||!valid(d.id)||!await allowAttempt('ledger:'+admin.uid,80))return false;
  const values=allocation(d);
  if(!values)return false;
  // A single document per opening balance also prevents concurrent duplicate imports.
  const key=d.kind==='Opening balance'?digest('opening:'+d.category+':'+(d.players[0]??'club')).slice(0,36):d.id;
  const {db}=services(),ref=db.collection('clubLedger').doc(key);
  const signature=digest(JSON.stringify([d.day,d.kind,d.category,d.note.trim(),values]));
  return db.runTransaction(async tx=>{
    const existing=await tx.get(ref);
    if(existing.exists){
      if(existing.get('by')!==admin.uid||existing.get('signature')!==signature)return false;
      return {id:key,created:Number(existing.get('created')),day:d.day,kind:d.kind,category:d.category,note:String(existing.get('note')),names:existing.get('names')||{},voided:!!existing.get('voidedAt'),...values} satisfies Entry;
    }
    const names:Record<string,string>={};
    if(d.players.length){
      const people=await tx.getAll(...d.players.map(id=>db.doc('players/'+id)));
      for(const p of people){
        if(!p.exists)return false;
        names[p.id]=p.get('firstName')+' '+p.get('surname');
      }
    }
    const entry={created:Date.now(),day:d.day,kind:d.kind,category:d.category,note:d.category==='Other'?d.note.trim():d.kind,names,...values};
    tx.create(ref,{signature,by:admin.uid,...entry});
    return {id:key,voided:false,...entry} satisfies Entry;
  });
}
export async function deleteEntry(id:string,created:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!valid(id)||!await allowAttempt('ledger:'+admin.uid,80))return false;
  const {db}=services(),ref=db.collection('clubLedger').doc(id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return true;
    if(doc.get('created')!==created)return false;
    tx.delete(ref);
    return true;
  });
}
