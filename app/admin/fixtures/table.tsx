'use client';
import {groups,groupMatches,standings,fixtureLegTotals,bracket,type Round,type Results,type Names,type Match} from '@/lib/fixtures';
import {useEffect,useRef,useState} from 'react';
import {ChevronRight,Users,X} from 'lucide-react';
import {liveFixtureScore,type Game} from '@/lib/scoring';
export type Sheet={results:Results;manual:Record<string,string>;claims:Record<string,{board:number;mine?:boolean;game?:Game}>;liveScores?:Results};
export const blank:Sheet={results:{},claims:{},manual:{}};
function playerName(name:string){
  return <span className="player-name-text">{name}</span>
}
export function Tables({r,names,s=blank,pick,planned=false,complete=false,spectator=false,structureOnly=false,choosePlayer,seats=r.order,duplicates,lineups,showLegRules=false,participantLabel,showPickLoading=false}:{r:Round;names:Names;s?:Sheet;planned?:boolean;complete?:boolean;spectator?:boolean;structureOnly?:boolean;showLegRules?:boolean;participantLabel?:string;showPickLoading?:boolean;seats?:string[];choosePlayer?:(slot:number)=>void;duplicates?:Set<string>;lineups?:Record<string,string[]>;pick?:(m:Match)=>unknown}){
  const [selected,mark]=useState(''),[opening,setOpening]=useState('');
  const [lineup,setLineup]=useState<string>();
  const lineupDialog=useRef<HTMLDialogElement>(null);
  const lineupTrigger=useRef<HTMLButtonElement>(null);
  const memberNames=lineup?lineups?.[lineup]:undefined;
  useEffect(()=>{const dialog=lineupDialog.current;if(!dialog)return;if(memberNames&&!dialog.open){dialog.showModal();dialog.querySelector<HTMLButtonElement>('button')?.focus({preventScroll:true})}else if(!memberNames&&dialog.open)dialog.close()},[memberNames]);
  function closeLineup(){setLineup(undefined);lineupDialog.current?.close();lineupTrigger.current?.focus({preventScroll:true})}
  function lineupButton(id:string,name:string,avg?:number){return <button type="button" className="lineup-name" aria-label={'View lineup for '+name} aria-haspopup="dialog" onClick={e=>{lineupTrigger.current=e.currentTarget;setLineup(id)}}><span>{name}</span>{avg!=null&&<small className="numeric-data">{avg.toFixed(2)}</small>}<ChevronRight aria-hidden="true"/></button>}
  const lineupModal=lineups&&Object.keys(lineups).length>0?<dialog ref={lineupDialog} className="fixture-lineup-dialog" aria-label={lineup?'Lineup for '+names[lineup]:'Lineup'} onCancel={e=>{e.preventDefault();closeLineup()}} onClick={e=>{if(e.target===e.currentTarget)closeLineup()}}><div><div className="line"><h2>{lineup?names[lineup]:''}</h2><button type="button" aria-label="Close lineup" onClick={closeLineup}><X/></button></div><ol>{memberNames?.map((name,i)=><li key={i}><Users aria-hidden="true"/><span>{name}</span></li>)}</ol></div></dialog>:null;
  const incomplete=seats.some(id=>!id);
  const upcoming=new Set<string>();
  function markNext(list:Match[]){
    if(planned&&(!structureOnly||!lineups||!Object.keys(lineups).length)||complete||incomplete)return;
    const next=list.find(m=>m.a&&m.b&&!s.results[m.key]&&!s.claims[m.key]?.board);
    if(next)upcoming.add(next.key);
  }
  function liveScore(m:Match){
    if(s.results[m.key]||!s.claims[m.key])return undefined;
    const claim=s.claims[m.key];
    return s.liveScores?.[m.key]??(claim.game?liveFixtureScore(claim.game,r,m):undefined);
  }
  function cell(m:Match,reverse=false){
    const knockout=r.kind!=='Round robin';
    const spot=m.key+(reverse?'b':'a'),isOpening=opening===spot;
    const score=s.results[m.key],claim=s.claims[m.key],live=liveScore(m),display=score??live,avg=reverse?display?.avgB:display?.avgA;
    const ready=spectator&&knockout&&!score&&!claim&&!planned&&!complete&&!incomplete&&!upcoming.has(m.key)&&!!m.a&&!!m.b;
    return <button data-schedule-slot={structureOnly||undefined} data-picked={selected===spot} data-opening={isOpening||undefined} aria-busy={isOpening||undefined} data-ready={ready||undefined} data-next={upcoming.has(m.key)||undefined} aria-description={upcoming.has(m.key)?'Next match':undefined} className={score?'complete':claim?'occupied':''} disabled={planned||!!(knockout&&seats!==r.order)||!!(spectator&&(!claim?.board&&!score))||!pick||!m.a||!m.b} onClick={async()=>{mark(spot);if(showPickLoading)setOpening(spot);try{await pick?.(m)}finally{if(showPickLoading)setOpening(old=>old===spot?'':old);setTimeout(()=>mark(old=>old===spot?'':old),280)}}} aria-label={(planned||incomplete||knockout&&seats!==r.order)?'Match '+m.number:(names[m.a]||'TBD')+' vs '+(names[m.b]||'TBD')+(spectator&&claim?.board?' | Board '+claim.board:'')+(isOpening?' | Opening match':'')}>
      {knockout&&score?'Final':!knockout&&display?<><span className="numeric-data">{reverse?display.b:display.a} : {reverse?display.a:display.b}</span>{r.averages&&avg!=null&&<small className="numeric-data">{avg.toFixed(2)}</small>}{!score&&claim&&!spectator&&<small className="live-board-label">{claim.board?'B'+claim.board:'Paused'}</small>}</>:claim?spectator?<span>{claim.board?'Live':'Paused'}</span>:<><span>{claim.board?'B':''}</span><span className="numeric-data">{claim.board||'Paused'}</span></>:knockout&&planned?'Pending':knockout&&incomplete?'TBD':knockout?upcoming.has(m.key)?'Next':m.a&&m.b?'Ready':'TBD':r.showOrder?<span className="numeric-data">{m.number}</span>:'○'}
      {isOpening&&<i className="loading-ring fixture-opening-spinner" aria-hidden="true"/>}
    </button>
  }
  if(r.kind!=='Round robin'){
    const list=bracket(r,s.results,s.manual);markNext(list);
    const first=new Map<string,string>();
    for(const m of list)for(const id of [m.a,m.b])if(id&&!first.has(id))first.set(id,m.key);
    function entrant(m:Match,id:string,side:'a'|'b'){
      const slot=r.order.indexOf(id),seed=!!id&&first.get(id)===m.key;
      const result=s.results[m.key],display=result??liveScore(m),avg=side==='a'?display?.avgA:display?.avgB,player=seed?seats[slot]:id;
      const name=player?names[player]||'Removed player':seed?'Choose player':'To be decided';
      return <div className="ko-player" data-won={!!result&&result[side]>result[side==='a'?'b':'a']}>
        {seed&&choosePlayer?<button className="ko-seat" type="button" aria-label={'Seed '+(slot+1)+' | '+name} onClick={()=>choosePlayer(slot)}>
          <span>{name}</span>{r.averages&&avg!=null&&<small className="numeric-data">{avg.toFixed(2)}</small>}<span aria-hidden>⌄</span></button>:player&&lineups?.[player]?.length?lineupButton(player,name,r.averages?avg:undefined):<span><span>{name}</span>{r.averages&&avg!=null&&<small className="numeric-data">{avg.toFixed(2)}</small>}</span>}
        <b className="numeric-data">{display?.[side]??'–'}</b>
      </div>
    }
    return <><div className="bracket ko-grid">{r.stages.map((stage,i)=><section key={i}>
      <h3>{stage.name}</h3>{(!structureOnly||showLegRules)&&<small>{stage.best?'Best of ':'First to '}{stage.legs}</small>}
      {list.filter(m=>m.stage===i).map(m=><article key={m.key} className="ko-match">
        <header><small>{r.showOrder?<>Match <span className="numeric-data">{m.number}</span></>:stage.name}</small>{cell(m)}</header>
        {entrant(m,m.a,'a')}{entrant(m,m.b,'b')}
      </article>)}
      {!list.some(m=>m.stage===i)&&<small>Only if required</small>}
    </section>)}</div>{lineupModal}</>
  }
  return <>{groups(r).map((ids,g)=>{
    const list=groupMatches(r,ids,g,s.results),rows=standings(r,ids,list,s.results);markNext(list);
    const live:Results={};
    for(const m of list){const score=liveScore(m);if(score)live[m.key]=score}
    const legs=fixtureLegTotals(list,s.results,live);
    return <div className="matrix" key={g}><h3>Group {String.fromCharCode(65+g)}{showLegRules&&<span className="fixture-leg-rule">{r.best?'Best of ':'First to '}{r.legs}</span>}</h3><div><table style={{'--stats-count':ids.length+4+Number(r.draw)+Number(r.points)} as React.CSSProperties}><thead><tr>
      <th>#</th><th>{participantLabel||'Player'}</th>{ids.map((id,j)=><th className="numeric-data" key={id}>{j+1}</th>)}<th className="standing-record">W</th>{r.draw&&<th className="standing-record">D</th>}<th className="standing-record">L</th><th>Legs</th>{r.points&&<th>Pts</th>}<th>Rank</th>
    </tr></thead><tbody>{ids.map((id,i)=>{
      const slot=r.order.indexOf(id),player=seats[slot];
      const row=rows.find(v=>v.id===id)!;
      return <tr key={id}><td className="numeric-data">{i+1}</td><th>{choosePlayer?<button className="seat-name" data-conflict={duplicates?.has(player)} onClick={()=>choosePlayer(slot)}>{playerName(player?names[player]||"Removed player":"Choose player")}</button>:lineups?.[id]?.length?lineupButton(id,names[id]||'Removed player'):playerName(names[id]||"Removed player")}{r.disabled?.includes(id)&&<small>Disabled</small>}</th>{ids.map(other=>{
        const m=list.find(v=>v.a===id&&v.b===other||v.b===id&&v.a===other);
        return <td key={other} className={m?'fixture':'self'}>{m&&cell(m,m.b===id)}</td>
      })}<td className="numeric-data standing-record">{row.w}</td>{r.draw&&<td className="numeric-data standing-record">{row.d}</td>}<td className="numeric-data standing-record">{row.l}</td><td className="numeric-data"><span className="leg-pair"><span>{legs[id]?.won??0}</span><span aria-hidden="true">:</span><span>{legs[id]?.lost??0}</span></span></td>{r.points&&<td className="numeric-data">{row.points}</td>}<td className="numeric-data">{row.w+row.l+row.d?row.rank:''}</td></tr>
    })}</tbody></table></div></div>
  })}{lineupModal}</>
}
export function Score({r,m,s,names,run,admin=false,editing=false}:{r:Round;m:Match;s:Sheet;names:Names;admin?:boolean;editing?:boolean;run:(action:'release'|'result'|'advance',score?:Results[string])=>Promise<boolean|string>}){
  const [error,set]=useState(''),[busy,wait]=useState(false);
  const stage=r.kind==='Round robin'?r:r.stages[m.stage],result=s.results[m.key],claim=s.claims[m.key];
  async function act(action:'release'|'result'|'advance',score?:Results[string]){
    wait(true);
    try{const response=await run(action,score);if(typeof response==='string')set(response);else if(!response)set('Check the leg scores and board availability.')}catch{set('Unable to save. Try again.')}finally{wait(false)}
  }
  return <form noValidate onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    if(!data.get('a')||!data.get('b'))return set('Enter both scores.');
    void act('result',{a:Number(data.get('a')),b:Number(data.get('b')),...(data.get('avgA')?{avgA:Number(data.get('avgA'))}:{}),...(data.get('avgB')?{avgB:Number(data.get('avgB'))}:{})})
  }}>
    <p>{r.game} | {r.doubleIn?'Double in & out':'Double out'} | {stage.best?'Best of ':'First to '}<span className="numeric-data">{stage.legs}</span> {stage.legs===1?'leg':'legs'}</p>
    {[m.a,m.b].map((id,i)=><label key={id}>{names[id]}<input className="numeric-data" name={i?'b':'a'} disabled={!!result&&!editing||busy} defaultValue={result?.[i?'b':'a']} inputMode="numeric" placeholder="Legs won"/>{(r.averages||editing)&&<input className="numeric-data" disabled={!!result&&!editing||busy} name={i?'avgB':'avgA'} defaultValue={result?.[i?'avgB':'avgA']} inputMode="decimal" placeholder="Average (optional)"/>}</label>)}
    {error&&<p role="alert">{error}</p>}
    {(!result||editing)&&<button disabled={busy} className="orange">{busy?'Saving…':editing?'Apply result':'Save result'}</button>}
    {claim&&<button disabled={busy} type="button" onClick={()=>act('release')}>Release board {claim.board}</button>}
    {admin&&result&&r.kind!=='Round robin'&&!r.auto&&!s.manual[m.key]&&<button type="button" disabled={busy} onClick={()=>act('advance')}>{busy?'Advancing…':'Advance winner'}</button>}
  </form>
}
