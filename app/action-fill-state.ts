export const completedFillHoldMs=650;
export function waitForAction(ms:number){return new Promise<void>(resolve=>setTimeout(resolve,ms))}
export async function completeActionFill(button:HTMLButtonElement|null){
  if(!button)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const start=getComputedStyle(button).getPropertyValue('--action-fill').trim()||'0%';
  // Freeze the indeterminate fill at its painted position, then complete it.
  // The explicit filled state is an unconditional 100%, even if the browser
  // skips custom-property interpolation or an animation is interrupted.
  button.style.setProperty('--action-fill',start);
  button.dataset.fillState='complete';
  if(!reduced&&typeof button.animate==='function'){
    const animation=button.animate([{'--action-fill':start},{'--action-fill':'100%'}] as Keyframe[],{duration:320,easing:'ease-out',fill:'forwards'});
    await Promise.race([animation.finished.catch(()=>{}),waitForAction(450)]);
    button.style.setProperty('--action-fill','100%');
    button.dataset.fillState='filled';
    animation.cancel();
  }else{
    button.style.setProperty('--action-fill','100%');
    button.dataset.fillState='filled';
  }
  // Give the fully orange button its own visible, deliberate beat before the
  // route handoff can start. A hidden browser tab must not block navigation.
  if(typeof requestAnimationFrame==='function')await Promise.race([new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))),waitForAction(100)]);
  await waitForAction(completedFillHoldMs);
}
