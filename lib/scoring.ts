import type {Round, Match} from './fixtures';

export type Game = {
  starter:number;
  order?:number[];
  visits:number[];
  checkout:number;
  legs:number[];
  points:number[];
  darts:number[];
  // Prior completed-leg 100+ visits, persisted with existing claim totals.
  // Absence after a prior leg means a legacy claim lacks that information.
  priorTons?:number[];
};
export type Command =
  | {type:'lineup';first:number[];starter:number}
  | {type:'visit'; index:number; value:number; darts:number}
  | {type:'undo'|'swap'|'switch'|'next'|'finish'|'exit'|'resume'};

export function newGame():Game {
  return {starter:0,visits:[],checkout:0,legs:[0,0],points:[0,0],darts:[0,0]};
}

const doubles = new Map<number,string>([[40,'D20'],[32,'D16'],[50,'Bull']]);
for(let n=19;n>0;n--) doubles.set(2*n,'D'+n);
const throws = new Map<number,string>();
for(let n=20;n>0;n--) throws.set(3*n,'T'+n);
for(let n=20;n>0;n--) throws.set(n,String(n));
throws.set(25,'25');
for(const [score,label] of doubles) if(!throws.has(score)) throws.set(score,label);
throws.set(0,'Miss');

function visitTotals(opening:boolean){
  let sums=new Set(opening?[0,...doubles.keys()]:[...throws.keys()]);
  for(let i=0;i<2;i++){
    const next=new Set<number>();
    for(const value of sums) for(const dart of value===0&&opening?[0,...doubles.keys()]:throws.keys()) next.add(value+dart);
    sums=next;
  }
  return sums;
}
const regular=visitTotals(false),doubleIn=visitTotals(true);

export const validVisit=(value:number)=>regular.has(value);

export function routes(left:number,opening=false){
  const paths:Record<number,string[]>={};
  if(left>170||left<2)return paths;
  for(const [end,label] of doubles){
    if(end===left)paths[1]??=[label];
    for(const [first,a] of opening?doubles:throws){
      if(first+end===left)paths[2]??=[a,label];
      const mid=throws.get(left-first-end);
      if(mid)paths[3]??=[a,mid,label];
    }
  }
  if(!opening&&left===116)paths[3]=['T20','16','D20'];
  return paths;
}

export function validThrowOrder(order:unknown):order is number[]{return Array.isArray(order)&&order.length===2&&order.every(v=>v===0||v===1)}
export function memberFor(game:Pick<Game,'starter'|'order'>,index:number){
  const side=(game.starter+index)%2;
  return validThrowOrder(game.order)?(game.order[side]+Math.floor(index/2))%2:undefined;
}
export function matchTons(game:Game):number[]|null{
  const prior=game.priorTons;
  if(prior!==undefined&&(!Array.isArray(prior)||prior.length!==2||prior.some(n=>!Number.isSafeInteger(n)||n<0)))return null;
  if(prior===undefined&&game.legs.some(Boolean))return null;
  const totals=prior?.slice()??[0,0];
  for(const [index,value] of game.visits.entries())if(value>=100)totals[(game.starter+index)%2]++;
  return totals;
}

export function tally(game:Game,r:Round,m:Match){
  if(r.doubles&&game.visits.length&&!validThrowOrder(game.order))throw Error('Confirm throwing order first.');
  const left=[r.game,r.game],darts=[0,0],legs=game.legs.slice();
  const rows:{player:number;member?:number;value:number;remaining:number;count:number}[]=[];
  let winner=-1;
  for(const [index,value] of game.visits.entries()){
    const player=(game.starter+index)%2;
    const opening=r.doubleIn&&left[player]===r.game;
    if(!(opening?doubleIn:regular).has(value))throw Error(opening?'Enter a total starting on a double, or 0.':'Enter a possible visit total from 0 to 180.');
    left[player]-=value;
    if(left[player]<0||left[player]===1)throw Error('Bust | Tap Bust or enter 0.');
    if(left[player]===0){
      if(index!==game.visits.length-1)throw Error('Undo later visits before checking out.');
      if(!routes(value,opening)[game.checkout])throw Error('Choose a valid double checkout.');
      winner=player;
      legs[player]++;
    }
    darts[player]+=winner===player?game.checkout:3;
    rows.push({player,...(r.doubles?{member:memberFor(game,index)}:{}),value,remaining:left[player],count:darts[player]});
  }
  if(game.checkout&&winner<0)throw Error('Invalid checkout.');
  const rule=r.kind==='Round robin'?r:r.stages[m.stage];
  const target=rule.best?Math.floor(rule.legs/2)+1:rule.legs;
  const draw=r.kind==='Round robin'&&r.draw&&legs[0]===legs[1]&&legs[0]>0&&legs[0]*2===(rule.best?rule.legs:2*rule.legs-2);
  const finished=draw||legs.includes(target);
  const points=left.map((score,i)=>game.points[i]+r.game-score);
  const totalDarts=darts.map((count,i)=>game.darts[i]+count);
  const averages=points.map((score,i)=>totalDarts[i]?Number((score*3/totalDarts[i]).toFixed(2)):0);
  return {rows,legs,left,winner,draw,finished,points,totalDarts,averages,darts,rule};
}

// A leg lead alone is not a match win, and drawn games have no winner.
export function matchWinner(legs:number[],finished:boolean){
  return finished&&legs[0]!==legs[1]?(legs[0]>legs[1]?0:1):-1;
}

// A verified checkout wins the current leg only; a completed, non-drawn match takes priority.
// A leg lead, undo, next leg or a tied final score must never announce a match winner.
export function scoreboardWinner(legs:number[],left:number[],checkout:number,finished:boolean){
  const match=matchWinner(legs,finished);
  if(match>=0)return {player:match,kind:'match' as const};
  if(checkout>0){
    const leg=left.findIndex((value,index)=>value===0&&left[1-index]>0);
    if(leg>=0)return {player:leg,kind:'leg' as const};
  }
  return null;
}

export function liveFixtureScore(game:Game,r:Round,m:Match){
  const score=tally(game,r,m);
  return {a:score.legs[0],b:score.legs[1],avgA:score.averages[0],avgB:score.averages[1]};
}

export function applyCommand(game:Game,command:Command,r:Round,m:Match):Game{
  const next={...game,visits:game.visits.slice()};
  switch(command.type){
    case 'lineup':
      if(!r.doubles||game.visits.length||game.legs.some(Boolean)||!validThrowOrder(command.first)||![0,1].includes(command.starter))throw Error('Confirm order before the first visit.');
      next.order=command.first.slice();next.starter=command.starter;break;
    case 'swap':
      if(r.doubles)throw Error('Use undo or edit visit to correct doubles scores.');
      next.starter=1-game.starter;
      next.legs=game.legs.slice().reverse();
      next.points=game.points.slice().reverse();
      next.darts=game.darts.slice().reverse();
      if(Array.isArray(game.priorTons))next.priorTons=game.priorTons.slice().reverse();
      break;
    case 'switch':
      if(game.visits.length||r.doubles)throw Error('The starting order is locked.');
      next.starter=1-game.starter;
      break;
    case 'undo':
      if(!game.visits.length)throw Error('No visit to undo.');
      next.visits.pop();
      next.checkout=0;
      break;
    case 'visit': {
      const {index,value,darts}=command;
      if(r.doubles&&!validThrowOrder(game.order))throw Error('Confirm throwing order first.');
      if(game.checkout||!Number.isInteger(index)||index<0||index>game.visits.length||
        !Number.isInteger(darts)||darts<0||darts>3)throw Error('Invalid visit.');
      next.visits[index]=value;
      next.checkout=darts;
      break;
    }
    case 'next': {
      const score=tally(game,r,m);
      if(!game.checkout||score.finished)throw Error('Finish the leg first.');
      const priorTons=matchTons(game);
      return {starter:1-game.starter,...(game.order?{order:game.order.slice()}:{}),visits:[],checkout:0,legs:score.legs,points:score.points,darts:score.totalDarts,...(priorTons?{priorTons}:{})};
    }
    default: throw Error('Unknown scoring action.');
  }
  tally(next,r,m);
  return next;
}

export type Leg=Pick<Game,'starter'|'visits'|'checkout'|'order'>;
export function fromVisits(legs:Leg[],round:Round,match:Match){
  let game=newGame();
  for(const [index,leg] of legs.entries()){
    if(index)game=applyCommand(game,{type:'next'},round,match);
    if(![0,1].includes(leg.starter)||!Array.isArray(leg.visits)||![0,1,2,3].includes(leg.checkout))throw Error('Invalid leg');
    if(round.doubles&&(!validThrowOrder(leg.order)||index>0&&(leg.starter!==game.starter||leg.order.some((v,i)=>v!==game.order?.[i]))))throw Error('Invalid doubles throwing order');
    game={...game,starter:leg.starter,...(leg.order?{order:leg.order}:{}),visits:leg.visits,checkout:leg.checkout};
    const score=tally(game,round,match);
    if(score.finished&&index<legs.length-1)throw Error('Too many legs');
  }
  return {game,score:tally(game,round,match)};
}
export function replayVisits(entries:(Command&{version:number;at:number})[],round:Round,match:Match){
  let game=newGame();
  const legs:Leg[]=[];
  const leg=()=>({starter:game.starter,...(game.order?{order:game.order.slice()}:{}),visits:game.visits,checkout:game.checkout});
  for(const cmd of entries.sort((a,b)=>a.at-b.at||a.version-b.version)){
    if(cmd.type==='finish')continue;
    if(cmd.type==='swap')for(const prior of legs)prior.starter=1-prior.starter;
    if(cmd.type==='next')legs.push(leg());
    game=applyCommand(game,cmd,round,match);
  }
  return [...legs,leg()];
}
