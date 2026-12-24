'use client';
import Link from '@/app/page-link';
import './player.css';

export default function ErrorPage({reset}:{reset:()=>void}){
  return <main className="member"><div className="shell">
    <article><h2>Dashboard unavailable</h2><p>We couldn’t load your records. Please try again.</p>
      <div className="actions"><button onClick={reset}>Try again</button><Link href="/home">Home</Link></div>
    </article>
  </div></main>;
}
