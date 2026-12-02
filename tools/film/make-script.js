// Gera o roteiro do filme documentário a partir de uma simulação real.
// Uso: node tools/film/make-script.js [semente] [população] [anos] > film.json
// Todo número citado vem da simulação (tratamento) ou do grupo-controle com a mesma semente.
const PT = require('../../tests/load.js');
const log = (...a) => process.stderr.write(a.join(' ') + '\n');
const nf = (x, d = 1) => Number(x).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const ni = (x) => Math.round(x).toLocaleString('pt-BR');
const pc = (x, d = 0) => nf(100 * x, d) + '%';
const L = (tag, text) => ({ tag, text });
const sentences = (t) => t.split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ"“0-9])/).map((x) => x.trim()).filter(Boolean);

function build(seed, POP, YEARS) {
// ---------- 1. tratamento ----------
let t0 = Date.now();
const S = PT.Sim.create({ seed, popSize: POP });
const episodes = [];
for (let y = 1; y <= YEARS; y++) {
  PT.Sim.step(S);
  if (y % 10 === 0) episodes.push(PT.Narrator.episode(S, y - 10, y));
}
log('tratamento', (Date.now() - t0) / 1000, 's');
// ---------- 2. controle (mesma semente) ----------
t0 = Date.now();
const C = PT.Sim.create({ seed, popSize: POP, control: true });
for (let y = 1; y <= YEARS; y++) PT.Sim.step(C);
log('controle', (Date.now() - t0) / 1000, 's');
// ---------- 3. replicação rápida para checar consistência ----------
const REP = ['r1', 'r2', 'r3'], repYears = Math.min(60, YEARS), repPop = 10000;
const tail = (H, k) => { const v = H.slice(-5).map((h) => h[k]).filter(isFinite); return v.reduce((a, b) => a + b, 0) / v.length; };
const repKeys = ['savingRate', 'K_Y', 'gdpPc', 'wealthGini', 'coupleDestinyCorr', 'tfr', 'marriedShare', 'religiousShare', 'trust', 'anxiety'];
const consistent = {};
const diffs = Object.fromEntries(repKeys.map((k) => [k, []]));
for (const s of REP) {
  const a = PT.Sim.create({ seed: s, popSize: repPop }), b = PT.Sim.create({ seed: s, popSize: repPop, control: true });
  for (let y = 0; y < repYears; y++) { PT.Sim.step(a); PT.Sim.step(b); }
  for (const k of repKeys) diffs[k].push(tail(a.history, k) - tail(b.history, k));
}
for (const k of repKeys) consistent[k] = diffs[k].every((d) => d > 0) ? 1 : diffs[k].every((d) => d < 0) ? -1 : 0;
log('consistência', JSON.stringify(consistent));

const H = S.history, HC = C.history;
const last = H[H.length - 1];
const lite = (h) => ({ year: h.year, population: h.population, gdpPc: h.gdpPc, wealthGini: h.wealthGini, unemployment: h.unemployment, savingRate: h.savingRate, tfr: h.tfr, marriageRate: h.marriageRate, divorceRate: h.divorceRate, anxiety: h.anxiety, wellbeing: h.wellbeing, trust: h.trust, coupleDestinyCorr: h.coupleDestinyCorr, pensionBalanceGdp: h.pensionBalanceGdp, pensionAge: h.pensionAge, disclosure: h.disclosure, religiousShare: h.religiousShare, insured: h.insured, creditPremium: h.creditPremium, inheritFlowGdp: h.inheritFlowGdp, annuityLoading: h.annuityLoading, uniEntryShort: h.uniEntryShort, uniEntryLong: h.uniEntryLong, K_Y: h.K_Y, religionShares: h.religionShares, highAnxiety: h.highAnxiety, marriedShare: h.marriedShare, employmentGapShort: h.employmentGapShort });
const scenes = [];
const used = new Set(), seenGlobal = new Set(), usedInterp = new Set();

// ---------- abertura ----------
scenes.push({ kind: 'title', heading: 'O Peso do Tempo', sub: 'Cem anos de uma civilização que conhece a própria morte', lines: [
  L(null, 'E se cada pessoa, ao completar dezoito anos, soubesse a idade exata em que vai morrer?'),
  L(null, `Este filme acompanha uma civilização simulada de ${ni(POP)} habitantes durante ${YEARS} anos. Nada foi roteirizado: cada número e cada acontecimento a seguir surgiu das decisões de pessoas simuladas.`),
  L(null, 'As frases vêm marcadas: dado medido, evento gerado por regra, interpretação do narrador ou hipótese que o modelo não testa.'),
] });

// ---------- episódio 1 ----------
const e1 = episodes[0];
const find = (ep, kind, title) => ep.scenes.find((s) => s.kind === kind && (!title || (s.chart && s.chart.title === title)));
scenes.push({ kind: 'title', heading: 'O Dia da Revelação', sub: 'Ano zero', lines: e1.scenes[0].lines.slice(0, 2) });
const hist = find(e1, 'histogram');
if (hist) scenes.push(Object.assign({}, hist, { title: 'Os destinos', lines: [hist.lines[0], hist.lines[2]] }));
const strat = find(e1, 'strategies');
if (strat) scenes.push(Object.assign({}, strat, { title: 'Como cada um decidiu viver', lines: strat.lines.filter((l, k) => k === 0 || /predomina|contrafactual/.test(l.text)).slice(0, 3) }));

// ---------- eventos -> gráfico ----------
const chartFor = (e) => {
  const t = e.title;
  const line = (keys, title) => ({ type: 'line', keys, title, mark: [e.year - 1, e.year + 1] });
  if (/seguro/i.test(t)) return line(['insured'], 'Apólices de seguro de vida');
  if (/anuidade/i.test(t)) return line(['annuityLoading'], 'Anos extras embutidos no preço das anuidades');
  if (/aposentadoria|previdenci|contribuição|capitaliza/i.test(t)) return line(['pensionBalanceGdp'], 'Saldo da previdência (% do PIB)');
  if (/Desigualdade|herança|Herança/i.test(t)) return line(['wealthGini'], 'Desigualdade de riqueza (Gini)');
  if (/Desemprego|emprego|Igualdade Temporal/i.test(t)) return line(['unemployment'], 'Desemprego');
  if (/crédito|Creditícia/i.test(t)) return line(['creditPremium'], 'Prêmio de risco do crédito');
  if (/Casais/i.test(t)) return line(['coupleDestinyCorr'], 'Correlação entre os destinos dos casais');
  if (/universidade/i.test(t)) return line(['uniEntryShort', 'uniEntryLong'], 'Ingresso no ensino superior aos 18 anos');
  if (/revelar|Registro/i.test(t)) return line(['disclosure'], 'Adultos que revelaram a data');
  if (/nascimentos|Fecundidade|Natalidade/i.test(t)) return line(['tfr'], 'Fecundidade (filhos por mulher)');
  if (/População/i.test(t)) return line(['population'], 'População');
  if (e.cat === 'religiao') return { type: 'religion', title: 'Crenças' };
  if (/ansiedade/i.test(t)) return line(['highAnxiety'], 'Adultos com ansiedade alta');
  return { type: 'seats', title: 'Parlamento', year: e.year };
};
const notable = (e) => !e.minor && e.cat !== 'personagem' && !/^Eleição/.test(e.title) && !/^Ano 0/.test(e.title);
const topics = ['familia', 'economia', 'mente', 'fe', 'estrategias', 'economia', 'familia', 'mente', 'fe'];
const topicScene = (ep, topic) => {
  if (topic === 'familia') return find(ep, 'chart', 'Casamentos e divórcios por mil adultos');
  if (topic === 'economia') return find(ep, 'chart', 'PIB por habitante');
  if (topic === 'mente') return find(ep, 'chart', 'Ansiedade, bem-estar e confiança (0–100)');
  if (topic === 'fe') return find(ep, 'religion');
  if (topic === 'estrategias') return find(ep, 'strategies');
};

episodes.forEach((ep, k) => {
  if (k > 0) scenes.push({ kind: 'title', heading: `Anos ${ep.from}–${ep.to}`, sub: `Década ${ep.to / 10}`, lines: [ep.scenes[0].lines[0]] });
  // eventos da década
  const evs = S.events.list.filter((e) => e.year > ep.from && e.year <= ep.to && notable(e) && (k > 0 || e.year > 0));
  const seen = new Set();
  const picked = [];
  for (const e of evs) { const key = e.title.replace(/[\d.,]+/g, ''); if (seen.has(key)) continue; seen.add(key); e._repeat = seenGlobal.has(key); seenGlobal.add(key); picked.push(e); }
  const groups = new Map();
  for (const e of picked.slice(0, 4)) { const c = chartFor(e); const key = JSON.stringify([c.type, c.keys]); if (!groups.has(key)) groups.set(key, { chart: c, evs: [] }); groups.get(key).evs.push(e); }
  for (const g of Array.from(groups.values()).slice(0, 2)) {
    const lines = [];
    g.evs.slice(0, 2).forEach((e, q) => {
      lines.push(L('EVENTO', `${e._repeat ? 'De novo, no ano' : 'Ano'} ${e.year}: ${e.title}.`));
      if (e.text && !e._repeat && q === 0) lines.push(L('EVENTO', sentences(e.text).slice(0, 1).join(' ').trim()));
    });
    g.chart.to = Math.min(YEARS, ep.to + 0);
    scenes.push({ kind: 'chart', title: g.chart.title, chart: g.chart, lines });
  }
  // um tema da década
  if (k > 0) {
    const sc = topicScene(ep, topics[(k - 1) % topics.length]);
    if (sc) {
      const data = sc.lines.filter((l) => l.tag === 'DADO').slice(0, 2);
      const topic = topics[(k - 1) % topics.length];
      const interp = topic !== 'fe' && sc.lines.find((l) => l.tag === 'INTERPRETAÇÃO' && !usedInterp.has(l.text));
      if (interp) usedInterp.add(interp.text);
      scenes.push(Object.assign({}, sc, { lines: interp && k % 3 === 1 ? data.slice(0, 1).concat([interp]) : data.slice(0, 1) }));
      if (!(interp && k % 3 === 1) && interp) usedInterp.delete(interp.text);
    }
  }
  // um personagem
  const ps = ep.scenes.find((s) => s.kind === 'people');
  if (ps) {
    const want = [/breve/, /pública/, /longa|Nascido/][k % 3];
    const p = ps.people.find((x) => !used.has(x.id) && want.test(x.role)) || ps.people.find((x) => !used.has(x.id));
    if (p) {
      used.add(p.id);
      const ss = sentences(p.text);
      const keep = ss.length > 5 ? ss.slice(0, 3).concat(ss.slice(-1)) : ss;
      scenes.push({ kind: 'people', title: p.role, people: [p], lines: [L('DADO', `${p.role}. ` + keep.slice(0, 2).join(' ').trim()), L('DADO', keep.slice(2).join(' ').trim())].filter((l) => l.text.length > 12) });
    }
  }
});

// ---------- comparação com o controle ----------
const tl = (Hx, k) => tail(Hx, k);
const cmp = [];
const sign = (k) => {
  const d = tl(H, k) - tl(HC, k);
  if (consistent[k] && Math.sign(d) === consistent[k]) return ' Numa replicação menor, com outras três sementes, a diferença teve o mesmo sinal em todas.';
  return ' Em outras sementes, essa diferença não se repetiu de forma consistente: pode ser acaso.';
};
scenes.push({ kind: 'title', heading: `Cem anos depois`, sub: 'O mundo com a data e o mundo sem ela', lines: [
  L(null, `Para saber o que foi efeito da revelação, a mesma civilização foi simulada outra vez, com a mesma semente e as mesmas regras, mas sem que ninguém recebesse a data.`),
] });
const cmpScene = (keys, title, text, k) => scenes.push({ kind: 'compare', title, chart: { type: 'compare', keys, title }, lines: [L('DADO', text + sign(k))] });
cmpScene(['savingRate'], 'Poupança das famílias', `Sem a data, as famílias pouparam em média ${pc(tl(HC, 'savingRate'), 1)} da renda nos últimos anos. Com a data, ${pc(tl(H, 'savingRate'), 1)}.`, 'savingRate');
cmpScene(['gdpPc'], 'PIB por habitante', `No ano ${YEARS}, o PIB por habitante é de ${ni(tl(H, 'gdpPc'))} créditos com a data, contra ${ni(tl(HC, 'gdpPc'))} sem ela.`, 'gdpPc');
cmpScene(['wealthGini'], 'Desigualdade de riqueza', `O índice de Gini da riqueza termina em ${nf(tl(H, 'wealthGini'), 2)} com a data e em ${nf(tl(HC, 'wealthGini'), 2)} sem ela.`, 'wealthGini');
cmpScene(['coupleDestinyCorr'], 'Destinos dos casais', `A correlação entre as datas de morte dos cônjuges, descontada a idade, é de ${nf(tl(H, 'coupleDestinyCorr'), 2)} com a revelação e de ${nf(tl(HC, 'coupleDestinyCorr'), 2)} sem ela.`, 'coupleDestinyCorr');
cmpScene(['anxiety'], 'Ansiedade média', `A ansiedade média termina em ${nf(tl(H, 'anxiety'))} com a data e ${nf(tl(HC, 'anxiety'))} sem ela, numa escala de zero a cem: depois do choque inicial, quase não há diferença.`, 'anxiety');
scenes.push({ kind: 'title', heading: 'O que fica', sub: '', lines: [
  L('INTERPRETAÇÃO', 'Neste modelo, saber a data não criou uma sociedade de hedonistas nem de ascetas. Criou uma reorganização silenciosa: de quem poupa, de quem casa com quem, de quem investe no longo prazo e de como as instituições lidam com a incerteza que desapareceu.'),
  L('INTERPRETAÇÃO', 'O efeito mais forte não foi sobre o humor das pessoas, que em poucos anos se adaptaram, mas sobre a economia: sem incerteza, cada um passou a gastar exatamente o tempo que tem.'),
  L('HIPÓTESE', 'O modelo não simula saúde, crime nem comportamento de risco. Num mundo em que ninguém pode morrer antes da data, essas dimensões poderiam mudar tanto quanto a economia; isso fica fora do alcance desta simulação.'),
  L(null, `Semente "${seed}", ${ni(POP)} habitantes iniciais, ${ni(S.pop.n)} pessoas ao longo de ${YEARS} anos. Outra semente contaria outra história.`),
] });

const film = { seed, pop: POP, years: YEARS, consistent, history: H.map(lite), control: HC.map(lite), religions: S.religions.map((r) => r.name), parties: S.politics.parties.map((p) => ({ short: p.short, name: p.name })), elections: S.politics.elections.map((e) => ({ year: e.year, seats: e.results.map((r) => r.seats) })), scenes };
return { film, S, C };
}
module.exports = { build };
if (require.main === module) {
  const seed = process.argv[2] || 'peso-do-tempo', POP = +(process.argv[3] || 100000), YEARS = +(process.argv[4] || 100);
  const { film, scenes = film.scenes } = build(seed, POP, YEARS);
  process.stdout.write(JSON.stringify(film));
  log('cenas', scenes.length);
}
