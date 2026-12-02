/* Aplicação: ponte com o worker, controles, painel e abas. */
(function (UI) {
  'use strict';
  const PT = window.PT, D = PT.D, Ch = UI.Charts, F = Ch.fmt;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nf = (x, d = 1) => (x == null || isNaN(x) ? '—' : Number(x).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ni = (x) => (x == null || isNaN(x) ? '—' : Math.round(x).toLocaleString('pt-BR'));
  const pc = (x, d = 1) => (x == null || isNaN(x) ? '—' : nf(100 * x, d) + '%');
  const money = (x) => (x == null || isNaN(x) ? '—' : 'C$ ' + F.compact(x));

  /* ---------------- ponte com o worker ---------------- */
  function makeWorker(onPush) {
    let w;
    const pending = new Map();
    let seq = 0;
    const onmsg = (m) => {
      if (m._rid != null && pending.has(m._rid)) {
        const p = pending.get(m._rid); pending.delete(m._rid);
        if (m.type === 'error') p.rej(new Error(m.error)); else p.res(m.data);
      } else onPush(m);
    };
    try {
      if (window.__PT_WORKER_SRC__) w = new Worker(URL.createObjectURL(new Blob([window.__PT_WORKER_SRC__], { type: 'text/javascript' })));
      else w = new Worker('js/worker.js');
      w.onmessage = (e) => onmsg(e.data);
      w.onerror = (e) => { console.error('Erro no worker', e); toast('Erro no worker: ' + (e.message || '')); };
    } catch (err) {
      // modo embutido: executa no próprio thread (mais lento, mas funcional)
      console.warn('Worker indisponível; usando modo embutido', err);
      const fake = { postMessage: (m) => setTimeout(() => onmsg(m), 0), PT: window.PT };
      const src = window.__PT_WORKER_ONLY_SRC__;
      if (src) new Function('self', src)(fake);
      else throw err;
      w = { postMessage: (m) => setTimeout(() => fake.onmessage({ data: m }), 0), terminate() {} };
    }
    return {
      call(type, payload, transfer) { const rid = ++seq; return new Promise((res, rej) => { pending.set(rid, { res, rej }); w.postMessage(Object.assign({}, payload || {}, { _rid: rid, type }), transfer || []); }); },
      terminate() { w.terminate(); },
    };
  }

  /* ---------------- estado ---------------- */
  const App = {
    W: null, history: [], events: [], cityFrames: [], cityIdx: 0, cityPhase: 0, summary: null, running: false, followed: [], activeTab: 'dash', dirty: {}, renderQueued: false,
    profileId: null, familyRoot: null,
  };
  UI.App = App;

  function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), ms); }
  function busy(on, text) { $('#busy').hidden = !on; if (text) $('#busy-text').textContent = text; }

  function onPush(m) {
    if (m.type === 'year') {
      App.history.push(m.history);
      if (m.city) App.cityFrames.push(m.city);
      if (m.events && m.events.length) App.events.push(...m.events);
      App.summary && (App.summary.year = m.history.year);
      $('#year').textContent = m.history.year;
      scheduleRender();
      if (m.events) for (const e of m.events) if (!e.minor && (e.cat === 'politica' && e.law && e.passed || e.title.startsWith('Surge') || e.title.startsWith('Fundad'))) toast(`Ano ${e.year}: ${e.title}`);
    } else if (m.type === 'episode') {
      UI.Doc.add(m.episode);
      toast(`Novo episódio do documentário: ${m.episode.title}`);
    } else if (m.type === 'running') {
      App.running = m.running;
      if (m.summary) App.summary = m.summary;
      updateButtons();
      if (!m.running) { scheduleRender(true); }
    } else if (m.type === 'expProgress') {
      // não usado aqui (worker de experimentos tem seu próprio canal)
    }
  }

  function scheduleRender(all) {
    App.dirty.all = App.dirty.all || all;
    if (App.renderQueued) return;
    App.renderQueued = true;
    requestAnimationFrame(() => {
      App.renderQueued = false;
      renderDashboard();
      if (App.activeTab === 'timeline') renderTimeline();
      if (!App.running || App.dirty.all) {
        if (App.activeTab === 'inst') refreshSummary().then(renderInstitutions);
      }
      App.dirty.all = false;
    });
  }

  async function refreshSummary() { App.summary = await App.W.call('summary'); return App.summary; }

  function updateButtons() {
    const has = App.history.length > 0;
    $('#btn-play').disabled = !has || App.running;
    $('#btn-pause').disabled = !App.running;
    $$('.step').forEach((b) => (b.disabled = !has || App.running));
    $('#btn-save').disabled = !has || App.running;
    $('#btn-export').disabled = !has || App.running;
    $('#ep-now').disabled = !has || App.running;
    $('#gen-refresh').disabled = !has;
    $('#runstate').textContent = App.running ? '· simulando…' : '';
    $('#btn-play').textContent = App.history.length > 1 ? '▶ Retomar' : '▶ Iniciar';
  }

  /* ---------------- criação / execução ---------------- */
  async function createCivilization(params, episodeEvery) {
    if (App.running) await App.W.call('pause');
    busy(true, `Criando civilização de ${ni(params.popSize)} habitantes…`);
    try {
      const r = await App.W.call('init', { params, episodeEvery });
      App.history = r.history.slice(); App.events = r.events.slice(); App.summary = r.summary;
      resetCity(r.city);
      UI.Doc.setEpisodes([]); UI.Doc.current = null;
      $('#stage').innerHTML = '<div class="stage-empty muted">O primeiro episódio será gerado no ano ' + episodeEvery + '.</div>';
      $('#ep-every').value = String(episodeEvery);
      $('#year').textContent = '0';
      $('#welcome').hidden = true; $('#dash').hidden = false;
      App.followed = []; App.profileId = null; App.familyRoot = null;
      renderFollowed();
      scheduleRender(true);
      updateButtons();
      switchTab('city');
      toast(`${params.control ? 'Grupo-controle criado' : 'Dia da Revelação'}: ${ni(r.summary.population)} habitantes (${r.ms} ms).`);
    } catch (e) { console.error(e); toast('Falha ao criar: ' + e.message, 5000); }
    busy(false);
  }
  function run(years) { if (!App.history.length) return; App.W.call('run', { years }); }

  /* ---------------- avatar procedural ---------------- */
  App.avatar = function (p, size = 56) {
    const h = (p.id * 2654435761 >>> 0);
    const hue = h % 360, skin = ['#f1c7a5', '#e0ac85', '#c68863', '#a0663f', '#7a4a2a'][(h >>> 8) % 5];
    const age = p.age, gray = age > 60 ? '#bbb' : ['#2b1d14', '#5a3a1f', '#8a5a2b', '#1a1a1a', '#b5762f'][(h >>> 12) % 5];
    const dead = p.status === 1;
    const fem = p.sex === 0;
    const hair = fem ? `<path d="M14 30c0-14 8-20 18-20s18 6 18 20v14c-2-6-4-12-4-16-4 2-10 2-14 0-4 2-10 2-14 0 0 4-2 10-4 16z" fill="${gray}"/>` : `<path d="M16 28c0-12 7-17 16-17s16 5 16 17c-2-4-5-6-8-6-5 1-11 1-16 0-3 0-6 2-8 6z" fill="${gray}"/>`;
    return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 64 64" style="${dead ? 'filter:grayscale(1);opacity:.7' : ''}"><circle cx="32" cy="32" r="32" fill="hsl(${hue} 35% 45%)"/><circle cx="32" cy="31" r="14" fill="${skin}"/>${hair}<path d="M12 64c2-12 10-17 20-17s18 5 20 17z" fill="hsl(${(hue + 180) % 360} 30% 35%)"/>${age < 12 ? '' : ''}</svg>`;
  };

  /* ---------------- PAINEL ---------------- */
  function series(key) { return App.history.map((h) => h[key]); }
  function years() { return App.history.map((h) => h.year); }
  function spark(canvas, values) {
    const dpr = window.devicePixelRatio || 1, w = canvas.clientWidth || 140, h = 26;
    canvas.width = w * dpr; canvas.height = h * dpr;
    const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    const v = values.filter((x) => isFinite(x)); if (v.length < 2) return;
    const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1;
    ctx.strokeStyle = Ch.css('--series-1'); ctx.lineWidth = 1.5; ctx.beginPath();
    values.forEach((x, k) => { if (!isFinite(x)) return; const px = k / (values.length - 1) * (w - 2) + 1, py = h - 2 - (x - lo) / r * (h - 4); k ? ctx.lineTo(px, py) : ctx.moveTo(px, py); });
    ctx.stroke();
  }
  const KPIS = [
    ['population', 'População', ni],
    ['meanAge', 'Idade média', (v) => nf(v) + ' anos'],
    ['meanDestinyKnown', 'Idade de morte média conhecida', (v) => nf(v) + ' anos', 'adultos vivos que conhecem a data'],
    ['gdpPc', 'PIB por habitante', money],
    ['unemployment', 'Desemprego', (v) => pc(v)],
    ['wealthGini', 'Gini da riqueza', (v) => nf(v, 3)],
    ['tfr', 'Fecundidade', (v) => nf(v, 2)],
    ['marriageRate', 'Casamentos ‰ adultos', (v) => nf(v)],
    ['divorceRate', 'Divórcios ‰ adultos', (v) => nf(v)],
    ['highAnxiety', 'Ansiedade alta', (v) => pc(v)],
    ['wellbeing', 'Bem-estar médio', (v) => nf(v)],
    ['religiousShare', 'Têm religião', (v) => pc(v)],
    ['trust', 'Confiança nas instituições', (v) => nf(v)],
    ['disclosure', 'Data revelada publicamente', (v) => pc(v)],
  ];
  function renderDashboard() {
    const H = App.history; if (!H.length) return;
    const last = H[H.length - 1], ref = H[Math.max(0, H.length - 11)];
    const kp = $('#kpis');
    if (!kp.children.length) kp.innerHTML = KPIS.map(([k, l, , tip]) => `<div class="kpi" title="${esc(tip || l)}"><div class="label">${l}</div><div class="value" data-k="${k}">—</div><div class="delta" data-d="${k}"></div><canvas data-s="${k}"></canvas></div>`).join('');
    for (const [k, , f] of KPIS) {
      $(`[data-k="${k}"]`, kp).textContent = f(last[k]);
      const d = last[k] - ref[k];
      $(`[data-d="${k}"]`, kp).textContent = H.length > 1 ? `${d >= 0 ? '▲' : '▼'} ${f(Math.abs(d)).replace('C$ ', '')} em ${last.year - ref.year} anos` : 'ano 0';
      spark($(`[data-s="${k}"]`, kp), series(k));
    }
    const x = years();
    Ch.line($('#c-pop'), { x, series: [{ name: 'População', values: series('population') }], yFmt: F.compact });
    Ch.line($('#c-vital'), { x: x.slice(1), series: [{ name: 'Nascimentos', values: series('birthRate').slice(1) }, { name: 'Mortes', values: series('deathRate').slice(1) }], yFmt: F.num(1) });
    Ch.pyramid($('#c-pyr'), { a: H[0].pyramid, b: last.pyramid });
    const ctrl = App.summary && App.summary.params && App.summary.params.control;
    Ch.bars($('#c-dest'), { values: ctrl ? last.daHistAll : last.daHist, compare: ctrl ? H[0].daHistAll : H[0].daHist, labels: last.daHist.map((_, k) => String(k * 5)), tipLabels: last.daHist.map((_, k) => `morte entre ${k * 5} e ${k * 5 + 4} anos`), color: 'var(--series-4)', valueName: 'Agora', compareName: 'Ano 0', yFmt: F.compact });
    Ch.line($('#c-gdp'), { x, series: [{ name: 'PIB por habitante', values: series('gdpPc') }], yFmt: F.compact });
    Ch.line($('#c-gini'), { x, series: [{ name: 'Riqueza', values: series('wealthGini') }, { name: 'Renda', values: series('incomeGini') }], yFmt: F.num(2) });
    Ch.line($('#c-unemp'), { x, series: [{ name: 'Desemprego', values: series('unemployment') }], yFmt: F.pct(0), tipFmt: F.pct(1), zero: true });
    Ch.line($('#c-pension'), { x, series: [{ name: 'Saldo previdenciário', values: series('pensionBalanceGdp') }], yFmt: F.pct(0), tipFmt: F.pct(2) });
    Ch.line($('#c-tfr'), { x: x.slice(1), series: [{ name: 'Fecundidade', values: series('tfr').slice(1) }], yFmt: F.num(1), tipFmt: F.num(2) });
    Ch.line($('#c-marr'), { x: x.slice(1), series: [{ name: 'Casamentos', values: series('marriageRate').slice(1) }, { name: 'Divórcios', values: series('divorceRate').slice(1) }], yFmt: F.num(0), tipFmt: F.num(1) });
    Ch.line($('#c-psy'), { x, series: [{ name: 'Ansiedade', values: series('anxiety') }, { name: 'Bem-estar', values: series('wellbeing') }, { name: 'Sentido', values: series('meaning') }, { name: 'Confiança', values: series('trust') }], yFmt: F.num(0), tipFmt: F.num(1) });
    Ch.line($('#c-hianx'), { x, series: [{ name: 'Ansiedade ≥ 70', values: series('highAnxiety') }], yFmt: F.pct(0), tipFmt: F.pct(1), zero: true });
    Ch.line($('#c-disc'), { x, series: [{ name: 'Revelaram', values: series('disclosure') }], yFmt: F.pct(0), zero: true });
    Ch.line($('#c-save'), { x, series: [{ name: 'Poupança', values: series('savingRate') }], yFmt: F.pct(0), tipFmt: F.pct(1) });
    const names = App.summary ? App.summary.religions.map((r) => r.name) : D.religions.map((r) => r.name);
    UI.Doc.religionChart($('#c-rel'), H, names, $('#l-rel'));
    // orientações
    const idx = D.strategies.map((_, k) => k).filter((k) => k > 0).sort((p, q) => last.strategies[q] - last.strategies[p]);
    Ch.hbars($('#c-strat'), { labels: idx.map((k) => D.strategies[k].name), values: idx.map((k) => last.strategies[k]), compare: idx.map((k) => H[0].strategies[k]), valueName: `Ano ${last.year}`, compareName: 'Ano 0', notes: idx.map((k) => D.strategies[k].desc), labelWidth: 120 });
    renderGroups(last, ctrl);
  }
  function renderGroups(h, ctrl) {
    const g = h.groups;
    const rows = [
      ['Pessoas (25–64)', (x) => ni(x.n)],
      ['Taxa de emprego', (x) => pc(x.employment)],
      ['Participação na força de trabalho', (x) => pc(x.participation)],
      ['Fora do trabalho por escolha', (x) => pc(x.out)],
      ['Empreendedores', (x) => pc(x.ent)],
      ['Ensino superior', (x) => pc(x.higherEd)],
      ['Vivem em união', (x) => pc(x.married)],
      ['Filhos (40–64 anos)', (x) => nf(x.kids40, 2)],
      ['Patrimônio médio', (x) => money(x.wealth)],
      ['Fração investida a longo prazo', (x) => pc(x.investShare, 0)],
      ['Ansiedade', (x) => nf(x.anxiety)],
      ['Bem-estar', (x) => nf(x.wellbeing)],
      ['Sentido de vida', (x) => nf(x.meaning)],
      ['Religiosidade', (x) => nf(x.relig)],
      ['Revelaram a data', (x) => pc(x.disclosed)],
    ];
    $('#t-groups').innerHTML = `<table><thead><tr><th>Indicador</th>${g.map((x) => `<th class="n">${esc(x.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(([l, f]) => `<tr><td>${l}</td>${g.map((x) => `<td class="n">${f(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    $('#groups-note').textContent = ctrl
      ? 'Grupo-controle: ninguém conhece a própria data. Os grupos são formados com a idade de morte real e funcionam como placebo — diferenças aqui refletem acaso ou efeitos de idade, não reação à data.'
      : 'Associações observadas, não efeitos causais isolados: os grupos diferem também em idade e composição. Use o grupo-controle (aba Experimentos) para comparar.';
  }

  /* ---------------- LINHA DO TEMPO ---------------- */
  const CATS = { politica: 'Política', economia: 'Economia', demografia: 'Demografia', familia: 'Família', religiao: 'Religião', cultura: 'Cultura', personagem: 'Personagens' };
  const evFilter = new Set(Object.keys(CATS));
  function renderTimeline() {
    const fl = $('#ev-filters');
    if (!fl.children.length) {
      fl.innerHTML = Object.entries(CATS).map(([k, v]) => `<span class="chip on" data-c="${k}">${v}</span>`).join('');
      $$('.chip', fl).forEach((c) => (c.onclick = () => { c.classList.toggle('on'); if (c.classList.contains('on')) evFilter.add(c.dataset.c); else evFilter.delete(c.dataset.c); renderTimeline(); }));
    }
    const minor = $('#ev-minor').checked;
    const q = $('#ev-search').value.trim().toLowerCase();
    const list = App.events.filter((e) => evFilter.has(e.cat) && (minor || !e.minor) && (!q || (e.title + ' ' + e.text).toLowerCase().includes(q))).slice().reverse().slice(0, 600);
    $('#events').innerHTML = list.length ? list.map((e) => `<details class="event c-${e.cat}"><summary><span class="yr">ano ${e.year}</span><span class="cat">${CATS[e.cat] || e.cat}</span><span>${esc(e.title)}</span></summary>
      <div class="body">${e.text ? `<div>${esc(e.text)}</div>` : ''}
      ${e.evidence && e.evidence.length ? `<table class="evidence"><tbody>${e.evidence.map(([k, v]) => `<tr><td class="muted">${esc(k)}</td><td><b>${esc(typeof v === 'number' ? ni(v) : v)}</b></td></tr>`).join('')}</tbody></table>` : ''}
      <div class="rule"><span class="tag EVENTO">EVENTO</span> gerado por regra — ${esc(e.rule || '')}</div>
      ${e.people && e.people.length ? `<div class="small" style="margin-top:6px">Pessoas: ${e.people.map((p) => `<span class="link" data-person="${p}">#${p}</span>`).join(' ')}</div>` : ''}</div></details>`).join('') : '<p class="muted">Nenhum evento com esses filtros.</p>';
    $$('[data-person]', $('#events')).forEach((a) => (a.onclick = () => openPerson(+a.dataset.person)));
  }

  /* ---------------- INDIVÍDUOS ---------------- */
  async function doSearch(ev) {
    if (ev) ev.preventDefault();
    if (!App.history.length) return toast('Crie a civilização primeiro.');
    const fd = new FormData($('#search-form'));
    const q = { text: fd.get('text'), alive: fd.get('alive'), strategy: fd.get('strategy'), famous: !!fd.get('famous'), limit: 80 };
    for (const k of ['minAge', 'maxAge', 'minDeath', 'maxDeath']) if (fd.get(k) !== '') q[k] = +fd.get(k);
    const res = await App.W.call('search', { q });
    $('#results').innerHTML = res.length ? `<table><thead><tr><th>Nome</th><th class="n">Idade</th><th class="n">Morre aos</th><th>Situação</th><th>Orientação</th><th>Ocupação</th></tr></thead><tbody>${res.map((p) => `<tr class="click" data-id="${p.id}"><td>${esc(p.name)}${p.fame >= 60 ? ' ★' : ''}</td><td class="n">${p.age}</td><td class="n">${p.deathAge}${p.known ? (p.disclosed ? '' : ' <span class="muted small">(privado)</span>') : ' <span class="muted small">(desconhece)</span>'}</td><td>${p.status === 0 ? (p.remaining === 0 ? 'último ano' : `faltam ${p.remaining}`) : p.status === 1 ? `morreu no ano ${p.endYear}` : 'emigrou'}</td><td>${D.strategies[p.strategy].name}</td><td>${esc(D.professions[p.prof].name)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Ninguém encontrado.</p>';
    $$('tr[data-id]', $('#results')).forEach((tr) => (tr.onclick = () => openPerson(+tr.dataset.id)));
  }
  async function openPerson(id) {
    switchTab('people');
    App.profileId = id;
    const p = await App.W.call('person', { id });
    const el = $('#profile');
    const link = (q) => (q ? `<span class="link" data-person="${q.id}">${esc(q.name)}</span> <span class="muted small">(${q.status === 1 ? `†${q.deathAge}` : `${q.age} anos${q.known ? ` · morre aos ${q.deathAge}` : ''}`})</span>` : '—');
    const bar = (label, v, max = 100) => `<span>${label}</span><div class="track"><div class="fill" style="width:${Math.max(0, Math.min(100, 100 * v / max))}%"></div></div><span class="small">${Math.round(v)}</span>`;
    const R = App.summary ? App.summary.religions : D.religions;
    const age = p.age;
    const statusTxt = p.status === 0 ? `${age} anos, vive` : p.status === 1 ? `morreu no ano ${p.endYear}, aos ${p.deathAge} anos` : `emigrou no ano ${p.endYear}`;
    const destiny = p.known
      ? `<span class="pill strong">Morrerá aos <b>${p.deathAge}</b> (ano ${p.deathYear})</span><span class="pill">Sabe desde o ano ${p.revealYear}</span><span class="pill">${p.disclosed ? 'Data pública' : 'Data mantida em sigilo'}</span>${p.status === 0 ? `<span class="pill">Faltam ${p.remaining} anos</span>` : ''}`
      : `<span class="pill">Ainda não conhece a data</span><span class="pill muted">Idade de morte (dado da simulação, desconhecido pela pessoa): ${p.deathAge}</span>`;
    const lifeHtml = p.life.map((e) => {
      let t = D.lifeEventNames[e.type] || 'Evento';
      if (e.type === D.EV.REVEAL) t += `: morrerá aos ${e.arg}`;
      if (e.type === D.EV.STRATEGY) t += `: ${D.strategies[e.arg].name}`;
      if (e.type === D.EV.CONVERT) t += `: ${R[e.arg] ? R[e.arg].name : ''}`;
      if (e.type === D.EV.INHERIT || e.type === D.EV.ANNUITY || e.type === D.EV.BUSINESS || e.type === D.EV.CREDITDENIED) t += ` (${money(e.arg)})`;
      if ([D.EV.MARRY, D.EV.DIVORCE, D.EV.WIDOW, D.EV.CHILD, D.EV.ORPHAN, D.EV.LOSTCHILD, D.EV.BORN].includes(e.type)) t += ` — <span class="link" data-person="${e.arg}">#${e.arg}</span>`;
      if (e.type === D.EV.DIED) t += ` aos ${e.arg} anos`;
      return `<div><b>ano ${e.year}</b> · ${t}</div>`;
    }).join('');
    const kids = p.children.map(link).join('<br>') || '—';
    el.innerHTML = `<div class="profile-head">${App.avatar(p, 64)}<div><h2 style="margin:0">${esc(p.name)} <span class="muted small">#${p.id}</span></h2><div class="muted">${statusTxt} · ${p.sex ? 'homem' : 'mulher'}${p.immigrant ? ' · imigrante' : ''}${p.fame >= 50 ? ` · figura pública (${p.fame})` : ''}</div></div></div>
      <div class="destiny">${destiny}</div>
      <div class="toolbar"><button class="btn small" id="follow">Acompanhar família</button><span class="small muted">Orientação de vida: <b>${D.strategies[p.strategy].name}</b>${p.strategy ? ' — ' + D.strategies[p.strategy].desc : ''}</span></div>
      <div class="two" style="margin-top:12px">
        <div><h3>Personalidade e capacidades</h3><div class="bars-mini">${bar('Abertura', p.traits.O)}${bar('Conscienciosidade', p.traits.C)}${bar('Extroversão', p.traits.E)}${bar('Amabilidade', p.traits.A)}${bar('Neuroticismo', p.traits.N)}${bar('QI', p.traits.iq, 160)}</div>
          <h3 style="margin-top:12px">Valores</h3><div class="bars-mini">${bar('Família', p.values.family)}${bar('Carreira', p.values.career)}${bar('Prazer', p.values.pleasure)}${bar('Legado', p.values.legacy)}${bar('Altruísmo', p.values.altruism)}${bar('Privacidade', p.values.privacy)}${bar('Peso do horizonte alheio', p.values.horizonCare)}</div></div>
        <div><h3>Estado psicológico</h3><div class="bars-mini">${bar('Ansiedade', p.anxiety)}${bar('Bem-estar', p.wellbeing)}${bar('Sentido', p.meaning)}${bar('Confiança', p.trust)}</div>
          <h3 style="margin-top:12px">Vida material</h3><div class="small">${D.eduNames[p.edu]}${p.studying ? ' (estudando)' : ''} · ${esc(D.professions[p.prof].name)} · ${D.jobNames[p.job]}<br>Renda anual ${money(p.income)} · Patrimônio ${money(p.wealth)}${p.bizCap ? ` · Negócio ${money(p.bizCap)}` : ''}${p.debt > 1 ? ` · Dívida ${money(p.debt)}` : ''}<br>${p.contribYears} anos de contribuição${p.annuity ? ` · Anuidade ${money(p.annuity)}/ano` : ''}${p.insured ? ' · tem seguro de vida' : ''}</div>
          <h3 style="margin-top:12px">Crenças e política</h3><div class="small">${esc(R[p.religion] ? R[p.religion].name : '')} (religiosidade ${p.relig}/100; para esta pessoa a fé ${p.religCoef > 15 ? 'tende a acalmar' : p.religCoef < -15 ? 'tende a agravar a ansiedade' : 'quase não altera a ansiedade'})<br>Ideologia econômica ${p.ideo > 25 ? 'à direita' : p.ideo < -25 ? 'à esquerda' : 'de centro'} (${p.ideo}) · inclinação autoritária ${p.auth}/100${p.movement ? '<br>Movimentos: ' + [1, 2, 4].filter((b) => p.movement & b).map((b) => App.summary.politics.defs[b].name).join(', ') : ''}</div>
          <h3 style="margin-top:12px">Objetivos e medos</h3><div class="small">Objetivo: ${D.goals[p.goal]}. Medo: ${D.fears[p.fear]}. Interesses: ${D.interests[p.interests[0]]}, ${D.interests[p.interests[1]]}. Deseja ${p.wantKids} filho(s); tem ${p.nChildren}.</div></div>
      </div>
      <div class="two" style="margin-top:12px">
        <div><h3>Família</h3><div class="small">Mãe: ${link(p.mother)}<br>Pai: ${link(p.father)}<br>Cônjuge atual: ${link(p.spouse)}${p.spouse && p.marriageYear > -32000 ? ` <span class="muted">desde o ano ${p.marriageYear}</span>` : ''}${p.pastSpouses.length ? `<br>Uniões anteriores: ${p.pastSpouses.map(link).join(', ')}` : ''}<br>Irmãos: ${p.siblings.map(link).join(', ') || '—'}<br>Filhos:<br>${kids}<br>Netos: ${p.grandchildren.length}</div>
          <h3 style="margin-top:12px">Amizades</h3><div class="small">${p.friends.map(link).join('<br>') || '—'}</div></div>
        <div><h3>Diário de vida</h3><div class="lifelog">${lifeHtml || '<span class="muted">Sem registros.</span>'}</div></div>
      </div>`;
    $$('[data-person]', el).forEach((a) => (a.onclick = () => openPerson(+a.dataset.person)));
    $('#follow').onclick = () => { if (!App.followed.some((f) => f.id === p.id)) App.followed.push({ id: p.id, name: p.name }); renderFollowed(); showFamily(p.id); switchTab('families'); };
  }

  /* ---------------- FAMÍLIAS ---------------- */
  function renderFollowed() {
    const el = $('#followed');
    el.innerHTML = App.followed.length ? App.followed.map((f) => `<span class="chip ${App.familyRoot === f.id ? 'on' : ''}" data-id="${f.id}">${esc(f.name)}<span class="x" data-x="${f.id}">×</span></span>`).join('') : '<span class="muted small">nenhuma</span>';
    $$('.chip', el).forEach((c) => (c.onclick = (ev) => {
      if (ev.target.dataset.x) { App.followed = App.followed.filter((f) => f.id !== +ev.target.dataset.x); renderFollowed(); return; }
      showFamily(+c.dataset.id);
    }));
  }
  async function showFamily(id) {
    App.familyRoot = id; renderFollowed();
    const fam = await App.W.call('family', { id });
    const Y = fam.year;
    const ppl = fam.people;
    const byId = new Map(ppl.map((p) => [p.id, p]));
    const root = byId.get(id);
    // geração relativa
    const gen = new Map([[id, 0]]);
    let changed = true, guard = 0;
    while (changed && guard++ < 10) {
      changed = false;
      for (const p of ppl) {
        if (gen.has(p.id)) continue;
        for (const q of ppl) {
          if (!gen.has(q.id)) continue;
          const g = gen.get(q.id);
          if (p.mother === q.id || p.father === q.id) { gen.set(p.id, g + 1); changed = true; break; }
          if (q.mother === p.id || q.father === p.id) { gen.set(p.id, g - 1); changed = true; break; }
          if (p.spouse === q.id || q.spouse === p.id || p.spouses.includes(q.id) || q.spouses.includes(p.id)) { gen.set(p.id, g); changed = true; break; }
        }
      }
    }
    const minY = Math.min(...ppl.map((p) => p.birthYear)), maxY = Math.max(Y + 5, ...ppl.map((p) => p.birthYear + p.deathAge));
    const pos = (y) => ((y - minY) / (maxY - minY) * 100).toFixed(2) + '%';
    const groups = new Map();
    for (const p of ppl) { const g = gen.has(p.id) ? gen.get(p.id) : 9; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); }
    const gname = (g) => ({ '-2': 'Avós', '-1': 'Pais, tios e tias', 0: 'Geração de ' + root.name.split(' ')[0], 1: 'Filhos e genros/noras', 2: 'Netos', 3: 'Bisnetos', 9: 'Outros' }[g] || 'Geração ' + g);
    const cols = Ch.SERIES();
    let html = `<div class="ll-row"><div></div><div class="ll-track small muted" style="height:18px">${[minY, Math.round((minY + maxY) / 2), maxY].map((y, k) => `<span style="position:absolute;left:${pos(y)};transform:translateX(${k === 0 ? '0' : k === 2 ? '-100%' : '-50%'})">ano ${y}</span>`).join('')}</div></div>`;
    for (const g of Array.from(groups.keys()).sort((a, b) => a - b)) {
      html += `<div class="ll-gen">${gname(g)}</div>`;
      for (const p of groups.get(g).sort((a, b) => a.birthYear - b.birthYear)) {
        const end = p.status === 0 ? Y : p.endYear;
        const dY = p.birthYear + p.deathAge;
        const color = p.sex ? cols[0] : cols[4];
        const knowsTxt = p.status !== 0 ? '' : p.known ? `sabe: morrerá no ano ${dY}` : 'ainda não sabe';
        html += `<div class="ll-row"><div class="ll-name"><span class="link" data-person="${p.id}">${esc(p.name)}</span> <span class="muted small">${p.status === 1 ? `†${p.deathAge}` : p.status === 2 ? 'emigrou' : `${p.age}a`}</span></div>
          <div class="ll-track" title="${esc(p.name)} — nasceu no ano ${p.birthYear}; ${p.status === 1 ? `morreu no ano ${p.endYear} aos ${p.deathAge}` : p.status === 2 ? `emigrou no ano ${p.endYear}` : knowsTxt}">
          <div class="ll-bar" style="left:${pos(p.birthYear)};width:calc(${pos(end)} - ${pos(p.birthYear)});background:${color};${p.id === id ? 'outline:2px solid var(--text);' : ''}"></div>
          ${p.status === 0 ? `<div class="ll-future" style="left:${pos(Y)};width:calc(${pos(dY)} - ${pos(Y)});border-color:${p.known ? color : 'var(--axis)'}"></div>` : ''}
          <div class="ll-now" style="left:${pos(Y)}"></div></div></div>`;
      }
    }
    $('#lifelines').innerHTML = html;
    $('#fam-title').textContent = `Linhas de vida — família de ${root.name}`;
    $$('[data-person]', $('#lifelines')).forEach((a) => (a.onclick = () => openPerson(+a.dataset.person)));
  }

  /* ---------------- GERAÇÕES ---------------- */
  const GEN_METRICS = [
    ['higherEd', 'Ensino superior', (v) => pc(v, 0)], ['everMarried', 'Já se casaram', (v) => pc(v, 0)], ['divorced', 'Já se divorciaram', (v) => pc(v, 0)],
    ['kids', 'Filhos por pessoa (45+)', (v) => nf(v, 2)], ['disclosed', 'Revelaram a data', (v) => pc(v, 0)], ['religious', 'Têm religião', (v) => pc(v, 0)],
    ['relig', 'Religiosidade', (v) => nf(v, 1)], ['anxiety', 'Ansiedade', (v) => nf(v, 1)], ['wellbeing', 'Bem-estar', (v) => nf(v, 1)],
    ['wealth40', 'Patrimônio aos 35–50', money], ['meanDestiny', 'Idade de morte média (verificação: deve ser estável)', (v) => nf(v, 1)],
  ];
  let cohortsCache = null;
  async function renderGens(refresh) {
    const sel = $('#gen-metric');
    if (!sel.children.length) { sel.innerHTML = GEN_METRICS.map(([k, l]) => `<option value="${k}">${l}</option>`).join('') + D.strategies.slice(1).map((s, k) => `<option value="s${k + 1}">Orientação: ${s.name}</option>`).join(''); sel.onchange = () => renderGens(false); }
    if (!App.history.length) return;
    if (refresh || !cohortsCache) cohortsCache = await App.W.call('cohorts');
    const C = cohortsCache;
    const key = sel.value;
    let label, f, get;
    if (key[0] === 's') { const k = +key.slice(1); label = 'Orientação: ' + D.strategies[k].name; f = (v) => pc(v, 1); get = (c) => c.strategies[k]; }
    else { const m = GEN_METRICS.find((x) => x[0] === key); label = m[1]; f = m[2]; get = (c) => c[key]; }
    $('#gen-title').textContent = `${label} — por década de nascimento`;
    const labels = C.map((c) => `${c.decade}s`);
    Ch.bars($('#c-gen'), { values: C.map(get), labels, tipLabels: C.map((c) => `Nascidos nos anos ${c.decade} a ${c.decade + 9}${c.decade < 0 ? ' (antes da Revelação)' : ''} — ${ni(c.n)} pessoas`), colors: C.map((c) => (c.decade >= 0 ? 'var(--series-1)' : 'var(--series-7)')), yFmt: (v) => f(v), tipFmt: f, valueName: label, labelRotate: C.length > 12 });
    $('#t-gen').innerHTML = `<table><thead><tr><th>Nascidos em</th><th class="n">Pessoas</th><th class="n">Vivos</th><th class="n">Destino médio</th><th class="n">Ens. superior</th><th class="n">Casaram</th><th class="n">Divorciaram</th><th class="n">Filhos</th><th class="n">Revelaram</th><th class="n">Religiosos</th><th class="n">Ansiedade</th><th class="n">Bem-estar</th><th>Orientação mais comum</th></tr></thead><tbody>${C.map((c) => {
      const top = c.strategies.map((v, k) => [v, k]).filter(([, k]) => k > 0).sort((a, b) => b[0] - a[0])[0];
      return `<tr><td>${c.decade} a ${c.decade + 9}</td><td class="n">${ni(c.n)}</td><td class="n">${ni(c.alive)}</td><td class="n">${nf(c.meanDestiny)}</td><td class="n">${pc(c.higherEd, 0)}</td><td class="n">${pc(c.everMarried, 0)}</td><td class="n">${pc(c.divorced, 0)}</td><td class="n">${nf(c.kids, 2)}</td><td class="n">${pc(c.disclosed, 0)}</td><td class="n">${pc(c.religious, 0)}</td><td class="n">${nf(c.anxiety)}</td><td class="n">${nf(c.wellbeing)}</td><td>${top && top[0] > 0 ? D.strategies[top[1]].name + ' ' + pc(top[0], 0) : '—'}</td></tr>`;
    }).join('')}</tbody></table>`;
  }

  /* ---------------- INSTITUIÇÕES ---------------- */
  App.religionGroups = function (names) {
    // até 8 grupos: tradicionais principais + sem religião + novos movimentos; resto em "Outras"
    const idx = names.map((_, k) => k);
    const groups = [{ name: 'Católica', idx: [0] }, { name: 'Evangélica', idx: [1] }, { name: 'Sem religião', idx: [5] }, { name: 'Ateu / agnóstico', idx: [6] }];
    const news = idx.filter((k) => k >= 7);
    news.slice(0, 3).forEach((k) => groups.push({ name: names[k], idx: [k] }));
    groups.push({ name: 'Outras (espírita, afro, outras' + (news.length > 3 ? ', novos' : '') + ')', idx: [2, 3, 4].concat(news.slice(3)) });
    return groups;
  };
  function renderInstitutions() {
    const s = App.summary; if (!s) return;
    const laws = s.laws, ld = s.politics.lawDefs, e = s.econ;
    const lawRows = [
      ['Idade mínima de aposentadoria', `${e.pensionAge} anos`], ['Contribuição previdenciária', pc(e.pensionRate, 0)], ['Imposto de renda', pc(e.taxIncome, 0)], ['Imposto sobre herança', pc(e.inheritanceTax, 0)],
    ].map(([a, b]) => `<tr><td>${a}</td><td class="n"><b>${b}</b></td></tr>`).join('') +
      Object.keys(laws).map((k) => { const hist = s.politics.lawHistory.filter((l) => l.key === k); const pass = hist.find((l) => l.passed); return `<tr><td>${esc(ld[k] ? ld[k].name : k)}</td><td class="n">${laws[k] ? `<b class="good">em vigor</b> desde ${pass ? pass.year : '?'}` : hist.length ? `<span class="bad">rejeitada</span> (${hist.length}×)` : '<span class="muted">não proposta</span>'}</td></tr>`; }).join('');
    $('#laws').innerHTML = `<table><tbody>${lawRows}</tbody></table>`;
    const parties = s.politics.parties;
    Ch.seats($('#c-seats'), { parties, height: 200 });
    $('#parties').innerHTML = parties.map((p, k) => `<span><i style="background:var(--series-${(k % 8) + 1})"></i>${esc(p.name)} (${p.short}) — ${p.seats}${k === s.politics.gov ? ' · governo' : ''}</span>`).join('');
    const mv = s.politics.movements, defs = s.politics.defs;
    $('#movements').innerHTML = `<table><tbody>${[1, 2, 4].map((b) => `<tr><td>${defs[b].name}<div class="muted small">${defs[b].desc}</div></td><td class="n">${mv[b].founded >= 0 ? `fundado no ano ${mv[b].founded}<br><b>${ni(mv[b].members)}</b> membros` : `<span class="muted">não fundado (${ni(mv[b].members)} simpatizantes)</span>`}</td></tr>`).join('')}</tbody></table>${s.params.control ? '<p class="muted small">No grupo-controle não há grupos definidos pela data.</p>' : ''}`;
    const last = App.history[App.history.length - 1];
    $('#markets').innerHTML = `<table><tbody>
      <tr><td>Seguro de vida</td><td class="n">${e.ins.active ? (e.ins.transformed >= 0 ? 'transformado (preço individual)' : `ativo · ${ni(e.ins.policies)} apólices`) : `<span class="bad">colapsou no ano ${e.ins.collapsed}</span>`}</td></tr>
      <tr><td>Sinistralidade recente</td><td class="n">${e.ins.lossHist.slice(-5).map((x) => nf(x, 2)).join(' · ') || '—'}</td></tr>
      <tr><td>Anuidades vitalícias</td><td class="n">${e.ann.active ? `ativas · ${ni(e.ann.annuitants)} beneficiários · carregamento ${nf(e.ann.extra)} anos` : `<span class="bad">fechou no ano ${e.ann.collapsed}</span>`}</td></tr>
      <tr><td>Prêmio de risco do crédito</td><td class="n">${pc(e.creditPremium)}</td></tr>
      <tr><td>Perda média dos bancos</td><td class="n">${pc(e.bankLossEMA, 2)}</td></tr>
      <tr><td>Pedidos de crédito negados (último ano)</td><td class="n">${pc(last.creditDeniedShare)}</td></tr>
      <tr><td>Juro real do capital</td><td class="n">${pc(e.r)}</td></tr>
      <tr><td>Dívida pública</td><td class="n">${pc(last.govDebtGdp, 0)} do PIB</td></tr>
      <tr><td>Heranças</td><td class="n">${pc(last.inheritFlowGdp)} do PIB</td></tr>
      <tr><td>Contribuições de quem morreu antes de se aposentar</td><td class="n">${pc(last.contribLostGdp, 2)} do PIB</td></tr>
      <tr><td>Previdência por capitalização</td><td class="n">${e.capitalizationYear >= 0 ? 'desde o ano ' + e.capitalizationYear : 'não'}</td></tr></tbody></table>`;
    const lh = s.politics.lawHistory.slice().reverse();
    $('#votes').innerHTML = lh.length ? `<table><thead><tr><th>Ano</th><th>Proposta</th><th>Resultado</th><th class="n">Cadeiras a favor</th><th class="n">Apoio popular</th></tr></thead><tbody>${lh.map((l) => `<tr><td>${l.year}</td><td>${esc(l.name)}</td><td>${l.passed ? '<b class="good">aprovada</b>' : '<span class="bad">rejeitada</span>'}</td><td class="n">${l.seats}</td><td class="n">${pc(l.popular, 0)}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhuma votação ainda.</p>';
    const el = s.politics.elections;
    if (el.length) {
      const ex = el.map((x) => x.year);
      const sers = parties.slice(0, 8).map((p, k) => ({ name: p.short, values: el.map((x) => (x.results[k] ? x.results[k].votes : NaN)) }));
      Ch.line($('#c-elect'), { x: ex, series: sers, yFmt: F.pct(0), tipFmt: F.pct(1), directLabels: false, zero: true });
      $('#l-elect').innerHTML = sers.map((s2, k) => `<span><i style="background:var(--series-${k + 1})"></i>${esc(parties[k].name)}</span>`).join('');
    }
    Ch.line($('#c-trust'), { x: years(), series: [{ name: 'Confiança média', values: series('trust') }], yFmt: F.num(0), tipFmt: F.num(1) });
    const shares = last.religionShares;
    $('#religions').innerHTML = `<table><thead><tr><th>Crença</th><th>Tipo</th><th class="n">Ano 0</th><th class="n">Agora</th><th>Origem e doutrina</th></tr></thead><tbody>${s.religions.map((r, k) => `<tr><td>${esc(r.name)}</td><td>${{ tradicional: 'tradicional', secular: 'sem religião', novo: 'novo movimento religioso', filosofia: 'corrente filosófica' }[r.kind]}</td><td class="n">${pc(App.history[0].religionShares[k] || 0)}</td><td class="n">${pc(shares[k] || 0)}</td><td class="small">${r.founded != null ? `fundado no ano ${r.founded} — “${esc(r.doctrine)}”` : ''}</td></tr>`).join('')}</tbody></table>`;
  }

  /* ---------------- EXPERIMENTOS ---------------- */
  const EXP_KEYS = [
    ['population', 'População', F.compact], ['tfr', 'Fecundidade', F.num(2)], ['marriedShare', 'Adultos em união', F.pct(0)], ['divorceRate', 'Divórcios ‰', F.num(1)],
    ['savingRate', 'Poupança das famílias', F.pct(0)], ['unemployment', 'Desemprego', F.pct(1)], ['wealthGini', 'Gini da riqueza', F.num(3)], ['gdpPc', 'PIB por habitante', F.compact],
    ['higherEd', 'Ensino superior (25–64)', F.pct(0)], ['pensionBalanceGdp', 'Saldo previdenciário (% PIB)', F.pct(1)], ['anxiety', 'Ansiedade média', F.num(1)], ['wellbeing', 'Bem-estar', F.num(1)],
    ['religiousShare', 'Têm religião', F.pct(0)], ['trust', 'Confiança', F.num(1)], ['coupleDestinyCorr', 'Correlação de destinos no casal', F.num(2)], ['K_Y', 'Capital / PIB', F.num(2)],
  ];
  let expWorker = null;
  async function runExperiment(ev) {
    ev.preventDefault();
    const fd = new FormData(ev.target);
    const seeds = String(fd.get('seeds')).split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12);
    if (!seeds.length) return toast('Informe ao menos uma semente.');
    const years = Math.max(5, Math.min(300, +fd.get('years') || 60)), popSize = +fd.get('pop'), control = !!fd.get('control');
    const params = App.summary ? Object.assign({}, App.summary.params) : {};
    delete params.seed; delete params.popSize; delete params.control;
    if (expWorker) expWorker.terminate();
    const prog = $('#exp-progress');
    expWorker = makeWorker((m) => { if (m.type === 'expProgress') prog.textContent = `rodando… ${Math.round(100 * m.done / m.total)}% (${seeds.length * (control ? 2 : 1)} simulações)`; });
    $('#exp-run').disabled = true;
    const t0 = Date.now();
    try {
      const r = await expWorker.call('experiment', { seeds, years, popSize, control, params, keys: EXP_KEYS.map((k) => k[0]) });
      prog.textContent = `concluído em ${Math.round((Date.now() - t0) / 1000)} s`;
      renderExperiment(r, control);
    } catch (e) { console.error(e); prog.textContent = 'erro: ' + e.message; }
    $('#exp-run').disabled = false;
    expWorker.terminate(); expWorker = null;
  }
  function stats(arr) { const v = arr.filter((x) => isFinite(x)); const m = v.reduce((a, b) => a + b, 0) / (v.length || 1); const sd = Math.sqrt(v.reduce((a, b) => a + (b - m) * (b - m), 0) / Math.max(1, v.length - 1)); return { m, sd, n: v.length }; }
  function renderExperiment(r, control) {
    const T = r.runs.filter((x) => !x.control), C = r.runs.filter((x) => x.control);
    const x = Array.from({ length: r.years + 1 }, (_, k) => k);
    const lastAvg = (run, key) => { const s = run.series[key]; const tail = s.slice(-5).filter(isFinite); return tail.reduce((a, b) => a + b, 0) / (tail.length || 1); };
    let rows = '';
    for (const [k, label, f] of EXP_KEYS) {
      const t = stats(T.map((run) => lastAvg(run, k))), c = control ? stats(C.map((run) => lastAvg(run, k))) : null;
      let verdict = '';
      if (c) {
        const diffs = T.map((run, q) => lastAvg(run, k) - lastAvg(C[q], k));
        const pos = diffs.filter((d) => d > 0).length, neg = diffs.filter((d) => d < 0).length;
        const ds = stats(diffs);
        const consistent = (pos === diffs.length || neg === diffs.length) && Math.abs(ds.m) > 2 * ds.sd / Math.sqrt(Math.max(1, ds.n));
        verdict = `<td class="n">${f(ds.m).replace('NaN', '—')}</td><td>${consistent ? `<b>${ds.m > 0 ? 'maior' : 'menor'} no tratamento em todas as sementes</b>` : `<span class="muted">sem diferença consistente (${pos}+ / ${neg}−)</span>`}</td>`;
      }
      rows += `<tr><td>${label}</td><td class="n">${f(t.m)} <span class="muted">± ${f(t.sd)}</span></td>${c ? `<td class="n">${f(c.m)} <span class="muted">± ${f(c.sd)}</span></td>${verdict}` : ''}</tr>`;
    }
    // frequência de eventos entre sementes
    const norm = (t) => t.replace(/\(.*?\)/g, '').replace(/[\d.,]+%?/g, '#').replace(/\s+/g, ' ').replace(/^Eleição do ano # : .*/, 'Eleição').trim();
    const freq = new Map();
    for (const run of T) { const seen = new Set(); for (const e of run.events) { const k2 = norm(e.title); if (seen.has(k2) || /^Eleição|revela publicamente|Dia da Revelação|grupo-controle/.test(k2)) continue; seen.add(k2); if (!freq.has(k2)) freq.set(k2, []); freq.get(k2).push(e.year); } }
    const fr = Array.from(freq.entries()).sort((a, b) => b[1].length - a[1].length || a[1][0] - b[1][0]).slice(0, 30);
    $('#exp-results').innerHTML = `<div class="card"><h3>Resumo — média dos últimos 5 anos (${r.years} anos, ${ni(r.popSize)} habitantes, ${T.length} semente(s))</h3>
      <div class="table-wrap"><table><thead><tr><th>Indicador</th><th class="n">Tratamento (média ± dp)</th>${control ? '<th class="n">Controle</th><th class="n">Diferença</th><th>Consistência entre sementes</th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>
      <p class="muted small">“Consistente” exige o mesmo sinal em todas as sementes e média maior que duas vezes o erro-padrão. É uma diferença produzida pelas regras do modelo, não uma previsão sobre o mundo real.</p></div>
      <div class="card"><h3>Eventos que se repetem entre sementes (tratamento)</h3><div class="table-wrap"><table><thead><tr><th>Evento</th><th class="n">Sementes</th><th class="n">Ano médio</th></tr></thead><tbody>${fr.map(([k2, ys]) => `<tr><td>${esc(k2)}</td><td class="n">${ys.length}/${T.length}</td><td class="n">${nf(ys.reduce((a, b) => a + b, 0) / ys.length, 0)}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="exp-grid">${EXP_KEYS.map(([k, label]) => `<div class="card"><h3>${label}</h3><div class="chart-box" id="exp-${k}"></div></div>`).join('')}</div>`;
    for (const [k, label, f] of EXP_KEYS) {
      const sers = T.map((run) => ({ name: 'Tratamento · ' + run.seed, values: run.series[k], color: 'var(--series-1)', alpha: 0.75 }))
        .concat(C.map((run) => ({ name: 'Controle · ' + run.seed, values: run.series[k], color: 'var(--series-2)', alpha: 0.75, dash: [4, 3] })));
      Ch.line($('#exp-' + k), { x, series: sers, yFmt: f, directLabels: false });
    }
    const legend = document.createElement('div'); legend.className = 'legend card';
    legend.innerHTML = `<span><i style="background:var(--series-1)"></i>Tratamento (com a data)</span>${control ? '<span><i style="background:var(--series-2)"></i>Controle (sem a data, tracejado)</span>' : ''}`;
    $('#exp-results').insertBefore(legend, $('.exp-grid', $('#exp-results')));
  }

  /* ---------------- salvar / carregar ---------------- */
  async function save() {
    const name = prompt('Nome do salvamento:', `${App.summary.params.seed} · ano ${App.summary.year}${App.summary.params.control ? ' · controle' : ''}`);
    if (!name) return;
    busy(true, 'Salvando…');
    try {
      const snap = await App.W.call('serialize');
      await UI.Storage.save(name, snap, { year: snap.year, seed: snap.params.seed, pop: snap.pop.n, control: snap.params.control });
      toast('Simulação salva no navegador.');
    } catch (e) { console.error(e); toast('Falha ao salvar: ' + e.message, 5000); }
    busy(false);
  }
  async function openLoad() {
    const dlg = $('#dlg-load');
    const list = await UI.Storage.list().catch(() => []);
    $('#saves').innerHTML = list.length ? list.sort((a, b) => b.savedAt - a.savedAt).map((s) => `<div class="save-row"><div><b>${esc(s.name)}</b><div class="small muted">ano ${s.meta.year} · semente “${esc(s.meta.seed)}” · ${new Date(s.savedAt).toLocaleString('pt-BR')}</div></div><div class="group"><button class="btn small primary" type="button" data-load="${esc(s.name)}">Carregar</button><button class="btn small" type="button" data-del="${esc(s.name)}">Excluir</button></div></div>`).join('') : '<p class="muted">Nenhuma simulação salva neste navegador.</p>';
    $$('[data-load]', dlg).forEach((b) => (b.onclick = async () => { dlg.close(); busy(true, 'Carregando…'); try { const rec = await UI.Storage.get(b.dataset.load); await loadSnapshot(rec.snapshot); } catch (e) { toast('Falha: ' + e.message, 5000); } busy(false); }));
    $$('[data-del]', dlg).forEach((b) => (b.onclick = async () => { if (confirm('Excluir “' + b.dataset.del + '”?')) { await UI.Storage.remove(b.dataset.del); openLoad(); } }));
    if (!dlg.open) dlg.showModal();
  }
  async function loadSnapshot(snap) {
    if (App.running) await App.W.call('pause');
    const r = await App.W.call('load', { snapshot: snap });
    App.history = r.history.slice(); App.events = r.events.slice(); App.summary = r.summary;
    resetCity(r.city);
    UI.Doc.current = null; UI.Doc.setEpisodes(r.episodes || []);
    if (r.episodes && r.episodes.length) UI.Doc.select(r.episodes.length - 1, false);
    $('#year').textContent = r.summary.year;
    $('#welcome').hidden = true; $('#dash').hidden = false;
    $('#kpis').innerHTML = '';
    cohortsCache = null;
    scheduleRender(true); updateButtons();
    toast(`Carregado: ano ${r.summary.year}, ${ni(r.summary.population)} habitantes.`);
  }
  async function exportFile() {
    busy(true, 'Exportando…');
    try {
      const snap = await App.W.call('serialize');
      const blob = await UI.Storage.toBlob(snap);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `peso-do-tempo_${snap.params.seed}_ano${snap.year}.ptsim`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      toast(`Arquivo exportado (${(blob.size / 1e6).toFixed(1)} MB).`);
    } catch (e) { console.error(e); toast('Falha ao exportar: ' + e.message, 5000); }
    busy(false);
  }
  async function importFile(file) {
    $('#dlg-load').close();
    busy(true, 'Importando…');
    try { const snap = await UI.Storage.fromBlob(file); await loadSnapshot(snap); } catch (e) { console.error(e); toast('Arquivo inválido: ' + e.message, 5000); }
    busy(false);
  }

  /* ---------------- CIDADE ---------------- */
  function resetCity(frame) {
    App.cityFrames = frame ? [frame] : []; App.cityIdx = 0; App.cityPhase = 0;
    const root = $('#cityview');
    if (!App.cityView) { root.innerHTML = ''; App.cityView = new UI.CityView(root, { onPick: (id) => openPerson(id) }); }
    App.cityView.setHistory(App.history);
    if (frame) App.cityView.setFrame(frame);
  }
  function cityLoop(ts) {
    requestAnimationFrame(cityLoop);
    const cv = App.cityView;
    if (!cv || !App.cityFrames.length || App.activeTab !== 'city' || document.hidden) { App.cityLast = ts; return; }
    const dt = Math.min(0.1, ((ts - (App.cityLast || ts)) / 1000)); App.cityLast = ts;
    const sec = parseFloat($('#city-speed').value) || 5;
    const backlog = App.cityFrames.length - 1 - App.cityIdx;
    const follow = $('#city-follow').checked;
    const speed = follow && backlog > 2 ? Math.min(12, backlog / 1.5) : 1;
    App.cityPhase += dt / sec * speed;
    if (App.cityPhase >= 1) {
      App.cityPhase -= 1;
      if (App.cityIdx < App.cityFrames.length - 1) { App.cityIdx++; cv.setHistory(App.history); cv.setFrame(App.cityFrames[App.cityIdx]); }
      else cv.city.replay = true; // repete o dia sem reencenar os acontecimentos
    }
    cv.draw(App.cityPhase, ts / 1000);
  }

  /* ---------------- abas ---------------- */
  function switchTab(t) {
    App.activeTab = t;
    $$('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === t));
    $$('.tabpane').forEach((p) => p.classList.toggle('active', p.id === 'tab-' + t));
    if (t === 'timeline') renderTimeline();
    if (t === 'inst' && App.history.length) refreshSummary().then(renderInstitutions);
    if (t === 'gens' && App.history.length) renderGens(true);
    if (t === 'dash') scheduleRender();
    if (t === 'city' && App.cityView) App.cityView.resize();
    if (t === 'doc') UI.Doc.renderScript();
    try { localStorage.setItem('pt-tab', t); } catch (e) { /* armazenamento indisponível */ }
  }

  /* ---------------- inicialização ---------------- */
  function init() {
    window.addEventListener('unhandledrejection', (e) => { console.error('Erro:', e.reason && (e.reason.stack || e.reason)); toast('Erro: ' + (e.reason && e.reason.message || e.reason), 5000); });
    App.W = makeWorker(onPush);
    UI.Doc.init(() => App.history);
    $('#method').innerHTML = UI.methodologyHTML();
    $('#strategy-select').innerHTML += D.strategies.slice(1).map((s, k) => `<option value="${k + 1}">${s.name}</option>`).join('');
    $$('.tab').forEach((b) => (b.onclick = () => switchTab(b.dataset.tab)));
    const openNew = () => $('#dlg-new').showModal();
    $('#btn-new').onclick = openNew; $('#btn-new-2').onclick = openNew;
    $('#new-form').addEventListener('submit', (ev) => {
      if (ev.submitter && ev.submitter.value !== 'ok') return;
      const fd = new FormData(ev.target);
      const params = { seed: fd.get('seed') || 'peso-do-tempo', popSize: +fd.get('popSize'), control: !!fd.get('control') };
      for (const k of ['horizonWeight', 'revelationShock', 'discrimination', 'religAnxietyMean', 'fertility']) params[k] = parseFloat(fd.get(k));
      createCivilization(params, +fd.get('episodeEvery'));
    });
    $('#btn-play').onclick = () => run(Infinity);
    $('#btn-pause').onclick = () => App.W.call('pause');
    $$('.step').forEach((b) => (b.onclick = () => run(+b.dataset.years)));
    $('#btn-save').onclick = save;
    $('#btn-load').onclick = openLoad;
    $('#btn-export').onclick = exportFile;
    $('#file-import').onchange = (ev) => ev.target.files[0] && importFile(ev.target.files[0]);
    $('#btn-theme').onclick = () => {
      const cur = document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
      document.documentElement.dataset.theme = cur === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('pt-theme', document.documentElement.dataset.theme); } catch (e) { /* ignore */ }
      scheduleRender(true);
    };
    try { const th = localStorage.getItem('pt-theme'); if (th) document.documentElement.dataset.theme = th; } catch (e) { /* ignore */ }
    $('#search-form').addEventListener('submit', doSearch);
    $('#ev-minor').onchange = renderTimeline; $('#ev-search').oninput = renderTimeline;
    $('#gen-refresh').onclick = () => renderGens(true);
    $('#exp-form').addEventListener('submit', runExperiment);
    $('#ep-every').onchange = () => App.W.call('setEpisodeEvery', { value: +$('#ep-every').value });
    $('#ep-now').onclick = async () => { const ep = await App.W.call('makeEpisode', { span: +$('#ep-every').value }); if (ep) { UI.Doc.add(ep); UI.Doc.select(UI.Doc.episodes.length - 1, false); } };
    document.addEventListener('keydown', (e) => { if (e.target.matches('input,select,textarea')) return; if (e.key === ' ' && App.history.length) { e.preventDefault(); App.running ? App.W.call('pause') : run(Infinity); } });
    renderGens(false);
    updateButtons();
    requestAnimationFrame(cityLoop);
    try { const t = localStorage.getItem('pt-tab'); if (t && t !== 'dash') switchTab(t); } catch (e) { /* ignore */ }
    window.__PT_APP__ = App; // para testes automatizados
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})(window.UI = window.UI || {});
