'use client';
import {useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';
import {LogIn,X} from 'lucide-react';
import {acceptLoginNotices,loginNoticeEvent,loginNoticeKey,loginNoticeWindowMs,type PlayerLoginNotice} from '@/lib/player-login-notice';
import './login-toasts.css';

export function AdminLoginToasts(){
  const path=usePathname(),since=useRef(Date.now()),seen=useRef(new Map<string,number>());
  const [queue,setQueue]=useState<PlayerLoginNotice[]>([]);
  const active=queue[0];
  // Keep this listener in the persistent admin layout. Navigating between
  // fixtures, players or finance never replays a previously displayed login.
  useEffect(()=>{
    function receive(event:Event){
      if(document.hidden)return;
      const fresh=acceptLoginNotices((event as CustomEvent).detail,since.current,seen.current);
      if(fresh.length)setQueue(current=>[...current,...fresh]);
    }
    window.addEventListener(loginNoticeEvent,receive);
    return()=>window.removeEventListener(loginNoticeEvent,receive);
  },[]);
  useEffect(()=>{
    let feed:EventSource|undefined;
    function disconnect(){feed?.close();feed=undefined}
    function connect(){
      disconnect();
      if(document.hidden||path==='/admin/players')return;
      const cutoff=Math.max(since.current,Date.now()-loginNoticeWindowMs);
      const source=new EventSource('/api/player-logins?since='+cutoff);
      feed=source;
      source.onmessage=event=>{
        if(feed!==source||document.hidden)return;
        try{window.dispatchEvent(new CustomEvent(loginNoticeEvent,{detail:JSON.parse(event.data)}))}catch{/* ignore malformed data */}
      };
    }
    connect();
    document.addEventListener('visibilitychange',connect);
    window.addEventListener('online',connect);
    return()=>{disconnect();document.removeEventListener('visibilitychange',connect);window.removeEventListener('online',connect)};
  },[path]);
  useEffect(()=>{
    if(!active)return;
    const key=loginNoticeKey(active);
    const timer=window.setTimeout(()=>setQueue(rows=>rows[0]&&loginNoticeKey(rows[0])===key?rows.slice(1):rows),5000);
    return()=>window.clearTimeout(timer);
  },[active]);
  if(!active)return null;
  return <div className="admin-login-toast-region" role="status" aria-live="polite" aria-atomic="true">
    <div className="admin-login-toast" key={loginNoticeKey(active)}>
      <div className="admin-login-icon"><LogIn aria-hidden="true"/></div>
      <div className="admin-login-copy"><strong>{active.name}</strong><span>Just signed in</span></div>
      <button type="button" aria-label="Dismiss login notification" onClick={()=>setQueue(rows=>rows.slice(1))}><X aria-hidden="true"/></button>
      <i className="admin-login-progress" aria-hidden="true"/>
    </div>
  </div>;
}
