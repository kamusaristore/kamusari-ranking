(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NavigationData = factory();
})(typeof globalThis === 'object' ? globalThis : this, function() {
  const sections = ['ranking', 'eternas', 'bandos', 'titulos', 'regras'];
  function read(href) {
    const url = new URL(href);
    const explicit = url.searchParams.get('aba') === 'inicio' ? 'ranking' : url.searchParams.get('aba');
    const hash = url.hash === '#inicio' ? 'ranking' : url.hash.slice(1);
    const section = sections.includes(explicit) ? explicit
      : sections.includes(hash) ? hash
      : hash.startsWith('bando-') ? 'bandos'
      : url.searchParams.get('visao') === 'eternas' ? 'eternas'
      : 'ranking';
    const view = section === 'eternas' ? 'eternal'
      : section === 'ranking' ? 'season'
      : url.searchParams.get('visao') === 'eternas' ? 'eternal' : 'season';
    return { section, view };
  }
  function link(href, section) {
    if (section === 'inicio') section = 'ranking';
    if (!sections.includes(section)) throw new Error('Aba desconhecida');
    const url = new URL(href);
    url.searchParams.set('aba', section);
    url.searchParams.delete('jogador'); url.hash = '';
    if (section === 'eternas') url.searchParams.set('visao', 'eternas');
    if (section === 'ranking') url.searchParams.delete('visao');
    return url;
  }
  return { read, link, sections };
});
