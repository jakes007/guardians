'use client';

import {ViewTransition,useEffect,useLayoutEffect,useRef,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {prepareLandingTypography} from './home/landing-typography';

export function PageTransition({children}:{children:ReactNode}){
  const pathname=usePathname(),previous=useRef(pathname),historyNavigation=useRef(false);
  const surface=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    void prepareLandingTypography();
    const back=()=>{historyNavigation.current=location.pathname!==previous.current};
    window.addEventListener('popstate',back);
    return ()=>window.removeEventListener('popstate',back);
  },[]);
  useLayoutEffect(()=>{
    const changed=previous.current!==pathname,wasHistory=historyNavigation.current;
    previous.current=pathname;historyNavigation.current=false;
    if(!changed||!surface.current||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    // Next skips native view transitions for browser history restoration. Older
    // browsers get an unobtrusive incoming fade, never a faded outgoing page.
    const supported=typeof document.startViewTransition==='function'&&CSS.supports('view-transition-class: guardians-route');
    if(!supported||wasHistory){
      const animation=surface.current.animate([{opacity:.82},{opacity:1}],{duration:220,easing:'ease-out'});
      return ()=>animation.cancel();
    }
  },[pathname]);
  return <ViewTransition name="guardians-page" default="none" update={{'guardians-route':'guardians-route',default:'none'}}>
    <div ref={surface} className="guardians-route-surface">{children}</div>
  </ViewTransition>;
}
