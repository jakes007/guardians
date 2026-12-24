'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Share, Smartphone } from 'lucide-react';

type InstallChoice = { outcome: 'accepted' | 'dismissed'; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};
type InstallMode = 'native' | 'apple' | 'android-help';
const offeredKey = 'guardians-install-offered';
function rememberOffer(offered:boolean){
  try{if(offered)localStorage.setItem(offeredKey,'1');else localStorage.removeItem(offeredKey)}catch{}
}

export function InstallPrompt() {
  const pathname = usePathname();
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const installed = useRef(false);
  const installing = useRef(false);
  const [mode, setMode] = useState<InstallMode | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  const entry = pathname === '/home' || pathname === '/auth';
  const isOpen = entry && !dismissed && mode !== null
    && (mode !== 'apple' || pathname === '/home');

  const closePrompt = useCallback(() => setDismissed(true), []);

  // "Not now" only dismisses this entry visit. Never store a lasting opt-out.
  useEffect(() => {
    if (!entry) setDismissed(false);
  }, [entry]);

  useEffect(() => {
    const appDisplay = window.matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui), (display-mode: window-controls-overlay)');
    const appleDevice = /iPad|iPhone|iPod/i.test(navigator.userAgent)
      || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const touchDevice = appleDevice || window.matchMedia('(any-pointer: coarse)').matches;
    const inApp = () => appDisplay.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (!touchDevice) return;
    if (inApp()){rememberOffer(false);return}

    if (appleDevice) setMode('apple');
    else {
      // Native prompt cooldowns can span reloads; retain guidance, never a dismissal.
      try{if(localStorage.getItem(offeredKey)==='1')setMode('android-help')}catch{}
    }
    const onBeforeInstallPrompt = (event: Event) => {
      if (inApp() || installed.current) return;
      event.preventDefault();
      rememberOffer(true);
      deferredPrompt.current = event as InstallPromptEvent;
      setMode('native');
    };
    const onInstalled = () => {
      installed.current = true;
      rememberOffer(false);
      deferredPrompt.current = null;
      setMode(null);
    };
    const onDisplayChange = () => {
      if (inApp()) onInstalled();
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    appDisplay.addEventListener('change', onDisplayChange);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
      appDisplay.removeEventListener('change', onDisplayChange);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const node = dialog.current;
    if (!node) return;
    if (!node.open) node.showModal();
    return () => { if (node.open) node.close(); };
  }, [isOpen]);

  const installApp = async () => {
    const prompt = deferredPrompt.current;
    if (!prompt || installing.current) return;
    installing.current = true;
    deferredPrompt.current = null;
    setIsInstalling(true);
    try {
      await prompt.prompt();
      if ((await prompt.userChoice).outcome === 'accepted') {
        installed.current = true;
        rememberOffer(false);
        deferredPrompt.current = null;
        setMode(null);
      }
    } catch {
      // The browser may revoke a previously available native installer.
    } finally {
      installing.current = false;
      setIsInstalling(false);
      closePrompt();
      if (!installed.current)
        setMode(deferredPrompt.current ? 'native' : 'android-help');
    }
  };

  if (!isOpen) return null;
  const manual = mode !== 'native';

  return (
    <dialog ref={dialog} className="install-prompt" aria-labelledby="install-prompt-title"
      onCancel={event => { event.preventDefault(); if (!isInstalling) closePrompt(); }}>
      <h2 id="install-prompt-title">Install Guardians</h2>
      {manual && <ol className="install-prompt-steps">
        {mode === 'apple' ? <>
          <li><Share aria-hidden="true" /><span>Open the browser's <strong>Share</strong> menu (in Safari if unavailable).</span></li>
          <li><Smartphone aria-hidden="true" /><span>Choose <strong>Add to Home Screen</strong>.</span></li>
          <li><span>Enable <strong>Open as Web App</strong> if shown, then tap <strong>Add</strong>.</span></li>
        </> : <>
          <li>Open your browser's menu.</li>
          <li>Choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
          <li>Confirm, then launch Guardians from your home screen.</li>
        </>}
      </ol>}
      <div className="install-prompt-actions">
        {manual ? <button className="install-prompt-primary" type="button" onClick={closePrompt}>Got it</button> :
          <button className="install-prompt-primary" type="button" disabled={isInstalling} aria-busy={isInstalling} onClick={() => void installApp()}>
            {isInstalling ? 'Opening installer...' : 'Install app'}
          </button>}
        <button className="install-prompt-dismiss" type="button" disabled={isInstalling} onClick={closePrompt}>Not now</button>
      </div>
    </dialog>
  );
}
