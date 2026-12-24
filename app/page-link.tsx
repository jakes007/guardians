'use client';

import Link from 'next/link';
import type {ComponentProps} from 'react';
import {usePathname} from 'next/navigation';

// Preserve prefetch, modifier keys, scroll and history semantics.
export default function PageLink(props:ComponentProps<typeof Link>){
  const pathname=usePathname();
  const destination=typeof props.href==='string'?props.href.split(/[?#]/,1)[0]:props.href.pathname??'';
  const changesPage=destination.startsWith('/')&&!destination.startsWith('//')&&destination!==pathname;
  return <Link {...props} transitionTypes={props.transitionTypes??(changesPage?['guardians-route']:[])}/>;
}
