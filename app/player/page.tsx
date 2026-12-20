import Link from 'next/link';
import {requirePlayer} from '@/lib/guardians';
import {MemberSignOut} from './sign-out';
import {House} from 'lucide-react';
import '../board/board.css';

export default async function Player(){
  const member=await requirePlayer();
  return <main className="board-lobby"><section>
    <header><Link href="/home" aria-label="Home"><House/></Link><img src="/brand/guardians-dart-club.webp" alt="Guardians"/></header>
    <h1>{member.name}</h1>
    <Link className="event-card" href="/watch">Watch Live</Link>
    <Link className="event-card" href="/board">Events</Link>
    <MemberSignOut/>
  </section></main>
}
