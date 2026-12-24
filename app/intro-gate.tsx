'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {ActionFillLabel,startActionFill,completeActionFill,cancelActionFill,enterFillMs} from './action-fill';
import {beginRouteHandoff} from './route-handoff';
import Image from 'next/image';
import { prepareLandingTypography, settleLandingTypography, setLandingTypographyHandoff } from './home/landing-typography';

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
  const enterButton=useRef<HTMLButtonElement>(null);
  const [revealed, setRevealed] = useState(false);
  const [isEntering, setIsEntering] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [playbackBlocked, setPlaybackBlocked] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const destination = '/home';
    router.prefetch(destination);
    // The intro uses the body font, so explicitly fetch the landing display face now.
    void prepareLandingTypography();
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
    const onError = () => { setPlaybackBlocked(true); };
    video.addEventListener('error', onError);
    video.addEventListener('playing', onPlaying);
    if (video.ended) { reveal(); setVideoReady(true); }
    else if (video.error) reveal();
    else {
      void (async () => {
        try {
          await waitUntilPlayable(video, startup.signal);
          if (cancelled) return;
          // Mobile browsers reliably allow autoplay when the video is muted.
          video.muted = true;
          await video.play();
        } catch {
          if (cancelled) return;
          video.muted = true;
          try {
            await video.play();
          } catch {
            if (!cancelled) setPlaybackBlocked(true);
          }
        }
      })();
    }
    return () => {
      cancelled = true;
      startup.abort();
      video.removeEventListener('ended', reveal);
      video.removeEventListener('error', onError);
      video.removeEventListener('playing', onPlaying);
    };
  }, [router]);

  useEffect(()=>{const button=enterButton.current;return ()=>cancelActionFill(button)},[revealed]);

  return (
    <main className={`intro-screen${videoReady ? ' intro-screen--video-ready' : ''}${revealed ? ' intro-screen--revealed' : ''}`} aria-label="Guardians introduction">
      <div className="intro-launch-screen" aria-hidden="true">
        <Image src="/brand/guardians-dart-club.webp" alt="" width={829} height={322} priority unoptimized />
      </div>
      <video ref={videoRef} autoPlay muted playsInline preload="auto" aria-label="Guardians logo animation">
        <source src="/intro/guardians-intro-portrait.mp4" media="(orientation: portrait)" type="video/mp4" />
        <source src="/intro/guardians-intro-landscape.mp4" type="video/mp4" />
      </video>
      {videoReady && !revealed && !playbackBlocked && <button
        type="button"
        className="intro-sound-toggle"
        aria-label={soundEnabled ? 'Turn intro sound off' : 'Turn intro sound on'}
        aria-pressed={soundEnabled}
        onClick={() => {
          const video = videoRef.current;
          if (!video) return;
          const nextSoundState = !soundEnabled;
          video.muted = !nextSoundState;
          setSoundEnabled(nextSoundState);
          if (nextSoundState) video.play().catch(() => setSoundEnabled(false));
        }}
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          {soundEnabled
            ? <><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></>
            : <><path d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 5 6m0-6-5 6"/></>}
        </svg>
        {soundEnabled ? 'Sound off' : 'Sound on'}
      </button>}
      {playbackBlocked && !revealed && <button type="button" className="intro-play-fallback" onClick={async () => {
        const video = videoRef.current;
        if (!video) return;
        setPlaybackBlocked(false);
        try {
          video.muted = false;
          await video.play();
        } catch {
          try {
            video.muted = true;
            await video.play();
          } catch {
            setPlaybackBlocked(true);
          }
        }
      }}>Play intro</button>}
      {revealed && <>
        <button type="button" className="intro-replay" disabled={isEntering} aria-label="Replay intro" onClick={() => {
          const video = videoRef.current;
          if (!video) return;
          setRevealed(false);
          video.currentTime = 0;
          video.muted = false;
          setSoundEnabled(true);
          video.play().catch(() => {
            video.muted = true;
            video.play().catch(() => { setVideoReady(true); setRevealed(true); });
          });
        }}>
          <svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M20 11a8 8 0 1 0 1 4"/><path d="M20 4v7h-7"/></svg>
        </button>
        <button ref={enterButton} className="intro-enter fill-action" data-fill-state={isEntering?'pending':undefined} aria-label={isEntering?'Entering Guardians':'Enter Guardians'} aria-busy={isEntering} disabled={isEntering} onClick={async () => {
          if (isEntering) return;
          const button=enterButton.current;
          setIsEntering(true);
          startActionFill(button,enterFillMs);
          // The button advances at a visible, fixed pace even if fonts are cached.
          const fonts=await settleLandingTypography(prepareLandingTypography());
          setLandingTypographyHandoff(fonts);
          if(!await completeActionFill(button))return;
          beginRouteHandoff('/home');router.replace('/home');
        }}>
          <span className="intro-enter-face">{isEntering?<ActionFillLabel text="Entering…"/>:'Enter'}</span>
          <i className="intro-enter-edge" aria-hidden="true" />
        </button>
      </>}
    </main>
  );
}
