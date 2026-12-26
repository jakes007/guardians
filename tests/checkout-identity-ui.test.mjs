import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('checkout hints preserve accessible description and drop redundant visible labels',()=>{
 const match=read('app/board/scorer.tsx'),watch=read('app/watch/page.tsx'),css=read('app/board/scorer.css');
 assert.doesNotMatch(match,/<small>Checkout<\/small>/);assert.doesNotMatch(watch,/<small>Checkout<\/small>/);
 assert.match(match,/aria-label=\{'Checkout '\+hint\.join/);
 assert.match(watch,/className="ticker-checkout"/);
 assert.match(css,/pending-hint\[data-checkout\].*font-size:clamp\(14px,min\(3\.1vw,3\.1dvh\),34px\)/);
});
test('doubles active names preserve fixed header space and physical player keys',()=>{
 const identity=read('app/board/pair-members.tsx'),css=read('app/board/scorer.css');
 assert.match(identity,/pair-name-rows" data-active=\{active\|\|undefined\}/);
 assert.match(identity,/span key=\{i\} className="name pair-primary"/);
 assert.match(identity,/span key=\{i\} className="pair-partner"/);
 assert.match(css,/\.pair-name-rows\{display:contents\}/);
 assert.match(css,/height:var\(--pair-name-height\);overflow:hidden/);
 assert.match(css,/data-active\]>\.pair-partner\{top:calc\(var\(--pair-active-center\) - var\(--pair-partner-size\) \* \.575\)/);
 assert.match(css,/data-active\]>\.pair-primary\{\s+left:100%;right:auto;transform:translateX\(-100%\)/);
 assert.match(css,/nth-child\(2\).*data-active\]>\.pair-primary\{left:auto;right:100%;transform:translateX\(100%\)/);
});
test('individual statistics use orange only for averages rather than all counts',()=>{
 const css=read('app/globals.css');
 assert.match(css,/\.individual-stats h4\{[^}]*color:#91b3ff/);
 assert.match(css,/\.individual-summary b,\.individual-metrics dd\{color:var\(--white\)/);
 assert.match(css,/\.individual-summary>span:first-child b\{color:var\(--orange\)/);
});

test('Detailed public live view shares the leg strip, hides named history and retains non-moving pair names',()=>{
 const match=read('app/board/scorer.tsx'),watch=read('app/watch/page.tsx'),css=read('app/board/scorer.css');
 assert.match(match,/<MatchLegStrip players=\{players\}/);
 assert.match(watch,/<MatchLegStrip players=\{b.players\}/);
 assert.match(watch,/showTeam=\{false\} active=\{d.turn===i/);
 assert.doesNotMatch(watch,/className="visit-member"/);
 assert.match(watch,/className="follow-board-heading"[^>]*><button[^>]*>.*Board \{b.board\}<\/button><div className="watch-signal-wrap"/);
 const motion=css.slice(css.indexOf('/* Preserve the existing two-line header footprint.'));
 assert.doesNotMatch(motion,/\.club-scorer:is\(\.match-scorer,\.following\)\[data-doubles\] \.pair-name-rows/);
});

test('Team statistics keep a complete team label without applying surname stacking',()=>{
 const s=read('app/watch/leg-stats.tsx');
 assert.match(s,/if\(team\)return <strong className="fixture-player-name fixture-team-name"><span>\{name\}<\/span><\/strong>/);
 assert.match(s,/teams=\{!!members\}/);
 assert.match(s,/parts\?\.surname\?\?rest\.join\(' '\)/);
});

test('Checkout history shares an orange dart suffix with desktop-only centered alignment',()=>{
 const score=read('app/board/scorer.tsx'),watch=read('app/watch/page.tsx'),suffix=read('app/board/dart-count.tsx'),css=read('app/board/scorer.css');
 assert.match(suffix,/className="visit-checkout" aria-label=\{darts\+' darts used'\}/);
 assert.match(score,/<CheckoutVisit value=\{row.value\} darts=\{game.checkout\}/);
 assert.match(watch,/<CheckoutVisit value=\{row.value\} darts=\{d.checkout\}/);
 assert.match(css,/\.club-scorer #history \.visit-checkout\{color:var\(--orange\)/);
 assert.match(css,/\.club-scorer #history \.checkout-visit-value\{display:inline-flex;align-items:center;vertical-align:middle\}/);
});
