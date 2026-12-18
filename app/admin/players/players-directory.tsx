'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, CircleUserRound, Ellipsis, LogOut, Plus, Search, ShieldCheck, Trash2, UserRound, UserRoundX, Users, X } from 'lucide-react';
import { createPlayer, deletePlayer, readPlayers, unlinkPlayer, updatePlayer } from '../actions';
import { logout } from '../actions';
import type { PlayerRecord } from '@/lib/players';

type PlayerForm = Pick<PlayerRecord, 'firstName' | 'surname' | 'cellphone' | 'email'>;
type ConfirmAction = { type: 'unlink' | 'delete'; player: PlayerRecord } | null;

const emptyForm: PlayerForm = { firstName: '', surname: '', cellphone: '', email: '' };
const errorMessage: Record<string, string> = {
  invalid: 'Check the name, cellphone number and email address.',
  email_taken: 'That email address is already assigned to another player.',
  save_failed: 'The player could not be saved. Please try again.',
  change_failed: 'That change could not be completed. Refresh the list and try again.',
  rate_or_origin: 'This request could not be verified. Refresh the page and try again.',
};

export default function PlayersDirectory({
  adminName,
  initialPlayers,
  initialLoadError,
}: {
  adminName: string;
  initialPlayers: PlayerRecord[];
  initialLoadError: boolean;
}) {
  const [players, setPlayers] = useState(initialPlayers);
  const [loadError, setLoadError] = useState(initialLoadError);
  const [folded, setFolded] = useState(false);
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PlayerRecord | null>(null);
  const [form, setForm] = useState<PlayerForm>(emptyForm);
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return players;
    return players.filter((player) => `${player.firstName} ${player.surname} ${player.cellphone} ${player.email}`.toLowerCase().includes(search));
  }, [players, query]);
  const linkedCount = players.filter((player) => player.linked).length;

  const refresh = async () => {
    const result = await readPlayers();
    setLoadError(!result.ok);
    if (result.ok) setPlayers(result.players);
  };

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(player: PlayerRecord) {
    setEditing(player);
    setForm({ firstName: player.firstName, surname: player.surname, cellphone: player.cellphone, email: player.email });
    setFormError('');
    setFormOpen(true);
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError('');
    try {
      const data = new FormData(event.currentTarget);
      const result = editing ? await updatePlayer(editing.id, data) : await createPlayer(data);
      if (!result.ok) {
        setFormError(errorMessage[result.error] || 'The player could not be saved. Please try again.');
        return;
      }
      setFormOpen(false);
      setActionError('');
      await refresh();
    } catch {
      setFormError('The player could not be saved. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function runConfirmedAction() {
    if (!confirm) return;
    setSaving(true);
    setActionError('');
    try {
      const result = confirm.type === 'unlink'
        ? await unlinkPlayer(confirm.player.id)
        : await deletePlayer(confirm.player.id);
      if (!result.ok) {
        setActionError(errorMessage[result.error] || 'The action could not be completed.');
        setConfirm(null);
        return;
      }
      setConfirm(null);
      await refresh();
    } catch {
      setActionError('The action could not be completed. Refresh the player list and try again.');
      setConfirm(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={`guardian-admin players-page${folded ? ' folded' : ''}`} onPointerMove={(event) => {
      if (event.pointerType === 'touch') return;
      const target = (event.target as Element).closest<HTMLElement>('button,.player-surface');
      if (!target) return;
      const rect = target.getBoundingClientRect();
      target.style.setProperty('--x', `${event.clientX - rect.left}px`);
      target.style.setProperty('--y', `${event.clientY - rect.top}px`);
    }}>
      <aside>
        <div className="line brand-row">
          <Link href="/admin" aria-label="Guardians admin overview"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club" /></Link>
          <button aria-label={folded ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setFolded(!folded)}>{folded ? <ChevronRight /> : <ChevronLeft />}</button>
        </div>
        <nav aria-label="Administration">
          <Link href="/admin"><ArrowLeft /><span>Overview</span><ChevronRight /></Link>
          <Link className="selected" href="/admin/players" aria-current="page"><Users /><span>Players</span><ChevronRight /></Link>
          <a aria-disabled="true" tabIndex={-1}><ShieldCheck /><span>Events</span><span className="nav-lock">Soon</span></a>
          <a aria-disabled="true" tabIndex={-1}><Users /><span>Live boards</span><span className="nav-lock">Soon</span></a>
          <a aria-disabled="true" tabIndex={-1}><CircleUserRound /><span>Rankings</span><span className="nav-lock">Soon</span></a>
        </nav>
        <div className="player-admin-account">
          <span className="admin-avatar"><CircleUserRound /></span>
          <span className="admin-details">{adminName}<small>Administrator</small></span>
          <form action={logout}><button aria-label="Sign out"><LogOut /></button></form>
        </div>
      </aside>

      <main>
        <header className="line player-topbar">
          <div className="breadcrumb"><Link href="/admin">Club</Link><span aria-hidden="true">|</span><strong>Players</strong></div>
          <Link className="mobile-back" href="/admin"><ArrowLeft />Overview</Link>
          <span className="admin-top-name"><CircleUserRound />{adminName}</span>
        </header>

        <div className="line players-heading">
          <h1>Players</h1>
          <button className="orange register-button" onClick={openCreate}><Plus />Register player</button>
        </div>

        <section className="player-metrics" aria-label="Player register summary">
          <article className="player-surface metric-primary">
            <span>Registered players</span><strong>{players.length}</strong><Users aria-hidden="true" />
          </article>
          <article className="player-surface">
            <span>Linked accounts</span><strong>{linkedCount}</strong><ShieldCheck aria-hidden="true" />
          </article>
          <article className="player-surface">
            <span>Awaiting sign-in</span><strong>{players.length - linkedCount}</strong><UserRound aria-hidden="true" />
          </article>
        </section>

        <section className="player-register player-surface" aria-label="Registered player list">
          <div className="line register-toolbar">
            <div className="register-title"><h2>Player register</h2><span>{players.length} total</span></div>
            <label className="player-search"><Search /><span className="sr-only">Search players</span><input placeholder="Search players" value={query} onChange={(event) => setQuery(event.target.value)} /></label>
          </div>
          {actionError && <div className="player-alert" role="alert">{actionError}<button onClick={() => setActionError('')} aria-label="Dismiss message"><X /></button></div>}
          {loadError ? (
            <div className="player-empty player-error"><Users /><h3>Player register unavailable</h3><button onClick={() => void refresh()}>Try again</button></div>
          ) : players.length === 0 ? (
            <div className="player-empty">
              <span className="empty-mark"><Users /></span>
              <h3>No players registered</h3>
              <button className="outline-action" onClick={openCreate}><Plus />Register first player</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="player-empty compact-empty"><h3>No players match “{query}”</h3><button onClick={() => setQuery('')}>Clear search</button></div>
          ) : (
            <div className="player-table-wrap">
              <table className="player-table">
                <thead><tr><th scope="col">Player</th><th scope="col">Cellphone</th><th scope="col">Email address</th><th scope="col">Account</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{filtered.map((player) => (
                  <tr key={player.id}>
                    <td data-label="Player"><span className="player-avatar">{player.firstName.charAt(0)}{player.surname.charAt(0)}</span><strong>{player.firstName} {player.surname}</strong></td>
                    <td data-label="Cellphone">{player.cellphone}</td>
                    <td data-label="Email address">{player.email}</td>
                    <td data-label="Account"><span className={`account-state ${player.linked ? 'is-linked' : ''}`}><i />{player.linked ? 'Linked' : 'Awaiting sign-in'}</span></td>
                    <td data-label="Actions"><details className="player-actions"><summary aria-label={`Actions for ${player.firstName} ${player.surname}`}><Ellipsis /></summary><div className="player-action-menu">
                      <button onClick={() => openEdit(player)}>Edit player</button>
                      {player.linked && <button onClick={() => setConfirm({ type: 'unlink', player })}><UserRoundX />Unlink account</button>}
                      <button className="danger-action" onClick={() => setConfirm({ type: 'delete', player })}><Trash2 />Delete player</button>
                    </div></details></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <nav className="players-mobile-dock" aria-label="Quick navigation">
        <Link href="/admin"><ArrowLeft /><span>Overview</span></Link>
        <Link href="/admin/players" aria-current="page"><Users /><span>Players</span></Link>
      </nav>

      {formOpen && <div className="player-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setFormOpen(false); }}>
        <section className="player-modal" role="dialog" aria-modal="true" aria-labelledby="player-form-title">
          <div className="line modal-heading"><h2 id="player-form-title">{editing ? 'Edit player' : 'Register player'}</h2><button aria-label="Close" onClick={() => setFormOpen(false)}><X /></button></div>
          <form onSubmit={save}>
            <div className="player-form-grid">
              <label>First name<input name="firstName" autoComplete="given-name" maxLength={60} required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} /></label>
              <label>Surname<input name="surname" autoComplete="family-name" maxLength={60} required value={form.surname} onChange={(event) => setForm({ ...form, surname: event.target.value })} /></label>
              <label>Cellphone number<input name="cellphone" type="tel" autoComplete="tel" inputMode="tel" maxLength={30} placeholder="+27 00 000 0000" required value={form.cellphone} onChange={(event) => setForm({ ...form, cellphone: event.target.value })} /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            </div>
            {editing?.linked && editing.email.toLowerCase() !== form.email.trim().toLowerCase() && <p className="link-change-note">Changing this email will unlink the current account. The player will need to sign in again using the new registered email.</p>}
            {formError && <p className="player-form-error" role="alert">{formError}</p>}
            <div className="modal-actions"><button type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="orange" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Register player'}</button></div>
          </form>
        </section>
      </div>}

      {confirm && <div className="player-modal-backdrop confirm-backdrop">
        <section className="player-modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description">
          <div className="line modal-heading"><h2 id="confirm-title">{confirm.type === 'unlink' ? 'Unlink player account?' : 'Delete player?'}</h2><button aria-label="Close" onClick={() => setConfirm(null)}><X /></button></div>
          <p id="confirm-description">
            {confirm.type === 'unlink'
              ? `This will disconnect ${confirm.player.firstName} ${confirm.player.surname} from their account and revoke active sessions. Their player entry stays in the register. They can sign in again with ${confirm.player.email}.`
              : `This permanently removes ${confirm.player.firstName} ${confirm.player.surname} from the player register and removes their sign-in link. Existing match records are left unchanged and may continue to reference this player.`}
          </p>
          <div className="modal-actions"><button onClick={() => setConfirm(null)}>Keep player</button><button className={confirm.type === 'delete' ? 'danger-button' : 'orange'} disabled={saving} onClick={() => void runConfirmedAction()}>{saving ? 'Working…' : confirm.type === 'unlink' ? 'Unlink account' : 'Delete player'}</button></div>
        </section>
      </div>}
    </div>
  );
}
