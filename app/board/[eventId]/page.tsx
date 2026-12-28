'use client';
import {LiveReadGate} from '@/app/live-read-gate';

import {navigateDocument} from '@/app/route-handoff';
import {use,useCallback,useEffect,useRef,useState} from 'react';
import Link from '@/app/page-link';
import {ArrowLeft,LogOut,Radio} from 'lucide-react';
import {join,leave,liveRound,openMatch,record,availableEvents} from '../connection';
import {Tables} from '../../admin/fixtures/table';
import {matches,type Match} from '@/lib/fixtures';
import {applyCommand,tally,type Command} from '@/lib/scoring';
import {Scorer} from '../scorer';
import {useScorerNavigation} from '../../scorer-keyboard';
import '../../scorer-keyboard.css';
import '../../admin/dashboard.css';
import '../../admin/fixtures/fixtures.css';
import '../board.css'; import {Bone} from '../../route-skeleton';

type Live=NonNullable<Awaited<ReturnType<typeof liveRound>>>;
type EventInfo=Awaited<ReturnType<typeof availableEvents>>[number];
type Review={live:Live;assigned:NonNullable<Live['current']>;match:Match};

export default function Board({params}:{params:Promise<{eventId:string}>}){
  useScorerNavigation('[data-scorer-navigation=board]');
  const {eventId:id}=use(params);
  const [data,setData]=useState<Live|null>(),[info,setInfo]=useState<EventInfo>();
  const [board,choose]=useState(0),[message,say]=useState(''),[busy,setBusy]=useState(false);
  const [otherBoard,setOtherBoard]=useState(0);
  const [leaving,setLeaving]=useState(false),[resuming,setResuming]=useState(false);
  const [review,setReview]=useState<Review>();
  const [deferredToken,setDeferredToken]=useState<string>();
  const reviewing=useRef(false),finishCandidate=useRef<Review|null>(null);
  const retainReview=useCallback((snapshot:Review)=>{reviewing.current=true;finishCandidate.current=null;setReview(snapshot)},[]);

  const [interrupted,setInterrupted]=useState(false);
  const last=useRef<Live|null>(null),working=useRef(false);
  const pending=useRef<AbortController|null>(null);
  const uncertain=useRef<{token:string;version:number}|null>(null);
  const failures=useRef(0);
  const lastSaved=useRef(0);
  const refresh=useCallback(async()=>{
    pending.current?.abort();
    const controller=new AbortController();
    pending.current=controller;
    const {signal}=controller;
    try{
      const requested=Number(new URLSearchParams(window.location.search).get('board'));
      const session=await liveRound(id,last.current?.revision,signal);
      // Never open a different board's scorer when following a specific join link.
      const next=session&&!last.current&&[1,2,3].includes(requested)&&requested!==session.board?null:session;
      if(signal.aborted)return;
      if(next&&next.revision===last.current?.revision)next.names=last.current.names;
      if(!next&&!reviewing.current){
        const events=await availableEvents(signal,id);
        if(signal.aborted)return;
        if(last.current)say('The round ended or your board session expired.');
        const event=events.find(row=>row.id===id);
        setInfo(event);
        setOtherBoard(session?.board||0);
        choose(old=>event?.boards.includes(old)?old:event?.boards.includes(requested)?requested:event?.boards[0]||0);
      }
      const check=uncertain.current;
      if(check&&next?.current?.token===check.token&&next.current.version===check.version){
        say('Change not confirmed. Check the score and try again.');
      }
      const candidate=finishCandidate.current;
      if(candidate&&next?.roundId===candidate.live.roundId){
        const saved=next.results[candidate.assigned.key],expected=tally(candidate.assigned.game,candidate.live.r,candidate.match);
        if(saved&&saved.a===expected.legs[0]&&saved.b===expected.legs[1]&&saved.avgA===expected.averages[0]&&saved.avgB===expected.averages[1])retainReview(candidate);
        else finishCandidate.current=null;
      }
      uncertain.current=null;
      last.current=next;
      setData(next);
      failures.current=0;
      setInterrupted(false);
    }catch{
      if(!signal.aborted&&(++failures.current>=2||!last.current||working.current||!navigator.onLine))setInterrupted(true);
    }finally{
      if(pending.current===controller)pending.current=null;
    }
  },[id,retainReview]);
  const retry=useCallback(()=>{
    if(!working.current&&!document.hidden)return refresh();
  },[refresh]);
  useEffect(()=>{
    retry();
    let ticks=0,checking=false,stopped=false;
    const gate=new LiveReadGate();
    const timer=setInterval(async()=>{
      if(stopped||checking||working.current||document.hidden||pending.current||!last.current&&!failures.current)return;
      if(!failures.current&&last.current?.current&&!reviewing.current&&Date.now()-lastSaved.current<5000)return;
      const interval=last.current?.current&&!last.current.current.paused&&!reviewing.current?3:1;
      if(!failures.current&&++ticks%interval!==0)return;
      checking=true;
      try{
        const ticket=await gate.check(reviewing.current?20000:15000);
        if(!ticket||stopped||working.current||document.hidden||pending.current)return;
        await retry();
        if(failures.current)gate.failure();else gate.success(ticket);
      }finally{checking=false}
    },2500);
    function offline(){setInterrupted(true)}
    document.addEventListener('visibilitychange',retry);
    window.addEventListener('pageshow',retry);
    window.addEventListener('online',retry);
    window.addEventListener('offline',offline);
    return ()=>{
      stopped=true;pending.current?.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange',retry);
      window.removeEventListener('pageshow',retry);
      window.removeEventListener('online',retry);
      window.removeEventListener('offline',offline);
    };
  },[retry]);
  async function run(action:()=>Promise<boolean>,failure:string,accepted?:Live,confirmed?:()=>void){
    if(working.current)return false;
    working.current=true;
    pending.current?.abort();
    setBusy(true);
    say('');
    let ok=false;
    try{
      try{
        ok=await action();
        if(!ok)say(failure);
      }catch{
        const current=last.current?.current;
        if(current)uncertain.current={token:current.token,version:current.version};
        else say('Check the board before trying again.');
        setInterrupted(true);
      }
      if(ok)confirmed?.();
      if(ok&&accepted){lastSaved.current=Date.now();last.current=accepted;setData(accepted)}else await refresh();
      return ok;
    }finally{working.current=false;setBusy(false)}
  }
  async function disconnect(){
    if(working.current)return;
    working.current=true;
    pending.current?.abort();
    setBusy(true);
    say('');
    try{
      setLeaving(true);
      if(await leave(id)){
        navigateDocument('/board/'+id+'/fixtures',true);
        return;
      }
    }catch{setInterrupted(true)}
    working.current=false;
    setBusy(false);
    setLeaving(false);say('Could not disconnect this board. Tap Leave board to retry.');
  }
  const recovery=interrupted?<div className="board-recovery" role="status">
    <span>Reconnecting to board…</span>
    <button disabled={busy} onClick={retry}>Retry now</button>
    <a href="/home">Home</a>
  </div>:null;
  async function select(match:Match){
    if(!data||data.results[match.key])return;
    if(data.claims[match.key]?.mine)return resume();
    await run(()=>openMatch(id,data.index,match.key,data.revision),'Board, match or player already in use.');
  }
  const current=data?.current;
  function exitReview(){
    reviewing.current=false;
    setDeferredToken(last.current?.current?.token);
    setReview(undefined);
    if(!last.current){navigateDocument('/board/'+id+'/fixtures',true);return}
    void refresh();
  }
  if(review){const {live,assigned,match}=review;return <Scorer key={assigned.token} version={assigned.version} game={assigned.game} match={match} round={live.r} names={live.names} board={live.board} lineups={live.lineups??undefined} statsEvent={{id,roundIndex:live.index,gameId:live.roundId+match.key,revision:live.revision}} review onReviewExit={exitReview} send={async()=>false} busy={false} message="" recovery={null}/>}
  if(!data)return <main className="board-lobby" data-scorer-navigation="board" tabIndex={-1}><section>
    <header><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/><Link href={'/board/'+id+'/fixtures'} aria-label="Live fixtures"><ArrowLeft/></Link></header>
    <h1>{info?.name||'Join board'}</h1>
    {recovery}
    {message&&<p role="status">{message}</p>}
    {data===undefined?<div className="route-client-data" role="status" aria-busy="true" aria-label="Checking board"><div className="stations" aria-hidden="true">{[1,2,3].map(n=><Bone key={n} height={52}/>)}</div><Bone width="42%"/><Bone height={52}/><Bone height={48}/></div>:!info?<Link className="event-card" href="/board">View live fixtures</Link>:
      otherBoard?<><p>This device is assigned to Board {otherBoard}. Leave that board before switching.</p>
        <a className="event-card" href={'/board/'+id}>Return to Board {otherBoard}</a></>:
      <form onSubmit={e=>{
        e.preventDefault();
        const password=String(new FormData(e.currentTarget).get('password'));
        void run(async()=>{
          const ok=await join(id,board,password);
          if(ok)window.history.replaceState(null,'','/board/'+id);
          return ok;
        },'Check the event password and whether another tablet has joined this board.');
      }}>
        <div className="stations">{info.boards.map(v=><button type="button" key={v} aria-pressed={board===v} onClick={()=>choose(v)}>Board {v}</button>)}</div>
        <label>Event password<input name="password" type="password" autoComplete="off" maxLength={128} required/></label>
        <button className="join" disabled={busy||!board}>{busy?'Joining…':'Join event'}</button>
      </form>}
  </section></main>;

  const match=current&&matches(data.r,data.results,data.manual).find(m=>m.key===current.key);
  async function resume(){
    if(working.current)return;
    if(current&&!current.paused){setDeferredToken(undefined);return}
    if(data&&current?.paused){
      setResuming(true);
      try{return await run(()=>record(id,data.index,current.key,current.token,current.version,{type:'resume'}),'Unable to resume. Check the board.')}
      finally{setResuming(false)}
    }
  }
  if(current&&match&&!current.paused&&current.token!==deferredToken){
    async function send(command:Command){
      const live=data!,assigned=current!;
      // The server applies the same command against the exact token and version.
      let preview:Live|undefined;
      if(command.type==='visit'){
        const game=applyCommand(assigned.game,command,live.r,match!);
        preview={...live,current:{...assigned,game,version:assigned.version+1}};
        setData(preview);
      }
      const snapshot=command.type==='finish'?{live,assigned,match:match!}:undefined;
      if(snapshot)finishCandidate.current=snapshot;
      return run(()=>record(id,live.index,assigned.key,assigned.token,assigned.version,command),
        'Score changed or board unavailable. Check the latest visit.',preview,snapshot?()=>retainReview(snapshot):undefined);
    }
    return <Scorer key={current.token} version={current.version} game={current.game} match={match} round={data.r} names={data.names}
      board={data.board} lineups={data.lineups??undefined} statsEvent={{id,roundIndex:data.index,gameId:data.roundId+match.key,revision:data.revision}} send={send} busy={busy||interrupted} message={message} recovery={recovery}/>;
  }
  return <div className="guardian-admin fx board-page" data-scorer-navigation="board" tabIndex={-1}>
    <div className="board-heading">
      <div><h1>{data.name}</h1><span><Radio/> Board {data.board} | Round {data.index+1}</span></div>
      <button disabled={busy} onClick={disconnect}><LogOut/> {leaving?'Leaving…':'Leave board'}</button>
    </div>
    {recovery}
    {message&&<p role="status">{message}</p>}
    {current&&match?<button className="orange resume-game" disabled={busy||interrupted} aria-busy={resuming||undefined} aria-label={resuming?'Resuming match':undefined} onClick={resume}><span className="resume-label" aria-hidden={resuming||undefined}>{current.paused?'Resume':'Open match'} {data.names[match.a]} vs {data.names[match.b]}</span>{resuming&&<span className="resume-pending"><i className="loading-ring" aria-hidden="true"/>Resuming…</span>}</button>:
      <p>Select a match or wait for an admin assignment.</p>}
    <Tables r={data.r} s={data} names={data.names} lineups={data.lineups??undefined} participantLabel={data.r.doubles?'Pair':undefined} showPickLoading pick={busy||interrupted?undefined:select}/>
  </div>
}
