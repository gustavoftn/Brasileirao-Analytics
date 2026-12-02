/* ==========================================================================
   partidas.js — Aba 3: lista de partidas, filtros e modal de detalhes
   Também expõe MatchUI (cartão de partida e modal) para as demais abas.
   ========================================================================== */
(function (global) {
  'use strict';

  const STATUS_FILTERS = [
    { id: 'all', label: 'Todos os status' },
    { id: 'live', label: 'Em andamento' },
    { id: 'scheduled', label: 'Futuras' },
    { id: 'finished', label: 'Finalizadas' },
    { id: 'postponed', label: 'Adiadas / canceladas' }
  ];

  /* ---------- Componentes de partida ---------- */
  const MatchUI = {
    statusBadge(m) {
      if (m.status === 'live') return `<span class="status status--live"><span class="live-dot"></span>${U.esc(m.statusText === 'Intervalo' ? 'Intervalo' : (m.clock || 'Ao vivo'))}</span>`;
      if (m.status === 'finished') return `<span class="status status--finished" ${m.unconfirmed ? 'title="A fonte não confirmou o encerramento; exibido o último placar registrado."' : ''}>${U.esc(m.statusText)}</span>`;
      if (m.status === 'postponed' || m.status === 'canceled') return `<span class="status status--off">${U.esc(m.statusText)}</span>`;
      return `<span class="status status--scheduled">${U.time(m.date)}</span>`;
    },

    scoreBlock(m) {
      if (m.home.score != null && (m.status === 'finished' || m.status === 'live')) {
        return `<span class="match__score ${m.status === 'live' ? 'is-live' : ''}"><span>${m.home.score}</span><span class="match__x">×</span><span>${m.away.score}</span></span>`;
      }
      return `<span class="match__score match__score--pending"><span class="match__x">×</span></span>`;
    },

    winner(m) {
      if (m.status !== 'finished' || m.home.score == null) return null;
      return m.home.score > m.away.score ? 'home' : m.home.score < m.away.score ? 'away' : 'draw';
    },

    card(m, model, { showDate = true } = {}) {
      const h = model.teams[m.home.id], a = model.teams[m.away.id];
      const w = this.winner(m);
      const label = `${h.name} ${m.home.score != null ? m.home.score : ''} × ${m.away.score != null ? m.away.score : ''} ${a.name}, rodada ${m.round}, ${U.longDate(m.date)} — abrir detalhes`;
      const venue = m.venue && (m.venue.name || m.venue.city)
        ? `${UI.icon('pin')}<span>${U.esc([m.venue.name, m.venue.city].filter(Boolean).join(' · '))}</span>`
        : `${UI.icon('pin')}<span class="muted">Local não informado</span>`;
      return `<article class="match match--${m.status}" role="button" tabindex="0" data-match-id="${U.esc(m.id)}" aria-label="${U.esc(label)}">
        <header class="match__meta">
          <span class="tag">Brasileirão · R${m.round}</span>
          ${showDate ? `<span class="match__when">${U.esc(U.weekday(m.date))}, ${U.dayMonth(m.date)} · ${U.time(m.date)}</span>` : ''}
          ${this.statusBadge(m)}
        </header>
        <div class="match__body">
          <span class="match__team match__team--home ${w === 'home' ? 'is-winner' : w === 'away' ? 'is-loser' : ''}">
            <span class="match__name">${U.esc(h.name)}</span>${UI.logo(h)}
          </span>
          ${this.scoreBlock(m)}
          <span class="match__team match__team--away ${w === 'away' ? 'is-winner' : w === 'home' ? 'is-loser' : ''}">
            ${UI.logo(a)}<span class="match__name">${U.esc(a.name)}</span>
          </span>
        </div>
        <footer class="match__venue">${venue}</footer>
      </article>`;
    },

    /** Linha compacta (listas da visão geral, comparador e confrontos). */
    line(m, model) {
      const h = model.teams[m.home.id], a = model.teams[m.away.id];
      const w = this.winner(m);
      const right = m.status === 'finished' || m.status === 'live'
        ? `<span class="mline__score ${m.status === 'live' ? 'is-live' : ''}">${m.home.score}<span class="match__x">×</span>${m.away.score}</span>`
        : `<span class="mline__time">${m.status === 'scheduled' ? U.time(m.date) : U.esc(m.statusText)}</span>`;
      return `<li class="mline" role="button" tabindex="0" data-match-id="${U.esc(m.id)}" aria-label="${U.esc(`${h.name} × ${a.name}, ${U.longDate(m.date)}`)}">
        <span class="mline__date">${U.dayMonth(m.date)}<small>R${m.round}</small></span>
        <span class="mline__team ${w === 'home' ? 'is-winner' : ''}">${UI.logo(h, 'logo--xs')}<span>${U.esc(h.name)}</span></span>
        ${right}
        <span class="mline__team mline__team--away ${w === 'away' ? 'is-winner' : ''}"><span>${U.esc(a.name)}</span>${UI.logo(a, 'logo--xs')}</span>
      </li>`;
    },

    /* ---------- Modal de detalhes ---------- */
    infoGrid(m, d) {
      const venue = (d && d.venue) || m.venue || {};
      const att = (d && d.attendance) || m.attendance;
      const bc = (d && d.broadcast) || m.broadcast;
      const item = (icon, label, value) => `<div class="info"><span class="info__label">${UI.icon(icon)}${label}</span><span class="info__value">${value}</span></div>`;
      return `<div class="info-grid">
        ${item('calendar', 'Data', U.esc(U.longDate(m.date)))}
        ${item('clock', 'Horário', `${U.time(m.date)} <small class="muted">(Brasília)</small>`)}
        ${item('shield', 'Estádio', venue.name ? U.esc(venue.name) : UI.unavailable())}
        ${item('pin', 'Cidade', venue.city ? U.esc(venue.city) : UI.unavailable())}
        ${item('tv', 'Transmissão', bc ? U.esc(bc) : UI.unavailable('A fonte não informa a transmissão deste jogo'))}
        ${item('users', 'Público', att ? U.num(att) : UI.unavailable())}
        ${item('whistle', 'Arbitragem', d ? (d.referee ? U.esc(d.referee) : UI.unavailable()) : '<span class="muted">Carregando…</span>')}
        ${item('card', 'Cartões', m.status === 'finished' || m.status === 'live'
          ? `<span class="cards-mini"><span class="ycard"></span>${m.cards[m.home.id].y} × ${m.cards[m.away.id].y} · <span class="rcard"></span>${m.cards[m.home.id].r} × ${m.cards[m.away.id].r}</span>`
          : '<span class="muted">—</span>')}
      </div>`;
    },

    goals(m, model) {
      if (!(m.status === 'finished' || m.status === 'live')) return '';
      if (!m.goals.length) return m.home.score + m.away.score === 0 ? '<p class="muted center">Sem gols.</p>' : '';
      const side = (g) => (g.teamId === m.home.id ? 'home' : 'away');
      return `<ul class="goals">${m.goals.map((g) => `<li class="goal goal--${side(g)}">
        <span class="goal__min">${U.esc(g.minute)}</span>
        ${UI.icon('ball')}
        <span class="goal__who">${U.esc(g.player || 'Autor não informado')}${g.penalty ? ' <small>(pênalti)</small>' : ''}${g.ownGoal ? ' <small>(contra)</small>' : ''}</span>
        <span class="goal__team">${U.esc(model.teams[g.teamId] ? model.teams[g.teamId].abbr : '')}</span>
      </li>`).join('')}</ul>`;
    },

    stats(m, d) {
      if (!d) return UI.state({ type: 'loading', text: 'Carregando estatísticas…' });
      if (!d.hasBoxscore) return UI.state({ title: 'Estatísticas indisponíveis', text: m.status === 'scheduled' ? 'Disponíveis após o início da partida.' : 'A fonte não publicou estatísticas desta partida.' });
      return `<div class="statbars">${d.stats.map((s) => {
        const hv = s.values[m.home.id], av = s.values[m.away.id];
        if (hv == null || av == null) return '';
        const tot = hv + av;
        const hp = tot ? (hv / tot) * 100 : 50;
        const fmt = (v) => (s.unit === '%' ? U.pct(v, 1) : U.num(v));
        const better = hv === av ? '' : (s.key === 'foulsCommitted' || s.key === 'yellowCards' || s.key === 'redCards' || s.key === 'offsides') ? (hv < av ? 'home' : 'away') : (hv > av ? 'home' : 'away');
        return `<div class="statbar">
          <div class="statbar__head"><span class="${better === 'home' ? 'is-better' : ''}">${fmt(hv)}</span><span class="statbar__label">${U.esc(s.label)}</span><span class="${better === 'away' ? 'is-better' : ''}">${fmt(av)}</span></div>
          <div class="statbar__track"><span class="statbar__home ${U.w(hp)}"></span><span class="statbar__away"></span></div>
        </div>`;
      }).join('')}</div>`;
    },

    h2h(m, model, d) {
      const local = Model.headToHead(model.matches, m.home.id, m.away.id).matches.filter((x) => x.id !== m.id && x.status === 'finished');
      const remote = d && d.h2h ? d.h2h.filter((x) => x.id !== m.id && x.finished) : [];
      let html = '';
      if (remote.length) {
        html += `<ul class="mlist">${remote.map((x) => {
          const w = x.home.score > x.away.score ? 'home' : x.home.score < x.away.score ? 'away' : '';
          return `<li class="mline mline--static">
            <span class="mline__date">${U.dayMonth(x.date)}<small>${x.competition ? U.esc(x.competition.replace(/^\d{4}\s*/, '')) + ' · ' : ''}${new Date(x.date).getFullYear()}</small></span>
            <span class="mline__team ${w === 'home' ? 'is-winner' : ''}">${UI.logo(x.home, 'logo--xs')}<span>${U.esc(x.home.name)}</span></span>
            <span class="mline__score">${x.home.score != null ? x.home.score : '–'}<span class="match__x">×</span>${x.away.score != null ? x.away.score : '–'}</span>
            <span class="mline__team mline__team--away ${w === 'away' ? 'is-winner' : ''}"><span>${U.esc(x.away.name)}</span>${UI.logo(x.away, 'logo--xs')}</span>
          </li>`;
        }).join('')}</ul><p class="muted small">Últimos confrontos em todas as competições, segundo a fonte.</p>`;
      } else if (local.length) {
        html += `<ul class="mlist">${local.map((x) => MatchUI.line(x, model)).join('')}</ul><p class="muted small">Confrontos nesta edição do Brasileirão.</p>`;
      } else if (d) {
        html += UI.state({ title: 'Sem confrontos anteriores registrados', text: 'A fonte não informa histórico entre as equipes.' });
      } else {
        html += UI.state({ type: 'loading', text: 'Carregando histórico…' });
      }
      return html;
    },

    modalHtml(m, model, d, err) {
      const h = model.teams[m.home.id], a = model.teams[m.away.id];
      return `<div class="md">
        <div class="md__comp"><span class="tag">Brasileirão Série A ${model.year} · Rodada ${m.round}</span>${m.status === 'scheduled' ? '<span class="status status--scheduled">Agendado</span>' : this.statusBadge(m)}</div>
        <div class="md__score">
          <div class="md__team">${UI.logo(h, 'logo--xl')}<strong>${U.esc(h.name)}</strong><small>Mandante</small></div>
          <div class="md__result">${m.home.score != null ? `${m.home.score}<span class="match__x">×</span>${m.away.score}` : `<span class="md__time">${U.time(m.date)}</span>`}</div>
          <div class="md__team">${UI.logo(a, 'logo--xl')}<strong>${U.esc(a.name)}</strong><small>Visitante</small></div>
        </div>
        ${m.unconfirmed ? `<p class="note">${UI.icon('alert')} A fonte não confirmou o encerramento desta partida; exibido o último placar registrado.</p>` : ''}
        ${this.goals(m, model)}
        <div id="md-info">${this.infoGrid(m, d)}</div>
        ${err ? `<div class="note note--error">${UI.icon('alert')}<span>Não foi possível carregar os detalhes completos: ${U.esc(err.message)}</span>
          <button class="btn btn--ghost btn--sm" type="button" data-retry-match="${U.esc(m.id)}">Tentar de novo</button></div>` : ''}
        <section class="md__section"><h3>Estatísticas da partida</h3><div id="md-stats">${err ? UI.state({ title: 'Estatísticas indisponíveis' }) : this.stats(m, d)}</div></section>
        <section class="md__section"><h3>Histórico de confrontos</h3><div id="md-h2h">${this.h2h(m, model, err ? { h2h: [] } : d)}</div></section>
      </div>`;
    },

    async openModal(id) {
      const model = App.model;
      const m = model && model.byId[id];
      if (!m) return;
      const h = model.teams[m.home.id], a = model.teams[m.away.id];
      const token = Modal.open(this.modalHtml(m, model, null), `${h.name} × ${a.name}`);
      try {
        const d = await API.getMatchDetails(id, m.status);
        if (Modal.isCurrent(token)) Modal.content.innerHTML = this.modalHtml(m, model, d);
      } catch (err) {
        if (Modal.isCurrent(token)) Modal.content.innerHTML = this.modalHtml(m, model, null, err);
      }
    }
  };

  // Botão "tentar de novo" dentro do modal
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-retry-match]');
    if (b) MatchUI.openModal(b.dataset.retryMatch);
  });

  /* ---------- Aba Partidas ---------- */
  function groupByDay(list) {
    const groups = [];
    list.forEach((m) => {
      const k = U.dayKey(m.date);
      let g = groups[groups.length - 1];
      if (!g || g.key !== k) { g = { key: k, date: m.date, items: [] }; groups.push(g); }
      g.items.push(m);
    });
    return groups;
  }

  const View = {
    f: Object.assign({ round: 'current', team: '', status: 'all' }, Prefs.get('partidas.filters', {})),

    focusTeam(id) { this.f.team = id; this.f.round = 'all'; this.save(); },
    save() { Prefs.set('partidas.filters', this.f); },

    resolvedRound(model) {
      if (this.f.round === 'all') return 'all';
      const r = this.f.round === 'current' ? model.currentRound : Number(this.f.round);
      return r >= 1 && r <= model.totalRounds ? r : model.currentRound;
    },

    render(model, el) {
      const round = this.resolvedRound(model);
      if (this.f.team && !model.teams[this.f.team]) this.f.team = '';
      const roundOpts = ['<option value="all">Todas as rodadas</option>']
        .concat(Array.from({ length: model.totalRounds }, (_, i) => i + 1)
          .map((r) => `<option value="${r}" ${r === round ? 'selected' : ''}>Rodada ${r}${r === model.currentRound ? ' (atual)' : ''}</option>`)).join('');

      el.innerHTML = `${UI.viewHead('Partidas', `Brasileirão Série A ${model.year} · ${U.plural(model.matches.length, 'partida', 'partidas')} no calendário`)}
        <div class="filters card">
          <div class="filters__round">
            <button class="icon-btn" type="button" data-round-step="-1" aria-label="Rodada anterior" ${round === 'all' || round <= 1 ? 'disabled' : ''}>${UI.icon('left')}</button>
            <label class="field"><span class="field__label">Rodada</span><select data-filter="round">${roundOpts}</select></label>
            <button class="icon-btn" type="button" data-round-step="1" aria-label="Próxima rodada" ${round === 'all' || round >= model.totalRounds ? 'disabled' : ''}>${UI.icon('right')}</button>
          </div>
          <label class="field"><span class="field__label">Clube</span><select data-filter="team">${UI.teamOptions(model, this.f.team, { placeholder: 'Todos os clubes' })}</select></label>
          <label class="field"><span class="field__label">Status</span><select data-filter="status">${STATUS_FILTERS.map((s) => `<option value="${s.id}" ${s.id === this.f.status ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
          <button class="btn btn--ghost" type="button" data-clear-filters>Limpar filtros</button>
        </div>
        <div id="match-results"></div>`;
      this.renderList(model, el.querySelector('#match-results'), round);
    },

    renderList(model, box, round) {
      const st = this.f.status;
      const list = model.matches.filter((m) =>
        (round === 'all' || m.round === round) &&
        (!this.f.team || m.home.id === this.f.team || m.away.id === this.f.team) &&
        (st === 'all' || (st === 'postponed' ? (m.status === 'postponed' || m.status === 'canceled') : m.status === st)));

      if (!list.length) {
        box.innerHTML = UI.state({ title: 'Nenhuma partida encontrada', text: 'Ajuste os filtros para ver outras partidas.', action: '<button class="btn" type="button" data-clear-filters>Limpar filtros</button>' });
        return;
      }
      const sections = [
        { title: 'Em andamento', cls: 'live', items: list.filter((m) => m.status === 'live').sort(Model.byDate) },
        { title: 'Próximas partidas', cls: 'upcoming', items: list.filter((m) => m.status === 'scheduled').sort(Model.byDate) },
        { title: 'Adiadas / canceladas', cls: 'off', items: list.filter((m) => m.status === 'postponed' || m.status === 'canceled').sort(Model.byDate) },
        { title: 'Finalizadas', cls: 'done', items: list.filter((m) => m.status === 'finished').sort((a, b) => (round === 'all' ? Model.byDate(b, a) : Model.byDate(a, b))) }
      ].filter((s) => s.items.length);

      box.innerHTML = `<p class="result-count">${U.plural(list.length, 'partida', 'partidas')}${round !== 'all' ? ` na rodada ${round}` : ''}${this.f.team ? ` · ${U.esc(model.teams[this.f.team].name)}` : ''}</p>
        ${sections.map((s) => `<section class="match-section match-section--${s.cls}">
          <h2 class="section-title">${s.cls === 'live' ? '<span class="live-dot"></span>' : ''}${s.title} <span class="count">${s.items.length}</span></h2>
          ${groupByDay(s.items).map((g) => `<h3 class="day-title">${U.esc(U.dayHeading(g.date))}</h3>
            <div class="grid grid--matches">${g.items.map((m) => MatchUI.card(m, model, { showDate: false })).join('')}</div>`).join('')}
        </section>`).join('')}`;
    },

    bind(el) {
      el.addEventListener('change', (e) => {
        const s = e.target.closest('[data-filter]');
        if (!s) return;
        const k = s.dataset.filter;
        this.f[k] = k === 'round' && s.value !== 'all' ? Number(s.value) : s.value;
        this.save();
        App.rerender('partidas');
      });
      el.addEventListener('click', (e) => {
        const step = e.target.closest('[data-round-step]');
        if (step && App.model) {
          const cur = this.resolvedRound(App.model);
          if (cur === 'all') return;
          this.f.round = Math.min(App.model.totalRounds, Math.max(1, cur + Number(step.dataset.roundStep)));
          this.save();
          App.rerender('partidas');
          return;
        }
        if (e.target.closest('[data-clear-filters]')) {
          this.f = { round: 'current', team: '', status: 'all' };
          this.save();
          App.rerender('partidas');
        }
      });
    }
  };

  global.MatchUI = MatchUI;
  App.register('partidas', View);
})(window);
