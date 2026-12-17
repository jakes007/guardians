'use server';

import { timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { authenticator } from 'otplib';
import QRCode from 'qrcode';
import { services } from '@/lib/guardians';
import { allowAttempt, decrypt, digest, encrypt, finishVerification, pendingName, sameOrigin, secureCookie } from '@/lib/admin-security';

const setupCookie = '__Host-guardians-setup';

async function pending(){
  if (!await sameOrigin()) return null;
  const session = (await cookies()).get(pendingName)?.value;
  if (!session) return null;
  const identity = await services().auth.verifySessionCookie(session,true);
  if (Date.now()/1000 - identity.auth_time > 300) return null;
  const role = await services().db.doc('admins/'+identity.uid).get();
  if (role.get('active') !== true) return null;
  return {identity,session,role};
}

export async function enroll(key:string){
  try {
    const request = await pending();
    if (!request || typeof key !== 'string' || key.length > 128 || request.role.get('mfaSecret')) return null;
    if (!await allowAttempt('mfa:' + request.identity.uid, 8)) return null;
    const expected = request.role.get('setupKeyHash');
    if (typeof expected !== 'string' || expected.length !== 64 ||
        !timingSafeEqual(Buffer.from(expected),Buffer.from(digest(key.trim())))) return null;
    const secret = authenticator.generateSecret(20);
    const uri = authenticator.keyuri(request.identity.email || 'Administrator','Guardians Dart Club',secret);
    (await cookies()).set(setupCookie,encrypt(JSON.stringify({secret,binding:digest(request.session),keyHash:expected})),{...secureCookie,maxAge:300});
    return {secret,qr:await QRCode.toDataURL(uri,{margin:2,width:220})};
  } catch { return null; }
}

export async function verify(code:string){
  try {
    const request = await pending();
    if (!request || !await allowAttempt('mfa:' + request.identity.uid, 8)) return false;
    const jar = await cookies();
    const raw = jar.get(setupCookie)?.value;
    const setup = raw && JSON.parse(decrypt(raw));
    if (!await finishVerification(request.identity.uid,request.session,code,
      setup?.binding === digest(request.session) ? setup : undefined)) return false;
    jar.set(setupCookie,'',{...secureCookie,maxAge:0});
    return true;
  } catch { return false; }
}
