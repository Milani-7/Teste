/* Mundo isométrico em pixel art: quatro nações separadas por rios, uma ilha central
   com o letreiro da contagem regressiva, e as pessoas da simulação andando pelas ruas.
   Resolução interna 640×360 (ampliada 2× sem suavização). */
(function (G) {
  'use strict';
  const W = 640, H = 360, T = 36; // mapa T×T
  const OX = 320, OY = 46;
  const iso = (x, y) => ({ x: OX + (x - y) * 8, y: OY + (x + y) * 4 });
  const hash = (a, b = 0) => { let h = (a * 2654435761) ^ (b * 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const NAT = ['#3c8dff', '#e0413a', '#2e9e5b', '#ffb02e'];
  const ROOF = [['#2f6fd0', '#5a9bf0'], ['#b8322c', '#e8574f'], ['#25804a', '#3fae68'], ['#d98f12', '#ffbf47']];
  const WALL = [['#c9d6ea', '#a7b6cf'], ['#d9c2bc', '#b9a09a'], ['#d7d0b0', '#b7ae8c'], ['#e6d3b0', '#c4b08c']];
  // cor da camisa = interpretação (crentes); cinza = indeciso; grafite = cético
  const SHIRT = ['#f4f1e8', '#3fd0ff', '#b07dff', '#ff4a3a', '#5ad45a'];
  const SHIRT_IND = '#a9adb5', SHIRT_CET = '#4b4f59';
  const SKIN = ['#f1c7a5', '#e0ac85', '#c68863', '#a0663f', '#7a4a2a'];

  /* --------- rasterização sem suavização --------- */
  function poly(ctx, pts, color) {
    let minY = Infinity, maxY = -Infinity;
    for (const p of pts) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
    ctx.fillStyle = color;
    for (let y = Math.ceil(minY); y < Math.ceil(maxY); y++) {
      const yc = y + 0.5; let x0 = Infinity, x1 = -Infinity;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i], b = pts[(i + 1) % pts.length];
        if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) { const x = a.x + (yc - a.y) * (b.x - a.x) / (b.y - a.y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      }
      if (x1 > x0) ctx.fillRect(Math.round(x0), y, Math.round(x1) - Math.round(x0), 1);
    }
  }
  const R = (ctx, x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), w, h); };
  function tile(ctx, x, y, c) { const p = iso(x, y); poly(ctx, [{ x: p.x, y: p.y }, { x: p.x + 8, y: p.y + 4 }, { x: p.x, y: p.y + 8 }, { x: p.x - 8, y: p.y + 4 }], c); }
  /* caixa isométrica: pegada (x,y,w,d) em ladrilhos, altura h em pixels */
  function box(ctx, x, y, w, d, h, top, left, right) {
    const a = iso(x, y), b = iso(x + w, y), c = iso(x + w, y + d), e = iso(x, y + d);
    const up = (p) => ({ x: p.x, y: p.y - h });
    poly(ctx, [e, c, up(c), up(e)], left);
    poly(ctx, [c, b, up(b), up(c)], right);
    poly(ctx, [up(a), up(b), up(c), up(e)], top);
    return { a, b, c, e, h };
  }
  function roofBox(ctx, x, y, w, d, h, wall, roof, k) {
    const bx = box(ctx, x, y, w, d, h, roof[1], wall[0], wall[1]);
    // janelas nas duas faces
    const winC = k.lit ? '#ffd76a' : '#2a2f3a';
    for (let t = 0.25; t < w; t += 0.5) {
      for (let z = 4; z < h - 2; z += 5) {
        const p = iso(x + t, y + d); R(ctx, p.x - 1, p.y - z - 3 + (0), 1, 2, k.lit && hash(x * 31 + t * 7 + z, y) < 0.7 ? winC : '#2a2f3a');
      }
    }
    for (let t = 0.25; t < d; t += 0.5) for (let z = 4; z < h - 2; z += 5) { const p = iso(x + w, y + t); R(ctx, p.x + 1, p.y - z - 3, 1, 2, k.lit && hash(x * 17 + t * 5 + z, y + 3) < 0.7 ? winC : '#2a2f3a'); }
    return bx;
  }
  function tree(ctx, x, y, s) {
    const p = iso(x + 0.5, y + 0.5);
    R(ctx, p.x, p.y - 3, 1, 3, '#6b4423');
    R(ctx, p.x - 2, p.y - 7 - s, 5, 4 + s, '#2f7a2a'); R(ctx, p.x - 1, p.y - 8 - s, 3, 1, '#3f9a35'); R(ctx, p.x - 1, p.y - 6 - s, 1, 1, '#4fae45');
  }

  /* --------- fonte 3×5 (mesma do resto do projeto) --------- */
  const GL = { A: [2, 5, 7, 5, 5], B: [6, 5, 6, 5, 6], C: [3, 4, 4, 4, 3], D: [6, 5, 5, 5, 6], E: [7, 4, 6, 4, 7], F: [7, 4, 6, 4, 4], G: [3, 4, 5, 5, 3], H: [5, 5, 7, 5, 5], I: [7, 2, 2, 2, 7], J: [1, 1, 1, 5, 2], K: [5, 5, 6, 5, 5], L: [4, 4, 4, 4, 7], M: [5, 7, 7, 5, 5], N: [6, 5, 5, 5, 5], O: [2, 5, 5, 5, 2], P: [6, 5, 6, 4, 4], Q: [2, 5, 5, 6, 3], R: [6, 5, 6, 5, 5], S: [3, 4, 2, 1, 6], T: [7, 2, 2, 2, 2], U: [5, 5, 5, 5, 7], V: [5, 5, 5, 5, 2], W: [5, 5, 7, 7, 5], X: [5, 5, 2, 5, 5], Y: [5, 5, 2, 2, 2], Z: [7, 1, 2, 4, 7], 0: [7, 5, 5, 5, 7], 1: [2, 6, 2, 2, 7], 2: [6, 1, 2, 4, 7], 3: [6, 1, 2, 1, 6], 4: [5, 5, 7, 1, 1], 5: [7, 4, 6, 1, 6], 6: [3, 4, 6, 5, 2], 7: [7, 1, 2, 2, 2], 8: [2, 5, 2, 5, 2], 9: [2, 5, 3, 1, 6], ' ': [0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 2], ':': [0, 2, 0, 2, 0], '-': [0, 0, 7, 0, 0], '!': [2, 2, 2, 0, 2], '%': [5, 1, 2, 4, 5], '?': [6, 1, 2, 0, 2] };
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  function ptext(ctx, str, x, y, color, sc = 1) { ctx.fillStyle = color; let cx = x; for (const ch of norm(str)) { const g = GL[ch] || GL['?']; for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) if (g[r] & (4 >> c)) ctx.fillRect(cx + c * sc, y + r * sc, sc, sc); cx += 4 * sc; } return cx - x; }
  const textW = (s, sc = 1) => norm(s).length * 4 * sc - sc;

  /* --------- mapa --------- */
  function buildMap() {
    const land = [], nation = [], road = [];
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const dx = (x - 17.5) / 16.2, dy = (y - 17.5) / 16.2;
      const r = Math.pow(Math.abs(dx), 3.2) + Math.pow(Math.abs(dy), 3.2) + (hash(x, y) - 0.5) * 0.12;
      let isLand = r < 1;
      const river = (x === 17 || x === 18 || y === 17 || y === 18);
      const center = x >= 15 && x <= 20 && y >= 15 && y <= 20;
      if (river && !(center && (x >= 16 && x <= 19 && y >= 16 && y <= 19))) isLand = false;
      if (center && Math.abs(x - 17.5) + Math.abs(y - 17.5) > 3.2) isLand = isLand && !river;
      const k = y * T + x;
      land[k] = isLand;
      nation[k] = center && Math.abs(x - 17.5) <= 2 && Math.abs(y - 17.5) <= 2 ? -1 : x < 17 && y < 17 ? 0 : x > 18 && y < 17 ? 1 : x < 17 && y > 18 ? 2 : x > 18 && y > 18 ? 3 : -2;
      // ruas a cada 4 ladrilhos dentro de cada nação
      const lx = x < 17 ? 16 - x : x - 19, ly = y < 17 ? 16 - y : y - 19;
      road[k] = isLand && nation[k] >= 0 && (lx % 4 === 1 || ly % 4 === 1) && lx <= 13 && ly <= 13;
    }
    // lotes por nação, ordenados do interior para a costa
    const lots = [[], [], [], []];
    for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
      const k = y * T + x; const n = nation[k];
      if (n < 0 || !land[k] || road[k]) continue;
      const cx = n % 2 === 0 ? 8.5 : 26.5, cy = n < 2 ? 8.5 : 26.5;
      lots[n].push({ x, y, d: Math.hypot(x - cx, y - cy) + hash(x, y) * 0.3, coast: [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => !land[(y + b) * T + x + a]) });
    }
    for (const L of lots) L.sort((a, b) => a.d - b.d);
    // edifícios especiais: os primeiros lotes de cada nação
    const special = lots.map((L) => {
      const take = (pred) => { const i = L.findIndex((l) => !l.used && pred(l)); if (i < 0) return null; L[i].used = true; return L[i]; };
      const toward = (n, l) => { const nx = n % 2 === 0 ? 1 : -1, ny = n < 2 ? 1 : -1; return (l.x - (n % 2 === 0 ? 8.5 : 26.5)) * nx + (l.y - (n < 2 ? 8.5 : 26.5)) * ny; };
      const n = lots.indexOf(L);
      return {
        palacio: take(() => true), escola: take(() => true), hospital: take(() => true), banco: take(() => true),
        quartel: take((l) => toward(n, l) > 2), laboratorio: take((l) => toward(n, l) < -2), fabrica: take((l) => l.d > 3),
        templos: [0, 1, 2, 3, 4, 5].map(() => take((l) => l.d > 2)), avaliados: take((l) => l.d > 3), cemiterio: take((l) => l.d > 4 && !l.coast), praca: take((l) => l.d > 1),
      };
    });
    for (const L of lots) { const rest = L.filter((l) => !l.used); rest.forEach((l, i) => (l.kind = l.coast ? 'campo' : 'casa')); }
    return { land, nation, road, lots, special };
  }

  /* --------- caminho por ruas (em ladrilhos) --------- */
  function nearestRoad(M, p) {
    let best = null, bd = 1e9;
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) { const x = p.x + dx, y = p.y + dy; if (x < 0 || y < 0 || x >= T || y >= T) continue; if (M.road[y * T + x]) { const d = Math.abs(dx) + Math.abs(dy); if (d < bd) { bd = d; best = { x, y }; } } }
    return best || p;
  }
  function route(M, a, b) {
    const ra = nearestRoad(M, a), rb = nearestRoad(M, b);
    const pts = [{ x: a.x + 0.5, y: a.y + 0.5 }, { x: ra.x + 0.5, y: ra.y + 0.5 }, { x: rb.x + 0.5, y: ra.y + 0.5 }, { x: rb.x + 0.5, y: rb.y + 0.5 }, { x: b.x + 0.5, y: b.y + 0.5 }];
    let len = 0; for (let k = 1; k < pts.length; k++) len += Math.abs(pts[k].x - pts[k - 1].x) + Math.abs(pts[k].y - pts[k - 1].y);
    return { pts, len: Math.max(0.01, len) };
  }
  function along(rt, f) {
    let d = clamp(f, 0, 1) * rt.len;
    for (let k = 1; k < rt.pts.length; k++) { const p = rt.pts[k - 1], q = rt.pts[k]; const s = Math.abs(q.x - p.x) + Math.abs(q.y - p.y); if (d <= s) { const t = s ? d / s : 0; return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }; } d -= s; }
    const l = rt.pts[rt.pts.length - 1]; return { x: l.x, y: l.y };
  }

  class World {
    constructor(canvas) {
      this.cv = canvas; this.low = document.createElement('canvas'); this.low.width = W; this.low.height = H; this.lx = this.low.getContext('2d');
      this.M = buildMap(); this.frame = null; this.base = null; this.focus = null; this.sprites = new Map(); this.homeLots = [[], [], [], []];
      for (let n = 0; n < 4; n++) this.homeLots[n] = this.M.lots[n].filter((l) => l.kind === 'casa');
    }
    homeOf(a) { const L = this.homeLots[a.n]; return L[Math.floor(hash(a.home, 3) * L.length)] || this.M.special[a.n].palacio; }
    setFrame(fr) {
      this.frame = fr; this.base = null; this.replay = false;
      const S = this.M.special;
      const keep = new Set();
      for (const a of fr.agents) {
        keep.add(a.id);
        let sp = this.sprites.get(a.id); if (!sp) { sp = { id: a.id }; this.sprites.set(a.id, sp); }
        sp.a = a; sp.h = hash(a.id, fr.year);
        const home = this.homeOf(a), sn = S[a.n];
        const ev = a.ev || [];
        let dest = null, outdoor = false;
        const atWar = fr.nations[a.n].war >= 0;
        if (a.age < 6) dest = null;
        else if (a.age < 18) dest = sn.escola;
        else if (a.age >= 66) { dest = sn.praca; outdoor = true; }
        else dest = [sn.fabrica, sn.fabrica, sn.banco, sn.escola, sn.laboratorio, sn.quartel, sn.templos[0], sn.palacio, sn.hospital, sn.praca][a.prof] || sn.fabrica;
        if (a.prof === 0 && a.age >= 18 && a.age < 66) { const fields = this.M.lots[a.n].filter((l) => l.kind === 'campo'); dest = fields[Math.floor(hash(a.id, 9) * fields.length)] || sn.praca; outdoor = true; }
        if (a.prof === 5 && atWar && a.age >= 18) { dest = this.front(a.n, fr.nations[a.n].war, a.id); outdoor = true; sp.soldier = true; } else sp.soldier = false;
        if (a.prof === 9) outdoor = true;
        const j = sp.h * 0.06;
        sp.legs = [];
        sp.home = home;
        if (dest) {
          const go = 0.15 + j, back = 0.6 + j;
          sp.legs.push({ t0: go, t1: go + 0.1, rt: route(this.M, home, dest) });
          const spot = { x: dest.x + 0.2 + hash(a.id, 4) * 0.6, y: dest.y + 0.2 + hash(a.id, 5) * 0.6 };
          sp.legs.push({ t0: go + 0.1, t1: back, stay: spot, visible: outdoor });
          // noite: templo para quem tem fé; praça para alguns
          let ev2 = null;
          if (a.s === 2 && a.interp === 2 && a.age >= 14) ev2 = a.rel === 4 ? sn.avaliados : sn.templos[a.rel % 6];
          else if (hash(a.id, 6) < 0.25) ev2 = sn.praca;
          if (ev2) {
            const s2 = { x: ev2.x + 0.2 + hash(a.id, 7) * 0.6, y: ev2.y + 0.2 + hash(a.id, 8) * 0.6 };
            sp.legs.push({ t0: back, t1: back + 0.06, rt: route(this.M, dest, ev2) });
            sp.legs.push({ t0: back + 0.06, t1: 0.77 + j, stay: s2, visible: true });
            sp.legs.push({ t0: 0.77 + j, t1: 0.85 + j, rt: route(this.M, ev2, home) });
          } else sp.legs.push({ t0: back, t1: back + 0.1, rt: route(this.M, dest, home) });
        } else sp.legs.push({ t0: 0.3 + j, t1: 0.6 + j, stay: { x: home.x + 0.5 + (hash(a.id, 2) - 0.5) * 0.6, y: home.y + 1.1 }, visible: true });
        sp.tDeath = ev.includes('morreu') || ev.includes('morreu-guerra') ? 0.3 + hash(a.id, 11) * 0.4 : null;
        sp.war = ev.includes('morreu-guerra');
        sp.tBorn = ev.includes('nasceu') ? 0.2 + hash(a.id, 12) * 0.5 : null;
        sp.tMarry = ev.includes('casou') ? 0.3 + hash(Math.min(a.id, a.sp), 13) * 0.4 : null;
        sp.tConv = ev.includes('converteu') || ev.includes('fundou') ? 0.4 + hash(a.id, 14) * 0.3 : null;
        sp.refugee = ev.includes('refugiado');
      }
      for (const id of [...this.sprites.keys()]) if (!keep.has(id)) this.sprites.delete(id);
    }
    front(n, enemy, id) {
      // linha de frente: margem do rio entre as duas nações (ou o centro, se não forem vizinhas)
      const mx = n % 2 === 0 ? 15.5 : 19.5, my = n < 2 ? 15.5 : 19.5;
      const ex = enemy % 2 === 0 ? 15.5 : 19.5, ey = enemy < 2 ? 15.5 : 19.5;
      const t = hash(id, 21);
      if (mx !== ex && my === ey) return { x: mx + (n % 2 === 0 ? 0 : 0), y: (n < 2 ? 3 : 20) + t * 13 };
      if (my !== ey && mx === ex) return { x: (n % 2 === 0 ? 3 : 20) + t * 13, y: my };
      return { x: mx + (t - 0.5) * 2, y: my + (hash(id, 22) - 0.5) * 2 };
    }
    pos(sp, phase) {
      if (!this.replay) { if (sp.tBorn != null && phase < sp.tBorn) return null; if (sp.tDeath != null && phase > sp.tDeath) return null; }
      else if (sp.tDeath != null) return null;
      for (const g of sp.legs) {
        if (phase < g.t0 || phase >= g.t1) continue;
        if (g.rt) return Object.assign(along(g.rt, (phase - g.t0) / (g.t1 - g.t0)), { walk: true });
        if (!g.visible) return null;
        return { x: g.stay.x + (Math.sin(phase * 50 + sp.h * 20) > 0.7 ? 0.08 : 0), y: g.stay.y };
      }
      return null;
    }

    /* ---------- camada estática do ano ---------- */
    drawBase(ctx) {
      const fr = this.frame, M = this.M, Y = fr.year;
      ctx.fillStyle = '#1d5f9e'; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 260; i++) R(ctx, hash(i, 1) * W, hash(i, 2) * H, 2, 1, hash(i, 3) < 0.5 ? '#2a72b5' : '#3b86c8');
      const war = fr.nations.map((n) => n.warDamage || 0);
      // terreno
      for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
        const k = y * T + x;
        if (!M.land[k]) continue;
        const n = M.nation[k];
        let c = n === -1 ? '#cdb98a' : ((x + y) % 2 ? '#5ea24a' : '#579a44');
        if (M.road[k]) c = '#6c6e76';
        tile(ctx, x, y, c);
        // borda de areia no litoral
        if ([[1, 0], [0, 1], [-1, 0], [0, -1]].some(([a, b]) => !M.land[(y + b) * T + x + a])) { const p = iso(x, y); R(ctx, p.x - 2, p.y + 6, 4, 1, '#e1cf96'); }
      }
      // pontes construídas
      const br = fr.bridges || {};
      const bridge = (x0, y0, x1, y1) => { for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) tile(ctx, x, y, '#9a7a52'); };
      if (br['0-1'] > 0 && br['0-1'] <= Y) bridge(17, 9, 18, 9);
      if (br['2-3'] > 0 && br['2-3'] <= Y) bridge(17, 26, 18, 26);
      if (br['0-2'] > 0 && br['0-2'] <= Y) bridge(9, 17, 9, 18);
      if (br['1-3'] > 0 && br['1-3'] <= Y) bridge(26, 17, 26, 18);
      // objetos, do fundo para a frente
      const objs = [];
      for (let n = 0; n < 4; n++) {
        const st = fr.nations[n], S = M.special[n];
        const night = false;
        // floresta e campos conforme a cobertura florestal
        const fields = M.lots[n].filter((l) => l.kind === 'campo');
        const nForest = Math.round(fields.length * clamp(st.forest * 1.4, 0, 1));
        fields.forEach((l, i) => objs.push({ d: l.x + l.y, f: () => { if (i < nForest) { tree(ctx, l.x, l.y, 0); if (hash(l.x, l.y) < 0.5) tree(ctx, l.x + 0.3, l.y - 0.3, 1); } else { tile(ctx, l.x, l.y, (l.x + l.y) % 2 ? '#b9a64e' : '#a5963f'); const p = iso(l.x, l.y); for (let q = 0; q < 3; q++) R(ctx, p.x - 4 + q * 3, p.y + 3, 1, 2, '#7c8a2c'); } } }));
        // casas: ocupação acompanha a população; perto da frente de batalha, ruínas
        const occRatio = clamp(st.pop / 250, 0.25, 1.4);
        this.homeLots[n].forEach((l, i) => {
          const occ = hash(i, n * 7 + 1) < occRatio * 0.8;
          const nearFront = war[n] > 0 && hash(i, n * 13 + Y) < war[n] / 30 && this.isFrontSide(n, st.war >= 0 ? st.war : st.lastEnemy, l);
          objs.push({ d: l.x + l.y, f: () => {
            if (nearFront) { tile(ctx, l.x, l.y, '#5a5048'); const p = iso(l.x, l.y); R(ctx, p.x - 3, p.y + 1, 3, 2, '#3a3430'); R(ctx, p.x + 1, p.y + 3, 2, 2, '#7a6a5a'); return; }
            const tall = hash(i, n) < 0.18 + 0.1 * Math.min(2, (st.gdpRatio || 1) - 1);
            roofBox(ctx, l.x + 0.15, l.y + 0.15, 0.7, 0.7, tall ? 14 : 7, occ ? WALL[n] : ['#8e8a84', '#77736e'], occ ? ROOF[n] : ['#5a5652', '#6a6662'], { lit: occ && this.nightLit });
          } });
        });
        // especiais
        const add = (l, h, wall, roof, label, extra) => { if (!l) return; objs.push({ d: l.x + l.y + 0.5, f: () => { roofBox(ctx, l.x + 0.05, l.y + 0.05, 0.9, 0.9, h, wall, roof, { lit: this.nightLit }); if (extra) extra(iso(l.x + 0.5, l.y + 0.5)); } }); };
        add(S.palacio, 18, ['#ece6d6', '#cfc8b5'], [NAT[n], NAT[n]], 'GOV', (p) => { R(ctx, p.x, p.y - 30, 1, 9, '#e8e8e8'); R(ctx, p.x + 1, p.y - 30, 5, 3, NAT[n]); });
        add(S.escola, 9, ['#f0d9a6', '#d4bd8a'], ['#c0703a', '#e08a4a']);
        add(S.hospital, 11, ['#f4f4f4', '#d8d8d8'], ['#d8d8d8', '#f0f0f0'], null, (p) => { R(ctx, p.x - 1, p.y - 16, 3, 1, '#e0413a'); R(ctx, p.x, p.y - 17, 1, 3, '#e0413a'); });
        add(S.banco, 13, ['#d6dbe2', '#b6bcc6'], ['#7d8aa0', '#9aa6ba'], null, (p) => { const crash = (st.bolsa || 100) < 70; R(ctx, p.x - 2, p.y - 19, 5, 2, crash ? '#e0413a' : '#47c05a'); });
        // quartel: tanques conforme o poder militar
        add(S.quartel, 8, ['#8a8f6a', '#73785a'], ['#5d6447', '#6e7656'], null, (p) => { const tanks = Math.min(5, Math.round(st.M / 40)); for (let k = 0; k < tanks; k++) { R(ctx, p.x - 8 + k * 4, p.y + 4, 3, 2, '#4d5a3a'); R(ctx, p.x - 7 + k * 4, p.y + 3, 1, 1, '#3a4430'); } });
        // laboratório: a antena cresce com a ciência acumulada
        add(S.laboratorio, 10, ['#e6edf3', '#c8d2dc'], ['#9fb8cc', '#bcd2e2'], null, (p) => { const hh = Math.min(26, 6 + Math.round(st.sciRatio * 4)); R(ctx, p.x, p.y - 12 - hh, 1, hh, '#c8d0d8'); R(ctx, p.x - 3, p.y - 14 - hh, 7, 2, '#e8eef4'); });
        add(S.fabrica, 12, ['#b8aea0', '#9c9284'], ['#6a5a4a', '#7a6a5a'], null, (p) => { R(ctx, p.x + 2, p.y - 22, 2, 8, '#7a6a5a'); });
        // templos: número conforme o gasto em fé
        S.templos.forEach((l, k) => { if (l && k < (st.temples || 1)) add(l, 12, ['#f0e8d8', '#d8ceb8'], ['#8a5aa6', '#a676c2'], null, (p) => { R(ctx, p.x, p.y - 22, 1, 5, '#ffe9a6'); R(ctx, p.x - 1, p.y - 21, 3, 1, '#ffe9a6'); }); });
        if (S.avaliados && fr.newFaith >= 0 && fr.newFaith <= Y) add(S.avaliados, 16, ['#f6efe0', '#ddd2b8'], ['#e6a23c', '#ffc35a'], null, (p) => { R(ctx, p.x - 2, p.y - 25, 5, 5, '#ffe14a'); R(ctx, p.x - 1, p.y - 24, 3, 3, '#fff6c0'); });
        if (S.cemiterio) objs.push({ d: S.cemiterio.x + S.cemiterio.y, f: () => { tile(ctx, S.cemiterio.x, S.cemiterio.y, '#3d6b34'); const g = Math.min(14, Math.ceil((fr.graves[n] || 0) / 8)); const p = iso(S.cemiterio.x, S.cemiterio.y); for (let k = 0; k < g; k++) R(ctx, p.x - 5 + (k % 5) * 2 + Math.floor(k / 5), p.y + 2 + Math.floor(k / 5) * 2, 1, 2, '#c9ccd4'); } });
        if (S.praca) objs.push({ d: S.praca.x + S.praca.y, f: () => { tile(ctx, S.praca.x, S.praca.y, '#c9b48a'); const p = iso(S.praca.x, S.praca.y); R(ctx, p.x - 1, p.y + 2, 3, 2, '#5aa2f0'); } });
      }
      // ilha central: projetos do Conselho
      const pr = fr.projects || [];
      objs.push({ d: 35.2, f: () => {
        if (fr.councilFounded >= 0 && fr.councilFounded <= Y) { const b = roofBox(ctx, 15.9, 18.4, 1.3, 1.1, 12, ['#f4f4f4', '#dcdcdc'], ['#cfd8e4', '#e8eef6'], { lit: this.nightLit }); const p = iso(16.5, 19); for (let k = 0; k < 4; k++) { R(ctx, p.x - 9 + k * 6, p.y - 22, 1, 6, '#e8e8e8'); R(ctx, p.x - 8 + k * 6, p.y - 22, 3, 2, NAT[k]); } }
        if (pr.includes('arca')) { const p = iso(19, 16.4); poly(ctx, [{ x: p.x, y: p.y - 16 }, { x: p.x + 8, y: p.y + 2 }, { x: p.x - 8, y: p.y + 2 }], '#e6c35a'); poly(ctx, [{ x: p.x, y: p.y - 16 }, { x: p.x + 8, y: p.y + 2 }, { x: p.x + 1, y: p.y + 2 }], '#c9a440'); }
        if (pr.includes('antena')) { const p = iso(16.2, 16.4); R(ctx, p.x, p.y - 24, 2, 24, '#c8d0d8'); poly(ctx, [{ x: p.x - 9, y: p.y - 30 }, { x: p.x + 11, y: p.y - 34 }, { x: p.x + 9, y: p.y - 24 }, { x: p.x - 7, y: p.y - 22 }], '#e8eef4'); R(ctx, p.x + 1, p.y - 30, 1, 1, '#ff3b3b'); }
      } });
      objs.sort((a, b) => a.d - b.d);
      for (const o of objs) o.f();
      // torre do letreiro (o letreiro em si é desenhado por cima, em alta resolução)
      const c = iso(17.5, 17.5);
      R(ctx, c.x - 1, c.y - 18, 3, 20, '#3a3f48'); R(ctx, c.x - 4, c.y, 9, 2, '#2a2f38');
    }
    isFrontSide(n, enemy, l) {
      if (enemy == null || enemy < 0) return false;
      const sx = n % 2 === 0 ? 1 : -1, sy = n < 2 ? 1 : -1;
      const ex = enemy % 2 === n % 2 ? 0 : 1, ey = (enemy < 2) === (n < 2) ? 0 : 1;
      const lx = n % 2 === 0 ? l.x : 35 - l.x, ly = n < 2 ? l.y : 35 - l.y;
      return (ex && lx > 11) || (ey && ly > 11) || (!ex && !ey);
    }

    draw(phase, t) {
      const fr = this.frame; if (!fr) return;
      const ctx = this.lx;
      const night = phase < 0.12 || phase > 0.82;
      if (!this.base || this.baseNight !== night) { this.nightLit = night; this.base = document.createElement('canvas'); this.base.width = W; this.base.height = H; this.drawBase(this.base.getContext('2d')); this.baseNight = night; }
      ctx.drawImage(this.base, 0, 0);
      // pessoas
      const fx = !this.replay;
      const list = [];
      for (const sp of this.sprites.values()) {
        const p = this.pos(sp, phase);
        if (fx && sp.tDeath != null && phase >= sp.tDeath && phase < sp.tDeath + 0.1) { const q = this.pos(sp, sp.tDeath - 0.001) || { x: sp.home.x + 0.5, y: sp.home.y + 1 }; this.ghost(ctx, q, (phase - sp.tDeath) / 0.1, sp.war); }
        if (!p) continue;
        list.push([p, sp]);
      }
      list.sort((a, b) => a[0].x + a[0].y - b[0].x - b[0].y);
      for (const [p, sp] of list) {
        const a = sp.a, s = iso(p.x, p.y);
        const x = Math.round(s.x), y = Math.round(s.y);
        const child = a.age < 12;
        const shirt = a.age < 12 ? '#d9c27a' : a.s === 2 ? SHIRT[a.interp] : a.s === 1 ? SHIRT_IND : SHIRT_CET;
        const h = child ? 3 : 4;
        R(ctx, x, y - h, 2, 1, a.age >= 65 ? '#d8d8d8' : '#2b1d14');
        R(ctx, x, y - h + 1, 2, 1, SKIN[a.id % 5]);
        R(ctx, x, y - h + 2, 2, child ? 1 : 2, sp.soldier ? '#5d6a3a' : shirt);
        if (sp.soldier && fx && Math.sin(t * 9 + a.id) > 0.92) R(ctx, x + (a.n % 2 ? -2 : 3), y - 3, 1, 1, '#fff2a0');
        if (fx && sp.tMarry != null && phase >= sp.tMarry && phase < sp.tMarry + 0.07) { R(ctx, x - 1, y - 9, 2, 1, '#ff4f7a'); R(ctx, x + 2, y - 9, 2, 1, '#ff4f7a'); R(ctx, x - 1, y - 8, 5, 1, '#ff4f7a'); R(ctx, x, y - 7, 3, 1, '#ff4f7a'); }
        if (fx && sp.tConv != null && phase >= sp.tConv && phase < sp.tConv + 0.06) { R(ctx, x, y - 9, 1, 1, '#ffe14a'); R(ctx, x - 1, y - 8, 3, 1, '#ffe14a'); R(ctx, x, y - 7, 1, 1, '#ffe14a'); }
        if (this.focus === a.id) this.ring(ctx, x, y - 2, t);
      }
      // guerra: explosões e fumaça na linha de frente
      for (const w of fr.wars || []) {
        const A = w.a, B = w.b;
        for (let k = 0; k < 7; k++) {
          const pr = (t * 0.7 + k / 7) % 1;
          const f = this.front(B, A, 1000 + k * 37 + Math.floor(t * 0.7 + k / 7) * 11);
          const s = iso(f.x + (hash(k, 77) - 0.5) * 2, f.y + (hash(k, 78) - 0.5) * 2);
          if (pr < 0.25) { const r = Math.round(pr * 16); R(ctx, s.x - r, s.y - r, r * 2 + 1, r * 2 + 1, pr < 0.1 ? '#fff2a0' : '#ff8a2a'); R(ctx, s.x - 1, s.y - 1, 3, 3, '#ffe14a'); }
          else { const sy = Math.round((pr - 0.25) * 24); R(ctx, s.x - 2, s.y - 4 - sy, 4, 3, `rgba(90,90,95,${(1 - pr).toFixed(2)})`); }
        }
      }
      // noite
      const dark = phase < 0.1 ? 0.5 - phase * 2 : phase < 0.18 ? 0.3 * (1 - (phase - 0.1) / 0.08) : phase > 0.88 ? 0.5 : phase > 0.76 ? 0.5 * (phase - 0.76) / 0.12 : 0;
      if (dark > 0) { ctx.fillStyle = `rgba(8,12,40,${dark.toFixed(3)})`; ctx.fillRect(0, 0, W, H); }
      // nave na aproximação final: cresce e desce em direção à ilha central
      if (fr.sighted >= 0 && fr.year >= fr.sighted) {
        const k = clamp((fr.year - fr.sighted + phase) / Math.max(1, 100 - fr.sighted), 0, 1);
        const c = iso(17.5, 17.5);
        const sx = Math.round(W * 0.5 + 140 * (1 - k)), sy = Math.round(14 + k * (c.y - 120)), r = Math.round(3 + k * 16);
        for (let dy = -Math.round(r * 0.45); dy <= Math.round(r * 0.3); dy++) { const half = Math.round(r * 2 * Math.sqrt(Math.max(0, 1 - Math.pow(dy / (r * 0.5), 2)))); R(ctx, sx - half, sy + dy, half * 2 + 1, 1, dy < 0 ? '#dfe6f0' : '#9aa6b8'); }
        for (let dy = -Math.round(r * 0.8); dy < -Math.round(r * 0.35); dy++) { const half = Math.round(r * 0.7 * Math.sqrt(Math.max(0, 1 - Math.pow((dy + r * 0.45) / (r * 0.45), 2)))); R(ctx, sx - half, sy + dy, half * 2 + 1, 1, '#8fe3ff'); }
        for (let q = -3; q <= 3; q++) R(ctx, sx + Math.round(q * r * 0.55), sy + 1, 1, 1, Math.floor(t * 5 + q) % 2 ? '#7ae0ff' : '#ffe14a');
        if (fr.year === 100 && phase > 0.4) poly(ctx, [{ x: sx - r, y: sy + 2 }, { x: sx + r, y: sy + 2 }, { x: c.x + 36, y: c.y + 6 }, { x: c.x - 36, y: c.y + 6 }], `rgba(170,235,255,${Math.min(0.42, phase - 0.4).toFixed(2)})`);
      }
      const out = this.cv.getContext('2d'); out.imageSmoothingEnabled = false;
      out.drawImage(this.low, 0, 0, W, H, 0, 0, this.cv.width, this.cv.height);
    }
    ghost(ctx, q, f, war) {
      const s = iso(q.x, q.y); const y = s.y - 4 - f * 18; const a = (1 - f).toFixed(2);
      ctx.fillStyle = (war ? 'rgba(255,170,150,' : 'rgba(235,240,255,') + a + ')';
      ctx.fillRect(Math.round(s.x - 1), Math.round(y - 3), 4, 4); ctx.fillRect(Math.round(s.x - 1), Math.round(y + 1), 1, 1); ctx.fillRect(Math.round(s.x + 1), Math.round(y + 1), 1, 1);
    }
    ring(ctx, x, y, t) { const r = 4 + Math.round((Math.sin(t * 6) + 1)); ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 1; ctx.strokeRect(x - r + 0.5, y - r + 0.5, r * 2 + 1, r * 2 + 1); R(ctx, x, y - r - 5, 1, 3, '#ffe14a'); }
    screenOf(tx, ty) { const p = iso(tx, ty); return { x: p.x * this.cv.width / W, y: p.y * this.cv.height / H }; }
  }
  World.W = W; World.H = H; World.SHIRT = SHIRT; World.SHIRT_IND = SHIRT_IND; World.SHIRT_CET = SHIRT_CET; World.NAT = NAT; World.ptext = ptext; World.textW = textW;
  G.IsoWorld = World;
})(typeof window !== 'undefined' ? window : globalThis);
