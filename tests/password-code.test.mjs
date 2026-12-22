import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {issueCode,verifySetup,consumeSetup,setupNonce} from '../lib/password-code.ts';
process.env.GUARDIANS_OAUTH_KEY=randomBytes(32).toString('base64');
function store(){
  const values=new Map();
  return {values,doc:x=>x,runTransaction:fn=>fn({
    get:async k=>({exists:values.has(k),get:key=>values.get(k)?.[key]}),
    set:(k,v)=>values.set(k,v),update:(k,v)=>Object.assign(values.get(k),v),delete:k=>values.delete(k)
  })};
}
test('Six-digit code binds browser, player and email, then grants one password change',async()=>{
  const db=store(),n=setupNonce(),code=await issueCode(db,'email','uid',n);
  assert.match(code,/^\d{6}$/);
  assert.equal(await issueCode(db,'email','uid',setupNonce()),null);
  assert.equal(await verifySetup(db,'email',setupNonce(),code),null);
  assert.equal(await verifySetup(db,'other',n,code),null);
  const proof=await verifySetup(db,'email',n,code);
  assert.ok(proof);
  assert.equal(await verifySetup(db,'email',n,code),null);
  assert.equal(await consumeSetup(db,'email',n,proof,'other'),false);
  assert.equal(await consumeSetup(db,'email',n,proof,'uid'),true);
  assert.equal(await consumeSetup(db,'email',n,proof,'uid'),false);
});
test('Five incorrect attempts lock the challenge',async()=>{
  const db=store(),n=setupNonce(),code=await issueCode(db,'email','uid',n);
  for(let i=0;i<5;i++)assert.equal(await verifySetup(db,'email',n,code==='123456'?'000000':'123456'),null);
  assert.equal(await verifySetup(db,'email',n,code),null);
});
test('Expiry applies before and after confirming the code',async()=>{
  const db=store(),n=setupNonce(),code=await issueCode(db,'email','uid',n);
  const row=db.values.get('passwordSetup/email');
  assert.equal(row.expiresAt-row.issuedAt,600000);
  row.expiresAt=0;
  assert.equal(await verifySetup(db,'email',n,code),null);
  row.issuedAt=0;
  const next=await issueCode(db,'email','uid',n);
  const proof=await verifySetup(db,'email',n,next);
  db.values.get('passwordSetup/email').expiresAt=0;
  assert.equal(await consumeSetup(db,'email',n,proof,'uid'),false);
});
