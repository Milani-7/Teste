// Roteiro do filme "A Avaliação": roda a simulação, gera quadros por ano e falas ancoradas em anos.
// Uso: node avaliacao/build.js <semente> <pasta>        -> frames.json e cues.json
//      node avaliacao/build.js schedule <pasta>         -> film.json e narration.wav (após tts.py)
const fs = require('fs'), path = require('path');
require('../js/core/rng.js'); require('../js/core/data.js');
const Sim = require('./sim.js');
const log = (...a) => process.stderr.write(a.join(' ') + '\n');
const pc = (x) => Math.round(100 * x) + '%';
const ni = (x) => Math.round(x).toLocaleString('pt-BR');
const L = (tag, text) => ({ tag, text });
const I = Sim.INTERP;

if (process.argv[2] !== 'schedule') {
  const seed = process.argv[2] || 'mundo-20', out = process.argv[3];
  fs.mkdirSync(out, { recursive: true });
  const S = new Sim(seed);
  const frames = [];
  const frameOf = () => {
    const Y = S.year;
    const agents = [];
    for (const p of S.people) {
      if (!p.alive && p.dy !== Y) continue;
      if (!p.alive && p.dy === Y && !p.ev.length) continue;
      agents.push({ id: p.id, n: p.n, home: p.home, prof: p.prof, age: Y - p.by, sex: p.sex, s: p.s, interp: p.interp, rel: p.rel, sp: p.spouse, ev: p.ev.slice() });
    }
    const h = S.history[S.history.length - 1];
    const gw0 = S.nations.reduce((a, n) => a + n.gdp0, 0);
    return {
      year: Y, agents,
      nations: S.nations.map((n, k) => ({ war: n.war, warDamage: n.warDamage, lastEnemy: (S.wars.filter((w) => w.a === k || w.b === k).slice(-1)[0] || {}).a === k ? (S.wars.filter((w) => w.a === k || w.b === k).slice(-1)[0] || {}).b : (S.wars.filter((w) => w.a === k || w.b === k).slice(-1)[0] || {}).a, forest: n.forest, pop: h.nations[k].pop, M: n.M, sciRatio: n.sci / n.gdp0, temples: n.temples, bolsa: n.bolsa, gdpRatio: n.gdp / n.gdp0, regime: n.regime, leader: S.people[n.leader] ? S.name(S.people[n.leader]) : '—', believe: h.nations[k].believe, top: h.nations[k].interp.indexOf(Math.max(...h.nations[k].interp)), member: h.nations[k].member })),
      bridges: Object.assign({}, S.bridges), councilFounded: S.council.dissolved < 0 ? S.council.founded : -1, projects: S.council.dissolved < 0 ? S.council.projects.slice() : S.council.projects.filter((p) => p !== 'pontes'),
      newFaith: S.newFaith, graves: S.graves.map((g) => g.length), wars: S.wars.filter((w) => w.end < 0 || w.end === Y).map((w) => ({ a: w.a, b: w.b })), sighted: S.sighted,
      hud: { pop: h.pop, believe: h.believe, interp: h.interp, wars: h.wars, warDeaths: h.warDeaths, council: h.council, invest: h.invest, bolsa: h.bolsa, gdp: h.gdp / h.gdp0, faith: h.faith, forest: h.forest },
    };
  };
  frames.push(frameOf());
  for (let y = 1; y <= 100; y++) { S.step(); frames.push(frameOf()); }
  const H = S.history;
  // ---------- comparação com 30 mundos ----------
  const survey = { APROVADA: 0, 'EM OBSERVAÇÃO': 0, REPROVADA: 0 };
  let dipThenRise = 0, councils = 0, warsAvg = 0;
  for (let k = 0; k < 30; k++) {
    const X = new Sim('mundo-' + k); for (let y = 0; y < 100; y++) X.step();
    survey[X.result.verdict]++;
    const b = X.history.map((h) => h.believe); const peak1 = Math.max(...b.slice(1, 16)); const minMid = Math.min(...b.slice(16, 70));
    if (minMid < peak1 - 0.05 && b[100] > peak1) dipThenRise++;
    if (X.council.founded >= 0) councils++;
    warsAvg += X.wars.length / 30;
  }
  log('levantamento', JSON.stringify(survey), 'queda-e-subida', dipThenRise, 'conselhos', councils);

  // ---------- falas ----------
  const cues = [];
  const cue = (anchor, lines, extra) => cues.push(Object.assign({ anchor, lines }, extra || {}));
  const N = S.nations, h0 = H[0];
  const nm = (k) => N[k].name;
  cue('intro', [
    L(null, 'Eu enviei uma única mensagem para mil pessoas, espalhadas por quatro países: "Em cem anos, a humanidade será avaliada."'),
    L(null, 'Não disse por quem. Não disse por quais critérios. Não disse o que acontece depois.'),
    L(null, 'Depois, deixei o tempo correr e observei o que elas fizeram com essa frase.'),
    L(null, 'Nada aqui foi roteirizado. Cada decisão saiu das pessoas simuladas, e os critérios verdadeiros da avaliação foram sorteados no início e escondidos de todos até o último dia.'),
  ], { overlay: { type: 'title', heading: 'A AVALIAÇÃO', sub: '1.000 pessoas · 4 nações · 100 anos' } });
  const ldr = (k) => frames[0].nations[k].leader;
  const gdpRank = [0, 1, 2, 3].sort((a, b) => N[b].gdp0 / H[0].nations[b].pop - N[a].gdp0 / H[0].nations[a].pop);
  cue('intro', [
    L('DADO', `${nm(0)}, uma democracia, é o país mais rico por habitante e o que mais aposta em ciência.`),
    L('DADO', `${nm(1)} é governado por ${ldr(1)}, sem eleições, e tem o maior exército do mundo.`),
    L('DADO', `${nm(2)} é o mais pobre e o mais religioso. ${nm(3)} é um país de comerciantes.`),
  ], { overlay: { type: 'nations' } });
  cue(0, [
    L('DADO', `No dia da mensagem, só ${pc(h0.believe)} dos adultos acreditaram que ela era real.`),
    L('DADO', `Em ${nm(0)}, ${pc(h0.nations[0].believe)}; em ${nm(1)}, ${pc(h0.nations[1].believe)}; em ${nm(2)}, ${pc(h0.nations[2].believe)}; em ${nm(3)}, ${pc(h0.nations[3].believe)}.`),
    L('DADO', `E os que acreditaram não concordavam sobre o que seria avaliado: ${I.map((x, k) => `${pc(h0.interp[k])} disseram ${x.name.toLowerCase()}`).join(', ')}.`),
    L('INTERPRETAÇÃO', 'A cor da roupa de cada pessoa mostra o que ela acha que será julgado. Quem está de cinza não acredita, ou ainda não decidiu.'),
  ], { caption: `${pc(h0.believe)} ACREDITAM`, overlay: { type: 'legend' } });
  // personagens
  const chars = [];
  const founder = S.founder != null ? S.people[S.founder] : null;
  const soldier = S.people.filter((p) => p.cause === 'guerra' && p.prof === 5 && p.dy - p.by < 35).sort((a, b) => a.dy - b.dy)[0];
  const child = S.people.filter((p) => p.by === 1 && p.alive).sort((a, b) => b.fame - a.fame)[0] || S.people.filter((p) => p.by >= 1 && p.by <= 3 && p.alive)[0];
  const scientist = S.confirmed >= 0 ? S.people.filter((p) => p.prof === 4 && (p.alive || p.dy >= S.confirmed) && S.confirmed - p.by >= 30 && S.confirmed - p.by <= 60).sort((a, b) => b.fame - a.fame)[0] : null;
  const born1 = child ? child.by : 1;
  if (child) chars.push(child.id);
  if (child) cue(born1, [L('DADO', `No ano ${born1}, em ${nm(child.n)}, nasce ${S.name(child)}. ${child.sex ? 'Ele' : 'Ela'} nunca viveu num mundo sem a mensagem. Vamos acompanhá-${child.sex ? 'lo' : 'la'}.`)], { focus: child.id });
  // eventos ao longo do século
  const used = new Set();
  let bolsaSaid = 0, liderSaid = 0;
  for (const e of S.events) {
    const Y = e.year;
    if (Y === 0 || e.kind === 'avaliacao') continue;
    const d = e.data || {};
    if (d.minor) continue;
    if (e.kind === 'guerra') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title.replace('GUERRA: ', '')}.`), L('EVENTO', e.text)], { caption: 'GUERRA' });
    else if (e.kind === 'paz') { const v = ['', ' Nenhum dos lados ganhou território; os dois perderam gente.', ' Os mortos são enterrados nos cemitérios das duas nações.', ' A tensão cai, mas não desaparece.']; cue(Y, [L('EVENTO', `${e.title}. ${d.anos} anos de conflito e ${d.mortos} mortos.${v[(Y + d.mortos) % v.length]}`)]); }
    else if (e.kind === 'religiao') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}.`), L('EVENTO', e.text)], { caption: 'OS AVALIADOS', focus: founder ? founder.id : null });
    else if (e.kind === 'ceticos') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}.`), L('DADO', e.text)], { caption: `${Math.round(100 * d.ceticos)}% NÃO ACREDITAM` });
    else if (e.kind === 'conselho') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}.`), L('EVENTO', e.text)], { caption: 'CONSELHO DA TERRA' });
    else if (e.kind === 'conselho-fim') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}.`), L('EVENTO', e.text)], { caption: 'O CONSELHO ACABA' });
    else if (e.kind === 'projeto') cue(Y, [L('EVENTO', `${e.title}. ${e.text}`)]);
    else if (e.kind === 'confirmacao') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}.`), L('EVENTO', e.text)].concat(scientist ? [L('DADO', `Entre os cientistas de ${nm(scientist.n)} estava ${S.name(scientist)}, ${S.confirmed - scientist.by} anos.`)] : []), { caption: 'O SINAL É REAL', focus: scientist ? scientist.id : null });
    else if (e.kind === 'avistamento') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}.`), L('EVENTO', e.text)], { caption: 'ALGO SE APROXIMA' });
    else if (e.kind === 'crenca') cue(Y, [L('DADO', `Ano ${Y}. ${e.text}`)], { caption: e.title });
    else if (e.kind === 'geracao') cue(Y, [L('DADO', `Ano ${Y}. ${e.title}. ${e.text}`)]);
    else if (e.kind === 'revolucao' || e.kind === 'golpe') cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}. ${e.text}`)], { caption: e.kind === 'golpe' ? 'GOLPE' : 'REVOLUÇÃO' });
    else if (e.kind === 'bolsa' && bolsaSaid < 2 && !S.events.some((x) => x.kind === 'guerra' && Math.abs(x.year - Y) <= 1)) { bolsaSaid++; cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}. ${e.text}`)]); }
    else if (e.kind === 'lider' && liderSaid < 1) { liderSaid++; cue(Y, [L('EVENTO', `Ano ${Y}. ${e.title}. ${e.text}`)]); }
    else if (e.kind === 'contagem') cue(Y, Y % 10 === 0 ? [] : [L('DADO', `${d.faltam === 1 ? 'Falta 1 ano' : `Faltam ${d.faltam} anos`}. ${pc(H[Y].believe)} dos adultos acreditam na mensagem.`)], { caption: e.title });
  }
  if (soldier) cue(soldier.dy, [L('DADO', `Entre os mortos está ${S.name(soldier)}, que servia no exército de ${nm(soldier.n)}, ${soldier.dy - soldier.by} anos. Nasceu ${soldier.by > 0 ? `no ano ${soldier.by}, depois da mensagem` : `${-soldier.by} anos antes da mensagem`}.`)], { focus: soldier.id });
  // balanços de década
  for (let y = 10; y <= 90; y += 10) {
    const h = H[y], p = H[y - 10];
    const top = h.interp.indexOf(Math.max(...h.interp));
    const hasB = S.events.some((e) => e.kind === 'crenca' && e.year === y);
    const lines = hasB ? [] : [L('DADO', `Ano ${y}. ${pc(h.believe)} acreditam${h.believe > p.believe + 0.04 ? ', mais do que dez anos antes' : h.believe < p.believe - 0.04 ? ', menos do que dez anos antes' : ''}. Entre eles, a ideia mais comum é que seremos julgados por ${I[top].name.toLowerCase()} (${pc(h.interp[top])}).`)];
    const k = y / 10;
    if (k === 2) lines.push(L('DADO', `As famílias investem ${pc(h.invest)} da produção no longo prazo, contra ${pc(H[0].invest)} no ano zero. A bolsa média está em ${Math.round(h.bolsa)} pontos.`));
    if (k === 3) lines.push(L('INTERPRETAÇÃO', 'Sem nenhuma prova nova, a mensagem vai perdendo força. É o cansaço do aviso: quando nada acontece, é cada vez mais difícil continuar acreditando.'));
    if (k === 4 && h.faith > 0) lines.push(L('DADO', `${pc(h.faith)} dos adultos já pertencem aos Avaliados.`));
    if (k === 5) lines.push(L('DADO', `Na metade do prazo, a produção mundial é ${h.gdp / h.gdp0 > 1 ? Math.round(100 * (h.gdp / h.gdp0 - 1)) + '% maior' : Math.round(100 * (1 - h.gdp / h.gdp0)) + '% menor'} do que no dia da mensagem, e ${h.warDeaths} pessoas morreram em guerras.`));
    if (k === 6) lines.push(L('DADO', `As florestas cobrem ${pc(h.forest)} do território, contra ${pc(H[0].forest)} no início.`));
    if (k === 7 && child) lines.push(L('DADO', `${S.name(child)} tem agora ${y - child.by} anos. ${frames[y].agents.find((a) => a.id === child.id && a.s === 2) ? `Acredita na mensagem e acha que seremos julgados por ${I[frames[y].agents.find((a) => a.id === child.id).interp].name.toLowerCase()}.` : 'Ainda não acredita na mensagem.'}`));
    if (k === 8) lines.push(L('INTERPRETAÇÃO', 'Repare nas cores: quando alguém passa a acreditar, costuma adotar a interpretação de quem está ao seu redor. As nações viram bolhas de opinião.'));
    cue(y, lines, { focus: k === 7 && child ? child.id : null });
  }
  // o último ano e o dia
  cue(99, [L('DADO', `Último ano. ${pc(H[99].believe)} acreditam. ${H[99].wars ? 'Ainda há guerra.' : 'Não há nenhuma guerra em curso.'}`)]);
  cue(100, [L(null, 'Ano cem. O dia chegou.')].concat(child ? [L('DADO', `${S.name(child)} tem ${100 - child.by} anos e está viva para ver.`.replace('viva', child.sex ? 'vivo' : 'viva'))] : []), { caption: 'O DIA DA AVALIAÇÃO', focus: child ? child.id : null });
  const R = S.result;
  const crit = I.map((x, k) => [x, R.criteria[k], R.score[k], R.bet[k]]).sort((a, b) => b[1] - a[1]);
  cue('outro', [L('DADO', `Os critérios, enfim revelados: ${crit.filter((c) => c[1] >= 0.05).map((c) => `${c[0].name.toLowerCase()}, com peso ${pc(c[1])}`).join('; ')}.`)], { overlay: { type: 'criteria', crit: crit.map((c) => ({ name: c[0].name, w: c[1], score: c[2], bet: c[3] })) } });
  const betTop = I.map((x, k) => [x, R.bet[k]]).sort((a, b) => b[1] - a[1]);
  cue('outro', [
    L('DADO', `Ao longo do século, quem acreditava apostou sobretudo em ${betTop[0][0].name.toLowerCase()} (${pc(betTop[0][1])}) e em ${betTop[1][0].name.toLowerCase()} (${pc(betTop[1][1])}).`),
    L('DADO', `As notas do mundo em cada critério: ${crit.map((c) => `${c[0].name.toLowerCase()} ${Math.round(c[2])}`).join(', ')}. Nota final: ${Math.round(R.total)} de cem.`),
  ], { overlay: { type: 'criteria', crit: crit.map((c) => ({ name: c[0].name, w: c[1], score: c[2], bet: c[3] })) } });
  cue('outro', [L(null, `Veredito: ${R.verdict.toLowerCase()}.`)], { overlay: { type: 'verdict', verdict: R.verdict, total: R.total } });
  cue('outro', [
    L('DADO', `Este foi um mundo entre muitos. Rodei a mesma história em 30 mundos, com sementes diferentes: ${survey.APROVADA} foram aprovados, ${survey['EM OBSERVAÇÃO']} ficaram em observação e ${survey.REPROVADA} foram reprovados.`),
    L('DADO', `Em ${dipThenRise} desses 30 mundos, a crença subiu no começo, caiu nas décadas sem provas e só voltou a crescer quando surgiram evidências. Em ${councils}, as nações chegaram a formar um Conselho da Terra.`),
    L('INTERPRETAÇÃO', 'O desenho se repete mais do que o final. Os detalhes mudam, mas um aviso sem prova perde força, e a cooperação quase sempre chega tarde.'),
    L('HIPÓTESE', 'O modelo é uma simplificação: quatro países, mil pessoas, regras escritas à mão. Ele não prevê o que a humanidade faria; mostra o que estas regras produzem.'),
    L(null, 'E você: no que teria apostado?'),
  ], { overlay: { type: 'survey', survey } });
  fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify({ seed, frames, history: H.map((h) => ({ year: h.year, believe: h.believe, pop: h.pop })), nations: Sim.NATIONS.map((n) => ({ name: n.name, color: n.color })), interp: I.map((x) => x.name), criteria: S.criteria, result: S.result, survey }));
  fs.writeFileSync(path.join(out, 'cues.json'), JSON.stringify({ scenes: cues.map((c) => ({ kind: 'cue', anchor: c.anchor, lines: c.lines, caption: c.caption || null, overlay: c.overlay || null, focus: c.focus == null ? null : c.focus })) }));
  log('falas', cues.reduce((a, c) => a + c.lines.length, 0), 'deixas', cues.length, 'veredito', S.result.verdict, Math.round(S.result.total));
} else {
  // ---------- agenda (após a síntese de voz) ----------
  const dir = process.argv[3];
  const cues = JSON.parse(fs.readFileSync(path.join(dir, 'audio', 'film.timed.json'))).scenes;
  const base = JSON.parse(fs.readFileSync(path.join(dir, 'frames.json')));
  cues.forEach((c, si) => c.lines.forEach((l, li) => { l.dur = l.t1 - l.t0; l.wav = path.join(dir, 'audio', `s${String(si).padStart(2, '0')}_l${li}.wav`); }));
  const GAP = 0.4, segs = [], lines = [], overlays = [], focus = [], captions = [];
  let t = 0;
  const place = (list, start) => {
    let u = start;
    for (const c of list) {
      const c0 = u;
      if (c.caption) captions.push({ t0: +(c0 - 0.1).toFixed(3), t1: +(c0 + 3.2).toFixed(3), text: c.caption });
      for (const l of c.lines) { lines.push({ t0: +u.toFixed(3), t1: +(u + l.dur).toFixed(3), tag: l.tag, text: l.text, wav: l.wav }); u += l.dur + GAP; }
      if (c.overlay) overlays.push(Object.assign({ t0: +(c0 - 0.2).toFixed(3), t1: +(u + 0.2).toFixed(3) }, c.overlay));
      if (c.focus != null) focus.push({ t0: c0 - 0.4, t1: u + 0.4, id: c.focus });
      u += 0.4;
    }
    return u;
  };
  let end = place(cues.filter((c) => c.anchor === 'intro'), 1.0);
  segs.push({ kind: 'intro', year: 0, start: 0, dur: +(end + 0.6).toFixed(3), replay: true });
  t = end + 0.6;
  for (let y = 0; y <= 100; y++) {
    const cs = cues.filter((c) => c.anchor === y);
    end = cs.length ? place(cs, t + 0.3) : t;
    const dur = Math.max(y === 0 ? 6 : y === 100 ? 8 : 2.4, end - t + 0.4);
    segs.push({ kind: 'year', year: y, start: +t.toFixed(3), dur: +dur.toFixed(3) });
    t += dur;
  }
  end = place(cues.filter((c) => c.anchor === 'outro'), t + 0.8);
  segs.push({ kind: 'outro', year: 100, start: +t.toFixed(3), dur: +(end - t + 3).toFixed(3), replay: true });
  const duration = end + 3;
  const readWav = (p) => { const b = fs.readFileSync(p); let off = 12, rate = 22050, data = null; while (off < b.length) { const id = b.toString('ascii', off, off + 4), sz = b.readUInt32LE(off + 4); if (id === 'fmt ') rate = b.readUInt32LE(off + 12); if (id === 'data') data = new Int16Array(b.buffer.slice(b.byteOffset + off + 8, b.byteOffset + off + 8 + sz)); off += 8 + sz + (sz % 2); } return { rate, data }; };
  const rate = readWav(lines[0].wav).rate;
  const mix = new Int16Array(Math.ceil(duration * rate));
  for (const l of lines) { const w = readWav(l.wav); const o = Math.floor(l.t0 * rate); mix.set(w.data.subarray(0, Math.max(0, Math.min(w.data.length, mix.length - o))), o); delete l.wav; }
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + mix.length * 2, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22); hdr.writeUInt32LE(rate, 24); hdr.writeUInt32LE(rate * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(mix.length * 2, 40);
  fs.writeFileSync(path.join(dir, 'narration.wav'), Buffer.concat([hdr, Buffer.from(mix.buffer)]));
  fs.writeFileSync(path.join(dir, 'film.json'), JSON.stringify(Object.assign(base, { segments: segs, lines, overlays, focus, captions, duration: +duration.toFixed(3) })));
  log('duração', (duration / 60).toFixed(1), 'min');
}
