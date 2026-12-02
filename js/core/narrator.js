/* Narrador documental. Gera roteiros a partir dos dados simulados.
   Cada frase recebe um rótulo epistemológico:
   DADO (medido na simulação) · EVENTO (gerado por regra) · INTERPRETAÇÃO (leitura da narração)
   · HIPÓTESE (algo que o modelo não permite testar).
   O narrador NÃO consome o gerador aleatório da simulação (não altera a história). */
(function (PT) {
  'use strict';
  const D = PT.D, Ag = PT.Agents, clamp = PT.clamp;
  const nf = (x, d = 1) => (x == null || isNaN(x) ? '—' : Number(x).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }));
  const ni = (x) => (x == null || isNaN(x) ? '—' : Math.round(x).toLocaleString('pt-BR'));
  const pc = (x, d = 1) => (x == null || isNaN(x) ? '—' : nf(100 * x, d) + '%');
  const pp = (x, d = 1) => (x >= 0 ? '+' : '−') + nf(Math.abs(100 * x), d) + ' p.p.';
  const L = (tag, text) => ({ tag, text });
  const hash = (a, b) => { let h = (a * 2654435761) ^ (b * 1597334677); h = Math.imul(h ^ (h >>> 15), 2246822519); return (h >>> 0) / 4294967296; };
  const choose = (arr, seed) => arr[Math.floor(hash(seed, arr.length) * arr.length) % arr.length];
  const trendWord = (a, b, rel = 0.03) => (b > a * (1 + rel) ? 'subiu' : b < a * (1 - rel) ? 'caiu' : 'ficou praticamente estável');
  const avg = (arr, k) => { const v = arr.map((h) => h[k]).filter((x) => !isNaN(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
  const sum = (arr, k) => arr.reduce((a, h) => a + (h[k] || 0), 0);

  const HYPOTHESES = [
    'O modelo não simula criminalidade nem comportamento de risco físico. Como ninguém pode morrer antes da data, é plausível que a percepção de perigo mude — mas isso não pode ser testado aqui.',
    'A idade de morte foi sorteada de forma independente de renda, hábitos e família. Se, no mundo real, a longevidade fosse herdável ou associada à classe, a desigualdade temporal poderia se somar à econômica; esta simulação não testa esse cenário.',
    'As preferências individuais (por exemplo, o quanto cada pessoa se importa com o horizonte do parceiro) foram sorteadas a partir de distribuições fixas. O modelo não diz se, no mundo real, essas preferências seriam mais fortes ou mais fracas.',
    'Não há aprendizado cultural explícito sobre a morte: as gerações herdam valores dos pais e da média social, mas não reinterpretam coletivamente o significado da data. Essa transformação simbólica fica fora do alcance do modelo.',
    'A economia é fechada ao comércio exterior e não tem mercado imobiliário. Efeitos do conhecimento da morte sobre preços de ativos de longo prazo não são observáveis aqui.',
    'Doenças e sofrimento físico não são modelados: a data diz quando a pessoa morre, não como vive os últimos anos. A relação entre a data e a saúde ao longo da vida é uma hipótese não testada.',
    'A narração descreve associações entre grupos. Mesmo quando o modelo explicita uma regra, o resultado agregado depende da interação de muitas regras; para isolar um efeito, compare com o grupo-controle ou varie os parâmetros na aba Experimentos.',
  ];

  const Narrator = {
    /* Tabulações cruzadas calculadas no fim da janela (estado atual). */
    crossTabs(S) {
      const P = S.pop, f = P.f, Y = S.year, NS = D.NSTRAT;
      const byG = [0, 1, 2, 3].map(() => ({ n: 0, strat: new Array(NS).fill(0) }));
      let changed = 0, considered = 0;
      let relHiAnx = 0, relHiN = 0, relLoAnx = 0, relLoN = 0, relHiNeuro = 0, relLoNeuro = 0;
      const hw = S.params.horizonWeight;
      for (let k = 0; k < P.nAlive; k++) {
        const i = P.alive[k];
        const age = Y - f.birthYear[i];
        if (age < 18) continue;
        if (f.relig[i] >= 70) { relHiAnx += f.anxiety[i]; relHiN++; relHiNeuro += f.N[i]; }
        else if (f.relig[i] <= 20) { relLoAnx += f.anxiety[i]; relLoN++; relLoNeuro += f.N[i]; }
        if (!f.known[i] && !S.params.control) continue;
        const g = PT.Metrics.hgOf(f.deathAge[i]);
        byG[g].n++; byG[g].strat[f.strategy[i]]++;
        // contrafactual sem o termo de horizonte (mesmos traços; sem ruído)
        if (!S.params.control && (k % 3 === 0)) {
          const u1 = Array.from(PT.Psych.strategyUtilities(S, i, age));
          S.params.horizonWeight = 0;
          const u0 = Array.from(PT.Psych.strategyUtilities(S, i, age));
          S.params.horizonWeight = hw;
          const am = (u) => { let b = 1; for (let q = 2; q < NS; q++) if (u[q] > u[b]) b = q; return b; };
          considered++; if (am(u1) !== am(u0)) changed++;
        }
      }
      return {
        stratByGroup: byG.map((g) => ({ n: g.n, shares: g.strat.map((c) => (g.n ? c / g.n : 0)) })),
        horizonDecisive: considered ? changed / considered : NaN,
        relig: { hiAnx: relHiN ? relHiAnx / relHiN : NaN, loAnx: relLoN ? relLoAnx / relLoN : NaN, hiN: relHiN, loN: relLoN, hiNeuro: relHiN ? relHiNeuro / relHiN : NaN, loNeuro: relLoN ? relLoNeuro / relLoN : NaN },
      };
    },

    /* Escolha determinística de personagens com histórias na janela. */
    pickCharacters(S, y0, y1) {
      const P = S.pop, f = P.f, out = [];
      const cand = { brief: [], famous: [], long: [], newworld: [] };
      for (let i = 0; i < P.n; i++) {
        const st = f.status[i];
        if (st === 1 && f.endYear[i] > y0 && f.endYear[i] <= y1 && f.known[i] && f.deathAge[i] < 50 && (f.nChildren[i] > 0 || f.marriages[i] > 0)) cand.brief.push(i);
        if ((st === 0 || (st === 1 && f.endYear[i] > y0)) && f.fame[i] >= 60) cand.famous.push(i);
        if (st === 0 && f.known[i] && f.deathAge[i] >= 95 && S.year - f.birthYear[i] >= 35 && f.marriages[i] > 0) cand.long.push(i);
        if (st === 0 && f.birthYear[i] >= 1 && S.year - f.birthYear[i] >= 25 && f.known[i]) cand.newworld.push(i);
      }
      const pick = (arr, salt) => (arr.length ? arr[Math.floor(hash(y1 * 7 + salt, arr.length) * arr.length)] : -1);
      cand.famous.sort((a, b) => f.fame[b] - f.fame[a]);
      const used = new Set();
      const add = (i, role) => { if (i >= 0 && !used.has(i)) { used.add(i); out.push({ id: i, role }); } };
      add(pick(cand.brief, 1), 'Uma vida breve');
      add(cand.famous.length ? cand.famous[Math.floor(hash(y1, 3) * Math.min(5, cand.famous.length))] : -1, 'Uma figura pública');
      add(pick(cand.long, 2), 'Uma vida longa');
      if (out.length < 3) add(pick(cand.newworld, 4), 'Nascido(a) depois da Revelação');
      return out.map((c) => Object.assign(c, Narrator.story(S, c.id), { person: PT.Sim.personSummary(S, c.id) }));
    },

    story(S, i) {
      const f = S.pop.f, Y = S.year;
      const fem = f.sex[i] === 0;
      const o = (m, w) => (fem ? w : m);
      const name = Ag.name(S, i), first = Ag.firstName(S, i);
      const life = S.log.forPerson(i);
      const parts = [];
      const by = f.birthYear[i];
      const mother = f.mother[i] >= 0 ? Ag.name(S, f.mother[i]) : null;
      parts.push(`${name} ${by < 0 ? `nasceu ${-by} anos antes da Revelação` : `${o('nasceu', 'nasceu')} no ano ${by}`}${mother ? `, ${o('filho', 'filha')} de ${mother}` : ''}${f.immigrant[i] ? ` e chegou ao país como ${o('imigrante', 'imigrante')}` : ''}.`);
      if (f.known[i]) {
        const ry = f.revealYear[i];
        const ageR = ry - by;
        parts.push(ry === 0 && ageR > 18 ? `Recebeu a previsão no Dia da Revelação, aos ${ageR} anos: morreria aos ${f.deathAge[i]}.` : `Aos 18 anos soube que morreria aos ${f.deathAge[i]}.`);
      } else if (!S.params.control && Y - by < 18) parts.push(`Ainda não completou 18 anos e não conhece a própria data.`);
      const st = f.strategy[i];
      if (st) parts.push(`Orientação de vida: ${D.strategies[st].name.toLowerCase()} — ${D.strategies[st].desc.toLowerCase()}`);
      const ev = (t) => life.filter((e) => e.type === t);
      const uni = ev(D.EV.UNI)[0]; if (uni) parts.push(`Entrou na universidade no ano ${uni.year}.`);
      const biz = ev(D.EV.BUSINESS); if (biz.length) parts.push(`Abriu ${biz.length > 1 ? biz.length + ' negócios' : 'um negócio'} (primeiro no ano ${biz[0].year})${ev(D.EV.BANKRUPT).length ? ', e conheceu a falência' : ''}.`);
      for (const m of ev(D.EV.MARRY).slice(0, 2)) {
        const j = m.arg;
        const sp = Ag.name(S, j);
        const known = f.status[j] === 1 ? `, que morreu aos ${f.deathAge[j]}` : f.known[j] ? `, que morrerá aos ${f.deathAge[j]}` : '';
        parts.push(`Casou-se no ano ${m.year} com ${sp}${known}.`);
      }
      const kids = ev(D.EV.CHILD);
      if (kids.length) parts.push(`Teve ${kids.length} ${kids.length > 1 ? 'filhos' : o('filho', 'filho')} (${kids.map((k) => 'ano ' + k.year).join(', ')}).`);
      if (ev(D.EV.DIVORCE).length) parts.push(`Divorciou-se no ano ${ev(D.EV.DIVORCE)[0].year}.`);
      if (ev(D.EV.WIDOW).length) parts.push(`Ficou ${o('viúvo', 'viúva')} no ano ${ev(D.EV.WIDOW)[0].year}.`);
      const disc = ev(D.EV.DISCLOSE)[0]; if (disc) parts.push(`Tornou pública a própria data no ano ${disc.year}.`);
      const found = ev(D.EV.FOUND)[0];
      if (found) parts.push(found.arg >= 100 ? `Liderou a fundação ${PT.Society.MOV_DEF[found.arg - 100].art === 'a' ? 'da' : 'do'} ${PT.Society.MOV_DEF[found.arg - 100].name} no ano ${found.year}.` : `Fundou ${S.religions[found.arg] ? S.religions[found.arg].name : 'um movimento'} no ano ${found.year}.`);
      const conv = ev(D.EV.CONVERT); if (conv.length && !found) parts.push(`Mudou de crença ${conv.length > 1 ? conv.length + ' vezes' : 'uma vez'}, a última para ${S.religions[conv[conv.length - 1].arg].name}.`);
      if (ev(D.EV.QUIT).length) parts.push(`Deixou de trabalhar por escolha no ano ${ev(D.EV.QUIT)[0].year}.`);
      if (ev(D.EV.CREDITDENIED).length) parts.push(`Teve crédito negado ${ev(D.EV.CREDITDENIED).length} vez(es).`);
      if (f.status[i] === 1) {
        const minors = S.pop.children(i).filter((c) => f.endYear[i] - f.birthYear[c] < 18 && f.birthYear[c] <= f.endYear[i]).length;
        parts.push(`Morreu no ano ${f.endYear[i]}, aos ${f.deathAge[i]} anos${minors ? `, deixando ${minors} ${minors > 1 ? 'filhos menores' : 'filho menor'}` : ''}.`);
      } else if (f.status[i] === 2) parts.push(`Emigrou no ano ${f.endYear[i]}.`);
      else if (f.known[i]) {
        const rem = f.deathAge[i] - (Y - by);
        parts.push(`Hoje, aos ${Y - by} anos, ${rem === 0 ? 'vive seu último ano' : `restam-lhe ${rem} anos`}. Ansiedade ${f.anxiety[i]}/100, bem-estar ${f.wellbeing[i]}/100.`);
      }
      return { name, text: parts.join(' ') };
    },

    /* Roteiro de um episódio cobrindo (y0, y1]. */
    episode(S, y0, y1) {
      const H = S.history.filter((h) => h.year >= y0 && h.year <= y1);
      if (H.length < 2) return null;
      const a = H[0], b = H[H.length - 1], win = H.slice(1);
      const evs = S.events.list.filter((e) => e.year > y0 && e.year <= y1 || (y0 === 0 && e.year === 0));
      const ct = Narrator.crossTabs(S);
      const ctrl = S.params.control;
      const seed = y1 * 31 + (S.params.seed + '').length;
      const scenes = [];
      const decade = Math.floor(y1 / 10);
      // 1. abertura
      const open = [];
      if (y0 === 0) {
        open.push(L('DADO', ctrl
          ? `Ano zero. ${ni(a.population)} pessoas. Neste experimento-controle ninguém recebe a data da própria morte: a mortalidade é idêntica, mas continua sendo uma incerteza.`
          : `Ano zero. Num único dia, ${ni(a.adults)} adultos recebem uma informação que nenhuma geração humana teve: a idade exata em que vão morrer.`));
        if (!ctrl && S.preRevelation) open.push(L('DADO', `Naquele dia, a ansiedade média dos adultos passou de ${nf(S.preRevelation.anxiety)} para ${nf(a.anxiety)} pontos, numa escala de 0 a 100.`));
      } else {
        open.push(L('DADO', choose([`Anos ${y0} a ${y1}.`, `Entre os anos ${y0} e ${y1}.`, `Chegamos ao ano ${y1}.`], seed) + ` A civilização tem agora ${ni(b.population)} habitantes${!ctrl ? `, e ${pc(b.knownShare, 0)} dos adultos conhecem a própria data` : ''}.`));
      }
      open.push(L('DADO', `Nesse período nasceram ${ni(sum(win, 'births'))} pessoas e morreram ${ni(sum(win, 'deaths'))}; chegaram ${ni(sum(win, 'immigrants'))} imigrantes e partiram ${ni(sum(win, 'emigrants'))}.`));
      scenes.push({ kind: 'title', heading: y0 === 0 ? (ctrl ? 'O mundo sem a data' : 'O Dia da Revelação') : `Anos ${y0}–${y1}`, sub: ctrl ? 'Grupo-controle' : `Década ${decade}`, lines: open });
      // 2. população
      const popL = [];
      popL.push(L('DADO', `A população ${trendWord(a.population, b.population, 0.01)}: de ${ni(a.population)} para ${ni(b.population)} habitantes (${pc(b.population / a.population - 1)}). A idade média passou de ${nf(a.meanAge)} para ${nf(b.meanAge)} anos.`));
      popL.push(L('DADO', `A fecundidade média do período foi de ${nf(avg(win, 'tfr'), 2)} filhos por mulher; o nível de reposição é cerca de 2,1.`));
      const bsp = sum(win, 'birthsToShortParents');
      if (!ctrl && bsp > 0) popL.push(L('DADO', `${ni(bsp)} crianças nasceram de pais que sabiam que não estariam vivos quando elas completassem 18 anos. Hoje, ${ni(b.minorsWithShortParent)} menores têm um pai ou uma mãe nessa situação.`));
      if (!ctrl) {
        const g = b.groups;
        if (!isNaN(g[0].kids40) && !isNaN(g[3].kids40)) popL.push(L('DADO', `Entre adultos de 40 a 64 anos, quem morrerá antes dos 50 tem em média ${nf(g[0].kids40, 2)} filhos; quem viverá 90 anos ou mais tem ${nf(g[3].kids40, 2)}.`));
        popL.push(L('INTERPRETAÇÃO', `No modelo, a data só altera a fecundidade por meio de uma preferência individual: o quanto cada pessoa quer ver os filhos chegarem à vida adulta. Parte dos que têm pouco tempo adia ou desiste; outra parte acelera. O saldo observado é resultado dessa mistura, não de uma regra única.`));
      }
      scenes.push({ kind: 'chart', chart: { type: 'line', title: 'População', keys: ['population'], from: 0, to: y1, mark: [y0, y1] }, lines: popL });
      scenes.push({ kind: 'pyramid', chart: { type: 'pyramid', a: a.pyramid, b: b.pyramid, ya: y0, yb: y1 }, lines: [L('DADO', `Pirâmide etária no ano ${y0} (contorno) e no ano ${y1} (preenchida).`)] });
      // 3. distribuição dos destinos
      if (!ctrl) {
        const dh = b.daHist; const tot = dh.reduce((x, y) => x + y, 0) || 1;
        const under50 = dh.slice(0, 10).reduce((x, y) => x + y, 0) / tot, over90 = dh.slice(18).reduce((x, y) => x + y, 0) / tot;
        const dl = [
          L('DADO', `Entre os adultos vivos que conhecem a data, ${pc(under50)} morrerão antes dos 50 anos e ${pc(over90)} passarão dos 90. A idade média de morte conhecida é ${nf(b.meanDestinyKnown)} anos.`),
          L('DADO', `${pc(b.disclosure)} deles tornaram a data pública${a.disclosure ? ` (eram ${pc(a.disclosure)} no ano ${y0})` : ''}.`),
          L('INTERPRETAÇÃO', `A distribuição dos destinos ao nascer é a mesma para todas as gerações; nenhuma política, riqueza ou medicina a altera. O que muda é quem está vivo: as vidas curtas saem cedo de cena, e a população adulta é sempre dominada por quem viverá muito.`),
        ];
        scenes.push({ kind: 'histogram', chart: { type: 'hist', data: b.daHist, title: 'Idade de morte conhecida — adultos vivos' }, lines: dl });
      }
      // 4. estratégias de vida
      const sb = b.strategies, sa = a.strategies;
      const order = sb.map((v, k) => [v, k]).filter(([, k]) => k > 0).sort((x, y) => y[0] - x[0]);
      const sl = [L('DADO', `As orientações de vida mais frequentes entre adultos são: ${order.slice(0, 3).map(([v, k]) => `${D.strategies[k].name.toLowerCase()} (${pc(v)})`).join(', ')}.`)];
      const big = order.map(([v, k]) => [v - sa[k], k]).sort((x, y) => Math.abs(y[0]) - Math.abs(x[0]))[0];
      if (big && Math.abs(big[0]) > 0.01 && y0 > 0) sl.push(L('DADO', `A maior mudança no período foi em "${D.strategies[big[1]].name}": ${pp(big[0])}.`));
      if (!ctrl) {
        const g0 = ct.stratByGroup[0], g3 = ct.stratByGroup[3];
        const top = (g) => g.shares.map((v, k) => [v, k]).filter(([, k]) => k > 0).sort((x, y) => y[0] - x[0])[0];
        if (g0.n > 50 && g3.n > 50) {
          const t0 = top(g0), t3 = top(g3);
          sl.push(L('DADO', `Entre quem morrerá antes dos 50, predomina "${D.strategies[t0[1]].name}" (${pc(t0[0])}); entre quem passará dos 90, "${D.strategies[t3[1]].name}" (${pc(t3[0])}).`));
        }
        if (!isNaN(ct.horizonDecisive)) sl.push(L('INTERPRETAÇÃO', `Um teste contrafactual dentro do modelo — recalcular a escolha de cada adulto sem o peso da data, mantendo personalidade, valores e família — mudaria a orientação de ${pc(ct.horizonDecisive)} das pessoas. Para as demais, o temperamento pesa mais que o calendário.`));
      }
      scenes.push({ kind: 'strategies', chart: { type: 'strategies', a: sa, b: sb, ya: y0, yb: y1, byGroup: ctrl ? null : ct.stratByGroup }, lines: sl });
      // 5. amor e família
      const fl = [
        L('DADO', `Taxa de casamentos: ${nf(avg(win, 'marriageRate'))} por mil adultos ao ano; divórcios: ${nf(avg(win, 'divorceRate'))} por mil. ${pc(b.marriedShare, 0)} dos adultos vivem em união.`),
      ];
      if (!isNaN(b.coupleDestinyCorr)) {
        fl.push(L('DADO', ctrl
          ? `Correlação entre as idades de morte dos casais formados no período, descontada a idade: ${nf(b.coupleDestinyCorr, 2)} — como ninguém conhece a data, esse valor serve de referência (deveria ficar perto de zero).`
          : `Entre ${ni(b.couplesKnown)} casais formados depois de ambos conhecerem a data, a correlação entre as idades de morte, descontada a idade de cada um, é ${nf(b.coupleDestinyCorr, 2)}.`));
        if (!ctrl && b.coupleDestinyCorr > 0.08) fl.push(L('INTERPRETAÇÃO', `Os casais tendem a se formar entre pessoas com destinos semelhantes. No modelo, isso acontece porque parte das pessoas pesa o horizonte do parceiro — por medo da viuvez, por querer criar filhos juntos ou por não querer deixar o outro só. É uma associação produzida por preferências individuais heterogêneas, não uma regra de pareamento.`));
      }
      const orph = sum(win, 'orphans');
      if (orph) fl.push(L('DADO', `${ni(orph)} crianças e adolescentes perderam pai ou mãe no período.`));
      scenes.push({ kind: 'chart', chart: { type: 'line', title: 'Casamentos e divórcios por mil adultos', keys: ['marriageRate', 'divorceRate'], from: 0, to: y1, mark: [y0, y1] }, lines: fl });
      // 6. economia
      const yrs = Math.max(1, b.year - a.year);
      const gpc = Math.pow(b.gdpPc / Math.max(1, a.gdpPc), 1 / yrs) - 1;
      const el = [
        L('DADO', `O PIB por habitante cresceu em média ${pc(gpc)} ao ano. Desemprego médio: ${pc(avg(win, 'unemployment'))}. As famílias pouparam ${pc(avg(win, 'savingRate'))} da renda disponível.`),
        L('DADO', `Desigualdade de riqueza (Gini): de ${nf(a.wealthGini, 3)} para ${nf(b.wealthGini, 3)}. Os 10% mais ricos detêm ${pc(b.top10)} do patrimônio.`),
        L('DADO', `Previdência pública: saldo de ${pc(b.pensionBalanceGdp)} do PIB; idade mínima de aposentadoria ${b.pensionAge} anos; contribuição de ${pc(b.pensionRate, 0)}.`),
      ];
      if (!ctrl) {
        const g = b.groups;
        if (!isNaN(g[0].investShare) && !isNaN(g[3].investShare)) el.push(L('DADO', `Quem viverá 90 anos ou mais mantém ${pc(g[3].investShare, 0)} do patrimônio em investimentos produtivos de longo prazo; quem morrerá antes dos 50, ${pc(g[0].investShare, 0)}.`));
        if (!isNaN(g[0].employment)) el.push(L('DADO', `Taxa de emprego (25–64 anos): ${pc(g[0].employment, 0)} entre quem morrerá antes dos 50, ${pc(g[3].employment, 0)} entre quem passará dos 90. ${b.discrimLost ? `Só no último ano, ${ni(b.discrimLost)} contratações deixaram de acontecer por causa de uma data revelada.` : ''}`));
        el.push(L('INTERPRETAÇÃO', `Quando cada pessoa sabe exatamente quanto tempo tem, o planejamento financeiro deixa de precisar de margem para a incerteza. No modelo, isso reduz a poupança de precaução de quem sabe que viverá pouco e concentra o investimento de longo prazo em quem viverá muito.`));
      } else el.push(L('INTERPRETAÇÃO', `Sem a data, todos planejam com uma margem de segurança para o caso de viverem mais do que o esperado. Compare a taxa de poupança deste controle com a do tratamento na aba Experimentos.`));
      if (!ctrl && !b.insuranceActive) el.push(L('DADO', `O seguro de vida tradicional não existe mais: ${S.econ.ins.collapsed >= 0 ? `o mercado colapsou no ano ${S.econ.ins.collapsed}` : 'a lei tornou o preço individual'}.`));
      for (const e of evs.filter((e) => e.cat === 'economia' && !e.minor).slice(0, 3)) el.push(L('EVENTO', `Ano ${e.year}: ${e.title}.`));
      scenes.push({ kind: 'chart', chart: { type: 'line', title: 'PIB por habitante', keys: ['gdpPc'], from: 0, to: y1, mark: [y0, y1] }, lines: el.slice(0, 4) });
      scenes.push({ kind: 'chart', chart: { type: 'line', title: 'Desigualdade de riqueza (Gini) e desemprego', keys: ['wealthGini', 'unemployment'], from: 0, to: y1, mark: [y0, y1] }, lines: el.slice(4) });
      // 7. mente
      const ml = [L('DADO', `Ansiedade média dos adultos: ${nf(b.anxiety)} (era ${nf(a.anxiety)}). ${pc(b.highAnxiety)} vivem com ansiedade alta. Bem-estar médio: ${nf(b.wellbeing)}; sentido de vida: ${nf(b.meaning)}; confiança nas instituições: ${nf(b.trust)}.`)];
      if (!ctrl) {
        const g = b.groups;
        ml.push(L('DADO', `Ansiedade média por destino (25–64 anos): ${g.map((x) => `${x.name.toLowerCase()} ${nf(x.anxiety, 0)}`).join('; ')}.`));
        ml.push(L('INTERPRETAÇÃO', choose([
          `No modelo, a ansiedade cresce com a proximidade da data e com o neuroticismo, e é amortecida por vínculos e sentido. A data em si não determina o sofrimento: pessoas com o mesmo destino divergem conforme o temperamento e a rede de apoio.`,
          `A data conhecida não produz um único estado de espírito. A distribuição da ansiedade dentro de cada grupo de destino é mais larga do que a diferença entre os grupos.`,
        ], seed)));
      }
      scenes.push({ kind: 'chart', chart: { type: 'line', title: 'Ansiedade, bem-estar e confiança (0–100)', keys: ['anxiety', 'wellbeing', 'trust'], from: 0, to: y1, mark: [y0, y1] }, lines: ml });
      // 8. fé
      const rl = [L('DADO', `Pessoas com alguma religião: ${pc(b.religiousShare)} dos adultos (eram ${pc(a.religiousShare)}). Religiosidade média: ${nf(b.religiosity)}.`)];
      const newR = S.religions.filter((r) => r.founded !== undefined && r.founded !== null);
      for (const r of newR) { const k = S.religions.indexOf(r); rl.push(L('DADO', `${r.name} (fundado(a) no ano ${r.founded}) reúne ${pc(b.religionShares[k] || 0)} dos adultos. Doutrina: "${r.doctrine}".`)); }
      if (!isNaN(ct.relig.hiAnx) && !isNaN(ct.relig.loAnx)) {
        rl.push(L('DADO', `Ansiedade média entre os muito religiosos: ${nf(ct.relig.hiAnx)}; entre os pouco ou nada religiosos: ${nf(ct.relig.loAnx)}. O neuroticismo médio dos dois grupos é ${nf(ct.relig.hiNeuro, 0)} e ${nf(ct.relig.loNeuro, 0)}.`));
        rl.push(L('INTERPRETAÇÃO', `Essa diferença é uma associação. No modelo, o efeito da fé sobre a ansiedade varia de pessoa para pessoa (para umas acalma, para outras agrava) e seu valor médio é um parâmetro (${nf(S.params.religAnxietyMean, 2)}). Além disso, quem busca a religião não é uma amostra aleatória da população.`));
      }
      for (const e of evs.filter((e) => e.cat === 'religiao' && !e.minor).slice(0, 2)) rl.push(L('EVENTO', `Ano ${e.year}: ${e.title}.`));
      scenes.push({ kind: 'religion', chart: { type: 'religion', from: 0, to: y1, names: S.religions.map((r) => r.name) }, lines: rl });
      // 9. política
      const pl = [];
      const polEv = evs.filter((e) => e.cat === 'politica' && !e.minor);
      for (const e of polEv.slice(0, 6)) pl.push(L('EVENTO', `Ano ${e.year}: ${e.title}. ${e.text}`));
      if (!pl.length) pl.push(L('DADO', 'Nenhuma lei, movimento ou mudança de governo relevante no período.'));
      const gov = S.politics.parties[S.politics.gov];
      pl.push(L('DADO', `Governo atual: ${gov.name} (${gov.seats} de 100 cadeiras).`));
      if (!ctrl) {
        const mv = b.movements;
        pl.push(L('DADO', `Movimentos: Tempo Breve ${ni(mv.short)} membros; Liga dos Longevos ${ni(mv.long)}; Privacidade Temporal ${ni(mv.privacy)}.`));
        if (polEv.some((e) => e.law)) pl.push(L('INTERPRETAÇÃO', `As votações refletem o interesse de cada eleitor calculado com o próprio horizonte. Uma reforma que adia a aposentadoria pesa pouco para quem sabe que não chegará a ela — e muito para quem sabe que viverá 30 anos aposentado.`));
      }
      scenes.push({ kind: 'politics', chart: { type: 'seats', parties: S.politics.parties.map((p) => ({ short: p.short, name: p.name, seats: p.seats, group: p.group, populist: p.populist })) }, lines: pl });
      // 10. personagens
      const chars = Narrator.pickCharacters(S, y0, y1);
      if (chars.length) scenes.push({ kind: 'people', people: chars, lines: chars.map((c) => L('DADO', `${c.role}. ${c.text}`)) });
      // 11. reflexão
      const refl = [];
      if (!ctrl && b.uniEntryShort != null && !isNaN(b.uniEntryShort) && !isNaN(b.uniEntryLong)) refl.push(L('DADO', `Aos 18 anos, ${pc(b.uniEntryShort, 0)} dos que morrerão antes dos 50 entram no ensino superior, contra ${pc(b.uniEntryLong, 0)} dos que viverão 80 anos ou mais.`));
      refl.push(L('INTERPRETAÇÃO', ctrl
        ? 'Este é o mundo de referência: as mesmas pessoas, as mesmas regras, sem a data. Só a comparação com o tratamento permite separar o efeito do conhecimento da morte das demais forças da simulação.'
        : choose([
          'A pergunta do experimento continua aberta: a data muda o que as pessoas fazem, mas raramente da mesma forma. O que emerge não é uma sociedade de hedonistas nem de ascetas, e sim uma reorganização silenciosa — de quem casa com quem, de quem poupa, de quem estuda, de quem vota em quê.',
          'O tempo virou uma informação privada com valor econômico, afetivo e político. Cada instituição que dependia da incerteza — o seguro, o crédito, a aposentadoria — precisou decidir se exigiria saber a data ou se aceitaria não saber.',
          'Talvez a maior mudança seja esta: a morte deixou de ser um risco compartilhado e passou a ser um fato individual. O que antes unia todos sob a mesma incerteza agora separa as pessoas em horizontes.',
        ], seed)));
      refl.push(L('HIPÓTESE', choose(HYPOTHESES, seed + 1)));
      refl.push(L('HIPÓTESE', choose(HYPOTHESES, seed + 5)));
      scenes.push({ kind: 'title', heading: 'Reflexão', sub: `Anos ${y0}–${y1}`, lines: refl.filter((l, k, arr) => arr.findIndex((m) => m.text === l.text) === k) });
      return { id: `ep-${y0}-${y1}`, from: y0, to: y1, title: y0 === 0 ? `Episódio 1 — ${ctrl ? 'O mundo sem a data' : 'O Dia da Revelação'}` : `Anos ${y0} a ${y1}`, control: ctrl, scenes };
    },
  };
  PT.Narrator = Narrator;
})(globalThis.PT = globalThis.PT || {});
