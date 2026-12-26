'use client';
import {LiveReadGate} from '@/app/live-read-gate';
import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Check,Eye,EyeOff,LockKeyhole,SlidersHorizontal,Trash2,X,Maximize,Minimize} from 'lucide-react';
import {matches,previewDraw,plannedLayout,type Match} from '@/lib/fixtures';
import {navigateDocument} from '@/app/route-handoff';
import {openMatch} from '../../board/actions';
import {editorPulse,loadEditor,finishRound,changeMatch,setPublicSchedule,showPassword,removeFixture} from './actions';
import {nextDoublesRound} from '../team-fixture-actions';
import {PublicActions} from './public-actions';
import {Tables,Score,blank} from './table';
import {MatchTools} from './match-tools';
import {DeleteConfirmation} from './delete-confirmation';

type Data=NonNullable<Awaited<ReturnType<typeof loadEditor>>>;
export default function DoublesLiveEditor({id,initial}:{id:string;initial:Data}){
 const [data,setData]=useState(initial),[index,tab]=useState(initial.active>=0?initial.active:Math.max(0,initial.plan.rounds.length-1));
 const [busy,wait]=useState(false),[notice,say]=useState(''),[selected,pick]=useState<string>(),[showDetails,details]=useState(false),[remove,setRemove]=useState(false),[full,expand]=useState(false),[password,reveal]=useState('');
 const dialog=useRef<HTMLDialogElement>(null),area=useRef<HTMLDivElement>(null),latest=useRef(data),working=useRef(false);
 latest.current=data;
 const plan=data.plan,r=plan.rounds[index],s=data.history[index]??blank,live=data.active===index,played=!!data.history[index],completed=played&&!live;
 const m=matches(r,s.results,s.manual).find(v=>v.key===selected);
 const occupied=new Set(Object.values(s.claims).map(c=>c.board));
 useEffect(()=>{if((selected||remove)&&!dialog.current?.open)dialog.current?.showModal();else if(!selected&&!remove)dialog.current?.close()},[selected,remove]);
 useEffect(()=>{if(!password)return;const clear=()=>reveal('');const timer=setTimeout(clear,30000);document.addEventListener('visibilitychange',clear);return()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',clear)}},[password]);
 useEffect(()=>{
   let disposed=false,pending=false;
   const gate=new LiveReadGate();
   async function poll(force=false){if(disposed||pending||working.current||document.hidden||latest.current.active<0)return;pending=true;try{
     const ticket=await gate.check(15000,force);if(!ticket||disposed||working.current)return;
     const old=latest.current,pulse=await editorPulse(id,old.revision,old.active);gate.success(ticket);
     if(disposed||working.current||latest.current!==old)return;
     if(pulse?.reload){const next=await loadEditor(id);if(next&&!disposed)setData(next)}
     else if(pulse)setData({...old,connected:pulse.connected,publicVisible:pulse.publicVisible,history:{...old.history,[old.active]:pulse.sheet}});
   }catch{gate.failure();if(!disposed)say('Reconnecting. Last confirmed fixture shown.')}finally{pending=false}}
   const timer=setInterval(()=>void poll(),2500);const wake=()=>{if(!document.hidden)void poll(true)};document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);return()=>{disposed=true;clearInterval(timer);document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake)};
 },[id]);
 async function reload(){const result=await loadEditor(id);if(!result)throw Error();latest.current=result;setData(result)}
 async function run(action:()=>Promise<boolean|string>,success:string){if(working.current)return false;working.current=true;wait(true);say('');try{
   const result=await action();if(result!==true&&result!==''){say(typeof result==='string'?result:'Check board availability and round status.');return false}
   await reload();say(success);return true;
 }catch{say('Unable to confirm the change. Reload and check before retrying.');return false}finally{working.current=false;wait(false)}}
 function close(){pick(undefined);setRemove(false);details(false)}
 async function board(n:number){if(!m)return;const ok=await run(()=>openMatch(id,index,m.key,data.revision,n),'Assigned to Board '+n);if(ok)close()}
 const preview=!played?previewDraw(plannedLayout(r)):null;
 const publicActions=<PublicActions id={id} visible={data.publicVisible} busy={busy} canPublish change={v=>void run(()=>setPublicSchedule(id,v),v?'Published to Club Events.':'Removed from public schedule.')}/>;
 return <div ref={area} className={full?'fx expanded':'fx'}>
   <div className="fx-head"><h1>{plan.name}</h1><div className={live?"fixture-head-actions fixture-live-actions":"fixture-head-actions"}>
     {live&&publicActions}
     {live?<button className="orange fixture-round-finish" disabled={busy} onClick={()=>run(()=>finishRound(id,index),'Round complete')}>Finish round</button>:!played?<button className="orange" disabled={busy||data.active>=0} onClick={()=>run(()=>nextDoublesRound(id,data.revision,index),'Round live')}>Start round<ArrowRight/></button>:<button disabled>Completed</button>}
     {!live&&publicActions}
   </div></div>
   <nav className="round-tabs">{plan.rounds.map((round,j)=><button key={j} aria-current={index===j?'page':undefined} disabled={busy} onClick={()=>{tab(j);close();say('')}}>{round.kind}{data.history[j]&&<Check/>}</button>)}</nav>
   {notice&&<p role="status">{notice}</p>}
   <div className="workspace"><article className="glass draws">
     <div className="line"><h2>{r.kind}</h2><span>Doubles | {live?'Live':completed?'Complete':'Upcoming'}</span><button className="expand" aria-label={full?'Exit full screen':'Full screen bracket'} onClick={async()=>{if(full){expand(false);if(document.fullscreenElement)await document.exitFullscreen()}else{expand(true);try{await area.current?.requestFullscreen()}catch{}}}}>{full?<Minimize/>:<Maximize/>}</button></div>
     {preview?<><p>Qualifying pairs will be confirmed when this round starts.</p><Tables {...preview} planned participantLabel="Pair" showLegRules/></>:<Tables r={r} s={s} names={plan.guests} lineups={plan.lineups} participantLabel="Pair" showLegRules complete={completed} pick={match=>{if(!busy){pick(match.key);say('');details(false)}}}/>}
   </article><div className="rules"><article className="glass"><h2><SlidersHorizontal/>Round settings</h2>
     {([['Game',r.game],['Finish',r.doubleIn?'Double in & out':'Double out'],['Legs',(r.best?'Best of ':'First to ')+r.legs],['Pairs',r.kind==='Round robin'?r.order.length:r.count],['Placement',r.placement]] as const).map(([label,value])=><div className="setting" key={label}><span>{label}</span><strong>{value}</strong></div>)}
     <details className="advanced-settings"><summary>Advanced settings</summary><div className="advanced-fields"><p>Match order | {r.showOrder?'On':'Off'}</p><p>Averages | {r.averages?'On':'Off'}</p>{r.kind==='Round robin'?<><p>Draw | {r.draw?'Enabled':'Disabled'}</p>{r.points&&<p>Match points | {r.win} win / {r.tie} draw / {r.loss} loss</p>}</>:<><p>Advance | {r.auto?'Automatic':'Manual'}</p>{r.stages.map((st,j)=><div className="setting" key={j}><span>{st.name}</span><strong>{st.best?'Best of ':'First to '}{st.legs}</strong></div>)}</>}</div></details>
   </article><article className="glass"><h2><LockKeyhole/>Board access</h2>
     {plan.boards.map(n=><div className="setting" key={n}><span>Board {n}</span><strong>{data.connected.includes(n)?'Connected':'Idle'}</strong></div>)}
     <div className="pass"><LockKeyhole/><span>Event password</span><input readOnly aria-label="Event password" type={password?'text':'password'} value={password} placeholder="Saved"/><button aria-label={password?'Hide password':'Reveal password'} disabled={busy} onClick={async()=>{if(password)reveal('');else try{reveal(await showPassword(id))}catch{say('Unable to reveal password.')}}}>{password?<EyeOff/>:<Eye/>}</button></div>
     <button className="erase-fixture" disabled={busy} onClick={()=>setRemove(true)}><Trash2/>Delete fixture</button>
   </article></div></div>
   <dialog ref={dialog} className={remove?'fixture-delete-confirm':showDetails?'data-loading-modal visit-data-modal':undefined} aria-label={remove?'Delete fixture':'Manage doubles match'} onCancel={e=>{e.preventDefault();if(!busy)close()}} onClick={e=>{if(e.target===dialog.current&&!busy)close()}}><div><div className="line"><h2>{remove?'Delete fixture':'Match'}</h2><button aria-label="Close" disabled={busy} onClick={close}><X/></button></div>
     {remove?<DeleteConfirmation message={'Delete '+plan.name+' permanently? All rounds, games and results will be erased. Player accounts remain unchanged.'} busy={busy} error={notice} label="Delete fixture permanently" cancel={close} erase={async()=>{wait(true);try{if(await removeFixture(id,data.revision)===true)navigateDocument('/admin/fixtures',true);else say('Unable to delete fixture. Reload and try again.')}catch{say('Unable to confirm deletion.')}finally{wait(false)}}}/>:m?<>{notice&&<p role="status">{notice}</p>}
       {!s.results[m.key]&&!s.claims[m.key]?.board&&live?<><strong>{plan.guests[m.a]} vs {plan.guests[m.b]}</strong><div className="stations">{plan.boards.map(n=><button key={n} disabled={busy||occupied.has(n)||!data.connected.includes(n)} onClick={()=>board(n)}>Board {n}</button>)}</div>{!s.claims[m.key]&&<Score r={r} m={m} s={s} names={plan.guests} admin run={(action,score)=>run(()=>changeMatch(id,index,m.key,action,data.revision,score),'Result saved')}/>}</>:<>
       {live&&s.results[m.key]&&!r.auto&&r.kind!=='Round robin'&&!s.manual[m.key]&&<button disabled={busy} onClick={()=>run(()=>changeMatch(id,index,m.key,'advance',data.revision),'Winner advanced')}>Advance winner</button>}
       <MatchTools key={m.key} id={id} index={index} revision={data.revision} s={s} m={m} names={plan.guests} lineups={plan.lineups} r={r} done={reload} back={close} onDetails={details}/>
       </>}</>:null}
   </div></dialog>
 </div>;
}
