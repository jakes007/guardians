import {isGuestMember,teamIdPattern,rosterDraftName,rosterFromDoc,rosterSortKey,validRosterDraft,type RosterDraft,type SaveRosterResult,type TeamRoster} from './team-rosters';
import {syncGuestRegistry} from './guest-registry';
import {traceCost} from './cost-trace';
import {guestNameKey} from './event-guests';

export async function storeTeamRoster(db:FirebaseFirestore.Firestore,draft:RosterDraft,actor:string):Promise<SaveRosterResult>{return traceCost('team.roster.save',async cost=>{
  if(!validRosterDraft(draft))return {ok:false,error:'Check the team name and choose the correct number of different players.'};
  const name=rosterDraftName(draft),ref=db.doc('teamRosters/'+draft.id);
  return db.runTransaction(async tx=>{
    cost.attempt();cost.read();const doc=await tx.get(ref),previous=doc.exists?rosterFromDoc(doc):undefined;
    if((previous?.revision??0)!==draft.revision||previous&&previous.kind!==draft.kind)return {ok:false,error:'This roster changed. Refresh the register and try again.'};
    const old=new Map(previous?.members.map(m=>[m.id,m.name])||[]);
    const missing=draft.memberIds.filter(id=>!isGuestMember(id)&&!old.has(id));
    const registered=new Map<string,string>();
    if(missing.length){
      cost.read(missing.length);const rows=await tx.getAll(...missing.map(id=>db.doc('players/'+id)));
      for(const p of rows){
        if(!p.exists||typeof p.get('firstName')!=='string'||typeof p.get('surname')!=='string')return {ok:false,error:'A selected registered player is no longer available.'};
        registered.set(p.id,p.get('firstName')+' '+p.get('surname'));
      }
    }
    const members=draft.memberIds.map(id=>({id,name:isGuestMember(id)?old.get(id)||draft.guests[id]:old.get(id)||registered.get(id)!}));
    if(members.some(m=>!m.name)||members.some(m=>isGuestMember(m.id)&&guestNameKey(m.name)!==guestNameKey(draft.guests[m.id])))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    if(previous&&previous.name===name&&previous.members.length===members.length&&previous.members.every((m,i)=>m.id===members[i].id&&m.name===members[i].name))return {ok:true,roster:previous,changed:false};
    const existingGuests=Object.fromEntries(previous?.members.filter(m=>isGuestMember(m.id)).map(m=>[m.id,m.name])||[]);
    const selectedGuests=Object.fromEntries(members.filter(m=>isGuestMember(m.id)).map(m=>[m.id,m.name]));
    if(!await syncGuestRegistry(tx,db,selectedGuests,existingGuests))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    const roster:TeamRoster={id:draft.id,name,kind:draft.kind,members,revision:(previous?.revision??0)+1,sortKey:rosterSortKey(name,draft.id)};
    const {id,...data}=roster;
    cost.write();if(previous)tx.update(ref,{...data,updatedBy:actor,updatedAt:Date.now()});
    else tx.create(ref,{...data,createdBy:actor,createdAt:Date.now()});
    return {ok:true,roster,changed:true};
  });
})}

// A register entry is only a reusable template. Event snapshots are independent;
// deleting the template never scans, alters or deletes historical fixture records.
export async function deleteTeamRoster(db:FirebaseFirestore.Firestore,id:string,revision:number):Promise<{ok:true}|{ok:false;error:string}>{
  if(typeof id!=='string'||!teamIdPattern.test(id)||!Number.isSafeInteger(revision)||revision<1)return {ok:false,error:'Invalid roster.'};
  const ref=db.doc('teamRosters/'+id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return {ok:true};
    if(doc.get('revision')!==revision)return {ok:false,error:'This roster changed. Refresh the register and try again.'};
    tx.delete(ref);
    return {ok:true};
  });
}
