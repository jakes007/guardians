import {requireAdmin,services} from '@/lib/guardians';
import Dashboard from '../dashboard';
import FixtureList from './fixture-list';
import './list.css';

export default async function FixturesPage(){
  const admin=await requireAdmin();
  const events=await services().db.collection('events').orderBy('start','desc')
    .select('name','start','status','format','published','participantType','revision').get();
  const rows=events.docs.map(doc=>({
    id:doc.id,published:doc.get('published')===true,name:String(doc.get('name')),start:String(doc.get('start')),
    status:String(doc.get('status')),format:String(doc.get('format')),participantType:doc.get('participantType')||'Singles',revision:Number(doc.get('revision')||0)
  }));
  return <Dashboard name={admin.name||'Admin'} fixtures><FixtureList events={rows}/></Dashboard>
}
