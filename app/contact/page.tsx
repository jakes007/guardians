import Link from '@/app/page-link';
import {House,MapPin,MessageCircle,Mail,ArrowUpRight,Globe} from 'lucide-react';
import '../board/board.css';

const address='42 Bronze Street Vanguard';
export default function Contact(){
  return <main className="board-lobby contact"><section>
    <header><Link href="/home" aria-label="Home"><House/></Link>
      <img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/></header>
    <h1>Contact <em>us</em></h1>
    {([
      [MapPin,'Clubhouse',address,'https://www.google.com/maps/place/42+Bronze+St,+Vanguard,+Cape+Town,+7764/@-33.9644015,18.5419566,17z/data=!3m1!4b1!4m6!3m5!1s0x1dcc44b4f55f777b:0x86e28e54b7933ae3!8m2!3d-33.9644015!4d18.5419566!16s%2Fg%2F11c1x_fp98'],
      [MessageCircle,'WhatsApp','084 783 8196','https://wa.me/27847838196'],
      [Mail,'Email','guardiansdc@hotmail.com','mailto:guardiansdc@hotmail.com'],
      [Globe,'Facebook','Guardians Dart Club','https://www.facebook.com/guardiansdartclub']
    ] as const).map(([Icon,label,value,url])=><a key={label} className="event-card" href={url} target="_blank" rel="noopener noreferrer">
      <Icon/><div><strong>{label}</strong><span>{value}</span></div><ArrowUpRight/></a>)}
  </section></main>
}
