'use client';
import {useEffect,useRef,useState} from 'react';
import {Monitor} from 'lucide-react';
import {canUseScorerDesktopTools} from '../scorer-keyboard';
import {acceptsDisplayMessage,displayMessage,displayRoute,type ScoreDisplaySnapshot} from './protocol';
import './display-launch.css';

type Session={peer:Window|null;channel:string;latest:ScoreDisplaySnapshot;retire?:number};
// In-memory only: the same completed-review component can take over without
// changing existing scorer or review component keys.
const sessions=new Map<string,Session>();
function publish(session:Session,type:'snapshot'|'ended'){
  if(session.peer&&!session.peer.closed&&session.channel)session.peer.postMessage(displayMessage(session.channel,type,type==='snapshot'?session.latest:undefined),window.location.origin);
}
export function OpenScoreDisplay({snapshot,scope,enabled}:{snapshot:ScoreDisplaySnapshot;scope:string;enabled:boolean}){
  const session=useRef<Session|null>(null);
  const [blocked,setBlocked]=useState(false);
  const serialized=JSON.stringify(snapshot);
  useEffect(()=>{
    const current:Session=sessions.get(scope)??{peer:null,channel:'',latest:JSON.parse(serialized)};
    sessions.set(scope,current);session.current=current;
    if(current.retire!==undefined){window.clearTimeout(current.retire);current.retire=undefined}
    function receive(e:MessageEvent){
      if(acceptsDisplayMessage(e,current.peer,window.location.origin,current.channel,'request'))publish(current,'snapshot');
    }
    function end(){publish(current,'ended')}
    function resume(){publish(current,'snapshot')}
    window.addEventListener('message',receive);
    window.addEventListener('pagehide',end);
    window.addEventListener('pageshow',resume);
    return ()=>{
      window.removeEventListener('message',receive);window.removeEventListener('pagehide',end);window.removeEventListener('pageshow',resume);
      current.retire=window.setTimeout(()=>{end();if(sessions.get(scope)===current)sessions.delete(scope)},250);
      session.current=null;
    };
  },[scope]);
  useEffect(()=>{
    if(!session.current)return;
    session.current.latest=JSON.parse(serialized);publish(session.current,'snapshot');
  },[serialized,scope]);
  useEffect(()=>{
    if(!blocked)return;
    const timer=window.setTimeout(()=>setBlocked(false),6500);return ()=>clearTimeout(timer);
  },[blocked]);
  function open(){
    if(!enabled||!canUseScorerDesktopTools())return;
    const current=session.current;
    if(!current)return;
    if(current.peer&&!current.peer.closed){current.peer.focus();return}
    current.channel=crypto.randomUUID();
    current.peer=window.open(displayRoute+'#'+current.channel,'_blank','popup,width=1280,height=720');
    setBlocked(!current.peer);
  }
  if(!enabled)return null;
  return <><button type="button" className="open-score-display scorer-desktop-option" aria-label="Open external score display" title="Open external score display" onClick={open}><Monitor aria-hidden="true"/></button>{blocked&&<span className="display-popup-notice" role="alert">Allow pop-ups for Guardians, then select the display icon again.</span>}</>;
}
