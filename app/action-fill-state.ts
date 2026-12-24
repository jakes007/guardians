export const completedFillHoldMs=650;
export const enterFillMs=2500;
export const signInFillMs=1600;
// Guardians explicitly retains a stationary, color-only progress fill on
// desktop, even when the operating system disables decorative animation.
export const desktopActionProgress='(any-pointer:fine), (min-width:960px) and (pointer:none), (min-width:1280px) and (orientation:landscape)';
const pendingLimit=84;
const maxEnterFrameMs=48;
const maxSignInFrameMs=96;
export function waitForAction(ms:number){return new Promise<void>(resolve=>setTimeout(resolve,ms))}
type Fill={
  button:HTMLButtonElement;duration:number;value:number;last:number|null;frame:number|null;
  timer:ReturnType<typeof setTimeout>|null;finishing:boolean;filled:boolean;reduced:boolean;
  promise?:Promise<boolean>;resolve?:(finished:boolean)=>void;visibility:()=>void;
};
const sessions=new WeakMap<HTMLButtonElement,Fill>();

// Drive the ordinary inline percentage, not a custom-property CSS/WAAPI
// animation. Limit each painted step so a stalled desktop frame cannot jump
// from the start or a partial fill straight to the end.
export function advanceActionFill(value:number,elapsed:number,duration:number,finishing:boolean){
  return Math.min(finishing?100:pendingLimit,value+100*Math.min(duration===enterFillMs?maxEnterFrameMs:maxSignInFrameMs,Math.max(0,elapsed))/duration);
}
function paint(state:Fill,value:number){
  state.value=value;
  state.button.style.setProperty('--action-fill',String(Math.round(value*1000)/1000)+'%');
  state.button.style.setProperty('--action-fill-scale',String(value/100));
}
function clearFrame(state:Fill){
  if(state.frame!==null)cancelAnimationFrame(state.frame);
  state.frame=null;state.last=null;
}
function clearTimer(state:Fill){
  if(state.timer!==null)clearTimeout(state.timer);
  state.timer=null;
}
function alive(state:Fill){return sessions.get(state.button)===state}
function schedule(state:Fill){
  if(state.frame!==null||state.filled||!alive(state))return;
  state.frame=requestAnimationFrame(now=>{
    state.frame=null;
    if(!alive(state))return;
    if(!state.button.isConnected){cancelActionFill(state.button);return}
    const elapsed=state.last===null?0:now-state.last;
    state.last=now;
    paint(state,advanceActionFill(state.value,elapsed,state.duration,state.finishing));
    if(state.finishing&&state.value>=100){finish(state);return}
    if(state.value<(state.finishing?100:pendingLimit))schedule(state);
    else state.last=null;
  });
}
function finish(state:Fill){
  if(state.filled||!alive(state))return;
  clearFrame(state);state.filled=true;
  paint(state,100);state.button.dataset.fillState='filled';
  document.removeEventListener('visibilitychange',state.visibility);
  // Begin the hold after the fully orange frame has had a chance to paint.
  // A hidden tab still resolves safely even when frames are suspended.
  let holding=false;
  const hold=()=>{
    if(holding||!alive(state))return;
    holding=true;clearFrame(state);clearTimer(state);
    state.timer=setTimeout(()=>{state.timer=null;if(alive(state))state.resolve?.(true)},completedFillHoldMs);
  };
  state.timer=setTimeout(hold,100);
  state.frame=requestAnimationFrame(()=>{state.frame=requestAnimationFrame(hold)});
}
export function cancelActionFill(button:HTMLButtonElement|null){
  if(!button)return;
  const state=sessions.get(button);
  if(state){
    clearFrame(state);clearTimer(state);
    document.removeEventListener('visibilitychange',state.visibility);
    sessions.delete(button);state.resolve?.(false);
  }
  button.style.removeProperty('--action-fill');button.style.removeProperty('--action-fill-scale');delete button.dataset.fillState;
}
export function startActionFill(button:HTMLButtonElement|null,duration=signInFillMs){
  if(!button)return;
  cancelActionFill(button);
  const state:Fill={button,duration,value:0,last:null,frame:null,timer:null,finishing:false,filled:false,
    reduced:matchMedia('(prefers-reduced-motion: reduce)').matches&&!matchMedia(desktopActionProgress).matches,visibility:()=>{
      if(document.hidden){clearFrame(state);if(state.finishing)finish(state)}
      else if(!state.reduced&&state.value<(state.finishing?100:pendingLimit))schedule(state);
    }};
  sessions.set(button,state);
  button.dataset.fillState='pending';
  paint(state,state.reduced?36:0);
  document.addEventListener('visibilitychange',state.visibility);
  if(!state.reduced&&!document.hidden)schedule(state);
}
export function completeActionFill(button:HTMLButtonElement|null):Promise<boolean>{
  if(!button||!button.isConnected)return Promise.resolve(false);
  if(!sessions.has(button))startActionFill(button);
  const state=sessions.get(button)!;
  if(state.promise)return state.promise;
  state.promise=new Promise(resolve=>{state.resolve=resolve});
  state.finishing=true;
  button.dataset.fillState='complete';
  if(state.reduced||document.hidden)finish(state);
  else schedule(state);
  return state.promise;
}
