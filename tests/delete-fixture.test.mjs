import test from 'node:test';
import assert from 'node:assert/strict';
import {deleteFixtureData} from '../lib/delete-fixture.ts';

function fixture(){
  const path='events/'+'a'.repeat(64);
  const children=['games','rounds','stations','access','older'];
  const ref={path,listCollections:async()=>children.map(id=>({id})),collection:name=>({select:()=>name})};
  const writes=[];
  const db={runTransaction:fn=>fn({
    get:async q=>q===ref?{exists:true,get:()=>5}:{docs:[{ref:{path:path+'/'+q+'/one'}}]},
    delete:doc=>writes.push(doc.path)
  })};
  return {db,ref,writes,children};
}

test('confirmed deletion includes every fixture collection and the parent in one transaction',async()=>{
  const {db,ref,writes,children}=fixture();
  assert.equal(await deleteFixtureData(db,ref,5),true);
  assert.equal(writes.pop(),ref.path);
  assert.deepEqual(writes.sort(),children.map(name=>ref.path+'/'+name+'/one').sort());
});

test('stale revisions and paths outside events do not delete anything',async()=>{
  const {db,ref,writes}=fixture();
  assert.equal(await deleteFixtureData(db,ref,4),false);
  assert.equal(await deleteFixtureData(db,{...ref,path:'players/'+'a'.repeat(64)},5),false);
  assert.deepEqual(writes,[]);
});
