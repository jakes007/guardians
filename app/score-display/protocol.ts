export const displayRoute='/score-display';
export const displayProtocol='guardians-local-score-display-v1';
export type DisplaySide={name:string;member?:string;partner?:string;left:number;legs:number;average:string;last:string;checkout:string[];state:'throw'|'leg'|'winner'|'idle'};
export type ScoreDisplaySnapshot=
  | {kind:'match';title:string;format:string;status:string;sides:DisplaySide[]}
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
export function isDisplaySnapshot(v:unknown):v is ScoreDisplaySnapshot{
  if(!v||typeof v!=='object')return false;
  const x=v as Record<string,any>;
  if(!str(x.title)||!str(x.status))return false;
  if(x.kind==='match')return str(x.format)&&Array.isArray(x.sides)&&x.sides.length===2&&x.sides.every(s=>s&&str(s.name)&&(s.member===undefined||str(s.member))&&(s.partner===undefined||str(s.partner))&&finite(s.left)&&finite(s.legs)&&str(s.average)&&str(s.last)&&strings(s.checkout)&&['throw','leg','winner','idle'].includes(s.state));
  return x.kind==='practice'&&[x.target,x.left,x.attempt,x.darts,x.closed].every(finite)&&str(x.player)&&Array.isArray(x.visits)&&x.visits.length===3&&x.visits.every((n:unknown)=>n===null||finite(n))&&strings(x.checkout);
}
