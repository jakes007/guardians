'use client';

import {useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';

type PromptMode='enable'|'blocked'|'apple';
const marker='guardians-push-enrollment';
const appleTouch=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isInstalled=()=>window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches||
  (navigator as Navigator&{standalone?:boolean}).standalone===true;

async function subscriptionMarker(owner:string,subscription:PushSubscription){
  const data=new TextEncoder().encode(subscription.endpoint);
  const hash=await crypto.subtle.digest('SHA-256',data);
  return owner+':'+Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function request(role:'admin'|'player',action:string,body:object={}){
  const result=await fetch('/api/push-subscription',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({role,action,...body}),signal:AbortSignal.timeout(15000)});
  if(!result.ok)throw Error('Enrollment unavailable');
  return result;
}

function serverKey(value:string){
  const base64=value.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length/4)*4,'=')),c=>c.charCodeAt(0));
}

export function NotificationPrompt({owner,role}:{owner:string;role:'admin'|'player'}){
  const dialog=useRef<HTMLDialogElement>(null),sending=useRef(false);
  const [mode,setMode]=useState<PromptMode|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const open=mode!==null;
  useEffect(()=>{
    let live=true;
    async function check(){
      if(!window.isSecureContext)return;
      if(appleTouch()&&!isInstalled()){if(live)setMode('apple');return}
      if(!('Notification' in window)||!('PushManager' in window)||!('serviceWorker' in navigator))return;
      if(Notification.permission==='denied'){if(live)setMode('blocked');return}
      if(Notification.permission==='granted'){
        try{
          const registration=await navigator.serviceWorker.getRegistration('/');
          const subscription=await registration?.pushManager.getSubscription();
          if(subscription&&localStorage.getItem(marker)===await subscriptionMarker(owner,subscription))return;
        }catch{/* A blocked local store must not prevent opt-in. */}
      }
      if(live)setMode('enable');
    }
    void check();
    return()=>{live=false};
  },[owner]);
  useEffect(()=>{
    const node=dialog.current;
    if(!open||!node)return;
    if(!node.open)node.showModal();
    return()=>{if(node.open)node.close()};
  },[open]);
  const dismiss=()=>{setMode(null);setError('')};

  async function enable(){
    if(sending.current)return;
    sending.current=true;setBusy(true);setError('');
    try{
      // The system permission request must originate directly from the user's tap.
      const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
      if(permission==='denied'){setMode('blocked');return}
      if(permission!=='granted'){dismiss();return}
      await navigator.serviceWorker.register('/notifications-sw.js',{scope:'/'});
      const registration=await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<never>((_,reject)=>setTimeout(()=>reject(Error('Worker not ready')),15000))
      ]);
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription){
        const {publicKey}=await (await request(role,'key')).json();
        subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey(publicKey)});
      }
      await request(role,'subscribe',{subscription:subscription.toJSON()});
      try{localStorage.setItem(marker,await subscriptionMarker(owner,subscription))}catch{}
      dismiss();
    }catch{setError('Notifications could not be enabled. Check your connection or browser settings and retry.')}
    finally{sending.current=false;setBusy(false)}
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
