export type Recipient={id:string;name:string;link:string};
export type Source={kind:"player"|"club"|"fixture";id:string;player?:string};
export type Notice={source?:Source;key:string;title:string;message:string;push:boolean;to:Pick<Recipient,'id'|'link'>[]};
// Device provider payloads have a small byte limit. Full text stays in the inbox.
export function noticeDeviceAlert(notice:Pick<Notice,'key'|'title'|'message'|'source'>,unread?:number){
  const financial=notice.source?.kind==='player'||notice.source?.kind==='club';
  const result={type:'guardians-notice',title:financial?'Guardians':notice.title.trim(),
    body:financial?'You have a new club update.':notice.message.trim(),tag:'guardians-'+notice.key,
    branded:!financial,...(typeof unread==='number'&&Number.isSafeInteger(unread)&&unread>=0?{unread}:{})};
  const chars=Array.from(result.body),encoder=new TextEncoder();
  while(encoder.encode(JSON.stringify(result)).byteLength>3000&&chars.length){
    chars.splice(Math.max(0,chars.length-32));
    result.body=chars.join('')+'…';
  }
  return result;
}
export function validNotice(v:Notice){
  return !!v&&(v.source===undefined||!!v.source&&["player","club","fixture"].includes(v.source.kind)&&typeof v.source.id==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(v.source.id))&&typeof v.key==='string'&&/^[a-f0-9-]{36}$/.test(v.key)&&
    typeof v.title==='string'&&!!v.title.trim()&&v.title.length<=120&&
    typeof v.message==='string'&&!!v.message.trim()&&v.message.length<=1000&&
    typeof v.push==='boolean'&&Array.isArray(v.to)&&v.to.length>0&&v.to.length<=150&&
    v.to.every(p=>p&&typeof p.id==='string'&&/^[a-f0-9-]{36}$/.test(p.id)&&typeof p.link==='string'&&/^[a-f0-9]{64}$/.test(p.link))&&
    (v.source?.kind!=='player'||(v.to.length===1&&v.to[0].id===v.source.player))&&
    new Set(v.to.map(p=>p.id)).size===v.to.length;
}
