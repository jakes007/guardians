'use client';
import {useEffect,type ReactNode} from 'react';
import {prepareLandingTypography} from './home/landing-typography';

// Navigation is atomic at the App Router boundary. Keep an already displayed
// page stable until the destination (or its own structured fallback) commits.
// No global cover or artificial minimum duration, including document navigation.
export function PageTransition({children}:{children:ReactNode}){
  useEffect(()=>{void prepareLandingTypography()},[]);
  return <div className="guardians-route-surface">{children}</div>;
}