'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {ArrowRight,House,RefreshCw} from 'lucide-react';
import {availableEvents} from './actions';
import './board.css';

export default function Events(){
  const [events,setEvents]=useState<Awaited<ReturnType<typeof availableEvents>>>();
  const [error,setError]=useState(false);
  async function refresh(){
    try{setEvents(await availableEvents());setError(false)}
    catch{setError(true)}
  }
  useEffect(()=>{
    void refresh();
    const timer=setInterval(()=>{if(!document.hidden)void refresh()},12000);
    return ()=>clearInterval(timer);
  },[]);
  return <main className="board-lobby">
    <section>
      <header><Link href="/home" aria-label="Home"><House/></Link>
        <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        <button onClick={refresh} aria-label="Refresh events"><RefreshCw/></button>
      </header>
      <h1>Live fixtures</h1>
      {error?<p role="alert">Unable to load fixtures. Refresh to retry.</p>:!events?<p>Loading fixtures…</p>:
        !events.length?<p>No live fixtures yet. Events appear here when the admin starts a round.</p>:
        events.map(event=><Link className="event-card" key={event.id} href={'/board/'+event.id}>
          <div><strong>{event.name}</strong><span>{event.start.replace('T',' ')} | Round {event.round}</span></div><ArrowRight/>
        </Link>)}
    </section>
  </main>
}
