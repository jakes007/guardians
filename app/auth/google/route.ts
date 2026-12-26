import { randomBytes, createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { memberCookieName } from '@/lib/guardians';
import { allowAttempt, createMemberSession, decrypt, encrypt, firebaseRequest, secureCookie } from '@/lib/admin-security';
import {memberActivityMarker} from '@/lib/member-session-policy';
import {notificationDestination,notificationRequested} from '@/lib/notification-navigation';

const productionOrigin = 'https://guardians-darts.vercel.app';
const oauthCookie = '__Host-guardians-oauth';

function trustedOrigin(request: NextRequest): string | null {
  const hostname = request.nextUrl.hostname.toLowerCase();
  const isProduction = hostname === 'guardians-darts.vercel.app';
  const isGuardiansPreview = /^guardians-[a-z0-9-]+-jasons-projects-f76e151b\.vercel\.app$/.test(hostname);
  return isProduction || isGuardiansPreview ? request.nextUrl.origin : null;
}
export async function GET(request: NextRequest) {
  const origin = trustedOrigin(request);
  if (!origin) return NextResponse.redirect(productionOrigin + '/auth?error=google');
  const callback = origin + '/auth/google';
  const params = request.nextUrl.searchParams;
  const jar = await cookies();
  let openInbox=notificationRequested(params.get('notification'));
  const fail = (reason: string, publicError = 'google') => {
    console.error('[google-auth]', reason);
    return NextResponse.redirect(origin + notificationDestination('/auth?error=' + publicError,openInbox));
  };
  let stage = 'configuration';
  try {
    const clientId = process.env.GUARDIANS_GOOGLE_ID;
    const clientSecret = process.env.GUARDIANS_GOOGLE_SECRET;
    if (!clientId || !clientSecret) return fail('missing_oauth_configuration');
    if (params.has('error')) {
      // Keep the intent on a cancelled provider round trip only after checking the saved OAuth state.
      try{const prior=JSON.parse(decrypt(jar.get(oauthCookie)?.value||''));if(prior.expires>Date.now()&&prior.state===params.get('state'))openInbox=prior.openInbox===true}catch{}
      jar.set(oauthCookie,'',{...secureCookie,maxAge:0});
      return fail('provider_returned_error');
    }
    stage = 'rate_limit';
    if (!await allowAttempt('google:' + (request.headers.get('x-vercel-forwarded-for') || 'local'),30)) return fail('rate_limited');
    if (!params.has('code')) {
      stage = 'authorization_start';
      const state = randomBytes(32).toString('base64url');
      const verifier = randomBytes(32).toString('base64url');
      jar.set(oauthCookie,encrypt(JSON.stringify({state,verifier,setup:params.get('intent')==='setup',openInbox,expires:Date.now()+300000})),{...secureCookie,maxAge:300});
      const query = new URLSearchParams({
        client_id:clientId,redirect_uri:callback,response_type:'code',scope:'openid email',
        state,code_challenge:createHash('sha256').update(verifier).digest('base64url'),
        code_challenge_method:'S256',prompt:'select_account',
      });
      return NextResponse.redirect('https://accounts.google.com/o/oauth2/v2/auth?' + query);
    }
    stage = 'state_validation';
    const cookie = jar.get(oauthCookie)?.value;
    jar.set(oauthCookie,'',{...secureCookie,maxAge:0});
    if (!cookie) return fail('missing_oauth_state_cookie');
    const saved = JSON.parse(decrypt(cookie));
    if (saved.expires < Date.now() || saved.state !== params.get('state')) return fail('invalid_oauth_state');
    openInbox=saved.openInbox===true;
    stage = 'google_token_exchange';
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token',{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(10000),
      body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,redirect_uri:callback,
        code:params.get('code')!,code_verifier:saved.verifier,grant_type:'authorization_code'}),
    });
    if (!tokenResponse.ok) {
      const tokenError = await tokenResponse.json().catch(() => ({}));
      const code = typeof tokenError.error === 'string' ? tokenError.error.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) : `http_${tokenResponse.status}`;
      return fail(`google_token_${code || `http_${tokenResponse.status}`}`);
    }
    const {id_token:googleIdToken} = await tokenResponse.json();
    if (typeof googleIdToken !== 'string' || !googleIdToken) return fail('missing_google_id_token');
    stage = 'firebase_identity_exchange';
    const firebaseIdentity = await firebaseRequest('signInWithIdp', {
      requestUri:origin + '/',
      postBody:new URLSearchParams({id_token:googleIdToken,providerId:'google.com'}).toString(),
      returnSecureToken:true,
      returnIdpCredential:false,
    });
    if (firebaseIdentity.emailVerified !== true || typeof firebaseIdentity.idToken !== 'string' ||
      typeof firebaseIdentity.localId !== 'string' || typeof firebaseIdentity.email !== 'string') return fail('firebase_identity_missing_verified_token');
    stage = 'member_session_creation';
    let session:string;
    try {
      session=await createMemberSession(firebaseIdentity.idToken);
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'player_link_failed';
      if (reason === 'reset_in_progress') return fail(reason, 'reset-pending');
      if (reason === 'player_not_registered') return fail(reason, 'unregistered');
      if (reason === 'account_already_linked' || reason === 'player_already_linked') return fail(reason, 'player-link');
      return fail('player_link_failed');
    }
    const result = NextResponse.redirect(origin + notificationDestination(saved.setup ? '/auth?mode=setup&google=1' : '/player',openInbox));
    result.cookies.set(memberCookieName, session, {...secureCookie, maxAge: 7200});
    result.cookies.set(memberActivityMarker,Date.now().toString(36),{...secureCookie,httpOnly:false,maxAge:7200});
    return result;
  } catch (error) {
    const safeCode = error instanceof Error && /^firebase_[A-Z0-9_]+$/.test(error.message) ? error.message : 'exception';
    return fail(`${stage}_${safeCode}`);
  }
}
