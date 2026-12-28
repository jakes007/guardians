'use client';

import {ArrowDownLeft,ChevronRight,Coins,ReceiptText,Wallet} from 'lucide-react';
import {money} from './transaction-row';
import './member-balances.css';

type Member={id:string;name:string;opening:number;charged:number;additionalCharged?:number;paid:number;due:number};
const metrics=(members:Member[])=>{
  const values=members.reduce((sum,p)=>{const additional=p.additionalCharged||0;return [sum[0]+p.charged-additional,sum[1]+additional,sum[2]+p.paid,sum[3]+Math.max(0,p.due)]},[0,0,0,0]);
  return [
    {label:'Subscriptions',icon:Coins,value:values[0],tone:'subs'},
    {label:'Additional charges',icon:ReceiptText,value:values[1],tone:'additional'},
    {label:'Paid',icon:ArrowDownLeft,value:values[2],tone:'paid'},
    {label:'Outstanding',icon:Wallet,value:values[3],tone:'outstanding'},
  ];
};
export function MemberBalanceSummary({members,ready,loading}:{members:Member[];ready:boolean;loading:boolean}){
  return <section className="member-balance-summary" aria-label="Member account summary" aria-busy={loading}>
    {metrics(members).map(({label,icon:Icon,value,tone})=><div className="member-metric" data-tone={tone} key={label}>
      <span className="member-metric-label"><Icon aria-hidden="true"/>{label}</span><strong className="numeric-data">{ready?money(value):'—'}</strong>
    </div>)}
  </section>;
}
export function MemberBalances({members,ready,onStatement}:{members:Member[];ready:boolean;onStatement:(id:string)=>void}){
  return <article className="glass member-balances-panel">
    <div className="member-balances-heading"><h2>Member balances</h2><span>{ready?members.length+' '+(members.length===1?'member':'members'):'—'}</span></div>
    {!members.length?<p>{ready?'No members found':'Loading member balances.'}</p>:
      <table className="member-balances-table" role="table" aria-label="Member balances">
        <thead role="rowgroup"><tr role="row">{['Player','Opening','Subscriptions','Additional','Paid','Balance'].map(label=><th role="columnheader" scope="col" key={label}>{label}</th>)}</tr></thead>
        <tbody role="rowgroup">{members.map(p=>{
          const additional=p.additionalCharged||0;
          const values=[['Opening',p.opening],['Subscriptions',p.charged-additional],['Additional',additional],['Paid',p.paid]] as const;
          const tone=p.due>0?'outstanding':p.due<0?'credit':p.opening||p.charged||p.paid?'settled':'none';
          return <tr role="row" key={p.id}>
            <th role="rowheader" scope="row"><button type="button" onClick={()=>onStatement(p.id)} aria-label={'View statement for '+p.name}><span>{p.name}</span><ChevronRight aria-hidden="true"/></button></th>
            {values.map(([label,cents])=><td role="cell" key={label} data-value={label==='Paid'?'paid':label==='Additional'?'additional':undefined}><span aria-hidden="true" className="member-cell-caption">{label}</span><strong className="numeric-data">{money(cents)}</strong></td>)}
            <td role="cell" className="member-balance-due" data-tone={tone}><span className="member-balance-status">{p.due>0?'Due':p.due<0?'Credit':tone==='settled'?'Settled':'No balance'}</span><strong className="numeric-data">{money(Math.abs(p.due))}</strong></td>
          </tr>;
        })}</tbody>
      </table>}
  </article>;
}
