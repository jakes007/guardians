import {createHmac, randomBytes, randomInt, timingSafeEqual} from 'node:crypto';
import type {Firestore} from 'firebase-admin/firestore';

export const setupLifetime = 600_000;
export const setupNonce = () => randomBytes(32).toString('base64url');

function signature(emailId:string,nonce:string,value:string){
  const key=Buffer.from(process.env.GUARDIANS_OAUTH_KEY || '', 'base64');
  if(key.length!==32)throw Error('Setup unavailable');
  return createHmac('sha256',key).update(['guardians-password-v1',emailId,nonce,value].join(':')).digest();
}

export async function issueCode(db:Firestore,emailId:string,uid:string,nonce:string){
  const code=String(randomInt(1000000)).padStart(6,'0');
  const ref=db.doc('passwordSetup/'+emailId);
  const accepted=await db.runTransaction(async tx=>{
    const old=await tx.get(ref);
    const now=Date.now();
    if(old.get('issuedAt')>now-60_000)return false;
    tx.set(ref,{uid,nonce,issuedAt:now,expiresAt:now+setupLifetime,attempts:0,
      hash:signature(emailId,nonce,code).toString('hex')});
    return true;
  });
  return accepted?code:null;
}

// Spend the code atomically and exchange it for a short-lived, browser-bound grant.
export async function verifySetup(db:Firestore,emailId:string,nonce:string,code:string){
  if(!/^\d{6}$/.test(code))return null;
  const ref=db.doc('passwordSetup/'+emailId);
  const grant=setupNonce();
  return db.runTransaction(async tx=>{
    const row=await tx.get(ref);
    if(!row.exists || row.get('nonce')!==nonce || row.get('expiresAt')<=Date.now() ||
       row.get('attempts')>=5 || !row.get('hash'))return null;
    if(!timingSafeEqual(signature(emailId,nonce,code),Buffer.from(row.get('hash'),'hex'))){
      tx.update(ref,{attempts:row.get('attempts')+1});
      return null;
    }
    tx.set(ref,{uid:row.get('uid'),nonce,issuedAt:row.get('issuedAt'),expiresAt:row.get('expiresAt'),
      proof:signature(emailId,nonce,grant).toString('hex')});
    return grant;
  });
}

export async function consumeSetup(db:Firestore,emailId:string,nonce:string,grant:string,uid:string){
  const ref=db.doc('passwordSetup/'+emailId);
  return db.runTransaction(async tx=>{
    const row=await tx.get(ref);
    if(!row.exists || row.get('uid')!==uid || row.get('nonce')!==nonce ||
       row.get('expiresAt')<=Date.now() || !row.get('proof') ||
       !timingSafeEqual(signature(emailId,nonce,grant),Buffer.from(row.get('proof'),'hex')))return false;
    tx.delete(ref);
    return true;
  });
}
