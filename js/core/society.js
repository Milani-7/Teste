/* Sociedade: religião e novos movimentos espirituais, movimentos políticos, partidos,
   eleições, leis (votadas pelos representantes eleitos), migração e cultura. */
(function (PT) {
  'use strict';
  const D = PT.D, clamp = PT.clamp, sig = PT.sigmoid, Ag = PT.Agents, J = D.JOB;
  const MOV = { SHORT: 1, LONG: 2, PRIVACY: 4 };
  const MOV_DEF = {
    1: { key: 'short', art: 'o', name: 'Movimento Tempo Breve', party: 'Partido do Tempo Breve', ps: 'PTB', desc: 'pessoas que sabem que morrerão antes dos 55 anos' },
    2: { key: 'long', art: 'a', name: 'Liga dos Longevos', party: 'Aliança Longeva', ps: 'AL', desc: 'pessoas que sabem que viverão 88 anos ou mais' },
    4: { key: 'privacy', art: 'o', name: 'Movimento pela Privacidade Temporal', party: 'Partido da Privacidade', ps: 'PP', desc: 'defensores do sigilo da data de morte' },
  };

  const LAWS = {
    pensionAgeUp: { name: 'Aumento da idade de aposentadoria (+2 anos)', repeatable: true },
    contribUp: { name: 'Aumento da contribuição previdenciária (+2 p.p.)', repeatable: true },
    horizonPension: { name: 'Aposentadoria por Horizonte (15 anos antes da data conhecida)', treatmentOnly: true },
    exemptShort: { name: 'Isenção previdenciária para quem morrerá antes da aposentadoria', treatmentOnly: true },
    creditDisclosure: { name: 'Lei de Transparência Creditícia (data informada aos bancos)', treatmentOnly: true },
    insuranceDisclosure: { name: 'Declaração obrigatória da data às seguradoras', treatmentOnly: true },
    antiDiscrimination: { name: 'Lei da Igualdade Temporal (proíbe discriminação por data de morte)', treatmentOnly: true },
    inheritTaxUp: { name: 'Aumento do imposto sobre herança (+6 p.p.)', repeatable: true },
    inheritTaxDown: { name: 'Redução do imposto sobre herança (−5 p.p.)', repeatable: true },
    natalSubsidy: { name: 'Bolsa Natalidade' },
    shortLifeFund: { name: 'Renda Tempo Breve (transferência a quem morrerá antes dos 45)', treatmentOnly: true },
    registry: { name: 'Registro Nacional de Horizontes (divulgação obrigatória da data)', treatmentOnly: true },
    capitalization: { name: 'Previdência por capitalização individual' },
  };

  const Society = {
    MOV, MOV_DEF, LAWS,

    createPolitics() {
      return {
        parties: D.basePartyDefs.map((p, k) => ({ id: k, name: p.name, short: p.short, ideo: p.ideo, group: 0, populist: 0, founded: 0, seats: 0, votes: 0, elections: 0 })),
        gov: 1, elections: [], movements: { 1: { founded: -1, members: 0, founder: -1 }, 2: { founded: -1, members: 0, founder: -1 }, 4: { founded: -1, members: 0, founder: -1 } },
        agenda: {}, nextElection: 0, lawHistory: [], pensionCrisisYears: 0, lowFertYears: 0, bankCrisisYears: 0,
      };
    },

    /* ---------------- RELIGIÃO ---------------- */
    religiousResponseToRevelation(S, i, hf) {
      const f = S.pop.f, rng = S.rng, R = S.religions[f.religion[i]], hw = S.params.horizonWeight;
      if (R.kind === 'tradicional') {
        const pCrisis = 0.07 * R.conflict * (f.O[i] / 50) * (1 + 1.5 * Math.max(0, hf.def)) * hw;
        if (rng.chance(pCrisis)) {
          f.religion[i] = D.REL_NONE; f.relig[i] = clamp(f.relig[i] - 30, 0, 35);
          S.log.add(i, S.year, D.EV.CONVERT, D.REL_NONE); S.stats.revelationDeconversions++;
          return;
        }
        const d = rng.normal(0, 6) + 8 * R.providence * (f.religCoef[i] > 0 ? 1 : -0.6) * hw;
        f.relig[i] = clamp(Math.round(f.relig[i] + d + (f.strategy[i] === 6 ? 12 : 0)), 0, 100);
      } else {
        const p = 0.05 * (f.N[i] / 50) * (1 + Math.max(0, hf.def)) * hw + (f.strategy[i] === 6 ? 0.15 : 0);
        if (rng.chance(p)) {
          const target = Society.pickReligionFor(S, i);
          if (target !== f.religion[i]) {
            f.religion[i] = target; f.relig[i] = clamp(f.relig[i] + 25, 30, 100);
            S.log.add(i, S.year, D.EV.CONVERT, target); S.stats.revelationConversions++;
          }
        }
      }
    },

    pickReligionFor(S, i) {
      const f = S.pop.f;
      const age = S.year - f.birthYear[i];
      const H = Ag.horizon(S, i, age);
      const w = S.religions.map((r, k) => {
        if (r.kind === 'secular') return 0;
        if (r.kind === 'tradicional') return Math.max(0.005, r.shareNow || r.share0);
        return Society.movementFit(r, H) * 0.25;
      });
      return S.rng.weighted(w);
    },

    movementFit(r, H) {
      if (r.focus === 'curto') return sig((20 - H) / 5);
      if (r.focus === 'longo') return sig((H - 40) / 8);
      return 0.6;
    },

    religionYear(S, buckets) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, fr = P.friends;
      let seekers = 0;
      const seekerList = [];
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 14) continue;
        // contágio pelos amigos
        const j = fr[i * 4 + rng.int(4)];
        if (j >= 0 && f.status[j] === 0 && f.religion[j] !== f.religion[i]) {
          const Rj = S.religions[f.religion[j]];
          let p = 0.010 * (f.relig[j] / 100) * (1 - f.relig[i] / 120);
          if (Rj.kind === 'secular') p = 0.006 * (1 - f.relig[i] / 100) * (f.O[i] / 60);
          else if (Rj.kind !== 'tradicional') p *= 1.5 * Society.movementFit(Rj, Ag.horizon(S, i, age));
          if (rng.chance(p)) {
            f.religion[i] = f.religion[j];
            f.relig[i] = Rj.kind === 'secular' ? Math.min(f.relig[i], f.religion[j] === D.REL_ATHEIST ? 8 : 35) : Math.round((f.relig[i] + f.relig[j]) / 2);
            S.log.add(i, Y, D.EV.CONVERT, f.religion[i]);
            continue;
          }
        }
        // deriva individual
        let d = rng.normal(0, 1.2) + (age > 60 ? 0.25 : 0) - (f.O[i] > 65 ? 0.2 : 0) - (f.edu[i] >= 2 ? 0.15 : 0) + (f.strategy[i] === 6 ? 0.6 : 0);
        f.relig[i] = clamp(Math.round(f.relig[i] + d), 0, 100);
        const R = S.religions[f.religion[i]];
        if (R.kind === 'tradicional' && f.relig[i] < 8 && rng.chance(0.08)) { f.religion[i] = D.REL_NONE; S.log.add(i, Y, D.EV.CONVERT, D.REL_NONE); }
        // buscadores espirituais sem acolhimento na própria tradição
        if (f.strategy[i] === 6 && age >= 18 && (R.kind === 'secular' || f.relig[i] < 40 || (R.kind === 'tradicional' && R.conflict > 0.3 && f.O[i] > 62))) {
          seekers++; seekerList.push(i);
          // movimentos novos atraem buscadores
          for (let r = 7; r < S.religions.length; r++) {
            const Rn = S.religions[r];
            if (rng.chance(0.04 * Society.movementFit(Rn, Ag.horizon(S, i, age)))) {
              f.religion[i] = r; f.relig[i] = clamp(f.relig[i] + 20, 0, 100); S.log.add(i, Y, D.EV.CONVERT, r); break;
            }
          }
        }
      }
      S.stats.spiritualSeekers = seekers;
      const adults = S.stats.adults || 1;
      const lastFound = S.religions.reduce((m, r) => Math.max(m, r.founded || -999), -999);
      const used = new Set(S.religions.filter((r) => r.focus).map((r) => r.focus));
      if (used.size < 3 && seekers >= Math.max(150, 0.01 * adults) && Y - lastFound >= 8 && Y > 2) {
        // subgrupos de buscadores por horizonte; o maior subgrupo ainda sem movimento próprio funda um
        const groups = { curto: [], misto: [], longo: [] };
        for (const i of seekerList) {
          const H = Ag.horizon(S, i, Y - f.birthYear[i]);
          const g = S.params.control ? 'misto' : H < 25 ? 'curto' : H > 45 ? 'longo' : 'misto';
          groups[g].push(i);
        }
        let focus = null, best = 0;
        for (const g in groups) if (!used.has(g) && groups[g].length > best) { best = groups[g].length; focus = g; }
        if (focus && best >= 60) {
          const list = groups[focus];
          let rel = 0, hs = 0; for (const i of list) { rel += f.relig[i]; hs += Ag.horizon(S, i, Y - f.birthYear[i]); }
          Society.foundMovement(S, list, focus, rel / list.length < 38, hs / list.length, seekers);
        }
      }
      // participação atual
      const cnt = new Float64Array(S.religions.length);
      let tot = 0;
      for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (Y - f.birthYear[i] >= 18) { cnt[f.religion[i]]++; tot++; } }
      S.religions.forEach((r, k) => { r.shareNow = tot ? cnt[k] / tot : 0; });
    },

    foundMovement(S, seekers, focus, secular, meanH, totalSeekers) {
      const f = S.pop.f, rng = S.rng, Y = S.year;
      const names = S.params.control
        ? { curto: ['Comunidade da Hora Incerta', 'Escola da Incerteza Serena'], longo: ['Comunidade da Hora Incerta', 'Escola da Incerteza Serena'], misto: ['Comunidade da Hora Incerta', 'Escola da Incerteza Serena'] }
        : { curto: ['Igreja da Chama Breve', 'Escola do Instante'], longo: ['Comunidade da Longa Vigília', 'Horizontismo'], misto: ['Igreja da Hora Marcada', 'Círculo dos Contadores de Dias'] };
      let name = names[focus][secular ? 1 : 0];
      if (S.religions.some((r) => r.name === name)) name = names[focus][secular ? 0 : 1];
      if (S.religions.some((r) => r.name === name)) return;
      const doctrines = {
        curto: secular ? 'a brevidade não diminui o valor de uma vida; cada ano conhecido deve ser vivido por inteiro' : 'cada vida tem a medida exata de sua missão; a brevidade é intensidade sagrada',
        longo: secular ? 'quem tem muito tempo tem dever com quem tem pouco e com as gerações seguintes' : 'o tempo longo é um encargo: servir às gerações que virão',
        misto: secular ? 'a data é apenas um fato; o sentido é construído, não revelado' : 'a data é a assinatura de Deus em cada vida',
      };
      let founder = seekers[0], bf = -1;
      for (const i of seekers) { const sc = f.E[i] + f.fame[i] + f.O[i] / 2; if (sc > bf) { bf = sc; founder = i; } }
      const id = S.religions.length;
      S.religions.push({ name, share0: 0, providence: secular ? 0 : 0.9, conflict: 0, kind: secular ? 'filosofia' : 'novo', founded: Y, founder, focus, doctrine: doctrines[focus], meanH, shareNow: 0 });
      let joined = 0;
      for (const i of seekers) if (rng.chance(0.35)) { f.religion[i] = id; f.relig[i] = clamp(f.relig[i] + 15, 0, 100); S.log.add(i, Y, D.EV.CONVERT, id); joined++; }
      f.religion[founder] = id; f.fame[founder] = Math.min(100, f.fame[founder] + 40); f.prof[founder] = secular ? f.prof[founder] : D.PROF_RELIGIOUS;
      S.log.add(founder, Y, D.EV.FOUND, id);
      S.events.add({ cat: 'religiao', title: (secular ? 'Nasce uma nova corrente filosófica: ' : 'Surge um novo movimento espiritual: ') + name,
        text: `${Ag.name(S, founder)} reúne pessoas em busca de sentido que não encontravam acolhimento nas tradições existentes. Doutrina central: "${doctrines[focus]}". ${joined} adeptos iniciais.`,
        evidence: [['Buscadores espirituais sem acolhimento (total)', totalSeekers], ['Subgrupo fundador', seekers.length], ['Limiar de fundação', Math.max(150, Math.round(0.01 * (S.stats.adults || 0)))], ['Anos restantes médios do subgrupo', isNaN(meanH) ? 'desconhecido' : meanH.toFixed(1)]],
        rule: 'Movimento fundado quando os adultos com estratégia "Transcendência" sem acolhimento religioso superam 1% dos adultos (mín. 150), com intervalo mínimo de 8 anos. O maior subgrupo de horizonte (curto <25 anos, intermediário, longo >45) ainda sem movimento próprio funda o seu; a doutrina e o caráter religioso ou filosófico refletem esse subgrupo.',
        people: [founder] });
    },

    /* ---------------- MOVIMENTOS POLÍTICOS ---------------- */
    movements(S) {
      if (S.params.control) return;
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ, laws = S.laws, pol = S.politics;
      const adults = S.stats.adults || 1;
      const counts = { 1: 0, 2: 0, 4: 0 };
      const best = { 1: [-1, -1], 2: [-1, -1], 4: [-1, -1] };
      const share = (b) => (pol.movements[b].members || 0) / adults;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 18 || !f.known[i]) continue;
        const da = f.deathAge[i];
        const working = f.job[i] === J.EMP || f.job[i] === J.ENT;
        const eB = (f.E[i] - 50) / 50;
        for (const b of [1, 2, 4]) {
          let elig = false, g = 0;
          if (b === 1 && da < 55) {
            elig = true;
            g = 0.25 * Math.min(3, f.discrim[i]) + (working && da < e.pensionAge && !laws.exemptShort ? 0.6 : 0) + (f.anxiety[i] > 65 ? 0.3 : 0) + (f.trust[i] < 35 ? 0.25 : 0);
          } else if (b === 2 && da >= 88) {
            elig = true;
            g = (laws.horizonPension ? 0.8 : 0) + (e.taxIncome > 0.26 ? 0.4 : 0) + (e.inheritanceTax > 0.15 ? 0.4 : 0) + (laws.shortLifeFund && f.ideo[i] > 0 ? 0.3 : 0) + (f.trust[i] < 35 ? 0.25 : 0) + (laws.capitalization ? 0.3 : 0);
          } else if (b === 4 && f.privacy[i] > 65) {
            elig = true;
            g = (laws.registry ? 1.2 : 0) + (laws.creditDisclosure ? 0.5 : 0) + (laws.insuranceDisclosure ? 0.3 : 0) + (pol.agenda.registry && pol.agenda.registry.last === Y - 1 ? 0.6 : 0);
          }
          const member = (f.movement[i] & b) !== 0;
          if (!elig) { if (member) f.movement[i] &= ~b; continue; }
          if (member) {
            if (g < 0.3 && rng.chance(0.15)) f.movement[i] &= ~b;
            else { counts[b]++; const sc = f.E[i] + f.fame[i]; if (sc > best[b][1]) best[b] = [i, sc]; }
          } else {
            const x = -5.2 + 2.2 * g + 1.0 * eB + (f.disclosed[i] ? 0.8 : -0.8) + 6 * share(b);
            if (rng.chance(sig(x))) { f.movement[i] |= b; counts[b]++; S.log.add(i, Y, D.EV.JOINMOV, b); }
          }
        }
      }
      for (const b of [1, 2, 4]) {
        const m = pol.movements[b];
        m.members = counts[b];
        if (m.founded < 0 && counts[b] >= Math.max(200, 0.004 * adults)) {
          m.founded = Y; m.founder = best[b][0];
          if (m.founder >= 0) { f.fame[m.founder] = Math.min(100, f.fame[m.founder] + 45); S.log.add(m.founder, Y, D.EV.FOUND, 100 + b); }
          const def = MOV_DEF[b];
          S.events.add({ cat: 'politica', title: `${def.art === 'a' ? 'Fundada a' : 'Fundado o'} ${def.name}`,
            text: `Organiza ${def.desc}. ${counts[b].toLocaleString('pt-BR')} adultos aderiram${m.founder >= 0 ? '; a liderança pública fica com ' + Ag.name(S, m.founder) : ''}.`,
            evidence: [['Membros', counts[b]], ['% dos adultos', (100 * counts[b] / adults).toFixed(2) + '%'], ['Limiar', '0,4% dos adultos (mín. 200)']],
            rule: 'A adesão individual depende de um índice de queixa (discriminação vivida, contribuições sem retorno, leis que afetam o grupo), extroversão, revelação pública da data e tamanho atual do movimento. O movimento é registrado quando supera o limiar.',
            people: m.founder >= 0 ? [m.founder] : [] });
        }
      }
    },

    /* ---------------- ELEIÇÕES ---------------- */
    election(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, pol = S.politics, st = S.stats;
      const adults = st.adults || 1;
      // novos partidos a partir de movimentos fortes
      for (const b of [1, 2, 4]) {
        const m = pol.movements[b];
        if (m.founded >= 0 && !pol.parties.some((p) => p.group === b) && m.members >= 0.05 * adults) {
          let sum = 0, n = 0;
          for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (f.movement[i] & b) { sum += f.ideo[i]; n++; } }
          const def = MOV_DEF[b];
          pol.parties.push({ id: pol.parties.length, name: def.party, short: def.ps, ideo: n ? sum / n : 0, group: b, populist: 0, founded: Y, seats: 0, votes: 0, elections: 0 });
          S.events.add({ cat: 'politica', title: `${def.art === 'a' ? 'A' : 'O'} ${def.name} se transforma em partido: ${def.party}`,
            text: `Com ${m.members.toLocaleString('pt-BR')} membros (${(100 * m.members / adults).toFixed(1).replace('.', ',')}% dos adultos), o movimento lança candidaturas próprias.`,
            evidence: [['Membros do movimento', m.members], ['Limiar para partido', '5% dos adultos']], rule: 'Um movimento vira partido quando ultrapassa 5% dos adultos em ano eleitoral.', people: m.founder >= 0 ? [m.founder] : [] });
        }
      }
      // partido populista surge em clima de desconfiança
      if (!pol.parties.some((p) => p.populist) && st.meanTrust < 40 && (st.unemployment > 0.1 || S.econ.govDebt / Math.max(1, S.econ.gdp) > 0.9 || st.wealthGini - (S.history[0] ? S.history[0].wealthGini : st.wealthGini) > 0.04 || st.highAnxiety > 0.3)) {
        pol.parties.push({ id: pol.parties.length, name: 'Frente Destino', short: 'FD', ideo: 25, group: 0, populist: 1, founded: Y, seats: 0, votes: 0, elections: 0 });
        S.events.add({ cat: 'politica', title: 'Surge a Frente Destino, movimento populista',
          text: 'Com discurso contra "as elites que escondem sua data", a Frente Destino se apresenta como alternativa a todos os partidos tradicionais.',
          evidence: [['Confiança média nas instituições', st.meanTrust.toFixed(1)], ['Desemprego', (100 * st.unemployment).toFixed(1) + '%'], ['Ansiedade alta', (100 * st.highAnxiety).toFixed(1) + '%']],
          rule: 'Um partido populista surge quando a confiança média cai abaixo de 40 e há ao menos um sinal de crise (desemprego >10%, dívida pública >90% do PIB, alta da desigualdade, ou >30% com ansiedade alta).', people: [] });
      }
      const parties = pol.parties;
      const votes = new Float64Array(parties.length);
      const gov = parties[pol.gov];
      let voters = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        if (Y - f.birthYear[i] < 18) continue;
        voters++;
        let bp = 0, bu = -1e9;
        for (let q = 0; q < parties.length; q++) {
          const p = parties[q];
          let u = -Math.abs(f.ideo[i] - p.ideo) / 35 + 0.8 * rng.gumbel();
          if (p.group) {
            if (f.movement[i] & p.group) u += 2.2;
            else if (f.known[i] && f.disclosed[i] && ((p.group === 1 && f.deathAge[i] < 55) || (p.group === 2 && f.deathAge[i] >= 88))) u += 0.5;
            else if (p.group === 4 && f.privacy[i] > 70) u += 0.3;
          }
          if (p.populist) u += ((45 - f.trust[i]) / 15) * (0.4 + f.auth[i] / 100);
          if (q === pol.gov) u += (f.trust[i] - 50) / 40;
          if (p.elections === 0) u -= 0.6;
          if (u > bu) { bu = u; bp = q; }
        }
        f.party[i] = bp; votes[bp]++;
      }
      // cadeiras proporcionais (maiores restos), cláusula de barreira de 2%
      const seatsN = 100;
      const share = Array.from(votes, (v) => v / Math.max(1, voters));
      const eligible = share.map((s) => s >= 0.02);
      const tot = share.reduce((a, s, q) => a + (eligible[q] ? s : 0), 0) || 1;
      const quotas = share.map((s, q) => (eligible[q] ? s / tot * seatsN : 0));
      const seats = quotas.map(Math.floor);
      let left = seatsN - seats.reduce((a, b) => a + b, 0);
      const order = quotas.map((q, k) => [q - Math.floor(q), k]).sort((a, b) => b[0] - a[0]);
      for (let k = 0; k < left; k++) seats[order[k % order.length][1]]++;
      parties.forEach((p, q) => { p.seats = seats[q]; p.votes = share[q]; p.elections++; });
      let g = 0; for (let q = 1; q < parties.length; q++) if (seats[q] > seats[g]) g = q;
      const prevGov = pol.gov; pol.gov = g;
      pol.elections.push({ year: Y, results: parties.map((p, q) => ({ party: q, name: p.name, short: p.short, votes: share[q], seats: seats[q] })), gov: g });
      const res = parties.map((p, q) => [p.short, share[q]]).sort((a, b) => b[1] - a[1]).slice(0, 4);
      S.events.add({ cat: 'politica', title: `Eleição do ano ${Y}: ${parties[g].name} forma o governo`,
        text: `Resultado: ${res.map(([s, v]) => `${s} ${(100 * v).toFixed(1)}%`).join(' · ')}.${g !== prevGov ? ' Há alternância de poder.' : ''}`,
        evidence: res.map(([s, v]) => ['Votos ' + s, (100 * v).toFixed(1) + '%']), rule: 'Cada adulto vota no partido mais próximo de sua ideologia, ajustado por identidade de grupo, confiança no governo e atração populista (com componente aleatório).', people: [], minor: g === prevGov });
      if (parties[g].populist) S.events.add({ cat: 'politica', title: 'A Frente Destino chega ao poder', text: 'Pela primeira vez, um movimento populista forma o governo.', evidence: [['Cadeiras', seats[g]]], rule: 'Resultado eleitoral.', people: [] });
    },

    /* ---------------- AGENDA LEGISLATIVA ---------------- */
    support(S, i, key, age) {
      const f = S.pop.f, e = S.econ;
      const r = f.ideo[i] / 100, al = (f.vAltruism[i] - 50) / 50, pv = (f.privacy[i] - 50) / 50;
      const known = f.known[i], da = f.deathAge[i];
      const H = Ag.horizon(S, i, age);
      const worker = f.job[i] === J.EMP || f.job[i] === J.ENT;
      const retired = f.job[i] === J.RET;
      const reach = H > e.pensionAge - age;
      const wz = clamp(Math.log((Math.max(0, f.wealth[i]) + 2000) / (e.meanWealth + 2000)), -2, 2);
      let x = 0;
      // urgência fiscal: crises longas e impostos altos aumentam a disposição de aceitar reformas
      const urg = Math.min(1.5, 0.12 * S.politics.pensionCrisisYears) + 3 * Math.max(0, e.taxIncome - 0.2) * (worker ? 1 : 0.5);
      switch (key) {
        case 'pensionAgeUp': x = -0.2 + urg + 0.8 * r + (worker ? (reach ? -1.6 * (age > 30 ? 1 : 0.6) : 0.5) : 0) + (retired ? 0.2 : 0); break;
        case 'contribUp': x = -0.3 + 0.7 * urg - 0.7 * r + (worker ? -1.0 : 0) + (retired ? 0.8 : 0) + (worker && !reach ? -0.8 : 0); break;
        case 'horizonPension': {
          const newAge = clamp(da - 15, 55, e.pensionAge + 8);
          x = -0.2 + 0.5 * urg + (known && age < e.pensionAge ? 0.12 * (e.pensionAge - newAge) : 0) - 0.4 * pv + 0.3 * al; break;
        }
        case 'exemptShort': x = known && da < e.pensionAge && age < da ? 2.0 : -0.4 + 0.6 * al - 0.3 * r - (worker ? 0.3 : 0); break;
        case 'creditDisclosure': x = 0.4 * r - 0.9 * pv + (known ? (da >= 80 ? 0.8 : da < 55 ? -1.5 : 0) : 0) + (f.debt[i] > 0 ? (known && da < 55 ? -0.5 : 0.3) : 0); break;
        case 'insuranceDisclosure': x = -0.1 + 0.3 * r - 0.8 * pv + (known ? (da < 55 ? -1.0 : da >= 80 ? 0.5 : 0) : 0) + (f.spouse[i] >= 0 ? 0.2 : 0); break;
        case 'antiDiscrimination': x = -0.1 - 0.5 * r + 0.7 * al + 0.5 * (f.A[i] - 50) / 50 + (known && da < 55 ? 2.0 : 0) + (f.job[i] === J.ENT ? -1.2 : 0) + (f.discrim[i] ? 1 : 0); break;
        case 'inheritTaxUp': x = -0.2 - 0.9 * r - 0.5 * wz - 0.5 * (f.vLegacy[i] - 50) / 50; break;
        case 'inheritTaxDown': x = -0.3 + 0.9 * r + 0.5 * wz + 0.5 * (f.vLegacy[i] - 50) / 50 + (f.movement[i] & 2 ? 0.8 : 0); break;
        case 'natalSubsidy': x = -0.3 + (age < 45 && f.wantKids[i] > f.nChildren[i] ? 1.0 : 0) + 0.5 * f.relig[i] / 100 + 0.3 * (f.vFamily[i] - 50) / 50 - 0.2 * r; break;
        case 'shortLifeFund': x = known && da < 45 ? 2.2 : -0.6 + 0.7 * al - 0.6 * r + (f.A[i] - 50) / 100; break;
        case 'registry': x = -0.8 + 1.4 * (f.auth[i] - 50) / 50 - 1.4 * pv + (known ? (da >= 80 ? 0.4 : da < 55 ? -0.8 : 0) : 0) + (S.politics.parties[f.party[i]] && S.politics.parties[f.party[i]].populist ? 1 : 0); break;
        case 'capitalization': x = -0.2 + 0.6 * urg + 0.9 * r + (known ? (da >= 85 ? -0.6 : da < 60 ? 0.8 : 0) : 0) + (retired ? -0.4 : 0); break;
      }
      return sig(x);
    },

    triggers(S) {
      const e = S.econ, st = S.stats, pol = S.politics, laws = S.laws, Y = S.year;
      const gdp = Math.max(1, e.gdp);
      const pdef = (e.pensionBenefits - e.pensionContrib) / gdp;
      pol.pensionCrisisYears = pdef > 0.025 ? pol.pensionCrisisYears + 1 : 0;
      pol.lowFertYears = st.tfr < 1.5 ? pol.lowFertYears + 1 : 0;
      pol.bankCrisisYears = e.bankLossEMA > 0.02 ? pol.bankCrisisYears + 1 : 0;
      const short = pol.movements[1], long = pol.movements[2];
      const adults = st.adults || 1;
      const gini0 = S.history.length ? S.history[0].wealthGini : st.wealthGini;
      const T = [];
      const ev = (k, label, value, thr) => T.push({ key: k, evidence: [[label, value], ['Limiar', thr]] });
      if (pol.pensionCrisisYears >= 2) {
        if (e.pensionAge < 75) ev('pensionAgeUp', 'Déficit previdenciário (% PIB)', (100 * pdef).toFixed(2) + '%', '2,5% por 2 anos');
        if (e.pensionRate < 0.22 && !laws.capitalization) ev('contribUp', 'Déficit previdenciário (% PIB)', (100 * pdef).toFixed(2) + '%', '2,5% por 2 anos');
        if (!laws.capitalization && e.pensionAge >= 69) ev('capitalization', 'Déficit persistente após reformas; idade mínima', e.pensionAge, '≥ 69 anos com déficit');
      }
      if (!S.params.control) {
        if (!laws.horizonPension && (pol.pensionCrisisYears >= 2 || short.founded >= 0)) ev('horizonPension', 'Crise previdenciária ou Movimento Tempo Breve', short.founded >= 0 ? 'movimento ativo' : (100 * pdef).toFixed(2) + '% do PIB', 'crise ou movimento');
        if (!laws.exemptShort && short.founded >= 0 && Y - short.founded >= 2) ev('exemptShort', 'Movimento Tempo Breve ativo desde o ano', short.founded, '2 anos de mobilização');
        if (!laws.creditDisclosure && pol.bankCrisisYears >= 2) ev('creditDisclosure', 'Perda bancária média', (100 * e.bankLossEMA).toFixed(2) + '%', '2% por 2 anos');
        if (!laws.insuranceDisclosure && e.ins.collapsed >= 0) ev('insuranceDisclosure', 'Mercado de seguro de vida', 'colapsado em ' + e.ins.collapsed, 'colapso');
        if (!laws.antiDiscrimination && short.founded >= 0 && (st.employmentGapShort > 0.05 || st.discrimLostShare > 0.02)) ev('antiDiscrimination', 'Diferença de emprego (horizonte curto revelado)', (100 * st.employmentGapShort).toFixed(1) + ' p.p.', '5 p.p. e movimento ativo');
        if (!laws.shortLifeFund && short.members >= 0.006 * adults) ev('shortLifeFund', 'Membros do Movimento Tempo Breve', (100 * short.members / adults).toFixed(2) + '% dos adultos', '0,6%');
        const govPop = pol.parties[pol.gov] && pol.parties[pol.gov].populist;
        if (!laws.registry && (govPop || (laws.creditDisclosure && laws.insuranceDisclosure))) ev('registry', govPop ? 'Governo populista' : 'Leis de transparência já aprovadas', 'sim', 'governo populista ou duas leis de transparência');
      }
      if (st.wealthGini - gini0 > 0.04 && e.inheritanceTax < 0.4) ev('inheritTaxUp', 'Alta do Gini de riqueza desde o ano 0', '+' + (st.wealthGini - gini0).toFixed(3), '+0,04');
      if (e.inheritanceTax > 0.15 && long.founded >= 0) ev('inheritTaxDown', 'Imposto sobre herança', (100 * e.inheritanceTax).toFixed(0) + '%', '>15% e Liga dos Longevos ativa');
      if (!laws.natalSubsidy && pol.lowFertYears >= 3) ev('natalSubsidy', 'Fecundidade total', st.tfr.toFixed(2), '< 1,5 por 3 anos');
      return T;
    },

    legislate(S) {
      const P = S.pop, f = P.f, Y = S.year, pol = S.politics, laws = S.laws, e = S.econ;
      const T = Society.triggers(S);
      for (const t of T) {
        const ag = pol.agenda[t.key] || (pol.agenda[t.key] = { last: -99, passed: 0 });
        if (Y - ag.last < 6) continue;
        if (!LAWS[t.key].repeatable && laws[t.key]) continue;
        ag.last = Y;
        // apoio por partido = média do apoio de seus eleitores
        const sum = new Float64Array(pol.parties.length), cnt = new Float64Array(pol.parties.length);
        let pop = 0, n = 0;
        for (let k = 0; k < P.nAlive; k += 2) { // amostra de 50% dos adultos
          const i = P.alive[k];
          const age = Y - f.birthYear[i];
          if (age < 18) continue;
          const s = Society.support(S, i, t.key, age);
          const p = f.party[i] < pol.parties.length ? f.party[i] : 1;
          sum[p] += s; cnt[p]++; pop += s; n++;
        }
        let favor = 0;
        pol.parties.forEach((p, q) => { if (cnt[q] && sum[q] / cnt[q] > 0.5) favor += p.seats; });
        const passed = favor > 50;
        const popular = n ? pop / n : 0;
        const repeatRejection = !passed && pol.lawHistory.some((l) => l.key === t.key && !l.passed);
        pol.lawHistory.push({ key: t.key, name: LAWS[t.key].name, year: Y, passed, seats: favor, popular });
        if (passed) {
          ag.passed++;
          Society.applyLaw(S, t.key);
        }
        S.events.add({ cat: 'politica', title: (passed ? 'Aprovada: ' : 'Rejeitada: ') + LAWS[t.key].name,
          text: `${favor} de 100 cadeiras votaram a favor. Apoio estimado na população adulta: ${(100 * popular).toFixed(0)}%.`,
          evidence: t.evidence.concat([['Cadeiras a favor', favor], ['Apoio popular', (100 * popular).toFixed(0) + '%']]),
          rule: 'A proposta entra na pauta quando seu gatilho é atingido. Cada partido vota conforme o apoio médio de seus eleitores; o apoio individual combina interesse próprio (calculado com o horizonte de cada um), ideologia e valores.',
          people: [], law: t.key, passed, minor: repeatRejection });
        // confiança: quem perdeu a votação confia menos
        for (let k = 0; k < P.nAlive; k += 3) {
          const i = P.alive[k];
          if (Y - f.birthYear[i] < 18) continue;
          const s = Society.support(S, i, t.key, Y - f.birthYear[i]);
          if ((s > 0.6 && passed) || (s < 0.4 && !passed)) f.trust[i] = clamp(f.trust[i] + 2, 0, 100);
          else if ((s > 0.6 && !passed) || (s < 0.4 && passed)) f.trust[i] = clamp(f.trust[i] - 3, 0, 100);
        }
      }
    },

    applyLaw(S, key) {
      const e = S.econ, laws = S.laws;
      switch (key) {
        case 'pensionAgeUp': e.pensionAge = Math.min(75, e.pensionAge + 2); break;
        case 'contribUp': e.pensionRate = Math.min(0.22, e.pensionRate + 0.02); break;
        case 'inheritTaxUp': e.inheritanceTax = Math.min(0.4, e.inheritanceTax + 0.06); break;
        case 'inheritTaxDown': e.inheritanceTax = Math.max(0, e.inheritanceTax - 0.05); break;
        case 'capitalization': laws.capitalization = 1; e.capitalizationYear = S.year; break;
        case 'registry': {
          laws.registry = 1;
          const P = S.pop, f = P.f;
          for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; if (f.known[i] && !f.disclosed[i]) { f.disclosed[i] = 1; } }
          break;
        }
        default: laws[key] = 1;
      }
    },

    /* ---------------- MIGRAÇÃO ---------------- */
    migration(S) {
      const P = S.pop, f = P.f, rng = S.rng, Y = S.year, e = S.econ, st = S.stats;
      let out = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        if (f.status[i] !== 0) continue;
        const age = Y - f.birthYear[i];
        if (age < 18 || age > 60) continue;
        let p = 0.0022 * Math.max(0.2, 1 + (50 - f.wellbeing[i]) / 25) * (f.O[i] / 50) * (age < 35 ? 1.5 : 0.6) * (f.trust[i] < 30 ? 1.4 : 1);
        if (S.laws.registry && f.privacy[i] > 70) p *= 2;
        if (f.known[i] && f.deathAge[i] - age < 5) p *= 0.3;
        if (!rng.chance(p)) continue;
        Society.emigrate(S, i); out++;
        const sp = f.spouse[i];
        if (sp >= 0 && f.status[sp] === 0 && rng.chance(0.75)) { Society.emigrate(S, sp); out++; }
        else if (sp >= 0) { f.spouse[sp] = -1; f.spouse[i] = -1; }
      }
      const g = S.history.length >= 3 ? S.history.slice(-3).reduce((a, h) => a + h.growth, 0) / 3 : 0.01;
      const attract = clamp(1 + 4 * g - 4 * (e.u - 0.07) + (S.laws.registry ? -0.3 : 0), 0.2, 2.5);
      const nIn = Math.round(P.nAlive * 0.0022 * attract * (0.8 + 0.4 * rng.next()));
      for (let q = 0; q < nIn; q++) {
        const age = 20 + rng.int(21);
        const sex = rng.int(2);
        const i = P.add();
        Ag.init(S, i, { sex, birthYear: Y - age, deathAge: PT.LifeTable.sample(rng, sex, age) });
        f.immigrant[i] = 1;
        f.edu[i] = rng.weighted([0.3, 0.4, 0.22, 0.08]);
        Ag.assignProfession(S, i); f.job[i] = J.UNEMP; f.exper[i] = Math.max(0, age - 20);
        f.wealth[i] = Math.max(0, e.meanWage * Math.exp(rng.normal(-0.5, 1)));
        S.log.add(i, Y, D.EV.IMMIGRATE, 0);
        P.pushAlive(i);
        if (!S.params.control) PT.Psych.reveal(S, i, age); else PT.Psych.chooseStrategy(S, i, age, 0);
        f.revealYear[i] = Y - (age - 18);
      }
      st.emigrants = out; st.immigrants = nIn;
    },

    emigrate(S, i) {
      const f = S.pop.f;
      f.status[i] = 2; f.endYear[i] = S.year;
      S.log.add(i, S.year, D.EV.EMIGRATE, 0);
    },

    /* Cultura: médias de valores dos jovens adultos definem a "cultura" transmitida. */
    culture(S) {
      const P = S.pop, f = P.f, Y = S.year;
      const keys = ['vFamily', 'vCareer', 'vPleasure', 'vLegacy', 'vAltruism'];
      const sums = [0, 0, 0, 0, 0]; let n = 0, rel = 0;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k]; const a = Y - f.birthYear[i];
        if (a < 18 || a > 45) continue;
        for (let q = 0; q < 5; q++) sums[q] += f[keys[q]][i];
        rel += f.relig[i]; n++;
      }
      if (!n) return;
      keys.forEach((k, q) => { S.culture[k] = sums[q] / n; });
      S.culture.divorceNorm = clamp(1 + (0.5 - rel / n / 100) * 0.8, 0.6, 1.5);
    },
  };
  PT.Society = Society;
})(globalThis.PT = globalThis.PT || {});
