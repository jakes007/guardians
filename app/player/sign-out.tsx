'use client';
import {useState} from 'react';
import {logoutMember} from '../admin/actions';

export function MemberSignOut({onSignOut}:{onSignOut?:()=>void}){
  const [pending,setPending]=useState(false);
  return <form action={logoutMember} onSubmit={()=>{onSignOut?.();setPending(true)}} >
    <button disabled={pending}>{pending?'Signing out…':'Sign out'}</button>
  </form>;
}
