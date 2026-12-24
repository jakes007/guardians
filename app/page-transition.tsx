'use client';

import {useEffect,useLayoutEffect,useRef,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {prepareLandingTypography} from './home/landing-typography';
import {beginRouteHandoff,rememberDocumentHandoff,routeCoverDelayMs,routeHandoffEvent,routeHandoffStorage,type RouteHandoff} from './route-handoff';

const routePending='[data-route-loading],.landing-font-gate[data-typography=pending]';
export function PageTransition({children}:{children:ReactNode}){
  const pathname=usePathname(),current=useRef(pathname);
  const surface=useRef<HTMLDivElement>(null),cover=useRef<HTMLDivElement>(null);
  const active=useRef<RouteHandoff|null>(null),check=useRef<()=>void>(()=>{});
  useLayoutEffect(()=>{current.current=pathname;check.current()},[pathname]);
  useLayoutEffect(()=>{
    const html=document.documentElement,node=cover.current!,root=surface.current!;
    let frame=0,deadline=0,delay=0,animation:Animation|undefined,revision=0;
    function clear(){
      revision++;cancelAnimationFrame(frame);clearTimeout(deadline);clearTimeout(delay);
      active.current=null;
      // Remove the overlay before cancelling the opacity animation. No native
      // dialog close/focus restoration, no extra opaque frame at the end.
      delete html.dataset.routeHandoff;delete html.dataset.routeDocument;
      animation?.cancel();animation=undefined;
    }
    function showCover(){
      const pending=active.current;
      if(!pending||html.dataset.routeHandoff==='pending'||html.dataset.routeHandoff==='revealing')return;
      html.dataset.routeHandoff='pending';
      if(pending.documentNavigation&&pending.from)rememberDocumentHandoff(true);
    }
    function finish(){
      if(!active.current||html.dataset.routeHandoff==='revealing')return;
      cancelAnimationFrame(frame);clearTimeout(deadline);clearTimeout(delay);
      // Cached destinations need no loader or outgoing/incoming crossfade.
      if(html.dataset.routeHandoff!=='pending'){clear();return}
      html.dataset.routeHandoff='revealing';
      if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof node.animate!=='function'){clear();return}
      const generation=revision;
      animation=node.animate([{opacity:1},{opacity:0}],{duration:260,easing:'cubic-bezier(.2,.65,.3,1)',fill:'forwards'});
      void animation.finished.then(()=>{if(generation===revision)clear()},()=>{});
    }
    function inspect(){
      const pending=active.current;
      if(!pending||html.dataset.routeHandoff==='revealing')return;
      // A route-level skeleton must remain behind the opaque cover; normal
      // data-loading modals inside the destination keep their existing UI.
      if(root.querySelector(routePending)){showCover();return}
      if(current.current===pending.from)return;
      clearTimeout(delay);
      // Let the incoming layout, fonts and scroll position settle behind the
      // cover for two frames. For cached routes the cover was never shown.
      if(frame)return;
      frame=requestAnimationFrame(()=>{frame=requestAnimationFrame(()=>{
        frame=0;
        if(active.current!==pending)return;
        if(root.querySelector(routePending)){showCover();return}
        finish();
      })});
    }
    function start(detail:RouteHandoff){
      revision++;cancelAnimationFrame(frame);frame=0;clearTimeout(deadline);clearTimeout(delay);
      animation?.cancel();animation=undefined;
      active.current=detail;
      const restored=html.dataset.routeDocument==='true';
      html.dataset.routeHandoff='waiting';
      // Native dialogs need an opaque shield immediately. For other paths,
      // give Next's existing cached/prefetched route a chance to commit first.
      if(detail.fromModal||restored)showCover();
      else delay=window.setTimeout(showCover,routeCoverDelayMs);
      deadline=window.setTimeout(finish,15000);
      inspect();
    }
    function requested(event:Event){start((event as CustomEvent<RouteHandoff>).detail)}
    function plainAnchor(event:MouseEvent){
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const anchor=(event.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null;
      if(!anchor||anchor.download||anchor.target&&anchor.target!=='_self')return;
      beginRouteHandoff(anchor.href,true);
    }
    function back(){if(location.pathname!==current.current)beginRouteHandoff(location.href,false,current.current)}
    function restored(event:PageTransitionEvent){if(event.persisted){clear();try{sessionStorage.removeItem(routeHandoffStorage)}catch{}}}
    window.addEventListener(routeHandoffEvent,requested);document.addEventListener('click',plainAnchor);
    window.addEventListener('popstate',back);window.addEventListener('pageshow',restored);
    const observer=new MutationObserver(inspect);
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-route-loading','data-typography']});
    check.current=inspect;
    if(html.dataset.routeDocument==='true')start({from:'',to:current.current,documentNavigation:true,fromModal:false});
    return ()=>{observer.disconnect();window.removeEventListener(routeHandoffEvent,requested);document.removeEventListener('click',plainAnchor);window.removeEventListener('popstate',back);window.removeEventListener('pageshow',restored);clear();check.current=()=>{}};
  },[]);
  useEffect(()=>{void prepareLandingTypography()},[]);
  return <>
    <div ref={surface} className="guardians-route-surface">{children}</div>
    <div ref={cover} className="guardians-route-handoff" role="status" aria-live="polite" aria-label="Loading page">
      <div className="route-handoff-status"><span className="route-handoff-track" aria-hidden="true"/><span className="route-handoff-copy">Loading</span></div>
    </div>
  </>;
}
