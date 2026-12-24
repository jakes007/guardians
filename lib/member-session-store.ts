import 'server-only';
import {createHash} from 'node:crypto';
import {cookies} from 'next/headers';
import {memberCookieName,services,verifiedMemberIdentity} from './guardians';
import {activeMemberGrants,memberActivityMarker,memberIdleDeadline,touchMemberGrant} from './member-session-policy';

const digest=(value:string)=>createHash('sha256').update(value).digest('hex');
const cookieOptions={secure:true,sameSite:'lax' as const,path:'/',maxAge:0};
export async function clearMemberCookies(){
  const jar=await cookies();
  jar.set(memberCookieName,'',{...cookieOptions,httpOnly:true});
  jar.set(memberActivityMarker,'',{...cookieOptions,httpOnly:false});
}
export async function endMemberSession(){
  try{
    const identity=await verifiedMemberIdentity();
    if(identity){
      const {db}=services(),ref=db.doc('playerAuthIndex/'+digest(identity.uid));
      await db.runTransaction(async tx=>{
        const doc=await tx.get(ref),sessions=activeMemberGrants(doc.get('sessions'),Date.now());
        if(sessions.some(s=>s.hash===identity.sessionHash))tx.update(ref,{sessions:sessions.filter(s=>s.hash!==identity.sessionHash)});
      });
    }
  }catch{/* Clearing the browser cookie is safe even if revocation is unavailable. */}
  await clearMemberCookies();
}
export async function recordMemberActivity(ageMs:number){
  const identity=await verifiedMemberIdentity();
  if(!identity)return null;
  const {db}=services(),ref=db.doc('playerAuthIndex/'+digest(identity.uid));
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);
    if(typeof doc.get('playerId')!=='string')return null;
    const result=touchMemberGrant(doc.get('sessions'),identity.sessionHash,Date.now(),ageMs);
    if(!result)return null;
    if(result.changed)tx.update(ref,{sessions:result.sessions});
    return {idleExpiresAt:memberIdleDeadline(result.grant)};
  });
}
