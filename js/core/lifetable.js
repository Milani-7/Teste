/* Distribuição das idades de morte ("destino").
   Gompertz-Makeham com mortalidade infantil. A idade de morte é sorteada ao nascer,
   é imutável e independente de renda, hábitos ou medicina (premissa do experimento). */
(function (PT) {
  'use strict';
  const MAXAGE = 115;

  function buildTable(sex) {
    // sex: 0 = feminino, 1 = masculino
    const b = sex ? 0.000042 : 0.000026, c = 0.092;
    const pdf = new Float64Array(MAXAGE + 1);
    let surv = 1;
    for (let x = 0; x <= MAXAGE; x++) {
      let h;
      if (x === 0) h = 0.012;
      else if (x < 5) h = 0.0006;
      else h = 0.0003 + b * Math.exp(c * x) + (x >= 15 && x <= 35 ? (sex ? 0.0016 : 0.0004) : 0);
      if (x === MAXAGE) h = 1;
      h = Math.min(1, h);
      pdf[x] = surv * h;
      surv *= 1 - h;
    }
    const cdf = new Float64Array(MAXAGE + 1);
    let acc = 0;
    for (let x = 0; x <= MAXAGE; x++) { acc += pdf[x]; cdf[x] = acc; }
    // esperança de vida restante condicional a estar vivo na idade a (morte em idade > a)
    const condE = new Float64Array(MAXAGE + 1);
    for (let a = 0; a <= MAXAGE; a++) {
      let num = 0, den = 0;
      for (let x = a + 1; x <= MAXAGE; x++) { num += pdf[x] * (x + 0.5); den += pdf[x]; }
      condE[a] = den > 0 ? num / den : a + 0.5;
    }
    let mean = 0; for (let x = 0; x <= MAXAGE; x++) mean += pdf[x] * (x + 0.5);
    return { pdf, cdf, condE, mean };
  }

  const tables = [buildTable(0), buildTable(1)];

  const LifeTable = {
    MAXAGE,
    tables,
    /* idade de morte (inteira): a pessoa morre no ano em que atinge essa idade */
    sample(rng, sex, minExclusive = -1) {
      const t = tables[sex];
      const lo = minExclusive >= 0 ? t.cdf[minExclusive] : 0;
      const u = lo + (1 - lo) * rng.next();
      // busca binária
      let a = 0, b = MAXAGE;
      while (a < b) { const m = (a + b) >> 1; if (t.cdf[m] < u) a = m + 1; else b = m; }
      return Math.max(a, minExclusive + 1);
    },
    /* idade esperada de morte para quem está vivo na idade a (usada quando não se conhece a data) */
    expectedDeathAge(sex, age) { return tables[sex].condE[Math.min(MAXAGE, Math.max(0, age))]; },
    meanAtBirth(sex) { return tables[sex].mean; },
  };
  PT.LifeTable = LifeTable;
})(globalThis.PT = globalThis.PT || {});
