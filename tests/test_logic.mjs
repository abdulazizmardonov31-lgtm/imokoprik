import assert from "node:assert";
import fs from "node:fs";
import { LETTERS, normalize, mirror, parseBase, KNN, evaluate, LetterBuffer, translate, toCSV, parseCSV } from "../web/logic.js";
const rnd = (() => { let s = 1; return () => (s = (s * 16807) % 2147483647) / 2147483647 - 0.5; })();
const pts = Array.from({ length: 21 }, () => ({ x: rnd(), y: rnd(), z: rnd() }));
const a = normalize(pts), b = normalize(pts.map(p => ({ x: p.x * 3 + 5, y: p.y * 3 + 5, z: p.z * 3 + 5 })));
assert(a[2] === 0 && a[5] === 0);
assert(a.every((v, i) => Math.abs(v - b[i]) < 1e-4) && a.length === 63); console.log("OK normalize");
assert.deepStrictEqual(translate("O‘zbek sho‘r g‘isht").map(s => s.id).slice(0, 2), ["O‘", "Z"]);
assert(translate("sho‘r").some(s => s.id === "Sh")); assert.strictEqual(translate("a, b").length, 3);
assert.deepStrictEqual(translate("Öğ şç").filter(s => s.type === "letter").map(s => s.id), ["O‘", "Ğ", "Sh", "Ch"]);   // yangi alifbo
const lx = { "assalomu alaykum": "assalomu_alaykum", "kitob": "kitob" };
assert.deepStrictEqual(translate("Assalomu alaykum, kitob!", lx).map(s => s.type), ["sign", "pause", "sign"]);
assert(translate("constructor", {}).every(s => s.type === "letter"));   // Object prototipi lug‘at emas
console.log("OK translate");
const b2 = new LetterBuffer(3); let t = 0; const feed = (l, n) => { for (let i = 0; i < n; i++) b2.update(l, .9, (t += .1)); };
feed("A", 5); assert.strictEqual(b2.text, "a"); feed("L", 10); assert.strictEqual(b2.text, "al");
b2.update(null, 0, t + .1); feed("L", 4); assert.strictEqual(b2.text, "all");
b2.update(null, 0, t + .2); b2.update(null, 0, t + 2); assert(b2.text.endsWith(" ")); b2.backspace(); assert.strictEqual(b2.text, "all");
b2.clear(); feed("Sh", 4); assert.strictEqual(b2.text, "sh"); b2.backspace(); assert.strictEqual(b2.text, "");
feed("Sh", 10); assert.strictEqual(b2.text, "", "⌫ dan keyin ushlab turilgan shakl qayta yozilmasin");
b2.update(null, 0, t + .05); feed("Sh", 4); assert.strictEqual(b2.text, "sh", "qo‘l tushirilib ko‘tarilsa yoziladi");
b2.clear(); feed("Sh", 10); assert.strictEqual(b2.text, ""); feed("A", 4); assert.strictEqual(b2.text, "a"); console.log("OK buffer");
const cent = {}; LETTERS.forEach(l => (cent[l] = Float32Array.from({ length: 63 }, () => rnd() * 4)));
const data = []; for (let s = 0; s < 3; s++) LETTERS.forEach(l => { for (let i = 0; i < 8; i++) data.push({ signer: "P" + s, label: l, f: cent[l].map(x => x + rnd() * .3) }); });
const k = new KNN(); k.fit(data); assert.strictEqual(k.predict(cent["Q"]).label, "Q");
const ev = evaluate(data); assert(ev.signers === 3 && ev.accuracy > 0.9); console.log("OK knn/evaluate (sintetik, natija emas)");
assert.strictEqual(parseCSV(toCSV(data)).length, data.length);
const bad = toCSV(data.slice(0, 2)).split("\n"); bad[1] = bad[1].replace(/,[^,]+$/, ","); bad[2] = bad[2].replace(/,[^,]+$/, ",abc");
assert.strictEqual(parseCSV(bad.join("\n")).length, 0, "bo‘sh yoki xato katakli qator olinmasin"); console.log("OK csv");

const basePath = new URL("../web/data/base.csv", import.meta.url);
if (fs.existsSync(basePath)) {
  const base = parseBase(fs.readFileSync(basePath, "utf8"));
  base.forEach(s => (s.label = s.cls)); assert.strictEqual(base.length, 2800); assert.strictEqual(new Set(base.map(s => s.cls)).size, 28);
  const kb = new KNN(); kb.fit(base.filter((_, i) => i % 5)); let ok = 0, n = 0;
  base.forEach((s, i) => { if (i % 5) return; n++; const p = kb.predictBoth(mirror(s.f)); if (p.label === s.cls) ok++; });
  assert(ok / n > 0.95, "akslantirilgan qo‘l ham tanilishi kerak"); console.log("OK base.csv + akslantirish:", (ok / n).toFixed(3), "(tasodifiy bo‘lish, ishtirokchi mustaqil emas)");
} else {
  console.log("SKIP base.csv checks: the third-party dataset is not included; add only data you are licensed to use.");
}

// ---- so‘zlar (sintetik: faqat mantiq tekshiriladi) ----
import { WORDS, wordLabel, handInfo, seqFeatures, WordKNN, autoThreshold, evalWords } from "../web/logic.js";
assert.strictEqual(WORDS.length, 50); assert.strictEqual(wordLabel("o'simlik_yog'i"), "o‘simlik yog‘i");
const hand = (cx, cy, open) => Array.from({ length: 21 }, (_, i) => ({ x: cx + (i ? Math.sin(i) * .05 * open : 0), y: cy - (i ? i * .008 * open : 0) }));
const traj = { A: t => [.3 + .3 * t, .5], B: t => [.5, .7 - .4 * t], C: t => [.5 + .15 * Math.cos(6 * t), .5 + .15 * Math.sin(6 * t)] };
const mk = (w, n) => seqFeatures(Array.from({ length: n }, (_, i) => { const [x, y] = traj[w](i / (n - 1)); return handInfo([hand(x + rnd() * .01, y + rnd() * .01, 1 + rnd() * .1)]); }));
const S = []; ["A", "B", "C"].forEach(w => { for (let r = 0; r < 5; r++) S.push({ word: w, f: mk(w, 20 + 5 * r) }); });
const ew = evalWords(S); assert(ew.acc >= 0.9, "so‘z baholash: " + ew.acc);
const thr = autoThreshold(S), wk = new WordKNN(); wk.fit(S);
assert.strictEqual(wk.predict(mk("B", 33)).word, "B");
const odd = seqFeatures(Array.from({ length: 30 }, (_, i) => handInfo([hand(.2 + (i % 2) * .6, .2 + .6 * ((i >> 1) % 2), 2)])));
assert(wk.predict(odd).d > thr, "begona harakat chegaradan tashqarida bo‘lishi kerak");
const bw = new LetterBuffer(); bw.addWord("salom"); bw.addWord("kitob"); assert.strictEqual(bw.text, "salom kitob ");
bw.backspace(); assert.strictEqual(bw.text, "salom "); console.log("OK so‘zlar (sintetik), baholash:", ew.acc.toFixed(2), "chegara:", thr.toFixed(2));