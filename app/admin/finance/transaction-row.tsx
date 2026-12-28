'use client';
import {ArrowDownLeft,ArrowUpRight,ChevronRight,Coins,Wallet,Wine} from 'lucide-react';
import type {Entry} from '@/lib/ledger';
import './transaction-row.css';

export const money=(value:number)=>new Intl.NumberFormat('en-ZA',{style:'currency',currency:'ZAR'}).format(value/100);
export const date=(value:string)=>new Date(value+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
export const amount=(row:Entry)=>row.cents||Object.values(row.shares).reduce((sum,value)=>sum+value,0);

// The ledger and overview deliberately share the same label, grid, states and hit target.
export function TransactionRow({row:r,bank,wine=false,onInspect}:{row:Entry;bank:boolean;wine?:boolean;onInspect:(row:Entry)=>void}){
  const Icon=bank&&r.kind==='Opening balance'?Wallet:r.cents<0?ArrowUpRight:r.cents>0?ArrowDownLeft:wine?Wine:Coins;
  return <button type="button" className="book-row" data-flow={r.voided||!bank||r.kind==='Opening balance'?undefined:r.cents>0?'in':'out'} onClick={()=>onInspect(r)}>
    <Icon aria-hidden="true"/>
    <span className="book-row-heading"><span className="book-row-name">{r.note}</span><time dateTime={r.day} className="book-row-date numeric-data">{date(r.day)}</time></span>
    <small className="book-row-details">{bank?r.category:r.kind}{Object.keys(r.names).length===1?' | '+Object.values(r.names)[0]:''}</small>
    <b className={r.cents>0?'paid':''}>{r.voided?'Voided':!bank&&amount(r)<0?'Credit '+money(-amount(r)):money(amount(r))}</b><ChevronRight aria-hidden="true"/>
  </button>
}

// A recent-activity detail is read-only; regular ledger retains its member statement actions.
export function TransactionDetails({row,onMember}:{row:Entry;onMember?:(id:string)=>void}){
  return <>
    <strong>{row.note}</strong><span>{date(row.day)} | {row.category}</span>
    <strong>{money(amount(row))}</strong>
    {Object.entries(row.shares).map(([id,value])=>onMember?
      <button key={id} className="line entry-share" onClick={()=>onMember(id)}><span>{row.names[id]}</span><b>{money(Math.abs(value))}</b><ChevronRight aria-hidden="true"/></button>:
      <div key={id} className="line entry-share"><span>{row.names[id]}</span><b>{money(Math.abs(value))}</b></div>)}
  </>;
}
