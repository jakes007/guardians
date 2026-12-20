'use client';
import {useEffect,useState,useRef,type ReactNode} from 'react';
import {Maximize,Minimize,ArrowUp,ArrowDown,ArrowRight,Check,ChevronDown,Eye,EyeOff,LockKeyhole,Pencil,Plus,Shuffle,SlidersHorizontal,Trash2,Users,X} from 'lucide-react';
import {kinds,makeRound,stageNames,groups,schedule,standings,type Round,type Kind,type Match,type Results,validScore,correctedResults} from '@/lib/fixtures';
import {loadEditor,saveEditor,finishRound,changeMatch,reviseCompleted} from './actions';
import {openMatch} from '../../board/actions';
import {tally} from '@/lib/scoring';
import {Tables,Score,blank} from './table';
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
  const [i,tab]=useState(Math.max(initial.active,0)),[modal,show]=useState(''),[password,pass]=useState(''),[visible,see]=useState(false);
  const [busy,wait]=useState(false),[notice,say]=useState(''),[guest,input]=useState(''),[match,pick]=useState<Match>();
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
  const r=p.rounds[i],live=data.active===i,locked=!!data.history[i]||data.active>=0,ko=r.kind!=='Round robin',s=corrections?{...data.history[i],results:corrections}:data.history[i]||blank;
  const canRemoveRound=data.active<0&&!corrections&&!seats&&!busy&&p.rounds.length>1&&!Object.keys(data.history).some(k=>+k>=i);
  const names={...data.names,...p.guests},all=[...ids,...Object.keys(p.guests)];
  const dirty=data.active<0&&(!!corrections||!!seats||p!==data.plan||password!=='');
  useEffect(()=>{const el=dialog.current;if(!el)return;if(modal&&!el.open)el.showModal();else if(!modal&&el.open)el.close()},[modal]);
  useEffect(()=>{
    const selected=dialog.current?.querySelector<HTMLButtonElement>('.setting-options [aria-pressed=true]');
    selected?.focus({preventScroll:true});
    selected?.scrollIntoView({block:'center'});
  },[modal]);
  useEffect(()=>{if(modal!=='Edit groups')setMoveFocus(null)},[modal]);
  useEffect(()=>{
    if(!dirty||busy)return;
    const warn=(e:BeforeUnloadEvent)=>e.preventDefault();
    window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);
  },[dirty,busy]);
  useEffect(()=>{
    if(data.active<0)return;
    let valid=true;
    const t=setInterval(async()=>{if(!document.hidden&&(!document.querySelector('dialog[open]')||modal==='Match')){const next=await loadEditor(id).catch(()=>null);if(valid&&next){setData(next);set(next.plan)}}},5000);
    return()=>{valid=false;clearInterval(t)};
  },[data.active,data.revision,id,modal]);
  function update(change:Partial<Round>){
    const next={...r,...change};
    if(next.count<4)next.third=false;
    if(change.count!==undefined&&change.count!==r.count||change.kind||change.third!==undefined){
      next.stages=stageNames(next.kind,Math.max(2,next.count),next.third).map((name,j)=>({...next.stages[j],name:change.third!==undefined&&!change.kind?next.stages[j]?.name||name:name,legs:next.stages[j]?.legs||next.legs,best:next.stages[j]?.best??next.best}));
    }
    set({...p,rounds:p.rounds.map((v,j)=>i===j?next:v)});say('');
  }
  function select(label:string,current:string,values:string[],choose:(v:string)=>void){
    return <div className="setting"><span>{label}</span><button onClick={()=>{menu({values,current,choose});show(label)}}><span>{numericText(current)}</span><ChevronDown/></button></div>
  }
  function toggle(label:string,k:'averages'|'showOrder'|'draw'|'auto'|'third'|'stats'|'points'){
    return <Toggle label={label} on={r[k]} change={()=>update({[k]:!r[k]})}/>
  }
  function placement(value:string){
    let order=r.order.slice();
    if(value==='Shuffle')order=shuffled(order);
    if(value==='Rank bands'){
      const prev=p.rounds[i-1],results=data.history[i-1]?.results;
      if(!prev||prev.kind!=='Round robin'||!results||!Object.keys(results).length){say('Complete a round robin first to use rankings.');return}
      const ranked=groups(prev).flatMap((a,g)=>standings(prev,a,schedule(a,g),results)).sort((a,b)=>a.rank-b.rank||b.points-a.points).map(v=>v.id);
      order=[...ranked.filter(v=>order.includes(v)),...order.filter(v=>!ranked.includes(v))];
    }
    update({order,placement:value});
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
  function addGuest(){
    const list=guest.split('\n').map(v=>v.trim()).filter(Boolean);
    if(!list.length||list.some(v=>v.length>80)||all.length+list.length>64){say("Use names up to 80 characters and up to 64 players.");show("");return}
    const guests={...p.guests},order=r.order.slice();
    for(const name of list){const key='guest-'+crypto.randomUUID();guests[key]=name;order.push(key)}
    changeOrder(order);set(old=>({...old,guests}));input('');show('');
  }
  function assignSeat(player:string){
    const order=(seats||r.order).slice();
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
    wait(true);say('');show('');
    try{
      const error=await reviseCompleted(id,data.revision,i,remove?'delete':{round:r,results:corrections!});
      if(error){say(error);return}
      const next=await loadEditor(id);
      if(!next)throw Error();
      setData(next);set(next.plan);tab(Math.min(i,next.plan.rounds.length-1));correct(undefined);
      say(remove?'Round deleted':'Changes saved');
    }catch{say('Could not confirm changes. Reload to check the event.')}finally{wait(false)}
  }
  async function save(start=-1){
    wait(true);say('');
    try{
      const error=await saveEditor(id,data.revision,p,ids,password,start);
      if(error){say(error);return}
      pass('');const next=await loadEditor(id);
      if(next){setData(next);set(next.plan);say(start<0?'Draft saved':'Round live')}
    }catch{say('Could not confirm save. Reload to check the event.')}finally{wait(false)}
  }
  async function sendToBoard(board:number){
    if(!match||busy)return;
    wait(true);
    try{
      const sent=await openMatch(id,i,match.key,data.revision,board);
      const latest=await loadEditor(id);
      if(latest)setData(latest);
      if(sent){show('');say('Match sent to Board '+board)}
      else setDispatchError('Check that the tablet is connected and both players are free.');
    }catch{setDispatchError('Could not confirm assignment. Check the board before retrying.')}
    finally{wait(false)}
  }
  const claim=match?s.claims[match.key]:undefined;
  const occupied=new Set(Object.values(s.claims).map(c=>c.board));
  const boardPath='/board/'+id;
  return <div ref={area} className={full?"fx expanded":"fx"}>
    <div className="fx-head"><h1>{p.name}</h1><button aria-label="Edit event" disabled={data.active>=0||!!corrections||busy} onClick={()=>show('Edit event')}><Pencil/></button>
      {corrections?<><button disabled={busy} onClick={()=>{set(data.plan);correct(undefined);say('')}}>Cancel</button><button className="orange" disabled={busy} onClick={()=>revise()}>Save changes</button></>:
      data.active<0&&locked&&!dirty?<><button disabled={busy} onClick={()=>{correct(s.results);say('Select a result to correct it, then save changes.')}}>Edit round</button><button className="delete-round" disabled={busy} onClick={()=>show('Delete round')}>Delete round</button></>:
      data.active<0?<><button disabled={busy||!!seats} onClick={()=>save()}>Save draft</button><button className="orange" disabled={busy||locked||!!seats} onClick={()=>save(i)}>{locked?'Completed':'Start round'}<ArrowRight/></button></>:<button className="orange" disabled={busy} onClick={async()=>{
        if(!live){tab(data.active);return}
        wait(true);try{if(await finishRound(id,i)){const next=await loadEditor(id);if(next){setData(next);set(next.plan);say('Round complete')}}else say('Record every result and advance all manual winners first.')}catch{say('Could not finish round.')}finally{wait(false)}
      }}>{live?'Finish round':'View live round'}</button>}
    </div>
    <nav className="round-tabs">{p.rounds.map((round,j)=><button disabled={!!corrections||!!seats||busy} key={j} aria-current={i===j?'page':undefined} onClick={()=>{tab(j);say('')}}>{round.kind==='Round robin'?<>Round <span className="numeric-data">{j+1}</span></>:round.kind}{data.history[j]&&<Check/>}</button>)}
      {data.active<0&&!corrections&&!seats&&!busy&&p.rounds.length<16&&<button onClick={()=>show('Add round')}><Plus/>Add round</button>}{canRemoveRound&&<button onClick={()=>show('Remove round')}><Trash2/>Delete round</button>}</nav>
    {notice&&<p role="status">{notice}</p>}
    <div className="workspace">
      <article className="glass draws">
        <div className="line"><h2>{r.kind}</h2><button disabled={locked||!!seats} onClick={()=>show(ko?'Edit groups':'Guests')}>{ko?<><Users/>Edit seeds</>:<><Plus/>Guests</>}</button><button aria-label="Shuffle players" disabled={locked||!!seats} onClick={()=>placement('Shuffle')}><Shuffle/></button><button className="expand" aria-label={full?'Exit full screen':'Full screen bracket'} onClick={async()=>{
          if(full){expand(false);if(document.fullscreenElement)await document.exitFullscreen()}
          else{expand(true);try{await area.current?.requestFullscreen()}catch{/* Keep viewport mode on iOS. */}}
        }}>{full?<Minimize/>:<Maximize/>}</button></div>
        {seats&&<div className="seat-warning" role="alert">Choose a different player for one of the highlighted places.<button onClick={()=>setSeats(undefined)}>Undo</button></div>}
        {r.order.length<2?<p>Add at least two players.</p>:<Tables r={r} names={names} s={s} seats={seats} duplicates={duplicates} choosePlayer={!locked&&!busy?j=>{setSlot(j);show('Choose player')}:undefined} pick={live||corrections?m=>{pick(m);setDispatchError('');show(live&&!s.results[m.key]?'Match':'Match result')}:undefined}/>}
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
            select('Groups',r.groups+' × '+Math.ceil(r.order.length/r.groups)+' players',numbers(Math.floor(r.order.length/2)).map(n=>n+' × '+Math.ceil(r.order.length/+n)+' players'),v=>update({groups:parseInt(v)}))}
          {select('Placement',r.placement,['Manual','Shuffle',...(i?['Rank bands']:[])],placement)}</fieldset>
          <label className="league-switch">Include in league stats<input type="checkbox" role="switch" checked={r.stats} onChange={e=>update({stats:e.target.checked})}/></label>
          <details className="advanced-settings"><summary>Advanced settings <ChevronDown/></summary><div className="advanced-fields">
            <fieldset disabled={!!corrections}>{select('Format',r.kind,kinds,v=>update({kind:v as Kind,third:false,draw:false,count:r.order.length}))}</fieldset>
            {!ko?<><fieldset disabled={!!corrections}>{select('Group size',String(Math.ceil(r.order.length/r.groups)),numbers(r.order.length,2),v=>update({groups:Math.min(Math.floor(r.order.length/2),Math.ceil(r.order.length/+v))}))}</fieldset>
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
          <fieldset disabled={data.active>=0||!!corrections||busy}><div className="checks">{[1,2,3].map(b=><Toggle key={b} label={'Board '+b} on={p.boards.includes(b)} change={()=>set({...p,boards:p.boards.includes(b)?p.boards.filter(v=>v!==b):[...p.boards,b].sort()})}/>)}</div>
          <div className="pass"><LockKeyhole/><span>Event password</span><input aria-label="Event password" type={visible?'text':'password'} autoComplete="new-password" value={password} placeholder={data.locked?'Saved':'6+ chars'} onChange={e=>pass(e.target.value)}/><button aria-label="Toggle password visibility" onClick={()=>see(!visible)}>{visible?<EyeOff/>:<Eye/>}</button></div></fieldset>
          {live&&<div className="board-status">{p.boards.map(board=><div className="line" key={board}>
            <strong>Board {board}</strong><span>{!data.connected.includes(board)?'Offline':occupied.has(board)?'In play':'Ready'}</span>
          </div>)}</div>}
          {data.active>=0&&<div className="checks"><a href={boardPath}>Open board</a><button onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+boardPath);say('Board link copied')}catch{say(location.origin+boardPath)}}}>Copy link</button></div>}
        </article>
      </div>
    </div>
    <dialog ref={dialog} className={modal==='Choose player'||modal==='Edit groups'||modal==='Replace player'?'roster-dialog':''} onCancel={e=>{e.preventDefault();show(modal==='Replace player'?'Edit groups':'')}} aria-label={modal}><div key={modal}>
      <div className="line"><h2>{ko&&modal==='Edit groups'?'Edit seeds':modal}</h2><button aria-label="Close" onClick={()=>show(modal==='Replace player'?'Edit groups':'')}><X/></button></div>
      {modal==='Choose player'?<div className="replacement-list">{Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b],undefined,{sensitivity:'base'})).map(v=>{
        const position=(seats||r.order).indexOf(v);
        const group=groups(r).findIndex(g=>g.includes(r.order[position]));
        return <button key={v} className="replacement-option" aria-pressed={(seats||r.order)[slot]===v} onClick={()=>assignSeat(v)}><span>{names[v]}</span>{group>=0&&<small>Group {String.fromCharCode(65+group)}</small>}<ArrowRight/></button>
      })}</div>:
      modal==='Delete round'?<><p>Permanently delete round {i+1} of {p.name} and all its results, averages and settings from Firestore? This cannot be undone.</p><p>{p.rounds.length===1?'The event and roster will remain with a fresh draft round.':'Other rounds will keep their players and results.'}</p><button autoFocus onClick={()=>show('')}>Cancel</button><button className="delete-round" onClick={()=>revise(true)}>Delete permanently</button></>:
      modal==='Add round'?kinds.map(kind=><button key={kind} onClick={()=>{set({...p,rounds:[...p.rounds,makeRound(r.order,kind)]});tab(p.rounds.length);show('')}}>{kind}</button>):
      modal==='Remove round'?<><p>Remove this round and its settings from the draft? This cannot be undone after saving.</p><button className="orange" onClick={()=>{set({...p,rounds:p.rounds.filter((_,j)=>j!==i)});tab(0);show('')}}>Confirm removal</button><button className="remove-round-cancel" onClick={()=>show('')}>Cancel</button></>:
      modal==='Edit event'?<>
        <label>Event name<input value={p.name} maxLength={80} onChange={e=>set({...p,name:e.target.value})}/></label>
        <label>Details<textarea maxLength={1000} value={p.details} onChange={e=>set({...p,details:e.target.value})}/></label>
        <label>Season points by place | first to last<input key="season" defaultValue={p.season.join(', ')} placeholder="Comma separated points" onChange={e=>set({...p,season:e.target.value?e.target.value.split(',').map(Number):[]})}/></label>
        <button className="orange" onClick={()=>show('')}>Done</button></>:
      modal==='Edit groups'||modal==='Guests'?<>
        {ko&&<>
          <section className="group-editor-section"><h3>Seeds</h3>{r.order.slice(0,r.count).map((v,j)=>groupEntry(v,j,'Seed'))}</section>
          {r.order.length>r.count&&<section className="group-editor-section"><h3>Reserves</h3>{r.order.slice(r.count).map((v,j)=>groupEntry(v,r.count+j,'Reserve'))}</section>}
        {Object.keys(names).filter(v=>!r.order.includes(v)).map(v=><button key={v} disabled={!all.includes(v)&&all.length>=64} onClick={()=>{if(!all.includes(v))roster([...ids,v]);changeOrder([...r.order,v])}}><Plus/>{names[v]}</button>)}
        </>}
        <label>Guests | one name per line<textarea value={guest} onChange={e=>input(e.target.value)}/></label><button onClick={addGuest}>Add guests</button>
        <details><summary>League eligibility</summary>{ids.map(v=><Toggle key={v} label={names[v]||'Removed player'} on={!p.excluded.includes(v)} change={()=>set({...p,excluded:p.excluded.includes(v)?p.excluded.filter(k=>k!==v):[...p.excluded,v]})}/>)}</details>
        <button className="orange" onClick={()=>show('')}>Done</button></>:
      modal==='Replace player'?<>
        <div className="replacement-list">{replacementChoices().length?replacementChoices().map(v=><button className="replacement-option" disabled={!all.includes(v)&&all.length>=64} type="button" key={v} onClick={()=>replacePlayer(v)}><span>{names[v]}</span>{r.order.includes(v)&&<small>Swap</small>}<ArrowRight aria-hidden="true"/></button>):<p className="replacement-empty">No unassigned players are available for this round.</p>}</div>
        <button type="button" onClick={()=>show('Edit groups')}>{ko?'Back to seeds':'Back to groups'}</button></>:
      modal==='Match'&&match?<div className="dispatch">
        <strong>{names[match.a]} vs {names[match.b]}</strong>
        {s.results[match.key]?<p>Match complete</p>:claim?<><p>Board {claim.board}{claim.game&&' | '+tally(claim.game,r,match).left.join(' : ')}</p>
          {!claim.game?.visits.length&&!claim.game?.legs.some(Boolean)&&<button disabled={busy} onClick={async()=>{
            wait(true);
            try{
              if(await changeMatch(id,i,match.key,'release',data.revision)){
                const latest=await loadEditor(id);if(latest)setData(latest);show('');
              }else setDispatchError('The board has changed. Reopen the match.');
            }catch{setDispatchError('Could not release the board.')}finally{wait(false)}
          }}>Release board</button>}</>:<>
          {p.boards.map(board=>{
            const online=data.connected.includes(board);
            return <button key={board} disabled={busy||!online||occupied.has(board)} onClick={()=>sendToBoard(board)}>
              Send to Board {board}<span>{!online?'Offline':occupied.has(board)?'Busy':<ArrowRight/>}</span>
            </button>
          })}
          <button disabled={busy} onClick={()=>show('Match result')}>Enter result manually</button>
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
        const next=await loadEditor(id);if(next)setData(next);show('');return true;
      }}/>:options&&<div className="setting-options">{options.values.map(v=><button aria-pressed={v===options.current} key={v} onClick={()=>{options.choose(v);show('')}}>{numericText(v)}</button>)}</div>}
    </div></dialog>
  </div>
}
