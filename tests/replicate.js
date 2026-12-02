// Replicação em linha de comando: tratamento vs. controle em várias sementes.
// Uso: node tests/replicate.js [população] [anos] [sementes separadas por vírgula]
const PT = require('./load.js');
const POP = +(process.argv[2] || 20000), Y = +(process.argv[3] || 60), seeds = (process.argv[4] || 'a,b,c').split(',');
const keys = ['population', 'tfr', 'marriedShare', 'divorceRate', 'savingRate', 'unemployment', 'wealthGini', 'gdpPc', 'K_Y', 'higherEd', 'pensionBalanceGdp', 'anxiety', 'highAnxiety', 'wellbeing', 'religiousShare', 'trust', 'coupleDestinyCorr'];
const tail = (S, k) => { const v = S.history.slice(-5).map((h) => h[k]).filter(isFinite); return v.reduce((a, b) => a + b, 0) / v.length; };
const res = { t: [], c: [] };
for (const seed of seeds) for (const control of [false, true]) {
  const S = PT.Sim.create({ seed, popSize: POP, control });
  for (let y = 0; y < Y; y++) PT.Sim.step(S);
  res[control ? 'c' : 't'].push(Object.fromEntries(keys.map((k) => [k, tail(S, k)])));
  if (!control) console.log(`semente ${seed}: leis ${Object.entries(S.laws).filter(([, v]) => v).map(([k]) => k).join(', ') || 'nenhuma'}; idade de aposentadoria ${S.econ.pensionAge}; crenças novas ${S.religions.filter((r) => r.founded != null).map((r) => r.name).join(', ')}`);
}
console.log(`\n${POP} habitantes, ${Y} anos, sementes ${seeds.join(', ')} — média dos últimos 5 anos`);
console.log('indicador'.padEnd(20), 'tratamento'.padStart(12), 'controle'.padStart(12), ' diferenças por semente');
for (const k of keys) {
  const m = (a) => a.reduce((x, y) => x + y[k], 0) / a.length;
  const d = res.t.map((r, i) => r[k] - res.c[i][k]);
  const same = d.every((x) => x > 0) || d.every((x) => x < 0);
  console.log(k.padEnd(20), m(res.t).toPrecision(4).padStart(12), m(res.c).toPrecision(4).padStart(12), ' ', d.map((x) => x.toPrecision(2)).join(' '), same ? '(mesmo sinal)' : '');
}
