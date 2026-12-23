'use client';
import {useEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Pencil,Plus,RefreshCw,Search,Shield,Trash2,X} from 'lucide-react';
import {RosterEditor,useRosterEditorData} from './roster-editor';
import {DialogSkeleton} from '../../modal-skeleton';
import {rosterSearchKey,rosterPageSize,type RosterPage,type TeamRoster} from '@/lib/team-rosters';
import {readTeams,removeTeam} from './actions';
import {DeleteConfirmation} from '../fixtures/delete-confirmation';

export default function TeamRegister({initial}:{initial:RosterPage|null}){
  const [query,setQuery]=useState(''),[cursors,setCursors]=useState<(string|null)[]>([null]),[page,setPage]=useState(initial),[loading,setLoading]=useState(false),[failed,setFailed]=useState(!initial),[version,setVersion]=useState(0),[message,setMessage]=useState('');
  const cache=useRef(new Map<string,RosterPage>(initial?[[JSON.stringify(['',null]),initial]]:[])),latest=useRef(0),search=useRef<HTMLInputElement>(null);
  const cursor=cursors.at(-1)??null,searchKey=rosterSearchKey(query),cacheKey=JSON.stringify([searchKey,cursor]);
  const [editor,setEditor]=useState<TeamRoster|null|undefined>(undefined);
  const editorData=useRosterEditorData();
  const [deleting,setDeleting]=useState<TeamRoster|null>(null),[deleteBusy,setDeleteBusy]=useState(false),[deleteError,setDeleteError]=useState('');
  const deleteDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(deleting){deleteDialog.current?.showModal();deleteDialog.current?.querySelector<HTMLButtonElement>('.delete-confirm-cancel')?.focus({preventScroll:true})}},[deleting]);
  function closeDelete(){deleteDialog.current?.close();setDeleting(null);setDeleteError('')}
  async function erase(){
    if(!deleting||deleteBusy)return;
    setDeleteBusy(true);setDeleteError('');
    try{const result=await removeTeam(deleting.id,deleting.revision);
      if(!result.ok){setDeleteError(result.error);return}
      setMessage(deleting.name+' deleted from the Team register.');
      setPage(old=>old?{...old,rows:old.rows.filter(r=>r.id!==deleting.id)}:old);
      closeDelete();setCursors([null]);reload();search.current?.focus({preventScroll:true});
    }catch{setDeleteError('Unable to confirm deletion. Refresh the register before retrying.')}
    finally{setDeleteBusy(false)}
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
    setEditor(undefined);editorData.setGuestEnabled(false);setMessage(roster.name+(changed?' saved.':' is already up to date.'));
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
          <div className="team-row-actions"><button aria-label={'Edit '+r.name} onClick={()=>setEditor(r)}><Pencil/>Edit</button><button className="team-delete-roster" aria-label={'Delete '+r.name} title={'Delete '+r.name} onClick={()=>{setDeleteError('');setDeleting(r)}}><Trash2/></button></div>
        </article>)}</div>
        <div className="team-paging" aria-label="Roster pages"><button disabled={cursors.length===1} aria-label="Previous rosters" onClick={()=>setCursors(c=>c.slice(0,-1))}><ChevronLeft/></button><span>{(cursors.length-1)*rosterPageSize+1}–{(cursors.length-1)*rosterPageSize+page.rows.length}</span><button aria-label="Next rosters" disabled={!page.next} onClick={()=>setCursors(c=>[...c,page.next])}><ChevronRight/></button></div>
      </>}
    </div>
    <dialog ref={deleteDialog} className="roster-delete-confirm" aria-label="Delete roster" onCancel={e=>{e.preventDefault();if(!deleteBusy)closeDelete()}}>{deleting&&<div><div className="line"><h2>Delete roster</h2><button disabled={deleteBusy} aria-label="Close" onClick={closeDelete}><X/></button></div><DeleteConfirmation message={'Delete '+deleting.name+' permanently from the Team register? Any saved competitions, lineups, player accounts and match history will remain intact.'} error={deleteError} busy={deleteBusy} label="Delete roster permanently" erase={erase} cancel={closeDelete}/></div>}</dialog>
    {editor!==undefined&&<RosterEditor roster={editor} {...editorData} close={()=>{setEditor(undefined);editorData.setGuestEnabled(false)}} saved={saved}/>}
  </section>;
}
