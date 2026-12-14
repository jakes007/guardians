'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

export function IntroGate() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);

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
    else void video.play().catch(enter);
    return () => {
      done = true;
      window.clearTimeout(fallback);
      video.removeEventListener('ended', enter);
      video.removeEventListener('error', enter);
    };
  }, [router]);

  return (
    <main className="intro-screen" aria-label="Guardians introduction">
      <div className="smoke-layer smoke-layer--soft" aria-hidden="true" />
      <div className="smoke-layer smoke-layer--detail" aria-hidden="true" />
      <video ref={videoRef} autoPlay muted playsInline preload="auto" aria-label="Guardians logo animation">
        <source src="/intro/guardians-intro-portrait.mp4" media="(orientation: portrait)" type="video/mp4" />
        <source src="/intro/guardians-intro-landscape.mp4" type="video/mp4" />
      </video>
    </main>
  );
}
