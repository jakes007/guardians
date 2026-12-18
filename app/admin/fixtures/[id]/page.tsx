import {notFound} from 'next/navigation';
import {requireAdmin} from '@/lib/guardians';
import Dashboard from '../../dashboard';
import {loadEditor} from '../actions';
import Editor from '../editor';
import '../fixtures.css';

export default async function Page({params}:{params:Promise<{id:string}>}){
  const admin=await requireAdmin(),{id}=await params;
  if(!/^[a-f0-9]{64}$/.test(id))notFound();
  const data=await loadEditor(id);
  if(!data)notFound();
  return <Dashboard name={admin.name||'Admin'} eventName={data.plan.name}><Editor id={id} initial={data}/></Dashboard>
}
