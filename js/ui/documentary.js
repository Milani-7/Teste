/* Documentário animado e narrado (Web Speech API em pt-BR quando disponível;
   caso contrário, legendas sincronizadas por tempo de leitura). */
(function (UI) {
  'use strict';
  const C = () => UI.Charts;
  const D = () => window.PT.D;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const Doc = {
    episodes: [], current: null, sceneIdx: 0, lineIdx: 0, playing: false, timer: null, voice: null, getHistory: null, token: 0,

    init(getHistory) {
      Doc.getHistory = getHistory;
      const pickVoice = () => {
        if (!('speechSynthesis' in window)) { Doc.voice = null; Doc.status('Voz indisponível neste navegador: narração em legendas.'); return; }
        const vs = speechSynthesis.getVoices();
        Doc.voice = vs.find((v) => /pt[-_]BR/i.test(v.lang)) || vs.find((v) => /^pt/i.test(v.lang)) || null;
        Doc.status(Doc.voice ? `Voz: ${Doc.voice.name}` : (vs.length ? 'Sem voz em português: narração em legendas.' : ''));
      };
      pickVoice();
      if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = pickVoice;
      document.getElementById('doc-play').onclick = () => (Doc.playing ? Doc.pause() : Doc.play());
      document.getElementById('doc-next').onclick = () => { Doc.stopSpeech(); Doc.goScene(Doc.sceneIdx + 1); };
      document.getElementById('doc-prev').onclick = () => { Doc.stopSpeech(); Doc.goScene(Math.max(0, Doc.sceneIdx - 1)); };
      document.getElementById('doc-voice').onchange = () => { if (Doc.playing) { Doc.stopSpeech(); Doc.speakLine(); } };
    },
    status(t) { const el = document.getElementById('voice-status'); if (el) el.textContent = t; },
    setEpisodes(list) { Doc.episodes = list.slice(); Doc.renderList(); Doc.renderScript(); },
    add(ep) { Doc.episodes.push(ep); Doc.renderList(); Doc.renderScript(); if (!Doc.current) Doc.select(Doc.episodes.length - 1, false); },
    renderList() {
      const ol = document.getElementById('ep-list');
      ol.innerHTML = Doc.episodes.map((e, k) => `<li data-k="${k}" class="${Doc.current === e ? 'active' : ''}">${esc(e.title)}${e.control ? ' <span class="muted small">(controle)</span>' : ''}</li>`).join('');
      ol.querySelectorAll('li').forEach((li) => (li.onclick = () => Doc.select(+li.dataset.k, true)));
    },
    renderScript() {
      const el = document.getElementById('script');
      if (!Doc.episodes.length) { el.innerHTML = '<p class="muted">Nenhum episódio ainda.</p>'; return; }
      const ep = Doc.current || Doc.episodes[Doc.episodes.length - 1];
      el.innerHTML = `<div class="ep-h"><b>${esc(ep.title)}</b></div>` + ep.scenes.map((sc) => `<div class="scene-block"><h4>${esc(sc.heading || Doc.sceneName(sc))}</h4>${sc.lines.map((l) => `<p><span class="tag ${l.tag}">${l.tag}</span>${esc(l.text)}</p>`).join('')}</div>`).join('');
    },
    sceneName(sc) {
      return { chart: sc.chart && sc.chart.title, pyramid: 'Estrutura etária', histogram: 'Os destinos', strategies: 'Como as pessoas escolheram viver', religion: 'Fé e sentido', politics: 'Política e instituições', people: 'Personagens', title: '' }[sc.kind] || '';
    },
    select(k, autoplay) {
      Doc.pause();
      Doc.current = Doc.episodes[k];
      Doc.renderList(); Doc.renderScript();
      Doc.goScene(0, true);
      if (autoplay) Doc.play();
    },
    play() {
      if (!Doc.current) { if (Doc.episodes.length) Doc.select(0, false); else return; }
      Doc.playing = true;
      document.getElementById('doc-play').textContent = '⏸ Pausar';
      if (Doc.sceneIdx >= Doc.current.scenes.length) Doc.goScene(0);
      Doc.speakLine();
    },
    pause() {
      Doc.playing = false; Doc.stopSpeech();
      const b = document.getElementById('doc-play'); if (b) b.textContent = '▶ Assistir';
    },
    stopSpeech() { Doc.token++; clearTimeout(Doc.timer); if ('speechSynthesis' in window) speechSynthesis.cancel(); },
    goScene(k, silent) {
      const ep = Doc.current; if (!ep) return;
      if (k >= ep.scenes.length) { Doc.pause(); Doc.sceneIdx = ep.scenes.length; Doc.subtitle(null); return; }
      Doc.sceneIdx = k; Doc.lineIdx = 0;
      Doc.renderScene(ep.scenes[k]);
      Doc.subtitle(ep.scenes[k].lines[0]);
      if (Doc.playing && !silent) Doc.speakLine();
    },
    subtitle(line) {
      const el = document.getElementById('subtitle');
      el.innerHTML = line ? `<span class="tag ${line.tag}">${line.tag}</span>${esc(line.text)}` : '';
    },
    speakLine() {
      const ep = Doc.current; if (!ep || !Doc.playing) return;
      const sc = ep.scenes[Doc.sceneIdx]; if (!sc) return;
      const line = sc.lines[Doc.lineIdx];
      if (!line) { Doc.timer = setTimeout(() => Doc.goScene(Doc.sceneIdx + 1), 900); return; }
      Doc.subtitle(line);
      const my = ++Doc.token;
      const next = () => { if (my !== Doc.token || !Doc.playing) return; Doc.lineIdx++; Doc.timer = setTimeout(() => Doc.speakLine(), 450); };
      const rate = parseFloat(document.getElementById('doc-rate').value) || 1;
      const useVoice = document.getElementById('doc-voice').checked && Doc.voice && 'speechSynthesis' in window;
      if (useVoice) {
        // frases curtas evitam cortes de alguns sintetizadores
        const parts = line.text.match(/[^.!?;]+[.!?;]?/g) || [line.text];
        let idx = 0;
        const speakPart = () => {
          if (my !== Doc.token) return;
          if (idx >= parts.length) return next();
          const u = new SpeechSynthesisUtterance(parts[idx++].trim());
          u.voice = Doc.voice; u.lang = Doc.voice.lang || 'pt-BR'; u.rate = 0.98 * rate; u.pitch = 0.95;
          u.onend = speakPart; u.onerror = speakPart;
          speechSynthesis.speak(u);
        };
        speakPart();
      } else {
        const ms = Math.max(3200, line.text.length * 62) / rate;
        Doc.timer = setTimeout(next, ms);
      }
    },

    /* ---------- cenas ---------- */
    renderScene(sc) {
      const stage = document.getElementById('stage');
      const old = stage.querySelector('.scene.on');
      const el = document.createElement('div');
      el.className = 'scene';
      stage.querySelector('.stage-empty') && stage.querySelector('.stage-empty').remove();
      stage.appendChild(el);
      const H = Doc.getHistory();
      const title = Doc.sceneName(sc);
      if (sc.kind === 'title') {
        el.innerHTML = `<div class="sub">${esc(sc.sub || '')}</div><div class="heading kenburns">${esc(sc.heading || '')}</div><div class="sub" style="margin-top:6px;margin-bottom:auto">${esc(Doc.current.title)}</div>`;
      } else if (sc.kind === 'people') {
        el.innerHTML = `<div class="scene-title">Personagens</div><div class="people">${sc.people.map((p) => {
          const pr = p.person; const life = Math.min(1, pr.age / Math.max(1, pr.deathAge));
          return `<div class="person">${UI.App.avatar(pr, 40)}<div class="role">${esc(p.role)}</div><div class="nm">${esc(p.name)}</div><div class="small" style="color:#a6adb7">${pr.status === 1 ? `morreu aos ${pr.deathAge}` : pr.known ? `${pr.age} anos · morrerá aos ${pr.deathAge}` : `${pr.age} anos`}</div><div class="life"><span style="width:${(100 * life).toFixed(0)}%"></span></div>${esc(p.text)}</div>`;
        }).join('')}</div>`;
      } else {
        el.innerHTML = `<div class="scene-title">${esc(title || '')}</div><div class="scene-chart"></div><div class="legend" style="color:#a6adb7"></div>`;
      }
      requestAnimationFrame(() => { el.classList.add('on'); if (old) { old.classList.remove('on'); setTimeout(() => old.remove(), 900); } });
      const box = el.querySelector('.scene-chart');
      if (!box) return;
      const ch = sc.chart;
      const Ch = C();
      const opts = { height: box.clientHeight || 290, fontSize: 12 };
      if (ch.type === 'line') {
        const hs = H.filter((h) => h.year <= ch.to);
        const x = hs.map((h) => h.year);
        const names = { population: 'População', marriageRate: 'Casamentos', divorceRate: 'Divórcios', gdpPc: 'PIB por habitante', wealthGini: 'Gini de riqueza', unemployment: 'Desemprego', anxiety: 'Ansiedade', wellbeing: 'Bem-estar', trust: 'Confiança' };
        const pct = ch.keys.some((k) => k === 'unemployment' || k === 'wealthGini');
        const yFmt = pct ? Ch.fmt.num(2) : Ch.fmt.compact;
        const series = ch.keys.map((k) => ({ name: names[k] || k, values: hs.map((h) => h[k]) }));
        // animação: a linha é desenhada progressivamente
        const t0 = performance.now(), dur = 2400;
        const tick = (t) => {
          const p = Math.min(1, (t - t0) / dur);
          Ch.line(box, Object.assign({}, opts, { x, series, mark: ch.mark, progress: 0.15 + 0.85 * p, yFmt, height: box.clientHeight || 290 }));
          if (p < 1 && el.isConnected) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
        el.querySelector('.legend').innerHTML = series.length > 1 ? series.map((s, k) => `<span><i style="background:var(--series-${k + 1})"></i>${s.name}</span>`).join('') : '';
      } else if (ch.type === 'pyramid') {
        Ch.pyramid(box, Object.assign({}, opts, { a: ch.a, b: ch.b }));
      } else if (ch.type === 'hist') {
        Ch.bars(box, Object.assign({}, opts, { values: ch.data, labels: ch.data.map((_, k) => String(k * 5)), tipLabels: ch.data.map((_, k) => `morte entre ${k * 5} e ${k * 5 + 4} anos`), color: 'var(--series-4)', yFmt: Ch.fmt.compact, valueName: 'Pessoas' }));
      } else if (ch.type === 'strategies') {
        const S = D().strategies;
        const idx = S.map((_, k) => k).filter((k) => k > 0).sort((p, q) => ch.b[q] - ch.b[p]);
        Ch.hbars(box, Object.assign({}, opts, { labels: idx.map((k) => S[k].name), values: idx.map((k) => ch.b[k]), compare: idx.map((k) => ch.a[k]), valueName: `Ano ${ch.yb}`, compareName: `Ano ${ch.ya}`, rowH: Math.max(18, Math.floor((box.clientHeight || 280) / 11)), labelWidth: 120 }));
      } else if (ch.type === 'religion') {
        const hs = H.filter((h) => h.year <= ch.to);
        Doc.religionChart(box, hs, ch.names, el.querySelector('.legend'), opts);
      } else if (ch.type === 'seats') {
        const parties = ch.parties.filter((p) => p.seats > 0);
        Ch.seats(box, Object.assign({}, opts, { parties }));
        el.querySelector('.legend').innerHTML = parties.map((p) => `<span><i style="background:var(--series-${(ch.parties.indexOf(p) % 8) + 1})"></i>${esc(p.name)} — ${p.seats}</span>`).join('');
      }
    },
    religionChart(box, hs, names, legendEl, opts) {
      // até 7 grupos + "Outras" (regra de no máximo 8 cores)
      const groups = UI.App.religionGroups(names);
      const x = hs.map((h) => h.year);
      const series = groups.map((g) => ({ name: g.name, values: hs.map((h) => g.idx.reduce((a, k) => a + (h.religionShares[k] || 0), 0)) }));
      C().stacked(box, Object.assign({}, opts || {}, { x, series }));
      if (legendEl) legendEl.innerHTML = series.map((s, k) => `<span><i style="background:var(--series-${k + 1})"></i>${esc(s.name)}</span>`).join('');
    },
  };
  UI.Doc = Doc;
})(window.UI = window.UI || {});
