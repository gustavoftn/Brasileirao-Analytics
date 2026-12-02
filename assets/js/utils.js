/* ==========================================================================
   utils.js — utilidades compartilhadas
   Formatação (pt-BR / horário de Brasília), preferências (localStorage),
   fragmentos de interface, gráficos (Chart.js), modal e notificações.
   Nenhuma função aqui aplica estilos inline: a aparência vem só de classes CSS.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ---------- Formatação ---------- */
  const TZ = 'America/Sao_Paulo';
  const dtf = (opts) => new Intl.DateTimeFormat('pt-BR', Object.assign({ timeZone: TZ }, opts));
  const F = {
    date: dtf({ day: '2-digit', month: '2-digit', year: 'numeric' }),
    dayMonth: dtf({ day: '2-digit', month: '2-digit' }),
    weekday: dtf({ weekday: 'short' }),
    long: dtf({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    dayHeading: dtf({ weekday: 'long', day: 'numeric', month: 'long' }),
    time: dtf({ hour: '2-digit', minute: '2-digit' }),
    key: new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
  };
  const NF = {};
  const nf = (d) => NF[d] || (NF[d] = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  const U = {
    esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ESC[c]); },
    cap(s) { s = String(s || ''); return s.charAt(0).toUpperCase() + s.slice(1); },
    date(iso) { return F.date.format(new Date(iso)); },
    dayMonth(iso) { return F.dayMonth.format(new Date(iso)); },
    weekday(iso) { return F.weekday.format(new Date(iso)).replace('.', ''); },
    longDate(iso) { return U.cap(F.long.format(new Date(iso))); },
    dayHeading(iso) { return U.cap(F.dayHeading.format(new Date(iso))); },
    time(iso) { return F.time.format(new Date(iso)); },
    dayKey(iso) { return F.key.format(new Date(iso)); },
    num(n, d = 0) { return n == null || Number.isNaN(n) ? '—' : nf(d).format(n); },
    pct(n, d = 1) { return n == null || Number.isNaN(n) ? '—' : nf(d).format(n) + '%'; },
    signed(n) { return n > 0 ? '+' + n : String(n); },
    /** Arredonda uma fração (0–100) para a classe de largura .w-0 … .w-100 (passo 5). */
    w(p) { const v = Math.max(0, Math.min(100, Number(p) || 0)); return 'w-' + Math.round(v / 5) * 5; },
    debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; },
    plural(n, one, many) { return `${U.num(n)} ${n === 1 ? one : many}`; }
  };

  /* ---------- Preferências do usuário ---------- */
  const Prefs = (() => {
    const KEY = 'brd:prefs:v1';
    let data = {};
    try { data = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { data = {}; }
    return {
      get(k, def) { return Object.prototype.hasOwnProperty.call(data, k) ? data[k] : def; },
      set(k, v) {
        data[k] = v;
        try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* armazenamento indisponível */ }
      }
    };
  })();

  /* ---------- Fragmentos de interface ---------- */
  const UI = {
    icon(name, cls = '') { return `<svg class="icon ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`; },

    logo(team, cls = '') {
      if (!team) return `<span class="logo logo--empty ${cls}" aria-hidden="true">?</span>`;
      if (!team.logo) return `<span class="logo logo--empty ${cls}" aria-hidden="true">${U.esc((team.abbr || team.name || '?').slice(0, 3))}</span>`;
      return `<img class="logo ${cls}" src="${U.esc(team.logo)}" alt="" loading="lazy" width="32" height="32" data-abbr="${U.esc(team.abbr || '')}">`;
    },

    /** Chip de resultado (V/E/D) com descrição acessível. */
    formChip(r, model) {
      if (!r) return '<span class="form form--none" title="Sem jogo">–</span>';
      const m = r.match;
      const meHome = r.where === 'home';
      const opp = model ? model.teams[meHome ? m.away.id : m.home.id] : null;
      const score = meHome ? `${m.home.score}×${m.away.score}` : `${m.away.score}×${m.home.score}`;
      const label = { V: 'Vitória', E: 'Empate', D: 'Derrota' }[r.res];
      const title = `${label} ${score} ${meHome ? 'vs' : 'em'} ${opp ? opp.name : ''} · R${m.round} · ${U.dayMonth(m.date)}`;
      return `<span class="form form--${r.res}" title="${U.esc(title)}" aria-label="${U.esc(title)}">${r.res}</span>`;
    },

    form(results, model, size = 5) {
      const last = results.slice(-size);
      const pad = Array.from({ length: Math.max(0, size - last.length) }, () => null);
      return `<span class="form-list">${pad.concat(last).map((r) => UI.formChip(r, model)).join('')}</span>`;
    },

    /** Estados de carregamento / vazio / erro. */
    state({ type = 'empty', title = '', text = '', action = '' } = {}) {
      const icon = type === 'error' ? 'alert' : type === 'loading' ? '' : 'info';
      return `<div class="state state--${type}" ${type === 'loading' ? 'aria-busy="true"' : ''}>
        ${type === 'loading' ? '<span class="spinner" aria-hidden="true"></span>' : UI.icon(icon, 'state__icon')}
        ${title ? `<p class="state__title">${U.esc(title)}</p>` : ''}
        ${text ? `<p class="state__text">${U.esc(text)}</p>` : ''}
        ${action || ''}
      </div>`;
    },

    skeleton(cards = 6) {
      const tiles = Array.from({ length: cards }, () => '<div class="skeleton skeleton--tile"></div>').join('');
      return `<div class="skeleton-wrap" aria-busy="true" aria-label="Carregando">
        <div class="skeleton skeleton--title"></div>
        <div class="grid grid--kpi">${tiles}</div>
        <div class="grid grid--2"><div class="skeleton skeleton--block"></div><div class="skeleton skeleton--block"></div></div>
      </div>`;
    },

    unavailable(text = 'Dado indisponível na fonte') { return `<span class="na" title="${U.esc(text)}">Indisponível</span>`; },

    teamOptions(model, selected, { placeholder } = {}) {
      const opts = model.teamList.map((t) => `<option value="${U.esc(t.id)}" ${t.id === selected ? 'selected' : ''}>${U.esc(t.name)}</option>`).join('');
      return (placeholder ? `<option value="">${U.esc(placeholder)}</option>` : '') + opts;
    },

    viewHead(title, subtitle, extra = '') {
      return `<div class="view-head">
        <div><h1 class="view-title">${U.esc(title)}</h1>${subtitle ? `<p class="view-sub">${subtitle}</p>` : ''}</div>
        ${extra ? `<div class="view-head__extra">${extra}</div>` : ''}
      </div>`;
    }
  };

  // Escudo que falha ao carregar vira um selo com a sigla (sem estilo inline).
  document.addEventListener('error', (e) => {
    const t = e.target;
    if (t && t.tagName === 'IMG' && t.classList.contains('logo')) {
      const span = document.createElement('span');
      span.className = t.className + ' logo--empty';
      span.textContent = (t.dataset.abbr || '?').slice(0, 3);
      span.setAttribute('aria-hidden', 'true');
      t.replaceWith(span);
    }
  }, true);

  /* ---------- Notificações ---------- */
  const Toast = {
    show(msg, type = 'info') {
      const box = document.getElementById('toasts');
      if (!box) return;
      const el = document.createElement('div');
      el.className = `toast toast--${type}`;
      el.textContent = msg;
      box.appendChild(el);
      setTimeout(() => { el.classList.add('is-leaving'); setTimeout(() => el.remove(), 300); }, 3800);
    }
  };

  /* ---------- Modal ---------- */
  const Modal = {
    token: 0,
    lastFocus: null,
    get root() { return document.getElementById('modal'); },
    get content() { return document.getElementById('modal-content'); },
    isOpen() { return !this.root.hidden; },
    open(html, label = 'Detalhes') {
      this.token++;
      if (!this.isOpen()) this.lastFocus = document.activeElement;
      Charts.destroyPrefix('modal:');
      this.content.innerHTML = html;
      this.root.querySelector('[role="dialog"]').setAttribute('aria-label', label);
      this.root.hidden = false;
      document.body.classList.add('no-scroll');
      requestAnimationFrame(() => this.root.classList.add('is-open'));
      this.root.querySelector('.modal__close').focus();
      return this.token;
    },
    isCurrent(token) { return token === this.token && this.isOpen(); },
    fill(selector, html) { const el = this.content.querySelector(selector); if (el) el.innerHTML = html; },
    close() {
      if (!this.isOpen()) return;
      this.token++;
      this.root.classList.remove('is-open');
      document.body.classList.remove('no-scroll');
      Charts.destroyPrefix('modal:');
      setTimeout(() => { if (!this.root.classList.contains('is-open')) { this.root.hidden = true; this.content.innerHTML = ''; } }, 200);
      if (this.lastFocus && this.lastFocus.focus) this.lastFocus.focus();
    }
  };

  document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) Modal.close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && Modal.isOpen()) Modal.close();
    // Mantém o foco dentro do modal
    if (e.key === 'Tab' && Modal.isOpen()) {
      const f = Modal.root.querySelectorAll('button, [href], select, input, [tabindex]:not([tabindex="-1"])');
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ---------- Gráficos ---------- */
  function isObj(v) { return v && typeof v === 'object' && !Array.isArray(v); }
  function merge(target, src) {
    Object.keys(src || {}).forEach((k) => {
      if (isObj(src[k])) { target[k] = merge(isObj(target[k]) ? target[k] : {}, src[k]); }
      else target[k] = src[k];
    });
    return target;
  }

  const Charts = {
    instances: new Map(),
    available() { return typeof global.Chart === 'function'; },

    /** Cores lidas das variáveis CSS do tema ativo. */
    palette() {
      const s = getComputedStyle(document.documentElement);
      const v = (n) => s.getPropertyValue(n).trim();
      return {
        text: v('--text-2'), text1: v('--text-1'), grid: v('--chart-grid'), surface: v('--surface-2'),
        border: v('--border'), accent: v('--accent'), accentSoft: v('--accent-soft'),
        series: [v('--series-1'), v('--series-2'), v('--series-3')],
        win: v('--win'), draw: v('--draw'), loss: v('--loss'),
        zoneG4: v('--zone-g4'), zoneZ4: v('--zone-z4'),
        font: v('--font-body') || 'system-ui'
      };
    },

    /** Opções base: eixos discretos, tooltip no tema, sem animações exageradas. */
    options(extra) {
      const p = this.palette();
      const base = {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 450 },
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false, labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'circle', color: p.text, padding: 14 } },
          tooltip: {
            backgroundColor: p.surface, titleColor: p.text1, bodyColor: p.text1, borderColor: p.border, borderWidth: 1,
            padding: 10, cornerRadius: 8, usePointStyle: true, boxPadding: 4
          }
        },
        scales: {
          x: { grid: { display: false }, border: { color: p.grid }, ticks: { color: p.text, maxRotation: 0, autoSkipPadding: 8 } },
          y: { grid: { color: p.grid }, border: { display: false }, ticks: { color: p.text, padding: 6 }, beginAtZero: true }
        }
      };
      return merge(base, extra || {});
    },

    render(key, canvas, config) {
      this.destroy(key);
      if (!canvas) return null;
      if (!this.available()) {
        const wrap = canvas.closest('.chart') || canvas.parentElement;
        wrap.innerHTML = UI.state({ type: 'error', title: 'Gráfico indisponível', text: 'A biblioteca de gráficos (Chart.js) não carregou. Verifique a conexão e recarregue a página.' });
        return null;
      }
      const p = this.palette();
      global.Chart.defaults.font.family = p.font;
      global.Chart.defaults.font.size = 12;
      global.Chart.defaults.color = p.text;
      try {
        const chart = new global.Chart(canvas, config);
        this.instances.set(key, chart);
        return chart;
      } catch (err) {
        console.error('[Charts]', key, err);
        return null;
      }
    },
    destroy(key) { const c = this.instances.get(key); if (c) { c.destroy(); this.instances.delete(key); } },
    destroyPrefix(prefix) { [...this.instances.keys()].filter((k) => k.startsWith(prefix)).forEach((k) => this.destroy(k)); }
  };

  // Registro das telas: cada módulo de aba chama App.register(); script.js completa o App.
  global.App = global.App || { views: {}, register(name, view) { this.views[name] = view; } };

  global.U = U;
  global.UI = UI;
  global.Prefs = Prefs;
  global.Toast = Toast;
  global.Modal = Modal;
  global.Charts = Charts;
})(window);
