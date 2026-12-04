/* ToolDeck - client-side tools. Vanilla JS, no network requests, no third-party code. */
(function () {
'use strict';
var TD = window.TD = {};
var core = TD.core = {};
var errors = [];
window.addEventListener('error', function (e) {
  errors.push(String(e.message));
  if (document.body) document.body.setAttribute('data-error', errors.join(' | '));
});

/* ---------- core logic (pure, testable) ---------- */
core.jsonFormat = function (s, ind) { return JSON.stringify(JSON.parse(s), null, ind == null ? 2 : ind); };
core.jsonMinify = function (s) { return JSON.stringify(JSON.parse(s)); };

core.b64enc = function (s, urlsafe) {
  var b = new TextEncoder().encode(s), bin = '';
  for (var i = 0; i < b.length; i++) bin += String.fromCharCode(b[i]);
  var r = btoa(bin);
  if (urlsafe) r = r.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return r;
};
core.b64dec = function (s) {
  s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  var bin = atob(s), u = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return new TextDecoder('utf-8', { fatal: true }).decode(u);
};

core.urlEnc = function (s, keep) { return keep ? encodeURI(s) : encodeURIComponent(s); };
core.urlDec = function (s) { return decodeURIComponent(s); };

function randInt(n) {
  var max = Math.floor(4294967296 / n) * n, a = new Uint32Array(1);
  do { crypto.getRandomValues(a); } while (a[0] >= max);
  return a[0] % n;
}
core.uuid = function () {
  var b = new Uint8Array(16);
  crypto.getRandomValues(b);
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
};
core.hash = function (algo, s) {
  return crypto.subtle.digest(algo, new TextEncoder().encode(s)).then(function (buf) {
    return Array.prototype.map.call(new Uint8Array(buf), function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
  });
};

core.wordStats = function (s) {
  var w = s.match(/\S+/g) || [];
  var sentences = s.split(/[.!?。！？]+/).filter(function (x) { return /\S/.test(x); }).length;
  var paras = s.split(/\n\s*\n/).filter(function (x) { return /\S/.test(x); }).length;
  return {
    words: w.length,
    chars: Array.from(s).length,
    charsNoSpaces: Array.from(s.replace(/\s/g, '')).length,
    lines: s === '' ? 0 : s.split(/\r\n|\r|\n/).length,
    sentences: sentences,
    paragraphs: paras,
    minutes: Math.max(w.length ? 1 : 0, Math.ceil(w.length / 200))
  };
};

core.splitWords = function (s) {
  return s.replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2').match(/[\p{L}\p{N}]+/gu) || [];
};
core.caseConvert = function (s, mode) {
  var cap = function (w) { return w.charAt(0).toUpperCase() + w.slice(1).toLowerCase(); };
  switch (mode) {
    case 'upper': return s.toUpperCase();
    case 'lower': return s.toLowerCase();
    case 'title': return s.toLowerCase().replace(/(^|[\s\-_(\["'])(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
    case 'sentence': return s.toLowerCase().replace(/(^\s*|[.!?]\s+)(\p{L})/gu, function (m, a, b) { return a + b.toUpperCase(); });
    case 'camel': return core.splitWords(s).map(function (w, i) { return i ? cap(w) : w.toLowerCase(); }).join('');
    case 'pascal': return core.splitWords(s).map(cap).join('');
    case 'snake': return core.splitWords(s).map(function (w) { return w.toLowerCase(); }).join('_');
    case 'kebab': return core.splitWords(s).map(function (w) { return w.toLowerCase(); }).join('-');
  }
  return s;
};

var LOREM = ('lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ' +
  'enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in ' +
  'reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa ' +
  'qui officia deserunt mollit anim id est laborum').split(' ');
core.lorem = function (n, unit) {
  var seed = 12345;
  function rnd(k) { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % k; }
  function sentence(first) {
    if (first) return 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';
    var len = 8 + rnd(7), w = [];
    for (var i = 0; i < len; i++) w.push(LOREM[rnd(LOREM.length)]);
    var s = w.join(' ');
    return s.charAt(0).toUpperCase() + s.slice(1) + '.';
  }
  n = Math.max(1, Math.min(200, n | 0));
  if (unit === 'words') {
    var out = [];
    while (out.length < n) out = out.concat(LOREM);
    return out.slice(0, n).join(' ');
  }
  if (unit === 'sentences') {
    var ss = [];
    for (var i = 0; i < n; i++) ss.push(sentence(i === 0));
    return ss.join(' ');
  }
  var ps = [];
  for (var p = 0; p < n; p++) {
    var cnt = 4 + rnd(3), arr = [];
    for (var j = 0; j < cnt; j++) arr.push(sentence(p === 0 && j === 0));
    ps.push(arr.join(' '));
  }
  return ps.join('\n\n');
};

core.diff = function (a, b) {
  var A = a.split('\n'), B = b.split('\n'), n = A.length, m = B.length, i, j;
  if (n * m > 4000000) throw new Error('Too large');
  var L = [];
  for (i = 0; i <= n; i++) L.push(new Int32Array(m + 1));
  for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--)
    L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  var ops = []; i = 0; j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { ops.push({ t: '=', v: A[i] }); i++; j++; }
    else if (L[i + 1][j] >= L[i][j + 1]) { ops.push({ t: '-', v: A[i] }); i++; }
    else { ops.push({ t: '+', v: B[j] }); j++; }
  }
  while (i < n) ops.push({ t: '-', v: A[i++] });
  while (j < m) ops.push({ t: '+', v: B[j++] });
  return ops;
};

core.regex = function (pat, flags, text) {
  if (flags.indexOf('g') < 0) flags += 'g';
  var re = new RegExp(pat, flags), res = [];
  var it = text.matchAll(re);
  for (var x = it.next(); !x.done && res.length < 1000; x = it.next()) {
    res.push({ index: x.value.index, match: x.value[0], groups: Array.prototype.slice.call(x.value, 1) });
  }
  return res;
};

core.tsToDate = function (v) {
  var n = Number(v);
  if (!isFinite(n) || String(v).trim() === '') throw new Error('Invalid');
  var d = new Date(Math.abs(n) >= 1e11 ? n : n * 1000);
  if (isNaN(d.getTime())) throw new Error('Invalid');
  return { iso: d.toISOString(), utc: d.toUTCString(), local: d.toLocaleString() };
};
core.dateToTs = function (str) {
  var d = new Date(str);
  if (isNaN(d.getTime())) throw new Error('Invalid');
  return { seconds: Math.floor(d.getTime() / 1000), millis: d.getTime() };
};

function clamp255(n) { return Math.max(0, Math.min(255, Math.round(n))); }
core.rgbToHex = function (r, g, b) { return '#' + [r, g, b].map(function (x) { return ('0' + clamp255(x).toString(16)).slice(-2); }).join(''); };
core.rgbToHsl = function (r, g, b) {
  r /= 255; g /= 255; b /= 255;
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, s = 0, d = mx - mn;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h *= 60; if (h < 0) h += 360;
  }
  return [Math.round(h) % 360, Math.round(s * 100), Math.round(l * 100)];
};
core.hslToRgb = function (h, s, l) {
  s /= 100; l /= 100;
  var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
  h = ((h % 360) + 360) % 360;
  if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; }
  else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; }
  return [clamp255((r + m) * 255), clamp255((g + m) * 255), clamp255((b + m) * 255)];
};
core.parseColor = function (s) {
  s = s.trim().toLowerCase();
  var m = s.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (m) {
    var h = m[1];
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = s.match(/^rgb\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*\)$/);
  if (m) return [clamp255(+m[1]), clamp255(+m[2]), clamp255(+m[3])];
  m = s.match(/^hsl\(\s*(-?\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)%[\s,]+(\d+(?:\.\d+)?)%\s*\)$/);
  if (m) return core.hslToRgb(+m[1], +m[2], +m[3]);
  throw new Error('Invalid color');
};
core.colorAll = function (s) {
  var c = core.parseColor(s), hsl = core.rgbToHsl(c[0], c[1], c[2]);
  return { hex: core.rgbToHex(c[0], c[1], c[2]), rgb: 'rgb(' + c[0] + ', ' + c[1] + ', ' + c[2] + ')', hsl: 'hsl(' + hsl[0] + ', ' + hsl[1] + '%, ' + hsl[2] + '%)' };
};

core.password = function (len, o) {
  var sets = [];
  if (o.upper) sets.push('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
  if (o.lower) sets.push('abcdefghijklmnopqrstuvwxyz');
  if (o.digits) sets.push('0123456789');
  if (o.symbols) sets.push('!@#$%^&*()-_=+[]{};:,.?/');
  if (!sets.length) throw new Error('Select at least one set');
  len = Math.max(Math.max(4, sets.length), Math.min(128, len | 0));
  var all = sets.join(''), out = [], i;
  sets.forEach(function (s) { out.push(s.charAt(randInt(s.length))); });
  while (out.length < len) out.push(all.charAt(randInt(all.length)));
  for (i = out.length - 1; i > 0; i--) { var j = randInt(i + 1), t = out[i]; out[i] = out[j]; out[j] = t; }
  return { password: out.join(''), entropy: Math.round(len * Math.log(all.length) / Math.LN2) };
};

core.pctOf = function (x, y) { return x * y / 100; };
core.pctIs = function (x, y) { return x / y * 100; };
core.pctChange = function (x, y) { return (y - x) / x * 100; };
core.fmt = function (n) { return isFinite(n) ? String(parseFloat(n.toPrecision(10))) : '-'; };

core.units = {
  length: { mm: 0.001, cm: 0.01, m: 1, km: 1000, 'in': 0.0254, ft: 0.3048, yd: 0.9144, mi: 1609.344 },
  weight: { mg: 0.000001, g: 0.001, kg: 1, t: 1000, oz: 0.028349523125, lb: 0.45359237 },
  temperature: { C: 1, F: 1, K: 1 }
};
core.convert = function (cat, v, from, to) {
  if (cat === 'temperature') {
    var c = from === 'C' ? v : from === 'F' ? (v - 32) * 5 / 9 : v - 273.15;
    return to === 'C' ? c : to === 'F' ? c * 9 / 5 + 32 : c + 273.15;
  }
  var u = core.units[cat];
  return v * u[from] / u[to];
};

core.tzOffset = function (ms, zone) {
  var f = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  var p = {};
  f.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = +x.value; });
  return Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
};
core.tzInstant = function (str, zone) {
  var m = str.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  if (!m) throw new Error('Invalid');
  var guess = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  var inst = guess - core.tzOffset(guess, zone);
  return guess - core.tzOffset(inst, zone);
};
core.tzFormat = function (ms, zone) {
  var off = core.tzOffset(ms, zone), d = new Date(ms + off), pad = function (n, k) { return ('000' + n).slice(-(k || 2)); };
  var sign = off < 0 ? '-' : '+', a = Math.abs(off) / 60000;
  return pad(d.getUTCFullYear(), 4) + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate()) + ' ' + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) +
    ' (UTC' + sign + pad(Math.floor(a / 60)) + ':' + pad(a % 60) + ')';
};
core.tzConvert = function (str, from, to) { return core.tzFormat(core.tzInstant(str, from), to); };

core.dateDiff = function (a, b) {
  var pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  var A = Date.UTC(pa[0], pa[1] - 1, pa[2]), B = Date.UTC(pb[0], pb[1] - 1, pb[2]);
  if (isNaN(A) || isNaN(B)) throw new Error('Invalid');
  if (A > B) { var t = pa; pa = pb; pb = t; t = A; A = B; B = t; }
  var months = (pb[0] - pa[0]) * 12 + pb[1] - pa[1];
  if (pb[2] < pa[2]) months--;
  var ty = pa[0] + Math.floor((pa[1] - 1 + months) / 12), tm = (pa[1] - 1 + months) % 12;
  var dim = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  var anchor = Date.UTC(ty, tm, Math.min(pa[2], dim));
  return { years: Math.floor(months / 12), months: months % 12, days: Math.round((B - anchor) / 86400000), totalDays: Math.round((B - A) / 86400000) };
};

core.csvParse = function (text, delim) {
  var rows = [], row = [], f = '', q = false, i = 0, c;
  delim = delim || ',';
  while (i < text.length) {
    c = text.charAt(i);
    if (q) {
      if (c === '"') { if (text.charAt(i + 1) === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text.charAt(i + 1) === '\n') i++;
      row.push(f); rows.push(row); row = []; f = '';
    } else f += c;
    i++;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows;
};
core.csvToJson = function (text, delim, header) {
  var rows = core.csvParse(text, delim);
  if (!header) return JSON.stringify(rows, null, 2);
  var h = rows.shift() || [];
  return JSON.stringify(rows.map(function (r) { var o = {}; h.forEach(function (k, i) { o[k] = r[i] === undefined ? '' : r[i]; }); return o; }), null, 2);
};

function flatten(o, pre, out) {
  out = out || {};
  Object.keys(o).forEach(function (k) {
    var v = o[k], key = pre ? pre + '.' + k : k;
    if (v && typeof v === 'object') flatten(v, key, out); else out[key] = v;
  });
  return out;
}
core.i18nCheck = function (refText, trText) {
  var ref = flatten(JSON.parse(refText)), tr = flatten(JSON.parse(trText));
  var ph = function (s) { return (String(s).match(/\{\{[^}]+\}\}|\{[^}]+\}|%[sd]/g) || []).sort().join('|'); };
  var r = { missing: [], extra: [], empty: [], placeholders: [] };
  Object.keys(ref).forEach(function (k) {
    if (!(k in tr)) { r.missing.push(k); return; }
    if (String(tr[k]).trim() === '') r.empty.push(k);
    else if (ph(ref[k]) !== ph(tr[k])) r.placeholders.push(k);
  });
  Object.keys(tr).forEach(function (k) { if (!(k in ref)) r.extra.push(k); });
  return r;
};

/* ---------- QR code encoder (own implementation, byte mode, ECC M, versions 1-10) ---------- */
var QR = TD.qr = {};
var ECC_PER_BLOCK = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26];
var NUM_BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
function rawModules(v) {
  var r = (16 * v + 128) * v + 64;
  if (v >= 2) { var na = Math.floor(v / 7) + 2; r -= (25 * na - 10) * na - 55; if (v >= 7) r -= 36; }
  return r;
}
function dataCodewords(v) { return Math.floor(rawModules(v) / 8) - ECC_PER_BLOCK[v] * NUM_BLOCKS[v]; }
function gfMul(x, y) { var z = 0; for (var i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11D); z ^= ((y >>> i) & 1) * x; } return z; }
QR.rsDivisor = function (deg) {
  var r = []; for (var i = 0; i < deg - 1; i++) r.push(0); r.push(1);
  var root = 1;
  for (i = 0; i < deg; i++) {
    for (var j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; }
    root = gfMul(root, 2);
  }
  return r;
};
QR.rsRemainder = function (data, div) {
  var rem = div.map(function () { return 0; });
  data.forEach(function (b) {
    var f = b ^ rem.shift(); rem.push(0);
    div.forEach(function (c, i) { rem[i] ^= gfMul(c, f); });
  });
  return rem;
};
QR.formatBits = function (mask) {
  var data = (0 << 3) | mask, rem = data;  // ECC level M = 00
  for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
};
QR.maxBytes = function () { return Math.floor((dataCodewords(10) * 8 - 4 - 16) / 8); };
QR.encode = function (text) {
  var bytes = Array.from(new TextEncoder().encode(text)), ver, i, j;
  for (ver = 1; ver <= 10; ver++) {
    var cc = ver <= 9 ? 8 : 16;
    if (4 + cc + bytes.length * 8 <= dataCodewords(ver) * 8) break;
  }
  if (ver > 10) throw new Error('Too long');
  var bits = [];
  function put(v, n) { for (var k = n - 1; k >= 0; k--) bits.push((v >>> k) & 1); }
  put(4, 4); put(bytes.length, ver <= 9 ? 8 : 16);
  bytes.forEach(function (b) { put(b, 8); });
  var cap = dataCodewords(ver) * 8;
  put(0, Math.min(4, cap - bits.length));
  while (bits.length % 8) bits.push(0);
  for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
  var data = [];
  for (i = 0; i < bits.length; i += 8) { var v = 0; for (j = 0; j < 8; j++) v = (v << 1) | bits[i + j]; data.push(v); }
  // ECC + interleave
  var nb = NUM_BLOCKS[ver], el = ECC_PER_BLOCK[ver], raw = Math.floor(rawModules(ver) / 8);
  var nShort = nb - raw % nb, shortLen = Math.floor(raw / nb), blocks = [], div = QR.rsDivisor(el), k = 0;
  for (i = 0; i < nb; i++) {
    var dat = data.slice(k, k + shortLen - el + (i < nShort ? 0 : 1)); k += dat.length;
    var ecc = QR.rsRemainder(dat, div);
    if (i < nShort) dat.push(0);
    blocks.push(dat.concat(ecc));
  }
  var cw = [];
  for (i = 0; i < blocks[0].length; i++) blocks.forEach(function (b, jj) { if (i !== shortLen - el || jj >= nShort) cw.push(b[i]); });
  // matrix
  var size = ver * 4 + 17, mod = [], fn = [];
  for (i = 0; i < size; i++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
  function setF(x, y, d) { mod[y][x] = d; fn[y][x] = true; }
  for (i = 0; i < size; i++) { setF(6, i, i % 2 === 0); setF(i, 6, i % 2 === 0); }
  function finder(cx, cy) {
    for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
      var dist = Math.max(Math.abs(dx), Math.abs(dy)), xx = cx + dx, yy = cy + dy;
      if (xx >= 0 && xx < size && yy >= 0 && yy < size) setF(xx, yy, dist !== 2 && dist !== 4);
    }
  }
  finder(3, 3); finder(size - 4, 3); finder(3, size - 4);
  var pos = [];
  if (ver > 1) {
    var na = Math.floor(ver / 7) + 2, step = Math.ceil((ver * 4 + 4) / (na * 2 - 2)) * 2;
    pos = [6];
    for (var p = size - 7; pos.length < na; p -= step) pos.splice(1, 0, p);
  }
  for (i = 0; i < pos.length; i++) for (j = 0; j < pos.length; j++) {
    if ((i === 0 && j === 0) || (i === 0 && j === pos.length - 1) || (i === pos.length - 1 && j === 0)) continue;
    for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) setF(pos[i] + dx, pos[j] + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }
  function drawFormat(mask) {
    var b = QR.formatBits(mask), bit = function (n) { return ((b >>> n) & 1) !== 0; }, q;
    for (q = 0; q <= 5; q++) setF(8, q, bit(q));
    setF(8, 7, bit(6)); setF(8, 8, bit(7)); setF(7, 8, bit(8));
    for (q = 9; q < 15; q++) setF(14 - q, 8, bit(q));
    for (q = 0; q < 8; q++) setF(size - 1 - q, 8, bit(q));
    for (q = 8; q < 15; q++) setF(8, size - 15 + q, bit(q));
    setF(8, size - 8, true);
  }
  drawFormat(0);
  if (ver >= 7) {
    var rem = ver; for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    var vb = (ver << 12) | rem;
    for (i = 0; i < 18; i++) { var col = ((vb >>> i) & 1) !== 0, a = size - 11 + i % 3, bb = Math.floor(i / 3); setF(a, bb, col); setF(bb, a, col); }
  }
  // codewords
  var bi = 0;
  for (var right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (var vert = 0; vert < size; vert++) for (j = 0; j < 2; j++) {
      var x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
      if (!fn[y][x] && bi < cw.length * 8) { mod[y][x] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) !== 0; bi++; }
    }
  }
  function applyMask(m) {
    for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
      var inv;
      switch (m) {
        case 0: inv = (x + y) % 2 === 0; break;
        case 1: inv = y % 2 === 0; break;
        case 2: inv = x % 3 === 0; break;
        case 3: inv = (x + y) % 3 === 0; break;
        case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break;
        case 5: inv = x * y % 2 + x * y % 3 === 0; break;
        case 6: inv = (x * y % 2 + x * y % 3) % 2 === 0; break;
        default: inv = ((x + y) % 2 + x * y % 3) % 2 === 0;
      }
      if (!fn[y][x] && inv) mod[y][x] = !mod[y][x];
    }
  }
  function penalty() {
    var s = 0, y, x, run, line, dark = 0;
    function runs(get) {
      for (var a = 0; a < size; a++) {
        run = 1;
        for (var b = 1; b < size; b++) {
          if (get(a, b) === get(a, b - 1)) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1;
        }
        line = ''; for (var c = 0; c < size; c++) line += get(a, c) ? '1' : '0';
        var re = /(?=(10111010000|00001011101))/g;
        while (re.exec(line)) { s += 40; re.lastIndex++; }
      }
    }
    runs(function (a, b) { return mod[a][b]; });
    runs(function (a, b) { return mod[b][a]; });
    for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) {
      var c0 = mod[y][x]; if (c0 === mod[y][x + 1] && c0 === mod[y + 1][x] && c0 === mod[y + 1][x + 1]) s += 3;
    }
    for (y = 0; y < size; y++) for (x = 0; x < size; x++) if (mod[y][x]) dark++;
    s += Math.floor(Math.abs(dark * 20 - size * size * 10) / (size * size)) * 10;
    return s;
  }
  var best = 0, bestP = Infinity;
  for (var m = 0; m < 8; m++) {
    applyMask(m); drawFormat(m);
    var pp = penalty(); if (pp < bestP) { bestP = pp; best = m; }
    applyMask(m);  // undo
  }
  applyMask(best); drawFormat(best);
  return { version: ver, size: size, mask: best, modules: mod };
};
QR.svg = function (q, scale) {
  var n = q.size + 8, parts = [];
  for (var y = 0; y < q.size; y++) for (var x = 0; x < q.size; x++) if (q.modules[y][x]) parts.push('M' + (x + 4) + ',' + (y + 4) + 'h1v1h-1z');
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + n + ' ' + n + '" width="' + n * (scale || 6) + '" height="' + n * (scale || 6) + '" shape-rendering="crispEdges" role="img"><rect width="100%" height="100%" fill="#fff"/><path d="' + parts.join('') + '" fill="#000"/></svg>';
};

/* ---------- UI ---------- */
var I18N = {};
function t(k) { return I18N[k] != null ? I18N[k] : k; }
function h(tag, attrs) {
  var e = document.createElement(tag), k;
  attrs = attrs || {};
  for (k in attrs) {
    if (k === 'class') e.className = attrs[k];
    else if (k === 'text') e.textContent = attrs[k];
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
    else e.setAttribute(k, attrs[k]);
  }
  for (var i = 2; i < arguments.length; i++) { var c = arguments[i]; if (Array.isArray(c)) c.forEach(function (z) { if (z != null) e.append(z); }); else if (c != null) e.append(c); }
  return e;
}
function field(label, ctl, cls) { return h('label', { class: 'field ' + (cls || '') }, h('span', { text: label }), ctl); }
function area(ro, rows) { var a = h('textarea', { rows: rows || 8, spellcheck: 'false', autocomplete: 'off' }); if (ro) a.readOnly = true; return a; }
function btn(txt, fn, cls) { return h('button', { type: 'button', class: cls || '', onclick: fn, text: txt }); }
function copyText(s) {
  function fb() { var ta = h('textarea'); ta.value = s; document.body.append(ta); ta.select(); try { document.execCommand('copy'); } catch (e) { } ta.remove(); return Promise.resolve(); }
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(s).catch(fb);
  return fb();
}
function copyBtn(get) {
  var b = btn(t('ui.copy'), function () { copyText(get()).then(function () { b.textContent = t('ui.copied'); setTimeout(function () { b.textContent = t('ui.copy'); }, 1200); }); });
  return b;
}
function errBox() { return h('div', { class: 'err', role: 'alert' }); }
function status() { return h('div', { class: 'status', role: 'status', 'aria-live': 'polite' }); }
function num(val, min, max, step) { var a = { type: 'number', value: val, inputmode: 'decimal' }; if (min != null) a.min = min; if (max != null) a.max = max; if (step) a.step = step; return h('input', a); }
function check(label, on) { var c = h('input', { type: 'checkbox' }); c.checked = !!on; return { el: h('label', { class: 'check' }, c, h('span', { text: label })), box: c }; }
function row() { return h('div', { class: 'row' }, Array.prototype.slice.call(arguments)); }
function outRow(label, val) {
  var inp = h('input', { type: 'text', readonly: 'readonly', class: 'mono' });
  var r = h('div', { class: 'outrow' }, field(label, inp), copyBtn(function () { return inp.value; }));
  r.set = function (v) { inp.value = v; };
  return r;
}

var TOOLS = {};

function ioTool(app, o) {
  var inp = area(false, o.rows || 10), out = area(true, o.rows || 10), err = errBox();
  var opts = (o.opts || []);
  var bar = row();
  opts.forEach(function (x) { bar.append(x.el || x); });
  o.actions.forEach(function (a) {
    bar.append(btn(a.label, function () {
      err.textContent = '';
      try { out.value = a.run(inp.value); } catch (e) { out.value = ''; err.textContent = t('ui.invalid') + ': ' + e.message; }
    }, 'primary'));
  });
  bar.append(btn(t('ui.clear'), function () { inp.value = ''; out.value = ''; err.textContent = ''; }));
  app.append(field(t('ui.input'), inp), bar, err, field(t('ui.output'), out), row(copyBtn(function () { return out.value; })));
  return { inp: inp, out: out };
}

TOOLS['json-formatter'] = function (app) {
  var st = status(), io;
  io = ioTool(app, { actions: [
    { label: t('ui.format'), run: function (s) { var r = core.jsonFormat(s, 2); st.textContent = ''; return r; } },
    { label: t('ui.minify'), run: function (s) { return core.jsonMinify(s); } },
    { label: t('ui.validate'), run: function (s) { JSON.parse(s); return t('ui.json_valid'); } }
  ] });
};

TOOLS['base64'] = function (app) {
  var us = check(t('ui.url_safe'), false);
  ioTool(app, { rows: 8, opts: [us], actions: [
    { label: t('ui.encode'), run: function (s) { return core.b64enc(s, us.box.checked); } },
    { label: t('ui.decode'), run: function (s) { return core.b64dec(s); } }
  ] });
};

TOOLS['url-encode-decode'] = function (app) {
  var keep = check(t('ui.keep_url'), false);
  ioTool(app, { rows: 8, opts: [keep], actions: [
    { label: t('ui.encode'), run: function (s) { return core.urlEnc(s, keep.box.checked); } },
    { label: t('ui.decode'), run: function (s) { return core.urlDec(s); } }
  ] });
};

TOOLS['uuid-generator'] = function (app) {
  var n = num(5, 1, 100), up = check(t('ui.uppercase'), false), hy = check(t('ui.hyphens'), true), out = area(true, 10);
  function gen() {
    var c = Math.max(1, Math.min(100, parseInt(n.value, 10) || 1)), r = [];
    for (var i = 0; i < c; i++) { var u = core.uuid(); if (!hy.box.checked) u = u.replace(/-/g, ''); if (up.box.checked) u = u.toUpperCase(); r.push(u); }
    out.value = r.join('\n');
  }
  app.append(row(field(t('ui.number'), n), up.el, hy.el), row(btn(t('ui.generate'), gen, 'primary'), copyBtn(function () { return out.value; })), field(t('ui.output'), out));
  gen();
};

TOOLS['hash-generator'] = function (app) {
  var inp = area(false, 6), err = errBox();
  var rows = [['SHA-1', 'SHA-1'], ['SHA-256', 'SHA-256'], ['SHA-512', 'SHA-512']].map(function (a) { var r = outRow(a[0], ''); r.algo = a[1]; return r; });
  function run() {
    err.textContent = '';
    if (!(window.crypto && crypto.subtle)) { err.textContent = 'WebCrypto unavailable'; return; }
    rows.forEach(function (r) { core.hash(r.algo, inp.value).then(function (x) { r.set(x); }); });
  }
  inp.addEventListener('input', run);
  app.append(field(t('ui.input'), inp), err);
  rows.forEach(function (r) { app.append(r); });
  run();
};

TOOLS['word-counter'] = function (app) {
  var inp = area(false, 10), box = h('dl', { class: 'stats' });
  function run() {
    var s = core.wordStats(inp.value);
    var items = [[t('ui.words'), s.words], [t('ui.characters'), s.chars], [t('ui.characters_no_spaces'), s.charsNoSpaces], [t('ui.lines'), s.lines], [t('ui.sentences'), s.sentences], [t('ui.paragraphs'), s.paragraphs], [t('ui.reading_time'), s.minutes + ' ' + t('ui.minutes_abbr')]];
    box.textContent = '';
    items.forEach(function (x) { box.append(h('div', {}, h('dt', { text: x[0] }), h('dd', { text: String(x[1]) }))); });
  }
  inp.addEventListener('input', run);
  app.append(field(t('ui.input'), inp), box);
  run();
};

TOOLS['case-converter'] = function (app) {
  var modes = [['upper', 'ui.upper_case'], ['lower', 'ui.lower_case'], ['title', 'ui.title_case'], ['sentence', 'ui.sentence_case'], ['camel', 'ui.camel_case'], ['pascal', 'ui.pascal_case'], ['snake', 'ui.snake_case'], ['kebab', 'ui.kebab_case']];
  ioTool(app, { rows: 8, actions: modes.map(function (m) { return { label: t(m[1]), run: function (s) { return core.caseConvert(s, m[0]); } }; }) });
};

TOOLS['lorem-ipsum'] = function (app) {
  var n = num(3, 1, 200), unit = h('select', {}, h('option', { value: 'paragraphs', text: t('ui.paragraphs') }), h('option', { value: 'sentences', text: t('ui.sentences') }), h('option', { value: 'words', text: t('ui.words') }));
  var out = area(true, 12);
  function gen() { out.value = core.lorem(parseInt(n.value, 10) || 1, unit.value); }
  app.append(row(field(t('ui.number'), n), field(' ', unit)), row(btn(t('ui.generate'), gen, 'primary'), copyBtn(function () { return out.value; })), field(t('ui.output'), out));
  gen();
};

TOOLS['text-diff'] = function (app) {
  var a = area(false, 8), b = area(false, 8), res = h('div', { class: 'diff', role: 'region', 'aria-live': 'polite' }), err = errBox();
  function run() {
    err.textContent = ''; res.textContent = '';
    try {
      var ops = core.diff(a.value, b.value), changed = ops.some(function (o) { return o.t !== '='; });
      if (!changed) { res.append(h('p', { text: t('ui.no_diff') })); return; }
      ops.forEach(function (o) {
        var cls = o.t === '+' ? 'add' : o.t === '-' ? 'del' : 'same', mark = o.t === '=' ? ' ' : o.t;
        res.append(h('div', { class: 'dl ' + cls, title: o.t === '+' ? t('ui.added') : o.t === '-' ? t('ui.removed') : '' }, h('span', { class: 'mk', text: mark, 'aria-hidden': 'true' }), h('span', { text: o.v === '' ? ' ' : o.v })));
      });
    } catch (e) { err.textContent = e.message; }
  }
  app.append(row(field(t('ui.text_a'), a), field(t('ui.text_b'), b)), row(btn(t('ui.compare'), run, 'primary')), err, res);
};

TOOLS['regex-tester'] = function (app) {
  var pat = h('input', { type: 'text', class: 'mono', spellcheck: 'false', value: '(\\w+)@(\\w+)\\.com' }), fl = h('input', { type: 'text', class: 'mono', value: 'g', maxlength: '6', size: '6' });
  var txt = area(false, 6); txt.value = 'alice@example.com, bob@test.com';
  var res = h('div', { class: 'matches', role: 'region', 'aria-live': 'polite' }), err = errBox();
  function run() {
    err.textContent = ''; res.textContent = '';
    try {
      var m = core.regex(pat.value, fl.value, txt.value);
      if (!m.length) { res.append(h('p', { text: t('ui.no_matches') })); return; }
      res.append(h('p', { text: t('ui.matches') + ': ' + m.length }));
      var ul = h('ol');
      m.forEach(function (x) {
        var li = h('li', {}, h('code', { text: x.match === '' ? '(empty)' : x.match }), h('small', { text: ' @' + x.index }));
        x.groups.forEach(function (g, i) { li.append(h('div', { class: 'grp', text: t('ui.group') + ' ' + (i + 1) + ': ' + (g === undefined ? '' : g) })); });
        ul.append(li);
      });
      res.append(ul);
    } catch (e) { err.textContent = t('ui.invalid') + ': ' + e.message; }
  }
  [pat, fl, txt].forEach(function (x) { x.addEventListener('input', run); });
  app.append(row(field(t('ui.pattern'), pat, 'grow'), field(t('ui.flags'), fl)), field(t('ui.test_text'), txt), err, res);
  run();
};

TOOLS['timestamp-converter'] = function (app) {
  var ts = h('input', { type: 'text', class: 'mono', inputmode: 'numeric' }), err = errBox();
  var iso = outRow('ISO 8601', ''), utc = outRow(t('ui.utc_time'), ''), loc = outRow(t('ui.local_time'), '');
  function fromTs() {
    err.textContent = '';
    try { var d = core.tsToDate(ts.value); iso.set(d.iso); utc.set(d.utc); loc.set(d.local); }
    catch (e) { iso.set(''); utc.set(''); loc.set(''); if (ts.value.trim()) err.textContent = t('ui.invalid'); }
  }
  ts.addEventListener('input', fromTs);
  var now = btn(t('ui.now'), function () { ts.value = String(Math.floor(Date.now() / 1000)); fromTs(); });
  var dt = h('input', { type: 'datetime-local', step: '1' }), s = outRow(t('ui.ts_seconds'), ''), ms = outRow(t('ui.ts_millis'), '');
  function fromDate() { try { var r = core.dateToTs(dt.value); s.set(String(r.seconds)); ms.set(String(r.millis)); } catch (e) { s.set(''); ms.set(''); } }
  dt.addEventListener('input', fromDate);
  app.append(h('h2', { text: t('ui.ts_to_date') }), row(field(t('ui.timestamp'), ts, 'grow'), now), err, iso, utc, loc, h('h2', { text: t('ui.date_to_ts') }), field(t('ui.date_time'), dt), s, ms);
  now.click();
};

TOOLS['color-converter'] = function (app) {
  var txt = h('input', { type: 'text', class: 'mono', value: '#1e90ff', spellcheck: 'false' }), pick = h('input', { type: 'color', value: '#1e90ff' }), err = errBox();
  var sw = h('div', { class: 'swatch', 'aria-hidden': 'true' }), hex = outRow('HEX', ''), rgb = outRow('RGB', ''), hsl = outRow('HSL', '');
  function run(fromPick) {
    err.textContent = '';
    try { var c = core.colorAll(txt.value); hex.set(c.hex); rgb.set(c.rgb); hsl.set(c.hsl); sw.style.background = c.hex; if (!fromPick) pick.value = c.hex; }
    catch (e) { err.textContent = t('ui.invalid'); }
  }
  txt.addEventListener('input', function () { run(false); });
  pick.addEventListener('input', function () { txt.value = pick.value; run(true); });
  app.append(row(field('HEX / RGB / HSL', txt, 'grow'), field(t('ui.pick_color'), pick)), err, sw, hex, rgb, hsl);
  run(false);
};

TOOLS['password-generator'] = function (app) {
  var len = num(16, 4, 128), up = check(t('ui.uppercase'), true), lo = check(t('ui.lowercase'), true), di = check(t('ui.digits'), true), sy = check(t('ui.symbols'), true);
  var out = h('input', { type: 'text', readonly: 'readonly', class: 'mono big' }), info = status(), err = errBox();
  function gen() {
    err.textContent = '';
    try { var r = core.password(parseInt(len.value, 10) || 16, { upper: up.box.checked, lower: lo.box.checked, digits: di.box.checked, symbols: sy.box.checked }); out.value = r.password; info.textContent = t('ui.entropy') + ': ' + r.entropy; }
    catch (e) { out.value = ''; err.textContent = e.message; }
  }
  app.append(row(field(t('ui.length'), len), up.el, lo.el, di.el, sy.el), row(btn(t('ui.generate'), gen, 'primary'), copyBtn(function () { return out.value; })), err, field(t('ui.output'), out), info);
  gen();
};

TOOLS['qr-code-generator'] = function (app) {
  var inp = area(false, 4), box = h('div', { class: 'qr' }), err = errBox(), dl = h('a', { class: 'btn', download: 'qr-code.svg', hidden: 'hidden', text: t('ui.download_svg') });
  var url = null;
  inp.value = 'https://example.com';
  function run() {
    err.textContent = ''; box.textContent = ''; dl.hidden = true;
    if (!inp.value) return;
    try {
      var q = QR.encode(inp.value), svg = QR.svg(q, 6);
      box.innerHTML = svg;
      var el = box.firstChild; el.setAttribute('aria-label', 'QR'); el.style.maxWidth = '100%'; el.style.height = 'auto';
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      dl.href = url; dl.hidden = false;
    } catch (e) { err.textContent = t('ui.too_long').replace('{n}', QR.maxBytes()); }
  }
  inp.addEventListener('input', run);
  app.append(field(t('ui.qr_text'), inp), err, box, dl);
  run();
};

TOOLS['percentage-calculator'] = function (app) {
  function block(title, fn) {
    var x = num('', null, null, 'any'), y = num('', null, null, 'any'), r = h('output', { class: 'big' });
    function run() { var a = parseFloat(x.value), b = parseFloat(y.value); r.textContent = (isNaN(a) || isNaN(b)) ? '' : fn(a, b); }
    x.addEventListener('input', run); y.addEventListener('input', run);
    app.append(h('section', { class: 'card' }, h('h2', { text: title }), row(field('X', x), field('Y', y)), h('p', {}, h('span', { text: t('ui.result') + ': ' }), r)));
  }
  block(t('ui.pct_of'), function (a, b) { return core.fmt(core.pctOf(a, b)); });
  block(t('ui.pct_is'), function (a, b) { return core.fmt(core.pctIs(a, b)) + '%'; });
  block(t('ui.pct_change'), function (a, b) { return core.fmt(core.pctChange(a, b)) + '%'; });
};

TOOLS['unit-converter'] = function (app) {
  var cat = h('select', {}, ['length', 'weight', 'temperature'].map(function (c) { return h('option', { value: c, text: t('ui.cat_' + c) }); }));
  var v = num(1, null, null, 'any'), f = h('select'), to = h('select'), res = outRow(t('ui.result'), '');
  function fill() {
    f.textContent = ''; to.textContent = '';
    var keys = Object.keys(core.units[cat.value]);
    keys.forEach(function (k) { f.append(h('option', { value: k, text: k === 'C' || k === 'F' ? '°' + k : k })); to.append(h('option', { value: k, text: k === 'C' || k === 'F' ? '°' + k : k })); });
    to.selectedIndex = Math.min(1, keys.length - 1);
    run();
  }
  function run() { var n = parseFloat(v.value); res.set(isNaN(n) ? '' : core.fmt(core.convert(cat.value, n, f.value, to.value))); }
  cat.addEventListener('change', fill);
  [v, f, to].forEach(function (x) { x.addEventListener('input', run); });
  app.append(row(field(t('ui.category'), cat)), row(field(t('ui.value'), v), field(t('ui.from'), f), field(t('ui.to'), to)), res);
  fill();
};

TOOLS['time-zone-converter'] = function (app) {
  var zones = [];
  try { zones = Intl.supportedValuesOf('timeZone'); } catch (e) { }
  if (!zones.length) zones = ['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Paris', 'Europe/Moscow', 'Asia/Riyadh', 'Asia/Kolkata', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney'];
  if (zones.indexOf('UTC') < 0) zones.unshift('UTC');
  function sel(def) { var s = h('select'); zones.forEach(function (z) { s.append(h('option', { value: z, text: z })); }); if (zones.indexOf(def) >= 0) s.value = def; return s; }
  var local = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  var dt = h('input', { type: 'datetime-local' }), f = sel(local), to = sel('UTC'), res = outRow(t('ui.result'), ''), err = errBox();
  function pad(n) { return ('0' + n).slice(-2); }
  function run() { err.textContent = ''; try { res.set(core.tzConvert(dt.value, f.value, to.value)); } catch (e) { res.set(''); if (dt.value) err.textContent = t('ui.invalid'); } }
  var now = btn(t('ui.now'), function () { var d = new Date(); dt.value = d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes()); f.value = zones.indexOf(local) >= 0 ? local : 'UTC'; run(); });
  [dt, f, to].forEach(function (x) { x.addEventListener('input', run); });
  app.append(row(field(t('ui.date_time'), dt), now), row(field(t('ui.from_zone'), f), field(t('ui.to_zone'), to)), err, res);
  now.click();
};

TOOLS['date-calculator'] = function (app) {
  var a = h('input', { type: 'date' }), b = h('input', { type: 'date' }), err = errBox(), box = h('dl', { class: 'stats' });
  function pad(n) { return ('0' + n).slice(-2); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  b.value = today();
  function run() {
    err.textContent = ''; box.textContent = '';
    if (!a.value || !b.value) return;
    try {
      var r = core.dateDiff(a.value, b.value);
      [[t('ui.years'), r.years], [t('ui.months'), r.months], [t('ui.days'), r.days], [t('ui.total_days'), r.totalDays]].forEach(function (x) { box.append(h('div', {}, h('dt', { text: x[0] }), h('dd', { text: String(x[1]) }))); });
    } catch (e) { err.textContent = t('ui.invalid'); }
  }
  [a, b].forEach(function (x) { x.addEventListener('input', run); });
  app.append(row(field(t('ui.start_date'), a), field(t('ui.end_date'), b), btn(t('ui.today'), function () { b.value = today(); run(); })), err, box);
};

TOOLS['csv-to-json'] = function (app) {
  var d = h('select', {}, [[',', ','], [';', ';'], ['\t', 'Tab'], ['|', '|']].map(function (x) { return h('option', { value: x[0], text: x[1] }); }));
  var hd = check(t('ui.first_row_header'), true);
  ioTool(app, { rows: 10, opts: [field(t('ui.delimiter'), d), hd], actions: [{ label: t('ui.convert'), run: function (s) { return core.csvToJson(s, d.value, hd.box.checked); } }] });
};

// Samples per format: [reference, translation]. Each shows a missing key, an extra key and a placeholder mismatch.
var LG_SAMPLES = {
  json: ['{\n  "greeting": "Hello {name}",\n  "items": "{count, plural, one {# item} other {# items}}",\n  "bye": "Bye"\n}', '{\n  "greeting": "Hola",\n  "items": "{count, plural, one {# elemento} other {# elementos}}",\n  "extra": "x"\n}'],
  arb: ['{\n  "@@locale": "en",\n  "greeting": "Hello {name}",\n  "@greeting": { "placeholders": { "name": {} } },\n  "bye": "Bye"\n}', '{\n  "@@locale": "es",\n  "greeting": "Hola",\n  "extra": "x"\n}'],
  po: ['msgid "greeting"\nmsgstr "Hello %s"\n\nmsgid "bye"\nmsgstr "Bye"\n', 'msgid "greeting"\nmsgstr "Hola"\n\nmsgid "extra"\nmsgstr "x"\n'],
  xml: ['<resources>\n  <string name="greeting">Hello %1$s</string>\n  <string name="bye">Bye</string>\n</resources>', '<resources>\n  <string name="greeting">Hola</string>\n  <string name="extra">x</string>\n</resources>'],
  strings: ['"greeting" = "Hello %@";\n"bye" = "Bye";\n', '"greeting" = "Hola";\n"extra" = "x";\n'],
  yaml: ['en:\n  greeting: "Hello %{name}"\n  bye: Bye\n', 'es:\n  greeting: Hola\n  extra: x\n']
};
var LG_GROUPS = [['parse-error', 'ui.parse_errors'], ['missing-key', 'ui.missing_keys'], ['placeholder-mismatch', 'ui.placeholder_mismatch'], ['icu-syntax', 'ui.icu_errors'],
  ['extra-key', 'ui.extra_keys'], ['empty-value', 'ui.empty_values'], ['whitespace-diff', 'ui.whitespace_diff'], ['untranslated', 'ui.untranslated']];
// Runs the LocaleGuard engine on two texts. Returns {code: [{key, line, side, detail}]}.
core.lgCheck = function (E, format, refText, trText) {
  var out = {}, add = function (code, item) { (out[code] = out[code] || []).push(item); };
  var base = E.parse(format, refText), tr = E.parse(format, trText);
  base.errors.forEach(function (e) { add('parse-error', { key: '', line: e.line, side: 'ref', detail: e.message }); });
  tr.errors.forEach(function (e) { add('parse-error', { key: '', line: e.line, side: 'tr', detail: e.message }); });
  if (base.errors.length || tr.errors.length) return out;
  E.checkFile(base, format).forEach(function (i) { add(i.code, { key: i.key, line: i.line, side: 'ref', detail: i.params[1] }); });
  E.compare(base, tr, { format: format, locale: '' }).forEach(function (i) {
    var none = function (s) { return s === 'none' ? '∅' : s; }; // engine writes English "none" for no placeholders
    var d = i.code === 'placeholder-mismatch' ? none(i.params[1]) + ' → ' + none(i.params[2]) : (i.code === 'icu-syntax' ? i.params[1] : '');
    add(i.code, { key: i.key, line: i.code === 'missing-key' ? 0 : i.line, side: i.code === 'missing-key' ? 'ref' : 'tr', detail: d });
  });
  return out;
};

TOOLS['i18n-key-checker'] = function (app) {
  var E = window.LGEngine;
  if (!E) return TOOLS['i18n-key-checker-basic'](app);
  var fmt = h('select', {}, [['json', 'JSON (.json)'], ['arb', 'Flutter ARB (.arb)'], ['po', 'gettext PO (.po)'], ['xml', 'Android strings.xml'], ['strings', 'iOS / macOS .strings'], ['yaml', 'YAML (.yml)']]
    .map(function (x) { return h('option', { value: x[0], text: x[1] }); }));
  var a = area(false, 10), b = area(false, 10), res = h('div', { class: 'matches', role: 'region', 'aria-live': 'polite' }), err = errBox();
  var cur = 'json';
  a.value = LG_SAMPLES.json[0]; b.value = LG_SAMPLES.json[1];
  fmt.addEventListener('change', function () {
    // Swap in the new format's sample only where the user has not edited the old one.
    if (a.value === LG_SAMPLES[cur][0]) a.value = LG_SAMPLES[fmt.value][0];
    if (b.value === LG_SAMPLES[cur][1]) b.value = LG_SAMPLES[fmt.value][1];
    cur = fmt.value; res.textContent = ''; err.textContent = '';
  });
  function run() {
    err.textContent = ''; res.textContent = '';
    try {
      var r = core.lgCheck(E, fmt.value, a.value, b.value), any = false;
      LG_GROUPS.forEach(function (g) {
        var list = r[g[0]]; if (!list || !list.length) return; any = true;
        res.append(h('h3', { text: t(g[1]) + ' (' + list.length + ')' }));
        var ul = h('ul');
        list.forEach(function (it) {
          var li = h('li');
          if (it.key) li.append(h('code', { text: it.key }));
          var bits = [];
          if (it.line) bits.push((it.side === 'ref' ? t('ui.ref_short') : t('ui.tr_short')) + ' ' + t('ui.line') + ' ' + it.line);
          if (it.detail) bits.push(it.detail);
          if (bits.length) li.append(document.createTextNode((it.key ? ' · ' : '') + bits.join(' · ')));
          ul.append(li);
        });
        res.append(ul);
      });
      if (!any) res.append(h('p', { class: 'ok', text: t('ui.all_match') }));
    } catch (e) { err.textContent = t('ui.invalid') + ': ' + e.message; }
  }
  app.append(row(field(t('ui.file_format'), fmt)), row(field(t('ui.ref_file'), a), field(t('ui.tr_file'), b)), row(btn(t('ui.check'), run, 'primary')), err, res);
};

// Fallback when the engine script is unavailable: JSON-only check.
TOOLS['i18n-key-checker-basic'] = function (app) {
  var a = area(false, 10), b = area(false, 10), res = h('div', { class: 'matches', role: 'region', 'aria-live': 'polite' }), err = errBox();
  a.value = '{\n  "greeting": "Hello {name}",\n  "bye": "Bye"\n}';
  b.value = '{\n  "greeting": "Hola",\n  "extra": "x"\n}';
  function run() {
    err.textContent = ''; res.textContent = '';
    try {
      var r = core.i18nCheck(a.value, b.value), any = false;
      [['ui.missing_keys', r.missing], ['ui.extra_keys', r.extra], ['ui.empty_values', r.empty], ['ui.placeholder_mismatch', r.placeholders]].forEach(function (x) {
        if (!x[1].length) return; any = true;
        res.append(h('h3', { text: t(x[0]) + ' (' + x[1].length + ')' }));
        var ul = h('ul'); x[1].forEach(function (k) { ul.append(h('li', {}, h('code', { text: k }))); }); res.append(ul);
      });
      if (!any) res.append(h('p', { class: 'ok', text: t('ui.all_match') }));
    } catch (e) { err.textContent = t('ui.invalid') + ': ' + e.message; }
  }
  app.append(row(field(t('ui.json_a'), a), field(t('ui.json_b'), b)), row(btn(t('ui.check'), run, 'primary')), err, res);
};

TD.tools = TOOLS;
TD.lgSamples = LG_SAMPLES;
TD.mount = function (slug, el, dict) { I18N = dict || {}; TOOLS[slug](el); };
TD.init = function () {
  var app = document.getElementById('app');
  if (!app) { document.body.setAttribute('data-ready', '1'); return; }
  try { I18N = JSON.parse(app.getAttribute('data-i18n') || '{}'); } catch (e) { I18N = {}; }
  var fn = TOOLS[app.getAttribute('data-tool')];
  if (fn) fn(app); else throw new Error('Unknown tool');
  document.body.setAttribute('data-ready', '1');
};
if (document.getElementById('app')) {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', TD.init); else TD.init();
}
})();
