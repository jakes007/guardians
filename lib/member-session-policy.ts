// Member sessions are distinct from admin sessions and password-protected scoring boards.
export const memberSessionLimit=2;
export const memberSessionLifetimeMs=2*60*60*1000;
export const memberIdleMs=30*60*1000;
export const memberTouchMs=2*60*1000;
export const memberActivityMarker='__Host-guardians-member-active';
export type MemberGrant={hash:string;createdAt:number;expiresAt:number;lastActiveAt:number;touchedAt:number};
export function parseMemberCookie(cookie:string|undefined){
  if(!cookie)return null;
  const parts=cookie.split('~'),[token,grant]=parts;
  return token&&grant&&parts.length===2&&/^[A-Za-z0-9_-]{43}$/.test(grant)?{token,grant}:null;
}
function validGrant(v:unknown):v is MemberGrant{
  if(!v||typeof v!=='object')return false;
  const s=v as MemberGrant;
  return typeof s.hash==='string'&&/^[a-f0-9]{64}$/.test(s.hash)&&[s.createdAt,s.expiresAt,s.lastActiveAt,s.touchedAt].every(n=>Number.isSafeInteger(n)&&n>0)&&s.createdAt<=s.lastActiveAt&&s.lastActiveAt<=s.touchedAt&&s.touchedAt<s.expiresAt&&s.expiresAt<=s.createdAt+memberSessionLifetimeMs;
}
export function activeMemberGrants(value:unknown,now:number):MemberGrant[]{
  return Array.isArray(value)?value.filter((s):s is MemberGrant=>validGrant(s)&&s.expiresAt>now&&s.lastActiveAt+memberIdleMs>now):[];
}
export function findMemberGrant(value:unknown,hash:string,now:number){
  return activeMemberGrants(value,now).find(s=>s.hash===hash);
}
export function memberIdleDeadline(grant:MemberGrant){return Math.min(grant.expiresAt,grant.lastActiveAt+memberIdleMs)}
export function registerMemberGrant(value:unknown,grant:MemberGrant,previousHash:string|undefined,now:number){
  const previous=activeMemberGrants(value,now).filter(s=>s.hash!==grant.hash&&s.hash!==previousHash);
  previous.sort((a,b)=>a.createdAt-b.createdAt||a.hash.localeCompare(b.hash));
  return [...previous.slice(-(memberSessionLimit-1)),grant];
}
export function touchMemberGrant(value:unknown,hash:string,now:number,ageMs:number){
  if(!Number.isSafeInteger(ageMs)||ageMs<0||ageMs>memberTouchMs+5000)return null;
  const sessions=activeMemberGrants(value,now);
  const grant=sessions.find(s=>s.hash===hash);
  if(!grant)return null;
  const at=Math.max(grant.lastActiveAt,now-ageMs);
  if(at<=grant.lastActiveAt||now-grant.touchedAt<memberTouchMs)return {grant,changed:false,sessions};
  const next={...grant,lastActiveAt:at,touchedAt:now};
  return {grant:next,changed:true,sessions:sessions.map(s=>s.hash===hash?next:s)};
}
