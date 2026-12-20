'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,House,RefreshCw} from 'lucide-react';
import {availableEvents} from './connection';
import './board.css';

export default function Events(){
  const [events,setEvents]=useState<Awaited<ReturnType<typeof availableEvents>>>();
  const [error,setError]=useState(false);
  const [loading,setLoading]=useState(false);
  const pending=useRef<AbortController|null>(null);
  async function refresh(){
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;setLoading(true);
    try{setEvents(await availableEvents(controller.signal));setError(false)}
    catch{if(!controller.signal.aborted)setError(true)}finally{if(!controller.signal.aborted)setLoading(false)}
  }
  useEffect(()=>{
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},12000);
    function wake(){if(!document.hidden)void refresh()}
    window.addEventListener('online',wake);
    document.addEventListener('visibilitychange',wake);
    return ()=>{
      clearInterval(timer);pending.current?.abort();
      window.removeEventListener('online',wake);
      document.removeEventListener('visibilitychange',wake);
    };
  },[]);
  return <main className="board-lobby">
    <section>
      <header><Link href="/home" aria-label="Home"><House/></Link>
        <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        <button onClick={refresh} aria-label="Refresh events">{loading?<span className="loading-ring"/>:<RefreshCw/>}</button>
      </header>
      <h1>Live fixtures</h1>
      {error?<p role="alert">Unable to load fixtures. Refresh to retry.</p>:!events?<span className="skeleton" role="status" aria-label="Loading fixtures"/>:
        !events.length?<p>No live fixtures yet. Events appear here when the admin starts a round.</p>:
        events.map(event=><Link className="event-card" key={event.id} href={'/board/'+event.id}>
          <div><strong>{event.name}</strong><span>{event.start.replace('T',' ')} | Round {event.round}</span></div><ArrowRight/>
        </Link>)}
    </section>
  </main>
}
