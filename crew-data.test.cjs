const test=require('node:test'),assert=require('node:assert/strict');
const {rank,imageURL}=require('./crew-data.js');
test('crew rewards follow accepted canonical identities, not nicknames or invitations',()=>{
  const crews=[{id:'a',name:'Alfa',members:[{player_key:'vt'},{player_key:'arkros'}]}, {id:'b',name:'Bravo',members:[{player_key:'joca'},{player_key:'absent'}]}];
  const result=rank(crews,[{name:'VT',bounty:41500000},{name:'ARKROS',bounty:42500000},{name:'JOCA',bounty:3000000},{name:'JOCARVAL',bounty:9000000}]);
  assert.deepEqual(result.map(c=>[c.id,c.bounty]),[['a',84000000],['b',3000000]]);
  assert.equal(result[1].members[1].player,null);
});
test('eternal totals use career keys and duplicate members cannot inflate the sum',()=>{
  assert.equal(rank([{name:'Teste',members:[{player_key:'vt'},{player_key:'vt'}]}],[{key:'vt',name:'VT',bounty:82000000}])[0].bounty,82000000);
});
test('crew emblems only use validated public storage paths',()=>{
  const path='11111111-1111-1111-1111-111111111111/22222222-2222-2222-2222-222222222222.jpg';
  assert.equal(imageURL('https://innrdxfmkouavlujbgrf.supabase.co',path),'https://innrdxfmkouavlujbgrf.supabase.co/storage/v1/object/public/ranking-crews/'+path);
  assert.equal(imageURL('https://evil.example',path),null);
  assert.equal(imageURL('https://innrdxfmkouavlujbgrf.supabase.co','../private/file'),null);
});
