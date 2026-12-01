(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ranking-data.js'));
  else root.CareerData = factory(root.RankingData);
})(typeof globalThis === 'object' ? globalThis : this, function (D) {
  'use strict';
  const normalize = name => D.normalize(name).replace(/\s+/g, ' ');
  // Identity confirmed by Gustavo. JOCA and JOCARVAL are different people.
  const identities = [{ name: 'BERNARDO ARINSTON', aliases: ['BERNARDO', 'BERNARDO ARINSTON'] }];
  function identity(name) {
    const known = identities.find(person => person.aliases.some(alias => normalize(alias) === normalize(name)));
    return { key: normalize(known?.name || name), name: known?.name || name };
  }
  function aggregate(seasons) {
    if (!seasons.length || seasons.some(s => !Array.isArray(s.data?.players))) throw new Error('Todas as temporadas precisam estar disponíveis');
    if (new Set(seasons.map(s => s.id)).size !== seasons.length) throw new Error('Temporada duplicada');
    const ordered = [...seasons].sort((a, b) => (a.data.dates[0]?.iso || `${a.year}-01-01`).localeCompare(b.data.dates[0]?.iso || `${b.year}-01-01`) || Number(a.code.slice(2))-Number(b.code.slice(2)));
    const players = new Map();
    for (const season of ordered) {
      const seen = new Set();
      for (const entry of season.data.players) {
        const person = identity(entry.name);
        if (seen.has(person.key)) throw new Error('Jogador duplicado na temporada: ' + person.name);
        seen.add(person.key);
        if (!Number.isFinite(entry.bounty) || entry.bounty < 0) throw new Error('Recompensa indisponível: ' + entry.name);
        if (!players.has(person.key)) players.set(person.key, { key: person.key, name: person.name, aliases: [], bounty: 0, title: '', seasons: [], history: [], stats: { wins: 0, bonuses: 0, recorded: 0, counted: 0, discarded: 0, best: null, last: null, units: 0 }, mismatch: false });
        const p = players.get(person.key);
        p.name = person.name; // Latest season supplies the preferred spelling.
        if (!p.aliases.includes(entry.name)) p.aliases.push(entry.name);
        p.bounty += entry.bounty;
        p.seasons.push({ id: season.id, name: season.name, code: season.code, year: season.year, player: entry });
        if (entry.title) p.title = entry.title;
        for (const field of ['wins', 'bonuses', 'recorded', 'counted', 'discarded']) p.stats[field] += entry.stats[field];
        if (entry.stats.best !== null) p.stats.best = Math.max(p.stats.best ?? 0, entry.stats.best);
        if (entry.stats.last && (!p.stats.last || entry.stats.last > p.stats.last)) p.stats.last = entry.stats.last;
        p.mismatch ||= entry.mismatch;
      }
    }
    const result = [...players.values()];
    for (const p of result) {
      p.seasonCount = p.seasons.filter(s => s.player.bounty > 0 || s.player.stats.recorded > 0).length;
      p.stats.units = p.bounty / 100000;
      let cumulative = 0;
      p.history = p.seasons.map(s => {
        cumulative += s.player.bounty / 100000;
        return { label: s.code, iso: s.player.stats.last, status: 'counted', cumulative, units: s.player.bounty / 100000, wins: s.player.stats.wins, bonus: s.player.stats.bonuses };
      });
    }
    result.sort((a, b) => b.bounty - a.bounty || b.stats.bonuses - a.stats.bonuses || a.name.localeCompare(b.name, 'pt-BR'));
    result.forEach((p, i) => { p.rank = i + 1; });
    return { players: result, seasons: ordered.map(s => ({ id: s.id, name: s.name, code: s.code, year: s.year })), latest: ordered.map(s => s.data.latest).filter(Boolean).sort().at(-1) || null, totalBounty: result.reduce((sum, p) => sum + p.bounty, 0) };
  }
  return { identity, aggregate };
});
