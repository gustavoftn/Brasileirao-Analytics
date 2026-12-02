/* ==========================================================================
   api.js — comunicação com a fonte de dados + cache
   --------------------------------------------------------------------------
   Toda a interface consome SOMENTE o formato normalizado abaixo, nunca o JSON
   bruto do provedor. Para trocar a fonte (ex.: API-Football, football-data),
   basta escrever outro adaptador com os mesmos métodos `season(year)` e
   `match(id)` e apontar `ACTIVE_ADAPTER` para ele.

   Season  = { year, name, logo, source, teams: {id: Team}, matches: Match[], deductions: {teamId: n} }
   Team    = { id, name, fullName, abbr, logo }
   Match   = { id, date, status, statusText, clock, round|null, order|null,
               home: {id, score|null}, away: {id, score|null},
               venue: {name, city}|null, attendance|null, broadcast|null,
               cards: {teamId: {y, r}}, penaltiesScored, goals: Goal[] }
   status  ∈ 'scheduled' | 'live' | 'finished' | 'postponed' | 'canceled'
   ========================================================================== */
(function (global) {
  'use strict';

  const CONFIG = {
    firstSeason: 2021,                // temporadas anteriores cruzam o ano civil (pandemia) e não cabem no filtro por ano
    timeoutMs: 15000,
    ttl: {
      live: 60 * 1000,                // há jogo em andamento
      active: 5 * 60 * 1000,          // temporada com jogos por disputar
      closed: 7 * 24 * 3600 * 1000,   // temporada encerrada
      detailLive: 60 * 1000,
      detailFinal: 7 * 24 * 3600 * 1000,
      detailOther: 10 * 60 * 1000
    }
  };

  class ApiError extends Error {
    constructor(message, kind, cause) {
      super(message);
      this.name = 'ApiError';
      this.kind = kind; // network | timeout | http | parse | empty
      this.cause = cause;
    }
  }

  /* ---------- Cache (memória + localStorage) ---------- */
  const Cache = {
    prefix: 'brd:cache:v1:',
    mem: new Map(),
    read(key) {
      if (this.mem.has(key)) return this.mem.get(key);
      try {
        const raw = localStorage.getItem(this.prefix + key);
        if (!raw) return null;
        const entry = JSON.parse(raw);
        this.mem.set(key, entry);
        return entry;
      } catch (e) { return null; }
    },
    write(key, data) {
      const entry = { savedAt: Date.now(), data };
      this.mem.set(key, entry);
      const payload = JSON.stringify(entry);
      try { localStorage.setItem(this.prefix + key, payload); }
      catch (e) {
        // Cota excedida: descarta os outros itens de cache e tenta de novo.
        this.purge(key);
        try { localStorage.setItem(this.prefix + key, payload); } catch (e2) { /* segue só com memória */ }
      }
      return entry;
    },
    purge(keepKey) {
      try {
        Object.keys(localStorage)
          .filter((k) => k.startsWith(this.prefix) && k !== this.prefix + keepKey)
          .forEach((k) => localStorage.removeItem(k));
      } catch (e) { /* ignore */ }
    }
  };

  /* ---------- HTTP ---------- */
  async function fetchJSON(url) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), CONFIG.timeoutMs);
    let res;
    try {
      res = await fetch(url, { signal: ctrl.signal, cache: 'no-cache' });
    } catch (e) {
      const timeout = e && e.name === 'AbortError';
      throw new ApiError(timeout ? 'A fonte de dados demorou demais para responder.' : 'Sem conexão com a fonte de dados.', timeout ? 'timeout' : 'network', e);
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) throw new ApiError(`A fonte de dados respondeu com erro (HTTP ${res.status}).`, 'http');
    try { return await res.json(); }
    catch (e) { throw new ApiError('A fonte de dados enviou uma resposta inválida.', 'parse', e); }
  }

  /* ======================================================================
     Adaptador ESPN (API pública, sem chave, CORS liberado)
     ====================================================================== */
  const ESPN = {
    name: 'ESPN',
    site: 'https://site.api.espn.com/apis/site/v2/sports/soccer/bra.1',
    standings: 'https://site.api.espn.com/apis/v2/sports/soccer/bra.1',

    statusOf(st) {
      const t = (st && st.type) || {};
      const name = t.name || '';
      if (/POSTPONED|DELAYED/.test(name)) return { status: 'postponed', text: 'Adiado' };
      if (/CANCELED|CANCELLED|ABANDONED|FORFEIT/.test(name)) return { status: 'canceled', text: 'Cancelado' };
      if (/SUSPENDED/.test(name)) return { status: 'postponed', text: 'Suspenso' };
      if (t.state === 'in') {
        if (/HALFTIME/.test(name)) return { status: 'live', text: 'Intervalo' };
        return { status: 'live', text: 'Ao vivo' };
      }
      if (t.state === 'post' || t.completed) return { status: 'finished', text: 'Encerrado' };
      return { status: 'scheduled', text: 'Agendado' };
    },

    team(t) {
      return {
        id: String(t.id),
        name: t.displayName || t.shortDisplayName || t.name,
        fullName: t.name || t.displayName,
        abbr: t.abbreviation || '',
        logo: t.logo || (t.logos && t.logos[0] && t.logos[0].href) || ''
      };
    },

    event(e) {
      const c = (e.competitions && e.competitions[0]) || {};
      const comps = c.competitors || [];
      const home = comps.find((x) => x.homeAway === 'home');
      const away = comps.find((x) => x.homeAway === 'away');
      if (!home || !away) return null;
      const st = this.statusOf(c.status || e.status);
      // Jogo "em andamento" há mais de 6 h é falha de atualização da fonte:
      // usa o último placar e sinaliza que o encerramento não foi confirmado.
      let unconfirmed = false;
      if (st.status === 'live' && Date.now() - new Date(e.date).getTime() > 6 * 3600 * 1000) {
        st.status = 'finished'; st.text = 'Encerrado*'; unconfirmed = true;
      }
      const hasScore = st.status === 'finished' || st.status === 'live';
      const score = (x) => (hasScore && x.score !== undefined && x.score !== '' ? Number(x.score) : null);

      const cards = { [home.team.id]: { y: 0, r: 0 }, [away.team.id]: { y: 0, r: 0 } };
      const goals = [];
      let penaltiesScored = 0;
      (c.details || []).forEach((d) => {
        const tid = d.team && String(d.team.id);
        if (d.yellowCard && cards[tid]) cards[tid].y++;
        if (d.redCard && cards[tid]) cards[tid].r++;
        if (d.scoringPlay) {
          if (d.penaltyKick && !d.shootout) penaltiesScored++;
          if (!d.shootout) {
            const a = (d.athletesInvolved || [])[0];
            goals.push({
              teamId: tid,
              minute: (d.clock && d.clock.displayValue) || '',
              player: a ? a.displayName : null,
              ownGoal: !!d.ownGoal,
              penalty: !!d.penaltyKick
            });
          }
        }
      });

      const bc = []
        .concat((c.broadcasts || []).flatMap((b) => b.names || []))
        .concat((c.geoBroadcasts || []).map((g) => g.media && g.media.shortName))
        .filter(Boolean);

      return {
        id: String(e.id),
        date: e.date,
        status: st.status,
        statusText: st.text,
        unconfirmed,
        clock: st.status === 'live' ? ((c.status && c.status.displayClock) || '') : '',
        round: null, // a ESPN não informa a rodada — derivada em dados.js
        // Os IDs da ESPN seguem a ordem da tabela da CBF (blocos de 10 = rodada).
        order: Number.isFinite(Number(e.id)) ? Number(e.id) : null,
        home: { id: String(home.team.id), score: score(home) },
        away: { id: String(away.team.id), score: score(away) },
        venue: c.venue ? { name: c.venue.fullName || null, city: (c.venue.address && c.venue.address.city) || null } : null,
        attendance: c.attendance > 0 ? c.attendance : null,
        broadcast: bc.length ? [...new Set(bc)].join(', ') : null,
        cards,
        penaltiesScored,
        goals
      };
    },

    async season(year) {
      const [sb, st] = await Promise.allSettled([
        fetchJSON(`${this.site}/scoreboard?dates=${year}&limit=1000`),
        fetchJSON(`${this.standings}/standings?season=${year}`)
      ]);
      if (sb.status === 'rejected') throw sb.reason;

      const raw = sb.value || {};
      const events = (Array.isArray(raw.events) ? raw.events : [])
        .filter((e) => !e.season || e.season.year === year);
      const league = (raw.leagues || [])[0] || {};

      const teams = {};
      let matches = [];
      events.forEach((e) => {
        const m = this.event(e);
        if (!m) return;
        ((e.competitions[0] || {}).competitors || []).forEach((x) => { teams[String(x.team.id)] = this.team(x.team); });
        matches.push(m);
      });

      // Jogos adiados aparecem duplicados (evento original + remarcado): fica só o
      // remarcado, que herda a posição do original na tabela (`order`).
      const pair = (m) => `${m.home.id}>${m.away.id}`;
      const off = (m) => m.status === 'postponed' || m.status === 'canceled';
      const replacement = new Map();
      matches.filter((m) => !off(m)).forEach((m) => {
        const cur = replacement.get(pair(m));
        if (!cur || m.order > cur.order) replacement.set(pair(m), m);
      });
      matches.filter(off).forEach((m) => {
        const r = replacement.get(pair(m));
        if (r && r.id !== m.id) r.order = Math.min(r.order, m.order);
      });
      matches = matches.filter((m) => !(off(m) && replacement.has(pair(m))));

      // Punições de pontos (quando a fonte informa)
      const deductions = {};
      if (st.status === 'fulfilled') {
        const entries = (((st.value.children || [])[0] || {}).standings || {}).entries || [];
        entries.forEach((en) => {
          const d = (en.stats || []).find((s) => s.name === 'deductions');
          if (d && Number(d.value)) deductions[String(en.team.id)] = Math.abs(Number(d.value));
        });
      }

      return {
        year,
        name: 'Brasileirão Série A',
        logo: (league.logos && league.logos.find((l) => (l.rel || []).includes('dark')) || (league.logos || [])[0] || {}).href || '',
        source: this.name,
        teams,
        matches,
        deductions
      };
    },

    async match(id) {
      const d = await fetchJSON(`${this.site}/summary?event=${encodeURIComponent(id)}`);
      const STAT_KEYS = [
        ['possessionPct', 'Posse de bola', '%'],
        ['totalShots', 'Finalizações'],
        ['shotsOnTarget', 'Finalizações no alvo'],
        ['wonCorners', 'Escanteios'],
        ['foulsCommitted', 'Faltas'],
        ['offsides', 'Impedimentos'],
        ['yellowCards', 'Cartões amarelos'],
        ['redCards', 'Cartões vermelhos'],
        ['saves', 'Defesas do goleiro'],
        ['totalPasses', 'Passes'],
        ['accuratePasses', 'Passes certos'],
        ['totalTackles', 'Desarmes'],
        ['interceptions', 'Interceptações']
      ];
      const teamsBox = (d.boxscore && d.boxscore.teams) || [];
      const byTeam = {};
      teamsBox.forEach((t) => {
        const map = {};
        (t.statistics || []).forEach((s) => { map[s.name] = s.displayValue; });
        byTeam[String(t.team.id)] = map;
      });
      // Só considera estatísticas de partida se ambos os times tiverem o dado
      const ids = Object.keys(byTeam);
      const stats = ids.length === 2
        ? STAT_KEYS.filter(([k]) => byTeam[ids[0]][k] != null && byTeam[ids[1]][k] != null)
            .map(([key, label, unit]) => ({ key, label, unit: unit || '', values: { [ids[0]]: Number(byTeam[ids[0]][key]), [ids[1]]: Number(byTeam[ids[1]][key]) } }))
        : [];

      const gi = d.gameInfo || {};
      const ref = (gi.officials || []).find((o) => o.position && /referee/i.test(o.position.name));
      const comp = ((d.header || {}).competitions || [])[0] || {};
      const bc = []
        .concat((d.broadcasts || []).map((b) => (b.media && b.media.shortName) || b.station || b.name))
        .concat((comp.broadcasts || []).map((b) => (b.media && b.media.shortName) || b.name))
        .filter(Boolean);

      const series = (d.seasonseries || []).find((s) => s.type === 'head-to-head');
      const h2h = series ? (series.events || []).map((ev) => {
        const cs = ev.competitors || [];
        const side = (h) => {
          const x = cs.find((c) => c.homeAway === h) || {};
          const t = x.team || {};
          return { id: String(t.id), name: t.displayName || '', abbr: t.abbreviation || '', logo: t.logo || '', score: x.score !== undefined && x.score !== '' ? Number(x.score) : null };
        };
        return {
          id: String(ev.id),
          date: ev.date,
          finished: !!(ev.statusType && ev.statusType.completed),
          competition: ev.competitionName || null,
          home: side('home'),
          away: side('away')
        };
      }) : [];

      return {
        hasBoxscore: stats.length > 0,
        stats,
        referee: ref ? (ref.displayName || ref.fullName) : null,
        attendance: gi.attendance > 0 ? gi.attendance : null,
        venue: gi.venue ? { name: gi.venue.fullName || null, city: (gi.venue.address && gi.venue.address.city) || null } : null,
        broadcast: bc.length ? [...new Set(bc)].join(', ') : null,
        h2h
      };
    }
  };

  const ACTIVE_ADAPTER = ESPN;

  /* ======================================================================
     API pública consumida pela interface
     ====================================================================== */
  function seasonTTL(data) {
    const ms = data.matches || [];
    if (ms.some((m) => m.status === 'live')) return CONFIG.ttl.live;
    if (ms.some((m) => m.status === 'scheduled' || m.status === 'postponed')) return CONFIG.ttl.active;
    return CONFIG.ttl.closed;
  }

  const API = {
    sourceName: ACTIVE_ADAPTER.name,
    ApiError,

    /** Temporadas selecionáveis, da mais recente para a mais antiga. */
    seasons() {
      const now = new Date().getFullYear();
      const out = [];
      for (let y = now; y >= CONFIG.firstSeason; y--) out.push(y);
      return out;
    },

    /**
     * Retorna { data, savedAt, fromCache, stale, error? }.
     * Em falha de rede com cache existente, devolve o cache marcado como `stale`.
     */
    async getSeason(year, { force = false } = {}) {
      const key = `season:${year}`;
      const cached = Cache.read(key);
      if (cached && !force && Date.now() - cached.savedAt < seasonTTL(cached.data)) {
        return Object.assign({}, cached, { fromCache: true, stale: false });
      }
      try {
        const data = await ACTIVE_ADAPTER.season(year);
        if (!data.matches.length) throw new ApiError(`A fonte ainda não tem partidas da temporada ${year}.`, 'empty');
        const entry = Cache.write(key, data);
        return Object.assign({}, entry, { fromCache: false, stale: false });
      } catch (err) {
        const e = err instanceof ApiError ? err : new ApiError('Erro inesperado ao processar os dados.', 'parse', err);
        if (cached && e.kind !== 'empty') return Object.assign({}, cached, { fromCache: true, stale: true, error: e });
        throw e;
      }
    },

    /** Detalhes de uma partida (estatísticas, árbitro, confrontos). */
    async getMatchDetails(id, status) {
      const key = `match:${id}`;
      const ttl = status === 'finished' ? CONFIG.ttl.detailFinal : status === 'live' ? CONFIG.ttl.detailLive : CONFIG.ttl.detailOther;
      const cached = Cache.read(key);
      if (cached && Date.now() - cached.savedAt < ttl) return cached.data;
      try {
        const data = await ACTIVE_ADAPTER.match(id);
        Cache.write(key, data);
        return data;
      } catch (err) {
        if (cached) return cached.data;
        throw err instanceof ApiError ? err : new ApiError('Erro inesperado ao processar os detalhes.', 'parse', err);
      }
    }
  };

  global.API = API;
})(window);
