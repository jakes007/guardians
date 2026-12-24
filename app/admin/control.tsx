'use client';

import {navigateDocument} from '@/app/route-handoff';
import {useEffect,useState,useRef} from 'react';
import {clubDay} from '@/lib/ledger';
import Link from '@/app/page-link';
import {CalendarDays,Clock3,ChevronRight,ChevronLeft,Check,Users,Plus,Minus,Wallet,Coins,Wine,Landmark,IdCard,Link2,ArrowRight,Network,Workflow,GitFork,Repeat2,Shield} from 'lucide-react';
import {fixtureRoster,createFixtures} from './control-actions';
import {DialogSkeleton} from '../modal-skeleton';
import {GuestPicker,useGuestRoster} from './guest-picker';
import {fixtureFormats,type FixtureFormat,type Names} from '@/lib/fixtures';
import {participantTypes,defaultTeamSettings,type ParticipantType,type TeamLineup} from '@/lib/team-fixtures';
import TeamRosterPicker,{type TeamPickerCache} from './team-roster-picker';
import {createTeamFixture} from './team-fixture-actions';

const formatIcons={ 'Round robin':Network, 'Knockout':GitFork, 'Double elimination':Repeat2, Both:Workflow };
const pad=(n:number)=>String(n).padStart(2,'0');
export function Control(){
  const [mode,open]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const [name,setName]=useState(''),[date,setDate]=useState(''),[time,setTime]=useState('');
  const [month,setMonth]=useState(new Date());
  useEffect(()=>{
    const value=new URLSearchParams(location.search).get('date');
    if(value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))){
      setDate(value);setMonth(new Date(value+'T12:00'));
    }
  },[]);
  const [format,choose]=useState<FixtureFormat>(fixtureFormats[0]);
  const [participant,setParticipant]=useState<ParticipantType>('Singles'),[teamPicker,setTeamPicker]=useState(false);
  const [teamSelections,setTeamSelections]=useState<{Doubles:TeamLineup[];Teams:TeamLineup[]}>({Doubles:[],Teams:[]});
  const teamCache=useRef<TeamPickerCache>(new Map()),teamSelection=participant==='Singles'?[]:teamSelections[participant];
  const [boards,setBoards]=useState([1,2,3]);
  const [players,setPlayers]=useState<{id:string;firstName:string;surname:string}[]>([]);
  const [ids,select]=useState<string[]>([]);
  const [guests,setGuests]=useState<Names>({}),[guestText,setGuestText]=useState('');
  const [playerTab,setPlayerTab]=useState<'registered'|'guests'>('registered');
  const playerScroll=useRef<HTMLDivElement>(null),rosterRead=useRef(0);
  const guestList=useGuestRoster(mode==='Select players'&&playerTab==='guests');
  const guestCount=Object.keys(guests).length,total=ids.length+guestCount;
  const [busy,setBusy]=useState(false),[message,say]=useState(''),[error,fail]=useState('');
  const today=clubDay(Date.now());
  const allSelected=players.length>0&&ids.length===players.length;
  const y=month.getFullYear(),m=month.getMonth();
  useEffect(()=>{
    if(!mode){dialog.current?.close();return;}
    dialog.current?.showModal();
    fail('');
    let current=true;
    if(mode==='Select players'&&Date.now()-rosterRead.current>=60000){
      setBusy(true);
      const load=async()=>{
          const res=await fixtureRoster();
          if(current){
            setPlayers(res.players);rosterRead.current=Date.now();
            select(prev=>prev.filter(id=>res.players.some(p=>p.id===id)));
          }
      };
      load().catch(()=>{if(current)fail('Could not load records. Reopen to retry.')}).finally(()=>{if(current)setBusy(false)});
    }
    return ()=>{current=false;setBusy(false)};
  },[mode]);
  async function saveFixtures(){
    if(participant!=='Singles'){
      if(!name.trim()||!date||!time||teamSelection.length<2||!boards.length)return say('Enter the event name, date and time, select at least two rosters and choose a board.');
      setBusy(true);say('');
      try{const result=await createTeamFixture(name,date+'T'+time,participant,defaultTeamSettings(format,teamSelection,boards));if(result.ok)navigateDocument('/admin/fixtures/'+result.draft.id);else{setBusy(false);say(result.error)}}catch{setBusy(false);say('Could not save the draft. Check Fixtures before retrying.')}
      return;
    }
    if(guestText.trim())return say('Add or clear the typed guest names in Select players before creating fixtures.');
    if(!name.trim()||!date||!time||total<2||total>64||!boards.length)return say('Enter an event name, date and time. Choose 2 to 64 players and at least one board.');
    setBusy(true);say('');
    try{
      const id=await createFixtures(name,date+'T'+time,format,ids,boards,guests);
      if(!id){setBusy(false);return say('Check the details and whether this event already exists.')}
      navigateDocument('/admin/fixtures/'+id);
    }catch{setBusy(false);say('Unable to save. Check Fixtures before retrying.')}
  }
  return <div className="control-grid">
    <article className="glass setup">
      <img className="sentinel" alt="" src="/guardians/guardian-folded.webp"/>
      <h2>Create fixtures</h2>
      <label>Event name<input placeholder="e.g. Practice night" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="pair">{['Date','Start time'].map((v,i)=><div key={v}>{v}<button onClick={()=>{
        if(!i)setMonth(new Date((date||today)+'T12:00'));
        open(v);
      }}>{i?<Clock3/>:<CalendarDays/>}{i?time||'Start time':date?date.split('-').reverse().join('/'):'Select date'}</button></div>)}</div>
      <div>Participant type<div className="participant-types" role="group" aria-label="Participant type">{participantTypes.map(type=><button key={type} aria-pressed={participant===type} disabled={busy} onClick={()=>{setParticipant(type);say('')}}>{type}</button>)}</div></div>
      <div>Format<div className="formats" role="group" aria-label="Competition format">{fixtureFormats.map(f=>{
        const Icon=formatIcons[f];
        return <button key={f} aria-label={f==='Both'?'Round robin + knockout':f} aria-pressed={format===f} onClick={()=>choose(f)}><Icon aria-hidden="true"/>{f==='Both'?<><span className="format-label-wide">Round robin + knockout</span><span className="format-label-mobile">Round robin + K/O</span></>:<span>{f}</span>}{format===f&&<Check aria-hidden="true"/>}</button>
      })}</div></div>
      {participant==='Singles'?<div>Players<button className="select-team" onClick={()=>{setPlayerTab('registered');setBusy(Date.now()-rosterRead.current>=60000);open('Select players')}}>{total?<><Users/><span className="numeric-data">{total}</span> selected</>:<><Users/>Select players</>}<ChevronRight/></button></div>:<div>{participant==='Doubles'?'Doubles pairs':'Teams'}<button className="select-team" onClick={()=>setTeamPicker(true)}><Shield/>{teamSelection.length?teamSelection.length+' selected':participant==='Doubles'?'Select doubles pairs':'Select teams'}<ChevronRight/></button><p className="draft-setup-note">Draft setup only. Scoring will be enabled in a later update.</p></div>}
      <div>Boards<div className="boards-choice">{[1,2,3].map(b=><button key={b} role="checkbox" aria-checked={boards.includes(b)} onClick={()=>setBoards(boards.includes(b)?boards.filter(v=>v!==b):[...boards,b].sort())}><span>{boards.includes(b)&&<Check/>}</span>Board <span className="numeric-data">{b}</span></button>)}</div></div>
      {message&&<p role="status">{message}</p>}
      <button className="orange" disabled={busy} onClick={saveFixtures}>{busy&&!mode?'Creating fixture…':participant==='Singles'?'Create fixtures':'Create draft'} <ArrowRight/></button>
    </article>
    <article className="glass tools"><h2>Players<Users/></h2>
      <Link className="register" href="/admin/players?action=register"><Plus/>Register player</Link>
      <Link href="/admin/players"><IdCard/>Player register<ChevronRight/></Link>
      <Link href="/admin/teams"><Shield/>Team register<ChevronRight/></Link>
      <Link href="/admin/players?action=links"><Link2/>Manage account links<ChevronRight/></Link>
    </article>
    <article className="glass tools" id="finance"><h2>Finance<Wallet/></h2>
      <div className="pair"><button onClick={()=>navigateDocument('/admin/finance/bank?action=payment')}><Plus/><span>Record payment</span></button><button onClick={()=>navigateDocument('/admin/finance/bank?action=expense')}><Minus/><span>Add expense</span></button></div>
      {['Member subs','Wine bill','Bank transactions'].map((v,i)=>{const Icon=[Coins,Wine,Landmark][i];return <Link key={v} href={'/admin/finance/'+['subs','wine','bank'][i]}><Icon/>{v}<ChevronRight/></Link>})}
    </article>
    <dialog ref={dialog} className={mode==='Select players'?'data-loading-modal roster-data-modal fixture-picker-modal':undefined} aria-label={mode} onCancel={e=>{e.preventDefault();if(!busy)open('')}}><div>
      <div className="line"><h2>{mode}</h2><button onClick={()=>open('')}>Close</button></div>
      {error&&mode!=='Select players'&&<p role="alert">{error}</p>}
      {mode==='Date'&&<>
        <div className="line"><button aria-label="Previous month" onClick={()=>setMonth(new Date(y,m-1,1))}><ChevronLeft/></button>{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}<button aria-label="Next month" onClick={()=>setMonth(new Date(y,m+1,1))}><ChevronRight/></button></div>
        <div className="days">{'MTWTFSS'.split('').map((v,i)=><b key={i}>{v}</b>)}{Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
          const value=y+'-'+pad(m+1)+'-'+pad(i+1);
          return <button key={i} style={{gridColumn:i?undefined:(new Date(y,m,1).getDay()+6)%7+1}} aria-current={today===value?'date':undefined} aria-pressed={date===value} onClick={()=>{setDate(value);open('')}}><span className="numeric-data">{i+1}</span></button>
        })}</div></>}
      {mode==='Start time'&&<form noValidate onSubmit={e=>{e.preventDefault();const t=String(new FormData(e.currentTarget).get('time'));if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))return fail('Enter a time such as 19:30.');setTime(t);open('')}}><label>Time | 24 hours<input name="time" inputMode="numeric" onChange={e=>{
        const digits=e.target.value.replace(/\D/g,'').slice(0,4);
        e.target.value=digits.length>2?digits.slice(0,2)+':'+digits.slice(2):digits;
      }} defaultValue={time} placeholder="19:30" maxLength={5}/></label><button className="orange">Set time</button></form>}
      {mode==='Select players'&&<>
        <div className="fixture-picker-tabs" role="group" aria-label="Player type">
          <button type="button" aria-pressed={playerTab==='registered'} onClick={()=>{setPlayerTab('registered');playerScroll.current?.scrollTo(0,0)}}>Registered players</button>
          <button type="button" aria-pressed={playerTab==='guests'} onClick={()=>{setPlayerTab('guests');playerScroll.current?.scrollTo(0,0)}}>Guests</button>
        </div>
        <p className="fixture-picker-count" role="status"><span>{ids.length} registered</span><span>{guestCount} guests</span><strong>{total}/64</strong></p>
        <div className="fixture-picker-scrollbox">
          <div className="fixture-picker-content" ref={playerScroll} tabIndex={0} aria-label="Player list">
            <div className="fixture-pick-panel" hidden={playerTab!=='registered'}>
              {busy?<DialogSkeleton label="Loading player roster" rows={9}/>:<>
                {error?<p role="alert">{error}</p>:!players.length?<Link href="/admin/players?action=register">Register first player</Link>:<button className="select-roster" disabled={!allSelected&&players.length+guestCount>64} onClick={()=>select(allSelected?[]:players.map(p=>p.id))}>{allSelected?'Clear all':'Select all'}<Users/></button>}
                {players.map(p=><button key={p.id} aria-pressed={ids.includes(p.id)} disabled={!ids.includes(p.id)&&total>=64} onClick={()=>select(ids.includes(p.id)?ids.filter(id=>id!==p.id):[...ids,p.id])}>{ids.includes(p.id)&&<Check/>}{p.firstName} {p.surname}</button>)}
              </>}
            </div>
            <div className="fixture-pick-panel" hidden={playerTab!=='guests'}><GuestPicker roster={guestList} selected={guests} change={setGuests} text={guestText} setText={setGuestText} limit={64-ids.length} blockedNames={players.filter(p=>ids.includes(p.id)).map(p=>p.firstName+' '+p.surname)}/></div>
          </div>
        </div>
        {guestText.trim()&&<p className="fixture-picker-hint" role="status">Add or clear the typed guest names before selecting Done.</p>}
        <button className="orange" disabled={!!guestText.trim()||total>64} onClick={()=>open('')}>Done | <span className="numeric-data">{total}</span></button>
      </>}
    </div></dialog>
    {teamPicker&&participant!=='Singles'&&<TeamRosterPicker kind={participant} initial={teamSelection} cache={teamCache} close={()=>setTeamPicker(false)} done={rows=>{setTeamSelections(old=>({...old,[participant]:rows}));setTeamPicker(false);say('')}}/>}
  </div>
}
