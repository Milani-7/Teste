/* A cidade em pixel art. Desenha moradores reais (CityTrack) e prédios cujo estado
   vem dos indicadores da simulação. Resolução interna 416×234, ampliada sem suavização. */
(function (UI) {
  'use strict';
  const W = 416, H = 234;
  const C = {
    grass: '#4f8f3c', grass2: '#467f36', grassDark: '#3a6b2e', road: '#55575f', roadEdge: '#6b6d75', line: '#d9c66a', walk: '#8f8f95',
    plaza: '#c9b48a', plaza2: '#b8a379', water: '#3b7fc4', water2: '#5a9bd8', sand: '#d8c58f',
    wall: '#e3d3b1', wall2: '#c8b089', wall3: '#a9a6b8', glass: '#6f9cc7', glass2: '#8fb7dc', winDark: '#2a2f3a', winLit: '#ffd76a',
    roofs: ['#b3473a', '#3f5f9e', '#7a4b2d', '#6d7a3a', '#8a3f6e', '#c0703a'], black: '#12141c', white: '#f4f1e8', gray: '#8a8f98', dgray: '#4a4e58',
    red: '#e0413a', green: '#47c05a', yellow: '#ffd84a', orange: '#ff9a2e', purple: '#9a6ad8', blue: '#3c8dff', pink: '#ff8fc4', brown: '#7a4b2d',
    tree: '#2f6b2a', tree2: '#3f8a35', trunk: '#6b4423', crop: '#c8b450', crop2: '#9fae45', soil: '#7d5a3a', grave: '#b9bcc6', ghost: 'rgba(235,240,255,',
    skin: ['#f1c7a5', '#e0ac85', '#c68863', '#a0663f', '#7a4a2a'], hair: ['#2b1d14', '#5a3a1f', '#8a5a2b', '#1a1a1a', '#b5762f'],
  };
  // cor da camisa = orientação de vida
  const SHIRT = ['#d9c27a', '#ff5a3c', '#3c8dff', '#ffb02e', '#2e9e5b', '#7d5ba6', '#f2eab8', '#1fc6c6', '#9ccf5a', '#ff8fc4', '#8a8f98'];
  const STRAT_NAMES = ['Criança (ainda não sabe)', 'Intensidade', 'Estabilidade', 'Dissipação', 'Legado', 'Angústia', 'Transcendência', 'Ambição', 'Desapego', 'Dedicação', 'Indiferença'];
  const PARTY_COLORS = ['#e0413a', '#ffb02e', '#3c8dff', '#2e9e5b', '#9a6ad8', '#ff8fc4', '#1fc6c6', '#8a8f98'];
  const MOV_COLORS = { 1: '#ff3b3b', 2: '#47e05a', 4: '#b07dff' };
  const EVC = { BORN: 1, REVEAL: 2, MARRY: 3, DIVORCE: 4, CHILD: 5, WIDOW: 6, JOBLOSS: 7, HIRED: 8, RETIRE: 9, QUIT: 10, BUSINESS: 11, BANKRUPT: 12, CONVERT: 13, DISCLOSE: 14, DIED: 18, ORPHAN: 20, FOUND: 21, LOSTCHILD: 26, JOINMOV: 27 };

  /* ---------- fonte 3×5 ---------- */
  const GL = {
    A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5],
    I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4],
    Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5],
    Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7], 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1], 5: [7, 4, 6, 1, 6],
    6: [3, 4, 6, 5, 2], 7: [7, 1, 2, 2, 2], 8: [2, 5, 2, 5, 2], 9: [2, 5, 3, 1, 6], ' ': [0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 2], ':': [0, 2, 0, 2, 0], '-': [0, 0, 7, 0, 0],
    '!': [2, 2, 2, 0, 2], '%': [5, 1, 2, 4, 5], '/': [1, 1, 2, 4, 4], '+': [0, 2, 7, 2, 0], '?': [6, 1, 2, 0, 2], ',': [0, 0, 0, 2, 4], '(': [1, 2, 2, 2, 1], ')': [4, 2, 2, 2, 4], '#': [5, 7, 5, 7, 5],
  };
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  function ptext(ctx, str, x, y, color, scale = 1) {
    ctx.fillStyle = color;
    let cx = x;
    for (const ch of norm(str)) {
      const g = GL[ch] || GL['?'];
      for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r] & (4 >> c)) ctx.fillRect(cx + c * scale, y + r * scale, scale, scale);
      cx += 4 * scale;
    }
    return cx - x;
  }
  const textW = (s, scale = 1) => norm(s).length * 4 * scale - scale;

  /* ---------- utilidades ---------- */
  const hash = (a, b = 0) => { let h = (a * 2654435761) ^ (b * 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

  /* ---------- mapa ---------- */
  const HROADS = [62, 132, 200]; // y do topo (8 px de altura)
  const VROADS = [96, 206, 310]; // x da esquerda (8 px)
  const hCenter = HROADS.map((y) => y + 4), vCenter = VROADS.map((x) => x + 4);

  function buildLayout() {
    const plots = [];
    const blocks = [[0, 0, 96, 62], [0, 70, 96, 62], [0, 140, 96, 60], [104, 140, 102, 60]];
    for (const [bx, by, bw, bh] of blocks) {
      const cols = Math.floor(bw / 16), rows = Math.floor((bh - 2) / 15);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const x = bx + 2 + c * 16 + Math.floor((bw - cols * 16) / 2), y = by + 2 + r * 15;
        plots.push({ x, y, door: { x: x + 7, y: y + 12 } });
      }
    }
    const B = {
      prefeitura: { x: 132, y: 6, w: 48, h: 26, door: { x: 156, y: 32 } },
      praca: { x: 108, y: 36, w: 94, h: 24, spot: true },
      banco: { x: 216, y: 12, w: 30, h: 22, door: { x: 231, y: 34 } },
      seguros: { x: 250, y: 12, w: 28, h: 22, door: { x: 264, y: 34 } },
      escritorios: { x: 282, y: 2, w: 26, h: 56, door: { x: 295, y: 58 } },
      catolica: { x: 320, y: 6, w: 28, h: 32, door: { x: 334, y: 38 } },
      evangelica: { x: 352, y: 14, w: 30, h: 24, door: { x: 367, y: 38 } },
      outras: { x: 386, y: 18, w: 26, h: 20, door: { x: 399, y: 38 } },
      escola: { x: 108, y: 76, w: 40, h: 24, door: { x: 128, y: 100 }, yard: { x: 108, y: 104, w: 40, h: 24 } },
      universidade: { x: 152, y: 74, w: 50, h: 30, door: { x: 177, y: 104 }, yard: { x: 152, y: 108, w: 50, h: 20 } },
      lojas: { x: 216, y: 74, w: 92, h: 54 },
      hospital: { x: 320, y: 74, w: 46, h: 30, door: { x: 343, y: 104 } },
      parque: { x: 370, y: 72, w: 44, h: 58, spot: true },
      fabrica: { x: 216, y: 146, w: 64, h: 36, door: { x: 248, y: 182 } },
      bar: { x: 284, y: 150, w: 22, h: 16, door: { x: 295, y: 166 } },
      cemiterio: { x: 320, y: 142, w: 94, h: 56 },
      fazenda: { x: 0, y: 210, w: 96, h: 24, spot: true },
      templos: { x: 108, y: 210, w: 96, h: 24 },
      obra: { x: 216, y: 212, w: 90, h: 20, spot: true },
    };
    const shops = [];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) shops.push({ x: 218 + c * 23, y: 76 + r * 28, w: 20, h: 16, door: { x: 228 + c * 23, y: 92 + r * 28 } });
    const temples = [0, 1, 2].map((k) => ({ x: 110 + k * 32, y: 211, w: 28, h: 20, door: { x: 124 + k * 32, y: 210 } }));
    const graves = [];
    for (let r = 0; r < 9; r++) for (let c = 0; c < 22; c++) graves.push({ x: 324 + c * 4, y: 148 + r * 5 + (c % 2) });
    return { plots, B, shops, temples, graves };
  }

  /* rota pelas ruas entre dois pontos */
  function route(a, b) {
    const nearH = (y) => hCenter.reduce((p, c) => (Math.abs(c - y) < Math.abs(p - y) ? c : p));
    const nearV = (x) => vCenter.reduce((p, c) => (Math.abs(c - x) < Math.abs(p - x) ? c : p));
    const ya = nearH(a.y), yb = nearH(b.y);
    const pts = [{ x: a.x, y: a.y }, { x: a.x, y: ya }];
    if (ya === yb) pts.push({ x: b.x, y: ya });
    else { const xv = nearV((a.x + b.x) / 2); pts.push({ x: xv, y: ya }, { x: xv, y: yb }, { x: b.x, y: yb }); }
    pts.push({ x: b.x, y: b.y });
    let len = 0; for (let k = 1; k < pts.length; k++) len += Math.abs(pts[k].x - pts[k - 1].x) + Math.abs(pts[k].y - pts[k - 1].y);
    return { pts, len: Math.max(1, len) };
  }
  function along(rt, f) {
    let d = clamp(f, 0, 1) * rt.len;
    for (let k = 1; k < rt.pts.length; k++) {
      const p = rt.pts[k - 1], q = rt.pts[k];
      const seg = Math.abs(q.x - p.x) + Math.abs(q.y - p.y);
      if (d <= seg) { const t = seg ? d / seg : 0; return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t, dir: q.x !== p.x ? Math.sign(q.x - p.x) : 0 }; }
      d -= seg;
    }
    const l = rt.pts[rt.pts.length - 1]; return { x: l.x, y: l.y, dir: 0 };
  }

  class City {
    constructor(canvas) {
      this.cv = canvas;
      this.low = document.createElement('canvas'); this.low.width = W; this.low.height = H;
      this.lx = this.low.getContext('2d');
      this.L = buildLayout();
      this.sprites = new Map();
      this.graves = [];          // túmulos de moradores acompanhados
      this.frame = null; this.focus = null; this.hover = null;
      this.base = null;          // camada estática
    }

    /* ---------------- dados do ano ---------------- */
    setFrame(fr) {
      this.frame = fr; this.replay = false;
      const c = fr.city, L = this.L;
      this.homePlots = new Set(fr.agents.filter((a) => a.status === 0 || a.status === 1).map((a) => a.home));
      this.protest = this.protestOf(fr);
      const keep = new Set();
      for (const a of fr.agents) {
        keep.add(a.id);
        let sp = this.sprites.get(a.id);
        if (!sp) { sp = { id: a.id }; this.sprites.set(a.id, sp); }
        Object.assign(sp, { a, h: hash(a.id, fr.year) });
        this.plan(sp, fr);
        if (a.status === 1 && !this.graves.some((g) => g.id === a.id)) {
          const slot = this.graves.length % L.graves.length;
          this.graves.push({ id: a.id, name: a.nm, year: fr.year, age: a.a, slot, t: sp.tDeath });
        }
      }
      for (const id of this.sprites.keys()) if (!keep.has(id)) this.sprites.delete(id);
      this.base = null;
    }

    protestOf(fr) {
      const out = [];
      for (const e of fr.events) {
        if (e.cat !== 'politica') continue;
        if (/^Fundad/.test(e.title)) out.push(/Breve/.test(e.title) ? 1 : /Longevos/.test(e.title) ? 2 : 4);
        if (e.law) {
          const k = e.law;
          if (['exemptShort', 'shortLifeFund', 'antiDiscrimination'].includes(k)) out.push(1);
          else if (['horizonPension', 'inheritTaxDown', 'capitalization'].includes(k)) out.push(2);
          else if (['registry', 'creditDisclosure', 'insuranceDisclosure'].includes(k)) out.push(4);
          else if (['pensionAgeUp', 'contribUp'].includes(k)) out.push(0);
        }
      }
      return [...new Set(out)];
    }

    templeFor(rel) {
      const L = this.L, B = L.B;
      if (rel === 0) return B.catolica; if (rel === 1) return B.evangelica; if (rel >= 2 && rel <= 4) return B.outras;
      if (rel >= 7) { const k = rel - 7; return L.temples[k] || null; }
      return null;
    }

    destination(a, fr) {
      const B = this.L.B, L = this.L;
      const h = hash(a.id, 7);
      if (a.a < 6) return null;
      if (a.a < 18) return { b: B.escola, out: hash(a.id, fr.year) < 0.5 ? B.escola.yard : null };
      if (a.stu) return { b: B.universidade, out: hash(a.id, fr.year + 1) < 0.5 ? B.universidade.yard : null };
      // protesto
      if (this.protest.length && a.a >= 18 && (this.protest.includes(0) ? hash(a.id, 99) < 0.25 : this.protest.some((m) => m && (a.m & m)))) return { b: B.praca, out: B.praca, protest: true };
      const shop = L.shops[Math.floor(h * L.shops.length)];
      switch (a.j) {
        case 5: return { b: shop, shop: true };
        case 2: return { b: B.praca, out: B.praca, idle: true };
        case 3: return a.r < 5 && h < 0.4 ? { b: this.templeFor(a.r) || B.parque, out: this.templeFor(a.r) ? null : B.parque } : { b: B.parque, out: B.parque };
        case 4: return a.st === 1 ? { b: B.praca, out: B.praca } : a.st === 3 ? { b: shop } : { b: B.parque, out: B.parque };
        case 1: break;
        default: return null;
      }
      const P = {
        1: [B.fazenda, true], 2: [B.fabrica], 3: [shop], 4: [B.fabrica], 5: [B.fabrica], 6: [B.escola], 7: [B.hospital], 8: [B.hospital], 9: [B.fabrica],
        10: [B.escritorios], 11: [B.escritorios], 12: [B.praca, true], 13: [B.parque, true], 14: [B.universidade], 15: [B.prefeitura], 16: [shop], 17: [this.templeFor(a.r) || B.catolica],
        18: [B.prefeitura], 19: [B.hospital], 20: [B.escritorios], 21: [B.banco], 22: [shop], 23: [B.obra, true],
      }[a.p] || [B.fabrica];
      return { b: P[0], out: P[1] ? P[0] : null };
    }

    evening(a) {
      const B = this.L.B, h = hash(a.id, 13);
      if (a.a < 14) return null;
      if (a.st === 6) return this.templeFor(a.r) ? { b: this.templeFor(a.r) } : { b: B.parque, out: B.parque };
      if (a.st === 1 && a.a >= 18) return { b: B.bar };
      if (a.st === 9) return { b: B.hospital };
      if (a.st === 4 && a.a > 30 && h < 0.5) return { b: B.banco };
      if (a.r < 5 && h < 0.12) return { b: this.templeFor(a.r) };
      if (h < 0.25) return { b: B.parque, out: B.parque };
      if (h < 0.35) return { b: B.praca, out: B.praca };
      return null;
    }

    spotIn(area, id, k) {
      return { x: area.x + 3 + Math.floor(hash(id, k) * (area.w - 6)), y: area.y + 4 + Math.floor(hash(id, k + 1) * (area.h - 8)) };
    }

    plan(sp, fr) {
      const a = sp.a, L = this.L;
      const plot = L.plots[a.home % L.plots.length];
      const home = plot.door;
      const j = sp.h * 0.05;
      sp.home = home; sp.plot = plot;
      sp.legs = [];
      const ev = a.ev || [];
      sp.tDeath = a.status === 1 ? 0.35 + hash(a.id, 3) * 0.35 : null;
      sp.tBorn = ev.includes(EVC.BORN) && a.nw ? 0.2 + hash(a.id, 4) * 0.4 : null;
      sp.tMarry = ev.includes(EVC.MARRY) ? 0.3 + hash(Math.min(a.id, a.sp >= 0 ? a.sp : a.id), 5) * 0.3 : null;
      sp.tReveal = ev.includes(EVC.REVEAL) ? (this.frame.year === 0 ? 0.28 + hash(a.id, 6) * 0.1 : 0.25 + hash(a.id, 6) * 0.4) : null;
      sp.tDisclose = ev.includes(EVC.DISCLOSE) ? 0.3 + hash(a.id, 8) * 0.4 : null;
      sp.flags = { job: ev.includes(EVC.JOBLOSS), div: ev.includes(EVC.DIVORCE), widow: ev.includes(EVC.WIDOW), biz: ev.includes(EVC.BUSINESS), lost: ev.includes(EVC.LOSTCHILD) || ev.includes(EVC.ORPHAN) };
      sp.arrive = a.nw && !sp.tBorn && !ev.includes(EVC.MARRY) && this.frame.year > 0;
      sp.leave = a.status === 2 ? 0.45 + hash(a.id, 9) * 0.2 : null;
      sp.yard = this.spotIn({ x: plot.x - 1, y: plot.y + 10, w: 16, h: 6 }, a.id, 11);
      const d = this.destination(a, fr);
      const go = 0.16 + j, back = (a.st === 7 ? 0.7 : 0.6) + j;
      if (d && d.b) {
        const door = d.b.door || { x: d.b.x + d.b.w / 2, y: d.b.y + d.b.h };
        const spot = d.out ? this.spotIn(d.out, a.id, 21) : null;
        const target = spot || door;
        sp.legs.push({ t0: go, t1: go + 0.1, rt: route(home, target) });
        sp.legs.push({ t0: go + 0.1, t1: back, stay: target, visible: !!spot, protest: d.protest, idle: d.idle });
        const e = this.evening(a);
        if (e && e.b) {
          const d2 = e.b.door || { x: e.b.x + e.b.w / 2, y: e.b.y + e.b.h };
          const s2 = e.out ? this.spotIn(e.out, a.id, 31) : null;
          const t2 = s2 || d2;
          sp.legs.push({ t0: back, t1: back + 0.06, rt: route(target, t2) });
          sp.legs.push({ t0: back + 0.06, t1: 0.76 + j, stay: t2, visible: !!s2 });
          sp.legs.push({ t0: 0.76 + j, t1: 0.84 + j, rt: route(t2, home) });
        } else sp.legs.push({ t0: back, t1: back + 0.1, rt: route(target, home) });
      } else {
        // fica em casa; aparece no quintal ao meio-dia
        sp.legs.push({ t0: 0.3 + j, t1: 0.58 + j, stay: sp.yard, visible: true });
      }
      if (sp.arrive) { const edge = { x: 0, y: hCenter[1] }; sp.arriveRt = route(edge, home); }
      if (sp.leave != null) { const edge = { x: W + 4, y: hCenter[1] }; sp.leaveRt = route(home, edge); }
    }

    /* posição no instante "phase" (0..1 do ano) ou null se não visível */
    pos(sp, phase) {
      const a = sp.a;
      if (this.replay) { if (sp.tDeath != null || sp.leave != null) return null; }
      else {
        if (sp.tBorn != null && phase < sp.tBorn) return null;
        if (sp.tDeath != null && phase > sp.tDeath) return null;
      }
      if (sp.arrive && !this.replay && phase < 0.2) { if (phase < 0.06) return null; const p = along(sp.arriveRt, (phase - 0.06) / 0.14); return Object.assign(p, { walking: true, bag: true }); }
      if (sp.leave != null && !this.replay && phase > sp.leave) { const f = (phase - sp.leave) / 0.15; if (f > 1) return null; return Object.assign(along(sp.leaveRt, f), { walking: true, bag: true }); }
      for (const g of sp.legs) {
        if (phase < g.t0 || phase >= g.t1) continue;
        if (g.rt) return Object.assign(along(g.rt, (phase - g.t0) / (g.t1 - g.t0)), { walking: true });
        if (!g.visible) return null;
        const w = Math.sin(phase * 60 + sp.h * 20) > 0.6 ? 1 : 0;
        return { x: g.stay.x + (g.protest ? 0 : w), y: g.stay.y, dir: 0, walking: false, protest: g.protest, idle: g.idle };
      }
      return null; // em casa
    }

    /* ---------------- desenho ---------------- */
    drawBase(ctx) {
      // grama com textura
      R(ctx, 0, 0, W, H, C.grass);
      for (let i = 0; i < 900; i++) { const x = Math.floor(hash(i, 1) * W), y = Math.floor(hash(i, 2) * H); R(ctx, x, y, 1, 1, hash(i, 3) < 0.5 ? C.grass2 : C.grassDark); }
      // ruas
      for (const y of HROADS) { R(ctx, 0, y, W, 8, C.road); R(ctx, 0, y, W, 1, C.roadEdge); R(ctx, 0, y + 7, W, 1, C.roadEdge); for (let x = 2; x < W; x += 8) R(ctx, x, y + 4, 4, 1, C.line); }
      for (const x of VROADS) { R(ctx, x, 0, 8, H, C.road); R(ctx, x, 0, 1, H, C.roadEdge); R(ctx, x + 7, 0, 1, H, C.roadEdge); for (let y = 2; y < H; y += 8) R(ctx, x + 4, y, 1, 4, C.line); }
      for (const y of HROADS) for (const x of VROADS) R(ctx, x, y, 8, 8, C.road);
      const B = this.L.B;
      // praça
      R(ctx, B.praca.x, B.praca.y, B.praca.w, B.praca.h, C.plaza);
      for (let x = B.praca.x; x < B.praca.x + B.praca.w; x += 6) for (let y = B.praca.y; y < B.praca.y + B.praca.h; y += 6) R(ctx, x, y, 3, 3, C.plaza2);
      // parque
      R(ctx, B.parque.x, B.parque.y, B.parque.w, B.parque.h, C.grass2);
      R(ctx, B.parque.x + 14, B.parque.y + 22, 18, 12, C.water); R(ctx, B.parque.x + 16, B.parque.y + 24, 6, 2, C.water2);
      for (let k = 0; k < 9; k++) this.tree(ctx, B.parque.x + 3 + Math.floor(hash(k, 40) * 38), B.parque.y + 3 + Math.floor(hash(k, 41) * 50));
      // pátios
      R(ctx, B.escola.yard.x, B.escola.yard.y, B.escola.yard.w, B.escola.yard.h, C.sand);
      R(ctx, B.universidade.yard.x, B.universidade.yard.y, B.universidade.yard.w, B.universidade.yard.h, C.grass2);
      // fazenda
      R(ctx, B.fazenda.x, B.fazenda.y, B.fazenda.w, B.fazenda.h, C.soil);
      for (let y = B.fazenda.y + 2; y < H; y += 3) for (let x = 2; x < 94; x += 2) R(ctx, x, y, 1, 1, (x + y) % 4 ? C.crop : C.crop2);
      // obra e cemitério
      R(ctx, B.obra.x, B.obra.y, B.obra.w, B.obra.h, C.soil);
      R(ctx, B.cemiterio.x, B.cemiterio.y, B.cemiterio.w, B.cemiterio.h, C.grassDark);
      R(ctx, B.cemiterio.x, B.cemiterio.y, B.cemiterio.w, 1, C.dgray); R(ctx, B.cemiterio.x, B.cemiterio.y + B.cemiterio.h - 1, B.cemiterio.w, 1, C.dgray);
      R(ctx, B.cemiterio.x, B.cemiterio.y, 1, B.cemiterio.h, C.dgray); R(ctx, B.cemiterio.x + B.cemiterio.w - 1, B.cemiterio.y, 1, B.cemiterio.h, C.dgray);
      ptext(ctx, 'CEMITERIO', B.cemiterio.x + 28, B.cemiterio.y + B.cemiterio.h - 7, '#cfd2da');
      for (let k = 0; k < 14; k++) this.tree(ctx, 322 + Math.floor(hash(k, 80) * 90), 210 + Math.floor(hash(k, 81) * 18));
    }
    tree(ctx, x, y) { R(ctx, x + 1, y + 3, 1, 2, C.trunk); R(ctx, x, y, 3, 3, C.tree); R(ctx, x + 1, y, 1, 1, C.tree2); }

    house(ctx, p, idx, occupied, night, tracked) {
      const roof = C.roofs[Math.floor(hash(idx, 50) * C.roofs.length)];
      const x = p.x, y = p.y;
      R(ctx, x, y + 4, 14, 8, occupied ? C.wall : C.wall2);
      R(ctx, x - 1, y + 2, 16, 3, occupied ? roof : '#6e6a66'); R(ctx, x + 1, y, 12, 2, occupied ? roof : '#6e6a66');
      R(ctx, x + 6, y + 8, 3, 4, C.brown);
      const lit = occupied && night && hash(idx, Math.floor(this.t * 0.3)) < 0.92;
      for (const wx of [x + 2, x + 10]) {
        if (!occupied) { R(ctx, wx, y + 6, 3, 3, C.brown); R(ctx, wx, y + 7, 3, 1, '#4a2f1a'); }
        else R(ctx, wx, y + 6, 2, 2, lit ? C.winLit : C.winDark);
      }
      if (tracked) R(ctx, x + 13, y + 1, 1, 1, '#ffe9a6');
    }

    building(ctx, b, wall, roof, label, night, opts = {}) {
      R(ctx, b.x, b.y + 3, b.w, b.h - 3, wall);
      R(ctx, b.x - 1, b.y, b.w + 2, 4, roof);
      for (let wy = b.y + 6; wy < b.y + b.h - 6; wy += 6) for (let wx = b.x + 3; wx < b.x + b.w - 3; wx += 5) {
        const boarded = opts.boarded;
        if (boarded) { R(ctx, wx, wy, 3, 3, C.brown); R(ctx, wx, wy + 1, 3, 1, '#4a2f1a'); }
        else R(ctx, wx, wy, 2, 3, night && hash(wx * 7 + wy, b.x) < (opts.litP || 0.5) ? C.winLit : opts.glass ? C.glass : C.winDark);
      }
      if (b.door) R(ctx, b.door.x - 2, b.y + b.h - 5, 4, 5, C.brown);
      if (label) { const tw = textW(label); R(ctx, b.x + (b.w - tw) / 2 - 1, b.y + b.h - 12, tw + 2, 7, opts.signBg || '#1b1e27'); ptext(ctx, label, b.x + Math.round((b.w - tw) / 2), b.y + b.h - 11, opts.signFg || '#f4f1e8'); }
    }

    person(ctx, x, y, a, opts) {
      x = Math.round(x); y = Math.round(y);
      const child = a.a < 13, old = a.a >= 65;
      const skin = C.skin[Math.floor(hash(a.id, 60) * 5)];
      const hair = old ? '#d8d8d8' : C.hair[Math.floor(hash(a.id, 61) * 5)];
      const shirt = a.a < 18 ? SHIRT[0] : SHIRT[a.st] || C.gray;
      const h = child ? 4 : 6, top = y - h;
      R(ctx, x - 1, top, 3, 1, hair);
      R(ctx, x - 1, top + 1, 3, 1, skin);
      if (a.s === 0 && !child) { R(ctx, x - 1, top + 1, 1, 2, hair); }
      R(ctx, x - 1, top + 2, 3, child ? 1 : 2, opts.idle ? '#7a7f88' : shirt);
      const step = opts.walking ? Math.floor(this.t * 8 + a.id) % 2 : 0;
      R(ctx, x - 1 + (step ? 0 : 0), y - 2 + (child ? 1 : 0), 1, child ? 1 : 2, '#2b2f3a');
      R(ctx, x + 1, y - 2 + (child ? 1 : 0) + (step ? 1 : 0), 1, child ? 1 : (step ? 1 : 2), '#2b2f3a');
      if (opts.bag) R(ctx, x + 2, y - 3, 2, 2, C.brown);
      if (opts.protest) { R(ctx, x + 1, top - 4, 1, 4, '#d0d0d0'); R(ctx, x - 1, top - 6, 4, 3, opts.protestColor || C.red); }
      // indicador da data: só para quem conhece; cor apenas se for pública
      if (a.k && opts.showDot) {
        const rem = a.d - a.a;
        const c = !a.dc ? '#5c6170' : rem >= 40 ? '#47e05a' : rem >= 15 ? '#ffe14a' : rem >= 5 ? '#ff9a2e' : '#ff3b3b';
        R(ctx, x, top - 2, 1, 1, c);
      }
    }

    draw(phase, t) {
      this.t = t;
      const ctx = this.lx, fr = this.frame;
      if (!fr) return;
      const c = fr.city, L = this.L, B = L.B;
      if (!this.base) { this.base = document.createElement('canvas'); this.base.width = W; this.base.height = H; this.drawBase(this.base.getContext('2d')); }
      ctx.drawImage(this.base, 0, 0);
      const night = phase < 0.12 || phase > 0.8;
      const popRatio = c.population / Math.max(1, c.pop0);
      // casas
      L.plots.forEach((p, k) => {
        const tracked = this.homePlots.has(k);
        const occ = tracked || hash(k, 77) < clamp(0.62 * popRatio + 0.12, 0.12, 0.97);
        this.house(ctx, p, k, occ, night, tracked);
      });
      // centro cívico
      const gov = c.parties[c.gov] || { short: '?' };
      this.building(ctx, B.prefeitura, '#d9d2c3', '#7d8aa0', 'PARLAMENTO', night, { litP: 0.3 });
      R(ctx, B.prefeitura.x + 22, B.prefeitura.y - 9, 1, 9, '#d0d0d0'); R(ctx, B.prefeitura.x + 23, B.prefeitura.y - 9, 7, 4, PARTY_COLORS[c.gov % 8]);
      ptext(ctx, gov.short, B.prefeitura.x + 2, B.prefeitura.y + 5, '#2a2f3a');
      // fonte da praça
      R(ctx, B.praca.x + 44, B.praca.y + 9, 8, 6, C.water); R(ctx, B.praca.x + 47, B.praca.y + 10 - (Math.floor(t * 4) % 2), 2, 2, C.water2);
      // banco e seguradora
      const blink = Math.floor(t * 2) % 2 === 0;
      this.building(ctx, B.banco, '#cfd6dd', '#5a6b7d', c.bankCrisis ? (blink ? 'CRISE' : 'BANCO') : 'BANCO', night, { signBg: c.bankCrisis ? '#8a1f1f' : '#1b1e27' });
      const ins = c.insurance;
      this.building(ctx, B.seguros, ins === 'fechado' ? '#9c9488' : '#d6cfe0', '#6a5a8a', ins === 'fechado' ? 'FECHADO' : ins === 'fundos' ? 'FUNDOS' : 'SEGURO', night, { boarded: ins === 'fechado', signBg: ins === 'fechado' ? '#5a2a1a' : '#1b1e27' });
      // torres: crescem com o PIB por habitante
      const g = Math.max(0.5, c.gdpPc / Math.max(1, c.gdp0));
      const towerH = clamp(Math.round(24 + 18 * Math.log2(g)), 14, 56);
      const tw = B.escritorios;
      for (const [dx, k] of [[0, 1], [14, 0.8]]) {
        const hT = Math.round(towerH * k);
        const x = tw.x + dx, y = tw.y + tw.h - hT;
        R(ctx, x, y, 12, hT, '#5d7fa3'); R(ctx, x, y, 12, 1, '#8fb7dc');
        for (let wy = y + 2; wy < y + hT - 2; wy += 3) for (let wx = x + 2; wx < x + 11; wx += 3) R(ctx, wx, wy, 2, 2, night && hash(wx + wy * 3, 9) < 0.55 ? C.winLit : C.glass2);
      }
      // religiões
      const sh = c.religionShares || [];
      this.church(ctx, B.catolica, '#e8e0cf', '#a33a3a', 'cross');
      this.building(ctx, B.evangelica, '#e6e2d6', '#3b6aa6', 'TEMPLO', night, { litP: 0.4 });
      this.building(ctx, B.outras, '#e0d6e8', '#7a5aa6', 'FE', night, { litP: 0.4 });
      // novos movimentos: obra por 2 anos, depois templo
      const newRel = c.religions.map((r, k) => ({ r, k })).filter((x) => x.k >= 7);
      L.temples.forEach((tp, k) => {
        const nr = newRel[k];
        if (!nr || nr.r.founded == null || nr.r.founded > fr.year) { R(ctx, tp.x, tp.y + 6, tp.w, tp.h - 6, '#8c7a5a'); ptext(ctx, 'LOTE', tp.x + 7, tp.y + 10, '#5a4a30'); return; }
        if (fr.year - nr.r.founded < 2) { this.scaffold(ctx, tp, t); return; }
        const isPhil = nr.r.kind === 'filosofia';
        this.building(ctx, tp, isPhil ? '#dfe7ef' : '#f0e2c0', isPhil ? '#4a7a9a' : '#c08a2a', initials(nr.r.name), night, { litP: 0.6 });
        if (!isPhil) R(ctx, tp.x + tp.w / 2, tp.y - 4, 1, 4, '#ffe9a6');
      });
      // educação e saúde
      this.building(ctx, B.escola, '#efd9a6', '#c0703a', 'ESCOLA', night, { litP: 0.1 });
      this.building(ctx, B.universidade, '#dcd3c8', '#6d4a3a', 'UNIVERSIDADE', night, { litP: 0.3 });
      this.building(ctx, B.hospital, '#f2f2f2', '#c9c9c9', 'HOSPITAL', night, { litP: 0.7 });
      R(ctx, B.hospital.x + 3, B.hospital.y + 5, 5, 1, C.red); R(ctx, B.hospital.x + 5, B.hospital.y + 3, 1, 5, C.red);
      const babies = Math.min(6, Math.round((c.births / Math.max(1, c.population)) * 1000 / 2.2));
      for (let k = 0; k < babies; k++) R(ctx, B.hospital.x + 12 + k * 5, B.hospital.y + 5, 3, 2, '#ffb6d0');
      // lojas: abertas conforme o empreendedorismo
      const open = clamp(Math.round(c.entPer1000 / 60 * 8), 2, 8);
      L.shops.forEach((s, k) => {
        const isOpen = k < open;
        R(ctx, s.x, s.y + 3, s.w, s.h - 3, isOpen ? '#e9d8b8' : '#9c9488');
        R(ctx, s.x - 1, s.y, s.w + 2, 4, isOpen ? ['#d9534f', '#3c8dff', '#2e9e5b', '#ffb02e'][k % 4] : '#6e6a66');
        for (let x = s.x; x < s.x + s.w; x += 4) R(ctx, x, s.y + 3, 2, 2, isOpen ? '#fff' : '#6e6a66');
        R(ctx, s.x + 3, s.y + 8, 6, 4, isOpen ? (night ? C.winLit : C.glass) : C.brown);
        R(ctx, s.door.x - 1, s.y + s.h - 5, 3, 5, C.brown);
      });
      // fábrica: fumaça conforme o emprego
      this.building(ctx, B.fabrica, '#b8aea0', '#6a5a4a', 'FABRICA', night, { litP: 0.35 });
      const smoke = clamp(Math.round((1 - c.unemployment * 3) * 4), 0, 4);
      for (const cx of [B.fabrica.x + 8, B.fabrica.x + 20]) {
        R(ctx, cx, B.fabrica.y - 10, 4, 12, '#7a6a5a');
        for (let k = 0; k < smoke; k++) { const ph = (t * 0.6 + k / smoke + cx) % 1; R(ctx, cx + Math.round(ph * 6), B.fabrica.y - 12 - Math.round(ph * 14), 3, 3, `rgba(220,220,225,${0.7 * (1 - ph)})`); }
      }
      this.building(ctx, B.bar, '#c98a5a', '#5a2a1a', 'BAR', night, { litP: 0.9 });
      // obra (cresce com o PIB)
      if (c.gdpPc > c.gdp0 * 1.05) { R(ctx, B.obra.x + 60, B.obra.y + 2, 1, 16, '#ffb02e'); R(ctx, B.obra.x + 50, B.obra.y + 2, 20, 1, '#ffb02e'); R(ctx, B.obra.x + 64, B.obra.y + 6, 10, 12, '#a8a39a'); }
      // cemitério
      const scale = Math.max(1, c.pop0 / 70);
      const generic = Math.min(L.graves.length - this.graves.length, Math.floor(c.cumDeaths / scale));
      for (let k = 0; k < generic; k++) { const gp = L.graves[L.graves.length - 1 - k]; R(ctx, gp.x, gp.y, 2, 3, '#9fa3ad'); }
      for (const gr of this.graves) {
        if (!this.replay && gr.year === fr.year && phase < (gr.t || 0) + 0.05) continue;
        const gp = L.graves[gr.slot];
        R(ctx, gp.x, gp.y, 2, 3, C.grave); R(ctx, gp.x - 1 + 1, gp.y - 1, 1, 1, '#e8e8ee');
        if (this.focus === gr.id) this.ring(ctx, gp.x + 1, gp.y + 1, t);
      }
      // multidões agregadas
      const crowd = (area, n, seed, color, banner) => {
        for (let k = 0; k < n; k++) {
          const x = area.x + 3 + Math.floor(hash(k, seed) * (area.w - 6)), y = area.y + 6 + Math.floor(hash(k, seed + 1) * (area.h - 8));
          R(ctx, x, y - 4, 2, 1, '#3a2a1a'); R(ctx, x, y - 3, 2, 1, '#e0ac85'); R(ctx, x, y - 2, 2, 2, color);
          if (banner && k % 3 === 0) { R(ctx, x, y - 8, 1, 4, '#d0d0d0'); R(ctx, x - 1, y - 10, 4, 3, banner); }
        }
      };
      const day = phase > 0.2 && phase < 0.62;
      if (day) crowd({ x: B.praca.x, y: B.praca.y, w: 40, h: B.praca.h }, Math.round(c.unemployment * 90), 300, '#7a7f88');
      if (day) crowd({ x: B.parque.x, y: B.parque.y + 36, w: B.parque.w, h: 20 }, Math.round(c.retired * 22), 400, '#b8a6d0');
      if (day && fr.year > 0) crowd(B.universidade.yard, Math.round(c.uni * 26), 500, '#ffd84a');
      if (this.protest.length && phase > 0.25 && phase < 0.62) this.protest.forEach((m, k) => crowd({ x: B.praca.x + 46 + k * 16, y: B.praca.y, w: 26, h: B.praca.h }, 10, 600 + k * 7, '#d9d0c0', m ? MOV_COLORS[m] : '#ff9a2e'));
      if (phase > 0.62 && phase < 0.78) {
        crowd({ x: B.catolica.x, y: B.catolica.y + B.catolica.h, w: B.catolica.w, h: 9 }, Math.round((sh[0] || 0) * 14), 700, '#c9c0e0');
        crowd({ x: B.evangelica.x, y: B.evangelica.y + B.evangelica.h, w: B.evangelica.w, h: 9 }, Math.round((sh[1] || 0) * 14), 710, '#c9c0e0');
        newRel.forEach((nr, k) => { const tp = L.temples[k]; if (tp && nr.r.founded != null && fr.year - nr.r.founded >= 2) crowd({ x: tp.x, y: tp.y - 9, w: tp.w, h: 9 }, Math.round((sh[nr.k] || 0) * 120), 720 + k, '#ffe9a6'); });
      }
      // carros
      const cars = Math.round(3 + 4 * Math.min(3, g));
      for (let k = 0; k < cars; k++) {
        const horiz = k % 2 === 0, lane = horiz ? hCenter[k % 3] + (k % 4 < 2 ? -2 : 1) : vCenter[k % 3] + (k % 4 < 2 ? -2 : 1);
        const speed = 18 + hash(k, 90) * 14, off = hash(k, 91) * 500;
        const dirn = k % 4 < 2 ? 1 : -1;
        const len = horiz ? W + 20 : H + 20;
        let p = ((t * speed * dirn + off) % len + len) % len - 10;
        const col = ['#d9534f', '#f4f1e8', '#3c8dff', '#ffb02e', '#2e9e5b', '#1b1e27'][k % 6];
        if (horiz) { R(ctx, p, lane - 1, 5, 3, col); if (night) R(ctx, dirn > 0 ? p + 5 : p - 1, lane, 1, 1, '#fff2a0'); }
        else { R(ctx, lane - 1, p, 3, 5, col); if (night) R(ctx, lane, dirn > 0 ? p + 5 : p - 1, 1, 1, '#fff2a0'); }
      }
      // moradores
      const effects = [];
      const people = [];
      const fx = !this.replay;
      for (const sp of this.sprites.values()) {
        const a = sp.a;
        let p = this.pos(sp, phase);
        if (fx && sp.tDeath != null && phase >= sp.tDeath && phase < sp.tDeath + 0.1) {
          const q = this.pos(sp, sp.tDeath - 0.001) || { x: sp.home.x, y: sp.home.y + 2 };
          effects.push({ kind: 'ghost', x: q.x, y: q.y, f: (phase - sp.tDeath) / 0.1 });
        }
        if (fx && sp.tBorn != null && phase >= sp.tBorn && phase < sp.tBorn + 0.06) effects.push({ kind: 'heart', x: sp.home.x, y: sp.home.y - 14, f: (phase - sp.tBorn) / 0.06, baby: true });
        if (!p) continue;
        people.push([p, sp]);
        if (fx && sp.tMarry != null && phase >= sp.tMarry && phase < sp.tMarry + 0.07) effects.push({ kind: 'heart', x: p.x, y: p.y - 9, f: (phase - sp.tMarry) / 0.07 });
        if (fx && sp.tReveal != null && phase >= sp.tReveal && phase < sp.tReveal + 0.06) effects.push({ kind: 'spark', x: p.x, y: p.y - 9, f: (phase - sp.tReveal) / 0.06 });
        if (fx && sp.tDisclose != null && phase >= sp.tDisclose && phase < sp.tDisclose + 0.05) effects.push({ kind: 'bang', x: p.x, y: p.y - 10 });
        if (fx && sp.flags.job && phase > 0.2 && phase < 0.4) effects.push({ kind: 'cloud', x: p.x, y: p.y - 10 });
        if (fx && (sp.flags.widow || sp.flags.lost) && phase > 0.5 && phase < 0.75) effects.push({ kind: 'tear', x: p.x, y: p.y - 4 });
      }
      people.sort((u, v) => u[0].y - v[0].y);
      for (const [p, sp] of people) {
        const a = sp.a;
        const revealed = this.replay || sp.tReveal == null || phase > sp.tReveal + 0.03;
        this.person(ctx, p.x, p.y, a, { walking: p.walking, bag: p.bag, idle: p.idle, protest: p.protest, protestColor: MOV_COLORS[[1, 2, 4].find((m) => a.m & m)] || '#ff9a2e', showDot: revealed && a.a >= 18 });
        if (this.focus === a.id) this.ring(ctx, p.x, p.y - 3, t);
      }
      for (const e of effects) this.effect(ctx, e, t);
      // noite
      const dark = phase < 0.1 ? 0.55 - phase * 2 : phase < 0.18 ? 0.35 * (1 - (phase - 0.1) / 0.08) : phase > 0.86 ? 0.55 : phase > 0.74 ? 0.55 * (phase - 0.74) / 0.12 : 0;
      if (dark > 0) {
        ctx.fillStyle = `rgba(10,16,48,${dark.toFixed(3)})`; ctx.fillRect(0, 0, W, H);
        // janelas e postes acesos por cima da escuridão
        if (dark > 0.25) {
          L.plots.forEach((p, k) => { const tracked = this.homePlots.has(k); const occ = tracked || hash(k, 77) < clamp(0.62 * popRatio + 0.12, 0.12, 0.97); if (occ) for (const wx of [p.x + 2, p.x + 10]) R(ctx, wx, p.y + 6, 2, 2, 'rgba(255,215,106,0.85)'); });
          for (const y of hCenter) for (let x = 6; x < W; x += 26) R(ctx, x, y - 5, 1, 1, 'rgba(255,240,170,0.9)');
        }
      }
      // ampliação
      const out = this.cv.getContext('2d');
      out.imageSmoothingEnabled = false;
      const s = Math.max(1, Math.floor(Math.min(this.cv.width / W, this.cv.height / H)));
      const ox = Math.floor((this.cv.width - W * s) / 2), oy = Math.floor((this.cv.height - H * s) / 2);
      out.fillStyle = '#0b0d14'; out.fillRect(0, 0, this.cv.width, this.cv.height);
      out.drawImage(this.low, 0, 0, W, H, ox, oy, W * s, H * s);
      this.view = { s, ox, oy };
    }

    church(ctx, b, wall, roof) {
      R(ctx, b.x, b.y + 10, b.w, b.h - 10, wall);
      R(ctx, b.x - 1, b.y + 8, b.w + 2, 3, roof);
      R(ctx, b.x + b.w / 2 - 3, b.y, 6, 10, wall); R(ctx, b.x + b.w / 2 - 4, b.y, 8, 2, roof);
      R(ctx, b.x + b.w / 2, b.y - 6, 1, 6, '#ffe9a6'); R(ctx, b.x + b.w / 2 - 2, b.y - 4, 5, 1, '#ffe9a6');
      for (let wx = b.x + 3; wx < b.x + b.w - 3; wx += 5) R(ctx, wx, b.y + 14, 2, 5, '#6a8acf');
      R(ctx, b.door.x - 2, b.y + b.h - 6, 4, 6, C.brown);
      ptext(ctx, 'IGREJA', b.x + 2, b.y + b.h - 13, '#3a2a1a');
    }
    scaffold(ctx, b, t) {
      R(ctx, b.x, b.y + 8, b.w, b.h - 8, '#a8a39a');
      for (let x = b.x; x <= b.x + b.w; x += 6) R(ctx, x, b.y + 2, 1, b.h - 2, '#ffb02e');
      for (let y = b.y + 4; y < b.y + b.h; y += 5) R(ctx, b.x, y, b.w, 1, '#ffb02e');
      ptext(ctx, 'OBRA', b.x + 7, b.y + 10, '#3a2a1a');
    }
    ring(ctx, x, y, t) {
      const r = 5 + Math.round((Math.sin(t * 6) + 1) * 1.5);
      ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x - r) + 0.5, Math.round(y - r) + 0.5, r * 2, r * 2);
      R(ctx, x, y - r - 5, 1, 3, '#ffe14a'); R(ctx, x - 1, y - r - 3, 3, 1, '#ffe14a');
    }
    effect(ctx, e, t) {
      if (e.kind === 'ghost') {
        const y = e.y - 4 - e.f * 24, a = (1 - e.f).toFixed(2);
        ctx.fillStyle = C.ghost + a + ')';
        ctx.fillRect(Math.round(e.x - 2), Math.round(y - 4), 5, 5); ctx.fillRect(Math.round(e.x - 2), Math.round(y + 1), 1, 2); ctx.fillRect(Math.round(e.x), Math.round(y + 1), 1, 2); ctx.fillRect(Math.round(e.x + 2), Math.round(y + 1), 1, 2);
        R(ctx, e.x - 1, y - 2, 1, 1, '#1b1e27'); R(ctx, e.x + 1, y - 2, 1, 1, '#1b1e27');
      } else if (e.kind === 'heart') {
        const y = Math.round(e.y - e.f * 6);
        R(ctx, e.x - 2, y, 2, 1, '#ff4f7a'); R(ctx, e.x + 1, y, 2, 1, '#ff4f7a'); R(ctx, e.x - 2, y + 1, 5, 1, '#ff4f7a'); R(ctx, e.x - 1, y + 2, 3, 1, '#ff4f7a'); R(ctx, e.x, y + 3, 1, 1, '#ff4f7a');
        if (e.baby) { R(ctx, e.x - 1, e.y + 10, 3, 2, '#ffe0c8'); R(ctx, e.x - 2, e.y + 11, 5, 2, '#ffb6d0'); }
      } else if (e.kind === 'spark') {
        const r = 1 + Math.round(e.f * 4), c = '#fff6b0';
        R(ctx, e.x, e.y - r, 1, 1, c); R(ctx, e.x, e.y + r, 1, 1, c); R(ctx, e.x - r, e.y, 1, 1, c); R(ctx, e.x + r, e.y, 1, 1, c); R(ctx, e.x, e.y, 1, 1, '#ffffff');
      } else if (e.kind === 'bang') { R(ctx, e.x, e.y - 3, 1, 3, '#ffffff'); R(ctx, e.x, e.y + 1, 1, 1, '#ffffff'); }
      else if (e.kind === 'cloud') { R(ctx, e.x - 2, e.y - 1, 5, 2, '#9aa0a8'); R(ctx, e.x - 1, e.y - 2, 3, 1, '#9aa0a8'); R(ctx, e.x - 1, e.y + 2, 1, 1, '#5a8fd8'); }
      else if (e.kind === 'tear') R(ctx, e.x + 1, e.y - 1, 1, 1, '#5aa2f0');
    }

    /* pessoa sob o cursor (coordenadas do canvas grande) */
    pick(mx, my, phase) {
      if (!this.view) return null;
      const x = (mx - this.view.ox) / this.view.s, y = (my - this.view.oy) / this.view.s;
      let best = null, bd = 6;
      for (const sp of this.sprites.values()) { const p = this.pos(sp, phase); if (!p) continue; const d = Math.hypot(p.x - x, p.y - 3 - y); if (d < bd) { bd = d; best = sp.a; } }
      return best;
    }
  }
  function initials(name) {
    const w = norm(name).split(/\s+/).filter((x) => x.length > 2 && !['DA', 'DO', 'DOS', 'DAS'].includes(x));
    const s = w.map((x) => x[0]).join('');
    return s.slice(0, 4) || 'NOVO';
  }

  City.SHIRT = SHIRT; City.STRAT_NAMES = STRAT_NAMES; City.ptext = ptext; City.textW = textW; City.W = W; City.H = H; City.PARTY_COLORS = PARTY_COLORS;
  City.dotLegend = [['#47e05a', '40+ anos restantes'], ['#ffe14a', '15 a 39'], ['#ff9a2e', '5 a 14'], ['#ff3b3b', 'menos de 5'], ['#5c6170', 'data em sigilo']];
  UI.City = City;
})(window.UI = window.UI || {});
