'use client';
import {useEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {beginRouteHandoff} from '../route-handoff';
import {ArrowRight,ChartNoAxesColumn,ChevronLeft,ChevronRight,Delete,House,Maximize,Minimize,RotateCcw,Undo2,Users,X} from 'lucide-react';
import {routes} from '@/lib/scoring';
import {remaining,startTarget,step,reachable,checkVisit,type Race,type Visit} from '@/lib/practice';
import './practice.css';

type Session={board:number;code:string;token:string};
type Panel=''|'group'|'checkout'|'stats'|'restart'|'leave'|'over';
type Attempt={target:number;visits:Visit[];won:boolean};
const digits=['1','2','3','4','5','6','7','8','9','clear','0','back'];
async function send(action:string,session?:Session,extra={}){
  const res=await fetch('/api/practice',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({action,...session,...extra}),signal:AbortSignal.timeout(7000),cache:'no-store'});
  const data=await res.json();
  if(!res.ok)throw Error(data.error||'Could not connect.');
  return data as Race&Session;
}

export default function Practice(){
  const router=useRouter();
  const [players,count]=useState(1),[offset,rotate]=useState(0),[target,setTarget]=useState(startTarget);
  const [visits,setVisits]=useState<Visit[]>([]),[history,record]=useState<Attempt[]>([]);
  const [panel,show]=useState<Panel>(''),[input,enter]=useState(''),[message,say]=useState(''),[problem,error]=useState('');
  const [room,connect]=useState<Session>(),[race,update]=useState<Race>(),[code,type]=useState('');
  const [goHome,leaving]=useState(false);
  const [fullscreen,allowFull]=useState(false);
  const [busy,wait]=useState(false),[offline,lost]=useState(false),[full,expand]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null),lock=useRef(false),level=useRef(startTarget);
  const done=visits.length===3,left=remaining(target,visits),turn=(offset+visits.length)%players+1;
  const thrown=[...history.flatMap(h=>h.visits),...visits];
  const dartsUsed=thrown.reduce((n,v)=>n+v.darts,0);
  const paths=routes(left),route=Object.values(paths)[0];
  const wins=history.filter(h=>h.won),attempts=history.filter(h=>h.target===target).length+1;
  function resetAttempt(){
    setVisits([]);enter('');error('');say('');
  }
  function changeTarget(value:number){
    level.current=value;setTarget(value);resetAttempt();
    if(!value)show('over');
  }
  function unlink(){
    connect(undefined);update(undefined);lost(false);type('');
  }
  function applyRace(data:Race,board:number,completed?:Visit[]){
    update(data);lost(false);
    if(data.target===level.current)return;
    const previous=level.current;
    if(panel==='checkout'||panel==='restart')show('');
    if(data.winner!==board&&visits.length)record(h=>[...h,{target:previous,visits,won:false}]);
    if(data.winner===board){
      record(h=>[...h,{target:previous,visits:completed||[],won:true}]);
    }
    rotate(n=>n+visits.length+Number(data.winner===board));
    changeTarget(data.target);
    say('Board '+data.winner+' closed '+(data.target?data.target-step:previous)+' | Everyone advances');
  }
  // Leaving the page must not strand a board slot while the room is active.
  useEffect(()=>{
    if(!room)return;
    function leave(e:PageTransitionEvent){
      if(!e.persisted)void fetch('/api/practice',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'leave',...room}),keepalive:true}).catch(()=>{});
    }
    window.addEventListener('pagehide',leave);
    return ()=>window.removeEventListener('pagehide',leave);
  },[room]);
  const latest=useRef(applyRace);
  useEffect(()=>{latest.current=applyRace});
  useEffect(()=>{
    if(!room)return;
    let stopped=false,pending=false;
    async function poll(){
      if(!room||pending||document.hidden||lock.current)return;
      pending=true;
      const before=level.current;
      try{
        const data=await send('read',room);
        if(!stopped&&!lock.current&&before===level.current)latest.current(data,room.board);
      }catch(e){
        if(!stopped){
          if(e instanceof Error&&e.message==='Room closed.'){
            unlink();show('');changeTarget(startTarget);record([]);say('Room closed | Local practice');
          }else lost(true);
        }
      }finally{pending=false}
    }
    const timer=setInterval(poll,2200);
    document.addEventListener('visibilitychange',poll);
    window.addEventListener('online',poll);
    return ()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',poll);window.removeEventListener('online',poll)};
  },[room]);
  useEffect(()=>{
    if(panel&&!dialog.current?.open)dialog.current?.showModal();
    if(!panel)dialog.current?.close();
  },[panel]);
  useEffect(()=>{
    allowFull(!!document.fullscreenEnabled);
    const changed=()=>expand(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange',changed);
    return ()=>document.removeEventListener('fullscreenchange',changed);
  },[]);
  async function action(kind:'create'|'join'|'leave'|'finish',completed?:Visit[]){
    if(lock.current)return;
    lock.current=true;wait(true);error('');
    try{
      const data=await send(kind,room,{code:room?.code||code,target,visits:completed});
      if(kind==='leave'){
        unlink();record([]);rotate(0);changeTarget(startTarget);show('');if(goHome)(beginRouteHandoff('/home'),router.push('/home'));
      }else if(kind==='finish'&&room){
        if(data.target===target)throw Error('Check the score and try again.');
        applyRace(data,room.board,completed);

        show(data.target?'':'over');
      }else{
        connect({board:data.board,code:data.code,token:data.token});update(data);
        record([]);rotate(0);changeTarget(data.target);show(data.target?'':'over');
      }
    }catch(e){error(e instanceof Error&&e.name==='Error'?e.message:'Connection interrupted. Try again.')}
    finally{lock.current=false;wait(false)}
  }
  function submit(points:number){
    if(done||!target)return;
    try{checkVisit(left,points)}catch(e){error((e as Error).message);return}
    error('');say('');
    if(points===left){show('checkout');return}
    setVisits([...visits,{points,darts:3}]);enter('');
  }
  function finish(darts:number){
    const all=[...visits,{points:left,darts}];
    if(room){void action('finish',all);return}
    record(h=>[...h,{target,visits:all,won:true}]);rotate(n=>n+all.length);
    show('');changeTarget(reachable(target+step)?target+step:0);
    say(target+' closed in '+(visits.length*3+darts)+' darts');
  }
  function retry(){
    record(h=>[...h,{target,visits,won:false}]);rotate(n=>n+visits.length);resetAttempt();show('');
  }
  function undo(index=visits.length-1){
    if(index<0)return;
    setVisits(visits.slice(0,index));enter('');error('');say('');
  }
  function key(k:string){
    if(busy||!target)return;
    if(k==='fresh'){visits.length?retry():resetAttempt();return}
    if(k==='undo'){undo();return}
    if(done){if(k==='Enter')retry();return}
    if(k==='Enter'){if(input)submit(Number(input));return}
    if(k==='b'){submit(0);return}
    error('');say('');
    if(k==='clear')enter('');
    else if(k==='back')enter(input.slice(0,-1));
    else if(/^\d$/.test(k)&&input.length<3)enter(String(Number(input+k)));
  }
  useEffect(()=>{
    function onKey(e:KeyboardEvent){
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLInputElement)return;
      if(panel){
        if(panel==='checkout'&&!busy&&['1','2','3'].includes(e.key)&&paths[+e.key]){e.preventDefault();finish(+e.key)}
        return;
      }
      if(!/^(\d|Enter|Backspace|Delete|b|B|u|U|f|F)$/.test(e.key))return;
      if(e.key==='Enter'&&e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible')&&!input&&!done)return;
      e.preventDefault();
      key(e.key==='Backspace'?'back':e.key==='Delete'?'clear':e.key.toLowerCase()==='f'?'fresh':e.key.toLowerCase()==='u'?'undo':e.key==='Enter'?'Enter':e.key.toLowerCase());
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  });
  function open(v:Panel){error('');show(v)}
  function close(){if(!busy&&panel!=='over')open('')}
  return <main className="nine"><div className="practice-shell">
    <header><button aria-label="Home" onClick={()=>{leaving(true);room?open('leave'):(beginRouteHandoff('/home'),router.push('/home'))}}><House/></button><h1>Nine darts</h1>
      <button onClick={()=>open('group')}><Users/>{room?'Board '+room.board:players===1?'Solo':'Group '+players}</button>
      <button aria-label="Session stats" onClick={()=>open('stats')}><ChartNoAxesColumn/></button>
      {fullscreen&&<button aria-label="Full screen" onClick={()=>void (full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>error('Full screen unavailable.'))}>{full?<Minimize/>:<Maximize/>}</button>}
    </header>
    <div className="play">
    <section className="score">
      <div className="hero">
        <img src="/guardians/guardian-folded.webp" alt=""/>
        <div className="target">Target <b>{target}</b><span>|</span> Attempt {attempts}</div>
        <strong aria-label="Remaining" aria-live="polite">{left}</strong>
        <div className="route">{done?'Nine darts used':route?route.join('   ·   '):'Double out'}</div>
      </div>
      <div className="progress"><b>{9-3*visits.length} darts left</b>
        <div>{Array.from({length:9},(_,i)=><i key={i} data-used={i<visits.length*3}/>)}</div>
        <span>{players>1?'Player '+turn:'Solo'}</span>
      </div>
      <div className="visits">{[0,1,2].map(i=><button key={i} disabled={!visits[i]} data-current={visits.length===i} onClick={()=>undo(i)} aria-label={'Visit '+(i+1)}>
        <small>{players>1?'Player '+((offset+i)%players+1):'Visit '+(i+1)}</small>
        <b>{visits[i]?.points??(i===visits.length?input||'…':'—')}</b>
        <small>{visits[i]?remaining(target,visits.slice(0,i+1))+' left':(i*3+1)+' to '+(i*3+3)}</small>
      </button>)}</div>
      <div className="strip">{room&&race?<><button onClick={()=>open('group')}>{room.code}</button>{race.wins.map((v,i)=><span key={i} data-mine={room.board===i+1}>B{i+1} <b>{v}</b></span>)}</>:<><span>Closed <b>{wins.length}</b></span><button onClick={()=>open('group')}>Link boards <ArrowRight/></button></>}</div>
    </section>
    <section className="pad">
      <div className="input"><button aria-label="Undo visit" disabled={!visits.length} onClick={()=>undo()}><Undo2/></button>
        <output>{done?'Try again':input||'Score'}</output><button aria-label="Fresh" onClick={()=>key('fresh')}>Fresh</button></div>
      <div className="keys">{digits.map(d=><button key={d} disabled={done} onClick={()=>key(d)} aria-label={d==='back'?'Backspace':d}>{d==='clear'?'Clear':d==='back'?<Delete/>:d}</button>)}</div>
      <div className="submit"><button disabled={done} onClick={()=>submit(0)}>Bust</button>
        <button className="primary" disabled={!done&&!input} onClick={()=>key('Enter')}>{done?'Retry '+target:'Enter'} <ArrowRight/></button></div>
      <div role="status" className="notice">{offline?'Reconnecting…':problem||message||(done?'Retry the same target':room?'Board '+room.board+' | Shared target':'Three darts per visit')}</div>
    </section></div>
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();close()}} aria-label={panel||'Practice'}>
      <div className="pop">
        <div className="line"><h2>{{group:'Practice setup',checkout:'Checkout',stats:'Session stats',restart:'Start over?',leave:'Leave practice?',over:'Ladder complete','':''}[panel]}</h2>
        {panel!=='over'&&<button aria-label="Close" disabled={busy} onClick={close}><X/></button>}</div>
        {panel==='checkout'&&<>
          <p>{left} remaining | How many darts did you use?</p>
          <div className="finish">{[1,2,3].map(n=><button key={n} disabled={busy||!paths[n]} onClick={()=>finish(n)}>{n}<small>{n===1?'dart':'darts'}</small></button>)}</div>
          {busy&&<p>Confirming checkout…</p>}
        </>}
        {panel==='group'&&<>
          <div className="line">Players on this board <button aria-label="Fewer players" disabled={players===1} onClick={()=>count(players-1)}><ChevronLeft/></button><b>{players}</b><button aria-label="More players" disabled={players===20} onClick={()=>count(players+1)}><ChevronRight/></button></div>
          <p>Share nine darts. Throw three each, finish on a double and move up 11. Fresh resets this board only.</p>
          <button className="primary" onClick={close} disabled={busy}>Play on this board <ArrowRight/></button>
          {room?<><strong className="code">{room.code}</strong><p>Board {room.board} | When one board closes, all boards advance.</p>
            <button onClick={()=>{leaving(false);open('leave')}}>{room.board===1?'End shared room':'Disconnect board'}</button></>:
          <><h3>Race up to three boards</h3>
            <button onClick={()=>action('create')} disabled={busy}>Create room at 171</button>
            <form onSubmit={e=>{e.preventDefault();void action('join')}}><input aria-label="Room code" inputMode="numeric" placeholder="Room code" maxLength={8} value={code} onChange={e=>type(e.target.value.replace(/\D/g,''))}/><button disabled={busy||code.length!==8}>Join room</button></form>
            <small>Creating or joining starts a new session. The room ends after three hours.</small></>}
        </>}
        {panel==='stats'&&<>
          <div className="line">Targets closed <b>{room&&race?race.wins[room.board-1]:wins.length}</b></div>
          <div className="line">Highest closed <b>{wins.at(-1)?.target||'—'}</b></div>
          <div className="line">Attempts at {target}<b>{attempts}</b></div>
          <div className="line">Darts used <b>{dartsUsed}</b></div>
          <div className="line">Three-dart average <b>{dartsUsed?(3*thrown.reduce((n,v)=>n+v.points,0)/dartsUsed).toFixed(2):'—'}</b></div>
          <div className="line">Highest visit <b>{thrown.length?thrown.reduce((n,v)=>Math.max(n,v.points),0):'—'}</b></div>
          {room&&race&&race.wins.map((v,i)=><div className="line" key={i}>Board {i+1}<b>{v} wins</b></div>)}
          {!room&&<button onClick={()=>open('restart')}><RotateCcw/>Start again at 171</button>}
          <button className="primary" onClick={close}>Resume</button>
        </>}
        {panel==='restart'&&<><p>This clears your practice stats and returns to 171.</p><button className="primary" onClick={()=>{record([]);rotate(0);changeTarget(startTarget);show('')}}>Restart</button></>}
        {(panel==='leave'||panel==='over')&&<>
          <p>{room?.board===1?'Ending the room stops the race for all boards.':room?'The other boards can keep playing.':'Every reachable target is closed.'}</p>
          <button className="primary" disabled={busy} onClick={()=>{if(room)void action('leave');else{record([]);rotate(0);changeTarget(startTarget);show('')}}}>{busy?'Leaving…':room?.board===1?'End room':room?'Leave room':'Play again'}</button>
          {panel==='leave'&&<button disabled={busy} onClick={close}>Cancel</button>}
        </>}
        {problem&&<small role="alert">{problem}</small>}
      </div>
    </dialog>
  </div></main>;
}
