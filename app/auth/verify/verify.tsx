'use client';

import { useState } from 'react';
import { enroll, verify } from './actions';
import Link from 'next/link';

export default function Verify({enrolling}:{enrolling:boolean}){
  const [setup,setSetup] = useState<{qr:string;secret:string}|null>(null);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const preparing = enrolling && !setup;
  return <main className="auth-screen auth-screen--signin" style={{overflowY:"auto",alignItems:"safe center"}}>
    <div className="auth-scene auth-scene--signin auth-scene--active" aria-hidden="true"/>
    <section className="auth-panel">
      <h1>{enrolling ? 'Set up MFA' : 'Verify sign-in'}</h1>
      {setup && <div><p>Scan this code with your authenticator app.</p><img width="160" height="160" src={setup.qr} alt="Authenticator setup QR code"/><p style={{overflowWrap:'anywhere'}}>Manual key | {setup.secret}</p></div>}
      <form className="fields" onSubmit={async event=>{
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        setBusy(true);
        setError('');
        try {
          if (preparing) {
            const result = await enroll(String(form.get('value')));
            if (result) setSetup(result);
            else setError('Setup key rejected or session expired.');
          } else if (await verify(String(form.get('value')))) {
            window.location.replace('/admin');
          } else setError('Code rejected. Try a fresh code or sign in again.');
        } catch { setError('Verification is temporarily unavailable.'); }
        finally { setBusy(false); }
      }}>
        <div className="field"><label htmlFor="verification">{preparing?'One-time setup key':'Authenticator code'}</label>
        <input key={String(preparing)} id="verification" name="value" required autoFocus
          type={preparing?'password':'text'} inputMode={preparing?'text':'numeric'}
          autoComplete={preparing?'off':'one-time-code'} {...(!preparing&&{pattern:'[0-9]{6}',maxLength:6})}/></div>
        {error&&<p role="alert">{error}</p>}
        <button className="primary-action" disabled={busy}>{preparing?'Continue':'Verify'}</button>
      </form>
      <p className="switch-copy"><Link href="/auth">Back to sign-in</Link></p>
    </section>
  </main>;
}
