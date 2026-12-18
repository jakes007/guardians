import { randomBytes, createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { memberCookieName, services } from '@/lib/guardians';
import { allowAttempt, createMemberSession, decrypt, encrypt, firebaseRequest, secureCookie } from '@/lib/admin-security';

const origin = 'https://guardians-darts.vercel.app';
const callback = origin + '/auth/google';
const oauthCookie = '__Host-guardians-oauth';

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  const fail = () => NextResponse.redirect(origin + '/auth?error=google');
  try {
    const clientId = process.env.GUARDIANS_GOOGLE_ID;
    const clientSecret = process.env.GUARDIANS_GOOGLE_SECRET;
    if (!clientId || !clientSecret || params.has('error')) return fail();
    if (!await allowAttempt('google:' + (request.headers.get('x-vercel-forwarded-for') || 'local'),30)) return fail();
    if (!params.has('code')) {
      const state = randomBytes(32).toString('base64url');
      const verifier = randomBytes(32).toString('base64url');
      jar.set(oauthCookie,encrypt(JSON.stringify({state,verifier,expires:Date.now()+300000})),{...secureCookie,maxAge:300});
      const query = new URLSearchParams({
        client_id:clientId,redirect_uri:callback,response_type:'code',scope:'openid email',
        state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method:'S256',prompt:'select_account',
      });
      return NextResponse.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + query);
    }
    const cookie = jar.get(oauthCookie)?.value;
    jar.set(oauthCookie,'',{...secureCookie,maxAge:0});
    if (!cookie) return fail();
    const saved = JSON.parse(decrypt(cookie));
    if (saved.expires < Date.now() || saved.state !== params.get('state')) return fail();
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token',{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,redirect_uri:callback,
        code:params.get('code')!,code_verifier:saved.verifier,grant_type:'authorization_code'}),
    });
    if (!tokenResponse.ok) return fail();
    const {id_token:googleIdToken} = await tokenResponse.json();
    if (typeof googleIdToken !== 'string' || !googleIdToken) return fail();
    const firebaseIdentity = await firebaseRequest('signInWithIdp', {
      requestUri:origin + '/',
      postBody:new URLSearchParams({id_token:googleIdToken,providerId:'google.com'}).toString(),
      returnSecureToken:true,
      returnIdpCredential:false,
    });
    if (firebaseIdentity.emailVerified !== true || typeof firebaseIdentity.idToken !== 'string') return fail();
    const session = await createMemberSession(firebaseIdentity.idToken);
    const result = NextResponse.redirect(origin + '/home?google=success');
    result.cookies.set(memberCookieName, session, {...secureCookie, maxAge: 7200});
    return result;
  } catch { return fail(); }
}
