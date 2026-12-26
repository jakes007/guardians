import test from 'node:test';
import assert from 'node:assert/strict';
import {createECDH} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {newPushKeys,parsePushSubscription} from '../lib/push-enrollment.ts';

test('VAPID key pair uses P-256 and fixed unpadded key lengths',()=>{
  const pair=newPushKeys(),secret=Buffer.from(pair.privateKey,'base64url'),pub=Buffer.from(pair.publicKey,'base64url');
  assert.equal(secret.length,32);assert.equal(pub.length,65);
  const restored=createECDH('prime256v1');restored.setPrivateKey(secret);
  assert.deepEqual(restored.getPublicKey(),pub);
});
test('Push endpoint registration accepts supported browsers, rejects arbitrary hosts, malformed keys and credentials',()=>{
  const keys={p256dh:newPushKeys().publicKey,auth:Buffer.alloc(16,1).toString('base64url')};
  for(const endpoint of ['https://fcm.googleapis.com/fcm/send/sample','https://updates.push.services.mozilla.com/wpush/v2/sample','https://web.push.apple.com/sample','https://a.notify.windows.com/sample']){
    assert.deepEqual(parsePushSubscription({endpoint,keys}),{endpoint,keys});
  }
  for(const endpoint of ['http://fcm.googleapis.com/sample','https://fcm.googleapis.com.evil.test/sample','https://user@fcm.googleapis.com/sample','https://127.0.0.1/sample','https://web.push.apple.com:444/sample','https://fcm.googleapis.com/sample#fragment']){
    assert.equal(parsePushSubscription({endpoint,keys}),null);
  }
  assert.equal(parsePushSubscription({endpoint:'https://fcm.googleapis.com/sample',keys:{...keys,auth:'short'}}),null);
  assert.equal(parsePushSubscription(null),null);
});
test('Installation mode and notification enrollment use real platform states',()=>{
  const read=p=>readFileSync(p,'utf8');
  assert.match(read('app/manifest.ts'),/display: 'standalone'/);
  const install=read('app/install-prompt.tsx');
  assert.doesNotMatch(install,/sessionStorage|guardians-install-dismissed/);
  assert.match(install,/rememberOffer\(false\)/);
  assert.match(install,/Add to Home Screen/);
  assert.match(install,/appinstalled/);
  const prompt=read('app/notification-prompt.tsx');
  assert.match(prompt,/Notification.requestPermission/);
  const enrollment=read('app/device-push.ts');
  assert.match(enrollment,/pushManager.subscribe/);
  assert.match(enrollment,/subscriptionMarker\(owner,subscription\)/);
  const route=read('app/api/push-subscription/route.ts');
  assert.match(route,/await sameOrigin\(\)/);
  assert.match(route,/await currentAdmin\(\)/);
  assert.match(route,/await currentPlayer\(\)/);
  assert.match(route,/encrypt\(JSON.stringify\(subscription\)\)/);
});
