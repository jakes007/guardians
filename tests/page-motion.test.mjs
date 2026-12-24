import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {warmLandingTypography,settleLandingTypography} from '../app/home/landing-typography.ts';
import {completeActionFill,completedFillHoldMs} from '../app/action-fill-state.ts';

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
test('the shared route handoff covers old page and modals, waits for destination and has a recovery timeout',()=>{
  const read=p=>readFileSync(p,'utf8');
  const root=read('app/page-transition.tsx'),css=read('app/globals.css'),intro=read('app/intro-gate.tsx');
  assert.ok(!root.includes('ViewTransition'));
  assert.ok(!css.includes('@view-transition{navigation:auto}'));
  assert.ok(root.includes('current.current===pending.from'));
  assert.ok(root.includes('root.querySelector(routePending)'));
  assert.ok(root.includes('setTimeout(finish,15000)'));
  assert.ok(root.includes('setTimeout(showCover,routeCoverDelayMs)'));
  assert.ok(root.includes("if(html.dataset.routeHandoff!=='pending'){clear();return}"));
  assert.ok(!root.includes('showModal()'));
  assert.ok(read('app/route-handoff.ts').includes('routeCoverDelayMs=180'));
  assert.ok(read('app/route-handoff.ts').includes('a.shown===true'));
  assert.ok(!css.includes('html[data-route-handoff=pending] .guardians-route-surface{visibility:hidden}'));
  assert.ok(css.includes('dialog{visibility:hidden!important}'));
  assert.ok(css.includes('.fill-action[data-fill-state=filled]{--action-fill:100%!important'));
  assert.ok(read('app/admin/loading.tsx').includes('data-route-loading'));
  assert.ok(read('app/player/loading.tsx').includes('data-route-loading'));
  assert.ok(read('app/page-link.tsx').includes('if(!cancelled&&changesPage)beginRouteHandoff(destination)'));
  assert.ok(intro.includes('settleLandingTypography(prepareLandingTypography())'));
  assert.ok(intro.includes('waitForAction(reduced?0:2300)'));
  assert.ok(intro.indexOf('await completeActionFill')<intro.indexOf("beginRouteHandoff('/home')"));
  assert.match(css,/left: 0;\s*right: 0;\s*margin-inline: auto;/);
  assert.ok(css.includes('action-fill-pending{from{--action-fill:0%}to{--action-fill:84%}}'));
});
test('only a successful credential response completes the orange fill before navigation',()=>{
  const auth=readFileSync('app/auth/auth-experience.tsx','utf8');
  const success=auth.indexOf("if (result === 'admin' || result === 'player')");
  const finish=auth.indexOf('await completeActionFill',success),navigation=auth.indexOf("navigateDocument(result==='admin'?'/admin':'/player',true)",finish);
  assert.ok(success>0&&finish>success&&navigation>finish);
  assert.ok(auth.includes('aria-busy={busy} disabled={busy||googlePending}'));
  assert.ok(auth.includes('setBusy(false)'));
  assert.ok(!auth.includes('SignInProgress'));
});
test('finishing waits for the actual animation, preserving the current fill fraction',async()=>{
  let resolveAnimation;
  const finished=new Promise(resolve=>{resolveAnimation=resolve});
  globalThis.getComputedStyle=()=>({getPropertyValue:()=> '47%'});
  globalThis.matchMedia=()=>({matches:false});
  const values=[];
  const button={dataset:{fillState:'pending'},style:{setProperty:(key,value)=>values.push([key,value])},animate:(frames)=>{assert.deepEqual(frames,[{'--action-fill':'47%'},{'--action-fill':'100%'}]);return {finished,cancel(){}}}};
  let completed=false;const promise=completeActionFill(button).then(()=>{completed=true});
  await Promise.resolve();
  assert.equal(completed,false);assert.equal(button.dataset.fillState,'complete');assert.deepEqual(values,[['--action-fill','47%']]);
  const fulfilled=Date.now();resolveAnimation();await new Promise(r=>setTimeout(r,30));
  assert.equal(button.dataset.fillState,'filled');assert.equal(completed,false);assert.deepEqual(values.at(-1),['--action-fill','100%']);
  await promise;assert.equal(completed,true);assert.ok(Date.now()-fulfilled>=completedFillHoldMs-20);
});

test('Enter entrance animation is idle-only; all fill phases stay opaque and centered',()=>{
  const css=readFileSync('app/globals.css','utf8');
  assert.match(css,/\.intro-enter:not\(\[data-fill-state\]\),\s*\.intro-replay\s*\{\s*animation: intro-control-appear/);
  assert.match(css,/\.intro-enter\.fill-action\[data-fill-state\]\{[^}]*opacity:1;translate:none/);
  assert.ok(!css.includes('.intro-enter,\n.intro-replay {\n  animation: intro-control-appear'));
});
