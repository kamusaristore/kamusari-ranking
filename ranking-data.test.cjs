const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const D = require('./ranking-data.js');
test('CSV preserves quotes, Unicode, blank cells, CRLF and embedded newlines', () => {
  assert.deepEqual(D.parseCSV('\uFEFFNome,Valor\r\n"João, \"\"Pirata\"\"",3.1\r\n"A\nB",\r\n'), [['Nome', 'Valor'], ['João, "Pirata"', '3.1'], ['A\nB', '']]);
});
test('zero, discarded and empty results remain different; champion bonus is not a win', () => {
  assert.equal(D.eventValue('0').status, 'counted');
  assert.equal(D.eventValue('').status, 'absent');
  assert.equal(D.eventValue(' x ').status, 'discarded');
  assert.equal(D.eventValue('invalid').status, 'unknown');
  assert.deepEqual(D.eventValue('3.1'), { status: 'counted', wins: 3, bonus: 1, units: 31 });
  assert.equal(D.eventValue('0,1').wins, 0);
});
test('official standings and titles are never replaced by history calculations', () => {
  const csv = 'Jogador,Recompensa Atual,Título,Vitórias totais,04/11,08/11,ANULADO,11/11\nA,"฿5,000,000.00",,5,3.1,X,99,0\nB,"฿4,000,000.00",Rei dos Piratas,4,4,,,\n';
  const s = D.parseSheet(csv);
  assert.equal(s.players[0].name, 'A'); assert.equal(s.players[0].bounty, 5000000);
  assert.equal(s.players[1].title, 'Rei dos Piratas'); assert.equal(s.players[0].stats.wins, 3);
  assert.equal(s.players[0].stats.units, 31); assert.equal(s.players[0].mismatch, true);
  assert.equal(s.dates.length, 3); assert.equal(s.players[0].history[0].week, s.players[0].history[1].week);
  assert.notEqual(s.players[0].history[1].week, s.players[0].history[2].week);
});
test('invalid or unauthorized page is rejected instead of showing demonstration standings', () => {
  assert.throws(() => D.parseSheet('<html>Login</html>'));
  assert.throws(() => D.parseSheet('A,B\n1,2'));
});
test('search ignores case and accents without changing positions', () => {
  const players = [{name:'João',title:'Yonkou',rank:4},{name:'JOCA',title:'',rank:5}];
  assert.deepEqual(D.filterPlayers(players, 'joao', 'yonkou'), [players[0]]);
});
test('all three real season exports preserve every date and official player total', {skip: !fs.existsSync(path.join(__dirname, '../op-ranking-fixtures/op17.csv'))}, () => {
  for (const [season, dates] of [['op17',25], ['op16',17], ['op15',15]]) {
    const file = path.join(__dirname, '../op-ranking-fixtures', season + '.csv');
    const text = fs.readFileSync(file, 'utf8'), sheet = D.parseSheet(text);
    const source = D.parseCSV(text).slice(1).filter(r => r[0]?.trim());
    assert.equal(sheet.players.length, source.length);
    assert.equal(sheet.dates.length, dates, season);
    for (const row of source) {
      const p = sheet.players.find(p => p.name === row[0].trim());
      assert.equal(p.officialPoints, D.number(row[3])); assert.equal(p.bounty, D.number(row[1]));
    }
    if (season === 'op17') {
      const p = sheet.players.find(p => p.name === 'ARKROS');
      assert.equal(p.officialPoints, 42.5);
      for (const label of ['04/11','08/11','11/11','18/11','29/11']) assert.ok(sheet.dates.some(d => d.label === label));
      assert.ok(p.stats.discarded > 0); assert.ok(Number.isInteger(p.stats.wins));
    }
  }
});
