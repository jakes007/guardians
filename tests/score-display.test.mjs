import test from 'node:test';
import assert from 'node:assert/strict';
import {acceptsDisplayMessage,displayMessage,isDisplaySnapshot,displayRoute} from '../app/score-display/protocol.ts';
const origin='https://guardians.test',channel='11111111-1111-4111-8111-111111111111',peer={};
const side={name:'Sample',left:501,legs:0,average:'0.00',last:'',checkout:[],state:'throw'};
const snapshot={kind:'match',title:'Board 1',format:'501 | First to 2',status:'Live',sides:[side,{...side,state:'idle'}]};
test('accepts only the exact source, origin, channel and protocol',()=>{
  const e={source:peer,origin,data:displayMessage(channel,'snapshot',snapshot)};
  assert.equal(acceptsDisplayMessage(e,peer,origin,channel,'snapshot'),true);
  for(const bad of [{...e,source:{}},{...e,origin:'https://other.test'},{...e,data:displayMessage('22222222-2222-4222-8222-222222222222','snapshot',snapshot)},{...e,data:{...e.data,protocol:'wrong'}},{...e,data:displayMessage(channel,'request')}])assert.equal(acceptsDisplayMessage(bad,peer,origin,channel,'snapshot'),false);
  assert.equal(acceptsDisplayMessage(e,null,origin,channel,'snapshot'),false);
  assert.equal(displayRoute,'/score-display');
});
test('validates score and practice snapshots, rejecting malformed state',()=>{
  assert.ok(isDisplaySnapshot(snapshot));
  assert.ok(isDisplaySnapshot({...snapshot,sides:[{...side,member:'First',partner:'Second',state:'winner',left:0,legs:2},side]}));
  for(const bad of [null,{}, {...snapshot,sides:[side]}, {...snapshot,sides:[side,{...side,left:-1}]}, {...snapshot,sides:[side,{...side,state:'command'}]}])assert.equal(isDisplaySnapshot(bad),false);
  const practice={kind:'practice',title:'Niners',status:'Practice',target:193,left:133,attempt:1,darts:6,closed:0,player:'Solo',visits:[60,null,null],checkout:['T20','T19','D8']};
  assert.ok(isDisplaySnapshot(practice));
  assert.equal(isDisplaySnapshot({...practice,visits:[60,null]}),false);
});
test('request and end messages carry no score or credentials',()=>{
  assert.deepEqual(Object.keys(displayMessage(channel,'request')).sort(),['channel','protocol','type']);
  assert.deepEqual(Object.keys(displayMessage(channel,'ended')).sort(),['channel','protocol','type']);
  assert.equal('token' in displayMessage(channel,'snapshot',snapshot),false);
});