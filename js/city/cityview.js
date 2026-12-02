/* Painel da cidade: a cidade animada no centro, indicadores à esquerda,
   gráficos e notícias do bairro à direita, manchetes embaixo. Usado no app e no filme. */
(function (UI) {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nf = (x, d = 1) => (x == null || isNaN(x) ? '—' : Number(x).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ni = (x) => (x == null || isNaN(x) ? '—' : Math.round(x).toLocaleString('pt-BR'));
  const pc = (x, d = 1) => (x == null || isNaN(x) ? '—' : nf(100 * x, d) + '%');
  const STRATS = ['', 'Intensidade', 'Estabilidade', 'Dissipação', 'Legado', 'Angústia', 'Transcendência', 'Ambição', 'Desapego', 'Dedicação', 'Indiferença'];
  const JOBS = ['estuda', 'empregado(a)', 'desempregado(a)', 'aposentado(a)', 'não trabalha por escolha', 'empreendedor(a)'];

  class CityView {
    constructor(root, opts) {
      this.root = root; this.opts = opts || {};
      root.classList.add('cityview');
      if (this.opts.film) root.classList.add('film');
      root.innerHTML = `
        <div class="cv-left">
          <canvas class="cv-year" width="200" height="44"></canvas>
          <div class="cv-season"><span></span></div>
          <div class="cv-stats"></div>
          <div class="cv-legend"></div>
        </div>
        <div class="cv-center"><canvas class="cv-city"></canvas><div class="cv-overlay"></div><div class="cv-tip" hidden></div></div>
        <div class="cv-right">
          <div class="cv-chart"><div class="cv-ct">População</div><div class="cv-box" data-k="population"></div></div>
          <div class="cv-chart"><div class="cv-ct">PIB por habitante</div><div class="cv-box" data-k="gdpPc"></div></div>
          <div class="cv-chart"><div class="cv-ct">Ansiedade · bem-estar</div><div class="cv-box" data-k="mind"></div></div>
          <div class="cv-chart"><div class="cv-ct">Desigualdade (Gini)</div><div class="cv-box" data-k="wealthGini"></div></div>
          <div class="cv-news"><div class="cv-ct">No bairro, este ano</div><div class="cv-newslist"></div></div>
        </div>
        <div class="cv-bottom"><div class="cv-ticker"><span></span></div><div class="cv-sub"></div></div>`;
      this.cv = root.querySelector('.cv-city');
      this.city = new UI.City(this.cv);
      this.yearCv = root.querySelector('.cv-year');
      this.history = []; this.frame = null; this.phase = 0; this.lastChartYear = -1;
      this.renderLegend();
      const ro = new ResizeObserver(() => this.resize()); ro.observe(root.querySelector('.cv-center'));
      this.resize();
      if (!this.opts.film) this.bindHover();
    }
    resize() {
      // resolução interna fixa (3×); o CSS ajusta ao espaço disponível sem suavizar os pixels
      const s = this.opts.scale || 3;
      if (this.cv.width !== UI.City.W * s) { this.cv.width = UI.City.W * s; this.cv.height = UI.City.H * s; }
      if (this.frame) this.city.draw(this.phase, this.t || 0);
      this.lastChartYear = -1;
    }
    renderLegend() {
      const L = this.root.querySelector('.cv-legend');
      const sw = UI.City.SHIRT;
      L.innerHTML = `<div class="cv-lt">Camisa = orientação de vida</div>` + STRATS.slice(1).map((n, k) => `<span><i style="background:${sw[k + 1]}"></i>${n}</span>`).join('') +
        `<span><i style="background:${sw[0]}"></i>Menor de 18</span><div class="cv-lt">Ponto sobre a cabeça = data</div>` + UI.City.dotLegend.map(([c, l]) => `<span><i class="dot" style="background:${c}"></i>${l}</span>`).join('');
    }
    setHistory(h) { this.history = h; }
    setFrame(fr, replay) {
      this.frame = fr; this.city.setFrame(fr); this.city.replay = !!replay;
      this.renderStats(); this.renderNews(); this.renderTicker();
      this.lastChartYear = -1;
    }
    setFocus(id) { this.city.focus = id; }
    renderYear() {
      const c = this.yearCv.getContext('2d');
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, this.yearCv.width, this.yearCv.height);
      const txt = 'ANO ' + this.frame.year;
      const sc = Math.min(4, Math.floor(this.yearCv.width / (UI.City.textW(txt) + 2)));
      UI.City.ptext(c, txt, 2, 4, '#ffd84a', sc);
    }
    renderStats() {
      const fr = this.frame, c = fr.city;
      const h = this.history.find((x) => x.year === fr.year) || {};
      const prev = this.history.find((x) => x.year === fr.year - 1);
      const gov = c.parties[c.gov] ? c.parties[c.gov].short : '—';
      const row = (l, v, cls) => `<div class="cv-row"><span>${l}</span><b class="${cls || ''}">${v}</b></div>`;
      this.root.querySelector('.cv-stats').innerHTML =
        row('População', ni(c.population)) +
        row('Nascimentos', fr.year ? ni(c.births) : '—') + row('Mortes', fr.year ? ni(c.deaths) : '—') +
        row('Casamentos', fr.year ? ni(c.marriages) : '—') +
        row('Desemprego', pc(c.unemployment)) + row('PIB por hab.', 'C$ ' + ni(c.gdpPc)) + row('Gini riqueza', nf(c.gini, 2)) +
        row('Ansiedade alta', pc(c.highAnxiety)) + row('Bem-estar', nf(c.wellbeing, 0)) +
        row('Têm religião', pc(c.religiousShare, 0)) + row('Data pública', c.control ? '—' : pc(c.disclosure, 0)) +
        row('Governo', gov) + row('Aposentadoria', c.pensionAge + ' anos') +
        row('Seguro de vida', c.insurance === 'fechado' ? 'falido' : c.insurance === 'fundos' ? 'transformado' : 'ativo', c.insurance === 'fechado' ? 'bad' : '');
      this.renderYear();
    }
    renderNews() {
      const fr = this.frame, items = [];
      const E = { DIED: 18, MARRY: 3, CHILD: 5, BORN: 1, REVEAL: 2, DIVORCE: 4, JOBLOSS: 7, BUSINESS: 11, DISCLOSE: 14, WIDOW: 6 };
      for (const a of fr.agents) {
        if (a.status === 1) items.push(['†', `${a.n} morreu aos ${a.a} anos${a.k ? ', como sabia' : ''}`, 'died']);
        else if (a.status === 2) items.push(['→', `${a.n} deixou o bairro`, '']);
        const ev = a.ev || [];
        if (ev.includes(E.BORN) && a.nw) items.push(['✦', `Nasceu ${a.n}`, 'born']);
        if (ev.includes(E.MARRY) && a.sp > a.id) items.push(['♥', `${a.n} se casou`, 'love']);
        if (ev.includes(E.REVEAL) && fr.year > 0) items.push(['✶', `${a.n} fez 18 anos e soube: morrerá aos ${a.d}`, 'reveal']);
        if (ev.includes(E.DISCLOSE)) items.push(['!', `${a.n} revelou publicamente: ${a.d} anos`, '']);
        if (ev.includes(E.DIVORCE) && a.sp < 0 && a.s === 0) items.push(['÷', `${a.n} se divorciou`, '']);
        if (ev.includes(E.BUSINESS)) items.push(['$', `${a.n} abriu um negócio`, '']);
      }
      if (fr.year === 0) items.unshift(['✶', `Dia da Revelação: ${fr.agents.filter((a) => a.k).length} vizinhos adultos recebem a data`, 'reveal']);
      const order = { died: 0, reveal: 1, love: 2, born: 3, '': 4 };
      items.sort((x, y) => order[x[2]] - order[y[2]]);
      this.root.querySelector('.cv-newslist').innerHTML = items.slice(0, this.opts.film ? 7 : 10).map(([i, t, c]) => `<div class="${c}"><span>${i}</span>${esc(t)}</div>`).join('') || '<div class="muted">Um ano tranquilo.</div>';
    }
    renderTicker() {
      const ev = this.frame.events || [];
      const txt = ev.length ? ev.map((e) => '◆ ' + e.title).join('   ') : '◆ Sem manchetes este ano.';
      const el = this.root.querySelector('.cv-ticker span');
      el.textContent = txt;
      el.style.animation = 'none'; void el.offsetWidth;
      el.style.animation = `cvtick ${Math.max(10, txt.length * 0.12)}s linear infinite`;
    }
    setSubtitle(line) {
      const el = this.root.querySelector('.cv-sub');
      el.innerHTML = line ? `<p>${line.tag ? `<span class="tag ${line.tag}">${line.tag}</span>` : ''}${esc(line.text)}</p>` : '';
    }
    setOverlay(html) { this.root.querySelector('.cv-overlay').innerHTML = html || ''; }
    renderCharts(phase) {
      const fr = this.frame; if (!fr) return;
      const y = fr.year + Math.min(0.999, phase);
      const key = Math.floor(y * 4);
      if (key === this.lastChartYear) return;
      this.lastChartYear = key;
      const hs = this.history.filter((h) => h.year <= fr.year);
      if (!hs.length) return;
      const x = hs.map((h) => h.year);
      const opt = { height: this.opts.film ? 88 : 96, fontSize: this.opts.film ? 11 : 10, yWidth: 44, directLabels: false };
      const ch = UI.Charts;
      this.root.querySelectorAll('.cv-box').forEach((b) => {
        const k = b.dataset.k;
        if (k === 'mind') ch.line(b, Object.assign({}, opt, { x, series: [{ name: 'Ansiedade', values: hs.map((h) => h.anxiety), color: '#ff7a5a' }, { name: 'Bem-estar', values: hs.map((h) => h.wellbeing), color: '#47c05a' }], yFmt: ch.fmt.num(0) }));
        else ch.line(b, Object.assign({}, opt, { x, series: [{ name: k, values: hs.map((h) => h[k]), color: k === 'population' ? '#ffd84a' : k === 'gdpPc' ? '#5aa2f0' : '#ff9a2e' }], yFmt: k === 'wealthGini' ? ch.fmt.num(2) : ch.fmt.compact }));
      });
    }
    draw(phase, t) {
      if (!this.frame) return;
      this.phase = phase; this.t = t;
      this.city.draw(phase, t);
      this.renderCharts(phase);
      const s = this.root.querySelector('.cv-season span');
      if (s) s.style.width = (100 * phase).toFixed(1) + '%';
    }
    bindHover() {
      const tip = this.root.querySelector('.cv-tip');
      this.cv.addEventListener('mousemove', (ev) => {
        const r = this.cv.getBoundingClientRect();
        const a = this.city.pick((ev.clientX - r.left) * this.cv.width / r.width, (ev.clientY - r.top) * this.cv.height / r.height, this.phase);
        this.hoverAgent = a;
        if (!a) { tip.hidden = true; this.cv.style.cursor = ''; return; }
        this.cv.style.cursor = 'pointer';
        const rem = a.d - a.a;
        tip.hidden = false;
        tip.style.left = (ev.clientX - r.left + 14) + 'px'; tip.style.top = (ev.clientY - r.top + 10) + 'px';
        tip.innerHTML = `<b>${esc(a.nm)}</b>, ${a.a} anos<br>${a.a < 18 ? 'Ainda não sabe a própria data' : a.k ? (a.dc ? `Morrerá aos ${a.d} (faltam ${rem})` : `Sabe a data, mas a mantém em sigilo`) : 'Não conhece a data'}<br>${a.a >= 18 ? `${STRATS[a.st] || ''} · ${JOBS[a.j] || ''}` : 'Criança'}<br><span class="muted">clique para ver o perfil</span>`;
      });
      this.cv.addEventListener('mouseleave', () => { tip.hidden = true; });
      this.cv.addEventListener('click', () => { if (this.hoverAgent && this.opts.onPick) this.opts.onPick(this.hoverAgent.id); });
    }
  }
  UI.CityView = CityView;
})(window.UI = window.UI || {});
