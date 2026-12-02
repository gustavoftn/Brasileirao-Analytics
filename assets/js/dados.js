/* ==========================================================================
   dados.js — modelo de domínio
   Transforma a temporada normalizada (api.js) em tudo o que as telas exibem:
   rodadas, classificação (critérios CBF), recortes mandante/visitante,
   evolução por rodada, sequências e totais. Não conhece HTML nem a fonte.
   ========================================================================== */
(function (global) {
  'use strict';

  const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

  /**
   * Atribui a rodada quando a fonte não informa. Retorna a origem:
   *  - 'provider': a fonte já informou a rodada;
   *  - 'schedule': reconstruída pela ordem da tabela (`order`): blocos
   *    consecutivos de N/2 jogos em que cada clube aparece uma única vez,
   *    numerados pela data mediana. Só é aceita se TODOS os blocos forem válidos;
   *  - 'estimated': recurso final por data (cada jogo na primeira rodada em que
   *    nenhum dos dois clubes jogou). Sinalizado na interface como estimativa.
   */
  function assignRounds(matches, teamCount) {
    if (matches.every((m) => m.round)) return 'provider';
    const perRound = Math.max(1, Math.floor(teamCount / 2));

    if (matches.every((m) => Number.isFinite(m.order)) && matches.length % perRound === 0) {
      const sorted = matches.slice().sort((a, b) => a.order - b.order);
      const blocks = [];
      for (let i = 0; i < sorted.length; i += perRound) blocks.push(sorted.slice(i, i + perRound));
      const valid = blocks.every((b) => new Set(b.flatMap((m) => [m.home.id, m.away.id])).size === perRound * 2);
      if (valid) {
        const median = (b) => b.map((m) => m.date).sort()[Math.floor(b.length / 2)];
        blocks.sort((a, b) => (median(a) < median(b) ? -1 : median(a) > median(b) ? 1 : 0))
          .forEach((b, i) => b.forEach((m) => { m.round = i + 1; }));
        return 'schedule';
      }
    }

    const rounds = [];
    matches.slice().sort(byDate).forEach((m) => {
      let r = 0;
      while (rounds[r] && (rounds[r].has(m.home.id) || rounds[r].has(m.away.id) || rounds[r].size >= perRound * 2)) r++;
      if (!rounds[r]) rounds[r] = new Set();
      rounds[r].add(m.home.id); rounds[r].add(m.away.id);
      m.round = r + 1;
    });
    return 'estimated';
  }

  function resultFor(m, teamId) {
    const me = m.home.id === teamId ? m.home : m.away;
    const opp = m.home.id === teamId ? m.away : m.home;
    return me.score > opp.score ? 'V' : me.score < opp.score ? 'D' : 'E';
  }

  /* ---------- Classificação ---------- */
  function emptyRow(team) {
    return { team, id: team.id, pts: 0, j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, sg: 0, pct: 0, y: 0, r: 0, ded: 0, results: [], pos: 0 };
  }

  // Critérios 1–4: pontos, vitórias, saldo, gols pró.
  function basicCmp(a, b) { return b.pts - a.pts || b.v - a.v || b.sg - a.sg || b.gp - a.gp; }

  // Critério 5: confronto direto (só quando o empate envolve exatamente dois clubes).
  function h2hCmp(a, b, played) {
    let pa = 0, pb = 0, ga = 0, gb = 0;
    played.forEach((m) => {
      const ids = [m.home.id, m.away.id];
      if (!ids.includes(a.id) || !ids.includes(b.id)) return;
      const sa = m.home.id === a.id ? m.home.score : m.away.score;
      const sb = m.home.id === b.id ? m.home.score : m.away.score;
      ga += sa; gb += sb;
      if (sa > sb) pa += 3; else if (sb > sa) pb += 3; else { pa++; pb++; }
    });
    return pb - pa || (gb - ga);
  }

  function rank(rows, played) {
    rows.sort(basicCmp);
    const out = [];
    for (let i = 0; i < rows.length;) {
      let j = i + 1;
      while (j < rows.length && basicCmp(rows[i], rows[j]) === 0) j++;
      const group = rows.slice(i, j);
      if (group.length > 1) {
        group.sort((a, b) =>
          (group.length === 2 ? h2hCmp(a, b, played) : 0) ||
          a.r - b.r ||                // 6: menos cartões vermelhos
          a.y - b.y ||                // 7: menos cartões amarelos
          a.team.name.localeCompare(b.team.name, 'pt-BR')); // 8: sorteio (aqui: ordem alfabética)
      }
      out.push(...group);
      i = j;
    }
    out.forEach((r, i) => { r.pos = i + 1; });
    return out;
  }

  /**
   * @param side 'all' | 'home' | 'away'
   * @param maxRound considera apenas jogos até esta rodada
   */
  function computeTable(teams, matches, { side = 'all', maxRound = Infinity, deductions = {} } = {}) {
    const rows = new Map();
    Object.values(teams).forEach((t) => rows.set(t.id, emptyRow(t)));
    const played = matches.filter((m) => m.status === 'finished' && m.round <= maxRound && m.home.score != null).sort(byDate);

    played.forEach((m) => {
      [[m.home, m.away, 'home'], [m.away, m.home, 'away']].forEach(([me, opp, where]) => {
        if (side !== 'all' && side !== where) return;
        const row = rows.get(me.id);
        if (!row) return;
        row.j++; row.gp += me.score; row.gc += opp.score;
        const res = me.score > opp.score ? 'V' : me.score < opp.score ? 'D' : 'E';
        if (res === 'V') { row.v++; row.pts += 3; } else if (res === 'E') { row.e++; row.pts += 1; } else row.d++;
        const c = m.cards && m.cards[me.id];
        if (c) { row.y += c.y; row.r += c.r; }
        row.results.push({ res, match: m, where });
      });
    });

    if (side === 'all') {
      Object.entries(deductions).forEach(([id, n]) => { const row = rows.get(id); if (row && n) { row.ded = n; row.pts -= n; } });
    }
    rows.forEach((r) => { r.sg = r.gp - r.gc; r.pct = r.j ? ((r.pts + r.ded) / (r.j * 3)) * 100 : 0; });
    return rank([...rows.values()], played);
  }

  /* ---------- Sequências ---------- */
  function streaks(results) {
    const seq = results.map((r) => r.res);
    let current = null;
    if (seq.length) {
      const last = seq[seq.length - 1];
      let n = 0;
      for (let i = seq.length - 1; i >= 0 && seq[i] === last; i--) n++;
      current = { res: last, n };
    }
    const longest = (pred) => { let best = 0, run = 0; seq.forEach((s) => { run = pred(s) ? run + 1 : 0; best = Math.max(best, run); }); return best; };
    return {
      current,
      wins: longest((s) => s === 'V'),
      unbeaten: longest((s) => s !== 'D'),
      winless: longest((s) => s !== 'V'),
      losses: longest((s) => s === 'D')
    };
  }

  /* ---------- Evolução por rodada ---------- */
  function evolution(model) {
    const out = { rounds: [], byTeam: {} };
    model.teamList.forEach((t) => { out.byTeam[t.id] = { pos: [], pts: [] }; });
    for (let r = 1; r <= model.lastPlayedRound; r++) {
      const table = computeTable(model.teams, model.matches, { maxRound: r, deductions: model.deductions });
      out.rounds.push(r);
      table.forEach((row) => { out.byTeam[row.id].pos.push(row.pos); out.byTeam[row.id].pts.push(row.pts); });
    }
    return out;
  }

  /* ---------- Confrontos diretos ---------- */
  function headToHead(matches, a, b) {
    const list = matches.filter((m) => (m.home.id === a && m.away.id === b) || (m.home.id === b && m.away.id === a)).sort(byDate);
    const sum = { a: 0, b: 0, draws: 0, ga: 0, gb: 0, played: 0 };
    list.filter((m) => m.status === 'finished').forEach((m) => {
      const sa = m.home.id === a ? m.home.score : m.away.score;
      const sb = m.home.id === b ? m.home.score : m.away.score;
      sum.played++; sum.ga += sa; sum.gb += sb;
      if (sa > sb) sum.a++; else if (sb > sa) sum.b++; else sum.draws++;
    });
    return { matches: list, summary: sum };
  }

  /* ---------- Construção do modelo ---------- */
  function build(season) {
    const teams = season.teams;
    const teamList = Object.values(teams).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    const matches = season.matches.map((m) => Object.assign({}, m, { home: Object.assign({}, m.home), away: Object.assign({}, m.away) })).sort(byDate);
    const roundSource = assignRounds(matches, teamList.length);
    const roundsEstimated = roundSource === 'estimated';
    const byId = {};
    matches.forEach((m) => { byId[m.id] = m; });

    const totalRounds = Math.max(teamList.length > 1 ? (teamList.length - 1) * 2 : 1, ...matches.map((m) => m.round));
    const finished = matches.filter((m) => m.status === 'finished' && m.home.score != null);
    const live = matches.filter((m) => m.status === 'live');
    const lastPlayedRound = finished.reduce((mx, m) => Math.max(mx, m.round), 0);

    // Rodada atual: a última com jogo disputado; se já terminou e há próxima, a próxima.
    const startedRound = [...finished, ...live].reduce((mx, m) => Math.max(mx, m.round), 0);
    let currentRound = startedRound || 1;
    if (startedRound && !live.length) {
      const pending = matches.filter((m) => m.round === startedRound && m.status !== 'finished' && m.status !== 'canceled');
      const pendingReal = pending.filter((m) => m.status !== 'postponed');
      if (!pendingReal.length && matches.some((m) => m.round === startedRound + 1)) currentRound = startedRound + 1;
    }

    const deductions = season.deductions || {};
    const table = computeTable(teams, matches, { deductions });
    const tableHome = computeTable(teams, matches, { side: 'home' });
    const tableAway = computeTable(teams, matches, { side: 'away' });
    const index = (t) => { const o = {}; t.forEach((r) => { o[r.id] = r; }); return o; };

    const totals = {
      matches: matches.length,
      finished: finished.length,
      goals: 0, homeWins: 0, awayWins: 0, draws: 0, yellows: 0, reds: 0, penalties: 0, homeGoals: 0, awayGoals: 0,
      byRound: []
    };
    finished.forEach((m) => {
      totals.goals += m.home.score + m.away.score;
      totals.homeGoals += m.home.score; totals.awayGoals += m.away.score;
      if (m.home.score > m.away.score) totals.homeWins++; else if (m.home.score < m.away.score) totals.awayWins++; else totals.draws++;
      Object.values(m.cards || {}).forEach((c) => { totals.yellows += c.y; totals.reds += c.r; });
      totals.penalties += m.penaltiesScored || 0;
    });
    for (let r = 1; r <= lastPlayedRound; r++) {
      const rm = finished.filter((m) => m.round === r);
      const g = rm.reduce((s, m) => s + m.home.score + m.away.score, 0);
      totals.byRound.push({ round: r, games: rm.length, goals: g, avg: rm.length ? g / rm.length : 0 });
    }
    totals.avgPerMatch = totals.finished ? totals.goals / totals.finished : 0;
    totals.avgPerRound = totals.byRound.length ? totals.goals / totals.byRound.length : 0;

    const model = {
      year: season.year,
      name: season.name,
      logo: season.logo,
      source: season.source,
      teams, teamList, matches, byId, deductions,
      roundSource, roundsEstimated, totalRounds, currentRound, lastPlayedRound,
      table, tableHome, tableAway,
      row: index(table), homeRow: index(tableHome), awayRow: index(tableAway),
      totals,
      live,
      upcoming: matches.filter((m) => m.status === 'scheduled'),
      recent: finished.slice().reverse(),
      hasPending: matches.some((m) => m.status === 'scheduled' || m.status === 'live' || m.status === 'postponed'),
      streaks: {},
      _evo: null,
      get evolution() { return this._evo || (this._evo = evolution(this)); }
    };
    table.forEach((r) => { model.streaks[r.id] = streaks(r.results); });
    return model;
  }

  global.Model = { build, computeTable, headToHead, resultFor, streaks, byDate };
})(window);
