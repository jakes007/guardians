import Link from 'next/link';
import { requireAdmin } from '@/lib/guardians';
import { listPlayers, type PlayerRecord } from '@/lib/players';
import PlayersDirectory from './players-directory';
import '../dashboard.css';
import './players.css';

export const metadata = { title: 'Guardians | Players', robots: { index: false, follow: false } };

export default async function PlayersPage() {
  const admin = await requireAdmin();
  let players: PlayerRecord[] = [];
  let loadError = false;
  try {
    players = await listPlayers();
  } catch {
    loadError = true;
  }
  return <PlayersDirectory adminName={admin.name || 'Admin'} initialPlayers={players} initialLoadError={loadError} />;
}
