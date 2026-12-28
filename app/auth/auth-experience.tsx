'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createMemberAccount, login, requestPasswordReset } from '../admin/actions';
import {CircleAlert, MailCheck, X, Eye, EyeOff} from 'lucide-react';
import {CodeSetup} from './code-setup';
import {ActionFillLabel,startActionFill,completeActionFill,cancelActionFill} from '../action-fill';
import {navigateDocument} from '../route-handoff';
import {notificationDestination,notificationRequested} from '@/lib/notification-navigation';
import Image from 'next/image';
import Link from '@/app/page-link';

type Mode = 'signin' | 'signup';
function afterNotificationTap(path:string){return notificationDestination(path,notificationRequested(new URLSearchParams(location.search).get('notification')))}

function SocialIcon({ provider }: { provider: 'apple' | 'google' | 'facebook' }) {
  if (provider === 'apple') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M16.36 1.43c.08 1.03-.38 2.06-1.1 2.8-.72.74-1.9 1.32-2.9 1.24-.13-1.02.4-2.08 1.08-2.8.74-.8 2.02-1.36 2.92-1.24ZM20 17.13c-.5 1.16-.74 1.68-1.38 2.75-.9 1.36-2.16 3.06-3.72 3.08-1.32.02-1.68-.88-3.48-.87-1.8.01-2.2.9-3.52.88-1.56-.02-2.73-1.56-3.63-2.91-2.51-3.77-2.77-8.19-1.2-10.56 1.12-1.67 2.88-2.65 4.5-2.65 1.48 0 2.4.82 3.62.82 1.18 0 1.9-.82 3.64-.82 1.3 0 2.68.69 3.68 1.9-3.42 1.9-2.87 6.81 1.49 8.38Z"/></svg>;
  if (provider === 'google') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09Z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23Z"/><path fill="#FBBC05" d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22 1.81-.62Z"/><path fill="#EA4335" d="M12 5.27c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84C6.71 7.3 9.14 5.27 12 5.27Z"/></svg>;
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#1877F2" d="M13.5 22v-8.2h2.75l.4-3.2H13.5V8.55c0-.93.26-1.55 1.59-1.55h1.69V4.14c-.29-.04-1.29-.14-2.46-.14-2.43 0-4.09 1.48-4.09 4.2v2.4H7.5v3.2h2.73V22h3.27Z"/></svg>;
}

export function AuthExperience({ initialMode, initialError, initialNotice, googleEmail, codesEnabled }: { codesEnabled?:boolean; googleEmail?: string; initialMode: Mode; initialError?: string; initialNotice?: string }) {
  const [error, setError] = useState(initialError || "");
  const [notice, setNotice] = useState(initialNotice || '');
  const [googlePending,setGooglePending]=useState(false);
  const [useCode, chooseCode] = useState(false);
  const [recover, setRecover] = useState(false);
  useEffect(()=>{const reset=()=>setGooglePending(false);window.addEventListener('pageshow',reset);return ()=>window.removeEventListener('pageshow',reset)},[]);
  const [busy, setBusy] = useState(false);
  const submitButton=useRef<HTMLButtonElement>(null);
  const [confirmVisible, revealConfirm] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [visible, setVisible] = useState(false);
  const [mode, setMode] = useState(initialMode);
  const [outgoingMode, setOutgoingMode] = useState<Mode | null>(null);
  const currentMode = useRef(initialMode);
  const transitionTimer = useRef<number | null>(null);
  const signIn = mode === 'signin';
  useEffect(()=>{const button=submitButton.current;return ()=>cancelActionFill(button)},[mode,recover,useCode,waiting]);

  const switchMode = useCallback((nextMode: Mode, updateHistory = true) => {
    const previousMode = currentMode.current;
    if (previousMode === nextMode) return;
    currentMode.current = nextMode;
    chooseCode(false);
    setOutgoingMode(previousMode);
    setRecover(false);
    setNotice("");
    setError("");
    setVisible(false); revealConfirm(false); setWaiting(false);
    setMode(nextMode);
    if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
    const touchLayout = window.matchMedia('(pointer: coarse), (max-width: 1280px) and (orientation: portrait)').matches;
    const duration = touchLayout ? 2200 : window.matchMedia('(min-width: 1024px)').matches ? 1850 : 1050;
    transitionTimer.current = window.setTimeout(() => setOutgoingMode(null), duration);

    if (updateHistory) {
      const url = new URL(window.location.href);
      url.searchParams.set('mode', nextMode === 'signup' ? 'setup' : 'signin');
      window.history.pushState(null, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, []);

  useEffect(() => {
    // Decode the same responsive assets used by the scene layers before a switch.
    for (const scene of document.querySelectorAll('.auth-scene')) {
      const source = getComputedStyle(scene).backgroundImage.match(/^url\("(.*)"\)$/)?.[1];
      if (source) {
        const image = new window.Image();
        image.src = source;
        void image.decode().catch(() => undefined);
      }
    }
    const onPopState = () => {
      const nextMode = new URLSearchParams(window.location.search).get('mode') === 'setup' ? 'signup' : 'signin';
      switchMode(nextMode, false);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
    };
  }, [switchMode]);

  // Retry only when the player returns from their mail app. Never persist the password.
  useEffect(() => {
    if (!waiting || signIn || busy) return;
    const resume = () => {
      if (document.visibilityState === 'visible') document.querySelector<HTMLFormElement>('#credentials')?.requestSubmit();
    };
    document.addEventListener('visibilitychange', resume);
    const expiry = window.setTimeout(() => {
      document.querySelector<HTMLFormElement>('#credentials')?.reset();
      setWaiting(false); setNotice('Sign in once you have verified your email.');
    }, 600000);
    return () => { document.removeEventListener('visibilitychange', resume); window.clearTimeout(expiry); };
  }, [waiting, signIn, busy]);

  // Measure the real card (including notices and translated/wrapped text), not
  // a guessed viewport. Compact only when it cannot fit. A keyboard or very
  // short viewport may still need an accessible temporary scroll fallback.
  useLayoutEffect(()=>{
    const screen=document.querySelector<HTMLElement>('.auth-screen');
    const panel=screen?.querySelector<HTMLElement>('.auth-panel');
    if(!screen||!panel)return;
    const fit=()=>{
      const anchored=screen.dataset.feedbackDismissed==='true'&&!error&&!notice;
      screen.dataset.feedbackDismissed='false';
      delete screen.dataset.authCompact;delete screen.dataset.authOverflow;
      const available=()=>{
        const css=getComputedStyle(screen);
        return screen.clientHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom);
      };
      if(signIn&&!recover&&panel.offsetHeight>available())screen.dataset.authCompact='true';
      if(panel.offsetHeight>available())screen.dataset.authOverflow='true';
      screen.style.setProperty('--auth-panel-height',panel.offsetHeight+'px');
      if(anchored&&!screen.dataset.authOverflow){
        const css=getComputedStyle(screen);
        const highestTop=Math.max(parseFloat(css.paddingTop),screen.clientHeight-parseFloat(css.paddingBottom)-panel.offsetHeight);
        const previousTop=parseFloat(screen.style.getPropertyValue('--auth-dismiss-top'))||0;
        screen.style.setProperty('--auth-dismiss-top',Math.min(previousTop,highestTop)+'px');
        screen.dataset.feedbackDismissed='true';
      }
      screen.scrollTop=0;
    };
    fit();
    const resize=()=>{delete screen.dataset.feedbackDismissed;screen.style.removeProperty('--auth-dismiss-top');fit()};
    window.addEventListener('resize',resize);window.visualViewport?.addEventListener('resize',resize);
    // Font metrics can settle after initial mount; measure once they are ready.
    let active=true;void document.fonts.ready.then(()=>{if(active)fit()});
    return()=>{active=false;window.removeEventListener('resize',resize);window.visualViewport?.removeEventListener('resize',resize)};
  },[mode,recover,waiting,useCode,error,notice,signIn]);

  const sceneState = (sceneMode: Mode) => {
    if (mode === sceneMode) return outgoingMode ? 'auth-scene--arriving' : 'auth-scene--active';
    return outgoingMode === sceneMode ? 'auth-scene--departing' : '';
  };

  return (
    <main className={'auth-screen auth-screen--' + mode}>
      <link rel="preload" as="image" href="/auth/signin-background-portrait.webp" media="(orientation: portrait)" />
      <link rel="preload" as="image" href="/auth/signup-background-portrait.webp" media="(orientation: portrait)" />
      <link rel="preload" as="image" href="/auth/signin-background-landscape.webp" media="(orientation: landscape)" />
      <link rel="preload" as="image" href="/auth/signup-background-landscape.webp" media="(orientation: landscape)" />
      <div className="auth-scene-stage" aria-hidden="true" onTransitionEnd={(event) => {
        if (event.propertyName !== 'opacity' || !(event.target instanceof HTMLElement)
          || !event.target.classList.contains('auth-scene--arriving')
          || Number(getComputedStyle(event.target).opacity) < 1) return;
        if (transitionTimer.current !== null) window.clearTimeout(transitionTimer.current);
        setOutgoingMode(null);
      }}>
        <div className={`auth-scene auth-scene--signin ${sceneState('signin')}`} />
        <div className={`auth-scene auth-scene--signup ${sceneState('signup')}`} />
      </div>
      <div className="smoke-layer smoke-layer--soft" aria-hidden="true" />
      <div className="smoke-layer smoke-layer--detail" aria-hidden="true" />
        <section className={`auth-panel${outgoingMode ? ' auth-panel--arriving' : ''}`} key={mode} aria-labelledby="auth-title">
          <div className="auth-brand-row">
            <Image className="brand-logo" src="/brand/guardians-dart-club.webp" alt="Guardians Darts Club" width={150} height={58} unoptimized priority />
            <Link className="auth-home-link" href="/home" aria-label="Home" title="Home">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m3 10 9-7 9 7M5 9v11h5v-6h4v6h5V9" />
              </svg>
            </Link>
          </div>
          {useCode ? <CodeSetup back={()=>chooseCode(false)}/> : <>
          <h1 id="auth-title">{recover ? 'Reset password' : signIn ? 'Welcome back' : 'Set up your password'}</h1>
          {!signIn && !googleEmail && !waiting && <button type="button" className="setup-google" disabled={busy || googlePending} onClick={()=>{
            setGooglePending(true);
            navigateDocument(afterNotificationTap('/auth/google?intent=setup'));
          }}>
            {googlePending ? <span className="loading-ring"/> : <SocialIcon provider="google"/>}
            {googlePending ? 'Confirming…' : 'Already use Google? Confirm here first'}
          </button>}
          {!signIn && !googleEmail && !waiting && codesEnabled && <button type="button" className="edit-setup other-device" disabled={busy||googlePending} onClick={()=>{chooseCode(true);setError('');setNotice('')}}>On another device? Email me a code</button>}
          <form id="credentials" hidden={waiting} noValidate onInput={() => {setError('');setNotice('');setWaiting(false)}} method="post" className="fields" onSubmit={async event => {
            event.preventDefault();
            if (busy || googlePending) return;
            const form = event.currentTarget;
            const data = new FormData(form);
            const email = String(data.get('email') || '').trim();
            const password = String(data.get('password') || '');
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address.');
            if (!recover && !password) return setError('Enter your password.');
            if (!signIn && password.length < 6) return setError('Use at least 6 characters for your password.');
            if (!signIn && data.get('confirmPassword') !== password) return setError('Passwords do not match. Check both fields.');
            const fillButton=signIn&&!recover&&!waiting?submitButton.current:null;
            if(fillButton)startActionFill(fillButton);
            setBusy(true);
            setError("");
            setNotice('');
            try {
              if (recover) {
                const sent = await requestPasswordReset(String(new FormData(form).get('email') || ''));
                if (sent) setNotice('If you have an account, check your inbox and spam folder for a reset link.');
                else setError('Unable to send a reset link. Check your email address or try again later.');
              } else if (signIn || waiting) {
                const result = await login(new FormData(form));
                if (result === 'admin' || result === 'player') {
                  if(fillButton&&!await completeActionFill(fillButton)){setBusy(false);return}
                  navigateDocument(result==='admin'?'/admin':afterNotificationTap('/player'),true);
                  return;
                }
                if (waiting) setNotice('Verify your email first. Then choose Continue.');
                else setError('Check your email and password and try again.');
              } else {
                const result = await createMemberAccount(new FormData(form));
                if (result.ok) {
                  if (result.signedIn) { navigateDocument(afterNotificationTap('/player'),true); return; }
                  if (!result.sent) {
                    setError('Sign in with your password or Google to continue.');
                    setBusy(false);
                    return;
                  }
                  setVisible(false); revealConfirm(false); setWaiting(true);
                  setNotice('Check your inbox for the verification link. Open it, then return here and choose Continue.');
                } else if (result.error === 'reset-pending') {
                  setError('Your access reset is unfinished. Ask the club administrator to retry it.');
                } else if (result.error === 'not-sent') {
                  setError(googleEmail ? 'Sign in again with Google or use Forgot password if you already have one.' : 'Check your registered email and password. If you signed in with Google, confirm above first.');
                } else if (result.error === 'invalid') {
                  setError('Enter your registered email and a password with at least 6 characters.');
                } else {
                  setError('Password setup is temporarily unavailable. Please try again later.');
                }
              }
            } catch {
              setError(recover ? 'Unable to send a reset link. Please try again later.' : signIn ? 'Unable to sign in. Please try again later.' : 'Password setup is temporarily unavailable. Please try again later.');
            }
            if(fillButton)cancelActionFill(fillButton);
            setBusy(false);
          }}>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" readOnly={!signIn && !!googleEmail} defaultValue={signIn ? undefined : googleEmail} maxLength={254} name="email" required type="email" autoComplete="username" placeholder="Email" />
            </div>
            {!recover && <div className="field">
              <label htmlFor="password">{signIn ? 'Password' : 'Create password'}</label>
              <div className="password-wrap">
                <input id="password" required name="password" type={visible ? 'text' : 'password'} autoComplete={signIn ? 'current-password' : 'new-password'} minLength={signIn ? undefined : 6} maxLength={128} placeholder={signIn ? "Password" : "At least 6 characters"} />
                <button className="show-password" type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                    <path d="M2.5 12s3.4-6 9.5-6 9.5 6 9.5 6-3.4 6-9.5 6-9.5-6-9.5-6Z"/>
                    <circle cx="12" cy="12" r="2.5"/>
                    {!visible && <path d="m4 20 16-16"/>}
                  </svg>
                </button>
              </div>
            </div>}
            {!signIn && <div className="field">
              <label htmlFor="confirmPassword">Confirm password</label>
              <div className="password-wrap">
                <input id="confirmPassword" required name="confirmPassword" type={confirmVisible ? 'text' : 'password'} autoComplete="new-password" maxLength={128} placeholder="Confirm password" />
                <button type="button" className="show-password" aria-label={confirmVisible ? 'Hide confirmation' : 'Show confirmation'} onClick={()=>revealConfirm(!confirmVisible)}>
                  {confirmVisible ? <Eye/> : <EyeOff/>}
                </button>
              </div>
            </div>}
            {signIn && !recover && <div className="form-utility">
              <button type="button" disabled={busy || googlePending} onClick={() => {
                setRecover(true); setError(''); setNotice(''); setVisible(false);
                document.getElementById('email')?.focus();
              }}>Forgot password?</button>
            </div>}
          </form>
          {(error || notice) && <div className={'auth-feedback'+(error?' auth-feedback--error':'')} role={error?'alert':'status'}>
            {error ? <CircleAlert aria-hidden/> : <MailCheck aria-hidden/>}
            <span>{error || notice}</span>
            <button type="button" aria-label="Dismiss message" onClick={event=>{const screen=event.currentTarget.closest<HTMLElement>('.auth-screen'),panel=event.currentTarget.closest<HTMLElement>('.auth-panel');if(screen&&panel){screen.style.setProperty('--auth-dismiss-top',Math.max(0,panel.offsetTop)+'px');screen.dataset.feedbackDismissed='true'}event.currentTarget.blur();setNotice('');setError('');requestAnimationFrame(()=>{if(screen)screen.scrollTop=0;window.scrollTo(0,0)})}}><X/></button>
          </div>}
          <button ref={submitButton} className="primary-action fill-action" data-fill-state={busy&&signIn&&!recover&&!waiting?'pending':undefined} form="credentials" type="submit" aria-busy={busy} disabled={busy||googlePending}>{recover ? (busy ? 'Sending link…' : 'Send reset link') : waiting ? (busy ? 'Checking…' : 'Continue') : busy ? signIn ? <ActionFillLabel text="Signing in…"/> : 'Setting up password…' : signIn ? 'Sign in' : 'Set up password'}</button>
          {waiting && <button type="button" className="edit-setup" disabled={busy} onClick={()=>{setWaiting(false);setNotice('');setError('')}}>Edit details</button>
          }
          {waiting && <button type="button" className="edit-setup" disabled={busy} onClick={async()=>{
            const form = document.querySelector<HTMLFormElement>('#credentials');
            if (!form || busy) return;
            setBusy(true); setError(''); setNotice('');
            try {
              const result = await createMemberAccount(new FormData(form));
              if (result.ok && result.signedIn) { navigateDocument(afterNotificationTap('/player'),true); return; }
              if (result.ok && result.sent) setNotice('Verification requested again. Use the latest link in your inbox.');
              else setError('Could not resend. Wait a few minutes, then try again.');
            } catch { setError('Could not resend. Try again later.'); }
            finally { setBusy(false); }
          }}>Resend verification email</button>}
          {signIn && !recover && <><div className="or-divider"><span className="rule" />OR<span className="rule" /></div>
          <div className="social-options">
            <button className="social-button social-button--google" type="button" disabled={busy || googlePending} onClick={() => {setGooglePending(true);navigateDocument(afterNotificationTap('/auth/google'))}} aria-label="Continue with Google">
              {googlePending ? <span className="loading-ring"/> : <SocialIcon provider="google"/>}
            </button>
          </div></>}
          {recover ? <p className="switch-copy">
            <button type="button" className="switch-link" disabled={busy} onClick={() => {
              setRecover(false); setNotice(''); setError('');
            }}>Back to sign in</button>
          </p> : <p className="switch-copy">
            {signIn ? 'First time here?' : 'Already have a password?'}
            <Link className="switch-link" href={signIn ? '/auth?mode=setup' : '/auth?mode=signin'} onClick={event => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
              event.preventDefault();
              if (busy || googlePending) return;
              switchMode(signIn ? 'signup' : 'signin');
            }}>{signIn ? 'Set up password' : 'Back to sign in'}</Link>
          </p>}
          </>}
        </section>
    </main>
  );
}
