'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Bell, CalendarDays, ChevronLeft, ChevronRight, CircleUserRound, House, LogOut, Menu, Plus, Radio, Search, Settings, Trophy, Users, Wallet, X } from 'lucide-react';
import { changePassword, logout, readDashboard } from './actions';
import './dashboard.css';
import './control.css';
import {liveBoards} from './fixtures/actions';
import {Control} from './control';

const pages = {Overview:House, Fixtures:CalendarDays, 'Live boards':Radio, Players:Users, Rankings:Trophy, Finance:Wallet, Settings};
type Page = keyof typeof pages;
type Panel = Page | 'More' | 'Search' | 'Notifications' | 'Account' | 'Calendar' | '';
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

function numericText(text:string){return text.split(/(\d+(?:[.,]\d+)?)/g).map((part,index)=>/^\d/.test(part)?<span className="numeric-data" key={index}>{part}</span>:part)}

function SignOutForm(){
  const [pending,setPending]=useState(false);
  return <form action={logout} onSubmit={()=>setPending(true)}><button aria-label="Sign out" disabled={pending}><LogOut/><span>{pending?'Signing out…':'Sign out'}</span></button></form>
}
export default function Dashboard({name,children,eventName,fixtures=false}:{fixtures?:boolean;name:string;eventName?:string;children?:React.ReactNode}) {
  const [fold,setFold]=useState(false);
  useEffect(()=>{try{setFold(sessionStorage.getItem('clubRail')==='closed')}catch{}},[]);
  const [panel,setPanel]=useState<Panel>('');
  const [search,setSearch]=useState('');
  const [data,setData]=useState<Awaited<ReturnType<typeof readDashboard>>>();
  const [error,setError]=useState('');
  const [passwordError,setPasswordError]=useState('');
  const [saving,setSaving]=useState(false);
  const modal=useRef<HTMLDialogElement>(null);
  const latest=useRef(0);
  const club:Club=data?.summary || {};
  const empty=data?'No data available':<span className="skeleton" role="status" aria-label="Loading"/>;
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
      void refresh();
    }
    function shortcut(event:KeyboardEvent){
      if(document.querySelector(".player-modal,.expanded,dialog[open]"))return;
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();
        setPanel('Search');
      }
    }
    update();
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

  const lit=useRef<HTMLElement|null>(null);
  function clearLight(){
    lit.current?.removeAttribute('data-lit');
    lit.current=null;
  }
  const [tip,setTip]=useState<{label:string;top:number;left:number}>();
  function hint(el:EventTarget|null){
    const button=el instanceof Element?el.closest('aside [aria-label]'):null;
    if(!button||!fold)return setTip(undefined);
    const r=button.getBoundingClientRect();
    setTip({label:button.getAttribute('aria-label')!,top:r.top+r.height/2,left:r.right+20});
  }
  const inFixtures=fixtures||!!eventName;
  const nav=(page:Page)=>{
    const Icon=pages[page];
    if(page==='Fixtures')return <Link key={page} href="/admin/fixtures" aria-current={fixtures?'page':undefined} aria-label={page} className={inFixtures?'nav-page-link selected':'nav-page-link'} onClick={()=>setPanel('')}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Players') return <Link key={page} href="/admin/players" aria-label={page} className={children&&!inFixtures?"nav-page-link selected":"nav-page-link"}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Overview'&&children)return <Link key={page} href="/admin" aria-label="Overview" className="nav-page-link"><House/><span>Overview</span></Link>;
    return <button key={page} aria-label={page} className={!children&&page==='Overview'?'selected':''} onClick={()=>{if(page==='Finance'){if(children)window.location.assign('/admin#finance');else{setPanel('');document.getElementById('finance')?.scrollIntoView({block:'center'});document.querySelector<HTMLButtonElement>('#finance button')?.focus()} }else setPanel(page==='Overview'?'':page)}}>
      <Icon/><span>{page}</span>{page!=='Overview'&&<ChevronRight/>}
    </button>;
  };
  const [liveEvents,setLiveEvents]=useState<Awaited<ReturnType<typeof liveBoards>>>();
  const [boardError,setBoardError]=useState(false);
  useEffect(()=>{
    if(panel!=='Live boards')return;
    let active=true,loading=false;
    async function update(){
      if(loading||document.hidden)return;
      loading=true;
      try{
        const events=await liveBoards();
        if(active){setLiveEvents(events);setBoardError(false)}
      }catch{if(active)setBoardError(true)}
      finally{loading=false}
    }
    void update();
    const timer=setInterval(update,3500);
    return ()=>{active=false;clearInterval(timer)};
  },[panel]);
  const boards=boardError?<p role="alert">Unable to refresh boards. Retrying…</p>:
    !liveEvents?<span className="skeleton" role="status" aria-label="Loading boards"/>:!liveEvents.length?<p>No live fixtures.</p>:
    liveEvents.map(event=><section key={event.id} className="live-event">
      <Link className="nav-page-link" href={'/admin/fixtures/'+event.id} onClick={()=>setPanel('')}>
        {event.name}<ArrowRight/>
      </Link>
      {event.boards.map(({board,online,players,left,legs})=><article key={board} className="glass">
        <div className="line"><h2>Board {board}</h2>
          <strong className={online?'live':''}>{!online?'Offline':players.length?'Live':'Ready'}</strong>
        </div>
        {players.map((name,i)=><div key={i} className="line"><span>{name}</span><strong>{legs[i]} | {left[i]} left</strong></div>)}
      </article>)}
    </section>);
  const standings=club.rankings?.length?<table><thead><tr><th>#</th><th>Player</th><th>Played</th><th>Avg</th><th>Pts</th></tr></thead>
    <tbody>{club.rankings.map((r,i)=><tr key={i}><td className="numeric-data">{i+1}</td><td>{r.name}</td><td className="numeric-data">{r.matches}</td><td className="numeric-data">{r.average}</td><td className="numeric-data">{r.points}</td></tr>)}</tbody></table>:<p className="empty">{empty}</p>;
  const next=club.fixtures?.length?club.fixtures.map((item,i)=><p className="line" key={i}><CalendarDays/>{numericText(item.time)}<strong>{item.players}</strong></p>):<p className="empty">{data?'No upcoming fixtures':empty}</p>;
  const newEvent=<Link className="orange new-link" href="/admin" onClick={()=>setPanel('')}><Plus/>Create fixtures</Link>;
  const signOut=<SignOutForm/>;
  return <div className={'guardian-admin command'+(fold?' folded':'')} onPointerLeave={clearLight} onPointerCancel={clearLight} onPointerMove={e=>{
    if(e.pointerType==='touch')return clearLight();
    const target=(e.target as Element).closest<HTMLElement>('button,a,.glass,.player-surface,summary');
    if(target!==lit.current)clearLight();
    if(!target||target.matches(':disabled,[aria-disabled=true]'))return;
    if(!lit.current){lit.current=target;target.setAttribute('data-lit','')}
    const rect=target.getBoundingClientRect();
    target.style.setProperty('--x',e.clientX-rect.left+'px');
    target.style.setProperty('--y',e.clientY-rect.top+'px');
  }}>
    {fold&&tip&&<div className="nav-tip" style={{top:tip.top,left:tip.left}}>{tip.label}</div>}
    <aside onMouseOver={e=>hint(e.target)} onMouseLeave={()=>setTip(undefined)} onFocus={e=>hint(e.target)} onBlur={()=>setTip(undefined)} onScroll={()=>setTip(undefined)}>
      <div className="line"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
      <button aria-label={fold?'Expand sidebar':'Collapse sidebar'} onClick={()=>{setTip(undefined);setFold(!fold);try{sessionStorage.setItem('clubRail',fold?'open':'closed')}catch{}}}>{fold?<ChevronRight/>:<ChevronLeft/>}</button></div>
      <nav>{navigation.map(nav)}</nav>
      {signOut}
    </aside>
    <main>
      <header className="line">
        <div>Club &nbsp; | &nbsp; <strong>{inFixtures?<><Link href="/admin/fixtures">Fixtures</Link>{eventName&&' | '+eventName}</>:children?'Players':'Overview'}</strong></div>
        <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        <button className="finder" aria-label="Search club" onClick={()=>setPanel('Search')}><Search/><span>Search club data…</span><kbd>Ctrl K</kbd></button>
        <Link className="home-link" href="/home" aria-label="Home"><House/></Link>
        <button aria-label="Notifications" onClick={()=>setPanel('Notifications')}><Bell/></button>
        <button aria-label="Account menu" onClick={()=>setPanel('Account')}><CircleUserRound/></button>
      </header>
      {children||<>
        <div className="line greeting"><h1>Club control</h1><button className="calendar" onClick={()=>setPanel('Calendar')}><CalendarDays/>Calendar</button></div>
        {error&&<button role="alert" onClick={refresh}>{error} Retry</button>}
        <Control refresh={refresh}/>
      </>}
    </main>
    <nav className="dock">{navigation.slice(0,3).map(nav)}<button onClick={()=>setPanel('More')}><Menu/>More</button></nav>
    <dialog className={panel==='More'?'dock-menu':'panel-dialog'} ref={modal} onCancel={()=>setPanel('')} onClick={e=>{if(e.target===modal.current)setPanel('')}}>
      <div><div className="line"><h2>{panel}</h2><button aria-label="Close" onClick={()=>setPanel('')}><X/></button></div>
      {panel==='More'&&<div className="more-links">{navigation.slice(3).map(page=>nav(page))}</div>}
      {panel==='Search'&&<><input aria-label="Search" placeholder="Search pages and events" autoFocus value={search} onChange={e=>setSearch(e.target.value)}/>
        {navigation.filter(p=>p.toLowerCase().includes(search.toLowerCase())).map(nav)}
        {data?.events.filter(e=>e.name.toLowerCase().includes(search.toLowerCase())).map(e=><Link className="nav-page-link" key={e.id} href={"/admin/fixtures/"+e.id} onClick={()=>setPanel("")}>{e.name}<ChevronRight/></Link>)}{newEvent}</>}
      {panel==='Rankings'&&standings}
      {panel==='Live boards'&&boards}
      {panel==='Notifications'&&<p>No notifications</p>}

      {panel==='Finance'&&<p>{empty}</p>}
      {(panel==='Account'||panel==='Settings')&&<><p>{name} | Administrator</p>{panel==='Settings'&&<><form noValidate onSubmit={async e=>{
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
        <button disabled={saving}>{saving?'Changing password…':'Change password'}</button>
      </form></>}{signOut}</>}
      {panel==='Calendar'&&<>{newEvent}{data?.events.length?data.events.map(e=><div key={e.id}><strong>{e.name}</strong><p>{numericText(e.start.replace('T',' '))} | {e.status}</p><small>{e.format}</small><Link className="nav-page-link" href={"/admin/fixtures/"+e.id} onClick={()=>setPanel("")}>Open fixtures <ChevronRight/></Link></div>):<p>{data?'No events scheduled':empty}</p>}{panel==='Calendar'&&next}</>}

      </div>
    </dialog>
  </div>;
}
