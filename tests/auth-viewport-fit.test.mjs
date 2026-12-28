import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('sign-in measures its card, compacts and clamps the dismiss anchor before overflow',()=>{
 const auth=readFileSync('app/auth/auth-experience.tsx','utf8');
 const css=readFileSync('app/globals.css','utf8');
 assert.match(auth,/if\(signIn&&!recover&&panel.offsetHeight>available\(\)\)screen.dataset.authCompact='true'/);
 assert.match(auth,/if\(panel.offsetHeight>available\(\)\)screen.dataset.authOverflow='true'/);
 assert.match(auth,/Math.min\(previousTop,highestTop\)/);
 assert.match(css,/\.auth-screen\[data-auth-overflow=true\]\{overflow-y:auto/);
 assert.match(css,/\.auth-screen--signin\[data-auth-compact=true\]/);
});
test('both admin header logout icons keep recessed feedback during sign-out',()=>{
 const css=readFileSync('app/admin/finance/overview.css','utf8');
 assert.match(css,/header \.header-logout button:is\(:active,\[aria-busy=true\]\)/);
 assert.match(css,/box-shadow:var\(--press-inset\)/);
 assert.match(css,/prefers-reduced-motion:reduce\)\{\.command header \.header-logout button\[aria-busy=true\]\{transform:none/);
});