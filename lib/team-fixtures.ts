import {isPublicFixture} from './public-visibility';
import {makeRound,isFixtureFormat,stageNames,type FixtureFormat,type Round,type Names,type Kind} from './fixtures';
import {teamIdPattern,snapshotTeamLineup,rosterFromDoc,isGuestMember,rosterDraftName,rosterSortKey,validRosterDraft,type RosterKind,type RosterDraft,type TeamRoster} from './team-rosters';
import {guestNameKey} from './event-guests';

export type ParticipantType='Singles'|RosterKind;
export const participantTypes=['Singles','Doubles','Teams'] as const;
export const isTeamType=(value:unknown):value is RosterKind=>value==='Doubles'||value==='Teams';
export {isSinglesEvent} from './fixtures';
export type TeamLineup=NonNullable<ReturnType<typeof snapshotTeamLineup>>&{saveForFuture?:boolean};
export type RosterRef={rosterId:string;rosterRevision:number;temporary?:RosterDraft;saveForFuture?:boolean};
export type LegRule={legs:number;best:boolean};
export type TeamRoundRule=LegRule&{draw:boolean;points:boolean;win:number;tie:number;loss:number;stages:Record<string,LegRule>;game?:number;doubleIn?:boolean;showOrder?:boolean;averages?:boolean;stats?:boolean;auto?:boolean;placement?:'Manual'|'Shuffle'|'Rank bands';stageLabels?:Record<string,string>};
export type TeamRoundRules=Partial<Record<Kind,TeamRoundRule>>;
export const defaultTeamRoundRule=():TeamRoundRule=>({legs:1,best:false,draw:false,points:false,win:2,tie:1,loss:0,stages:{}});
type TeamRuleShape={format:FixtureFormat;rosters:readonly unknown[];qualifiers:number;third:boolean};
function ruleKinds(format:FixtureFormat):Kind[]{return format==='Both'?['Round robin','Knockout']:[format]}
export function teamStageKeys(shape:TeamRuleShape,kind:Kind){
  if(kind==='Round robin')return [];
  const count=shape.qualifiers;
  return count>=2?stageNames(kind,count,kind==='Knockout'&&shape.third&&count>=4):[];
}
const legRuleValid=(v:unknown):v is LegRule=>{
  if(!v||typeof v!=='object'||Array.isArray(v))return false;
  const rule=v as LegRule;return Number.isInteger(rule.legs)&&rule.legs>=1&&rule.legs<=99&&typeof rule.best==='boolean';
};
export function validTeamRoundRules(rules:unknown,shape:TeamRuleShape):rules is TeamRoundRules{
  if(!rules||typeof rules!=='object'||Array.isArray(rules))return false;
  const kinds=ruleKinds(shape.format);
  return Object.entries(rules).every(([kind,value])=>{
    if(!kinds.includes(kind as Kind)||!legRuleValid(value))return false;
    const r=value as TeamRoundRule;
    if(Object.keys(r).some(k=>!['legs','best','draw','points','win','tie','loss','stages','game','doubleIn','showOrder','averages','stats','auto','placement','stageLabels'].includes(k))||
      typeof r.draw!=='boolean'||typeof r.points!=='boolean'||[r.win,r.tie,r.loss].some(n=>!Number.isInteger(n)||n<0||n>9999)||
      !r.stages||typeof r.stages!=='object'||Array.isArray(r.stages))return false;
    if(kind!=='Round robin'&&(r.draw||r.points||r.win!==2||r.tie!==1||r.loss!==0))return false;
    if(r.game!==undefined&&(!Number.isInteger(r.game)||r.game<101||r.game>9901||r.game%100!==1))return false;
    if([r.doubleIn,r.showOrder,r.averages,r.stats,r.auto].some(v=>v!==undefined&&typeof v!=='boolean')||kind==='Round robin'&&r.auto===false)return false;
    const ranked=shape.format==='Both'&&kind==='Knockout';
    if(r.placement!==undefined&&!(ranked?['Rank bands']:['Manual','Shuffle']).includes(r.placement))return false;
    const stages=teamStageKeys(shape,kind as Kind);
    if(r.stageLabels!==undefined&&(!r.stageLabels||typeof r.stageLabels!=='object'||Array.isArray(r.stageLabels)||Object.entries(r.stageLabels).some(([name,label])=>!stages.includes(name)||typeof label!=='string'||!label.trim()||label.length>40||/[\u0000-\u001f]/.test(label))))return false;
    return Object.entries(r.stages).every(([name,rule])=>stages.includes(name)&&legRuleValid(rule)&&Object.keys(rule).every(k=>k==='legs'||k==='best'));
  });
}
// Preserve overrides by stage name across draw-size changes; new stages inherit
// the round default. Drop redundant defaults so old drafts need no migration write.
export function normalizeTeamRoundRules(rules:TeamRoundRules|undefined,shape:TeamRuleShape):TeamRoundRules{
  const normalized:TeamRoundRules={};
  for(const kind of ruleKinds(shape.format)){
    const r=rules?.[kind];if(!r)continue;
    const stages:Record<string,LegRule>={};
    for(const name of teamStageKeys(shape,kind)){
      const stage=r.stages[name];if(stage&&(stage.legs!==r.legs||stage.best!==r.best))stages[name]={legs:stage.legs,best:stage.best};
    }
    const stageLabels=Object.fromEntries(teamStageKeys(shape,kind).flatMap(name=>r.stageLabels?.[name]&&r.stageLabels[name]!==name?[[name,r.stageLabels[name]]]:[]));
    const ranked=shape.format==='Both'&&kind==='Knockout';
    const rule:TeamRoundRule={legs:r.legs,best:r.best,draw:kind==='Round robin'&&r.draw,points:kind==='Round robin'&&r.points,win:kind==='Round robin'?r.win:2,tie:kind==='Round robin'?r.tie:1,loss:kind==='Round robin'?r.loss:0,stages,...(r.game!==undefined&&r.game!==501?{game:r.game}:{}),...(r.doubleIn?{doubleIn:true}:{}),...(r.showOrder===false?{showOrder:false}:{}),...(r.averages===false?{averages:false}:{}),...(r.stats===false?{stats:false}:{}),...(kind!=='Round robin'&&r.auto===false?{auto:false}:{}),...(!ranked&&r.placement==='Shuffle'?{placement:'Shuffle'}:{}),...(Object.keys(stageLabels).length?{stageLabels}:{})};
    if(rule.legs!==1||rule.best||rule.draw||rule.points||rule.win!==2||rule.tie!==1||rule.loss!==0||Object.keys(stages).length||rule.game!==undefined||rule.doubleIn||rule.showOrder===false||rule.averages===false||rule.stats===false||rule.auto===false||rule.placement||rule.stageLabels)normalized[kind]=rule;
  }
  return normalized;
}
export type TeamEventSettings={name:string;details:string;season:number[]};
export type TeamDraftSettings={format:FixtureFormat;rosters:RosterRef[];boards:number[];groups:number;qualifiers:number;third:boolean;rules?:TeamRoundRules;event?:TeamEventSettings};
export type TeamFixtureDraft={id:string;name:string;start:string;participantType:RosterKind;revision:number;rosters:TeamLineup[];format:FixtureFormat;boards:number[];groups:number;qualifiers:number;third:boolean;rules?:TeamRoundRules;details?:string;season?:number[];boardPasswordSet?:boolean;published?:boolean;active?:number;scheduleStartedAt?:number};
export const formatLabel=(f:FixtureFormat)=>f==='Both'?'Round robin | Knockout':f;

export function defaultTeamSettings(format:FixtureFormat,rosters:TeamLineup[],boards:number[]):TeamDraftSettings{
  return {format,rosters:rosters.map(r=>r.rosterRevision===0?{rosterId:r.rosterId,rosterRevision:0,temporary:{id:r.rosterId,revision:0,name:r.name,kind:r.kind,memberIds:r.members.map(m=>m.id),guests:Object.fromEntries(r.members.filter(m=>isGuestMember(m.id)).map(m=>[m.id,m.name]))},...(r.saveForFuture?{saveForFuture:true}:{})}:{rosterId:r.rosterId,rosterRevision:r.rosterRevision}),boards,groups:Math.max(1,Math.ceil(rosters.length/6)),qualifiers:rosters.length,third:false};
}
export function validTeamSettings(s:unknown):s is TeamDraftSettings{
  if(!s||typeof s!=='object')return false;
  const d=s as TeamDraftSettings;
  if(!isFixtureFormat(d.format)||!Array.isArray(d.rosters)||d.rosters.length<2||d.rosters.length>64||
    d.rosters.some(r=>!r||typeof r.rosterId!=='string'||!teamIdPattern.test(r.rosterId)||!Number.isSafeInteger(r.rosterRevision)||r.rosterRevision<0||
      (r.rosterRevision===0?(!validRosterDraft(r.temporary)||r.temporary.id!==r.rosterId||r.temporary.revision!==0||r.saveForFuture!==undefined&&typeof r.saveForFuture!=='boolean'):(r.temporary!==undefined||r.saveForFuture!==undefined)))||
    new Set(d.rosters.map(r=>r.rosterId)).size!==d.rosters.length||!Array.isArray(d.boards)||!d.boards.length||
    d.boards.some(b=>![1,2,3].includes(b))||new Set(d.boards).size!==d.boards.length||
    !Number.isInteger(d.groups)||d.groups<1||d.groups>Math.max(1,Math.floor(d.rosters.length/2))||
    !Number.isInteger(d.qualifiers)||d.qualifiers<2||d.qualifiers>d.rosters.length||typeof d.third!=='boolean')return false;
  const e=d.event;
  if(e!==undefined&&(!e||typeof e!=='object'||typeof e.name!=='string'||!e.name.trim()||e.name.length>80||/[\u0000-\u001f]/.test(e.name)||typeof e.details!=='string'||e.details.length>1000||!Array.isArray(e.season)||e.season.length>64||e.season.some(n=>!Number.isInteger(n)||n<0||n>9999)))return false;
  return (d.format!=='Round robin'||d.qualifiers===d.rosters.length)&&(d.rules===undefined||validTeamRoundRules(d.rules,d));
}
export function validTeamEventFields(name:unknown,start:unknown,kind:unknown){
  if(typeof name!=='string'||!name.trim()||name.length>80||/[\u0000-\u001f]/.test(name)||typeof start!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(start)||!isTeamType(kind))return false;
  const date=new Date(start+'Z');return Number.isFinite(+date)&&date.toISOString().slice(0,16)===start;
}
export function lineupIssue(lineups:TeamLineup[],kind:RosterKind){
  const ids=new Set<string>(),guestNames=new Set<string>();
  for(const team of lineups){
    if(team.kind!==kind||team.members.length<(kind==='Doubles'?2:3)||team.members.length>(kind==='Doubles'?2:64))return 'Check the selected roster types and sizes.';
    for(const member of team.members){
      if(ids.has(member.id))return member.name+' appears in more than one roster. Choose non-overlapping lineups.';
      if(isGuestMember(member.id)){const key=guestNameKey(member.name);if(guestNames.has(key))return member.name+' appears in more than one roster. Choose non-overlapping lineups.';guestNames.add(key)}
      ids.add(member.id);
    }
  }
  return '';
}
// Revision zero identifies a competition-only lineup. Read the durable register only
// for new saved references and resolve all new registered members in one batch.
type Resolved={ok:true;lineups:TeamLineup[];registrations:TeamRoster[];guests:Names;knownGuests:Names}|{ok:false;error:string};
export async function resolveTeamLineups(tx:FirebaseFirestore.Transaction,db:FirebaseFirestore.Firestore,refs:RosterRef[],kind:RosterKind,previous:TeamLineup[]=[]):Promise<Resolved>{
  const old=new Map(previous.map(r=>[r.rosterId,r]));
  const existingMembers=new Map(previous.flatMap(r=>r.members.map(m=>[m.id,m.name] as const)));
  const knownGuests:Names=Object.fromEntries([...existingMembers].filter(([id])=>isGuestMember(id)));
  const missingSaved=refs.filter(r=>r.rosterRevision>0&&old.get(r.rosterId)?.rosterRevision!==r.rosterRevision);
  const temporary=refs.filter(r=>r.rosterRevision===0);
  if(temporary.some(r=>r.temporary?.kind!==kind||old.has(r.rosterId)&&old.get(r.rosterId)!.rosterRevision!==0))return {ok:false,error:'Check the selected roster types.'};
  const newIds=[...new Set(temporary.flatMap(r=>r.temporary!.memberIds.filter(id=>!isGuestMember(id)&&!existingMembers.has(id))))];
  const guestIds=new Set(temporary.flatMap(r=>Object.keys(r.temporary!.guests).filter(id=>!Object.hasOwn(knownGuests,id))));
  // Leave room for the event plus at most 64 optional register writes in one transaction.
  if(guestIds.size>400)return {ok:false,error:'Too many new guests for one competition. Reduce the lineups.'};
  const fresh=new Map<string,TeamLineup>(),registrations:TeamRoster[]=[],guests:Names={};
  const docs=missingSaved.length||newIds.length?await tx.getAll(...missingSaved.map(r=>db.doc('teamRosters/'+r.rosterId)),...newIds.map(id=>db.doc('players/'+id))):[];
  for(let i=0;i<missingSaved.length;i++){
    const doc=docs[i];
    if(!doc.exists)return {ok:false,error:'A selected roster no longer exists. Refresh and choose it again.'};
    const roster=rosterFromDoc(doc),lineup=snapshotTeamLineup(roster);
    if(!lineup||roster.revision!==missingSaved[i].rosterRevision||roster.kind!==kind)return {ok:false,error:'A selected roster changed. Refresh and choose it again.'};
    fresh.set(roster.id,lineup);
    for(const m of lineup.members)if(isGuestMember(m.id))knownGuests[m.id]=m.name;
  }
  for(const doc of docs.slice(missingSaved.length)){
    if(!doc.exists||typeof doc.get('firstName')!=='string'||typeof doc.get('surname')!=='string')return {ok:false,error:'A selected registered player is no longer available.'};
    existingMembers.set(doc.id,doc.get('firstName')+' '+doc.get('surname'));
  }
  for(const ref of temporary){
    const draft=ref.temporary!;
    const members=draft.memberIds.map(id=>({id,name:isGuestMember(id)?knownGuests[id]||draft.guests[id]:existingMembers.get(id)!}));
    if(members.some(m=>!m.name||isGuestMember(m.id)&&guestNameKey(m.name)!==guestNameKey(draft.guests[m.id])))return {ok:false,error:'A guest changed. Refresh and select the guest again.'};
    for(const m of members)if(isGuestMember(m.id))guests[m.id]=m.name;
    const roster:TeamRoster={id:ref.rosterId,name:rosterDraftName(draft),kind,members,revision:ref.saveForFuture?1:0,sortKey:rosterSortKey(rosterDraftName(draft),ref.rosterId)};
    if(ref.saveForFuture)registrations.push(roster);
    fresh.set(ref.rosterId,snapshotTeamLineup(roster)!);
  }
  const lineups=refs.map(r=>fresh.get(r.rosterId)||old.get(r.rosterId)!);
  const error=lineupIssue(lineups,kind);
  return error?{ok:false,error}:{ok:true,lineups,registrations,guests,knownGuests};
}
// Schedule activation is distinct from scoring. All formats may be published
// as schedules; only doubles can be activated. There is no scoring plan or log.
export function teamFixtureFromDoc(doc:FirebaseFirestore.DocumentSnapshot):TeamFixtureDraft|null{
  const kind=doc.get('participantType'),draft=doc.get('teamDraft'),status=doc.get('status'),active=doc.get('active'),published=isPublicFixture(doc),started=doc.get('scheduleStartedAt');
  if(!doc.exists||doc.get('deleting')||!isTeamType(kind)||!draft)return null;
  const editable=status==='Draft'&&active===-1;
  const scheduled=kind==='Doubles'&&status==='Live'&&active===0&&Number.isSafeInteger(started)&&started>0&&!doc.get('plan')&&!doc.get('secret');
  if(!editable&&!scheduled)return null;
  const rules=draft.rules as TeamRoundRules|undefined;
  if(rules!==undefined&&!validTeamRoundRules(rules,draft))return null;
  return {id:doc.id,name:String(doc.get('name')),start:String(doc.get('start')),participantType:kind,revision:Number(doc.get('revision')||0),format:draft.format,boards:draft.boards,groups:draft.groups,qualifiers:draft.qualifiers,third:draft.third,rosters:draft.rosters,...(rules?{rules}:{}),details:typeof draft.details==='string'?draft.details:'',season:Array.isArray(draft.season)?draft.season:[],boardPasswordSet:!!doc.get('teamBoardSecret')?.hash,published,active,...(scheduled?{scheduleStartedAt:started}:{})};
}
export function teamDraftFromDoc(doc:FirebaseFirestore.DocumentSnapshot):TeamFixtureDraft|null{
  const fixture=teamFixtureFromDoc(doc);
  return fixture?.active===-1?fixture:null;
}
export function publicTeamSchedule(doc:FirebaseFirestore.DocumentSnapshot){
  const fixture=teamFixtureFromDoc(doc);
  return fixture?.published?fixture:null;
}
export function makeTeamDraftRounds(format:FixtureFormat,rosters:TeamLineup[],groups:number,qualifiers:number,third:boolean,rules?:TeamRoundRules):{r:Round;names:Names;upcoming:boolean}[]{
  const order=rosters.map(t=>t.rosterId),names=Object.fromEntries(rosters.map(t=>[t.rosterId,t.name]));
  const result:{r:Round;names:Names;upcoming:boolean}[]=[];
  function applyRules(r:Round){
    const rule=rules?.[r.kind]??defaultTeamRoundRule();
    const {legs,best,draw,points,win,tie,loss}=rule;
    return {...r,game:rule.game??501,doubleIn:rule.doubleIn??false,showOrder:rule.showOrder??true,averages:rule.averages??true,stats:rule.stats??true,auto:r.kind==='Round robin'?true:rule.auto??true,placement:format==='Both'&&r.kind==='Knockout'?'Rank bands':rule.placement??'Manual',legs,best,draw:r.kind==='Round robin'&&draw,points:r.kind==='Round robin'&&points,win,tie,loss,stages:r.stages.map(stage=>({name:rule.stageLabels?.[stage.name]??stage.name,legs:rule.stages[stage.name]?.legs??legs,best:rule.stages[stage.name]?.best??best}))};
  }
  if(format==='Round robin'||format==='Both')result.push({r:applyRules({...makeRound(order),groups}),names,upcoming:false});
  if(format!=='Round robin'){
    const upcoming=format==='Both',kind=format==='Double elimination'?'Double elimination':'Knockout';
    const seats=upcoming?Array.from({length:qualifiers},(_,i)=>'qualifier-'+(i+1)):order.slice(0,qualifiers);
    const r=makeRound(seats,kind);
    r.third=kind==='Knockout'&&third&&seats.length>=4;
    r.stages=stageNames(kind,seats.length,r.third).map(name=>({name,legs:1,best:false}));
    result.push({r:applyRules(r),names:upcoming?Object.fromEntries(seats.map(id=>[id,'To be decided'])):names,upcoming});
  }
  return result;
}

// Event-local name-only lineups. No registry lookup; preserved snapshots keep
// historical pair membership stable after editing the reusable roster register.
export function teamLineupNames(rosters:TeamLineup[],order:string[]){
  const names=new Map(rosters.map(r=>[r.rosterId,r.members.map(member=>member.name)]));
  return Object.fromEntries(order.flatMap(id=>names.has(id)?[[id,names.get(id)!]]:[])) as Record<string,string[]>;
}
export function publicTeamLineupNames(rosters:TeamLineup[],r:Round){
  const order=r.kind==='Round robin'?r.order:r.order.slice(0,r.count);
  const names=teamLineupNames(rosters,order);
  return Object.fromEntries(order.flatMap((id,index)=>names[id]?[['s'+index,names[id]]]:[])) as Record<string,string[]>;
}
