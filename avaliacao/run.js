// node avaliacao/run.js [semente]
require('../js/core/rng.js'); require('../js/core/data.js');
const Sim = require('./sim.js');
const seed = process.argv[2] || 'avaliacao';
const t = Date.now();
const S = new Sim(seed);
for (let y = 0; y < 100; y++) S.step();
console.log('tempo', Date.now() - t, 'ms; critérios', S.criteria.map((c) => c.toFixed(2)).join(' '));
for (const h of S.history.filter((h) => h.year % 10 === 0)) console.log(h.year, 'pop', h.pop, 'acred', (100 * h.believe).toFixed(0) + '%', 'interp', h.interp.map((x) => (100 * x).toFixed(0)).join('/'), 'guerras', h.wars, 'mortos', h.warDeaths, 'tens', h.tension.toFixed(2), 'cons', h.council, 'fé', (100 * h.faith).toFixed(0), 'bolsa', h.bolsa.toFixed(0), 'inv', (100 * h.invest).toFixed(0), 'flor', (100 * h.forest).toFixed(0), h.nations.map((n) => n.name[0] + ':' + n.regime[0] + (n.war >= 0 ? '!' : '') + Math.round(n.M)).join(' '));
for (const e of S.events.filter((e) => !(e.data && e.data.minor))) console.log('  ', e.year, e.title);
console.log(JSON.stringify(S.result));
