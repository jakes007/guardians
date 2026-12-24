import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('the target row is a single padded native button with the complete clickable hit area',()=>{
 const page=readFileSync('app/practice/page.tsx','utf8'),css=readFileSync('app/practice/practice.css','utf8');
 const start=page.indexOf('className="target target-select"'),end=page.indexOf('</button>',start);
 const target=page.slice(start,end);
 assert.ok(target.includes("onClick={()=>open('target')}"));
 assert.ok(target.includes('className="target-value"'));assert.ok(target.includes('className="target-attempt"'));
 assert.ok(target.includes('disabled={!!room||busy||!target}'));
 assert.match(css,/.nine .hero .target-select\{[^}]*padding:4px clamp\(8px,1.1vw,14px\);min-height:44px/);
 assert.ok(!css.includes('target-select{min-height:34px'));
 assert.ok(css.includes('box-shadow:var(--press-inset);transform:none}'));
});
test('Link boards has a reserved horizontal padded warm hover without changing functionality',()=>{
 const page=readFileSync('app/practice/page.tsx','utf8'),css=readFileSync('app/practice/practice.css','utf8');
 assert.ok(page.includes('className="link-boards"')&&page.includes("onClick={()=>open('group')}>Link boards"));
 assert.match(css,/.nine .strip .link-boards\{min-height:44px;padding:0 clamp\(12px,1.4vw,20px\);border:1px solid transparent;border-radius:12px;background:transparent;color:var\(--orange\)/);
 assert.ok(css.includes('.nine .strip .link-boards:enabled:hover{background:#ff7a1a16;border-color:#ff7a1a45}'));
});

test('visit cards omit the dart-range captions and enlarge readability while retaining undo and omitting the per-visit balance',()=>{
 const page=readFileSync('app/practice/page.tsx','utf8'),css=readFileSync('app/practice/practice.css','utf8');
 const visits=page.slice(page.indexOf('className="visits"'),page.indexOf('className="strip"'));
 assert.doesNotMatch(visits,/i\*3\+1|i\*3\+3/);
 assert.match(visits,/className="visit-score numeric-data"/);
 assert.match(visits,/className="visit-label"/);
 assert.match(visits,/onClick=\{\(\)=>undo\(i\)\}/);
 assert.doesNotMatch(visits,/visit-left|remaining\(target/);
 assert.match(css,/\.nine \.strip \.closed-count b\{font-size:clamp\(25px,3.6vmin,38px\)/);
});
