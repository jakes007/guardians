'use client';
import {useEffect} from 'react';
import {usePathname} from 'next/navigation';
import {memberActivityMarker,memberIdleMs,memberTouchMs} from '@/lib/member-session-policy';
import {navigateDocument} from './route-handoff';

const key='guardians-member-activity';
type Clock={marker:string;at:number;sent:number};
const marker=()=>document.cookie.split('; ').find(s=>s.startsWith(memberActivityMarker+'='))?.split('=')[1];
export function MemberActivity(){
  const path=usePathname();
  useEffect(()=>{
    const current=marker();
    if(!current||path.startsWith('/admin')||path==='/score-display')return;
    const id:string=current;
    let disposed=false,stopped=false,pending=false,idleTimer=0,touchTimer=0;
    let clock:Clock={marker:id,at:Date.now(),sent:Date.now()};
    function load(){
      try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v?.marker===id&&Number.isFinite(v.at)&&Number.isFinite(v.sent))clock={marker:id,at:Math.max(clock.at,v.at),sent:Math.max(clock.sent,v.sent)}}catch{}
    }
    // Restore the true clock before measuring activity, including after reload.
    try{const v=JSON.parse(localStorage.getItem(key)||'null');if(v?.marker===id&&Number.isFinite(v.at)&&Number.isFinite(v.sent))clock=v}catch{}
    function save(){try{localStorage.setItem(key,JSON.stringify(clock))}catch{}}
    function end(){
      stopped=true;window.clearTimeout(idleTimer);window.clearTimeout(touchTimer);
      if(disposed||marker()&&marker()!==id)return;
      try{localStorage.removeItem(key)}catch{}
      window.dispatchEvent(new Event('guardians-member-ended'));
      if(location.pathname.startsWith('/player'))navigateDocument('/auth?error=session-ended',true);
    }
    function schedule(){
      window.clearTimeout(idleTimer);
      if(stopped||disposed)return;
      idleTimer=window.setTimeout(expire,Math.max(0,clock.at+memberIdleMs-Date.now()));
    }
    async function expire(){
      if(disposed||stopped||marker()!==id)return;
      load();if(clock.at+memberIdleMs>Date.now()){schedule();return}
      try{
        const res=await fetch('/api/player-activity',{method:'DELETE',cache:'no-store',signal:AbortSignal.timeout(10000)});
        if(disposed||stopped)return;
        if(res.status===204||res.status===401)end();
        else if(res.status===409){
          const {idleExpiresAt}=await res.json();
          if(Number.isFinite(idleExpiresAt)){clock.at=Math.max(clock.at,idleExpiresAt-memberIdleMs);save()}
          idleTimer=window.setTimeout(expire,Math.max(1000,Number(idleExpiresAt)-Date.now()+100));
        }else idleTimer=window.setTimeout(expire,60000);
      }catch{if(!disposed)idleTimer=window.setTimeout(expire,60000)}
    }
    async function touch(){
      window.clearTimeout(touchTimer);
      if(disposed||stopped||pending||document.hidden||marker()!==id)return;
      load();const now=Date.now(),ageMs=now-clock.at;
      if(ageMs>memberTouchMs+5000||ageMs<0)return;
      if(now-clock.sent<memberTouchMs){touchTimer=window.setTimeout(touch,memberTouchMs-(now-clock.sent)+50);return}
      clock.sent=now;save();pending=true;
      try{
        const res=await fetch('/api/player-activity',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({ageMs}),signal:AbortSignal.timeout(10000)});
        if(res.status===401&&!disposed)end();
      }catch{}finally{pending=false}
    }
    function activity(){
      if(disposed||stopped||document.hidden||marker()!==id)return;
      load();const now=Date.now();
      if(clock.at+memberIdleMs<=now){void expire();return}
      if(now-clock.at>=1000){clock.at=now;save();schedule()}
      if(!pending)void touch();
    }
    function sync(){if(!marker()){end();return}load();schedule()}
    function visibility(){if(!document.hidden)sync();else window.clearTimeout(touchTimer)}
    save();schedule();if(clock.at>clock.sent&&!document.hidden)void touch();
    const events=['pointerdown','keydown','touchstart','scroll'] as const;
    events.forEach(e=>window.addEventListener(e,activity,{passive:true,capture:true}));
    window.addEventListener('storage',sync);document.addEventListener('visibilitychange',visibility);
    return()=>{disposed=true;window.clearTimeout(idleTimer);window.clearTimeout(touchTimer);events.forEach(e=>window.removeEventListener(e,activity,true));window.removeEventListener('storage',sync);document.removeEventListener('visibilitychange',visibility)};
  },[path]);
  return null;
}
