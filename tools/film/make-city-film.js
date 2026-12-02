// Filme da cidade: roteiro + quadros da cidade + agenda sincronizada com a narração.
// Etapa 1: node make-city-film.js script <semente> <pop> <anos> <pasta>   -> cues.json (para a síntese de voz) e frames.json
// Etapa 2: (python tts.py cues.json modelo pasta/audio)
// Etapa 3: node make-city-film.js schedule <pasta>                        -> cityfilm.json e narration.wav
const fs = require('fs'), path = require('path');
const mode = process.argv[2];
const log = (...a) => process.stderr.write(a.join(' ') + '\n');

if (mode === 'script') {
  const PT = require('../../tests/load.js');
  const { build } = require('./make-script.js');
  const seed = process.argv[3] || 'peso-do-tempo', POP = +(process.argv[4] || 100000), YEARS = +(process.argv[5] || 100), out = process.argv[6];
  fs.mkdirSync(out, { recursive: true });
  const { film, S } = build(seed, POP, YEARS);
  // personagens narrados devem morar no bairro
  const chars = new Set();
  for (const sc of film.scenes) if (sc.kind === 'people') for (const p of sc.people) chars.add(p.id);
  log('personagens', [...chars].join(','));
  // segunda passagem determinística, agora rastreando o bairro
  const S2 = PT.Sim.create({ seed, popSize: POP });
  const T = new PT.CityTrack(S2, { force: [...chars] });
  const frames = [T.frame(S2)];
  for (let y = 1; y <= YEARS; y++) { PT.Sim.step(S2); frames.push(T.frame(S2)); }
  const same = S2.history[YEARS].population === S.history[YEARS].population && S2.history[YEARS].gdp === S.history[YEARS].gdp;
  log('mesma história na segunda passagem:', same);
  if (!same) process.exit(1);
  const present = new Set(); frames.forEach((fr) => fr.agents.forEach((a) => present.add(a.id)));
  log('personagens presentes no bairro:', [...chars].filter((c) => present.has(c)).length, 'de', chars.size);
  // ---- roteiro em "deixas" ancoradas em anos ----
  const cues = [];
  let decade = 0, stage = 'intro';
  const yearOf = (txt) => { const m = /(?:Ano|no ano) (\d+):/.exec(txt); return m ? +m[1] : null; };
  for (const sc of film.scenes) {
    if (sc.kind === 'title' && /^Anos (\d+)/.test(sc.heading)) { decade = +/^Anos (\d+)/.exec(sc.heading)[1]; stage = 'decade'; }
    if (sc.kind === 'title' && /Dia da Revelação/.test(sc.heading)) { stage = 'decade'; decade = 0; }
    if (sc.kind === 'title' && /^Cem anos/.test(sc.heading)) stage = 'outro';
    const cue = { kind: sc.kind, lines: sc.lines, overlay: null, focus: null };
    // comentários temáticos só em algumas décadas, para o filme não ficar longo demais
    const isTopic = stage === 'decade' && sc.kind !== 'title' && sc.kind !== 'people' && !sc.lines.some((l) => l.tag === 'EVENTO');
    if (isTopic && decade > 0 && ![20, 50, 80].includes(decade)) continue;
    if (stage === 'intro') { cue.anchor = 'intro'; cue.overlay = { type: 'title', heading: sc.heading, sub: sc.sub }; }
    else if (stage === 'outro') {
      cue.anchor = 'outro';
      if (sc.kind === 'title') cue.overlay = { type: 'title', heading: sc.heading, sub: sc.sub, dim: true };
      else cue.overlay = { type: 'compare', key: sc.chart.keys[0], title: sc.title || sc.chart.title };
    } else if (sc.kind === 'title') {
      cue.anchor = decade === 0 ? 0 : decade + 1;
      cue.overlay = { type: 'banner', heading: sc.heading, sub: sc.sub };
    } else if (sc.kind === 'people') {
      const p = sc.people[0], pr = p.person;
      cue.anchor = pr.status === 1 && pr.endYear > decade && pr.endYear <= decade + 10 ? pr.endYear : Math.min(YEARS, decade + 8);
      if (decade === 0 && cue.anchor === 0) cue.anchor = 1;
      cue.focus = p.id;
      cue.overlay = { type: 'person', role: p.role, name: p.name, person: pr };
    } else {
      const y = sc.lines.length ? yearOf(sc.lines[0].text) : null;
      cue.anchor = y != null ? y : decade === 0 ? 0 : Math.min(YEARS, decade + 5);
      cue.overlay = { type: 'chart', chart: sc.chart, title: sc.title || (sc.chart && sc.chart.title) || '' };
    }
    cues.push(cue);
  }
  fs.writeFileSync(path.join(out, 'cues.json'), JSON.stringify({ scenes: cues }));
  fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify({ seed, pop: POP, years: YEARS, frames, history: film.history, control: film.control, religions: film.religions, parties: film.parties, elections: film.elections }));
  log('deixas', cues.length, 'quadros', frames.length);
} else if (mode === 'schedule') {
  const dir = process.argv[3];
  const cues = JSON.parse(fs.readFileSync(path.join(dir, 'audio', 'film.timed.json'))).scenes;
  const base = JSON.parse(fs.readFileSync(path.join(dir, 'frames.json')));
  const YEARS = base.years;
  // durações das falas a partir da síntese
  cues.forEach((c, si) => c.lines.forEach((l, li) => { l.dur = l.t1 - l.t0; l.wav = path.join(dir, 'audio', `s${String(si).padStart(2, '0')}_l${li}.wav`); }));
  // o resumo de cada década descreve o último ano da década: a faixa aparece no início,
  // mas a frase é narrada quando o painel mostra o mesmo ano citado
  for (const c of cues.slice()) {
    if (c.overlay && c.overlay.type === 'banner' && c.anchor !== 0 && c.lines.length) {
      cues.push({ kind: 'title', anchor: Math.min(YEARS, c.anchor + 9), lines: c.lines, overlay: null, focus: null });
      c.lines = [];
    }
  }
  // comentários da década e personagens vivos ("hoje, aos X anos") descrevem o fim da década
  for (const c of cues) {
    if (typeof c.anchor !== 'number') continue;
    const isTopic = c.overlay && c.overlay.type === 'chart' && !c.lines.some((l) => l.tag === 'EVENTO');
    if (isTopic) c.anchor = c.anchor === 0 ? 10 : Math.min(YEARS, c.anchor + 5);
    if (c.focus != null && c.overlay && c.overlay.person && c.overlay.person.status === 0) c.anchor = Math.min(YEARS, Math.ceil(c.anchor / 10) * 10);
  }
  const GAP = 0.45;
  const segs = [], lines = [], overlays = [], focus = [];
  let t = 0;
  const place = (cueList, start) => {
    let u = start;
    for (const c of cueList) {
      const c0 = u;
      for (const l of c.lines) { lines.push({ t0: +u.toFixed(3), t1: +(u + l.dur).toFixed(3), tag: l.tag, text: l.text, wav: l.wav }); u += l.dur + GAP; }
      if (c.overlay) overlays.push(Object.assign({ t0: +(c0 - 0.2).toFixed(3), t1: +(c.overlay.type === 'banner' ? c0 + 4 : u + 0.3).toFixed(3) }, c.overlay));
      if (c.overlay && c.overlay.type === 'banner' && u < c0 + 4) u = c0 + 4;
      if (c.focus != null) focus.push({ t0: c0 - 0.5, t1: u + 0.5, id: c.focus });
      u += 0.5;
    }
    return u;
  };
  // abertura: cidade calma no ano 0
  const intro = cues.filter((c) => c.anchor === 'intro');
  let end = place(intro, t + 1.2);
  segs.push({ kind: 'intro', year: 0, start: 0, dur: +(end + 0.8).toFixed(3), replay: true });
  t = end + 0.8;
  for (let y = 0; y <= YEARS; y++) {
    const cs = cues.filter((c) => c.anchor === y);
    const minDur = y === 0 ? 9 : 2.8;
    end = cs.length ? place(cs, t + 0.4) : t;
    const dur = Math.max(minDur, end - t + 0.5);
    segs.push({ kind: 'year', year: y, start: +t.toFixed(3), dur: +dur.toFixed(3) });
    t += dur;
  }
  const outro = cues.filter((c) => c.anchor === 'outro');
  end = place(outro, t + 1.0);
  segs.push({ kind: 'outro', year: YEARS, start: +t.toFixed(3), dur: +(end - t + 3).toFixed(3), replay: true });
  const duration = end + 3;
  // mixagem da narração
  const readWav = (p) => { const b = fs.readFileSync(p); let off = 12; let rate = 22050, data = null; while (off < b.length) { const id = b.toString('ascii', off, off + 4), sz = b.readUInt32LE(off + 4); if (id === 'fmt ') rate = b.readUInt32LE(off + 12); if (id === 'data') data = new Int16Array(b.buffer.slice(b.byteOffset + off + 8, b.byteOffset + off + 8 + sz)); off += 8 + sz + (sz % 2); } return { rate, data }; };
  const first = readWav(lines[0].wav);
  const rate = first.rate;
  const mix = new Int16Array(Math.ceil(duration * rate));
  for (const l of lines) { const w = readWav(l.wav); mix.set(w.data.subarray(0, Math.max(0, Math.min(w.data.length, mix.length - Math.floor(l.t0 * rate)))), Math.floor(l.t0 * rate)); delete l.wav; }
  const hdr = Buffer.alloc(44);
  hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + mix.length * 2, 4); hdr.write('WAVE', 8); hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
  hdr.writeUInt32LE(rate, 24); hdr.writeUInt32LE(rate * 2, 28); hdr.writeUInt16LE(2, 32); hdr.writeUInt16LE(16, 34); hdr.write('data', 36); hdr.writeUInt32LE(mix.length * 2, 40);
  fs.writeFileSync(path.join(dir, 'narration.wav'), Buffer.concat([hdr, Buffer.from(mix.buffer)]));
  fs.writeFileSync(path.join(dir, 'cityfilm.json'), JSON.stringify(Object.assign(base, { segments: segs, lines, overlays, focus, duration: +duration.toFixed(3) })));
  log('duração', (duration / 60).toFixed(1), 'min; anos com narração', segs.filter((s) => s.kind === 'year' && s.dur > 3.5).length);
}
