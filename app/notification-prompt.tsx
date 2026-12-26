'use client';

import {useEffect,useRef,useState} from 'react';
import {Bell} from 'lucide-react';

type PromptMode='enable'|'blocked'|'apple';
type Role='admin'|'player';
const marker='guardians-push-enrollment';
const retryKey=(owner:string)=>'guardians-push-retry:'+owner;
const appleTouch=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const isInstalled=()=>window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches||
  (navigator as Navigator&{standalone?:boolean}).standalone===true;

async function subscriptionMarker(owner:string,subscription:PushSubscription){
  const data=new TextEncoder().encode(subscription.endpoint);
  const hash=await crypto.subtle.digest('SHA-256',data);
  return owner+':'+Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
}

async function request(role:Role,owner:string,action:string,body:object={}){
  const result=await fetch('/api/push-subscription',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({role,owner,action,...body}),signal:AbortSignal.timeout(15000)});
  if(!result.ok)throw Error('Enrollment unavailable');
  return result;
}

function serverKey(value:string){
  const base64=value.replace(/-/g,'+').replace(/_/g,'/');
  return Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length/4)*4,'=')),c=>c.charCodeAt(0));
}

async function enroll(owner:string,role:Role){
  if(Notification.permission!=='granted')return;
  let registration=await navigator.serviceWorker.getRegistration('/');
  let subscription=await registration?.pushManager.getSubscription();
  if(subscription){
    try{if(localStorage.getItem(marker)===await subscriptionMarker(owner,subscription))return}catch{}
  }
  if(!registration){
    await navigator.serviceWorker.register('/notifications-sw.js',{scope:'/'});
    let timer:ReturnType<typeof setTimeout>|undefined;
    try{registration=await Promise.race([navigator.serviceWorker.ready,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('Worker not ready')),15000)})])}
    finally{clearTimeout(timer)}
  }
  subscription=await registration.pushManager.getSubscription();
  if(!subscription){
    const {publicKey}=await (await request(role,owner,'key')).json();
    subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:serverKey(publicKey)});
  }
  await request(role,owner,'subscribe',{subscription:subscription.toJSON()});
  try{localStorage.setItem(marker,await subscriptionMarker(owner,subscription));localStorage.removeItem(retryKey(owner))}catch{}
}

function canRetry(owner:string){
  try{return Date.now()>=Number(localStorage.getItem(retryKey(owner))||0)}catch{return true}
}
function retryLater(owner:string){
  try{localStorage.setItem(retryKey(owner),String(Date.now()+300000))}catch{}
}

export function NotificationPrompt({owner,role,deferPrompt=false}:{owner:string;role:Role;deferPrompt?:boolean}){
  const dialog=useRef<HTMLDialogElement>(null),sending=useRef(false);
  const [mode,setMode]=useState<PromptMode|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const open=mode!==null;
  useEffect(()=>{
    if(!window.isSecureContext)return;
    const supported='Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator;
    function repairGranted(){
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
    return()=>document.removeEventListener('visibilitychange',visible);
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
