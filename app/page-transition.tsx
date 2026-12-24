'use client';

import {useEffect,useLayoutEffect,useRef,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {prepareLandingTypography} from './home/landing-typography';
import {beginRouteHandoff,routeHandoffEvent,routeHandoffStorage,type RouteHandoff} from './route-handoff';

const routePending='[data-route-loading],.landing-font-gate[data-typography=pending]';
export function PageTransition({children}:{children:ReactNode}){
  const pathname=usePathname(),current=useRef(pathname);
  const surface=useRef<HTMLDivElement>(null),cover=useRef<HTMLDialogElement>(null);
  const active=useRef<RouteHandoff|null>(null),check=useRef<()=>void>(()=>{});
  useLayoutEffect(()=>{current.current=pathname;check.current()},[pathname]);
  useLayoutEffect(()=>{
    const html=document.documentElement,node=cover.current!,root=surface.current!;
    let frames=0,timer=0,animation:Animation|undefined;
    let revision=0;
    function clear(){
      revision++;cancelAnimationFrame(frames);clearTimeout(timer);animation?.cancel();animation=undefined;
      active.current=null;node.close();delete html.dataset.routeHandoff;delete html.dataset.routeDocument;
    }
    function finish(){
      if(!active.current||html.dataset.routeHandoff==='revealing')return;
      cancelAnimationFrame(frames);clearTimeout(timer);
      html.dataset.routeHandoff='revealing';
      if(matchMedia('(prefers-reduced-motion: reduce)').matches||typeof node.animate!=='function'){clear();return}
      const generation=revision;
      animation=node.animate([{opacity:1},{opacity:0}],{duration:220,easing:'ease-out',fill:'forwards'});
      void animation.finished.then(()=>{if(generation===revision)clear()},()=>{});
    }
    function inspect(){
      const pending=active.current;
      if(!pending||html.dataset.routeHandoff!=='pending')return;
      // Never reveal an old route or an intermediate route loading boundary.
      if(current.current===pending.from)return;
      if(root.querySelector(routePending))return;
      cancelAnimationFrame(frames);
      frames=requestAnimationFrame(()=>{frames=requestAnimationFrame(()=>{
        if(active.current===pending&&html.dataset.routeHandoff==='pending'&&!root.querySelector(routePending))finish();
      })});
    }
    function start(detail:RouteHandoff){
      revision++;cancelAnimationFrame(frames);clearTimeout(timer);animation?.cancel();animation=undefined;
      active.current=detail;html.dataset.routeHandoff='pending';
      if(!node.open)node.showModal();
      // Recover from a stalled or cancelled navigation instead of blocking the app forever.
      timer=window.setTimeout(finish,15000);
      inspect();
    }
    function requested(event:Event){start((event as CustomEvent<RouteHandoff>).detail)}
    function plainAnchor(event:MouseEvent){
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
      const anchor=(event.target as Element|null)?.closest?.('a[href]') as HTMLAnchorElement|null;
      if(!anchor||anchor.download||anchor.target&&anchor.target!=='_self')return;
      beginRouteHandoff(anchor.href,true);
    }
    function back(){
      if(location.pathname!==current.current)beginRouteHandoff(location.href,false,current.current);
    }
    function restored(event:PageTransitionEvent){if(event.persisted){clear();try{sessionStorage.removeItem(routeHandoffStorage)}catch{}}}
    window.addEventListener(routeHandoffEvent,requested);document.addEventListener('click',plainAnchor);
    window.addEventListener('popstate',back);window.addEventListener('pageshow',restored);
    const observer=new MutationObserver(inspect);
    observer.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-route-loading','data-typography']});
    check.current=inspect;
    if(html.dataset.routeDocument==='true')start({from:'',to:current.current,documentNavigation:true});
    return ()=>{observer.disconnect();window.removeEventListener(routeHandoffEvent,requested);document.removeEventListener('click',plainAnchor);window.removeEventListener('popstate',back);window.removeEventListener('pageshow',restored);clear();check.current=()=>{}};
  },[]);
  useEffect(()=>{void prepareLandingTypography()},[]);
  return <>
    <div ref={surface} className="guardians-route-surface">{children}</div>
    <dialog ref={cover} className="guardians-route-handoff" aria-label="Loading page" onCancel={event=>event.preventDefault()}>
      <div className="route-handoff-status" role="status" aria-live="polite"><span className="route-handoff-track" aria-hidden="true"/><span className="route-handoff-copy">Loading</span></div>
    </dialog>
  </>;
}
