'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import {beginRouteHandoff} from '../route-handoff';
import {ArrowLeftRight,ArrowRight,ChartNoAxesColumn,ChevronDown,ChevronLeft,ChevronRight,Delete,House,Keyboard,Maximize,Minimize,RotateCcw,Undo2,Users,X} from 'lucide-react';
import {routes} from '@/lib/scoring';
import {remaining,startTarget,step,reachable,checkVisit,practiceTargets,type Race,type Visit} from '@/lib/practice';
import {practiceKeyboardDesktop,readPracticeScoreSide,savePracticeScoreSide,swapPracticeScoreSide,type PracticeScoreSide} from './hero-layout';
import './practice.css';
import {OpenScoreDisplay} from '../score-display/open-display';
import {focusScorerDialog,focusScorerEntry,isScorerControl,isScorerInput,scorerDesktop,canUseScorerDesktopTools,useScorerDesktopTools,useScorerNavigation} from '../scorer-keyboard';
import '../scorer-keyboard.css';

type Session={board:number;code:string;token:string;backend?:'realtime'};
type Panel=''|'group'|'checkout'|'stats'|'restart'|'leave'|'over'|'target'|'help';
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
  const [scoreSide,setScoreSide]=useState<PracticeScoreSide|null>(null);
  useLayoutEffect(()=>{try{setScoreSide(readPracticeScoreSide(window.localStorage))}catch{}},[]);
  function swapHero(){
    const next=swapPracticeScoreSide(scoreSide,window.matchMedia(practiceKeyboardDesktop).matches);
    setScoreSide(next);
    try{savePracticeScoreSide(window.localStorage,next)}catch{}
  }
  const [players,count]=useState(1),[offset,rotate]=useState(0),[target,setTarget]=useState(startTarget);
  const [visits,setVisits]=useState<Visit[]>([]),[history,record]=useState<Attempt[]>([]);
  const [panel,show]=useState<Panel>(''),[input,enter]=useState(''),[message,say]=useState(''),[problem,error]=useState('');
  const [room,connect]=useState<Session>(),[race,update]=useState<Race>(),[code,type]=useState('');
  const [goHome,leaving]=useState(false);
  const [fullscreen,allowFull]=useState(false);
  const [busy,wait]=useState(false),[offline,lost]=useState(false),[full,expand]=useState(false);
  const dialog=useRef<HTMLDialogElement>(null),lock=useRef(false),level=useRef(startTarget);
  const desktopTools=useScorerDesktopTools();
  useEffect(()=>{if(!desktopTools&&panel==='help')show('')},[desktopTools,panel]);
  useScorerNavigation('[data-scorer-navigation=practice]');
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
    let stopped=false,pending=false,failures=0,retryAt=0;
    async function poll(force=false){
      if(!room||pending||document.hidden||lock.current||!force&&Date.now()<retryAt)return;
      pending=true;
      const before=level.current;
      try{
        const data=await send('read',room);failures=0;retryAt=0;
        if(!stopped&&!lock.current&&before===level.current)latest.current(data,room.board);
      }catch(e){
        if(!stopped){
          if(e instanceof Error&&e.message==='Room closed.'){
            unlink();show('');changeTarget(startTarget);record([]);say('Room closed | Local practice');
          }else {lost(true);retryAt=Date.now()+Math.min(60000,2200*2**Math.min(++failures,5))}
        }
      }finally{pending=false}
    }
    const timer=setInterval(()=>void poll(),2200);const wake=()=>{if(!document.hidden)void poll(true)};
    document.addEventListener('visibilitychange',wake);
    window.addEventListener('online',wake);
    return ()=>{stopped=true;clearInterval(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake)};
  },[room]);
  useEffect(()=>{
    if(panel&&!dialog.current?.open){dialog.current?.showModal();if(panel==='target'){const selected=dialog.current?.querySelector<HTMLButtonElement>('.target-choices [aria-pressed=true]');selected?.focus({preventScroll:true});selected?.scrollIntoView({block:'nearest',inline:'nearest'})}}
    if(!panel)dialog.current?.close();
    else focusScorerDialog(dialog.current,panel==='target'?'.target-choices [aria-pressed=true]':panel==='checkout'?'.finish button':panel==='over'?'.primary':'button[aria-label=Close]');
  },[panel]);
  useEffect(()=>{
    const el=dialog.current,active=document.activeElement;
    if(!busy&&el?.open&&(!active||active===el||!el.contains(active)||active.matches(':disabled')))focusScorerDialog(el,panel==='checkout'?'.finish button':undefined);
  },[busy,panel]);
  useEffect(()=>{
    allowFull(!!document.fullscreenEnabled);
    const changed=()=>expand(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange',changed);
    return ()=>document.removeEventListener('fullscreenchange',changed);
  },[]);
  async function action(kind:'create'|'join'|'leave'|'finish',completed?:Visit[],roomTarget?:number){
    if(lock.current)return;
    lock.current=true;wait(true);error('');
    try{
      const data=await send(kind,room,{code:room?.code||code,target,visits:completed,...(kind==='create'?{roomTarget:roomTarget??target}:{})});
      if(kind==='leave'){
        unlink();record([]);rotate(0);changeTarget(startTarget);show('');if(goHome)(beginRouteHandoff('/home'),router.push('/home'));
      }else if(kind==='finish'&&room){
        if(data.target===target)throw Error('Check the score and try again.');
        applyRace(data,room.board,completed);

        show(data.target?'':'over');
      }else{
        connect({board:data.board,code:data.code,token:data.token,backend:data.backend});update(data);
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
      if(e.defaultPrevented||e.isComposing||e.repeat||e.altKey||isScorerInput(e.target))return;
      if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!panel&&!busy){e.preventDefault();if(input)enter('');else undo();return}
      if(e.ctrlKey||e.metaKey)return;
      if(panel){
        if(panel==='checkout'&&!busy&&['1','2','3'].includes(e.key)&&paths[+e.key]){e.preventDefault();finish(+e.key)}
        return;
      }
      const desktop=window.matchMedia(scorerDesktop).matches,letter=e.key.toLowerCase();
      if(desktop&&!busy){
        if(e.key==='?'&&canUseScorerDesktopTools()){e.preventDefault();open('help');return}
        if(letter==='s'){e.preventDefault();open('stats');return}
        if(letter==='g'||letter==='m'){e.preventDefault();open('group');return}
        if(letter==='t'&&!room&&target){e.preventDefault();open('target');return}
        if(e.key==='Escape'&&input){e.preventDefault();enter('');return}
      }
      if(!/^(\d|Enter|Backspace|Delete|b|B|u|U|f|F)$/.test(e.key))return;
      if(e.key==='Enter'&&(desktop?isScorerControl(e.target):e.target instanceof HTMLButtonElement&&e.target.matches(':focus-visible')&&!input&&!done))return;
      e.preventDefault();
      if(desktop&&/^\d$/.test(e.key))focusScorerEntry('[data-scorer-navigation=practice]');
      key(e.key==='Backspace'?'back':e.key==='Delete'?'clear':e.key.toLowerCase()==='f'?'fresh':e.key.toLowerCase()==='u'?'undo':e.key==='Enter'?'Enter':e.key.toLowerCase());
    }
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  });
  function chooseTarget(next:number){
    if(room||busy||!practiceTargets.includes(next))return;
    if(next===target){show('');return}
    // Preserve recorded visits as an unsuccessful attempt rather than clearing
    // session statistics or accidentally affecting a shared room.
    if(visits.length){record(h=>[...h,{target,visits,won:false}]);rotate(n=>n+visits.length)}
    changeTarget(next);show('');say('Target '+next+' selected');
  }
  function open(v:Panel){error('');show(v)}
  function close(){if(!busy&&panel!=='over')open('')}
  return <main className="nine" data-scorer-navigation="practice" tabIndex={-1}><div className="practice-shell">
    <header><button aria-label="Home" onClick={()=>{leaving(true);room?open('leave'):(beginRouteHandoff('/home'),router.push('/home'))}}><House/></button><h1>Niners</h1>
      <button onClick={()=>open('group')}><Users/>{room?'Board '+room.board:players===1?'Solo':'Group '+players}</button>
      <OpenScoreDisplay enabled={desktopTools} scope='practice' snapshot={{kind:'practice',title:room?'Niners | Board '+room.board:'Niners',status:offline?'Reconnecting':!target?'Ladder complete':done?'Attempt complete':'Practice',target,left,attempt:attempts,darts:Math.max(0,9-3*visits.length),closed:room&&race?race.wins[room.board-1]:wins.length,player:players>1?'Player '+turn:'Solo',visits:[0,1,2].map(i=>visits[i]?.points??null),checkout:done?[]:route??[]}}/>
      <button aria-label="Session stats" aria-keyshortcuts="S" onClick={()=>open('stats')}><ChartNoAxesColumn/></button>{desktopTools&&<button type="button" className="scorer-key-help scorer-desktop-option" aria-label="Keyboard controls" title="Keyboard controls (?)" aria-keyshortcuts="?" onClick={()=>open('help')}><Keyboard aria-hidden="true"/></button>}
      {fullscreen&&<button aria-label="Full screen" onClick={()=>void (full?document.exitFullscreen():document.documentElement.requestFullscreen()).catch(()=>error('Full screen unavailable.'))}>{full?<Minimize/>:<Maximize/>}</button>}
    </header>
    <div className="play">
    <section className="score">
      <div className="hero" data-score-side={scoreSide??undefined}>
        <button type="button" className="hero-swap" aria-label={scoreSide?'Swap score and knight, score on the '+scoreSide:'Swap score and knight'} title="Swap score and knight" onClick={swapHero}><ArrowLeftRight aria-hidden="true"/></button>
        <img src="/guardians/guardian-folded.webp" alt=""/>
        <button type="button" className="target target-select" aria-label={(room?'Shared target ':'Choose target, current ')+target+', attempt '+attempts} aria-haspopup={room?undefined:'dialog'} disabled={!!room||busy||!target} onClick={()=>open('target')}>
          <span className="target-value">Target <b>{target}</b>{!room&&<ChevronDown aria-hidden="true"/>}</span><span className="target-divider" aria-hidden="true">|</span><span className="target-attempt">Attempt {attempts}</span>
        </button>
        <strong aria-label="Remaining" aria-live="polite">{left}</strong>
        <div className="route">{done?'Nine darts used':route?route.join('   ·   '):'Double out'}</div>
      </div>
      <div className="progress"><b>{9-3*visits.length} darts left</b>
        <div>{Array.from({length:9},(_,i)=><i key={i} data-used={i<visits.length*3}/>)}</div>
        <span>{players>1?'Player '+turn:'Solo'}</span>
      </div>
      <div className="visits">{[0,1,2].map(i=><button key={i} disabled={!visits[i]} data-current={visits.length===i} onClick={()=>undo(i)} aria-label={'Visit '+(i+1)}>
        <span className="visit-label">{players>1?'Player '+((offset+i)%players+1):'Visit '+(i+1)}</span>
        <b className="visit-score numeric-data">{visits[i]?.points??(i===visits.length?input||'…':'—')}</b>
      </button>)}</div>
      <div className="strip">{room&&race?<><button onClick={()=>open('group')}>{room.code}</button>{race.wins.map((v,i)=><span key={i} data-mine={room.board===i+1}>B{i+1} <b>{v}</b></span>)}</>:<><span className="closed-count">Closed visits = <b className="numeric-data">{wins.length}</b></span><button type="button" className="link-boards" onClick={()=>open('group')}>Link boards <ArrowRight aria-hidden="true"/></button></>}</div>
    </section>
    <section className="pad">
      <div className="input"><button aria-label="Undo visit" disabled={!visits.length} onClick={()=>undo()}><Undo2/></button>
        <output>{done?'Try again':input||'Score'}</output></div>
      <div className="keys">{digits.map(d=><button key={d} disabled={done} onClick={()=>key(d)} aria-label={d==='back'?'Backspace':d}>{d==='clear'?'Clear':d==='back'?<Delete/>:d}</button>)}</div>
      <div className="submit"><button type="button" aria-label="Fresh" disabled={busy||!target} onClick={()=>key('fresh')}>Fresh</button>
        <button className="primary" disabled={!done&&!input} onClick={()=>key('Enter')}>{done?'Retry '+target:'Enter'} <ArrowRight/></button></div>
      <div role="status" className="notice">{offline?'Reconnecting…':problem||message||(done?'Retry the same target':room?'Board '+room.board+' | Shared target':'Three darts per visit')}</div>
    </section></div>
    <dialog ref={dialog} className={panel==='target'?'target-picker':undefined} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(panel==='target'&&e.target===e.currentTarget)close()}} aria-label={panel==='target'?'Choose practice target':panel||'Practice'}>
      <div className="pop">
        <div className="line"><h2>{{group:'Practice setup',checkout:'Checkout',stats:'Session stats',restart:'Start over?',leave:'Leave practice?',over:'Ladder complete',target:'Choose target',help:'Keyboard controls','':''}[panel]}</h2>
        {panel!=='over'&&<button aria-label="Close" disabled={busy} onClick={close}><X/></button>}</div>
        {panel==='target'&&<>
          {visits.length>0||input?<p>Choosing a different target starts a new attempt. Recorded visits stay in your session stats.</p>:<p>Select your starting target.</p>}
          <div className="target-choices" role="group" aria-label="Practice targets">
            {practiceTargets.map(value=><button key={value} aria-pressed={value===target} onClick={()=>chooseTarget(value)}>{value}</button>)}
          </div>
          <button onClick={close}>Cancel</button>
        </>}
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
            <button onClick={()=>action('create',undefined,target)} disabled={busy||!target}>Create room at {target||startTarget}</button>
            {target!==startTarget&&<button onClick={()=>action('create',undefined,startTarget)} disabled={busy}>Create room from {startTarget}</button>}
            <form onSubmit={e=>{e.preventDefault();if(code.length===4)void action('join')}}><input aria-label="Room code" inputMode="numeric" placeholder="4-digit code" maxLength={4} value={code} onChange={e=>type(e.target.value.replace(/\D/g,'').slice(0,4))}/><button disabled={busy||code.length!==4}>Join room</button></form>
            <small>Creating or joining starts a new session. The room ends after three hours.</small></>}
        </>}
        {panel==='stats'&&<>
          <div className="line">Targets closed <b>{room&&race?race.wins[room.board-1]:wins.length}</b></div>
          <div className="line">Highest closed <b>{(wins.length?Math.max(...wins.map(w=>w.target)):0)||'—'}</b></div>
          <div className="line">Attempts at {target}<b>{attempts}</b></div>
          <div className="line">Darts used <b>{dartsUsed}</b></div>
          <div className="line">Three-dart average <b>{dartsUsed?(3*thrown.reduce((n,v)=>n+v.points,0)/dartsUsed).toFixed(2):'—'}</b></div>
          <div className="line">Highest visit <b>{thrown.length?thrown.reduce((n,v)=>Math.max(n,v.points),0):'—'}</b></div>
          {room&&race&&race.wins.map((v,i)=><div className="line" key={i}>Board {i+1}<b>{v} wins</b></div>)}
          {!room&&<button onClick={()=>open('restart')}><RotateCcw/>Start again at 171</button>}
          <button className="primary" onClick={close}>Resume</button>
        </>}
        {panel==='help'&&<><p>Use the keyboard throughout Niners.</p><div className="scorer-key-list">{[['Tab / arrows','Move focus'],['Enter / Space','Activate focused button'],['0–9, Enter','Enter and submit score'],['Backspace / Delete','Remove digit / clear'],['U / Ctrl+Z','Undo visit'],['B','Zero visit (0)'],['F','Fresh attempt'],['1 / 2 / 3','Darts used in checkout'],['T','Choose target'],['G / M','Practice setup'],['S','Session stats'],['Esc','Cancel / close'],['?','Keyboard controls']].map(([key,label])=><div key={key}><kbd>{key}</kbd><span>{label}</span></div>)}</div><button className="primary" onClick={close}>Resume</button></>}
        {panel==='restart'&&<><p>This clears your practice stats and returns to 171.</p><button className="primary" onClick={()=>{record([]);rotate(0);changeTarget(startTarget);show('')}}>Restart</button></>}
        {(panel==='leave'||panel==='over')&&<>
          <p>{room?.board===1?'Ending the room stops the race for all boards.':room?'The other boards can keep playing.':'You reached the final target of the ladder.'}</p>
          <button className="primary" disabled={busy} onClick={()=>{if(room)void action('leave');else{record([]);rotate(0);changeTarget(startTarget);show('')}}}>{busy?'Leaving…':room?.board===1?'End room':room?'Leave room':'Play again'}</button>
          {panel==='leave'&&<button disabled={busy} onClick={close}>Cancel</button>}
        </>}
        {problem&&<small role="alert">{problem}</small>}
      </div>
    </dialog>
  </div></main>;
}
