'use client';
import {useState} from 'react';
import {LogOut} from 'lucide-react';
import {logout} from './actions';

export default function SignOutForm({iconOnly=false}:{iconOnly?:boolean}){
  const [pending,setPending]=useState(false);
  return <form action={logout} className={iconOnly?'header-logout':undefined} onSubmit={()=>{delete document.documentElement.dataset.adminShell;delete document.documentElement.dataset.adminOverview;try{sessionStorage.removeItem('guardians.adminShell')}catch{}setPending(true)}}><button aria-label={pending?'Signing out':'Sign out'} title="Sign out" disabled={pending} aria-busy={pending}><LogOut aria-hidden="true"/>{!iconOnly&&<span>{pending?'Signing out.':'Sign out'}</span>}</button></form>
}
