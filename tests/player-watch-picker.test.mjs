import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isPublicFixture} from '../lib/public-visibility.ts';

test('public live presence excludes hidden or deleting competitions',()=>{
  const doc=(status,hidden=false,deleting=false)=>({get:key=>({status,publicHidden:hidden,deleting})[key]});
  assert.equal(isPublicFixture(doc('Live')),true);
  assert.equal(isPublicFixture(doc('Live',true)),false);
  assert.equal(isPublicFixture(doc('Live',false,true)),false);
  assert.equal(isPublicFixture(doc('Draft')),false);
});
test('player Watch Live uses a minimal presence read and existing exact-game route',()=>{
  const read=p=>readFileSync(p,'utf8');
  const endpoint=read('app/api/events/route.ts'),presence=read('lib/live-boards.ts'),picker=read('app/player/watch-board-picker.tsx'),dashboard=read('app/player/dashboard.tsx'),watch=read('app/watch/page.tsx');
  assert.match(endpoint,/hasPublicLiveFixture\(\)/);
  assert.match(presence,/where\('status','==','Live'\)\.select\('status','publicHidden','deleting'\)/);
  assert.match(presence,/docs\.docs\.some\(isPublicFixture\)/);
  assert.match(presence,/sharedLiveProjection\('fixtures-presence',15000,readPublicLiveFixture\)/);
  assert.match(picker,/new LiveReadGate\(samplePresenceChange\)/);
  assert.match(picker,/setInterval\(check,30000\)/);
  assert.match(picker,/fetch\('\/api\/watch'/);
  assert.match(picker,/href=\{'\/watch\?game='\+encodeURIComponent\(detail.id\)\}/);
  assert.match(dashboard,/useLiveFixtures\(tab===0&&!watchOpen\)/);
  assert.match(watch,/get\('game'\)/);
  assert.match(watch,/b\.detail\?\.id===requested/);
});
