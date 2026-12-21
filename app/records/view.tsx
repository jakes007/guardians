'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useRef,useState,useTransition} from 'react';
import {ChevronDown,ChevronLeft,ChevronRight,House,RefreshCw,Search,Trophy,ClipboardList,X,ChartNoAxesColumn} from 'lucide-react';
import type {clubResults} from '@/lib/club-results';
import './records.css';

type Data=ReturnType<typeof clubResults>;
type Game=NonNullable<Data['results']>[number]['rounds'][number]['games'][number];
function MatchStats({game,close}:{game:Game;close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  useEffect(()=>{modal.current?.showModal()},[]);
  const values=[0,1].map(i=>{
    const p=game.stats?.[i];
    const average=p?.darts?p.total*3/p.darts:i?game.avgB:game.avgA;
    return [i?game.b:game.a,p?.darts,average?.toFixed(2),p?.best,p?.tons,p?.big,p?.max,p?.high];
  });
  return <dialog ref={modal} className="match-report" aria-label="Match stats" onCancel={close} onClick={e=>{if(e.target===modal.current)close()}}>
    <div><div className="report-head"><h2>Match stats</h2><button onClick={close} aria-label="Close"><X/></button></div>
      <div className="report-names"><strong>{game.left}</strong><ChartNoAxesColumn/><strong>{game.right}</strong></div>
      {['Legs won','Darts used','Average','Highest visit','100+','140+','180s','Highest close'].map((label,i)=>
        <div key={label} className="stat-row"><b>{values[0][i]??'—'}</b><span>{label}</span><b>{values[1][i]??'—'}</b></div>)}
      {!game.stats&&<p>Visit details unavailable for this result.</p>}
    </div>
  </dialog>;
}

export function Records({results,rankings}:{results?:Data['results'];rankings?:Data['rankings']}){
  const [game,selectGame]=useState<Game>();
  const router=useRouter(),[pending,start]=useTransition();
  const [term,filter]=useState(''),[season,choose]=useState('');
  const years=rankings?rankings.map(r=>r.year):Array.from(new Set(results?.map(e=>e.start.slice(0,4))));
  const year=years.includes(season)?season:years[0],index=years.indexOf(year);
  const league=rankings?.find(s=>s.year===year);
  const match=(value:string)=>value.toLowerCase().includes(term.toLowerCase().trim());
  const players=league?.rows.filter(p=>match(p.name));
  const events=results?.filter(e=>e.start.startsWith(year)).map(e=>({...e,rounds:e.rounds.map(r=>({...r,
    games:r.games.filter(g=>match(e.name)||match(g.left)||match(g.right))
  })).filter(r=>r.games.length)})).filter(e=>e.rounds.length);
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden)router.refresh()};
    const timer=setInterval(refresh,60000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)};
  },[router]);
  return <main className="club-records" data-view={rankings?"rankings":"results"}><div>
    <header><Link href="/home" aria-label="Home"><img src="/brand/guardians-dart-club.webp" alt="Guardians"/></Link>
      <nav><Link aria-current={results?'page':undefined} href="/results">Results</Link><Link aria-current={rankings?'page':undefined} href="/rankings">Rankings</Link></nav>
      <Link href="/home" aria-label="Return home"><House/></Link>
    </header>
    <div className="record-banner"><section className="record-hero">
      <h1>{rankings?'Club':'Match'} <em>{rankings?'Rankings':'Results'}</em></h1>
      <img src={'/guardians/guardian-'+(rankings?'folded':'slotted')+'.webp'} alt=""/>
    </section>
    <div className="record-filters">
      {year&&<div><button disabled={index>=years.length-1} aria-label="Previous year" onClick={()=>choose(years[index+1])}><ChevronLeft/></button>
        <strong>{year}</strong><button disabled={index===0} aria-label="Next year" onClick={()=>choose(years[index-1])}><ChevronRight/></button></div>}
      <label><Search/><input value={term} onChange={e=>filter(e.target.value)} placeholder={rankings?'Find a player':'Event or player'} aria-label="Search"/></label>
      <button disabled={pending} aria-label="Refresh" onClick={()=>start(()=>router.refresh())}><RefreshCw className={pending?'turning':''}/></button>
    </div>
    </div>
    {!players?.length&&!events?.length&&<section className="records-empty">{rankings?<Trophy/>:<ClipboardList/>}
      <p>{term?'No matches found':rankings?'No ranked matches yet':'No completed games yet'}</p></section>}
    {!!players?.length&&<div className="ranking-wrap"><table><thead><tr>
      <th>#</th><th>Player</th><th aria-label="Played"><span className="played-label">Played</span><span className="played-short">P</span></th><th>W</th><th>D</th><th>L</th><th>Leg ±</th><th>100+</th><th>140+</th><th>180s</th><th aria-label="Darts used">D/U</th><th aria-label="Highest close">H/C</th><th aria-label="Average">Ave</th>{league?.points&&<th>Pts</th>}
    </tr></thead><tbody>{players.map((p,i)=><tr key={i} data-first={p.rank===1}>
      <td>{p.rank===1?<Trophy aria-label="First place"/>:p.rank}</td><th>{p.name}</th>
      <td>{p.played}</td><td>{p.wins}</td><td>{p.draws}</td><td>{p.lost}</td><td>{p.diff>0?'+':''}{p.diff}</td>
      {[p.stats.tons,p.stats.big,p.stats.max,p.stats.darts,p.stats.high,p.stats.darts?(3*p.stats.total/p.stats.darts).toFixed(2):'—'].map((v,j)=><td key={j}>{p.recorded?v:'—'}</td>)}{league?.points&&<td>{p.points}</td>}
    </tr>)}</tbody></table></div>}
    {players?.some(p=>p.recorded<p.played)&&<p className="coverage">Throw statistics include only games with recorded visits.</p>}
    {events?.map((e,i)=><details className="record-event" key={e.start+e.name} open={i===0||!!term}>
      <summary><div><small>{new Date(e.start.slice(0,10)+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small>
        <h2>{e.name}</h2></div><ChevronDown/></summary>
      {e.rounds.map(r=><section key={r.title}><h3>{r.title} | {r.kind} <span>{r.done?'Complete':'In progress'}</span></h3>
        {r.games.map((g,j)=><button key={j} className="record-game" aria-haspopup="dialog" onClick={()=>selectGame(g)}>
          <small>{g.label}</small><div data-win={g.a>g.b}>{g.left}{g.avgA!=null&&<small>{g.avgA.toFixed(2)} avg</small>}</div>
          <strong>{g.a} : {g.b}</strong><div data-win={g.b>g.a}>{g.right}{g.avgB!=null&&<small>{g.avgB.toFixed(2)} avg</small>}</div>
          <ChartNoAxesColumn aria-hidden="true"/>
        </button>)}</section>)}
    </details>)}
    {game&&<MatchStats game={game} close={()=>selectGame(undefined)}/>}
  </div></main>;
}
