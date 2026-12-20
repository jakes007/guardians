'use client';
import {use,useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {ArrowLeft,LogOut,Radio} from 'lucide-react';
import {join,leave,liveRound,openMatch,record,availableEvents} from '../actions';
import {Tables} from '../../admin/fixtures/table';
import {matches,type Match} from '@/lib/fixtures';
import type {Command} from '@/lib/scoring';
import {Scorer} from '../scorer';
import '../../admin/dashboard.css';
import '../../admin/fixtures/fixtures.css';
import '../board.css';

type Live=NonNullable<Awaited<ReturnType<typeof liveRound>>>;
type EventInfo=Awaited<ReturnType<typeof availableEvents>>[number];

export default function Board({params}:{params:Promise<{eventId:string}>}){
  const {eventId:id}=use(params);
  const [data,setData]=useState<Live|null>(),[info,setInfo]=useState<EventInfo>();
  const [board,choose]=useState(0),[message,say]=useState(''),[busy,setBusy]=useState(false);
  const [paused,pause]=useState('');
  const latest=useRef(0),last=useRef<Live|null>(null),working=useRef(false),polling=useRef(false);
  const refresh=useCallback(async()=>{
    const request=++latest.current;
    const next=await liveRound(id,last.current?.revision);
    if(request!==latest.current)return;
    if(next&&next.revision===last.current?.revision)next.names=last.current.names;
    if(!next&&last.current)say('The round ended or your board session expired.');
    last.current=next;
    if(!next){
      const events=await availableEvents();
      if(request!==latest.current)return;
      const event=events.find(row=>row.id===id);
      setInfo(event);
      choose(old=>event?.boards.includes(old)?old:event?.boards[0]||0);
    }
    setData(next);
  },[id]);
  useEffect(()=>{
    async function poll(){
      if(document.hidden||working.current||polling.current)return;
      polling.current=true;
      try{
        await refresh();
        say(old=>old.startsWith('Connection interrupted')?'':old);
      }catch{say('Connection interrupted. Retrying…')}
      finally{polling.current=false}
    }
    void poll();
    let ticks=0;
    const timer=setInterval(()=>{if(last.current||++ticks%4===0)void poll()},2500);
    document.addEventListener('visibilitychange',poll);
    return ()=>{latest.current++;clearInterval(timer);document.removeEventListener('visibilitychange',poll)};
  },[refresh]);
  async function run(action:()=>Promise<boolean>,failure:string){
    if(working.current)return false;
    working.current=true;latest.current++;setBusy(true);say('');
    try{
      const ok=await action();
      await refresh();
      if(!ok)say(failure);
      return ok;
    }catch{say('Connection interrupted. Retrying…');return false}
    finally{working.current=false;setBusy(false)}
  }
  async function disconnect(){
    if(working.current)return;
    working.current=true;
    latest.current++;
    setBusy(true);
    say('');
    try{
      if(await leave(id)){
        window.location.replace('/home');
        return;
      }
    }catch{}
    working.current=false;
    setBusy(false);
    say('Could not disconnect this board. Tap Leave board to retry.');
  }
  async function select(match:Match){
    if(!data||data.results[match.key])return;
    if(data.claims[match.key]?.mine){pause('');return}
    await run(()=>openMatch(id,data.index,match.key,data.revision),'Board, match or player already in use.');
  }
  const current=data?.current;
  if(!data)return <main className="board-lobby"><section>
    <header><Link href="/board" aria-label="Live fixtures"><ArrowLeft/></Link><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/></header>
    <h1>{info?.name||'Join board'}</h1>
    {message&&<p role="status">{message}</p>}
    {data===undefined?<p>Checking board…</p>:!info?<Link className="event-card" href="/board">View live fixtures</Link>:
      <form onSubmit={e=>{
        e.preventDefault();
        const password=String(new FormData(e.currentTarget).get('password'));
        void run(()=>join(id,board,password),'Check the event password and whether another tablet has joined this board.');
      }}>
        <div className="stations">{info.boards.map(v=><button type="button" key={v} aria-pressed={board===v} onClick={()=>choose(v)}>Board {v}</button>)}</div>
        <label>Event password<input name="password" type="password" autoComplete="off" maxLength={128} required/></label>
        <button className="join" disabled={busy||!board}>Join event</button>
      </form>}
  </section></main>;

  const match=current&&matches(data.r,data.results,data.manual).find(m=>m.key===current.key);
  if(current&&match&&paused!==current.token){
    async function send(command:Command){
      const live=data!,assigned=current!;
      const ok=await run(()=>record(id,live.index,assigned.key,assigned.token,assigned.version,command),
        'Score changed or board unavailable. Check the latest visit.');
      if(ok&&command.type==='exit')pause(assigned.token);
      return ok;
    }
    return <Scorer key={current.token} version={current.version} game={current.game} match={match} round={data.r} names={data.names}
      board={data.board} send={send} busy={busy} message={message}/>;
  }
  return <div className="guardian-admin fx board-page">
    <div className="board-heading">
      <div><h1>{data.name}</h1><span><Radio/> Board {data.board} | Round {data.index+1}</span></div>
      <button disabled={busy} onClick={disconnect}><LogOut/> Leave board</button>
    </div>
    {message&&<p role="status">{message}</p>}
    {current&&match?<button className="orange resume-game" onClick={()=>pause('')}>Resume {data.names[match.a]} vs {data.names[match.b]}</button>:
      <p>Select a match or wait for an admin assignment.</p>}
    <Tables r={data.r} s={data} names={data.names} pick={busy?undefined:select}/>
  </div>
}
