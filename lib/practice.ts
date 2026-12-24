import {routes,validVisit} from './scoring';

export const startTarget=171;
export const step=11;
// All contiguous reachable rungs of the existing nine-dart ladder.
export const practiceTargets=Object.freeze(Array.from({length:(512-startTarget)/step+1},(_,i)=>startTarget+i*step));
export type Visit={points:number;darts:number};
export type Race={target:number;winner:number;wins:number[];expires:number};
export function remaining(target:number,visits:Visit[]){
  return visits.reduce((n,v)=>n-v.points,target);
}
export function checkVisit(left:number,points:number){
  if(!validVisit(points))throw Error('Enter a possible three-dart score.');
  if(points>left||points===left-1)throw Error('Bust | Enter zero or tap Bust.');
  if(points===left&&!Object.keys(routes(left)).length)throw Error('No double finish | Tap Bust.');
}
export function finished(target:number,visits:Visit[]){
  if(!Array.isArray(visits)||!visits.length||visits.length>3)return false;
  let left=target;
  for(const [i,v] of visits.entries()){
    if(!v||!validVisit(v.points)||!Number.isInteger(v.darts)||v.darts<1||v.darts>3)return false;
    if(i===visits.length-1)return v.points===left&&!!routes(left)[v.darts];
    if(v.darts!==3||left-v.points<2)return false;
    left-=v.points;
  }
  return false;
}
// A nine-dart double finish has at most six scoring darts before the final visit.
export function reachable(target:number){
  if(target>530)return false;
  for(let i=0;i<=180;i++)if(validVisit(i)){
    for(let j=0;j<=180;j++)if(validVisit(j)&&target-i-j>=2&&target-i-j<=170&&Object.keys(routes(target-i-j)).length)return true;
  }
  return false;
}
export function advance(race:Race,target:number,board:number,visits:Visit[]){
  if(target!==race.target||!Number.isInteger(board)||board<1||board>3||!finished(target,visits))return race;
  const wins=race.wins.slice();
  wins[board-1]++;
  return {...race,target:reachable(target+step)?target+step:0,winner:board,wins};
}
