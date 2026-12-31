'use client';
import {LiveReadGate} from '@/app/live-read-gate';


import {navigateDocument} from '@/app/route-handoff';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from '@/app/page-link';
import { ArrowRight, Bell, CalendarDays, ChevronLeft, ChevronRight, House, Menu, Plus, Radio, Search, Settings, Shield, Trophy, Users, Wallet, X } from 'lucide-react';
import { changePassword, readDashboard } from './actions';
import './dashboard.css';
import './control.css';
import './finance/overview.css';
import './finance/finance.css';
import QuickDock from './quick-dock';
import SignOutForm from './sign-out-form';
import FinancePeriodPicker from './finance/period-picker';
import {clubDay} from '@/lib/ledger';
import {QuickFinanceContext,type QuickLedgerAccess} from './finance/quick-finance-context';
import {liveBoards} from './fixtures/actions';
import {ClubCalendar} from './calendar';
import {Control} from './control';
import {DialogSkeleton} from '../modal-skeleton';
import type {AdminDashboardMode} from '@/lib/admin-dashboard';

const pages = {Overview:House, Fixtures:CalendarDays, 'Live boards':Radio, Players:Users, Teams:Shield, Rankings:Trophy, Finance:Wallet, Notifications:Bell, Settings};
type Page = keyof typeof pages;
type Panel = Page | 'More' | 'Search' | 'Account' | 'Calendar' | '';

const navigation = Object.keys(pages) as Page[];


export default function Dashboard({name,children,eventName,fixtures=false,finance=false,teams=false,notifications=false,overviewMode,profileMode,financePeriod,financeCurrent,financeSection}:{notifications?:boolean;finance?:boolean;fixtures?:boolean;teams?:boolean;name:string;eventName?:string;children?:React.ReactNode;overviewMode?:AdminDashboardMode;profileMode:AdminDashboardMode;financePeriod?:string;financeCurrent?:string;financeSection?:string}) {
  const quickSource=useRef<QuickLedgerAccess|null>(null);
  const financeProfile=profileMode==='finance';
  const floatingOnly=financeProfile||!!financeSection||notifications;
  // Presentation hint only: the destination loading shell never makes an auth or data request.
  useLayoutEffect(()=>{document.documentElement.dataset.adminShell=financeProfile?'finance':'club';if(overviewMode)document.documentElement.dataset.adminOverview=overviewMode;try{sessionStorage.setItem('guardians.adminShell',financeProfile?'finance':'club')}catch{}},[financeProfile,overviewMode]);
  const visibleNavigation=financeProfile?navigation.filter(page=>!['Fixtures','Live boards','Rankings'].includes(page)):navigation;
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
  const empty=error?<p role="status">Calendar unavailable.</p>:<DialogSkeleton label="Loading calendar" variant="calendar"/>;
  async function refresh(){
    const request=++latest.current;
    try {
      const result=await readDashboard();
      if(request===latest.current){setData(result);setError('');}
    } catch {setError('Unable to refresh club data.');}
  }
  useEffect(()=>{
    function update(){
      if(document.hidden||!(panel==='Calendar'||panel==='Search'&&!financeProfile)) return;
      void refresh();
    }
    update();
    document.addEventListener('visibilitychange',update);
    return ()=>{document.removeEventListener('visibilitychange',update)};
  },[panel,financeProfile]);
  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if(document.querySelector(".player-modal,.expanded,dialog[open]"))return;
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'){
        event.preventDefault();
        setPanel('Search');
      }
    }
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  },[]);
  useEffect(()=>{
    if(panel) modal.current?.showModal();
    else modal.current?.close();
    setSearch('');
  },[panel,financeProfile]);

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
  const financeHome=overviewMode==='finance';
  const isOverview=!!overviewMode||!children;
  const currentMonth=financeCurrent??clubDay(Date.now()).slice(0,7);
  const dockPeriod=financePeriod??currentMonth;
  const financeDock=financeProfile||overviewMode==='finance'||!!financeSection||notifications;
  const nav=(page:Page)=>{
    const Icon=pages[page];
    if(page==='Finance'||page==='Rankings')return <Link key={page} href={page==='Finance'?'/admin?dashboard=finance':'/rankings'} aria-current={financeHome&&page==='Finance'?'page':undefined} className={(financeHome||finance)&&page==='Finance'?'nav-page-link selected':'nav-page-link'} aria-label={page} onClick={()=>setPanel('')}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Fixtures')return <Link key={page} href="/admin/fixtures" aria-current={fixtures?'page':undefined} aria-label={page} className={inFixtures?'nav-page-link selected':'nav-page-link'} onClick={()=>setPanel('')}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Notifications')return <Link key={page} href="/admin/notifications" prefetch={false} aria-current={notifications?'page':undefined} aria-label={page} className={notifications?'nav-page-link selected':'nav-page-link'} onClick={()=>setPanel('')}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Teams')return <Link key={page} href="/admin/teams" aria-current={teams?'page':undefined} aria-label={page} className={teams?'nav-page-link selected':'nav-page-link'} onClick={()=>setPanel('')}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Players') return <Link onClick={()=>setPanel('')} key={page} href="/admin/players" aria-label={page} className={children&&!isOverview&&!inFixtures&&!finance&&!teams&&!notifications?"nav-page-link selected":"nav-page-link"}><Icon/><span>{page}</span><ChevronRight/></Link>;
    if(page==='Overview'&&(!isOverview||financeHome))return <Link key={page} href="/admin" aria-label="Overview" className="nav-page-link"><House/><span>Overview</span></Link>;
    return <button key={page} aria-label={page} className={isOverview&&page==='Overview'?'selected':''} onClick={()=>{setPanel(page==='Overview'?'':page)}}>
      <Icon/><span>{page}</span>{page!=='Overview'&&<ChevronRight/>}
    </button>;
  };
  const [liveEvents,setLiveEvents]=useState<Awaited<ReturnType<typeof liveBoards>>>();
  const [boardError,setBoardError]=useState(false);
  useEffect(()=>{
    if(panel!=='Live boards'||financeProfile)return;
    let active=true,loading=false,nextRead=0;
    const gate=new LiveReadGate();
    async function update(){
      if(loading||document.hidden||Date.now()<nextRead)return;
      loading=true;
      try{
        const ticket=await gate.check(15000);if(!active||!ticket)return;
        const events=await liveBoards();gate.success(ticket);
        nextRead=Date.now()+(events.some(e=>e.boards.some(b=>b.online&&b.players.length))?0:events.some(e=>!e.scheduleOnly)?6000:events.length?28000:12000);
        if(active){setLiveEvents(events);setBoardError(false)}
      }catch{gate.failure();if(active)setBoardError(true)}
      finally{loading=false}
    }
    void update();
    const timer=setInterval(update,3500);
    return ()=>{active=false;clearInterval(timer)};
  },[panel,financeProfile]);
  const boards=boardError?<p role="alert">Unable to refresh boards. Retrying…</p>:
    !liveEvents?<DialogSkeleton label="Loading boards" rows={5}/>:!liveEvents.length?<p>No live fixtures.</p>:
    liveEvents.map(event=><section key={event.id} className="live-event">
      <Link className="nav-page-link" href={'/admin/fixtures/'+event.id} onClick={()=>setPanel('')}>
        {event.name}<ArrowRight/>
      </Link>
      {event.scheduleOnly&&<p>Doubles | Fixtures active. Scoring pending.</p>}
      {event.boards.map(({board,online,players,left,legs,paused})=><article key={board} className="glass">
        <div className="line"><h2>Board {board}</h2>
          <strong className="board-state" data-state={!online?'offline':paused?'paused':players.length?'live':'ready'}>{!online?'Offline':paused?'Paused':players.length?'Live':'Ready'}</strong>
        </div>
        {players.map((name,i)=><div key={i} className="line"><span>{name}</span><strong>{legs[i]} | {left[i]} left</strong></div>)}
      </article>)}
    </section>);
  const newEvent=<Link className="orange new-link" href="/admin" onClick={()=>setPanel('')}><Plus/>Create fixtures</Link>;
  const signOut=<SignOutForm/>;
  return <QuickFinanceContext.Provider value={quickSource}><div className={'guardian-admin command'+(floatingOnly?' finance-profile':'')+(fold&&!floatingOnly?' folded':'')} onPointerLeave={clearLight} onPointerCancel={clearLight} onPointerMove={e=>{
    if(e.pointerType==='touch')return clearLight();
    const target=(e.target as Element).closest<HTMLElement>('button,a,.glass,.player-surface,summary');
    if(target!==lit.current)clearLight();
    if(!target||target.matches(':disabled,[aria-disabled=true]'))return;
    if(!lit.current){lit.current=target;target.setAttribute('data-lit','')}
    const rect=target.getBoundingClientRect();
    target.style.setProperty('--x',e.clientX-rect.left+'px');
    target.style.setProperty('--y',e.clientY-rect.top+'px');
  }}>
    {!floatingOnly&&fold&&tip&&<div className="nav-tip" style={{top:tip.top,left:tip.left}}>{tip.label}</div>}
    {!floatingOnly&&<aside onMouseOver={e=>hint(e.target)} onMouseLeave={()=>setTip(undefined)} onFocus={e=>hint(e.target)} onBlur={()=>setTip(undefined)} onScroll={()=>setTip(undefined)}>
      <div className="line">{financeHome?<Link href="/home" aria-label="Home" className="finance-rail-home"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/></Link>:<img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>}
      <button aria-label={fold?'Expand sidebar':'Collapse sidebar'} onClick={()=>{setTip(undefined);setFold(!fold);try{sessionStorage.setItem('clubRail',fold?'open':'closed')}catch{}}}>{fold?<ChevronRight/>:<ChevronLeft/>}</button></div>
      <nav>{visibleNavigation.map(nav)}{financeHome&&<button aria-label="Search club" onClick={()=>setPanel('Search')}><Search/><span>Search</span></button>}</nav>
      {signOut}
    </aside>}
    <main className={financeHome?'finance-main':financeSection?'finance-ledger-main':notifications?'notifications-main':undefined}>
      {notifications&&<header className="dispatch-header"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/><h1>Notifications</h1><Link className="home-link" href="/home" aria-label="Home"><House/></Link><SignOutForm iconOnly/></header>}
        {!financeHome&&financeSection&&<header className="subs-header"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/><h1>{financeSection==="subs"?"Member subs":financeSection==="wine"?"Wine bill":"Bank transactions"}</h1><Link className="home-link" href="/home" aria-label="Home"><House/></Link><SignOutForm iconOnly/></header>}
        {!financeHome&&!financeSection&&!notifications&&<header className="line">
        <div>Club &nbsp; | &nbsp; <strong>{inFixtures?<>{financeProfile?'Fixtures':<Link href="/admin/fixtures">Fixtures</Link>}{eventName&&' | '+eventName}</>:finance?'Finance':teams?'Teams':notifications?'Notifications':children?'Players':'Overview'}</strong></div>
        <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        {!financeProfile&&<button className="finder" aria-label="Search club" onClick={()=>setPanel('Search')}><Search/><span>Search club data…</span><kbd>Ctrl K</kbd></button>}
        <Link className="home-link" href="/home" aria-label="Home"><House/></Link>
        <SignOutForm iconOnly/>
      </header>}
      {children||<>
        <div className="line greeting dashboard-greeting"><h1>Club control</h1><button className="calendar" onClick={()=>setPanel('Calendar')}><CalendarDays/>Calendar</button></div>
        {error&&<button role="alert" onClick={refresh}>{error} Retry</button>}
        <Control/>
      </>}
    </main>
    <QuickDock desktopDock={floatingOnly} financeDock={financeDock} financeOverview={overviewMode==='finance'} left={financeProfile?<>{nav('Finance')}{nav('Notifications')}</>:<>{nav('Overview')}{nav(financeDock?'Finance':'Fixtures')}</>} right={financeProfile||financeSection?<FinancePeriodPicker period={dockPeriod} current={currentMonth} dock isOverview={financeHome} hrefBase={financeSection?'/admin/finance/'+financeSection:undefined}/>:nav(financeDock?'Notifications':'Live boards')} more={financeProfile?nav('Settings'):<button className={panel==='More'?'dock-more selected':'dock-more'} aria-haspopup="dialog" aria-expanded={panel==='More'} aria-controls="admin-panel-dialog" onClick={()=>setPanel('More')}><Menu aria-hidden="true"/><span>More</span></button>}/>
    <dialog id="admin-panel-dialog" aria-label={panel} className={panel==='More'?'dock-menu':panel==='Calendar'?'club-calendar data-loading-modal calendar-data-modal':panel==='Search'||panel==='Live boards'?'panel-dialog data-loading-modal':'panel-dialog'} ref={modal} onCancel={()=>setPanel('')} onClick={e=>{if(e.target===modal.current)setPanel('')}}>
      <div><div className="line"><h2>{panel}</h2><button aria-label="Close" onClick={()=>setPanel('')}><X/></button></div>
      {panel==='More'&&!financeProfile&&<div className="more-links">{(financeSection?visibleNavigation.filter(page=>!['Overview','Finance'].includes(page)):financeDock?visibleNavigation.filter(page=>!['Overview','Finance','Notifications'].includes(page)):visibleNavigation.slice(3)).map(page=>nav(page))}
        {financeHome&&<><button onClick={()=>setPanel('Search')}><Search/>Search<ChevronRight/></button>{signOut}</>}
      </div>}
      {panel==='Search'&&<><input aria-label="Search" placeholder={financeProfile?'Search pages':'Search pages and events'} autoFocus value={search} onChange={e=>setSearch(e.target.value)}/>
        {visibleNavigation.filter(p=>p.toLowerCase().includes(search.toLowerCase())).map(nav)}
        {!financeProfile&&!data&&!error&&<DialogSkeleton label="Loading fixtures" rows={3}/>}
        {!financeProfile&&data?.events.filter(e=>e.name.toLowerCase().includes(search.toLowerCase())).map(e=><Link className="nav-page-link" key={e.id} href={"/admin/fixtures/"+e.id} onClick={()=>setPanel("")}>{e.name}<ChevronRight/></Link>)}{!financeProfile&&newEvent}</>}
      {panel==='Live boards'&&!financeProfile&&boards}

      {(panel==='Account'||panel==='Settings')&&<><p>{name} | Administrator</p>{panel==='Settings'&&<><form noValidate onSubmit={async e=>{
        e.preventDefault();
        setSaving(true);
        setPasswordError('');
        try{
          if(await changePassword(new FormData(e.currentTarget))) navigateDocument('/auth',true);
          else setPasswordError('Password could not be changed. Check your current password and confirmation.');
        }catch{setPasswordError('Password change is temporarily unavailable.');}
        finally{setSaving(false);}
      }}>
        <label>Current password<input name="current" type="password" autoComplete="current-password" required/></label>
        <label>New password<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
        <label>Confirm new password<input name="confirmation" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label>
        {passwordError&&<p role="alert">{passwordError}</p>}
        <button className="orange password-save" disabled={saving}>{saving?'Changing password…':'Change password'}</button>
      </form></>}{signOut}</>}
      {(panel==='Calendar'||panel==='Search'&&!financeProfile)&&error&&<button onClick={refresh}>Retry loading fixtures</button>}
      {panel==='Calendar'&&(data?<ClubCalendar events={data.events} close={()=>setPanel('')}/>:empty)}

      </div>
    </dialog>
  </div></QuickFinanceContext.Provider>;
}
