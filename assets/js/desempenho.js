/* ==========================================================================
   desempenho.js — Aba 6: evolução dos clubes ao longo do campeonato
   Até 3 clubes por vez (limite que mantém as cores distinguíveis).
   ========================================================================== */
(function (global) {
  'use strict';

  const MAX = 3;
  const RES_WORD = { V: ['vitória', 'vitórias'], E: ['empate', 'empates'], D: ['derrota', 'derrotas'] };
  const word = (res, n) => RES_WORD[res][n === 1 ? 0 : 1];

  function teamPanel(model, id, idx) {
    const t = model.teams[id], r = model.row[id], s = model.streaks[id];
    const h = model.homeRow[id], a = model.awayRow[id];
    const evo = model.evolution.byTeam[id];
    const best = evo.pos.length ? Math.min(...evo.pos) : null;
    const worst = evo.pos.length ? Math.max(...evo.pos) : null;
    const stat = (label, value) => `<div class="mini-stat"><span>${label}</span><strong>${value}</strong></div>`;
    return `<div class="card team-panel">
      <div class="team-panel__head">
        <span class="dot dot--s${idx + 1}"></span>${UI.logo(t, 'logo--md')}
        <div><strong>${U.esc(t.name)}</strong><span class="muted small">${r.pos}º · ${r.pts} pts · ${U.pct(r.pct)} de aproveitamento</span></div>
        <button class="icon-btn icon-btn--sm" type="button" data-remove-team="${U.esc(id)}" aria-label="Remover ${U.esc(t.name)}" title="Remover">${UI.icon('x')}</button>
      </div>
      <div class="team-panel__row"><span class="muted small">Últimos 5</span>${UI.form(r.results, model)}</div>
      <div class="mini-stats">
        ${stat('Sequência atual', s.current ? `${s.current.n} ${word(s.current.res, s.current.n)}` : '—')}
        ${stat('Maior série de vitórias', s.wins)}
        ${stat('Maior invencibilidade', `${s.unbeaten} jogos`)}
        ${stat('Maior jejum de vitórias', `${s.winless} jogos`)}
        ${stat('Melhor posição', best ? `${best}º` : '—')}
        ${stat('Pior posição', worst ? `${worst}º` : '—')}
        ${stat('Como mandante', `${h.v}V ${h.e}E ${h.d}D · ${U.pct(h.pct, 0)}`)}
        ${stat('Como visitante', `${a.v}V ${a.e}E ${a.d}D · ${U.pct(a.pct, 0)}`)}
      </div>
      <div class="team-panel__seq">
        <span class="muted small">Todos os resultados, em ordem cronológica</span>
        <div class="seq">${r.results.length ? r.results.map((x) => UI.formChip(x, model)).join('') : '<span class="muted small">Sem jogos disputados.</span>'}</div>
      </div>
    </div>`;
  }

  const View = {
    teams: Prefs.get('desempenho.teams', []),

    focusTeam(id) {
      this.teams = [id].concat(this.teams.filter((x) => x !== id)).slice(0, MAX);
      Prefs.set('desempenho.teams', this.teams);
    },

    render(model, el) {
      this.teams = this.teams.filter((id) => model.teams[id]);
      if (!this.teams.length && model.table.length) this.teams = [model.table[0].id];
      const evo = model.evolution;
      const canAdd = this.teams.length < MAX;
      const options = model.teamList.filter((t) => !this.teams.includes(t.id)).map((t) => `<option value="${U.esc(t.id)}">${U.esc(t.name)}</option>`).join('');

      el.innerHTML = `${UI.viewHead('Desempenho', `Evolução rodada a rodada · Brasileirão Série A ${model.year}`)}
        <div class="card picker-bar">
          <div class="chips" aria-label="Clubes selecionados">
            ${this.teams.map((id, i) => `<span class="chip"><span class="dot dot--s${i + 1}"></span>${U.esc(model.teams[id].name)}
              <button type="button" class="chip__x" data-remove-team="${U.esc(id)}" aria-label="Remover ${U.esc(model.teams[id].name)}">${UI.icon('x')}</button></span>`).join('')}
          </div>
          <label class="field field--inline">
            <span class="field__label">${canAdd ? 'Adicionar clube' : `Máximo de ${MAX} clubes`}</span>
            <select data-add-team ${canAdd ? '' : 'disabled'}><option value="">Selecione…</option>${options}</select>
          </label>
        </div>

        ${!evo.rounds.length ? UI.state({ title: 'Sem rodadas disputadas', text: 'A evolução aparece após a primeira rodada.' }) : `
        <div class="grid grid--2">
          <div class="card">
            <h3 class="card-title">Posição na tabela por rodada</h3>
            <p class="card-sub">Faixas: G4 no topo, Z4 na base</p>
            <div class="chart chart--md"><canvas id="ch-evo-pos" role="img" aria-label="Evolução da posição na tabela por rodada"></canvas></div>
          </div>
          <div class="card">
            <h3 class="card-title">Pontuação acumulada</h3>
            <p class="card-sub">Pontos ao fim de cada rodada</p>
            <div class="chart chart--md"><canvas id="ch-evo-pts" role="img" aria-label="Evolução da pontuação por rodada"></canvas></div>
          </div>
        </div>
        <div class="grid grid--panels">${this.teams.map((id, i) => teamPanel(model, id, i)).join('')}</div>`}`;

      if (evo.rounds.length) this.charts(model);
    },

    charts(model) {
      const p = Charts.palette();
      const evo = model.evolution;
      const n = model.table.length;
      const labels = evo.rounds.map((r) => `R${r}`);
      const ds = (key) => this.teams.map((id, i) => ({
        label: model.teams[id].name,
        data: evo.byTeam[id][key],
        borderColor: p.series[i], backgroundColor: p.series[i],
        borderWidth: 2, pointRadius: 0, pointHoverRadius: 5,
        tension: key === 'pos' ? 0 : 0.2 // posição é discreta: sem suavização para não "inventar" valores intermediários
      }));
      const legend = { legend: { display: true, position: 'bottom' } };

      // Faixas G4 e Z4 desenhadas no fundo do gráfico de posição.
      const zones = {
        id: 'zones',
        beforeDatasetsDraw(chart) {
          const { ctx, chartArea: a, scales: { y } } = chart;
          const band = (from, to, color) => {
            const top = Math.max(a.top, Math.min(y.getPixelForValue(from - 0.5), y.getPixelForValue(to + 0.5)));
            const bottom = Math.min(a.bottom, Math.max(y.getPixelForValue(from - 0.5), y.getPixelForValue(to + 0.5)));
            ctx.save(); ctx.fillStyle = color; ctx.fillRect(a.left, top, a.right - a.left, bottom - top); ctx.restore();
          };
          band(1, 4, p.zoneG4);
          band(n - 3, n, p.zoneZ4);
        }
      };

      Charts.render('evo:pos', document.getElementById('ch-evo-pos'), {
        type: 'line',
        plugins: [zones],
        data: { labels, datasets: ds('pos') },
        options: Charts.options({
          plugins: Object.assign({}, legend, { tooltip: { itemSort: (x, y) => x.raw - y.raw, callbacks: { title: (it) => `Após a rodada ${evo.rounds[it[0].dataIndex]}`, label: (c) => ` ${c.dataset.label}: ${c.raw}º` } } }),
          scales: {
            y: {
              reverse: true, min: 1, max: n, beginAtZero: false,
              // Marcas nas fronteiras de zona: 1º, 4º (G4), 6º (G6), meio, 16º (antes do Z4) e último
              afterBuildTicks: (axis) => { axis.ticks = [...new Set([1, 4, 6, Math.round(n / 2), n - 4, n])].filter((v) => v >= 1 && v <= n).map((value) => ({ value })); },
              ticks: { callback: (v) => v + 'º' }
            }
          }
        })
      });

      Charts.render('evo:pts', document.getElementById('ch-evo-pts'), {
        type: 'line',
        data: { labels, datasets: ds('pts') },
        options: Charts.options({
          plugins: Object.assign({}, legend, { tooltip: { itemSort: (x, y) => y.raw - x.raw, callbacks: { title: (it) => `Após a rodada ${evo.rounds[it[0].dataIndex]}`, label: (c) => ` ${c.dataset.label}: ${c.raw} pts` } } })
        })
      });
    },

    bind(el) {
      el.addEventListener('change', (e) => {
        const s = e.target.closest('[data-add-team]');
        if (!s || !s.value) return;
        if (this.teams.length < MAX && !this.teams.includes(s.value)) this.teams.push(s.value);
        Prefs.set('desempenho.teams', this.teams);
        App.rerender('desempenho');
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-remove-team]');
        if (!b) return;
        this.teams = this.teams.filter((x) => x !== b.dataset.removeTeam);
        Prefs.set('desempenho.teams', this.teams);
        App.rerender('desempenho');
      });
    }
  };

  App.register('desempenho', View);
})(window);
