/* Indicadores anuais. Tudo é calculado a partir do estado dos indivíduos. */
(function (PT) {
  'use strict';
  const D = PT.D, J = D.JOB;
  const HG = [
    { key: 'g0', name: 'Morte antes dos 50', lo: 0, hi: 50 },
    { key: 'g1', name: '50 a 69 anos', lo: 50, hi: 70 },
    { key: 'g2', name: '70 a 89 anos', lo: 70, hi: 90 },
    { key: 'g3', name: '90 anos ou mais', lo: 90, hi: 200 },
  ];
  const hgOf = (da) => (da < 50 ? 0 : da < 70 ? 1 : da < 90 ? 2 : 3);

  function gini(arr, n) {
    if (n < 2) return 0;
    const a = arr.subarray(0, n).sort();
    let cum = 0, tot = 0;
    for (let k = 0; k < n; k++) { const v = a[k]; tot += v; cum += (k + 1) * v; }
    if (tot <= 0) return 0;
    return (2 * cum) / (n * tot) - (n + 1) / n;
  }
  function topShare(a, n, q) {
    let tot = 0, top = 0;
    const cut = Math.floor(n * (1 - q));
    for (let k = 0; k < n; k++) { tot += Math.max(0, a[k]); if (k >= cut) top += Math.max(0, a[k]); }
    return tot > 0 ? top / tot : 0;
  }
  function corr(x, y) {
    const n = x.length; if (n < 10) return NaN;
    let mx = 0, my = 0; for (let k = 0; k < n; k++) { mx += x[k]; my += y[k]; } mx /= n; my /= n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let k = 0; k < n; k++) { const dx = x[k] - mx, dy = y[k] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : NaN;
  }

  const Metrics = {
    HG, hgOf, gini, corr,

    compute(S) {
      const P = S.pop, f = P.f, Y = S.year, e = S.econ, st = S.stats, pol = S.politics;
      const n = P.nAlive;
      const wbuf = S.tmp.metricBuf1, ibuf = S.tmp.metricBuf2;
      const pyramid = new Array(42).fill(0);
      const daHist = new Array(24).fill(0), daHistAll = new Array(24).fill(0);
      const strat = new Array(D.NSTRAT).fill(0);
      const rel = new Array(S.religions.length).fill(0);
      const womenByAge = new Float64Array(50);
      const g = HG.map(() => ({ n: 0, lf: 0, emp: 0, hiEd: 0, married: 0, kids40: 0, n40: 0, wealth: 0, anx: 0, wb: 0, relig: 0, disc: 0, inv: 0, out: 0, ent: 0, meaning: 0 }));
      let adults = 0, ageSum = 0, known = 0, disclosed = 0, anx = 0, hiAnx = 0, wb = 0, mean = 0, trust = 0, relig = 0, religious = 0;
      let lf = 0, emp = 0, unemp = 0, ret = 0, out = 0, ent = 0, married = 0, hiEd = 0, a2564 = 0, nW = 0, sumInc = 0, sumWealth = 0;
      let daKnownSum = 0, poor = 0, debtSum = 0, insured = 0;
      let shortEmp = 0, shortLf = 0, othEmp = 0, othLf = 0;
      let parentsShort = 0, minorsWithShortParent = 0;
      const coupleX = [], coupleY = [];
      for (let k = 0; k < n; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        ageSum += age;
        const bin = Math.min(20, Math.floor(age / 5));
        pyramid[f.sex[i] * 21 + bin]++;
        daHistAll[Math.min(23, Math.floor(f.deathAge[i] / 5))]++;
        if (f.sex[i] === 0 && age >= 15 && age < 50) womenByAge[age]++;
        if (age < 18) {
          // filhos menores com pai/mãe que sabe que morrerá antes de eles completarem 18
          const m = f.mother[i], fa = f.father[i];
          let s = false;
          if (m >= 0 && f.status[m] === 0 && f.known[m] && f.birthYear[m] + f.deathAge[m] < f.birthYear[i] + 18) s = true;
          if (fa >= 0 && f.status[fa] === 0 && f.known[fa] && f.birthYear[fa] + f.deathAge[fa] < f.birthYear[i] + 18) s = true;
          if (s) minorsWithShortParent++;
          continue;
        }
        adults++;
        const net = f.wealth[i] - f.debt[i] + f.bizCap[i];
        wbuf[nW] = net; ibuf[nW] = Math.max(0, f.income[i]); nW++;
        sumInc += f.income[i]; sumWealth += net; debtSum += f.debt[i];
        if (f.income[i] < e.povertyLine && net < e.povertyLine) poor++;
        anx += f.anxiety[i]; if (f.anxiety[i] >= 70) hiAnx++;
        wb += f.wellbeing[i]; mean += f.meaning[i]; trust += f.trust[i]; relig += f.relig[i];
        if (S.religions[f.religion[i]].kind !== 'secular') religious++;
        rel[f.religion[i]]++;
        strat[f.strategy[i]]++;
        insured += f.insured[i];
        const jb = f.job[i];
        if (jb === J.EMP) { emp++; lf++; } else if (jb === J.UNEMP) { unemp++; lf++; } else if (jb === J.ENT) { ent++; emp++; lf++; } else if (jb === J.RET) ret++; else if (jb === J.OUT) out++;
        if (f.spouse[i] >= 0) {
          married++;
          const sp = f.spouse[i];
          if (sp > i && (S.params.control ? f.marriageYear[i] > 0 && Y - f.birthYear[sp] >= 18 : f.known[i] && f.known[sp] && f.marriageYear[i] >= Math.max(f.revealYear[i], f.revealYear[sp]))) {
            // resíduo: idade de morte menos o esperado para quem estava vivo na idade do casamento
            // (remove a correlação mecânica criada por casais de idades parecidas)
            const ai = f.marriageYear[i] - f.birthYear[i], aj = f.marriageYear[i] - f.birthYear[sp];
            coupleX.push(f.deathAge[i] - PT.LifeTable.expectedDeathAge(f.sex[i], ai));
            coupleY.push(f.deathAge[sp] - PT.LifeTable.expectedDeathAge(f.sex[sp], aj));
          }
        }
        if (f.known[i]) {
          known++; disclosed += f.disclosed[i]; daKnownSum += f.deathAge[i];
          daHist[Math.min(23, Math.floor(f.deathAge[i] / 5))]++;
        }
        if (age >= 25 && age < 65) {
          a2564++;
          if (f.edu[i] >= 2) hiEd++;
          const gi = hgOf(f.deathAge[i]);
          // agrupamento por destino: no controle, as pessoas NÃO conhecem a data (serve de placebo)
          const G = g[gi];
          G.n++; if (jb === J.EMP || jb === J.UNEMP || jb === J.ENT) G.lf++; if (jb === J.EMP || jb === J.ENT) G.emp++;
          if (jb === J.OUT) G.out++; if (jb === J.ENT) G.ent++;
          if (f.edu[i] >= 2) G.hiEd++; if (f.spouse[i] >= 0) G.married++;
          if (age >= 40) { G.n40++; G.kids40 += f.nChildren[i]; }
          G.wealth += net; G.anx += f.anxiety[i]; G.wb += f.wellbeing[i]; G.relig += f.relig[i]; G.disc += f.disclosed[i]; G.meaning += f.meaning[i];
          G.inv += S.tmp.investShare[i];
          if (age <= 60) {
            const isLf = jb === J.EMP || jb === J.UNEMP || jb === J.ENT;
            const isEmp = jb === J.EMP || jb === J.ENT;
            if (f.known[i] && f.disclosed[i] && f.deathAge[i] < 55) { if (isLf) { shortLf++; if (isEmp) shortEmp++; } }
            else if (isLf) { othLf++; if (isEmp) othEmp++; }
          }
        }
        if (f.known[i] && age < 60 && f.nChildren[i] > 0 && f.deathAge[i] - age < 18) parentsShort++;
      }
      // fecundidade total (soma das taxas específicas por idade)
      let tfr = 0;
      const birthsByAge = S.tmp.birthsByMotherAge;
      for (let a = 15; a < 50; a++) if (womenByAge[a] > 0) tfr += birthsByAge[a] / womenByAge[a];
      birthsByAge.fill(0);
      const wG = gini(wbuf, nW);
      const wTop = topShare(wbuf, nW, 0.1); // wbuf já ordenado por gini
      const iG = gini(ibuf, nW);
      const medInc = nW ? ibuf[Math.floor(nW / 2)] : 0;
      e.meanIncome = nW ? sumInc / nW : e.meanIncome;
      e.meanWealth = nW ? Math.max(1000, sumWealth / nW) : e.meanWealth;
      e.medianIncome = medInc; e.povertyLine = 0.4 * medInc;
      const shortRate = shortLf >= 30 ? shortEmp / shortLf : NaN;
      const othRate = othLf ? othEmp / othLf : NaN;
      st.employmentGapShort = isNaN(shortRate) ? 0 : othRate - shortRate;
      st.disclosureRate = known ? disclosed / known : 0;
      st.adults = adults; st.unemployedCount = unemp;
      st.unemployment = lf ? unemp / lf : 0;
      st.meanTrust = adults ? trust / adults : 50;
      st.highAnxiety = adults ? hiAnx / adults : 0;
      st.wealthGini = wG; st.tfr = tfr;
      st.higherEdShare = a2564 ? hiEd / a2564 : 0;
      st.discrimLostShare = unemp ? (st.discrimLostJobs || 0) / unemp : 0;
      const groups = g.map((G, k) => ({
        key: HG[k].key, name: HG[k].name, n: G.n,
        employment: G.lf ? G.emp / G.lf : NaN, participation: G.n ? G.lf / G.n : NaN, out: G.n ? G.out / G.n : NaN, ent: G.n ? G.ent / G.n : NaN,
        higherEd: G.n ? G.hiEd / G.n : NaN, married: G.n ? G.married / G.n : NaN, kids40: G.n40 ? G.kids40 / G.n40 : NaN,
        wealth: G.n ? G.wealth / G.n : NaN, anxiety: G.n ? G.anx / G.n : NaN, wellbeing: G.n ? G.wb / G.n : NaN,
        relig: G.n ? G.relig / G.n : NaN, disclosed: G.n ? G.disc / G.n : NaN, investShare: G.n ? G.inv / G.n : NaN, meaning: G.n ? G.meaning / G.n : NaN,
      }));
      const ud = st.uniBy;
      const h = {
        year: Y,
        population: n, adults, births: st.birthsYear, deaths: st.deathsYear, immigrants: st.immigrants || 0, emigrants: st.emigrants || 0,
        birthRate: n ? 1000 * st.birthsYear / n : 0, deathRate: n ? 1000 * st.deathsYear / n : 0, tfr,
        meanAge: n ? ageSum / n : 0,
        meanAgeAtDeath: st.deathsYear ? st.deathAgeSum / st.deathsYear : NaN,
        meanDestinyKnown: known ? daKnownSum / known : NaN,
        cohortDestiny: st.birthsYear ? st.newbornDeathAgeSum / st.birthsYear : NaN,
        marriages: st.marriagesYear, divorces: st.divorcesYear,
        marriageRate: adults ? 1000 * st.marriagesYear / adults : 0, divorceRate: adults ? 1000 * st.divorcesYear / adults : 0,
        marriedShare: adults ? married / adults : 0,
        coupleDestinyCorr: corr(coupleX, coupleY), couplesKnown: coupleX.length,
        newCoupleGap: st.newCoupleDeathAgeGap,
        orphans: st.orphansYear, parentsShort, minorsWithShortParent, birthsToShortParents: st.birthsToShortParents,
        gdp: e.gdp, gdpPc: n ? e.gdp / n : 0, growth: e.growth, meanWage: e.meanWage,
        unemployment: st.unemployment, participation: adults ? lf / adults : 0, retiredShare: adults ? ret / adults : 0, outShare: adults ? out / adults : 0,
        entrepreneurs: ent, entPer1000: adults ? 1000 * ent / adults : 0,
        wealthGini: wG, incomeGini: iG, top10: wTop, poverty: adults ? poor / adults : 0,
        savingRate: e.savingRate, r: e.r, K_Y: e.gdp ? e.K / e.gdp : 0,
        householdDebtGdp: e.gdp ? debtSum / e.gdp : 0, creditPremium: e.creditPremium, bankLoss: e.bankLossEMA,
        creditDeniedShare: e.creditRequests ? e.creditDenied / e.creditRequests : 0,
        insured: insured, insuranceLoss: e.ins.lossRatio, insuranceActive: e.ins.active ? 1 : 0, insurancePremium: e.ins.premium,
        annuityLoading: e.ann.extra, annuitants: e.ann.annuitants, annuityActive: e.ann.active ? 1 : 0,
        pensionBalanceGdp: e.gdp ? (e.pensionContrib - e.pensionBenefits) / e.gdp : 0, pensionAge: e.pensionAge, pensionRate: e.pensionRate,
        contribLostGdp: e.gdp ? (e.lastContribLost || 0) / e.gdp : 0,
        taxRate: e.taxIncome, govDebtGdp: e.gdp ? e.govDebt / e.gdp : 0, inheritanceTax: e.inheritanceTax,
        inheritFlowGdp: e.gdp ? (e.lastInheritFlow || 0) / e.gdp : 0,
        higherEd: st.higherEdShare, uniEntry: st.eduDecisions ? st.uniEntrants / st.eduDecisions : NaN,
        uniEntryShort: ud.dn[0] >= 30 ? ud.en[0] / ud.dn[0] : NaN, uniEntryLong: ud.dn[1] >= 30 ? ud.en[1] / ud.dn[1] : NaN, uniN: [ud.en[0], ud.dn[0], ud.en[1], ud.dn[1]],
        anxiety: adults ? anx / adults : 0, highAnxiety: st.highAnxiety, wellbeing: adults ? wb / adults : 0, meaning: adults ? mean / adults : 0,
        trust: st.meanTrust, religiosity: adults ? relig / adults : 0, religiousShare: adults ? religious / adults : 0,
        religionShares: rel.map((c) => (adults ? c / adults : 0)),
        strategies: strat.map((c) => (adults ? c / adults : 0)),
        disclosure: st.disclosureRate, knownShare: adults ? known / adults : 0,
        employmentGapShort: st.employmentGapShort, discrimLost: st.discrimLostJobs || 0,
        voluntaryExits: st.voluntaryExits || 0, retirements: st.retirements || 0,
        movements: { short: pol.movements[1].members, long: pol.movements[2].members, privacy: pol.movements[4].members },
        seekers: st.spiritualSeekers || 0,
        pyramid, daHist, daHistAll, groups,
        laws: Object.assign({}, S.laws),
      };
      return h;
    },

    /* Comparação de gerações (coortes por década de nascimento) — calculada sob demanda. */
    cohorts(S) {
      const P = S.pop, f = P.f, Y = S.year;
      const map = new Map();
      for (let i = 0; i < P.n; i++) {
        const by = f.birthYear[i];
        if (f.immigrant[i]) continue;
        const dec = Math.floor(by / 10) * 10;
        let c = map.get(dec);
        if (!c) { c = { decade: dec, n: 0, alive: 0, destiny: 0, adults: 0, known: 0, hiEd: 0, everMarried: 0, divorced: 0, kids: 0, kidsN: 0, strat: new Array(D.NSTRAT).fill(0), disclosed: 0, relig: 0, anx: 0, wb: 0, wealth40: 0, w40n: 0, religious: 0 }; map.set(dec, c); }
        c.n++; c.destiny += f.deathAge[i];
        if (f.status[i] === 0) c.alive++;
        const lastAge = (f.status[i] === 0 ? Y : f.endYear[i]) - by;
        if (lastAge < 25) continue;
        c.adults++;
        if (f.known[i]) c.known++;
        if (f.edu[i] >= 2) c.hiEd++;
        if (f.marriages[i] > 0) c.everMarried++;
        if (f.divorces[i] > 0) c.divorced++;
        if (lastAge >= 45) { c.kids += f.nChildren[i]; c.kidsN++; }
        c.strat[f.strategy[i]]++;
        c.disclosed += f.disclosed[i];
        c.relig += f.relig[i]; c.anx += f.anxiety[i]; c.wb += f.wellbeing[i];
        if (S.religions[f.religion[i]].kind !== 'secular') c.religious++;
        if (f.status[i] === 0 && lastAge >= 35 && lastAge <= 50) { c.wealth40 += f.wealth[i] - f.debt[i]; c.w40n++; }
      }
      return Array.from(map.values()).sort((a, b) => a.decade - b.decade).filter((c) => c.n >= 200).map((c) => ({
        decade: c.decade, n: c.n, alive: c.alive, meanDestiny: c.destiny / c.n, adults: c.adults,
        knownShare: c.adults ? c.known / c.adults : NaN,
        higherEd: c.adults ? c.hiEd / c.adults : NaN, everMarried: c.adults ? c.everMarried / c.adults : NaN, divorced: c.adults ? c.divorced / c.adults : NaN,
        kids: c.kidsN ? c.kids / c.kidsN : NaN, disclosed: c.known ? c.disclosed / c.known : NaN,
        relig: c.adults ? c.relig / c.adults : NaN, religious: c.adults ? c.religious / c.adults : NaN, anxiety: c.adults ? c.anx / c.adults : NaN, wellbeing: c.adults ? c.wb / c.adults : NaN,
        wealth40: c.w40n >= 30 ? c.wealth40 / c.w40n : NaN,
        strategies: c.strat.map((v) => (c.adults ? v / c.adults : 0)),
        bornAfterStart: c.decade >= 0,
      }));
    },
  };
  PT.Metrics = Metrics;
})(globalThis.PT = globalThis.PT || {});
