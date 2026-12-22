import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import test from 'node:test';

registerHooks({resolve(name, ctx, next) {
  if (name === 'server-only') return {shortCircuit:true, url:'data:text/javascript,export{}'};
  return next(name, ctx);
}});
const {sendSetupEmail, setupMailReady} = await import('../lib/setup-email.ts');

test('Brevo sends a single private code and requires a message receipt', async t => {
  const post = t.mock.method(globalThis, 'fetch', async () => Response.json({messageId:'receipt'}, {status:201}));
  process.env.GUARDIANS_CODE_FROM = 'sender@example.test\n';
  process.env.GUARDIANS_BREVO_KEY = ' ';
  const recipient = 'player@example.test';
  assert.equal(setupMailReady(), false);
  await assert.rejects(sendSetupEmail(recipient, '012345'));
  process.env.GUARDIANS_BREVO_KEY = 'test-only\r\n';
  assert.equal(setupMailReady(), true);
  await assert.rejects(sendSetupEmail(recipient, '12345'));
  assert.equal(post.mock.callCount(), 0);
  await sendSetupEmail(recipient, '012345');
  const [url, request] = post.mock.calls[0].arguments;
  assert.equal(url, 'https://api.brevo.com/v3/smtp/email');
  assert.equal(request.method, 'POST');
  assert.equal(request.redirect, 'error');
  assert.equal(request.headers['api-key'], 'test-only');
  assert.ok(!request.body.includes('test-only'));
  const message = JSON.parse(request.body);
  assert.equal(message.sender.email, 'sender@example.test');
  assert.deepEqual(message.to, [{email:recipient}]);
  assert.ok(!message.subject.includes('012345'));
  for (const body of [message.textContent, message.htmlContent]) {
    assert.match(body, /012345/);
    assert.match(body, /10 minutes/);
  }
  for (const status of [200, 401, 429, 503]) {
    post.mock.mockImplementation(async () => Response.json({}, {status}));
    await assert.rejects(sendSetupEmail(recipient, '012345'), /Email delivery unavailable/);
  }
});
