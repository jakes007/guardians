'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';

function waitUntilPlayable(video: HTMLVideoElement, signal: AbortSignal) {
  if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) return Promise.resolve();
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    };
    const onCanPlay = () => { cleanup(); resolve(); };
    const onError = () => { cleanup(); reject(video.error ?? new Error('Intro video failed to load')); };
    const onAbort = () => { cleanup(); reject(new DOMException('Intro playback cancelled', 'AbortError')); };
    video.addEventListener('canplay', onCanPlay, { once: true });
    video.addEventListener('error', onError, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
    if (video.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) onCanPlay();
  });
}

export function IntroGate() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [needsSound, setNeedsSound] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [isEntering, setIsEntering] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const destination = '/auth?mode=signin';
    router.prefetch(destination);
    const startup = new AbortController();
    let cancelled = false;
    let frameRequested = false;
    const reveal = () => setRevealed(true);
    const onPlaying = () => {
      if (frameRequested) return;
      frameRequested = true;
      const showFirstFrame = () => { if (!cancelled) setVideoReady(true); };
      if (typeof video.requestVideoFrameCallback === 'function') {
        video.requestVideoFrameCallback(showFirstFrame);
      } else {
        requestAnimationFrame(showFirstFrame);
      }
    };
    video.addEventListener('ended', reveal);
    video.addEventListener('error', reveal);
    video.addEventListener('playing', onPlaying);
    if (video.ended) { reveal(); setVideoReady(true); }
    else if (video.error) reveal();
    else {
      void (async () => {
        try {
          await waitUntilPlayable(video, startup.signal);
          if (cancelled) return;
          video.muted = false;
          await video.play();
        } catch {
          if (cancelled) return;
          video.muted = true;
          try {
            await video.play();
            if (!cancelled) setNeedsSound(true);
          } catch {
            if (!cancelled) {
              setNeedsSound(true);
              reveal();
            }
          }
        }
      })();
    }
    return () => {
      cancelled = true;
      startup.abort();
      video.removeEventListener('ended', reveal);
      video.removeEventListener('error', reveal);
      video.removeEventListener('playing', onPlaying);
    };
  }, [router]);

  return (
    <main className={`intro-screen${videoReady ? ' intro-screen--video-ready' : ''}${revealed ? ' intro-screen--revealed' : ''}${isEntering ? ' intro-screen--leaving' : ''}`} aria-label="Guardians introduction">
      <div className="intro-launch-screen" aria-hidden="true">
        <Image src="/brand/guardians-dart-club.webp" alt="" width={829} height={322} priority unoptimized />
      </div>
      <video ref={videoRef} playsInline preload="auto" aria-label="Guardians logo animation">
        <source src="/intro/guardians-intro-portrait.mp4" media="(orientation: portrait)" type="video/mp4" />
        <source src="/intro/guardians-intro-landscape.mp4" type="video/mp4" />
      </video>
      {revealed && <>
        <button type="button" className="intro-replay" aria-label="Replay intro" onClick={() => {
          const video = videoRef.current;
          if (!video) return;
          setRevealed(false);
          video.currentTime = 0;
          video.muted = false;
          video.play().catch(() => {
            video.muted = true;
            setNeedsSound(true);
            video.play().catch(() => setRevealed(true));
          });
        }}>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 1 0 1 4"/><path d="M20 4v7h-7"/></svg>
        </button>
        <button className="intro-enter" aria-label="Enter Guardians and go to sign in" disabled={isEntering} onClick={() => {
          if (isEntering) return;
          setIsEntering(true);
          window.setTimeout(() => router.replace('/auth?mode=signin'), 720);
        }}>
          <span>ENTER</span>
          <svg className="intro-enter-edge" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="edge-light" x1="0%" y1="0%" x2="100%" y2="100%">
                <animateTransform className="intro-edge-animate" attributeName="gradientTransform" type="rotate" from="0 .5 .5" to="360 .5 .5" dur="5s" repeatCount="indefinite"/>
                <stop offset="0%" stopColor="#62439d"/>
                <stop offset="27%" stopColor="#ae80fa"/>
                <stop offset="43%" stopColor="#fff8e8"/>
                <stop offset="54%" stopColor="#ffc47d"/>
                <stop offset="68%" stopColor="#ff7a1a"/>
                <stop offset="86%" stopColor="#805acb"/>
                <stop offset="100%" stopColor="#62439d"/>
              </linearGradient>
            </defs>
            <rect className="intro-enter-edge-glow" x=".7" y=".7" width="98.6" height="18.6" rx="4.1"/>
          </svg>
        </button>
      </>}
      {needsSound && <button type="button" className="intro-sound" onClick={() => {
        const video = videoRef.current;
        if (!video) return;
        video.muted = false;
        void video.play().then(() => setNeedsSound(false)).catch(() => {
          video.muted = true;
          void video.play().catch(() => router.replace('/auth?mode=signin'));
        });
      }}>Enable sound</button>}
    </main>
  );
}
