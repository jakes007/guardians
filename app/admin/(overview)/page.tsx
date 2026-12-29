import { requireAdmin } from '@/lib/guardians';
import {clubDay} from '@/lib/ledger';
import Dashboard from '../dashboard';
import {resolveAdminDashboard} from '@/lib/admin-dashboard';
import FinanceOverview from '../finance/overview';
import {financeDashboardData} from '../finance/actions';

export const metadata = { title: 'Guardians | Club admin', robots: {index:false, follow:false} };

export default async function AdminPage({searchParams}:{searchParams:Promise<{dashboard?:string|string[];month?:string|string[]}>}) {
  const user=await requireAdmin(),{dashboard,month}=await searchParams;
  const mode=resolveAdminDashboard(user.dashboardMode,dashboard);
  if(mode==='finance'){
    const current=clubDay(Date.now()).slice(0,7);
    const period=month==='all'?'':typeof month==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)?month:current;
    const data=await financeDashboardData(period).catch(()=>null);
    return <Dashboard profileMode={user.dashboardMode} name={user.name||'Admin'} overviewMode="finance" financePeriod={period} financeCurrent={current}><FinanceOverview data={data} period={period} current={current} financeProfile={user.dashboardMode==='finance'}/></Dashboard>;
  }
  return <Dashboard profileMode={user.dashboardMode} name={user.name||'Admin'} overviewMode="club"/>;
}
