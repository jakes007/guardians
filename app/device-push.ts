'use client';

export type Role='admin'|'player';
const marker='guardians-push-enrollment';
const retryKey=(owner:string)=>'guardians-push-retry:'+owner;
export const appleTouch=()=>/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
export const isInstalled=()=>window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches||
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

async function enrollInternal(owner:string,role:Role,force=false){
  if(Notification.permission!=='granted'||(!force&&pushOptedOut(owner)))return;
  let registration=await navigator.serviceWorker.getRegistration('/');
  let subscription=await registration?.pushManager.getSubscription();
  if(subscription){
    try{if(!force&&localStorage.getItem(marker)===await subscriptionMarker(owner,subscription))return}catch{}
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
  if(!force&&pushOptedOut(owner))return;
  await request(role,owner,'subscribe',{subscription:subscription.toJSON()});
  try{localStorage.setItem(marker,await subscriptionMarker(owner,subscription));localStorage.removeItem(retryKey(owner))}catch{}
}

export function canRetry(owner:string){
  try{return Date.now()>=Number(localStorage.getItem(retryKey(owner))||0)}catch{return true}
}
export function retryLater(owner:string){
  try{localStorage.setItem(retryKey(owner),String(Date.now()+300000))}catch{}
}


export const pushPreferenceEvent='guardians-push-preference';
const offKey=(owner:string)=>'guardians-push-off:'+owner;
export function pushOptedOut(owner:string){try{return localStorage.getItem(offKey(owner))==='1'}catch{return false}}
export function pushSupported(){return window.isSecureContext&&'Notification' in window&&'PushManager' in window&&'serviceWorker' in navigator}
export type DevicePushState='enabled'|'off'|'blocked'|'unsupported'|'pending';
export async function devicePushState(owner:string):Promise<DevicePushState>{
  if(pushOptedOut(owner))return 'off';
  if(!pushSupported())return 'unsupported';
  if(Notification.permission==='denied')return 'blocked';
  if(Notification.permission!=='granted')return 'off';
  try{
    const reg=await navigator.serviceWorker.getRegistration('/');
    const sub=await reg?.pushManager.getSubscription();
    return sub&&localStorage.getItem(marker)===await subscriptionMarker(owner,sub)?'enabled':'pending';
  }catch{return 'pending'}
}
let enrolling:Promise<void>|undefined;
export async function enroll(owner:string,role:Role,force=false){
  if(enrolling){await enrolling;if(!force)return}
  if(!force&&pushOptedOut(owner))return;
  const task=enrollInternal(owner,role,force);
  enrolling=task;
  try{await task}finally{if(enrolling===task)enrolling=undefined}
}
export async function enableDevicePush(owner:string,role:Role){
  if(!pushSupported())return 'unsupported' as const;
  const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
  if(permission!=='granted')return permission==='denied'?'blocked' as const:'off' as const;
  await enroll(owner,role,true);
  localStorage.removeItem(offKey(owner));
  window.dispatchEvent(new Event(pushPreferenceEvent));
  return devicePushState(owner);
}
export async function disableDevicePush(owner:string,role:Role){
  // Record the opt-out first so a concurrent dashboard repair in this browser cannot re-enroll.
  const wasOff=pushOptedOut(owner);
  localStorage.setItem(offKey(owner),'1');
  try{
    await enrolling?.catch(()=>{});
    const hashes=new Set<string>();
    const saved=localStorage.getItem(marker);
    if(saved?.startsWith(owner+':')&&/^[a-f0-9]{64}$/.test(saved.slice(owner.length+1)))hashes.add(saved.slice(owner.length+1));
    // The live subscription may have rotated since the saved marker.
    if('serviceWorker' in navigator){
      const reg=await navigator.serviceWorker.getRegistration('/');
      const sub=await reg?.pushManager.getSubscription();
      if(sub)hashes.add((await subscriptionMarker(owner,sub)).slice(owner.length+1));
    }
    if(hashes.size)await request(role,owner,'unsubscribe',{endpointHashes:[...hashes]});
    if(saved?.startsWith(owner+':'))localStorage.removeItem(marker);
    localStorage.removeItem(retryKey(owner));
    window.dispatchEvent(new Event(pushPreferenceEvent));
    return 'off' as const;
  }catch(error){
    if(!wasOff)localStorage.removeItem(offKey(owner));
    throw error;
  }
}
