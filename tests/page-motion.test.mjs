import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {warmLandingTypography,settleLandingTypography} from '../app/home/landing-typography.ts';

test('the intro warms the two actual landing faces, and a missing face is not counted as loaded',async()=>{
  const calls=[];
  const fonts={load:async(font,text)=>{calls.push([font,text]);return [{status:'loaded'}]}};
  assert.equal(await warmLandingTypography(fonts),'ready');
  assert.deepEqual(calls.map(c=>c[0]),['400 16px Anton','600 16px "Mona Sans Variable"']);
  assert.equal(await warmLandingTypography({load:async()=>[]}),'fallback');
  assert.equal(await warmLandingTypography({load:async()=>{throw Error('font unavailable')}}),'fallback');
});
test('font readiness is bounded, failure resolves to a stable fallback',async()=>{
  assert.equal(await settleLandingTypography(Promise.resolve('ready'),30),'ready');
  assert.equal(await settleLandingTypography(Promise.reject(Error('bad font')),30),'fallback');
  assert.equal(await settleLandingTypography(new Promise(()=>{}),10),'fallback');
});
test('all Next links share the tagged route transition, not an outgoing landing fade',()=>{
  const read=p=>readFileSync(p,'utf8');
  const landing=read('app/home/page.tsx'),intro=read('app/intro-gate.tsx'),root=read('app/page-transition.tsx'),css=read('app/globals.css');
  assert.ok(!landing.includes('exitAnimation'));
  assert.ok(!intro.includes('setTimeout(() => router.replace'));
  assert.ok(intro.includes('settleLandingTypography(prepareLandingTypography())'));
  assert.ok(root.includes("update={{'guardians-route':'guardians-route',default:'none'}}"));
  assert.ok(read('app/page-link.tsx').includes("transitionTypes={props.transitionTypes??(changesPage?['guardians-route']:[])}"));
  assert.ok(css.includes('@view-transition{navigation:auto}'));
  assert.ok(css.includes('.landing-font-gate[data-typography=pending]{visibility:hidden}'));
  assert.ok(css.includes('.landing-font-gate[data-typography=fallback]'));
});
test('credential signing in uses the custom dart animation only while busy',()=>{
  const auth=readFileSync('app/auth/auth-experience.tsx','utf8');
  const progress=readFileSync('app/auth/signin-progress.tsx','utf8');
  assert.ok(auth.includes('busy ? signIn ? <SignInProgress/>'));
  assert.ok(auth.includes('aria-busy={busy} disabled={busy||googlePending}'));
  assert.ok(progress.includes("[-4,'one'],[0,'two'],[4,'three']"));
  assert.ok(progress.includes('aria-hidden="true"'));
});
