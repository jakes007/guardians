import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
test('public phone scores-only controls are inset from the measured visual viewport',()=>{
 const css=readFileSync('app/watch/watch.css','utf8'),src=readFileSync('app/watch/page.tsx','utf8');
 const rules=css.slice(css.indexOf('/* Scores Only: anchor'));
 assert.match(rules,/position:fixed;inset:var\(--score-visible-top/);
 assert.match(rules,/height:min\(100dvh,var\(--score-visible-height,100dvh\)\)/);
 assert.match(rules,/--score-control-bottom:calc\(env\(safe-area-inset-bottom,0px\) \+ 14px\)/);
 assert.match(rules,/bottom:var\(--score-control-bottom\);width:48px;height:48px/);
 assert.match(rules,/bottom:calc\(var\(--score-control-bottom\) \+ 24px\)/);
 assert.match(src,/Math.min\(window.innerHeight,viewport\?\.height/);
 assert.match(src,/viewport\?\.addEventListener\('resize',fit\)/);
 assert.match(src,/viewport\?\.removeEventListener\('resize',fit\)/);
 assert.match(src,/<main ref=\{displayRef\} className="score-display"/);
 const viewportCode=src.slice(src.indexOf('// Mobile PWA/browser chrome'),src.indexOf('if(!controls)return'));
 assert.doesNotMatch(viewportCode,/fetch\(|firestore|watch-viewers/);
});
