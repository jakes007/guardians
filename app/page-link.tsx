'use client';

import Link from 'next/link';
import type {ComponentProps} from 'react';
import {usePathname} from 'next/navigation';
import {beginRouteHandoff} from './route-handoff';

// Preserve modifier-key/new-tab semantics and existing onNavigate cancellation.
export default function PageLink(props:ComponentProps<typeof Link>){
  const pathname=usePathname();
  const destination=typeof props.href==='string'?props.href.split(/[?#]/,1)[0]:props.href.pathname??'';
  const changesPage=destination.startsWith('/')&&!destination.startsWith('//')&&destination!==pathname;
  const expensive=destination==='/player'||destination==='/results'||destination==='/rankings'||destination==='/admin'||destination.startsWith('/admin/');
  return <Link {...props} prefetch={props.prefetch??(expensive?false:undefined)} transitionTypes={[]} onNavigate={event=>{
    let cancelled=false;
    props.onNavigate?.({preventDefault(){cancelled=true;event.preventDefault()}});
    if(!cancelled&&changesPage)beginRouteHandoff(destination);
  }}/>;
}
