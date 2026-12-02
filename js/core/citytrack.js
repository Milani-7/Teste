/* Rastreador do bairro: acompanha ~200 moradores reais (famílias inteiras) para a
   animação da cidade. Usa um gerador próprio: NÃO consome o acaso da simulação. */
(function (PT) {
  'use strict';
  const D = PT.D, EV = () => PT.D.EV;

  class CityTrack {
    constructor(S, opts) {
      opts = opts || {};
      this.plots = opts.plots || 64;        // terrenos residenciais do bairro
      this.target = opts.target || 190;     // moradores desejados
      this.force = new Set(opts.force || []);
      this.rng = new PT.RNG(String(S.params.seed) + '#cidade');
      this.home = new Map();                 // id -> terreno
      this.homes = new Map();                // terreno -> Set(ids)
      this.logPos = S.log.n;
      this.graves = 0;
      this.pop0 = S.history[0] ? S.history[0].population : S.pop.nAlive;
      this.gdp0 = S.history[0] ? S.history[0].gdpPc : 1;
      this.cumDeaths = 0;
      this.joined = new Set();
      this.first = S.year === 0;
      this.fill(S, true);
    }
    freePlot() {
      const used = new Set(this.homes.keys());
      const free = [];
      for (let p = 0; p < this.plots; p++) if (!used.has(p)) free.push(p);
      return free.length ? free[this.rng.int(free.length)] : -1;
    }
    put(id, plot) {
      const old = this.home.get(id);
      if (old != null && this.homes.has(old)) { this.homes.get(old).delete(id); if (!this.homes.get(old).size) this.homes.delete(old); }
      this.home.set(id, plot);
      if (!this.homes.has(plot)) this.homes.set(plot, new Set());
      this.homes.get(plot).add(id);
    }
    drop(id) {
      const old = this.home.get(id);
      if (old == null) return;
      this.home.delete(id);
      const s = this.homes.get(old); if (s) { s.delete(id); if (!s.size) this.homes.delete(old); }
    }
    /* Família de um adulto: ele, o cônjuge e os filhos solteiros com menos de 25 anos */
    household(S, id) {
      const f = S.pop.f, Y = S.year, out = [id];
      const sp = f.spouse[id];
      if (sp >= 0 && f.status[sp] === 0) out.push(sp);
      for (const p of out.slice()) for (const c of S.pop.children(p)) if (f.status[c] === 0 && Y - f.birthYear[c] < 25 && f.spouse[c] < 0 && !out.includes(c)) out.push(c);
      return out.filter((i) => !this.home.has(i));
    }
    addHousehold(S, id) {
      const plot = this.freePlot();
      if (plot < 0) return false;
      for (const m of this.household(S, id)) { this.put(m, plot); this.joined.add(m); }
      return true;
    }
    fill(S, initial) {
      const f = S.pop.f, P = S.pop, Y = S.year;
      // personagens obrigatórios (filme): entram com a família quando existem
      for (const id of this.force) {
        if (this.home.has(id) || id >= P.n || f.status[id] !== 0) continue;
        const age = Y - f.birthYear[id];
        let anchor = id;
        if (age < 18) { const m = f.mother[id]; anchor = m >= 0 && f.status[m] === 0 ? m : (f.father[id] >= 0 && f.status[f.father[id]] === 0 ? f.father[id] : id); }
        if (this.home.has(anchor)) { this.put(id, this.home.get(anchor)); this.joined.add(id); continue; }
        if (!this.addHousehold(S, anchor) && !this.home.has(id)) {
          // abre espaço: a família rastreada mais antiga e não forçada deixa o bairro
          for (const [plot, mem] of this.homes) {
            if ([...mem].some((m) => this.force.has(m))) continue;
            for (const m of [...mem]) this.drop(m);
            break;
          }
          this.addHousehold(S, anchor);
        }
        if (!this.home.has(id) && this.home.has(anchor)) { this.put(id, this.home.get(anchor)); this.joined.add(id); }
      }
      let tries = 0;
      while (this.home.size < this.target * (initial ? 1 : 0.85) && this.homes.size < this.plots && tries++ < 400) {
        const i = P.alive[this.rng.int(P.nAlive)];
        const age = Y - f.birthYear[i];
        if (age < 24 || age > 70 || this.home.has(i)) continue;
        if (!initial && f.spouse[i] < 0 && this.rng.next() < 0.6) continue;
        this.addHousehold(S, i);
      }
    }

    /* Quadro do ano atual (chamar após cada passo) */
    frame(S) {
      const f = S.pop.f, Y = S.year, L = S.log, E = EV();
      const evs = new Map();
      const deaths = new Set(), gone = new Set();
      this.joined = new Set();
      const tracked = (i) => this.home.has(i);
      for (let k = this.logPos; k < L.n; k++) {
        const p = L.pid[k], t = L.type[k], a = L.arg[k];
        if (!tracked(p)) continue;
        if (!evs.has(p)) evs.set(p, []);
        evs.get(p).push(t);
        if (t === E.CHILD && a >= 0 && !tracked(a) && f.status[a] === 0) { this.put(a, this.home.get(p)); this.joined.add(a); if (!evs.has(a)) evs.set(a, []); evs.get(a).push(E.BORN); }
        if (t === E.CHILD && a >= 0 && f.status[a] === 1) { /* morreu no primeiro ano */ }
        if (t === E.MARRY && a >= 0 && f.status[a] === 0) {
          const hp = this.home.get(p);
          const mates = [...(this.homes.get(hp) || [])];
          const livesWithParents = mates.some((m) => m === f.mother[p] || m === f.father[p]);
          if (livesWithParents) {
            const plot = this.freePlot();
            if (plot >= 0) { this.put(p, plot); this.put(a, plot); }
            else if (!tracked(a)) { this.put(a, hp); }
          } else if (!tracked(a) || this.home.get(a) !== hp) { if (!this.force.has(a) || !tracked(a)) this.put(a, hp); }
          this.joined.add(a);
          if (!evs.has(a)) evs.set(a, []);
          if (!evs.get(a).includes(E.MARRY)) evs.get(a).push(E.MARRY);
        }
        if (t === E.DIVORCE && a >= 0 && tracked(a) && this.home.get(a) === this.home.get(p) && p < a) {
          // um dos dois se muda (quem não é o mais velho da casa)
          const mover = f.birthYear[p] > f.birthYear[a] ? p : a;
          const plot = this.freePlot();
          if (plot >= 0) this.put(mover, plot); else if (!this.force.has(mover)) gone.add(mover);
        }
        if (t === E.DIED) deaths.add(p);
        if (t === E.EMIGRATE) gone.add(p);
      }
      this.logPos = L.n;
      if (this.first) {
        for (const id of this.home.keys()) if (f.known[id]) { if (!evs.has(id)) evs.set(id, []); evs.get(id).push(E.REVEAL); }
        this.first = false;
      }
      // bairro cheio demais: jovens adultos solteiros se mudam
      if (this.home.size > this.target * 1.2) {
        for (const id of this.home.keys()) {
          const age = Y - f.birthYear[id];
          if (age >= 20 && age <= 32 && f.spouse[id] < 0 && !this.force.has(id) && this.rng.next() < 0.35) { gone.add(id); if (!evs.has(id)) evs.set(id, []); evs.get(id).push(-1); }
          if (this.home.size - gone.size <= this.target) break;
        }
      }
      const agents = [];
      for (const [id, plot] of this.home) {
        const st = deaths.has(id) ? 1 : gone.has(id) ? 2 : f.status[id];
        const age = (st === 1 ? f.endYear[id] : Y) - f.birthYear[id];
        agents.push({
          id, n: PT.Agents.firstName(S, id), nm: PT.Agents.name(S, id), s: f.sex[id], a: age, d: f.deathAge[id], k: f.known[id], dc: f.disclosed[id],
          st: f.strategy[id], j: f.job[id], p: f.prof[id], stu: f.studyLeft[id] > 0 ? 1 : 0, r: f.religion[id], m: f.movement[id], home: plot,
          sp: f.spouse[id], status: st, nw: this.joined.has(id) ? 1 : 0, ev: evs.get(id) || [], anx: f.anxiety[id], wb: f.wellbeing[id], fame: f.fame[id],
        });
      }
      for (const a of agents) if (a.status !== 0) this.drop(a.id);
      this.cumDeaths += S.history.length ? (S.history[S.history.length - 1].deaths || 0) : 0;
      const h = S.history[S.history.length - 1];
      const evYear = S.events.list.filter((e) => e.year === Y && !e.minor).map((e) => ({ cat: e.cat, title: e.title, law: e.law || null, passed: !!e.passed }));
      const city = {
        population: h.population, pop0: this.pop0, gdpPc: h.gdpPc, gdp0: this.gdp0 || h.gdpPc, births: h.births || 0, deaths: h.deaths || 0, cumDeaths: this.cumDeaths,
        unemployment: h.unemployment, retired: h.retiredShare, entPer1000: h.entPer1000, uni: h.higherEd, tfr: h.tfr,
        religionShares: h.religionShares, religions: S.religions.map((r) => ({ name: r.name, kind: r.kind, founded: r.founded == null ? null : r.founded })),
        gov: S.politics.gov, parties: S.politics.parties.map((p) => ({ short: p.short, seats: p.seats, group: p.group, populist: p.populist })),
        movements: { 1: S.politics.movements[1].founded, 2: S.politics.movements[2].founded, 4: S.politics.movements[4].founded },
        insurance: S.econ.ins.active ? (S.econ.ins.transformed >= 0 ? 'fundos' : 'ativo') : 'fechado', annuity: S.econ.ann.active ? 1 : 0, bankCrisis: S.econ.bankLossEMA > 0.02 ? 1 : 0,
        pensionAge: S.econ.pensionAge, laws: Object.assign({}, S.laws), anxiety: h.anxiety, highAnxiety: h.highAnxiety, wellbeing: h.wellbeing, gini: h.wealthGini, disclosure: h.disclosure,
        religiousShare: h.religiousShare, marriages: h.marriages || 0, divorces: h.divorces || 0, control: S.params.control ? 1 : 0,
      };
      // reposição de famílias para manter o bairro vivo
      this.fill(S, false);
      return { year: Y, agents, city, events: evYear };
    }
  }
  PT.CityTrack = CityTrack;
})(globalThis.PT = globalThis.PT || {});
