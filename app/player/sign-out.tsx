'use client';
import {useState} from 'react';
import {LogOut} from 'lucide-react';
import {logoutMember} from '../admin/actions';

export function MemberSignOut({onSignOut}:{onSignOut?:()=>void}){
  const [pending,setPending]=useState(false);
  return <form action={logoutMember} onSubmit={()=>{onSignOut?.();setPending(true)}} >
    <button className="member-sign-out" aria-label={pending?'Signing out':'Sign out'} disabled={pending}><LogOut aria-hidden="true"/><span>{pending?'Signing out…':'Sign out'}</span></button>
  </form>;
}
