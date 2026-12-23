import Dashboard from '../dashboard';
import { requireAdmin,services } from '@/lib/guardians';
import {guestIdPattern} from '@/lib/event-guests';
import { listPlayers, type PlayerRecord } from '@/lib/players';
import PlayersDirectory from './players-directory';
import '../dashboard.css';
import './players.css';

export const metadata = { title: 'Guardians | Players', robots: { index: false, follow: false } };

export default async function PlayersPage({searchParams}:{searchParams:Promise<{action?:string;guest?:string}>}) {
  const admin = await requireAdmin();
  const {action,guest}=await searchParams;
  let guestName='';
  if(action==='register'&&typeof guest==='string'&&guestIdPattern.test(guest)){
    try{const doc=await services().db.doc('guestPlayers/'+guest).get();if(doc.exists)guestName=String(doc.get('name')||'')}catch{/* Registration can continue with manual names. */}
  }
  let players: PlayerRecord[] = [];
  let loadError = false;
  try {
    players = await listPlayers();
  } catch {
    loadError = true;
  }
  return <Dashboard name={admin.name || 'Admin'}><PlayersDirectory action={action} guestName={guestName} initialPlayers={players} initialLoadError={loadError} /></Dashboard>;
}
