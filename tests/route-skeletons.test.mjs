import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=(p)=>readFileSync(p,'utf8');
test('all server-heavy route boundaries select the layout of their own destination',()=>{
  const layouts={
    'admin/(overview)':'admin','admin/finance/[section]':'finance','admin/finance/subs':'subs','admin/fixtures/(list)':'fixtures','admin/fixtures/[id]':'fixture',
    'admin/players/(directory)':'players','admin/players/[id]':'player','admin/teams':'teams','admin/notifications':'notifications',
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
test('overview and list loading boundaries are exclusive leaf route groups, never ancestor fallbacks for a different screen',()=>{
 for(const parent of ['admin','admin/fixtures','admin/players','admin/finance'])assert.equal(existsSync('app/'+parent+'/loading.tsx'),false,parent);
 for(const leaf of ['admin/(overview)','admin/fixtures/(list)','admin/players/(directory)','admin/finance/[section]'])assert.ok(existsSync('app/'+leaf+'/page.tsx')&&existsSync('app/'+leaf+'/loading.tsx'),leaf);
});
test('route fallbacks replace every visible logo, heading and hero image with neutral placeholders',()=>{
 const skeleton=read('app/route-skeleton.tsx'),css=read('app/route-skeleton.css');
 assert.doesNotMatch(skeleton,/<img\b|<h1\b|<h2\b|<button\b/);
 assert.match(skeleton,/route-logo-bone/);assert.match(skeleton,/route-header-actions/);assert.match(skeleton,/route-finance-art/);
 assert.match(skeleton,/aria-label=\{'Loading '\+label\}/);
 assert.match(css,/html:not\(\[data-admin-shell=club\]\) \.route-admin \.route-rail\{display:none\}/);
 assert.match(css,/html:not\(\[data-admin-shell=club\]\) \.route-dock\{[^}]*width:min\(76vw,860px\)/);
 const dashboard=read('app/admin/dashboard.tsx');assert.match(dashboard,/document\.documentElement\.dataset\.adminShell=financeProfile\?'finance':'club'/);
 assert.match(read('app/admin/sign-out-form.tsx'),/delete document\.documentElement\.dataset\.adminShell/);
});
test('cold admin document never shows a speculative desktop club sidebar',()=>{
 const css=read('app/route-skeleton.css'),layout=read('app/admin/layout.tsx'),dashboard=read('app/admin/dashboard.tsx'),logout=read('app/admin/sign-out-form.tsx');
 assert.match(css,/html:not\(\[data-admin-shell=club\]\) \.route-admin \.route-rail\{display:none\}/);
 assert.match(layout,/sessionStorage.getItem\('guardians.adminShell'\)/);assert.match(dashboard,/sessionStorage.setItem\('guardians.adminShell'/);assert.match(logout,/sessionStorage.removeItem\('guardians.adminShell'\)/);
 assert.doesNotMatch(layout,/fetch\(|requireAdmin\(|firestore/i);
});
