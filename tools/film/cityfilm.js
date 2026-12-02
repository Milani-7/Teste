/* Filme da cidade: reproduz a agenda (cityfilm.json) em tempo real. */
(function () {
  'use strict';
  const Ch = UI.Charts, F = Ch.fmt;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const names = { population: 'População', marriageRate: 'Casamentos ‰', divorceRate: 'Divórcios ‰', gdpPc: 'PIB por habitante', wealthGini: 'Gini da riqueza', unemployment: 'Desemprego', anxiety: 'Ansiedade', wellbeing: 'Bem-estar', trust: 'Confiança', insured: 'Apólices', annuityLoading: 'Anos extras', pensionBalanceGdp: 'Saldo da previdência', creditPremium: 'Prêmio de risco', coupleDestinyCorr: 'Correlação', uniEntryShort: 'Morrerão antes dos 50', uniEntryLong: 'Viverão 80 ou mais', disclosure: 'Revelaram', tfr: 'Fecundidade', highAnxiety: 'Ansiedade alta', savingRate: 'Poupança' };
  const pctKeys = new Set(['unemployment', 'pensionBalanceGdp', 'creditPremium', 'uniEntryShort', 'uniEntryLong', 'disclosure', 'highAnxiety', 'savingRate']);
  const fmtFor = (k) => (pctKeys.has(k) ? F.pct(0) : k === 'wealthGini' || k === 'coupleDestinyCorr' ? F.num(2) : k === 'tfr' ? F.num(1) : F.compact);
  let film, view, ovRoot;

  function avatar(p, size) {
    const h = (p.id * 2654435761 >>> 0);
    const hue = h % 360, skin = ['#f1c7a5', '#e0ac85', '#c68863', '#a0663f', '#7a4a2a'][(h >>> 8) % 5];
    const gray = p.age > 60 ? '#bbb' : ['#2b1d14', '#5a3a1f', '#8a5a2b', '#1a1a1a', '#b5762f'][(h >>> 12) % 5];
    const hair = p.sex === 0 ? `<path d="M14 30c0-14 8-20 18-20s18 6 18 20v14c-2-6-4-12-4-16-4 2-10 2-14 0-4 2-10 2-14 0 0 4-2 10-4 16z" fill="${gray}"/>` : `<path d="M16 28c0-12 7-17 16-17s16 5 16 17c-2-4-5-6-8-6-5 1-11 1-16 0-3 0-6 2-8 6z" fill="${gray}"/>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" shape-rendering="crispEdges" style="${p.status === 1 ? 'filter:grayscale(1);opacity:.8' : ''}"><circle cx="32" cy="32" r="32" fill="hsl(${hue} 35% 40%)"/><circle cx="32" cy="31" r="14" fill="${skin}"/>${hair}<path d="M12 64c2-12 10-17 20-17s18 5 20 17z" fill="hsl(${(hue + 180) % 360} 30% 32%)"/></svg>`;
  }
  function pixelCanvas(txt, scale, color) {
    const c = document.createElement('canvas');
    c.width = UI.City.textW(txt, scale) + 2; c.height = 5 * scale + 2;
    UI.City.ptext(c.getContext('2d'), txt, 1, 1, color, scale);
    return c;
  }

  function makeOverlay(o) {
    const el = document.createElement('div');
    el.className = 'ov';
    const H = film.history;
    if (o.type === 'title') {
      el.classList.add('ov-title');
      el.innerHTML = `<div class="h">${esc(o.heading)}</div>${o.sub ? `<div class="s">${esc(o.sub)}</div>` : ''}`;
    } else if (o.type === 'banner') {
      el.classList.add('ov-banner');
      const d = document.createElement('div');
      d.appendChild(pixelCanvas(o.heading.replace('–', '-'), 5, '#ffd84a'));
      const s = document.createElement('span'); s.textContent = o.sub || ''; d.appendChild(s);
      el.appendChild(d);
    } else if (o.type === 'person') {
      el.classList.add('ov-person');
      const p = o.person;
      // o cartão fica do lado oposto ao da pessoa (ou do túmulo) na cidade
      const sp = view.city.sprites.get(p.id), gr = view.city.graves.find((g) => g.id === p.id);
      const x = gr && (p.status === 1) ? 360 : sp ? sp.home.x : 0;
      if (x < 208) el.style.right = '12px'; else el.style.left = '12px';
      el.innerHTML = `<div>${avatar(p, 96)}</div><div><div class="role">${esc(o.role)}</div><div class="nm">${esc(o.name)}</div>
        <div class="facts">Nasceu no ano ${p.birthYear}${p.status === 1 ? ` · morreu no ano ${p.endYear}` : ''}<br>${p.known || p.status === 1 ? `Sabia: morreria aos <b style="color:#fff">${p.deathAge}</b> anos` : ''}</div>
        <div class="life"><span style="width:${(100 * Math.min(1, (p.status === 1 ? p.deathAge : p.age) / Math.max(1, p.deathAge))).toFixed(0)}%"></span></div></div>`;
    } else if (o.type === 'chart' || o.type === 'compare') {
      el.classList.add('ov-chart');
      if (o.type === 'compare') el.classList.add('ov-compare');
      el.innerHTML = `<div class="ct">${esc(o.title || '')}</div><div class="box"></div><div class="lg"></div>`;
    }
    return el;
  }
  function drawChart(el, o, progress) {
    const box = el.querySelector('.box'); if (!box) return;
    const lg = el.querySelector('.lg');
    const H = film.history;
    const opts = { height: Math.max(80, (box.clientHeight || 170) - 2), fontSize: o.type === 'compare' ? 14 : 11, yWidth: 56, directLabels: false };
    if (o.type === 'compare') {
      const k = o.key;
      Ch.line(box, Object.assign({}, opts, { x: H.map((h) => h.year), series: [{ name: 'Com a data', values: H.map((h) => h[k]), color: '#ffd84a' }, { name: 'Sem a data', values: film.control.map((h) => h[k]), color: '#5aa2f0', dash: [8, 5] }], yFmt: fmtFor(k), progress }));
      lg.innerHTML = '<span><i style="background:#ffd84a"></i>Com a data (esta civilização)</span><span><i style="background:#5aa2f0"></i>Sem a data (mesma semente, ninguém recebe a previsão)</span>';
      return;
    }
    const ch = o.chart || {};
    const to = ch.to != null ? ch.to : film.years;
    if (ch.type === 'line') {
      const hs = H.filter((h) => h.year <= to && (ch.keys.some((k) => /Rate|tfr/.test(k)) ? h.year >= 1 : true));
      const cols = ['#ffd84a', '#5aa2f0', '#47c05a'];
      const ser = ch.keys.map((k, i) => ({ name: names[k] || k, values: hs.map((h) => h[k]), color: cols[i] }));
      Ch.line(box, Object.assign({}, opts, { x: hs.map((h) => h.year), series: ser, mark: ch.mark, yFmt: fmtFor(ch.keys[0]), progress }));
      lg.innerHTML = ser.length > 1 ? ser.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('') : '';
    } else if (ch.type === 'religion') {
      const hs = H.filter((h) => h.year <= to);
      const nm = film.religions;
      const groups = [{ name: 'Sem religião', idx: [5, 6] }];
      nm.forEach((n, k) => { if (k >= 7) groups.push({ name: n, idx: [k] }); });
      const cols = ['#9aa0a8', '#ffd84a', '#5aa2f0', '#ff7a5a'];
      const ser = groups.map((g, i) => ({ name: g.name, values: hs.map((h) => g.idx.reduce((a, k) => a + (h.religionShares[k] || 0), 0)), color: cols[i % 4] })).filter((s, i) => i === 0 || s.values.some((v) => v > 0));
      Ch.line(box, Object.assign({}, opts, { x: hs.map((h) => h.year), series: ser, yFmt: F.pct(0), zero: true, progress }));
      lg.innerHTML = ser.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('');
    } else if (ch.type === 'seats') {
      const y = ch.year != null ? ch.year : to;
      const el2 = film.elections.filter((e) => e.year <= y).at(-1) || film.elections[0];
      const parties = film.parties.map((p, k) => ({ short: p.short, name: p.name, seats: el2.seats[k] || 0 }));
      Ch.seats(box, Object.assign({}, opts, { parties }));
      lg.innerHTML = parties.map((p, k) => (p.seats ? `<span><i style="background:var(--series-${(k % 8) + 1})"></i>${esc(p.short)} ${p.seats}</span>` : '')).join('');
    } else if (ch.type === 'hist') {
      Ch.bars(box, Object.assign({}, opts, { values: ch.data, labels: ch.data.map((_, k) => String(k * 5)), color: '#ffd84a', yFmt: F.compact }));
      lg.innerHTML = '<span>Adultos por idade de morte conhecida (faixas de 5 anos)</span>';
    } else if (ch.type === 'strategies') {
      const S = ['', 'Intensidade', 'Estabilidade', 'Dissipação', 'Legado', 'Angústia', 'Transcendência', 'Ambição', 'Desapego', 'Dedicação', 'Indiferença'];
      const idx = S.map((_, k) => k).filter((k) => k > 0).sort((p, q) => ch.b[q] - ch.b[p]).slice(0, 8);
      Ch.hbars(box, Object.assign({}, opts, { labels: idx.map((k) => S[k]), values: idx.map((k) => ch.b[k]), colors: idx.map((k) => UI.City.SHIRT[k]), rowH: 22, labelWidth: 110 }));
    }
  }

  async function load(url) {
    film = await (await fetch(url)).json();
    view = new UI.CityView(document.getElementById('app'), { film: true, scale: 2 });
    view.setHistory(film.history);
    ovRoot = document.querySelector('.cv-overlay');
    ovRoot.style.display = 'block';
    view.setFrame(film.frames[0], true);
    view.draw(0.4, 0);
    return film.duration;
  }

  function play() {
    return new Promise((resolve) => {
      const t0 = performance.now(); window.__t0 = Date.now();
      let segIdx = -1, lineIdx = -1;
      const live = new Map(); // overlay index -> element
      const tick = () => {
        const t = (performance.now() - t0) / 1000;
        // segmento (ano)
        let si = segIdx < 0 ? 0 : segIdx;
        while (si + 1 < film.segments.length && film.segments[si + 1].start <= t) si++;
        const seg = film.segments[si];
        if (si !== segIdx) {
          segIdx = si;
          const fr = film.frames[Math.min(film.frames.length - 1, seg.year)];
          view.setFrame(fr, !!seg.replay);
        }
        let phase;
        if (seg.replay) phase = seg.kind === 'intro' ? 0.25 + ((t - seg.start) / 26) % 0.45 : 0.55 + Math.min(0.4, (t - seg.start) / 120);
        else phase = Math.min(0.999, (t - seg.start) / seg.dur);
        // foco
        const f = film.focus.find((x) => t >= x.t0 && t <= x.t1);
        view.setFocus(f ? f.id : null);
        view.draw(phase, t);
        // legendas
        let li = -1;
        for (let k = 0; k < film.lines.length; k++) { if (film.lines[k].t0 - 0.15 <= t && t <= film.lines[k].t1 + 0.4) { li = k; break; } }
        if (li !== lineIdx) { lineIdx = li; view.setSubtitle(li >= 0 ? film.lines[li] : null); }
        // sobreposições
        film.overlays.forEach((o, k) => {
          const on = t >= o.t0 && t <= o.t1;
          if (on && !live.has(k)) { const el = makeOverlay(o); ovRoot.appendChild(el); live.set(k, el); requestAnimationFrame(() => el.classList.add('on')); el._t0 = t; }
          if (live.has(k)) {
            const el = live.get(k);
            if (o.type === 'chart' || o.type === 'compare') { const p = Math.min(1, (t - el._t0) / (o.type === 'compare' ? 4 : 2.5)); if (!el._done) drawChart(el, o, 0.1 + 0.9 * p); if (p >= 1) el._done = true; }
            if (!on) { el.classList.remove('on'); live.delete(k); setTimeout(() => el.remove(), 800); }
          }
        });
        if (t >= film.duration) return resolve(t);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }
  /* para prévia: posiciona num instante sem tocar */
  async function at(t) {
    const seg = [...film.segments].reverse().find((s) => s.start <= t) || film.segments[0];
    view.setFrame(film.frames[Math.min(film.frames.length - 1, seg.year)], !!seg.replay);
    const phase = seg.replay ? 0.4 : Math.min(0.999, (t - seg.start) / seg.dur);
    const f = film.focus.find((x) => t >= x.t0 && t <= x.t1); view.setFocus(f ? f.id : null);
    view.draw(phase, t);
    const l = film.lines.find((x) => x.t0 - 0.15 <= t && t <= x.t1 + 0.4); view.setSubtitle(l || null);
    ovRoot.innerHTML = '';
    film.overlays.forEach((o) => { if (t >= o.t0 && t <= o.t1) { const el = makeOverlay(o); el.classList.add('on'); ovRoot.appendChild(el); if (o.type === 'chart' || o.type === 'compare') requestAnimationFrame(() => drawChart(el, o, 1)); } });
    return seg.year;
  }
  window.Film = { load, play, at };
})();
