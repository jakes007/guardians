'use client';
import {useEffect,useRef,useState,useTransition} from 'react';
import {useRouter} from 'next/navigation';
import Link from '@/app/page-link';
import {ArrowDownLeft,ArrowUpRight,ChevronRight,Coins,Landmark,Plus,RotateCw,Wine,X} from 'lucide-react';
import type {Entry} from '@/lib/ledger';
import {TransactionRow,TransactionDetails,money} from './transaction-row';
import type {FinanceOverview as Overview} from '@/lib/finance-dashboard';


type Data=Overview&{rows:Entry[]};
const shortMonth=(month:string)=>new Date(month+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'short',timeZone:'UTC'});
const fullMonth=(month:string)=>new Date(month+'-01T12:00:00Z').toLocaleDateString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});

function FinanceActions(){return <div className="finance-overview-actions">
  <Link className="bank-payment" href="/admin/finance/bank?action=payment"><ArrowDownLeft aria-hidden="true"/>Record payment</Link>
  <Link className="bank-expense" href="/admin/finance/bank?action=expense"><Plus aria-hidden="true"/>Add expense</Link>
</div>}

const paymentTabs=[['subs','Member subs'],['wine','Wine bill'],['bank','Finance']] as const;
type PaymentTab=typeof paymentTabs[number][0];
function MemberPayments({data}:{data:Data}){
  const [tab,select]=useState<PaymentTab>('subs');
  const bank=tab==='bank',wine=tab==='wine',accounts=wine?data.wine:data.members;
  const {paid,outstanding,assessed}=accounts;
  const first=bank?data.income:paid,second=bank?data.expenses:outstanding;
  const total=bank?data.income+data.expenses:assessed;
  const fraction=total?first/total:0;
  const percent=total?Math.round(fraction*100):null;
  const firstLabel=bank?'Income':'Paid up',secondLabel=bank?'Expenses':'Outstanding';
  const firstValue=bank?money(first):String(first),secondValue=bank?money(second):String(second);
  const title=bank?'Bank cash flow':wine?'Wine bill':'Member payments';
  const Icon=bank?Landmark:wine?Wine:Coins;
  const description=bank?firstValue+' income, '+secondValue+' expenses, excluding opening balance':assessed?paid+' paid up, '+outstanding+' outstanding, '+assessed+' assessed '+(wine?'wine':'member')+' accounts':'No assessed '+(wine?'wine':'member')+' accounts';
  const footnote=bank?(total?'Net cash flow '+money(data.income-data.expenses):'No income or expenses recorded'):assessed?assessed+' assessed accounts'+(wine?' | Due '+money(data.wine.amountDue):''):(wine?'No wine charges yet':'No subs charged yet');
  const circumference=2*Math.PI*48;
  return <section className="glass finance-members" aria-labelledby="member-payments-title">
    <div className="finance-overview-heading"><h2 id="member-payments-title">{title}</h2><Icon aria-hidden="true"/></div>
    <div className="finance-member-links" role="group" aria-label="Finance overview graph">{paymentTabs.map(([key,label])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>select(key)}>{label}</button>)}</div>
    <div className="finance-member-layout">
      <div className="finance-payment-ring" role="img" aria-label={description}>
        <svg viewBox="0 0 116 116" aria-hidden="true">
          <circle cx="58" cy="58" r="48" fill="none" stroke="var(--finance-ring-track)" strokeWidth="11"/>
          {!!total&&<circle cx="58" cy="58" r="48" fill="none" stroke={bank?"#ff8b91":"var(--orange)"} strokeWidth="11"/>}
          {first>0&&<circle cx="58" cy="58" r="48" fill="none" stroke={bank?"#72dfbb":"var(--blue)"} strokeWidth="11" strokeDasharray={circumference*fraction+' '+circumference} transform="rotate(-90 58 58)"/>}
        </svg>
        <div aria-hidden="true"><strong>{percent===null?'-':percent+'%'}</strong><span>{bank?'Income share':'Paid up'}</span></div>
      </div>
      <div className="finance-member-counts" data-money={bank||undefined} aria-live="polite">
        <div><span><i className={bank?"finance-green":"finance-blue"}/>{firstLabel}</span><strong>{firstValue}</strong></div>
        <div><span><i className={bank?"finance-red":"finance-orange"}/>{secondLabel}</span><strong>{secondValue}</strong></div>
        <p>{footnote}</p>
      </div>
    </div>
    <Link className="finance-text-link finance-member-details" href={'/admin/finance/'+tab}>View details<ChevronRight aria-hidden="true"/></Link>
  </section>
}
function CashFlow({months}:{months:Data['cashFlow']}){
  const [selected,select]=useState(months.length-1);
  const current=months[selected]||months[months.length-1];
  const largest=Math.max(1,...months.flatMap(m=>[m.income,m.expenses]));
  const any=months.some(m=>m.income||m.expenses);
  return <section className="glass finance-cash-flow" aria-labelledby="finance-flow-title">
    <div className="finance-overview-heading"><h2 id="finance-flow-title">Cash flow</h2><span>Last 6 months</span></div>
    <div className="finance-flow-legend"><span><i className="finance-green"/>Income</span><span><i className="finance-red"/>Expenses</span></div>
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
  const [detail,inspect]=useState<Entry>();
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    if(detail){if(!dialog.current?.open)dialog.current?.showModal()}
    else dialog.current?.close();
  },[detail]);
  const close=()=>inspect(undefined);
  return <section className="glass finance-recent" aria-labelledby="finance-recent-title">
    <div className="finance-overview-heading"><h2 id="finance-recent-title">Recent activity</h2><Link className="finance-text-link" href="/admin/finance/bank">View all<ChevronRight aria-hidden="true"/></Link></div>
    {!rows.length?<p className="finance-empty-small">No bank transactions recorded yet.</p>:<div className="finance-recent-rows">{rows.map(row=><TransactionRow key={row.id} row={row} bank onInspect={inspect}/>)}</div>}
    <dialog ref={dialog} className="finance-recent-detail" aria-label="Entry details" onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===dialog.current)close()}}>
      {detail&&<div><div className="line"><h2>{detail.kind}</h2><button type="button" aria-label="Close" onClick={close}><X aria-hidden="true"/></button></div>
        <TransactionDetails row={detail}/>
        {detail.voided&&<p>Voided</p>}
        <Link className="finance-text-link" href="/admin/finance/bank" onClick={close}>View all transactions<ChevronRight aria-hidden="true"/></Link>
      </div>}
    </dialog>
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
        <div className="finance-knight-art" aria-hidden="true"><img src="/guardians/guardian-plumed-640.webp" alt="" className="finance-knight"/></div>
        <div className="finance-balance-content"><div className="finance-balance-heading"><h2 id="finance-balance-title">Club balance</h2><Link className="finance-balance-link" href="/admin/finance/bank" prefetch={false} aria-label="View finance" title="View finance"><ChevronRight aria-hidden="true"/></Link></div><strong className="finance-balance-value" data-negative={data.balance<0||undefined}>{money(data.balance)}</strong><p>{data.bankRecorded?'Recorded ledger balance | All dates':'No bank entries recorded'}</p></div>
      </section>
    <div className="finance-overview-metrics">
      <Link className="glass finance-metric finance-income" href="/admin/finance/bank"><ArrowDownLeft aria-hidden="true"/><span>Income<small>All dates</small></span><strong>{money(data.income)}</strong><ChevronRight className="finance-metric-arrow" aria-hidden="true"/></Link>
      <Link className="glass finance-metric finance-expense" href="/admin/finance/bank"><ArrowUpRight aria-hidden="true"/><span>Expenses<small>All dates</small></span><strong>{money(data.expenses)}</strong><ChevronRight className="finance-metric-arrow" aria-hidden="true"/></Link>
      <Link className="glass finance-metric finance-due" href="/admin/finance/subs"><Coins aria-hidden="true"/><span>Member outstanding<small>All dates</small></span><strong>{money(data.outstanding)}</strong><ChevronRight className="finance-metric-arrow" aria-hidden="true"/></Link>
    </div>
    </div>
    <FinanceActions/>
    <div className="finance-overview-lower"><CashFlow months={data.cashFlow}/><MemberPayments data={data}/></div>
    <RecentActivity rows={data.rows}/>
  </div>
}
