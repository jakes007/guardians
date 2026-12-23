import {makeRound,isFixtureFormat,stageNames,type FixtureFormat,type Round,type Names} from './fixtures';
import {teamIdPattern,snapshotTeamLineup,rosterFromDoc,type RosterKind} from './team-rosters';

export type ParticipantType='Singles'|RosterKind;
export const participantTypes=['Singles','Doubles','Teams'] as const;
export const isTeamType=(value:unknown):value is RosterKind=>value==='Doubles'||value==='Teams';
export {isSinglesEvent} from './fixtures';
export type TeamLineup=NonNullable<ReturnType<typeof snapshotTeamLineup>>;
export type RosterRef={rosterId:string;rosterRevision:number};
export type TeamDraftSettings={format:FixtureFormat;rosters:RosterRef[];boards:number[];groups:number;qualifiers:number;third:boolean};
export type TeamFixtureDraft={id:string;name:string;start:string;participantType:RosterKind;revision:number;rosters:TeamLineup[];format:FixtureFormat;boards:number[];groups:number;qualifiers:number;third:boolean};
export const formatLabel=(f:FixtureFormat)=>f==='Both'?'Round robin | Knockout':f;

export function defaultTeamSettings(format:FixtureFormat,rosters:TeamLineup[],boards:number[]):TeamDraftSettings{
  return {format,rosters:rosters.map(({rosterId,rosterRevision})=>({rosterId,rosterRevision})),boards,groups:Math.max(1,Math.ceil(rosters.length/6)),qualifiers:rosters.length,third:false};
}
export function validTeamSettings(s:unknown):s is TeamDraftSettings{
  if(!s||typeof s!=='object')return false;
  const d=s as TeamDraftSettings;
  if(!isFixtureFormat(d.format)||!Array.isArray(d.rosters)||d.rosters.length<2||d.rosters.length>64||
    d.rosters.some(r=>!r||typeof r.rosterId!=='string'||!teamIdPattern.test(r.rosterId)||!Number.isSafeInteger(r.rosterRevision)||r.rosterRevision<1)||
    new Set(d.rosters.map(r=>r.rosterId)).size!==d.rosters.length||!Array.isArray(d.boards)||!d.boards.length||
    d.boards.some(b=>![1,2,3].includes(b))||new Set(d.boards).size!==d.boards.length||
    !Number.isInteger(d.groups)||d.groups<1||d.groups>Math.max(1,Math.floor(d.rosters.length/2))||
    !Number.isInteger(d.qualifiers)||d.qualifiers<2||d.qualifiers>d.rosters.length||typeof d.third!=='boolean')return false;
  return d.format==='Both'||d.qualifiers===d.rosters.length;
}
export function validTeamEventFields(name:unknown,start:unknown,kind:unknown){
  if(typeof name!=='string'||!name.trim()||name.length>80||/[\u0000-\u001f]/.test(name)||typeof start!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start)||!isTeamType(kind))return false;
  const date=new Date(start+'Z');return Number.isFinite(+date)&&date.toISOString().slice(0,16)===start;
}
export function lineupIssue(lineups:TeamLineup[],kind:RosterKind){
  const ids=new Set<string>();
  for(const team of lineups){
    if(team.kind!==kind||team.members.length<(kind==='Doubles'?2:3)||team.members.length>(kind==='Doubles'?2:64))return 'Check the selected roster types and sizes.';
    for(const member of team.members){
      if(ids.has(member.id))return member.name+' appears in more than one roster. Choose non-overlapping lineups.';
      ids.add(member.id);
    }
  }
  return '';
}
// Roster snapshots are copied once at draft creation. Editing settings or order
// reuses existing snapshots and only loads new or explicitly updated rosters.
export async function resolveTeamLineups(tx:FirebaseFirestore.Transaction,db:FirebaseFirestore.Firestore,refs:RosterRef[],kind:RosterKind,previous:TeamLineup[]=[]):Promise<{ok:true;lineups:TeamLineup[]}|{ok:false;error:string}>{
  const old=new Map(previous.map(r=>[r.rosterId,r]));
  const missing=refs.filter(r=>old.get(r.rosterId)?.rosterRevision!==r.rosterRevision);
  const fresh=new Map<string,TeamLineup>();
  if(missing.length){
    const docs=await tx.getAll(...missing.map(r=>db.doc('teamRosters/'+r.rosterId)));
    for(let i=0;i<docs.length;i++){
      const doc=docs[i];
      if(!doc.exists)return {ok:false,error:'A selected roster no longer exists. Refresh and choose it again.'};
      const roster=rosterFromDoc(doc),lineup=snapshotTeamLineup(roster);
      if(!lineup||roster.revision!==missing[i].rosterRevision||roster.kind!==kind)return {ok:false,error:'A selected roster changed. Refresh and choose it again.'};
      fresh.set(roster.id,lineup);
    }
  }
  const lineups=refs.map(r=>fresh.get(r.rosterId)||old.get(r.rosterId)!);
  const error=lineupIssue(lineups,kind);
  return error?{ok:false,error}:{ok:true,lineups};
}
export function teamDraftFromDoc(doc:FirebaseFirestore.DocumentSnapshot):TeamFixtureDraft|null{
  const kind=doc.get('participantType'),draft=doc.get('teamDraft');
  if(!doc.exists||doc.get('deleting')||doc.get('status')!=='Draft'||doc.get('published')||doc.get('active')!==-1||!isTeamType(kind)||!draft)return null;
  return {id:doc.id,name:String(doc.get('name')),start:String(doc.get('start')),participantType:kind,revision:Number(doc.get('revision')||0),format:draft.format,boards:draft.boards,groups:draft.groups,qualifiers:draft.qualifiers,third:draft.third,rosters:draft.rosters};
}
export function makeTeamDraftRounds(format:FixtureFormat,rosters:TeamLineup[],groups:number,qualifiers:number,third:boolean):{r:Round;names:Names;upcoming:boolean}[]{
  const order=rosters.map(t=>t.rosterId),names=Object.fromEntries(rosters.map(t=>[t.rosterId,t.name]));
  const result:{r:Round;names:Names;upcoming:boolean}[]=[];
  if(format==='Round robin'||format==='Both')result.push({r:{...makeRound(order),groups},names,upcoming:false});
  if(format!=='Round robin'){
    const upcoming=format==='Both',kind=format==='Double elimination'?'Double elimination':'Knockout';
    const seats=upcoming?Array.from({length:qualifiers},(_,i)=>'qualifier-'+(i+1)):order;
    const r=makeRound(seats,kind);
    r.third=kind==='Knockout'&&third&&seats.length>=4;
    r.stages=stageNames(kind,seats.length,r.third).map(name=>({name,legs:1,best:false}));
    result.push({r,names:upcoming?Object.fromEntries(seats.map(id=>[id,'To be decided'])):names,upcoming});
  }
  return result;
}
