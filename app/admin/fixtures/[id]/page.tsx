import {notFound} from 'next/navigation';
import {requireAdmin} from '@/lib/guardians';
import Dashboard from '../../dashboard';
import {loadFixturePage} from '../actions';
import TeamDraftEditor from '../team-draft-editor';
import Editor from '../editor';
import DoublesLiveEditor from '../doubles-live-editor';
import '../fixtures.css';

export default async function Page({params}:{params:Promise<{id:string}>}){
  const admin=await requireAdmin(),{id}=await params;
  if(!/^[a-f0-9]{64}$/.test(id))notFound();
  const result=await loadFixturePage(id);
  if(!result)notFound();
  if(result.kind==='team')return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} eventName={result.draft.name}><TeamDraftEditor initial={result.draft}/></Dashboard>;
  if(result.kind==='doubles')return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} eventName={result.data.plan.name}><DoublesLiveEditor id={id} initial={result.data}/></Dashboard>;
  return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} eventName={result.data.plan.name}><Editor id={id} initial={result.data}/></Dashboard>
}
