import type {Entry} from './ledger';
// Exact integer-cent rollup, plus compact searchable transaction index.
// No raw payment credentials or new public records. Source ledger is unchanged.
type Member={opening:number;charged:number;paid:number;count:number;additionalCharged?:number};
type IndexRow={id:string;day:string;created:number;category:string;kind:string;cents:number;search:string;names:Record<string,string>;voided:boolean};
type Month={bank:[number,number,number];members:Record<string,Record<string,Member>>};
export type LedgerSummary={version:1;index:Record<string,IndexRow>;months:Record<string,Month>};
export const ledgerSummaryPath='clubMeta/ledgerSummaryV1';
export const emptySummary=():LedgerSummary=>({version:1,index:{},months:{}});
export function decodeLedgerSummary(raw:unknown):LedgerSummary|undefined{const row=raw as {version?:number;payload?:string}|undefined;if(row?.version!==1||typeof row.payload!=='string')return;try{const value=JSON.parse(row.payload);return value?.version===1&&value.index&&value.months?value as LedgerSummary:undefined}catch{return}}
export function memberLedgerBalances(summary:LedgerSummary,id:string){return ['Member subs','Wine bill'].map(category=>Object.values(summary.months).reduce((n,m)=>{const p=m.members[category]?.[id];return n+(p?p.opening+p.charged-p.paid:0)},0))}
const member=():Member=>({opening:0,charged:0,paid:0,count:0});
export function adjustLedgerSummary(summary:LedgerSummary,row:Entry,direction:1|-1){
  if(direction===1){
    if(summary.index[row.id])throw Error('Duplicate ledger index');
    summary.index[row.id]={id:row.id,day:row.day,created:row.created,category:row.category,kind:row.kind,cents:row.cents,search:[row.note,row.category,row.kind,...Object.values(row.names)].join(' ').toLowerCase(),names:Object.fromEntries(Object.keys(row.shares).map(id=>[id,row.names[id]||'Former player'])),voided:row.voided};
  }else{
    if(!summary.index[row.id])throw Error('Missing ledger index');
    delete summary.index[row.id];
  }
  if(row.voided)return summary;
  const m=summary.months[row.day.slice(0,7)]??={bank:[0,0,0],members:{}};
  if(row.cents){
    const bucket=row.kind==='Opening balance'?0:row.cents>0?1:2;
    m.bank[bucket]+=direction*(bucket===2?-row.cents:row.cents);
  }
  const group=m.members[row.category]??={};
  for(const [id,cents] of Object.entries(row.shares)){
    const v=group[id]??=member();
    v.count+=direction;
    if(row.kind==='Opening balance')v.opening+=direction*cents;
    else if(cents>0){v.charged+=direction*cents;if(row.kind==='Additional charge'){v.additionalCharged=(v.additionalCharged||0)+direction*cents;if(!v.additionalCharged)delete v.additionalCharged}}
    else v.paid-=direction*cents;
    if(v.count===0)delete group[id];
    else if(v.count<0)throw Error('Ledger count mismatch');
  }
  return summary;
}
export function summarizeLedger(rows:Entry[]){const summary=emptySummary();for(const row of rows)adjustLedgerSummary(summary,row,1);return summary}
export function ledgerView(summary:LedgerSummary,section:string,period:string,query:string,page:number,names:Record<string,string>,size=24,flow:"all"|"in"|"out"="all"){
  const bank=section==='bank',category=section==='subs'?'Member subs':'Wine bill';
  const all=Object.values(summary.index).sort((a,b)=>b.day.localeCompare(a.day)||b.created-a.created||a.id.localeCompare(b.id));
  const scope=all.filter(r=>(bank?r.cents!==0:r.category===category)&&r.day.startsWith(period));
  const matching=scope.filter(r=>r.search.includes(query.trim().toLowerCase())&&(!bank||flow==="all"||(!r.voided&&r.kind!=="Opening balance"&&(flow==="in"?r.cents>0:r.cents<0))));
  const last=Math.max(0,Math.ceil(matching.length/size)-1);page=Math.max(0,Math.min(last,page));
  const people=new Map<string,Member&{id:string;name:string}>(Object.entries(names).map(([id,name])=>[id,{id,name,...member()}]));
  const former:Record<string,string>={};for(const row of scope)if(!row.voided)for(const [id,name] of Object.entries(row.names))former[id]??=name;
  let opening=0,incoming=0,spent=0;
  for(const [month,stats] of Object.entries(summary.months)){
    if(!period||month<=period){if(period&&month<period)opening+=stats.bank[0]+stats.bank[1]-stats.bank[2];else{opening+=stats.bank[0];incoming+=stats.bank[1];spent+=stats.bank[2]}}
    if(!bank&&(!period||month===period))for(const [id,v] of Object.entries(stats.members[category]||{})){
      const p=people.get(id)??{id,name:former[id]||'Former player',...member()};p.opening+=v.opening;p.charged+=v.charged;p.paid+=v.paid;p.count+=v.count;if(v.additionalCharged)p.additionalCharged=(p.additionalCharged||0)+v.additionalCharged;people.set(id,p);
    }
  }
  const members=[...people.values()].map(({count,...p})=>({...p,due:p.opening+p.charged-p.paid})).sort((a,b)=>b.due-a.due||a.name.localeCompare(b.name));
  return {ids:matching.slice(page*size,(page+1)*size).map(r=>r.id),total:matching.length,page,size,members,bankTotals:[opening,incoming,spent,opening+incoming-spent],bankOpening:Object.values(summary.index).filter(r=>r.category==='Bank'&&r.kind==='Opening balance').sort((a,b)=>b.created-a.created)[0]?.id??null,openingMembers:Object.fromEntries(Object.values(summary.index).filter(r=>!r.voided&&r.kind==='Opening balance'&&r.category===category).flatMap(r=>Object.keys(r.names).map(id=>[id,true])))};
}
export function boundedSummary(summary:LedgerSummary){return Buffer.byteLength(JSON.stringify(summary),'utf8')<=400000}
