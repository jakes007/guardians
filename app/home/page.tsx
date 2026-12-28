'use client';
import {LiveReadGate,samplePresenceChange} from '@/app/live-read-gate';

import {ExitPrompt} from './exit';
import Image from 'next/image';
import Link from '@/app/page-link';
import { useRouter } from 'next/navigation';
import {beginRouteHandoff} from '../route-handoff';
import { useEffect, useRef, useState } from 'react';
import styles from './landing.module.css';
import { prepareLandingTypography, settleLandingTypography, landingTypographyHandoff } from './landing-typography';

const destinations = ['Home', 'Practice', 'The Club', 'Contact'] as const;
const shortcuts = ['Events', 'Results', 'Rankings'] as const;
const signInPath = '/auth?mode=signin';

const shortcutPaths = {
  Events: 'M9 3v6m14-6v6M3 13h26M9 18h2m4 0h2m4 0h2M9 23h2m4 0h2',
  Results: 'M10 5H6a2 2 0 0 0-2 2v20a2 2 0 0 0 2 2h20a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4m-12 0a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v2a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2Zm-1 10 1.6 1.6 3-3.6m4.4 2h5M9 22l1.6 1.6 3-3.6m4.4 2h5',
  Rankings: 'M8 4h16v7c0 6-3.5 10-8 10s-8-4-8-10ZM8 7H2.5c0 6 2 9 6.5 9m15-9h5.5c0 6-2 9-6.5 9m-7 5v5m-6 3h12m-9 0 1-3h4l1 3',
};

export default function PublicLanding() {
  const router = useRouter();
  const [typography,setTypography]=useState<'pending'|'ready'|'fallback'>(()=>landingTypographyHandoff()??'pending');
  const coldTypography=useRef(typography==='pending');
  useEffect(()=>{
    if(typography!=='pending')return;
    let active=true;
    void settleLandingTypography(prepareLandingTypography()).then(state=>{if(active)setTypography(state)});
    return ()=>{active=false};
  },[typography]);
  const [onAir,setOnAir]=useState(false);
  useEffect(()=>{
    const controller=new AbortController();
    let pending=false;
    const gate=new LiveReadGate(samplePresenceChange);
    async function poll(){
      if(document.hidden||pending)return;
      pending=true;
      try{
        const ticket=await gate.check(24000);if(!ticket||controller.signal.aborted)return;
        const res=await fetch('/api/events?live=1',{signal:AbortSignal.any([controller.signal,AbortSignal.timeout(9000)])});
        if(!res.ok)throw Error();setOnAir(await res.json()===true);gate.success(ticket);
      }catch{gate.failure();if(!controller.signal.aborted)setOnAir(false)}
      finally{pending=false}
    }
    void poll();
    const timer=setInterval(poll,12000);
    document.addEventListener('visibilitychange',poll);
    return ()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',poll)};
  },[]);
  const [dashboard,setDashboard]=useState<string|null>(null);
  useEffect(()=>{
    let pending=false,active=true;
    const check=async()=>{
      if(document.hidden||pending)return;
      pending=true;
      try{
        const {role}=await (await fetch('/api/session',{cache:'no-store',signal:AbortSignal.timeout(10000)})).json();
        if(active)setDashboard(role==='admin'?'/admin':role==='player'?'/player':'');
      }catch{if(active)setDashboard('')}finally{pending=false}
    };
    void check();
    document.addEventListener('visibilitychange',check);
    window.addEventListener('pageshow',check);
    const ended=()=>setDashboard(old=>old==='/player'?'':old);
    window.addEventListener('guardians-member-ended',ended);
    return ()=>{active=false;document.removeEventListener('visibilitychange',check);window.removeEventListener('pageshow',check);window.removeEventListener('guardians-member-ended',ended)};
  },[]);
  const art=useRef<HTMLDivElement>(null);
  const [flanks,reveal]=useState(false);
  useEffect(()=>{
    const pictures=art.current!.querySelectorAll('img');
    let active=true,timer:number,frame=0,observer:MutationObserver|undefined;
    const ready=(img:HTMLImageElement)=>img.decode().catch(()=>{});
    const desktop=window.matchMedia('(min-width: 721px) and (orientation: landscape) and (pointer: fine)').matches;
    // On desktop, the cached centre artwork can decode while the typography gate
    // still hides the page. Start the reveal from the visible landing instead.
    const presented=desktop?new Promise<void>(resolve=>{
      const page=art.current?.closest('main');
      function check(){
        if(page?.dataset.typography==='pending')return;
        observer?.disconnect();
        if(active)frame=window.requestAnimationFrame(()=>{
          if(active)frame=window.requestAnimationFrame(()=>resolve());
        });
      }
      if(page?.dataset.typography==='pending'){
        observer=new MutationObserver(check);
        observer.observe(page,{attributes:true,attributeFilter:['data-typography']});
      }
      check();
    }):Promise.resolve();
    const delay=(desktop?Promise.all([presented,ready(pictures[2])]):ready(pictures[2])).then(()=>new Promise<void>(resolve=>{
      if(active)timer=window.setTimeout(resolve,950);
    }));
    Promise.all([delay,ready(pictures[0]),ready(pictures[1])]).then(()=>{if(active)reveal(true)});
    return ()=>{active=false;observer?.disconnect();window.cancelAnimationFrame(frame);window.clearTimeout(timer)};
  },[]);
  const [menuOpen, setMenuOpen] = useState(false);

  const menuButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get('google') !== 'success') return;

    url.searchParams.delete('google');
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
  }, []);

  function openAuth(path: string) {
    beginRouteHandoff(path);router.push(path);
  }

  return (
    <main className={styles.page+' landing-font-gate'} data-typography={typography} data-cold-typography={coldTypography.current}>
      <noscript><style>{'.landing-font-gate[data-typography=pending]{visibility:visible!important}'}</style></noscript>
      <ExitPrompt signedIn={!!dashboard} onExit={()=>setDashboard('')}/>
      <div className={styles.smoke} aria-hidden="true" />
      <div ref={art} data-visible={flanks} className={styles.art} aria-hidden="true">
        <picture className={styles.leftKnight}>
          <source media="(min-width: 721px) and (orientation: landscape)" srcSet="/guardians/guardian-slotted-full.webp" />
          <Image src="/guardians/guardian-slotted.webp" alt="" width={1024} height={1536} loading="eager" fetchPriority="low" unoptimized />
        </picture>
        <picture className={styles.rightKnight}>
          <source media="(min-width: 721px) and (orientation: landscape)" srcSet="/guardians/guardian-plumed-full.webp" />
          <Image src="/guardians/guardian-plumed.webp" alt="" width={1024} height={1536} loading="eager" fetchPriority="low" unoptimized />
        </picture>
        <Image className={styles.centreKnight} src="/guardians/guardian-folded.webp" alt="" width={1024} height={1536} preload unoptimized />
      </div>
      <header className={styles.header} onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false);
      }} onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          setMenuOpen(false);
          menuButton.current?.focus();
        }
      }}>
        <Image className={styles.logo} src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club" width={829} height={322} preload unoptimized />
        <button ref={menuButton} type="button" className={styles.menu} aria-label="Menu" aria-controls="public-navigation" aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={menuOpen ? 'm5 5 14 14M19 5 5 19' : 'M2 6h20M2 12h20M2 18h20'} /></svg>
        </button>
        <nav id="public-navigation" aria-label="Main navigation" className={styles.nav} data-open={menuOpen}>
          {destinations.map((label) => (
            <button key={label} type="button" disabled={label==='The Club'} onClick={label==='Practice'||label==='Contact'?()=>{setMenuOpen(false);void openAuth('/'+label.toLowerCase())}:undefined} aria-current={label === 'Home' ? 'page' : undefined}>{label}{label==='The Club'&&<small>Coming soon</small>}</button>
          ))}
        </nav>
        {dashboard===null?<button disabled aria-busy="true" aria-label="Checking account" className={styles.login}>
          <span className={styles.skeletonIcon}/><span className={styles.skeletonText}/>
        </button>:<Link href={dashboard||signInPath} prefetch={false} className={styles.login} onNavigate={(event) => {
          event.preventDefault();
          void openAuth(dashboard||signInPath);
        }}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="7.5" r="4" /><path d="M4.5 21a7.5 7.5 0 0 1 15 0" /></svg>{dashboard?'Dashboard':'Sign in'}
        </Link>}
      </header>

      <section className={styles.hero}>
        <h1>Guardians <span>Dart Club</span></h1>
        <div className={styles.actions}>
          {dashboard===null?<button disabled aria-busy="true" aria-label="Checking account" className={styles.create+" orange-action"}>
            <span className={styles.skeletonText}/><span className={styles.skeletonIcon}/>
          </button>:<Link href={dashboard||signInPath} prefetch={false} className={styles.create+" orange-action"} onNavigate={(event) => {
            event.preventDefault();
            void openAuth(dashboard||signInPath);
          }}>{dashboard?'Dashboard':'Sign in'}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7" /></svg></Link>}
          <Link href="/watch" data-live={onAir} className={styles.watch} onNavigate={(event)=>{
            event.preventDefault();
            void openAuth('/watch');
          }}><svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5" /><path className={styles.play} d="M13 10.4 22 16 13 21.6Z" /></svg>Watch Live</Link>
        </div>
      </section>

      <nav className={styles.shortcuts} aria-label="Club shortcuts">
        {shortcuts.map((label) => (
          <button key={label} type="button" onClick={()=>void openAuth(label==='Events'?'/board':'/'+label.toLowerCase())}>
            <svg className={styles.shortcutIcon} viewBox="0 0 32 32" aria-hidden="true">
              {label === 'Events' && <rect x="3" y="6" width="26" height="23" rx="4" />}
              <path d={shortcutPaths[label]} />
            </svg>
            {label}
            <svg className={styles.shortcutArrow} viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13" /></svg>
          </button>
        ))}
      </nav>
    </main>
  );
}
