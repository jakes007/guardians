import test from 'node:test';
import assert from 'node:assert/strict';
import {validNotice} from '../lib/notice-policy.ts';
import {generateRequestDetails,generateVAPIDKeys} from 'web-push';

const first={id:'a'.repeat(36),link:'b'.repeat(64)},second={id:'c'.repeat(36),link:'d'.repeat(64)};
const draft={title:'Practice',message:'Friday',key:'f'.repeat(36),push:false,to:[first]};
test('Private ledger updates cannot target a different player or a group',()=>{
  const notice={...draft,source:{kind:'player',player:first.id,id:'payment'}};
  assert.ok(validNotice(notice));
  assert.equal(validNotice({...notice,to:[second]}),false);
  assert.equal(validNotice({...notice,to:[first,second]}),false);
});
test('Club announcements require explicit, unique recipients and bounded content',()=>{
  assert.ok(validNotice({...draft,to:[first,second]}));
  for(const change of [{to:[]},{to:[first,first]},{title:' '},{message:'x'.repeat(1001)},{push:'yes'},{source:{kind:'fixture',id:'../invalid'}}]){
    assert.equal(validNotice({...draft,...change}),false);
  }
});
test('Device signal is signed and carries no message content',()=>{
  const endpoint='https://fcm.googleapis.com/fcm/send/test';
  const request=generateRequestDetails({endpoint},null,{vapidDetails:{subject:'mailto:club@example.org',...generateVAPIDKeys()},TTL:3600});
  assert.equal(request.body,null);
  assert.ok(request.headers.Authorization);
});
