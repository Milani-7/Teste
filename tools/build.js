// Gera dist/o-peso-do-tempo.html: um único arquivo que funciona offline (abrir com duplo clique).
// O worker é criado a partir de um Blob com o núcleo da simulação embutido.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
let html = read('index.html');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
html = html.replace('<link rel="stylesheet" href="css/style.css">', () => `<style>\n${read('css/style.css')}\n</style>`);
const scripts = [...html.matchAll(/<script src="([^"]+)"><\/script>\n?/g)].map((m) => m[1]);
const core = scripts.filter((s) => s.startsWith('js/core/')).map((s) => read(s)).join('\n;\n');
const worker = read('js/worker.js');
const inline = scripts.map((s) => `/* ${s} */\n${read(s)}`).join('\n;\n');
const boot = `window.__PT_WORKER_SRC__ = ${JSON.stringify(core + '\n;\n' + worker)};\nwindow.__PT_WORKER_ONLY_SRC__ = ${JSON.stringify(worker)};`;
html = html.replace(/(<script src="[^"]+"><\/script>\n?)+/, () => `<script>\n${safe(boot)}\n</script>\n<script>\n${safe(inline)}\n</script>\n`);
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/o-peso-do-tempo.html'), html);
console.log('dist/o-peso-do-tempo.html', (html.length / 1024).toFixed(0), 'KB');
