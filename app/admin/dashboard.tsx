'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Bell, CalendarDays, ChevronLeft, ChevronRight, CircleUserRound, House, LogOut, Menu, Plus, Radio, Search, Settings, Trophy, Users, Wallet, X } from 'lucide-react';
import { changePassword, createEvent, logout, readDashboard } from './actions';
import './dashboard.css';

const pages = {Overview:House, Events:CalendarDays, 'Live boards':Radio, Players:Users, Rankings:Trophy, Finance:Wallet, Settings};
type Page = keyof typeof pages;
type Panel = Page | 'More' | 'Search' | 'Notifications' | 'Create event' | 'Account' | 'Calendar' | '';
type Club = {
  averages?: number[];
  checkouts?: number[];
  round?: {completed:number;total:number};
  boards?: {players:string[];scores:number[]}[];
  rankings?: {name:string;matches:number;average:number;points:number}[];
  players?: string[];
  fixtures?: {time:string;players:string}[];
};
const navigation = Object.keys(pages) as Page[];
const numbers = [1,2,3];

export default function Dashboard({name}:{name:string}) {
  const [fold,setFold]=useState(false);
  const [panel,setPanel]=useState<Panel>('');
  const [search,setSearch]=useState('');
  const [metric,setMetric]=useState<'averages'|'checkouts'>('averages');
  const [data,setData]=useState<Awaited<ReturnType<typeof readDashboard>>>();
  const [error,setError]=useState('');
  const [googleLinked,setGoogleLinked]=useState(false);
  const [passwordError,setPasswordError]=useState('');
  const [saving,setSaving]=useState(false);
  const [time,setTime]=useState('');
  const modal=useRef<HTMLDialogElement>(null);
  const latest=useRef(0);
  const club:Club=data?.summary || {};
  const scores=club[metric] || [];
  const round=club.round;
  const progress=round?.total ? Math.min(100,Math.round(100*round.completed/round.total)):null;
  const empty=data?'No data available':'Loading…';
  async function refresh(){
    const request=++latest.current;
    try {
      const result=await readDashboard();
      if(request===latest.current){setData(result);setError('');}
    } catch {setError('Unable to refresh club data.');}
  }
  useEffect(()=>{
    function update(){
      if(document.hidden) return;
      const hour=new Date().getHours();
      setTime(hour<12?'Good morning':hour<18?'Good afternoon':'Good evening');
      void refresh();
    }
    function shortcut(event:KeyboardEvent){
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();
        setPanel('Search');
      }
    }
    update();
    if(new URLSearchParams(location.search).get('linked') === '1'){
      setGoogleLinked(true);
      setPanel('Settings');
      history.replaceState(null,'',location.pathname);
    }
    const timer=setInterval(update,60000);
    document.addEventListener('visibilitychange',update);
    window.addEventListener('keydown',shortcut);
    return ()=>{
      clearInterval(timer);
      document.removeEventListener('visibilitychange',update);
      window.removeEventListener('keydown',shortcut);
    };
  },[]);
  useEffect(()=>{
    if(panel) modal.current?.showModal();
    else modal.current?.close();
    setSearch('');
  },[panel]);

  const nav=(page:Page)=>{
    const Icon=pages[page];
    return <button key={page} title={page} aria-label={page} className={page==='Overview'?'selected':''} onClick={()=>setPanel(page==='Overview'?'':page)}>
      <Icon/><span>{page}</span>{page!=='Overview'&&<ChevronRight/>}
    </button>;
  };
  const boards=numbers.map(n=>{
    const board=club.boards?.[n-1];
    return <article key={n} className="glass board">
      <div className="line"><h2>Board {n}</h2>{board&&<strong className="live">● Live</strong>}</div>
      {board?board.players.map((player,i)=><div key={i} className="line">{player}<b>{board.scores[i]}</b></div>):<p className="empty">{data?'No active match':empty}</p>}
    </article>;
  });
  const standings=club.rankings?.length?<table><thead><tr><th>#</th><th>Player</th><th>Played</th><th>Avg</th><th>Pts</th></tr></thead>
    <tbody>{club.rankings.map((r,i)=><tr key={i}><td>{i+1}</td><td>{r.name}</td><td>{r.matches}</td><td>{r.average}</td><td>{r.points}</td></tr>)}</tbody></table>:<p className="empty">{empty}</p>;
  const next=club.fixtures?.length?club.fixtures.map((item,i)=><p className="line" key={i}><CalendarDays/>{item.time}<strong>{item.players}</strong></p>):<p className="empty">{data?'No upcoming fixtures':empty}</p>;
  const newEvent=<button className="orange" onClick={()=>setPanel('Create event')}><Plus/>Create event</button>;
  const signOut=<form action={logout}><button><LogOut/>Sign out</button></form>;
  return <div className={'guardian-admin'+(fold?' folded':'')} onPointerMove={e=>{
    if(e.pointerType==='touch')return;
    const target=(e.target as Element).closest<HTMLElement>('button,.glass');
    if(!target)return;
    const rect=target.getBoundingClientRect();
    target.style.setProperty('--x',e.clientX-rect.left+'px');
    target.style.setProperty('--y',e.clientY-rect.top+'px');
  }}>
    <aside>
      <div className="line"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        <button aria-label={fold?'Expand sidebar':'Collapse sidebar'} onClick={()=>setFold(!fold)}>{fold?<ChevronRight/>:<ChevronLeft/>}</button>
      </div>
      <button aria-label="Search" onClick={()=>setPanel('Search')}><Search/><span>Search…</span></button>
      <nav>{navigation.map(nav)}</nav>
      <button className="account" aria-label="Account" onClick={()=>setPanel('Account')}><CircleUserRound/><span>{name}<small>Administrator</small></span></button>
    </aside>
    <main>
      <header className="line">
        <div>Club &nbsp; | &nbsp; <strong>Overview</strong></div>
        <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        <button className="finder" aria-label="Search club" onClick={()=>setPanel('Search')}><Search/><span>Search club data…</span><kbd>Ctrl K</kbd></button>
        <button aria-label="Notifications" onClick={()=>setPanel('Notifications')}><Bell/></button>
        <button aria-label="Account menu" onClick={()=>setPanel('Account')}><CircleUserRound/></button>
      </header>
      <div className="line greeting"><h1>{time||'Welcome'}, {name}</h1>
        <button className="calendar" onClick={()=>setPanel('Calendar')}><CalendarDays/>Calendar</button>{newEvent}
      </div>
      {error&&<button role="alert" onClick={refresh}>{error} Retry</button>}
      <section className="insights">
        <article className="glass performance">
          <div className="line"><h2>Club performance</h2><div className="switcher">
            <button aria-pressed={metric==='averages'} onClick={()=>setMetric('averages')}>Average</button>
            <button aria-pressed={metric==='checkouts'} onClick={()=>setMetric('checkouts')}>Checkouts</button></div></div>
          <div className="plot">
            {scores.length?<><strong>{scores.at(-1)}{metric==='checkouts'?'%':''}</strong>
              <svg viewBox="0 0 400 130" preserveAspectRatio="none" aria-label="Club performance">
                <polyline fill="none" stroke="#66baff" strokeWidth="3" points={scores.map((v,i)=>[10+i*380/Math.max(1,scores.length-1),120-v*110/Math.max(...scores,1)].join(',')).join(' ')}/>
                {scores.map((v,i)=><circle key={i} cx={10+i*380/Math.max(1,scores.length-1)} cy={120-v*110/Math.max(...scores,1)} r="4" fill="white"><title>{v}</title></circle>)}
              </svg></>:<span>{empty}</span>}
          </div>
        </article>
        <article className="glass round"><h2>Round progress</h2>
          <div><svg viewBox="0 0 220 117" aria-hidden="true">{Array.from({length:18},(_,i)=><path key={i} d="M 14 110 A 96 96 0 0 1 15.02 96" stroke={progress!==null&&i<progress*.18?'#48aaff':'#36436d'} strokeWidth="21" fill="none" transform={'rotate('+i*10+' 110 110)'}/>)}</svg>
          <strong>{progress===null?'—':progress+'%'}</strong></div>
          <p>{progress===null?(data?'No active round':empty):round?.completed+' of '+round?.total+' matches'}</p>
        </article>
      </section>
      <section className="boards">{boards}</section>
      <section className="summary">
        <article className="glass"><div className="line"><h2>Up next</h2><button onClick={()=>setPanel('Calendar')}>View all <ChevronRight/></button></div>{next}</article>
        <article className="glass"><div className="line"><h2>Season rankings</h2><button onClick={()=>setPanel('Rankings')}>View all <ChevronRight/></button></div>{standings}</article>
      </section>
    </main>
    <nav className="dock">{navigation.slice(0,3).map(nav)}<button onClick={()=>setPanel('More')}><Menu/>More</button></nav>
    <dialog ref={modal} onCancel={()=>setPanel('')} onClick={e=>{if(e.target===modal.current)setPanel('')}}>
      <div><div className="line"><h2>{panel}</h2><button aria-label="Close" onClick={()=>setPanel('')}><X/></button></div>
      {panel==='More'&&navigation.slice(3).map(nav)}
      {panel==='Search'&&<><input aria-label="Search" placeholder="Search pages and events" autoFocus value={search} onChange={e=>setSearch(e.target.value)}/>
        {navigation.filter(p=>p.toLowerCase().includes(search.toLowerCase())).map(nav)}
        {data?.events.filter(e=>e.name.toLowerCase().includes(search.toLowerCase())).map(e=><button key={e.id} onClick={()=>setPanel('Events')}>{e.name}</button>)}{newEvent}</>}
      {panel==='Rankings'&&standings}
      {panel==='Live boards'&&boards}
      {panel==='Notifications'&&<p>No notifications</p>}
      {panel==='Players'&&(club.players?.length?club.players.map(p=><p key={p}>{p}</p>):<p>{empty}</p>)}
      {panel==='Finance'&&<p>{empty}</p>}
      {(panel==='Account'||panel==='Settings')&&<><p>{name} | Administrator</p>{panel==='Settings'&&<>{googleLinked&&<p role="status">Google account linked.</p>}<form onSubmit={async e=>{
        e.preventDefault();
        setSaving(true);
        setPasswordError('');
        try{
          if(await changePassword(new FormData(e.currentTarget))) window.location.replace('/auth');
          else setPasswordError('Password could not be changed. Check your current password and confirmation.');
        }catch{setPasswordError('Password change is temporarily unavailable.');}
        finally{setSaving(false);}
      }}>
        <label>Current password<input name="current" type="password" autoComplete="current-password" required/></label>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
        <label>Confirm new password<input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
        {passwordError&&<p role="alert">{passwordError}</p>}
        <button disabled={saving}>Change password</button>
      </form><button onClick={()=>window.location.assign('/auth/google?link=1')}>Link Google account</button></>}{signOut}</>}
      {(panel==='Calendar'||panel==='Events')&&<>{newEvent}{data?.events.length?data.events.map(e=><div key={e.id}><strong>{e.name}</strong><p>{e.start.replace('T',' ')} | {e.status}</p><small>{e.format}</small></div>):<p>{data?'No events scheduled':empty}</p>}{panel==='Calendar'&&next}</>}
      {panel==='Create event'&&<form onSubmit={async e=>{
        e.preventDefault();
        const form=e.currentTarget;
        setSaving(true);
        try{
          if(await createEvent(new FormData(form))){await refresh();setPanel('Events');}
          else setError('Could not save. Check the details and duplicate events.');
        }catch{setError('Could not save the event.');}finally{setSaving(false);}
      }}>
        <label>Event name<input name="name" required maxLength={80}/></label>
        <label>Starts | South Africa<input name="start" type="datetime-local" required/></label>
        <label>Format<select name="format">{['Round robin','Round robin and knockout','Single elimination','Double elimination'].map(f=><option key={f}>{f}</option>)}</select></label>
        <button className="orange" disabled={saving}>{saving?'Saving…':'Save draft'}<ArrowRight/></button>{error&&<p role="alert">{error}</p>}
      </form>}
      </div>
    </dialog>
  </div>;
}
