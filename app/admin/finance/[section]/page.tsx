import {notFound} from 'next/navigation';
import {requireAdmin} from '@/lib/guardians';
import Dashboard from '../../dashboard';
import {accountsData} from '../actions';
import Ledger from '../ledger';
import '../finance.css';

export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<{action?:string}>}){
  const admin=await requireAdmin(),{section}=await params,{action}=await searchParams;
  if(!['subs','wine','bank'].includes(section))notFound();
  const data=await accountsData(section);
  return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} finance><Ledger key={section} section={section} action={action} initial={data}/></Dashboard>;
}
