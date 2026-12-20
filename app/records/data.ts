import 'server-only';
import {services} from '@/lib/guardians';
import {clubResults,type EventData,type Sheet} from '@/lib/club-results';
import type {Names,Plan} from '@/lib/fixtures';

export async function records(){
  const {db}=services();
  const events=await db.collection('events').orderBy('start','desc').select('name','start','plan','deleting').get();
  const names:Names={},ids=new Set<string>();
  const records:EventData[]=[];
  for(const doc of events.docs){
    const plan=doc.get('plan') as Plan;
    if(!plan||doc.get('deleting'))continue;
    const rows=await doc.ref.collection('rounds').select('finished','results','manual').get();
    const history:Record<number,Sheet>={};
    for(const row of rows.docs){
      const results=row.get('results')||{};
      if(!Object.keys(results).length)continue;
      history[Number(row.id)]={results,manual:row.get('manual')||{},finished:!!row.get('finished')};
      for(const id of plan.rounds[Number(row.id)]?.order||[])if(/^[a-f0-9-]{36}$/.test(id))ids.add(id);
    }
    records.push({name:doc.get('name'),start:doc.get('start'),plan,history});
  }
  if(ids.size){
    const people=await db.getAll(...Array.from(ids,id=>db.collection('players').doc(id)),{fieldMask:['firstName','surname']});
    for(const p of people)if(p.exists)names[p.id]=p.get('firstName')+' '+p.get('surname');
  }
  return clubResults(records,names);
}
