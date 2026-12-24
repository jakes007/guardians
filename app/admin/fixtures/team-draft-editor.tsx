'use client';

import {navigateDocument} from '@/app/route-handoff';
import {useEffect,useRef,useState} from 'react';
import {ArrowDown,ArrowUp,ArrowRight,Check,ChevronDown,Eye,EyeOff,LockKeyhole,Maximize,Minimize,Pencil,Shuffle,SlidersHorizontal,Trash2,Users,X} from 'lucide-react';
import {fixtureFormats,type FixtureFormat,type Kind} from '@/lib/fixtures';
import {defaultTeamSettings,defaultTeamRoundRule,lineupIssue,makeTeamDraftRounds,normalizeTeamRoundRules,teamStageKeys,teamLineupNames,validTeamSettings,type TeamFixtureDraft,type TeamLineup,type TeamRoundRule,type TeamRoundRules} from '@/lib/team-fixtures';
import TeamRosterPicker,{type TeamPickerCache} from '../team-roster-picker';
import {saveTeamFixture,changeDoublesSchedule,showTeamPassword,enableDoublesScoring} from '../team-fixture-actions';
import type {DoublesScheduleAction} from '@/lib/team-fixture-store';
import {PublicActions} from './public-actions';
import {removeFixture,setPublicSchedule} from './actions';
import {DeleteConfirmation} from './delete-confirmation';
import {Tables} from './table';
import './team-draft.css';

export default function TeamDraftEditor({initial}:{initial:TeamFixtureDraft}){
  const [saved,setSaved]=useState(initial),[rosters,setRosters]=useState(initial.rosters),[format,setFormat]=useState(initial.format),[boards,setBoards]=useState(initial.boards),[groups,setGroups]=useState(initial.groups),[qualifiers,setQualifiers]=useState(initial.qualifiers),[third,setThird]=useState(initial.third),[round,setRound]=useState(0);
  const [eventName,setEventName]=useState(initial.name),[eventDetails,setEventDetails]=useState(initial.details??''),[seasonText,setSeasonText]=useState((initial.season??[]).join(', '));
  const eventDialog=useRef<HTMLDialogElement>(null);
  const [password,setPassword]=useState(''),[revealed,reveal]=useState(''),[visible,setVisible]=useState(false);
  useEffect(()=>{if(!visible)return;const hide=()=>{setVisible(false);reveal('')};const timer=setTimeout(hide,30000);document.addEventListener('visibilitychange',hide);return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',hide)}},[visible]);
  const [rules,setRules]=useState<TeamRoundRules>(initial.rules??{});
  const [picker,setPicker]=useState(false),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[failed,setFailed]=useState(false),[deleteError,setDeleteError]=useState('');
  const [options,setOptions]=useState<{label:string;current:string;values:string[];choose:(v:string)=>void}>();
  const optionDialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const dialog=optionDialog.current;if(!dialog)return;if(options&&!dialog.open){dialog.showModal();dialog.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus({preventScroll:true});dialog.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'})}else if(!options&&dialog.open)dialog.close()},[options]);
  const [full,expand]=useState(false);
  const area=useRef<HTMLElement>(null);
  useEffect(()=>{const sync=()=>expand(document.fullscreenElement===area.current);const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))expand(false)};document.addEventListener('fullscreenchange',sync);window.addEventListener('keydown',escape);return()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',escape)}},[]);
  const cache=useRef<TeamPickerCache>(new Map()),deleteDialog=useRef<HTMLDialogElement>(null);
  const shape={...defaultTeamSettings(format,rosters,boards),groups,qualifiers:format==='Round robin'?rosters.length:qualifiers,third};
  const oldShape={...defaultTeamSettings(saved.format,saved.rosters,saved.boards),groups:saved.groups,qualifiers:saved.qualifiers,third:saved.third};
  const season=seasonText.trim()?seasonText.split(',').map(v=>v.trim()===''?NaN:Number(v.trim())):[];
  const settings={...shape,rules:normalizeTeamRoundRules(rules,shape),event:{name:eventName,details:eventDetails,season}};
  const oldSettings={...oldShape,rules:normalizeTeamRoundRules(saved.rules,oldShape),event:{name:saved.name,details:saved.details??'',season:saved.season??[]}};
  const settingsDirty=JSON.stringify(settings)!==JSON.stringify(oldSettings);
  const dirty=settingsDirty||password!=='';
  const doubles=saved.participantType==='Doubles',live=saved.active===0,editDisabled=busy||live;
  const valid=validTeamSettings(settings)&&!lineupIssue(rosters,saved.participantType)&&(!password||password.length>=6&&password.length<=128);
  const rounds=rosters.length>=2?makeTeamDraftRounds(format,rosters,groups,settings.qualifiers,third,settings.rules):[];
  const stage=rounds[Math.min(round,rounds.length-1)];
  const kind=stage?.r.kind;
  const rule=kind?(rules[kind]??defaultTeamRoundRule()):defaultTeamRoundRule();
  const participant=doubles?'Pairs':'Teams',participantLower=participant.toLowerCase(),ranked=format==='Both'&&kind==='Knockout';
  const r=stage?.r;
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
  function toggle(label:string,checked:boolean,change:()=>void){return <button className="tick" role="checkbox" aria-checked={checked} disabled={editDisabled} onClick={change}><i>{checked&&<Check/>}</i><span>{label}</span></button>}
  function changeCount(value:number){setQualifiers(value);if(value<4)setThird(false);setNotice('')}
  function changeRosters(rows:TeamLineup[]){
    const max=Math.max(1,Math.floor(rows.length/2));
    setGroups(g=>Math.min(g,max));setQualifiers(q=>Math.max(2,q===rosters.length?rows.length:Math.min(q,rows.length)));setRosters(rows);if(rows.length<4)setThird(false);setPicker(false);setNotice('');
  }
  function chooseFormat(next:FixtureFormat){
    setFormat(next);setRound(0);if(next!=='Both')setQualifiers(Math.max(2,rosters.length));if(next==='Double elimination'||next==='Round robin')setThird(false);setNotice('');
  }
  function move(i:number,direction:number){const next=rosters.slice(),j=i+direction;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];setRosters(next);if(kind&&!ranked)changeRule(kind,{placement:'Manual'})}
  function shuffle(){
    const next=rosters.slice();for(let i=next.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[next[i],next[j]]=[next[j],next[i]]}setRosters(next);if(kind&&!ranked)changeRule(kind,{placement:'Shuffle'});setNotice('');
  }
  function placement(value:string){if(!kind||ranked)return;if(value==='Shuffle'){shuffle();return}changeRule(kind,{placement:'Manual'})}
  function reset(){
    setRosters(saved.rosters);setFormat(saved.format);setBoards(saved.boards);setGroups(saved.groups);setQualifiers(saved.qualifiers);setThird(saved.third);setRules(saved.rules??{});setEventName(saved.name);setEventDetails(saved.details??'');setSeasonText((saved.season??[]).join(', '));setPassword('');reveal('');setVisible(false);setRound(0);setNotice('');
  }
  async function save(){
    setBusy(true);setFailed(false);setNotice('');
    try{const result=await saveTeamFixture(saved.id,saved.revision,settings,password);
      if(!result.ok){setFailed(true);setNotice(result.error);return}
      if(rosters.some(r=>r.saveForFuture))cache.current.clear();setSaved(result.draft);setRosters(result.draft.rosters);setRules(result.draft.rules??{});setEventName(result.draft.name);setEventDetails(result.draft.details??'');setSeasonText((result.draft.season??[]).join(', '));setPassword('');reveal('');setVisible(false);setNotice(result.changed?'Draft saved.':'Draft is already up to date.');
    }catch{setFailed(true);setNotice('Could not save the draft. Try again.')}
    finally{setBusy(false)}
  }
  async function schedule(action:DoublesScheduleAction){
    setBusy(true);setFailed(false);setNotice('');
    try{
      if(action==='start'){const error=await enableDoublesScoring(saved.id,saved.revision,password);if(error){setFailed(true);setNotice(error);return}navigateDocument('/admin/fixtures/'+saved.id,true);return}
      const result=await changeDoublesSchedule(saved.id,saved.revision,action);
      if(!result.ok){setFailed(true);setNotice(result.error);return}
      setSaved(result.draft);
      setNotice(action==='stop'?'Returned to the saved schedule.':action==='publish'?'Published to Club Events.':'Removed from public schedule.');
    }catch{setFailed(true);setNotice('Could not update the fixture. Reload to check its status before retrying.')}
    finally{setBusy(false)}
  }
  async function changeVisibility(visible:boolean){
    setBusy(true);setFailed(false);setNotice('');
    try{if(await setPublicSchedule(saved.id,visible)){setSaved(old=>({...old,published:visible}));setNotice(visible?'Published to Club Events.':'Removed from public schedule.')}else{setFailed(true);setNotice('Could not update visibility. Reload and try again.')}}
    catch{setFailed(true);setNotice('Could not confirm visibility. Reload to check the fixture.')}finally{setBusy(false)}
  }
  async function revealPassword(){
    if(visible){setVisible(false);reveal('');return}
    if(password||!saved.boardPasswordSet){setVisible(true);return}
    setBusy(true);setNotice('');setFailed(false);
    try{const value=await showTeamPassword(saved.id);if(!value)throw Error();if(!document.hidden){reveal(value);setVisible(true)}}catch{setFailed(true);setNotice('Could not reveal the board password. Try again.')}finally{setBusy(false)}
  }
  async function erase(){
    setBusy(true);setDeleteError('');
    try{const result=await removeFixture(saved.id,saved.revision);if(result===true){navigateDocument('/admin/fixtures',true);return}setDeleteError(result==='denied'?'Firestore blocked deletion. Check the Guardians server permissions.':result==='unavailable'?'Firestore could not complete deletion. Try again.':'The draft changed or your session expired. Reopen the fixture before deleting.')}
    catch{setDeleteError('Connection lost. Check the fixtures list before trying again.')}
    finally{setBusy(false)}
  }
  return <section ref={area} className={full?'fx team-draft expanded':'fx team-draft'}>
    <div className="fx-head"><h1>{eventName}</h1><button className="fixture-edit-title" aria-label="Edit event" disabled={editDisabled} onClick={()=>eventDialog.current?.showModal()}><Pencil/></button><div className="fixture-head-actions">
      {live?<button disabled={busy} onClick={()=>schedule('stop')}>Return to schedule</button>:<button disabled={busy||!dirty||!valid} onClick={save}>Save draft</button>}
      {doubles?<button className="orange" disabled={busy||settingsDirty||!valid||!saved.boardPasswordSet&&!password||round!==0} onClick={()=>schedule('start')}>{live?'Enable scoring':'Start round'}<ArrowRight/></button>:<button className="orange" disabled title="Team scoring is not available yet"><LockKeyhole/>Start round</button>}
      <PublicActions id={saved.id} visible={!!saved.published} busy={busy} canPublish={!dirty&&valid} change={changeVisibility}/>
    </div></div>
    {notice&&<p className="team-draft-notice" role={failed?'alert':'status'}>{notice}</p>}
    {dirty&&<button className="team-draft-discard" disabled={busy} onClick={reset}>Discard changes</button>}
    <nav className="round-tabs" aria-label="Event rounds">{rounds.map((r,i)=><button key={i} aria-current={round===i?'page':undefined} onClick={()=>setRound(i)}>{r.r.kind==='Round robin'?'Round '+(i+1):r.r.kind}{live&&i===0&&<Check/>}</button>)}</nav>
    <div className="workspace">
      <article className="glass draws">
        <div className="line"><h2>{stage?.r.kind||'Bracket preview'}</h2><button disabled={editDisabled} onClick={()=>setPicker(true)}><Users/>{saved.participantType==='Doubles'?'Pairs':'Teams'}</button><button aria-label={'Shuffle '+participantLower} disabled={editDisabled||ranked||rosters.length<2} onClick={shuffle}><Shuffle/></button><button className="expand" aria-label={full?'Exit full screen':'Full screen bracket'} onClick={async()=>{if(full){expand(false);if(document.fullscreenElement)await document.exitFullscreen()}else{expand(true);try{await area.current?.requestFullscreen()}catch{}}}}>{full?<Minimize/>:<Maximize/>}</button></div>
        {!stage?<p>Select at least two rosters to preview the bracket.</p>:<>{stage.upcoming&&<p className="team-draft-note">Qualified teams or pairs will be confirmed after the round robin is completed.</p>}<Tables r={stage.r} names={stage.names} planned={!live||stage.upcoming} structureOnly showLegRules participantLabel={doubles?'Pair':'Team'} lineups={teamLineupNames(rosters,stage.r.order)}/></>}
      {r&&kind&&<fieldset disabled={editDisabled} className="checks">{toggle('Show match order',r.showOrder,()=>changeRule(kind,{showOrder:!r.showOrder}))}{toggle('Show averages',r.averages,()=>changeRule(kind,{averages:!r.averages}))}</fieldset>}
      </article>
      <div className="rules">
        <article className="glass"><h2><SlidersHorizontal/>Round settings</h2><fieldset disabled={editDisabled}>
          {r&&kind&&<>
          {select('Game',String(r.game),counts(1,99).map(v=>v+'01'),v=>changeRule(kind,{game:+v}))}
          {select('Finish',r.doubleIn?'Double in & out':'Double out',['Double out','Double in & out'],v=>changeRule(kind,{doubleIn:v!=='Double out'}))}
          {select('Legs',legLabel(rule),legOptions,v=>changeRule(kind,{...parseLegs(v),stages:{}}))}
          {kind==='Round robin'?select('Groups',groups+' x '+Math.ceil(rosters.length/groups)+' '+participantLower,counts(1,Math.max(1,Math.floor(rosters.length/2))).map(n=>n+' x '+Math.ceil(rosters.length/+n)+' '+participantLower),v=>setGroups(parseInt(v))):select(participant,String(settings.qualifiers),counts(2,Math.max(2,rosters.length)),v=>changeCount(+v))}
          {select('Placement',r.placement,ranked?['Rank bands']:['Manual','Shuffle'],placement)}
          <label className="league-switch">Include in league stats<input type="checkbox" role="switch" checked={r.stats} disabled={editDisabled} onChange={e=>changeRule(kind,{stats:e.target.checked})}/></label>
          <details className="advanced-settings"><summary>Advanced settings <ChevronDown/></summary><div className="advanced-fields">
            {select('Format',format,fixtureFormats.slice(),v=>chooseFormat(v as FixtureFormat))}
            {kind==='Round robin'?<>
              {select('Group size',String(Math.ceil(rosters.length/groups)),counts(2,Math.max(2,rosters.length)),v=>setGroups(Math.max(1,Math.min(Math.floor(rosters.length/2),Math.ceil(rosters.length/+v)))))}
              {toggle('Enable draw',rule.draw,()=>changeRule(kind,{draw:!rule.draw}))}
              {toggle('Match points',rule.points,()=>changeRule(kind,{points:!rule.points}))}
              {rule.points&&(['win','tie','loss'] as const).map((key,i)=><label key={key}>{['Win','Draw','Loss'][i]}<input aria-label={['Win points','Draw points','Loss points'][i]} inputMode="numeric" value={rule[key]} onChange={e=>changeRule(kind,{[key]:Math.max(0,Math.min(9999,Math.trunc(Number(e.target.value)||0)))})}/></label>)}
            </>:<>
              {toggle('Auto advance winners',r.auto,()=>changeRule(kind,{auto:!r.auto}))}
              {kind==='Knockout'&&settings.qualifiers>=4&&toggle('Third place match',third,()=>setThird(old=>!old))}
              {r.stages.map((stageRule,i)=>{const stageKey=teamStageKeys(shape,kind)[i];return <div className="advanced-stage" key={stageKey}><span className="advanced-stage-label">Stage <b className="numeric-data">{i+1}</b></span><input aria-label={'Stage '+(i+1)} maxLength={40} value={rule.stageLabels?.[stageKey]??stageRule.name} onChange={e=>changeRule(kind,{stageLabels:{...rule.stageLabels,[stageKey]:e.target.value}})} onBlur={e=>{if(!e.currentTarget.value.trim())changeRule(kind,{stageLabels:{...rule.stageLabels,[stageKey]:stageKey}})}}/>{select('Stage legs',legLabel(stageRule),legOptions,v=>changeRule(kind,{stages:{...rule.stages,[stageKey]:parseLegs(v)}}))}</div>})}
            </>}
            {format==='Both'&&<button disabled={editDisabled} onClick={()=>setOptions({label:'Remove round from draft?',current:'Cancel',values:['Remove round','Cancel'],choose:v=>{if(v==='Remove round'){if(kind==='Round robin'){setFormat('Knockout');setRound(0);setNotice('')}else chooseFormat('Round robin')}}})}>Remove round</button>}
          </div></details></>}
          </fieldset><details className="advanced-settings"><summary>Lineups | {rosters.length} <ChevronDown/></summary><div className="team-draft-lineups">
          {rosters.map((r,i)=><div className="team-draft-roster" key={r.rosterId}><details><summary><span>{i+1} | {r.name}<small>{r.members.length} players</small></span><ChevronDown/></summary><ol>{r.members.map(m=><li key={m.id}>{m.name}</li>)}</ol></details><button aria-label={'Move '+r.name+' up'} disabled={editDisabled||i===0} onClick={()=>move(i,-1)}><ArrowUp/></button><button aria-label={'Move '+r.name+' down'} disabled={editDisabled||i===rosters.length-1} onClick={()=>move(i,1)}><ArrowDown/></button></div>)}
          </div></details></article>
        <article className="glass"><h2><LockKeyhole/>Board access</h2><fieldset disabled={editDisabled}><div className="checks">{[1,2,3].map(b=><button className="tick" key={b} role="checkbox" disabled={editDisabled} aria-checked={boards.includes(b)} onClick={()=>setBoards(old=>old.includes(b)?old.filter(n=>n!==b):[...old,b].sort())}><i>{boards.includes(b)&&<Check/>}</i><span>Board {b}</span></button>)}</div></fieldset>
        <div className="pass"><LockKeyhole/><span>Event password</span><input aria-label="Event password" type={visible?'text':'password'} autoComplete="new-password" value={password||revealed} readOnly={live&&saved.boardPasswordSet} maxLength={128} onFocus={e=>{if(revealed)e.target.select()}} placeholder={saved.boardPasswordSet?'Saved':'6+ chars'} onChange={e=>{reveal('');setPassword(e.target.value)}}/><button disabled={busy} aria-label="Toggle password visibility" onClick={revealPassword}>{visible?<EyeOff/>:<Eye/>}</button></div>
        {password&&password.length<6&&<small role="alert">Use at least 6 characters.</small>}
        {doubles&&!saved.boardPasswordSet&&!password&&<small>Set an event password to start scoring.</small>}
        {password&&!live&&<button aria-label="Save event changes" disabled={busy||!valid||live} onClick={save}>Save changes</button>}
        <button className="erase-fixture" disabled={editDisabled||dirty} onClick={()=>{setDeleteError('');deleteDialog.current?.showModal();deleteDialog.current?.querySelector<HTMLButtonElement>('.delete-confirm-cancel')?.focus({preventScroll:true})}}><Trash2/>Delete draft</button></article>
      </div>
    </div>
    <dialog ref={optionDialog} aria-label={options?.label} onCancel={e=>{e.preventDefault();setOptions(undefined)}}><div><div className="line"><h2>{options?.label}</h2><button aria-label="Close" onClick={()=>setOptions(undefined)}><X/></button></div><div className="setting-options team-draft-format">{options?.values.map(f=><button key={f} aria-label={f==='Both'?'Round robin + knockout':f} aria-pressed={options.current===f} onClick={()=>{options.choose(f);setOptions(undefined)}}>{formatLabel(f)}</button>)}</div></div></dialog>
    <dialog ref={eventDialog} aria-label="Edit event" onCancel={e=>{e.preventDefault();eventDialog.current?.close()}}><div><div className="line"><h2>Edit event</h2><button aria-label="Close" onClick={()=>eventDialog.current?.close()}><X/></button></div><label>Event name<input maxLength={80} value={eventName} onChange={e=>setEventName(e.target.value)}/></label><label>Details<textarea maxLength={1000} value={eventDetails} onChange={e=>setEventDetails(e.target.value)}/></label><label>Season points by place | first to last<input value={seasonText} placeholder="Comma separated points" onChange={e=>setSeasonText(e.target.value)}/></label>{!valid&&<p role="alert">Check the event name and numeric points.</p>}<button className="orange" onClick={()=>eventDialog.current?.close()}>Done</button></div></dialog>
    {picker&&<TeamRosterPicker kind={saved.participantType} initial={rosters} cache={cache} close={()=>setPicker(false)} done={changeRosters}/>}
    <dialog ref={deleteDialog} className="fixture-delete-confirm" aria-label="Delete draft" onCancel={e=>{e.preventDefault();if(!busy)deleteDialog.current?.close()}}><div><div className="line"><h2>Delete draft</h2><button disabled={busy} aria-label="Close" onClick={()=>deleteDialog.current?.close()}><X/></button></div><DeleteConfirmation message={'Delete '+saved.name+' permanently? The saved draft will be removed; its team rosters will remain in the register.'} error={deleteError} busy={busy} label="Delete draft permanently" erase={erase} cancel={()=>deleteDialog.current?.close()}/></div></dialog>
  </section>;
}
