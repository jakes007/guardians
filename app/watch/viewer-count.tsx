'use client';

import {useEffect,useRef,useState,type RefObject} from 'react';
import {Eye} from 'lucide-react';
import type {ViewerCounts} from '@/lib/viewer-presence-policy';

// Timings intentionally independent of the score feed. No client Firebase access.
const heartbeat=45000,refresh=15000;
export function useViewerCounts(scope:string,enabled:boolean,ticket:RefObject<string|null>){
  const [counts,setCounts]=useState<ViewerCounts>();
  const scopeRef=useRef(scope),move=useRef<()=>void>(()=>{});
  useEffect(()=>{
    scopeRef.current=scope;
    move.current();
  },[scope]);
  useEffect(()=>{
    if(!enabled){setCounts(undefined);return}
    const controller=new AbortController();
    let id:string|null=null,lastTicket:string|null=null,lastScope=scopeRef.current,reading=false,writing=false,queued=false;
    const payload=(action:'join'|'leave',id:string,credential:string,where:string)=>JSON.stringify({id,scope:where,action,ticket:credential});
    function sendLeave(old:string,credential:string,where:string){
      const body=payload('leave',old,credential,where);
      if(!navigator.sendBeacon?.('/api/watch-viewers',new Blob([body],{type:'application/json'})))void fetch('/api/watch-viewers',{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true}).catch(()=>{});
    }
    async function join(){
      if(document.hidden||controller.signal.aborted||!ticket.current)return;
      if(writing){queued=true;return}
      if(!id)id=crypto.randomUUID();
      const joining=id,credential=ticket.current,where=scopeRef.current;lastTicket=credential;lastScope=where;
      writing=true;
      try{await fetch('/api/watch-viewers',{method:'POST',headers:{'Content-Type':'application/json'},body:payload('join',joining,credential,where),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])})}
      catch{/* Presence expires automatically if a network request fails. */}
      finally{
        writing=false;
        if(id!==joining)sendLeave(joining,credential,where);
        if(queued){queued=false;if(!controller.signal.aborted)void join().then(read)}
      }
    }
    async function read(){
      if(document.hidden||reading||controller.signal.aborted)return;
      reading=true;
      try{
        const response=await fetch('/api/watch-viewers',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!response.ok)throw Error();
        const value:ViewerCounts=await response.json();
        if(!controller.signal.aborted&&Number.isSafeInteger(value.total)&&value.total>=0)setCounts(value);
      }catch{if(!controller.signal.aborted)setCounts(undefined)}
      finally{reading=false}
    }
    function leave(){
      if(!id)return;
      const old=id;id=null;
      if(lastTicket)sendLeave(old,lastTicket,lastScope);lastTicket=null;
    }
    function visible(){if(document.hidden)leave();else{void join().then(read)}}
    // Switching boards updates one opaque session, never counts a second tab.
    move.current=()=>void join().then(read);
    void join().then(read);
    const joins=setInterval(join,heartbeat),reads=setInterval(read,refresh);
    document.addEventListener('visibilitychange',visible);window.addEventListener('pagehide',leave);
    return()=>{move.current=()=>{};leave();controller.abort();clearInterval(joins);clearInterval(reads);document.removeEventListener('visibilitychange',visible);window.removeEventListener('pagehide',leave)};
  },[enabled,ticket]);
  return counts;
}

export function ViewerCount({count,className=''}:{count:number|undefined;className?:string}){
  if(count===undefined)return null;
  return <span className={'viewer-count '+className} aria-label={count+' watching'} title={count+' watching'}><Eye aria-hidden="true"/><span>{count}</span></span>;
}
