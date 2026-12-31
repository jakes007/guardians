'use client';
import {LiveReadGate} from '@/app/live-read-gate';

import {LegStats} from './leg-stats';
import {useStatsDismiss} from './stats-dismiss';
import {useViewerCounts,ViewerCount} from './viewer-count';
import Link from '@/app/page-link';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {ArrowLeft,ArrowRight,ArrowUpRight,House,Maximize,Minimize,Table2,Radio,ChartNoAxesColumn,Trophy} from 'lucide-react';
import type {Feed} from '@/lib/live-boards';
import {scoreboardWinner} from '@/lib/scoring';
import '../board/board.css';
import {MatchLegStrip,PairIdentity} from '../board/pair-members';
import {CheckoutVisit,DartCount} from '../board/dart-count';
import '../board/scorer.css';
import './watch.css'; import {Bone,PlaceholderRows} from '../route-skeleton';

type Board=Feed[number]['boards'][number];
function displayedMember(board:Board,side:number){
 const d=board.detail;
 return d&&d.turn>=0?(d.turn===side?d.thrower:d.nextThrower):d?.rows.slice().reverse().find(row=>row.player===side)?.member;
}

function WatchTeam({name,members,member,started,role}:{name:string;members:string[];member?:number|null;started:boolean;role?:'To throw'|'Next to throw'}){
  const names=started?(member!=null&&members[member]?[members[member]]:[]):members;
  return <span className="watch-team"><span className="watch-team-name">{name}</span>{names.length>0&&<span className="watch-team-members">{names.map((player,i)=><span key={i} className="watch-team-member" data-throwing={role==='To throw'||undefined}>{role==='To throw'&&<ArrowRight aria-hidden="true"/>}<span>{player}{role&&<small>{role}</small>}</span></span>)}</span>}</span>;
}

export default function Watch(){
  const [events,setEvents]=useState<Feed>();
  const [chosen,choose]=useState('');
  const [selected,select]=useState<Board & {eventId?:string}>();
  const [endedLink,setEndedLink]=useState('');
  const [direction,setDirection]=useState(0);
  const [offline,setOffline]=useState(false);
  const viewerTicket=useRef<string|null>(null);
  const [ticketReady,setTicketReady]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let pending=false,nextRead=0;
    const gate=new LiveReadGate();
    const params=new URLSearchParams(window.location.search);
    let requested=params.get('game');
    let requestedEvent=params.get('event');
    async function refresh(force=false){
      if(document.hidden||pending||!force&&Date.now()<nextRead)return;
      pending=true;
      try{
        const ticket=await gate.check(15000,force);if(!ticket||controller.signal.aborted)return;
        const response=await fetch('/api/watch',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!response.ok)throw Error();
        const next:Feed=await response.json();gate.success(ticket);
        viewerTicket.current=response.headers.get('X-Guardians-Viewer-Ticket');
        setTicketReady(!!viewerTicket.current);
        nextRead=Date.now()+(next.some(e=>e.boards.some(b=>b.detail))?0:next.some(e=>!e.scheduleOnly)?3500:next.length?28000:11000);
        setEvents(next);
        setOffline(false);
        if(requestedEvent&&!requested){
          const target=next.find(e=>e.id===requestedEvent);
          if(target)choose(target.roundId);
          else setEndedLink('That event is no longer live.');
          requestedEvent=null;
        }
        if(requested){
          const target=next.find(e=>e.boards.some(b=>b.detail?.id===requested));
          if(target){
            choose(target.roundId);
            const match=target.boards.find(b=>b.detail?.id===requested);
            if(match)select({...match,eventId:target.id});
          }else setEndedLink('That match is no longer live.');
          requested=null;
        }else setSelectedIfPlaying(next);
      }catch{if(!controller.signal.aborted){gate.failure();setOffline(true)}}
      finally{pending=false}
    }
    function setSelectedIfPlaying(next:Feed){
      select(old=>{
        if(!old)return old;
        const event=next.find(e=>e.id===old.eventId);
        if(!event)return undefined;
        const updated=event.boards.find(b=>b.detail?.id===old.detail?.id);
        return updated?{...updated,eventId:old.eventId}:old;
      });
    }
    void refresh();
    const timer=setInterval(()=>void refresh(),2000);
    function wake(){if(!document.hidden){nextRead=0;void refresh(true)}}
    document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);
    return ()=>{
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);
    };
  },[]);
  const priority=(e:Feed[number])=>Math.max(0,...e.boards.map(b=>b.online&&b.detail?3:b.online?2:b.detail?1:0));
  const sorted=events?.slice().sort((a,b)=>priority(b)-priority(a)||b.start.localeCompare(a.start))||[];
  const event=sorted.find(e=>e.roundId===chosen)??sorted[0];
  const viewingScope=selected?.detail?.id??'overview';
  const scopeLive=selected?.detail?!!events?.some(event=>event.boards.some(board=>board.detail?.id===viewingScope)):!!events?.length;
  const viewers=useViewerCounts(viewingScope,ticketReady&&scopeLive,viewerTicket);
  if(selected?.detail){
    const boards=events?.flatMap(e=>e.boards)||[];
    const id=selected.detail.id;
    const final=boards.find(b=>b.lastGame?.id===id)?.lastGame;
    const ended=!boards.some(b=>b.detail?.id===id);
    const status=final?'Final | '+final.legs.join(' : '):ended?'Match no longer live':
      offline?'Reconnecting…':selected.detail.paused?'Game paused':!selected.online?'Board idle':selected.detail.finished?'Awaiting result':
      selected.detail.checkout?'Leg complete':'Live';
    const current=selected;
    const live=boards.filter(b=>b.detail?.roundId===current.detail!.roundId&&b.detail?.id!==id&&b.online)
      .sort((a,b)=>a.board-b.board);
    function switchBoard(step:number){
      if(!live.length||document.querySelector('.following dialog[open]'))return;
      const next=step>0?live.find(b=>b.board>current.board)??live[0]:
        live.slice().reverse().find(b=>b.board<current.board)??live[live.length-1];
      setDirection(step);
      select({...next,eventId:current.eventId});
    }
    return <Follow viewerCount={viewers&&scopeLive?viewers.byScope[id]??0:undefined} eventId={selected.eventId} key={id} direction={direction} switchBoard={switchBoard} board={final?{...selected,legs:final.legs,left:final.left??selected.left,lastGame:final}:selected} status={status} close={()=>{
      select(undefined);
      if(new URLSearchParams(window.location.search).has('game'))window.history.replaceState(null,'','/watch');
    }}/>;
  }
  return <main className="board-lobby watch"><section>
    <header><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
      <ViewerCount count={viewers?.total}/><Radio aria-hidden="true"/><Link href="/home" aria-label="Home" title="Home"><House/></Link></header>
    <h1>Watch <em>Live</em></h1>
    {offline?<p role="status">Reconnecting…</p>:!events?<div className="watch-loading" role="status" aria-busy="true" aria-label="Loading boards">
      <Bone width="36%" height={26}/><div className="watch-grid">{[1,2,3].map(n=><div key={n}><strong>Board {n}</strong><Bone height={42}/><Bone height={42}/></div>)}</div><h2>Up next</h2><PlaceholderRows count={3}/></div>:
      null}
    {endedLink&&<p role="status">{endedLink} Choose another board below.</p>}
    {(events||offline)&&<div>
      {sorted.length>1&&<div className="air-tabs">{sorted.map(e=><button key={e.roundId} aria-pressed={e===event} onClick={()=>choose(e.roundId)}>{e.name}</button>)}</div>}
      <h2>{event?.name||'No games live right now'}</h2>
      {event?.scheduleOnly&&<p role="status">Doubles | Fixtures active. Board access and scoring are not enabled yet.</p>}
      {!event?.scheduleOnly&&<div className="watch-grid">{[1,2,3].map(board=>{
        const b:Board=event?.boards.find(v=>v.board===board)??{board,online:false,detail:null,lastGame:null,members:undefined,players:[],playerNames:[],legs:[],left:[]};
        const last=!b.detail&&b.lastGame;
        const outcome=scoreboardWinner(b.legs,b.left,b.detail?.checkout??0,!!b.detail?.finished);
        const started=!!b.detail&&(b.detail.rows.length>0||b.detail.currentLeg>1);
        const canThrow=!!b.detail&&b.online&&!offline&&!b.detail.paused&&!b.detail.finished&&!b.detail.checkout&&!outcome;
        return <button key={b.board} data-final={!!last} disabled={!b.detail} onClick={()=>{setDirection(0);select({...b,eventId:event.id})}}>
          <span className="watch-title"><span className="watch-board-name">Board {b.board}</span>
            <img alt="" src={'/guardians/guardian-'+['slotted-640','folded','plumed-640'][b.board-1]+'.webp'}/>
            <span className="watch-board-status"><small data-live={!!b.detail&&b.online&&!b.detail.paused&&!b.detail.finished&&!b.detail.checkout&&!offline}>{last?'Final':b.detail?.paused?'Game paused':!b.online?'Board idle':b.detail?.finished?'Awaiting result':b.detail?.checkout?'Leg complete':b.detail?'Live':'Ready'}</small>{b.detail&&<ViewerCount count={viewers?viewers.byScope[b.detail.id]??0:undefined} className="board-viewer-count"/>}</span>{b.detail&&<ArrowUpRight/>}
          </span>
          {b.detail?<><span className="watch-line"><span/> <small>Legs</small><small>Left</small></span>
            {b.players.map((name,i)=><span key={i} className={'watch-line'+(outcome?.player===i?(outcome.kind==='match'?' won':' leg-won'):canThrow&&b.detail?.turn===i?' throwing':'')}>
              <span className={b.members?.[i]?"watch-team-cell":undefined}>{b.members?.[i]?<WatchTeam name={name} members={b.members[i]} started={started} member={b.detail?.turn!=null&&b.detail.turn>=0?(b.detail.turn===i?b.detail.thrower:b.detail.nextThrower):null} role={started&&canThrow&&b.detail?.turn!=null&&b.detail.turn>=0?(b.detail.turn===i?"To throw":"Next to throw"):undefined}/>:name}{outcome?.player===i&&<small className="winner-label">{outcome.kind==='match'?'Winner':'Leg winner'}</small>}</span><b>{b.legs[i]}</b><strong key={b.left[i]}>{b.left[i]}</strong>
            </span>)}</>:last?last.players.map((name,i)=><span key={i} className={'final-row'+(last.legs[i]>last.legs[1-i]?' won':'')}><span>{name}</span>{last.legs[i]>last.legs[1-i]&&<small>Winner</small>}<b>{last.legs[i]}</b></span>):<span className="waiting">No game in progress</span>}
        </button>
      })}</div>}
      {event&&<><h2 className="queue-title">Up next{event.remaining>event.upcoming.length&&<small>{event.remaining} matches remaining</small>}</h2>
        {event.upcoming.length?<ol className="queue">{event.upcoming.map((m,i)=><li key={i}>
          <small>{m.label} | Game {m.number}</small><span>{m.players[0]}</span><em>vs</em><span>{m.players[1]}</span>
        </li>)}</ol>:<p>{event.remaining?'Waiting for players to finish their current games.':'No remaining fixtures scheduled for this round.'}</p>}</>}
    </div>}
  </section></main>;
}

function Follow({eventId,board:b,status,close,direction,switchBoard,viewerCount}:{
  viewerCount?:number;
  eventId?:string;board:Board;status:string;close:()=>void;direction:number;switchBoard:(step:number)=>void
}){
  const stats=useRef<HTMLDialogElement>(null);
  const [statsOpen,setStatsOpen]=useState(false);
  const statsDismiss=useStatsDismiss();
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
    const row=d.rows[index]?.player===p?d.rows[index]:d.rows[index+1]?.player===p?d.rows[index+1]:undefined;
    if(!row){
      const waiting=status==='Live'&&d.turn===p?<span role="status" aria-label={'Waiting for '+b.players[p]}><i className="throw-wait"/></span>:<span/>;
      return p?<><span/>{waiting}</>:<>{waiting}<span/></>;
    }
    const scored=<span title={row.member!=null?b.members?.[p]?.[row.member]:undefined} className={row.value===180?'max':row.value>=140?'high-ton':row.value>=100?'ton':''}>{row.remaining===0?<CheckoutVisit value={row.value} darts={d.checkout}/>:row.value}</span>;
    return p?<><span>{row.remaining}</span>{scored}</>:<>{scored}<span>{row.remaining}</span></>;
  }
  if(display)return <ScoreDisplay viewerCount={viewerCount} board={b} status={status} close={()=>setDisplay(false)}/>;
  const outcome=scoreboardWinner(b.legs,b.left,d.checkout,status.startsWith('Final')||!!d.finished);
  const format=(d.best?'Best of ':'First to ')+d.limit;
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
    <main className="club-scorer following" data-slide={direction} data-doubles={!!b.members||undefined}>
    <header>
      <div className="follow-board-heading"><button onClick={close} aria-label="All boards"><ArrowLeft/>Board {b.board}</button><div className="watch-signal-wrap"><strong className="match-signal" data-live={status==='Live'} role="status"><Radio aria-hidden/><span className="match-signal-text">{status}</span></strong><ViewerCount count={viewerCount}/></div></div>
      <div className="meta">{d.game} | {format}</div>
      <div className="air-actions">{eventId&&<Link className="join-watch" aria-label="Back to fixtures" title="Back to fixtures" href={'/board/'+eventId+'/fixtures'}><Table2 size={18}/><span>Back to fixtures</span></Link>}<button className="scores-only" aria-label="Stats" onClick={()=>{
        const dialog=stats.current!;
        dialog.setAttribute('closedby','any');
        setStatsOpen(true);
        dialog.showModal();
        dialog.scrollTop=0;
      }}><ChartNoAxesColumn/><span>Stats</span></button>
      <button className="scores-only" aria-label="Scores only" onClick={expand}><Maximize/><span>Scores only</span></button></div>
    </header>
    <section className="players" data-outcome={outcome?.kind}>
      {b.players.map((name,i)=><div key={i} className={'player'+(outcome?.player===i?(outcome.kind==='match'?' won':' leg-won'):d.turn===i&&status==='Live'?' active':'')}>
        {b.members?<div className="score-name"><PairIdentity team={name} members={b.members[i]} primary={displayedMember(b,i)} showTeam={false} active={d.turn===i&&status==='Live'}/></div>:<div className="name">{name}</div>}
        <div className="remaining-score-area"><div key={b.left[i]} className={'score'+(b.left[i]>=1000?' long':'')}>{b.left[i]}</div></div>
        <div className="avg">{d.averages[i].toFixed(2)} <small>avg</small></div>
        <div className="turn">{outcome?.player===i?<><span>{outcome.kind==='match'?'Winner':'Leg winner'}</span><Trophy aria-hidden="true"/></>:<>To throw<svg viewBox="0 0 24 24"><path d="M5 3 21 12 5 21Z"/></svg></>}</div>
      </div>)}
      <MatchLegStrip players={b.players} legs={b.legs} teams={!!b.members} format={format}/>
    </section>
    <div className="ticker">
      <div key={d.rows.length}><small>Last visit</small>
        {latest?<span>{latest.member!=null?b.members?.[latest.player]?.[latest.member]??b.players[latest.player]:b.players[latest.player]} <b>{latest.value}</b></span>:<span>Waiting for throw</span>}
      </div>
      {checkout?<div className="ticker-checkout"><b aria-label={'Checkout '+checkout}>{checkout}</b></div>:
        <div><small>Best visit this leg</small><b>{latest?Math.max(...d.rows.map(row=>row.value)):'—'}</b></div>}
    </div>
    <section id="history" ref={history}>
      <div className="row head"><span>Scored</span><span>Left</span><span>Darts</span><span>Left</span><span>Scored</span></div>
      {d.rows.map((row,i)=>i%2?null:<div className="row visit" key={i}>{visit(i,0)}
        <DartCount count={Math.max(row.count,d.rows[i+1]?.count||0)}/>{visit(i,1)}</div>)}
      {status==='Live'&&d.rows.length%2===0&&<div className="row visit">{visit(d.rows.length,0)}<span/>{visit(d.rows.length,1)}</div>}

    </section>
    <dialog ref={stats} className="watch-stats-dialog data-loading-modal stats-data-modal" tabIndex={-1} aria-label="Match and leg stats" onClose={()=>setStatsOpen(false)} {...statsDismiss}>
      <h2>Match and leg stats</h2>
      {statsOpen&&<LegStats board={b} eventId={eventId} completed={status.startsWith('Final')} revision={b.lastGame?.historyKey}/>}
      <div className="choices"><button onClick={()=>stats.current?.close()}>Close</button></div>
    </dialog>
  </main></div>;
}

function ScoreDisplay({board,status,close,viewerCount}:{board:Board;status:string;close:()=>void;viewerCount?:number}){
  const [controls,setControls]=useState(true);
  const displayRef=useRef<HTMLElement>(null);
  // Mobile PWA/browser chrome and the native fullscreen transition can change
  // the visible viewport independently of the layout viewport. Measure locally.
  useLayoutEffect(()=>{
    const el=displayRef.current,viewport=window.visualViewport;
    if(!el)return;
    function fit(){
      if(!el||viewport&&viewport.scale!==1)return;
      const height=Math.min(window.innerHeight,viewport?.height??window.innerHeight);
      const width=Math.min(window.innerWidth,viewport?.width??window.innerWidth);
      if(height<=0||width<=0)return;
      el.style.setProperty('--score-visible-height',height+'px');
      el.style.setProperty('--score-visible-width',width+'px');
      el.style.setProperty('--score-visible-top',Math.max(0,viewport?.offsetTop??0)+'px');
      el.style.setProperty('--score-visible-left',Math.max(0,viewport?.offsetLeft??0)+'px');
    }
    fit();
    window.addEventListener('resize',fit);
    viewport?.addEventListener('resize',fit);
    viewport?.addEventListener('scroll',fit);
    document.addEventListener('fullscreenchange',fit);
    return ()=>{
      window.removeEventListener('resize',fit);
      viewport?.removeEventListener('resize',fit);
      viewport?.removeEventListener('scroll',fit);
      document.removeEventListener('fullscreenchange',fit);
    };
  },[]);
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
  const outcome=scoreboardWinner(board.legs,board.left,board.detail?.checkout??0,status.startsWith('Final')||!!board.detail?.finished);
  return <main ref={displayRef} className="score-display" data-doubles={!!board.members||undefined} data-outcome={outcome?.kind} onClick={()=>setControls(true)}>
    {board.players.map((name,i)=><section key={i}
      className={outcome?.player===i?(outcome.kind==='match'?'won':'leg-won'):status==='Live'&&board.detail?.turn===i?'throwing':''}>
      <h1>{outcome?.player===i&&<small>{outcome.kind==='match'?'Winner':'Leg winner'} | </small>}{board.members?<PairIdentity team={name} members={board.members[i]} primary={displayedMember(board,i)} active={status==='Live'&&board.detail?.turn===i}/>:name}</h1>
      <div aria-live="polite" aria-label={name+' remaining'} className={wide?'four-digits':''}>{board.left[i]}</div>
    </section>)}
    <ViewerCount count={viewerCount} className="score-display-viewer-count"/>
    {status!=='Live'&&<strong role="status">{status}</strong>}
    {controls&&<button aria-label="Exit scores only" onClick={collapse}><Minimize/></button>}
  </main>;
}
