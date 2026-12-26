'use client';

import {navigateDocument} from '@/app/route-handoff';
import {notificationDestination,notificationRequested} from '@/lib/notification-navigation';
import {useEffect,useState} from 'react';
import {ArrowLeft, CircleAlert, Eye, EyeOff, MailCheck} from 'lucide-react';
import {requestCode,checkCode,addPassword} from './code-actions';

export function CodeSetup({back}:{back:()=>void}){
  const [step,go]=useState<'email'|'code'|'password'|'signin'>('email');
  const [email,setEmail]=useState('');
  const [code,setCode]=useState('');
  const [error,report]=useState('');
  const [busy,setBusy]=useState(false);
  const [delay,setDelay]=useState(0);
  const [shown,show]=useState('');
  useEffect(()=>{
    if(!delay)return;
    const id=setTimeout(()=>setDelay(delay-1),1000);
    return ()=>clearTimeout(id);
  },[delay]);
  async function send(){
    if(busy||delay)return;
    if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))return report('Enter a valid email address.');
    setBusy(true);report('');
    try{
      if(await requestCode(email)){go('code');setCode('');setDelay(60)}
      else report('Unable to request a code. Try again later.');
    }catch{report('Check your connection and try again.')}
    finally{setBusy(false)}
  }
  return <>
    <h1 id="auth-title">{step==='email'?'Email me a code':step==='code'?'Enter your code':step==='signin'?'Password saved':'Set up your password'}</h1>
    {step==='signin'?<a className="primary-action" href={notificationDestination('/auth',typeof location!=='undefined'&&notificationRequested(new URLSearchParams(location.search).get('notification')))}>Sign in</a>:
    <form className="fields code-setup" method="post" noValidate onSubmit={async event=>{
      event.preventDefault();
      if(busy)return;
      if(step==='email')return send();
      const data=new FormData(event.currentTarget);
      setBusy(true);report('');
      try{
        if(step==='code'){
          if(await checkCode(email,code)){go('password');setCode('')}
          else report('Invalid or expired code. After five incorrect attempts, request another code.');
        }else{
          const password=String(data.get('password')||'');
          if(password.length<6)return report('Use at least 6 characters.');
          if(password!==data.get('confirmPassword'))return report('Passwords do not match.');
          data.set('email',email);
          const result=await addPassword(data);
          if(result==='player')return navigateDocument(notificationDestination('/player',notificationRequested(new URLSearchParams(location.search).get('notification'))),true);
          if(result==='signin')return go('signin');
          go('email');report('Setup could not finish. Request a new code or sign in.');
        }
      }catch{report('Check your connection and try again.')}
      finally{setBusy(false)}
    }}>
      {step==='email'&&<div className="field"><label htmlFor="code-email">Google account email</label>
        <input id="code-email" type="email" autoComplete="email" placeholder="Registered email" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/>
      </div>}
      {step==='code'&&<>
        <div className="auth-feedback" role="status"><MailCheck/><span>If eligible, check <b>{email}</b> for a code. It expires in 10 minutes.</span></div>
        <div className="field"><label htmlFor="setup-code">Six-digit code</label>
          <input id="setup-code" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="000000" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/>
        </div>
      </>}
      {step==='password'&&['password','confirmPassword'].map((key,i)=><div key={key} className="field">
        <label htmlFor={key}>{i?'Confirm password':'Create password'}</label>
        <div className="password-wrap">
          <input name={key} id={key} autoComplete="new-password" type={shown===key?'text':'password'} required maxLength={128} placeholder={i?'Confirm password':'At least 6 characters'}/>
          <button type="button" className="show-password" aria-label={(shown===key?'Hide ':'Show ')+(i?'confirmation':'password')} onClick={()=>show(shown===key?'':key)}>{shown===key?<EyeOff/>:<Eye/>}</button>
        </div>
      </div>)}
      {error&&<div className="auth-feedback auth-feedback--error" role="alert"><CircleAlert/><span>{error}</span></div>}
      <button className="primary-action" disabled={busy||(step==='code'&&code.length!==6)||(step==='email'&&delay>0)}>
        {step==='email'?busy?'Sending…':delay?'Try again in '+delay+'s':'Send code':step==='code'?busy?'Checking…':'Verify code':busy?'Saving…':'Save password'}
      </button>
      {step==='code'&&<button type="button" className="edit-setup" disabled={busy||delay>0} onClick={send}>{delay?'Resend in '+delay+'s':'Resend code'}</button>}
    </form>}
    <button className="edit-setup code-back" disabled={busy} onClick={back}><ArrowLeft size={16}/>Back to setup</button>
  </>;
}
