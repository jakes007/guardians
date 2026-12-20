'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useState,useTransition} from 'react';
import {ChevronDown,ChevronLeft,ChevronRight,House,RefreshCw,Search,Trophy,ClipboardList} from 'lucide-react';
import type {clubResults} from '@/lib/club-results';
import './records.css';

type Data=ReturnType<typeof clubResults>;
export function Records({results,rankings}:{results?:Data['results'];rankings?:Data['rankings']}){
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
  return <main className="club-records"><div>
    <header><Link href="/home" aria-label="Home"><img src="/brand/guardians-dart-club.webp" alt="Guardians"/></Link>
      <nav><Link aria-current={results?'page':undefined} href="/results">Results</Link><Link aria-current={rankings?'page':undefined} href="/rankings">Rankings</Link></nav>
      <Link href="/home" aria-label="Return home"><House/></Link>
    </header>
    <section className="record-hero">
      <h1>{rankings?'Club':'Match'} <em>{rankings?'Rankings':'Results'}</em></h1>
      <img src={'/guardians/guardian-'+(rankings?'folded':'slotted')+'.webp'} alt=""/>
    </section>
    <div className="record-filters">
      {year&&<div><button disabled={index>=years.length-1} aria-label="Previous year" onClick={()=>choose(years[index+1])}><ChevronLeft/></button>
        <strong>{year}</strong><button disabled={index===0} aria-label="Next year" onClick={()=>choose(years[index-1])}><ChevronRight/></button></div>}
      <label><Search/><input value={term} onChange={e=>filter(e.target.value)} placeholder={rankings?'Find a player':'Event or player'} aria-label="Search"/></label>
      <button disabled={pending} aria-label="Refresh" onClick={()=>start(()=>router.refresh())}><RefreshCw className={pending?'turning':''}/></button>
    </div>
    {!players?.length&&!events?.length&&<section className="records-empty">{rankings?<Trophy/>:<ClipboardList/>}
      <p>{term?'No matches found':rankings?'No ranked matches yet':'No completed games yet'}</p></section>}
    {!!players?.length&&<div className="ranking-wrap"><table><thead><tr>
      <th>#</th><th>Player</th><th aria-label="Played"><span className="played-label">Played</span><span className="played-short">P</span></th><th>W</th><th>D</th><th>L</th><th>Leg ±</th>{league?.points&&<th>Pts</th>}
    </tr></thead><tbody>{players.map((p,i)=><tr key={i} data-first={p.rank===1}>
      <td>{p.rank===1?<Trophy aria-label="First place"/>:p.rank}</td><th>{p.name}</th>
      <td>{p.played}</td><td>{p.wins}</td><td>{p.draws}</td><td>{p.lost}</td><td>{p.diff>0?'+':''}{p.diff}</td>{league?.points&&<td>{p.points}</td>}
    </tr>)}</tbody></table></div>}
    {events?.map((e,i)=><details className="record-event" key={e.start+e.name} open={i===0||!!term}>
      <summary><div><small>{new Date(e.start.slice(0,10)+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small>
        <h2>{e.name}</h2></div><ChevronDown/></summary>
      {e.rounds.map(r=><section key={r.title}><h3>{r.title} | {r.kind} <span>{r.done?'Complete':'In progress'}</span></h3>
        {r.games.map((g,j)=><div key={j} className="record-game">
          <small>{g.label}</small><div data-win={g.a>g.b}>{g.left}{g.avgA!=null&&<small>{g.avgA.toFixed(2)} avg</small>}</div>
          <strong>{g.a} : {g.b}</strong><div data-win={g.b>g.a}>{g.right}{g.avgB!=null&&<small>{g.avgB.toFixed(2)} avg</small>}</div>
        </div>)}</section>)}
    </details>)}
  </div></main>;
}
