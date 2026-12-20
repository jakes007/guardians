'use client';
import {useEffect,useRef,useState} from 'react';
import {LogOut} from 'lucide-react';

export function ExitPrompt(){
  const dialog=useRef<HTMLDialogElement>(null);
  const [busy,wait]=useState(false),[error,say]=useState('');
  useEffect(()=>{
    if(!window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches&&
      !(navigator as Navigator&{standalone?:boolean}).standalone)return;
    const guard=()=>history.pushState({...history.state,guardiansHome:true},'',location.href);
    if(!history.state?.guardiansHome)guard();
    function back(){
      if(location.pathname!=='/home')return;
      guard();
      if(!dialog.current?.open)dialog.current?.showModal();
    }
    window.addEventListener('popstate',back);
    return ()=>window.removeEventListener('popstate',back);
  },[]);
  async function exit(){
    wait(true);say('');
    try{
      const response=await fetch('/api/session',{method:'POST',signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error();
      window.close();
      window.location.replace('/');
    }catch{say('Could not confirm sign out. Check your connection and retry.');wait(false)}
  }
  return <dialog ref={dialog} className="exit-confirm" aria-label="Exit Guardians" onCancel={e=>{if(busy)e.preventDefault()}}>
    <LogOut/><h2>Exit Guardians?</h2>
    <p>Any signed-in account on this device will be signed out.</p>
    {error&&<p role="alert">{error}</p>}
    <button disabled={busy} onClick={exit}>{busy?'Signing out…':'Exit app'}</button>
    <button disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
  </dialog>
}
