'use client';
import {groups,schedule,standings,bracket,type Round,type Results,type Names,type Match} from '@/lib/fixtures';
import {useState} from 'react';
export type Sheet={results:Results;manual:Record<string,string>;claims:Record<string,{board:number;mine?:boolean}>};
export const blank:Sheet={results:{},claims:{},manual:{}};
function playerName(name:string){
  const split=name.lastIndexOf(' ');
  return <span className="player-name-text">{split>0?<><span>{name.slice(0,split)}</span><span>{name.slice(split+1)}</span></>:<span>{name}</span>}</span>
}
export function Tables({r,names,s=blank,pick}:{r:Round;names:Names;s?:Sheet;pick?:(m:Match)=>void}){
  function cell(m:Match,reverse=false){
    const score=s.results[m.key],claim=s.claims[m.key],avg=reverse?score?.avgB:score?.avgA;
    return <button className={score?'complete':claim?'occupied':''} disabled={!pick||!m.a||!m.b} onClick={()=>pick?.(m)} aria-label={(names[m.a]||'TBD')+' vs '+(names[m.b]||'TBD')}>
      {score?<><span className="numeric-data">{reverse?score.b:score.a} : {reverse?score.a:score.b}</span>{r.averages&&avg!=null&&<small className="numeric-data">{avg.toFixed(2)}</small>}</>:claim?<><span>B</span><span className="numeric-data">{claim.board}</span></>:r.showOrder?<span className="numeric-data">{m.number}</span>:'○'}
    </button>
  }
  if(r.kind!=='Round robin'){
    const list=bracket(r,s.results,s.manual);
    return <div className="bracket">{r.stages.map((stage,i)=><div key={i}><h3>{stage.name.split(/(\d+(?:[.,]\d+)?)/g).map((part,j)=>/^\d/.test(part)?<span className="numeric-data" key={j}>{part}</span>:part)}</h3><small>{stage.best?'Best of ':'First to '}<span className="numeric-data">{stage.legs}</span></small>
      {list.filter(m=>m.stage===i).map(m=><div key={m.key}><span>{names[m.a]||'TBD'}<br/>{names[m.b]||'TBD'}</span>{cell(m)}</div>)}
      {!list.some(m=>m.stage===i)&&<small>Only if required</small>}</div>)}</div>
  }
  return <>{groups(r).map((ids,g)=>{
    const list=schedule(ids,g),rows=standings(r,ids,list,s.results);
    return <div className="matrix" key={g}><h3>Group {String.fromCharCode(65+g)}</h3><div><table><thead><tr>
      <th>#</th><th>Player</th>{ids.map((id,j)=><th className="numeric-data" key={id}>{j+1}</th>)}<th className="standing-record">W</th>{r.draw&&<th className="standing-record">D</th>}<th className="standing-record">L</th><th>Legs</th>{r.points&&<th>Pts</th>}<th>Rank</th>
    </tr></thead><tbody>{ids.map((id,i)=>{
      const row=rows.find(v=>v.id===id)!;
      return <tr key={id}><td className="numeric-data">{i+1}</td><th>{playerName(names[id]||'Removed player')}</th>{ids.map(other=>{
        const m=list.find(v=>v.a===id&&v.b===other||v.b===id&&v.a===other);
        return <td key={other} className={m?'fixture':'self'}>{m&&cell(m,m.b===id)}</td>
      })}<td className="numeric-data standing-record">{row.w}</td>{r.draw&&<td className="numeric-data standing-record">{row.d}</td>}<td className="numeric-data standing-record">{row.l}</td><td className="numeric-data"><span className="leg-pair"><span>{row.won}</span><span aria-hidden="true">:</span><span>{row.lost}</span></span></td>{r.points&&<td className="numeric-data">{row.points}</td>}<td className="numeric-data">{row.w+row.l+row.d?row.rank:''}</td></tr>
    })}</tbody></table></div></div>
  })}</>
}
export function Score({r,m,s,names,run,admin=false}:{r:Round;m:Match;s:Sheet;names:Names;admin?:boolean;run:(action:'release'|'result'|'advance',score?:Results[string])=>Promise<boolean>}){
  const [error,set]=useState(''),[busy,wait]=useState(false);
  const stage=r.kind==='Round robin'?r:r.stages[m.stage],result=s.results[m.key],claim=s.claims[m.key];
  async function act(action:'release'|'result'|'advance',score?:Results[string]){
    wait(true);
    try{if(!await run(action,score))set('Check the leg scores and board availability.')}catch{set('Unable to save. Try again.')}finally{wait(false)}
  }
  return <form noValidate onSubmit={e=>{
    e.preventDefault();const data=new FormData(e.currentTarget);
    if(!data.get('a')||!data.get('b'))return set('Enter both scores.');
    void act('result',{a:Number(data.get('a')),b:Number(data.get('b')),...(data.get('avgA')?{avgA:Number(data.get('avgA'))}:{}),...(data.get('avgB')?{avgB:Number(data.get('avgB'))}:{})})
  }}>
    <p>{r.game} | {r.doubleIn?'Double in & out':'Double out'} | {stage.best?'Best of ':'First to '}<span className="numeric-data">{stage.legs}</span> legs</p>
    {[m.a,m.b].map((id,i)=><label key={id}>{names[id]}<input className="numeric-data" name={i?'b':'a'} disabled={!!result||busy} defaultValue={result?.[i?'b':'a']} inputMode="numeric" placeholder="Legs won"/>{r.averages&&<input className="numeric-data" disabled={!!result||busy} name={i?'avgB':'avgA'} defaultValue={result?.[i?'avgB':'avgA']} inputMode="decimal" placeholder="Average (optional)"/>}</label>)}
    {error&&<p role="alert">{error}</p>}
    {!result&&<button disabled={busy} className="orange">Save result</button>}
    {claim&&<button disabled={busy} type="button" onClick={()=>act('release')}>Release board {claim.board}</button>}
    {admin&&result&&r.kind!=='Round robin'&&!r.auto&&!s.manual[m.key]&&<button type="button" disabled={busy} onClick={()=>act('advance')}>Advance winner</button>}
  </form>
}
