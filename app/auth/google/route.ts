import { randomBytes, createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextRequest, NextResponse } from 'next/server';
import { cookieName, requireAdmin, services } from '@/lib/guardians';
import { allowAttempt, createAdminSession, decrypt, encrypt, secureCookie } from '@/lib/admin-security';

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
      const link = params.get('link') === '1';
      const admin = link ? await requireAdmin() : null;
      const state = randomBytes(32).toString('base64url');
      const verifier = randomBytes(32).toString('base64url');
      jar.set(oauthCookie,encrypt(JSON.stringify({state,verifier,uid:admin?.uid,expires:Date.now()+300000})),{...secureCookie,maxAge:300});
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
    const {access_token} = await tokenResponse.json();
    if (!access_token) return fail();
    const profileResponse = await fetch('https://openidconnect.googleapis.com/v1/userinfo',{
      headers:{Authorization:'Bearer ' + access_token},cache:'no-store',signal:AbortSignal.timeout(10000)
    });
    if (!profileResponse.ok) return fail();
    const profile = await profileResponse.json();
    if (typeof profile.sub !== 'string' || profile.email_verified !== true) return fail();
    const {auth,db} = services();
    if (saved.uid) {
      const admin = await requireAdmin();
      if (admin.uid !== saved.uid || Date.now()/1000 - admin.auth_time > 600) return fail();
      await db.runTransaction(async transaction => {
        const roles = await transaction.get(db.collection('admins').where('googleSubject','==',profile.sub).limit(2));
        const role = await transaction.get(db.doc('admins/'+admin.uid));
        if (role.get('active') !== true || roles.docs.some(doc=>doc.id !== admin.uid)) throw new Error('Link unavailable');
        transaction.update(role.ref,{googleSubject:profile.sub});
      });
      return NextResponse.redirect(origin + '/admin?linked=1');
    }
    const roles = await db.collection('admins').where('googleSubject','==',profile.sub).limit(2).get();
    if (roles.size !== 1 || roles.docs[0].get('active') !== true) return fail();
    const custom = await auth.createCustomToken(roles.docs[0].id);
    const response = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken',{
      method:'POST',cache:'no-store',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json','X-Goog-Api-Key':process.env.GUARDIANS_AUTH_KEY!},
      body:JSON.stringify({token:custom,returnSecureToken:true}),
    });
    if (!response.ok) return fail();
    const {idToken} = await response.json();
    const session = await createAdminSession(idToken, roles.docs[0].id);
    const result = NextResponse.redirect(origin + '/admin');
    result.cookies.set(cookieName, session, {...secureCookie, maxAge: 7200});
    return result;
  } catch { return fail(); }
}
