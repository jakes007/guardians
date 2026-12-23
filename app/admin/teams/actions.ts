'use server';
import {requireAdmin,services} from '@/lib/guardians';
import {allowAttempt,sameOrigin} from '@/lib/admin-security';
import {listTeamRosters,validRosterDraft,validRosterQuery,type RosterDraft,type SaveRosterResult} from '@/lib/team-rosters';
import {storeTeamRoster} from '@/lib/team-roster-store';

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
