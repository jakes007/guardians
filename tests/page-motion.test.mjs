import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {warmLandingTypography,settleLandingTypography} from '../app/home/landing-typography.ts';
import {startActionFill,completeActionFill,cancelActionFill,advanceActionFill,completedFillHoldMs,enterFillMs,signInFillMs} from '../app/action-fill-state.ts';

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
  assert.ok(intro.includes('startActionFill(button,enterFillMs)'));
  assert.ok(intro.indexOf('await completeActionFill')<intro.indexOf("beginRouteHandoff('/home')"));
  assert.match(css,/left: 0;\s*right: 0;\s*margin-inline: auto;/);
  assert.ok(!css.includes('@keyframes action-fill-pending'));
  assert.ok(css.includes('.fill-action[data-fill-state]{animation:none!important;transition:none;transform:none;contain:paint}'));
  assert.ok(css.includes('scaleX(var(--action-fill-scale,0))'));
  assert.ok(css.includes('.auth-screen:has(.fill-action[data-fill-state]) .auth-panel::before{animation-play-state:paused!important}'));
});
test('only a successful credential response completes the orange fill before navigation',()=>{
  const auth=readFileSync('app/auth/auth-experience.tsx','utf8');
  const success=auth.indexOf("if (result === 'admin' || result === 'player')");
  const finish=auth.indexOf('await completeActionFill',success),navigation=auth.indexOf("navigateDocument(result==='admin'?'/admin':afterNotificationTap('/player'),true)",finish);
  assert.ok(success>0&&finish>success&&navigation>finish);
  assert.ok(auth.includes('aria-busy={busy} disabled={busy||googlePending}'));
  assert.ok(auth.includes('setBusy(false)'));
  assert.ok(!auth.includes('SignInProgress'));
});
function fakeFrames(t,reduced=false,desktop=false){
  let now=0,id=0;
  const callbacks=new Map(),listeners=new Set(),styles=new Map();
  const previous={matchMedia:globalThis.matchMedia,requestAnimationFrame:globalThis.requestAnimationFrame,cancelAnimationFrame:globalThis.cancelAnimationFrame,document:globalThis.document};
  globalThis.matchMedia=query=>({matches:query.includes('prefers-reduced-motion')?reduced:desktop});
  globalThis.requestAnimationFrame=cb=>{callbacks.set(++id,cb);return id};
  globalThis.cancelAnimationFrame=id=>callbacks.delete(id);
  globalThis.document={hidden:false,addEventListener:(event,fn)=>listeners.add(fn),removeEventListener:(event,fn)=>listeners.delete(fn)};
  const button={isConnected:true,dataset:{},style:{setProperty:(key,value)=>styles.set(key,value),removeProperty:key=>styles.delete(key)}};
  function frame(ms=16){now+=ms;const run=[...callbacks];callbacks.clear();for(const [,cb] of run)cb(now)}
  function value(){return Number.parseFloat(styles.get('--action-fill')||'0')}
  t.after(()=>{cancelActionFill(button);for(const [k,v] of Object.entries(previous)){if(v===undefined)delete globalThis[k];else globalThis[k]=v}});
  return {button,frame,value,styles,callbacks,listeners};
}
test('fast success still paints a complete continuous fill and holds it before navigation',async t=>{
  const {button,frame,value}=fakeFrames(t);
  startActionFill(button,enterFillMs);assert.equal(value(),0);
  let completed=false;const promise=completeActionFill(button).then(ok=>{completed=ok});
  frame(1000);assert.equal(value(),0,'first delayed frame is still empty');
  let previous=0,frames=0;
  while(button.dataset.fillState!=='filled'&&frames++<500){
    frame(frames===10?1000:16);
    assert.ok(value()>=previous&&value()-previous<=2,'no frame skips progress');previous=value();
  }
  assert.equal(value(),100);assert.ok(frames>=150);assert.equal(completed,false);
  frame();frame();
  const hold=Date.now();await promise;assert.equal(completed,true);assert.ok(Date.now()-hold>=completedFillHoldMs-20);
});
test('slow sign in stops at 84%, then resumes from the same position even after a long desktop stall',async t=>{
  const {button,frame,value,callbacks}=fakeFrames(t);
  startActionFill(button,signInFillMs);
  for(let n=0;n<150;n++)frame();
  assert.equal(value(),84);assert.equal(callbacks.size,0);assert.equal(button.dataset.fillState,'pending');
  const promise=completeActionFill(button);assert.equal(value(),84);
  frame(3000);assert.equal(value(),84);frame(2000);assert.ok(value()>84&&value()<=90);
  while(button.dataset.fillState!=='filled')frame();
  assert.equal(value(),100);frame();frame();await promise;
});
test('auth failure and reduced motion have explicit safe reset and completion states',async t=>{
  const {button,frame,value,styles,listeners}=fakeFrames(t,true);
  startActionFill(button);assert.equal(value(),36);const promise=completeActionFill(button);
  assert.equal(value(),100);assert.equal(button.dataset.fillState,'filled');
  cancelActionFill(button);assert.equal(await promise,false);assert.equal(styles.size,0);assert.equal(listeners.size,0);assert.equal(button.dataset.fillState,undefined);
  startActionFill(button);assert.equal(value(),36);cancelActionFill(button);
  assert.equal(advanceActionFill(33,10000,signInFillMs,true),39);
});
test('Enter entrance animation is idle-only; all fill phases stay opaque and centered',()=>{
  const css=readFileSync('app/globals.css','utf8');
  assert.match(css,/\.intro-enter:not\(\[data-fill-state\]\),\s*\.intro-replay\s*\{\s*animation: intro-control-appear/);
  assert.match(css,/\.intro-enter\.fill-action\[data-fill-state\]\{[^}]*opacity:1;translate:none/);
  assert.ok(!css.includes('.intro-enter,\n.intro-replay {\n  animation: intro-control-appear'));
});

test('desktop reduced-motion preference does not skip the deliberate color fill for either action',async t=>{
  const {button,frame,value}=fakeFrames(t,true,true);
  for(const duration of [enterFillMs,signInFillMs]){
    startActionFill(button,duration);assert.equal(value(),0);assert.equal(button.dataset.fillState,'pending');
    // A fast response still requires actual intermediate progress, even with
    // Windows/Chrome reduced motion enabled.
    const completion=completeActionFill(button);frame();frame();
    assert.ok(value()>0&&value()<10);let previous=value(),steps=0;
    while(button.dataset.fillState!=='filled'&&steps++<500){
      frame(16);assert.ok(value()>=previous&&value()-previous<2);previous=value();
    }
    assert.ok(steps>50);assert.equal(value(),100);
    frame();frame();assert.equal(await completion,true);
    cancelActionFill(button);
  }
});
