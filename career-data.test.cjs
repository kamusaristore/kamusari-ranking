const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const D = require('./ranking-data.js');
const C = require('./career-data.js');
function season(id, rows, day = '04/11') {
  return { id, name: id, code: id.toUpperCase(), year: 2026, data: D.parseSheet(`Jogador,Recompensa Atual,Titulo,Vitorias Totais,${day}\n${rows.join('\n')}`) };
}
test('eternal rewards sum official season totals and retain each contribution', () => {
  const older = season('op15', ['Pirata,5100000,Yonkou,5.1,2'], '04/03');
  const newer = season('op17', ['Pirata,3100000,,3.1,3.1']);
  const result = C.aggregate([newer, older]);
  const p = result.players[0];
  assert.equal(p.bounty, 8200000);
  assert.equal(p.seasonCount, 2);
  assert.equal(p.stats.bonuses, 1);
  assert.equal(p.mismatch, true);
  assert.deepEqual(p.seasons.map(s => s.id), ['op15', 'op17']);
  assert.deepEqual(p.history.map(e => e.cumulative), [51, 82]);
  assert.equal(older.data.players[0].bounty, 5100000);
});
test('only confirmed identities merge; JOCA and JOCARVAL stay separate', () => {
  const a = season('a', ['BERNARDO,2000000,,2,2', 'JOCA,1000000,,1,1'], '04/03');
  const b = season('b', ['BERNARDO ARINSTON,3000000,,3,3', 'JOCARVAL,4000000,,4,4']);
  const d = C.aggregate([a, b]);
  assert.equal(d.players.length, 3);
  const bernardo = d.players.find(p => p.name === 'BERNARDO ARINSTON');
  assert.equal(bernardo.bounty, 5000000);
  assert.deepEqual(bernardo.aliases, ['BERNARDO', 'BERNARDO ARINSTON']);
  assert.notEqual(C.identity('JOCA').key, C.identity('JOCARVAL').key);
});
test('blank seasons do not count as played, but a zero-result tournament does', () => {
  const d = C.aggregate([season('a', ['Pirata,0,,0,'], '04/03'), season('b', ['Pirata,0,,0,0'])]);
  assert.equal(d.players[0].seasonCount, 1);
  assert.equal(d.players[0].stats.recorded, 1);
  assert.equal(d.players[0].stats.wins, 0);
});
test('reject incomplete data and duplicates instead of presenting inflated or partial totals', () => {
  const a = season('a', ['Pirata,1000000,,1,1']);
  assert.throws(() => C.aggregate([a, { id: 'missing' }]));
  assert.throws(() => C.aggregate([a, a]));
  assert.throws(() => C.aggregate([season('dup', ['BERNARDO,1000000,,1,1', 'BERNARDO ARINSTON,1000000,,1,1'])]));
  assert.throws(() => C.aggregate([season('invalid', ['Pirata,,,,'])]));
});
test('new season adds to the legacy without resetting it; ties have stable order', () => {
  const a = season('a', ['Z,1000000,,1,1', 'A,1000000,,1,1'], '04/03');
  const b = season('b', ['Z,2000000,,2,2']);
  assert.deepEqual(C.aggregate([a]).players.map(p => p.name), ['A', 'Z']);
  assert.equal(C.aggregate([a, b]).players[0].bounty, 3000000);
});
test('all real seasons conserve every official reward and combine Bernardo only', { skip: !fs.existsSync('../op-ranking-fixtures/op15.csv') }, () => {
  const seasons = ['op15', 'op16', 'op17'].map(id => ({ id, code: id.toUpperCase(), name: id, year: 2026, data: D.parseSheet(fs.readFileSync(`../op-ranking-fixtures/${id}.csv`, 'utf8')) }));
  const d = C.aggregate(seasons);
  const sum = seasons.reduce((total, s) => total + s.data.players.reduce((n, p) => n + p.bounty, 0), 0);
  assert.equal(d.totalBounty, sum);
  assert.equal(d.players.find(p => p.name === 'ARKROS').bounty, 82700000);
  const bernardo = d.players.filter(p => p.aliases.includes('BERNARDO'));
  assert.equal(bernardo.length, 1);
  assert.equal(bernardo[0].name, 'BERNARDO ARINSTON');
  assert.ok(d.players.some(p => p.name === 'JOCA'));
  assert.ok(d.players.some(p => p.name === 'JOCARVAL'));
});

