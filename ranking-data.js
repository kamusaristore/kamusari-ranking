(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.RankingData = api;
})(typeof globalThis === 'object' ? globalThis : this, function () {
  'use strict';
  const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
  function parseCSV(text) {
    const rows = []; let row = [], cell = '', quoted = false;
    text = text.replace(/^\uFEFF/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (c !== '\r') cell += c;
    }
    if (quoted) throw new Error('CSV incompleto');
    if (row.length || cell) { row.push(cell); rows.push(row); }
    return rows;
  }
  function number(value) {
    let raw = String(value ?? '').trim().replace(/[^\d.,-]/g, '');
    if (!raw) return null;
    if (raw.includes(',') && raw.includes('.')) {
      raw = raw.lastIndexOf(',') > raw.lastIndexOf('.') ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(/,/g, '');
    } else if (/^-?\d{1,3}(,\d{3})+$/.test(raw)) raw = raw.replace(/,/g, '');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(raw)) raw = raw.replace(/\./g, '');
    else raw = raw.replace(',', '.');
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  function eventValue(raw) {
    const text = String(raw ?? '').trim();
    if (!text) return { status: 'absent', units: 0, wins: null, bonus: 0 };
    if (/^x$/i.test(text)) return { status: 'discarded', units: 0, wins: null, bonus: 0 };
    if (!/^\d+(?:[.,]\d+)?$/.test(text)) return { status: 'unknown', units: 0, wins: null, bonus: 0 };
    const units = Math.round(Number(text.replace(',', '.')) * 10);
    // Each tenth is a champion bonus. Keep these separate from whole wins.
    return { status: 'counted', units, wins: Math.floor(units / 10), bonus: units % 10 };
  }
  function dateColumn(label, index, year) {
    const m = String(label).trim().match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
    if (!m) return null;
    const date = new Date(Date.UTC(Number(m[3] || year), +m[2] - 1, +m[1]));
    if (date.getUTCDate() !== +m[1] || date.getUTCMonth() !== +m[2] - 1) return null;
    const monday = new Date(date);
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    return { index, label: `${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}`, iso: date.toISOString().slice(0, 10), week: monday.toISOString().slice(0, 10) };
  }
  function usesWeeklyBest(code) { return /^OP\d+$/i.test(code) && Number(code.slice(2)) >= 18; }
  function applyWeeklyBest(history) {
    const weeks = new Map();
    for (const event of history) {
      const start = new Date(event.iso + 'T12:00:00Z');
      start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 4) % 7);
      event.week = start.toISOString().slice(0, 10);
      event.weekDays = 5;
      if (event.status !== 'counted') continue;
      event.actualWins = event.wins;
      if (!weeks.has(event.week)) weeks.set(event.week, []);
      weeks.get(event.week).push(event);
    }
    for (const events of weeks.values()) {
      const best = events.reduce((a, b) => b.wins > a.wins || (b.wins === a.wins && b.bonus > a.bonus) ? b : a);
      // A .2 can carry both weekly titles so a spreadsheet MAX retains them.
      // Each dated champion remains a title, but the carried bonus is not counted twice.
      const champions = events.filter(e => e.bonus > 0);
      const weeklyBonus = Math.max(champions.length, ...events.map(e => e.bonus));
      const extraBonus = weeklyBonus - champions.length;
      const bonusCarrier = champions.at(-1);
      for (const event of events) {
        event.countsWins = event === best;
        event.bonus = event.bonus > 0 ? 1 + (event === bonusCarrier ? extraBonus : 0) : 0;
        event.wins = event === best ? event.actualWins : 0;
        event.units = event.wins * 10 + event.bonus;
        event.status = event === best || event.bonus > 0 ? 'counted' : 'discarded';
      }
    }
    return history;
  }
  function paginate(players, requestedPage = 1, pageSize = 20) {
    const totalPages = Math.max(1, Math.ceil(players.length / pageSize));
    const page = Math.min(totalPages, Math.max(1, Math.trunc(Number(requestedPage)) || 1));
    const start = (page - 1) * pageSize;
    return { items: players.slice(start, start + pageSize), page, totalPages, start: players.length ? start + 1 : 0, end: Math.min(start + pageSize, players.length), total: players.length };
  }
  function parseSheet(text, year = 2026, options = {}) {
    if (/<!doctype|<html/i.test(text)) throw new Error('A planilha retornou uma página em vez dos dados');
    const rows = parseCSV(text);
    const hi = rows.findIndex(row => row.some(v => normalize(v) === 'jogador'));
    if (hi < 0) throw new Error('Cabeçalho da planilha não encontrado');
    const header = rows[hi].map(normalize);
    const ni = header.indexOf('jogador'), bi = header.indexOf('recompensa atual'), ti = header.indexOf('titulo'), pi = header.indexOf('vitorias totais');
    const bandaiIndex = header.findIndex(h => ['numero bandai', 'bandai', 'bandai id', 'membership number'].includes(h));
    if (bi < 0 || pi < 0) throw new Error('Colunas de pontuação ausentes');
    const dates = rows[hi].map((v, i) => dateColumn(v, i, year)).filter(Boolean).sort((a, b) => a.iso.localeCompare(b.iso));
    const players = rows.slice(hi + 1).filter(row => String(row[ni] ?? '').trim()).map((row, sourceIndex) => {
      const name = row[ni].trim(), officialPoints = number(row[pi]);
      const bountyValue = number(row[bi]);
      const bounty = bountyValue ?? (officialPoints === null ? null : Math.round(officialPoints * 1e6));
      const history = dates.map(date => ({ ...date, ...eventValue(row[date.index]) }));
      for (const event of history) {
        const info = options.events?.find(e => e.date === event.iso);
        if (info?.eligible === false && event.status !== 'absent') {
          event.actualWins = event.wins;
          event.actualChampion = event.bonus > 0;
          event.participants = info.participants;
          event.excluded = true;
          event.status = 'ineligible';
          event.wins = 0; event.bonus = 0; event.units = 0;
        }
      }
      if (options.weeklyBest) applyWeeklyBest(history);
      const recorded = history.filter(e => e.status !== 'absent');
      const counted = history.filter(e => e.status === 'counted');
      let cumulative = 0;
      history.forEach(e => { cumulative += e.units; e.cumulative = cumulative; });
      return { name, key: normalize(name), bandaiId: bandaiIndex < 0 ? '' : String(row[bandaiIndex] || '').trim(), title: (row[ti] || '').trim(), bounty, officialPoints, sourceIndex, history,
        stats: { wins: counted.reduce((s, e) => s + e.wins, 0), bonuses: counted.reduce((s, e) => s + e.bonus, 0),
          counted: counted.length, discarded: recorded.filter(e => e.status === 'discarded').length, recorded: recorded.length,
          best: counted.length ? Math.max(...counted.map(e => e.wins)) : null, last: recorded.at(-1)?.iso ?? null, units: cumulative },
        mismatch: officialPoints !== null && Math.round(officialPoints * 10) !== cumulative };
    });
    if (!players.length && !options.allowEmpty) throw new Error('Nenhum jogador foi encontrado');
    players.sort((a, b) => (b.bounty ?? -1) - (a.bounty ?? -1) || (b.officialPoints ?? -1) - (a.officialPoints ?? -1) || a.sourceIndex - b.sourceIndex);
    players.forEach((p, i) => { p.rank = i + 1; });
    return { players, dates, latest: dates.filter(d => players.some(p => p.history.some(e => e.iso === d.iso && e.status !== 'absent'))).at(-1)?.iso ?? null };
  }
  function filterPlayers(players, query, title) {
    return players.filter(p => normalize(p.name).includes(normalize(query)) && (!title || normalize(p.title) === normalize(title)));
  }
  return { normalize, parseCSV, number, eventValue, dateColumn, parseSheet, filterPlayers, applyWeeklyBest, usesWeeklyBest, paginate };
});
