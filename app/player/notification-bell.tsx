'use client';

import {useEffect,useRef,useState} from 'react';
import {Bell,CheckCheck,X,ChevronRight} from 'lucide-react';
import {playerNotifications,playerUnread,markPlayerNotification} from './notifications';
import {consumeNotificationIntent} from '@/lib/notification-navigation';

import {pushOptedOut,pushPreferenceEvent} from '../device-push';

type Page=Awaited<ReturnType<typeof playerNotifications>>;
type Item=Page['items'][number];
const date=new Intl.DateTimeFormat('en-ZA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Johannesburg'});

export function NotificationBell({initialUnread,openInbox=false,owner}:{initialUnread:number;openInbox?:boolean;owner?:string}){
  const [unread,setUnread]=useState(initialUnread),[open,setOpen]=useState(false);
  const [items,setItems]=useState<Item[]>([]),[next,setNext]=useState<number|null>(null);
  const [loading,setLoading]=useState(false),[busy,setBusy]=useState<number|'all'|null>(null),[error,setError]=useState('');
  const [arrival,setArrival]=useState<string|null>(null),seen=useRef(new Set<string>());
  const ref=useRef<HTMLDialogElement>(null),latest=useRef(0),mutating=useRef(false),queuedPush=useRef(false),unreadRef=useRef(initialUnread);
  // Reconcile the installed app icon with the existing authenticated unread count.
  function syncBadge(count:number){
    if(!owner)return;
    try{
      if(!('Notification' in window)||Notification.permission!=='granted'||pushOptedOut(owner)||count===0)void navigator.clearAppBadge?.().catch(()=>{});
      else void navigator.setAppBadge?.(count).catch(()=>{});
    }catch{}
  }
  function updateUnread(count:number){unreadRef.current=count;setUnread(count);syncBadge(count)}
  useEffect(()=>updateUnread(initialUnread),[initialUnread,owner]);
  useEffect(()=>{
    const sync=()=>syncBadge(unreadRef.current);
    const storage=(event:StorageEvent)=>{if(event.key===null||event.key==='guardians-push-off:'+owner)sync()};
    window.addEventListener(pushPreferenceEvent,sync);window.addEventListener('storage',storage);
    return()=>{window.removeEventListener(pushPreferenceEvent,sync);window.removeEventListener('storage',storage)};
  },[owner]);
  async function refreshUnread(tag?:string){
    const id=++latest.current;
    try{const count=await playerUnread();if(id!==latest.current)return;
      const grew=count>unreadRef.current;updateUnread(count);
      if(grew&&tag&&!ref.current?.open&&!document.hidden&&(!owner||!pushOptedOut(owner)))setArrival(tag);
    }catch{}
  }
  useEffect(()=>{
    if(!arrival)return;const timer=window.setTimeout(()=>setArrival(null),8500);
    return()=>window.clearTimeout(timer);
  },[arrival]);
  useEffect(()=>{
    if(!open)return;
    const node=ref.current;if(node&&!node.open)node.showModal();
    return()=>{if(node?.open)node.close()};
  },[open]);
  async function load(before?:number){
    const id=++latest.current;setLoading(true);setError('');
    try{
      const page=await playerNotifications(before);
      if(id!==latest.current)return;
      setItems(old=>before?[...old,...page.items]:page.items);setNext(page.next);updateUnread(page.unread);
    }catch{if(id===latest.current)setError('Notifications could not load. Try again.')}
    finally{if(id===latest.current)setLoading(false)}
  }
  useEffect(()=>{
    if(!('serviceWorker' in navigator))return;
    function received(event:MessageEvent){
      if(event.data?.type!=='guardians-notification')return;
      const tag=event.data.tag;
      const fresh=typeof tag==='string'&&/^guardians-[a-f0-9-]{36}$/.test(tag)&&!seen.current.has(tag);
      if(fresh){seen.current.add(tag);if(seen.current.size>64)seen.current.delete(seen.current.values().next().value!)}
      if(mutating.current){queuedPush.current=true;return}
      if(open){void load();return}
      void refreshUnread(fresh&&!document.hidden?tag:undefined);
    }
    navigator.serviceWorker.addEventListener('message',received);
    return()=>navigator.serviceWorker.removeEventListener('message',received);
  },[open]);
  function show(){setArrival(null);setOpen(true);setItems([]);setNext(null);void load()}
  // Only a notification-tap URL opens the inbox. Consume it before a refresh/back event.
  useEffect(()=>{if(openInbox&&consumeNotificationIntent())show()},[openInbox]);
  function close(){latest.current++;setLoading(false);setOpen(false);setError('')}
  async function mark(seq:number|'all'){
    if(mutating.current)return;
    mutating.current=true;setBusy(seq);setError('');
    try{
      const count=await markPlayerNotification(seq);
      updateUnread(count);
      setItems(old=>old.map(item=>seq==='all'||item.seq===seq?{...item,read:true}:item));
    }catch{setError('Could not mark notifications as read. Please retry.')}
    finally{mutating.current=false;setBusy(null);if(queuedPush.current){queuedPush.current=false;if(ref.current?.open)void load();else void refreshUnread()}}
  }
  return <>
    <button type="button" className="notification-bell" aria-label={unread?`Notifications, ${unread} unread`:'Notifications'}
      data-unread={unread>0} onClick={show}><Bell aria-hidden="true"/>{unread>0&&<span className="notification-badge" aria-hidden="true">{unread>99?'99+':unread}</span>}</button>
    {arrival&&!open&&<div className="member-notice-toast" key={arrival}>
      <img src="/icons/guardians-original-crest-192-v4.png" alt=""/>
      <div role="status" aria-live="polite"><strong>New club message</strong><button type="button" onClick={show}>Open message <ChevronRight aria-hidden="true"/></button></div>
      <button type="button" className="notice-toast-dismiss" aria-label="Dismiss message alert" onClick={()=>setArrival(null)}><X aria-hidden="true"/></button>
    </div>}
    {open&&<dialog ref={ref} className="notification-inbox" aria-labelledby="inbox-title" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
      <div className="pair notification-inbox-heading"><h2 id="inbox-title">Notifications</h2><button type="button" aria-label="Close notifications" onClick={close}><X/></button></div>
      <div className="notification-inbox-toolbar"><span>{unread?unread+' unread':'All caught up'}</span><button type="button" disabled={!unread||busy!==null||loading} onClick={()=>void mark('all')}><CheckCheck/>{busy==='all'?'Marking...':'Mark all as read'}</button></div>
      <div className="notification-inbox-list" aria-busy={loading}>
        {error&&<p role="alert">{error} <button type="button" onClick={()=>void load()}>Retry</button></p>}
        {loading&&!items.length?<div role="status" aria-label="Loading notifications" className="notification-inbox-skeleton"><i/><i/><i/></div>:
          !items.length&&!error?<p>No notifications yet.</p>:items.map(item=><div key={item.seq} className="notification-message" data-read={item.read}>
            <div><strong>{item.title}</strong><small>{date.format(item.createdAt)}</small></div>
            <p>{item.message}</p>
            {!item.read&&<button type="button" disabled={busy!==null||loading} onClick={()=>void mark(item.seq)}>{busy===item.seq?'Marking...':'Mark as read'}</button>}
          </div>)}
        {next!==null&&<button type="button" className="notification-more" disabled={loading||busy!==null} onClick={()=>void load(next)}>{loading?'Loading...':'Load more'}</button>}
      </div>
    </dialog>}
  </>;
}
