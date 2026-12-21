'use server';
import {currentPlayer,requireAdmin,services} from '@/lib/guardians';
import {clubDay} from '@/lib/ledger';

export async function clubStatement(){
  if(!await currentPlayer())await requireAdmin();
  const docs=await services().db.collection('clubLedger').where('cents','!=',0)
    .select('cents','created','day','kind','category','note','voidedAt').get();
  return docs.docs.flatMap(doc=>{
    const cents=Number(doc.get('cents')),created=Number(doc.get('created'));
    if(!Number.isSafeInteger(cents)||!cents||doc.get('voidedAt'))return [];
    const category=String(doc.get('category')||'Other');
    const label=category==='Other'?String(doc.get('note')||'Other'):category+' | '+String(doc.get('kind')||(cents>0?'Payment':'Expense'));
    return [{day:String(doc.get('day')||clubDay(created)),created,category:label,cents,opening:false}];
  }).sort((a,b)=>a.day.localeCompare(b.day)||a.created-b.created);
}
