// Client-side navigation starts the opaque handoff before requesting a new route.
export const routeHandoffEvent='guardians-route-handoff';
export const routeHandoffStorage='guardians-document-handoff';
export type RouteHandoff={from:string;to:string;documentNavigation:boolean};
export function beginRouteHandoff(href:string,documentNavigation=false,from=location.pathname){
  const destination=new URL(href,location.href);
  if(destination.origin!==location.origin||destination.pathname===from)return;
  document.documentElement.dataset.routeHandoff='pending';
  if(documentNavigation)try{sessionStorage.setItem(routeHandoffStorage,JSON.stringify({at:Date.now()}))}catch{/* private browsing */}
  window.dispatchEvent(new CustomEvent<RouteHandoff>(routeHandoffEvent,{detail:{from,to:destination.pathname,documentNavigation}}));
}
export function navigateDocument(href:string,replace=false){
  beginRouteHandoff(href,true);
  if(replace)location.replace(href);
  else location.assign(href);
}
// Runs before first paint on a same-origin full-document handoff. Never hides
// a direct visit, and the marker is one-use and short-lived.
export const restoreDocumentHandoffScript="try{var h=sessionStorage.getItem('guardians-document-handoff');if(h){sessionStorage.removeItem('guardians-document-handoff');var a=JSON.parse(h).at;if(typeof a==='number'&&Date.now()-a<15000){document.documentElement.dataset.routeHandoff='pending';document.documentElement.dataset.routeDocument='true'}}}catch(e){}";
