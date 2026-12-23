'use client';
import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Check,ChevronLeft,ChevronRight,Pencil,Plus,RefreshCw,Search,Shield,X} from 'lucide-react';
import {fixtureRoster} from '../control-actions';
import {GuestPicker,useGuestRoster} from '../guest-picker';
import {DialogSkeleton} from '../../modal-skeleton';
import {isGuestMember,rosterSearchKey,rosterPageSize,type RosterDraft,type RosterKind,type RosterMember,type RosterPage,type TeamRoster} from '@/lib/team-rosters';
import {readTeams,saveTeam} from './actions';

type Registered=Awaited<ReturnType<typeof fixtureRoster>>['players'];
type Tab='lineup'|'registered'|'guests';
type EditorProps={roster:TeamRoster|null;players:Registered;playerLoading:boolean;playerError:boolean;loadPlayers:()=>void;guestList:ReturnType<typeof useGuestRoster>;setGuestEnabled:(value:boolean)=>void;close:()=>void;saved:(roster:TeamRoster,previous:TeamRoster|null,changed:boolean)=>void};

function RosterEditor({roster,players,playerLoading,playerError,loadPlayers,guestList,setGuestEnabled,close,saved}:EditorProps){
  const dialog=useRef<HTMLDialogElement>(null),scroll=useRef<HTMLDivElement>(null),queryField=useRef<HTMLInputElement>(null);
  const [id]=useState(()=>roster?.id||'team-'+crypto.randomUUID());
  const [name,setName]=useState(roster?.name||''),[kind,setKind]=useState<RosterKind>(roster?.kind||'Doubles');
  const [lineup,setLineup]=useState<RosterMember[]>(()=>roster?.members.map(m=>({...m}))||[]);
  const [tab,setTab]=useState<Tab>(roster?'lineup':'registered'),[text,setText]=useState(''),[query,setQuery]=useState('');
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[discard,setDiscard]=useState(false);
  const max=kind==='Doubles'?2:64,min=kind==='Doubles'?2:3;
  const dirty=name!==(roster?.name||'')||kind!==(roster?.kind||'Doubles')||!!text.trim()||
    lineup.map(m=>m.id).join('|')!==(roster?.members.map(m=>m.id).join('|')||'');
  const guests=Object.fromEntries(lineup.filter(m=>isGuestMember(m.id)).map(m=>[m.id,m.name]));
  const registered=lineup.filter(m=>!isGuestMember(m.id));
  const chosen=new Set(lineup.map(m=>m.id));
  useEffect(()=>{dialog.current?.showModal();return()=>dialog.current?.close()},[]);
  useEffect(()=>{
    if(tab==='registered')loadPlayers();
    setGuestEnabled(tab==='guests');
    scroll.current?.scrollTo(0,0);
    return()=>setGuestEnabled(false);
  },[tab]);
  function requestClose(){if(busy)return;if(dirty)setDiscard(true);else close()}
  function move(index:number,step:number){
    const next=lineup.slice(),target=index+step;if(target<0||target>=next.length)return;
    [next[index],next[target]]=[next[target],next[index]];setLineup(next);setError('');
  }
  function changeGuests(next:Record<string,string>){
    setLineup(old=>[...old.filter(m=>!isGuestMember(m.id)||Object.hasOwn(next,m.id)),...Object.entries(next).filter(([key])=>!old.some(m=>m.id===key)).map(([id,name])=>({id,name}))]);setError('');
  }
  function addPlayer(p:Registered[number]){
    if(chosen.has(p.id)){setLineup(old=>old.filter(m=>m.id!==p.id));return}
    if(lineup.length<max)setLineup(old=>[...old,{id:p.id,name:p.firstName+' '+p.surname}]);
    setError('');
  }
  async function save(){
    if(!name.trim()||lineup.length<min||lineup.length>max||text.trim())return setError('Enter a roster name and choose '+(kind==='Doubles'?'exactly two':'3 to 64')+' players. Add or clear any typed guest names.');
    const draft:RosterDraft={id,name,kind,memberIds:lineup.map(m=>m.id),guests,revision:roster?.revision||0};
    setBusy(true);setError('');
    try{
      const result=await saveTeam(draft);
      if(result.ok)saved(result.roster,roster,result.changed);
      else setError(result.error);
    }catch{setError('Unable to save the roster. Try again.')}
    finally{setBusy(false)}
  }
  const rows=players.filter(p=>(p.firstName+' '+p.surname).toLocaleLowerCase('en-ZA').includes(query.trim().toLocaleLowerCase('en-ZA')));
  return <dialog ref={dialog} className="team-editor data-loading-modal" aria-label={roster?'Edit roster':'Create roster'} onCancel={e=>{e.preventDefault();requestClose()}} onClick={e=>{if(e.target===dialog.current)requestClose()}}>
    <div className="team-editor-shell">
      <div className="line team-editor-heading"><h2>{roster?'Edit roster':'Create roster'}</h2><button aria-label="Close" disabled={busy} onClick={requestClose}><X/></button></div>
      <div className="team-editor-scroll" ref={scroll}>
        <label className="team-name">Roster name<input value={name} maxLength={80} placeholder="e.g. Guardians A" onChange={e=>{setName(e.target.value);setError('')}} disabled={busy}/></label>
        <div className="team-kind" role="group" aria-label="Participant type">{(['Doubles','Teams'] as const).map(k=><button key={k} aria-pressed={kind===k} disabled={busy||!!roster} onClick={()=>{setKind(k);setError('')}}>{k}</button>)}</div>
        <div className="team-count" role="status"><strong>{lineup.length} selected</strong><span>{kind==='Doubles'?'Exactly 2 players':'3 to 64 players'}</span></div>
        <div className="team-member-tabs" role="group" aria-label="Roster members">{([['lineup','Lineup'],['registered','Registered'],['guests','Guests']] as const).map(([k,v])=><button key={k} aria-pressed={tab===k} disabled={busy} onClick={()=>setTab(k)}>{v}</button>)}</div>
        {tab==='lineup'&&<div className="team-lineup">
          {!lineup.length?<p>Choose registered players or guests to build the lineup.</p>:lineup.map((member,i)=><div className="team-lineup-row" key={member.id}>
            <span className="lineup-position numeric-data">{i+1}</span><div><strong>{member.name}</strong><small>{isGuestMember(member.id)?'Guest':'Registered'}</small></div>
            <button aria-label={'Move '+member.name+' up'} disabled={busy||i===0} onClick={()=>move(i,-1)}><ArrowUp/></button><button aria-label={'Move '+member.name+' down'} disabled={busy||i===lineup.length-1} onClick={()=>move(i,1)}><ArrowDown/></button><button aria-label={'Remove '+member.name} disabled={busy} onClick={()=>setLineup(old=>old.filter(m=>m.id!==member.id))}><X/></button>
          </div>)}
        </div>}
        {tab==='registered'&&<div className="team-registered">
          <div className="team-search"><Search aria-hidden="true"/><input aria-label="Search registered players" ref={queryField} placeholder="Search registered players" value={query} onChange={e=>setQuery(e.target.value)}/>{query&&<button aria-label="Clear player search" onClick={()=>{setQuery('');queryField.current?.focus()}}><X/></button>}</div>
          {playerLoading?<DialogSkeleton label="Loading registered players" rows={7}/>:playerError?<div role="alert"><p>Could not load registered players.</p><button onClick={loadPlayers}>Retry</button></div>:rows.length?rows.map(p=><button key={p.id} aria-pressed={chosen.has(p.id)} disabled={busy||!chosen.has(p.id)&&lineup.length>=max} onClick={()=>addPlayer(p)}>{chosen.has(p.id)?<Check/>:<Plus/>}<span>{p.firstName} {p.surname}</span></button>):<p>{query?'No matching players.':'No registered players yet.'}</p>}
        </div>}
        {tab==='guests'&&<fieldset disabled={busy} className="team-guests"><GuestPicker roster={guestList} selected={guests} change={changeGuests} text={text} setText={setText} limit={Math.max(0,max-registered.length)} blockedNames={registered.map(m=>m.name)} saveContext="roster"/></fieldset>}
      </div>
      <div className="team-editor-footer">
        {error&&<p role="alert">{error}</p>}
        {!error&&!!text.trim()&&<p role="status">Add or clear typed guest names before saving.</p>}
        {discard?<><p>Discard unsaved roster changes?</p><div><button onClick={()=>setDiscard(false)}>Keep editing</button><button onClick={close}>Discard changes</button></div></>:<div><button disabled={busy} onClick={requestClose}>Cancel</button><button className="orange" disabled={busy||!name.trim()||lineup.length<min||lineup.length>max||!!text.trim()} onClick={save}>{busy?'Saving…':'Save roster'}</button></div>}
      </div>
    </div>
  </dialog>;
}

export default function TeamRegister({initial}:{initial:RosterPage|null}){
  const [query,setQuery]=useState(''),[cursors,setCursors]=useState<(string|null)[]>([null]),[page,setPage]=useState(initial),[loading,setLoading]=useState(false),[failed,setFailed]=useState(!initial),[version,setVersion]=useState(0),[message,setMessage]=useState('');
  const cache=useRef(new Map<string,RosterPage>(initial?[[JSON.stringify(['',null]),initial]]:[])),latest=useRef(0),search=useRef<HTMLInputElement>(null);
  const cursor=cursors.at(-1)??null,searchKey=rosterSearchKey(query),cacheKey=JSON.stringify([searchKey,cursor]);
  const [editor,setEditor]=useState<TeamRoster|null|undefined>(undefined),[guestEnabled,setGuestEnabled]=useState(false);
  const guestList=useGuestRoster(guestEnabled);
  const [players,setPlayers]=useState<Registered>([]),[playerLoading,setPlayerLoading]=useState(false),[playerError,setPlayerError]=useState(false);
  const playerRead=useRef(0),playerPending=useRef(false);
  async function loadPlayers(){
    if(playerPending.current||Date.now()-playerRead.current<60000)return;
    playerPending.current=true;setPlayerLoading(true);setPlayerError(false);
    try{setPlayers((await fixtureRoster()).players);playerRead.current=Date.now()}
    catch{setPlayerError(true)}
    finally{setPlayerLoading(false);playerPending.current=false}
  }
  useEffect(()=>{
    const request=++latest.current,existing=cache.current.get(cacheKey);
    if(existing){setPage(existing);setLoading(false);setFailed(false);return}
    setLoading(true);setFailed(false);
    const timer=setTimeout(async()=>{
      try{const next=await readTeams(query,cursor);if(request===latest.current){if(cache.current.size>=24)cache.current.delete(cache.current.keys().next().value!);cache.current.set(cacheKey,next);setPage(next);setFailed(false)}}
      catch{if(request===latest.current)setFailed(true)}
      finally{if(request===latest.current)setLoading(false)}
    },searchKey?300:0);
    return()=>{clearTimeout(timer);latest.current++};
  },[cacheKey,version]);
  function searchFor(value:string){if(rosterSearchKey(value)!==searchKey)setCursors([null]);setQuery(value)}
  function reload(){latest.current++;cache.current.clear();setVersion(v=>v+1)}
  function saved(roster:TeamRoster,previous:TeamRoster|null,changed:boolean){
    setEditor(undefined);setGuestEnabled(false);setMessage(roster.name+(changed?' saved.':' is already up to date.'));
    if(previous&&previous.sortKey===roster.sortKey){
      for(const [key,p] of cache.current)cache.current.set(key,{...p,rows:p.rows.map(r=>r.id===roster.id?roster:r)});
      setPage(old=>old?{...old,rows:old.rows.map(r=>r.id===roster.id?roster:r)}:old);
    }else{setCursors([null]);setQuery('');reload()}
  }
  return <section className="team-register">
    <div className="line team-register-heading"><h1>Team register</h1><button className="orange" onClick={()=>setEditor(null)}><Plus/>Create roster</button></div>
    {message&&<p role="status" className="team-register-message">{message}</p>}
    <div className="glass team-library">
      <div className="team-library-toolbar"><div className="team-search"><Search aria-hidden="true"/><input ref={search} aria-label="Search roster name" placeholder="Search by start of roster name" value={query} maxLength={80} onChange={e=>searchFor(e.target.value)}/>{query&&<button aria-label="Clear roster search" onClick={()=>{searchFor('');search.current?.focus()}}><X/></button>}</div><button aria-label="Refresh team register" title="Refresh team register" disabled={loading} onClick={()=>{setCursors([null]);reload()}}><RefreshCw/></button></div>
      {loading?<DialogSkeleton label="Loading rosters" rows={6}/>:failed?<div role="alert" className="team-empty"><p>Unable to load the team register.</p><button onClick={reload}>Retry</button></div>:!page?.rows.length?<div className="team-empty"><Shield/><h2>{query?'No matching rosters':'No rosters yet'}</h2>{!query&&<button onClick={()=>setEditor(null)}><Plus/>Create roster</button>}</div>:<>
        <div className="team-list">{page.rows.map(r=><article className="team-row" key={r.id}>
          <div><h2>{r.name}</h2><small>{r.kind} | {r.members.length} players</small><p>{r.members.slice(0,6).map(m=>m.name).join(' | ')}{r.members.length>6?' + '+(r.members.length-6)+' more':''}</p></div>
          <button aria-label={'Edit '+r.name} onClick={()=>setEditor(r)}><Pencil/>Edit</button>
        </article>)}</div>
        <div className="team-paging" aria-label="Roster pages"><button disabled={cursors.length===1} aria-label="Previous rosters" onClick={()=>setCursors(c=>c.slice(0,-1))}><ChevronLeft/></button><span>{(cursors.length-1)*rosterPageSize+1}–{(cursors.length-1)*rosterPageSize+page.rows.length}</span><button aria-label="Next rosters" disabled={!page.next} onClick={()=>setCursors(c=>[...c,page.next])}><ChevronRight/></button></div>
      </>}
    </div>
    {editor!==undefined&&<RosterEditor roster={editor} players={players} playerLoading={playerLoading} playerError={playerError} loadPlayers={loadPlayers} guestList={guestList} setGuestEnabled={setGuestEnabled} close={()=>{setEditor(undefined);setGuestEnabled(false)}} saved={saved}/>}
  </section>;
}
