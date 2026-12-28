'use client';
import {useState} from 'react';
import {ChevronLeft,ChevronRight} from 'lucide-react';
import {clubDay} from '@/lib/ledger';

/** Local date-only calendar. UTC arithmetic prevents timezone/daylight-saving shifts. */
export function DateCalendar({value,onSelect}:{value:string;onSelect:(day:string)=>void}){
  const today=clubDay(Date.now());
  const [month,setMonth]=useState(()=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))?value.slice(0,7):today.slice(0,7));
  const first=new Date(month+'-01T12:00:00Z');
  const offset=(first.getUTCDay()+6)%7;
  const move=(step:number)=>{
    const next=new Date(first);
    next.setUTCMonth(next.getUTCMonth()+step);
    if(next.getUTCFullYear()>=1&&next.getUTCFullYear()<=9999)setMonth(next.toISOString().slice(0,7));
  };
  const days=new Date(first);days.setUTCMonth(days.getUTCMonth()+1,0);
  const count=days.getUTCDate();
  return <div className="guardian-date-calendar">
    <div className="date-calendar-heading">
      <button type="button" aria-label="Previous month" disabled={month==='0001-01'} onClick={()=>move(-1)}><ChevronLeft/></button>
      <strong aria-live="polite">{first.toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'})}</strong>
      <button type="button" aria-label="Next month" disabled={month==='9999-12'} onClick={()=>move(1)}><ChevronRight/></button>
    </div>
    <div className="date-calendar-grid" role="group" aria-label="Choose a day">
      {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day=><small key={day}>{day}</small>)}
      {Array.from({length:42},(_,i)=>{
        const n=i-offset+1;
        if(n<1||n>count)return <span key={i} aria-hidden="true"/>;
        const day=month+'-'+String(n).padStart(2,'0');
        return <button type="button" key={day} aria-label={new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{dateStyle:'full',timeZone:'UTC'})} aria-current={today===day?'date':undefined} aria-pressed={value===day} onClick={()=>onSelect(day)}><span className="numeric-data">{n}</span></button>;
      })}
    </div>
    <button type="button" className="date-calendar-today" onClick={()=>onSelect(today)}>Today</button>
  </div>;
}
