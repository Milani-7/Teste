/* Registros: (1) diário de vida individual compacto (typed arrays) e
   (2) linha do tempo de eventos históricos gerados pelas regras. */
(function (PT) {
  'use strict';

  class LifeLog {
    constructor(cap = 1 << 16) {
      this.n = 0; this.cap = 0;
      this.pid = new Int32Array(0); this.year = new Int16Array(0); this.type = new Uint8Array(0); this.arg = new Int32Array(0);
      this.grow(cap);
    }
    grow(min) {
      let cap = Math.max(this.cap, 1 << 16);
      while (cap < min) cap *= 2;
      if (cap === this.cap) return;
      const g = (A, old) => { const a = new A(cap); a.set(old.subarray(0, this.n)); return a; };
      this.pid = g(Int32Array, this.pid); this.year = g(Int16Array, this.year); this.type = g(Uint8Array, this.type); this.arg = g(Int32Array, this.arg);
      this.cap = cap;
    }
    add(pid, year, type, arg) {
      if (this.n >= this.cap) this.grow(this.n + 1);
      const k = this.n++;
      this.pid[k] = pid; this.year[k] = year; this.type[k] = type; this.arg[k] = arg | 0;
    }
    forPerson(pid) {
      const out = [];
      for (let k = 0; k < this.n; k++) if (this.pid[k] === pid) out.push({ year: this.year[k], type: this.type[k], arg: this.arg[k] });
      return out;
    }
    /* índice para consultas em lote */
    byPersons(set) {
      const out = new Map();
      for (let k = 0; k < this.n; k++) {
        const p = this.pid[k];
        if (set.has(p)) { if (!out.has(p)) out.set(p, []); out.get(p).push({ year: this.year[k], type: this.type[k], arg: this.arg[k] }); }
      }
      return out;
    }
    serialize() { return { n: this.n, pid: this.pid.slice(0, this.n), year: this.year.slice(0, this.n), type: this.type.slice(0, this.n), arg: this.arg.slice(0, this.n) }; }
    static deserialize(o) {
      const l = new LifeLog(o.n + 1024);
      l.n = o.n; l.pid.set(o.pid); l.year.set(o.year); l.type.set(o.type); l.arg.set(o.arg);
      return l;
    }
  }

  class EventStore {
    constructor(S, list) { this.S = S; this.list = list || []; }
    add(ev) {
      ev.id = this.list.length;
      ev.year = this.S.year;
      ev.kind = 'regra';
      if (!ev.people) ev.people = [];
      this.list.push(ev);
      return ev;
    }
  }

  PT.LifeLog = LifeLog;
  PT.EventStore = EventStore;
})(globalThis.PT = globalThis.PT || {});
