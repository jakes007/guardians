'use client';
import {useEffect} from 'react';

export function outsideNativeDialog(dialog:HTMLDialogElement,x:number,y:number){
  const r=dialog.getBoundingClientRect();
  return x<r.left||x>r.right||y<r.top||y>r.bottom;
}

/** Native dialog backdrop clicks follow the existing Escape/cancel policy,
 * including the dialog owner’s busy or required-result protection. Capture
 * before screen-local click handlers so stacked dialogs cannot double-dismiss. */
export function ModalBackdropDismiss(){
  useEffect(()=>{
    let started:HTMLDialogElement|null=null;
    const onDown=(e:PointerEvent)=>{
      started=e.target instanceof HTMLDialogElement&&e.target.open&&outsideNativeDialog(e.target,e.clientX,e.clientY)?e.target:null;
    };
    const onCancel=()=>{started=null};
    const onClick=(e:MouseEvent)=>{
      const pointerStart=started;started=null;
      const dialog=e.target instanceof HTMLDialogElement?e.target:null;
      if(!dialog||!dialog.open||!outsideNativeDialog(dialog,e.clientX,e.clientY))return;
      e.preventDefault();e.stopPropagation();
      if(pointerStart!==dialog)return;
      if(dialog.dispatchEvent(new Event('cancel',{cancelable:true,bubbles:false}))&&dialog.open)dialog.close();
    };
    document.addEventListener('pointerdown',onDown,true);
    document.addEventListener('pointercancel',onCancel,true);
    document.addEventListener('click',onClick,true);
    return()=>{document.removeEventListener('pointerdown',onDown,true);document.removeEventListener('pointercancel',onCancel,true);document.removeEventListener('click',onClick,true)};
  },[]);
  return null;
}