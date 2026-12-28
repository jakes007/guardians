import { requireAdmin } from '@/lib/guardians';
import Dashboard from '../dashboard';
import {resolveAdminDashboard} from '@/lib/admin-dashboard';
import FinanceOverview from '../finance/overview';
import {financeDashboardData} from '../finance/actions';

export const metadata = { title: 'Guardians | Club admin', robots: {index:false, follow:false} };

export default async function AdminPage({searchParams}:{searchParams:Promise<{dashboard?:string|string[]}>}) {
  const user=await requireAdmin(),{dashboard}=await searchParams;
  const mode=resolveAdminDashboard(user.dashboardMode,dashboard);
  if(mode==='finance'){
    const data=await financeDashboardData().catch(()=>null);
    return <Dashboard profileMode={user.dashboardMode} name={user.name||'Admin'} overviewMode="finance"><FinanceOverview data={data}/></Dashboard>;
  }
  return <Dashboard profileMode={user.dashboardMode} name={user.name||'Admin'} overviewMode="club"/>;
}
