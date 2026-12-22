'use client';
import Link from 'next/link';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,House} from 'lucide-react';
type Fixture={name:string;start:string;format:string;id:string|null};
import './board.css';

export default function Events(){
  const [events,setEvents]=useState<Fixture[]>();
  const [period,filter]=useState('');
  const periods=[...new Set(events?.map(e=>e.start.slice(0,7)))].sort();
  const visible=events?.filter(e=>e.start.startsWith(period));
  const [error,setError]=useState(false);

  const pending=useRef<AbortController|null>(null);
  async function refresh(){
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;setError(false);
    try{const response=await fetch('/api/events',{signal:controller.signal});
      if(!response.ok)throw Error();
      setEvents(await response.json());setError(false)}
    catch{if(!controller.signal.aborted)setError(true)}
  }
  useEffect(()=>{
    void refresh();
    return ()=>pending.current?.abort();
  },[]);
  return <main className="board-lobby schedule">
    <section>
      <header><Link href="/home" aria-label="Home"><House/></Link>
        <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
      </header>
      <h1>Upcoming <em>fixtures</em></h1>
      <div className="air-tabs">
        <button aria-pressed={!period} onClick={()=>filter('')}>All dates</button>
        {periods.map(m=><button key={m} aria-pressed={period===m} onClick={()=>filter(m)}>{new Date(m+'-01T12:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</button>)}
      </div>
      {error?<p role="alert">Unable to load fixtures.<button onClick={refresh}>Try again</button></p>:!visible?<span className="skeleton" role="status" aria-label="Loading fixtures"/>:
        !visible.length?<p>No fixtures scheduled for these dates.</p>:
        visible.map((event,i)=>{
          const date=new Date(event.start);
          return <article key={event.id||i} className="date-row">
            <time dateTime={event.start}><b>{event.start.slice(8,10)}</b>{date.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</time>
            <div><small>{event.id?'Live | ':''}{event.start.slice(11,16)} SAST</small><h2>{event.name}</h2><span>{event.format}</span></div>
            {event.id?<Link href={'/board/'+event.id}>Join board <ArrowRight size={18}/></Link>:<strong>Scheduled</strong>}
          </article>
        })}
    </section>
  </main>
}
