/* Web Worker: executa a simulação fora da interface.
   Protocolo: {_rid, type, ...} -> {_rid, type:'result', data} e mensagens de empurrão
   ('year', 'episode', 'running'). Funciona também em modo "embutido" (sem Worker). */
(function (self) {
  'use strict';
  if (!self.PT || !self.PT.Sim) {
    const base = 'core/';
    importScripts(base + 'index.js');
    importScripts.apply(null, self.PT.CORE_FILES.map((f) => base + f));
  }
  const PT = self.PT;
  let S = null;
  let track = null;
  let episodes = [];
  let episodeEvery = 10;
  let running = false, target = 0, stopFlag = false, lastEventSent = 0;

  function post(msg, transfer) { self.postMessage(msg, transfer || []); }
  function summary() {
    if (!S) return null;
    return { year: S.year, params: S.params, population: S.pop.nAlive, everLived: S.pop.n, laws: S.laws, econ: econLite(), politics: politicsLite(), religions: S.religions, episodeEvery };
  }
  function econLite() {
    const e = S.econ;
    return { pensionAge: e.pensionAge, pensionRate: e.pensionRate, taxIncome: e.taxIncome, inheritanceTax: e.inheritanceTax, creditPremium: e.creditPremium, bankLossEMA: e.bankLossEMA,
      ins: { active: e.ins.active, collapsed: e.ins.collapsed, transformed: e.ins.transformed, premium: e.ins.premium, payout: e.ins.payout, policies: e.ins.policies, lossHist: e.ins.lossHist.slice(-30) },
      ann: { active: e.ann.active, collapsed: e.ann.collapsed, extra: e.ann.extra, annuitants: e.ann.annuitants }, capitalizationYear: e.capitalizationYear, govDebt: e.govDebt, gdp: e.gdp, r: e.r, u: e.u, meanWage: e.meanWage };
  }
  function politicsLite() {
    const p = S.politics;
    return { parties: p.parties, gov: p.gov, elections: p.elections.slice(-30), movements: p.movements, lawHistory: p.lawHistory, defs: PT.Society.MOV_DEF, lawDefs: PT.Society.LAWS };
  }
  function newEvents() { const ev = S.events.list.slice(lastEventSent); lastEventSent = S.events.list.length; return ev; }

  function maybeEpisode() {
    if (S.year > 0 && S.year % episodeEvery === 0) {
      const y0 = S.year - episodeEvery;
      if (!episodes.some((e) => e.to === S.year)) {
        const ep = PT.Narrator.episode(S, Math.max(0, y0), S.year);
        if (ep) { episodes.push(ep); post({ type: 'episode', episode: ep }); }
      }
    }
  }

  function runLoop() {
    if (!running) return;
    if (stopFlag || S.year >= target) {
      running = false; stopFlag = false;
      post({ type: 'running', running: false, summary: summary() });
      return;
    }
    const t = Date.now();
    // vários anos por tarefa se forem rápidos, mas sempre devolvendo controle para receber "pausar"
    do {
      const h = PT.Sim.step(S);
      post({ type: 'year', history: h, events: newEvents(), city: track ? track.frame(S) : null });
      maybeEpisode();
    } while (S.year < target && !stopFlag && Date.now() - t < 50);
    setTimeout(runLoop, 0);
  }

  const handlers = {
    init(m) {
      const t = Date.now();
      S = PT.Sim.create(m.params || {});
      episodes = []; lastEventSent = 0; episodeEvery = m.episodeEvery || 10;
      newEvents();
      track = new PT.CityTrack(S, {});
      return { summary: summary(), history: S.history, events: S.events.list, ms: Date.now() - t, city: track.frame(S) };
    },
    run(m) {
      if (!S) throw new Error('Simulação não iniciada');
      target = m.years === Infinity || m.years == null ? 1e9 : S.year + m.years;
      if (!running) { running = true; stopFlag = false; post({ type: 'running', running: true }); setTimeout(runLoop, 0); }
      return { target };
    },
    pause() { if (running) stopFlag = true; return { ok: true }; },
    setEpisodeEvery(m) { episodeEvery = m.value; return { ok: true }; },
    summary() { return summary(); },
    search(m) { return PT.Sim.search(S, m.q || {}); },
    person(m) { return PT.Sim.personDetail(S, m.id); },
    family(m) {
      // família estendida para a visualização de linhas de vida
      const f = S.pop.f, P = S.pop, ids = new Set([m.id]);
      const addP = (i) => { if (i >= 0) ids.add(i); };
      const me = m.id;
      const L0 = S.log, core = new Set([me, ...P.children(me)]);
      for (let k = 0; k < L0.n; k++) if (L0.type[k] === PT.D.EV.MARRY && core.has(L0.pid[k])) ids.add(L0.arg[k]);
      addP(f.mother[me]); addP(f.father[me]); addP(f.spouse[me]);
      for (const g of [f.mother[me], f.father[me]]) if (g >= 0) { addP(f.mother[g]); addP(f.father[g]); for (const s of P.children(g)) addP(s); }
      for (const c of P.children(me)) { addP(c); addP(f.spouse[c]); for (const gc of P.children(c)) { addP(gc); for (const ggc of P.children(gc)) addP(ggc); } }
      const L = S.log;
      const spouses = new Map();
      for (let k = 0; k < L.n; k++) if (L.type[k] === PT.D.EV.MARRY && ids.has(L.pid[k])) { if (!spouses.has(L.pid[k])) spouses.set(L.pid[k], []); spouses.get(L.pid[k]).push(L.arg[k]); }
      const people = Array.from(ids).map((i) => Object.assign(PT.Sim.personSummary(S, i), { mother: f.mother[i], father: f.father[i], spouse: f.spouse[i], spouses: spouses.get(i) || [] }));
      return { root: me, year: S.year, people };
    },
    cohorts() { return PT.Metrics.cohorts(S); },
    episodes() { return episodes; },
    makeEpisode(m) {
      const y1 = S.year, y0 = Math.max(0, y1 - (m.span || episodeEvery));
      const ep = PT.Narrator.episode(S, y0, y1);
      if (ep) { ep.id += '-manual'; ep.manual = true; episodes.push(ep); }
      return ep;
    },
    serialize() {
      const snap = PT.Sim.serialize(S);
      snap.episodes = episodes; snap.episodeEvery = episodeEvery;
      return snap;
    },
    load(m) {
      S = PT.Sim.deserialize(m.snapshot);
      episodes = m.snapshot.episodes || []; episodeEvery = m.snapshot.episodeEvery || 10;
      lastEventSent = S.events.list.length;
      track = new PT.CityTrack(S, {});
      return { summary: summary(), history: S.history, events: S.events.list, episodes, city: track.frame(S) };
    },
    /* Replicação: várias sementes, tratamento e controle (roda em worker separado). */
    experiment(m) {
      const keys = m.keys;
      const runs = [];
      const total = m.seeds.length * (m.control ? 2 : 1);
      let done = 0;
      for (const seed of m.seeds) {
        for (const ctrl of m.control ? [false, true] : [false]) {
          const params = Object.assign({}, m.params || {}, { seed, popSize: m.popSize, control: ctrl });
          const X = PT.Sim.create(params);
          for (let y = 0; y < m.years; y++) { PT.Sim.step(X); if (y % 5 === 0) post({ type: 'expProgress', done: done + y / m.years, total }); }
          const series = {};
          for (const k of keys) series[k] = X.history.map((h) => (typeof h[k] === 'number' ? h[k] : NaN));
          const ev = X.events.list.filter((e) => !e.minor).map((e) => ({ year: e.year, title: e.title, cat: e.cat, law: e.law, passed: e.passed }));
          runs.push({ seed, control: ctrl, series, events: ev, laws: Object.assign({}, X.laws), religions: X.religions.filter((r) => r.founded != null).map((r) => ({ name: r.name, founded: r.founded })) });
          done++;
          post({ type: 'expProgress', done, total });
        }
      }
      return { runs, years: m.years, popSize: m.popSize };
    },
  };

  self.onmessage = function (ev) {
    const m = ev.data;
    try {
      const data = handlers[m.type](m);
      if (m._rid != null) post({ _rid: m._rid, type: 'result', data });
    } catch (err) {
      post({ _rid: m._rid, type: 'error', error: String(err && err.stack || err) });
    }
  };
})(typeof self !== 'undefined' ? self : globalThis);
