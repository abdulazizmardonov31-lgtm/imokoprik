import { LETTERS, normalize, KNN, evaluate, LetterBuffer, translate, normText, tokenizeWord, meanByLabel, toCSV, parseCSV, parseBase, WORDS, wordLabel, handInfo, seqFeatures, WordKNN, autoThreshold, evalWords } from "./logic.js";

const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";   // kamera yoqilganda yuklanadi: internetsiz ham yozib aytish ishlaydi
const MODEL = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const BONES = [[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[0,17],[17,18],[18,19],[19,20]];
const $ = s => document.querySelector(s);
const ico = (id, t) => `<svg class="i" aria-hidden="true"><use href="#i-${id}"/></svg>${t}`;
const BONE = "#E3C25C";   // oltin skelet: sahna foni doim to‘q kobalt
const setCur = t => { const e = $("#cur"); e.textContent = t; e.classList.toggle("long", t.length > 3); e.classList.toggle("idle", t === "–"); };
const v = $("#v"), c = $("#c"), ctx = c.getContext("2d"), stage = c.parentElement;
const MAX_DIST = 0.7;   // shundan uzoq shakl = "?" (tanilmadi). Mos kelmasa shu sonni o‘zgartiring.
const knn = new KNN(7), buf = new LetterBuffer(), wknn = new WordKNN();
let words = [], custom = [], seg = [], segLast = 0, wordRec = null, mode = "letter", autoThr = 2.5;
let base = [], user = [], data = [], classMap = {}, confirmed = false, lm = null, running = false, tab = "rec", rec = null, lastT = -1, shownText = "";

// ---- saqlash (IndexedDB) ----
const dbp = new Promise((res, rej) => { try { const q = indexedDB.open("imokoprik", 1);
  q.onupgradeneeded = () => q.result.createObjectStore("kv"); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); } catch (e) { rej(e); } });
const idb = async (mode, fn) => { const db = await dbp; return new Promise((res, rej) => { const r = fn(db.transaction("kv", mode).objectStore("kv")); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); };
const save = async () => { try { await idb("readwrite", s => s.put(user, "data")); } catch (e) { $("#recMsg").textContent = "Saqlab bo‘lmadi: " + e; } };
const rebuild = () => { data = base.concat(user); knn.fit(data); refresh(); };
const applyMap = () => base.forEach(s => (s.label = classMap[s.cls] || "?"));
const saveMap = async () => { try { await idb("readwrite", s => s.put({ map: classMap, confirmed }, "map")); } catch {} };
const toLetter = v => { const t = tokenizeWord(v.trim().toLowerCase().replace(/[ʻʼ’‘`]/g, "'")); return t.length === 1 && LETTERS.includes(t[0]) ? t[0] : null; };

// ---- interfeys ----
LETTERS.forEach(l => $("#letter").add(new Option(l, l)));
document.querySelectorAll("nav button").forEach(b => b.onclick = () => {
  tab = document.body.dataset.tab = b.dataset.tab;
  // boshqa bo‘limga o‘tilsa yozish bekor: suhbatdagi ishora o‘rgatish namunasi bo‘lib qolmasin
  if (rec) { rec = null; $("#recMsg").textContent = "Yozish bekor qilindi (bo‘lim almashtirildi)."; }
  if (wordRec) { wordRec = null; $("#wMsg").textContent = "Yozish bekor qilindi (bo‘lim almashtirildi)."; }
  seg = [];   // chala qolgan ishora keyingi so‘zga qo‘shilmasin
  document.querySelectorAll("nav button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".panel").forEach(p => p.classList.toggle("on", p.id === "p-" + tab));
  refresh();
});
function refresh() {
  const labels = new Set(data.map(s => s.label)), signers = new Set(data.map(s => s.signer));
  $("#stats").textContent = `Tayyor namunalar: ${base.length} · sizniki: ${user.length} · harflar: ${labels.size}/${LETTERS.length} · ishtirokchilar: ${signers.size}`;
  $("#note").hidden = confirmed || !base.length;
  $("#note").textContent = "Tayyor ma’lumot (bitta ishtirokchi) ishlatilmoqda; harf nomlari taxminiy. Model → Tekshiruv varag‘ida tasdiqlang.";
  $("#recHint").textContent = data.length ? "" : "Harflar hali o‘rgatilmagan: «Harflar» bo‘limida har harf uchun namunalar yozing.";
  const sg = $("#signer").value.trim(), box = $("#chips"); box.replaceChildren();
  LETTERS.forEach(l => { const n = data.filter(s => s.signer === sg && s.label === l).length;
    const d = document.createElement("span"); d.className = "chip" + (n >= 60 ? " ok" : ""); d.textContent = `${l}: ${n}`; box.append(d); });
}
$("#signer").oninput = refresh;
const showBuf = () => { shownText = buf.text; $("#out").textContent = shownText; };   // kamera kadri kelmasa ham ekran yangilansin
$("#bs").onclick = () => { buf.backspace(); showBuf(); }; $("#clr").onclick = () => { buf.clear(); showBuf(); };
$("#cp").onclick = () => navigator.clipboard.writeText(buf.text);

// ---- ovoz: soqov uchun gapirish (TTS), kar uchun eshituvchi gapini matnga (STT) — brauzerning o‘z xizmatlari ----
const PHRASES = ["Assalomu alaykum", "Rahmat", "Ha", "Yo‘q", "Men eshitmayman, iltimos yozib bering", "Tushunmadim, qaytaring",
  "Sekinroq gapiring", "Yordam kerak", "Kechirasiz", "Xayr"];
const TTS = "speechSynthesis" in window, SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let uzVoice = null, sr = null, quietUntil = 0;
const pickVoice = () => { uzVoice = (TTS && speechSynthesis.getVoices().find(x => /^uz/i.test(x.lang))) || null;
  $("#voiceHint").textContent = !TTS ? "Bu brauzer ovoz chiqara olmaydi (matn baribir ko‘rinadi)."
    : uzVoice ? "" : "O‘zbek ovozi topilmadi — Microsoft Edge’da oching (Madina/Sardor ovozlari bor)."; };
if (TTS) speechSynthesis.onvoiceschanged = pickVoice;
pickVoice();
function addLog(who, text) {
  const d = document.createElement("div"), s = document.createElement("small");
  d.className = "m " + who;
  const b0 = document.createElement("b"), tm = document.createElement("time");
  b0.textContent = who === "imo" ? "Imo / yozuv" : "Eshituvchi"; tm.textContent = new Date().toLocaleTimeString("uz", { hour: "2-digit", minute: "2-digit" }); s.append(b0, tm);
  d.dataset.t = text;
  d.append(s, text);
  if (who === "ovoz") { const b = document.createElement("button"); b.className = "sign"; b.innerHTML = ico("hand", "Imo-ishorada ko‘rish");
    b.onclick = () => { $("#txtIn").value = text; document.querySelector('nav [data-tab="txt"]').click(); $("#show").click(); }; d.append(b); }
  $("#log").append(d); d.scrollIntoView({ block: "nearest" });
}
function say(text) {
  text = text.trim(); if (!text) return false;
  addLog("imo", text);
  if (TTS) { const u = new SpeechSynthesisUtterance(text); u.lang = "uz-UZ"; if (uzVoice) u.voice = uzVoice;
    u.onend = () => (quietUntil = performance.now() + 800); speechSynthesis.cancel(); speechSynthesis.speak(u); }
  return true;
}
$("#say").onclick = () => { if (say(buf.text)) { buf.clear(); showBuf(); } };
$("#typeF").onsubmit = e => { e.preventDefault(); if (say($("#typeIn").value)) $("#typeIn").value = ""; };
PHRASES.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.textContent = p; b.onclick = () => say(p); $("#phr").append(b); });
let ortga = null, ortgaT = 0;   // tozalangan suhbat 8 soniya qaytarilishi mumkin
const logBtns = () => { const n = $("#log").children.length; $("#kattaBtn").disabled = !n; $("#logClr").disabled = !n && !ortga;
  $("#logClr").textContent = ortga ? "Qaytarish" : "Suhbatni tozalash"; };
new MutationObserver(logBtns).observe($("#log"), { childList: true });
$("#logClr").onclick = () => { clearTimeout(ortgaT);
  if (ortga) { const o = ortga; ortga = null; $("#log").replaceChildren(...o); return; }
  ortga = [...$("#log").children]; $("#log").replaceChildren(); ortgaT = setTimeout(() => { ortga = null; logBtns(); }, 8000); };
const katta = $("#katta");   // eng yangi gapni telefonda suhbatdoshga ko‘rsatish
$("#kattaBtn").onclick = () => { const m = $("#log .m:last-child"); if (!m) return;
  katta.className = m.classList.contains("imo") ? "imo" : ""; $("#kattaW").textContent = m.querySelector("b").textContent;
  $("#kattaT").textContent = m.dataset.t; katta.showModal(); };
katta.onclick = () => katta.close();
$("#mic").onclick = () => {
  if (!SR) return ($("#voiceHint").textContent = "Nutqni tanish bu brauzerda yo‘q — Chrome yoki Edge’da oching.");
  if (sr) return sr.stop();
  sr = new SR(); sr.lang = "uz-UZ"; sr.continuous = true; sr.interimResults = true;
  sr.onresult = e => {
    if ((TTS && speechSynthesis.speaking) || performance.now() < quietUntil) return;   // o‘zimiz aytgan gapni yozib olmaslik
    let tmp = "";
    for (let i = e.resultIndex; i < e.results.length; i++) { const r = e.results[i];
      if (r.isFinal) { const t = r[0].transcript.trim(); if (t) addLog("ovoz", t); } else tmp += r[0].transcript; }
    $("#interim").textContent = tmp;
  };
  sr.onerror = e => ($("#voiceHint").textContent = "Mikrofon: " + e.error + (e.error === "not-allowed" ? " — ruxsat bering" : ""));
  sr.onend = () => { sr = null; $("#mic").classList.remove("live"); $("#mic").innerHTML = ico("mic", "Gapirish"); $("#interim").textContent = ""; };
  sr.start(); $("#mic").classList.add("live"); $("#mic").innerHTML = ico("stop", "Tinglashni to‘xtatish");
};

// ---- kamera ----
async function makeLandmarker() {
  const { HandLandmarker, FilesetResolver } = await import(MP + "/vision_bundle.mjs");
  const fs = await FilesetResolver.forVisionTasks(MP + "/wasm");
  for (const delegate of ["GPU", "CPU"]) {
    try { return await HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: MODEL, delegate },
      runningMode: "VIDEO", numHands: 2, minHandDetectionConfidence: 0.6 }); } catch (e) { if (delegate === "CPU") throw e; }
  }
}
$("#start").onclick = async () => {
  const st = $("#status");
  try {
    st.textContent = "Model yuklanmoqda (internet kerak)…";
    lm = lm || await makeLandmarker();
    v.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
    await v.play(); c.width = v.videoWidth; c.height = v.videoHeight; running = true;
    st.textContent = "Kamera yoqilgan"; $("#start").disabled = $("#ipStart").disabled = true; stage.classList.add("live");
  } catch (e) { st.textContent = "Xato: " + (e.message || e) + " (http://localhost orqali oching va kameraga ruxsat bering)"; }
};

function drawHand(p) {
  ctx.lineWidth = 3; ctx.strokeStyle = BONE; ctx.fillStyle = "#fff";
  BONES.forEach(([a, b]) => { ctx.beginPath(); ctx.moveTo(p[a].x * c.width, p[a].y * c.height); ctx.lineTo(p[b].x * c.width, p[b].y * c.height); ctx.stroke(); });
  p.forEach(q => { ctx.beginPath(); ctx.arc(q.x * c.width, q.y * c.height, 4, 0, 7); ctx.fill(); });
}

// IP kamera: kamera.py har so‘rovda oldingisidan keyingi yangi kadrni beradi (takror kadr bo‘lmaydi)
let ipCam = false;
$("#ipStart").onclick = async () => {
  const st = $("#status"), off = d => ($("#start").disabled = $("#ipStart").disabled = d);
  try {
    off(true); st.textContent = "Model yuklanmoqda (internet kerak)…";
    lm = lm || await makeLandmarker();
    st.textContent = "IP kameraga ulanmoqda…"; ipCam = running = true;
    let after = 0;
    while (ipCam) {
      const r = await fetch("/kamera.jpg?after=" + after, { cache: "no-store" });
      if (!r.ok) { st.textContent = r.status === 404 ? "IP kamera uchun sahifani kamera.bat orqali oching" : "IP kamera: " + (r.statusText || r.status);
        if (r.status === 404) throw new Error(st.textContent); await sleep(1000); continue; }
      after = +r.headers.get("X-Kadr");
      const bmp = await createImageBitmap(await r.blob());
      if (c.width !== bmp.width) { c.width = bmp.width; c.height = bmp.height; st.textContent = "IP kamera yoqilgan";
        stage.style.aspectRatio = `${bmp.width}/${bmp.height}`; stage.classList.add("live", "ip"); }   // 16:9 kesilmasin; IP kadr ko‘zgulanmaydi (kamera yozuvi to‘g‘ri o‘qilsin)
      frame(bmp, bmp); bmp.close();
    }
  } catch (e) { ipCam = running = false; off(false); stage.classList.remove("live", "ip"); st.textContent = "Xato: " + (e.message || e); }
};

function loop() {
  requestAnimationFrame(loop);
  if (!running || ipCam || v.readyState < 2 || v.currentTime === lastT) return;
  lastT = v.currentTime; frame(v);
}
function frame(src, bg) {
  const now = performance.now(), res = lm.detectForVideo(src, now);
  ctx.clearRect(0, 0, c.width, c.height); if (bg) ctx.drawImage(bg, 0, 0);
  let feat = null, label = null, conf = 0;
  const hands = res.landmarks || [];
  if (hands.length) { hands.forEach(drawHand); feat = normalize(hands[0]); }
  if ((tab === "rec" && mode === "word") || (tab === "wrd" && wordRec)) wordFrame(hands, now);
  if (feat && knn.data.length) { const p = knn.predictBoth(feat); label = p.d > MAX_DIST ? "?" : p.label; conf = label === "?" ? 0 : p.conf; }
  if (tab === "rec") {
    if (mode === "letter") {
      buf.update(label, conf, now / 1000);
      setCur(label || "–"); $("#conf").textContent = label ? `ishonch: ${(conf * 100).toFixed(0)}%` : (feat ? "" : "qo‘l ko‘rinmayapti");
    }
    if (buf.text !== shownText) { shownText = buf.text; $("#out").textContent = shownText; }
  }
  if (rec) {
    const left = 3 - (now - rec.t0) / 1000;
    if (left > 0) $("#recMsg").textContent = `Tayyorlaning: ${Math.ceil(left)}`;
    else if (feat) {
      rec.buf.push({ signer: rec.signer, label: rec.label, f: feat });   // 60 ta to‘lmaguncha bazaga qo‘shilmaydi
      $("#recMsg").textContent = `Yozilmoqda: ${rec.buf.length}/60`;
      if (rec.buf.length >= 60) { $("#recMsg").textContent = `Tayyor: ${rec.label} uchun 60 namuna`; user.push(...rec.buf); rec = null; rebuild(); save(); }
    } else $("#recMsg").textContent = "Qo‘l ko‘rinmayapti…";
  }
}
requestAnimationFrame(loop);

$("#recBtn").onclick = () => {
  const signer = $("#signer").value.replace(/[,"\r\n]/g, " ").trim(), msg = $("#recMsg");   // vergul CSV ustunlarini surmasin
  if (!running) return (msg.textContent = "Avval kamerani yoqing.");
  if (!signer) return (msg.textContent = "Anonim kodni yozing (ism emas).");
  if (!$("#consent").checked) return (msg.textContent = "Ishtirokchi roziligi belgilanmagan.");
  rec = { signer, label: $("#letter").value, t0: performance.now(), buf: [] };
};

// ---- matn -> imo-ishora ----
function bones(cx, P, lw, r) {
  cx.strokeStyle = BONE; cx.lineWidth = lw; cx.fillStyle = "#fff";   // fon doim to‘q (--screen), ikkala mavzuda ko‘rinadi
  BONES.forEach(([a, b]) => { cx.beginPath(); cx.moveTo(...P(a)); cx.lineTo(...P(b)); cx.stroke(); });
  for (let i = 0; i < 21; i++) { cx.beginPath(); cx.arc(...P(i), r, 0, 7); cx.fill(); }
}
function skel(cx, f, z) {
  cx.clearRect(0, 0, z, z);
  if (f) bones(cx, i => [z / 2 + f[3*i] * z * 0.425, z * 0.925 + f[3*i+1] * z * 0.85], z / 66, z / 57);
}
function seqFrame(cx, f, t, z) {     // so‘z-ishoraning t-kadri (seqFeatures formati: 2 qo‘l shakli + bilak harakati)
  cx.clearRect(0, 0, z, z); const o = t * 88, s = z * 0.22;
  const on = [0, 1].map(k => f.subarray(o + 42*k, o + 42*k + 42).some(x => x !== 0));
  on.forEach((h, k) => { if (!h) return;
    const bx = (on[0] && on[1] ? (k ? 0.68 : 0.32) : 0.5) * z + f[o + 84 + 2*k] * s, by = 0.72 * z + f[o + 85 + 2*k] * s;
    bones(cx, i => [bx + f[o + 42*k + 2*i] * s, by + f[o + 42*k + 2*i + 1] * s], z / 80, z / 70); });
}
const SK = $("#sk").width, cx = $("#sk").getContext("2d"), drawSkel = f => skel(cx, f, SK), sleep = ms => new Promise(r => setTimeout(r, ms));
let playId = 0;
$("#show").onclick = async () => {
  const lex = {}; words.forEach(s => (lex[s.word.replace(/_/g, " ")] = s.word));     // yozilgan so‘zlar = lug‘at
  const id = ++playId, seq = translate($("#txtIn").value, lex), means = meanByLabel(data), box = $("#cards");
  box.replaceChildren(); let grp = null;   // har so'z bitta guruh: qator faqat so'zlar orasida bo'linadi
  const els = seq.map(s => { const d = document.createElement("span");
    if (s.type === "pause") { d.className = "lc gap"; box.append(d); grp = null; return d; }
    d.className = "lc" + (s.type === "sign" ? " sign" : s.type === "letter" && !s.known ? " bad" : "");
    d.textContent = s.type === "sign" ? wordLabel(s.id) : s.id;
    if (!grp) { grp = document.createElement("span"); grp.className = "w"; box.append(grp); } grp.append(d); return d; });
  for (let i = 0; i < seq.length && id === playId; i++) {
    els.forEach((e, j) => e.classList.toggle("on", j === i));
    if (seq[i].type === "sign") {
      const w = words.find(s => s.word === seq[i].id); if (!w) continue;   // ko‘rsatish paytida so‘zlar o‘chirilgan bo‘lishi mumkin
      const f = w.f;   // shortcut: birinchi takror ko‘rsatiladi, eng yaxshisi emas
      for (let t = 0; t < f.length / 88 && id === playId; t++) { seqFrame(cx, f, t, SK); await sleep(60); }
      continue;
    }
    drawSkel(seq[i].type === "letter" ? means[seq[i].id] : null);
    await sleep(seq[i].type === "pause" ? 400 : 800);
  }
  els.forEach(e => e.classList.remove("on"));
};

// ---- model ----
$("#eval").onclick = () => { const o = $("#evalOut"); o.textContent = "Hisoblanmoqda…";
  setTimeout(() => { const r = evaluate(data); if (r.error) return (o.textContent = r.error);
    const worst = [...r.perClass].sort((a, b) => a.f1 - b.f1).slice(0, 5).map(x => `${x.l}: ${x.f1.toFixed(2)}`).join(", ");
    o.textContent = `Har bir ishtirokchi navbatma-navbat butunlay test qilindi.\nIshtirokchilar: ${r.signers} · test namunalari: ${r.tested}\nAccuracy: ${(r.accuracy*100).toFixed(1)}%\nMacro F1: ${r.macroF1.toFixed(3)}\nEng zaif harflar (F1): ${worst}\n` +
      (r.signers < 5 ? "OGOHLANTIRISH: 5 tadan kam ishtirokchi — natija ishonchsiz." : ""); }, 30); };
$("#dl").onclick = () => { if (!user.length) return ($("#evalOut").textContent = "Sizning namunalaringiz yo‘q (tayyor ma’lumot yuklanmaydi)."); const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([toCSV(user)], { type: "text/csv" })); a.download = "landmarks.csv"; a.click(); };
$("#up").onchange = async e => { const f = e.target.files[0]; if (!f) return;
  user = user.concat(parseCSV(await f.text())); rebuild(); save(); };
$("#wipe").onclick = () => { if (confirm("Sizning namunalaringiz o‘chiriladi (tayyor ma’lumot qoladi). Davom etasizmi?")) { rec = null; user = []; rebuild(); save(); } };

function showSheet() {
  const box = $("#sheet"); box.replaceChildren(); const acc = {};
  base.forEach(s => { const q = acc[s.cls] || (acc[s.cls] = { sum: new Float32Array(63), n: 0 }); for (let i = 0; i < 63; i++) q.sum[i] += s.f[i]; q.n++; });
  Object.keys(acc).sort((x, y) => x - y).forEach(id => {
    const cv = document.createElement("canvas"); cv.width = cv.height = 110; skel(cv.getContext("2d"), acc[id].sum.map(x => x / acc[id].n), 110);
    const cap = document.createElement("div"); cap.textContent = `${id} → ${classMap[id] || "?"}`;
    const t = document.createElement("div"); t.className = "tile"; t.append(cv, cap);
    t.onclick = () => { const v = prompt(`${id}-sinf qaysi harf? (A, B, ... O', G', Sh, Ch)`, classMap[id] || ""); if (v === null) return;
      const L = toLetter(v); if (!L) return alert("Bunday harf alifboda yo‘q"); classMap[id] = L; confirmed = false; applyMap(); saveMap(); rebuild(); showSheet(); };
    box.append(t);
  });
}
$("#sheetBtn").onclick = showSheet;
$("#confirm").onclick = () => { confirmed = true; saveMap(); refresh(); };

// ---- dinamik so‘zlar ----
function wordFrame(hands, ms) {
  if (hands.length) { seg.push(handInfo(hands)); segLast = ms; if (seg.length > 120) finishSeg(); }   // 4 soniyadan uzoq bo‘lsa majburan yopiladi
  else if (seg.length && ms - segLast > 500) finishSeg();                                          // qo‘l 0.5 s ko‘rinmasa ishora tugadi
}
function finishSeg() {
  const frames = seg; seg = [];
  if (frames.length < 8) { if (wordRec) $("#wMsg").textContent = "Juda qisqa, qaytadan urinib ko‘ring."; return; }
  const f = seqFeatures(frames);
  if (wordRec) { words.push({ word: wordRec, f }); $("#wMsg").textContent = `Saqlandi: ${wordLabel(wordRec)} (${frames.length} kadr)`;
    wordRec = null; saveWords(); refreshWords(); return; }
  const p = wknn.predict(f), thr = +$("#wThr").value || autoThr;
  if (!p) { setCur("–"); $("#conf").textContent = "So‘z namunalari yo‘q (So‘zlar bo‘limida yozing)"; return; }
  if (p.d <= thr && (p.d2 === null || p.d / p.d2 <= 0.9)) { buf.addWord(wordLabel(p.word)); setCur(wordLabel(p.word)); $("#conf").textContent = `masofa ${p.d.toFixed(2)} / chegara ${thr.toFixed(2)}`; }
  else { setCur("?"); $("#conf").textContent = `tanilmadi: eng yaqin «${wordLabel(p.word)}», masofa ${p.d.toFixed(2)} (chegara ${thr.toFixed(2)})`; }
}
const saveWords = async () => { try { await idb("readwrite", s => s.put(words, "words")); } catch {} };
function refreshWords() {
  wknn.fit(words); autoThr = autoThreshold(words);
  const box = $("#wChips"); box.replaceChildren();
  WORDS.concat(custom).forEach(w => { const n = words.filter(s => s.word === w).length; if (!n) return;
    const d = document.createElement("span"); d.className = "chip" + (n >= 3 ? " ok" : ""); d.textContent = `${wordLabel(w)}: ${n}`; box.append(d); });
  $("#wThr").placeholder = "avto " + autoThr.toFixed(2);
}
WORDS.forEach(w => $("#word").add(new Option(wordLabel(w), w)));
$("#addF").onsubmit = e => { e.preventDefault();
  const k = normText($("#newWord").value).replace(/ /g, "_"); if (!k) return;
  if (!WORDS.includes(k) && !custom.includes(k)) { custom.push(k); $("#word").add(new Option(wordLabel(k), k));
    idb("readwrite", s => s.put(custom, "custom")).catch(() => {}); }
  $("#word").value = k; $("#newWord").value = "";
  $("#wMsg").textContent = `«${wordLabel(k)}» tanlandi: endi «Bir takror yozish» bilan 3–5 marta yozing.`; };
$("#mode").onchange = e => { mode = e.target.value; seg = []; setCur("–"); $("#conf").textContent = mode === "word" ? "Ishora qiling, so‘ng qo‘lni tushiring" : ""; };
$("#wRec").onclick = () => { if (!running) return ($("#wMsg").textContent = "Avval kamerani yoqing.");
  seg = []; wordRec = $("#word").value; $("#wMsg").textContent = "Qo‘lingizni ko‘rsating, ishora qiling, so‘ng qo‘lni tushiring…"; };
$("#wEval").onclick = () => { const r = evalWords(words); $("#wOut").textContent = r.n
  ? `Har bir takror navbat bilan test qilindi (bitta odam, bitta sessiya, shuning uchun optimistik).\nTakrorlar: ${r.n} · to‘g‘ri: ${(r.acc * 100).toFixed(0)}%\nAvto chegara: ${autoThr.toFixed(2)}\n` + Object.entries(r.per).map(([w, [a, b]]) => `${wordLabel(w)}: ${a}/${b}`).join(", ")
  : "Baholash uchun kamida bitta so‘zni 2 marta yozing."; };
$("#wWipe").onclick = () => { if (confirm("Yozilgan so‘z namunalari o‘chiriladi. Davom etasizmi?")) { wordRec = null; words = []; saveWords(); refreshWords(); } };

(async () => {
  try { const [csv, lab] = await Promise.all([fetch("data/base.csv").then(r => r.text()), fetch("data/labels.json").then(r => r.json())]);
    classMap = lab.map; base = parseBase(csv); } catch (e) { base = []; }
  try { const m = await idb("readonly", s => s.get("map")); if (m) { classMap = m.map; confirmed = m.confirmed; } } catch {}
  applyMap();
  try { user = (await idb("readonly", s => s.get("data"))) || []; } catch { user = []; }
  try { words = (await idb("readonly", s => s.get("words"))) || []; } catch { words = []; }
  try { custom = (await idb("readonly", s => s.get("custom"))) || []; } catch { custom = []; }
  custom.forEach(k => $("#word").add(new Option(wordLabel(k), k)));
  refreshWords(); rebuild();
  $("#ipStart").hidden = !["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);   // IP kamera faqat kamera.py bilan lokal ishlaydi
  if (location.hash === "#ip") $("#ipStart").click();   // kamera.bat IP kamerani o'zi yoqadi
})();