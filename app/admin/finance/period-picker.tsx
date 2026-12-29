'use client';

import {useRef,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {CalendarDays,ChevronDown,ChevronLeft,ChevronRight,X} from 'lucide-react';

const monthDate=(period:string)=>new Date(period+'-01T12:00:00Z');
const fullMonth=(period:string)=>monthDate(period).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const shortMonth=(period:string)=>monthDate(period).toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});

// Both locations use exactly the same original month selection and year navigation.
export default function FinancePeriodPicker({period,current,dock=false,desktopOnly=false,isOverview=true}:{period:string;current:string;dock?:boolean;desktopOnly?:boolean;isOverview?:boolean}){
  const picker=useRef<HTMLDialogElement>(null);
  const [year,setYear]=useState(Number((period||current).slice(0,4)));
  const [pending,start]=useTransition();
  const router=useRouter();
  function change(month:string){
    picker.current?.close();
    if(!isOverview||month!==period)start(()=>router.replace('/admin?dashboard=finance&month='+(month||'all'),{scroll:false}));
  }
  const label=period?fullMonth(period):'All dates';
  return <>
    <button type="button" className={'finance-period'+(dock?' finance-dock-calendar':'')+(desktopOnly?' finance-period-desktop':'')} aria-label={dock?'Finance month: '+label:undefined} aria-haspopup="dialog" disabled={pending} aria-busy={pending} onClick={()=>{
      setYear(Number((period||current).slice(0,4)));
      picker.current?.showModal();
    }}><CalendarDays aria-hidden="true"/>{dock?<span>{pending?'Loading':period?shortMonth(period)+' \u2019'+period.slice(2,4):'All dates'}</span>:<>{pending?'Loading.':label}<ChevronDown aria-hidden="true"/></>}</button>
    <dialog className="finance-picker" aria-label="Finance month" ref={picker} onClick={e=>{if(e.target===e.currentTarget)picker.current?.close()}}>
      <div>
        <div className="line"><h2>Finance month</h2><button aria-label="Close" onClick={()=>picker.current?.close()}><X/></button></div>
        <div className="line"><button aria-label="Previous year" disabled={year<=1000} onClick={()=>setYear(year-1)}><ChevronLeft/></button><strong>{year}</strong><button aria-label="Next year" disabled={year>=9999} onClick={()=>setYear(year+1)}><ChevronRight/></button></div>
        <div className="finance-months">{Array.from({length:12},(_,i)=>{
          const value=year+'-'+String(i+1).padStart(2,'0');
          return <button key={value} aria-pressed={period===value} aria-current={value===current?'date':undefined} onClick={()=>change(value)}>{shortMonth(value)}</button>;
        })}</div>
        <div className="finance-period-options"><button onClick={()=>change('')}>All dates</button><button className="orange" onClick={()=>change(current)}>This month</button></div>
      </div>
    </dialog>
  </>;
}
