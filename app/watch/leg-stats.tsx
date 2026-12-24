'use client';
import {useEffect,useState} from 'react';
import type {Feed,PlayerNameParts,PublicMatchHistory} from '@/lib/live-boards';
import {frameFromRows,combineFrames,frameAverage,type StatsFrame} from '@/lib/match-stats';
import './leg-stats.css';
import {DialogSkeleton} from '../modal-skeleton';

function StackedName({name,parts}:{name:string;parts?:PlayerNameParts|null}){
  const [first,...rest]=name.trim().split(/\s+/);
  const firstName=parts?.firstName??first,surname=parts?.surname??rest.join(' ');
  return <strong className="fixture-player-name"><span>{firstName}</span>{surname&&<span>{surname}</span>}</strong>;
}

export function FixtureLegHeader({players,legs,playerNames}:{players:string[];legs:number[];playerNames?:(PlayerNameParts|null)[]}){
  return <div className="fixture-leg-header">
    <StackedName name={players[0]} parts={playerNames?.[0]}/>
    <div className="fixture-leg-score" role="group" aria-label={players[0]+' '+legs[0]+' legs, '+players[1]+' '+legs[1]+' legs'}><b>{legs[0]}</b><span>Legs</span><b>{legs[1]}</b></div>
    <StackedName name={players[1]} parts={playerNames?.[1]}/>
  </div>;
}

type FeedBoard=Feed[number]['boards'][number];
type Board=Pick<FeedBoard,'players'|'playerNames'|'left'|'legs'>&{members?:string[][];detail:Pick<NonNullable<FeedBoard['detail']>,'rows'|'currentLeg'|'roundIndex'|'historyKey'|'id'|'game'|'checkout'|'averages'>|null;lastGame?:Pick<NonNullable<FeedBoard['lastGame']>,'historyKey'>|null};
type Props={board?:Board;eventId?:string;roundIndex?:number;gameId?:string;completed?:boolean;revision?:string|number;loadReviewFrames?:(signal:AbortSignal)=>Promise<StatsFrame[]|null>};
export function LegStats({board:b,eventId,roundIndex,gameId,completed=false,revision,loadReviewFrames}:Props){
  const d=b?.detail;
  const prior=d?Math.max(0,(d.currentLeg??((b!.legs[0]+b!.legs[1])-(d.checkout?1:0)+1))-1):0;
  const current=d&&b?frameFromRows(d.rows,b.left,d.game):null;
  const [choice,select]=useState<'auto'|'match'|number>('auto');
  const [history,setHistory]=useState<{url:string;data:PublicMatchHistory|null}>();
  const [failed,setFailed]=useState('');
  const [retry,setRetry]=useState(0);
  const round=roundIndex??d?.roundIndex,game=gameId??d?.id;
  const stamp=completed?'final-'+(revision??b?.lastGame?.historyKey??d?.historyKey??''):d?.historyKey??String(prior);
  const privateReview=completed&&!!loadReviewFrames;
  const local=privateReview&&current&&prior===0?[current]:undefined;
  const url=!local&&(completed||prior>0)&&eventId&&round!=null&&game?(privateReview?'board-review:':'/api/public-match?')+new URLSearchParams({event:eventId,round:String(round),game,at:stamp}):'';
  useEffect(()=>{
    if(!url)return;
    const controller=new AbortController();
    setFailed('');
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(9000)]);
    const load=privateReview&&b?loadReviewFrames(signal).then(frames=>{if(!frames)throw Error();return {players:b.players,playerNames:b.playerNames,legs:b.legs,...(b.members?{members:b.members}:{}),completed:true,prior,averages:d?.averages??null,frames}}):fetch(url,{signal}).then(async res=>{if(!res.ok)throw Error();return await res.json() as PublicMatchHistory|null});
    load.then(value=>{
      if(!controller.signal.aborted)setHistory({url,data:value});
    }).catch(()=>{if(!controller.signal.aborted)setFailed(url)});
    return ()=>controller.abort();
  },[url,retry]);
  const data=history?.url===url?history.data:undefined;
  const error=!!url&&failed===url,loading=!!url&&data===undefined&&!error;
  const players=completed?data?.players??b?.players:b?.players??data?.players;
  const legs=completed?data?.legs??b?.legs:b?.legs??data?.legs;
  const playerNames=completed?data?.playerNames??b?.playerNames:b?.playerNames??data?.playerNames;
  const members=completed?data?.members??b?.members:b?.members??data?.members;
  const past=local??data?.frames;
  const frames=completed?(past??[]):(prior===0?[]:past?.length===prior?past:[]);
  const all:StatsFrame[]|null=completed?(past??null):prior===0?(current?[current]:null):frames.length===prior&&current?[...frames,current]:null;
  const count=completed?(past?.length??(privateReview&&current?prior+1:0)):prior+1;
  const selected=choice==='auto'?(completed?'match':prior):typeof choice==='number'&&choice>=count?(completed?'match':prior):choice;
  const match=selected==='match';
  const frame=match?(all?combineFrames(all):null):completed?frames[selected]??(privateReview&&selected===prior?current:null):selected===prior?current:frames[selected]??null;
  const saved=completed&&match?data?.averages??(privateReview?d?.averages:null):null;
  const averages=match&&!completed?d?.averages:saved??(frame?[0,1].map(p=>frameAverage(frame,p)):null);
  const winner=completed&&legs&&legs[0]!==legs[1]?players?.[legs[0]>legs[1]?0:1]:null;
  if(!players||!legs)return <div className="stats-modal-content">{loading?<DialogSkeleton label="Loading match stats" variant="stats" tabs/>:<p role="status">Match stats unavailable.</p>}{error&&<button onClick={()=>setRetry(n=>n+1)}>Retry</button>}</div>;
  const labels=[match?(completed?'Last leg remaining':'Current leg remaining'):'Remaining','Darts',match?'Match average':'Leg average','Highest visit','100+','140+','180s'];
  const values=[0,1].map(p=>[frame?.remaining[p],frame?.darts[p],averages?.[p]?.toFixed(2),frame?.highest[p],frame?.tons[p],frame?.big[p],frame?.max[p]]);
  return <div className="stats-modal-content">
    <div className="stats-scope" role="group" aria-label="Statistics scope">
      <button type="button" aria-pressed={match} onClick={()=>select('match')}>Match</button>
      {Array.from({length:count},(_,i)=><button type="button" key={i} aria-pressed={selected===i} onClick={()=>select(i)}>Leg {i+1}{!completed&&i===prior&&<span className="stats-live-dot" aria-label="Current leg"/>}</button>)}
    </div>
    {winner&&<p className="stats-result" role="status">{winner} | Winner</p>}
    {completed&&legs[0]===legs[1]&&<p className="stats-result">Draw</p>}
    <div className="leg-stats shared-leg-stats" aria-busy={loading&&!frame}>
      <FixtureLegHeader players={players} legs={legs} playerNames={playerNames}/>
      {labels.map((label,i)=><div key={label}><b>{values[0][i]??(loading?<i className="modal-value-placeholder" aria-hidden/>:'-')}</b><span>{label}</span><b>{values[1][i]??(loading?<i className="modal-value-placeholder" aria-hidden/>:'-')}</b></div>)}
    </div>
    {members&&frame&&<div className="individual-stats"><h3>Individual statistics</h3>{members.map((pair,p)=><section key={p}><h4>{players[p]}</h4>{pair.map((name,i)=>{const v=frame.members?.[p]?.[i];return <div className="individual-row" key={i}><strong>{name}</strong><span>{v?.darts?(3*v.points/v.darts).toFixed(2):'0.00'} avg | {v?.darts??0} darts</span><small>High {v?.highest??0} | 100+ {v?.tons??0} | 140+ {v?.big??0} | 180s {v?.max??0} | Finishes {v?.finishes??0}</small></div>})}</section>)}</div>}
    {loading&&!frame&&<p role="status">Loading recorded legs.</p>}
    {!frame&&!loading&&<p role="status">{error?'Could not load visit details.':'Recorded visit details unavailable for this selection.'}</p>}
    {error&&<button type="button" onClick={()=>setRetry(n=>n+1)}>Retry</button>}
    {!match&&frame&&frame.rows.length>0&&<div className="stats-visits"><h3>Visit history</h3><table><thead><tr><th>Player</th><th>Scored</th><th>Left</th></tr></thead><tbody>{frame.rows.map((row,i)=><tr key={i}><td>{row.member!=null?members?.[row.player]?.[row.member]??players[row.player]:players[row.player]}</td><td>{row.value}</td><td>{row.remaining}</td></tr>)}</tbody></table></div>}
  </div>;
}
