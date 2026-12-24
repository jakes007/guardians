'use server';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,digest,sameOrigin} from '@/lib/admin-security';
import {validTeamEventFields,validTeamSettings,type TeamDraftSettings} from '@/lib/team-fixtures';
import {storeTeamFixture,updateTeamFixture,updateDoublesSchedule,type DoublesScheduleAction} from '@/lib/team-fixture-store';
import type {RosterKind} from '@/lib/team-rosters';

export async function createTeamFixture(name:string,start:string,kind:RosterKind,settings:TeamDraftSettings){
  const admin=await requireAdmin();
  if(!validTeamEventFields(name,start,kind)||!validTeamSettings(settings)||!await sameOrigin()||!await allowAttempt('fixtures:'+admin.uid,40))return {ok:false as const,error:'Check the event details and selected rosters.'};
  const id=digest(JSON.stringify([name.trim(),start]));
  return storeTeamFixture(services().db,id,admin.uid,name,start,kind,settings);
}
export async function saveTeamFixture(id:string,revision:number,settings:TeamDraftSettings){
  const admin=await requireAdmin();
  if(!validTeamSettings(settings)||!await sameOrigin()||!await allowAttempt('team-fixtures:'+admin.uid,80))return {ok:false as const,error:'Cannot save the draft. Check the settings.'};
  return updateTeamFixture(services().db,id,admin.uid,revision,settings);
}

export async function changeDoublesSchedule(id:string,revision:number,action:DoublesScheduleAction){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!await allowAttempt('doubles-schedule:'+admin.uid,60))return {ok:false as const,error:'Cannot update the fixture. Try again.'};
  return updateDoublesSchedule(services().db,id,admin.uid,revision,action);
}
