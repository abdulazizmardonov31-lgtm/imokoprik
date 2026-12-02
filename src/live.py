"""Kamera -> daktil harflar -> matn. Ishga tushirish: python src/live.py  (avval train.py)"""
import os, time
import cv2, joblib
from features import HandExtractor
from word_builder import LetterBuffer

ROOT = os.path.join(os.path.dirname(__file__), "..")
ascii_ = lambda s: s.replace("‘", "'").replace("’", "'").replace("Ğ", "G'").replace("ğ", "g'")

def main():
    clf = joblib.load(os.path.join(ROOT, "models", "dactyl_rf.joblib"))
    ex, buf, cap = HandExtractor(), LetterBuffer(), cv2.VideoCapture(0)
    print("Tugmalar: BACKSPACE=oxirgi harfni o'chirish, c=tozalash, q=chiqish")
    shown = ""
    while True:
        ok, frame = cap.read()
        if not ok: break
        t0 = time.time()
        feat, _ = ex(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        label, conf = None, 0.0
        if feat is not None:
            pr = clf.predict_proba([feat])[0]
            label, conf = str(clf.classes_[pr.argmax()]), float(pr.max())
        text = buf.update(label, conf, time.time())
        if text != shown:
            shown = text; print("Matn:", text)           # to'liq o'zbekcha belgilar konsolda
        show = cv2.flip(frame, 1)
        cv2.putText(show, f"{ascii_(label) if label else '-'} {conf:.2f}  {(time.time()-t0)*1000:.0f} ms",
                    (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        cv2.putText(show, ascii_(text)[-40:], (10, 70), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (255, 255, 255), 2)
        cv2.imshow("ImoKo'prik - imo-ishoradan matnga", show)
        k = cv2.waitKey(1) & 0xFF
        if k == ord("q"): break
        elif k == 8: buf.backspace()
        elif k == ord("c"): buf.clear()
    cap.release(); cv2.destroyAllWindows()

if __name__ == "__main__":
    main()