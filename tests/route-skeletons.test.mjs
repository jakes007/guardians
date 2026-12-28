import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=(p)=>readFileSync(p,'utf8');
test('all server-heavy route boundaries select the layout of their own destination',()=>{
  const layouts={
    'admin':'admin','admin/finance':'finance','admin/fixtures':'fixtures','admin/fixtures/[id]':'fixture',
    'admin/players':'players','admin/players/[id]':'player','admin/teams':'teams','admin/notifications':'notifications',
    player:'player',results:'results',rankings:'rankings'
  };
  for(const [route,kind] of Object.entries(layouts)){
    const source=read('app/'+route+'/loading.tsx');
    assert.match(source,new RegExp("RouteSkeleton kind='"+kind+"'"));
    assert.doesNotMatch(source,/fetch\(|services\(|requireAdmin\(|firebase/);
  }
});
test('layout placeholders contain no database dependencies, no live links or fake data',()=>{
  const source=read('app/route-skeleton.tsx');
  assert.match(source,/aria-busy="true"/);
  assert.match(source,/data-route-loading/);
  assert.doesNotMatch(source,/fetch\(|services\(|requireAdmin\(|<button|<a |<Link/);
  assert.match(read('app/route-skeleton.css'),/prefers-reduced-motion:no-preference/);
});
test('client-heavy pages retain their actual shell and load only the content area',()=>{
  for(const path of ['app/board/page.tsx','app/board/[eventId]/page.tsx','app/board/[eventId]/fixtures/page.tsx','app/watch/page.tsx','app/player/dashboard.tsx']){
    const source=read(path);
    assert.match(source,/route-skeleton/);
    assert.match(source,/aria-busy="true"/);
  }
  assert.doesNotMatch(read('app/page-transition.tsx'),/setTimeout|route-handoff-status|data-route-handoff/);
});