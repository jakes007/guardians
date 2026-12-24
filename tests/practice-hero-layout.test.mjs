import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {practiceHeroSideKey,practiceKeyboardDesktop,readPracticeScoreSide,savePracticeScoreSide,swapPracticeScoreSide} from '../app/practice/hero-layout.ts';
test('hero defaults mirror desktop and touch layouts; explicit preference flips independent of viewport',()=>{
 assert.equal(swapPracticeScoreSide(null,true),'left');
 assert.equal(swapPracticeScoreSide(null,false),'right');
 for(const desktop of [true,false]){
  assert.equal(swapPracticeScoreSide('left',desktop),'right');
  assert.equal(swapPracticeScoreSide('right',desktop),'left');
 }
});
test('hero stores only a valid side in local browser storage and tolerates denied storage',()=>{
 const values=new Map();const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
 assert.equal(readPracticeScoreSide(storage),null);
 savePracticeScoreSide(storage,'left');assert.equal(values.get(practiceHeroSideKey),'left');assert.equal(readPracticeScoreSide(storage),'left');
 savePracticeScoreSide(storage,'right');assert.equal(readPracticeScoreSide(storage),'right');
 values.set(practiceHeroSideKey,'invalid');assert.equal(readPracticeScoreSide(storage),null);
 const denied={getItem:()=>{throw Error('denied')},setItem:()=>{throw Error('denied')}};
 assert.equal(readPracticeScoreSide(denied),null);assert.doesNotThrow(()=>savePracticeScoreSide(denied,'right'));
});
test('practice hero control mirrors art and all score details without changing scoring state',()=>{
 const css=readFileSync('app/practice/practice.css','utf8'),page=readFileSync('app/practice/page.tsx','utf8');
 assert.ok(css.includes('@media '+practiceKeyboardDesktop));
 assert.ok(css.includes('.nine .hero[data-score-side=left]{align-items:flex-start;text-align:left}'));
 assert.ok(css.includes('.nine .hero[data-score-side=right]{align-items:flex-end;text-align:right}'));
 assert.ok(css.includes('img{left:var(--hero-art-edge);right:auto}'));
 assert.ok(css.includes('img{right:var(--hero-art-edge);left:auto}'));
 assert.ok(page.includes('onClick={swapHero}'));
 const swap=page.slice(page.indexOf('function swapHero()'),page.indexOf('const [players'));
 assert.ok(swap.includes('setScoreSide(next)'));assert.ok(swap.includes('savePracticeScoreSide(window.localStorage,next)'));
 assert.doesNotMatch(swap,/fetch|send\(|changeTarget|setVisits|record\(/);
});
