'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {Ban,ChartNoAxesColumn,CornerDownLeft,Delete,Ellipsis,Keyboard,LogOut,Trophy,Undo2} from 'lucide-react';
import type {Round,Names,Match} from '@/lib/fixtures';
import {applyCommand,routes,tally,matchTons,scoreboardWinner,validThrowOrder,memberFor,type Game,type Command} from '@/lib/scoring';
import {MatchLegStrip,PairIdentity} from './pair-members';
import {CheckoutVisit,DartCount} from './dart-count';
import {LegStats} from '../watch/leg-stats';
import {useStatsDismiss} from '../watch/stats-dismiss';
import {reviewFrames} from './connection';
import {OpenScoreDisplay} from '../score-display/open-display';
import {frameFromRows,combineFrames,type StatsFrame} from '@/lib/match-stats';
import {MAX_DISPLAY_LEGS,type DisplayStatsFrame} from '../score-display/protocol';
import './scorer.css';
import {focusScorerDialog,focusScorerEntry,isScorerControl,isScorerInput,scorerDesktop,canUseScorerDesktopTools,useScorerDesktopTools,useScorerNavigation} from '../scorer-keyboard';
import '../scorer-keyboard.css';

type Props={
  version:number;game:Game;match:Match;round:Round;names:Names;board:number;lineups?:Record<string,string[]>;
  send:(command:Command)=>Promise<boolean>;busy:boolean;message:string;recovery:React.ReactNode;
  review?:boolean;onReviewExit?:()=>void;
  statsEvent?:{id:string;roundIndex:number;gameId:string;revision:number};
};

export function Scorer({version,game,match,round,names,board,send,busy,message,recovery,statsEvent,lineups,review=false,onReviewExit}:Props){
  const [digits,input]=useState(''),[editing,edit]=useState<number|null>(null);
  const [panel,show]=useState<'menu'|'swap'|'stats'|'checkout'|'lineup'|'help'|''>('');
  const [first,setFirst]=useState<number[]>(game.order??[0,0]),[starter,setStarter]=useState(game.starter);
  const [pending,setPending]=useState('');
  const [error,warn]=useState('');
  const [displayPrior,setDisplayPrior]=useState<Record<number,StatsFrame>>({});
  const history=useRef<HTMLElement>(null),dialog=useRef<HTMLDialogElement>(null),sending=useRef(false);
  const players=[names[match.a],names[match.b]];
  const members=round.doubles&&lineups?[lineups[match.a],lineups[match.b]]:undefined;
  const setup=!!members&&!validThrowOrder(game.order),orderPanel=setup||panel==='lineup';
  const throwName=(side:number,visit:number)=>members?.[side]?.[memberFor(game,visit)??0]??players[side];
  const score=tally(game,round,match);
  const tons=matchTons(game);
  const {left,legs,winner,rows,finished,rule}=score;
  const displayLeg=game.legs[0]+game.legs[1]+1;
  // Only exact existing score rows; never event IDs, tokens or history requests.
  const displayFrame=useMemo(()=>frameFromRows(rows,left,round.game),[game,round,match]);
  const displayStats=useMemo(()=>{
    if(displayLeg>MAX_DISPLAY_LEGS)return undefined;
    const localFrames=Array.from({length:displayLeg},(_,i)=>i===displayLeg-1?displayFrame:displayPrior[i+1]??null);
    // Allocate visit rows newest-first; all locally captured metrics remain exact.
    let budget=4000;
    const safeFrame=(f:StatsFrame):DisplayStatsFrame=>{const limit=Math.min(500,budget);const retained=limit?f.rows.slice(-limit):[];budget-=retained.length;return {...f,...(retained.length<f.rows.length?{truncated:true as const}:{}),rows:retained.map(row=>({player:row.player,...(row.member===undefined?{}:{member:row.member}),value:row.value,remaining:row.remaining,count:row.count}))}};
    const combined=localFrames.every(Boolean)?combineFrames(localFrames as StatsFrame[]):null;
    const frames=localFrames.slice().reverse().map(f=>f?safeFrame(f):null).reverse();
    return {currentLeg:displayLeg,frames,match:combined?safeFrame(combined):null,...(members?{members}:{}),totalDarts:score.totalDarts,averages:score.averages,totalTons:tons};
  },[game,round,match,displayFrame,displayPrior,lineups]);
  const outcome=scoreboardWinner(legs,left,game.checkout,finished);
  const index=editing??rows.length;
  const player=(game.starter+index)%2;
  const remaining=rows[index]?rows[index].remaining+rows[index].value:left[player];
  const paths=routes(remaining,round.doubleIn&&remaining===round.game);
  const hint=Object.values(paths)[0];
  const result=winner>=0;
  const awaitingResult=result&&!review;
  const nextSide=(game.starter+rows.length)%2;
  const starterKnown=!setup&&(game.starter===0||game.starter===1);
  const displayedMember=(side:number)=>result?(rows.slice().reverse().find(row=>row.player===side)?.member??game.order?.[side]):memberFor(game,rows.length+(nextSide===side?0:1));
  const title=orderPanel?'Choose throwing order':panel==='swap'?'Swap all scores':awaitingResult?(score.draw?'Match drawn':players[winner]+(finished?' wins the match':' wins the leg')):
    panel==='checkout'?'Checkout':panel==='stats'?'Match and leg stats':panel==='help'?'Keyboard controls':'Match options';
  const desktopTools=useScorerDesktopTools();
  useEffect(()=>{if(!desktopTools&&panel==='help')show('')},[desktopTools,panel]);
  useScorerNavigation('[data-scorer-navigation=match]');

  const dismissStats=panel==='stats'&&!awaitingResult&&!setup;
  const statsDismiss=useStatsDismiss(dismissStats,()=>show(''));
  useEffect(()=>{
    const el=dialog.current;
    el?.setAttribute('closedby',dismissStats?'any':'closerequest');
    if((panel||awaitingResult||setup)&&!el?.open)el?.showModal();
    else if(!panel&&!awaitingResult&&!setup)el?.close();
    if(el?.open){
      const preferred=orderPanel?'button[aria-pressed=true]':panel==='swap'?'.choices button:last-child':awaitingResult?'.choices .primary':panel==='checkout'?'.choices .dart':panel==='stats'?'button[aria-pressed=true]':panel==='menu'?'.choices .primary':undefined;
      focusScorerDialog(el,preferred);
    }
  },[panel,awaitingResult,setup,dismissStats,orderPanel]);
  useEffect(()=>{
    const el=dialog.current,active=document.activeElement;
    if(!busy&&el?.open&&(!active||active===el||!el.contains(active)||active.matches(':disabled'))){
      focusScorerDialog(el,awaitingResult&&panel!=='swap'?'.choices .primary':panel==='checkout'?'.choices .dart':undefined);
    }
  },[busy,awaitingResult,panel]);
  useEffect(()=>{
    const el=history.current;
    if(el&&editing===null)el.scrollTop=el.scrollHeight;
  },[rows.length,editing]);
  useEffect(()=>{
    if(!error)return;
    const timer=setTimeout(()=>warn(''),3500);
    return ()=>clearTimeout(timer);
  },[error]);

  function clear(){
    edit(null);input('');show('');warn('');
  }
  useEffect(()=>{clear()},[version]);
  async function execute(command:Command){
    if(review||busy||sending.current)return;
    sending.current=true;setPending(command.type);
    try{const ok=await send(command);if(ok&&command.type==='next')setDisplayPrior(old=>({...old,[displayLeg]:displayFrame}));if(ok&&command.type==='swap')setDisplayPrior({});if(!ok||command.type!=='visit')clear()}finally{sending.current=false;setPending('')}
  }
  function submit(value:number,darts=0){
    if(busy||sending.current||result||setup)return;
    if(value===remaining&&!darts){
      if(index<rows.length-1)return warn('Undo later visits before checking out.');
      if(!hint)return warn('No double checkout. Correct the score or enter 0 for a bust.');
      show('checkout');return;
    }
    const action:Command={type:'visit',index,value,darts};
    try{applyCommand(game,action,round,match)}
    catch(e){return warn((e as Error).message)}
    void execute(action);
  }
  // Allow the next score to be typed while the previous save is in flight.
  // Submission and corrections remain locked until the server confirms it.
  const typingAhead=busy&&pending==='visit'&&!result&&!panel&&!message&&!recovery;
  function key(value:string){
    if(review||(busy&&!typingAhead)||result||orderPanel)return;
    if(panel){
      if(panel==='checkout'&&/^[123]$/.test(value)&&paths[Number(value)])submit(remaining,Number(value));
      return;
    }
    warn('');
    if(value==='Enter'){
      if(!digits)return warn('Enter a visit total first.');
      submit(Number(digits));
    }else if(value==='Escape')clear();
    else if(value==='Backspace')input(old=>old.slice(0,-1));
    else if(/^\d$/.test(value))input(old=>old==='0'?value:(old+value).slice(0,3));
  }
  useEffect(()=>{
    function pressed(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.altKey||e.repeat||isScorerInput(e.target))return;
      // Preserve a genuine undo for keyboard-first use without a footer button.
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!e.shiftKey&&!review&&!panel&&!result&&!orderPanel&&!busy){
        e.preventDefault();if(digits||editing!==null)clear();else if(rows.length)void execute({type:'undo'});return;
      }
      if(e.ctrlKey||e.metaKey)return;
      if(panel||awaitingResult||orderPanel){
        if(panel==='checkout'&&/^[123]$/.test(e.key)){e.preventDefault();key(e.key)}
        return;
      }
      const desktop=window.matchMedia(scorerDesktop).matches,letter=e.key.toLowerCase();
      if(desktop&&!busy){
        if(e.key==='?'&&canUseScorerDesktopTools()){e.preventDefault();show('help');return}
        if(letter==='s'){e.preventDefault();show('stats');return}
        if(!review&&!result){
          if(letter==='m'){e.preventDefault();show('menu');return}
          if(letter==='u'){e.preventDefault();if(digits||editing!==null)clear();else if(rows.length)void execute({type:'undo'});return}
          if(letter==='b'){e.preventDefault();focusScorerEntry('[data-scorer-navigation=match]');submit(0);return}
          if(letter==='w'){e.preventDefault();focusScorerEntry('[data-scorer-navigation=match]');win();return}
          if(e.key==='Escape'&&!digits&&editing===null){e.preventDefault();show('menu');return}
        }
      }
      if(review)return;
      if(e.key==='Enter'&&(desktop?isScorerControl(e.target):!digits&&e.target instanceof HTMLButtonElement))return;
      if(/^\d$/.test(e.key)||['Backspace','Enter','Escape'].includes(e.key)){
        e.preventDefault();
        // Enter follows the focused control after navigation; typing a score returns to entry mode.
        if(desktop&&/^\d$/.test(e.key))focusScorerEntry('[data-scorer-navigation=match]');
        key(e.key);
      }
    }
    document.addEventListener('keydown',pressed);
    return ()=>document.removeEventListener('keydown',pressed);
  });
  function correct(i:number){if(busy||sending.current||result)return;edit(i);input('');warn('')}
  function quickScore(value:number){
    if(busy||sending.current||result||orderPanel||panel)return;
    input(String(value));warn('');submit(value);
  }
  function win(){
    if(busy||sending.current||result||orderPanel||panel||editing!==null||!hint)return;
    input(String(remaining));warn('');submit(remaining);
  }
  function cell(p:number,start:number){
    const i=start+(game.starter===p?0:1),row=rows[i];
    if(!row){
      const current=!result&&i===rows.length&&editing===null;
      const waiting=current?<span className={digits?'pending-score':'pending-visit'} role="status" aria-label={digits?throwName(p,i)+' entered '+digits:'Waiting for '+throwName(p,i)}>{digits||<i className="throw-wait"/>}</span>:<span/>;
      const info=current&&(hint||round.doubleIn&&remaining===round.game)?<span className="pending-hint" data-checkout={!!hint||undefined}>{hint?<b aria-label={'Checkout '+hint.join(', ')}>{hint.join(' › ')}</b>:'Double in'}</span>:<span/>;
      return p?<>{info}{waiting}</>:<>{waiting}{info}</>;
    }
    const button=<button disabled={busy||review} onClick={()=>correct(i)}
      aria-label={'Edit '+throwName(p,i)+' visit '+(start/2+1)}
      className={editing===i?'selected':row.value===180?'max':row.value>=140?'high-ton':row.value>=100?'ton':''}>
      {editing===i&&digits?digits:row.remaining===0?<CheckoutVisit value={row.value} darts={game.checkout}/>:row.value}
    </button>;
    return p?<><span>{row.remaining}</span>{button}</>:<>{button}<span>{row.remaining}</span></>;
  }
  return <main className="club-scorer match-scorer" data-scorer-navigation="match" tabIndex={-1} data-review={review||undefined} data-recording={pending==='visit'} data-doubles={!!members||undefined}>
    <header>
      <button className="scorer-exit" aria-label="Exit" onClick={()=>review?onReviewExit?.():show('menu')} disabled={busy&&!review}><LogOut aria-hidden="true"/><span>Exit</span></button>
      <div className="meta"><strong>{!result&&!recovery&&<span className="board-signal" role="status" aria-label="Live"/>}{review?'Final | ':''}Board {board}</strong><i/><span className="match-header-format">{round.game}<i/>{rule.best?'Best of ':'First to '}{rule.legs}</span></div>
      <div className="tools">
        <OpenScoreDisplay enabled={desktopTools} scope={statsEvent?statsEvent.id+':'+statsEvent.roundIndex+':'+statsEvent.gameId:'board:'+board+':'+match.key} snapshot={{kind:'match',stats:displayStats,title:'Board '+board,format:(rule.best?'Best of ':'First to ')+rule.legs,status:review?'Final':recovery?'Reconnecting':busy?'Saving score':score.draw?'Draw':finished?'Match won':result?'Leg won':setup?'Setting throwing order':recovery?'Reconnecting':'Live',sides:players.map((name,p)=>{
          const member=displayedMember(p)??0,pair=members?.[p],last=rows.slice().reverse().find(row=>row.player===p);
          return {name,...(pair?{member:pair[member],partner:pair[1-member]}:{}),left:left[p],legs:legs[p],average:score.averages[p].toFixed(2),last:last?String(last.value)+(last.remaining===0?' ×'+game.checkout:''):'',tons:tons?.[p]??null,...(starterKnown&&p===game.starter?{starter:true as const}:{}),checkout:[],state:outcome?.player===p?(outcome.kind==='match'?'winner':'leg'):!result&&!setup&&!recovery&&p===nextSide?'throw':'idle'};
        })}}/>{desktopTools&&<i className="scorer-desktop-option" aria-hidden="true"/>}
        <button aria-label="Leg stats" aria-keyshortcuts="S" onClick={()=>show('stats')}><ChartNoAxesColumn/></button>{desktopTools&&<button type="button" className="scorer-key-help scorer-desktop-option" aria-label="Keyboard controls" title="Keyboard controls (?)" aria-keyshortcuts="?" onClick={()=>show('help')}><Keyboard aria-hidden="true"/></button>}{!review&&<><i/><button aria-label="Match options" onClick={()=>show('menu')}><Ellipsis/></button></>}
      </div>
    </header>
    <section className="players" data-outcome={outcome?.kind}>
      {players.map((name,p)=><div key={p} className={'player'+(outcome?.player===p?(outcome.kind==='match'?' won':' leg-won'):!result&&!setup&&p===(game.starter+rows.length)%2?' active':'')} data-leg-starter={starterKnown&&p===game.starter}>
        {members?<div className="score-name"><PairIdentity team={name} members={members[p]} primary={displayedMember(p)} showTeam={false} active={!result&&!setup&&p===nextSide}/></div>:<div className="name">{name}</div>}{starterKnown&&p===game.starter&&<span className="leg-starter-dot" role="img" aria-label={name+" started this leg"} title="Started this leg"/>}
        <div className="remaining-score-area"><button className={'score'+(left[p]>=1000?' long':'')} disabled={review||busy||!!rows.length||!!members}
          aria-label={rows.length||members?players[p]+' remaining '+left[p]:'Start with '+players[p]}
          onClick={()=>{if(p!==game.starter)void execute({type:'switch'})}}>{left[p]}</button></div>
        <div className="avg">{score.averages[p].toFixed(2)} <small>avg</small></div>
        <div className="turn">{outcome?.player===p?<><span>{outcome.kind==='match'?'Winner':'Leg winner'}</span><Trophy aria-hidden="true"/></>:<>To throw<svg viewBox="0 0 24 24"><path d="M5 3 21 12 5 21Z"/></svg></>}</div>
      </div>)}
      <MatchLegStrip players={players} legs={legs} teams={!!members}/>
    </section>
    <section id="history" ref={history}>
      <div className="row head"><span>Scored</span><span>Left</span><span>Darts</span><span>Left</span><span>Scored</span></div>
      {!rows.length&&<button className="empty" disabled={busy||!!members&&legs.some(Boolean)} onClick={()=>{if(members){setFirst(game.order??[0,0]);setStarter(game.starter);show('lineup')}else void execute({type:'switch'})}}>{setup?'Confirm throwing order':pending==='switch'?'Changing starter.':throwName(game.starter,0)+' throws first'+(members&&legs.some(Boolean)?'':' | Change')}</button>}
      {rows.map((row,i)=>i%2?null:<div className="row visit" key={i}>{cell(0,i)}<DartCount count={Math.max(row.count,rows[i+1]?.count||0)}/>{cell(1,i)}</div>)}
      {!result&&rows.length%2===0&&<div className="row visit">{cell(0,rows.length)}<span/>{cell(1,rows.length)}</div>}
    </section>
    {!review&&<><div className={'entry quick-entry'+(editing!==null?' editing':'')}>
      <div className="quick-scores" role="group" aria-label={editing!==null?'Quick visit corrections':'Quick visit scores'}>{[26,45,60,85,100].map(n=><button key={n} type="button" disabled={busy||!!pending||result||orderPanel||!!panel} aria-label={'Score '+n} onClick={()=>quickScore(n)}>{n}</button>)}</div>
      <button className="keyboard-enter" disabled={busy||result||!digits} onClick={()=>key('Enter')} aria-label="Submit visit">Enter<CornerDownLeft aria-hidden="true"/></button>
    </div>
    <section className="pad">{['1','2','3','4','5','6','7','8','9','Backspace','0','Enter'].map(k=>
      <button key={k} disabled={busy&&(!typingAhead||k==='Enter')} className={'key'+(k==='Enter'?' enter':'')} aria-label={k} onClick={()=>key(k)}>
        {k==='Backspace'?<Delete/>:k==='Enter'?<>Enter<CornerDownLeft/></>:k}
      </button>)}</section>
    <div className="foot">
      <button disabled={busy||!rows.length} onClick={()=>editing===null?execute({type:'undo'}):clear()}><Undo2/>{editing!==null?'Cancel':pending==='undo'?'Undoing…':'Undo'}</button><i/>
      <button disabled={busy} onClick={()=>submit(0)}><Ban/>Bust</button><i/>
      <button className="win-visit" disabled={busy||!!pending||result||setup||editing!==null||!hint} title={hint?'Finish this leg':'No valid double checkout'} onClick={win}><Trophy/>Win</button>
    </div></>}
    <dialog ref={dialog} className={awaitingResult?'result-dialog':panel==='stats'?'data-loading-modal stats-data-modal':undefined} aria-labelledby="score-title" {...statsDismiss} onClose={()=>{if(dismissStats)show('')}} onCancel={e=>{e.preventDefault();if(!awaitingResult&&!busy&&!setup)show('')}}>
      <h2 id="score-title">{title}</h2>
      {(panel||awaitingResult||setup)&&recovery}
      {message&&<p role="alert">{message}</p>}
      {orderPanel&&members?<div className="throw-order"><p>Select the first thrower in each pair and the starting pair. This order stays fixed for the match.</p>{members.map((pair,p)=><fieldset key={p}><legend>{players[p]}</legend><div className="choices">{pair.map((name,i)=><button type="button" key={i} aria-pressed={first[p]===i} disabled={busy} onClick={()=>setFirst(old=>old.map((v,j)=>j===p?i:v))}>{name}{first[p]===i?' | First':''}</button>)}</div></fieldset>)}<fieldset><legend>Starts leg 1</legend><div className="choices">{players.map((name,p)=><button type="button" key={p} aria-pressed={starter===p} disabled={busy} onClick={()=>setStarter(p)}>{name}</button>)}</div></fieldset><div className="choices"><button className="primary" disabled={busy} onClick={()=>execute({type:'lineup',first,starter})}>{pending==='lineup'?'Confirming.':'Confirm order'}</button><button disabled={busy} onClick={()=>setup?execute({type:'exit'}):show('')}>{setup?'Exit and release match':'Cancel'}</button></div></div>:panel==='swap'?<>
        <p>Exchange all visits, legs, averages and the first throw between {players[0]} and {players[1]}?</p>
        <div className="choices"><button className="primary" disabled={busy} onClick={()=>execute({type:'swap'})}>{pending==='swap'?'Swapping…':'Confirm swap'}</button>
        <button disabled={busy} onClick={()=>show('')}>Cancel</button></div>
      </>:awaitingResult?<>
        <p>{rows.at(-1)?.value} ×{game.checkout} | {score.darts[winner]} darts | Legs {legs.join(' : ')}</p>
        <div className="choices">
          <button className="primary" disabled={busy} onClick={()=>execute({type:finished?'finish':'next'})}>{pending==='finish'?'Saving…':pending==='next'?'Starting…':finished?'Save result':'Next leg'}</button>
          <button disabled={busy} onClick={()=>execute({type:'undo'})}>{pending==='undo'?'Undoing…':'Undo checkout'}</button>
          {!members&&<button disabled={busy} onClick={()=>show('swap')}>Swap all scores</button>}
        </div>
      </>:panel==='checkout'?<>
        <p>{throwName(player,index)} | {remaining} left. How many darts did you use?</p>
        <div className="choices">{[1,2,3].map(n=><button className="dart" disabled={busy||!paths[n]} key={n} onClick={()=>submit(remaining,n)}>{n} {n===1?'dart':'darts'}</button>)}
        <button className="cancel" disabled={busy} onClick={()=>show('')}>Cancel</button></div>
      </>:panel==='stats'?<>
        <LegStats completed={review} loadReviewFrames={review&&statsEvent?signal=>reviewFrames(statsEvent.id,statsEvent.roundIndex,statsEvent.gameId,signal):undefined} revision={statsEvent?.revision} eventId={statsEvent?.id} roundIndex={statsEvent?.roundIndex} gameId={statsEvent?.gameId} board={{players,playerNames:[],...(members?{members}:{}),legs,left,detail:{rows,currentLeg:game.legs[0]+game.legs[1]+1,roundIndex:statsEvent?.roundIndex??0,historyKey:[statsEvent?.revision,...game.legs,...game.points,...game.darts,game.starter].join('-'),id:statsEvent?.gameId??'',game:round.game,checkout:game.checkout,averages:score.averages}}}/>
        <div className="choices"><button onClick={()=>show('')}>Close</button></div>
      </>:panel==='help'?<>
        <p>Use the keyboard for scoring and every control.</p>
        <div className="scorer-key-list">{[['Tab / arrows','Move focus'],['Enter / Space','Activate focused button'],['0–9, Enter','Enter and submit visit'],['Backspace','Remove a digit'],['U / Ctrl+Z','Undo or cancel correction'],['B','Bust (0)'],['W','Win / checkout'],['1 / 2 / 3','Darts used in checkout'],['S','Leg stats'],['M / Esc','Match options / back'],['?','Keyboard controls']].map(([key,label])=><div key={key}><kbd>{key}</kbd><span>{label}</span></div>)}</div>
        <div className="choices"><button className="primary" onClick={()=>show('')}>Close</button></div>
      </>:<>
        <p>{players.join(' vs ')}<br/>{round.game} | {round.doubleIn?'Double in & out':'Double out'} | {match.label}</p>
        <div className="choices">
          {members&&!rows.length&&!legs.some(Boolean)&&<button disabled={busy} onClick={()=>{setFirst(game.order??[0,0]);setStarter(game.starter);show('lineup')}}>Change throwing order</button>}
          {!members&&!rows.length&&<button disabled={busy} onClick={()=>execute({type:'switch'})}>{pending==='switch'?'Changing starter…':'Let '+players[1-game.starter]+' throw first'}</button>}
          {!members&&(rows.length>0||legs.some(Boolean))&&<button disabled={busy} onClick={()=>show('swap')}>Swap all scores</button>}
          <button disabled={busy} onClick={()=>execute({type:'exit'})}>{pending==='exit'?'Leaving…':rows.length||legs.some(Boolean)?'Pause and return to fixtures':'Exit and release match'}</button>
          <button className="primary" onClick={()=>show('')}>Resume</button>
        </div>
      </>}
    </dialog>
    {!panel&&!awaitingResult&&recovery}
    <div id="toast" role="status">{!recovery&&(message||error)}</div>
  </main>;
}
