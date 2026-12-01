(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./career-data.js'));
  else root.ProfileData = factory(root.CareerData);
})(typeof globalThis === 'object' ? globalThis : this, function (career) {
  'use strict';
  function index(rows) {
    const map = new Map();
    for (const row of rows || []) {
      if (typeof row.player_key !== 'string' || typeof row.display_name !== 'string') continue;
      map.set(row.player_key, { displayName: row.display_name, avatarPath: row.avatar_path || null, faction: row.faction === 'marine' ? 'marine' : 'pirate' });
    }
    return map;
  }
  function get(map, name) { return map.get(career.identity(name).key) || null; }
  function avatarURL(base, path) {
    if (!path || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(path)) return null;
    let url; try { url = new URL(base); } catch { return null; }
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.supabase.co')) return null;
    return url.origin + '/storage/v1/object/public/ranking-avatars/' + path;
  }
  return { index, get, avatarURL };
});
