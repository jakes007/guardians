import {requireAdmin,services} from '@/lib/guardians';
import Dashboard from '../dashboard';
import Composer from './composer';
import {recipient,readSentHistory} from './delivery';
import './notifications.css';

export const metadata={title:'Guardians | Notifications',robots:{index:false,follow:false}};
export default async function Notifications(){
  const admin=await requireAdmin();
  const [snapshot,recent]=await Promise.all([services().db.collection('players')
    .select('firstName','surname','authUid','linkedAt').get(),readSentHistory(admin.uid,true).catch(()=>undefined)]);
  const players=snapshot.docs.map(recipient).filter(p=>p!==null).sort((a,b)=>a.name.localeCompare(b.name));
  return <Dashboard profileMode={admin.dashboardMode} name={admin.name||'Admin'} notifications><Composer recent={recent?.[0]} players={players} unlinked={snapshot.docs.filter(p=>!recipient(p)).map(p=>[p.get('firstName'),p.get('surname')].join(' '))}/></Dashboard>;
}
