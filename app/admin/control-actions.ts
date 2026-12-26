'use server';
import {afterLiveMutation} from '@/lib/live-change';

import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,digest,sameOrigin} from '@/lib/admin-security';
import {initialFixturePlan,validGuestNames} from '@/lib/event-guests';
import {isFixtureFormat,validPlan,type Names} from '@/lib/fixtures';
import {readGuestRegistry,syncGuestRegistry,readGuestPage,type GuestCursor} from '@/lib/guest-registry';
import {guestNameKey} from '@/lib/event-guests';

export async function createFixtures(name:string,start:string,format:string,ids:string[],boards:number[],guests:Names={}){
  const admin=await requireAdmin();
  const date=new Date(start+'Z');
  if(!await sameOrigin() || !name.trim() || name.length>80 || !/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start) ||
    !Number.isFinite(+date) || date.toISOString().slice(0,16)!==start ||
    !isFixtureFormat(format) || !Array.isArray(ids)||!validGuestNames(guests)||ids.length+Object.keys(guests).length<2||ids.length+Object.keys(guests).length>64 ||
    ids.some(id=>!/^[-a-f0-9]{36}$/.test(id)) || new Set(ids).size!==ids.length ||
    !Array.isArray(boards)||!boards.length || new Set(boards).size!==boards.length || boards.some(b=>![1,2,3].includes(b)) ||
    !await allowAttempt('fixtures:'+admin.uid,40)) return false;
  const plan=initialFixturePlan(name.trim(),format,ids,guests,boards);
  if(!validPlan(plan,ids))return false;
  const {db}=services();
  const ref=db.collection('events').doc(digest(JSON.stringify([name.trim(),start])));
  return afterLiveMutation(db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists) return false;
    if(ids.length&&(await tx.getAll(...ids.map(id=>db.doc('players/'+id)))).some(p=>!p.exists))return false;
    if(!await syncGuestRegistry(tx,db,guests))return false;
    tx.create(ref,{name:name.trim(),start,format:plan.rounds.map(r=>r.kind).join(' | '),status:'Draft',createdBy:admin.uid,ids,boards,plan,guestRegistrySynced:true});
    return ref.id;
  }), v=>typeof v==='string');
}

export async function fixtureRoster(){
  await requireAdmin();
  const people=await services().db.collection('players').orderBy('surname').select('firstName','surname').get();
  return {players:people.docs.map(p=>({id:p.id,firstName:String(p.get('firstName')),surname:String(p.get('surname'))}))};
}

export async function guestRoster(){await requireAdmin();return readGuestRegistry(services().db)}
export async function guestRosterPage(query='',cursor:GuestCursor|null=null){
  await requireAdmin();
  return readGuestPage(services().db,query,cursor);
}
export async function findGuests(names:string[]){
  await requireAdmin();
  if(!Array.isArray(names)||names.length>64||names.some(n=>typeof n!=='string'||n.length>82||!n.trim()))throw Error('Invalid guest names');
  const keys=new Set(names.map(guestNameKey));
  const all=await readGuestRegistry(services().db);
  return all.filter(row=>keys.has(guestNameKey(row.name)));
}
