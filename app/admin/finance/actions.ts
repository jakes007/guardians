'use server';
import {requireAdmin,services} from '@/lib/guardians';
import {sameOrigin,allowAttempt,digest} from '@/lib/admin-security';
import {allocation,clubDay,statement,editableLedgerDraft,type Draft,type Entry} from '@/lib/ledger';
import {financeOverview} from '@/lib/finance-dashboard';
import {capitalizeFinanceDescription} from '@/lib/finance-description';
import {FieldPath} from 'firebase-admin/firestore';
import {adjustLedgerSummary,boundedSummary,decodeLedgerSummary,ledgerSummaryPath,ledgerView,summarizeLedger,type LedgerSummary} from '@/lib/ledger-summary';

const valid=(id:string)=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const summaryPath=ledgerSummaryPath;
function entry(doc:FirebaseFirestore.DocumentSnapshot):Entry{
  const r=doc.data()!;
  return {id:doc.id,created:r.created,day:r.day||clubDay(r.created),kind:r.kind||(r.cents<0?'Expense':'Payment'),
    note:r.note,category:r.category,cents:r.cents,shares:r.shares||{},names:r.names||{},voided:!!r.voidedAt,...(Number.isSafeInteger(r.revision)&&r.revision>0?{revision:r.revision}:{}),...(r.kind==='Wine split'&&Number.isSafeInteger(r.wineBillCents)&&r.wineBillCents>0&&(r.wineRounding==='previous'||r.wineRounding==='next'||r.wineRounding==='custom'||r.wineRounding==='original'||r.wineRounding==='custom-per-member')?{wineBillCents:r.wineBillCents,wineRounding:r.wineRounding}:{})};
}
function getSummary(doc:FirebaseFirestore.DocumentSnapshot):LedgerSummary|undefined{
  return decodeLedgerSummary(doc.data());
}
function writeSummary(tx:FirebaseFirestore.Transaction,ref:FirebaseFirestore.DocumentReference,s:LedgerSummary){
  // Safe overflow fallback: never split or truncate financial records.
  tx.set(ref,boundedSummary(s)?{version:1,payload:JSON.stringify(s)}:{version:1,overflow:true});
}
let nameCache:{names:Record<string,string>;at:number}|undefined;
async function ledgerNames(){
  if(nameCache&&nameCache.at>Date.now()-15000)return nameCache.names;
  const players=await services().db.collection('players').select('firstName','surname').get();
  const names:Record<string,string>={};for(const p of players.docs)names[p.id]=p.get('firstName')+' '+p.get('surname');
  nameCache={names,at:Date.now()};return names;
}
async function readAccountsData(section:string,period:string,query:string,page:number,overview=false,flow:"all"|"in"|"out"="all"){
  await requireAdmin();
  if(!['all','in','out'].includes(flow)||(!['bank'].includes(section)&&flow!=='all')||!['subs','wine','bank'].includes(section)||period&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||typeof query!=='string'||query.length>240||!Number.isSafeInteger(page)||page<0)throw Error('Invalid ledger query');
  const {db}=services(),ref=db.doc(summaryPath),names=overview?{}:await ledgerNames();
  // Transaction reads both summary and selected entry documents from the same
  // database snapshot. The first access builds the exact rollup from legacy data.
  return db.runTransaction(async tx=>{
    const saved=await tx.get(ref);let summary=getSummary(saved),legacy:Entry[]|undefined;
    const ledger=db.collection('clubLedger').orderBy('created','desc');
    if(summary&&(await tx.get(ledger.count())).data().count!==Object.keys(summary.index).length)summary=undefined;
    if(!summary){legacy=(await tx.get(ledger)).docs.map(entry);summary=summarizeLedger(legacy)}
    const view=ledgerView(summary,section,period,query,page,names,overview?3:section==="bank"?7:24,flow);
    // Opening balances are reached through the original transaction history, so do not fetch the off-page entry.
    const ids=view.ids;
    const byId=new Map((legacy??(ids.length?(await tx.getAll(...ids.map(id=>db.collection('clubLedger').doc(id)))).filter(doc=>doc.exists).map(entry):[])).map(row=>[row.id,row]));
    if(view.ids.some(id=>!byId.has(id)))throw Error('Ledger summary needs reconciliation');
    if(legacy&&(!saved.get('overflow')||boundedSummary(summary)))writeSummary(tx,ref,summary);
    const {ids:_,bankOpening,...rest}=view;
    return {...rest,section,period,query,flow,rows:view.ids.map(id=>byId.get(id)!),names,bankOpening:bankOpening?byId.get(bankOpening)??null:null,...(overview?{overview:financeOverview(summary,clubDay(Date.now()),period)}:{})};
  });
}
// Quick-entry forms need only registered names, not a ledger page or rollup.
export async function financeQuickActionNames(){await requireAdmin();return ledgerNames();}
export async function accountsData(section='subs',period='',query='',page=0,flow:'all'|'in'|'out'='all'){
  return readAccountsData(section,period,query,page,false,flow);
}
export async function financeDashboardData(period=''){
  if(typeof period!=='string'||(period&&!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(period)))throw Error('Invalid finance month');
  const data=await readAccountsData('bank',period,'',0,true);
  if(!data.overview)throw Error('Finance overview needs reconciliation');
  return {...data.overview,rows:data.rows};
}
export async function accountStatement(id:string,category:string,period:string){
  await requireAdmin();
  if(!valid(id)||!['','Member subs','Wine bill'].includes(category)||period&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(period))throw Error('Invalid statement');
  const {db}=services(),docs=await db.collection('clubLedger').where(new FieldPath('shares',id),'!=',null).get();
  return statement(docs.docs.map(entry),id,category,period);
}

export async function postEntry(d:Draft){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!d||!valid(d.id)||!await allowAttempt('ledger:'+admin.uid,80))return false;
  const values=allocation(d);
  if(!values)return false;
  // A single document per opening balance also prevents concurrent duplicate imports.
  const key=d.kind==='Opening balance'?digest('opening:'+d.category+':'+(d.players[0]??'club')).slice(0,36):d.id;
  const {db}=services(),ref=db.collection('clubLedger').doc(key);
  const originalNote=d.note.trim();
  const described=d.category==='Other'||d.kind==='Additional charge';
  const note=described?capitalizeFinanceDescription(originalNote):originalNote;
  const signatureFor=(value:string)=>digest(JSON.stringify([d.day,d.kind,d.category,value,values]));
  const signature=signatureFor(note);
  return db.runTransaction(async tx=>{
    const existing=await tx.get(ref);
    if(existing.exists){
      const savedSignature=existing.get('signature'),savedNote=existing.get('note');
      // Accept an exact old-signature retry where only the description's first
      // letter differs. Never rewrite an already posted entry or its signature.
      const legacyMatch=d.category==='Other'&&typeof savedNote==='string'&&capitalizeFinanceDescription(savedNote)===note&&savedSignature===signatureFor(savedNote);
      if(existing.get('by')!==admin.uid||savedSignature!==signature&&savedSignature!==signatureFor(originalNote)&&!legacyMatch)return false;
      return {id:key,created:Number(existing.get('created')),day:d.day,kind:d.kind,category:d.category,note:String(existing.get('note')),names:existing.get('names')||{},voided:!!existing.get('voidedAt'),...values} satisfies Entry;
    }
    const summaryRef=db.doc(summaryPath),summary=getSummary(await tx.get(summaryRef));
    if(d.kind==='Opening balance'&&summary&&Object.values(summary.index).some(r=>!r.voided&&r.kind==='Opening balance'&&r.category===d.category&&(d.category==='Bank'||Object.hasOwn(r.names,d.players[0]))))return false;
    const names:Record<string,string>={};
    if(d.players.length){
      const people=await tx.getAll(...d.players.map(id=>db.doc('players/'+id)));
      for(const p of people){
        if(!p.exists)return false;
        names[p.id]=p.get('firstName')+' '+p.get('surname');
      }
    }
    const entry={created:Date.now(),day:d.day,kind:d.kind,category:d.category,note:described?note:d.kind,names,...values};
    const result={id:key,voided:false,...entry} satisfies Entry;
    if(summary){try{writeSummary(tx,summaryRef,adjustLedgerSummary(summary,result,1))}catch{tx.delete(summaryRef)}}
    tx.create(ref,{signature,by:admin.uid,...entry});
    return result;
  });
}
/** Correct one existing ledger document and its rollup in the same transaction.
 * The old snapshot is retained on that document, without another audit write. */
export async function editEntry(d:Draft,created:number,expectedRevision:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!d||!valid(d.id)||!Number.isSafeInteger(created)||!Number.isSafeInteger(expectedRevision)||expectedRevision<0||!await allowAttempt('ledger:'+admin.uid,80))return false;
  const values=allocation(d);
  if(!values||d.kind==='Wine split')return false;
  const note=d.category==='Other'||d.kind==='Additional charge'?capitalizeFinanceDescription(d.note.trim()):d.kind;
  const requestSignature=digest(JSON.stringify([d.day,d.kind,d.category,note,Object.entries(values.shares).sort(),values.cents,[...d.players].sort()]));
  const {db}=services(),ref=db.collection('clubLedger').doc(d.id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return false;
    const old=entry(doc),revision=old.revision??0;
    if(old.created!==created||old.voided||old.kind!==d.kind||old.category!==d.category||!editableLedgerDraft(old))return false;
    if(revision!==expectedRevision){
      return revision===expectedRevision+1&&doc.get('editedBy')===admin.uid&&doc.get('editSignature')===requestSignature?old:false;
    }
    if(d.kind==='Opening balance'&&JSON.stringify(Object.keys(old.shares).sort())!==JSON.stringify([...d.players].sort()))return false;
    const names:Record<string,string>={};
    const newIds=d.players.filter(id=>!Object.hasOwn(old.names,id));
    if(newIds.length){
      const people=await tx.getAll(...newIds.map(id=>db.doc('players/'+id)));
      for(const p of people){if(!p.exists)return false;names[p.id]=p.get('firstName')+' '+p.get('surname')}
    }
    for(const id of d.players)if(Object.hasOwn(old.names,id))names[id]=old.names[id];
    const next:Entry={...old,day:d.day,note,names,...values,revision:revision+1};
    if(old.day===next.day&&old.note===next.note&&old.cents===next.cents&&JSON.stringify(Object.entries(old.shares).sort())===JSON.stringify(Object.entries(next.shares).sort())&&JSON.stringify(Object.keys(old.names).sort())===JSON.stringify(Object.keys(next.names).sort()))return old;
    const history=doc.get('editHistory')??[];
    if(!Array.isArray(history))return false;
    const editHistory=[...history,{revision,at:Date.now(),by:admin.uid,day:old.day,note:old.note,cents:old.cents,shares:old.shares,names:old.names}];
    if(Buffer.byteLength(JSON.stringify(editHistory),'utf8')>300000)return false;
    const summaryRef=db.doc(summaryPath),summary=getSummary(await tx.get(summaryRef));
    if(summary){try{writeSummary(tx,summaryRef,adjustLedgerSummary(adjustLedgerSummary(summary,old,-1),next,1))}catch{tx.delete(summaryRef)}}
    tx.set(ref,{...doc.data(),day:next.day,note:next.note,cents:next.cents,shares:next.shares,names:next.names,revision:next.revision,editHistory,editedBy:admin.uid,editSignature:requestSignature,signature:digest(JSON.stringify([d.day,d.kind,d.category,note,values]))});
    return next;
  });
}
export async function deleteEntry(id:string,created:number,revision=0){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!valid(id)||!await allowAttempt('ledger:'+admin.uid,80))return false;
  const {db}=services(),ref=db.collection('clubLedger').doc(id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return true;
    if(doc.get('created')!==created||(doc.get('revision')??0)!==revision)return false;
    const summaryRef=db.doc(summaryPath),summary=getSummary(await tx.get(summaryRef));
    if(summary){try{writeSummary(tx,summaryRef,adjustLedgerSummary(summary,entry(doc),-1))}catch{tx.delete(summaryRef)}}
    tx.delete(ref);
    return true;
  });
}
