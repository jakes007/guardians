'use client';
import {useEffect,useState} from 'react';
import {ArrowRight,Maximize,Minimize,Monitor,Trophy} from 'lucide-react';
import {acceptsDisplayMessage,displayMessage,isDisplaySnapshot,validChannel,type ScoreDisplaySnapshot} from './protocol';
import './score-display.css';

export default function ExternalScoreDisplay(){
  const [snapshot,setSnapshot]=useState<ScoreDisplaySnapshot|null>(null),[connection,setConnection]=useState<'waiting'|'connected'|'lost'|'ended'>('waiting');
  const [full,setFull]=useState(false),[fullError,setFullError]=useState(false);
  useEffect(()=>{
    const channel=location.hash.slice(1),peer=window.opener as Window|null,origin=location.origin;
    if(!validChannel(channel)||!peer||peer.closed){setConnection('ended');return}
    let last=Date.now(),ended=false;
    function receive(e:MessageEvent){
      if(acceptsDisplayMessage(e,peer,origin,channel,'ended')){ended=true;setConnection('ended');return}
      if(acceptsDisplayMessage(e,peer,origin,channel,'snapshot')&&isDisplaySnapshot(e.data.snapshot)){
        last=Date.now();ended=false;setSnapshot(e.data.snapshot);setConnection('connected');
      }
    }
    function request(){
      if(peer?.closed){setConnection('ended');return}
      if(ended)return;
      if(last&&Date.now()-last>25000)setConnection('lost');
      peer?.postMessage(displayMessage(channel,'request'),origin);
    }
    window.addEventListener('message',receive);document.addEventListener('visibilitychange',request);
    request();const timer=setInterval(request,5000);
    return ()=>{clearInterval(timer);window.removeEventListener('message',receive);document.removeEventListener('visibilitychange',request)};
  },[]);
  useEffect(()=>{
    const changed=()=>setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange',changed);return ()=>document.removeEventListener('fullscreenchange',changed);
  },[]);
  async function toggleFull(){
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();setFullError(false)}catch{setFullError(true)}
  }
  const disconnected=connection==='lost'||connection==='ended';
  return <main className="external-display" data-kind={snapshot?.kind} data-disconnected={disconnected||undefined}>
    <header className="external-header">
      <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/>
      <div className="external-heading"><h1>{snapshot?.title??'Score display'}</h1>{snapshot?.kind==='match'&&<span>{snapshot.format}</span>}</div>
      <div className="external-status"><span role="status" data-connected={connection==='connected'}>{connection==='connected'?snapshot?.status:connection==='lost'?'Scorer disconnected':connection==='ended'?'Scorer closed':'Waiting for scorer'}</span>
      <button type="button" onClick={toggleFull} title={full?'Exit full screen':'Full screen'} aria-label={full?'Exit full screen':'Full screen'}>{full?<Minimize/>:<Maximize/>}<span>{full?'Exit full screen':'Full screen'}</span></button></div>
    </header>
    {fullError&&<p className="external-notice" role="status">Use your browser’s full-screen shortcut (F11 on Windows).</p>}
    {disconnected&&<p className="external-notice" role="status">{connection==='ended'?'Open a new display from the scorer to reconnect.':'Waiting to reconnect — scores may be out of date.'}</p>}
    {!snapshot?<section className="external-wait"><Monitor/><h2>{connection==='ended'?'Display not connected':'Connecting to scorer'}</h2><p>Open the display from the match or practice scorer. Move this window onto the second screen, then select Full screen.</p></section>:snapshot.kind==='match'?<section className="external-match">
      <div className="external-legs"><span>Legs</span><strong>{snapshot.sides[0].legs}<i/> {snapshot.sides[1].legs}</strong></div>
      <div className="external-pair">{snapshot.sides.map((side,i)=><article key={i} className="external-card" data-state={side.state}>
        <div className="external-knight" data-side={i}/>
        <div className="external-identity"><h2>{side.member??side.name}</h2>{side.member&&<><p>{side.partner}</p><small>{side.name}</small></>}</div>
        <strong className="external-number" data-long={side.left>=1000||undefined} aria-label={side.name+' remaining '+side.left}>{side.left}</strong>
        <div className="external-indicator">{side.state==='throw'?<><ArrowRight/> To throw</>:side.state==='winner'||side.state==='leg'?<><Trophy/> {side.state==='winner'?'Winner':'Leg winner'}</>:<span>&nbsp;</span>}</div>
        <div className="external-metrics"><div><span>Average</span><b>{side.average}</b></div><div><span>Last visit</span><b>{side.last||'—'}</b></div><div><span>Checkout</span><b>{side.checkout.join(' · ')||'—'}</b></div></div>
      </article>)}</div>
    </section>:<section className="external-practice">
      <article className="external-practice-hero"><img src="/guardians/guardian-folded.webp" alt=""/><div><h2>Target {snapshot.target} <small> | Attempt {snapshot.attempt}</small></h2><strong className="external-number">{snapshot.left}</strong><p>{snapshot.checkout.join(' · ')||'Double out'}</p></div></article>
      <div className="external-practice-footer"><strong>{snapshot.player} | {snapshot.darts} darts left</strong><div className="external-visits">{snapshot.visits.map((v,i)=><div key={i}><span>Visit {i+1}</span><b>{v??'—'}</b></div>)}</div><strong>Closed visits = {snapshot.closed}</strong></div>
    </section>}
  </main>
}
