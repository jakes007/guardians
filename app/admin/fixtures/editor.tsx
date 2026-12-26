'use client';
import {LiveReadGate} from '@/app/live-read-gate';

import {navigateDocument} from '@/app/route-handoff';
import {useEffect,useState,useRef,type ReactNode} from 'react';
import {Maximize,Minimize,ArrowUp,ArrowDown,ArrowRight,Check,ChevronDown,Eye,EyeOff,LockKeyhole,Pencil,Plus,Shuffle,SlidersHorizontal,Trash2,Users,X} from 'lucide-react';
import {emptyDraw,sourceRound,rankedDraw,preservePairs,kinds,makeRound,stageNames,groups,groupMatches,standings,type Round,type Kind,type Match,type Results,validScore,correctedResults} from '@/lib/fixtures';
import {PublicActions} from './public-actions';
import {MatchTools} from './match-tools';
import {DeleteConfirmation} from './delete-confirmation';
import {editorNames,editorPulse,removeFixture,showPassword,loadEditor,saveEditor,setPublicSchedule,finishRound,changeMatch,reviseCompleted} from './actions';
import {openMatch} from '../../board/actions';
import {tally} from '@/lib/scoring';
import {Tables,Score,blank} from './table';
import {GuestPicker,useGuestRoster} from '../guest-picker';
import type {Names} from '@/lib/fixtures';
type Data=NonNullable<Awaited<ReturnType<typeof loadEditor>>>;
const numbers=(n:number,min=1)=>Array.from({length:Math.max(0,n-min+1)},(_,i)=>String(i+min));
function numericText(text:string){return text.split(/(\d+(?:[.,]\d+)?)/g).map((part,index)=>/^\d/.test(part)?<span className="numeric-data" key={index}>{part}</span>:part)}
function shuffled(ids:string[]){
  const a=ids.slice();
  for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}
  return a;
}
function Toggle({label,on,change}:{label:ReactNode;on:boolean;change:()=>void}){
  return <button className="tick" role="checkbox" aria-checked={on} onClick={change}><i>{on&&<Check/>}</i><span className="tick-copy">{label}</span></button>
}
export default function Editor({id,initial}:{id:string;initial:Data}){
  const [data,setData]=useState(initial),[p,set]=useState(initial.plan),[ids,roster]=useState(initial.ids);
  const [matchDetails,setMatchDetails]=useState(false);
  const [i,tab]=useState(Math.max(initial.active,0)),[modal,show]=useState(''),[password,pass]=useState(''),[visible,see]=useState(false);
  const [task,setTask]=useState(''),[revealed,reveal]=useState(''),[group,chooseGroup]=useState(0);
  useEffect(()=>{
    if(!visible)return;
    const hide=()=>{see(false);reveal('')};
    const timer=setTimeout(hide,30000);
    document.addEventListener('visibilitychange',hide);
    return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',hide)};
  },[visible]);
  useEffect(()=>{if(modal!=='Manage game')setMatchDetails(false)},[modal]);
  const [busy,wait]=useState(false),[notice,say]=useState(''),[guest,input]=useState(''),[match,pick]=useState<Match>();
  const [guestSelection,setGuestSelection]=useState<Names>({}),[guestRegisterOpen,setGuestRegisterOpen]=useState(false);
  const guestList=useGuestRoster(guestRegisterOpen&&(modal==='Players and guests'||modal==='Edit groups'));
  useEffect(()=>{if(!['Players and guests','Edit groups'].includes(modal)){setGuestRegisterOpen(false);setGuestSelection({});input('')}},[modal]);
  const [dispatchError,setDispatchError]=useState('');
  const [options,menu]=useState<{values:string[];choose:(v:string)=>void;current:string}>();
  const [replacing,setReplacing]=useState('');
  const [moveFocus,setMoveFocus]=useState<{player:string;direction:-1|1}|null>(null);
  const [corrections,correct]=useState<Results>();
  const [seats,setSeats]=useState<string[]>(),[slot,setSlot]=useState(0);
  const duplicates=new Set(seats?.filter((v,j)=>seats.indexOf(v)!==j));
  const [full,expand]=useState(false);
  const area=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!document.querySelector('dialog[open]'))expand(false)};
    const sync=()=>expand(document.fullscreenElement===area.current);
    document.addEventListener('fullscreenchange',sync);
    window.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('fullscreenchange',sync);window.removeEventListener('keydown',escape)};
  },[]);
  const dialog=useRef<HTMLDialogElement>(null);
  const r=p.rounds[i],live=data.active===i,locked=!!data.history[i]&&!live,ko=r.kind!=='Round robin',s=corrections?{...data.history[i],results:corrections}:data.history[i]||blank;
  const source=sourceRound(p.rounds,i),previous=data.history[source];
  const pending=!data.history[i],blocked=pending&&source>=0&&!previous;
  const automatic=pending&&source>=0&&r.placement==='Rank bands';
  const pool=automatic?p.rounds[source].order:r.order;
  const ranked=automatic&&previous?rankedDraw(p.rounds[source],previous.results,pool):[];
  const capacity=ko?r.count:r.order.length;
  const draw=seats??(pending?pool.map((id,n)=>automatic?ranked[n]||'':blocked||r.vacant?.includes(n)?'':id):r.order);
  const canRedraw=pending&&!busy&&!seats;
  function autoAssign(){
    if(source>=0){
      const pool=p.rounds[source].order;
      update({order:pool,count:Math.min(r.count,pool.length),groups:1,placement:'Rank bands',vacant:[]});return;
    }
    const fixed=draw.slice(0,capacity);
    if(!fixed.includes('')){placement('Shuffle');return}
    const pool=shuffled(r.order.filter(id=>!fixed.includes(id)));
    finishDraw(fixed.map(id=>id||pool.pop()!));
  }
  function finishDraw(order:string[]){
    const additions=order.filter(v=>v&&!all.includes(v));
    if(all.length+additions.length>64){say('This event already has 64 players.');return}
    roster([...ids,...additions]);
    const pool=(automatic?p.rounds[source].order:r.order).filter(id=>!order.includes(id));
    const vacant=order.flatMap((id,n)=>id?[]:[n]);
    const filled=order.map(id=>id||pool.shift()!);
    update({order:[...filled,...pool].slice(0,r.order.length),vacant,placement:'Manual'});
    setSeats(undefined);
  }
  const canRemoveRound=data.active<0&&!corrections&&!seats&&!busy&&p.rounds.length>1&&!Object.keys(data.history).some(k=>+k>=i);
  const names={...data.names,...p.guests},all=[...ids,...Object.keys(p.guests)];
  const dirty=!!corrections||!!seats||p!==data.plan||password!=='';
  useEffect(()=>{const el=dialog.current;if(!el)return;if(modal&&!el.open)el.showModal();else if(!modal&&el.open)el.close();if(modal==='Delete fixture')el.querySelector<HTMLButtonElement>('.delete-confirm-cancel')?.focus({preventScroll:true})},[modal]);
  useEffect(()=>{
    const selected=dialog.current?.querySelector<HTMLButtonElement>('.setting-options [aria-pressed=true]');
    selected?.focus({preventScroll:true});
    selected?.scrollIntoView({block:'center'});
  },[modal]);
  const namesRead=useRef(Date.now());
  useEffect(()=>{
    if(!['Edit groups','Players and guests','Choose player','Replace player'].includes(modal)||Date.now()-namesRead.current<15000)return;
    let valid=true;
    editorNames().then(names=>{
      if(!valid)return;
      namesRead.current=Date.now();
      setData(old=>({...old,names}));
    }).catch(()=>{if(valid)say('Could not refresh player names. Showing the last saved list.')});
    return ()=>{valid=false};
  },[modal]);
  useEffect(()=>{if(modal!=='Edit groups')setMoveFocus(null)},[modal]);
  useEffect(()=>{
    if(!dirty||busy)return;
    const warn=(e:BeforeUnloadEvent)=>e.preventDefault();
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty,busy]);
  useEffect(()=>{
    if(data.active<0||dirty&&!automatic||busy)return;
    let valid=true,pending=false;
    const gate=new LiveReadGate();
    async function poll(force=false){
      if(pending||document.hidden||(document.querySelector('dialog[open]')&&modal!=='Match'))return;
      pending=true;
      try{
        const ticket=await gate.check(15000,force);if(!valid||!ticket)return;
        const pulse=await editorPulse(id,data.revision,data.active);gate.success(ticket);
        if(!valid||!pulse)return;
        if(pulse.reload){
          if(dirty)return;
          const next=await loadEditor(id);
          if(valid&&next){setData(next);set(next.plan);roster(next.ids);tab(old=>Math.min(old,next.plan.rounds.length-1))}
        }else{
          setData(old=>({...old,connected:pulse.connected,publicVisible:pulse.publicVisible,history:{...old.history,[old.active]:pulse.sheet}}));
        }
      }catch{gate.failure();/* Keep the last confirmed sheet during transient failures. */}
      finally{pending=false}
    }
    const t=setInterval(()=>void poll(),2500);
    const wake=()=>{if(!document.hidden)void poll(true)};
    document.addEventListener("visibilitychange",wake);window.addEventListener("online",wake);
    return()=>{valid=false;clearInterval(t);document.removeEventListener("visibilitychange",wake);window.removeEventListener("online",wake)};
  },[data.active,data.revision,id,modal,dirty,busy,automatic]);
  function update(change:Partial<Round>){
    const next={...r,...change};
    if(change.groups!==undefined&&!change.sizes||change.kind){delete next.sizes}
    if(change.kind)delete next.disabled;
    if(pending&&change.kind){next.vacant=next.order.map((_,n)=>n);next.placement='Manual'}
    if(change.order&&next.vacant)next.vacant=next.vacant.filter(n=>n<next.order.length);
    if(pending&&ko&&change.count&&change.count>r.count&&next.placement!=='Rank bands')
      next.vacant=[...new Set([...(next.vacant||[]),...Array.from({length:change.count-r.count},(_,j)=>j+r.count)])];
    if(change.order)next.disabled=(next.disabled||[]).filter(v=>next.order.includes(v));
    if(next.count<4)next.third=false;
    if(change.count!==undefined&&change.count!==r.count||change.kind||change.third!==undefined){
      next.stages=stageNames(next.kind,Math.max(2,next.count),next.third).map((name,j)=>({...next.stages[j],name:change.third!==undefined&&!change.kind?next.stages[j]?.name||name:name,legs:next.stages[j]?.legs||next.legs,best:next.stages[j]?.best??next.best}));
    }
    const original=data.plan.rounds[i];
    const preview=live&&original.kind==='Round robin'&&next.kind==='Round robin'
      ?preservePairs(original,next,s.results):next;
    set({...p,rounds:p.rounds.map((v,j)=>i===j?preview:v)});say('');
  }
  function select(label:string,current:string,values:string[],choose:(v:string)=>void){
    return <div className="setting"><span>{label}</span><button onClick={()=>{menu({values,current,choose});show(label)}}><span>{numericText(current)}</span><ChevronDown/></button></div>
  }
  function toggle(label:string,k:'averages'|'showOrder'|'draw'|'auto'|'third'|'stats'|'points'){
    return <Toggle label={label} on={r[k]} change={()=>update({[k]:!r[k]})}/>
  }
  function placement(value:string){
    if(pending&&ko&&source>=0&&value==='Rank bands'){autoAssign();return}
    if(blocked)return;
    if(automatic&&value==='Manual'){finishDraw(draw.slice(0,capacity));return}
    let order=r.order.slice();
    if(value==='Shuffle')order=shuffled(order);
    if(value==='Rank bands'){
      const prev=p.rounds[i-1],results=data.history[i-1]?.results;
      if(!prev||prev.kind!=='Round robin'||!results||!Object.keys(results).length){say('Complete a round robin first to use rankings.');return}
      const ranked=groups(prev).flatMap((a,g)=>standings(prev,a,groupMatches(prev,a,g,results),results)).sort((a,b)=>a.rank-b.rank||b.points-a.points).map(v=>v.id);
      order=[...ranked.filter(v=>order.includes(v)),...order.filter(v=>!ranked.includes(v))];
    }
    update({order,placement:value,...(value==='Manual'?{}:{vacant:[]})});
  }
  function changeOrder(order:string[]){
    update({order,count:ko&&r.count<r.order.length?Math.max(2,Math.min(order.length,r.count)):Math.max(2,order.length),groups:Math.max(1,Math.min(r.groups,Math.floor(order.length/2))),placement:'Manual'});
  }
  function replacementChoices(){
    return Object.keys(names).filter(v=>v!==replacing)
      .sort((a,b)=>(names[a]||'').localeCompare(names[b]||'',undefined,{sensitivity:'base'})||a.localeCompare(b));
  }
  function replacePlayer(id:string){
    const index=r.order.indexOf(replacing);
    if(index<0)return;
    const order=r.order.slice(),other=order.indexOf(id);
    if(other!==-1)order[other]=replacing;
    order[index]=id;
    if(!ids.includes(id)&&!p.guests[id])roster([...ids,id]);
    changeOrder(order);setReplacing('');show('Edit groups');
  }
  function groupEntry(v:string,j:number,groupName:string){
    return <div className="line group-entry" key={v}>
      <Toggle label={<span className="sr-only">Include {names[v]||'Removed player'} in this round</span>} on change={()=>{changeOrder(r.order.filter(k=>k!==v));if(!names[v])roster(ids.filter(k=>k!==v))}}/>
      <span className="group-player-meta"><span className="group-position numeric-data">{j+1}</span><span className="group-separator" aria-hidden="true">|</span><span className="group-name">{groupName}</span></span>
      <button className="player-replace-trigger" type="button" onClick={()=>{setReplacing(v);show('Replace player')}} aria-label={'Replace '+(names[v]||'removed player')}><span>{names[v]||'Removed player'}</span><ChevronDown aria-hidden="true"/></button>
      {([-1,1] as const).map(direction=>{
        const focused=moveFocus?.player===v&&moveFocus.direction===direction;
        return <button className={focused?'group-move is-focused':'group-move'} type="button" key={direction} disabled={!r.order[j+direction]} aria-label={direction<0?'Move up':'Move down'} aria-pressed={focused} onClick={()=>{
          const order=r.order.slice();order.splice(j,1);order.splice(j+direction,0,v);setMoveFocus({player:v,direction});changeOrder(order)
        }}>{direction<0?<ArrowUp/>:<ArrowDown/>}</button>
      })}
    </div>
  }
  function resizeGroup(g:number,players:string[]){
    const buckets=groups(r);
    buckets[g]=players;
    const nonempty=buckets.filter(a=>a.length),order=nonempty.flat();
    if(order.length<2){say('Keep at least two players.');show('');return}
    update({order,groups:nonempty.length,sizes:nonempty.map(a=>a.length),count:order.length,placement:'Manual'});
  }
  function addGuest(){
    const added=Object.keys(guestSelection).filter(id=>!all.includes(id));
    if(!added.length||all.length+added.length>64||guest.trim())return;
    const guests={...p.guests,...Object.fromEntries(added.map(id=>[id,guestSelection[id]]))};
    if(ko)changeOrder([...r.order,...added]);else resizeGroup(group,[...groups(r)[group],...added]);
    set(old=>({...old,guests}));setGuestSelection({});input('');show('');
  }
  function assignSeat(player:string){
    const order=draw.slice();
    if(blocked)return;
    if(ko||pending&&r.vacant?.length){
      const assigned=order.slice(0,capacity),other=assigned.indexOf(player);
      if(other>=0)assigned[other]=assigned[slot];
      assigned[slot]=player;
      finishDraw(assigned);show('');return;
    }
    order[slot]=player;
    if(new Set(order).size!==order.length)setSeats(order);
    else{
      const additions=order.filter(v=>!all.includes(v));
      if(all.length+additions.length>64){say('This event already has 64 players.');show('');return}
      roster([...ids,...additions]);
      update({order,placement:'Manual'});
      setSeats(undefined);
    }
    show('');
  }
  async function revise(remove=false){
    if(!remove&&!corrections)return;
    setTask(remove?'Deleting…':'Saving…');wait(true);say('');show('');
    let confirmed=false;
    try{
      const error=await reviseCompleted(id,data.revision,i,remove?'delete':{round:r,results:corrections!});
      if(error){say(error);return}
      confirmed=true;
    }catch{
      // A lost response must never cause a second round to be deleted.
    }
    try{
      const next=await loadEditor(id);
      if(!next)throw Error();
      if(!confirmed&&next.revision===data.revision){
        say(remove?'Round still present. Try deleting again.':'Changes were not saved. Try again.');
        return;
      }
      setData(next);set(next.plan);roster(next.ids);tab(Math.min(i,next.plan.rounds.length-1));correct(undefined);
      say(confirmed?(remove?'Round deleted':'Changes saved'):'Fixture refreshed. Check the updated rounds.');
    }catch{
      say(confirmed?'Saved. Reconnecting to the fixture…':'Unable to reach the fixture. Check your connection.');
      if(confirmed){correct(undefined);set(data.plan);setTimeout(()=>location.reload(),400)}
    }finally{wait(false)}
  }
  async function save(start=-1){
    if(seats)return;
    setTask(start<0?'Saving…':'Starting…');wait(true);say('');
    try{
      const error=await saveEditor(id,data.revision,p,ids,password,start);
      if(error){say(error);return}
      pass('');see(false);reveal('');const next=await loadEditor(id);
      if(next){setData(next);set(next.plan);say(start<0?'Changes saved':'Round live')}
    }catch{say('Could not confirm save. Reload to check the event.')}finally{wait(false)}
  }
  async function sendToBoard(board:number){
    if(!match||busy)return;
    setTask('Sending to Board '+board);wait(true);
    try{
      const sent=await openMatch(id,i,match.key,data.revision,board);
      const latest=await loadEditor(id);
      if(latest){setData(latest);set(latest.plan);roster(latest.ids)}
      if(sent){show('');say('Match sent to Board '+board)}
      else setDispatchError('Check that the tablet is connected and both players are free.');
    }catch{setDispatchError('Could not confirm assignment. Check the board before retrying.')}
    finally{wait(false)}
  }
  async function reloadMatch(){
    const next=await loadEditor(id);
    if(!next)throw Error();
    setData(next);set(next.plan);roster(next.ids);show('');say('Match updated');
  }
  async function revealPassword(){
    if(visible){see(false);reveal('');return}
    if(!password&&data.locked){
      if(!data.recoverable){say('This older password cannot be displayed. Enter a replacement and save.');return}
      wait(true);setTask('Opening…');
      try{
        const value=await showPassword(id);
        if(!value)throw Error();
        if(document.hidden)return;
        reveal(value);
      }catch{say('Could not reveal password. Try again.');return}finally{wait(false)}
    }
    see(true);
  }
  async function changeVisibility(visible:boolean){
    setTask('Updating visibility');wait(true);say('');
    try{if(await setPublicSchedule(id,visible)){setData(old=>({...old,publicVisible:visible}));say(visible?'Published to Club Events.':'Removed from public schedule.')}else say('Could not update visibility. Reload and try again.')}
    catch{say('Could not confirm visibility. Reload to check the event.')}finally{wait(false)}
  }
  async function erase(){
    wait(true);setTask('Deleting…');
    try{
      const result=await removeFixture(id,data.revision);
      if(result===true){navigateDocument('/admin/fixtures',true);return}
      setDispatchError(result==='denied'?'Firestore blocked deletion. Check the Guardians server permissions.':
        result==='unavailable'?'Firestore could not complete the deletion. Try again.':
        'The fixture changed or your session expired. Reopen the fixture before deleting.');
    }catch{
      setDispatchError('Connection lost. Check the fixtures list before trying again.');
    }
    wait(false);
  }
  const claim=match?s.claims[match.key]:undefined;
  const occupied=new Set(Object.values(s.claims).map(c=>c.board));
  const boardPath='/board/'+id;
  const finishActions=live&&!corrections;
  const publicActions=<PublicActions id={id} visible={data.publicVisible} busy={busy} canPublish={!dirty&&data.plan.rounds[0]?.order.length>=2} change={changeVisibility}/>;
  return <div ref={area} className={full?"fx expanded":"fx"}>
    <div className="fx-head"><h1>{p.name}</h1><button className="fixture-edit-title" aria-label="Edit event" disabled={!!corrections||busy} onClick={()=>show('Edit event')}><Pencil/></button><div className={finishActions?"fixture-head-actions fixture-live-actions":"fixture-head-actions"}>
      {corrections?<><button disabled={busy} onClick={()=>{set(data.plan);correct(undefined);say('')}}>Cancel</button><button className="orange" disabled={busy} onClick={()=>revise()}>{busy?'Saving…':'Save changes'}</button></>:
      data.active<0&&locked&&!dirty?<><button disabled={busy} onClick={()=>{correct(s.results);say('Select a result to correct it, then save changes.')}}>Edit round</button><button className="delete-round" disabled={busy} onClick={()=>show('Delete round')}>{busy&&task==='Deleting…'?task:'Delete round'}</button></>:
      data.active<0?<><button disabled={busy||!!seats} onClick={()=>save()}>{busy&&task==='Saving…'?task:locked?'Save changes':'Save draft'}</button><button className="orange" disabled={busy||locked||!!seats||blocked||draw.slice(0,capacity).includes('')} onClick={()=>save(i)}>{locked?'Completed':busy&&task==='Starting…'?task:'Start round'}<ArrowRight/></button></>:<>{dirty&&<button className={finishActions?"fixture-save-live":undefined} disabled={busy||!!seats} onClick={()=>save()}>{busy?'Saving…':'Save changes'}</button>}{finishActions&&publicActions}<button className={finishActions?"orange fixture-round-finish":"orange"} disabled={busy||dirty} onClick={async()=>{
        if(!live){tab(data.active);return}
        setTask('Finishing…');wait(true);try{if(await finishRound(id,i)){const next=await loadEditor(id);if(next){setData(next);set(next.plan);say('Round complete')}}else say('Record every result and advance all manual winners first.')}catch{say('Could not finish round.')}finally{wait(false)}
      }}>{live?busy&&task==='Finishing…'?task:'Finish round':'View live round'}</button></>}
      {!finishActions&&publicActions}
    </div></div>
    <nav className="round-tabs">{p.rounds.map((round,j)=><button disabled={!!corrections||!!seats||busy} key={j} aria-current={i===j?'page':undefined} onClick={()=>{tab(j);say('')}}>{round.kind==='Round robin'?<>Round <span className="numeric-data">{j+1}</span></>:round.kind}{data.history[j]&&<Check/>}</button>)}
      {!corrections&&!seats&&!busy&&p.rounds.length<16&&<button onClick={()=>show('Add round')}><Plus/>Add round</button>}{canRemoveRound&&<button onClick={()=>show('Remove round')}><Trash2/>Delete round</button>}</nav>
    {dirty&&!corrections&&!seats&&!busy&&<button className="discard" onClick={()=>{set(data.plan);roster(data.ids);tab(Math.min(i,data.plan.rounds.length-1));pass('');reveal('');see(false);say('')}}>Discard changes</button>}
    {notice&&<p role="status">{notice}</p>}
    <div className="workspace">
      <article className="glass draws">
        <div className="line"><h2>{r.kind}</h2><button disabled={locked||!!seats||blocked} onClick={()=>{chooseGroup(0);show(ko?'Edit groups':'Players and guests')}}>{ko?<><Users/>Edit seeds</>:<><Users/>Players</>}</button>{!ko&&<button aria-label="Shuffle players" disabled={locked||!!seats} onClick={()=>placement('Shuffle')}><Shuffle/></button>}<button className="expand" aria-label={full?'Exit full screen':'Full screen bracket'} onClick={async()=>{
          if(full){expand(false);if(document.fullscreenElement)await document.exitFullscreen()}
          else{expand(true);try{await area.current?.requestFullscreen()}catch{/* Keep viewport mode on iOS. */}}
        }}>{full?<Minimize/>:<Maximize/>}</button></div>
        {canRedraw&&<div className="draw-controls">
          <button onClick={()=>update({vacant:r.order.map((_,n)=>n),placement:'Manual'})}>Clear all</button>
          <button onClick={autoAssign}><Shuffle size={16}/>Auto assign</button>
          <span role="status">{automatic?(blocked?'Waiting for round robin':data.active===source?'Live standings':'Final standings'):blocked?'Waiting for round robin':draw.slice(0,capacity).filter(Boolean).length+' / '+capacity+' assigned'}</span>
        </div>}
        {seats&&!ko&&<div className="seat-warning" role="alert">Choose a different player for one of the highlighted places.<button onClick={()=>setSeats(undefined)}>Undo</button></div>}
        {r.order.length<2?<p>Add at least two players.</p>:<Tables r={r} names={names} s={s} seats={draw} duplicates={duplicates} choosePlayer={!locked&&!busy?j=>{if(blocked){say('Start the round robin before placing players.');return}setSlot(j);show('Choose player')}:undefined} pick={data.history[i]&&!busy?m=>{
          if(dirty&&!corrections){say('Save your changes before opening a match.');return}
          pick(m);setDispatchError('');
          show(corrections?'Match result':s.results[m.key]?'Manage game':'Match');
        }:undefined}/>}
        <fieldset disabled={(locked&&!corrections)||!!seats||busy} className="checks">{toggle('Show match order','showOrder')}{toggle('Show averages','averages')}</fieldset>
      </article>
      <div className="rules">
        <article className="glass"><h2><SlidersHorizontal/>Round settings</h2>
          <fieldset disabled={(locked&&!corrections)||!!seats||busy}>
          {select('Game',String(r.game),numbers(99).map(v=>v+'01'),v=>update({game:+v}))}
          {select('Finish',r.doubleIn?'Double in & out':'Double out',['Double out','Double in & out'],v=>update({doubleIn:v!=='Double out'}))}
          {select('Legs',(r.best?'Best of ':'First to ')+r.legs,['First to ','Best of '].flatMap(t=>numbers(99).map(v=>t+v)),v=>{
            const legs=Number(v.split(' ').pop()),best=v.startsWith('Best');
            update({legs,best,stages:r.stages.map(st=>({...st,legs,best}))})
          })}
          <fieldset disabled={!!corrections}>{ko?select('Players',String(r.count),numbers(r.order.length,2),v=>update({count:+v,third:r.third&&+v>=4})):
            select('Groups',r.sizes&&new Set(r.sizes).size>1?r.groups+' groups':r.groups+' × '+Math.ceil(r.order.length/r.groups)+' players',numbers(Math.floor(r.order.length/2)).map(n=>n+' × '+Math.ceil(r.order.length/+n)+' players'),v=>update({groups:parseInt(v)}))}
          {select('Placement',r.placement,blocked?['Rank bands']:['Manual','Shuffle',...(i?['Rank bands']:[])],placement)}</fieldset>
          <label className="league-switch">Include in league stats<input type="checkbox" role="switch" checked={r.stats} onChange={e=>update({stats:e.target.checked})}/></label>
          <details className="advanced-settings"><summary>Advanced settings <ChevronDown/></summary><div className="advanced-fields">
            <fieldset disabled={!!corrections}>{select('Format',r.kind,kinds,v=>update({kind:v as Kind,third:false,draw:false,count:r.order.length}))}</fieldset>
            {!ko?<><fieldset disabled={!!corrections}>{select('Group size',r.sizes&&new Set(r.sizes).size>1?Math.min(...r.sizes)+' to '+Math.max(...r.sizes):String(Math.ceil(r.order.length/r.groups)),numbers(r.order.length,2),v=>update({groups:Math.min(Math.floor(r.order.length/2),Math.ceil(r.order.length/+v))}))}</fieldset>
              {toggle('Enable draw','draw')}{toggle('Match points','points')}
              {r.points&&(['win','tie','loss'] as const).map((key,j)=><label key={key}>{['Win','Draw','Loss'][j]}<input inputMode="numeric" value={r[key]} onChange={e=>update({[key]:Number(e.target.value)||0})}/></label>)}</>:
              <><fieldset disabled={!!corrections}>{toggle('Auto advance winners','auto')}{r.kind==='Knockout'&&r.count>=4&&toggle('Third place match','third')}</fieldset>
              {r.stages.map((stage,j)=><div className="advanced-stage" key={j}><span className="advanced-stage-label">Stage <b className="numeric-data">{j+1}</b></span><input aria-label={'Stage '+(j+1)} maxLength={40} value={stage.name} onChange={e=>update({stages:r.stages.map((st,k)=>j===k?{...st,name:e.target.value}:st)})}/>
              {select('Stage legs',(stage.best?'Best of ':'First to ')+stage.legs,['First to ','Best of '].flatMap(t=>numbers(99).map(v=>t+v)),v=>update({stages:r.stages.map((st,k)=>j===k?{...st,best:v.startsWith('Best'),legs:Number(v.split(' ').pop())}:st)}))}</div>)}</>}
            {!Object.keys(data.history).some(k=>+k>=i)&&p.rounds.length>1&&<button onClick={()=>show('Remove round')}>Remove round</button>}
          </div></details>
          </fieldset>
        </article>
        <article className="glass"><h2><LockKeyhole/>Board access</h2>
          <fieldset disabled={!!corrections||busy}><div className="checks">{[1,2,3].map(b=><Toggle key={b} label={'Board '+b} on={p.boards.includes(b)} change={()=>set({...p,boards:p.boards.includes(b)?p.boards.filter(v=>v!==b):[...p.boards,b].sort()})}/>)}</div>
          <div className="pass"><LockKeyhole/><span>Event password</span><input aria-label="Event password" type={visible?'text':'password'} autoComplete="new-password" value={password||revealed} onFocus={e=>{if(revealed)e.target.select()}} placeholder={data.locked?'Saved':'6+ chars'} onChange={e=>{reveal('');pass(e.target.value)}}/><button aria-label="Toggle password visibility" onClick={revealPassword}>{visible?<EyeOff/>:<Eye/>}</button></div>
          {data.locked&&!data.recoverable&&!password&&<p>Older password hidden. Enter a new one and save to enable viewing.</p>}
          </fieldset>
          {password&&<><small>Saving a new password requires tablets to rejoin.</small><button aria-label="Save event changes" disabled={busy||!!seats} onClick={()=>save()}>{busy?'Saving…':'Save changes'}</button></>}
          <button className="erase-fixture" disabled={busy} onClick={()=>{setDispatchError('');show('Delete fixture')}}><Trash2/>Delete fixture</button>
          {live&&<div className="board-status">{p.boards.map(board=><div className="line" key={board}>
            <strong>Board {board}</strong><span>{!data.connected.includes(board)?'Offline':occupied.has(board)?'In play':'Ready'}</span>
          </div>)}</div>}
          {data.active>=0&&<div className="checks"><a href={boardPath}>Open board</a><button onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+boardPath);say('Board link copied')}catch{say(location.origin+boardPath)}}}>Copy link</button></div>}
        </article>
      </div>
    </div>
    <dialog ref={dialog} className={modal==='Delete fixture'?'fixture-delete-confirm':modal==='Choose player'||modal==='Edit groups'||modal==='Players and guests'||modal==='Replace player'?'roster-dialog data-loading-modal roster-data-modal':modal==='Manage game'&&matchDetails?'data-loading-modal visit-data-modal':''} onCancel={e=>{e.preventDefault();if(!busy)show(modal==='Replace player'?'Edit groups':'')}} aria-label={modal}><div key={modal}>
      <div className="line"><h2>{ko&&modal==='Edit groups'?'Edit seeds':modal}</h2><button aria-label="Close" disabled={busy} onClick={()=>show(modal==='Replace player'?'Edit groups':'')}><X/></button></div>
      {modal==='Delete fixture'?<DeleteConfirmation message={'Delete '+p.name+' permanently? All rounds, live games, results, visits, guests, board sessions and event settings will be erased. Club player accounts stay intact.'} error={dispatchError} busy={busy} label="Delete fixture permanently" erase={erase} cancel={()=>show('')}/>:modal==='Manage game'&&match?<>{ko&&!r.auto&&live&&s.results[match.key]&&!s.manual[match.key]&&<button disabled={busy} onClick={async()=>{wait(true);setTask('Advancing…');try{if(await changeMatch(id,i,match.key,'advance',data.revision))await reloadMatch()}finally{wait(false)}}}>{busy?'Advancing…':'Advance winner'}</button>}<MatchTools id={id} index={i} revision={data.revision} s={s} m={match} names={names} r={r} done={reloadMatch} back={()=>show('')} onDetails={setMatchDetails}/></>:
      modal==='Choose player'?<div className="replacement-list">{Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b],undefined,{sensitivity:'base'})).map(v=>{
        const position=draw.indexOf(v);
        const group=groups(r).findIndex(g=>g.includes(r.order[position]));
        return <button key={v} className="replacement-option" aria-pressed={draw[slot]===v} onClick={()=>assignSeat(v)}><span>{names[v]}</span>{ko?position>=0&&position<r.count&&<small>Seed {position+1}</small>:group>=0&&<small>Group {String.fromCharCode(65+group)}</small>}<ArrowRight/></button>
      })}</div>:
      modal==='Delete round'?<><p>Permanently delete round {i+1} of {p.name} and all its results, averages and settings from Firestore? This cannot be undone.</p><p>{p.rounds.length===1?'The event and roster will remain with a fresh draft round.':'Other rounds will keep their players and results.'}</p><button className="orange" onClick={()=>revise(true)}>Delete permanently</button><button className="remove-round-cancel" autoFocus onClick={()=>show('')}>Cancel</button></>:
      modal==='Add round'?kinds.map(kind=><button key={kind} onClick={()=>{set({...p,rounds:[...p.rounds,emptyDraw(r.order,kind)]});tab(p.rounds.length);show('')}}>{kind}</button>):
      modal==='Remove round'?<><p>Remove this round and its settings from the draft? This cannot be undone after saving.</p><button className="orange" onClick={()=>{set({...p,rounds:p.rounds.filter((_,j)=>j!==i)});tab(0);show('')}}>Confirm removal</button><button className="remove-round-cancel" onClick={()=>show('')}>Cancel</button></>:
      modal==='Edit event'?<>
        <label>Event name<input value={p.name} maxLength={80} onChange={e=>set({...p,name:e.target.value})}/></label>
        <label>Details<textarea maxLength={1000} value={p.details} onChange={e=>set({...p,details:e.target.value})}/></label>
        <label>Season points by place | first to last<input key="season" defaultValue={p.season.join(', ')} placeholder="Comma separated points" onChange={e=>set({...p,season:e.target.value?e.target.value.split(',').map(Number):[]})}/></label>
        <button className="orange" onClick={()=>show('')}>Done</button></>:
      modal==='Edit groups'||modal==='Players and guests'?<>
        {!ko&&<>
          <div className="checks">{groups(r).map((_,g)=><button key={g} aria-pressed={g===group} onClick={()=>chooseGroup(g)}>Group {String.fromCharCode(65+g)}</button>)}</div>
          {groups(r)[group]?.map(v=><div key={v} className="roster-row"><span>{names[v]||'Removed player'}</span>
            <button onClick={()=>update({disabled:r.disabled?.includes(v)?r.disabled.filter(x=>x!==v):[...r.disabled||[],v]})}>{r.disabled?.includes(v)?'Enable':'Disable'}</button>
            <button aria-label={'Remove '+names[v]+' from round'} onClick={()=>{
              if(live&&groupMatches(r,groups(r)[group],group,s.results).some(m=>(m.a===v||m.b===v)&&(s.results[m.key]||s.claims[m.key]))){
                show('');say('This player has saved games. Disable them to keep results, or reset their games before removing them.');return;
              }
              resizeGroup(group,groups(r)[group].filter(x=>x!==v));chooseGroup(0)}}><Trash2/></button>
          </div>)}
          <details><summary>Add player from event or registry <ChevronDown/></summary>
          {Object.keys(names).filter(v=>!r.order.includes(v)).sort((a,b)=>names[a].localeCompare(names[b])).map(v=>
            <button key={v} disabled={!all.includes(v)&&all.length>=64} onClick={()=>{if(!all.includes(v))roster([...ids,v]);resizeGroup(group,[...groups(r)[group],v])}}><Plus/>{names[v]}</button>)}
          </details>
        </>}
        {ko&&<>
          <section className="group-editor-section"><h3>Seeds</h3>{r.order.slice(0,r.count).map((v,j)=>groupEntry(v,j,'Seed'))}</section>
          {r.order.length>r.count&&<section className="group-editor-section"><h3>Reserves</h3>{r.order.slice(r.count).map((v,j)=>groupEntry(v,r.count+j,'Reserve'))}</section>}
        {Object.keys(names).filter(v=>!r.order.includes(v)).map(v=><button key={v} disabled={!all.includes(v)&&all.length>=64} onClick={()=>{if(!all.includes(v))roster([...ids,v]);changeOrder([...r.order,v])}}><Plus/>{names[v]}</button>)}
        </>}
        <details onToggle={e=>setGuestRegisterOpen(e.currentTarget.open)}><summary>Add guests from guest register or bulk list <ChevronDown/></summary><GuestPicker roster={guestList} selected={guestSelection} change={setGuestSelection} text={guest} setText={input} limit={Math.max(0,64-all.length)} blockedNames={all.map(id=>names[id]).filter(Boolean)}/><button disabled={!Object.keys(guestSelection).length||!!guest.trim()} onClick={addGuest}>Add selected guests to {ko?'round':'group'} | {Object.keys(guestSelection).length}</button></details>
        <details><summary>League eligibility</summary>{ids.map(v=><Toggle key={v} label={names[v]||'Removed player'} on={!p.excluded.includes(v)} change={()=>set({...p,excluded:p.excluded.includes(v)?p.excluded.filter(k=>k!==v):[...p.excluded,v]})}/>)}</details>
        <button className="orange" onClick={()=>show('')}>Done</button></>:
      modal==='Replace player'?<>
        <div className="replacement-list">{replacementChoices().length?replacementChoices().map(v=><button className="replacement-option" disabled={!all.includes(v)&&all.length>=64} type="button" key={v} onClick={()=>replacePlayer(v)}><span>{names[v]}</span>{r.order.includes(v)&&<small>Swap</small>}<ArrowRight aria-hidden="true"/></button>):<p className="replacement-empty">No unassigned players are available for this round.</p>}</div>
        <button type="button" onClick={()=>show('Edit groups')}>{ko?'Back to seeds':'Back to groups'}</button></>:
      modal==='Match'&&match?<div className="dispatch">
        <strong>{names[match.a]} vs {names[match.b]}</strong>
        {s.results[match.key]?<button onClick={()=>show('Manage game')}>Manage game</button>:claim?.board?<><p>Board {claim.board}{claim.game&&' | '+tally(claim.game,r,match).left.join(' : ')}</p>
          <button onClick={()=>show('Manage game')}>Manage locked game</button></>:<>
          {p.boards.map(board=>{
            const online=data.connected.includes(board);
            return <button key={board} disabled={busy||!online||occupied.has(board)} onClick={()=>sendToBoard(board)}>
              {busy&&task.endsWith('Board '+board)?'Sending…':'Send to Board '+board}<span>{!online?'Offline':occupied.has(board)?'Busy':<ArrowRight/>}</span>
            </button>
          })}
          {claim?<button onClick={()=>show('Manage game')}>Manage paused game</button>:<button disabled={busy} onClick={()=>show('Match result')}>Enter result manually</button>}
        </>}
        {dispatchError&&<p role="alert">{dispatchError}</p>}
      </div>:
      modal==='Match result'&&match?<Score admin editing={!!corrections} r={r} m={match} names={names} s={s} run={async(action,score)=>{
        if(corrections&&score){
          if(!validScore(r,match,score))return false;
          const updated={...corrections,[match.key]:score};
          const checked=correctedResults(r,data.history[i].results,updated);
          if(checked.changedPairing)return checked.error;
          correct(updated);say('Result updated. Save changes to keep it.');show('');return true;
        }
        if(!await changeMatch(id,i,match.key,action,data.revision,score))return false;
        const next=await loadEditor(id);if(next){setData(next);set(next.plan);roster(next.ids)}show('');return true;
      }}/>:options&&<div className="setting-options">{options.values.map(v=><button aria-pressed={v===options.current} key={v} onClick={()=>{options.choose(v);show('')}}>{numericText(v)}</button>)}</div>}
    </div></dialog>
  </div>
}
