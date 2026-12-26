import 'server-only';
import {gameStats,type Throws,type Sheet} from './club-results';
import {confirmedTotals} from './stored-match-totals';
import type {Match,Round} from './fixtures';
import type {DocumentReference,Firestore} from 'firebase-admin/firestore';

// Every admin correction/reset changes the event revision. Scoring a new game
// cannot mutate a previous result, so reuse its derived totals across polls.
const totals=new Map<string,Throws[]|null>();
export type Requests={ref:DocumentReference;sheet:Sheet;key:string;cacheKey:string;m:Match;r:Round;persisted?:unknown}[];
export async function readTotals(db:Firestore,requests:Requests){
  requests=requests.filter(({cacheKey,key,sheet,m,r,persisted})=>{
    const saved=confirmedTotals(persisted,r,m,sheet.results[key]);
    if(saved){(sheet.totals??={})[key]=saved;return false}
    const cached=totals.get(cacheKey);
    if(cached===undefined)return true;
    (sheet.totals??={})[key]=cached;
    return false;
  });
  // Only read logs for saved results. Raw actions and board tokens stay on the server.
  for(let i=0;i<requests.length;i+=64){
    const batch=requests.slice(i,i+64);
    const logs=await db.getAll(...batch.map(q=>q.ref),{fieldMask:['actions','legs']});
    logs.forEach((log,j)=>{
      const {sheet,key,m,r,cacheKey}=batch[j];
      const result=log.exists?gameStats({legs:log.get('legs'),actions:log.get('actions')},r,m,sheet.results[key]):null;
      if(totals.size>=4096)totals.clear();
      totals.set(cacheKey,result);
      (sheet.totals??={})[key]=result;
    });
  }
}
