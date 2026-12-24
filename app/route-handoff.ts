// Track navigations without displaying a loading screen for a cached destination.
export const routeHandoffEvent='guardians-route-handoff';
export const routeHandoffStorage='guardians-document-handoff';
export const routeCoverDelayMs=180;
export type RouteHandoff={from:string;to:string;documentNavigation:boolean;fromModal:boolean};
export function rememberDocumentHandoff(shown:boolean){
  try{sessionStorage.setItem(routeHandoffStorage,JSON.stringify({at:Date.now(),shown}))}catch{/* private browsing */}
}
export function beginRouteHandoff(href:string,documentNavigation=false,from=location.pathname){
  const destination=new URL(href,location.href);
  if(destination.origin!==location.origin||destination.pathname===from)return;
  if(documentNavigation)rememberDocumentHandoff(false);
  const fromModal=!!document.querySelector('dialog[open]');
  window.dispatchEvent(new CustomEvent<RouteHandoff>(routeHandoffEvent,{detail:{from,to:destination.pathname,documentNavigation,fromModal}}));
}
export function navigateDocument(href:string,replace=false){
  beginRouteHandoff(href,true);
  if(replace)location.replace(href);
  else location.assign(href);
}
// A new document restores a cover only when the departing document actually
// displayed it. Fast document navigations do not acquire a synthetic loader.
export const restoreDocumentHandoffScript="try{var h=sessionStorage.getItem('guardians-document-handoff');if(h){sessionStorage.removeItem('guardians-document-handoff');var a=JSON.parse(h);if(a.shown===true&&typeof a.at==='number'&&Date.now()-a.at<15000){document.documentElement.dataset.routeHandoff='pending';document.documentElement.dataset.routeDocument='true'}}}catch(e){}";
