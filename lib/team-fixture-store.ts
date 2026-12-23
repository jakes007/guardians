import {isDeepStrictEqual} from 'node:util';
import {formatLabel,resolveTeamLineups,teamDraftFromDoc,validTeamEventFields,validTeamSettings,type TeamDraftSettings,type TeamFixtureDraft} from './team-fixtures';
import type {RosterKind} from './team-rosters';
import {syncGuestRegistry} from './guest-registry';

type Result={ok:true;draft:TeamFixtureDraft;changed:boolean}|{ok:false;error:string};
const oversized=(value:unknown)=>Buffer.byteLength(JSON.stringify(value),'utf8')>180000;
export async function storeTeamFixture(db:FirebaseFirestore.Firestore,id:string,actor:string,name:string,start:string,kind:RosterKind,settings:TeamDraftSettings):Promise<Result>{
  if(!/^[a-f0-9]{64}$/.test(id)||!validTeamEventFields(name,start,kind)||(!validTeamSettings(settings)||oversized(settings)))return {ok:false,error:'Check the event details and selected rosters.'};
  const ref=db.doc('events/'+id);
  return db.runTransaction(async tx=>{
    if((await tx.get(ref)).exists)return {ok:false,error:'An event with that name and date already exists.'};
    const resolved=await resolveTeamLineups(tx,db,settings.rosters,kind);
    if(!resolved.ok)return {ok:false,error:resolved.error};
    const {format,boards,groups,qualifiers,third}=settings;
    const teamDraft={format,boards,groups,qualifiers,third,rosters:resolved.lineups};
    if(oversized(teamDraft))return {ok:false,error:'Too many players for one fixture draft. Reduce the selected rosters.'};
    if(!await syncGuestRegistry(tx,db,resolved.guests,resolved.knownGuests))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    for(const roster of resolved.registrations){const {id,...data}=roster;tx.create(db.doc('teamRosters/'+id),{...data,createdBy:actor,createdAt:Date.now()})}
    tx.create(ref,{name:name.trim(),start,participantType:kind,format:formatLabel(format),status:'Draft',published:false,active:-1,revision:1,boards,teamDraft,createdBy:actor,createdAt:Date.now()});
    return {ok:true,changed:true,draft:{id,name:name.trim(),start,participantType:kind,revision:1,...teamDraft}};
  });
}
export async function updateTeamFixture(db:FirebaseFirestore.Firestore,id:string,actor:string,revision:number,settings:TeamDraftSettings):Promise<Result>{
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(revision)||revision<1||!validTeamSettings(settings)||oversized(settings))return {ok:false,error:'Check the draft settings.'};
  const ref=db.doc('events/'+id);
  return db.runTransaction(async tx=>{
    const previous=teamDraftFromDoc(await tx.get(ref));
    if(!previous||previous.revision!==revision)return {ok:false,error:'This draft changed. Reload before saving.'};
    const resolved=await resolveTeamLineups(tx,db,settings.rosters,previous.participantType,previous.rosters);
    if(!resolved.ok)return {ok:false,error:resolved.error};
    const {format,boards,groups,qualifiers,third}=settings;
    const teamDraft={format,boards,groups,qualifiers,third,rosters:resolved.lineups};
    if(oversized(teamDraft))return {ok:false,error:'Too many players for one fixture draft. Reduce the selected rosters.'};
    const old={format:previous.format,boards:previous.boards,groups:previous.groups,qualifiers:previous.qualifiers,third:previous.third,rosters:previous.rosters};
    if(isDeepStrictEqual(teamDraft,old))return {ok:true,draft:previous,changed:false};
    if(!await syncGuestRegistry(tx,db,resolved.guests,resolved.knownGuests))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    for(const roster of resolved.registrations){const {id,...data}=roster;tx.create(db.doc('teamRosters/'+id),{...data,createdBy:actor,createdAt:Date.now()})}
    tx.update(ref,{teamDraft,format:formatLabel(format),boards,revision:revision+1,updatedBy:actor});
    return {ok:true,changed:true,draft:{...previous,...teamDraft,revision:revision+1}};
  });
}
