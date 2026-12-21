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
  return db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists) return false;
    const roster=await tx.getAll(...ids.map(id=>db.doc('players/'+id)));
    if(roster.some(p=>!p.exists)) return false;
    tx.create(ref,{name:name.trim(),start,format,status:'Draft',createdBy:admin.uid,ids,boards});
    return ref.id;
  });
}

export async function fixtureRoster(){
  await requireAdmin();
  const people=await services().db.collection('players').orderBy('surname').select('firstName','surname').limit(500).get();
  return {players:people.docs.map(p=>({id:p.id,firstName:String(p.get('firstName')),surname:String(p.get('surname'))}))};
}
