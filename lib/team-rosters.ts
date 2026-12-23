import {cleanGuestName,guestIdPattern,guestNameKey,validGuestNames} from './event-guests';
import type {Names} from './fixtures';

const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
export const teamIdPattern=new RegExp('^team-'+uuid+'$');
const playerIdPattern=new RegExp('^'+uuid+'$');
export const rosterPageSize=12;
export type RosterKind='Doubles'|'Teams';
export type RosterMember={id:string;name:string};
export type TeamRoster={id:string;name:string;kind:RosterKind;members:RosterMember[];revision:number;sortKey:string};
export type RosterDraft={id:string;name:string;kind:RosterKind;memberIds:string[];guests:Names;revision:number};
export type RosterPage={rows:TeamRoster[];next:string|null};
export type SaveRosterResult={ok:true;roster:TeamRoster;changed:boolean}|{ok:false;error:string};
export const rosterSearchKey=(s:string)=>guestNameKey(s);
export const rosterSortKey=(name:string,id:string)=>rosterSearchKey(name)+'\u0001'+id;
export const isGuestMember=(id:string)=>guestIdPattern.test(id);
export function validRosterDraft(value:unknown):value is RosterDraft{
  if(!value||typeof value!=='object')return false;
  const d=value as RosterDraft;
  if(typeof d.id!=='string'||!teamIdPattern.test(d.id)||typeof d.name!=='string'||d.name.length>80||
    !d.name.trim()||/[\u0000-\u001f]/.test(d.name)||!Number.isSafeInteger(d.revision)||d.revision<0||
    (d.kind!=='Doubles'&&d.kind!=='Teams')||!Array.isArray(d.memberIds)||!validGuestNames(d.guests))return false;
  if(d.memberIds.length<(d.kind==='Doubles'?2:3)||d.memberIds.length>(d.kind==='Doubles'?2:64)||new Set(d.memberIds).size!==d.memberIds.length)return false;
  return d.memberIds.every(id=>typeof id==='string'&&(playerIdPattern.test(id)||isGuestMember(id))&&(!isGuestMember(id)||Object.hasOwn(d.guests,id)))&&
    Object.keys(d.guests).every(id=>d.memberIds.includes(id));
}

// Copy a selected lineup rather than linking future results to a mutable roster.
export function snapshotTeamLineup(roster:TeamRoster,ids=roster.members.map(m=>m.id)){
  const unique=new Set(ids);
  if(unique.size!==ids.length||ids.length<(roster.kind==='Doubles'?2:3)||ids.length>(roster.kind==='Doubles'?2:64))return null;
  const members=ids.map(id=>roster.members.find(m=>m.id===id));
  if(members.some(m=>!m))return null;
  return {rosterId:roster.id,rosterRevision:roster.revision,name:roster.name,kind:roster.kind,members:members.map(m=>({...m!}))};
}

export function rosterFromDoc(doc:FirebaseFirestore.DocumentSnapshot):TeamRoster{
  return {id:doc.id,name:String(doc.get('name')),kind:doc.get('kind'),members:doc.get('members')||[],
    revision:Number(doc.get('revision')),sortKey:String(doc.get('sortKey'))};
}

export async function listTeamRosters(db:FirebaseFirestore.Firestore,query:string,cursor:string|null):Promise<RosterPage>{
  const prefix=rosterSearchKey(query);
  let rows=db.collection('teamRosters').select('name','kind','members','revision','sortKey').orderBy('sortKey');
  if(cursor)rows=rows.startAfter(cursor);
  else if(prefix)rows=rows.startAt(prefix);
  if(prefix)rows=rows.endAt(prefix+'\uffff');
  const snapshot=await rows.limit(rosterPageSize+1).get();
  const page=snapshot.docs.slice(0,rosterPageSize).map(rosterFromDoc);
  return {rows:page,next:snapshot.docs.length>rosterPageSize?page.at(-1)!.sortKey:null};
}

export function validRosterQuery(query:unknown,cursor:unknown):query is string{
  return typeof query==='string'&&query.length<=80&&!/[\u0000-\u001f]/.test(query)&&
    (cursor===null||typeof cursor==='string'&&cursor.length<=256&&cursor.startsWith(rosterSearchKey(query))&&teamIdPattern.test(cursor.split('\u0001').at(-1)||''));
}

// Existing member snapshots are immutable unless the membership changes. New registered
// members are resolved in one getAll; guests use the existing atomic registry helper.
export function rosterDraftName(d:RosterDraft){return cleanGuestName(d.name)}
