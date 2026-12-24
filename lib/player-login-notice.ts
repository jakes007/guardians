import {validLoginTime} from './player-login';
export const loginNoticeWindowMs=120_000;
export const loginNoticeEvent='guardians-player-login';
export type PlayerLoginNotice={id:string;name:string;at:number};
export function readLoginNotices(docs:readonly Pick<FirebaseFirestore.QueryDocumentSnapshot,'id'|'get'>[],since:number){
  return docs.flatMap(doc=>{
    const at=doc.get('lastLoginAt');
    if(!doc.get('authUid')||!validLoginTime(at)||at<=since)return [];
    const name=[doc.get('firstName'),doc.get('surname')].filter(value=>typeof value==='string'&&value.trim()).join(' ').trim();
    return name?[{id:doc.id,name:name.slice(0,121),at}]:[];
  });
}
export function loginNoticeKey(notice:PlayerLoginNotice){return notice.id+':'+notice.at}
export function acceptLoginNotices(value:unknown,since:number,seen:Map<string,number>,now=Date.now()):PlayerLoginNotice[]{
  if(!Array.isArray(value))return [];
  for(const [key,at] of seen)if(at<now-loginNoticeWindowMs)seen.delete(key);
  const accepted:PlayerLoginNotice[]=[];
  for(const item of value){
    if(!item||typeof item.id!=='string'||typeof item.name!=='string'||!item.name.trim()||!validLoginTime(item.at)||item.at<=since||item.at<now-loginNoticeWindowMs||item.at>now+60_000)continue;
    const notice={id:item.id,name:item.name.trim().slice(0,121),at:item.at};
    const key=loginNoticeKey(notice);
    if(seen.has(key))continue;
    seen.set(key,notice.at);accepted.push(notice);
  }
  return accepted.sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
}
