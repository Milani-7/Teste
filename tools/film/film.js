/* Player do filme: desenha as cenas no tempo exato da narração (film.timed.json). */
(function () {
  'use strict';
  const Ch = UI.Charts, F = Ch.fmt;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const names = { population: 'População', marriageRate: 'Casamentos ‰', divorceRate: 'Divórcios ‰', gdpPc: 'PIB por habitante', wealthGini: 'Gini da riqueza', unemployment: 'Desemprego', anxiety: 'Ansiedade', wellbeing: 'Bem-estar', trust: 'Confiança', insured: 'Apólices', annuityLoading: 'Anos extras', pensionBalanceGdp: 'Saldo da previdência', creditPremium: 'Prêmio de risco', coupleDestinyCorr: 'Correlação', uniEntryShort: 'Morrerão antes dos 50', uniEntryLong: 'Viverão 80 ou mais', disclosure: 'Revelaram', tfr: 'Fecundidade', highAnxiety: 'Ansiedade alta', savingRate: 'Poupança' };
  const pctKeys = new Set(['unemployment', 'pensionBalanceGdp', 'creditPremium', 'uniEntryShort', 'uniEntryLong', 'disclosure', 'highAnxiety', 'savingRate']);
  const fmtFor = (k) => (pctKeys.has(k) ? F.pct(0) : k === 'wealthGini' || k === 'coupleDestinyCorr' ? F.num(2) : k === 'tfr' ? F.num(1) : F.compact);
  let film = null;

  function avatar(p, size) {
    const h = (p.id * 2654435761 >>> 0);
    const hue = h % 360, skin = ['#f1c7a5', '#e0ac85', '#c68863', '#a0663f', '#7a4a2a'][(h >>> 8) % 5];
    const gray = p.age > 60 ? '#bbb' : ['#2b1d14', '#5a3a1f', '#8a5a2b', '#1a1a1a', '#b5762f'][(h >>> 12) % 5];
    const hair = p.sex === 0 ? `<path d="M14 30c0-14 8-20 18-20s18 6 18 20v14c-2-6-4-12-4-16-4 2-10 2-14 0-4 2-10 2-14 0 0 4-2 10-4 16z" fill="${gray}"/>` : `<path d="M16 28c0-12 7-17 16-17s16 5 16 17c-2-4-5-6-8-6-5 1-11 1-16 0-3 0-6 2-8 6z" fill="${gray}"/>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" style="${p.status === 1 ? 'filter:grayscale(1);opacity:.75' : ''}"><circle cx="32" cy="32" r="32" fill="hsl(${hue} 35% 40%)"/><circle cx="32" cy="31" r="14" fill="${skin}"/>${hair}<path d="M12 64c2-12 10-17 20-17s18 5 20 17z" fill="hsl(${(hue + 180) % 360} 30% 32%)"/></svg>`;
  }

  function animateLine(box, opts, dur) {
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      Ch.line(box, Object.assign({}, opts, { progress: 0.08 + 0.92 * (1 - Math.pow(1 - p, 2)) }));
      if (p < 1 && box.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function render(sc, era) {
    const stage = $('#film');
    const old = stage.querySelectorAll('.scene.on');
    const el = document.createElement('div');
    el.className = 'scene';
    const H = film.history;
    const opts = { height: 400, fontSize: 15, yWidth: 70 };
    if (sc.kind === 'title') {
      el.classList.add('title');
      el.innerHTML = `<div><div class="h">${esc(sc.heading)}</div>${sc.sub ? `<div class="s">${esc(sc.sub)}</div>` : ''}<div class="rule"></div></div>`;
    } else if (sc.kind === 'people') {
      const p = sc.people[0], pr = p.person;
      const born = pr.birthYear, end = pr.status === 1 ? pr.endYear : null;
      const span = Math.max(1, pr.deathAge), lived = Math.min(1, pr.age / span);
      el.innerHTML = `<div class="person"><div>${avatar(pr, 220)}</div><div><div class="role">${esc(p.role)}</div><div class="nm">${esc(p.name)}</div>
        <div class="facts">Nasceu no ano ${born}${pr.status === 1 ? ` · morreu no ano ${end}, aos ${pr.deathAge} anos` : ` · tem ${pr.age} anos`}<br>${pr.known || pr.status === 1 ? `Idade de morte conhecida: <b>${pr.deathAge}</b>` : ''}</div>
        <div class="life"><div class="lived"></div><span class="lbl" style="left:0">nascimento</span><span class="lbl" style="right:0">${pr.deathAge} anos</span></div></div></div>`;
      setTimeout(() => { const l = el.querySelector('.lived'); if (l) l.style.width = (100 * lived).toFixed(1) + '%'; }, 300);
    } else {
      el.innerHTML = `<div class="st">${esc(sc.title || (sc.chart && sc.chart.title) || '')}</div><div class="box"></div><div class="legend"></div>`;
    }
    stage.insertBefore(el, $('.sub'));
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('on'); old.forEach((o) => { o.classList.remove('on'); setTimeout(() => o.remove(), 1000); }); }));
    $('#era').textContent = era;
    const box = el.querySelector('.box'); if (!box) return;
    const leg = el.querySelector('.legend');
    const ch = sc.chart || {};
    const to = ch.to != null ? ch.to : film.years;
    if (ch.type === 'line') {
      const hs = H.filter((h) => h.year <= to && h.year >= (ch.keys.some((k) => /Rate|tfr/.test(k)) ? 1 : 0));
      const series = ch.keys.map((k) => ({ name: names[k] || k, values: hs.map((h) => h[k]) }));
      animateLine(box, Object.assign({}, opts, { x: hs.map((h) => h.year), series, mark: ch.mark, yFmt: fmtFor(ch.keys[0]), directLabels: false }), 3200);
      leg.innerHTML = series.length > 1 ? series.map((s, k) => `<span><i style="background:var(--series-${k + 1})"></i>${esc(s.name)}</span>`).join('') : '';
    } else if (ch.type === 'compare') {
      const k = ch.keys[0];
      const x = H.map((h) => h.year);
      const series = [{ name: 'Com a data', values: H.map((h) => h[k]) }, { name: 'Sem a data', values: film.control.map((h) => h[k]), dash: [8, 5] }];
      animateLine(box, Object.assign({}, opts, { x, series, yFmt: fmtFor(k), directLabels: false }), 5000);
      leg.innerHTML = `<span><i style="background:var(--series-1)"></i>Com a data (a civilização do filme)</span><span><i style="background:var(--series-2)"></i>Sem a data (grupo-controle, mesma semente)</span>`;
    } else if (ch.type === 'hist') {
      Ch.bars(box, Object.assign({}, opts, { values: ch.data, labels: ch.data.map((_, k) => String(k * 5)), color: 'var(--series-4)', yFmt: F.compact }));
      leg.innerHTML = '<span>Número de adultos por idade de morte (faixas de 5 anos)</span>';
    } else if (ch.type === 'strategies') {
      const S = ['', 'Intensidade', 'Estabilidade', 'Dissipação', 'Legado', 'Angústia', 'Transcendência', 'Ambição', 'Desapego', 'Dedicação', 'Indiferença'];
      const idx = S.map((_, k) => k).filter((k) => k > 0).sort((p, q) => ch.b[q] - ch.b[p]);
      Ch.hbars(box, Object.assign({}, opts, { labels: idx.map((k) => S[k]), values: idx.map((k) => ch.b[k]), rowH: 38, labelWidth: 170, fontSize: 16 }));
      leg.innerHTML = '<span>Orientação de vida escolhida pelos adultos</span>';
    } else if (ch.type === 'religion') {
      const hs = H.filter((h) => h.year <= to);
      const nm = film.religions;
      const groups = [{ name: 'Católica', idx: [0] }, { name: 'Evangélica', idx: [1] }, { name: 'Sem religião', idx: [5, 6] }];
      nm.forEach((n, k) => { if (k >= 7) groups.push({ name: n, idx: [k] }); });
      groups.push({ name: 'Outras', idx: [2, 3, 4] });
      const series = groups.map((g) => ({ name: g.name, values: hs.map((h) => g.idx.reduce((a, k) => a + (h.religionShares[k] || 0), 0)) })).filter((s, k) => k < 3 || s.name === 'Outras' || s.values.some((v) => v > 0));
      // zoom nas crenças menores: mostra as linhas em vez da área empilhada
      animateLine(box, Object.assign({}, opts, { x: hs.map((h) => h.year), series: series.slice(2), yFmt: F.pct(0), directLabels: false, zero: true }), 3200);
      leg.innerHTML = series.slice(2).map((s, k) => `<span><i style="background:var(--series-${k + 1})"></i>${esc(s.name)}</span>`).join('') + `<span style="color:#8a929c">(católicos ${F.pct(0)(series[0].values.at(-1))}, evangélicos ${F.pct(0)(series[1].values.at(-1))})</span>`;
    } else if (ch.type === 'seats') {
      const y = ch.year != null ? ch.year : to;
      const el2 = film.elections.filter((e) => e.year <= y).at(-1) || film.elections[0];
      const parties = film.parties.map((p, k) => ({ short: p.short, name: p.name, seats: el2.seats[k] || 0 }));
      Ch.seats(box, Object.assign({}, opts, { parties }));
      leg.innerHTML = parties.map((p, k) => (p.seats ? `<span><i style="background:var(--series-${(k % 8) + 1})"></i>${esc(p.name)} — ${p.seats}</span>` : '')).join('');
    }
  }

  function setSub(line) {
    const s = $('#sub');
    s.style.opacity = 0;
    setTimeout(() => { s.innerHTML = line ? `${line.tag ? `<span class="tag ${line.tag}">${line.tag}</span>` : ''}${esc(line.text)}` : ''; s.style.opacity = 1; }, 200);
  }

  async function load(url) { film = await (await fetch(url)).json(); return film.duration; }

  /* Reproduz o filme em tempo real; resolve ao terminar. */
  function play() {
    return new Promise((resolve) => {
      const t0 = performance.now(); window.__t0 = Date.now();
      const events = [];
      let era = '';
      film.scenes.forEach((sc) => {
        if (sc.kind === 'title') era = /^Anos/.test(sc.heading) ? sc.heading.replace('Anos ', 'ANOS ') : /Dia da Revelação/.test(sc.heading) ? 'ANO 0' : /Cem anos/.test(sc.heading) ? `ANO ${film.years}` : era;
        const e = era;
        events.push({ t: sc.start, fn: () => { render(sc, e); setSub(null); } });
        sc.lines.forEach((l) => events.push({ t: l.t0 - 0.15, fn: () => setSub(l) }));
      });
      events.push({ t: film.duration - 1.2, fn: () => { setSub(null); document.querySelectorAll('.scene.on').forEach((o) => o.classList.remove('on')); } });
      events.sort((a, b) => a.t - b.t);
      let k = 0;
      const loop = () => {
        const t = (performance.now() - t0) / 1000;
        while (k < events.length && events[k].t <= t) events[k++].fn();
        $('#prog').style.width = (100 * Math.min(1, t / film.duration)).toFixed(2) + '%';
        if (t >= film.duration) return resolve(t);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });
  }
  window.Film = { load, play, seek(sc) { render(film.scenes[sc], ''); setSub(film.scenes[sc].lines[0]); } };
})();
