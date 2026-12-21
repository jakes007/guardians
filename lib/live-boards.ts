import {createHash} from 'node:crypto';
import {services} from '@/lib/guardians';
import {matches,type Names,type Plan} from './fixtures';
import {newGame,routes,tally,type Game} from './scoring';

function connected(station:FirebaseFirestore.DocumentSnapshot|undefined,salt:string,now:number){
  return !!station&&!!salt&&station.get('seen')>now-45000&&station.get('expires')>now&&station.get('salt')===salt;
}

// Landing page needs only a presence flag, never the round or its players.
export async function hasConnectedBoard(){
  const docs=await services().db.collection('events').where('status','==','Live')
    .select('boards','secret.salt').get();
  for(const doc of docs.docs){
    const stations=await doc.ref.collection('stations').select('seen','expires','salt').get();
    if(stations.docs.some(s=>doc.get('boards')?.includes(Number(s.id))&&connected(s,doc.get('secret.salt'),Date.now())))return true;
  }
  return false;
}

// Share simultaneous reads, never retain station credentials or game commands.
let loading:Promise<Awaited<ReturnType<typeof readFeed>>>|undefined;
export function boardFeed(){
  return loading??=readFeed().finally(()=>{loading=undefined});
}
const playerLabels=new Map<string,{name:string;until:number}>();
async function readFeed(){
  const db=services().db;
  const events=await db.collection('events').where('status','==','Live').select('plan','active','start','secret.salt').get();
  return Promise.all(events.docs.map(async doc=>{
    const plan:Plan=doc.get('plan'),index=doc.get('active');
    const r=plan.rounds[index];
    const [round,stations]=await Promise.all([
      doc.ref.collection('rounds').doc(String(index)).get(),
      doc.ref.collection('stations').select('seen','expires','salt').get()
    ]);
    const claims:Record<string,{board:number;paused?:boolean;game?:Game}>=round.get('claims')||{};
    const manual=round.get('manual')||{},results=round.get('results')||{};
    const last=round.get('lastResult')||{};
    const prefix=createHash('sha256').update(doc.id+'-'+index+'-'+round.get('started')).digest('hex').slice(0,20)+'-';
    const list=matches(r,results,manual);
    const names:Names={...plan.guests};
    const active=list.filter(m=>claims[m.key]?.board);
    const occupied=new Set(active.flatMap(m=>[m.a,m.b]));
    const waiting=list.filter(m=>m.a&&m.b&&!results[m.key]&&!claims[m.key]?.board);
    const queued=waiting.filter(m=>!occupied.has(m.a)&&!occupied.has(m.b))
      .sort((a,b)=>a.number-b.number).slice(0,3);
    const recent=list.filter(m=>Object.values(last).includes(m.key)&&results[m.key]);
    const ids=[...new Set([...active,...recent,...queued].flatMap(m=>[m.a,m.b]).filter(id=>id&&!names[id]))];
    const missing=ids.filter(id=>{
      const cached=playerLabels.get(id);
      if(!cached||cached.until<=Date.now())return true;
      names[id]=cached.name;
      return false;
    });
    if(missing.length){
      const players=await db.getAll(...missing.map(id=>db.doc('players/'+id)),{fieldMask:['firstName','surname']});
      for(const p of players){
        names[p.id]=p.exists?p.get('firstName')+' '+p.get('surname'):'Removed player';
        if(playerLabels.size>=256)playerLabels.clear();
        playerLabels.set(p.id,{name:names[p.id],until:Date.now()+60000});
      }
    }
    const upcoming=queued.map(m=>({label:m.label,number:m.number,players:[names[m.a],names[m.b]]}));
    const boards=plan.boards.map(board=>{
      const station=stations.docs.find(d=>d.id===String(board));
      const online=connected(station,doc.get('secret')?.salt,Date.now());
      const match=active.find(m=>claims[m.key].board===board);
      const game=match&&(claims[match.key].game||newGame());
      const score=match&&game?tally(game,r,match):null;
      const final=results[last[board]];
      const previous=list.find(m=>m.key===last[board]);
      const lastGame=final&&previous?{players:[names[previous.a],names[previous.b]],id:prefix+last[board],legs:[final.a,final.b],left:round.get('lastRemaining')?.[board] as number[]|undefined}:null;
      const detail=match&&game&&score?{
        paused:!!claims[match.key].paused,roundId:prefix,id:prefix+match.key,game:r.game,best:score.rule.best,limit:score.rule.legs,
        turn:score.winner<0?(game.starter+score.rows.length)%2:-1,
        averages:score.averages,rows:score.rows,checkout:game.checkout,
        finish:score.left.map(left=>Object.values(routes(left,r.doubleIn&&left===r.game))[0]?.join('  ·  ')||''),
        finished:score.finished
      }:null;
      return {board,online,detail,lastGame,players:match?[names[match.a],names[match.b]]:[],
        left:score?.left||[r.game,r.game],legs:score?.legs||[0,0]};
    });
    return {id:doc.id,name:plan.name,roundId:prefix,start:String(doc.get('start')),remaining:waiting.length,upcoming,boards};
  }));
}

export async function spectatorFeed(){
  return (await boardFeed()).map(event=>({
    name:event.name,roundId:event.roundId,start:event.start,upcoming:event.upcoming,remaining:event.remaining,
    boards:event.boards.map(({board,online,players,left,legs,detail,lastGame})=>({
      board,online,players,left,legs,detail,lastGame
    }))
  }));
}

export type Feed=Awaited<ReturnType<typeof spectatorFeed>>;
