(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./ranking-data.js'), require('./career-data.js'));
  else root.TitleData = factory(root.RankingData, root.CareerData);
})(typeof globalThis === 'object' ? globalThis : this, function (D, C) {
  'use strict';
  const TITLES = ['Rei dos Piratas', 'Yonkou', 'Shichibukai'];
  // The season registry is newest first. Ranking filters never alter this archive.
  function completed(seasons) { return seasons.some(s => s.status) ? seasons.filter(s => s.status === 'archived') : seasons.slice(1); }
  function latestCompleted(seasons) { return completed(seasons)[0] || null; }
  function holders(season, title) {
    return (season?.data?.players || []).filter(p => D.normalize(p.title) === D.normalize(title));
  }
  function forPlayer(player, seasons) {
    const names = new Set([player.name, ...(player.aliases || [])].map(n => C.identity(n).key));
    const ids = new Set([player.bandaiId, ...(player.seasons || []).map(s => s.player.bandaiId)].filter(Boolean));
    return completed(seasons).flatMap(season => {
      const entries = season.data?.players || [];
      const match = entries.find(p => p.bandaiId && ids.has(p.bandaiId)) || entries.find(p => {
        // Conflicting known member IDs must not merge two different people.
        if (p.bandaiId && ids.size && !ids.has(p.bandaiId)) return false;
        return names.has(C.identity(p.name).key);
      });
      const title = TITLES.find(t => D.normalize(t) === D.normalize(match?.title));
      return title ? [{ season, player: match, title }] : [];
    });
  }
  return { TITLES, completed, latestCompleted, holders, forPlayer };
});
