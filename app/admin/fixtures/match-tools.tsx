'use client';
import {useState} from 'react';
import {DialogSkeleton} from '../../modal-skeleton';
import {manageMatch,matchVisits,type loadEditor} from './actions';
import {Score} from './table';
import type {Match,Names,Round} from '@/lib/fixtures';
import {memberFor,type Leg} from '@/lib/scoring';

type Sheet=NonNullable<Awaited<ReturnType<typeof loadEditor>>>['history'][string];
export function MatchTools({id,index,m,r,s,names,revision,done,back,onDetails,lineups}:{
  id:string;index:number;m:Match;r:Round;s:Sheet;names:Names;revision:number;
  lineups?:Record<string,string[]>;done:()=>Promise<void>;back:()=>void;onDetails:(expanded:boolean)=>void;
}){
  const [mode,setMode]=useState(''),[error,say]=useState(''),[busy,wait]=useState('');
  const [legs,setLegs]=useState<Leg[]>([]);
  const old=s.results[m.key],claim=s.claims[m.key];
  const expected=claim?claim.token+':'+claim.version:JSON.stringify(old||null);
  async function apply(change:Parameters<typeof manageMatch>[4]){
    if(busy)return false;
    wait(change.type);say('');
    try{
      const problem=await manageMatch(id,index,m.key,revision,change,expected);
      if(problem){say(problem);return problem}
      await done();return true;
    }catch{
      const message='Could not update this game. Reset dependent knockout games first or refresh the fixture.';
      say(message);return message;
    }finally{wait('')}
  }
  async function visits(){
    wait('load');say('');setLegs([]);setMode('visits');onDetails(true);
    try{
      const values=await matchVisits(id,index,m.key);
      if(!values.length)return say('No visits were recorded for this match. Use Change result.');
      setLegs(values);setMode('visits');
    }catch{say('Could not load visits. Try again.')}finally{wait('')}
  }
  function patch(i:number,change:Partial<Leg>){
    setLegs(legs.map((leg,j)=>i===j?{...leg,...change}:leg));
  }
  return <div className="match-tools">
    <strong>{names[m.a]} vs {names[m.b]}</strong>
    {mode==='result'?<Score r={r} m={m} names={names} s={s} editing run={(_,score)=>score?apply({type:'result',score}):Promise.resolve(false)}/>:
    mode==='visits'&&busy==='load'?<DialogSkeleton label="Loading recorded visits" rows={9}/>:mode==='visits'&&!legs.length?null:mode==='visits'?<form onSubmit={e=>{e.preventDefault();void apply({type:'visits',legs})}}>
      {legs.map((leg,i)=><section key={i}>
        <h3>Leg {i+1}</h3>
        <div className="visit-edit">{leg.visits.map((v,j)=><label key={j}>
          {lineups?.[(j+leg.starter)%2?m.b:m.a]?.[memberFor(leg,j)??0]??names[(j+leg.starter)%2?m.b:m.a]}
          <input required aria-label={'Leg '+(i+1)+' visit '+(j+1)} inputMode="numeric" maxLength={3} value={Number.isNaN(v)?'':v}
            onChange={e=>patch(i,{visits:leg.visits.map((x,k)=>k===j?e.target.value===''?NaN:Number(e.target.value):x)})}/>
        </label>)}</div>
        <div className="checks">Checkout darts {[1,2,3].map(n=><button key={n} type="button" aria-pressed={n===leg.checkout} onClick={()=>patch(i,{checkout:n})}>{n}</button>)}</div>
      </section>)}
      <button className="orange" disabled={!!busy}>{busy?'Saving visits…':'Save visits'}</button>
    </form>:mode==='reset'||mode==='swap'?<>
      <p>{mode==='reset'?'Erase all visits, averages and the result for this game? This releases the board and reopens the round if completed. This cannot be undone.':'Exchange all visits, starts, legs and averages between these two players? The player register stays unchanged.'}</p>
      <button className="orange" disabled={!!busy} onClick={()=>apply({type:mode})}>{mode==='reset'?busy?'Resetting…':'Reset game':busy?'Swapping…':'Swap all scores'}</button>
    </>:<>
      {old&&<><button disabled={!!busy} onClick={()=>setMode('result')}>Change result</button>
      <button disabled={!!busy} onClick={visits}>{busy==='load'?'Loading visits…':'Edit individual scores'}</button></>}
      {claim?.board>0&&<button disabled={!!busy} onClick={()=>apply({type:'unlock'})}>{busy==='unlock'?'Unlocking…':'Unlock board and keep scores'}</button>}
      {!r.doubles&&<button disabled={!!busy} onClick={()=>setMode('swap')}>Swap all scores</button>}
      <button disabled={!!busy} onClick={()=>setMode('reset')}>Reset game</button>
    </>}
    {mode!=='result'&&error&&<p role="alert">{error}</p>}
    <button disabled={!!busy} onClick={()=>{if(mode){say('');setMode('');onDetails(false)}else back()}}>Cancel</button>
  </div>
}
