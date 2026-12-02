// Roda muitas sementes e resume o que acontece (para escolher e para contextualizar o filme).
require('../js/core/rng.js'); require('../js/core/data.js');
const Sim = require('./sim.js');
const n = +(process.argv[2] || 30), out = [];
for (let k = 0; k < n; k++) {
  const S = new Sim('mundo-' + k); for (let y = 0; y < 100; y++) S.step();
  const h = S.history;
  out.push({ seed: 'mundo-' + k, verdict: S.result.verdict, total: Math.round(S.result.total), wars: S.wars.length, deaths: S.warDeathsTotal, council: S.council.founded, b10: Math.round(100 * h[10].believe), b50: Math.round(100 * h[50].believe), b90: Math.round(100 * h[90].believe), confirm: S.confirmed, sight: S.sighted, faith: S.newFaith, crit: S.criteria.map((c) => Math.round(100 * c)).join('/'), bet: S.result.bet.map((c) => Math.round(100 * c)).join('/'), coups: S.events.filter((e) => e.kind === 'golpe' || e.kind === 'revolucao').length });
}
console.table(out);
const v = {}; out.forEach((o) => (v[o.verdict] = (v[o.verdict] || 0) + 1)); console.log(v);
