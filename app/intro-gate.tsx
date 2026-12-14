'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

export function IntroGate() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [needsSound, setNeedsSound] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const destination = '/auth?mode=signin';
    router.prefetch(destination);
    let done = false;
    const enter = () => {
      if (done) return;
      done = true;
      router.replace(destination);
    };
    const fallback = window.setTimeout(enter, 10000);
    video.addEventListener('ended', enter);
    video.addEventListener('error', enter);
    if (video.ended || video.error) enter();
    else {
      video.muted = false;
      video.play().catch(() => {
        if (done) return;
        video.muted = true;
        setNeedsSound(true);
        video.play().catch(enter);
      });
    }
    return () => {
      done = true;
      window.clearTimeout(fallback);
      video.removeEventListener('ended', enter);
      video.removeEventListener('error', enter);
    };
  }, [router]);

  return (
    <main className="intro-screen" aria-label="Guardians introduction">
      <video ref={videoRef} playsInline preload="auto" aria-label="Guardians logo animation">
        <source src="/intro/guardians-intro-portrait.mp4" media="(orientation: portrait)" type="video/mp4" />
        <source src="/intro/guardians-intro-landscape.mp4" type="video/mp4" />
      </video>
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
