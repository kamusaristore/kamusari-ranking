import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTVAccess} from './tv-access.mjs';
function fixture(user,role){let reads=0;const calls=[];const client={auth:{getUser:async()=>({data:{user}})},rpc:async name=>{calls.push(name);return {data:role}}};return {client,calls,access:createTVAccess(client,async()=>{reads++;return {seasons:['official']}}),reads:()=>reads};}
test('signed-out visitors and regular players cannot load the TV presentation',async()=>{
  for(const [user,role] of [[null,true],[{id:'player'},false]]){const f=fixture(user,role);await assert.rejects(f.access.load(),e=>e.access===true);assert.equal(f.reads(),0);}
});
test('administrators are rechecked and use only the official public publication',async()=>{
  const f=fixture({id:'admin'},true);assert.deepEqual((await f.access.load()).publication,{seasons:['official']});
  f.client.rpc=async()=>({data:false});await assert.rejects(f.access.load(),e=>e.access);assert.equal(f.reads(),1);assert.deepEqual(f.calls,['ranking_is_admin']);
});
test('logout prevents a pending response from restoring presentation access',async()=>{
  let finish;const f=fixture({id:'admin'},true);const access=createTVAccess(f.client,()=>new Promise(resolve=>{finish=resolve}));
  const pending=access.load();await new Promise(resolve=>setImmediate(resolve));access.invalidate();finish({seasons:[]});await assert.rejects(pending,e=>e.access);
  assert.throws(()=>access.assertCurrent(0),e=>e.access);
});
test('failed role checks fail closed without reading the ranking',async()=>{
  const f=fixture({id:'admin'},true);f.client.rpc=async()=>({error:{message:'unavailable'}});await assert.rejects(f.access.load(),e=>e.access);assert.equal(f.reads(),0);
});
