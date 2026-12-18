import Dashboard from '../dashboard';
import { requireAdmin } from '@/lib/guardians';
import { listPlayers, type PlayerRecord } from '@/lib/players';
import PlayersDirectory from './players-directory';
import '../dashboard.css';
import './players.css';

export const metadata = { title: 'Guardians | Players', robots: { index: false, follow: false } };

export default async function PlayersPage({searchParams}:{searchParams:Promise<{action?:string}>}) {
  const admin = await requireAdmin();
  let players: PlayerRecord[] = [];
  let loadError = false;
  try {
    players = await listPlayers();
  } catch {
    loadError = true;
  }
  return <Dashboard name={admin.name || 'Admin'}><PlayersDirectory action={(await searchParams).action} initialPlayers={players} initialLoadError={loadError} /></Dashboard>;
}
