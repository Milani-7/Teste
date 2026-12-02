// Carrega o núcleo da simulação no Node (mesmo código usado no Web Worker)
const path = require('path');
require(path.join(__dirname, '../js/core/index.js'));
for (const f of globalThis.PT.CORE_FILES) require(path.join(__dirname, '../js/core', f));
module.exports = globalThis.PT;
