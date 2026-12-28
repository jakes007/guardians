// Browser document navigation is retained for flows that deliberately need a
// fresh authenticated document. App Router navigation owns its own loading state.
export function beginRouteHandoff(_href:string,_documentNavigation=false,_from?:string){/* Navigation is owned by the destination. */}
export function navigateDocument(href:string,replace=false){
  if(replace)location.replace(href);
  else location.assign(href);
}