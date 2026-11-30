(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PirateCharacters = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  // References include historical bounties, not just current-story values.
  // Portrait sources and bounty references are documented in ART-SOURCES.md.
  // Observed season peaks: OP15 27.1M, OP16 30.2M, OP17 42.5M (2026-11-30).
  // A finite collection up to 60M covers this range with room for growth.
  const characters = [
    { key: 'chopper', name: 'Chopper', bounty: 1000, era: 'Após Wano' },
    { key: 'alvida', name: 'Alvida', bounty: 5000000, era: 'East Blue' },
    { key: 'buggy', name: 'Buggy', bounty: 15000000, era: 'East Blue' },
    { key: 'nami', name: 'Nami', bounty: 16000000, era: 'Após Enies Lobby' },
    { key: 'foxy', name: 'Foxy', bounty: 24000000, era: 'Long Ring Long Land' },
    { key: 'luffy', name: 'Monkey D. Luffy', bounty: 30000000, era: 'Após Arlong Park' },
    { key: 'brook', name: 'Brook', bounty: 33000000, era: 'Piratas Rumbar' },
    { key: 'sarquiss', name: 'Sarquiss', bounty: 38000000, era: 'Jaya' },
    { key: 'roshio', name: 'Roshio', bounty: 42000000, era: 'Jaya' },
    { key: 'zoro', name: 'Roronoa Zoro', bounty: 60000000, era: 'Após Alabasta' }
  ];
  function nearest(value) {
    const amount = Number.isFinite(value) ? Math.max(0, value) : 0;
    return characters.reduce((best, character) => Math.abs(character.bounty - amount) < Math.abs(best.bounty - amount) ? character : best);
  }
  return { characters, nearest };
});
