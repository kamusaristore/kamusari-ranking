const test = require('node:test');
const assert = require('node:assert/strict');
const nav = require('./navigation-data');
const base = 'https://preview.example/';
test('old shared player and eternal links still choose their ranking', () => {
  assert.deepEqual(nav.read(base+'?temporada=op17&jogador=ARKROS'), {section:'ranking',view:'season'});
  assert.deepEqual(nav.read(base+'?visao=eternas&jogador=ARKROS'), {section:'eternas',view:'eternal'});
  assert.equal(nav.read(base).section,'ranking');
  assert.equal(nav.read(base+'?aba=inicio').section,'ranking');
  assert.equal(nav.read(base+'#inicio').section,'ranking');
});
test('navigation resets the player but keeps season and independent crew scope', () => {
  const url=nav.link(base+'?temporada=op17&jogador=ARKROS#ranking','eternas');
  assert.equal(url.searchParams.get('temporada'),'op17');
  assert.equal(url.searchParams.has('jogador'),false);
  assert.equal(nav.read(url).view,'eternal');
  assert.equal(nav.read(nav.link(url,'bandos')).view,'eternal');
  assert.equal(nav.read(nav.link(url,'ranking')).view,'season');
});
test('legacy anchors and invalid sections have safe defaults', () => {
  assert.equal(nav.read(base+'#titulos').section,'titulos');
  assert.equal(nav.read(base+'#bando-123').section,'bandos');
  assert.equal(nav.read(base+'?aba=unknown').section,'ranking');
  assert.throws(()=>nav.link(base,'unknown'));
});
