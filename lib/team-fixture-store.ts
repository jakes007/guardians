import {visibilityFields} from './public-visibility';
import {isDeepStrictEqual} from 'node:util';
import {defaultTeamSettings,formatLabel,lineupIssue,normalizeTeamRoundRules,resolveTeamLineups,teamDraftFromDoc,teamFixtureFromDoc,validTeamEventFields,validTeamSettings,type TeamDraftSettings,type TeamFixtureDraft} from './team-fixtures';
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
    const rules=normalizeTeamRoundRules(settings.rules,settings);
    const teamDraft={format,boards,groups,qualifiers,third,rosters:resolved.lineups,...(Object.keys(rules).length?{rules}:{}),...(settings.event?.details?{details:settings.event.details}:{}),...(settings.event?.season.length?{season:settings.event.season}:{})};
    if(oversized(teamDraft))return {ok:false,error:'Too many players for one fixture draft. Reduce the selected rosters.'};
    if(!await syncGuestRegistry(tx,db,resolved.guests,resolved.knownGuests))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    for(const roster of resolved.registrations){const {id,...data}=roster;tx.create(db.doc('teamRosters/'+id),{...data,createdBy:actor,createdAt:Date.now()})}
    tx.create(ref,{name:name.trim(),start,participantType:kind,format:formatLabel(format),status:'Draft',published:false,active:-1,revision:1,boards,teamDraft,createdBy:actor,createdAt:Date.now()});
    return {ok:true,changed:true,draft:{id,name:name.trim(),start,participantType:kind,revision:1,...teamDraft}};
  });
}
export type TeamBoardSecret={salt:string;hash:string;sealed:string};
export async function updateTeamFixture(db:FirebaseFirestore.Firestore,id:string,actor:string,revision:number,settings:TeamDraftSettings,boardSecret?:TeamBoardSecret):Promise<Result>{
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(revision)||revision<1||!validTeamSettings(settings)||oversized(settings))return {ok:false,error:'Check the draft settings.'};
  const ref=db.doc('events/'+id);
  return db.runTransaction(async tx=>{
    const previous=teamDraftFromDoc(await tx.get(ref));
    if(!previous||previous.revision!==revision)return {ok:false,error:'This draft changed. Reload before saving.'};
    const resolved=await resolveTeamLineups(tx,db,settings.rosters,previous.participantType,previous.rosters);
    if(!resolved.ok)return {ok:false,error:resolved.error};
    const {format,boards,groups,qualifiers,third}=settings;
    const rules=normalizeTeamRoundRules(settings.rules??previous.rules,settings);
    const name=settings.event?.name.trim()??previous.name,details=settings.event?.details??previous.details??'',season=settings.event?.season??previous.season??[];
    const teamDraft={format,boards,groups,qualifiers,third,rosters:resolved.lineups,...(Object.keys(rules).length?{rules}:{}),...(details?{details}:{}),...(season.length?{season}:{})};
    if(oversized(teamDraft))return {ok:false,error:'Too many players for one fixture draft. Reduce the selected rosters.'};
    const old={format:previous.format,boards:previous.boards,groups:previous.groups,qualifiers:previous.qualifiers,third:previous.third,rosters:previous.rosters,...(previous.rules&&Object.keys(previous.rules).length?{rules:previous.rules}:{}),...(previous.details?{details:previous.details}:{}),...(previous.season?.length?{season:previous.season}:{})};
    if(!boardSecret&&name===previous.name&&isDeepStrictEqual(teamDraft,old))return {ok:true,draft:previous,changed:false};
    if(!await syncGuestRegistry(tx,db,resolved.guests,resolved.knownGuests))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    for(const roster of resolved.registrations){const {id,...data}=roster;tx.create(db.doc('teamRosters/'+id),{...data,createdBy:actor,createdAt:Date.now()})}
    tx.update(ref,{name,teamDraft,format:formatLabel(format),boards,revision:revision+1,updatedBy:actor,...(boardSecret?{teamBoardSecret:boardSecret}:{})});
    return {ok:true,changed:true,draft:{...previous,...teamDraft,name,details,season,boardPasswordSet:!!boardSecret||previous.boardPasswordSet,revision:revision+1}};
  });
}

export type DoublesScheduleAction='publish'|'unpublish'|'start'|'stop';
// Use the saved lineup snapshot; one transactional event read and at most
// one event write. No board/station creation or false scoring history.
export async function updateDoublesSchedule(db:FirebaseFirestore.Firestore,id:string,actor:string,revision:number,action:DoublesScheduleAction):Promise<Result>{
  if(!/^[a-f0-9]{64}$/.test(id)||!Number.isSafeInteger(revision)||revision<1||!['publish','unpublish','start','stop'].includes(action))return {ok:false,error:'Check the fixture details.'};
  const ref=db.doc('events/'+id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref),fixture=teamFixtureFromDoc(doc);
    if(!fixture||fixture.participantType!=='Doubles'||fixture.revision!==revision||doc.get('plan')||doc.get('secret'))return {ok:false,error:'This fixture changed. Reload before continuing.'};
    const live=fixture.active===0;
    if(!live&&action==='stop')return {ok:false,error:'Return to the draft before changing publication.'};
    const settings={...defaultTeamSettings(fixture.format,fixture.rosters,fixture.boards),groups:fixture.groups,qualifiers:fixture.qualifiers,third:fixture.third,rules:fixture.rules};
    if(!validTeamSettings(settings)||lineupIssue(fixture.rosters,'Doubles'))return {ok:false,error:'Check the lineups and competition settings.'};
    if(action==='publish'||action==='unpublish'){
      const published=action==='publish';
      if(fixture.published===published)return {ok:true,draft:fixture,changed:false};
      tx.update(ref,{...visibilityFields(published),revision:revision+1,updatedBy:actor});
      return {ok:true,changed:true,draft:{...fixture,published,revision:revision+1}};
    }
    const published=doc.get('publicHidden')!==true,active=action==='start'?0:-1;
    if(fixture.published===published&&fixture.active===active)return {ok:true,draft:fixture,changed:false};
    const scheduleStartedAt=active===0?Date.now():null;
    tx.update(ref,{published,active,status:active===0?'Live':'Draft',scheduleStartedAt,revision:revision+1,updatedBy:actor});
    const {scheduleStartedAt:oldStarted,...previous}=fixture;
    return {ok:true,changed:true,draft:{...previous,published,active,revision:revision+1,...(scheduleStartedAt?{scheduleStartedAt}:{})}};
  });
}
