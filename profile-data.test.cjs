const {test}=require('node:test');
const assert=require('node:assert/strict');
const P=require('./profile-data');
test('public nickname overlays preserve confirmed aliases and separate different people',()=>{
  const profiles=P.index([{player_key:'bernardo arinston',display_name:'Berni',avatar_path:null},{player_key:'joca',display_name:'Capitão Joca',avatar_path:null}]);
  assert.equal(P.get(profiles,'BERNARDO').displayName,'Berni');
  assert.equal(P.get(profiles,'BERNARDO ARINSTON').displayName,'Berni');
  assert.equal(P.get(profiles,'JOCARVAL'),null);
  assert.equal(P.get(profiles,'JOCA').displayName,'Capitão Joca');
});
test('avatar paths cannot inject remote URLs or escape the image bucket',()=>{
  const base='https://example.supabase.co';
  const path='12345678-1234-1234-1234-123456789abc/12345678-1234-1234-1234-123456789abc.jpg';
  assert.equal(P.avatarURL(base,path),base+'/storage/v1/object/public/ranking-avatars/'+path);
  for(const bad of ['javascript:alert(1)','https://evil.example/a.jpg','../admin','123/../../foo.svg',path+'?secret=x',path.replace('.jpg','.svg')])assert.equal(P.avatarURL(base,bad),null);
  assert.equal(P.avatarURL('https://supabase.co.evil.example',path),null);
  assert.equal(P.avatarURL('http://example.supabase.co',path),null);
});
test('profile projection keeps identity keys and omits sensitive extra fields',()=>{
  const row={player_key:'arkros',display_name:'Novo apelido',avatar_path:null,email:'private@example.invalid',user_id:'private',bounty:999};
  const profiles=P.index([row]);
  assert.deepEqual(P.get(profiles,'ARKROS'),{displayName:'Novo apelido',avatarPath:null,faction:'pirate'});
  assert.equal(row.player_key,'arkros');
  assert.equal(P.get(profiles,'Novo apelido'),null);
});
test('only known factions are exposed and missing preferences preserve the pirate style',()=>{
  const map=P.index([{player_key:'vt',display_name:'VT',faction:'marine'},{player_key:'arkros',display_name:'Arkros',faction:'pirate'},{player_key:'unknown',display_name:'Unknown',faction:'<script>'}]);
  assert.equal(P.get(map,'VT').faction,'marine');
  assert.equal(P.get(map,'ARKROS').faction,'pirate');
  assert.equal(P.get(map,'unknown').faction,'pirate');
});
