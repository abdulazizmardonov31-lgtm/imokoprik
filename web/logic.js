// Sof mantiq (DOM yo‘q) — node bilan sinash mumkin. Normalizatsiya Python (src/features.py) bilan bir xil.
export const LETTERS = ["A","B","D","E","F","G","Ğ","H","I","J","K","L","M","N","O","O‘","P","Q","R","S","Sh","Ch","T","U","V","X","Y","Z","’"];

export function normalize(pts) {            // faqat x,y ishlatiladi (z=0): tayyor ma’lumot bilan mos
  const a = pts.map(p => [p.x, p.y, 0]);
  const w = a[0].slice();
  a.forEach(p => { p[0] -= w[0]; p[1] -= w[1]; p[2] -= w[2]; });
  let s = 0; a.forEach(p => (s = Math.max(s, Math.hypot(p[0], p[1]))));
  if (s < 1e-6) return null;
  const f = new Float32Array(63);
  a.forEach((p, i) => { f[3*i] = p[0]/s; f[3*i+1] = p[1]/s; f[3*i+2] = 0; });
  return f;
}

export const mirror = f => { const g = f.slice(); for (let i = 0; i < 21; i++) g[3*i] = -g[3*i]; return g; };
const dist = (a, b) => { let s = 0; for (let i = 0; i < 63; i++) { const d = a[i] - b[i]; s += d*d; } return Math.sqrt(s); };

export class KNN {
  constructor(k = 7) { this.k = k; this.data = []; }
  fit(data) { this.data = data; }
  predict(f) {
    if (!this.data.length) return null;
    const top = [];                                   // eng yaqin k ta (saralanmagan to‘liq massivsiz)
    for (const s of this.data) {
      const d = dist(f, s.f);
      if (top.length < this.k) top.push({ l: s.label, d });
      else { let m = 0; for (let i = 1; i < top.length; i++) if (top[i].d > top[m].d) m = i;
             if (d < top[m].d) top[m] = { l: s.label, d }; }
    }
    const votes = {}; let tot = 0;
    for (const t of top) { const w = 1 / (t.d + 1e-3); votes[t.l] = (votes[t.l] || 0) + w; tot += w; }
    let best = null, bw = -1;
    for (const l in votes) if (votes[l] > bw) { bw = votes[l]; best = l; }
    return { label: best, conf: bw / tot, d: Math.min(...top.map(t => t.d)) };
  }
  // Qo‘l tomoni noma’lum: asl va akslantirilgan shakldan eng yaqin masofalisini tanlaymiz
  predictBoth(f) {
    const a = this.predict(f); if (!a) return null;
    const b = this.predict(mirror(f)); return b.d < a.d ? b : a;
  }
}

// Ishtirokchi bo‘yicha baholash: har safar bitta odam butunlay test, qolganlari o‘qitish.
export function evaluate(data, k = 7) {
  const signers = [...new Set(data.map(s => s.signer))];
  if (signers.length < 2) return { error: "Baholash uchun kamida 2 ta ishtirokchi kerak." };
  const labels = [...new Set(data.map(s => s.label))].sort();
  const cm = {}; labels.forEach(l => { cm[l] = {}; labels.forEach(m => (cm[l][m] = 0)); });
  const step = data.length > 3000 ? 3 : 1;
  let ok = 0, n = 0;
  for (const sg of signers) {
    const m = new KNN(k); m.fit(data.filter(s => s.signer !== sg));
    data.filter(s => s.signer === sg).forEach((s, i) => {
      if (i % step) return;
      const p = m.predictBoth(s.f); if (!p) return;   // jonli tanish bilan bir xil qoida (chap/o‘ng qo‘l)
      cm[s.label][p.label]++; n++; if (p.label === s.label) ok++;
    });
  }
  const perClass = labels.map(l => {
    const tp = cm[l][l];
    const fn = labels.reduce((a, m) => a + (m === l ? 0 : cm[l][m]), 0);
    const fp = labels.reduce((a, m) => a + (m === l ? 0 : cm[m][l]), 0);
    const p = tp + fp ? tp / (tp + fp) : 0, r = tp + fn ? tp / (tp + fn) : 0;
    return { l, f1: p + r ? 2 * p * r / (p + r) : 0 };
  });
  return { accuracy: ok / n, macroF1: perClass.reduce((a, c) => a + c.f1, 0) / perClass.length,
           signers: signers.length, tested: n, perClass, cm };
}

const CHAR = { Sh: "sh", Ch: "ch", "O‘": "o‘", "Ğ": "g‘", "’": "’" };
export class LetterBuffer {
  constructor(stable = 10, minConf = 0.7, spaceAfter = 1.5) {
    Object.assign(this, { stable, minConf, spaceAfter, text: "", cand: null, count: 0,
                          last: null, released: true, lastHand: null, sizes: [] });
  }
  update(label, conf, now) {
    if (label === null) {
      this.cand = null; this.count = 0; this.released = true;
      if (this.lastHand !== null && now - this.lastHand >= this.spaceAfter && this.text && !this.text.endsWith(" "))
        { this.text += " "; this.sizes.push(1); }
      return this.text;
    }
    this.lastHand = now;
    if (conf < this.minConf) { this.cand = null; this.count = 0; return this.text; }
    if (label === this.cand) this.count++;
    else { this.cand = label; this.count = 1; if (label !== this.last) this.released = true; }
    if (this.count >= this.stable && (label !== this.last || this.released)) {
      const ch = CHAR[label] || label.toLowerCase();
      this.text += ch; this.sizes.push(ch.length); this.last = label; this.released = false;
    }
    return this.text;
  }
  addWord(w) {        // so‘z + avtomatik probel; ⌫ butun so‘zni o‘chiradi
    const t = (this.text && !this.text.endsWith(" ") ? " " : "") + w + " ";
    this.text += t; this.sizes.push(t.length); this.last = null; this.released = true;
  }
  // qo‘lda tuzatishdan keyin hozir ushlab turilgan shakl qayta yozilmaydi: yangi harakat kerak
  backspace() { const n = this.sizes.pop(); if (n) this.text = this.text.slice(0, -n); this.last = this.cand; this.released = false; }
  clear() { this.text = ""; this.sizes = []; this.last = this.cand; this.released = false; }
}

export function tokenizeWord(w) {
  const out = []; let i = 0;
  while (i < w.length) {
    const c = w[i], n = w[i + 1] || "";
    if ((c === "o" || c === "g") && n === "'") { out.push(c === "o" ? "O‘" : "Ğ"); i += 2; }
    else if (c + n === "sh" || c + n === "ch") { out.push(c.toUpperCase() + n); i += 2; }
    else if (c === "'") { out.push("’"); i++; }
    else { out.push(c.toUpperCase()); i++; }
  }
  return out;
}
// Matnni bir xil ko‘rinishga keltiradi: kichik harf, tutuq = ', yangi alifbo (ö ğ ş ç) -> o' g' sh ch, tinish belgisiz
export const normText = text => text.toLowerCase()
  .replace(/ö/g, "o'").replace(/ğ/g, "g'").replace(/ş/g, "sh").replace(/ç/g, "ch")
  .replace(/[ʻʼ’‘`]/g, "'").replace(/[,.!?;:"()\-]/g, " ").replace(/\s+/g, " ").trim();

export function translate(text, lexicon = {}) {   // lexicon: {"assalomu alaykum": id, ...} — 3 so‘zgacha ibora
  const ws = normText(text).split(" ").filter(Boolean), seq = [], has = k => Object.hasOwn(lexicon, k);
  for (let i = 0; i < ws.length;) {
    if (seq.length) seq.push({ type: "pause" });
    let n = Math.min(3, ws.length - i);
    while (n > 1 && !has(ws.slice(i, i + n).join(" "))) n--;          // eng uzun mos ibora
    const w = ws.slice(i, i + n).join(" "); i += n;
    if (has(w)) seq.push({ type: "sign", id: lexicon[w], word: w });
    else tokenizeWord(w).forEach(ch => seq.push({ type: "letter", id: ch, known: LETTERS.includes(ch) }));
  }
  return seq;
}

export function meanByLabel(data) {
  const acc = {};
  for (const s of data) { const a = acc[s.label] || (acc[s.label] = { sum: new Float32Array(63), n: 0 });
    for (let i = 0; i < 63; i++) a.sum[i] += s.f[i]; a.n++; }
  const out = {}; for (const l in acc) out[l] = acc[l].sum.map(x => x / acc[l].n); return out;
}

export const toCSV = data => ["signer_id,label," + Array.from({ length: 63 }, (_, i) => "f" + i).join(",")]
  .concat(data.map(s => `${s.signer},${s.label},` + Array.from(s.f, x => x.toFixed(5)).join(","))).join("\n");
export function parseCSV(text) {
  return text.trim().split(/\r?\n/).slice(1).map(l => { const c = l.split(","), v = c.slice(2);
    return { signer: c[0], label: c[1], f: Float32Array.from(v.map(Number)),
             ok: v.every(x => x.trim() !== "" && Number.isFinite(+x)) }; })   // bo‘sh/xato katak 0 yoki NaN bo‘lib KNN'ni buzmasin
    .filter(s => s.ok && s.f.length === 63 && LETTERS.includes(s.label)).map(({ ok, ...s }) => s);
}

export function parseBase(text) {      // tayyor ma’lumot: cls + 42 ta (x,y) xususiyat
  return text.trim().split(/\r?\n/).slice(1).map(l => { const c = l.split(","), f = new Float32Array(63);
    for (let i = 0; i < 21; i++) { f[3*i] = +c[1 + 2*i]; f[3*i+1] = +c[2 + 2*i]; }
    return { signer: "base", cls: c[0], label: "?", f }; });
}

// ---------- Dinamik so‘zlar (faqat qo‘l landmarklari) ----------
// 50 atama nomlari: github.com/akkomron/uzslr-isolated-dynamic (show-50-signs papkasi). Faqat NOMLAR olingan, ma’lumot emas.
export const WORDS = ["assalomu_alaykum","bahor","birga","bo'sh","bosh_kiyim","boshlanishi","bozor","eshik","futbol","iltimos","internet","javob","jismoniy_tarbiya","karam","kartoshka","kichik","kitob","ko'prik","likopcha","maktab","mehmonxona","mehribon","metro","musiqa","o'simlik_yog'i","o'ynash","ochish","ot","ovqat_tayyorlash","oxiri","poezd","pomidor","qidirish","qish","qo'ziqorin","qor","qorong'i","quyon","restoran","sariyog'","shokolad","sovun","stakan","televizor","tosh","toza","turish","yomg'ir","yopish","yordam_berish"];
export const wordLabel = n => n.replace(/_/g, " ").replace(/'/g, "‘");

export function handInfo(hands) {            // hands: [[{x,y} x21], ...] (0..2 qo‘l)
  const hs = [...hands].sort((a, b) => a[0].x - b[0].x).slice(0, 2);
  const shape = new Float32Array(84), w = [0, 0, 0, 0], size = [0, 0], present = [false, false];
  hs.forEach((h, k) => {
    const f = normalize(h.map(p => ({ x: p.x, y: p.y, z: 0 }))); if (!f) return;
    for (let i = 0; i < 21; i++) { shape[42*k + 2*i] = f[3*i]; shape[42*k + 2*i + 1] = f[3*i+1]; }
    w[2*k] = h[0].x; w[2*k+1] = h[0].y; present[k] = true;
    size[k] = Math.max(...h.map(p => Math.hypot(p.x - h[0].x, p.y - h[0].y)));
  });
  return { shape, w, size, present };
}
export function seqFeatures(infos, T = 24) {   // har xil uzunlikdagi ketma-ketlik -> T kadr x 88 xususiyat
  const n = infos.length, out = new Float32Array(T * 88), base = [null, null];
  for (const inf of infos) for (let k = 0; k < 2; k++)
    if (!base[k] && inf.present[k]) base[k] = { x: inf.w[2*k], y: inf.w[2*k+1], s: inf.size[k] || 0.1 };
  for (let t = 0; t < T; t++) {
    const inf = infos[Math.round(t * (n - 1) / (T - 1))], o = t * 88;
    out.set(inf.shape, o);
    for (let k = 0; k < 2; k++) if (inf.present[k] && base[k]) {   // harakat izi (birinchi kadrga nisbatan)
      out[o + 84 + 2*k] = (inf.w[2*k] - base[k].x) / base[k].s; out[o + 85 + 2*k] = (inf.w[2*k+1] - base[k].y) / base[k].s; }
  }
  return out;
}
const seqDist = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d*d; } return Math.sqrt(s / (a.length / 88)); };

export class WordKNN {
  constructor() { this.data = []; }
  fit(d) { this.data = d; }
  predict(f, skip = -1) {                      // eng yaqin so‘z (d) va boshqa so‘zdan eng yaqini (d2)
    let best = null, d = Infinity, d2 = Infinity;
    this.data.forEach((s, i) => { if (i === skip) return; const x = seqDist(f, s.f);
      if (x < d) { if (best && best !== s.word) d2 = d; d = x; best = s.word; }
      else if (s.word !== best && x < d2) d2 = x; });
    return best ? { word: best, d, d2: d2 === Infinity ? null : d2 } : null;
  }
}
export function autoThreshold(samples) {       // o‘z namunalaringiz ichidagi tarqoqlikdan chegara
  const m = new WordKNN(); m.fit(samples); const ds = [];
  samples.forEach((s, i) => { let b = Infinity;
    samples.forEach((t, j) => { if (j !== i && t.word === s.word) b = Math.min(b, seqDist(s.f, t.f)); });
    if (b < Infinity) ds.push(b); });
  return ds.length >= 3 ? Math.max(1.5 * Math.max(...ds), 0.5) : 2.5;
}
export function evalWords(samples) {           // har takror navbat bilan test (shu odam, shu sessiya)
  const m = new WordKNN(); m.fit(samples); let ok = 0, n = 0; const per = {};
  samples.forEach((s, i) => { if (samples.filter(t => t.word === s.word).length < 2) return;
    const p = m.predict(s.f, i); n++; per[s.word] = per[s.word] || [0, 0]; per[s.word][1]++;
    if (p && p.word === s.word) { ok++; per[s.word][0]++; } });
  return { n, acc: n ? ok / n : 0, per };
}