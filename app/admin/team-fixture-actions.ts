'use server';
import {afterLiveMutation} from '@/lib/live-change';
import {randomBytes,scryptSync} from 'node:crypto';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,digest,sameOrigin,encrypt,decrypt} from '@/lib/admin-security';
import {validTeamEventFields,validTeamSettings,type TeamDraftSettings} from '@/lib/team-fixtures';
import {storeTeamFixture,updateTeamFixture,updateDoublesSchedule,type DoublesScheduleAction} from '@/lib/team-fixture-store';
import {activateDoublesScoring,startDoublesRound} from '@/lib/doubles-scoring-store';
import type {RosterKind} from '@/lib/team-rosters';

export async function createTeamFixture(name:string,start:string,kind:RosterKind,settings:TeamDraftSettings){
  const admin=await requireAdmin();
  if(!validTeamEventFields(name,start,kind)||!validTeamSettings(settings)||!await sameOrigin()||!await allowAttempt('fixtures:'+admin.uid,40))return {ok:false as const,error:'Check the event details and selected rosters.'};
  const id=digest(JSON.stringify([name.trim(),start]));
  return afterLiveMutation(storeTeamFixture(services().db,id,admin.uid,name,start,kind,settings), v=>v.ok&&v.changed);
}
export async function saveTeamFixture(id:string,revision:number,settings:TeamDraftSettings,password=''){
  const admin=await requireAdmin();
  if(typeof password!=='string'||password.length>128||password.length>0&&password.length<6||!validTeamSettings(settings)||!await sameOrigin()||!await allowAttempt('team-fixtures:'+admin.uid,80))return {ok:false as const,error:'Cannot save the draft. Check the settings.'};
  if(!/^[a-f0-9]{64}$/.test(id))return {ok:false as const,error:'Check the fixture.'};
  const salt=password?randomBytes(16).toString('hex'):'';
  const boardSecret=password?{salt,hash:scryptSync(password,salt,32,{N:16384}).toString('hex'),sealed:encrypt(id+':'+password)}:undefined;
  return afterLiveMutation(updateTeamFixture(services().db,id,admin.uid,revision,settings,boardSecret), v=>v.ok&&v.changed);
}

export async function changeDoublesSchedule(id:string,revision:number,action:DoublesScheduleAction){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('doubles-schedule:'+admin.uid,60))return {ok:false as const,error:'Cannot update the fixture. Try again.'};
  return afterLiveMutation(updateDoublesSchedule(services().db,id,admin.uid,revision,action), v=>v.ok&&v.changed);
}

export async function showTeamPassword(id:string){
  const admin=await requireAdmin();
  if(!/^[a-f0-9]{64}$/.test(id)||!await sameOrigin()||!await allowAttempt('team-password:'+admin.uid,30))return '';
  const doc=await services().db.doc('events/'+id).get();
  if(!doc.exists||!['Doubles','Teams'].includes(doc.get('participantType'))||doc.get('deleting'))return '';
  const sealed=doc.get('teamBoardSecret')?.sealed;
  if(!sealed)return '';
  try{const plain=decrypt(sealed);return plain.startsWith(id+':')?plain.slice(id.length+1):''}catch{return ''}
}

export async function enableDoublesScoring(id:string,revision:number,password=''){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('doubles-schedule:'+admin.uid,60)||typeof password!=='string'||password.length>128||password.length>0&&password.length<6)return 'Check the board password.';
  const salt=password?randomBytes(16).toString('hex'):'';
  return afterLiveMutation(activateDoublesScoring(services().db,id,admin.uid,revision,password?{salt,hash:scryptSync(password,salt,32,{N:16384}).toString('hex'),sealed:encrypt(id+':'+password)}:undefined), v=>v==='');
}
export async function nextDoublesRound(id:string,revision:number,index:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('doubles-schedule:'+admin.uid,60))return 'Cannot start the round.';
  return afterLiveMutation(startDoublesRound(services().db,id,admin.uid,revision,index), v=>v==='');
}
