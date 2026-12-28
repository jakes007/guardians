'use client';


import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Bell, BellOff, Clock3, LayoutDashboard, ShieldCheck, Unlink, Phone, Mail, Pencil, Plus, Search, Trash2, UserRoundX, Users, X } from 'lucide-react';
import { createPlayer, deletePlayer, readPlayers, unlinkPlayer, updatePlayer } from '../actions';

import type { PlayerRecord,PlayerPage,PlayerCursor } from '@/lib/players';
import {formatPlayerLogin,validLoginTime} from '@/lib/player-login';
import {loginNoticeEvent} from '@/lib/player-login-notice';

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
  action,
  guestName,
  initialPlayers,
  initialLoadError,
}: {
  action?: string;
  guestName?: string;
  initialPlayers: PlayerPage;
  initialLoadError: boolean;
}) {
  const [players, setPlayers] = useState(initialPlayers.players);
  const [counts,setCounts]=useState({total:initialPlayers.total,linked:initialPlayers.linked});
  const [next,setNext]=useState(initialPlayers.next),[trail,setTrail]=useState<(PlayerCursor|null)[]>([null]),[loading,setLoading]=useState(false);
  const request=useRef(0),last=useRef(JSON.stringify([action==='links'?'Linked':'All','',null]));
  const [loadError, setLoadError] = useState(initialLoadError);
  const [filter, setFilter] = useState(action==='links'?'Linked':'All');
  const [query, setQuery] = useState('');
  const [formOpen, setFormOpen] = useState(action==="register");
  const [editing, setEditing] = useState<PlayerRecord | null>(null);
  const [fromGuest,setFromGuest]=useState(!!guestName);
  const [form, setForm] = useState<PlayerForm>(()=>{const [firstName='',...surname]=(guestName||'').trim().split(/\s+/);return guestName?{...emptyForm,firstName,surname:surname.join(' ')}:emptyForm});
  const [confirm, setConfirm] = useState<ConfirmAction>(null);
  const [formError, setFormError] = useState('');
  const [actionError, setActionError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(()=>{
    let feed:EventSource|undefined;
    function connect(){
      feed?.close();
      if(document.hidden)return;
      const source=new EventSource('/api/player-links');
      feed=source;
      source.onmessage=event=>{
        if(source!==feed)return;
        const linked=new Set<string>(JSON.parse(event.data));
        setCounts(v=>({...v,linked:linked.size}));
        setPlayers(rows=>rows.map(row=>{
          const active=linked.has(row.id);
          return active===row.linked ? row : {...row,linked:active,lastLoginAt:undefined,pushEnabled:undefined,resetPending:active?false:row.resetPending};
        }));
      };
      source.addEventListener('login-notice',event=>{
        if(source!==feed)return;
        try{window.dispatchEvent(new CustomEvent(loginNoticeEvent,{detail:JSON.parse(event.data)}))}catch{/* Ignore a malformed notification. */}
      });
      source.addEventListener('login',event=>{
        if(source!==feed)return;
        try{const dates=JSON.parse(event.data) as Record<string,unknown>;setPlayers(rows=>rows.map(row=>{const date=dates[row.id];return row.linked&&validLoginTime(date)&&date>(row.lastLoginAt??0)?{...row,lastLoginAt:date}:row}))}catch{/* Ignore malformed events. */}
      });
    }
    connect();
    document.addEventListener('visibilitychange',connect);
    window.addEventListener('online',connect);
    return ()=>{
      feed?.close();
      document.removeEventListener('visibilitychange',connect);
      window.removeEventListener('online',connect);
    };
  },[]);

  const filtered=players.filter(player=>(filter==='All'||player.linked===(filter==='Linked'))&&[player.firstName,player.surname,player.cellphone,player.email].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const cursor=trail.at(-1)??null;
  const refresh=async(f=filter,q=query,c=cursor)=>{
    const token=++request.current;setLoading(true);
    try{const result=await readPlayers(f,q,c);if(token!==request.current)return;
      setLoadError(!result.ok);
      if(result.ok){setPlayers(result.page.players);setCounts({total:result.page.total,linked:result.page.linked});setNext(result.page.next)}
    }catch{if(token===request.current)setLoadError(true)}finally{if(token===request.current)setLoading(false)}
  };
  useEffect(()=>{
    const key=JSON.stringify([filter,query,cursor]);if(key===last.current)return;
    last.current=key;++request.current;setLoading(true);const timer=setTimeout(()=>void refresh(),query?350:0);
    return ()=>{clearTimeout(timer);++request.current};
  },[filter,query,cursor]);
  const chooseFilter=(value:string)=>{setTrail([null]);setFilter(value)};
  const chooseQuery=(value:string)=>{setTrail([null]);setQuery(value)};

  function openCreate() {
    setFromGuest(false);setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setFormOpen(true);
  }

  function openEdit(player: PlayerRecord) {
    setFromGuest(false);setEditing(player);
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
      setFormOpen(false);chooseFilter('All');chooseQuery('');
      setActionError('');
      await refresh('All','',null);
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
        ? await unlinkPlayer(confirm.player.id,confirm.player.email)
        : await deletePlayer(confirm.player.id);
      if (!result.ok) {
        setActionError(errorMessage[result.error] || 'The action could not be completed.');
        setConfirm(null);
        await refresh();
        return;
      }
      const id=confirm.player.id;
      setPlayers(rows=>confirm.type==='unlink'
        ? rows.map(row=>row.id===id?{...row,linked:false,lastLoginAt:undefined,pushEnabled:undefined,resetPending:false}:row)
        : rows.filter(row=>row.id!==id));
      setConfirm(null);
      await refresh();
    } catch {
      setActionError('The action could not be completed. Refresh the player list and try again.');
      setConfirm(null);
      await refresh().catch(()=>setLoadError(true));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="directory">
        <div className="line players-heading">
          <h1>Players</h1>
          <button className="orange register-button" onClick={openCreate}><Plus />Register player</button>
        </div>

        <section className="roster-hub" aria-label="Player register">
          <div className="roster-toolbar">
            <div className="roster-filters" aria-label="Account filters">
              {['All','Linked','Not linked'].map((v,i)=><button key={v} aria-pressed={v===filter} onClick={()=>chooseFilter(v)}>{v}<b>{loadError?'…':[counts.total,counts.linked,Math.max(0,counts.total-counts.linked)][i]}</b></button>)}
            </div>
            <label className="roster-search"><Search aria-hidden="true"/><input aria-label="Search players" placeholder="Search players" value={query} maxLength={260} onChange={e=>chooseQuery(e.target.value)}/>
              {query&&<button aria-label="Clear search" onClick={()=>chooseQuery('')}><X/></button>}
            </label>
          </div>
          {actionError && <div className="player-alert" role="alert">{actionError}<button onClick={() => setActionError('')} aria-label="Dismiss message"><X /></button></div>}
          {loading&&<p role="status">Loading players…</p>}
          {loadError ? (
            <div className="player-empty player-error"><Users /><h3>Player register unavailable</h3><button onClick={() => void refresh()}>Try again</button></div>
          ) : counts.total === 0 ? (
            <div className="player-empty">
              <img className="empty-knight" src="/guardians/guardian-folded.webp" alt=""/>
              <h3>No players registered</h3>
              <button className="outline-action" onClick={openCreate}><Plus />Register first player</button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="player-empty compact-empty"><h3>No matching players</h3><button onClick={() => {chooseQuery('');chooseFilter('All')}}>Clear filters</button></div>
          ) : (
            <div className="member-grid">
              {filtered.map(player=>{
                const name=player.firstName+' '+player.surname;
                const pushState=!player.linked?'disabled':player.pushEnabled===true?'enabled':player.pushEnabled===false?'disabled':'unknown';
                return <article key={player.id} className="player-surface member-card" aria-label={name}>
                  <div className="member-head">
                    <div className="member-initials" aria-hidden="true">{player.firstName.charAt(0)}{player.surname.charAt(0)}</div>
                    <div><h2>{name}</h2>
                      <span className="member-status" data-linked={player.linked}>
                        {player.linked?<ShieldCheck/>:<Unlink/>}{player.resetPending?'Reset incomplete':player.linked?'Account linked':'Not linked'}
                      </span>
                    </div>
                  </div>
                  <div className="member-contact">
                    <a href={'tel:'+player.cellphone}><Phone/><span className="numeric-data">{player.cellphone}</span></a>
                    <a href={'mailto:'+player.email}><Mail/><span>{player.email}</span></a>
                    {player.linked&&<div className="member-login"><Clock3 aria-hidden="true"/><div><span className="member-login-label">Last login</span>{validLoginTime(player.lastLoginAt)?<time className="numeric-data" dateTime={new Date(player.lastLoginAt).toISOString()}>{formatPlayerLogin(player.lastLoginAt)}</time>:<span>Not recorded</span>}</div></div>}
                    <div className="member-push-status" data-push={pushState} title={pushState==='enabled'?'At least one registered notification device. Delivery depends on device settings.':pushState==='unknown'?'Refresh the page to check notification registration.':'No registered notification device for the linked account.'}>{pushState==='disabled'?<BellOff aria-hidden="true"/>:<Bell aria-hidden="true"/>}<span>{pushState==='enabled'?'Notifications enabled':pushState==='disabled'?'Notifications not enabled':'Notification status unavailable'}</span></div>
                  </div>
                  <a className="preview-player" href={'/admin/players/'+player.id}><LayoutDashboard/>View dashboard</a>
                  <div className="member-controls">
                    <button onClick={()=>openEdit(player)}><Pencil/>Edit</button>
                    <button aria-label={player.resetPending?'Retry reset':player.linked?'Unlink':'Reset access'} onClick={()=>setConfirm({type:'unlink',player})}><UserRoundX/>{player.resetPending?'Retry reset':player.linked?'Unlink':'Reset'}</button>
                    <button className="remove-member" onClick={()=>setConfirm({type:'delete',player})}><Trash2/>Delete</button>
                  </div>
                </article>
              })}
            </div>
          )}
          {(trail.length>1||next)&&<div className="directory-pages" aria-label="Player pages"><button disabled={loading||trail.length===1} onClick={()=>setTrail(v=>v.slice(0,-1))} aria-label="Previous player page"><ChevronLeft/></button><span>Page {trail.length}</span><button disabled={loading||!next} onClick={()=>{if(next)setTrail(v=>[...v,next])}} aria-label="Next player page"><ChevronRight/></button></div>}
        </section>


      {formOpen && <div className="player-modal-backdrop" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget&&!saving) setFormOpen(false); }}>
        <section className="player-modal" role="dialog" aria-modal="true" aria-labelledby="player-form-title">
          <div className="line modal-heading"><h2 id="player-form-title">{editing ? 'Edit player' : 'Register player'}</h2><button aria-label="Close" onClick={() => setFormOpen(false)}><X /></button></div>
          <form noValidate onSubmit={save}>
            {fromGuest&&!editing&&<p className="link-change-note">Register this guest for future events. Their past guest results stay unchanged and won't be added to club rankings.</p>}
            <div className="player-form-grid">
              <label>First name<input name="firstName" autoComplete="given-name" maxLength={60} required value={form.firstName} onChange={(event) => setForm({ ...form, firstName: event.target.value })} /></label>
              <label>Surname<input name="surname" autoComplete="family-name" maxLength={60} required value={form.surname} onChange={(event) => setForm({ ...form, surname: event.target.value })} /></label>
              <label>Cellphone number<input className="numeric-data" name="cellphone" type="tel" autoComplete="tel" inputMode="tel" maxLength={30} placeholder="+27 00 000 0000" required value={form.cellphone} onChange={(event) => setForm({ ...form, cellphone: event.target.value })} /></label>
              <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
            </div>
            {editing?.linked && editing.email.toLowerCase() !== form.email.trim().toLowerCase() && <p className="link-change-note">Changing this email will unlink the current account. The player will need to sign in again using the new registered email.</p>}
            {formError && <p className="player-form-error" role="alert">{formError}</p>}
            <div className="modal-actions"><button type="button" onClick={() => setFormOpen(false)}>Cancel</button><button className="orange" disabled={saving}>{saving ? editing?'Saving…':'Registering…' : editing ? 'Save changes' : 'Register player'}</button></div>
          </form>
        </section>
      </div>}

      {confirm && <div className="player-modal-backdrop confirm-backdrop" onPointerDown={event=>{if(event.target===event.currentTarget&&!saving)setConfirm(null)}}>
        <section className="player-modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-description">
          <div className="line modal-heading"><h2 id="confirm-title">{confirm.type === 'unlink' ? 'Reset player access?' : 'Delete player?'}</h2><button aria-label="Close" onClick={() => setConfirm(null)}><X /></button></div>
          <p id="confirm-description">
            {confirm.type === 'unlink'
              ? `Remove the Guardians password and Google sign-in link for ${confirm.player.firstName} ${confirm.player.surname} (${confirm.player.email}) and end their sessions? They must verify again by email or Google. Their Google account, club record, results and balances are kept.`
              : `This permanently removes ${confirm.player.firstName} ${confirm.player.surname} from the player register and removes their sign-in link. Existing match records are left unchanged and may continue to reference this player.`}
          </p>
          <div className="modal-actions"><button onClick={() => setConfirm(null)}>Keep player</button><button className={confirm.type === 'delete' ? 'danger-button' : 'orange'} disabled={saving} onClick={() => void runConfirmedAction()}>{saving ? confirm.type==='unlink'?'Unlinking…':'Deleting…' : confirm.type === 'unlink' ? 'Reset access' : 'Delete player'}</button></div>
        </section>
      </div>}
    </div>
  );
}
