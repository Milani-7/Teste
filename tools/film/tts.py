"""Sintetiza a narração do filme com Piper (voz neural pt-BR) e monta a linha do tempo.
Uso: python tts.py film.json modelo.onnx pasta_saida
Gera pasta_saida/film.timed.json e pasta_saida/narration.wav (22,05 kHz, mono)."""
import json, re, sys, wave, os
from array import array
from piper import PiperVoice, SynthesisConfig

src, model, out = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(out, exist_ok=True)
film = json.load(open(src))
voice = PiperVoice.load(model)
cfg = SynthesisConfig(length_scale=float(os.environ.get('TTS_SCALE', '0.92')), noise_scale=0.6, noise_w_scale=0.8)

def speech(t):
    t = t.replace('—', ',').replace('“', '').replace('”', '').replace('"', '')
    t = re.sub(r'\+(\d)', r'mais \1', t)
    t = t.replace('−', 'menos ')
    t = t.replace('p.p.', 'pontos percentuais')
    t = re.sub(r'(\d)–(\d)', r'\1 a \2', t).replace('–', ' a ')
    t = re.sub(r'(\d{1,3})\.(\d{3})\b', r'\1\2', t)
    t = re.sub(r'(\d{1,3})\.(\d{3})\b', r'\1\2', t)
    t = t.replace('%', ' por cento').replace('‰', ' por mil').replace('C$', 'créditos')
    t = t.replace('/100', ' de cem')
    t = re.sub(r'\s*\(\s*', ', ', t); t = re.sub(r'\s*\)\s*', ', ', t)
    t = re.sub(r',\s*([.:;])', r'\1', t); t = re.sub(r',\s*,', ',', t)
    return re.sub(r'\s+', ' ', t).strip()

RATE = None
SCENE_LEAD = {'title': 1.8}
GAP, TAIL = 0.55, 1.1
t = 0.8
samples = []  # (start_seconds, array)
for si, sc in enumerate(film['scenes']):
    sc['start'] = round(t, 3)
    t += SCENE_LEAD.get(sc['kind'], 1.3)
    for li, line in enumerate(sc['lines']):
        path = os.path.join(out, f's{si:02d}_l{li}.wav')
        with wave.open(path, 'wb') as w:
            voice.synthesize_wav(speech(line['text']), w, syn_config=cfg)
        with wave.open(path, 'rb') as r:
            RATE = r.getframerate()
            data = array('h', r.readframes(r.getnframes()))
        dur = len(data) / RATE
        line['t0'] = round(t, 3); line['t1'] = round(t + dur, 3)
        samples.append((t, data))
        t += dur + GAP
    t += TAIL
    sc['end'] = round(t, 3)
film['duration'] = round(t + 1.5, 3)
total = int(film['duration'] * RATE)
mix = array('h', bytes(2 * total))
for start, data in samples:
    off = int(start * RATE)
    mix[off:off + len(data)] = data
with wave.open(os.path.join(out, 'narration.wav'), 'wb') as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(mix.tobytes())
json.dump(film, open(os.path.join(out, 'film.timed.json'), 'w'), ensure_ascii=False)
print(f'duração {film["duration"]/60:.1f} min, {len(samples)} falas')
