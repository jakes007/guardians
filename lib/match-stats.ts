import type {Round,Match} from './fixtures';
import {newGame,tally,type Leg} from './scoring';
export type VisitRow={player:number;value:number;remaining:number;count:number};
export type StatsFrame={remaining:number[];darts:number[];points:number[];highest:number[];tons:number[];big:number[];max:number[];rows:VisitRow[]};
export function frameFromRows(rows:VisitRow[],remaining:number[],start:number):StatsFrame{
  const stat=(fn:(hits:VisitRow[],p:number)=>number)=>[0,1].map(p=>fn(rows.filter(row=>row.player===p),p));
  return {remaining,darts:stat(h=>h.at(-1)?.count??0),points:stat((_,p)=>start-remaining[p]),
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
  return {remaining:frames.at(-1)!.remaining,darts:sum('darts'),points:sum('points'),highest:[0,1].map(p=>Math.max(...frames.map(f=>f.highest[p]))),
    tons:sum('tons'),big:sum('big'),max:sum('max'),rows:[]};
}
export function frameAverage(frame:StatsFrame,p:number){return frame.darts[p]?frame.points[p]*3/frame.darts[p]:0}
