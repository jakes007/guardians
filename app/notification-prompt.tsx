'use client';

import {useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';

type PromptMode='enable'|'blocked'|'apple';
import {appleTouch,isInstalled,canRetry,retryLater,enroll,pushOptedOut,pushPreferenceEvent,type Role} from './device-push';

export function NotificationPrompt({owner,role,deferPrompt=false}:{owner:string;role:Role;deferPrompt?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null),sending=useRef(false);
  const [mode,setMode]=useState<PromptMode|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const open=mode!==null;
  useEffect(()=>{
    if(!window.isSecureContext)return;
    const supported='Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator;
    function repairGranted(){
      if(pushOptedOut(owner)){setMode(null);return true}
      if(!('Notification' in window)||Notification.permission!=='granted')return false;
      setMode(null);
      if(supported&&canRetry(owner)&&!sending.current){
        sending.current=true;
        void enroll(owner,role).catch(()=>retryLater(owner)).finally(()=>{sending.current=false});
      }
      return true;
    }
    // Browser permission is approval; a pending server subscription is never
    // a reason to reopen this modal, including after changing system settings.
    let deferred=false;
    try{deferred=sessionStorage.getItem('notification-later:'+owner)==='1'}catch{}
    if(!repairGranted()&&!deferred&&!deferPrompt){
      if(appleTouch()&&!isInstalled())setMode('apple');
      else if(supported)setMode(Notification.permission==='denied'?'blocked':'enable');
    }
    function visible(){if(!document.hidden)repairGranted()}
    document.addEventListener('visibilitychange',visible);
    window.addEventListener(pushPreferenceEvent,visible);window.addEventListener('storage',visible);
    return()=>{document.removeEventListener('visibilitychange',visible);window.removeEventListener(pushPreferenceEvent,visible);window.removeEventListener('storage',visible)};
  },[owner,role,deferPrompt]);
  useEffect(()=>{
    const node=dialog.current;
    if(!open||!node)return;
    // Never steal focus from a form or another dialog during hydration.
    if(document.hidden||document.querySelector('dialog[open]')||document.activeElement?.matches('input,textarea,select,button,a,[contenteditable]')){
      setMode(null);return;
    }
    if(!node.open)node.showModal();
    return()=>{if(node.open)node.close()};
  },[open]);
  const dismiss=()=>{
    try{sessionStorage.setItem('notification-later:'+owner,'1')}catch{}
    setMode(null);setError('');
  };

  async function enable(){
    if(sending.current)return;
    sending.current=true;setBusy(true);setError('');
    try{
      // This permission request is always initiated by the explicit user tap.
      const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
      if(permission==='denied'){setMode('blocked');return}
      if(permission!=='granted'){dismiss();return}
      dismiss();
      try{await enroll(owner,role)}catch{retryLater(owner)}
    }catch{
      if(Notification.permission==='granted')dismiss();
      else setError('Could not open notification permissions. Please retry.');
    }finally{sending.current=false;setBusy(false)}
  }

  if(!open)return null;
  return <dialog ref={dialog} className="install-prompt notification-prompt" aria-labelledby="notification-prompt-title"
    onCancel={event=>{event.preventDefault();if(!busy)dismiss()}}>
    <Bell className="notification-prompt-icon" aria-hidden="true"/>
    <h2 id="notification-prompt-title">Enable notifications</h2>
    <p className="notification-prompt-copy">{mode==='apple'?'Install Guardians to your Home Screen and open the app to enable push notifications.':mode==='blocked'?'Notifications are blocked. Allow them in your browser or device settings, then reopen your dashboard.':'Receive club updates on this device, even when Guardians is closed.'}</p>
    {error&&<p role="alert" className="notification-prompt-error">{error}</p>}
    <div className="install-prompt-actions">
      {mode==='enable'?<button type="button" className="install-prompt-primary" disabled={busy} aria-busy={busy} onClick={()=>void enable()}>{busy?'Enabling notifications...':'Enable notifications'}</button>:
      <button type="button" className="install-prompt-primary" onClick={dismiss}>Got it</button>}
      <button type="button" className="install-prompt-dismiss" disabled={busy} onClick={dismiss}>Not now</button>
    </div>
  </dialog>;
}
