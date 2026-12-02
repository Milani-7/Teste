/* Persistência: IndexedDB (salvamentos no navegador) e exportação/importação em arquivo
   binário (.ptsim = cabeçalho JSON + buffers dos typed arrays, comprimido com gzip quando possível). */
(function (UI) {
  'use strict';
  const DB = 'peso-do-tempo', STORE = 'saves';
  function open() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'name' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function tx(mode, fn) {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode);
      const st = t.objectStore(STORE);
      const out = fn(st);
      t.oncomplete = () => res(out && out.result !== undefined ? out.result : out);
      t.onerror = () => rej(t.error);
    });
  }
  const Storage = {
    async save(name, snapshot, meta) { await tx('readwrite', (st) => st.put({ name, meta, snapshot, savedAt: Date.now() })); },
    async list() {
      const db = await open();
      return new Promise((res, rej) => {
        const out = [];
        const t = db.transaction(STORE, 'readonly');
        const c = t.objectStore(STORE).openCursor();
        c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ name: cur.value.name, meta: cur.value.meta, savedAt: cur.value.savedAt }); cur.continue(); } else res(out); };
        c.onerror = () => rej(c.error);
      });
    },
    async get(name) { const db = await open(); return new Promise((res, rej) => { const r = db.transaction(STORE).objectStore(STORE).get(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); },
    async remove(name) { await tx('readwrite', (st) => st.delete(name)); },

    /* ---- arquivo ---- */
    async toBlob(snapshot) {
      const buffers = [];
      const json = JSON.stringify(snapshot, (k, v) => {
        if (ArrayBuffer.isView(v)) { buffers.push(v); return { __ta: v.constructor.name, i: buffers.length - 1, n: v.length }; }
        return v;
      });
      const header = new TextEncoder().encode(json);
      const parts = [new Uint32Array([0x50544d31, header.length]), header];
      for (const b of buffers) {
        // alinhamento a 8 bytes
        const pad = (8 - (parts.reduce((a, p) => a + p.byteLength, 0) % 8)) % 8;
        if (pad) parts.push(new Uint8Array(pad));
        parts.push(new Uint8Array(b.buffer, b.byteOffset, b.byteLength));
      }
      let blob = new Blob(parts, { type: 'application/octet-stream' });
      if (typeof CompressionStream !== 'undefined') blob = await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();
      return blob;
    },
    async fromBlob(blob) {
      let buf = await blob.arrayBuffer();
      const u8 = new Uint8Array(buf);
      if (u8[0] === 0x1f && u8[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const head = new Uint32Array(buf, 0, 2);
      if (head[0] !== 0x50544d31) throw new Error('Arquivo inválido');
      const json = new TextDecoder().decode(new Uint8Array(buf, 8, head[1]));
      let off = 8 + head[1];
      const metas = [];
      const obj = JSON.parse(json, (k, v) => { if (v && v.__ta) { metas.push(v); return v; } return v; });
      // recria os arrays na ordem de índice
      metas.sort((a, b) => a.i - b.i);
      const arrays = [];
      for (const m of metas) {
        const C = globalThis[m.__ta];
        off += (8 - (off % 8)) % 8;
        const bytes = m.n * C.BYTES_PER_ELEMENT;
        arrays[m.i] = new C(buf.slice(off, off + bytes));
        off += bytes;
      }
      const revive = (o) => {
        if (o && typeof o === 'object') {
          for (const k in o) { const v = o[k]; if (v && v.__ta) o[k] = arrays[v.i]; else revive(v); }
        }
        return o;
      };
      return revive(obj);
    },
  };
  UI.Storage = Storage;
})(window.UI = window.UI || {});
