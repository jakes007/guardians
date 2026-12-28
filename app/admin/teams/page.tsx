import Dashboard from '../dashboard';
import {requireAdmin,services} from '@/lib/guardians';
import {listTeamRosters,type RosterPage} from '@/lib/team-rosters';
import TeamRegister from './team-register';
import './teams.css';

export const metadata={title:'Guardians | Team register',robots:{index:false,follow:false}};
export default async function TeamsPage(){
  const admin=await requireAdmin();
  let initial:RosterPage|null=null;
  try{initial=await listTeamRosters(services().db,'',null)}catch{/* Show the retry state without leaking backend errors. */}
  return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} teams><TeamRegister initial={initial}/></Dashboard>;
}
