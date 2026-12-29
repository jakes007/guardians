import type {LedgerSummary} from './ledger-summary';

export type CashFlowMonth={month:string;income:number;expenses:number};
export type PaymentCounts={paid:number;outstanding:number;assessed:number};
export type FinanceOverview={
  balance:number;income:number;expenses:number;bankRecorded:boolean;
  outstanding:number;members:PaymentCounts;wine:PaymentCounts&{amountDue:number};
  cashFlow:CashFlowMonth[];
};

// Monthly income and expenses cover the selected month only. Carry prior
// bank activity and per-member balances forward through that month's close.
// Counts reflect assessed subscription accounts, not uncharged registrations.
export function financeOverview(summary:LedgerSummary,today:string,period=''):FinanceOverview{
  let opening=0,income=0,expenses=0;
  type Account={opening:number;charged:number;paid:number};
  const dues={subs:new Map<string,Account>(),wine:new Map<string,Account>()};
  for(const [month,m] of Object.entries(summary.months)){
    if(period&&month>period)continue;
    opening+=m.bank[0];
    if(period&&month<period)opening+=m.bank[1]-m.bank[2];
    else{income+=m.bank[1];expenses+=m.bank[2]}
    for(const [category,accounts] of [['Member subs',dues.subs],['Wine bill',dues.wine]] as const){
      for(const [id,p] of Object.entries(m.members[category]||{})){
        const v=accounts.get(id)||{opening:0,charged:0,paid:0};
        v.opening+=p.opening;v.charged+=p.charged;v.paid+=p.paid;accounts.set(id,v);
      }
    }
  }
  function paymentCounts(accounts:Map<string,Account>){
    let amountDue=0,paid=0,unpaid=0;
    for(const p of accounts.values()){
      const balance=p.opening+p.charged-p.paid;
      amountDue+=Math.max(0,balance);
      if(balance>0)unpaid++;
      else if(p.opening>0||p.charged>0)paid++;
    }
    return {amountDue,paid,outstanding:unpaid,assessed:paid+unpaid};
  }
  const {amountDue:outstanding,...members}=paymentCounts(dues.subs),wine=paymentCounts(dues.wine);
  const [y,m]=(period||today).split('-').map(Number);
  const cashFlow=Array.from({length:6},(_,i)=>{
    const month=new Date(Date.UTC(y,m-1+i-5,1)).toISOString().slice(0,7);
    const bank=summary.months[month]?.bank;
    return {month,income:bank?.[1]||0,expenses:bank?.[2]||0};
  });
  return {balance:opening+income-expenses,income,expenses,bankRecorded:Object.values(summary.index).some(row=>!row.voided&&row.cents!==0&&(!period||row.day.slice(0,7)<=period)),
    outstanding,members,wine,cashFlow};
}
