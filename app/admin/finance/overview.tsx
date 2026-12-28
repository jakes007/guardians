'use client';
import {useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from '@/app/page-link';
import {ArrowDownLeft,ArrowUpRight,ChevronRight,Coins,Landmark,Plus,RotateCw,Wallet,Wine} from 'lucide-react';
import type {Entry} from '@/lib/ledger';
import type {FinanceOverview as Overview} from '@/lib/finance-dashboard';


type Data=Overview&{rows:Entry[]};
const money=(cents:number)=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(cents/100);
const shortMonth=(month:string)=>new Date(month+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});
const fullMonth=(month:string)=>new Date(month+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const date=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});

function FinanceActions(){return <div className="finance-overview-actions">
  <Link className="orange" href="/admin/finance/bank?action=payment"><ArrowDownLeft aria-hidden="true"/>Record payment</Link>
  <Link href="/admin/finance/bank?action=expense"><Plus aria-hidden="true"/>Add expense</Link>
</div>}

function MemberPayments({data}:{data:Data}){
  const {paid,outstanding,assessed}=data.members;
  const fraction=assessed?paid/assessed:0;
  const percent=assessed?Math.round(fraction*100):null;
  const circumference=2*Math.PI*48;
  return <section className="glass finance-members" aria-labelledby="member-payments-title">
    <div className="finance-overview-heading"><h2 id="member-payments-title">Member payments</h2><Coins aria-hidden="true"/></div>
    <div className="finance-member-layout">
      <div className="finance-payment-ring" role="img" aria-label={assessed?paid+' paid up, '+outstanding+' outstanding, '+assessed+' assessed subscription accounts': 'No assessed subscription accounts'}>
        <svg viewBox="0 0 116 116" aria-hidden="true">
          <circle cx="58" cy="58" r="48" fill="none" stroke="var(--finance-ring-track)" strokeWidth="11"/>
          {!!assessed&&<circle cx="58" cy="58" r="48" fill="none" stroke="var(--orange)" strokeWidth="11"/>}
          {paid>0&&<circle cx="58" cy="58" r="48" fill="none" stroke="var(--blue)" strokeWidth="11" strokeDasharray={circumference*fraction+' '+circumference} transform="rotate(-90 58 58)"/>}
        </svg>
        <div aria-hidden="true"><strong>{percent===null?'–':percent+'%'}</strong><span>Paid up</span></div>
      </div>
      <div className="finance-member-counts">
        <div><span><i className="finance-blue"/>Paid up</span><strong>{paid}</strong></div>
        <div><span><i className="finance-orange"/>Outstanding</span><strong>{outstanding}</strong></div>
        <p>{assessed?assessed+' assessed accounts':'No subs charged yet'}</p>
      </div>
    </div>
    <Link className="finance-text-link" href="/admin/finance/subs">Member subs<ChevronRight aria-hidden="true"/></Link>
  </section>
}

function CashFlow({months}:{months:Data['cashFlow']}){
  const [selected,select]=useState(months.length-1);
  const current=months[selected]||months[months.length-1];
  const largest=Math.max(1,...months.flatMap(m=>[m.income,m.expenses]));
  const any=months.some(m=>m.income||m.expenses);
  return <section className="glass finance-cash-flow" aria-labelledby="finance-flow-title">
    <div className="finance-overview-heading"><h2 id="finance-flow-title">Cash flow</h2><span>Last 6 months</span></div>
    <div className="finance-flow-legend"><span><i className="finance-blue"/>Income</span><span><i className="finance-orange"/>Expenses</span></div>
    <div className="finance-chart" role="group" aria-label="Monthly income and expenses">
      {months.map((m,i)=><button type="button" key={m.month} aria-pressed={i===selected} aria-label={fullMonth(m.month)+', income '+money(m.income)+', expenses '+money(m.expenses)} onClick={()=>select(i)}>
        <span className="finance-chart-bars" aria-hidden="true"><i className="finance-income-bar" style={{height:(m.income/largest*100)+'%'}}/><i className="finance-expense-bar" style={{height:(m.expenses/largest*100)+'%'}}/></span>
        <span className="finance-chart-month">{shortMonth(m.month)}</span>
      </button>)}
    </div>
    {!any&&<p className="finance-empty-small">No income or expenses recorded in this period.</p>}
    {current&&<div className="finance-chart-detail" role="status"><strong>{fullMonth(current.month)}</strong><span>Income <b>{money(current.income)}</b></span><span>Expenses <b>{money(current.expenses)}</b></span></div>}
  </section>
}

function RecentActivity({rows}:{rows:Entry[]}){
  return <section className="glass finance-recent" aria-labelledby="finance-recent-title">
    <div className="finance-overview-heading"><h2 id="finance-recent-title">Recent activity</h2><Link className="finance-text-link" href="/admin/finance/bank">View all<ChevronRight aria-hidden="true"/></Link></div>
    {!rows.length?<p className="finance-empty-small">No bank transactions recorded yet.</p>:<ul className="finance-list">{rows.map(row=>{
      const Icon=row.kind==='Opening balance'?Wallet:row.cents>0?ArrowDownLeft:ArrowUpRight;
      return <li key={row.id} className="finance-activity-row" data-flow={row.voided||row.kind==='Opening balance'?undefined:row.cents>0?'in':'out'}>
        <Icon aria-hidden="true"/>
        <div className="finance-activity-content"><div className="finance-activity-title"><strong>{row.note||row.kind}</strong><time dateTime={row.day}>{date(row.day)}</time></div><div className="finance-activity-detail"><span>{row.category}{Object.keys(row.names).length===1?' | '+Object.values(row.names)[0]:''}</span><b>{row.voided?'Voided':money(row.cents)}</b></div></div>
      </li>
    })}</ul>}
  </section>
}

export default function FinanceOverview({data}:{data:Data|null}){
  const router=useRouter();
  const [retrying,retry]=useTransition();
  if(!data)return <section className="glass finance-unavailable" aria-label="Finance overview unavailable">
    <h2>Finance data unavailable</h2><p>Balances could not be loaded. No amounts are shown until the ledger is available.</p>
    <button type="button" disabled={retrying} onClick={()=>retry(()=>router.refresh())}><RotateCw aria-hidden="true"/>{retrying?'Refreshing':'Retry'}</button>
    <FinanceActions/>
  </section>;
  return <div className="finance-overview">
    <div className="finance-overview-top">
      <section className="glass finance-balance" aria-labelledby="finance-balance-title">
        <img src="/guardians/guardian-folded.webp" alt="" className="finance-knight"/>
        <div className="finance-balance-content"><h2 id="finance-balance-title">Club balance</h2><strong className="finance-balance-value" data-negative={data.balance<0||undefined}>{money(data.balance)}</strong><p>{data.bankRecorded?'Recorded ledger balance | All dates':'No bank entries recorded'}</p><FinanceActions/></div>
      </section>
      <MemberPayments data={data}/>
    </div>
    <div className="finance-overview-metrics">
      <Link className="glass finance-metric" href="/admin/finance/bank"><ArrowDownLeft aria-hidden="true"/><span>Income<small>All dates</small></span><strong>{money(data.income)}</strong><ChevronRight className="finance-metric-arrow" aria-hidden="true"/></Link>
      <Link className="glass finance-metric" href="/admin/finance/bank"><ArrowUpRight aria-hidden="true"/><span>Expenses<small>All dates</small></span><strong>{money(data.expenses)}</strong><ChevronRight className="finance-metric-arrow" aria-hidden="true"/></Link>
      <Link className="glass finance-metric finance-due" href="/admin/finance/subs"><Coins aria-hidden="true"/><span>Outstanding subs<small>All dates</small></span><strong>{money(data.outstanding)}</strong><ChevronRight className="finance-metric-arrow" aria-hidden="true"/></Link>
    </div>
    <div className="finance-overview-lower"><CashFlow months={data.cashFlow}/><RecentActivity rows={data.rows}/></div>
    <nav className="finance-ledger-links" aria-label="Finance ledgers"><Link href="/admin/finance/subs"><Coins aria-hidden="true"/>Member subs<ChevronRight aria-hidden="true"/></Link><Link href="/admin/finance/wine"><Wine aria-hidden="true"/>Wine bill<ChevronRight aria-hidden="true"/></Link><Link href="/admin/finance/bank"><Landmark aria-hidden="true"/>Bank transactions<ChevronRight aria-hidden="true"/></Link></nav>
  </div>
}
