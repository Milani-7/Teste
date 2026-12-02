/* A AVALIAÇÃO — simulação de 1.000 pessoas em 4 nações que recebem uma mensagem:
   "Em 100 anos, a humanidade será avaliada." Ninguém sabe por quem, nem por quais critérios.
   Os critérios reais são sorteados no início (pela semente) e ficam escondidos dos agentes.
   Tudo o que acontece — crença, interpretações, governos, guerras, cooperação, religiões,
   investimentos — emerge das regras abaixo. Determinístico por semente. */
(function (G) {
  'use strict';
  const PT = G.PT;
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const sig = (x) => 1 / (1 + Math.exp(-x));

  // interpretações sobre "o que será avaliado"
  const INTERP = [
    { key: 'paz', name: 'Paz', desc: 'seremos julgados por como tratamos uns aos outros', sector: 4 },
    { key: 'ciencia', name: 'Ciência', desc: 'seremos julgados pelo que sabemos e construímos', sector: 1 },
    { key: 'fe', name: 'Fé', desc: 'é um juízo espiritual: seremos julgados pela alma', sector: 2 },
    { key: 'forca', name: 'Força', desc: 'precisamos provar que sabemos nos defender', sector: 0 },
    { key: 'natureza', name: 'Natureza', desc: 'seremos julgados por como cuidamos do planeta', sector: 3 },
  ];
  const SECTORS = ['Defesa', 'Ciência', 'Fé', 'Natureza', 'Cooperação', 'Bem-estar'];
  const PROFS = ['agricultor', 'operário', 'comerciante', 'professor', 'cientista', 'soldado', 'sacerdote', 'político', 'médico', 'artista'];
  const RELIGIONS = ['Igreja Antiga', 'Templo do Sol', 'Caminho Sereno', 'Sem religião', 'Os Avaliados'];
  const NATIONS = [
    { name: 'Aurora', color: '#3c8dff', regime: 'democracia', A: 1.35, relig: 0.35, nat: 0.35, open: 0.62, rel: [0.35, 0.1, 0.15, 0.4], interp: [0.3, 0.4, 0.1, 0.1, 0.1], prof: [6, 14, 12, 12, 10, 6, 3, 3, 8, 6] },
    { name: 'Basalto', color: '#e0413a', regime: 'autocracia', A: 1.0, relig: 0.45, nat: 0.72, open: 0.42, rel: [0.2, 0.45, 0.05, 0.3], interp: [0.1, 0.2, 0.15, 0.45, 0.1], prof: [10, 18, 8, 7, 5, 16, 4, 3, 5, 3] },
    { name: 'Cedro', color: '#2e9e5b', regime: 'democracia', A: 0.72, relig: 0.72, nat: 0.45, open: 0.5, rel: [0.5, 0.1, 0.3, 0.1], interp: [0.15, 0.05, 0.45, 0.1, 0.25], prof: [22, 10, 8, 8, 3, 7, 9, 3, 5, 4] },
    { name: 'Delta', color: '#ffb02e', regime: 'democracia', A: 1.1, relig: 0.45, nat: 0.4, open: 0.58, rel: [0.3, 0.25, 0.15, 0.3], interp: [0.3, 0.2, 0.15, 0.15, 0.2], prof: [8, 12, 20, 9, 7, 7, 4, 3, 7, 6] },
  ];
  // nações vizinhas (compartilham um rio): 0-1, 0-2, 1-3, 2-3; diagonais 0-3 e 1-2 só pelo centro
  const NEIGH = [[0, 1], [0, 2], [1, 3], [2, 3]];

  function Sim(seed, opts) {
    opts = opts || {};
    const S = this;
    S.seed = seed; S.year = 0; S.N0 = opts.pop || 1000;
    S.rng = new PT.RNG(String(seed) + '#avaliacao');
    const r = S.rng;
    // critérios reais da avaliação: escondidos, sorteados pela semente
    const raw = INTERP.map(() => Math.pow(r.next(), 2.2));
    const tot = raw.reduce((a, b) => a + b, 0);
    S.criteria = raw.map((x) => x / tot);
    S.people = []; S.events = []; S.history = []; S.graves = [[], [], [], []];
    S.nations = NATIONS.map((d, k) => ({
      id: k, name: d.name, color: d.color, regime: d.regime, A: d.A, K: 0, M: 0, sci: 0, temples: 1, forest: 0.25 + r.next() * 0.1,
      leader: -1, w: [0.15, 0.15, 0.15, 0.1, 0.05, 0.4], gdp: 0, gdp0: 0, bolsa: 100, trust: 0.55, war: -1, warDamage: 0, warDeaths: 0,
      soldiers0: 0, coopYears: 0, member: false, lastElection: -k * 2, deathsWar: 0,
    }));
    S.tension = [[0, 0.3, 0.3, 0.3], [0.3, 0, 0.3, 0.3], [0.3, 0.3, 0, 0.3], [0.3, 0.3, 0.3, 0]];
    S.wars = []; S.council = { founded: -1, members: [], fund: 0, projects: [], dissolved: -1 };
    S.flags = {}; S.evidence = 0; S.lastEvidence = 0; S.confirmed = -1; S.sighted = -1; S.newFaith = -1; S.skeptics = -1;
    S.bridges = { '0-1': 0, '0-2': 0, '1-3': 0, '2-3': 0 };
    S.warDeathsTotal = 0;
    // população inicial
    const per = Math.round(S.N0 / 4);
    for (let n = 0; n < 4; n++) for (let k = 0; k < per; k++) {
      const age = Math.floor(r.weighted(Array.from({ length: 85 }, (_, a) => (a < 18 ? 1.3 : a < 45 ? 1.45 : a < 65 ? 1.1 : 0.55 * Math.exp(-(a - 65) / 10)))));
      S.add(n, -age, -1, -1);
    }
    // casais iniciais
    for (let n = 0; n < 4; n++) {
      const men = S.people.filter((p) => p.n === n && p.sex === 1 && -p.by >= 20), women = S.people.filter((p) => p.n === n && p.sex === 0 && -p.by >= 20);
      for (const w of women) {
        if (r.next() > 0.65) continue;
        const cands = men.filter((m) => m.spouse < 0 && Math.abs(m.by - w.by) < 8);
        if (!cands.length) continue;
        const m = cands[r.int(cands.length)];
        w.spouse = m.id; m.spouse = w.id; m.home = w.home;
      }
      // filhos moram com os pais
      const kids = S.people.filter((p) => p.n === n && -p.by < 18);
      const moms = women.filter((w) => w.spouse >= 0 && -w.by < 60 && -w.by >= 22);
      for (const c of kids) { if (!moms.length) break; const m = moms[r.int(moms.length)]; if (-m.by + c.by < 18) continue; c.mother = m.id; c.father = m.spouse; c.home = m.home; m.kids++; }
    }
    for (const nt of S.nations) {
      nt.leader = S.pickLeader(nt.id, nt.regime === 'autocracia' ? 3 : -1);
      const W = S.workers(nt.id).length;
      nt.K = 3 * nt.A * W * 1.0; nt.gdp = S.output(nt); nt.gdp0 = nt.gdp; nt.M = 0.04 * nt.gdp * (nt.id === 1 ? 2 : 1);
      nt.soldiers0 = S.people.filter((p) => p.n === nt.id && p.prof === 5).length;
    }
    // o dia da mensagem: crença inicial
    for (const p of S.people) S.initialBelief(p);
    S.record();
    S.event('mensagem', 'A mensagem chega', 'Todos os rádios do planeta transmitem a mesma frase: "Em cem anos, a humanidade será avaliada."', { acreditam: S.history[0].believe });
  }

  Sim.prototype.add = function (n, by, mother, father) {
    const r = this.rng, d = NATIONS[n];
    const sex = r.int(2);
    const par = mother >= 0 ? this.people[mother] : null, par2 = father >= 0 ? this.people[father] : null;
    const mix = (a, b, mu, sd) => (a != null ? clamp(0.5 * (b != null ? (a + b) / 2 : a) + 0.5 * r.normal(mu, sd), 0, 1) : clamp(r.normal(mu, sd), 0, 1));
    const p = {
      id: this.people.length, n, sex, by, alive: true, dy: null, cause: null,
      first: sex ? r.int(PT.D.maleNames.length) : r.int(PT.D.femaleNames.length), sur: par ? par.sur : r.int(PT.D.surnames.length),
      prof: -1, rel: par ? par.rel : r.weighted(d.rel), relig: mix(par && par.relig, par2 && par2.relig, d.relig, 0.22),
      open: mix(par && par.open, par2 && par2.open, d.open, 0.18), fear: clamp(r.normal(0.45, 0.18), 0, 1), nat: mix(par && par.nat, par2 && par2.nat, d.nat, 0.18),
      trust: clamp(r.normal(0.55, 0.15), 0, 1), p: 0.45, s: 1, conv: 0.5, opt: clamp(r.normal(0.5, 0.18), 0, 1),
      interp: par ? (r.next() < 0.7 ? par.interp : r.weighted(d.interp)) : r.weighted(d.interp),
      spouse: -1, mother, father, kids: 0, home: -1, fame: r.next(), ev: [],
    };
    if (p.rel === 3) p.relig = Math.min(p.relig, 0.2);
    this.people.push(p);
    p.home = par ? par.home : this.newHome(n);
    if (-by >= 18) p.prof = r.weighted(d.prof);
    return p;
  };
  Sim.prototype.newHome = function (n) { this.homeSeq = this.homeSeq || [0, 0, 0, 0]; return n * 1000 + this.homeSeq[n]++; };
  Sim.prototype.age = function (p) { return (p.alive ? this.year : p.dy) - p.by; };
  Sim.prototype.name = function (p) { return (p.sex ? PT.D.maleNames[p.first] : PT.D.femaleNames[p.first]) + ' ' + PT.D.surnames[p.sur]; };
  Sim.prototype.alive = function (n) { return this.people.filter((p) => p.alive && (n == null || p.n === n)); };
  Sim.prototype.workers = function (n) { return this.people.filter((p) => p.alive && p.n === n && this.age(p) >= 18 && this.age(p) < 66); };
  Sim.prototype.output = function (nt) { const W = Math.max(1, this.workers(nt.id).length); return nt.A * Math.pow(W, 0.7) * Math.pow(Math.max(1, nt.K), 0.3); };
  Sim.prototype.believer = function (p) { return p.s === 2; };
  Sim.prototype.event = function (kind, title, text, data) { this.events.push({ year: this.year, kind, title, text, data: data || {} }); };
  Sim.prototype.pickLeader = function (n, favorInterp) {
    const c = this.people.filter((p) => p.alive && p.n === n && this.age(p) >= 35 && this.age(p) <= 75);
    let best = -1, bs = -1;
    for (const p of c) { const s = p.fame + (p.prof === 7 ? 0.8 : 0) + (p.prof === 5 && favorInterp === 3 ? 0.5 : 0) + (favorInterp >= 0 && p.interp === favorInterp ? 0.4 : 0); if (s > bs) { bs = s; best = p.id; } }
    return best;
  };

  Sim.prototype.initialBelief = function (p) {
    const r = this.rng, a = this.age(p);
    p.conv = clamp(0.5 * p.relig + 0.3 * p.open + 0.2 * r.next(), 0, 1); // convicção: o quanto a pessoa resiste a mudar de ideia
    if (a < 12) { p.s = 1; p.p = 0.45; return; }
    // a mensagem é real, mas ninguém sabe se é piada, ataque ou fenômeno
    const x = 0.35 * (p.open - 0.5) + 0.25 * (p.relig - 0.5) + 0.15 * (p.fear - 0.45) + r.normal(0, 0.2) + (p.n === 0 ? 0.03 : 0);
    p.s = x > 0.14 ? 2 : x > -0.12 ? 1 : 0;
    p.p = [0.15, 0.45, 0.8][p.s];
  };

  /* ---------------- passo anual ---------------- */
  Sim.prototype.step = function () {
    const S = this, r = S.rng;
    S.year++;
    const Y = S.year, rem = 100 - Y;
    for (const p of S.people) p.ev = [];
    // 1. mortes naturais
    for (const p of S.people) {
      if (!p.alive) continue;
      const a = Y - p.by;
      const h = 0.0006 + 0.000028 * Math.exp(0.094 * a) + (a === 0 ? 0.012 : 0);
      if (r.next() < h) S.die(p, 'natural');
    }
    // 2. casamentos e nascimentos
    for (let n = 0; n < 4; n++) {
      const singles = S.people.filter((p) => p.alive && p.n === n && p.spouse < 0 && Y - p.by >= 18 && Y - p.by <= 45);
      const men = singles.filter((p) => p.sex === 1), women = singles.filter((p) => p.sex === 0);
      for (const w of women) {
        if (r.next() > 0.2 || !men.length) continue;
        const k = r.int(men.length), m = men[k];
        if (Math.abs(m.by - w.by) > 10) continue;
        men.splice(k, 1);
        w.spouse = m.id; m.spouse = w.id; const h = S.newHome(n); w.home = h; m.home = h; w.ev.push('casou'); m.ev.push('casou');
      }
      const nt = S.nations[n];
      for (const w of S.people) {
        if (!w.alive || w.n !== n || w.sex !== 0 || w.spouse < 0) continue;
        const a = Y - w.by; if (a < 18 || a > 42) continue;
        let f = 0.27 * Math.exp(-Math.pow((a - 28) / 7, 2)) * (w.kids < 3 ? 1 : 0.3);
        if (S.believer(w) && w.opt < 0.4) f *= 0.6;           // quem teme o veredito tem menos filhos
        if (S.believer(w) && w.opt > 0.65) f *= 1.15;
        f *= 1 + 0.25 * (w.relig - 0.5);
        if (nt.war >= 0) f *= 0.6;
        if (r.next() < f) { const c = S.add(n, Y, w.id, w.spouse); w.kids++; const hb = S.people[w.spouse]; if (hb) hb.kids++; c.ev.push('nasceu'); w.ev.push('filho'); }
      }
    }
    // 3. idade adulta: profissão
    for (const p of S.people) if (p.alive && p.prof < 0 && Y - p.by >= 18) p.prof = r.weighted(NATIONS[p.n].prof);
    // 4. evidências: confirmação científica e avistamento dependem do investimento em ciência
    const sciWorld = S.nations.reduce((a, n) => a + n.sci, 0);
    const gdpWorld0 = S.nations.reduce((a, n) => a + n.gdp0, 0);
    let E = 0;
    if (S.confirmed < 0 && sciWorld > 1.6 * gdpWorld0) { S.confirmed = Y; E += 0.2; S.lastEvidence = Y; S.event('confirmacao', 'Cientistas confirmam: o sinal não é natural', 'Observatórios financiados pelas nações localizam a origem do sinal fora do Sistema Solar. Não é um fenômeno conhecido nem uma fraude.', { ciencia: sciWorld / gdpWorld0 }); }
    const power = sciWorld / gdpWorld0 * (1 + Math.pow(Y / 100, 6) * 40);
    if (S.sighted < 0 && power > 14) { S.sighted = Y; E += 0.5; S.lastEvidence = Y; S.event('avistamento', 'Um objeto é avistado se aproximando', `Telescópios detectam algo vindo na direção da Terra. Faltam ${rem} anos.`, { faltam: rem }); }
    const fatigue = Y - Math.max(S.lastEvidence, 0) > 8 && S.sighted < 0 ? 0.06 : 0;
    const salience = rem <= 10 ? 0.015 * (10 - rem) : 0;
    // 5. crença, interpretação, otimismo
    const byN = [0, 1, 2, 3].map((n) => S.people.filter((p) => p.alive && p.n === n && Y - p.by >= 12));
    const coopLinks = S.council.founded >= 0 && S.council.dissolved < 0;
    for (const p of S.people) {
      if (!p.alive) continue;
      const a = Y - p.by;
      if (a < 12) continue;
      if (a === 12) { p.p = clamp(p.p * 0.8 + r.normal(0.1, 0.1), 0, 1); }
      const pool = byN[p.n];
      // influência social: amostra de conhecidos (e de outras nações, se houver Conselho)
      const cnt = new Array(5).fill(0);
      let f2 = 0, f0 = 0, k = 0;
      const look = (q) => { if (!q || q === p) return; k++; if (q.s === 2) { f2++; cnt[q.interp]++; } else if (q.s === 0) f0++; };
      for (let t = 0; t < 6; t++) look(pool[r.int(pool.length)]);
      if (coopLinks && S.council.members.includes(p.n) && r.next() < 0.5) { const on = S.council.members[r.int(S.council.members.length)]; look(byN[on][r.int(byN[on].length)]); }
      f2 /= Math.max(1, k); f0 /= Math.max(1, k);
      if (a === 12) { p.conv = clamp(0.5 * p.relig + 0.3 * p.open + 0.2 * r.next(), 0, 1); const m = S.people[p.mother]; p.s = m && r.next() < 0.6 ? m.s : 1; }
      const ld = S.people[S.nations[p.n].leader];
      const ldB = ld && ld.alive && ld.s === 2 ? 0.03 * p.trust : 0;
      const faithPull = S.newFaith >= 0 ? 0.03 * p.relig : 0;
      let up = 0, down = 0;
      if (p.s === 0) { up = 0.04 * f2 * (0.5 + p.open) + E * 0.8 + salience; }
      else if (p.s === 1) { up = 0.07 * f2 + 0.03 * p.relig + ldB + faithPull + E + salience; down = 0.07 * f0 * (1 - 0.5 * p.conv) + fatigue * 0.6; }
      else { down = (fatigue + 0.04 * f0) * (1 - p.conv); }
      const u = r.next();
      if (u < up) p.s = Math.min(2, p.s + 1); else if (u < up + down) p.s = Math.max(0, p.s - 1);
      p.p = [0.15, 0.45, 0.8][p.s];
      // interpretação: conformidade com quem acredita mais ao redor
      if (r.next() < 0.06) { let best = p.interp, bv = -1; cnt.forEach((v, j) => { if (v > bv) { bv = v; best = j; } }); if (bv >= 2) p.interp = best; }
      if (p.prof === 6 && r.next() < 0.05) p.interp = 2;
      if (p.prof === 4 && r.next() < 0.05) p.interp = 1;
      // otimismo
      const nt = S.nations[p.n];
      p.opt = clamp(p.opt + 0.03 * (0.5 - p.fear) + (nt.war >= 0 ? -0.04 : 0.005) + (coopLinks && S.council.members.includes(p.n) ? 0.015 : 0) + (p.interp === 2 ? 0.01 * p.relig : 0) + r.normal(0, 0.02), 0, 1);
      // guerra empurra para Força ou Paz
      if (nt.war >= 0 && r.next() < 0.08) p.interp = p.nat > 0.55 ? 3 : 0;
      p.trust = clamp(p.trust + 0.08 * (nt.trustTarget || 0.55) - 0.08 * p.trust + r.normal(0, 0.02), 0, 1);
      // religião nova
      if (S.newFaith >= 0 && p.rel !== 4 && p.interp === 2 && S.believer(p) && r.next() < 0.06) { p.rel = 4; p.relig = Math.max(p.relig, 0.6); p.ev.push('converteu'); }
    }
    // 6. economia e governo de cada nação
    for (const nt of S.nations) S.govern(nt);
    // 7. relações internacionais
    S.diplomacy();
    // 8. religião e movimentos
    const adults = S.people.filter((p) => p.alive && Y - p.by >= 18);
    const bel = adults.filter((p) => S.believer(p));
    const feShare = bel.filter((p) => p.interp === 2).length / Math.max(1, adults.length);
    if (S.newFaith < 0 && Y >= 4 && feShare > 0.1) {
      S.newFaith = Y;
      const cand = bel.filter((p) => p.interp === 2).sort((a, b) => b.relig + b.fame - a.relig - a.fame)[0];
      if (cand) { cand.rel = 4; cand.ev.push('fundou'); S.founder = cand.id; }
      S.event('religiao', 'Nasce uma nova fé: Os Avaliados', `${cand ? S.name(cand) + ', de ' + S.nations[cand.n].name + ', ' : ''}prega que o juízo é espiritual e que é preciso preparar a alma da humanidade.`, { fieis: bel.filter((p) => p.interp === 2).length });
    }
    const skept = adults.filter((p) => p.p < 0.25).length / Math.max(1, adults.length);
    if (S.skeptics < 0 && Y >= 12 && skept > 0.6 && S.sighted < 0) { S.skeptics = Y; S.event('ceticos', 'Surge o movimento "Nada Virá"', `${Math.round(100 * skept)}% dos adultos já não levam a mensagem a sério. Um movimento organizado pede o fim dos gastos com a avaliação.`, { ceticos: skept }); }
    // 9. registro
    S.record();
    S.detect();
    if (Y === 100) S.evaluate();
  };

  Sim.prototype.die = function (p, cause) {
    p.alive = false; p.dy = this.year; p.cause = cause; p.ev.push(cause === 'guerra' ? 'morreu-guerra' : 'morreu');
    this.graves[p.n].push(p.id);
    const sp = p.spouse >= 0 ? this.people[p.spouse] : null; if (sp && sp.alive) { sp.spouse = -1; sp.ev.push('viuvou'); }
    for (const nt of this.nations) if (nt.leader === p.id) nt.leaderDied = true;
  };

  Sim.prototype.govern = function (nt) {
    const S = this, r = S.rng, Y = S.year;
    const ad = S.people.filter((p) => p.alive && p.n === nt.id && Y - p.by >= 18);
    // apoio da população a cada setor
    const sup = new Array(6).fill(0);
    for (const p of ad) {
      if (S.believer(p)) { sup[INTERP[p.interp].sector] += 1; sup[5] += 0.3; }
      else { sup[5] += 1; sup[0] += 0.4 * p.nat; sup[2] += 0.25 * p.relig; }
    }
    const ts = sup.reduce((a, b) => a + b, 0) || 1;
    for (let k = 0; k < 6; k++) sup[k] /= ts;
    // líder
    if (nt.leaderDied || !S.people[nt.leader] || !S.people[nt.leader].alive) {
      nt.leaderDied = false;
      if (nt.regime === 'autocracia') { const old = nt.leader; nt.leader = S.pickLeader(nt.id, 3); const L = S.people[nt.leader]; if (L) S.event('lider', `${nt.name}: novo líder após a morte do anterior`, `${S.name(L)} assume o poder.`, { nacao: nt.id }); }
      else nt.lastElection = Y - 6;
    }
    if (nt.regime === 'democracia' && Y - nt.lastElection >= 6) S.election(nt, ad);
    const L = S.people[nt.leader];
    const plat = new Array(6).fill(0.04);
    if (L) { plat[INTERP[L.interp].sector] += S.believer(L) ? 0.55 : 0.15; plat[5] += S.believer(L) ? 0.15 : 0.45; if (L.nat > 0.6) plat[0] += 0.15; }
    const tp = plat.reduce((a, b) => a + b, 0);
    const wl = nt.regime === 'autocracia' ? 0.7 : 0.45;
    nt.w = sup.map((s, k) => (1 - wl) * s + wl * plat[k] / tp);
    if (nt.war >= 0) { nt.w[0] += 0.25; const t = nt.w.reduce((a, b) => a + b, 0); nt.w = nt.w.map((x) => x / t); }
    // economia
    const bel = ad.filter((p) => S.believer(p));
    const pess = bel.filter((p) => p.opt < 0.4).length / Math.max(1, ad.length);
    const optm = bel.filter((p) => p.opt >= 0.6).length / Math.max(1, ad.length);
    nt.invRate = clamp(0.22 + 0.1 * optm - 0.18 * pess + 0.05 * nt.w[1] - (nt.war >= 0 ? 0.08 : 0), 0.05, 0.4);
    const prev = nt.gdp;
    nt.gdp = S.output(nt) * (nt.war >= 0 ? 0.85 : 1);
    nt.K = nt.K * 0.95 + nt.invRate * nt.gdp;
    nt.A *= 1.008 + 0.04 * nt.w[1] * 0.25;
    nt.growth = prev ? nt.gdp / prev - 1 : 0;
    // bolsa: preço do futuro (cai quando muitos temem o veredito)
    nt.bolsa = clamp(100 * (nt.gdp / nt.gdp0) * Math.exp(1.2 * (optm - pess)) * (nt.war >= 0 ? 0.75 : 1), 5, 1e6); // preço do futuro: cai quando muitos temem o veredito
    const B = 0.25 * nt.gdp;
    nt.M = nt.M * 0.92 + B * nt.w[0];
    nt.sci += B * nt.w[1];
    nt.faithSpend = B * nt.w[2];
    nt.temples = Math.min(6, 1 + Math.floor((nt.templesAcc = (nt.templesAcc || 0) + B * nt.w[2]) / (0.25 * nt.gdp0 * 2)));
    nt.forest = clamp(nt.forest + 0.06 * nt.w[3] - 0.004 * (nt.gdp / nt.gdp0 - 1) * 0.5, 0.05, 0.95);
    nt.coopSpend = B * nt.w[4];
    nt.trustTarget = clamp(0.35 + 0.8 * nt.w[5] - (nt.war >= 0 ? 0.15 : 0) + (L && ad.length ? 0.15 * (ad.filter((p) => p.interp === L.interp).length / ad.length) : 0), 0.1, 0.9);
    nt.trust = ad.reduce((a, p) => a + p.trust, 0) / Math.max(1, ad.length);
    nt.coopYears = nt.w[4] >= 0.16 && nt.war < 0 ? nt.coopYears + 1 : 0;
    // golpe ou revolução em autocracias desacreditadas
    if (nt.regime === 'autocracia' && nt.trust < 0.33 && r.next() < 0.25) {
      const openAvg = ad.reduce((a, p) => a + p.open, 0) / Math.max(1, ad.length);
      if (openAvg > 0.45 || r.next() < 0.5) { nt.regime = 'democracia'; S.election(nt, ad, true); }
      else { nt.leader = S.pickLeader(nt.id, 3); const L2 = S.people[nt.leader]; S.event('golpe', `Golpe em ${nt.name}`, `${L2 ? S.name(L2) : 'Um general'} toma o poder.`, { nacao: nt.id, confianca: nt.trust }); }
    }
  };

  Sim.prototype.election = function (nt, ad, revolution) {
    const S = this, r = S.rng, Y = S.year;
    nt.lastElection = Y;
    const pool = ad.filter((p) => Y - p.by >= 30 && Y - p.by <= 75).sort((a, b) => b.fame + (b.prof === 7 ? 0.6 : 0) - a.fame - (a.prof === 7 ? 0.6 : 0));
    const cands = [];
    for (const p of pool) { if (!cands.some((c) => c.interp === p.interp)) cands.push(p); if (cands.length === 3) break; }
    if (!cands.length) return;
    const votes = new Array(cands.length).fill(0);
    for (const v of ad) {
      let best = 0, bu = -1e9;
      cands.forEach((c, k) => { const u = (S.believer(v) && v.interp === c.interp ? 1.4 : 0) + (S.believer(c) === S.believer(v) ? 0.6 : 0) - Math.abs(v.nat - c.nat) + r.gumbel() * 0.5 + (c.id === nt.leader ? 0.2 * (v.trust - 0.5) : 0); if (u > bu) { bu = u; best = k; } });
      votes[best]++;
    }
    let w = 0; votes.forEach((v, k) => { if (v > votes[w]) w = k; });
    const prev = nt.leader;
    nt.leader = cands[w].id;
    const L = cands[w];
    if (revolution) S.event('revolucao', `Revolução em ${nt.name}: o país vira democracia`, `${S.name(L)} vence a primeira eleição livre com ${Math.round(100 * votes[w] / ad.length)}% dos votos e promete: ${INTERP[L.interp].desc}.`, { nacao: nt.id });
    else if (prev !== nt.leader && (!S.people[prev] || S.people[prev].interp !== L.interp)) S.event('eleicao', `${nt.name} elege ${S.name(L)}`, `Com ${Math.round(100 * votes[w] / ad.length)}% dos votos, vence quem acredita que ${INTERP[L.interp].desc}${S.believer(L) ? '' : ' — embora duvide da própria mensagem'}.`, { nacao: nt.id, interp: L.interp, minor: true });
  };

  Sim.prototype.diplomacy = function () {
    const S = this, r = S.rng, Y = S.year, N = S.nations;
    const Mt = N.reduce((a, n) => a + n.M, 0) || 1;
    const council = S.council.founded >= 0 && S.council.dissolved < 0;
    for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
      const a = N[i], b = N[j];
      const La = S.people[a.leader], Lb = S.people[b.leader];
      const natA = S.alive(i).reduce((s, p) => s + p.nat, 0) / Math.max(1, S.alive(i).length), natB = S.alive(j).reduce((s, p) => s + p.nat, 0) / Math.max(1, S.alive(j).length);
      let d = 0.03 * (natA + natB) - 0.055 + 0.12 * Math.max(0, a.w[0] - 0.2) + 0.12 * Math.max(0, b.w[0] - 0.2)
        + (La && La.interp === 3 ? 0.03 : 0) + (Lb && Lb.interp === 3 ? 0.03 : 0)
        - 0.15 * Math.min(a.w[4], b.w[4]) - (council && S.council.members.includes(i) && S.council.members.includes(j) ? 0.04 : 0)
        + (La && Lb && La.interp !== Lb.interp && (La.interp === 3 || Lb.interp === 3) ? 0.02 : 0) + r.normal(0, 0.025);
      const adj = NEIGH.some(([x, y]) => (x === i && y === j));
      if (!adj) d -= 0.01;
      S.tension[i][j] = S.tension[j][i] = clamp(S.tension[i][j] + d, 0, 1);
    }
    // guerras em curso
    for (const w of S.wars) {
      if (w.end >= 0) continue;
      const A = N[w.a], B = N[w.b];
      w.years++;
      for (const [nat, enemy] of [[A, B], [B, A]]) {
        const ratio = clamp(enemy.M / Math.max(1e-9, nat.M), 0.3, 3);
        for (const p of S.people) {
          if (!p.alive || p.n !== nat.id) continue;
          const a = Y - p.by;
          if (p.prof === 5 && a < 60 && S.rng.next() < 0.06 * ratio) { S.die(p, 'guerra'); nat.warDeaths++; w.deaths++; S.warDeathsTotal++; }
          else if (a >= 1 && S.rng.next() < 0.004 * ratio * (nat === B ? 1.5 : 0.6)) { S.die(p, 'guerra'); nat.warDeaths++; w.deaths++; S.warDeathsTotal++; }
        }
        nat.M *= 0.82; nat.warDamage = Math.min(12, nat.warDamage + 2);
        nat.K *= 0.93;
      }
      // refugiados
      for (const p of S.people) if (p.alive && p.n === B.id && p.prof !== 5 && S.rng.next() < 0.025) {
        const dest = [0, 1, 2, 3].filter((k) => k !== A.id && k !== B.id).sort((x, y) => S.tension[B.id][x] - S.tension[B.id][y])[0];
        if (dest != null) { p.n = dest; p.home = S.newHome(dest); p.ev.push('refugiado'); w.refugees++; }
      }
      const exhausted = w.deaths > 0.35 * (A.soldiers0 + B.soldiers0) || w.years >= 3 + Math.floor(S.rng.next() * 5);
      const mediated = council && S.rng.next() < 0.35;
      if (exhausted || mediated) {
        w.end = Y; A.war = -1; B.war = -1; A.lastWarEnd = Y; B.lastWarEnd = Y;
        // cansaço da guerra: o nacionalismo cai e a confiança no governo agressor despenca
        for (const p of S.people) if (p.alive && (p.n === A.id || p.n === B.id)) { p.nat = clamp(p.nat - 0.06, 0, 1); if (p.n === A.id) p.trust = clamp(p.trust - 0.12 * Math.min(2, w.deaths / 30), 0, 1); }
        S.tension[A.id][B.id] = S.tension[B.id][A.id] = 0.35;
        const win = A.M > B.M ? A : B;
        S.event('paz', `Fim da guerra entre ${A.name} e ${B.name}`, `${w.years} anos de conflito e ${w.deaths} mortos. ${mediated && !exhausted ? 'A paz foi mediada pelo Conselho da Terra.' : `${win.name} sai mais forte, mas ninguém declara vitória.`}`, { mortos: w.deaths, anos: w.years, a: A.id, b: B.id });
        // a experiência da guerra muda a interpretação de parte da população
        for (const p of S.people) if (p.alive && (p.n === A.id || p.n === B.id) && S.rng.next() < 0.25) p.interp = p.nat > 0.6 ? 3 : 0;
      }
    }
    for (const n of N) if (n.war < 0) n.warDamage = Math.max(0, n.warDamage - 0.6);
    // nova guerra
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
      if (i === j || N[i].war >= 0 || N[j].war >= 0) continue;
      const A = N[i], B = N[j], L = S.people[A.leader];
      const hawk = (L && L.interp === 3) || (L && L.nat > 0.62);
      const adA = S.people.filter((p) => p.alive && p.n === i && Y - p.by >= 18);
      const support = adA.filter((p) => p.interp === 3 || p.nat > 0.7).length / Math.max(1, adA.length);
      const rested = Y - (A.lastWarEnd || -99) >= 12 && Y - (B.lastWarEnd || -99) >= 4;
      if (S.tension[i][j] > 0.72 && hawk && rested && A.M > 1.15 * B.M && (A.regime === 'autocracia' ? support > 0.2 : support > 0.4) && r.next() < 0.25) {
        const w = { a: i, b: j, start: Y, end: -1, years: 0, deaths: 0, refugees: 0 };
        S.wars.push(w); A.war = j; B.war = i;
        A.soldiers0 = S.people.filter((p) => p.alive && p.n === i && p.prof === 5).length; B.soldiers0 = S.people.filter((p) => p.alive && p.n === j && p.prof === 5).length;
        S.event('guerra', `GUERRA: ${A.name} ataca ${B.name}`, `${L ? S.name(L) : 'O governo'} acredita que ${INTERP[L ? L.interp : 3].desc}. A tensão entre os dois países chegou a ${Math.round(100 * S.tension[i][j])}%.`, { a: i, b: j, tensao: S.tension[i][j] });
      }
    }
    // Conselho da Terra
    const willing = N.filter((n) => n.coopYears >= 2).map((n) => n.id);
    if (!council && willing.length >= 3 && Y - Math.max(S.council.dissolved, 0) > 3) {
      S.council = { founded: Y, members: willing, fund: 0, projects: [], dissolved: -1 };
      S.event('conselho', 'É fundado o Conselho da Terra', `${willing.map((k) => N[k].name).join(', ')} decidem enfrentar a avaliação juntos.`, { membros: willing });
    } else if (council) {
      S.council.members = N.filter((n) => n.w[4] >= 0.1 && n.war < 0).map((n) => n.id);
      if (S.council.members.length < 2) { S.council.dissolved = Y; S.event('conselho-fim', 'O Conselho da Terra se desfaz', 'Sem membros suficientes dispostos a contribuir, a aliança acaba.', {}); }
      else {
        const gw0 = N.reduce((a, n) => a + n.gdp0, 0);
        S.council.fund += S.council.members.reduce((a, k) => a + N[k].coopSpend, 0) / gw0;
        const P = [['pontes', 'As Pontes da Terra', 0.25, 'Pontes ligam as nações do Conselho pela primeira vez.'], ['antena', 'A Grande Antena', 0.9, 'Uma antena no centro do mundo começa a transmitir uma resposta: "Estamos aqui. Estamos tentando."'], ['desarmamento', 'O Pacto de Desarmamento', 1.4, 'Os membros do Conselho reduzem seus exércitos pela metade.'], ['arca', 'A Arca do Conhecimento', 2.2, 'Uma biblioteca de tudo o que a humanidade sabe é guardada no centro do mundo.']];
        for (const [key, name, cost, text] of P) {
          if (S.council.projects.includes(key)) continue;
          if (S.council.fund >= cost) {
            S.council.projects.push(key);
            if (key === 'pontes') for (const [x, y] of NEIGH) if (S.council.members.includes(x) && S.council.members.includes(y)) S.bridges[x + '-' + y] = Y;
            if (key === 'desarmamento') for (const k of S.council.members) N[k].M *= 0.5;
            S.event('projeto', `Concluído: ${name}`, text, { projeto: key });
          }
          break;
        }
      }
    }
  };

  Sim.prototype.record = function () {
    const S = this, Y = S.year;
    const all = S.people.filter((p) => p.alive);
    const ad = all.filter((p) => Y - p.by >= 18);
    const bel = ad.filter((p) => S.believer(p));
    const interp = [0, 1, 2, 3, 4].map((k) => bel.filter((p) => p.interp === k).length / Math.max(1, bel.length));
    const nat = S.nations.map((nt) => {
      const a = ad.filter((p) => p.n === nt.id), b = a.filter((p) => S.believer(p));
      return { name: nt.name, pop: all.filter((p) => p.n === nt.id).length, believe: b.length / Math.max(1, a.length), gdp: nt.gdp, gdpPc: nt.gdp / Math.max(1, a.length), bolsa: nt.bolsa, M: nt.M, sci: nt.sci, forest: nt.forest, temples: nt.temples, w: nt.w.slice(), regime: nt.regime, leader: nt.leader, war: nt.war, trust: nt.trust, warDamage: nt.warDamage, interp: [0, 1, 2, 3, 4].map((k) => b.filter((p) => p.interp === k).length / Math.max(1, b.length)), invRate: nt.invRate || 0.22, member: S.council.founded >= 0 && S.council.dissolved < 0 && S.council.members.includes(nt.id) };
    });
    const gdp = S.nations.reduce((a, n) => a + n.gdp, 0);
    S.history.push({
      year: Y, pop: all.length, adults: ad.length, believe: bel.length / Math.max(1, ad.length), interp, nations: nat, gdp, gdp0: S.history[0] ? S.history[0].gdp : gdp,
      wars: S.wars.filter((w) => w.end < 0).length, warDeaths: S.warDeathsTotal, tension: Math.max(...[0, 1, 2, 3].flatMap((i) => [0, 1, 2, 3].map((j) => (i < j ? S.tension[i][j] : 0)))),
      council: S.council.founded >= 0 && S.council.dissolved < 0 ? S.council.members.length : 0, projects: S.council.projects.slice(),
      faith: ad.filter((p) => p.rel === 4).length / Math.max(1, ad.length), religious: ad.filter((p) => p.rel !== 3).length / Math.max(1, ad.length),
      optimism: bel.reduce((a, p) => a + p.opt, 0) / Math.max(1, bel.length), invest: S.nations.reduce((a, n) => a + (n.invRate || 0.22) * n.gdp, 0) / Math.max(1e-9, gdp),
      bolsa: S.nations.reduce((a, n) => a + n.bolsa, 0) / 4, forest: S.nations.reduce((a, n) => a + n.forest, 0) / 4,
      bornAfter: all.filter((p) => p.by > 0).length / Math.max(1, all.length),
    });
  };

  /* eventos de limiar (além dos gerados nas regras) */
  Sim.prototype.detect = function () {
    const S = this, h = S.history[S.history.length - 1], prev = S.history[S.history.length - 2], F = S.flags;
    if (!prev) return;
    for (const t of [0.5, 0.75]) if (h.believe >= t && prev.believe < t && !F['b' + t]) { F['b' + t] = 1; S.event('crenca', `${Math.round(100 * h.believe)}% ACREDITAM`, `Pela primeira vez, ${t === 0.5 ? 'metade dos adultos' : 'três em cada quatro adultos'} leva a mensagem a sério.`, { acreditam: h.believe }); }
    if (h.believe < 0.12 && !F.low && S.year > 5) { F.low = 1; S.event('crenca', `Só ${Math.round(100 * h.believe)}% ainda acreditam`, 'O aviso virou piada para a maioria.', { acreditam: h.believe }); }
    if (h.bornAfter >= 0.5 && !F.gen) { F.gen = 1; S.event('geracao', 'Metade do mundo nasceu depois da mensagem', 'Para eles, a avaliação sempre existiu: é um fato da vida, não uma notícia.', { nascidos: h.bornAfter }); }
    const bm = Math.min(...h.nations.map((n) => n.bolsa)), bp = Math.min(...prev.nations.map((n) => n.bolsa));
    for (const n of h.nations) { const p0 = prev.nations[h.nations.indexOf(n)]; if (n.bolsa < p0.bolsa * 0.75 && S.year - (F['crash' + n.name] || -99) > 15) { F['crash' + n.name] = S.year; S.event('bolsa', `Bolsa de ${n.name} despenca ${Math.round(100 * (1 - n.bolsa / p0.bolsa))}%`, 'Investidores deixam de apostar num futuro que talvez não venha.', { nacao: S.nations.findIndex((x) => x.name === n.name) }); } }
    const rem = 100 - S.year;
    if ([50, 25, 10, 1].includes(rem)) S.event('contagem', `FALTAM ${rem} ${rem === 1 ? 'ANO' : 'ANOS'}`, '', { faltam: rem });
  };

  /* ---------------- a avaliação ---------------- */
  Sim.prototype.evaluate = function () {
    const S = this, h = S.history[S.history.length - 1];
    const peak = Math.max(...S.history.map((x) => x.pop));
    const warYears = S.wars.reduce((a, w) => a + w.years, 0);
    const optAll = S.people.filter((p) => p.alive && S.year - p.by >= 18).reduce((a, p, _, arr) => a + p.opt / arr.length, 0);
    const score = [
      clamp(100 * (1 - S.warDeathsTotal / (0.12 * peak)) - 0.8 * warYears + 10 * (h.council ? 1 : 0), 0, 100),               // paz
      clamp(100 * Math.min(1, S.nations.reduce((a, n) => a + n.sci, 0) / (S.nations.reduce((a, n) => a + n.gdp0, 0) * 14)) + (S.council.projects.includes('antena') ? 10 : 0) + (S.council.projects.includes('arca') ? 10 : 0), 0, 100), // ciência
      clamp(100 * (0.5 * h.religious + 0.5 * optAll) - 15 + 20 * h.faith, 0, 100),                                             // fé (religiosidade e esperança)
      clamp(100 * S.nations.reduce((a, n) => a + n.M, 0) / (S.nations.reduce((a, n) => a + n.gdp0, 0) * 1.6), 0, 100),          // força
      clamp(50 + 250 * (h.forest - S.history[0].forest), 0, 100),                                                               // natureza (variação das florestas)
    ];
    const total = score.reduce((a, s, k) => a + s * S.criteria[k], 0);
    const verdict = total >= 60 ? 'APROVADA' : total >= 40 ? 'EM OBSERVAÇÃO' : 'REPROVADA';
    // o que a humanidade apostou: interpretação dos que acreditavam ao longo do século
    const bet = [0, 1, 2, 3, 4].map((k) => S.history.reduce((a, x) => a + x.interp[k] * x.believe, 0));
    const tb = bet.reduce((a, b) => a + b, 0) || 1;
    S.result = { score, total, verdict, criteria: S.criteria, bet: bet.map((b) => b / tb) };
    S.event('avaliacao', `VEREDITO: ${verdict}`, `Nota ${Math.round(total)} de 100.`, S.result);
  };

  Sim.INTERP = INTERP; Sim.SECTORS = SECTORS; Sim.PROFS = PROFS; Sim.RELIGIONS = RELIGIONS; Sim.NATIONS = NATIONS; Sim.NEIGH = NEIGH;
  G.Avaliacao = Sim;
  if (typeof module !== 'undefined') module.exports = Sim;
})(typeof globalThis !== 'undefined' ? globalThis : this);
