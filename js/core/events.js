/* Detectores de eventos históricos. Um evento só é registrado quando um indicador
   simulado cruza um limiar explícito; cada registro guarda os dados que o dispararam. */
(function (PT) {
  'use strict';
  const D = PT.D, Ag = PT.Agents;
  const pct = (x, d = 1) => (100 * x).toFixed(d).replace('.', ',') + '%';
  const num = (x, d = 1) => (isNaN(x) ? '—' : x.toFixed(d).replace('.', ','));

  const Events = {
    detect(S, h) {
      const H = S.history, Y = S.year, e = S.econ, F = S.flags || (S.flags = {});
      const prev = H.length >= 2 ? H[H.length - 2] : null;
      const h0 = H[0];
      const add = (o) => S.events.add(o);
      if (!prev) return;
      // ---------- economia ----------
      if (h.growth < -0.015 && prev.growth >= -0.015 && Y > 2) add({ cat: 'economia', title: `Recessão: o PIB cai ${pct(-h.growth)}`, text: `Desemprego em ${pct(h.unemployment)}; taxa de poupança das famílias em ${pct(h.savingRate)}.`, evidence: [['Variação do PIB', pct(h.growth)], ['Desemprego', pct(h.unemployment)], ['Poupança', pct(h.savingRate)]], rule: 'Registrado quando o PIB recua mais de 1,5% após um ano sem recessão.' });
      if (h.growth > 0.04 && prev.growth <= 0.04 && Y > 2) add({ cat: 'economia', title: `Ano de forte expansão: PIB cresce ${pct(h.growth)}`, text: `Empreendedores por mil adultos: ${num(h.entPer1000)}; escolaridade superior (25–64): ${pct(h.higherEd)}.`, evidence: [['Crescimento', pct(h.growth)]], rule: 'PIB cresce acima de 4% após um ano abaixo disso.', minor: true });
      if (h.unemployment > 0.12 && !F.unemp12) { F.unemp12 = 1; add({ cat: 'economia', title: `Desemprego ultrapassa 12% (${pct(h.unemployment)})`, text: `A taxa de poupança (${pct(h.savingRate)}) está ${h.savingRate > (e.s0 || 0) ? 'acima' : 'abaixo'} do nível de referência (${pct(e.s0 || 0)}). No modelo, poupança acima da referência reduz a demanda e eleva o desemprego.`, evidence: [['Desemprego', pct(h.unemployment)], ['Poupança', pct(h.savingRate)], ['Referência', pct(e.s0 || 0)]], rule: 'Limiar de 12%; reativado após cair abaixo de 9%.' }); }
      if (h.unemployment < 0.09) F.unemp12 = 0;
      const maxG = F.maxGini || h0.wealthGini;
      if (h.wealthGini > maxG + 0.02) { F.maxGini = h.wealthGini; add({ cat: 'economia', title: `Desigualdade de riqueza atinge recorde (Gini ${num(h.wealthGini, 3)})`, text: `Os 10% mais ricos detêm ${pct(h.top10)} do patrimônio. Fluxo de heranças: ${pct(h.inheritFlowGdp)} do PIB.`, evidence: [['Gini de riqueza', num(h.wealthGini, 3)], ['Gini no ano 0', num(h0.wealthGini, 3)], ['Top 10%', pct(h.top10)]], rule: 'Registrado a cada aumento de 0,02 sobre o recorde anterior.' }); }
      if (S.politics.pensionCrisisYears === 2) add({ cat: 'economia', title: 'Crise previdenciária', text: `O sistema público paga ${pct(-h.pensionBalanceGdp)} do PIB a mais do que arrecada pelo segundo ano seguido. Aposentados: ${pct(h.retiredShare)} dos adultos.`, evidence: [['Déficit (% PIB)', pct(-h.pensionBalanceGdp, 2)], ['Idade mínima', h.pensionAge], ['Contribuição', pct(h.pensionRate, 0)], ['Contribuições de quem morreu antes de se aposentar (% PIB)', pct(h.contribLostGdp, 2)]], rule: 'Déficit acima de 2,5% do PIB por 2 anos.' });
      if (S.politics.bankCrisisYears === 2) add({ cat: 'economia', title: 'Crise de crédito: perdas com devedores que morrem', text: `A perda média dos bancos chegou a ${pct(e.bankLossEMA, 2)} da carteira. O prêmio de risco subiu para ${pct(e.creditPremium, 1)} e ${pct(h.creditDeniedShare)} dos pedidos de crédito foram negados.`, evidence: [['Perda média', pct(e.bankLossEMA, 2)], ['Prêmio de risco', pct(e.creditPremium)], ['Pedidos negados', pct(h.creditDeniedShare)]], rule: 'Perda média acima de 2% por 2 anos. As perdas surgem de dívidas não quitadas no inventário ou por insolvência.' });
      if (e.ins.collapsed === Y) add({ cat: 'economia', title: 'O mercado de seguros de vida entra em colapso', text: `Por três anos seguidos as indenizações superaram em mais de 40% os prêmios arrecadados. Quem compra seguro, sabendo a própria data, é justamente quem morrerá em breve; o preço sobe e afasta os demais.`, evidence: [['Sinistralidade (últimos anos)', e.ins.lossHist.slice(-3).map((x) => num(x, 2)).join(' · ')], ['Apólices ativas', h.insured]], rule: 'Seguradora sai do mercado após 3 anos com sinistralidade > 1,4. A decisão de compra usa a informação privada de cada pessoa.' });
      if (e.ins.transformed === Y) add({ cat: 'economia', title: 'Seguro de vida perde a função de seguro', text: 'Com a data declarada à seguradora, o preço passa a ser individual e igual ao benefício esperado: não há mais risco a compartilhar.', evidence: [['Lei vigente', S.laws.registry ? 'Registro Nacional' : 'Declaração obrigatória']], rule: 'Consequência da lei de declaração.' });
      if (e.ann.collapsed === Y) add({ cat: 'economia', title: 'Mercado de anuidades vitalícias fecha', text: `Quem compra renda vitalícia sabe que viverá muito; as seguradoras precisaram embutir ${num(e.ann.extra)} anos extras de sobrevida no preço até tornar o produto inviável.`, evidence: [['Anos adicionais no preço', num(e.ann.extra)], ['Pagamentos / esperado', num(e.ann.lossRatio, 2)]], rule: 'Encerrado quando o carregamento passa de 12 anos.' });
      if (h.govDebtGdp > 0.9 && !F.fiscal) { F.fiscal = 1; add({ cat: 'economia', title: `Dívida pública ultrapassa 90% do PIB`, text: `Alíquota de imposto de renda em ${pct(h.taxRate)}.`, evidence: [['Dívida/PIB', pct(h.govDebtGdp)], ['Imposto', pct(h.taxRate)]], rule: 'Limiar de 90%.' }); }
      if (h.inheritFlowGdp > 0.08 && !F.inherit) { F.inherit = 1; add({ cat: 'economia', title: 'Heranças passam de 8% do PIB', text: `Imposto sobre herança: ${pct(h.inheritanceTax, 0)}.`, evidence: [['Heranças/PIB', pct(h.inheritFlowGdp)]], rule: 'Limiar de 8%.' }); }
      if (h.employmentGapShort > 0.05 && !F.gap) { F.gap = 1; add({ cat: 'economia', title: 'Diferença de emprego para quem revelou vida curta', text: `Entre adultos de 25 a 60 anos que revelaram morrer antes dos 55, a taxa de emprego é ${num(100 * h.employmentGapShort)} pontos menor que a dos demais. No ano, ${h.discrimLost} pessoas teriam sido contratadas se o empregador ignorasse a data.`, evidence: [['Diferença', num(100 * h.employmentGapShort) + ' p.p.'], ['Contratações perdidas pela data (ano)', h.discrimLost]], rule: 'Limiar de 5 p.p. A contagem de contratações perdidas compara a fila de contratação com e sem o desconto pelo horizonte.' }); }
      // ---------- demografia ----------
      const last5 = H.slice(-6, -1).map((x) => x.births);
      const avg5 = last5.reduce((a, b) => a + b, 0) / Math.max(1, last5.length);
      if (last5.length === 5 && Y >= 7 && Y - (F.birthEv || -99) >= 6) {
        if (h.births > avg5 * 1.15) { F.birthEv = Y; add({ cat: 'demografia', title: `Alta de nascimentos (+${pct(h.births / avg5 - 1, 0)})`, text: `${h.births} nascimentos contra média de ${Math.round(avg5)} nos 5 anos anteriores. Fecundidade: ${num(h.tfr, 2)} filhos por mulher.`, evidence: [['Nascimentos', h.births], ['Média 5 anos', Math.round(avg5)]], rule: 'Variação acima de 15% sobre a média móvel.' }); }
        else if (h.births < avg5 * 0.85) { F.birthEv = Y; add({ cat: 'demografia', title: `Queda de nascimentos (−${pct(1 - h.births / avg5, 0)})`, text: `${h.births} nascimentos contra média de ${Math.round(avg5)}. Fecundidade: ${num(h.tfr, 2)}.`, evidence: [['Nascimentos', h.births], ['Média 5 anos', Math.round(avg5)]], rule: 'Variação abaixo de −15% sobre a média móvel.' }); }
      }
      if (h.tfr < 1.5 && !F.tfrLow && Y > 3) { F.tfrLow = 1; add({ cat: 'demografia', title: `Fecundidade cai abaixo de 1,5 (${num(h.tfr, 2)})`, text: 'Abaixo do nível de reposição, a população envelhece sem imigração.', evidence: [['TFT', num(h.tfr, 2)]], rule: 'Primeira vez abaixo de 1,5.' }); }
      if (h.tfr > 2.1 && F.tfrLow && !F.tfrHigh) { F.tfrHigh = 1; add({ cat: 'demografia', title: `Fecundidade volta ao nível de reposição (${num(h.tfr, 2)})`, text: '', evidence: [['TFT', num(h.tfr, 2)]], rule: 'Ultrapassa 2,1 após ter caído abaixo de 1,5.' }); }
      const ratio = h.population / h0.population;
      for (const m of [0.75, 0.9, 1.1, 1.25, 1.5, 2]) {
        const k = 'pop' + m;
        if (!F[k] && ((m < 1 && ratio < m) || (m > 1 && ratio > m))) { F[k] = 1; add({ cat: 'demografia', title: `População ${m < 1 ? 'cai' : 'cresce'} ${pct(Math.abs(m - 1), 0)} desde o início (${h.population.toLocaleString('pt-BR')})`, text: `Nascimentos ${h.births}, mortes ${h.deaths}, imigrantes ${h.immigrants}, emigrantes ${h.emigrants} no ano.`, evidence: [['População', h.population], ['Ano 0', h0.population]], rule: 'Marcos de ±10%, 25%, 50%, 100%.' }); }
      }
      if (h.couplesKnown >= 300 && !isNaN(h.coupleDestinyCorr) && Math.abs(h.coupleDestinyCorr) > 0.12 && !F.coupleCorr) {
        F.coupleCorr = 1;
        add({ cat: 'familia', title: h.coupleDestinyCorr > 0 ? 'Casais tendem a ter datas de morte parecidas' : 'Casais tendem a ter datas de morte contrastantes', text: `Entre ${h.couplesKnown} casais formados depois que ambos conheciam a própria data, a correlação entre as idades de morte (descontado o efeito da idade de cada um no casamento) é ${num(h.coupleDestinyCorr, 2)}; zero indicaria pareamento independente da data. É uma associação: inclui a escolha consciente pelo horizonte e efeitos indiretos de idade, classe e estratégia.`, evidence: [['Correlação', num(h.coupleDestinyCorr, 2)], ['Casais', h.couplesKnown]], rule: 'Registrado quando |correlação| > 0,12 com ao menos 300 casais.' });
      }
      // ---------- cultura / psicologia ----------
      if (h.disclosure > 0.5 && !F.disc50) { F.disc50 = 1; add({ cat: 'cultura', title: 'A maioria passa a revelar publicamente a própria data', text: `${pct(h.disclosure)} dos adultos que conhecem a data já a tornaram pública.`, evidence: [['Revelação pública', pct(h.disclosure)]], rule: 'Cruza 50%.' }); }
      if (h.disclosure < 0.5 && F.disc50 && !F.disc50down) { F.disc50down = 1; add({ cat: 'cultura', title: 'A revelação pública volta a ser minoria', text: '', evidence: [['Revelação pública', pct(h.disclosure)]], rule: 'Cai abaixo de 50% após ter passado.' }); }
      for (const t of [0.25, 0.4]) { const k = 'anx' + t; if (h.highAnxiety > t && !F[k]) { F[k] = 1; add({ cat: 'cultura', title: `${pct(h.highAnxiety, 0)} dos adultos vivem com ansiedade alta`, text: `Ansiedade média ${num(h.anxiety)}; bem-estar médio ${num(h.wellbeing)}.`, evidence: [['Ansiedade ≥ 70', pct(h.highAnxiety)]], rule: `Limiar de ${pct(t, 0)}.` }); } }
      if (!isNaN(h.uniEntryShort) && !isNaN(h.uniEntryLong) && h.uniEntryLong - h.uniEntryShort > 0.15 && !F.uniGap) {
        F.uniGap = 1;
        add({ cat: 'cultura', title: 'Jovens com vida curta deixam de entrar na universidade', text: `Aos 18 anos, ${pct(h.uniEntryShort, 0)} dos que morrerão antes dos 50 entram no ensino superior, contra ${pct(h.uniEntryLong, 0)} dos que viverão 80 anos ou mais. No modelo, a decisão pondera os anos de trabalho restantes, além de QI, renda familiar e estratégia.`, evidence: [['Ingresso (vida < 50)', pct(h.uniEntryShort)], ['Ingresso (vida ≥ 80)', pct(h.uniEntryLong)]], rule: 'Diferença acima de 15 p.p.' });
      }
      // estratégia predominante entre jovens adultos
      const P = S.pop, f = P.f;
      const cnt = new Array(D.NSTRAT).fill(0);
      for (let k = 0; k < P.nAlive; k++) { const i = P.alive[k]; const a = Y - f.birthYear[i]; if (a >= 18 && a <= 30) cnt[f.strategy[i]]++; }
      let lead = 1; for (let q = 2; q < D.NSTRAT; q++) if (cnt[q] > cnt[lead]) lead = q;
      const totY = cnt.reduce((a, b) => a + b, 0) || 1;
      if (F.youngLead !== undefined && F.youngLead !== lead && Y > 3) add({ cat: 'cultura', title: `Entre jovens de 18 a 30 anos, "${D.strategies[lead].name}" passa a ser a orientação mais comum`, text: `${pct(cnt[lead] / totY)} dos jovens adultos, contra ${pct(cnt[F.youngLead] / totY)} de "${D.strategies[F.youngLead].name}".`, evidence: [[D.strategies[lead].name, pct(cnt[lead] / totY)], [D.strategies[F.youngLead].name, pct(cnt[F.youngLead] / totY)]], rule: 'Mudança na estratégia de vida mais frequente na faixa de 18–30 anos.' });
      F.youngLead = lead;
      // ---------- religião ----------
      const sec = (h.religionShares[D.REL_NONE] || 0) + (h.religionShares[D.REL_ATHEIST] || 0);
      const sec0 = (h0.religionShares[D.REL_NONE] || 0) + (h0.religionShares[D.REL_ATHEIST] || 0);
      const step = Math.trunc((sec - sec0) / 0.05);
      if (step !== 0 && step !== (F.secStep || 0) && Math.abs(step) > Math.abs(F.secStep || 0)) { F.secStep = step; add({ cat: 'religiao', title: `Pessoas sem religião ${step > 0 ? 'chegam a' : 'caem para'} ${pct(sec, 0)} dos adultos`, text: `No ano 0 eram ${pct(sec0, 0)}. Religiosidade média: ${num(h.religiosity)}.`, evidence: [['Sem religião + ateus', pct(sec)], ['Ano 0', pct(sec0)]], rule: 'A cada 5 p.p. de variação.' }); }
      S.religions.forEach((r, k) => {
        if (r.kind !== 'tradicional' && r.kind !== 'secular' && (h.religionShares[k] || 0) > 0.03 && !F['rel' + k]) { F['rel' + k] = 1; add({ cat: 'religiao', title: `${r.name} já reúne ${pct(h.religionShares[k])} dos adultos`, text: `Fundado(a) no ano ${r.founded}. Doutrina: "${r.doctrine}".`, evidence: [['Participação', pct(h.religionShares[k])]], rule: 'Movimento novo ultrapassa 3%.' }); }
      });
      const tradLead = (hh) => { let b = 0; for (let k = 1; k < 5; k++) if ((hh.religionShares[k] || 0) > (hh.religionShares[b] || 0)) b = k; return b; };
      if (tradLead(h) !== tradLead(prev)) add({ cat: 'religiao', title: `${S.religions[tradLead(h)].name} se torna a maior religião`, text: '', evidence: [[S.religions[tradLead(h)].name, pct(h.religionShares[tradLead(h)])]], rule: 'Mudança na religião tradicional mais numerosa.' });
      // ---------- personagens ----------
      let nd = 0;
      for (const i of S.notableDisclosures) {
        const age = Y - f.birthYear[i]; const rem = f.deathAge[i] - age;
        if (nd >= 2) break;
        if (rem <= 2) {
          nd++;
          add({ cat: 'personagem', title: `${Ag.name(S, i)}, ${D.professions[f.prof[i]].name.toLowerCase()}, revela publicamente que morrerá ${rem <= 0 ? 'ainda este ano' : rem === 1 ? 'no próximo ano' : `em ${rem} anos`}`, text: `Aos ${age} anos, uma das pessoas mais conhecidas do país (notoriedade ${f.fame[i]}/100) torna pública sua data: ${f.deathAge[i]} anos.`, evidence: [['Notoriedade', f.fame[i]], ['Idade de morte', f.deathAge[i]]], rule: 'Pessoa com notoriedade ≥ 60 decide revelar (modelo de revelação individual); vira manchete se faltarem 2 anos ou menos.', people: [i] });
        }
      }
      const orphans = S.stories.filter((s) => s.type === 'orphans');
      if (orphans.length) {
        const s = orphans[S.rng.int(orphans.length)];
        const i = s.id;
        const kids = P.children(i).filter((c) => Y - f.birthYear[c] < 18).map((c) => `${Ag.firstName(S, c)} (${Y - f.birthYear[c]})`);
        add({ cat: 'familia', title: `${Ag.name(S, i)} morre aos ${f.deathAge[i]}, deixando ${s.minors} filho(s) menor(es)`, text: `Sabia a data desde o ano ${f.revealYear[i]}. Filhos: ${kids.join(', ')}. Estratégia de vida: ${D.strategies[f.strategy[i]].name}. No ano, ${h.orphans} menores perderam pai ou mãe.`, evidence: [['Órfãos no ano', h.orphans], ['Menores com pai/mãe que morrerá antes de seus 18 anos', h.minorsWithShortParent]], rule: 'Uma família sorteada entre as que perderam um dos pais no ano.', people: [i], minor: true });
      }
      for (const s of S.stories) {
        if (s.type === 'famousDeath') add({ cat: 'personagem', title: `Morre ${Ag.name(S, s.id)}, ${D.professions[f.prof[s.id]].name.toLowerCase()}, aos ${f.deathAge[s.id]} anos`, text: f.disclosed[s.id] ? `A data era pública desde o ano ${(PT.Sim.lifeYear(S, s.id, D.EV.DISCLOSE))}.` : 'A data nunca havia sido revelada publicamente.', evidence: [['Notoriedade', f.fame[s.id]]], rule: 'Morte de pessoa com notoriedade ≥ 70.', people: [s.id], minor: true });
        if (s.type === 'oldDeath') add({ cat: 'personagem', title: `Morre ${Ag.name(S, s.id)}, aos ${f.deathAge[s.id]} anos`, text: 'Uma das pessoas mais longevas da civilização.', evidence: [['Idade', f.deathAge[s.id]]], rule: 'Morte com 105 anos ou mais.', people: [s.id], minor: true });
      }
    },
  };
  PT.Events = Events;
})(globalThis.PT = globalThis.PT || {});
