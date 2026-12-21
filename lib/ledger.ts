export const accounts=['Member subs','Wine bill','Other'] as const;
export const operations=['Opening balance','Payment','Expense','Subscription','Wine split'] as const;
export type Operation=typeof operations[number];
export type Entry={id:string;created:number;day:string;category:string;kind:string;note:string;cents:number;shares:Record<string,number>;names:Record<string,string>;voided:boolean};
export type Draft={id:string;kind:Operation;category:string;note:string;day:string;amount:string;players:string[];credit?:boolean;paidByClub:boolean};
export function clubDay(time:number){
  return new Date(time+7200000).toISOString().slice(0,10);
}
export function allocation(d:Draft){
  if(!operations.includes(d.kind)||!(accounts.some(x=>x===d.category)||(d.kind==='Opening balance'&&d.category==='Bank'))||!Array.isArray(d.players)||
    d.players.length>200||new Set(d.players).size!==d.players.length||
    d.players.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))||
    typeof d.amount!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(d.amount)||
    typeof d.note!=='string'||d.note.length>100||d.category==='Other'&&!d.note.trim()||
    !/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!Number.isFinite(Date.parse(d.day))||
    new Date(d.day).toISOString().slice(0,10)!==d.day)return null;
  const n=d.players.length,total=Math.round(Number(d.amount)*100),shares:Record<string,number>={};
  if(total<=0)return null;
  if(d.kind==='Opening balance'){
    if(d.category==='Bank')return n===0&&typeof d.credit==='boolean'?{shares,cents:d.credit?-total:total}:null;
    if(n!==1||d.category==='Other'||typeof d.credit!=='boolean')return null;
    shares[d.players[0]]=d.credit?-total:total;
    return {shares,cents:0};
  }
  if(d.kind==='Wine split'){
    if(!n||total<n||d.category!=='Wine bill'||typeof d.paidByClub!=='boolean')return null;
    d.players.forEach((id,i)=>shares[id]=Math.floor(total/n)+Number(i<total%n));
    return {shares,cents:d.paidByClub?-total:0};
  }
  if(d.kind==='Subscription'){
    if(!n||d.category!=='Member subs')return null;
    d.players.forEach(id=>shares[id]=total);
    return {shares,cents:0};
  }
  if(d.kind==='Payment'&&d.category!=='Other'){
    if(n!==1)return null;
    shares[d.players[0]]=-total;
  }else if(n&&!(d.kind==='Payment'&&d.category==='Other'&&n===1))return null;
  return {shares,cents:d.kind==='Payment'?total:-total};
}

export function balances(rows:Entry[],names:Record<string,string>){
  const people=new Map(Object.entries(names).map(([id,name])=>[id,{id,name,opening:0,charged:0,paid:0}]));
  for(const row of rows)if(!row.voided)for(const [id,n] of Object.entries(row.shares)){
    const p=people.get(id)||{id,name:row.names[id]||'Former player',opening:0,charged:0,paid:0};
    if(row.kind==='Opening balance')p.opening+=n;else if(n>0)p.charged+=n;else p.paid-=n;
    people.set(id,p);
  }
  return [...people.values()].map(p=>({...p,due:p.opening+p.charged-p.paid})).sort((a,b)=>b.due-a.due||a.name.localeCompare(b.name));
}

export function statement(rows:Entry[],id:string,category:string,period:string){
  let opening=0,charges=0,payments=0;
  const items=rows.filter(r=>!r.voided&&Object.hasOwn(r.shares,id)&&(!category||r.category===category))
    .sort((a,b)=>Number(b.kind==='Opening balance')-Number(a.kind==='Opening balance')||a.day.localeCompare(b.day)||a.created-b.created||a.id.localeCompare(b.id))
    .flatMap(entry=>{
      const value=entry.shares[id];
      if(entry.kind==='Opening balance'){
        if(!period||entry.day.slice(0,7)<=period)opening+=value;
        return [];
      }
      if(period&&entry.day.slice(0,7)<period)opening+=value;
      if(!entry.day.startsWith(period))return [];
      if(value>0)charges+=value;
      else payments-=value;
      return [{entry,value,balance:opening+charges-payments}];
    });
  return {opening,charges,payments,closing:opening+charges-payments,items};
}

export function bankTotals(rows:Entry[],period:string){
  let opening=0,incoming=0,spent=0;
  for(const row of rows){
    if(row.voided||!row.cents)continue;
    const month=row.day.slice(0,7);
    if(period&&month>period)continue;
    if(row.kind==='Opening balance'||(period&&month<period))opening+=row.cents;
    else if(row.cents>0)incoming+=row.cents;
    else spent-=row.cents;
  }
  return [opening,incoming,spent,opening+incoming-spent];
}
