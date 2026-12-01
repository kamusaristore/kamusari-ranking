const {test} = require('node:test');
const assert = require('node:assert/strict');
const T = require('./title-data.js');
const season = (id, players=[]) => ({id,code:id.toUpperCase(),data:{players}});
const player = (name,title,bounty=0,bandaiId='') => ({name,title,bounty,bandaiId});
test('honors always use the latest completed season, regardless of ranking selection', () => {
  const seasons = [season('op18'),season('op17'),season('op16')];
  for (const selected of seasons) {
    assert.equal(T.latestCompleted(seasons,selected).id,'op17');
  }
  assert.equal(T.latestCompleted([season('op19'),...seasons]).id,'op18');
  assert.equal(T.latestCompleted([season('op18')]),null);
});
test('holders and rewards come from the same completed season, never the current one', () => {
  const seasons = [season('op18',[player('Current','Rei dos Piratas',99)]),season('op17',[player('Previous','Rei dos Piratas',12)])];
  assert.deepEqual(T.holders(T.latestCompleted(seasons),'Rei dos Piratas'),[seasons[1].data.players[0]]);
});
test('profile titles cover all closed seasons and exclude the ongoing season', () => {
  const p = player('Arkros','',0,'0000531749');
  const seasons = [season('op18',[player('Arkros','Rei dos Piratas')]),season('op17',[player('Old name','Yonkou',30,p.bandaiId)]),season('op16',[player('ARKROS','Shichibukai',19)])];
  assert.deepEqual(T.forPlayer(p,seasons).map(e=>[e.season.id,e.title,e.player.bounty]),[['op17','Yonkou',30],['op16','Shichibukai',19]]);
});
test('only confirmed aliases merge and conflicting Bandai IDs stay separate', () => {
  const seasons = [season('op18'),season('op17',[player('BERNARDO','Yonkou'),player('JOCARVAL','Shichibukai'),player('Same name','Yonkou',0,'0000000002')])];
  assert.equal(T.forPlayer(player('BERNARDO ARINSTON',''),seasons).length,1);
  assert.equal(T.forPlayer(player('JOCA',''),seasons).length,0);
  assert.equal(T.forPlayer(player('Same name','',0,'0000000001'),seasons).length,0);
});
test('missing seasons and untitled players do not invent awards', () => {
  assert.deepEqual(T.forPlayer(player('A',''),[season('op18'),{id:'op17'},season('op16',[player('A','')])]),[]);
  assert.deepEqual(T.holders(null,'Yonkou'),[]);
});
