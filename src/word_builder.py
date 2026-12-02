"""Harflar oqimidan so'z yasash: barqarorlik, takroriy harf, pauza=probel, tuzatish."""
CHAR = {"Sh": "sh", "Ch": "ch", "O‘": "o‘", "Ğ": "g‘", "’": "’"}

class LetterBuffer:
    def __init__(self, stable_frames=10, min_conf=0.7, space_after=1.5):
        self.stable, self.min_conf, self.space_after = stable_frames, min_conf, space_after
        self.text, self.cand, self.count = "", None, 0
        self.last, self.released, self.last_hand = None, True, None
        self.sizes = []                                  # har harf necha belgi qo'shgani (backspace uchun)

    def update(self, label, conf, now):
        """label=None: qo'l ko'rinmayapti. Joriy matnni qaytaradi."""
        if label is None:
            self.cand, self.count, self.released = None, 0, True
            if self.last_hand is not None and now - self.last_hand >= self.space_after \
               and self.text and not self.text.endswith(" "):
                self.text += " "; self.sizes.append(1)    # uzoq pauza = probel
            return self.text
        self.last_hand = now
        if conf < self.min_conf:                         # noaniq kadr
            self.cand, self.count = None, 0
            return self.text
        if label == self.cand:
            self.count += 1
        else:
            self.cand, self.count = label, 1
            if label != self.last: self.released = True
        if self.count >= self.stable and (label != self.last or self.released):
            ch = CHAR.get(label, label.lower())
            self.text += ch; self.sizes.append(len(ch))
            self.last, self.released = label, False
        return self.text

    def backspace(self):
        if self.sizes: self.text = self.text[:-self.sizes.pop()]
        self.last, self.released = None, True

    def clear(self):
        self.text, self.sizes, self.last, self.released = "", [], None, True