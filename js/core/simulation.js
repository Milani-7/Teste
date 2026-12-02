/* Orquestrador: gênese da civilização (ano 0 = Dia da Revelação) e passo anual. */
(function (PT) {
  'use strict';
  const D = PT.D, clamp = PT.clamp, Ag = PT.Agents, J = D.JOB;

  const DEFAULT_PARAMS = {
    seed: 'peso-do-tempo', popSize: 100000, control: false,
    horizonWeight: 1.0,      // influência do horizonte conhecido nas decisões individuais
    revelationShock: 1.0,    // intensidade do choque emocional da revelação
    discrimination: 1.0,     // peso que empregadores dão ao horizonte revelado
    religAnxietyMean: 0.0,   // efeito médio da religiosidade sobre a ansiedade (0 = nenhum pressuposto)
    fertility: 1.0,          // escala da fecundidade de base
  };

  function freshStats() {
    return {
      birthsYear: 0, deathsYear: 0, deathAgeSum: 0, newbornDeathAgeSum: 0, marriagesYear: 0, divorcesYear: 0,
      orphansYear: 0, birthsToShortParents: 0, uniEntrants: 0, eduDecisions: 0, uniBy: { en: [0, 0], dn: [0, 0] },
      bizFailed: 0, bizOpened: 0, revelationDeconversions: 0, revelationConversions: 0, horizonJudged: 0,
    };
  }

  function ensureTmp(S) {
    const cap = S.pop.cap;
    if (!S.tmp || S.tmp.cap !== cap) {
      S.tmp = Object.assign(S.tmp || {}, {
        cap, seeking: new Uint8Array(cap), invest: new Float64Array(cap), investShare: new Float32Array(cap),
        metricBuf1: new Float64Array(cap), metricBuf2: new Float64Array(cap),
        birthsByMotherAge: (S.tmp && S.tmp.birthsByMotherAge) || new Float64Array(50),
      });
    }
    S.tmp.horizonJudged = 0;
  }

  function createState(params) {
    const p = Object.assign({}, DEFAULT_PARAMS, params || {});
    p.popSize = clamp(Math.round(p.popSize), 1000, 400000);
    const S = {
      version: 1, params: p, year: 0,
      rng: new PT.RNG(String(p.seed) + (p.control ? '' : '')),
      pop: new PT.Population(Math.ceil(p.popSize * 1.3)),
      log: new PT.LifeLog(p.popSize * 4),
      econ: PT.Econ.createState(), politics: PT.Society.createPolitics(),
      laws: { antiDiscrimination: 0, creditDisclosure: 0, insuranceDisclosure: 0, horizonPension: 0, exemptShort: 0, capitalization: 0, natalSubsidy: 0, shortLifeFund: 0, registry: 0 },
      religions: D.religions.map((r) => Object.assign({}, r, { share0: r.share, founded: undefined })),
      culture: { vFamily: 55, vCareer: 50, vPleasure: 50, vLegacy: 50, vAltruism: 50, divorceNorm: 1 },
      stats: Object.assign(freshStats(), { employmentGapShort: 0, disclosureRate: 0.3, adults: 0 }),
      history: [], notableDisclosures: [], preRevelation: null, stories: [], flags: {},
    };
    S.events = new PT.EventStore(S, []);
    S.childrenIndex = (i) => S.pop.children(i);
    return S;
  }

  /* ---------------- GÊNESE ---------------- */
  function genesis(S) {
    const P = S.pop, f = P.f, rng = S.rng, N = S.params.popSize, e = S.econ;
    const ageW = [];
    for (let a = 0; a <= 100; a++) ageW.push(a < 15 ? 1.3 : a < 30 ? 1.5 : a < 45 ? 1.45 : a < 60 ? 1.15 : a < 75 ? 0.7 : 0.3 * Math.exp(-(a - 75) / 8));
    for (let q = 0; q < N; q++) {
      const age = rng.weighted(ageW);
      const sex = rng.int(2);
      const i = P.add();
      Ag.init(S, i, { sex, birthYear: -age, deathAge: PT.LifeTable.sample(rng, sex, age) });
    }
    P.rebuildAlive();
    ensureTmp(S);
    // escolaridade, trabalho, profissão
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const age = -f.birthYear[i];
      if (age < 18) continue;
      const z = (f.iq[i] - 100) / 15 + rng.normal(0, 0.8);
      f.edu[i] = z < -0.45 ? 0 : z < 0.75 ? 1 : z < 1.6 ? 2 : 3;
      if (age > 60 && f.edu[i] > 0 && rng.chance(0.3)) f.edu[i]--;
      if (age < 23 && f.edu[i] >= 2) { f.studyLeft[i] = Math.max(1, 22 - age); f.edu[i] = 1; continue; }
      Ag.assignProfession(S, i);
      f.exper[i] = clamp(age - 18 - (f.edu[i] >= 2 ? 4 : 0), 0, 255);
      f.contribYears[i] = clamp(Math.round((Math.min(age, 65) - 20) * rng.range(0.6, 1)), 0, 45);
      if (age >= 65 || (age >= 60 && rng.chance(0.4))) f.job[i] = J.RET;
      else {
        const x = rng.next();
        f.job[i] = x < 0.07 ? J.UNEMP : x < 0.12 ? J.OUT : x < 0.16 ? J.ENT : J.EMP;
      }
    }
    // patrimônio inicial (log-normal; cresce com idade e escolaridade)
    let tot = 0;
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const age = -f.birthYear[i];
      if (age < 18) continue;
      const w = Math.exp(rng.normal(0, 1.25)) * (0.2 + Math.min(age - 18, 45) / 15) * (1 + 0.5 * f.edu[i]);
      f.wealth[i] = w; tot += w;
      if (f.job[i] === J.ENT) { f.bizCap[i] = w * 0.5; f.wealth[i] -= f.bizCap[i]; }
    }
    // escala: riqueza total ≈ 4,4× produção anual estimada (K/Y ≈ 3 com ~68% investido)
    let L = 0;
    for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (f.job[i] === J.EMP || f.job[i] === J.ENT) L += Ag.productivity(S, i); }
    const Yest = 30000 * L / (1 - e.alpha);
    const scale = 4.4 * Yest / Math.max(1, tot);
    let wsum = 0, wn = 0;
    for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; f.wealth[i] *= scale; f.bizCap[i] *= scale; if (-f.birthYear[i] >= 18) { wsum += f.wealth[i]; wn++; } }
    e.meanWealth = wsum / Math.max(1, wn);
    for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (f.job[i] === J.EMP || f.job[i] === J.UNEMP) if (rng.chance(0.15)) { f.debt[i] = f.wealth[i] * rng.range(0.1, 0.6); } }
    // casais iniciais
    const buckets = PT.Family.ageBuckets(S);
    const singleMen = []; for (let a = 0; a <= 120; a++) singleMen.push([]);
    for (let a = 18; a <= 100; a++) for (const i of buckets[a]) if (f.sex[i] === 1 && f.orient[i] === 0) singleMen[a].push(i);
    for (let a = 18; a <= 100; a++) {
      const pMarried = a < 22 ? 0.12 : a < 28 ? 0.4 : a < 70 ? 0.62 : 0.45;
      for (const i of buckets[a]) {
        if (f.sex[i] !== 0 || f.orient[i] !== 0 || !rng.chance(pMarried)) continue;
        for (let t = 0; t < 6; t++) {
          const am = clamp(a + Math.round(rng.normal(2.5, 4)), 18, 105);
          const pool = singleMen[am];
          if (!pool.length) continue;
          const idx = rng.int(pool.length);
          const j = pool[idx];
          pool[idx] = pool[pool.length - 1]; pool.pop();
          f.spouse[i] = j; f.spouse[j] = i; f.marriages[i] = 1; f.marriages[j] = 1;
          f.marriageYear[i] = f.marriageYear[j] = -Math.min(a - 20, rng.int(40)) ;
          break;
        }
      }
    }
    // filiação: mães vivas entre os residentes
    for (let a = 0; a <= 65; a++) {
      for (const c of buckets[a]) {
        if (a > 25 && !rng.chance(0.85)) continue;
        for (let t = 0; t < 4; t++) {
          const am = clamp(a + Math.round(rng.normal(28, 5.5)), a + 16, a + 46);
          const pool = buckets[am];
          if (!pool || !pool.length) continue;
          const m = pool[rng.int(pool.length)];
          if (f.sex[m] !== 0 || f.nChildren[m] >= Math.max(1, f.wantKids[m] + 1)) continue;
          f.mother[c] = m;
          const sp = f.spouse[m];
          if (sp >= 0 && rng.chance(0.85) && f.birthYear[sp] <= f.birthYear[c] - 16) f.father[c] = sp;
          f.nChildren[m]++; if (f.father[c] >= 0) f.nChildren[f.father[c]]++;
          f.sur1[c] = f.sur2[m]; if (f.father[c] >= 0) f.sur2[c] = f.sur2[f.father[c]];
          if (rng.chance(0.8)) f.religion[c] = f.religion[m];
          P.linkChild(c);
          break;
        }
      }
    }
    // notoriedade pública
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const pot = D.professions[f.prof[i]].fame || 0;
      if (pot > 0) f.fame[i] = clamp(Math.round(100 * pot * Math.pow(rng.next(), 6) + (f.job[i] === J.ENT ? 10 : 0)), 0, 100);
    }
    PT.Family.friendships(S, buckets, true);
    // registro pré-revelação
    let anx = 0, n = 0; for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (-f.birthYear[i] >= 18) { anx += f.anxiety[i]; n++; } }
    S.preRevelation = { anxiety: n ? anx / n : 0 };
    // macro inicial
    PT.Econ.production(S);
    // ---- O DIA DA REVELAÇÃO ----
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const age = -f.birthYear[i];
      if (age >= 18) PT.Psych.reveal(S, i, age);
    }
    for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (-f.birthYear[i] >= 18) f.revealYear[i] = 0; }
    PT.Econ.production(S);
    PT.Econ.incomes(S);
    S.stats.adults = n;
    PT.Society.election(S);
    PT.Metrics.compute(S); // estatísticas auxiliares para o macro
    PT.Econ.macro(S);
    S.econ.bankLosses = 0;
    const h = PT.Metrics.compute(S);
    h.growth = 0; h.tfr = NaN; h.births = NaN; h.deaths = NaN; h.birthRate = NaN; h.deathRate = NaN; h.marriageRate = NaN; h.divorceRate = NaN;
    S.history.push(h);
    S.events.add({ cat: 'demografia', title: S.params.control ? 'Ano 0 — grupo-controle: ninguém recebe a data' : 'Ano 0 — O Dia da Revelação',
      text: S.params.control
        ? `${P.nAlive.toLocaleString('pt-BR')} habitantes. Neste experimento-controle, a previsão não é entregue; a mortalidade é a mesma, mas ninguém conhece a própria data.`
        : `${n.toLocaleString('pt-BR')} adultos recebem, no mesmo dia, a idade exata em que morrerão. A partir de agora, cada pessoa a receberá ao completar 18 anos. A ansiedade média dos adultos passou de ${S.preRevelation.anxiety.toFixed(1)} para ${h.anxiety.toFixed(1)}.`,
      evidence: [['População', P.nAlive], ['Adultos', n], ['Idade de morte média conhecida', isNaN(h.meanDestinyKnown) ? '—' : h.meanDestinyKnown.toFixed(1)]],
      rule: 'Premissa do experimento.', people: [] });
  }

  /* ---------------- MORTE ---------------- */
  function die(S, i, age) {
    const P = S.pop, f = P.f, Y = S.year, st = S.stats;
    PT.Econ.settleEstate(S, i);
    f.status[i] = 1; f.endYear[i] = Y;
    S.log.add(i, Y, D.EV.DIED, age);
    st.deathsYear++; st.deathAgeSum += age;
    const sp = f.spouse[i];
    if (sp >= 0 && f.status[sp] === 0) {
      f.spouse[sp] = -1;
      f.wellbeing[sp] = clamp(f.wellbeing[sp] - 15, 0, 100);
      f.anxiety[sp] = clamp(f.anxiety[sp] + 8, 0, 100);
      f.relig[sp] = clamp(f.relig[sp] + (f.religCoef[sp] > 0 ? 4 : -2), 0, 100);
      S.log.add(sp, Y, D.EV.WIDOW, i);
      if (S.year - f.strategyYear[sp] > 2 && S.rng.chance(0.4)) PT.Psych.chooseStrategy(S, sp, Y - f.birthYear[sp], 0.3);
    }
    const kids = P.children(i);
    let minors = 0;
    for (const c of kids) {
      if (f.status[c] !== 0) continue;
      S.log.add(c, Y, D.EV.ORPHAN, i);
      if (Y - f.birthYear[c] < 18) { minors++; st.orphansYear++; }
    }
    for (const par of [f.mother[i], f.father[i]]) if (par >= 0 && f.status[par] === 0) { S.log.add(par, Y, D.EV.LOSTCHILD, i); f.wellbeing[par] = clamp(f.wellbeing[par] - 12, 0, 100); }
    if (minors > 0 && f.known[i]) S.stories.push({ type: 'orphans', id: i, year: Y, minors });
    if (f.fame[i] >= 70) S.stories.push({ type: 'famousDeath', id: i, year: Y });
    if (age >= 105) S.stories.push({ type: 'oldDeath', id: i, year: Y });
    f.spouse[i] = sp >= 0 ? sp : -1; // mantém o último cônjuge para a genealogia
  }

  /* ---------------- PASSO ANUAL ---------------- */
  function step(S) {
    const P = S.pop, f = P.f;
    S.year++;
    const Y = S.year;
    const keep = { employmentGapShort: S.stats.employmentGapShort, disclosureRate: S.stats.disclosureRate, adults: S.stats.adults, meanTrust: S.stats.meanTrust, unemployment: S.stats.unemployment, highAnxiety: S.stats.highAnxiety, wealthGini: S.stats.wealthGini, tfr: S.stats.tfr, higherEdShare: S.stats.higherEdShare, unemployedCount: S.stats.unemployedCount, discrimLostShare: S.stats.discrimLostShare };
    S.stats = Object.assign(freshStats(), keep);
    S.notableDisclosures = []; S.stories = [];
    ensureTmp(S);
    // 1. mortes (destino) — inclusive viúvos ficam com spouse=-1
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const age = Y - f.birthYear[i];
      if (age >= f.deathAge[i]) die(S, i, age);
    }
    // mortos não ficam como cônjuges dos vivos
    P.rebuildAlive();
    for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; const sp = f.spouse[i]; if (sp >= 0 && f.status[sp] !== 0) f.spouse[i] = -1; }
    // 2. revelação aos 18 anos + escolha educacional
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const age = Y - f.birthYear[i];
      if (age === 18 && f.strategy[i] === 0) {
        PT.Psych.reveal(S, i, age);
        PT.Econ.educationChoice(S, i, age);
      }
    }
    // 3. economia
    PT.Econ.labor(S);
    PT.Econ.entrepreneurship(S);
    PT.Econ.production(S);
    PT.Econ.insurance(S);
    PT.Econ.incomes(S);
    PT.Econ.annuityMarket(S);
    // 4. relações
    const buckets = PT.Family.ageBuckets(S);
    PT.Family.friendships(S, buckets, false);
    PT.Family.matching(S, buckets);
    PT.Family.divorces(S);
    ensureTmp(S);
    const nBefore = P.n;
    PT.Family.births(S);
    ensureTmp(S);
    // mortalidade no primeiro ano de vida (destino = 0 anos): morre no ano do nascimento
    let infantDeaths = 0;
    for (let i = nBefore; i < P.n; i++) if (f.status[i] === 0 && f.deathAge[i] === 0) { die(S, i, 0); infantDeaths++; }
    if (infantDeaths) P.rebuildAlive();
    // 5. psicologia
    for (let k = 0; k < P.nAlive; k++) {
      const i = P.alive[k];
      const age = Y - f.birthYear[i];
      if (age >= 18) PT.Psych.yearlyUpdate(S, i, age);
    }
    // 6. religião, política
    PT.Society.religionYear(S, buckets);
    PT.Society.movements(S);
    if (Y % 4 === 0) PT.Society.election(S);
    // 7. migração e cultura
    PT.Society.migration(S);
    ensureTmp(S);
    PT.Society.culture(S);
    // 8. macro e indicadores
    PT.Econ.macro(S);
    const h = PT.Metrics.compute(S);
    S.history.push(h);
    PT.Society.legislate(S);
    // clima de confiança: crises reduzem
    const e = S.econ;
    e.trustClimate = clamp(0.7 * e.trustClimate + 0.3 * (-(h.unemployment > 0.1 ? 4 : 0) - (S.politics.pensionCrisisYears >= 2 ? 3 : 0) - (h.govDebtGdp > 0.9 ? 3 : 0) - (!e.ins.active ? 1 : 0) + (h.growth > 0.02 ? 2 : 0) - (h.growth < -0.01 ? 3 : 0)), -12, 8);
    PT.Events.detect(S, h);
    return h;
  }

  /* ---------------- CONSULTAS ---------------- */
  function personSummary(S, i) {
    const f = S.pop.f, Y = S.year;
    const age = Ag.age(S, i);
    return {
      id: i, name: Ag.name(S, i), sex: f.sex[i], age, birthYear: f.birthYear[i], status: f.status[i], endYear: f.status[i] ? f.endYear[i] : null,
      deathAge: f.deathAge[i], deathYear: f.birthYear[i] + f.deathAge[i], known: f.known[i], disclosed: f.disclosed[i],
      remaining: f.status[i] === 0 ? f.deathAge[i] - age : null,
      strategy: f.strategy[i], job: f.job[i], prof: f.prof[i], fame: f.fame[i], religion: f.religion[i],
    };
  }

  function personDetail(S, i) {
    const f = S.pop.f, P = S.pop;
    const base = personSummary(S, i);
    const rel = (j) => (j >= 0 ? personSummary(S, j) : null);
    const friends = [];
    for (let k = 0; k < 4; k++) { const j = P.friends[i * 4 + k]; if (j >= 0) friends.push(personSummary(S, j)); }
    const kids = P.children(i).map((c) => personSummary(S, c));
    const grand = [];
    for (const c of kids) for (const g of P.children(c.id)) grand.push(personSummary(S, g));
    const siblings = [];
    if (f.mother[i] >= 0) for (const s of P.children(f.mother[i])) if (s !== i) siblings.push(personSummary(S, s));
    return Object.assign(base, {
      orient: f.orient[i], immigrant: f.immigrant[i],
      traits: { O: f.O[i], C: f.C[i], E: f.E[i], A: f.A[i], N: f.N[i], iq: f.iq[i] },
      values: { family: f.vFamily[i], career: f.vCareer[i], pleasure: f.vPleasure[i], legacy: f.vLegacy[i], altruism: f.vAltruism[i], privacy: f.privacy[i], horizonCare: f.horizonCare[i], seeKidsAdult: f.seeKidsAdult[i] },
      edu: f.edu[i], studying: f.studyLeft[i] > 0, income: f.income[i], wealth: f.wealth[i], debt: f.debt[i], bizCap: f.bizCap[i], consumption: f.consumption[i],
      annuity: f.annuity[i], insured: f.insured[i], contribYears: f.contribYears[i],
      relig: f.relig[i], religCoef: f.religCoef[i], ideo: f.ideo[i], auth: f.auth[i], party: f.party[i], movement: f.movement[i],
      fear: f.fear[i], goal: f.goal[i], interests: [f.interest1[i], f.interest2[i]], wantKids: f.wantKids[i], nChildren: f.nChildren[i],
      anxiety: f.anxiety[i], wellbeing: f.wellbeing[i], meaning: f.meaning[i], trust: f.trust[i], revealYear: f.revealYear[i],
      mother: rel(f.mother[i]), father: rel(f.father[i]), spouse: rel(f.spouse[i]), marriageYear: f.marriageYear[i],
      children: kids, grandchildren: grand, siblings, friends,
      life: S.log.forPerson(i),
      pastSpouses: (() => { const out = []; const L = S.log; for (let k = 0; k < L.n; k++) if (L.pid[k] === i && L.type[k] === D.EV.MARRY && L.arg[k] !== f.spouse[i] && !out.includes(L.arg[k])) out.push(L.arg[k]); return out.map((j) => personSummary(S, j)); })(),
    });
  }

  function search(S, q) {
    const P = S.pop, f = P.f;
    const out = [];
    const limit = q.limit || 60;
    const text = (q.text || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const idq = /^#?\d+$/.test(text) ? parseInt(text.replace('#', ''), 10) : -1;
    if (idq >= 0 && idq < P.n) return [personSummary(S, idq)];
    const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const fN = D.femaleNames.map(norm), mN = D.maleNames.map(norm), sN = D.surnames.map(norm);
    const parts = text.split(/\s+/).filter(Boolean);
    let seen = 0;
    const start = q.offset || 0;
    for (let i = 0; i < P.n; i++) {
      if (q.alive === 'alive' && f.status[i] !== 0) continue;
      if (q.alive === 'dead' && f.status[i] !== 1) continue;
      const age = (f.status[i] === 0 ? S.year : f.endYear[i]) - f.birthYear[i];
      if (q.minAge != null && age < q.minAge) continue;
      if (q.maxAge != null && age > q.maxAge) continue;
      if (q.minDeath != null && f.deathAge[i] < q.minDeath) continue;
      if (q.maxDeath != null && f.deathAge[i] > q.maxDeath) continue;
      if (q.strategy != null && q.strategy !== '' && f.strategy[i] !== +q.strategy) continue;
      if (q.famous && f.fame[i] < 50) continue;
      if (parts.length) {
        const fn = f.sex[i] ? mN[f.first[i]] : fN[f.first[i]];
        const full = fn + ' ' + sN[f.sur1[i]] + ' ' + sN[f.sur2[i]];
        if (!parts.every((p) => full.includes(p))) continue;
      }
      if (seen++ < start) continue;
      out.push(personSummary(S, i));
      if (out.length >= limit) break;
    }
    if (q.famous) out.sort((a, b) => b.fame - a.fame);
    return out;
  }

  /* ---------------- PERSISTÊNCIA ---------------- */
  function serialize(S) {
    return {
      version: S.version, params: S.params, year: S.year, rng: S.rng.getState(),
      pop: S.pop.serialize(), log: S.log.serialize(),
      econ: S.econ, politics: S.politics, laws: S.laws, religions: S.religions, culture: S.culture,
      stats: S.stats, history: S.history, events: S.events.list, preRevelation: S.preRevelation, flags: S.flags,
    };
  }
  function deserialize(o) {
    const S = createState(o.params);
    S.year = o.year; S.rng.setState(o.rng);
    S.pop = PT.Population.deserialize(o.pop);
    S.log = PT.LifeLog.deserialize(o.log);
    S.econ = o.econ; S.politics = o.politics; S.laws = o.laws; S.religions = o.religions; S.culture = o.culture;
    S.stats = o.stats; S.history = o.history; S.preRevelation = o.preRevelation; S.flags = o.flags || {};
    S.events = new PT.EventStore(S, o.events);
    S.tmp = null; ensureTmp(S);
    return S;
  }

  function lifeYear(S, i, type) {
    const L = S.log;
    for (let k = 0; k < L.n; k++) if (L.pid[k] === i && L.type[k] === type) return L.year[k];
    return '?';
  }

  PT.Sim = { DEFAULT_PARAMS, lifeYear, createState, genesis, step, personSummary, personDetail, search, serialize, deserialize,
    create(params) { const S = createState(params); genesis(S); return S; } };
})(globalThis.PT = globalThis.PT || {});
