// An explicit, one-time inbox intent. No identity, message or arbitrary redirect in a URL.
export const notificationParam='notification';
export function notificationRequested(value:unknown){return value==='1'}
export function notificationDestination(path:string,requested:boolean){
  return requested?path+(path.includes('?')?'&':'?')+notificationParam+'=1':path;
}
export function consumeNotificationIntent(){
  const url=new URL(window.location.href);
  if(url.pathname!=='/player'||!notificationRequested(url.searchParams.get(notificationParam)))return false;
  url.searchParams.delete(notificationParam);
  window.history.replaceState(window.history.state,'',url.pathname+url.search+url.hash);
  return true;
}
