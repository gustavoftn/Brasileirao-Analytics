/* ==========================================================================
   comparador.js — Aba 5: comparação entre dois clubes
   ========================================================================== */
(function (global) {
  'use strict';

  /**
   * Métricas comparadas. `better`: 'high' (maior é melhor), 'low' (menor é melhor).
   * `bar`: valor usado no tamanho da barra (sempre ≥ 0).
   */
  const METRICS = [
    { label: 'Posição', get: (r) => r.pos, fmt: (v) => `${v}º`, better: 'low', bar: (r, n) => n + 1 - r.pos },
    { label: 'Pontos', get: (r) => r.pts, better: 'high' },
    { label: 'Jogos', get: (r) => r.j, better: null },
    { label: 'Vitórias', get: (r) => r.v, better: 'high' },
    { label: 'Empates', get: (r) => r.e, better: null },
    { label: 'Derrotas', get: (r) => r.d, better: 'low' },
    { label: 'Gols marcados', get: (r) => r.gp, better: 'high' },
    { label: 'Gols sofridos', get: (r) => r.gc, better: 'low' },
    { label: 'Saldo de gols', get: (r) => r.sg, fmt: U.signed, better: 'high', bar: (r) => Math.abs(r.sg) },
    { label: 'Aproveitamento', get: (r) => r.pct, fmt: (v) => U.pct(v), better: 'high' },
    { label: 'Cartões amarelos', get: (r) => r.y, better: 'low' },
    { label: 'Cartões vermelhos', get: (r) => r.r, better: 'low' }
  ];

  function metricRow(m, ra, rb, n) {
    const va = m.get(ra), vb = m.get(rb);
    const fmt = m.fmt || ((v) => U.num(v));
    const win = m.better && va !== vb ? ((m.better === 'high') === (va > vb) ? 'a' : 'b') : '';
    const ba = m.bar ? m.bar(ra, n) : va, bb = m.bar ? m.bar(rb, n) : vb;
    const max = Math.max(ba, bb, 1);
    return `<div class="cmp-row">
      <span class="cmp-row__val ${win === 'a' ? 'is-better' : ''}">${fmt(va)}</span>
      <span class="cmp-row__bar cmp-row__bar--a"><span class="bar bar--a ${U.w((ba / max) * 100)}"></span></span>
      <span class="cmp-row__label">${m.label}</span>
      <span class="cmp-row__bar cmp-row__bar--b"><span class="bar bar--b ${U.w((bb / max) * 100)}"></span></span>
      <span class="cmp-row__val ${win === 'b' ? 'is-better' : ''}">${fmt(vb)}</span>
    </div>`;
  }

  function teamCard(model, id, side) {
    const r = model.row[id], t = model.teams[id], s = model.streaks[id];
    const zone = Classificacao.zoneOf(r.pos, model.table.length);
    return `<div class="cmp-team cmp-team--${side}">
      ${UI.logo(t, 'logo--xl')}
      <strong class="cmp-team__name">${U.esc(t.name)}</strong>
      <span class="cmp-team__pos ${zone}">${r.pos}º lugar · ${r.pts} pts</span>
      ${UI.form(r.results, model)}
      <span class="muted small">${s && s.current ? `Sequência atual: ${s.current.n} ${({ V: s.current.n > 1 ? 'vitórias' : 'vitória', E: s.current.n > 1 ? 'empates' : 'empate', D: s.current.n > 1 ? 'derrotas' : 'derrota' })[s.current.res]}` : 'Sem jogos'}</span>
    </div>`;
  }

  const View = {
    a: Prefs.get('comparador.a', ''),
    b: Prefs.get('comparador.b', ''),
    prevSeasonCache: {},

    ensure(model) {
      const ids = model.table.map((r) => r.id);
      if (!model.teams[this.a]) this.a = ids[0];
      if (!model.teams[this.b] || this.b === this.a) this.b = ids.find((x) => x !== this.a);
    },

    render(model, el) {
      if (model.teamList.length < 2) { el.innerHTML = UI.state({ title: 'Clubes insuficientes para comparar' }); return; }
      this.ensure(model);
      const ra = model.row[this.a], rb = model.row[this.b];
      const n = model.table.length;
      const split = (rows, id) => rows.find((r) => r.id === id);
      const ha = split(model.tableHome, this.a), hb = split(model.tableHome, this.b);
      const aa = split(model.tableAway, this.a), ab = split(model.tableAway, this.b);
      const ta = model.teams[this.a], tb = model.teams[this.b];

      el.innerHTML = `${UI.viewHead('Comparador de times', `Brasileirão Série A ${model.year} · rodada ${model.currentRound}`)}
        <div class="card cmp-pickers">
          <label class="field field--a"><span class="field__label"><span class="dot dot--a"></span>Clube A</span><select data-pick="a">${UI.teamOptions(model, this.a)}</select></label>
          <button class="icon-btn" type="button" data-swap aria-label="Inverter clubes" title="Inverter clubes">${UI.icon('swap')}</button>
          <label class="field field--b"><span class="field__label"><span class="dot dot--b"></span>Clube B</span><select data-pick="b">${UI.teamOptions(model, this.b)}</select></label>
        </div>

        <div class="card cmp-head">
          ${teamCard(model, this.a, 'a')}
          <span class="cmp-vs">vs</span>
          ${teamCard(model, this.b, 'b')}
        </div>

        <div class="grid grid--2">
          <div class="card">
            <h3 class="card-title">Números no campeonato</h3>
            <p class="card-sub">Valor em destaque = vantagem no critério</p>
            <div class="cmp-rows">${METRICS.map((m) => metricRow(m, ra, rb, n)).join('')}</div>
          </div>
          <div class="stack">
            <div class="card">
              <h3 class="card-title">Aproveitamento por mando</h3>
              <div class="chart chart--sm"><canvas id="ch-cmp-split" role="img" aria-label="Aproveitamento geral, como mandante e como visitante dos dois clubes"></canvas></div>
              <div class="table-scroll">
                <table class="mini-table">
                  <thead><tr><th></th><th scope="col">Casa (V-E-D)</th><th scope="col">Fora (V-E-D)</th></tr></thead>
                  <tbody>
                    <tr><th scope="row"><span class="dot dot--a"></span>${U.esc(ta.abbr || ta.name)}</th><td>${ha.v}-${ha.e}-${ha.d} · ${U.pct(ha.pct, 0)}</td><td>${aa.v}-${aa.e}-${aa.d} · ${U.pct(aa.pct, 0)}</td></tr>
                    <tr><th scope="row"><span class="dot dot--b"></span>${U.esc(tb.abbr || tb.name)}</th><td>${hb.v}-${hb.e}-${hb.d} · ${U.pct(hb.pct, 0)}</td><td>${ab.v}-${ab.e}-${ab.d} · ${U.pct(ab.pct, 0)}</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
            <div class="card">
              <h3 class="card-title">Pontos acumulados por rodada</h3>
              <div class="chart chart--sm"><canvas id="ch-cmp-pts" role="img" aria-label="Evolução dos pontos dos dois clubes por rodada"></canvas></div>
            </div>
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">Confronto direto</h3>
          <div id="cmp-h2h">${this.h2hHtml(model)}</div>
        </div>`;

      this.charts(model, { ra, rb, ha, hb, aa, ab, ta, tb });
      this.loadPrevSeason(model);
    },

    h2hBlock(title, list, model, teams) {
      const res = Model.headToHead(list, this.a, this.b);
      if (!res.matches.length) return '';
      const s = res.summary;
      const name = (id) => U.esc((teams[id] || {}).name || '');
      return `<div class="h2h">
        <h4 class="h2h__title">${title}</h4>
        ${s.played ? `<div class="h2h__summary">
          <span><strong>${s.a}</strong> vitória${s.a === 1 ? '' : 's'} ${name(this.a)}</span>
          <span><strong>${s.draws}</strong> empate${s.draws === 1 ? '' : 's'}</span>
          <span><strong>${s.b}</strong> vitória${s.b === 1 ? '' : 's'} ${name(this.b)}</span>
        </div>` : ''}
        <ul class="mlist">${res.matches.map((m) => (model ? MatchUI.line(m, model) : this.staticLine(m, teams))).join('')}</ul>
      </div>`;
    },

    staticLine(m, teams) {
      const h = teams[m.home.id] || {}, a = teams[m.away.id] || {};
      const done = m.status === 'finished';
      return `<li class="mline mline--static">
        <span class="mline__date">${U.dayMonth(m.date)}<small>${new Date(m.date).getFullYear()}</small></span>
        <span class="mline__team">${UI.logo(h, 'logo--xs')}<span>${U.esc(h.name)}</span></span>
        <span class="mline__score">${done ? `${m.home.score}<span class="match__x">×</span>${m.away.score}` : U.esc(m.statusText)}</span>
        <span class="mline__team mline__team--away"><span>${U.esc(a.name)}</span>${UI.logo(a, 'logo--xs')}</span>
      </li>`;
    },

    h2hHtml(model) {
      const cur = this.h2hBlock(`Brasileirão ${model.year}`, model.matches, model, model.teams);
      const prevYear = model.year - 1;
      const prev = this.prevSeasonCache[prevYear];
      let prevHtml;
      if (prevYear < API.seasons().slice(-1)[0]) prevHtml = '';
      else if (!prev) prevHtml = `<div class="h2h">${UI.state({ type: 'loading', text: `Buscando confrontos de ${prevYear}…` })}</div>`;
      else if (prev.error) prevHtml = `<p class="muted small">Confrontos de ${prevYear} indisponíveis: ${U.esc(prev.error)}</p>`;
      else prevHtml = this.h2hBlock(`Brasileirão ${prevYear}`, prev.data.matches, null, prev.data.teams) || `<p class="muted small">Os clubes não se enfrentaram no Brasileirão ${prevYear}.</p>`;
      return (cur || `<p class="muted small">Os clubes ainda não se enfrentaram nesta edição.</p>`) + prevHtml;
    },

    async loadPrevSeason(model) {
      const y = model.year - 1;
      if (this.prevSeasonCache[y] || y < API.seasons().slice(-1)[0]) return;
      try {
        const res = await API.getSeason(y);
        this.prevSeasonCache[y] = { data: res.data };
      } catch (err) {
        this.prevSeasonCache[y] = { error: err.message };
      }
      const box = document.getElementById('cmp-h2h');
      if (box && App.model === model) box.innerHTML = this.h2hHtml(model);
    },

    charts(model, d) {
      const p = Charts.palette();
      const [ca, cb] = p.series;
      Charts.render('cmp:split', document.getElementById('ch-cmp-split'), {
        type: 'bar',
        data: {
          labels: ['Geral', 'Mandante', 'Visitante'],
          datasets: [
            { label: d.ta.name, data: [d.ra.pct, d.ha.pct, d.aa.pct].map((v) => +v.toFixed(1)), backgroundColor: ca, borderRadius: 4, maxBarThickness: 28, borderColor: p.surface, borderWidth: 1 },
            { label: d.tb.name, data: [d.rb.pct, d.hb.pct, d.ab.pct].map((v) => +v.toFixed(1)), backgroundColor: cb, borderRadius: 4, maxBarThickness: 28, borderColor: p.surface, borderWidth: 1 }
          ]
        },
        options: Charts.options({
          plugins: { legend: { display: true, position: 'bottom' }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${U.pct(c.raw)}` } } },
          scales: { y: { max: 100, ticks: { callback: (v) => v + '%' } } }
        })
      });

      const evo = model.evolution;
      Charts.render('cmp:pts', document.getElementById('ch-cmp-pts'), {
        type: 'line',
        data: {
          labels: evo.rounds.map((r) => `R${r}`),
          datasets: [
            { label: d.ta.name, data: evo.byTeam[this.a].pts, borderColor: ca, backgroundColor: ca, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.2 },
            { label: d.tb.name, data: evo.byTeam[this.b].pts, borderColor: cb, backgroundColor: cb, borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.2 }
          ]
        },
        options: Charts.options({ plugins: { legend: { display: true, position: 'bottom' }, tooltip: { callbacks: { title: (it) => `Após a rodada ${evo.rounds[it[0].dataIndex]}`, label: (c) => ` ${c.dataset.label}: ${c.raw} pts` } } } })
      });
    },

    bind(el) {
      el.addEventListener('change', (e) => {
        const s = e.target.closest('[data-pick]');
        if (!s) return;
        const k = s.dataset.pick, other = k === 'a' ? 'b' : 'a';
        if (s.value === this[other]) this[other] = this[k]; // escolher o mesmo clube troca os lados
        this[k] = s.value;
        Prefs.set('comparador.a', this.a); Prefs.set('comparador.b', this.b);
        App.rerender('comparador');
      });
      el.addEventListener('click', (e) => {
        if (!e.target.closest('[data-swap]')) return;
        [this.a, this.b] = [this.b, this.a];
        Prefs.set('comparador.a', this.a); Prefs.set('comparador.b', this.b);
        App.rerender('comparador');
      });
    }
  };

  App.register('comparador', View);
})(window);
