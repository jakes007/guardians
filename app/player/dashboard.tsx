'use client';

import {navigateDocument} from '@/app/route-handoff'; import {Bone,PlaceholderRows} from '../route-skeleton';
import Link from '@/app/page-link';
import {useRouter} from 'next/navigation';
import {useEffect,useState,useTransition,useRef} from 'react';
import {House,Radio,CalendarDays,ChevronRight,ChevronLeft,RefreshCw,Wine,Wallet,ChartNoAxesColumn,Coins,X,Trophy,LayoutDashboard} from 'lucide-react';
import {clubStatement,myStatement} from './club';
import {MemberSignOut} from './sign-out';
import {NotificationBell} from './notification-bell';
import {PlayerSettings} from './settings';
import {useLiveFixtures,WatchBoardPicker} from './watch-board-picker';
import type {Personal} from './data';

type Night=Personal['events'][number];
type Game=Night['games'][number];
const zar=new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'});
const money=(v:number)=>zar.format(v/100);
const date=(d:string)=>new Date(d.slice(0,10)+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
const outcome=(g:Game)=>g.won>g.lost?'Win':g.won===g.lost?'Draw':'Loss';
const accounts=['Member subs','Wine bill'];
function stats(games:Game[]){
  const visits=games.flatMap(g=>g.stats?[g.stats]:[]);
  const sum=(k:Exclude<keyof typeof visits[number],'members'>)=>visits.reduce((n,v)=>n+v[k],0);
  const darts=sum('darts'),wins=games.filter(g=>g.won>g.lost).length,losses=games.filter(g=>g.won<g.lost).length;
  return {wins,losses,draws:games.length-wins-losses,recorded:visits.length,
    average:darts?3*sum('total')/darts:null,darts,tons:sum('tons'),big:sum('big'),max:sum('max'),
    high:visits.reduce((n,v)=>Math.max(n,v.high),0),best:visits.reduce((n,v)=>Math.max(n,v.best),0)};
}
function Metrics({games}:{games:Game[]}){
  const s=stats(games);
  return <div className="metrics">{['3 dart avg','Darts used','Best visit','High close','100+','140+','180s','Win rate'].map((label,i)=>
    <div key={label}><span>{label}</span><b>{i===7?(games.length?Math.round(s.wins*100/games.length)+'%':'—'):
      s.recorded?[s.average?.toFixed(2),s.darts,s.best,s.high||'—',s.tons,s.big,s.max][i]:'—'}</b></div>)}</div>;
}
function Analysis({games}:{games:Game[]}){
  const s=stats(games),visits=games.flatMap(g=>g.stats?[g.stats]:[]);
  const total=(key:Exclude<keyof typeof visits[number],'members'>)=>visits.reduce((n,v)=>n+v[key],0);
  const count=total('visits'),first=total('firstDarts');
  const legs=games.reduce((n,g)=>n+g.won,0),lost=games.reduce((n,g)=>n+g.lost,0);
  const best=visits.reduce((n,v)=>Math.max(n,v.darts?3*v.total/v.darts:0),0);
  const groups=[...new Set(games.map(g=>g.format))];
  const bands=[s.max,s.big,s.tons,total('sixties'),count-total('sixties')-s.max-s.big-s.tons];
  return <div className="columns">
    <article><h2>Leg breakdown</h2>
      <div className="metrics">{['Won','Lost','Leg win rate','First 9 avg','Best match avg','Checkouts'].map((label,i)=>
        <div key={label}><span>{label}</span><b>{[legs,lost,legs+lost?Math.round(100*legs/(legs+lost))+'%':'—',first?(3*total('firstPoints')/first).toFixed(2):'—',s.recorded?best.toFixed(2):'—',s.recorded?total('finishes'):'—'][i]}</b></div>)}</div>
      {groups.map(format=>{
        const times=games.filter(g=>g.format===format).map(g=>g.stats?.fastest||0).filter(Boolean);
        return <div className="row" key={format}>{format} | Fastest winning leg<b>{times.length?Math.min(...times)+' darts':'—'}</b></div>
      })}
    </article>
    <article><h2>Scoring spread</h2>
      {!count?<p>No recorded visits yet.</p>:bands.map((v,i)=><div className="band" key={i}><span>{['180','140–179','100–139','60–99','0–59'][i]}</span><div><i style={{width:100*v/count+'%'}}/></div><b>{v}</b><small>{(100*v/count).toFixed(1)}%</small></div>)}
    </article>
  </div>;
}
function Breakdown({game,close}:{game:Game;close:()=>void}){
  const ref=useRef<HTMLDialogElement>(null);
  useEffect(()=>{ref.current?.showModal()},[]);
  return <dialog ref={ref} aria-label="My match" onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
    <section><div className="pair"><h2>My match</h2><button aria-label="Close" onClick={close}><X/></button></div>
    <p>{game.format} | Round {game.round} | {game.stage}</p>
    <h3>Against {game.opponent}</h3><strong data-result={outcome(game)}>{outcome(game)} | {game.won} : {game.lost}</strong>
    {game.stats?<Metrics games={[game]}/>:<p>No throw history recorded.</p>}</section></dialog>;
}
function Form({nights,open}:{nights:Night[];open:(v:number)=>void}){
  const values=nights.slice(0,6).map(n=>stats(n.games).average),top=Math.max(1,...values.map(v=>v||0));
  const [latest,previous]=values;
  const delta=latest!=null&&previous!=null?Number((latest-previous).toFixed(2)):null;
  const last=nights[0]&&stats(nights[0].games);
  return <article className="form"><div className="pair"><h2>Recent form</h2><span>3 dart average</span></div>
    {last&&<div className="night-summary"><span>{last.wins}W | {last.draws}D | {last.losses}L</span>
      {delta!==null?<strong data-change={Math.sign(delta)}>{delta>0?'+':''}{delta.toFixed(2)} vs previous night</strong>:<span>{last.darts} darts</span>}</div>}
    {values.length?<div className="chart">{values.map((v,i)=>
      <button key={i} onClick={()=>open(i)} aria-label={nights[i].name+' '+date(nights[i].start)}>
        <b>{v?.toFixed(2)??'—'}</b><i style={{height:Math.max(3,(v||0)*74/top)}}/><small>{date(nights[i].start).slice(0,-5)}</small>
      </button>).reverse()}</div>:<p>No completed matches yet.</p>}
  </article>;
}
function Statement({entries,account,select,club}:{club:boolean;entries:Personal['entries'];account:string;select:(v:string)=>void}){
  const [month,setMonth]=useState('');
  const periods=['',...new Set(entries.map(r=>r.day.slice(0,7)).reverse())];
  const pos=Math.max(0,periods.indexOf(month)),period=periods[pos];
  const rows=entries.filter(r=>!account||r.category===account);
  const opening=rows.reduce((n,r)=>n+((r.opening?(!period||r.day.slice(0,7)<=period):period&&r.day.slice(0,7)<period)?r.cents:0),0);
  const items=rows.filter(r=>!r.opening&&r.day.startsWith(period));
  const charge=items.reduce((n,r)=>n+Math.max(0,r.cents),0);
  const paid=items.reduce((n,r)=>n-Math.min(0,r.cents),0),end=opening+charge-paid;
  let balance=end;
  return <article className="statement">
    <div className="pair"><h2>{club?'Club cash flow':'My statement'}</h2><div className="steps">
      <button disabled={pos===periods.length-1} aria-label="Earlier month" onClick={()=>setMonth(periods[pos+1])}><ChevronLeft/></button>
      <button onClick={()=>setMonth(pos?'':periods[1])} disabled={periods.length===1}>{period?new Date(period+'-01T12:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'}):'All dates'}</button>
      <button disabled={!pos} aria-label="Later month" onClick={()=>setMonth(periods[pos-1])}><ChevronRight/></button>
    </div></div>
    {!club&&<div className="options">{['',...accounts].map(a=><button key={a} aria-pressed={a===account} onClick={()=>select(a)}>{a||'All'}</button>)}</div>}
    <div className="metrics">{['Opening',club?'Money in':'Charges',club?'Money out':'Payments',club?'Closing':end<0?'Credit':'Balance'].map((label,i)=><div key={label}><span>{label}</span><b data-balance={!club&&i===3?Math.sign(end):undefined}>{money([opening,charge,paid,club?end:Math.abs(end)][i])}</b></div>)}</div>
    {!items.length&&<p>No transactions for this selection.</p>}
    {items.slice().reverse().map((r,i)=>{
      const after=balance;
      balance-=r.cents;
      if(club)return <div className="row" key={i}><div><small>{date(r.day)}</small><strong>{r.category}</strong></div>
        <div><strong data-result={r.cents>0?'Win':'Charge'}>{r.cents<0?'-':'+'}{money(Math.abs(r.cents))}</strong><small>Balance {money(after)}</small></div></div>;
      const description='description' in r?r.description:'';
      const heading=description?'Additional charge':r.category+(r.cents<0?' | Payment':' | Charge');
      return <div className="statement-entry" key={i}>
        <small className="statement-date">{date(r.day)}</small>
        {description&&<strong className="statement-heading">{heading}</strong>}
        <div className="statement-charge-row">
          <div>{description?<span>{description}</span>:<strong>{heading}</strong>}</div>
          <strong data-result={r.cents<0?'Win':'Charge'}>{r.cents<0?'-':'+'}{money(Math.abs(r.cents))}</strong>
        </div>
        <small className="statement-balance">{after<0?'Credit':'Balance'} {money(Math.abs(after))}</small>
      </div>;
    })}
  </article>;
}

export function Dashboard({data,preview=false,initialUnread=0,openInbox=false,pushOwner}:{data:Personal;preview?:boolean;initialUnread?:number;openInbox?:boolean;pushOwner?:string}){
  const {events,entries,name}=data;
  const router=useRouter(),[pending,start]=useTransition();
  const [tab,choose]=useState(0),[night,setNight]=useState(-1),[account,select]=useState(''),[game,inspect]=useState<Game>();
  const [club,showClub]=useState(false),[cash,setCash]=useState<Personal['entries']>(),[failed,fail]=useState(false);
  const [loading,load]=useTransition();
  const [personalEntries,setPersonalEntries]=useState<Personal['entries']>(),[statementError,setStatementError]=useState(false),[statementRetry,retryStatement]=useState(0);
  useEffect(()=>{setPersonalEntries(undefined);setStatementError(false)},[data]);
  useEffect(()=>{
    if(tab!==2||club||data.entriesLoaded||personalEntries!==undefined)return;
    let active=true;setStatementError(false);
    myStatement().then(v=>{if(active)setPersonalEntries(v)}).catch(()=>{if(active)setStatementError(true)});
    return ()=>{active=false};
  },[tab,club,data,personalEntries,statementRetry]);
  function openClub(force=false){
    showClub(true);
    if((force||!cash)&&!loading)load(async()=>{
      fail(false);
      try{setCash(await clubStatement())}catch{fail(true)}
    });
  }
  const scroll=useRef<HTMLElement>(null),signingOut=useRef(false);
  const nights=events.filter(n=>n.games.length),current=nights[night];
  const visible=current?[current]:nights,games=visible.flatMap(n=>n.games),s=stats(games);
  const balances=data.balances??accounts.map(a=>entries.reduce((n,r)=>n+(r.category===a?r.cents:0),0));
  const next=events.find(e=>e.live);
  const [watchOpen,setWatchOpen]=useState(false);
  const {live,setLive}=useLiveFixtures(tab===0&&!watchOpen);
  function go(to:number,index=-1,category=''){
    showClub(false);setNight(index);select(category);choose(to);scroll.current?.scrollTo(0,0);
  }
  useEffect(()=>{inspect(undefined)},[data]);
  useEffect(()=>{
    if(preview)return;
    let feed:EventSource|undefined;
    let timer:number,failures=0;
    const panel=scroll.current;
    function lock(){if(panel)panel.style.visibility='hidden'}
    function disconnect(){feed?.close();feed=undefined;window.clearTimeout(timer)}
    function watch(){
      disconnect();
      if(document.hidden){lock();return}
      feed=new EventSource('/api/player-session');
      feed.onmessage=event=>{
        if(event.data==='ended'){
          disconnect();lock();if(!signingOut.current)navigateDocument('/auth?error=session-ended',true);
        }else if(event.data==='active'){
          failures=0;
          if(panel)panel.style.visibility='';
          window.clearTimeout(timer);
          timer=window.setTimeout(()=>{lock();watch()},35000);
        }
      };
      feed.onerror=()=>{
        if(feed?.readyState===EventSource.CLOSED){
          lock();window.clearTimeout(timer);timer=window.setTimeout(watch,Math.min(60000,3000*2**Math.min(++failures,5)));
        }
      };
    }
    watch();
    document.addEventListener('visibilitychange',watch);
    window.addEventListener('online',watch);
    window.addEventListener('offline',lock);
    return ()=>{disconnect();document.removeEventListener('visibilitychange',watch);
      window.removeEventListener('online',watch);window.removeEventListener('offline',lock)};
  },[preview]);
  useEffect(()=>{
    function restore(e:PageTransitionEvent){if(e.persisted)location.reload()}
    window.addEventListener('pageshow',restore);
    return ()=>window.removeEventListener('pageshow',restore);
  },[]);
  return <main className="member" ref={scroll}><div className="member-header">
    {preview&&<div className="preview"><span>Admin preview | {name}</span><Link href="/admin/players"><ChevronLeft/>Players</Link></div>}
    <header><Link href="/home" aria-label="Guardians home"><img src="/brand/guardians-dart-club.webp" alt="Guardians"/></Link>
      <nav>{[LayoutDashboard,ChartNoAxesColumn,Wallet].map((Icon,i)=><button key={i} aria-pressed={tab===i} onClick={()=>go(i)}><Icon/>{['Overview','My game','Statement'][i]}</button>)}</nav>
      <button aria-label="Refresh dashboard" disabled={pending||loading} onClick={()=>{if(club){setCash(undefined);openClub(true)}else start(()=>router.refresh())}}><RefreshCw className={pending||loading?'spin':''}/></button>
      {!preview&&<NotificationBell initialUnread={initialUnread} openInbox={openInbox} owner={pushOwner}/>} {!preview&&pushOwner&&<PlayerSettings owner={pushOwner} onSessionEnding={value=>{signingOut.current=value}}/>}<Link href="/home" aria-label="Home"><House/></Link>{!preview&&<MemberSignOut onSignOut={()=>{signingOut.current=true}}/>}
    </header>
  </div><div className="shell">
    {tab===0&&<>
      <section className="portrait"><img src="/guardians/guardian-folded.webp" alt=""/>
        <h1>{name}</h1>
        <div className="record">{['Matches','Wins','Draws','Losses'].map((label,i)=><div key={label}><b>{[games.length,s.wins,s.draws,s.losses][i]}</b><span>{label}</span></div>)}</div>
        <div className="actions"><Link href="/board"><CalendarDays/>Events</Link><button type="button" className="member-watch" aria-label={live?"Watch live, fixtures active":"Watch live"} data-live={live} onClick={()=>setWatchOpen(true)}><Radio/>Watch Live</button></div>
      </section>
      {next&&<button type="button" className="upcoming" onClick={()=>setWatchOpen(true)}><CalendarDays/><strong>{next.name}</strong><span>Live</span><ChevronRight/></button>}
      {watchOpen&&<WatchBoardPicker close={()=>setWatchOpen(false)} onLiveChange={setLive}/>}
      <div className="columns"><Form nights={nights} open={i=>go(1,i)}/>
        <article><div className="pair"><h2>My balance</h2><button onClick={()=>go(2)}>Statement <ChevronRight/></button></div>
          {accounts.map((a,i)=><button className="row" key={a} onClick={()=>go(2,-1,a)}>{i?<Wine/>:<Coins/>}{a}<b data-balance={Math.sign(balances[i])}>{balances[i]<0?'Credit ':''}{money(Math.abs(balances[i]))}</b><ChevronRight/></button>)}
        </article></div>
    </>}
    {tab===2?<><div className="account-tabs">
      <button aria-pressed={!club} onClick={()=>showClub(false)}>My statement</button>
      <button aria-pressed={club} onClick={()=>openClub()}>Club statement</button>
    </div>
    {club&&!cash?<article>{failed?<button onClick={()=>openClub()}>Couldn’t load club statement | Retry</button>:<div role="status" aria-busy="true" aria-label="Loading club statement"><div className="route-filters"><Bone height={52}/><Bone height={52}/><Bone height={52}/></div><PlaceholderRows count={5}/></div>}</article>:
      !club&&!data.entriesLoaded&&!personalEntries?<article>{statementError?<button onClick={()=>retryStatement(v=>v+1)}>Couldn't load my statement | Retry</button>:<div role="status" aria-busy="true" aria-label="Loading my statement"><div className="route-filters"><Bone height={52}/><Bone height={52}/><Bone height={52}/></div><PlaceholderRows count={5}/></div>}</article>:
      <Statement key={String(club)} club={club} entries={club?cash!:data.entriesLoaded?entries:personalEntries!} account={club?'':account} select={select}/>}</>:<>
      <article className="performance"><div className="pair"><h2>{tab?'My game':'Personal stats'}</h2>
      {tab?<div className="steps"><button aria-label="Earlier practice" disabled={night>=nights.length-1} onClick={()=>setNight(night+1)}><ChevronLeft/></button>
        <button disabled={!nights.length} onClick={()=>setNight(current?-1:0)}>{current?date(current.start):'All nights'}</button>
        <button aria-label="Later practice" disabled={!current} onClick={()=>setNight(night-1)}><ChevronRight/></button></div>:
        <button onClick={()=>go(1)}>My game <ChevronRight/></button>}</div>
      {!tab?<Metrics games={games}/>:<div className="game-summary"><b>{s.average?.toFixed(2)??'—'} <small>3 dart avg</small></b><b>{games.length} <small>Matches</small></b><b>{s.darts||'—'} <small>Darts used</small></b></div>}
      {s.recorded<games.length&&<small>Throw stats cover {s.recorded} of {games.length} matches.</small>}</article>
      {tab===1&&games.length>0&&<Analysis games={games}/>}
      {tab===1&&games.length>0&&<article><h2>Personal bests</h2><div className="game-summary"><b>{s.best||'—'} <small>Best visit</small></b><b>{s.high||'—'} <small>High close</small></b><b>{Math.round(s.wins*100/games.length)}% <small>Match wins</small></b></div></article>}
      <div className="pair history"><h2>{tab?'Practice nights':'Last practice'}</h2><Link prefetch={false} href="/rankings"><Trophy/>Rankings</Link></div>
      {!visible.length&&<p>No completed matches yet.</p>}
      {visible.slice(0,tab?visible.length:1).map((n,i)=><article key={i}>
        <div className="pair"><h3>{n.name}</h3><small>{date(n.start)}</small></div>
        {n.games.map((g,j)=><button className="row" key={j} onClick={()=>inspect(g)}>
          <strong data-result={outcome(g)}>{outcome(g)}</strong>
          <div><strong>{g.opponent}</strong><small>Round {g.round} | {g.stage}</small></div>
          <b>{g.won} : {g.lost}</b><ChevronRight/></button>)}
      </article>)}
      {game&&<Breakdown game={game} close={()=>inspect(undefined)}/>}
    </>}
  </div></main>;
}
