'use server';
import {requireAdmin,services} from '@/lib/guardians';
import {sameOrigin,allowAttempt,digest} from '@/lib/admin-security';
import {allocation,clubDay,statement,type Draft,type Entry} from '@/lib/ledger';
import {financeOverview} from '@/lib/finance-dashboard';
import {capitalizeFinanceDescription} from '@/lib/finance-description';
import {FieldPath} from 'firebase-admin/firestore';
import {adjustLedgerSummary,boundedSummary,decodeLedgerSummary,ledgerSummaryPath,ledgerView,summarizeLedger,type LedgerSummary} from '@/lib/ledger-summary';

const valid=(id:string)=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id);
const summaryPath=ledgerSummaryPath;
function entry(doc:FirebaseFirestore.DocumentSnapshot):Entry{
  const r=doc.data()!;
  return {id:doc.id,created:r.created,day:r.day||clubDay(r.created),kind:r.kind||(r.cents<0?'Expense':'Payment'),
    note:r.note,category:r.category,cents:r.cents,shares:r.shares||{},names:r.names||{},voided:!!r.voidedAt,...(r.kind==='Wine split'&&Number.isSafeInteger(r.wineBillCents)&&r.wineBillCents>0&&(r.wineRounding==='previous'||r.wineRounding==='next'||r.wineRounding==='custom'||r.wineRounding==='original'||r.wineRounding==='custom-per-member')?{wineBillCents:r.wineBillCents,wineRounding:r.wineRounding}:{})};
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
async function readAccountsData(section:string,period:string,query:string,page:number,overview=false){
  await requireAdmin();
  if(!['subs','wine','bank'].includes(section)||period&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||typeof query!=='string'||query.length>240||!Number.isSafeInteger(page)||page<0)throw Error('Invalid ledger query');
  const {db}=services(),ref=db.doc(summaryPath),names=overview?{}:await ledgerNames();
  // Transaction reads both summary and selected entry documents from the same
  // database snapshot. The first access builds the exact rollup from legacy data.
  return db.runTransaction(async tx=>{
    const saved=await tx.get(ref);let summary=getSummary(saved),legacy:Entry[]|undefined;
    const ledger=db.collection('clubLedger').orderBy('created','desc');
    if(summary&&(await tx.get(ledger.count())).data().count!==Object.keys(summary.index).length)summary=undefined;
    if(!summary){legacy=(await tx.get(ledger)).docs.map(entry);summary=summarizeLedger(legacy)}
    const view=ledgerView(summary,section,period,query,page,names,overview?6:24);
    const ids=[...new Set([...view.ids,...(!overview&&section==='bank'&&view.bankOpening?[view.bankOpening]:[])])];
    const byId=new Map((legacy??(ids.length?(await tx.getAll(...ids.map(id=>db.collection('clubLedger').doc(id)))).filter(doc=>doc.exists).map(entry):[])).map(row=>[row.id,row]));
    if(view.ids.some(id=>!byId.has(id)))throw Error('Ledger summary needs reconciliation');
    if(legacy&&(!saved.get('overflow')||boundedSummary(summary)))writeSummary(tx,ref,summary);
    const {ids:_,bankOpening,...rest}=view;
    return {...rest,section,period,query,rows:view.ids.map(id=>byId.get(id)!),names,bankOpening:bankOpening?byId.get(bankOpening)??null:null,...(overview?{overview:financeOverview(summary,clubDay(Date.now()))}:{})};
  });
}
export async function accountsData(section='subs',period='',query='',page=0){
  return readAccountsData(section,period,query,page);
}
export async function financeDashboardData(){
  const data=await readAccountsData('bank','','',0,true);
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
  const note=d.category==='Other'?capitalizeFinanceDescription(originalNote):originalNote;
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
    const entry={created:Date.now(),day:d.day,kind:d.kind,category:d.category,note:d.category==='Other'?note:d.kind,names,...values};
    const result={id:key,voided:false,...entry} satisfies Entry;
    if(summary){try{writeSummary(tx,summaryRef,adjustLedgerSummary(summary,result,1))}catch{tx.delete(summaryRef)}}
    tx.create(ref,{signature,by:admin.uid,...entry});
    return result;
  });
}
export async function deleteEntry(id:string,created:number){
  const admin=await requireAdmin();
  if(!await sameOrigin()||!valid(id)||!await allowAttempt('ledger:'+admin.uid,80))return false;
  const {db}=services(),ref=db.collection('clubLedger').doc(id);
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(!doc.exists)return true;
    if(doc.get('created')!==created)return false;
    const summaryRef=db.doc(summaryPath),summary=getSummary(await tx.get(summaryRef));
    if(summary){try{writeSummary(tx,summaryRef,adjustLedgerSummary(summary,entry(doc),-1))}catch{tx.delete(summaryRef)}}
    tx.delete(ref);
    return true;
  });
}
