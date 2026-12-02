/* Família e relacionamentos: amizades, formação de casais, divórcio, nascimentos.
   Nenhum resultado é imposto: casais se formam a partir de avaliações mútuas
   individuais; o horizonte do parceiro só pesa se for conhecido e se a pessoa se importar. */
(function (PT) {
  'use strict';
  const D = PT.D, clamp = PT.clamp, sig = PT.sigmoid, Ag = PT.Agents;
  const FR = 4;

  function ageBuckets(S) {
    const P = S.pop, f = P.f, Y = S.year;
    const b = [];
    for (let a = 0; a <= 120; a++) b.push([]);
    for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; const a = Y - f.birthYear[i]; if (a >= 0 && a <= 120) b[a].push(i); }
    return b;
  }

  const Family = {
    ageBuckets,

    /* Amizades: substituição de amigos falecidos/emigrados e renovação ocasional. */
    friendships(S, buckets, initial) {
      const P = S.pop, f = P.f, fr = P.friends, rng = S.rng, Y = S.year;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 12) continue;
        for (let s = 0; s < FR; s++) {
          const j = fr[i * FR + s];
          const empty = j < 0 || f.status[j] !== 0;
          if (!empty && !(rng.chance(initial ? 0 : 0.04))) continue;
          if (!empty && !initial && rng.chance(0.5)) continue;
          if (!initial && empty && !rng.chance(0.5)) continue; // leva tempo para refazer laços
          // busca candidato de idade próxima (às vezes, muito diferente)
          let best = -1, bs = -1e9;
          for (let t = 0; t < 4; t++) {
            const da = rng.chance(0.15) ? Math.round(rng.normal(0, 20)) : Math.round(rng.normal(0, 4));
            const a2 = clamp(age + da, 12, 110);
            const bk = buckets[a2]; if (!bk || !bk.length) continue;
            const c = bk[rng.int(bk.length)];
            if (c === i) continue;
            let sc = -Math.abs(f.edu[c] - f.edu[i]) * 0.3 - Math.abs(f.ideo[c] - f.ideo[i]) / 150
              + (f.religion[c] === f.religion[i] ? 0.3 : 0) - Math.abs(f.E[c] - f.E[i]) / 200 + rng.normal(0, 0.5);
            // horizonte do outro só pesa se ambos revelaram publicamente
            if (f.disclosed[c] && f.disclosed[i]) sc -= (f.horizonCare[i] / 100) * Math.abs(f.deathAge[c] - f.deathAge[i]) / 120;
            if (sc > bs) { bs = sc; best = c; }
          }
          if (best < 0) continue;
          fr[i * FR + s] = best;
          // reciprocidade: ocupa vaga livre do outro, se houver
          for (let s2 = 0; s2 < FR; s2++) {
            const q = fr[best * FR + s2];
            if (q === i) break;
            if (q < 0 || f.status[q] !== 0) { fr[best * FR + s2] = i; break; }
          }
        }
      }
    },

    /* Avaliação de i sobre o candidato j (quanto maior, mais atraente). */
    score(S, i, j, ai, aj) {
      const f = S.pop.f;
      const pref = f.orient[i] ? 0 : (f.sex[i] ? -2 : 2); // preferência média de diferença de idade
      let s = 1.0 - Math.abs((aj - ai) - pref) / 6
        - Math.abs(f.edu[i] - f.edu[j]) * 0.25
        - Math.min(1, Math.abs(Math.log((Math.max(0, f.wealth[i]) + 5000) / (Math.max(0, f.wealth[j]) + 5000)))) * 0.15
        - Math.abs(f.ideo[i] - f.ideo[j]) / 220
        + (f.religion[i] === f.religion[j] ? 0.35 : -0.35) * f.relig[i] / 100
        - Math.abs(f.O[i] - f.O[j]) / 250 - Math.abs(f.C[i] - f.C[j]) / 300;
      // horizonte: só se i conhece o de j (j revelou publicamente ou contou durante o namoro)
      if (f.known[i] && f.known[j] && (f.disclosed[j] || S.rng.chance(1 - f.privacy[j] / 130))) {
        const Hi = f.deathAge[i] - ai, Hj = f.deathAge[j] - aj;
        const care = f.horizonCare[i] / 100;
        let pen = Math.max(0, Hi - Hj - 5) / 15;                       // medo da viuvez
        if (f.wantKids[i] > f.nChildren[i]) pen += Math.max(0, 25 - Hj) / 15; // filhos com quem talvez não os veja crescer
        pen += (f.A[i] / 100) * Math.max(0, Hj - Hi - 15) / 30;          // culpa de deixar o outro só
        s -= care * pen * S.params.horizonWeight;
        S.tmp.horizonJudged++;
      }
      return s;
    },

    matching(S, buckets) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, st = S.stats;
      const seeking = S.tmp.seeking;
      const pools = [[], [], [], []]; // [sexo*2+orient] -> por idade
      for (let q = 0; q < 4; q++) for (let a = 0; a <= 120; a++) pools[q].push([]);
      const seekers = [];
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        seeking[i] = 0;
        if (f.spouse[i] >= 0) continue;
        const age = Y - f.birthYear[i];
        if (age < 18 || age > 80) continue;
        const s = f.strategy[i];
        let p = 0.28 * (0.5 + f.E[i] / 100) * (0.6 + f.vFamily[i] / 120) * (age > 60 ? 0.4 : 1);
        if (s === 2) p *= 1.5; else if (s === 8 || s === 5) p *= 0.6; else if (s === 1) p *= 1.1;
        if (f.known[i] && f.deathAge[i] - age <= 2) p *= 0.3;
        if (!rng.chance(p)) continue;
        seeking[i] = 1;
        pools[f.sex[i] * 2 + f.orient[i]][age].push(i);
        seekers.push(i);
      }
      // ordem aleatória
      for (let k = seekers.length - 1; k > 0; k--) { const r = rng.int(k + 1); const t = seekers[k]; seekers[k] = seekers[r]; seekers[r] = t; }
      let marriages = 0, horizonGapSum = 0, horizonPairs = 0;
      for (const i of seekers) {
        if (!seeking[i]) continue;
        const ai = Y - f.birthYear[i];
        const targetPool = f.orient[i] ? pools[f.sex[i] * 2 + 1] : pools[(1 - f.sex[i]) * 2];
        let best = -1, bs = -1e9;
        for (let t = 0; t < 10; t++) {
          const da = Math.round(rng.normal(f.orient[i] ? 0 : (f.sex[i] ? -2 : 2), 5));
          const aj = clamp(ai + da, 18, 80);
          const bk = targetPool[aj]; if (!bk.length) continue;
          const j = bk[rng.int(bk.length)];
          if (!seeking[j] || j === i) continue;
          if (f.mother[i] >= 0 && f.mother[i] === f.mother[j]) continue;
          const s = Family.score(S, i, j, ai, aj);
          if (s > bs) { bs = s; best = j; }
        }
        if (best < 0) continue;
        const aj = Y - f.birthYear[best];
        const back = Family.score(S, best, i, aj, ai);
        const thrI = 0.15 + rng.normal(0, 0.25), thrJ = 0.15 + rng.normal(0, 0.25);
        if (bs > thrI && back > thrJ) {
          Family.marry(S, i, best);
          seeking[i] = 0; seeking[best] = 0;
          marriages++;
          if (f.known[i] && f.known[best]) { horizonGapSum += Math.abs(f.deathAge[i] - f.deathAge[best]); horizonPairs++; }
        }
      }
      st.marriagesYear = marriages;
      st.newCoupleDeathAgeGap = horizonPairs ? horizonGapSum / horizonPairs : NaN;
    },

    marry(S, i, j) {
      const f = S.pop.f;
      f.spouse[i] = j; f.spouse[j] = i;
      f.marriageYear[i] = S.year; f.marriageYear[j] = S.year;
      f.marriages[i]++; f.marriages[j]++;
      S.log.add(i, S.year, D.EV.MARRY, j); S.log.add(j, S.year, D.EV.MARRY, i);
    },

    divorces(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year;
      let n = 0;
      const incompatible = (a, b) => (a === 3 && b === 4) || (a === 4 && b === 3) || (a === 2 && (b === 8 || b === 1)) || (b === 2 && (a === 8 || a === 1));
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const j = f.spouse[i];
        if (j < 0 || j < i) continue;
        const yrs = Y - f.marriageYear[i];
        let p = 0.011 * (1 + (f.N[i] + f.N[j] - 100) / 120) * (1 + (100 - f.A[i] - f.A[j]) / 220)
          * (yrs < 8 ? 1.3 : yrs > 25 ? 0.5 : 1) * S.culture.divorceNorm;
        if (incompatible(f.strategy[i], f.strategy[j])) p *= 1.6;
        if (f.wellbeing[i] < 35 || f.wellbeing[j] < 35) p *= 1.4;
        const rb = (f.relig[i] + f.relig[j]) / 200; p *= 1 - 0.4 * rb;
        if (f.strategy[i] === 9 || f.strategy[j] === 9) p *= 0.6;
        if (f.known[i] && f.known[j]) {
          const ai = Y - f.birthYear[i], aj = Y - f.birthYear[j];
          const Hi = f.deathAge[i] - ai, Hj = f.deathAge[j] - aj;
          if (Hi <= 2 || Hj <= 2) p *= 0.3; // raramente se separa no fim
          // quem viverá muito mais e se importa com horizontes pode repensar a união
          const gapI = Math.max(0, Hi - Hj - 20) / 30 * f.horizonCare[i] / 100 * (1 - f.A[i] / 150);
          const gapJ = Math.max(0, Hj - Hi - 20) / 30 * f.horizonCare[j] / 100 * (1 - f.A[j] / 150);
          p *= 1 + S.params.horizonWeight * (gapI + gapJ);
        }
        if (rng.chance(p)) {
          f.spouse[i] = -1; f.spouse[j] = -1; f.divorces[i]++; f.divorces[j]++;
          S.log.add(i, Y, D.EV.DIVORCE, j); S.log.add(j, Y, D.EV.DIVORCE, i);
          // divisão do patrimônio: equaliza metade da diferença
          const d = (f.wealth[i] - f.wealth[j]) / 4; f.wealth[i] -= d; f.wealth[j] += d;
          f.wellbeing[i] = clamp(f.wellbeing[i] - 8, 0, 100); f.wellbeing[j] = clamp(f.wellbeing[j] - 8, 0, 100);
          n++;
        }
      }
      S.stats.divorcesYear = n;
    },

    /* Fecundidade. A previsão afeta o desejo e o momento de ter filhos apenas
       por meio de preferências individuais heterogêneas (seeKidsAdult). */
    births(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, hw = S.params.horizonWeight;
      const newborns = [];
      const subsidy = S.laws.natalSubsidy ? 1.15 : 1;
      const stratMult = [1, 0.8, 1.3, 0.6, 1.05, 0.8, 1.05, 0.85, 0.6, 1.0, 1.0];
      const horizonFactor = (i, age) => {
        if (!f.known[i]) return 1;
        const H = f.deathAge[i] - age;
        const s = f.seeKidsAdult[i] / 100;
        if (H < 20) return 1 - hw * s * 0.85 * (20 - H) / 20;
        if (H < 35) return 1 + hw * s * 0.5; // pressa: quer ter filhos enquanto há tempo
        return 1;
      };
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        if (f.sex[i] !== 0 && f.orient[i] === 0) continue;
        const age = Y - f.birthYear[i];
        if (age < 18 || age > 46) continue;
        const sp = f.spouse[i];
        let base;
        if (f.orient[i] === 0) {
          base = 0.2 * Math.exp(-Math.pow((age - 29) / 7.5, 2));
          if (sp < 0) base *= 0.12;
        } else {
          if (sp < 0 || sp < i) continue; // casal homoafetivo: avalia uma vez (adoção/reprodução assistida)
          base = 0.035 * Math.exp(-Math.pow((age - 33) / 8, 2));
        }
        const want = sp >= 0 ? (f.wantKids[i] + f.wantKids[sp]) / 2 : f.wantKids[i];
        const have = f.nChildren[i];
        let p = base * (have < want ? 1 : 0.07) * S.params.fertility;
        p *= stratMult[f.strategy[i]];
        if (sp >= 0) p *= Math.sqrt(stratMult[f.strategy[sp]]);
        p *= horizonFactor(i, age);
        if (sp >= 0) p *= horizonFactor(sp, Y - f.birthYear[sp]);
        const net = f.wealth[i] + (sp >= 0 ? f.wealth[sp] : 0);
        if (net < 0) p *= 0.85;
        p *= subsidy;
        if (rng.chance(clamp(p, 0, 0.6))) newborns.push([i, sp]);
      }
      for (const [m, fa] of newborns) {
        const mother = f.sex[m] === 0 ? m : (fa >= 0 && f.sex[fa] === 0 ? fa : m);
        const father = mother === m ? fa : m;
        const c = P.add();
        Ag.init(S, c, { birthYear: Y, mother, father: father >= 0 && f.sex[father] === 1 ? father : -1 });
        // parceira(o) do mesmo sexo: registra como segundo responsável
        if (father >= 0 && f.sex[father] === 0) f.father[c] = father;
        P.linkChild(c); P.pushAlive(c);
        const ma = Y - f.birthYear[mother];
        if (ma >= 0 && ma < 50 && f.orient[mother] === 0) S.tmp.birthsByMotherAge[ma]++;
        S.stats.newbornDeathAgeSum += f.deathAge[c];
        f.nChildren[mother]++; if (father >= 0) f.nChildren[father]++;
        S.log.add(c, Y, D.EV.BORN, mother);
        S.log.add(mother, Y, D.EV.CHILD, c); if (father >= 0) S.log.add(father, Y, D.EV.CHILD, c);
        if (f.anxiety[mother] > 0) f.meaning[mother] = clamp(f.meaning[mother] + 5, 0, 100);
        // pais com horizonte conhecido curto: registro para estatística de "pais que não verão o filho adulto"
        if (f.known[mother] && f.deathAge[mother] - (Y - f.birthYear[mother]) < 18) S.stats.birthsToShortParents++;
        else if (father >= 0 && f.known[father] && f.deathAge[father] - (Y - f.birthYear[father]) < 18) S.stats.birthsToShortParents++;
      }
      S.stats.birthsYear = newborns.length;
      return newborns.length;
    },
  };
  PT.Family = Family;
})(globalThis.PT = globalThis.PT || {});
