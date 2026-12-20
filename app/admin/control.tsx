'use client';
import {useEffect,useState,useRef} from 'react';
import Link from 'next/link';
import {CalendarDays,Clock3,ChevronRight,ChevronLeft,Check,Users,Plus,Minus,Wallet,Coins,Wine,Landmark,IdCard,Link2,ArrowRight,Network,Trophy,GitFork} from 'lucide-react';
import {readPlayers} from './actions';
import {createFixtures,ledger,recordEntry} from './control-actions';

const categories=['Member subs','Wine bill','Other'];
const formats=['Round robin','Knockout','Both'];
const money=new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'});
const pad=(n:number)=>String(n).padStart(2,'0');
export function Control({refresh}:{refresh:()=>Promise<void>}){
  const [mode,open]=useState('');
  const dialog=useRef<HTMLDialogElement>(null);
  const [name,setName]=useState(''),[date,setDate]=useState(''),[time,setTime]=useState('');
  const [month,setMonth]=useState(new Date());
  const [format,choose]=useState(formats[0]);
  const [boards,setBoards]=useState([1,2,3]);
  const [players,setPlayers]=useState<{id:string;firstName:string;surname:string}[]>([]);
  const [ids,select]=useState<string[]>([]);
  const [entries,setEntries]=useState<Awaited<ReturnType<typeof ledger>>>([]);
  const [category,setCategory]=useState('Other');
  const [busy,setBusy]=useState(false),[message,say]=useState(''),[error,fail]=useState('');
  const key=useRef('');
  const y=month.getFullYear(),m=month.getMonth();
  const entry=mode==='Record payment'||mode==='Add expense';
  useEffect(()=>{
    if(!mode){dialog.current?.close();return;}
    dialog.current?.showModal();
    fail('');
    let current=true;
    key.current=crypto.randomUUID();
    if(mode==='Select players'||['Member subs','Wine bill','Bank transactions'].includes(mode)){
      setBusy(true);
      const load=async()=>{
        if(mode==='Select players'){
          const res=await readPlayers();
          if(!res.ok)throw Error();
          if(current){
            setPlayers(res.players);
            select(prev=>prev.filter(id=>res.players.some(p=>p.id===id)));
          }
        }else{
          const rows=await ledger();
          if(current)setEntries(rows);
        }
      };
      load().catch(()=>{if(current)fail('Could not load records. Reopen to retry.')}).finally(()=>{if(current)setBusy(false)});
    }
    return ()=>{current=false;setBusy(false)};
  },[mode]);
  async function saveFixtures(){
    if(!name.trim()||!date||!time||ids.length<2||ids.length>64||!boards.length)return say('Enter an event name, date and time. Choose 2 to 64 players and at least one board.');
    setBusy(true);say('');
    try{
      const id=await createFixtures(name,date+'T'+time,format,ids,boards);
      if(!id){setBusy(false);return say('Check the details and whether this event already exists.')}
      window.location.assign('/admin/fixtures/'+id);
    }catch{setBusy(false);say('Unable to save. Check Fixtures before retrying.')}
  }
  const rows=entries.filter(e=>mode==='Bank transactions'||e.category===mode);
  return <div className="control-grid">
    <article className="glass setup">
      <img className="sentinel" alt="" src="/guardians/guardian-folded.webp"/>
      <h2>Create fixtures</h2>
      <label>Event name<input placeholder="e.g. Practice night" maxLength={80} value={name} onChange={e=>setName(e.target.value)}/></label>
      <div className="pair">{['Date','Start time'].map((v,i)=><div key={v}>{v}<button onClick={()=>open(v)}>{i?<Clock3/>:<CalendarDays/>}{i?time||'Start time':date?date.split('-').reverse().join('/'):'Select date'}</button></div>)}</div>
      <div>Format<div className="formats">{formats.map((f,i)=>{
        const Icon=[Network,GitFork,Trophy][i];
        return <button key={f} aria-pressed={format===f} onClick={()=>choose(f)}><Icon/>{f}{format===f&&<Check/>}</button>
      })}</div></div>
      <div>Players<button className="select-team" onClick={()=>open('Select players')}>{ids.length?<><Users/><span className="numeric-data">{ids.length}</span> selected</>:<><Users/>Select players</>}<ChevronRight/></button></div>
      <div>Boards<div className="boards-choice">{[1,2,3].map(b=><button key={b} role="checkbox" aria-checked={boards.includes(b)} onClick={()=>setBoards(boards.includes(b)?boards.filter(v=>v!==b):[...boards,b].sort())}><span>{boards.includes(b)&&<Check/>}</span>Board <span className="numeric-data">{b}</span></button>)}</div></div>
      {message&&<p role="status">{message}</p>}
      <button className="orange" disabled={busy} onClick={saveFixtures}>{busy&&!mode?'Creating fixture…':'Create fixtures'} <ArrowRight/></button>
    </article>
    <article className="glass tools"><h2>Players<Users/></h2>
      <Link className="register" href="/admin/players?action=register"><Plus/>Register player</Link>
      <Link href="/admin/players"><IdCard/>Player register<ChevronRight/></Link>
      <Link href="/admin/players?action=links"><Link2/>Manage account links<ChevronRight/></Link>
    </article>
    <article className="glass tools" id="finance"><h2>Finance<Wallet/></h2>
      <div className="pair"><button onClick={()=>open('Record payment')}><Plus/>Record payment</button><button onClick={()=>open('Add expense')}><Minus/>Add expense</button></div>
      {['Member subs','Wine bill','Bank transactions'].map((v,i)=>{const Icon=[Coins,Wine,Landmark][i];return <button key={v} onClick={()=>open(v)}><Icon/>{v}<ChevronRight/></button>})}
    </article>
    <dialog ref={dialog} aria-label={mode} onCancel={e=>{e.preventDefault();if(!busy)open('')}}><div>
      <div className="line"><h2>{mode}</h2><button disabled={busy&&entry} onClick={()=>open('')}>Close</button></div>
      {error&&<p role="alert">{error}</p>}
      {mode==='Date'&&<>
        <div className="line"><button aria-label="Previous month" onClick={()=>setMonth(new Date(y,m-1,1))}><ChevronLeft/></button>{month.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}<button aria-label="Next month" onClick={()=>setMonth(new Date(y,m+1,1))}><ChevronRight/></button></div>
        <div className="days">{'MTWTFSS'.split('').map((v,i)=><b key={i}>{v}</b>)}{Array.from({length:new Date(y,m+1,0).getDate()},(_,i)=>{
          const value=y+'-'+pad(m+1)+'-'+pad(i+1);
          return <button key={i} style={{gridColumn:i?undefined:(new Date(y,m,1).getDay()+6)%7+1}} aria-pressed={date===value} onClick={()=>{setDate(value);open('')}}><span className="numeric-data">{i+1}</span></button>
        })}</div></>}
      {mode==='Start time'&&<form noValidate onSubmit={e=>{e.preventDefault();const t=String(new FormData(e.currentTarget).get('time'));if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(t))return fail('Enter a time such as 19:30.');setTime(t);open('')}}><label>Time | 24 hours<input name="time" inputMode="numeric" onChange={e=>{
        const digits=e.target.value.replace(/\D/g,'').slice(0,4);
        e.target.value=digits.length>2?digits.slice(0,2)+':'+digits.slice(2):digits;
      }} defaultValue={time} placeholder="19:30" maxLength={5}/></label><button className="orange">Set time</button></form>}
      {busy&&!entry?<span role="status" aria-label="Loading" className="skeleton"/>:mode==='Select players'?<>
        {!players.length&&!error&&<Link href="/admin/players?action=register">Register first player →</Link>}
        {players.map(p=><button key={p.id} aria-pressed={ids.includes(p.id)} onClick={()=>select(ids.includes(p.id)?ids.filter(id=>id!==p.id):[...ids,p.id])}>{ids.includes(p.id)&&<Check/>}{p.firstName} {p.surname}</button>)}
        <button className="orange" onClick={()=>open('')}>Done | <span className="numeric-data">{ids.length}</span></button></>:entry?<form noValidate onSubmit={async e=>{
          e.preventDefault();const data=new FormData(e.currentTarget);setBusy(true);
          try{
            if(await recordEntry(key.current,mode,category,String(data.get('note')),String(data.get('amount')).replace(',','.')))open('Bank transactions');
            else fail('Enter a description and positive amount with up to two decimal places.');
          }catch{fail('Check transactions before retrying.')}finally{setBusy(false)}
        }}>
          <div className="formats">{categories.map(c=><button key={c} type="button" aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}</div>
          <label>Player or description<input name="note" maxLength={100}/></label><label>Amount (R)<input name="amount" inputMode="decimal"/></label>
          <button className="orange" disabled={busy}>{busy?'Saving…':mode}</button>
        </form>:['Member subs','Wine bill','Bank transactions'].includes(mode)&&<>
          {!rows.length&&!error&&<p>No entries recorded</p>}
          {rows.map(r=><div className="line" key={r.id}><p>{r.note}<small className="numeric-data">{new Date(r.created).toLocaleDateString('en-GB')} | {r.category}</small></p><strong className="numeric-data">{money.format(r.cents/100)}</strong></div>)}</>}
    </div></dialog>
  </div>
}
