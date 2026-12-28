'use client';
import Link from '@/app/page-link';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,House} from 'lucide-react';
type Fixture={complete?:boolean;active?:boolean;name:string;start:string;format:string;id:string|null};
import './board.css'; import {Bone} from '../route-skeleton';
import {useScorerNavigation} from '../scorer-keyboard';
import '../scorer-keyboard.css';

export default function Events(){
  useScorerNavigation('[data-scorer-navigation=events]');
  const [archive,setArchive]=useState(false);
  const [lists,setLists]=useState<Record<string,Fixture[]>>({});
  const key=archive?'archive':'schedule',events=lists[key];
  const [period,filter]=useState('');
  const periods=[...new Set(events?.map(e=>e.start.slice(0,7)))].sort();
  const visible=events?.filter(e=>e.start.startsWith(period));
  const [error,setError]=useState(false);

  const pending=useRef<AbortController|null>(null);
  async function refresh(){
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;setError(false);
    try{const response=await fetch(archive?'/api/events?archive=1':'/api/events',{signal:controller.signal});
      if(!response.ok)throw Error();
      const rows:Fixture[]=await response.json();
      if(!controller.signal.aborted){setLists(old=>({...old,[key]:rows}));setError(false)}}
    catch{if(!controller.signal.aborted)setError(true)}
  }
  useEffect(()=>{
    void refresh();
    function onVisible(){if(!document.hidden)void refresh()}
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{pending.current?.abort();document.removeEventListener('visibilitychange',onVisible)};
  },[archive]);
  return <main className="board-lobby schedule" data-scorer-navigation="events" tabIndex={-1}>
    <section>
      <header><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
        <Link href="/home" aria-label="Home"><House/></Link>
      </header>
      <h1>Club <em>events</em></h1>
      <div className="event-view" aria-label="Event status">
        {['Live & upcoming','Completed'].map((label,i)=><button key={label} aria-pressed={archive===!!i}
          onClick={()=>{filter('');setError(false);setArchive(!!i)}}>{label}</button>)}
      </div>
      <div className="air-tabs">
        <button aria-pressed={!period} onClick={()=>filter('')}>All dates</button>
        {periods.map(m=><button key={m} aria-pressed={period===m} onClick={()=>filter(m)}>{new Date(m+'-01T12:00').toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</button>)}
      </div>
      {error?<p role="alert">Unable to load fixtures.<button onClick={refresh}>Try again</button></p>:!visible?<div role="status" aria-busy="true" aria-label="Loading fixtures" className="route-client-data">{Array.from({length:3},(_,i)=><article key={i} className="date-row" aria-hidden="true"><Bone width="64px" height={72}/><div className="route-event-copy"><Bone width="40%" height={14}/><Bone width="72%" height={25}/><Bone width="44%" height={15}/></div><Bone width="144px" height={44}/></article>)}</div>:
        !visible.length?<p>{archive?'No completed rounds for these dates.':'No fixtures scheduled for these dates.'}</p>:
        visible.map((event,i)=>{
          const date=new Date(event.start);
          return <article key={event.id||i} className="date-row">
            <time dateTime={event.start}><b>{event.start.slice(8,10)}</b>{date.toLocaleDateString('en-GB',{month:'short',year:'numeric'})}</time>
            <div><small>{event.complete?'Complete | ':event.active?'Live | ':''}{event.start.slice(11,16)} SAST</small><h2>{event.name}</h2><span>{event.format}</span></div>
            {event.id?<Link href={'/board/'+event.id+'/fixtures'}>{event.complete?'View rounds':'View fixtures'} <ArrowRight size={18}/></Link>:<strong>Scheduled</strong>}
          </article>
        })}
    </section>
  </main>
}
