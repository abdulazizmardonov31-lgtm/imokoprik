"""Matn -> imo-ishora ketma-ketligi (prototip: daktil yozish + ixtiyoriy so'z lug'ati).
DIQQAT: bu o'zbek imo-ishora tilining tabiiy grammatikasi bo'yicha tarjima EMAS."""
import json, os, re
ROOT = os.path.join(os.path.dirname(__file__), "..")
ALPHA = json.load(open(os.path.join(ROOT, "config", "alphabet.json"), encoding="utf-8"))["letters"]
LEX_PATH = os.path.join(ROOT, "data", "sign_lexicon.json")

def _norm(text):
    for c in "ʻʼ’‘`":
        text = text.replace(c, "'")
    text = re.sub(r"[,.!?;:\"()\-]", " ", text)           # tinish belgilari o'tkazib yuboriladi
    return re.sub(r"\s+", " ", text.lower()).strip()

def tokenize_word(word):
    """So'zni daktil harflariga ajratadi (o', g', sh, ch alohida harf). Cheklov: 'mo'tabar' kabi
    o + tutuq holati o' deb o'qiladi."""
    out, i = [], 0
    while i < len(word):
        c, nxt = word[i], word[i + 1] if i + 1 < len(word) else ""
        if c in "og" and nxt == "'":
            out.append("O‘" if c == "o" else "Ğ"); i += 2
        elif c + nxt in ("sh", "ch"):
            out.append((c + nxt).capitalize()); i += 2
        elif c == "'":
            out.append("’"); i += 1
        else:
            out.append(c.upper()); i += 1
    return out

def translate(text, lexicon=None):
    if lexicon is None:
        lexicon = json.load(open(LEX_PATH, encoding="utf-8")) if os.path.exists(LEX_PATH) else {}
    seq = []
    for k, word in enumerate(_norm(text).split(" ")):
        if not word: continue
        if k: seq.append({"type": "pause"})
        if word in lexicon:                               # mutaxassis tasdiqlagan so'z-ishora
            seq.append({"type": "sign", "id": lexicon[word], "word": word})
        else:
            for ch in tokenize_word(word):
                seq.append({"type": "letter", "id": ch, "known": ch in ALPHA})
    return seq

if __name__ == "__main__":
    import sys
    print(translate(" ".join(sys.argv[1:]) or "O‘zbekiston"))