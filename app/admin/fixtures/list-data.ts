'use server';
import {FieldPath} from 'firebase-admin/firestore';
import {requireAdmin,services} from '@/lib/guardians';
export type EventRow={id:string;name:string;start:string;status:string;format:string;participantType?:string};
export type FixtureCursor={start:string;id:string};
export type FixturePage={rows:EventRow[];total:number;next:FixtureCursor|null};
const size=12;
const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'});
function dateLabel(start:string){const date=new Date(start.slice(0,10)+'T00:00:00Z');return Number.isFinite(+date)?dateFormat.format(date):start}
function row(doc:FirebaseFirestore.QueryDocumentSnapshot):EventRow{return {id:doc.id,name:String(doc.get('name')),start:String(doc.get('start')),status:String(doc.get('status')),format:String(doc.get('format')),participantType:doc.get('participantType')||'Singles'}}
let catalog:{rows:EventRow[];until:number}|undefined;
export async function fixturePage(status='All',query='',cursor:FixtureCursor|null=null):Promise<FixturePage>{
  await requireAdmin();
  if(!['All','Live','Draft','Round complete'].includes(status)||typeof query!=='string'||query.length>240||cursor&&(typeof cursor.start!=='string'||cursor.start.length>30||!/^[a-f0-9]{64}$/.test(cursor.id)))throw Error('Invalid fixtures query');
  const base=services().db.collection('events').orderBy('start','desc').orderBy(FieldPath.documentId(),'desc');
  const ordered=base.select('name','start','status','format','participantType');
  const term=query.trim().toLowerCase();
  let rows:EventRow[],total:number;
  if(status==='All'&&!term){
    const [page,count]=await Promise.all([(cursor?ordered.startAfter(cursor.start,cursor.id):ordered).limit(size+1).get(),base.count().get()]);
    rows=page.docs.map(row);total=count.data().count;
  }else{
    // Exact legacy substring/date search, no additional composite index needed.
    if(!catalog||catalog.until<Date.now())catalog={rows:(await ordered.get()).docs.map(row),until:Date.now()+10000};
    const matching=catalog.rows.filter(e=>(status==='All'||e.status===status)&&[e.name,e.start,dateLabel(e.start),e.format,e.participantType].join(' ').toLowerCase().includes(term));
    total=matching.length;
    const start=cursor?matching.findIndex(e=>e.id===cursor.id&&e.start===cursor.start)+1:0;
    rows=matching.slice(start,start+size+1);
  }
  const page=rows.slice(0,size),last=page.at(-1);
  return {rows:page,total,next:rows.length>size&&last?{start:last.start,id:last.id}:null};
}
