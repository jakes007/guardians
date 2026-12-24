'use client';

import {navigateDocument} from '@/app/route-handoff';
import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ArrowRight,Check,ChevronDown,LockKeyhole,Maximize,Minimize,Shuffle,SlidersHorizontal,Trash2,Users,X} from 'lucide-react';
import {fixtureFormats,type FixtureFormat,type Kind} from '@/lib/fixtures';
import {defaultTeamSettings,defaultTeamRoundRule,lineupIssue,makeTeamDraftRounds,normalizeTeamRoundRules,teamLineupNames,validTeamSettings,type TeamFixtureDraft,type TeamLineup,type TeamRoundRule,type TeamRoundRules} from '@/lib/team-fixtures';
import TeamRosterPicker,{type TeamPickerCache} from '../team-roster-picker';
import {saveTeamFixture,changeDoublesSchedule} from '../team-fixture-actions';
import type {DoublesScheduleAction} from '@/lib/team-fixture-store';
import {PublicActions} from './public-actions';
import {removeFixture,setPublicSchedule} from './actions';
import {DeleteConfirmation} from './delete-confirmation';
import {Tables} from './table';
import './team-draft.css';

export default function TeamDraftEditor({initial}:{initial:TeamFixtureDraft}){
  const [saved,setSaved]=useState(initial),[rosters,setRosters]=useState(initial.rosters),[format,setFormat]=useState(initial.format),[boards,setBoards]=useState(initial.boards),[groups,setGroups]=useState(initial.groups),[qualifiers,setQualifiers]=useState(initial.qualifiers),[third,setThird]=useState(initial.third),[round,setRound]=useState(0);
  const [rules,setRules]=useState<TeamRoundRules>(initial.rules??{});
  const [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failed,setFailed]=useState(false),[deleteError,setDeleteError]=useState('');
  const [options,setOptions]=useState<{label:string;current:string;values:string[];choose:(v:string)=>void}>();
  const optionDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=optionDialog.current;if(!dialog)return;if(options&&!dialog.open){dialog.showModal();dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});dialog.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})}else if(!options&&dialog.open)dialog.close()},[options]);
  const [full,expand]=useState(false);
  const area=useRef<HTMLElement>(null);
  useEffect(()=>{const sync=()=>expand(document.fullscreenElement===area.current);const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))expand(false)};document.addEventListener('fullscreenchange',sync);window.addEventListener('keydown',escape);return()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',escape)}},[]);
  const cache=useRef<TeamPickerCache>(new Map()),deleteDialog=useRef<HTMLDialogElement>(null);
  const shape={...defaultTeamSettings(format,rosters,boards),groups,qualifiers:format==='Both'?qualifiers:rosters.length,third};
  const oldShape={...defaultTeamSettings(saved.format,saved.rosters,saved.boards),groups:saved.groups,qualifiers:saved.qualifiers,third:saved.third};
  const settings={...shape,rules:normalizeTeamRoundRules(rules,shape)};
  const oldSettings={...oldShape,rules:normalizeTeamRoundRules(saved.rules,oldShape)};
  const dirty=JSON.stringify(settings)!==JSON.stringify(oldSettings);
  const doubles=saved.participantType==='Doubles',live=saved.active===0,editDisabled=busy||live;
  const valid=validTeamSettings(settings)&&!lineupIssue(rosters,saved.participantType);
  const rounds=rosters.length>=2?makeTeamDraftRounds(format,rosters,groups,settings.qualifiers,third,settings.rules):[];
  const stage=rounds[Math.min(round,rounds.length-1)];
  const kind=stage?.r.kind;
  const rule=kind?(rules[kind]??defaultTeamRoundRule()):defaultTeamRoundRule();
  function changeRule(k:Kind,change:Partial<TeamRoundRule>){setRules(old=>({...old,[k]:{...(old[k]??defaultTeamRoundRule()),...change}}));setNotice('')}
  const legLabel=(v:{legs:number;best:boolean})=>(v.best?'Best of ':'First to ')+v.legs;
  const legOptions=['First to ','Best of '].flatMap(t=>Array.from({length:99},(_,i)=>t+(i+1)));
  const parseLegs=(v:string)=>({legs:Number(v.split(' ').pop()),best:v.startsWith('Best')});
  useEffect(()=>{
    if(!dirty)return;
    function warn(e:BeforeUnloadEvent){e.preventDefault();e.returnValue=''}
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty]);
  function formatLabel(value:string){return value==='Both'?<><span className="format-label-wide">Round robin + knockout</span><span className="format-label-mobile">Round robin + K/O</span></>:<span>{value}</span>}
  function select(label:string,current:string,values:string[],choose:(v:string)=>void){
    return <div className="setting"><span>{label}</span><button className="team-format-value" disabled={editDisabled} aria-label={label+': '+(current==='Both'?'Round robin + knockout':current)} onClick={()=>setOptions({label,current,values,choose})}><span>{formatLabel(current)}</span><ChevronDown/></button></div>
  }
  const counts=(min:number,max:number)=>Array.from({length:Math.max(0,max-min+1)},(_,i)=>String(min+i));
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
    setRosters(saved.rosters);setFormat(saved.format);setBoards(saved.boards);setGroups(saved.groups);setQualifiers(saved.qualifiers);setThird(saved.third);setRules(saved.rules??{});setRound(0);setNotice('');
  }
  async function save(){
    setBusy(true);setFailed(false);setNotice('');
    try{const result=await saveTeamFixture(saved.id,saved.revision,settings);
      if(!result.ok){setFailed(true);setNotice(result.error);return}
      if(rosters.some(r=>r.saveForFuture))cache.current.clear();setSaved(result.draft);setRosters(result.draft.rosters);setRules(result.draft.rules??{});setNotice(result.changed?'Draft saved.':'Draft is already up to date.');
    }catch{setFailed(true);setNotice('Could not save the draft. Try again.')}
    finally{setBusy(false)}
  }
  async function schedule(action:DoublesScheduleAction){
    setBusy(true);setFailed(false);setNotice('');
    try{
      const result=await changeDoublesSchedule(saved.id,saved.revision,action);
      if(!result.ok){setFailed(true);setNotice(result.error);return}
      setSaved(result.draft);
      if(action==='start')setRound(0);
      setNotice(action==='start'?'Round activated. Scoring is not enabled yet.':action==='stop'?'Returned to the saved schedule.':action==='publish'?'Published to Club Events.':'Removed from public schedule.');
    }catch{setFailed(true);setNotice('Could not update the fixture. Reload to check its status before retrying.')}
    finally{setBusy(false)}
  }
  async function changeVisibility(visible:boolean){
    setBusy(true);setFailed(false);setNotice('');
    try{if(await setPublicSchedule(saved.id,visible)){setSaved(old=>({...old,published:visible}));setNotice(visible?'Published to Club Events.':'Removed from public schedule.')}else{setFailed(true);setNotice('Could not update visibility. Reload and try again.')}}
    catch{setFailed(true);setNotice('Could not confirm visibility. Reload to check the fixture.')}finally{setBusy(false)}
  }
  async function erase(){
    setBusy(true);setDeleteError('');
    try{const result=await removeFixture(saved.id,saved.revision);if(result===true){navigateDocument('/admin/fixtures',true);return}setDeleteError(result==='denied'?'Firestore blocked deletion. Check the Guardians server permissions.':result==='unavailable'?'Firestore could not complete deletion. Try again.':'The draft changed or your session expired. Reopen the fixture before deleting.')}
    catch{setDeleteError('Connection lost. Check the fixtures list before trying again.')}
    finally{setBusy(false)}
  }
  return <section ref={area} className={full?'fx team-draft expanded':'fx team-draft'}>
    <div className="fx-head"><h1>{saved.name}</h1><div className="fixture-head-actions">
      {live?<button disabled={busy} onClick={()=>schedule('stop')}>Return to schedule</button>:<button disabled={busy||!dirty||!valid} onClick={save}>Save draft</button>}
      {doubles?<button className="orange" disabled={busy||dirty||!valid||live||round!==0} onClick={()=>schedule('start')}>{live?'Round active':'Start round'}<ArrowRight/></button>:<button className="orange" disabled title="Team scoring is not available yet"><LockKeyhole/>Start round</button>}
      <PublicActions id={saved.id} visible={!!saved.published} busy={busy} canPublish={!dirty&&valid} change={changeVisibility}/>
    </div></div>
    {notice&&<p className="team-draft-notice" role={failed?'alert':'status'}>{notice}</p>}
    {dirty&&<button className="team-draft-discard" disabled={busy} onClick={reset}>Discard changes</button>}
    <nav className="round-tabs" aria-label="Event rounds">{rounds.map((r,i)=><button key={i} aria-current={round===i?'page':undefined} onClick={()=>setRound(i)}>{r.r.kind==='Round robin'?'Round '+(i+1):r.r.kind}{live&&i===0&&<Check/>}</button>)}</nav>
    <div className="workspace">
      <article className="glass draws">
        <div className="line"><h2>{stage?.r.kind||'Bracket preview'}</h2><button disabled={editDisabled} onClick={()=>setPicker(true)}><Users/>{saved.participantType==='Doubles'?'Pairs':'Teams'}</button><button aria-label="Shuffle lineups" disabled={editDisabled||rosters.length<2} onClick={shuffle}><Shuffle/></button><button className="expand" aria-label={full?'Exit full screen':'Full screen bracket'} onClick={async()=>{if(full){expand(false);if(document.fullscreenElement)await document.exitFullscreen()}else{expand(true);try{await area.current?.requestFullscreen()}catch{}}}}>{full?<Minimize/>:<Maximize/>}</button></div>
        {!stage?<p>Select at least two rosters to preview the bracket.</p>:<>{stage.upcoming&&<p className="team-draft-note">Qualified teams or pairs will be confirmed after the round robin is completed.</p>}<Tables r={stage.r} names={stage.names} planned={!live||stage.upcoming} structureOnly showLegRules={doubles} lineups={teamLineupNames(rosters,stage.r.order)}/></>}
      </article>
      <div className="rules">
        <article className="glass"><h2><SlidersHorizontal/>Round settings</h2><fieldset disabled={editDisabled}>
          {select('Format',format,fixtureFormats.slice(),v=>chooseFormat(v as FixtureFormat))}
          {doubles&&kind&&select('Legs',legLabel(rule),legOptions,v=>changeRule(kind,{...parseLegs(v),stages:{}}))}
          {(format==='Round robin'||format==='Both')&&select('Groups',String(groups),counts(1,Math.max(1,Math.floor(rosters.length/2))),v=>setGroups(+v))}
          {format==='Both'&&select('Qualifiers',String(qualifiers),counts(2,Math.max(2,rosters.length)),v=>setQualifiers(+v))}
          {(format==='Knockout'||format==='Both')&&settings.qualifiers>=4&&<button className="tick" role="checkbox" aria-checked={third} disabled={editDisabled} onClick={()=>setThird(old=>!old)}><i>{third&&<Check/>}</i><span>Third place match</span></button>}
          {doubles&&kind&&<details className="advanced-settings"><summary>Advanced settings <ChevronDown/></summary><div className="advanced-fields">
            {kind==='Round robin'?<>
              <button className="tick" role="checkbox" disabled={editDisabled} aria-checked={rule.draw} onClick={()=>changeRule(kind,{draw:!rule.draw})}><i>{rule.draw&&<Check/>}</i><span>Enable draw</span></button>
              <button className="tick" role="checkbox" disabled={editDisabled} aria-checked={rule.points} onClick={()=>changeRule(kind,{points:!rule.points})}><i>{rule.points&&<Check/>}</i><span>Match points</span></button>
              {rule.points&&(['win','tie','loss'] as const).map((key,i)=><label key={key}>{['Win','Draw','Loss'][i]}<input aria-label={['Win points','Draw points','Loss points'][i]} inputMode="numeric" value={rule[key]} onChange={e=>changeRule(kind,{[key]:Math.max(0,Math.min(9999,Math.trunc(Number(e.target.value)||0)))})}/></label>)}
            </>:stage?.r.stages.map(stageRule=><div className="advanced-stage" key={stageRule.name}><span className="advanced-stage-label">{stageRule.name}</span>{select('Stage legs',legLabel(stageRule),legOptions,v=>changeRule(kind,{stages:{...rule.stages,[stageRule.name]:parseLegs(v)}}))}</div>)}
          </div></details>}
          </fieldset><details className="advanced-settings"><summary>Lineups | {rosters.length} <ChevronDown/></summary><div className="team-draft-lineups">
          {rosters.map((r,i)=><div className="team-draft-roster" key={r.rosterId}><details><summary><span>{i+1} | {r.name}<small>{r.members.length} players</small></span><ChevronDown/></summary><ol>{r.members.map(m=><li key={m.id}>{m.name}</li>)}</ol></details><button aria-label={'Move '+r.name+' up'} disabled={editDisabled||i===0} onClick={()=>move(i,-1)}><ArrowUp/></button><button aria-label={'Move '+r.name+' down'} disabled={editDisabled||i===rosters.length-1} onClick={()=>move(i,1)}><ArrowDown/></button></div>)}
          </div></details></article>
        <article className="glass"><h2><LockKeyhole/>Board access</h2><fieldset disabled={editDisabled}><div className="checks">{[1,2,3].map(b=><button className="tick" key={b} role="checkbox" disabled={editDisabled} aria-checked={boards.includes(b)} onClick={()=>setBoards(old=>old.includes(b)?old.filter(n=>n!==b):[...old,b].sort())}><i>{boards.includes(b)&&<Check/>}</i><span>Board {b}</span></button>)}</div></fieldset>
        <button className="erase-fixture" disabled={editDisabled||dirty} onClick={()=>{setDeleteError('');deleteDialog.current?.showModal();deleteDialog.current?.querySelector<HTMLButtonElement>('.delete-confirm-cancel')?.focus({preventScroll:true})}}><Trash2/>Delete draft</button></article>
      </div>
    </div>
    <dialog ref={optionDialog} aria-label={options?.label} onCancel={e=>{e.preventDefault();setOptions(undefined)}}><div><div className="line"><h2>{options?.label}</h2><button aria-label="Close" onClick={()=>setOptions(undefined)}><X/></button></div><div className="setting-options team-draft-format">{options?.values.map(f=><button key={f} aria-label={f==='Both'?'Round robin + knockout':f} aria-pressed={options.current===f} onClick={()=>{options.choose(f);setOptions(undefined)}}>{formatLabel(f)}</button>)}</div></div></dialog>
    {picker&&<TeamRosterPicker kind={saved.participantType} initial={rosters} cache={cache} close={()=>setPicker(false)} done={changeRosters}/>}
    <dialog ref={deleteDialog} className="fixture-delete-confirm" aria-label="Delete draft" onCancel={e=>{e.preventDefault();if(!busy)deleteDialog.current?.close()}}><div><div className="line"><h2>Delete draft</h2><button disabled={busy} aria-label="Close" onClick={()=>deleteDialog.current?.close()}><X/></button></div><DeleteConfirmation message={'Delete '+saved.name+' permanently? The saved draft will be removed; its team rosters will remain in the register.'} error={deleteError} busy={busy} label="Delete draft permanently" erase={erase} cancel={()=>deleteDialog.current?.close()}/></div></dialog>
  </section>;
}
