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

test('raw weekly results count best wins and every champion bonus, including two titles', () => {
  const csv = 'Jogador,Bandai,Recompensa Atual,Título,Vitórias totais,18/11,22/11,25/11,29/11\nARKROS,0000531749,6200000,,6.2,2,,4.1,4.1\nA,,4100000,,4.1,3.1,4,,\nB,,3000000,,3,1,1,2,\nC,,0,,0,0,,,\n';
  const s = D.parseSheet(csv, 2026, {weeklyBest:true});
  const p = s.players[0];
  assert.equal(p.bandaiId, '0000531749');
  assert.equal(p.stats.wins, 6); assert.equal(p.stats.bonuses, 2); assert.equal(p.mismatch, false);
  assert.equal(p.history[3].actualWins, 4); assert.equal(p.history[3].wins, 0);
  assert.equal(p.history[3].units, 1); assert.equal(p.history[3].status, 'counted');
  assert.equal(p.history[0].week, '2026-11-18'); assert.equal(p.history[2].week, '2026-11-25');
  const a = s.players.find(p => p.name === 'A');
  assert.equal(a.stats.wins, 4); assert.equal(a.stats.bonuses, 1); assert.equal(a.mismatch, false);
  const b = s.players.find(p => p.name === 'B');
  assert.equal(b.stats.wins, 3); assert.equal(b.history[1].status, 'discarded'); assert.equal(b.history[1].actualWins, 1);
  const c = s.players.find(p => p.name === 'C');
  assert.equal(c.stats.recorded, 1); assert.equal(c.history[1].status, 'absent');
});

test('reordered columns retain identity and official totals; legacy X still works', () => {
  const csv = '29/11,Vitórias totais,Título,Jogador,25/11,Recompensa Atual,Bandai\nX,3.1,Rei dos Piratas,A,3.1,3100000,0000001234\n';
  const p = D.parseSheet(csv).players[0];
  assert.equal(p.bandaiId, '0000001234'); assert.equal(p.bounty, 3100000);
  assert.equal(p.stats.wins, 3); assert.equal(p.history[1].status, 'discarded');
  assert.equal(p.mismatch, false);
});

test('20-player pages preserve absolute ranks and clamp after filtering', () => {
  const players = Array.from({length:83}, (_,i) => ({rank:i+1}));
  assert.deepEqual([1,2,3,4,5].map(p => D.paginate(players,p).items.length), [20,20,20,20,3]);
  assert.equal(D.paginate(players,2).items[0].rank, 21);
  assert.equal(D.paginate(players,99).page, 5);
  assert.equal(D.paginate(players,-1).page, 1);
  assert.equal(D.paginate(players.slice(0,3),5).page, 1);
  assert.deepEqual(D.paginate([],5), {items:[],page:1,totalPages:1,start:0,end:0,total:0});
});

test('OP18 onward keeps both daily win counts while older seasons retain legacy rules', () => {
  for (const code of ['OP18','OP19','OP20','OP100']) assert.equal(D.usesWeeklyBest(code),true);
  for (const code of ['OP15','OP16','OP17','other']) assert.equal(D.usesWeeklyBest(code),false);
  const p=D.parseSheet('Jogador,Recompensa Atual,Vitórias totais,25/11,29/11\nA,3000000,3,1,3',2026,{weeklyBest:true}).players[0];
  assert.deepEqual(p.history.map(e=>e.actualWins),[1,3]);
  assert.deepEqual(p.history.map(e=>e.countsWins),[false,true]);
  assert.equal(p.stats.wins,3); assert.equal(p.stats.recorded,2);
});

test('a .2 carrying both champion titles is not added to the other day twice', () => {
  const p=D.parseSheet('Jogador,Recompensa Atual,Vitórias totais,18/11,25/11,29/11\nARKROS,6200000,6.2,2,4.1,4.2',2026,{weeklyBest:true}).players[0];
  assert.deepEqual(p.history.map(e=>e.actualWins),[2,4,4]);
  assert.deepEqual(p.history.map(e=>e.countsWins),[true,false,true]);
  assert.equal(p.stats.bonuses,2); assert.equal(p.stats.wins,6); assert.equal(p.mismatch,false);
  assert.deepEqual(p.history.map(e=>e.units),[20,1,41]);
});
