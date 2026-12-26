import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const hook=registerHooks({resolve(name,ctx,next){if(name==='react')return next('data:text/javascript,export const useRef=x=>({current:x})',ctx);return next(name,ctx)}});
const {outsideStatsDialog,useStatsDismiss}=await import('../app/watch/stats-dismiss.ts');
hook.deregister();

test('Stats backdrop dismissal validates the actual dialog bounds and does not dismiss a drag',()=>{
 let calls=0;
 const dialog={open:true,getBoundingClientRect:()=>({left:20,top:30,right:300,bottom:500}),close:()=>calls++};
 const outside={target:dialog,currentTarget:dialog,clientX:10,clientY:10};
 const inside={...outside,clientX:30,clientY:40};
 assert.equal(outsideStatsDialog(outside),true);assert.equal(outsideStatsDialog(inside),false);
 assert.equal(outsideStatsDialog({...outside,target:{}}),false);
 const handlers=useStatsDismiss();
 handlers.onPointerDown(inside);handlers.onClick(outside);assert.equal(calls,0);
 handlers.onPointerDown(outside);handlers.onClick(outside);assert.equal(calls,1);
 handlers.onPointerDown(inside);handlers.onClick(inside);assert.equal(calls,1);
 const protectedHandlers=useStatsDismiss(false);protectedHandlers.onPointerDown(outside);protectedHandlers.onClick(outside);assert.equal(calls,1);
});
test('Modal tabs retain visible borders, stationary names align and live status is red',()=>{
 const stats=read('app/watch/leg-stats.css'),watch=read('app/watch/watch.css'),scorer=read('app/board/scorer.css');
 assert.match(stats,/dialog\.stats-data-modal \.stats-scope>button\{border:1px solid #7186b5/);
 assert.match(watch,/follow-board-heading \.match-signal\[data-live=true\]\{color:var\(--broadcast-red\)/);
 assert.match(watch,/\.following header\{display:flex;align-items:center;justify-content:space-between/);
 assert.match(watch,/\.following header \.meta\{display:none\}/);
 assert.match(watch,/\.match-leg-strip \.legs-center\{display:grid;justify-items:center/);
 assert.match(read("app/watch/page.tsx"),/<MatchLegStrip [^>]+format=\{format\}/);
 assert.match(scorer,/\.pair-name-rows\{display:contents\}/);
 assert.doesNotMatch(scorer,/following\[data-doubles\] \.pair-name-rows\{display:grid/);
 assert.match(scorer,/pair-name-rows\[data-active\]>\.pair-partner\{top:calc\(var\(--pair-active-center\) - var\(--pair-partner-size\) \* \.575\)/);
 for(const p of ['app/watch/page.tsx','app/board/scorer.tsx','app/board/[eventId]/fixtures/page.tsx'])assert.match(read(p),/\.\.\.statsDismiss/);
});

test("Mobile public knight artwork is positioned below the card without changing score geometry",()=>{
 const css=read("app/watch/watch.css");
 assert.match(css,/\.club-scorer\.following \.player:first-child::before\{background-position-x:calc\(100% \+ 12px\);background-position-y:max\(1dvh,calc\(100% \+ 12px\)\)\}/);
});
