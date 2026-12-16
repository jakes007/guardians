'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';

type InstallChoice = { outcome: 'accepted' | 'dismissed'; platform: string };
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<InstallChoice>;
};

export function InstallPrompt() {
  const pathname = usePathname();
  const deferredPrompt = useRef<InstallPromptEvent | null>(null);
  const installButton = useRef<HTMLButtonElement>(null);
  const [canInstall, setCanInstall] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  const closePrompt = useCallback(() => {
    setIsOpen(false);
    setDismissed(true);
    try {
      sessionStorage.setItem('guardians-install-dismissed', '1');
    } catch {
      // Dismissing still works when storage is unavailable.
    }
  }, []);

  useEffect(() => {
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const isTouchDevice = window.matchMedia('(pointer: coarse)').matches;
    if (isStandalone || !isTouchDevice) return;

    try {
      if (sessionStorage.getItem('guardians-install-dismissed') === '1') setDismissed(true);
    } catch {
      // The prompt remains usable when storage is unavailable.
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      deferredPrompt.current = event as InstallPromptEvent;
      setCanInstall(true);
    };
    const onInstalled = () => {
      deferredPrompt.current = null;
      setCanInstall(false);
      setIsOpen(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  useEffect(() => {
    if ((pathname === '/home' || pathname === '/auth') && canInstall && !dismissed) setIsOpen(true);
  }, [pathname, canInstall, dismissed]);

  useEffect(() => {
    if (!isOpen) return;
    installButton.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isInstalling) closePrompt();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isInstalling, closePrompt]);

  const installApp = async () => {
    const prompt = deferredPrompt.current;
    if (!prompt) return;
    setIsInstalling(true);
    try {
      await prompt.prompt();
      await prompt.userChoice;
    } catch {
      closePrompt();
    } finally {
      deferredPrompt.current = null;
      setCanInstall(false);
      setIsInstalling(false);
      setIsOpen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="install-prompt-backdrop">
      <section className="install-prompt" role="dialog" aria-modal="true" aria-labelledby="install-prompt-title">
        <h2 id="install-prompt-title">Install Guardians</h2>
        <div className="install-prompt-actions">
          <button ref={installButton} className="install-prompt-primary" type="button" disabled={isInstalling} onClick={() => void installApp()}>
            {isInstalling ? 'Opening installer…' : 'Install app'}
          </button>
          <button className="install-prompt-dismiss" type="button" disabled={isInstalling} onClick={closePrompt}>
            Not now
          </button>
        </div>
      </section>
    </div>
  );
}
