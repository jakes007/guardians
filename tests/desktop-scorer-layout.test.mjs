import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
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
