import 'server-only';
import {services} from '@/lib/guardians';
import {clubResults,type EventData,type Sheet} from '@/lib/club-results';
import {matches,type Names,type Plan} from '@/lib/fixtures';
import {readTotals,type Requests} from '@/lib/match-totals';

// Only public aggregates are shared. Keep open games, session checks and ledgers uncached.
let current:{until:number;value:Promise<ReturnType<typeof clubResults>>}|undefined;
export function records(){
  if(current&&current.until>Date.now())return current.value;
  const value=readRecords().catch(error=>{
    if(current?.value===value)current=undefined;
    throw error;
  });
  current={value,until:Date.now()+10000};
  return value;
}

async function readRecords(){
  const {db}=services();
  const events=await db.collection('events').orderBy('start','desc').select('name','start','plan','deleting','revision').get();
  const names:Names={},ids=new Set<string>();
  const records:EventData[]=[];
  const requests:Requests=[];
  for(const doc of events.docs){
    const plan=doc.get('plan') as Plan;
    if(!plan||doc.get('deleting'))continue;
    const rows=await doc.ref.collection('rounds').select('started','finished','results','manual').get();
    const history:Record<number,Sheet>={};
    for(const row of rows.docs){
      const results=row.get('results')||{};
      if(!Object.keys(results).length)continue;
      history[Number(row.id)]={results,manual:row.get('manual')||{},finished:!!row.get('finished')};
      const started=row.get('started');
      const r=plan.rounds[Number(row.id)],sheet=history[Number(row.id)];
      if(started&&r)for(const m of matches(r,results,sheet.manual)){
        const key=m.key;
        if(!results[key])continue;
        const cacheKey=[doc.id,doc.get('revision'),started,key].join('/');
        requests.push({ref:doc.ref.collection('games').doc(started+'_'+key),sheet,key,m,r,cacheKey});
      }
      for(const id of plan.rounds[Number(row.id)]?.order||[])if(/^[a-f0-9-]{36}$/.test(id))ids.add(id);
    }
    records.push({name:doc.get('name'),start:doc.get('start'),plan,history});
  }
  await readTotals(db,requests);
  if(ids.size){
    const people=await db.getAll(...Array.from(ids,id=>db.collection('players').doc(id)),{fieldMask:['firstName','surname']});
    for(const p of people)if(p.exists)names[p.id]=p.get('firstName')+' '+p.get('surname');
  }
  return clubResults(records,names);
}
