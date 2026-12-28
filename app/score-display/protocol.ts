import type {StatsFrame} from '@/lib/match-stats';
export const displayRoute='/score-display';
export const displayProtocol='guardians-local-score-display-v1';
export type DisplaySide={name:string;member?:string;partner?:string;starter?:true;left:number;legs:number;average:string;last:string;tons?:number|null;checkout?:string[];state:'throw'|'leg'|'winner'|'idle'};
export const MAX_DISPLAY_LEGS=197; // first to 99 can run to 99-98
export type DisplayStatsFrame=StatsFrame&{truncated?:true};
export type DisplayMatchStats={currentLeg:number;frames:(DisplayStatsFrame|null)[];match:DisplayStatsFrame|null;members?:string[][];totalDarts:number[];averages:number[];totalTons:number[]|null};
export type ScoreDisplaySnapshot=
  | {kind:'match';title:string;format:string;status:string;sides:DisplaySide[];stats?:DisplayMatchStats}
  | {kind:'practice';title:string;status:string;target:number;left:number;attempt:number;darts:number;closed:number;player:string;visits:(number|null)[];checkout:string[]};
export type DisplayMessage={protocol:typeof displayProtocol;channel:string;type:'request'|'snapshot'|'ended';snapshot?:ScoreDisplaySnapshot};
export const validChannel=(value:string)=>/^[0-9a-f-]{36}$/i.test(value);
export function displayMessage(channel:string,type:DisplayMessage['type'],snapshot?:ScoreDisplaySnapshot):DisplayMessage{
  return {protocol:displayProtocol,channel,type,...(snapshot?{snapshot}:{})};
}
export function acceptsDisplayMessage(event:Pick<MessageEvent,'source'|'origin'|'data'>,peer:Window|null,origin:string,channel:string,type:DisplayMessage['type']){
  if(!peer||event.source!==peer||event.origin!==origin||!validChannel(channel))return false;
  const m=event.data;
  return !!m&&m.protocol===displayProtocol&&m.channel===channel&&m.type===type;
}
const finite=(n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
const str=(v:unknown)=>typeof v==='string';
const strings=(v:unknown)=>Array.isArray(v)&&v.every(str);
const pair=(v:unknown,check:(x:unknown)=>boolean)=>Array.isArray(v)&&v.length===2&&v.every(check);
const count=(v:unknown)=>Number.isSafeInteger(v)&&finite(v);
const sideIndex=(v:unknown)=>v===0||v===1;
export function isDisplayFrame(v:unknown):v is StatsFrame{
  if(!v||typeof v!=='object')return false;
  const f=v as Record<string,any>;
  return ['remaining','darts','points','highest','tons','big','max'].every(k=>pair(f[k],count))&&
    Array.isArray(f.rows)&&f.rows.length<=500&&(f.truncated===undefined||f.truncated===true)&&f.rows.every((r:any)=>r&&sideIndex(r.player)&&(r.member===undefined||sideIndex(r.member))&&count(r.value)&&r.value<=180&&count(r.remaining)&&count(r.count))&&
    (f.members===undefined||pair(f.members,p=>pair(p,m=>!!m&&typeof m==='object'&&['points','darts','highest','tons','big','max','finishes'].every(k=>count((m as Record<string,unknown>)[k])))));
}
export function isDisplayMatchStats(v:unknown):v is DisplayMatchStats{
  if(!v||typeof v!=='object')return false;
  const s=v as Record<string,any>;
  return Number.isSafeInteger(s.currentLeg)&&s.currentLeg>=1&&s.currentLeg<=MAX_DISPLAY_LEGS&&
    Array.isArray(s.frames)&&s.frames.length===s.currentLeg&&s.frames.every((f:any)=>f===null||isDisplayFrame(f))&&s.frames.reduce((n:number,f:any)=>n+(f?.rows.length??0),0)<=4000&&
    (s.match===null||isDisplayFrame(s.match))&&pair(s.totalDarts,count)&&pair(s.averages,finite)&&
    (s.totalTons===null||pair(s.totalTons,count))&&(s.members===undefined||pair(s.members,p=>pair(p,n=>typeof n==='string'&&n.length<=200)));
}
export function isDisplaySnapshot(v:unknown):v is ScoreDisplaySnapshot{
  if(!v||typeof v!=='object')return false;
  const x=v as Record<string,any>;
  if(!str(x.title)||!str(x.status))return false;
  if(x.kind==='match')return (x.stats===undefined||isDisplayMatchStats(x.stats))&&str(x.format)&&Array.isArray(x.sides)&&x.sides.length===2&&x.sides.every(s=>s&&str(s.name)&&(s.member===undefined||str(s.member))&&(s.partner===undefined||str(s.partner))&&(s.starter===undefined||s.starter===true)&&finite(s.left)&&finite(s.legs)&&str(s.average)&&str(s.last)&&(s.tons==null||Number.isSafeInteger(s.tons)&&s.tons>=0)&&(s.checkout===undefined||strings(s.checkout))&&['throw','leg','winner','idle'].includes(s.state));
  return x.kind==='practice'&&[x.target,x.left,x.attempt,x.darts,x.closed].every(finite)&&str(x.player)&&Array.isArray(x.visits)&&x.visits.length===3&&x.visits.every((n:unknown)=>n===null||finite(n))&&strings(x.checkout);
}

/** A bad optional stats payload must never stall an otherwise valid live scoreboard. */
export function parseDisplaySnapshot(value:unknown):ScoreDisplaySnapshot|null{
  if(isDisplaySnapshot(value))return value;
  if(!value||typeof value!=='object'||!('stats' in value))return null;
  const {stats,...scoreOnly}=value as Record<string,unknown>;
  return scoreOnly.kind==='match'&&isDisplaySnapshot(scoreOnly)?scoreOnly:null;
}
