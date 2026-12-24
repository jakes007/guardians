// A verified Firebase authentication timestamp, never a page-view or device time.
export function validLoginTime(value:unknown):value is number{
  return typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value<=8.64e15;
}
export function authLoginTime(value:unknown):number|undefined{
  if(typeof value!=='string'||!value.trim())return undefined;
  const time=Date.parse(value);
  return validLoginTime(time)?time:undefined;
}
const loginDate=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',day:'2-digit',month:'short',year:'numeric'});
const loginClock=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Johannesburg',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function formatPlayerLogin(time:number){
  return loginDate.format(time)+' | '+loginClock.format(time)+' SAST';
}
