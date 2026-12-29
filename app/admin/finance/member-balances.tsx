'use client';
import {useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Eye,EyeOff,Search,X} from 'lucide-react';
import './member-balances.css';

type Member={id:string;name:string;opening:number;charged:number;additionalCharged?:number;paid:number;due:number};
export const memberAmount=(cents:number,exact=false)=>{
  const decimals=exact||cents%100!==0?2:0;
  return (cents<0?'\u2212':'')+'R '+(Math.abs(cents)/100).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}).replaceAll(',',' ');
};
export function memberMetrics(members:Member[]){
  return members.reduce((sum,p)=>{const additional=p.additionalCharged||0;sum.subs+=p.charged-additional;sum.additional+=additional;sum.paid+=p.paid;sum.outstanding+=Math.max(0,p.due);
    if(p.due>0)sum.assessed++;else if(p.opening>0||p.charged>0){sum.assessed++;sum.settled++}
    return sum
  },{subs:0,additional:0,paid:0,outstanding:0,assessed:0,settled:0});
}
export function MemberBalanceSummary({members,ready,loading}:{members:Member[];ready:boolean;loading:boolean}){
  const [hidden,hide]=useState(false),totals=memberMetrics(members);
  const amount=memberAmount(totals.outstanding,true);
  const EyeIcon=hidden?EyeOff:Eye;
  return <section className="member-balance-summary" aria-label="Member account summary" aria-busy={loading}>
    <div className="subs-knight-art" aria-hidden="true"><picture><source media="(max-width:1050px), (max-width:1366px) and (hover:none) and (pointer:coarse)" srcSet="/guardians/guardian-plumed-full.webp"/><img src="/guardians/guardian-plumed-640.webp" alt=""/></picture></div>
    <div className="subs-hero-content">
      <div className="subs-hero-heading"><h2>Outstanding</h2><button type="button" aria-label={hidden?'Show summary amounts':'Hide summary amounts'} aria-pressed={hidden} onClick={()=>hide(!hidden)}><EyeIcon aria-hidden="true"/></button></div>
      <strong className="subs-outstanding numeric-data" style={{'--subs-amount-size':Math.min(11.6,118/amount.length)+'cqi',fontSize:'min(var(--subs-amount-size), 124px)'} as React.CSSProperties}>{!ready?'\u2014':hidden?'\u2022\u2022\u2022\u2022\u2022\u2022':amount}</strong>
      <div className="subs-hero-metrics">{([['Subs',totals.subs],['Additional',totals.additional],['Paid',totals.paid]] as const).map(([label,value])=><div key={label} data-tone={label==='Paid'?'paid':undefined}><span>{label}</span><strong className="numeric-data">{!ready?'\u2014':hidden?'\u2022\u2022\u2022\u2022':memberAmount(value)}</strong></div>)}</div>
    </div>
  </section>;
}
const PAGE_SIZE=5;
export function MemberBalances({members,ready,onStatement}:{members:Member[];ready:boolean;onStatement:(id:string)=>void}){
  const [query,search]=useState(''),[requestedPage,setPage]=useState(0);
  const field=useRef<HTMLInputElement>(null);
  const totals=memberMetrics(members);
  const filtered=members.filter(p=>p.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const page=Math.min(requestedPage,Math.max(0,Math.ceil(filtered.length/PAGE_SIZE)-1));
  const onPage=filtered.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE);
  const fraction=totals.assessed?totals.settled/totals.assessed:0;
  return <article className="glass member-balances-panel" aria-busy={!ready}>
    <div className="member-balances-heading"><h2>Member balances</h2><label className="member-balances-search"><Search aria-hidden="true"/><input ref={field} aria-label="Search members" placeholder="Search members" value={query} onChange={e=>{search(e.target.value);setPage(0)}} maxLength={240}/>{query&&<button type="button" aria-label="Clear member search" onClick={()=>{search('');setPage(0);field.current?.focus()}}><X aria-hidden="true"/></button>}</label></div>
    <div className="member-payment-progress">
      <div className="member-progress-track" role="progressbar" aria-label="Assessed member accounts paid" aria-valuemin={0} aria-valuemax={Math.max(1,totals.assessed)} aria-valuenow={totals.settled}><span style={{width:(fraction*100)+'%'}}/></div>
      <span>{ready?(totals.assessed?totals.settled+' of '+totals.assessed+' paid':'No charges yet'):'Loading'}</span>
    </div>
    {!onPage.length?<p className="member-empty">{!ready?'Loading member balances.':query?'No matching members.':'No members found.'}</p>:
      <table className="member-balances-table" role="table" aria-label="Member balances">
        <thead role="rowgroup"><tr role="row">{['Player','Opening','Subs','Extra','Paid','Due'].map(label=><th role="columnheader" scope="col" key={label}>{label}</th>)}<th scope="col"><span className="member-visually-hidden">Statement</span></th></tr></thead>
        <tbody role="rowgroup">{onPage.map(p=>{
          const additional=p.additionalCharged||0;
          const values=[['Opening',p.opening],['Subs',p.charged-additional],['Extra',additional],['Paid',p.paid]] as const;
          const tone=p.due>0?'outstanding':p.due<0?'credit':p.opening||p.charged||p.paid?'settled':'none';
          return <tr role="row" key={p.id}>
            <th role="rowheader" scope="row"><button type="button" onClick={()=>onStatement(p.id)} aria-label={'View statement for '+p.name}>{p.name}</button></th>
            {values.map(([label,cents])=><td role="cell" key={label} data-value={label==='Paid'?'paid':undefined}><span aria-hidden="true" className="member-cell-caption">{label}</span><strong className="numeric-data">{memberAmount(cents)}</strong></td>)}
            <td role="cell" className="member-balance-due" data-tone={tone}><span className="member-balance-status">{p.due>0?'Due':p.due<0?'Credit':tone==='settled'?'Settled':'No balance'}</span><strong className="numeric-data">{p.due<0&&<span className="member-credit-prefix">Credit </span>}{memberAmount(Math.abs(p.due))}</strong></td>
            <td className="member-statement-cell"><button type="button" onClick={()=>onStatement(p.id)} aria-label={'Open statement for '+p.name}><ChevronRight aria-hidden="true"/></button></td>
          </tr>;
        })}</tbody>
      </table>}
    <div className="member-page-controls" aria-label="Member balance pages"><span aria-live="polite">{filtered.length?page*PAGE_SIZE+1+' to '+Math.min(filtered.length,(page+1)*PAGE_SIZE)+' of '+filtered.length:'0 members'}</span><button aria-label="Previous member page" disabled={page===0} onClick={()=>setPage(page-1)}><ChevronLeft/></button><button aria-label="Next member page" disabled={(page+1)*PAGE_SIZE>=filtered.length} onClick={()=>setPage(page+1)}><ChevronRight/></button></div>
  </article>;
}
