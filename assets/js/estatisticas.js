/* ==========================================================================
   estatisticas.js — Aba 4: estatísticas da competição e dos clubes
   ========================================================================== */
(function (global) {
  'use strict';

  /** Líder de um critério; informa empates. */
  function leader(rows, value, { asc = false, min = 1 } = {}) {
    const eligible = rows.filter((r) => r.j >= min);
    if (!eligible.length) return null;
    const sorted = eligible.slice().sort((a, b) => (asc ? value(a) - value(b) : value(b) - value(a)) || a.pos - b.pos);
    const best = value(sorted[0]);
    return { row: sorted[0], value: best, tied: sorted.filter((r) => value(r) === best).length - 1 };
  }

  function highlight(icon, title, l, fmt, note, model) {
    if (!l) return `<div class="hl card"><span class="hl__title">${UI.icon(icon)}${title}</span>${UI.unavailable()}</div>`;
    const t = model.teams[l.row.id] || l.row.team;
    return `<button type="button" class="hl card card--interactive" data-goto-team="${U.esc(t.id)}" title="Ver desempenho de ${U.esc(t.name)}">
      <span class="hl__title">${UI.icon(icon)}${title}</span>
      <span class="hl__team">${UI.logo(t, 'logo--md')}<span><strong>${U.esc(t.name)}</strong>${l.tied ? `<small>+${l.tied} empatado${l.tied > 1 ? 's' : ''}</small>` : ''}</span></span>
      <span class="hl__value">${fmt(l.value)}</span>
      <span class="hl__note">${note}</span>
    </button>`;
  }

  function ranking(title, rows, value, fmt, { asc = false, limit = 10, hint = '' } = {}) {
    const sorted = rows.filter((r) => r.j > 0).sort((a, b) => (asc ? value(a) - value(b) : value(b) - value(a)) || a.pos - b.pos).slice(0, limit);
    if (!sorted.length) return `<div class="card"><h3 class="card-title">${title}</h3>${UI.state({ title: 'Sem dados' })}</div>`;
    const max = Math.max(...sorted.map(value), 1);
    const min = Math.min(...sorted.map(value));
    return `<div class="card">
      <h3 class="card-title">${title}</h3>${hint ? `<p class="card-sub">${hint}</p>` : ''}
      <ol class="ranking">${sorted.map((r, i) => {
        // Para "menos é melhor", a barra mostra a vantagem relativa (menor valor = barra maior).
        const p = asc ? (max === min ? 100 : 30 + ((max - value(r)) / (max - min)) * 70) : (value(r) / max) * 100;
        return `<li class="ranking__item" data-goto-team="${U.esc(r.id)}" tabindex="0">
          <span class="ranking__pos">${i + 1}</span>
          ${UI.logo(r.team, 'logo--xs')}
          <span class="ranking__name">${U.esc(r.team.name)}</span>
          <span class="ranking__bar"><span class="bar ${U.w(p)}"></span></span>
          <span class="ranking__val">${fmt(value(r))}</span>
        </li>`;
      }).join('')}</ol>
    </div>`;
  }

  const View = {
    render(model, el) {
      const T = model.totals;
      if (!T.finished) {
        el.innerHTML = UI.viewHead('Estatísticas', '') + UI.state({ title: 'Sem jogos disputados', text: 'As estatísticas aparecem após a primeira partida encerrada.' });
        return;
      }
      const rows = model.table;
      const homeRows = model.tableHome, awayRows = model.tableAway;
      const kpi = (label, value, sub, icon) => `<div class="kpi card"><span class="kpi__label">${UI.icon(icon)}${label}</span><span class="kpi__value">${value}</span>${sub ? `<span class="kpi__sub">${sub}</span>` : ''}</div>`;

      el.innerHTML = `${UI.viewHead('Estatísticas', `Brasileirão Série A ${model.year} · ${U.plural(T.finished, 'jogo', 'jogos')} considerados`)}
        <h2 class="section-title">Competição</h2>
        <div class="grid grid--kpi">
          ${kpi('Total de gols', U.num(T.goals), `${U.num(T.homeGoals)} de mandantes · ${U.num(T.awayGoals)} de visitantes`, 'ball')}
          ${kpi('Média por partida', U.num(T.avgPerMatch, 2), 'gols por jogo', 'target')}
          ${kpi('Média por rodada', U.num(T.avgPerRound, 1), `em ${U.plural(T.byRound.length, 'rodada', 'rodadas')} com jogos`, 'calendar')}
          ${kpi('Cartões amarelos', U.num(T.yellows), `${U.num(T.yellows / T.finished, 2)} por jogo`, 'card')}
          ${kpi('Cartões vermelhos', U.num(T.reds), `${U.num(T.reds / T.finished, 2)} por jogo`, 'card')}
          ${kpi('Pênaltis convertidos', U.num(T.penalties), 'cobranças perdidas não são informadas pela fonte', 'target')}
        </div>

        <div class="grid grid--2">
          <div class="card">
            <h3 class="card-title">Gols por rodada</h3>
            <p class="card-sub">Soma de gols das partidas encerradas em cada rodada</p>
            <div class="chart chart--md"><canvas id="ch-goals-round" aria-label="Gráfico de barras: gols por rodada" role="img"></canvas></div>
          </div>
          <div class="card">
            <h3 class="card-title">Média de gols por partida</h3>
            <p class="card-sub">Média de cada rodada e média acumulada do campeonato</p>
            <div class="chart chart--md"><canvas id="ch-avg-round" aria-label="Gráfico de linhas: média de gols por partida em cada rodada" role="img"></canvas></div>
          </div>
        </div>

        <h2 class="section-title">Destaques dos clubes</h2>
        <div class="grid grid--hl">
          ${highlight('ball', 'Melhor ataque', leader(rows, (r) => r.gp), (v) => `${v} gols`, 'mais gols marcados', model)}
          ${highlight('shield', 'Melhor defesa', leader(rows, (r) => r.gc, { asc: true }), (v) => `${v} gols`, 'menos gols sofridos', model)}
          ${highlight('trophy', 'Mais vitórias', leader(rows, (r) => r.v), (v) => `${v} vitórias`, 'no campeonato', model)}
          ${highlight('alert', 'Mais derrotas', leader(rows, (r) => r.d), (v) => `${v} derrotas`, 'no campeonato', model)}
          ${highlight('target', 'Melhor aproveitamento', leader(rows, (r) => r.pct), (v) => U.pct(v), 'dos pontos disputados', model)}
          ${highlight('house', 'Melhor mandante', leader(homeRows, (r) => r.pct), (v) => U.pct(v), 'aproveitamento em casa', model)}
          ${highlight('flag', 'Melhor visitante', leader(awayRows, (r) => r.pct), (v) => U.pct(v), 'aproveitamento fora', model)}
        </div>

        <h2 class="section-title">Rankings</h2>
        <div class="grid grid--3">
          ${ranking('Gols marcados', rows, (r) => r.gp, (v) => v)}
          ${ranking('Menos gols sofridos', rows, (r) => r.gc, (v) => v, { asc: true })}
          ${ranking('Média de gols marcados', rows, (r) => (r.j ? r.gp / r.j : 0), (v) => U.num(v, 2), { hint: 'gols por jogo' })}
          ${ranking('Aproveitamento como mandante', homeRows, (r) => r.pct, (v) => U.pct(v))}
          ${ranking('Aproveitamento como visitante', awayRows, (r) => r.pct, (v) => U.pct(v))}
          ${ranking('Cartões amarelos', rows, (r) => r.y, (v) => v, { hint: 'clubes com mais advertências' })}
        </div>`;

      this.charts(model);
    },

    charts(model) {
      const p = Charts.palette();
      const br = model.totals.byRound;
      const labels = br.map((r) => `R${r.round}`);

      Charts.render('stats:goals', document.getElementById('ch-goals-round'), {
        type: 'bar',
        data: { labels, datasets: [{ label: 'Gols', data: br.map((r) => r.goals), backgroundColor: p.accent, hoverBackgroundColor: p.text1, borderRadius: 4, borderSkipped: 'start', maxBarThickness: 18 }] },
        options: Charts.options({
          plugins: { tooltip: { callbacks: { title: (it) => `Rodada ${br[it[0].dataIndex].round}`, label: (c) => ` ${c.raw} gols em ${br[c.dataIndex].games} jogos` } } },
          scales: { y: { ticks: { precision: 0 } } }
        })
      });

      let acc = 0, games = 0;
      const cumulative = br.map((r) => { acc += r.goals; games += r.games; return games ? +(acc / games).toFixed(2) : 0; });
      Charts.render('stats:avg', document.getElementById('ch-avg-round'), {
        type: 'line',
        data: {
          labels,
          datasets: [
            { label: 'Média da rodada', data: br.map((r) => +r.avg.toFixed(2)), borderColor: p.series[0], backgroundColor: p.series[0], borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.25 },
            { label: 'Média acumulada', data: cumulative, borderColor: p.series[1], backgroundColor: p.series[1], borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.25, borderDash: [5, 4] }
          ]
        },
        options: Charts.options({
          plugins: { legend: { display: true, position: 'bottom' }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${U.num(c.raw, 2)}` } } },
          scales: { y: { beginAtZero: true, ticks: { callback: (v) => U.num(v, 1) } } }
        })
      });
    }
  };

  App.register('estatisticas', View);
})(window);
