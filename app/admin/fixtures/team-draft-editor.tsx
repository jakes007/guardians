'use client';

import {navigateDocument} from '@/app/route-handoff';
import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,Check,ChevronDown,LockKeyhole,Minus,Plus,Shuffle,Trash2,Users,X} from 'lucide-react';
import {fixtureFormats,type FixtureFormat} from '@/lib/fixtures';
import {defaultTeamSettings,lineupIssue,makeTeamDraftRounds,validTeamSettings,type TeamFixtureDraft,type TeamLineup} from '@/lib/team-fixtures';
import TeamRosterPicker,{type TeamPickerCache} from '../team-roster-picker';
import {saveTeamFixture} from '../team-fixture-actions';
import {removeFixture} from './actions';
import {DeleteConfirmation} from './delete-confirmation';
import {Tables} from './table';
import './team-draft.css';

function CountControl({label,value,min,max,change}:{label:string;value:number;min:number;max:number;change:(n:number)=>void}){
  return <div className="team-draft-count"><span>{label}</span><div><button aria-label={'Decrease '+label.toLowerCase()} disabled={value<=min} onClick={()=>change(value-1)}><Minus/></button><strong className="numeric-data">{value}</strong><button aria-label={'Increase '+label.toLowerCase()} disabled={value>=max} onClick={()=>change(value+1)}><Plus/></button></div></div>
}
export default function TeamDraftEditor({initial}:{initial:TeamFixtureDraft}){
  const [saved,setSaved]=useState(initial),[rosters,setRosters]=useState(initial.rosters),[format,setFormat]=useState(initial.format),[boards,setBoards]=useState(initial.boards),[groups,setGroups]=useState(initial.groups),[qualifiers,setQualifiers]=useState(initial.qualifiers),[third,setThird]=useState(initial.third),[round,setRound]=useState(0);
  const [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failed,setFailed]=useState(false),[deleteError,setDeleteError]=useState('');
  const cache=useRef<TeamPickerCache>(new Map()),deleteDialog=useRef<HTMLDialogElement>(null);
  const settings={...defaultTeamSettings(format,rosters,boards),groups,qualifiers:format==='Both'?qualifiers:rosters.length,third};
  const oldSettings={...defaultTeamSettings(saved.format,saved.rosters,saved.boards),groups:saved.groups,qualifiers:saved.qualifiers,third:saved.third};
  const dirty=JSON.stringify(settings)!==JSON.stringify(oldSettings);
  const valid=validTeamSettings(settings)&&!lineupIssue(rosters,saved.participantType);
  const rounds=rosters.length>=2?makeTeamDraftRounds(format,rosters,groups,settings.qualifiers,third):[];
  const stage=rounds[Math.min(round,rounds.length-1)];
  useEffect(()=>{
    if(!dirty)return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
  function changeRosters(rows:TeamLineup[]){
    const max=Math.max(1,Math.floor(rows.length/2));
    setGroups(g=>Math.min(g,max));setQualifiers(q=>Math.max(2,q===rosters.length?rows.length:Math.min(q,rows.length)));setRosters(rows);setPicker(false);setNotice('');
  }
  function chooseFormat(next:FixtureFormat){
    setFormat(next);setRound(0);if(next!=='Both')setQualifiers(Math.max(2,rosters.length));if(next==='Double elimination'||next==='Round robin')setThird(false);setNotice('');
  }
  function move(i:number,direction:number){const next=rosters.slice(),j=i+direction;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];setRosters(next)}
  function shuffle(){
    const next=rosters.slice();for(let i=next.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[next[i],next[j]]=[next[j],next[i]]}setRosters(next);setNotice('');
  }
  function reset(){
    setRosters(saved.rosters);setFormat(saved.format);setBoards(saved.boards);setGroups(saved.groups);setQualifiers(saved.qualifiers);setThird(saved.third);setRound(0);setNotice('');
  }
  async function save(){
    setBusy(true);setFailed(false);setNotice('');
    try{const result=await saveTeamFixture(saved.id,saved.revision,settings);
      if(!result.ok){setFailed(true);setNotice(result.error);return}
      if(rosters.some(r=>r.saveForFuture))cache.current.clear();setSaved(result.draft);setRosters(result.draft.rosters);setNotice(result.changed?'Draft saved.':'Draft is already up to date.');
    }catch{setFailed(true);setNotice('Could not save the draft. Try again.')}
    finally{setBusy(false)}
  }
  async function erase(){
    setBusy(true);setDeleteError('');
    try{const result=await removeFixture(saved.id,saved.revision);if(result===true){navigateDocument('/admin/fixtures',true);return}setDeleteError(result==='denied'?'Firestore blocked deletion. Check the Guardians server permissions.':result==='unavailable'?'Firestore could not complete deletion. Try again.':'The draft changed or your session expired. Reopen the fixture before deleting.')}
    catch{setDeleteError('Connection lost. Check the fixtures list before trying again.')}
    finally{setBusy(false)}
  }
  return <section className="fx team-draft">
    <div className="line team-draft-heading"><h1>{saved.name}</h1><div><button disabled={busy||!dirty||!valid} className="orange" onClick={save}>{busy?'Saving…':'Save draft'}</button><button disabled aria-describedby="team-draft-lock"><LockKeyhole/>Start round</button></div></div>
    <div className="team-draft-status"><strong>{saved.participantType} | Draft</strong><span id="team-draft-lock">Scoring is not available yet. This fixture cannot start or be published.</span></div>
    {notice&&<p className="team-draft-notice" role={failed?'alert':'status'}>{notice}</p>}
    {dirty&&<button className="team-draft-discard" disabled={busy} onClick={reset}>Discard changes</button>}
    <div className="team-draft-tabs" role="group" aria-label="Event rounds">{rounds.map((r,i)=><button key={i} aria-pressed={round===i} onClick={()=>setRound(i)}>Round {i+1} | {r.r.kind}</button>)}</div>
    <div className="team-draft-workspace">
      <article className="glass team-preview">
        <div className="team-preview-head"><h2>{stage?.r.kind||'Bracket preview'}</h2><span>Preview</span></div>
        {!stage?<p>Select at least two rosters to preview the bracket.</p>:<>{stage.upcoming&&<p className="team-draft-note">Qualified teams or pairs will be confirmed after the round robin is completed.</p>}<Tables r={stage.r} names={stage.names} planned structureOnly/></>}
      </article>
      <div className="team-draft-rules">
        <article className="glass team-draft-settings"><h2>Competition format</h2>
          <div className="team-draft-format" role="group" aria-label="Competition format">{fixtureFormats.map(f=><button key={f} disabled={busy} aria-label={f==='Both'?'Round robin + knockout':f} aria-pressed={format===f} onClick={()=>chooseFormat(f)}>{f==='Both'?<><span className="format-label-wide">Round robin + knockout</span><span className="format-label-mobile">Round robin + K/O</span></>:<span>{f}</span>}</button>)}</div>
          {(format==='Round robin'||format==='Both')&&<CountControl label="Groups" min={1} max={Math.max(1,Math.floor(rosters.length/2))} value={groups} change={setGroups}/>}
          {format==='Both'&&<CountControl label="Qualifiers" min={2} max={Math.max(2,rosters.length)} value={qualifiers} change={setQualifiers}/>}
          {(format==='Knockout'||format==='Both')&&settings.qualifiers>=4&&<label className="team-third"><input type="checkbox" checked={third} onChange={e=>setThird(e.target.checked)}/>Third place match</label>}
          <h3>Boards</h3><div className="team-draft-boards">{[1,2,3].map(b=><button key={b} role="checkbox" aria-checked={boards.includes(b)} onClick={()=>setBoards(old=>old.includes(b)?old.filter(n=>n!==b):[...old,b].sort())}>{boards.includes(b)&&<Check/>}Board {b}</button>)}</div>
          <p className="team-draft-note">Match rules, shared scores and team match sheets will be connected in the scoring phase.</p>
        </article>
        <article className="glass team-draft-lineups"><div className="team-preview-head"><h2>Lineups</h2><span>{rosters.length}</span></div>
          <div className="team-draft-lineup-actions"><button disabled={busy} onClick={()=>setPicker(true)}><Users/>Select rosters</button><button disabled={busy||rosters.length<2} onClick={shuffle}><Shuffle/>Shuffle</button></div>
          {rosters.map((r,i)=><div className="team-draft-roster" key={r.rosterId}><details><summary><span>{i+1} | {r.name}<small>{r.members.length} players</small></span><ChevronDown/></summary><ol>{r.members.map(m=><li key={m.id}>{m.name}</li>)}</ol></details><button aria-label={'Move '+r.name+' up'} disabled={busy||i===0} onClick={()=>move(i,-1)}><ArrowUp/></button><button aria-label={'Move '+r.name+' down'} disabled={busy||i===rosters.length-1} onClick={()=>move(i,1)}><ArrowDown/></button></div>)}
          <p className="team-draft-note">Lineups belong to this event. Only lineups marked to save for future competitions are added to the Team register. Later register changes will not change this draft.</p>
        </article>
        <button className="team-draft-delete" disabled={busy||dirty} onClick={()=>{setDeleteError('');deleteDialog.current?.showModal();deleteDialog.current?.querySelector<HTMLButtonElement>('.delete-confirm-cancel')?.focus({preventScroll:true})}}><Trash2/>Delete draft</button>
      </div>
    </div>
    {picker&&<TeamRosterPicker kind={saved.participantType} initial={rosters} cache={cache} close={()=>setPicker(false)} done={changeRosters}/>}
    <dialog ref={deleteDialog} className="fixture-delete-confirm" aria-label="Delete draft" onCancel={e=>{e.preventDefault();if(!busy)deleteDialog.current?.close()}}><div><div className="line"><h2>Delete draft</h2><button disabled={busy} aria-label="Close" onClick={()=>deleteDialog.current?.close()}><X/></button></div><DeleteConfirmation message={'Delete '+saved.name+' permanently? The saved draft will be removed; its team rosters will remain in the register.'} error={deleteError} busy={busy} label="Delete draft permanently" erase={erase} cancel={()=>deleteDialog.current?.close()}/></div></dialog>
  </section>;
}
