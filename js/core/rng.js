/* Gerador pseudoaleatório determinístico (xoshiro128**), semeado por string ou número.
   Toda a aleatoriedade da simulação passa por aqui: mesma semente => mesma história. */
(function (PT) {
  'use strict';

  function hashSeed(seed) {
    // cyrb128: transforma qualquer string em 4 inteiros de 32 bits
    const str = String(seed);
    let h1 = 1779033703, h2 = 3144134277, h3 = 1013904242, h4 = 2773480762;
    for (let i = 0; i < str.length; i++) {
      const k = str.charCodeAt(i);
      h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
      h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
      h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
      h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
    }
    h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
    h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
    h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
    h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
    return [(h1 ^ h2 ^ h3 ^ h4) >>> 0, (h2 ^ h1) >>> 0, (h3 ^ h1) >>> 0, (h4 ^ h1) >>> 0];
  }

  class RNG {
    constructor(seed) {
      this.s = new Uint32Array(hashSeed(seed));
      if (!(this.s[0] | this.s[1] | this.s[2] | this.s[3])) this.s[0] = 1;
      for (let i = 0; i < 16; i++) this.u32();
    }
    u32() {
      const s = this.s;
      const r = Math.imul(rotl(Math.imul(s[1], 5), 7), 9) >>> 0;
      const t = s[1] << 9;
      s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3];
      s[2] ^= t; s[3] = rotl(s[3], 11);
      return r;
    }
    next() { return this.u32() / 4294967296; }
    int(n) { return Math.floor(this.next() * n); }
    range(a, b) { return a + (b - a) * this.next(); }
    chance(p) { return this.next() < p; }
    normal(mu = 0, sd = 1) {
      // Box-Muller polar com valor reserva (o reserva faz parte do estado salvo)
      if (this.hasSpare) { this.hasSpare = false; return mu + sd * this.spare; }
      let u, v, s;
      do { u = 2 * this.next() - 1; v = 2 * this.next() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
      const m = Math.sqrt(-2 * Math.log(s) / s);
      this.spare = v * m; this.hasSpare = true;
      return mu + sd * u * m;
    }
    gumbel() { let u = this.next(); if (u < 1e-12) u = 1e-12; return -Math.log(-Math.log(u)); }
    pick(arr) { return arr[this.int(arr.length)]; }
    weighted(weights) {
      let tot = 0; for (let i = 0; i < weights.length; i++) tot += weights[i];
      let x = this.next() * tot;
      for (let i = 0; i < weights.length; i++) { x -= weights[i]; if (x <= 0) return i; }
      return weights.length - 1;
    }
    getState() { return { s: Array.from(this.s), spare: this.spare || 0, hasSpare: !!this.hasSpare }; }
    setState(st) { if (Array.isArray(st)) { this.s = new Uint32Array(st); this.hasSpare = false; } else { this.s = new Uint32Array(st.s); this.spare = st.spare; this.hasSpare = st.hasSpare; } }
  }
  function rotl(x, k) { return (x << k) | (x >>> (32 - k)); }

  PT.RNG = RNG;
  PT.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  PT.sigmoid = (x) => 1 / (1 + Math.exp(-x));
})(globalThis.PT = globalThis.PT || {});
