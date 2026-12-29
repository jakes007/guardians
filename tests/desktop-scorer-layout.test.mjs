import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {desktopToolsAllowed} from '../app/scorer-keyboard.ts';
test('keyboard-first scorer applies to desktop only and retains touch controls and keyboard entry',()=>{
 const css=readFileSync('app/board/scorer.css','utf8'),scorer=readFileSync('app/board/scorer.tsx','utf8'),practice=readFileSync('app/practice/practice.css','utf8');
 assert.ok(scorer.includes('className="club-scorer match-scorer"'));
 assert.ok(scorer.includes('className="keyboard-enter"'));
 assert.ok(scorer.includes("document.addEventListener('keydown',pressed)"));
 assert.ok(scorer.includes('className="pad"'));
 const rule='@media (min-width:960px) and (any-pointer:fine), (min-width:960px) and (pointer:none)';
 assert.ok(css.includes(rule));assert.ok(practice.includes(rule));
 assert.match(css,/.match-scorer #history\{grid-area:3\/1\/4\/3/);
 assert.ok(css.includes('.match-scorer .pad{display:none}'));assert.ok(practice.includes('& .keys{display:none}'));assert.ok(practice.includes('& .hero{align-items:flex-end;text-align:right}'));assert.ok(practice.includes('right:auto;left:3%'));
 assert.ok(!css.includes('.club-scorer.following .pad{display:none}'));
});

test('desktop match scorer hides mouse-oriented score controls while preserving keyboard edits',()=>{
 const css=readFileSync('app/board/scorer.css','utf8'),scorer=readFileSync('app/board/scorer.tsx','utf8');
 const desktop=css.slice(css.indexOf('/* Desktop match scoring uses the physical keypad exclusively.'));
 assert.match(desktop,/\.club-scorer\.match-scorer :is\(\.quick-entry,\.quick-scores,\.keyboard-enter,\.pad,\.foot\)\{display:none\}/);
 assert.match(desktop,/grid-template-rows:clamp\(52px,8dvh,92px\) minmax\(0,60fr\) minmax\(0,40fr\)/);
 assert.match(desktop,/legs-center b\{font-size:clamp\(30px,5dvh,52px\)/);
 assert.match(desktop,/leg-team\{font-size:clamp\(24px,min\(3.4vw,4.5dvh\),44px\)/);
 assert.match(scorer,/e\.key\.toLowerCase\(\)==='z'/);assert.match(scorer,/onClick=\{\(\)=>correct\(i\)\}/);
 assert.match(scorer,/submit\(Number\(digits\)\)/);assert.match(scorer,/enter 0 for a bust/);
});
test('Join board header follows the logo-first pattern and desktop loading rings stay animated',()=>{
 const page=readFileSync('app/board/[eventId]/page.tsx','utf8'),css=readFileSync('app/board/board.css','utf8');
 assert.match(page,/<header><img src="\/brand\/guardians-dart-club\.webp" alt="Guardians Dart Club"\/><Link[^>]*aria-label="Live fixtures"><ArrowLeft\/><\/Link><\/header>/);
 assert.match(css,/\.board-page :is\(\.resume-game,\.fixture,\.ko-match header\) \.loading-ring\{animation:club-spin \.8s linear infinite\}/);
});

test('external display and keyboard help are not rendered at all on tablets and phones',()=>{
 const keyboard=readFileSync('app/scorer-keyboard.ts','utf8'),display=readFileSync('app/score-display/open-display.tsx','utf8');
 assert.match(keyboard,/scorerDesktopTools='\(min-width:1051px\) and \(pointer:fine\) and \(hover:hover\)/);
 assert.match(keyboard,/useSyncExternalStore\(subscribeDesktopTools,canUseScorerDesktopTools,\(\)=>false\)/);
 assert.match(display,/if\(!enabled\)return null/);
 for(const path of ['app/board/scorer.tsx','app/practice/page.tsx']){
  const source=readFileSync(path,'utf8');assert.match(source,/desktopTools&&<button type="button" className="scorer-key-help scorer-desktop-option"/);assert.match(source,/e.key==='\?'&&canUseScorerDesktopTools\(\)/);
  assert.match(source,/<OpenScoreDisplay enabled=\{desktopTools\}/);
 }
 assert.match(readFileSync('app/board/scorer.tsx','utf8'),/desktopTools&&<i className="scorer-desktop-option" aria-hidden="true"\/>/);
});
test('desktop-site mobile and tablets cannot pass the desktop gate even with a fine primary pointer',()=>{
 assert.equal(desktopToolsAllowed(true,0,false,'Windows desktop Chrome'),true);
 assert.equal(desktopToolsAllowed(false,0,false,'Windows desktop Chrome'),false);
 assert.equal(desktopToolsAllowed(true,5,false,'X11 Linux x86_64 Chrome'),false);
 assert.equal(desktopToolsAllowed(true,0,true,'Windows desktop Chrome'),false);
 for(const agent of ['Android 14','iPad','iPhone','Mobile Safari'])assert.equal(desktopToolsAllowed(true,0,false,agent),false);
 assert.equal(desktopToolsAllowed(true,5,false,'Macintosh Safari'),false);
});
