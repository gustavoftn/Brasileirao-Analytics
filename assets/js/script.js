/* ==========================================================================
   script.js — controlador da aplicação
   Navegação entre abas, carregamento/atualização dos dados, estados de
   carregamento e erro, temporada, tema e eventos globais.
   ========================================================================== */
(function (global) {
  'use strict';

  const TABS = ['visao-geral', 'classificacao', 'partidas', 'estatisticas', 'comparador', 'desempenho'];
  const $ = (s) => document.querySelector(s);

  const App = Object.assign(global.App, {
    model: null,
    meta: null,
    error: null,
    season: null,
    tab: null,
    dirty: new Set(TABS),
    reqId: 0,
    timer: null,
    pendingRefresh: false,

    /* ---------- Inicialização ---------- */
    init() {
      const today = $('#today-chip');
      if (today) today.textContent = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
      this.initSeason();
      this.initTheme();
      Object.entries(this.views).forEach(([name, v]) => { if (v.bind) v.bind(this.section(name)); });

      document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => this.setTab(b.dataset.tab)));
      $('.tabs__inner').addEventListener('keydown', (e) => this.tabKeys(e));
      window.addEventListener('hashchange', () => { const t = location.hash.slice(1); if (TABS.includes(t) && t !== this.tab) this.setTab(t, { fromHash: true }); });
      $('#refresh-btn').addEventListener('click', () => this.load({ force: true, manual: true }));
      document.addEventListener('visibilitychange', () => { if (!document.hidden && this.pendingRefresh) this.load({ background: true, force: true }); });
      window.addEventListener('online', () => this.load({ background: true, force: true }));
      this.bindGlobal();

      const fromHash = location.hash.slice(1);
      this.setTab(TABS.includes(fromHash) ? fromHash : Prefs.get('tab', 'visao-geral'), { initial: true });
      this.load();
    },

    initSeason() {
      const seasons = API.seasons();
      const saved = Number(Prefs.get('season', seasons[0]));
      this.season = seasons.includes(saved) ? saved : seasons[0];
      const sel = $('#season-select');
      sel.innerHTML = seasons.map((y) => `<option value="${y}" ${y === this.season ? 'selected' : ''}>${y}</option>`).join('');
      sel.addEventListener('change', () => this.changeSeason(Number(sel.value)));
    },

    changeSeason(year) {
      if (year === this.season) return;
      this.season = year;
      Prefs.set('season', year);
      $('#season-select').value = String(year);
      this.model = null;
      this.error = null;
      Modal.close();
      this.load();
    },

    initTheme() {
      $('#theme-btn').addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        Prefs.set('theme', next);
        this.dirty = new Set(TABS); // gráficos relêem as cores do tema
        this.renderActive();
      });
    },

    bindGlobal() {
      const activate = (el) => {
        const m = el.closest('[data-match-id]');
        if (m) { MatchUI.openModal(m.dataset.matchId); return true; }
        const t = el.closest('[data-goto-team]');
        if (t) { this.goTo('desempenho', t.dataset.gotoTeam); return true; }
        const g = el.closest('[data-goto]');
        if (g) { this.setTab(g.dataset.goto); window.scrollTo({ top: 0, behavior: 'smooth' }); return true; }
        const s = el.closest('[data-season]');
        if (s) { this.changeSeason(Number(s.dataset.season)); return true; }
        if (el.closest('[data-reload]')) { this.load({ force: true, manual: true }); return true; }
        return false;
      };
      document.addEventListener('click', (e) => { if (!e.target.closest('.modal__dialog select')) activate(e.target); });
      document.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-match-id], [data-goto-team]')) {
          e.preventDefault();
          activate(e.target);
        }
      });
    },

    /* ---------- Abas ---------- */
    section(name) { return document.getElementById('view-' + name); },

    setTab(tab, { initial = false, fromHash = false } = {}) {
      if (!TABS.includes(tab)) tab = 'visao-geral';
      this.tab = tab;
      Prefs.set('tab', tab);
      document.querySelectorAll('.tab').forEach((b) => {
        const on = b.dataset.tab === tab;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
        if (on && !initial) b.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
      });
      TABS.forEach((t) => { this.section(t).hidden = t !== tab; });
      const label = document.querySelector(`.tab[data-tab="${tab}"] span`);
      if (label) $('#page-title').textContent = label.textContent;
      if (!fromHash && location.hash.slice(1) !== tab) history.replaceState(null, '', '#' + tab);
      this.renderActive();
    },

    tabKeys(e) {
      const i = TABS.indexOf(this.tab);
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % TABS.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + TABS.length) % TABS.length;
      else if (e.key === 'Home') n = 0;
      else if (e.key === 'End') n = TABS.length - 1;
      if (n === null) return;
      e.preventDefault();
      this.setTab(TABS[n]);
      document.querySelector(`.tab[data-tab="${TABS[n]}"]`).focus();
    },

    goTo(tab, teamId) {
      const v = this.views[tab];
      if (v && v.focusTeam && teamId) v.focusTeam(teamId);
      this.dirty.add(tab);
      this.setTab(tab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },

    /** Re-renderiza uma aba (ex.: após mudar um filtro). */
    rerender(tab) { this.dirty.add(tab); if (tab === this.tab) this.renderActive(); },

    renderActive() {
      const tab = this.tab;
      const el = this.section(tab);
      if (!el) return;
      if (!this.model) {
        el.innerHTML = this.error ? this.errorState(this.error) : UI.skeleton();
        return;
      }
      if (!this.dirty.has(tab)) return;
      try {
        this.views[tab].render(this.model, el);
        this.dirty.delete(tab);
      } catch (err) {
        console.error(`[${tab}]`, err);
        el.innerHTML = UI.state({ type: 'error', title: 'Erro ao exibir esta seção', text: 'Os dados chegaram, mas algo falhou ao montar a tela. Tente recarregar.', action: '<button class="btn" type="button" data-reload>Recarregar dados</button>' });
      }
    },

    errorState(err) {
      if (err.kind === 'empty') {
        const prev = this.season - 1;
        const action = API.seasons().includes(prev) ? `<button class="btn" type="button" data-season="${prev}">Ver temporada ${prev}</button>` : '';
        return UI.state({ title: `Temporada ${this.season} sem partidas`, text: err.message, action });
      }
      return UI.state({
        type: 'error',
        title: 'Não foi possível carregar os dados',
        text: `${err.message} Uma nova tentativa automática ocorrerá em 1 minuto.`,
        action: '<button class="btn" type="button" data-reload>Tentar novamente</button>'
      });
    },

    /* ---------- Dados ---------- */
    async load({ force = false, background = false, manual = false } = {}) {
      const id = ++this.reqId;
      const year = this.season;
      const btn = $('#refresh-btn');
      clearTimeout(this.timer);
      this.pendingRefresh = false;
      btn.classList.add('is-spinning');
      btn.disabled = true;
      if (!background) this.setSync('loading');
      if (!this.model) this.renderActive();

      try {
        const res = await API.getSeason(year, { force });
        if (id !== this.reqId) return;
        this.meta = res;
        this.error = null;
        this.model = Model.build(res.data);
        this.dirty = new Set(TABS);
        this.renderActive();
        this.setSync(res.stale ? 'stale' : 'ok');
        this.banner(res.stale ? res.error : null);
        if (manual) Toast.show(res.stale ? 'Sem conexão: exibindo dados salvos.' : 'Dados atualizados.', res.stale ? 'warn' : 'success');
      } catch (err) {
        if (id !== this.reqId) return;
        console.warn('[dados]', err);
        this.error = err;
        this.setSync('error');
        if (this.model && this.model.year === year) {
          this.banner(err);
        } else {
          this.model = null;
          this.banner(null);
          this.renderActive();
        }
        if (manual) Toast.show(err.message, 'error');
      } finally {
        if (id === this.reqId) {
          btn.classList.remove('is-spinning');
          btn.disabled = false;
          this.schedule();
        }
      }
    },

    /** Atualização automática: 1 min com jogo ao vivo, 5 min com jogos pendentes, 1 min após erro. */
    schedule() {
      clearTimeout(this.timer);
      let delay = null;
      if (this.error && this.error.kind !== 'empty') delay = 60 * 1000;
      else if (this.model && this.model.live.length) delay = 60 * 1000;
      else if (this.model && this.model.hasPending) delay = 5 * 60 * 1000;
      if (!delay) return;
      this.timer = setTimeout(() => {
        if (document.hidden) { this.pendingRefresh = true; return; }
        this.load({ background: true, force: true });
      }, delay);
    },

    setSync(state) {
      const box = $('#sync-status');
      const text = box.querySelector('.sync__text');
      box.className = 'sync sync--' + state;
      const at = this.meta ? new Date(this.meta.savedAt) : null;
      const when = at ? `${U.dayKey(at) === U.dayKey(new Date()) ? '' : U.dayMonth(at) + ' '}${U.time(at)}` : '';
      const labels = {
        loading: 'Atualizando…',
        ok: `Atualizado ${when}`,
        stale: `Dados salvos de ${when}`,
        error: this.model ? `Falha · dados de ${when}` : 'Falha na conexão'
      };
      text.textContent = labels[state];
      box.title = at ? `Última atualização: ${U.longDate(at)}, ${U.time(at)} · Fonte: ${API.sourceName}${this.meta.fromCache ? ' (cache local)' : ''}` : '';
    },

    banner(err) {
      const b = $('#banner');
      if (!err) { b.hidden = true; b.innerHTML = ''; return; }
      const at = this.meta ? `${U.dayMonth(new Date(this.meta.savedAt))} às ${U.time(new Date(this.meta.savedAt))}` : '';
      b.innerHTML = `<div class="banner__inner">${UI.icon('alert')}<span>Não foi possível atualizar: ${U.esc(err.message)} Exibindo os dados salvos${at ? ` em ${at}` : ''}.</span>
        <button class="btn btn--sm" type="button" data-reload>Tentar novamente</button>
        <button class="icon-btn icon-btn--sm" type="button" data-dismiss-banner aria-label="Dispensar aviso">${UI.icon('x')}</button></div>`;
      b.hidden = false;
      b.querySelector('[data-dismiss-banner]').addEventListener('click', () => { b.hidden = true; });
    }
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.init());
  else App.init();
})(window);
