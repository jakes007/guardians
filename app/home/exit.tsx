'use client';

import {navigateDocument} from '@/app/route-handoff';
import {useEffect,useRef,useState} from 'react';
import {LogOut} from 'lucide-react';

export function ExitPrompt({signedIn,onExit}:{signedIn:boolean;onExit:()=>void}){
  const [ended,end]=useState(false);
  const leaving=useRef(false);
  const dialog=useRef<HTMLDialogElement>(null);
  const [busy,wait]=useState(false),[error,say]=useState('');
  useEffect(()=>{
    if(!window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches&&
      !(navigator as Navigator&{standalone?:boolean}).standalone)return;
    // Native Android Back requests need no synthetic navigation entry.
    const Watcher=(window as Window & {CloseWatcher?:new()=>EventTarget & {destroy:()=>void}}).CloseWatcher;
    if(Watcher){
      const node=dialog.current!;
      let watcher:InstanceType<typeof Watcher>|undefined;
      function arm(){
        if(leaving.current||node.open||!Watcher)return;
        watcher=new Watcher();
        watcher.addEventListener('close',()=>{if(!leaving.current&&node.isConnected&&!node.open)node.showModal()},{once:true});
      }
      arm();
      node.addEventListener('close',arm);
      return ()=>{node.removeEventListener('close',arm);watcher?.destroy()};
    }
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
      end(true);
      // A browser may refuse close(). Never redirect to the launch video.
      if(history.state?.guardiansHome)history.back();
      else window.close();

    }catch{say(signedIn?'Could not confirm sign out. Check your connection and retry.':'Could not exit. Please try again.');wait(false)}
  }
  if(ended)return <section className="exit-fallback"><h2>Session ended</h2><p>Use your device’s Back or Home button to close Guardians.</p><button onClick={()=>navigateDocument('/home',true)}>Open Guardians</button></section>;
  return <dialog ref={dialog} className="exit-confirm" aria-label="Exit Guardians" onCancel={e=>{if(busy)e.preventDefault()}}>
    <LogOut/><h2>Exit Guardians?</h2>
    {signedIn&&<p>You’ll be signed out on this device.</p>}
    {error&&<p role="alert">{error}</p>}
    <button disabled={busy} onClick={exit}>{busy?(signedIn?'Signing out…':'Exiting app…'):'Exit app'}</button>
    <button disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
  </dialog>
}
