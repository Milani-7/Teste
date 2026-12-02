/* Player do filme "A Avaliação": agenda sincronizada à narração (film.json). */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pc = (x) => Math.round(100 * x) + '%';
  const INT = ['Paz', 'Ciência', 'Fé', 'Força', 'Natureza'];
  let film, world;

  function led(text) {
    const c = $('#ledc'), x = c.getContext('2d');
    x.clearRect(0, 0, c.width, c.height);
    const sc = Math.max(2, Math.min(6, Math.floor((c.width - 4) / (IsoWorld.textW(text, 1) + 1))));
    const w = IsoWorld.textW(text, sc);
    // segmentos apagados ao fundo
    IsoWorld.ptext(x, '8'.repeat(text.length).replace(/8/g, (m, i) => (text[i] === ' ' ? ' ' : '8')), Math.round((c.width - w) / 2), Math.round((c.height - 5 * sc) / 2), '#3a1010', sc);
    IsoWorld.ptext(x, text, Math.round((c.width - w) / 2), Math.round((c.height - 5 * sc) / 2), '#ff3b2a', sc);
  }
  function hud(fr, phase) {
    const h = fr.hud;
    const rem = Math.max(0, 100 - fr.year - (fr.year < 100 ? phase : 0));
    const A = Math.floor(rem), Dd = Math.floor((rem - A) * 365);
    led(fr.year >= 100 && phase > 0.15 ? 'HOJE' : `${String(A).padStart(2, '0')}A ${String(Dd).padStart(3, '0')}D`);
    $('#tls').textContent = `Ano ${fr.year} · ${h.pop.toLocaleString('pt-BR')} pessoas · 4 nações`;
    $('#tr').innerHTML = fr.nations.map((n, k) => `<div class="row"><i style="background:${film.nations[k].color}"></i><div><span class="nm">${film.nations[k].name}</span>${n.war >= 0 ? '<span class="badge war">GUERRA</span>' : ''}${n.member ? '<span class="badge cons">CONSELHO</span>' : ''}<div class="sub">${n.regime === 'autocracia' ? 'Autocracia' : 'Democracia'} · ${esc(n.leader)}</div></div><div style="text-align:right"><b>${pc(n.believe)}</b><div class="sub">foco: ${INT[n.top]}</div></div></div>`).join('') +
      `<div class="extra">${fr.councilFounded >= 0 && fr.councilFounded <= fr.year ? `Conselho da Terra: ${h.council} membros${fr.projects.length ? ' · ' + fr.projects.map((p) => ({ pontes: 'pontes', antena: 'antena', desarmamento: 'desarmamento', arca: 'arca' }[p])).join(', ') : ''}` : 'Sem aliança global'}<br>${fr.newFaith >= 0 && fr.newFaith <= fr.year ? `Os Avaliados: ${pc(h.faith)} dos adultos` : 'Nenhuma fé nova'}</div>`;
    const k = (v, l) => `<div class="k"><b>${v}</b><span>${l}</span></div>`;
    $('#bar').innerHTML = k(h.pop.toLocaleString('pt-BR'), 'População') + k(pc(h.believe), 'Acreditam') + k(h.wars ? `${h.wars} ativa` : '0', 'Guerras') + k(h.warDeaths, 'Mortos em guerra') + k(h.council || '—', 'Conselho') + k(pc(h.invest), 'Investimento') + k(Math.round(h.bolsa), 'Bolsa média');
  }
  function placeLed() {
    const p = world.screenOf(17.5, 17.5);
    const el = $('#led'); el.style.left = p.x + 'px'; el.style.top = (p.y - 40) + 'px';
    const tags = $('#tags');
    tags.innerHTML = [[8.5, 8.5], [26.5, 8.5], [8.5, 26.5], [26.5, 26.5]].map(([x, y], k) => { const q = world.screenOf(x, y); return `<div class="ntag" style="left:${q.x}px;top:${q.y - 120 + (k > 1 ? 40 : 0)}px;background:${film.nations[k].color}">${film.nations[k].name.toUpperCase()}</div>`; }).join('');
  }
  function makeOv(o) {
    const el = document.createElement('div'); el.className = 'ov';
    if (o.type === 'title') { el.classList.add('ov-title'); el.innerHTML = `<div class="h">${esc(o.heading)}</div><div class="s">${esc(o.sub)}</div>`; }
    else if (o.type === 'legend') { el.classList.add('ov-box'); el.style.top = '30%'; el.innerHTML = `<h3>A cor da roupa: o que cada um acha que será julgado</h3><div class="legend">${INT.map((n, k) => `<div><i style="background:${IsoWorld.SHIRT[k]}"></i>${n}</div>`).join('')}<div><i style="background:${IsoWorld.SHIRT_IND}"></i>Indeciso</div><div><i style="background:${IsoWorld.SHIRT_CET}"></i>Não acredita</div></div>`; }
    else if (o.type === 'nations') { el.classList.add('ov-box'); el.style.top = '30%'; el.innerHTML = `<h3>As quatro nações</h3><div class="legend">${film.nations.map((n, k) => `<div><i style="background:${n.color}"></i>${n.name}</div>`).join('')}</div>`; }
    else if (o.type === 'criteria') {
      el.classList.add('ov-box');
      el.innerHTML = `<h3>Os critérios da avaliação</h3><div class="crit"><div class="hd">Critério</div><div class="hd">Peso real (sorteado)</div><div class="hd">Aposta da humanidade</div><div class="hd">Nota do mundo</div>${o.crit.map((c) => `<div><b>${c.name}</b></div><div class="barw"><span style="width:${100 * c.w}%;background:#ffd84a"></span><em>${pc(c.w)}</em></div><div class="barw"><span style="width:${100 * c.bet}%;background:#5aa2f0"></span><em>${pc(c.bet)}</em></div><div class="barw"><span style="width:${c.score}%;background:${c.score >= 60 ? '#47c05a' : c.score >= 40 ? '#ffb02e' : '#e0413a'}"></span><em>${Math.round(c.score)}</em></div>`).join('')}</div>`;
    } else if (o.type === 'verdict') {
      el.classList.add('ov-title'); el.style.background = 'rgba(4,6,12,0.55)';
      const col = o.verdict === 'APROVADA' ? '#47e05a' : o.verdict === 'REPROVADA' ? '#ff4a3a' : '#ffd84a';
      el.innerHTML = `<div class="s" style="color:#fff">A humanidade foi</div><div class="h" style="color:${col}">${esc(o.verdict)}</div><div class="s" style="color:#fff">Nota ${Math.round(o.total)} de 100</div>`;
    } else if (o.type === 'survey') {
      el.classList.add('ov-box'); const s = o.survey, mx = Math.max(...Object.values(s));
      el.innerHTML = `<h3>A mesma história em 30 mundos</h3><div class="surv">${[['APROVADA', '#47c05a'], ['EM OBSERVAÇÃO', '#ffb02e'], ['REPROVADA', '#e0413a']].map(([k, c]) => `<div><span style="height:${Math.round(130 * s[k] / mx)}px;background:${c}"></span><b>${s[k]}</b><br>${k.toLowerCase()}</div>`).join('')}</div>`;
    }
    return el;
  }
  async function load(url) {
    film = await (await fetch(url)).json();
    world = new IsoWorld($('#world'));
    world.setFrame(film.frames[0]); world.replay = true; world.draw(0.4, 0);
    placeLed(); hud(film.frames[0], 0);
    return film.duration;
  }
  function apply(t, state) {
    let si = state.seg < 0 ? 0 : state.seg;
    while (si + 1 < film.segments.length && film.segments[si + 1].start <= t) si++;
    if (state.seg > si) si = film.segments.findIndex((s, k) => s.start <= t && (!film.segments[k + 1] || film.segments[k + 1].start > t));
    const seg = film.segments[si];
    if (si !== state.seg) { state.seg = si; world.setFrame(film.frames[Math.min(100, seg.year)]); world.replay = !!seg.replay; }
    const phase = seg.replay ? (seg.kind === 'intro' ? 0.3 + ((t - seg.start) / 30) % 0.4 : 0.42 + Math.min(0.12, (t - seg.start) / 200)) : Math.min(0.999, (t - seg.start) / seg.dur);
    const f = film.focus.find((x) => t >= x.t0 && t <= x.t1); world.focus = f ? f.id : null;
    world.draw(phase, t);
    hud(film.frames[Math.min(100, seg.year)], seg.replay ? 0 : phase);
    const li = film.lines.findIndex((l) => l.t0 - 0.12 <= t && t <= l.t1 + 0.35);
    if (li !== state.line) { state.line = li; const l = film.lines[li]; $('#sub').innerHTML = l ? `${l.tag ? `<span class="tag ${l.tag}">${l.tag}</span>` : ''}${esc(l.text)}` : ''; }
    const c = film.captions.find((x) => t >= x.t0 && t <= x.t1);
    const cap = $('#cap');
    if ((c ? c.text : '') !== state.cap) { state.cap = c ? c.text : ''; cap.textContent = state.cap; cap.className = ''; if (c) { if (/APROVADA|CONSELHO|REAL/.test(c.text)) cap.classList.add('good'); else if (/FALTAM|OBSERVA|AVALIADOS|ACREDITAM|DIA/.test(c.text)) cap.classList.add('mid'); requestAnimationFrame(() => cap.classList.add('on')); } }
    film.overlays.forEach((o, k) => {
      const on = t >= o.t0 && t <= o.t1;
      if (on && !state.ov.has(k)) { const el = makeOv(o); $('#ovs').appendChild(el); state.ov.set(k, el); requestAnimationFrame(() => el.classList.add('on')); }
      if (!on && state.ov.has(k)) { const el = state.ov.get(k); el.classList.remove('on'); state.ov.delete(k); setTimeout(() => el.remove(), 700); }
    });
  }
  function play() {
    return new Promise((resolve) => {
      const t0 = performance.now(); window.__t0 = Date.now();
      const state = { seg: -1, line: -2, cap: null, ov: new Map() };
      const tick = () => { const t = (performance.now() - t0) / 1000; apply(t, state); if (t >= film.duration) return resolve(t); requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
  }
  function at(t) { const state = { seg: -1, line: -2, cap: null, ov: new Map() }; $('#ovs').innerHTML = ''; apply(t, state); document.querySelectorAll('.ov').forEach((e) => e.classList.add('on')); $('#cap').classList.add('on'); }
  window.Film = { load, play, at };
})();
