'use server';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin} from '@/lib/admin-security';
import {listTeamRosters,teamIdPattern,validRosterDraft,validRosterQuery,type RosterDraft,type SaveRosterResult} from '@/lib/team-rosters';
import {storeTeamRoster,deleteTeamRoster} from '@/lib/team-roster-store';

export async function readTeams(query:string,cursor:string|null){
  await requireAdmin();
  if(!validRosterQuery(query,cursor))throw Error('Invalid roster query');
  return listTeamRosters(services().db,query,cursor);
}
export async function saveTeam(draft:RosterDraft):Promise<SaveRosterResult>{
  const admin=await requireAdmin();
  if(!validRosterDraft(draft)||!await sameOrigin())return {ok:false,error:'Check the name and selected players.'};
  if(!await allowAttempt('teams:'+admin.uid,60))return {ok:false,error:'Too many changes. Please try again shortly.'};
  return storeTeamRoster(services().db,draft,admin.uid);
}

export async function removeTeam(id:string,revision:number){
  const admin=await requireAdmin();
  if(typeof id!=='string'||!teamIdPattern.test(id)||!Number.isSafeInteger(revision)||revision<1||!await sameOrigin()||!await allowAttempt('teams:'+admin.uid,60))return {ok:false as const,error:'Cannot delete this roster.'};
  return deleteTeamRoster(services().db,id,revision);
}
