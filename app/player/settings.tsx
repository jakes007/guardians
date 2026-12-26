'use client';

import {useEffect,useRef,useState} from 'react';
import {ArrowLeft,Bell,BellOff,Check,ChevronRight,Eye,EyeOff,KeyRound,Monitor,Settings,ShieldCheck,Smartphone,UserRound,X} from 'lucide-react';
import {readPlayerSettings,signOutOtherDevices,changePlayerPassword} from './settings-actions';
import {requestCode,checkCode,addPassword} from '../auth/code-actions';
import {devicePushState,enableDevicePush,disableDevicePush,appleTouch,isInstalled,pushOptedOut,pushPreferenceEvent,type DevicePushState} from '../device-push';
import {displayState,selectDisplay,type DisplayPreference} from '../device-display';
import {navigateDocument} from '../route-handoff';

type Details=Awaited<ReturnType<typeof readPlayerSettings>>;
type View='settings'|'change'|'code'|'create';
const time=new Intl.DateTimeFormat('en-ZA',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Johannesburg'});
const pushLabel:Record<DevicePushState,string>={enabled:'Enabled on this device',off:'Off on this device',blocked:'Blocked by device settings',unsupported:'Unavailable on this device',pending:'Not fully enrolled'};

function PasswordField({name,label,current=false}:{name:string;label:string;current?:boolean}){
  const [visible,setVisible]=useState(false);
  return <label className="settings-field">{label}<span className="settings-input">
    <input name={name} type={visible?'text':'password'} autoComplete={current?'current-password':'new-password'} required minLength={current?undefined:6} maxLength={current?1024:128}/>
    <button type="button" onClick={()=>setVisible(v=>!v)} aria-label={(visible?'Hide ':'Show ')+label.toLowerCase()}>{visible?<EyeOff/>:<Eye/>}</button>
  </span></label>;
}

export function PlayerSettings({owner,onSessionEnding}:{owner:string;onSessionEnding:(ending:boolean)=>void}){
  const [open,setOpen]=useState(false),[view,setView]=useState<View>('settings');
  const [details,setDetails]=useState<Details>(),[loading,setLoading]=useState(false),[failed,setFailed]=useState(false);
  const [push,setPush]=useState<DevicePushState>(),[muted,setMuted]=useState(false),[display,setDisplay]=useState<ReturnType<typeof displayState>>();
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState(''),[confirm,setConfirm]=useState(false);
  const [code,setCode]=useState(''),[codeSent,setCodeSent]=useState(false),[resendAt,setResendAt]=useState(0);
  const ref=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),version=useRef(0),working=useRef(false);

  function clearFeedback(){setNotice('');setError('')}
  async function load(){
    const id=++version.current;setLoading(true);setFailed(false);setDetails(undefined);
    try{const value=await readPlayerSettings();if(id===version.current)setDetails(value)}
    catch{if(id===version.current)setFailed(true)}
    finally{if(id===version.current)setLoading(false)}
  }
  function refreshDevice(){setMuted(pushOptedOut(owner));void devicePushState(owner).then(setPush);setDisplay(displayState())}
  function show(){setOpen(true);setView('settings');setConfirm(false);clearFeedback();refreshDevice();void load()}
  function close(){
    if(working.current)return;
    ++version.current;setOpen(false);setCode('');setDetails(undefined);clearFeedback();
    requestAnimationFrame(()=>trigger.current?.focus());
  }
  useEffect(()=>{
    if(!open)return;
    const node=ref.current;
    if(node&&!node.open)node.showModal();
    const update=()=>refreshDevice();
    const media=window.matchMedia('(display-mode: fullscreen)');
    document.addEventListener('fullscreenchange',update);
    document.addEventListener('visibilitychange',update);
    media.addEventListener?.('change',update);
    window.addEventListener(pushPreferenceEvent,update);
    window.addEventListener('storage',update);
    return()=>{if(node?.open)node.close();document.removeEventListener('fullscreenchange',update);document.removeEventListener('visibilitychange',update);media.removeEventListener?.('change',update);window.removeEventListener(pushPreferenceEvent,update);window.removeEventListener('storage',update)};
  },[open,owner]);
  useEffect(()=>{
    if(!open||!resendAt)return;
    const delay=Math.max(0,resendAt-Date.now());
    const timer=setTimeout(()=>setResendAt(0),delay);
    return()=>clearTimeout(timer);
  },[open,resendAt]);
  function start(){if(working.current)return false;working.current=true;setBusy(true);clearFeedback();return true}
  function stop(){working.current=false;setBusy(false)}
  async function choosePush(enabled:boolean){
    if(!start())return;
    try{
      const result=enabled?await enableDevicePush(owner,'player'):await disableDevicePush(owner,'player');
      setPush(result);setMuted(pushOptedOut(owner));
      if(result==='enabled')setNotice('Push notifications enabled on this device.');
      else if(!enabled)setNotice('Push notifications turned off. Your inbox still receives messages.');
      else if(result==='blocked')setError('Allow notifications in your browser or device settings, then try again.');
      else if(result==='unsupported')setError('Push notifications are not supported here.');
      else setError('Notifications were not enabled. Try again.');
    }catch{setError('Could not update notifications. Check your connection and try again.');refreshDevice()}
    finally{stop()}
  }
  async function changeDisplay(mode:DisplayPreference){
    if(!start())return;
    try{
      const result=await selectDisplay(mode);
      setDisplay(displayState());
      if(result==='controlled')setNotice('This installation launches fullscreen. Reopen after the app update, or reinstall if needed, to switch to normal view.');
      else if(result==='unsupported')setError('Your browser or device does not support immersive switching.');
      else {setNotice(result==='immersive'?'Immersive view enabled.':'Normal view enabled.');const node=ref.current;if(node?.open){node.close();node.showModal()}}
    }catch{setError('Your device could not switch display mode. Try again.')}
    finally{stop()}
  }
  async function endOthers(){
    if(!start())return;
    try{if(await signOutOtherDevices()){setDetails(d=>d?{...d,sessions:d.sessions.filter(s=>s.current)}:d);setConfirm(false);setNotice('Other devices signed out.')}else setError('Could not sign out other devices. Please sign in again.')}
    catch{setError('Could not sign out other devices. Try again.')}
    finally{stop()}
  }
  async function sendCode(){
    if(!details||resendAt||!start())return;
    try{
      if(await requestCode(details.email)){setCodeSent(true);setCode('');setResendAt(Date.now()+60000);setNotice('Check your registered email for the six-digit code.')}
      else setError('Could not request a verification code. Try again later.');
    }catch{setError('Could not request a verification code. Try again.')}
    finally{stop()}
  }
  async function verifyCode(){
    if(!details||code.length!==6||!start())return;
    try{if(await checkCode(details.email,code)){setView('create');setCode('')}else setError('Invalid or expired code. Request another code if needed.')}
    catch{setError('Could not verify the code. Try again.')}
    finally{stop()}
  }
  async function savePassword(form:HTMLFormElement){
    if(!details||!start())return;
    const data=new FormData(form),password=String(data.get('password')||'');
    let leaving=false;
    try{
      if(password.length<6||password.length>128||password!==data.get('confirmation')){setError('Enter matching passwords of at least 6 characters.');return}
      onSessionEnding(true);
      if(view==='change'){
        const result=await changePlayerPassword(data);
        if(result==='changed'){leaving=true;navigateDocument('/auth?mode=signin&passwordChanged=1',true);return}
        setError(result==='wrong'?'Current password is incorrect.':result==='limited'?'Too many attempts. Try again later.':result==='invalid'?'Choose a different password and check the confirmation.':result==='expired'?'Your session ended. Please sign in again.':'Could not change the password. Try again.');
      }else{
        data.set('email',details.email);data.set('confirmPassword',password);
        const result=await addPassword(data);
        if(result==='player'){leaving=true;navigateDocument('/player',true);return}
        if(result==='signin'){leaving=true;navigateDocument('/auth?mode=signin&passwordChanged=1',true);return}
        setView('code');setCodeSent(false);setError('Password setup could not finish. Request a new code.');
      }
    }catch{setError('Could not save your password. Check your connection and try again.')}
    finally{if(!leaving)onSessionEnding(false);stop()}
  }
  function back(){setView('settings');setCode('');setConfirm(false);clearFeedback()}
  const otherCount=details?.sessions.filter(s=>!s.current).length||0;
  return <>
    <button ref={trigger} className="member-settings-button" type="button" aria-label="Settings" onClick={show}><Settings aria-hidden="true"/></button>
    {open&&<dialog ref={ref} className="member-settings" aria-labelledby="settings-title" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===ref.current)close()}}>
      <div className="pair settings-heading">{view!=='settings'&&<button type="button" aria-label="Back to settings" disabled={busy} onClick={back}><ArrowLeft/></button>}<h2 id="settings-title">{view==='settings'?'Settings':view==='change'?'Change password':view==='code'?'Verify your email':'Create password'}</h2><button type="button" aria-label="Close settings" disabled={busy} onClick={close}><X/></button></div>
      <div className="settings-body" aria-busy={busy}>
        {error&&<p className="settings-feedback" role="alert" data-error="true">{error}</p>}
        {notice&&<p className="settings-feedback" role="status">{notice}</p>}
        {view==='settings'?<>
          <section className="settings-section">
            <h3><Bell/>Notifications</h3>
            <div className="settings-line"><div><strong>Push alerts</strong><small>{push?pushLabel[push]:'Checking this device…'}</small></div><button type="button" role="switch" aria-label="Push alerts on this device" aria-checked={push==='enabled'} disabled={busy||!push||push==='unsupported'||push==='blocked'} onClick={()=>void choosePush(push!=='enabled')} className="settings-switch"><i/></button></div>
            {push&&push!=='enabled'&&!muted&&<button type="button" className="settings-secondary" disabled={busy} onClick={()=>void choosePush(false)}><BellOff/>Keep push alerts off</button>}
            <p>{push==='blocked'?'Allow notifications in your device settings, then return here.':push==='unsupported'&&appleTouch()&&!isInstalled()?'Install Guardians on your Home Screen first.':'Messages stay in your dashboard inbox, even when push alerts are off.'}</p>
          </section>
          <section className="settings-section">
            <h3><Monitor/>Display</h3>
            <div className="settings-segments" aria-label="Display mode">
              <button type="button" data-display-choice aria-pressed={display?!display.immersive:undefined} disabled={busy||!display} onClick={()=>void changeDisplay('normal')}>Normal</button>
              <button type="button" data-display-choice aria-pressed={display?.immersive} disabled={busy||!display||(!display.supported&&!display.controlled)} onClick={()=>void changeDisplay('immersive')}>Immersive</button>
            </div>
            <p>{display?.controlled?'Fullscreen is controlled by this installation. The updated app opens normally after its manifest refreshes.':display&&!display.supported?'Immersive view is not available on this device.':'Your display choice is saved on this device.'}</p>
          </section>
          {loading?<div className="settings-skeleton notification-inbox-skeleton" role="status" aria-label="Loading account settings"><i/><i/><i/></div>:failed?<section className="settings-section" role="alert"><p>Account settings could not load.</p><button type="button" className="settings-secondary" onClick={()=>void load()}>Retry</button></section>:details&&<>
            <section className="settings-section"><h3><KeyRound/>Password</h3>
              {details.password==='unavailable'?<p>Password setup is unavailable. Contact your club administrator.</p>:<button type="button" className="settings-action" disabled={busy} onClick={()=>{clearFeedback();setView(details.password==='change'?'change':'code')}}>{details.password==='change'?'Change password':'Create password'}<ChevronRight/></button>}
            </section>
            <section className="settings-section"><h3><ShieldCheck/>Security</h3>
              {details.sessions.map((session,i)=><div className="settings-line settings-session" key={session.createdAt+':'+i}><Smartphone/><div><strong>{session.current?'This device':'Other session'}</strong><small>Last active {time.format(session.lastActiveAt)}</small></div>{session.current&&<Check aria-label="Current session"/>}</div>)}
              {!!otherCount&&(confirm?<div className="settings-confirm"><p>Sign out every other active session? This device will remain signed in.</p><div className="settings-segments"><button type="button" disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button><button type="button" className="settings-primary" disabled={busy} onClick={()=>void endOthers()}>{busy?'Signing out…':'Sign out others'}</button></div></div>:<button type="button" className="settings-secondary" disabled={busy} onClick={()=>{clearFeedback();setConfirm(true)}}>Sign out other devices</button>)}
              {!otherCount&&<p>No other active sessions.</p>}
            </section>
            <section className="settings-section"><h3><UserRound/>Account details</h3><dl className="settings-details"><dt>Name</dt><dd>{details.name}</dd><dt>Email</dt><dd>{details.email}</dd><dt>Cellphone</dt><dd>{details.cellphone||'Not recorded'}</dd></dl><p>Contact your club administrator to update your details.</p></section>
          </>}
        </>:view==='code'?<section className="settings-section">
          <p>Verify your registered email before setting up a password for your Google-linked account.</p>
          <strong className="settings-email">{details?.email}</strong>
          {codeSent&&<label className="settings-field">Six-digit code<input type="text" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,'').slice(0,6))}/></label>}
          {codeSent&&<button type="button" className="settings-primary" disabled={busy||code.length!==6} onClick={()=>void verifyCode()}>Verify code</button>}
          <button type="button" className={codeSent?'settings-secondary':'settings-primary'} disabled={busy||!!resendAt} onClick={()=>void sendCode()}>{resendAt?(codeSent?'Code sent':'Wait before requesting another code'):codeSent?'Resend code':'Send verification code'}</button>
        </section>:<form noValidate className="settings-section settings-password-form" onSubmit={e=>{e.preventDefault();void savePassword(e.currentTarget)}}>
          {view==='change'&&<PasswordField name="current" label="Current password" current/>}
          <PasswordField name="password" label="New password"/><PasswordField name="confirmation" label="Confirm password"/>
          <p>{view==='change'?'You will be signed out after saving your new password.':'Use at least six characters. Your Google sign-in will still work.'}</p>
          <button className="settings-primary" disabled={busy}>{busy?'Saving…':'Save password'}</button>
        </form>}
      </div>
    </dialog>}
  </>;
}
