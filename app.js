/* Kamusari ranking refresh · 2026-11-30. Results are administered in the league database. */
'use strict';
let SEASONS = [
  { id: 'op18', name: 'The Dominance of God', code: 'OP18', gid: '1643224615', year: 2026 },
  { id: 'op17', name: "The World's Strongest Warriors", code: 'OP17', gid: '34554867', year: 2026 },
  { id: 'op16', name: 'The Time of Battle', code: 'OP16', gid: '53154588', year: 2026 },
  { id: 'op15', name: "Adventure on Kami's Island", code: 'OP15', gid: '0', year: 2026 }
];
const $ = id => document.getElementById(id);
const esc = text => String(text ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = value => value === null ? '—' : Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 1 });
const bounty = value => value === null ? '—' : '฿ ' + Number(value).toLocaleString('pt-BR', { maximumFractionDigits: 0 });
const date = (iso, options = {}) => new Date(iso + 'T12:00:00Z').toLocaleDateString('pt-BR', { timeZone: 'UTC', ...options });
const shortDate = iso => date(iso, { day: '2-digit', month: '2-digit' });
const state = { section: 'ranking', view: 'season', season: SEASONS[0], cache: new Map(), pending: new Map(), player: null, historyFilter: 'all', page: 1, titlesLoading: true };
const dialog = $('profile-dialog');
function titleClass(title) { return /rei dos piratas/i.test(title) ? 'king' : /yonkou/i.test(title) ? 'yonkou' : /shichibukai/i.test(title) ? 'shichi' : ''; }
function badge(title) { return title ? `<span class="badge ${titleClass(title)}">${esc(title)}</span>` : '<span class="muted">—</span>'; }
function portrait(character, className = '', decorative = false) {
  return `<img class="${className}" src="${character.image || `op-${character.key}.jpg`}" alt="${decorative ? '' : esc(character.name)}" width="${character.image ? 1254 : 320}" height="${character.image ? 1254 : 320}" loading="lazy">`;
}
function displayName(p) { return window.PlayerAccount?.forPlayer(p.name)?.name || p.name; }
function playerPortrait(p, className = '', decorative = true) {
  const photo = window.PlayerAccount?.forPlayer(p.name)?.avatar;
  return photo ? `<img class="${className} player-photo" src="${esc(photo)}" data-photo-fallback="op-chopper.jpg" alt="${decorative ? '' : esc(displayName(p))}" width="320" height="320" loading="lazy">` : portrait({key: 'chopper', name: displayName(p)}, className, decorative);
}
function faction(p) { return window.PlayerAccount?.forPlayer(p.name)?.faction === 'marine' ? 'marine' : 'pirate'; }
function factionBadge(p) {
  const marine = faction(p) === 'marine';
  return `<span class="faction-badge faction-${marine ? 'marine' : 'pirate'}"><span aria-hidden="true">${marine ? '⚓' : '☠'}</span>${marine ? 'Marinha' : 'Pirata'}</span>`;
}
function wantedPoster(p) {
  const name = displayName(p).toLocaleUpperCase('pt-BR');
  const nameSize = Math.min(136, 1220 / Math.max(name.length, 1));
  const digits = Number(p.bounty).toLocaleString('pt-BR', {maximumFractionDigits:0});
  return `<span class="wanted-paper"><img class="wanted-template" src="wanted-template.png" width="1034" height="1521" alt="" fetchpriority="high">${playerPortrait(p, 'wanted-photo')}<svg class="wanted-lettering" viewBox="0 0 1034 1521" aria-hidden="true"><text class="wanted-dynamic-name" x="517" y="1218" text-anchor="middle" font-size="${nameSize}">${esc(name)}</text><text class="wanted-dynamic-bounty" x="542" y="1343" text-anchor="middle" textLength="560" lengthAdjust="spacingAndGlyphs">${digits}</text></svg></span><span class="sr-only">WANTED · ${esc(name)} · ${bounty(p.bounty)}</span><span class="wanted-caption">${isEternal() ? 'Recompensas eternas' : esc(state.season.name)+' · '+state.season.code}<span>Abrir diário de bordo ↗</span></span>`;
}
function posterDownloadTools() {
  const label = isEternal() ? 'Recompensa eterna' : `${state.season.name} · ${state.season.code}`;
  return `<section class="poster-download"><div><strong>Seu cartaz para impressão</strong><p>${esc(label)} · Foto e apelido do perfil</p></div><button class="button primary" type="button" id="download-poster">Baixar cartaz (JPEG)</button><p class="poster-download-status" id="poster-download-status" role="status" aria-live="polite"></p></section>`;
}
async function downloadPlayerPoster(button) {
  if (button.disabled || !state.player) return;
  const p = state.player, name = displayName(p), status = $('poster-download-status');
  const snapshot = { name, bounty: p.bounty, avatar: window.PlayerAccount?.forPlayer(p.name)?.avatar || null };
  const filename = PosterExport.filename(name, isEternal() ? 'eternas' : state.season.id);
  button.disabled = true; button.setAttribute('aria-busy', 'true');
  button.textContent = 'Gerando cartaz…'; status.textContent = 'Preparando a imagem em alta resolução…';
  try {
    const blob = await PosterExport.create(snapshot);
    if (!button.isConnected || !dialog.open) return;
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = filename; link.textContent = 'Salvar JPEG';
    status.textContent = 'Cartaz pronto. Se o download não iniciar, clique em ';
    status.append(link); link.click();
    const release = () => URL.revokeObjectURL(url);
    dialog.addEventListener('close', release, { once: true });
    // Also release downloads after navigation/re-rendering without a dialog close.
    setTimeout(release, 10 * 60 * 1000);
  } catch (error) {
    status.textContent = error.message || 'Não foi possível gerar o cartaz. Tente novamente.';
  } finally {
    button.disabled = false; button.removeAttribute('aria-busy'); button.textContent = 'Baixar cartaz (JPEG)';
  }
}
function isEternal() { return state.view === 'eternal'; }
function data() { return state.cache.get(isEternal() ? '__career' : state.season.id)?.data; }
function playerButton(p, content, className) { return `<button type="button" class="${className}" data-player="${esc(p.name)}" aria-label="Ver perfil de ${esc(displayName(p))}">${content}</button>`; }
function renderOverview() {
  const d = data(); if (!d) return;
  renderMode();
  const s = state.season, leader = d.players[0];
  $('hero-facts').innerHTML = isEternal() ? `<span><strong>${d.seasons.length} temporadas</strong>Uma história contínua</span><span><strong>${d.players.length}</strong>Jogadores no ranking</span><span><strong>${d.latest ? shortDate(d.latest) : '—'}</strong>Último torneio</span>` : `<span><strong>${esc(s.name)} <small>· ${s.code}</small></strong>Temporada selecionada</span><span><strong>${d.players.length}</strong>Jogadores no ranking</span><span><strong>${d.latest ? shortDate(d.latest) : '—'}</strong>Último torneio</span>`;
  $('wanted-stage').innerHTML = leader ? playerButton(leader, wantedPoster(leader), 'wanted-poster wanted-classic') : '<div class="wanted-placeholder">WANTED<span>A próxima jornada está começando.</span></div>';
  const posterName = $('wanted-stage').querySelector('.wanted-dynamic-name');
  if (posterName && posterName.getComputedTextLength() > 780) {
    posterName.setAttribute('textLength','780');
    posterName.setAttribute('lengthAdjust','spacingAndGlyphs');
  }
  $('podium').innerHTML = d.players.slice(0, 3).map(p => playerButton(p, `<span class="podium-avatar">${playerPortrait(p)}<span class="podium-position">${p.rank.toString().padStart(2, '0')}</span></span><span class="podium-info"><small>${p.rank === 1 ? 'NA LIDERANÇA' : 'MAIORES RECOMPENSAS'}</small><strong>${esc(displayName(p))}</strong><span class="bounty">${bounty(p.bounty)}</span></span>`, 'podium-card')).join('');
  renderTitles();
  if (isEternal()) $('legacy-summary').innerHTML = `<div><span>RECOMPENSAS REUNIDAS</span><strong>${bounty(d.totalBounty)}</strong></div><div><span>TEMPORADAS NO LEGADO</span><strong>${d.seasons.map(s => esc(s.code)).join(' · ')}</strong></div><div><span>SUA HISTÓRIA CONTINUA</span><p>Abra seu nome para ver quanto conquistou em cada temporada.</p></div>`;
  renderRanking();
  window.Crews?.renderRanking(d.players, isEternal() ? 'Recompensas eternas · todas as temporadas' : `${s.name} · ${s.code}`);
}
function titleSeasons() { return SEASONS.map(s => ({ ...s, data: state.cache.get(s.id)?.data })); }
function titlePlayerButton(p, season, className = 'title-person') {
  return `<button type="button" class="${className}" data-title-season="${season.id}" data-title-player="${esc(p.name)}" aria-label="Ver ${esc(displayName(p))} na ${season.code}"><span>${esc(displayName(p))}</span><small>${bounty(p.bounty)}</small></button>`;
}
function renderTitles() {
  const previous = TitleData.latestCompleted(titleSeasons());
  $('titles-context').textContent = previous ? `Títulos e recompensas de ${previous.name} · ${previous.code}. Última temporada encerrada.` : 'Ainda não há uma temporada encerrada neste histórico.';
  if (!previous?.data) {
    $('title-holders').innerHTML = `<p class="muted">${state.titlesLoading ? 'Consultando as conquistas da liga…' : 'O histórico de títulos não está disponível. Use Atualizar para tentar novamente.'}</p>`;
    return;
  }
  const legends = { 'Rei dos Piratas': { key: 'roger', image: 'op-roger-restored.png', name: 'Gol D. Roger', subtitle: 'O topo da grande era dos piratas' }, 'Yonkou': { key: 'shanks', image: 'op-shanks-restored.png', name: 'Shanks', subtitle: 'Os imperadores destes mares' }, 'Shichibukai': { key: 'mihawk', image: 'op-mihawk-restored.png', name: 'Dracule Mihawk', subtitle: 'Os grandes corsários da liga' } };
  $('title-holders').innerHTML = TitleData.TITLES.map(title => {
    const players = TitleData.holders(previous, title), legend = legends[title];
    return `<article class="title-group ${titleClass(title)}"><div class="legend-art" aria-hidden="true">${portrait(legend, '', true)}</div><div class="legend-heading"><span class="eyebrow">${legend.subtitle}</span><h3><button class="title-history-trigger" data-title-history="${title}" aria-label="Ver histórico de ${title}">${title}<span>Ver anteriores</span></button></h3><span class="legend-count">${players.length} ${players.length === 1 ? 'jogador' : 'jogadores'}</span></div><div class="title-people">${players.length ? players.map(p => titlePlayerButton(p, previous)).join('') : '<p class="muted">Nenhum título registrado nesta temporada.</p>'}</div></article>`;
  }).join('');
}
async function loadTitleSeasons(force = false) {
  if (state.pending.has('__titles')) return state.pending.get('__titles');
  state.titlesLoading = true;
  const request = (async () => {
    try { return (await Promise.all(TitleData.completed(SEASONS).map(s => loadSeason(s, force)))).every(Boolean); }
    finally {
      state.titlesLoading = false; state.pending.delete('__titles');
      renderTitles(); renderTitleArchive(); renderProfileTitles();
    }
  })();
  state.pending.set('__titles', request);
  return request;
}
function renderTitleArchive() {
  if (!$('title-history-dialog').open) return;
  const title = state.titleHistory;
  $('title-history-name').textContent = title;
  $('title-history-content').innerHTML = `<p class="title-archive-intro">Quem carregou este título ao longo das temporadas.</p>` + TitleData.completed(titleSeasons()).map(season => {
    const players = TitleData.holders(season, title);
    return `<section class="title-archive-season"><h3>${esc(season.code)} · ${esc(season.name)}</h3><div class="title-archive-players">${!season.data ? `<p class="muted">${state.titlesLoading ? 'Carregando temporada…' : 'Temporada indisponível. Tente atualizar.'}</p>` : players.length ? players.map(p => titlePlayerButton(p, season)).join('') : '<p class="muted">Nenhum jogador com este título registrado.</p>'}</div></section>`;
  }).join('');
}
function openTitleArchive(title) {
  if (!TitleData.TITLES.includes(title)) return;
  state.titleHistory = title;
  $('title-history-dialog').showModal(); renderTitleArchive();
  $('title-history-dialog').scrollTop = 0; $('close-title-history').focus();
  loadTitleSeasons();
}
function renderProfileTitles() {
  const target = $('profile-titles');
  if (!target || !state.player) return;
  const seasons = titleSeasons(), awards = TitleData.forPlayer(state.player, seasons);
  const incomplete = TitleData.completed(seasons).some(s => !s.data);
  target.innerHTML = `<h3>Títulos conquistados</h3><p class="profile-awards-intro">Sua história nas temporadas encerradas.</p>${awards.length ? `<div class="profile-awards">${awards.map(({season,player,title}) => `<button class="profile-award ${titleClass(title)}" type="button" data-title-season="${season.id}" data-title-player="${esc(player.name)}" aria-label="Ver ${title} de ${season.code}">${badge(title)}<strong>${esc(season.code)} · ${esc(season.name)}</strong><span>${bounty(player.bounty)}</span></button>`).join('')}</div>` : !incomplete ? '<p class="muted">Ainda sem títulos registrados nas temporadas encerradas.</p>' : ''}${incomplete ? `<p class="muted">${state.titlesLoading ? 'Consultando as demais temporadas…' : 'Parte do histórico está indisponível. Use Atualizar para tentar novamente.'}</p>` : ''}`;
}
async function openTitleProfile(seasonId, name) {
  const season = SEASONS.find(s => s.id === seasonId);
  if (!season) return;
  if ($('title-history-dialog').open) $('title-history-dialog').close();
  closeProfile(false); state.section = 'ranking'; state.view = 'season'; state.season = season; state.page = 1;
  $('season').value = season.id; $('title-filter').value = ''; $('search').value = '';
  history.pushState({}, '', profileURL(name)); renderMode();
  await loadCurrent();
  if (!isEternal() && state.season.id === seasonId) openProfile(name, false);
}
function renderRanking() {
  const d = data(); if (!d) return;
  const players = d.players.filter(p => [...(isEternal() ? p.aliases : [p.name]), displayName(p)].some(name => RankingData.normalize(name).includes(RankingData.normalize($('search').value))) && (isEternal() || !$('title-filter').value || RankingData.normalize(p.title) === RankingData.normalize($('title-filter').value)));
  const page = RankingData.paginate(players, state.page, 20);
  state.page = page.page;
  $('results-count').textContent = players.length ? `${page.start}–${page.end} de ${players.length} jogadores${players.length !== d.players.length ? ` · ${d.players.length} no ranking` : ''}` : 'Nenhum jogador encontrado';
  $('ranking-pagination').hidden = page.totalPages <= 1;
  $('ranking-pagination').innerHTML = `<button class="small-button" type="button" data-ranking-page="${page.page - 1}" ${page.page === 1 ? 'disabled' : ''}>Anterior</button><span class="page-status" aria-live="polite">Página ${page.page} de ${page.totalPages}</span><button class="small-button" type="button" data-ranking-page="${page.page + 1}" ${page.page === page.totalPages ? 'disabled' : ''}>Próxima</button>`;
  $('ranking-body').innerHTML = players.length ? page.items.map(p => `<tr class="ranking-faction-${faction(p)}"><td>${p.rank.toString().padStart(2, '0')}</td><td><div class="pirate-identity">${playerPortrait(p, 'rank-avatar')}<div>${playerButton(p, esc(displayName(p)), 'name-button')}${factionBadge(p)}${window.Crews?.badge(p.name)||''}${isEternal() ? `<span class="mobile-title career-count">${p.seasonCount} temporada${p.seasonCount === 1 ? '' : 's'}</span>` : p.title ? `<span class="mobile-title">${badge(p.title)}</span>` : ''}</div></div></td><td class="align-right recompensa">${bounty(p.bounty)}</td><td class="title-col">${isEternal() ? `${p.seasonCount} temporada${p.seasonCount === 1 ? '' : 's'}` : badge(p.title)}</td><td class="align-right points-col">${p.stats.wins}</td></tr>`).join('') : '<tr><td colspan="5" class="empty">Nenhum jogador encontrado. Tente outro nome ou título.</td></tr>';
}
function renderLoading() {
  renderMode();
  $('ranking-pagination').hidden = true;
  $('podium').innerHTML = '';
  $('wanted-stage').innerHTML = '<div class="wanted-placeholder">WANTED<span>Buscando a maior recompensa…</span></div>';
  $('hero-facts').innerHTML = '<span>Carregando a temporada…</span>';
  renderTitles();
  $('results-count').textContent = 'Carregando jogadores…';
  $('ranking-body').innerHTML = '<tr><td colspan="5" class="empty">Buscando os dados da temporada…</td></tr>';
}
function setStatus(message, error = false) { $('sync-status').textContent = message; $('sync-status').classList.toggle('error', error); }
async function loadSeason(season, force = false) {
  if (state.pending.has(season.id)) return state.pending.get(season.id);
  const cached = state.cache.get(season.id);
  if (!force && cached && Date.now() - cached.time < 60000) {
    if (!isEternal() && state.season.id === season.id) { renderOverview(); showUpdated(cached.time); }
    return true;
  }
  if (!isEternal() && state.season.id === season.id) {
    $('refresh').disabled = true;
    setStatus(cached ? 'Atualizando os resultados…' : 'Reunindo as recompensas da tripulação…');
    if (!cached) renderLoading();
  }
  const request = (async () => {
    const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const snapshot = await window.RankingSource.load();
      const meta = snapshot.seasons.find(s => s.id === season.id);
      const parsed = RankingData.parseSheet(snapshot.csv[season.id], season.year, { weeklyBest: RankingData.usesWeeklyBest(season.code), events: meta.events, allowEmpty: true }), time = Date.now();
      state.cache.set(season.id, { data: parsed, time });
      if (!isEternal() && state.season.id === season.id) { renderOverview(); showUpdated(time); }
      return true;
    } catch (error) {
      console.warn('Não foi possível atualizar a temporada:', season.id, error.message);
      if (!isEternal() && state.season.id === season.id) {
        const previous = state.cache.get(season.id);
        setStatus(previous ? `Sem atualização agora. Exibindo os dados consultados às ${new Date(previous.time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}. Tentaremos novamente.` : 'Não foi possível carregar o ranking. Clique em Atualizar para tentar novamente.', true);
        if (!previous) {
          $('ranking-body').innerHTML = '<tr><td colspan="5" class="empty">O ranking está indisponível no momento.<br>Você pode tentar novamente pelo botão Atualizar.</td></tr>';
          $('results-count').textContent = 'Dados indisponíveis';
          $('hero-facts').innerHTML = '<span>Aguardando conexão com a liga.</span>';
          $('wanted-stage').innerHTML = '<div class="wanted-placeholder">WANTED<span>O ranking volta assim que os dados carregarem.</span></div>';
          renderTitles();
        }
      }
      return false;
    } finally {
      clearTimeout(timeout); state.pending.delete(season.id);
      if (!isEternal() && state.season.id === season.id) $('refresh').disabled = false;
    }
  })();
  state.pending.set(season.id, request);
  return request;
}
function showUpdated(time) {
  setStatus(`Atualizado às ${new Date(time).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · Recompensas atualizadas automaticamente`);
}
function renderMode() {
  const eternal = isEternal();
  document.body.classList.toggle('eternal-view', eternal);
  document.querySelectorAll('[data-ranking-view]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.rankingView === state.view)));
  $('season-control').hidden = eternal;
  $('title-filter-control').hidden = eternal;
  $('titulos').hidden = false;
  $('titles-nav').hidden = false;
  $('legacy-intro').hidden = !eternal;
  $('legacy-summary').hidden = !eternal;
  $('context-column').textContent = eternal ? 'TEMPORADAS' : 'TÍTULO';
  $('ranking-title').textContent = eternal ? 'Recompensas eternas' : 'Ranking da temporada';
  $('hero-title').innerHTML = eternal ? 'SUA LENDA<br><em>NÃO TEM FIM.</em>' : 'ESCREVA SUA<br><em>LENDA NOS MARES.</em>';
  renderPage();
  $('hero-description').innerHTML = eternal ? 'Todas as temporadas. Todas as conquistas.<br>Um cartaz que carrega a sua história inteira.' : 'Cada vitória aumenta sua recompensa.<br>Acompanhe quem está fazendo história nos mares.';
}
async function loadCurrent(force = false) {
  try { await syncCatalog(force); } catch { setStatus('Não foi possível atualizar os dados da liga. Tente novamente.', true); return false; }
  const results = await Promise.all([isEternal() ? loadCareer(force) : loadSeason(state.season, force), loadTitleSeasons(force)]);
  return results[0];
}
async function loadCareer(force = false) {
  if (state.pending.has('__career')) return state.pending.get('__career');
  const previous = state.cache.get('__career');
  if (!force && previous && Date.now() - previous.time < 60000) { renderOverview(); showUpdated(previous.time); return true; }
  $('refresh').disabled = true;
  if (!previous) { renderLoading(); $('legacy-summary').innerHTML = ''; }
  setStatus('Reunindo as conquistas de todas as temporadas…');
  const request = (async () => {
    try {
      const results = await Promise.all(SEASONS.map(season => loadSeason(season, force)));
      if (!results.every(Boolean)) throw new Error('Uma das temporadas não está disponível');
      const combined = CareerData.aggregate(SEASONS.map(season => ({ ...season, data: state.cache.get(season.id).data })));
      const time = Math.min(...SEASONS.map(season => state.cache.get(season.id).time));
      state.cache.set('__career', { data: combined, time });
      if (isEternal()) { renderOverview(); showUpdated(time); }
      return true;
    } catch (error) {
      console.warn('Não foi possível reunir o legado:', error.message);
      if (isEternal()) {
        setStatus(previous ? 'Não foi possível atualizar todas as temporadas. Mantivemos o último histórico completo; tente Atualizar novamente.' : 'Não foi possível reunir todas as temporadas. Clique em Atualizar para tentar novamente.', true);
        if (!previous) {
          $('ranking-body').innerHTML = '<tr><td colspan="5" class="empty">Aguardando todas as temporadas para mostrar o total completo.</td></tr>';
          $('results-count').textContent = 'Histórico indisponível';
          $('hero-facts').innerHTML = '<span>Aguardando as conquistas da liga.</span>';
          $('wanted-stage').innerHTML = '<div class="wanted-placeholder">WANTED<span>Seu legado aparece assim que todas as temporadas carregarem.</span></div>';
        }
      }
      return false;
    } finally {
      state.pending.delete('__career');
      if (isEternal()) $('refresh').disabled = false;
    }
  })();
  state.pending.set('__career', request);
  return request;
}
function openCareerProfile(p, updateURL = true) {
  state.player = p;
  const seasonCards = p.seasons.slice().reverse().map(season => {
    const entry = season.player, played = entry.bounty > 0 || entry.stats.recorded > 0;
    return `<article class="career-season"><div class="career-season-code">${esc(season.code)}<small>${season.year}</small></div><div class="career-season-main"><h3>${esc(season.name)}</h3><p>${played ? `#${entry.rank} na temporada · ${entry.stats.wins} vitórias · ${entry.stats.bonuses} conquistas de campeão` : 'Sem participações registradas'}</p>${entry.title ? badge(entry.title) : ''}${entry.name !== p.name ? `<small class="career-alias">Registrado como ${esc(entry.name)}</small>` : ''}</div><div class="career-season-value"><strong>${bounty(entry.bounty)}</strong><button class="small-button" type="button" data-career-season="${season.id}">Ver ${esc(season.code)}</button></div></article>`;
  }).join('');
  $('profile-content').innerHTML = `<header class="profile-header profile-faction-${faction(p)}"><div class="profile-avatar">${playerPortrait(p)}</div><div class="profile-heading"><p class="profile-season">RECOMPENSAS ETERNAS</p><h2 id="profile-name">${esc(displayName(p))}</h2>${factionBadge(p)}${window.Crews?.badge(p.name)||''}<span class="badge">#${p.rank} no ranking geral</span></div><div class="profile-bounty"><span>SUA RECOMPENSA ETERNA</span><strong>${bounty(p.bounty)}</strong><small>Acumulada em todas as temporadas disponíveis</small></div></header><div class="profile-main">${posterDownloadTools()}<p class="career-intro">Cada temporada escreve um capítulo. Aqui, todas as suas recompensas continuam juntas.</p><div class="profile-stats"><div class="stat"><strong>${p.seasonCount}</strong><span>Temporadas jogadas</span><small>Com participação registrada</small></div><div class="stat"><strong>${p.stats.wins}</strong><span>Vitórias no legado</span><small>Consideradas nas recompensas</small></div><div class="stat"><strong>${p.stats.bonuses}</strong><span>Conquistas de campeão</span><small>Ao longo das temporadas</small></div><div class="stat"><strong>${p.stats.recorded}</strong><span>Participações</span><small>Ao longo da sua jornada</small></div></div><section id="profile-titles" class="profile-titles" aria-label="Títulos conquistados"></section><div class="chart-panel"><div class="chart-heading"><h3>Uma recompensa que só cresce</h3><span>Acumulado por temporada</span></div>${chart(p)}<p class="chart-note">Cada capítulo soma sua recompensa ao total da carreira.</p></div><div class="profile-tools"><p>${p.stats.last ? `Última participação em ${date(p.stats.last)}.` : 'Sua primeira aventura ainda está por vir.'}</p><button class="small-button" id="share-profile" type="button">Copiar link do perfil</button></div><h3 class="career-heading">Sua jornada por temporada</h3><div class="career-seasons">${seasonCards}</div></div>`;
  renderProfileTitles();
  if (updateURL) history.pushState({ profile: true }, '', profileURL(p.name));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('close-profile').focus();
}
async function openCareerSeason(id) {
  const entry = state.player?.seasons?.find(season => season.id === id);
  if (!entry) return;
  closeProfile(false); state.section = 'ranking'; state.view = 'season'; state.season = SEASONS.find(season => season.id === id); state.page = 1;
  $('season').value = id; $('title-filter').value = '';
  history.pushState({}, '', profileURL(entry.player.name)); renderMode();
  await loadCurrent();
  if (!isEternal() && state.season.id === id) openProfile(entry.player.name, false);
}
function profileURL(name = null) {
  const url = new URL(location.href);
  url.searchParams.set('aba', state.section);
  if (isEternal()) { url.searchParams.set('visao', 'eternas'); url.searchParams.delete('temporada'); }
  else { url.searchParams.delete('visao'); url.searchParams.set('temporada', state.season.id); }
  if (name) url.searchParams.set('jogador', name); else url.searchParams.delete('jogador');
  url.hash = ''; return url;
}
function openProfile(name, updateURL = true) {
  const p = data()?.players.find(p => p.name === name || (isEternal() && p.key === CareerData.identity(name).key)); if (!p) return;
  if (isEternal()) { openCareerProfile(p, updateURL); return; }
  state.player = p; state.historyFilter = 'all';
  const s = state.season;
  $('profile-content').innerHTML = `<header class="profile-header profile-faction-${faction(p)}"><div class="profile-avatar">${playerPortrait(p)}</div><div class="profile-heading"><p class="profile-season">${esc(s.name)} · ${s.code} · ${s.year}</p><h2 id="profile-name">${esc(displayName(p))}</h2>${factionBadge(p)}${window.Crews?.badge(p.name)||''}${badge(p.title)} <span class="badge">#${p.rank} no ranking</span></div><div class="profile-bounty"><span>SUA RECOMPENSA</span><strong>${bounty(p.bounty)}</strong><small>Berries conquistados nesta temporada</small></div></header><div class="profile-main">${posterDownloadTools()}<div class="profile-stats season-stats"><div class="stat"><strong>${p.stats.wins}</strong><span>Vitórias na temporada</span><small>Consideradas na recompensa</small></div><div class="stat"><strong>${p.stats.bonuses}</strong><span>Conquistas de campeão</span><small>+ ${bounty(p.stats.bonuses * 100000)}</small></div><div class="stat"><strong>${p.stats.recorded}</strong><span>Participações</span><small>Nesta temporada</small></div></div><section id="profile-titles" class="profile-titles" aria-label="Títulos conquistados"></section><div class="chart-panel"><div class="chart-heading"><h3>Evolução da recompensa</h3><span>Sua jornada em berries</span></div>${chart(p)}<p class="chart-note">As vitórias e conquistas que fizeram sua recompensa crescer.</p></div>${p.mismatch ? '<p class="data-note">O histórico e a recompensa da temporada estão em conferência pela organização.</p>' : ''}<div class="profile-tools"><p>${p.stats.last ? `Última participação em ${date(p.stats.last)}.` : 'Sua jornada nesta temporada está começando.'}</p><button class="small-button" id="share-profile" type="button">Copiar link do perfil</button></div><div class="history-head"><h3>Diário de aventuras</h3><div class="history-filters" aria-label="Filtrar histórico"><button type="button" data-history-filter="all" aria-pressed="true">Todas</button><button type="button" data-history-filter="counted" aria-pressed="false">Com recompensa</button><button type="button" data-history-filter="champion" aria-pressed="false">Conquistas</button></div></div><div id="event-history"></div></div>`;
  renderHistory();
  renderProfileTitles();
  if (updateURL) history.pushState({ profile: true }, '', profileURL(p.name));
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('close-profile').focus();
}
function chart(p) {
  const events = p.history.filter(e => e.status === 'counted');
  if (!events.length) return '<p class="empty">Suas primeiras recompensas aparecerão aqui.</p>';
  const width = 720, height = 220, left = 54, right = 18, top = 18, bottom = 34;
  const max = Math.max(10, Math.ceil(p.stats.units / 50) * 50);
  const x = i => left + (width - left - right) * (events.length === 1 ? .5 : i / (events.length - 1));
  const y = units => height - bottom - units / max * (height - top - bottom);
  const points = events.map((e, i) => `${x(i).toFixed(1)},${y(e.cumulative).toFixed(1)}`);
  const path = 'M' + points.join(' L');
  const area = path + ` L${x(events.length - 1)},${height - bottom} L${x(0)},${height - bottom} Z`;
  const ticks = [0, .5, 1].map(f => `<line class="grid" x1="${left}" y1="${y(max * f)}" x2="${width - right}" y2="${y(max * f)}"/><text class="axis-label" x="${left - 10}" y="${y(max * f) + 4}" text-anchor="end">${fmt(max * f / 10)}M</text>`).join('');
  const labelIndexes = [...new Set([0, Math.floor((events.length - 1) / 2), events.length - 1])];
  const labels = labelIndexes.map(i => `<text class="axis-label" x="${x(i)}" y="${height - 6}" text-anchor="middle">${events[i].label}</text>`).join('');
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Evolução da recompensa de ${esc(displayName(p))}: ${bounty(p.stats.units * 100000)}"><defs><linearGradient id="chart-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d8b979" stop-opacity=".19"/><stop offset="1" stop-color="#d8b979" stop-opacity="0"/></linearGradient></defs>${ticks}<path d="${area}" fill="url(#chart-fill)"/><path class="line" d="${path}"/>${events.map((e, i) => `<circle class="dot" cx="${x(i)}" cy="${y(e.cumulative)}" r="4"><title>${e.label}: ${e.actualWins ?? e.wins} vitória(s)${e.bonus ? ', bônus de campeão' : ''}. Acumulado: ${bounty(e.cumulative * 100000)}</title></circle>`).join('')}${labels}</svg>`;
}
function renderHistory() {
  const p = state.player; if (!p) return;
  const events = p.history.filter(e => ['counted', 'discarded', 'ineligible'].includes(e.status) && (state.historyFilter === 'all' || (state.historyFilter === 'champion' ? (e.bonus > 0 || e.actualChampion) : e.status === state.historyFilter))).slice().reverse();
  const groups = new Map();
  events.forEach(e => { if (!groups.has(e.week)) groups.set(e.week, []); groups.get(e.week).push(e); });
  const explanation = RankingData.usesWeeklyBest(state.season.code) ? '<p class="history-explainer weekly-explainer">As vitórias dos dois dias ficam registradas. Só o melhor resultado da semana conta para a recompensa; os bônus de campeão são preservados.</p>' : '';
  $('event-history').innerHTML = groups.size ? explanation + [...groups].map(([week, events]) => {
    const end = new Date(week + 'T12:00:00Z'); end.setUTCDate(end.getUTCDate() + (events[0].weekDays || 7) - 1);
    return `<section class="week-group"><h4 class="week-label">Semana de ${shortDate(week)} a ${shortDate(end.toISOString().slice(0, 10))}</h4>${events.map(eventCard).join('')}</section>`;
  }).join('') : '<p class="empty">Nenhuma aventura neste filtro por enquanto.</p>';
  document.querySelectorAll('[data-history-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.historyFilter === state.historyFilter)));
}
function eventCard(e) {
  const counted = e.status === 'counted';
  const wins = e.actualWins ?? e.wins;
  const content = wins !== null ? `${wins} ${wins === 1 ? 'vitória' : 'vitórias'}${e.bonus || e.actualChampion ? '<span class="bonus-label">✦ Campeão do torneio</span>' : ''}` : 'Mais uma aventura';
  const weekly = typeof e.countsWins === 'boolean';
  const value = e.excluded ? 'Não contabiliza' : counted ? `+ ${bounty(e.units * 100000)}` : weekly ? 'Não soma' : 'Participação';
  const description = e.excluded ? `${e.participants} participantes. Mínimo de 7 para gerar recompensa; resultado preservado no histórico.` : weekly ? e.countsWins ? 'Resultado que conta na semana' : e.bonus ? 'As vitórias do outro dia já contam; o bônus de campeão é somado aqui.' : 'Vitórias registradas. O outro resultado da semana é o que conta.' : counted ? e.bonus && !e.wins ? 'Recompensa extra pela conquista' : 'Recompensa conquistada' : 'Nesta semana, outro resultado seu já valeu a recompensa';
  return `<article class="event-card ${e.status} ${weekly ? 'weekly-result' : ''} ${e.bonus ? 'champion' : ''}"><div class="event-date"><strong>${e.label}</strong><small>${date(e.iso, { weekday: 'short' }).replace('.', '')}</small></div><div class="event-main"><strong>${content}</strong><p>${description}</p></div><div class="event-value">${value}</div></article>`;
}
function closeProfile(updateURL = true) {
  state.player = null;
  if (dialog.open) dialog.close();
  if (updateURL && new URL(location.href).searchParams.has('jogador')) history.replaceState({}, '', profileURL());
}
let routeRevision = 0;
async function applyRoute() {
  const revision = ++routeRevision;
  const route = NavigationData.read(location.href);
  state.section = route.section;
  const params = new URL(location.href).searchParams;
  const season = SEASONS.find(s => s.id === params.get('temporada')) || SEASONS[0];
  closeProfile(false); state.page = 1; state.season = season; state.view = route.view;
  $('season').value = season.id; renderMode();
  const requestedView = state.view;
  await loadCurrent();
  if (revision !== routeRevision || state.view !== requestedView || state.season.id !== season.id) return;
  const name = params.get('jogador'); if (name) openProfile(name, false);
}
async function changeView(view) {
  if (state.view === view) return;
  closeProfile(false); state.page = 1; state.view = view; $('title-filter').value = '';
  history.pushState({}, '', profileURL()); renderMode();
  if (data()) renderOverview();
  await loadCurrent();
}
function renderPage() {
  document.body.className = document.body.className.replace(/\bsection-\S+/g, '').trim();
  document.body.classList.add('section-' + state.section);
  document.querySelectorAll('[data-page]').forEach(node => { node.hidden = !node.dataset.page.split(' ').includes(state.section); });
  document.querySelectorAll('.site-tabs [data-section]').forEach(link => {
    if (link.dataset.section === state.section) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
    link.href = NavigationData.link(location.href, link.dataset.section);
  });
  const label = {ranking:'Ranking',eternas:'Recompensas eternas',bandos:'Bandos',titulos:'Títulos',regras:'Como funciona'}[state.section];
  document.title = `${label} · Kamusari`;
}
function navigateSection(section) {
  closeProfile(false);
  document.querySelectorAll('dialog[open]').forEach(box => box.close());
  history.pushState({}, '', NavigationData.link(location.href, section));
  applyRoute();
  window.scrollTo({top:0,behavior:'instant'});
  const heading = document.querySelector('main>section:not([hidden]) h1, main>section:not([hidden]) h2');
  if (heading) { heading.tabIndex = -1; heading.classList.add('page-section-heading'); heading.focus({preventScroll:true}); }
}
document.addEventListener('click', event => {
  const sectionLink = event.target.closest('[data-section]');
  if (sectionLink && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey && event.button === 0) {
    event.preventDefault(); navigateSection(sectionLink.dataset.section);
    if (sectionLink.hasAttribute('data-scroll-ranking')) {
      $('ranking-title').tabIndex = -1; $('ranking-title').focus({preventScroll:true});
      $('ranking').scrollIntoView({block:'start'});
    }
    return;
  }
  const crewJump = event.target.closest('[data-crew-jump]');
  if (crewJump) {
    event.preventDefault(); navigateSection('bandos');
    document.getElementById('bando-' + crewJump.dataset.crewJump)?.scrollIntoView({block:'center'}); return;
  }
  const pageButton = event.target.closest('[data-ranking-page]');
  if (pageButton && !pageButton.disabled) {
    state.page = Number(pageButton.dataset.rankingPage); renderRanking();
    document.querySelector('.ranking-panel').scrollIntoView({ block: 'start', behavior: 'smooth' });
    return;
  }
  const titleHistory = event.target.closest('[data-title-history]');
  if (titleHistory) { openTitleArchive(titleHistory.dataset.titleHistory); return; }
  const titlePlayer = event.target.closest('[data-title-season]');
  if (titlePlayer) { openTitleProfile(titlePlayer.dataset.titleSeason, titlePlayer.dataset.titlePlayer); return; }
  const view = event.target.closest('[data-ranking-view]'); if (view) changeView(view.dataset.rankingView);
  const seasonLink = event.target.closest('[data-career-season]'); if (seasonLink) openCareerSeason(seasonLink.dataset.careerSeason);
  const player = event.target.closest('[data-player]'); if (player) openProfile(player.dataset.player);
  const filter = event.target.closest('[data-history-filter]'); if (filter) { state.historyFilter = filter.dataset.historyFilter; renderHistory(); }
  if (event.target.closest('#share-profile')) copyProfileLink();
  const download = event.target.closest('#download-poster'); if (download) downloadPlayerPoster(download);
});
async function copyProfileLink() {
  const button = $('share-profile');
  try { await navigator.clipboard.writeText(profileURL(state.player.name).href); button.textContent = 'Link copiado!'; }
  catch { button.textContent = 'Copie o endereço do navegador'; }
}
$('close-title-history').addEventListener('click', () => $('title-history-dialog').close());
$('title-history-dialog').addEventListener('click', event => {
  if (event.target !== $('title-history-dialog')) return;
  const rect = event.target.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) event.target.close();
});
$('close-profile').addEventListener('click', () => closeProfile());
dialog.addEventListener('cancel', event => { event.preventDefault(); closeProfile(); });
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const rect = dialog.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeProfile();
});
$('search').addEventListener('input', () => { state.page = 1; renderRanking(); });
$('title-filter').addEventListener('change', () => { state.page = 1; renderRanking(); });
$('season').addEventListener('change', async () => {
  closeProfile(false); state.page = 1; state.season = SEASONS.find(s => s.id === $('season').value);
  $('title-filter').value = ''; history.replaceState({}, '', profileURL());
  if (data()) renderOverview(); await loadCurrent();
});
$('refresh').addEventListener('click', () => loadCurrent(true));
window.addEventListener('popstate', applyRoute);
window.addEventListener('hashchange', applyRoute);
setInterval(() => { if (!document.hidden) loadCurrent(true); }, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadCurrent(); });
async function syncCatalog(force=false) {
  const snapshot=await window.RankingSource.load(force);
  const selected=state.season.id; SEASONS=snapshot.seasons;
  state.season=SEASONS.find(s=>s.id===selected)||SEASONS[0];
  $('season').innerHTML=SEASONS.map(s=>`<option value="${s.id}">${esc(s.name)} · ${s.code}</option>`).join('');
  $('season').value=state.season.id;
}
syncCatalog().then(applyRoute).catch(()=>setStatus('Não foi possível carregar o ranking. Clique em Atualizar.',true));

// Public profile overlays never replace the canonical identity used in shared URLs or scores.
window.addEventListener('player-profiles-changed', () => {
  if (!data()) return;
  renderOverview();
  if (dialog.open && state.player) {
    const name = state.player.name, scroll = dialog.scrollTop, filter = state.historyFilter;
    openProfile(name, false);
    if (!isEternal()) { state.historyFilter = filter; renderHistory(); }
    dialog.scrollTop = scroll;
  }
});
document.addEventListener('error', event => {
  const img = event.target;
  if (img.tagName === 'IMG' && img.dataset.photoFallback) {
    const fallback = img.dataset.photoFallback;
    delete img.dataset.photoFallback; img.classList.remove('player-photo'); img.src = fallback;
  }
}, true);

window.addEventListener('crews-changed',()=>{
  if(!data())return;
  renderRanking();
  window.Crews?.renderRanking(data().players,isEternal()?'Recompensas eternas · todas as temporadas':`${state.season.name} · ${state.season.code}`);
});
