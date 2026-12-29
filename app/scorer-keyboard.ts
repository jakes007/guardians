'use client';
import {useEffect,useSyncExternalStore} from 'react';

// Match the existing keyboard-first scorer breakpoint rather than changing touch UI.
export const scorerDesktop='(min-width:960px) and (any-pointer:fine), (min-width:960px) and (pointer:none)';
// Optional tools are stricter than the physical-keyboard scoring layout. Desktop-site
// mode can spoof the UA and primary pointer, so also reject exposed touch hardware.
const scorerDesktopTools='(min-width:1051px) and (pointer:fine) and (hover:hover), (min-width:1051px) and (pointer:none)';
const touchPointer='(any-pointer:coarse)';
export function desktopToolsAllowed(desktopMedia:boolean,touchPoints:number,hasCoarsePointer:boolean,userAgent:string){
  return desktopMedia&&touchPoints===0&&!hasCoarsePointer&&!/Android|iPad|iPhone|iPod|Mobile/i.test(userAgent);
}
export function canUseScorerDesktopTools(){
  return typeof window!=='undefined'&&desktopToolsAllowed(window.matchMedia(scorerDesktopTools).matches,navigator.maxTouchPoints??0,window.matchMedia(touchPointer).matches,navigator.userAgent);
}
function subscribeDesktopTools(change:()=>void){
  const media=window.matchMedia(scorerDesktopTools),touch=window.matchMedia(touchPointer);
  media.addEventListener('change',change);touch.addEventListener('change',change);window.addEventListener('resize',change);
  return ()=>{media.removeEventListener('change',change);touch.removeEventListener('change',change);window.removeEventListener('resize',change)};
}
export function useScorerDesktopTools(){
  return useSyncExternalStore(subscribeDesktopTools,canUseScorerDesktopTools,()=>false);
}
const focusable='button,a[href],input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])';
const direction={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]} as const;
type Arrow=keyof typeof direction;
export function isScorerInput(target:EventTarget|null){
  return target instanceof HTMLElement&&(target.isContentEditable||!!target.closest('input,textarea,select,[role=textbox],[role=combobox]'));
}
export function isScorerControl(target:EventTarget|null){
  return target instanceof HTMLElement&&!!target.closest(focusable);
}
function available(root:HTMLElement){
  return Array.from(root.querySelectorAll<HTMLElement>(focusable)).filter(el=>el.tabIndex>=0&&
    !el.matches(':disabled,[aria-disabled=true]')&&!el.closest('[hidden],[inert],dialog:not([open])')&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=='hidden');
}
function center(el:HTMLElement){const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}}
export function focusScorerEntry(selector:string){
  document.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
}
export function focusScorerDialog(el:HTMLDialogElement|null,preferred?:string){
  if(!el?.open||!window.matchMedia(scorerDesktop).matches)return;
  const choices=available(el);
  const target=(preferred?choices.find(n=>n.matches(preferred)):undefined)??choices[0];
  if(target){target.focus({preventScroll:true});target.scrollIntoView({block:'nearest',inline:'nearest'})}
}

/** One native focus path for the scorer lobby, match list and both scorer layouts.
 * Only desktop arrows supplement ordinary Tab/Enter. Native text editing and dialog
 * semantics stay intact; no control is activated until the player presses Enter/Space.
 */
export function useScorerNavigation(selector:string){
  useEffect(()=>{
    function navigate(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||!window.matchMedia(scorerDesktop).matches)return;
      const root=document.querySelector<HTMLElement>(selector);
      if(!root)return;
      const active=document.activeElement;
      if(active&&active!==document.body&&active!==document.documentElement&&!root.contains(active))return;
      if(isScorerInput(e.target))return;
      // Holding Enter must not activate the newly opened checkout/result dialog.
      if(e.repeat&&e.key==='Enter'){e.preventDefault();return}
      if(!(e.key in direction))return;
      const modal=Array.from(root.querySelectorAll<HTMLDialogElement>('dialog[open]')).at(-1);
      const choices=available(modal??root);
      if(!choices.length)return;
      const here=active instanceof HTMLElement&&choices.includes(active)?active:null;
      if(!here){e.preventDefault();(e.key==='ArrowUp'||e.key==='ArrowLeft'?choices.at(-1):choices[0])?.focus();return}
      const [dx,dy]=direction[e.key as Arrow],from=center(here);
      let best:HTMLElement|undefined,score=Infinity;
      for(const el of choices){
        if(el===here)continue;
        const {x,y}=center(el),primary=(x-from.x)*dx+(y-from.y)*dy;
        if(primary<=1)continue;
        const cross=Math.abs((x-from.x)*dy-(y-from.y)*dx);
        // Favor same-column/row controls, then nearest in the requested direction.
        const distance=primary+cross*2+cross*cross/Math.max(primary,1);
        if(distance<score){score=distance;best=el}
      }
      // Keep arrow navigation inside the open dialog or current scorer.
      e.preventDefault();
      if(best){best.focus({preventScroll:true});best.scrollIntoView({block:'nearest',inline:'nearest'})}
    }
    document.addEventListener('keydown',navigate,true);
    return ()=>document.removeEventListener('keydown',navigate,true);
  },[selector]);
}
