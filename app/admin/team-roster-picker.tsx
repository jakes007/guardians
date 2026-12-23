'use client';
import {useEffect,useRef,useState,type RefObject} from 'react';
import {Check,ChevronLeft,ChevronRight,Pencil,Plus,RefreshCw,Search,Users,X} from 'lucide-react';
import {RosterEditor,useRosterEditorData} from './teams/roster-editor';
import {readTeams} from './teams/actions';
import {rosterSearchKey,snapshotTeamLineup,type RosterKind,type RosterPage,type TeamRoster} from '@/lib/team-rosters';
import {lineupIssue,type TeamLineup} from '@/lib/team-fixtures';
import {DialogSkeleton} from '../modal-skeleton';
import './team-roster-picker.css';

export type TeamPickerCache=Map<string,{page:RosterPage;until:number}>;
export default function TeamRosterPicker({kind,initial,cache,close,done}:{kind:RosterKind;initial:TeamLineup[];cache:RefObject<TeamPickerCache>;close:()=>void;done:(rows:TeamLineup[])=>void}){
  const dialog=useRef<HTMLDialogElement>(null),body=useRef<HTMLDivElement>(null),search=useRef<HTMLInputElement>(null),sequence=useRef(0);
  const [selected,setSelected]=useState(initial),[query,setQuery]=useState(''),[cursors,setCursors]=useState<(string|null)[]>([null]),[page,setPage]=useState<RosterPage>(),[busy,setBusy]=useState(true),[failed,setFailed]=useState(false),[version,reload]=useState(0);
  const [creating,setCreating]=useState(false),[editing,setEditing]=useState<TeamLineup|null>(null),[notice,setNotice]=useState(''),[tab,setTab]=useState<'competition'|'saved'>('competition');
  const editorData=useRosterEditorData();
  const registerButton=useRef<HTMLButtonElement>(null),registerClosedAt=useRef(0);
  function closeRegister(){registerClosedAt.current=Date.now();setCreating(false);setEditing(null);editorData.setGuestEnabled(false);requestAnimationFrame(()=>registerButton.current?.focus({preventScroll:true}))}
  function rosterCreated(roster:TeamRoster,saveForFuture:boolean){
    const lineup=snapshotTeamLineup(roster);
    if(!lineup)return 'Choose a valid lineup.';
    const next=editing?selected.map(r=>r.rosterId===editing.rosterId?{...lineup,saveForFuture}:r):[...selected,{...lineup,saveForFuture}];
    if(next.length>64)return 'A competition can have up to 64 lineups.';
    const issue=lineupIssue(next,kind);if(issue)return issue;
    setSelected(next);setTab('competition');closeRegister();body.current?.scrollTo(0,0);
    setNotice(roster.name+(saveForFuture?' will also be saved to the Team register when the competition is saved.':' added to this competition only.'));
  }
  function openCreate(roster:TeamLineup|null=null){setNotice('');setEditing(roster);setCreating(true)}
  const cursor=cursors.at(-1)??null,key=JSON.stringify([rosterSearchKey(query),cursor]);
  useEffect(()=>{dialog.current?.showModal();return()=>dialog.current?.close()},[]);
  useEffect(()=>{
    if(tab!=='saved')return;
    const n=++sequence.current,hit=cache.current.get(key);
    if(hit&&hit.until>Date.now()){setPage(hit.page);setBusy(false);setFailed(false);return}
    setBusy(true);setFailed(false);
    const timer=setTimeout(async()=>{
      try{const next=await readTeams(query,cursor);
        if(sequence.current===n){if(cache.current.size>=24)cache.current.delete(cache.current.keys().next().value!);cache.current.set(key,{page:next,until:Date.now()+60000});setPage(next)}
      }catch{if(sequence.current===n)setFailed(true)}
      finally{if(sequence.current===n)setBusy(false)}
    },query.trim()?300:0);
    return()=>{clearTimeout(timer);sequence.current++};
  },[key,version,tab]);
  function searchFor(value:string){if(rosterSearchKey(value)!==rosterSearchKey(query))setCursors([null]);setQuery(value);body.current?.scrollTo(0,0)}
  function refresh(){sequence.current++;cache.current.clear();setCursors([null]);reload(v=>v+1)}
  const selectedIds=new Set(selected.map(r=>r.rosterId));
  return <><dialog ref={dialog} className="team-roster-picker data-loading-modal" aria-label={kind==='Doubles'?'Select doubles pairs':'Select teams'} onCancel={e=>{e.preventDefault();/* A browser may group close requests for stacked dialogs. Keep the picker open when dismissing its editor. */if(!creating&&Date.now()-registerClosedAt.current>250)close()}} onClick={e=>{if(!creating&&e.target===dialog.current)close()}}>
    <div className="team-picker-shell">
      <div className="line team-picker-head"><h2>{kind==='Doubles'?'Select doubles pairs':'Select teams'}</h2><button aria-label="Close" onClick={close}><X/></button></div>
      <div className="team-picker-tabs" role="group" aria-label="Roster source"><button aria-pressed={tab==='competition'} onClick={()=>{setTab('competition');body.current?.scrollTo(0,0)}}>Competition lineups</button><button aria-pressed={tab==='saved'} onClick={()=>{if(tab!=='saved'){setBusy(true);setTab('saved');body.current?.scrollTo(0,0)}}}>Saved rosters</button></div>
      <div className="team-picker-count"><strong>{selected.length}/64 selected</strong><button type="button" className="team-picker-register" ref={registerButton} disabled={selected.length>=64} onClick={()=>openCreate()}><Plus/>Create lineup</button></div>
      {tab==='saved'&&<div className="team-picker-tools"><div className="team-picker-search"><Search aria-hidden="true"/><input ref={search} aria-label="Search roster name" placeholder="Search saved rosters" maxLength={80} value={query} onChange={e=>searchFor(e.target.value)}/>{query&&<button aria-label="Clear roster search" onClick={()=>{searchFor('');search.current?.focus()}}><X/></button>}</div><button aria-label="Refresh roster register" disabled={busy} onClick={refresh}><RefreshCw/></button></div>}
      {notice&&<p className="team-picker-notice" role="status">{notice}</p>}
      <div className="team-picker-scroll" ref={body}>
        {tab==='competition'?(selected.length?selected.map((r,i)=><article className="team-picker-lineup" key={r.rosterId}><div><strong>{i+1} | {r.name}</strong><small>{r.rosterRevision>0?'Saved roster':r.saveForFuture?'Save to register on competition save':'Competition only'}</small><p>{r.members.map(m=>m.name).join(' | ')}</p></div>{r.rosterRevision===0&&<button aria-label={'Edit '+r.name} title={'Edit '+r.name} onClick={()=>openCreate(r)}><Pencil/></button>}<button aria-label={'Remove '+r.name} title={'Remove '+r.name} onClick={()=>{setSelected(old=>old.filter(t=>t.rosterId!==r.rosterId));setNotice('')}}><X/></button></article>):<div className="team-picker-empty"><Users/><p>Create a lineup for this competition or choose one from Saved rosters.</p></div>):<>
        {busy?<DialogSkeleton label="Loading roster register" rows={7}/>:failed?<div role="alert"><p>Unable to load rosters.</p><button onClick={refresh}>Retry</button></div>:!page?.rows.length?<div className="team-picker-empty"><Users/><p>{query?'No matching rosters.':'No saved rosters yet. Create a lineup and choose to save it to the Team register.'}</p></div>:page.rows.map(row=>{
          const active=selectedIds.has(row.id),lineup=snapshotTeamLineup(row),issue=!active&&lineup&&lineupIssue([...selected,lineup],kind);
          const blocked=!active&&(!lineup||row.kind!==kind||selected.length>=64||!!issue);
          return <button className="team-picker-row" key={row.id} aria-pressed={active} disabled={blocked} onClick={()=>setSelected(old=>active?old.filter(t=>t.rosterId!==row.id):[...old,lineup!])}>
            {active?<Check/>:<Plus/>}<span><strong>{row.name}</strong><small>{row.kind} | {row.members.map(m=>m.name).join(' | ')}</small>{!active&&row.kind!==kind?<small>Different participant type</small>:!active&&issue?<small>{issue}</small>:null}</span>
          </button>
        })}</>}
      </div>
      {tab==='saved'&&<div className="team-picker-pages" aria-label="Roster pages"><button aria-label="Previous rosters" disabled={busy||cursors.length===1} onClick={()=>{setCursors(c=>c.slice(0,-1));body.current?.scrollTo(0,0)}}><ChevronLeft/></button><span>Page {cursors.length}</span><button aria-label="Next rosters" disabled={busy||!page?.next} onClick={()=>{setCursors(c=>[...c,page!.next]);body.current?.scrollTo(0,0)}}><ChevronRight/></button></div>}
      <button className="orange" onClick={()=>done(selected)}>Done | {selected.length}</button>
    </div>
  </dialog>
  {creating&&<RosterEditor roster={editing?{id:editing.rosterId,name:editing.name,kind:editing.kind,members:editing.members,revision:0,sortKey:editing.name}:null} initialKind={kind} {...editorData} close={closeRegister} competition={{saveForFuture:!!editing?.saveForFuture,blocked:selected.filter(r=>r.rosterId!==editing?.rosterId).flatMap(r=>r.members),add:rosterCreated}}/>}
  </>
}
