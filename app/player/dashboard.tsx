'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useState,useTransition,useRef} from 'react';
import {House,Radio,CalendarDays,ChevronRight,ChevronLeft,RefreshCw,Wine,Wallet,ChartNoAxesColumn,Coins,X,Trophy,LayoutDashboard} from 'lucide-react';
import {MemberSignOut} from './sign-out';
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
  const sum=(k:keyof typeof visits[number])=>visits.reduce((n,v)=>n+v[k],0);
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
  return <article className="form"><div className="pair"><h2>Recent form</h2><span>3 dart average</span></div>
    {values.length?<div className="chart">{values.map((v,i)=>
      <button key={i} onClick={()=>open(i)} aria-label={nights[i].name+' '+date(nights[i].start)}>
        <b>{v?.toFixed(2)??'—'}</b><i style={{height:Math.max(3,(v||0)*74/top)}}/><small>{date(nights[i].start).slice(0,-5)}</small>
      </button>).reverse()}</div>:<p>No completed matches yet.</p>}
  </article>;
}
function Statement({entries,account,select}:{entries:Personal['entries'];account:string;select:(v:string)=>void}){
  const [month,setMonth]=useState('');
  const periods=['',...new Set(entries.map(r=>r.day.slice(0,7)).reverse())];
  const pos=Math.max(0,periods.indexOf(month)),period=periods[pos];
  const rows=entries.filter(r=>!account||r.category===account);
  const opening=rows.reduce((n,r)=>n+(period&&r.day.slice(0,7)<period?r.cents:0),0);
  const items=rows.filter(r=>r.day.startsWith(period));
  const charge=items.reduce((n,r)=>n+Math.max(0,r.cents),0);
  const paid=items.reduce((n,r)=>n-Math.min(0,r.cents),0),end=opening+charge-paid;
  let balance=opening;
  return <article className="statement">
    <div className="pair"><h2>My statement</h2><div className="steps">
      <button disabled={pos===periods.length-1} aria-label="Earlier month" onClick={()=>setMonth(periods[pos+1])}><ChevronLeft/></button>
      <button onClick={()=>setMonth(pos?'':periods[1])} disabled={periods.length===1}>{period?new Date(period+'-01T12:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'}):'All dates'}</button>
      <button disabled={!pos} aria-label="Later month" onClick={()=>setMonth(periods[pos-1])}><ChevronRight/></button>
    </div></div>
    <div className="options">{['',...accounts].map(a=><button key={a} aria-pressed={a===account} onClick={()=>select(a)}>{a||'All'}</button>)}</div>
    <div className="metrics">{['Opening','Charges','Payments',end<0?'Credit':'Balance'].map((label,i)=><div key={label}><span>{label}</span><b>{money([opening,charge,paid,Math.abs(end)][i])}</b></div>)}</div>
    {!items.length&&<p>No transactions for this selection.</p>}
    {items.map((r,i)=>{
      balance+=r.cents;
      return <div className="row" key={i}><div><small>{date(r.day)}</small><strong>{r.category} | {r.cents<0?'Payment':'Charge'}</strong></div>
        <div><strong data-result={r.cents<0?'Win':'Charge'}>{r.cents<0?'−':'+'}{money(Math.abs(r.cents))}</strong>
          <small>{balance<0?'Credit':'Balance'} {money(Math.abs(balance))}</small></div></div>;
    })}
  </article>;
}

export function Dashboard({data}:{data:Personal}){
  const {events,entries,name}=data;
  const router=useRouter(),[pending,start]=useTransition();
  const [tab,choose]=useState(0),[night,setNight]=useState(-1),[account,select]=useState(''),[game,inspect]=useState<Game>();
  const scroll=useRef<HTMLElement>(null);
  const nights=events.filter(n=>n.games.length),current=nights[night];
  const visible=current?[current]:nights,games=visible.flatMap(n=>n.games),s=stats(games);
  const balances=accounts.map(a=>entries.reduce((n,r)=>n+(r.category===a?r.cents:0),0));
  const next=events.find(e=>e.live);
  function go(to:number,index=-1,category=''){
    setNight(index);select(category);choose(to);scroll.current?.scrollTo(0,0);
  }
  useEffect(()=>{inspect(undefined)},[data]);
  useEffect(()=>{
    function restore(e:PageTransitionEvent){if(e.persisted)location.reload()}
    window.addEventListener('pageshow',restore);
    return ()=>window.removeEventListener('pageshow',restore);
  },[]);
  return <main className="member" ref={scroll}><div className="shell">
    <header><Link href="/home" aria-label="Guardians home"><img src="/brand/guardians-dart-club.webp" alt="Guardians"/></Link>
      <nav>{[LayoutDashboard,ChartNoAxesColumn,Wallet].map((Icon,i)=><button key={i} aria-pressed={tab===i} onClick={()=>go(i)}><Icon/>{['Overview','My game','Statement'][i]}</button>)}</nav>
      <button aria-label="Refresh dashboard" disabled={pending} onClick={()=>start(()=>router.refresh())}><RefreshCw className={pending?'spin':''}/></button>
      <Link href="/home" aria-label="Home"><House/></Link><MemberSignOut/>
    </header>
    {tab===0&&<>
      <section className="portrait"><img src="/guardians/guardian-folded.webp" alt=""/>
        <h1>{name}</h1>
        <div className="record">{['Matches','Wins','Draws','Losses'].map((label,i)=><div key={label}><b>{[games.length,s.wins,s.draws,s.losses][i]}</b><span>{label}</span></div>)}</div>
        <div className="actions"><Link href="/board"><CalendarDays/>Events</Link><Link href="/watch"><Radio/>Watch Live</Link></div>
      </section>
      {next&&<Link className="upcoming" href="/watch"><CalendarDays/><strong>{next.name}</strong><span>Live</span><ChevronRight/></Link>}
      <div className="columns"><Form nights={nights} open={i=>go(1,i)}/>
        <article><div className="pair"><h2>My balance</h2><button onClick={()=>go(2)}>Statement <ChevronRight/></button></div>
          {accounts.map((a,i)=><button className="row" key={a} onClick={()=>go(2,-1,a)}>{i?<Wine/>:<Coins/>}{a}<b>{balances[i]<0?'Credit ':''}{money(Math.abs(balances[i]))}</b><ChevronRight/></button>)}
        </article></div>
    </>}
    {tab===2?<Statement entries={entries} account={account} select={select}/>:<>
      <article className="performance"><div className="pair"><h2>{tab?'My game':'Personal stats'}</h2>
      {tab?<div className="steps"><button aria-label="Earlier practice" disabled={night>=nights.length-1} onClick={()=>setNight(night+1)}><ChevronLeft/></button>
        <button disabled={!nights.length} onClick={()=>setNight(current?-1:0)}>{current?date(current.start):'All nights'}</button>
        <button aria-label="Later practice" disabled={!current} onClick={()=>setNight(night-1)}><ChevronRight/></button></div>:
        <button onClick={()=>go(1)}>My game <ChevronRight/></button>}</div>
      <Metrics games={games}/>
      {s.recorded<games.length&&<small>Throw stats cover {s.recorded} of {games.length} matches.</small>}</article>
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
