'use server';

import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,digest,sameOrigin} from '@/lib/admin-security';

export async function createFixtures(name:string,start:string,format:string,ids:string[],boards:number[]){
  const admin=await requireAdmin();
  const date=new Date(start+'Z');
  if(!await sameOrigin() || !name.trim() || name.length>80 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start) ||
    !Number.isFinite(+date) || date.toISOString().slice(0,16)!==start ||
    !['Round robin','Knockout','Both'].includes(format) || ids.length<2 || ids.length>64 ||
    ids.some(id=>!/^[-a-f0-9]{36}$/.test(id)) || new Set(ids).size!==ids.length ||
    !boards.length || new Set(boards).size!==boards.length || boards.some(b=>![1,2,3].includes(b)) ||
    !await allowAttempt('fixtures:'+admin.uid,40)) return false;
  const {db}=services();
  const ref=db.collection('events').doc(digest(JSON.stringify([name.trim(),start])));
  const fixtures:{round:number,players:string[],board:number|null}[]=[];
  if(format==='Knockout'){
    const size=2**Math.ceil(Math.log2(ids.length));
    for(let i=0;i<size/2;i++){
      const opponent=ids[size-1-i];
      fixtures.push({round:1,players:opponent?[ids[i],opponent]:[ids[i]],board:opponent?boards[fixtures.length%boards.length]:null});
    }
  }else{
    const ring=ids.length%2?[...ids,'']:[...ids];
    for(let round=1;round<ring.length;round++){
      for(let i=0;i<ring.length/2;i++){
        const pair=[ring[i],ring[ring.length-1-i]];
        if(pair.every(Boolean)) fixtures.push({round,players:pair,board:boards[fixtures.length%boards.length]});
      }
      ring.splice(1,0,ring.pop()!);
    }
  }
  return db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists) return false;
    const roster=await tx.getAll(...ids.map(id=>db.doc('players/'+id)));
    if(roster.some(p=>!p.exists)) return false;
    tx.create(ref,{name:name.trim(),start,format,status:'Draft',createdBy:admin.uid,ids,boards,fixtures});
    return true;
  });
}

export async function ledger(){
  await requireAdmin();
  const rows=await services().db.collection('clubLedger').orderBy('created','desc').get();
  return rows.docs.map(d=>({id:d.id,created:Number(d.get('created')),note:String(d.get('note')),cents:Number(d.get('cents')),category:String(d.get('category'))}));
}

export async function recordEntry(id:string,kind:string,category:string,note:string,amount:string){
  const admin=await requireAdmin();
  if(!await sameOrigin() || !/^[a-f0-9-]{36}$/.test(id) || !['Record payment','Add expense'].includes(kind) ||
    !['Member subs','Wine bill','Other'].includes(category) || !note.trim() || note.length>100 ||
    !/^\d{1,7}(\.\d{1,2})?$/.test(amount) || +amount<=0 || !await allowAttempt('ledger:'+admin.uid,80)) return false;
  await services().db.collection('clubLedger').doc(id).create({created:Date.now(),by:admin.uid,category,note:note.trim(),cents:Math.round(+amount*100)*(kind==='Add expense'?-1:1)});
  return true;
}
