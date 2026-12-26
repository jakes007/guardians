'use client';
import {useEffect,useRef,useState} from 'react';
import {Check,Plus,Search,X} from 'lucide-react';
import {guestNameKey,parseGuestNames} from '@/lib/event-guests';
import type {Names} from '@/lib/fixtures';
import {guestRosterPage,findGuests} from './control-actions';
import type {GuestCursor} from '@/lib/guest-registry';
import {DialogSkeleton} from '../modal-skeleton';
import './guest-picker.css';

type Guest={id:string;name:string};
export function useGuestRoster(enabled:boolean){
  const [rows,setRows]=useState<Guest[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [query,setQuery]=useState(''),[trail,setTrail]=useState<(GuestCursor|null)[]>([null]),[next,setNext]=useState<GuestCursor|null>(null);
  const request=useRef(0),known=useRef(new Map<string,string>()),cursor=trail.at(-1)??null;
  async function refresh(){
    const token=++request.current;setLoading(true);setError('');
    try{const result=await guestRosterPage(query,cursor);if(token!==request.current)return;setRows(result.rows);setNext(result.next);for(const row of result.rows)known.current.set(row.id,row.name)}
    catch{if(token===request.current)setError('Could not load the guest register. Retry to continue.')}
    finally{if(token===request.current)setLoading(false)}
  }
  useEffect(()=>{if(!enabled)return;setLoading(true);const timer=setTimeout(()=>void refresh(),query?300:0);return ()=>{++request.current;clearTimeout(timer)}},[enabled,query,cursor]);
  return {rows,known:known.current,loading,error,query,setQuery:(v:string)=>{setTrail([null]);setQuery(v)},page:trail.length,next,previous:()=>setTrail(v=>v.length>1?v.slice(0,-1):v),advance:()=>{if(next)setTrail(v=>[...v,next])},retry:()=>void refresh()};
}
export function GuestPicker({roster,selected,change,text,setText,limit,blockedNames=[],saveContext='fixture'}:{roster:ReturnType<typeof useGuestRoster>;selected:Names;change:(next:Names)=>void;text:string;setText:(v:string)=>void;limit:number;blockedNames?:string[];saveContext?:'fixture'|'roster'}){
  const {query,setQuery}=roster,[notice,say]=useState(''),[adding,setAdding]=useState(false);
  const search=useRef<HTMLInputElement>(null);
  const count=Object.keys(selected).length,remaining=Math.max(0,limit-count);
  const blocked=new Set(blockedNames.map(guestNameKey));
  const known=roster.known;
  const list=Object.entries({...Object.fromEntries(roster.rows.map(p=>[p.id,p.name])),...selected}).filter(([,name])=>guestNameKey(name).includes(guestNameKey(query)))
    .sort(([a,an],[b,bn])=>Number(!!selected[b])-Number(!!selected[a])||an.localeCompare(bn,undefined,{sensitivity:'base'}));
  function toggle(id:string,name:string){
    say('');
    if(selected[id]){const next={...selected};delete next[id];change(next)}
    else if(remaining>0&&!blocked.has(guestNameKey(name))&&!Object.values(selected).some(v=>guestNameKey(v)===guestNameKey(name)))change({...selected,[id]:name});
  }
  async function add(){
    say('');
    const parsed=parseGuestNames(text,[...Object.values(selected),...blockedNames],remaining);
    if(parsed.error){say(parsed.error);return}
    setAdding(true);
    try{
    const exact=await findGuests(parsed.names),next={...selected};
    for(const row of exact)known.set(row.id,row.name);
    for(const name of parsed.names){
      const matches=exact.filter(row=>guestNameKey(row.name)===guestNameKey(name));
      if(matches.length>1){say('More than one saved guest has the name '+name+'. Select the correct guest from the register.');return}
      const id=matches[0]?.id||'guest-'+crypto.randomUUID();
      next[id]=matches[0]?.name||name;
    }
    change(next);setText('');setQuery('');say(parsed.names.length+' guest'+(parsed.names.length===1?'':'s')+' selected.');
    }catch{say('Could not check saved guests. Try again.')}finally{setAdding(false)}
  }
  return <div className="guest-picker">
    <label>Guest names | one full name per line<textarea disabled={adding} value={text} onChange={e=>{setText(e.target.value);say('')}} placeholder={'Jane De Vos\nJohn Van Wyk'} rows={4} maxLength={64*82}/></label>
    <button type="button" disabled={adding||roster.loading||!!roster.error||!text.trim()||remaining===0} onClick={add}><Plus/>{adding?'Checking guests…':'Add guests'}</button>
    {notice&&<p role={notice.endsWith('selected.')?'status':'alert'}>{notice}</p>}
    <p className="guest-note">Guests stay separate from registered players and club rankings. New guests are saved to the guest register when the {saveContext==='roster'?'roster':'fixture'} is saved.</p>
    <div className="guest-search"><label><Search aria-hidden="true"/><input aria-label="Search guest register" ref={search} value={query} maxLength={82} disabled={adding} onChange={e=>setQuery(e.target.value)} placeholder="Search guest register"/></label>{query&&<button type="button" aria-label="Clear guest search" onClick={()=>{setQuery('');search.current?.focus()}}><X/></button>}</div>
    {roster.loading?<DialogSkeleton label="Loading guest register" rows={4}/>:roster.error?<div role="alert"><p>{roster.error}</p><button type="button" onClick={roster.retry}>Retry</button></div>:<div className="guest-list">
      {list.length?list.map(([id,name])=><div className="guest-list-row" key={id}><button type="button" aria-pressed={!!selected[id]} disabled={adding||!selected[id]&&(remaining===0||blocked.has(guestNameKey(name))||Object.values(selected).some(v=>guestNameKey(v)===guestNameKey(name)))} onClick={()=>toggle(id,name)}>{selected[id]?<Check/>:<Plus/>}<span>{name}</span></button>{known.has(id)&&<a href={'/admin/players?action=register&guest='+encodeURIComponent(id)} target="_blank" rel="noopener noreferrer" aria-label={'Register '+name+' as a club player'} title={'Register '+name+' as a club player'}>Register</a>}</div>):<p>{query?'No matching guests.':'No guests saved yet. Add names above.'}</p>}
    </div>}
    {(roster.page>1||roster.next)&&<div className="guest-pages" aria-label="Guest register pages"><button type="button" disabled={adding||roster.loading||roster.page===1} onClick={roster.previous}>Previous</button><span>Page {roster.page}</span><button type="button" disabled={adding||roster.loading||!roster.next} onClick={roster.advance}>Next</button></div>}
  </div>
}
