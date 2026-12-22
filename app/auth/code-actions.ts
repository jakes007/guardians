'use server';

import {cookies,headers} from 'next/headers';
import {allowAttempt,digest,sameOrigin,secureCookie} from '@/lib/admin-security';
import {services,isAdmin} from '@/lib/guardians';
import {issueCode,verifySetup,consumeSetup,setupNonce,setupLifetime} from '@/lib/password-code';
import {login} from '../admin/actions';
import {sendSetupEmail,setupMailReady} from '@/lib/setup-email';

const cookie='__Host-guardians-setup';
const options={...secureCookie,maxAge:setupLifetime/1000};
const normalize=(input:string)=>String(input).trim().toLowerCase();

async function eligible(email:string){
  const {auth,db}=services();
  const index=await db.doc('playerEmailIndex/'+digest(email)).get();
  const id=index.get('playerId');
  if(typeof id!=='string')return null;
  const player=await db.doc('players/'+id).get();
  if(!player.exists||player.get('emailNormalized')!==email||player.get('resetUid'))return null;
  const user=await auth.getUserByEmail(email).catch(error=>{
    if(error.code==='auth/user-not-found')return null;
    throw error;
  });
  if(!user || user.disabled || !user.emailVerified || user.email?.toLowerCase()!==email ||
    !user.providerData.some(p=>p.providerId==='google.com') ||
    user.providerData.some(p=>p.providerId==='password') ||
    (player.get('authUid') && player.get('authUid')!==user.uid) || await isAdmin(user.uid))return null;
  const reverse=await db.doc('playerAuthIndex/'+digest(user.uid)).get();
  if(reverse.exists && reverse.get('playerId')!==id)return null;
  return user.uid;
}

export async function requestCode(input:string){
  try{
    const email=normalize(input);
    if(!setupMailReady()||!await sameOrigin()||email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return false;
    const ip=(await headers()).get('x-vercel-forwarded-for')||'local';
    const id=digest(email);
    if(!await allowAttempt('setup-mail-ip:'+ip,12)||!await allowAttempt('setup-mail:'+id,3))return false;
    const nonce=setupNonce();
    const uid=await eligible(email);
    if(uid){
      const code=await issueCode(services().db,id,uid,nonce);
      if(!code)return false;
      await sendSetupEmail(email,code);
    }
    (await cookies()).set(cookie,nonce,options);
    return true;
  }catch{return false}
}

export async function checkCode(input:string,code:string){
  try{
    if(!await sameOrigin()||typeof code!=='string'||!/^\d{6}$/.test(code))return false;
    const jar=await cookies();
    const nonce=jar.get(cookie)?.value;
    if(!nonce||nonce.includes('.'))return false;
    const ip=(await headers()).get('x-vercel-forwarded-for')||'local';
    if(!await allowAttempt('setup-check-ip:'+ip,40))return false;
    const grant=await verifySetup(services().db,digest(normalize(input)),nonce,code);
    if(!grant)return false;
    jar.set(cookie,nonce+'.'+grant,options);
    return true;
  }catch{return false}
}

export async function addPassword(data:FormData){
  try{
    const email=normalize(String(data.get('email')));
    const password=data.get('password');
    if(!await sameOrigin()||typeof password!=='string'||password.length<6||password.length>128||
      data.get('confirmPassword')!==password)return 'invalid';
    const jar=await cookies();
    const [nonce,grant]=(jar.get(cookie)?.value||'').split('.');
    if(!nonce||!grant)return 'expired';
    const uid=await eligible(email);
    const {db,auth}=services();
    if(!uid||!await consumeSetup(db,digest(email),nonce,grant,uid))return 'expired';
    jar.delete(cookie);
    await auth.updateUser(uid,{password});
    return await login(data)==='player'?'player':'signin';
  }catch{return 'unavailable'}
}
