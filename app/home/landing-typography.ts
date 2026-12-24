// Warm the same self-hosted Fontsource faces used by the app's shared tokens.
// Never reveal a landing page in one typeface and swap to another mid-transition.
type FontState='ready'|'fallback';
const requests=[
  ['400 16px Anton','GUARDIANS DART CLUB'],
  ['600 16px "Mona Sans Variable"','Guardians Dart Club Sign in Watch Live Events Results Rankings']
] as const;
let warmed:Promise<FontState>|undefined;
let handoff:FontState|undefined;
export function landingTypographyHandoff(){return handoff}
export function setLandingTypographyHandoff(state:FontState){handoff=state}

export function warmLandingTypography(fonts:FontFaceSet=document.fonts):Promise<FontState>{
  if(!fonts||typeof fonts.load!=='function')return Promise.resolve('fallback');
  // FontFaceSet.load resolves only after the specific face is available to paint.
  return Promise.all(requests.map(([font,text])=>fonts.load(font,text)))
    .then(faces=>faces.every(group=>group.length>0&&group.every(face=>face.status==='loaded'))?'ready' as const:'fallback' as const)
    .catch(()=> 'fallback' as const);
}

export function prepareLandingTypography(){
  if(!warmed)warmed=warmLandingTypography().then(state=>{if(!handoff&&state==='ready')handoff=state;return state});
  return warmed;
}

// Bound the wait, even if a font request never settles. A failed/slow font uses
// one stable fallback for this visit instead of producing a late layout jump.
export async function settleLandingTypography(pending:Promise<FontState>,timeoutMs=3500):Promise<FontState>{
  let timeout:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([pending.catch(()=> 'fallback' as const),new Promise<FontState>(resolve=>{timeout=setTimeout(()=>resolve('fallback'),timeoutMs)})])}
  finally{if(timeout!==undefined)clearTimeout(timeout)}
}
