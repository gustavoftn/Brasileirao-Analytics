/* ==========================================================================
   classificacao.js — Aba 2: tabela de classificação
   ========================================================================== */
(function (global) {
  'use strict';

  const ZONES = [
    { cls: 'zone-g4', label: 'G4', test: (p) => p <= 4 },
    { cls: 'zone-g6', label: 'G5 e G6', test: (p) => p === 5 || p === 6 },
    { cls: 'zone-z4', label: 'Z4 · rebaixamento', test: (p, n) => p > n - 4 }
  ];
  const SIDES = [
    { id: 'all', label: 'Geral' },
    { id: 'home', label: 'Mandante' },
    { id: 'away', label: 'Visitante' }
  ];

  function zoneOf(pos, n) { const z = ZONES.find((zz) => zz.test(pos, n)); return z ? z.cls : ''; }

  function row(r, model, side) {
    const n = model.table.length;
    const zone = side === 'all' ? zoneOf(r.pos, n) : '';
    const ded = r.ded ? ` <span class="badge badge--warn" title="Punição de ${r.ded} ponto(s) informada pela fonte">-${r.ded}</span>` : '';
    return `<tr class="${zone}" data-goto-team="${U.esc(r.id)}" tabindex="0" title="Ver desempenho de ${U.esc(r.team.name)}">
      <td class="col-pos"><span class="pos">${r.pos}</span></td>
      <td class="col-team">
        <span class="team-cell">${UI.logo(r.team, 'logo--sm')}<span class="team-cell__name">${U.esc(r.team.name)}</span><span class="team-cell__abbr">${U.esc(r.team.abbr)}</span></span>
      </td>
      <td class="col-pts"><strong>${r.pts}</strong>${ded}</td>
      <td>${r.j}</td><td>${r.v}</td><td>${r.e}</td><td>${r.d}</td>
      <td class="hide-sm">${r.gp}</td><td class="hide-sm">${r.gc}</td>
      <td class="${r.sg > 0 ? 'pos-val' : r.sg < 0 ? 'neg-val' : ''}">${U.signed(r.sg)}</td>
      <td>${U.num(r.pct, 1)}</td>
      <td class="col-form">${UI.form(r.results, model)}</td>
    </tr>`;
  }

  const View = {
    side: Prefs.get('classificacao.side', 'all'),

    render(model, el) {
      const table = this.side === 'home' ? model.tableHome : this.side === 'away' ? model.tableAway : model.table;
      const anyPlayed = table.some((r) => r.j > 0);
      const seg = `<div class="segmented" role="group" aria-label="Recorte da tabela">
        ${SIDES.map((s) => `<button type="button" class="segmented__btn ${s.id === this.side ? 'is-active' : ''}" data-side="${s.id}" aria-pressed="${s.id === this.side}">${s.label}</button>`).join('')}
      </div>`;
      const sub = `Rodada ${model.currentRound} de ${model.totalRounds} · ${U.plural(model.totals.finished, 'jogo disputado', 'jogos disputados')}`;

      el.innerHTML = `${UI.viewHead('Classificação', sub, seg)}
        <div class="card card--flush">
          ${anyPlayed ? `<div class="table-scroll">
            <table class="standings">
              <caption class="sr-only">Classificação ${this.side === 'all' ? 'geral' : this.side === 'home' ? 'como mandante' : 'como visitante'}</caption>
              <thead><tr>
                <th class="col-pos" scope="col" title="Posição">#</th>
                <th class="col-team" scope="col">Clube</th>
                <th scope="col" title="Pontos">P</th>
                <th scope="col" title="Jogos">J</th>
                <th scope="col" title="Vitórias">V</th>
                <th scope="col" title="Empates">E</th>
                <th scope="col" title="Derrotas">D</th>
                <th class="hide-sm" scope="col" title="Gols pró">GP</th>
                <th class="hide-sm" scope="col" title="Gols contra">GC</th>
                <th scope="col" title="Saldo de gols">SG</th>
                <th scope="col" title="Aproveitamento (%)">%</th>
                <th class="col-form" scope="col">Últimos 5</th>
              </tr></thead>
              <tbody>${table.map((r) => row(r, model, this.side)).join('')}</tbody>
            </table>
          </div>` : UI.state({ title: 'Nenhum jogo disputado ainda', text: 'A tabela aparece assim que a primeira rodada terminar.' })}
          ${this.side === 'all' ? `<div class="legend">
            ${ZONES.map((z) => `<span class="legend__item"><span class="legend__swatch ${z.cls}"></span>${z.label}</span>`).join('')}
          </div>` : `<p class="legend legend--note">${UI.icon('info')} Recorte considera apenas os jogos ${this.side === 'home' ? 'como mandante' : 'como visitante'}; zonas não se aplicam.</p>`}
        </div>
        <details class="card criteria">
          <summary>${UI.icon('info')} Critérios de desempate aplicados</summary>
          <ol>
            <li>Pontos</li><li>Número de vitórias</li><li>Saldo de gols</li><li>Gols marcados</li>
            <li>Confronto direto (apenas entre dois clubes empatados)</li>
            <li>Menor número de cartões vermelhos</li><li>Menor número de cartões amarelos</li>
            <li>Sorteio — aqui substituído por ordem alfabética, por não haver dado de sorteio</li>
          </ol>
          <p class="muted">A classificação é recalculada a cada atualização a partir dos resultados da fonte (${U.esc(model.source)}).
          ${Object.keys(model.deductions).length ? 'Punições de pontos informadas pela fonte já estão aplicadas.' : 'Não há punições de pontos informadas pela fonte.'}</p>
        </details>`;
    },

    bind(el) {
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-side]');
        if (!b) return;
        this.side = b.dataset.side;
        Prefs.set('classificacao.side', this.side);
        App.rerender('classificacao');
      });
    }
  };

  global.Classificacao = { zoneOf };
  App.register('classificacao', View);
})(window);
