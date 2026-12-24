import type {Round,Match} from './fixtures';
import {newGame,tally,type Leg} from './scoring';
export type VisitRow={player:number;member?:number;value:number;remaining:number;count:number};
export type MemberStats={points:number;darts:number;highest:number;tons:number;big:number;max:number;finishes:number};
const emptyMember=():MemberStats=>({points:0,darts:0,highest:0,tons:0,big:0,max:0,finishes:0});
export type StatsFrame={members?:MemberStats[][];remaining:number[];darts:number[];points:number[];highest:number[];tons:number[];big:number[];max:number[];rows:VisitRow[]};
export function frameFromRows(rows:VisitRow[],remaining:number[],start:number):StatsFrame{
  const stat=(fn:(hits:VisitRow[],p:number)=>number)=>[0,1].map(p=>fn(rows.filter(row=>row.player===p),p));
  const members=rows.some(row=>row.member!=null)?Array.from({length:2},()=>[emptyMember(),emptyMember()]):undefined;
  const prior=[0,0];
  for(const row of rows){if(members&&row.member!=null){const p=members[row.player][row.member];p.points+=row.value;p.darts+=row.count-prior[row.player];p.highest=Math.max(p.highest,row.value);if(row.value===180)p.max++;else if(row.value>=140)p.big++;else if(row.value>=100)p.tons++;if(row.remaining===0)p.finishes++}prior[row.player]=row.count;}
  return {...(members?{members}:{}),remaining,darts:stat(h=>h.at(-1)?.count??0),points:stat((_,p)=>start-remaining[p]),
    highest:stat(h=>Math.max(0,...h.map(v=>v.value))),tons:stat(h=>h.filter(v=>v.value>=100&&v.value<140).length),
    big:stat(h=>h.filter(v=>v.value>=140&&v.value<180).length),max:stat(h=>h.filter(v=>v.value===180).length),rows};
}
export function legFrame(leg:Leg,r:Round,m:Match){
  const s=tally({...newGame(),...leg},r,m);
  return frameFromRows(s.rows,s.left,r.game);
}
export function combineFrames(frames:StatsFrame[]):StatsFrame|null{
  if(!frames.length)return null;
  const sum=(key:'darts'|'points'|'tons'|'big'|'max')=>[0,1].map(p=>frames.reduce((n,frame)=>n+frame[key][p],0));
  const members=frames.some(f=>f.members)?Array.from({length:2},(_,i)=>Array.from({length:2},(_,j)=>{const p=emptyMember();for(const frame of frames){const m=frame.members?.[i]?.[j];if(m){p.points+=m.points;p.darts+=m.darts;p.tons+=m.tons;p.big+=m.big;p.max+=m.max;p.finishes+=m.finishes;p.highest=Math.max(p.highest,m.highest)}}return p})):undefined;
  return {...(members?{members}:{}),remaining:frames.at(-1)!.remaining,darts:sum('darts'),points:sum('points'),highest:[0,1].map(p=>Math.max(...frames.map(f=>f.highest[p]))),
    tons:sum('tons'),big:sum('big'),max:sum('max'),rows:[]};
}
export function frameAverage(frame:StatsFrame,p:number){return frame.darts[p]?frame.points[p]*3/frame.darts[p]:0}
