'use client';
import {useEffect,useRef,useState} from 'react';
import {LogOut} from 'lucide-react';

export function ExitPrompt({signedIn,onExit}:{signedIn:boolean;onExit:()=>void}){
  const leaving=useRef(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const [busy,wait]=useState(false),[error,say]=useState('');
  useEffect(()=>{
    if(!window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches&&
      !(navigator as Navigator&{standalone?:boolean}).standalone)return;
    const guard=()=>history.pushState({...history.state,guardiansHome:true},'',location.href);
    if(!history.state?.guardiansHome)guard();
    function back(){
      if(location.pathname!=='/home')return;
      if(leaving.current){
        window.close();
        return;
      }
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
      onExit();
      leaving.current=true;
      dialog.current?.close();
      // Drop our synthetic Back guard before asking the installed window to close.
      // A browser may refuse close(). Never redirect to the launch video.
      if(history.state?.guardiansHome)history.back();
      else window.close();
      window.setTimeout(()=>{if(!document.hidden)wait(false)},700);
    }catch{say(signedIn?'Could not confirm sign out. Check your connection and retry.':'Could not exit. Please try again.');wait(false)}
  }
  return <dialog ref={dialog} className="exit-confirm" aria-label="Exit Guardians" onCancel={e=>{if(busy)e.preventDefault()}}>
    <LogOut/><h2>Exit Guardians?</h2>
    {signedIn&&<p>You’ll be signed out on this device.</p>}
    {error&&<p role="alert">{error}</p>}
    <button disabled={busy} onClick={exit}>{busy?(signedIn?'Signing out…':'Exiting app…'):'Exit app'}</button>
    <button disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
  </dialog>
}
