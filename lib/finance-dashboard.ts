import type {LedgerSummary} from './ledger-summary';

export type CashFlowMonth={month:string;income:number;expenses:number};
export type FinanceOverview={
  balance:number;income:number;expenses:number;bankRecorded:boolean;
  outstanding:number;members:{paid:number;outstanding:number;assessed:number};
  cashFlow:CashFlowMonth[];
};

// Same authoritative all-date integer-cent totals as the bank ledger.
// Counts reflect assessed subscription accounts, not uncharged registrations.
export function financeOverview(summary:LedgerSummary,today:string):FinanceOverview{
  let opening=0,income=0,expenses=0;
  const due=new Map<string,{opening:number;charged:number;paid:number}>();
  for(const m of Object.values(summary.months)){
    opening+=m.bank[0];income+=m.bank[1];expenses+=m.bank[2];
    for(const [id,p] of Object.entries(m.members['Member subs']||{})){
      const v=due.get(id)||{opening:0,charged:0,paid:0};
      v.opening+=p.opening;v.charged+=p.charged;v.paid+=p.paid;due.set(id,v);
    }
  }
  let outstanding=0,paid=0,unpaid=0;
  for(const p of due.values()){
    const balance=p.opening+p.charged-p.paid;
    outstanding+=Math.max(0,balance);
    if(balance>0)unpaid++;
    else if(p.opening>0||p.charged>0)paid++;
  }
  const [y,m]=today.split('-').map(Number);
  const cashFlow=Array.from({length:6},(_,i)=>{
    const month=new Date(Date.UTC(y,m-1+i-5,1)).toISOString().slice(0,7);
    const bank=summary.months[month]?.bank;
    return {month,income:bank?.[1]||0,expenses:bank?.[2]||0};
  });
  return {balance:opening+income-expenses,income,expenses,bankRecorded:Object.values(summary.index).some(row=>!row.voided&&row.cents!==0),
    outstanding,members:{paid,outstanding:unpaid,assessed:paid+unpaid},cashFlow};
}
