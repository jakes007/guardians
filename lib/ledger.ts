export const accounts=['Member subs','Wine bill','Other'] as const;
export const operations=['Opening balance','Payment','Expense','Subscription','Additional charge','Wine split'] as const;
export type Operation=typeof operations[number];
export type WineRoundingMode='previous'|'next'|'custom'|'original'|'custom-per-member';
export type Entry={id:string;created:number;day:string;category:string;kind:string;note:string;cents:number;shares:Record<string,number>;names:Record<string,string>;voided:boolean;revision?:number;wineBillCents?:number;wineRounding?:WineRoundingMode};
export type Draft={id:string;kind:Operation;category:string;note:string;day:string;amount:string;players:string[];credit?:boolean;paidByClub:boolean;wineRounding?:WineRoundingMode;wineCustomTotal?:string;wineCustomPerMember?:string};
export function clubDay(time:number){
  return new Date(time+7200000).toISOString().slice(0,10);
}
/** Exact cents; no floating-point conversion of decimal money. */
export function amountCents(value:unknown):number|null{
  if(typeof value!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(value))return null;
  const [rands,cents='']=value.split('.');
  return Number(rands)*100+Number(cents.padEnd(2,'0'));
}
export const wineRoundingModes=['previous','next','custom','original','custom-per-member'] as const;
export type WineRoundingChoice={mode:WineRoundingMode;perPerson:number;charged:number;difference:number;enabled:boolean};
/** Round the equal rational share itself, before any cent remainder is allocated.
 * The previous and next multiples of R10 are equal for an exact share. */
export function roundWineShare(totalCents:number,members:number,mode:WineRoundingMode):number|null{
  if(!Number.isSafeInteger(totalCents)||totalCents<0||totalCents>999999999||!Number.isInteger(members)||members<1||members>200||(mode!=='previous'&&mode!=='next'))return null;
  const batch=members*1000,previous=Math.floor(totalCents/batch);
  return 1000*(mode==='next'&&totalCents%batch!==0?previous+1:previous);
}
export function wineRoundingOptions(amount:unknown,members:number){
  const supplierCents=amountCents(amount);
  if(supplierCents===null||supplierCents<=0||supplierCents<members||!Number.isInteger(members)||members<1||members>200)return null;
  const choices:WineRoundingChoice[]=(['previous','next'] as const).map(mode=>{
    const perPerson=roundWineShare(supplierCents,members,mode)!;
    const charged=perPerson*members;
    return {mode,perPerson,charged,difference:charged-supplierCents,enabled:perPerson>0};
  });
  return {supplierCents,exact:choices[0].perPerson===choices[1].perPerson,choices};
}
/** Custom total is the exact amount to collect, not a change to the supplier bill.
 * Allocate any indivisible cent remainder by stable member ID; all shares differ
 * by at most one cent, and the UI displays each actual allocation before save. */
export function wineCustomOption(amount:unknown,members:number,customTotal:unknown){
  const source=wineRoundingOptions(amount,members),charged=amountCents(customTotal);
  if(!source||charged===null||charged<members)return null;
  return {perPerson:Math.floor(charged/members),remainder:charged%members,charged,difference:charged-source.supplierCents};
}
/** New custom entry is a per-member charge; the old custom-total mode remains
 * distinct so historic records and a stale client's retries cannot change meaning. */
export function wineCustomPerMemberOption(amount:unknown,members:number,value:unknown){
  const source=wineRoundingOptions(amount,members),perPerson=amountCents(value);
  if(!source||perPerson===null||perPerson<=0)return null;
  const charged=perPerson*members;
  if(charged>999999999)return null;
  return {perPerson,charged,difference:charged-source.supplierCents};
}
export function wineEntryAmounts(row:Pick<Entry,'kind'|'shares'|'cents'|'wineBillCents'|'wineRounding'>){
  if(row.kind!=='Wine split')return null;
  const charged=Object.values(row.shares).reduce((sum,value)=>sum+value,0);
  const recorded=Number.isSafeInteger(row.wineBillCents)&&row.wineBillCents!>0&&wineRoundingModes.includes(row.wineRounding!);
  const supplierCents=recorded?row.wineBillCents!:(row.cents<0?-row.cents:charged);
  return {supplierCents,charged,difference:charged-supplierCents,mode:recorded?row.wineRounding:undefined};
}
export function allocation(d:Draft){
  if(!operations.includes(d.kind)||!(accounts.some(x=>x===d.category)||(d.kind==='Opening balance'&&d.category==='Bank'))||!Array.isArray(d.players)||
    d.players.length>200||new Set(d.players).size!==d.players.length||
    d.players.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id))||
    typeof d.amount!=='string'||!/^\d{1,7}(\.\d{1,2})?$/.test(d.amount)||
    typeof d.note!=='string'||d.note.length>100||(d.category==='Other'||d.kind==='Additional charge')&&!d.note.trim()||
    !/^\d{4}-\d{2}-\d{2}$/.test(d.day)||!Number.isFinite(Date.parse(d.day))||
    new Date(d.day).toISOString().slice(0,10)!==d.day)return null;
  const n=d.players.length,total=amountCents(d.amount)!,shares:Record<string,number>={};
  if(total<=0)return null;
  if(d.kind==='Opening balance'){
    if(d.category==='Bank')return n===0&&typeof d.credit==='boolean'?{shares,cents:d.credit?-total:total}:null;
    if(n!==1||d.category==='Other'||typeof d.credit!=='boolean')return null;
    shares[d.players[0]]=d.credit?-total:total;
    return {shares,cents:0};
  }
  if(d.kind==='Wine split'){
    if(!n||total<n||d.category!=='Wine bill'||typeof d.paidByClub!=='boolean')return null;
    if(d.wineRounding==='custom-per-member'){
      const custom=wineCustomPerMemberOption(d.amount,n,d.wineCustomPerMember);
      if(!custom)return null;
      [...d.players].sort().forEach(id=>shares[id]=custom.perPerson);
      return {shares,cents:d.paidByClub?-total:0,wineBillCents:total,wineRounding:d.wineRounding};
    }
    if(d.wineRounding==='custom'||d.wineRounding==='original'){
      const custom=wineCustomOption(d.amount,n,d.wineRounding==='original'?d.amount:d.wineCustomTotal);
      if(!custom)return null;
      [...d.players].sort().forEach((id,i)=>shares[id]=custom.perPerson+Number(i<custom.remainder));
      return {shares,cents:d.paidByClub?-total:0,wineBillCents:total,wineRounding:d.wineRounding};
    }
    const selected=wineRoundingOptions(d.amount,n)?.choices.find(option=>option.mode===d.wineRounding);
    if(!selected?.enabled)return null;
    d.players.forEach(id=>shares[id]=selected.perPerson);
    return {shares,cents:d.paidByClub?-total:0,wineBillCents:total,wineRounding:selected.mode};
  }
  if(d.kind==='Subscription'||d.kind==='Additional charge'){
    if(!n||d.category!=='Member subs'||(d.kind==='Additional charge'&&total*n>999999999))return null;
    (d.kind==='Additional charge'?[...d.players].sort():d.players).forEach(id=>shares[id]=total);
    return {shares,cents:0};
  }
  if(d.kind==='Payment'&&d.category!=='Other'){
    if(n!==1)return null;
    shares[d.players[0]]=-total;
  }else if(n&&!(d.kind==='Payment'&&d.category==='Other'&&n===1))return null;
  return {shares,cents:d.kind==='Payment'?total:-total};
}

/** Reuse the existing entry form only where it can represent the saved entry exactly.
 * Opening balances retain their original account/member identity. */
export function editableLedgerDraft(row:Entry):Draft|null{
  if(row.voided||row.kind==='Wine split'||!operations.includes(row.kind as Operation))return null;
  const ids=Object.keys(row.shares),players=row.category==='Other'&&row.kind==='Payment'?Object.keys(row.names):ids;
  const amount=Math.abs(row.cents||Object.values(row.shares)[0]||0);
  const draft:Draft={id:row.id,kind:row.kind as Operation,category:row.category,day:row.day,note:row.category==='Other'||row.kind==='Additional charge'?row.note:'',amount:(amount/100).toFixed(2),players,credit:row.kind==='Opening balance'&&(row.cents||Object.values(row.shares)[0]||0)<0,paidByClub:false};
  const values=allocation(draft);
  if(!values||values.cents!==row.cents||JSON.stringify(Object.entries(values.shares).sort())!==JSON.stringify(Object.entries(row.shares).sort()))return null;
  return draft;
}

export function balances(rows:Entry[],names:Record<string,string>){
  const people=new Map<string,{id:string;name:string;opening:number;charged:number;paid:number;additionalCharged?:number}>(Object.entries(names).map(([id,name])=>[id,{id,name,opening:0,charged:0,paid:0}]));
  for(const row of rows)if(!row.voided)for(const [id,n] of Object.entries(row.shares)){
    const p=people.get(id)||{id,name:row.names[id]||'Former player',opening:0,charged:0,paid:0};
    if(row.kind==='Opening balance')p.opening+=n;else if(n>0){p.charged+=n;if(row.kind==='Additional charge')p.additionalCharged=(p.additionalCharged||0)+n}else p.paid-=n;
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
