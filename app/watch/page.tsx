'use client';

import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,House,Radio} from 'lucide-react';
import type {Feed} from '@/lib/live-boards';
import '../board/board.css';
import '../board/scorer.css';
import './watch.css';

type Board=Feed[number]['boards'][number];

export default function Watch(){
  const [events,setEvents]=useState<Feed>();
  const [selected,select]=useState<Board>();
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let pending=false;
    async function refresh(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const response=await fetch('/api/watch',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!response.ok)throw Error();
        const next:Feed=await response.json();
        setEvents(next);
        setOffline(false);
        setSelectedIfPlaying(next);
      }catch{if(!controller.signal.aborted)setOffline(true)}
      finally{pending=false}
    }
    function setSelectedIfPlaying(next:Feed){
      select(old=>old?next.flatMap(e=>e.boards).find(b=>b.detail?.id===old.detail?.id)??old:old);
    }
    void refresh();
    const timer=setInterval(refresh,2000);
    document.addEventListener('visibilitychange',refresh);
    return ()=>{
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[]);
  if(selected?.detail){
    const boards=events?.flatMap(e=>e.boards)||[];
    const id=selected.detail.id;
    const final=boards.find(b=>b.lastGame?.id===id)?.lastGame;
    const ended=!boards.some(b=>b.detail?.id===id);
    const status=final?'Final | '+final.legs.join(' : '):ended?'Match no longer live':
      offline?'Reconnecting…':!selected.online?'Board offline':selected.detail.finished?'Awaiting result':
      selected.detail.checkout?'Leg complete':'Live';
    return <Follow board={final?{...selected,legs:final.legs}:selected} status={status} close={()=>select(undefined)}/>;
  }
  return <main className="board-lobby watch"><section>
    <header><Link href="/home" aria-label="Home"><House/></Link>
      <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/><Radio/></header>
    <h1>Watch <em>Live</em></h1>
    {offline?<p role="status">Reconnecting…</p>:!events?<p>Loading boards…</p>:
      !events.length?<div className="no-game"><img alt="" src="/guardians/guardian-folded.webp"/><p>No games live right now.</p></div>:null}
    {events?.map((event,index)=><div key={index}>
      <h2>{event.name}</h2>
      <div className="watch-grid">{event.boards.map(b=>
        <button key={b.board} disabled={!b.detail} onClick={()=>select(b)}>
          <span className="watch-title"><span>Board {b.board}</span>
            <img alt="" src={'/guardians/guardian-'+['slotted-640','folded','plumed-640'][b.board-1]+'.webp'}/>
            <small>{!b.online?'Offline':b.detail?'Live':'Ready'}</small>{b.detail&&<ArrowUpRight/>}
          </span>
          {b.detail?<><span className="watch-line"><span/> <small>Legs</small><small>Left</small></span>
            {b.players.map((name,i)=><span key={i} className={'watch-line'+(b.detail?.turn===i?' throwing':'')}>
              <span>{name}</span><b>{b.legs[i]}</b><strong key={b.left[i]}>{b.left[i]}</strong>
            </span>)}</>:<span className="waiting">No game in progress</span>}
        </button>
      )}</div>
    </div>)}
  </section></main>;
}

function Follow({board:b,status,close}:{board:Board;status:string;close:()=>void}){
  const d=b.detail!;
  const history=useRef<HTMLElement>(null);
  useEffect(()=>{
    const el=history.current;
    if(el)el.scrollTop=el.scrollHeight;
  },[d.rows.length]);
  const latest=d.rows.at(-1);
  const checkout=d.turn>=0&&status==='Live'?d.finish[d.turn]:'';
  function visit(index:number,p:number){
    const row=d.rows[index]?.player===p?d.rows[index]:d.rows[index+1];
    if(!row)return <><span/><span/></>;
    const scored=<span className={row.value===180?'max':row.value>=100?'ton':''}>{row.value}{row.remaining===0&&' ×'+d.checkout}</span>;
    return p?<><span>{row.remaining}</span>{scored}</>:<>{scored}<span>{row.remaining}</span></>;
  }
  return <div className="broadcast"><main className="club-scorer following">
    <header>
      <button onClick={close} aria-label="All boards"><ArrowLeft/>Board {b.board}</button>
      <div className="meta">{d.game} | {d.best?'Best of ':'First to '}{d.limit}</div>
      <strong role="status"><Radio/>{status}</strong>
    </header>
    <section className="players">
      {b.players.map((name,i)=><div key={i} className={'player'+(d.turn===i&&status==='Live'?' active':'')}>
        <div className="name">{name}</div>
        <div key={b.left[i]} className={'score'+(b.left[i]>=1000?' long':'')}>{b.left[i]}</div>
        <div className="avg">{d.averages[i].toFixed(2)} <small>avg</small></div>
        <div className="turn">To throw<svg viewBox="0 0 24 24"><path d="M5 3 21 12 5 21Z"/></svg></div>
      </div>)}
      <div className="legs"><small>Legs</small><b>{b.legs[0]}<i/>{b.legs[1]}</b></div>
    </section>
    <div className="ticker">
      <div key={d.rows.length}><small>Last visit</small>
        {latest?<span>{b.players[latest.player]} <b>{latest.value}</b></span>:<span>Waiting for throw</span>}
      </div>
      {checkout?<div><small>Checkout</small><b>{checkout}</b></div>:
        <div><small>Best visit this leg</small><b>{latest?Math.max(...d.rows.map(row=>row.value)):'—'}</b></div>}
    </div>
    <section id="history" ref={history}>
      <div className="row head"><span>Scored</span><span>Left</span><span>Darts</span><span>Left</span><span>Scored</span></div>
      {d.rows.map((row,i)=>i%2?null:<div className="row visit" key={i}>{visit(i,0)}
        <span>{Math.max(row.count,d.rows[i+1]?.count||0)}</span>{visit(i,1)}</div>)}

    </section>
  </main></div>;
}
