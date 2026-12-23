import {emptyDraw,makeRound,type FixtureFormat,type Names,type Plan} from './fixtures';

export const guestIdPattern=/^guest-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
export const cleanGuestName=(name:string)=>name.trim().replace(/\s+/g,' ');
export const guestNameKey=(name:string)=>cleanGuestName(name).normalize('NFKC').toLocaleLowerCase('en-ZA');
export function validGuestNames(value:unknown):value is Names{
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length<=64&&
    Object.entries(value).every(([id,name])=>guestIdPattern.test(id)&&typeof name==='string'&&name.length<=80&&!!name.trim()&&!/[\r\n\u0000-\u001f]/.test(name));
}
export function parseGuestNames(text:string,existing:string[],limit:number){
  const list=text.split(/\r?\n/).map(cleanGuestName).filter(Boolean);
  if(!list.length)return {names:[],error:'Enter at least one guest name.'};
  if(list.some(name=>name.length>80||/[\u0000-\u001f]/.test(name)))return {names:[],error:'Use up to 80 characters per name.'};
  if(list.length>limit)return {names:[],error:'Choose up to 64 players and guests in total.'};
  const seen=new Set(existing.map(guestNameKey));
  for(const name of list){
    const key=guestNameKey(name);
    if(seen.has(key))return {names:[],error:name+' is already selected or entered twice. Use the existing player or distinguish the names.'};
    seen.add(key);
  }
  return {names:list,error:''};
}
export function initialFixturePlan(name:string,format:FixtureFormat,ids:string[],guests:Names,boards:number[]):Plan{
  const order=[...ids,...Object.keys(guests)];
  const rounds=format==='Both'?[makeRound(order),emptyDraw(order,'Knockout')]:format==='Round robin'?[makeRound(order)]:[emptyDraw(order,format)];
  return {name,details:'',boards,guests,excluded:[],season:[],rounds};
}
