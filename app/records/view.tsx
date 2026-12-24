'use client';
import {matchStats} from './actions';
import {DialogSkeleton} from '../modal-skeleton';
import Link from '@/app/page-link';
import {useRouter} from 'next/navigation';
import {useEffect,useRef,useState,useTransition} from 'react';
import {ArrowDown,ArrowUp,ArrowUpDown,Check,ChevronDown,ChevronLeft,ChevronRight,House,RefreshCw,Search,ClipboardList,X,ChartNoAxesColumn} from 'lucide-react';
import type {clubResults} from '@/lib/club-results';
import type {CompetitionView,CompetitionRow} from '@/lib/competition-rankings';
import './records.css';

type Data=ReturnType<typeof clubResults>;
type Game=NonNullable<Data['results']>[number]['rounds'][number]['games'][number];
type Player=Data['rankings'][number]['rows'][number]|CompetitionRow;
type Sort={column:number;ascending:boolean};
const columns=['#','Player','Played','W','D','L','Leg ±','100+','140+','180s','D/U','H/C','Ave','Pts'];
const eventLabel=(e:{name:string;start:string})=>e.name+' | '+e.start.slice(0,10).split('-').reverse().join('/');
const labels=['Rank','Player','Played','Wins','Draws','Losses','Leg difference','100 plus','140 plus','180s','Darts used','Highest close','Average','Points'];
function metric(p:Player,column:number){
  if(column>=7&&column<=12&&!p.recorded)return null;
  return [p.rank,p.name,p.played,p.wins,p.draws,p.lost,p.diff,p.stats.tons,p.stats.big,p.stats.max,p.stats.darts,p.stats.high,
    p.stats.darts?Math.round(p.stats.total*300/p.stats.darts):null,p.points][column];
}
function Picker({title,value,options,change,disabled=false}:{title:string;value:string;options:[string,string][];change:(next:string)=>void;disabled?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null);
  return <div className="result-picker">
    <button aria-label={title} aria-haspopup="dialog" disabled={disabled} onClick={()=>{
      const el=dialog.current!;
      el.showModal();
      el.querySelector<HTMLButtonElement>('button[aria-pressed=true]')?.focus();
    }}><span>{options.find(([key])=>value===key)?.[1]||options[0][1]}</span><ChevronDown/></button>
    <dialog ref={dialog} aria-label={title} className="match-report" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <div><div className="report-head"><h2>{title}</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></div>
        <div className="result-options" onKeyDown={e=>{
          if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
          e.preventDefault();
          const all=Array.from(e.currentTarget.querySelectorAll('button'));
          const i=all.indexOf(e.target as HTMLButtonElement);
          all[e.key==='Home'?0:e.key==='End'?all.length-1:(i+(e.key==='ArrowDown'?1:-1)+all.length)%all.length].focus();
        }}>
          {options.map(([key,text])=><button key={key} aria-pressed={value===key} onClick={()=>{change(key);dialog.current?.close()}}>{text}{value===key&&<Check/>}</button>)}
        </div>
      </div>
    </dialog>
  </div>;
}

function MatchStats({game,year,close}:{game:Game;year:string;close:()=>void}){
  const modal=useRef<HTMLDialogElement>(null);
  useEffect(()=>{modal.current?.showModal()},[]);
  const [stats,setStats]=useState(game.stats);
  const [loading,wait]=useState(!!game.report&&!game.stats);
  const [failed,fail]=useState(false);
  useEffect(()=>{
    if(!game.report||game.stats)return;
    let active=true;
    matchStats(year,game.report).then(s=>{if(active)setStats(s)}).catch(()=>{if(active)fail(true)}).finally(()=>{if(active)wait(false)});
    return ()=>{active=false};
  },[year,game]);
  const values=[0,1].map(i=>{
    const p=stats?.[i];
    const average=p?.darts?p.total*3/p.darts:i?game.avgB:game.avgA;
    return [i?game.b:game.a,p?.darts,average?.toFixed(2),p?.best,p?.tons,p?.big,p?.max,p?.high];
  });
  return <dialog ref={modal} className="match-report data-loading-modal report-data-modal" aria-label="Match stats" onCancel={close} onClick={e=>{if(e.target===modal.current)close()}}>
    <div><div className="report-head"><h2>Match stats</h2><button onClick={close} aria-label="Close"><X/></button></div>
      <div className="report-body"><div className="report-names"><strong>{game.left}</strong><ChartNoAxesColumn/><strong>{game.right}</strong></div>
      {loading?<DialogSkeleton label="Loading stats" variant="stats" rows={8} names={false}/>:['Legs won','Darts used','Average','Highest visit','100+','140+','180s','Highest close'].map((label,i)=>
        <div key={label} className={label==='Average'?'stat-row average-row':'stat-row'}><b>{values[0][i]??'—'}</b><span>{label}</span><b>{values[1][i]??'—'}</b></div>)}
      {game.members&&stats&&<div className="individual-stats"><h3>Individual statistics</h3>{game.members.map((pair,p)=><section key={p}><h4>{p?game.right:game.left}</h4>{pair.map((name,i)=>{const v=stats[p]?.members?.[i];return <div className="individual-row" key={i}><strong>{name}</strong><span>{v?.darts?(3*v.total/v.darts).toFixed(2):'0.00'} avg | {v?.darts??0} darts</span><small>High {v?.best??0} | 100+ {v?.tons??0} | 140+ {v?.big??0} | 180s {v?.max??0} | Finishes {v?.finishes??0}</small></div>})}</section>)}</div>}
       {!loading&&!stats&&<p className="match-report-note">{failed?'Could not load stats. Reopen to retry.':'Visit details unavailable for this result.'}</p>}</div>
    </div>
  </dialog>;
}

function sortedPlayers(rows:Player[],sort:Sort,term:string){
  const search=term.trim().toLowerCase();
  return rows.filter(p=>p.name.toLowerCase().includes(search)).sort((a,b)=>{
    const x=metric(a,sort.column),y=metric(b,sort.column);
    if(x===null||y===null)return Number(x===null)-Number(y===null);
    const diff=typeof x==='string'?x.localeCompare(String(y)):x-Number(y);
    return (sort.ascending?diff:-diff)||(a.rank??Number.MAX_SAFE_INTEGER)-(b.rank??Number.MAX_SAFE_INTEGER);
  });
}
function RankingTable({players,points,sort,orderBy,pairs=false}:{players:Player[];points:boolean;sort:Sort;pairs?:boolean;orderBy:(next:Sort)=>void}){
  return <div className="ranking-wrap"><div className="ranking-scroll" role="region" aria-label="Scrollable rankings table" tabIndex={0}><table><thead><tr>
    {columns.slice(0,points?14:13).map((title,i)=>{
      const active=sort.column===i;
        const heading=pairs&&i===1?'Pair':title;
      const Icon=active?(sort.ascending?ArrowUp:ArrowDown):ArrowUpDown;
      return <th key={title} aria-sort={active?(sort.ascending?'ascending':'descending'):undefined}>
        <button aria-label={'Sort by '+(pairs&&i===1?'Pair':labels[i])} onClick={()=>orderBy({column:i,ascending:active?!sort.ascending:i<2})}>
          {i===2?<><span className="played-label">Played</span><span className="played-short">P</span></>:heading}<Icon/>
        </button>
      </th>;
    })}
  </tr></thead><tbody>{players.map((p,i)=><tr key={i} data-first={p.rank===1}>
    <td>{p.rank??'–'}</td><th>{p.name}{'members' in p&&p.members&&<small className="ranking-player-meta">{p.members.join(' | ')}</small>}{'guest' in p&&(p.guest||p.status)&&<small className="ranking-player-meta">{[p.guest?'Guest':'',p.status].filter(Boolean).join(' | ')}</small>}</th>
    <td>{p.played}</td><td>{p.wins}</td><td>{p.draws}</td><td>{p.lost}</td><td>{p.diff>0?'+':''}{p.diff}</td>
    {[p.stats.tons,p.stats.big,p.stats.max,p.stats.darts,p.stats.high,p.stats.darts?(3*p.stats.total/p.stats.darts).toFixed(2):'-'].map((v,j)=><td key={j}>{p.recorded?v:'-'}</td>)}{points&&<td>{p.points}</td>}
  </tr>)}</tbody></table></div></div>;
}

export function Records({results,rankings,competition,year,years}:{year:string;years:string[];results?:Data['results'];rankings?:Data['rankings'];competition?:CompetitionView}){
  const [game,selectGame]=useState<Game>();
  useEffect(()=>{selectGame(undefined)},[results]);
  const router=useRouter(),[pending,start]=useTransition();
  const [term,filter]=useState(''),[night,chooseNight]=useState(''),[stage,chooseStage]=useState(''),[group,chooseGroup]=useState('');
  const [offset,go]=useState(0),size=12;
  const index=years.indexOf(year);
  const rankingView=rankings!==undefined||competition!==undefined;
  const isCompetition=competition!==undefined;
  const competitionEvent=competition?.selected;
  const rankingURL=(targetYear:string,view:'club'|'competition',event?:string)=>'/rankings?'+new URLSearchParams({year:targetYear,...(view==='competition'?{view,...(event?{event}:{})}:{})}).toString();
  const choose=(y:string)=>start(()=>router.push(rankingView?rankingURL(y,isCompetition?'competition':'club'):'/results?year='+encodeURIComponent(y)));
  const chooseRanking=(mode:'club'|'competition')=>{if((mode==='competition')!==isCompetition)start(()=>router.push(rankingURL(year,mode)))};
  const league=rankings?.find(s=>s.year===year);
  const match=(value:string)=>value.toLowerCase().includes(term.toLowerCase().trim());
  const [sort,orderBy]=useState({column:0,ascending:true});
  const players=league?sortedPlayers(league.rows,sort,term):undefined;
  const competitionRound=competitionEvent?.rounds.find(r=>r.key===stage);
  const competitionTables=competitionRound?(group?competitionRound.filters.filter(t=>t.key===group):competitionRound.tables):competitionEvent?.overall||[];
  const visibleCompetition=competitionTables.map(table=>({...table,players:sortedPlayers(table.rows,sort,term)})).filter(table=>table.players.length);
  const changeCompetitionRound=(value:string)=>{chooseStage(value);chooseGroup('');orderBy({column:0,ascending:true})};
  const changeCompetitionGroup=(value:string)=>{chooseGroup(value);orderBy({column:0,ascending:true})};
  const selected=results?.filter(e=>!night||e.start+'|'+e.name===night);
  const rounds=selected?.flatMap(e=>e.rounds)||[];
  const stages=Array.from(new Set(rounds.map(r=>r.title)));
  const groups=Array.from(new Set(rounds.filter(r=>!stage||r.title===stage).flatMap(r=>r.games.map(g=>g.label)))).sort();
  const filtered=selected?.map(e=>({...e,rounds:e.rounds.filter(r=>!stage||r.title===stage).map(r=>({...r,
    games:r.games.filter(g=>(!group||g.label===group)&&(match(e.name)||match(g.left)||match(g.right)))
  })).filter(r=>r.games.length)})).filter(e=>e.rounds.length);
  const total=filtered?.reduce((n,e)=>n+e.rounds.reduce((a,r)=>a+r.games.length,0),0)||0;
  const page=Math.min(offset,Math.max(0,Math.ceil(total/size)-1));
  let cursor=0;
  const events=filtered?.map(e=>({...e,rounds:e.rounds.map(r=>{
    const from=page*size-cursor;
    cursor+=r.games.length;
    return {...r,games:r.games.slice(Math.max(0,from),Math.max(0,from+size))};
  }).filter(r=>r.games.length)})).filter(e=>e.rounds.length);
  return <main className="club-records" data-view={rankingView?"rankings":"results"} data-ranking-scope={isCompetition?"competition":undefined}><div>
    <header><Link href="/home" aria-label="Home"><img src="/brand/guardians-dart-club.webp" alt="Guardians"/></Link>
      <nav><Link prefetch={false} aria-current={results?'page':undefined} href="/results">Results</Link><Link prefetch={false} aria-current={rankingView?'page':undefined} href="/rankings">Rankings</Link></nav>
      <Link href="/home" aria-label="Return home"><House/></Link>
    </header>
    <div className="record-banner"><section className="record-hero">
      <h1><span>{rankingView?(isCompetition?'Competition':'Club'):'Match'}</span><em>{rankingView?'Rankings':'Results'}</em></h1>
      <img src={'/guardians/guardian-'+(rankingView?'folded':'slotted')+'.webp'} alt=""/>
    </section>
    <div className="record-filters">
      {year&&<div><button disabled={index>=years.length-1} aria-label="Previous year" onClick={()=>choose(years[index+1])}><ChevronLeft/></button>
        <strong>{year}</strong><button disabled={index===0} aria-label="Next year" onClick={()=>choose(years[index-1])}><ChevronRight/></button></div>}
      <label><Search/><input value={term} onChange={e=>{filter(e.target.value);go(0)}} placeholder={rankingView?'Find a player':'Event or player'} aria-label="Search"/></label>
      <button disabled={pending} aria-label="Refresh" onClick={()=>start(()=>router.refresh())}><RefreshCw className={pending?'turning':''}/></button>
    </div>
    </div>
    {rankingView&&<div className="rankings-tabs" role="group" aria-label="Rankings type">
      <button aria-pressed={!isCompetition} disabled={pending} onClick={()=>chooseRanking('club')}>Club rankings</button>
      <button aria-pressed={isCompetition} disabled={pending} onClick={()=>chooseRanking('competition')}>Competition rankings</button>
    </div>}
    {isCompetition&&!!competition.events.length&&<div className="game-filters competition-filters">
      <Picker title="Event date" value={competitionEvent?.id||''} disabled={pending} change={id=>start(()=>router.push(rankingURL(year,'competition',id)))}
        options={competition.events.map((e):[string,string]=>[e.id,eventLabel(e)])}/>
      <Picker title="Round" value={stage} change={changeCompetitionRound} disabled={pending||!competitionEvent?.rounds.length}
        options={[['','All rounds'],...(competitionEvent?.rounds.map((r):[string,string]=>[r.key,r.title])||[])]}/>
      <Picker title="Group or stage" value={group} change={changeCompetitionGroup} disabled={pending||!competitionRound?.filters.length}
        options={[['',competitionRound?'All groups & stages':'Select a round first'],...(competitionRound?.filters.map((t):[string,string]=>[t.key,t.title])||[])]}/>
    </div>}
    {competitionEvent&&<div className="competition-context"><h2>{competitionEvent.name}</h2><span>{competitionEvent.start.slice(0,10).split('-').reverse().join('/')} | {competitionEvent.complete?'Complete':'In progress'}</span></div>}
    {!!results?.length&&<div className="game-filters">
      <Picker title="Event date" value={night} change={v=>{chooseNight(v);chooseStage('');chooseGroup('');go(0)}}
        options={[['','All events'],...results.map((e):[string,string]=>[e.start+'|'+e.name,eventLabel(e)])]}/>
      <Picker title="Round" value={stage} change={v=>{chooseStage(v);chooseGroup('');go(0)}}
        options={[['','All rounds'],...stages.map((s):[string,string]=>[s,s])]}/>
      <Picker title="Group or stage" value={group} change={v=>{chooseGroup(v);go(0)}}
        options={[['','All groups & stages'],...groups.map((s):[string,string]=>[s,s])]}/>
      <div aria-live="polite">
        <button disabled={!page} aria-label="Previous matches" onClick={()=>go(page-1)}><ChevronLeft/></button>
        <span>{total?page*size+1:0}–{Math.min(total,(page+1)*size)} of {total}</span>
        <button disabled={(page+1)*size>=total} aria-label="More matches" onClick={()=>go(page+1)}><ChevronRight/></button>
      </div>
    </div>}
    {!players?.length&&!events?.length&&!visibleCompetition.length&&<section className="records-empty"><ClipboardList/>
      <p>{rankingView?(term?'No players found':isCompetition?'No completed games in this competition yet':'No ranked matches yet'):term||night||stage||group?'No matches found':'No completed games yet'}</p></section>}
    {!!players?.length&&<RankingTable players={players} points={!!league?.points} sort={sort} orderBy={orderBy}/>}
    {visibleCompetition.map(table=><section key={table.key} className="competition-table">
      <h3>{table.title}</h3>{table.note&&<p className="competition-note">{table.note}</p>}
      <RankingTable players={table.players} points={table.points} sort={sort} orderBy={orderBy} pairs={competitionEvent?.participantType==='Doubles'}/>
    </section>)}
    {(players?.some(p=>p.recorded<p.played)||visibleCompetition.some(t=>t.players.some(p=>p.recorded<p.played)))&&<p className="coverage">Throw statistics include only games with recorded visits.</p>}
    {events?.map(e=><details className="record-event" key={e.start+e.name} open>
      <summary><div><h2>{e.name}</h2><small>{new Date(e.start.slice(0,10)+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}</small></div><ChevronDown/></summary>
      {e.rounds.map(r=><section key={r.title}><h3>{r.title} | {r.kind} <span>{r.done?'Complete':'In progress'}</span></h3>
        {r.games.map((g,j)=><button key={j} className="record-game" aria-haspopup="dialog" onClick={()=>selectGame(g)}>
          <small>{g.label}</small><div data-win={g.a>g.b}>{g.left}{g.avgA!=null&&<small>{g.avgA.toFixed(2)} avg</small>}</div>
          <strong>{g.a} : {g.b}</strong><div data-win={g.b>g.a}>{g.right}{g.avgB!=null&&<small>{g.avgB.toFixed(2)} avg</small>}</div>
          <ChartNoAxesColumn aria-hidden="true"/>
        </button>)}</section>)}
    </details>)}
    {game&&<MatchStats year={year} game={game} close={()=>selectGame(undefined)}/>}
  </div></main>;
}
