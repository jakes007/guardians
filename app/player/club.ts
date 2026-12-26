'use server';
import {currentPlayer,requireAdmin,requirePlayer,services} from '@/lib/guardians';
import {clubDay} from '@/lib/ledger';

export async function myStatement(){const member=await requirePlayer();const {readPlayerLedger}=await import('./data');return readPlayerLedger(services().db,member.playerId)}

export async function clubStatement(){
  if(!await currentPlayer())await requireAdmin();
  const docs=await services().db.collection('clubLedger').where('cents','!=',0)
    .select('cents','created','day','kind','category','note','names','voidedAt').get();
  return docs.docs.flatMap(doc=>{
    const cents=Number(doc.get('cents')),created=Number(doc.get('created'));
    if(!Number.isSafeInteger(cents)||!cents||doc.get('voidedAt'))return [];
    const category=String(doc.get('category')||'Other');
    const purpose=category==='Other'?String(doc.get('note')||'Other'):category;
    const payer=cents>0?Object.values(doc.get('names')||{}).find(name=>typeof name==='string'&&name.trim()):null;
    const label=payer?payer+' | '+purpose:category==='Other'?purpose:purpose+' | '+String(doc.get('kind')||(cents>0?'Payment':'Expense'));
    return [{day:String(doc.get('day')||clubDay(created)),created,category:label,cents,opening:doc.get('kind')==='Opening balance'}];
  }).sort((a,b)=>a.day.localeCompare(b.day)||a.created-b.created);
}
