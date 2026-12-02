"""Random Forest o'qitish. Test ishtirokchilari o'qitishda UMUMAN qatnashmaydi (signer-independent)."""
import os, json
import pandas as pd, joblib
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import GroupShuffleSplit
from sklearn.metrics import accuracy_score, precision_recall_fscore_support, confusion_matrix, classification_report

ROOT = os.path.join(os.path.dirname(__file__), "..")

def train(csv_path, out_dir, test_size=0.3, seed=42):
    df = pd.read_csv(csv_path)
    feats = [c for c in df.columns if c.startswith("f")]
    signers = df.signer_id.nunique()
    if signers < 2:
        raise SystemExit("Kamida 2 ta ishtirokchi kerak (test uchun alohida odam). Hozir: %d" % signers)
    if signers < 5:
        print(f"OGOHLANTIRISH: faqat {signers} ishtirokchi. Natija ishonchsiz; 5+ (yaxshisi 10+) kerak.")
    X, y, g = df[feats].values, df.label.values, df.signer_id.values
    tr, te = next(GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=seed).split(X, y, g))
    assert not set(g[tr]) & set(g[te]), "Test ishtirokchilari o'qitishga kirib qolgan!"
    print("O'qitish ishtirokchilari:", sorted(set(g[tr])), "| Test:", sorted(set(g[te])))
    clf = RandomForestClassifier(n_estimators=300, random_state=seed, n_jobs=-1).fit(X[tr], y[tr])
    pred = clf.predict(X[te])
    p, r, f1, _ = precision_recall_fscore_support(y[te], pred, average="macro", zero_division=0)
    m = {"accuracy": float(accuracy_score(y[te], pred)), "macro_precision": float(p), "macro_recall": float(r),
         "macro_f1": float(f1), "test_samples": int(len(te)), "test_signers": int(len(set(g[te])))}
    print(json.dumps(m, indent=2))
    print(classification_report(y[te], pred, zero_division=0))
    labels = sorted(set(y))
    os.makedirs(out_dir, exist_ok=True)
    pd.DataFrame(confusion_matrix(y[te], pred, labels=labels), index=labels, columns=labels)\
      .to_csv(os.path.join(out_dir, "confusion_matrix.csv"), encoding="utf-8-sig")
    json.dump(m, open(os.path.join(out_dir, "metrics.json"), "w"), indent=2)
    joblib.dump(clf, os.path.join(out_dir, "dactyl_rf.joblib"))
    return m

if __name__ == "__main__":
    train(os.path.join(ROOT, "data", "landmarks.csv"), os.path.join(ROOT, "models"))