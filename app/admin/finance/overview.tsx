'use client';
import {useRef,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from '@/app/page-link';
import {ArrowDown,ArrowRight,ArrowUp,CalendarDays,ChevronDown,ChevronLeft,ChevronRight,Eye,EyeOff,RotateCw,ShoppingCart,Users,Wallet,Wine,X} from 'lucide-react';
import type {Entry} from '@/lib/ledger';
import {TransactionDetails,date} from './transaction-row';
import type {FinanceOverview as Overview} from '@/lib/finance-dashboard';

type Data=Overview&{rows:Entry[]};
const monthDate=(period:string)=>new Date(period+'-01T12:00:00Z');
const fullMonth=(period:string)=>monthDate(period).toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const shortMonth=(period:string)=>monthDate(period).toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});
// The dashboard uses spaces between thousands, and always shows cents on the balance and entries.
const amount=(cents:number,exact=false)=>{
  const decimals=exact||cents%100!==0?2:0;
  return (cents<0?'\u2212':'')+'R '+(Math.abs(cents)/100).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}).replaceAll(',',' ');
};
const bankLink=(period:string)=>'/admin/finance/bank'+(period?'?month='+period:'');

function FinanceHeader({period,current}:{period:string;current:string}){
  const picker=useRef<HTMLDialogElement>(null);
  const [year,setYear]=useState(Number((period||current).slice(0,4)));
  const [pending,start]=useTransition();
  const router=useRouter();
  function change(month:string){
    picker.current?.close();
    if(month!==period)start(()=>router.replace('/admin?dashboard=finance&month='+(month||'all'),{scroll:false}));
  }
  return <header className="finance-header">
    <Link href="/home" aria-label="Home"><img src="/brand/guardians-dart-club.webp" alt="Guardians Dart Club"/></Link>
    <h1>Finance</h1>
    <button type="button" className="finance-period" aria-haspopup="dialog" disabled={pending} aria-busy={pending} onClick={()=>{
      setYear(Number((period||current).slice(0,4)));
      picker.current?.showModal();
    }}><CalendarDays aria-hidden="true"/>{pending?'Loading…':period?fullMonth(period):'All dates'}<ChevronDown aria-hidden="true"/></button>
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
  </header>;
}

function Balance({data,period}:{data:Data;period:string}){
  const [hidden,hide]=useState(false);
  const balance=amount(data.balance,true);
  const EyeIcon=hidden?EyeOff:Eye;
  return <section className="finance-balance" aria-labelledby="finance-balance-title">
    <div className="finance-knight-art" aria-hidden="true"><img src="/guardians/guardian-plumed-640.webp" alt="" className="finance-knight"/></div>
    <div className="finance-balance-content" data-wide={Math.max(amount(data.income).length,amount(data.expenses).length)>9||undefined}>
      <div className="finance-balance-heading">
        <h2 id="finance-balance-title">Club balance</h2>
        <button aria-label={hidden?'Show balance':'Hide balance'} onClick={()=>hide(!hidden)}><EyeIcon aria-hidden="true"/></button>
      </div>
      <Link href={bankLink(period)} aria-label={hidden?'View bank transactions':'Club balance '+balance+', view bank transactions'} className="finance-balance-value" style={{fontSize:'min('+Math.min(11.6,118/balance.length)+'cqi, 112px)'}} data-negative={!hidden&&data.balance<0||undefined}>
        {hidden?'••••••':balance}
      </Link>
      <div className="finance-flows">
        {([['Income',data.income,ArrowDown],['Expenses',data.expenses,ArrowUp]] as const).map(([label,value,Icon])=>
          <Link key={label} href={bankLink(period)}><Icon aria-hidden="true"/><span>{label}<strong style={{fontSize:'min('+Math.min(4.1,36/Math.max(amount(data.income).length,amount(data.expenses).length))+'cqi, 38px)'}}>{amount(value)}</strong></span></Link>)}
      </div>
    </div>
  </section>;
}

function MemberPayments({data}:{data:Data}){
  const count=data.members.assessed+data.wine.assessed;
  const paid=data.members.paid+data.wine.paid;
  const fraction=count?paid/count:0;
  return <section className="glass finance-members" aria-labelledby="member-payments-title">
    <h2 id="member-payments-title">Member payments</h2>
    <div className="finance-progress" role="img" aria-label={count?paid+' of '+count+' assessed accounts paid':'No assessed accounts'}>
      {Array.from({length:10},(_,i)=><span key={i}><i style={{width:Math.min(100,Math.max(0,100*(fraction*10-i)))+'%'}}/></span>)}
    </div>
    {([['subs','Member subs',data.members,data.outstanding,Users],['wine','Wine bill',data.wine,data.wine.amountDue,Wine]] as const).map(([section,label,accounts,due,Icon])=>
      <Link className="finance-account" key={section} href={'/admin/finance/'+section}>
        <Icon className="finance-symbol" aria-hidden="true"/>
        <span>{label}<small>{accounts.assessed?accounts.paid+' of '+accounts.assessed+' paid':'No charges yet'}</small></span>
        <span className="finance-due">{amount(due)}<small>due</small></span><ChevronRight aria-hidden="true"/>
      </Link>)}
  </section>;
}

function CashFlow({months}:{months:Data['cashFlow']}){
  const [selected,select]=useState<number>();
  const current=selected===undefined?null:months[selected];
  const centsPerRand=100;
  const largest=Math.max(0,...months.flatMap(m=>[m.income,m.expenses]))/centsPerRand;
  const base=10**Math.floor(Math.log10((largest||1)/7));
  const step=([1,2,2.5,5,10].find(n=>n*base*7>=largest)??10)*base;
  const ticks=Math.max(4,Math.ceil(largest/step));
  const height=(cents:number)=>100*cents/(centsPerRand*ticks*step)+'%';
  const axis=(n:number)=>n>=1e4?new Intl.NumberFormat('en-GB',{notation:'compact',maximumFractionDigits:2}).format(n):n.toLocaleString('en-US',{maximumFractionDigits:3}).replaceAll(',',' ');
  return <section className="glass finance-cash-flow" aria-labelledby="finance-flow-title">
    <h2 id="finance-flow-title">Cash flow</h2>
    {largest===0?<p className="finance-empty">No cash flow in these six months.</p>:
    <div className="finance-chart" role="group" aria-label="Monthly income and expenses">
      <div className="finance-axis" aria-hidden="true">{Array.from({length:ticks+1},(_,i)=><span key={i}>{axis((ticks-i)*step)}</span>)}</div>
      <div className="finance-gridlines" aria-hidden="true">{Array.from({length:ticks+1},(_,i)=><i key={i}/>)}</div>
      {months.map((m,i)=><button style={{gridColumn:i+2}} type="button" key={m.month} aria-pressed={i===selected} aria-label={fullMonth(m.month)+', income '+amount(m.income,true)+', expenses '+amount(m.expenses,true)} onClick={()=>select(i===selected?undefined:i)}>
        <span className="finance-bars" aria-hidden="true"><i style={{height:height(m.income)}}/><i style={{height:height(m.expenses)}}/></span>
        <span>{shortMonth(m.month)}</span>
      </button>)}
    </div>}
    {current&&<div className="finance-chart-detail" role="status"><strong>{fullMonth(current.month)}</strong><span>Income <b>{amount(current.income,true)}</b></span><span>Expenses <b>{amount(current.expenses,true)}</b></span></div>}
  </section>;
}

function RecentActivity({rows,period}:{rows:Entry[];period:string}){
  const [detail,inspect]=useState<Entry>();
  const dialog=useRef<HTMLDialogElement>(null);
  const bank=bankLink(period);
  return <section className="glass finance-recent" aria-labelledby="finance-recent-title">
    <div className="line"><h2 id="finance-recent-title">Recent activity</h2><Link className="finance-text-link" href={bank}>View all<ArrowRight aria-hidden="true"/></Link></div>
    {!rows.length?<p className="finance-empty">No bank transactions for this period.</p>:rows.map(row=>{
      const Icon=row.category==='Member subs'?Users:row.category==='Wine bill'?Wine:row.kind==='Expense'?ShoppingCart:Wallet;
      const names=Object.values(row.names);
      const label=row.category==='Other'||row.category==='Bank'?row.note:row.category;
      const flow=row.voided||row.kind==='Opening balance'?'neutral':row.cents>0?'in':'out';
      return <button key={row.id} type="button" className="finance-activity" data-flow={flow} onClick={()=>{inspect(row);dialog.current?.showModal()}}>
        <Icon className="finance-symbol" aria-hidden="true"/>
        <span>{label||row.kind}{names.length===1?' | '+names[0]:''}<time dateTime={row.day}>{date(row.day)}</time></span>
        <b>{row.voided?'Voided':(flow==='in'?'+':'')+amount(row.cents,true)}</b>
      </button>;
    })}
    <dialog ref={dialog} className="finance-recent-detail" aria-label="Entry details" onClose={()=>inspect(undefined)} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
      {detail&&<div><div className="line"><h2>{detail.kind}</h2><button type="button" aria-label="Close" onClick={()=>dialog.current?.close()}><X aria-hidden="true"/></button></div>
        <TransactionDetails row={detail}/>
        {detail.voided&&<p>Voided</p>}
        <Link className="finance-text-link" href={bank}>View all transactions<ChevronRight aria-hidden="true"/></Link>
      </div>}
    </dialog>
  </section>;
}

export default function FinanceOverview({data,period,current}:{data:Data|null;period:string;current:string}){
  const router=useRouter();
  const [retrying,retry]=useTransition();
  return <div className="finance-overview">
    <FinanceHeader period={period} current={current}/>
    {!data?<section className="glass finance-unavailable" aria-label="Finance overview unavailable">
      <h2>Finance data unavailable</h2><p>Balances could not be loaded.</p>
      <button type="button" disabled={retrying} onClick={()=>retry(()=>router.refresh())}><RotateCw aria-hidden="true"/>{retrying?'Refreshing':'Retry'}</button>
    </section>:<>
      <Balance data={data} period={period}/>
      <div className="finance-overview-actions">
        <Link className="bank-payment" href="/admin/finance/bank?action=payment"><ArrowDown aria-hidden="true"/>Record payment</Link>
        <Link className="bank-expense" href="/admin/finance/bank?action=expense"><ArrowUp aria-hidden="true"/>Add expense</Link>
      </div>
      <div className="finance-overview-lower"><CashFlow key={period} months={data.cashFlow}/><MemberPayments data={data}/></div>
      <RecentActivity key={period} rows={data.rows} period={period}/>
    </>}
  </div>;
}
