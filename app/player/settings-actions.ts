'use server';

import {currentPlayer,services,isAdmin} from '@/lib/guardians';
import {allowAttempt,digest,firebaseRequest,sameOrigin} from '@/lib/admin-security';
import {activeMemberGrants,findMemberGrant} from '@/lib/member-session-policy';
import {clearMemberCookies} from '@/lib/member-session-store';
import {setupMailReady} from '@/lib/setup-email';

export async function readPlayerSettings(){
  const player=await currentPlayer();
  if(!player)throw Error('Sign in again');
  const user=await services().auth.getUser(player.uid);
  if(user.disabled||!user.emailVerified||user.email?.toLowerCase()!==player.email)throw Error('Account unavailable');
  const password=user.providerData.some(p=>p.providerId==='password');
  return {name:player.name,email:player.email,cellphone:player.cellphone,sessions:player.activeSessions,
    password:password?'change':user.providerData.some(p=>p.providerId==='google.com')&&setupMailReady()?'create':'unavailable'} as const;
}

export async function signOutOtherDevices(){
  if(!await sameOrigin())return false;
  const player=await currentPlayer();
  if(!player||!await allowAttempt('player-sessions:'+player.uid,8))return false;
  const {db}=services(),ref=db.doc('playerAuthIndex/'+digest(player.uid));
  return db.runTransaction(async tx=>{
    const doc=await tx.get(ref),now=Date.now();
    const current=findMemberGrant(doc.get('sessions'),player.sessionHash,now);
    if(doc.get('playerId')!==player.playerId||!current)return false;
    if(activeMemberGrants(doc.get('sessions'),now).some(s=>s.hash!==current.hash))tx.update(ref,{sessions:[current]});
    return true;
  });
}

export async function changePlayerPassword(data:FormData){
  if(!await sameOrigin())return 'invalid';
  const current=data.get('current'),password=data.get('password');
  if(typeof current!=='string'||!current||current.length>1024||typeof password!=='string'||password.length<6||password.length>128||current===password||data.get('confirmation')!==password)return 'invalid';
  const player=await currentPlayer();
  if(!player)return 'expired';
  try{
    if(await isAdmin(player.uid))return 'invalid';
    if(!await allowAttempt('player-password:'+player.uid,5))return 'limited';
    const {idToken,localId}=await firebaseRequest('signInWithPassword',{email:player.email,password:current,returnSecureToken:true});
    if(typeof idToken!=='string'||localId!==player.uid)return 'wrong';
    await firebaseRequest('update',{idToken,password,returnSecureToken:false});
  }catch(error){
    return /INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(String(error))?'wrong':'unavailable';
  }
  // A password update revokes Firebase credentials; explicitly end all app grants as well.
  // Even if cleanup fails, clear this browser's cookie and require a fresh verified sign-in.
  try{
    const {db}=services(),ref=db.doc('playerAuthIndex/'+digest(player.uid));
    await db.runTransaction(async tx=>{
      const row=await tx.get(ref);
      if(row.get('playerId')===player.playerId&&activeMemberGrants(row.get('sessions'),Date.now()).length)tx.update(ref,{sessions:[]});
    });
  }catch{/* Firebase rejects revoked credentials on the next verified request. */}
  await clearMemberCookies();
  return 'changed';
}
