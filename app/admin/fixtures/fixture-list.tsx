'use client';
import {publishFixture} from './actions';
import {changeDoublesSchedule} from '../team-fixture-actions';
import Link from '@/app/page-link';
import {useState} from 'react';
import {ArrowRight,ChevronLeft,ChevronRight,Plus,Search,X} from 'lucide-react';

type EventRow={published:boolean;id:string;name:string;start:string;status:string;format:string;participantType?:string;revision?:number};
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
const pageSize=12;
function dateLabel(start:string){
  const date=new Date(start.slice(0,10)+'T00:00:00Z');
  return Number.isFinite(+date)?dateFormat.format(date):start;
}
export default function FixtureList({events}:{events:EventRow[]}){
  const [query,search]=useState(''),[status,filter]=useState('All'),[page,go]=useState(0);
  const statuses=['All',...new Set(events.map(e=>e.status))];
  const matches=events.filter(e=>(status==='All'||e.status===status)&&
    [e.name,e.start,dateLabel(e.start),e.format,e.participantType].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const top=()=>document.querySelector('.fixture-list')?.scrollIntoView({block:'start'});
  const pages=Math.ceil(matches.length/pageSize);
  return <section className="fixture-list">
    <div className="line"><h1>Fixtures</h1><Link href="/admin" className="orange new-link"><Plus/>Create fixtures</Link></div>
    <div className="glass library">
      <div className="library-controls">
        <label><Search/><input aria-label="Search fixtures" placeholder="Search by name, date or format" value={query} onChange={e=>{search(e.target.value);go(0)}}/>
          {query&&<button aria-label="Clear search" onClick={()=>{search('');go(0)}}><X/></button>}</label>
        {statuses.length>1&&<div role="group" aria-label="Fixture status">{statuses.map(s=><button key={s} aria-pressed={status===s} onClick={()=>{filter(s);go(0)}}>{s}</button>)}</div>}
      </div>
      {matches.length?<><div className="fixture-row captions"><span>Fixture</span><span>Start</span><span>Status</span></div>
        {matches.slice(page*pageSize,(page+1)*pageSize).map(e=>
          <div key={e.id}><Link className="fixture-row" href={'/admin/fixtures/'+e.id} prefetch={false}>
            <div><strong>{e.name}</strong><small>{e.participantType&&e.participantType!=='Singles'?e.participantType+' | ':''}{e.format}</small></div>
            <time dateTime={e.start}>{dateLabel(e.start)}<small>{e.start.slice(11,16)}</small></time>
            <span data-status={e.status}>{e.status}</span><ArrowRight/>
          </Link>{e.status==='Draft'&&(!e.participantType||e.participantType==='Singles'||e.participantType==='Doubles'?<Publication event={e}/>:<div className="publication"><span>Scoring not available yet | draft only</span></div>)}</div>)}</>:<p className="empty">{events.length?'No matching fixtures':'No fixtures yet'}</p>}
      {pages>1&&<nav aria-label="Fixture pages"><button disabled={!page} aria-label="Previous page" onClick={()=>{go(page-1);top()}}><ChevronLeft/></button>
        <span>{page+1} of {pages}</span><button disabled={page+1>=pages} aria-label="Next page" onClick={()=>{go(page+1);top()}}><ChevronRight/></button></nav>}
    </div>
  </section>
}

function Publication({event}:{event:EventRow}){
  const [published,set]=useState(event.published),[revision,setRevision]=useState(event.revision||0),[busy,wait]=useState(false),[error,fail]=useState(false);
  return <div className="publication"><button disabled={busy} onClick={async()=>{
    wait(true);fail(false);
    try{
      if(event.participantType==='Doubles'){
        const result=await changeDoublesSchedule(event.id,revision,published?'unpublish':'publish');
        if(result.ok){set(!!result.draft.published);setRevision(result.draft.revision)}else fail(true);
      }else if(await publishFixture(event.id,!published))set(!published);else fail(true);
    }
    catch{fail(true)}finally{wait(false)}
  }}>{busy?'Updating…':published?'Remove from public schedule':'Publish to public schedule'}</button>
  {error&&<span role="alert">Refresh to check publication.</span>}</div>
}
