'use client';

import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,House,Maximize,Minimize,Radio} from 'lucide-react';
import type {Feed} from '@/lib/live-boards';
import '../board/board.css';
import '../board/scorer.css';
import './watch.css';

type Board=Feed[number]['boards'][number];

export default function Watch(){
  const [events,setEvents]=useState<Feed>();
  const [selected,select]=useState<Board>();
  const [direction,setDirection]=useState(0);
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
    const current=selected;
    const live=boards.filter(b=>b.detail?.roundId===current.detail!.roundId&&b.detail?.id!==id&&b.online)
      .sort((a,b)=>a.board-b.board);
    function switchBoard(step:number){
      if(!live.length)return;
      const next=step>0?live.find(b=>b.board>current.board)??live[0]:
        live.slice().reverse().find(b=>b.board<current.board)??live[live.length-1];
      setDirection(step);
      select(next);
    }
    return <Follow key={id} direction={direction} switchBoard={switchBoard} board={final?{...selected,legs:final.legs,left:final.left??selected.left}:selected} status={status} close={()=>select(undefined)}/>;
  }
  return <main className="board-lobby watch"><section>
    <header><Link href="/home" aria-label="Home"><House/></Link>
      <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/><Radio/></header>
    <h1>Watch <em>Live</em></h1>
    {offline?<p role="status">Reconnecting…</p>:!events?<div className="watch-loading" role="status" aria-label="Loading boards">
      <span className="skeleton"/><div className="watch-grid">{[1,2,3].map(n=><div key={n}><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>)}</div></div>:
      !events.length?<div className="no-game"><img alt="" src="/guardians/guardian-folded.webp"/><p>No games live right now.</p></div>:null}
    {events?.map((event,index)=><div key={index}>
      <h2>{event.name}</h2>
      <div className="watch-grid">{event.boards.map(b=>
        <button key={b.board} disabled={!b.detail} onClick={()=>{setDirection(0);select(b)}}>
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

function Follow({board:b,status,close,direction,switchBoard}:{
  board:Board;status:string;close:()=>void;direction:number;switchBoard:(step:number)=>void
}){
  const d=b.detail!;
  const [display,setDisplay]=useState(false);
  function expand(){
    setDisplay(true);
    document.documentElement.requestFullscreen?.().catch(()=>{});
  }
  const screen=useRef<HTMLDivElement>(null);
  const start=useRef<{x:number;y:number}|null>(null);
  useEffect(()=>{
    function onKey(event:KeyboardEvent){
      if(display||event.altKey||event.metaKey||event.ctrlKey||event.repeat)return;
      if(event.key==='ArrowLeft')switchBoard(-1);
      if(event.key==='ArrowRight')switchBoard(1);
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[switchBoard,display]);
  const history=useRef<HTMLElement>(null);
  useEffect(()=>{
    const el=history.current;
    if(el)el.scrollTop=el.scrollHeight;
  },[d.rows.length,display]);
  const latest=d.rows.at(-1);
  const checkout=d.turn>=0&&status==='Live'?d.finish[d.turn]:'';
  useEffect(()=>{
    if(display)return;
    const el=screen.current!;
    function move(event:TouchEvent){
      if(!start.current||event.touches.length!==1)return;
      const dx=Math.abs(event.touches[0].clientX-start.current.x);
      const dy=Math.abs(event.touches[0].clientY-start.current.y);
      if(dy>8&&dy>=dx){start.current=null;return}
      if(dx>dy*1.6&&event.cancelable)event.preventDefault();
    }
    el.addEventListener('touchmove',move,{passive:false});
    return ()=>el.removeEventListener('touchmove',move);
  },[display]);
  function visit(index:number,p:number){
    const row=d.rows[index]?.player===p?d.rows[index]:d.rows[index+1];
    if(!row){
      const waiting=status==='Live'&&d.turn===p?<span role="status" aria-label={'Waiting for '+b.players[p]}><i className="throw-wait"/></span>:<span/>;
      return p?<><span/>{waiting}</>:<>{waiting}<span/></>;
    }
    const scored=<span className={row.value===180?'max':row.value>=100?'ton':''}>{row.value}{row.remaining===0&&' ×'+d.checkout}</span>;
    return p?<><span>{row.remaining}</span>{scored}</>:<>{scored}<span>{row.remaining}</span></>;
  }
  if(display)return <ScoreDisplay board={b} status={status} close={()=>setDisplay(false)}/>;
  return <div className="broadcast" ref={screen}
    onTouchStart={event=>{
      const t=event.touches[0];
      start.current=event.touches.length===1?{x:t.clientX,y:t.clientY}:null;
    }}
    onTouchCancel={()=>{start.current=null}}
    onTouchEnd={event=>{
      const origin=start.current;
      start.current=null;
      if(!origin||event.touches.length)return;
      const t=event.changedTouches[0];
      const dx=t.clientX-origin.x,dy=t.clientY-origin.y;
      if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.6)switchBoard(dx<0?1:-1);
    }}>
    <main className="club-scorer following" data-slide={direction}>
    <header>
      <button onClick={close} aria-label="All boards"><ArrowLeft/>Board {b.board}</button>
      <div className="meta">{d.game} | {d.best?'Best of ':'First to '}{d.limit}</div>
      <strong role="status"><Radio/>{status}</strong>
      <button className="scores-only" aria-label="Scores only" onClick={expand}><Maximize/><span>Scores only</span></button>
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
      {status==='Live'&&d.rows.length%2===0&&<div className="row visit">{visit(d.rows.length,0)}<span/>{visit(d.rows.length,1)}</div>}

    </section>
  </main></div>;
}

function ScoreDisplay({board,status,close}:{board:Board;status:string;close:()=>void}){
  const [controls,setControls]=useState(true);
  useEffect(()=>{
    if(!controls)return;
    const timer=setTimeout(()=>{if(!document.activeElement?.matches('.score-display button:focus-visible'))setControls(false)},3500);
    return ()=>clearTimeout(timer);
  },[controls]);
  useEffect(()=>{
    let lock:WakeLockSentinel|undefined;
    let disposed=false;
    async function keepAwake(){
      if(document.hidden||!navigator.wakeLock||lock&&!lock.released)return;
      try{
        const acquired=await navigator.wakeLock.request('screen');
        if(disposed)void acquired.release();
        else lock=acquired;
      }catch{/* Power saving can prevent a screen lock. */}
    }
    void keepAwake();
    document.addEventListener('visibilitychange',keepAwake);
    return ()=>{
      disposed=true;
      document.removeEventListener('visibilitychange',keepAwake);
      void lock?.release();
    };
  },[]);
  useEffect(()=>{
    function changed(){if(!document.fullscreenElement)close()}
    function key(event:KeyboardEvent){
      if(event.key==='Escape')close();
      if(event.key==='Tab')setControls(true);
    }
    document.addEventListener('fullscreenchange',changed);
    document.addEventListener('keydown',key);
    return ()=>{
      document.removeEventListener('fullscreenchange',changed);
      document.removeEventListener('keydown',key);
    };
  },[close]);
  function collapse(){
    if(document.fullscreenElement)void document.exitFullscreen().catch(()=>{});
    close();
  }
  const wide=board.left.some(n=>n>=1000);
  return <main className="score-display" onClick={()=>setControls(true)}>
    {board.players.map((name,i)=><section key={i}
      className={status==='Live'&&board.detail?.turn===i?'throwing':''}>
      <h1>{name}</h1>
      <div aria-live="polite" aria-label={name+' remaining'} className={wide?'four-digits':''}>{board.left[i]}</div>
    </section>)}
    {status!=='Live'&&<strong role="status">{status}</strong>}
    {controls&&<button aria-label="Exit scores only" onClick={collapse}><Minimize/></button>}
  </main>;
}
