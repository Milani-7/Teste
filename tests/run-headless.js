const PT = require('./load.js');
const years = +(process.argv[2] || 30), pop = +(process.argv[3] || 100000), seed = process.argv[4] || 'teste', control = process.argv[5] === 'control';
let t = Date.now();
const S = PT.Sim.create({ seed, popSize: pop, control });
console.log('gênese', Date.now() - t, 'ms; pop', S.pop.nAlive);
const show = (h) => console.log([h.year, 'pop', h.population, 'nasc', h.births, 'mort', h.deaths, 'TFT', h.tfr.toFixed(2), 'PIBpc', Math.round(h.gdpPc), 'cresc', (100 * h.growth).toFixed(1), 'desemp', (100 * h.unemployment).toFixed(1), 'gini', h.wealthGini.toFixed(3), 'poup', (100*h.savingRate).toFixed(1), 'ans', h.anxiety.toFixed(1), 'bem', h.wellbeing.toFixed(1), 'conf', h.trust.toFixed(1), 'relig', (100*h.religiousShare).toFixed(1), 'revel', (100*h.disclosure).toFixed(0), 'prev', (100*h.pensionBalanceGdp).toFixed(1), 'div', (100*h.govDebtGdp).toFixed(0), 'imp', (100*h.taxRate).toFixed(0), 'r', (100*h.r).toFixed(1), 'cas', (100*h.marriedShare).toFixed(0), 'ens', (100*h.higherEd).toFixed(0), 'seg', h.insured].join(' '));
show(S.history[0]);
t = Date.now();
for (let y = 0; y < years; y++) { const h = PT.Sim.step(S); if (y % 5 === 4) show(h); }
const dt = Date.now() - t;
console.log('tempo médio por ano', (dt / years).toFixed(0), 'ms; total pessoas', S.pop.n, 'log', S.log.n);
console.log('eventos:', S.events.list.length);
for (const e of S.events.list.filter((e) => !e.minor)) console.log('  ', e.year, '[' + e.cat + ']', e.title);
const h = S.history[S.history.length - 1];
console.log('estrategias', h.strategies.map((x, k) => PT.D.strategies[k].name + ' ' + (100 * x).toFixed(1)).join(', '));
console.log('grupos', JSON.stringify(h.groups.map(g => [g.name, g.n, (g.employment*100).toFixed(0), (g.higherEd*100).toFixed(0), (g.married*100).toFixed(0), g.kids40.toFixed(2), Math.round(g.wealth), g.anxiety.toFixed(0)])));
console.log('leis', JSON.stringify(S.laws), 'idadeApos', S.econ.pensionAge);
console.log('religioes', S.religions.map((r) => r.name + ' ' + (100 * (r.shareNow || 0)).toFixed(1)).join(', '));
if (process.env.SAVE) { const o = PT.Sim.serialize(S); const S2 = PT.Sim.deserialize(o); PT.Sim.step(S2); console.log('serialize/deserialize ok', S2.year); }
