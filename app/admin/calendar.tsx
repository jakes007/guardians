'use client';
import Link from '@/app/page-link';
import {useState} from 'react';
import {ChevronLeft,ChevronRight,Plus} from 'lucide-react';
import {clubDay} from '@/lib/ledger';

export function ClubCalendar({events,close}:{events:{id:string;name:string;start:string;status:string}[];close:()=>void}){
  const today=clubDay(Date.now());
  const [day,select]=useState(today);
  const [y,m]=day.split('-').map(Number);
  const first=new Date(y,m-1,1);
  const pad=(n:number)=>String(n).padStart(2,'0');
  const prefix=day.slice(0,7);
  const month=events.filter(e=>e.start.startsWith(prefix)).sort((a,b)=>a.start.localeCompare(b.start));
  const selected=month.filter(e=>e.start.startsWith(day));
  const move=(step:number)=>{
    const d=new Date(y,m-1+step,1);
    select(d.getFullYear()+'-'+pad(d.getMonth()+1)+'-01');
  };
  return <div className="calendar-view">
    <div>
      <div className="line"><button aria-label="Previous month" onClick={()=>move(-1)}><ChevronLeft/></button>
        <strong>{first.toLocaleDateString('en-GB',{month:'long',year:'numeric'})}</strong>
        <button aria-label="Next month" onClick={()=>move(1)}><ChevronRight/></button></div>
      <div className="day-grid">
        {['M','T','W','T','F','S','S'].map((v,i)=><small key={i}>{v}</small>)}
        {Array.from({length:(first.getDay()+6)%7},(_,i)=><span key={i}/>)}
        {Array.from({length:new Date(y,m,0).getDate()},(_,i)=>{
          const key=prefix+'-'+pad(i+1);
          return <button key={key} aria-label={key} aria-pressed={day===key} aria-current={today===key?'date':undefined} onClick={()=>select(key)}>{i+1}{month.some(e=>e.start.startsWith(key))&&<i/>}</button>;
        })}
      </div>
      <button className="today" onClick={()=>select(today)}>Today</button>
    </div>
    <div className="agenda">
      <h3>{new Date(day+'T12:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short',year:'numeric'})}</h3>
      {!selected.length&&<p>No fixtures scheduled</p>}
      <a className="orange new-link" href={'/admin?date='+day}><Plus/>Create fixtures</a>
      {!!month.length&&<strong>{selected.length?'On this day':'This month'}</strong>}
      {(selected.length?selected:month).map(e=><Link key={e.id} onClick={close} href={'/admin/fixtures/'+e.id}>
        <small>{e.start.slice(8,10)} | {e.start.slice(11,16)} | {e.status}</small>{e.name}</Link>)}
    </div>
  </div>;
}
