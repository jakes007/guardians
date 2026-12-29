import {notFound} from 'next/navigation';
import {requireAdmin} from '@/lib/guardians';
import Dashboard from '../../dashboard';
import {accountsData} from '../actions';
import Ledger from '../ledger';
import '../finance.css';

export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{action?:string;month?:string}>}){
  const admin=await requireAdmin(),{section}=await params,{action,month}=await searchParams;
  if(!['subs','wine','bank'].includes(section))notFound();
  const period=typeof month==='string'&&/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)?month:'';
  const data=await accountsData(section,period);
  return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} finance financeSection={section} financePeriod={period}><Ledger key={section+period} section={section} action={action} initial={data}/></Dashboard>;
}
