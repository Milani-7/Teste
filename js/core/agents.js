/* Criação de indivíduos: traços de personalidade, valores, crenças, nomes.
   Traços podem ser parcialmente herdados (pais) e parcialmente aleatórios. */
(function (PT) {
  'use strict';
  const D = PT.D, clamp = PT.clamp;

  function t8(rng, mu, sd) { return clamp(Math.round(rng.normal(mu, sd)), 0, 100); }
  function inh(rng, pa, pb, h, mu, sd) {
    // h = fração herdada da média dos pais
    if (pa < 0) return t8(rng, mu, sd);
    const par = pb >= 0 ? (pa + pb) / 2 : pa;
    return clamp(Math.round(h * par + (1 - h) * rng.normal(mu, sd)), 0, 100);
  }

  const Agents = {
    /* Inicializa os campos de uma pessoa recém-criada.
       opts: { sex, birthYear, deathAge, mother, father, culture } */
    init(S, i, opts) {
      const P = S.pop, f = P.f, rng = S.rng;
      const m = opts.mother != null ? opts.mother : -1, fa = opts.father != null ? opts.father : -1;
      const sex = opts.sex != null ? opts.sex : rng.int(2);
      f.status[i] = 0; f.sex[i] = sex; f.orient[i] = rng.chance(0.045) ? 1 : 0;
      f.birthYear[i] = opts.birthYear;
      f.deathAge[i] = opts.deathAge != null ? opts.deathAge : PT.LifeTable.sample(rng, sex);
      f.mother[i] = m; f.father[i] = fa;
      // nomes
      f.first[i] = sex ? rng.int(D.maleNames.length) : rng.int(D.femaleNames.length);
      if (m >= 0) { f.sur1[i] = f.sur2[m]; f.sur2[i] = fa >= 0 ? f.sur2[fa] : f.sur1[m]; }
      else { f.sur1[i] = rng.int(D.surnames.length); f.sur2[i] = rng.int(D.surnames.length); }
      // personalidade (Big Five), herdabilidade ~0,4
      const g = (k, h, mu = 50, sd = 17) => inh(rng, m >= 0 ? f[k][m] : -1, fa >= 0 ? f[k][fa] : -1, h, mu, sd);
      f.O[i] = g('O', 0.4); f.C[i] = g('C', 0.4); f.E[i] = g('E', 0.4); f.A[i] = g('A', 0.4); f.N[i] = g('N', 0.4);
      const piq = m >= 0 ? (fa >= 0 ? (f.iq[m] + f.iq[fa]) / 2 : f.iq[m]) : -1;
      f.iq[i] = clamp(Math.round(piq >= 0 ? 100 + 0.45 * (piq - 100) + rng.normal(0, 13) : rng.normal(100, 15)), 55, 160);
      // valores: transmissão cultural parcial (pais) + deriva social (média cultural atual)
      const cu = opts.culture || S.culture;
      f.vFamily[i] = g('vFamily', 0.45, cu.vFamily, 18);
      f.vCareer[i] = g('vCareer', 0.4, cu.vCareer, 18);
      f.vPleasure[i] = g('vPleasure', 0.4, cu.vPleasure, 18);
      f.vLegacy[i] = g('vLegacy', 0.4, cu.vLegacy, 18);
      f.vAltruism[i] = g('vAltruism', 0.4, cu.vAltruism, 18);
      f.privacy[i] = t8(rng, 50, 20);
      f.horizonCare[i] = t8(rng, 45, 25);
      f.seeKidsAdult[i] = t8(rng, 50, 25);
      f.wantKids[i] = clamp(Math.round(rng.normal(0.6 + f.vFamily[i] / 33, 1.0)), 0, 6);
      f.auth[i] = g('auth', 0.3, 45, 18);
      // ideologia (-100..100)
      const pid = m >= 0 ? f.ideo[m] : 0;
      f.ideo[i] = clamp(Math.round((m >= 0 ? 0.35 * pid : 0) + rng.normal(0, 40)), -100, 100);
      // religião: herdada dos pais na maioria dos casos
      if (m >= 0) {
        const src = (fa >= 0 && rng.chance(0.35)) ? fa : m;
        f.religion[i] = rng.chance(0.85) ? f.religion[src] : Agents.randomReligion(S);
        f.relig[i] = clamp(Math.round(0.5 * f.relig[src] + rng.normal(25, 18)), 0, 100);
      } else {
        f.religion[i] = Agents.randomReligion(S);
        f.relig[i] = t8(rng, 55, 22);
      }
      if (f.religion[i] === D.REL_ATHEIST) f.relig[i] = Math.min(f.relig[i], 8);
      if (f.religion[i] === D.REL_NONE) f.relig[i] = Math.min(f.relig[i], 35);
      // efeito individual da religiosidade sobre a ansiedade: sinal NÃO pressuposto (média = parâmetro, padrão 0)
      f.religCoef[i] = clamp(Math.round(rng.normal(S.params.religAnxietyMean * 100, 45)), -100, 100);
      f.fear[i] = rng.int(D.fears.length); f.goal[i] = rng.int(D.goals.length);
      f.interest1[i] = rng.int(D.interests.length); f.interest2[i] = rng.int(D.interests.length);
      f.anxiety[i] = clamp(Math.round(15 + 0.4 * f.N[i] + rng.normal(0, 6)), 0, 100);
      f.wellbeing[i] = t8(rng, 60, 10); f.meaning[i] = t8(rng, 50, 12); f.trust[i] = t8(rng, 52, 14);
      f.strategy[i] = 0; f.known[i] = 0; f.disclosed[i] = 0; f.job[i] = 0; f.prof[i] = 0; f.edu[i] = 0;
      f.party[i] = 255; f.movement[i] = 0; f.fame[i] = 0; f.discrim[i] = 0;
      f.income[i] = 0; f.wealth[i] = 0; f.debt[i] = 0; f.consumption[i] = 0; f.annuity[i] = 0; f.insured[i] = 0; f.bizCap[i] = 0;
      f.contribYears[i] = 0; f.contribPaid[i] = 0; f.exper[i] = 0; f.prod[i] = 0; f.studyLeft[i] = 0;
      f.nChildren[i] = 0; f.marriages[i] = 0; f.divorces[i] = 0; f.immigrant[i] = 0;
    },
    randomReligion(S) {
      const w = S.religions.map((r) => r.share0 || 0);
      return S.rng.weighted(w);
    },
    name(S, i) {
      const f = S.pop.f;
      const fn = f.sex[i] ? D.maleNames[f.first[i]] : D.femaleNames[f.first[i]];
      return fn + ' ' + D.surnames[f.sur1[i]] + (f.sur1[i] !== f.sur2[i] ? ' ' + D.surnames[f.sur2[i]] : '');
    },
    firstName(S, i) { const f = S.pop.f; return f.sex[i] ? D.maleNames[f.first[i]] : D.femaleNames[f.first[i]]; },
    age(S, i) { const f = S.pop.f; return (f.status[i] === 0 ? S.year : f.endYear[i]) - f.birthYear[i]; },
    /* Horizonte percebido (anos restantes).
       Quem conhece a data usa o valor exato; quem não conhece usa a esperança condicional
       ajustada por otimismo e por cautela (incerteza). */
    horizon(S, i, age) {
      const f = S.pop.f;
      if (f.known[i]) return Math.max(0, f.deathAge[i] - age);
      const opt = 1 + (50 - f.N[i]) / 500;
      return Math.max(1, PT.LifeTable.expectedDeathAge(f.sex[i], age) * opt - age);
    },
    assignProfession(S, i) {
      const f = S.pop.f;
      const w = D.profWeightsByEdu[f.edu[i]];
      let p = S.rng.weighted(w);
      if (p === D.PROF_ENTREPRENEUR) p = 3;
      f.prof[i] = p;
    },
    productivity(S, i) {
      const f = S.pop.f;
      const base = D.professions[f.prof[i]].prod || 0.8;
      const st = f.strategy[i];
      const effort = st === 7 ? 1.12 : st === 5 ? 0.9 : st === 8 ? 0.92 : st === 1 ? 0.96 : 1;
      return base * (1 + 0.01 * (f.iq[i] - 100)) * (0.7 + 0.3 * Math.min(f.exper[i], 25) / 25) * (1 + (f.C[i] - 50) / 400) * effort;
    },
  };
  PT.Agents = Agents;
})(globalThis.PT = globalThis.PT || {});
