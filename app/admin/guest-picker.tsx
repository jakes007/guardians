'use client';
import {useEffect,useRef,useState} from 'react';
import {Check,Plus,Search,X} from 'lucide-react';
import {guestNameKey,parseGuestNames} from '@/lib/event-guests';
import type {Names} from '@/lib/fixtures';
import {guestRoster} from './control-actions';
import {DialogSkeleton} from '../modal-skeleton';
import './guest-picker.css';

type Guest={id:string;name:string};
export function useGuestRoster(enabled:boolean){
  const [rows,setRows]=useState<Guest[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const fetched=useRef(0),pending=useRef(false);
  async function refresh(force=false){
    if(pending.current||!force&&Date.now()-fetched.current<60000)return;
    pending.current=true;setLoading(true);setError('');
    try{setRows(await guestRoster());fetched.current=Date.now()}
    catch{setError('Could not load the guest register. Retry to continue.')}
    finally{pending.current=false;setLoading(false)}
  }
  useEffect(()=>{if(enabled)void refresh()},[enabled]);
  return {rows,loading,error,retry:()=>void refresh(true)};
}
export function GuestPicker({roster,selected,change,text,setText,limit,blockedNames=[],saveContext='fixture'}:{roster:ReturnType<typeof useGuestRoster>;selected:Names;change:(next:Names)=>void;text:string;setText:(v:string)=>void;limit:number;blockedNames?:string[];saveContext?:'fixture'|'roster'}){
  const [query,setQuery]=useState(''),[notice,say]=useState('');
  const search=useRef<HTMLInputElement>(null);
  const count=Object.keys(selected).length,remaining=Math.max(0,limit-count);
  const blocked=new Set(blockedNames.map(guestNameKey));
  const known=new Map(roster.rows.map(p=>[p.id,p.name]));
  const list=Object.entries({...Object.fromEntries(known),...selected}).filter(([,name])=>guestNameKey(name).includes(guestNameKey(query)))
    .sort(([a,an],[b,bn])=>Number(!!selected[b])-Number(!!selected[a])||an.localeCompare(bn,undefined,{sensitivity:'base'}));
  function toggle(id:string,name:string){
    say('');
    if(selected[id]){const next={...selected};delete next[id];change(next)}
    else if(remaining>0&&!blocked.has(guestNameKey(name))&&!Object.values(selected).some(v=>guestNameKey(v)===guestNameKey(name)))change({...selected,[id]:name});
  }
  function add(){
    say('');
    const parsed=parseGuestNames(text,[...Object.values(selected),...blockedNames],remaining);
    if(parsed.error){say(parsed.error);return}
    const next={...selected};
    for(const name of parsed.names){
      const matches=roster.rows.filter(row=>guestNameKey(row.name)===guestNameKey(name));
      if(matches.length>1){say('More than one saved guest has the name '+name+'. Select the correct guest from the register.');return}
      const id=matches[0]?.id||'guest-'+crypto.randomUUID();
      next[id]=matches[0]?.name||name;
    }
    change(next);setText('');setQuery('');say(parsed.names.length+' guest'+(parsed.names.length===1?'':'s')+' selected.');
  }
  return <div className="guest-picker">
    <label>Guest names | one full name per line<textarea value={text} onChange={e=>{setText(e.target.value);say('')}} placeholder={'Jane De Vos\nJohn Van Wyk'} rows={4} maxLength={64*82}/></label>
    <button type="button" disabled={roster.loading||!!roster.error||!text.trim()||remaining===0} onClick={add}><Plus/>Add guests</button>
    {notice&&<p role={notice.endsWith('selected.')?'status':'alert'}>{notice}</p>}
    <p className="guest-note">Guests stay separate from registered players and club rankings. New guests are saved to the guest register when the {saveContext==='roster'?'roster':'fixture'} is saved.</p>
    <div className="guest-search"><label><Search aria-hidden="true"/><input aria-label="Search guest register" ref={search} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search guest register"/></label>{query&&<button type="button" aria-label="Clear guest search" onClick={()=>{setQuery('');search.current?.focus()}}><X/></button>}</div>
    {roster.loading?<DialogSkeleton label="Loading guest register" rows={4}/>:roster.error?<div role="alert"><p>{roster.error}</p><button type="button" onClick={roster.retry}>Retry</button></div>:<div className="guest-list">
      {list.length?list.map(([id,name])=><div className="guest-list-row" key={id}><button type="button" aria-pressed={!!selected[id]} disabled={!selected[id]&&(remaining===0||blocked.has(guestNameKey(name))||Object.values(selected).some(v=>guestNameKey(v)===guestNameKey(name)))} onClick={()=>toggle(id,name)}>{selected[id]?<Check/>:<Plus/>}<span>{name}</span></button>{known.has(id)&&<a href={'/admin/players?action=register&guest='+encodeURIComponent(id)} target="_blank" rel="noopener noreferrer" aria-label={'Register '+name+' as a club player'} title={'Register '+name+' as a club player'}>Register</a>}</div>):<p>{query?'No matching guests.':'No guests saved yet. Add names above.'}</p>}
    </div>}
  </div>
}
