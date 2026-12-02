"""Mantiqiy testlar (kamerasiz). Sintetik ma'lumot FAQAT kod ishlashini tekshiradi, natija emas."""
import os, sys, tempfile, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))
import numpy as np, pandas as pd
from word_builder import LetterBuffer
from text_to_sign import translate
from features import normalize
from train import train

def test_text():
    ids = [s.get("id") for s in translate("O‘zbek sho‘r g‘isht")]
    assert ids[:2] == ["O‘", "Z"] and "Sh" in ids and "Ğ" in ids
    assert [s["type"] for s in translate("a b")] == ["letter", "pause", "letter"]

def test_buffer():
    b = LetterBuffer(stable_frames=3)
    def feed(lbl, n):
        for _ in range(n):
            feed.t += 0.1; b.update(lbl, 0.9, feed.t)
    feed.t = 0.0
    feed(None, 1)
    feed("A", 5); assert b.text == "a"            # bir marta, takrorlanmaydi
    feed("L", 5); feed("L", 5); assert b.text == "al"   # davomli ushlab turish = bitta harf
    b.update(None, 0, feed.t + 0.1); feed("L", 4); assert b.text == "all"  # qo'l tushirildi = ikkinchi harf
    b.update(None, 0, feed.t + 0.2); b.update(None, 0, feed.t + 2.0); assert b.text.endswith(" ")
    b.backspace(); assert b.text == "all"
    b.clear(); feed("Sh", 4); assert b.text == "sh"; b.backspace(); assert b.text == ""

def test_normalize():
    pts = np.random.rand(21, 3)
    a, b = normalize(pts), normalize(pts * 3 + 5)   # siljish/masshtabga mustaqil
    assert np.allclose(a, b, atol=1e-4) and len(a) == 63

def test_train():
    rng, rows = np.random.default_rng(0), []
    classes = json.load(open(os.path.join(os.path.dirname(__file__), "..", "config", "alphabet.json"), encoding="utf-8"))["letters"]
    cent = {c: rng.normal(size=63) for c in classes}
    for s in range(4):
        for c in classes:
            for _ in range(10):
                rows.append([f"P{s}", c] + (cent[c] + rng.normal(scale=.3, size=63)).tolist())
    df = pd.DataFrame(rows, columns=["signer_id", "label"] + [f"f{i}" for i in range(63)])
    d = tempfile.mkdtemp(); p = os.path.join(d, "x.csv"); df.to_csv(p, index=False)
    m = train(p, d); assert m["test_signers"] >= 1 and os.path.exists(os.path.join(d, "dactyl_rf.joblib"))

if __name__ == "__main__":
    for f in (test_text, test_buffer, test_normalize, test_train): f(); print("OK", f.__name__)