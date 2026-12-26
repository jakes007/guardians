'use client';
import Link from '@/app/page-link';
import {useEffect,useRef,useState} from 'react';
import {fixturePage,type FixtureCursor,type FixturePage} from './list-data';
import {ArrowRight,ChevronLeft,ChevronRight,Plus,Search,X} from 'lucide-react';

const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
const pageSize=12;
function dateLabel(start:string){
  const date=new Date(start.slice(0,10)+'T00:00:00Z');
  return Number.isFinite(+date)?dateFormat.format(date):start;
}
export default function FixtureList({initial}:{initial:FixturePage}){
  const [query,search]=useState(''),[status,filter]=useState('All'),[trail,go]=useState<(FixtureCursor|null)[]>([null]),[data,setData]=useState(initial),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const key=useRef(JSON.stringify(['All','',null])),request=useRef(0),cursor=trail.at(-1)??null,page=trail.length-1;
  async function refresh(){const token=++request.current;setLoading(true);setError('');try{const value=await fixturePage(status,query,cursor);if(token===request.current)setData(value)}catch{if(token===request.current)setError('Could not load fixtures. Try again.')}finally{if(token===request.current)setLoading(false)}}
  useEffect(()=>{const value=JSON.stringify([status,query,cursor]);if(key.current===value)return;key.current=value;++request.current;setLoading(true);const timer=setTimeout(()=>void refresh(),query?350:0);return ()=>{clearTimeout(timer);++request.current}},[status,query,cursor]);
  const statuses=['All','Live','Draft','Round complete'];
  const matches=data.rows;
  const top=()=>document.querySelector('.fixture-list')?.scrollIntoView({block:'start'});
  const pages=Math.ceil(data.total/pageSize);
  return <section className="fixture-list">
    <div className="line"><h1>Fixtures</h1><Link href="/admin" className="orange new-link"><Plus/>Create fixtures</Link></div>
    <div className="glass library">
      <div className="library-controls">
        <label><Search/><input aria-label="Search fixtures" placeholder="Search by name, date or format" value={query} maxLength={240} onChange={e=>{search(e.target.value);go([null])}}/>
          {query&&<button aria-label="Clear search" onClick={()=>{search('');go([null])}}><X/></button>}</label>
        {statuses.length>1&&<div role="group" aria-label="Fixture status">{statuses.map(s=><button key={s} aria-pressed={status===s} onClick={()=>{filter(s);go([null])}}>{s}</button>)}</div>}
      </div>
      {loading&&<p role="status">Loading fixtures…</p>}{error&&<p role="alert">{error} <button onClick={()=>void refresh()}>Retry</button></p>}
      {matches.length?<><div className="fixture-row captions"><span>Fixture</span><span>Start</span><span>Status</span></div>
        {matches.map(e=>
          <Link key={e.id} className="fixture-row" href={'/admin/fixtures/'+e.id} prefetch={false}>
            <div><strong>{e.name}</strong><small>{e.participantType&&e.participantType!=='Singles'?e.participantType+' | ':''}{e.format}</small></div>
            <time dateTime={e.start}>{dateLabel(e.start)}<small>{e.start.slice(11,16)}</small></time>
            <span data-status={e.status}>{e.status}</span><ArrowRight/>
          </Link>)}</>:<p className="empty">{status!=='All'||query?'No matching fixtures':'No fixtures yet'}</p>}
      {(page>0||data.next)&&<nav aria-label="Fixture pages"><button disabled={loading||!page} aria-label="Previous page" onClick={()=>{go(v=>v.slice(0,-1));top()}}><ChevronLeft/></button>
        <span>{page+1} of {Math.max(pages,page+1)}</span><button disabled={loading||!data.next} aria-label="Next page" onClick={()=>{if(data.next)go(v=>[...v,data.next]);top()}}><ChevronRight/></button></nav>}
    </div>
  </section>
}
