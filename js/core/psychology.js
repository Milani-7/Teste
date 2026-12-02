/* Psicologia: revelação aos 18 anos, escolha de estratégia de vida, revelação pública
   da data, ansiedade, bem-estar, sentido e confiança.
   Todos os coeficientes estão aqui, explícitos, e são descritos na aba Metodologia. */
(function (PT) {
  'use strict';
  const D = PT.D, clamp = PT.clamp, sig = PT.sigmoid, A = PT.Agents;
  const NS = D.NSTRAT;
  const U = new Float64Array(NS);

  // Coeficientes das utilidades de estratégia (documentados na metodologia).
  // Variáveis: o,c,e,a,n (traços centrados, -1..1), r religiosidade (0..1),
  // short/long/mid funções do horizonte, def = "déficit" frente ao esperado,
  // pl/fa/ca/le/al = valores pessoais centrados, fam = cônjuge, kids = filhos menores, w = riqueza relativa.
  const STRATEGY_RULES = [
    null,
    { name: 'Intensidade', f: 'e·0,8 + o·0,6 + prazer·0,7 − c·0,5 + H·(curto·1,2 + déficit·0,6)' },
    { name: 'Estabilidade', f: 'c·0,8 + família·0,9 + a·0,4 + cônjuge·0,5 + H·(longo·0,6 − curto·0,4)' },
    { name: 'Dissipação', f: 'prazer·0,6 − c·0,8 − legado·0,6 + riqueza·0,4 − filhos·0,5 + H·(curto·1,0) − 0,3' },
    { name: 'Legado', f: 'legado·0,8 + c·0,6 + filhos·0,6 + riqueza·0,4 + H·(curto·filhos·0,4)' },
    { name: 'Angústia', f: 'n·1,4 − apoio·0,4 + H·(déficit·0,9 + curto·0,6) − 0,4' },
    { name: 'Transcendência', f: 'relig·1,4 + o·0,3 + n·0,3 + H·(déficit·0,5) − 0,6' },
    { name: 'Ambição', f: 'carreira·0,9 + e·0,5 + QI·0,4 + c·0,3 + H·(intermediário·0,5)' },
    { name: 'Desapego', f: '−c·0,6 + o·0,5 − carreira·0,2 + H·(curto·1,2 − longo·0,6) − 0,2' },
    { name: 'Dedicação', f: 'altruísmo·0,9 + a·0,7 + relig·0,3 + H·(curto·0,4) − 0,1' },
    { name: 'Indiferença', f: '−n·1,0 + c·0,3 − o·0,4 + 0,3 − H·(|déficit|·0,7)' },
  ];

  const Psych = {
    STRATEGY_RULES,

    horizonFeatures(S, i, age) {
      const f = S.pop.f;
      const H = A.horizon(S, i, age);
      const expected = PT.LifeTable.expectedDeathAge(f.sex[i], Math.min(age, 18));
      const destiny = f.known[i] ? f.deathAge[i] : expected;
      return {
        H,
        short: sig((15 - H) / 4),
        long: sig((H - 50) / 6),
        mid: Math.exp(-Math.pow((H - 25) / 12, 2)),
        def: clamp((expected - destiny) / 25, -1, 1),
      };
    },

    strategyUtilities(S, i, age) {
      const f = S.pop.f, hw = S.params.horizonWeight;
      const hf = Psych.horizonFeatures(S, i, age);
      const o = (f.O[i] - 50) / 50, c = (f.C[i] - 50) / 50, e = (f.E[i] - 50) / 50, a = (f.A[i] - 50) / 50, n = (f.N[i] - 50) / 50;
      const r = f.relig[i] / 100, iq = (f.iq[i] - 100) / 30;
      const pl = (f.vPleasure[i] - 50) / 50, fa = (f.vFamily[i] - 50) / 50, ca = (f.vCareer[i] - 50) / 50, le = (f.vLegacy[i] - 50) / 50, al = (f.vAltruism[i] - 50) / 50;
      const fam = f.spouse[i] >= 0 ? 1 : 0;
      const kids = f.nChildren[i] > 0 ? 1 : 0;
      const w = clamp(Math.log((Math.max(0, f.wealth[i]) + 1000) / (S.econ.meanWealth + 1000)) / 2, -1, 1);
      const support = fam + Math.min(1, Psych.friendCount(S, i) / 4);
      const { short, long, mid, def } = hf;
      U[0] = -1e9;
      U[1] = 0.8 * e + 0.6 * o + 0.7 * pl - 0.5 * c + hw * (1.2 * short + 0.6 * def);
      U[2] = 0.8 * c + 0.9 * fa + 0.4 * a + 0.5 * fam + hw * (0.6 * long - 0.4 * short);
      U[3] = 0.6 * pl - 0.8 * c - 0.6 * le + 0.4 * w - 0.5 * kids + hw * (1.0 * short) - 0.3;
      U[4] = 0.8 * le + 0.6 * c + 0.6 * kids + 0.4 * w + hw * (0.4 * short * kids);
      U[5] = 1.4 * n - 0.4 * support + hw * (0.9 * def + 0.6 * short) - 0.4;
      U[6] = 1.4 * r + 0.3 * o + 0.3 * n + hw * (0.5 * def) - 0.6;
      U[7] = 0.9 * ca + 0.5 * e + 0.4 * iq + 0.3 * c + hw * (0.5 * mid);
      U[8] = -0.6 * c + 0.5 * o - 0.2 * ca + hw * (1.2 * short - 0.6 * long) - 0.2;
      U[9] = 0.9 * al + 0.7 * a + 0.3 * r + hw * (0.4 * short) - 0.1;
      U[10] = -1.0 * n + 0.3 * c - 0.4 * o + 0.3 - hw * (0.7 * Math.abs(def));
      return U;
    },

    chooseStrategy(S, i, age, inertia) {
      const f = S.pop.f, rng = S.rng;
      const u = Psych.strategyUtilities(S, i, age);
      let best = 1, bv = -1e9;
      const cur = f.strategy[i];
      for (let k = 1; k < NS; k++) {
        const v = u[k] + 0.6 * rng.gumbel() + (k === cur ? inertia : 0);
        if (v > bv) { bv = v; best = k; }
      }
      if (best !== cur) {
        f.strategy[i] = best; f.strategyYear[i] = S.year;
        if (cur !== 0) S.log.add(i, S.year, D.EV.STRATEGY, best);
      }
      return best;
    },

    friendCount(S, i) {
      const fr = S.pop.friends, st = S.pop.f.status; let c = 0;
      for (let k = 0; k < 4; k++) { const j = fr[i * 4 + k]; if (j >= 0 && st[j] === 0) c++; }
      return c;
    },

    /* Aos 18 anos (ou no Dia da Revelação, para adultos do ano 0). */
    reveal(S, i, age) {
      const f = S.pop.f, rng = S.rng;
      if (S.params.control) {
        // grupo-controle: ninguém recebe a data; a pessoa ainda define uma orientação de vida
        Psych.chooseStrategy(S, i, age, 0);
        return;
      }
      f.known[i] = 1; f.revealYear[i] = S.year;
      S.log.add(i, S.year, D.EV.REVEAL, f.deathAge[i]);
      const hf = Psych.horizonFeatures(S, i, age);
      // choque: maior quando a data é pior do que o esperado e o neuroticismo é alto
      const shock = S.params.revelationShock * (8 + 30 * Math.max(0, hf.def) + 18 * hf.short) * (0.5 + f.N[i] / 100);
      const relief = 10 * Math.max(0, -hf.def) * (0.5 + (100 - f.N[i]) / 200);
      f.anxiety[i] = clamp(Math.round(f.anxiety[i] + shock - relief + rng.normal(0, 4)), 0, 100);
      Psych.chooseStrategy(S, i, age, 0);
      PT.Society.religiousResponseToRevelation(S, i, hf);
      Psych.maybeDisclose(S, i, age, true);
    },

    disclosureNorm(S, i) {
      const fr = S.pop.friends, f = S.pop.f;
      let c = 0, d = 0;
      for (let k = 0; k < 4; k++) { const j = fr[i * 4 + k]; if (j >= 0 && f.status[j] === 0 && f.known[j]) { c++; d += f.disclosed[j]; } }
      return c ? d / c : S.stats.disclosureRate;
    },

    maybeDisclose(S, i, age, first) {
      const f = S.pop.f, rng = S.rng;
      if (!f.known[i] || f.disclosed[i]) return;
      if (S.laws.registry) { Psych.setDisclosed(S, i); return; }
      const H = f.deathAge[i] - age;
      const e = (f.E[i] - 50) / 50, a = (f.A[i] - 50) / 50, pv = (f.privacy[i] - 50) / 50;
      const norm = Psych.disclosureNorm(S, i);
      const discrimRisk = S.laws.antiDiscrimination ? 0 : S.stats.employmentGapShort;
      let x = -1.6 + 0.9 * e + 0.4 * a - 1.0 * pv + 2.0 * (norm - 0.3)
        + 0.6 * sig((H - 50) / 6) - 3.0 * Math.max(0, discrimRisk) * sig((15 - H) / 4)
        + (H <= 2 ? 1.2 : 0) + (f.fame[i] > 50 ? 0.4 : 0);
      let p = sig(x);
      if (!first) p *= 0.12; // reavaliação anual: decisão já tomada tende a persistir
      if (rng.chance(p)) Psych.setDisclosed(S, i);
    },

    setDisclosed(S, i) {
      const f = S.pop.f;
      if (f.disclosed[i]) return;
      f.disclosed[i] = 1;
      S.log.add(i, S.year, D.EV.DISCLOSE, f.deathAge[i]);
      if (f.fame[i] >= 60) S.notableDisclosures.push(i);
    },

    /* Atualização anual de ansiedade, bem-estar, sentido, confiança. */
    yearlyUpdate(S, i, age) {
      const f = S.pop.f, rng = S.rng, p = S.params;
      const known = f.known[i];
      const H = known ? f.deathAge[i] - age : 0;
      const st = f.strategy[i];
      const spouse = f.spouse[i] >= 0 ? 1 : 0;
      const fc = Psych.friendCount(S, i);
      const unemp = f.job[i] === D.JOB.UNEMP ? 1 : 0;
      const net = f.wealth[i] - f.debt[i];
      const poor = f.income[i] < S.econ.povertyLine && net < S.econ.povertyLine ? 1 : 0;
      const relEff = -(f.religCoef[i] / 100) * (f.relig[i] / 100) * 16; // sinal individual
      let deathTerm;
      if (known) {
        // contagem regressiva conhecida
        deathTerm = p.horizonWeight * (26 * Math.exp(-H / 5) + 4);
      } else {
        // incerteza difusa sobre a morte (sem data): cresce com a idade
        deathTerm = 6 * (f.N[i] / 100) + 10 * sig((age - 62) / 7);
      }
      const stratTerm = st === 5 ? 16 : st === 10 ? -8 : st === 9 ? -4 : st === 1 ? -2 : st === 6 ? -2 : 0;
      const target = 0.8 * f.N[i] - 8 + deathTerm + stratTerm + relEff
        - 6 * spouse - 1.5 * fc + 9 * unemp + 6 * poor + 3 * (f.discrim[i] > 0 ? 1 : 0) - 0.06 * (f.meaning[i] - 50);
      f.anxiety[i] = clamp(Math.round(f.anxiety[i] + 0.3 * (target - f.anxiety[i]) + rng.normal(0, 3)), 0, 100);

      const kids = f.nChildren[i];
      let mt = 38 + 6 * Math.min(kids, 3) + (st === 9 ? 12 : 0) + (st === 6 ? 10 * (f.relig[i] / 100) : 0)
        + (f.job[i] === D.JOB.EMP || f.job[i] === D.JOB.ENT ? 5 : 0) + (f.movement[i] ? 6 : 0) + (st === 7 && f.job[i] === D.JOB.ENT ? 6 : 0)
        + 8 * (f.relig[i] / 100) * (f.religCoef[i] > 0 ? 1 : 0.3) + (st === 8 ? -4 : 0) + (st === 4 && kids ? 6 : 0);
      f.meaning[i] = clamp(Math.round(f.meaning[i] + 0.25 * (mt - f.meaning[i]) + rng.normal(0, 3)), 0, 100);

      const incZ = clamp(Math.log((f.income[i] + f.consumption[i] + 2000) / (S.econ.meanIncome + 2000)), -2, 2);
      const wt = 48 + 9 * spouse + 2.5 * fc + 7 * incZ + 0.18 * (f.meaning[i] - 50) - 0.38 * (f.anxiety[i] - 35)
        - 10 * unemp - 8 * poor + (st === 1 || st === 3 ? 4 : 0) + (kids ? 3 : 0);
      f.wellbeing[i] = clamp(Math.round(f.wellbeing[i] + 0.35 * (wt - f.wellbeing[i]) + rng.normal(0, 3)), 0, 100);

      const tt = 54 - 6 * Math.min(2, f.discrim[i]) - 8 * unemp - 5 * poor + S.econ.trustClimate + 0.1 * (f.wellbeing[i] - 50);
      f.trust[i] = clamp(Math.round(f.trust[i] + 0.2 * (tt - f.trust[i]) + rng.normal(0, 2)), 0, 100);
      if (f.discrim[i] > 0 && rng.chance(0.3)) f.discrim[i]--;

      // reavaliação da estratégia: a cada ~10 anos ou ao cruzar limiares do horizonte
      const yrs = S.year - f.strategyYear[i];
      if ((known && (H === 10 || H === 3)) || yrs >= 10 && rng.chance(0.25)) Psych.chooseStrategy(S, i, age, 0.6);
      if (known && !f.disclosed[i]) Psych.maybeDisclose(S, i, age, false);
    },
  };
  PT.Psych = Psych;
})(globalThis.PT = globalThis.PT || {});
