// Testes do núcleo: reprodutibilidade, salvar/carregar, invariantes do destino e desempenho.
// Uso: node tests/test-core.js [população] [anos]
const PT = require('./load.js');
const assert = (c, msg) => { if (!c) { console.error('FALHOU:', msg); process.exitCode = 1; } else console.log('ok -', msg); };
const POP = +(process.argv[2] || 20000), YEARS = +(process.argv[3] || 40);
const key = (h) => JSON.stringify([h.population, h.births, h.deaths, h.gdp, h.wealthGini, h.marriages, h.anxiety, h.religionShares, h.strategies]);

// 1. mesma semente => mesma história
const A = PT.Sim.create({ seed: 'repro', popSize: POP }), B = PT.Sim.create({ seed: 'repro', popSize: POP });
for (let y = 0; y < 15; y++) { PT.Sim.step(A); PT.Sim.step(B); }
assert(A.history.every((h, k) => key(h) === key(B.history[k])), 'mesma semente reproduz a mesma história');
const C = PT.Sim.create({ seed: 'outra', popSize: POP });
for (let y = 0; y < 15; y++) PT.Sim.step(C);
assert(key(C.history[15]) !== key(A.history[15]), 'semente diferente produz história diferente');

// 2. salvar/carregar no meio não altera o futuro
const snap = structuredClone(PT.Sim.serialize(A));
const A2 = PT.Sim.deserialize(snap);
for (let y = 0; y < 10; y++) { PT.Sim.step(A); PT.Sim.step(A2); }
assert(key(A.history.at(-1)) === key(A2.history.at(-1)), 'salvar e carregar preserva a continuação exata');

// 3. narrador e consultas não alteram a história
const N1 = PT.Sim.create({ seed: 'narr', popSize: POP }), N2 = PT.Sim.create({ seed: 'narr', popSize: POP });
for (let y = 0; y < 10; y++) { PT.Sim.step(N1); PT.Sim.step(N2); }
PT.Narrator.episode(N1, 0, 10); PT.Sim.search(N1, { text: 'silva' }); PT.Sim.personDetail(N1, 3); PT.Metrics.cohorts(N1);
for (let y = 0; y < 5; y++) { PT.Sim.step(N1); PT.Sim.step(N2); }
assert(key(N1.history.at(-1)) === key(N2.history.at(-1)), 'narrador e consultas não consomem o acaso da simulação');

// 4. invariantes do destino
const S = PT.Sim.create({ seed: 'inv', popSize: POP });
const da0 = S.pop.f.deathAge.slice(0, S.pop.n);
const t0 = Date.now();
for (let y = 0; y < YEARS; y++) PT.Sim.step(S);
const ms = (Date.now() - t0) / YEARS;
const f = S.pop.f;
let changed = 0; for (let i = 0; i < da0.length; i++) if (f.deathAge[i] !== da0[i]) changed++;
assert(changed === 0, 'idade de morte nunca muda');
let wrong = 0, aliveTooOld = 0;
for (let i = 0; i < S.pop.n; i++) {
  if (f.status[i] === 1 && f.endYear[i] - f.birthYear[i] !== f.deathAge[i]) wrong++;
  if (f.status[i] === 0 && S.year - f.birthYear[i] >= f.deathAge[i]) aliveTooOld++;
}
assert(wrong === 0, 'todos os mortos morreram exatamente na idade prevista');
assert(aliveTooOld === 0, 'ninguém vivo ultrapassou a própria data');
let known = 0, adults = 0; for (let k = 0; k < S.pop.nAlive; k++) { const i = S.pop.alive[k]; if (S.year - f.birthYear[i] >= 18) { adults++; known += f.known[i]; } }
assert(known === adults, 'todo adulto vivo conhece a própria data (tratamento)');
const coh = PT.Metrics.cohorts(S).filter((c) => c.decade >= 0 && c.n > 500);
const means = coh.map((c) => c.meanDestiny);
assert(means.every((m) => Math.abs(m - 77) < 4), 'idade de morte média por coorte nascida após o ano 0 é estável (' + means.map((m) => m.toFixed(1)).join(', ') + ')');
assert(S.history.every((h) => isFinite(h.gdp) && isFinite(h.wealthGini) && h.population > 0), 'indicadores finitos em todos os anos');

// 5. grupo-controle: ninguém conhece a data; pareamento de casais independente do destino
const K = PT.Sim.create({ seed: 'inv', popSize: POP, control: true });
for (let y = 0; y < Math.min(YEARS, 25); y++) PT.Sim.step(K);
let kk = 0; for (let i = 0; i < K.pop.n; i++) kk += K.pop.f.known[i];
assert(kk === 0, 'no controle ninguém recebe a data');
assert(Math.abs(K.history.at(-1).coupleDestinyCorr) < 0.06, 'controle: correlação de destinos no casal ≈ 0 (placebo) = ' + K.history.at(-1).coupleDestinyCorr.toFixed(3));
console.log(`desempenho: ${ms.toFixed(0)} ms por ano com ${POP} habitantes iniciais (${S.pop.nAlive} ao final, ${S.pop.n} já viveram)`);
