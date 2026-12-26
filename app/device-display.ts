'use client';
import {useEffect} from 'react';

export type DisplayPreference='normal'|'immersive';
const key='guardians-display-preference';
const selectedEvent='guardians-display-selected';
export function displayPreference():DisplayPreference {
  try{return localStorage.getItem(key)==='immersive'?'immersive':'normal'}catch{return 'normal'}
}
export function displayState(){
  const controlled=window.matchMedia('(display-mode: fullscreen)').matches&&!document.fullscreenElement;
  return {supported:!!document.fullscreenEnabled&&typeof document.documentElement.requestFullscreen==='function',controlled,immersive:controlled||!!document.fullscreenElement};
}
export async function selectDisplay(mode:DisplayPreference){
  const state=displayState();
  window.dispatchEvent(new Event(selectedEvent));
  if(mode==='normal'){
    if(document.fullscreenElement)await document.exitFullscreen();
    try{localStorage.setItem(key,mode)}catch{}
    return state.controlled?'controlled':'normal';
  }
  if(!state.supported&&!state.controlled)return 'unsupported';
  if(!state.immersive)await document.documentElement.requestFullscreen();
  try{localStorage.setItem(key,mode)}catch{}
  return 'immersive';
}

// A native fullscreen request requires a user gesture. Restore the chosen mode
// on the first intentional interaction of a new installed app document only.
export function RestoreDisplayPreference(){
  useEffect(()=>{
    if(displayPreference()!=='immersive')return;
    const stop=()=>document.removeEventListener('click',restore,true);
    function restore(event:MouseEvent){
      if(!event.isTrusted)return;
      if(displayPreference()!=='immersive'||!window.matchMedia('(display-mode: standalone)').matches)return;
      if((event.target as Element|null)?.closest('input,textarea,select,[contenteditable],dialog,[data-display-choice]'))return;
      document.removeEventListener('click',restore,true);
      const state=displayState();
      if(state.supported&&!state.immersive)void document.documentElement.requestFullscreen().catch(()=>{});
    }
    document.addEventListener('click',restore,true);
    window.addEventListener(selectedEvent,stop);document.addEventListener('fullscreenchange',stop);
    return()=>{stop();window.removeEventListener(selectedEvent,stop);document.removeEventListener('fullscreenchange',stop)};
  },[]);
  return null;
}
