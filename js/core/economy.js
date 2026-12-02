/* Economia: educação, trabalho, produção, renda, consumo/poupança, crédito,
   previdência, seguros de vida, anuidades, heranças e governo.
   Produção agregada Cobb-Douglas (Y = A·K^α·L^(1−α)); salários e juros saem
   da produtividade marginal; o capital é a riqueza investida das próprias pessoas. */
(function (PT) {
  'use strict';
  const D = PT.D, clamp = PT.clamp, sig = PT.sigmoid, Ag = PT.Agents, J = D.JOB;

  function annuityFactor(H, r) {
    H = Math.max(1, H);
    if (r < 0.002) return H;
    return (1 - Math.pow(1 + r, -H)) / r;
  }

  const Econ = {
    annuityFactor,

    createState() {
      return {
        A: 1, alpha: 0.33, delta: 0.05, K: 0, Y: 0, L: 0, w: 30000, r: 0.05, gdp: 0, gdpPrev: 0, growth: 0,
        u: 0.07, uNat: 0.06, s0: NaN, savingRate: 0, sHist: [],
        taxIncome: 0.18, pensionRate: 0.10, pensionAge: 65, replacement: 0.6, inheritanceTax: 0.08,
        govDebt: 0, govBalance: 0, govRevenue: 0, govSpending: 0, pensionBalance: 0, pensionContrib: 0, pensionBenefits: 0,
        creditPremium: 0.015, baseRate: 0.04, bankLossEMA: 0.005, bankLosses: 0, loans: 0, lossRate: 0, creditDenied: 0, creditRequests: 0,
        ins: { active: true, premium: 0, payout: 0, policies: 0, claims: 0, premiums: 0, lossRatio: 0, lossHist: [], collapsed: -1, transformed: -1 },
        ann: { active: true, extra: 0, payments: 0, expected: 0, lossRatio: 1, annuitants: 0, buyers: 0, collapsed: -1 },
        meanWage: 30000, meanIncome: 25000, meanWealth: 60000, medianIncome: 20000, povertyLine: 8000,
        trustClimate: 0, businesses: 0, tfp: 0.012, inheritFlow: 0, inheritTaxRev: 0, socialAssist: 0,
        contribLost: 0, discrimLostJobs: 0, voluntaryExits: 0, consumption: 0, disposable: 0,
        policyCost: 0, capitalizationYear: -1, kHist: [],
      };
    },

    /* Escolaridade decidida aos 18 anos, depois da revelação (no tratamento). */
    educationChoice(S, i, age) {
      const f = S.pop.f, rng = S.rng, e = S.econ, hw = S.params.horizonWeight;
      const m = f.mother[i];
      const pEdu = m >= 0 ? f.edu[m] : 1;
      const famW = m >= 0 ? Math.max(0, f.wealth[m]) + (f.father[i] >= 0 ? Math.max(0, f.wealth[f.father[i]]) : 0) : e.meanWealth;
      const wz = clamp(Math.log((famW + 5000) / (e.meanWealth + 5000)), -2, 2);
      f.edu[i] = rng.chance(sig(1.0 + 0.04 * (f.iq[i] - 100) + 0.5 * (pEdu - 1) + 0.3 * wz)) ? 1 : 0;
      const grp = f.deathAge[i] < 50 ? 0 : f.deathAge[i] >= 80 ? 1 : -1;
      if (grp >= 0) S.stats.uniBy.dn[grp]++;
      S.stats.eduDecisions++;
      if (f.edu[i] < 1) return;
      const H = Ag.horizon(S, i, age);
      const workYears = Math.min(H, Econ.retireAgeFor(S, i) - 18) - 4;
      const st = f.strategy[i];
      const x = -1.25 + 0.07 * (f.iq[i] - 100) + 0.5 * (pEdu - 1) + 0.35 * wz + 0.4 * (f.vCareer[i] - 50) / 50 + 0.3 * (f.O[i] - 50) / 50
        + hw * 1.5 * (clamp(workYears / 40, 0, 1) - 0.9)
        + (st === 7 ? 0.5 : st === 8 ? -0.6 : st === 1 ? -0.3 : st === 3 ? -0.4 : 0);
      if (rng.chance(sig(x))) {
        f.studyLeft[i] = 4; f.job[i] = J.NONE;
        S.log.add(i, S.year, D.EV.UNI, 0);
        S.stats.uniEntrants++;
        if (grp >= 0) S.stats.uniBy.en[grp]++;
      }
    },

    retireAgeFor(S, i) {
      const f = S.pop.f, e = S.econ;
      if (S.laws.horizonPension && f.known[i]) return clamp(f.deathAge[i] - 15, 55, e.pensionAge + 8);
      return e.pensionAge;
    },

    planningHorizon(S, i, age) {
      const f = S.pop.f;
      if (f.known[i]) return Math.max(1, f.deathAge[i] - age);
      // sem data: planeja para além da esperança (cautela diante da incerteza sobre a longevidade)
      return Math.max(3, PT.LifeTable.expectedDeathAge(f.sex[i], age) - age + 5 + f.N[i] / 20);
    },

    /* Transições de educação e mercado de trabalho. */
    labor(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ, st = S.stats;
      const unemployed = [];
      let lf = 0, emp = 0;
      st.voluntaryExits = 0; st.retirements = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 18) continue;
        // estudantes
        if (f.studyLeft[i] > 0) {
          f.studyLeft[i]--;
          if (f.studyLeft[i] === 0) {
            f.edu[i] = Math.min(3, Math.max(2, f.edu[i] + 1));
            S.log.add(i, Y, D.EV.GRAD, f.edu[i]);
            if (f.edu[i] === 2) {
              const H = Ag.horizon(S, i, age);
              const x = -2.2 + 0.08 * (f.iq[i] - 100) + S.params.horizonWeight * 1.0 * (clamp((H - 6) / 40, 0, 1) - 0.9) + (f.strategy[i] === 7 ? 0.6 : 0);
              if (rng.chance(sig(x))) { f.studyLeft[i] = 2; continue; }
            }
            Ag.assignProfession(S, i);
            f.job[i] = J.UNEMP;
          } else continue;
        }
        if (f.job[i] === J.NONE) { if (f.prof[i] === 0) Ag.assignProfession(S, i); f.job[i] = J.UNEMP; }
        const j = f.job[i];
        if (j === J.RET) continue;
        const Hc = Econ.planningHorizon(S, i, age);
        const net = f.wealth[i] - f.debt[i];
        const s = f.strategy[i];
        if (j === J.OUT) {
          if (net < 0.4 * e.meanWage && age < Econ.retireAgeFor(S, i)) f.job[i] = J.UNEMP;
          else if (age >= Econ.retireAgeFor(S, i)) f.job[i] = J.RET;
          else continue;
        }
        // aposentadoria
        if (age >= Econ.retireAgeFor(S, i)) {
          let p = s === 7 ? 0.3 : s === 8 ? 0.8 : s === 1 ? 0.7 : 0.55;
          if (age >= 75) p = 0.9;
          if (rng.chance(p)) {
            if (f.job[i] === J.ENT) Econ.closeBusiness(S, i, false);
            f.job[i] = J.RET; S.log.add(i, Y, D.EV.RETIRE, age); st.retirements++;
            Econ.atRetirement(S, i, age);
            continue;
          }
        } else if (f.job[i] !== J.ENT) {
          // saída voluntária: recursos suficientes para o horizonte planejado
          const need = Math.max(f.consumption[i], 0.35 * e.meanWage) * Hc * (s === 3 ? 0.6 : 0.9);
          const young = age < 45;
          const want = s === 1 || s === 8 || s === 3 ? 0.25 : s === 7 ? 0.01 : 0.06;
          if ((!young || want > 0.1) && net + f.annuity[i] * Hc > need && rng.chance(want * (young ? 0.5 : 1))) {
            f.job[i] = J.OUT; S.log.add(i, Y, D.EV.QUIT, 0); st.voluntaryExits++;
            continue;
          }
        }
        if (f.job[i] === J.ENT) { lf++; emp++; continue; }
        lf++;
        if (f.job[i] === J.EMP) {
          // separações (2/3 aleatórias; viés contra horizonte curto conhecido, se não proibido)
          let sep = 0.045 * (f.edu[i] >= 2 ? 0.7 : 1.1);
          if (Econ.employerKnows(S, i) && !S.laws.antiDiscrimination) {
            const H = f.deathAge[i] - age;
            sep *= 1 + S.params.discrimination * 0.6 * sig((10 - H) / 3);
          }
          if (rng.chance(sep * e.sepMult)) { f.job[i] = J.UNEMP; S.log.add(i, Y, D.EV.JOBLOSS, 0); unemployed.push(i); }
          else { emp++; f.exper[i] = Math.min(255, f.exper[i] + 1); }
        } else unemployed.push(i);
      }
      // contratações para atingir o desemprego-alvo
      const targetEmp = Math.round(lf * (1 - e.u));
      let V = Math.max(0, targetEmp - emp);
      const scored = [];
      for (const i of unemployed) {
        const age = Y - f.birthYear[i];
        const prod = Ag.productivity(S, i);
        const noise = Math.exp(rng.normal(0, 0.35));
        let disc = 1;
        if (age > 60) disc *= 0.8;
        let horizonDisc = 1;
        if (Econ.employerKnows(S, i) && !S.laws.antiDiscrimination) {
          const H = f.deathAge[i] - age;
          horizonDisc = 1 - S.params.discrimination * 0.35 * sig((12 - H) / 3);
        }
        scored.push({ i, s: prod * noise * disc * horizonDisc, s0: prod * noise * disc, hd: horizonDisc });
      }
      scored.sort((a, b) => b.s - a.s);
      const cutoff = V > 0 && V <= scored.length ? scored[V - 1].s : (V > scored.length ? -1 : Infinity);
      let lost = 0;
      for (let q = 0; q < scored.length; q++) {
        const o = scored[q];
        if (q < V) { f.job[o.i] = J.EMP; S.log.add(o.i, Y, D.EV.HIRED, 0); emp++; }
        else if (o.hd < 1) {
          f.discrim[o.i] = Math.min(5, f.discrim[o.i] + 1);
          if (o.s0 >= cutoff) lost++; // seria contratado sem o desconto pelo horizonte
        }
      }
      st.discrimLostJobs = lost;
      st.laborForce = lf; st.employed = emp;
    },

    employerKnows(S, i) { const f = S.pop.f; return f.known[i] && (f.disclosed[i] || S.laws.registry); },

    atRetirement(S, i, age) {
      const f = S.pop.f, e = S.econ, rng = S.rng;
      // previdência capitalizada: converte o fundo individual em renda vitalícia
      if (S.laws.capitalization && f.contribPaid[i] > 0) {
        const H = Econ.planningHorizon(S, i, age);
        f.annuity[i] += f.contribPaid[i] / annuityFactor(H, Math.max(0.01, e.r));
        f.contribPaid[i] = 0;
      }
      // compra voluntária de anuidade (mercado privado)
      const net = f.wealth[i] - f.debt[i];
      if (!e.ann.active || net < 2 * e.meanWage) return;
      const assumedRemaining = PT.LifeTable.expectedDeathAge(f.sex[i], age) - age + e.ann.extra;
      let p;
      if (f.known[i] && f.strategy[i] !== 10) {
        const H = f.deathAge[i] - age;
        p = H > assumedRemaining * 1.1 ? 0.55 : H > assumedRemaining * 0.9 ? 0.1 : 0.01;
      } else p = 0.12 + 0.1 * f.N[i] / 100;
      if (!rng.chance(p)) return;
      const spend = net * 0.5;
      const price = annuityFactor(assumedRemaining, Math.max(0.01, e.r)) * 1.05;
      f.annuity[i] += spend / price;
      f.wealth[i] -= spend;
      e.ann.buyers++;
      S.log.add(i, S.year, D.EV.ANNUITY, Math.round(spend));
    },

    entrepreneurship(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ, hw = S.params.horizonWeight;
      let nb = 0, opened = 0, failed = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const jb = f.job[i];
        const age = Y - f.birthYear[i];
        if (jb === J.ENT) {
          nb++;
          continue;
        }
        if ((jb !== J.EMP && jb !== J.UNEMP) || age < 22 || age > 65) continue;
        const net = f.wealth[i] - f.debt[i];
        if (net < 0.5 * e.meanWage) continue;
        const s = f.strategy[i];
        const H = Ag.horizon(S, i, age);
        let p = 0.006 * (0.5 + f.vCareer[i] / 100) * (0.6 + f.O[i] / 120) * (0.7 + f.E[i] / 160)
          * (s === 7 ? 2.5 : s === 1 ? 1.3 : s === 8 ? 0.5 : s === 5 ? 0.5 : 1);
        p *= 1 - hw * 0.8 * sig((6 - H) / 1.5); // negócio precisa de tempo para dar retorno
        if (!rng.chance(p)) continue;
        f.job[i] = J.ENT; f.bizCap[i] = 0.35 * net; f.wealth[i] -= f.bizCap[i];
        S.log.add(i, Y, D.EV.BUSINESS, Math.round(f.bizCap[i]));
        opened++; nb++;
      }
      e.businesses = nb; S.stats.bizOpened = opened;
    },

    closeBusiness(S, i, bankrupt) {
      const f = S.pop.f;
      if (bankrupt) { f.bizCap[i] *= 0.2; S.log.add(i, S.year, D.EV.BANKRUPT, 0); S.stats.bizFailed++; }
      f.wealth[i] += f.bizCap[i]; f.bizCap[i] = 0;
      f.job[i] = J.UNEMP;
    },

    /* Produção, renda, impostos, previdência, consumo, crédito. */
    production(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ;
      let L = 0, K = 0;
      const inv = S.tmp.invest;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 18) { inv[i] = 0; S.tmp.investShare[i] = 0; continue; }
        const jb = f.job[i];
        if (jb === J.EMP || jb === J.ENT) { f.prod[i] = Ag.productivity(S, i); L += jb === J.EMP ? f.prod[i] : 0.8 * f.prod[i]; }
        else f.prod[i] = 0;
        const H = Econ.planningHorizon(S, i, age);
        const s = f.strategy[i];
        const share = clamp(0.68 + 0.4 * (Math.min(H, 45) / 45 - 0.5) + (s === 4 ? 0.08 : 0) - (s === 3 ? 0.15 : 0) + (f.O[i] - 50) / 500, 0.25, 0.95);
        inv[i] = Math.max(0, f.wealth[i]) * share; S.tmp.investShare[i] = share;
        K += inv[i] + f.bizCap[i];
      }
      K = Math.max(K, 1);
      L = Math.max(L, 1);
      if (!e.calibrated) {
        // calibra A no ano 0 para salário médio por unidade de produtividade = 30.000
        e.A = 30000 * L / ((1 - e.alpha) * Math.pow(K, e.alpha) * Math.pow(L, 1 - e.alpha));
        e.calibrated = true;
      }
      const out = e.A * Math.pow(K, e.alpha) * Math.pow(L, 1 - e.alpha);
      e.K = K; e.L = L; e.Y = out;
      e.w = (1 - e.alpha) * out / L;
      e.r = clamp(e.alpha * out / K - e.delta, 0.005, 0.15);
      e.kPerWorker = K / L;
    },

    incomes(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ, st = S.stats, laws = S.laws;
      const inv = S.tmp.invest;
      let sumWage = 0, nWage = 0, contrib = 0, benefits = 0, taxRev = 0, assist = 0, cons = 0, disp = 0, policy = 0, bizProfit = 0;
      let loansNew = 0, denied = 0, requests = 0, bankLoss = 0, debtTotal = 0;
      const kidsCostUnit = 0.1 * e.meanWage;
      const floor = 0.25 * e.meanWage;
      const rateBase = e.baseRate + e.creditPremium;
      let failed = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 18) { f.income[i] = 0; continue; }
        const jb = f.job[i];
        let labor = 0, cap = inv[i] * e.r * clamp(1 + 0.12 * Math.log((inv[i] + 1000) / (e.meanWealth + 1000)), 0.6, 1.6), biz = 0, pension = 0, transfer = 0;
        if (jb === J.EMP) { labor = e.w * f.prod[i]; sumWage += labor; nWage++; }
        else if (jb === J.ENT) {
          const ret = rng.normal(0.16 + 0.04 * (f.iq[i] - 100) / 15 + (f.strategy[i] === 7 ? 0.04 : 0), 0.3);
          biz = f.bizCap[i] * ret + 0.6 * e.w * f.prod[i];
          bizProfit += biz;
          f.bizCap[i] *= 1 + clamp(ret * 0.3, -0.5, 0.3);
          if ((ret < -0.25 && rng.chance(0.35)) || f.bizCap[i] < 0.05 * e.meanWage) { Econ.closeBusiness(S, i, true); failed++; }
          else if (f.bizCap[i] > 20 * e.meanWage && f.fame[i] < 70) f.fame[i] = Math.min(100, f.fame[i] + 3);
        } else if (jb === J.UNEMP) transfer += 0.35 * e.meanWage;
        else if (jb === J.RET) {
          const preShare = laws.capitalization ? clamp((e.capitalizationYear - (f.birthYear[i] + 18)) / 47, 0, 1) : 1;
          pension = Math.max(0.3 * e.meanWage, e.replacement * e.meanWage * Math.min(1, f.contribYears[i] / 30)) * preShare;
          benefits += pension;
        }
        // contribuição previdenciária
        let c = 0;
        if (labor + biz > 0) {
          const exempt = laws.exemptShort && f.known[i] && f.deathAge[i] < e.pensionAge;
          if (!exempt) {
            c = e.pensionRate * (labor + Math.max(0, biz));
            f.contribYears[i] = Math.min(255, f.contribYears[i] + 1);
            if (laws.capitalization) { f.contribPaid[i] = f.contribPaid[i] * (1 + e.r) + c; }
            else { f.contribPaid[i] += c; contrib += c; }
          }
        }
        // políticas focalizadas
        if (laws.shortLifeFund && f.known[i] && f.deathAge[i] < 45) {
          if (f.disclosed[i] || rng.chance(0.5)) { transfer += 0.4 * e.meanWage; if (!f.disclosed[i]) PT.Psych.setDisclosed(S, i); policy += 0.4 * e.meanWage; }
        }
        if (laws.natalSubsidy && f.nChildren[i] > 0 && f.sex[i] === 0 && age < 60) { const sub = 0.05 * e.meanWage * Math.min(3, f.nChildren[i]); transfer += sub; policy += sub; }
        const gross = labor + cap + biz + pension + f.annuity[i];
        const tax = e.taxIncome * Math.max(0, labor + cap + biz) + 0.5 * e.taxIncome * pension;
        taxRev += tax;
        let d = gross - tax - c + transfer;
        f.income[i] = gross + transfer;
        // ---- consumo e poupança ----
        const Hc = Econ.planningHorizon(S, i, age);
        const s = f.strategy[i];
        const minorKids = Econ.minorKids(S, i);
        const kidsC = kidsCostUnit * minorKids * 0.5;
        const b = clamp(0.2 + 0.25 * Math.max(0, Math.log((Math.max(0, f.wealth[i]) + 1000) / (e.meanWealth + 1000))) + 0.5 * (f.vLegacy[i] - 50) / 50 + (f.nChildren[i] ? 0.15 : 0) + (s === 4 ? 0.35 : 0) - (s === 3 ? 0.5 : 0) - (s === 1 ? 0.1 : 0), 0, 0.9);
        const net = f.wealth[i] - f.debt[i];
        const draw = 0.5 * (1 - b) / annuityFactor(Hc, Math.max(0.01, e.r));
        const incRel = clamp(Math.log((Math.max(0, d) + 3000) / (e.meanIncome + 3000)), -1.5, 2.5);
        const mpc = 0.7 - 0.1 * incRel + (s === 1 ? 0.1 : s === 3 ? 0.15 : s === 4 ? -0.1 : s === 7 ? -0.07 : 0) + (f.studyLeft[i] > 0 ? 0.2 : 0);
        let want = Math.max(floor, mpc * Math.max(0, d) + draw * Math.max(0, net) + kidsC);
        // juros e amortização da dívida
        let repay = 0;
        if (f.debt[i] > 0) {
          f.debt[i] *= 1 + rateBase;
          repay = Math.min(f.debt[i], f.debt[i] / Math.max(1, Math.min(Hc, 8)));
        }
        let resources = d + Math.max(0, f.wealth[i]) - repay;
        // demanda por crédito
        let loanWant = Math.max(0, want - resources);
        if (f.known[i] && (s === 1 || s === 3) && f.deathAge[i] - age < 10) {
          // risco moral: quem sabe que morrerá logo pode tentar antecipar consumo com crédito
          loanWant += 0.5 * Math.max(0, d) * ((100 - f.C[i]) / 100) * ((110 - f.A[i]) / 100);
        }
        if (jb === J.ENT && rng.chance(0.2)) loanWant += 0.2 * f.bizCap[i];
        let grant = 0, aid = 0;
        if (loanWant > 0.03 * e.meanWage) {
          requests++;
          const knows = laws.creditDisclosure || f.disclosed[i] || laws.registry;
          const Hb = knows && f.known[i] ? f.deathAge[i] - age : PT.LifeTable.expectedDeathAge(f.sex[i], age) - age;
          const maxDebt = Math.max(0, d) * Math.min(Math.max(0, Hb - 0.5), 8) * 0.35 + 0.3 * Math.max(0, f.wealth[i]);
          grant = clamp(maxDebt - f.debt[i], 0, loanWant);
          if (grant < 0.5 * loanWant) {
            denied++; S.log.add(i, Y, D.EV.CREDITDENIED, Math.round(loanWant));
            f.trust[i] = clamp(f.trust[i] - 2, 0, 100);
            if (f.known[i] && f.deathAge[i] < 55) f.discrim[i] = Math.min(5, f.discrim[i] + 1);
          }
          if (grant > 0) { f.debt[i] += grant; resources += grant; loansNew += grant; }
        }
        let cons_i = Math.min(want, Math.max(0, resources));
        if (cons_i < floor) { aid = floor - cons_i; assist += aid; cons_i = floor; }
        f.wealth[i] = f.wealth[i] + d - repay + grant + aid - cons_i;
        f.debt[i] -= repay;
        f.consumption[i] = cons_i;
        // falência pessoal
        if (f.wealth[i] < 0) { f.debt[i] += -f.wealth[i]; f.wealth[i] = 0; }
        if (f.debt[i] > 6 * Math.max(gross, floor) + f.wealth[i] && f.debt[i] > e.meanWage) {
          const loss = f.debt[i] - f.wealth[i] * 0.5; bankLoss += loss; f.wealth[i] *= 0.5; f.debt[i] = 0;
        }
        // doação em vida (Legado, fim próximo e conhecido)
        if (f.known[i] && s === 4 && f.deathAge[i] - age <= 2 && f.nChildren[i] > 0 && f.wealth[i] > e.meanWage && rng.chance(0.5)) {
          Econ.giftToChildren(S, i, 0.5 * f.wealth[i]);
        }
        debtTotal += f.debt[i];
        cons += cons_i; disp += d;
      }
      e.meanWage = nWage ? sumWage / nWage : e.meanWage;
      e.pensionContrib = contrib; e.pensionBenefits = benefits; e.pensionBalance = contrib - benefits;
      e.socialAssist = assist; e.policyCost = policy; e.bizProfit = bizProfit;
      e.consumption = cons; e.disposable = disp;
      e.savingRate = disp > 0 ? 1 - cons / disp : 0;
      e.bankLosses += bankLoss; e.loans = debtTotal; e.creditDenied = denied; e.creditRequests = requests; e.loansNew = loansNew;
      st.bizFailed += failed;
      e.taxRevenue = taxRev;
    },

    minorKids(S, i) {
      const f = S.pop.f;
      const n = f.nChildren[i];
      if (!n) return 0;
      // aproximação: filhos nascidos nos últimos 18 anos (sem varrer a genealogia)
      const age = S.year - f.birthYear[i];
      return age < 60 ? Math.min(n, Math.max(0, Math.round(n * clamp((48 - age) / 18 + 0.5, 0, 1)))) : 0;
    },

    giftToChildren(S, i, amount) {
      const kids = S.childrenIndex ? S.childrenIndex(i) : [];
      const alive = kids.filter((c) => S.pop.f.status[c] === 0);
      if (!alive.length) return;
      const each = amount / alive.length;
      for (const c of alive) { S.pop.f.wealth[c] += each; }
      S.pop.f.wealth[i] -= amount;
      S.econ.inheritFlow += amount;
    },

    /* Seguro de vida: mercado com preço pelo risco médio do grupo segurado.
       Com informação privada sobre a data, há seleção adversa — o resultado emerge do preço. */
    insurance(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ, ins = e.ins;
      if (ins.payout === 0) { ins.payout = 4 * e.meanWage; ins.premium = 0.006 * ins.payout; }
      ins.payout = 4 * e.meanWage;
      let pol = 0;
      if (!ins.active) { for (let k = 0; k < P.nAlive; k++) f.insured[P.alive[k]] = 0; ins.policies = 0; return; }
      const informedPricing = S.laws.insuranceDisclosure || S.laws.registry;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 25 || age > 70) { f.insured[i] = 0; continue; }
        const dependents = f.spouse[i] >= 0 || Econ.minorKids(S, i) > 0;
        const afford = f.income[i] > 0.5 * e.meanWage;
        if (!dependents || !afford) { f.insured[i] = 0; continue; }
        let p;
        if (f.known[i] && f.strategy[i] !== 10) {
          const H = f.deathAge[i] - age;
          if (informedPricing) p = 0; // preço individual = pagamento conhecido; o produto perde a função de seguro
          else if (ins.premium > 0.8 * ins.payout || ins.premium > 0.4 * f.income[i]) p = 0;
          else p = H <= 1 ? 0.85 : H <= 3 ? 0.35 : 0.25 * (f.vFamily[i] / 100) * Math.min(1, 0.012 * ins.payout / Math.max(1, ins.premium)) * 0.4;
        } else {
          p = ins.premium > 0.2 * f.income[i] ? 0 : 0.35 * (0.4 + f.vFamily[i] / 100) * Math.min(1, 0.012 * ins.payout / Math.max(1, ins.premium));
        }
        const keep = f.insured[i] ? 0.85 : 0;
        f.insured[i] = rng.chance(Math.max(p, keep * Math.min(1, p * 3))) ? 1 : 0;
        pol += f.insured[i];
      }
      ins.policies = pol;
      ins.premiums = pol * ins.premium;
      // cobrança do prêmio
      for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (f.insured[i]) f.wealth[i] -= ins.premium; }
    },

    /* Previdência/anuidades: verificação do mercado privado de anuidades. */
    annuityMarket(S) {
      const P = S.pop, f = P.f, Y = S.year, e = S.econ, ann = e.ann;
      let paid = 0, expected = 0, n = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        if (f.annuity[i] <= 0) continue;
        n++;
        const age = Y - f.birthYear[i];
        paid += f.annuity[i];
        // pagamentos esperados pela tábua usada no preço (sobrevivência média até o próximo ano)
        const t = PT.LifeTable.tables[f.sex[i]];
        const surv = (1 - t.cdf[Math.min(115, age)]) / Math.max(1e-9, 1 - t.cdf[Math.max(0, age - 1)]);
        expected += f.annuity[i] * surv;
      }
      ann.annuitants = n; ann.payments = paid; ann.expected = expected;
      ann.lossRatio = expected > 0 ? paid / expected : 1;
      if (n > 50 && ann.lossRatio > 1.03) ann.extra = Math.min(25, ann.extra + 0.8 * (ann.lossRatio - 1) * 20);
      else if (n > 50 && ann.lossRatio < 0.98) ann.extra = Math.max(0, ann.extra - 0.3);
      if (ann.active && ann.extra > 12 && S.params.control === false) { ann.active = false; ann.collapsed = Y; }
    },

    /* Morte: inventário, dívidas, seguro, herança e imposto. */
    settleEstate(S, i) {
      const f = S.pop.f, e = S.econ, Y = S.year;
      let estate = f.wealth[i] + f.bizCap[i] - f.debt[i];
      if (estate < 0) { e.bankLosses += -estate; estate = 0; }
      f.wealth[i] = 0; f.bizCap[i] = 0; f.debt[i] = 0;
      // contribuições previdenciárias pagas por quem morreu antes de se aposentar
      if (f.job[i] !== J.RET && f.contribPaid[i] > 0) e.contribLost += S.laws.capitalization ? 0 : f.contribPaid[i];
      if (S.laws.capitalization && f.contribPaid[i] > 0) estate += f.contribPaid[i]; // fundo individual é herdável
      // seguro
      let payout = 0;
      if (f.insured[i] && e.ins.active) { payout = e.ins.payout; e.ins.claims += payout; }
      const exempt = 2 * e.meanWage;
      const tax = Math.max(0, estate - exempt) * e.inheritanceTax;
      e.inheritTaxRev += tax;
      estate -= tax;
      const heirs = [];
      const sp = f.spouse[i];
      const kids = S.childrenIndex(i).filter((c) => f.status[c] === 0);
      if (sp >= 0 && f.status[sp] === 0) {
        if (kids.length) { f.wealth[sp] += (estate + payout) * 0.5; for (const c of kids) f.wealth[c] += (estate + payout) * 0.5 / kids.length; heirs.push(sp, ...kids); }
        else { f.wealth[sp] += estate + payout; heirs.push(sp); }
      } else if (kids.length) { for (const c of kids) f.wealth[c] += (estate + payout) / kids.length; heirs.push(...kids); }
      else { e.govRevenueExtra = (e.govRevenueExtra || 0) + estate; }
      e.inheritFlow += estate + payout;
      if (estate + payout > e.meanWage) for (const h of heirs) S.log.add(h, Y, D.EV.INHERIT, Math.round((estate + payout) / heirs.length));
    },

    /* Macro: desemprego-alvo pela demanda, crescimento da produtividade, governo. */
    macro(S) {
      const e = S.econ, st = S.stats, laws = S.laws;
      // PIB = produção + lucros de negócios
      e.gdpPrev = e.gdp;
      e.gdp = e.Y + Math.max(0, e.bizProfit || 0);
      e.growth = e.gdpPrev > 0 ? e.gdp / e.gdpPrev - 1 : 0;
      // taxa de poupança de referência: média dos 3 primeiros anos
      e.sHist.push(e.savingRate);
      if (e.sHist.length === 3) e.s0 = (e.sHist[0] + e.sHist[1] + e.sHist[2]) / 3;
      const s0 = isNaN(e.s0) ? e.savingRate : e.s0;
      const target = clamp(e.uNat + 0.5 * (e.savingRate - s0), 0.03, 0.25);
      e.u = clamp(e.u + 0.5 * (target - e.u), 0.03, 0.3);
      e.sepMult = 1;
      // produtividade total: capital humano e empreendedorismo (hipótese padrão de crescimento)
      const adults = Math.max(1, st.adults);
      const hiEd = st.higherEdShare || 0.18;
      const entShare = e.businesses / adults;
      e.tfp = clamp(0.006 + 0.04 * (hiEd - 0.2) + 0.1 * (entShare - 0.04), -0.01, 0.025);
      e.A *= 1 + e.tfp;
      // governo
      const pensionDeficit = Math.max(0, e.pensionBenefits - e.pensionContrib);
      const unempCost = (st.unemployedCount || 0) * 0.35 * e.meanWage;
      const publicGoods = 0.12 * e.gdp;
      e.govRevenue = e.taxRevenue + e.inheritTaxRev + (e.govRevenueExtra || 0);
      e.govSpending = publicGoods + pensionDeficit + unempCost + e.socialAssist + e.policyCost + e.govDebt * e.r * 0.6
        + (laws.capitalization ? e.pensionBenefits : 0);
      e.govBalance = e.govRevenue - e.govSpending;
      e.govDebt = Math.max(0, e.govDebt - e.govBalance);
      // regra fiscal: imposto se ajusta lentamente ao desequilíbrio
      e.taxIncome = clamp(e.taxIncome - 0.3 * e.govBalance / Math.max(1, e.gdp), 0.10, 0.45);
      e.inheritTaxRev = 0; e.govRevenueExtra = 0;
      // crédito: prêmio de risco acompanha perdas observadas
      e.lossRate = e.loans > 0 ? e.bankLosses / Math.max(e.loans, 1) : 0;
      e.bankLossEMA = 0.6 * e.bankLossEMA + 0.4 * clamp(e.lossRate, 0, 0.5);
      e.creditPremium = clamp(0.005 + 1.1 * e.bankLossEMA, 0.005, 0.3);
      e.lastBankLosses = e.bankLosses; e.bankLosses = 0;
      // seguro: recalcula prêmio pelo sinistro observado
      const ins = e.ins;
      if (ins.active) {
        ins.lossRatio = ins.premiums > 0 ? ins.claims / ins.premiums : 0;
        ins.lossHist.push(ins.lossRatio);
        if (ins.policies > 0) {
          const claimRate = ins.claims / ins.payout / ins.policies;
          ins.premium = Math.min(ins.payout, 0.5 * ins.premium + 0.5 * Math.max(0.002, claimRate) * ins.payout * 1.15);
        }
        const lh = ins.lossHist;
        if (!S.params.control && lh.length >= 3 && lh.slice(-3).every((x) => x > 1.4)) { ins.active = false; ins.collapsed = S.year; }
        if (S.laws.insuranceDisclosure || S.laws.registry) { if (ins.transformed < 0) ins.transformed = S.year; }
      }
      ins.lastClaims = ins.claims; ins.claims = 0;
      e.lastInheritFlow = e.inheritFlow; e.inheritFlow = 0;
      e.lastContribLost = e.contribLost; e.contribLost = 0;
    },
  };
  PT.Econ = Econ;
})(globalThis.PT = globalThis.PT || {});
