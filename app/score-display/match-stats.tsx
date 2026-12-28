'use client';
import {useEffect,useRef,useState} from 'react';
import {X} from 'lucide-react';
import {frameAverage} from '@/lib/match-stats';
import {IndividualStats} from '../watch/individual-stats';
import {FixtureLegHeader} from '../watch/leg-stats';
import {useStatsDismiss} from '../watch/stats-dismiss';
import type {DisplayMatchStats,DisplaySide} from './protocol';
import '../watch/leg-stats.css';
type Props={stats:DisplayMatchStats;sides:DisplaySide[];onClose:()=>void;done:boolean;stale:boolean};
export function ExternalMatchStats({stats,sides,onClose,done,stale}:Props){
  const dialog=useRef<HTMLDialogElement>(null);
  const [choice,setChoice]=useState<'auto'|'match'|number>('auto');
  const current=stats.currentLeg;
  const selected=choice==='auto'?(done?'match':current):typeof choice==='number'&&choice>current?current:choice;
  const isMatch=selected==='match',frame=isMatch?stats.match:stats.frames[selected-1];
  const names=sides.map(s=>s.name),legs=sides.map(s=>s.legs);
  const dismiss=useStatsDismiss(true,onClose);
  useEffect(()=>{const el=dialog.current;if(el&&!el.open)el.showModal();return ()=>{if(el?.open)el.close()}},[]);
  const labels=[isMatch?'Current leg remaining':'Remaining','Darts',isMatch?'Match average':'Leg average','Highest visit','100+','140+','180s'];
  const values=[0,1].map(i=>[frame?.remaining[i]??(isMatch?sides[i].left:null),frame?.darts[i]??(isMatch?stats.totalDarts[i]:null),isMatch?stats.averages[i].toFixed(2):frame?frameAverage(frame,i).toFixed(2):null,frame?.highest[i],frame?.tons[i],frame?.big[i],frame?.max[i]]);
  return <dialog ref={dialog} className="external-stats-dialog stats-data-modal" aria-labelledby="external-stats-title" {...dismiss} onCancel={e=>{e.preventDefault();onClose()}}><div className="external-stats-header"><h2 id="external-stats-title">Match and leg stats</h2><button type="button" onClick={onClose} aria-label="Close statistics"><X/></button></div>
    {stale&&<p className="external-stats-warning" role="status">Last received statistics. Scorer disconnected.</p>}
    <div className="stats-modal-content"><div className="stats-scope" role="group" aria-label="Statistics scope"><button aria-pressed={isMatch} onClick={()=>setChoice('match')}>Match</button>{stats.frames.map((_,i)=><button key={i} aria-pressed={selected===i+1} onClick={()=>setChoice(i+1)}>Leg {i+1}{!done&&i+1===current&&<span className="stats-live-dot" aria-label="Current leg"/>}</button>)}</div>
      <div className="leg-stats shared-leg-stats"><FixtureLegHeader players={names} legs={legs} teams={!!stats.members}/>{labels.map((label,i)=><div key={label}><b>{values[0][i]??'-'}</b><span>{label}</span><b>{values[1][i]??'-'}</b></div>)}
      {isMatch&&!frame&&stats.totalTons&&<div><b>{stats.totalTons[0]}</b><span>Total tons</span><b>{stats.totalTons[1]}</b></div>}</div>
      {!frame&&<p className="external-stats-warning" role="status">Earlier visits are not available in this scorer session. Only confirmed totals are shown.</p>}
      {stats.members&&frame&&<IndividualStats members={stats.members} teams={names} stats={frame.members}/>}
      {!isMatch&&frame?.truncated&&<p className="external-stats-warning">Showing only the most recent retained visits; statistics above cover the complete recorded leg.</p>}
      {!isMatch&&frame&&frame.rows.length>0&&<div className="stats-visits"><h3>Visit history</h3><table><thead><tr><th>Player</th><th>Scored</th><th>Left</th></tr></thead><tbody>{frame.rows.map((r,i)=><tr key={i}><td>{r.member===undefined?names[r.player]:stats.members?.[r.player]?.[r.member]??names[r.player]}</td><td>{r.value}</td><td>{r.remaining}</td></tr>)}</tbody></table></div>}
    </div><button className="external-stats-close" onClick={onClose}>Close</button>
  </dialog>
}