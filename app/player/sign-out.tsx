'use client';
import {useState} from 'react';
import {logout} from '../admin/actions';

export function MemberSignOut(){
  const [pending,setPending]=useState(false);
  return <form action={logout} onSubmit={()=>setPending(true)} >
    <button disabled={pending}>{pending?'Signing out…':'Sign out'}</button>
  </form>;
}
