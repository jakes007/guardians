'use client';

import {useEffect,useRef,useState} from 'react';
import {ArrowRight,ArrowUpRight,CalendarDays,Check,ChevronDown,Play,Radio,X} from 'lucide-react';
import Link from '@/app/page-link';
import {Bone} from '../route-skeleton';
import {useScorerNavigation} from '../scorer-keyboard';
import '../scorer-keyboard.css';
import './events.css';

type Fixture={complete:boolean;active:boolean;name:string;start:string;format:string;id:string|null;boardCount:number};
type Feed='archive'|'schedule';
const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
// Fixture times are stored as Cape Town wall time. Preserve that date even abroad.
function monthLabel(period:string){
  return period?months[Number(period.slice(5,7))-1]+' '+period.slice(0,4):'All dates';
}
function fixturePath(id:string){return '/board/'+encodeURIComponent(id)+'/fixtures'}

function DateFilter({period,options,onSelect}:{period:string;options:string[];onSelect:(month:string)=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  return <>
    <button className="events-month" aria-haspopup="dialog" onClick={()=>dialog.current?.showModal()}>
      <CalendarDays/>{monthLabel(period)}<ChevronDown/>
    </button>
    <dialog className="events-picker" ref={dialog} aria-label="Filter by month"
      onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      <div>
        <header><h2>Event dates</h2><button aria-label="Close" onClick={()=>dialog.current?.close()}><X/></button></header>
        {['',...options].map(value=><button key={value} aria-pressed={value===period}
          onClick={()=>{onSelect(value);dialog.current?.close()}}>
          {monthLabel(value)}{value===period&&<Check/>}
        </button>)}
      </div>
    </dialog>
  </>;
}

function Feature({event}:{event:Fixture}){
  const {active,name,start,format,id,boardCount}=event;
  return <>
    <div className="events-kickoff">
      <strong data-live={active}>{active?<><Radio/>Live now</>:<>Up next</>}</strong>
      <time dateTime={start}>{start.slice(8,10)} {monthLabel(start)}</time>
      <span>{start.slice(11,16)} SAST</span>
    </div>
    <h2>{name}</h2>
    <p>{format}{boardCount>0&&<>{format&&'  |  '}{boardCount} {boardCount===1?'board':'boards'}</>}</p>
    <div className="events-actions">
      {id?<Link href={fixturePath(id)} prefetch={false}>View fixtures <ArrowRight/></Link>:<span>Scheduled</span>}
      {active&&id&&boardCount>0&&<Link href={'/watch?event='+encodeURIComponent(id)} prefetch={false}>
        <Play fill="currentColor"/>Watch live
      </Link>}
    </div>
  </>;
}

function EventRow({event}:{event:Fixture}){
  const {name,start,format,active,complete,id}=event;
  const action=complete?'View rounds':'View fixtures';
  return <article className="events-row">
    <time dateTime={start} aria-label={start.slice(8,10)+' '+monthLabel(start)}>
      <b>{start.slice(8,10)}</b>{months[Number(start.slice(5,7))-1]}
    </time>
    <div>
      <h2>{name}</h2>
      <p>{active&&<strong>Live | </strong>}{start.slice(11,16)} SAST{format&&'  |  '+format}</p>
    </div>
    {id?<Link prefetch={false} href={fixturePath(id)} aria-label={action+' for '+name}>
      <span>{action}</span><ArrowUpRight/>
    </Link>:<span>Scheduled</span>}
  </article>
}

export default function Events(){
  useScorerNavigation('[data-scorer-navigation=events]');
  const [feed,setFeed]=useState<Feed>('schedule');
  const [lists,setLists]=useState<Partial<Record<Feed,Fixture[]>>>({});
  const [period,filter]=useState('');
  const [error,setError]=useState(false);
  const [attempt,retry]=useState(0);
  const events=lists[feed];
  // The schedule is already ordered live first, then by start time.
  const featured=lists.schedule?.[0];
  const programme=feed==='schedule'?events?.slice(1):events;
  const periods=[...new Set(programme?.map(e=>e.start.slice(0,7)))];
  const current=periods.includes(period)?period:'';
  const rows=programme?.filter(e=>e.start.startsWith(current));

  useEffect(()=>{
    let pending:AbortController|undefined;
    async function refresh(){
      pending?.abort();
      const request=new AbortController();
      pending=request;
      setError(false);
      try{
        const response=await fetch(feed==='archive'?'/api/events?archive=1':'/api/events',{
          signal:AbortSignal.any([request.signal,AbortSignal.timeout(12000)])
        });
        if(!response.ok)throw Error();
        const data:Fixture[]=await response.json();
        if(!request.signal.aborted)setLists(old=>({...old,[feed]:data}));
      }catch{if(!request.signal.aborted)setError(true)}
    }
    void refresh();
    function onVisible(){if(!document.hidden)void refresh()}
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{pending?.abort();document.removeEventListener('visibilitychange',onVisible)};
  },[feed,attempt]);

  const loading=!events&&!error;
  return <main className="club-events" data-scorer-navigation="events" tabIndex={-1}>
    <header className="events-mast">
      <Link href="/home" aria-label="Guardians Dart Club home"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/></Link>
      <nav aria-label="Public pages">
        <Link href="/home">Home</Link>
        <Link href="/board" aria-current="page">Events</Link>
        <Link href="/results">Results</Link>
        <Link href="/rankings">Rankings</Link>
      </nav>
    </header>
    <section className="events-banner">
      <img src="/brand/events-trophy-1536.webp" srcSet="/brand/events-trophy-960.webp 960w, /brand/events-trophy-1536.webp 1536w"
        sizes="100vw" fetchPriority="high" alt=""/>
      <div className="events-feature">
        <h1>Club <em>Events</em></h1>
        {featured?<Feature event={featured}/>:loading&&feed==='schedule'?
          <div className="events-placeholder" aria-busy="true"><Bone width="75%"/><Bone height={48}/><Bone width="48%" height={40}/></div>:null}
      </div>
    </section>
    <section className="events-programme" aria-label="Event listings">
      <div className="events-controls">
        {(['schedule','archive'] as const).map(value=><button key={value} aria-pressed={feed===value}
          onClick={()=>{if(feed!==value){filter('');setError(false);setFeed(value)}}}>
          {value==='schedule'?'Upcoming':'Completed'}
        </button>)}
        <DateFilter period={current} options={periods} onSelect={filter}/>
      </div>
      {error&&<div className="events-message" role="alert">Unable to load fixtures.<button onClick={()=>retry(n=>n+1)}>Try again</button></div>}
      {loading?<div role="status" aria-busy="true" aria-label="Loading fixtures">
        {[0,1,2].map(i=><div key={i} className="events-row"><Bone width="70%" height={48}/><Bone width="70%" height={28}/><Bone width="12vw"/></div>)}
      </div>:!error&&!rows?.length?<p className="events-message" role="status">
        {feed==='archive'?'No completed rounds for these dates.':featured&&featured.start.startsWith(current)?'No further fixtures scheduled.':'No fixtures scheduled for these dates.'}
      </p>:rows?.map(event=><EventRow key={event.id||event.start+event.name} event={event}/>)}
    </section>
  </main>;
}
