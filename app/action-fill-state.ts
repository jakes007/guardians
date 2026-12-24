export function waitForAction(ms:number){return new Promise<void>(resolve=>setTimeout(resolve,ms))}
export async function completeActionFill(button:HTMLButtonElement|null){
  if(!button)return;
  const start=getComputedStyle(button).getPropertyValue('--action-fill').trim()||'0%';
  button.style.setProperty('--action-fill',start);
  button.dataset.fillState='complete';
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&typeof button.animate==='function'){
    const animation=button.animate([{'--action-fill':start},{'--action-fill':'100%'}] as Keyframe[],{duration:280,easing:'ease-out',fill:'forwards'});
    await Promise.race([animation.finished.catch(()=>{}),waitForAction(450)]);
    button.style.setProperty('--action-fill','100%');animation.cancel();
  }else button.style.setProperty('--action-fill','100%');
}
