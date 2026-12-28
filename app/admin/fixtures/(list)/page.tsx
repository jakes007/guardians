import {requireAdmin} from '@/lib/guardians';
import {fixturePage} from '../list-data';
import Dashboard from '../../dashboard';
import FixtureList from '../fixture-list';
import '../list.css';

export default async function FixturesPage(){
  const admin=await requireAdmin();
  const initial=await fixturePage();
  return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} fixtures><FixtureList initial={initial}/></Dashboard>
}
