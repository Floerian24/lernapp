/* Minimaler QR-Code-Generator (Byte-Modus, Fehlerkorrektur L/M, Version 1–40).
   Erzeugt ein SVG – ohne externe Bibliotheken, damit die App offline funktioniert. */
(() => {
  "use strict";
  const RS = {"L":[[1,26,19],[1,44,34],[1,70,55],[1,100,80],[1,134,108],[2,86,68],[2,98,78],[2,121,97],[2,146,116],[2,86,68,2,87,69],[4,101,81],[2,116,92,2,117,93],[4,133,107],[3,145,115,1,146,116],[5,109,87,1,110,88],[5,122,98,1,123,99],[1,135,107,5,136,108],[5,150,120,1,151,121],[3,141,113,4,142,114],[3,135,107,5,136,108],[4,144,116,4,145,117],[2,139,111,7,140,112],[4,151,121,5,152,122],[6,147,117,4,148,118],[8,132,106,4,133,107],[10,142,114,2,143,115],[8,152,122,4,153,123],[3,147,117,10,148,118],[7,146,116,7,147,117],[5,145,115,10,146,116],[13,145,115,3,146,116],[17,145,115],[17,145,115,1,146,116],[13,145,115,6,146,116],[12,151,121,7,152,122],[6,151,121,14,152,122],[17,152,122,4,153,123],[4,152,122,18,153,123],[20,147,117,4,148,118],[19,148,118,6,149,119]],"M":[[1,26,16],[1,44,28],[1,70,44],[2,50,32],[2,67,43],[4,43,27],[4,49,31],[2,60,38,2,61,39],[3,58,36,2,59,37],[4,69,43,1,70,44],[1,80,50,4,81,51],[6,58,36,2,59,37],[8,59,37,1,60,38],[4,64,40,5,65,41],[5,65,41,5,66,42],[7,73,45,3,74,46],[10,74,46,1,75,47],[9,69,43,4,70,44],[3,70,44,11,71,45],[3,67,41,13,68,42],[17,68,42],[17,74,46],[4,75,47,14,76,48],[6,73,45,14,74,46],[8,75,47,13,76,48],[19,74,46,4,75,47],[22,73,45,3,74,46],[3,73,45,23,74,46],[21,73,45,7,74,46],[19,75,47,10,76,48],[2,74,46,29,75,47],[10,74,46,23,75,47],[14,74,46,21,75,47],[14,74,46,23,75,47],[12,75,47,26,76,48],[6,75,47,34,76,48],[29,74,46,14,75,47],[13,74,46,32,75,47],[40,75,47,7,76,48],[18,75,47,31,76,48]]};
  const ALIGN = [[],[6,18],[6,22],[6,26],[6,30],[6,34],[6,22,38],[6,24,42],[6,26,46],[6,28,50],[6,30,54],[6,32,58],[6,34,62],[6,26,46,66],[6,26,48,70],[6,26,50,74],[6,30,54,78],[6,30,56,82],[6,30,58,86],[6,34,62,90],[6,28,50,72,94],[6,26,50,74,98],[6,30,54,78,102],[6,28,54,80,106],[6,32,58,84,110],[6,30,58,86,114],[6,34,62,90,118],[6,26,50,74,98,122],[6,30,54,78,102,126],[6,26,52,78,104,130],[6,30,56,82,108,134],[6,34,60,86,112,138],[6,30,58,86,114,142],[6,34,62,90,118,146],[6,30,54,78,102,126,150],[6,24,50,76,102,128,154],[6,28,54,80,106,132,158],[6,32,58,84,110,136,162],[6,26,54,82,110,138,166],[6,30,58,86,114,142,170]];
  const EXP = new Array(512), LOG = new Array(256);
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

  function genPoly(n) {
    let g = [1];
    for (let i = 0; i < n; i++) {
      const next = new Array(g.length + 1).fill(0);
      for (let j = 0; j < g.length; j++) { next[j] ^= g[j]; next[j + 1] ^= mul(g[j], EXP[i]); }
      g = next;
    }
    return g;
  }
  function ecBytes(data, n) {
    const g = genPoly(n), r = new Array(n).fill(0);
    for (const d of data) {
      const f = d ^ r[0];
      r.shift(); r.push(0);
      if (f) for (let j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f);
    }
    return r;
  }
  function blocks(version, level) {
    const t = RS[level][version - 1], out = [];
    for (let i = 0; i < t.length; i += 3) for (let k = 0; k < t[i]; k++) out.push({ total: t[i + 1], data: t[i + 2] });
    return out;
  }
  const dataCapacity = (v, l) => blocks(v, l).reduce((a, b) => a + b.data, 0);

  function encodeData(bytes, version, level) {
    const bl = blocks(version, level), cap = bl.reduce((a, b) => a + b.data, 0);
    const bits = [];
    const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach((b) => put(b, 8));
    if (bits.length + 4 <= cap * 8) put(0, 4);
    while (bits.length % 8) bits.push(0);
    const cw = [];
    for (let i = 0; i < bits.length; i += 8) cw.push(parseInt(bits.slice(i, i + 8).join(""), 2));
    for (let p = 0; cw.length < cap; p++) cw.push(p % 2 ? 0x11 : 0xec);
    const dc = [], ec = [];
    let off = 0;
    for (const b of bl) { const d = cw.slice(off, off + b.data); off += b.data; dc.push(d); ec.push(ecBytes(d, b.total - b.data)); }
    const res = [];
    const maxD = Math.max(...dc.map((d) => d.length)), maxE = Math.max(...ec.map((e) => e.length));
    for (let i = 0; i < maxD; i++) dc.forEach((d) => { if (i < d.length) res.push(d[i]); });
    for (let i = 0; i < maxE; i++) ec.forEach((e) => { if (i < e.length) res.push(e[i]); });
    return res;
  }

  const bchDigit = (d) => { let n = 0; while (d) { n++; d >>>= 1; } return n; };
  function bch(data, gen, shift) {
    let d = data << shift;
    while (bchDigit(d) - bchDigit(gen) >= 0) d ^= gen << (bchDigit(d) - bchDigit(gen));
    return (data << shift) | d;
  }
  const MASKS = [
    (i, j) => (i + j) % 2 === 0, (i) => i % 2 === 0, (i, j) => j % 3 === 0, (i, j) => (i + j) % 3 === 0,
    (i, j) => (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0, (i, j) => ((i * j) % 2) + ((i * j) % 3) === 0,
    (i, j) => (((i * j) % 2) + ((i * j) % 3)) % 2 === 0, (i, j) => (((i * j) % 3) + ((i + j) % 2)) % 2 === 0
  ];
  const LEVEL_BITS = { L: 1, M: 0 };

  function build(codewords, version, level, mask) {
    const n = version * 4 + 17;
    const m = Array.from({ length: n }, () => new Array(n).fill(null));
    const probe = (row, col) => {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        if (row + r < 0 || row + r >= n || col + c < 0 || col + c >= n) continue;
        m[row + r][col + c] = (r >= 0 && r <= 6 && (c === 0 || c === 6)) || (c >= 0 && c <= 6 && (r === 0 || r === 6)) || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      }
    };
    probe(0, 0); probe(n - 7, 0); probe(0, n - 7);
    const pos = ALIGN[version - 1];
    for (const r of pos) for (const c of pos) {
      if (m[r][c] !== null) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++)
        m[r + dr][c + dc] = dr === -2 || dr === 2 || dc === -2 || dc === 2 || (dr === 0 && dc === 0);
    }
    for (let i = 8; i < n - 8; i++) { if (m[i][6] === null) m[i][6] = i % 2 === 0; if (m[6][i] === null) m[6][i] = i % 2 === 0; }
    const fmt = bch((LEVEL_BITS[level] << 3) | mask, 0x537, 10) ^ 0x5412;
    for (let i = 0; i < 15; i++) {
      const b = ((fmt >> i) & 1) === 1;
      if (i < 6) m[i][8] = b; else if (i < 8) m[i + 1][8] = b; else m[n - 15 + i][8] = b;
      if (i < 8) m[8][n - i - 1] = b; else if (i < 9) m[8][15 - i] = b; else m[8][14 - i] = b;
    }
    m[n - 8][8] = true;
    if (version >= 7) {
      const vb = bch(version, 0x1f25, 12);
      for (let i = 0; i < 18; i++) {
        const b = ((vb >> i) & 1) === 1;
        m[Math.floor(i / 3)][(i % 3) + n - 11] = b;
        m[(i % 3) + n - 11][Math.floor(i / 3)] = b;
      }
    }
    const mf = MASKS[mask];
    let inc = -1, row = n - 1, bit = 7, idx = 0;
    for (let col = n - 1; col > 0; col -= 2) {
      if (col === 6) col--;
      for (;;) {
        for (let c = 0; c < 2; c++) {
          if (m[row][col - c] === null) {
            let dark = idx < codewords.length && ((codewords[idx] >>> bit) & 1) === 1;
            if (mf(row, col - c)) dark = !dark;
            m[row][col - c] = dark;
            if (--bit < 0) { idx++; bit = 7; }
          }
        }
        row += inc;
        if (row < 0 || row >= n) { row -= inc; inc = -inc; break; }
      }
    }
    return m;
  }

  function penalty(m) {
    const n = m.length; let p = 0;
    for (let i = 0; i < n; i++) {
      for (const line of [m[i], m.map((r) => r[i])]) {
        let run = 1;
        for (let j = 1; j <= n; j++) {
          if (j < n && line[j] === line[j - 1]) run++;
          else { if (run >= 5) p += run - 2; run = 1; }
        }
        const s = line.map((x) => (x ? 1 : 0)).join("");
        for (const pat of ["10111010000", "00001011101"]) { let k = s.indexOf(pat); while (k >= 0) { p += 40; k = s.indexOf(pat, k + 1); } }
      }
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < n - 1; j++) {
      const v = m[i][j]; if (v === m[i + 1][j] && v === m[i][j + 1] && v === m[i + 1][j + 1]) p += 3;
    }
    let dark = 0; m.forEach((r) => r.forEach((x) => { if (x) dark++; }));
    p += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return p;
  }

  function matrix(text, opts = {}) {
    const bytes = Array.from(new TextEncoder().encode(text));
    const levels = opts.level ? [opts.level] : ["M", "L"];
    for (const level of levels) {
      for (let v = 1; v <= 40; v++) {
        const need = 4 + (v < 10 ? 8 : 16) + bytes.length * 8;
        if (need > dataCapacity(v, level) * 8) continue;
        if (!opts.level && level === "M" && v > 20) break; // groß → lieber Stufe L (weniger Module, besser scanbar)
        const cw = encodeData(bytes, v, level);
        if (opts.mask !== undefined) return { modules: build(cw, v, level, opts.mask), version: v, level, mask: opts.mask };
        let best = null;
        for (let mk = 0; mk < 8; mk++) {
          const mm = build(cw, v, level, mk), pen = penalty(mm);
          if (!best || pen < best.pen) best = { modules: mm, version: v, level, mask: mk, pen };
        }
        return best;
      }
    }
    return null;
  }

  function svg(text, opts = {}) {
    const q = matrix(text, opts);
    if (!q) return null;
    const n = q.modules.length, border = 4, size = n + border * 2;
    let d = "";
    q.modules.forEach((row, r) => row.forEach((on, c) => { if (on) d += "M" + (c + border) + " " + (r + border) + "h1v1h-1z"; }));
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + " " + size + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path fill="#000" d="' + d + '"/></svg>';
  }

  window.QR = { matrix, svg };
})();
