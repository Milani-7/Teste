/* Mini-biblioteca de gráficos em canvas (sem dependências).
   Linhas, área empilhada, histogramas, pirâmide, barras, cadeiras.
   Todas as cores vêm de variáveis CSS (temas claro/escuro). */
(function (UI) {
  'use strict';
  let ctxEl = null;
  const css = (v) => getComputedStyle(ctxEl || document.documentElement).getPropertyValue(v).trim();
  const SERIES = () => [1, 2, 3, 4, 5, 6, 7, 8].map((k) => css('--series-' + k));
  const col = (c) => (typeof c === 'string' && c.startsWith('var(') ? css(c.slice(4, -1)) : c);
  const withEl = (el, fn) => { const prev = ctxEl; ctxEl = el; try { return fn(); } finally { ctxEl = prev; } };
  const tooltip = (() => {
    let el = null;
    return {
      show(x, y, html) {
        if (!el) { el = document.createElement('div'); el.className = 'chart-tip'; document.body.appendChild(el); }
        el.innerHTML = html; el.style.display = 'block';
        const r = el.getBoundingClientRect();
        let L = x + 14, T = y + 14;
        if (L + r.width > window.innerWidth - 8) L = x - r.width - 14;
        if (T + r.height > window.innerHeight - 8) T = y - r.height - 14;
        el.style.left = Math.max(4, L) + 'px'; el.style.top = Math.max(4, T) + 'px';
      },
      hide() { if (el) el.style.display = 'none'; },
    };
  })();

  function niceTicks(min, max, n = 5) {
    if (!isFinite(min) || !isFinite(max)) return { lo: 0, hi: 1, ticks: [0, 1] };
    if (max - min < 1e-12) { const d = Math.abs(max) * 0.1 || 1; min -= d; max += d; }
    const span = max - min;
    const step0 = span / n;
    const mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const r = step0 / mag;
    const step = (r < 1.5 ? 1 : r < 3 ? 2 : r < 7 ? 5 : 10) * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const ticks = [];
    for (let v = lo; v <= hi + step * 0.5; v += step) ticks.push(+v.toPrecision(12));
    return { lo, hi, ticks };
  }

  const fmt = {
    int: (v) => Math.round(v).toLocaleString('pt-BR'),
    num: (d = 1) => (v) => (v == null || isNaN(v) ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d })),
    pct: (d = 1) => (v) => (v == null || isNaN(v) ? '—' : (100 * v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%'),
    compact: (v) => {
      const a = Math.abs(v);
      if (a >= 1e9) return (v / 1e9).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' bi';
      if (a >= 1e6) return (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
      if (a >= 1e4) return (v / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: a >= 1e5 ? 0 : 1 }) + ' mil';
      return v.toLocaleString('pt-BR', { maximumFractionDigits: 2 });
    },
  };

  /* Prepara um canvas responsivo dentro do contêiner e chama draw(ctx, w, h) */
  function mount(container, opts, draw) {
    let cv = container.querySelector('canvas.chart');
    if (!cv) {
      cv = document.createElement('canvas'); cv.className = 'chart';
      container.appendChild(cv);
      const ro = new ResizeObserver(() => { if (container._chart) container._chart.render(); });
      ro.observe(container);
      cv.addEventListener('mouseleave', () => { tooltip.hide(); if (container._chart) container._chart.hover = null, container._chart.render(); });
      cv.addEventListener('mousemove', (ev) => { const c = container._chart; if (c && c.onMove) { const r = cv.getBoundingClientRect(); c.onMove(ev.clientX - r.left, ev.clientY - r.top, ev); } });
      cv.addEventListener('touchstart', (ev) => { const c = container._chart; if (c && c.onMove && ev.touches[0]) { const r = cv.getBoundingClientRect(); c.onMove(ev.touches[0].clientX - r.left, ev.touches[0].clientY - r.top, ev.touches[0]); } }, { passive: true });
    }
    const chart = container._chart || {};
    chart.render = () => {
      const w = Math.max(50, container.clientWidth), h = opts.height || Math.max(120, container.clientHeight || 220);
      const dpr = window.devicePixelRatio || 1;
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); cv.style.width = w + 'px'; cv.style.height = h + 'px'; }
      const ctx = cv.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctxEl = container;
      ctx.font = (opts.fontSize || 11) + 'px ' + css('--font');
      try { draw(ctx, w, h, chart); } finally { ctxEl = null; }
    };
    container._chart = chart;
    chart.render();
    return chart;
  }

  function axes(ctx, w, h, m, xs, ys, xFmt, yFmt) {
    ctx.strokeStyle = css('--grid'); ctx.fillStyle = css('--text-2'); ctx.lineWidth = 1;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (const t of ys.ticks) {
      const y = ys.map(t);
      ctx.beginPath(); ctx.moveTo(m.l, Math.round(y) + 0.5); ctx.lineTo(w - m.r, Math.round(y) + 0.5); ctx.stroke();
      ctx.fillText(yFmt(t), m.l - 6, y);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (const t of xs.ticks) {
      const x = xs.map(t); if (x < m.l - 1 || x > w - m.r + 1) continue;
      const lab = xFmt(t), tw = ctx.measureText(lab).width;
      ctx.textAlign = x + tw / 2 > w - 2 ? 'right' : 'center';
      ctx.fillText(lab, ctx.textAlign === 'right' ? w - 2 : x, h - m.b + 6);
    }
    ctx.strokeStyle = css('--axis');
    ctx.beginPath(); ctx.moveTo(m.l, h - m.b + 0.5); ctx.lineTo(w - m.r, h - m.b + 0.5); ctx.stroke();
  }

  /* Gráfico de linhas. series: [{name, values:[], color?}], x: [] */
  function line(container, o) {
    return mount(container, o, (ctx, w, h, chart) => {
      const cols = SERIES();
      const m = { l: o.yWidth || 48, r: 12, t: 10, b: 24 };
      const x = o.x;
      const n = x.length;
      const prog = o.progress == null ? 1 : o.progress;
      const shown = Math.max(1, Math.round(n * prog));
      let lo = Infinity, hi = -Infinity;
      for (const s of o.series) for (let k = 0; k < n; k++) { const v = s.values[k]; if (v != null && isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }
      if (o.zero !== false && lo > 0 && o.zero) lo = 0;
      if (o.yMin != null) lo = Math.min(lo, o.yMin);
      if (o.yMax != null) hi = Math.max(hi, o.yMax);
      const yt = niceTicks(lo, hi, h < 160 ? 3 : 5);
      const x0 = x[0], x1 = x[n - 1] === x0 ? x0 + 1 : x[n - 1];
      const xs = { map: (v) => m.l + (v - x0) / (x1 - x0) * (w - m.l - m.r), ticks: niceTicks(x0, x1, Math.max(2, Math.floor(w / ((o.fontSize || 11) * 7.5)))).ticks.filter((t) => t >= x0 && t <= x1 && Number.isInteger(t)) };
      const ys = { map: (v) => h - m.b - (v - yt.lo) / (yt.hi - yt.lo) * (h - m.t - m.b), ticks: yt.ticks };
      if (o.mark) {
        ctx.fillStyle = css('--mark');
        const a = xs.map(Math.max(x0, o.mark[0])), b = xs.map(Math.min(x1, o.mark[1]));
        ctx.fillRect(a, m.t, Math.max(1, b - a), h - m.t - m.b);
      }
      axes(ctx, w, h, m, xs, ys, o.xFmt || ((v) => 'ano ' + v), o.yFmt || fmt.compact);
      o.series.forEach((s, si) => {
        ctx.strokeStyle = col(s.color) || cols[si % 8]; ctx.lineWidth = 2; ctx.lineJoin = 'round';
        if (s.dash) ctx.setLineDash(s.dash); else ctx.setLineDash([]);
        ctx.globalAlpha = s.alpha || 1;
        ctx.beginPath(); let pen = false;
        for (let k = 0; k < shown; k++) {
          const v = s.values[k];
          if (v == null || !isFinite(v)) { pen = false; continue; }
          const px = xs.map(x[k]), py = ys.map(v);
          if (!pen) { ctx.moveTo(px, py); pen = true; } else ctx.lineTo(px, py);
        }
        ctx.stroke(); ctx.globalAlpha = 1;
      });
      ctx.setLineDash([]);
      // rótulos diretos (≤ 4 séries)
      if (o.series.length <= 4 && o.directLabels !== false && o.series.length > 1) {
        ctx.textAlign = 'right'; ctx.textBaseline = 'bottom'; ctx.fillStyle = css('--text-2');
        const used = [];
        o.series.forEach((s) => {
          let k = shown - 1; while (k > 0 && !isFinite(s.values[k])) k--;
          let py = ys.map(s.values[k]) - 4;
          for (const u of used) if (Math.abs(u - py) < 12) py = u - 12;
          used.push(py);
          ctx.fillText(s.name, w - m.r - 2, Math.max(m.t + 10, py));
        });
      }
      // passagem do mouse
      if (chart.hover != null) {
        const k = chart.hover;
        const px = xs.map(x[k]);
        ctx.strokeStyle = css('--axis'); ctx.beginPath(); ctx.moveTo(px + 0.5, m.t); ctx.lineTo(px + 0.5, h - m.b); ctx.stroke();
        o.series.forEach((s, si) => {
          const v = s.values[k]; if (v == null || !isFinite(v)) return;
          ctx.fillStyle = css('--surface'); ctx.beginPath(); ctx.arc(px, ys.map(v), 5, 0, 7); ctx.fill();
          ctx.fillStyle = col(s.color) || cols[si % 8]; ctx.beginPath(); ctx.arc(px, ys.map(v), 3.5, 0, 7); ctx.fill();
        });
      }
      const lineCols = o.series.map((s, si) => col(s.color) || cols[si % 8]);
      chart.onMove = (mx, my, ev) => {
        if (mx < m.l || mx > w - m.r) { chart.hover = null; tooltip.hide(); chart.render(); return; }
        const xv = x0 + (mx - m.l) / (w - m.l - m.r) * (x1 - x0);
        let best = 0; for (let k = 0; k < shown; k++) if (Math.abs(x[k] - xv) < Math.abs(x[best] - xv)) best = k;
        if (chart.hover !== best) { chart.hover = best; chart.render(); }
        const yf = o.tipFmt || o.yFmt || fmt.compact;
        tooltip.show(ev.clientX, ev.clientY, `<b>${(o.xFmt || ((v) => 'Ano ' + v))(x[best])}</b>` + o.series.map((s, si) => `<div><i style="background:${lineCols[si]}"></i>${s.name}: <b>${yf(s.values[best])}</b></div>`).join(''));
      };
    });
  }

  /* Área empilhada (participações que somam ~1) */
  function stacked(container, o) {
    return mount(container, o, (ctx, w, h, chart) => {
      const cols = SERIES();
      const m = { l: 44, r: 12, t: 10, b: 24 };
      const x = o.x, n = x.length;
      const x0 = x[0], x1 = x[n - 1] === x0 ? x0 + 1 : x[n - 1];
      const xs = { map: (v) => m.l + (v - x0) / (x1 - x0) * (w - m.l - m.r), ticks: niceTicks(x0, x1, Math.max(2, Math.floor(w / ((o.fontSize || 11) * 7.5)))).ticks.filter((t) => t >= x0 && t <= x1 && Number.isInteger(t)) };
      const ys = { map: (v) => h - m.b - v * (h - m.t - m.b), ticks: [0, 0.25, 0.5, 0.75, 1] };
      axes(ctx, w, h, m, xs, ys, (v) => 'ano ' + v, fmt.pct(0));
      const base = new Float64Array(n);
      o.series.forEach((s, si) => {
        ctx.fillStyle = col(s.color) || cols[si % 8];
        ctx.beginPath();
        for (let k = 0; k < n; k++) { const px = xs.map(x[k]), py = ys.map(base[k] + (s.values[k] || 0)); if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py); }
        for (let k = n - 1; k >= 0; k--) ctx.lineTo(xs.map(x[k]), ys.map(base[k]));
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = css('--surface'); ctx.lineWidth = 1; ctx.stroke();
        for (let k = 0; k < n; k++) base[k] += s.values[k] || 0;
      });
      if (chart.hover != null) { const px = xs.map(x[chart.hover]); ctx.strokeStyle = css('--text'); ctx.beginPath(); ctx.moveTo(px + 0.5, m.t); ctx.lineTo(px + 0.5, h - m.b); ctx.stroke(); }
      const stCols = o.series.map((s, si) => col(s.color) || cols[si % 8]);
      chart.onMove = (mx, my, ev) => {
        if (mx < m.l || mx > w - m.r) { chart.hover = null; tooltip.hide(); chart.render(); return; }
        const xv = x0 + (mx - m.l) / (w - m.l - m.r) * (x1 - x0);
        let best = 0; for (let k = 0; k < n; k++) if (Math.abs(x[k] - xv) < Math.abs(x[best] - xv)) best = k;
        chart.hover = best; chart.render();
        tooltip.show(ev.clientX, ev.clientY, `<b>Ano ${x[best]}</b>` + o.series.map((s, si) => `<div><i style="background:${stCols[si]}"></i>${s.name}: <b>${fmt.pct(1)(s.values[best] || 0)}</b></div>`).join(''));
      };
    });
  }

  /* Barras verticais por categoria; opcionalmente comparação (contorno) */
  function bars(container, o) {
    return mount(container, o, (ctx, w, h, chart) => {
      const m = { l: o.yWidth || 44, r: 8, t: 10, b: o.labelRotate ? 46 : 24 };
      const n = o.values.length;
      let hi = 0; for (const v of o.values) hi = Math.max(hi, v || 0); if (o.compare) for (const v of o.compare) hi = Math.max(hi, v || 0);
      const yt = niceTicks(0, hi || 1, h < 160 ? 3 : 4);
      const ys = { map: (v) => h - m.b - (v - yt.lo) / (yt.hi - yt.lo) * (h - m.t - m.b), ticks: yt.ticks };
      const bw = (w - m.l - m.r) / n;
      const xs = { map: (k) => m.l + bw * (k + 0.5), ticks: [] };
      axes(ctx, w, h, m, xs, ys, () => '', o.yFmt || fmt.compact);
      const bcol = col(o.color) || SERIES()[0];
      for (let k = 0; k < n; k++) {
        const v = o.values[k] || 0;
        const x = m.l + bw * k + Math.min(2, bw * 0.1), bwi = Math.max(1, bw - 2 * Math.min(2, bw * 0.1));
        const y = ys.map(v), y0 = ys.map(0);
        ctx.fillStyle = col(o.colors && o.colors[k]) || bcol;
        ctx.globalAlpha = chart.hover === k ? 0.8 : 1;
        roundTop(ctx, x, y, bwi, y0 - y, Math.min(4, bwi / 2));
        ctx.globalAlpha = 1;
        if (o.compare) { const yc = ys.map(o.compare[k] || 0); ctx.strokeStyle = css('--text'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, yc); ctx.lineTo(x + bwi, yc); ctx.stroke(); }
      }
      ctx.fillStyle = css('--text-2'); ctx.textAlign = 'center'; ctx.textBaseline = 'top';
      const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((w - m.l) / (o.labelRotate ? 18 : 34)))));
      for (let k = 0; k < n; k += every) {
        if (o.labelRotate) { ctx.save(); ctx.translate(xs.map(k), h - m.b + 6); ctx.rotate(-Math.PI / 4); ctx.textAlign = 'right'; ctx.fillText(o.labels[k], 0, 0); ctx.restore(); }
        else ctx.fillText(o.labels[k], xs.map(k), h - m.b + 6);
      }
      chart.onMove = (mx, my, ev) => {
        const k = Math.floor((mx - m.l) / bw);
        if (k < 0 || k >= n) { chart.hover = null; tooltip.hide(); chart.render(); return; }
        if (chart.hover !== k) { chart.hover = k; chart.render(); }
        tooltip.show(ev.clientX, ev.clientY, `<b>${o.tipLabels ? o.tipLabels[k] : o.labels[k]}</b><div>${o.valueName || 'Valor'}: <b>${(o.tipFmt || o.yFmt || fmt.compact)(o.values[k])}</b></div>` + (o.compare ? `<div>${o.compareName || 'Comparação'}: <b>${(o.tipFmt || o.yFmt || fmt.compact)(o.compare[k])}</b></div>` : ''));
      };
    });
  }
  function roundTop(ctx, x, y, w, h, r) {
    if (h <= 0) return;
    r = Math.min(r, h);
    ctx.beginPath(); ctx.moveTo(x, y + h); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h); ctx.closePath(); ctx.fill();
  }

  /* Barras horizontais com rótulo (categorias nominais) */
  function hbars(container, o) {
    const rowH = o.rowH || 22;
    const n = o.labels.length;
    o.height = o.height || n * rowH + 8;
    return mount(container, o, (ctx, w, h, chart) => {
      const lw = o.labelWidth || 130, m = { l: lw, r: 56 };
      let hi = o.max || 0; if (!o.max) for (const v of o.values) hi = Math.max(hi, v || 0); if (o.compare) for (const v of o.compare) hi = Math.max(hi, v || 0);
      hi = hi || 1;
      ctx.textBaseline = 'middle';
      for (let k = 0; k < n; k++) {
        const y = 4 + k * rowH;
        ctx.fillStyle = css('--text-2'); ctx.textAlign = 'right';
        ctx.fillText(o.labels[k], lw - 8, y + rowH / 2);
        const bw = (w - m.l - m.r) * (o.values[k] || 0) / hi;
        ctx.fillStyle = col(o.colors && o.colors[k]) || col(o.color) || SERIES()[0];
        ctx.globalAlpha = chart.hover === k ? 0.8 : 1;
        const bh = rowH - 8;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(m.l, y + 4, Math.max(0.5, bw), bh, [0, 4, 4, 0]) : ctx.rect(m.l, y + 4, Math.max(0.5, bw), bh); ctx.fill();
        ctx.globalAlpha = 1;
        if (o.compare && o.compare[k] != null) { const cx = m.l + (w - m.l - m.r) * o.compare[k] / hi; ctx.strokeStyle = css('--text'); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, y + 2); ctx.lineTo(cx, y + rowH - 2); ctx.stroke(); }
        ctx.fillStyle = css('--text'); ctx.textAlign = 'left';
        ctx.fillText((o.fmt || fmt.pct(1))(o.values[k]), m.l + bw + 6, y + rowH / 2);
      }
      chart.onMove = (mx, my, ev) => {
        const k = Math.floor((my - 4) / rowH);
        if (k < 0 || k >= n) { chart.hover = null; tooltip.hide(); chart.render(); return; }
        if (chart.hover !== k) { chart.hover = k; chart.render(); }
        tooltip.show(ev.clientX, ev.clientY, `<b>${o.labels[k]}</b><div>${o.valueName || 'Agora'}: <b>${(o.fmt || fmt.pct(1))(o.values[k])}</b></div>` + (o.compare ? `<div>${o.compareName || 'Antes'}: <b>${(o.fmt || fmt.pct(1))(o.compare[k])}</b></div>` : '') + (o.notes ? `<div class="muted">${o.notes[k] || ''}</div>` : ''));
      };
    });
  }

  /* Pirâmide etária: a (contorno, comparação) e b (preenchida) — arrays de 42 (F 0..20, M 0..20) */
  function pyramid(container, o) {
    return mount(container, o, (ctx, w, h, chart) => {
      const cols = SERIES();
      const bins = 21, m = { t: 6, b: 20, mid: 34 };
      const tot = (arr) => arr.reduce((a, b) => a + b, 0) || 1;
      const ta = o.a ? tot(o.a) : 1, tb = tot(o.b);
      let hi = 0; for (let k = 0; k < 42; k++) { hi = Math.max(hi, o.b[k] / tb); if (o.a) hi = Math.max(hi, o.a[k] / ta); }
      const rowH = (h - m.t - m.b) / bins;
      const cx = w / 2, half = (w - 2 * m.mid) / 2 - 4;
      ctx.textBaseline = 'middle'; ctx.textAlign = 'center';
      for (let k = 0; k < bins; k++) {
        const y = h - m.b - (k + 1) * rowH;
        const f = o.b[k] / tb, mm = o.b[21 + k] / tb;
        ctx.fillStyle = cols[4]; ctx.globalAlpha = chart.hover === k ? 0.8 : 1;
        ctx.fillRect(cx - m.mid / 2 - half * f / hi, y + 1, half * f / hi, rowH - 2);
        ctx.fillStyle = cols[0];
        ctx.fillRect(cx + m.mid / 2, y + 1, half * mm / hi, rowH - 2);
        ctx.globalAlpha = 1;
        if (o.a) {
          ctx.strokeStyle = css('--text'); ctx.lineWidth = 1.5;
          const fa = o.a[k] / ta, ma = o.a[21 + k] / ta;
          ctx.strokeRect(cx - m.mid / 2 - half * fa / hi, y + 1.5, half * fa / hi, rowH - 3);
          ctx.strokeRect(cx + m.mid / 2, y + 1.5, half * ma / hi, rowH - 3);
        }
        if (k % 2 === 0) { ctx.fillStyle = css('--text-2'); ctx.fillText(k === 20 ? '100+' : String(k * 5), cx, y + rowH / 2); }
      }
      ctx.fillStyle = css('--text-2'); ctx.textAlign = 'left'; ctx.fillText('Mulheres', 4, h - 8); ctx.textAlign = 'right'; ctx.fillText('Homens', w - 4, h - 8);
      chart.onMove = (mx, my, ev) => {
        const k = Math.floor((h - m.b - my) / rowH);
        if (k < 0 || k >= bins) { chart.hover = null; tooltip.hide(); chart.render(); return; }
        if (chart.hover !== k) { chart.hover = k; chart.render(); }
        const lab = k === 20 ? '100+' : `${k * 5}–${k * 5 + 4}`;
        tooltip.show(ev.clientX, ev.clientY, `<b>${lab} anos</b><div>Mulheres: <b>${fmt.int(o.b[k])}</b>${o.a ? ` (antes ${fmt.int(o.a[k])})` : ''}</div><div>Homens: <b>${fmt.int(o.b[21 + k])}</b>${o.a ? ` (antes ${fmt.int(o.a[21 + k])})` : ''}</div>`);
      };
    });
  }

  /* Hemiciclo de cadeiras */
  function seats(container, o) {
    return mount(container, o, (ctx, w, h, chart) => {
      const cols = SERIES();
      const total = o.parties.reduce((a, p) => a + p.seats, 0) || 1;
      const cx = w / 2, cy = h - 10, R = Math.min(w / 2 - 10, h - 20), r0 = R * 0.45;
      const rows = 6, pts = [];
      for (let rI = 0; rI < rows; rI++) {
        const rad = r0 + (R - r0) * (rI + 0.5) / rows;
        const nRow = Math.round(total * rad / (rows * (r0 + R) / 2));
        for (let k = 0; k < nRow; k++) { const a = Math.PI - Math.PI * (k + 0.5) / nRow; pts.push({ a, x: cx + rad * Math.cos(a), y: cy - rad * Math.sin(a) }); }
      }
      pts.sort((p, q) => q.a - p.a);
      while (pts.length > total) pts.pop();
      while (pts.length < total) pts.push(pts[pts.length - 1]);
      let k = 0; const dot = Math.max(2, Math.min(9, (R - r0) / rows * 0.42));
      o.parties.forEach((p, pi) => { for (let s = 0; s < p.seats; s++) { const pt = pts[k++]; if (!pt) continue; ctx.fillStyle = cols[pi % 8]; ctx.beginPath(); ctx.arc(pt.x, pt.y, dot, 0, 7); ctx.fill(); } });
      chart.onMove = () => {};
    });
  }

  UI.Charts = { line, stacked, bars, hbars, pyramid, seats, fmt, SERIES, css, tooltip, withEl };
})(window.UI = window.UI || {});
