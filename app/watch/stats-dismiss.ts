'use client';
import {useRef} from 'react';
import type {MouseEvent,PointerEvent} from 'react';

type Position={currentTarget:HTMLDialogElement;target:EventTarget;clientX:number;clientY:number};
export function outsideStatsDialog(event:Position){
  if(event.target!==event.currentTarget)return false;
  const {left,right,top,bottom}=event.currentTarget.getBoundingClientRect();
  return event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom;
}

// Native modal light dismiss is supported by newer browsers. This click
// fallback also supports older installed apps without closing on inner padding
// or a scroll/drag that began inside the dialog.
export function useStatsDismiss(enabled=true,onDismiss?:(dialog:HTMLDialogElement)=>void){
  const startedOutside=useRef<boolean|null>(null);
  return {
    onPointerDown:(e:PointerEvent<HTMLDialogElement>)=>{startedOutside.current=enabled&&outsideStatsDialog(e)},
    onPointerCancel:()=>{startedOutside.current=null},
    onClick:(e:MouseEvent<HTMLDialogElement>)=>{
      const dismiss=enabled&&startedOutside.current!==false&&outsideStatsDialog(e);
      startedOutside.current=null;
      if(dismiss&&e.currentTarget.open){if(onDismiss)onDismiss(e.currentTarget);else e.currentTarget.close()}
    }
  };
}
