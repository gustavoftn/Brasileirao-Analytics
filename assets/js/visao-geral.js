/* ==========================================================================
   visao-geral.js — Aba 1: resumo da competição
   ========================================================================== */
(function (global) {
  'use strict';

  const View = {
    render(model, el) {
      const T = model.totals;
      const done = T.finished;
      const pctDone = T.matches ? (done / T.matches) * 100 : 0;
      const share = (n) => (done ? (n / done) * 100 : 0);
      const upcoming = model.upcoming.slice(0, 6);
      const recent = model.recent.slice(0, 6);
      const top = model.table.slice(0, 6);

      const kpi = (label, value, sub, icon, cls = '') => `<div class="kpi card ${cls}">
        <span class="kpi__label">${UI.icon(icon)}${label}</span>
        <span class="kpi__value">${value}</span>
        ${sub ? `<span class="kpi__sub">${sub}</span>` : ''}
      </div>`;

      el.innerHTML = `
        <section class="hero card">
          <div class="hero__main">
            ${model.logo ? `<img class="hero__logo" src="${U.esc(model.logo)}" alt="" width="64" height="64">` : ''}
            <div>
              <p class="eyebrow">Campeonato Brasileiro</p>
              <h1 class="hero__title">${U.esc(model.name)} <span>${model.year}</span></h1>
              <p class="hero__sub">
                ${model.hasPending ? `Rodada <strong>${model.currentRound}</strong> de ${model.totalRounds}` : `Temporada encerrada · ${model.totalRounds} rodadas`}
                ${model.live.length ? ` · <span class="status status--live"><span class="live-dot"></span>${U.plural(model.live.length, 'jogo ao vivo', 'jogos ao vivo')}</span>` : ''}
              </p>
            </div>
          </div>
          <div class="hero__progress">
            <div class="progress-label"><span>Partidas disputadas</span><strong>${done} / ${T.matches}</strong></div>
            <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${T.matches}" aria-valuenow="${done}" aria-label="Partidas disputadas"><span class="progress__bar ${U.w(pctDone)}"></span></div>
          </div>
        </section>

        <div class="grid grid--kpi">
          ${kpi('Jogos realizados', U.num(done), `de ${U.num(T.matches)} previstos`, 'calendar')}
          ${kpi('Gols marcados', U.num(T.goals), `${U.num(T.homeGoals)} mandantes · ${U.num(T.awayGoals)} visitantes`, 'ball')}
          ${kpi('Média de gols', U.num(T.avgPerMatch, 2), 'por partida', 'target')}
          ${kpi('Vitórias mandantes', U.num(T.homeWins), U.pct(share(T.homeWins)) + ' dos jogos', 'house', 'kpi--home')}
          ${kpi('Empates', U.num(T.draws), U.pct(share(T.draws)) + ' dos jogos', 'compare', 'kpi--draw')}
          ${kpi('Vitórias visitantes', U.num(T.awayWins), U.pct(share(T.awayWins)) + ' dos jogos', 'flag', 'kpi--away')}
        </div>

        ${done ? `<div class="card">
          <h3 class="card-title">Distribuição dos resultados</h3>
          <div class="split-bar" role="img" aria-label="Mandantes ${U.pct(share(T.homeWins))}, empates ${U.pct(share(T.draws))}, visitantes ${U.pct(share(T.awayWins))}">
            <span class="split-bar__seg split-bar__seg--home ${U.w(share(T.homeWins))}"></span>
            <span class="split-bar__seg split-bar__seg--draw ${U.w(share(T.draws))}"></span>
            <span class="split-bar__seg split-bar__seg--away"></span>
          </div>
          <div class="split-legend">
            <span><span class="legend__swatch swatch--home"></span>Mandante ${U.pct(share(T.homeWins))}</span>
            <span><span class="legend__swatch swatch--draw"></span>Empate ${U.pct(share(T.draws))}</span>
            <span><span class="legend__swatch swatch--away"></span>Visitante ${U.pct(share(T.awayWins))}</span>
          </div>
        </div>` : ''}

        ${model.live.length ? `<section>
          <h2 class="section-title"><span class="live-dot"></span>Ao vivo <span class="count">${model.live.length}</span></h2>
          <div class="grid grid--matches">${model.live.map((m) => MatchUI.card(m, model)).join('')}</div>
        </section>` : ''}

        <div class="grid grid--3 grid--overview">
          <div class="card">
            <div class="card-head"><h3 class="card-title">Próximas partidas</h3><button class="link-btn" type="button" data-goto="partidas">Ver todas ${UI.icon('right')}</button></div>
            ${upcoming.length ? `<ul class="mlist">${upcoming.map((m) => MatchUI.line(m, model)).join('')}</ul>` : UI.state({ title: 'Nenhuma partida agendada', text: model.hasPending ? 'A fonte ainda não divulgou datas.' : 'A temporada terminou.' })}
          </div>
          <div class="card">
            <div class="card-head"><h3 class="card-title">Últimos resultados</h3><button class="link-btn" type="button" data-goto="partidas">Ver todos ${UI.icon('right')}</button></div>
            ${recent.length ? `<ul class="mlist">${recent.map((m) => MatchUI.line(m, model)).join('')}</ul>` : UI.state({ title: 'Nenhum jogo encerrado ainda' })}
          </div>
          <div class="card">
            <div class="card-head"><h3 class="card-title">Topo da tabela</h3><button class="link-btn" type="button" data-goto="classificacao">Completa ${UI.icon('right')}</button></div>
            <ol class="toplist">${top.map((r) => `<li class="toplist__item ${Classificacao.zoneOf(r.pos, model.table.length)}" data-goto-team="${U.esc(r.id)}" tabindex="0">
              <span class="toplist__pos">${r.pos}</span>${UI.logo(r.team, 'logo--xs')}
              <span class="toplist__name">${U.esc(r.team.name)}</span>
              <span class="toplist__j">${r.j} J</span>
              <strong class="toplist__pts">${r.pts}</strong>
            </li>`).join('')}</ol>
          </div>
        </div>

        ${model.lastPlayedRound > 1 ? `<div class="card">
          <h3 class="card-title">Corrida pelo título</h3>
          <p class="card-sub">Pontos acumulados por rodada dos três primeiros colocados</p>
          <div class="chart chart--md"><canvas id="ch-title-race" role="img" aria-label="Pontos acumulados por rodada dos três primeiros colocados"></canvas></div>
        </div>` : ''}`;

      if (model.lastPlayedRound > 1) this.chart(model);
    },

    chart(model) {
      const p = Charts.palette();
      const evo = model.evolution;
      const ids = model.table.slice(0, 3).map((r) => r.id);
      Charts.render('overview:race', document.getElementById('ch-title-race'), {
        type: 'line',
        data: {
          labels: evo.rounds.map((r) => `R${r}`),
          datasets: ids.map((id, i) => ({
            label: model.teams[id].name, data: evo.byTeam[id].pts,
            borderColor: p.series[i], backgroundColor: p.series[i], borderWidth: 2, pointRadius: 0, pointHoverRadius: 5, tension: 0.2
          }))
        },
        options: Charts.options({
          plugins: {
            legend: { display: true, position: 'bottom' },
            tooltip: { itemSort: (a, b) => b.raw - a.raw, callbacks: { title: (it) => `Após a rodada ${evo.rounds[it[0].dataIndex]}`, label: (c) => ` ${c.dataset.label}: ${c.raw} pts` } }
          }
        })
      });
    }
  };

  App.register('visao-geral', View);
})(window);
