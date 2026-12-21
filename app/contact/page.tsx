import Link from 'next/link';
import {House,MapPin,MessageCircle,Mail,ArrowUpRight,Globe} from 'lucide-react';
import '../board/board.css';

const address='42 Bronze Street, Vanguard Estate, Athlone, Cape Town';
export default function Contact(){
  return <main className="board-lobby contact"><section>
    <header><Link href="/home" aria-label="Home"><House/></Link>
      <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/></header>
    <h1>Contact <em>us</em></h1>
    {([
      [MapPin,'Clubhouse',address,'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(address)],
      [MessageCircle,'WhatsApp','084 783 8196','https://wa.me/27847838196'],
      [Mail,'Email','guardiansdc@hotmail.com','mailto:guardiansdc@hotmail.com'],
      [Globe,'Facebook','Guardians Dart Club','https://www.facebook.com/guardiansdartclub']
    ] as const).map(([Icon,label,value,url])=><a key={label} className="event-card" href={url} target="_blank" rel="noopener noreferrer">
      <Icon/><div><strong>{label}</strong><span>{value}</span></div><ArrowUpRight/></a>)}
  </section></main>
}
