"""Dataset yig'ish. Faqat rozilik bergan ishtirokchidan! Ishga tushirish: python src/collect.py"""
import csv, json, os, datetime
import cv2
from features import HandExtractor

ROOT = os.path.join(os.path.dirname(__file__), "..")
CSV = os.path.join(ROOT, "data", "landmarks.csv")
CONSENT = os.path.join(ROOT, "data", "consent.csv")
LETTERS = json.load(open(os.path.join(ROOT, "config", "alphabet.json"), encoding="utf-8"))["letters"]
PER_PRESS = 60

def ask_consent():
    print("ROZILIK: sizning qo'l landmark (nuqta) ma'lumotlaringiz ImoKo'prik tadqiqoti uchun saqlanadi.")
    print("Video saqlanmaydi. Ma'lumot ruxsatsiz tarqatilmaydi. Istalgan vaqtda o'chirishni so'rashingiz mumkin.")
    if input("Rozimisiz? ('ha' deb yozing): ").strip().lower() != "ha":
        raise SystemExit("Rozilik berilmadi. Yig'ish to'xtatildi.")
    sid = input("Anonim kod (masalan P01, ism emas!): ").strip()
    new = not os.path.exists(CONSENT)
    with open(CONSENT, "a", newline="") as f:
        w = csv.writer(f)
        if new: w.writerow(["signer_id", "date", "consent_version"])
        w.writerow([sid, datetime.date.today().isoformat(), "v1"])
    return sid

def main():
    sid = ask_consent()
    new = not os.path.exists(CSV)
    f = open(CSV, "a", newline="")
    w = csv.writer(f)
    if new: w.writerow(["signer_id", "label"] + [f"f{i}" for i in range(63)])
    ex, cap = HandExtractor(), cv2.VideoCapture(0)
    idx, rec_left = 0, 0
    print("Tugmalar: n=keyingi harf, p=oldingi, r=yozishni boshlash (60 kadr), q=chiqish")
    while True:
        ok, frame = cap.read()
        if not ok: break
        feat, _ = ex(cv2.cvtColor(frame, cv2.COLOR_BGR2RGB))
        if rec_left > 0 and feat is not None:
            w.writerow([sid, LETTERS[idx]] + feat.tolist()); rec_left -= 1
        show = cv2.flip(frame, 1)
        name = LETTERS[idx].replace("‘", "'").replace("’", "' (tutuq)").replace("Ğ", "G'")
        cv2.putText(show, f"Harf: {name}  qoldi: {rec_left}  qo'l: {'bor' if feat is not None else 'YOQ'}",
                    (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 0), 2)
        cv2.imshow("ImoKo'prik - yig'ish", show)
        k = cv2.waitKey(1) & 0xFF
        if k == ord("q"): break
        elif k == ord("n"): idx = (idx + 1) % len(LETTERS)
        elif k == ord("p"): idx = (idx - 1) % len(LETTERS)
        elif k == ord("r"): rec_left = PER_PRESS
        f.flush()
    f.close(); cap.release(); cv2.destroyAllWindows()

if __name__ == "__main__":
    main()