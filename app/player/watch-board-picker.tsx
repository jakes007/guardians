'use client';
import {LiveReadGate,samplePresenceChange} from '@/app/live-read-gate';

import {useEffect,useRef,useState} from 'react';
import {ArrowUpRight,Radio,X} from 'lucide-react';
import Link from '@/app/page-link';
import type {Feed} from '@/lib/live-boards';
import {DialogSkeleton} from '../modal-skeleton';

type Board=Feed[number]['boards'][number];

export function useLiveFixtures(enabled:boolean){
  const [live,setLive]=useState(false);
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    let pending=false;
    const gate=new LiveReadGate(samplePresenceChange);
    async function check(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const ticket=await gate.check(60000);if(!ticket||controller.signal.aborted)return;
        const response=await fetch('/api/events?fixtures-live=1',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!response.ok)throw Error();
        const value=await response.json();gate.success(ticket);
        if(!controller.signal.aborted&&typeof value==='boolean')setLive(value);
      }catch{gate.failure();/* Keep the last confirmed state during a temporary connection failure. */}
      finally{pending=false}
    }
    void check();
    const timer=setInterval(check,30000);
    document.addEventListener('visibilitychange',check);
    return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',check)};
  },[enabled]);
  return {live,setLive};
}

function boardStatus(b:Board){
  if(!b.detail)return b.lastGame?'Final':b.online?'Ready':'Board idle';
  return b.detail.paused?'Game paused':!b.online?'Board idle':b.detail.finished?'Awaiting result':b.detail.checkout?'Leg complete':'Live';
}

export function WatchBoardPicker({close,onLiveChange}:{close:()=>void;onLiveChange:(value:boolean)=>void}){
  const ref=useRef<HTMLDialogElement>(null),refresh=useRef<()=>void>(()=>{});
  const [events,setEvents]=useState<Feed>(),[error,setError]=useState(false);
  useEffect(()=>{const node=ref.current;if(node&&!node.open)node.showModal();return()=>{if(node?.open)node.close()}},[]);
  useEffect(()=>{
    const controller=new AbortController();
    let pending=false,nextRead=0;
    const gate=new LiveReadGate();
    async function load(force=false){
      if(document.hidden||pending||!force&&Date.now()<nextRead)return;
      pending=true;
      try{
        const ticket=await gate.check(20000,force);if(!ticket||controller.signal.aborted)return;
        const response=await fetch('/api/watch',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!response.ok)throw Error();
        const feed:Feed=await response.json();gate.success(ticket);
        if(controller.signal.aborted)return;
        setEvents(feed);setError(false);onLiveChange(feed.length>0);
        nextRead=Date.now()+(feed.some(e=>e.boards.some(b=>b.detail))?5000:15000);
      }catch{gate.failure();if(!controller.signal.aborted){setError(true);nextRead=Date.now()+10000}}
      finally{pending=false}
    }
    refresh.current=()=>void load(true);
    void load(true);
    const timer=setInterval(()=>void load(),5000);
    function visible(){if(!document.hidden)void load(true)}
    document.addEventListener('visibilitychange',visible);
    return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible)};
  },[onLiveChange]);
  return <dialog ref={ref} className="watch-picker" aria-labelledby="watch-picker-title"
    onCancel={event=>{event.preventDefault();close()}} onClick={event=>{
      if(event.target!==ref.current)return;
      const r=event.currentTarget.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)close();
    }}>
    <div className="pair watch-picker-heading"><h2 id="watch-picker-title">Watch live</h2><button type="button" onClick={close} aria-label="Close board picker"><X/></button></div>
    <div className="watch-picker-list" aria-busy={!events&&!error}>
      {error&&<div className="watch-picker-error" role="status">Unable to refresh live boards. <button type="button" onClick={()=>refresh.current()}>Retry</button></div>}
      {!events&&!error?<DialogSkeleton label="Loading live boards" rows={3}/>:null}
      {events?.length===0&&<p>No fixtures are live right now.</p>}
      {events?.slice().sort((a,b)=>b.start.localeCompare(a.start)).map(event=><section key={event.roundId} className="watch-picker-event">
        <h3>{event.name}</h3>
        {event.scheduleOnly?<p>Fixtures active. Board scoring is not enabled yet.</p>:
          [1,2,3].map(n=>{
            const b=event.boards.find(board=>board.board===n);
            const detail=b?.detail,previous=!detail&&b?.lastGame;
            const status=b?boardStatus(b):'Board idle';
            const content=<><span className="watch-picker-board-label"><Radio aria-hidden="true"/><strong>Board {n}</strong><small data-live={status==='Live'}>{status}</small></span>
              {detail&&b?<span className="watch-picker-match"><small className="watch-picker-score-heading">Legs | Left</small><span>{b.players[0]}<b>{b.legs[0]} | {b.left[0]}</b></span><span>{b.players[1]}<b>{b.legs[1]} | {b.left[1]}</b></span></span>:
                previous?<span className="watch-picker-match"><span>{previous.players[0]}<b>{previous.legs[0]}</b></span><span>{previous.players[1]}<b>{previous.legs[1]}</b></span></span>:
                <span className="watch-picker-empty">No game in progress</span>}</>;
            return detail?<Link key={n} className="watch-picker-board" href={'/watch?game='+encodeURIComponent(detail.id)} prefetch={false} aria-label={'Watch Board '+n+': '+b!.players.join(' vs ')}>
              {content}<ArrowUpRight className="watch-picker-arrow" aria-hidden="true"/></Link>:
              <div key={n} className="watch-picker-board" data-idle="true">{content}</div>;
          })}
      </section>)}
    </div>
    <Link href="/watch" className="watch-picker-overview" prefetch={false}>Watch Live overview <ArrowUpRight/></Link>
  </dialog>;
}
