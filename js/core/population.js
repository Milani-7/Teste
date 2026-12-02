/* Armazenamento de indivíduos em "estrutura de arrays" (typed arrays) para
   simular centenas de milhares de pessoas com eficiência. Ninguém é apagado:
   mortos e emigrados permanecem para consulta histórica e genealogia. */
(function (PT) {
  'use strict';

  const SCHEMA = {
    status: Uint8Array,      // 0 vivo/residente, 1 morto, 2 emigrou
    sex: Uint8Array,         // 0 F, 1 M
    orient: Uint8Array,      // 0 hetero, 1 homo
    birthYear: Int16Array,
    deathAge: Uint8Array,    // idade de morte predestinada (imutável)
    endYear: Int16Array,     // ano de morte ou emigração
    first: Uint16Array, sur1: Uint16Array, sur2: Uint16Array,
    mother: Int32Array, father: Int32Array, spouse: Int32Array,
    marriageYear: Int16Array, marriages: Uint8Array, divorces: Uint8Array,
    nChildren: Uint8Array, wantKids: Uint8Array, seeKidsAdult: Uint8Array,
    O: Uint8Array, C: Uint8Array, E: Uint8Array, A: Uint8Array, N: Uint8Array,
    iq: Uint8Array, edu: Uint8Array, studyLeft: Uint8Array,
    prof: Uint8Array, job: Uint8Array, prod: Float32Array, exper: Uint8Array,
    income: Float32Array, wealth: Float32Array, debt: Float32Array, consumption: Float32Array,
    contribYears: Uint8Array, contribPaid: Float32Array, annuity: Float32Array, insured: Uint8Array,
    bizCap: Float32Array,
    religion: Uint8Array, relig: Uint8Array, religCoef: Int8Array,
    ideo: Int8Array, auth: Uint8Array, privacy: Uint8Array,
    vFamily: Uint8Array, vCareer: Uint8Array, vPleasure: Uint8Array, vLegacy: Uint8Array, vAltruism: Uint8Array,
    horizonCare: Uint8Array,
    fear: Uint8Array, goal: Uint8Array, interest1: Uint8Array, interest2: Uint8Array,
    known: Uint8Array, revealYear: Int16Array, disclosed: Uint8Array, strategy: Uint8Array, strategyYear: Int16Array,
    anxiety: Uint8Array, wellbeing: Uint8Array, meaning: Uint8Array, trust: Uint8Array,
    party: Uint8Array, movement: Uint8Array, fame: Uint8Array,
    discrim: Uint8Array, // anos recentes com experiência de discriminação (decai)
    immigrant: Uint8Array,
    childHead: Int32Array, nextM: Int32Array, nextF: Int32Array, // listas encadeadas de filhos
  };
  const FRIENDS = 4;

  class Population {
    constructor(capacity = 1024) {
      this.n = 0;
      this.cap = 0;
      this.f = {};
      this.friends = new Int32Array(0);
      this.grow(capacity);
      this.alive = new Int32Array(0); // índices de residentes vivos (reconstruído a cada ano)
      this.nAlive = 0;
    }
    grow(minCap) {
      let cap = Math.max(1024, this.cap);
      while (cap < minCap) cap *= 2;
      if (cap === this.cap) return;
      for (const k in SCHEMA) {
        const arr = new SCHEMA[k](cap);
        if (this.f[k]) arr.set(this.f[k].subarray(0, this.n));
        this.f[k] = arr;
      }
      const fr = new Int32Array(cap * FRIENDS).fill(-1);
      if (this.friends.length) fr.set(this.friends.subarray(0, this.n * FRIENDS));
      this.friends = fr;
      this.cap = cap;
    }
    add() {
      if (this.n >= this.cap) this.grow(this.n + 1);
      const i = this.n++;
      const f = this.f;
      f.mother[i] = -1; f.father[i] = -1; f.spouse[i] = -1; f.childHead[i] = -1; f.nextM[i] = -1; f.nextF[i] = -1;
      f.marriageYear[i] = -32768; f.endYear[i] = 32767; f.revealYear[i] = -32768; f.strategyYear[i] = -32768;
      for (let k = 0; k < FRIENDS; k++) this.friends[i * FRIENDS + k] = -1;
      return i;
    }
    /* registra c na lista de filhos da mãe e do pai */
    linkChild(c) {
      const f = this.f;
      const m = f.mother[c], fa = f.father[c];
      if (m >= 0) { f.nextM[c] = f.childHead[m]; f.childHead[m] = c; }
      if (fa >= 0) { f.nextF[c] = f.childHead[fa]; f.childHead[fa] = c; }
    }
    children(p) {
      const f = this.f, out = [];
      let c = f.childHead[p], guard = 0;
      while (c >= 0 && guard++ < 64) { out.push(c); c = f.mother[c] === p ? f.nextM[c] : f.nextF[c]; }
      return out;
    }
    pushAlive(i) {
      if (this.nAlive >= this.alive.length) { const a = new Int32Array(Math.max(this.cap, this.nAlive * 2 + 16)); a.set(this.alive); this.alive = a; }
      this.alive[this.nAlive++] = i;
    }
    rebuildAlive() {
      const st = this.f.status;
      if (this.alive.length < this.n) this.alive = new Int32Array(this.cap);
      let c = 0;
      for (let i = 0; i < this.n; i++) if (st[i] === 0) this.alive[c++] = i;
      this.nAlive = c;
    }
    serialize() {
      const out = { n: this.n, fields: {} };
      for (const k in SCHEMA) out.fields[k] = this.f[k].slice(0, this.n);
      out.friends = this.friends.slice(0, this.n * FRIENDS);
      return out;
    }
    static deserialize(o) {
      const p = new Population(o.n + 1024);
      p.n = o.n;
      for (const k in SCHEMA) if (o.fields[k]) p.f[k].set(o.fields[k]);
      p.friends.set(o.friends);
      p.rebuildAlive();
      return p;
    }
  }
  Population.SCHEMA = SCHEMA;
  Population.FRIENDS = FRIENDS;
  PT.Population = Population;
})(globalThis.PT = globalThis.PT || {});
