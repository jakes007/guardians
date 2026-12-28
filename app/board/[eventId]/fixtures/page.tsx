'use client';
import {LiveReadGate} from '@/app/live-read-gate';

import Link from '@/app/page-link';
import {use,useState,useEffect,useRef} from 'react';
import {ArrowLeft,ArrowRight,House,Radio,X,MonitorPlay,LockKeyhole} from 'lucide-react';
import type {PublicEvent,Feed} from '@/lib/live-boards';
import {previewDraw} from '@/lib/fixtures';
import {Tables} from '../../../admin/fixtures/table';
import {LegStats} from '../../../watch/leg-stats';
import {useStatsDismiss} from '@/app/watch/stats-dismiss';
import {DialogSkeleton} from '../../../modal-skeleton';
import '../../../admin/dashboard.css';
import '../../../admin/fixtures/fixtures.css';
import '../../board.css';
import './public.css'; import {Bone,PlaceholderRows} from '../../../route-skeleton';
import {useScorerNavigation} from '../../../scorer-keyboard';
import '../../../scorer-keyboard.css';

function usePublicData<T>(url:string,interval:number,paused=false){
  const [data,set]=useState<T>(),[failed,fail]=useState(false);
  useEffect(()=>{
    if(paused)return;
    let disposed=false,pending=false,timer:number,maxAge=15000;
    const gate=new LiveReadGate();
    const controller=new AbortController();
    async function refresh(force=false){
      if(pending||document.hidden||disposed)return;
      clearTimeout(timer);
      pending=true;
      let wait=interval;
      try{
        const ticket=await gate.check(maxAge,force);if(!ticket||disposed)return;
        const response=await fetch(url,{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!response.ok)throw Error();
        const value=await response.json();gate.success(ticket);
        const inactive=value===null||value.scheduleOnly||value.rounds&&!value.active;
        maxAge=inactive?60000:15000;
        if(!disposed){set(value);fail(false)}
      }catch{if(!disposed){gate.failure();fail(true)}}
      finally{
        pending=false;
        if(!disposed)timer=window.setTimeout(()=>void refresh(),wait);
      }
    }
    void refresh();
    function wake(){if(!document.hidden)void refresh(true)}
    document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);
    return ()=>{disposed=true;controller.abort();clearTimeout(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake)};
  },[url,interval,paused]);
  return {data,failed};
}

function Options({event,game,board,roundIndex,completed,revision,close}:{event:string;game:string;board?:number;roundIndex:number;completed:boolean;revision:number;close:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  const statsDismiss=useStatsDismiss();
  useEffect(()=>{dialog.current?.setAttribute('closedby','any');dialog.current?.showModal()},[]);
  const {data,failed}=usePublicData<Feed>('/api/watch',2500,completed);
  const b=data?.find(e=>e.id===event)?.boards.find(v=>v.detail?.id===game);
  const final=data?.find(e=>e.id===event)?.boards.find(v=>v.lastGame?.id===game)?.lastGame;
  const done=completed||!!final,station=b?.board??board;
  return <dialog ref={dialog} className="fixture-options data-loading-modal stats-data-modal" aria-labelledby="station-title" onClose={close} {...statsDismiss}>
    <section>
      <header><h2 id="station-title">{done?'Match stats':station?'Board '+station:'Match stats'}</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></header>
      {failed&&!done&&<p role="status">Reconnecting.</p>}
      {done?<><p className="match-status" role="status">Completed</p><LegStats eventId={event} roundIndex={roundIndex} gameId={game} completed revision={revision}/></>:!data?<DialogSkeleton label="Loading stats" variant="stats" tabs/>:!b?<p>This match is no longer live.</p>:<>
        <div className="match-status"><Radio size={17}/>{b.detail?.paused?'Game paused':!b.online?'Board offline':b.detail?.finished?'Awaiting result':'Live'} | {b.detail?.game}</div>
        <Link className="go-live" href={'/watch?game='+encodeURIComponent(game)}><MonitorPlay/>Watch Live<ArrowRight/></Link>
        <LegStats board={b} eventId={event} roundIndex={roundIndex} gameId={game}/>
      </>}
    </section>
  </dialog>
}
export default function PublicFixtures({params}:{params:Promise<{eventId:string}>}){
  useScorerNavigation('[data-scorer-navigation=fixtures]');
  const {eventId}=use(params);
  const [selected,select]=useState<{game:string;key:string;board?:number;roundIndex:number}>();
  const [round,setRound]=useState<number>();
  const {data:event,failed}=usePublicData<PublicEvent|null>('/api/public-round?event='+encodeURIComponent(eventId),2500);
  useEffect(()=>{if(event===null)select(undefined)},[event]);
  const current=event?.rounds.find(v=>v.roundId===event.active)??event?.rounds.at(-1);
  const stage=event?.stages[round??-1]??event?.stages[current?.index??0];
  const data=event?.rounds.find(v=>v.index===stage?.index);
  return <main className="guardian-admin fx board-page spectator" data-scorer-navigation="fixtures" tabIndex={-1}>
    <nav aria-label="Event navigation"><Link href="/board"><ArrowLeft size={18}/>Events</Link>
      <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
      <Link href="/home" className="event-nav-home" aria-label="Home" title="Home"><House size={22}/></Link></nav>
    {failed&&<p role="status">Reconnecting to fixtures…</p>}
    {event===undefined?<div className="route-client-data" role="status" aria-busy="true" aria-label="Loading fixture table"><div className="board-heading"><div><Bone width="min(300px,70vw)" height={44}/><Bone width="200px"/></div></div><div className="route-filters" aria-hidden="true"><Bone height={44}/><Bone height={44}/></div><section className="route-card"><PlaceholderRows count={6}/></section></div>:!event||!stage?<h1>Fixtures not available</h1>:<>
      <div className="board-heading">
        <div><h1>{event.name}</h1><span>{event.scheduleOnly?event.participantType+' | '+(event.active&&data?'Active | ':'Upcoming | '):data?.complete?'Complete | ':data?<Radio size={18}/>:'Upcoming | '}Round {stage.index+1} | {stage.kind}{data&&' | '+data.r.game}{event.scheduleOnly&&data&&event.participantType!=='Singles'&&' | '+(data.r.doubleIn?'Double in & out':'Double out')}{!data&&stage.layout&&event.scheduleOnly&&event.participantType!=='Singles'&&' | '+stage.layout.game+' | '+(stage.layout.doubleIn?'Double in & out':'Double out')}</span></div>
        {event.active&&!event.scheduleOnly&&<Link className="join-station" href={'/board/'+eventId}><LockKeyhole size={17}/>Join board<ArrowRight size={18}/></Link>}
      </div>
      <div className="air-tabs round-history" aria-label="Event rounds">{event.stages.map(v=>{
        const sheet=event.rounds.find(r=>r.index===v.index);
        const status=event.scheduleOnly?(sheet&&event.active?'Active':'Upcoming'):sheet?.complete?'Complete':sheet?'Live':'Upcoming';
        return <button key={v.index} aria-pressed={v===stage} onClick={()=>setRound(v.index)}>
          <span>Round {v.index+1} | {v.kind}</span><span className="round-state" data-state={status}>{status==='Live'&&<Radio size={14} aria-hidden="true"/>}{status}</span>
        </button>;
      })}</div>
      {event.scheduleOnly&&<p className="upcoming-round-note" role="status">{event.participantType==='Singles'?'Fixtures are scheduled. Live scoring opens when the round starts.':'Fixtures are available. Live scoring and board access are not enabled yet.'}</p>}
      {!data?stage.layout&&<> <p className="upcoming-round-note">{stage.kind==='Round robin'?'Players and fixtures will be confirmed when this round starts.':'This is the upcoming knockout bracket. Players and matchups will be confirmed when the round starts.'}</p><Tables key={stage.index} spectator planned structureOnly={event.scheduleOnly} showLegRules={event.participantType!=='Singles'} participantLabel={event.participantType==='Doubles'?'Pair':event.participantType==='Teams'?'Team':undefined} {...previewDraw(stage.layout)}/></>:<Tables key={data.roundId} spectator structureOnly={event.scheduleOnly} showLegRules={event.participantType!=='Singles'} participantLabel={event.participantType==='Doubles'?'Pair':event.participantType==='Teams'?'Team':undefined} planned={event.scheduleOnly&&!event.active} complete={data.complete} r={data.r} s={data} names={data.names} lineups={data.lineups} pick={m=>{
        const board=data.claims[m.key]?.board;
        if(!event.scheduleOnly&&(board||data.results[m.key]))select({game:data.roundId+m.key,key:m.key,board,roundIndex:data.index});
      }}/> }
    </>}
    {event&&selected&&<Options event={eventId} {...selected} completed={!!event?.rounds.find(r=>r.index===selected.roundIndex)?.results[selected.key]} revision={event?.revision??0} close={()=>select(undefined)}/>}
  </main>
}
